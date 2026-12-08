# Dockerfile para Publicação no e-Cloud (República da Guiné-Bissau)
# Ministério da Justiça e dos Direitos Humanos

FROM nginx:alpine

# Copiar a configuração personalizada do Nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar os ficheiros do Sistema de Registo Criminal
COPY . /usr/share/nginx/html

# Expor a porta 80 do container
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
