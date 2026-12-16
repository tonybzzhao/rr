// headless Chrome site audit via CDP: node audit_cdp.mjs <url> <width> <height> [mobile]
// Exits 2 when the page is not at the width asked for (before or after the audit), 3/4 on a launch / run hang; audit_widths.mjs retries those.
import { spawn } from 'node:child_process';
const [url, w, h, mob] = process.argv.slice(2); const port = 9300 + Math.floor(Math.random() * 500);
const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=/private/tmp/claude-501/cdp${port}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
// a Chrome that never opens its page or never finishes is stopped, so the runner can relaunch it (launch 60 s, whole run 10 min: a healthy run takes about 5 min with three in parallel)
const stop = (why, code) => { console.log(JSON.stringify({ error: why })); try { ch.kill() } catch { } process.exit(code) };
const launchTimer = setTimeout(() => stop('launch timeout', 3), 60000); setTimeout(() => stop('run timeout', 4), 600000).unref();
let tabs; for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break } catch { await new Promise(r => setTimeout(r, 200)) } }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id] } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })) });
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: !!mob });
if (mob) { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' }) }
await send('Page.enable'); await send('Page.navigate', { url }); await new Promise(r => setTimeout(r, 4000)); await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: !!mob, screenWidth: +w, screenHeight: +h }); await send('Page.reload'); await new Promise(r => setTimeout(r, 6000));
// width guard (2026-12-16): the page must have the width asked for before the audit runs (parallel Chrome windows were seen to drift)
clearTimeout(launchTimer);
const vw = (await send('Runtime.evaluate', { expression: 'JSON.stringify([innerWidth,innerHeight,outerWidth])', returnByValue: true })).result?.result?.value;
if (JSON.parse(vw)[0] !== +w) { console.log(JSON.stringify({ error: 'width drift', asked: +w, got: JSON.parse(vw) })); ws.close(); ch.kill(); process.exit(2) }
if (process.env.PROBE_ONLY) { console.log(JSON.stringify({ probe: JSON.parse(vw) })); ws.close(); ch.kill(); process.exit(0) }
const res = await send('Runtime.evaluate', { expression: `(async()=>{const s=await (await fetch('tools/site_audit.js?'+Date.now())).text();const r=await eval(s);return JSON.stringify({ok:r.ok,fails:Object.keys(r.counts).filter(k=>!/checked$/.test(k)).map(k=>[k,r.counts[k]]),checked:Object.keys(r.counts).filter(k=>/checked$/.test(k)).length,examples:r.examples?Object.fromEntries(Object.entries(r.examples).slice(0,6)):null})})()`, awaitPromise: true, returnByValue: true, timeout: 900000 });
const vw2 = (await send('Runtime.evaluate', { expression: 'JSON.stringify([innerWidth,innerHeight,outerWidth])', returnByValue: true })).result?.result?.value;
console.log((v=>{try{const o=JSON.parse(v);o.width_before=JSON.parse(vw);o.width_after=JSON.parse(vw2);if(o.width_after[0]!==+w)o.error='width drift during audit';return JSON.stringify(o)}catch{return v}})(res.result?.result?.value) ?? JSON.stringify(res.result).slice(0, 2000)); ws.close(); ch.kill();
