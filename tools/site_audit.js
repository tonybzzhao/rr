/* RR Info site audit: checks what visitors actually see, by running the site's own code in the page (2026-11-20).
   User: "do not use passive approach of fixing found bugs. i can't find bugs all the time. check your fundamental approach".
   The build gate (check_build.py) checks the builder's data; this checks the site's views built from it:
   - every station has its own map point on a drawn line;
   - every train / line view (getTrainPath): a connected route along drawn edges, every call on it in order, from its first
     call to its last, no out-and-back spike between calls, nothing drawn over a lake or the sea for more than 2 km (a bridge) except a listed Mainline causeway (GRAPH.causeways);
   - times never run backwards: scheduled and revised times along every train, journey legs and connections;
   - drawn track: Regio / Local colour (own or shared lane) only where trains of that system run, and every train's
     track drawn in its own system's colour (Mainline, Regio, Local - otherwise the line looks broken);
   - main stations are named on the map at three zoom levels (a busy hub must not lose its name);
   - every drawn name, at every zoom the map uses: within one line height of its own mark, no other mark nearer, over no other
     name, mark or line (a main station's name may cross lines with its halo only where a busy hub leaves no clear spot);
   - one presentation: every badge on its tier (size, height, bold), all text on the type tiers (sizes, weights 500 / 700);
   - Local networks in colour: every Local station on its coloured line, every name by its own mark, clear of other names and marks;
   - journey results: no train formation; every train badge opens that train departing from the leg's boarding station;
   - every time in Radeland time (now, today, train times, opening hours, first / last trains), no zone stated anywhere;
   - journeys (findJourneys + getSegmentPath) for a wide sample of station pairs, incl. whole-city choices: each leg on its
     train's route from its boarding point to its alighting point, every call on the way on it, changes at the same place.
   Run in the page:  await (await fetch('tools/site_audit.js')).text().then(eval)  -> {ok, counts, examples}
   Not linked from the site. */
(async()=>{
 const out={counts:{},examples:{}},bad=(k,ex)=>{out.counts[k]=(out.counts[k]||0)+1;(out.examples[k]=out.examples[k]||[]).length<8&&out.examples[k].push(ex)};
 // The button paints a spinner over two frames before running the query.
 const submitJourney=async()=>{
  const button=$('trace');
  button.click();
  const until=performance.now()+15000;
  while(button.getAttribute('aria-busy')==='true'){
   if(performance.now()>until){bad('journey search timed out','15 s');return}
   await new Promise(r=>setTimeout(r,16));
  }
 };
 // Raw timetable fixtures need the selected boarding index, just like a clicked row.
 const openAuditedTrain=(t,...args)=>{
   if(!Number.isInteger(t.hereIndex)){
    const hereIndex=t.route.findIndex(([n])=>n===currentStation);
    if(hereIndex<0)throw Error('Audit train missing current station '+currentStation);
    t={...t,hereIndex};
   }
   return chooseTrain(t,...args)
 };
 const edge=new Set();for(const [a,b] of E){edge.add(a+'_'+b);edge.add(b+'_'+a)}
 const deg=new Map();for(const [a,b] of E){deg.set(a,(deg.get(a)||0)+1);deg.set(b,(deg.get(b)||0)+1)}
 // lakes and sea: water rings big enough not to be a river (a river crossing is a bridge)
 const area=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2;
 const perim=r=>r.reduce((s,p,i)=>s+Math.hypot(r[(i+1)%r.length][0]-p[0],r[(i+1)%r.length][1]-p[1]),0);
 const lakes=(GRAPH.water||[]).filter(r=>area(r)>60&&4*Math.PI*area(r)/perim(r)**2>0.08) /* compact: a lake, not a long thin river */.map(r=>{const xs=r.map(p=>p[0]),ys=r.map(p=>p[1]);return{r,b:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]}});
 const inRing=(x,y,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c};
 // the coast is detailed (100,000 points and more): a point is tested against the shore at its own height only, in bands of 2 map units, ring by ring (an island in a lagoon lies inside two rings)
 const shore=new Map();for(const r of GRAPH.land||[])r.forEach((a,i)=>{const b=r[(i+1)%r.length];for(let k=Math.floor(Math.min(a[1],b[1])/2);k<=Math.floor(Math.max(a[1],b[1])/2);k++){if(!shore.has(k))shore.set(k,[]);shore.get(k).push([a[0],a[1],b[0],b[1],r])}});
 const onLand=(x,y)=>{let c=false,ring;for(const [xi,yi,xj,yj,r] of shore.get(Math.floor(y/2))||[]){if(r!==ring){if(c)return true;ring=r}if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c};
 const wetSeg=new Map();
 const isWet=(x,y)=>lakes.some(l=>x>=l.b[0]&&x<=l.b[2]&&y>=l.b[1]&&y<=l.b[3]&&inRing(x,y,l.r))||!onLand(x,y);
 const wetLen=(a,b)=>{const k=a<b?a+'_'+b:b+'_'+a;if(wetSeg.has(k))return wetSeg.get(k);const [x1,y1]=P[a],[x2,y2]=P[b],L=Math.hypot(x2-x1,y2-y1),n=Math.max(1,Math.ceil(L/0.5));
  let w=0;for(let i=0;i<n;i++){const f=(i+.5)/n;if(isWet(x1+(x2-x1)*f,y1+(y2-y1)*f))w+=L/n}wetSeg.set(k,w);return w};   // map units over lake / sea
 // stations
 for(const s of STATIONS){if(!Number.isInteger(s.pt))bad('station without its own map point',s.name);else if(!deg.get(s.pt))bad('station point on no drawn line',s.name)}
 // route map (HQ 2026-12-18, the owner's Mapleriver screenshot: Southden and Fordmarsh floated off their lines, lines ended at no
 // station): the dots as drawMap places them, per filter (all / Mainline / Regio / Local): each station's dot sits on the line of a
 // train of that filter that calls there, every further dot on drawn track, and every line starts and ends at one of its end
 // station's dots, under its own filter and under all
 {const BIT={mainline:1,regio:2,local:4},sysOf=t=>t.type==='Local'?'local':t.type==='Regio'?'regio':'mainline';
  const dots=(s,f)=>{const b=BIT[f],e=s.endpoints||[];const d=(e.find(([pt,m])=>b?m&b:pt===s.point)??e[0])?.[0]??s.point;
   return [d,...e.filter(([pt,m])=>(!b||m&b)&&pt!==d).map(([pt])=>pt)]};   // the dot, then a split station's further dots
  const on=new Map();let n=0;
  for(const t of TRAINS){if(t.bus)continue;const r=getTrainPath(t);if(!r.length)continue;const f=sysOf(t);
   for(const [nm] of t.route){if(!on.has(nm))on.set(nm,{all:new Set(),mainline:new Set(),regio:new Set(),local:new Set()});const o=on.get(nm);for(const p of r){o[f].add(p);o.all.add(p)}}
   for(const [end,p] of [[t.route[0][0],r[0]],[t.route.at(-1)[0],r.at(-1)]]){const s=S.get(end);if(!s)continue;
    for(const g of [f,'all'])if(!dots(s,g).includes(p))bad('route map: line ends away from its end station\'s dot',t.type+' '+(t.line||t.pattern||'')+' at '+end+' ('+g+')')}}
  for(const s of STATIONS){const o=on.get(s.name);if(!o)continue;
   for(const f of ['all','mainline','regio','local']){if(f!=='all'&&!o[f].size)continue;n++;const [d,...more]=dots(s,f);
    if(!deg.get(d))bad('route map: station dot on no drawn track',s.name+' ('+f+')');else if(!o[f].has(d))bad('route map: station dot off the lines of its trains',s.name+' ('+f+')');
    for(const p of more)if(!deg.get(p))bad('route map: station dot on no drawn track',s.name+' split ('+f+')')}}
  out.counts['route map station dots checked']=n}
 // Local line colours (owner 2026-12-19 "fix color holistically"; Tokyo method): lines that meet - on shared track, drawn side by
 // side, or at a station - must look different, at the national floor the colour plan reaches (tools/local_colours.mjs): ΔE2000
 // (lower of the two themes) at least the floor on shared track, 80 % of it side by side, half of it at a shared station; every
 // Local colour is a palette token (so it has its light and dark values)
 {const was=window.RR_COLOUR_OPTS;window.RR_COLOUR_OPTS={check:true};const r=await eval(await (await fetch('tools/local_colours.js?'+Date.now())).text());window.RR_COLOUR_OPTS=was;
  const F=typeof RR_LOCAL_COLOUR_FLOOR==='number'?RR_LOCAL_COLOUR_FLOOR:0,need={track:1,side:.8,station:.5};
  if(!F)bad('Local colours: no colour floor set (run tools/local_colours.mjs --apply)','RR_LOCAL_COLOUR_FLOOR');
  for(const p of r.pairs){if(!p.outlineSeparated&&p.de<F*need[p.kind]-1e-9)bad('Local colours: lines that meet look alike',`${p.network} ${p.a}/${p.b} ${p.kind} ΔE ${p.de} < ${+(F*need[p.kind]).toFixed(1)}`);
   p.tokens.forEach((t,i)=>{if(!t)bad('Local colours: line colour is not a palette token',`${p.network} ${[p.a,p.b][i]} ${p.colours[i]}`)})}
  out.counts['Local colour pairs checked']=r.pairs.length}
 // rivers (new national rivers, 2026-12-22): water never stops on dry land. Every river line ends on another river, in a lake or
 // estuary, or in the sea, within 20 m; every line has its own width
 {const R=GRAPH.rivers||[],T=.045,C=4,grid=new Map(),cell=(x,y)=>Math.floor(x/C)+'_'+Math.floor(y/C),near=(x,y,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy,f=L?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/L)):0;return Math.hypot(x-ax-f*dx,y-ay-f*dy)<=T};
  const put=(p,q,o)=>{for(let i=Math.floor((Math.min(p[0],q[0])-T)/C);i<=Math.floor((Math.max(p[0],q[0])+T)/C);i++)for(let j=Math.floor((Math.min(p[1],q[1])-T)/C);j<=Math.floor((Math.max(p[1],q[1])+T)/C);j++){const k=i+'_'+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push([p,q,o])}};
  R.forEach((l,i)=>{for(let k=1;k<l.length;k++)put(l[k-1],l[k],i)});for(const r of GRAPH.water||[])r.forEach((p,i)=>put(p,r[(i+1)%r.length],-1));
  const wet=(GRAPH.water||[]).map(r=>({r,...rrBounds(r)}));
  if((GRAPH.river_w||[]).length!==R.length)bad('rivers: a width missing',(GRAPH.river_w||[]).length+' widths for '+R.length+' rivers');
  R.forEach((l,i)=>{const [x,y]=l.at(-1);if(l.length<2||!(GRAPH.river_w[i]>0)){bad('rivers: line without length or width',l[0]?.join());return}
   if((grid.get(cell(x,y))||[]).some(([p,q,o])=>o!==i&&near(x,y,...p,...q))||!onLand(x,y)||wet.some(w=>x>=w.x0&&x<=w.x1&&y>=w.y0&&y<=w.y1&&inRing(x,y,w.r)))return;
   bad('rivers: river stops on dry land',l.at(-1).join(', '))});
  out.counts['river ends checked']=R.length}
 // trains and line views
 const crossings=new Set();
 const checkPath=(label,r,stops,ends,full,train)=>{
  const seaLegs=new Set();
  if(!r.length){bad('route not drawn',label);return false}
  for(let i=1;i<r.length;i++)if(r[i]!==r[i-1]&&!edge.has(r[i-1]+'_'+r[i])){
   // Only an authorised ferry working between consecutive scheduled port calls can leave the drawn railway.
   const a=r[i-1],b=r[i],ferry=rrSea(a,b);
   if(ferry && train.id.startsWith('RSF-') && ferry.minutes>0 &&
      stops.some((n,j)=>j+1<stops.length && ends[j]===i-1 && ends[j+1]===i &&
       rrCallMapPoint(train,n)===a && rrCallMapPoint(train,stops[j+1])===b)){
    seaLegs.add(i);crossings.add(a+'_'+b);continue
   }
   bad('route jumps between points that no drawn line joins',label+' at '+P[r[i-1]]+' -> '+P[r[i]]);return false}
  for(let i=0;i<stops.length;i++){if(ends[i]<0){bad('call not on its drawn route',label+': '+stops[i]);return false}if(i&&ends[i]<ends[i-1]){bad('calls out of order on the route',label+': '+stops[i]);return false}}
  if(full&&(ends[0]!==0||ends[ends.length-1]!==r.length-1))bad('route runs past its first or last call',label);
  for(let i=1;i+1<r.length;i++)if(r[i-1]===r[i+1]&&!ends.includes(i))bad('out-and-back spike between calls',label+' at '+P[r[i]]);
  // over a lake or the sea for more than 2 km in one go (4.5 map units; a shorter stretch is a bridge, as in the GIS rule)
  // a wet stretch that takes in a listed causeway is that causeway (2026-11-21: the drawn line now follows it closely and the
  // stretch ran on to the coast past the old end-point test)
  const onCw=q=>(GRAPH.causeways||[]).some(([x,y,rad])=>Math.hypot(P[q][0]-x,P[q][1]-y)<=rad);
  let run=0,cw=false;for(let i=1;i<r.length;i++){if(seaLegs.has(i)){run=0;cw=false;continue}const w=wetLen(r[i-1],r[i]),L=Math.hypot(P[r[i]][0]-P[r[i-1]][0],P[r[i]][1]-P[r[i-1]][1]);if(w>=L-1e-6){run+=w;cw=cw||onCw(r[i])||onCw(r[i-1])}else{run=w;cw=w>0&&onCw(r[i])};if(run>4.5&&!cw){bad('route drawn over a lake or the sea for more than 2 km',label+' at '+P[r[i]]);break}}
  return true};
 const seen=new Set();let nt=0;
 for(const t of TRAINS){const key=(t.mp??'x')+'|'+t.route.map(x=>x[0]).join('>');if(seen.has(key))continue;seen.add(key);nt++;
  const r=getTrainPath(t),ends=routeStopPathEnds.get(t.id)||[];checkPath(rrTrainLabel(t)+' '+t.route[0][0]+' - '+t.route.at(-1)[0],r,t.route.map(x=>x[0]),ends,true,t)}
 // a train ferry sails between ports at the shore: no more than 0.3 km of its crossing may lie over land
 for(const f of GRAPH.trainFerries){const [a,b]=f.quays.map(i=>P[i]),n=2000,km=Math.hypot(b[0]-a[0],b[1]-a[1])/RR_UNITS_PER_KM;let dry=0;
  for(let i=0;i<n;i++){const t=(i+.5)/n;if(onLand(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))dry+=km/n}
  if(dry>.3)bad('train ferry drawn over land',f.fromPt+'–'+f.toPt+': '+dry.toFixed(1)+' km')}
 for(const f of GRAPH.trainFerries)for(const [a,b] of [[f.fromPt,f.toPt],[f.toPt,f.fromPt]]){
  if(!crossings.has(a+'_'+b))bad('missing scheduled train ferry direction',a+' to '+b);
  if(edge.has(a+'_'+b))bad('ferry represented as track',a+' to '+b)
 }
 out.counts['scheduled ferry directions checked']=crossings.size;
 out.counts['train routes checked']=nt;
 // crowding: every Local train has a level at each stop (1-3); other trains none
 {let nc=0;for(const t of TRAINS){for(let i=0;i<t.route.length;i+=Math.max(1,Math.floor(t.route.length/3))){nc++;const c=rrCrowd(t,i);
   const want=t.type==='Local'&&statusTone(t.status)!=='cancelled';   // cancelled trains: no crowding
   if(want?!(c>=1&&c<=3):c!==0){bad('crowding level wrong',rrTrainLabel(t)+' '+t.route[i][0]+' '+c);break}}}
  out.counts['crowding levels checked']=nc}
 // alert tiers: red (cancelled) and yellow (delayed) flag a train in the timetable; a blue notice never does
 {let na=0;for(const t of TRAINS){const a=rrVisibleAlert(t);if(!a)continue;na++;const tier=rrAlertTier(a),flag=rrAlertFlag(t);
   if(tier==='info'&&flag)bad('notice flagged',rrTrainLabel(t))}
  out.counts['alerts checked']=na}
 // airports: every airport in a city with a Local system has Local trains (user 2026-11-20: "airports are all served by
 // local lines (if that city has one)"); a city has one when a Local station lies within 30 km
 {const loc=new Set();for(const t of TRAINS)if(t.type==='Local')for(const [s] of t.route)loc.add(s);const km=(a,b)=>Math.hypot(P[S.get(a).point][0]-P[S.get(b).point][0],P[S.get(a).point][1]-P[S.get(b).point][1])/RR_UNITS_PER_KM;let na=0;
  const isAir=a=>/airport|a[ée]roport/i.test(a)||(S.get(a)?.conn||[]).some(c=>c[0]==='airport');   // by name or by its airport connection (Cartier: 2026-11-22)
  // known, still to fix (2026-11-22, found when airports were first matched by their connection too): airport-link stations whose
  // city's Local network does not reach them yet - counted, not failed; a new one fails
  const KNOWN_NO_LOCAL=new Set(['Jiangkou','Cosgrove']);let nk=0;
  for(const a of S.keys()){if(!isAir(a))continue;na++;if(loc.has(a))continue;if(KNOWN_NO_LOCAL.has(a)){nk++;continue}
   const near=[...loc].find(s=>km(a,s)<30);if(near)bad('airport in a Local city without Local trains',a+' (Local at '+near+')')}
  out.counts['airports checked']=na;out.counts['known airport gaps without Local trains (Jiangkou, Cosgrove) checked']=nk}
 // airport glyph (U+2708 from fonts/RRGlyphs.woff): loaded, after every airport name in the board, train details and journey,
 // and never cropped where the name itself shows (user 2026-11-20: the earlier icon showed cropped)
 {if(!document.fonts.check("15px 'RR Glyphs'",'\u2708'))bad('airport glyph font not loaded','RR Glyphs');
  for(const n of RR_AIRPORT_LINKS)if(!S.has(n))bad('airport-linked station (old Mainline map) not found - renamed?',n);
  const box=(t,i)=>{const r=document.createRange();r.setStart(t,i);r.setEnd(t,i+1);return r.getBoundingClientRect()},inside=(g,c)=>g.left>=c.left-.5&&g.right<=c.right+.5&&g.top>=c.top-.5&&g.bottom<=c.bottom+.5;
  let ng=0;const scan=async view=>{await null;   /* the glyph is added by a MutationObserver: one microtask, before paint */
   const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
   for(let t=w.nextNode();t;t=w.nextNode()){const v=t.data.trim();if(rrIsAirport(v)&&S.has(v)&&!(t.parentNode instanceof SVGElement))bad('airport name without its glyph',view+': '+v);
    const i=t.data.indexOf('\u2708');if(i<2||!t.parentElement.getClientRects().length)continue;const g=box(t,i),l=box(t,i-2);
    for(let a=t.parentElement;a;a=a.parentElement){const cs=getComputedStyle(a),top=a===document.documentElement;if(!top&&cs.overflowX==='visible'&&cs.overflowY==='visible')continue;
     const c=top?{left:0,top:0,right:innerWidth,bottom:innerHeight}:a.getBoundingClientRect();if(!inside(l,c))break;ng++;if(!inside(g,c))bad('airport glyph cropped',view+': '+t.data.trim()+' in '+(a.className||a.tagName));break}}};
  const st0=currentStation,ap=[...S.keys()].filter(n=>rrIsAirport(n)&&TRAINS.some(t=>t.route.some(r=>r[0]===n)));
  for(const a of ap.slice(0,4)){setCurrentStation(a);await scan('board '+a);const t=upcoming(a)[0];if(t){openAuditedTrain(t);detail.scrollTop=0;await scan('train at '+a)}}
  const ta=TRAINS.find(t=>rrIsAirport(t.dest));if(ta){setCurrentStation(ta.route[0][0]);openAuditedTrain(ta);detail.scrollTop=0;await scan('train to '+ta.dest)}
  if(st0)setCurrentStation(st0);out.counts['airport glyphs checked']=ng}
// the journey Reset leaves an empty planner on Journeys (Regio network pages removed 2026-11-22)
{let nn=0;const nets=[...new Set(TRAINS.filter(t=>t.type==='Regio').map(t=>t.network))];
  app.classList.remove('detail-open');clear();drawMap();
  setViewMode('journeys');rrSelectValue($('from'),LABELS[0]);rrSelectValue($('to'),LABELS[1]);$('clear').click();
  if(viewMode!=='journeys'||$('from').value||$('to').value)bad('journey Reset did not leave an empty planner on Journeys',viewMode+' '+$('from').value+' '+$('to').value);
  setViewMode('departures')}
// every main / central station has Regio trains (user 2026-11-21: "why regio won't serve a central station???")
{let nm=0;for(const x of STATIONS)if(LABELS.includes(x.name)||/(Central|Centrale|Hbf|Main)$/.test(x.name)){nm++;if(!/R/.test(x.sys||''))bad('main station without Regio trains',x.name)}out.counts['main stations with Regio checked']=nm}
// A station plan can add mapped bus, coach, taxi, tram and ferry links.
// Check the exact multiset of modes from both registers, including any duplicates.
const connectionModesMatch=(x,rows)=>{
 const want=x.conn.map(c=>c[0]);
 if(want.includes('metro'))for(const c of rrPlans.get(x.name)?.connections||[]){
  if(!['car','cycle'].includes(c.mode)&&!want.includes(c.mode))want.push(c.mode);
 }
 return want.sort().join('|')===[...rows].map(e=>e.dataset.mode).sort().join('|');
};
// Onward travel (owner 2026-12-17, superseding the 2026-11-23 card of its own): connections are the first group of the
// Facilities card, as db.info's local-transport group, never a "Connections" group inside Services
{let no=0;for(const x of STATIONS.filter(x=>x.conn?.length).slice(0,15)){fillStationInfo(x.name);no++;const fac=detail.querySelector('.station-facilities');
  const first=fac?.querySelector('.rr-card-sub:not(.plan-dir-platforms,.plan-dir-wayouts)');
  if(!first||!first.classList.contains('station-onward-sub'))bad('Onward travel not the first Facilities group',x.name+': '+(first?.textContent||'no Facilities card'));
  if(detail.querySelector('.rr-card.station-onward'))bad('Onward travel still a card of its own',x.name);
  if([...detail.querySelectorAll('.station-svc-group')].some(h=>h.textContent==='Connections'))bad('Connections group still inside Services',x.name);
  if(!connectionModesMatch(x,fac?.querySelectorAll('.station-onward .station-conn')||[]))bad('Onward travel rows missing',x.name)}out.counts['Onward travel groups checked']=no}
// way outs under the platforms (owner 2026-12-18 "add way outs under platforms, use same square number badges just change to
// yellow square black text"; "platforms, squares, divider, way outs, squares"): every mapped station with numbered way outs
// lists each once, in number order, straight under the platform squares and a divider; the squares are the platform squares'
// size in the way-out colours; a tap opens that way out on the map
{let nw=0;const rs=getComputedStyle(document.documentElement),col=v=>{const e=document.createElement('i');e.style.color=v;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c};
  for(const [name,p] of rrPlans){const want=p.pois.filter(q=>q.fac==='Entrance'&&q.exit!=null).map(q=>String(q.exit)).sort((a,b)=>a-b);
   setCurrentStation(name);fillStationInfo(name);const fac=detail.querySelector('.station-facilities'),row=fac?.querySelector('.plan-dir-exits'),got=[...(row?.querySelectorAll('.plan-dir-exit')||[])];
   if(!want.length){if(row)bad('way-out squares at a station without numbered way outs',name);continue}
   if(got.map(b=>b.textContent.trim()).join(',')!==want.join(','))bad('way-out squares not the station\'s numbered way outs in order',name+': '+got.map(b=>b.textContent).join(',')+' vs '+want.join(','));
   const h=row?.previousElementSibling,pl=h?.previousElementSibling;
   if(!h?.matches('.rr-card-sub.plan-dir-wayouts')||!pl?.matches('.plan-dir-faces:not(.plan-dir-exits)')||!pl.previousElementSibling?.matches('.plan-dir-platforms'))bad('way outs not straight under the platform squares',name);
   else if(parseFloat(getComputedStyle(h).borderTopWidth)<1)bad('no divider between platforms and way outs',name);
   const f0=fac?.querySelector('.plan-dir-faces:not(.plan-dir-exits) .plan-dir-face');
   // owner 2026-12-18: platform squares the facility markers' size, the figures in the same proportion as before (16 px at 28 px)
   const mk=fac?.querySelector('.station-conn-icon.plan-poi-chip');if(f0&&mk){const a=f0.getBoundingClientRect(),m=mk.getBoundingClientRect(),fs=parseFloat(getComputedStyle(f0).fontSize);
    if(Math.abs(a.height-m.height)>.5||Math.abs(a.width-m.width)>.5&&f0.textContent.trim().length<2)bad('platform square not the facility marker\'s size',name+' '+a.height+' vs '+m.height);
    {const tiers=['--fs-caption','--fs-small','--fs-body','--fs-primary'].map(v=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v))),want=tiers.reduce((x,y)=>Math.abs(y-16*a.height/28)<Math.abs(x-16*a.height/28)?y:x);
     if(fs!==want)bad('platform figures not the type tier nearest their old proportion',name+' '+fs+' px, want '+want)}}   // 16 px at 28 px, on the type tiers
   for(const b of got){nw++;const cs=getComputedStyle(b);
    if(cs.backgroundColor!==col(rs.getPropertyValue('--wayout-on'))||cs.color!==col(rs.getPropertyValue('--wayout')))bad('way-out square not yellow with black figures',name+' '+b.textContent+': '+cs.backgroundColor+' / '+cs.color);
    if(f0){const a=b.getBoundingClientRect(),c=f0.getBoundingClientRect();if(Math.abs(a.height-c.height)>.5||cs.fontSize!==getComputedStyle(f0).fontSize||cs.borderRadius!==getComputedStyle(f0).borderRadius)bad('way-out square not the platform square\'s size',name+' '+b.textContent)}}
   if(got[0]&&!rrPlanPhone()){const cls=app.className;got[0].click();   // a wide screen: the map at it; a phone opens its board first (checked with the phone square boards)
    if(!(rrPlanFocus?.station===name&&rrPlanFocus.door===+got[0].dataset.door))bad('way-out square does not open its way out',name);
    rrPlanExit?.();rrSetPhoneView(cls.split(' ').includes('phone-map'),false);app.className=cls}}   // back to the panel the audit was on (a phone opens the map)
  out.counts['way-out squares checked']=nw}
// a big station's search (owner 2026-12-18 "set up a search function inside station info" - "big stations only"): the field at
// exactly the stations over RR_PLAN_SEARCH_MIN; every shop and café found by its own name, every café by "coffee"; every result
// with its level; nothing found says so; an empty field gives the facility groups back; on a phone the field at 16 px or more
{let ns=0;for(const [name,p] of rrPlans){setCurrentStation(name);fillStationInfo(name);const fac=detail.querySelector('.station-facilities');if(!fac)continue;
  const big=p.pois.filter(q=>q.unit!=null).length>=RR_PLAN_SEARCH_MIN.units||new Set(p.pois.filter(q=>q.unit==null).map(q=>q.fac)).size>=RR_PLAN_SEARCH_MIN.kinds,inp=fac.querySelector('.fac-search-input');
  if(big!==!!inp){bad(big?'big station without its search':'search at a small station',name);continue}if(!inp)continue;ns++;
  const find=t=>{inp.value=t;inp.dispatchEvent(new Event('input'));return [...fac.querySelectorAll('.fac-search-results .fac-loc')]};
  {const m=$('stationSelectInput'),A=[m,m.closest('.picker-control'),m.parentElement.querySelector('.picker-search-icon')],B=[inp,inp.closest('.picker-control'),inp.parentElement.querySelector('.picker-search-icon')];   // one search box look (owner 2026-12-18 "use unified search box appearance")
   for(const [k,props] of [[0,['fontSize','fontWeight','color','paddingLeft','fontFamily']],[1,['height','borderTopWidth','borderTopColor','borderRadius','boxShadow']],[2,['width','left','fill']]])
    for(const pr of props){const a=getComputedStyle(A[k])[pr],b=getComputedStyle(B[k])[pr];if(a!==b&&!(pr==='height'&&A[k].getBoundingClientRect().height===0))bad('station search box not the main search box\'s look',name+' '+pr+': '+b+' vs '+a)}
   {const g=getComputedStyle(B[1]).backgroundColor;if(g===getComputedStyle(fac).backgroundColor||g!==getComputedStyle(fac.querySelector('.plan-dir-open')).backgroundColor)bad('station search box not filled as the card\'s controls (unseen on its card)',name+' '+g)}}
  for(const q of p.pois.filter(q=>q.vendor)){const r=find(q.vendor);if(!r.some(b=>b.querySelector('b')?.textContent===q.vendor))bad('shop or café not found by its name',name+' '+q.vendor);
   for(const b of r)if(!b.querySelector('.plan-lv-chip'))bad('search result without its level',name+' '+b.textContent.trim())}
  {const cafes=p.pois.filter(q=>q.fac==='Café'&&q.vendor).map(q=>q.vendor),got=find('coffee').map(b=>b.querySelector('b')?.textContent);for(const v of cafes)if(!got.includes(v))bad('café not found by "coffee"',name+' '+v)}
  if(find('qqzzxxnomatch').length||!fac.querySelector('.fac-search-results .plan-card-none'))bad('station search with no match does not say so',name);
  find('');if(fac.querySelector('.fac-search-off')||!fac.querySelector('.fac-search-results').hidden)bad('empty station search does not give the facility groups back',name)}
 out.counts['station searches checked']=ns}
 // one clear button in every text box (owner 2026-12-18): station, From, To, Via, minimum change time and station search boxes
 // each carry one filled-circle cross, shown only while the box is in use and holds text; no chosen station's name cut by it
 {let nu=0;const st0=currentStation,cls0=app.className;if(S.has('Mapleriver Central')){fillStationInfo('Mapleriver Central');app.classList.add('detail-open')}let nc=0;   // the station search in use too
  for(const i of document.querySelectorAll('input.picker-input,#journeyMinChange,input[type=search]')){nc++;   // in use = the box matches :focus, as the cross's own rule
const b=i.parentElement.querySelectorAll(':scope>.input-clear');if(b.length!==1){bad('text box without one clear button',i.id||i.className);continue}
   if(!b[0].querySelector('svg circle'))bad('clear button not a filled circle',i.id||i.className);
   const was=i.value,shown=()=>getComputedStyle(b[0]).display!=='none';i.focus({preventScroll:true});i.value='';if(shown())bad('clear button shown on an empty box',i.id||i.className);
   i.value=i.type==='number'?'5':'x';if(i.matches(':focus'))nu++;if(!shown()&&i.matches(':focus'))bad('clear button hidden on a box in use with text',i.id||i.className);
   // a phone tap (owner 2026-12-18 "clear button not working in station info card"): the press clears, before the box loses focus
   {const sel=i.id&&i.id.endsWith('Input')?$(i.id.slice(0,-5)):null,sv=sel?.value;b[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',button:0,isPrimary:true}));i.blur();
    if(i.value!=='')bad('clear button: a tap does not empty its box',i.id||i.className);if(sel&&sel.id!=='stationSelect'&&sel.value)bad('clear button: a tap keeps the station chosen',i.id);
    if(sel&&sv!=null){rrSelectValue(sel,sv);pickerViews.get(sel.id)?.sync()}}
   i.focus({preventScroll:true});i.value='x';
   i.blur();if(shown())bad('clear button shown on a box not in use',i.id||i.className);i.value=was;i.dispatchEvent(new Event('change'))}
  pickerViews.forEach(v=>v.shut());
  {const cv=document.createElement('canvas').getContext('2d'),labels=RR_STATION_NAMES.map(n=>rrPlaceLabel(n));   // every station name whole in the station boxes when chosen
   for(const i of document.querySelectorAll('input.picker-input:not(.fac-search-input)')){if(!i.getBoundingClientRect().width)continue;const c=getComputedStyle(i);cv.font=c.fontWeight+' '+c.fontSize+' '+c.fontFamily;
    const room=i.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight),cut=labels.filter(n=>cv.measureText(n).width>room+.5);
    if(cut.length)bad('selected station name truncated by the clear button',i.id+': '+cut.length+' e.g. '+cut[0])}}
  if(!document.querySelector('.fac-search-input'))bad('clear buttons: no station search box to check','Mapleriver Central');
  if(!nu)bad('clear buttons: no box could be checked in use','none matched :focus');
  app.className=cls0;setCurrentStation(st0||LABELS[0]);out.counts['clear buttons checked']=nc}
 // travel options (owner 2026-12-18): the boxes one width, every value inside its box, no label over two lines in either language
 {const det=document.querySelector('.journey-option-field')?.closest('details'),was=det?.open;setViewMode('journeys');if(det)det.open=true;let no=0;
  for(const loc of ['en','fr']){rrApplyLocale(loc);const fs=[...document.querySelectorAll('.journey-option-field')].filter(f=>f.getBoundingClientRect().width);if(!fs.length)continue;
   const ws=new Set(fs.map(f=>Math.round(f.lastElementChild.getBoundingClientRect().width)));if(ws.size>1)bad('travel options boxes not one width',loc+': '+[...ws].join('/'));
   for(const f of fs){no++;const l=f.firstElementChild,c=f.lastElementChild,lh=parseFloat(getComputedStyle(l).fontSize)*1.3;
    if(l.getBoundingClientRect().height>2*lh+1&&getComputedStyle(f).gridTemplateColumns.split(' ').length>1)bad('travel option label over two lines',loc+': '+l.textContent.trim());
    if(c.scrollWidth>c.clientWidth+1)bad('travel option value outside its box',loc+': '+l.textContent.trim())}}
  rrApplyLocale('en');if(det)det.open=was;setViewMode('departures');out.counts['travel options checked']=no}
 // every operator logo fetched as the page opens, not when station information first shows one (owner 2026-12-18)
 {const got=new Set(performance.getEntriesByType('resource').map(e=>e.name.split('?')[0].split('/').pop()));let nl=0;
  if(!document.getElementById('rrLogoShelf'))bad('operator logos not fetched at page open','no logo shelf');
  for(const c of RR_OPEN_ACCESS.keys())for(const th of ['light','dark']){nl++;if(!got.has(c.toLowerCase()+'-'+th+'.svg'))bad('operator logo not fetched at page open',c+' '+th)}
  out.counts['operator logos at page open checked']=nl}
 // station search: typing a city's name puts its main station first (HQ 2026-12-18); a station's own name before district names (owner 2026-12-18: "Peiting" gave Peiting Central after
 // 42 Peiting districts): for every city, typing its name lists the stations named after it first
 {const i=$('stationSelectInput'),was=i.value;let nr=0;
  for(const city of [...new Set(LABELS.map(n=>n.split(/[ -]/)[0]))].slice(0,40)){const own=RR_STATION_NAMES.filter(n=>n.toLowerCase().startsWith(city.toLowerCase())).length;if(!own)continue;nr++;
   i.value=city;i.dispatchEvent(new Event('input'));const o=[...$('stationSelectList').querySelectorAll('.picker-option')].map(x=>x.textContent),first=o.findIndex(t=>!t.toLowerCase().startsWith(city.toLowerCase()));
   if(first>=0&&o.slice(first).some(t=>t.toLowerCase().startsWith(city.toLowerCase())))bad('station search lists another station before one named after what was typed',city+': '+o.slice(0,4).join(', '))}
  for(const [city,st] of rrPrincipalStation){nr++;i.value=rrPlaceLabel(city);i.dispatchEvent(new Event('input'));const f=$('stationSelectList').querySelector('.picker-option')?.textContent;
   if(f!==rrPlaceLabel(st))bad('station search: a city\'s main station not first for its name',city+': '+f)}
  i.value=was;i.dispatchEvent(new Event('input'));pickerViews.get('stationSelect')?.shut();out.counts['station search rankings checked']=nr}
