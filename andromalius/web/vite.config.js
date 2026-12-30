import { PULSE_COIL } from './src/config.js';
// The Zama kit finds its own WebAssembly files by relative path, so Vite must not pre-bundle it.
export const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };
// The pages describe the vault that needs trading. They must not go online before that vault is on testnet.
const guard = { name: 'vault-first', buildStart() { if (process.env.VERCEL && !PULSE_COIL) this.error('PULSE_COIL in src/config.js is empty: put the new Coil on testnet first'); } };
export default { base: './', plugins: [guard], optimizeDeps: { exclude: ['@zama-fhe/sdk', '@fhevm/sdk'] }, worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 6000 }, server: { headers }, preview: { headers } };
