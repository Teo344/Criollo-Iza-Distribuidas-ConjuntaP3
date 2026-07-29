# CavaLocal

Marketplace intermediario de vinos para Caracas: descubre etiquetas, compara precios entre tiendas y **reserva** en la más cercana pagando una **seña online**; la **factura llega por correo**.

> Proyecto en desarrollo. Identidad: burdeos `#641E2E` · dorado `#C2912B` · crema `#F3ECDD`.

## Estructura del repo

| Carpeta | Qué es | Stack |
|---|---|---|
| `web/` | **Frontend oficial** (e-commerce) | HTML/CSS/JS puro (ES modules), sin frameworks |
| `backend/` | **API REST** | NestJS + TypeScript + Prisma + PostgreSQL |
| `audit-service/` | **Microservicio de auditoría** (consume RabbitMQ, persiste, REST + SSE) | NestJS + TypeScript + Prisma + PostgreSQL |
| `dashboard/` | **Dashboard de auditoría en tiempo real** | HTML/CSS/JS puro + Server-Sent Events |
| `k8s/` | Manifiestos de Kubernetes de todo el ecosistema | YAML |
| Raíz (`index.html`, `main.js`, `assets/`) | **Landing** de marketing | HTML + GSAP (scroll-storytelling) |
| `app/` | App móvil previa (**deprecada**) | React Native + Expo |

## Funcionalidades

- **Login** por correo/contraseña y **"Continuar con Google"** (Google Identity Services), en página partida inmersiva.
- **Catálogo** de vinos con búsqueda, filtros, comparación de precios por tienda y vista de mapa.
- **Reserva + seña**: checkout de 4 pasos (reserva → datos → pago → confirmación). Seña **20%** online, saldo **80%** al retirar. **5%** de descuento en la primera reserva.
- **Pago simulado** (validación Luhn/vencimiento/CVV; no se cobra dinero real ni se guardan datos de tarjeta).
- **Factura por correo real** (Nodemailer + Gmail SMTP) + factura imprimible.

## Cómo correrlo en local

### 1. Base de datos (PostgreSQL)
Necesitas un PostgreSQL accesible (local o en la nube, p. ej. Neon/Supabase). Crea una base `cavalocal`.

### 2. Backend (NestJS)
```bash
cd backend
cp .env.example .env          # completa las variables (ver abajo)
npm install
npx prisma migrate deploy     # aplica las migraciones
npx prisma generate
npm run prisma:seed           # datos de ejemplo (incluye ana@example.com / 1234)
npm run start:dev             # API en http://localhost:3001 (Swagger en /docs)
```

Variables de entorno (`backend/.env`):
- `DATABASE_URL` — cadena de conexión a PostgreSQL.
- `JWT_SECRET` — secreto para los tokens.
- `GOOGLE_CLIENT_ID` — OAuth Client ID de Google Cloud (para el login con Google).
- `MAIL_USER` / `MAIL_APP_PASSWORD` — correo Gmail + **contraseña de aplicación** (para enviar la factura).

> Sin `GOOGLE_CLIENT_ID` el login con Google muestra un aviso y el resto funciona. Sin `MAIL_*` la reserva igual se confirma, pero no se envía el correo.

### 3. Frontend (web)
```bash
npx http-server web -p 8080   # http://localhost:8080
```
El front consume el backend en `http://localhost:3001` (configurable en `web/js/config.js`). Pega ahí también tu `GOOGLE_CLIENT_ID`.

## Tests
```bash
cd backend && npm test        # Jest (auth, payments, reservations, notifications)
cd web && npm test            # node --test (validadores, carrusel, tarjeta)
```

## Auditoría distribuida (RabbitMQ + microservicio + SSE + Kubernetes)

Trazabilidad completa de las 5 entidades principales (vinos, tiendas, usuarios, reservas, pagos):
el backend publica un evento por cada escritura, un microservicio desacoplado lo persiste y lo
expone en tiempo real a un dashboard vía Server-Sent Events. Todo el ecosistema se contenedoriza
y se orquesta en Kubernetes.

### Arquitectura

```
                         ┌─────────────────────────────────────────┐
 Navegador ────────────▶ │   Ingress (NGINX)  conjunta3p.espe.edu.ec │
                         │  /api/audit → audit-service (x2)          │
                         │  /dashboard → dashboard (nginx)            │
                         │  /api       → backend                     │
                         └─────────────────────────────────────────┘
                                │                  │              │
                     ┌──────────┘                  │              └──────────┐
                     ▼                              ▼                        ▼
              backend (NestJS)             audit-service (NestJS, x2)   dashboard (nginx)
              publica en el exchange         consume "audit.persist"    JS vanilla + EventSource
              topic "audit.events"           (competitiva, ack manual,
              (amqp-connection-manager,      sin duplicar) + cola de
              nunca bloquea el request       broadcast propia por pod
              si RabbitMQ no responde)       (para que el 100% de los
                     │                       eventos llegue a cada
                     │                       stream SSE, sin importar
                     ▼                       a qué pod esté pegado)
              RabbitMQ (StatefulSet+PVC)  ◀───────────┘
                     ▲
                     │
              PostgreSQL (StatefulSet+PVC, 1 instancia, 2 bases lógicas)
              cavalocal (backend) · cavalocal_audit (audit-service)
```

