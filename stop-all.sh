#!/usr/bin/env bash
# Stops every service started by start-all.sh.
# Usage: ./stop-all.sh
set -uo pipefail
cd "$(dirname "$0")"

if [ ! -d .pids ]; then
  echo "No .pids directory found -- nothing appears to be running."
  exit 0
fi

for pidfile in .pids/*.pid; do
  [ -e "$pidfile" ] || continue
  name=$(basename "$pidfile" .pid)
  pid=$(cat "$pidfile")
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid"
    echo "stopped $name (pid $pid)"
  else
    echo "$name (pid $pid) was not running"
  fi
  rm -f "$pidfile"
done

echo "Done."
