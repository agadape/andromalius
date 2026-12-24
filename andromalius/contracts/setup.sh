#!/usr/bin/env bash
# Installs pinned dependencies. Needs git, node and foundry.
set -euo pipefail
cd "$(dirname "$0")"
pin() { [ -d "lib/$1/.git" ] || git clone -q "$2" "lib/$1"; git -C "lib/$1" checkout -q "$3"; }
pin forge-fhevm https://github.com/zama-ai/forge-fhevm 062a5f037618206179addae3ef86f7d47a38ce18
pin forge-std https://github.com/foundry-rs/forge-std v1.14.0
npm ci --ignore-scripts
