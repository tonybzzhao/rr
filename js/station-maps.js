/* Station maps (pilot, 2026-12-17). The national map keeps zooming into a station: tracks, platforms, water and structures
   are drawn from the GIS (R38 rail_network.gpkg, Water_Display) at true position, length and orientation; only the station
   building, passages and facility positions are a planned layout, and the map says so. One map from country to platform
   (Google Maps indoor / DB Info style): a level stack appears beside the zoom buttons, platforms open their next departures,
   facilities are located from Station information, and a board's platform number opens that platform. Data: RR_STATION_PLANS
   (js/station-plans.js, built by _work/station_maps_claude/build.py), site units. */
const RR_PLAN_PX_PER_KM=6000;          // deepest zoom at a mapped station (6 px per metre): deep enough that every feature shows, nudged clear of its neighbours (owner 2026-12-17)
const RR_PLAN_SHOW_PX_PER_KM=180;      // the plan fades in from here (the network's own deepest zoom is 60 px/km)
const RR_PLAN_DETAIL_PX_PER_KM=1500;   // platform section letters from here
const RR_PLAN_POI_PX_PER_KM=2000;      // secondary facility symbols from here; platforms, way outs, connections and primary facilities show at every zoom (owner 2026-12-18 "why no icon when fully zoomed out?"), as DB Info shows platforms and exits first
// shown on the map at facility zoom; the rest appear when located from Station information (DB Info: key services first)
const RR_PLAN_OPEN_SPACE=new Set(['building','concourse','underpass','footbridge','mezzanine']);   // walkable open space: merged where connected
const RR_PLAN_FOCUS_GROW=1.27;   // the marker in focus grows rather than taking an outline: one solid plate, as a sign (owner 2026-12-17)
const RR_PLAN_CORE=new Set(['Information','RR Services','Ticket machines','Toilet','Accessible Toilet','Changing Places','Café','Restaurant','Left luggage','First Class lounge','City check-in','Police','First aid']);
const rrPlans=new Map(Object.entries(typeof RR_STATION_PLANS==='undefined'?{}:RR_STATION_PLANS));
let rrPlanLevel=new Map(),rrPlanFocus=null,rrPlanCard=null;
const rrPlanPxPerKm=()=>fit*zoom*RR_UNITS_PER_KM;
const rrPlanFr=(en,fr)=>rrActiveLocale==='fr'?fr:en;
// the map container is not a locale root: map strings go through the site's own translation here; the panel's through its observer
const rrPlanT=s=>rrActiveLocale==='fr'?rrFrenchText(s):s;
const RR_PLAN_FR={'Levels':'Niveaux','Ground floor':'Rez-de-chaussée','Level 1':'Niveau 1','Level 2':'Niveau 2','Level −1':'Niveau −1','Level −2':'Niveau −2',
 'Tracks and platforms from GIS · building layout planned':'Voies et quais d’après le SIG · bâtiment projeté','Show on station map':'Voir sur le plan de la gare','Search shops, cafés and facilities':'Chercher boutiques, cafés et équipements','Search this station':'Chercher dans cette gare','Nothing found at this station':'Aucun résultat dans cette gare',
 'Station map':'Plan de la gare','Close':'Fermer','Below the station forecourt':'Sous le parvis de la gare','On the station forecourt':'Sur le parvis de la gare','Open the station map':'Ouvrir le plan de la gare','All':'Tout','Getting around':'Correspondances','Food and shops':'Restauration et boutiques','Services':'Services','Step-free':'Sans marche','Close the station map':'Fermer le plan de la gare','Next departures':'Prochains départs','Next trains':'Prochains trains','Open the station map':'Ouvrir le plan de la gare','Station map':'Plan de la gare','Platforms':'Voies','Way outs':'Sorties','Surroundings © OpenStreetMap contributors':'Environs © les contributeurs d’OpenStreetMap','Street level':'Rez-de-chaussée','Next train':'Prochain train','coaches':'voitures','sections':'secteurs','About':'Environ','to':'jusqu’à','the entrance':'l’entrée','step-free':'sans marche','step-free by lift':'sans marche par ascenseur','Main entrance':'Entrée principale','Rear entrance':'Entrée arrière','Lifts to every platform':'Ascenseurs vers tous les quais','Concourse':'Galerie','Show':'Afficher','Positions of the building, shops and connections are planned; tracks and platforms come from GIS.':'Bâtiment, commerces et correspondances projetés ; voies et quais d’après le SIG.','Platform':'Voie','Lift':'Ascenseur','Escalator':'Escalier mécanique','Stairs':'Escalier'};
{const base=rrFrenchText;rrFrenchText=function(src){const k=src?.trim();if(!k)return base(src);
 if(Object.hasOwn(RR_PLAN_FR,k))return src.replace(k,RR_PLAN_FR[k]);
 let m=/^Level (−?\d+) · (.+)$/.exec(k);if(m&&Object.hasOwn(RR_PLAN_FR,m[2]))return src.replace(k,`Niveau ${m[1]} · ${RR_PLAN_FR[m[2]]}`);
 if(typeof RR_PLAN_NUMBER!=='undefined'&&Object.hasOwn(RR_PLAN_NUMBER,k)){const r=RR_PLAN_NUMBER[k];return src.replace(k,k===r[1]?r[3]:r[2])}   // facility names by count
 m=/^Level (G|−?\d+)$/.exec(k);if(m)return src.replace(k,`Niveau ${m[1]==='G'?'0':m[1]}`);
 m=/^(\d+) shops and food outlets$/.exec(k);if(m)return src.replace(k,`${m[1]} boutiques et points de restauration`);
 m=/^(\d+) levels · (.+)$/.exec(k);if(m)return src.replace(k,`${m[1]} niveaux · ${m[2]}`);
 m=/^Platform (\w+)$/.exec(k);if(m&&base(src)===src)return src.replace(k,`Voie ${m[1]}`);
 m=/^Way out (\d+)$/.exec(k);if(m)return src.replace(k,`Sortie ${m[1]}`);   // the way-out squares' labels (English in the page, as the platform squares')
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
// Only explicit station actions open a district. Zoom stays within the active map.
let rrPlanMode=false;
const rrNetMaxZoom=rrMaxZoom;
rrMaxZoom=function(){return rrPlanMode?Math.max(rrNetMaxZoom(),RR_PLAN_PX_PER_KM/(RR_UNITS_PER_KM*(fit||1))):rrNetMaxZoom()};
/* Zooming out inside a station map stops at its widest view (owner 2026-12-17: "just keep maximum zoomed out"); only the
   close button returns to the route map. Clamping the factor here, before the cursor-anchored pan, keeps the view still:
   clamping the zoom afterwards let each wheel frame slide the view towards the cursor until it left the station. */
function rrPlanMinFactor(factor,from=zoom){
 const at=rrPlanMode&&factor<1&&(rrPlanHere||rrPlanAtCentre()),zf=at&&rrPlanZoomLimit(at);
 return zf?Math.max(factor,Math.min(1,zf/from)):factor}
{const base=rrSetMapScale;rrSetMapScale=function(factor,px=W/2,py=H/2,...rest){
 return base(rrPlanMinFactor(factor),px,py,...rest)}}
{const base=rrAnimateZoom;rrAnimateZoom=function(factor,x=W/2,y=H/2){
 factor=rrPlanMinFactor(factor,rrZoomMotion?.target??zoom);
 if(factor===1&&!rrZoomMotion)return;
 return base(factor,x,y)}}
// the widest view of a station map: the whole station (platforms, halls, square) with a small margin (db.info, airport maps)
// Use the same passenger footprint for every floor, including interchange exits.
// The opening view and widest zoom sit halfway between station and district.
function rrPlanZoomLimit(name){return rrPlanFitZoom(name)}
function rrPlanFitZoom(name){
 const p=rrPlans.get(name);if(!p)return 0;
 if(!p._bbox){
  const boxes=[...p.platforms,...p.areas].map(x=>rrPlanBox(x.d));
  for(const q of [...p.pois.filter(q=>q.fac==='Entrance'),...(p.connections||[])])
   if(Number.isFinite(q.x)&&Number.isFinite(q.y))boxes.push([q.x,q.y,q.x,q.y]);
  p._bbox=[Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),
           Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
 }
 const [x0,y0,x1,y1]=p._bbox,gap=Math.min(20,Math.max(15,Math.min(W,H)*.027));
 const tight=Math.min(RR_PLAN_PX_PER_KM/RR_UNITS_PER_KM,Math.max(1,W-2*gap)/(x1-x0),Math.max(1,H-2*gap)/(y1-y0));
 if(!p.nativeDistrict)return tight/(fit||1);
 const [x,y,u,v]=p.window;
 const wide=Math.max(W/Math.abs(x-u),H/Math.abs(y-v),RR_PLAN_SHOW_PX_PER_KM*1.8/RR_UNITS_PER_KM);
 // Each wheel step multiplies the scale, so halfway in zoom is the geometric mean.
 // Keep an asymmetric station centred without exposing a district edge on tall screens.
 const cx=(x0+x1)/2,cy=(y0+y1)/2;
 const cover=Math.max(W/(2*Math.min(Math.abs(cx-x),Math.abs(cx-u))),H/(2*Math.min(Math.abs(cy-y),Math.abs(cy-v))));
 return Math.min(tight,Math.max(cover,Math.sqrt(tight*wide)))/(fit||1);
}
// fit inside a station map frames that station: its widest view, centred on the station (owner 2026-12-18 "fit to frame won't
// fit to centre of station" - the network's fit reset to the country and the frame lock left the view at the frame's edge)
function rrPlanFrameStation(name){
 const p=rrPlans.get(name);if(!p)return;rrStopZoomMotion?.();if(rrPlanMode)rrPlanHere=name;zoom=rrPlanFitZoom(name);
 const c=p._bbox?[(p._bbox[0]+p._bbox[2])/2,(p._bbox[1]+p._bbox[3])/2]:p.anchor,sc=fit*zoom;
 panX=W/2-c[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-c[1]*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld()}
/* Fit frames what the map is showing (owner 2026-12-18): a station map its station, a route (train, line, journey or Local
   network) the route, and only the plain network the whole country. */
{const base=fitMap;fitMap=function(...a){const at=rrPlanMode&&(rrPlanHere||rrPlanAtCentre());if(at)return rrPlanFrameStation(at);
 if(!rrPlanMode&&(selectedPath.length||rrLocalSystemPoints().length)){rrStopZoomMotion();return focusRoute()}return base(...a)}}
$('zoomFit')&&($('zoomFit').onclick=()=>fitMap());
function rrPlanExit(){
 rrStopZoomMotion();
 const name=rrPlanHere||rrPlanAtCentre();rrPlanMode=false;rrPlanFocus=null;rrPlanCloseCard();
 const p=name&&rrPlans.get(name),c=p?p.anchor:null;zoom=rrNetMaxZoom();
 if(c){const sc=fit*zoom;panX=W/2-c[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-c[1]*sc-((H-graphHeight*sc)/2-minY*sc)}
 updateWorld()}
// a locked frame (owner 2026-12-17 "maximum zoomed out and pan, locked frame"): in a station map the view never zooms out
// past the whole station and never pans past the drawn map (its surroundings, else the plan window); it is left only by
// its close button - panning no longer drops back to the route map
let rrPlanHere=null;
let rrPlanDropped=[],rrPlanDrawn=new Set(),rrPlanStrain=0,rrPlanKs=new Map();   // features on screen at the deepest zoom that could not be placed - must stay empty
// choosing another station leaves the station map (its frame is locked to its own station): the network view then moves
// to the chosen station as usual
{const base=setCurrentStation;setCurrentStation=function(name,...rest){
 if(rrPlanMode&&rrPlanHere&&name!==rrPlanHere){rrStopZoomMotion();rrPlanMode=false;rrPlanHere=null;rrPlanFocus=null;rrPlanCloseCard()}
 return base(name,...rest)}}
function rrPlanClampPan(name){
 const p=rrPlans.get(name),f=p?.surroundings?.patch||p?.window;if(!f)return;
 const x0=Math.min(f[0],f[2]),x1=Math.max(f[0],f[2]),y0=Math.min(f[1],f[3]),y1=Math.max(f[1],f[3]);
 const sc=fit*zoom,ox=(W-graphWidth*sc)/2-minX*sc,oy=(H-graphHeight*sc)/2-minY*sc,hw=W/2/sc,hh=H/2/sc;
 let cx=(W/2-ox-panX)/sc,cy=(H/2-oy-panY)/sc;
 cx=x1-x0>=2*hw?Math.min(Math.max(cx,x0+hw),x1-hw):(x0+x1)/2;cy=y1-y0>=2*hh?Math.min(Math.max(cy,y0+hh),y1-hh):(y0+y1)/2;
 // As magnification decreases, return to the station even after an off-centre pinch.
 const [l,t,r,b]=p._bbox,midX=(l+r)/2,midY=(t+b)/2;
 const freedom=Math.max(0,zoom/rrPlanZoomLimit(name)-1);
 const bound=(v,mid,span)=>mid+Math.sign(v-mid)*Math.min(Math.abs(v-mid),span*freedom);
 cx=bound(cx,midX,r-l);cy=bound(cy,midY,b-t);
 panX=W/2-cx*sc-ox;panY=H/2-cy*sc-oy}
{const base=rrPlaceWorld;rrPlaceWorld=function(){
 if(!rrPlanMode)rrPlanHere=null;
 if(rrPlanMode){const at=rrPlanHere||rrPlanAtCentre(),zf=at&&rrPlanZoomLimit(at);rrPlanHere=at;
  if(at&&zoom<zf){const sc=fit*zoom,cx=(W/2-((W-graphWidth*sc)/2-minX*sc+panX))/sc,cy=(H/2-((H-graphHeight*sc)/2-minY*sc+panY))/sc;
   zoom=zf;const s2=fit*zoom;panX=W/2-cx*s2-((W-graphWidth*s2)/2-minX*s2);panY=H/2-cy*s2-((H-graphHeight*s2)/2-minY*s2)}
  if(at)rrPlanClampPan(at)}
 if(rrPlanMode&&!rrPlanHere){   // no station under the view at all (cannot happen once framed): back to the network
  // panned off the station: back to the network's limit around the same point
  rrPlanMode=false;const lim=rrNetMaxZoom();
  if(zoom>lim){const sc=fit*zoom,cx=(W/2-((W-graphWidth*sc)/2-minX*sc+panX))/sc,cy=(H/2-((H-graphHeight*sc)/2-minY*sc+panY))/sc;
   zoom=lim;const s2=fit*zoom;panX=W/2-cx*s2-((W-graphWidth*s2)/2-minX*s2);panY=H/2-cy*s2-((H-graphHeight*s2)/2-minY*s2)}
 }
 base()}}
function rrPlanEnsureLayers(){
 let world_=document.getElementById('planWorld');
 if(!world_){world_=se('g',{id:'planWorld','aria-hidden':'true'});$('routeWorld').before(world_)}   // inside the scaled world, under the selected route
 let lab=document.getElementById('planLabels');
 if(!lab){lab=se('g',{id:'planLabels',role:'group','aria-label':'Station map'});$('labelLayer').after(lab)}
 return [world_,lab];
}
function rrPlanCurrent(){
 // the plan nearest the view centre, if the zoom shows plans at all
 if(!rrPlanMode||rrPlanPxPerKm()<RR_PLAN_SHOW_PX_PER_KM)return null;
 let best=null,bd=Infinity;
 for(const [name,p] of rrPlansInView()){const s=rrProjectScreenPoint(...p.anchor),d=Math.hypot(s.x-W/2,s.y-H/2);if(d<bd){bd=d;best=[name,p]}}
 return best;
}
function rrPlanLevelOf(name){const p=rrPlans.get(name);return rrPlanLevel.get(name)??p.home_level??0}
{const base=drawMap;drawMap=function(){base();rrDrawPlans()}}
// while the map moves between redraws, the plan's markers ride the same transform as the network's labels (as the route map
// does), so they move with the map instead of standing still and jumping when the redraw comes
{const base=rrPlaceWorld;rrPlaceWorld=function(){base();const pl=document.getElementById('planLabels');if(pl&&pl.childElementCount){const t=labels.getAttribute('transform');t?pl.setAttribute('transform',t):pl.removeAttribute('transform')}}}
// ks: one marker size for the whole view (owner 2026-12-17 "when full zoom size adjustment i mean ALL"): at the deepest zoom,
// a view in which any marker would have to move far from its place is drawn again with every marker at 85 %, then 70 %
function rrDrawPlans(ks=1){
 if(!rrPlans.size||!W)return;
 const kKey=rrPlanHere&&rrPlanPxPerKm()>=RR_PLAN_PX_PER_KM*.98?rrPlanHere+'|'+rrPlanLevel.get(rrPlanHere):null;   // full zoom: the size a station level
 if(kKey&&ks===1)ks=rrPlanKs.get(kKey)||1;                                                                    // settled on stays while panning
 rrPlanStrain=0;rrPlanDropped=[];
 const [g,lab]=rrPlanEnsureLayers();lab.replaceChildren();lab.removeAttribute('transform');   // labels: drawn afresh in screen space, like the network's labels
 // Geometry is drawn once and then only moves (owner 2026-12-17 "improve map rendering ... learn from your route map"): as the
 // route map's tracks, the plan's areas, platforms, tracks and street surroundings sit in map units under the world transform,
 // so panning and zooming only change that transform. Rebuilding them on every redraw (each wheel step, each pause in a drag)
 // made the browser re-parse and re-rasterise ~600 paths and ~100 kB of path data each time. They are rebuilt only when what
 // they show changes: the stations in view, a level, the surroundings arriving, or the platform in focus.
 const ppk=rrPlanPxPerKm(),on=rrPlanMode&&ppk>=RR_PLAN_SHOW_PX_PER_KM;
 map.classList.toggle('plan-on',on);container.classList.toggle('plan-mode',on);
 const cur=rrPlanCurrent();rrPlanControls(cur);
 if(!on){rrPlanCloseCard();g.replaceChildren();delete g.dataset.key;return}
 const fade=Math.min(1,(ppk-RR_PLAN_SHOW_PX_PER_KM)/(RR_PLAN_SHOW_PX_PER_KM*.8));
 g.style.opacity=lab.style.opacity=fade.toFixed(3);
 const detail=ppk>=RR_PLAN_DETAIL_PX_PER_KM;
 const inView=[...rrPlansInView(80)];
 const shopFocus=rrPlanFocus?.fac&&rrPlans.get(rrPlanFocus.station)?.pois.some(q=>q.unit!=null&&q.fac===rrPlanFocus.fac);
 const worldKey=(ppk>=2100?'paint:':'base:')+inView.map(([n,p])=>`${n}:${rrPlanLevelOf(n)}:${p.surroundings?1:0}`).join('|')+'#'+(rrPlanFocus?.face?rrPlanFocus.station+'/'+rrPlanFocus.face:'')+(shopFocus?`#${rrPlanFocus.station}/${rrPlanFocus.fac}/${rrPlanFocus.at??'all'}`:'');
 const keep=g.dataset.key===worldKey;if(!keep){g.replaceChildren();g.dataset.key=worldKey}
 for(const [name,p] of inView){
  const lv=rrPlanLevelOf(name),cls=l=>l===lv?'':' plan-off';
  const add=(parent,tag,attrs)=>{const n=se(tag,attrs);parent.append(n);return n};
  // only the level in view is drawn (owner 2026-12-17: "do not show stuff from other levels"); above or below street level
  // the plan sits on a blank sheet, as airport and station floor maps do; the street surroundings belong to street level
  const here=x=>x.level===lv;
  const mark=(g,q)=>{const i=p.pois.indexOf(q);g.dataset.item=i>=0?'poi'+i:'link'+p.links.indexOf(q);
   g.dataset.floors=(q.levels??[q.level]).join(',');g.dataset.site=name;return g};
  // street level is the base map on every level (db.info): below ground it lies under a dark veil, for orientation only;
  // above ground (a viaduct or upper deck) it stays as bright as at street level, since the passenger looks out over it
  // (owner 2026-12-18 "no darken surroundings when above ground"); none of the station's features from other levels are drawn
  const sr=rrPlanSurroundings(p);   // asks for the surroundings the first time; they redraw the plan when they arrive
  if(!keep){const pg=add(g,'g',{class:'plan','data-station':name});   // geometry only when it changed (see above)
  // a generated base map (builder: basemaps/<station>.png) stands in for the OSM fabric: one image over the window, north up
  if(p.basemap){const [bx,by,bw,bh]=p.basemap.box;add(pg,'image',{href:p.basemap.href,x:bx,y:by,width:bw,height:bh,preserveAspectRatio:'none',class:'plan-basemap'})}
  if(sr&&p._district){pg.append(p._district)}
  else if(sr&&!p.basemap){const sg=add(pg,'g',{class:'plan-surr'});
   if(p.trackDrawing)p._district=sg;
   {const [x0,y0,x1,y1]=sr.patch;add(sg,'rect',{x:Math.min(x0,x1),y:Math.min(y0,y1),width:Math.abs(x1-x0),height:Math.abs(y1-y0),class:'plan-surr-ground'})}
   if(sr.reserve)add(sg,'path',{d:sr.reserve,class:'bank-reserve'});if(sr.piers)add(sg,'path',{d:sr.piers,class:'bank-pier'});
   if(sr.water)add(sg,'path',{d:sr.water,class:'plan-water'});
   if(sr.streams)add(sg,'path',{d:sr.streams,class:'plan-water plan-surr-stream'});
   if(lv===0&&sr.railway)add(sg,'path',{d:sr.railway,class:'plan-surr-rail'});
   for(const key of ['pavement','esplanade','quaywalk','quayedge','pier','pontoon','beacon'])if(sr[key])add(sg,'path',{d:sr[key],class:'native-'+key});
   if(sr.square)add(sg,'path',{d:sr.square,class:'native-square'});if(sr.parks)add(sg,'path',{d:sr.parks,class:'plan-surr-park'});
   if(sr.buildings)add(sg,'path',{d:sr.buildings,class:'plan-surr-building'});
   if(sr.carriageway){
    add(sg,'path',{d:sr.carriageway,class:'native-carriageway','fill-rule':'evenodd'});
    if(sr.streetStyle){
     sg.classList.add('hierarchy');
     for(const key of ['bankWall','bankWalk'])if(sr[key])add(sg,'path',{d:sr[key],class:'native-'+key});
     for(const role of ['Distributor road','Quayside','Main road','Primary route']){
      const groups=new Map();
      for(const t of sr.streets)if(t.role===role)groups.set(t.w,(groups.get(t.w)||'')+t.d);
      for(const [width,d] of groups)add(sg,'path',{d,class:role==='Main road'||role==='Primary route'?'street-main':'street-feeder','stroke-width':width*.88});
     }
    }
   }
   else{
   for(const t of sr.streets)add(sg,'path',{d:t.d,class:'plan-street-casing','stroke-width':t.w+.0035});
   for(const t of sr.streets)add(sg,'path',{d:t.d,class:'plan-street plan-street-'+(t.w<.02025?'small':t.class),'stroke-width':t.w});
   }
   // railway structures as real maps draw them (OSM, swisstopo, db.info): surface track on railway land, road bridges
   // with dark parapets over it, a viaduct as a deck with parapets above the streets
   const rl=sr.rail||{};
   if(lv===0&&rl.surface&&!p.surfaceDrawing)add(sg,'path',{d:rl.surface,class:'plan-surr-track'});

   if(!p.trackDrawing&&lv===1&&sr.deck)add(sg,'path',{d:sr.deck,class:'plan-surr-deck'});
   for (const kind of (p.trackDrawing||ppk>=2100?['roof','masonryBlock','ridge','skylight','towers','median','mews','crosswalk']:['masonryBlock','towers','median','mews']))if(sr[kind])add(sg,'path',{d:sr[kind],class:'native-'+kind});
   if(!p.trackDrawing&&lv===1&&rl.viaduct)add(sg,'path',{d:rl.approach??rl.viaduct,class:'plan-surr-track'});
   /* tunnels only on the underground levels (owner 2026-12-17): a passenger at street level neither sees nor uses them */}
  if(p._district){p._district.classList.toggle('coarse',ppk<2100);p._district.classList.toggle('off-grade',lv!==0)}
  for(const w of p.water)add(pg,'path',{d:w.d,class:'plan-water'+(w.type==='line'?' plan-water-line':'')});
  // GIS context shapes stand in for a town only where the station has no drawn surroundings: over the OSM streets the
  // historic-core shade hid them as a bare band with a slanted edge (owner 2026-12-17)
  if(lv===0&&!p.surroundings_url)for(const c of p.context)add(pg,'path',{d:c.d,class:'plan-ctx plan-ctx-'+c.kind});
  if(lv!==0){
   if(lv<0){const [x0,y0,x1,y1]=sr?.patch||p.window;add(pg,'path',{d:`M${x0} ${y0}H${x1}V${y1}H${x0}Z`,class:'plan-veil'})}
   // below ground (owner 2026-12-17 "underground rail cutting surface road"; drawn as OSM and indoor maps do): the tunnel
   // is a faint dashed line that masks nothing - the streets read through it - and the station is a walled box around its
   // platforms; tracks stop at the box ends (build2 clip_below)
   const tube=lv===-3?sr?.rail?.deep:lv===-2?sr?.rail?.tunnel:null;if(!p.trackDrawing&&tube)add(pg,'path',{d:tube,class:'plan-surr-tunnel is-below'});
   if(!p.trackDrawing)for(const b of (p.boxes||[]).filter(here)){add(pg,'path',{d:b.d,class:'plan-ug-wall','stroke-width':b.w+.012});add(pg,'path',{d:b.d,class:'plan-ug-box','stroke-width':b.w})}}
  // A separate, level-specific approach drawing derived from this bank's R44 platform axes.
  for(const [i,bank] of (p.trackDrawing?.[lv]||[]).entries()){
   const art=add(pg,'g',{class:'plan-bank','pointer-events':'none'});
   if(bank.tube)add(art,'path',{d:bank.tube,class:'bank-tube'});

   if(!bank.tube)add(art,'path',{d:bank.deck,class:'bank-floor'});
   if(!bank.tube)add(art,'path',{d:bank.rim,class:'bank-edge'});
   add(art,'path',{d:bank.track,class:'bank-bed'});
   add(art,'path',{d:bank.track,class:'bank-rail'+(ppk>=2100?' is-close':'')});
   if(ppk>=2100)add(art,'path',{d:bank.track,class:'bank-gauge'});
   if(bank.stops)add(art,'path',{d:bank.stops,class:'bank-stop'});
  }
  {const biz=new Map(p.pois.filter(q=>q.unit!=null).map(q=>[q.unit,q]));   // a shop or food unit is its business's marker (owner 2026-12-17)
   // connected open space is one space (owner 2026-12-18 "if connected open space, merge these shapes instead of purely juxtaposing
   // them"): every hall, concourse, passage, footbridge and mezzanine of the floor is drawn outlines first, then fills on top, so
   // where two meet or overlap the seam is covered and only the outer edge of the whole space shows
   const open=(a,ai)=>here(a)&&!biz.has(ai)&&RR_PLAN_OPEN_SPACE.has(a.kind);
   for(const pass of ['edge','fill'])p.areas.forEach((a,ai)=>{if(open(a,ai))add(pg,'path',{d:a.d,class:pass==='edge'?'plan-open-edge':`plan-area plan-${a.kind} plan-open-fill`})});
   p.areas.forEach((a,ai)=>{if(!here(a)||open(a,ai))return;const q=biz.get(ai),fq=q&&rrPlanFocus?.station===name&&rrPlanFocus.fac===q.fac&&(rrPlanFocus.at==null||rrPlanLocs(name,q.fac).indexOf(q)===rrPlanFocus.at);
    const el=add(pg,'path',{d:a.d,class:`plan-area plan-${a.kind}${q?' plan-biz':''}${fq?' is-focus':''}`});
    if(q){mark(el,q);el.setAttribute('role','button');el.setAttribute('tabindex','0');el.setAttribute('aria-label',q.vendor);
     const open=e=>{e.stopPropagation();rrPlanToggle(rrPlanPoiSel(name,q),()=>rrPlanPoiCard(name,q))};el.addEventListener('click',open);el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}})}})}
  if(lv===0&&sr?.source==='native'){
   if(sr.walks)add(pg,'path',{d:sr.walks,class:'native-walks'});
   // Outdoor crossings share the street map. The near and far lifts have no indoor floor numbers.
   if(sr.footbridge){
    const layer=add(pg,'g',{class:'plan-surr hierarchy plan-crossing'});
    for(const [key,kind] of [['quayWalk','pavement'],['quayRoad','carriageway'],['footbridge','pier'],['cycleTrack','quayedge'],['bridgeCore','skylight']]){
     if(sr[key])add(layer,'path',{d:sr[key],class:'native-'+kind,'fill-rule':'evenodd'});
    }
   }
  }
  for(const l of p.lines.filter(here))if(!p.surfaceDrawing&&!(lv===1&&sr?.rail?.approach!=null))add(pg,'path',{d:l.d,class:'plan-line'});
  for(const pl of p.platforms.filter(here)){const el=add(pg,'path',{d:pl.d,class:'plan-platform'+(rrPlanFocus?.station===name&&pl.faces.includes(rrPlanFocus.face)?' is-focus':'')});el.dataset.faces=pl.faces.join(' ')}
  if(!p.trackDrawing){
   const routes=lv===0?p.surfaceDrawing:'';
   if(routes){const art=add(pg,'g',{class:'plan-bank'});
    add(art,'path',{d:routes,class:'bank-bed'});
    add(art,'path',{d:routes,class:'bank-rail'+(ppk>=2100?' is-close':'')});
    if(ppk>=2100)add(art,'path',{d:routes,class:'bank-gauge'});
   }
  }
   if(lv===0)for(const t of sr?.bridges||[]){add(pg,'path',{d:t.d,class:'plan-bridge-casing','stroke-width':t.w+.004});add(pg,'path',{d:t.d,class:'plan-street plan-street-'+(t.w<.02025?'small':t.class),'stroke-width':t.w})}
  for(const [key,d] of Object.entries(p.architecture?.[lv]||{}))if(ppk>=2100||!['roadpaint','tread','column','post','gate','stripe','seating','desk'].includes(key))add(pg,'path',{class:'native-core native-'+(key==='core'?'well':key),d});
    // The floor finish and wall cut are taken from the open space on this level only.
  const inside=sr?.indoor?.[lv];
  if(inside){
   const paint=kind=>{if(inside[kind])add(pg,'path',{d:inside[kind],class:'inside-'+kind,'pointer-events':'none','aria-hidden':'true'})};
   for(const k of ['floor','inlay','wall'])paint(k);
   if(ppk>=2100)for(const k of ['glass','counter','safety','liftwell','balustrade','door'])paint(k);
   paint('vestibule');
  }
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
  const bs=+((1+.4*Math.min(1,Math.max(0,(ppk-RR_PLAN_DETAIL_PX_PER_KM)/(RR_PLAN_PX_PER_KM-RR_PLAN_DETAIL_PX_PER_KM))))*ks*24/22).toFixed(3);   // markers are drawn on a 22 grid; at the normal zoom one is the list's 24 px icon (owner 2026-12-18 "same appearance, size")   // every marker's size: × ks, the view's one scale
  // the layout never depends on what is selected (owner 2026-12-18 "why icon when clicked shift location away?"): every marker is
  // placed in the same order, selected or not; a selected one stays exactly where it was, only enlarged and raised above the rest
  // at the deepest zoom every feature shows (owner 2026-12-17 "maximum zoomed in must show all features"): a marker that
  // would collide moves to the nearest free spot in rings round its true place (up to two marker widths); shallower zooms
  // still leave out what does not fit
  const maxZ=rrPlanPxPerKm()>=RR_PLAN_PX_PER_KM*.98;
  const wk=q=>{const sc_=fit*zoom;return Math.round((q.x-((W-graphWidth*sc_)/2-minX*sc_+panX))/sc_*1e4)+','+Math.round((q.y-((H-graphHeight*sc_)/2-minY*sc_+panY))/sc_*1e4)};   // a feature's map position (audit key)
  const spot=(q,w,h)=>{const r_=spot0(q,w,h);if(maxZ&&r_)rrPlanDrawn.add(name+'|'+lv+'|'+wk(q));return r_};
  const spot0=(q,w,h)=>{if(fits(q.x,q.y,w,h))return q;if(!maxZ)return null;
   for(const m of [.35,.55,.75])for(let i=0;i<12;i++){const a=i*Math.PI/6,x=q.x+Math.cos(a)*w*m,y=q.y+Math.sin(a)*h*m;if(fits(x,y,w,h))return {x,y}}   // a short step: still reads as that place
   const r0=Math.max(w,h);rrPlanStrain++;   // anything further misleads: the view is redrawn smaller, if it can be
   for(const m of [.6,.9,1.2,1.6,2])for(let i=0;i<12;i++){const a=i*Math.PI/6,x=q.x+Math.cos(a)*r0*m,y=q.y+Math.sin(a)*r0*m;if(fits(x,y,w,h))return {x,y}}
   if(q.x>w&&q.y>h&&q.x<W-w&&q.y<H-h)rrPlanDropped.push(name+'|'+lv+'|'+wk(q));return null};   // on screen yet unplaced: counted (audit)
  const plats=p.platforms.filter(x=>x.level===lv);   // one order whatever is selected
  // platform numbers in one row (owner 2026-12-18 "platform number here and there. make non-location-specific markers organized"):
  // a number marks a whole platform, not a place on it, so every sign of the level sits where its platform crosses one common line
  // across the tracks (a row when the tracks run up the view, a column when they run across). The line keeps its place on the map
  // (the middle of the planned spots) and moves only in whole steps: when a sign would leave the view, lie under a map control, or
  // cover a marker that is a real place (a lift, a way out, a section letter), which then keeps its true place
  const row=(()=>{if(plats.length<2||plats.some(pl=>!pl.axis?.length))return null;
   const ax=plats.map(pl=>pl.axis.map(c=>S_(...c)));let dx=0,dy=0;for(const q of ax){dx+=Math.abs(q.at(-1).x-q[0].x);dy+=Math.abs(q.at(-1).y-q[0].y)}
   const K=dy>=dx?'y':'x',U=K==='y'?'x':'y',ext=K==='y'?H:W,bh=26*bs,box=pl=>[(pl.faces.length*24+4)*bs,bh];
   const cross=(q,v)=>{for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i];if(a[K]!==b[K]&&(a[K]-v)*(b[K]-v)<=0){const t=(v-a[K])/(b[K]-a[K]);return {[U]:a[U]+t*(b[U]-a[U]),[K]:v}}}return null};
   const over=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.h+b.h)/2;
   const free=r=>!(r.x-r.w/2<4||r.y-r.h/2<4||r.x+r.w/2>W-4||r.y+r.h/2>H-4||taken.some(t=>over(r,t)));
   const real=[...p.pois.filter(q=>q.level===lv&&q.unit==null&&(!p.nativeDistrict||ppk>=RR_PLAN_POI_PX_PER_KM||q.fac==='Entrance'||RR_PLAN_PRIMARY.has(q.fac))).map(q=>S_(q.x,q.y)),...plats.flatMap(pl=>pl.sections.map(q=>S_(q.x,q.y)))];
   // home: the middle of the stretch every platform runs along, fixed on the map
   const lo=Math.max(...ax.map(q=>Math.min(...q.map(c=>c[K])))),hi=Math.min(...ax.map(q=>Math.max(...q.map(c=>c[K])))),
    v0=lo<=hi?(lo+hi)/2:plats.map(pl=>S_(...pl.label)[K]).sort((a,b)=>a-b)[plats.length>>1],step=bh+4*bs;
   const ns=[];for(let n=Math.ceil((bh-v0)/step);n<=Math.floor((ext-bh-v0)/step);n++)ns.push(n);ns.sort((a,b)=>Math.abs(a)-Math.abs(b)||a-b);
   // one row; where neighbours have no room side by side, k rows (up to eight) one sign apart, platforms taking the rows in turn across the tracks
   const order=ax.map((q,i)=>i).sort((a,b)=>{const ca=cross(ax[a],v0),cb=cross(ax[b],v0);return (ca?.[U]??0)-(cb?.[U]??0)});
   // A remote island can lie beyond the common cross-section. Keep the main bank in order.
   let partial=null;
   for(const k of [1,2,3,4,5,6,7,8]){let best=null;
    for(const n of ns){const at=new Array(plats.length).fill(null),put=[];let ok=true;
     for(const [r,i] of order.entries()){const c=cross(ax[i],v0+(n+r%k)*step);if(!c)continue;const [w,h]=box(plats[i]),b={x:c.x,y:c.y,w,h};
      if(!free(b)||put.some(t=>over(b,t))){ok=false;break}put.push(b);at[i]=c}
     if(!ok)continue;
     const miss=at.filter(c=>!c).length,hits=put.reduce((m,b)=>m+real.filter(r=>Math.abs(r.x-b.x)<b.w/2+11*bs&&Math.abs(r.y-b.y)<b.h/2+11*bs).length,0),sc=miss*1e3+hits*3+Math.abs(n);
     if(!best||sc<best.sc)best={sc,at};if(!miss&&!hits)break}
    if(best&&best.sc<1e3)return best.at;
    if(best&&(!partial||best.sc<partial.sc))partial=best}
   return partial&&partial.at.filter(Boolean).length>=Math.max(2,plats.length-1)?partial.at:null})();
  rrPlanSignRow=row&&{station:name,level:lv,faces:plats.map((pl,i)=>row[i]&&pl.faces[0]).filter(Boolean)};   // audit: the platforms whose number is on the row
  for(const [pi,pl] of [...plats.entries()].sort(([a],[b])=>Number(!!row?.[b])-Number(!!row?.[a]))){
   // one sign per platform, faces side by side as on an island platform's sign (DB/SBB style); signs never overlap: each
   // takes its planned spot or, if that is taken, the nearest free section along its own platform
   {const w=24,n=pl.faces.length,x0=-n*w/2,bw=(n*w+4)*bs,bh=26*bs;
    const c0=S_(...pl.label),alt=pl.sections.map(q=>S_(q.x,q.y)).sort((a,b)=>Math.hypot(a.x-c0.x,a.y-c0.y)-Math.hypot(b.x-c0.x,b.y-c0.y));
    const along=[];
    if(pl.axis?.length>1){
     const a=S_(...pl.axis[0]),b=S_(...pl.axis.at(-1)),dx=b.x-a.x,dy=b.y-a.y;
     for(let d=5;d<Math.hypot(dx,dy)/2-9;d+=5)for(const sign of [-1,1]){
      const t=.5+sign*d/Math.hypot(dx,dy);along.push({x:a.x+t*dx,y:a.y+t*dy})
     }
    }
    const near=[c0,...alt,...along],beside=[c0,...alt].flatMap(q=>[[0,-bh],[0,bh],[-bw,0],[bw,0]].map(([dx,dy])=>({x:q.x+dx,y:q.y+dy})));   // along the platform, else just beside it
    // no free spot: keep the planned spot unless it lies under a map control (a platform at the edge of the view: pan to it)
    const s=(row?.[pi]&&(taken.push({x:row[pi].x,y:row[pi].y,w:bw,h:bh}),row[pi]))||[...near,...beside].find(q=>fits(q.x,q.y,bw,bh))||(ctlN.some(r=>Math.abs(c0.x-r.x)<(bw+r.w)/2&&Math.abs(c0.y-r.y)<(bh+r.h)/2)?null:(taken.push({x:c0.x,y:c0.y,w:bw,h:bh}),c0));
    if(!s)continue;
    const sign=add(lab,'g',{class:'plan-sign'+cls(pl.level),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`});
    for(const [i,f] of pl.faces.entries()){const focus=rrPlanFocus?.station===name&&rrPlanFocus.face===f;
     const b=add(sign,'g',{class:'plan-face'+(focus?' is-focus':''),transform:`translate(${x0+i*w+w/2} 0)`,tabindex:pl.level===lv?'0':'-1',role:'button','aria-label':`${rrPlanT('Platform')} ${f}`});
     add(b,'rect',{x:-w/2+1,y:-11,width:w-2,height:22,rx:6});rrPlanBadgeText(b,f,0,0,rrPlanFs('--fs-body'));
     const open=e=>{e.stopPropagation();rrPlanToggle({station:name,face:f},()=>rrPlanFaceCard(name,f))};
     b.addEventListener('click',open);b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}});
    }}
  }
  // section letters after every sign, each only where it is clear of signs and other letters
  if(detail)for(const pl of plats)for(const sec of pl.sections){let s=S_(sec.x,sec.y);
   // a section is a small plate in the platform-number style (owner 2026-12-17): 16 px against the platform's 22 px
   s=spot(s,18*bs,18*bs);if(!s)continue;const g=add(lab,'g',{class:'plan-section',transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`});
   add(g,'rect',{x:-8,y:-8,width:16,height:16});rrPlanBadgeText(g,sec.letter,0,0,rrPlanFs('--fs-caption'))}
  const labelled=new Set();
  // a facility chosen in the list shows its places at any zoom (owner 2026-12-18); the others from the facility zoom on
  const chosen=f=>rrPlanFocus?.station===name&&rrPlanFocus.fac===f;
  for(const poi of p.pois.filter(q=>q.level===lv&&(q.unit==null||
    (chosen(q.fac)&&rrPlanFocus.at!=null&&rrPlanLocs(name,q.fac)[rrPlanFocus.at]===q)))){   // a unit business: its shape is its marker
   if(ppk<RR_PLAN_POI_PX_PER_KM&&!chosen(poi.fac)&&poi.fac!=='Entrance'&&!RR_PLAN_PRIMARY.has(poi.fac))continue;   // where it does not fit, the placer leaves it out
   let s=S_(poi.x,poi.y);
   if(poi.fac==='Entrance'){   // way out + its number only (owner 2026-12-17, official sign); destinations in the side card
    const nw=poi.exit==null?0:19,hit=rrPlanFocus?.station===name&&rrPlanFocus.door===p.pois.indexOf(poi);{const o=spot({x:s.x+nw/2*bs,y:s.y},(26+nw)*bs,26*bs);if(!o&&!hit)continue;if(o)s={x:o.x-nw/2*bs,y:o.y}}
    const e=add(lab,'g',{class:'plan-entrance'+cls(poi.level)+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,tabindex:poi.level===lv?'0':'-1',role:'button','aria-label':rrPlanExitName(poi)});
    add(e,'rect',{x:-11,y:-11,width:22+nw,height:22,rx:6});e.insertAdjacentHTML('beforeend','<svg x="-10" y="-10" width="20" height="20" viewBox="0 0 40 40" aria-hidden="true"><use href="#rr-picto-way-out"/></svg>');
    mark(e,poi);if(nw){add(e,'rect',{x:11,y:-8,width:16,height:16,rx:3,class:'plan-exit-no'});const f_=rrPlanFs('--fs-caption');rrPlanBadgeText(e,poi.exit,19,0,f_,'plan-exit-num',poi.exit>9?-.06*f_:0)}   // a square plate, the number in its centre; two digits a little tighter (owner 2026-12-18)
    const open=ev=>{ev.stopPropagation();rrPlanToggle({station:name,door:p.pois.indexOf(poi)},()=>rrPlanExitCard(name,poi))};e.addEventListener('click',open);e.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open(ev)}});continue}
   if(poi.fac==='Metro entrance'){if(poi.level!==lv)continue;s=spot(s,26*bs,26*bs);if(!s)continue;const e=add(lab,'g',{'data-floors':poi.level,'data-site':name,class:'plan-conn',transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`});
    add(e,'rect',{x:-11,y:-11,width:22,height:22,rx:6});e.insertAdjacentHTML('beforeend','<svg x="-10" y="-10" width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-underground"/></svg>');
    continue}
   const hit=rrPlanFocus?.station===name&&rrPlanFocus.fac===poi.fac&&(rrPlanFocus.at==null||rrPlanLocs(name,poi.fac).indexOf(poi)===rrPlanFocus.at);
   if((poi.unit==null&&!rrPlanHasFacility(name,poi.fac))||!rrPlanIcon(poi.fac)||!hit&&!maxZ&&!RR_PLAN_CORE.has(poi.fac))continue;
   {const o=poi.unit!=null?s:spot(s,26*bs,26*bs);if(!o&&!hit)continue;if(o)s=o}
   const b=add(lab,'g',{class:'plan-poi'+cls(poi.level)+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,tabindex:poi.level===lv?'0':'-1',role:'button','aria-label':rrPlanT(pictoLabel(poi.fac))});
   mark(b,poi);b.dataset.kind=poi.fac;const st=poi.fac in RR_PLAN_STATUS_RATE?rrPlanLocOut(name,poi.fac,p.pois.filter(q=>q.fac===poi.fac).indexOf(poi)):null;
   if(rrPlanOwnPlate(poi.fac)){b.classList.add('is-own');add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});b.insertAdjacentHTML('beforeend',rrPlanIcon(poi.fac,rrPlateSpan(poi.fac)))}
   else{const c_=rrPlanPlate(poi.fac);if(c_)b.classList.add(c_);if(poi.fac==='RR Services')b.classList.add('is-rr');add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});
    // accessibility plates as on the official sign (white edge line in dark theme: shapes.css);
    // the wide RR Services mark gets more side padding so it weighs the same as a square pictogram (owner 2026-12-17)
    b.insertAdjacentHTML('beforeend',rrPlanIcon(poi.fac,rrPlateSpan(poi.fac)))}
   if(st===true||st===false&&hit&&rrPlanCard&&rrPlanFocus?.at!=null)add(b,'circle',{cx:10,cy:-10,r:4.5,class:'plan-status '+(st?'is-out':'is-ok')});
   b.addEventListener('click',e=>{e.stopPropagation();rrPlanToggle(rrPlanPoiSel(name,poi),()=>rrPlanPoiCard(name,poi))});
  }
  // no floor or hall names on the map (db.info, Heathrow, Schiphol): the level picker and the side card name the floor
  for(const c of p.connections||[]){
   if(c.level!==lv)continue;   // every zoom: the placer leaves out what does not fit
   let s=S_(c.x,c.y);const hit=rrPlanFocus?.station===name&&rrPlanFocus.conn===c.mode&&!rrPlanFocus.bay;
   {const o=spot(s,26*bs,26*bs);if(!o&&!hit)continue;if(o)s=o}
   const b=add(lab,'g',{'data-floors':c.level,'data-site':name,'data-mode':c.mode,class:'plan-conn'+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,tabindex:'0',role:'button','aria-label':rrPlanConnName(c)});
   add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});b.insertAdjacentHTML('beforeend',`<svg x="-10" y="-10" width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${RR_PLAN_CONN_PICTO[c.mode]||'interchange'}"/></svg>`);
   const open=e=>{e.stopPropagation();rrPlanToggle({station:name,conn:c.mode},()=>c.bays&&ppk<3000?rrOpenStationPlan(name,{conn:c.mode}):rrPlanConnCard(name,c))};b.addEventListener('click',open);b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}});
  }
  if(lv===0&&ppk>=2250)for(const c of p.connections||[])for(const bay of c.bays||[]){
   const {x,y}=S_(bay.x,bay.y);
   const selected=rrPlanFocus?.station===name&&rrPlanFocus.conn===c.mode&&rrPlanFocus.bay===bay.letter;
   if(!fits(x,y,23,23)&&!selected)continue;
   const tag=add(lab,'g',{class:'plan-road-letter'+(selected?' is-focus':''),'data-floors':0,transform:'translate('+x+' '+y+')','aria-label':rrPlanFr('Bus stop ','Arrêt ')+bay.letter});
   add(tag,'circle',{r:9});
   add(tag,'text',{x:0,y:4,'text-anchor':'middle'}).textContent=bay.letter
  }
  const seen=[];
  // a lift or stair is shown on a floor only where that floor exists (inside one of its areas or on one of its platforms)
  // Only validated vertical cores are present, checked against every serving floor at build time.
  for(const k of p.links){if(ppk<RR_PLAN_POI_PX_PER_KM&&!chosen(k.kind==='lift'?'Lift':k.kind==='escalator'?'Escalator':''))continue;
   const kf=k.kind==='lift'?'Lift':k.kind==='escalator'?'Escalator':null,out=kf?rrPlanLocOut(name,kf,p.links.filter(x=>x.kind===k.kind).indexOf(k)):false,lf=kf&&rrPlanFocus?.station===name&&rrPlanFocus.fac===kf&&(rrPlanFocus.at==null||p.links.filter(x=>x.kind===k.kind).indexOf(k)===rrPlanFocus.at);   // a focused one always shows, in the place kept for it
   if(!k.levels.includes(lv)||k.kind!=='lift'&&ppk<RR_PLAN_PX_PER_KM*.9&&!lf)continue;   // lifts first (step-free); stairs and escalators at the deepest zoom
   let s=S_(k.x,k.y);
   if(!lf&&!maxZ&&seen.some(q=>Math.hypot(q.x-s.x,q.y-s.y)<(ppk<3700?40:27)*bs))continue;{const o=spot(s,26*bs,26*bs);if(!o&&!lf)continue;if(o)s=o}seen.push(s);
   const b=add(lab,'g',{class:'plan-link'+(lf?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${bs})`,...(kf?{tabindex:'0',role:'button','aria-label':rrPlanT(pictoLabel(kf))+(k.where?', '+rrPlanFr(k.where[0],k.where[1]):'')}:{})});
   mark(b,k);if(kf){const open=()=>rrPlanToggle(rrPlanPoiSel(name,k),()=>rrPlanPoiCard(name,k));b.addEventListener('click',e=>{e.stopPropagation();open()});b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}})}   // a lift or escalator opens its card, with its status
   add(b,'rect',{x:-11,y:-11,width:22,height:22,rx:6});
   b.insertAdjacentHTML('beforeend',k.kind==='stairs'?'<svg x="-10" y="-10" width="20" height="20" viewBox="0 0 40 40" aria-hidden="true"><use href="#rr-picto-stairs"/></svg>':rrPlanIcon(k.kind==='lift'?'Lift':'Escalator',20));
   if(out||lf&&rrPlanCard&&rrPlanFocus?.at!=null)add(b,'circle',{cx:10,cy:-10,r:4.5,class:'plan-status '+(out?'is-out':'is-ok')})}
  // Low-priority street lettering. Fit the actual type to a projected stretch of road.
  if(lv===0 && p.roadLabels?.length){
   const ruler=add(lab,'text',{class:'plan-place',visibility:'hidden'});
   const style=getComputedStyle(ruler),size=parseFloat(style.fontSize),ctx=document.createElement('canvas').getContext('2d');
   ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
   ruler.remove();
   for(const road of [...p.roadLabels].sort((a,b)=>(a.rank??1)-(b.rank??1)||b.width_m-a.width_m)){
    if(road.rank>=3&&ppk<1550||road.rank===2&&ppk<1080)continue;
    const w=ctx.measureText(road.name).width+12,h=size+6,options=[];
    const junctions=(road.junctions||[]).map(([x,y,m])=>({...S_(x,y),gap:m*ppk/1000}));
    for(const line of road.paths){
     const pts=line.map(([x,y])=>S_(x,y)),dist=[0];
     for(let i=1;i<pts.length;i++)dist.push(dist[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));
     const len=dist.at(-1);
     if(len<w)continue;
     function at(t){
      let i=1;while(i<dist.length-1&&dist[i]<t)i++;
      const a=pts[i-1],b=pts[i],f=(t-dist[i-1])/(dist[i]-dist[i-1]||1);
      return {x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y)};
     }
     const trials=new Set();
     for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i];
      if(Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>W||Math.max(a.y,b.y)<0||Math.min(a.y,b.y)>H)continue;
      const f=Math.max(0,Math.min(1,((W/2-a.x)*(b.x-a.x)+(H/2-a.y)*(b.y-a.y))/((dist[i]-dist[i-1])**2||1)));
      const mid=dist[i-1]+f*(dist[i]-dist[i-1]);
      for(let j=-Math.ceil(Math.min(0.55*Math.hypot(W,H),len)/22);j<=Math.ceil(Math.min(0.55*Math.hypot(W,H),len)/22);j++)
       if(mid+j*22>=dist[i-1]-12&&mid+j*22<=dist[i]+12)trials.add(Math.max(w/2,Math.min(len-w/2,mid+j*22)));
     }
     for(const t of trials){
      const a=at(t-w/2),b=at(t+w/2),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      if(x<0||y<0||x>W||y>H)continue;
      const r=Math.atan2(b.y-a.y,b.x-a.x),c=Math.cos(r),sn=Math.sin(r);
      if(junctions.some(j=>Math.abs((j.x-x)*c+(j.y-y)*sn)<w/2+j.gap&&Math.abs((j.x-x)*sn-(j.y-y)*c)<h/2+j.gap))continue;
      if(pts.some((q,i)=>dist[i]>t-w/2&&dist[i]<t+w/2&&Math.abs((q.x-x)*sn-(q.y-y)*c)>2.25))continue;
      options.push({x,y,angle:(r*180/Math.PI+270)%180-90,width:w*Math.abs(c)+h*Math.abs(sn),height:w*Math.abs(sn)+h*Math.abs(c),score:Math.hypot(x-W/2,y-H/2)});
     }
    }
    const spot=options.sort((a,b)=>a.score-b.score).find(q=>fits(q.x,q.y,q.width,q.height));
    if(spot)add(lab,'text',{'data-rank':(road.rank??2)<=1?'main':road.rank>=3?'local':'street',x:0,y:0,transform:`translate(${spot.x} ${spot.y}) rotate(${spot.angle})`,class:'plan-place','data-road':road.id,'text-anchor':'middle','dominant-baseline':'central'}).textContent=road.name;
   }
  }

 }
 for(const [name] of rrPlansInView(80)){
  document.querySelectorAll(`#stationLayer g[data-station="${name}"],#stationLayer .mapnode[aria-label="${name}"],#labelLayer .station-label[data-station="${name}"]`).forEach(n=>n.classList.add('plan-hidden'));
 }
 lab.querySelectorAll(':scope>.is-focus').forEach(e=>{lab.append(e);   // the selected marker on top of its neighbours,
  // grown as a whole (plate, pictogram and number): a CSS transform on the children missed the nested <svg> pictogram
  e.setAttribute('transform',e.getAttribute('transform')+` scale(${RR_PLAN_FOCUS_GROW})`)});
 // a platform number grows as the other markers do (owner 2026-12-18 "why platform marker clicked no enlargement like lift or toilet"):
 // it lives in its platform's sign, so the sign goes on top and the number, last in its sign, grows outward (owner 2026-12-18 "grow
 // leftward/rightward not centre"): the sign's first number to the left, its last to the right, the edge it shares with its
 // neighbour kept in place; a sign's only number grows about its centre
 lab.querySelectorAll(':scope>.plan-sign>.plan-face.is-focus').forEach(f=>{const g=f.parentNode,fs=[...g.children],i=fs.indexOf(f),n=fs.length,
  dx=n<2?0:i===0?-11*(RR_PLAN_FOCUS_GROW-1):i===n-1?11*(RR_PLAN_FOCUS_GROW-1):0,x=+f.getAttribute('transform').match(/translate\(([-\d.]+)/)[1];
  lab.append(g);g.append(f);f.setAttribute('transform',`translate(${+(x+dx).toFixed(2)} 0) scale(${RR_PLAN_FOCUS_GROW})`)});
 if(rrPlanStrain&&ks>.7)return rrDrawPlans(ks>.9?.85:.7);
 if(kKey&&ks<(rrPlanKs.get(kKey)||1))rrPlanKs.set(kKey,ks);
 if(rrPlanCard)rrPlanPlaceCard();
}
RR_CONN_PICTO.replacement='rail-replacement';
const RR_PLAN_CONN_PICTO={replacement:'rail-replacement',metro:'underground',tram:'tram',bus:'bus',coach:'coach',taxi:'taxi',cycle:'cycle-parking',car:'car-park',ferry:'ferry'};
const rrPlanConnName=c=>rrActiveLocale==='fr'?(c.name_fr||c.name):c.name;
function rrPlanConnCard(name,c,bay=null){
 rrPlanFocus={station:name,conn:c.mode,bay:bay?.letter};
 const whereEn=c.mode==='metro'?'Below the station forecourt':'On the station forecourt';
 rrPlanShowCard(rrPlanCardHtml({badge:`<span class="plan-poi-chip"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${RR_PLAN_CONN_PICTO[c.mode]||'interchange'}"/></svg></span>`,title:c.mode==='metro'&&rrProposedMetro[S.get(name)?.station_id]?rrTubeSystem(name):rrPlanConnName(c),...(c.mode==='metro'?rrTubeLines(name):{}),where:rrPlanLevelLine(c.level,rrPlans.get(name),(bay?['Bus stop '+bay.letter,'Arrêt '+bay.letter]:c.where)||[whereEn,rrFrenchText(whereEn)])}),[bay?.x??c.x,bay?.y??c.y]);
 rrDrawPlans();
}
function rrPlanExitCardHtml(name,poi){   // a way out's card: its sign, its name, its level, where it leads (map card and phone board alike)
 const rows=(poi.to||[]).filter(t=>!(poi.exit==null&&t.mode==='street'&&t.name===poi.street)).map(t=>rrPlanFact(t.mode==='street'?'way-out':RR_PLAN_CONN_PICTO[t.mode]||'interchange',t.mode==='street'?t.name:rrPlanConnName(t))).join('');
 return rrPlanCardHtml({badge:rrPlanExitBadge(poi).replace(' role="img"','').replace(/ aria-label="[^"]*"/,''),title:rrPlanExitTitle(poi),
  where:rrPlanLevelLine(poi.level,rrPlans.get(name),poi.exit==null&&poi.street?[poi.street,poi.street]:undefined),h:rows?rrPlanFr('Leads to','Accès vers'):'',body:rows?`<ul class="plan-facts plan-exit-to">${rows}</ul>`:''})}
function rrPlanExitCard(name,poi){
 rrPlanFocus={station:name,door:rrPlans.get(name).pois.indexOf(poi)};
 rrPlanShowCard(rrPlanExitCardHtml(name,poi),[poi.x,poi.y]);
 rrDrawPlans();
}
const rrPlanBoxes=new Map();
function rrPlanBox(d){let b=rrPlanBoxes.get(d);if(b)return b;const n=d.match(/-?\d+(\.\d+)?/g).map(Number);b=[Infinity,Infinity,-Infinity,-Infinity];
 for(let i=0;i+1<n.length;i+=2){b[0]=Math.min(b[0],n[i]);b[1]=Math.min(b[1],n[i+1]);b[2]=Math.max(b[2],n[i]);b[3]=Math.max(b[3],n[i+1])}rrPlanBoxes.set(d,b);return b}
// a level as passengers see it on the signs: the signed number in a chip, then the floor's name
// a badge's text sits with its drawn letters at the plate's centre (owner 2026-12-17 "not in the centre of badge"): the
// font's line box is not the letters' outline, so each text is measured once in the map font and placed by its ink
const rrPlanInk=(()=>{const c=document.createElement('canvas').getContext('2d'),seen=new Map();let fam=null;
 return (t,size,ls=0)=>{const k=t+'|'+size+'|'+ls;let v=seen.get(k);if(v)return v;
  if(!fam){const st=getComputedStyle(document.documentElement);fam=[getComputedStyle(document.getElementById('planLabels')||document.body).fontFamily,st.getPropertyValue('--fw-bold').trim()||'700']}
  c.font=`${fam[1]} ${size}px ${fam[0]}`;c.letterSpacing=ls+'px';c.textAlign='left';c.textBaseline='alphabetic';const m=c.measureText(String(t));
  v={x:+((m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2).toFixed(2),y:+((m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2).toFixed(2)};seen.set(k,v);return v}})();
const rrPlanFs=tok=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue(tok))||11;
function rrPlanBadgeText(parent,t,cx,cy,size,cls,ls=0){const o=rrPlanInk(t,size,ls);const e=se('text',{x:cx+o.x,y:cy+o.y,...(cls?{class:cls}:{}),...(ls?{'letter-spacing':ls}:{})});e.textContent=t;parent.append(e);return e}
// Only a visible location takes a slot before the level badges.
function rrPlanLevelLine(l,p,where){
 const multi=Array.isArray(l);
 const nm=where?rrPlanFr(...where):multi?'':rrPlanT(p?.level_names?.[l]?.[0]||(l===0?'Street level':''));
 return `<span class="plan-card-level">${nm?.trim()?`<span>${nm}</span>`:''}${multi?rrPlanLevelBadges(l):rrPlanLevelBadge(l)}</span>`}
// a way out's name: "Way out 5" at a large station (numbered), "Way out, Station Road" (aria) at a small one (owner 2026-12-17)
const rrPlanExitName=q=>q.exit!=null?rrPlanFr(`Way out ${q.exit}`,`Sortie ${q.exit}`):q.street?rrPlanFr(`Way out, ${q.street}`,`Sortie, ${q.street}`):rrPlanFr('Way out','Sortie');
// the card's title: the number at a large station; at a small one just "Way out", its street on the line under (owner 2026-12-17)
const rrPlanExitTitle=q=>q.exit!=null?rrPlanExitName(q):rrPlanFr('Way out','Sortie');
const rrPlanExitBadge=q=>`<span class="plan-exit-chip${q.exit==null?' is-plain':''}" role="img" aria-label="${rrPlanExitName(q)}"><svg viewBox="0 0 40 40" aria-hidden="true"><use href="#rr-picto-way-out"/></svg>${q.exit!=null?`<b aria-hidden="true"${q.exit>9?' class="is-2"':''}>${q.exit}</b>`:''}</span>`;
const rrPlanAccessBadge=()=>`<span class="plan-poi-chip is-access"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-wheelchair"/></svg></span>`;
const rrPlanFactBadge=(badge,html)=>`<li class="has-badge">${badge}<span>${html}</span></li>`;
// a card fact: a primary badge in the card's badge column, the text in the text column; a street on a way-out list is
// text only, as on the sign itself (design system, review/DESIGN_SYSTEM.md)
const rrPlanFact=(picto,html)=>picto==='way-out'?`<li><span>${html}</span></li>`:`<li class="has-badge"><span class="plan-poi-chip" aria-hidden="true"><svg viewBox="0 0 32 32"><use href="#rr-picto-${picto}"/></svg></span><span>${html}</span></li>`;
let rrPlanSignRow=null;   // the drawn view's platform-number row (audit)
function rrPlanLevelChip(l){return l===0?'<span data-rr-fr="0">G</span>':l>0?String(l):'−'+(-l)}   // English text + its French: the page's translator switches it both ways (2026-12-18)   // built in the active language (the map's cards and level buttons are rebuilt on every language switch; 2026-12-18 the French card showed G)
// THE level badge (owner 2026-12-17 "Yes, unify levels"): every place a level is named - map card, place list, facility and
// onward rows - shows this one badge, as the map's level buttons; G in English, 0 in French; read out as words
function rrPlanLevelBadge(l){const t=l===0?['G','0']:l>0?[String(l),String(l)]:['−'+(-l),'−'+(-l)];
 return `<span class="plan-lv-chip" role="img" aria-label="Level ${t[0]}"><span aria-hidden="true">${rrPlanLevelChip(l)}</span></span>`}
const rrPlanLevelBadges=ls=>`<span class="fac-levels">${[...new Set(ls)].sort((a,b)=>b-a).map(rrPlanLevelBadge).join('')}</span>`;
// each station's surroundings are fetched the first time its map is drawn. Kept as vector (owner 2026-12-17 asked for the
// fastest-loading format; WebP raster tiles were built and measured on Vindelle: same 8 ms drag and 17 ms zoom frames, but
// 190-350 kB of tiles for the opening view against 32 kB gzipped for this file, and slower to paint - see
// _work/station_maps_claude/RESEARCH.md)
function rrPlanSurroundingsArrived(p,j){p.surroundings=j;if(rrPlanMode&&rrPlans.get(rrPlanHere)===p)updateWorld()}
function rrPlanSurroundings(p){
 if(p.basemap)return null;if(p.surroundings||!p.surroundings_url)return p.surroundings||null;
 // they set the station map's frame: in that station's map the view is placed again (its widest view and pan limits), else the
 // first open, framed on the larger plan window, stayed wider than the station (owner 2026-12-18)
 p._surr??=fetch(p.surroundings_url).then(r=>r.ok?r.json():null).then(j=>{if(j)rrPlanSurroundingsArrived(p,j);else p._surr=null}).catch(()=>{p._surr=null});
 return null}
// A sign pictogram that carries its own coloured plate (first aid and AED green, assistance blue) would paint over the
// map badge. On the map a marker takes the wayfinding badge colour (owner 2026-12-17: wayfinding white on blue, way out
// yellow on black), so a plated symbol gets a "-glyph" twin once: plate removed, white artwork in currentColor. EXCEPT
// the AED and the accessibility assistance point, which keep their own fixed sign colours (owner 2026-12-17 "AED and
// accessibility use hard code color"): they are drawn whole, as the badge itself
const RR_PLAN_OWN_PLATE=new Set(['aed','first-aid']);   // life-safety signs keep their statutory green (NR/GN/CIV/300/01 6.16); the assistance
// sign is an accessibility symbol and takes the accessibility plate like the others (owner 2026-12-17)
function rrPlanOwnPlate(fac){const k=ICONS[fac]||ICONS[facilityLabel?.(fac)];return RR_PLAN_OWN_PLATE.has(k)}
// accessibility markers take the fixed accessibility-sign blue of that plate, so they read as one family
const RR_PLAN_ACCESS=RR_ACCESS_KINDS;   // one set with the facility list (rr-info.js)
function rrPlanAccess(fac){return RR_PLAN_ACCESS.has(ICONS[fac]||ICONS[facilityLabel?.(fac)])}
// plate per the official sign (owner 2026-12-17 "make sure what facility is primary what is secondary"): primary blue only for
// what a journey needs - platforms, connections, lifts, escalators and stairs (drawn elsewhere, always primary) and these;
// every other facility (First Class lounge, lost property, toilets, food, police ...) is secondary grey; accessibility and
// statutory plates keep their own
const RR_PLAN_PRIMARY=new Set(['RR Services','Information','Ticket machines','City check-in','Lift','Escalator','Metro entrance','Ferry','Cycle parking','Car park','Drop-off']);   // parking and drop-off are ways to the train (owner 2026-12-18 "these are not secondary, use blue")
function rrPlanPlate(fac){return rrPlanOwnPlate(fac)?'is-own':rrPlanAccess(fac)?'is-access':RR_PLAN_PRIMARY.has(fac)?'':'is-sec'}
function rrPlanGlyphs(){
 if(rrPlanGlyphs.done)return;rrPlanGlyphs.done=true;
 for(const k of RR_ACCESS_KINDS)rrPictoGlyph(k);   // accessibility symbols: the one centred twin (rr-info.js)
 for(const sym of document.querySelectorAll('symbol[id^="rr-picto-"]')){
  if(RR_PLAN_OWN_PLATE.has(sym.id.slice(9)))continue;
  if(sym.id.endsWith('-glyph')||sym.id.endsWith('-frame')||document.getElementById(sym.id+'-glyph'))continue;   // made already (rrPictoGlyph), or a formation twin
  const plate=[...sym.querySelectorAll('path')].find(e=>/^M4,0 L36,0/.test(e.getAttribute('d')||''));if(!plate)continue;
  const g=sym.cloneNode(true);g.id=sym.id+'-glyph';
  g.querySelectorAll('path').forEach(e=>{if(/^M4,0 L36,0/.test(e.getAttribute('d')||''))e.remove()});
  g.querySelectorAll('[fill]').forEach(e=>{if(/^#F{4}F[EF]$/i.test(e.getAttribute('fill')))e.setAttribute('fill','currentColor')});
  sym.after(g);
 }
 rrOpticalPictos();
}
// one optical size for every pictogram (owner 2026-12-17 "adjust padding flexibly to prevent some icon too tight some too
// loose"): each symbol's drawn ink differs (a flat café, a tall police officer, a full-width four-up access sign), so each
// symbol's viewBox is reframed round its own ink - a square centred on it, sized by the ink's longer side or its area,
// whichever is tighter (long/0.80, sqrt(w*h)/0.66) - and every plate, map marker and list row then shows the same weight.
// Symbols that draw their own plate (way out, statutory green, the plated originals) keep their frame
// optical corrections, as every pictogram family has them (owner 2026-12-18): a roundel and a thin open glyph look smaller
// than a square of the same frame, a solid letter larger - scale against the common frame
const RR_OPTICAL_SCALE={underground:1.22,'help-point':1.25,'car-park':.8};
function rrOpticalPictos(){
 if(rrOpticalPictos.done)return;rrOpticalPictos.done=true;
 const ns='http://www.w3.org/2000/svg',tmp=document.createElementNS(ns,'svg');tmp.setAttribute('width','400');tmp.setAttribute('height','400');
 tmp.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden';document.body.appendChild(tmp);
 for(const sym of document.querySelectorAll('symbol[id^="rr-picto-"]')){
  if(sym.id.endsWith('-frame'))continue;   // the train formation's frame-true twins (rr-info.js rrFrameIcon)
  const k=sym.id.slice(9).replace(/-glyph$/,'');if(RR_PLAN_OWN_PLATE.has(k)||k==='way-out')continue;
  if([...sym.querySelectorAll('path')].some(e=>/^M4,0 L36,0/.test(e.getAttribute('d')||'')))continue;   // a plated original
  const vb=(sym.getAttribute('viewBox')||'0 0 32 32').split(/[ ,]+/).map(Number);tmp.setAttribute('viewBox',vb.join(' '));
  const g=document.createElementNS(ns,'g');for(const c of sym.childNodes)g.appendChild(c.cloneNode(true));tmp.appendChild(g);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  const G=g.getCTM().inverse();
  for(const e of g.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line')){let b;try{b=e.getBBox()}catch(_){continue}
   if(!b.width&&!b.height)continue;if(b.width>=vb[2]*.93&&b.height>=vb[3]*.93)continue;   // a full-size backdrop, not ink
   if(getComputedStyle(e).fill==='none'&&getComputedStyle(e).stroke==='none')continue;
   const M=G.multiply(e.getCTM());   // the shape's own transforms (a group's translate or scale) into the symbol's space
   for(const [px,py] of [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]]){const X=M.a*px+M.c*py+M.e,Y=M.b*px+M.d*py+M.f;
    x0=Math.min(x0,X);y0=Math.min(y0,Y);x1=Math.max(x1,X);y1=Math.max(y1,Y)}}
  tmp.removeChild(g);if(x1<=x0||y1<=y0)continue;
  const w=x1-x0,h=y1-y0,side=Math.max(Math.max(w,h)/.8,Math.sqrt(w*h)/.66)/(RR_OPTICAL_SCALE[k]||1),cx=(x0+x1)/2,cy=(y0+y1)/2;
  sym.dataset.frame=sym.getAttribute('viewBox')||'0 0 32 32';   // the drawn frame, for the formation's twins
  sym.setAttribute('viewBox',`${(cx-side/2).toFixed(3)} ${(cy-side/2).toFixed(3)} ${side.toFixed(3)} ${side.toFixed(3)}`);sym.dataset.optical='1'}
 tmp.remove();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>rrPlanGlyphs());else rrPlanGlyphs();
function rrPlanIcon(fac,size){
 rrPlanGlyphs();
 let html=rrFacilityGlyph(fac);
 if(fac==='RR Services')html=html.replace('viewBox="0 0 108 50"','viewBox="-0.405229 0 108 50"');if(!html||!/<use /.test(html))return '';
 html=html.replace(/href="#(rr-picto-[a-z0-9-]+)"/,(m,id)=>document.getElementById(id+'-glyph')?`href="#${id}-glyph"`:m);
 return html.replace('<svg ',`<svg x="${-size/2}" y="${-size/2}" width="${size}" height="${size}" `);
}
// THE facility plate (owner 2026-12-17: the signage colours, DESIGN_SYSTEM.md): the signs' screen colours (--wayfind, --sign-secondary,
// --sign-access; one set per theme, never inverted - 2026-12-18), RR green, statutory green - one function for the map card, the list rows and anywhere else
// a facility is shown, so a row and its map marker always wear the same plate
function rrPlateSpan(f){
 return f==='RR Services'?16:rrPlanOwnPlate(f)?22:rrPlanAccess(f)?19.8:20
}
function rrPlanChip(fac,cls=''){const ic=rrPlanIcon(fac,0);if(!ic)return '';
 return `<span style="--plate-span:${rrPlateSpan(fac)}" class="plan-poi-chip ${rrPlanPlate(fac)}${fac==='RR Services'?' is-rr':''}${cls}" aria-hidden="true">${ic.replace(/ x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*"/,'')}</span>`}
{const base=rrFacilityIcon;rrFacilityIcon=function(name){return rrPlanChip(name,' fac-plate')||base(name)}}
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
 box.hidden=p.levels.length<2;box.setAttribute('aria-label',rrPlanT('Levels'));
 // one control family: the level buttons take the zoom buttons' size and right edge and sit 8 px above them, as one
 // column with them (db.info, airport maps); the zoom control is a row on wide screens and a column on phones
 const zc=container.querySelector('.zoom-control'),zb=zc?.querySelector('button');
 if(zc?.offsetHeight){box.style.bottom=(container.clientHeight-zc.offsetTop+8)+'px';box.style.right=(container.clientWidth-zc.offsetLeft-zc.offsetWidth)+'px';
  if(zb)container.style.setProperty('--plan-ctl',zb.offsetWidth+'px')}
 box.style.maxHeight=Math.max(46,container.clientHeight-(parseFloat(box.style.bottom)||0)-12)+'px';
 box.style.overflowY='auto';
 if(box.dataset.key!==key){box.dataset.key=key;
  box.innerHTML=box.hidden?'':[...p.levels].sort((a,b)=>b-a).map(l=>`<button type="button" data-level="${l}" aria-pressed="${l===lv}" title="${rrPlanLevelName(l,p)}">${rrPlanLevelChip(l)}</button>`).join('');if(rrActiveLocale==='fr')rrLocalizeSubtree(box);
  box.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{const to=Number(b.dataset.level);
   if(to!==rrPlanLevelOf(name)){
    rrPlanCloseCard();rrPlanFocus=null;rrPlanListSel=null;
    detail.querySelectorAll('.station-facilities .fac-detail').forEach(t=>t.remove());
    detail.querySelectorAll('.station-facilities [aria-expanded="true"]').forEach(t=>t.setAttribute('aria-expanded','false'));
   }
   rrPlanLevel.set(name,to);
   const min=rrPlanFitZoom(name);
   // Reframe only at overview scale. Keep the user's hand-placed camera when inspecting details.
   if(p.nativeDistrict&&(zoom<=min*1.015||Math.abs(zoom-(p._floorFit||0))<.001)){
    const strips=p.platforms.filter(a=>a.level===to).map(a=>rrPlanBox(a.d));
    let [x0,y0,x1,y1]=p._bbox,side=0;
    if(strips.length){
     x0=Math.min(...strips.map(a=>a[0]));y0=Math.min(...strips.map(a=>a[1]));
     x1=Math.max(...strips.map(a=>a[2]));y1=Math.max(...strips.map(a=>a[3]));side=box.offsetWidth+10;
    }
    const sc=strips.length?Math.max(min*fit,Math.min((W-side-58)/(x1-x0),(H-105)/(y1-y0),2600/RR_UNITS_PER_KM)):min*fit;
    zoom=p._floorFit=sc/fit;
    panX=(W-side)/2-(x0+x1)/2*sc-((W-graphWidth*sc)/2-minX*sc);
    panY=H/2-(y0+y1)/2*sc-((H-graphHeight*sc)/2-minY*sc);
    updateWorld()
   }else rrDrawPlans()}));
 }
 // scale bar (db.info): a round length about 80 px long, in the network legend's place while a station map is open
 let bar=document.getElementById('planScale');
 if(!bar){bar=document.createElement('div');bar.id='planScale';bar.className='plan-scale';bar.setAttribute('aria-hidden','true');container.append(bar)}
 {const ppk=rrPlanPxPerKm(),m=[10,20,50,100,200,500,1000].find(v=>v/1000*ppk>=60)||1000;bar.innerHTML=`<span class="plan-scale-row"><span class="plan-scale-bar" style="width:${(m/1000*ppk).toFixed(1)}px"></span>${m<1000?m+' m':'1 km'}</span>`}
 bar.classList.toggle('plan-no-credit',p.surroundings_source!=='osm');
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
function rrPlanCloseCard(){rrPlanCard?.el.remove();rrPlanCard=null;rrPlanSyncFaces()}
// a map station's platform buttons show which platform's card is open (owner 2026-12-18 "second click for platform list")
function rrPlanSyncFaces(){if(rrPlanPhone())return;   // a phone: pressed = its board open in the panel
 detail.querySelectorAll('.plan-dir:not(.plan-dir-nomap) .plan-dir-face').forEach(b=>b.setAttribute('aria-pressed',String(!!rrPlanCard&&rrPlanFocus?.station===currentStation&&(b.dataset.door!=null?rrPlanFocus?.door===+b.dataset.door:rrPlanFocus?.face===b.dataset.face))))}   // platform squares and way-out squares
let rrPlanListSel=null;   // {station, fac}: the facility row open in the list
function rrPlanDismissCard(){
 if(!rrPlanCard&&!rrPlanFocus)return;rrPlanCloseCard();
 let L=rrPlanListSel;
 if(L&&rrPlanLocs(L.station,L.fac).length<=1){   // one place: the row and the card are one selection - the row folds too
  detail.querySelectorAll('.station-facilities .fac-detail').forEach(x=>x.remove());
  detail.querySelectorAll('.station-facilities [aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'));rrPlanListSel=L=null}
 rrPlanFocus=null;updateWorld()}   // closing a card always puts the map back: no enlargement, no status dot (owner 2026-12-18 "audit all and unify")
// a second tap on what is already open closes it and puts its marker back (owner 2026-12-18 "second click close label + marker
// back to normal"): list rows and map markers alike
// facilities found all through a station (owner 2026-12-18 "for stuff throughout the station, unclickable + no need to specify floor,
// like AED"): the plan gives them no place, so their row has no level and no tap
const RR_PLAN_THROUGHOUT=new Set(['Defibrillator (AED)']);
const rrPlanSame=f=>!!(rrPlanCard&&rrPlanFocus)&&Object.entries(f).every(([k,v])=>rrPlanFocus[k]===v);
function rrPlanToggle(f,open){if(rrPlanSame(f)){rrPlanDismissCard();return}open()}   // a second tap is a close: the same path as the card's ×
const rrPlanPoiSel=(name,q)=>{const fac=q.fac||(q.kind==='lift'?'Lift':'Escalator');return {station:name,fac,at:rrPlanLocs(name,fac).indexOf(q)}};
function rrPlanSyncList(){
 const row=detail.querySelector('.station-facilities .facility[aria-expanded="true"]'),name=rrFacStation||currentStation;
 const fac=row&&rrPlans.has(name)?row.dataset.planFac:null,was=rrPlanListSel;
 if(fac&&(was?.fac!==fac||was?.station!==name)){rrPlanListSel={station:name,fac};
  if(!matchMedia('(max-width:750px)').matches)rrOpenStationPlan(name,{fac,all:true})}   // phones keep the list; the map is one tap away
 else if(!fac&&was){rrPlanListSel=null;if(rrPlanFocus?.fac===was.fac){rrPlanFocus=null;rrPlanCloseCard();updateWorld()}}}
function rrPlanPlaceCard(){
 // a card never covers the map's controls (owner 2026-12-18 "card should not hide toggles"): it goes below its place, else above,
 // else beside it; each spot kept inside the map, and the one that hides the least control wins
 const {el,anchor}=rrPlanCard,a=rrProjectScreenPoint(...anchor),r=el.getBoundingClientRect(),C=container.getBoundingClientRect(),m=16,g=8;
 const obs=[...['.zoom-control','#planLevels','#planScale','#planNote'].map(q=>container.querySelector(q)),document.getElementById('rrPhoneToggle')].filter(e=>e&&!e.hidden&&e.offsetWidth)
  .map(e=>{const b=e.getBoundingClientRect();return [b.left-C.left-g,b.top-C.top-g,b.right-C.left+g,b.bottom-C.top+g]});
 const fitIn=(x,y)=>[Math.max(m,Math.min(W-r.width-m,x)),Math.max(m,Math.min(H-r.height-m,y))];
 const hide=([x,y])=>obs.reduce((t,[x0,y0,x1,y1])=>t+Math.max(0,Math.min(x+r.width,x1)-Math.max(x,x0))*Math.max(0,Math.min(y+r.height,y1)-Math.max(y,y0)),0);
 // Keep the selected marker in place. Prefer a nearby empty space, including to
 // either side of a row of facilities, before covering any neighbours.
 const marks=[...container.querySelectorAll('#planLabels :is(.plan-poi,.plan-face,.plan-conn,.plan-entrance,.plan-link,.plan-road-letter)')].map(node=>{
  const q=node.getBoundingClientRect();
  return {x:q.left-C.left,y:q.top-C.top,w:q.width,h:q.height,focus:node.classList.contains('is-focus')};
 });
 const pin=marks.filter(q=>q.focus);
 if(pin.length===1){const q=pin[0];a.x=q.x+q.w/2;a.y=q.y+q.h/2}
 const clearance=rrPlanFocus?.conn==='replacement'&&!rrPlanFocus.bay&&rrPlans.get(rrPlanFocus.station)?.connections.some(c=>c.bays)?Math.ceil(29*fit*zoom*RR_UNITS_PER_KM/1000)+18:22;
 let best,score=Infinity;
 for(const d of [0,14,32,56,88]){
  const edge=clearance+d;
  for(const f of [.5,.25,.75,0,1]){
   const cx=a.x-r.width*f,cy=a.y-r.height*f;
   for(const [x,y] of [[cx,a.y+edge],[cx,a.y-edge-r.height],[a.x-edge-r.width,cy],[a.x+edge,cy]]){
    const pos=fitIn(x,y),[u,v]=pos;
    const dx=Math.max(u-a.x,0,a.x-u-r.width),dy=Math.max(v-a.y,0,a.y-v-r.height);
    let cost=hide(pos)*1e5+Math.hypot(dx,dy)+Math.abs(f-.5)*32;
    if(Math.max(dx,dy)<clearance-.1)cost+=1e7;
    if(cost>=score)continue;
    for(const q of marks){
     if(u+r.width+4<=q.x||v+r.height+4<=q.y||u>=q.x+q.w+4||v>=q.y+q.h+4)continue;
     cost+=q.focus?1e7:1000;
    }
    if(cost<score){best=pos;score=cost}
   }
  }
 }
 el.style.left=best[0]+'px';el.style.top=best[1]+'px';
}
// map cards (owner 2026-12-17 "set up map card archetypes"): ONE builder, two archetypes. Simple: the badge, the name, its place
// (text, then its level) and an optional third line (step-free, out of order). Rich: the same, then a divider, a headline and
// its content (opening hours, next trains, where a way out leads). The badge shares its top line with the name and the close
// button, the same 14 px from the card's top and left edges
function rrPlanCardHtml({badge,title,where='',third='',h='',body=''}){
 return `<div class="plan-card-head">${badge}<div class="plan-card-lines"><strong>${title}</strong>${where}${third?`<span class="plan-card-third">${third}</span>`:''}</div></div>${h?`<section class="plan-card-sec"><h4 class="plan-card-h">${h}</h4>${body}</section>`:''}`}
const rrPlanStepLine=t=>`${rrPlanAccessBadge()}<span>${t}</span>`;
const rrPlanOutLine=()=>`<span class="fac-status is-out" data-rr-fr="Hors service aujourd’hui">Out of order today</span>`;
// open now or not is the card's third line; under the divider only the week's hours (owner 2026-12-18)
const rrPlanOpenLine=hours=>{const st=rrOpenStatus(hours);return `<span class="fac-status${st.open?' open':''}">${st.text}</span>`};
const rrPlanHoursBody=hours=>`<dl class="fac-hours plan-card-hours">${rrHoursRows(hours).map(([d,t])=>`<div><dt>${d}</dt><dd>${t}</dd></div>`).join('')}</dl>`;
function rrPlanShowCard(html,anchor){
 rrPlanCloseCard();const el=document.createElement('div');el.className='plan-card';el.innerHTML=html+`<button type="button" class="plan-card-close" aria-label="${rrPlanT('Close')}"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-ui-xmark"/></svg></button>`;
 container.append(el);if(rrActiveLocale==='fr')rrLocalizeSubtree(el);rrHyphenateLongWords(el);   // the map is outside the translator's watch: a card is handed to it
 rrPlanCard={el,anchor};rrPlanSyncFaces();rrPlanPlaceCard();   // long names: words first, as everywhere
 el.querySelector('.plan-card-head')?.append(el.querySelector('.plan-card-close'));   // the close button belongs to the header row
 el.querySelector('.plan-card-close').addEventListener('click',rrPlanDismissCard);
 return el;
}
function rrPlanFaceAnchor(name,face){const p=rrPlans.get(name),pl=p?.platforms.find(x=>x.faces.includes(face));return pl&&{pl,xy:pl.label}}
// the next three trains at one platform (the map's platform card; a no-map station's platform panel): a train ending here takes
// its place at its arrival time, "Terminates here", as British platform screens do (owner 2026-12-17); a ring lap carries on
function rrPlanNextTrains(name,face){
 const here=t=>String(rrPlatformAt(t,name))===face&&statusTone(t.status)!=='cancelled';
 const next=[...upcoming(name).filter(here),...arriving(name).filter(t=>!t.ring&&t.hereIndex===t.route.length-1&&here(t))]
  .sort((a,b)=>a.boardRel-b.boardRel||a.id.localeCompare(b.id)).slice(0,3);
 const rows=next.map(t=>`<button type="button" class="plan-dep" data-train="${t.id}"><span class="route-dep-time">${stopTimeMarkup(t,t.hereIndex,null,!!t.isArrival)}</span><span class="plan-dep-train">${rrBadge(t)}<span class="plan-dep-dest"><span>${t.isArrival?rrPlanFr('Terminates here','Terminus'):t.ring?rrDestText(t):rrStnText(t.dest)}</span></span></span></button>`).join('');
 return rows?`<div class="plan-deps">${rows}</div>`:`<p class="plan-card-none">${rrPlanT('No more departures today.')}</p>`}
function rrPlanWireDeps(el,name){el.querySelectorAll('.plan-dep').forEach(b=>b.addEventListener('click',()=>{const t=upcoming(name).find(x=>x.id===b.dataset.train)||arriving(name).find(x=>x.id===b.dataset.train);if(t){setCurrentStation(name);chooseTrain(t)}}))}
function rrPlanFaceCard(name,face){
 const hit=rrPlanFaceAnchor(name,face);if(!hit)return;
 rrPlanFocus={station:name,face};rrPlanLevel.set(name,hit.pl.level);
 const p=rrPlans.get(name),pl=hit.pl;
 rrPlanFocus={station:name,face};
 // the platform's step-free way, right under its level (owner 2026-12-17: no walking time; step-free, a divider, the next trains)
 const lift=pl.level!==0&&p.links.some(k=>k.kind==='lift'&&k.levels.includes(pl.level));
 const step=pl.length_source?.startsWith('R44 proposed')?rrPlanFr('Access under review','Accès à confirmer'):p.levels.length===1?rrPlanFr("Level access","Accès de plain-pied"):p.direct_lift?rrPlanFr('Step-free by lift','Sans marche par ascenseur'):pl.level===0?rrPlanFr('Step-free','Sans marche'):lift?rrPlanFr('Step-free by lift','Sans marche par ascenseur'):'';
 const el=rrPlanShowCard(rrPlanCardHtml({badge:`<span class="plan-face-chip">${face}</span>`,title:`${rrPlanT('Platform')} ${face}`,where:rrPlanLevelLine(pl.level,p),third:step?rrPlanStepLine(step):'',
  h:rrPlanT('Next trains'),body:rrPlanNextTrains(name,face)}),hit.xy);
 rrPlanWireDeps(el,name);
 rrDrawPlans();
}
function rrPlanPoiCard(name,poi){
 const fac=poi.fac||(poi.kind==='lift'?'Lift':'Escalator');   // a lift or escalator is a place of its facility too
 const hours=poi.hours||STATION_HOURS[rrStationTier(name)]?.[fac]||(fac==='City check-in'?STATION_HOURS[rrStationTier(name)]?.['RR Services']:null);
 const at=rrPlanLocs(name,fac).indexOf(poi),st=hours?rrOpenStatus(hours):null,out=rrPlanLocOut(name,fac,at);
 rrPlanFocus={station:name,fac:fac,at};   // this place alone is highlighted
 rrPlanShowCard(rrPlanCardHtml({badge:poi.vendor?rrPlanVendorBadge(poi,fac):rrPlanChip(fac),title:poi.vendor||rrPlanT(pictoLabel(fac)),
  where:poi.vendor?`<span class="plan-card-third plan-vendor-type">${poi.kind?rrPlanFr(...poi.kind):rrPlanT(pictoLabel(fac))}</span>${rrPlanLevelLine(poi.level,rrPlans.get(name),poi.where)}`:rrPlanLevelLine(poi.levels??poi.level,rrPlans.get(name),poi.where),
  third:out?rrPlanOutLine():st?rrPlanOpenLine(hours):'',h:!out&&st?rrPlanFr('Opening hours','Horaires d’ouverture'):'',body:!out&&st?rrPlanHoursBody(hours):''}),[poi.x,poi.y]);
 rrDrawPlans();
}
// fly the main map to a plan (optionally a platform or facility) at a readable scale
function rrOpenStationPlan(name,{face=null,fac=null,at:loc=null,sections=null,conn=null,door=null,level:want=null,all=false,reviewPoint=null,busStop=null}={}){
 const p=rrPlans.get(name);if(!p)return false;rrStopZoomMotion();rrPlanSurroundings(p);
 {const m={'Cycle parking':'cycle','Car park':'car'}[fac];if(m&&p.connections?.some(c=>c.mode===m)){conn=m;fac=null}}   // parking is a facility in the list, a connection on the map
 if(all&&fac&&rrPlanLocs(name,fac).length>1){const L=rrPlanLocs(name,fac),cur=rrPlanLevel.get(name);
  rrPlanMode=true;rrPlanHere=name;rrPlanLevel.set(name,L.some(q=>(q.level??q.levels?.[0])===cur||q.levels?.includes(cur))?cur:(L[0].level??Math.max(...L[0].levels)));
  rrPlanFocus={station:name,fac,at:null};rrPlanCloseCard();
  const place=()=>{rrPlanHere=name;rrPlanFrameStation(name)};
  if(matchMedia('(max-width:750px)').matches){app.classList.remove('detail-open');rrSetPhoneView(true,false);requestAnimationFrame(()=>{resize();place()})}else place();
  return true}
 let at=p.anchor,level=p.home_level??0,ppk=0;
 if(face){const hit=rrPlanFaceAnchor(name,face);if(hit){at=hit.xy;level=hit.pl.level;ppk=2800}}
 const facPoi=fac&&(rrPlanLocs(name,fac)[loc??0]);   // one place of it, or its first (a lift or escalator is one too)
 if(facPoi){at=[facPoi.x,facPoi.y];level=facPoi.level??(facPoi.levels.includes(rrPlanLevel.get(name))?rrPlanLevel.get(name):Math.max(...facPoi.levels));ppk=3200}
 const cn=conn&&p.connections?.find(c=>c.mode===conn);const bay=cn?.bays?.find(b=>b.letter===busStop);
 if(cn){at=bay?[bay.x,bay.y]:[cn.x,cn.y];level=cn.level;ppk=cn.bays?3400:2800}
 const dp=door!=null&&p.pois[door]?.fac==='Entrance'&&p.pois[door];if(dp){at=[dp.x,dp.y];level=dp.level;ppk=3200}   // a way out (index into pois), as its marker opens it
 if(want!=null)level=want;
 if(reviewPoint){at=reviewPoint.slice(0,2);ppk=reviewPoint[2]}
 // the station is remembered at once: on phones the view is placed a frame later, and a redraw in between (the switch to
 // the map view) found plan mode on over the old view with no station and dropped it, so the first zoom-in fell back to the
 // route map (owner 2026-12-18)
 rrPlanMode=true;rrPlanHere=name;rrPlanLevel.set(name,level);rrPlanFocus=face?{station:name,face,sections}:fac?{station:name,fac,at:loc}:dp?{station:name,door}:null;
 const place=()=>{
  if(!ppk){const b=rrPlanFitZoom(name);p._bbox&&(at=[(p._bbox[0]+p._bbox[2])/2,(p._bbox[1]+p._bbox[3])/2]);zoom=b}
  else zoom=Math.max(rrPlanFitZoom(name),Math.min(ppk,RR_PLAN_PX_PER_KM)/(RR_UNITS_PER_KM*fit));const sc=fit*zoom;
  panX=W/2-at[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-at[1]*sc-((H-graphHeight*sc)/2-minY*sc);
  rrPlanCloseCard();updateWorld();
  if(face)rrPlanFaceCard(name,face);else if(cn)rrPlanConnCard(name,cn,bay);else if(dp)rrPlanExitCard(name,dp);else if(facPoi)rrPlanPoiCard(name,facPoi)
 };
 // phones: close the details sheet and show the map, as the site's "show on map" does
 if(matchMedia('(max-width:750px)').matches){app.classList.remove('detail-open');rrSetPhoneView(true,false);requestAnimationFrame(()=>{resize();place()})}
 else place();
 return true;
}
container.addEventListener('pointerdown',e=>{if(rrPlanCard&&!rrPlanCard.el.contains(e.target)&&!e.target.closest?.('.plan-face,.plan-poi,.plan-conn,.plan-biz'))rrPlanDismissCard()});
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
const RR_PLAN_STATUS_RATE={'Lift':4,'Escalator':4,'Toilet':3,'Accessible Toilet':3,'Changing Places':3,'Ticket machines':5};
function rrPlanLocs(name,fac){const p=rrPlans.get(name);return fac==='Lift'||fac==='Escalator'?p.links.filter(k=>k.kind===fac.toLowerCase()):p.pois.filter(q=>q.fac===fac)}
function rrPlanLocOut(name,fac,i){if(!(fac in RR_PLAN_STATUS_RATE))return false;if(i===0&&rrStationFault(name)?.facility===fac)return true;return rrHash(RR_DAY_KEY+'|loc|'+name+'|'+fac+'|'+i)%100<RR_PLAN_STATUS_RATE[fac]}
function rrPlanAvail(name,fac){if(!(fac in RR_PLAN_STATUS_RATE))return null;const L=rrPlanLocs(name,fac);if(!L.length)return null;return {n:L.length,out:L.filter((_,i)=>rrPlanLocOut(name,fac,i)).length}}
// facility names by count (English singular, plural; French singular, plural); uncountables are not listed and keep their name
ICONS['Shop']='shopping';ICONS['Food to go']='food-to-go';   // owner's pictogram, RR Info/Pictograms/food-to-go.svg (2026-12-19)
ICONS['Ferry']??='ferry';
const RR_PLAN_NUMBER=Object.fromEntries([['Shop','Shops','Boutique','Boutiques'],['Food to go','Food to go','Vente à emporter','Vente à emporter'],['Toilet','Toilets','Toilettes','Toilettes'],['Accessible toilet','Accessible toilets','Toilettes accessibles','Toilettes accessibles'],
 ['Changing place','Changing places','Toilettes adaptées avec banc','Toilettes adaptées avec banc'],['Ticket machine','Ticket machines','Distributeur de billets','Distributeurs de billets'],
 ['Lift','Lifts','Ascenseur','Ascenseurs'],['Escalator','Escalators','Escalier mécanique','Escaliers mécaniques'],['Café','Cafés','Café','Cafés'],['Restaurant','Restaurants','Restaurant','Restaurants'],
 ['Water fountain','Water fountains','Fontaine à eau','Fontaines à eau'],['Pet water point','Pet water points',"Point d'eau pour animaux","Points d'eau pour animaux"],
 ['Photo booth','Photo booths','Photomaton','Photomatons'],['Pharmacy','Pharmacies','Pharmacie','Pharmacies'],['Business centre','Business centres',"Centre d'affaires","Centres d'affaires"],
 ['Family room','Family rooms','Salle famille','Salles famille'],['First Class lounge','First Class lounges','Salon Première classe','Salons Première classe'],
 ['Defibrillator (AED)','Defibrillators (AED)','Défibrillateur (DAE)','Défibrillateurs (DAE)'],['Baby feeding room','Baby feeding rooms','Espace allaitement','Espaces allaitement'],
 ['Animal relief area','Animal relief areas','Espace pour animaux','Espaces pour animaux'],['Car park','Car parks','Parking','Parkings']]
 .flatMap(r=>[[r[0],r],[r[1],r]]));
const RR_PLAN_MANY=new Set(['Toilet','Accessible Toilet','Changing Places','Ticket machines','Information','Café','Restaurant','Lift','Escalator','Stairs','Water fountain','Seating','Cycle parking','Baby Changing']);
// Map and facilities together (owner 2026-12-17 "map & facilities together"): a map station adds its plan to the cards
// every station already has, in the order the site already uses (Services, Onward travel, Facilities - owner 2026-11-23):
//  - Onward travel: the plan's connections (the card every station with connections has), each row with its level and
//    opening the map at it;
//  - Facilities: opens with the small plan and the platforms, then the usual groups, each row with where it is and
//    whether it works. A station without a map shows the same cards without these additions.
function rrFacFilter(fac){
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
}
function rrPlanDirectory(name){
 const p=rrPlans.get(name);detail.querySelectorAll('.plan-onward').forEach(e=>e.remove());
 // Facilities - onward travel is its first group (owner 2026-12-17, db.info): the plan's connections fill it where the station
 // has none of its own; each row carries its level and opens the map at it
 const fac=detail.querySelector('.station-facilities');if(!fac)return;
 let onward=fac.querySelector('.station-onward');
 if(!onward&&p.connections?.some(c=>c.mode!=='cycle'&&c.mode!=='car')){
  fac.querySelector('.rr-card-title').insertAdjacentHTML('afterend',`<h4 class="rr-card-sub station-onward-sub plan-onward" data-rr-fr="Correspondances">Onward travel</h4><div class="station-services station-onward plan-onward">${p.connections.filter(c=>c.mode!=='cycle'&&c.mode!=='car').map(c=>rrConnRow([c.mode,c.name],name).replace('<div class="station-svc station-conn"',`<div class="station-svc station-conn" data-plan-conn="${c.mode}"`).replace(`<span>${c.name}</span>`,`<span data-rr-fr="${c.name_fr||c.name}">${c.name}</span>`)).join('')}</div>`);
  onward=fac.querySelector('.station-onward')}
 if(onward?.querySelector('.metro-connection')){
  for(const c of p.connections||[]){
   if(['cycle','car','metro'].includes(c.mode)||onward.querySelector('[data-mode="'+c.mode+'"]'))continue;
   onward.insertAdjacentHTML('beforeend',rrConnRow([c.mode,c.name],name));
   const r=onward.lastElementChild;r.dataset.planConn=c.mode;
   r.querySelector('.station-svc-name>span').dataset.rrFr=c.name_fr||c.name;
  }
 }
 onward?.querySelectorAll('.station-conn').forEach(r=>{const c=p.connections?.find(q=>q.mode===(r.dataset.planConn||r.dataset.mode));if(!c)return;
  if(r.matches('.metro-connection')){r.dataset.planConn=c.mode;return}
  {const nm=r.querySelector('.station-svc-name');nm?.insertAdjacentHTML('beforeend',rrPlanLevelBadges([c.level]));if(nm&&nm.children.length===2)nm.classList.add('svc-one-line')}   // only a level to say: on the name's line (owner 2026-12-17)
  r.classList.add('fac-locatable');r.setAttribute('role','button');r.tabIndex=0;if(rrPlanPhone())r.setAttribute('aria-expanded','false');
  const go=()=>rrPlanPhone()?rrPlanFacPanel(r,rrPlanOnePanel(r,r.querySelector('.station-svc-name>span')?.textContent||c.mode,null,c.level,`data-conn-map="${c.mode}"`))
   :rrPlanToggle({station:name,conn:c.mode},()=>rrOpenStationPlan(name,{conn:c.mode}));r.addEventListener('click',go);r.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})});
 // then the map's way in and the platforms, above the groups
 const faces=[...new Set(p.platforms.flatMap(x=>x.faces))].sort((a,b)=>(parseInt(a)||99)-(parseInt(b)||99)||a.localeCompare(b));
 fac.classList.add('plan-dir');
 // one way into the station map (owner 2026-12-17: "don't see the need to show this window"): a button like the hero's actions
 fac.querySelector('.rr-card-title').insertAdjacentHTML('afterend',`<button type="button" class="station-action plan-dir-open"><svg class="rr-action-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-map"></use></svg><span data-rr-fr="Plan de la gare">Station map</span><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>
  <h4 class="rr-card-sub plan-dir-platforms" data-rr-fr="Quais">Platforms</h4>${rrPlanFacesByLevel(p,faces)}`);
 // a tap on a wide screen opens the map beside the list at it (a second tap closes it); on a phone, where the map would cover the
 // list, it opens the platform's board under the squares first, the map one tap further (owner 2026-12-18 "mobile end: platforms
 // and way outs: show non-mapped station mini dept board with show on station map, show exit info and show on station map as well")
 for(const event of ['pointerenter','focus','pointerdown'])fac.querySelector('.plan-dir-open').addEventListener(event,()=>rrPlanSurroundings(p),{once:true,passive:true});
 fac.querySelectorAll('.plan-dir-face').forEach(b=>b.addEventListener('click',()=>{const f=b.dataset.face;
  if(!rrPlanPhone())return rrPlanToggle({station:name,face:f},()=>rrOpenStationPlan(name,{face:f}));
  rrPlanSquareBoard(fac,name,b,rrPlanFaceBoardHtml(name,f)+`<button type="button" class="fac-map-link" data-face-map="${f}">Show on station map</button>`)}));
 // the way outs under the platforms (owner 2026-12-18 "add way outs under platforms, use same square number badges just change
 // to yellow square black text"; "platforms, squares, divider, way outs, squares"): one square per numbered way out, in number
 // order; a tap opens the map at it with its card, as its marker does, and a second tap closes it
 {const ex=p.pois.map((q,i)=>[q,i]).filter(([q])=>q.fac==='Entrance'&&q.exit!=null).sort((a,b)=>a[0].exit-b[0].exit);
  if(ex.length){fac.querySelector('.plan-dir-faces').insertAdjacentHTML('afterend',`<h4 class="rr-card-sub plan-dir-wayouts" data-rr-fr="Sorties">Way outs</h4><div class="plan-dir-faces plan-dir-exits" role="group" aria-label="Way outs">${ex.map(([q,i])=>`<button type="button" class="plan-dir-face plan-dir-exit" data-door="${i}" aria-label="Way out ${q.exit}">${q.exit}</button>`).join('')}</div>`);
   fac.querySelectorAll('.plan-dir-exit').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.door;
    if(!rrPlanPhone())return rrPlanToggle({station:name,door:i},()=>rrOpenStationPlan(name,{door:i}));
    rrPlanSquareBoard(fac,name,b,rrPlanExitCardHtml(name,p.pois[i])+`<button type="button" class="fac-map-link" data-door-map="${i}">Show on station map</button>`)}))}}
 rrPlanSyncFaces();
 // the card's title says what it holds (owner 2026-12-17: "if map available: Map and facilities")
 const ttl=fac.querySelector('.rr-card-title');ttl.textContent='Map and facilities';ttl.dataset.rrFr='Plan et équipements';
 {const b=detail.querySelector('.station-action[data-action="facilities"]>span');if(b){b.textContent='Map and facilities';b.dataset.rrFr='Plan et équipements'}}   // the button names the card it jumps to
 rrFacFilter(fac);rrPlanSearch(fac,name);
 fac.querySelector('.plan-dir-open').addEventListener('click',()=>rrOpenStationPlan(name));
}
// search a big station's facilities (owner 2026-12-18 "a lot of facilities and vendors of cafe shops etc. should we set up a search
// function inside station info?" - "okay big stations only"): above the facility groups, in the station search's field; it finds
// a facility by name, a shop or café by its name, what it sells or where it is, a way out by number or where it leads, onward
// travel by name; every result with its level; a tap does what the same row or square does (a shop or café: the map at it)
const RR_PLAN_SEARCH_MIN={units:15,kinds:20};   // a big station: this many shops and cafés, or this many kinds of facility
// everyday words a passenger types for a facility or a shop's kind, English and French (the names themselves are always searched)
const RR_PLAN_SEARCH_WORDS={'Café':'coffee cafe','Restaurant':'food eat dinner lunch manger','Food to go':'food takeaway snack eat manger','Pharmacy':'chemist medicine pharmacie',
 'Toilet':'wc loo toilets restroom','Accessible Toilet':'wc loo toilets disabled','Changing Places':'wc toilets','Baby Changing':'nappy diaper baby','Ticket machines':'tickets billets',
 'Left luggage':'lockers bags baggage consigne','Lost property':'lost found objets trouvés','Water fountain':'drinking water eau','Information':'help info','Assistance':'help aide',
 'Metro entrance':'metro underground subway','Convenience store':'groceries food supermarket','Newsagent':'newspapers magazines journaux','Sandwich bar':'sandwiches food snack',
 'Bakery':'bread pastries food','Juice bar':'drinks smoothie','Noodle bar':'noodles food','Pizza':'food','Ice cream':'dessert glace'};
