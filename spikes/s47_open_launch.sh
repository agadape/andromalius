#!/usr/bin/env bash
# S47: can a wallet that is not ours launch a token held by The Coil? Runs on a local copy of BSC testnet, changes nothing public. Keys are made on the spot and thrown away.
cd "$(dirname "$0")"; K=openfour/src/developer/fork-deploy; L=http://127.0.0.1:8547; C=0xb9a687325b36675c9ed7c4a717458d488b7d0b28
anvil --fork-url https://bsc-testnet-rpc.publicnode.com --chain-id 97 --retries 8 --port 8547 --silent & AP=$!; trap 'kill $AP 2>/dev/null' EXIT
for i in $(seq 1 25); do cast chain-id --rpc-url $L >/dev/null 2>&1 && break; sleep 1; done; cast chain-id --rpc-url $L >/dev/null 2>&1 || { echo 'the local copy did not start'; exit 1; }
new() { cast wallet new --json | grep -oE '0x[0-9a-f]{64}' | head -1; }; APK=$(new); S=$(new); SA=$(cast wallet address $S); O=$(cast call $C "owner()(address)" --rpc-url $L)
cast rpc anvil_impersonateAccount $O --rpc-url $L >/dev/null; cast rpc anvil_setBalance $SA 0xde0b6b3a7640000 --rpc-url $L >/dev/null
cast send $C "setSigner(address)" $(cast wallet address $APK) --from $O --unlocked --rpc-url $L --legacy | grep ^status
export APPROVER_KEY=$APK FORK_JSON="C:/BNB Privacy/andromalius/openfour-testnet.json" RPC_URL=$L PRESET=bondingTaxV1 FORWARD_VAULT=1 TAX_VAULT_TEMPLATE=0xFa9FE8e07E8A40F60649fC867F260b847eC10702 DEPLOYER_PRIVATE_KEY=$S T_NAME=Stranger T_SYMBOL=STR RAISE_AMOUNT=0.01 BUY_BUDGET=0.012 TAX_VAULT_INIT_DATA=$(cast abi-encode "f(address,uint64,uint64,uint64)" $SA 120 60 5184000)
OUT=$(cd $K; node create-open.js 2>&1); echo "$OUT" | grep -E '"token"|"phase"|rror' | cut -c1-200; T=$(echo "$OUT" | grep '"token"' | grep -oE '0x[0-9a-fA-F]{40}')
V=$(cast call $(cast call $T "founder()(address)" --rpc-url $L) "clonedVault()(address)" --rpc-url $L); echo "creator wallet $SA"; echo "vault says creator, balance: $(cast call $V 'status()((address,uint256,uint256,uint256,uint256,uint256,uint8,uint8,bool,uint64,uint64,uint64,uint64,uint64,uint64))' --rpc-url $L)"
echo "the creator still has $(cast balance $SA --ether --rpc-url $L) of 1 BNB"
