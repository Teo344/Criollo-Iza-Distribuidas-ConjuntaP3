#!/usr/bin/env bash
# Construye las 3 imágenes dentro del daemon Docker de Minikube y aplica todo k8s/.
# Uso: bash k8s/scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

echo "==> Habilitando el addon de ingress (si no está activo)..."
minikube addons enable ingress >/dev/null

echo "==> Apuntando el daemon Docker al de Minikube..."
eval "$(minikube docker-env)"

echo "==> Construyendo imágenes..."
docker build -t cavalocal-backend:local ./backend
docker build -t cavalocal-audit-service:local ./audit-service
docker build -t cavalocal-dashboard:local ./dashboard

echo "==> Aplicando manifiestos de k8s/..."
kubectl apply -f k8s/

echo "==> Esperando a que los pods estén listos (hasta 5 min)..."
kubectl -n cavalocal wait --for=condition=Ready pod --all --timeout=300s || true

echo "==> Estado actual:"
kubectl -n cavalocal get pods

MINIKUBE_IP="$(minikube ip)"
echo
echo "==> Listo. Agrega esta línea a tu archivo hosts si no lo has hecho:"
echo "    ${MINIKUBE_IP}  conjunta3p.espe.edu.ec"
echo "    Windows: C:\\Windows\\System32\\drivers\\etc\\hosts (como Administrador)"
echo
echo "==> Luego visita:"
echo "    http://conjunta3p.espe.edu.ec/dashboard"
echo "    http://conjunta3p.espe.edu.ec/api/audit"
echo "    http://conjunta3p.espe.edu.ec/api/health"