// Station-specific catalogue. Include a service only at stations that have an actual location.
const rrExtraKinds=[["Post office","post-office",126,3,"Post offices","Bureau de poste","Bureaux de poste","mail postal stamps parcels poste timbres courrier colis affranchissement"],["Meeting point", "meeting-point", 145, 0, "Meeting points", "Point de rencontre", "Points de rencontre", "meet rendez-vous"], ["Tourist information", "tourist-info", 142, 0, "Tourist information", "Office de tourisme", "Office de tourisme", "tourism visitor sightseeing tourisme"], ["Station reception", "reception", 115, 0, "Station reception", "Accueil de la gare", "Accueil de la gare", "help desk reception accueil"], ["Customer lounge", "customer-lounge", 113, 3, "Customer lounges", "Salon des voyageurs", "Salons des voyageurs", "waiting room attente"], ["Luggage trolleys", "trolley", 110, 3, "Luggage trolleys", "Chariots à bagages", "Chariots à bagages", "baggage carts trolley bagages"], ["Cash machine", "atm", 146, 3, "Cash machines", "Distributeur bancaire", "Distributeurs bancaires", "atm retrait argent dab cash"], ["Bureau de change", "currency", 147, 3, "Bureaux de change", "Bureau de change", "Bureaux de change", "currency exchange devises"], ["Post box", "postbox", 127, 3, "Post boxes", "Boîte aux lettres", "Boîtes aux lettres", "mail post letters poste courrier"], ["Showers", "station-shower", 128, 3, "Showers", "Douches", "Douches", "shower washing douche"], ["Vending machine", "vending", null, 4, "Vending machines", "Distributeur automatique", "Distributeurs automatiques", "beverage drinks snack boissons"], ["Cycle hire", "cycle-hire", 107, 5, "Cycle hire", "Location de vélos", "Location de vélos", "bicycle bike rental vélo"], ["Car hire", "car-hire", 109, 5, "Car hire", "Location de voitures", "Location de voitures", "rental auto voiture"], ["Private hire", "private-hire", "Private hire", 5, "Private hire", "VTC", "VTC", "minicab reserved car chauffeur"]];
for(const [key,icon,src,group,many,fr,frMany,words] of rrExtraKinds){
 ICONS[key]=icon;
 RR_PLAN_FR[key]=fr;RR_PLAN_FR[many]=frMany;
 RR_PLAN_NUMBER[key]=RR_PLAN_NUMBER[many]=[key,many,fr,frMany];
 RR_PLAN_SEARCH_WORDS[key]=words;
 if(!RR_FAC_GROUPS[group][2].includes(key))RR_FAC_GROUPS[group][2].push(key);
}
{const old=stationFacilities;
 stationFacilities=function(station){
 const base=old(station),p=rrPlans.get(station);
 if(!p?.nativeDistrict)return base;
 const found=new Set(p.pois.map(q=>q.fac));
 return [...new Set([...base,...rrExtraKinds.filter(([k])=>found.has(k)).map(([k])=>k)])];
}}
for(const [k] of rrExtraKinds)RR_PLAN_CORE.add(k);RR_PLAN_CORE.add('Defibrillator (AED)');

