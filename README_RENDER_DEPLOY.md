# 🚀 Guia de Deploy no Render através do GitHub

**Sistema de Registo Criminal da República da Guiné-Bissau**  
*Ministério da Justiça e dos Direitos Humanos (MJDH / DGAJ / DSEJIC)*

---

## 📦 Ficheiros de Deploy Incluídos

| Ficheiro | Função |
| :--- | :--- |
| `render.yaml` | **Render Blueprint** — cria automaticamente o Web Service Node.js e a Base de Dados PostgreSQL gerida |
| `package.json` | Dependências (`express`, `pg`, `dotenv`, `compression`, `helmet`) e scripts (`start`, `db:init`, `check`) |
| `server.js` | Servidor HTTP Express pronto para produção (`0.0.0.0:$PORT`), health check `/health` e endpoints PostgreSQL |
| `database/registo_criminal_postgres.sql` | Esquema completo PostgreSQL (tabelas, índices únicos, triggers, views e dados iniciais) |
| `database/init-db.js` | Inicializador idempotente da base de dados PostgreSQL no arranque do Render |
| `.gitignore` | Impede o envio de `node_modules`, `.env` e ficheiros temporários para o GitHub |
| `.env.example` | Modelo de variáveis de ambiente para testes locais |
| `.github/workflows/ci.yml` | Validação automática via GitHub Actions a cada `push` na branch `main` |

---

## 1️⃣ Enviar o Projeto para o GitHub

No diretório do projeto (`registo-criminal-app`), execute:

```bash
git init
git branch -M main
git add .
git commit -m "Configuração inicial completa para deploy no Render com PostgreSQL"
git remote add origin https://github.com/<SEU_UTILIZADOR>/<NOME_DO_REPOSITORIO>.git
git push -u origin main
```

---

## 2️⃣ Deploy Automático no Render (Recomendado — Blueprint 1-Clique)

1. Aceda a **https://dashboard.render.com** e inicie sessão com a sua conta **GitHub**.
2. Clique em **New +** → **Blueprint**.
3. Selecione o repositório GitHub que acabou de publicar.
4. O Render irá detetar automaticamente o ficheiro `render.yaml` e criar:
   - **Web Service (`registo-criminal-gb`)**: Runtime Node.js com `npm install` e `npm start`.
   - **PostgreSQL (`registo-criminal-db`)**: Base de dados `registo_criminal_gb` ligada automaticamente via `DATABASE_URL`.
5. Clique em **Apply**.
6. No primeiro arranque (`AUTO_INIT_DB=true`), o servidor executa automaticamente `database/registo_criminal_postgres.sql`, criando todas as tabelas, índices únicos, triggers, views e dados iniciais de forma idempotente.

> **Deploy Contínuo (CI/CD):** Como `autoDeploy: true` está ativo em `render.yaml`, qualquer novo `git push` para a branch `main` dispara automaticamente a atualização no Render.

---

## 3️⃣ Deploy Manual no Render (Alternativa sem Blueprint)

Caso prefira criar os recursos manualmente no painel do Render:

1. **Criar a Base de Dados PostgreSQL**:
   - **New +** → **PostgreSQL** (`Name: registo-criminal-db`, `Database: registo_criminal_gb`).
   - Copie a **Internal Database URL**.
2. **Criar o Web Service**:
   - **New +** → **Web Service** → selecione o repositório GitHub.
   - **Runtime**: `Node`
   - **Branch**: `main`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
3. **Variáveis de Ambiente** (*Environment*):
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = *(cole a Internal Database URL do passo 1)*
   - `DATABASE_SSL` = `true`
   - `AUTO_INIT_DB` = `true`

---

## 4️⃣ Verificação Pós-Deploy

Após o estado ficar **Live** no Render, valide os endpoints:

- **Portal Principal**: `https://<seu-servico>.onrender.com/`
- **Health Check**: `https://<seu-servico>.onrender.com/health`
- **Estado PostgreSQL & Contadores**: `https://<seu-servico>.onrender.com/api/status`
- **Verificação Pública de Certidão via DB**: `https://<seu-servico>.onrender.com/api/verify/RC-2026-9841-A9F2`

> **Nota sobre o plano gratuito (Free) do Render:** Os Web Services gratuitos entram em suspensão após 15 minutos de inatividade e o PostgreSQL gratuito expira após 30 dias. Para operação governamental contínua em produção, selecione planos pagos (`Starter` ou superior) no `render.yaml`.
