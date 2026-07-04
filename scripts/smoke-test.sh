#!/usr/bin/env bash
# Hits /health and /ready on every service and prints the result.
# Usage: ./scripts/smoke-test.sh
set -uo pipefail

declare -A PORTS=(
  [auth-service]=4001
  [user-service]=4002
  [order-service]=4003
  [payment-service]=4004
  [inventory-service]=4005
  [notification-service]=4006
  [shipping-service]=4007
  [catalog-service]=4008
  [cart-service]=4009
  [review-service]=4010
  [search-service]=4011
)

fail=0

for name in "${!PORTS[@]}"; do
  port="${PORTS[$name]}"

  health_code=$(curl -s -o /tmp/health_body -w "%{http_code}" "http://localhost:${port}/health")
  ready_code=$(curl -s -o /tmp/ready_body -w "%{http_code}" "http://localhost:${port}/ready")

  echo "== ${name} (port ${port}) =="
  echo "  /health -> ${health_code} $(cat /tmp/health_body)"
  echo "  /ready  -> ${ready_code} $(cat /tmp/ready_body)"

  if [ "$health_code" != "200" ]; then
    echo "  !! expected /health = 200"
    fail=1
  fi
  if [ "$ready_code" != "200" ] && [ "$ready_code" != "503" ]; then
    echo "  !! expected /ready in {200,503}, got ${ready_code}"
    fail=1
  fi
done

exit $fail