const rrPlanFold=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function rrPlanSearchIndex(fac,name){const p=rrPlans.get(name),fr=rrActiveLocale==='fr',L2=a=>a?(fr?a[1]||a[0]:a[0]):'',out=[];
 for(const t of fac.querySelectorAll('[data-plan-fac]')){const f=t.dataset.planFac,label=t.querySelector(':scope>span:not(.fac-icon)')?.firstChild?.textContent?.trim()||pictoLabel(f),L=rrPlanLocs(name,f),icon=t.querySelector('.fac-icon .plan-poi-chip')?.outerHTML||'';
  if(L.some(q=>q.vendor)){L.forEach((q,i)=>{if(!q.vendor)return;out.push({title:q.vendor,sub:[L2(q.kind),L2(q.where)].filter(Boolean).join(' · '),lv:rrPlanLevelBadge(q.level),badge:rrPlanVendorBadge(q,f),attrs:`data-fac-loc="${f}" data-at="${i}"`,
   hay:[q.vendor,...(q.kind||[]),...(q.where||[]),label,pictoLabel(f),RR_PLAN_SEARCH_WORDS[f],RR_PLAN_SEARCH_WORDS[q.kind?.[0]]].join(' ')})});continue}
  const lv=[...new Set(L.flatMap(q=>q.levels||[q.level]).filter(x=>x!=null))];
  out.push({title:label,sub:L.length===1&&L[0].where?L2(L[0].where):'',lv:lv.length?rrPlanLevelBadges(lv):'',badge:icon,tile:t,hay:[label,pictoLabel(f),RR_PLAN_SEARCH_WORDS[f],...L.flatMap(q=>q.where||[])].join(' ')})}
 for(const r of fac.querySelectorAll('.station-onward [data-plan-conn]')){const c=p.connections?.find(q=>q.mode===r.dataset.planConn);if(!c)continue;const nm=r.querySelector('.station-svc-name>span')?.textContent||c.name;
  out.push({title:nm,sub:'',lv:rrPlanLevelBadge(c.level),badge:r.querySelector('.station-conn-icon')?.outerHTML||'',tile:r,hay:[nm,c.name,c.name_fr,c.mode].join(' ')})}
 p.pois.forEach((q,i)=>{if(q.fac!=='Entrance'||q.exit==null)return;const to=(q.to||[]).map(x=>x.mode==='street'?x.name:rrPlanConnName(x));
  out.push({title:rrPlanExitTitle(q),sub:to.join(' · '),lv:rrPlanLevelBadge(q.level),badge:`<span class="plan-dir-face plan-dir-exit fac-search-exit" aria-hidden="true">${q.exit}</span>`,square:i,hay:[`way out ${q.exit}`,`sortie ${q.exit}`,`exit ${q.exit}`,...to].join(' ')})});
 return out}
