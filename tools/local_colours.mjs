// Plans Local line colours for every network (tools/local_colours.js, evaluated in the page) and writes the tally:
//   node tools/local_colours.mjs <site url> <report dir> [--only=Net1,Net2] [--apply]
// --only plans just those networks (e.g. the ones whose lines changed) and keeps every other network's colours as they are.
// Pass 1 may use any colour the white-letter rule allows; its new colours are merged where two are closer than ΔE 12, and
// pass 2 plans again with the palette plus those few. --apply writes the plan into js/rr-info.js and the new tokens into
// css/app.css (both between "local colour plan" markers), so the site and the plan cannot drift apart.
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), [url, out] = args.filter(a => !a.startsWith('--')), apply = args.includes('--apply'), FLOOR = +(args.find(a => a.startsWith('--floor='))?.slice(8) || 0) || undefined, site = dirname(dirname(fileURLToPath(import.meta.url)));
if (!url || !out) { console.error('usage: node tools/local_colours.mjs <site url> <report dir> [--floor=F] [--apply]'); process.exit(2) }
const port = 9800 + Math.floor(Math.random() * 150), profile = mkdtempSync(join(tmpdir(), 'rr-colours-'));
const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1400,900', 'about:blank'], { stdio: 'ignore', detached: true });
const cleanup = () => { try { process.kill(-ch.pid, 'SIGKILL') } catch { } try { rmSync(profile, { recursive: true, force: true }) } catch { } };
process.on('exit', cleanup); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));
let tabs; for (let i = 0; i < 100 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json() } catch { await new Promise(r => setTimeout(r, 200)) } }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id] } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })) });
const evaluate = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 900000 }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value };
await send('Page.enable'); await send('Page.navigate', { url });
for (let i = 0; i < 300; i++) { if (await evaluate("window.app?.dataset.rrReady==='true'")) break; await new Promise(r => setTimeout(r, 200)) }
const plan = opts => evaluate(`(async()=>{window.RR_COLOUR_OPTS=${JSON.stringify(opts)};const r=await eval(await (await fetch('tools/local_colours.js?'+Date.now())).text());delete r.dist;return JSON.stringify(r)})()`).then(JSON.parse);
const ONLY = args.find(a => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean);
const p1 = await plan({ restarts: 60, ...(ONLY ? { only: ONLY } : {}) });
// merge pass-1 colours closer than ΔE 12 (the most used one stays)
const merged = await evaluate(`(async()=>{window.RR_COLOUR_OPTS={only:[]};const r=await eval(await (await fetch('tools/local_colours.js?'+Date.now())).text());const t=${JSON.stringify(p1.newTokens)}.sort((a,b)=>b.uses-a.uses),keep=[];for(const x of t){if(keep.some(y=>r.dist(x.c,y)<12))continue;keep.push(x.c)}return JSON.stringify(keep)})()`).then(JSON.parse);
const p2 = await plan({ fresh: merged, restarts: 60, floor: FLOOR, ...(ONLY ? { only: ONLY } : {}) });
ws.close();
const levels = p2.report.filter(r => r.meetingPairs).map(r => r.after.level), reached = Math.min(...levels), floor = FLOOR ?? Math.floor(reached * 2) / 2;
if (reached < floor - 1e-9) { console.error(`floor ${floor} not reached: lowest level ${reached}`); process.exit(1) }
mkdirSync(out, { recursive: true });
const outlines = Object.fromEntries(Object.entries(p2.outlines).filter(([, v]) => v.length).map(([n, v]) => [n, v.join('')])), nOutline = Object.values(outlines).join('').length;
writeFileSync(join(out, 'local_colours.json'), JSON.stringify({ url, made: new Date().toISOString(), floor, need: p2.need, pass1New: p1.newTokens.length, plan: p2.plan, outlines, newTokens: p2.newTokens, report: p2.report, graph: p2.graph }, null, 1));
const row = r => `| ${r.network} | ${r.lines} | ${r.meetingPairs} (${r.kinds.join('/')}) | ${r.before.under10} → ${r.after.under10} | ${r.before.under20} → ${r.after.under20} | ${r.before.min ?? '–'} → ${r.after.min ?? '–'} | ${r.before.level ?? '–'} → ${r.after.level ?? '–'} | ${r.after.outlineSeparated} | ${r.changed.length ? r.changed.join(', ') : 'none'}${r.outlines?.length ? '; outline ' + r.outlines.join(' ') : ''} |`;
writeFileSync(join(out, 'local_colours.md'), `# Local line colours: before and after (${new Date().toISOString().slice(0, 10)})

Method (owner 2026-12-19, "fix color holistically"; Tokyo method): the letter identifies a line and colour is the second cue, so
colours must differ only where lines meet. Meeting kinds: **shared track** (at least 0.3 km of the same drawn track), **side by side**
(at least 2 km drawn within 0.6 km of each other), **station** (a shared station only). ΔE is CIEDE2000, the lower of the light
and dark theme values. A pair passes level F when its ΔE is at least F on shared track, 0.8 F side by side and 0.5 F at a station.
Every colour keeps the white-letter rule (light value >= 5.34:1, dark value about 4.7:1).

**National floor: level ${floor}** (lowest level reached: ${reached}) (shared track ΔE >= ${floor}, side by side >= ${+(floor * .8).toFixed(1)}, station >= ${+(floor * .5).toFixed(1)}); the site audit fails any meeting pair below it.
Outlined lines (the InterCity / Regio RS badge treatment, only where colour cannot separate two meeting lines): ${nOutline}${nOutline ? ' (' + Object.entries(outlines).map(([n, v]) => n + ' ' + v.split('').join(', ')).join('; ') + ')' : ''}. Pairs separated by an outline are left out of the colour counts.
New palette colours: ${p2.newTokens.length} (pass 1 used ${p1.newTokens.length}; merged below ΔE 12).

| Network | Lines | Meeting pairs (track/side/station) | Pairs < ΔE 10 | Pairs < ΔE 20 | Lowest ΔE | Level | Outline-separated pairs | Changed lines |
|---|---|---|---|---|---|---|---|---|
${p2.report.map(row).join('\n')}

New colours: ${p2.newTokens.map(t => `${t.c} (dark ${t.dark}; white ${t.whiteLight}/${t.whiteDark}; ${t.uses} line${t.uses > 1 ? 's' : ''})`).join(', ') || 'none'}
`);
if (apply) {
  const def = { O: '#5A6B7B' }; const js = join(site, 'js/rr-info.js'); let s = readFileSync(js, 'utf8');
  const base = Object.fromEntries([...s.matchAll(/const RR_LOCAL_COLORS=\{([^}]*)\}/g)][0][1].split(',').map(x => x.split(':')).map(([k, v]) => [k, v.replace(/'/g, '')]));
  // networks not planned (--only) keep the colours they have; the palette's extra colours stay, as other lines use them
  const had = new Function(`return ${s.match(/const RR_LOCAL_NETWORK_COLORS=(\{.*?\}),RR_LOCAL_EXTRA_COLORS=/)?.[1] || '{}'}`)(), extraHad = JSON.parse(s.match(/RR_LOCAL_EXTRA_COLORS=(\[[^\]]*\])/)?.[1] || '[]');
  const all = { ...(ONLY ? had : {}), ...Object.fromEntries(Object.entries(p2.plan).map(([n, col]) => [n, Object.fromEntries(Object.entries(col).filter(([k, c]) => base[k] !== c))])) };
  const nets = Object.entries(all).map(([n, col]) => [n, Object.entries(col)]).filter(([, e]) => e.length).sort((a, b) => a[0].localeCompare(b[0]));
  // outlines likewise: a network not planned keeps its outlined lines
  const outlinesHad = JSON.parse(s.match(/RR_LOCAL_OUTLINES=(\{[^}]*\})/)?.[1] || '{}'), outlinesAll = Object.fromEntries(Object.entries({ ...(ONLY ? Object.fromEntries(Object.entries(outlinesHad).filter(([n]) => !ONLY.includes(n))) : {}), ...outlines }).filter(([, v]) => v).sort((a, b) => a[0].localeCompare(b[0])));
  const used = new Set(Object.values(all).flatMap(Object.values)), extras = [...new Set([...extraHad.filter(c => used.has(c)), ...p2.newTokens.map(t => t.c)])];
  const block = `// local colour plan (generated by tools/local_colours.mjs; floor level ${floor}; do not edit by hand)\nconst RR_LOCAL_NETWORK_COLORS={${nets.map(([n, e]) => `${JSON.stringify(n)}:{${e.map(([k, c]) => `${k}:'${c}'`).join(',')}}`).join(',')}},RR_LOCAL_EXTRA_COLORS=${JSON.stringify(extras)},RR_LOCAL_OUTLINES=${JSON.stringify(outlinesAll)},RR_LOCAL_COLOUR_FLOOR=${floor};\n// end local colour plan`;
  s = /\/\/ local colour plan[\s\S]*?\/\/ end local colour plan/.test(s) ? s.replace(/\/\/ local colour plan[\s\S]*?\/\/ end local colour plan/, block) : s.replace(/^const RR_LOCAL_NETWORK_COLORS=.*$/m, block);
  writeFileSync(js, s);
  const cssf = join(site, 'css/app.css'); let c = readFileSync(cssf, 'utf8');
  const tok = (t, v) => ` --rr-local-line-${t.c.slice(1).toLowerCase()}:${v};`;
  for (const [mark, pick] of [['light', t => t.light], ['dark', t => t.dark]]) {
    const re = new RegExp(`/\\* local colour plan ${mark} \\*/[\\s\\S]*?/\\* end local colour plan ${mark} \\*/`);
    // an extra colour kept from before keeps its token line (its light and dark values); a new one is added
    const kept = (c.match(re)?.[0] || '').split('\n').filter(l => extras.some(x => l.startsWith(` --rr-local-line-${x.slice(1).toLowerCase()}:`)) && !p2.newTokens.some(t => l.startsWith(` --rr-local-line-${t.c.slice(1).toLowerCase()}:`)));
    const lines = [...kept, ...p2.newTokens.map(t => tok(t, pick(t)))];
    const body = `/* local colour plan ${mark} */\n${lines.join('\n')}${lines.length ? '\n' : ''}/* end local colour plan ${mark} */`;
    if (re.test(c)) c = c.replace(re, body);
    else { const anchor = mark === 'light' ? ' --rr-local-line-005ea8:#005EA8;' : ' --rr-local-line-005ea8:#2978B6;'; if (!c.includes(anchor)) throw new Error('no ' + mark + ' token block'); c = c.replace(anchor, body + '\n' + anchor) }
  }
  writeFileSync(cssf, c);
}
console.log(JSON.stringify({ floor, outlines, newTokens: p2.newTokens.length, pass1New: p1.newTokens.length, report: join(out, 'local_colours.md'), applied: !!apply }));
process.exit(0);
