#!/bin/bash
# Runs OpenFour fork -> create -> buy/sell -> graduate on a local Anvil copy of BSC testnet. No real tBNB is used.
B="$(cd "$(dirname "$0")" && pwd)"; L="$B/../logs"; cd "$B/src/developer/fork-deploy" || exit 1
anvil --fork-url https://bsc-testnet-rpc.publicnode.com --port 8599 --chain-id 97 --timeout 8000 --retries 8 --fork-retry-backoff 300 --no-rate-limit --block-time 1 > "$L/o2_anvil.txt" 2>&1 & AP=$!
trap 'kill $AP; sed -i -E "s/0x[0-9a-f]{64}$/[anvil key]/" "$L/o2_anvil.txt"' EXIT
for i in $(seq 1 20); do cast chain-id --rpc-url http://127.0.0.1:8599 >/dev/null 2>&1 && break; sleep 1; done
# This public test account carries sweeper code on the real testnet, so clear it in the local copy.
for r in "anvil_setCode 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 0x" "anvil_setBalance 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 0x56BC75E2D63100000"; do cast rpc $r --rpc-url http://127.0.0.1:8599 >/dev/null; done
export RPC_URL=http://127.0.0.1:8599 DRY_RUN=0 DEPLOYER_PRIVATE_KEY=$(grep -m1 -oE '\(0\) 0x[0-9a-f]{64}' "$L/o2_anvil.txt" | cut -d' ' -f2)
S=$SECONDS; timeout 420 node fork-from-chain.js > "$L/o2_fork.txt" 2>&1; R=$?; echo "fork exit $R in $((SECONDS-S))s"; tail -12 "$L/o2_fork.txt" | cut -c1-250
[ $R = 0 ] || exit 1
S=$SECONDS; SELL=1 PRESET=bondingV1 timeout 400 node create-test-preset.js > "$L/o2_create.txt" 2>&1; echo "create exit $? in $((SECONDS-S))s"; tail -30 "$L/o2_create.txt" | cut -c1-250
