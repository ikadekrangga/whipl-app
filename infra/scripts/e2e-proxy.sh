#!/usr/bin/env bash
# Starts the HTTPS proxy the E2E tests use (infra/nginx/e2e.conf) on https://127.0.0.1:8443,
# in front of web (3000) and API (4000) on the host. Used locally (`pnpm e2e:proxy`) and in CI.
# The certificate is self-signed, valid for 127.0.0.1 and localhost only and renewed weekly;
# it lives in .e2e-certs/ (git-ignored) and never leaves this machine.
set -euo pipefail

image='nginx:1.30.8-alpine3.24@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3'
name='whipl-e2e-proxy'
port="${E2E_PROXY_PORT:-8443}"

# Docker on Windows (Git Bash) needs C:/... paths; elsewhere `pwd -W` does not exist.
root="$(cd "$(dirname "$0")/../.." && { pwd -W 2>/dev/null || pwd; })"
certs="${root}/.e2e-certs"
mkdir -p "$certs"

if [ ! -f "$certs/cert.pem" ] || [ -n "$(find "$certs/cert.pem" -mtime +6)" ] ||
  ! grep -q 'IP Address:127.0.0.1' <<<"$(openssl x509 -in "$certs/cert.pem" -noout -text)"; then
  MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj '/CN=localhost' \
    -addext 'subjectAltName=IP:127.0.0.1,DNS:localhost' \
    -keyout "$certs/key.pem" -out "$certs/cert.pem" 2>/dev/null
fi

docker rm -f "$name" >/dev/null 2>&1 || true
MSYS_NO_PATHCONV=1 docker run -d --name "$name" \
  -p "127.0.0.1:${port}:443" \
  --add-host host.docker.internal:host-gateway \
  -v "${root}/infra/nginx/e2e.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "${root}/infra/nginx/snippets:/etc/nginx/snippets:ro" \
  -v "${certs}:/etc/nginx/certs:ro" \
  "$image" >/dev/null

echo "E2E proxy: https://127.0.0.1:${port} (stop: docker rm -f ${name})"
