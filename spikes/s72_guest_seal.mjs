// S72. A guest wallet on the built page, with the new way of sending: gift, free tokens, permission, sealed ballot. Real transactions on BSC testnet, token QUICK.
import { camera, nap } from './tools/cam.mjs'; const c = await camera({ who: 'guest', scale: 1 }); let code = 1;
try {
  await c.go(process.argv[2] + '#0x40d5A414C532ffE88B3F8Df6248EbE36a5535660', 2500); await c.press('#act [data-do=connect]'); await c.press('#none [data-guest]');
  await c.until('tokens and the amount are in', `$('#amt')&&$('#amt').value.length>3&&!$('#ballot button.wide').disabled`, 90); await c.press('#ballot label:nth-of-type(1)'); await c.press('#ballot button.wide');
  await c.until('ballot sealed', `/Sealed and sent/.test($('#say').innerText)`, 100); console.log((await c.js(`return $('#act').innerText`)).slice(0, 260).replace(/\s+/g, ' '), await c.js(`return $('#say a')?.href`)); code = 0;
} catch (e) { console.log('STOPPED', e.message.slice(0, 700)); } console.log('errors', c.errors); await c.close(); process.exit(code);
