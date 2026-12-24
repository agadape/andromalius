import solc from 'solc'; import fs from 'fs';
const input = { language: 'Solidity', sources: { 'Vault.sol': { content: fs.readFileSync('Vault.sol', 'utf8') } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
const o = JSON.parse(solc.compile(JSON.stringify(input), { import: p => { try { return { contents: fs.readFileSync('node_modules/' + p, 'utf8') }; } catch (e) { return { error: e.message }; } } }));
for (const e of o.errors ?? []) if (e.severity === 'error') console.log(e.formattedMessage);
const c = o.contracts['Vault.sol'].SpikeVault; fs.writeFileSync('Vault.json', JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object })); console.log('compiled bytes', c.evm.bytecode.object.length / 2);