function rrPlanSearch(fac,name){
 const p=rrPlans.get(name),units=p.pois.filter(q=>q.unit!=null).length,kinds=new Set(p.pois.filter(q=>q.unit==null).map(q=>q.fac)).size;
 if(units<RR_PLAN_SEARCH_MIN.units&&kinds<RR_PLAN_SEARCH_MIN.kinds)return;
 const first=fac.querySelector('.plan-dir-filter')||fac.querySelector('.station-onward-sub')||[...fac.querySelectorAll('.rr-card-sub')].find(h=>h.nextElementSibling?.classList.contains('station-picto-grid'));if(!first)return;
 first.insertAdjacentHTML('beforebegin',`<div class="search-picker-main fac-search"><div class="picker-control"><svg class="picker-search-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-find"></use></svg><input type="search" class="picker-input fac-search-input" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Search shops, cafés and facilities" aria-label="Search this station"></div></div><div class="fac-search-results" hidden></div>`);
 const box=fac.querySelector('.fac-search'),inp=box.querySelector('input'),res=box.nextElementSibling;
 rrClearButton(inp);   // the site's clear button (rr-info.js); its input event restores the groups
 if(rrActiveLocale==='fr')rrLocalizeSubtree(box);   // the placeholder and labels through the site's own French
 const rest=()=>{const a=[];for(let e=res.nextElementSibling;e;e=e.nextElementSibling)a.push(e);return a};
 const run=()=>{const q=rrPlanFold(inp.value).split(/\s+/).filter(Boolean);rest().forEach(e=>e.classList.toggle('fac-search-off',!!q.length));res.hidden=!q.length;if(!q.length){res.innerHTML='';return}
  const hits=rrPlanSearchIndex(fac,name).map(x=>({x,h:rrPlanFold(x.hay),t:rrPlanFold(x.title)})).filter(({h,t})=>q.every(w=>h.includes(w)||t.includes(w)))
   .sort((a,b)=>(b.t.startsWith(q[0])-a.t.startsWith(q[0]))||(b.t.includes(q[0])-a.t.includes(q[0]))||a.x.title.localeCompare(b.x.title));
  res.innerHTML=hits.length?`<ul class="fac-locs fac-vendors">${hits.map(({x},k)=>`<li><button type="button" class="fac-loc fac-vendor" data-hit="${k}" ${x.attrs||''}>${x.badge}<span class="fac-loc-name"><span class="fac-loc-line"><b>${x.title}</b>${x.lv}</span>${x.sub?`<small class="fac-vendor-sub">${x.sub}</small>`:''}</span></button></li>`).join('')}</ul>`
   :`<p class="plan-card-none">Nothing found at this station</p>`;
  if(rrActiveLocale==='fr')rrLocalizeSubtree(res);
  res.querySelectorAll('[data-hit]').forEach(b=>{const x=hits[+b.dataset.hit].x;if(x.attrs)return;b.addEventListener('click',()=>{inp.value='';run();
   if(x.square!=null)fac.querySelector(`.plan-dir-exit[data-door="${x.square}"]`)?.click();else{x.tile.scrollIntoView({block:'nearest'});x.tile.click()}})})};
 inp.addEventListener('input',run);inp.addEventListener('keydown',e=>{if(e.key==='Escape'){inp.value='';run()}})}
