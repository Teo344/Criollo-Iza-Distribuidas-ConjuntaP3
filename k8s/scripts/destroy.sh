#!/usr/bin/env bash
# Elimina todos los recursos del namespace cavalocal (incluye PVCs: se pierde la data).
# Uso: bash k8s/scripts/destroy.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

kubectl delete namespace cavalocal --ignore-not-found
echo "==> Namespace cavalocal eliminado (Deployments, StatefulSets, PVCs, Ingress, etc.)."
