#!/bin/bash
# Local Anvil copy of BSC testnet: create a tax token whose royalty goes to TakeoverVaultSpike, trade it, switch the recipient, claim.
B="$(cd "$(dirname "$0")" && pwd)"; L="$B/../logs"; U=http://127.0.0.1:8599; export NO_COLOR=1
anvil --fork-url https://bsc-testnet-rpc.publicnode.com --port 8599 --chain-id 97 --timeout 8000 --retries 8 --fork-retry-backoff 300 --no-rate-limit --block-time 1 > "$L/o3_anvil.txt" 2>&1 & AP=$!
trap 'kill $AP; sed -i -E "s/0x[0-9a-f]{64}$/[anvil key]/" "$L/o3_anvil.txt"' EXIT
for i in $(seq 1 20); do cast chain-id --rpc-url $U >/dev/null 2>&1 && break; sleep 1; done
# This public test account carries sweeper code on the real testnet, so clear it in the local copy.
for r in "anvil_setCode 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 0x" "anvil_setBalance 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 0x56BC75E2D63100000"; do cast rpc $r --rpc-url http://127.0.0.1:8599 >/dev/null; done
K=$(grep -m1 -oE '\(0\) 0x[0-9a-f]{64}' "$L/o3_anvil.txt" | cut -d' ' -f2); ME=$(cast wallet address $K)
export RPC_URL=$U DRY_RUN=0 DEPLOYER_PRIVATE_KEY=$K
OLD=0x000000000000000000000000000000000000a11c; NEW=0x000000000000000000000000000000000000b0b5
cd "$B/src/developer/fork-deploy"; timeout 420 node fork-from-chain.js > "$L/o3_fork.txt" 2>&1 || { echo "fork failed"; tail -3 "$L/o3_fork.txt" | cut -c1-200; exit 1; }; echo "fork ok ${SECONDS}s"
T=$(cd "$B/takeover" && forge create src/TakeoverVaultSpike.sol:TakeoverVaultSpike --rpc-url $U --private-key $K --broadcast 2>&1 | grep -oE 'Deployed to: 0x[0-9a-fA-F]{40}' | cut -d' ' -f3); echo "template $T"; [ -n "$T" ] || exit 1
FORWARD_VAULT=1 TAX_VAULT_TEMPLATE=$T TAX_VAULT_INIT_DATA=$(cast abi-encode 'f(address,address)' $OLD $ME) SELL=1 PRESET=bondingTaxV1 timeout 400 node create-test-preset.js > "$L/o3_create.txt" 2>&1; echo "create exit $? ${SECONDS}s"; tail -14 "$L/o3_create.txt" | cut -c1-220
TOKEN=$(node -e "const s=require('fs').readFileSync('out/create-test-preset-result.json','utf8');console.log((s.match(/\"token\"\s*:\s*\"(0x[0-9a-fA-F]{40})\"/)||[])[1]||'')"); echo "token $TOKEN"; [ -n "$TOKEN" ] || exit 1
c(){ cast call "$1" "$2" --rpc-url $U; }
F=$(c $TOKEN 'founder()(address)'); V=$(c $F 'clonedVault()(address)'); echo "founder $F vault $V recipient $(c $V 'recipient()(address)')"
echo "vault balance before: $(cast balance $V --rpc-url $U) wei"
cast send $V 'setRecipient(address)' $NEW --private-key $K --rpc-url $U --json | grep -oE '"status":"0x[01]"'; echo "recipient now $(c $V 'recipient()(address)')"
cast send $V 'claim()' --private-key $K --rpc-url $U --json | grep -oE '"status":"0x[01]"'
echo "old recipient $(cast balance $OLD --rpc-url $U) wei, new recipient $(cast balance $NEW --rpc-url $U) wei"
echo "stranger call: $(cast call $V 'setRecipient(address)' $OLD --from $OLD --rpc-url $U 2>&1 | grep -oE 'not controller' | head -1)"