// the platform squares grouped by level (owner 2026-12-18 "should we group platforms by level?", "use uniform level representation
// badge for platform group"): with more than one level, each group starts with its square level chip at the squares' size, centred
// on the group's first row, the squares of every group starting in one column; groups in platform-number order
function rrPlanFacesByLevel(p,faces){const sq=f=>`<button type="button" class="plan-dir-face" data-face="${f}" aria-label="Platform ${f}">${f}</button>`;
 const lv=new Map();for(const x of p.platforms)for(const f of x.faces)if(!lv.has(f))lv.set(f,x.level);
 const groups=new Map();for(const f of faces){const l=lv.get(f)??p.home_level??0;(groups.get(l)||groups.set(l,[]).get(l)).push(f)}
 if(groups.size<2)return `<div class="plan-dir-faces" role="group" aria-label="Platforms">${faces.map(sq).join('')}</div>`;
 return `<div class="plan-dir-faces plan-dir-levels" role="group" aria-label="Platforms">${[...groups].map(([l,fs])=>`${rrPlanLevelBadge(l)}<div class="plan-dir-level-faces">${fs.map(sq).join('')}</div>`).join('')}</div>`}
// a platform's board: its sign, its level where the station is mapped, its next trains
function rrPlanFaceBoardHtml(name,f){const p=rrPlans.get(name),pl=p?.platforms.find(x=>x.faces.includes(f));
 return rrPlanCardHtml({badge:`<span class="plan-face-chip">${f}</span>`,title:`${rrPlanT('Platform')} ${f}`,where:pl?rrPlanLevelLine(pl.level,p):'',h:rrPlanT('Next trains'),body:rrPlanNextTrains(name,f)})}
