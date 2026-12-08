// database/init-db.js
// Inicializador idempotente da Base de Dados PostgreSQL (Render / Local)

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

function createPool() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        return null;
    }

    const isLocal =
        connectionString.includes('localhost') ||
        connectionString.includes('127.0.0.1');

    const useSsl =
        process.env.DATABASE_SSL === 'true' ||
        (process.env.DATABASE_SSL !== 'false' && !isLocal);

    return new Pool({
        connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
    });
}

async function initDatabase(existingPool = null) {
    const pool = existingPool || createPool();
    if (!pool) {
        console.log('[DB] DATABASE_URL não definida. A aplicação funcionará em modo local (localStorage).');
        return { initialized: false, reason: 'no_database_url' };
    }

    const sqlPath = path.join(__dirname, 'registo_criminal_postgres.sql');
    if (!fs.existsSync(sqlPath)) {
        throw new Error(`Script SQL não encontrado em: ${sqlPath}`);
    }

    const sql = fs.readFileSync(sqlPath, 'utf8');
    const client = await pool.connect();

    try {
        console.log('[DB] A aplicar esquema e dados iniciais PostgreSQL...');
        await client.query(sql);
        console.log('[DB] Base de dados PostgreSQL inicializada com sucesso.');
        return { initialized: true };
    } finally {
        client.release();
        if (!existingPool) {
            await pool.end();
        }
    }
}

if (require.main === module) {
    initDatabase()
        .then((res) => {
            if (!res.initialized) {
                console.warn('[DB] Defina a variável de ambiente DATABASE_URL para inicializar o PostgreSQL.');
                process.exit(0);
            }
            process.exit(0);
        })
        .catch((err) => {
            console.error('[DB] Erro ao inicializar a base de dados PostgreSQL:', err);
            process.exit(1);
        });
}

module.exports = { createPool, initDatabase };
