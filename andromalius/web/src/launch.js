// Launches a tax token whose royalty goes to The Coil. The vault is part of the launch and cannot be changed afterwards.
import { encodeAbiParameters, encodePacked, keccak256, parseAbi, parseAbiParameters, parseEther, parseEventLogs, stringToHex, zeroAddress, zeroHash } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { CHAIN, CORE, COIL_TEMPLATE, PULSE_COIL, OPEN_APPROVER, PRESET, WBNB } from './config.js';
import { pub, send, account } from './chain.js';

const DAY = 86400;
export const PACES = { quick: { step: 120, vote: 60, absent: 60 * DAY }, week: { step: 7 * DAY, vote: 3600, absent: 60 * DAY } };
export const TERMS = { supply: 10_000_000_000n, sold: 8_000_000_000n, goal: '0.01', tax: 100n, royalty: 90n, holders: 10n };
const ABI = parseAbi(['function createToken(bytes, bytes) payable returns (address)',
  'event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)']);
const ARGS = parseAbiParameters(['Launch data', 'struct Launch { uint256 requestId; uint256 presetId; uint256 validTimestamp; uint256 createFee; uint256 presaleQuote; bool antiSniperEnabled; address partner; Init init; }', 'struct Init { string name; string symbol; string tokenUri; uint256 maxSupply; uint256 saleAmount; uint256 raiseAmount; address quoteAsset; bytes32 tokenSalt; bytes tokenParams; bytes vaultParams; bytes curveParams; bytes tradeParams; bytes migrateParams; bytes customDataParams; }']);
const TAX = parseAbiParameters(['Tax data', 'struct Tax { address founder; uint256 buyFeeRate; uint256 sellFeeRate; uint256 rateFounder; uint256 rateHolder; uint256 rateBurn; uint256 rateLiquidity; uint256 minShare; bytes32 taxVaultTypeId; bytes taxVaultInitParams; }']);
const VAULT = parseAbiParameters(['Vault data', 'struct Vault { address template; bytes init; }']);
const E18 = 10n ** 18n, FORWARD_VAULT = keccak256(stringToHex('SafuSkill.ForwardVault.v1'));

/** Everything a launch says, in OpenFour's own encoding. The vault names `creator` as the only wallet that can ask for the royalty. */
export function launchArgs({ name, symbol, pace, creator, now, id }) {
  const p = PACES[pace], init = encodeAbiParameters(parseAbiParameters('address, uint64, uint64, uint64'), [creator, BigInt(p.step), BigInt(p.vote), BigInt(p.absent)]);
  const tokenParams = encodeAbiParameters(TAX, [{ founder: creator, buyFeeRate: TERMS.tax, sellFeeRate: TERMS.tax, rateFounder: TERMS.royalty, rateHolder: TERMS.holders, rateBurn: 0n, rateLiquidity: 0n, minShare: 10_000n * E18, taxVaultTypeId: FORWARD_VAULT, taxVaultInitParams: encodeAbiParameters(VAULT, [{ template: PULSE_COIL || COIL_TEMPLATE, init }]) }]);
  return encodeAbiParameters(ARGS, [{ requestId: id, presetId: PRESET, validTimestamp: BigInt(now + 3600), createFee: 0n, presaleQuote: 0n, antiSniperEnabled: false, partner: zeroAddress,
    init: { name, symbol, tokenUri: '', maxSupply: TERMS.supply * E18, saleAmount: TERMS.sold * E18, raiseAmount: parseEther(TERMS.goal), quoteAsset: WBNB, tokenSalt: zeroHash, tokenParams, vaultParams: '0x', curveParams: '0x', tradeParams: '0x', migrateParams: '0x', customDataParams: '0x' } }]);
}

/** Sends the launch from the connected wallet and answers with the address of the new token. */
export async function launch({ name, symbol, pace }, say) {
  const creator = account(), id = BigInt(Date.now()) * 1_000_000n + BigInt(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000), now = Number((await pub.getBlock()).timestamp);
  const args = launchArgs({ name, symbol, pace, creator, now, id });
  const raw = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', BigInt(CHAIN.id), creator, keccak256(args)]));
  const hash = await send(CORE, ABI, 'createToken', [args, await privateKeyToAccount(OPEN_APPROVER).signMessage({ message: { raw } })], say);
  const { logs } = await pub.getTransactionReceipt({ hash }), token = parseEventLogs({ abi: ABI, logs, eventName: 'TokenCreated' }).find(l => l.address.toLowerCase() === CORE)?.args.token;
  if (!token) throw new Error('no token in the receipt');
  for (let i = 0; i < 12 && !await pub.getCode({ address: token }); i++) await new Promise(ok => setTimeout(ok, 1000)); // public nodes can lag a block behind
  return { token, hash };
}
