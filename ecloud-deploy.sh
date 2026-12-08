#!/bin/bash
# Script de Automação de Publicação no e-Cloud - Governo da Guiné-Bissau
# Ministério da Justiça e dos Direitos Humanos

echo "============================================================"
echo "  PUBLICAÇÃO DO SISTEMA DE REGISTO CRIMINAL NO E-CLOUD"
echo "  República da Guiné-Bissau"
echo "============================================================"

# Building Docker image
echo "[1/3] A construir a imagem Docker para o e-Cloud..."
docker build -t registo-criminal-gb:latest .

# Stopping previous container if running
echo "[2/3] A reiniciar o container no e-Cloud..."
docker stop registo_criminal_ecloud || true
docker rm registo_criminal_ecloud || true

# Running container
echo "[3/3] A iniciar o serviço no e-Cloud..."
docker run -d --name registo_criminal_ecloud -p 80:80 --restart always registo-criminal-gb:latest

echo "============================================================"
echo "  ✓ SISTEMA PUBLICADO COM SUCESSO NO E-CLOUD!"
echo "  Endereço Local: http://localhost"
echo "  Domínio Institucional: https://registocriminal.gov.gw"
echo "============================================================"
