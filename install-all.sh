#!/usr/bin/env bash
# Installs dependencies for every service. No Docker involved.
# Usage: ./install-all.sh
set -euo pipefail
cd "$(dirname "$0")"

for dir in services/*/; do
  name=$(basename "$dir")
  echo "== installing $name =="
  (cd "$dir" && npm install)
done

echo "All services installed."
