# =============================================================================
#  deploy.ps1 — Despliegue de CavaLocal en Kubernetes (Minikube) en Windows.
#  Uso (PowerShell):   .\deploy.ps1
#  Requisitos: Docker Desktop, kubectl, minikube.
# =============================================================================
$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$Host_ = "conjunta3p.espe.edu.ec"

Write-Host "==> 1/6  Verificando cluster minikube..."
$status = (minikube status) 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host "    Iniciando minikube..."
  minikube start --driver=docker --force --addons=ingress
} else {
  Write-Host "    minikube OK."
}
minikube addons enable ingress | Out-Null

Write-Host "==> 2/6  Esperando a que el Ingress Controller este listo..."
kubectl wait --namespace ingress-nginx --for=condition=Ready pod `
  --selector=app.kubernetes.io/component=controller --timeout=180s

Write-Host "==> 3/6  Apuntando docker al daemon de minikube..."
& minikube -p minikube docker-env --shell powershell | Invoke-Expression

Write-Host "==> 4/6  Construyendo imagenes (dentro de minikube)..."
docker build -t cavalocal/backend:latest   "$Root/backend"
docker build -t cavalocal/ms-audit:latest  "$Root/ms-audit"
docker build -t cavalocal/dashboard:latest "$Root/dashboard"
docker build -t cavalocal/frontend:latest  "$Root/web"

Write-Host "==> 5/6  Aplicando manifiestos de Kubernetes..."
kubectl apply -f "$Root/k8s/"

Write-Host "==> 6/6  Esperando a que los despliegues esten listos..."
kubectl rollout status statefulset/postgres --timeout=180s
kubectl rollout status deployment/rabbitmq  --timeout=180s
kubectl rollout status deployment/backend   --timeout=240s
kubectl rollout status deployment/ms-audit  --timeout=180s
kubectl rollout status deployment/dashboard --timeout=120s
kubectl rollout status deployment/frontend  --timeout=120s

$Ip = (minikube ip)
Write-Host ""
Write-Host "============================================================"
Write-Host " Despliegue completado."
Write-Host ""
Write-Host " Agrega esta linea a C:\Windows\System32\drivers\etc\hosts"
Write-Host " (abre el Bloc de notas como Administrador):"
Write-Host "     $Ip   $Host_"
Write-Host ""
Write-Host " NOTA (driver docker en Windows): si el dominio no responde,"
Write-Host " ejecuta en otra terminal:  minikube tunnel"
Write-Host " y usa 127.0.0.1 en el hosts en lugar de la IP de minikube."
Write-Host ""
Write-Host " Luego abre:"
Write-Host "     http://$Host_/               (frontend)"
Write-Host "     http://$Host_/dashboard/     (dashboard SSE)"
Write-Host "     http://$Host_/api/audit      (API auditoria)"
Write-Host "============================================================"
