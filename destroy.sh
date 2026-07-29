#!/usr/bin/env bash
# =============================================================================
#  destroy.sh — Elimina todos los recursos de CavaLocal del cluster.
#  Uso:   ./destroy.sh          (borra los objetos, conserva minikube)
#         ./destroy.sh --all    (además elimina el PVC de PostgreSQL)
# =============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> Eliminando manifiestos..."
kubectl delete -f "$ROOT/k8s/" --ignore-not-found=true

if [[ "${1:-}" == "--all" ]]; then
  echo "==> Eliminando PVC de PostgreSQL (datos persistentes)..."
  kubectl delete pvc -l app=postgres --ignore-not-found=true
  kubectl delete pvc data-postgres-0 --ignore-not-found=true
fi

echo "==> Listo. Estado actual:"
kubectl get all
