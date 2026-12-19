// headless Chrome site audit via CDP: node audit_cdp.mjs <url> <width> <height> [mobile]
// Exits 2 when the page is not at the width asked for (before or after the audit), 3/4 on a launch / run hang; audit_widths.mjs retries those.
// Never leaves Chrome running (2026-12-16): Chrome gets its own process group, killed with its temporary profile on every exit -
// normal, failed, drift, hang, thrown error, SIGINT / SIGTERM / SIGHUP. A runner killed outright (SIGKILL) cannot clean up, so each
// run first sweeps Chromes on an audit profile (this runner's prefix, or the older cdp<port> one) whose runner is gone (parent pid 1).
import { spawn, execFileSync } from 'node:child_process'; import { rmSync, readdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [url, w, h, mob] = process.argv.slice(2); const port = 9300 + Math.floor(Math.random() * 500);
const PREFIX = 'rr-audit-cdp-', AUDIT_PROFILE = new RegExp('--user-data-dir=(\\S*/' + PREFIX + '\\d+|/private/tmp/claude-\\d+/cdp\\d+)(\\s|$)');
for (const line of execFileSync('ps', ['-axo', 'pid=,ppid=,pgid=,command='], { encoding: 'utf8' }).split('\n')) {
  const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);   // only orphaned audit Chromes: never the visitor's own Chrome
  if (m && m[2] === '1' && /Google Chrome/.test(m[4]) && /--headless/.test(m[4]) && AUDIT_PROFILE.test(m[4])) { try { process.kill(-+m[3], 'SIGKILL') } catch { try { process.kill(+m[1], 'SIGKILL') } catch { } } }
}
{ const ps = execFileSync('ps', ['-axo', 'command='], { encoding: 'utf8' });   // profiles left by a swept or killed run: delete those no Chrome is using
  for (const d of readdirSync(tmpdir())) if (d.startsWith(PREFIX) && !ps.includes(join(tmpdir(), d))) try { rmSync(join(tmpdir(), d), { recursive: true, force: true }) } catch { } }
const profile = join(tmpdir(), PREFIX + port);
const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore', detached: true });
const cleanup = () => { try { process.kill(-ch.pid, 'SIGKILL') } catch { } try { rmSync(profile, { recursive: true, force: true }) } catch { } };
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(130));
process.on('uncaughtException', e => { console.log(JSON.stringify({ error: 'runner error: ' + e.message })); process.exit(5) });
process.on('unhandledRejection', e => { console.log(JSON.stringify({ error: 'runner error: ' + (e?.message || e) })); process.exit(5) });
// a Chrome that never opens its page or never finishes is stopped, so the runner can relaunch it (launch 60 s, whole run 10 min: a healthy run takes about 5 min with three in parallel)
const stop = (why, code) => { console.log(JSON.stringify({ error: why })); process.exit(code) };
const launchTimer = setTimeout(() => stop('launch timeout', 3), 60000); setTimeout(() => stop('run timeout', 4), 600000).unref();
let tabs; for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break } catch { await new Promise(r => setTimeout(r, 200)) } }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id] } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })) });
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: !!mob });
await send('Emulation.setFocusEmulationEnabled', { enabled: true });   // the page in front, as a visitor's: a box in use matches :focus (the clear buttons, 2026-12-18)
if (mob) { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' }) }
await send('Page.enable'); await send('Page.navigate', { url }); await new Promise(r => setTimeout(r, 4000)); await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: !!mob, screenWidth: +w, screenHeight: +h }); await send('Page.reload'); await new Promise(r => setTimeout(r, 6000));
// width guard (2026-12-16): the page must have the width asked for before the audit runs (parallel Chrome windows were seen to drift)
clearTimeout(launchTimer);
const vw = (await send('Runtime.evaluate', { expression: 'JSON.stringify([innerWidth,innerHeight,outerWidth])', returnByValue: true })).result?.result?.value;
if (JSON.parse(vw)[0] !== +w) { console.log(JSON.stringify({ error: 'width drift', asked: +w, got: JSON.parse(vw) })); ws.close(); process.exit(2) }
if (process.env.PROBE_ONLY) { console.log(JSON.stringify({ probe: JSON.parse(vw) })); ws.close(); process.exit(0) }
const res = await send('Runtime.evaluate', { expression: `(async()=>{const s=await (await fetch('tools/site_audit.js?'+Date.now())).text();const r=await eval(s);return JSON.stringify({ok:r.ok,fails:Object.keys(r.counts).filter(k=>!/checked$/.test(k)).map(k=>[k,r.counts[k]]),checked:Object.keys(r.counts).filter(k=>/checked$/.test(k)).length,groups:Object.keys(r.counts).filter(k=>/checked$/.test(k)),examples:r.examples?Object.fromEntries(Object.entries(r.examples).slice(0,6)):null})})()`, awaitPromise: true, returnByValue: true, timeout: 900000 });
// no audit result (seen 2026-12-19: the reply came back empty, intermittently, under parallel load): a failed try, so audit_widths retries it
if (typeof res.result?.result?.value !== 'string') { console.log(JSON.stringify({ error: 'no audit result', raw: JSON.stringify(res).slice(0, 400) })); ws.close(); process.exit(6) }
const vw2 = (await send('Runtime.evaluate', { expression: 'JSON.stringify([innerWidth,innerHeight,outerWidth])', returnByValue: true })).result?.result?.value;
console.log((v=>{try{const o=JSON.parse(v);o.width_before=JSON.parse(vw);o.width_after=JSON.parse(vw2);if(o.width_after[0]!==+w)o.error='width drift during audit';return JSON.stringify(o)}catch{return v}})(res.result?.result?.value) ?? JSON.stringify(res.result).slice(0, 2000)); ws.close(); process.exit(0);