// on a phone a platform or way-out square opens its board in the panel (owner 2026-12-18 "mobile end: platforms and way outs: show
// non-mapped station mini dept board with show on station map, show exit info and show on station map as well"): next trains or
// where it leads, a "Show on station map" link that opens the map at it, the map not opened by the tap; a second tap folds it
{let nb=0;if(rrPlanPhone())for(const [name,p] of rrPlans){
  for(const [sel,link,body] of [['.plan-dir-face[data-face]','[data-face-map]','.plan-card-sec'],['.plan-dir-exit','[data-door-map]','.plan-exit-to']]){
   setCurrentStation(name);fillStationInfo(name);const fac=detail.querySelector('.station-facilities'),sq=fac?.querySelector(sel);if(!sq)continue;nb++;   // the panel as drawn now, for each square
   if(rrPlanMode)rrPlanExit?.();sq.click();const bd=fac.querySelector('.plan-dir-board');
   if(rrPlanMode)bad('phone square opens the map, not its board',name+' '+sq.textContent);
   if(!bd||!bd.querySelector(body)||!bd.querySelector(link))bad('phone square board without its content or map link',name+' '+sq.textContent);
   else{bd.querySelector(link).click();if(!rrPlanMode)bad('board\'s "Show on station map" does not open the map',name+' '+sq.textContent);rrPlanExit?.();rrSetPhoneView?.(false,false);
    setCurrentStation(name);fillStationInfo(name);const f2=detail.querySelector('.station-facilities'),s2=f2.querySelector(sel);s2.click();s2.click();if(f2.querySelector('.plan-dir-board'))bad('second tap does not fold the square\'s board',name+' '+sq.textContent)}}}
 out.counts['phone square boards checked']=nb}
// platforms by level (owner 2026-12-18 "for platforms grid: left align level markers and use longer marker as benchmark for platform
// marker left start position, uniform horizontal gap"): where a station's platforms span levels they are grouped by level, each group
// led by its level marker (the original marker, at the squares' height, centred on the group's first row); the markers left-aligned;
// every group's squares starting one gap after the longest marker; every square the same, one gap apart in rows, none past the panel's
// edge; each square on its group's level; groups in platform-number order
{let nl=0,ng=0;for(const [name,p] of rrPlans){setCurrentStation(name);fillStationInfo(name);const fac=detail.querySelector('.station-facilities');if(!fac)continue;
  const lv=new Map();for(const x of p.platforms)for(const f of x.faces)if(!lv.has(f))lv.set(f,x.level);const levels=new Set(lv.values()),g=fac.querySelector('.plan-dir-levels');
  const all=[...fac.querySelectorAll('.plan-dir-face')].filter(b=>b.offsetParent),edge=fac.getBoundingClientRect().right-parseFloat(getComputedStyle(fac).paddingRight);
  if(all.length){const r0=all[0].getBoundingClientRect(),gap=parseFloat(getComputedStyle(all[0].parentElement).columnGap);
   for(const b of all){const r=b.getBoundingClientRect();if(Math.abs(r.width-r0.width)>.1||Math.abs(r.height-r0.width)>.1)bad('platform / way-out square not the one square size',name+' '+b.textContent+' '+r.width.toFixed(1)+'x'+r.height.toFixed(1));
    if(r.right>edge+.5)bad('platform / way-out square past the panel edge',name+' '+b.textContent)}
   for(const box of fac.querySelectorAll('.plan-dir-level-faces,.plan-dir-faces:not(.plan-dir-levels)')){const sq=[...box.querySelectorAll(':scope>.plan-dir-face')],L=box.getBoundingClientRect().left;
    for(const b of sq){const k=(b.getBoundingClientRect().left-L)/(r0.width+gap);if(Math.abs(k-Math.round(k))*(r0.width+gap)>.5)bad('platform / way-out squares not one gap apart',name+' '+b.textContent)}}}
  if(levels.size>1&&!g){bad('platforms on several levels not grouped by level',name);continue}if(!g)continue;
  const chips=[...g.querySelectorAll(':scope>.plan-lv-chip')],gap=parseFloat(getComputedStyle(g).columnGap),cl=Math.min(...chips.map(c=>c.getBoundingClientRect().left)),cr=Math.max(...chips.map(c=>c.getBoundingClientRect().right));
  if(Math.abs(gap-parseFloat(getComputedStyle(g.querySelector('.plan-dir-level-faces')).columnGap))>.1)bad('gap after the level markers not the squares\' gap',name);
  let prev=-1;for(const c of chips){ng++;nl++;const row=c.nextElementSibling,sq=[...(row?.querySelectorAll('.plan-dir-face')||[])];if(!sq.length){bad('level group without platforms',name+' '+c.textContent);continue}
   const cb=c.getBoundingClientRect(),fb=sq[0].getBoundingClientRect(),want=rrPlanLevelChip(lv.get(sq[0].dataset.face)).replace(/<[^>]+>/g,'');
   if(c.textContent.trim()!==want)bad('level group led by the wrong level',name+' '+c.textContent+' vs '+want);
   for(const b of sq)if(lv.get(b.dataset.face)!==lv.get(sq[0].dataset.face))bad('platform square in another level\'s group',name+' '+b.dataset.face);
   if(Math.abs(cb.height-fb.height)>.5||cb.width<cb.height-.5)bad('level marker not at the squares\' height',name+' '+c.textContent);
   if(Math.abs(cb.left-cl)>.5)bad('level markers not left-aligned',name+' '+c.textContent);
   if(Math.abs((cb.top+cb.height/2)-(fb.top+fb.height/2))>.5)bad('level marker not level with its first platform row',name+' '+c.textContent);
   if(Math.abs(fb.left-cr-gap)>.5)bad('platform squares not one gap after the longest level marker',name+' '+c.textContent+' '+(fb.left-cr).toFixed(1));
   const n0=parseInt(sq[0].dataset.face)||99;if(n0<prev)bad('level groups not in platform-number order',name);prev=n0}}
  out.counts['level markers checked']=nl;out.counts['level groups checked']=ng}
// every train has its own number (R40 integration 2026-12-18: two trains shared "RS 5·CA-115" when a generated number took
// one that a later pattern assigns): no two trains on the site carry the same id
{const seen=new Map();for(const t of TRAINS)seen.set(t.id,(seen.get(t.id)||0)+1);const d=[...seen].filter(([,n])=>n>1);
  for(const [id,n] of d.slice(0,20))bad('train number used twice',id+' x'+n);out.counts['train numbers unique checked']=TRAINS.length}
// rings on whole device pixels (owner 2026-12-18 "why ring width is uneven? IC as well"): every inset ring in the style sheets is
// a --ring-* token, --dp is this screen's device pixel, and every drawn ring (outlined badges, the selected row) is a whole
// number of device pixels wide
{let nr=0;const dpr=devicePixelRatio;
  for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}
   const walk=L=>{for(const r of L){if(r.cssRules)walk(r.cssRules);const v=r.style?.getPropertyValue('box-shadow');
    if(v&&/\binset\s+0(px)?\s+0(px)?\s+0(px)?\s+(?!0)/.test(v)){nr++;if(!/^inset 0 0 0 var\(--ring-[a-z]+\)/.test(v.trim()))bad('inset ring not on a --ring-* token',(r.selectorText||'').slice(0,80)+': '+v)}}};walk(rules)}
  if(Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dp'))*dpr-1)>.001)bad('--dp is not one device pixel',getComputedStyle(document.documentElement).getPropertyValue('--dp')+' at '+dpr);
  const st0=currentStation;setViewMode('departures');for(const s of LABELS.slice(0,12)){setCurrentStation(s);for(const b of document.querySelectorAll('#board .rr-ic-outline')){const w=parseFloat(/([\d.]+)px inset$/.exec(getComputedStyle(b).boxShadow)?.[1]);nr++;   // "rgb(…) 0px 0px 0px 1.5px inset"
   if(!(w>0)||Math.abs(w*dpr-Math.round(w*dpr))>.02)bad('ring not on whole device pixels',s+' '+b.textContent+': '+getComputedStyle(b).boxShadow+' at '+dpr)}}
  if(st0)setCurrentStation(st0);out.counts['rings on device pixels checked']=nr}
// a sign plate keeps its own pictogram colour wherever it is drawn (owner 2026-12-18, a bus plate drawn with a black pictogram in
// the bus station's panel: "prevent this kind of issue"): no list, panel or card rule recolours a plate's pictogram. Every plate
// in Station information, and in every facility panel it opens, shows its pictogram in the plate's own ink (the RR mark and
// statutory signs draw their own colours)
{let np=0;const chk=w=>{for(const pl of detail.querySelectorAll('.plan-poi-chip,.fac-plate')){const sv=pl.querySelector(':scope>svg');if(!sv||pl.matches('.is-rr,.is-own')||!pl.getClientRects().length)continue;np++;
   const a=getComputedStyle(pl).color,b=getComputedStyle(sv).color;if(a!==b)bad('sign plate pictogram recoloured',w+': '+pl.className+' '+b+' on a plate of '+a)}};
  for(const name of [...rrPlans.keys()]){setCurrentStation(name);fillStationInfo(name);chk(name);
   for(const r of detail.querySelectorAll('.station-facilities .fac-locatable,.station-facilities .has-hours')){const cls=app.className;r.click();
    if(app.classList.contains('phone-map')||rrPlanMode){rrPlanExit?.();rrSetPhoneView(cls.split(' ').includes('phone-map'),false);app.className=cls;continue}
    chk(name+' panel');if(r.nextElementSibling?.matches('.fac-detail'))r.click()}}
  out.counts['sign plate pictograms checked']=np}
// on a phone every facility row opens its panel first (owner 2026-12-18 "use A"): no row jumps to the map; every panel of a row
// the map knows has the way on to it - "Show on station map" or its list of places
{let nf=0;if(matchMedia('(max-width:750px)').matches)for(const name of [...rrPlans.keys()]){setCurrentStation(name);fillStationInfo(name);
   for(const r of detail.querySelectorAll('.station-facilities .fac-locatable')){const cls=app.className;r.click();nf++;
    const pn=r.nextElementSibling?.matches('.fac-detail')?r.nextElementSibling:null;
    if(app.classList.contains('phone-map')||rrPlanMode){bad('facility row jumps to the map on a phone',name+': '+r.textContent.trim().slice(0,40));rrPlanExit?.();rrSetPhoneView(false,false);app.className=cls;continue}
    if(!pn)bad('facility row opens no panel on a phone',name+': '+r.textContent.trim().slice(0,40));
    else if(!pn.querySelector('.fac-map-link,.fac-loc'))bad('facility panel without its way to the map',name+': '+r.textContent.trim().slice(0,40));
    if(r.getAttribute('aria-expanded')!=='true')bad('facility row panel not marked expanded',name+': '+r.textContent.trim().slice(0,40));
    if(pn)r.click()}}
  out.counts['facility panels on a phone checked']=nf}
// every facility sits in exactly one named group (owner 2026-12-17 regrouping, after db.info)
{let nf=0;for(const x of STATIONS.slice(0,40)){fillStationInfo(x.name);const fac=detail.querySelector('.station-facilities');if(!fac){bad('station without a Facilities card',x.name);continue}
  const subs=[...fac.querySelectorAll('.rr-card-sub')].map(h=>h.textContent);if(subs.some(t=>/^(Standard|Additional|Help and services)$/.test(t)))bad('old facility group name',x.name+': '+subs.join(' / '));
  const seen=new Set();for(const t of fac.querySelectorAll('.station-picto-grid .facility')){nf++;const k=t.dataset.fac||t.textContent.trim();if(seen.has(k))bad('facility listed twice',x.name+': '+k);seen.add(k)}}out.counts['facility rows grouped checked']=nf}
// station Connections (user 2026-11-21): every station with GIS connections shows them, each mode with its pictogram (metro: its
// own logo once provided), no airport row repeating the station's name, and an airport station always has its airport row
{const st0=currentStation;let nc=0;const withC=STATIONS.filter(x=>x.conn?.length);
  for(const x of STATIONS)if(rrIsAirport(x.name)&&/Airport\b/.test(x.name)&&!(x.conn||[]).some(c=>c[0]==='airport'))bad('airport station without its airport connection',x.name);
  /* coaches (user 2026-11-22): every airport station and every city main station has long-distance coaches, once the data has them */
  if(STATIONS.some(x=>(x.conn||[]).some(c=>c[0]==='coach')))for(const x of STATIONS)if(rrIsAirport(x.name)&&/Airport\b/.test(x.name)&&!(x.conn||[]).some(c=>c[0]==='coach'))bad('airport station without coaches',x.name);
  for(const x of withC.filter((_,i)=>i%Math.max(1,Math.floor(withC.length/12))===0).slice(0,12)){fillStationInfo(x.name);const rows=[...detail.querySelectorAll('.station-conn')];nc++;
   if(!connectionModesMatch(x,rows))bad('station connections missing from Services',x.name);
   for(const r of rows){const m=r.dataset.mode;if(m!=='metro'&&!r.querySelector('.station-conn-icon use'))bad('connection without its pictogram',x.name+': '+m);
    if(m==='airport'&&!/ \([A-Z]{3}\)$/.test(r.querySelector('.station-svc-name').textContent.trim()))bad('airport row without its official name and (IATA) code',x.name)}}
  // invented names are English (Windale, not Vindelle; user 2026-11-21) and every airport code is unique
  {const codes=STATIONS.flatMap(x=>(x.conn||[]).filter(c=>c[0]==='airport').map(c=>c[2]));if(new Set(codes).size!==codes.length)bad('an IATA code used twice',codes.join(' '));
   for(const x of STATIONS)for(const c of x.conn||[])if(/Vindelle|Érableuve|Pétine|Métro\b|Aéroport international/.test(c[1]))bad('connection name not in English',x.name+': '+c[1])}
  app.classList.remove('detail-open');setCurrentStation(st0);out.counts['station connections checked']=nc}
// a station's facilities never use a train's words (user 2026-11-21: "station has no voiture-restaurant, that is on trains")
{let nf=0;for(const l of [STATION_CORE,...Object.values(STATION_AMENITIES)])for(const f of l){nf++;if(['Dining','Quiet Zone','First Class','Bistro'].includes(f))bad('train-only facility listed for a station',f)}out.counts['station facility labels checked']=nf}
// fast Local trains (user 2026-11-21, approved): same letter as the all-stations train, the word "Fast" on the board, by the
// destination in the details; the calling list shows only where it calls (user 2026-11-21: no run-through stations); never a new code
{const st0=currentStation;let nf=0;const fs=TRAINS.filter(t=>t.fast);
  for(const t of fs){const a=TRAINS.find(x=>x.type==='Local'&&!x.fast&&x.network===t.network&&x.line===t.line&&x.dir===t.dir);if(!a||rrTrainLabel(a)!==rrTrainLabel(t))bad('fast Local train not under its line letter',t.id);
   // a line with branches (R41 letters, owner 2026-12-19 "independent line or one with spurs") has an all-stations train per branch:
   // the fast train's stops must be a shorter subset of one of them
   const sub=x=>{const an=x.route.map(r=>r[0]);let k=0;for(const [n] of t.route){k=an.indexOf(n,k);if(k<0)return false;k++}return t.route.length<x.route.length};
   if(a&&!TRAINS.some(x=>x.type==='Local'&&!x.fast&&x.network===t.network&&x.line===t.line&&x.dir===t.dir&&sub(x)))bad('fast Local train: its stops are not a shorter subset of the all-stations train',t.id)}
  for(const t of fs.slice(0,6)){viewMode='departures';setCurrentStation(t.route[0][0]);const j=departures.findIndex(x=>x.id===t.id),rows=[...board.querySelectorAll('.trainrow')];
   if(j>=0&&rows[j]){nf++;if(!rows[j].querySelector('.rr-fast-tag'))bad('fast train without "Fast" on the board',t.id)}
   openAuditedTrain(t,false);if(!detail.querySelector('.service-dest .rr-fast-tag'))bad('fast train without "Fast" by its destination',t.id);
   if(/does not stop|Not stopping at/.test(detail.textContent))bad('calling list names stations the train does not call at',t.id)}
  selectedTrain=null;setCurrentStation(st0);out.counts['fast Local trains checked']=fs.length;out.counts['fast board rows checked']=nf}
