// Local line colours, planned per network the way big systems do it (owner 2026-12-19 "fix color holistically"; Tokyo method):
// the letter is the identifier and colour the second cue, so colours need to differ only where lines MEET. A neighbour graph per
// network weighs how lines meet - shared track > drawn side by side > a shared station > never - and colours are assigned to keep
// every meeting pair at or above a floor per kind, track first. A line keeps its current colour wherever that already passes
// (stability); a colour is reused only between lines that never meet; every colour keeps the palette's white-letter rule (light
// value darkened to >= 5.34:1, dark value lightened to about 4.7:1, the rule every existing token follows); new tokens are added
// only where the existing ones cannot reach the floors, and are shared between networks.
// Evaluated in the page (it needs TRAINS, the drawn paths and the theme tokens): node tools/local_colours.mjs <url> runs it.
(async () => {
 // ---- colour maths
 const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
 const hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
 const lum = h => rgb(h).map(c => c / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
 const white = h => 1.05 / (lum(h) + .05);
 const lightOf = h => { const c = rgb(h); let k = 1; while (white(hex(c.map(v => v * k))) < 5.34 && k > 0) k -= .005; return hex(c.map(v => v * k)) };
 const darkOf = h => { const c = rgb(h); if (white(h) >= 4.7) { let t = 0; while (white(hex(c.map(v => v + (255 - v) * (t + .005)))) >= 4.7) t += .005; return hex(c.map(v => v + (255 - v) * t)) }
  let k = 1; while (white(hex(c.map(v => v * k))) < 4.7) k -= .005; return hex(c.map(v => v * k)) };
 const lab = h => { const [r, g, b] = rgb(h).map(c => c / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); const X = (r * .4124 + g * .3576 + b * .1805) / .95047, Y = r * .2126 + g * .7152 + b * .0722, Z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))] };
 const de = ([L1, a1, b1], [L2, a2, b2]) => { const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2, G = .5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G), C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2), hp = (a, b) => { const h = Math.atan2(b, a) / rad; return h < 0 ? h + 360 : h }, h1p = hp(a1p, b1), h2p = hp(a2p, b2);
  const dL = L2 - L1, dC = C2p - C1p; let dh = h2p - h1p; if (C1p * C2p === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh * rad / 2), Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2; let hb = h1p + h2p; if (C1p * C2p !== 0) hb = Math.abs(h1p - h2p) > 180 ? (h1p + h2p + 360) / 2 : (h1p + h2p) / 2;
  const T = 1 - .17 * Math.cos((hb - 30) * rad) + .24 * Math.cos(2 * hb * rad) + .32 * Math.cos((3 * hb + 6) * rad) - .2 * Math.cos((4 * hb - 63) * rad), dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2)), RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const SL = 1 + .015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), SC = 1 + .045 * Cbp, SH = 1 + .015 * Cbp * T, RT = -Math.sin(2 * dTh * rad) * RC;
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH)) };
 // ---- the palette as drawn: existing tokens in both themes, read from the page's CSS
 const root = document.documentElement, was = root.dataset.theme, css = {};
 for (const th of ['light', 'dark']) { root.dataset.theme = th; const cs = getComputedStyle(root); css[th] = new Map([...rrLocalAccentTokens].map(([c, tok]) => [c, cs.getPropertyValue(tok).trim().toUpperCase() || c])) }
 if (was) root.dataset.theme = was; else delete root.dataset.theme;
 const sw = new Map();   // base colour -> {light, dark, L:[lab light], D:[lab dark], existing}
 const swatch = (c, existing) => { if (!sw.has(c)) { const l = existing ? css.light.get(c) : c, d = existing ? css.dark.get(c) : darkOf(c); sw.set(c, { c, light: l, dark: d, L: lab(l), D: lab(d), existing }) } return sw.get(c) };
 for (const c of rrLocalAccentTokens.keys()) swatch(c, true);
 const dist = (a, b) => Math.min(de(a.L, b.L), de(a.D, b.D));
 // new candidates: every light value the rule allows, with a clear hue (chroma >= 30), on a coarse grid
 const OPT0 = window.RR_COLOUR_OPTS || {};
 const pool = new Set(); if (!OPT0.check) for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) { const l = lightOf(hex([r, g, b])), [, A, B] = lab(l); if (Math.hypot(A, B) >= 30) pool.add(l) }
 const OPT = window.RR_COLOUR_OPTS || {};
 // a new colour must keep its hue in both themes (the dark value is lightened towards white, so dull or very dark ones turn grey)
 const existing = [...rrLocalAccentTokens.keys()].map(c => sw.get(c)), fresh = OPT.paletteOnly ? [] : (OPT.fresh || [...pool]).filter(c => !sw.has(c) || !sw.get(c).existing).map(c => swatch(c, false)).filter(c => Math.hypot(c.D[1], c.D[2]) >= (OPT.darkChroma ?? 35));
 // ---- neighbour graph per network
 const upk = GRAPH.unitsPerKilometre ?? 1.93 / .857, near = .6 * upk, step = .2 * upk, cell = near;
 const lines = new Map();   // network -> Map(letter -> {stations:Set, edges:Map(key->len), pts:[[x,y]], len})
 for (const t of TRAINS) { if (t.type !== 'Local') continue; const k = rrLocalKey(t); if (!lines.has(t.network)) lines.set(t.network, new Map()); const m = lines.get(t.network);
  if (!m.has(k)) m.set(k, { k, stations: new Set(), edges: new Map(), pts: [], seen: new Set(), cur: rrLineColor(t), outline: rrOutline(t), line: String(t.label || t.line) }); const L = m.get(k);
  t.route.forEach(c => L.stations.add(c[0])); const key = (t.mp ?? t.pattern) + '|' + t.route[0][0] + '|' + t.route.at(-1)[0]; if (L.seen.has(key)) continue; L.seen.add(key);
  const p = getTrainPath(t); for (let i = 1; i < p.length; i++) { const a = P[p[i - 1]], b = P[p[i]]; if (!a || !b) continue; const e = p[i - 1] < p[i] ? p[i - 1] + '_' + p[i] : p[i] + '_' + p[i - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
   if (L.edges.has(e)) continue; L.edges.set(e, len); for (let s = 0; s < len; s += step) L.pts.push([a[0] + (b[0] - a[0]) * s / len, a[1] + (b[1] - a[1]) * s / len]) } }
 const meet = (A, B) => { let track = 0; for (const [e, len] of A.edges) if (B.edges.has(e)) track += len; track /= upk;
  if (!B.grid) { B.grid = new Map(); for (const [x, y] of B.pts) { const g = Math.floor(x / cell) + ',' + Math.floor(y / cell); if (!B.grid.has(g)) B.grid.set(g, []); B.grid.get(g).push([x, y]) } }
  let close = 0; for (const [x, y] of A.pts) { const gx = Math.floor(x / cell), gy = Math.floor(y / cell); let hit = false;
   for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) for (const [u, v] of B.grid.get(gx + i + ',' + (gy + j)) || []) if (Math.hypot(u - x, v - y) <= near) { hit = true; break }
   if (hit) close++ }
  const side = close * step / upk - track, station = [...A.stations].some(s => B.stations.has(s));
  return { kind: track >= .3 ? 'track' : side >= 2 ? 'side' : station ? 'station' : 'none', trackKm: +track.toFixed(1), sideKm: +Math.max(0, side).toFixed(1) } };
 const graph = new Map(); for (const [n, m] of lines) { const ks = [...m.keys()].sort(), pairs = [];
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const r = meet(m.get(ks[i]), m.get(ks[j])); if (r.kind !== 'none') pairs.push({ a: ks[i], b: ks[j], ...r }) } graph.set(n, { m, ks, pairs }) }
 if (OPT0.check) { const pairs = []; for (const [n, g] of graph) for (const p of g.pairs) { const A = swatch(g.m.get(p.a).cur, rrLocalAccentTokens.has(g.m.get(p.a).cur)), B = swatch(g.m.get(p.b).cur, rrLocalAccentTokens.has(g.m.get(p.b).cur));
   pairs.push({ network: n, ...p, de: +dist(A, B).toFixed(1), colours: [A.c, B.c], tokens: [A.existing, B.existing], outlineSeparated: g.m.get(p.a).outline !== g.m.get(p.b).outline }) } return { pairs } }
 // ---- assignment. A pair passes at level F when its ΔE >= F x NEED[kind]: shared track needs the full F, lines drawn side by side
 // 80 %, lines meeting only at a station half (their letters on the boards tell them apart). Per network: (1) the best level any
 // colouring reaches (max-min local search from the current colours, with restarts); (2) the level kept = that, capped at TARGET;
 // (3) every line that can go back to its current colour does; (4) new colours give way to palette or already-added ones.
 const NEED = { track: 1, side: .8, station: .5 }, TARGET = 20, cands = [...existing, ...fresh];
 const memo = new Map(), dd = (x, y) => { if (x === y) return 0; const k = x < y ? x + y : y + x; let v = memo.get(k); if (v == null) memo.set(k, v = dist(sw.get(x), sw.get(y))); return v };
 const tally = (n, col, outl = new Set()) => { const g = graph.get(n), o = { under10: 0, under20: 0, outlineSeparated: 0, min: null, worst: null, level: null };
  for (const p of g.pairs) { const d = dd(col[p.a], col[p.b]), e = d / NEED[p.kind]; if (outl.has(p.a) !== outl.has(p.b)) { o.outlineSeparated++; continue } if (d < 10) o.under10++; if (d < 20) o.under20++;
   if (o.min == null || d < o.min) { o.min = +d.toFixed(1); o.worst = `${p.a}/${p.b} ${p.kind}` } if (o.level == null || e < o.level) o.level = +e.toFixed(1) } return o };
 let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
 const sharedNew = new Set(), plan = {}, outlines = {}, report = [];
 for (const n of [...graph.keys()].filter(n => !OPT.only || OPT.only.includes(n)).sort((a, b) => graph.get(b).pairs.length - graph.get(a).pairs.length)) {
  const g = graph.get(n), cur = Object.fromEntries(g.ks.map(k => [k, g.m.get(k).cur])), nb = Object.fromEntries(g.ks.map(k => [k, []])), outl0 = new Set(g.ks.filter(k => g.m.get(k).outline)), outl = new Set(outl0);
  for (const p of g.pairs) { nb[p.a].push([p.b, NEED[p.kind]]); nb[p.b].push([p.a, NEED[p.kind]]) }
  // a pair where exactly one line is outlined (the InterCity / Regio RS badge treatment) is told apart by that, whatever the colours
  const lineMin = (col, k, c) => { let m = Infinity; for (const [o, need] of nb[k]) if (outl.has(k) === outl.has(o)) m = Math.min(m, dd(c, col[o]) / need); return m };
  const level = col => Math.min(...g.ks.map(k => lineMin(col, k, col[k])));
  const climb = col => { for (let it = 0; it < 400; it++) { const L = level(col); if (L >= TARGET) return col; const worst = g.ks.filter(k => lineMin(col, k, col[k]) <= L + 1e-9);
    // moving one worst line: pairs without it keep their level; the move counts if that line leaves the minimum
    let best = null; for (const k of worst) { let others = Infinity; for (const j of g.ks) if (j !== k) for (const [o, need] of nb[j]) if (o !== k && outl.has(j) === outl.has(o)) others = Math.min(others, dd(col[j], col[o]) / need);
     for (const c of cands) { if (c.c === col[k]) continue; const m = lineMin(col, k, c.c); if (m <= L + 1e-9) continue;
      const score = Math.min(others, m) * 1000 + Math.min(m, TARGET * 2) - (c.c !== cur[k] ? .5 : 0) - (c.existing || sharedNew.has(c.c) ? 0 : 1);
      if (!best || score > best.score) best = { k, c: c.c, score } } }
    if (!best) return col; col[best.k] = best.c } return col };
  if (g.pairs.length) {
   let bestCol = climb({ ...cur }), bestL = level(bestCol);
   for (let r = 0; r < (OPT.restarts ?? 12) && bestL < TARGET; r++) { const col = { ...bestCol }; for (const k of g.ks) if (rnd() < .3) col[k] = cands[Math.floor(rnd() * cands.length)].c; climb(col); const L = level(col); if (L > bestL + 1e-9) { bestCol = col; bestL = L } }
   const keep = Math.min(TARGET, Math.floor(bestL * 2) / 2), col = bestCol, ok = c => level(c) >= keep - 1e-9;
   if (level(cur) >= keep - 1e-9) Object.assign(col, cur);   // the current colours already pass: nothing changes
   for (let pass = 0; pass < 3; pass++) for (const k of g.ks) if (col[k] !== cur[k]) { const t = { ...col, [k]: cur[k] }; if (ok(t)) Object.assign(col, t) }
   for (const k of g.ks) if (!sw.get(col[k]).existing) { let best = null;
    for (const c of cands) if (c.existing || sharedNew.has(c.c)) { const t = { ...col, [k]: c.c }; if (ok(t)) { const L = level(t); if (!best || L > best.L) best = { c: c.c, L } } }
    if (best) col[k] = best.c; else sharedNew.add(col[k]) }
   // owner 2026-12-19 "if really hard to distinguish, you can reuse IC RS way": below the national floor, the smaller line of a
   // clashing pair (fewer stations; then the later letter) is drawn outlined, colours are planned again around it, and any outline
   // that turns out not to be needed is taken off again (sparingly)
   const F = OPT.floor; let kept = keep;
   if (F && level(col) < F - 1e-9) {
    const small = (a, b) => { const A = g.m.get(a), B = g.m.get(b); return A.stations.size !== B.stations.size ? (A.stations.size < B.stations.size ? a : b) : (a > b ? a : b) };
    for (let it = 0; it < 8 && level(col) < F - 1e-9; it++) {
     const clash = g.pairs.filter(p => outl.has(p.a) === outl.has(p.b) && dd(col[p.a], col[p.b]) / NEED[p.kind] < F - 1e-9).sort((x, y) => dd(col[x.a], col[x.b]) / NEED[x.kind] - dd(col[y.a], col[y.b]) / NEED[y.kind]);
     for (const p of clash) if (!outl.has(p.a) && !outl.has(p.b)) { outl.add(small(p.a, p.b)); break }
     climb(col) }
    const okF = c => level(c) >= F - 1e-9;
    if (okF(col)) { for (const k of [...outl]) if (!outl0.has(k)) { outl.delete(k); if (!okF(col)) outl.add(k) }
     for (let pass = 0; pass < 2; pass++) for (const k of g.ks) if (col[k] !== cur[k]) { const t = { ...col, [k]: cur[k] }; if (okF(t)) Object.assign(col, t) } }
    kept = Math.min(TARGET, Math.floor(level(col) * 2) / 2) }
   plan[n] = col; outlines[n] = g.ks.filter(k => outl.has(k)); report.push({ network: n, lines: g.ks.length, meetingPairs: g.pairs.length, kinds: ['track', 'side', 'station'].map(x => g.pairs.filter(p => p.kind === x).length), level: kept, outlines: g.ks.filter(k => outl.has(k) !== outl0.has(k)).map(k => (outl.has(k) ? '+' : '-') + k), before: tally(n, cur, outl0), after: tally(n, col, outl), changed: g.ks.filter(k => col[k] !== cur[k]).map(k => `${k} ${cur[k]}→${col[k]}`) });
  } else { plan[n] = cur; outlines[n] = []; report.push({ network: n, lines: g.ks.length, meetingPairs: 0, kinds: [0, 0, 0], level: null, before: tally(n, cur), after: tally(n, cur), changed: [] }) }
 }
 const usedNew = [...new Set(Object.values(plan).flatMap(o => Object.values(o)))].filter(c => !sw.get(c).existing).map(c => ({ c, uses: Object.values(plan).flatMap(o => Object.values(o)).filter(x => x === c).length, light: sw.get(c).light, dark: sw.get(c).dark, whiteLight: +white(sw.get(c).light).toFixed(2), whiteDark: +white(sw.get(c).dark).toFixed(2) }));
 return { need: NEED, target: TARGET, floor: OPT.floor ?? null, dist: (x, y) => dd(x, y), report, plan, outlines, newTokens: usedNew, graph: Object.fromEntries([...graph].map(([n, g]) => [n, g.pairs])) };
})()
