/* Station maps (pilot, 2026-12-17). The national map keeps zooming into a station: tracks, platforms, water and structures
   are drawn from the GIS (R38 rail_network.gpkg, Water_Display) at true position, length and orientation; only the station
   building, passages and facility positions are a planned layout, and the map says so. One map from country to platform
   (Google Maps indoor / DB Info style): a level stack appears beside the zoom buttons, platforms open their next departures,
   facilities are located from Station information, and a board's platform number opens that platform. Data: RR_STATION_PLANS
   (js/station-plans.js, built by _work/station_maps_claude/build.py), site units. */
const RR_PLAN_PX_PER_KM=3200;          // deepest zoom at a mapped station: a 400 m platform ≈ 1,280 px
const RR_PLAN_SHOW_PX_PER_KM=180;      // the plan fades in from here (the network's own deepest zoom is 60 px/km)
const RR_PLAN_DETAIL_PX_PER_KM=1500;   // platform section letters from here
const RR_PLAN_POI_PX_PER_KM=2000;      // facility symbols from here (DB Info shows platforms and exits first)
// shown on the map at facility zoom; the rest appear when located from Station information (DB Info: key services first)
const RR_PLAN_CORE=new Set(['Information','RR Services','Ticket machines','Toilet','Accessible Toilet','Café','Restaurant','Left luggage','First Class lounge','City check-in','Police','First aid']);
const rrPlans=new Map(Object.entries(typeof RR_STATION_PLANS==='undefined'?{}:RR_STATION_PLANS));
let rrPlanLevel=new Map(),rrPlanFocus=null,rrPlanCard=null;
const rrPlanPxPerKm=()=>fit*zoom*RR_UNITS_PER_KM;
const rrPlanFr=(en,fr)=>rrActiveLocale==='fr'?fr:en;
// the map container is not a locale root: map strings go through the site's own translation here; the panel's through its observer
const rrPlanT=s=>rrActiveLocale==='fr'?rrFrenchText(s):s;
const RR_PLAN_FR={'Levels':'Niveaux','Ground floor':'Rez-de-chaussée','Level 1':'Niveau 1','Level 2':'Niveau 2','Level −1':'Niveau −1','Level −2':'Niveau −2',
 'Tracks and platforms from GIS · building layout planned':'Voies et quais d’après le SIG · bâtiment projeté','Show on station map':'Voir sur le plan de la gare',
 'Station map':'Plan de la gare','Close':'Fermer','Leads to':'Mène à','Below the station forecourt':'Sous le parvis de la gare','On the station forecourt':'Sur le parvis de la gare','Open the station map':'Ouvrir le plan de la gare','All':'Tout','Getting around':'Correspondances','Food and shops':'Restauration et boutiques','Services':'Services','Step-free':'Sans marche','Close the station map':'Fermer le plan de la gare','Next departures':'Prochains départs','Open the station map':'Ouvrir le plan de la gare','Station map':'Plan de la gare','Platforms':'Voies','Surroundings © OpenStreetMap contributors':'Environs © les contributeurs d’OpenStreetMap','Street level':'Niveau de la rue','Next train':'Prochain train','coaches':'voitures','sections':'secteurs','About':'Environ','to':'jusqu’à','the entrance':'l’entrée','step-free':'sans marche','step-free by lift':'sans marche par ascenseur','Main entrance':'Entrée principale','Rear entrance':'Entrée arrière','Lifts to every platform':'Ascenseurs vers tous les quais','Concourse':'Galerie','Show':'Afficher','Positions of the building, shops and connections are planned; tracks and platforms come from GIS.':'Bâtiment, commerces et correspondances projetés ; voies et quais d’après le SIG.','Platform':'Voie','Lift':'Ascenseur','Escalator':'Escalier mécanique','Stairs':'Escalier'};
{const base=rrFrenchText;rrFrenchText=function(src){const k=src?.trim();if(!k)return base(src);
 if(Object.hasOwn(RR_PLAN_FR,k))return src.replace(k,RR_PLAN_FR[k]);
 let m=/^Level (−?\d+) · (.+)$/.exec(k);if(m&&Object.hasOwn(RR_PLAN_FR,m[2]))return src.replace(k,`Niveau ${m[1]} · ${RR_PLAN_FR[m[2]]}`);
 m=/^(\d+) shops and food outlets$/.exec(k);if(m)return src.replace(k,`${m[1]} boutiques et points de restauration`);
 m=/^(\d+) levels · (.+)$/.exec(k);if(m)return src.replace(k,`${m[1]} niveaux · ${m[2]}`);
 m=/^Platform (\w+)$/.exec(k);if(m&&base(src)===src)return src.replace(k,`Voie ${m[1]}`);
 return base(src)}}   // rrFrenchExact is frozen
function rrPlanLevelNameEn(l,p){   // "Street level", "Level −1 · Concourse" (signed number first, as on the signs; the name as its subtitle)
 const named=p?.level_names?.[l]?.[0];
 if(l===0)return named||'Street level';
 const num=`Level ${l}`.replace('-','−');return named?`${num} · ${named}`:num}
// panel HTML is written in English and translated by the site's locale observer; map text is translated here
const rrPlanLevelName=(l,p)=>rrPlanT(rrPlanLevelNameEn(l,p));
for(const p of Object.values(RR_STATION_PLANS)){for(const [en,fr] of Object.values(p.level_names||{}))if(en)RR_PLAN_FR[en]=fr;
 for(const c of p.connections||[])if(c.name_fr&&c.name_fr!==c.name)RR_PLAN_FR[c.name]=c.name_fr}
// the plan stations whose window meets the view
function rrPlansInView(margin=0){
 // projected from the current zoom and pan (offX/offY lag until the world is placed)
 const sc=fit*zoom,ox=(W-graphWidth*sc)/2-minX*sc+panX,oy=(H-graphHeight*sc)/2-minY*sc+panY,P_=(x,y)=>({x:x*sc+ox,y:y*sc+oy}),out=[];
 for(const [name,p] of rrPlans){
  const [x0,y0,x1,y1]=p.window,a=P_(x0,y0),b=P_(x1,y1);
  if(Math.max(a.x,b.x)>-margin&&Math.min(a.x,b.x)<W+margin&&Math.max(a.y,b.y)>-margin&&Math.min(a.y,b.y)<H+margin)out.push([name,p]);
 }
 return out;
}
function rrPlanAt(px,py){
 const sc=fit*zoom,x=(px-((W-graphWidth*sc)/2-minX*sc+panX))/sc,y=(py-((H-graphHeight*sc)/2-minY*sc+panY))/sc;
 for(const [name,p] of rrPlans){const [x0,y0,x1,y1]=p.window;if(x>=Math.min(x0,x1)&&x<=Math.max(x0,x1)&&y>=Math.min(y0,y1)&&y<=Math.max(y0,y1))return name}
 return null;
}
const rrPlanAtCentre=()=>rrPlanAt(W/2,H/2);
/* Plan mode: the deeper zoom exists only after entering a station plan - "Station map", or zooming in past the network's
   deepest zoom over a mapped station. Leaving the plan (the close button, or panning off it) ends it, so the
   rest of the map keeps the network's own deepest zoom and every check of it is unchanged. */
let rrPlanMode=false;
const rrNetMaxZoom=rrMaxZoom;
rrMaxZoom=function(){return rrPlanMode?Math.max(rrNetMaxZoom(),RR_PLAN_PX_PER_KM/(RR_UNITS_PER_KM*(fit||1))):rrNetMaxZoom()};
/* Zooming out inside a station map stops at its widest view (owner 2026-12-17: "just keep maximum zoomed out"); only the
   close button returns to the route map. Clamping the factor here, before the cursor-anchored pan, keeps the view still:
   clamping the zoom afterwards let each wheel frame slide the view towards the cursor until it left the station. */
