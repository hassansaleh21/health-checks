#!/usr/bin/env bash
# Starts all 11 services as plain background `node` processes. No Docker.
# Logs go to logs/<service>.log, PIDs to .pids/<service>.pid.
# Usage: ./start-all.sh
set -uo pipefail
cd "$(dirname "$0")"

mkdir -p logs .pids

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

for name in "${!PORTS[@]}"; do
  port="${PORTS[$name]}"
  dir="services/$name"

  if [ ! -d "$dir/node_modules" ]; then
    echo "!! $name has no node_modules yet -- run ./install-all.sh first"
    continue
  fi

  SERVICE_NAME="$name" PORT="$port" \
    nohup node "$dir/src/index.js" > "logs/$name.log" 2>&1 &
  echo $! > ".pids/$name.pid"
  echo "started $name (pid $!, port $port) -> logs/$name.log"
done

echo ""
echo "All services starting. Give them a couple seconds, then try:"
echo "  curl -i http://localhost:4001/health"
echo "  curl -i http://localhost:4001/ready"
echo "Or run ./scripts/smoke-test.sh to check all 11 at once."
echo "Stop everything with ./stop-all.sh"
