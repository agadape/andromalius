import solc from 'solc'; import fs from 'fs';
const o = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'A.sol': { content: fs.readFileSync('AgentTreasury.sol', 'utf8') } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }), { import: p => { try { return { contents: fs.readFileSync('node_modules/' + p, 'utf8') }; } catch (e) { return { error: e.message }; } } }));
for (const e of o.errors ?? []) if (e.severity === 'error') { console.log(e.formattedMessage); process.exitCode = 1; }
if (!process.exitCode) { const c = o.contracts['A.sol'].AgentTreasury; fs.writeFileSync('AgentTreasury.json', JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object })); }
