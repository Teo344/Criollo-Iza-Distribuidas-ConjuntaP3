# CavaLocal

Marketplace intermediario de vinos para Caracas: descubre etiquetas, compara precios entre tiendas y **reserva** en la más cercana pagando una **seña online**; la **factura llega por correo**.

> Proyecto en desarrollo. Identidad: burdeos `#641E2E` · dorado `#C2912B` · crema `#F3ECDD`.

> **Parcial 3 — Sistemas Distribuidos (Evaluación Conjunta):** la entrega de
> auditoría distribuida (RabbitMQ + microservicio `ms-audit` + dashboard SSE +
> Kubernetes/Ingress) se despliega con las instrucciones de la sección
> **[Despliegue en Kubernetes](#despliegue-en-kubernetes-parcial-3--evaluación-conjunta)**
> (abajo). Detalle extendido en **[PARCIAL3.md](PARCIAL3.md)**.

---

# Despliegue en Kubernetes (Parcial 3 — Evaluación Conjunta)

Sistema de auditoría distribuida: el **backend** publica eventos en **RabbitMQ**,
el microservicio **ms-audit** los consume con **ACK manual** y los persiste en
**PostgreSQL**, y un **dashboard SSE** los muestra en tiempo real. Todo se
orquesta en **Kubernetes** con un **Ingress** para el dominio
`conjunta3p.espe.edu.ec`.

## Arquitectura

```
                        ┌──────────────────────────────────────────────┐
                        │   Ingress NGINX  (conjunta3p.espe.edu.ec)     │
                        └──┬─────────┬───────────┬────────────┬─────────┘
                   /       │  /api   │ /api/audit│ /dashboard │
                   ▼       ▼         ▼           ▼
             ┌─────────┐┌────────┐┌──────────┐┌──────────┐
             │frontend ││backend ││ ms-audit ││dashboard │
             │ (nginx) ││(NestJS)││ (Node)   ││ (nginx)  │
             │  :80    ││ :3001  ││ :4000 x2 ││  :80     │
             └─────────┘└───┬────┘└────┬─────┘└──────────┘
                            │ publica  │ consume (ACK manual)
                            ▼          ▼
                        ┌─────────────────────┐
                        │      RabbitMQ       │  exchange: audit.events (topic)
                        │  :5672 / :15672    │  cola durable: audit_queue
                        └─────────────────────┘  binding: audit.#
                            │              │
                     escribe▼              ▼escribe
                        ┌─────────────────────┐
                        │  PostgreSQL (:5432) │  db `cavalocal` (backend)
                        │  StatefulSet + PVC  │  db `audit`     (ms-audit)
                        └─────────────────────┘
```

**Pods/Deployments:** `frontend`, `backend`, `ms-audit` (2 réplicas), `dashboard`,
`rabbitmq` (Deployments) y `postgres` (StatefulSet + PVC).
**Services (ClusterIP):** `frontend`, `backend`, `ms-audit`, `dashboard`,
`rabbitmq`, `postgres` — resueltos por DNS interno (`backend.default.svc.cluster.local`, etc.).

## Requisitos previos

- **Docker** (para construir las imágenes).
- **kubectl**.
- **Minikube** *o* **Kind** (cualquiera de los dos).

> Las 4 imágenes (`cavalocal/backend`, `cavalocal/ms-audit`, `cavalocal/dashboard`,
> `cavalocal/frontend`) se construyen **localmente** y se cargan en el clúster; no
> se descargan de ningún registro. Los Deployments usan `imagePullPolicy: IfNotPresent`.

---

## Opción rápida (scripts)

| Sistema | Comando |
|---|---|
| **Linux / macOS** (Minikube) | `./deploy.sh` |
| **Windows** (Minikube, PowerShell) | `.\deploy.ps1` |

Los scripts: inician Minikube + Ingress, **esperan a que el Ingress Controller
esté listo**, construyen las 4 imágenes dentro de Minikube, aplican `k8s/` y
esperan los rollouts. Al final imprimen la línea para el archivo `hosts`.

Para limpiar: `./destroy.sh` (agrega `--all` para borrar el PVC de PostgreSQL).

---

## Opción manual paso a paso

### 1) Iniciar el clúster **y el Ingress Controller**

**Minikube** (Linux, macOS o Windows):
```bash
minikube start --driver=docker --addons=ingress
# Si el disco está por encima del ~90%, Minikube aborta con un aviso; en ese caso
# agrega --force:  minikube start --driver=docker --force --addons=ingress
#
# Esperar a que el Ingress Controller esté LISTO (evita que 'kubectl apply' falle
# por el webhook de admisión del Ingress):
kubectl wait --namespace ingress-nginx \
  --for=condition=Ready pod \
  --selector=app.kubernetes.io/component=controller --timeout=180s
```

**Kind** (alternativa):
```bash
kind create cluster --name cavalocal --config kind-config.yaml
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
kubectl wait --namespace ingress-nginx \
  --for=condition=Ready pod \
  --selector=app.kubernetes.io/component=controller --timeout=180s
```

### 2) Construir y **cargar** las 4 imágenes en el clúster

**Minikube — Linux/macOS** (construye directo dentro de Minikube):
```bash
eval $(minikube docker-env)
docker build -t cavalocal/backend:latest   backend/
docker build -t cavalocal/ms-audit:latest  ms-audit/
docker build -t cavalocal/dashboard:latest dashboard/
docker build -t cavalocal/frontend:latest  web/
```

**Minikube — Windows (PowerShell):**
```powershell
& minikube -p minikube docker-env --shell powershell | Invoke-Expression
docker build -t cavalocal/backend:latest   backend/
docker build -t cavalocal/ms-audit:latest  ms-audit/
docker build -t cavalocal/dashboard:latest dashboard/
docker build -t cavalocal/frontend:latest  web/
```

**Kind** (construye con tu Docker local y carga en el clúster):
```bash
docker build -t cavalocal/backend:latest   backend/
docker build -t cavalocal/ms-audit:latest  ms-audit/
docker build -t cavalocal/dashboard:latest dashboard/
docker build -t cavalocal/frontend:latest  web/
for img in backend ms-audit dashboard frontend; do
  kind load docker-image cavalocal/$img:latest --name cavalocal
done
```

> Alternativa Minikube (sin `docker-env`): construir con Docker local y luego
> `minikube image load cavalocal/backend:latest` (repetir por cada imagen).

### 3) Aplicar los manifiestos (un solo comando)

```bash
cd k8s
kubectl apply -f .
```

> La carpeta `k8s/` contiene **solo** manifiestos YAML (nada de READMEs ni otros
> archivos), de modo que `kubectl apply -f .` no falla. Los recursos se aplican en
> orden (`01-configmap`, `02-secret`, `10-postgres`, … `60-ingress`).

### 4) Verificar que todo está arriba

```bash
kubectl get pods            # todos Running / READY
kubectl get svc,ingress
```

### 5) Configurar el dominio local `conjunta3p.espe.edu.ec`

**Linux / macOS (Minikube con driver docker):**
```bash
echo "$(minikube ip)   conjunta3p.espe.edu.ec" | sudo tee -a /etc/hosts
```

**Windows (Minikube) o cualquier caso con Kind:**
- Edita `C:\Windows\System32\drivers\etc\hosts` (Bloc de notas **como Administrador**)
  o `/etc/hosts`, y añade una línea:
  - **Kind:** `127.0.0.1   conjunta3p.espe.edu.ec`
  - **Minikube en Windows/macOS:** ejecuta en otra terminal `minikube tunnel`
    (deja corriendo, pide admin/sudo) y usa `127.0.0.1   conjunta3p.espe.edu.ec`.
  - **Minikube en Linux:** usa la IP de `minikube ip` (p. ej. `192.168.49.2   conjunta3p.espe.edu.ec`).

### 6) Probar en el navegador / con curl

| URL | Servicio |
|---|---|
| http://conjunta3p.espe.edu.ec/ | Frontend CavaLocal |
| http://conjunta3p.espe.edu.ec/dashboard/ | Dashboard SSE de auditoría |
| http://conjunta3p.espe.edu.ec/api/health | Health del backend |
| http://conjunta3p.espe.edu.ec/api/audit | API de auditoría (JSON, con filtros) |
| http://conjunta3p.espe.edu.ec/api/audit/health | Health de ms-audit |

Genera un evento y compruébalo en el dashboard/API:
```bash
# Registra un usuario → el backend publica 'user.created' en RabbitMQ
curl -X POST http://conjunta3p.espe.edu.ec/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ana","email":"ana@demo.com","password":"secret123"}'

# El microservicio ya lo consumió y persistió:
curl 'http://conjunta3p.espe.edu.ec/api/audit?entity=user&action=created'
```
El dashboard (abierto en el navegador) reflejará el evento en **≤ 2 s** vía SSE.

---

## Rutas del Ingress

| Path | Servicio destino | Descripción |
|---|---|---|
| `/api/audit` | `ms-audit:4000` | API REST + SSE de auditoría |
| `/api` | `backend:3001` | API principal de CavaLocal |
| `/dashboard` | `dashboard:80` | Monitor SSE |
| `/` | `frontend:80` | Web CavaLocal |

NGINX escoge el **prefijo más largo**, por eso `/api/audit` gana sobre `/api`
(sin reescrituras). El Ingress incluye anotaciones para SSE
(`proxy-buffering: off`, timeouts largos).

## Variables de entorno y Secrets

- **`k8s/01-configmap.yaml`** (`cavalocal-config`): valores **no sensibles**
  (nombre de BD, exchange/cola/binding de RabbitMQ, puertos, `NODE_ENV`, CORS).
- **`k8s/02-secret.yaml`** (`cavalocal-secret`): **credenciales** (usuario/clave de
  PostgreSQL y RabbitMQ, `JWT_SECRET`) y las cadenas de conexión
  `DATABASE_URL`, `AUDIT_DATABASE_URL`, `RABBITMQ_URL`.

Los pods las inyectan con `envFrom`/`valueFrom` (`configMapKeyRef` y
`secretKeyRef`), nunca hardcodeadas en el código.

## Escalado del microservicio (2 réplicas sin duplicar)

`ms-audit` corre con `replicas: 2`. Ambas réplicas comparten la **misma cola
durable** `audit_queue` en RabbitMQ (patrón *competing consumers*): cada mensaje
lo procesa **una sola** réplica. Para comprobarlo:
```bash
kubectl get pods -l app=ms-audit          # 2 pods
kubectl scale deployment/ms-audit --replicas=3   # escalar en caliente
```

## Solución de problemas

| Síntoma | Causa / Solución |
|---|---|
| `kubectl apply` falla con *"failed calling webhook ... ingress-nginx-admission"* | El Ingress Controller aún no estaba listo. Ejecuta el `kubectl wait ...` del paso 1 y vuelve a aplicar. |
| Pods en `ImagePullBackOff` / `ErrImagePull` | No se cargaron las imágenes en el clúster. Repite el paso 2 (`docker-env`/`minikube image load`/`kind load`). |
| PVC de `postgres` en `Pending` | El clúster no tiene *StorageClass* por defecto. En Minikube: `minikube addons enable storage-provisioner default-storageclass`. |
| El dominio no responde | Revisa el `hosts`. En Minikube Win/macOS necesitas `minikube tunnel`. |

## Limpieza

```bash
kubectl delete -f k8s/          # o: ./destroy.sh
minikube delete                 # o: kind delete cluster --name cavalocal
```

---

## Estructura del repo

| Carpeta | Qué es | Stack |
|---|---|---|
| `web/` | **Frontend oficial** (e-commerce) | HTML/CSS/JS puro (ES modules), sin frameworks |
| `backend/` | **API REST** | NestJS + TypeScript + Prisma + PostgreSQL |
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

## Licencia
Privado / académico. Todos los derechos reservados a sus autores.
