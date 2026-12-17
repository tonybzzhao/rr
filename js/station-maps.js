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
 'Station map':'Plan de la gare','Close':'Fermer','Platform':'Voie','Lift':'Ascenseur','Escalator':'Escalier mécanique','Stairs':'Escalier'};
{const base=rrFrenchText;rrFrenchText=function(src){const k=src?.trim();return k&&Object.hasOwn(RR_PLAN_FR,k)?src.replace(k,RR_PLAN_FR[k]):base(src)}}   // rrFrenchExact is frozen
function rrPlanLevelName(l){return rrPlanT(l===0?'Ground floor':`Level ${l}`.replace('-','−'))}
function rrPlanLevelChip(l){return l===0?'0':String(l).replace('-','−')}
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
   deepest zoom over a mapped station. Leaving the plan (zooming out to the network's limit or panning off it) ends it, so the
   rest of the map keeps the network's own deepest zoom and every check of it is unchanged. */
let rrPlanMode=false;
const rrNetMaxZoom=rrMaxZoom;
rrMaxZoom=function(){return rrPlanMode?Math.max(rrNetMaxZoom(),RR_PLAN_PX_PER_KM/(RR_UNITS_PER_KM*(fit||1))):rrNetMaxZoom()};
{const base=rrSetMapScale;rrSetMapScale=function(factor,px=W/2,py=H/2,...rest){
 if(!rrPlanMode&&rrPlans.size&&factor>1&&zoom>=rrNetMaxZoom()*.98&&rrPlanAt(px,py))rrPlanMode=true;
 return base(factor,px,py,...rest)}}
{const base=rrAnimateZoom;rrAnimateZoom=function(factor,x=W/2,y=H/2){
 if(!rrPlanMode&&rrPlans.size&&factor>1&&zoom>=rrNetMaxZoom()*.98&&rrPlanAt(x,y))rrPlanMode=true;
 return base(factor,x,y)}}
{const base=rrPlaceWorld;rrPlaceWorld=function(){
 if(rrPlanMode&&(zoom<=rrNetMaxZoom()*1.0001||!rrPlanAtCentre())){
  // leaving the plan: back to the network's limit around the same point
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
function rrDrawPlans(){
 if(!rrPlans.size||!W)return;
 const [g,lab]=rrPlanEnsureLayers();g.replaceChildren();lab.replaceChildren();lab.removeAttribute('transform');   // drawn afresh in screen space, like the network's labels
 const ppk=rrPlanPxPerKm(),on=ppk>=RR_PLAN_SHOW_PX_PER_KM;
 map.classList.toggle('plan-on',on);
 const cur=rrPlanCurrent();rrPlanControls(cur);
 if(!on){rrPlanCloseCard();return}
 const fade=Math.min(1,(ppk-RR_PLAN_SHOW_PX_PER_KM)/(RR_PLAN_SHOW_PX_PER_KM*.8));
 g.style.opacity=lab.style.opacity=fade.toFixed(3);
 const detail=ppk>=RR_PLAN_DETAIL_PX_PER_KM;
 for(const [name,p] of rrPlansInView(80)){
  const lv=rrPlanLevelOf(name),cls=l=>l===lv?'':' plan-off';
  const add=(parent,tag,attrs)=>{const n=se(tag,attrs);parent.append(n);return n};
  const pg=add(g,'g',{class:'plan','data-station':name});
  for(const w of p.water)add(pg,'path',{d:w.d,class:'plan-water'+(w.type==='line'?' plan-water-line':'')});
  for(const c of p.context)add(pg,'path',{d:c.d,class:'plan-ctx plan-ctx-'+c.kind});
  for(const a of p.areas)add(pg,'path',{d:a.d,class:`plan-area plan-${a.kind}${cls(a.level)}`});
  for(const l of p.lines)add(pg,'path',{d:l.d,class:'plan-line'+(l.level<0?' plan-tunnel':'')+cls(l.level)});
  for(const pl of p.platforms){
   const el=add(pg,'path',{d:pl.d,class:'plan-platform'+cls(pl.level)+(rrPlanFocus?.station===name&&pl.faces.includes(rrPlanFocus.face)?' is-focus':'')});
   el.dataset.faces=pl.faces.join(' ');
  }
  for(const t of p.tracks)add(pg,'path',{d:t.d,class:'plan-track'+(t.level<0?' plan-tunnel':'')+cls(t.level)});
  for(const a of p.access)add(pg,'path',{d:a.d,class:'plan-access'+cls(a.level)});
  // screen-space labels: platform numbers (buttons), sections, facilities, area names
  const S_=(x,y)=>rrProjectScreenPoint(x,y);
  for(const a of p.areas){if(!a.label||!a.name||(ppk>=RR_PLAN_POI_PX_PER_KM?a.kind==='building':!detail&&a.kind!=='building'))continue;const s=S_(...a.label);
   add(lab,'text',{x:s.x,y:s.y,class:'plan-area-label'+cls(a.level),'text-anchor':'middle'}).textContent=rrPlanFr(a.name,a.name_fr||a.name)}
  for(const pl of p.platforms){
   // one sign per platform, faces side by side as on an island platform's sign (DB/SBB style)
   {const s=S_(...pl.label),w=20,n=pl.faces.length,x0=-n*w/2;
    const sign=add(lab,'g',{class:'plan-sign'+cls(pl.level),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`});
    add(sign,'rect',{x:x0-2,y:-12,width:n*w+4,height:24,rx:5,class:'plan-sign-bg'});
    for(const [i,f] of pl.faces.entries()){const focus=rrPlanFocus?.station===name&&rrPlanFocus.face===f;
     const b=add(sign,'g',{class:'plan-face'+(focus?' is-focus':''),transform:`translate(${x0+i*w+w/2} 0)`,tabindex:pl.level===lv?'0':'-1',role:'button','aria-label':`${rrPlanT('Platform')} ${f}`});
     add(b,'rect',{x:-w/2+1,y:-10,width:w-2,height:20,rx:3});add(b,'text',{'text-anchor':'middle','dominant-baseline':'central'}).textContent=f;
     const open=e=>{e.stopPropagation();rrPlanFaceCard(name,f)};
     b.addEventListener('click',open);b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}});
    }}
   if(detail)for(const sec of pl.sections){const s=S_(sec.x,sec.y),lit=rrPlanFocus?.station===name&&pl.faces.includes(rrPlanFocus.face)&&rrPlanFocus.sections?.includes(sec.letter);
    add(lab,'text',{x:s.x,y:s.y,class:'plan-section'+cls(pl.level)+(lit?' is-lit':''),'text-anchor':'middle','dominant-baseline':'central'}).textContent=sec.letter}
  }
  if(ppk>=RR_PLAN_POI_PX_PER_KM)for(const poi of p.pois){
   const s=S_(poi.x,poi.y);
   if(poi.fac==='Entrance'){const e=add(lab,'g',{class:'plan-entrance'+cls(poi.level),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`});
    add(e,'circle',{r:4});if(ppk>=RR_PLAN_POI_PX_PER_KM*1.3)add(e,'text',{y:-9,'text-anchor':'middle'}).textContent=rrPlanFr('Entrance','Entrée');continue}
   const hit=rrPlanFocus?.station===name&&rrPlanFocus.fac===poi.fac;
   if(!rrPlanHasFacility(name,poi.fac)||!rrPlanIcon(poi.fac)||!hit&&!RR_PLAN_CORE.has(poi.fac))continue;
   const b=add(lab,'g',{class:'plan-poi'+cls(poi.level)+(hit?' is-focus':''),transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`,tabindex:poi.level===lv?'0':'-1',role:'button','aria-label':rrPlanT(pictoLabel(poi.fac))});
   add(b,'circle',{r:hit?15:12});b.insertAdjacentHTML('beforeend',rrPlanIcon(poi.fac,hit?20:16));
   b.addEventListener('click',e=>{e.stopPropagation();rrPlanPoiCard(name,poi)});
  }
  const seen=[];
  for(const k of p.links){if(ppk<RR_PLAN_POI_PX_PER_KM)break;if(!k.levels.includes(lv))continue;const s=S_(k.x,k.y);
   if(seen.some(q=>Math.hypot(q.x-s.x,q.y-s.y)<20))continue;seen.push(s);
   const b=add(lab,'g',{class:'plan-link',transform:`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`});
   add(b,'rect',{x:-8,y:-8,width:16,height:16,rx:3});
   if(k.kind==='stairs')add(b,'path',{d:'M-5 4H-2V1H1V-2H4V-5',class:'plan-stairs'});else b.insertAdjacentHTML('beforeend',rrPlanIcon(k.kind==='lift'?'Lift':'Escalator',14))}
 }
 for(const [name] of rrPlansInView(80)){
  document.querySelectorAll(`#stationLayer .mapnode[aria-label="${name}"],#labelLayer .station-label[data-station="${name}"]`).forEach(n=>n.classList.add('plan-hidden'));
 }
 if(rrPlanCard)rrPlanPlaceCard();
}
function rrPlanIcon(fac,size){
 const html=rrFacilityIcon(fac);if(!html||!/<use /.test(html))return '';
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
// level stack (signed labels, like the station signs) beside the zoom buttons, only while a plan is shown
function rrPlanControls(cur){
 let box=document.getElementById('planLevels');
 if(!box){box=document.createElement('div');box.id='planLevels';box.className='plan-levels';box.setAttribute('role','group');container.append(box)}
 if(!cur){box.hidden=true;box.replaceChildren();document.getElementById('planNote')?.remove();return}
 const [name,p]=cur,lv=rrPlanLevelOf(name),key=name+'|'+lv+'|'+rrActiveLocale;
 box.hidden=false;box.setAttribute('aria-label',rrPlanT('Levels'));
 if(box.dataset.key!==key){box.dataset.key=key;
  box.innerHTML=[...p.levels].sort((a,b)=>b-a).map(l=>`<button type="button" data-level="${l}" aria-pressed="${l===lv}" title="${rrPlanLevelName(l)}">${rrPlanLevelChip(l)}</button>`).join('');
  box.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{rrPlanLevel.set(name,Number(b.dataset.level));rrDrawPlans()}));
 }
 let note=document.getElementById('planNote');
 if(!note){note=document.createElement('div');note.id='planNote';note.className='plan-note';container.append(note)}
 note.innerHTML=`<strong>${name}</strong><span>${rrPlanLevelName(lv)}</span><span class="plan-note-src">${rrPlanT('Tracks and platforms from GIS · building layout planned')}</span>`;
}
// cards on the map (DB Info style): a platform's next trains, a facility's hours
function rrPlanCloseCard(){rrPlanCard?.el.remove();rrPlanCard=null}
function rrPlanPlaceCard(){
 const {el,anchor}=rrPlanCard,s=rrProjectScreenPoint(...anchor),r=el.getBoundingClientRect();
 el.style.left=Math.max(8,Math.min(W-r.width-8,s.x-r.width/2))+'px';el.style.top=Math.max(8,Math.min(H-r.height-8,s.y+18))+'px';
}
function rrPlanShowCard(html,anchor){
 rrPlanCloseCard();const el=document.createElement('div');el.className='plan-card';el.innerHTML=html+`<button type="button" class="plan-card-close" aria-label="${rrPlanT('Close')}">×</button>`;
 container.append(el);rrPlanCard={el,anchor};rrPlanPlaceCard();
 el.querySelector('.plan-card-close').addEventListener('click',rrPlanCloseCard);
 return el;
}
function rrPlanFaceAnchor(name,face){const p=rrPlans.get(name),pl=p?.platforms.find(x=>x.faces.includes(face));return pl&&{pl,xy:pl.label}}
function rrPlanFaceCard(name,face){
 const hit=rrPlanFaceAnchor(name,face);if(!hit)return;
 rrPlanFocus={station:name,face};rrPlanLevel.set(name,hit.pl.level);
 const next=upcoming(name).filter(t=>String(rrPlatformAt(t,name))===face&&statusTone(t.status)!=='cancelled').slice(0,3);
 const rows=next.map(t=>`<button type="button" class="plan-dep" data-train="${t.id}"><span class="route-dep-time">${stopTimeMarkup(t,t.hereIndex,null)}</span>${rrBadge(t)}<span class="plan-dep-dest">${rrStnText(t.dest)}</span></button>`).join('');
 const el=rrPlanShowCard(`<div class="plan-card-head"><span class="plan-face-chip">${face}</span><strong>${rrPlanT('Platform')} ${face}</strong><span class="plan-card-sub"><span>${rrPlanLevelName(hit.pl.level)}</span> · ${Math.round(hit.pl.length_m)} m</span></div>${rows||`<p class="plan-card-sub">${rrPlanT('No more departures today.')}</p>`}`,hit.xy);
 el.querySelectorAll('.plan-dep').forEach(b=>b.addEventListener('click',()=>{const t=upcoming(name).find(x=>x.id===b.dataset.train);if(t){setCurrentStation(name);chooseTrain(t)}}));
 rrDrawPlans();
}
function rrPlanPoiCard(name,poi){
 const hours=STATION_HOURS[rrStationTier(name)]?.[poi.fac]||(poi.fac==='City check-in'?STATION_HOURS[rrStationTier(name)]?.['RR Services']:null);
 const st=hours?rrOpenStatus(hours):null;
 rrPlanFocus={station:name,fac:poi.fac};
 rrPlanShowCard(`<div class="plan-card-head"><span class="plan-poi-chip">${rrFacilityIcon(poi.fac)}</span><strong>${rrPlanT(pictoLabel(poi.fac))}</strong><span class="plan-card-sub"><span>${rrPlanLevelName(poi.level)}</span>${st?` · <span class="fac-status${st.open?' open':''}">${st.text}</span>`:''}</span></div>`,[poi.x,poi.y]);
 rrDrawPlans();
}
// fly the main map to a plan (optionally a platform or facility) at a readable scale
function rrOpenStationPlan(name,{face=null,fac=null,sections=null}={}){
 const p=rrPlans.get(name);if(!p)return false;
 let at=p.anchor,level=p.home_level??0,ppk=2600;
 if(face){const hit=rrPlanFaceAnchor(name,face);if(hit){at=hit.xy;level=hit.pl.level;ppk=2800}}
 if(fac){const poi=p.pois.find(x=>x.fac===fac);if(poi){at=[poi.x,poi.y];level=poi.level;ppk=3200}}
 rrPlanMode=true;rrPlanLevel.set(name,level);rrPlanFocus=face?{station:name,face,sections}:fac?{station:name,fac}:null;
 const place=()=>{
  zoom=Math.max(1,Math.min(ppk,RR_PLAN_PX_PER_KM)/(RR_UNITS_PER_KM*fit));const sc=fit*zoom;
  panX=W/2-at[0]*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-at[1]*sc-((H-graphHeight*sc)/2-minY*sc);
  rrPlanCloseCard();updateWorld();
  if(face)rrPlanFaceCard(name,face);else if(fac){const poi=p.pois.find(x=>x.fac===fac);if(poi)rrPlanPoiCard(name,poi)}
 };
 // phones: close the details sheet and show the map, as the site's "show on map" does
 if(matchMedia('(max-width:750px)').matches){app.classList.remove('detail-open');rrSetPhoneView(true,false);requestAnimationFrame(()=>{resize();place()})}
 else place();
 return true;
}
container.addEventListener('pointerdown',e=>{if(rrPlanCard&&!rrPlanCard.el.contains(e.target)&&!e.target.closest?.('.plan-face,.plan-poi'))rrPlanCloseCard()});
// Station information: "Station map" joins the station actions; facility details get "Show on map"
{const base=fillStationInfo;fillStationInfo=function(name=currentStation,...rest){
 base(name,...rest);if(!rrPlans.has(name))return;
 const acts=detail.querySelector('.station-actions');
 if(acts&&!acts.querySelector('[data-action="map"]')){
  acts.insertAdjacentHTML('beforeend',`<button type="button" class="station-action" data-action="map"><span data-rr-fr="Plan de la gare">Station map</span><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>`);
  acts.querySelector('[data-action="map"]').addEventListener('click',e=>{e.stopImmediatePropagation();rrOpenStationPlan(name)},true);
 }
 // facility tiles without opening hours locate themselves on the map (toilets, lifts, ticket machines)
 const facs=new Map(rrPlans.get(name).pois.map(p=>[pictoLabel(p.fac),p.fac]));
 detail.querySelectorAll('div.facility[title]').forEach(tile=>{const f=facs.get(tile.title);if(!f)return;
  tile.classList.add('fac-locatable');tile.setAttribute('role','button');tile.tabIndex=0;
  const go=()=>rrOpenStationPlan(name,{fac:f});tile.addEventListener('click',go);tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})});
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