function rrPlanMinFactor(factor,from=zoom){
 const at=rrPlanMode&&factor<1&&rrPlanAtCentre(),zf=at&&rrPlanFitZoom(at);
 return zf?Math.max(factor,Math.min(1,zf/from)):factor}
{const base=rrSetMapScale;rrSetMapScale=function(factor,px=W/2,py=H/2,...rest){
 if(!rrPlanMode&&rrPlans.size&&factor>1&&zoom>=rrNetMaxZoom()*.98&&rrPlanAt(px,py))rrPlanMode=true;
 return base(rrPlanMinFactor(factor),px,py,...rest)}}
{const base=rrAnimateZoom;rrAnimateZoom=function(factor,x=W/2,y=H/2){
 if(!rrPlanMode&&rrPlans.size&&factor>1&&zoom>=rrNetMaxZoom()*.98&&rrPlanAt(x,y))rrPlanMode=true;
 factor=rrPlanMinFactor(factor,rrZoomMotion?.target??zoom);
 if(factor===1&&!rrZoomMotion)return;
 return base(factor,x,y)}}
// the widest view of a station map: the whole station (platforms, halls, square) with a small margin (db.info, airport maps)
function rrPlanFitZoom(name){
 const p=rrPlans.get(name);if(!p)return 0;
 if(!p._bbox){const bs=[...p.platforms,...p.areas].map(x=>rrPlanBox(x.d));p._bbox=[Math.min(...bs.map(b=>b[0])),Math.min(...bs.map(b=>b[1])),Math.max(...bs.map(b=>b[2])),Math.max(...bs.map(b=>b[3]))]}
 const [x0,y0,x1,y1]=p._bbox,f=fit||1;
 return Math.min(RR_PLAN_PX_PER_KM/RR_UNITS_PER_KM,(W*.86)/(x1-x0),(H*.86)/(y1-y0))/f}
