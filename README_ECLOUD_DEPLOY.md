# 🚀 Guia de Publicação do Sistema de Registo Criminal no e-Cloud

**República da Guiné-Bissau**  
*Ministério da Justiça e dos Direitos Humanos*  
*Direção-Geral da Identificação Civil, Registos e Notariado*

---

## 📋 Resumo da Aplicação

- **Tipo**: Aplicação Web Single-Page App (SPA) de Alta Performance.
- **Tecnologias**: HTML5, CSS3 Glassmorphism System, Vanilla JavaScript (ES6+).
- **Servidor Web**: Nginx Alpine Linux (Containerizado).
- **Domínio Institucional**: `https://registocriminal.gov.gw` ou `https://registocriminal.mj.mw.gw`

---

## 🛠️ Opções de Publicação na Infraestrutura e-Cloud

### Opção A: Deploy Automatizado com Docker Compose (Recomendado)

Na máquina do servidor e-Cloud com Docker instalado:

```bash
# 1. Clonar ou copiar a pasta do projeto registo-criminal-app
cd registo-criminal-app

# 2. Executar a construção e lançamento do serviço
docker-compose up -d --build
```

### Opção B: Deploy por Script Shell (`ecloud-deploy.sh`)

```bash
chmod +x ecloud-deploy.sh
./ecloud-deploy.sh
```

### Opção C: Servidor Web Tradicional (Nginx / Apache NATIVO)

Caso o e-Cloud utilize hospedagem direta sem containers:

1. Copie o conteúdo da pasta `registo-criminal-app/` (`index.html`, `style.css`, `app.js`, `seed-data.js`) para a pasta de distribuição do servidor HTTP (ex: `/var/www/html/registocriminal/`).
2. Utilize o ficheiro `nginx.conf` disponibilizado na raiz do projeto para configurar os cabeçalhos de segurança TLS/SSL e as regras de compressão Gzip.

---

## 🔒 Segurança e HTTPS no e-Cloud

Recomenda-se a terminação SSL/TLS na entrada do Proxy Reverso do e-Cloud (Traefik, Nginx Ingress Controller ou HAProxy) com o certificado oficial do Governo da Guiné-Bissau (`.gov.gw`).

Os cabeçalhos de segurança governamentais (`X-Frame-Options`, `Content-Security-Policy`, `X-Content-Type-Options`) já estão pré-configurados no ficheiro `nginx.conf`.
