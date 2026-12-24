// npm run test:wallet serves the source with a test wallet. npm run test:bundle tries the real bundle behind the same headers as the host.
// "--mode bare" leaves the headers out, as a plain host would.
import fs from 'node:fs';
import base from '../vite.config.js';
import wallet from './wallet-plugin.js';

const hosted = Object.fromEntries(JSON.parse(fs.readFileSync('vercel.json', 'utf8')).headers[0].headers.map(h => [h.key, h.key === 'Content-Security-Policy' ? h.value.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'") : h.value])); // the test wallet is an inline script
export default ({ mode }) => ({ ...base, server: mode === 'bare' ? {} : base.server, preview: { headers: mode === 'bare' ? {} : hosted }, build: { ...base.build, outDir: 'dist-test', emptyOutDir: true }, plugins: [wallet()] });
