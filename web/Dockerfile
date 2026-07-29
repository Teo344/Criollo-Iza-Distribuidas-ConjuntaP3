# ── Frontend web CavaLocal (vanilla JS, servido por Nginx) ──
FROM nginx:1.27-alpine

# Copia el sitio estático (html, js, css, img, assets).
COPY . /usr/share/nginx/html/
# Configuración con inyección de window.CAVA_API.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Limpia archivos que no forman parte del sitio servido.
RUN rm -rf /usr/share/nginx/html/Dockerfile \
           /usr/share/nginx/html/nginx.conf \
           /usr/share/nginx/html/package.json \
           /usr/share/nginx/html/test \
           /usr/share/nginx/html/docs

EXPOSE 80
