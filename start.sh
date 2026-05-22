#!/usr/bin/env bash
set -euo pipefail

STACK_NAME="${STACK_NAME:-mini-dokploy}"
ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "==> Mini-Dokploy: one-command stack bootstrap"
echo "    Stack name: ${STACK_NAME}"

if ! docker info >/dev/null 2>&1; then
  echo "ERROR: Docker is not running. Start Docker Desktop and retry."
  exit 1
fi

if ! docker info 2>/dev/null | grep -q "Swarm: active"; then
  echo "==> Initializing Docker Swarm (required for Docker services)..."
  docker swarm init 2>/dev/null || docker swarm init --advertise-addr 127.0.0.1
fi

echo "==> Building Mini-Dokploy image..."
docker build -t mini-dokploy:latest "${ROOT}"

echo "==> Deploying stack (Traefik + Mini-Dokploy)..."
docker stack deploy -c "${ROOT}/docker-stack.yml" "${STACK_NAME}"

echo ""
echo "Stack deployed. Waiting for services to start..."
sleep 5
docker stack services "${STACK_NAME}"

echo ""
echo "------------------------------------------------------------------------------"
echo "  UI:        http://dokploy.127.0.0.1.sslip.io"
echo "  Traefik:   http://127.0.0.1:8080/dashboard/"
echo ""
echo "  Deploy an app from the UI. Each deployment gets a URL like:"
echo "  http://app-<id>.127.0.0.1.sslip.io"
echo ""
echo "  Tear down: docker stack rm ${STACK_NAME}"
echo "------------------------------------------------------------------------------"
