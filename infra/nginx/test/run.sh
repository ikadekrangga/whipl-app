#!/usr/bin/env bash
# Tests for the production Nginx config (TASKS.md T2.4):
#   (a) nginx -t (local and cloud)   (b) load balancing over 2 upstreams
#   (c) auth rate limit -> 429       (d) blocked internal endpoints -> 404
#   (e) security headers             (f) one upstream down -> requests still succeed
#   plus: gzip, JSON access log with request_id
# Usage: infra/nginx/test/run.sh   (needs docker compose and openssl)
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows: keep container paths as-is

# Relative paths only: native Windows tools (openssl, docker) do not understand /c/... paths.
cd "$(dirname "$0")"
compose=(docker compose -f compose.test.yml)
failures=0

cleanup() {
  "${compose[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf .certs
}
trap cleanup EXIT

# On GitHub Actions, failures also become annotations, which are readable without log access.
annotate() {
  echo "$1" >&2
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::error title=nginx-test::$1"; fi
}
nginx_logs() { "${compose[@]}" logs --no-log-prefix --tail 5 nginx 2>&1 | tr '\n' ' '; }
trap 'annotate "aborted at line $LINENO: $BASH_COMMAND | nginx: $(nginx_logs)"' ERR

pass() { echo "PASS $1"; }
fail() {
  annotate "FAIL $1"
  failures=$((failures + 1))
}
check() { # check <name> <command...>
  local name="$1"
  shift
  if "$@"; then pass "$name"; else fail "$name"; fi
}
client() { "${compose[@]}" exec -T client "$@"; }
curl_k() { client curl -sk --max-time 5 "$@"; }

mkdir -p .certs
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=nginx" \
  -keyout .certs/tls.key -out .certs/tls.crt >/dev/null 2>&1
chmod 644 .certs/tls.key # test-only key, readable by the nginx workers

if ! up_output="$("${compose[@]}" up -d --wait 2>&1)"; then
  annotate "compose up failed: $(tail -n 3 <<<"$up_output" | tr '\n' ' ') | nginx: $(nginx_logs)"
  exit 1
fi

# (a) configuration test in both modes
check "(a) nginx -t, NGINX_MODE=local" "${compose[@]}" exec -T nginx nginx -t -q
check "(a) nginx -t, NGINX_MODE=cloud" \
  "${compose[@]}" run --rm --no-deps -T -e NGINX_MODE=cloud nginx nginx -t -q

# (b) 20 requests are spread over both upstreams
hosts="$(client sh -c 'for i in $(seq 20); do curl -sk https://nginx/ | grep "^Hostname:"; done' | sort | uniq -c)"
echo "$hosts"
check "(b) load balanced over whoami-1 and whoami-2" \
  test "$(grep -cE 'Hostname: whoami-[12]' <<<"$hosts")" -eq 2

# (c) 10 fast requests to the auth zone hit the 5r/m limit
codes="$(client sh -c 'for i in $(seq 10); do curl -sk -o /dev/null -w "%{http_code}\n" -X POST https://nginx/api/v1/auth/login; done')"
check "(c) auth rate limit returns 429" grep -q '^429$' <<<"$codes"
limited="$(curl_k -i -X POST https://nginx/api/v1/auth/login)"
check "(c) 429 carries Retry-After" grep -qi '^retry-after: 60' <<<"$limited"
check "(c) 429 body is problem+json" grep -qi '^content-type: application/problem+json' <<<"$limited"

# (d) internal endpoints are not reachable from outside
check "(d) /api/v1/metrics -> 404" \
  test "$(curl_k -o /dev/null -w '%{http_code}' https://nginx/api/v1/metrics)" = 404
check "(d) /api/revalidate -> 404" \
  test "$(curl_k -o /dev/null -w '%{http_code}' -X POST https://nginx/api/revalidate)" = 404
check "(d) /api/revalidate/ and /api/revalidate?x -> 404" \
  test "$(curl_k -o /dev/null -w '%{http_code}' -X POST 'https://nginx/api/revalidate/')$(curl_k -o /dev/null -w '%{http_code}' -X POST 'https://nginx/api/revalidate?x=1')" = 404404

# (e) security headers, no version leak, no HSTS in local mode, HTTP redirects to HTTPS
# curl prints header lines with CRLF; strip CR so exact-line matches work with any grep.
headers="$(curl_k -I https://nginx/ | tr -d '\r')"
for header in 'X-Content-Type-Options: nosniff' 'Referrer-Policy: strict-origin-when-cross-origin' \
  'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()' \
  'Cross-Origin-Opener-Policy: same-origin' 'Cross-Origin-Resource-Policy: same-site' \
  'X-Frame-Options: DENY'; do
  # Basic regex on purpose: grep -iF aborts in some Git Bash builds; none of these
  # headers contain BRE metacharacters.
  check "(e) $header" grep -qi -- "$header" <<<"$headers"
done
check "(e) Server header without version" grep -qix 'server: nginx' <<<"$headers"
check "(e) no HSTS in local mode" bash -c '! grep -qi "^strict-transport-security" <<<"$1"' _ "$headers"
check "(e) HTTP redirects to HTTPS" \
  test "$(client curl -s -o /dev/null -w '%{http_code}' http://nginx/)" = 301

# gzip for text responses (brotli is done by Cloudflare at the edge)
encoding="$(curl_k -D - -o /dev/null -H 'Accept-Encoding: gzip' 'https://nginx/data?size=4096&unit=')"
check "gzip for text responses" grep -qi '^content-encoding: gzip' <<<"$encoding"

# JSON access log with request id
check "access log is JSON with request_id" \
  bash -c '"$@" logs nginx | grep -q "\"request_id\":\"[0-9a-f]\{32\}\""' _ "${compose[@]}"

# (f) one upstream down: requests keep succeeding
"${compose[@]}" stop whoami-2 >/dev/null 2>&1
codes="$(client sh -c 'for i in $(seq 10); do curl -sk -o /dev/null -w "%{http_code}\n" https://nginx/; done')"
sort <<<"$codes" | uniq -c
check "(f) whoami-2 stopped, 10/10 requests 200" test "$(grep -c '^200$' <<<"$codes")" -eq 10

if [ "$failures" -gt 0 ]; then
  echo "$failures check(s) failed" >&2
  exit 1
fi
echo "All Nginx checks passed"
