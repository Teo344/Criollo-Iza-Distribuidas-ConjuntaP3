# CavaLocal — Parcial 3: Evaluación Conjunta (Sistemas Distribuidos)

Sistema de **auditoría distribuida** para CavaLocal: el backend publica eventos de
auditoría en **RabbitMQ**, un **microservicio de auditoría** (ms-audit) los consume
con **ACK manual** y los persiste, y un **dashboard SSE** los muestra en tiempo real.
Todo se empaqueta en **Docker** y se orquesta en **Kubernetes** con **Ingress**.

---

## 1. Arquitectura

```
                                 ┌──────────────────────────────────────────────┐
                                 │            Ingress NGINX (host:               │
                                 │         conjunta3p.espe.edu.ec)               │
                                 └───┬───────────┬────────────┬─────────────┬────┘
                        /            │  /api      │ /api/audit │  /dashboard │
                        ▼            ▼            ▼            ▼             
                 ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐
                 │ frontend  │ │  backend  │ │ ms-audit  │ │ dashboard │
                 │ (nginx)   │ │ (NestJS)  │ │ (Node)    │ │ (nginx)   │
                 │  :80      │ │  :3001    │ │  :4000 x2 │ │  :80      │
                 └───────────┘ └─────┬─────┘ └─────┬─────┘ └───────────┘
                                     │ publica     │ consume (ACK manual)
                                     ▼             ▼
                                 ┌───────────────────────┐
                                 │      RabbitMQ         │  exchange topic: audit.events
                                 │   :5672 / :15672     │  cola durable:  audit_queue
                                 └───────────────────────┘  binding:       audit.#
                                     │                 │
                          escribe    ▼                 ▼  escribe
                                 ┌───────────────────────┐
                                 │   PostgreSQL (:5432) │  db `cavalocal` (backend)
                                 │   StatefulSet + PVC  │  db `audit`     (ms-audit)
                                 └───────────────────────┘
```

**Flujo de un evento:**
1. Un endpoint del backend modifica una entidad (vino, tienda, usuario, reserva, pago).
2. `AuditPublisherService` publica un mensaje en el exchange `audit.events` con
   routing key `audit.<entidad>.<acción>` (p. ej. `audit.reservation.created`).
3. `ms-audit` (2 réplicas, misma cola durable → **consumo competitivo**) recibe el
   mensaje, lo valida, lo **inserta en PostgreSQL** y sólo entonces hace **ACK**.
4. El dashboard, suscrito vía **SSE** a `/api/audit/stream`, recibe la nueva traza
   (polling de BD cada 1 s → funciona con cualquier réplica) y la pinta al instante.

---

## 2. Formato del mensaje de auditoría

```json
{
  "entity": "reservation",
  "action": "created",
  "userId": "clx123...",
  "userEmail": "ana@example.com",
  "timestamp": "2026-01-15T18:22:41.123Z",
  "data": { "reservationId": "...", "wineId": "...", "total": 42.5 }
}
```

- **entity** ∈ `wine | establishment | user | reservation | payment`
  (vinos, tiendas, usuarios, reservas, pagos).
- **action** ∈ `created | updated | deleted`.
- **routing key** = `audit.<entity>.<action>`, capturada por el binding `audit.#`.

El backend **nunca falla** si RabbitMQ está caído: el publisher atrapa errores,
reconecta con backoff y mantiene un **buffer en memoria** de mensajes pendientes.

---

## 3. Componentes

| Carpeta       | Componente        | Stack                         | Puerto |
|---------------|-------------------|-------------------------------|--------|
| `backend/`    | API principal     | NestJS + Prisma + PostgreSQL  | 3001   |
| `ms-audit/`   | Microservicio de auditoría | Node + Express + amqplib + pg | 4000   |
| `dashboard/`  | Monitor SSE       | HTML/CSS/JS + nginx           | 80     |
| `web/`        | Frontend CavaLocal| HTML/CSS/JS + nginx           | 80     |
| `k8s/`        | Manifiestos Kubernetes | YAML                     | —      |

### Endpoints de ms-audit (bajo `/api/audit`)
- `GET /api/audit/health` — health check.
- `GET /api/audit` — listado paginado con filtros: `entity`, `action`, `userId`,
  `userEmail`, `from`, `to`, `page`, `pageSize`.
- `GET /api/audit/stream` — **SSE** en tiempo real (reconexión con `Last-Event-ID`).
- `GET /api/audit/:id` — detalle completo (JSON) de una traza.

---

## 4. Alternativa rápida: Docker Compose (desarrollo local)

Para probar todo el flujo **sin Kubernetes** (útil para validar la auditoría E2E):

