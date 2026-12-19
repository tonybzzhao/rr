// Site audit at the three reference widths at once: node tools/audit_widths.mjs <url> [375m,934,1400]
// Each width runs audit_cdp.mjs in its own Chrome; a width that drifts or hangs is relaunched (3 tries). A run whose
// check-group count is off (96; the phone view 95: it has no details-open map view and no current-station capsules) fails, so a skipped section cannot pass unseen.
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [url, list = '375m,934,1400'] = process.argv.slice(2), runner = fileURLToPath(new URL('audit_cdp.mjs', import.meta.url));
const GROUPS = { mobile: 113, desktop: 114 }, HEIGHT = { 375: 812, 934: 1100, 1400: 900 };   // the reference viewports
const kids = new Set();   // a stopped wrapper stops its runners, and each runner closes its own Chrome
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { for (const k of kids) try { k.kill('SIGTERM') } catch { } process.exit(130) });
const once = (w, mob, h) => new Promise(r => { let o = ''; const p = spawn(process.execPath, [runner, url, w, h, ...(mob ? ['m'] : [])]); kids.add(p); p.on('close', () => kids.delete(p)); p.stdout.on('data', d => o += d); p.on('close', () => { try { r(JSON.parse(o.trim().split('\n').pop())) } catch { r({ error: 'no result', raw: o.slice(-300) }) } }) });
const run = async spec => { const mob = spec.endsWith('m'), w = parseInt(spec), t0 = Date.now(); let res;
  const retried = [];
  for (let i = 1; i <= 3; i++) { res = await once(w, mob, HEIGHT[w] || 900); res.tries = i; if (!res.error) break; retried.push(res.error) }
  if (retried.length) res.retried = retried;
  const want = mob ? GROUPS.mobile : GROUPS.desktop; if (!res.error && res.checked !== want) res.error = `check groups ${res.checked}, expected ${want}`;
  res.width = spec; res.secs = Math.round((Date.now() - t0) / 1000); console.log(JSON.stringify(res)); return res };
const all = await Promise.all(list.split(',').map(run));
process.exit(all.every(r => !r.error && r.ok) ? 0 : 1);
