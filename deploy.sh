#!/usr/bin/env bash
# =============================================================================
#  deploy.sh — Construye las imágenes y despliega CavaLocal en Kubernetes.
#  Uso:   ./deploy.sh
#  Requisitos: docker, kubectl, minikube (con el addon ingress habilitado).
# =============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST="conjunta3p.espe.edu.ec"

echo "==> 1/6  Verificando cluster minikube..."
if ! minikube status >/dev/null 2>&1; then
  echo "    minikube no está corriendo. Iniciando..."
  minikube start --driver=docker --force --addons=ingress
else
  echo "    minikube OK."
fi
minikube addons enable ingress >/dev/null 2>&1 || true

echo "==> 2/6  Esperando a que el Ingress Controller esté listo..."
# Evita que 'kubectl apply' del Ingress falle por el webhook de admisión.
kubectl wait --namespace ingress-nginx \
  --for=condition=Ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=180s || echo "    (aviso) el controller aún no está Ready; continúo."

echo "==> 3/6  Apuntando docker al daemon de minikube..."
eval "$(minikube -p minikube docker-env)"

echo "==> 4/6  Construyendo imágenes (dentro de minikube)..."
docker build -t cavalocal/backend:latest    "$ROOT/backend"
docker build -t cavalocal/ms-audit:latest   "$ROOT/ms-audit"
docker build -t cavalocal/dashboard:latest  "$ROOT/dashboard"
docker build -t cavalocal/frontend:latest   "$ROOT/web"

echo "==> 5/6  Aplicando manifiestos de Kubernetes..."
kubectl apply -f "$ROOT/k8s/"

echo "==> 6/6  Esperando a que los despliegues estén listos..."
kubectl rollout status statefulset/postgres --timeout=180s || true
kubectl rollout status deployment/rabbitmq  --timeout=180s || true
kubectl rollout status deployment/backend   --timeout=240s || true
kubectl rollout status deployment/ms-audit  --timeout=180s || true
kubectl rollout status deployment/dashboard --timeout=120s || true
kubectl rollout status deployment/frontend  --timeout=120s || true

IP="$(minikube ip)"
echo ""
echo "============================================================"
echo " Despliegue completado."
echo ""
echo " Agrega esta línea a tu /etc/hosts (requiere sudo):"
echo "     $IP   $HOST"
echo ""
echo " Luego abre en el navegador:"
echo "     http://$HOST/              (frontend CavaLocal)"
echo "     http://$HOST/dashboard/    (monitor de auditoría SSE)"
echo "     http://$HOST/api/health    (health del backend)"
echo "     http://$HOST/api/audit/health  (health de ms-audit)"
echo "============================================================"
