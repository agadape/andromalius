// The Zama kit finds its own WebAssembly files by relative path, so Vite must not pre-bundle it.
export const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };
export default { base: './', optimizeDeps: { exclude: ['@zama-fhe/sdk', '@fhevm/sdk'] }, worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 6000 }, server: { headers }, preview: { headers } };