// a square's board opens under its squares, one at a time in the card; a second tap on the same square folds it
function rrPlanSquareBoard(fac,name,b,html){const was=b.getAttribute('aria-pressed')==='true';
 fac.querySelector('.plan-dir-board')?.remove();fac.querySelectorAll('.plan-dir-face').forEach(x=>x.setAttribute('aria-pressed','false'));if(was)return;
 b.setAttribute('aria-pressed','true');b.closest('.plan-dir-faces').insertAdjacentHTML('afterend',`<div class="plan-dir-board">${html}</div>`);
 const el=fac.querySelector('.plan-dir-board');rrPlanWireDeps(el,name);if(rrActiveLocale==='fr')rrLocalizeSubtree(el)}
function rrStationBoard(name){
 const fac=detail.querySelector('.station-facilities');if(!fac)return;
 detail.querySelectorAll('.station-picto-grid').forEach(g=>g.classList.add('fac-located'));fac.classList.add('plan-dir','plan-dir-nomap');
 const faces=[...new Set(TRAINS.flatMap(t=>{const q=t.basePlatforms?.[name];return q?[String(q)]:[]}))].sort((a,b)=>(parseInt(a)||99)-(parseInt(b)||99)||a.localeCompare(b));
 if(faces.length){
  fac.querySelector('.rr-card-title').insertAdjacentHTML('afterend',`<h4 class="rr-card-sub plan-dir-platforms" data-rr-fr="Quais">Platforms</h4><div class="plan-dir-faces" role="group" aria-label="Platforms">${faces.map(f=>`<button type="button" class="plan-dir-face" data-face="${f}" aria-pressed="false" aria-label="Platform ${f}">${f}</button>`).join('')}</div>`);
  const row=fac.querySelector('.plan-dir-faces');
  row.querySelectorAll('.plan-dir-face').forEach(b=>b.addEventListener('click',()=>rrPlanSquareBoard(fac,name,b,rrPlanFaceBoardHtml(name,b.dataset.face))))}
 rrFacFilter(fac);
}
{const base=fillStationInfo;fillStationInfo=function(name=currentStation,...rest){
 base(name,...rest);if(!rrPlans.has(name)){rrStationBoard(name);return}
 rrPlanDirectory(name);
 // Facilities: every row the map can locate shows its level(s); a row without opening hours opens the map at it, a row
 // with hours keeps its hours panel, which carries "Show on station map"
 // One-off facilities (RR Services, city check-in, lounge, police - one, at a big station two) show just where they are;
 // facilities found throughout a station (toilets, ticket machines...) also say how many places (owner 2026-12-17)
 const levels=new Map();for(const q of rrPlans.get(name).pois){const k=pictoLabel(q.fac);if(!levels.has(k))levels.set(k,{fac:q.fac,lv:new Set(),n:0});const h=levels.get(k);h.lv.add(q.level);h.n++}
 for(const c of rrPlans.get(name).connections||[])if(c.mode==='cycle'||c.mode==='car'){const f=c.mode==='car'?'Car park':'Cycle parking';levels.set(pictoLabel(f),{fac:f,lv:new Set([c.level]),n:1})}   // parking is a facility; the plan has it as a connection   // cycle parking is a facility; the plan has it as a connection
 for(const [kind,fac] of [['lift','Lift'],['escalator','Escalator']]){const L=rrPlans.get(name).links.filter(k=>k.kind===kind);if(L.length)levels.set(pictoLabel(fac),{fac,lv:new Set(L.flatMap(k=>k.levels)),n:L.length})}
 // the list goes to one column here: each row carries a second line, so the narrow two-column layout would wrap names
 detail.querySelectorAll('.station-picto-grid').forEach(g=>g.classList.add('fac-located'));
 // the map is the station's own record (owner 2026-12-18): a station with no lift or escalator on its map lists none - the
 // tier's template names them everywhere; every other listed facility must be on the map (site audit)
 {const P_=rrPlans.get(name);for(const [kind,fac] of [['lift','Lift'],['escalator','Escalator']])if(!P_.links.some(k=>k.kind===kind))
  detail.querySelectorAll(`.station-facilities .facility[title="${fac}"],.station-facilities .facility[data-fac="${fac}"]`).forEach(t=>t.remove())}
 {const P_=rrPlans.get(name),grid=detail.querySelector('.station-facilities .facility[data-fac="Café"],.station-facilities .facility[data-fac="Restaurant"],.station-facilities .facility[data-fac="Pharmacy"]')?.parentElement;
  for(const f of ['Shop','Food to go'])if(grid&&P_.pois.some(q=>q.fac===f)&&!grid.querySelector(`[data-fac="${f}"]`)){   // the shop and food units' businesses (owner 2026-12-17)
   grid.insertAdjacentHTML('beforeend',`<div class="facility" data-fac="${f}" title="${f}"><span class="fac-icon">${rrFacilityIcon(f)}</span><span>${f}</span></div>`);
   const s_=levels.get(f)||{fac:f,lv:new Set(),n:0};for(const q of P_.pois.filter(q=>q.fac===f)){s_.lv.add(q.level);s_.n++}levels.set(f,s_)}}
 detail.querySelectorAll('.facility').forEach(tile=>{const label=tile.title||tile.dataset.fac&&pictoLabel(tile.dataset.fac)||tile.textContent.trim();const hit=levels.get(label);if(!hit){if(RR_PLAN_THROUGHOUT.has(tile.dataset.fac||label))tile.classList.add('fac-one-line');return}   // a throughout-the-station row is a one-line row too
  // one muted second line, so every row keeps the list's single height: where a one-off facility is, or how many
  // places a common one has (their levels are one tap away on the map)
  const floors=rrPlans.get(name).levels.filter(l=>(rrPlans.get(name).level_names?.[l]?.[0])!=='Footbridge'),everywhere=floors.every(l=>hit.lv.has(l));
  const av=rrPlanAvail(name,hit.fac);
  const lvs=[...hit.lv].sort((x,y)=>y-x);
  // second line: a fault first; else where a one-off facility is, or how many places a common one has; nothing when it
  // is on every level (owner: "if facilities available on every level - no need to specify")
  // owner 2026-12-17: a fault first; else how many places whenever there is more than one ("why no locations number?");
  // else the one place's level, on the name's own line (measured: name + badge fit one line at 375 px, so no second line)
  const nLoc=rrPlanLocs(name,hit.fac).length||hit.n;
  const sub=av?.out===av?.n&&av?['Out of order','Hors service']:av?.out?[`${av.out} of ${av.n} out of order`,`${av.out} sur ${av.n} hors service`]
   :nLoc>1?[`${nLoc} locations`,`${nLoc} emplacements`]:'levels';
  // the name by count: singular for one place, plural for more (owner 2026-12-17 item 5); RR Services and onward rows keep theirs
  const nm=RR_PLAN_NUMBER[label];const tx=tile.querySelector(':scope>span:not(.fac-icon)');
  if(nm&&tx){const one=nLoc<=1,t0=[...tx.childNodes].find(c=>c.nodeType===3&&c.nodeValue.trim());
   if(t0){const sp=document.createElement('span');sp.className='fac-name';sp.textContent=one?nm[0]:nm[1];sp.dataset.rrFr=one?nm[2]:nm[3];t0.replaceWith(sp)}
   tile.title=one?nm[0]:nm[1]}
  tile.dataset.planFac=hit.fac;
  if(sub==='levels'){tx?.insertAdjacentHTML('beforeend',rrPlanLevelBadges(lvs));tile.classList.add('fac-one-line')}
  else if(sub)tile.querySelector(':scope>span:not(.fac-icon)')?.insertAdjacentHTML('beforeend',`<small class="fac-count${av?.out?(av.out<av.n?' is-partial':' is-out'):''}" data-rr-fr="${sub[1]}">${sub[0]}</small>`);tile.classList.add('fac-has-level');
  {const V=rrPlanLocs(name,hit.fac).filter(q=>q.hours),d=tile.querySelector('.fac-dot');if(V.length&&d)d.classList.toggle('open',V.some(v=>rrOpenStatus(v.hours).open))}   // open if any of its businesses is
  if(av){let d=tile.querySelector('.fac-dot');const closed=d&&!d.classList.contains('open')&&!d.classList.contains('fault');
   if(!closed){if(!d){tile.insertAdjacentHTML('beforeend','<i class="fac-dot" aria-hidden="true"></i>');d=tile.querySelector('.fac-dot')}
    d.className='fac-dot '+(av.out===0?'open':av.out<av.n?'partial':'fault')}}
  {const V=rrPlanLocs(name,hit.fac).filter(q=>q.hours);   // a facility of businesses without station hours (Restaurant): its row opens the businesses' card
   if(V.length&&tile.tagName==='DIV'){tile.classList.add('fac-locatable','has-locs');tile.setAttribute('role','button');tile.tabIndex=0;tile.setAttribute('aria-expanded','false');
    if(!tile.querySelector('.fac-dot'))tile.insertAdjacentHTML('beforeend',`<i class="fac-dot${V.some(v=>rrOpenStatus(v.hours).open)?' open':''}" aria-hidden="true"></i>`);
    const go=()=>rrPlanFacPanel(tile,rrFacilityDetail(hit.fac,V[0].hours));
    tile.addEventListener('click',go);tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}});return}}
  const locs=tile.tagName==='DIV'?rrPlanLocList(name,hit.fac,null):'';
  if(locs){tile.classList.add('fac-locatable','has-locs');tile.setAttribute('role','button');tile.tabIndex=0;tile.setAttribute('aria-expanded','false');
   const go=()=>rrPlanFacPanel(tile,`<div class="fac-detail fac-locs-panel">${locs}</div>`);
   tile.addEventListener('click',go);tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})}
  else if(tile.tagName==='DIV'){tile.classList.add('fac-locatable');tile.setAttribute('role','button');tile.tabIndex=0;
   if(rrPlanPhone())tile.setAttribute('aria-expanded','false');
   const go=()=>{if(rrPlanPhone())return rrPlanFacPanel(tile,rrPlanOnePanel(tile,tile.title,tile.querySelector('.fac-name')?.dataset.rrFr,lvs[0],`data-fac-map="${hit.fac}"`));
    const m={'Cycle parking':'cycle','Car park':'car'}[hit.fac];rrPlanToggle(m?{station:name,conn:m}:{station:name,fac:hit.fac},()=>rrOpenStationPlan(name,{fac:hit.fac}))};tile.addEventListener('click',go);tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})}});
}}
// Where a facility is found in several places (owner 2026-12-17, as db.info): its row opens a list of every place - level,
// where it is in words (the builder's `where`, from the plan's named areas, platforms and way outs) and, on the right, whether
// it works or is open; a place opens the map at it alone. Ordered top level first.
// a business's status in a few words, so its line never wraps: "Open until 22:00", "Opens 06:30", "Opens tomorrow 06:30"
function rrPlanShortStatus(h){const t=rrOpenStatus(h).text;let m;
 if(t==='Open 24 hours')return [t,'Ouvert 24 h/24'];
 if(m=/^Open now · closes (\S+)$/.exec(t))return [`Open until ${m[1]}`,`Ouvert jusqu’à ${m[1]}`];
 if(m=/^Closed · opens tomorrow (\S+)$/.exec(t))return [`Opens tomorrow ${m[1]}`,`Ouvre demain à ${m[1]}`];
 if(m=/^Closed · opens (Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\S+)$/.exec(t))return [`Opens ${m[1]} ${m[2]}`,`Ouvre ${RR_DAYS_FR[RR_DAYS.findIndex(x=>x.startsWith(m[1]))]} à ${m[2]}`];
 if(m=/^Closed · opens (\S+)$/.exec(t))return [`Opens ${m[1]}`,`Ouvre à ${m[1]}`];
 return [t,'Fermé']}
