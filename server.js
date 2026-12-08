// server.js
// Servidor HTTP Express + Integração PostgreSQL para Deploy no Render
// Sistema de Registo Criminal da República da Guiné-Bissau (MJDH / DGAJ / DSEJIC)

const path = require('path');
const express = require('express');
const compression = require('compression');
const helmet = require('helmet');
require('dotenv').config();

const { createPool, initDatabase } = require('./database/init-db');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0';

const pool = createPool();
let dbReady = false;

// Segurança HTTP compatível com o frontend (inline handlers, SVGs e imagens Base64)
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
                scriptSrcAttr: ["'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
                fontSrc: ["'self'", 'https:', 'data:'],
                imgSrc: ["'self'", 'https:', 'data:', 'blob:'],
                connectSrc: ["'self'", 'https:']
            }
        },
        crossOriginEmbedderPolicy: false
    })
);

app.use(compression());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Bloquear acesso HTTP direto a ficheiros de servidor, configuração e SQL
const BLOCKED_PREFIXES = [
    '/server.js',
    '/package.json',
    '/package-lock.json',
    '/render.yaml',
    '/Dockerfile',
    '/docker-compose.yml',
    '/nginx.conf',
    '/ecloud-deploy.sh',
    '/database',
    '/.env',
    '/.git',
    '/node_modules'
];

app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    const isBlocked = BLOCKED_PREFIXES.some(
        (prefix) =>
            reqPath === prefix.toLowerCase() ||
            reqPath.startsWith(`${prefix.toLowerCase()}/`) ||
            reqPath.endsWith('.sql') ||
            reqPath.endsWith('.sh')
    );
    if (isBlocked) {
        return res.status(403).json({ error: 'Acesso negado.' });
    }
    return next();
});

// ============================================================================
// ENDPOINTS DE SAÚDE & API POSTGRESQL
// ============================================================================

// Health check oficial para o Render (healthCheckPath: /health)
app.get('/health', async (_req, res) => {
    let dbStatus = 'local_fallback';
    if (pool) {
        try {
            await pool.query('SELECT 1');
            dbStatus = 'connected';
        } catch (err) {
            dbStatus = 'error';
            console.error('[HEALTH] Falha na ligação PostgreSQL:', err.message);
        }
    }

    res.status(200).json({
        status: 'ok',
        service: 'registo-criminal-gb',
        database: dbStatus,
        dbReady,
        timestamp: new Date().toISOString()
    });
});

// Estado detalhado da base de dados PostgreSQL
app.get('/api/status', async (_req, res) => {
    if (!pool) {
        return res.json({
            mode: 'local_storage',
            connected: false,
            message: 'DATABASE_URL não configurada. A operar em modo local.'
        });
    }

    try {
        const counts = await pool.query(`
            SELECT
                (SELECT COUNT(*)::INT FROM citizens)             AS citizens,
                (SELECT COUNT(*)::INT FROM criminal_records)     AS criminal_records,
                (SELECT COUNT(*)::INT FROM certificate_requests) AS certificate_requests,
                (SELECT COUNT(*)::INT FROM certificates)         AS certificates,
                (SELECT COUNT(*)::INT FROM system_users)         AS system_users,
                (SELECT COUNT(*)::INT FROM audit_logs)           AS audit_logs
        `);

        return res.json({
            mode: 'postgresql',
            connected: true,
            dbReady,
            counts: counts.rows[0],
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        return res.status(500).json({
            mode: 'postgresql',
            connected: false,
            error: err.message
        });
    }
});

// Verificação pública de autenticidade de certidão diretamente no PostgreSQL
app.get('/api/verify/:code', async (req, res) => {
    if (!pool) {
        return res.status(503).json({ error: 'Base de dados PostgreSQL não configurada.' });
    }

    try {
        const code = String(req.params.code || '').trim().toUpperCase();
        const result = await pool.query(
            `SELECT * FROM vw_public_certificate_verification WHERE UPPER(code) = $1 LIMIT 1`,
            [code]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ valid: false, message: 'Certidão inexistente.' });
        }

        const cert = result.rows[0];
        return res.json({
            valid: cert.effective_status === 'VÁLIDA',
            certificate: cert
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// Executar verificação de extinções automáticas de penas no PostgreSQL
app.post('/api/extinctions/run', async (_req, res) => {
    if (!pool) {
        return res.status(503).json({ error: 'Base de dados PostgreSQL não configurada.' });
    }

    try {
        const result = await pool.query('SELECT fn_verify_automatic_extinctions() AS extinguished_count');
        return res.json({
            ok: true,
            extinguishedCount: result.rows[0].extinguished_count
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// ============================================================================
// SERVIR FICHEIROS ESTÁTICOS DO FRONTEND
// ============================================================================
const PUBLIC_FILES = new Set(['/', '/index.html', '/style.css', '/app.js', '/seed-data.js']);

app.use(
    express.static(__dirname, {
        index: 'index.html',
        dotfiles: 'ignore',
        setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
                res.setHeader('Cache-Control', 'no-cache');
            } else if (filePath.endsWith('.css') || filePath.endsWith('.js')) {
                res.setHeader('Cache-Control', 'public, max-age=3600');
            }
        }
    })
);

// Fallback SPA para index.html
app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Endpoint não encontrado.' });
    }
    if (PUBLIC_FILES.has(req.path) || !req.path.includes('.')) {
        return res.sendFile(path.join(__dirname, 'index.html'));
    }
    return res.status(404).send('Recurso não encontrado.');
});

// ============================================================================
// ARRANQUE DO SERVIDOR & ENCERRAMENTO GRACIOSO (RENDER ZERO-DOWNTIME)
// ============================================================================
async function startServer() {
    if (pool && process.env.AUTO_INIT_DB !== 'false') {
        try {
            await initDatabase(pool);
            dbReady = true;
        } catch (err) {
            console.error('[SERVER] Aviso ao inicializar PostgreSQL no arranque:', err.message);
        }
    }

    const server = app.listen(PORT, HOST, () => {
        console.log(`=============================================================`);
        console.log(` Sistema de Registo Criminal da República da Guiné-Bissau`);
        console.log(` Servidor ativo em http://${HOST}:${PORT}`);
        console.log(` Modo Base de Dados: ${pool ? 'PostgreSQL' : 'Local (localStorage)'}`);
        console.log(`=============================================================`);
    });

    const shutdown = async (signal) => {
        console.log(`[SERVER] Recebido ${signal}. A encerrar servidor...`);
        server.close(async () => {
            if (pool) {
                try {
                    await pool.end();
                    console.log('[DB] Pool PostgreSQL encerrada.');
                } catch (err) {
                    console.error('[DB] Erro ao encerrar pool:', err.message);
                }
            }
            process.exit(0);
        });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