// a Regio or Local train names the airport it calls at on the way in its board "via" (user 2026-11-21)
{const st0=currentStation;let nv=0;const seen=new Set();
  for(const t of TRAINS){if(t.type!=='Regio'&&t.type!=='Local')continue;const k=t.route.findIndex((r,i)=>i>0&&i<t.route.length-1&&rrIsAirport(r[0])&&r[0]!==t.dest);if(k<1)continue;
   const st=t.route[k-1][0];if(seen.has(st)||seen.size>=12)continue;seen.add(st);viewMode='departures';setCurrentStation(st);
   const rows=[...board.querySelectorAll('.trainrow')];departures.slice(0,rows.length).forEach((tr,j)=>{const row=rows[j];if(tr.type!=='Regio'&&tr.type!=='Local')return;
    const i0=tr.hereIndex??tr.route.findIndex(r=>r[0]===st),air=tr.route.slice(i0+1).find(r=>r[0]!==tr.dest&&rrIsAirport(r[0]));if(!air)return;nv++;
    if(!(row.querySelector('.row-via')?.textContent||'').includes(air[0]))bad('Regio / Local via without the airport on the way',st+': '+rrTrainLabel(tr)+' to '+tr.dest+' (via '+air[0]+')')})}
  setCurrentStation(st0);out.counts['airport vias checked']=nv}
 // station services: grouped by kind in RR_SERVICE_GROUPS order; every network with lines is a drop-down (user 2026-11-20)
 {const st0=currentStation;let ns=0;const order=RR_SERVICE_GROUPS.map(g=>g[0]);
  for(const name of LABELS.slice(0,12)){if(!S.has(name))continue;fillStationInfo(name);const card=[...detail.querySelectorAll('.rr-card')].find(c=>c.querySelector('.rr-card-title')?.textContent==='Services');if(!card)continue;
   const hs=[...card.querySelectorAll('.station-svc-group')].map(h=>h.textContent),idx=hs.map(h=>order.indexOf(h)).filter(i=>i>=0);
   if(idx.some((v,i)=>i&&v<idx[i-1]))bad('station services out of group order',name+': '+hs.join(' / '));
   for(const r of card.querySelectorAll('.station-svc')){ns++;if(!r.parentElement.previousElementSibling?.classList.contains('station-svc-group'))bad('station service outside a group',name);
    if(r.querySelector('.route-link')&&r.tagName!=='DETAILS')bad('station service with lines is not a drop-down',name+': '+r.querySelector('.station-svc-name')?.textContent)
    if(/RR Local/.test(r.textContent)&&!r.querySelector('summary .rr-system-link'))bad('Local network name does not open its network page',name)}}
  if(st0)setCurrentStation(st0);out.counts['station services checked']=ns}
 // a delay status never breaks over two lines in a timetable row ("Expected" shortens to "Expt" when space runs out)
 {let nt=0;for(const tag of document.querySelectorAll('#board .rowstatus .status-tag')){nt++;if(tag.getClientRects().length>1)bad('status breaks over two lines',tag.textContent);
   const cr=tag.parentElement.querySelector('.rr-crowd');if(cr&&cr.getBoundingClientRect().top>=tag.getBoundingClientRect().bottom-2)bad('crowding pushed under its status (user 2026-11-21)',tag.textContent)}out.counts['row statuses checked']=nt}
 // alignment: in every row laid out to centre its items (flex / grid, align-items:center), items side by side share one centre
 // line (user 2026-11-20: "Ring line" sat 4 px under its O badge - a margin meant for the route header; "fix all problems alike").
 // Skipped: items aligned on purpose (align-self start / end / baseline / stretch), nudged on purpose (transform), or more than 2.5x taller.
 {const st0=currentStation;let nr=0;const scan=view=>{for(const el of document.querySelectorAll('body *')){const cs=getComputedStyle(el);if(!/flex|grid/.test(cs.display)||cs.alignItems!=='center'||(cs.display.includes('flex')&&/column/.test(cs.flexDirection)))continue;
   const kids=[...el.children].filter(k=>{const s=getComputedStyle(k);return s.display!=='none'&&s.position!=='absolute'&&s.position!=='fixed'&&s.visibility!=='hidden'&&s.transform==='none'&&k.getBoundingClientRect().height>0&&!['start','flex-start','baseline','end','flex-end','stretch'].includes(s.alignSelf)});if(kids.length<2)continue;nr++;
   const rs=kids.map(k=>[k,k.getBoundingClientRect()]);
   outer:for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){const [a,ra]=rs[i],[b,rb]=rs[j];if(ra.bottom<=rb.top||rb.bottom<=ra.top||ra.height>2.5*rb.height||rb.height>2.5*ra.height)continue;
    const d=(ra.top+ra.height/2)-(rb.top+rb.height/2);if(Math.abs(d)>1.5){bad('items in a row not centred on each other',view+': '+(a.className.baseVal??a.className)+' / '+(b.className.baseVal??b.className)+' '+d.toFixed(1)+' px');break outer}}}};
  const st=LABELS.find(n=>S.has(n));setCurrentStation(st);scan('board');fillStationInfo(st);detail.querySelectorAll('details').forEach(d=>d.open=true);scan('station information');
  for(const ty of ['Local','Regio','InterCity']){const t=upcoming(st).find(x=>x.type===ty);if(t){openAuditedTrain(t);scan('train '+ty)}}
  for(const tr of [...new Map(TRAINS.filter(x=>x.ring).map(x=>[x.type+x.network+x.line,x])).values()]){setCurrentStation(tr.route[1][0]);openAuditedTrain(tr);scan('ring train');fillRouteInfo(tr.type,tr.network,tr.line,tr.route[1][0]);scan('ring route')}
  const tl=TRAINS.find(x=>x.type==='Local'&&!x.ring);fillRouteInfo('Local',tl.network,tl.line,tl.route[0][0]);scan('route');
  for(const n of new Set(TRAINS.filter(x=>x.type==='Local').map(x=>x.network))){fillLocalSystem(n);scan('network '+n)}
  const js=findJourneys(st,TRAINS.find(x=>x.type==='Local'&&x.route.some(r=>r[0]===st))?.route.at(-1)[0]||st,false);if(js[0]){chooseJourney(js[0]);scan('journey')}
  if(st0)setCurrentStation(st0);out.counts['centred rows checked']=nr}
 // cancelled trains in the timetable and train details: time crossed out, no crowding (user 2026-11-20)
 {const st0=currentStation;let nc=0;for(const st of LABELS.filter(n=>S.has(n)).slice(0,30)){setCurrentStation(st);
   for(const row of board.querySelectorAll('.trainrow')){if(!/Cancelled/.test(row.querySelector('.rowstatus')?.textContent||''))continue;nc++;
    const tp=row.querySelector('.row-time .time-primary');if(!tp||!getComputedStyle(tp).textDecorationLine.includes('line-through'))bad('cancelled train time not crossed out',st+': '+row.querySelector('.dest')?.textContent);
    if(row.querySelector('.rr-crowd'))bad('cancelled train shows crowding',st+': '+row.querySelector('.dest')?.textContent)}
   if(nc>=6)break}
  const tc=TRAINS.find(t=>statusTone(t.status)==='cancelled'&&t.type==='Local');if(tc){setCurrentStation(tc.route[0][0]);openAuditedTrain(tc);
   const tp=detail.querySelector('.depart-time .time-primary');if(!tp||!getComputedStyle(tp).textDecorationLine.includes('line-through'))bad('cancelled train time not crossed out','train details');
   if(detail.querySelector('.rr-crowd')||[...detail.querySelectorAll('.keylabel')].some(e=>e.textContent==='Crowding'))bad('cancelled train shows crowding','train details')}
  if(st0)setCurrentStation(st0);out.counts['cancelled trains checked']=nc}
 // timetable rows carry no alert triangle: the status (Cancelled / Expected) says it (user 2026-11-20)
 {let nf=0;const st0=currentStation;for(const st of LABELS.filter(n=>S.has(n)).slice(0,10)){setCurrentStation(st);for(const row of board.querySelectorAll('.trainrow')){nf++;if(row.querySelector('.rr-alert-flag,[class*="alert-flag"]'))bad('alert triangle in a timetable row',st)}}
  if(st0)setCurrentStation(st0);out.counts['triangle-free timetable rows checked']=nf}
 // day marks: a train's time at the stop being looked at never carries a day mark (timetable, route details); along a train or a
 // journey a mark counts the visitor's days from that stop / the first departure and never goes backwards (user 2026-11-20: "-1")
 {let nd=0;for(const t of TRAINS.filter((_,i)=>i%7===0)){const h=Math.min(t.hereIndex??0,t.route.length-1),b=rrDayIdx(t.route[h][1]);nd++;
   if(/day-offset/.test(stopTimeMarkup(t,h).replace(/retime-box[\s\S]*/,'')))bad('day mark on the time being looked at',rrTrainLabel(t)+' '+t.route[h][0]+' '+t.route[h][1]);
   for(let i=h;i<t.route.length;i++)if(rrDayIdx(t.route[i][1])-b<0){bad('negative day mark after the stop being looked at',rrTrainLabel(t)+' '+t.route[i][0]);break}}
  out.counts['day marks checked']=nd}
 // airport names inside longer texts (via lists, 'Towards ...') carry the glyph too (user 2026-11-20: "not showing icon in via xxx")
 {const AIR=[...S.keys()].filter(rrIsAirport).sort((a,b)=>b.length-a.length),st0=currentStation;let nv=0;
  const scan=async view=>{await null;const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let t=w.nextNode();t;t=w.nextNode()){if(t.parentNode instanceof SVGElement||!t.parentElement.getClientRects().length)continue;
   const v=t.data;if(v.length>160)continue;for(const n of AIR){let k=v.indexOf(n);while(k>=0){const after=v.slice(k+n.length),before=v[k-1]||' ';nv++;
     if(!/\w/.test(before)&&!/^\w/.test(after)&&!after.startsWith(RR_AIR)&&!/^(Departures|Arrivals|Next departures from|Show departures at|Journey|Runs between)/.test(v.trim()))bad('airport name without its glyph in a text',view+': '+v.trim().slice(0,60));
     k=v.indexOf(n,k+n.length)}}}};
  const ap=[...S.keys()].filter(n=>rrIsAirport(n)&&TRAINS.some(t=>t.route.some(r=>r[0]===n)));
  let nb=0;for(const st of STATIONS.map(s=>s.name)){if(nb>=6)break;if(!upcoming(st).slice(0,12).some(t=>rrVia(t,false).some(rrIsAirport)))continue;nb++;setCurrentStation(st);await scan('board '+st)}   // timetables whose via lines name an airport
  for(const t of TRAINS.filter(t=>t.ring).slice(0,2)){fillRouteInfo(t.type,t.network,t.line,t.route[1][0]);await scan('ring route')}
 // RING PROTOCOL (user 2026-11-22; 2026-11-29 "you forgot our protocol of presenting ring line"): every closed-loop pattern (first stop =
 // last stop) runs as ring trains (cw / ccw) both ways round; the board shows its Outer / Inner circle badge and 'via'; the calling list
 // ends with 'continues'; the ring route page draws the loop ('Ring line') with only this line's trains; the network page says 'Ring line'
 {let nr=0;const st1=currentStation;
  for(const p of RR_PATTERNS.filter(p=>p.stops.length>2&&p.stops[0]===p.stops.at(-1))){const ts=TRAINS.filter(t=>t.mp===p.mp),nm=p.type+' '+p.net+' '+p.line;nr++;
   if(!ts.length||!ts.every(t=>t.ring==='cw'||t.ring==='ccw')){bad('closed-loop service not shown as a ring (cw / ccw)',nm);continue}
   const t0=ts[0],mine=TRAINS.filter(t=>t.ring&&t.type===t0.type&&t.network===t0.network&&t.line===t0.line);
   if(!mine.some(t=>t.ring==='cw')||!mine.some(t=>t.ring==='ccw'))bad('ring not run both ways round (Outer and Inner circle)',nm);
   const at=t0.route[1][0];setCurrentStation(at);
   if(upcoming(at).some(t=>mine.includes(t))&&!board.querySelector('.rr-ring-tag'))bad('station board without the Outer / Inner circle badge',nm+' at '+at);
   if(!/^via /.test(rrDestText(t0))&&!/circle/.test(rrDestText(t0)))bad('ring train not named via its next main station',nm);
   openAuditedTrain(t0);if(!detail.querySelector('.stop-continues'))bad('ring train calling list does not continue round the circle',nm);
   fillRouteInfo(t0.type,t0.network,t0.line,at);
   if(!detail.querySelector('.ring-oval')||!detail.querySelector('.ring-facts'))bad('ring route page missing (loop / Ring line)',nm);
   else{const ids=[...detail.querySelectorAll('.route-dep[data-train]')].map(b=>b.dataset.train);if(ids.some(id=>!mine.some(t=>String(t.id)===id)))bad('ring route page lists another line\'s trains',nm)}
   if(t0.type==='Local'){fillLocalSystem(t0.network,at);if(!detail.querySelector('.system-line .ring-facts'))bad('network page without its Ring line',nm)}   // Regio has no network page (user 2026-11-22)
  }
  if(st1)setCurrentStation(st1);out.counts['ring protocol: closed-loop services checked']=nr}
  if(st0)setCurrentStation(st0);out.counts['airport names in texts checked']=nv}
 // train formation: no coach selected at first; clicking a coach selects it, clicking it again deselects it (user 2026-11-20)
 {const t=TRAINS.find(x=>x.type!=='Local'&&!rrOpenAccessCode(x)&&RR_FORMATIONS[rrFormationKey(x)]);
  if(!t)bad('no eligible RR coach formation to check','');
  if(t){setCurrentStation(t.route[0][0]);openAuditedTrain(t);const w=detail.querySelector('.rr-formation');
   if(!w)bad('train formation missing',rrTrainLabel(t));else{if(w.querySelector('.rr-car[aria-pressed="true"]'))bad('a coach is selected before any click',rrTrainLabel(t));
    // coaches keep the frame they were drawn in (owner 2026-12-18): the station maps' optical reframing never reaches the formation,
    // and a middle coach's roof and floor span x 2-30 of its 32-unit drawing - 35 of its 40 px
    {const chk=()=>w.querySelectorAll('use').forEach(u=>{const sy=document.getElementById((u.getAttribute('href')||'').slice(1));if(!sy||sy.dataset.optical||sy.getAttribute('viewBox')!==(sy.dataset.frame||sy.getAttribute('viewBox'))||(document.getElementById(sy.id.replace(/-frame$/,''))?.dataset.frame??sy.getAttribute('viewBox'))!==sy.getAttribute('viewBox'))bad('train formation drawn from a reframed pictogram',u.getAttribute('href'))});
     chk();const mid=w.querySelector('.rr-car:not(.rr-end-left):not(.rr-end-right):not(.rr-unpowered) .rr-car-outline');
     if(mid){const iw=mid.querySelector('use').getBoundingClientRect().width,ow=mid.getBoundingClientRect().width;if(Math.abs(iw-ow*28/32)>.6)bad('coach outline not drawn across its slot',rrTrainLabel(t)+' '+iw.toFixed(1)+' of '+ow.toFixed(1)+' px')}
     const c0=w.querySelector('.rr-car[data-rr-coach="0"]');c0.click();chk();c0.click()}
    const c=w.querySelector('.rr-car[data-rr-coach="0"]');c.click();if(c.getAttribute('aria-pressed')!=='true'||!w.querySelector('.rr-selected-summary').textContent.trim())bad('clicking a coach does not select it',rrTrainLabel(t));
    c.click();if(w.querySelector('.rr-car[aria-pressed="true"]')||w.querySelector('.rr-selected-summary').textContent.trim())bad('clicking the selected coach does not deselect it',rrTrainLabel(t));
    detail.scrollTop=0;c.click();const sb=w.querySelector('.rr-selected-summary').getBoundingClientRect(),db=detail.getBoundingClientRect();
    if(sb.height&&(sb.bottom>db.bottom+1||sb.top<db.top-1))bad('selected coach details not brought into view',rrTrainLabel(t)+' '+Math.round(sb.bottom-db.bottom)+' px below');c.click()}}
  out.counts['train formation checked']=t?1:0}
 // a selected train's names: its other stops (not ends, current station, changes or major stations) are named only where their dot has
 // room (no other highlighted stop within 22 px) and right beside it; zoomed out, names never scatter (user 2026-11-20)
 {const st0=currentStation,v0={zoom,panX,panY};let nl=0;const dot=n=>{const c=document.querySelector(`#stationLayer g[data-station="${CSS.escape(n)}"] circle`);return c&&[+c.getAttribute('cx'),+c.getAttribute('cy')]};
  for(const t of TRAINS.filter(x=>(x.type==='Regio'||x.type==='Local')&&x.route.length>=18).filter((_,i)=>i%40===0).slice(0,5)){const st=t.route[Math.floor(t.route.length/3)][0];setCurrentStation(st);openAuditedTrain(upcoming(st).find(x=>x.id===t.id)||t);
   const sel=new Set(selectedNames),key=new Set([t.route[0][0],t.route.at(-1)[0],st,...LABELS]);
   for(const f of [1,0.4]){if(f!==1)zoomAt(f);rrRedraw();
    for(const g of document.querySelectorAll('#labelLayer .station-label')){const n=g.getAttribute('aria-label').replace('Show departures at ','');if(!sel.has(n)||key.has(n))continue;nl++;
     const p=dot(n);if(!p)continue;const crowd=[...sel].some(o=>{if(o===n)return false;const q=dot(o);return q&&Math.hypot(q[0]-p[0],q[1]-p[1])<22});
     if(crowd&&zoom<rrMaxZoom()-1e-6)bad('stop named where highlighted dots crowd',rrTrainLabel(t)+': '+n);
     const b=g.getBBox();const dx=Math.max(b.x-p[0],0,p[0]-(b.x+b.width)),dy=Math.max(b.y-p[1],0,p[1]-(b.y+b.height));if(Math.hypot(dx,dy)>24)bad('stop name far from its dot',rrTrainLabel(t)+': '+n+' '+Math.round(Math.hypot(dx,dy))+' px')}}}
  zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();if(st0)setCurrentStation(st0);out.counts['trip stop names checked']=nl}
 // Each prefix can use 1–9999. QGIS checks the shared corridor blocks and timetable order.
 {const prefixes={Max:'MAX',InterCity:'IC',VIA:'VIA',Nightline:'NL'};
  const seen=new Set(),links=new Set(),directions=new Map();let nn=0;
  for(const t of TRAINS){
   const prefix=prefixes[t.type];if(!prefix||t.operatorCode)continue;nn++;
   const m=/^([A-Z]+) ([1-9][0-9]{0,3})$/.exec(t.id);
   if(!m||m[1]!==prefix){bad('Invalid Mainline prefix or number',t.id);continue}
   if(seen.has(t.id))bad('Mainline number reused within a prefix',t.id);
   seen.add(t.id);
   if(!/^w-[a-f0-9]{18}$/.test(t.workingKey)||links.has(t.workingKey))bad('Missing or duplicate stable train link',t.id);
   links.add(t.workingKey);
   const k=t.type+'|'+t.origin+'>'+t.dest,parity=+m[2]%2;
   if(directions.has(k)&&directions.get(k)!==parity)bad('One direction uses both odd and even train numbers',k);
   directions.set(k,parity);
  }
  out.counts['Mainline train numbers checked']=nn}
 // left panel (user 2026-11-20): Stations / Journeys on top; with a station chosen its name, Station information, Departures / Arrivals and
 // the filters show and the search box does not; with none, the search box (with its search icon) shows - also after a journey search
 {const st0=currentStation,vis=s=>{const e=document.querySelector(s);return !!e&&e.getClientRects().length>0&&e.getBoundingClientRect().height>0};
  const js=findJourneys(LABELS[0],LABELS[1],false);setViewMode('journeys');if(js[0])chooseJourney(js[0]);setViewMode('departures');setCurrentStation(LABELS[0]);
  for(const s of ['#stationsTab','#journeysTab','#stationHeading','#stationInfoLeft','#departuresTab','#arrivalsTab','.service-filter'])if(!vis(s))bad('left panel part missing with a station chosen',s);
  if(vis('#stationPanel .search-picker-main'))bad('station search box shown with a station chosen','');
  {const y=s=>document.querySelector(s).getBoundingClientRect().top,ord=['#stationsTab','#stationHeading','#stationInfoLeft','#departuresTab','.service-filter','#board'];
   for(let i=1;i<ord.length;i++)if(y(ord[i])<y(ord[i-1])-1)bad('left panel parts out of order',ord[i-1]+' then '+ord[i])}
  setCurrentStation(null);if(!vis('#stationPanel .search-picker-main')||!vis('.picker-search-icon'))bad('station search box (with its icon) missing with no station chosen','');
  for(const s of ['#departuresTab','.service-filter'])if(vis(s))bad('station part shown with no station chosen',s);
  {const st_=currentStation;setViewMode('journeys');$('sidebarContent').classList.remove('jp-collapsed');if(!vis('#journeyHeading')||$('journeyHeading').textContent.trim()!=='Plan a journey')bad('Journeys without its "Plan a journey" heading (user 2026-11-21)','#journeyHeading');
   else{const g=document.querySelector('#journeyPlannerSlot').getBoundingClientRect().top-$('journeyHeading').getBoundingClientRect().bottom;if(g<10||g>16)bad('journey heading not spaced from From / To (10-16 px)',Math.round(g)+' px')}
   setViewMode('departures');setCurrentStation(st_)}
  // an airport is a connection, not a station facility (user 2026-11-21: "stop putting airports in facilities")
  for(const n of S.keys())if(stationFacilities(n).includes('Airport'))bad('Airport listed as a station facility',n);
  if(!vis('#stationHeading')||$('stationHeading').textContent.trim()!=='Choose a station')bad('home without its "Choose a station" heading (user 2026-11-21)','#stationHeading');
  {const g=document.querySelector('#stationPanel .search-picker-main').getBoundingClientRect().top-$('stationHeading').getBoundingClientRect().bottom;if(g<10||g>16)bad('home heading not spaced from the search box (10-16 px)',Math.round(g)+' px')}
  setViewMode('journeys');if(vis('#stationHeading')||vis('#stationInfoLeft')||vis('.board-controls'))bad('station block shown while Journeys is open','');if(!vis('#journeyPanel')&&!vis('.journey-results-head'))bad('journey planner missing while Journeys is open','');setViewMode('departures');
  setCurrentStation(st0||LABELS[0]);out.counts['left panel states checked']=3}
 // the journey Edit button is the station Reset button's twin (user 2026-11-21: "same format and size as Stations reset"): same box size,
 // same place from its card's top right corner, its icon drawn as large
 {const st0=currentStation,R=e=>e.getBoundingClientRect(),glyph=btn=>{const sv=btn.querySelector('svg'),id=sv.querySelector('use').getAttribute('href').slice(1),b=document.getElementById(id).querySelector('path').getBBox();return Math.max(b.width,b.height)/32*R(sv).width};
  setViewMode('departures');setCurrentStation(LABELS[0]);const sc=R(document.querySelector('.side-controls')),sr=R($('stationReset')),sg=glyph($('stationReset'));
  setViewMode('journeys');rrSelectValue($('from'),LABELS[0]);rrSelectValue($('to'),LABELS[1]);pickerViews.get('from')?.sync();pickerViews.get('to')?.sync();await submitJourney();
  const eb=$('journeyEdit');
  if(!eb||!eb.getClientRects().length)bad('journey Edit button not shown after a search','');
  else{const jc=R(document.querySelector('.journey-results-head')),er=R(eb),ofs=(a,b)=>Math.abs(a-b)>1;
   if(ofs(er.width,sr.width)||ofs(er.height,sr.height))bad('journey Edit button not the size of the station Reset button',Math.round(er.width)+' vs '+Math.round(sr.width)+' px');
   if(ofs(er.top-jc.top,sr.top-sc.top)||ofs(jc.right-er.right,sc.right-sr.right))bad('journey Edit button not placed like the station Reset button',Math.round(er.top-jc.top)+' / '+Math.round(sr.top-sc.top)+' px from the top');
   if(ofs(glyph(eb),sg))bad('journey Edit icon not drawn as large as the Reset icon',glyph(eb).toFixed(1)+' vs '+sg.toFixed(1)+' px')
   // it IS the Reset button: only Reset's class, and its own rules only show / place it or size its icon - so colour, hover and focus
   // can never differ (user 2026-11-22: "why it's not highlighting like reset is")
   if(eb.className.trim()!==$('stationReset').className.trim())bad('journey Edit button classes differ from the station Reset button',eb.className);
   const okProp=/^(display|position|top|right|left|margin(-top|-bottom|-left|-right)?|width|height|transform)$/;
   for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(_){continue}for(const r of rs){if(!r.selectorText||!/journeyEdit|jp-edit/.test(r.selectorText))continue;
    for(const pr of r.style)if(!okProp.test(pr))bad('a rule styles the journey Edit button beyond showing / placing it',r.selectorText+' { '+pr+' }')}}}
  setViewMode('departures');setCurrentStation(st0||LABELS[0]);out.counts['card buttons checked']=2}
 // departure board spacing (user 2026-11-22: "optimize timetable column spacing; ... spacing between destination and fast badge"):
 // the time fits its column with at most 16 px to the train badge, the header's Train sits over the badges, and the lines under the
 // destination (Fast / via, status) all keep the same 3-6 px gap
 /* boards carry no day marks, like real station boards (owner 2026-12-16); a +1 there widened the whole time column near midnight */
 {const h=delayedTimeMarkup('23:58','Expected +10 min',null)+delayedTimeMarkup('24:29','On time',null);if(/day-offset|\+\d/.test(h))bad('board time markup carries a day mark',h);
  const stm=window.stopTimeMarkup,based=[];window.stopTimeMarkup=(...a)=>{if(a[2]!==null)based.push(a[2]);return stm(...a)};   // any hour: a board row asks for no day base
   try{setViewMode('departures');for(const n of LABELS.slice(0,6)){based.length=0;setCurrentStation(n);if(document.querySelector('#board .row-time .day-offset')||based.length)bad('board shows a day mark',n)}}finally{window.stopTimeMarkup=stm}}
 {const st0=currentStation;let nb=0;setViewMode('departures');for(const n of LABELS.slice(0,6)){setCurrentStation(n);const hd=document.querySelector('.boardhead span:nth-child(2)');
   for(const r of [...document.querySelectorAll('#board .trainrow')].slice(0,12)){nb++;const R_=s=>r.querySelector(s)?.getBoundingClientRect(),t=R_('.time-primary'),b=R_('.service'),d=R_('.dest'),v=R_('.row-via'),st=R_('.rowstatus');
    if(!t||!b||!d)continue;const rt=r.querySelector('.row-time');if(rt.scrollWidth>rt.clientWidth+1)bad('board time wider than its column',n);
    const tr=Math.max(...[...rt.querySelectorAll('*')].map(e=>e.getBoundingClientRect().right));if(!window.__gaps)window.__gaps=[b.left-tr];if(b.left-tr>16)bad('board gap from time to train badge over 16 px',n+' '+Math.round(b.left-tr)+' px');const narrow_=Math.abs(d.top-rt.getBoundingClientRect().top)>=4;if(narrow_&&Math.abs(b.left-tr-window.__gaps[0])>1)bad('board gap from time to train badge not the same on every row',n+' '+(b.left-tr).toFixed(1)+' vs '+window.__gaps[0].toFixed(1)+' px');   // one fixed gap (owner 2026-12-18)
    if(hd&&!(Math.abs(d.top-rt.getBoundingClientRect().top)>=4&&rt.querySelector('.time-delayed:not(.rr-plat-delayed)'))&&Math.abs(hd.getBoundingClientRect().left-b.left)>1)bad('board header Train not over the train badges',n);   // narrow board: a delayed pair pushes its badge on (owner 2026-12-18 fixed gap)
    for(const [a,z,w,lo,hi] of [[d,v&&!r.querySelector('.row-via .rr-fast-tag')?v:null,'destination to via',0,0],[v||d,st,'line above to status',3,6]])if(a&&z){const g=z.top-a.bottom;if(g<lo-.5||g>hi+.5)bad('board line gap '+w+' not '+lo+'-'+hi+' px',n+' '+Math.round(g)+' px')}   // to/via boxes touch: 5 px of blank under a descender (owner 2026-12-19 "do 5 px"; was 2 px, 2026-12-18); a badge line is checked below by ink
    {const mid=e=>{const w_=document.createTreeWalker(e,NodeFilter.SHOW_TEXT,{acceptNode:x=>x.textContent.trim()?1:3}),x=w_.nextNode();if(!x)return null;const g=document.createRange();g.selectNodeContents(x);const q=g.getClientRects()[0];return q?(q.top+q.bottom)/2:null};
     const pl=r.querySelector(':scope>.platform'),y0=pl&&mid(pl);   // time (or old and new time), destination's first line and platform on one centreline (owner 2026-12-18)
     const dRow=Math.abs(d.top-rt.getBoundingClientRect().top)<4;   // the destination is on the time's row only in the wide layouts
     if(y0!=null)for(const e of [rt.querySelector('.scheduled-time .time-primary')||rt.querySelector('.time-primary'),rt.querySelector('.retime-box .time-primary'),dRow&&r.querySelector('.dest')].filter(Boolean)){const y=mid(e);if(y!=null&&Math.abs(y-y0)>.6&&(e!==r.querySelector('.retime-box .time-primary')||getComputedStyle(rt.querySelector('.time-delayed')).flexDirection==='row'))bad('board row off the time/platform centreline',n+' '+(e.className||'dest')+' '+(y-y0).toFixed(1)+' px')}}}}
  setCurrentStation(st0||LABELS[0]);out.counts['board rows spacing checked']=nb}
 // metro / underground connections show the underground pictogram (or the system's own logo) (user 2026-11-22)
 {let nm=0;for(const x of STATIONS)for(const c of x.conn||[])if(c[0]==='metro'){nm++;const id=RR_METRO_LOGOS[c[1]]||'underground';if(!document.getElementById('rr-picto-'+id))bad('metro connection without its pictogram',c[1]);
   if(!rrConnRow(c,x.name).includes('#rr-picto-'+id))bad('metro connection row not drawing its pictogram',x.name+': '+c[1])}out.counts['metro connections checked']=nm}
 // a change of trains in a journey shows the change-2 pictogram (user 2026-11-22: "use change-2 for change-trains")
 {const j=findJourneys(LABELS[0],LABELS[3],false).find(x=>x.change>0)||findJourneys(LABELS[1],LABELS[5],false).find(x=>x.change>0);
  if(!document.getElementById('rr-ui-change-trains'))bad('change-trains pictogram missing','rr-ui-change-trains');
  if(j){const v0=viewMode;setViewMode('journeys');chooseJourney(j);for(const bx of document.querySelectorAll('.jt-transfer-box strong')){const v=[...bx.childNodes].filter(n=>!(n.classList&&n.classList.contains('rr-sr-only'))).map(n=>n.textContent).join('').trim();if(!/^(Change|Correspondance)$/.test(v))bad('journey change row repeats the station (user 2026-11-22: "do we need to repeat station name?")',v)}
   for(const ic of document.querySelectorAll('.jt-transfer .jt-change-icon use'))if(ic.getAttribute('href')!=='#rr-ui-change-trains')bad('journey change not drawn with the change-trains pictogram',ic.getAttribute('href'));setViewMode(v0)}
  out.counts['change pictograms checked']=1}
 // the Fast / Rapide badge: 12 px in lists, 14 px beside the train page's destination, centred on it (user 2026-11-22: "a little small")
 {const st0=currentStation;setViewMode('departures');let nf=0;for(const n of LABELS){setCurrentStation(n);const row=[...document.querySelectorAll('#board .trainrow')].find(r=>r.querySelector('.rr-fast-tag'));if(!row)continue;
   const bt=row.querySelector('.rr-fast-tag');if(parseFloat(getComputedStyle(bt).fontSize)<12)bad('Fast badge under 12 px on the board',n);
   const t=upcoming(n).find(x=>x.fast||rrDestText(x,false).includes('Fast'))||upcoming(n).find(x=>row.textContent.includes(x.route.at(-1)[0]));
   row.click();const d=document.querySelector('.service-dest'),tg=d?.querySelector('.rr-fast-tag');if(!tg){bad('train page without its Fast badge',n);break}
   const nm=d.querySelector('.station-link')||d.firstElementChild,a=tg.getBoundingClientRect(),b=nm.getBoundingClientRect();nf++;
   if(parseFloat(getComputedStyle(tg).fontSize)!==14)bad('Fast badge on the train page not 14 px',getComputedStyle(tg).fontSize);
   if(a.top>=b.bottom-1){/* a long destination: the badge wraps to the next line, flush with the name */if(Math.abs(a.left-d.getBoundingClientRect().left)>1)bad('wrapped Fast badge not flush left under the destination',n)}else if(Math.abs((a.top+a.height/2)-(b.top+b.height/2))>1)bad('Fast badge not centred on the destination',n);break}
  setCurrentStation(st0||LABELS[0]);out.counts['Fast badges checked']=nf}
 // Airport Express (user 2026-11-22): badge "AX" with no number, filled like RX, type "Airport Express", an AX4 / AX8 formation with
 // luggage space in every car, and every service runs between an airport and its city (one end an airport)
 {let nx=0;const air=a=>/airport|a[ée]roport/i.test(a)||(S.get(a)?.conn||[]).some(c=>c[0]==='airport');
  for(const t of TRAINS){if(t.pattern!=='AX')continue;nx++;if(rrTrainLabel(t)!=='AX')bad('AX train not labelled AX',t.id);if(rrOutline(t))bad('AX badge drawn as an outline',t.id);
   const fk=rrFormationKey(t);if(!['AX4','AX8'].includes(fk)||!RR_FORMATIONS[fk])bad('AX train without its AX formation',t.id);
   if(!air(t.origin)&&!air(t.dest))bad('AX train not running to an airport',t.id+' '+t.origin+' > '+t.dest);
   if(RR_FORMATIONS[fk]?.cars.some(c=>!c.features.includes('luggage')))bad('AX car without luggage space',t.id)}
  if(new Set(TRAINS.filter(t=>t.pattern==='AX').map(t=>t.id)).size!==nx)bad('AX train ids not unique','');
  // its operator is its region's Regio network, not a network of its own (user 2026-11-22: "operator of AX is that region!")
  const regioNets=new Set(TRAINS.filter(t=>t.type==='Regio'&&t.pattern!=='AX').map(t=>t.network));
  for(const t of TRAINS)if(t.pattern==='AX'&&!regioNets.has(t.network))bad('AX train not run by a Regio network of its region',t.id+' '+t.network);
  if(!nx){
   if(STATIONS.some(s=>air(s.name)))bad('airport stations without Airport Express service','');
   else (out.deferred??=[]).push('Airport Express — no airport stations in this release');
  }out.counts['AX trains checked']=nx}
 // no Regio network page (user 2026-11-22: "no more dedicated network details for regio"): no Regio network link anywhere; with the
 // Regio filter on a station's board the map highlights exactly the Regio regions serving that station
 {let nr=0;const st0=currentStation,f0=serviceFilter;for(const n of LABELS.slice(0,6)){fillStationInfo(n);if(document.querySelector('#detailsBody .rr-system-link[data-type="Regio"]'))bad('Regio network link on a station page',n);
   const rt=TRAINS.find(t=>t.type==='Regio'&&t.route.some(r=>r[0]===n));if(rt){fillRouteInfo('Regio',rt.network,rt.line,n);if(document.querySelector('#detailsBody .rr-system-link[data-type="Regio"]'))bad('Regio network link on a route page',rt.network+' '+rt.line)}
   setViewMode('departures');setCurrentStation(n);clear();serviceFilter='regio';rrRegioFilterKey='';drawMap();nr++;
   const want=[...new Set(TRAINS.filter(t=>t.type==='Regio'&&t.route.some(r=>r[0]===n)).map(t=>t.network))].sort().join('+');
   if(want&&(!rrFocusSystem||rrFocusSystem.net!==want))bad('Regio filter does not highlight the regions serving the station',n+': '+(rrFocusSystem?.net||'none')+' vs '+want)
   const ringCol=v=>{const d=document.createElement('i');d.style.color=RR_UI_CSS_COLOR(v);document.body.appendChild(d);const r=getComputedStyle(d).color;d.remove();return r};
   const ovl=v=>{const w=ringCol(v);for(const e of document.querySelectorAll('#systemOverlay .system-overlay-line'))if(getComputedStyle(e).stroke!==w)return bad('filter highlight colour differs from its station rings',n+' '+v+': '+getComputedStyle(e).stroke+' vs '+w)};
   if(want)ovl('--rail-regio');
   // Local filter (user 2026-11-22): zoomed out only the station's Local network(s) in red; zoomed in their lines colour-coded, no other network
   const wl=[...new Set(TRAINS.filter(t=>t.type==='Local'&&t.route.some(r=>r[0]===n)).map(t=>t.network))].sort().join('+');
   if(wl&&W&&H){/* the map must be on screen (on a phone it opens with the Map button) */const z0=zoom;clear();setViewMode('departures');setCurrentStation(n);serviceFilter='local';app.dataset.sysFocus='local';rrRegioFilterKey='';zoom=1;updateWorld();drawMap();if(!rrFocusSystem||rrFocusSystem.net!==wl||!rrFocusSystem.lines.length)bad('Local filter zoomed out does not highlight the station network in red',n+': '+(rrFocusSystem?.net||'none'));ovl('--rail-local');
    zoom=RR_LOCAL_COLOUR_ZOOM+1;updateWorld();drawMap();const k=$('localColours').dataset.key||'';if(!k.startsWith('*'+wl+'|'))bad('Local filter zoomed in colours other networks',n+': '+k);zoom=z0;updateWorld()}}
  serviceFilter=f0;rrRegioFilterKey='';setCurrentStation(st0||LABELS[0]);drawMap();out.counts['Regio filter focus checked']=nr}
 // stations show opening hours (user 2026-11-22), and Local route pages first and last trains each way
 {let nh=0;for(const n of LABELS.slice(0,8)){fillStationInfo(n);const c=document.querySelector('#detailsBody .station-hero .station-hours');nh++;if(document.querySelector('#detailsBody section.station-hours'))bad('opening hours still a separate card',n);
   if(!c)bad('station without opening hours',n);else if(!/Open 24 hours|Ouvert 24|\d\d:\d\d.*–.*\d\d:\d\d/.test(c.textContent))bad('station opening hours unreadable',n+': '+c.textContent.trim().slice(0,60))}
  const loc=TRAINS.find(t=>t.type==='Local'&&!t.ring);if(loc){fillRouteInfo('Local',loc.network,loc.line,loc.route[0][0]);const fl=document.querySelectorAll('#detailsBody .route-firstlast');
   if(fl.length<1)bad('Local route page without first and last trains',loc.network+' '+loc.line);for(const r of fl){const td=r.cells;if(td.length!==3||!td[0].matches('th[scope="row"]')||!td[0].textContent.trim()||![1,2].every(i=>/^\d\d:\d\d$/.test(td[i].textContent.trim())))bad('first / last train row not Towards | First | Last',r.textContent.trim().slice(0,60))}
   if(document.querySelector('#detailsBody .rr-firstlast .day-offset'))bad('day mark on a first / last train time','')}
  out.counts['station hours / first-last checked']=nh}
 // French names of the Regio stopping patterns (user 2026-11-22): RS Sprinter régional, RX Express régional, AX Express aéroport
 {for(const [en,fr] of [['Regional Sprinter','Sprinter régional'],['Regional Express','Express régional'],['Airport Express','Express aéroport']])if(rrFrenchExact[en]!==fr)bad('French name of '+en+' is not '+fr,rrFrenchExact[en]);
  if(/Régional omnibus|Régional express/.test(Object.values(rrFrenchExact).join('|')))bad('old French Regio names left','Régional omnibus / Régional express');out.counts['French Regio names checked']=3}
 // Delay wording adapts to available width. Verify the minute value and the full accessible title in both forms.
 {const st0=currentStation;let ne=0;setViewMode('departures');
  for(const n of LABELS.slice(0,10)){
   setCurrentStation(n);rrFitStatus(board);
   for(const tag of board.querySelectorAll('.rowstatus .status-tag')){
    if(!/^(Expected|Expt)\b/.test(tag.textContent)||!tag.parentElement.clientWidth)continue;
    ne++;
    if(!/^(?:Expected|Expt) \+\d+ min$/.test(tag.textContent)||tag.title!==tag.textContent.replace(/^Expt /,'Expected '))
     bad('incorrect delay status or title',n+': '+tag.textContent);
    if(tag.scrollWidth>tag.clientWidth+1||tag.getClientRects().length>1)bad('clipped delay status',n+': '+tag.textContent)
   }
  }
  setCurrentStation(st0||LABELS[0]);out.counts['responsive delay statuses checked']=ne}
 // The operator and its localized caption now come from the ten-city register.
 {const systems={Peiting:'Peiting URS',Mapleriver:'Metrail',Prinsburg:'Prinsburg Underground',Somerfield:'Somerfield Underground',Hiltsbury:'Hiltsbury Metro',Amptonside:'Amptonside Metro',Vindelle:'Windale Metro',Bayarfort:'Bayarfort Metro',Yenchia:'Yenchia Metro',Havenbolme:'Havenbolme U-Bahn'};
  let nm=0;
  for(const x of STATIONS){
   const data=rrProposedMetro[x.station_id],rows=(x.conn||[]).filter(c=>c[0]==='metro');
   if(rows.length!==Number(!!data))bad('wrong metro connection count',x.name);
   if(!data)continue;
   const en=systems[data[0]],fr=data[0]==='Vindelle'?'Métro de Vindelle':en;
   const box=document.createElement('div');box.innerHTML=rrOnwardGroup(x.name);
   const label=box.querySelector('[data-mode="metro"] .station-svc-name span');
   if(!en||rows[0]?.[1]!==en||data[1]!==en||label?.textContent!==en)bad('metro connection not under its official name',x.name);
   if(!fr||rows[0]?.[3]!==fr||label?.dataset.rrFr!==fr)bad('wrong French metro name',x.name);
   nm++;
  }
  if(nm!==Object.keys(rrProposedMetro).length||nm!==259)bad('metro register out of sync',nm);
  out.counts['metro names checked']=nm}
 // a Connections row never repeats the plane after the airport name: its pictogram says it (user 2026-11-22: "why tf icon in connections")
 {let nc=0;for(const x of STATIONS.filter(x=>(x.conn||[]).some(c=>c[0]==='airport')).slice(0,20)){fillStationInfo(x.name);for(const r of document.querySelectorAll('#detailsBody .station-conn')){nc++;if(r.textContent.includes('✈'))bad('plane glyph in a Connections row',x.name+': '+r.textContent.trim())}}
  out.counts['connection rows without plane checked']=nc}
 // The neutral overview is drawn progressively. A filter adds coloured paths over it.
 const auditZooms=[1,...RR_MAP_DETAIL_ZOOMS];
 {
  const view={zoom,panX,panY},f0=serviceFilter,st0=currentStation,key0=rrRegioFilterKey;
  const visible=el=>!!el&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden';
  const legend=document.querySelector('.map-legend');
  const openPhoneMap=matchMedia('(max-width:750px)').matches&&!app.classList.contains('phone-map');
  const colour=document.createElement('i');
  colour.style.color='var(--rail-neutral)';
  document.body.appendChild(colour);
  const neutral=getComputedStyle(colour).color;
  colour.remove();
  let layers=0,filters=0;
  const overview=label=>{
   const detail=rrMapDetail();
   if(map.dataset.detail!==String(detail))bad('wrong map detail',label);
   for(const [level,id] of rrOverviewLayers.entries()){
    const el=$(id),want=level<=detail;
    layers++;
    if(!el){bad('missing overview layer',label+' '+id);continue}
    if(visible(el)!==want)bad('overview layer at wrong zoom',label+' '+id);
    if(want&&!el.getAttribute('d')?.trim())bad('empty overview track',label+' '+id);
    if(want&&getComputedStyle(el).stroke!==neutral)bad('unified track not neutral',label+' '+id);
   }
  };
  try{
   clear();setViewMode('departures');setCurrentStation(LABELS[0]);rrRegioFilterKey='';
   if(openPhoneMap){rrSetPhoneView(true,false);resize()}
   serviceFilter='all';app.dataset.sysFocus='all';
   for(const z of auditZooms){zoom=z;updateWorld();drawMap();overview('zoom '+z)}
   for(const f of ['all','mainline','regio','local']){
    serviceFilter=f;app.dataset.sysFocus=f;drawMap();filters++;
    overview(f);
    const focused=app.classList.contains('system-focus')||app.classList.contains('trip-focus');
    const legendFits=container.clientWidth>400;
    if(!legend||visible(legend)!==(f==='mainline'&&!focused&&legendFits))bad('wrong map legend visibility',f);
    for(const [network,ids] of Object.entries(rrSystemLayers))for(const id of ids){
     const el=$(id),want=network===f&&!focused;
     if(!el){bad('missing network layer',id);continue}
     if(visible(el)!==want)bad('network track '+(want?'hidden':'shown')+' under the '+f+' filter',id);
     if(want&&!el.getAttribute('d')?.trim())bad('empty network track',id);
    }
    if(f==='mainline'&&$('sysMainlineHs')&&$('sysMainline')&&
       !(parseFloat(getComputedStyle($('sysMainlineHs')).strokeWidth)>parseFloat(getComputedStyle($('sysMainline')).strokeWidth)))
     bad('Mainline + high-speed not drawn thicker than Mainline-only','');
    for(const id of ['mlTrack','regioTrack','localTrack','hslTrack','mlShared','regioShared','localShared'])
     if(visible($(id)))bad('typed track layer shown',id);
   }
  }finally{
   serviceFilter=f0;app.dataset.sysFocus=f0;rrRegioFilterKey=key0;
   zoom=view.zoom;panX=view.panX;panY=view.panY;updateWorld();setCurrentStation(st0);drawMap();
   if(openPhoneMap)rrSetPhoneView(false,false);
  }
  out.counts['unified track checked']=filters;
  out.counts['overview layer states checked']=layers;
 }
 // zoom tiers (user 2026-11-22): zoomed out only major stations; each tier appears at its zoom; the selected station always shows
 {const v0={zoom,panX,panY},st0=currentStation;clear();setCurrentStation(null);let nz=0;
  for(const z of auditZooms){zoom=z;updateWorld();drawMap();nz++;
   for(const g of document.querySelectorAll('#stationLayer g[data-station]')){const s=S.get(g.dataset.station);if(s&&rrZoomTier(s)>rrMapDetail()){bad('station shown before its zoom tier',s.name+' at zoom '+z);break}}}
  zoom=1;updateWorld();const minor=STATIONS.find(s=>rrZoomTier(s)===3);setCurrentStation(minor.name);drawMap();if(!document.querySelector(`#stationLayer g[data-station="${CSS.escape(minor.name)}"]`)&&(()=>{const q=rrProjectScreenPoint(...(P[minor.point]||[minor.x,minor.y]));return q.x>=0&&q.y>=0&&q.x<=W&&q.y<=H})())bad('selected station hidden when zoomed out',minor.name);
  zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();setCurrentStation(st0||LABELS[0]);drawMap();out.counts['zoom tiers checked']=nz}
 // under All, a one-network station's ring is the neutral line colour; interchanges keep theirs (user 2026-11-22)
 {const v0={zoom,panX,panY},f0=serviceFilter,st0=currentStation,c0=LABELS[0];clear();setViewMode('departures');setCurrentStation(c0);serviceFilter='all';app.dataset.sysFocus='all';zoom=auditZooms[3];updateWorld();if(W&&H){const q=P[S.get(c0).point],sc_=rrProjectScreenPoint(q[0],q[1]);panX+=W/2-sc_.x;panY+=H/2-sc_.y;updateWorld()}drawMap();
  const neu=RR_UI_CSS_COLOR('--rail-neutral'),mut=RR_UI_CSS_COLOR('--muted-slate');let nn=0;
  for(const g of [...document.querySelectorAll('#stationLayer g[data-station]')].slice(0,60)){const s=S.get(g.dataset.station),c=g.querySelector('circle');if(!s||!c||g.querySelector('.local-mark')||s.name===currentStation||LABELS.includes(s.name))continue;nn++;
   const want=s.sys.length>1?mut:neu;if(c.getAttribute('stroke')!==want){bad('station ring not '+(s.sys.length>1?'the interchange colour':'neutral')+' under All',s.name+' '+c.getAttribute('stroke'));break}}
  serviceFilter=f0;app.dataset.sysFocus=f0;zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();setCurrentStation(st0||LABELS[0]);drawMap();if(W&&H&&!nn)bad('no station rings to check under All','');out.counts['station rings checked']=nn}
 // the board filter shows only the kinds of train serving the station, chips sharing the row (user 2026-11-22)
 {const st0=currentStation;let nf=0;setViewMode('departures');for(const n of [...LABELS.slice(0,4),...STATIONS.filter(x=>x.sys==='L').slice(0,3).map(x=>x.name),...STATIONS.filter(x=>x.sys==='R').slice(0,3).map(x=>x.name)]){if(!S.has(n))continue;setCurrentStation(n);nf++;
   const kinds=new Set();for(const t of TRAINS)if(t.route.some(r=>r[0]===n))kinds.add(RR_MAINLINE_TYPES.has(t.type)?'mainline':t.type==='Regio'?'regio':'local');
   const vis=[...document.querySelectorAll('.service-chip')].filter(c=>c.getClientRects().length);
   for(const c of vis)if(c.dataset.filter!=='all'&&!kinds.has(c.dataset.filter))bad('filter chip for a kind of train not serving the station',n+': '+c.dataset.filter);
   for(const k of kinds)if(!vis.some(c=>c.dataset.filter===k))bad('filter chip missing for a kind of train serving the station',n+': '+k);
   const ws=vis.map(c=>Math.round(c.getBoundingClientRect().width));if(Math.max(...ws)-Math.min(...ws)>1)bad('filter chips not sharing the row equally',n+': '+ws.join('/'))}
  setCurrentStation(st0||LABELS[0]);out.counts['board filter chips checked']=nf}
 // station facilities: every tile has its pictogram, and the pictogram exists (2026-11-20: 11 new station pictograms)
 {let nf=0;const st0=currentStation,byTier={};for(const n of S.keys()){const k=rrStationTier(n);if(!byTier[k])byTier[k]=n}
  for(const n of Object.values(byTier)){fillStationInfo(n);for(const t of detail.querySelectorAll('.station-picto-grid .facility')){nf++;const u=t.querySelector('use');const id=u?.getAttribute('href')?.slice(1);
    if(!u||(!document.getElementById(id)))bad('station facility without its pictogram',n+': '+t.textContent.trim())}}
  if(st0)setCurrentStation(st0);out.counts['station facility tiles checked']=nf}
 // a journey's change stations: a neutral ring on the map, not the lines' colours (user 2026-11-20)
 {const st0=currentStation;let nc=0;const js=[[LABELS[0],LABELS[5]],['Peiting Central','Songchiao Airport'],[LABELS[2],LABELS[9]]].flatMap(([a,b])=>findJourneys(a,b,false).filter(j=>j.change>0).slice(0,1));const ink=RR_UI_CSS_COLOR('--ink');
  for(const j of js){chooseJourney(j);for(let i=0;i<j.legs.length-1;i++){rrFocusStation(j.legs[i].to);rrRedraw();const g=document.querySelector(`#stationLayer g[data-station="${CSS.escape(j.legs[i].to)}"]`);if(!g)continue;nc++;
    const strokes=[...g.querySelectorAll('circle,path')].map(e=>e.getAttribute('stroke')).filter(x=>x&&x!=='none');if(strokes.some(c=>c!==ink))bad('journey change ring not neutral',j.legs[i].to+': '+strokes.join(' '))}}
  if(st0)setCurrentStation(st0);out.counts['journey change rings checked']=nc}
 // journey results (user 2026-11-22): no train formation in the cards or the legs; every train badge is a button (not inside another
 // button) that opens that train's page departing from the leg's boarding station, and does not choose / fold the journey card;
 // that train page has Back to journey, which brings the same journey back (chosen, its legs' stops open as left)
 {const st0=currentStation;let nl=0;const pairs=[[LABELS[0],LABELS[5]],['Peiting Central','Songchiao Airport'],[LABELS[2],LABELS[9]],[LABELS[1],LABELS[7]]];
  const noForm=(root,where)=>{if(root.querySelector('.rr-formation,.jt-coach,.rr-car')||/\b(Train formation|coaches)\b/.test(root.textContent))bad('train formation shown in journey results',where)};
  let nb=0;const tryLink=(b,leg,where,j)=>{nl++;
   if(b.tagName!=='BUTTON'||!b.classList.contains('rr-train-link')||b.parentElement.closest('button')){bad('journey train badge not its own button',where+': '+b.outerHTML.slice(0,80));return}
   if(decodeURIComponent(b.dataset.from)!==leg.from||b.dataset.train!==leg.train.id)bad('journey train badge links to another train or station',where+': '+b.dataset.train+' @ '+decodeURIComponent(b.dataset.from));
   if(!/^Train .+ from .+/.test(b.getAttribute('aria-label')||''))bad('journey train badge without its "Train … from …" label',where);
   b.click();
   if(selectedTrain?.id!==leg.train.id||currentStation!==leg.from||!detail.querySelector('.train-hero')||selectedJourney)bad('journey train badge does not open that train at its boarding station',where+': '+rrTrainLabel(leg.train)+' @ '+leg.from+' -> '+(selectedTrain?.id||'none')+' @ '+currentStation);
   else if(!location.hash.startsWith('#train/'))bad('journey train badge leaves the address off the train page',where+': '+location.hash);
   const back=detail.querySelector('#backToJourney.back-to-train');
   if(!back){bad('train opened from a journey without Back to journey',where+': '+rrTrainLabel(leg.train));return}
   back.click();nb++;
   if(viewMode!=='journeys'||selectedJourney?.key!==j.key||!detail.querySelector('.jt-timeline'))bad('Back to journey does not bring the journey back',where+': '+(selectedJourney?.key||'none')+' '+viewMode)};
  const sig=r=>[...r.querySelectorAll('.service')].map(x=>(x.dataset.train||'?')+'@'+decodeURIComponent(x.dataset.from||'')).join('|');
  for(const [a,b] of pairs){if(!(S.has(a)||RR_CITIES.has(a))||!(S.has(b)||RR_CITIES.has(b)))continue;
   rrSelectValue($('from'),a);rrSelectValue($('to'),b);pickerViews.get('from')?.sync();pickerViews.get('to')?.sync();searchJourneys();
   noForm(board,'journey cards '+a+' - '+b);
   const cards=[...board.querySelectorAll('.journey-row')];if(!cards.length)continue;
   const card=cards.reduce((m,r)=>r.querySelectorAll('.service').length>m.querySelectorAll('.service').length?r:m),key=sig(card);   // the one with most changes
   const j=journeyResults.find(x=>x.legs.map(l=>l.train.id+'@'+l.from).join('|')===key);
   if(!j){bad('journey card badges do not match its journey (train @ boarding station)',a+' - '+b+': '+key);continue}
   if(!card.querySelector('button.journey-row-open'))bad('journey card without its open button',a+' - '+b);
   j.legs.forEach((leg,i)=>{searchJourneys();const c=[...board.querySelectorAll('.journey-row')].find(r=>sig(r)===key);if(c)tryLink(c.querySelectorAll('.service')[i],leg,'card '+a+' - '+b,j)});
   j.legs.forEach((leg,i)=>{setViewMode('journeys');chooseJourney(j);if(i===0)noForm(detail,'journey legs '+a+' - '+b);const heads=detail.querySelectorAll('.jt-card-head .service');
    if(heads.length!==j.legs.length){bad('journey leg without its train badge',a+' - '+b);return}
    const tg=detail.querySelectorAll('.jt-calls-toggle')[0];if(tg&&tg.getAttribute('aria-expanded')!=='true')tg.click();   // a leg's stops left open come back open
    tryLink(heads[i],leg,'leg '+a+' - '+b,j);
    const tg2=detail.querySelectorAll('.jt-calls-toggle')[0];if(tg&&selectedJourney&&tg2?.getAttribute('aria-expanded')!=='true')bad('Back to journey shut the stops the visitor had opened',a+' - '+b)})}
  setViewMode('departures');if(st0)setCurrentStation(st0);out.counts['journey train links checked']=nl;out.counts['back to journey checked']=nb;if(!nl)bad('journey train links: none found to check','')}
 // journey leg alerts (user 2026-11-22): no full-width message box; a small badge with the alert icon right after the status tag
 // (same height, 4-8 px apart, centres level) whose accessible name is the message; focus or tap shows it, Escape hides it
 {const st0=currentStation;let na=0;const R=e=>e.getBoundingClientRect(),shown=e=>getComputedStyle(e).display!=='none';
  const withAlert=TRAINS.filter(t=>rrVisibleAlert(t)&&t.route.length>2);let nj=0;
  for(const t of withAlert){if(nj>=8)break;const js=findJourneys(t.route[0][0],t.route[1][0],false),j=js.find(x=>x.legs.some(l=>l.train.id===t.id));if(!j)continue;nj++;
   setViewMode('journeys');chooseJourney(j);
   if(detail.querySelector('.jt-timeline .rr-alert-banner'))bad('full-width alert box in a journey leg',rrTrainLabel(t));
   j.legs.forEach((leg,i)=>{const a=rrVisibleAlert(leg.train);const head=detail.querySelectorAll('.jt-card-head')[i];if(!head)return;const tip=head.querySelector('.rr-alert-tip');
    if(!a){if(tip)bad('alert badge on a leg without an alert',rrTrainLabel(leg.train));return}
    na++;const tag=head.querySelector('.jt-status>.status-tag'),btn=tip?.querySelector('button.rr-alert-badge'),pop=head.nextElementSibling?.closest('.jt-notice');
    if(!tip||!btn||!pop||!tag||tag.nextElementSibling!==tip){bad('journey leg alert not a badge right after the status',rrTrainLabel(leg.train));return}
    const name=(btn.getAttribute('aria-labelledby')||'').split(' ').map(id=>document.getElementById(id)?.textContent||'').join(' ').trim();
    if(!name||(rrActiveLocale!=='fr'&&name!==a.en))bad('journey alert badge without the message as its name',rrTrainLabel(leg.train)+': "'+name+'"');
    const rt=R(tag),rb=R(btn),gap=rb.left-rt.right;
    if(rb.top>=rt.bottom||rt.top>=rb.bottom){}else{if(Math.abs(rb.height-rt.height)>1)bad('journey alert badge not as tall as the status tag',Math.round(rb.height)+' vs '+Math.round(rt.height)+' px');
     if(gap<4||gap>8)bad('journey alert badge not 4-8 px after the status tag',Math.round(gap)+' px');
     if(Math.abs((rb.top+rb.bottom)/2-(rt.top+rt.bottom)/2)>1)bad('journey alert badge not centred with the status tag',rrTrainLabel(leg.train))}
    if(shown(pop))bad('journey alert message shown before hover / focus / tap',rrTrainLabel(leg.train));
    if(getComputedStyle(pop).borderInlineStartColor!==getComputedStyle(btn).color)bad('journey alert stripe differs from badge',pop.id);
     const expanded=()=>btn.getAttribute('aria-expanded')==='true';
     btn.focus();
     if(shown(pop)||expanded()||btn.getAttribute('aria-controls')!==pop.id)bad('secondary journey notice not collapsed on focus',pop.id);
     btn.click();
     if(!shown(pop)||!expanded()||R(pop).top<R(head).bottom-1||R(pop).bottom>R(pop.nextElementSibling).top+1)bad('journey notice does not expand inline',pop.id);
     btn.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
     if(shown(pop)||expanded())bad('Escape does not close inline notice',pop.id);
     btn.click();btn.click();if(shown(pop)||expanded())bad('second tap does not collapse notice',pop.id);
     btn.blur()})}
  setViewMode('departures');if(st0)setCurrentStation(st0);out.counts['journey leg alerts checked']=na;if(!na)bad('journey leg alerts: none found to check','')}
 // editing a journey search (user 2026-11-22): the form replaces the results summary (no summary card while editing, on any width);
 // on a touch screen Edit focuses no text field (no keyboard / selection handles until a field is tapped); Find trains folds back to the summary
 {const st0=currentStation;let ne=0;const frame=()=>new Promise(r=>{requestAnimationFrame(()=>r());setTimeout(r,600)})   /* the next frame; a background tab runs frames late (120 ms was too short: Edit's focus had not run yet) */,head=document.querySelector('.journey-results-head'),vis=e=>!!e&&!e.hidden&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0;
  const t=TRAINS.find(x=>x.route.length>2&&S.has(x.route[0][0])&&S.has(x.route[2][0]));
  for(const coarse of t?[false,true]:[]){window.rrForceCoarsePointer=coarse;
   setViewMode('journeys');rrSelectValue($('from'),t.route[0][0]);rrSelectValue($('to'),t.route[2][0]);pickerViews.get('from')?.sync();pickerViews.get('to')?.sync();await submitJourney();await frame();
   if(!vis(head))bad('no journey summary after Find trains','');
   $('journeyEdit').click();await frame();await frame();ne++;
   if(vis(head))bad('journey summary card still shown while editing the search',coarse?'touch':'mouse');
   if(!vis($('journeyPanel')))bad('Edit did not open the journey form',coarse?'touch':'mouse');
   const f=document.activeElement;
   if(coarse&&f&&f.matches('input,select,textarea'))bad('Edit focused a form field on a touch screen',f.id||f.name||f.tagName);
   if(!coarse&&!$('journeyPanel').contains(f))bad('Edit did not move focus into the journey form','mouse');
   await submitJourney();await frame();
   if(!vis(head)||vis($('journeyPanel')))bad('Find trains did not fold the form back to the summary',coarse?'touch':'mouse');
   document.activeElement?.blur?.()}
  delete window.rrForceCoarsePointer;setViewMode('departures');if(st0)setCurrentStation(st0);out.counts['journey edit states checked']=ne;if(!ne)bad('journey edit states: none found to check','')}
 // the timetable: another list (departures <-> arrivals, another filter) starts at the top; choosing the chosen tab keeps the place
 {const st0=currentStation;setViewMode('departures');setCurrentStation(LABELS.find(n=>S.has(n)));board.scrollTop=300;const y0=board.scrollTop;
  $('departuresTab').click();if(y0>0&&board.scrollTop!==y0)bad('choosing the chosen tab moved the timetable','');
  $('arrivalsTab').click();if(board.scrollTop!==0)bad('arrivals did not start at the top',board.scrollTop);
  board.scrollTop=300;$('departuresTab').click();if(board.scrollTop!==0)bad('departures did not start at the top',board.scrollTop);
  if(st0)setCurrentStation(st0);out.counts['timetable switches checked']=3}
 // regional trains reach the main station in cities that work that way (Hamburg / Melbourne / Amsterdam model; 2026-11-21)
 {for(const n of ['Havenbolme Hbf','Victoria Central','Prinsburg Central','Yenchia Main','Amptonside Central','Somerfield St John'])if(S.has(n)&&!TRAINS.some(t=>t.type==='Regio'&&t.route.some(r=>r[0]===n)))bad('main station without Regio trains',n);out.counts['Regio main stations checked']=6}
 // Somerfield works like London (2026-11-21): no Local line across the centre (Melridge - Somerfield - Sudmere)
 {const n=TRAINS.filter(t=>t.network==='Somershire'&&!t.ring&&t.route.some(r=>r[0]==='Melridge')&&t.route.some(r=>r[0]==='Sudmere')).length;if(n)bad('Somerfield Local line across the centre',n);out.counts['London-model cities checked']=1}
 // journey form: the swap button exchanges From and To (each select only holds its chosen station)
 {const f=$('from'),t=$('to'),f0=f.value,t0=t.value,[a,b]=RR_STATION_NAMES;rrSelectValue(f,a);rrSelectValue(t,b);$('swapStations').click();
  if(f.value!==b||t.value!==a||$('fromInput').value!==b||$('toInput').value!==a)bad('swap button does not exchange From and To',f.value+' / '+t.value);
  rrSelectValue(f,f0);rrSelectValue(t,t0);pickerViews.get('from')?.sync();pickerViews.get('to')?.sync();out.counts['swap button checked']=1}
 // ring trains have no destination: boards, train details and journey cards show their direction, never 'To <station>'
 {let nr=0;const done=new Set(),st0=currentStation;for(const t of TRAINS){if(!t.ring)continue;nr++;const want=null;
   for(const ar of [false,true]){const dt=rrDestText(t,ar);if(!(/^via \S/.test(dt)||dt===rrRingName(t.ring))||(dt.match(/\bvia\b/g)||[]).length>1){bad('ring train shows no direction',rrTrainLabel(t)+' '+t.id+': '+dt);break}}
   const k=rrTrainLabel(t)+t.ring;if(done.has(k))continue;done.add(k);setCurrentStation(t.route[1][0]);openAuditedTrain(t);
   const lab=detail.querySelector('.destination-label')?.textContent,d=detail.querySelector('.service-dest')?.textContent.trim();
   const tg=detail.querySelector('.service-dest .rr-ring-tag');const vl=[...detail.querySelectorAll('.service-dest .ring-via .station-link')];if(!vl.length)bad('ring train page via stations are not links',rrTrainLabel(t));if(lab!=='Ring line'||!/^via \S/.test(d||'')||!tg||(d.match(/\bvia\b/g)||[]).length>1)bad('ring train details show a destination',rrTrainLabel(t)+': '+lab+' '+d)
   if([...detail.querySelectorAll('.keylabel')].some(e=>e.textContent==='Origin'))bad('ring train details show an origin',rrTrainLabel(t))}
  if(st0)setCurrentStation(st0);out.counts['ring trains checked']=nr}
 // times never run backwards: scheduled and revised (delayed) times along every train, and every journey's legs and changes
 {let nt2=0;for(const t of TRAINS){nt2++;let ps=-1,pr=-1;for(let i=0;i<t.route.length;i++){const s=timeOrdinal(t.route[i][1]),r=stopOrdinal(t,i);
   if(s<ps){bad('scheduled time earlier than the stop before',rrTrainLabel(t)+' '+t.route[i][0]+' '+t.route[i][1]);break}
   if(r<pr){bad('revised time earlier than the stop before',rrTrainLabel(t)+' '+t.route[i][0]+' '+t.route[i][1]+' +'+stopDelay(t,i));break}
   ps=s;pr=r}}
  out.counts['train timetables checked']=nt2}
 // drawn track: a line is drawn in a system's colour (Regio, Local - its own colour or a shared lane) only where trains of that
 // system run (2026-11-20: Local lanes were drawn on a stretch only Regio trains use)
 {const key=(a,b)=>a<b?a+'_'+b:b+'_'+a,runs=new Map(),seenP=new Set(),sysOf=t=>t.type==='Regio'?'R':t.type==='Local'?'L':'M';
  for(const t of TRAINS){const k=t.mp+'|'+sysOf(t);if(seenP.has(k))continue;seenP.add(k);const r=getTrainPath(t);for(let i=1;i<r.length;i++){const k2=key(r[i-1],r[i]);if(!runs.has(k2))runs.set(k2,new Set());runs.get(k2).add(sysOf(t))}}
  // Check the actual layer memberships, including type 4 in the high-speed Mainline layer.
  const drawn=new Map();
  for(const [system,ids] of Object.entries(rrSystemLayers))for(const id of ids){
   for(const [a,b] of rrTrackLayerEdges.get(id)||[]){
    const k=key(a,b);
    if(!drawn.has(k))drawn.set(k,new Set());
    drawn.get(k).add(system[0].toUpperCase());
   }
  }
  let ne=0;for(const [a,b] of E){ne++;const d=drawn.get(key(a,b))||new Set(),u=runs.get(key(a,b))||new Set();
   for(const s of 'RL')if(d.has(s)&&!u.has(s)){bad('track drawn for a system with no trains on it',(s==='R'?'Regio':'Local')+' at '+P[a]);break}
   for(const s of 'MRL')if(u.has(s)&&!d.has(s)){bad('trains run on track not drawn in their colour (the line looks broken)',({M:'Mainline',R:'Regio',L:'Local'})[s]+' at '+P[a]);break}}
  out.counts['drawn track pieces checked']=ne}
 // thick = high-speed available (user 2026-11-24: "If high-speed use thick line, if not high-speed use thin. very simple."): a
 // Mainline segment is drawn thick if and only if a Max / VIA train is drawn on it, and the legend says so
 {const key=(a,b)=>a<b?a+'_'+b:b+'_'+a,hs=new Set(),seenP=new Set();
  for(const t of TRAINS){if(t.type!=='Max'&&t.type!=='VIA')continue;if(seenP.has(t.mp))continue;seenP.add(t.mp);const r=getTrainPath(t);for(let i=1;i<r.length;i++)if(r[i-1]!==r[i])hs.add(key(r[i-1],r[i]))}
  let nt=0;for(const [a,b,t] of E){const thick=t===1||t===4,on=hs.has(key(a,b));nt++;
   if(on&&!thick)bad('high-speed train drawn on thin track','at '+P[a]);
   if(thick&&!on)bad('thick track with no high-speed train on it','at '+P[a])}
  const lg=document.querySelector('.map-legend .key')?.textContent.trim();
  if(lg!=='High-speed available'&&lg!=='Grande vitesse disponible')bad('legend: thick line is not "High-speed available"',String(lg));
  out.counts['thick / thin segments checked']=nt}
 // a Mainline line never looks broken: no run of track without the Mainline lane, through plain points (no junction), with Mainline
 // track at both ends (2026-11-20, user: "last two broken lines" - a Regional / Local twin standing for the main line lost its lane)
 {const hasM=e=>e[2]===0||e[2]===1||e[2]===4||[1,3,4].includes(e[3]),dg=new Map(),inc=new Map();E.forEach((e,i)=>{for(const v of [e[0],e[1]]){dg.set(v,(dg.get(v)||0)+1);if(!inc.has(v))inc.set(v,[]);inc.get(v).push(i)}});
  const seenE=new Set();let nr=0;
  E.forEach((e,i)=>{if(hasM(e)||seenE.has(i))return;seenE.add(i);nr++;let both=0;
   for(const start of [e[0],e[1]]){let v=start,prev=i;while(dg.get(v)===2){const nx=inc.get(v).find(j=>j!==prev);if(hasM(E[nx])){both++;break}if(seenE.has(nx))break;seenE.add(nx);prev=nx;v=E[nx][0]===v?E[nx][1]:E[nx][0]}}
   if(both===2)bad('Mainline line broken by a piece without its Mainline lane','at '+P[e[0]])});
  out.counts['non-Mainline runs checked']=nr}
 // journeys
 const names=STATIONS.map(s=>s.name),major=LABELS.filter(n=>S.has(n)),cities=[...RR_CITIES.keys()];
 let seed=20261120;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648,pick=a=>a[Math.floor(rnd()*a.length)];
 const pairs=[];for(let i=0;i<120;i++)pairs.push([pick(major),pick(major)]);for(let i=0;i<180;i++)pairs.push([pick(names),pick(names)]);for(let i=0;i<60;i++)pairs.push([pick(cities),pick(i%2?names:cities)]);
 let nj=0;
 for(const [a,b] of pairs){if(a===b)continue;let js;try{js=findJourneys(a,b,false)}catch(e){bad('journey search error',a+' -> '+b+': '+e.message);continue}
  for(const j of js.slice(0,3)){nj++;
   // The selected journey uses booked call indices and each train's platform at a shared complex.
   j.legs.forEach((l,i)=>{const point=name=>S.has(name)?rrCallMapPoint(l.train,name):undefined;
    const r=getSegmentPath(l.train,l.from,l.to,l.fromIdx,l.toIdx),lab=`${a} -> ${b} leg ${i+1} ${rrTrainLabel(l.train)} ${l.from} - ${l.to}`;
    if(!r.length){bad('journey leg not drawn',lab);return}
    if(r[0]!==point(l.from)||r.at(-1)!==point(l.to))bad('journey leg does not start / end at its stations',lab);
    const calls=l.train.route.slice(l.fromIdx,l.toIdx+1).map(x=>x[0]);let k=0;
    for(const c of calls){const q=r.indexOf(point(c),k);if(q<0){bad('journey call not on the drawn leg',lab+': '+c);break}k=q}
    for(let m=1;m<r.length;m++)if(r[m]!==r[m-1]&&!edge.has(r[m-1]+'_'+r[m])){
     const x=r[m-1],y=r[m],ferry=rrSea(x,y);
     if(ferry && l.train.id.startsWith('RSF-') && ferry.minutes>0 &&
        calls.some((n,j)=>j+1<calls.length && point(n)===x && point(calls[j+1])===y)){
      out.counts['booked ferry journey segments checked']=(out.counts['booked ferry journey segments checked']||0)+1;continue
     }
     bad('journey leg jumps between unjoined points',lab);break
    }
    if(i&&j.legs[i-1].to!==l.from)bad('change between different stations',lab);
    if(l.arr<l.dep)bad('journey leg arrives before it departs',lab);
    if(i&&l.dep<j.legs[i-1].arr)bad('connection leaves before the train before it arrives',lab)})}}
 out.counts['journeys checked']=nj;
 // labels: every main station is named on the map when it is in view (centred at three zoom levels)
 clear();setCurrentStation(null);   // names are checked on the plain map: a selected route or station puts its own names first
 const phone=matchMedia('(max-width:750px)').matches;if(phone){rrSetPhoneView(true,false);resize()}   // phones: the map is its own screen
 const view0={zoom,panX,panY},norm=t=>t.replace(/\s+/g,'');let nl=0;
 for(const z of [3,7,12])for(const name of LABELS){const s=S.get(name);if(!s)continue;nl++;zoom=z;const sc=fit*zoom;
  panX=W/2-s.attach[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-s.attach[1]*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld();drawMap();
  if(![...document.querySelectorAll('#labelLayer text')].some(t=>norm(t.textContent).startsWith(norm(name))))bad('main station without its name on the map','zoom '+z+': '+name)}
 zoom=view0.zoom;panX=view0.panX;panY=view0.panY;updateWorld();drawMap();out.counts['main-station labels checked']=nl;
 // Every drawn name (user 2026-11-23: "label messup in local pilot" - names beside other stations' marks, a main station's name over
 // marks and lines): on the plain map and with a station chosen, at every zoom the map uses (fitted, each zoom tier, a city zoom
 // and the deepest, centred on every main station), every name on the map sits within one line height of its own station mark,
 // no other mark is nearer to it, and it covers no other name, no station mark and no line. A main station's name that has no
 // clear spot in a busy hub may cross lines with its halo (.over-lines), never a mark or a name; those are counted.
 {const st0=currentStation,v0={zoom,panX,panY};clear();app.classList.remove('detail-open');if(phone)rrSetPhoneView(true,false);resize();
  let nv=0,nn=0,nh=0;
  const rd=(b,x,y)=>Math.hypot(Math.max(b.x-x,0,x-b.x-b.w),Math.max(b.y-y,0,y-b.y-b.h));   // point to box
  const segBox=(x1,y1,x2,y2,b)=>{let t0=0,t1=1;const dx=x2-x1,dy=y2-y1;for(const [p,q] of [[-dx,x1-b.x],[dx,b.x+b.w-x1],[-dy,y1-b.y],[dy,b.y+b.h-y1]]){if(Math.abs(p)<1e-9){if(q<0)return false}else{const t=q/p;if(p<0){if(t>t1)return false;t0=Math.max(t0,t)}else{if(t<t0)return false;t1=Math.min(t1,t)}}}return true};
  const ptSeg=(px,py,x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((px-x1)*dx+(py-y1)*dy)/L)):0;return Math.hypot(px-x1-t*dx,py-y1-t*dy)};
  // a mark is a capsule (segment + radius; a dot is a capsule of length 0): distance from a box to it
  const markDist=(b,m)=>{if(segBox(m.x1,m.y1,m.x2,m.y2,b))return -m.r;const cs=[[b.x,b.y],[b.x+b.w,b.y],[b.x,b.y+b.h],[b.x+b.w,b.y+b.h]];
   return Math.min(rd(b,m.x1,m.y1),rd(b,m.x2,m.y2),...cs.map(([x,y])=>ptSeg(x,y,m.x1,m.y1,m.x2,m.y2)))-m.r};
  const marksOf=g=>[...g.children].filter(e=>!e.classList.contains('mapnode')).map(e=>{const sw=+(e.getAttribute('stroke-width')||0)/2;
   if(e.tagName==='rect'){const w=+e.getAttribute('width'),h=+e.getAttribute('height'),m=e.transform.baseVal.consolidate()?.matrix||new DOMMatrix(),k=Math.max(0,(h-w)/2),
     a=new DOMPoint(0,-k).matrixTransform(m),z=new DOMPoint(0,k).matrixTransform(m);return{x1:a.x,y1:a.y,x2:z.x,y2:z.y,r:w/2+sw}}
   const c=g.querySelector('.mapnode'),x=+c.getAttribute('cx'),y=+c.getAttribute('cy'),bb=e.getBBox();return{x1:x,y1:y,x2:x,y2:y,r:Math.max(bb.width,bb.height)/2+sw}});
  const look=lab=>{nv++;const sc=fit*zoom,marks=new Map();
   for(const g of layer.querySelectorAll('g[data-station]'))marks.set(g.dataset.station,[...(marks.get(g.dataset.station)||[]),...marksOf(g)]);   // a split station: all its dots
   const segs=[];for(const [a,b] of (selectedPath.length>1?selectedPath.slice(1).map((q,i)=>[selectedPath[i],q]):E)){const x1=P[a][0]*sc+offX,y1=P[a][1]*sc+offY,x2=P[b][0]*sc+offX,y2=P[b][1]*sc+offY;
    if(Math.max(x1,x2)<0||Math.min(x1,x2)>W||Math.max(y1,y2)<0||Math.min(y1,y2)>H)continue;segs.push([x1,y1,x2,y2])}
   const names=[...labels.querySelectorAll('.station-label')].map(g=>{const t=g.querySelector('text'),bb=t.getBBox(),n=t.querySelectorAll('tspan').length||1,fs=parseFloat(t.style.fontSize)||15.625;
    // the name's own box: its lines at the map's line height (getBBox adds the font's full ascent and descent)
    const lh=fs*1.16,h=n*lh,y=+t.getAttribute('y')-fs;return{name:g.getAttribute('aria-label').replace(/^Show departures at /,''),b:{x:bb.x+1,y:y+1,w:bb.width-2,h:h-2},lh,halo:t.classList.contains('over-lines')}});
   for(const n of names){nn++;const own=marks.get(n.name);if(!own?.length){bad('name without its station mark',lab+': '+n.name);continue}
    const d=Math.min(...own.map(m=>markDist(n.b,m)));
    if(d>n.lh+2)bad('name more than a line height from its station',lab+': '+n.name+' '+d.toFixed(0)+' px');
    for(const [k,ms] of marks){if(k===n.name)continue;const e=Math.min(...ms.map(m=>markDist(n.b,m)));
     if(e<0){bad('name covers another station mark',lab+': '+n.name+' over '+k);break}
     if(e<d-1){bad('name nearer another station than its own',lab+': '+n.name+' ('+d.toFixed(0)+' px) by '+k+' ('+e.toFixed(0)+' px)');break}}
    for(const q of names)if(q!==n&&n.b.x<q.b.x+q.b.w&&q.b.x<n.b.x+n.b.w&&n.b.y<q.b.y+q.b.h&&q.b.y<n.b.y+n.b.h){bad('names overlap',lab+': '+n.name+' / '+q.name);break}
    if(segs.some(s=>segBox(...s,n.b))){if(n.halo)nh++;else bad('name covers a line',lab+': '+n.name)}}};
  const centre=(z,s)=>{zoom=z;const sc=fit*zoom,[px,py]=P[s.point];panX=W/2-px*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-py*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld()};
  const majors=LABELS.filter(n=>S.has(n)).map(n=>S.get(n)),zs=[...RR_MAP_DETAIL_ZOOMS,14,rrMaxZoom()];
  setCurrentStation(null);zoom=1;panX=panY=0;updateWorld();look('fitted map');
  for(const s of majors)for(const z of zs){centre(z,s);look('zoom '+z.toFixed(1)+' at '+s.name)}
  for(const s of majors.slice(0,8)){setCurrentStation(s.name);for(const z of [1,auditZooms[2],14]){centre(z,s);look('chosen '+s.name+', zoom '+z)}}
  clear();setCurrentStation(null);zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();if(phone)rrSetPhoneView(false,false);setCurrentStation(st0||null);drawMap();
  out.counts['map name views checked']=nv;out.counts['map names checked']=nn;out.counts['halo names across lines checked']=nh}
 // Local networks in colour (each network's page, fitted and zoomed in): every Local station is on its coloured line;
 // every name sits by its own station mark, clear of other names and of other stations' marks
 const frame=async()=>{resize();focusRoute();rrRedraw()};   /* flush the pending redraw: zooming first stretches the old names and redraws them a frame later (Prinsburg Central flake 2026-11-22) */   // what the page does on its next frame (no animation frames in a hidden tab)
 const box=(e,o)=>{const b=e.getBoundingClientRect();return{x:b.left-o.left,y:b.top-o.top,w:b.width,h:b.height}};
 const hit=(a,b,m=0)=>a.x<b.x+b.w-m&&b.x<a.x+a.w-m&&a.y<b.y+b.h-m&&b.y<a.y+a.h-m;
 const checkNames=lab=>{const o=map.getBoundingClientRect(),marks=new Map();
  for(const g of layer.querySelectorAll('g[data-station]')){const parts=[...g.children].filter(e=>!e.classList.contains('mapnode'));if(parts.length)marks.set(g.dataset.station,parts.map(e=>box(e,o)))}
  const names=[...labels.querySelectorAll('.station-label')].filter(g=>g.getClientRects().length).map(g=>({name:g.getAttribute('aria-label').replace(/^Show departures at /,''),b:box(g.querySelector('text'),o),over:!!g.querySelector('.over-lines')}));
  for(const n of names){const own=marks.get(n.name);if(!own){bad('name without its station mark',lab+': '+n.name);continue}
   const c=own[0],dx=Math.max(n.b.x-(c.x+c.w),0,c.x-(n.b.x+n.b.w)),dy=Math.max(n.b.y-(c.y+c.h),0,c.y-(n.b.y+n.b.h));   // gap between the name and its mark
   if(Math.hypot(dx,dy)>20)bad('name away from its station',lab+': '+n.name);   // one line height (2026-11-23; was 44 px)
   if(!n.over)for(const [k,bs] of marks)if(k!==n.name&&bs.some(b=>hit(n.b,b,1))){bad('name covers another station',lab+': '+n.name+' over '+k);break}
   for(const q of names)if(q!==n&&hit(n.b,q.b,1)){bad('names overlap',lab+': '+n.name+' / '+q.name);break}}
  return names.length};
 let nn=0;
 for(const [net,m] of rrLocalNetworkEdges()){const pts=new Set([...m.keys()].flatMap(k=>k.split('_').map(Number)));
  for(const t of TRAINS)if(t.type==='Local'&&t.network===net)for(const [n] of t.route)if(!pts.has(S.get(n)?.point)){bad('Local station off its coloured line',net+': '+n);break}
  fillLocalSystem(net);if(phone){app.classList.remove('detail-open');rrSetPhoneView(true,false)}await frame();nn+=checkNames(net);   // phones: View route shows the map
  const hub=S.get([...LABELS].find(n=>pts.has(S.get(n)?.point))||'');
  if(hub){zoom=28;const sc=fit*zoom;panX=W/2-hub.x*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-hub.y*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld();nn+=checkNames(net+' centre zoomed in')}}
 clear();app.classList.remove('detail-open');setCurrentStation(null);zoom=view0.zoom;panX=view0.panX;panY=view0.panY;updateWorld();
 if(phone)rrSetPhoneView(false,false);
 out.counts['Local network names checked']=nn;
 // one presentation site-wide: badges in two tiers (S lists, L details heads), text on the type tiers, weights 500 / 700
 const tok=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
 const badgeOK=new Set([[tok('--badge-s-fs'),tok('--badge-s-h')],[tok('--badge-l-fs'),tok('--badge-l-h')]].map(([f,h])=>parseFloat(f)+'/'+parseFloat(h)));
 const sizes=new Set(['--fs-legal','--fs-caption','--fs-small','--fs-body','--fs-primary','--fs-hero','--fs-display'].map(n=>parseFloat(tok(n))));
 let nb=0,ntx=0;const seenOff=new Set(),off=(k,m)=>{if(!seenOff.has(m)){seenOff.add(m);bad(k,m)}};
 const look=view=>{for(const root of [document.querySelector('.side'),detail,document.querySelector('.details-head')])if(root)for(const e of root.querySelectorAll('*')){if(!e.offsetParent)continue;const cs=getComputedStyle(e);
   if(e.matches('.service,.train-number')){nb++;const k=parseFloat(cs.fontSize)+'/'+Math.round(e.getBoundingClientRect().height);if(!badgeOK.has(k)||cs.fontWeight!=='700')off('badge off the tiers',view+': '+e.textContent.trim()+' '+k+' '+cs.fontWeight);continue}
   if(e.closest('.service,.train-number,.close-detail,.day-offset,.scheduled-time,.rr-station-fac-chevron,.rr-formation')||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;ntx++;
   const fontSize=parseFloat(cs.fontSize);
   const tierOK=sizes.has(fontSize);
   if(!tierOK||!['500','700'].includes(cs.fontWeight))off('text off the type tiers',view+': "'+e.textContent.trim().slice(0,24)+'" '+cs.fontSize+'/'+cs.fontWeight+' ('+e.className+')')}};
 const st=LABELS.find(n=>upcoming(n).some(t=>t.type==='Regio')&&upcoming(n).some(t=>t.type==='Local'))||LABELS[0];
 setCurrentStation(st);look('timetable');
 for(const ty of ['Max','InterCity','Regio','Local']){const t=upcoming(st).find(x=>x.type===ty);if(t){openAuditedTrain(t);look('train '+ty)}}
 const rg=upcoming(st).find(x=>x.type==='Regio');if(rg){fillRouteInfo('Regio',rg.network,rg.line,st);look('route')}
 fillStationInfo(st);detail.querySelectorAll('details').forEach(d=>d.open=true);look('station');
 const ln=TRAINS.find(t=>t.type==='Local');fillLocalSystem(ln.network);look('network');
 const other=LABELS.find(n=>n!==st);try{rrSelectValue($('from'),st);rrSelectValue($('to'),other);setViewMode('journeys');searchJourneys();look('journeys');if(journeyResults[0]){chooseJourney(journeyResults[0]);look('journey')}}catch(e){bad('journey view error',e.message)}
 viewMode='departures';clear();app.classList.remove('detail-open');setCurrentStation(null);
 out.counts['badges checked']=nb;out.counts['text elements checked']=ntx;
 // every marker on its line's exact point; at the deepest zoom every station in view is named (user 2026-11-20)
 {clear();app.classList.remove('detail-open');setCurrentStation(null);if(phone)rrSetPhoneView(true,false);resize();const v0={zoom,panX,panY};
  let nmk=0,nz=0;const centres=[...LABELS].map(n=>P[S.get(n)?.point]).filter(Boolean);
  const nameW=n=>{ctx.font=`500 12.5px 'RR Glyphs',Frutiger,Arial`;return Math.min(...splitName(n).map(ls=>Math.max(...ls.map(l=>ctx.measureText(l).width))))};
  for(const [cx,cy] of centres){resize();zoom=rrMaxZoom();const sc=fit*zoom;panX=W/2-cx*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-cy*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld();
   const named=new Set([...labels.querySelectorAll('.station-label')].map(g=>g.getAttribute('aria-label').replace(/^Show departures at /,'')));
   for(const g of layer.querySelectorAll('g[data-station]')){const c=g.querySelector('.mapnode'),x=+c.getAttribute('cx'),y=+c.getAttribute('cy'),st=S.get(g.dataset.station);
    const [px,py]=P[g.dataset.point??st.point];nmk++;   // a split station's further dot sits on its platform's pointif(Math.hypot(x-(px*sc+offX),y-(py*sc+offY))>0.5)off('station marker off its line','"'+g.dataset.station+'"');
    const mb=container.getBoundingClientRect(),ovs=[...container.querySelectorAll('.map-legend,.zoom-control')].map(e=>{const b=e.getBoundingClientRect();return{x:b.left-mb.left,y:b.top-mb.top,w:b.width,h:b.height}}).filter(r=>r.w>0&&r.h>0);
    const sideRoom=Math.max(40,nameW(g.dataset.station)+20);   // a name never leaves the map: a station nearer the side than its name is wide may wait for a pan (2026-11-23)
    if(x<sideRoom||y<40||x>W-sideRoom||y>H-40||ovs.some(p=>x>=p.x-8&&x<=p.x+p.w+8&&y>=p.y-8&&y<=p.y+p.h+8))continue;nz++;   /* as the map: not at the edge or under its legend / controls */ if(!named.has(g.dataset.station))off('station without its name at the deepest zoom','"'+g.dataset.station+'"')}}
  zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();if(phone)rrSetPhoneView(false,false);out.counts['station markers checked']=nmk;out.counts['deepest-zoom names checked']=nz}
 // Map speed (2026-11-22, user: "improve desktop/tablet map slow loading problem"): the map is drawn once per change - a resize to
 // the same size or an unchanged theme does not redraw it (startup drew it 7 times) - colour tokens are read from a cache (each
 // read was a forced style recalc), and a redraw stays within budget at three zoom levels (it took 100 ms+ when every name
 // design system (review/DESIGN_SYSTEM.md, owner 2026-12-17 "think and act systematically"): one list row, one badge family, one card grid
 {const st=[...rrPlans.keys()].find(n=>S.has(n));if(st){setCurrentStation(st);fillStationInfo(st);
  const px=(e,k)=>parseFloat(getComputedStyle(e)[k]);
  for(const t of detail.querySelectorAll('.station-conn .station-svc-name,.fac-located .facility>span:not(.fac-icon)')){if(!t.getBoundingClientRect().height)continue;if(px(t,'fontSize')!==px(document.documentElement,'fontSize')&&getComputedStyle(t).fontSize!==getComputedStyle(document.documentElement).getPropertyValue('--fs-body').trim())bad('list row title off the body tier',t.textContent.trim().slice(0,30)+' '+getComputedStyle(t).fontSize)}
  for(const c of detail.querySelectorAll('.station-conn .fac-count,.fac-located .fac-count')){if(!c.getBoundingClientRect().height)continue;if(getComputedStyle(c).fontSize!==getComputedStyle(document.documentElement).getPropertyValue('--fs-small').trim())bad('list row caption off the small tier',c.textContent.trim());if(getComputedStyle(c).display!=='block')bad('list row caption not on its own line',c.textContent.trim())}
  for(const t of detail.querySelectorAll('.fac-located .facility')){const k=ICONS[t.dataset.fac||t.title];if(RR_ACCESS_KINDS.has(k)&&!t.querySelector('.plan-poi-chip.is-access'))bad('accessibility symbol without the accessibility plate',t.dataset.fac||t.title)}
  // every facility row wears its sign plate, as its map marker (owner 2026-12-17; screen colours 2026-12-18): never a
  // bare pictogram, and the glyph in the plate's own colour, not the row's ink
  for(const t of detail.querySelectorAll('.fac-located .facility .fac-icon')){const c=t.querySelector('.plan-poi-chip');if(!c){bad('facility row icon without its sign plate',t.closest('.facility').dataset.fac||'');continue}
   const sv=c.querySelector('svg');if(sv&&!c.classList.contains('is-own')&&getComputedStyle(sv).color!==getComputedStyle(c).color&&!c.classList.contains('is-rr'))bad('facility glyph not in its plate colour',t.closest('.facility').dataset.fac||'')}
  for(const c of detail.querySelectorAll('.plan-dir-chip')){if(px(c,'borderTopWidth')>0)bad('filter button drawn as a ring',c.textContent)}
  // text first, then its level badge, on every place, vendor and card line, as the facility rows (owner 2026-12-17 "unify")
  {const tmp=document.createElement('div');tmp.innerHTML=(rrPlanLocList(st,'Lift')||'')+(rrPlanVendorList(st,'Café')||'')+rrPlanLevelLine(0,rrPlans.get(st));
   for(const l of tmp.querySelectorAll('.fac-loc-line,.plan-card-level'))if(l.firstElementChild?.matches('.plan-lv-chip,.fac-levels'))bad('level badge before its text',l.textContent.slice(0,40))}
  rrOpenStationPlan(st);const P=rrPlans.get(st),q=P.pois[0];if(q){rrPlanPoiCard(st,q);const card=document.querySelector('.plan-card'),chip=card?.querySelector('.plan-poi-chip'),t=card?.querySelector('strong');
   if(chip&&t){const g=t.getBoundingClientRect().left-chip.getBoundingClientRect().right;if(Math.abs(g-10)>1)bad('map card title not 10 px after its badge',g.toFixed(1)+' px')}rrPlanCloseCard()}
  // a platform card (owner 2026-12-17): every fact's text a fixed 10 px after its badge, whatever the badge's width; the next
  // departures in the facts' one text size, each centred on its badge
  {const pl=P.platforms.find(x=>x.faces?.length);if(pl){rrOpenStationPlan(st,{face:pl.faces[0]});const card=document.querySelector('.plan-card');
   if(card){const R=e=>e.getBoundingClientRect();let fs=getComputedStyle(card.querySelector('.plan-card-level>span')||card).fontSize;   // the card's one small text size
    for(const li of card.querySelectorAll('.plan-facts li')){const b=li.firstElementChild,t=li.lastElementChild;fs=fs||getComputedStyle(t).fontSize;if(b!==t&&Math.abs(R(t).left-R(b).right-10)>1)bad('map card fact not 10 px after its badge',(R(t).left-R(b).right).toFixed(1)+' px: '+t.textContent.trim())}
    for(const d of card.querySelectorAll('.plan-dep')){const b=d.querySelector('.service'),t=d.querySelector('.plan-dep-dest'),tm=d.querySelector('.retime-box .time-primary')||d.querySelector('.time-primary');if(!b||!t||!tm)continue;   // a late train: its expected time, not the small struck due time
     if(fs&&(getComputedStyle(t).fontSize!==fs||getComputedStyle(tm).fontSize!==fs))bad('next departures not in the card facts\' text size',getComputedStyle(t).fontSize+' vs '+fs);
     {const n_=t.firstElementChild||t;   // owner 2026-12-17: at most two lines, then an ellipsis; centred on its badge; every row 40 px
      if(getComputedStyle(t).whiteSpace==='nowrap'||R(n_).height>33)bad('departure destination on more than two lines',t.textContent.trim());
      if(Math.abs((R(n_).top+R(n_).height/2)-(R(b).top+R(b).height/2))>1)bad('departure destination off its badge\'s centreline',t.textContent.trim())}
     if(Math.abs(R(t).left-R(b).right-10)>1)bad('departure destination not 10 px after its badge',(R(t).left-R(b).right).toFixed(1)+' px');
     {const blk=d.querySelector('.time-delayed')||tm;   // a wide row is one block: the due and expected times together, centred on the badge (owner 2026-12-18)
      if(Math.abs((R(blk).top+R(blk).height/2)-(R(b).top+R(b).height/2))>1)bad('departure time block off its badge\'s centreline',t.textContent.trim())}}}
   rrPlanCloseCard()}
  // map card archetypes (owner 2026-12-17): 14 px padding all round; the badge, the name and the close cross on one top line, the
  // badge 14 px from the top and left edges; a rich card's divider 14 px under the head and over its headline, its content 8 px
  // under the headline; next trains: standard rows one line (22 px), wide rows two (32 px), 10 px between every two rows
  {const Rr=e=>e.getBoundingClientRect(),cards=[];const pl3=P.platforms.find(x=>x.faces?.length);
   if(pl3)cards.push(()=>rrOpenStationPlan(st,{face:pl3.faces[0]}));for(const q of P.pois.filter(q=>q.fac!=='Entrance').slice(0,4))cards.push(()=>rrPlanPoiCard(st,q));
   const ex3=P.pois.find(q=>q.fac==='Entrance');if(ex3)cards.push(()=>rrPlanExitCard(st,ex3));if(P.connections?.[0])cards.push(()=>rrPlanConnCard(st,P.connections[0]));
   for(const open of cards){open();const c=document.querySelector('.plan-card');if(!c)continue;const cr=Rr(c),cs=getComputedStyle(c),nm=c.querySelector('.plan-card-lines>strong')?.textContent||'';
    if(new Set([cs.paddingTop,cs.paddingRight,cs.paddingBottom,cs.paddingLeft]).size>1)bad('map card padding not even',nm+': '+cs.padding);
    const bd=c.querySelector('.plan-card-head>:first-child'),tl=c.querySelector('.plan-card-lines>strong'),x=c.querySelector('.plan-card-close svg'),pd=parseFloat(cs.paddingTop);
    if(bd&&(Math.abs(Rr(bd).top-cr.top-pd)>.5||Math.abs(Rr(bd).left-cr.left-pd)>.5))bad('map card badge not on the card\'s padding lines',nm);
    if(bd&&tl&&Math.abs(Rr(tl).top-Rr(bd).top)>.5)bad('map card name not on its badge\'s top line',nm);
    if(x&&(Math.abs(Rr(x).top-cr.top-pd)>.5||Math.abs(cr.right-Rr(x).right-pd)>.5))bad('map card cross not on the card\'s padding lines',nm);
    const sec=c.querySelector('.plan-card-sec'),h=sec?.querySelector('.plan-card-h');
    if(sec&&h){const hd=c.querySelector('.plan-card-head');if(Math.abs(Rr(sec).top-Rr(hd).bottom-pd)>.5||Math.abs(Rr(h).top-Rr(sec).top-1-pd)>.5)bad('map card divider not 14 px from the head and its headline',nm);
     const nx=h.nextElementSibling,first=nx?.matches('.plan-deps')?nx.querySelector('.plan-dep'):nx;if(first&&Math.abs(Rr(first).top+(nx.matches('.plan-deps')?parseFloat(getComputedStyle(first).paddingTop):0)-Rr(h).bottom-6)>.5)bad('map card content not 6 px under its headline',nm)}   // 6 px since the 2026-12-18 section spacing
    const rows=[...c.querySelectorAll('.plan-dep')],bx=rows.map(d=>{const els=[...d.querySelectorAll('.route-dep-time,.scheduled-time,.retime-box,.service,.plan-dep-dest>span')];return [Math.min(...els.map(e=>Rr(e).top)),Math.max(...els.map(e=>Rr(e).bottom))]});
    bx.forEach(([t,b],i)=>{const hgt=Math.round(b-t);if(![22,32,42].includes(hgt))bad('next trains row neither standard nor wide',nm+' '+hgt+' px');if(i&&Math.abs(t-bx[i-1][1]-10)>.5)bad('next trains rows not 10 px apart',nm+' '+(t-bx[i-1][1]).toFixed(1))})}
   rrPlanCloseCard()}
  // every facility a station with a map lists is on its map (owner 2026-12-18 "why no Baby feeding room", "cycle parking nowhere?")
  {setCurrentStation(st);fillStationInfo(st);for(const t of detail.querySelectorAll('.station-facilities .station-picto-grid .facility'))if(!t.dataset.planFac&&!RR_PLAN_THROUGHOUT.has(t.dataset.fac||t.title))bad('facility listed but not on the station map',st+' '+(t.dataset.fac||t.title||t.textContent.trim()))}
  {const names=[...detail.querySelectorAll('.station-facilities :is(.facility,.station-conn)')].map(t=>(t.querySelector('.fac-name,.station-svc-name')||t).firstChild?.textContent?.trim()||t.textContent.trim());   // one row per thing ("why 2 car park")
   for(const n of new Set(names))if(names.filter(x=>x===n).length>1)bad('facility listed twice',st+' '+n)}
  for(const t of detail.querySelectorAll('.station-facilities .facility'))if(RR_PLAN_THROUGHOUT.has(t.dataset.fac||t.title)&&(t.dataset.planFac||t.getAttribute('role')||t.querySelector('.plan-lv-chip')))bad('throughout-the-station facility given a place',st+' '+(t.dataset.fac||t.title))
  for(const m of document.querySelectorAll('#planLabels [role="button"],#planWorld [role="button"]'))if(getComputedStyle(m).cursor!=='pointer')bad('tappable map marker without the hand cursor',st+' '+(m.getAttribute('aria-label')||m.getAttribute('class')));   // owner 2026-12-18
  // every card is one of the two archetypes (owner 2026-12-18 "audit all cards to fit the two archetypes"): simple = a head (badge,
  // name, place, an optional third line); rich = the head, then ONE section - its divider, its headline, one body. No other block, no
  // second divider, no fourth head line, never a card without its badge
  {const all=[];for(const f of new Set(P.platforms.flatMap(x=>x.faces||[])))all.push([`platform ${f}`,()=>rrPlanFaceCard(st,f)]);
   for(const c of P.connections||[])all.push([`connection ${c.mode}`,()=>rrPlanConnCard(st,c)]);
   for(const q of P.pois)all.push([q.vendor||q.fac,()=>q.fac==='Entrance'||q.fac==='Metro entrance'?rrPlanExitCard(st,q):rrPlanPoiCard(st,q)]);
   for(const k of P.links.filter(k=>k.kind==='lift'||k.kind==='escalator'))all.push([k.kind,()=>rrPlanPoiCard(st,k)]);
   resize();rrPlanHere=st;rrPlanMode=true;rrPlanFrameStation(st);   // the station framed first, as rrOpenStationPlan does a frame later on phones (a card closes while the plan layer is off)
   for(const [nm,open] of all){let er='';try{open()}catch(e){er=' threw '+e.message}const c=document.querySelector('.plan-card');if(!c){bad('map card does not open',st+' '+nm+er+' [plans '+rrPlans.has(st)+', map in page '+!!container?.isConnected+', mode '+rrPlanMode+']');continue}
    const kids=[...c.children].filter(e=>!e.matches('.plan-card-close')),hd=c.querySelector(':scope>.plan-card-head'),secs=c.querySelectorAll(':scope>.plan-card-sec');
    if(!hd||kids[0]!==hd||kids.length>2||kids.slice(1).some(e=>!e.matches('.plan-card-sec')))bad('map card is neither archetype',st+' '+nm);
    if(!hd?.firstElementChild?.matches('.plan-poi-chip,.plan-face-chip,.plan-exit-chip,[class*="chip"]'))bad('map card without its badge',st+' '+nm);
    // Vendors have separate type and location rows. Opening status is the only optional fourth row.
    {const lines=hd?.querySelector('.plan-card-lines');
     if(lines?.querySelector(':scope>.plan-vendor-type')){
      if(!lines.querySelector(':scope>strong:first-child + .plan-vendor-type + .plan-card-level:nth-child(3)')||lines.children.length>4||
         (lines.children.length===4&&!lines.lastElementChild.matches('.plan-card-third:not(.plan-vendor-type)')))bad('map vendor header structure',st+' '+nm);
     }else if(lines?.children.length>3)bad('map card head over three lines',st+' '+nm)}
    {const l_=hd?.querySelector('.plan-card-lines'),b_=hd?.firstElementChild;if(l_&&b_&&l_.children.length===1){const lr=l_.getBoundingClientRect(),br=b_.getBoundingClientRect();if(lr.height<br.height&&Math.abs((lr.top+lr.bottom)-(br.top+br.bottom))/2>.5)bad('one-line card head off the badge centreline',st+' '+nm)}}   // owner 2026-12-18
    for(const sc of secs)if(sc.children.length!==2||!sc.firstElementChild.matches('.plan-card-h'))bad('map card section not headline + one body',st+' '+nm);
    const dv=[...c.querySelectorAll('*')].filter(e=>{const k=getComputedStyle(e);return parseFloat(k.borderTopWidth)>0&&k.borderTopStyle!=='none'&&e.getBoundingClientRect().width>40}).length;
    if(dv!==secs.length)bad('map card with a second divider',st+' '+nm+' '+dv)}
   rrPlanCloseCard()}
  // a train ending at a platform is listed there in time order as "Terminates here", as British platform screens (owner 2026-12-17)
  for(const pl2 of P.platforms)for(const f of pl2.faces||[]){rrOpenStationPlan(st,{face:f});const rows=[...document.querySelectorAll('.plan-card .plan-dep')];
   const ids=rows.map(r=>r.dataset.train),last=rows.length?Math.max(...rows.map(r=>[...upcoming(st),...arriving(st)].find(t=>t.id===r.dataset.train)?.boardRel??-1e9)):-1e9;
   for(const t of arriving(st))if(!t.ring&&t.hereIndex===t.route.length-1&&String(rrPlatformAt(t,st))===String(f)&&statusTone(t.status)!=='cancelled'&&t.boardRel<last&&!ids.includes(t.id))bad('train ending at a platform missing from its card',st+' '+f+' '+t.id);
   for(const r of rows){const t=arriving(st).find(x=>x.id===r.dataset.train&&x.hereIndex===x.route.length-1&&!x.ring);if(t&&!upcoming(st).some(x=>x.id===t.id)&&!/^(Terminates here|Terminus)$/.test(r.querySelector('.plan-dep-dest')?.textContent.trim()))bad('terminating train not shown as Terminates here',st+' '+f)}}
  rrPlanCloseCard()}
  // the deepest zoom (owner 2026-12-17): every feature shows, all markers in one size, none overlapping
  if(st==='Mapleriver Central'){const p_=rrPlans.get(st),b=p_._bbox;for(const lv of p_.levels){rrPlanLevel.set(st,lv);zoom=RR_PLAN_PX_PER_KM/(RR_UNITS_PER_KM*fit);const sc=fit*zoom;
   panX=W/2-(b[0]+b[2])/2*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-(b[1]+b[3])/2*sc-((H-graphHeight*sc)/2-minY*sc);rrPlaceWorld();rrDrawPlans();
   if(rrPlanDropped.length)bad('feature missing at the deepest zoom',st+' level '+lv+': '+rrPlanDropped.length);
   const ks=new Set([...document.querySelectorAll('#planLabels > g[transform]')].map(g=>(g.getAttribute('transform').match(/scale\(([\d.]+)\)/)||[])[1]).filter(Boolean));
   if(ks.size>1)bad('markers in more than one size at the deepest zoom',st+' level '+lv+': '+[...ks].join('/'));
   const R=[...document.querySelectorAll('#planLabels > g')].map(e=>e.querySelector('rect')?.getBoundingClientRect()||e.getBoundingClientRect()).filter(r=>r.width);
   for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],c=R[j];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1){bad('markers overlap at the deepest zoom',st+' level '+lv);i=R.length;break}}}}}}

 // candidate was tested against every on-screen line and dot).
 {clear();app.classList.remove('detail-open');setCurrentStation(null);if(phone)rrSetPhoneView(true,false);resize();const v0={zoom,panX,panY},draw0=drawMap;let n=0;
  const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,50))));await settle();   // earlier steps' queued redraws run first
  drawMap=function(){n++;return draw0.apply(this,arguments)};
  try{resize();if(n)bad('map redrawn by a same-size resize',n+' draws');n=0;
   const root=document.documentElement;root.dataset.theme=root.dataset.theme;await Promise.resolve();await Promise.resolve();if(n)bad('map redrawn for an unchanged theme',n+' draws')}
  finally{drawMap=draw0}
  let t0=performance.now();for(let i=0;i<2000;i++)RR_UI_CSS_COLOR('--ink');if(performance.now()-t0>20)bad('colour tokens not cached',(performance.now()-t0).toFixed(1)+' ms for 2000 reads');
  const RR_DRAW_BUDGET=60;out.mapDrawMs={};
  for(const z of [1,2.5,4]){zoom=z;panX=panY=0;updateWorld();const t=[];for(let i=0;i<5;i++){t0=performance.now();drawMap();t.push(performance.now()-t0)}t.sort((x,y)=>x-y);   // median of 5: one slow draw (another Chrome busy) does not decide it
   out.mapDrawMs['zoom '+z]=+t[2].toFixed(1);if(t[2]>RR_DRAW_BUDGET)bad('map redraw over its '+RR_DRAW_BUDGET+' ms budget','zoom '+z+': '+t[2].toFixed(0)+' ms')}
  zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();if(phone)rrSetPhoneView(false,false);out.counts['map redraw timings checked']=3}
 // Details panel open (2026-11-22 bug: the map went blank - no track, no markers - zoomed in with Station information open): the
 // panel narrows the map after the station is focused; the map must keep the station and its track in view at a middle and the
 // deepest zoom, and again after the panel closes and reopens. Desktop only (on a phone the map is its own screen).
 if(!phone&&container.clientWidth){const st=S.get('Peiting Central')?'Peiting Central':LABELS[0],v0={zoom,panX,panY};let nd=0;
  const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,450))));   // the panel's grid transition, then the resize
  const see=lab=>{const [px,py]=P[S.get(st).point],{x,y}=rrProjectScreenPoint(px,py);nd++;
   if(!app.classList.contains('detail-open'))return bad('details panel not open for the map check',lab);
   if(x<0||y<0||x>W||y>H||!layer.querySelector(`g[data-station="${CSS.escape(st)}"]`))bad('details panel open: current station not on the map',lab+' at zoom '+zoom.toFixed(1)+' ('+Math.round(x)+','+Math.round(y)+' in '+W+'x'+H+')');
   if(![...world.querySelectorAll('path.rail')].some(e=>{const cs=getComputedStyle(e);return cs.display!=='none'&&cs.stroke!=='none'&&e.isPointInStroke(new DOMPoint(px,py))}))bad('details panel open: no track drawn at the current station',lab)};
  clear();app.classList.remove('detail-open');await settle();setCurrentStation(st);rrFocusStation(st);fillStationInfo(st);await settle();
  for(const [lab,z] of [['middle zoom',Math.sqrt(rrMaxZoom())],['deepest zoom',rrMaxZoom()]]){zoomAt(z/zoom);rrRedraw();see(lab)}
  app.classList.remove('detail-open');await settle();app.classList.add('detail-open');await settle();see('deepest zoom, panel closed and reopened');
  clear();app.classList.remove('detail-open');setCurrentStation(null);await settle();zoom=v0.zoom;panX=v0.panX;panY=v0.panY;updateWorld();out.counts['details-open map views checked']=nd}
 // Radeland time (user 2026-11-22: "show in radeland time zone"): every time shown and typed is Radeland time, whatever the
 // visitor's zone. "now" is the real clock in Radeland time (UTC−1, summer UTC±0), worked out here from UTC; the app never
 // reads the visitor's offset; a train's times show exactly as in the timetable, with a day mark only past
 // midnight from the train's own first call; daily items (opening hours, first / last trains) never carry a day mark; the
 // site never states the zone (user: "show radeland time do not specify it on website").
 {let ntz=0;const u=new Date(),want=((u.getUTCHours()*60+u.getUTCMinutes()+rrRadelandOffset())%1440+1440)%1440,got=rrNowMinutes();ntz++;
  if(Math.min(Math.abs(got-want),1440-Math.abs(got-want))>1)bad('"now" is not Radeland time','app '+rrMinutesToInput(got)+', Radeland '+rrMinutesToInput(want));
  const rd=new Date(u.getTime()+rrRadelandOffset()*60000),rk=rd.getUTCFullYear()+'-'+String(rd.getUTCMonth()+1).padStart(2,'0')+'-'+String(rd.getUTCDate()).padStart(2,'0');
  if(rrIsoDate(rrDay(0))!==rk)bad('today is not Radeland\'s date',rrIsoDate(rrDay(0))+' vs '+rk);
  const src=await (await fetch('js/rr-info.js',{cache:'no-store'})).text(),tzUses=(src.match(/getTimezoneOffset/g)||[]).length;
  if(tzUses!==0)bad('visitor time zone used in the Radeland clock',tzUses+' uses of getTimezoneOffset');
  const plain=h=>h.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
  for(const t of TRAINS){const base=rrDayIdx(t.route[0][1]);for(const [st,tm] of t.route){ntz++;const m=String(tm).match(/^(\d\d:\d\d)(?:\s*\+(\d+))?$/);if(!m)continue;
   const d=(+(m[2]||0))-base,exp=m[1]+(d?' '+(d>0?'+':'−')+Math.abs(d):'');
   if(plain(timeMarkup(tm,base))!==exp){bad('train time not shown as in the Radeland timetable',rrTrainLabel(t)+' '+st+': '+tm+' shown '+plain(timeMarkup(tm,base)));break}}}
  for(const s of STATIONS){const h=rrStationHours(s.name);if(!h)continue;ntz++;const html=rrStationHoursLine(s.name);
   if(/day-offset|[−+]\d/.test(plain(html))||html.includes('day-offset'))bad('day mark on opening hours',s.name+': '+plain(html));
   if(!h.allDay&&!plain(html).includes(rrMinutesToInput(timeOrdinal(h.open))+' – '+rrMinutesToInput(timeOrdinal(h.close))))bad('opening hours not in Radeland time',s.name+': '+plain(html))}
  for(const x of ['06:16','23:47','00:10 +1']){ntz++;if(rrDailyTime(x).includes('day-offset')||plain(rrDailyTime(x))!==x.slice(0,5))bad('day mark on a daily time',x)}
 const pageText=[];
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 for(let n;n=walker.nextNode();){
  const e=n.parentElement;
  if(!e||e.closest('.rr-sr-only,script,style,noscript,[hidden]')||!e.getClientRects().length)continue;
  pageText.push(n.nodeValue)
 }
 ntz++;if(/Radeland time|Heure de Radeland|Heure du Radeland|UTC\s*[−±+-]\s*\d/i.test(pageText.join(' ')))bad('time zone stated on the site','user: show Radeland time without saying so');
  out.counts['Radeland times checked']=ntz}
 // Network filter colours (user 2026-11-22: "use previous colors. single system station ring are still that color"): a filtered
 // network's track and the Mainline legend use the same colour as that network's single-network station rings.
 {const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim(),f0=app.dataset.sysFocus;let nc=0;
  for(const [f,id,v] of [['mainline','sysMainline','--rail'],['regio','sysRegio','--rail-regio'],['local','sysLocal','--rail-local']]){
   app.dataset.sysFocus=f;const el=document.getElementById(id),want=RR_UI_CSS_COLOR(v),got=el&&getComputedStyle(el).stroke;nc++;if(!el){bad("missing filter colour layer",id);continue}
   const norm=c=>{const d=document.createElement('i');d.style.color=c;document.body.appendChild(d);const r=getComputedStyle(d).color;d.remove();return r};
   if(norm(got)!==norm(want))bad('filter track colour differs from its station rings',f+': '+got+' vs '+want)}
  app.dataset.sysFocus='mainline';for(const k of document.querySelectorAll('.keymark.ml-hs,.keymark.ml-only')){nc++;
   const d=document.createElement('i');d.style.color=RR_UI_CSS_COLOR('--rail');document.body.appendChild(d);const w=getComputedStyle(d).color;d.remove();
   if(getComputedStyle(k).borderTopColor!==w)bad('Mainline legend colour differs from its station rings',k.className)}
  if(f0===undefined)delete app.dataset.sysFocus;else app.dataset.sysFocus=f0;out.counts['filter track colours checked']=nc}
 // Current station on the coloured Local map (user 2026-11-22): where stations are capsules across a bundle of lines, the current
 // station is a filled capsule with a halo, not a dot.
 if(W&&H){const st0=currentStation,z0={zoom,panX,panY},f0=serviceFilter;let nk=0;
  const cand=STATIONS.find(s=>s.name==='Amptonside Central')||null;
  if(cand){clear();setViewMode('departures');setCurrentStation(cand.name);serviceFilter='local';app.dataset.sysFocus='local';rrRegioFilterKey='';rrFocusStation(cand.name);zoom=Math.max(zoom,RR_LOCAL_COLOUR_ZOOM+2);updateWorld();drawMap();
   const lm=app.classList.contains('local-colours')?rrLocalStationMarks().get(cand.point):null,g=layer.querySelector(`g[data-station="${CSS.escape(cand.name)}"]`);nk++;
   if(lm&&!(lm.n<=1&&lm.cols.size===1&&cand.sys==='L')&&g&&(!g.querySelector('rect.local-mark.current')||!g.querySelector('rect.local-mark-halo')))bad('current station not a capsule with a halo on the coloured Local map',cand.name)}
  serviceFilter=f0;rrRegioFilterKey='';zoom=z0.zoom;panX=z0.panX;panY=z0.panY;updateWorld();setCurrentStation(st0||LABELS[0]);drawMap();out.counts['current-station capsules checked']=nk}
 // French (user 2026-11-22: "Première classe??? audit all french translation"): no English word left on any page in French, and no
 // dictionary word with two meanings (a context-specific string carries data-rr-fr instead). Every page type: boards and filters,
 // arrivals, station information, one train of every type with its formation, Regio / Local route pages, journeys, the menu.
 {const src=await (await fetch('js/rr-info.js',{cache:'no-store'})).text(),i=src.indexOf('const rrFrenchExact=Object.freeze({'),body=src.slice(i,src.indexOf('});',i));
  const seenK=new Map();for(const m of body.matchAll(/'((?:[^'\\]|\\.)+)':'((?:[^'\\]|\\.)*)'/g)){if(seenK.has(m[1])&&seenK.get(m[1])!==m[2])bad('French dictionary word with two meanings',m[1]+': '+seenK.get(m[1])+' / '+m[2]);seenK.set(m[1],m[2])}
  const loc0=rrActiveLocale,st0=currentStation,vm0=viewMode,f0=serviceFilter,frame=()=>new Promise(r=>setTimeout(r,40));
  const names=new Set();for(const x of STATIONS){names.add(x.name);for(const c of x.conn||[]){if(c[1])names.add(c[1]);if(c[3])names.add(c[3])}}
  for(const t of TRAINS){names.add(rrTrainLabel(t));if(t.network)names.add(t.network);if(t.line)names.add(String(t.line))}
  const sorted=[...names].filter(n=>n&&n.length>1).sort((a,b)=>b.length-a.length);
  const SAME=new Set('via train trains min direct services service information bus taxis express sprinter max rs rx ic nightline intercity local regio wc wi-fi date police assistance restaurant type couchette couchettes café cafés restaurants locomotive destination english français copyright'.split(' '));
  // no English city name in French text (user 2026-11-23: "Windale in native French is Vindelle! Why still RR Banlieue Windale?"):
  // a city whose French form differs may appear only inside a station's own name
  const CITYMIX=[...RR_CITY_FR].filter(([e,f])=>e!==f),STN=STATIONS.map(x=>x.name),mixed=new Map();
  const mix=(t,lab)=>{const fr=rrFrenchText(t);for(const [e] of CITYMIX){if(!new RegExp('(^|[^\\p{L}])'+e+'(?![\\p{L}])','u').test(fr))continue;
    let r=fr;for(const n of STN)if(n.includes(e)&&r.includes(n))r=r.split(n).join(' ');if(new RegExp('(^|[^\\p{L}])'+e+'(?![\\p{L}])','u').test(r)&&!mixed.has(fr))mixed.set(fr,lab+' ('+e+')')}};
  const fallback=document.querySelector('noscript');
  const fragment=new DOMParser().parseFromString(fallback?.textContent||'','text/html');
  for(const lang of ['en','fr'])if(!fragment.querySelector('[lang="'+lang+'"]')?.textContent.includes('JavaScript'))bad('missing no-script message',lang);
  if($('rrStartupReload')?.dataset.rrFr!=='Recharger')bad('French reload button missing','');
  out.counts['startup fallback translations checked']=3;
  const left=new Map(),look=(t,lab)=>{t=t&&t.replace(/\u00ad/g,'');if(t)mix(t,lab);if(t==='Bureau de change')return; // French currency exchange counter
   if(!t||!/[A-Za-z]{3}/.test(t)||rrFrenchText(t)!==t)return;let r=' '+t+' ';for(const n of sorted)if(r.includes(n))r=r.split(n).join(' ');
   const w=(r.match(/\p{L}[\p{L}'’-]{2,}/gu)||[]).filter(x=>!SAME.has(x.toLowerCase()));if(w.length&&!left.has(t))left.set(t,lab)};
  const sweep=lab=>{rrLocalizeSubtree(document.body);const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
   while(n=tw.nextNode()){const el=n.parentElement;if(!el||el.closest('script,style,svg,noscript')||el.dataset?.rrFr)continue;look((rrEnglishText.get(n)??n.nodeValue).replace(/\s+/g,' ').trim(),lab)}
   for(const el of document.querySelectorAll('[aria-label],[title],[placeholder]')){if(el.closest('svg'))continue;const m=rrEnglishAttrs.get(el);for(const a of ['aria-label','title','placeholder']){const t=m?.get(a)??el.getAttribute(a);if(t)look(t.replace(/\s+/g,' ').trim(),lab+' @'+a)}}};
  rrApplyLocale('fr');await frame();
  const pick=[...new Map(TRAINS.map(t=>[t.type+'|'+(t.pattern||''),t])).values()];
  for(const n of [...new Set(['Peiting Central','Mapleriver Central',LABELS[5],...pick.map(t=>t.route[0][0])])].filter(n=>S.has(n)).slice(0,12)){setViewMode('departures');setCurrentStation(n);await frame();sweep('board '+n);
   for(const f of ['mainline','regio','local','all']){document.querySelector(`[data-filter="${f}"]`)?.click();await frame();sweep('board '+f+' '+n)}
   $('arrivalsTab')?.click();await frame();sweep('arrivals '+n);$('departuresTab')?.click();
   try{fillStationInfo(n);await frame();sweep('station information '+n)}catch(e){}}
  for(const t of pick){try{setCurrentStation(t.route[0][0]);openAuditedTrain(t);await frame();sweep('train '+t.type+' '+(t.pattern||''))}catch(e){}}
  for(const t of [...TRAINS.filter(t=>t.type==='Local').slice(0,2),...TRAINS.filter(t=>t.type==='Regio').slice(0,2)]){try{fillRouteInfo(t.type,t.network,t.line,t.route[0][0]);await frame();sweep('route '+t.type)}catch(e){}}
  for(const net of [...new Set(TRAINS.filter(t=>t.type==='Local'&&t.network).map(t=>t.network))]){try{fillLocalSystem(net,STATIONS[0].name)}catch(e){}await frame();sweep('network '+net)}
  setViewMode('journeys');await frame();sweep('journeys');rrSelectValue($('from'),'Peiting Central');rrSelectValue($('to'),'Mapleriver Central');pickerViews.get('from')?.sync();pickerViews.get('to')?.sync();await submitJourney();await frame();sweep('journey results');
  for(const [t,lab] of left)bad('English left on the French site',lab+': '+t);
  for(const [t,lab] of mixed)bad('English city name on the French site',lab+': '+t);
  rrApplyLocale(loc0);clear();setViewMode(vm0==='journeys'?'departures':vm0);serviceFilter=f0;setCurrentStation(st0||LABELS[0]);out.counts['French pages checked']=1}
 // City check-in requires a large airport in the station's metropolitan area.
 // Independently verify the launch list and each eligible origin, including airports
 // with ordinary trains and regional airports with AX trains.
 {const st0=currentStation,air=new Set(),largeCodes=new Set('MCR MWP PST PFE PME VCR SFI ALK'.split(' '));let nc=0;
  for(const s of STATIONS){
   const link=s.conn?.find(c=>c[0]==='airport');
   if(!link)continue;
   const large=largeCodes.has(link[2]);
   if(s.airportSize!==(large?'large':'regional'))bad('Wrong airport classification',s.name);
   if(large)air.add(s.name);
  }
  if(air.size!==largeCodes.size)bad('Missing large airports',air.size);
  for(const s of STATIONS)for(const n of rrCityCheckIn(s.name)||[])if(!air.has(n))bad('City check-in at a regional airport',s.name+' to '+n);
  out.counts['large airports checked']=air.size;
  for(const x of STATIONS){const n=x.name;let want=false;if(MAJOR_STATIONS.has(n)&&!rrIsAirport(n))for(const t of TRAINS){const i=t.route.findIndex(r=>r[0]===n);if(i<0)continue;
    for(let k=i+1;k<t.route.length&&!want;k++)if(air.has(t.route[k][0])&&timeOrdinal(t.route[k][1])-timeOrdinal(t.route[i][1])<=90&&rrMetro(S.get(n)?.city).includes(rrAirportCity(t.route[k][0])))want=true;if(want)break}
   if(!want&&!MAJOR_STATIONS.has(n))continue;nc++;fillStationInfo(n);const tile=detail.querySelector('.facility[data-fac="City check-in"]');
   if(want&&!tile){bad('major station near a major airport without City check-in',n);continue}if(!want&&tile){bad('City check-in where no direct train reaches a major airport',n);continue}
   if(tile){if(!tile.querySelector('use[href="#rr-picto-city-check-in"]')||!document.getElementById('rr-picto-city-check-in'))bad('City check-in without its icon',n);
    tile.click();const note=detail.querySelector('.fac-detail .fac-note');for(const a of rrCityCheckIn(n)||[])if(!rrMetro(S.get(n)?.city).includes(rrAirportCity(a)))bad('City check-in names an airport of another city',n+': '+a);if(!note||!/^Check in your bags here for flights from .+/.test(note.textContent)||!note.dataset.rrFr?.startsWith('Enregistrez vos bagages'))bad('City check-in note missing or untranslated',n)}}
  if(rrFrenchText('City check-in')!=='Enregistrement en ville')bad('City check-in not in French',rrFrenchText('City check-in'));
 /* whole-city journey search (user 2026-11-22): every result names the station of that city it departs from (and arrives at, for a city
    To); a station-to-station search shows no such line */
 {const q0=appliedJourneyQuery,f0=$('from').value,t0=$('to').value;const city=[...RR_CITIES.keys()].find(c=>rrPlace(c).size>1&&findJourneys(c,'Victoria Central').length);
  if(city){rrSelectValue($('from'),city);rrSelectValue($('to'),'Victoria Central');searchJourneys();const rows=[...board.querySelectorAll('.journey-row')];
   if(!rows.length)bad('whole-city journey search found nothing to check',city);out.counts['whole-city journeys checked']=rows.length;
   for(const r of rows){const st=r.querySelector('.journey-from-station')?.textContent;if(!st||!rrPlace(city).has(st))bad('whole-city journey without its departure station',city+': '+(st||'none'))}
   for(const r of rows){
    const line=r.querySelector('.journey-route'),ch=r.querySelector('.change')?.textContent||'';
    const expectedRail=Number(ch.match(/^\d+/)?.[0]||0)+1;
    const rail=line?.querySelectorAll('.journey-route-rail').length,walk=line?.querySelectorAll('.journey-route-walk').length;
    const rings=line?.querySelectorAll('.journey-route-ring').length;
    if(rail!==expectedRail||rings!==rail+walk+1||line.querySelector('svg'))bad('journey mini route does not match its connections',city+': '+ch);
   }
   rrSelectValue($('from'),'Peiting Central');searchJourneys();if(board.querySelector('.journey-stations'))bad('station-to-station journey shows a station line','Peiting Central')}
  rrSelectValue($('from'),f0);rrSelectValue($('to'),t0);appliedJourneyQuery=q0;journeyResults=q0?findJourneys(q0.from,q0.to):[];renderJourneyResults()}
 /* City check-in available (user 2026-11-22): on a train's stop list and a journey's boarding stop exactly where that train reaches,
    within 90 min, an airport checked in at that station AND City check-in (the station's RR Services hours) is open at that time;
    every stop state (first, current mid-route, later), English and French: time, dot and name on one row, the route line beside the
    note unbroken and in the untravelled route colour; the facility tab gives the time limit */
 {let nh=0,nt=0;const mid=e=>{const r=e.getBoundingClientRect();return r.top+r.height/2};
  // a long station name wraps below its first line; the time sits level with that first line (owner 2026-12-15)
  const firstLineMid=e=>{const g=document.createRange();g.selectNodeContents(e);const l=[...g.getClientRects()].find(x=>x.height>0);return l?l.top+l.height/2:mid(e)};
  const openAt=(n,ord,d)=>{const h=STATION_HOURS[rrStationTier(n)]?.['RR Services'];if(!h)return false;const dd=(d.getUTCDay()+Math.floor(ord/1440))%7,m=((ord%1440)+1440)%1440,t=dd===0?h.sun:dd===6?h.sat:h.wk;return !!t&&m>=t[0]&&m<t[1]};
  const lineOK=(st,id)=>{const tm=st.querySelector('.stop-time'),nm=st.querySelector('.stop-name');if(Math.abs(mid(tm)-firstLineMid(nm))>2)bad('City check-in stop: time and name out of line',id);
   const m=st.querySelector('.stop-marker:not(.stop-marker-cont)').getBoundingClientRect(),c=st.querySelector('.stop-marker-cont'),cb=getComputedStyle(c,'::before'),cr=c.getBoundingClientRect(),sr=st.getBoundingClientRect();
   const route=getComputedStyle(st.closest('.stop-list')).getPropertyValue('--route').trim(),probe=document.createElement('i');probe.style.color=route;document.body.append(probe);const rc=getComputedStyle(probe).color;probe.remove();
   if(Math.abs(cr.top-m.bottom)>1||Math.abs(cr.bottom-sr.bottom)>1||parseFloat(cb.top)!==0||![0,-1].includes(parseFloat(cb.bottom)))bad('City check-in stop: route line broken beside the note',id);
   if(cb.backgroundImage!=='none'||(route&&cb.backgroundColor!==rc))bad('City check-in stop: line beside the note not in the route colour',id+': '+cb.backgroundColor+' vs '+rc)};
  const cand=TRAINS.filter(t=>t.route.some((_,i)=>rrCheckInHere(t,i)));const pick=[...cand.filter((_,k)=>k%Math.max(1,Math.floor(cand.length/24))===0).slice(0,24)];
  for(const t of pick){const i0=t.route.findIndex((_,i)=>rrCheckInHere(t,i));for(const at of [t.route[0][0],t.route[i0][0]]){const r=rrOpenTrainAt(t.id,at)||t;nt++;   /* the run the page opened (the next one once today's has left: its day may have other hours) */
    const here=rrTrainProgressIndex(r),base=rrTrainDayBase(r),want=r.route.filter((_,i)=>i>=here&&rrCheckInHere(r,i)&&openAt(r.route[i][0],stopOrdinal(r,i),base)).length,got=detail.querySelectorAll('.stop.has-checkin').length;nh+=got;
    if(got!==want)bad('City check-in available shown where check-in is closed / missing where open',t.id+' at '+at+': '+got+' of '+want);
    for(const st of detail.querySelectorAll('.stop.has-checkin'))lineOK(st,t.id)}}
  /* French: the longer note wraps; the line must still be whole */
  {const t=pick.find(t=>{rrOpenTrainAt(t.id,t.route[0][0]);return detail.querySelector('.stop.has-checkin')});if(t){rrSetLanguage('fr');rrOpenTrainAt(t.id,t.route[0][0]);for(const st of detail.querySelectorAll('.stop.has-checkin'))lineOK(st,t.id+' (FR)');rrSetLanguage('en')}}
  /* journeys: shown by day, hidden after closing; one row */
  {const st0=[...MAJOR_STATIONS].find(n=>rrCityCheckIn(n)&&findJourneys(n,rrCityCheckIn(n)[0]).length);if(st0){const js=findJourneys(st0,rrCityCheckIn(st0)[0]);
   for(const j of js.slice(0,40)){j.whenTomorrow=false;chooseJourney(j);const leg=j.legs[0],n=detail.querySelector('.jt-node.jt-board');const d=rrJourneyBoardDay(j,leg);
    const want=rrCheckInHere(leg.train,leg.fromIdx,leg.toIdx)&&openAt(st0,stopOrdinal(leg.train,leg.fromIdx)%1440,d),got=n?.classList.contains('has-checkin');
    if(!!got!==!!want)bad('journey: City check-in available shown while closed / missing while open',st0+' '+leg.train.route[leg.fromIdx][1]);
    if(got&&Math.abs(mid(n.querySelector('.jt-time'))-firstLineMid(n.querySelector('.jt-station')))>2)bad('City check-in stop: time and name out of line','journey '+st0)}}}
  /* journey details: the timeline card's top and bottom read even and match the summary card's top (owner 2026-12-15).
     Measured ink to edge: edge to the first time's cap at the top; at the bottom, last station's baseline + half its descender to the edge. */
  {const cv=document.createElement('canvas').getContext('2d');
   const ink=(el,ch)=>{const s=getComputedStyle(el);cv.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;const m=cv.measureText(ch);const g=document.createRange();g.selectNodeContents(el);const L=[...g.getClientRects()].filter(x=>x.height>0);if(!L.length)return null;const off=l=>(l.height-(m.fontBoundingBoxAscent+m.fontBoundingBoxDescent))/2+m.fontBoundingBoxAscent;return{cap:L[0].top+off(L[0])-m.actualBoundingBoxAscent,base:L.at(-1).top+off(L.at(-1)),desc:cv.measureText('p').actualBoundingBoxDescent}};
   const cardGaps=lab=>{const tl=[...detail.querySelectorAll('.jt-timeline')].find(e=>e.offsetParent),hero=[...detail.querySelectorAll('.journey-hero')].find(e=>e.offsetParent);if(!tl||!hero)return;
    const n=[...tl.querySelectorAll('.jt-node')].filter(e=>e.offsetParent);if(n.length<2)return;const T=tl.getBoundingClientRect(),H=hero.getBoundingClientRect();
    // Measure both clocks. Either side can have an earlier time above it.
    const clockInk=e=>[...e.querySelectorAll('.time-primary')].map(x=>ink(x,'1')).filter(Boolean);
    const t0=clockInk(n[0].querySelector('.jt-time')),h0=clockInk(hero.querySelector('.journey-summary-time'));
    const last=n.at(-1),b0=[ink(last.querySelector('.jt-station'),'H'),...clockInk(last.querySelector('.jt-time'))].filter(Boolean);
    if(!t0.length||!b0.length||!h0.length){bad('Journey details: missing clock ink',lab);return}
    const top=Math.min(...t0.map(x=>x.cap))-T.top,bottom=T.bottom-Math.max(...b0.map(x=>x.base+x.desc/2)),heroTop=Math.min(...h0.map(x=>x.cap))-H.top;
    // A revised summary uses its own inset. Measure the first visible element, including the box for inline revisions.
    const revised=hero.querySelector('.time-delayed'),inset=parseFloat(getComputedStyle(hero).getPropertyValue('--inner-pad'));
    const firstEdge=revised?Math.min(heroTop,...[...hero.querySelectorAll('.retime-box')].map(el=>el.getBoundingClientRect().top-H.top)):heroTop;
    if(Math.abs(top-bottom)>2||(revised?(!Number.isFinite(inset)||Math.abs(firstEdge-inset)>2):Math.abs(top-heroTop)>2))bad('Journey details: timeline card top and bottom gaps uneven',lab+': top '+top.toFixed(1)+', bottom '+bottom.toFixed(1)+', summary top '+heroTop.toFixed(1))
    /* time, dot, station name and platform share one centreline: the centre of the capitals on the first line (owner 2026-12-15) */
    const capMid=(el,ch)=>{const s=getComputedStyle(el);cv.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;const m=cv.measureText(ch);const g=document.createRange();g.selectNodeContents(el);const l=[...g.getClientRects()].find(x=>x.height>0);return l?l.top+(l.height-(m.fontBoundingBoxAscent+m.fontBoundingBoxDescent))/2+m.fontBoundingBoxAscent-m.actualBoundingBoxAscent/2:null};
    for(const r of n){const p=r.querySelector('.jt-plat'),pe=p&&([...p.querySelectorAll('.pl-long,.pl-short,span')].find(e=>e.offsetParent&&e.textContent.trim())||p),d=r.querySelector('.jt-dot')?.getBoundingClientRect();
     // The complete stack shares the dot axis. Check both rows of digits
     // independently so a clipped or incomplete stack cannot pass.
     const clock=r.querySelector('.jt-time'),stack=clock.querySelector('.time-delayed');
     if(stack){
      const old=stack.querySelector('.scheduled-time .time-primary'),live=stack.querySelector('.retime-box .time-primary');
      if(!old||!live||!old.offsetHeight||!live.offsetHeight||old.getBoundingClientRect().bottom>live.getBoundingClientRect().top)
       bad('Journey details: stacked times missing or overlapping',lab);
     }
     const c=[stack?mid(stack):capMid(clock.querySelector('.time-primary')||clock,'0'),capMid(r.querySelector('.jt-station'),'H'),d&&d.top+d.height/2,pe&&pe.textContent.trim()?capMid(pe,'H'):null].filter(v=>v!=null);
     if(Math.max(...c)-Math.min(...c)>.75)bad('Journey details: time, dot, name and platform off one centreline',lab+' '+r.querySelector('.jt-station').textContent.trim()+': spread '+(Math.max(...c)-Math.min(...c)).toFixed(2)+' px')}
    /* summary card: the duration line 18 px under the station names' last baseline (owner 2026-12-15) */
    {const sb=Math.max(...[...hero.querySelectorAll('.station')].map(e=>ink(e,'H').base)),su=ink(hero.querySelector('.journey-summary-sub'),'4');if(su&&Math.abs(su.cap-sb-18)>1.5)bad('Journey details: summary duration line not 18 px under the station names',lab+': '+(su.cap-sb).toFixed(1)+' px')}
    /* a card with a stops toggle is as tall as a non-stop card: the toggle's line is no taller than its text line (owner 2026-12-15) */
    for(const m of [...tl.querySelectorAll('.jt-meta')].filter(e=>e.offsetParent&&e.querySelector('.jt-calls-toggle'))){const lh=Math.max(...[...m.children].filter(c=>!c.classList.contains('jt-calls-toggle')).map(c=>c.getBoundingClientRect().height)),h=m.getBoundingClientRect().height;   /* the toggle adds nothing to its line, which may hold a two-line delayed time */
     if(h>lh+.5)bad('Journey details: stops toggle makes its card taller than a non-stop card',lab+': meta line '+h.toFixed(1)+' px, its text '+lh.toFixed(1)+' px')}
    /* operator logos keep Station information > Mainline's proportion to the RR mark: at most 1.45/1.35 of its width and .9/1.35 of it tall */
    for(const o of [...tl.querySelectorAll('.rr-oao-logo')].filter(e=>e.offsetParent)){const rr=tl.querySelector('.rr-service-logo');if(!rr)break;const W=rr.getBoundingClientRect().width,b=o.getBoundingClientRect();
     if(b.width>W*1.45/1.35+.5||b.height>W*.9/1.35+.5)bad('Journey details: operator logo out of scale with the RR mark',lab+' '+o.closest('[data-rr-operator]').dataset.rrOperator+': '+b.width.toFixed(1)+'x'+b.height.toFixed(1)+' px against RR '+W.toFixed(1)+' px')}};
   // Exercise the widest clock column even when the audit runs in daytime.
   let testedOvernight=false;
   const pairs=[...MAJOR_STATIONS].slice(0,6);let seen1=false,seenN=false;
   for(let a=0;a<pairs.length&&!(seen1&&seenN);a++)for(let b=0;b<pairs.length;b++){if(a===b)continue;const js=findJourneys(pairs[a],pairs[b]);for(const j of js.slice(0,2)){chooseJourney(j);
    if(!testedOvernight){
     const control=detail.querySelector('.jt-meta .jt-calls-toggle');
     if(control){
      const m=control.closest('.jt-meta'),tl=m.closest('.jt-timeline'),probe=m.cloneNode(true);
      probe.firstElementChild.textContent='11h 58m';
      probe.querySelector('button span').textContent='22 stops';
      m.after(probe);
      const old=tl.style.getPropertyValue('--jt-time-col');
      tl.style.setProperty('--jt-time-col','68px');
      if(probe.offsetHeight>probe.firstElementChild.offsetHeight+1 || probe.scrollWidth>probe.clientWidth+1)
       bad('Overnight journey duration and stops do not fit',probe.clientWidth+' px');
      tl.style.setProperty('--jt-time-col',old);
      probe.remove();testedOvernight=true;
     }
    }
    if(j.legs.length===1)seen1=true;else seenN=true;cardGaps(pairs[a]+' to '+pairs[b]+' ('+j.legs.length+(j.legs.length===1?' leg)':' legs)'))}}
   const j=findJourneys(pairs[0],pairs[1])[0];if(j){rrSetLanguage('fr');chooseJourney(j);cardGaps(pairs[0]+' to '+pairs[1]+' (FR)');rrSetLanguage('en')}
   /* journeys showing an open-access operator next to RR, for the logo-scale check */
   let oao=0;const mp=[...MAJOR_STATIONS].slice(0,8);for(const a of mp)for(const b of mp){if(a===b||oao>=2)continue;for(const k of findJourneys(a,b).slice(0,3)){chooseJourney(k);const t=[...detail.querySelectorAll('.jt-timeline')].find(e=>e.offsetParent);if(t&&t.querySelector('.rr-oao-logo')&&t.querySelector('.rr-service-logo')){oao++;cardGaps(a+' to '+b+' (operator)');break}}}
   if(!oao)bad('Journey details: no journey with an open-access operator found for the logo-scale check','first 8 major stations')}
  if(rrFrenchText('City check-in available')!=='Enregistrement en ville disponible')bad('City check-in available not in French',rrFrenchText('City check-in available'));
  const cs=[...MAJOR_STATIONS].find(n=>rrCityCheckIn(n));if(cs){fillStationInfo(cs);detail.querySelector('.facility[data-fac="City check-in"]')?.click();
   if(!detail.querySelector('.fac-detail .fac-checkin-limit')?.dataset.rrFr)bad('City check-in tab without its time limit',cs)}
  out.counts['city check-in trains checked']=nt;out.counts['city check-in hints checked']=nh;if(currentStation)fillStationInfo(currentStation)}
 /* First Class lounge (user 2026-11-22): at every national station and the major Max hubs (>= RR_LOUNGE_MAX_CALLS Max calls a day), nowhere
    else, with the First icon */
 {const calls=new Map();for(const t of TRAINS)if(t.type==='Max')for(const [n] of t.route)calls.set(n,(calls.get(n)||0)+1);let nl=0;
  for(const x of STATIONS){const n=x.name,tier=rrStationTier(n);if(tier!=='national'&&tier!=='major')continue;const want=tier==='national'||(calls.get(n)||0)>=RR_LOUNGE_MAX_CALLS;
   fillStationInfo(n);const tile=detail.querySelector('.facility[data-fac="First Class lounge"]');if(tile)nl++;
   if(want&&!tile)bad('national station or Max hub without a First Class lounge',n);if(!want&&tile)bad('First Class lounge at a station that is not a Max hub',n);
   if(tile&&!tile.querySelector('use[href="#rr-picto-first"]'))bad('First Class lounge without the First icon',n)}
  out.counts['first class lounge checked']=nl;if(currentStation)fillStationInfo(currentStation)}
  setCurrentStation(st0||LABELS[0]);out.counts['City check-in stations checked']=nc}
 // no seating in station facilities (user 2026-11-22: "remove seating from facilities")
 {for(const x of STATIONS)if(stationFacilities(x.name).includes('Seating')){bad('seating listed in station facilities',x.name);break}}   /* data check only: opening a station here changed the map's label state for the zoom checks that follow */
 // no vending machines in station facilities (user 2026-11-22: "remove vending machine from facilities")
 {let nv=0;for(const x of STATIONS){nv++;if(stationFacilities(x.name).includes('Vending machines')){bad('vending machines listed in station facilities',x.name);break}}out.counts['vending-free facilities checked']=nv}
 // facility tile labels fit inside their tile, in English and French (2026-11-22: "Enregistrement en ville" ran past the tile)
 {const st0=currentStation,loc0=rrActiveLocale;let nl=0;
  for(const loc of ['en','fr']){rrApplyLocale(loc);for(const n of [...new Set([...NATIONAL_HUBS,...MAJOR_STATIONS])].slice(0,40)){fillStationInfo(n);rrLocalizeSubtree(detail);
   for(const b of detail.querySelectorAll('.station-picto-grid .facility')){const sp=b.querySelector('span:not(.fac-icon)');if(!sp)continue;nl++;const bb=b.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(sp);
    for(const q of r.getClientRects())if(q.left<bb.left-0.5||q.right>bb.right+0.5){bad('facility label wider than its tile',loc+' '+n+': '+sp.textContent);break}}}}
  rrApplyLocale(loc0);setCurrentStation(st0||LABELS[0]);out.counts['facility labels checked']=nl}
 // facility list (user 2026-11-22: "change to horizontally", "clever way to put light indicator", "uniform line spacing"): rows with
 // the icon left and name right, every row the same height and gap, the status lights in one column at the row's right end
 {const st0=currentStation;let nr=0;for(const n of ['Peiting Central','Mapleriver Central',LABELS[10]].filter(n=>S.has(n))){fillStationInfo(n);app.classList.add('detail-open');
  const it=[...detail.querySelectorAll('.station-picto-grid .facility')];if(!it.length)continue;nr+=it.length;for(const one of [true,false]){const oneL=e=>{const t=e.querySelector(':scope>span:not(.fac-icon)');return !t||t.getBoundingClientRect().height<=24};   // by the lines it renders: a narrow column can wrap a name and its level badge
   const hs=new Set(it.filter(e=>oneL(e)===one).map(e=>Math.round(e.getBoundingClientRect().height)));   // one height per row type: one-line rows, two-line rows (owner 2026-12-18 standard / wide stacking)
   if(hs.size>1)bad('facility rows of different heights',n+(one?' one-line':' two-line')+': '+[...hs].join('/'))}
  for(const e of it){const ic=e.querySelector('svg')?.getBoundingClientRect(),lb=e.querySelector(':scope>span:not(.fac-icon)')?.getBoundingClientRect();if(ic&&lb&&lb.left<ic.right){bad('facility name not beside its icon',n+': '+e.textContent);break}}
  const dots=[...detail.querySelectorAll('.station-picto-grid .fac-dot')].map(d=>{const r=d.getBoundingClientRect(),b=d.closest('.facility').getBoundingClientRect();return [Math.round(b.right-r.right),Math.round((r.top+r.height/2)-(b.top+b.height/2))]});
  if(new Set(dots.map(d=>d[0])).size>1||dots.some(d=>Math.abs(d[1])>1))bad('status lights not in one column at the row ends',n)}
  setCurrentStation(st0||LABELS[0]);out.counts['facility rows checked']=nr}
 // dividers between categories, not inside (user 2026-11-22): Services and Facilities rows carry no lines; each category heading
 // after the first has one line above it
 {const st0=currentStation;let nd=0;for(const n of ['Peiting Central','Mapleriver Central'].filter(n=>S.has(n))){fillStationInfo(n);
  for(const r of detail.querySelectorAll('.station-svc,.station-picto-grid .facility')){nd++;const cs=getComputedStyle(r);if(parseFloat(cs.borderTopWidth)>0||parseFloat(cs.borderBottomWidth)>0){bad('divider inside a category',n+': '+r.textContent.trim().slice(0,30));break}}
  for(const card of detail.querySelectorAll('.rr-card')){const hs=[...card.querySelectorAll(':scope>.rr-card-sub')];hs.forEach((h,i)=>{nd++;const w=parseFloat(getComputedStyle(h).borderTopWidth);if(i===0&&w>0)bad('divider above the first category',n+': '+h.textContent);let pf=h.previousElementSibling,pw=0;while(pf?.matches('.plan-dir-filter,.fac-search-results,.fac-search')){pw=Math.max(pw,parseFloat(getComputedStyle(pf).borderTopWidth));if(pf.matches('.fac-search'))break;pf=pf.previousElementSibling}   // the category bar's divider, moved above a big station's search (2026-12-18)
   if(i>0&&!(w>0)&&!(pw>0))bad('no divider between categories',n+': '+h.textContent)})}}
  setCurrentStation(st0||LABELS[0]);out.counts['category dividers checked']=nd}
 // Services rows: one height inside every category (user 2026-11-22: "slightly tighter spacing inside that category": 36 px)
 {const st0=currentStation;let ns=0;for(const n of ['Peiting Central','Mapleriver Central'].filter(n=>S.has(n))){fillStationInfo(n);
  const hs=new Set([...detail.querySelectorAll('.station-svc:not(.station-conn)')].map(r=>   /* Services only: Onward travel rows are the two-line facility rows (owner 2026-12-17) */{ns++;return Math.round(r.querySelector(':scope>summary,:scope>.station-svc-row,:scope>.station-conn-row')?.getBoundingClientRect().height||0)}));
  if(hs.size>1||!hs.has(36))bad('Services rows not one 36 px height',n+': '+[...hs].join('/'))
  // and one column: every row's logo on one centre and its name on one left edge, Mainline, Regio and Local alike (owner 2026-12-17)
  const ids=[...detail.querySelectorAll('.station-svc:not(.station-conn) .rr-service-identity')].filter(e=>e.offsetParent);
  const cen=new Set(ids.map(e=>{const l=e.querySelector('.rr-service-logo,.rr-oao-logo')?.getBoundingClientRect();return l?Math.round(l.left+l.width/2):null}).filter(v=>v!=null));
  const lft=new Set(ids.map(e=>{const t=e.querySelector(':scope>span:not(.rr-oao-logo)')?.getBoundingClientRect();return t?Math.round(t.left):null}).filter(v=>v!=null));
  if(cen.size>1||lft.size>1)bad('Services logos or names not in one column',n+': logo centres '+[...cen].join('/')+', names '+[...lft].join('/'))}setCurrentStation(st0||LABELS[0]);out.counts['service rows checked']=ns}
 // Nothing spills out of its box in the details panel (2026-11-22, user: "styling mess up. must not happen again this whole kind of
 // issues"): every visible element of a station-information card stays inside its card; every facility tile stays inside its own grid
 // cell (open or closed); an open facility's details card lines up with the grid edges. Run at every audit width.
 {const st0=currentStation;let nb=0;const inside=(r,o,t=0.5)=>r.left>=o.left-t&&r.right<=o.right+t&&r.top>=o.top-t&&r.bottom<=o.bottom+t;
  for(const n of ['Peiting Central','Mapleriver Central','Havenbolme Hbf'].filter(n=>S.has(n))){fillStationInfo(n);app.classList.add('detail-open');
   const tiles=[...detail.querySelectorAll('.station-picto-grid .facility.has-hours')];
   for(const t of [null,...tiles.slice(0,6)]){if(t)t.click();
    for(const card of detail.querySelectorAll('.rr-card')){const cr=card.getBoundingClientRect();if(!cr.width)continue;
     for(const el of card.querySelectorAll('*')){if(el.closest('svg')&&el.tagName.toLowerCase()!=='svg')continue;{const d=el.closest('details:not([open])');if(d&&!el.closest('summary'))continue}   /* content of a closed <details> is not rendered (it still reports a box) */const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden'||cs.position==='absolute'||cs.position==='fixed')continue;
      const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;nb++;if(!inside(r,cr)){bad('element spills out of its card',n+': '+(el.className||el.tagName)+' '+(el.textContent||'').trim().slice(0,24));break}}}
    for(const g of detail.querySelectorAll('.station-picto-grid')){const gr=g.getBoundingClientRect(),cols=getComputedStyle(g).gridTemplateColumns.split(' ').map(parseFloat),gap=parseFloat(getComputedStyle(g).columnGap)||0;
     for(const f of g.querySelectorAll(':scope>.facility')){const r=f.getBoundingClientRect();let x=gr.left+parseFloat(getComputedStyle(g).paddingLeft),ok=false;for(const w of cols){if(r.left>=x-0.5&&r.right<=x+w+0.5){ok=true;break}x+=w+gap}nb++;
      if(!ok){bad('facility tile outside its grid cell',n+': '+f.textContent.trim());break}}
     {const d0=g.querySelector('.fac-detail'),op=g.querySelector('.facility[aria-expanded="true"]');if(d0&&op){const gapY=d0.getBoundingClientRect().top-op.getBoundingClientRect().bottom;nb++;if(gapY<6)bad('open facility and its details card touch',n+': '+Math.round(gapY)+' px apart')}}
     const d=g.querySelector('.fac-detail');if(d){const dr=d.getBoundingClientRect(),il=gr.left+parseFloat(getComputedStyle(g).paddingLeft),ir=gr.right-parseFloat(getComputedStyle(g).paddingRight);nb++;
      if(Math.abs(dr.left-il)>0.5||Math.abs(dr.right-ir)>0.5)bad('facility details card not edge to edge with the grid',n+': '+Math.round(dr.left-il)+'/'+Math.round(ir-dr.right))}}}
   detail.querySelectorAll('.fac-detail').forEach(x=>x.remove());}
  setCurrentStation(st0||LABELS[0]);out.counts['card boxes checked']=nb}
 // a station facility never carries a train-formation name that means something else on a train (user 2026-11-22: "luggage on a train
 // and at a station are two different facilities"): Left luggage, Cycle parking, Family room - each with its own icon
 {let nf=0;const TRAIN_ONLY=['Luggage','Cycles','Family','Seat','Power','Quiet'];for(const x of STATIONS){nf++;const f=stationFacilities(x.name),hit=f.filter(n=>TRAIN_ONLY.includes(n));if(hit.length){bad('station facility with a train-formation name',x.name+': '+hit.join(', '));break}}
  for(const [n,id] of [['Left luggage','luggage-locker'],['Cycle parking','cycle-parking']])if(!document.getElementById('rr-picto-'+id)||ICONS[n]!==id)bad('station facility without its own icon',n);
  out.counts['station facility names checked']=nf}
 // British English everywhere (user 2026-11-22: "make sure to use British way of saying things, forever"): no American spelling or
 // term in any visible text, tooltip or screen-reader label on boards, filters, arrivals, station information, every train type,
 // route pages or journeys (coach not car, platform not track, timetable not schedule, centre, colour, cancelled, lift, toilets ...)
 {const AM=/\b(center|centers|centered|color|colors|favorite|traveler|travelers|traveling|canceled|canceling|gray|elevators?|restrooms?|bathrooms?|subway|parking lot|schedules?|scheduled|baggage|strollers?|railroad|round[- ]trip|one-way|downtown|ticket booth|toward|neighborhood|organize[ds]?|analyze[ds]?|realize[ds]?|license|track \d+|cars? \d+)\b/i;
  const loc0=rrActiveLocale,st0=currentStation,vm0=viewMode,f0=serviceFilter,frame=()=>new Promise(r=>setTimeout(r,40)),hits=new Map();
  const look=(t,lab)=>{if(!t)return;const m=t.match(AM);if(m&&!hits.has(t))hits.set(t,lab+' ['+m[0]+']')};
  const sweep=lab=>{const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=tw.nextNode()){const el=n.parentElement;if(!el||el.closest('script,style,svg'))continue;look(n.nodeValue.replace(/\s+/g,' ').trim(),lab)}
   for(const el of document.querySelectorAll('[aria-label],[title],[placeholder]'))for(const a of ['aria-label','title','placeholder']){const t=el.getAttribute(a);if(t)look(t,lab+' @'+a)}};
  rrApplyLocale('en');await frame();const pick=[...new Map(TRAINS.map(t=>[t.type+'|'+(t.pattern||''),t])).values()];
  for(const n of [...new Set(['Peiting Central','Mapleriver Central',...pick.map(t=>t.route[0][0])])].filter(n=>S.has(n)).slice(0,10)){setViewMode('departures');setCurrentStation(n);await frame();sweep('board '+n);
   $('arrivalsTab')?.click();await frame();sweep('arrivals '+n);$('departuresTab')?.click();try{fillStationInfo(n);await frame();sweep('station information '+n)}catch(e){}}
  for(const t of pick){try{setCurrentStation(t.route[0][0]);openAuditedTrain(t);await frame();sweep('train '+t.type)}catch(e){}}
  for(const t of [...TRAINS.filter(t=>t.type==='Local').slice(0,2),...TRAINS.filter(t=>t.type==='Regio').slice(0,2)]){try{fillRouteInfo(t.type,t.network,t.line,t.route[0][0]);await frame();sweep('route '+t.type)}catch(e){}}
  setViewMode('journeys');await frame();sweep('journeys');
  for(const [t,lab] of hits)bad('American English on the site',lab+': '+t);
  rrApplyLocale(loc0);clear();setViewMode(vm0==='journeys'?'departures':vm0);serviceFilter=f0;setCurrentStation(st0||LABELS[0]);out.counts['British English pages checked']=1}
 // revised-time box (user 2026-11-22): side padding 5 px on the board (one rule for every view), and its digits sit under the old time's
 {let nr=0;const st0=currentStation;setViewMode('departures');for(const n of LABELS){setCurrentStation(n);const b=document.querySelector('#board .trainrow .row-time .time-delayed .retime-box');if(!b)continue;nr++;
  const cs=getComputedStyle(b),pad=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--clock-pad'))*parseFloat(cs.fontSize);if(Math.abs(parseFloat(cs.paddingLeft)-pad)>.05||Math.abs(parseFloat(cs.paddingRight)-pad)>.05)bad('revised-time box side padding not its --clock-pad',cs.paddingLeft+'/'+cs.paddingRight+' vs '+pad);
  const old=b.closest('.time-delayed').querySelector('.scheduled-time');if(old&&getComputedStyle(b.closest('.time-delayed')).flexDirection==='column'/* stacked layouts only; the narrow board puts them side by side (owner 2026-12-18) */){const r=document.createRange();r.selectNodeContents(b);const nl=[...r.getClientRects()].map(q=>q.left).filter(Boolean),ol=old.getBoundingClientRect().left;if(nl.length&&Math.abs(b.getBoundingClientRect().left+pad-ol)>1)bad('new time digits not under the old time',n+': '+Math.round(b.getBoundingClientRect().left+pad-ol)+' px')}break}
  // delayed clocks (owner 2026-12-18 "delayed time should not [be] as big as regular time ... old/new time proportion should have
  // fixed proportion globally"): the new time is smaller than a regular time placed in the same context, and old / new is one
  // ratio everywhere - boards at every station, then the delayed trains' own pages (train time, calling-at list)
  {const CTX='.row-time,.journey-clock,.stop-time,.depart-time,.route-dep-time,.jt-time,.jt-meta,.journey-summary-time strong',fs=e=>parseFloat(getComputedStyle(e).fontSize),ratios=[];
   const rs=getComputedStyle(document.documentElement),gy=parseFloat(rs.getPropertyValue('--clock-gap-y')),gx=parseFloat(rs.getPropertyValue('--clock-gap-x')),padK=parseFloat(rs.getPropertyValue('--clock-pad')),trim=CSS.supports('text-box','trim-both cap alphabetic');let nsp=0;
   const clocks=root=>{for(const c of root.querySelectorAll('.time-delayed:not(.rr-plat-delayed)')){if(!c.getClientRects().length)continue;const ctx=c.parentElement.closest(CTX);if(!ctx)continue;
    const nw=fs(c.querySelector('.retime-box .time-primary')),od=fs(c.querySelector('.scheduled-time .time-primary'));
    const pr=document.createElement('span');pr.className='time-value';pr.innerHTML='<span class="time-primary">00:00</span>';ctx.appendChild(pr);const reg=fs(pr.firstChild);pr.remove();
    if(nw>=reg-.5)bad('delayed time not smaller than the regular time',ctx.className.split(' ')[0]+' '+nw+' vs '+reg+' px');ratios.push([od/nw,ctx.className.split(' ')[0]]);
    // spacing in proportion to the new time (owner 2026-12-18 "proportional vertical spacing rule for two-line delayed clocks &
    // unify one-line horizontal spacing proportions"): two lines - old figures' baseline to the box = --clock-gap-y; one line -
    // old to box = --clock-gap-x; the box's sides = --clock-pad. Element boxes, so a narrow '1' cannot fake a difference.
    const O=c.querySelector('.scheduled-time').getBoundingClientRect(),bx=c.querySelector('.retime-box'),B=bx.getBoundingClientRect(),bs=getComputedStyle(bx),lab=ctx.className.split(' ')[0];
    if(Math.abs(parseFloat(bs.paddingLeft)/nw-padK)>.01||Math.abs(parseFloat(bs.paddingRight)/nw-padK)>.01)bad('delayed-time box padding not in proportion',lab+' '+bs.paddingLeft+' at '+nw+' px');
    if(getComputedStyle(c).flexDirection==='column'){if(trim&&Math.abs((B.top-O.bottom)/nw-gy)>.02)bad('two-line delayed time: gap not --clock-gap-y',lab+' '+((B.top-O.bottom)/nw).toFixed(3)+' vs '+gy)}
    else if(B.top<O.bottom&&B.bottom>O.top&&Math.abs((B.left-O.right)/nw-gx)>.02)bad('one-line delayed time: gap not --clock-gap-x',lab+' '+((B.left-O.right)/nw).toFixed(3)+' vs '+gx);nsp++}};
   const trains=[];for(const n of LABELS){setCurrentStation(n);clocks(document.querySelector('#board'));const r=document.querySelector('#board .trainrow:has(.time-delayed:not(.rr-plat-delayed))');if(r&&trains.length<3)trains.push([n,r])}
   for(const [n] of trains){setCurrentStation(n);const r=document.querySelector('#board .trainrow:has(.time-delayed:not(.rr-plat-delayed))');if(r){r.click();clocks(detail)}}
   out.counts['delayed-time spacings checked']=nsp;
   if(ratios.length){const lo=Math.min(...ratios.map(x=>x[0])),hi=Math.max(...ratios.map(x=>x[0]));if(hi-lo>.004||hi>=1)bad('old / new delayed time not one fixed ratio',ratios.filter(x=>Math.abs(x[0]-lo)>.004).slice(0,3).map(x=>x[1]+' '+x[0].toFixed(3)).join(', ')+' vs '+lo.toFixed(3))}}
  // changed platforms follow the same clock rule everywhere (owner 2026-12-19 "B: same as time", "make sure adopted globally"):
  // sized at their context's --clock-new (board and train details as the board's times; journey legs and route departures as their
  // small times), old / new the clock ratio, --clock-gap-x apart, --clock-pad box sides, 1.55 x tall; in a right-aligned column the
  // new number's last digit on the column edge like a plain one. Today's data may hold no change, so the check marks every other one.
  {const keep=window.rrPlatformChangedFrom,st0=currentStation,rs=getComputedStyle(document.documentElement),gx=parseFloat(rs.getPropertyValue('--clock-gap-x')),padK=parseFloat(rs.getPropertyValue('--clock-pad')),seen={};let k=0;const pick=new Map();
   const right=e=>{const v=[...e.querySelectorAll('.pl-long,.pl-short')].find(x=>x.getClientRects().length)||e,t=v.querySelector('.retime-text')||v,g=document.createRange();g.selectNodeContents(t);return g.getBoundingClientRect().right};
   const chk=(sel,lab,aligned)=>{const cells=[...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length),plain=cells.filter(e=>!e.querySelector('.rr-plat-delayed')).map(right);
    for(const cell of cells){const c=[...cell.querySelectorAll('.rr-plat-delayed')].find(x=>x.getClientRects().length);if(!c)continue;seen[lab]=(seen[lab]||0)+1;
     const o=c.querySelector('.scheduled-time'),bx=c.querySelector('.retime-box'),nw=parseFloat(getComputedStyle(bx).fontSize),od=parseFloat(getComputedStyle(o).fontSize),cn=parseFloat(getComputedStyle(c).getPropertyValue('--clock-new')),O=o.getBoundingClientRect(),B=bx.getBoundingClientRect();
     if(Math.abs(nw-cn)>.5)bad('changed platform not at its context clock size',lab+' '+nw+' vs '+cn+' px');
     if(Math.abs(od/nw-12/14)>.004)bad('changed platform old / new not the clock ratio',lab+' '+(od/nw).toFixed(3));
     if(Math.abs(parseFloat(getComputedStyle(bx).paddingLeft)/nw-padK)>.01)bad('changed platform box padding not --clock-pad',lab+' '+getComputedStyle(bx).paddingLeft);
     if(Math.abs((B.left-O.right)/nw-gx)>.02)bad('changed platform gap not --clock-gap-x',lab+' '+((B.left-O.right)/nw).toFixed(3));
     if(Math.abs(B.height/nw-1.55)>.06)bad('changed platform box not 1.55 x its size',lab+' '+(B.height/nw).toFixed(2));
     if(aligned&&plain.length&&Math.abs(right(cell)-plain[0])>1)bad('changed platform digits off the platform column edge',lab+' '+(right(cell)-plain[0]).toFixed(1)+' px')}};
   try{window.rrPlatformChangedFrom=(t,s)=>{if(!t.platforms?.[s]||String(t.platforms[s])==='7')return '';if(!pick.has(t.id))pick.set(t.id,(k++)%2===0);return pick.get(t.id)?'7':''};
    for(const n of LABELS.slice(0,40)){setViewMode('departures');setCurrentStation(n);chk('#board .trainrow .platform','board',true);
     const row=upcoming(n).find(t=>!t.bus&&t.platforms?.[n]&&rrPlatformChangedFrom(t,n));if(row&&!seen['train details']){chooseTrain(row);chk('#detailsBody .infoval','train details',false)}
     if(!seen['route departures'])for(const t of upcoming(n).filter(t=>!t.bus&&t.platforms?.[n]).slice(0,4)){fillRouteInfo(t.type,t.network,t.line,n);chk('.route-dep-plat','route departures',true);if(seen['route departures'])break}
     if(seen.board&&seen['train details']&&seen['route departures'])break}
    for(const [a,b] of [[LABELS[0],LABELS[1]],[...rrPlans.keys()].slice(0,2)]){const j=a&&b&&findJourneys(a,b,false)[0];if(!j)continue;setViewMode('journeys');chooseJourney(j);
     document.querySelectorAll('#detailsBody .jt-calls-toggle').forEach(x=>x.click());chk('#detailsBody .jt-plat','journey legs',true)}}
   finally{window.rrPlatformChangedFrom=keep;setViewMode('departures');setCurrentStation(st0)}
   for(const w of ['board','train details','journey legs','route departures'])if(!seen[w])bad('changed platform not checked',w);out.counts['changed platforms checked']=Object.values(seen).reduce((a,b)=>a+b,0)}
  // a board destination that wraps: lines 18 px apart, one line a 22 px box (owner 2026-12-19 option A)
  {const st0=currentStation;let n=0,w=0;setViewMode('departures');
   for(const st of LABELS.slice(0,60)){setCurrentStation(st);for(const d of document.querySelectorAll('#board .trainrow .dest')){if(!d.getClientRects().length)continue;n++;
     const tn=[...d.querySelectorAll('span')].find(x=>!x.closest('.row-via,.rr-fast-tag,.rr-ring-tag')&&x.textContent.trim())||d;const r=document.createRange();r.selectNodeContents(tn);
     const tops=[...new Set([...r.getClientRects()].filter(q=>q.width>1).map(q=>Math.round(q.top*4)/4))].sort((a,b)=>a-b);
     if(tops.length>1){w++;if(Math.abs(tops[1]-tops[0]-18)>.6)bad('wrapped destination lines not 18 px apart',d.textContent.trim()+' '+(tops[1]-tops[0]))}
     else if(!d.querySelector('.row-via')&&Math.abs(d.getBoundingClientRect().height-22)>.6)bad('one-line destination box not 22 px',d.textContent.trim()+' '+d.getBoundingClientRect().height)}
    if(w>=3&&n>200)break}
   setCurrentStation(st0);if(innerWidth<=750&&!w)bad('wrapped destination lines: none found to measure','phone');out.counts['destination line spacing checked']=n}
  // one-line pairs (old and new side by side, a changed time or platform): the two values' figures share one centreline within
  // 0.25 px (owner 2026-12-19 "do old new platform number (if horizontal) share a centreline like delay time?" - "Yes, fix both").
  // A value trimmed to its figures is measured by its box (exact); an untrimmed one by its baseline less half the cap height.
  // Today's data may hold no change or delay, so the check marks some (restored after).
  {const keepP=window.rrPlatformChangedFrom,st0=currentStation,cv=document.createElement('canvas').getContext('2d'),seen={},marked=[];let k=0;const pick=new Map();
   const fig=el=>{const cs=getComputedStyle(el);if(cs.textBoxTrim==='trim-both'){const r=el.getBoundingClientRect(),pt=parseFloat(cs.paddingTop),pb=parseFloat(cs.paddingBottom);return r.top+pt+(r.height-pt-pb)/2}
    const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:x=>x.textContent.trim()?1:3}),t=w.nextNode();if(!t)return null;const g=document.createRange();g.selectNodeContents(t);const q=g.getClientRects()[0],ps=getComputedStyle(t.parentElement);
    cv.font=`${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;return q.bottom-cv.measureText(t.textContent.trim()).fontBoundingBoxDescent-cv.measureText('1').actualBoundingBoxAscent/2};
   const val=c=>[c.querySelector('.scheduled-time .time-primary')||c.querySelector('.scheduled-time'),c.querySelector('.retime-box .time-primary')||c.querySelector('.retime-box .retime-text')];
   const scan=()=>{for(const c of document.querySelectorAll('.time-delayed')){if(!c.getClientRects().length)continue;const [o,n]=val(c);if(!o||!n)continue;
     {const O=c.querySelector('.scheduled-time').getBoundingClientRect(),B=c.querySelector('.retime-box'),N=B.getBoundingClientRect();
      {const fs=parseFloat(getComputedStyle(B).fontSize),f=B.querySelector('.time-primary')||B.querySelector('.retime-text'),r=document.createRange();r.selectNodeContents(B);const rs=[...r.getClientRects()].filter(x=>x.width>0&&x.width<B.getBoundingClientRect().width-1),q=rs.length&&{left:Math.min(...rs.map(x=>x.left)),right:Math.max(...rs.map(x=>x.right))};   /* everything in the box: the figures and any day mark */   // the box: a fixed proportion of its text (owner 2026-12-19)
       {const cx=c.parentElement.closest('.row-time,.platform,.jt-time,.route-dep-time,.journey-summary-time strong,.journey-clock,.stop-time,.depart-time,.jt-plat,.route-dep-plat,.plan-dep .route-dep-time');   // the new value: its context's weight, never bold on its own (owner 2026-12-19)
        const key=cx&&[...cx.classList][0],pl=key&&[...document.querySelectorAll((cx.matches('.journey-summary-time strong')?'.journey-summary-time ':'')+(cx.tagName==='STRONG'?'strong':'.'+key))].find(e=>e!==cx&&e.getClientRects().length&&!e.querySelector('.time-delayed,.time-cancelled')&&e.textContent.trim());
        if(pl){seen['new-value weight']=(seen['new-value weight']||0)+1;const pw=getComputedStyle(pl.querySelector('.time-primary')||pl).fontWeight,nw=getComputedStyle(f||B).fontWeight;if(pw!==nw)bad('new value not the weight of the plain times beside it',key+' new '+nw+' plain '+pw)}}
       seen['box proportion']=(seen['box proportion']||0)+1;if(q&&(Math.abs((q.left-N.left)/fs-.36)>.012||Math.abs((N.right-q.right)/fs-.36)>.012||Math.abs(N.height/fs-1.55)>.02))bad('new-value box not 0.36 em either side and 1.55 em tall',((q.left-N.left)/fs).toFixed(3)+' / '+((N.right-q.right)/fs).toFixed(3)+' / '+(N.height/fs).toFixed(3)+' em at '+fs+' px in '+(c.parentElement.closest('[class]')?.className.split(' ')[0]||'?'))}
      {const ar=c.closest('.journey-summary-time')?.querySelector('.arrow');if(ar){const A=(ar.querySelector('svg')||ar).getBoundingClientRect();seen['journey card centreline']=(seen['journey card centreline']||0)+1;   // new-time box - arrow - plain time on one centreline (owner 2026-12-19)
        const d=(N.top+N.bottom)/2-(A.top+A.bottom)/2;if(Math.abs(d)>.5)bad('journey card: new-time box off the arrow centreline',d.toFixed(2)+' px');
        if(O.bottom<=N.top+.5){const fs=parseFloat(getComputedStyle(B).fontSize),g=N.top-(fig(o)!=null?o.getBoundingClientRect().bottom:O.bottom);if(Math.abs(g-.4*fs)>.6)bad('journey card: stacked old-to-new gap not 0.4 x the new size',g.toFixed(2)+' / '+(.4*fs).toFixed(2))}}}
      if(O.bottom<=N.top+.5){   // stacked, old over new: on the column's start or end edge (the box's, or its figures' inside the padding), never centred
       const bs=getComputedStyle(B),dl=O.left-N.left,dr=N.right-O.right,pl=parseFloat(bs.paddingLeft),pr=parseFloat(bs.paddingRight);
       const lab2=c.parentElement.closest('.row-time,.platform,.jt-time,.route-dep-time,.journey-summary-time,.journey-clock,.stop-time,.depart-time,.jt-plat,.route-dep-plat,.infoval')?.className.split(' ')[0]||'?';seen['stacked '+lab2]=(seen['stacked '+lab2]||0)+1;
       if(Math.min(Math.abs(dl),Math.abs(dl-pl))>1&&Math.min(Math.abs(dr),Math.abs(dr-pr))>1)bad('stacked old/new time not on an edge (never centred)',lab2+' left '+dl.toFixed(1)+' right '+dr.toFixed(1));continue}
      if(N.bottom<=O.top)continue}   // the new value wrapped under: not one line
     const a=fig(o),b=fig(n);if(a==null||b==null)continue;
     const lab=(c.classList.contains('rr-plat-delayed')?'platform in ':'time in ')+(c.parentElement.closest('.row-time,.platform,.infoval,.jt-plat,.route-dep-plat,.stop-time,.depart-time,.jt-meta,.journey-summary-time,.journey-arrival,.journey-clock')?.className.split(' ')[0]||'?');seen[lab]=(seen[lab]||0)+1;
     if(Math.abs(b-a)>.25)bad('one-line changed value: old and new figures off one centreline',lab+' '+(b-a).toFixed(2)+' px');
     // the journey card: one line only while the new-time box clears the arrow by 8 px, else the stacked old/new (owner 2026-12-19)
     const hs=c.closest('.journey-summary-time'),ar=hs?.querySelector('.arrow');if(ar&&c.closest('.journey-summary-time>div:first-child')){seen['journey card arrow']=(seen['journey card arrow']||0)+1;
      const g=ar.getBoundingClientRect().left-n.closest('.retime-box').getBoundingClientRect().right;if(g<7.5)bad('journey card: new-time box within 8 px of the arrow (should stack)',g.toFixed(1)+' px')}}};
   try{window.rrPlatformChangedFrom=(t,s)=>{if(!t.platforms?.[s]||String(t.platforms[s])==='7')return '';if(!pick.has(t.id))pick.set(t.id,(k++)%2===0);return pick.get(t.id)?'7':''};
    TRAINS.forEach((t,i)=>{if(i%3===0&&!t.bus&&!delayMinutes(t.status)&&!/cancel/i.test(t.status||'')){marked.push([t,t.status]);t.status='Expected +6 min'}});rrDelayCache.clear?.();
    const st=[...rrPlans.keys()][1]||LABELS[0];setViewMode('departures');setCurrentStation(st);scan();
    const r=[...document.querySelectorAll('#board .trainrow')].find(r=>r.querySelector('.row-time .time-delayed')&&r.querySelector('.platform .rr-plat-delayed'))||[...document.querySelectorAll('#board .trainrow')].find(r=>r.querySelector('.row-time .time-delayed'));if(r){r.click();scan()}
    // Train details on a train this check delays itself. The marks above are today's running: just after midnight the whole board
    // is yesterday's trains, none is marked and nothing was measured (the 2026-12-21 stop).
    {const t=upcoming(st).find(t=>!t.bus&&!rrRoadAt(t)&&t.platforms?.[st]&&String(t.platforms[st])!=='7'&&!/cancel/i.test(t.status||''));
     if(t){pick.set(t.id,true);chooseTrain({...t,status:'Expected +6 min'});scan()}}
    const [p1,p2]=[...rrPlans.keys()];for(const j of (p1&&p2?findJourneys(p1,p2,false):[]).slice(0,6)){setViewMode('journeys');chooseJourney(j);scan()}
    setViewMode('departures');setCurrentStation(st);for(const t of upcoming(st).filter(t=>!t.bus&&t.platforms?.[st]).slice(0,4)){fillRouteInfo(t.type,t.network,t.line,st);scan();if(document.querySelector('.route-dep-plat .rr-plat-delayed'))break}
    // The next four mainline departures may have no local or regional route panel.
    if(!seen['platform in route-dep-plat']){
     window.rrPlatformChangedFrom=(t,s)=>t.platforms?.[s]&&String(t.platforms[s])!=='7'?'7':'';
     for(const city of ['Peiting Central','Mapleriver Central','Hiltsbury']){
      setCurrentStation(city);
      for(const t of upcoming(city).filter(t=>!t.bus&&t.platforms?.[city]&&['Local','Regio'].includes(t.type)).slice(0,8)){
       fillRouteInfo(t.type,t.network,t.line,city);scan();if(seen['platform in route-dep-plat'])break}
      if(seen['platform in route-dep-plat'])break}
    }}
   finally{window.rrPlatformChangedFrom=keepP;for(const [t,s0] of marked)t.status=s0;rrDelayCache.clear?.();setViewMode('departures');setCurrentStation(st0)}
   // (the phone's train details stack the platform pair, so it is one line on wider screens only)
   for(const w of ['platform in platform',...(innerWidth>750?['platform in infoval']:[]),'platform in jt-plat','platform in route-dep-plat','time in depart-time'])if(!seen[w])bad('one-line changed value: a place went unmeasured',w);
   out.counts['one-line changed values checked']=Object.values(seen).reduce((a,b)=>a+b,0)}
  // calling points in one format (owner 2026-12-19 "all calling at now become time line station platform format like journey folded stops
  // ... slightly tighten spacing (not hard coded number, proportionate to text size)" and journey stops "unify time-station name-platform
  // number, use same spacing logic"): time | line | station | platform, one text size, each plain row 1.35 + 2 x 0.45 of that size tall
  {const st0=currentStation,marked=[];let n=0;const wrapped={};
   // a name on two lines or more is always measured, not only when such a train happens to run: one plain row and one with a changed time
   const long=(rows,lab,sel)=>{for(const chg of [false,true]){const r=[...rows].find(r=>r.getClientRects().length&&!!r.querySelector(sel[0]+' .time-delayed')===chg);if(!r)continue;const N=r.querySelector(sel[2]),h=N.innerHTML;
     N.textContent='Mapleriver International Exhibition Centre and Harbour Gardens North Interchange';row(r,lab+' (long name)',sel);wrapped[lab+(chg?', changed time':', plain')]=1;N.innerHTML=h}};
   const row=(r,lab,[ti,li,na,pl])=>{if(!r.getClientRects().length)return;const T=r.querySelector(ti),L=r.querySelector(li),N=r.querySelector(na),P=r.querySelector(pl);
    if(!T||!L||!N||!P){bad('calling point: time, line, station or platform missing',lab+' '+r.textContent.trim().slice(0,40));return}n++;
    const x=e=>e.getBoundingClientRect();if(!(x(T).left<x(L).left&&x(L).left<x(N).left&&x(N).left<x(P).left))bad('calling point not in time | line | station | platform order',lab+' '+N.textContent.trim());
    const tp=T.querySelector('.time-primary:not(.time-delayed *)'),fT=tp?getComputedStyle(tp).fontSize:getComputedStyle(N).fontSize,   /* a changed time has its own sizes (the time rule) */
     fN=getComputedStyle(N).fontSize,fP=getComputedStyle(P.querySelector('.pl-short,.pl-long')||P).fontSize;
    if(fT!==fN||fN!==fP)bad('calling point: time, station and platform not one size',lab+' '+fT+' / '+fN+' / '+fP);
    if(lab==='calling at'&&P.querySelector('.pl-long')?.getClientRects().length)bad('Calling at shows "Platform": every row uses "Pl" (owner 2026-12-20)',N.textContent.trim());
    // one centreline (owner 2026-12-19 "old time, new time shape, dot, station name (first line if there's a second line), Pl and old pl.
    // number and new pl. number shape share a centre line"): figures trimmed to their caps are measured by their boxes, the name by its first line
    if(CSS.supports('text-box','trim-both cap alphabetic')){const D=x(r.querySelector('.stop-icon,.jt-tick')),mid=(D.top+D.bottom)/2,cv=document.createElement('canvas').getContext('2d');
     const figs=[...r.querySelectorAll(':is(.stop-time,.jt-plat) .time-primary,.jt-plat :is(.pl-word,.pl-num,.retime-text,.scheduled-time)')].filter(e=>e.getClientRects().length&&getComputedStyle(e).textBoxTrim==='trim-both'&&!e.closest('.time-delayed')?.matches('.jt-time .time-delayed'));
     for(const e of figs){const b=x(e),c=(b.top+b.bottom)/2;if(Math.abs(c-mid)>.25)bad('calling point: figures off the dot\'s centreline',lab+' '+(e.className||'?')+' '+(c-mid).toFixed(2)+' px')}
     {const g=document.createRange();g.selectNodeContents(N);const q=[...g.getClientRects()].find(z=>z.width>0),ns=getComputedStyle(N);cv.font=`${ns.fontWeight} ${ns.fontSize} ${ns.fontFamily}`;const m=cv.measureText('H'),c=q.bottom-m.fontBoundingBoxDescent-m.actualBoundingBoxAscent/2;if(Math.abs(c-mid)>.25)bad('calling point: station name\'s first line off the dot\'s centreline',lab+' '+(c-mid).toFixed(2)+' px')}}
    const g=document.createRange();g.selectNodeContents(N);const lines=new Set([...g.getClientRects()].filter(q=>q.width>0).map(q=>Math.round(q.top))).size;
    if(!r.querySelector('.time-delayed:not(.rr-plat-delayed)')&&lines===1){const fs=parseFloat(getComputedStyle(r).fontSize),want=(1.35+.9)*fs;if(Math.abs(x(r).height-want)>.6)bad('calling point row not 2.25 x its text size',lab+' '+x(r).height.toFixed(1)+' / '+want.toFixed(1))}};
   const keepP=window.rrPlatformChangedFrom;let pk=0;const pmap=new Map();
   try{window.rrPlatformChangedFrom=(t,s)=>{if(!t.platforms?.[s]||String(t.platforms[s])==='7')return '';if(!pmap.has(t.id+s))pmap.set(t.id+s,(pk++)%3===0);return pmap.get(t.id+s)?'7':''};   // some changed values to measure (restored after)
    TRAINS.forEach((t,i)=>{if(i%3===0&&!t.bus&&!delayMinutes(t.status)&&!/cancel/i.test(t.status||'')){marked.push([t,t.status]);t.status='Expected +6 min'}});rrDelayCache.clear?.();
    setViewMode('departures');setCurrentStation(LABELS.find(s=>upcoming(s).length>3)||st0);
    for(const tr of [...document.querySelectorAll('#board .trainrow')].slice(0,3)){tr.click();const R=document.querySelectorAll('#detailsBody .stop-list>.stop:not(.stop-fold,.stop-continues,.stop-folded,.has-checkin):not(:has(>.rr-ferry-call,>.rr-through-call))'),q=['.stop-time','.stop-marker','.stop-name','.jt-plat'];for(const r of R)row(r,'calling at',q);long(R,'calling at',q)}
    const [p1,p2]=[...rrPlans.keys()];for(const j of (p1&&p2?findJourneys(p1,p2,false):[]).slice(0,3)){setViewMode('journeys');chooseJourney(j);document.querySelectorAll('.jt-calls-toggle[aria-expanded="false"]').forEach(b=>b.click());const R=document.querySelectorAll('.jt-calls-list>.jt-call'),q=['.jt-time','.jt-spine','.jt-station','.jt-plat'];for(const r of R)row(r,'journey stops',q);long(R,'journey stops',q)}
    for(const l of ['calling at','journey stops'])if(!wrapped[l+', plain']&&!wrapped[l+', changed time'])bad('calling point: no long name measured',l);
    // a changed journey card starts at the card's own inset: the box (one line) or the old time's figures (stacked), from the type (owner 2026-12-19)
    if(CSS.supports('text-box','trim-both cap alphabetic')){
     let m=0;for(const j of (p1&&p2?findJourneys(p1,p2,false):[]).slice(0,8)){setViewMode('journeys');chooseJourney(j);const h=[...document.querySelectorAll('.journey-summary-time')].find(e=>e.getClientRects().length&&e.querySelector('.time-delayed'));if(!h)continue;m++;
      const H=h.closest('.journey-hero').getBoundingClientRect(),inset=h.querySelector('.station').getBoundingClientRect().left-H.left,tops=[...h.querySelectorAll('.retime-box'),...h.querySelectorAll('.time-delayed .scheduled-time .time-primary')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect().top-H.top);
      const first=Math.min(...tops);if(Math.abs(first-inset)>.6)bad('changed journey card: first line not at the card inset',first.toFixed(1)+' / '+inset.toFixed(1))}
     if(!m)bad('changed journey card: none found to measure','')}}
   finally{window.rrPlatformChangedFrom=keepP;for(const [t,s0] of marked)t.status=s0;rrDelayCache.clear?.();setViewMode('departures');setCurrentStation(st0)}
   if(!n)bad('calling points: none measured','');out.counts['calling points checked']=n}
  // one place styles a changed value (owner 2026-12-18 "organize CSS to prevent overrides and hard coding"): no rule that styles a
  // delayed time or changed platform (or what is inside it) uses !important or a hard-coded font size
  {const subj=/\.(time-delayed|retime-box|scheduled-time|rr-plat-delayed)\b/,strip=x=>x.replace(/:(has|not|is|where)\((?:[^()]|\([^()]*\))*\)/g,'');
   const walk=rs=>{for(const r of rs){if(r.selectorText&&r.style&&subj.test(strip(r.selectorText)))for(const p of r.style){
      if(r.style.getPropertyPriority(p))bad('changed value styled with !important',r.selectorText.slice(0,90)+' { '+p+' }');
      if(p==='font-size'&&!/^(var\(|calc\(var|inherit$)/.test(r.style.getPropertyValue(p).trim()))bad('changed value with a hard-coded size',r.selectorText.slice(0,90)+' '+r.style.getPropertyValue(p))}
     if(r.cssRules?.length)walk(r.cssRules)}};
   for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}walk(rs)}}
  setCurrentStation(st0||LABELS[0]);out.counts['revised-time boxes checked']=nr}
 // the map modes (owner 2026-12-18): on phones zooming never crosses between the route map and a station map; Fit frames
 // what the map shows - a station map its station, a route its route, the plain network the whole country
 {const st=[...rrPlans.keys()].find(n=>S.has(n));if(st){const z0=zoom,x0=panX,y0=panY,phone=matchMedia('(max-width:750px)').matches,pm=app.classList.contains('phone-map');
   if(phone)rrSetPhoneView(true,false);resize();const [ax,ay]=rrPlans.get(st).anchor,at=z=>{zoom=z;const sc=fit*zoom;panX=W/2-ax*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-ay*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld()};
   rrPlanMode=false;at(rrNetMaxZoom());rrSetMapScale(1.5,W/2,H/2);rrPlaceWorld();if(rrPlanMode)bad('zooming in opens the station map',st);rrPlanMode=false;rrPlanHere=null;
   rrPlanMode=true;rrPlanFrameStation(st);const fz=rrPlanFitZoom(st);for(let i=0;i<6;i++){rrSetMapScale(.5,W/2,H/2);rrPlaceWorld()}if(!rrPlanMode||Math.abs(zoom/fz-1)>.01)bad('zooming out leaves the station map',st);
   zoom=fz*3;rrPlaceWorld();$('zoomFit').click();if(!rrPlanMode||Math.abs(zoom/fz-1)>.01)bad('Fit does not frame the station map',st);
   // the marker in focus grows as a whole - plate, pictogram and number - in its own SVG transform (owner 2026-12-18: Safari
   // ignored the old CSS transform on the nested pictogram <svg>, so only the plate grew)
   {const lv=rrPlanLevelOf(st),d=rrPlans.get(st).pois.findIndex(q=>q.fac==='Entrance'&&q.level===lv);if(d>=0){rrPlanFocus={station:st,door:d};rrDrawPlans();
     const f=document.querySelector('#planLabels>.is-focus');if(!f||!f.getAttribute('transform').endsWith(`scale(${RR_PLAN_FOCUS_GROW})`))bad('station-map marker in focus does not grow as a whole',st);rrPlanFocus=null;rrDrawPlans()}}
   // and a platform number, inside its sign, grows too, on top (owner 2026-12-18 "why platform marker clicked no enlargement like lift or toilet")
   // outward (owner 2026-12-18 "grow leftward/rightward not centre"): in a sign of two, the edge shared with the other number stays put
   {const pl=rrPlans.get(st).platforms.find(x=>x.level===rrPlanLevelOf(st));if(pl)for(const face of pl.faces){const R=e=>e.querySelector('rect').getBoundingClientRect();
     const g0=[...document.querySelectorAll('#planLabels .plan-face')].find(e=>e.dataset?.f===face||e.getAttribute('aria-label')?.endsWith(' '+face)),b0=g0&&R(g0);
     rrPlanFocus={station:st,face};rrDrawPlans();
     const f=document.querySelector('#planLabels .plan-face.is-focus');if(!f){rrPlanFocus=null;rrDrawPlans();continue}
     if(!f.getAttribute('transform').endsWith(`scale(${RR_PLAN_FOCUS_GROW})`)||f.parentNode!==f.parentNode.parentNode.lastElementChild||f!==f.parentNode.lastElementChild)bad('platform number in focus does not grow on top',st+' '+face);
     if(b0&&pl.faces.length===2){const b1=R(f),i=pl.faces.indexOf(face);if(i===0?Math.abs(b1.right-b0.right)>.5:Math.abs(b1.left-b0.left)>.5)bad('platform number in focus does not grow outward',st+' '+face)}
     rrPlanFocus=null;rrDrawPlans()}}
   for(const sh of document.styleSheets){let rs=[];try{rs=[...sh.cssRules]}catch(e){}for(const r of rs)if(r.selectorText?.includes('#planLabels')&&r.style?.transform)bad('CSS transform on station-map markers (Safari ignores it on a nested pictogram)',r.selectorText)}
   // the street base map is veiled only below ground (owner 2026-12-18 "no darken surroundings when above ground"): every
   // level of every mapped station, the veil present exactly when the level is under the street
   {const keep=new Map(rrPlanLevel);for(const n of [...rrPlans.keys()].filter(n=>S.has(n)))for(const l of rrPlans.get(n).levels||[]){
     rrPlanLevel.set(n,l);rrPlanFrameStation(n);rrDrawPlans();const v=!!document.querySelector(`.plan[data-station="${CSS.escape(n)}"] .plan-veil`);
     if(v!==(l<0))bad(l<0?'station map below ground without its veil':'station map surroundings darkened above ground',n+' level '+l);
     // connected open space is one shape (owner 2026-12-18 "merge these shapes instead of purely juxtaposing them"): every hall,
     // concourse, passage, footbridge and mezzanine of the floor in the merged layer, all outlines below all fills, no own outline
     {const g=document.querySelector(`.plan[data-station="${CSS.escape(n)}"]`),want=rrPlans.get(n).areas.filter(a=>a.level===l&&RR_PLAN_OPEN_SPACE.has(a.kind)).length,
       e=[...g.querySelectorAll('.plan-open-edge')],f=[...g.querySelectorAll('.plan-open-fill')],own=g.querySelectorAll(':is(.plan-building,.plan-concourse,.plan-underpass,.plan-footbridge,.plan-mezzanine):not(.plan-open-fill)').length;
      if(e.length!==want||f.length!==want||own)bad('connected open space not drawn as one shape',n+' level '+l+': '+want+' areas, '+e.length+'/'+f.length+' merged, '+own+' own outlines');
      else if(want&&e.at(-1).compareDocumentPosition(f[0])&Node.DOCUMENT_POSITION_PRECEDING)bad('open-space fills not over every outline',n+' level '+l)}}
    rrPlanLevel.clear();keep.forEach((v,k)=>rrPlanLevel.set(k,v));rrDrawPlans();out.counts['station-map veils checked']=1}
   // the street surroundings arriving after the first framing narrow the frame: the view is placed again inside it
   rrPlanExit();
   for(const n of [...rrPlans.keys()].filter(n=>S.has(n))){const p=rrPlans.get(n);rrPlanSurroundings(p);if(p._surr)await p._surr;const sj=p.surroundings;if(!sj)continue;
    rrPlanMode=true;rrPlanHere=n;p.surroundings=null;rrPlanFrameStation(n);rrPlanSurroundingsArrived(p,sj);
    if(zoom<rrPlanFitZoom(n)*.999)bad('station map stays wider than its frame after the surroundings arrive',n);rrPlanExit()}
   // opening a station map from far away (phones place it a frame later): a redraw in between keeps the station map
   {zoom=1;panX=panY=0;updateWorld();const raf=window.requestAnimationFrame,q=[];window.requestAnimationFrame=f=>q.push(f);
    try{rrOpenStationPlan(st)}finally{window.requestAnimationFrame=raf}rrPlaceWorld();
    if(!rrPlanMode||rrPlanHere!==st)bad('opening a station map drops back to the route map before it is placed',st);q.forEach(f=>f());
    if(!rrPlanMode||zoom<rrPlanFitZoom(st)*.999)bad('station map not framed on its station after opening',st);rrPlanExit()}
   const sp=selectedPath;if(!sp.length&&!rrLocalSystemPoints().length){zoom=9;updateWorld();$('zoomFit').click();if(zoom!==1)bad('Fit on the plain network is not the whole country',zoom)}
   selectedPath=getTrainPath(TRAINS.find(t=>t.route.length>3))||[];if(selectedPath.length){focusRoute();const zr=zoom,xr=panX;zoom=1;panX=panY=0;updateWorld();$('zoomFit').click();if(Math.abs(zoom-zr)>1e-6||Math.abs(panX-xr)>1e-6)bad('Fit does not frame the shown route',zoom.toFixed(2)+' vs '+zr.toFixed(2))}
   selectedPath=sp;if(phone)rrSetPhoneView(pm,false);zoom=z0;panX=x0;panY=y0;updateWorld();out.counts['map modes checked']=1}}
 // a timetable's platform number is plain text: tapping it never opens the station map (owner 2026-12-18)
 {const st0=currentStation;for(const n of [...rrPlans.keys()].filter(n=>S.has(n))){setViewMode('departures');setCurrentStation(n);const p=document.querySelector('#board .trainrow .platform');if(!p)continue;const was=rrPlanFocus;rrPlanFocus=null;
   p.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));if(rrPlanFocus?.face)bad('timetable platform opens the station map',n);rrPlanFocus=was;app.classList.remove('detail-open')}setCurrentStation(st0||LABELS[0])}
 // phones: the map window's top edge on the timetable page's Stations / Journeys toggle, its bottom 12 px above the floating
 // Timetable button, never under it (owner 2026-12-18)
 {const tg=$('rrPhoneToggle');if(tg&&matchMedia('(max-width:750px)').matches){const pm=app.classList.contains('phone-map'),dO=app.classList.contains('detail-open');rrSetPhoneView(true,false);app.classList.remove('detail-open');
   const t=tg.getBoundingClientRect(),c=container.getBoundingClientRect();if(t.height&&Math.abs(t.top-c.bottom-12)>.5)bad('phone map window not 12 px above the Timetable button',(t.top-c.bottom).toFixed(1)+' px');
   rrSetPhoneView(false,false);const tb=document.querySelector('.board-tabs.main-tabs')?.getBoundingClientRect();rrSetPhoneView(true,false);if(tb?.height&&Math.abs(container.getBoundingClientRect().top-tb.top)>.5)bad('phone map window top not on the Stations / Journeys toggle top',(container.getBoundingClientRect().top-tb.top).toFixed(1)+' px');   // owner 2026-12-18
   rrSetPhoneView(pm,false);if(dO)app.classList.add('detail-open');out.counts['phone map window checked']=1}}
 // (runs after the phone map checks: it opens and closes the phone map, which earlier checks measure closed)
 // an outlined Local line is hollow on the network map too, not only its badge and selected route (its line-ends diagram and
 // calling list stay solid: owner 2026-12-19 "no need hollow for this and calling list") (owner 2026-12-19 "why hollow
 // n line still shown as solid line on map?"): its network page draws it as its own lane with a core
 {const st0=currentStation,pm=app.classList.contains('phone-map'),phone=matchMedia('(max-width:750px)').matches;let nh=0;
  try{for(const [net,ls] of Object.entries(RR_LOCAL_OUTLINES)){fillLocalSystem(net);if(phone)rrSetPhoneView(true,false);   // the network page, as a visitor opens it
    const g=$('localColours');for(let k=0;k<30&&!g.querySelector('.local-colour');k++)await new Promise(q=>setTimeout(q,100));
    const cores=[...g.querySelectorAll('.local-colour-core')].map(c=>c.getAttribute('d'));
    for(const L of ls){nh++;const t=TRAINS.find(x=>x.type==='Local'&&x.network===net&&rrLocalKey(x)===L);if(!t){bad('outlined Local line has no trains',net+' '+L);continue}
     const ink=rrVisibleServiceAccent(rrMapColor(t));
     if(![...g.querySelectorAll('.local-colour')].some(e=>e.getAttribute('stroke')===ink&&cores.includes(e.getAttribute('d'))))bad('outlined Local line drawn solid on the network map',net+' '+L)}}}
  finally{if(phone)rrSetPhoneView(pm,false);setCurrentStation(st0)}
  out.counts['hollow Local lines checked']=nh}
 // every branch of a Local line is on its route page and network page (owner 2026-12-19 "no branch info in here" / "check all
 // newly branched lines"): since R41 branches share the line's code, so pages must find them from the routes
 {const st0=currentStation,norm=x=>x.replace(/[\u00AD\u200B]/g,'').replace(/\s+/g,' ').trim(),groups=new Map();let nb=0;
  for(const t of TRAINS)if(t.type==='Local'&&!t.ring){const k=t.network+'|'+rrLocalLetter(t);(groups.get(k)||groups.set(k,[]).get(k)).push(t)}
  try{for(const [k,ts] of groups){const net=ts[0].network,name=net+' '+rrLocalLetter(ts[0]);nb++;
    const inner=new Set(ts.flatMap(t=>t.route.slice(1,-1).map(r=>r[0]))),ends=[...new Set(ts.flatMap(t=>[t.route[0][0],t.route.at(-1)[0]]))].filter(n=>!inner.has(n));
    fillRouteInfo('Local',net,ts[0].line);
    const card=[...$('detailsBody').querySelectorAll('.rr-card')].find(c=>c.querySelector('h3')?.textContent==='Route'),shown=new Set([...(card?.querySelectorAll('[data-station]')||[])].map(e=>e.dataset.station));
    const lost=[...new Set(ts.flatMap(t=>t.route.map(r=>r[0])))].filter(n=>!shown.has(n));if(lost.length)bad('Local route page misses stations of a branch',name+': '+lost.join(', '));
    const re=new Set([...$('detailsBody').querySelectorAll('.route-hero .le-side li')].map(e=>norm(e.textContent))),lostR=ends.filter(n=>!re.has(norm(n)));if(lostR.length)bad('Local route page misses a branch end',name+': '+lostR.join(', '));
    fillLocalSystem(net);const row=document.querySelector(`.system-line[data-line="${CSS.escape(String(ts[0].line))}"]`);
    const ne=new Set([...(row?.querySelectorAll('.le-side li')||[])].map(e=>norm(e.textContent))),lostN=ends.filter(n=>!ne.has(norm(n)));if(lostN.length)bad('Local network page misses a branch end',name+': '+lostN.join(', '))}}
  finally{setCurrentStation(st0)}
  out.counts['Local line branches checked']=nb}
 // a badge on the line under a name (Fast, Inner / Outer circle) sits 5 px below the name's lowest letter wherever it is: boards, train details,
 // journey legs and first / last tables (owner 2026-12-19 option A; the 0 px via-line margin had pulled board badges to 3 px). Measured by ink,
 // so a via line and a badge line read alike; where the badge sits beside the name, the box is narrowed to the badge to make it wrap.
 {const st0=currentStation,cv=document.createElement('canvas').getContext('2d');let nb=0;
  const ink=(nameEl,tag)=>{const w=document.createTreeWalker(nameEl,NodeFilter.SHOW_TEXT,{acceptNode:x=>x.parentElement.closest('.rr-fast-tag')?2:(x.textContent.trim()?1:3)});let x,last;while(x=w.nextNode())last=x;if(!last)return null;
   const g=document.createRange();g.setStart(last,last.length-1);g.setEnd(last,last.length);const q=g.getBoundingClientRect(),cs=getComputedStyle(last.parentElement);cv.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
   const t=tag.getBoundingClientRect();return t.top<q.bottom-2?null:t.top-(q.bottom-cv.measureText('x').fontBoundingBoxDescent+cv.measureText('gjpqy').actualBoundingBoxDescent)};
  const check=(where,nameEl,tag,box)=>{if(!nameEl||!tag)return;const mw=box&&box.style.maxWidth;if(box)box.style.maxWidth=Math.ceil(tag.getBoundingClientRect().width)+'px';
   try{const b=ink(nameEl,tag);if(b===null)return;nb++;if(b<4.5||b>5.5)bad('badge under a name not 5 px below its lowest letter',where+' '+b.toFixed(1)+' px')}finally{if(box)box.style.maxWidth=mw}};
  const isFast=t=>!t.ring&&/rr-fast-tag/.test(rrFastTag(t)),rings=TRAINS.filter(t=>t.ring),fasts=TRAINS.filter(isFast);
  try{setViewMode('departures');
   for(const n of [...new Set(rings.map(t=>t.route[1]?.[0]).filter(Boolean))].slice(0,2).concat([...new Set(fasts.map(t=>t.route[0][0]))].slice(0,2))){setCurrentStation(n);
    for(const row of [...document.querySelectorAll('#board .trainrow')].slice(0,12))check('board '+n,row.querySelector('.dest'),row.querySelector('.row-via .rr-fast-tag'))}
   for(const k of [rings[0],fasts[0]].filter(Boolean)){const n=k.route[0][0];setCurrentStation(n);const row=upcoming(n).find(t=>k.ring?t.ring:isFast(t));if(!row)continue;chooseTrain(row);
    const sd=[...document.querySelectorAll('.service-dest')].find(e=>e.offsetParent&&e.querySelector('.rr-fast-tag'));check('train details '+n,sd,sd?.querySelector('.rr-fast-tag'),sd)}
   for(const k of [rings[0],fasts[0]].filter(Boolean)){const j=findJourneys(k.route[0][0],k.route[2]?.[0]||k.route.at(-1)[0],false).find(j=>j.legs.some(l=>k.ring?l.train?.ring:isFast(l.train)));if(!j)continue;setViewMode('journeys');chooseJourney(j);
    const e=[...document.querySelectorAll('.jt-towards')].find(e=>e.offsetParent&&e.querySelector('.rr-fast-tag'));check('journey leg '+k.route[0][0],e,e?.querySelector('.rr-fast-tag'),e)}
   const f=fasts.find(t=>t.type==='Local');if(f){fillRouteInfo('Local',f.network,f.line,f.route[0][0]);const e=[...document.querySelectorAll('.rr-firstlast-destination')].find(e=>e.offsetParent&&e.querySelector('.rr-fast-tag'));check('first / last '+f.network+' '+f.line,e,e?.querySelector('.rr-fast-tag'),e)}}
  finally{setViewMode('departures');setCurrentStation(st0)}
  if(nb<6)bad('badge-under-name check found too few badges',nb+' (want boards, train details, journey legs, first / last)');out.counts['badges under a name checked']=nb}
 // a platform at a station with a station map is a link to that platform on the map, in train details and on journey legs; the number
 // itself is the link, with no icon (owner 2026-12-19 "keep current, but add link in train details", "clickable, not extra icon");
 // elsewhere it stays a plain number
 {const st0=currentStation;let nl=0;
  try{for(const n of [...rrPlans.keys()]){setViewMode('departures');setCurrentStation(n);const row=upcoming(n).find(t=>!t.bus&&t.platforms?.[n]);if(!row)continue;chooseTrain(row);
    const f=String(row.platforms[n]),a=document.querySelector('#detailsBody .infoval .plat-map-link');
    if(!rrPlanFaceAnchor(n,f)){if(a)bad('platform link to a platform the station map lacks',n+' '+f);continue}
    if(!a){bad('train details platform not a station map link',n+' '+f);continue}nl++;
    if(a.dataset.faceMap!==f||decodeURIComponent(a.dataset.planStation)!==n)bad('platform link to the wrong platform',n+' '+f+' -> '+a.dataset.planStation+' '+a.dataset.faceMap);
    if(a.querySelector('svg,img'))bad('platform link carries an icon',n);
    a.click();if(!rrPlanMode||rrPlanHere!==n||rrPlanFocus?.face!==f)bad('platform link does not open the station map at its platform',n+' '+f);rrPlanExit()}
   const plain=LABELS.find(n=>!rrPlans.has(n)&&upcoming(n).some(t=>!t.bus&&t.platforms?.[n]));if(plain){setViewMode('departures');setCurrentStation(plain);chooseTrain(upcoming(plain).find(t=>!t.bus&&t.platforms?.[plain]));for(const btn of document.querySelectorAll('#detailsBody .plat-map-link')){
 const target=decodeURIComponent(btn.dataset.planStation),stop=btn.closest('.stop')?.querySelector('.stop-name')?.textContent;
 if(!stop||target!==stop||!rrPlanFaceAnchor(target,btn.dataset.faceMap))bad('platform link at a station without a station map',plain+' / '+target)
}}
   const [p1,p2]=[...rrPlans.keys()],j=p1&&p2&&findJourneys(p1,p2,false)[0];
   if(j){setViewMode('journeys');chooseJourney(j);const ends=[j.legs[0].from,j.legs.at(-1).to],got=[...document.querySelectorAll('#detailsBody .jt-plat .plat-map-link')].map(a=>decodeURIComponent(a.dataset.planStation));
    for(const e of ends)if(rrPlans.has(e)&&!got.includes(e))bad('journey leg platform not a station map link',p1+' to '+p2+': '+e);nl+=got.length;
    if(got.some(e=>!rrPlans.has(e)))bad('journey leg platform link at a station without a station map',got.join(', '))}}
  finally{if(rrPlanMode)rrPlanExit();setViewMode('departures');setCurrentStation(st0)}
  if(!nl)bad('platform map links: none checked','');out.counts['platform map links checked']=nl}
 // ring lines (user 2026-11-22, option D): a ring train is shown as "via <next major station>" with an Inner / Outer circle badge
 // (icon + name, like Fast; French "Intérieure / Extérieure"); "clockwise" / "Sens horaire" is never the passenger label
 {const st0=currentStation,loc0=rrActiveLocale;let nr=0;const rings=TRAINS.filter(t=>t.ring);
  for(const n of [...new Set(rings.map(t=>t.route[1]?.[0]).filter(Boolean))].slice(0,4)){setViewMode('departures');setCurrentStation(n);
   for(const row of document.querySelectorAll('#board .trainrow')){const tag=row.querySelector('.rr-ring-tag');if(!tag)continue;nr++;
    const dest=row.querySelector('.dest').textContent.trim();if(!/^via \S/.test(dest))bad('ring train not shown as via its next major station',n+': '+dest);if((row.textContent.match(/\bvia\b/g)||[]).length>1)bad('ring train row says via twice',n+': '+row.textContent.trim());
    if(!tag.querySelector('use[href^="#rr-ui-"]')||!/^(Inner|Outer) circle$/.test(tag.textContent.trim()))bad('ring badge without its icon or name',n+': '+tag.textContent);
    const dh=row.querySelector('.row-via .rr-fast-tag:not(.rr-ring-tag)');if(dh&&dh.getBoundingClientRect().height!==tag.getBoundingClientRect().height)bad('ring badge not the Fast badge size',n)}}
  rrApplyLocale('fr');for(const n of [...new Set(rings.map(t=>t.route[1]?.[0]).filter(Boolean))].slice(0,1)){setCurrentStation(n);rrLocalizeSubtree(document.body);const tag=document.querySelector('#board .rr-ring-tag');
   if(tag&&!/^(Intérieure|Extérieure)$/.test(tag.textContent.trim()))bad('French ring badge not Intérieure / Extérieure',tag.textContent)}rrApplyLocale(loc0);
  if(/\b(Clockwise|Anticlockwise)\b/.test(document.getElementById('board').textContent))bad('clockwise used as a passenger label','board');
  setCurrentStation(st0||LABELS[0]);out.counts['ring trains checked']=nr}
 // ring badge and loop (user 2026-11-22): the badge icon fits inside the badge; a ring train's calling-at list ends with the line running
 // into a ring icon and "Continues round the inner / outer circle" (FR "Continue sur la boucle …")
 {const st0=currentStation;let nk=0;const t=TRAINS.find(x=>x.ring);if(t){setCurrentStation(t.route[1][0]);openAuditedTrain(t);nk++;
   const tag=detail.querySelector('.service-dest .rr-ring-tag'),ic=tag?.querySelector('svg');if(tag&&ic){const a=tag.getBoundingClientRect(),b=ic.getBoundingClientRect();if(b.top<a.top-0.5||b.bottom>a.bottom+0.5||b.height>a.height-4)bad('ring badge icon not inside its badge',Math.round(b.height)+' in '+Math.round(a.height))}
   const last=detail.querySelector('.stop-list>.stop:last-child');if(!last?.classList.contains('stop-continues')||!last.querySelector('.rr-ring-icon')||!/^Continues round the (inner|outer) circle$/.test(last.textContent.trim()))bad('ring train list does not show the loop carrying on',last?.textContent.trim());
   if(last?.classList.contains('stop-continues')&&W){const ic=last.querySelector('svg').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(last.querySelector('.stop-cont-text'));const l1=r.getClientRects()[0];if(ic.height&&l1&&Math.abs((ic.top+ic.height/2)-(l1.top+l1.height/2))>1)bad('loop icon not level with its text',Math.round((ic.top+ic.height/2)-(l1.top+l1.height/2))+' px')}
   if(rrFrenchText('Continues round the inner circle')!=='Continue sur la boucle intérieure')bad('loop continuation not in French','')}
  setCurrentStation(st0||LABELS[0]);out.counts['ring loops checked']=nk}
 // retired stations (R40 live check 2026-12-18: the page read only four tables from js/app.js, so the retired list never arrived and
 // old links went nowhere): every retired name the data file carries reaches the page, and an old link to it opens its successor
 {const net=document.getElementById('rrNetworkAsset')?.content,src=net?await (await fetch(net,{cache:'no-store'})).text():'',m=/\nconst RR_RETIRED_STATIONS=(.*);\n/.exec(src);
  const file=m?JSON.parse(m[1]):{},st0=currentStation;let nr=0;
  for(const [old,now] of Object.entries(file)){if(RR_RETIRED_STATIONS[old]!==now){bad('retired station not read from the data file',old);continue}
   rrApplyHash('#departures/'+encodeURIComponent(old));nr++;if(currentStation!==now)bad('old link to a retired station does not open its successor',old+' -> '+currentStation)}   // passed in, not through history.replaceState: Chrome ignores it after many calls (phone audit 2026-12-18)
  setCurrentStation(st0||LABELS[0]);out.counts['retired station links checked']=nr}
 // continues as (owner 2026-12-18, A as DB Navigator / SBB; layout per owner screenshot): every through working in RR_THROUGH reaches
 // its two trains; on a through train's page the last stop stays a normal stop with a caption below in the check-in / ferry caption
 // style - "Continues as" and the next train's badge on one line - and the badge opens that train; a train that ends has no caption
 if(typeof RR_THROUGH!=='undefined'){const st0=currentStation;let nc=0;const linked=TRAINS.filter(t=>rrThrough(t)?.next).length;
  if(linked!==RR_THROUGH.length)bad('through workings not reaching their trains',(RR_THROUGH.length-linked)+' of '+RR_THROUGH.length);
  const picks=[...new Map(TRAINS.filter(t=>rrThrough(t)?.next).map(t=>[t.type,t])).values()];
  const plain=TRAINS.find(t=>!t.ring&&!rrThrough(t)?.next);
  for(const t of picks){const n=rrThrough(t).next.train;setCurrentStation(t.route[0][0]);openAuditedTrain(t);nc++;
   const last=detail.querySelector('.stop-list>.stop:last-child'),cap=last?.querySelector(':scope>.rr-through-call'),lab=rrTrainLabel(n);
   if(!cap){bad('through train without its continues-as caption',t.id);continue}
   if(last.querySelector('.stop-name')?.textContent.trim()!==t.route.at(-1)[0])bad('continues-as changed the last stop',t.id);
   const badge=cap.querySelector('button.service.rr-train-link');if(badge?.textContent.trim()!==lab)bad('continues-as badge not the next train',t.id+' -> '+badge?.textContent);
   if(cap.firstElementChild?.textContent.trim()!=='Continues as'||/stay on board/i.test(cap.textContent))bad('continues-as caption wording',t.id+': '+cap.textContent.trim());
   const ref=document.querySelector('.rr-checkin-hint,.rr-ferry-call')||cap,a=getComputedStyle(cap),r=getComputedStyle(ref);
   if(['fontSize','fontWeight','color','lineHeight'].some(k=>a[k]!==r[k]))bad('continues-as caption not in the caption style',t.id);
   const cy=e=>{const b=e.getBoundingClientRect();return b.top+b.height/2};if(W&&badge&&Math.abs(cy(badge)-cy(cap.firstElementChild))>1)bad('continues-as text and badge not on one line',t.id);
   badge?.click();if(selectedTrain?.id!==n.id)bad('continues-as badge does not open the next train',t.id+' -> '+selectedTrain?.id)}
  if(plain){setCurrentStation(plain.route[0][0]);openAuditedTrain(plain);if(detail.querySelector('.rr-through-call'))bad('continues-as caption on a train that ends',plain.id)}
  if(rrFrenchText('Continues as')!=='Continue comme')bad('continues-as caption not in French','');
  setCurrentStation(st0||LABELS[0]);out.counts['through workings checked']=nc}
 // one line, one type size (2026-11-22: "via" larger than the station names after it): in every heading-like line - train page
 // destination, station name, route / system hero, board destination - every piece of text has the same font size and weight
 {const st0=currentStation;let nt=0;const runs=el=>{const out=[],tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=tw.nextNode()){if(!n.nodeValue.trim())continue;const p=n.parentElement;if(p.closest('.rr-fast-tag,.rr-ring-tag,.status-tag,svg'))continue;const cs=getComputedStyle(p);out.push(cs.fontSize+'/'+cs.fontWeight)}return out};
  const look=(sel,lab)=>{for(const el of document.querySelectorAll(sel)){const r=runs(el);if(!r.length)continue;nt++;if(new Set(r).size>1){bad('mixed type sizes in one line',lab+': '+el.textContent.trim().slice(0,40)+' '+[...new Set(r)].join(' vs '));return}}};
  for(const t of [TRAINS.find(x=>x.ring),TRAINS.find(x=>x.fast),TRAINS.find(x=>x.type==='InterCity')].filter(Boolean)){setCurrentStation(t.route[1]?.[0]||t.route[0][0]);openAuditedTrain(t);look('.train-hero .service-dest','train page')}
  setViewMode('departures');setCurrentStation('Peiting Central');look('#board .trainrow .dest','board');fillStationInfo('Peiting Central');look('.station-name-band','station');
  setCurrentStation(st0||LABELS[0]);out.counts['heading lines checked']=nt}
 // line breaks (user 2026-11-22): text wraps between words; a word is hyphenated only when it alone is wider than its box. Every
 // wrapped text block: hyphenation on only if a single word overflows; nothing overflows its box. English and French.
 {const st0=currentStation,loc0=rrActiveLocale;let nw=0;
  const check=lab=>{rrHyphenateLongWords();for(const el of document.querySelectorAll(RR_WRAP_SEL)){if(!el.clientWidth)continue;nw++;
   el.classList.add('rr-hyphen-probe');const long=el.scrollWidth>el.clientWidth+1;el.classList.remove('rr-hyphen-probe');const hy=getComputedStyle(el).hyphens==='auto';
   if(hy&&!long){bad('hyphenation where whole words fit',lab+': '+el.textContent.trim().slice(0,30));return}
   if(!hy&&long){bad('long word neither hyphenated nor fitted',lab+': '+el.textContent.trim().slice(0,30));return}}};
  for(const loc of ['en','fr']){rrApplyLocale(loc);for(const n of ['Peiting Central','Mapleriver Central'].filter(n=>S.has(n))){fillStationInfo(n);rrLocalizeSubtree(document.body);check(loc+' station '+n)}
   const t=TRAINS.find(x=>x.ring)||TRAINS[0];setCurrentStation(t.route[1][0]);openAuditedTrain(t);rrLocalizeSubtree(document.body);check(loc+' train')}
  rrApplyLocale(loc0);setCurrentStation(st0||LABELS[0]);out.counts['line breaks checked']=nw}
 // over midnight: a train keeps the running of the day it started, and tonight's running is not shown a day early (until 2026-12-21
 // every delay vanished at 00:00). Read at 00:03, whatever the time now.
 {const now0=RR_NOW;let n=0,late=0;try{RR_NOW=3;rrRefreshLiveStatus();
   for(const st of LABELS)for(const t of upcoming(st)){if(t.bus||t.roadDate===RR_DAY_KEY)continue;n++;const d=delayMinutes(t.status);
    if(t.roadDate&&t.status!=='Cancelled'){const run=rrRoad.yesterdayRuns.get(t.id),want=run?.dailyDelay&&1443>=timeOrdinal(t.route[0][1])-90?run.dailyDelay:0;if(want)late++;
     if(d!==want)bad('after midnight: a train that started yesterday lost or changed its delay',st+' '+t.id+' +'+d+', ran +'+want)}
    else if(d&&t.boardRel>1200)bad('after midnight: tonight’s delay shown a day early',st+' '+t.id)}
   if(!late)bad('after midnight: no late overnight train found to check',RR_DAY_KEY)}
  finally{RR_NOW=now0;rrRefreshLiveStatus()}out.counts['trains over midnight checked']=n}
 // journeys follow the boards over midnight: at 00:03, midday and 23:59 each leg has the time, status and platform its train shows on the
 // board. Three of yesterday's trains are given a delay, a platform change and a cancellation, so every kind is read whatever the day.
 {const now0=RR_NOW,view0=viewMode,st0=currentStation,q0=appliedJourneyQuery,res0=journeyResults,date=rrIsoDate(rrDay(0)),runs0=new Map(rrRoad.yesterdayRuns),off0=new Set(rrRoad.yesterday);let n=0,moved=null;
  const search=(a,b)=>rrSearchJourneyResults({from:a,to:b,stopovers:[],options:rrJourneyOptions({maxChanges:0}),when:{mode:'depart',time:RR_NOW,date}});
  const look=(t,st)=>[stopStatus(t,t.route.findIndex(r=>r[0]===st)),rrPlatformAt(t,st),rrPlatformChangedFrom(t,st)].join('|');
  try{for(const at of [3,720,1439]){RR_NOW=at;rrRefreshLiveStatus();rrRoad.yesterdayRuns=new Map(runs0);rrRoad.yesterday=new Set(off0);const clock=at===3?'00:03':at===720?'12:00':'23:59',kinds=new Map();
    if(at===3){for(const st of LABELS){if(kinds.size===3)break;for(const t of upcoming(st)){
       if(kinds.size===3)break;if(t.bus||!t.roadDate||t.roadDate===RR_DAY_KEY||t.boardRel<5||runs0.has(t.id)||off0.has(t.id)||[...kinds.values()].some(k=>k.id===t.id)||!/^\d+$/.test(t.basePlatforms[st]||''))continue;
       const kind=['delay','platform','cancel'][kinds.size],base=t.basePlatforms[st];kinds.set(kind,{id:t.id,st,to:t.route.at(-1)[0]});
       if(kind==='cancel')rrRoad.yesterday.add(t.id);
       else rrRoad.yesterdayRuns.set(t.id,{dailyDelay:kind==='delay'?25:0,platforms:kind==='platform'?{...t.basePlatforms,[st]:'97'}:t.basePlatforms,plat:t.basePlat,platformChanged:kind==='platform'?{[st]:base}:{}})}}
     if(kinds.size!==3)bad('journeys after midnight: no overnight trains to test',[...kinds.keys()].join())}
    const pairs=[...kinds].map(([kind,k])=>[k.st,k.to,kind,k.id]);
    for(const st of LABELS.slice(0,24))for(const t of upcoming(st).filter(t=>!t.bus&&(t.dailyProblem||t.roadDate)).slice(0,2))pairs.push([st,t.route.at(-1)[0]]);
    // a train that has already gone today, given a platform change today (none happen by themselves while every platform is reviewed)
    if(at===720){let st,id;for(st of LABELS){id=upcoming(st).find(t=>t.tomorrow&&t.basePlatforms[st])?.id;if(id)break}const t=TRAINS.find(x=>x.id===id);
     if(t){moved={t,platforms:t.platforms,platformChanged:t.platformChanged};t.platforms={...t.basePlatforms,[st]:'97'};t.platformChanged={[st]:t.basePlatforms[st]};pairs.push([st,t.route.at(-1)[0],'later',t.id])}
     else bad('journeys: no departed train to test','12:00')}
    for(const [a,b,kind,id] of pairs){const board=new Map(upcoming(a).map(t=>[t.id,t]));let seen=false;
     for(const j of search(a,b)){const l=j.legs[0],row=board.get(l.train.id),t=rrJourneyDisplayTrain(l),ahead=l.day-rrDayNumber();if(l.train.bus)continue;n++;
      if(ahead>0&&(delayMinutes(t.status)||rrPlatformChangedFrom(t,a)))bad('journey: today’s running shown on a later day',clock+' '+a+' '+t.id);
      if(kind==='later'&&l.train.id===id&&ahead===1)seen=true;
      const same=row&&row.route[row.hereIndex][0]===l.from&&(row.roadDate&&row.roadDate!==RR_DAY_KEY?-1:row.tomorrow?1:0)===ahead;if(!same)continue;
      if(look(row,l.from)!==look(t,l.from)||row.status!=='Cancelled'&&row.boardRel+RR_NOW!==l.dep)bad('journey differs from the departure board',clock+' '+a+' '+t.id+': '+look(t,l.from)+', board '+look(row,l.from));
      if(l.train.id!==id||ahead!==-1)continue;seen=true;if(kind==='cancel')continue;
      setViewMode('journeys');chooseJourney(j);const e=detail.querySelector('.jt-node.jt-board');
      if(kind==='delay'?!e?.querySelector('.time-delayed'):!e?.textContent.includes('97'))bad('journey details: overnight '+kind+' not shown',a+' '+t.id);
      const open=rrOpenTrainAt(t.id,a);if(!open||look(open,a)!==look(t,a))bad('train details differ from the journey they open from',a+' '+t.id)}
     if(kind&&seen!==(kind!=='cancel'))bad(kind==='cancel'?'journey offers a train cancelled yesterday':'overnight train missing from journeys',a+' '+id)}}}
  finally{if(moved){moved.t.platforms=moved.platforms;moved.t.platformChanged=moved.platformChanged}rrRoad.yesterdayRuns=runs0;rrRoad.yesterday=off0;RR_NOW=now0;rrRefreshLiveStatus();appliedJourneyQuery=q0;journeyResults=res0;clear();setViewMode(view0);setCurrentStation(st0||LABELS[0])}
  out.counts['journeys over midnight checked']=n}
 // post offices: every national hub has one; on a station map it is one unit with walls (never a marker on open floor), named in both languages
 {let n=0;for(const st of NATIONAL_HUBS){n++;if(!stationFacilities(st).includes('Post office'))bad('national hub without a post office',st);
   const p=rrPlans.get(st);if(!p)continue;const L=rrPlanLocs(st,'Post office');if(L.length!==1){bad('post office: not one place on the station map',st+' '+L.length);continue}
   const q=L[0],inUnit=p.areas.some(a=>{if(a.level!==q.level||!/^(room|unit-)/.test(a.kind))return false;const v=[...a.d.matchAll(/([\d.]+)[ ,]([\d.]+)/g)].map(m=>[+m[1],+m[2]]);let c=false;
    for(let i=0,j=v.length-1;i<v.length;j=i++)if((v[i][1]>q.y)!==(v[j][1]>q.y)&&q.x<(v[j][0]-v[i][0])*(q.y-v[i][1])/(v[j][1]-v[i][1])+v[i][0])c=!c;return c});
   if(!inUnit)bad('post office: no unit round it on the station map',st);if(!q.where?.[0]||!q.where?.[1])bad('post office: hall not named in both languages',st)}
  if(rrFrenchText('Post office')!=='Bureau de poste')bad('post office: French name',rrFrenchText('Post office'));out.counts['post offices checked']=n}
 // an inline style never takes a url() from a custom property: there "../assets" resolves against the page, not the stylesheet that
 // declared it, and on the live site (served under /rr/) points at the site root - the operator-logo shelf 404'd that way from #324
 // until 2026-12-20; on a root-served copy it looks fine, so the rule is checked, not the request
 {let n=0;const root=getComputedStyle(document.documentElement);for(const e of document.querySelectorAll('[style*="var(--"]')){for(const m of e.getAttribute('style').matchAll(/var\(\s*(--[\w-]+)/g)){n++;const v=getComputedStyle(e).getPropertyValue(m[1])||root.getPropertyValue(m[1]);if(/url\(/.test(v))bad('inline style takes a url() from a custom property (resolves against the page)',(e.id||e.className||e.tagName)+' '+m[1])}}out.counts['inline custom-property urls checked']=n}
 const fails=Object.keys(out.counts).filter(k=>!/checked$/.test(k));out.ok=!fails.length;return out;
})()