// a facility's businesses: name, place, its own open status now; a tap shows it on the map with its week's hours
// a business's own badge (owner 2026-12-18 "add an icon badge for each (which will be subs by logo later)"): for now its
// facility's pictogram; a business's logo replaces it here, in the list and on its map card alike
function rrPlanVendorBadge(q,fac){return rrPlanChip(fac,' fac-vendor-logo').replace('<span ',`<span data-vendor="${q.vendor}" `)}
function rrPlanVendorList(name,fac){
 const L=rrPlanLocs(name,fac),fr=rrActiveLocale==='fr';
 return `<ul class="fac-locs fac-vendors">${L.map((q,i)=>({q,i})).filter(({q})=>q.hours).map(({q,i})=>{const st=rrOpenStatus(q.hours);
  return `<li><button type="button" class="fac-loc fac-vendor" data-fac-loc="${fac}" data-at="${i}">${rrPlanVendorBadge(q,fac)}<span class="fac-loc-name"><span class="fac-loc-line"><b>${q.vendor}</b>${rrPlanLevelBadge(q.level)}</span><small class="fac-vendor-sub"><span data-rr-fr="${q.kind?q.kind[1]:q.where?.[1]||''}">${q.kind?q.kind[0]:q.where?.[0]||''}</span> · <span data-rr-fr="${rrPlanShortStatus(q.hours)[1]}">${rrPlanShortStatus(q.hours)[0]}</span></small></span><i class="fac-dot${st.open?' open':''}" aria-hidden="true"></i></button></li>`}).join('')}</ul>`}