function rrPlanExit(){
 const name=rrPlanAtCentre();rrPlanMode=false;rrPlanFocus=null;rrPlanCloseCard();
 const p=name&&rrPlans.get(name),c=p?p.anchor:null;zoom=rrNetMaxZoom();
 if(c){const sc=fit*zoom;panX=W/2-c[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-c[1]*sc-((H-graphHeight*sc)/2-minY*sc)}
 updateWorld()}
{const base=rrPlaceWorld;rrPlaceWorld=function(){
 if(rrPlanMode){const at=rrPlanAtCentre(),zf=at&&rrPlanFitZoom(at);
  if(at&&zoom<zf){const sc=fit*zoom,cx=(W/2-((W-graphWidth*sc)/2-minX*sc+panX))/sc,cy=(H/2-((H-graphHeight*sc)/2-minY*sc+panY))/sc;
   zoom=zf;const s2=fit*zoom;panX=W/2-cx*s2-((W-graphWidth*s2)/2-minX*s2);panY=H/2-cy*s2-((H-graphHeight*s2)/2-minY*s2)}}
 if(rrPlanMode&&!rrPlanAtCentre()){
  // panned off the station: back to the network's limit around the same point
  rrPlanMode=false;const lim=rrNetMaxZoom();
  if(zoom>lim){const sc=fit*zoom,cx=(W/2-((W-graphWidth*sc)/2-minX*sc+panX))/sc,cy=(H/2-((H-graphHeight*sc)/2-minY*sc+panY))/sc;
   zoom=lim;const s2=fit*zoom;panX=W/2-cx*s2-((W-graphWidth*s2)/2-minX*s2);panY=H/2-cy*s2-((H-graphHeight*s2)/2-minY*s2)}
 }
 base();const g=document.getElementById('planLabels');if(g)g.setAttribute('transform',labels.getAttribute('transform')||'')}}
function rrPlanEnsureLayers(){
 let world_=document.getElementById('planWorld');
 if(!world_){world_=se('g',{id:'planWorld','aria-hidden':'true'});$('routeWorld').before(world_)}   // inside the scaled world, under the selected route
 let lab=document.getElementById('planLabels');
 if(!lab){lab=se('g',{id:'planLabels',role:'group','aria-label':'Station map'});$('labelLayer').after(lab)}
 return [world_,lab];
}
function rrPlanCurrent(){
 // the plan nearest the view centre, if the zoom shows plans at all
 if(rrPlanPxPerKm()<RR_PLAN_SHOW_PX_PER_KM)return null;
 let best=null,bd=Infinity;
 for(const [name,p] of rrPlansInView()){const s=rrProjectScreenPoint(...p.anchor),d=Math.hypot(s.x-W/2,s.y-H/2);if(d<bd){bd=d;best=[name,p]}}
 return best;
}
function rrPlanLevelOf(name){const p=rrPlans.get(name);return rrPlanLevel.get(name)??p.home_level??0}
{const base=drawMap;drawMap=function(){base();rrDrawPlans()}}
// while the map moves between redraws, the plan's markers ride the same transform as the network's labels (as the route map
// does), so they move with the map instead of standing still and jumping when the redraw comes
{const base=rrPlaceWorld;rrPlaceWorld=function(){base();const pl=document.getElementById('planLabels');if(pl&&pl.childElementCount){const t=labels.getAttribute('transform');t?pl.setAttribute('transform',t):pl.removeAttribute('transform')}}}
function rrDrawPlans(){
 if(!rrPlans.size||!W)return;
 const [g,lab]=rrPlanEnsureLayers();lab.replaceChildren();lab.removeAttribute('transform');   // labels: drawn afresh in screen space, like the network's labels
 // Geometry is drawn once and then only moves (owner 2026-12-17 "improve map rendering ... learn from your route map"): as the
 // route map's tracks, the plan's areas, platforms, tracks and street surroundings sit in map units under the world transform,
 // so panning and zooming only change that transform. Rebuilding them on every redraw (each wheel step, each pause in a drag)
 // made the browser re-parse and re-rasterise ~600 paths and ~100 kB of path data each time. They are rebuilt only when what
 // they show changes: the stations in view, a level, the surroundings arriving, or the platform in focus.
 const ppk=rrPlanPxPerKm(),on=ppk>=RR_PLAN_SHOW_PX_PER_KM;
 map.classList.toggle('plan-on',on);container.classList.toggle('plan-mode',on);
 const cur=rrPlanCurrent();rrPlanControls(cur);
 if(!on){rrPlanCloseCard();g.replaceChildren();delete g.dataset.key;return}
 const fade=Math.min(1,(ppk-RR_PLAN_SHOW_PX_PER_KM)/(RR_PLAN_SHOW_PX_PER_KM*.8));
 g.style.opacity=lab.style.opacity=fade.toFixed(3);
 const detail=ppk>=RR_PLAN_DETAIL_PX_PER_KM;
 const inView=[...rrPlansInView(80)];
 const worldKey=inView.map(([n,p])=>`${n}:${rrPlanLevelOf(n)}:${p.surroundings?1:0}`).join('|')+'#'+(rrPlanFocus?.face?rrPlanFocus.station+'/'+rrPlanFocus.face:'');
 const keep=g.dataset.key===worldKey;if(!keep){g.replaceChildren();g.dataset.key=worldKey}
 for(const [name,p] of inView){
  const lv=rrPlanLevelOf(name),cls=l=>l===lv?'':' plan-off';
  const add=(parent,tag,attrs)=>{const n=se(tag,attrs);parent.append(n);return n};
  // only the level in view is drawn (owner 2026-12-17: "do not show stuff from other levels"); above or below street level
  // the plan sits on a blank sheet, as airport and station floor maps do; the street surroundings belong to street level
  const here=x=>x.level===lv;
  // street level is the base map on every level (db.info): off street level it lies under a dark veil, for orientation
  // only, and none of the station's own features from other levels are drawn
  const sr=rrPlanSurroundings(p);   // asks for the surroundings the first time; they redraw the plan when they arrive
  if(!keep){const pg=add(g,'g',{class:'plan','data-station':name});   // geometry only when it changed (see above)
  if(sr){const sg=add(pg,'g',{class:'plan-surr'});
   {const [x0,y0,x1,y1]=sr.patch;add(sg,'rect',{x:Math.min(x0,x1),y:Math.min(y0,y1),width:Math.abs(x1-x0),height:Math.abs(y1-y0),class:'plan-surr-ground'})}
   if(sr.water)add(sg,'path',{d:sr.water,class:'plan-water'});
   if(sr.streams)add(sg,'path',{d:sr.streams,class:'plan-water plan-surr-stream'});
   if(sr.railway)add(sg,'path',{d:sr.railway,class:'plan-surr-rail'});
   if(sr.parks)add(sg,'path',{d:sr.parks,class:'plan-surr-park'});
   if(sr.buildings)add(sg,'path',{d:sr.buildings,class:'plan-surr-building'});
   for(const t of sr.streets)add(sg,'path',{d:t.d,class:'plan-street-casing','stroke-width':t.w+.0035});
   for(const t of sr.streets)add(sg,'path',{d:t.d,class:'plan-street plan-street-'+t.class,'stroke-width':t.w});
   // railway structures as real maps draw them (OSM, swisstopo, db.info): surface track on railway land, road bridges
   // with dark parapets over it, a viaduct as a deck with parapets above the streets
   const rl=sr.rail||{};
   if(rl.surface)add(sg,'path',{d:rl.surface,class:'plan-surr-track'});
   for(const t of sr.bridges||[]){add(sg,'path',{d:t.d,class:'plan-bridge-casing','stroke-width':t.w+.009});add(sg,'path',{d:t.d,class:'plan-street plan-street-'+t.class,'stroke-width':t.w})}
   if(sr.deck)add(sg,'path',{d:sr.deck,class:'plan-surr-deck'});
   if(rl.viaduct)add(sg,'path',{d:rl.viaduct,class:'plan-surr-track'});
   /* tunnels only on the underground levels (owner 2026-12-17): a passenger at street level neither sees nor uses them */}
  for(const w of p.water)add(pg,'path',{d:w.d,class:'plan-water'+(w.type==='line'?' plan-water-line':'')});
  if(lv===0)for(const c of p.context)add(pg,'path',{d:c.d,class:'plan-ctx plan-ctx-'+c.kind});
  if(lv!==0){for(const t of p.tracks.filter(t=>t.level===0))add(pg,'path',{d:t.d,class:'plan-track plan-base-track'});
   const [x0,y0,x1,y1]=sr?.patch||p.window;add(pg,'path',{d:`M${x0} ${y0}H${x1}V${y1}H${x0}Z`,class:'plan-veil'});
   // below ground (owner 2026-12-17 "underground rail cutting surface road"; drawn as OSM and indoor maps do): the tunnel
   // is a faint dashed line that masks nothing - the streets read through it - and the station is a walled box around its
   // platforms; tracks stop at the box ends (build2 clip_below)
   if(lv<0&&sr?.rail?.tunnel)add(pg,'path',{d:sr.rail.tunnel,class:'plan-surr-tunnel is-below'});
   for(const b of (p.boxes||[]).filter(here)){add(pg,'path',{d:b.d,class:'plan-ug-wall','stroke-width':b.w+.012});add(pg,'path',{d:b.d,class:'plan-ug-box','stroke-width':b.w})}}
  for(const a of p.areas.filter(here))add(pg,'path',{d:a.d,class:`plan-area plan-${a.kind}`});
  for(const l of p.lines.filter(here))add(pg,'path',{d:l.d,class:'plan-line'});
  for(const pl of p.platforms.filter(here)){const el=add(pg,'path',{d:pl.d,class:'plan-platform'+(rrPlanFocus?.station===name&&pl.faces.includes(rrPlanFocus.face)?' is-focus':'')});el.dataset.faces=pl.faces.join(' ')}
  for(const t of p.tracks.filter(here))add(pg,'path',{d:t.d,class:'plan-track'});
  for(const a of p.access.filter(here))add(pg,'path',{d:a.d,class:'plan-access'});
  }
  // screen-space labels: platform numbers (buttons), sections, facilities, area names
  const S_=(x,y)=>rrProjectScreenPoint(x,y);
  // label boxes already placed (screen px): a label that would overlap one is left out, as on the network map; the map's
  // own controls (close pill, level buttons, zoom, scale) count as placed, so nothing is drawn under them
  const mr=map.getBoundingClientRect();
  const taken=[...container.querySelectorAll('#planLevels:not([hidden]),.zoom-control,#planNote,#planScale,#planCredit')].map(e=>e.getBoundingClientRect()).filter(r=>r.width)
   .map(r=>({x:r.left-mr.left+r.width/2,y:r.top-mr.top+r.height/2,w:r.width+24,h:r.height+24}));   // map controls are a keep-out zone with 12 px clearance for every marker and label
  const ctlN=taken.slice();
  const fits=(x,y,w,h)=>{if(x-w/2<4||y-h/2<4||x+w/2>W-4||y+h/2>H-4||taken.some(r=>x-w/2<r.x+r.w/2&&x+w/2>r.x-r.w/2&&y-h/2<r.y+r.h/2&&y+h/2>r.y-r.h/2))return false;taken.push({x,y,w,h});return true};
  const textW=(t,px)=>t.length*px*.56;
  // badge size follows the zoom (owner 2026-12-17: "adjust map icon badge size with zoom, legibility is important"): never below
  // the site's small badge tier (22 px, legible when zoomed out), growing to 1.4x at the deepest zoom, where the station is
  // large and badges at their smallest would read as specks; every clearance below grows with it, so badges still never overlap
  // marker content (owner 2026-12-17 "a bit small, make it bigger (but keep sensible padding)"): pictograms 18 px in the 22 px
  // badge (2 px padding, as db.info's markers), platform numbers at the body tier (14 px)
  const bs=+(1+.4*Math.min(1,Math.max(0,(ppk-RR_PLAN_DETAIL_PX_PER_KM)/(RR_PLAN_PX_PER_KM-RR_PLAN_DETAIL_PX_PER_KM)))).toFixed(3);
  const plats=p.platforms.filter(x=>x.level===lv).sort((a,b)=>(rrPlanFocus?.station===name&&b.faces.includes(rrPlanFocus.face))-(rrPlanFocus?.station===name&&a.faces.includes(rrPlanFocus.face)));
  for(const pl of plats){
   // one sign per platform, faces side by side as on an island platform's sign (DB/SBB style); signs never overlap: each
   // takes its planned spot or, if that is taken, the nearest free section along its own platform
   {const w=24,n=pl.faces.length,x0=-n*w/2,bw=(n*w+4)*bs,bh=26*bs;
    const c0=S_(...pl.label),alt=pl.sections.map(q=>S_(q.x,q.y)).sort((a,b)=>Math.hypot(a.x-c0.x,a.y-c0.y)-Math.hypot(b.x-c0.x,b.y-c0.y));
    const near=[c0,...alt],beside=near.flatMap(q=>[[0,-bh],[0,bh],[-bw,0],[bw,0]].map(([dx,dy])=>({x:q.x+dx,y:q.y+dy})));   // along the platform, else just beside it
    // no free spot: keep the planned spot unless it lies under a map control (a platform at the edge of the view: pan to it)
    const s=[...near,...beside].find(q=>fits(q.x,q.y,bw,bh))||(ctlN.some(r=>Math.abs(c0.x-r.x)<(bw+r.w)/2&&Math.abs(c0.y-r.y)<(bh+r.h)/2)?null:(taken.push({x:c0.x,y:c0.y,w:bw,h:bh}),c0));
    if(!s)continue;
    const sign=add(lab,'g',{class:'plan-sign'+cls(pl.level),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`});
    for(const [i,f] of pl.faces.entries()){const focus=rrPlanFocus?.station===name&&rrPlanFocus.face===f;
     const b=add(sign,'g',{class:'plan-face'+(focus?' is-focus':''),transform:`translate(${x0+i*w+w/2} 0)`,tabindex:pl.level===lv?'0':'-1',role:'button','aria-label':`${rrPlanT('Platform')} ${f}`});
     add(b,'rect',{x:-w/2+1,y:-11,width:w-2,height:22,rx:6});add(b,'text',{'text-anchor':'middle','dominant-baseline':'central'}).textContent=f;
     const open=e=>{e.stopPropagation();rrPlanFaceCard(name,f)};
     b.addEventListener('click',open);b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}});
    }}
  }
  // section letters after every sign, each only where it is clear of signs and other letters
  if(detail)for(const pl of plats)for(const sec of pl.sections){const s=S_(sec.x,sec.y);
   if(fits(s.x,s.y,14,16))add(lab,'text',{x:s.x,y:s.y,class:'plan-section','text-anchor':'middle','dominant-baseline':'central'}).textContent=sec.letter}
  const labelled=new Set();
  if(ppk>=RR_PLAN_POI_PX_PER_KM)for(const poi of p.pois.filter(q=>q.level===lv)){
   const s=S_(poi.x,poi.y);
   if(poi.fac==='Entrance'){   // way out + its number only (owner 2026-12-17, official sign); destinations in the side card
    const nw=poi.exit>9?21:15;if(!fits(s.x+nw/2*bs,s.y,(26+nw)*bs,26*bs))continue;
    const hit=rrPlanFocus?.station===name&&rrPlanFocus.exit===poi.exit;
    const e=add(lab,'g',{class:'plan-entrance'+cls(poi.level)+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,tabindex:poi.level===lv?'0':'-1',role:'button','aria-label':rrPlanFr(`Way out ${poi.exit}`,`Sortie ${poi.exit}`)});
    add(e,'rect',{x:-11,y:-11,width:22+nw,height:22,rx:6});e.insertAdjacentHTML('beforeend','<svg x="-9" y="-9" width="18" height="18" viewBox="0 0 40 40" aria-hidden="true"><use href="#rr-picto-way-out"/></svg>');
    add(e,'rect',{x:11,y:-8,width:nw-3,height:16,rx:2,class:'plan-exit-no'});add(e,'text',{x:11+(nw-3)/2,y:.5,'text-anchor':'middle','dominant-baseline':'central',class:'plan-exit-num'}).textContent=poi.exit;
    const open=ev=>{ev.stopPropagation();rrPlanExitCard(name,poi)};e.addEventListener('click',open);e.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open(ev)}});continue}
   if(poi.fac==='Metro entrance'){if(poi.level!==lv||!fits(s.x,s.y,26*bs,26*bs))continue;const e=add(lab,'g',{class:'plan-conn',transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`});
    add(e,'rect',{x:-11,y:-11,width:22,height:22,rx:6});e.insertAdjacentHTML('beforeend','<svg x="-9" y="-9" width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-underground"/></svg>');
    continue}
   const hit=rrPlanFocus?.station===name&&rrPlanFocus.fac===poi.fac;
   if(!rrPlanHasFacility(name,poi.fac)||!rrPlanIcon(poi.fac)||!hit&&!RR_PLAN_CORE.has(poi.fac))continue;
   if(!fits(s.x,s.y,26*bs,26*bs)&&!hit)continue;
   const b=add(lab,'g',{class:'plan-poi'+cls(poi.level)+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,tabindex:poi.level===lv?'0':'-1',role:'button','aria-label':rrPlanT(pictoLabel(poi.fac))});
   const st=poi.fac in RR_PLAN_STATUS_RATE?rrPlanLocOut(name,poi.fac,p.pois.filter(q=>q.fac===poi.fac).indexOf(poi)):null;
   if(rrPlanOwnPlate(poi.fac)){b.classList.add('is-own');add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});b.insertAdjacentHTML('beforeend',rrPlanIcon(poi.fac,22))}
   else{const c_=rrPlanPlate(poi.fac);if(c_)b.classList.add(c_);if(poi.fac==='RR Services')b.classList.add('is-rr');add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});
    // accessibility plates as on the official sign: a white line inside the blue edge, the pictogram within it;
    // the wide RR Services mark gets more side padding so it weighs the same as a square pictogram (owner 2026-12-17)
    if(c_==='is-access')add(b,'rect',{x:-10.375,y:-10.375,width:20.75,height:20.75,class:'plan-access-ring'});
    (c_==='is-access'?add(b,'g',{class:'plan-access-glyph'}):b).insertAdjacentHTML('beforeend',rrPlanIcon(poi.fac,poi.fac==='RR Services'?14:18))}
   if(st===true||st===false&&hit)add(b,'circle',{cx:10,cy:-10,r:4.5,class:'plan-status '+(st?'is-out':'is-ok')});
   b.addEventListener('click',e=>{e.stopPropagation();rrPlanPoiCard(name,poi)});
  }
  // no floor or hall names on the map (db.info, Heathrow, Schiphol): the level picker and the side card name the floor
  if(detail)for(const c of p.connections||[]){
   if(c.level!==lv)continue;
   const s=S_(c.x,c.y),hit=rrPlanFocus?.station===name&&rrPlanFocus.conn===c.mode;
   if(!fits(s.x,s.y,26*bs,26*bs)&&!hit)continue;
   const b=add(lab,'g',{class:'plan-conn'+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,tabindex:'0',role:'button','aria-label':rrPlanConnName(c)});
   add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});b.insertAdjacentHTML('beforeend',`<svg x="-9" y="-9" width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${RR_PLAN_CONN_PICTO[c.mode]||'interchange'}"/></svg>`);
   const open=e=>{e.stopPropagation();rrPlanConnCard(name,c)};b.addEventListener('click',open);b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}});
  }
  const seen=[];
  // a lift or stair is shown on a floor only where that floor exists (inside one of its areas or on one of its platforms)
  const boxes=[...p.areas.filter(x=>x.level===lv),...p.platforms.filter(x=>x.level===lv)].map(x=>rrPlanBox(x.d));
  const onFloor=(x,y)=>boxes.some(b=>x>=b[0]-.01&&x<=b[2]+.01&&y>=b[1]-.01&&y<=b[3]+.01);
  for(const k of p.links){if(ppk<RR_PLAN_POI_PX_PER_KM)break;if(!k.levels.includes(lv)||!onFloor(k.x,k.y)||k.kind!=='lift'&&ppk<RR_PLAN_PX_PER_KM*.9)continue;   // lifts first (step-free); stairs and escalators at the deepest zoom
   const s=S_(k.x,k.y);
   if(seen.some(q=>Math.hypot(q.x-s.x,q.y-s.y)<26*bs)||!fits(s.x,s.y,26*bs,26*bs))continue;seen.push(s);
   const kf=k.kind==='lift'?'Lift':k.kind==='escalator'?'Escalator':null,out=kf?rrPlanLocOut(name,kf,p.links.filter(x=>x.kind===k.kind).indexOf(k)):false,lf=kf&&rrPlanFocus?.station===name&&rrPlanFocus.fac===kf;
   const b=add(lab,'g',{class:'plan-link'+(lf?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`});
   add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});
   b.insertAdjacentHTML('beforeend',k.kind==='stairs'?'<svg x="-9" y="-9" width="18" height="18" viewBox="0 0 40 40" aria-hidden="true"><use href="#rr-picto-stairs"/></svg>':rrPlanIcon(k.kind==='lift'?'Lift':'Escalator',18));
   if(out||lf)add(b,'circle',{cx:10,cy:-10,r:4.5,class:'plan-status '+(out?'is-out':'is-ok')})}
  // street and square names (owner 2026-12-17), last so they only take free space: the square, the street along the
  // station front, the avenue into town and the rear street - as DB, King's Cross and Tokyo station maps label them
  if(lv===0)for(const q of (p.places||[]).filter(q=>q.kind==='street')){   // streets only: no square names (owner 2026-12-17)
  const s=S_(q.x,q.y),w=textW(q.name,11)+6,h=14,ang=q.kind==='street'?q.a:0,r=ang*Math.PI/180;   // street names follow the street; a square's name sits level, as a place name
   if(!fits(s.x,s.y,Math.abs(w*Math.cos(r))+Math.abs(h*Math.sin(r)),Math.abs(w*Math.sin(r))+Math.abs(h*Math.cos(r))))continue;
   add(lab,'text',{x:0,y:0,transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${ang})`,class:'plan-place'+(q.kind==='square'?' is-square':''),'text-anchor':'middle','dominant-baseline':'central'}).textContent=q.name}
 }
 for(const [name] of rrPlansInView(80)){
  document.querySelectorAll(`#stationLayer g[data-station="${name}"],#stationLayer .mapnode[aria-label="${name}"],#labelLayer .station-label[data-station="${name}"]`).forEach(n=>n.classList.add('plan-hidden'));
 }
 if(rrPlanCard)rrPlanPlaceCard();
}
const RR_PLAN_CONN_PICTO={metro:'underground',tram:'tram',bus:'bus',coach:'coach',taxi:'taxi',cycle:'cycle-parking',ferry:'ferry'};
const rrPlanConnName=c=>rrActiveLocale==='fr'?(c.name_fr||c.name):c.name;
function rrPlanConnCard(name,c){
 rrPlanFocus={station:name,conn:c.mode};
 const where=c.mode==='metro'?rrPlanT('Below the station forecourt'):rrPlanT('On the station forecourt');
 rrPlanShowCard(`<div class="plan-card-head"><span class="plan-poi-chip"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${RR_PLAN_CONN_PICTO[c.mode]||'interchange'}"/></svg></span><strong>${rrPlanConnName(c)}</strong>${rrPlanLevelLine(c.level,rrPlans.get(name))}</div><ul class="plan-facts">${rrPlanFact('way-out',where)}</ul>`,[c.x,c.y]);
 rrDrawPlans();
}
function rrPlanExitCard(name,poi){
 rrPlanFocus={station:name,exit:poi.exit};
 const rows=(poi.to||[]).map(t=>rrPlanFact(t.mode==='street'?'way-out':RR_PLAN_CONN_PICTO[t.mode]||'interchange',t.mode==='street'?t.name:rrPlanConnName(t))).join('');
 rrPlanShowCard(`<div class="plan-card-head"><span class="plan-exit-chip"><svg viewBox="0 0 40 40" aria-hidden="true"><use href="#rr-picto-way-out"/></svg><b>${poi.exit}</b></span><strong>${rrPlanFr(`Way out ${poi.exit}`,`Sortie ${poi.exit}`)}</strong>${rrPlanLevelLine(poi.level,rrPlans.get(name))}</div>${rows?`<h4 class="plan-card-h">${rrPlanT('Leads to')}</h4><ul class="plan-facts">${rows}</ul>`:''}`,[poi.x,poi.y]);
 rrDrawPlans();
}
const rrPlanBoxes=new Map();
function rrPlanBox(d){let b=rrPlanBoxes.get(d);if(b)return b;const n=d.match(/-?\d+(\.\d+)?/g).map(Number);b=[Infinity,Infinity,-Infinity,-Infinity];
 for(let i=0;i+1<n.length;i+=2){b[0]=Math.min(b[0],n[i]);b[1]=Math.min(b[1],n[i+1]);b[2]=Math.max(b[2],n[i]);b[3]=Math.max(b[3],n[i+1])}rrPlanBoxes.set(d,b);return b}