**Por qué dos colas en RabbitMQ:** con 2 réplicas de `audit-service` compitiendo por una sola cola,
cada mensaje se persiste una única vez (correcto), pero el navegador conectado por SSE queda pegado
a un solo pod durante toda la conexión — si solo existiera esa cola, se perdería en el dashboard
todo lo que procesó el otro pod. Por eso cada pod también declara una cola `exclusive`/`auto-delete`
propia enlazada al mismo exchange, solo para alimentar su stream SSE local: persistencia sin
duplicar + tiempo real completo en cualquier pod al que te conectes.

### Eventos publicados

El backend publica en el exchange topic `audit.events` (routing key `entidad.accion`, p. ej.
`reservation.create`) con el mensaje `{ entity, action, userId, userEmail, timestamp, data }`:

| Entidad | Dónde se publica |
|---|---|
| `User` | `backend/src/modules/auth/auth.service.ts` (registro, login con Google, reset de contraseña) |
| `Wine` / `Establishment` | `backend/src/modules/catalog/admin/*` — endpoints `/admin/wines` y `/admin/establishments` (solo rol `ADMIN`; el catálogo no tenía escrituras propias) |
| `Reservation` | `backend/src/modules/reservations/reservations.service.ts` (crear, pagar, cancelar, expirar) |
| `Payment` | mismo `payReservation()`, como evento adicional al confirmar el cobro de la seña |

Si RabbitMQ no responde, el backend **no falla la petición**: `amqp-connection-manager` reintenta
la conexión solo y bufferea los mensajes en memoria hasta reconectar.

### Levantar el clúster completo (Minikube)

Requiere Docker, `kubectl` y `minikube` instalados.

```bash
bash k8s/scripts/deploy.sh
```

Ese script:
1. Habilita el addon de Ingress de Minikube.
2. Construye las 3 imágenes (`backend`, `audit-service`, `dashboard`) **dentro** del daemon Docker
   de Minikube (`eval $(minikube docker-env)`), así no hace falta un registry.
3. Aplica todo `k8s/` (`kubectl apply -f k8s/`).
4. Espera a que los pods estén `Ready` y muestra la IP de Minikube.

Para destruir todo (incluye los PVC, se pierde la data): `bash k8s/scripts/destroy.sh`.

### Configurar el dominio local

Con la IP que imprime `deploy.sh` (o `minikube ip`), agrega esta línea a tu archivo hosts:

```
<IP-DE-MINIKUBE>  conjunta3p.espe.edu.ec
```

- **Windows**: editar `C:\Windows\System32\drivers\etc\hosts` como Administrador.
- **Linux/macOS**: `sudo nano /etc/hosts`.

Luego:
- Dashboard: http://conjunta3p.espe.edu.ec/dashboard
- API de auditoría: http://conjunta3p.espe.edu.ec/api/audit
- Backend: http://conjunta3p.espe.edu.ec/api/health

### Variables de entorno / Secrets

`k8s/10-configmap.yaml` trae la configuración no sensible (hosts internos, puertos, `WEB_BASE_URL`).
`k8s/11-secrets.yaml` trae credenciales de desarrollo listas para que `kubectl apply -f k8s/`
funcione sin pasos manuales (usuario/clave de Postgres y RabbitMQ, `JWT_SECRET`). Para un entorno
real, reemplaza esos valores antes de aplicar (o inyéctalos con `kubectl create secret` /
un gestor de secretos) — **no** son para producción. `DATABASE_URL` y `RABBITMQ_URL` se arman
dentro de cada Deployment por interpolación de variables (`$(POSTGRES_USER)`, etc.), no se
duplican como strings completos en el Secret.

### Verificar que funciona

```bash
kubectl -n cavalocal get pods                     # todos Running, READY 1/1 o 2/2
kubectl -n cavalocal scale deployment audit-service --replicas=2
curl http://conjunta3p.espe.edu.ec/api/audit?entity=Reservation
curl -N http://conjunta3p.espe.edu.ec/api/audit/events/stream   # stream SSE (Ctrl+C para salir)
```

Realiza una acción en el backend (registrar usuario, crear/pagar una reserva) y confirma que
aparece en http://conjunta3p.espe.edu.ec/dashboard en menos de 2 segundos.

## Licencia
Privado / académico. Todos los derechos reservados a sus autores.