// Every facility row opens its panel first on a phone (owner 2026-12-18 "use A", after "why some facilities when clicked jumped
// to maps some shows show on station map button?"): the map is one tap further, on the panel's "Show on station map" or a place
// in its list. On a wider screen the map sits beside the list, so a one-place row still shows it there at once.
const rrPlanPhone=()=>matchMedia('(max-width:750px)').matches;
function rrPlanFacPanel(tile,html){   // open a row's panel under it, folding any other in its group; a second tap folds it
 if(!tile.matches('.metro-connection')&&tile.parentElement?.querySelector('.tube-detail'))rrTubeClear();const grid=tile.parentElement,was=tile.getAttribute('aria-expanded')==='true';
 grid.querySelectorAll('.fac-detail').forEach(x=>x.remove());grid.querySelectorAll('[aria-expanded]').forEach(b=>b.setAttribute('aria-expanded','false'));
 if(was)return;tile.insertAdjacentHTML('afterend',html);tile.setAttribute('aria-expanded','true')}
function rrPlanOnePanel(tile,en,fr,level,map){   // a one-place row's panel: its sign, its name, its level line (as the map card's), the map link
 const icon=tile.querySelector('.fac-icon')?.innerHTML??tile.querySelector('.station-conn-icon')?.outerHTML??'';
 return `<div class="fac-detail fac-one-panel"><div class="fac-detail-head"><span class="fac-detail-icon">${icon}</span><div><strong${fr?` data-rr-fr="${fr}"`:''}>${en}</strong>${level!=null?rrPlanLevelLine(level,rrPlans.get(rrFacStation||currentStation)):''}</div></div><button type="button" class="fac-map-link" ${map}>Show on station map</button></div>`}
function rrPlanLocList(name,fac,hours){
 const p=rrPlans.get(name),L=p?rrPlanLocs(name,fac):[];if(L.length<2||!L.every(q=>q.where))return '';
 const top=q=>q.level??Math.max(...q.levels);
 const open=hours?rrOpenStatus(hours).open:null,fr=rrActiveLocale==='fr';
 const items=L.map((q,i)=>({q,i})).sort((a,b)=>top(b.q)-top(a.q)||a.q.where[0].localeCompare(b.q.where[0]));
 return `<ul class="fac-locs">${items.map(({q,i})=>{const out=rrPlanLocOut(name,fac,i),st=out?'fault':fac in RR_PLAN_STATUS_RATE||open!=null?(open===false?'':'open'):null;
  return `<li><button type="button" class="fac-loc" data-fac-loc="${fac}" data-at="${i}"><span class="fac-loc-name"><span class="fac-loc-line"><span data-rr-fr="${q.where[1]}">${q.where[0]}</span>${q.levels?rrPlanLevelBadges(q.levels):rrPlanLevelBadge(q.level)}</span>${out?`<small class="fac-count is-out" data-rr-fr="Hors service">Out of order</small>`:''}</span>${st==null?'':`<i class="fac-dot${st?' '+st:''}" aria-hidden="true"></i>`}</button></li>`}).join('')}</ul>`;
}
{const base=rrFacilityDetail;rrFacilityDetail=function(f,hours){
 const p=rrPlans.get(rrFacStation),V=p?rrPlanLocs(rrFacStation,f).filter(q=>q.hours):[];
 // vendors (owner 2026-12-17): each café, restaurant or pharmacy is its own business - its own name, hours and place
 if(V.length){const sts=V.map(v=>rrOpenStatus(v.hours)),nOpen=sts.filter(x=>x.open).length;
  let h=base(f,V[0].hours);
  if(V.length>1)h=h.replace(/<span class="fac-status[^"]*">[^<]*<\/span>/,`<span class="fac-status${nOpen?' open':''}" data-rr-fr="${nOpen} sur ${V.length} ouvert${nOpen>1?'s':''}">${nOpen} of ${V.length} open now</span>`);
  h=h.replace(/<dl class="fac-hours">[\s\S]*?<\/dl>/,'');   // one logic for every business facility, as Cafés (owner 2026-12-18): a business's hours are in its own card
  const nm=RR_PLAN_NUMBER[pictoLabel(f)];if(nm){const one=V.length<=1;h=h.replace(/<strong>[^<]*<\/strong>/,`<strong data-rr-fr="${one?nm[2]:nm[3]}">${one?nm[0]:nm[1]}</strong>`)}
  return h.replace(/<\/div>$/,rrPlanVendorList(rrFacStation,f)+'</div>')}
 let html=base(f,hours);
 if(!p?.pois.some(x=>x.fac===f))return html;
 {const nm=RR_PLAN_NUMBER[pictoLabel(f)];if(nm){const one=rrPlanLocs(rrFacStation,f).length<=1;   // the head says the row's own name, by count
  html=html.replace(/<strong>[^<]*<\/strong>/,`<strong data-rr-fr="${one?nm[2]:nm[3]}">${one?nm[0]:nm[1]}</strong>`)}}
 const locs=rrPlanLocList(rrFacStation,f,hours);   // several places: the list stands for the map link
 if(!locs&&!matchMedia('(max-width:750px)').matches)return html;   // desktop: the row's tap already shows it on the map (owner 2026-12-17)
 return html.replace(/<\/div>$/,locs?`${locs}</div>`:`<button type="button" class="fac-map-link" data-fac-map="${f}">Show on station map</button></div>`);
}}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-fac-map]');if(b){e.preventDefault();rrOpenStationPlan(rrFacStation,{fac:b.dataset.facMap});return}
 {const c=e.target.closest?.('[data-replacement-map]');if(c){
   e.preventDefault();e.stopPropagation();
   rrOpenStationPlan(decodeURIComponent(c.dataset.planStation),{conn:'replacement',busStop:c.dataset.replacementMap});return}}
 {const c=e.target.closest?.('[data-conn-map]');if(c){e.preventDefault();rrOpenStationPlan(rrFacStation||currentStation,{conn:c.dataset.connMap});return}}
 {const c=e.target.closest?.('[data-face-map]');if(c){e.preventDefault();e.stopPropagation();rrOpenStationPlan(c.dataset.planStation?decodeURIComponent(c.dataset.planStation):currentStation,{face:c.dataset.faceMap});return}}   // a platform link names its station (train details, journey legs)
 {const c=e.target.closest?.('[data-door-map]');if(c){e.preventDefault();rrOpenStationPlan(currentStation,{door:+c.dataset.doorMap});return}}
// a facility with opening hours: one tap opens its hours AND shows it on the map beside them (owner 2026-12-17: "both map
// action + show hours card"); on a phone the map would cover the hours, so there the panel keeps its map link
 if(e.target.closest?.('.station-facilities'))setTimeout(rrPlanSyncList,0);   // open or fold: the map follows
 const lc=e.target.closest?.('[data-fac-loc]');if(lc){e.preventDefault();rrOpenStationPlan(rrFacStation||currentStation,{fac:lc.dataset.facLoc,at:+lc.dataset.at});return}
 // a timetable's platform number is plain text, never a way into the map (owner 2026-12-18 "do not make timetable card platform clickable")
},true);

{const base=rrApplyLocale;rrApplyLocale=function(code){base(code);if(rrPlans.size){rrPlanCloseCard();rrDrawPlans()}}}
// this file loads after the app: a Station information panel already open (deep link #station/…) is rebuilt once so a
// station with a map gets its map card and located facilities
{const open=detail?.querySelector('.station-hero')?.dataset.station;if(open&&S.has(open))fillStationInfo(open)}

// Local review links. Normal RR Info startup remains unchanged.
setTimeout(()=>{
 const query=new URLSearchParams(location.search), key=query.get('pilot');
 const st={amptonside:'Amptonside Central',yenchia:'Yenchia Main',mapleriver:'Mapleriver Central',peiting:'Peiting Central',vindelle:'Vindelle-Central',havenbolme:'Havenbolme Hbf',comberet:'Comberet',rivelle:'Port-Rivelle'}[key];
 if(!rrPlans.has(st))return;setCurrentStation(st);
 if(query.has('fr'))rrSetLanguage('fr');
 if(query.has('dark'))document.documentElement.dataset.theme='dark';

 const vendor=query.has('vendor')&&rrPlans.get(st).pois.find(q=>q.vendor===query.get('vendor'));
 const target=query.has('facility')&&rrPlanHasFacility(st,query.get('facility'))?{fac:query.get('facility'),at:0}:vendor?rrPlanPoiSel(st,vendor):query.has('face')?{face:query.get('face')}:{level:Number(query.get('floor')||0)};
 if(query.has('historic')&&target.level===0)target.reviewPoint={mapleriver:[1323.10,2174.16,2380],havenbolme:[732.19,1952.32,5100]}[key];
 requestAnimationFrame(()=>requestAnimationFrame(()=>rrOpenStationPlan(st,target)));

});

// The train, journey and calling-point panels all use rrBusBay. Keep the assignment in RR Info.
const rrBookedBayMarkup=rrBusBay;
rrBusBay=function(t,station){
 const mark=rrBookedBayMarkup(t,station);
 const c=rrPlans.get(station)?.connections?.find(x=>x.mode==='replacement');
 if(!c)return mark;
 const letter=mark.match(/Bus stop ([A-Z])/u)?.[1]||'';
 if(mark&&!c.bays?.some(b=>b.letter===letter))return mark;
 const text=mark||'<span data-rr-fr="Parvis de la gare">Station forecourt</span>';
 return `<button type="button" class="station-link rr-bus-map-link" data-replacement-map="${letter}" data-plan-station="${encodeURIComponent(station)}" title="Show on station map">${text}</button>`;
};

// Keep the timetable's map action in sync even when plans arrive after the station.
{
 const info=$('stationInfoLeft'),button=info.cloneNode(true);
 button.id='stationMapLeft';
 button.querySelector('use').setAttribute('href','#rr-ui-map');
 const text=button.querySelector('.rr-station-fac-text');
 text.dataset.rrFr='Plan de la gare';
 text.textContent='Station map';
 const actions=document.createElement('div');
 actions.className='station-actions-left';
 info.before(actions);actions.append(info,button);
 if(rrActiveLocale==='fr')rrLocalizeSubtree(actions);
 window.rrSyncMapAction=name=>{button.hidden=!rrPlans.has(name)};
 window.rrSyncMapAction(currentStation);
 button.addEventListener('click',()=>{if(rrPlans.has(currentStation))rrOpenStationPlan(currentStation)});
}
