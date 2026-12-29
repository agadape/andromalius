// Zama's public key is 4.6 MB, and no ballot can be sealed without it. The page fetches it as soon as somebody starts a ballot, and says how far it is.
// Zama's kit asks for the same files again and gets them from the browser's cache.
const LIST = 'https://relayer.testnet.zama.org/v2/keyurl', QUIET = 20000;
/** Calls `tell(bytesHere, bytesInAll)`. A broken or silent download is started again, and the browser goes on where it stopped if it can. */
export async function fetchKey(tell, get = fetch, rest = ms => new Promise(r => setTimeout(r, ms)), quiet = QUIET) {
  const again = async job => { for (let i = 0; ; i++) { const stop = new AbortController; let t; const alive = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), quiet); };
    try { alive(); return await job(stop.signal, alive); } catch (e) { if (i > 3) throw e; await rest(1000 * (i + 1)); } finally { clearTimeout(t); } } };
  const open = async (url, signal) => { const r = await get(url, { signal }); if (!r.ok) throw new Error(`key ${r.status}`); return r; };
  const { response: { fheKeyInfo, crs } } = await again(async s => (await open(LIST, s)).json()), urls = [...fheKeyInfo.map(k => k.fhePublicKey.urls[0]), ...Object.values(crs).map(c => c.urls[0])];
  const here = urls.map(() => 0), all = urls.map(() => 0); let most = 0; const sum = l => l.reduce((a, b) => a + b, 0), show = () => { most = Math.max(most, sum(here)); tell(most, all.every(Boolean) ? sum(all) : 0); };
  await Promise.all(urls.map((url, i) => again(async (signal, alive) => {
    here[i] = 0; const r = await open(url, signal), body = r.body.getReader(); all[i] = Number(r.headers.get('content-length')) || 0;
    for (;;) { const { done, value } = await body.read(); if (done) break; alive(); here[i] += value.length; show(); }
  })));
}