// a level as passengers see it on the signs: the signed number in a chip, then the floor's name
function rrPlanLevelLine(l,p){const nm=p?.level_names?.[l]?.[0]||(l===0?'Street level':'');
 return `<span class="plan-card-level"><span class="plan-lv-chip">${rrPlanLevelChip(l)}</span><span>${rrPlanT(nm)}</span></span>`}
const rrPlanFact=(picto,html)=>`<li><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${picto}"/></svg><span>${html}</span></li>`;
function rrPlanLevelChip(l){return l===0?'<span data-rr-fr="0">G</span>':l>0?String(l):'−'+(-l)}
// each station's surroundings are fetched the first time its map is drawn. Kept as vector (owner 2026-12-17 asked for the
// fastest-loading format; WebP raster tiles were built and measured on Vindelle: same 8 ms drag and 17 ms zoom frames, but
// 190-350 kB of tiles for the opening view against 32 kB gzipped for this file, and slower to paint - see
// _work/station_maps_claude/RESEARCH.md)
function rrPlanSurroundings(p){
 if(p.surroundings||!p.surroundings_url)return p.surroundings||null;
 p._surr??=fetch(p.surroundings_url).then(r=>r.ok?r.json():null).then(j=>{if(j){p.surroundings=j;rrDrawPlans()}}).catch(()=>{});
 return null}
