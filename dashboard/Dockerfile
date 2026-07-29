# ── Dashboard de Auditoría (estático, servido por Nginx) ──
FROM nginx:1.27-alpine

# Config con redirecciones relativas (/dashboard -> /dashboard/ robusto).
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Se sirve bajo la ruta /dashboard/ (coincide con el Ingress, sin reescritura).
COPY index.html app.js styles.css /usr/share/nginx/html/dashboard/

EXPOSE 80