```bash
docker compose up --build          # levanta postgres, rabbitmq, backend, ms-audit, dashboard, frontend
```
- Frontend:  http://localhost:8080
- Dashboard: http://localhost:8081/dashboard/
- API:       http://localhost:3001/api/health
- ms-audit:  http://localhost:4000/api/audit/health
- RabbitMQ:  http://localhost:15672 (cavalocal / rabbit_pw)

Prueba del pipeline:
```bash
# Genera un evento user.created
curl -X POST http://localhost:3001/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ana","email":"ana@demo.com","password":"secret123"}'

# Verifica que ms-audit lo consumió y persistió
curl 'http://localhost:4000/api/audit?entity=user&action=created'
```

Parar todo: `docker compose down` (agrega `-v` para borrar el volumen de datos).

---

## 5. Despliegue en Kubernetes (Minikube)

### Requisitos
- Docker, `kubectl`, `minikube` (v1.30+).

### Opción A — script automatizado (recomendado)
```bash
./deploy.sh
```
El script: inicia minikube + addon ingress, construye las 4 imágenes dentro del
daemon de minikube, aplica `k8s/` y espera a que todo esté listo. Al final imprime
la línea que debes añadir a `/etc/hosts`.

### Opción B — manual
```bash
# 1. Cluster + ingress
minikube start --driver=docker --addons=ingress

# 2. Construir imágenes DENTRO de minikube (para que IfNotPresent las encuentre)
eval $(minikube -p minikube docker-env)
docker build -t cavalocal/backend:latest   backend/
docker build -t cavalocal/ms-audit:latest  ms-audit/
docker build -t cavalocal/dashboard:latest dashboard/
docker build -t cavalocal/frontend:latest  web/

# 3. Desplegar TODO (requisito: aplica sin errores)
kubectl apply -f k8s/

# 4. Ver estado
kubectl get pods -w
```

### Configurar el dominio en `/etc/hosts`
```bash
echo "$(minikube ip)   conjunta3p.espe.edu.ec" | sudo tee -a /etc/hosts
```

### Acceso
- Frontend:  http://conjunta3p.espe.edu.ec/
- Dashboard: http://conjunta3p.espe.edu.ec/dashboard/
- API:       http://conjunta3p.espe.edu.ec/api/health
- ms-audit:  http://conjunta3p.espe.edu.ec/api/audit/health
- RabbitMQ UI (opcional): `kubectl port-forward svc/rabbitmq 15672:15672` →
  http://localhost:15672 (cavalocal / rabbit_pw)

### Limpiar
```bash
./destroy.sh          # borra los objetos
./destroy.sh --all    # además borra el PVC de PostgreSQL
```

---

## 6. Cómo se cumplen los requisitos

| Requisito | Implementación |
|---|---|
| Publicar eventos de 5 entidades | `AuditPublisherService` instrumenta auth, catálogo (vinos), establecimientos (tiendas), reservas y pagos. |
| RabbitMQ + ACK manual | `ms-audit/src/consumer.js`: ACK sólo tras persistir; `nack` sin requeue si el mensaje es inválido, `nack` con requeue ante error de BD. |
| Persistencia de trazas | Tabla `audit_log` (entidad, acción, usuario, timestamp, `data` JSONB) en la BD `audit`. |
| API REST con paginación y filtros | `ms-audit/src/server.js` (`GET /api/audit`). |
| Dashboard SSE en tiempo real + reconexión | `dashboard/app.js` con `EventSource` y reconexión automática. |
| Filtros y detalle JSON en dashboard | Filtros por entidad/acción/usuario + modal de detalle. |
| Dockerizado | `Dockerfile` en backend, ms-audit, dashboard y web. |
| Kubernetes + Ingress | `k8s/` con Deployments/StatefulSet/Services + `60-ingress.yaml`. |
| Health checks | `readinessProbe` + `livenessProbe` (y `startupProbe` en backend) en todos los despliegues. |
| Escalado sin duplicar mensajes | ms-audit con `replicas: 2` compartiendo la cola durable `audit_queue` (competing consumers). |
| Backend resiliente si RabbitMQ cae | Publisher con try/catch, reconexión y buffer en memoria. |

---

## 7. Credenciales por defecto (definidas en `k8s/02-secret.yaml`)

| Servicio   | Usuario     | Contraseña      |
|------------|-------------|-----------------|
| PostgreSQL | `cavalocal` | `cavalocal_pw`  |
| RabbitMQ   | `cavalocal` | `rabbit_pw`     |

> Son valores de laboratorio versionados a propósito para reproducibilidad; en
> producción irían en un gestor de secretos.