// A sign pictogram that carries its own coloured plate (first aid and AED green, assistance blue) would paint over the
// map badge. On the map a marker takes the wayfinding badge colour (owner 2026-12-17: wayfinding white on blue, way out
// yellow on black), so a plated symbol gets a "-glyph" twin once: plate removed, white artwork in currentColor. EXCEPT
// the AED and the accessibility assistance point, which keep their own fixed sign colours (owner 2026-12-17 "AED and
// accessibility use hard code color"): they are drawn whole, as the badge itself
const RR_PLAN_OWN_PLATE=new Set(['aed','first-aid','help-point']);   // life-safety signs keep their statutory green (NR/GN/CIV/300/01 6.16)
function rrPlanOwnPlate(fac){const k=ICONS[fac]||ICONS[facilityLabel?.(fac)];return RR_PLAN_OWN_PLATE.has(k)}
// accessibility markers take the fixed accessibility-sign blue of that plate, so they read as one family
const RR_PLAN_ACCESS=new Set(['wheelchair','accessible-toilet','mobility','help-point','changing-places']);
function rrPlanAccess(fac){return RR_PLAN_ACCESS.has(ICONS[fac]||ICONS[facilityLabel?.(fac)])}
// plate per the official sign (owner 2026-12-17): primary blue for travel (tickets and information, RR Services, connections),
// secondary grey for amenities, food, safety and cycles; accessibility and statutory plates keep their own
function rrPlanPlate(fac){return rrPlanOwnPlate(fac)?'is-own':rrPlanAccess(fac)?'is-access':RR_FAC_GROUPS[0][2].includes(fac)?'':'is-sec'}
function rrPlanGlyphs(){
 if(rrPlanGlyphs.done)return;rrPlanGlyphs.done=true;
 for(const sym of document.querySelectorAll('symbol[id^="rr-picto-"]')){
  if(RR_PLAN_OWN_PLATE.has(sym.id.slice(9)))continue;
  const plate=[...sym.querySelectorAll('path')].find(e=>/^M4,0 L36,0/.test(e.getAttribute('d')||''));if(!plate)continue;
  const g=sym.cloneNode(true);g.id=sym.id+'-glyph';
  g.querySelectorAll('path').forEach(e=>{if(/^M4,0 L36,0/.test(e.getAttribute('d')||''))e.remove()});
  g.querySelectorAll('[fill]').forEach(e=>{if(/^#F{4}F[EF]$/i.test(e.getAttribute('fill')))e.setAttribute('fill','currentColor')});
  sym.after(g);
 }
}
function rrPlanIcon(fac,size){
 rrPlanGlyphs();
 let html=rrFacilityIcon(fac);if(!html||!/<use /.test(html))return '';
 html=html.replace(/href="#(rr-picto-[a-z0-9-]+)"/,(m,id)=>document.getElementById(id+'-glyph')?`href="#${id}-glyph"`:m);
 return html.replace('<svg ',`<svg x="${-size/2}" y="${-size/2}" width="${size}" height="${size}" `);
}
function rrPlanIconInner(fac){
 const kind=ICONS[fac]||ICONS[facilityLabel?.(fac)]||({'Stairs':'stairs'})[fac];
 return kind?`<use href="#rr-picto-${kind}"/>`:`<circle cx="16" cy="16" r="5" fill="currentColor"/>`;
}
function rrPlanHasFacility(name,fac){
 if(['Lift','Escalator','Stairs','Entrance','Taxi','Bus','Toilet','Accessible Toilet','Ticket machines','Information'].includes(fac))return true;
 const hours=STATION_HOURS[rrStationTier(name)];
 return stationFacilities(name).includes(fac)||!!hours?.[fac]||(fac==='City check-in'&&rrCityCheckIn(name))||(fac==='First Class lounge'&&rrFirstLounge(name));
}
// the train formation places each train on the platform's FIXED sections (letters from the platform's first end, as on
// the map); the front is the platform end towards the train's next call (its previous one, reversed, where it terminates)
rrPlatformSectionsAt=t=>{
 const p=rrPlans.get(currentStation),face=String(rrPlatformAt(t,currentStation)),pl=p?.platforms.find(x=>x.faces.includes(face));
 if(!pl?.axis||!pl.sections?.length)return null;
 const r=t.route||[],i=r.findIndex(x=>x[0]===currentStation),nx=S.get(r[i+1]?.[0]),pv=S.get(r[i-1]?.[0]),here=S.get(currentStation);
 const a=pl.axis[0],b=pl.axis[pl.axis.length-1],ax=[b[0]-a[0],b[1]-a[1]];
 const v=nx&&here?[nx.x-here.x,nx.y-here.y]:pv&&here?[here.x-pv.x,here.y-pv.y]:[1,0];
 return {letters:pl.sections.map(x=>x.letter),length_m:pl.length_m,front:v[0]*ax[0]+v[1]*ax[1]>=0?'right':'left'}};
// level stack (signed labels, like the station signs) beside the zoom buttons, only while a plan is shown
function rrPlanControls(cur){
 let box=document.getElementById('planLevels');
 if(!box){box=document.createElement('div');box.id='planLevels';box.className='plan-levels';box.setAttribute('role','group');container.append(box)}
 if(!cur){box.hidden=true;box.replaceChildren();delete box.dataset.key;document.getElementById('planNote')?.remove();document.getElementById('planFrame')?.remove();document.getElementById('planScale')?.remove();document.getElementById('planCredit')?.remove();return}
 const [name,p]=cur,lv=rrPlanLevelOf(name),key=name+'|'+lv+'|'+rrActiveLocale;
 box.hidden=false;box.setAttribute('aria-label',rrPlanT('Levels'));
 // one control family: the level buttons take the zoom buttons' size and right edge and sit 8 px above them, as one
 // column with them (db.info, airport maps); the zoom control is a row on wide screens and a column on phones
 const zc=container.querySelector('.zoom-control'),zb=zc?.querySelector('button');
 if(zc?.offsetHeight){box.style.bottom=(container.clientHeight-zc.offsetTop+8)+'px';box.style.right=(container.clientWidth-zc.offsetLeft-zc.offsetWidth)+'px';
  if(zb)container.style.setProperty('--plan-ctl',zb.offsetWidth+'px')}
 if(box.dataset.key!==key){box.dataset.key=key;
  box.innerHTML=[...p.levels].sort((a,b)=>b-a).map(l=>`<button type="button" data-level="${l}" aria-pressed="${l===lv}" title="${rrPlanLevelName(l,p)}">${rrPlanLevelChip(l)}</button>`).join('');
  box.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{rrPlanLevel.set(name,Number(b.dataset.level));rrDrawPlans()}));
 }
 // scale bar (db.info): a round length about 80 px long, in the network legend's place while a station map is open
 let bar=document.getElementById('planScale');
 if(!bar){bar=document.createElement('div');bar.id='planScale';bar.className='plan-scale';bar.setAttribute('aria-hidden','true');container.append(bar)}
 {const ppk=rrPlanPxPerKm(),m=[10,20,50,100,200,500,1000].find(v=>v/1000*ppk>=60)||1000;bar.innerHTML=`<span class="plan-scale-row"><span class="plan-scale-bar" style="width:${(m/1000*ppk).toFixed(1)}px"></span>${m<1000?m+' m':'1 km'}</span>`}
 let cr=document.getElementById('planCredit');
 if(p.surroundings_source==='osm'){if(!cr){cr=document.createElement('div');cr.id='planCredit';cr.className='plan-credit';container.append(cr)}
  if(cr.dataset.loc!==rrActiveLocale){cr.dataset.loc=rrActiveLocale;cr.innerHTML=`<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" data-rr-fr="© les contributeurs d’OpenStreetMap">${rrActiveLocale==='fr'?'© les contributeurs d’OpenStreetMap':'© OpenStreetMap contributors'}</a>`}}else cr?.remove();
 let note=document.getElementById('planNote');
 document.getElementById('planFrame')?.remove();
 // closing the station map (owner 2026-12-17: "no station name, just one close button top right corner"): one map control,
 // the zoom and level controls' 38 px tile, on their right edge, as far from the top as the zoom row is from the bottom
 if(!note||note.tagName!=='BUTTON'){note?.remove();note=document.createElement('button');note.type='button';note.id='planNote';note.className='plan-close';note.addEventListener('click',rrPlanExit);container.append(note)}
 if(note.dataset.key!==key){note.dataset.key=key;note.setAttribute('aria-label',rrPlanT('Close the station map'));
  note.innerHTML='<svg class="rr-action-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-xmark"/></svg>'}
}
// cards on the map (DB Info style): a platform's next trains, a facility's hours
function rrPlanCloseCard(){rrPlanCard?.el.remove();rrPlanCard=null}
function rrPlanPlaceCard(){
 const {el,anchor}=rrPlanCard,s=rrProjectScreenPoint(...anchor),r=el.getBoundingClientRect();
 // cards stay clear of the map's controls: the close button and control column (right) and the bottom row
 const ctl=(parseFloat(getComputedStyle(container).getPropertyValue('--plan-ctl'))||38)+16+8,top0=16+ctl-8+8;
 el.style.left=Math.max(16,Math.min(W-r.width-ctl,s.x-r.width/2))+'px';el.style.top=Math.max(top0,Math.min(H-r.height-ctl,s.y+18))+'px';
}
function rrPlanShowCard(html,anchor){
 rrPlanCloseCard();const el=document.createElement('div');el.className='plan-card';el.innerHTML=html+`<button type="button" class="plan-card-close" aria-label="${rrPlanT('Close')}"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-ui-xmark"/></svg></button>`;
 container.append(el);rrPlanCard={el,anchor};rrPlanPlaceCard();
 el.querySelector('.plan-card-close').addEventListener('click',rrPlanCloseCard);
 return el;
}
function rrPlanFaceAnchor(name,face){const p=rrPlans.get(name),pl=p?.platforms.find(x=>x.faces.includes(face));return pl&&{pl,xy:pl.label}}
function rrPlanFaceCard(name,face){
 const hit=rrPlanFaceAnchor(name,face);if(!hit)return;
 rrPlanFocus={station:name,face};rrPlanLevel.set(name,hit.pl.level);
 const next=upcoming(name).filter(t=>String(rrPlatformAt(t,name))===face&&statusTone(t.status)!=='cancelled').slice(0,3);
 const p=rrPlans.get(name),pl=hit.pl;
 rrPlanFocus={station:name,face};
 // walking time to the nearest entrance (75 m a minute) and the step-free way
 const ents=p.pois.filter(q=>q.fac==='Entrance'),[sx,sy]=pl.label;
 const nearest=ents.reduce((b,q)=>{const d=Math.hypot(q.x-sx,q.y-sy);return !b||d<b.d?{q,d}:b},null);
 const walk=nearest?Math.max(1,Math.round(nearest.d/RR_UNITS_PER_KM*1000*1.3/75)):null;
 const lift=pl.level!==0&&p.links.some(k=>k.kind==='lift'&&k.levels.includes(pl.level));
 const facts=(walk?rrPlanFact('way-out',rrPlanFr(`${walk} min to Way out ${nearest.q.exit}`,`${walk} min jusqu’à la sortie ${nearest.q.exit}`)):'')
  +(pl.level===0?rrPlanFact('wheelchair',rrPlanFr('Step-free','Sans marche')):lift?rrPlanFact('lift',rrPlanFr('Step-free by lift','Sans marche par ascenseur')):'');
 const rows=next.map(t=>`<button type="button" class="plan-dep" data-train="${t.id}"><span class="route-dep-time">${stopTimeMarkup(t,t.hereIndex,null)}</span>${rrBadge(t)}<span class="plan-dep-dest">${rrStnText(t.dest)}</span></button>`).join('');
 const el=rrPlanShowCard(`<div class="plan-card-head"><span class="plan-face-chip">${face}</span><strong>${rrPlanT('Platform')} ${face}</strong>${rrPlanLevelLine(pl.level,p)}</div>${facts?`<ul class="plan-facts">${facts}</ul>`:''}<h4 class="plan-card-h">${rrPlanT('Next departures')}</h4>${rows?`<div class="plan-deps">${rows}</div>`:''}${rows?'':`<p class="plan-card-none">${rrPlanT('No more departures today.')}</p>`}`,hit.xy);
 el.querySelectorAll('.plan-dep').forEach(b=>b.addEventListener('click',()=>{const t=upcoming(name).find(x=>x.id===b.dataset.train);if(t){setCurrentStation(name);chooseTrain(t)}}));
 rrDrawPlans();
}
function rrPlanPoiCard(name,poi){
 const hours=STATION_HOURS[rrStationTier(name)]?.[poi.fac]||(poi.fac==='City check-in'?STATION_HOURS[rrStationTier(name)]?.['RR Services']:null);
 const st=hours?rrOpenStatus(hours):null,out=rrPlanLocOut(name,poi.fac,rrPlans.get(name).pois.filter(q=>q.fac===poi.fac).indexOf(poi));
 rrPlanFocus={station:name,fac:poi.fac};
 rrPlanShowCard(`<div class="plan-card-head"><span class="plan-poi-chip ${rrPlanPlate(poi.fac)}${poi.fac==='RR Services'?' is-rr':''}">${rrPlanIcon(poi.fac,0).replace(/ x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*"/,'')}</span><strong>${rrPlanT(pictoLabel(poi.fac))}</strong>${rrPlanLevelLine(poi.level,rrPlans.get(name))}</div>${out?`<p class="plan-card-status"><span class="fac-status is-out" data-rr-fr="Hors service aujourd’hui">Out of order today</span></p>`:st?`<p class="plan-card-status"><span class="fac-status${st.open?' open':''}">${st.text}</span></p>`:''}`,[poi.x,poi.y]);
 rrDrawPlans();
}
// fly the main map to a plan (optionally a platform or facility) at a readable scale
function rrOpenStationPlan(name,{face=null,fac=null,sections=null,conn=null,level:want=null}={}){
 const p=rrPlans.get(name);if(!p)return false;
 let at=p.anchor,level=p.home_level??0,ppk=0;
 if(face){const hit=rrPlanFaceAnchor(name,face);if(hit){at=hit.xy;level=hit.pl.level;ppk=2800}}
 if(fac){const poi=p.pois.find(x=>x.fac===fac);if(poi){at=[poi.x,poi.y];level=poi.level;ppk=3200}}
 const cn=conn&&p.connections?.find(c=>c.mode===conn);if(cn){at=[cn.x,cn.y];level=cn.level;ppk=2800}
 if(want!=null)level=want;
 rrPlanMode=true;rrPlanLevel.set(name,level);rrPlanFocus=face?{station:name,face,sections}:fac?{station:name,fac}:null;
 const place=()=>{
  if(!ppk){const b=rrPlanFitZoom(name);p._bbox&&(at=[(p._bbox[0]+p._bbox[2])/2,(p._bbox[1]+p._bbox[3])/2]);zoom=b}
  else zoom=Math.max(rrPlanFitZoom(name),Math.min(ppk,RR_PLAN_PX_PER_KM)/(RR_UNITS_PER_KM*fit));const sc=fit*zoom;
  panX=W/2-at[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-at[1]*sc-((H-graphHeight*sc)/2-minY*sc);
  rrPlanCloseCard();updateWorld();
  if(face)rrPlanFaceCard(name,face);else if(cn)rrPlanConnCard(name,cn);else if(fac){const poi=p.pois.find(x=>x.fac===fac);if(poi)rrPlanPoiCard(name,poi)}
 };
 // phones: close the details sheet and show the map, as the site's "show on map" does
 if(matchMedia('(max-width:750px)').matches){app.classList.remove('detail-open');rrSetPhoneView(true,false);requestAnimationFrame(()=>{resize();place()})}
 else place();
 return true;
}
container.addEventListener('pointerdown',e=>{if(rrPlanCard&&!rrPlanCard.el.contains(e.target)&&!e.target.closest?.('.plan-face,.plan-poi,.plan-conn'))rrPlanCloseCard()});
// Station information (owner 2026-12-17 "station layout is a feature limited to few stations for a considerable period
// of time - how to integrate well?"): ONE card structure for every station - hero (name, hours, actions), Services,
// Facilities - and the map is an enhancement inside it, never a parallel section. A station with a map gains:
//  1. a compact "Station map" card straight after the hero: the small plan that opens the map, its platforms, and
//     where onward transport leaves from (the only map facts with no home elsewhere in the card);
//  2. in Facilities, each row it can locate carries its level(s) and opens the map at it.
// A station without a map shows exactly the same card minus those additions - no placeholder, no "coming soon".
// (Replaces the earlier what's-where list with category filters, which repeated Facilities and pushed the hero down.)
// Availability per location (owner 2026-12-17, db.info lift status): each lift, escalator, toilet and ticket-machine
// location has its own daily status, simulated like the site's station faults (rrStationFault: a station's faulty
// facility takes its first location out). Facilities list: green = every location works, amber = some out of order,
// red = all out of order; grey stays for "closed" by opening hours (planned), no dot where there is no live status
const RR_PLAN_STATUS_RATE={'Lift':4,'Escalator':4,'Toilet':3,'Accessible Toilet':3,'Ticket machines':5};
function rrPlanLocs(name,fac){const p=rrPlans.get(name);return fac==='Lift'||fac==='Escalator'?p.links.filter(k=>k.kind===fac.toLowerCase()):p.pois.filter(q=>q.fac===fac)}
function rrPlanLocOut(name,fac,i){if(!(fac in RR_PLAN_STATUS_RATE))return false;if(i===0&&rrStationFault(name)?.facility===fac)return true;return rrHash(RR_DAY_KEY+'|loc|'+name+'|'+fac+'|'+i)%100<RR_PLAN_STATUS_RATE[fac]}
function rrPlanAvail(name,fac){if(!(fac in RR_PLAN_STATUS_RATE))return null;const L=rrPlanLocs(name,fac);if(!L.length)return null;return {n:L.length,out:L.filter((_,i)=>rrPlanLocOut(name,fac,i)).length}}
const RR_PLAN_MANY=new Set(['Toilet','Accessible Toilet','Ticket machines','Information','Café','Restaurant','Lift','Escalator','Stairs','Water fountain','Seating','Cycle parking','Baby Changing']);
const rrPlanLevelChips=levels=>`<span class="plan-dir-levels">${[...new Set(levels)].sort((a,b)=>b-a).map(l=>`<span class="plan-dir-level">${rrPlanLevelChip(l)}</span>`).join('')}</span>`;
// Map and facilities together (owner 2026-12-17 "map & facilities together"): a map station adds its plan to the cards
// every station already has, in the order the site already uses (Services, Onward travel, Facilities - owner 2026-11-23):
//  - Onward travel: the plan's connections (the card every station with connections has), each row with its level and
//    opening the map at it;
//  - Facilities: opens with the small plan and the platforms, then the usual groups, each row with where it is and
//    whether it works. A station without a map shows the same cards without these additions.
function rrPlanDirectory(name){
 const p=rrPlans.get(name);detail.querySelectorAll('.plan-onward').forEach(e=>e.remove());
 const lvLine=l=>{const t=l===0?['Level G','Niveau 0']:[`Level ${l>0?l:'−'+(-l)}`,`Niveau ${l>0?l:'−'+(-l)}`];return `<small class="fac-count" data-rr-fr="${t[1]}">${t[0]}</small>`};
 // Facilities - onward travel is its first group (owner 2026-12-17, db.info): the plan's connections fill it where the station
 // has none of its own; each row carries its level and opens the map at it
 const fac=detail.querySelector('.station-facilities');if(!fac)return;
 let onward=fac.querySelector('.station-onward');
 if(!onward&&p.connections?.some(c=>c.mode!=='cycle')){
  fac.querySelector('.rr-card-title').insertAdjacentHTML('afterend',`<h4 class="rr-card-sub station-onward-sub plan-onward" data-rr-fr="Correspondances">Onward travel</h4><div class="station-services station-onward plan-onward">${p.connections.filter(c=>c.mode!=='cycle').map(c=>rrConnRow([c.mode,c.name],name).replace('<div class="station-svc station-conn"',`<div class="station-svc station-conn" data-plan-conn="${c.mode}"`).replace(`<span>${c.name}</span>`,`<span data-rr-fr="${c.name_fr||c.name}">${c.name}</span>`)).join('')}</div>`);
  onward=fac.querySelector('.station-onward')}
 onward?.querySelectorAll('.station-conn').forEach(r=>{const c=p.connections?.find(q=>q.mode===(r.dataset.planConn||r.dataset.mode));if(!c)return;
  r.querySelector('.station-svc-name')?.insertAdjacentHTML('beforeend',lvLine(c.level));r.classList.add('fac-locatable');r.setAttribute('role','button');r.tabIndex=0;
  const go=()=>rrOpenStationPlan(name,{conn:c.mode});r.addEventListener('click',go);r.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})});
 // then the map's way in and the platforms, above the groups
 const faces=[...new Set(p.platforms.flatMap(x=>x.faces))].sort((a,b)=>(parseInt(a)||99)-(parseInt(b)||99)||a.localeCompare(b));
 fac.classList.add('plan-dir');
 // one way into the station map (owner 2026-12-17: "don't see the need to show this window"): a button like the hero's actions
 fac.querySelector('.rr-card-title').insertAdjacentHTML('afterend',`<button type="button" class="station-action plan-dir-open"><svg class="rr-action-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-map"></use></svg><span data-rr-fr="Plan de la gare">Station map</span><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>
  <h4 class="rr-card-sub plan-dir-platforms" data-rr-fr="Quais">Platforms</h4><div class="plan-dir-faces" role="group" aria-label="Platforms">${faces.map(f=>`<button type="button" class="plan-dir-face" data-face="${f}" aria-label="Platform ${f}">${f}</button>`).join('')}</div>`);
 fac.querySelectorAll('.plan-dir-face').forEach(b=>b.addEventListener('click',()=>rrOpenStationPlan(name,{face:b.dataset.face})));
 // the card's title says what it holds (owner 2026-12-17: "if map available: Map and facilities")
 const ttl=fac.querySelector('.rr-card-title');ttl.textContent='Map and facilities';ttl.dataset.rrFr='Plan et équipements';
 // category filters, as db.info's: All plus one chip per facility group in this card; a chip shows that group alone
 const groups=[...fac.querySelectorAll('.rr-card-sub')].filter(h=>!h.classList.contains('plan-dir-platforms')&&(h.nextElementSibling?.classList.contains('station-picto-grid')||h.nextElementSibling?.classList.contains('station-onward')));
 if(groups.length>1){
  const bar=document.createElement('div');bar.className='plan-dir-filter';bar.setAttribute('role','group');bar.setAttribute('aria-label','Show');bar.dataset.rrFrAria='Afficher';
  bar.innerHTML=[['all','All','Tout'],...groups.map((h,i)=>[String(i),h.textContent,h.dataset.rrFr||''])].map(([k,t,f],i)=>`<button type="button" class="plan-dir-chip" data-cat="${k}" aria-pressed="${i===0}"${f?` data-rr-fr="${f}"`:''}>${t}</button>`).join('');
  groups[0].before(bar);
  bar.querySelectorAll('.plan-dir-chip').forEach(b=>b.addEventListener('click',()=>{
   bar.querySelectorAll('.plan-dir-chip').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
   groups.forEach((h,i)=>{const off=b.dataset.cat!=='all'&&b.dataset.cat!==String(i);h.hidden=off;h.nextElementSibling.hidden=off;h.classList.toggle('is-first-shown',!off&&groups.slice(0,i).every(g=>g.hidden))})}));
 }
 fac.querySelector('.plan-dir-open').addEventListener('click',()=>rrOpenStationPlan(name));
}
{const base=fillStationInfo;fillStationInfo=function(name=currentStation,...rest){
 base(name,...rest);if(!rrPlans.has(name))return;
 rrPlanDirectory(name);
 // Facilities: every row the map can locate shows its level(s); a row without opening hours opens the map at it, a row
 // with hours keeps its hours panel, which carries "Show on station map"
 // One-off facilities (RR Services, city check-in, lounge, police - one, at a big station two) show just where they are;
 // facilities found throughout a station (toilets, ticket machines...) also say how many places (owner 2026-12-17)
 const levels=new Map();for(const q of rrPlans.get(name).pois){const k=pictoLabel(q.fac);if(!levels.has(k))levels.set(k,{fac:q.fac,lv:new Set(),n:0});const h=levels.get(k);h.lv.add(q.level);h.n++}
 for(const c of rrPlans.get(name).connections||[])if(c.mode==='cycle')levels.set(pictoLabel('Cycle parking'),{fac:'Cycle parking',lv:new Set([c.level]),n:1});   // cycle parking is a facility; the plan has it as a connection
 for(const [kind,fac] of [['lift','Lift'],['escalator','Escalator']]){const L=rrPlans.get(name).links.filter(k=>k.kind===kind);if(L.length)levels.set(pictoLabel(fac),{fac,lv:new Set(L.flatMap(k=>k.levels)),n:L.length})}
 // the list goes to one column here: each row carries a second line, so the narrow two-column layout would wrap names
 detail.querySelectorAll('.station-picto-grid').forEach(g=>g.classList.add('fac-located'));
 detail.querySelectorAll('.facility').forEach(tile=>{const label=tile.title||tile.dataset.fac&&pictoLabel(tile.dataset.fac)||tile.textContent.trim();const hit=levels.get(label);if(!hit)return;
  // one muted second line, so every row keeps the list's single height: where a one-off facility is, or how many
  // places a common one has (their levels are one tap away on the map)
  const floors=rrPlans.get(name).levels.filter(l=>(rrPlans.get(name).level_names?.[l]?.[0])!=='Footbridge'),everywhere=floors.every(l=>hit.lv.has(l));
  const av=rrPlanAvail(name,hit.fac);
  const lvs=[...hit.lv].sort((x,y)=>y-x),txt=(l,g)=>l===0?g:l>0?String(l):'−'+(-l),lv=lvs.map(l=>txt(l,'G')).join(', '),lvFr=lvs.map(l=>txt(l,'0')).join(', ');
  // second line: a fault first; else where a one-off facility is, or how many places a common one has; nothing when it
  // is on every level (owner: "if facilities available on every level - no need to specify")
  const sub=av?.out===av?.n&&av?['Out of order','Hors service']:av?.out?[`${av.out} of ${av.n} out of order`,`${av.out} sur ${av.n} hors service`]
   :hit.fac==='Lift'?['Every platform','Tous les quais']:everywhere?null:RR_PLAN_MANY.has(hit.fac)&&hit.n>1?[`${hit.n} locations`,`${hit.n} emplacements`]:[`${hit.lv.size>1?'Levels':'Level'} ${lv}`,`Niveau${hit.lv.size>1?'x':''} ${lvFr}`];
  if(sub)tile.querySelector(':scope>span:not(.fac-icon)')?.insertAdjacentHTML('beforeend',`<small class="fac-count${av?.out?(av.out<av.n?' is-partial':' is-out'):''}" data-rr-fr="${sub[1]}">${sub[0]}</small>`);tile.classList.add('fac-has-level');
  if(av){let d=tile.querySelector('.fac-dot');const closed=d&&!d.classList.contains('open')&&!d.classList.contains('fault');
   if(!closed){if(!d){tile.insertAdjacentHTML('beforeend','<i class="fac-dot" aria-hidden="true"></i>');d=tile.querySelector('.fac-dot')}
    d.className='fac-dot '+(av.out===0?'open':av.out<av.n?'partial':'fault')}}
  if(tile.tagName==='DIV'){tile.classList.add('fac-locatable');tile.setAttribute('role','button');tile.tabIndex=0;
   const go=()=>rrOpenStationPlan(name,{fac:hit.fac});tile.addEventListener('click',go);tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})}});
}}
{const base=rrFacilityDetail;rrFacilityDetail=function(f,hours){
 const html=base(f,hours),p=rrPlans.get(rrFacStation);
 if(!p?.pois.some(x=>x.fac===f))return html;
 return html.replace(/<\/div>$/,`<button type="button" class="fac-map-link" data-fac-map="${f}">Show on station map</button></div>`);
}}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-fac-map]');if(b){e.preventDefault();rrOpenStationPlan(rrFacStation,{fac:b.dataset.facMap});return}
 // a board's platform number opens that platform on the station map
 const plat=e.target.closest?.('#board .platform,.route-dep-plat');
 if(plat&&rrPlans.has(currentStation)){const face=plat.textContent.trim();if(rrPlanFaceAnchor(currentStation,face)){e.stopPropagation();e.preventDefault();rrOpenStationPlan(currentStation,{face})}}
},true);

{const base=rrApplyLocale;rrApplyLocale=function(code){base(code);if(rrPlans.size){rrPlanCloseCard();rrDrawPlans()}}}
// this file loads after the app: a Station information panel already open (deep link #station/…) is rebuilt once so a
// station with a map gets its map card and located facilities
{const open=detail?.querySelector('.station-hero')?.dataset.station;if(open&&rrPlans.has(open))fillStationInfo(open)}
