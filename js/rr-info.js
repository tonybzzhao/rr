'use strict';
const {STATIONS, GRAPH, LABELS, LABEL_HINTS, RR_RETIRED_STATIONS={}}=window.rrNetworkData;
delete window.rrNetworkData;
// stations renamed in R46 (owner 2026-12-22): old links, saved places and searches still find them
const rrReviewNames={station:v=>rrReviewNames.names.get(v)??v,city:v=>v,names:new Map([["Chenlong","Zunhua"],["Hengjinjuang","Jianping"],["Lulinchiao","Haining"],["Bipingdian","Jannan"],["Chingma","Pingshiang"],["Chaiping","Liangshiang"],["Shingjing","Liuyan"],["Jinfeng","Linjiang"],["Fengshan","Ningren"],["Hanhe","Renhe"],["Jiangbei","Huihe"],["Guisong","Shiangyi"],["Pinghe’an","Pingkang"],["Shingshin","Changhua"],["Jinming","Yuanfeng"],["Yingu","Pingyi"],["Fengmeiping","Pingding"],["Wuhua","Tongchang"],["Yangyun","Guangshing"],["Hongma","Honghua"],["Shingfeng","Anjü"],["Tianhetai","Shinhai"],["Chaishin","Gaoyang"],["Jinglin","Wanjang"],["Tianyangshan","Bicheng"],["Yangsongjuang","Jiading"]]),cities:new Map()};
// one device pixel in CSS px, for rings on whole device pixels (--dp, css/shapes.css; owner 2026-12-18): set now, and again when
// the density changes (page zoom, a window moved to another screen)
(function rrDevicePixel(){const set=()=>{document.documentElement.style.setProperty('--dp',1/devicePixelRatio+'px');
 matchMedia(`(resolution:${devicePixelRatio}dppx)`).addEventListener('change',set,{once:true})};set()})();


/* Regio and Local trains arrive as timetable patterns (stops, minutes from the start, start times); expand them into
   one train per departure. Labels: "RS 37" / "RX 37" for Regio, the line letter ("A1") for Local. */
// Ring trains (user 2026-11-20): which way round, from the drawn route (screen y points down: a positive turn is clockwise).
// Lettered cities use O in both directions. Havenbolme uses S11 clockwise and S12 anticlockwise.
function rrRingWay(mp){const pts=GRAPH.paths?.[mp]?rrMapPath(mp).map(i=>GRAPH.pts[i]):[];if(pts.length<3)return null;
 const c=[pts.reduce((a,p)=>a+p[0],0)/pts.length,pts.reduce((a,p)=>a+p[1],0)/pts.length];let s_=0;
 for(let i=1;i<pts.length;i++)s_+=(pts[i-1][0]-c[0])*(pts[i][1]-c[1])-(pts[i-1][1]-c[1])*(pts[i][0]-c[0]);return s_>0?'cw':'ccw'}
const rrPublishedTrainCount = TRAINS.length;
const rrScheduledTrainIds = new Set(TRAINS.map(train => train.id));
// every number the timetable assigns is reserved before any is generated, so a generated number never takes one that a later
// pattern owns (R40: one entry per pattern changed the order, and P0092's 15:12 took P0092-B's "RS 5·CA-115")
if (typeof RR_PATTERNS !== 'undefined') for (const p of RR_PATTERNS) for (const id of Object.values(p.trainIds || {})) rrScheduledTrainIds.add(id);
const rrPublicRegioLines = new Map();
const rrWorkingRegioLines = new Map();
const rrRegioLineKey = (network, line) => `${network}|${line}`;
const rrPublicRegioLine = (network, line) => rrPublicRegioLines.get(rrRegioLineKey(network,line)) ?? line;
const rrWorkingRegioLine = (network, line) => rrWorkingRegioLines.get(rrRegioLineKey(network,line));
function rrScheduledTrainId(pattern, label, minute) {
 const assigned = pattern.trainIds?.[minute];
 if (assigned) {
  rrScheduledTrainIds.add(assigned);
  return assigned;
 }
 const time = String(Math.floor(minute / 60) % 24).padStart(2, '0');
 const minutes = String(minute % 60).padStart(2, '0');
 const prefix = pattern.type === 'Local' ? (pattern.workingLocalLine || pattern.line)
  : pattern.workingLine ? `${pattern.pat} ${pattern.workingLine}` : label;
 const includeMinute = pattern.type === 'Local' || pattern.pat === 'AX';
 const base = `${prefix}·${pattern.code}-${pattern.dir}${time}`;
 let id = includeMinute ? base + minutes : base;
 if (rrScheduledTrainIds.has(id)) id = base + minutes;
 if (rrScheduledTrainIds.has(id)) id += '-' + pattern.pat.toLowerCase();
 const run = id;
 for (let duplicate = 2; rrScheduledTrainIds.has(id); duplicate++) id = run + '-' + duplicate;
 rrScheduledTrainIds.add(id);
 return id;
}

// Through workings (R40, Timetable's Through_workings): a train set that arrives and leaves again as another service, the
// passengers staying on board. RR_THROUGH names both sides by pattern, direction and start minute, or by a fixed train's id;
// rrThrough(train) gives {next, prev} - each {train, station, dwell} - or nothing
let rrThroughMaps=null;
function rrThrough(t){
 if(!rrThroughMaps){rrThroughMaps={next:new Map(),prev:new Map()};
  if(typeof RR_THROUGH!=='undefined'){const byId=new Map(),byRun=new Map();
   for(const x of TRAINS){byId.set(x.id,x);if(x.startMin!=null)byRun.set(x.patternId+'|'+x.dir+'|'+x.startMin,x)}
   const find=e=>e.train?byId.get(e.train):byRun.get(e.patternId+'|'+e.dir+'|'+e.start);
   for(const r of RR_THROUGH){const a=find(r.in),b=find(r.out);if(!a||!b)continue;
    rrThroughMaps.next.set(a.id,{train:b,station:r.station,dwell:r.dwell});rrThroughMaps.prev.set(b.id,{train:a,station:r.station,dwell:r.dwell})}}}
 const next=rrThroughMaps.next.get(t.id),prev=rrThroughMaps.prev.get(t.id);return next||prev?{next,prev}:null}
if(typeof RR_PATTERNS!=='undefined')for(const p of RR_PATTERNS){
 const isNumberedRegio=p.pat==='RS'||p.pat==='RX';
 if(isNumberedRegio){
  const working=p.workingLine??p.line;
  rrPublicRegioLines.set(rrRegioLineKey(p.net,working),p.line);
  rrWorkingRegioLines.set(rrRegioLineKey(p.net,p.line),working);
 }
 const isRing=p.ring===1||p.type==='Local'&&(/^Ring\d+$/.test(p.line)||p.net===rrReviewNames.city('Havenbolme')&&/^S1[12]$/.test(p.line));   // ring = 1: the builder's closed loop, any label or tier (2026-11-29)
 const ring=isRing?rrRingWay(p.mp):null;
 if(ring&&p.net===rrReviewNames.city('Havenbolme'))p.line=ring==='cw'?'S11':'S12';
 const label=ring&&p.type==='Local'&&p.net!==rrReviewNames.city('Havenbolme')?'O':p.type==='Local'?p.line.replace(/\d+/g,''):p.pat==='AX'?'AX':p.pat+' '+p.line,defaultPlatform=String(p.dir);
 const platforms0=Object.assign(Object.fromEntries(p.stops.map(n=>[n,defaultPlatform])),p.platforms);
 // R40 (2026-12-18): faces are allocated per working - an entry's platforms are its usual faces, platAt[start] the stops where
 // that start differs (one entry per pattern and direction, not one per platform signature)
 for(const s0 of p.starts){const at=p.platAt?.[s0],platforms=at?{...platforms0,...at}:platforms0,plat=platforms[p.stops[0]]||defaultPlatform;const hh=Math.floor(s0/60)%24,tm=m=>{const d=Math.floor(m/1440),x=m%1440;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0')+(d?' +'+d:'')},route=p.stops.map((n,i)=>[n,tm(s0+p.off[i])]);
  const id=rrScheduledTrainId(p,label,s0);
  const arrivals=p.arrOff&&Object.fromEntries(p.stops.flatMap((name,i)=>p.arrOff[i]!==p.off[i]?[[name,tm(s0+p.arrOff[i])]]:[]));
  TRAINS.push({id,patternId:p.patternId,startMin:s0,formerIds:p.formerIds?.[s0],workingKey:isNumberedRegio?'r-'+id:undefined,arrivals,label,dir:p.dir,hh,mp:p.mp,type:p.type,pattern:p.type==='Regio'?p.pat:undefined,fast:p.pat==='F'||undefined,form:p.form,line:p.line,network:p.net,origin:route[0][0],dest:route[route.length-1][0],route,plat,status:'On time',stock:p.stock,fac:p.fac,platforms,reviewedPlatforms:p.platAt?.[s0]?{...p.platforms,...p.platAt[s0]}:p.platforms,callPoints:p.callPoints,ring})}}
/* Daily operations. The timetable is identical every day; what changes is
   the day's running: delays, cancellations and platform alterations. They are
   drawn from a seed made of Radeland's date, so every visitor sees the
   same disruption on the same day and a new pattern tomorrow. Delays only show
   for trains that are running or due to leave soon, as they would on a real
   information screen. */
/* Radeland time, one zone nationwide: Radelish Standard Time (RST, UTC−1); Radelish Daylight Time (RDT, UTC±0) from the
   last Sunday of March to the last Sunday of October, changing at 01:00 UTC.
   Timetables and opening hours are written in Radeland local time, and "now" is the real clock converted to Radeland
   time. Every time and date shown, and every time or date typed in, is Radeland time whatever the visitor's own zone
   (user 2026-11-22: "show radeland time do not specify it on website"): no zone note. */
function rrLastSunday(y,m){const d=new Date(Date.UTC(y,m+1,0,1));d.setUTCDate(d.getUTCDate()-d.getUTCDay());return d.getTime()}
function rrRadelandOffset(ms=Date.now()){const y=new Date(ms).getUTCFullYear();return ms>=rrLastSunday(y,2)&&ms<rrLastSunday(y,9)?0:-60}
// Read the shifted instant exclusively through UTC fields. A device's
// daylight-saving gaps and repeated hours never enter the rail calendar.
function rrNow(){const ms=Date.now();return new Date(ms+rrRadelandOffset(ms)*60000)}
// How many Radeland calendar days ahead something is that happens rel minutes from now.
function rrLocalDayOff(rel){return Math.floor((rrNowMinutes()+rel)/1440)}
function rrDateKey(d){return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`}
let RR_DAY_KEY=rrDateKey(rrNow());
function rrNowMinutes(){const d=rrNow();return d.getUTCHours()*60+d.getUTCMinutes()}
// Dates: long form "Wednesday, 18/11/2026", short form "Wed, 18/11" (French: "mercredi 18/11/2026", "mer. 18/11").
const RR_DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function rrDay(offset=0,base=rrNow()){/* dates shown follow Radeland's calendar */const d=new Date(base);d.setUTCHours(12,0,0,0);d.setUTCDate(d.getUTCDate()+offset);return d}
function rrIsoDate(d){return rrDateKey(d)}
function rrFmtDate(d,long=true){const dd=String(d.getUTCDate()).padStart(2,'0'),mm=String(d.getUTCMonth()+1).padStart(2,'0'),wd=RR_DAYS[d.getUTCDay()];
 return long?`${wd}, ${dd}/${mm}/${d.getUTCFullYear()}`:`${wd.slice(0,3)}, ${dd}/${mm}`}
function rrDayLabel(offset){const d=rrFmtDate(rrDay(offset));return offset===1?'Tomorrow · '+d:d}
let RR_NOW=rrNowMinutes();
function rrHash(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rrRandom(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const RR_STATION_PLATFORMS=new Map();
for(const t of TRAINS){
 t.basePlatforms=t.platforms||{};t.basePlat=t.plat;
 for(const [station,p] of Object.entries(t.platforms||{})){
  if(t.reviewedPlatforms?.[station]||!/^\d+$/.test(p))continue;
  RR_STATION_PLATFORMS.set(station,Math.max(RR_STATION_PLATFORMS.get(station)||0,+p));
 }
}
function rrDailySelection(key){
 const day=rrRandom(rrHash('day|'+key));
 // Only 5% to 10% of trains have a problem on any day: some days run
 // smoothly, some are rougher. Each affected train has one problem.
 const share=.05+day()*.05,target=Math.round(TRAINS.length*share);
 const order=TRAINS.map(t=>{const r=rrRandom(rrHash(key+'|'+t.id));return{t,r,k:r()}}).sort((a,b)=>a.k-b.k);
 return {order,target};
}
function rrApplyDailyOperations(){
 const {order,target}=rrDailySelection(RR_DAY_KEY);
 order.forEach(({t,r},i)=>rrAssignOperation(t,r,i,target));
 rrRefreshLiveStatus();
}
function rrAssignOperation(t,r,i,target){
  t.dailyDelay=0;t.dailyCancelled=false;t.dailyProblem=null;
  t.platforms=t.basePlatforms;t.plat=t.basePlat;t.platformChanged={};
  if(i>=target)return;
  const x=r();
  const stations=Object.keys(t.platforms).filter(s=>!t.reviewedPlatforms?.[s]&&/^\d+$/.test(t.platforms[s])&&(RR_STATION_PLATFORMS.get(s)||0)>=3);
  if(x<.12){t.dailyCancelled=true;t.dailyProblem='cancel'}
  else if(x<.72||(x<.87&&!stations.length)){t.dailyDelay=Math.max(2,Math.round(2+Math.pow(r(),1.6)*38));t.dailyProblem='delay'}
  else if(x<.87){
   const s=stations[Math.floor(r()*stations.length)],max=RR_STATION_PLATFORMS.get(s),old=+t.platforms[s];
   let np=1+Math.floor(r()*(max-1));if(np>=old)np++;
   t.platforms={...t.basePlatforms,[s]:String(np)};t.platformChanged[s]=String(old);
   if(t.route[0][0]===s&&t.plat===String(old))t.plat=String(np);
   t.dailyProblem='platform';
  }
  else t.dailyProblem='notice';
}
// A delay becomes visible from 90 minutes before a train leaves its origin
// until 30 minutes after it reaches its destination.
function rrRefreshLiveStatus(){
 for(const t of TRAINS){
  if(t.dailyCancelled){t.status='Cancelled';continue}
  if(!t.dailyDelay){t.status='On time';continue}
  t.status=rrDelayStatus(t,t.dailyDelay,RR_NOW);
 }
}
// now: minutes since midnight of the day the train starts (today's trains RR_NOW, yesterday's RR_NOW+1440)
function rrDelayStatus(t,delay,now){
 const start=timeOrdinal(t.route[0][1]),end=timeOrdinal(t.route[t.route.length-1][1])+delay;
 return delay&&now>=start-90&&now<=end+30?`Expected +${delay} min`:'On time';
}
function rrPlatformChangedFrom(t,station){return t.platformChanged?.[station]||''}
function rrBoardPlatform(t,station){if(t.bus)return '';
 const p=t.platforms?.[station]||t.plat||'–',old=rrPlatformChangedFrom(t,station);
 // A platform change looks exactly like a delayed time: old value struck through, new value in the retime box.
 return old?`<span class="time-delayed rr-plat-delayed" title="Platform changed from ${old}" aria-label="Platform ${p}, changed from ${old}"><span class="scheduled-time" aria-hidden="true">${old}</span> <span class="retime-box" aria-hidden="true"><span class="retime-text">${p}</span></span></span>`:p;
}
rrApplyDailyOperations();

// Tokens are read once per root state (theme, colour scheme, narrow layout, inline style) and cached: drawMap asks for them
// per station, and each uncached read was a getComputedStyle that forced a style recalc mid-draw (2026-11-22 load profile).
const RR_UI_CSS_COLOR=(()=>{const root=document.documentElement,dark=matchMedia('(prefers-color-scheme: dark)'),narrow=matchMedia('(max-width:750px)');let key='',cache=new Map();
 return token=>{const k=root.dataset.theme+'|'+dark.matches+'|'+narrow.matches+'|'+root.style.cssText;if(k!==key){key=k;cache=new Map();const cs=getComputedStyle(root);for(let i=0;i<cs.length;i++)if(cs[i].startsWith('--'))cache.set(cs[i],cs.getPropertyValue(cs[i]).trim())}   // every token in one style read
  let v=cache.get(token);if(v===undefined){v=getComputedStyle(root).getPropertyValue(token).trim();cache.set(token,v)}return v}})();
const C={Local:RR_UI_CSS_COLOR('--rr-base-local'),Regio:RR_UI_CSS_COLOR('--rr-base-regio'),Max:RR_UI_CSS_COLOR('--rr-base-main'),VIA:RR_UI_CSS_COLOR('--rr-base-via'),InterCity:RR_UI_CSS_COLOR('--rr-base-main'),Nightline:RR_UI_CSS_COLOR('--rr-base-night')};
const RR_SERVICE_TOKENS = {
 Max: '--rr-service-main', InterCity: '--rr-service-main', VIA: '--rr-service-via',
 Nightline: '--rr-service-night', Regio: '--rr-service-regio', Local: '--rr-service-local'
};
const RR_SERVICE_TOKEN_FOR_COLOR = new Map(Object.entries(RR_SERVICE_TOKENS).map(([type, token]) => [C[type], token]));
function rrCssServiceAccent(type) {
 const token = RR_SERVICE_TOKENS[type];
 return token ? `var(${token})` : RR_UI_CSS_COLOR('--ink-strong');
}
function rrCssTravelAccent(type){
 return `var(${({Max:'--travel-main',InterCity:'--travel-main',
  VIA:'--travel-via',Nightline:'--travel-night',Regio:'--travel-regio',Local:'--travel-local'})[type]||'--travel-main'})`;
}
function rrVisibleServiceAccent(color) {
 if (RR_OPEN_ACCESS.has(color)) return RR_UI_CSS_COLOR('--rr-oao-route-' + color.toLowerCase());
 const token = RR_SERVICE_TOKEN_FOR_COLOR.get(color);
 if (token) return RR_UI_CSS_COLOR(token);
 if (color === RR_TRAVELLED_C[C.Regio]) return RR_UI_CSS_COLOR('--travel-regio');
 if (color === RR_TRAVELLED_C[C.Max]) return RR_UI_CSS_COLOR('--travel-main');
 if (color === RR_TRAVELLED_C[C.VIA]) return RR_UI_CSS_COLOR('--travel-via');
 if (color === RR_TRAVELLED_C[C.Nightline]) return RR_UI_CSS_COLOR('--travel-night');
 return rrLocalAccentTokens.has(color) ? RR_UI_CSS_COLOR(rrLocalAccentTokens.get(color)) : color;
}
const RR_TRAVELLED_C=Object.freeze({
 [C.Max]:RR_UI_CSS_COLOR('--rr-base-travel-main'),[C.VIA]:RR_UI_CSS_COLOR('--rr-base-travel-via'),
 [C.Nightline]:RR_UI_CSS_COLOR('--rr-base-travel-night'),[C.Regio]:RR_UI_CSS_COLOR('--rr-base-travel-regio')
});
function serviceName(type,network=''){return ({Max:'RR Max',VIA:'RR Via',InterCity:'RR InterCity',Nightline:'RR Nightline',Regio:'RR Regio',Local:'RR Local'})[type]||('RR '+type)}
function rrDetailsHeading(title,mark='rr-ui-more'){   // three dots on every details panel; Station information keeps its info icon (user 2026-11-21)
 $('detailsTitle').textContent=title;
 $('detailsHeadingIcon').querySelector('use').setAttribute('href','#'+mark);
}
function rrServiceLabel(type,network='',train=null){
 const accent = train && type !== 'Local' ? rrTrainCss(train) : rrCssServiceAccent(type);
 return `<span class="rr-service-identity" style="--rr-service-identity-color:${accent};--rr-service-aa-color:${accent}"><svg class="rr-service-logo" viewBox="0 0 108 50" aria-hidden="true" focusable="false"><use href="#rr-service-mark"></use></svg><span>${serviceName(type,network)}${network?` <span class="rr-network"${RR_CITY_FR.get(network)&&RR_CITY_FR.get(network)!==network?` data-rr-fr="${RR_CITY_FR.get(network)}"`:''}>${network}</span>`:''}</span></span>`;
}
const RR_OPEN_ACCESS = new Map([
 ['VLR','Volare Express'],
 ['ALG','Allegro'],
 ['CET','Cathian Express Train'],
 ['GCE','Grand Central Express'],
 ['TLS','Thalys']
]);
function rrOpenAccessCode(t) {
 const prefix = t.operatorCode ?? /^(\w{3})[ -]?\d+$/.exec(t.label || t.id)?.[1];
 return RR_OPEN_ACCESS.has(prefix) ? prefix : null;
}
function rrTrainLabel(t) {
 const label = t.label || t.id;
 const code = rrOpenAccessCode(t);
 if (!code) return label;
 const number = /^\d+$/.test(t.trainNumber) ? t.trainNumber : /^(?:[A-Z]+[ -]?)?(\d+)$/.exec(label)?.[1];
 return number ? `${code} ${number}` : label;
}
function rrTrainBadgeAttrs(t, base) {
 const code = rrOpenAccessCode(t);
 const tone = code ? ' rr-oao-badge' : rrOutline(t) ? ' rr-ic-outline' : '';
 const compact = rrTrainLabel(t).length === 1 ? ' service-square' : '';
 return `class="${base}${tone}${compact}"${code ? ` data-rr-operator="${code}"` : ''}`;
}
function rrOpenAccessIdentity(t) {
 const code = rrOpenAccessCode(t);
 if (!code) return null;
 const name = RR_OPEN_ACCESS.get(code);
 return `<span class="rr-service-identity rr-oao-identity" data-rr-operator="${code}"><span class="rr-oao-logo" aria-hidden="true"></span><span data-rr-fr="${name}">${name}</span></span>`;
}
// outline badges: InterCity, Regio RS, and the few Local lines the colour plan outlines where colour alone cannot tell two meeting lines apart (owner 2026-12-19 "reuse IC RS way")
function rrOutline(t){return t.type==='InterCity'||t.pattern==='RS'||t.type==='Local'&&!!RR_LOCAL_OUTLINES[t.network]?.includes(rrLocalKey(t))}
// Local lines use a shared palette by letter, with network-specific colours where defined.
const RR_LOCAL_COLORS={O:'#5A6B7B',A:'#D3141E',B:'#C25500',C:'#00803A',D:'#005EA8',E:'#7E3F98',F:'#8A4B22',G:'#C2006B',H:'#00808C',I:'#5E7F00',J:'#0079B8',K:'#9A6A00',L:'#4B3F9E',M:'#D6336C',N:'#7A1E3A',P:'#3D5A80',Q:'#8E5BD0',R:'#B5651D',S:'#2E7D32',T:'#A61F5C',U:'#00695C',V:'#6D4C41',W:'#1565C0',X:'#AD1457',Y:'#558B2F',Z:'#4E342E'},RR_PEITING_COLORS={A:'#093D86',B:'#FFD902',C:'#56A823',D:'#FF3400',E:'#DA81EA',F:'#F39400',G:'#AE3535'};   // Peiting: the old RR Local Peiting map's colours
// Letters I-Z for the bigger run-8 networks (user 2026-11-25 "color coding stopped for local": they all fell back to the Local
// red); a ring labelled "Ring" takes the ring grey O.
const rrLocalKey=t=>{const l=String(t.label||t.line);return l==='Ring'?'O':l[0]};
// local colour plan (generated by palette.mjs, national solid colours)
const RR_LOCAL_NETWORK_COLORS={"Peiting":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B","H":"#6D4C41","I":"#404060","J":"#0000E0","K":"#007A5A","L":"#8822FF","O":"#204020","M":"#606000","N":"#5A6B7B","P":"#9A6A00","Q":"#5E7F00"},"Mapleriver":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B","H":"#4E342E","I":"#9A6A00","J":"#606080","K":"#736B29","L":"#007A5A","M":"#7A1E3A","N":"#204020","O":"#5A6B7B","P":"#8822FF"},"Amptonside":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B","H":"#4E342E","I":"#9A6A00"},"Hiltsbury":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B","H":"#4E342E","I":"#9A6A00"},"Somerfield":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B","H":"#4E342E"},"Yenchia":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B","H":"#4E342E"},"Bayarfort":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B"},"Prinsburg":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B"},"Vindelle":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C","G":"#C2006B"},"Havenbolme":{"A":"#D3141E","B":"#005EA8","C":"#007C0E","D":"#C25500","E":"#7E3F98","F":"#00808C"},"Chungsia":{"A":"#D3141E","B":"#005EA8","C":"#007C0E"},"Sianning":{"A":"#D3141E","B":"#005EA8","C":"#007C0E"},"Victoria":{"A":"#D3141E","B":"#005EA8","C":"#007C0E"},"Cranford":{"A":"#D3141E","B":"#005EA8"},"Fairden":{"A":"#D3141E","B":"#005EA8"},"Hengchu":{"A":"#D3141E","B":"#005EA8"},"Chatham":{"A":"#D3141E"},"Sancerre":{"A":"#D3141E"},"Touraine":{"A":"#D3141E"},"Yungang":{"A":"#D3141E"},"Marden":{"A":"#D3141E"}},RR_LOCAL_EXTRA_COLORS=["#442277","#C7009F","#8822FF","#882200","#007A5A","#D50047","#0060F0","#007C0E","#736B29","#404060","#0000E0","#204020","#606000","#606080"],RR_LOCAL_OUTLINES={},RR_LOCAL_COLOUR_FLOOR=15;
// end local colour plan
function rrLineColor(t) {
 if (t?.type !== 'Local') return null;
 const line = rrLocalKey(t);
 return RR_LOCAL_NETWORK_COLORS[t.network]?.[line] || RR_LOCAL_COLORS[line] || C.Local;
}
const rrLocalAccentTokens = new Map(
 [...Object.values(RR_LOCAL_COLORS), ...Object.values(RR_PEITING_COLORS), ...RR_LOCAL_EXTRA_COLORS]
 .filter(color => color !== C.Local).map(color => [color, '--rr-local-line-' + color.slice(1).toLowerCase()])
);
const rrHexY = color => [1, 3, 5].map(i => {
 const c = parseInt(color.substr(i, 2), 16) / 255;
 return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
}).reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
function rrPaintContrast(foreground, background) {
 const a = rrHexY(foreground), b = rrHexY(background);
 return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}
function rrTrainCss(t) {
 const operator = rrOpenAccessCode(t);
 const local = rrLocalAccentTokens.get(rrLineColor(t));
 if (operator) return `var(--rr-oao-route-${operator.toLowerCase()})`;
 return local ? `var(${local})` : rrCssServiceAccent(t.type);
}
function rrMapColor(t) {
 return rrOpenAccessCode(t) || rrLineColor(t) || C[t.type] || C.Max;
}
function rrInk(t) {
 if (rrOutline(t) && !rrOpenAccessCode(t)) return '';
 const accent = rrVisibleServiceAccent(rrMapColor(t));
 return rrPaintContrast(accent, '#FFFFFF') < 4.5 ? ';--rr-badge-ink:light-dark(#000,#FFF)' : '';
}
// The one train badge: service colour, outline for InterCity and Regio RS, label (Regio shows the line, e.g. RX 37).
// Where a train is going, as the board shows it: a ring train by its direction (it never really ends), others by their end.
/* Crowding on Local trains (user 2026-11-20, the figure icon): one to three figures - not busy, busy, very busy - for the
   train as it leaves (or reaches) this station. From the time of day (morning and evening peaks), how close the train is to
   the city centre (it fills up towards the network's main station and empties beyond it), the peak direction (in towards
   the centre in the morning, out in the evening) and a little day-to-day variation. A train with the "very busy" notice is
   very busy. */
function rrCrowd(t,i=t.hereIndex??0){if(t.bus)return null;
 if(t.type!=='Local'||!t.route[i]||statusTone(t.status)==='cancelled')return 0;   // a cancelled train has no crowding (user 2026-11-20)
 if(t.dailyAlert&&/very busy/.test(t.dailyAlert.en))return 3;
 const h=(timeOrdinal(t.route[i][1])%1440)/60,n=t.route.length-1;
 const peak=(h>=7&&h<9.5)||(h>=16.5&&h<19)?1:(h>=6&&h<10)||(h>=15.5&&h<20)?.5:(h>=22||h<6)?-.6:0;
 let hub=t.route.findIndex(r=>LABELS.includes(r[0]));if(hub<0)hub=Math.round(n/2);
 const core=i<=hub?i/Math.max(1,hub):1-(i-hub)/Math.max(1,n-hub),inbound=i<hub;
 const withPeak=(h<12&&inbound)||(h>=12&&!inbound)?1:.55;
 const r=rrRandom(rrHash('crowd|'+RR_DAY_KEY+'|'+t.id+'|'+i))();
 const score=.2+peak*.45*withPeak+core*.35+(r-.5)*.25;
 return score>.78?3:score>.48?2:1;
}
const RR_CROWD_TEXT=['','Not busy','Busy','Very busy'];
function rrCrowdMarkup(t,i,withText=false){const c=rrCrowd(t,i);if(!c)return '';
 const fig=on=>`<svg class="rr-crowd-fig${on?' on':''}" viewBox="10 4 12 24" aria-hidden="true" focusable="false"><use href="#rr-ui-figure" x="0" y="0" width="32" height="32"></use></svg>`;   // the glyph's own box (it fills only the middle of its 32 x 32 square): figures stand close together
 return `<span class="rr-crowd rr-crowd-${c}" role="img" aria-label="${RR_CROWD_TEXT[c]}" title="${RR_CROWD_TEXT[c]}">${fig(1)}${fig(c>=2)}${fig(c>=3)}${withText?`<span class="rr-crowd-text">${RR_CROWD_TEXT[c]}</span>`:''}</span>`}
// A ring train is named by where it goes next, as on real boards (user 2026-11-22, option D): "via <next major station>", with an
// Inner / Outer circle badge (clockwise = outer, as London's Circle line outer rail); French badge "Intérieure / Extérieure".
const rrRingName=w=>w==='cw'?'Outer circle':'Inner circle';
function rrRingTag(t){if(!t.ring)return '';const nm=rrRingName(t.ring);
 return `<span class="rr-fast-tag rr-ring-tag" title="${nm}: ${t.ring==='cw'?'clockwise':'anticlockwise'}">${rrRingIcon(t)}<span data-rr-fr="${t.ring==='cw'?'Extérieure':'Intérieure'}">${nm}</span></span>`}
// a ring train's calling-at list ends with the line running on into a ring icon: it carries on round the circle (user 2026-11-22)
function rrRingContinues(t){if(!t.ring)return '';const w=t.ring==='cw'?'outer':'inner';
 return `<div class="stop stop-continues" aria-label="Continues round the ${w} circle"><div class="stop-marker">${rrRingIcon(t)}</div><div class="stop-time"></div><span class="stop-name stop-cont-text">Continues round the ${w} circle</span></div>`}
// a through working (owner 2026-12-18, A as DB Navigator / SBB; layout 2026-12-18 screenshot): the last stop stays a normal stop with
// a caption below in the check-in / ferry caption style, "Continues as" and the next train's badge, which opens that train's page
function rrThroughCall(t,i){if(t.bus||i!==t.route.length-1)return '';const n=rrThrough(t)?.next;if(!n||t.route[i][0]!==n.train.route[0][0])return '';
 return `<div class="stop-marker stop-marker-cont" aria-hidden="true"></div><span class="rr-through-call"><span>Continues as</span>${rrBadge(n.train,t.route[i][0])}</span>`}
// the same "via" as links to each station (train page), the separator kept with the name before it so no line starts or ends with "·"
function rrRingDestLinks(t,isArrival){const v=rrVia(t,isArrival);if(!v.length)return rrRingName(t.ring);
 return 'via '+v.map((n,i)=>`<span class="ring-via-stop">${rrStnLink(n)}${i<v.length-1?'&nbsp;·':''}</span>`).join(' ')}
function rrDestText(t,isArrival){if(t.ring){const v=rrVia(t,isArrival);return v.length?'via '+v.map(rrStnText).join('\u00a0· '):rrRingName(t.ring)}   /* one 'via' with the next major stations (user: "why two via?") */return isArrival?t.origin:t.dest}
// a ring train's direction icon (clockwise / anticlockwise, RR Info/UI) before its direction
function rrRingIcon(t){return t.ring?`<svg class="rr-action-icon rr-ring-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-${t.ring==='cw'?'clockwise':'anticlockwise'}"></use></svg>`:''}
// "via": the next main stations or interchanges (Mainline / Regio) the train calls at after this station (before it, for
// arrivals), the end itself left out - two for a ring train, one otherwise.
function rrVia(t,isArrival,n=t.ring?2:1){const i0=t.hereIndex??t.route.findIndex(r=>r[0]===currentStation);if(i0<0)return [];
 const seq=t.ring?(isArrival?[...t.route.slice(0,i0).reverse(),...t.route.slice(i0+1,-1).reverse()]:[...t.route.slice(i0+1),...t.route.slice(1,i0)]):isArrival?t.route.slice(0,i0).reverse():t.route.slice(i0+1),end=isArrival?t.origin:t.dest,out=[];   // a ring: round the loop (2026-11-29)
 for(const [nm] of seq){if(nm===end&&!t.ring)continue;const s_=S.get(nm);if(LABELS.includes(nm)||/[MR]/.test(s_?.sys||'')&&s_?.sys!==(t.type==='Regio'?'R':'')){out.push(nm);if(out.length>=n)break}}
 if(t.ring&&!out.length)for(const [nm] of seq){if(nm!==t.route[i0][0]&&!out.includes(nm)){out.push(nm);if(out.length>=n)break}}   // a ring with no main station on it: its next calls
 const air=rrViaAirport(t,seq,end);if(air&&!out.includes(air))out.push(air);return out}
// a Regio or Local train always names the airport it calls at on the way (user 2026-11-21), the end itself left out
function rrViaAirport(t,seq,end){if(t.type!=='Regio'&&t.type!=='Local')return null;for(const [nm] of seq)if(nm!==end&&rrIsAirport(nm))return nm;return null}
function rrFastTag(t){return t.fast?'<span class="rr-fast-tag" title="Fast: calls at the main stations only">Fast</span>':''}
function rrBadge(t,from=null){const style=`--service-color:${rrTrainCss(t)}${rrInk(t)}`;
 // with a boarding station (journey results) the badge is the train's link: that train's page as departing from there (user 2026-11-22)
 return from?`<button type="button" ${rrTrainBadgeAttrs(t,'service rr-train-link')} style="${style}" data-train="${t.id}" data-from="${encodeURIComponent(from)}" aria-label="Train ${rrTrainLabel(t)} from ${from}" title="Train ${rrTrainLabel(t)} from ${from}">${rrTrainLabel(t)}</button>`:`<span ${rrTrainBadgeAttrs(t,'service')} style="${style}">${rrTrainLabel(t)}</span>`}
// a train as its station's board opens it: departing from that station (else arriving there)
function rrOpenTrainAt(id,station,ret=null,arrival=false){
 const t=rrRoad.byId.get(id)||TRAINS.find(x=>x.id===id);if(!t)return null;
 const st=station&&S.has(station)&&t.route.some(r=>r[0]===station)?station:t.route[0][0];
 viewMode='departures';setCurrentStation(st);
 let row;
 if(t.bus){
  const hereIndex=t.route.findIndex(r=>r[0]===st),isArrival=hereIndex===t.route.length-1||(arrival&&hereIndex>0);
  if(isArrival){viewMode='arrivals';setCurrentStation(st)}
  row=rrBusCall(t,hereIndex,isArrival);
 }else if(!arrival)row=upcoming(st).find(x=>x.id===id);
 if(!row){viewMode='arrivals';setCurrentStation(st);row=arriving(st).find(x=>x.id===id)}
 if(row)chooseTrain(row,true,ret);
 return row||null}
function rrWireTrainLinks(root,journey){root.querySelectorAll('.rr-train-link').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();
 const open=selectedJourney?.key===journey.key&&detail.querySelector('.jt-timeline');   // the journey's details are open: keep their state
 const ret={journey,boardScroll:board.scrollTop,calls:open?[...detail.querySelectorAll('.jt-calls-toggle')].map(x=>x.getAttribute('aria-expanded')==='true'):null,scroll:open?detail.scrollTop:null};
 rrOpenTrainAt(b.dataset.train,decodeURIComponent(b.dataset.from),ret);rrSyncHash()}))}
function isHighSpeed(train){return train.type==='Max'||train.type==='VIA'}
const P=GRAPH.pts, E=GRAPH.edges;
const $=id=>document.getElementById(id);
const RR_DISCLOSURE_CHEVRON='<svg class="jt-chevron" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#rr-ui-chevron-right"></use></svg>';
const app=$('app'), map=$('map'), board=$('board'), stationSelect=$('stationSelect');
const layer=$('stationLayer'), labels=$('labelLayer'), routeWorld=$('routeWorld'), world=$('world');
const detail=$('detailsBody'), container=$('mapContainer'), tooltip=$('tooltip');
// Station names in the panel's first card open that station (a train stays one step back).
const rrWrapStationName=n=>n==='Niederfriedrichshude'?'Nieder\u00adfriedrichs\u00adhude':n;
const rrStnLink=n=>`<button type="button" class="station-link" data-station="${n}">${rrWrapStationName(n)}</button>`;
detail.addEventListener('click',e=>{const b=e.target.closest('.station-link');if(!b)return;const n=b.dataset.station,back=selectedTrain?{train:selectedTrain,station:currentStation,boardMode:viewMode,journeyReturn:rrTrainReturn}:undefined;setCurrentStation(n);fillStationInfo(n,back)});
const S=new Map(STATIONS.map(s=>[s.name,s]));
let rrFocusSystem=null;   // the network whose page is open (Local or Regio): only it stands out on the map (user 2026-11-21)
let rrLocalSystem=null;   // the Local network whose page was opened; stays on the map (phones show the map without the panel) until something else is chosen
let rrRouteEnds={line:null,names:[]};   // the termini of every branch of the line on its route page, named on the map
let currentStation=null, selectedTrain=null, selectedRouteLine=null, rrRouteMinor=new Set(), selectedPath=[], selectedNames=[], routeColor=C.Max, manualTrace=false;   // selectedRouteLine: route details shows a whole line
let zoom=1, panX=0, panY=0, fit=1, offX=0, offY=0, W=0, H=0, rrDrawnTheme=null;   // rrDrawnTheme: the data-theme the map was last drawn in
let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
// Fit the mapped country, including islands without railway stations.
function includeMapBounds(points){
 for(const [x,y] of points){
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);
  minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
}
includeMapBounds(P);
for(const coast of GRAPH.land||[])includeMapBounds(coast);
const graphWidth=maxX-minX,graphHeight=maxY-minY;
const svgNS='http://www.w3.org/2000/svg';
function se(name,attrs={}){const n=document.createElementNS(svgNS,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n}
function nearestPoint(x,y){let best=0,dmin=Infinity;for(let i=0;i<P.length;i++){const d=(P[i][0]-x)**2+(P[i][1]-y)**2;if(d<dmin){dmin=d;best=i}}return best}
STATIONS.forEach(s=>{s.point=Number.isInteger(s.pt)?s.pt:nearestPoint(s.attach[0],s.attach[1])});   // pt: the vertex on the station's own line
// Label directions only need track neighbours at station vertices.
const rrStationNeighbours=new Map(STATIONS.map(station=>[station.point,[]]));
for(const [a,b] of E){
 rrStationNeighbours.get(a)?.push(b);
 rrStationNeighbours.get(b)?.push(a);
}
// Major rivers and lakes (format: tools/HYDROLOGY_FORMAT.md; the web map draws only major water, details stay in GIS). A layer
// the export leaves out draws nothing. Lakes are water; rivers water-coloured lines under all track.
const rrRingsD=rs=>(rs||[]).map(r=>'M'+r.map(p=>p[0]+' '+p[1]).join('L')+'Z').join('');
// Rivers keep a true width (user 2026-11-25: "rivers still a thin line when zoom in all the way?"): each river is drawn at its
// width in km (GRAPH.river_w, one per river; RR_RIVER_KM where the export gives none), never thinner than 1.6 px, so it is a
// hairline at national scale and widens to its real size when zoomed in. Rivers of one width share a path.
const RR_RIVER_KM=0.2;
// The map retains the complete source arrays. Only paths in a padded viewport
// are sent to the SVG renderer, so a street view never scales a country of strokes.
const [rrProposedMetro,rrTubeRoutes]=[{"R24-05757":["Peiting","Peiting URS",[["Jiangbei","#b02051",[["Songchiao North","05:22","01:02"],["Chüanningjou South","05:32","01:12"]]],["Chongwen","#128243",[["Ronglin","05:20","01:00"],["Hengshan West","05:26","01:06"]]],["Yanching","#0853a1",[["Tongyuan","05:19","00:59"],["Meijing","05:23","01:03"]]]],[1380.682448,950.567364],""],"L25-31799-05":["Peiting","Peiting URS",[["Jiangbei","#b02051",[["Songchiao North","05:35","01:15"],["Chüanningjou South","05:18","00:58"]]]],[1397.124026,949.855234],""],"R25-17170-01":["Peiting","Peiting URS",[["Jiangbei","#b02051",[["Songchiao North","05:46","01:26"],["Chüanningjou South","05:07","00:47"]]],["Wanshou","#98671d",[["Jenji West","05:12","00:52"],["Meipu","05:32","01:12"]]]],[1411.312785,952.612497],""],"M25-17150-02":["Peiting","Peiting URS",[["Jiangbei","#b02051",[["Songchiao North","05:52","01:32"],["Chüanningjou South","05:01","00:41"]]]],[1419.879881,954.522831],""],"L25-31700-15":["Peiting","Peiting URS",[["Linbei","#4445ae",[["Mingyunying South","04:54","00:34"]]]],[1399.597193,908.513621],""],"R24-05759":["Peiting","Peiting URS",[["Linbei","#4445ae",[["Mingyunying South","05:09","00:49"],["Chingchun","05:31","01:11"]]],["Tianba","#54436b",[["Jingyuanbao South","05:35","01:15"],["Jongpo","05:20","01:00"]]]],[1401.597514,929.071795],""],"L25-17173-03":["Peiting","Peiting URS",[["Linbei","#4445ae",[["Mingyunying South","05:21","01:01"],["Chingchun","05:18","00:58"]]],["Jiangdong","#9a389b",[["Wumachiao South","05:19","00:59"],["Yujing","05:20","01:00"]]]],[1402.539613,945.385309],""],"L25-31799-08":["Peiting","Peiting URS",[["Linbei","#4445ae",[["Mingyunying South","05:30","01:10"],["Chingchun","05:09","00:49"]]]],[1402.658816,956.872187],""],"L25-31712-06":["Peiting","Peiting URS",[["Linbei","#4445ae",[["Mingyunying South","05:38","01:18"],["Chingchun","05:01","00:41"]]]],[1404.104521,967.690115],""],"L25-31700-01":["Peiting","Peiting URS",[["Tongba","#bf5400",[["Liangshiang","04:57","00:37"],["Mujinggang North","05:49","01:29"]]]],[1357.814293,936.821169],""],"M25-17128-02":["Peiting","Peiting URS",[["Tongba","#bf5400",[["Liangshiang","05:13","00:53"],["Mujinggang North","05:33","01:13"]]],["Jiangdong","#9a389b",[["Wumachiao South","05:01","00:41"],["Yujing","05:37","01:17"]]]],[1380.207383,940.712536],""],"L25-31799-03":["Peiting","Peiting URS",[["Tongba","#bf5400",[["Liangshiang","05:25","01:05"],["Mujinggang North","05:21","01:01"]]]],[1395.959512,939.925735],""],"L25-31713-05":["Peiting","Peiting URS",[["Tongba","#bf5400",[["Liangshiang","05:45","01:25"],["Mujinggang North","05:01","00:41"]]]],[1417.885176,929.849878],""],"L25-31700-06":["Peiting","Peiting URS",[["Tongba","#bf5400",[["Mujinggang North","04:50","00:30"]]]],[1432.756923,918.400363],""],"L25-31799-07":["Peiting","Peiting URS",[["Chongwen","#128243",[["Ronglin","05:37","01:17"],["Hengshan West","05:08","00:48"]]]],[1387.634649,930.832431],""],"L25-31714-01":["Peiting","Peiting URS",[["Chongwen","#128243",[["Ronglin","05:46","01:26"],["Hengshan West","05:00","00:40"]]]],[1393.788798,918.607935],""],"L25-31700-16":["Peiting","Peiting URS",[["Chongwen","#128243",[["Hengshan West","04:52","00:32"]]]],[1402.492533,908.652568],""],"L25-31700-03":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Tongyuan","04:54","00:34"]]]],[1376.14149,915.348103],""],"L25-31721-03":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Tongyuan","05:04","00:44"],["Meijing","05:37","01:17"]]],["Beiyuan","#5a691c",[["Shanbei","05:13","00:53"],["Longsonglong","05:26","01:06"]]]],[1377.127313,932.834122],""],"M25-17134-04":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Tongyuan","05:24","01:04"],["Meijing","05:18","00:58"]]],["Beitsun","#8c4233",[["Liuyan East","05:08","00:48"],["Baimafang","05:50","01:30"]]]],[1385.706617,954.272101],""],"L25-31712-04":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Tongyuan","05:34","01:14"],["Meijing","05:07","00:47"]]]],[1394.201915,964.863802],""],"L25-31712-08":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Meijing","04:54","00:34"]]]],[1412.167225,974.241722],""],"L25-31700-07":["Peiting","Peiting URS",[["Jiangdong","#9a389b",[["Wumachiao South","04:50","00:30"]]]],[1367.173432,930.588766],""],"R24-05758":["Peiting","Peiting URS",[["Jiangdong","#9a389b",[["Wumachiao South","05:26","01:06"],["Yujing","05:13","00:53"]]],["Wanshou","#98671d",[["Jenji West","05:08","00:48"],["Meipu","05:36","01:16"]]]],[1411.20164,947.995644],""],"L25-31715-01":["Peiting","Peiting URS",[["Jiangdong","#9a389b",[["Wumachiao South","05:43","01:23"],["Yujing","04:55","00:35"]]]],[1435.676779,938.876313],""],"L25-31713-01":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","04:52","00:32"]]]],[1418.56126,925.364061],""],"M25-17151-01":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:14","00:54"],["Meipu","05:30","01:10"]]]],[1410.989586,954.88542],""],"M25-17134-02":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:26","01:06"],["Meipu","05:18","00:58"]]]],[1395.573499,957.684024],""],"L25-31716-02":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:39","01:19"],["Meipu","05:05","00:45"]]],["Mingfang","#29767d",[["Shialin South","05:20","01:00"],["Jieling West","05:05","00:45"]]]],[1377.18207,960.019787],""],"L25-31716-01":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:47","01:27"],["Meipu","04:57","00:37"]]]],[1366.313886,963.198366],""],"L25-31703-06":["Peiting","Peiting URS",[["Liushu","#137791",[["Lanma","04:57","00:37"],["Chen’aojou West","05:44","01:24"]]]],[1383.400417,966.377972],""],"L25-17173-01":["Peiting","Peiting URS",[["Jiangdong","#9a389b",[["Wumachiao South","05:12","00:52"],["Yujing","05:27","01:07"]]],["Liushu","#137791",[["Lanma","05:18","00:58"],["Chen’aojou West","05:23","01:03"]]]],[1393.531779,943.627865],""],"M25-17138-03":["Peiting","Peiting URS",[["Liushu","#137791",[["Lanma","05:29","01:09"],["Chen’aojou West","05:12","00:52"]]]],[1393.177371,929.396184],""],"L25-31700-17":["Peiting","Peiting URS",[["Liushu","#137791",[["Chen’aojou West","04:54","00:34"]]]],[1410.763018,909.567336],""],"L25-31707-07":["Peiting","Peiting URS",[["Beiyuan","#5a691c",[["Shanbei","04:55","00:35"],["Longsonglong","05:44","01:24"]]]],[1354.355574,944.403669],""],"M25-17128-04":["Peiting","Peiting URS",[["Beiyuan","#5a691c",[["Shanbei","05:15","00:55"],["Longsonglong","05:24","01:04"]]]],[1379.813735,930.207685],""],"L25-31714-02":["Peiting","Peiting URS",[["Beiyuan","#5a691c",[["Shanbei","05:21","01:01"],["Longsonglong","05:18","00:58"]]],["Tianba","#54436b",[["Jingyuanbao South","05:49","01:29"],["Jongpo","05:06","00:46"]]]],[1383.460368,922.17172],""],"L25-31704-04":["Peiting","Peiting URS",[["Beiyuan","#5a691c",[["Shanbei","05:38","01:18"],["Longsonglong","05:01","00:41"]]]],[1409.058453,920.052695],""],"L25-31700-20":["Peiting","Peiting URS",[["Beiyuan","#5a691c",[["Longsonglong","04:50","00:30"]]]],[1423.886063,913.541515],""],"L25-31703-04":["Peiting","Peiting URS",[["Beitsun","#8c4233",[["Liuyan East","04:53","00:33"],["Baimafang","06:05","01:45"]]]],[1394.652638,972.316173],""],"L25-31702-07":["Peiting","Peiting URS",[["Beitsun","#8c4233",[["Liuyan East","05:51","01:31"],["Baimafang","05:08","00:48"]]]],[1425.056566,935.805264],""],"L25-31700-22":["Peiting","Peiting URS",[["Beitsun","#8c4233",[["Liuyan East","06:01","01:41"],["Baimafang","04:57","00:37"]]]],[1441.005188,928.415304],""],"L25-31712-01":["Peiting","Peiting URS",[["Tianba","#54436b",[["Jingyuanbao South","04:54","00:34"]]]],[1421.263711,978.96266],""],"M25-17150-01":["Peiting","Peiting URS",[["Tianba","#54436b",[["Jingyuanbao South","05:09","00:49"],["Jongpo","05:46","01:26"]]]],[1414.880015,954.668949],""],"L25-31700-12":["Peiting","Peiting URS",[["Tianba","#54436b",[["Jingyuanbao South","05:56","01:36"],["Jongpo","04:59","00:39"]]]],[1372.7848,918.52681],""],"M25-17150-04":["Peiting","Peiting URS",[["Jiangbei","#b02051",[["Songchiao North","05:51","01:31"],["Chüanningjou South","05:02","00:42"]]]],[1417.998589,954.159617],""],"M25-17134-05":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Tongyuan","05:21","01:01"],["Meijing","05:21","01:01"]]]],[1382.149914,951.787986],""],"L25-31712-11":["Peiting","Peiting URS",[["Yanching","#0853a1",[["Tongyuan","05:46","01:26"],["Meijing","04:55","00:35"]]]],[1410.535339,973.425782],""],"L25-17173-04":["Peiting","Peiting URS",[["Jiangdong","#9a389b",[["Wumachiao South","05:22","01:02"],["Yujing","05:16","00:56"]]]],[1406.910304,946.375613],""],"M25-17134-01":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:22","01:02"],["Meipu","05:22","01:02"]]]],[1400.773864,957.433317],""],"L25-31712-10":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:37","01:17"],["Meipu","05:07","00:47"]]]],[1381.152316,959.353183],""],"L25-31716-03":["Peiting","Peiting URS",[["Wanshou","#98671d",[["Jenji West","05:43","01:23"],["Meipu","05:01","00:41"]]],["Guang’en","#b73559",[["Muchang’an East","05:28","00:38"],["Meimingdao","05:13","00:23"]]]],[1371.716459,961.513557],""],"L25-31704-01":["Peiting","Peiting URS",[["Beiyuan","#5a691c",[["Shanbei","05:42","01:22"],["Longsonglong","04:57","00:37"]]]],[1413.94499,918.13365],""],"L25-31799-02":["Peiting","Peiting URS",[["Beitsun","#8c4233",[["Liuyan East","05:30","01:10"],["Baimafang","05:28","01:08"]]]],[1395.105484,934.755076],""],"L25-31713-04":["Peiting","Peiting URS",[["Beitsun","#8c4233",[["Liuyan East","05:46","01:26"],["Baimafang","05:12","00:52"]]]],[1418.63054,934.092104],""],"L25-17173-02":["Peiting","Peiting URS",[["Jiangdong","#9a389b",[["Wumachiao South","05:14","00:54"],["Yujing","05:25","01:05"]]]],[1396.297716,943.988416],""],"L25-21001-01":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","04:57","00:37"],["Wrenbridge","05:55","01:35"]]]],[1315.192532,2155.204201],""],"L25-21013-02":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:12","00:52"],["Wrenbridge","05:41","01:21"]]],["Willowshore","#128243",[["Heatherwell West","05:15","00:55"],["Fernporth","05:29","01:09"]]],["Citadel","#8c4233",[["Starkside","05:23","01:03"],["Lichwold","05:03","00:43"]]]],[1314.575813,2174.122259],""],"R24-05753":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:20","01:00"],["Wrenbridge","05:33","01:13"]]],["Clarendon","#bf5400",[["Chestnutport North","05:13","00:53"],["Clarendon Airport","05:17","00:57"]]],["Queensbridge","#0853a1",[["Oxholm","05:24","01:04"],["Stanwater East","05:34","01:14"]]]],[1324.425904,2173.896149],""],"L25-21006-03":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:34","01:14"],["Wrenbridge","05:18","00:58"]]]],[1339.006255,2170.554954],""],"L25-21006-01":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:48","01:28"],["Wrenbridge","05:05","00:45"]]]],[1356.010378,2162.610191],""],"L25-21012-03":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:57","01:37"],["Wrenbridge","04:55","00:35"]]],["Queensbridge","#0853a1",[["Oxholm","06:01","01:41"],["Stanwater East","04:57","00:37"]]]],[1369.798035,2162.214783],""],"M25-17072-01":["Mapleriver","Metrail",[["Kellow","#4445ae",[["Warstead","05:13","00:53"],["Dalemere","05:17","00:57"]]]],[1326.169711,2169.029313],""],"L25-19003-04":["Mapleriver","Metrail",[["Kellow","#4445ae",[["Warstead","05:27","01:07"],["Dalemere","05:03","00:43"]]],["Magdalen","#5a691c",[["Hallowlea West","04:50","00:30"]]]],[1342.982497,2155.849791],""],"L25-21007-05":["Mapleriver","Metrail",[["Kellow","#4445ae",[["Dalemere","04:54","00:34"]]]],[1355.084697,2146.131426],""],"L25-21002-08":["Mapleriver","Metrail",[["Clarendon","#bf5400",[["Chestnutport North","04:50","00:30"]]],["Willowshore","#128243",[["Heatherwell West","04:58","00:38"],["Fernporth","05:47","01:27"]]]],[1309.454099,2198.193268],""],"L25-21003-02":["Mapleriver","Metrail",[["Clarendon","#bf5400",[["Chestnutport North","04:59","00:39"],["Clarendon Airport","05:31","01:11"]]],["Quays","#9a389b",[["Mapleriver Quays","05:07","00:47"],["Fernwick","05:17","00:57"]]]],[1320.282855,2188.924233],""],"L25-21002-02":["Mapleriver","Metrail",[["Clarendon","#bf5400",[["Chestnutport North","05:09","00:49"],["Clarendon Airport","05:21","01:01"]]],["Cantonment","#137791",[["Farnholm","05:07","00:47"],["Elmwood","05:28","01:08"]]]],[1320.539416,2177.313433],""],"L25-21001-03":["Mapleriver","Metrail",[["Clarendon","#bf5400",[["Chestnutport North","05:27","01:07"],["Clarendon Airport","05:03","00:43"]]]],[1319.384829,2154.813873],""],"M25-17070-03":["Mapleriver","Metrail",[["Clarendon","#bf5400",[["Chestnutport North","05:35","01:15"],["Clarendon Airport","04:55","00:35"]]]],[1330.378899,2148.91609],""],"L25-19001-08":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","04:55","00:35"],["Fernporth","05:49","01:29"]]]],[1309.900416,2201.552759],""],"L25-21002-05":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:07","00:47"],["Fernporth","05:37","01:17"]]]],[1309.384316,2183.450611],""],"L25-21013-03":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:20","01:00"],["Fernporth","05:24","01:04"]]]],[1313.11542,2168.930694],""],"M25-17081-01":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:33","01:13"],["Fernporth","05:11","00:51"]]]],[1326.398133,2159.186407],""],"L25-21009-02":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:47","01:27"],["Fernporth","04:57","00:37"]]],["Havelmere","#98671d",[["Weirwall","05:32","01:12"],["Havelmere","04:55","00:35"]]]],[1336.670903,2141.398127],""],"L25-19002-01":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:00","00:40"],["Stanwater East","05:58","01:38"]]]],[1328.702898,2209.252223],""],"L25-21004-03":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:11","00:51"],["Stanwater East","05:47","01:27"]]],["Citadel","#8c4233",[["Starkside","05:07","00:47"],["Lichwold","05:20","01:00"]]]],[1329.281392,2190.933231],""],"L25-19001-02":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:20","01:00"],["Stanwater East","05:38","01:18"]]]],[1324.590034,2178.829729],""],"M25-17078-02":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:31","01:11"],["Stanwater East","05:27","01:07"]]],["Havelmere","#98671d",[["Weirwall","05:11","00:51"],["Havelmere","05:16","00:56"]]]],[1333.127306,2173.704438],""],"R24-01242":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:41","01:21"],["Stanwater East","05:17","00:57"]]]],[1347.718552,2178.467685],""],"L25-21002-10":["Mapleriver","Metrail",[["Quays","#9a389b",[["Mapleriver Quays","04:51","00:31"],["Fernwick","05:32","01:12"]]]],[1310.066939,2209.434405],""],"L25-21004-02":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:14","00:54"],["Stanwater East","05:44","01:24"]]],["Quays","#9a389b",[["Mapleriver Quays","05:12","00:52"],["Fernwick","05:12","00:52"]]]],[1327.879584,2187.862039],""],"L25-21005-04":["Mapleriver","Metrail",[["Quays","#9a389b",[["Mapleriver Quays","05:20","01:00"],["Fernwick","05:04","00:44"]]],["Cantonment","#137791",[["Farnholm","05:24","01:04"],["Elmwood","05:11","00:51"]]]],[1339.940441,2192.624727],""],"R24-01268":["Mapleriver","Metrail",[["Quays","#9a389b",[["Mapleriver Quays","05:28","01:08"],["Fernwick","04:55","00:35"]]]],[1351.354113,2195.285972],""],"L25-21012-04":["Mapleriver","Metrail",[["Quays","#9a389b",[["Fernwick","04:50","00:30"]]]],[1360.508693,2193.410327],""],"L25-19100-02":["Mapleriver","Metrail",[["Havelmere","#98671d",[["Weirwall","04:52","00:32"]]]],[1350.334202,2196.4318],""],"L25-21013-01":["Mapleriver","Metrail",[["Cantonment","#137791",[["Farnholm","04:54","00:34"]]],["Magdalen","#5a691c",[["Hallowlea West","05:12","00:52"],["Foxmarsh","04:52","00:32"]]],["Citadel","#8c4233",[["Starkside","05:32","01:12"],["Lichwold","04:55","00:35"]]]],[1312.94049,2163.536756],""],"L25-19100-03":["Mapleriver","Metrail",[["Cantonment","#137791",[["Farnholm","05:32","01:12"],["Elmwood","05:03","00:43"]]]],[1348.440861,2201.227857],""],"R24-01206":["Mapleriver","Metrail",[["Cantonment","#137791",[["Elmwood","04:54","00:34"]]]],[1356.549825,2213.694365],""],"M25-17072-02":["Mapleriver","Metrail",[["Magdalen","#5a691c",[["Hallowlea West","05:01","00:41"],["Foxmarsh","05:03","00:43"]]]],[1327.739233,2164.109944],""],"L25-21005-01":["Mapleriver","Metrail",[["Citadel","#8c4233",[["Starkside","04:57","00:37"],["Lichwold","05:30","01:10"]]]],[1341.473406,2200.11595],""],"L25-21002-03":["Mapleriver","Metrail",[["Citadel","#8c4233",[["Starkside","05:20","01:00"],["Lichwold","05:07","00:47"]]]],[1315.362511,2177.598767],""],"L25-21006-04":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:38","01:18"],["Wrenbridge","05:15","00:55"]]]],[1342.984672,2168.046369],""],"L25-21006-05":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:41","01:21"],["Wrenbridge","05:11","00:51"]]]],[1347.165895,2165.864],""],"L25-21006-06":["Mapleriver","Metrail",[["Grangeley","#b02051",[["Applebeck","05:45","01:25"],["Wrenbridge","05:08","00:48"]]]],[1351.512228,2164.01117],""],"M25-17070-02":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:37","01:17"],["Fernporth","05:07","00:47"]]]],[1329.502277,2153.977309],""],"R25-5466-03":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:45","01:25"],["Fernporth","04:59","00:39"]]]],[1335.718973,2143.056698],""],"L25-21002-07":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:00","00:40"],["Fernporth","05:44","01:24"]]]],[1309.23908,2193.940602],""],"L25-21002-06":["Mapleriver","Metrail",[["Willowshore","#128243",[["Heatherwell West","05:04","00:44"],["Fernporth","05:40","01:20"]]]],[1308.895865,2188.055165],""],"L25-21012-14":["Mapleriver","Metrail",[["Queensbridge","#0853a1",[["Oxholm","05:51","01:31"],["Stanwater East","05:07","00:47"]]]],[1362.193411,2174.028581],""],"L25-20011-03":["Prinsburg","Prinsburg Underground",[["1","#b02051",[["Wildborough","04:52","00:32"]]]],[2251.388143,1345.671729],""],"R24-05762":["Prinsburg","Prinsburg Underground",[["1","#b02051",[["Wildborough","05:05","00:45"],["Larchmere","05:16","00:56"]]],["4","#128243",[["Melton Airport","05:12","00:52"],["Otterden","05:11","00:51"]]],["8","#137791",[["Starkford North","05:21","00:31"],["Coppmarsh North","05:21","00:31"]]]],[2267.130688,1332.533256],""],"L25-20007-04":["Prinsburg","Prinsburg Underground",[["1","#b02051",[["Wildborough","05:20","01:00"],["Larchmere","05:01","00:41"]]],["4","#128243",[["Melton Airport","05:28","01:08"],["Otterden","04:55","00:35"]]]],[2283.929448,1324.618671],""],"L25-20007-01":["Prinsburg","Prinsburg Underground",[["1","#b02051",[["Wildborough","05:26","01:06"],["Larchmere","04:55","00:35"]]]],[2290.073874,1317.364463],""],"L25-20010-03":["Prinsburg","Prinsburg Underground",[["2","#4445ae",[["Hollinford","04:59","00:39"],["Hazelstone West","05:24","01:04"]]]],[2261.705154,1313.662975],""],"M25-18002-01":["Prinsburg","Prinsburg Underground",[["2","#4445ae",[["Hollinford","05:06","00:46"],["Hazelstone West","05:18","00:58"]]]],[2266.635095,1321.760669],""],"M25-18003-02":["Prinsburg","Prinsburg Underground",[["2","#4445ae",[["Hollinford","05:17","00:57"],["Hazelstone West","05:07","00:47"]]],["4","#128243",[["Melton Airport","05:18","00:58"],["Otterden","05:06","00:46"]]]],[2273.823031,1334.639724],""],"L25-20012-05":["Prinsburg","Prinsburg Underground",[["2","#4445ae",[["Hazelstone West","04:54","00:34"]]]],[2270.250376,1352.422286],""],"L25-20010-06":["Prinsburg","Prinsburg Underground",[["3","#bf5400",[["Abbotsford","04:50","00:30"]]]],[2244.820158,1311.608804],""],"M25-18002-02":["Prinsburg","Prinsburg Underground",[["3","#bf5400",[["Abbotsford","05:08","00:48"],["Stonemead","05:13","00:53"]]],["7","#98671d",[["Newhaven","05:24","00:34"],["Lindthorpe","05:20","00:30"]]],["8","#137791",[["Starkford North","05:17","00:27"],["Coppmarsh North","05:25","00:35"]]]],[2266.516369,1327.164978],""],"L25-20007-02":["Prinsburg","Prinsburg Underground",[["3","#bf5400",[["Abbotsford","05:21","01:01"],["Stonemead","04:59","00:39"]]]],[2279.262171,1333.173171],""],"M25-17249-01":["Prinsburg","Prinsburg Underground",[["3","#bf5400",[["Stonemead","04:50","00:30"]]]],[2286.236891,1345.787068],""],"L25-20011-06":["Prinsburg","Prinsburg Underground",[["4","#128243",[["Melton Airport","04:52","00:32"]]]],[2239.080008,1339.134372],""],"L25-20007-03":["Prinsburg","Prinsburg Underground",[["4","#128243",[["Melton Airport","05:25","01:05"],["Otterden","04:59","00:39"]]]],[2281.8328,1329.032786],""],"L25-20007-05":["Prinsburg","Prinsburg Underground",[["4","#128243",[["Otterden","04:52","00:32"]]]],[2286.340726,1320.374954],""],"M25-17246-02":["Prinsburg","Prinsburg Underground",[["5","#0853a1",[["Felwick South","05:09","00:19"],["Willowmead East","05:53","01:03"]]]],[2259.977981,1345.416732],""],"M25-18002-04":["Prinsburg","Prinsburg Underground",[["5","#0853a1",[["Felwick South","05:33","00:43"],["Willowmead East","05:29","00:39"]]]],[2268.04395,1312.381134],""],"L25-20009-02":["Prinsburg","Prinsburg Underground",[["5","#0853a1",[["Felwick South","05:46","00:56"],["Willowmead East","05:17","00:27"]]]],[2270.509533,1298.454024],""],"L25-20011-04":["Prinsburg","Prinsburg Underground",[["6","#9a389b",[["Amberby","05:00","00:10"]]]],[2247.354435,1343.350803],""],"M25-17248-01":["Prinsburg","Prinsburg Underground",[["6","#9a389b",[["Amberby","05:12","00:22"],["Malhill","05:19","00:29"]]]],[2265.346209,1337.048375],""],"M25-17250-02":["Prinsburg","Prinsburg Underground",[["6","#9a389b",[["Amberby","05:25","00:35"],["Malhill","05:06","00:16"]]]],[2282.88189,1342.020322],""],"M25-17249-02":["Prinsburg","Prinsburg Underground",[["6","#9a389b",[["Malhill","05:00","00:10"]]]],[2289.591892,1349.553814],""],"L25-20011-05":["Prinsburg","Prinsburg Underground",[["7","#98671d",[["Lindthorpe","05:02","00:12"]]]],[2243.33172,1341.010311],""],"L25-32300-07":["Somerfield","Somerfield Underground",[["U1","#b02051",[["Crakemere","04:57","00:37"],["Millshaw South","05:33","01:13"]]]],[1105.200852,1435.421179],""],"L25-32300-05":["Somerfield","Somerfield Underground",[["U1","#b02051",[["Crakemere","05:05","00:45"],["Millshaw South","05:26","01:06"]]]],[1114.010625,1431.244191],""],"R24-05765":["Somerfield","Somerfield Underground",[["U1","#b02051",[["Crakemere","05:21","01:01"],["Millshaw South","05:10","00:50"]]],["U2","#4445ae",[["Morford","05:12","00:52"],["Broadhampton","05:13","00:53"]]]],[1132.336483,1440.599106],""],"L25-32303-04":["Somerfield","Somerfield Underground",[["U1","#b02051",[["Crakemere","05:33","01:13"],["Millshaw South","04:57","00:37"]]]],[1141.981206,1427.788109],""],"L25-32311-03":["Somerfield","Somerfield Underground",[["U2","#4445ae",[["Morford","04:54","00:34"]]]],[1120.996566,1421.210815],""],"M25-17306-01":["Somerfield","Somerfield Underground",[["U2","#4445ae",[["Morford","05:08","00:48"],["Broadhampton","05:17","00:57"]]]],[1132.402384,1436.315157],""],"L25-32308-02":["Somerfield","Somerfield Underground",[["U2","#4445ae",[["Morford","05:21","01:01"],["Broadhampton","05:04","00:44"]]]],[1130.464382,1452.112939],""],"L25-32310-02":["Somerfield","Somerfield Underground",[["U2","#4445ae",[["Broadhampton","04:54","00:34"]]]],[1121.051009,1464.746725],""],"L25-32309-04":["Somerfield","Somerfield Underground",[["U3","#bf5400",[["Somerfield Airport","05:00","00:10"]]]],[1101.794146,1448.495204],""],"M25-17309-02":["Somerfield","Somerfield Underground",[["U3","#bf5400",[["Somerfield Airport","05:16","00:26"],["Redridge","05:22","00:32"]]]],[1127.688467,1448.489566],""],"L25-32308-01":["Somerfield","Somerfield Underground",[["U3","#bf5400",[["Somerfield Airport","05:31","00:41"],["Redridge","05:07","00:17"]]]],[1140.032816,1458.397908],""],"L25-32306-03":["Somerfield","Somerfield Underground",[["U3","#bf5400",[["Redridge","05:00","00:10"]]]],[1146.381229,1468.132905],""],"L25-32300-04":["Somerfield","Somerfield Underground",[["U4","#128243",[["Somerfield East","05:05","00:15"],["Yewfield North","05:32","00:42"]]]],[1118.649632,1429.726645],""],"M25-17309-01":["Somerfield","Somerfield Underground",[["U4","#128243",[["Somerfield East","05:21","00:31"],["Yewfield North","05:16","00:26"]]]],[1130.7244,1444.930943],""],"L25-32301-02":["Somerfield","Somerfield Underground",[["U5","#0853a1",[["Amberwick West","05:15","00:25"],["Pineswell East","05:43","00:53"]]]],[1125.357949,1461.031918],""],"L25-32300-02":["Somerfield","Somerfield Underground",[["U5","#0853a1",[["Amberwick West","05:39","00:49"],["Pineswell East","05:19","00:29"]]]],[1128.267741,1429.224716],""],"L25-32315-01":["Somerfield","Somerfield Underground",[["U5","#0853a1",[["Amberwick West","05:48","00:58"],["Pineswell East","05:09","00:19"]]]],[1138.857643,1418.56126],""],"L25-32300-06":["Somerfield","Somerfield Underground",[["U1","#b02051",[["Crakemere","05:01","00:41"],["Millshaw South","05:30","01:10"]]],["U6","#9a389b",[["Orchwall","05:00","00:10"]]]],[1109.506488,1433.126975],""],"M25-17309-03":["Somerfield","Somerfield Underground",[["U6","#9a389b",[["Orchwall","05:15","00:25"],["Kirkthorpe","05:26","00:36"]]]],[1125.022351,1452.305882],""],"L25-32308-03":["Somerfield","Somerfield Underground",[["U6","#9a389b",[["Orchwall","05:23","00:33"],["Kirkthorpe","05:18","00:28"]]]],[1135.572137,1454.840296],""],"L25-32313-03":["Somerfield","Somerfield Underground",[["U6","#9a389b",[["Kirkthorpe","05:00","00:10"]]]],[1150.88676,1430.346948],""],"M25-17309-06":["Somerfield","Somerfield Underground",[["U2","#4445ae",[["Morford","05:29","01:09"],["Broadhampton","04:56","00:36"]]]],[1123.334548,1461.926017],""],"M25-17309-07":["Somerfield","Somerfield Underground",[["U5","#0853a1",[["Amberwick West","05:17","00:27"],["Pineswell East","05:41","00:51"]]]],[1123.999191,1458.446614],""],"L25-31208-01":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","04:57","00:37"],["Barrowmouth North","05:36","01:16"]]]],[753.98285,1603.589642],""],"L25-31201-04":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:08","00:48"],["Barrowmouth North","05:25","01:05"]]]],[751.81137,1587.066955],""],"R24-05752":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:18","00:58"],["Barrowmouth North","05:16","00:56"]]],["3","#bf5400",[["Fernport South","05:05","00:45"],["Southforth","05:14","00:54"]]]],[749.257922,1574.407869],""],"L25-31200-07":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:27","01:07"],["Barrowmouth North","05:06","00:46"]]]],[750.769227,1562.218561],""],"L25-31200-06":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:36","01:16"],["Barrowmouth North","04:57","00:37"]]]],[743.054792,1553.57953],""],"L25-31204-02":["Hiltsbury","Hiltsbury Metro",[["2","#4445ae",[["Appleforth","05:09","00:19"],["Cinderholt South","05:29","00:39"]]]],[735.674775,1572.018787],""],"M25-17038-04":["Hiltsbury","Hiltsbury Metro",[["2","#4445ae",[["Appleforth","05:17","00:27"],["Cinderholt South","05:21","00:31"]]],["6","#9a389b",[["Calderhurst South","05:09","00:19"],["Limeside North","05:19","00:29"]]]],[744.879337,1577.252897],""],"L25-31216-03":["Hiltsbury","Hiltsbury Metro",[["2","#4445ae",[["Appleforth","05:29","00:39"],["Cinderholt South","05:09","00:19"]]],["4","#128243",[["Wrenbridge","05:27","00:37"],["Oxstead South","05:11","00:21"]]]],[760.317047,1579.585561],""],"L25-31202-04":["Hiltsbury","Hiltsbury Metro",[["2","#4445ae",[["Cinderholt South","05:04","00:14"]]]],[768.551368,1579.660052],""],"M25-17040-01":["Hiltsbury","Hiltsbury Metro",[["3","#bf5400",[["Fernport South","04:50","00:30"]]]],[730.108745,1581.214268],""],"L25-31201-05":["Hiltsbury","Hiltsbury Metro",[["3","#bf5400",[["Fernport South","05:18","00:58"],["Southforth","05:00","00:40"]]]],[755.563094,1590.13481],""],"M25-17038-11":["Hiltsbury","Hiltsbury Metro",[["4","#128243",[["Wrenbridge","05:19","00:29"],["Oxstead South","05:19","00:29"]]],["6","#9a389b",[["Calderhurst South","05:17","00:27"],["Limeside North","05:11","00:21"]]]],[752.447251,1572.616847],""],"L25-31202-06":["Hiltsbury","Hiltsbury Metro",[["4","#128243",[["Oxstead South","05:02","00:12"]]]],[771.329182,1588.655265],""],"M25-17048-03":["Hiltsbury","Hiltsbury Metro",[["5","#0853a1",[["Calderhurst","05:11","00:21"],["Wyndale Heath South","05:29","00:39"]]]],[738.950913,1591.644388],""],"M25-17048-01":["Hiltsbury","Hiltsbury Metro",[["5","#0853a1",[["Calderhurst","05:18","00:28"],["Wyndale Heath South","05:22","00:32"]]],["6","#9a389b",[["Calderhurst South","05:05","00:15"],["Limeside North","05:23","00:33"]]]],[741.881124,1581.852649],""],"L25-31207-02":["Hiltsbury","Hiltsbury Metro",[["5","#0853a1",[["Wyndale Heath South","05:04","00:14"]]]],[749.026409,1557.238028],""],"L25-31208-03":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:01","00:41"],["Barrowmouth North","05:32","01:12"]]]],[753.303947,1598.245498],""],"L25-31200-04":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:29","01:09"],["Barrowmouth North","05:04","00:44"]]]],[749.915163,1560.478351],""],"L25-31200-05":["Hiltsbury","Hiltsbury Metro",[["1","#b02051",[["Oxstead West","05:33","01:13"],["Barrowmouth North","05:01","00:41"]]]],[746.578952,1556.881314],""],"L25-31201-06":["Hiltsbury","Hiltsbury Metro",[["3","#bf5400",[["Fernport South","05:22","01:02"],["Southforth","04:57","00:37"]]]],[759.005578,1593.578401],""],"L25-30010-02":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:07","00:17"],["Fairvale East","05:41","00:51"]]]],[829.402393,1537.593511],""],"M25-16765-01":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:17","00:27"],["Fairvale East","05:31","00:41"]]]],[823.423086,1523.490411],""],"L25-30008-02":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:23","00:33"],["Fairvale East","05:25","00:35"]]]],[822.630123,1514.731282],""],"L25-30001-03":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:36","00:46"],["Fairvale East","05:13","00:23"]]]],[830.804935,1502.094477],""],"L25-30006-02":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:39","00:49"],["Fairvale East","05:09","00:19"]]]],[831.927001,1496.287936],""],"L25-30006-01":["Amptonside","Amptonside Metro",[["A","#b02051",[["Fairvale East","05:02","00:12"]]]],[838.088892,1487.821956],""],"L25-30008-01":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","04:54","00:34"]]]],[812.987165,1497.607935],""],"L25-30008-05":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","04:58","00:38"],["Darrowcroft","05:27","01:07"]]]],[814.384808,1504.346285],""],"L25-30008-04":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","05:00","00:40"],["Darrowcroft","05:25","01:05"]]]],[815.545356,1507.088813],""],"R24-05740":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","05:12","00:52"],["Darrowcroft","05:14","00:54"]]],["C","#bf5400",[["Ivymere","05:09","00:49"],["Valehampton South","05:16","00:56"]]]],[826.972999,1514.913625],""],"L25-30002-03":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","05:22","01:02"],["Darrowcroft","05:03","00:43"]]],["E","#0853a1",[["Limeholt","05:11","00:21"],["Cliffbridge","05:33","00:43"]]]],[834.192084,1526.171569],""],"L25-30002-05":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","05:30","01:10"],["Darrowcroft","04:55","00:35"]]]],[844.052267,1530.908854],""],"M25-16767-01":["Amptonside","Amptonside Metro",[["C","#bf5400",[["Ivymere","04:57","00:37"],["Valehampton South","05:27","01:07"]]]],[818.233139,1525.185355],""],"M25-16761-04":["Amptonside","Amptonside Metro",[["C","#bf5400",[["Ivymere","05:13","00:53"],["Valehampton South","05:12","00:52"]]],["E","#0853a1",[["Limeholt","05:23","00:33"],["Cliffbridge","05:21","00:31"]]]],[830.884312,1511.731526],""],"L25-30009-02":["Amptonside","Amptonside Metro",[["C","#bf5400",[["Ivymere","05:27","01:07"],["Valehampton South","04:57","00:37"]]]],[846.841417,1499.38599],""],"L25-30004-02":["Amptonside","Amptonside Metro",[["C","#bf5400",[["Valehampton South","04:50","00:30"]]]],[852.5213,1489.700199],""],"L25-30003-02":["Amptonside","Amptonside Metro",[["D","#128243",[["Chalkwater North","05:02","00:12"]]]],[822.615331,1491.579507],""],"L25-30001-02":["Amptonside","Amptonside Metro",[["D","#128243",[["Chalkwater North","05:14","00:24"],["Valeford","05:29","00:39"]]]],[832.42109,1506.603452],""],"M25-16755-02":["Amptonside","Amptonside Metro",[["D","#128243",[["Chalkwater North","05:21","00:31"],["Valeford","05:22","00:32"]]]],[837.526568,1513.99506],""],"L25-30014-04":["Amptonside","Amptonside Metro",[["D","#128243",[["Chalkwater North","05:29","00:39"],["Valeford","05:14","00:24"]]]],[847.390896,1519.672173],""],"L25-30010-01":["Amptonside","Amptonside Metro",[["E","#0853a1",[["Limeholt","05:04","00:14"]]]],[834.831972,1537.01867],""],"L25-30001-06":["Amptonside","Amptonside Metro",[["E","#0853a1",[["Cliffbridge","05:04","00:14"]]]],[823.474483,1489.714015],""],"L25-30006-03":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:43","00:53"],["Fairvale East","05:05","00:15"]]]],[834.796247,1491.912183],""],"M25-16756-03":["Amptonside","Amptonside Metro",[["A","#b02051",[["Kestrelbury","05:13","00:23"],["Fairvale East","05:35","00:45"]]]],[825.465351,1529.097124],""],"L25-30002-04":["Amptonside","Amptonside Metro",[["B","#4445ae",[["Wychbury","05:26","01:06"],["Darrowcroft","04:59","00:39"]]]],[839.000211,1528.849531],""],"L25-30014-02":["Amptonside","Amptonside Metro",[["D","#128243",[["Chalkwater North","05:23","00:33"],["Valeford","05:21","00:31"]]],["F","#9a389b",[["Welstow West","05:24","00:34"],["Fellness North","05:10","00:20"]]]],[838.952245,1515.120077],""],"L25-19013-02":["Vindelle","Windale Metro",[["1","#b02051",[["Douceille-Sud","05:02","00:12"]]]],[1745.384964,2276.743173],""],"M25-17443-01":["Vindelle","Windale Metro",[["1","#b02051",[["Douceille-Sud","05:09","00:19"],["Beaurupt","05:37","00:47"]]]],[1754.696786,2272.160421],""],"L25-20006-03":["Vindelle","Windale Metro",[["1","#b02051",[["Douceille-Sud","05:33","00:43"],["Beaurupt","05:13","00:23"]]]],[1783.909723,2260.139761],""],"L25-20006-04":["Vindelle","Windale Metro",[["1","#b02051",[["Douceille-Sud","05:36","00:46"],["Beaurupt","05:09","00:19"]]]],[1787.617257,2264.206039],""],"L25-20006-05":["Vindelle","Windale Metro",[["1","#b02051",[["Douceille-Sud","05:40","00:50"],["Beaurupt","05:05","00:15"]]],["5","#0853a1",[["Grand-Petiteau-Nord","05:36","00:46"],["Petit-Montac-Est","05:11","00:21"]]]],[1791.617925,2267.973477],""],"L25-19012-05":["Vindelle","Windale Metro",[["2","#4445ae",[["Lormigny-Est","04:54","00:34"]]]],[1754.336019,2235.552507],""],"L25-19012-02":["Vindelle","Windale Metro",[["2","#4445ae",[["Lormigny-Est","05:03","00:43"],["Pierrechamp","05:18","00:58"]]]],[1765.698969,2245.421268],""],"R24-05770":["Vindelle","Windale Metro",[["2","#4445ae",[["Lormigny-Est","05:13","00:53"],["Pierrechamp","05:09","00:49"]]],["3","#bf5400",[["Neuville","05:26","01:06"],["Rivelle","05:09","00:49"]]]],[1767.962853,2257.548434],""],"L25-20004-06":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","04:59","00:39"],["Rivelle","05:35","01:15"]]]],[1742.905818,2250.598654],""],"L25-20004-03":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:10","00:50"],["Rivelle","05:25","01:05"]]],["4","#128243",[["Bellemont","05:17","00:27"],["Saint-Valère","05:08","00:18"]]]],[1750.405179,2264.341159],""],"M25-17420-03":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:22","01:02"],["Rivelle","05:13","00:53"]]]],[1766.294522,2262.368249],""],"M25-17423-01":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:34","01:14"],["Rivelle","05:01","00:41"]]],["5","#0853a1",[["Grand-Petiteau-Nord","05:20","00:30"],["Petit-Montac-Est","05:28","00:38"]]]],[1777.894899,2254.595329],""],"M25-17421-01":["Vindelle","Windale Metro",[["3","#bf5400",[["Rivelle","04:50","00:30"]]]],[1790.755567,2247.460613],""],"L25-19012-04":["Vindelle","Windale Metro",[["4","#128243",[["Bellemont","05:02","00:12"]]]],[1756.437636,2240.193867],""],"M25-17443-02":["Vindelle","Windale Metro",[["1","#b02051",[["Douceille-Sud","05:05","00:15"],["Beaurupt","05:40","00:50"]]],["4","#128243",[["Saint-Valère","05:02","00:12"]]]],[1750.210644,2274.677003],""],"L25-19012-03":["Vindelle","Windale Metro",[["5","#0853a1",[["Grand-Petiteau-Nord","05:05","00:15"],["Petit-Montac-Est","05:42","00:52"]]]],[1761.031004,2242.868036],""],"M25-17423-02":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:30","01:10"],["Rivelle","05:05","00:45"]]]],[1773.089434,2255.651316],""],"M25-17421-04":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:40","01:20"],["Rivelle","04:55","00:35"]]]],[1784.905212,2250.895038],""],"M25-17421-03":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:38","01:18"],["Rivelle","04:57","00:37"]]]],[1782.241348,2252.427355],""],"L25-20004-05":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:03","00:43"],["Rivelle","05:32","01:12"]]]],[1744.883589,2255.412692],""],"M25-17421-02":["Vindelle","Windale Metro",[["3","#bf5400",[["Neuville","05:41","01:21"],["Rivelle","04:53","00:33"]]]],[1786.496215,2249.950045],""],"L25-31804-01":["Bayarfort","Bayarfort Metro",[["Pinebeck","#b02051",[["Brentness","04:52","00:32"]]]],[1833.536937,1320.787434],""],"R24-05760":["Bayarfort","Bayarfort Metro",[["Pinebeck","#b02051",[["Brentness","05:05","00:45"],["West Pinebeck","05:05","00:45"]]],["Greengate","#4445ae",[["East Ridgewell","05:09","00:49"],["Timbermoor","05:11","00:51"]]]],[1842.0516,1307.03963],""],"L25-31802-04":["Bayarfort","Bayarfort Metro",[["Pinebeck","#b02051",[["West Pinebeck","04:52","00:32"]]]],[1858.631848,1306.129744],""],"L25-31807-02":["Bayarfort","Bayarfort Metro",[["Greengate","#4445ae",[["East Ridgewell","04:54","00:34"]]]],[1831.807277,1289.416589],""],"M25-17182-01":["Bayarfort","Bayarfort Metro",[["Greengate","#4445ae",[["East Ridgewell","05:12","00:52"],["Timbermoor","05:07","00:47"]]]],[1845.887298,1310.094006],""],"M25-17194-03":["Bayarfort","Bayarfort Metro",[["Greengate","#4445ae",[["East Ridgewell","05:24","01:04"],["Timbermoor","04:56","00:36"]]]],[1848.762942,1324.701424],""],"M25-17178-04":["Bayarfort","Bayarfort Metro",[["Linworth","#bf5400",[["Lower Willowwell","05:00","00:10"]]]],[1821.955205,1309.587444],""],"L25-31800-04":["Bayarfort","Bayarfort Metro",[["Linworth","#bf5400",[["Lower Willowwell","05:20","00:30"],["Moorden","05:06","00:16"]]]],[1844.435164,1291.354632],""],"L25-31800-01":["Bayarfort","Bayarfort Metro",[["Linworth","#bf5400",[["Moorden","05:00","00:10"]]]],[1853.926264,1287.875279],""],"L25-31801-04":["Bayarfort","Bayarfort Metro",[["Cotterbeck","#128243",[["East Highmill","05:12","00:22"],["Great Broomby","05:30","00:40"]]]],[1837.891054,1331.311546],""],"L25-31804-03":["Bayarfort","Bayarfort Metro",[["Cotterbeck","#128243",[["East Highmill","05:20","00:30"],["Great Broomby","05:23","00:33"]]]],[1838.977334,1319.182131],""],"M25-17178-01":["Bayarfort","Bayarfort Metro",[["Cotterbeck","#128243",[["East Highmill","05:32","00:42"],["Great Broomby","05:11","00:21"]]],["Threeshaw","#0853a1",[["Brentness North","05:11","00:21"],["Marshstoke North","05:19","00:29"]]]],[1837.044166,1305.24511],""],"M25-17190-01":["Bayarfort","Bayarfort Metro",[["Cotterbeck","#128243",[["East Highmill","05:36","00:46"],["Great Broomby","05:07","00:17"]]]],[1834.512358,1301.000034],""],"M25-17194-05":["Bayarfort","Bayarfort Metro",[["Greengate","#4445ae",[["East Ridgewell","05:15","00:55"],["Timbermoor","05:04","00:44"]]]],[1847.153574,1313.215519],""],"M25-17194-02":["Bayarfort","Bayarfort Metro",[["Greengate","#4445ae",[["East Ridgewell","05:20","01:00"],["Timbermoor","04:59","00:39"]]]],[1848.137761,1319.691673],""],"M25-17469-02":["Yenchia","Yenchia Metro",[["1","#b02051",[["Jingshi","04:57","00:37"],["Kanglin North","05:29","01:09"]]]],[1997.731732,587.307492],""],"R24-05771":["Yenchia","Yenchia Metro",[["1","#b02051",[["Jingshi","05:04","00:44"],["Kanglin North","05:22","01:02"]]],["3","#bf5400",[["Heli","05:09","00:19"],["Linfu","05:36","00:46"]]],["5","#0853a1",[["Meiyinfang South","05:16","00:26"],["Jinhe North","05:21","00:31"]]]],[2005.192687,582.889694],""],"L25-32903-07":["Yenchia","Yenchia Metro",[["1","#b02051",[["Jingshi","05:23","01:03"],["Kanglin North","05:02","00:42"]]],["4","#128243",[["Changchi","05:12","00:02"]]]],[2002.97335,560.463076],""],"L25-32903-04":["Yenchia","Yenchia Metro",[["1","#b02051",[["Kanglin North","04:52","00:32"]]]],[1992.658063,548.918327],""],"M25-17470-01":["Yenchia","Yenchia Metro",[["2","#4445ae",[["Yaobaomen South","05:09","00:19"],["Yinshinpu","05:56","01:06"]]]],[1978.035095,576.050229],""],"L25-32903-08":["Yenchia","Yenchia Metro",[["2","#4445ae",[["Yaobaomen South","05:31","00:41"],["Yinshinpu","05:34","00:44"]]]],[2006.152722,564.541294],""],"L25-32903-10":["Yenchia","Yenchia Metro",[["2","#4445ae",[["Yaobaomen South","05:39","00:49"],["Yinshinpu","05:27","00:37"]]],["3","#bf5400",[["Heli","05:00","00:10"]]]],[2012.722234,572.503267],""],"L25-32905-02":["Yenchia","Yenchia Metro",[["3","#bf5400",[["Heli","05:14","00:24"],["Linfu","05:30","00:40"]]]],[1997.728767,581.230706],""],"L25-32903-02":["Yenchia","Yenchia Metro",[["3","#bf5400",[["Heli","05:39","00:49"],["Linfu","05:05","00:15"]]]],[1983.785721,549.069296],""],"L25-32902-08":["Yenchia","Yenchia Metro",[["3","#bf5400",[["Linfu","05:00","00:10"]]]],[1987.749206,541.581442],""],"L25-32902-03":["Yenchia","Yenchia Metro",[["4","#128243",[["Yunli","05:12","00:02"]]]],[1974.074564,563.730827],""],"L25-32903-06":["Yenchia","Yenchia Metro",[["4","#128243",[["Yunli","05:30","00:20"],["Changchi","05:15","00:05"]]]],[1999.755382,556.415368],""],"L25-32903-05":["Yenchia","Yenchia Metro",[["1","#b02051",[["Jingshi","05:31","01:11"],["Kanglin North","04:55","00:35"]]]],[1996.471694,552.391818],""],"L25-31008-01":["Havenbolme","Havenbolme U-Bahn",[["U1","#b02051",[["Auenfels Süd","05:05","00:15"],["Blankenbüttel Süd","05:38","00:48"]]]],[728.985998,1968.05951],""],"R24-05750":["Havenbolme","Havenbolme U-Bahn",[["U1","#b02051",[["Auenfels Süd","05:19","00:29"],["Blankenbüttel Süd","05:24","00:34"]]],["U2","#4445ae",[["Ostwerder","05:12","00:52"],["Auenfels","05:08","00:48"]]]],[730.43056,1950.57778],""],"L25-31002-05":["Havenbolme","Havenbolme U-Bahn",[["U1","#b02051",[["Auenfels Süd","05:32","00:42"],["Blankenbüttel Süd","05:11","00:21"]]]],[715.997953,1943.538631],""],"M25-16979-04":["Havenbolme","Havenbolme U-Bahn",[["U2","#4445ae",[["Ostwerder","04:54","00:34"]]]],[707.357667,1954.881088],""],"L25-31004-02":["Havenbolme","Havenbolme U-Bahn",[["U2","#4445ae",[["Ostwerder","05:16","00:56"],["Auenfels","05:04","00:44"]]],["U4","#128243",[["Akenburg","05:13","00:23"],["Tannhof","05:17","00:27"]]]],[735.085248,1952.311647],""],"L25-31000-04":["Havenbolme","Havenbolme U-Bahn",[["U2","#4445ae",[["Auenfels","04:54","00:34"]]]],[749.33999,1950.76741],""],"L25-31006-01":["Havenbolme","Havenbolme U-Bahn",[["U3","#bf5400",[["Sandwald","05:09","00:19"],["Königleben Nord","05:32","00:42"]]]],[729.886814,1936.530922],""],"M25-16981-04":["Havenbolme","Havenbolme U-Bahn",[["U3","#bf5400",[["Sandwald","05:20","00:30"],["Königleben Nord","05:20","00:30"]]]],[725.525366,1951.129557],""],"L25-31004-04":["Havenbolme","Havenbolme U-Bahn",[["U3","#bf5400",[["Sandwald","05:34","00:44"],["Königleben Nord","05:07","00:17"]]]],[737.571645,1962.527544],""],"L25-31004-01":["Havenbolme","Havenbolme U-Bahn",[["U3","#bf5400",[["Königleben Nord","05:00","00:10"]]]],[737.277613,1973.068367],""],"M25-16981-07":["Havenbolme","Havenbolme U-Bahn",[["U4","#128243",[["Akenburg","05:02","00:12"]]]],[740.132339,1939.738095],""],"M25-16981-05":["Havenbolme","Havenbolme U-Bahn",[["U4","#128243",[["Akenburg","05:09","00:19"],["Tannhof","05:20","00:30"]]]],[734.486812,1947.83227],""],"L25-31004-03":["Havenbolme","Havenbolme U-Bahn",[["U4","#128243",[["Akenburg","05:17","00:27"],["Tannhof","05:13","00:23"]]]],[736.796574,1957.29808],""],"L25-31005-01":["Havenbolme","Havenbolme U-Bahn",[["U4","#128243",[["Tannhof","05:02","00:12"]]]],[749.254376,1965.35706],""],"M25-16981-01":["Havenbolme","Havenbolme U-Bahn",[["U2","#4445ae",[["Ostwerder","04:57","00:37"],["Auenfels","05:23","01:03"]]]],[711.352569,1951.947466],""],"L25-31004-05":["Havenbolme","Havenbolme U-Bahn",[["U3","#bf5400",[["Sandwald","05:37","00:47"],["Königleben Nord","05:03","00:13"]]]],[737.815915,1967.814858],""],"L25-31006-03":["Havenbolme","Havenbolme U-Bahn",[["U4","#128243",[["Akenburg","05:07","00:17"],["Tannhof","05:23","00:33"]]]],[735.809447,1945.103335],""],"M25-16981-06":["Havenbolme","Havenbolme U-Bahn",[["U4","#128243",[["Akenburg","05:05","00:15"],["Tannhof","05:24","00:34"]]]],[737.004774,1943.533488],""]},[["#b02051",[[1356.472996,966.331658],[1355.42117,965.128292],[1355.026109,964.632268],[1354.707639,964.19558],[1354.412647,963.745468],[1354.166806,963.318816],[1353.948132,962.87663],[1353.760036,962.417157],[1353.604265,961.941835],[1353.472014,961.4093],[1353.379936,960.866565],[1353.32891,960.318169],[1353.319814,959.76865],[1353.349059,959.267814],[1353.414952,958.773344],[1353.52885,958.244787],[1353.712012,957.642878],[1353.941012,957.055278],[1354.247645,956.399137],[1354.611948,955.717341],[1355.187449,954.737322],[1357.830702,950.386833],[1358.428679,949.423357],[1358.832348,948.811927],[1359.165907,948.357317],[1359.490354,947.96889],[1359.805695,947.643144],[1360.147809,947.343521],[1360.516029,947.076058],[1360.862874,946.871125],[1361.225951,946.702342],[1361.603185,946.574762],[1362.041917,946.486782],[1362.442376,946.462999],[1362.902412,946.49307],[1363.422849,946.581163],[1363.950205,946.708619],[1365.173311,947.048763],[1365.755688,947.186317],[1366.492569,947.327917],[1368.433546,947.65451],[1369.85757,947.966871],[1371.333326,948.345932],[1376.497605,949.729963],[1378.391701,950.210432],[1379.506315,950.437741],[1379.986553,950.507487],[1380.468443,950.55471],[1381.005883,950.576322],[1381.653041,950.564285],[1383.704739,950.417754],[1384.724582,950.301422],[1386.058237,950.04697],[1386.594064,949.969916],[1387.196109,949.921593],[1388.592537,949.859665],[1406.985456,949.855234],[1407.255026,949.87372],[1407.518836,949.931801],[1407.772459,950.021571],[1408.014434,950.136329],[1408.290581,950.299885],[1408.809408,950.689295],[1409.880499,951.654027],[1410.429177,952.093934],[1410.736664,952.301473],[1411.05577,952.485771],[1411.389378,952.646691],[1411.738718,952.785085],[1412.573552,953.038582],[1414.754108,953.594141],[1415.409842,953.743557],[1415.997441,953.84878],[1417.747205,954.112018],[1419.458182,954.471464],[1419.879881,954.522831],[1420.259532,954.536462],[1420.857633,954.497377],[1421.502099,954.376543],[1422.069628,954.200068],[1422.646288,953.942778],[1423.223987,953.603059],[1424.442058,952.771639],[1425.763154,951.934173],[1426.205574,951.606486],[1426.561975,951.282644],[1426.86505,950.923818],[1427.11685,950.532286],[1427.346313,950.066253],[1427.533546,949.575629],[1427.718111,948.966131],[1427.912456,948.190861],[1428.092046,947.356314],[1428.32345,946.14934]],[[1356.472996,966.331658,"Pei-U1-01",false],[1355.217575,964.877684,"Pei-U1-02",false],[1354.056304,963.10467,"Pei-U1-03",false],[1353.397161,960.989501,"Pei-U1-04",false],[1353.43274,958.674715,"Pei-West",true],[1354.192527,956.509925,"Pei-U1-06",false],[1355.430518,954.337284,"Pei-U1-07",false],[1356.735442,952.203158,"26068-316",false],[1358.24086,949.722211,"26068-315",false],[1359.870483,947.582293,"26068-314",false],[1362.198184,946.471179,"26068-093",true],[1365.26799,947.073053,"26068-094",false],[1368.350672,947.638878,"26068-095",false],[1371.441733,948.374733,"26068-096",false],[1374.499177,949.195909,"26068-097",false],[1377.565742,950.006725,"26068-098",true],[1380.682448,950.567364,"26068-001",true],[1382.898936,950.480624,"26068-099",false],[1385.105329,950.236159,"26068-050",true],[1387.196109,949.921593,"26068-100",false],[1389.307463,949.855234,"26068-101",false],[1391.419621,949.855234,"26068-102",false],[1393.531779,949.855234,"26068-049",true],[1395.327903,949.855234,"26068-103",false],[1397.124026,949.855234,"26068-002",true],[1399.83182,949.855234,"26068-104",false],[1402.539613,949.855234,"26068-048",true],[1404.955124,949.855234,"26068-105",false],[1407.367902,949.893935,"26068-106",false],[1409.378219,951.198732,"26068-107",false],[1411.312785,952.612497,"26068-003",true],[1413.504948,953.270165,"26068-108",false],[1415.62805,953.785912,"26068-109",false],[1417.998589,954.159617,"26068-078",true],[1419.879881,954.522831,"26068-004",true],[1422.385435,954.069889,"26068-110",false],[1424.484248,952.744068,"26068-111",false],[1426.613034,951.228964,"26068-046",false],[1427.755465,948.827066,"26068-288",false],[1428.32345,946.14934,"26068-289",false]]],["#4445ae",[[1399.597193,908.513621],[1400.085479,914.008885],[1400.320219,918.005309],[1400.406953,919.19068],[1401.01328,924.845922],[1401.382583,927.801239],[1401.544625,928.815671],[1401.659666,929.342626],[1401.79693,929.864841],[1402.379765,931.781124],[1402.483441,932.256694],[1402.530577,932.632345],[1402.542527,955.628467],[1402.592945,956.275705],[1402.773755,957.834147],[1403.698556,963.987259],[1403.916313,965.7052],[1404.067382,967.213698],[1404.149755,968.448083],[1404.171721,969.525041],[1404.137054,970.455201],[1403.987564,972.282607],[1403.98351,972.760727],[1404.018893,973.219258],[1404.070587,973.511211],[1404.133998,973.74466],[1404.218159,973.968114],[1404.347279,974.22251],[1404.504511,974.462519],[1404.686884,974.688879],[1404.891429,974.902327],[1405.154123,975.136017],[1405.739048,975.558376],[1406.465991,975.977923],[1407.32452,976.390263],[1408.504611,976.887716]],[[1399.597193,908.513621,"26068-005",true],[1399.861677,911.517131,"26068-052",true],[1400.070595,913.816818,"26068-112",false],[1400.217572,916.126288,"26068-054",true],[1400.402783,919.142145,"26068-113",false],[1400.722492,922.158782,"26068-055",true],[1400.96837,924.468897,"26068-114",false],[1401.256107,926.773997,"26068-115",false],[1401.597514,929.071795,"26068-006",true],[1402.181776,931.10434,"26068-116",false],[1402.539207,932.818211,"26068-117",false],[1402.539613,934.755076,"26068-056",true],[1402.539613,937.340406,"26068-118",false],[1402.539613,939.925735,"26068-051",true],[1402.539613,942.655522,"26068-119",false],[1402.539613,945.385309,"26068-007",true],[1402.539613,947.620272,"26068-120",false],[1402.539613,949.855234,"26068-048",true],[1402.539613,952.196141,"26068-121",false],[1402.539613,954.537047,"26068-122",false],[1402.658816,956.872187,"26068-008",true],[1402.947602,959.03654,"26068-123",false],[1403.279207,961.194557,"26068-124",false],[1403.608567,963.353051,"26068-125",false],[1403.894557,965.517302,"26068-126",false],[1404.104521,967.690115,"26068-009",true],[1404.133687,970.503464,"26068-053",true],[1404.186443,973.891659,"26068-127",false],[1405.989965,975.713012,"26068-305",false],[1408.504611,976.887716,"26068-306",false]]],["#bf5400",[[1348.953205,933.75131],[1349.201021,934.800374],[1349.322586,935.170911],[1349.468757,935.504885],[1349.646424,935.79206],[1349.829002,935.993201],[1350.044119,936.14599],[1350.25099,936.23232],[1350.579636,936.295791],[1350.944952,936.306497],[1351.394749,936.274319],[1352.634615,936.132192],[1353.034399,936.118307],[1353.475252,936.134601],[1354.218448,936.221616],[1355.363943,936.41474],[1356.90953,936.641357],[1357.653707,936.783472],[1358.280002,936.947885],[1358.946615,937.167397],[1361.732739,938.23186],[1365.121582,939.465002],[1366.478888,939.915452],[1367.89177,940.312313],[1369.448076,940.684659],[1370.674961,940.928082],[1371.736529,941.075532],[1372.66749,941.141018],[1373.684182,941.15122],[1374.844526,941.112256],[1376.492993,941.012565],[1378.824727,940.833366],[1381.158368,940.623591],[1386.443746,940.05707],[1387.414363,939.980709],[1388.278488,939.936645],[1406.990525,939.925735],[1407.368611,939.90948],[1407.690176,939.867929],[1408.058664,939.784861],[1408.466903,939.645707],[1408.859579,939.466504],[1409.283049,939.227887],[1409.776887,938.899896],[1410.333423,938.479835],[1410.865841,938.032594],[1411.337555,937.595783],[1412.117762,936.776499],[1413.025846,935.702878],[1413.928499,934.556458],[1415.555592,932.389601],[1416.412479,931.349704],[1416.960345,930.75939],[1417.65117,930.073511],[1418.577009,929.204429],[1419.451875,928.42822],[1420.086458,927.900001],[1420.723928,927.404006],[1423.510535,925.384488],[1432.756923,918.400363]],[[1348.953205,933.75131,"26068-307",false],[1350.099183,936.173862,"26068-047",false],[1352.708836,936.127436,"26068-128",false],[1355.267732,936.399404,"26068-129",true],[1357.814293,936.821169,"26068-010",true],[1360.596513,937.805685,"26068-130",false],[1363.367151,938.822676,"26068-131",false],[1366.147713,939.812147,"26068-061",true],[1369.267208,940.644381,"26068-132",false],[1372.214225,941.116941,"26068-133",false],[1375.356609,941.084833,"26068-058",true],[1377.886956,940.909237,"26068-134",false],[1380.207383,940.712536,"26068-011",true],[1382.943653,940.44108,"26068-135",false],[1385.676338,940.13363,"26068-063",true],[1387.124202,940.000834,"26068-057",true],[1389.258731,939.925735,"26068-136",false],[1391.395255,939.925735,"26068-137",false],[1393.531779,939.925735,"26068-060",true],[1395.959512,939.925735,"26068-012",true],[1398.152879,939.925735,"26068-138",false],[1400.346246,939.925735,"26068-139",false],[1402.539613,939.925735,"26068-051",true],[1404.859041,939.925735,"26068-140",false],[1407.178409,939.921792,"26068-141",false],[1409.345488,939.188911,"26068-142",false],[1411.153118,937.771502,"26068-143",false],[1412.721453,936.072846,"26068-144",false],[1414.158199,934.25337,"26068-062",true],[1416.459658,931.29661,"26068-059",true],[1417.885176,929.849878,"26068-013",true],[1420.288751,927.738784,"26068-145",false],[1422.759956,925.938022,"26068-146",false],[1425.263993,924.05195,"26068-147",false],[1428.484473,921.630483,"26068-148",false],[1430.26474,920.291444,"26068-149",false],[1432.756923,918.400363,"26068-014",true]]],["#128243",[[1346.001001,958.449511],[1350.88125,958.613356],[1354.342305,958.688112],[1355.261069,958.685525],[1356.039625,958.661194],[1356.722426,958.616259],[1357.399348,958.543751],[1358.024167,958.446493],[1358.596947,958.326721],[1359.161328,958.175018],[1359.673773,958.003637],[1360.177042,957.799357],[1360.629498,957.580936],[1362.152165,956.709384],[1362.797543,956.386321],[1363.126131,956.255684],[1363.460355,956.152915],[1363.792133,956.084867],[1364.106266,956.053109],[1364.549771,956.054878],[1364.999318,956.101814],[1365.496153,956.195078],[1366.079585,956.345932],[1367.167373,956.693009],[1368.467981,957.139006],[1369.30493,957.451864],[1370.574384,957.958939],[1371.130859,958.159442],[1371.780964,958.34233],[1372.295359,958.421869],[1372.63516,958.427283],[1373.004033,958.383667],[1373.355702,958.292488],[1373.693893,958.159554],[1374.062883,957.967324],[1374.46484,957.710432],[1374.944339,957.356489],[1375.377587,956.995779],[1375.832397,956.567265],[1376.257093,956.106911],[1376.614319,955.661777],[1377.387149,954.607324],[1377.750059,954.142745],[1378.17739,953.643456],[1379.292482,952.40248],[1379.854808,951.725828],[1380.469159,950.891305],[1381.390731,949.416652],[1381.821911,948.826521],[1382.246046,948.393655],[1383.30323,947.4989],[1383.570283,947.226174],[1383.819807,946.923643],[1384.283876,946.240458],[1385.057185,944.927054],[1385.84828,943.650615],[1386.170096,943.086972],[1386.413045,942.602488],[1386.681718,941.95254],[1386.875455,941.333504],[1387.037127,940.59405],[1387.147654,939.790565],[1387.203267,939.08991],[1387.234895,938.279347],[1387.250203,934.926733],[1387.300488,933.250721],[1387.34507,932.603399],[1387.405089,932.066062],[1387.506511,931.426271],[1387.618103,930.90013],[1387.819172,930.175972],[1388.072049,929.464547],[1389.163091,926.979861],[1389.635619,925.953214],[1390.061771,925.084271],[1390.560887,924.129983],[1391.133285,923.089646],[1392.885221,920.030665],[1393.276989,919.382113],[1393.658466,918.795978],[1394.192906,918.061567],[1395.68773,916.203344],[1397.119867,914.31063],[1397.612091,913.713176],[1398.121711,913.163418],[1398.607743,912.687859],[1399.858665,911.520044],[1400.603471,910.766181],[1401.408219,909.889862],[1402.492533,908.652568]],[[1346.001001,958.449511,"Pei-U4-01",false],[1348.611751,958.541888,"Pei-U4-02",false],[1351.021999,958.617342,"Pei-U4-03",false],[1353.43274,958.674715,"Pei-West",true],[1355.836359,958.66999,"Pei-U4-05",false],[1358.223489,958.408372,"Pei-U4-06",false],[1360.496774,957.648642,"26068-304",true],[1362.433141,956.559752,"Pei-U4-08",false],[1364.7675,956.072594,"Pei-U4-09",false],[1366.82286,956.578865,"26068-296",false],[1369.487956,957.52394,"26068-295",true],[1372.334631,958.424649,"26068-294",false],[1374.592272,957.620764,"26068-150",false],[1376.254282,956.110197,"26068-151",false],[1377.636254,954.283591,"26068-152",false],[1379.233403,952.470153,"26068-153",true],[1380.682448,950.567364,"26068-001",true],[1381.942441,948.689888,"26068-154",false],[1383.570283,947.226174,"26068-155",false],[1384.928506,945.142486,"26068-066",true],[1385.681208,943.924146,"26068-064",false],[1386.527514,942.345007,"26068-317",true],[1387.124202,940.000834,"26068-057",true],[1387.240826,937.948516,"26068-156",false],[1387.243303,935.892109,"26068-065",true],[1387.295606,933.346693,"26068-157",false],[1387.634649,930.832431,"26068-015",true],[1388.592183,928.260976,"26068-158",false],[1389.803643,925.603417,"26068-159",false],[1392.355364,920.949383,"26068-160",false],[1393.788798,918.607935,"26068-016",true],[1395.717687,916.164903,"26068-161",false],[1397.700943,913.612221,"26068-162",false],[1399.861677,911.517131,"26068-052",true],[1402.492533,908.652568,"26068-017",true]]],["#0853a1",[[1376.14149,915.348103],[1376.40897,918.853914],[1376.830224,923.596182],[1376.990147,925.699409],[1377.078971,927.317777],[1377.195988,930.185188],[1377.217023,931.052923],[1377.209643,931.756384],[1377.181289,932.295626],[1377.127513,932.832551],[1377.045072,933.366633],[1376.938558,933.897712],[1376.679589,934.950595],[1375.737632,938.450705],[1375.515524,939.411834],[1375.432402,939.89254],[1375.380999,940.318381],[1375.355364,940.741822],[1375.357545,941.109586],[1375.403882,941.629834],[1375.50873,942.196609],[1375.662663,942.759769],[1375.877648,943.372567],[1376.17652,944.084663],[1376.557879,944.883791],[1377.031109,945.794829],[1377.452833,946.52878],[1377.925779,947.240605],[1378.530505,948.02378],[1380.096964,949.929233],[1380.490207,950.368765],[1380.868963,950.748994],[1381.43692,951.247237],[1382.083009,951.740347],[1382.709002,952.167883],[1384.251981,953.165406],[1385.043678,953.728356],[1385.713707,954.27851],[1386.36974,954.931664],[1387.107756,955.79918],[1387.962141,956.915866],[1388.560166,957.749652],[1390.779899,960.944251],[1391.32183,961.686253],[1391.852385,962.369616],[1392.582592,963.239061],[1393.279254,963.992979],[1393.939574,964.631731],[1394.600343,965.193637],[1395.650325,965.969278],[1397.136511,966.947013],[1398.461959,967.749066],[1399.752424,968.450384],[1400.837972,968.990389],[1402.170742,969.616419],[1409.448123,972.908022],[1410.667973,973.490612],[1412.167225,974.241722]],[[1376.14149,915.348103,"26068-018",true],[1376.47657,919.656521,"26068-070",true],[1376.64778,921.554119,"26068-163",false],[1377.023266,926.236654,"26068-164",false],[1377.170296,929.534124,"26068-165",false],[1377.127313,932.834122,"26068-019",true],[1376.584166,935.308523,"26068-166",false],[1375.925741,937.745121,"26068-067",true],[1375.356609,941.084833,"26068-058",true],[1375.809544,943.191449,"26068-167",false],[1376.74043,945.243266,"26068-168",false],[1377.841302,947.121869,"26068-169",false],[1379.243357,948.890137,"26068-170",false],[1380.682448,950.567364,"26068-001",true],[1382.149914,951.787986,"26068-079",true],[1383.967155,952.976719,"26068-171",false],[1385.706617,954.272101,"26068-020",true],[1387.491536,956.289756,"26068-172",false],[1389.055236,958.467481,"26068-068",true],[1390.15723,960.058262,"26068-173",false],[1391.281895,961.633009,"26068-069",true],[1392.658473,963.324832,"26068-174",false],[1394.201915,964.863802,"26068-021",true],[1396.523147,966.553049,"26068-175",false],[1398.947414,968.022294,"26068-176",false],[1401.543606,969.32555,"26068-177",false],[1404.133687,970.503464,"26068-053",true],[1407.341314,971.946949,"26068-178",false],[1410.535339,973.425782,"26068-080",true],[1412.167225,974.241722,"26068-022",true]]],["#9a389b",[[1367.173432,930.588766],[1372.732465,935.324292],[1374.078923,936.415046],[1375.205821,937.25718],[1375.875825,937.712726],[1376.562751,938.141478],[1379.472457,939.822211],[1380.570102,940.393427],[1381.745961,940.899428],[1382.955014,941.350152],[1384.090264,941.737053],[1384.980153,941.9997],[1385.823858,942.201338],[1387.682017,942.561417],[1391.734214,943.256753],[1393.800513,943.682124],[1394.336583,943.75396],[1395.521985,943.859567],[1396.056586,943.941371],[1398.070419,944.353882],[1402.603714,945.399703],[1405.831386,946.0859],[1406.616695,946.29007],[1407.185146,946.465692],[1407.638795,946.641474],[1408.865771,947.163158],[1410.120245,947.650039],[1410.84463,947.899749],[1411.423178,948.040006],[1411.796572,948.088417],[1412.17319,948.108353],[1412.606387,948.101748],[1413.09564,948.06447],[1414.395833,947.877599],[1415.991586,947.582322],[1417.463289,947.252308],[1418.925658,946.863426],[1420.320693,946.432019],[1421.695945,945.944854],[1422.750895,945.52701],[1423.84227,945.054539],[1425.067645,944.483928],[1426.376661,943.839175],[1427.769325,943.11598],[1430.150572,941.826839],[1432.244036,940.735441],[1432.955765,940.319071],[1434.091934,939.575964],[1434.616177,939.265802],[1434.904314,939.1221],[1435.194491,939.00328],[1435.438147,938.927167],[1435.683716,938.875209],[1435.980913,938.847604],[1436.279685,938.855864],[1436.578567,938.896775],[1436.92545,938.981481],[1437.268168,939.101146],[1437.604396,939.250665],[1437.931809,939.424933],[1438.292233,939.647859],[1438.844766,940.050056],[1439.405939,940.524941],[1442.379359,943.316318]],[[1367.173432,930.588766,"26068-023",true],[1369.183255,932.300938,"26068-179",false],[1371.187736,934.019348,"26068-180",false],[1373.209333,935.71752,"26068-071",true],[1375.925741,937.745121,"26068-067",true],[1378.155002,939.06424,"26068-181",false],[1380.420244,940.321303,"26068-081",true],[1382.779132,941.286914,"26068-322",false],[1385.2542,942.070479,"26068-318",true],[1386.527514,942.345007,"26068-317",true],[1388.863969,942.764498,"26068-323",false],[1391.204605,943.160488,"26068-324",false],[1393.531779,943.627865,"26068-032",true],[1396.297716,943.988416,"26068-321",true],[1398.385025,944.423474,"26068-325",false],[1400.462625,944.903057,"26068-326",false],[1402.539613,945.385309,"26068-007",true],[1404.734035,945.841952,"26068-327",false],[1406.910304,946.375613,"26068-082",true],[1409.024822,947.226953,"26068-328",false],[1411.20164,947.995644,"26068-024",true],[1414.099181,947.926155,"26068-072",true],[1416.986554,947.365753,"26068-182",false],[1419.823391,946.592849,"26068-183",false],[1422.588725,945.593822,"26068-184",false],[1425.270977,944.385942,"26068-185",false],[1427.893452,943.049598,"26068-186",false],[1430.484339,941.651775,"26068-187",false],[1433.071232,940.246486,"26068-188",false],[1435.676779,938.876313,"26068-025",true],[1438.214336,939.596982,"26068-290",false],[1440.318027,941.381009,"26068-291",false],[1442.379359,943.316318,"26068-292",false]]],["#98671d",[[1418.56126,925.364061],[1416.947459,929.956884],[1414.255569,937.28697],[1413.930269,938.213935],[1413.665898,939.052132],[1413.059407,941.110182],[1412.320225,943.336395],[1411.473589,946.597823],[1411.328124,947.227162],[1411.225887,947.807931],[1411.173361,948.289727],[1411.150183,948.831572],[1411.163444,949.430698],[1411.212519,950.027625],[1411.488308,951.835752],[1411.555426,952.536072],[1411.560601,952.976453],[1411.535672,953.362393],[1411.478792,953.741573],[1411.401384,954.055898],[1411.294701,954.355706],[1411.156141,954.636576],[1410.989586,954.88542],[1410.810478,955.088793],[1410.575125,955.300873],[1410.316146,955.494041],[1409.948161,955.730148],[1409.52116,955.975662],[1408.995731,956.251722],[1408.608362,956.432932],[1408.161388,956.612446],[1407.702375,956.764262],[1407.234146,956.889102],[1406.65387,957.011627],[1406.014255,957.122235],[1405.316016,957.219116],[1404.346141,957.313114],[1403.30012,957.371916],[1398.347946,957.483525],[1397.213634,957.533196],[1396.297142,957.601881],[1395.652389,957.673705],[1392.705202,958.068759],[1385.6063,958.828559],[1382.597227,959.173344],[1380.558118,959.432836],[1379.006415,959.667492],[1377.995331,959.850105],[1377.096328,960.03904],[1376.151024,960.267568],[1375.002015,960.576095],[1370.020425,962.005127],[1369.196605,962.291193],[1367.911143,962.818913],[1367.343784,963.020576],[1366.825644,963.148494],[1366.35664,963.197645],[1366.04256,963.187398],[1365.729536,963.142797],[1365.420467,963.066546],[1365.068756,962.941192],[1364.778209,962.805643],[1364.456053,962.618516],[1364.156392,962.404264],[1363.883834,962.167182],[1363.577991,961.835344],[1363.313107,961.478908],[1362.453974,960.051427],[1362.025288,959.4334],[1361.424997,958.690285],[1360.496774,957.648642]],[[1418.56126,925.364061,"26068-026",true],[1417.525382,928.335596,"26068-189",false],[1416.459658,931.29661,"26068-059",true],[1415.561779,933.725594,"26068-190",false],[1414.675419,936.158758,"26068-191",false],[1413.805532,938.59786,"26068-074",true],[1413.040621,941.169827,"26068-192",false],[1412.344681,943.253734,"26068-193",false],[1411.73029,945.614122,"26068-194",false],[1411.20164,947.995644,"26068-024",true],[1411.247976,950.315969,"26068-195",false],[1411.558251,952.601526,"26068-083",true],[1410.989586,954.88542,"26068-027",true],[1409.241775,956.125907,"26068-196",false],[1407.23827,956.888126,"26068-197",false],[1405.101179,957.243934,"26068-198",false],[1403.30012,957.371916,"26068-199",false],[1400.773864,957.433317,"26068-084",true],[1398.169753,957.489581,"26068-200",false],[1395.573499,957.684024,"26068-028",true],[1393.104659,958.021282,"26068-073",true],[1391.083954,958.240398,"26068-201",false],[1389.055236,958.467481,"26068-068",true],[1386.418534,958.741732,"26068-202",false],[1383.783913,959.034442,"26068-203",false],[1381.152316,959.353183,"26068-085",true],[1377.18207,960.019787,"26068-029",true],[1374.440553,960.734368,"26068-204",false],[1371.716459,961.513557,"26068-086",true],[1369.016744,962.361049,"26068-205",false],[1366.313886,963.198366,"26068-030",true],[1363.839744,962.12414,"26068-302",false],[1362.379677,959.935898,"26068-303",false],[1360.496774,957.648642,"26068-304",true]]],["#137791",[[1378.731703,963.745254],[1379.42179,964.452547],[1380.005159,964.976553],[1380.637856,965.445636],[1381.271475,965.822055],[1381.905809,966.1122],[1382.231798,966.22546],[1382.559031,966.311742],[1382.884032,966.366719],[1383.150653,966.385498],[1383.411297,966.377029],[1383.664514,966.339874],[1384.103571,966.208672],[1384.618056,965.959096],[1385.072744,965.673496],[1386.114422,964.944614],[1386.676084,964.592244],[1387.44448,964.160545],[1389.202348,963.234665],[1390.003578,962.757127],[1390.528044,962.378971],[1390.963582,961.990677],[1391.311491,961.595037],[1391.637494,961.110351],[1391.922296,960.589431],[1392.677651,959.08003],[1392.997478,958.341747],[1393.159766,957.83078],[1393.312519,957.20116],[1393.444729,956.509537],[1393.511369,955.97279],[1393.531779,955.432524],[1393.531544,932.825925],[1393.483832,932.233302],[1393.286039,931.058708],[1393.213954,930.521933],[1393.175075,929.983598],[1393.173488,929.500948],[1393.201476,929.021398],[1393.259161,928.54377],[1393.347469,928.067899],[1393.473985,927.541327],[1393.8256,926.391273],[1394.551243,924.333819],[1395.007303,923.180633],[1395.436695,922.252515],[1395.952877,921.304255],[1396.582988,920.29748],[1397.326252,919.244367],[1398.125424,918.235985],[1398.948384,917.310613],[1399.718158,916.555285],[1400.166702,916.167768],[1400.634468,915.803667],[1401.163228,915.429512],[1401.797344,915.014915],[1405.157844,912.940812],[1408.412091,911.008289],[1410.763018,909.567336]],[[1378.731703,963.745254,"26068-298",true],[1380.655923,965.457592,"26068-297",false],[1383.400417,966.377972,"26068-031",true],[1386.063203,964.978905,"26068-206",false],[1388.812296,963.444722,"26068-207",false],[1391.281895,961.633009,"26068-069",true],[1392.277842,959.870294,"26068-208",false],[1393.104659,958.021282,"26068-073",true],[1393.507895,956.012505,"26068-209",false],[1393.531779,953.960561,"26068-210",false],[1393.531779,951.907898,"26068-211",false],[1393.531779,949.855234,"26068-049",true],[1393.531779,947.779444,"26068-319",false],[1393.531779,945.703655,"26068-320",false],[1393.531779,943.627865,"26068-032",true],[1393.531779,941.7768,"26068-212",false],[1393.531779,939.925735,"26068-060",true],[1393.531779,937.340406,"26068-213",false],[1393.531779,934.755076,"26068-076",true],[1393.459066,932.06493,"26068-214",false],[1393.177371,929.396184,"26068-033",true],[1394.090994,925.623393,"26068-077",true],[1395.327681,922.473816,"26068-075",true],[1396.683641,920.147469,"26068-215",false],[1398.309364,918.019489,"26068-216",false],[1400.217572,916.126288,"26068-054",true],[1402.795648,914.396692,"26068-217",false],[1405.440203,912.770024,"26068-218",false],[1408.113146,911.187551,"26068-219",false],[1410.763018,909.567336,"26068-034",true]]],["#5a691c",[[1347.881632,949.170879],[1348.899448,948.365677],[1350.538985,946.955409],[1351.503235,946.172643],[1352.590488,945.368225],[1352.997177,945.101416],[1353.416506,944.85712],[1353.945794,944.58894],[1354.589548,944.30423],[1356.82303,943.431631],[1357.688479,943.119707],[1360.28833,942.252687],[1362.363068,941.470918],[1364.26532,940.694155],[1365.691436,940.041762],[1366.651565,939.544971],[1368.827061,938.341899],[1372.218447,936.33903],[1373.144332,935.759541],[1373.999047,935.191238],[1375.014778,934.479251],[1375.973936,933.772594],[1376.659098,933.240333],[1377.243841,932.758252],[1377.852002,932.222678],[1378.526093,931.596468],[1379.032466,931.104692],[1379.404327,930.710866],[1379.715442,930.338175],[1379.966515,929.988144],[1380.164773,929.667232],[1380.367576,929.28613],[1380.524875,928.942152],[1380.682412,928.539452],[1380.88132,927.921775],[1381.324252,926.304353],[1381.634989,925.271],[1381.967118,924.298324],[1382.239313,923.650642],[1382.389401,923.364227],[1382.560256,923.089239],[1382.753184,922.828898],[1382.930397,922.625824],[1383.16223,922.402029],[1383.370975,922.234651],[1383.593405,922.086826],[1383.876392,921.93499],[1384.224076,921.78925],[1384.637382,921.658092],[1385.112552,921.547063],[1385.592428,921.467369],[1386.129141,921.408923],[1386.721512,921.373074],[1387.314267,921.362954],[1387.959988,921.38036],[1388.978943,921.462613],[1390.102951,921.610377],[1391.490599,921.837411],[1393.886073,922.26405],[1394.955401,922.427537],[1395.976506,922.536134],[1396.839759,922.569764],[1397.865758,922.527667],[1399.155652,922.390837],[1400.652227,922.17081],[1402.085826,921.894366],[1404.511211,921.341602],[1406.811131,920.732133],[1408.934365,920.093502],[1409.804203,919.796067],[1410.717027,919.457943],[1412.725385,918.654198],[1414.660753,917.816048],[1417.06907,916.710165],[1422.063089,914.366731],[1423.886063,913.541515]],[[1347.881632,949.170879,"26068-313",false],[1349.955444,947.45606,"26068-312",false],[1352.042872,945.761969,"26068-311",false],[1354.355574,944.403669,"26068-035",true],[1357.324015,943.246832,"26068-220",false],[1360.307692,942.245825,"26068-221",true],[1363.262711,941.112004,"26068-222",false],[1366.147713,939.812147,"26068-061",true],[1368.535648,938.506209,"26068-223",false],[1370.862678,937.150038,"26068-224",false],[1373.209333,935.71752,"26068-071",true],[1375.209276,934.338838,"26068-225",false],[1377.138534,932.847463,"26068-088",true],[1379.813735,930.207685,"26068-036",true],[1381.142785,926.962371,"26068-226",false],[1381.852062,924.619179,"26068-227",false],[1383.460368,922.17172,"26068-037",true],[1386.34545,921.39276,"26068-228",false],[1389.353329,921.506458,"26068-229",false],[1392.34024,921.987889,"26068-230",false],[1395.327681,922.473816,"26068-075",true],[1398.03441,922.514002,"26068-231",false],[1400.722492,922.158782,"26068-055",true],[1403.530264,921.575574,"26068-232",false],[1406.310146,920.871734,"26068-233",false],[1409.058453,920.052695,"26068-038",true],[1411.521333,919.143434,"26068-234",false],[1413.94499,918.13365,"26068-087",true],[1416.438339,917.003193,"26068-235",false],[1418.917649,915.842187,"26068-236",false],[1421.395304,914.677643,"26068-237",false],[1423.886063,913.541515,"26068-039",true]]],["#8c4233",[[1397.281175,972.838495],[1396.625246,972.856712],[1396.164659,972.849773],[1395.782862,972.81767],[1395.428645,972.751725],[1395.109434,972.642828],[1394.869314,972.508395],[1394.665045,972.329974],[1394.499683,972.103792],[1394.349253,971.787575],[1394.23353,971.428318],[1393.927741,970.005806],[1393.72143,969.246522],[1392.622169,965.892903],[1392.275907,964.874681],[1391.94128,963.957523],[1391.62068,963.145838],[1391.316526,962.446792],[1390.857395,961.532953],[1390.391396,960.765458],[1387.574018,956.780077],[1387.093112,956.06321],[1386.693895,955.420805],[1386.323575,954.760118],[1386.022826,954.125587],[1385.796753,953.519109],[1385.589555,952.791588],[1385.345507,951.681933],[1385.136776,950.45723],[1384.991024,949.278328],[1384.901893,948.093173],[1384.874269,946.957387],[1384.900973,945.711601],[1384.987939,944.252698],[1385.113639,943.016221],[1385.295232,941.840534],[1385.566828,940.570833],[1385.983365,939.012689],[1386.421056,937.612786],[1386.717639,936.850278],[1387.034228,936.224713],[1387.233697,935.906136],[1387.423359,935.645246],[1387.632352,935.398533],[1387.82422,935.208521],[1388.079917,935.009249],[1388.316498,934.879043],[1388.57233,934.792974],[1388.839802,934.756477],[1407.601397,934.747791],[1408.573877,934.709559],[1409.652887,934.640039],[1412.82866,934.359424],[1415.638659,934.144122],[1416.936614,934.080602],[1418.015244,934.072056],[1418.713831,934.096448],[1419.40951,934.149992],[1420.047792,934.23007],[1420.62848,934.333236],[1421.255959,934.482397],[1421.875931,934.674095],[1422.386256,934.867056],[1423.7971,935.451539],[1424.199289,935.595143],[1424.602768,935.713323],[1425.056566,935.805264],[1425.468397,935.844595],[1425.880077,935.844238],[1426.345658,935.801232],[1426.813021,935.717899],[1427.333386,935.584052],[1427.853773,935.413366],[1428.424858,935.191194],[1429.505818,934.698981],[1432.077638,933.417587],[1433.075047,932.903493],[1433.967432,932.408902],[1439.522297,929.148455],[1440.432698,928.672852],[1441.222912,928.327564],[1441.832299,928.110426],[1442.453474,927.927162],[1443.083601,927.774971],[1443.773055,927.641896],[1444.841691,927.488063],[1448.921011,927.008901]],[[1397.281175,972.838495,"26068-293",false],[1394.652638,972.316173,"26068-040",true],[1393.964714,970.168225,"26068-238",false],[1393.30154,967.974941,"26068-239",false],[1392.612883,965.864775,"26068-240",false],[1391.85809,963.740335,"26068-241",false],[1390.672647,961.211534,"26068-242",false],[1389.524541,959.534348,"26068-243",false],[1388.408818,957.952248,"26068-244",false],[1386.925072,955.799136,"26068-245",false],[1386.026002,954.133081,"26068-089",true],[1385.454683,952.21212,"26068-246",false],[1385.105329,950.236159,"26068-050",true],[1384.885812,947.697309,"26068-247",false],[1384.928506,945.142486,"26068-066",true],[1385.2542,942.070479,"26068-318",true],[1385.676338,940.13363,"26068-063",true],[1386.305417,937.958292,"26068-248",false],[1387.243303,935.892109,"26068-065",true],[1389.045461,934.755076,"26068-249",false],[1391.28862,934.755076,"26068-250",false],[1393.531779,934.755076,"26068-076",true],[1395.105484,934.755076,"26068-090",true],[1397.583527,934.755076,"26068-251",false],[1400.06157,934.755076,"26068-252",false],[1402.539613,934.755076,"26068-056",true],[1404.867284,934.755076,"26068-253",false],[1407.194952,934.754246,"26068-254",false],[1409.519878,934.649912,"26068-255",false],[1412.195503,934.413561,"26068-256",false],[1414.158199,934.25337,"26068-062",true],[1418.63054,934.092104,"26068-091",true],[1421.911647,934.686618,"26068-257",false],[1425.056566,935.805264,"26068-041",true],[1430.673945,934.116164,"26068-258",false],[1433.300893,932.781843,"26068-259",false],[1435.851516,931.29428,"26068-260",false],[1438.397541,929.798862,"26068-261",false],[1441.005188,928.415304,"26068-042",true],[1443.583182,927.675359,"26068-299",false],[1446.249278,927.330054,"26068-300",false],[1448.921011,927.008901,"26068-301",false]]],["#54436b",[[1421.263711,978.96266],[1421.004041,977.479186],[1420.773421,976.364533],[1420.574557,975.566401],[1420.084894,973.807221],[1419.894029,973.009022],[1419.74771,972.160508],[1419.531797,970.312001],[1419.399065,969.467686],[1419.178307,968.464798],[1418.583943,966.101143],[1418.083902,964.281015],[1417.571307,962.634171],[1416.922711,960.742891],[1415.531688,956.831779],[1415.226131,955.916367],[1414.91447,954.81184],[1414.692399,953.763355],[1414.548045,952.872],[1414.423885,951.905026],[1414.212603,949.569057],[1414.056266,947.185231],[1413.805808,942.163728],[1413.756784,940.328944],[1413.76142,939.302045],[1413.816005,938.495029],[1413.987288,937.209957],[1414.041172,936.670365],[1414.058305,936.070925],[1414.022978,935.416964],[1413.961404,934.932973],[1413.859587,934.40805],[1413.724448,933.902883],[1413.575881,933.470405],[1413.401521,933.059883],[1413.198161,932.665447],[1412.962309,932.280579],[1412.657921,931.856334],[1412.416955,931.561746],[1412.153917,931.278051],[1411.911693,931.050415],[1411.654703,930.843133],[1411.383615,930.661905],[1411.147424,930.534896],[1410.902295,930.433232],[1410.648887,930.358118],[1410.122648,930.27046],[1408.658769,930.144894],[1406.149505,929.79825],[1403.400359,929.447155],[1402.365309,929.270843],[1401.955052,929.175531],[1401.572168,929.063466],[1401.094488,928.880062],[1399.766259,928.252533],[1397.434358,927.260236],[1394.597667,925.867364],[1392.831207,925.034154],[1391.83938,924.613497],[1390.628633,924.15521],[1386.785024,922.807192],[1383.655564,921.813328],[1382.882195,921.528741],[1380.92055,920.762848],[1379.842881,920.392585],[1379.025362,920.164345],[1378.099528,919.952629],[1377.208822,919.782124],[1375.519306,919.493508],[1374.805619,919.347243],[1374.062511,919.142903],[1373.415415,918.889953],[1373.090638,918.721851],[1372.786057,918.527702],[1372.503694,918.305688],[1372.242319,918.058333],[1371.99988,917.789264],[1371.743362,917.45982],[1371.477323,917.067695],[1371.230953,916.660225],[1370.665521,915.590184],[1370.152084,914.438702],[1369.679017,913.192857],[1369.074475,911.394369]],[[1421.263711,978.96266,"26068-043",true],[1420.65532,975.874991,"26068-262",false],[1419.847305,972.774856,"26068-263",false],[1419.440988,969.699209,"26068-264",false],[1419.061802,967.990615,"26068-265",false],[1417.882559,963.608769,"26068-266",false],[1416.882689,960.629077,"26068-267",false],[1415.828691,957.66606,"26068-268",false],[1414.880015,954.668949,"26068-044",true],[1414.477901,952.3536,"26068-269",false],[1414.260994,950.183773,"26068-270",false],[1414.099181,947.926155,"26068-072",true],[1413.972805,945.600658,"26068-271",false],[1413.851286,943.261253,"26068-272",false],[1413.761058,940.569626,"26068-273",false],[1413.805532,938.59786,"26068-074",true],[1414.045465,936.604479,"26068-274",false],[1413.622405,933.59586,"26068-275",false],[1412.739386,931.963746,"26068-276",false],[1410.938854,930.446456,"26068-277",false],[1409.141667,930.19745,"26068-278",false],[1406.263183,929.813445,"26068-279",false],[1403.9173,929.517205,"26068-280",false],[1401.597514,929.071795,"26068-006",true],[1399.934866,928.328399,"26068-281",false],[1397.808319,927.428557,"26068-282",false],[1395.947549,926.530441,"26068-283",false],[1394.090994,925.623393,"26068-077",true],[1392.364967,924.830213,"26068-284",false],[1388.895503,923.544406,"26068-285",false],[1386.236333,922.627223,"26068-286",false],[1383.578958,921.786453,"26068-092",true],[1380.044593,920.456037,"26068-287",false],[1376.47657,919.656521,"26068-070",true],[1372.7848,918.52681,"26068-045",true],[1371.117545,916.459914,"26068-308",false],[1369.981916,914.011822,"26068-309",false],[1369.074475,911.394369,"26068-310",false]]],["#29767d",[[1355.234373,929.623373],[1357.462066,930.6526],[1358.277447,931.067771],[1359.029881,931.485702],[1359.717566,931.908301],[1360.340171,932.335923],[1360.898604,932.767603],[1361.42688,933.231261],[1361.801472,933.601933],[1362.158292,933.991539],[1362.527243,934.432524],[1362.880522,934.890537],[1363.6508,935.997621],[1365.191587,938.422483],[1365.879936,939.443217],[1366.283166,939.991922],[1366.67599,940.489025],[1367.113987,941.005757],[1367.568875,941.506531],[1368.200222,942.150227],[1368.858137,942.767526],[1369.540641,943.359556],[1370.281572,943.955226],[1370.971512,944.472323],[1371.715926,944.995318],[1374.263036,946.662828],[1374.836095,947.089148],[1375.34204,947.517828],[1375.752813,947.916296],[1376.203803,948.402799],[1378.279309,950.829689],[1378.754818,951.455985],[1378.920026,951.720381],[1379.060724,951.989562],[1379.158392,952.224603],[1379.231891,952.464071],[1379.299121,952.915155],[1379.282321,953.42281],[1379.175264,953.987228],[1379.01082,954.517904],[1378.779828,955.0992],[1377.802617,957.150213],[1377.471902,957.936551],[1377.326708,958.368877],[1377.227429,958.755124],[1377.163527,959.138617],[1377.140818,959.477143],[1377.150401,959.771502],[1377.18207,960.019787],[1377.23761,960.272064],[1377.327652,960.561993],[1377.591622,961.180163],[1378.239421,962.416746],[1378.490933,962.958688],[1378.602028,963.253321],[1378.689657,963.550415],[1378.772555,964.066398],[1378.781897,964.371198],[1378.766547,964.678419],[1378.666357,965.343393],[1378.514261,965.969912],[1378.079698,967.4989],[1377.921135,968.258482],[1377.879608,968.612943],[1377.866256,968.964826],[1377.885425,969.313715],[1377.936009,969.65968],[1378.103205,970.301489],[1378.363234,970.978022],[1378.679797,971.648499],[1379.472155,973.188526],[1379.823309,973.980896],[1379.957533,974.358138],[1380.064192,974.737171],[1380.131785,975.075926],[1380.171667,975.416588],[1380.183941,975.887931],[1380.146265,976.405643],[1380.061357,976.926611],[1379.923297,977.494169],[1379.745035,978.064498],[1379.499735,978.7253],[1379.204413,979.432476],[1378.768212,980.406921]],[[1355.234373,929.623373,"Pei-U12-01",false],[1357.791462,930.816449,"Pei-U12-02",false],[1359.971275,932.07667,"Pei-U12-03",false],[1361.892817,933.698237,"Pei-U12-04",false],[1363.32727,935.516356,"Pei-U12-05",false],[1364.637205,937.549566,"Pei-U12-06",false],[1366.147713,939.812147,"26068-061",true],[1367.570549,941.50831,"Pei-U12-08",false],[1369.167808,943.041751,"Pei-U12-09",false],[1370.981979,944.479907,"Pei-U12-10",false],[1372.734544,945.662219,"Pei-U12-11",false],[1374.577267,946.890511,"Pei-U12-12",false],[1376.197005,948.395158,"Pei-U12-13",false],[1377.565742,950.006725,"26068-098",true],[1379.233403,952.470153,"26068-153",true],[1378.69494,955.291308,"Pei-U12-16",false],[1377.656478,957.478024,"Pei-U12-17",false],[1377.18207,960.019787,"26068-029",true],[1377.90961,961.792797,"Pei-U12-19",false],[1378.731703,963.745254,"26068-298",true],[1378.495799,966.037153,"Pei-U12-21",false],[1377.90331,968.386126,"Pei-U12-22",false],[1378.269061,970.753687,"Pei-U12-23",false],[1379.387612,973.017566,"Pei-U12-24",false],[1380.170479,975.402148,"Pei-U12-25",false],[1379.8049,977.885001,"Pei-U12-26",false],[1378.768212,980.406921,"Pei-U12-27",false]]],["#b73559",[[1352.419321,929.848578],[1353.073154,931.856241],[1353.612087,933.30526],[1353.876235,933.92799],[1354.161214,934.537657],[1354.44889,935.093075],[1354.760251,935.633641],[1355.303816,936.449063],[1355.916442,937.221175],[1356.643055,938.026894],[1358.263106,939.691136],[1358.910942,940.388321],[1359.574954,941.180307],[1360.094982,941.904823],[1360.439826,942.476442],[1360.76514,943.112863],[1361.093958,943.852549],[1361.724151,945.404916],[1362.028689,946.111078],[1362.364355,946.799692],[1362.758809,947.506465],[1363.161508,948.156659],[1363.61201,948.831203],[1365.266971,951.145951],[1366.058824,952.296774],[1368.787266,956.48108],[1370.505865,959.027031],[1370.904456,959.681622],[1371.2429,960.318079],[1371.500052,960.896498],[1371.712258,961.499644],[1371.852205,962.037861],[1371.941929,962.542683],[1371.990794,963.051369],[1371.994941,963.557035],[1371.950512,964.052794],[1371.864722,964.489096],[1371.732771,964.906412],[1371.555144,965.302681],[1371.383614,965.606031],[1371.163178,965.934546],[1370.917542,966.251358],[1370.619954,966.591917],[1370.036055,967.182513],[1368.528497,968.588834],[1368.143364,968.984426],[1367.81573,969.358832],[1367.519971,969.748025],[1367.284791,970.117465],[1367.065049,970.541923],[1366.883006,970.983869],[1366.735232,971.441714],[1366.618302,971.913868],[1366.521892,972.443397],[1366.453661,972.985998],[1366.406382,973.586174],[1366.380122,974.243956],[1366.381981,976.015439]],[[1352.419321,929.848578,"Pei-U13-01",false],[1353.109782,931.961961,"Pei-U13-02",false],[1354.049487,934.305993,"Pei-U13-03",false],[1355.267732,936.399404,"26068-129",true],[1356.974476,938.373126,"Pei-U13-05",false],[1358.788167,940.252015,"Pei-U13-06",false],[1360.307692,942.245825,"26068-221",true],[1361.256302,944.24579,"Pei-U13-08",false],[1362.198184,946.471179,"26068-093",true],[1363.484865,948.645042,"Pei-U13-10",false],[1365.010677,950.786282,"Pei-U13-11",false],[1366.496698,952.955225,"Pei-U13-12",false],[1368.036872,955.331337,"Pei-U13-13",false],[1369.487956,957.52394,"26068-295",true],[1370.759155,959.434332,"Pei-U13-15",false],[1371.716459,961.513557,"26068-086",true],[1371.955924,964.013636,"Pei-U13-17",false],[1370.76825,966.426883,"Pei-U13-18",false],[1369.174307,967.979654,"Pei-U13-19",false],[1367.637306,969.585982,"Pei-U13-20",false],[1366.749485,971.392173,"Pei-U13-21",false],[1366.400769,973.688294,"Pei-U13-22",false],[1366.381981,976.015439,"Pei-U13-23",false]]],["#b02051",[[1320.92515,2149.567241],[1319.922578,2150.297327],[1319.169691,2150.821246],[1317.214681,2152.069974],[1316.870823,2152.320918],[1316.545034,2152.590951],[1316.100977,2153.043077],[1315.903675,2153.291237],[1315.725821,2153.552161],[1315.56964,2153.824221],[1315.437361,2154.105792],[1315.331211,2154.395248],[1315.26432,2154.641312],[1315.206208,2154.991312],[1315.192651,2155.345429],[1315.222935,2155.702004],[1315.30335,2156.11192],[1315.423335,2156.523822],[1315.573203,2156.937114],[1316.19316,2158.385946],[1316.415774,2158.952414],[1316.626721,2159.568721],[1316.82641,2160.237132],[1317.187839,2161.640853],[1317.521761,2163.081076],[1317.649111,2163.888184],[1317.688081,2164.58374],[1317.656404,2165.112805],[1317.572124,2165.582357],[1317.418234,2166.095235],[1317.214683,2166.597891],[1316.976148,2167.089412],[1316.663777,2167.663544],[1315.445115,2169.705393],[1314.889329,2170.699269],[1314.511285,2171.475678],[1314.377666,2171.82692],[1314.288031,2172.13686],[1314.21417,2172.566269],[1314.203549,2173.013163],[1314.25278,2173.399429],[1314.361757,2173.758977],[1314.506426,2174.02978],[1314.701195,2174.252672],[1314.942004,2174.425261],[1315.269095,2174.570062],[1315.632063,2174.66218],[1316.016395,2174.710246],[1316.442168,2174.722594],[1316.901884,2174.699883],[1317.702169,2174.591696],[1320.329515,2174.066166],[1321.898259,2173.810563],[1322.501732,2173.748331],[1323.047661,2173.725556],[1323.533092,2173.741722],[1324.009637,2173.800705],[1324.425904,2173.896149],[1324.875057,2174.0533],[1325.313362,2174.257115],[1325.786143,2174.523103],[1326.41328,2174.926798],[1327.221344,2175.488262],[1329.148207,2176.934201],[1329.563765,2177.198788],[1329.946747,2177.395499],[1330.193944,2177.494405],[1330.498709,2177.585194],[1330.757855,2177.637679],[1331.07276,2177.673314],[1331.336664,2177.68058],[1331.652848,2177.662841],[1331.965994,2177.616742],[1332.273466,2177.54281],[1332.815618,2177.338303],[1333.098425,2177.193],[1333.371671,2177.026896],[1333.92923,2176.606928],[1334.437058,2176.124269],[1334.831109,2175.680891],[1335.232998,2175.170883],[1336.673063,2173.135288],[1337.291468,2172.31614],[1337.959142,2171.5365],[1338.610222,2170.891799],[1339.148077,2170.444074],[1339.764622,2170.00725],[1342.302846,2168.453106],[1344.180481,2167.362928],[1344.993186,2166.925628],[1345.85914,2166.486765],[1346.974699,2165.953032],[1348.300122,2165.346525],[1349.490141,2164.825344],[1350.58899,2164.36889],[1351.512228,2164.01117],[1352.462702,2163.671601],[1353.643533,2163.280721],[1354.729306,2162.94489],[1355.458772,2162.74312],[1356.089025,2162.592875],[1356.777697,2162.458691],[1357.471704,2162.352208],[1358.439476,2162.244557],[1359.466639,2162.172244],[1360.656326,2162.124144],[1362.635537,2162.075506],[1364.018982,2162.086947],[1365.804165,2162.19469],[1366.524273,2162.214885],[1367.0869,2162.199714],[1368.332819,2162.096859],[1368.879987,2162.078502],[1369.298672,2162.104382],[1369.694399,2162.182374],[1369.927646,2162.263992],[1370.149308,2162.371944],[1370.359589,2162.503976],[1370.558717,2162.65775],[1370.746917,2162.830929],[1370.958654,2163.061067],[1371.337472,2163.578915],[1371.68372,2164.195149],[1371.989701,2164.886942],[1372.277115,2165.699065],[1372.600702,2166.783498]],[[1320.92515,2149.567241,"1-224",false],[1318.608654,2151.188116,"1-223",false],[1316.322548,2152.802155,"1-222",false],[1315.192532,2155.204201,"1-001",true],[1316.255742,2158.537712,"1-068",false],[1317.248049,2161.887274,"1-069",false],[1317.622225,2165.343093,"1-047",true],[1316.848597,2167.330249,"1-042",true],[1315.738445,2169.211907,"1-046",true],[1314.815786,2170.839644,"1-070",false],[1314.211777,2172.591267,"1-041",true],[1314.575813,2174.122259,"1-002",true],[1316.442168,2174.722594,"1-071",false],[1318.483485,2174.43739,"1-045",true],[1321.275647,2173.901406,"1-040",true],[1324.425904,2173.896149,"1-003",true],[1326.41328,2174.926798,"1-072",false],[1328.235073,2176.245579,"1-073",false],[1330.145109,2177.47671,"1-074",false],[1332.307801,2177.53271,"1-075",false],[1334.183034,2176.378119,"1-044",true],[1335.822457,2174.34797,"1-043",true],[1337.279765,2172.33084,"1-076",false],[1339.006255,2170.554954,"1-004",true],[1340.970067,2169.260453,"1-077",false],[1342.984672,2168.046369,"1-057",true],[1345.055241,2166.893263,"1-078",false],[1347.165895,2165.864,"1-058",true],[1349.321996,2164.897507,"1-079",false],[1351.512228,2164.01117,"1-059",true],[1353.742239,2163.249154,"1-080",false],[1356.010378,2162.610191,"1-005",true],[1358.744203,2162.219131,"1-081",false],[1361.504785,2162.100783,"1-082",false],[1364.228536,2162.095832,"1-083",false],[1367.03334,2162.202612,"1-084",false],[1369.798035,2162.214783,"1-006",true],[1371.649407,2164.126994,"1-228",false],[1372.600702,2166.783498,"1-229",false]]],["#4445ae",[[1312.317009,2191.481276],[1312.501428,2190.232064],[1312.651279,2189.373301],[1312.821795,2188.582492],[1313.014277,2187.860028],[1313.27424,2187.052257],[1313.576459,2186.262397],[1313.898667,2185.538035],[1314.263041,2184.833698],[1314.617333,2184.243876],[1314.979375,2183.719714],[1315.405624,2183.171992],[1316.569107,2181.759629],[1316.891945,2181.327945],[1317.192951,2180.880234],[1317.609848,2180.184005],[1318.638999,2178.341517],[1320.539422,2175.021406],[1321.026577,2174.242664],[1321.5148,2173.605712],[1322.76361,2172.211821],[1323.583061,2171.196686],[1323.933053,2170.796022],[1324.331633,2170.40541],[1324.777276,2170.025144],[1325.302181,2169.62424],[1325.944227,2169.177958],[1327.197344,2168.388225],[1330.36326,2166.546768],[1332.027546,2165.528537],[1332.887326,2164.968521],[1333.684644,2164.421046],[1334.463881,2163.854133],[1335.188886,2163.295194],[1336.461144,2162.236283],[1337.748794,2161.062704],[1338.719652,2160.10393],[1340.486907,2158.250579],[1341.310895,2157.416329],[1342.371699,2156.402438],[1343.387165,2155.496299],[1344.590154,2154.490226],[1347.410098,2152.211628],[1349.884229,2150.14608],[1350.697858,2149.517222],[1352.975206,2147.828617],[1355.084697,2146.131426]],[[1312.317009,2191.481276,"1-221",false],[1312.777253,2188.772314,"1-220",false],[1313.59145,2186.226285,"1-219",false],[1314.858193,2183.887356,"1-085",false],[1316.965406,2181.223346,"1-050",true],[1318.04863,2179.395629,"1-086",false],[1319.094362,2177.54595,"1-087",false],[1320.154367,2175.705116,"1-088",false],[1321.275647,2173.901406,"1-040",true],[1322.76361,2172.211821,"1-089",false],[1323.978097,2170.748547,"1-048",true],[1326.169711,2169.029313,"1-007",true],[1328.820546,2167.443967,"1-090",false],[1331.172434,2166.060734,"1-091",false],[1333.605193,2164.476997,"1-092",false],[1335.908392,2162.708702,"1-049",true],[1338.405642,2160.421747,"1-093",false],[1340.611195,2158.122114,"1-094",false],[1342.982497,2155.849791,"1-008",true],[1345.366863,2153.861939,"1-095",false],[1347.777938,2151.906604,"1-096",false],[1350.148414,2149.93708,"1-097",false],[1352.656226,2148.072299,"1-098",false],[1355.084697,2146.131426,"1-009",true]]],["#bf5400",[[1309.454099,2198.193268],[1313.247644,2195.61763],[1314.121426,2195.064186],[1315.918702,2193.989777],[1316.470684,2193.626995],[1316.905008,2193.310563],[1317.315782,2192.979247],[1317.709179,2192.63154],[1318.544411,2191.801488],[1319.293789,2190.960591],[1319.570006,2190.602258],[1319.816433,2190.232709],[1320.086542,2189.707917],[1320.176177,2189.46356],[1320.241362,2189.215875],[1320.279427,2188.965081],[1320.288299,2188.711463],[1320.269819,2188.455723],[1320.227399,2188.198736],[1320.134298,2187.83852],[1320.01035,2187.479966],[1319.614698,2186.582016],[1319.098082,2185.587716],[1318.231656,2184.105872],[1318.068428,2183.774618],[1317.937104,2183.437121],[1317.838745,2183.034405],[1317.810518,2182.582563],[1317.862752,2182.060262],[1317.994157,2181.480006],[1318.311,2180.493343],[1318.611682,2179.748954],[1318.776556,2179.415096],[1318.961995,2179.091125],[1319.369347,2178.518196],[1319.655205,2178.183959],[1319.999234,2177.823689],[1320.885916,2177.007383],[1321.842887,2176.227529],[1323.132063,2175.273997],[1323.628739,2174.835921],[1323.949899,2174.480808],[1324.187053,2174.147534],[1324.354245,2173.82449],[1324.465736,2173.468631],[1324.505806,2173.225475],[1324.522529,2172.9759],[1324.493778,2172.462119],[1324.379026,2171.880632],[1324.172638,2171.235099],[1323.914311,2170.599858],[1323.568449,2169.851634],[1322.155976,2167.146106],[1321.848037,2166.512116],[1321.584754,2165.91845],[1321.168829,2164.863168],[1320.163764,2162.114422],[1319.865741,2161.247136],[1319.649871,2160.531058],[1319.446563,2159.708083],[1319.286819,2158.873517],[1319.15319,2157.91139],[1319.07515,2157.031188],[1319.063768,2156.370575],[1319.103794,2155.833178],[1319.190145,2155.368239],[1319.334311,2154.928327],[1319.492223,2154.607764],[1319.7203,2154.265321],[1319.991958,2153.946399],[1320.340206,2153.613086],[1320.723174,2153.303839],[1321.176257,2152.984787],[1321.785019,2152.602065],[1322.443016,2152.222494],[1323.197511,2151.823102],[1323.958599,2151.453097],[1324.827819,2151.062693],[1325.616839,2150.735992],[1326.787781,2150.3077],[1328.708714,2149.728732],[1329.477347,2149.445397],[1329.812461,2149.28471],[1330.126996,2149.099431],[1330.378899,2148.91609],[1330.643637,2148.675547],[1331.008568,2148.237946],[1331.311928,2147.744357],[1331.578267,2147.160987],[1331.783241,2146.551098],[1331.901624,2146.086672],[1331.996746,2145.618409],[1332.35383,2143.299011],[1332.746814,2141.232914]],[[1309.454099,2198.193268,"1-010",true],[1311.902119,2196.52607,"1-099",false],[1314.162678,2195.039123,"1-100",false],[1316.6197,2193.52215,"1-101",false],[1318.688784,2191.647476,"1-052",true],[1320.282855,2188.924233,"1-011",true],[1319.747337,2186.863526,"1-102",false],[1318.731035,2184.954784,"1-103",false],[1317.838745,2183.034405,"1-104",false],[1318.163363,2180.925403,"1-105",false],[1319.04962,2178.954072,"1-106",false],[1320.539416,2177.313433,"1-012",true],[1322.586211,2175.676031,"1-107",false],[1324.425904,2173.896149,"1-003",true],[1323.978097,2170.748547,"1-048",true],[1322.863035,2168.491526,"1-108",false],[1321.726055,2166.244463,"1-051",true],[1320.656356,2163.455094,"1-109",false],[1319.679463,2160.636573,"1-110",false],[1319.13408,2157.737299,"1-111",false],[1319.384829,2154.813873,"1-013",true],[1321.660349,2152.677589,"1-112",false],[1324.45135,2151.228058,"1-113",false],[1327.427722,2150.104881,"1-114",false],[1330.378899,2148.91609,"1-014",true],[1331.758652,2146.635137,"1-242",false],[1332.248602,2143.950798,"1-243",false],[1332.746814,2141.232914,"1-244",false]]],["#128243",[[1307.366317,2206.275729],[1308.578295,2204.439701],[1309.026191,2203.699881],[1309.336926,2203.130957],[1309.584668,2202.597234],[1309.765821,2202.100787],[1309.883151,2201.644011],[1309.949976,2201.177269],[1309.969365,2200.59488],[1309.924734,2199.893789],[1309.542642,2197.267188],[1309.338995,2195.324671],[1308.907205,2188.776358],[1308.89936,2187.844006],[1308.9583,2186.765503],[1309.136601,2184.769224],[1309.210053,2184.232444],[1309.291701,2183.809675],[1309.400807,2183.395563],[1309.560844,2182.941976],[1309.778946,2182.451928],[1310.030725,2181.974428],[1310.688557,2180.911865],[1312.520909,2178.193848],[1313.892818,2176.03036],[1314.164291,2175.545211],[1314.346862,2175.149578],[1314.469905,2174.797711],[1314.549265,2174.44036],[1314.575704,2174.129568],[1314.559852,2173.814987],[1314.495159,2173.446363],[1314.392352,2173.080373],[1314.120892,2172.374212],[1313.375076,2170.715377],[1313.216427,2170.291535],[1313.121639,2169.97007],[1313.059609,2169.652853],[1313.041149,2169.346476],[1313.077073,2169.057525],[1313.156178,2168.834737],[1313.281017,2168.630346],[1313.445866,2168.44384],[1313.644643,2168.274578],[1313.871267,2168.121917],[1314.171408,2167.959733],[1314.492379,2167.819422],[1315.209723,2167.585128],[1315.856567,2167.443452],[1316.489147,2167.358778],[1317.061616,2167.318714],[1318.413694,2167.270816],[1319.103664,2167.208193],[1319.810531,2167.077492],[1320.462611,2166.8852],[1321.089168,2166.62219],[1321.620107,2166.317446],[1322.092551,2165.951511],[1322.545109,2165.49243],[1322.850647,2165.116438],[1323.195334,2164.630885],[1324.377832,2162.748927],[1325.063811,2161.594238],[1326.429107,2159.134067],[1328.262453,2156.195151],[1329.817178,2153.418202],[1331.548874,2150.410529],[1335.183095,2144.01859],[1336.23131,2142.122685],[1336.679897,2141.384501],[1337.053783,2140.857278],[1337.458027,2140.352459],[1337.923242,2139.827251],[1338.485552,2139.244226],[1339.698281,2138.0928],[1342.354813,2135.712057]],[[1307.366317,2206.275729,"1-231",false],[1308.843893,2204.008031,"1-230",false],[1309.900416,2201.552759,"1-015",true],[1309.671148,2198.172732,"1-064",true],[1309.23908,2193.940602,"1-062",true],[1309.064335,2191.057455,"1-115",false],[1308.895865,2188.055165,"1-063",true],[1309.045789,2185.742477,"1-116",false],[1309.384316,2183.450611,"1-016",true],[1310.591161,2181.060652,"1-117",false],[1312.097213,2178.836644,"1-118",false],[1313.548214,2176.583642,"1-119",false],[1314.575813,2174.122259,"1-002",true],[1314.211777,2172.591267,"1-041",true],[1313.413608,2170.808764,"1-120",false],[1313.11542,2168.930694,"1-017",true],[1314.993556,2167.646438,"1-053",true],[1316.848597,2167.330249,"1-042",true],[1319.298969,2167.179704,"1-121",false],[1321.726055,2166.244463,"1-051",true],[1323.736295,2163.781128,"1-122",false],[1325.020763,2161.669914,"1-123",false],[1326.398133,2159.186407,"1-018",true],[1328.040684,2156.566897,"1-124",false],[1329.502277,2153.977309,"1-060",true],[1331.065915,2151.252563,"1-125",false],[1332.61924,2148.521922,"1-126",false],[1334.167861,2145.788603,"1-127",false],[1335.718973,2143.056698,"1-061",true],[1336.670903,2141.398127,"1-019",true],[1338.389053,2139.34128,"1-239",false],[1340.348287,2137.505147,"1-240",false],[1342.354813,2135.712057,"1-241",false]]],["#0853a1",[[1336.42662,2207.689616],[1334.981913,2209.102446],[1334.393702,2209.624126],[1333.909068,2210.012716],[1333.488623,2210.301236],[1333.091939,2210.521282],[1332.673317,2210.693367],[1332.279193,2210.797943],[1331.753608,2210.854187],[1331.202851,2210.825716],[1330.925186,2210.781175],[1330.595337,2210.702188],[1330.06671,2210.511371],[1329.584603,2210.250828],[1329.368248,2210.095938],[1329.172229,2209.92545],[1328.999447,2209.739977],[1328.879902,2209.581219],[1328.756259,2209.370312],[1328.679765,2209.192002],[1328.612466,2208.957879],[1328.573452,2208.712478],[1328.559072,2208.457119],[1328.569187,2208.139398],[1328.645243,2207.532158],[1328.910799,2206.099398],[1329.006437,2205.305678],[1329.056156,2204.579963],[1329.169509,2202.068229],[1329.47895,2198.40509],[1329.572005,2196.936558],[1329.605956,2195.669245],[1329.594858,2194.330862],[1329.542131,2193.077499],[1329.444925,2191.982635],[1329.306188,2191.062447],[1329.103617,2190.161944],[1328.828374,2189.229261],[1328.451773,2188.161444],[1327.879389,2186.709457],[1327.30413,2185.375441],[1326.822146,2184.349375],[1325.876539,2182.454518],[1325.470277,2181.565281],[1325.100904,2180.602543],[1324.770139,2179.514024],[1324.464592,2178.323963],[1324.270596,2177.441237],[1324.127437,2176.578963],[1324.053448,2175.843973],[1324.060932,2175.237723],[1324.143581,2174.727276],[1324.286055,2174.313303],[1324.397107,2174.107896],[1324.504598,2173.959208],[1324.629092,2173.825343],[1324.805938,2173.67696],[1325.003397,2173.547612],[1325.219009,2173.435859],[1325.699314,2173.263854],[1326.292071,2173.150989],[1327.354113,2173.048627],[1328.510152,2173.013485],[1329.623949,2173.046245],[1330.619067,2173.150232],[1331.636089,2173.343823],[1334.897145,2174.112064],[1335.728887,2174.322268],[1336.454539,2174.534583],[1337.28074,2174.809129],[1338.202869,2175.14933],[1341.448359,2176.476032],[1342.941362,2177.031668],[1344.256049,2177.475529],[1345.757174,2177.953449],[1346.758819,2178.239289],[1347.610113,2178.44464],[1348.626877,2178.632287],[1349.753411,2178.779811],[1351.410421,2178.929023],[1352.6895,2178.997464],[1353.604006,2178.997061],[1354.478214,2178.942566],[1355.304879,2178.834376],[1356.117636,2178.667426],[1356.894627,2178.438787],[1357.568364,2178.167165],[1358.18553,2177.838668],[1358.801008,2177.42675],[1359.506446,2176.855913],[1360.327809,2176.093373],[1361.150961,2175.247536],[1361.900085,2174.392524],[1362.351582,2173.823738],[1362.833405,2173.1619],[1364.043627,2171.325398],[1365.138942,2169.585957],[1366.613551,2167.125179],[1367.847751,2165.176305],[1368.970057,2163.175699],[1369.311646,2162.692664],[1369.629043,2162.354531],[1369.948533,2162.111037],[1370.350812,2161.904157],[1370.789591,2161.75748],[1371.30816,2161.650684],[1371.900982,2161.58271],[1372.770729,2161.533979],[1373.7879,2161.509629],[1375.110776,2161.505637]],[[1336.42662,2207.689616,"1-233",false],[1334.417184,2209.604177,"1-232",false],[1332.082847,2210.829638,"1-037",false],[1328.702898,2209.252223,"1-020",true],[1328.895194,2206.197115,"1-128",false],[1329.114444,2203.048046,"1-129",false],[1329.340057,2200.007887,"1-130",false],[1329.567554,2197.032929,"1-131",false],[1329.585771,2194.017234,"1-132",false],[1329.281392,2190.933231,"1-021",true],[1328.274895,2187.698732,"1-065",true],[1326.81166,2184.327931,"1-133",false],[1325.234273,2180.976632,"1-054",true],[1324.590034,2178.829729,"1-022",true],[1324.09615,2176.328908,"1-134",false],[1324.425904,2173.896149,"1-003",true],[1326.372698,2173.140492,"1-135",false],[1328.678924,2173.014085,"1-136",false],[1330.874077,2173.190834,"1-137",false],[1333.127306,2173.704438,"1-023",true],[1335.822457,2174.34797,"1-043",true],[1338.816977,2175.391544,"1-138",false],[1341.716765,2176.581309,"1-139",false],[1344.652035,2177.604491,"1-140",false],[1347.718552,2178.467685,"1-024",true],[1350.957018,2178.893158,"1-141",false],[1354.200677,2178.966277,"1-142",false],[1357.401366,2178.242273,"1-143",false],[1359.890386,2176.509656,"1-144",false],[1362.193411,2174.028581,"1-066",true],[1363.791821,2171.716792,"1-145",false],[1365.289591,2169.338274,"1-146",false],[1366.736563,2166.927611,"1-147",false],[1368.216997,2164.538208,"1-148",false],[1369.798035,2162.214783,"1-006",true],[1372.373865,2161.55194,"1-237",false],[1375.110776,2161.505637,"1-238",false]]],["#9a389b",[[1307.535589,2210.154026],[1308.275868,2210.029477],[1308.796285,2209.918442],[1309.253538,2209.789126],[1309.647776,2209.641922],[1310.027592,2209.456614],[1310.346154,2209.258485],[1310.694307,2208.994179],[1311.066503,2208.657284],[1311.606714,2208.073746],[1312.170496,2207.362741],[1312.653648,2206.696326],[1313.998385,2204.765152],[1315.9723,2202.172893],[1316.57208,2201.31858],[1316.862523,2200.83801],[1317.081971,2200.406825],[1317.250684,2199.980329],[1317.368834,2199.558016],[1317.475897,2198.945404],[1317.605884,2197.706175],[1317.687804,2197.114104],[1318.141781,2194.65018],[1318.457374,2192.65157],[1318.654599,2191.768953],[1318.779957,2191.35419],[1318.930216,2190.942231],[1319.178453,2190.390551],[1319.446967,2189.914907],[1319.757314,2189.475164],[1320.110493,2189.082206],[1320.465693,2188.777282],[1320.854476,2188.52056],[1321.320694,2188.286796],[1321.817203,2188.101396],[1322.49817,2187.922762],[1323.262545,2187.7952],[1324.210991,2187.707357],[1325.266066,2187.665818],[1326.139739,2187.675386],[1326.997566,2187.735181],[1327.785523,2187.844897],[1328.55749,2188.011989],[1329.321966,2188.229227],[1330.19398,2188.521279],[1331.899939,2189.147832],[1333.081807,2189.613641],[1333.746026,2189.90069],[1334.318666,2190.172888],[1336.082511,2191.122019],[1336.7589,2191.457025],[1337.657222,2191.8369],[1338.783133,2192.24647],[1340.393597,2192.76617],[1344.888289,2194.155752],[1345.977089,2194.471607],[1346.756866,2194.667143],[1347.557816,2194.835327],[1348.400783,2194.981814],[1349.42134,2195.131521],[1350.385406,2195.244034],[1351.202732,2195.286145],[1351.960478,2195.25658],[1352.763565,2195.158149],[1353.825047,2194.959502],[1357.097648,2194.256318],[1358.569215,2193.906494],[1360.508693,2193.410327]],[[1307.535589,2210.154026,"1-038",false],[1310.066939,2209.434405,"1-025",true],[1312.191729,2207.33437,"1-149",false],[1313.830047,2204.998712,"1-150",false],[1315.560551,2202.71432,"1-151",false],[1317.182302,2200.169674,"1-152",false],[1317.623673,2197.560041,"1-153",false],[1318.166388,2194.505797,"1-154",false],[1318.688784,2191.647476,"1-052",true],[1320.282855,2188.924233,"1-011",true],[1324.475902,2187.692267,"1-056",true],[1327.879584,2187.862039,"1-026",true],[1330.978852,2188.805485,"1-155",false],[1334.137376,2190.083603,"1-156",false],[1336.770127,2191.462206,"1-157",false],[1339.940441,2192.624727,"1-027",true],[1343.011855,2193.566046,"1-158",false],[1346.250534,2194.543799,"1-159",false],[1349.242521,2195.106718,"1-055",true],[1351.354113,2195.285972,"1-028",true],[1354.434157,2194.829845,"1-160",false],[1357.479754,2194.168847,"1-161",false],[1360.508693,2193.410327,"1-029",true]]],["#98671d",[[1350.334202,2196.4318],[1349.335875,2195.228187],[1348.024941,2193.425112],[1347.474072,2192.734295],[1346.937387,2192.175119],[1345.603311,2190.955502],[1345.307877,2190.646942],[1344.979487,2190.263716],[1344.513357,2189.658422],[1343.343565,2188.009456],[1342.688511,2187.144057],[1340.30888,2184.223602],[1337.950945,2181.205563],[1335.15482,2177.76972],[1334.457807,2176.807375],[1334.166738,2176.351348],[1333.923131,2175.928481],[1333.701192,2175.493808],[1333.52566,2175.097782],[1333.373815,2174.69291],[1333.248747,2174.279417],[1333.163708,2173.910717],[1333.103552,2173.535765],[1333.068681,2173.155468],[1333.057925,2172.716529],[1333.072232,2172.330687],[1333.11361,2171.890097],[1333.179465,2171.452457],[1333.267483,2171.020432],[1333.405023,2170.492009],[1333.584417,2169.925283],[1334.41728,2167.672066],[1335.525411,2164.357775],[1335.772875,2163.473333],[1335.858502,2163.053239],[1335.911267,2162.683279],[1335.949391,2161.936729],[1335.905748,2161.075837],[1335.050757,2154.511002],[1334.974772,2153.507549],[1334.978176,2152.531284],[1335.026304,2151.713678],[1335.289352,2148.399241],[1335.390632,2147.403036],[1335.509019,2146.544196],[1335.655056,2145.754504],[1335.845207,2144.967988],[1336.018463,2144.386548],[1336.416452,2143.206878],[1336.555439,2142.725438],[1336.654178,2142.249536],[1336.693747,2141.833819],[1336.685777,2141.527996],[1336.64003,2141.228307],[1336.557665,2140.934641],[1336.423623,2140.59835],[1336.153857,2140.080006],[1335.304834,2138.639007],[1334.560093,2137.187865]],[[1350.334202,2196.4318,"1-030",true],[1349.242521,2195.106718,"1-055",true],[1347.356586,2192.602068,"1-162",false],[1345.310866,2190.650232,"1-163",false],[1343.360139,2188.032341,"1-164",false],[1341.558229,2185.75909,"1-165",false],[1339.723334,2183.480383,"1-166",false],[1338.60717,2182.033668,"1-218",false],[1335.972216,2178.78807,"1-167",false],[1334.183034,2176.378119,"1-044",true],[1333.127306,2173.704438,"1-023",true],[1333.316103,2170.819074,"1-168",false],[1334.250529,2168.138013,"1-169",false],[1335.155149,2165.458666,"1-170",false],[1335.908392,2162.708702,"1-049",true],[1335.642663,2159.104266,"1-171",false],[1335.326467,2156.586091,"1-172",false],[1334.975661,2153.531084,"1-173",false],[1335.118486,2150.585209,"1-174",false],[1335.387848,2147.426697,"1-175",false],[1336.011183,2144.409145,"1-176",false],[1336.670903,2141.398127,"1-019",true],[1335.668843,2139.276916,"1-177",false],[1334.560093,2137.187865,"1-039",false]]],["#137791",[[1312.94049,2163.536756],[1314.17406,2165.943139],[1316.570454,2170.912359],[1317.185028,2172.124623],[1317.694676,2173.080499],[1318.366376,2174.246094],[1319.033488,2175.292623],[1319.809707,2176.405614],[1320.447394,2177.20863],[1320.844821,2177.641043],[1321.265355,2178.050075],[1321.750602,2178.476869],[1322.307614,2178.925437],[1323.078239,2179.501171],[1323.978537,2180.136016],[1326.960892,2182.10573],[1328.123635,2182.931408],[1328.886709,2183.528423],[1330.713182,2185.015044],[1333.265264,2187.025894],[1337.018237,2190.054994],[1338.257835,2191.104393],[1339.620524,2192.32862],[1343.641364,2196.092718],[1344.807158,2197.228726],[1346.226652,2198.717324],[1347.784367,2200.445031],[1348.679812,2201.52831],[1349.584326,2202.7426],[1350.719398,2204.391368],[1351.93064,2206.248443],[1352.934507,2207.853408],[1355.083213,2211.358023],[1356.549825,2213.694365]],[[1312.94049,2163.536756,"1-031",true],[1313.993141,2165.578462,"1-178",false],[1314.993556,2167.646438,"1-053",true],[1315.738445,2169.211907,"1-046",true],[1316.604009,2170.979678,"1-179",false],[1317.508405,2172.737618,"1-180",false],[1318.483485,2174.43739,"1-045",true],[1319.354921,2175.766104,"1-181",false],[1320.539416,2177.313433,"1-012",true],[1321.401412,2178.175029,"1-182",false],[1323.634681,2179.897071,"1-183",false],[1325.234273,2180.976632,"1-054",true],[1327.85637,2182.7325,"1-184",false],[1330.282133,2184.669015,"1-185",false],[1332.738823,2186.60671,"1-186",false],[1335.176662,2188.568017,"1-187",false],[1337.612281,2190.549785,"1-188",false],[1339.940441,2192.624727,"1-027",true],[1342.135342,2194.68929,"1-189",false],[1344.346194,2196.769767,"1-190",false],[1346.809689,2199.352978,"1-191",false],[1348.440861,2201.227857,"1-032",true],[1350.20116,2203.626389,"1-192",false],[1351.841685,2206.108834,"1-193",false],[1353.414656,2208.63511,"1-194",false],[1354.968682,2211.173179,"1-195",false],[1356.549825,2213.694365,"1-033",true]]],["#5a691c",[[1342.982497,2155.849791],[1341.503717,2156.575123],[1340.459535,2157.126207],[1339.598344,2157.633967],[1337.845909,2158.743431],[1336.93363,2159.280267],[1333.163385,2161.364582],[1331.538957,2162.225657],[1329.262843,2163.365398],[1326.098392,2164.894175],[1325.406847,2165.196127],[1324.806368,2165.434705],[1324.196702,2165.649369],[1323.628143,2165.820881],[1323.10332,2165.951749],[1322.626208,2166.045211],[1322.146205,2166.112099],[1321.664884,2166.149005],[1321.237207,2166.153887],[1320.810833,2166.129996],[1320.386544,2166.076898],[1319.911566,2165.988476],[1319.281511,2165.837329],[1318.551033,2165.633054],[1316.814841,2165.07],[1316.112821,2164.807528],[1315.510358,2164.555311],[1313.829287,2163.751336],[1313.424443,2163.612414],[1313.026223,2163.541084],[1312.7819,2163.540588],[1312.493521,2163.585716],[1312.256771,2163.657221],[1311.976379,2163.778259],[1311.699405,2163.931792],[1311.379707,2164.143595],[1310.567506,2164.782135]],[[1342.982497,2155.849791,"1-008",true],[1340.253142,2157.242716,"1-196",false],[1337.943681,2158.683547,"1-197",false],[1334.642596,2160.548198,"1-198",false],[1332.899753,2161.507902,"1-199",false],[1330.816396,2162.594026,"1-200",false],[1327.739233,2164.109944,"1-034",true],[1323.835061,2165.761864,"1-201",false],[1320.864219,2166.134651,"1-202",false],[1319.315466,2165.846179,"1-203",false],[1317.622225,2165.343093,"1-047",true],[1314.951476,2164.293621,"1-204",false],[1312.94049,2163.536756,"1-031",true],[1310.567506,2164.782135,"1-227",false]]],["#8c4233",[[1347.895379,2204.952941],[1340.940245,2199.712443],[1336.940758,2196.637886],[1333.722879,2194.281187],[1328.67655,2190.486933],[1327.724693,2189.803149],[1326.882216,2189.227649],[1324.390201,2187.637078],[1323.346683,2186.947212],[1322.328658,2186.23847],[1321.335224,2185.506959],[1320.034948,2184.472656],[1318.860503,2183.434583],[1318.430289,2183.017768],[1318.016309,2182.585097],[1317.659134,2182.176121],[1317.324905,2181.75052],[1317.077092,2181.396942],[1316.849051,2181.030874],[1316.423033,2180.217665],[1315.818613,2178.827112],[1315.384042,2177.663374],[1315.115691,2176.784981],[1314.849006,2175.736202],[1314.294902,2173.204932],[1314.092652,2172.145543],[1313.992394,2171.446429],[1313.795246,2169.657704],[1313.375735,2166.394831],[1313.26758,2165.654503],[1313.017402,2164.203916],[1312.92843,2163.345101],[1312.925181,2162.532493],[1312.991179,2161.609136],[1313.158649,2160.210006],[1313.436546,2158.199901]],[[1347.895379,2204.952941,"1-236",false],[1345.754721,2203.340611,"1-235",false],[1343.596242,2201.708989,"1-234",false],[1341.473406,2200.11595,"1-035",true],[1339.036039,2198.251879,"1-205",false],[1336.658511,2196.426532,"1-206",false],[1334.159609,2194.604444,"1-207",false],[1331.721044,2192.768115,"1-208",false],[1329.281392,2190.933231,"1-021",true],[1326.948272,2189.271555,"1-209",false],[1324.475902,2187.692267,"1-056",true],[1321.733992,2185.805755,"1-210",false],[1319.169511,2183.719412,"1-211",false],[1316.965406,2181.223346,"1-050",true],[1316.078787,2179.449059,"1-212",false],[1315.362511,2177.598767,"1-036",true],[1314.882988,2175.87999,"1-213",false],[1314.496755,2174.137657,"1-067",true],[1314.048718,2171.864729,"1-214",false],[1313.823606,2169.897555,"1-215",false],[1313.546839,2167.779733,"1-216",false],[1313.26758,2165.654503,"1-217",false],[1312.94049,2163.536756,"1-031",true],[1313.078436,2160.840619,"1-225",false],[1313.436546,2158.199901,"1-226",false]]],["#b02051",[[2251.388143,1345.671729],[2255.880497,1340.930641],[2258.30262,1338.477802],[2258.855338,1337.947375],[2259.34932,1337.507898],[2260.124811,1336.902038],[2261.027272,1336.306025],[2262.005337,1335.738859],[2264.044078,1334.638174],[2264.897028,1334.158994],[2265.689074,1333.673644],[2266.313748,1333.236832],[2266.897474,1332.755247],[2267.390619,1332.259496],[2267.841629,1331.722652],[2268.868565,1330.390074],[2269.188591,1330.026548],[2269.494314,1329.727309],[2269.822021,1329.452559],[2270.211064,1329.164896],[2271.298614,1328.435695],[2272.884335,1327.338734],[2273.486818,1326.972502],[2274.105711,1326.653531],[2274.743661,1326.388048],[2275.351655,1326.195582],[2275.819847,1326.084608],[2276.402713,1325.979008],[2278.547921,1325.693504],[2280.667446,1325.352476],[2282.133428,1325.146759],[2282.722598,1325.038424],[2283.290279,1324.886829],[2283.778077,1324.694835],[2284.187188,1324.466122],[2284.608727,1324.151857],[2285.039261,1323.748577],[2285.478661,1323.260521],[2287.248659,1321.04995],[2288.913107,1319.062249],[2289.477755,1318.329028],[2289.917127,1317.651644],[2290.118745,1317.275218],[2290.314887,1316.838176],[2290.500125,1316.338482],[2290.657994,1315.827457],[2291.003999,1314.419102],[2291.452742,1312.264877]],[[2251.388143,1345.671729,"7524-001",true],[2253.414235,1343.525214,"7524-037",false],[2255.591088,1341.228837,"7524-038",false],[2257.510814,1339.277233,"7524-039",false],[2259.657866,1337.254045,"7524-040",false],[2262.139255,1335.664938,"7524-041",false],[2264.727508,1334.25673,"7524-042",false],[2267.130688,1332.533256,"7524-002",true],[2268.256608,1331.181212,"7524-043",false],[2269.383562,1329.830107,"7524-025",true],[2271.240125,1328.475408,"7524-044",false],[2273.172559,1327.156992,"7524-045",false],[2275.238872,1326.22684,"7524-026",true],[2278.155071,1325.749485,"7524-046",false],[2281.068088,1325.294086,"7524-047",false],[2283.929448,1324.618671,"7524-003",true],[2286.176161,1322.388973,"7524-048",false],[2288.182107,1319.930585,"7524-049",false],[2290.073874,1317.364463,"7524-004",true],[2290.903337,1314.861156,"7524-050",false],[2291.452742,1312.264877,"7524-024",false]]],["#4445ae",[[2255.598565,1317.261316],[2256.106079,1316.270913],[2256.509303,1315.535405],[2256.884187,1314.91728],[2257.228899,1314.415695],[2257.539726,1314.031859],[2257.878712,1313.693637],[2258.213094,1313.439526],[2258.580002,1313.243382],[2258.799582,1313.163121],[2259.030567,1313.104774],[2259.51973,1313.0515],[2260.032467,1313.078039],[2260.605536,1313.192613],[2261.168449,1313.389278],[2261.654325,1313.632918],[2262.102081,1313.932193],[2262.550116,1314.316954],[2262.956409,1314.749935],[2263.325987,1315.220835],[2263.6932,1315.765692],[2264.082667,1316.42512],[2264.7283,1317.676353],[2266.415528,1321.239239],[2266.762242,1322.088782],[2267.096202,1323.058305],[2268.122792,1326.590686],[2268.52595,1327.871938],[2268.90909,1328.875886],[2269.112962,1329.319694],[2269.315612,1329.709374],[2269.601362,1330.188892],[2269.887813,1330.608217],[2270.233843,1331.052412],[2270.566072,1331.425563],[2271.152676,1331.977751],[2272.532305,1333.110233],[2272.883069,1333.444063],[2273.21487,1333.80131],[2273.519857,1334.181601],[2273.7621,1334.53868],[2273.972077,1334.913243],[2274.15092,1335.30329],[2274.41782,1336.066379],[2274.643965,1336.961046],[2274.859939,1338.082978],[2275.115746,1339.690661],[2275.193713,1340.43768],[2275.210366,1341.076009],[2275.168526,1341.659438],[2275.073667,1342.188219],[2274.898184,1342.819602],[2274.613553,1343.601532],[2273.67869,1345.822943],[2273.17809,1346.94339],[2272.524545,1348.2378],[2270.250376,1352.422286]],[[2255.598565,1317.261316,"7524-143",false],[2256.923105,1314.857194,"7524-142",false],[2258.745709,1313.180415,"7524-051",false],[2261.705154,1313.662975,"7524-005",true],[2263.986705,1316.255392,"7524-028",true],[2265.503837,1319.314345,"7524-052",false],[2266.635095,1321.760669,"7524-006",true],[2267.507758,1324.441825,"7524-053",false],[2268.29287,1327.151648,"7524-027",true],[2269.383562,1329.830107,"7524-025",true],[2270.760182,1331.621908,"7524-054",false],[2272.397655,1332.99131,"7524-055",false],[2273.823031,1334.639724,"7524-007",true],[2274.575136,1336.660532,"7524-056",false],[2274.980099,1338.805242,"7524-029",true],[2275.161733,1341.710762,"7524-057",false],[2274.218263,1344.54894,"7524-058",false],[2273.040206,1347.231824,"7524-059",false],[2271.650984,1349.829535,"7524-060",false],[2270.250376,1352.422286,"7524-008",true]]],["#bf5400",[[2244.820158,1311.608804],[2249.043811,1315.225019],[2251.998409,1317.783709],[2252.998402,1318.619147],[2253.885648,1319.326471],[2254.831127,1320.034959],[2256.972496,1321.569074],[2259.491023,1323.478085],[2260.666937,1324.330559],[2261.429891,1324.850735],[2262.12324,1325.290734],[2262.737939,1325.643828],[2263.315471,1325.938936],[2264.743569,1326.578131],[2265.652081,1326.937104],[2266.012901,1327.050216],[2266.379332,1327.139323],[2266.698502,1327.192198],[2267.075633,1327.22532],[2267.779329,1327.213539],[2268.522373,1327.110636],[2269.19001,1326.95273],[2270.666784,1326.517853],[2271.564233,1326.28975],[2272.543195,1326.098044],[2273.486621,1325.978192],[2273.872837,1325.96005],[2274.198168,1325.967656],[2274.515441,1326.001817],[2274.771774,1326.054109],[2275.01915,1326.131089],[2275.256041,1326.235595],[2275.481314,1326.369029],[2275.695102,1326.528181],[2276.052211,1326.866279],[2276.409564,1327.294667],[2276.817058,1327.882514],[2277.195074,1328.519515],[2277.459919,1329.033497],[2277.706768,1329.57073],[2278.777282,1332.15631],[2279.392919,1333.426446],[2279.880321,1334.321382],[2281.067508,1336.409759],[2282.401728,1338.829641],[2283.948211,1341.55662],[2285.479574,1344.412941],[2286.236891,1345.787068]],[[2244.820158,1311.608804,"7524-009",true],[2247.192753,1313.641731,"7524-061",false],[2249.554481,1315.665844,"7524-062",false],[2251.925665,1317.721743,"7524-063",false],[2254.355816,1319.684873,"7524-064",false],[2256.873643,1321.496412,"7524-065",false],[2259.382375,1323.396729,"7524-030",true],[2261.023405,1324.577258,"7524-066",false],[2262.763577,1325.657666,"7524-067",false],[2264.597149,1326.515254,"7524-068",false],[2266.516369,1327.164978,"7524-010",true],[2268.29287,1327.151648,"7524-027",true],[2270.543733,1326.55282,"7524-069",false],[2272.909636,1326.042639,"7524-070",false],[2275.238872,1326.22684,"7524-026",true],[2276.678968,1327.67278,"7524-071",false],[2277.643218,1329.426976,"7524-072",false],[2278.439051,1331.365963,"7524-073",false],[2279.262171,1333.173171,"7524-011",true],[2280.837562,1335.999812,"7524-074",false],[2282.406194,1338.83761,"7524-075",false],[2283.999236,1341.649046,"7524-076",false],[2285.524403,1344.495652,"7524-031",true],[2286.236891,1345.787068,"7524-012",true]]],["#128243",[[2239.080008,1339.134372],[2241.397312,1337.737425],[2244.747807,1335.644265],[2246.460282,1334.606696],[2248.292775,1333.558125],[2249.105859,1333.128018],[2249.833326,1332.768961],[2250.917634,1332.278808],[2252.118293,1331.782951],[2253.483351,1331.259899],[2254.709487,1330.831972],[2255.742571,1330.511643],[2256.735164,1330.246678],[2257.633737,1330.050036],[2258.543242,1329.898961],[2259.028539,1329.843153],[2259.514824,1329.811651],[2259.946761,1329.809189],[2260.323644,1329.83037],[2260.752148,1329.882632],[2261.177051,1329.962563],[2261.597055,1330.067567],[2262.06209,1330.212433],[2262.568148,1330.401966],[2263.064828,1330.615089],[2265.061401,1331.587068],[2266.089962,1332.068808],[2270.102739,1333.827649],[2271.055702,1334.211946],[2271.832577,1334.456027],[2272.310116,1334.564415],[2272.738603,1334.630513],[2273.168283,1334.663509],[2273.543287,1334.661731],[2273.915656,1334.628242],[2274.336409,1334.550346],[2274.751305,1334.435153],[2275.159699,1334.288461],[2275.954399,1333.923776],[2276.808769,1333.443785],[2277.622655,1332.911297],[2278.443469,1332.297629],[2279.39363,1331.495285],[2280.464302,1330.497492],[2281.260703,1329.685663],[2281.933092,1328.909503],[2282.390483,1328.306588],[2282.815444,1327.679813],[2283.225429,1327.004127],[2283.622987,1326.272486],[2284.166929,1325.152645],[2285.397466,1322.382954],[2286.340726,1320.374954]],[[2239.080008,1339.134372,"7524-013",true],[2241.696271,1337.553417,"7524-077",false],[2244.286879,1335.930448,"7524-078",false],[2246.901682,1334.346968,"7524-079",false],[2249.587157,1332.887504,"7524-080",false],[2252.392014,1331.674909,"7524-081",false],[2255.272251,1330.652396,"7524-082",false],[2258.242873,1329.943077,"7524-032",true],[2260.182126,1329.819668,"7524-083",false],[2262.078877,1330.218206,"7524-033",true],[2264.608919,1331.366619,"7524-084",false],[2267.130688,1332.533256,"7524-002",true],[2269.30163,1333.472861,"7524-085",false],[2271.494029,1334.359221,"7524-086",false],[2273.823031,1334.639724,"7524-007",true],[2276.157827,1333.816701,"7524-087",false],[2278.237612,1332.458808,"7524-088",false],[2280.116082,1330.831002,"7524-089",false],[2281.8328,1329.032786,"7524-014",true],[2283.225429,1327.004127,"7524-090",false],[2284.327644,1324.800091,"7524-036",true],[2285.309962,1322.576279,"7524-091",false],[2286.340726,1320.374954,"7524-015",true]]],["#0853a1",[[2266.399982,1350.253687],[2265.728184,1349.844458],[2265.231556,1349.569802],[2263.826623,1348.919914],[2263.206391,1348.592168],[2262.462129,1348.124134],[2261.316526,1347.320191],[2260.80408,1346.898601],[2260.478533,1346.532418],[2260.330275,1346.307621],[2260.204807,1346.070232],[2260.017674,1345.568134],[2259.943042,1345.256345],[2259.891653,1344.940565],[2259.763649,1343.507412],[2259.627533,1342.559474],[2259.466378,1341.760657],[2258.956865,1339.555555],[2258.718781,1338.220786],[2258.293166,1335.169328],[2258.191324,1334.201306],[2258.132996,1333.338354],[2258.117056,1332.527883],[2258.140327,1331.608678],[2258.205324,1330.420298],[2258.296012,1329.39743],[2258.407558,1328.485706],[2258.559803,1327.470008],[2258.840162,1325.817798],[2259.052848,1324.701602],[2259.276918,1323.754525],[2259.522509,1322.985435],[2259.927825,1321.98794],[2260.458481,1320.866618],[2260.846181,1320.158477],[2261.253242,1319.525887],[2261.767516,1318.83468],[2262.548255,1317.869218],[2263.429171,1316.848564],[2264.249882,1315.991281],[2266.883787,1313.502464],[2268.011667,1312.411518],[2268.764362,1311.738802],[2269.463086,1311.18642],[2270.240256,1310.649076],[2270.926606,1310.222346],[2272.61079,1309.231552],[2273.356288,1308.752279],[2274.001233,1308.268208],[2274.586685,1307.735963],[2275.016348,1307.26574],[2275.340656,1306.840346],[2275.592373,1306.431434],[2275.793678,1305.998001],[2275.932486,1305.544053],[2275.993409,1305.131984],[2275.986476,1304.720218],[2275.918297,1304.366393],[2275.751584,1303.925917],[2275.461643,1303.413965],[2275.056962,1302.853398],[2274.556225,1302.266433],[2274.2042,1301.904201],[2273.800215,1301.525421],[2272.354702,1300.281648],[2271.772447,1299.753953],[2271.253836,1299.239331],[2270.162965,1298.093056],[2269.711553,1297.657689],[2269.396257,1297.389351],[2269.063699,1297.141377],[2268.712882,1296.913052],[2268.3434,1296.703192],[2267.95504,1296.510661],[2267.4986,1296.314184],[2266.6005,1296.000998],[2265.631606,1295.742449],[2264.303604,1295.454007],[2263.297795,1295.283271],[2262.173296,1295.146232],[2260.179471,1294.973556],[2259.316899,1294.919271],[2257.656991,1294.905074],[2256.26746,1294.867066],[2255.615397,1294.881399],[2255.237868,1294.91939],[2254.868421,1294.990449],[2254.511075,1295.101294],[2254.165931,1295.247355],[2253.553675,1295.584967],[2252.244185,1296.430543],[2251.305957,1296.955134]],[[2266.399982,1350.253687,"7524-139",false],[2263.826623,1348.919914,"7524-138",true],[2261.643134,1347.554179,"7524-137",false],[2259.977981,1345.416732,"7524-016",true],[2259.584357,1342.325863,"7524-092",false],[2258.88269,1339.186438,"7524-093",false],[2258.457302,1336.417697,"7524-094",false],[2258.119465,1332.913324,"7524-034",true],[2258.242873,1329.943077,"7524-032",true],[2258.6961,1326.649246,"7524-095",false],[2259.382375,1323.396729,"7524-030",true],[2260.189293,1321.416056,"7524-096",false],[2262.105303,1318.410997,"7524-097",false],[2263.986705,1316.255392,"7524-028",true],[2266.013755,1314.316615,"7524-098",false],[2268.04395,1312.381134,"7524-017",true],[2270.651246,1310.389416,"7524-099",false],[2273.593019,1308.584556,"7524-035",true],[2275.741639,1306.125148,"7524-100",false],[2275.232824,1303.084991,"7524-101",false],[2272.996336,1300.830768,"7524-102",false],[2270.509533,1298.454024,"7524-018",true],[2268.202623,1296.630361,"7524-103",false],[2265.242368,1295.652264,"7524-104",false],[2262.249443,1295.154022,"7524-105",false],[2259.214569,1294.915659,"7524-106",false],[2256.201386,1294.866621,"7524-107",false],[2253.617497,1295.545919,"7524-140",false],[2251.305957,1296.955134,"7524-141",false]]],["#9a389b",[[2247.354435,1343.350803],[2251.729969,1340.864983],[2253.959709,1339.647816],[2254.733882,1339.266746],[2255.425641,1338.964727],[2256.083975,1338.719237],[2256.757904,1338.508937],[2258.185256,1338.148337],[2260.56717,1337.636738],[2262.269821,1337.329067],[2263.666075,1337.142327],[2264.798944,1337.059896],[2265.879532,1337.056948],[2267.066745,1337.136586],[2268.355622,1337.294098],[2269.848066,1337.550443],[2271.433069,1337.897324],[2274.110807,1338.568252],[2275.982914,1339.099232],[2278.102821,1339.774734],[2279.58897,1340.309047],[2280.24256,1340.575732],[2280.835413,1340.841447],[2281.415807,1341.128831],[2281.934842,1341.413656],[2282.70813,1341.899143],[2283.441148,1342.445139],[2284.173973,1343.083323],[2284.941144,1343.849467],[2285.523067,1344.494112],[2286.115143,1345.19952],[2288.059199,1347.661741],[2289.591892,1349.553814]],[[2247.354435,1343.350803,"7524-019",true],[2250.152816,1341.756234,"7524-108",false],[2252.961589,1340.181842,"7524-109",false],[2255.857453,1338.798765,"7524-110",false],[2258.455967,1338.086778,"7524-111",false],[2261.431564,1337.472721,"7524-112",false],[2265.346209,1337.048375,"7524-020",true],[2267.435677,1337.175192,"7524-113",true],[2270.213585,1337.62434,"7524-114",false],[2272.604243,1338.183724,"7524-115",false],[2274.980099,1338.805242,"7524-029",true],[2277.194303,1339.47785,"7524-116",false],[2280.400866,1340.644245,"7524-117",false],[2282.88189,1342.020322,"7524-021",true],[2285.524403,1344.495652,"7524-031",true],[2287.555837,1347.026715,"7524-118",false],[2289.591892,1349.553814,"7524-022",true]]],["#98671d",[[2265.443073,1303.145839],[2269.337876,1304.738283],[2270.200114,1305.140776],[2270.922775,1305.537369],[2271.287072,1305.769505],[2271.633836,1306.018998],[2271.960882,1306.288188],[2272.229152,1306.541728],[2272.479186,1306.813709],[2272.709814,1307.105374],[2272.95223,1307.45989],[2273.177539,1307.83093],[2274.595115,1310.458576],[2275.029839,1311.321959],[2275.392463,1312.100555],[2275.701683,1312.843483],[2275.937526,1313.499664],[2276.136523,1314.169128],[2276.29391,1314.852521],[2276.440636,1315.761447],[2276.527863,1316.678825],[2276.563721,1317.702317],[2276.531751,1318.552933],[2276.444663,1319.230199],[2276.287154,1319.890111],[2276.067288,1320.479833],[2275.775479,1321.045917],[2275.575672,1321.362851],[2275.3236,1321.711208],[2275.084402,1322.002564],[2274.792269,1322.318567],[2274.199962,1322.856754],[2273.517978,1323.357732],[2272.889378,1323.751245],[2272.099786,1324.196186],[2270.482917,1325.056546],[2267.738364,1326.469506],[2267.075847,1326.833995],[2266.47242,1327.192129],[2265.568903,1327.78521],[2263.309481,1329.371526],[2259.162415,1332.218594],[2257.945708,1333.026211],[2256.71031,1333.80476],[2255.226448,1334.695706],[2253.819173,1335.503139],[2249.066463,1338.084362],[2247.919234,1338.682304],[2245.356222,1339.948541],[2243.33172,1341.010311]],[[2265.443073,1303.145839,"7524-136",false],[2267.86772,1304.133128,"7524-135",false],[2270.434595,1305.261942,"7524-134",false],[2272.551983,1306.901051,"7524-133",false],[2273.593019,1308.584556,"7524-035",true],[2275.021675,1311.305178,"7524-119",false],[2276.130535,1314.14651,"7524-120",false],[2276.553662,1317.190425,"7524-121",false],[2276.197748,1320.157613,"7524-122",false],[2274.470752,1322.625615,"7524-123",false],[2271.948344,1324.278429,"7524-124",false],[2269.224021,1325.704667,"7524-125",false],[2266.516369,1327.164978,"7524-010",true],[2264.292773,1328.684522,"7524-126",false],[2262.078877,1330.218206,"7524-033",true],[2260.105223,1331.574672,"7524-127",false],[2258.119465,1332.913324,"7524-034",true],[2255.731969,1334.396646,"7524-128",false],[2253.29351,1335.794353,"7524-129",false],[2250.817618,1337.125589,"7524-130",false],[2248.348478,1338.463954,"7524-131",false],[2245.838335,1339.704987,"7524-132",false],[2243.33172,1341.010311,"7524-023",true]]],["#137791",[[2260.712369,1308.886814],[2260.973899,1310.981595],[2261.225402,1312.460326],[2261.370633,1313.120841],[2261.540741,1313.771992],[2261.725455,1314.369967],[2261.922297,1314.915698],[2262.2985,1315.775346],[2262.772672,1316.645691],[2263.305818,1317.493232],[2264.654549,1319.504752],[2264.987496,1320.042669],[2265.274982,1320.549237],[2265.554089,1321.104936],[2265.778469,1321.632688],[2265.950534,1322.131779],[2266.097887,1322.685823],[2266.224722,1323.339945],[2266.323978,1324.096676],[2266.401102,1325.047424],[2266.512346,1327.105586],[2266.590654,1328.058382],[2266.729481,1329.316835],[2267.084061,1332.120343],[2267.229603,1333.542272],[2267.38279,1335.827593],[2267.456579,1338.205691],[2267.42982,1339.353924],[2267.33101,1340.346926],[2267.254786,1340.789015],[2267.155302,1341.223523],[2267.029921,1341.649173],[2266.892755,1342.023631],[2266.693216,1342.46975],[2266.4429,1342.944696],[2265.184254,1344.992666],[2264.902403,1345.507333],[2264.691925,1345.954122],[2264.528793,1346.37153],[2264.363948,1346.884691],[2263.920924,1348.589204],[2263.726977,1349.235378],[2263.448051,1349.992398],[2263.086203,1350.812855],[2262.700304,1351.575511],[2262.236138,1352.403459],[2261.695225,1353.297303],[2260.937573,1354.490665]],[[2260.712369,1308.886814,"Pri-U8-01",false],[2261.084852,1311.696227,"Pri-U8-02",false],[2261.784872,1314.543378,"Pri-U8-03",false],[2262.825257,1316.733665,"Pri-U8-04",false],[2264.049195,1318.593763,"Pri-U8-05",false],[2265.423988,1320.835697,"Pri-U8-06",false],[2266.223333,1323.33144,"Pri-U8-07",false],[2266.424074,1325.446639,"Pri-U8-08",false],[2266.516369,1327.164978,"7524-010",true],[2266.808954,1329.951331,"Pri-U8-10",false],[2267.130688,1332.533256,"7524-002",true],[2267.321749,1334.750272,"Pri-U8-12",false],[2267.435677,1337.175192,"7524-113",true],[2267.420818,1339.496044,"Pri-U8-14",false],[2266.880759,1342.053051,"Pri-U8-15",false],[2265.641289,1344.247413,"Pri-U8-16",false],[2264.489376,1346.485321,"Pri-U8-17",false],[2263.826623,1348.919914,"7524-138",true],[2263.10144,1350.780748,"Pri-U8-19",false],[2262.104236,1352.62684,"Pri-U8-20",false],[2260.937573,1354.490665,"Pri-U8-21",false]]],["#b02051",[[1104.594258,1443.438053],[1104.226022,1439.533163],[1104.187536,1438.850415],[1104.189903,1438.221945],[1104.258201,1437.490203],[1104.325181,1437.129081],[1104.402606,1436.826215],[1104.500183,1436.532314],[1104.619497,1436.250041],[1104.762138,1435.982058],[1104.89997,1435.771575],[1105.089499,1435.536705],[1105.268597,1435.357513],[1105.466359,1435.193342],[1105.724379,1435.012768],[1106.143153,1434.766232],[1107.46795,1434.061734],[1107.931522,1433.769583],[1109.136885,1432.959023],[1109.823755,1432.558498],[1110.785588,1432.097493],[1112.00771,1431.606611],[1112.796367,1431.356775],[1113.111513,1431.28758],[1113.424338,1431.243106],[1113.733413,1431.228125],[1113.987083,1431.241611],[1114.236449,1431.281033],[1114.529901,1431.36087],[1114.817229,1431.472557],[1115.098635,1431.612244],[1115.374319,1431.776077],[1115.688989,1431.992597],[1116.339469,1432.521145],[1117.280177,1433.389626],[1118.396822,1434.469858],[1120.096683,1436.167068],[1120.685794,1436.726314],[1121.384295,1437.328536],[1122.587336,1438.255489],[1123.088031,1438.666022],[1123.482923,1439.031348],[1124.269444,1439.84508],[1124.633054,1440.167742],[1125.034923,1440.451169],[1125.564029,1440.753893],[1126.595372,1441.27093],[1127.596498,1441.800112],[1128.194078,1442.052114],[1128.485059,1442.138032],[1128.737992,1442.190845],[1129.263599,1442.239079],[1129.53024,1442.231987],[1129.79542,1442.202414],[1130.259433,1442.08852],[1130.599044,1441.942074],[1130.913332,1441.744371],[1131.207623,1441.510044],[1131.892261,1440.905609],[1132.226618,1440.663105],[1132.585625,1440.484398],[1133.021392,1440.362428],[1133.432811,1440.311488],[1133.917639,1440.303608],[1134.420345,1440.331934],[1135.979529,1440.467491],[1136.496322,1440.481428],[1137.000263,1440.464232],[1137.484267,1440.408134],[1137.941252,1440.305361],[1138.31905,1440.168541],[1138.664928,1439.983244],[1138.900826,1439.809826],[1139.117032,1439.608545],[1139.314942,1439.382385],[1139.495955,1439.134329],[1139.661466,1438.867359],[1139.836835,1438.535971],[1140.158302,1437.774872],[1140.48689,1436.769569],[1140.77799,1435.652861],[1141.043032,1434.381888],[1141.312526,1432.813496],[1141.623518,1430.665807],[1141.903524,1428.470626],[1142.080526,1426.806356],[1142.163682,1425.571579],[1142.178249,1424.599115],[1142.139948,1423.458932],[1142.036688,1421.944077],[1141.850835,1419.749377]],[[1104.594258,1443.438053,"639-123",false],[1104.330867,1440.622891,"639-122",false],[1104.212923,1437.867105,"639-121",false],[1105.200852,1435.421179,"639-001",true],[1107.285685,1434.167522,"639-035",false],[1109.326544,1432.840977,"639-032",true],[1111.584126,1431.768398,"639-036",false],[1114.010625,1431.244191,"639-002",true],[1116.852333,1432.987817,"639-037",false],[1119.26909,1435.339697,"639-024",true],[1121.291715,1437.253209,"639-025",true],[1123.441279,1438.990321,"639-038",false],[1124.634741,1440.169081,"639-039",false],[1126.602914,1441.274824,"639-040",false],[1128.498885,1442.141441,"639-041",false],[1130.617579,1441.932157,"639-042",false],[1132.336483,1440.599106,"639-003",true],[1135.546871,1440.437929,"639-043",true],[1138.688485,1439.967875,"639-044",false],[1140.316003,1437.32112,"639-045",false],[1141.088238,1434.138026,"639-046",false],[1141.577598,1431.000937,"639-047",false],[1141.981206,1427.788109,"639-004",true],[1142.176877,1425.115213,"639-118",false],[1142.072493,1422.41675,"639-119",false],[1141.850835,1419.749377,"639-120",false]]],["#4445ae",[[1120.996566,1421.210815],[1121.604121,1426.098739],[1121.754898,1427.055923],[1121.915903,1427.841485],[1122.166781,1428.763368],[1122.475335,1429.606622],[1122.671632,1430.039987],[1122.86741,1430.416569],[1123.084481,1430.783183],[1123.292501,1431.092803],[1123.689859,1431.591268],[1124.101152,1432.002403],[1124.559434,1432.358964],[1125.018347,1432.62712],[1125.361593,1432.783317],[1125.717615,1432.92028],[1127.016396,1433.351669],[1128.673307,1433.972725],[1130.258179,1434.50981],[1130.871019,1434.783359],[1131.344765,1435.071258],[1131.646493,1435.307103],[1131.91632,1435.569541],[1132.147872,1435.857106],[1132.334775,1436.168333],[1132.454775,1436.452788],[1132.548461,1436.802754],[1132.599774,1437.168113],[1132.617012,1437.598919],[1132.571368,1438.422845],[1132.259644,1441.424236],[1131.994262,1444.881755],[1131.890508,1445.850834],[1131.766312,1446.76334],[1131.481824,1448.360419],[1131.074662,1450.153533],[1130.737774,1451.351096],[1130.561431,1451.861402],[1130.381792,1452.31284],[1129.962983,1453.191543],[1129.424503,1454.13261],[1128.742144,1455.174293],[1127.917499,1456.313365],[1126.961473,1457.557109],[1125.982582,1458.783095],[1123.055626,1462.261477],[1121.051009,1464.746725]],[[1120.996566,1421.210815,"639-005",true],[1121.386766,1424.319631,"639-048",false],[1121.82353,1427.415493,"639-049",false],[1122.810285,1430.311619,"639-050",false],[1124.860985,1432.544149,"639-027",true],[1126.877677,1433.30365,"639-051",false],[1128.874715,1434.043,"639-052",false],[1130.945701,1434.823299,"639-053",true],[1132.402384,1436.315157,"639-006",true],[1132.551751,1438.625944,"639-054",true],[1132.336483,1440.599106,"639-003",true],[1132.152057,1442.824836,"639-055",false],[1131.978084,1445.051351,"639-056",false],[1131.686017,1447.266361,"639-026",true],[1131.180962,1449.717057,"639-057",false],[1130.464382,1452.112939,"639-007",true],[1129.335443,1454.275999,"639-028",true],[1127.457115,1456.918427,"639-058",false],[1125.4321,1459.451034,"639-059",false],[1123.334548,1461.926017,"639-033",true],[1121.051009,1464.746725,"639-008",true]]],["#bf5400",[[1101.794146,1448.495204],[1104.043595,1448.555473],[1106.377743,1448.564209],[1107.252818,1448.588304],[1108.27152,1448.671533],[1110.478309,1448.966831],[1111.484801,1449.063129],[1112.299094,1449.099254],[1114.269621,1449.141712],[1116.64729,1449.272041],[1117.244605,1449.282127],[1117.840673,1449.26887],[1118.705605,1449.215551],[1120.649558,1449.051803],[1122.862352,1448.913781],[1124.852038,1448.74859],[1126.55232,1448.658008],[1127.195087,1448.587987],[1127.608453,1448.50911],[1128.006126,1448.396738],[1129.462571,1447.830729],[1130.198277,1447.60452],[1132.743875,1447.034137],[1133.312128,1446.925851],[1133.775049,1446.858428],[1134.498954,1446.80785],[1135.114661,1446.833534],[1135.657993,1446.927167],[1135.940288,1447.010955],[1136.16567,1447.100242],[1136.504021,1447.282717],[1136.850389,1447.544615],[1137.1634,1447.857576],[1137.44639,1448.21197],[1137.729672,1448.642628],[1138.032332,1449.193123],[1138.296776,1449.768672],[1138.504262,1450.314661],[1138.74359,1451.133932],[1138.917579,1452.028328],[1139.02642,1452.88579],[1139.244697,1455.165266],[1139.332805,1455.813013],[1139.44583,1456.453932],[1139.589693,1457.084981],[1139.753715,1457.652174],[1139.953186,1458.206174],[1140.192036,1458.744898],[1140.492708,1459.316596],[1140.852058,1459.922001],[1142.87371,1463.06347],[1143.63009,1464.181925],[1146.381229,1468.132905]],[[1101.794146,1448.495204,"639-009",true],[1104.92032,1448.564581,"639-060",false],[1107.894069,1448.632768,"639-061",false],[1111.132462,1449.036423,"639-062",false],[1114.225361,1449.139934,"639-063",false],[1117.337599,1449.281662,"639-064",false],[1120.447257,1449.066586,"639-029",true],[1122.864122,1448.913648,"639-065",false],[1125.27804,1448.722215,"639-066",false],[1127.688467,1448.489566,"639-010",true],[1129.580143,1447.789411,"639-067",false],[1131.686017,1447.266361,"639-026",true],[1134.096905,1446.826612,"639-068",false],[1136.357283,1447.195453,"639-069",false],[1137.8769,1448.898332,"639-070",false],[1138.754235,1451.17843,"639-030",true],[1139.207373,1454.832551,"639-071",false],[1140.032816,1458.397908,"639-011",true],[1141.487289,1460.913286,"639-072",false],[1143.065758,1463.353008,"639-073",false],[1144.723079,1465.743154,"639-074",false],[1146.381229,1468.132905,"639-012",true]]],["#128243",[[1116.250704,1424.933603],[1116.803611,1425.925582],[1117.638768,1427.316749],[1117.980051,1427.931964],[1118.318769,1428.668304],[1118.57639,1429.436836],[1118.730318,1430.122102],[1118.846827,1430.92539],[1118.971066,1432.109165],[1119.198155,1434.695376],[1119.370225,1436.090962],[1119.488169,1436.784159],[1119.624256,1437.418741],[1119.777894,1437.993433],[1119.964923,1438.558194],[1120.148135,1439.009118],[1120.364784,1439.444938],[1120.616534,1439.861407],[1120.869063,1440.212246],[1121.147944,1440.542107],[1121.490381,1440.887308],[1121.899586,1441.241633],[1122.331061,1441.568736],[1123.008374,1442.014829],[1123.762179,1442.43946],[1124.637698,1442.865241],[1125.583577,1443.266807],[1126.596139,1443.647423],[1127.723394,1444.028523],[1130.779762,1444.946237],[1131.408346,1445.107734],[1131.936926,1445.221623],[1133.219393,1445.422051],[1134.671631,1445.575185],[1137.691818,1445.806103],[1138.876738,1445.915233],[1140.057054,1446.065692],[1141.120348,1446.263714],[1142.430318,1446.598398],[1144.085431,1447.104673],[1145.469632,1447.570216],[1148.530239,1448.649638],[1150.117853,1449.189032]],[[1116.250704,1424.933603,"639-129",false],[1117.604908,1427.259133,"639-128",false],[1118.649632,1429.726645,"639-013",true],[1119.008713,1432.526953,"639-075",false],[1119.26909,1435.339697,"639-024",true],[1119.676331,1437.627493,"639-076",false],[1120.208203,1439.139133,"639-077",false],[1122.154774,1441.439791,"639-078",false],[1124.146328,1442.633794,"639-079",false],[1126.288448,1443.536254,"639-080",false],[1128.494683,1444.270483,"639-081",false],[1130.7244,1444.930943,"639-014",true],[1132.775076,1445.361584,"639-082",false],[1134.859292,1445.591323,"639-083",false],[1136.9505,1445.749077,"639-084",false],[1139.039472,1445.932867,"639-085",false],[1141.109685,1446.261377,"639-031",true],[1144.147088,1447.124733,"639-086",false],[1147.133086,1448.155112,"639-087",false],[1150.117853,1449.189032,"639-015",false]]],["#0853a1",[[1138.2305,1471.603437],[1136.6924,1470.325015],[1135.519709,1469.442741],[1134.219489,1468.563286],[1131.906128,1467.101623],[1130.953652,1466.476718],[1129.905711,1465.739489],[1128.986802,1465.029295],[1128.490426,1464.610502],[1127.975175,1464.144173],[1127.480332,1463.662134],[1127.002842,1463.161747],[1126.576629,1462.68171],[1126.167973,1462.183563],[1125.78107,1461.666795],[1125.449103,1461.176298],[1125.114746,1460.622822],[1124.779579,1460.005829],[1123.904917,1458.261114],[1122.855735,1456.245892],[1122.430674,1455.374686],[1122.041061,1454.489209],[1121.685959,1453.589686],[1121.344541,1452.626567],[1121.034264,1451.651028],[1120.78922,1450.767947],[1120.60715,1449.980483],[1120.472705,1449.238318],[1120.377152,1448.489225],[1120.294108,1447.410587],[1120.21652,1445.625823],[1120.198189,1444.546185],[1120.219996,1443.62918],[1120.308089,1442.391136],[1120.468512,1441.052772],[1120.688797,1439.723602],[1120.978112,1438.350719],[1121.187653,1437.56889],[1121.422962,1436.908245],[1121.741692,1436.220399],[1122.121014,1435.559083],[1122.456409,1435.059356],[1122.820492,1434.578152],[1123.245887,1434.075435],[1123.695879,1433.597108],[1124.125726,1433.181115],[1124.568221,1432.787589],[1126.090281,1431.577739],[1126.684852,1431.044871],[1127.248605,1430.437507],[1128.447712,1429.019496],[1129.304698,1428.107438],[1132.987003,1424.389365],[1134.83489,1422.558401],[1136.140331,1421.300725],[1137.941773,1419.640772],[1138.344714,1419.217859],[1138.678964,1418.812136],[1139.054201,1418.243539],[1139.362472,1417.629685],[1139.652565,1416.882252],[1139.95121,1415.906347],[1140.226937,1414.819975],[1140.46668,1413.671091],[1140.673936,1412.45177],[1140.914183,1410.788946]],[[1138.2305,1471.603437,"639-127",false],[1136.155193,1469.907818,"639-023",false],[1133.82243,1468.308037,"639-088",false],[1131.492229,1466.834316,"639-089",false],[1129.135022,1465.149108,"639-090",false],[1127.081004,1463.246165,"639-091",false],[1125.357949,1461.031918,"639-016",true],[1123.999191,1458.446614,"639-034",true],[1122.464462,1455.447045,"639-092",false],[1121.245381,1452.326549,"639-093",false],[1120.447257,1449.066586,"639-029",true],[1120.250739,1446.504806,"639-094",false],[1120.200179,1444.298125,"639-095",false],[1120.357389,1441.919719,"639-096",false],[1120.901394,1438.686372,"639-097",false],[1121.291715,1437.253209,"639-025",true],[1124.860985,1432.544149,"639-027",true],[1126.650797,1431.078284,"639-098",false],[1128.267741,1429.224716,"639-017",true],[1130.352762,1427.059736,"639-099",true],[1132.462156,1424.918518,"639-100",false],[1134.591698,1422.797154,"639-101",false],[1136.798354,1420.693151,"639-102",false],[1138.857643,1418.56126,"639-018",true],[1139.896605,1416.099658,"639-124",false],[1140.501967,1413.480124,"639-125",false],[1140.914183,1410.788946,"639-126",false]]],["#9a389b",[[1109.506488,1433.126975],[1113.227701,1439.908249],[1114.191442,1441.537046],[1115.103079,1442.94314],[1115.602118,1443.648125],[1116.090899,1444.292662],[1116.668187,1445.004943],[1117.300944,1445.743423],[1118.168701,1446.712907],[1118.911045,1447.506047],[1119.561409,1448.158991],[1120.194194,1448.747548],[1120.930113,1449.378779],[1121.771434,1450.051542],[1122.890748,1450.899228],[1123.771663,1451.526766],[1124.404442,1451.940454],[1125.022351,1452.305882],[1125.675863,1452.649071],[1126.457161,1453.020944],[1128.090627,1453.759548],[1128.935657,1454.119459],[1129.784479,1454.437798],[1130.592652,1454.689571],[1131.577391,1454.927859],[1132.549166,1455.092807],[1133.386738,1455.174522],[1133.77819,1455.185452],[1134.165476,1455.173743],[1134.757744,1455.100323],[1135.269463,1454.964201],[1135.700121,1454.775683],[1136.141609,1454.492341],[1136.587597,1454.110111],[1137.034885,1453.636276],[1137.615722,1452.921589],[1138.14628,1452.187419],[1138.54487,1451.55364],[1138.883106,1450.928872],[1139.217275,1450.219126],[1139.882208,1448.676014],[1140.216772,1447.946278],[1140.637594,1447.11058],[1141.116232,1446.250139],[1141.637473,1445.38803],[1143.24372,1442.830877],[1145.432407,1439.183126],[1146.457541,1437.509073],[1147.316463,1436.154683],[1148.764264,1433.958156],[1149.381224,1432.987648],[1150.037413,1431.876407],[1150.88676,1430.346948]],[[1109.506488,1433.126975,"639-019",true],[1111.020376,1435.86981,"639-103",false],[1112.511538,1438.625113,"639-104",false],[1114.071002,1441.340788,"639-105",false],[1115.816429,1443.936213,"639-106",false],[1117.825151,1446.333481,"639-107",false],[1119.881208,1448.462486,"639-108",false],[1122.431574,1450.556237,"639-109",false],[1125.022351,1452.305882,"639-020",true],[1127.157143,1453.338973,"639-110",false],[1129.335443,1454.275999,"639-028",true],[1132.391511,1455.070558,"639-111",false],[1135.572137,1454.840296,"639-021",true],[1137.38553,1453.214586,"639-112",false],[1138.754235,1451.17843,"639-030",true],[1139.911435,1448.609751,"639-113",false],[1141.109685,1446.261377,"639-031",true],[1142.756151,1443.619451,"639-114",true],[1144.405465,1440.89743,"639-115",false],[1147.639463,1435.658992,"639-116",false],[1149.365807,1433.012701,"639-117",false],[1150.88676,1430.346948,"639-022",true]]],["#98671d",[[1128.170206,1422.01976],[1129.074275,1423.756012],[1129.661596,1425.027362],[1129.911652,1425.652929],[1130.119104,1426.244691],[1130.285779,1426.802093],[1130.424371,1427.368023],[1130.608718,1428.432443],[1130.721568,1429.602792],[1130.764294,1430.641369],[1130.791973,1432.977694],[1130.85378,1434.05748],[1130.913774,1434.599485],[1130.991219,1435.097981],[1131.092852,1435.595915],[1131.220397,1436.089037],[1131.375546,1436.573029],[1131.559994,1437.04357],[1131.754521,1437.456027],[1131.975933,1437.850551],[1132.2255,1438.223898],[1132.504495,1438.57282],[1132.78149,1438.863583],[1133.116148,1439.160717],[1133.550528,1439.482796],[1134.055112,1439.791428],[1134.587883,1440.060606],[1135.184704,1440.309243],[1135.664582,1440.476594],[1136.238508,1440.647102],[1138.659182,1441.268311],[1139.250154,1441.462637],[1139.741138,1441.660699],[1140.175842,1441.875121],[1140.595388,1442.123218],[1141.077794,1442.448322],[1142.368474,1443.372297],[1142.791,1443.640293],[1143.229016,1443.882583],[1143.807032,1444.152213],[1144.404168,1444.378857],[1145.016235,1444.56295],[1145.639045,1444.704925],[1146.539105,1444.835548],[1147.440375,1444.882397],[1148.379537,1444.846154],[1149.355743,1444.72639],[1150.369295,1444.526313],[1151.464521,1444.240009],[1152.641921,1443.872807],[1154.293893,1443.301557]],[[1128.170206,1422.01976,"Som-U7-01",false],[1129.396582,1424.428684,"Som-U7-02",false],[1130.352762,1427.059736,"639-099",true],[1130.725391,1429.66414,"Som-U7-04",false],[1130.778954,1432.297765,"Som-U7-05",false],[1130.945701,1434.823299,"639-053",true],[1131.27765,1436.279419,"Som-U7-07",false],[1132.551751,1438.625944,"639-054",true],[1133.801859,1439.644003,"Som-U7-09",false],[1135.546871,1440.437929,"639-043",true],[1137.887886,1441.059218,"Som-U7-11",false],[1140.427308,1442.019316,"Som-U7-12",false],[1142.756151,1443.619451,"639-114",true],[1145.073733,1444.57789,"Som-U7-14",false],[1147.363658,1444.881599,"Som-U7-15",false],[1149.665861,1444.672727,"Som-U7-16",false],[1152.005932,1444.077353,"Som-U7-17",false],[1154.293893,1443.301557,"Som-U7-18",false]]],["#b02051",[[761.409307,1606.66957],[757.333374,1605.735495],[756.47938,1605.478452],[755.795302,1605.20149],[755.41792,1605.008883],[755.059831,1604.788828],[754.729379,1604.539587],[754.469466,1604.296195],[754.242696,1604.027964],[754.05466,1603.733731],[753.928408,1603.46002],[753.82101,1603.117212],[753.749063,1602.753882],[753.704384,1602.375164],[753.627842,1600.699421],[753.524618,1599.680609],[752.9184,1595.714922],[752.803848,1594.752458],[752.585161,1592.606501],[752.392408,1591.11804],[751.81466,1587.088974],[751.289512,1583.723123],[750.461531,1578.931587],[750.325908,1578.24257],[750.099968,1577.398594],[749.617366,1576.039765],[749.450624,1575.52142],[749.335304,1575.05695],[749.268101,1574.594418],[749.258147,1574.235979],[749.289946,1573.826545],[749.525402,1572.411529],[749.681581,1570.922634],[749.767846,1570.322494],[749.964053,1569.420253],[750.448185,1567.654721],[750.66446,1566.764528],[750.855412,1565.756141],[750.967658,1564.840557],[750.999092,1564.351569],[751.005505,1563.862618],[750.982057,1563.376481],[750.932235,1562.948966],[750.851596,1562.527819],[750.75309,1562.166071],[750.607481,1561.761761],[750.430592,1561.367736],[750.227274,1560.984451],[750.00238,1560.612358],[749.472015,1559.859542],[748.814731,1559.071064],[748.033323,1558.248423],[747.017022,1557.277826],[745.005631,1555.468373],[743.667851,1554.144972],[743.190231,1553.698392],[742.811002,1553.375436],[742.412328,1553.06943],[742.043838,1552.817906],[741.66412,1552.591337],[741.077806,1552.310205],[740.778921,1552.201047],[740.477328,1552.115895],[740.173829,1552.056839],[739.868858,1552.023188],[739.255175,1552.021476],[738.586004,1552.097421],[737.758621,1552.262518],[736.670201,1552.534799],[735.165182,1552.958953]],[[761.409307,1606.66957,"641-085",false],[758.652693,1606.040611,"641-084",false],[755.997909,1605.292022,"641-083",false],[753.98285,1603.589642,"641-001",true],[753.640624,1600.917923,"641-030",false],[753.303947,1598.245498,"641-026",true],[752.870107,1595.334789,"641-031",false],[752.590336,1592.65181,"641-032",false],[752.212447,1589.857764,"641-033",false],[751.81137,1587.066955,"641-002",true],[751.441047,1584.682163,"641-034",false],[751.052893,1582.300261,"641-035",false],[750.627163,1579.924945,"641-036",false],[750.149768,1577.559494,"641-018",true],[749.257922,1574.407869,"641-003",true],[749.506693,1572.54198,"641-037",true],[749.728433,1570.564917,"641-019",true],[750.406637,1567.810276,"641-038",false],[750.949674,1565.030555,"641-039",false],[750.769227,1562.218561,"641-004",true],[749.915163,1560.478351,"641-027",true],[748.22929,1558.44679,"641-020",true],[746.578952,1556.881314,"641-028",true],[744.787951,1555.260725,"641-040",false],[743.054792,1553.57953,"641-005",true],[740.366326,1552.091163,"641-041",false],[737.779383,1552.257786,"641-092",false],[735.165182,1552.958953,"641-093",false]]],["#4445ae",[[734.128075,1564.129177],[734.148553,1565.815015],[734.192384,1566.990682],[734.273182,1568.034771],[734.388824,1568.907039],[734.574614,1569.820642],[734.796472,1570.566071],[735.059726,1571.173887],[735.208896,1571.435422],[735.378067,1571.681696],[735.569058,1571.910361],[735.783588,1572.119175],[736.021,1572.308423],[736.322794,1572.508307],[736.888323,1572.811673],[738.366071,1573.470918],[739.007168,1573.800135],[739.604679,1574.177793],[741.00802,1575.185894],[741.955468,1575.815863],[742.976961,1576.421073],[743.843665,1576.855394],[744.496259,1577.122286],[745.177547,1577.341064],[745.88458,1577.506008],[746.548715,1577.607741],[747.102556,1577.653707],[747.650087,1577.662942],[749.296845,1577.56005],[749.823142,1577.547535],[750.352994,1577.576475],[750.940628,1577.65996],[755.28212,1578.589826],[756.074263,1578.794236],[757.764182,1579.302561],[758.294213,1579.420124],[758.826027,1579.49824],[759.41352,1579.54899],[760.11183,1579.579589],[764.553969,1579.673921],[766.330375,1579.687305],[768.551368,1579.660052]],[[734.128075,1564.129177,"641-096",false],[734.190515,1566.95619,"641-095",false],[734.534859,1569.653432,"641-094",false],[735.674775,1572.018787,"641-006",true],[738.886149,1573.732187,"641-022",true],[740.617234,1574.908068,"641-042",false],[742.360438,1576.065659,"641-023",true],[744.879337,1577.252897,"641-007",true],[747.556567,1577.664016,"641-043",false],[750.149768,1577.559494,"641-018",true],[751.684887,1577.810284,"641-021",true],[753.837593,1578.283911,"641-044",false],[755.987657,1578.769509,"641-045",false],[758.139343,1579.390041,"641-046",false],[760.317047,1579.585561,"641-008",true],[763.0734,1579.644951,"641-047",false],[765.80535,1579.687469,"641-048",false],[768.551368,1579.660052,"641-009",true]]],["#bf5400",[[730.108745,1581.214268],[731.819656,1579.560634],[734.349307,1576.96616],[735.054127,1576.296644],[735.702853,1575.726547],[736.594818,1575.025208],[737.448112,1574.452543],[737.868421,1574.209136],[738.299367,1573.98743],[738.691523,1573.810812],[739.092356,1573.655391],[739.656606,1573.476262],[740.286321,1573.322292],[740.927071,1573.206455],[741.629195,1573.117898],[742.442982,1573.054948],[743.256041,1573.026211],[744.065973,1573.031784],[744.873332,1573.073732],[745.570636,1573.142308],[746.210932,1573.237468],[746.846532,1573.36856],[747.423598,1573.524798],[747.938653,1573.701338],[748.436648,1573.915799],[748.863772,1574.145314],[749.257922,1574.407869],[749.636092,1574.720997],[749.97839,1575.063548],[750.328197,1575.47631],[750.649412,1575.913608],[750.973433,1576.412996],[751.267386,1576.928532],[751.530909,1577.459383],[751.783357,1578.054942],[752.134371,1579.077663],[752.528631,1580.485525],[752.854088,1581.797511],[753.530157,1584.746775],[754.129304,1587.01839],[754.343664,1587.705333],[754.569772,1588.320524],[754.807367,1588.860558],[755.07713,1589.377645],[755.411037,1589.917181],[755.788916,1590.432901],[756.241153,1590.968371],[756.798277,1591.562902],[757.754522,1592.516333],[758.475256,1593.165258],[759.038177,1593.601855],[760.140876,1594.362574],[760.597233,1594.740974],[760.813898,1594.967609],[761.00034,1595.213257],[761.154385,1595.478195],[761.277285,1595.759499],[761.416658,1596.25643],[761.479758,1596.776239],[761.468713,1597.357609],[761.381792,1597.931136],[761.27828,1598.338314],[761.131459,1598.789211],[760.543779,1600.280678],[760.290141,1600.993788],[760.03141,1601.824945],[759.690862,1603.03603]],[[730.108745,1581.214268,"641-010",true],[731.936668,1579.443118,"641-049",false],[734.21295,1577.100861,"641-050",false],[736.3855,1575.180808,"641-051",false],[738.886149,1573.732187,"641-022",true],[742.442982,1573.054948,"641-024",true],[744.798438,1573.068246,"641-052",false],[747.121239,1573.438131,"641-053",true],[749.257922,1574.407869,"641-003",true],[750.679271,1575.957099,"641-054",false],[751.684887,1577.810284,"641-021",true],[752.36142,1579.863242,"641-055",false],[752.891906,1581.959502,"641-056",false],[753.368139,1584.069531,"641-057",false],[753.894268,1586.166813,"641-058",false],[754.550039,1588.271149,"641-059",false],[755.563094,1590.13481,"641-011",true],[757.18446,1591.954465,"641-060",false],[759.005578,1593.578401,"641-029",true],[760.9071,1595.082488,"641-061",false],[761.42806,1597.685258,"641-086",false],[760.531819,1600.312046,"641-087",false],[759.690862,1603.03603,"641-088",false]]],["#128243",[[737.878181,1555.561024],[737.42068,1559.604379],[737.376073,1560.337777],[737.384231,1561.031738],[737.420948,1561.467632],[737.476853,1561.849793],[737.557852,1562.225797],[737.666715,1562.58908],[737.806209,1562.933078],[737.952256,1563.20761],[738.124587,1563.459017],[738.324945,1563.683168],[738.678465,1563.964289],[739.084356,1564.191397],[739.527904,1564.381254],[740.626631,1564.773554],[741.139994,1564.982354],[741.775916,1565.298712],[742.477364,1565.709469],[746.446987,1568.254611],[747.536966,1568.976221],[748.72258,1569.81991],[751.452112,1571.848046],[752.353037,1572.542391],[753.109456,1573.153089],[753.891982,1573.821424],[755.391166,1575.161963],[756.58536,1576.091353],[756.990877,1576.43063],[757.500429,1576.94019],[758.569803,1578.16122],[759.089395,1578.651066],[760.920803,1580.063788],[763.176904,1581.991827],[766.180096,1584.482043],[766.910409,1585.044198],[768.582459,1586.23397],[769.312712,1586.795004],[770.176892,1587.549055],[771.329182,1588.655265]],[[737.878181,1555.561024,"641-091",false],[737.560701,1558.3706,"641-090",false],[737.389784,1561.123609,"641-089",false],[738.326502,1563.68468,"641-062",false],[740.891596,1564.876172,"641-063",false],[743.393642,1566.299284,"641-025",true],[745.537265,1567.673159,"641-064",false],[747.682139,1569.076016,"641-065",false],[749.728433,1570.564917,"641-019",true],[752.447251,1572.616847,"641-012",true],[754.057579,1573.968494,"641-066",false],[755.632956,1575.360823,"641-067",false],[757.219258,1576.645244,"641-068",false],[758.711211,1578.305634,"641-069",false],[760.317047,1579.585561,"641-008",true],[762.502769,1581.419623,"641-070",false],[764.744566,1583.297307,"641-071",false],[766.910409,1585.044198,"641-072",false],[769.198116,1586.702459,"641-073",false],[771.329182,1588.655265,"641-013",true]]],["#0853a1",[[731.250247,1600.269201],[732.245767,1599.116781],[733.019918,1598.29394],[733.675392,1597.67034],[735.07103,1596.431885],[735.708118,1595.844111],[736.445656,1595.112572],[737.075497,1594.428577],[737.730911,1593.632533],[738.289406,1592.84385],[738.722183,1592.108688],[739.084137,1591.336287],[739.275065,1590.835058],[739.461591,1590.271237],[740.197355,1587.703364],[741.350845,1584.032966],[741.684527,1582.784448],[741.912141,1581.676459],[742.016832,1580.981712],[742.105465,1580.228825],[742.261741,1578.341839],[742.34437,1576.612884],[742.425686,1573.419953],[742.541449,1571.697943],[742.722882,1569.922819],[742.90342,1568.410331],[743.059291,1567.502856],[743.239679,1566.771694],[743.484585,1566.061975],[743.843387,1565.278304],[744.834418,1563.476449],[745.560778,1562.110916],[745.931594,1561.464327],[746.25048,1560.96785],[746.601699,1560.483974],[747.786308,1559.024289],[748.18931,1558.501583],[748.561434,1557.965722],[749.026409,1557.238028]],[[731.250247,1600.269201,"641-097",false],[733.039673,1598.274212,"641-017",false],[735.227886,1596.290308,"641-074",false],[737.334817,1594.125958,"641-075",false],[738.950913,1591.644388,"641-014",true],[739.992502,1588.398824,"641-076",false],[741.013877,1585.132879,"641-077",false],[741.881124,1581.852649,"641-015",true],[742.135242,1579.932817,"641-078",false],[742.282148,1578.001685,"641-079",false],[742.360438,1576.065659,"641-023",true],[742.442982,1573.054948,"641-024",true],[742.752789,1569.651998,"641-080",false],[743.393642,1566.299284,"641-025",true],[744.789592,1563.558724,"641-081",false],[746.288714,1560.912279,"641-082",false],[748.22929,1558.44679,"641-020",true],[749.026409,1557.238028,"641-016",true]]],["#9a389b",[[736.083476,1586.7941],[738.329674,1585.09042],[739.140151,1584.438415],[739.895448,1583.797263],[740.593499,1583.16515],[741.233403,1582.541287],[741.81528,1581.925779],[742.368774,1581.285364],[742.865821,1580.654645],[743.335742,1580.000037],[743.777996,1579.321021],[744.169793,1578.656847],[744.699311,1577.638809],[745.624964,1575.546915],[745.868888,1575.052795],[746.090393,1574.658827],[746.333846,1574.28611],[746.575878,1573.972764],[746.843435,1573.68395],[747.105657,1573.450624],[747.544776,1573.14658],[748.030185,1572.900451],[748.549687,1572.714679],[749.091087,1572.59171],[749.550182,1572.538971],[750.010153,1572.529373],[751.554365,1572.632671],[752.084019,1572.642004],[752.558721,1572.602128],[753.062876,1572.49123],[753.35007,1572.395611],[753.671882,1572.260476],[754.256256,1571.939306],[754.851124,1571.511492],[755.415221,1571.010912],[755.849915,1570.561338],[756.293412,1570.044494],[756.739184,1569.464667],[757.153398,1568.870396],[757.870937,1567.714581],[759.439348,1564.949525],[759.885609,1564.246537],[760.344004,1563.602444],[760.957778,1562.844984],[761.65091,1562.081542],[762.480086,1561.24375],[763.670991,1560.107402]],[[736.083476,1586.7941,"Hil-U6-01",false],[738.08625,1585.280764,"Hil-U6-02",false],[740.023255,1583.684711,"Hil-U6-03",false],[741.881124,1581.852649,"641-015",true],[743.692679,1579.45736,"Hil-U6-05",false],[744.879337,1577.252897,"641-007",true],[745.765482,1575.254884,"Hil-U6-07",false],[747.121239,1573.438131,"641-053",true],[749.506693,1572.54198,"641-037",true],[752.447251,1572.616847,"641-012",true],[754.810597,1571.543865,"Hil-U6-11",false],[756.488561,1569.798147,"Hil-U6-12",false],[757.833006,1567.779341,"Hil-U6-13",false],[759.022369,1565.66359,"Hil-U6-14",false],[760.391268,1563.540416,"Hil-U6-15",false],[761.998028,1561.723292,"Hil-U6-16",false],[763.670991,1560.107402,"Hil-U6-17",false]]],["#b02051",[[836.86011,1540.596956],[834.961753,1540.130049],[833.500223,1539.716006],[832.16454,1539.265887],[831.599052,1539.044176],[831.10816,1538.828246],[830.73394,1538.639513],[830.377761,1538.430623],[830.082064,1538.226992],[829.802302,1538.000048],[829.539464,1537.746111],[829.328385,1537.504226],[829.098712,1537.193844],[828.885612,1536.858208],[828.607068,1536.346202],[828.331302,1535.756687],[826.94785,1532.309603],[826.591249,1531.513777],[825.710647,1529.645925],[825.292819,1528.690325],[824.874217,1527.631762],[824.162932,1525.717325],[823.614217,1524.136665],[823.413279,1523.454654],[823.238422,1522.759186],[823.081072,1522.011808],[822.956688,1521.287457],[822.483595,1517.654067],[822.420031,1516.904552],[822.406485,1516.215408],[822.46159,1515.48679],[822.517478,1515.1611],[822.595645,1514.84429],[822.698021,1514.537796],[822.823093,1514.241251],[823.153176,1513.62504],[824.650314,1511.312184],[825.314328,1510.328794],[826.134114,1509.184996],[827.876471,1506.838345],[828.774288,1505.552426],[829.933021,1503.790982],[830.289618,1503.183677],[830.563925,1502.653544],[830.760172,1502.208784],[830.907405,1501.805518],[831.043086,1501.343678],[831.151936,1500.874192],[831.309621,1499.916436],[831.550365,1497.852805],[831.710026,1497.001769],[831.82341,1496.588874],[831.946634,1496.236887],[832.094275,1495.894479],[832.289418,1495.513658],[832.536545,1495.096435],[832.836894,1494.643707],[834.277785,1492.65924],[835.572917,1490.766153],[836.039668,1490.117615],[836.440007,1489.610157],[836.867955,1489.11377],[838.088892,1487.821956]],[[836.86011,1540.596956,"640-106",false],[834.333605,1539.959962,"640-105",false],[831.620785,1539.053147,"640-104",false],[829.402393,1537.593511,"640-001",true],[827.883356,1534.65645,"640-035",false],[826.780496,1531.928045,"640-036",false],[825.465351,1529.097124,"640-031",true],[824.384292,1526.315279,"640-037",false],[823.423086,1523.490411,"640-002",true],[822.962178,1521.323222,"640-038",true],[822.702533,1519.2958,"640-039",false],[822.630123,1514.731282,"640-003",true],[823.699415,1512.77593,"640-040",false],[824.92077,1510.904052,"640-025",true],[826.538931,1508.637869,"640-041",false],[828.192477,1506.396939,"640-027",true],[829.236293,1504.863173,"640-042",false],[830.227251,1503.295016,"640-026",true],[830.804935,1502.094477,"640-004",true],[831.393349,1499.206042,"640-043",false],[831.927001,1496.287936,"640-005",true],[833.592372,1493.60705,"640-044",false],[834.796247,1491.912183,"640-030",true],[836.28554,1489.800152,"640-045",false],[838.088892,1487.821956,"640-006",true]]],["#4445ae",[[812.987165,1497.607935],[813.529912,1500.178814],[814.212812,1503.54734],[814.565357,1505.108827],[814.758831,1505.748554],[814.963661,1506.246413],[815.194152,1506.656128],[815.478843,1507.020125],[815.825592,1507.331037],[816.225247,1507.594159],[816.710781,1507.843944],[817.370155,1508.125959],[818.178979,1508.438034],[818.940007,1508.694885],[819.560229,1508.871732],[821.340515,1509.326149],[822.615175,1509.741696],[823.484574,1510.069081],[823.988483,1510.288098],[824.415963,1510.519338],[824.801789,1510.796692],[824.992158,1510.97555],[825.19633,1511.214421],[825.3776,1511.47568],[825.540028,1511.754767],[825.802356,1512.297599],[826.558415,1514.050403],[827.074679,1515.111186],[829.423554,1519.432687],[830.75744,1521.775829],[831.345482,1522.717009],[831.896596,1523.4964],[832.968259,1524.85766],[833.640299,1525.635166],[833.944324,1525.943984],[834.264429,1526.233798],[834.601553,1526.501685],[834.953426,1526.750127],[835.832609,1527.280719],[837.130651,1527.957597],[838.588631,1528.661451],[839.915252,1529.247859],[841.075887,1529.698714],[842.910466,1530.313342],[843.359668,1530.501973],[843.780608,1530.725758],[844.040697,1530.900226],[844.242858,1531.063468],[844.469062,1531.279408],[844.679706,1531.514385],[845.124496,1532.119805],[845.641774,1532.964994]],[[812.987165,1497.607935,"640-007",true],[813.665151,1500.840668,"640-046",false],[814.384808,1504.346285,"640-008",true],[815.545356,1507.088813,"640-009",true],[817.3041,1508.099115,"640-047",false],[819.224812,1508.779767,"640-048",false],[821.205256,1509.288055,"640-049",false],[823.1368,1509.934457,"640-050",false],[824.92077,1510.904052,"640-025",true],[826.039301,1512.855189,"640-051",false],[826.972999,1514.913625,"640-010",true],[828.046213,1516.879092,"640-052",true],[829.105857,1518.85194,"640-053",false],[830.196663,1520.807332,"640-054",false],[831.38885,1522.781943,"640-055",false],[832.694825,1524.518486,"640-056",false],[834.192084,1526.171569,"640-011",true],[836.518669,1527.645682,"640-057",false],[839.000211,1528.849531,"640-032",true],[841.535653,1529.856664,"640-058",false],[844.052267,1530.908854,"640-012",true],[845.641774,1532.964994,"640-024",false]]],["#bf5400",[[812.855512,1535.331486],[813.580439,1533.939491],[814.125792,1532.942682],[815.834406,1530.057222],[816.634231,1528.648822],[817.349164,1527.311827],[817.79277,1526.383746],[818.108013,1525.580646],[818.333719,1524.804348],[818.46891,1524.169187],[818.729754,1522.677553],[818.915863,1521.729562],[819.156335,1520.679653],[819.359112,1519.950521],[819.574614,1519.343063],[819.819554,1518.810545],[820.11791,1518.310377],[820.469852,1517.851769],[820.835704,1517.478706],[821.201812,1517.184452],[821.645366,1516.90343],[822.167339,1516.64025],[822.662572,1516.433013],[823.320573,1516.194274],[825.382455,1515.54116],[826.100281,1515.292566],[826.794078,1515.001294],[827.357816,1514.702371],[827.977999,1514.293176],[828.564655,1513.825738],[829.046368,1513.38428],[829.990428,1512.450569],[830.400722,1512.08636],[830.790548,1511.793211],[831.206165,1511.54462],[831.644487,1511.336138],[832.200028,1511.118098],[834.295365,1510.385306],[836.148379,1509.763357],[837.20988,1509.349305],[837.891797,1509.020674],[838.499949,1508.67133],[839.079544,1508.278015],[839.627087,1507.838632],[839.98418,1507.509318],[840.403554,1507.08327],[841.57946,1505.789025],[842.927913,1504.375544],[843.54107,1503.693557],[844.350655,1502.682584],[846.347637,1500.054944],[846.955553,1499.226276],[847.861329,1497.879523],[848.818376,1496.308446],[849.595503,1494.945447],[852.5213,1489.700199]],[[812.855512,1535.331486,"640-110",false],[814.113186,1532.964994,"640-023",false],[815.613051,1530.4335,"640-059",false],[817.054953,1527.873411,"640-060",false],[818.233139,1525.185355,"640-013",true],[818.659683,1523.072183,"640-061",true],[819.085116,1520.972574,"640-062",false],[819.75423,1518.939347,"640-063",false],[821.040879,1517.305327,"640-064",false],[822.915016,1516.337723,"640-065",false],[824.961294,1515.674371,"640-066",false],[826.972999,1514.913625,"640-010",true],[828.983431,1513.444795,"640-067",false],[830.884312,1511.731526,"640-014",true],[832.749664,1510.924718,"640-068",false],[834.671595,1510.25776,"640-028",true],[837.293136,1509.312362,"640-069",false],[839.627087,1507.838632,"640-070",false],[841.555686,1505.814763,"640-071",false],[843.460047,1503.787768,"640-072",false],[845.165533,1501.601159,"640-073",false],[846.841417,1499.38599,"640-015",true],[848.383801,1497.039665,"640-074",false],[849.785198,1494.606081,"640-075",false],[851.148799,1492.150673,"640-076",false],[852.5213,1489.700199,"640-016",true]]],["#128243",[[822.615331,1491.579507],[826.007173,1496.799881],[828.374366,1500.506152],[832.461724,1506.666363],[833.086502,1507.660046],[834.224972,1509.55135],[834.671983,1510.258349],[835.248961,1511.094452],[836.212003,1512.412042],[836.668521,1513.018217],[837.043358,1513.477565],[837.526568,1513.99506],[838.085111,1514.48861],[838.737759,1514.974265],[839.510028,1515.477603],[840.680792,1516.15367],[843.836603,1517.808135],[845.82725,1518.936892],[846.498443,1519.290304],[847.035699,1519.53484],[847.534601,1519.721583],[848.095787,1519.882623],[848.667082,1520.000773],[849.297947,1520.086112],[849.932589,1520.131769],[850.672313,1520.142393],[851.356396,1520.113928],[851.985554,1520.05455],[852.612633,1519.963016],[853.237758,1519.838981],[853.860799,1519.684044],[854.58428,1519.470874],[855.354317,1519.212863],[856.319975,1518.857075],[857.068986,1518.553213],[857.605762,1518.311011],[858.128379,1518.047615],[858.588513,1517.786173],[858.988917,1517.531222],[859.41832,1517.226874],[859.831358,1516.901539],[860.227965,1516.556447],[860.608078,1516.19283],[860.971958,1515.81195],[861.35504,1515.374669],[862.075038,1514.449744],[862.806343,1513.379245],[863.761763,1511.848966]],[[822.615331,1491.579507,"640-017",true],[824.637967,1494.692726,"640-029",true],[826.496956,1497.562826,"640-077",false],[828.316787,1500.4178,"640-078",false],[830.227251,1503.295016,"640-026",true],[831.321985,1504.950684,"640-079",false],[832.42109,1506.603452,"640-018",true],[833.581947,1508.477624,"640-080",false],[834.671595,1510.25776,"640-028",true],[836.037456,1512.174463,"640-081",false],[837.526568,1513.99506,"640-019",true],[838.952245,1515.120077,"640-033",true],[841.72564,1516.707358,"640-082",false],[844.550473,1518.203121,"640-083",false],[847.390896,1519.672173,"640-020",true],[850.214192,1520.140863,"640-084",false],[853.055796,1519.878487,"640-085",false],[855.848064,1519.034754,"640-086",false],[858.491539,1517.843948,"640-087",false],[860.579863,1516.220995,"640-107",false],[862.28157,1514.159956,"640-108",false],[863.761763,1511.848966,"640-109",false]]],["#0853a1",[[834.831972,1537.01867],[834.709916,1534.261762],[834.535523,1528.799299],[834.451601,1527.123949],[834.351224,1525.666415],[834.201993,1524.104362],[834.008915,1522.656222],[833.781923,1521.377788],[833.466607,1519.951204],[832.97849,1518.06543],[832.398252,1516.092803],[831.600578,1513.678022],[830.971508,1511.949027],[830.550525,1510.952459],[830.062723,1509.926308],[828.386432,1506.772911],[827.782234,1505.562331],[827.261301,1504.373393],[826.818747,1503.153334],[826.543299,1502.275191],[826.211761,1501.131284],[825.603385,1498.829853],[825.051684,1496.513667],[824.070424,1492.186394],[823.474483,1489.714015]],[[834.831972,1537.01867,"640-021",true],[834.711431,1534.303637,"640-088",false],[834.631005,1531.587037,"640-089",false],[834.538543,1528.870836,"640-090",false],[834.388481,1526.157295,"640-034",true],[834.194331,1524.037183,"640-091",false],[833.887247,1521.930719,"640-092",false],[833.441996,1519.848942,"640-093",false],[832.901469,1517.789696,"640-094",true],[832.290456,1515.750208,"640-095",false],[831.618466,1513.72998,"640-096",false],[830.884312,1511.731526,"640-014",true],[830.05884,1509.918546,"640-097",false],[829.127965,1508.156533,"640-098",false],[828.192477,1506.396939,"640-027",true],[827.178916,1504.164331,"640-099",false],[826.412941,1501.834095,"640-100",false],[825.764618,1499.46812,"640-101",false],[825.184184,1497.084479,"640-102",false],[824.637967,1494.692726,"640-029",true],[824.073439,1492.199317,"640-103",false],[823.474483,1489.714015,"640-022",true]]],["#9a389b",[[809.744877,1521.557149],[810.687079,1522.485099],[811.066579,1522.820241],[811.419503,1523.099991],[811.78199,1523.34966],[812.118017,1523.543567],[812.447328,1523.696589],[812.782872,1523.814957],[813.151161,1523.906755],[813.5721,1523.970497],[814.003977,1523.997628],[814.445333,1523.991934],[814.940034,1523.952273],[815.442498,1523.882509],[815.997215,1523.77799],[816.649782,1523.627072],[819.643281,1522.799064],[820.603497,1522.508265],[821.110078,1522.328489],[821.562325,1522.143135],[822.001916,1521.93274],[822.389694,1521.715352],[822.728383,1521.49508],[823.020765,1521.27731],[823.339978,1521.007068],[823.684159,1520.680423],[824.282153,1520.042903],[825.597449,1518.535553],[825.952832,1518.161899],[826.281236,1517.847753],[826.616815,1517.564715],[826.961603,1517.31935],[827.281464,1517.136159],[827.611913,1516.993587],[827.95443,1516.896423],[828.310292,1516.848643],[828.678911,1516.846928],[829.10153,1516.890284],[829.890069,1517.057527],[831.851018,1517.613064],[832.354619,1517.719726],[832.808254,1517.781914],[833.211395,1517.801808],[833.609303,1517.786774],[834.002207,1517.739206],[834.433183,1517.651128],[834.900835,1517.515241],[835.403816,1517.325425],[835.940874,1517.077288],[836.470465,1516.792033],[836.993292,1516.476931],[837.549577,1516.112553],[840.219294,1514.225321],[840.983397,1513.712272],[841.673384,1513.275142],[842.446319,1512.822432],[843.150858,1512.449584],[843.866897,1512.11415],[844.556387,1511.835741],[845.344962,1511.572728],[846.15215,1511.358466],[847.01966,1511.179636],[847.9922,1511.030789],[848.980755,1510.923879],[850.073647,1510.845133],[851.316108,1510.790476],[852.984084,1510.747348]],[[809.744877,1521.557149,"Amp-U6-01",false],[811.543246,1523.189692,"Amp-U6-02",false],[813.60117,1523.973422,"Amp-U6-03",false],[816.1147,1523.752768,"Amp-U6-04",false],[818.659683,1523.072183,"640-061",true],[820.85374,1522.422555,"Amp-U6-06",false],[822.962178,1521.323222,"640-038",true],[824.530073,1519.760552,"Amp-U6-08",false],[826.07911,1518.037162,"Amp-U6-09",false],[828.046213,1516.879092,"640-052",true],[830.486113,1517.22534,"Amp-U6-11",false],[832.901469,1517.789696,"640-094",true],[834.982381,1517.487436,"Amp-U6-13",false],[836.876503,1516.549868,"Amp-U6-14",false],[838.952245,1515.120077,"640-033",true],[841.113762,1513.627584,"Amp-U6-16",false],[843.395741,1512.329751,"Amp-U6-17",false],[845.957286,1511.405636,"Amp-U6-18",false],[848.444656,1510.976971,"Amp-U6-19",false],[850.762194,1510.811278,"Amp-U6-20",false],[852.984084,1510.747348,"Amp-U6-21",false]]],["#b02051",[[1745.384964,2276.743173],[1746.598728,2276.242429],[1747.487747,2275.833362],[1748.203365,2275.452794],[1749.734146,2274.547369],[1750.44438,2274.158927],[1751.269403,2273.751343],[1754.153808,2272.388433],[1754.858986,2272.096958],[1755.581264,2271.836977],[1758.264323,2271.005015],[1759.346333,2270.635291],[1760.412002,2270.206899],[1761.312885,2269.761573],[1761.778426,2269.490306],[1762.269678,2269.171877],[1762.746601,2268.832132],[1763.257194,2268.438521],[1764.171426,2267.673138],[1766.360895,2265.738944],[1767.026753,2265.187802],[1767.665971,2264.689195],[1768.278482,2264.244423],[1768.818786,2263.88634],[1769.328907,2263.58292],[1769.854747,2263.307334],[1770.740363,2262.901731],[1773.530839,2261.714906],[1774.539277,2261.327702],[1776.071826,2260.790275],[1776.999685,2260.488224],[1777.731041,2260.295186],[1778.421531,2260.169686],[1779.231552,2260.083229],[1781.982904,2259.91352],[1782.786993,2259.909134],[1783.199648,2259.949734],[1783.596983,2260.032828],[1783.929618,2260.148077],[1784.290698,2260.333513],[1784.590738,2260.537668],[1784.877075,2260.774532],[1785.1508,2261.037997],[1785.449584,2261.363843],[1786.008524,2262.059406],[1787.426348,2263.970627],[1787.832814,2264.458627],[1788.265285,2264.925441],[1788.688819,2265.336706],[1789.099601,2265.698406],[1789.583258,2266.084632],[1790.695768,2266.913224],[1791.030589,2267.202608],[1791.286691,2267.468288],[1791.44208,2267.667254],[1791.569931,2267.875349],[1791.649714,2268.049247],[1791.720606,2268.275973],[1791.7621,2268.511881],[1791.777192,2268.75561],[1791.768877,2269.0058],[1791.732221,2269.312644],[1791.591445,2269.938969],[1791.342314,2270.72137],[1790.954531,2271.778229],[1790.389087,2273.19057]],[[1745.384964,2276.743173,"4217-001",true],[1747.796082,2275.675989,"4217-028",false],[1750.053279,2274.367311,"4217-022",true],[1752.361659,2273.235543,"4217-029",false],[1754.696786,2272.160421,"4217-002",true],[1756.748532,2271.46713,"4217-030",false],[1758.711356,2270.858416,"4217-031",false],[1760.819966,2270.017376,"4217-032",false],[1762.659443,2268.896355,"4217-033",false],[1764.335378,2267.529809,"4217-034",false],[1765.953754,2266.089838,"4217-035",false],[1767.626689,2264.718906,"4217-036",false],[1769.429405,2263.527421,"4217-019",true],[1771.512051,2262.572656,"4217-037",false],[1773.956051,2261.546317,"4217-038",false],[1775.771992,2260.893879,"4217-039",false],[1777.968291,2260.245367,"4217-020",true],[1780.992387,2259.979796,"4217-040",false],[1783.909723,2260.139761,"4217-003",true],[1785.94611,2261.977555,"4217-041",false],[1787.617257,2264.206039,"4217-004",true],[1789.606052,2266.101896,"4217-042",false],[1791.617925,2267.973477,"4217-005",true],[1791.38403,2270.599535,"4217-102",false],[1790.389087,2273.19057,"4217-103",false]]],["#4445ae",[[1754.336019,2235.552507],[1756.559879,2237.276749],[1759.307186,2239.296381],[1760.516095,2240.210028],[1761.871464,2241.285286],[1762.899524,2242.16032],[1763.416246,2242.635862],[1763.916773,2243.130118],[1764.361002,2243.605601],[1764.783019,2244.100928],[1765.14583,2244.573398],[1765.452168,2245.01898],[1765.732969,2245.480552],[1765.985875,2245.958171],[1766.272315,2246.600346],[1766.527069,2247.314345],[1766.726447,2248.046461],[1766.88802,2248.844842],[1767.012464,2249.651065],[1767.14197,2250.673954],[1767.545093,2254.493109],[1767.724108,2256.001165],[1767.916233,2257.284462],[1768.15343,2258.495067],[1768.440109,2259.700614],[1769.661531,2264.43602],[1770.377258,2267.090326],[1770.741077,2268.612997],[1770.946872,2269.231491],[1771.080112,2269.513586],[1771.211384,2269.729923],[1771.393696,2269.965841],[1771.600483,2270.177239],[1771.828967,2270.365569],[1772.07637,2270.532282],[1772.339913,2270.678831],[1772.664072,2270.826256],[1773.002005,2270.950516],[1773.399457,2271.067124],[1774.0613,2271.208142],[1774.791075,2271.310318],[1778.810977,2271.679235]],[[1754.336019,2235.552507,"4217-006",true],[1756.730606,2237.40509,"4217-043",false],[1759.172039,2239.196377,"4217-044",false],[1761.571139,2241.041463,"4217-045",false],[1763.83289,2243.044552,"4217-046",false],[1765.698969,2245.421268,"4217-007",true],[1766.609695,2247.592384,"4217-047",false],[1767.048458,2249.918725,"4217-021",true],[1767.334367,2252.464973,"4217-048",false],[1767.603264,2255.012701,"4217-049",true],[1767.962853,2257.548434,"4217-008",true],[1768.398948,2259.537195,"4217-050",false],[1768.922851,2261.538736,"4217-051",false],[1769.429405,2263.527421,"4217-019",true],[1769.959468,2265.557015,"4217-052",false],[1770.498025,2267.584372,"4217-053",false],[1771.129328,2269.600717,"4217-054",false],[1773.264779,2271.030724,"4217-093",false],[1775.995337,2271.421012,"4217-094",false],[1778.810977,2271.679235,"4217-095",false]]],["#bf5400",[[1751.881402,2242.215561],[1750.158004,2242.314229],[1748.856524,2242.417504],[1747.943198,2242.524806],[1747.206039,2242.659068],[1746.552968,2242.837152],[1745.946188,2243.0812],[1745.398086,2243.394585],[1744.914279,2243.770883],[1744.531834,2244.16527],[1744.186191,2244.6431],[1743.915461,2245.164161],[1743.67281,2245.818754],[1743.429552,2246.719998],[1743.075058,2248.211501],[1742.950649,2248.812434],[1742.852735,2249.577319],[1742.842363,2249.956684],[1742.859859,2250.27883],[1742.953033,2250.807179],[1743.047209,2251.11859],[1743.163988,2251.42638],[1743.345234,2251.832102],[1744.049577,2253.278029],[1744.694979,2254.956055],[1744.918723,2255.491914],[1745.758359,2257.188713],[1746.008029,2257.734202],[1746.226451,2258.291624],[1746.672905,2259.566878],[1746.870874,2260.061275],[1747.05212,2260.443059],[1747.285061,2260.856058],[1747.544215,2261.25492],[1747.888489,2261.728958],[1748.802655,2262.870873],[1749.341469,2263.482035],[1749.608275,2263.745783],[1749.8886,2263.98888],[1750.141692,2264.176971],[1750.408415,2264.342979],[1750.689775,2264.484852],[1750.984073,2264.604937],[1751.654901,2264.806619],[1753.104113,2265.098493],[1754.270759,2265.291286],[1754.797212,2265.351638],[1755.270408,2265.384175],[1756.438743,2265.389332],[1758.866056,2265.299088],[1759.545062,2265.236084],[1760.141235,2265.140326],[1760.907397,2264.945429],[1761.731127,2264.652851],[1762.345612,2264.392124],[1763.841232,2263.712487],[1765.348971,2263.071112],[1765.729587,2262.859934],[1766.062786,2262.613027],[1766.294522,2262.368249],[1766.461151,2262.108272],[1766.600545,2261.782207],[1766.700721,2261.426774],[1766.781814,2260.994051],[1766.987946,2259.577399],[1767.105455,2259.085846],[1767.262449,2258.621197],[1767.491211,2258.147931],[1767.753201,2257.771009],[1768.0362,2257.482823],[1768.410954,2257.213682],[1768.882626,2256.97081],[1769.446815,2256.753425],[1772.5482,2255.794248],[1773.108116,2255.646771],[1773.733019,2255.508691],[1775.869596,2255.122492],[1776.717826,2254.944635],[1777.599014,2254.698804],[1778.351807,2254.410416],[1779.22898,2253.989178],[1781.873523,2252.622097],[1782.824274,2252.107278],[1785.994371,2250.251539],[1788.715621,2248.596629],[1790.755567,2247.460613]],[[1751.881402,2242.215561,"4217-101",false],[1749.169585,2242.389391,"4217-100",false],[1746.252452,2242.946318,"4217-099",false],[1744.206534,2244.610268,"4217-018",false],[1743.260373,2247.435377,"4217-055",false],[1742.905818,2250.598654,"4217-009",true],[1743.943332,2253.039655,"4217-056",false],[1744.883589,2255.412692,"4217-026",true],[1746.050353,2257.835067,"4217-057",false],[1746.996258,2260.332322,"4217-058",false],[1748.501982,2262.502767,"4217-059",false],[1750.405179,2264.341159,"4217-010",true],[1752.677662,2265.018622,"4217-060",false],[1755.016254,2265.369479,"4217-061",false],[1757.389818,2265.358974,"4217-062",false],[1759.895952,2265.185478,"4217-063",false],[1762.087328,2264.505073,"4217-064",false],[1764.23263,2263.545982,"4217-065",false],[1766.294522,2262.368249,"4217-011",true],[1766.936449,2259.863895,"4217-066",false],[1767.962853,2257.548434,"4217-008",true],[1770.479641,2256.434297,"4217-067",true],[1773.089434,2255.651316,"4217-023",true],[1775.507702,2255.188672,"4217-068",false],[1777.894899,2254.595329,"4217-012",true],[1780.083047,2253.541453,"4217-069",false],[1782.241348,2252.427355,"4217-025",true],[1784.905212,2250.895038,"4217-024",true],[1786.496215,2249.950045,"4217-027",true],[1788.63985,2248.641161,"4217-070",false],[1790.755567,2247.460613,"4217-013",true]]],["#128243",[[1756.437636,2240.193867],[1755.459423,2242.82955],[1753.818384,2247.070185],[1752.939688,2249.465745],[1752.445355,2250.867655],[1752.05825,2252.06796],[1751.753044,2253.152853],[1751.480239,2254.290414],[1751.238466,2255.500344],[1751.008283,2256.948399],[1750.847771,2258.340175],[1750.383651,2264.719761],[1750.327204,2266.075638],[1750.289586,2267.692429],[1750.210644,2274.677003]],[[1756.437636,2240.193867,"4217-014",true],[1755.343797,2243.131952,"4217-071",false],[1754.181426,2246.112489,"4217-072",false],[1753.112572,2248.989429,"4217-073",true],[1752.081289,2251.992075,"4217-074",false],[1751.334203,2254.992901,"4217-075",false],[1750.872015,2258.090673,"4217-076",false],[1750.643881,2261.162867,"4217-077",false],[1750.405179,2264.341159,"4217-010",true],[1750.288005,2267.785099,"4217-078",false],[1750.245945,2271.230977,"4217-079",false],[1750.210644,2274.677003,"4217-015",true]]],["#0853a1",[[1758.396509,2243.359427],[1759.371318,2242.977796],[1759.738364,2242.866127],[1760.093645,2242.790348],[1760.433865,2242.760507],[1760.710999,2242.779109],[1760.972573,2242.845174],[1761.177333,2242.940551],[1761.332763,2243.042435],[1761.51777,2243.198182],[1761.693801,2243.381458],[1761.8952,2243.631669],[1762.213427,2244.102815],[1762.794764,2245.073738],[1763.077543,2245.513946],[1763.437856,2246.010393],[1763.845135,2246.513518],[1766.03375,2249.016246],[1766.576503,2249.543922],[1767.126029,2249.972466],[1767.583667,2250.25176],[1768.163694,2250.538161],[1768.764469,2250.785222],[1769.625321,2251.095528],[1770.383574,2251.342923],[1771.093434,2251.549045],[1773.354059,2252.106873],[1773.867443,2252.267838],[1774.37828,2252.458346],[1775.345166,2252.882865],[1776.56273,2253.485983],[1777.129879,2253.828067],[1777.540092,2254.159141],[1777.715207,2254.345824],[1777.837961,2254.507167],[1777.943573,2254.680246],[1778.051565,2254.912564],[1778.135691,2255.159775],[1778.199093,2255.418728],[1778.285492,2256.069291],[1778.314743,2256.942482],[1778.282207,2257.794964],[1778.210585,2258.483363],[1777.995315,2259.981585],[1777.938086,2260.795258],[1777.945792,2261.281085],[1777.99124,2261.758138],[1778.067375,2262.170145],[1778.180815,2262.566591],[1778.357409,2262.988938],[1778.589193,2263.381519],[1778.905422,2263.782654],[1779.273123,2264.148819],[1779.724312,2264.513612],[1780.210675,2264.841206],[1780.765476,2265.159346],[1781.386432,2265.462395],[1781.926508,2265.689064],[1782.478738,2265.892059],[1783.09362,2266.090498],[1783.719336,2266.268631],[1785.143748,2266.60431],[1787.218423,2266.987458],[1787.999583,2267.15504],[1788.723429,2267.35414],[1790.078414,2267.801956],[1790.675894,2267.951466],[1791.195378,2268.009086],[1791.443089,2267.99963],[1791.680948,2267.959402],[1791.863426,2267.90367],[1792.081427,2267.806264],[1792.287915,2267.680391],[1792.482576,2267.528575],[1792.665092,2267.353338],[1792.835148,2267.157204],[1793.136621,2266.712338],[1793.406205,2266.162191],[1793.607541,2265.574408],[1793.737268,2264.975856],[1793.792764,2264.390676],[1793.776288,2263.825025],[1793.681201,2263.228913],[1793.560289,2262.795322],[1793.379206,2262.326281],[1793.152699,2261.869596],[1792.888632,2261.422975],[1792.411185,2260.722487],[1790.185914,2257.672738]],[[1758.396509,2243.359427,"4217-104",false],[1761.031004,2242.868036,"4217-016",true],[1762.940294,2245.306563,"4217-080",false],[1764.891875,2247.706551,"4217-081",false],[1767.048458,2249.918725,"4217-021",true],[1769.200407,2250.946336,"4217-082",false],[1771.448831,2251.641864,"4217-083",false],[1773.731073,2252.222047,"4217-084",false],[1775.991982,2253.19539,"4217-085",false],[1777.894899,2254.595329,"4217-012",true],[1778.305719,2256.436435,"4217-086",false],[1778.228952,2258.338789,"4217-087",false],[1777.968291,2260.245367,"4217-020",true],[1778.380532,2263.034263,"4217-088",false],[1780.39964,2264.95525,"4217-089",false],[1783.055546,2266.078935,"4217-090",false],[1785.89784,2266.750943,"4217-091",false],[1788.723429,2267.35414,"4217-092",false],[1791.617925,2267.973477,"4217-005",true],[1793.751459,2264.878646,"4217-017",false],[1793.354292,2262.270809,"4217-096",false],[1791.847801,2259.960235,"4217-097",false],[1790.185914,2257.672738,"4217-098",false]]],["#9a389b",[[1747.694475,2246.06302],[1750.158067,2247.363703],[1751.977409,2248.351541],[1753.274448,2249.082099],[1755.778376,2250.532001],[1756.88188,2251.147505],[1757.998371,2251.730987],[1759.051694,2252.231539],[1760.209231,2252.712619],[1761.436477,2253.139992],[1762.598308,2253.49076],[1765.42007,2254.283263],[1766.752222,2254.703402],[1767.975058,2255.161404],[1769.083745,2255.661808],[1769.998709,2256.147948],[1770.843417,2256.666269],[1771.624856,2257.201396],[1773.417645,2258.493918],[1774.314514,2259.090897],[1775.167498,2259.583213],[1776.056972,2260.009892],[1776.807617,2260.314925],[1777.574397,2260.585655],[1778.440235,2260.852303],[1779.359025,2261.100824],[1780.369672,2261.34486],[1781.514479,2261.593595],[1784.515362,2262.16512]],[[1747.694475,2246.06302,"Vin-U6-01",false],[1749.391869,2246.956392,"Vin-U6-02",false],[1751.260399,2247.957966,"Vin-U6-03",false],[1753.112572,2248.989429,"4217-073",true],[1755.299078,2250.256815,"Vin-U6-05",false],[1757.59933,2251.527983,"Vin-U6-06",false],[1759.892162,2252.588682,"Vin-U6-07",false],[1762.478838,2253.456293,"Vin-U6-08",false],[1765.010017,2254.164353,"Vin-U6-09",false],[1767.603264,2255.012701,"4217-049",true],[1770.479641,2256.434297,"4217-067",true],[1772.476246,2257.81711,"Vin-U6-12",false],[1774.651975,2259.295787,"Vin-U6-13",false],[1776.846881,2260.329709,"Vin-U6-14",false],[1779.459686,2261.126336,"Vin-U6-15",false],[1782.028372,2261.697798,"Vin-U6-16",false],[1784.515362,2262.16512,"Vin-U6-17",false]]],["#b02051",[[1833.536937,1320.787434],[1833.992357,1319.376421],[1834.30877,1318.289802],[1834.523159,1317.431813],[1834.833828,1315.987267],[1834.976739,1315.445748],[1835.196644,1314.833227],[1835.333859,1314.548669],[1835.465209,1314.325284],[1835.646002,1314.076111],[1835.818144,1313.886081],[1836.011352,1313.713444],[1836.223282,1313.556671],[1836.68622,1313.278849],[1837.739351,1312.731992],[1838.845754,1312.053714],[1839.162101,1311.891749],[1839.506757,1311.751281],[1840.674118,1311.410819],[1841.106862,1311.2538],[1841.494542,1311.046644],[1841.663784,1310.917311],[1841.814239,1310.769819],[1842.004675,1310.519081],[1842.173502,1310.19042],[1842.285012,1309.833747],[1842.33935,1309.460513],[1842.343238,1309.190118],[1842.310667,1308.86757],[1842.088524,1307.871277],[1842.033889,1307.512966],[1842.03436,1307.158862],[1842.113756,1306.808901],[1842.220155,1306.562987],[1842.362181,1306.322486],[1842.534598,1306.089208],[1842.732168,1305.864961],[1842.995083,1305.610337],[1843.277629,1305.374452],[1843.570759,1305.160435],[1843.914056,1304.942552],[1844.485843,1304.649197],[1845.097635,1304.411134],[1846.181704,1304.075696],[1847.177376,1303.823536],[1847.925822,1303.684941],[1848.674989,1303.600832],[1849.421777,1303.574308],[1850.111056,1303.603073],[1850.585385,1303.653629],[1851.11048,1303.738682],[1851.582135,1303.840674],[1852.106096,1303.981641],[1853.049676,1304.300535],[1855.103538,1305.109675],[1856.10831,1305.4706],[1857.178667,1305.784596],[1858.631848,1306.129744]],[[1833.536937,1320.787434,"4218-001",true],[1834.561504,1317.260674,"4218-019",false],[1835.864013,1313.841707,"4218-014",true],[1837.697122,1312.755847,"4218-020",false],[1839.449925,1311.771808,"4218-021",false],[1841.569603,1310.993362,"4218-022",false],[1842.338554,1309.106557,"4218-023",false],[1842.0516,1307.03963,"4218-002",true],[1843.864582,1304.971917,"4218-024",false],[1845.543794,1304.266227,"4218-025",false],[1847.724205,1303.717121,"4218-026",false],[1849.962362,1303.592406,"4218-027",false],[1852.165893,1303.999538,"4218-028",false],[1854.349204,1304.812679,"4218-029",false],[1856.464746,1305.583896,"4218-030",false],[1858.631848,1306.129744,"4218-003",true]]],["#4445ae",[[1831.807277,1289.416589],[1835.624201,1293.308702],[1837.44131,1295.04761],[1837.956478,1295.562244],[1838.575009,1296.254831],[1839.139902,1297.019473],[1839.686993,1297.909954],[1840.289647,1299.038504],[1840.633643,1299.77999],[1840.849357,1300.396084],[1840.947096,1300.819202],[1841.00314,1301.251871],[1841.029901,1301.746306],[1841.055072,1303.177763],[1841.098669,1303.716606],[1841.176455,1304.303271],[1841.318076,1305.046543],[1841.504538,1305.792834],[1841.674679,1306.317557],[1841.849693,1306.712026],[1841.982604,1306.939871],[1842.137051,1307.149121],[1842.312839,1307.33958],[1842.547767,1307.547276],[1843.029594,1307.884928],[1843.981312,1308.444853],[1844.44566,1308.74393],[1844.926813,1309.103984],[1845.36892,1309.499774],[1845.73001,1309.893355],[1846.04609,1310.321446],[1846.341863,1310.829721],[1846.59022,1311.369456],[1846.849485,1312.089075],[1847.072869,1312.883017],[1847.302744,1313.893632],[1847.521815,1315.06026],[1847.766223,1316.606373],[1847.98234,1318.218505],[1848.095952,1319.240842],[1848.237841,1320.898411],[1848.318487,1321.597523],[1848.431067,1322.251547],[1848.712679,1323.517713],[1848.792797,1324.15781],[1848.786969,1324.516307],[1848.740295,1324.811956],[1848.652535,1325.096188],[1848.504386,1325.415079],[1848.314656,1325.722419],[1848.057277,1326.062401],[1847.730457,1326.434528],[1847.262027,1326.921622]],[[1831.807277,1289.416589,"4218-004",true],[1834.01162,1291.651808,"4218-031",false],[1836.21481,1293.887517,"4218-032",false],[1838.508196,1296.173901,"4218-033",false],[1840.142893,1298.753025,"4218-015",true],[1840.933447,1300.745925,"4218-034",false],[1841.043695,1302.916046,"4218-035",true],[1841.443148,1305.565506,"4218-036",false],[1842.0516,1307.03963,"4218-002",true],[1844.031411,1308.475277,"4218-037",false],[1845.887298,1310.094006,"4218-005",true],[1847.153574,1313.215519,"4218-017",true],[1847.572335,1315.359322,"4218-038",false],[1847.893166,1317.519732,"4218-039",false],[1848.137761,1319.691673,"4218-018",true],[1848.420628,1322.200425,"4218-040",false],[1848.762942,1324.701424,"4218-006",true],[1847.262027,1326.921622,"4218-068",false]]],["#bf5400",[[1821.955205,1309.587444],[1828.859503,1306.345069],[1830.457799,1305.550255],[1831.890269,1304.788081],[1833.527531,1303.838663],[1835.169519,1302.791707],[1836.681215,1301.743258],[1838.008033,1300.721618],[1838.923944,1299.958832],[1839.52808,1299.413972],[1840.013162,1298.907014],[1840.380584,1298.441898],[1840.736354,1297.898609],[1841.1058,1297.231946],[1842.589893,1294.118344],[1842.986719,1293.34723],[1843.338272,1292.731321],[1843.729526,1292.145925],[1844.101103,1291.689448],[1844.518043,1291.281594],[1844.983219,1290.928838],[1845.488295,1290.624368],[1846.123098,1290.314934],[1846.834826,1290.027152],[1847.760948,1289.698509],[1848.98453,1289.296515],[1850.311137,1288.891426],[1853.926264,1287.875279]],[[1821.955205,1309.587444,"4218-007",true],[1824.704073,1308.287122,"4218-041",false],[1827.462865,1307.007875,"4218-042",false],[1830.199334,1305.682257,"4218-043",false],[1832.870397,1304.231109,"4218-044",false],[1835.441924,1302.609265,"4218-016",true],[1837.098823,1301.433746,"4218-045",false],[1838.683028,1300.163459,"4218-046",false],[1840.142893,1298.753025,"4218-015",true],[1841.576188,1296.262324,"4218-047",false],[1842.805773,1293.691379,"4218-048",false],[1844.435164,1291.354632,"4218-008",true],[1847.432895,1289.811794,"4218-049",false],[1850.635525,1288.796171,"4218-050",false],[1853.926264,1287.875279,"4218-009",true]]],["#128243",[[1847.567082,1341.899773],[1844.930289,1341.312562],[1844.097609,1341.100977],[1843.435964,1340.90414],[1842.845456,1340.690798],[1842.327431,1340.459799],[1841.836736,1340.188225],[1841.4164,1339.905446],[1840.946189,1339.521963],[1840.515322,1339.091418],[1840.125899,1338.615063],[1839.750796,1338.05236],[1839.421373,1337.450889],[1839.114016,1336.771559],[1838.851595,1336.071502],[1838.596168,1335.2545],[1838.230066,1333.847009],[1838.010654,1332.843251],[1837.907542,1332.098307],[1837.887003,1331.403017],[1837.920393,1330.973645],[1837.995535,1330.489597],[1838.111712,1329.951084],[1838.494864,1328.391314],[1838.592515,1327.856146],[1838.668589,1327.269412],[1838.731769,1326.524868],[1838.879207,1324.135858],[1839.148448,1321.141338],[1839.164983,1320.429979],[1839.121994,1319.843116],[1839.046225,1319.429565],[1838.942668,1319.079422],[1838.80308,1318.740641],[1838.606657,1318.364325],[1838.19536,1317.722228],[1836.732762,1315.65952],[1836.436814,1315.203542],[1836.202164,1314.791578],[1836.050295,1314.467074],[1835.932875,1314.136628],[1835.864937,1313.847027],[1835.830331,1313.550278],[1835.836573,1313.038493],[1835.920422,1312.39403],[1836.569733,1308.986362],[1836.969904,1307.031268],[1837.070977,1306.382701],[1837.102667,1305.884214],[1837.078751,1305.450066],[1836.989992,1305.038188],[1836.836171,1304.651771],[1836.686678,1304.374712],[1836.48457,1304.06093],[1835.763495,1303.090048],[1835.512059,1302.722474],[1835.314535,1302.386398],[1834.856448,1301.512154],[1834.603792,1301.116284],[1834.442953,1300.920864],[1834.226947,1300.712955],[1833.988834,1300.531493],[1833.68771,1300.349223],[1833.128267,1300.097362],[1832.43863,1299.872556],[1831.359072,1299.593904],[1830.37888,1299.403511],[1829.668572,1299.313248],[1828.869116,1299.259604],[1827.979494,1299.240964],[1826.665019,1299.251465]],[[1847.567082,1341.899773,"4218-067",false],[1844.863301,1341.296384,"4218-066",false],[1842.301787,1340.447001,"4218-065",false],[1840.288191,1338.825432,"4218-051",false],[1839.019357,1336.533601,"4218-052",false],[1838.258899,1333.965256,"4218-053",false],[1837.891054,1331.311546,"4218-010",true],[1838.519646,1328.270208,"4218-054",false],[1838.802629,1325.261419,"4218-055",false],[1839.052424,1322.225788,"4218-056",false],[1838.977334,1319.182131,"4218-011",true],[1837.960067,1317.38911,"4218-057",false],[1836.710839,1315.626938,"4218-058",false],[1835.864013,1313.841707,"4218-014",true],[1836.055419,1311.681264,"4218-059",false],[1836.609041,1308.786804,"4218-060",false],[1836.893717,1307.410468,"4218-061",false],[1837.044166,1305.24511,"4218-012",true],[1835.441924,1302.609265,"4218-016",true],[1834.512358,1301.000034,"4218-013",true],[1832.177022,1299.799818,"4218-062",false],[1829.583369,1299.305266,"4218-063",false],[1826.665019,1299.251465,"4218-064",false]]],["#0853a1",[[1826.737714,1307.602641],[1830.370565,1306.988616],[1832.94663,1306.494835],[1833.875146,1306.28615],[1834.706879,1306.071952],[1835.440996,1305.853929],[1836.162674,1305.605793],[1837.154877,1305.194529],[1838.191741,1304.664642],[1839.123699,1304.11935],[1841.850509,1302.428992],[1842.830595,1301.872604],[1843.78757,1301.371639],[1844.762659,1300.908619],[1845.716239,1300.505459],[1846.688865,1300.145477],[1847.721248,1299.817143],[1848.680494,1299.559516],[1849.649459,1299.34421],[1850.625602,1299.172061],[1851.651292,1299.038022],[1852.681053,1298.944871],[1853.849026,1298.878706],[1855.15528,1298.840207],[1856.915077,1298.819677]],[[1826.737714,1307.602641,"Bay-U5-01",false],[1829.227194,1307.188142,"Bay-U5-02",false],[1831.810213,1306.722462,"Bay-U5-03",false],[1834.66632,1306.083132,"Bay-U5-04",false],[1837.044166,1305.24511,"4218-012",true],[1839.680134,1303.774304,"Bay-U5-06",false],[1841.043695,1302.916046,"4218-035",true],[1843.143012,1301.704237,"Bay-U5-08",false],[1845.424383,1300.623488,"Bay-U5-09",false],[1847.807648,1299.792092,"Bay-U5-10",false],[1850.268346,1299.229893,"Bay-U5-11",false],[1852.675043,1298.945314,"Bay-U5-12",false],[1854.793943,1298.847996,"Bay-U5-13",false],[1856.915077,1298.819677,"Bay-U5-14",false]]],["#b02051",[[1992.706596,581.031647],[1993.364057,582.137886],[1993.806491,582.942986],[1994.074264,583.481046],[1994.598302,584.638861],[1994.865185,585.176905],[1995.108595,585.593395],[1995.352362,585.937723],[1995.556163,586.176037],[1995.816978,586.429941],[1996.058605,586.625644],[1996.359497,586.826855],[1996.678591,586.997232],[1996.964797,587.117422],[1997.26115,587.212606],[1997.566163,587.281701],[1998.036655,587.3347],[1998.572121,587.329177],[1999.114103,587.270159],[1999.763108,587.149751],[2000.607395,586.943864],[2001.320307,586.727141],[2001.962624,586.482017],[2002.540161,586.207619],[2003.053212,585.909252],[2003.499252,585.59627],[2003.919597,585.241067],[2004.270908,584.883312],[2004.591675,584.487964],[2004.867459,584.06111],[2005.054696,583.666781],[2005.168809,583.269189],[2005.195051,583.023628],[2005.187537,582.830856],[2005.153843,582.642291],[2005.077879,582.41261],[2004.968274,582.189637],[2004.829277,581.973382],[2004.480099,581.56108],[2003.976181,581.101997],[2003.211905,580.518457],[2002.464109,580.001563],[2001.423359,579.339539],[2001.030834,579.058606],[2000.597638,578.669987],[2000.300524,578.299678],[2000.134344,578.02521],[1999.968648,577.682797],[1999.810808,577.269885],[1999.680017,576.842941],[1999.531797,576.250103],[1999.410023,575.663209],[1999.313705,575.080186],[1999.248345,574.550297],[1999.200912,573.964084],[1999.174228,573.265076],[1999.188601,571.528485],[1999.257745,570.447361],[1999.316139,570.020493],[1999.399514,569.598529],[1999.509419,569.182212],[1999.661249,568.720888],[1999.838656,568.267274],[2000.037207,567.821647],[2000.506079,566.907667],[2001.521831,565.133569],[2001.930019,564.375136],[2002.345524,563.496642],[2002.659277,562.684938],[2002.803444,562.215229],[2002.903511,561.792846],[2002.970542,561.36847],[2002.99711,560.997455],[2002.989282,560.628474],[2002.952078,560.31507],[2002.873261,559.953735],[2002.760849,559.597506],[2002.574925,559.147755],[2002.352185,558.708221],[2002.074321,558.233046],[2001.717111,557.682829],[2001.341609,557.154],[2000.947197,556.644656],[2000.533094,556.152869],[2000.09869,555.676707],[1999.296669,554.875083],[1998.338393,553.996429],[1997.277641,553.073541],[1995.294893,551.399042],[1994.523979,550.720378],[1993.736007,549.980763],[1992.658063,548.918327]],[[1992.706596,581.031647,"26069-082",false],[1994.083641,583.500885,"26069-081",false],[1995.411447,586.011079,"26069-080",false],[1997.731732,587.307492,"26069-001",true],[2000.075023,587.078795,"26069-018",false],[2002.276494,586.340094,"26069-019",false],[2004.445859,584.677574,"26069-020",false],[2005.192687,582.889694,"26069-002",true],[2003.417732,580.669131,"26069-021",false],[2002.180744,579.81886,"26069-022",false],[2000.437012,578.4857,"26069-023",false],[1999.570304,576.415091,"26069-024",false],[1999.2184,574.219428,"26069-025",false],[1999.178068,571.990119,"26069-026",false],[1999.362894,569.766628,"26069-014",true],[2000.243598,567.401608,"26069-027",false],[2001.481721,565.20483,"26069-028",false],[2002.573942,562.925814,"26069-029",false],[2002.97335,560.463076,"26069-003",true],[2001.957269,558.047075,"26069-030",false],[2000.360151,555.958855,"26069-031",false],[1998.472201,554.115862,"26069-032",false],[1996.471694,552.391818,"26069-017",true],[1994.513364,550.710736,"26069-033",false],[1992.658063,548.918327,"26069-004",true]]],["#4445ae",[[1973.914819,582.603267],[1974.724825,580.895483],[1975.627981,578.868177],[1975.924439,578.296886],[1976.203984,577.842514],[1976.421797,577.539478],[1976.692714,577.20973],[1976.94776,576.936474],[1977.258317,576.642557],[1977.545502,576.402227],[1977.889877,576.147736],[1978.576022,575.729405],[1979.40068,575.326768],[1981.600849,574.379097],[1984.221817,573.093112],[1985.695538,572.419418],[1988.244083,571.343233],[1989.005704,571.058686],[1989.725798,570.828394],[1990.299531,570.679877],[1990.828001,570.574284],[1991.415688,570.488082],[1992.008018,570.428088],[1993.090175,570.368725],[1995.895846,570.29798],[1996.814173,570.245689],[1997.632603,570.177191],[1998.06769,570.122475],[1998.495621,570.045011],[1998.860341,569.952301],[1999.163123,569.850063],[1999.549118,569.675263],[1999.914258,569.457211],[2000.303683,569.170292],[2000.714926,568.813934],[2001.263617,568.278928],[2001.863011,567.648417],[2003.152053,566.158507],[2003.474291,565.81001],[2003.906018,565.411294],[2004.351744,565.086109],[2004.693326,564.889469],[2005.05189,564.728116],[2005.42077,564.61068],[2005.74011,564.551518],[2006.057931,564.5364],[2006.370216,564.570082],[2006.674819,564.650272],[2007.019097,564.793984],[2007.303516,564.952705],[2007.621447,565.170191],[2007.92287,565.412619],[2008.245448,565.707896],[2008.546206,566.017211],[2008.862617,566.380148],[2009.474923,567.189562],[2009.862845,567.771672],[2010.228719,568.375078],[2011.140673,570.074774],[2011.442458,570.596901],[2011.710901,571.004458],[2012.364855,571.914394],[2012.617889,572.312873],[2012.765411,572.58944],[2012.892184,572.876777],[2013.083755,573.478122],[2013.17431,573.946121],[2013.222795,574.475873],[2013.22055,574.955472],[2013.168786,575.485073],[2012.999737,576.322505],[2012.369366,578.55888],[2011.863083,580.676586],[2011.80521,581.075067],[2011.778463,581.522056],[2011.786379,581.972194],[2011.823921,582.424132],[2011.91666,583.057304],[2012.053798,583.73248],[2012.280502,584.663926],[2012.541112,585.619839],[2012.800478,586.476787],[2013.069384,587.285425],[2013.939728,589.631699],[2014.249174,590.536666],[2014.517132,591.493373],[2014.686417,592.372632],[2014.737331,592.816208],[2014.762071,593.262693],[2014.758077,593.712273],[2014.726941,594.164615],[2014.612617,595.028768],[2014.252017,597.070665],[2014.152913,597.960975],[2014.138586,598.355501],[2014.148781,598.745384],[2014.181722,599.087562],[2014.239925,599.425205],[2014.347899,599.840982],[2014.491272,600.250455],[2014.665977,600.654346],[2014.889482,601.093045],[2015.140559,601.526833],[2015.465427,602.034479],[2016.340295,603.270675]],[[1973.914819,582.603267,"26069-013",false],[1975.029784,580.216061,"26069-034",false],[1976.189473,577.864164,"26069-035",false],[1978.035095,576.050229,"26069-005",true],[1981.079106,574.615067,"26069-036",false],[1984.107884,573.147806,"26069-037",false],[1987.181965,571.781088,"26069-038",false],[1990.354726,570.667445,"26069-015",true],[1992.606069,570.388808,"26069-039",false],[1994.877328,570.332039,"26069-040",false],[1997.144794,570.221162,"26069-041",false],[1999.362894,569.766628,"26069-014",true],[2001.100188,568.443088,"26069-042",false],[2002.58717,566.825386,"26069-043",false],[2004.083093,565.272035,"26069-044",false],[2006.152722,564.541294,"26069-006",true],[2008.008884,565.487818,"26069-045",false],[2009.288513,566.929115,"26069-046",false],[2010.512351,568.882896,"26069-047",false],[2011.555716,570.775351,"26069-048",false],[2012.722234,572.503267,"26069-007",true],[2013.208431,575.138151,"26069-077",false],[2012.573264,577.813908,"26069-078",false],[2011.900087,580.50091,"26069-079",true],[2011.875485,582.809316,"Yen-U2-02",false],[2012.415162,585.171002,"Yen-U2-03",false],[2013.241737,587.768559,"Yen-U2-04",false],[2014.149827,590.232092,"Yen-U2-05",false],[2014.70158,592.484521,"Yen-U2-06",true],[2014.648522,594.798441,"Yen-U2-07",false],[2014.249659,597.086546,"Yen-U2-08",false],[2014.214831,599.297929,"Yen-U2-09",false],[2015.03521,601.350456,"Yen-U2-10",false],[2016.340295,603.270675,"Yen-U2-11",false]]],["#bf5400",[[2012.722234,572.503267],[2010.935841,573.268365],[2010.303049,573.570136],[2009.783785,573.848463],[2009.380961,574.101056],[2009.006915,574.383473],[2008.705323,574.665149],[2008.437154,574.978758],[2008.145371,575.409013],[2007.895162,575.871079],[2007.639707,576.451429],[2007.404784,577.091395],[2007.217428,577.689938],[2007.052979,578.308478],[2006.53589,580.668664],[2006.387688,581.153261],[2006.206877,581.602534],[2006.066139,581.878441],[2005.907869,582.132754],[2005.730632,582.362895],[2005.567208,582.534155],[2005.388296,582.684859],[2005.192713,582.813162],[2004.97978,582.917741],[2004.751548,583.000121],[2004.510573,583.0624],[2004.207666,583.11303],[2003.622652,583.144266],[2003.01261,583.105021],[2002.188325,582.977712],[2001.355799,582.791005],[2000.552001,582.554589],[1999.704811,582.249433],[1998.912417,581.906378],[1998.381814,581.633466],[1997.871299,581.326245],[1997.387534,580.981843],[1996.929708,580.604315],[1996.376499,580.088564],[1995.772482,579.469987],[1995.192629,578.830854],[1994.638297,578.171304],[1994.078303,577.447615],[1993.546301,576.698848],[1993.039321,575.923977],[1992.378532,574.847262],[1991.701214,573.714495],[1991.305392,573.000677],[1990.978123,572.324774],[1990.695012,571.636973],[1990.376649,570.734315],[1990.044405,569.655461],[1989.78196,568.661503],[1989.574414,567.71069],[1989.308352,566.1134],[1988.909022,562.949607],[1988.549288,560.48758],[1988.366016,559.473894],[1988.16316,558.691896],[1987.902701,557.986586],[1987.554925,557.256019],[1987.242539,556.685378],[1986.448015,555.332273],[1985.978256,554.493717],[1985.353107,553.313081],[1984.503636,551.649382],[1984.2698,551.1456],[1984.084994,550.688243],[1983.950016,550.279388],[1983.850359,549.869073],[1983.803273,549.560795],[1983.78338,549.252378],[1983.793746,548.944115],[1983.834635,548.636354],[1983.902732,548.329515],[1984.011836,547.973266],[1984.304129,547.268952],[1984.84342,546.243003],[1985.629918,544.89281],[1986.508055,543.486553],[1987.749206,541.581442]],[[2012.722234,572.503267,"26069-007",true],[2010.600239,573.425102,"26069-049",false],[2008.714888,574.655193,"26069-050",false],[2007.527971,576.742961,"26069-051",false],[2006.134784,581.751995,"26069-052",false],[2005.192687,582.889694,"26069-002",true],[2002.612072,583.050607,"26069-053",false],[2000.094879,582.396727,"26069-054",false],[1997.728767,581.230706,"26069-008",true],[1996.09546,579.806544,"26069-055",false],[1994.653351,578.189921,"26069-056",false],[1993.372379,576.439816,"26069-057",false],[1992.209695,574.567303,"26069-058",false],[1991.132751,572.658049,"26069-059",false],[1990.354726,570.667445,"26069-015",true],[1989.694118,568.283014,"26069-060",false],[1989.270984,565.843556,"26069-061",false],[1988.966077,563.382793,"26069-062",false],[1988.616645,560.929391,"26069-063",false],[1988.102684,558.506418,"26069-016",true],[1986.494453,555.412391,"26069-064",false],[1984.856583,552.348384,"26069-065",false],[1983.785721,549.069296,"26069-009",true],[1984.747,546.416857,"26069-066",false],[1986.196807,543.976375,"26069-067",false],[1987.749206,541.581442,"26069-010",true]]],["#128243",[[1974.074564,563.730827],[1976.698396,562.710675],[1981.981405,560.612362],[1983.753297,559.940178],[1985.130171,559.450414],[1986.364274,559.046426],[1989.51764,558.06168],[1992.394875,557.119027],[1993.546783,556.761271],[1994.287306,556.557515],[1994.922017,556.40919],[1995.554136,556.292443],[1996.187095,556.206204],[1996.880528,556.142165],[1997.58913,556.103447],[1998.14245,556.096228],[1998.581085,556.117971],[1999.008397,556.175336],[1999.367383,556.262852],[1999.707432,556.392432],[1999.980648,556.541293],[2000.27864,556.755407],[2000.556869,557.005029],[2000.854146,557.322937],[2001.200659,557.750766],[2001.589295,558.280743],[2001.984842,558.864219],[2002.97335,560.463076]],[[1974.074564,563.730827,"26069-011",true],[1976.865786,562.644553,"26069-068",false],[1979.646628,561.531835,"26069-069",false],[1982.43473,560.437609,"26069-070",false],[1985.247894,559.410469,"26069-071",false],[1988.102684,558.506418,"26069-016",true],[1990.3974,557.777188,"26069-072",false],[1992.685047,557.025973,"26069-073",false],[1995.030939,556.386754,"26069-074",false],[1997.398978,556.11148,"26069-075",false],[1999.755382,556.415368,"26069-012",true],[2001.251659,557.81777,"26069-076",false],[2002.97335,560.463076,"26069-003",true]]],["#0853a1",[[2019.943562,575.908364],[2018.476956,576.695537],[2017.394933,577.250608],[2014.452784,578.639902],[2013.819821,578.984927],[2013.24705,579.34358],[2012.700249,579.746424],[2012.185291,580.203372],[2011.73835,580.68699],[2010.874473,581.780387],[2010.506928,582.201408],[2010.079137,582.591833],[2009.866682,582.739943],[2009.680666,582.84451],[2009.445215,582.944487],[2009.194824,583.01352],[2008.929094,583.050642],[2008.603015,583.059318],[2007.966469,583.002244],[2006.489791,582.756827],[2006.185377,582.739204],[2005.8684,582.758416],[2005.511289,582.841406],[2005.229245,582.981723],[2005.019887,583.17192],[2004.83193,583.454764],[2004.732212,583.677524],[2004.651539,583.923355],[2004.544679,584.471769],[2004.509476,585.078506],[2004.542569,585.720576],[2004.635142,586.412913],[2004.778251,587.115074],[2004.949743,587.773308],[2005.391616,589.284166],[2005.560497,590.020222],[2005.619063,590.426502],[2005.643095,590.771842],[2005.638596,591.164861],[2005.605228,591.539441],[2005.538177,591.959538],[2005.432051,592.425921],[2005.296566,592.89627],[2005.120798,593.413274],[2004.742553,594.369441],[2003.683051,596.825952],[2003.396737,597.571746],[2003.17438,598.228883],[2002.976725,598.928602],[2002.835884,599.583191],[2002.749578,600.192707],[2002.712696,600.800641],[2002.727572,601.363572],[2002.79014,601.924965],[2002.90516,602.528006],[2003.075887,603.17259],[2003.287794,603.815846],[2003.567476,604.543595],[2003.915751,605.355811],[2004.404472,606.423533]],[[2019.943562,575.908364,"Yen-U5-01",false],[2017.707947,577.093449,"Yen-U5-02",false],[2015.696087,578.047249,"Yen-U5-03",false],[2013.536564,579.155623,"Yen-U5-04",false],[2011.900087,580.50091,"26069-079",true],[2009.972901,582.669738,"Yen-U5-06",false],[2006.603209,582.769918,"Yen-U5-07",false],[2005.192687,582.889694,"26069-002",true],[2004.577085,586.024548,"Yen-U5-09",false],[2005.245107,588.771015,"Yen-U5-10",false],[2005.633177,591.252599,"Yen-U5-11",true],[2005.015958,593.693524,"Yen-U5-12",false],[2003.982903,596.10975,"Yen-U5-13",false],[2003.099671,598.475629,"Yen-U5-14",false],[2002.716741,601.165633,"Yen-U5-15",false],[2003.290344,603.822943,"Yen-U5-16",false],[2004.404472,606.423533,"Yen-U5-17",false]]],["#9a389b",[[1987.626759,590.321433],[1989.337188,591.331426],[1990.628249,592.062592],[1991.852612,592.714193],[1992.920443,593.237161],[1993.752797,593.589511],[1994.503585,593.843149],[1995.164764,593.999842],[1995.819535,594.077404],[1996.250026,594.077482],[1996.634927,594.037302],[1997.049203,593.947245],[1997.460092,593.813476],[1997.86608,593.644134],[1998.308791,593.425921],[2000.037471,592.441714],[2000.821768,592.050127],[2001.287293,591.865137],[2001.761301,591.713179],[2002.286612,591.580814],[2002.818918,591.47871],[2003.626945,591.371939],[2004.57763,591.298656],[2006.473068,591.223827],[2007.90726,591.195591],[2008.990798,591.20585],[2009.99837,591.250143],[2010.875368,591.325672],[2011.6552,591.432283],[2012.598698,591.627504],[2013.420601,591.876662],[2014.159967,592.186992],[2014.512001,592.372365],[2014.813647,592.555347],[2015.420028,592.998852],[2016.051661,593.567247],[2016.708922,594.259943],[2017.578918,595.275926]],[[1987.626759,590.321433,"Yen-U6-01",false],[1989.625795,591.498075,"Yen-U6-02",false],[1991.659018,592.614285,"Yen-U6-03",false],[1993.855272,593.628151,"Yen-U6-04",false],[1996.217102,594.079034,"Yen-U6-05",false],[1998.494162,593.326538,"Yen-U6-06",false],[2000.883365,592.023452,"Yen-U6-07",false],[2003.319423,591.406698,"Yen-U6-08",false],[2005.633177,591.252599,"Yen-U5-11",true],[2007.851026,591.195935,"Yen-U6-10",false],[2009.665704,591.231234,"Yen-U6-11",false],[2012.265422,591.548945,"Yen-U6-12",false],[2014.70158,592.484521,"Yen-U2-06",true],[2016.248648,593.765145,"Yen-U6-14",false],[2017.578918,595.275926,"Yen-U6-15",false]]],["#b02051",[[730.385445,1973.233449],[729.365195,1969.921803],[729.152891,1969.087499],[729.027315,1968.40458],[728.956136,1967.609013],[728.922021,1965.726585],[728.773754,1963.606165],[728.767268,1962.950801],[728.800249,1962.355135],[728.879794,1961.771119],[729.000128,1961.255841],[729.189075,1960.709903],[729.429192,1960.183309],[729.683353,1959.718398],[730.022394,1959.173991],[731.451877,1957.096049],[731.705638,1956.667505],[731.897788,1956.278339],[732.045448,1955.881551],[732.1361,1955.477265],[732.160894,1955.117653],[732.132208,1954.701586],[732.065698,1954.334803],[731.952498,1953.914566],[731.791221,1953.443193],[731.567942,1952.873665],[731.270066,1952.166321],[731.019982,1951.626789],[730.773008,1951.150141],[730.501121,1950.687881],[729.940849,1949.891813],[728.240054,1947.721359],[727.659108,1947.090935],[726.97654,1946.474475],[726.340501,1945.961321],[725.775911,1945.534984],[725.285014,1945.199706],[724.824023,1944.926071],[724.345772,1944.690639],[723.850953,1944.493505],[723.29066,1944.316071],[722.717034,1944.174677],[721.973245,1944.038298],[721.112108,1943.928355],[716.820264,1943.555591],[716.118439,1943.537463],[715.52651,1943.557474],[714.886142,1943.622628],[714.30824,1943.725687],[713.895708,1943.828653],[713.491392,1943.956659],[713.106789,1944.106692],[712.760353,1944.26809],[712.385536,1944.470517],[712.020182,1944.694142],[711.228097,1945.257381],[710.51065,1945.83773],[709.652732,1946.582345],[704.403177,1951.338403]],[[730.385445,1973.233449,"26099-071",false],[729.583564,1970.66052,"26099-070",false],[728.985998,1968.05951,"26099-001",true],[728.934091,1966.004164,"26099-022",false],[728.772041,1963.55872,"26099-023",false],[728.979429,1961.329977,"26099-024",false],[729.912026,1959.344591,"26099-025",false],[731.20304,1957.474069,"26099-026",false],[732.139936,1955.449082,"26099-016",true],[731.588902,1952.925411,"26099-027",false],[730.43056,1950.57778,"26099-002",true],[729.194115,1948.941976,"26099-028",false],[727.923574,1947.362308,"26099-029",false],[726.396291,1946.005014,"26099-030",false],[724.708198,1944.864484,"26099-015",true],[721.91704,1944.02976,"26099-031",false],[718.956069,1943.742649,"26099-032",false],[715.997953,1943.538631,"26099-003",true],[713.106789,1944.106692,"26099-033",false],[710.620746,1945.745622,"26099-034",false],[708.376924,1947.741554,"26099-035",false],[706.39044,1949.54581,"26099-068",false],[704.403177,1951.338403,"26099-069",false]]],["#4445ae",[[707.357667,1954.881088],[708.602257,1954.021786],[709.480231,1953.388836],[712.254126,1951.254412],[713.757802,1950.138496],[714.963148,1949.295593],[715.977543,1948.65061],[716.590089,1948.299799],[717.16416,1948.002364],[717.746699,1947.735165],[718.288277,1947.520864],[718.837241,1947.339647],[719.393546,1947.194652],[719.90497,1947.094939],[720.472846,1947.020674],[721.045288,1946.983632],[721.568789,1946.982359],[722.09433,1947.011887],[722.672627,1947.07841],[723.24826,1947.178213],[723.818258,1947.308832],[724.379652,1947.467805],[724.979173,1947.671159],[725.613761,1947.928818],[726.235382,1948.230342],[726.799981,1948.551489],[728.056365,1949.348323],[728.665635,1949.70353],[732.33507,1951.546534],[732.947831,1951.814505],[733.532439,1952.019684],[734.104282,1952.167569],[734.73114,1952.273565],[735.651194,1952.347859],[736.793108,1952.360394],[738.484886,1952.305107],[739.824284,1952.203389],[744.301613,1951.640065],[745.102395,1951.501127],[747.254993,1951.066805],[748.111976,1950.931498],[749.33999,1950.76741]],[[707.357667,1954.881088,"26099-004",true],[709.386542,1953.458109,"26099-036",false],[711.352569,1951.947466,"26099-018",true],[713.696086,1950.183167,"26099-037",false],[716.187557,1948.526711,"26099-038",false],[718.855864,1947.334162,"26099-039",false],[721.687474,1946.986358,"26099-040",false],[724.538477,1947.518227,"26099-017",true],[726.523059,1948.388255,"26099-041",false],[728.432106,1949.573226,"26099-042",false],[730.43056,1950.57778,"26099-002",true],[732.849952,1951.774976,"26099-043",false],[735.085248,1952.311647,"26099-005",true],[737.47709,1952.345147,"26099-044",false],[739.863732,1952.199273,"26099-045",false],[742.238949,1951.89069,"26099-046",false],[744.587277,1951.594934,"26099-047",false],[746.969419,1951.118349,"26099-048",false],[749.33999,1950.76741,"26099-006",true]]],["#bf5400",[[743.154598,1934.588282],[740.740892,1934.266105],[738.995624,1934.093035],[738.144274,1934.04063],[737.381776,1934.016638],[736.66376,1934.017838],[735.990885,1934.044051],[735.318832,1934.098425],[734.692811,1934.177935],[734.068437,1934.288375],[733.446159,1934.432834],[732.826432,1934.614403],[732.256497,1934.819459],[731.744444,1935.043771],[731.295129,1935.282125],[730.909578,1935.528409],[730.585875,1935.775965],[730.288338,1936.049648],[730.020915,1936.350992],[728.387438,1938.661457],[726.837005,1940.787645],[726.227876,1941.67354],[725.879742,1942.222375],[725.578591,1942.739215],[725.325882,1943.220534],[725.120183,1943.663074],[724.939132,1944.114493],[724.78664,1944.574806],[724.678206,1944.991447],[724.588294,1945.467898],[724.514756,1946.166652],[724.503481,1946.926623],[724.560773,1947.740814],[724.679447,1948.548416],[724.898961,1949.559519],[725.114389,1950.284874],[725.231741,1950.582447],[725.369622,1950.868154],[725.654957,1951.310876],[725.933641,1951.632687],[726.247784,1951.928498],[726.631878,1952.233872],[727.081097,1952.544046],[727.541413,1952.829034],[728.104767,1953.145526],[730.127029,1954.168814],[730.93178,1954.614215],[731.389997,1954.900593],[731.78871,1955.17742],[732.139936,1955.449082],[732.497004,1955.757703],[733.116802,1956.361395],[734.346099,1957.660601],[734.925051,1958.301713],[735.371605,1958.84222],[735.915922,1959.582444],[736.514084,1960.487453],[736.993198,1961.27495],[737.339009,1961.943304],[737.503971,1962.337259],[737.62323,1962.690884],[737.718116,1963.05282],[737.799955,1963.474814],[737.857268,1963.903585],[737.897433,1964.391285],[737.922391,1965.479905],[737.880078,1966.829814],[737.757219,1968.549418],[737.570816,1970.484824],[737.277613,1973.068367]],[[743.154598,1934.588282,"Hav-U3-01",false],[740.360094,1934.222248,"Hav-U3-02",false],[737.549809,1934.019873,"Hav-U3-03",false],[734.938167,1934.143254,"Hav-U3-04",false],[732.120717,1934.874802,"Hav-U3-05",false],[729.886814,1936.530922,"26099-007",true],[727.980997,1939.223215,"26099-049",false],[726.089107,1941.88746,"26099-050",false],[724.708198,1944.864484,"26099-015",true],[724.538477,1947.518227,"26099-017",true],[724.857867,1949.392072,"26099-051",false],[725.525366,1951.129557,"26099-008",true],[726.974033,1952.473448,"26099-052",false],[728.702312,1953.455546,"26099-053",false],[730.479299,1954.356552,"26099-054",false],[732.139936,1955.449082,"26099-016",true],[733.747577,1957.025191,"26099-055",false],[735.254618,1958.69506,"26099-056",false],[736.547584,1960.540301,"26099-057",false],[737.571645,1962.527544,"26099-009",true],[737.921832,1965.157085,"26099-058",false],[737.815915,1967.814858,"26099-019",true],[737.57558,1970.439851,"26099-059",false],[737.277613,1973.068367,"26099-010",true]]],["#128243",[[740.132339,1939.738095],[738.80787,1941.38048],[736.967145,1943.579849],[736.431945,1944.258196],[735.947131,1944.910176],[735.422588,1945.67431],[735.060814,1946.282609],[734.779533,1946.867356],[734.567821,1947.478485],[734.465779,1947.956502],[734.413857,1948.505661],[734.418792,1949.064082],[734.478771,1949.6761],[734.630652,1950.482271],[735.075626,1952.26318],[735.165074,1952.782271],[735.417137,1954.565346],[735.538842,1955.119525],[735.705262,1955.669877],[735.873842,1956.092358],[736.048908,1956.438474],[736.251104,1956.753919],[736.481772,1957.030403],[736.703168,1957.230096],[736.9472,1957.390186],[737.212913,1957.510674],[737.547332,1957.606132],[737.852318,1957.653623],[738.171844,1957.673426],[738.503644,1957.669334],[738.903236,1957.639417],[739.728905,1957.521577],[741.925656,1957.118747],[742.545728,1957.047192],[743.082864,1957.028357],[743.58786,1957.067302],[744.054284,1957.177059],[744.524321,1957.380759],[745.002065,1957.681026],[745.650279,1958.199876],[746.228716,1958.765712],[746.686842,1959.32085],[746.892623,1959.61913],[747.079613,1959.931067],[747.290598,1960.351298],[747.512321,1960.888531],[748.098869,1962.624356],[748.384528,1963.382783],[748.741473,1964.227531],[749.254376,1965.35706]],[[740.132339,1939.738095,"26099-011",true],[738.585211,1941.649199,"26099-060",false],[737.004774,1943.533488,"26099-021",true],[735.809447,1945.103335,"26099-020",true],[734.486812,1947.83227,"26099-012",true],[734.560033,1950.155627,"26099-061",false],[735.085248,1952.311647,"26099-005",true],[735.50654,1954.989189,"26099-062",false],[736.796574,1957.29808,"26099-013",true],[739.657447,1957.533791,"26099-063",false],[742.250525,1957.076301,"26099-064",false],[745.259255,1957.874387,"26099-065",false],[747.082669,1959.936584,"26099-066",false],[748.108919,1962.652978,"26099-067",false],[749.254376,1965.35706,"26099-014",true]]]]];
function rrEarlierLabel(open,n){
 const a=open?['Hide earlier','Masquer les','stops','arrêts']:[n+' earlier',n+' arrêts','stops','précédents'];
 return `<span data-rr-fr="${a[1]}">${a[0]}</span> <span class="rr-fold-tail"><span data-rr-fr="${a[3]}">${a[2]}</span>${RR_DISCLOSURE_CHEVRON}</span>`;
}
function rrIndoorView(){return typeof rrPlanPxPerKm==='function'&&rrPlanMode&&rrPlanPxPerKm()>=RR_PLAN_SHOW_PX_PER_KM}
function rrTubeRow(name){
 const link=rrProposedMetro[S.get(name)?.station_id];if(!link)return '';
 const [city,system,lines,,stop]=link,n=lines.length,place=stop?stop+' · ':'';
 const icon=rrConnRow(['metro',system],name).split('station-conn-row">')[1].split('<span class="station-svc-name">')[0];
 return `<button type="button" class="station-svc station-conn metro-connection" data-mode="metro" aria-expanded="false"><span class="station-conn-row">${icon}<span class="station-svc-name"><span data-rr-fr="${city==='Vindelle'?'Métro de Vindelle':system}">${system}</span><span class="fac-count" data-rr-fr="${place}${n} ligne${n===1?'':'s'}">${place}${n} line${n===1?'':'s'}</span></span></span></button>`;
}
function rrTubeTimes(name){
 const [city,system,lines]=rrProposedMetro[S.get(name).station_id];
 const rows=lines.map(([label,colour,services])=>`<tbody><tr><th scope="rowgroup" colspan="3">${rrTubeChip(city,label,colour)}</th></tr>${services.map(([to,first,last])=>`<tr class="route-firstlast"><th scope="row"${to==='Outer district'?' data-rr-fr="Périphérie"':''}>${to}</th><td>${rrDailyTime(first)}</td><td>${rrDailyTime(last)}</td></tr>`).join('')}</tbody>`).join('');
 return `<div class="fac-detail fac-locs-panel tube-detail"><table class="rr-firstlast" aria-label="${system}"><thead><tr><th scope="col" data-rr-fr="Direction">Towards</th><th scope="col" data-rr-fr="Premier">First</th><th scope="col" data-rr-fr="Dernier">Last</th></tr></thead>${rows}</table></div>`;
}
let rrInCity=[],rrMetroBand=-1;
const rrCityBounds=rrTubeRoutes.map(([ink,points,stops])=>({...rrBounds(points),ink,points,stops}));
function rrMetroView(sc,fresh){
 const px=sc*RR_UNITS_PER_KM,band=px<8?0:px<17?1:2;
 if(band===rrMetroBand&&(!fresh||!band))return;
 rrMetroBand=band;
 const g=$('metroContext');g.replaceChildren();
 rrInCity=band?rrCityBounds.filter(rrInWindow):[];
 const normal=[],transfer=[],drawn=new Set();
 for(const r of rrInCity){
  g.append(se('path',{d:'M'+r.points.join('L'),stroke:r.ink,style:'--line-ink:'+r.ink,'stroke-width':band===1?1.2:1.55,'vector-effect':'non-scaling-stroke','stroke-linejoin':'round',fill:'none'}));
  if(band===2)for(const [x,y,id,multi]of r.stops){
   if(drawn.has(id)||x<rrWindow.x0||x>rrWindow.x1||y<rrWindow.y0||y>rrWindow.y1)continue;
   drawn.add(id);(multi?transfer:normal).push('M'+x+' '+y+'h.00001');
  }
 }
 // Screen-sized dots and open interchange rings, one mark per physical site.
 for(const [list,width,ink] of [[normal,3.4,'var(--ink-soft)'],[transfer,6.4,'var(--ink-strong)'],[transfer,3.6,'var(--map-land)']]){
  if(list.length)g.append(se('path',{d:list.join(''),fill:'none',stroke:ink,'stroke-width':width,'stroke-linecap':'round','vector-effect':'non-scaling-stroke'}));
 }
}
function rrTubeSystem(name){
 const [city,system]=rrProposedMetro[S.get(name).station_id];
 const fr=city==='Vindelle'?'Métro de Vindelle':system;
 return `<span data-rr-fr="${fr}">${rrActiveLocale==='fr'?fr:system}</span>`;
}
let rrTubeEntered=false;
function rrTubeClear(){
 if(rrPlanFocus?.conn==='metro'){rrPlanListSel=null;rrPlanDismissCard();if(rrTubeEntered&&rrPlanMode)rrPlanExit()}
 rrTubeEntered=false;
}
function rrTubeMapped(name){
 return rrPlans.get(name)?.connections?.some(c=>c.mode==='metro');
}
function rrTubeLocate(name){
 if(currentStation!==name||!rrTubeMapped(name))return;
 rrPlanListSel=null;
 rrTubeEntered=!rrPlanMode;
 rrOpenStationPlan(name,{conn:'metro'});
}
function rrTubeResume(){
 const open=detail.querySelector('.metro-connection[aria-expanded="true"]');
 if(open&&app.classList.contains('phone-map')&&open.dataset.tubeStation===currentStation){delete open.dataset.tubeStation;rrTubeLocate(currentStation)}
}
function rrTubeSelect(name,tile){
 rrPlanFacPanel(tile,rrTubeTimes(name));
 if(tile.getAttribute('aria-expanded')!=='true'){delete tile.dataset.tubeStation;rrTubeClear();return}
 if(!rrTubeMapped(name))return;
 tile.dataset.tubeStation=name;
 if(!rrPlanPhone()||app.classList.contains('phone-map'))rrTubeLocate(name);
}

function rrTubeChip(city,label,colour){
 const named=['Peiting','Mapleriver','Bayarfort'].includes(city);
 const fr='Ligne '+label,en=named?label+' line':'Line '+label;
 return `<span class="tube-chip" data-rr-fr="${fr}" style="--line-ink:${colour}">${rrActiveLocale==='fr'?fr:en}</span>`;
}
function rrTubeLines(name){
 const link=rrProposedMetro[S.get(name)?.station_id];
 if(!link?.[2]?.length)return {};
 const [city,,lines]=link;
 const h=lines.length===1?rrPlanFr('Line','Ligne'):rrPlanFr('Lines','Lignes');
 const body='<ul class="plan-facts plan-exit-to tube-lines">'+lines.map(([l,c])=>'<li>'+rrTubeChip(city,l,c)+'</li>').join('')+'</ul>';
 return {h,body};
}

let rrWindow=null,rrRiverPaths=[],rrLakes=[],rrWaterLevel=-1;
function rrBounds(points){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const [x,y] of points){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
 return {x0,y0,x1,y1};
}
function rrInWindow(b){
 return b.x1>=rrWindow.x0&&b.x0<=rrWindow.x1&&b.y1>=rrWindow.y0&&b.y0<=rrWindow.y1;
}
function rrDrawRivers(){
 const rivers=GRAPH.rivers||[],byWidth=new Map(),starts=new Map(),ends=new Set();
 // Rank whole river stems, not individual widths. Take the longest source
 // to outlet first, then let each tributary finish at its visible confluence.
 const reaches=rivers.map((points,i)=>{
  const km=Math.round((+(GRAPH.river_w||[])[i]||RR_RIVER_KM)*100)/100;
  let length=0;
  for(let j=1;j<points.length;j++)length+=Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1]);
  const reach={...rrBounds(points),points,km,length:length/RR_UNITS_PER_KM,level:5};
  ends.add(points.at(-1).join());
  starts.set(points[0].join(),reach);
  if(!byWidth.has(km))byWidth.set(km,[]);
  byWidth.get(km).push(reach);
  return reach;
 });
 for(const reach of reaches)reach.next=starts.get(reach.points.at(-1).join());
 const sources=reaches.filter(r=>!ends.has(r.points[0].join()));
 for(const source of sources){
  source.total=0;
  for(let r=source;r&&r.walk!==source;r=r.next){r.walk=source;source.total+=r.length}
 }
 for(const source of sources.sort((a,b)=>b.total-a.total)){
  let distance=0,width=0;
  for(let r=source;r&&!r.assigned;r=r.next){
   r.assigned=true;distance+=r.length;width=Math.max(width,r.km);
  }
  const level=distance>=110||distance>=50&&width>=.44?0:
   distance>=52||distance>=26&&width>=.3?1:
   distance>=24||width>=.29?2:distance>=11||width>=.18?3:distance>=5||width>=.12?4:5;
  // A long tributary can join a previously classified short branch. Keep
  // the entire downstream connection at least as visible as its feeder.
  for(let r=source;r&&r.level>level;r=r.next)r.level=level;
 }
 for(const r of reaches){delete r.walk;delete r.next;delete r.assigned}
 rrRiverPaths=[...byWidth].map(([km,parts])=>({km,parts,path:se('path',{class:'river','data-km':km}),width:1.6}));
 $('riverShape').replaceChildren(...rrRiverPaths.map(r=>r.path));
 rrLakes=[...(GRAPH.water||[]),...(GRAPH.lakes||[])].map(points=>{
  const b=rrBounds(points),size=Math.max(b.x1-b.x0,b.y1-b.y0)/RR_UNITS_PER_KM;
  return {...b,points,level:size>=9?0:size>=5?1:size>=3?2:size>=1.5?3:size>=.7?4:5};
 });
}
function rrWaterView(sc,fresh){
 const px=sc*RR_UNITS_PER_KM;
 const level=px<.6?0:px<1?1:px<1.6?2:px<2.5?3:px<4?4:5;
 const refresh=fresh||rrWaterLevel!==level;
 rrWaterLevel=level;
 if(refresh){
  const rings=rrLakes.filter(b=>b.level<=level&&rrInWindow(b)).map(b=>b.points);
  $('waterShape').setAttribute('d',rrRingsD(rings));
 }
 for(const river of rrRiverPaths){
  if(refresh){
   const visible=river.parts.filter(b=>b.level<=level&&rrInWindow(b));
   river.active=visible.length>0;
   if(!river.active){river.path.removeAttribute('d');continue}
   river.path.setAttribute('d',visible.map(b=>'M'+b.points.map(p=>p.join(' ')).join('L')).join(''));
  }
  if(!river.active)continue;
  const width=Math.round(Math.max(1.6,river.km*px)*100)/100;
  if(width===river.width)continue;
  river.width=width;river.path.style.strokeWidth=width+'px';
 }
}
const RR_MAP_DETAIL_ZOOMS = [1.7, 3, 5.2, 8.5];
const rrExpressStations = new Set();
function rrMapDetail() {
 let detail = 0;
 while (detail < RR_MAP_DETAIL_ZOOMS.length && zoom >= RR_MAP_DETAIL_ZOOMS[detail]) detail++;
 return detail;
}
const rrOverviewLayers = ['overviewMainline', 'overviewExpress', 'overviewRegio', 'overviewLocal'];
const rrSystemLayers = {mainline: ['sysMainline', 'sysMainlineHs'], regio: ['sysRegio'], local: ['sysLocal']};
let rrTrackLayerEdges;
function pathsByType() {
 if (rrTrackLayerEdges) return;
 $('landShape').setAttribute('d', rrRingsD(GRAPH.land));

 const borders = (GRAPH.railRegionBoundaries || []).map(line => 'M' + line.map(point => point.join(' ')).join('L'));
 $('railRegionBorders').setAttribute('d', borders.join(''));
 rrDrawRivers();
 const expressEdges = new Set();
 const expressPatterns = typeof RR_PATTERNS === 'undefined' ? [] : RR_PATTERNS.filter(p => p.type === 'Regio' && p.pat === 'RX');
 for (const pattern of expressPatterns) {
  for (const name of pattern.stops) rrExpressStations.add(name);
  const points = rrMapPath(pattern.mp);
  for (let i = 1; i < points.length; i++) expressEdges.add(rrTrackKey(points[i - 1], points[i]));
 }
 // Index the existing geometry once and build SVG paths only as their layers become visible.
 rrTrackLayerEdges = new Map([...rrOverviewLayers, ...Object.values(rrSystemLayers).flat()].map(id => [id, []]));
 const seen = new Set();
 for (const edge of E) {
  const [a, b, type, shared] = edge;
  const key = rrTrackKey(a, b);
  if (seen.has(key)) continue;
  seen.add(key);
  const highSpeed = type === 1 || type === 4;
  const mainline = highSpeed || type === 0 || shared === 1 || shared === 3 || shared === 4;
  const regional = type === 2 || shared === 1 || shared === 2 || shared === 3;
  const local = type === 3 || shared === 2 || shared === 3 || shared === 4;
  const detail = mainline ? 0 : expressEdges.has(key) ? 1 : regional ? 2 : 3;
  rrTrackLayerEdges.get(rrOverviewLayers[detail]).push(edge);
  if (mainline) rrTrackLayerEdges.get(highSpeed ? 'sysMainlineHs' : 'sysMainline').push(edge);
  if (regional) rrTrackLayerEdges.get('sysRegio').push(edge);
  if (local) rrTrackLayerEdges.get('sysLocal').push(edge);
 }
}
// Keep complete edges grouped by midpoint, with exact bounds including both
// endpoints. A segment crossing a tile edge is drawn once and never clipped.
const rrTrackTiles=new Map();
function rrTiles(id){
 if(rrTrackTiles.has(id))return rrTrackTiles.get(id);
 const cells=new Map();
 for(const e of rrTrackLayerEdges.get(id)){
  const [x,y]=P[e[0]],[u,v]=P[e[1]],key=Math.floor((x+u)/96)*65536+Math.floor((y+v)/96);
  let b=cells.get(key);
  if(!b)cells.set(key,b={x0:x,y0:y,x1:x,y1:y,edges:[]});
  b.x0=Math.min(b.x0,x,u);b.y0=Math.min(b.y0,y,v);
  b.x1=Math.max(b.x1,x,u);b.y1=Math.max(b.y1,y,v);
  b.edges.push(e);
 }
 const list=[...cells.values()];rrTrackTiles.set(id,list);return list;
}
function rrDrawTrackLayer(id){
 const chunks=[];
 for(const cell of rrTiles(id)){
  if(!rrInWindow(cell))continue;
  if(!cell.d){
   const parts=[];let prev=-1;
   for(const [a,b] of cell.edges){
    if(a!==prev)parts.push('M',P[a][0],' ',P[a][1]);
    parts.push('L',P[b][0],' ',P[b][1]);prev=b;
   }
   cell.d=parts.join('');cell.edges=null;
  }
  chunks.push(cell.d);
 }
 $(id).setAttribute('d',chunks.join(''));
}
let rrLoadedTracks=new Set(),rrLayerKey='';
function rrEnsureTrackLayers(detail){
 if(!rrTrackLayerEdges||!fit||!W||!H)return;
 const sc=fit*zoom;
 const l=-offX/sc,t=-offY/sc,r=l+W/sc,b=t+H/sc;
 const fresh=!rrWindow||l<rrWindow.x0||r>rrWindow.x1||t<rrWindow.y0||b>rrWindow.y1||
  sc>rrWindow.sc*1.95||W!==rrWindow.w||H!==rrWindow.h;
 if(fresh){
  const dx=Math.max(80,W*.33)/sc,dy=Math.max(80,H*.33)/sc;
  rrWindow={x0:l-dx,y0:t-dy,x1:r+dx,y1:b+dy,sc,w:W,h:H};
 }
 rrWaterView(sc,fresh);rrMetroView(sc,fresh);
 const sys=viewMode==='journeys'||selectedPath.length?'':app.dataset.sysFocus;
 const key=detail+'|'+sys;
 if(!fresh&&key===rrLayerKey)return;
 const layers=new Set([...rrOverviewLayers.slice(0,detail+1),...(rrSystemLayers[sys]||[])]);
 for(const id of rrLoadedTracks)if(!layers.has(id))$(id).removeAttribute('d');
 for(const id of layers)if(fresh||!rrLoadedTracks.has(id))rrDrawTrackLayer(id);
 rrLoadedTracks=layers;rrLayerKey=key;
}
const routeCache=new Map(),routeStopPathEnds=new Map();
// The train's real route on the map: the drawn links it runs on, exported by the builder ([link, from, to] pieces).
function rrMapPath(i){const out=[];for(const [k,a,b] of GRAPH.paths[i]){const ids=GRAPH.links[k],seg=a<=b?ids.slice(a,b+1):ids.slice(b,a+1).reverse();for(const p of seg)if(out[out.length-1]!==p)out.push(p)}return out}
function rrCallMapPoint(t,name){return t.callPoints?.[name]??S.get(name)?.point}
function getTrainPath(t){
 // The one source of every drawn route: the builder's exported real track path (GRAPH.paths[t.mp]); the site never guesses
 // a route on the map (2026-11-20: guessed legs jumped onto other lines). Stop i sits at path index ends[i].
 if(routeCache.has(t.id))return routeCache.get(t.id);
 if(t.bus){
  const path=getTrainPath(t.source),ends=routeStopPathEnds.get(t.source.id);
  const a=ends[t.start],r=path.slice(a,ends[t.end]+1);
  routeStopPathEnds.set(t.id,ends.slice(t.start,t.end+1).map(n=>n-a));
  routeCache.set(t.id,r);return r;
 }
 const r=Number.isInteger(t.mp)&&GRAPH.paths?.[t.mp]?rrMapPath(t.mp):[],ends=[];let from=0;
 for(const [name] of t.route){const k=r.indexOf(rrCallMapPoint(t,name),from);ends.push(k<0?-1:k);if(k>=0)from=k}
 routeCache.set(t.id,r);routeStopPathEnds.set(t.id,ends);return r;
}
const rrFerryStops=new Set(GRAPH.trainFerries.flatMap(f=>[f.fromPt,f.toPt]));
function rrSea(a,b){
 return GRAPH.trainFerries.find(f=>(a===f.fromPt&&b===f.toPt)||(b===f.fromPt&&a===f.toPt));
}
function rrFerryRails(group,ports,stroke){
 // Offset the two rails in screen pixels. A transparent gap keeps the
 // water visible without rasterising a mask across the full sea crossing.
 const points=ports.map(j=>P[j]);
 const normals=points.slice(1).map(([x,y],i)=>{
  const dx=x-points[i][0],dy=y-points[i][1],length=Math.hypot(dx,dy);
  return [-dy/length,dx/length];
 });
 const offsets=points.map((_,i)=>{
  const [a,b]=normals[i-1]||normals[i],[c,d]=normals[i]||normals[i-1];
  const divisor=1+a*c+b*d;
  return [(a+c)/divisor,(b+d)/divisor];
 });
 const width=RR_OUTLINED_ROUTE_WIDTH,rail=(width-2.5)/2;
 const sides=[-1,1].map(sign=>{
  const path=rrRouteStroke('',stroke,false);
  path.style.strokeWidth=String(rail);
  path.style.strokeDasharray=width+' '+width*.68;
  group.append(path);
  return {path,sign};
 });
 let scale;
 group.fitRails=sc=>{
  if(scale===sc)return;
  scale=sc;
  for(const {path,sign} of sides){
   const dist=sign*(width-rail)/(2*sc);
   const line=points.map(([x,y],i)=>[x+dist*offsets[i][0],y+dist*offsets[i][1]]);
   path.setAttribute('d',line.map((q,i)=>(i?'L':'M')+q.join(' ')).join(''));
   // Match dash phase on the long quay-to-quay section, even at angled berths.
   const [nx,ny]=normals[1];
   const lead=Math.hypot(line[1][0]-line[0][0],line[1][1]-line[0][1]);
   path.style.strokeDashoffset=String(dist*sc*(offsets[1][0]*ny-offsets[1][1]*nx)-lead*sc);
  }
 };
 group.fitRails(fit*zoom);
}
function rrShowFerries(){
 const layer=$('trainFerryPaths');
 const legs=rrHighlightedRailLegs();
 const selected=GRAPH.trainFerries.map(f=>legs.find(({path})=>{
  const k=path.indexOf(f.fromPt);
  return k>=0&&(path[k-1]===f.toPt||path[k+1]===f.toPt);
 }));
 const hasShip=selected.some(Boolean);
 const boundary=selectedTrain?routeStopPathEnds.get(selectedTrain.id)?.[rrTrainProgressIndex(selectedTrain)]:null;
 for(const [i,f] of GRAPH.trainFerries.entries()){
  const leg=selected[i];
  const network=!hasShip&&rrFocusSystem?.ferries?.get(f);
  const [first,last]=f.quays;
  const past=leg&&boundary!=null&&Math.max(leg.path.indexOf(f.fromPt),leg.path.indexOf(f.toPt))<=boundary;
  const stroke=leg&&(past?RR_UI_CSS_COLOR('--passed'):rrVisibleServiceAccent(leg.color));
  const outline=leg&&(leg.outline??routeOutline);
  const key=JSON.stringify([stroke,outline,hasShip,network]);
  let group=layer.children[i];
  if(!group){group=se('g');layer.append(group)}
  if(group.dataset.styleKey===key)continue;
  group.dataset.styleKey=key;
  group.dataset.selected=String(!!leg);
  const ports=[f.fromPt,first,last,f.toPt];
  group.rrPorts=ports; // Label clearance follows these same quay approaches.
  const d=ports.map((idx,k)=>(k?'L':'M')+P[idx].join(' ')).join('');
  group.replaceChildren();
  group.fitRails=null;
  if(leg){
   if(outline){rrFerryRails(group,ports,stroke);continue}
   group.append(rrRouteStroke(d,stroke,false));
  }else if(network){
   group.append(se('path',{d,class:'system-overlay-line ferry-network',stroke:network}));
  }else if(!hasShip){
   group.append(se('path',{d,class:'rail unified'}),se('path',{d,class:'rail sys sys-regio'}));
  }
  for(const path of group.children){
   const length=parseFloat(getComputedStyle(path).strokeWidth);
   path.style.strokeDasharray=length+' '+Math.max(2,length*.68);
  }
 }
}
// One continuous dotted span from port to port. Re-measure after wrapping or expanding earlier calls.
let ferrySpineObserver;
function rrFitFerrySpine(){
 ferrySpineObserver?.disconnect();
 const spine=detail.querySelector('.rr-ferry-spine');
 if(!spine)return;
 const row=spine.closest('.stop'),next=row.nextElementSibling;
 const from=row.querySelector('.stop-icon'),to=next?.querySelector('.stop-icon');
 if(!from||!to)return;
 const fit=()=>{
  if(!spine.isConnected)return;
  const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
  if(!a.height||!b.height)return;
  const width=parseFloat(getComputedStyle(from.parentElement,'::before').width);
  const gap=b.top-a.bottom;
  const count=Math.max(1,Math.round((gap-width)/(2*width)));
  const space=(gap-count*width)/(count+1);
  const path=spine.firstElementChild;
  spine.style.top=(a.bottom-spine.parentElement.getBoundingClientRect().top+space)+'px';
  spine.style.height=(gap-2*space)+'px';
  spine.style.width=width+'px';
  path.style.strokeWidth=width;
  path.style.strokeDasharray=width+' '+space;
 };
 ferrySpineObserver=new ResizeObserver(fit);
 for(const el of [from.parentElement,spine.parentElement,to.parentElement])ferrySpineObserver.observe(el);
 fit();
}
function rrSeaAfter(t,i){
 return i+1<t.route.length&&rrSea(rrCallMapPoint(t,t.route[i][0]),rrCallMapPoint(t,t.route[i+1][0]));
}
const RR_FERRY_HINT='<span class="rr-ferry-call"><svg class="rr-ferry-icon" aria-hidden="true" focusable="false"><use href="#rr-picto-ferry"></use></svg><span>Train ferry</span></span>';
function rrFerryCall(t,i){
 return rrSeaAfter(t,i)?'<div class="stop-marker stop-marker-cont" aria-hidden="true"><svg class="rr-ferry-spine" focusable="false"><line x1="50%" x2="50%" y1="0" y2="100%"/></svg></div>'+RR_FERRY_HINT:'';
}
function rrJourneyFerry(){
 return '<li class="jt-row jt-ferry"><div class="jt-spine" aria-hidden="true"></div>'+RR_FERRY_HINT+'</li>';
}
function makePath(ids){if(!ids.length)return'';return ids.map((i,j)=>(j&&!rrSea(ids[j-1],i)?'L':'M')+P[i][0]+' '+P[i][1]).join('')}

// Station names live in one array; the hidden selects only ever hold the chosen station (6,757 options x 3 made phones crawl).
let RR_STATION_NAMES=[];
const NATIONAL_HUBS=new Set(["Mapleriver Central","Peiting Central","Somerfield St John","Prinsburg Central","Amptonside Central","Hiltsbury","Vindelle-Central","Yenchia Main","Havenbolme Hbf","Bayarfort"].map(rrReviewNames.station));
// A city-wide search is useful only at a national hub with distinct passenger stations.
// Station names are RR Info's passenger complexes. Extra platform IDs do not count.
const RR_CITIES=new Map(),rrLegacyCityStation=new Map();
{
 const groups=new Map(),primary=new Map();
 for(const x of STATIONS)if(x.city){
  if(!groups.has(x.city))groups.set(x.city,new Set());
  groups.get(x.city).add(x.name);
  if(LABELS.includes(x.name))primary.set(x.city,x.name);
 }
 for(const [city,names] of groups){
  const key=city+' (any station)';
  if(names.size>1 && [...names].some(n=>NATIONAL_HUBS.has(n)))RR_CITIES.set(key,names);
  else if(names.size===1||primary.has(city))rrLegacyCityStation.set(key,names.size===1?names.values().next().value:primary.get(city));
 }
}
function rrPlace(v){return RR_CITIES.get(v)||new Set([v])}
// French names of the cities for the whole-city choice: "Pétine (toutes gares)" (approved by the user 2026-11-20; station names stay as they are).
const RR_CITY_FR=new Map([["Peiting", "Pétine"], ["Mapleriver", "Érableuve"], ["Windale", "Vindelle"], ["Victoria", "Victoria"], ["Prinsburg", "Princebourg"], ["Yenchia", "Yenchia"], ["Touraine", "Touraine"], ["Somerfield", "Somerfield"], ["Havenbolme", "Havenbolme"], ["Bayarfort", "Bayarfort"], ["Amptonside", "Amptonside"], ["Yuchow", "Yuchou"], ["Cranford", "Cranford"], ["Southend", "Southend"], ["Hiltsbury", "Hiltsbury"], ["Binchester", "Bincastre"], ["Barton", "Barton"], ["Norbourne", "Norbourne"], ["Medway", "Medway"], ["Rotherham", "Rotherham"], ["Whitehurst", "Blanchebois"], ["Grafton", "Grafton"], ["Wardour", "Wardour"], ["Ribeauvillé", "Ribeauvillé"], ["Farinport", "Farinport"], ["Kingsbury", "Bourg-le-Roi"], ["Marlbury", "Marlbury"], ["Pinehurst", "Pinehurst"], ["Hanjin", "Hanjin"], ["Chatham", "Chatham"], ["Sulgen", "Sulgen"], ["Belwich", "Belwich"], ["Königstadt", "Villeroi"], ["Yungang", "Yungang"], ["Brunswick", "Brunswick"], ["Linhai New Town", "Linhai-Ville-Nouvelle"], ["Hengchu", "Hengchu"]]);
// a city named inside a French service or network label takes its French form (station names stay as they are)
const RR_CITY_FR_IN_NAME=new RegExp('\\b(RR Banlieue|RR Régional|Banlieue|Régional|Réseau|Métro de) ('+[...RR_CITY_FR.keys()].filter(c=>RR_CITY_FR.get(c)!==c).sort((a,b)=>b.length-a.length).map(c=>c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')(?![\\p{L}-])','gu');
function rrCityFr(v){const c=v.slice(0,-' (any station)'.length);return (RR_CITY_FR.get(c)||c)+' (toutes gares)'}
function rrPlaceLabel(v){let fr=false;try{fr=rrActiveLocale==='fr'}catch(_){}return fr&&RR_CITIES.has(v)?rrCityFr(v):v==='Vindelle (any station)'?'Windale (any station)':v}
const rrPrincipalStation=new Map();
for(const [key,station] of rrLegacyCityStation){
 const city=key.slice(0,-' (any station)'.length);
 rrPrincipalStation.set(city,station);
 rrPrincipalStation.set(RR_CITY_FR.get(city)||city,station);
}
const RR_CITY_LABELS=[...RR_CITIES.keys()].sort((a,b)=>a.localeCompare(b));
function rrSelectValue(el,name){if(name&&![...el.options].some(o=>o.value===name))el.append(new Option(name,name));el.value=name||''}
function stationList(){RR_STATION_NAMES=[...S.keys()].sort((a,b)=>a.localeCompare(b));for(const id of ['stationSelect','from','to'])$(id).replaceChildren(new Option(id==='stationSelect'?'Choose station':'Choose station',''));rrSelectValue(stationSelect,currentStation);for(const id of ['from','to'])$(id).value=''}   // journeys start empty
function statusTone(s){const v=String(s).toLowerCase();return v.startsWith('cancel')||v==='train cancelled'?'cancelled':v.startsWith('expected')||v.includes('delay')?'expected':v.startsWith('on time')?'on-time':v==='boarding'?'boarding':'neutral'}
function statusTag(s){return `<span class="status-tag status-${statusTone(s)}">${s}</span>`}

// Every text box has one clear button (owner 2026-12-18 "for all input text boxes, add a clear rounded fill cross button to
// clear input", "by rounded i mean a circle"): a filled circle with a cross, shown while the box is in use and holds text (HQ: a chosen station's whole name shows
// otherwise); a tap empties the
// box, tells its owner (onClear) and puts the cursor back in it; the minimum change time box too (owner: "do minimum change box")
function rrClearButton(input,onClear){
 const box=input?.parentElement;if(!box||box.querySelector(':scope>.input-clear'))return;
 const b=document.createElement('button');b.type='button';b.className='input-clear';b.setAttribute('aria-label','Clear');b.title='Clear';
 b.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="10"/><path d="M6.5 6.5l7 7M13.5 6.5l-7 7"/></svg>';
 const clear=()=>{input.value='';onClear?.();input.dispatchEvent(new Event('input',{bubbles:true}));input.focus({preventScroll:true})};
 // on the press itself (owner 2026-12-18 "clear button not working in station info card"): on an iPhone the box loses focus as
 // the finger lands, the cross (shown only while the box is in use) goes, and the later click found nothing; a keyboard press
 // (Enter, Space: a click with no pointer) still clears
 b.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();clear()});
 b.addEventListener('click',e=>{if(!e.detail)clear()});
 box.append(b);   // its label in French through the page's translation (the side controls' observer, or its caller's)
}
// Searchable selectors with listbox navigation; original selects remain the source of truth.
const pickerViews=new Map();
// station search order (owner 2026-12-18: "Peiting" gave Peiting Central after 42 Peiting districts): the station's own name
// exact, then starting with the query, then a word of it starting with the query; then the same for its district and airport
// names; then any other match. Within a tier main stations first, then A-Z. 9 = no match
function rrPickerTier(variants,term){
 const kind=v=>v===term?0:v.startsWith(term)?1:(' '+v.replace(/[-'’]/g,' ')).includes(' '+term)?2:v.includes(term)?3:9;
 const own=kind(variants[0]);if(own<3)return own;
 const alias=Math.min(9,...variants.slice(1).map(kind));if(alias<3)return 3+alias;
 return Math.min(own,alias)<9?6:9;
}
function setupSearchPicker(id,label){
 const select=$(id);
 const main=id==='stationSelect';
 const shell=main?$('rrStationPicker'):document.createElement('div');
 const input=main?$('stationSelectInput'):document.createElement('input');
 const list=main?$('stationSelectList'):document.createElement('div');
 if(!main){
  shell.className='search-picker';
  const trigger=document.createElement('div');trigger.className='picker-control';
  trigger.append(input);shell.append(trigger,list);select.before(shell);
 }
 input.type='text';input.className='picker-input';
 input.id=id+'Input';input.autocomplete='off';input.spellcheck=false;
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
 input.setAttribute('aria-haspopup','listbox');input.setAttribute('aria-expanded','false');
 input.setAttribute('aria-controls',id+'List');
 input.setAttribute('aria-label',label??{stationSelect:'Current station',from:'From station',to:'To station'}[id]);
 input.placeholder='Search station';
 list.className='picker-list';list.id=id+'List';list.setAttribute('role','listbox');
 select.classList.add('native-select');
 if(main)shell.inert=false;
 const names=RR_STATION_NAMES,normalize=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();const airportAliases={"Clarendon Airport": ["Oxridge", "MCR", "Mapleriver Clarendon Airport", "Aéroport Érableuve-Clarendon"], "Newport Airport": ["Crowford", "MWP", "Mapleriver Newport Airport", "Aéroport Érableuve-Newport"], "Peiting Songchiao": ["Peiting Anguan"], "Songchiao Airport": ["PST", "Peiting Songchiao Airport", "Aéroport Pétine-Songchiao"], "Fengshan Aviation Park": ["Shiangying"], "Fengshan Airport": ["PFE", "Peiting Fengshan Airport", "Aéroport Pétine-Fengshan"], "Melton Airport": ["Aerotropolis", "PME", "Prinsburg Melton Airport", "Aéroport Princebourg-Melton"], "Aéroport Cartier": ["Bellepré", "VCR", "Windale Cartier Airport", "Aéroport Vindelle-Cartier"], "Jiangkou": ["Hutang", "YJI", "Yenchia Jiangkou Airport", "Aéroport Yenchia-Jiangkou"], "Medway Airport": ["Heathgate", "MWW", "Medway Airport", "Aéroport de Medway"], "Bayarfort Airport": ["West Beechgate", "BRF", "Bayarfort Airport", "Aéroport de Bayarfort"], "Aéroport Parnay": ["Mirabourg", "TPY", "Touraine Parnay Airport", "Aéroport Touraine-Parnay", "Touraine-Parnay"], "Cranford Airport": ["Monkswell", "CRN", "Cranford Airport", "Aéroport de Cranford"], "Binchester Airport": ["Willowthwaite", "BTE", "Binchester Airport", "Aéroport de Bincastre"], "Barton Airport": ["Thistlehurst", "BAO", "Barton Airport", "Aéroport de Barton"], "Somerfield Airport": ["Waterford", "SFI", "Somerfield Airport", "Aéroport de Somerfield"], "Alderford Airport": ["Falham", "ALK", "Alderford Airport", "Aéroport d’Alderford"], "Yuchow Airport": ["Fengjing", "YUC", "Yuchow Airport", "Aéroport de Yuchou"], "Flughafen Findel": ["Findel", "HFI", "Havenbolme Findel Airport", "Aéroport de Havenbolme-Findel"], "Cosgrove": ["Cosgrove", "VCO", "Victoria Cosgrove Airport", "Aéroport Victoria-Cosgrove"], "Atlantic Airport": ["Birchmere", "SAJ", "Southend Atlantic Airport", "Aéroport Southend-Atlantique"], "Alderbourne Airport": ["Alderbourne", "FAD", "Fairden Alderbourne Airport", "Aéroport de Fairden Alderbourne"], "Hengning Airport": ["Hengning", "CXS", "Hengning Airport", "Aéroport de Hengning"], "Kelvinport Airport": ["Marshwick", "KVN", "Kelvinport Airport", "Aéroport de Kelvinport"], "Haiyang Airport": ["Changtian", "HIY", "Haiyang Airport", "Aéroport de Haiyang"], "Shingtai Airport": ["Shingtai", "CDM", "Shingtai Airport", "Aéroport de Shingtai"], "Aéroport Meunerie": ["Meunerie", "EIR", "Meunerie Airport", "Aéroport Meunerie"], "Aéroport Sauleraie": ["Sauleraie", "AUB", "Sauleraie Airport", "Aéroport Sauleraie"], "Henggu Airport": ["Henggu", "JEN", "Henggu Airport", "Aéroport de Henggu"]};const districtAliases={"Westgate":"Mapleriver Westgate","Churchfield":"Mapleriver Churchfield","Greenbank":"Mapleriver Greenbank","Pingshiang":"Peiting Pingshiang","Meijing":"Peiting Meijing","Rockbridge":"Amptonside Rockbridge","Leewell":"Amptonside Leewell","Wolfcote":"Amptonside Wolfcote","Welstow":"Amptonside Welstow","Flaxwood":"Amptonside Flaxwood","Deanside":"Amptonside Deanside","Fordridge":"Amptonside Fordridge","Fenwell":"Amptonside Fenwell","Dunbeck":"Amptonside Dunbeck","Meadham":"Amptonside Meadham","Kenton":"Amptonside Kenton","Stancote":"Amptonside Stancote","Brookwick":"Amptonside Brookwick","Linwood":"Amptonside Linwood","Falcombe":"Amptonside Falcombe","Eastcote":"Amptonside Eastcote","Fangbao":"Chungsia Fangbao","Auenfels":"Havenbolme-Auenfels","Schönfurt":"Havenbolme-Schönfurt","Ahlbrück":"Havenbolme-Ahlbrück","Blankhaus":"Havenbolme-Blankhaus","Niederhude":"Havenbolme-Niederhude","Hagenhude":"Havenbolme-Hagenhude","Brandtal":"Havenbolme-Brandtal","Tannhof":"Havenbolme-Tannhof","Königleben":"Havenbolme-Königleben","Marshden":"Hiltsbury Marshden","Millfield":"Hiltsbury Millfield","Corvencombe":"Hiltsbury Corvencombe","Crowden":"Hiltsbury Crowden","Ivyholt":"Hiltsbury Ivyholt","Flintton":"Hiltsbury Flintton","Goldlow":"Hiltsbury Goldlow","Wychley":"Hiltsbury Wychley","Abbotsdale":"Hiltsbury Abbotsdale","Maplehill":"Hiltsbury Maplehill","Wrenborough":"Hiltsbury Wrenborough","Sheafhurst":"Hiltsbury Sheafhurst","Rillfield":"Hiltsbury Rillfield","Southforth":"Hiltsbury Southforth","Norstead":"Hiltsbury Norstead","Denthorpe":"Hiltsbury Denthorpe","Lavmouth":"Hiltsbury Lavmouth","Halworth":"Hiltsbury Halworth","Limeside":"Hiltsbury Limeside","Ploverstoke":"Hiltsbury Ploverstoke","Yewcote":"Mapleriver Yewcote","Cliffside":"Mapleriver Cliffside","Kellow":"Mapleriver Kellow","Magdalen":"Mapleriver Magdalen","Sainsbury":"Mapleriver Sainsbury","Elmley":"Mapleriver Elmley","Elmheath":"Mapleriver Elmheath","Heathbrook":"Mapleriver Heathbrook","Waterby":"Mapleriver Waterby","Highstow":"Mapleriver Highstow","Longwall":"Mapleriver Longwall","Cresstow":"Mapleriver Cresstow","Eastbank":"Mapleriver Eastbank","Yuekou":"Peiting Yuekou","Shichi":"Peiting Shichi","Gongchen":"Peiting Gongchen","Hongwan":"Peiting Hongwan","Kangpo":"Peiting Kangpo","Shinhua":"Peiting Shinhua","Chinpu":"Peiting Chinpu","Tongwei":"Peiting Tongwei","Beiyuan":"Peiting Beiyuan","Jiantan":"Peiting Jiantan","Jihcheng":"Peiting Jihcheng","Wenan":"Peiting Wenan","Wanshou":"Peiting Wanshou","Dingshan":"Peiting Dingshan","Huayan":"Peiting Huayan","Judian":"Peiting Judian","Shinguo":"Peiting Shinguo","Linggu":"Peiting Linggu","Liushu":"Peiting Liushu","Jingyin":"Peiting Jingyin","Guangtou":"Peiting Guangtou","Huangyun":"Peiting Huangyun","Jinmen":"Peiting Jinmen","Guo’an":"Peiting Guo’an","Heping":"Peiting Heping","Tiecha":"Peiting Tiecha","Meiguan":"Peiting Meiguan","Hengba":"Peiting Hengba","Nantang":"Peiting Nantang","Shinglong":"Peiting Shinglong","Songfeng":"Peiting Songfeng","Threeshaw":"Bayarfort Threeshaw","Marshstoke":"Bayarfort Marshstoke","Moorden":"Bayarfort Moorden","Greengate":"Bayarfort Greengate","Stratwall":"Bayarfort Stratwall","Timberworth":"Bayarfort Timberworth","Deepbeck":"Bayarfort Deepbeck","Kingby":"Bayarfort Kingby","Highmill":"Bayarfort Highmill","Pearhill":"Bayarfort Pearhill","Timberhill":"Bayarfort Timberhill","Moorstead":"Bayarfort Moorstead","Southvale":"Bayarfort Southvale","Ridgewell":"Bayarfort Ridgewell","Stoneden":"Bayarfort Stoneden","Stoneholm":"Bayarfort Stoneholm","Penwick":"Prinsburg Penwick","Willowmead":"Prinsburg Willowmead","Baltimore":"Prinsburg Baltimore","Abbotsford":"Prinsburg Abbotsford","Amberby":"Prinsburg Amberby","Shelham":"Prinsburg Shelham","Poplarworth":"Prinsburg Poplarworth","Ryehurst":"Prinsburg Ryehurst","Linshan":"Sianning Linshan","Chudian":"Sianning Chudian","Fenggang":"Sianning Fenggang","Danyun":"Sianning Danyun","Spital":"Somerfield Spital","Cothorpe":"Somerfield Cothorpe","Stoneham":"Somerfield Stoneham","Rushgate":"Somerfield Rushgate","Foxdon":"Somerfield Foxdon","Sudmere":"Somerfield Sudmere","Sallow":"Somerfield Sallow","Elmford":"Somerfield Elmford","Goldshaw":"Somerfield Goldshaw","Fernleigh":"Somerfield Fernleigh","Vauclair":"Vindelle-Vauclair","Rochebois":"Vindelle-Rochebois","Neuville":"Vindelle-Neuville","Damase":"Vindelle-Damase","Richeroche":"Vindelle-Richeroche","Pontrouge":"Vindelle-Pontrouge","Montroche":"Vindelle-Montroche","Richepont":"Vindelle-Richepont","Longignac":"Vindelle-Longignac","Bonville":"Vindelle-Bonville","Dorières":"Vindelle-Dorières","Bellemont":"Vindelle-Bellemont","Jaolong":"Yenchia Jaolong","Kanglin":"Yenchia Kanglin","Yuetang":"Yenchia Yuetang","Runlong":"Yenchia Runlong","Shingjen":"Yenchia Shingjen","Redshaw":"Mapleriver Redshaw","Barkridge":"Mapleriver Barkridge","Langcote":"Mapleriver Langcote","Heathwood":"Prinsburg Heathwood","Marlborough":"Prinsburg Marlborough","Bramden":"Prinsburg Bramden","Weavers":"Prinsburg Weavers","Westminster":"Prinsburg Westminster","Friththorpe":"Prinsburg Friththorpe","Sumwell":"Prinsburg Sumwell","Greenpark":"Prinsburg Greenpark","Crowbury":"Mapleriver Crowbury","Oldwick":"Mapleriver Oldwick","Yunchang":"Peiting Yunchang","Harden":"Prinsburg Harden","Guanghua":"Peiting Guanghua","Shialin":"Peiting Shialin","Blythampton":"Prinsburg Blythampton","Wellbrook":"Mapleriver Wellbrook","Arsenal":"Mapleriver Arsenal","Moorton":"Mapleriver Moorton","Leewood":"Mapleriver Leewood","Amberwall":"Mapleriver Amberwall","Chalwick":"Mapleriver Chalwick","Wallgreen":"Mapleriver Wallgreen","Zishia":"Peiting Zishia","Tsangtai":"Peiting Tsangtai","Farnholm":"Mapleriver Farnholm","Crakegate":"Mapleriver Crakegate","Lowgate":"Mapleriver Lowgate","Fucheng":"Hengchu Fucheng","Pennstead":"Mapleriver Pennstead","Leamend":"Binchester Leamend","Eavesborne":"Somerfield Eavesborne","Daleham":"Cranford Daleham","Denley":"Cranford Denley","Danchang":"Peiting Danchang","Hongyun":"Yenchia Hongyun","Taoning":"Yenchia Taoning","Yingjingtsun":"Hengchu Yingjingtsun","Shiping":"Peiting Shiping"};const cityNames=new Map();for(const [city,st] of rrPrincipalStation)if(city!==st)cityNames.set(st,[...(cityNames.get(st)||[]),city]);   // a main station is found by each of its city's names (Bincastre, Yuchou)
 const oldNames=new Map([...rrReviewNames.names].map(([old,now])=>[now,old]));
 const norm=names.map(n=>[n,...(oldNames.has(n)?[oldNames.get(n)]:[]),...(airportAliases[n]||[]),...(districtAliases[n]?[districtAliases[n]]:[]),...(cityNames.get(n)||[])].map(t=>normalize(t).replace(/^windale/,"vindelle")));
 const journey=id==='from'||id==='to';
 const hubs=new Set([...LABELS,...rrPrincipalStation.values()]);   // main stations lead their tier
 const principal=journey?new Map([...rrPrincipalStation].map(([city,station])=>[normalize(city),station])):null;
 let open=false,items=[],active=0;
 function sync(){input.value=rrPlaceLabel(select.value);input.title=input.value;}
 function shut(){open=false;list.classList.remove('open');shell.classList.remove('open');input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');sync();}
 function closeOthers(){for(const [key,v] of pickerViews)if(key!==id)v.shut();}
 function choose(name){rrSelectValue(select,name);shut();select.dispatchEvent(new Event('change',{bubbles:true}));input.focus({preventScroll:true});}
 function mark(){const opts=[...list.querySelectorAll('.picker-option')];opts.forEach((opt,i)=>{opt.classList.toggle('active',i===active);opt.setAttribute('aria-selected',String(items[i]===select.value))});if(opts[active]){input.setAttribute('aria-activedescendant',opts[active].id);opts[active].scrollIntoView({block:'nearest'});}}
 function render(q=''){
  // Phones: never build thousands of option buttons. Empty box = the major stations; typing = the best 50 matches.
  const term=normalize(q).replace(/^windale(?:[ -]vindelle)?/,'vindelle');
  if(!term)items=[...LABELS].sort((a,b)=>a.localeCompare(b));
  else{const hit=[];for(let i=0;i<names.length;i++){const t=rrPickerTier(norm[i],term);if(t<9)hit.push([t,hubs.has(names[i])?0:1,names[i]])}
   hit.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2].localeCompare(b[2]));items=hit.slice(0,50).map(h=>h[2]);
   if(journey){
    const station=principal.get(term);
    if(station)items=[station,...items.filter(n=>n!==station)].slice(0,50);
    items.unshift(...RR_CITY_LABELS.filter(c=>normalize(c).startsWith(term)||normalize(rrCityFr(c)).startsWith(term)));
   }}
  if(select.value&&!items.includes(select.value)&&!term)items.unshift(select.value);
  active=Math.max(0,items.indexOf(select.value));list.replaceChildren();
  if(!items.length){const empty=document.createElement('div');empty.className='picker-empty';empty.textContent='No matching stations';list.append(empty);return;}
  items.forEach((name,i)=>{const o=document.createElement('button');o.type='button';o.className='picker-option';o.id=id+'Opt'+i;o.setAttribute('role','option');o.textContent=rrPlaceLabel(name);if(RR_CITIES.has(name))o.classList.add('picker-city');o.addEventListener('pointerdown',e=>e.preventDefault());o.addEventListener('click',()=>choose(name));list.append(o)});mark();
 }
 function show(query=''){closeOthers();render(query);open=true;shell.classList.add('open');list.classList.add('open');input.setAttribute('aria-expanded','true');}
 // No drop-down until the user types: the list opens with the first letter and closes again when the box is emptied.
 function hide(){open=false;list.classList.remove('open');shell.classList.remove('open');input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
 input.addEventListener('focus',()=>input.select());
 input.addEventListener('input',()=>{if(input.value.trim()){show(input.value);active=0;mark()}else hide()});
 input.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(open&&items.length){active=(active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;mark()}}
  else if(e.key==='Enter'){e.preventDefault();if(!open)return;if(items.length)choose(items[active]);else shut();}
  else if(e.key==='Escape'){e.preventDefault();shut();input.blur()}
  else if(e.key==='Tab')shut();
 });
 select.addEventListener('change',sync);
 // clearing: the station board keeps its station until another is chosen; a journey box (From, To, Via) lets its station go
 rrClearButton(input,main?null:()=>{if(select.value){rrSelectValue(select,'');select.dispatchEvent(new Event('change',{bubbles:true}))}});
 pickerViews.set(id,{shell,shut,sync});sync();
}
document.addEventListener('pointerdown',e=>{for(const {shell,shut} of pickerViews.values())if(!shell.contains(e.target))shut()});
function timeOrdinal(s){const m=String(s).match(/^(\d{1,2}):(\d{2})(?:\s*\+(\d+))?/);return m?(+m[1])*60+(+m[2])+(+(m[3]||0))*1440:0}
// Boards run as a rolling 24-hour window from the current time. Trains that
// have already gone today reappear at the end as tomorrow's services.
function rrBookedArrival(t,index){
 const [station,departure]=t.route[index];
 return t.arrivals?.[station]??departure;
}
function rrDwellMinutes(t,index){
 if(!t.arrivals)return 0;
 return timeOrdinal(t.route[index][1])-timeOrdinal(rrBookedArrival(t,index));
}
// Disruption overlay. Keep buses separate from the permanent timetable, map
// formations and the seeded population of trains. Rebuild once per service day.
const RR_REPLACEMENT_BUS='Replacement bus';
// RR Bus. The originating area stays responsible for this entire dated shuttle.
const rrBusDivisions={"Cathia":{"en":"RR Bus Cathia","fr":"RR Bus Cathagne","stops":{"SKG":["R24-00008","R24-00009","R24-00010","R24-00011","R24-00012","R24-00013","R24-00015","R24-00016","R24-00017","R24-00018","R24-00019","R24-00020","R24-00021","R24-00023","R24-00024","R24-00025","R24-00026","R24-00027","R24-00028","R24-00029","R24-00030","R24-00031","R24-00032","R24-00033","R24-00034","R24-00035","R24-00036","R24-00038","R24-00039","R24-00040","R24-00041","R24-00042","R24-00044","R24-00045","R24-00046","R24-00047","R24-00048","R24-00049","R24-00050","R24-00051","R24-00052","R24-00053","R24-00054","R24-00055","R24-00056","R24-00057","R24-00058","R24-00059","R24-00060","R24-00061","R24-00062","R24-00063","R24-00064","R24-00065","R24-00066","R24-00067","R24-00068","R24-00069","R24-00070","R24-00071","R24-00073","R24-00075","R24-00076","R24-00077","R24-00078","R24-00079","R24-00080","R24-00081","R24-00082","R24-00083","R24-00084","R24-00086","R24-00087","R24-00088","R24-00089","R24-00090","R24-00091","R24-00092","R24-00093","R24-00094","R24-00095","R24-00096","R24-00097","R24-00098","R24-00099","R24-00101","R24-00102","R24-00103","R24-00104","R24-00105","R24-00106","R24-00107","R24-00108","R24-00109","R24-00110","R24-00111","R24-00112","R24-00113","R24-00114","R24-00115","R24-00116","R24-00117","R24-00118","R24-00119","R24-00120","R24-00121","R24-00122","R24-00123","R24-00124","R24-00125","R24-00126","R24-00127","R24-00128","R24-00129","R24-00130","R24-00131","R24-00132","R24-00133","R24-00134","R24-00135","R24-00136","R24-00137","R24-00138","R24-00139","R24-00140","R24-00141","R24-00142","R24-00143","R24-00144","R24-00145","R24-00147","R24-00301","R24-00307","R24-00316","R24-00328","R24-00330","R24-00331","R24-00332","R24-00333","R24-00335","R24-00337","R24-00339","R24-00340","R24-00341","R24-00342","R24-00343","R24-00344","R24-00345","R24-00346","R24-00347","R24-00351","R24-00352","R24-00355","R24-00359","R24-00360","R24-00365","R24-00366","R24-00367","R24-00368","R24-00369","R24-00371","R24-00372","R24-00373","R24-00374","R24-00375","R24-00379","R24-00380","R24-00382","R24-00383","R24-00384","R24-00386","R24-00389","R24-00390","R24-00391","R24-00392","R24-00393","R24-00395","R24-00396","R24-00397","R24-00398","R24-00400","R24-00403","R24-00405","R24-00406","R24-00407","R24-00408","R24-00411","R24-00414","R24-00415","R24-00416","R24-00417","R24-00418","R24-00419","R24-00420","R24-00421","R24-00422","R24-00423","R24-00424","R24-00426","R24-00427","R24-00429","R24-00432","R24-00434","R24-00435","R24-00436","R24-00437","R24-00438","R24-00439","R24-00440","R24-00441","R24-00442","R24-00443","R24-00444","R24-00446","R24-00447","R24-00450","R24-00451","R24-00452","R24-00453","R24-00454","R24-00455","R24-00456","R24-00457","R24-00458","R24-00459","R24-00924","R24-04364","R24-04365","R24-04366","R24-04367","R24-04419","R24-04420","R24-04487","R24-04518","R24-04519","R24-04520","R24-04521","R24-04522","R24-04523","R24-04524","R24-04525","R24-04592","R24-04593","R24-04594","R24-04595","R24-04596","R24-04597","R24-04598","R24-04599","R24-04600","R24-04601","R24-04602","R24-04603","R24-04604","R24-04605","R24-04606","R24-05104","R24-05105","R24-05106","R24-05107","R24-05108","R24-05296","R24-05297","R24-05298","R24-05299","R24-05339","R24-05340","R24-05341","R24-05342","R24-05343","R24-05344","R24-05345","R24-05346","R24-05347","R24-05597","R24-05598","R24-05599","R24-05691","R24-05692","R24-05693","R24-05694","R24-05695","R24-05696","R24-05697","R24-05698","R24-05744","R24-05773","W3-25969","W3-26087","W3-26016","W3-16563","W3-25982","W3-17105","W3-15995","W3-15756","W3-18054","W3-15363","W3-24750","W3-26078","W3-17606","W3-19501","W3-25868","W3-25862","W3-25973","W3-22314","W3-25896","W3-19113","W3-25863","W3-25851","W3-25972","W3-24571","W3-19457","W3-15457","W3-25154","W3-25869","W3-18089","W3-25148","W3-20464","W3-23917","W3-20627","W3-17751","W3-20675","W3-25915","W3-24128","W3-19115","W3-14660","W3-17319","W3-15932","W3-26002","W3-17402","W3-23415","W3-16564","W3-15854","W3-25934","W3-18631","W3-20427","W3-15909","W3-23439","W3-16400","W3-21192","W3-14392","W3-18939","W3-21002","W3-24386","W3-15444","W3-20032","W3-23863","W3-20661","W3-17074","W3-14462","W3-16207","W3-18353","W3-22492","W3-20734","W3-25898","W3-14611","W3-14872","W3-17753","W3-24572","W3-20015","W3-14858","W3-14929","W3-17188","W3-23809","W3-17685","W3-16843","W3-21452","W3-25732","W3-19006","W3-16821","W3-15311","W3-17603","W3-23922","W3-19603","W3-18802","W3-15456","W3-19502","W3-15779","W3-25329","W3-17190","W3-14342","W3-21003","W3-19459","W3-14664","W3-18057","W3-14730","W3-19843","W3-23864","W3-15241","W3-17925","W3-25855","W3-22493","W3-22863","W3-20666","W3-17290","W3-15368","W3-19962","W3-18491","W3-22978","W3-21009","W3-16800","W3-24882","W3-14467","W3-24752","W3-21144","W3-24885","W3-14889","W3-20741","W3-17378","W3-25152","W3-14459","W3-20571","W3-23417","W3-24985","W3-18694","W3-23468","W3-25157","W3-21651","W3-19799","W3-20408","W3-24573","W3-20241","W3-22976","R28-25859","R28-20823","R28-20824","R28-25979","R28-25876","R28-25958"],"JGJ":["R24-01032","R24-01039","R24-01060","R24-01081","R24-01089","R24-01094","R24-01109","R24-01113","R24-01115","R24-01118","R24-01123","R24-01133","R24-01134","R24-01143","R24-01144","R24-01148","R24-01149","R24-01150","R24-01154","R24-01161","R24-01162","R24-01164","R24-01166","R24-01167","R24-01168","R24-01170","R24-01175","R24-01790","R24-01801","R24-01802","R24-01803","R24-01804","R24-01805","R24-01811","R24-01813","R24-01815","R24-01816","R24-01820","R24-01821","R24-01823","R24-01824","R24-01826","R24-01828","R24-01830","R24-01831","R24-01833","R24-01837","R24-01845","R24-01853","R24-01856","R24-01861","R24-01862","R24-01865","R24-01873","R24-01881","R24-01882","R24-01893","R24-01901","R24-01907","R24-01911","R24-01917","R24-01918","R24-01919","R24-01922","R24-01936","R24-01950","R24-01956","R24-01960","R24-01961","R24-04022","R24-04023","R24-04024","R24-04025","R24-04026","R24-04027","R24-04028","R24-04029","R24-04030","R24-04063","R24-04064","R24-04065","R24-04066","R24-04067","R24-04068","R24-04069","R24-04089","R24-04090","R24-04091","R24-04092","R24-04093","R24-04094","R24-04095","R24-04096","R24-04173","R24-04174","R24-04175","R24-04176","R24-04177","R24-04178","R24-04343","R24-04344","R24-04345","R24-04346","R24-04347","R24-04348","R24-04445","R24-04446","R24-04447","R24-04448","R24-04449","R24-04450","R24-04488","R24-04489","R24-04773","R24-04774","R24-04775","R24-04776","R24-04777","R24-04778","R24-04779","R24-04780","R24-04781","R24-04813","R24-04814","R24-04815","R24-04816","R24-04833","R24-04834","R24-04835","R24-04836","R24-04837","R24-04838","R24-04839","R24-04842","R24-04843","R24-04844","R24-04845","R24-04846","R24-04847","R24-04848","R24-04849","R24-04850","R24-04851","R24-05000","R24-05001","R24-05002","R24-05003","R24-05004","R24-05005","R24-05006","R24-05119","R24-05120","R24-05121","R24-05122","R24-05123","R24-05124","R24-05237","R24-05238","R24-05239","R24-05240","R24-05357","R24-05358","R24-05359","R24-05483","R24-05484","R24-05485","R24-05542","R24-05543","R24-05757","R24-05758","R24-05759","L25-31701-01","L25-31702-01","L25-31703-01","L25-31704-01","L25-31707-01","L25-31708-01","L25-31709-01","L46-61003-01","L25-31711-01","L25-31712-01","L25-31713-01","L25-31714-01","L25-31715-01","L25-31716-01","L25-31718-01","L25-31719-01","L25-31720-01","L25-31723-01","L25-31724-01","L25-31741-01","L25-31746-01","L25-31753-01","L25-31760-01","L25-31700-01","L25-31700-02","L25-31700-03","L25-31700-04","L25-31700-05","L25-31700-06","L25-31700-07","L25-31700-08","L25-17173-01","L25-17173-02","L25-17173-03","L25-17174-01","L25-31700-09","L25-31700-10","L25-31700-11","L25-31700-12","L25-31700-13","L25-31700-14","L25-31700-15","L25-31700-16","L25-31700-17","L25-31700-18","L25-31700-19","L25-31700-20","L25-31700-21","L25-31700-22","L25-31700-23","L25-31700-24","L25-31700-25","L25-31701-03","L25-31701-04","L25-31701-05","L25-31701-06","L25-31701-07","L25-31701-08","L25-31701-09","L25-31702-03","L25-31702-04","L25-31702-05","L25-31702-06","L25-31702-07","L25-31702-08","L25-31702-09","L25-31702-10","L25-31702-11","L25-31702-12","L25-31702-13","L25-31703-02","L25-31703-03","L25-31703-04","L25-31703-05","L25-31704-02","L25-31704-03","L25-31704-04","L25-31706-03","L25-31706-04","L25-31706-05","L25-31706-06","L25-31706-07","L25-31706-08","L25-31706-09","L25-31707-02","L25-31707-03","L25-31707-04","L25-31707-05","L25-31707-06","L25-31707-07","L25-31707-08","L25-31707-09","L25-31707-10","L25-31707-11","L25-31707-12","L25-31708-02","L25-31708-03","L25-31708-04","L25-31708-05","L25-31709-02","L25-31709-03","L25-31709-04","L25-31711-02","L25-31711-03","L25-31711-04","L25-31711-05","L25-31712-02","L25-31712-03","L25-31712-04","L25-31712-05","L25-31712-06","L25-31712-07","L25-31712-08","L25-31712-09","L25-31713-02","L25-31713-03","L25-31713-04","L25-31713-05","L25-31714-02","L25-31714-03","L25-31715-02","L25-31715-03","L25-31716-02","L25-31716-03","L25-31718-02","L25-31719-02","L25-31719-03","L25-31719-04","L25-31719-05","L25-31719-06","L25-31719-07","L25-31720-02","L25-31720-03","L25-31720-04","L25-31720-05","L25-31721-03","L25-31721-04","L25-31721-05","L25-31721-06","L25-31721-07","L25-31721-08","L25-31721-09","L25-31721-10","L25-31721-11","L25-31721-12","L25-31723-02","L25-31723-03","L25-31724-02","L25-31724-03","L25-31724-04","L25-31741-02","L25-31741-03","L25-31741-04","L25-31746-03","L25-31746-04","L25-31746-05","L25-31753-02","L25-31753-03","L25-31760-02","L25-31760-03","L25-31760-04","L25-31760-05","L25-31799-01","L25-31799-02","L25-31799-03","L25-31799-04","L25-31799-05","L25-31799-06","M25-17151-01","M25-17152-01","M25-17134-01","M25-17134-02","M25-17134-03","M25-17134-04","M25-17134-05","M25-17128-01","M25-17128-02","M25-17128-03","M25-17128-04","M25-17126-02","M25-17126-03","M25-17126-04","M25-17126-05","M25-17126-06","M25-17126-07","M25-17125-01","M25-17124-01","M25-746-01","M25-746-02","M25-746-03","M25-17130-01","L25-31712-10","L25-17174-02","L25-17173-04","R25-17170-01","M25-17150-01","M25-17150-02","M25-17150-03","M46-61001-01","L46-61002-01","M25-17149-01","M25-17149-02","M25-17147-01","M25-353-01","M25-355-01","M25-355-02","M25-355-03","M25-355-04","M25-17138-01","M25-17138-02","L25-31799-07","L25-31799-08","L25-31712-11","M25-17130-02","M25-17130-03","M25-17131-01","M25-515-01","M25-516-01","L25-31703-06","M25-17154-01","M25-17153-02","M25-17153-03","R25-17167-02","R25-17167-03","L25-31723-04","L25-31701-10","L25-17174-03","M25-17150-04","M25-17149-03","M25-17155-01","L25-31704-05","M25-17138-03","W3-16961","W3-19270","W3-19910","W3-15073","W3-18931","W3-18386","W3-26088","W3-25829","W3-17576","W3-26083","W3-21462","W3-19911","W3-20610","W3-19379","W3-20055","W3-20716","W3-20069","W3-18391","W3-17487","W3-16962","W3-17261","W3-20387","W3-16786","W3-20721","W3-20071","W3-20349","W3-16010","W3-19273","W3-17488","W3-14965","W3-15069","W3-16963","W3-19915","W3-19382","W3-24998","W3-18392","W3-16541","W3-17573","W3-16195","W3-18436","W3-16975","W3-17272"],"CHA":["R24-00329","R24-00336","R24-00348","R24-00350","R24-00376","R24-00410","R24-00412","R24-00413","R24-00425","R24-00430","R24-00431","R24-00433","R24-00448","R24-00449","R24-00973","R24-00975","R24-00977","R24-00978","R24-00981","R24-00984","R24-00985","R24-00986","R24-00987","R24-00990","R24-00991","R24-00994","R24-00995","R24-00997","R24-00999","R24-01001","R24-01002","R24-01003","R24-01004","R24-01005","R24-01006","R24-01007","R24-01008","R24-01011","R24-01018","R24-01020","R24-01024","R24-01025","R24-01027","R24-01030","R24-01033","R24-01035","R24-01036","R24-01037","R24-01038","R24-01045","R24-01050","R24-01053","R24-01054","R24-01057","R24-01058","R24-01059","R24-01061","R24-01069","R24-01070","R24-01075","R24-01080","R24-01085","R24-01088","R24-01091","R24-01092","R24-01097","R24-01102","R24-01104","R24-01105","R24-01106","R24-01110","R24-01111","R24-01112","R24-01114","R24-01116","R24-01117","R24-01119","R24-01121","R24-01124","R24-01125","R24-01126","R24-01127","R24-01128","R24-01129","R24-01130","R24-01131","R24-01132","R24-01135","R24-01136","R24-01137","R24-01138","R24-01139","R24-01141","R24-01142","R24-01146","R24-01147","R24-01151","R24-01152","R24-01153","R24-01156","R24-01157","R24-01158","R24-01160","R24-01163","R24-01165","R24-01169","R24-01171","R24-01172","R24-01173","R24-01176","R24-01177","R24-01179","R24-01181","R24-01641","R24-01643","R24-01644","R24-01646","R24-01650","R24-01652","R24-01653","R24-01655","R24-01656","R24-01657","R24-01660","R24-01661","R24-01664","R24-01667","R24-01668","R24-01669","R24-01671","R24-01674","R24-01678","R24-01680","R24-01681","R24-01682","R24-01685","R24-01686","R24-01689","R24-01690","R24-01691","R24-01692","R24-01694","R24-01695","R24-01697","R24-01699","R24-01702","R24-01704","R24-01705","R24-01708","R24-01710","R24-01717","R24-01718","R24-01719","R24-01720","R24-01722","R24-01723","R24-01724","R24-01727","R24-01728","R24-01732","R24-01737","R24-01739","R24-01740","R24-01741","R24-01742","R24-01743","R24-01746","R24-01753","R24-01754","R24-01755","R24-01758","R24-01759","R24-01761","R24-01763","R24-01764","R24-01766","R24-01773","R24-01774","R24-01776","R24-01777","R24-01778","R24-01779","R24-01783","R24-01785","R24-01786","R24-01788","R24-01792","R24-01793","R24-01794","R24-01796","R24-01797","R24-01799","R24-01806","R24-01810","R24-01817","R24-01825","R24-01827","R24-01832","R24-01836","R24-01838","R24-01840","R24-01841","R24-01842","R24-01843","R24-01844","R24-01847","R24-01849","R24-01850","R24-01851","R24-01852","R24-01855","R24-01857","R24-01858","R24-01859","R24-01860","R24-01864","R24-01866","R24-01867","R24-01868","R24-01869","R24-01870","R24-01872","R24-01874","R24-01875","R24-01876","R24-01877","R24-01879","R24-01880","R24-01883","R24-01886","R24-01889","R24-01892","R24-01897","R24-01898","R24-01899","R24-01904","R24-01906","R24-01908","R24-01912","R24-01914","R24-01920","R24-01923","R24-01926","R24-01927","R24-01928","R24-01929","R24-01932","R24-01933","R24-01934","R24-01937","R24-01939","R24-01940","R24-01941","R24-01943","R24-01944","R24-01945","R24-01948","R24-01949","R24-01951","R24-01952","R24-01953","R24-01954","R24-01955","R24-01957","R24-01958","R24-01959","R24-01962","R24-04015","R24-04016","R24-04017","R24-04018","R24-04019","R24-04020","R24-04021","R24-04116","R24-04117","R24-04118","R24-04119","R24-04120","R24-04121","R24-04122","R24-04191","R24-04403","R24-04404","R24-04405","R24-04406","R24-04407","R24-04438","R24-04439","R24-04526","R24-04527","R24-04528","R24-04529","R24-04530","R24-04531","R24-04532","R24-04533","R24-04692","R24-04693","R24-04694","R24-04695","R24-04696","R24-04697","R24-04698","R24-04699","R24-04700","R24-04701","R24-04702","R24-04703","R24-04704","R24-04705","R24-04706","R24-04707","R24-04708","R24-04817","R24-04818","R24-04819","R24-04820","R24-04821","R24-04822","R24-04840","R24-04841","R24-04931","R24-04932","R24-04933","R24-04934","R24-04935","R24-04936","R24-04937","R24-04938","R24-04939","R24-05241","R24-05242","R24-05243","R24-05360","R24-05361","R24-05476","R24-05477","R24-05478","R24-05479","R24-05480","R24-05481","R24-05482","R24-05486","R24-05487","R24-05488","R24-05489","R24-05544","R24-05545","R24-05546","R24-05547","R24-05584","R24-05585","R24-05590","R24-05591","R24-05592","R24-05593","R24-05594","R24-05595","R24-05596","R24-05764","L25-31706-01","L25-31721-01","L25-32200-01","L25-32201-01","L25-32202-01","L25-32203-01","L25-32200-02","L25-32200-03","L25-32201-02","L25-32201-03","L25-32201-04","L25-32202-02","L25-32202-03","L25-32203-02","L25-32203-03","M25-748-01","M25-17300-01","M25-17300-02","M25-17300-03","M25-17300-04","M25-17300-05","M25-17300-06","L25-32203-04","L25-32202-04","L25-32200-04","W3-26076","W3-16120","W3-20516","W3-15391","W3-18921","W3-16592","W3-14864","W3-25961","W3-21232","W3-18453","W3-17958","W3-15227","W3-25993","W3-23543","W3-25916","W3-14632","W3-20311","W3-15741","W3-24154","W3-20328","W3-24625","W3-15739","W3-15413","W3-21221","W3-25449","W3-19748","W3-19786","W3-21921","W3-20472","W3-23807","W3-18454","W3-19324","W3-15373","W3-16403","W3-25850","W3-22905","W3-16945","W3-14430","W3-16285","W3-15396","W3-15658","W3-14865","W3-19328","W3-17714","W3-23838","W3-22011","W3-19617","W3-25909","W3-16041","W3-17151","W3-18457","W3-17963","W3-18260","W3-21222","W3-20316","W3-20490","W3-17426","W3-14545","W3-21926","W3-21425","W3-18920","W3-20522","W3-20181","W3-16955","W3-16038","W3-20116","W3-20228","W3-14658","W3-17996","W3-25309","W3-18025","W3-17177","R28-26074","R28-19829","R28-25849","R28-18022","R28-20313","ACCESS-25947","ACCESS-20111","ACCESS-25942"],"LYN":["R24-01665","R24-01670","R24-01698","R24-01744","R24-01749","R24-01762","R24-01795","R24-01798","R24-01800","R24-01808","R24-01812","R24-01818","R24-01819","R24-01822","R24-01835","R24-01839","R24-01846","R24-01848","R24-01854","R24-01871","R24-01890","R24-01894","R24-01895","R24-01900","R24-01903","R24-01905","R24-01910","R24-01913","R24-01915","R24-01916","R24-01931","R24-01935","R24-01947","R24-02766","R24-02778","R24-02789","R24-02853","R24-02862","R24-02869","R24-02873","R24-02887","R24-02888","R24-02890","R24-02892","R24-02894","R24-02895","R24-02896","R24-02897","R24-02898","R24-02899","R24-02900","R24-02901","R24-02902","R24-02903","R24-02905","R24-02907","R24-02908","R24-02909","R24-02910","R24-02911","R24-02912","R24-02913","R24-02914","R24-02915","R24-02916","R24-02917","R24-02918","R24-02920","R24-02921","R24-02922","R24-02923","R24-02924","R24-02925","R24-02926","R24-02927","R24-02928","R24-02930","R24-02931","R24-02932","R24-02933","R24-02934","R24-02935","R24-02937","R24-02938","R24-02939","R24-02940","R24-02941","R24-02944","R24-02946","R24-02947","R24-02948","R24-02949","R24-02951","R24-02954","R24-02956","R24-02957","R24-02958","R24-02959","R24-02960","R24-02961","R24-02962","R24-02963","R24-02964","R24-02965","R24-02966","R24-02967","R24-02968","R24-02969","R24-02970","R24-02971","R24-02972","R24-02973","R24-02974","R24-02977","R24-02978","R24-02979","R24-02980","R24-02981","R24-02982","R24-02983","R24-02984","R24-02985","R24-02986","R24-02987","R24-02988","R24-02989","R24-02990","R24-02991","R24-02992","R24-02993","R24-02994","R24-02995","R24-02996","R24-02997","R24-02998","R24-02999","R24-03001","R24-03002","R24-03003","R24-03004","R24-03005","R24-03006","R24-03007","R24-03008","R24-03009","R24-03011","R24-03012","R24-03014","R24-03015","R24-03017","R24-03018","R24-03019","R24-03020","R24-03021","R24-03022","R24-03023","R24-03025","R24-03027","R24-03028","R24-03029","R24-03030","R24-03031","R24-03032","R24-03033","R24-03034","R24-03035","R24-03036","R24-03037","R24-03038","R24-03039","R24-03041","R24-03042","R24-03043","R24-03044","R24-03045","R24-03046","R24-03047","R24-03048","R24-03049","R24-03050","R24-03051","R24-03052","R24-03053","R24-03055","R24-03056","R24-03058","R24-03059","R24-03060","R24-03061","R24-03062","R24-03063","R24-03064","R24-03065","R24-03066","R24-03067","R24-03068","R24-03069","R24-03070","R24-03071","R24-03072","R24-03073","R24-03074","R24-03075","R24-03076","R24-03077","R24-03078","R24-03079","R24-03080","R24-03081","R24-03082","R24-03083","R24-03084","R24-03085","R24-03086","R24-03087","R24-03088","R24-03089","R24-03090","R24-03091","R24-03092","R24-03094","R24-03095","R24-03096","R24-03097","R24-03098","R24-03099","R24-03100","R24-03101","R24-03102","R24-03103","R24-03104","R24-03105","R24-03106","R24-03107","R24-03108","R24-03585","R24-03587","R24-03589","R24-03594","R24-03596","R24-03597","R24-03598","R24-03599","R24-03600","R24-03601","R24-03603","R24-03604","R24-03606","R24-03607","R24-03609","R24-03610","R24-03611","R24-03612","R24-03613","R24-03614","R24-03615","R24-03616","R24-03617","R24-03618","R24-03619","R24-03620","R24-03621","R24-03622","R24-03623","R24-03624","R24-03625","R24-03626","R24-03627","R24-03628","R24-03630","R24-03631","R24-03632","R24-03634","R24-03635","R24-03638","R24-03640","R24-03641","R24-03643","R24-03644","R24-03645","R24-03647","R24-03649","R24-03650","R24-03651","R24-03653","R24-03654","R24-03655","R24-03656","R24-03657","R24-03659","R24-03660","R24-03661","R24-03662","R24-03663","R24-03665","R24-03667","R24-03668","R24-03669","R24-03670","R24-03671","R24-03672","R24-03673","R24-03674","R24-03677","R24-03678","R24-03679","R24-03680","R24-03681","R24-03683","R24-03684","R24-03686","R24-03689","R24-03690","R24-03691","R24-03692","R24-03693","R24-03694","R24-03695","R24-03696","R24-03697","R24-03698","R24-03699","R24-03700","R24-03701","R24-03702","R24-03703","R24-03704","R24-03705","R24-03706","R24-03707","R24-03708","R24-03709","R24-03710","R24-04081","R24-04082","R24-04083","R24-04084","R24-04085","R24-04086","R24-04087","R24-04088","R24-04123","R24-04124","R24-04125","R24-04126","R24-04127","R24-04128","R24-04129","R24-04185","R24-04186","R24-04187","R24-04188","R24-04189","R24-04190","R24-04199","R24-04200","R24-04201","R24-04202","R24-04203","R24-04204","R24-04229","R24-04230","R24-04386","R24-04387","R24-04388","R24-04389","R24-04390","R24-04460","R24-04461","R24-04462","R24-04463","R24-04464","R24-04479","R24-04480","R24-04481","R24-04482","R24-04483","R24-04484","R24-04485","R24-04490","R24-04491","R24-04492","R24-04493","R24-04494","R24-04542","R24-04543","R24-04544","R24-04545","R24-04557","R24-04558","R24-04559","R24-04560","R24-04567","R24-04568","R24-04569","R24-04573","R24-04574","R24-04926","R24-04927","R24-04928","R24-04929","R24-04930","R24-04991","R24-04992","R24-04993","R24-04994","R24-04995","R24-04996","R24-04997","R24-04998","R24-04999","R24-05026","R24-05027","R24-05028","R24-05029","R24-05030","R24-05031","R24-05109","R24-05110","R24-05111","R24-05112","R24-05113","R24-05114","R24-05115","R24-05116","R24-05117","R24-05118","R24-05174","R24-05175","R24-05176","R24-05177","R24-05201","R24-05202","R24-05203","R24-05204","R24-05205","R24-05206","R24-05207","R24-05208","R24-05209","R24-05210","R24-05211","R24-05212","R24-05300","R24-05301","R24-05302","R24-05303","R24-05304","R24-05305","R24-05306","R24-05307","R24-05372","R24-05373","R24-05374","R24-05375","R24-05376","R24-05377","R24-05378","R24-05379","R24-05380","R24-05381","R24-05382","R24-05383","R24-05384","R24-05385","R24-05386","R24-05387","R24-05395","R24-05396","R24-05397","R24-05398","R24-05399","R24-05400","R24-05401","R24-05402","R24-05403","R24-05404","R24-05405","R24-05406","R24-05407","R24-05469","R24-05470","R24-05471","R24-05472","R24-05473","R24-05474","R24-05475","R24-05506","R24-05507","R24-05508","R24-05509","R24-05510","R24-05511","R24-05555","R24-05556","R24-05557","R24-05558","R24-05559","R24-05560","R24-05577","R24-05578","R24-05579","R24-05580","R24-05581","R24-05582","R24-05583","R24-05608","R24-05609","R24-05610","R24-05611","R24-05612","R24-05613","R24-05614","R24-05732","R24-05733","R24-05734","R24-05735","R24-05745","R24-05751","R24-05769","R24-05771","R24-05772","R24-05774","L25-30500-01","L25-30501-01","L25-30502-01","L25-31100-01","L25-31101-01","L25-32900-01","L25-32901-01","L25-32902-01","L25-32903-01","L25-32905-01","L25-32906-01","L25-32907-01","L25-33100-01","L25-32903-02","L25-30500-02","L25-30500-03","L25-30500-04","L25-30500-05","L25-30501-02","L25-30501-03","L25-30501-04","L25-30502-02","L25-30502-03","L25-30502-04","L25-31100-02","L25-31100-03","L25-31100-04","L25-31100-05","L25-31101-02","L25-31101-03","L25-31101-04","L25-31101-05","L25-32900-02","L25-32900-03","L25-32901-02","L25-32901-03","L25-32902-02","L25-32902-03","L25-32902-04","L25-32902-05","L25-32902-06","L25-32902-07","L25-32902-08","L25-32902-09","L25-32902-10","L25-32902-11","L25-32903-03","L25-32903-04","L25-32903-05","L25-32903-06","L25-32903-07","L25-32903-08","L25-32903-09","L25-32903-10","L25-32903-11","L25-32903-12","L25-32905-02","L25-32905-03","L25-32906-02","L25-32907-02","L25-33100-02","L25-33100-03","M25-17469-01","M25-17469-02","M25-17469-03","M25-17469-04","M25-17469-05","M25-17469-06","M25-17470-01","L25-32902-12","M25-17470-02","M25-17470-03","M25-17470-04","M25-17470-05","M25-17472-01","M25-17472-02","L25-32901-04","L25-30502-05","L25-30501-05","M25-16855-01","M25-16855-02","M25-16855-03","R25-16867-01","R25-16867-02","R25-16867-03","R25-16867-04","R25-11034-01","M25-17466-01","M25-1-01","M25-3-01","M25-3-02","R25-11047-01","M25-16858-01","M25-16858-02","L25-30500-06","L25-32905-04","W3-26092","W3-26039","W3-26094","W3-26081","W3-26079","W3-21548","W3-25964","W3-25943","W3-17208","W3-19673","W3-18824","W3-24875","W3-14819","W3-25878","W3-17585","W3-18891","W3-14401","W3-25830","W3-26077","W3-18105","W3-15834","W3-17763","W3-18286","W3-17347","W3-15521","W3-20978","W3-21308","W3-19390","W3-21339","W3-16901","W3-15759","W3-17940","W3-25913","W3-17617","W3-21031","W3-17207","W3-16102","W3-14703","W3-19588","W3-19396","W3-17911","W3-18643","W3-15438","W3-14722","W3-14761","W3-15502","W3-23456","W3-26013","W3-26086","W3-26018","W3-16144","W3-25999","W3-19803","W3-25854","W3-21029","W3-16006","W3-15329","W3-20244","W3-15484","W3-22508","W3-22605","W3-16036","W3-17213","W3-24113","W3-15507","W3-23276","W3-24059","W3-22509","W3-16308","W3-16997","W3-20161","W3-16103","W3-16357","W3-21039","W3-20547","W3-17089","W3-20156","W3-16416","W3-19898","W3-19397","W3-21738","W3-21435","W3-17430","W3-18224","W3-15588","W3-18515","W3-15920","W3-18905","W3-14747","W3-18749","W3-18895","W3-15596","W3-21658","W3-22183","W3-14398","W3-15629","W3-21105","W3-16464","W3-20148","W3-20541","W3-16143","W3-24056","W3-20159","W3-22901","W3-19807","W3-19896","W3-25412","W3-15788","W3-18826","W3-15729","W3-17311","W3-21597","W3-25341","W3-17011","W3-14596","W3-21104","W3-17915"],"CTI":[]}},"Novanglia":{"en":"RR Bus Novanglia","fr":"RR Bus Nouvelle-Anglie","stops":{"HLT":["R24-00208","R24-00232","R24-00233","R24-00234","R24-00235","R24-00236","R24-00237","R24-00239","R24-00243","R24-00244","R24-00245","R24-00246","R24-00248","R24-00249","R24-00250","R24-00252","R24-00254","R24-00258","R24-00259","R24-00260","R24-00261","R24-00262","R24-00263","R24-00267","R24-00268","R24-00269","R24-00270","R24-00273","R24-00275","R24-00276","R24-00277","R24-00278","R24-00279","R24-00280","R24-00281","R24-00283","R24-00284","R24-00286","R24-00287","R24-00288","R24-00289","R24-00291","R24-00292","R24-00293","R24-00294","R24-00295","R24-00296","R24-00297","R24-00298","R24-00299","R24-00300","R24-00302","R24-00303","R24-00304","R24-00305","R24-00306","R24-00308","R24-00309","R24-00310","R24-00311","R24-00312","R24-00313","R24-00314","R24-00315","R24-00317","R24-00318","R24-00319","R24-00320","R24-00321","R24-00322","R24-00323","R24-00324","R24-00325","R24-00326","R24-00327","R24-00643","R24-00644","R24-00647","R24-00650","R24-00657","R24-00660","R24-00661","R24-00665","R24-00668","R24-00669","R24-00682","R24-00687","R24-00690","R24-00692","R24-00699","R24-00704","R24-00707","R24-00715","R24-00718","R24-00721","R24-00727","R24-00734","R24-00740","R24-00741","R24-00743","R24-00744","R24-00746","R24-00749","R24-00753","R24-00755","R24-00757","R24-00758","R24-00773","R24-00777","R24-00781","R24-00785","R24-00787","R24-00797","R24-00801","R24-00803","R24-00804","R24-00811","R24-00813","R24-00814","R24-00818","R24-00822","R24-00823","R24-00826","R24-00828","R24-00829","R24-00832","R24-00833","R24-00842","R24-00847","R24-00849","R24-00854","R24-00855","R24-00859","R24-00865","R24-00870","R24-00871","R24-00873","R24-00882","R24-00883","R24-00885","R24-00891","R24-00895","R24-00899","R24-00901","R24-00904","R24-00916","R24-00919","R24-00921","R24-00925","R24-00929","R24-00932","R24-00939","R24-00947","R24-00954","R24-00956","R24-00959","R24-00961","R24-00971","R24-04038","R24-04039","R24-04040","R24-04041","R24-04042","R24-04043","R24-04044","R24-04045","R24-04046","R24-04070","R24-04071","R24-04072","R24-04073","R24-04136","R24-04137","R24-04138","R24-04139","R24-04140","R24-04141","R24-04142","R24-04143","R24-04144","R24-04154","R24-04155","R24-04156","R24-04157","R24-04158","R24-04159","R24-04160","R24-04161","R24-04162","R24-04163","R24-04164","R24-04165","R24-04250","R24-04251","R24-04252","R24-04253","R24-04262","R24-04263","R24-04264","R24-04265","R24-04266","R24-04267","R24-04332","R24-04333","R24-04334","R24-04335","R24-04336","R24-04349","R24-04350","R24-04351","R24-04352","R24-04353","R24-04354","R24-04355","R24-04356","R24-04357","R24-04358","R24-04412","R24-04413","R24-04414","R24-04415","R24-04416","R24-04417","R24-04418","R24-04426","R24-04427","R24-04428","R24-04429","R24-04430","R24-04431","R24-04432","R24-04433","R24-04434","R24-04435","R24-04436","R24-04437","R24-04473","R24-04474","R24-04475","R24-04476","R24-04477","R24-04478","R24-04551","R24-04552","R24-04553","R24-04554","R24-04561","R24-04562","R24-04563","R24-04577","R24-04578","R24-04579","R24-04580","R24-04750","R24-04751","R24-04752","R24-04753","R24-04754","R24-04755","R24-04756","R24-04757","R24-04758","R24-04759","R24-04789","R24-04790","R24-04791","R24-04792","R24-04793","R24-04794","R24-04795","R24-04796","R24-04797","R24-04798","R24-04852","R24-04853","R24-04854","R24-04855","R24-04856","R24-04857","R24-04858","R24-04859","R24-04860","R24-04869","R24-04870","R24-04871","R24-04872","R24-05015","R24-05016","R24-05017","R24-05018","R24-05019","R24-05020","R24-05035","R24-05036","R24-05037","R24-05038","R24-05039","R24-05040","R24-05041","R24-05157","R24-05158","R24-05159","R24-05160","R24-05161","R24-05162","R24-05213","R24-05214","R24-05215","R24-05216","R24-05217","R24-05218","R24-05244","R24-05245","R24-05246","R24-05247","R24-05248","R24-05249","R24-05250","R24-05367","R24-05368","R24-05369","R24-05370","R24-05371","R24-05490","R24-05491","R24-05492","R24-05493","R24-05494","R24-05495","R24-05501","R24-05502","R24-05503","R24-05504","R24-05505","R24-05615","R24-05616","R24-05617","R24-05618","R24-05619","R24-05620","R24-05621","R24-05676","R24-05677","R24-05678","R24-05679","R24-05680","R24-05681","R24-05682","R24-05740","R24-05752","R24-05754","L25-30000-01","L25-30001-01","L25-30002-01","L25-30003-01","L25-30004-01","L25-30006-01","L25-30007-01","L25-30008-01","L25-30009-01","L25-30010-01","L25-30011-01","L25-30012-01","L25-30014-01","L25-30016-01","L25-31200-01","L25-31201-01","L25-31202-01","L25-31203-01","L25-31204-01","L25-31205-01","L25-31207-01","L25-31208-01","L25-31210-01","L25-31211-01","L25-31212-01","L25-31213-01","L25-31214-01","L25-31216-01","L25-31217-01","L25-31218-01","L25-31219-01","L25-30000-02","L25-30000-03","L25-30000-04","L25-30000-05","L25-30000-06","L25-30000-07","L25-30000-08","L25-30001-02","L25-30001-03","L25-30001-04","L25-30001-05","L25-30001-06","L25-30001-07","L25-30001-08","L25-30001-09","L25-30001-10","L25-30002-02","L25-30002-03","L25-30002-04","L25-30002-05","L25-30003-02","L25-30003-03","L25-30003-04","L25-30003-05","L25-30003-06","L25-30003-07","L25-30004-02","L25-30004-03","L25-30004-04","L25-30004-05","L25-30006-02","L25-30006-03","L25-30007-02","L25-30007-03","L25-30007-04","L25-30008-02","L25-30008-03","L25-30008-04","L25-30008-05","L25-30009-02","L25-30009-03","L25-30009-04","L25-30010-02","L25-30011-02","L25-30011-03","L25-30011-04","L25-30011-05","L25-30012-02","L25-30014-02","L25-30014-03","L25-30014-04","L25-30014-05","L25-30014-06","L25-30014-07","L25-30016-02","L25-30016-03","L25-30016-04","L25-31200-02","L25-31200-03","L25-31200-04","L25-31200-05","L25-31200-06","L25-31201-02","L25-31201-03","L25-31201-04","L25-31201-05","L25-31201-06","L25-31201-07","L25-31202-02","L25-31202-03","L25-31202-04","L25-31202-05","L25-31202-06","L25-31202-07","L25-31203-02","L25-31203-03","L25-31203-04","L25-31203-05","L25-31204-02","L25-31204-03","L25-31205-02","L25-31205-03","L25-31205-04","L25-31205-05","L25-31205-06","L25-31207-02","L25-31207-03","L25-31207-04","L25-31207-05","L25-31208-02","L25-31208-03","L25-31210-02","L25-31210-03","L25-31210-04","L25-31212-02","L25-31212-03","L25-31214-02","L25-31214-03","L25-31216-02","L25-31216-03","L25-31217-02","L25-31217-03","L25-31217-04","L25-31218-02","L25-31218-03","L25-31219-02","L25-31211-02","M25-17038-01","M25-17038-02","M25-17038-03","M25-17038-04","M25-17038-05","M25-17038-06","M25-17040-01","M25-17040-02","M25-17041-01","M25-17042-01","M25-17042-02","L25-31213-02","M25-16761-01","M25-16761-02","M25-16761-03","M25-16761-04","M25-16763-01","M25-16765-01","M25-16767-01","M25-16755-01","M25-16756-01","L25-30001-11","M25-17038-07","M25-17038-08","M25-17038-09","M25-17038-10","M25-755-01","M25-755-02","R25-2514-01","R25-2514-02","L25-31214-04","R25-2510-01","R25-17068-01","M25-17038-11","M25-17108-01","M25-17108-02","M25-17107-01","M25-17106-01","M25-1063-01","M25-1066-01","M25-1068-01","R25-15597-01","R25-15598-01","L25-31200-07","M25-17048-01","M25-17048-02","M25-17048-03","M25-17048-04","M25-17048-05","M25-17056-01","M25-17048-06","M25-17049-01","M25-17049-02","M25-17049-03","M25-762-01","M25-18064-01","M25-16756-02","M25-16756-03","M25-16756-04","M25-16755-02","M25-16755-03","M25-16755-04","M25-16755-05","M25-16755-06","M25-16755-07","M25-16754-01","M25-584-01","M25-584-02","M25-17038-12","L25-31207-06","M25-17038-13","M25-16761-05","L25-30004-06","W3-00648","W3-00680","W3-00739","W3-26100","W3-01659","W3-00758","W3-00646","W3-01982","W3-03381","W3-00685","W3-00957","W3-01017","W3-02047","W3-00677","W3-01465","W3-02984","W3-03003","W3-01958","W3-01599","W3-02480","W3-26548","W3-02772","W3-01350","W3-03087","W3-02237","W3-01961","W3-01450","W3-02218","W3-02840","W3-01985","W3-03840","W3-24137","W3-01553","W3-02481","W3-01596","W3-00998","W3-01018","W3-01044","W3-02773","W3-01466","W3-24132","W3-01166","W3-02991","W3-01047","R28-02479","R28-00667","R28-02181","R28-02658","R28-14751","R28-26691","R28-00733","ACCESS-2212"],"SMR":["R24-00334","R24-00338","R24-00349","R24-00353","R24-00356","R24-00357","R24-00358","R24-00361","R24-00362","R24-00363","R24-00364","R24-00370","R24-00377","R24-00378","R24-00381","R24-00385","R24-00387","R24-00388","R24-00394","R24-00399","R24-00401","R24-00402","R24-00404","R24-00642","R24-00653","R24-00656","R24-00667","R24-00670","R24-00674","R24-00681","R24-00684","R24-00688","R24-00689","R24-00694","R24-00696","R24-00701","R24-00716","R24-00719","R24-00722","R24-00724","R24-00726","R24-00728","R24-00732","R24-00742","R24-00754","R24-00762","R24-00765","R24-00767","R24-00775","R24-00778","R24-00786","R24-00788","R24-00789","R24-00790","R24-00791","R24-00792","R24-00793","R24-00794","R24-00795","R24-00796","R24-00798","R24-00799","R24-00800","R24-00805","R24-00806","R24-00807","R24-00808","R24-00810","R24-00815","R24-00816","R24-00819","R24-00820","R24-00821","R24-00824","R24-00825","R24-00827","R24-00830","R24-00831","R24-00835","R24-00836","R24-00837","R24-00838","R24-00840","R24-00844","R24-00845","R24-00846","R24-00848","R24-00850","R24-00851","R24-00852","R24-00856","R24-00857","R24-00858","R24-00860","R24-00861","R24-00862","R24-00863","R24-00864","R24-00866","R24-00867","R24-00868","R24-00869","R24-00872","R24-00874","R24-00876","R24-00877","R24-00878","R24-00879","R24-00880","R24-00881","R24-00886","R24-00887","R24-00888","R24-00889","R24-00890","R24-00892","R24-00893","R24-00894","R24-00896","R24-00897","R24-00898","R24-00902","R24-00903","R24-00905","R24-00906","R24-00907","R24-00908","R24-00910","R24-00911","R24-00912","R24-00913","R24-00914","R24-00915","R24-00917","R24-00918","R24-00920","R24-00922","R24-00923","R24-00927","R24-00928","R24-00930","R24-00931","R24-00933","R24-00934","R24-00935","R24-00936","R24-00938","R24-00940","R24-00942","R24-00943","R24-00945","R24-00946","R24-00948","R24-00949","R24-00950","R24-00951","R24-00952","R24-00953","R24-00955","R24-00957","R24-00958","R24-00960","R24-00962","R24-00963","R24-00964","R24-00965","R24-00966","R24-00967","R24-00968","R24-00969","R24-00970","R24-00972","R24-00974","R24-00976","R24-00979","R24-00982","R24-00983","R24-00989","R24-00992","R24-00993","R24-00998","R24-01000","R24-01010","R24-01013","R24-01015","R24-01016","R24-01017","R24-01022","R24-01023","R24-01026","R24-01028","R24-01031","R24-01034","R24-01040","R24-01041","R24-01046","R24-01049","R24-01052","R24-01055","R24-01056","R24-01063","R24-01064","R24-01065","R24-01066","R24-01067","R24-01068","R24-01071","R24-01072","R24-01073","R24-01077","R24-01078","R24-01079","R24-01082","R24-01083","R24-01084","R24-01098","R24-01099","R24-01103","R24-01107","R24-01108","R24-01289","R24-01299","R24-01303","R24-01308","R24-01309","R24-01312","R24-01316","R24-01336","R24-01341","R24-01342","R24-01346","R24-01360","R24-01361","R24-01362","R24-01371","R24-01383","R24-01384","R24-01392","R24-01394","R24-01395","R24-01398","R24-01407","R24-01409","R24-01410","R24-01411","R24-01412","R24-01413","R24-01414","R24-01415","R24-01416","R24-01417","R24-01418","R24-01420","R24-01423","R24-01424","R24-01425","R24-01426","R24-01427","R24-01428","R24-01430","R24-01432","R24-01435","R24-01436","R24-01437","R24-01441","R24-01447","R24-01448","R24-01452","R24-01453","R24-01454","R24-01455","R24-01459","R24-01460","R24-01461","R24-01462","R24-01465","R24-01467","R24-01468","R24-01469","R24-01471","R24-01474","R24-01477","R24-01479","R24-01480","R24-01482","R24-01483","R24-01484","R24-01488","R24-01489","R24-01490","R24-01491","R24-01492","R24-01493","R24-01498","R24-01499","R24-01500","R24-01501","R24-01502","R24-01504","R24-01505","R24-01508","R24-01509","R24-01513","R24-01515","R24-01516","R24-01517","R24-01521","R24-01522","R24-01526","R24-01528","R24-01533","R24-01536","R24-01537","R24-01540","R24-01541","R24-01544","R24-01545","R24-01546","R24-01547","R24-01548","R24-01549","R24-01552","R24-01553","R24-01555","R24-01556","R24-01558","R24-01560","R24-01561","R24-01562","R24-01563","R24-01565","R24-01566","R24-01568","R24-01571","R24-01572","R24-01573","R24-01574","R24-01575","R24-01576","R24-01578","R24-01579","R24-01582","R24-01583","R24-01587","R24-01588","R24-01591","R24-01592","R24-01593","R24-01595","R24-01596","R24-01598","R24-01601","R24-01602","R24-01606","R24-01607","R24-01609","R24-04053","R24-04054","R24-04055","R24-04056","R24-04057","R24-04097","R24-04098","R24-04099","R24-04100","R24-04101","R24-04102","R24-04103","R24-04104","R24-04105","R24-04106","R24-04151","R24-04152","R24-04153","R24-04245","R24-04246","R24-04247","R24-04248","R24-04249","R24-04391","R24-04392","R24-04393","R24-04394","R24-04395","R24-04396","R24-04397","R24-04421","R24-04451","R24-04452","R24-04453","R24-04454","R24-04455","R24-04456","R24-04457","R24-04458","R24-04459","R24-04502","R24-04503","R24-04504","R24-04505","R24-04506","R24-04981","R24-04982","R24-04983","R24-04984","R24-04985","R24-04986","R24-04987","R24-04988","R24-04989","R24-05168","R24-05169","R24-05170","R24-05171","R24-05172","R24-05173","R24-05191","R24-05192","R24-05193","R24-05194","R24-05195","R24-05196","R24-05197","R24-05198","R24-05199","R24-05200","R24-05231","R24-05232","R24-05233","R24-05234","R24-05235","R24-05236","R24-05512","R24-05513","R24-05514","R24-05515","R24-05561","R24-05562","R24-05563","R24-05564","R24-05565","R24-05566","R24-05567","R24-05765","L25-32300-01","L25-32301-01","L25-32302-01","L25-32303-01","L25-32306-01","L25-32307-01","L25-32308-01","L25-32309-01","L25-32310-01","L25-32311-01","L25-32312-01","L25-32313-01","L25-32314-01","L25-32315-01","L25-32300-02","L25-32300-03","L25-32300-04","L25-32300-05","L25-32300-06","L25-32300-07","L25-32300-08","L25-32300-09","L25-32300-10","L25-32300-11","L25-32300-12","L25-32300-13","L25-32301-02","L25-32301-03","L25-32301-04","L25-32301-05","L25-32302-02","L25-32302-03","L25-32302-04","L25-32303-02","L25-32303-03","L25-32303-04","L25-32303-05","L25-32306-02","L25-32306-03","L25-32306-04","L25-32306-05","L25-32306-06","L25-32306-07","L25-32306-08","L25-32307-02","L25-32307-03","L25-32307-04","L25-32307-05","L25-32307-06","L25-32308-02","L25-32308-03","L25-32309-02","L25-32309-03","L25-32309-04","L25-32310-02","L25-32310-03","L25-32310-04","L25-32311-02","L25-32311-03","L25-32312-02","L25-32313-02","L25-32313-03","L25-32313-04","L25-32314-02","L25-32314-03","L25-32315-02","L25-32300-14","M25-17306-01","M25-17309-01","M25-17309-02","M25-17309-03","L25-32301-06","M25-17311-01","M25-17311-02","M25-17311-03","M25-17309-04","M25-17309-05","M25-17309-06","M25-17309-07","M25-17306-02","M25-17306-03","L25-32315-03","W3-00726","W3-02374","W3-02106","W3-00675","W3-00679","W3-01436","W3-16275","W3-00797","W3-03363","W3-02046","W3-25918","W3-00723","W3-00645","W3-00647","W3-02538","W3-18137","W3-02544","W3-01453","W3-02887","W3-00804","W3-02771","W3-00643","W3-02169","W3-02110","W3-17869","W3-01799","W3-02135","W3-02589","W3-19422","W3-01798","W3-17870","W3-26052","W3-02898","W3-02782","W3-02531","W3-02190","W3-02854","W3-01316","W3-16383","W3-17868","W3-02593","W3-00725","W3-02186","W3-02634","W3-03490","W3-01215","W3-01797","W3-19472","W3-01828","W3-01953","W3-14483","W3-01928","W3-00691","W3-02344","W3-03639","W3-01417","W3-02108","W3-00946","W3-02071","W3-01962","W3-23672","W3-02967","W3-02678","W3-01223","W3-02202","W3-04048","W3-20046","W3-15866","W3-03324","W3-00816","W3-01307","W3-03605","W3-01461","W3-01843","W3-03671","W3-02111","W3-01315","W3-02729","W3-00805","W3-00950","W3-03194","W3-01655","W3-16714","W3-01668","W3-18555","W3-03634","W3-16177","W3-02068","W3-18140","W3-01480","W3-01052","W3-01457","W3-18142","W3-02672","W3-01866","W3-04050","W3-02559","W3-03369","W3-03188","W3-02885","W3-02707","W3-02488","W3-03443","W3-01789","W3-03366","R28-00773","R28-02490","R28-25890","R28-25593","R28-22401"],"LIS":["R24-00988","R24-01009","R24-01014","R24-01019","R24-01021","R24-01029","R24-01042","R24-01044","R24-01047","R24-01051","R24-01074","R24-01086","R24-01087","R24-01090","R24-01100","R24-01277","R24-01280","R24-01283","R24-01295","R24-01297","R24-01311","R24-01319","R24-01329","R24-01330","R24-01331","R24-01338","R24-01339","R24-01368","R24-01379","R24-01388","R24-01393","R24-01399","R24-01401","R24-01403","R24-01408","R24-01419","R24-01421","R24-01422","R24-01429","R24-01431","R24-01433","R24-01434","R24-01438","R24-01439","R24-01440","R24-01442","R24-01443","R24-01444","R24-01445","R24-01446","R24-01449","R24-01451","R24-01456","R24-01457","R24-01458","R24-01463","R24-01464","R24-01466","R24-01470","R24-01472","R24-01473","R24-01475","R24-01476","R24-01478","R24-01481","R24-01486","R24-01487","R24-01494","R24-01495","R24-01496","R24-01497","R24-01506","R24-01507","R24-01510","R24-01511","R24-01514","R24-01518","R24-01519","R24-01520","R24-01523","R24-01524","R24-01525","R24-01527","R24-01529","R24-01530","R24-01531","R24-01532","R24-01535","R24-01538","R24-01539","R24-01542","R24-01543","R24-01550","R24-01551","R24-01554","R24-01557","R24-01559","R24-01564","R24-01567","R24-01569","R24-01570","R24-01577","R24-01580","R24-01581","R24-01584","R24-01585","R24-01589","R24-01590","R24-01594","R24-01597","R24-01599","R24-01600","R24-01603","R24-01604","R24-01605","R24-01608","R24-01651","R24-01654","R24-01662","R24-01666","R24-01672","R24-01673","R24-01676","R24-01679","R24-01683","R24-01696","R24-01701","R24-01707","R24-01709","R24-01714","R24-01715","R24-01716","R24-01726","R24-01733","R24-01734","R24-01735","R24-01736","R24-01747","R24-01750","R24-01760","R24-01768","R24-01769","R24-01770","R24-01772","R24-02424","R24-02428","R24-02441","R24-02453","R24-02458","R24-02485","R24-02530","R24-02540","R24-02559","R24-02560","R24-02561","R24-02562","R24-02563","R24-02564","R24-02565","R24-02566","R24-02568","R24-02569","R24-02572","R24-02573","R24-02574","R24-02575","R24-02577","R24-02578","R24-02580","R24-02581","R24-02583","R24-02584","R24-02585","R24-02586","R24-02587","R24-02589","R24-02590","R24-02593","R24-02594","R24-02595","R24-02597","R24-02599","R24-02600","R24-02601","R24-02602","R24-02603","R24-02604","R24-02605","R24-02606","R24-02607","R24-02608","R24-02609","R24-02610","R24-02611","R24-02612","R24-02613","R24-02614","R24-02615","R24-02616","R24-02617","R24-02619","R24-02620","R24-02621","R24-02622","R24-02624","R24-02625","R24-02626","R24-02628","R24-02629","R24-02630","R24-02631","R24-02632","R24-02633","R24-02634","R24-02635","R24-02637","R24-02638","R24-02639","R24-02640","R24-02641","R24-02642","R24-02646","R24-02647","R24-02648","R24-02649","R24-02650","R24-02651","R24-02652","R24-02653","R24-02655","R24-02656","R24-02657","R24-02658","R24-02659","R24-02660","R24-02661","R24-02662","R24-02664","R24-02665","R24-02666","R24-02667","R24-02668","R24-02669","R24-02670","R24-02671","R24-02672","R24-02674","R24-02675","R24-02676","R24-02678","R24-02679","R24-02680","R24-02681","R24-02682","R24-02683","R24-02684","R24-02686","R24-02687","R24-02690","R24-02691","R24-02692","R24-02693","R24-02695","R24-02696","R24-02697","R24-02699","R24-02700","R24-02701","R24-02702","R24-02703","R24-02705","R24-02706","R24-02708","R24-02709","R24-02710","R24-02711","R24-02712","R24-02713","R24-02717","R24-02718","R24-02719","R24-02720","R24-02721","R24-02722","R24-02723","R24-02724","R24-02725","R24-02726","R24-02728","R24-02729","R24-02730","R24-02733","R24-02734","R24-02735","R24-02736","R24-02737","R24-02738","R24-02740","R24-02741","R24-02742","R24-02743","R24-02744","R24-02746","R24-04115","R24-04254","R24-04255","R24-04256","R24-04257","R24-04258","R24-04259","R24-04260","R24-04261","R24-04374","R24-04375","R24-04376","R24-04377","R24-04422","R24-04423","R24-04424","R24-04425","R24-04901","R24-04902","R24-04903","R24-04904","R24-04905","R24-04906","R24-04907","R24-05045","R24-05046","R24-05047","R24-05048","R24-05049","R24-05050","R24-05051","R24-05052","R24-05053","R24-05054","R24-05055","R24-05056","R24-05057","R24-05434","R24-05435","R24-05436","R24-05437","R24-05438","R24-05439","R24-05440","R24-05600","R24-05601","R24-05602","R24-05603","R24-05604","R24-05605","R24-05606","R24-05607","R24-05747","R24-05748","L25-20001-01","L25-20002-01","L25-20001-02","L25-20001-03","L25-20001-04","L25-20001-05","L25-20001-06","L25-20001-07","L25-20002-02","L25-20002-03","L25-20002-04","L25-20002-05","L25-20002-06","M25-16943-01","M25-16943-02","W3-04221","W3-00682","W3-06560","W3-05302","W3-04317","W3-05455","W3-00714","W3-04318","W3-00778","W3-05125","W3-01969","W3-00798","W3-04336","W3-02274","W3-04608","W3-03392","W3-07012","W3-03540","W3-02880","W3-06101","W3-06974","W3-04632","W3-04847","W3-06165","W3-01744","W3-01710","W3-01495","W3-03597","W3-06340","W3-03009","W3-07022","W3-05922","W3-03043","W3-01104","W3-01805","W3-03210","W3-00802","W3-05772","W3-05652","W3-04956","W3-04732","W3-05192","W3-00988","W3-02310","W3-06519","W3-07050","W3-03326","W3-06335","W3-06297","W3-06021","W3-07399","W3-05006","W3-02279","W3-04928","W3-04606","W3-07116","W3-04255","W3-06433","W3-06816","W3-06568","W3-05460","W3-03020","W3-05829","W3-02464","W3-01388","W3-04096","W3-04672","W3-05822","W3-03135","W3-03248","W3-04191","W3-05253","W3-02762","W3-01713","W3-03595","W3-04416","W3-03015","W3-06274","W3-06818","R28-04261"],"NMX":["R24-00148","R24-00149","R24-00150","R24-00151","R24-00152","R24-00153","R24-00154","R24-00155","R24-00156","R24-00157","R24-00158","R24-00159","R24-00160","R24-00161","R24-00162","R24-00163","R24-00166","R24-00171","R24-00177","R24-00460","R24-00461","R24-00462","R24-00463","R24-00464","R24-00465","R24-00466","R24-00467","R24-00469","R24-00471","R24-00472","R24-00473","R24-00474","R24-00475","R24-00476","R24-00477","R24-00478","R24-00479","R24-00480","R24-00481","R24-00482","R24-00483","R24-00484","R24-00485","R24-00486","R24-00487","R24-00488","R24-00489","R24-00490","R24-00491","R24-00492","R24-00493","R24-00494","R24-00495","R24-00496","R24-00497","R24-00498","R24-00499","R24-00500","R24-00501","R24-00502","R24-00503","R24-00504","R24-00505","R24-00506","R24-00507","R24-00508","R24-00509","R24-00510","R24-00511","R24-00512","R24-00513","R24-00514","R24-00515","R24-00517","R24-00518","R24-00520","R24-00521","R24-00522","R24-00523","R24-00525","R24-00526","R24-00530","R24-00531","R24-00532","R24-00534","R24-00536","R24-00537","R24-00538","R24-00539","R24-00540","R24-00541","R24-00543","R24-00544","R24-00546","R24-00547","R24-00548","R24-00550","R24-00551","R24-00553","R24-00554","R24-00558","R24-00559","R24-00565","R24-00566","R24-00567","R24-00569","R24-00570","R24-00571","R24-00572","R24-00573","R24-00574","R24-00576","R24-00577","R24-00578","R24-00579","R24-00580","R24-00582","R24-00583","R24-00584","R24-00586","R24-00587","R24-00589","R24-00590","R24-00592","R24-00593","R24-00595","R24-00596","R24-00597","R24-00598","R24-00599","R24-00600","R24-00603","R24-00604","R24-00606","R24-00607","R24-00608","R24-00609","R24-00611","R24-00613","R24-00615","R24-00616","R24-00618","R24-00619","R24-00620","R24-00621","R24-00623","R24-00624","R24-00625","R24-00626","R24-00627","R24-00628","R24-00630","R24-00631","R24-00632","R24-00633","R24-00635","R24-00636","R24-00637","R24-00640","R24-00645","R24-00648","R24-00651","R24-00652","R24-00654","R24-00655","R24-00662","R24-00664","R24-00671","R24-00675","R24-00676","R24-00677","R24-00678","R24-00679","R24-00683","R24-00686","R24-00691","R24-00693","R24-00695","R24-00700","R24-00702","R24-00706","R24-00711","R24-00712","R24-00714","R24-00720","R24-00723","R24-00729","R24-00730","R24-00733","R24-00736","R24-00737","R24-00738","R24-00739","R24-00747","R24-00751","R24-00760","R24-00761","R24-00763","R24-00764","R24-00772","R24-00776","R24-00783","R24-01205","R24-01211","R24-01212","R24-01213","R24-01222","R24-01223","R24-01224","R24-01238","R24-01249","R24-01259","R24-01278","R24-01279","R24-01281","R24-01282","R24-01284","R24-01285","R24-01286","R24-01287","R24-01288","R24-01290","R24-01291","R24-01292","R24-01293","R24-01294","R24-01296","R24-01298","R24-01300","R24-01301","R24-01304","R24-01305","R24-01306","R24-01307","R24-01310","R24-01313","R24-01314","R24-01315","R24-01317","R24-01318","R24-01320","R24-01321","R24-01322","R24-01323","R24-01325","R24-01326","R24-01333","R24-01334","R24-01335","R24-01337","R24-01340","R24-01343","R24-01344","R24-01350","R24-01351","R24-01352","R24-01353","R24-01354","R24-01355","R24-01356","R24-01357","R24-01358","R24-01359","R24-01363","R24-01366","R24-01367","R24-01369","R24-01370","R24-01372","R24-01373","R24-01374","R24-01375","R24-01376","R24-01377","R24-01378","R24-01380","R24-01381","R24-01382","R24-01385","R24-01386","R24-01387","R24-01389","R24-01390","R24-01391","R24-01396","R24-01397","R24-01400","R24-01402","R24-01404","R24-01405","R24-01406","R24-02426","R24-02431","R24-02435","R24-02440","R24-02444","R24-02462","R24-02467","R24-02473","R24-02474","R24-02476","R24-02479","R24-02480","R24-02486","R24-02487","R24-02489","R24-02501","R24-02507","R24-02508","R24-02509","R24-02523","R24-02524","R24-02542","R24-02553","R24-02554","R24-02556","R24-04112","R24-04113","R24-04114","R24-04179","R24-04180","R24-04181","R24-04182","R24-04183","R24-04184","R24-04194","R24-04195","R24-04196","R24-04197","R24-04198","R24-04216","R24-04217","R24-04218","R24-04219","R24-04220","R24-04221","R24-04222","R24-04223","R24-04288","R24-04289","R24-04408","R24-04409","R24-04410","R24-04411","R24-04564","R24-04565","R24-04566","R24-04570","R24-04571","R24-04572","R24-04644","R24-04645","R24-04646","R24-04647","R24-04648","R24-04649","R24-04650","R24-04651","R24-04882","R24-04883","R24-04884","R24-04885","R24-04886","R24-04887","R24-04888","R24-04889","R24-04890","R24-04891","R24-04892","R24-04893","R24-04894","R24-05042","R24-05043","R24-05044","R24-05066","R24-05067","R24-05068","R24-05069","R24-05070","R24-05071","R24-05072","R24-05073","R24-05074","R24-05075","R24-05076","R24-05077","R24-05078","R24-05079","R24-05080","R24-05081","R24-05142","R24-05143","R24-05144","R24-05145","R24-05146","R24-05148","R24-05149","R24-05150","R24-05151","R24-05152","R24-05153","R24-05154","R24-05155","R24-05156","R24-05182","R24-05183","R24-05184","R24-05185","R24-05186","R24-05452","R24-05453","R24-05456","R24-05457","R24-05458","R24-05459","R24-05460","R24-05461","R24-05462","R24-05463","R24-05464","R24-05465","R24-05466","R24-05523","R24-05524","R24-05525","R24-05526","R24-05527","R24-05528","R24-05529","R24-05571","R24-05572","R24-05573","R24-05574","R24-05575","R24-05576","R24-05647","R24-05648","R24-05649","R24-05650","R24-05704","R24-05705","R24-05706","R24-05707","R24-05708","R24-05709","R24-05742","W3-00772","W3-00662","W3-00757","W3-02547","W3-00720","W3-02809","W3-00695","W3-00767","W3-03418","W3-02521","W3-03568","W3-01603","W3-02511","W3-01661","W3-02553","W3-03650","W3-03195","W3-02628","W3-01507","W3-03405","W3-05714","W3-02170","W3-01647","W3-26565","W3-00681","W3-26725","W3-02084","W3-03237","W3-02087","W3-00268","W3-02807","W3-00765","W3-03427","W3-02098","W3-02446","W3-01118","W3-01252","W3-00826","W3-02384","W3-02130","W3-00549","W3-01998","W3-00936","W3-00873","W3-02823","W3-03726","W3-02808","W3-01190","W3-26424","W3-02523","W3-02045","W3-01121","W3-02086","W3-03801","W3-01108","W3-03859","W3-00571","W3-02831","W3-04850","W3-03061","W3-02388","W3-01331","W3-03419","W3-01196","W3-02629","W3-00531","W3-00548","W3-03694","W3-00561","W3-02174","W3-00932","W3-02475","R28-00672","R28-01122","R28-02459","R28-00654","R28-01931","R28-00736","R28-00813","R28-00651","R28-03387","R28-04276"]}},"Marenia":{"en":"RR Bus Marenia","fr":"RR Bus Marénie","stops":{"BYR":["R24-01640","R24-01642","R24-01645","R24-01647","R24-01648","R24-01649","R24-01658","R24-01659","R24-01663","R24-01675","R24-01677","R24-01684","R24-01688","R24-01693","R24-01700","R24-01703","R24-01706","R24-01711","R24-01712","R24-01713","R24-01725","R24-01729","R24-01730","R24-01731","R24-01738","R24-01745","R24-01748","R24-01752","R24-01756","R24-01757","R24-01765","R24-01767","R24-01781","R24-01782","R24-01784","R24-01787","R24-02688","R24-02694","R24-02716","R24-02727","R24-02731","R24-02732","R24-02745","R24-02764","R24-02765","R24-02767","R24-02768","R24-02769","R24-02770","R24-02771","R24-02774","R24-02776","R24-02779","R24-02781","R24-02783","R24-02785","R24-02786","R24-02787","R24-02791","R24-02795","R24-02796","R24-02797","R24-02799","R24-02802","R24-02803","R24-02804","R24-02805","R24-02806","R24-02807","R24-02808","R24-02809","R24-02811","R24-02812","R24-02813","R24-02814","R24-02815","R24-02817","R24-02821","R24-02822","R24-02823","R24-02826","R24-02829","R24-02831","R24-02832","R24-02833","R24-02834","R24-02836","R24-02837","R24-02838","R24-02839","R24-02840","R24-02841","R24-02846","R24-02847","R24-02849","R24-02850","R24-02852","R24-02856","R24-02857","R24-02858","R24-02859","R24-02860","R24-02863","R24-02864","R24-02867","R24-02868","R24-02870","R24-02871","R24-02877","R24-02878","R24-02880","R24-02881","R24-02882","R24-02883","R24-02884","R24-02886","R24-03385","R24-03397","R24-03422","R24-03423","R24-03438","R24-03440","R24-03445","R24-03455","R24-03456","R24-03458","R24-03459","R24-03460","R24-03463","R24-03464","R24-03466","R24-03467","R24-03468","R24-03471","R24-03474","R24-03475","R24-03477","R24-03478","R24-03479","R24-03481","R24-03482","R24-03484","R24-03485","R24-03487","R24-03488","R24-03489","R24-03490","R24-03492","R24-03493","R24-03494","R24-03496","R24-03497","R24-03499","R24-03500","R24-03501","R24-03502","R24-03504","R24-03505","R24-03507","R24-03508","R24-03511","R24-03512","R24-03513","R24-03515","R24-03517","R24-03518","R24-03519","R24-03520","R24-03522","R24-03524","R24-03526","R24-03529","R24-03531","R24-03532","R24-03534","R24-03535","R24-03536","R24-03537","R24-03539","R24-03541","R24-04305","R24-04306","R24-04307","R24-04308","R24-04309","R24-04310","R24-04311","R24-04312","R24-04440","R24-04441","R24-04442","R24-04443","R24-04444","R24-04954","R24-04955","R24-04956","R24-04957","R24-04958","R24-04959","R24-04960","R24-04961","R24-04962","R24-05651","R24-05652","R24-05723","R24-05724","R24-05725","R24-05726","R24-05727","R24-05760","L25-31800-01","L25-31801-01","L25-31802-01","L25-31803-01","L25-31804-01","L25-31805-01","L25-31806-01","L25-31807-01","L25-31808-01","L25-31809-01","L25-31800-02","L25-31800-03","L25-31800-04","L25-31800-05","L25-31801-02","L25-31801-03","L25-31801-04","L25-31802-02","L25-31802-03","L25-31802-04","L25-31803-02","L25-31803-03","L25-31803-04","L25-31804-02","L25-31804-03","L25-31805-02","L25-31805-03","L25-31806-02","L25-31806-03","L25-31806-04","L25-31806-05","L25-31807-02","L25-31807-03","L25-31808-02","L25-31808-03","L25-31809-02","L25-31809-03","L25-31809-04","M25-17186-01","M25-17186-02","M25-17184-01","M25-17182-01","M25-17178-01","M25-17178-02","M25-17178-03","M25-17178-04","M25-17178-05","M25-17178-06","M25-17190-01","M25-17190-02","M25-17190-03","M25-17190-04","M25-17190-05","L25-31807-04","M25-17194-01","M25-17194-02","M25-17194-03","M25-17194-04","M25-17195-01","M25-17186-03","M25-17186-04","M25-17186-05","M25-17187-01","M25-17190-06","M25-17194-05","W3-04252","W3-04445","W3-07550","W3-11045","W3-07618","W3-04256","W3-04285","W3-09378","W3-07882","W3-08912","W3-04356","W3-10789","W3-04313","W3-04639","W3-04503","W3-04891","W3-06991","W3-04960","W3-06167","W3-04605","W3-09379","W3-08993","W3-08071","W3-04793","W3-04958","W3-05159","W3-10521","W3-10295","W3-08337","W3-11016","W3-10637","W3-10860","W3-08971","W3-05161","R28-04530","R28-04229","R28-05173","R28-04239","R28-04899"],"LWL":["R24-02772","R24-02773","R24-02775","R24-02777","R24-02782","R24-02784","R24-02788","R24-02790","R24-02792","R24-02793","R24-02794","R24-02798","R24-02800","R24-02801","R24-02810","R24-02816","R24-02818","R24-02820","R24-02824","R24-02827","R24-02830","R24-02835","R24-02842","R24-02843","R24-02845","R24-02854","R24-02855","R24-02861","R24-02865","R24-02872","R24-02875","R24-02876","R24-02885","R24-02889","R24-02891","R24-02893","R24-02904","R24-02906","R24-02919","R24-02936","R24-02942","R24-02945","R24-02950","R24-02952","R24-02953","R24-02955","R24-02975","R24-02976","R24-03000","R24-03010","R24-03013","R24-03024","R24-03026","R24-03461","R24-03465","R24-03469","R24-03470","R24-03472","R24-03480","R24-03495","R24-03503","R24-03514","R24-03516","R24-03528","R24-03538","R24-03542","R24-03543","R24-03544","R24-03545","R24-03546","R24-03547","R24-03548","R24-03549","R24-03550","R24-03551","R24-03552","R24-03553","R24-03554","R24-03555","R24-03556","R24-03557","R24-03559","R24-03560","R24-03562","R24-03563","R24-03564","R24-03565","R24-03566","R24-03567","R24-03568","R24-03569","R24-03570","R24-03571","R24-03572","R24-03573","R24-03574","R24-03575","R24-03576","R24-03577","R24-03578","R24-03579","R24-03580","R24-03581","R24-03582","R24-03583","R24-03586","R24-03590","R24-03591","R24-03592","R24-03593","R24-03595","R24-03913","R24-03914","R24-03915","R24-03916","R24-03918","R24-03920","R24-03921","R24-03923","R24-03925","R24-03926","R24-03927","R24-03929","R24-03930","R24-03932","R24-03934","R24-03935","R24-03936","R24-03937","R24-03939","R24-03941","R24-03943","R24-03944","R24-03946","R24-03947","R24-03949","R24-03951","R24-03953","R24-03955","R24-03957","R24-03959","R24-03960","R24-03962","R24-03967","R24-03968","R24-03970","R24-03971","R24-03972","R24-03973","R24-03979","R24-03981","R24-03982","R24-03983","R24-03984","R24-03987","R24-03988","R24-03989","R24-03991","R24-03995","R24-03997","R24-04107","R24-04108","R24-04109","R24-04110","R24-04111","R24-04145","R24-04146","R24-04147","R24-04148","R24-04149","R24-04150","R24-04224","R24-04225","R24-04226","R24-04227","R24-04228","R24-04231","R24-04232","R24-04233","R24-04234","R24-04235","R24-04290","R24-04291","R24-04292","R24-04293","R24-04294","R24-04368","R24-04369","R24-04370","R24-04371","R24-04372","R24-04373","R24-04539","R24-04540","R24-04541","R24-04668","R24-04669","R24-04670","R24-04671","R24-04672","R24-04673","R24-04674","R24-04675","R24-04676","R24-04688","R24-04689","R24-04690","R24-04691","R24-04761","R24-04873","R24-04874","R24-04875","R24-04876","R24-04877","R24-04878","R24-04879","R24-04880","R24-04881","R24-04945","R24-04946","R24-04947","R24-04948","R24-04949","R24-04950","R24-04951","R24-04952","R24-04953","R24-05093","R24-05094","R24-05095","R24-05096","R24-05097","R24-05163","R24-05164","R24-05165","R24-05166","R24-05167","R24-05278","R24-05348","R24-05349","R24-05350","R24-05351","R24-05352","R24-05353","R24-05354","R24-05586","R24-05587","R24-05588","R24-05589","R24-05654","R24-05655","R24-05656","R24-05657","R24-05684","R24-05685","R24-05686","R24-05687","R24-05688","R24-05702","R24-05703","R24-05714","R24-05715","R24-05716","R24-05717","R24-05743","R24-05762","R24-05763","L25-30300-01","L25-20007-01","L25-20008-01","L25-20009-01","L25-20010-01","L25-20011-01","L25-20012-01","L25-20013-01","L25-32100-01","L25-32101-01","L25-20007-02","L25-20007-03","L25-20007-04","L25-20007-05","L25-20008-02","L25-20008-03","L25-20008-04","L25-20008-05","L25-20008-06","L25-20008-07","L25-20008-08","L25-20009-02","L25-20009-03","L25-20009-04","L25-20009-05","L25-20009-06","L25-20009-07","L25-20009-08","L25-20009-09","L25-20009-10","L25-20010-02","L25-20010-03","L25-20010-04","L25-20010-05","L25-20010-06","L25-20010-07","L25-20010-08","L25-20010-09","L25-20010-10","L25-20011-02","L25-20011-03","L25-20011-04","L25-20011-05","L25-20011-06","L25-20012-02","L25-20012-03","L25-20012-04","L25-20012-05","L25-20012-06","L25-20012-07","L25-20012-08","L25-20013-02","L25-20013-03","L25-20013-04","L25-20013-05","L25-20013-06","L25-20013-07","L25-30300-02","L25-30300-03","L25-30300-04","L25-32100-02","L25-32100-03","L25-32101-02","L25-32101-03","L25-32101-04","M25-18002-01","M25-18002-02","M25-18003-01","M25-17252-01","M25-17250-01","M25-17250-02","M25-17249-01","M25-17249-02","M25-56-01","M25-56-02","M25-56-03","L25-20009-11","M25-18002-03","M25-18002-04","M25-18002-05","M25-18002-06","M25-18002-07","M25-18002-08","M25-18002-09","M25-17248-01","M25-17246-01","M25-17246-02","M25-40005-01","M25-40005-02","M25-40005-03","M25-40005-04","M25-514-01","M25-514-02","M25-18003-02","L25-32101-05","W3-07536","W3-07553","W3-07542","W3-07911","W3-07529","W3-07679","W3-08977","W3-07543","W3-07527","W3-08419","W3-08476","W3-08488","W3-10444","W3-08112","W3-07864","W3-09847","W3-07628","W3-08087","W3-07655","W3-08613","W3-10157","W3-07697","W3-08179","W3-08836","W3-09865","W3-09663","W3-09866","W3-10731","W3-08252","W3-08862","W3-09669","W3-09733","W3-09950","W3-08510","W3-09758","W3-08989","W3-15351","W3-09673","W3-07827","W3-08436","W3-15320","W3-08240","W3-09045","W3-08203","W3-08721","W3-08838","W3-10735","W3-08199","W3-09135","W3-10845","W3-23381","W3-18669","W3-08077","W3-10364","W3-11106","W3-07909","W3-09751","W3-08675","W3-07743","W3-08457","W3-08020","W3-09241","W3-10736","W3-09405","W3-07994","W3-08788","W3-08720","W3-07654","W3-10877","W3-11028","W3-11029","W3-15324","W3-08513","W3-08373","W3-08423","R28-07559","R28-07581"],"CRF":["R24-03247","R24-03265","R24-03285","R24-03302","R24-03312","R24-03340","R24-03381","R24-03382","R24-03383","R24-03386","R24-03387","R24-03389","R24-03391","R24-03392","R24-03394","R24-03396","R24-03398","R24-03399","R24-03400","R24-03401","R24-03403","R24-03405","R24-03406","R24-03407","R24-03408","R24-03409","R24-03410","R24-03411","R24-03412","R24-03413","R24-03415","R24-03416","R24-03418","R24-03419","R24-03420","R24-03421","R24-03424","R24-03425","R24-03426","R24-03427","R24-03428","R24-03430","R24-03432","R24-03433","R24-03434","R24-03435","R24-03436","R24-03437","R24-03439","R24-03442","R24-03443","R24-03444","R24-03446","R24-03447","R24-03448","R24-03449","R24-03450","R24-03451","R24-03452","R24-03454","R24-03457","R24-03462","R24-03473","R24-03506","R24-03509","R24-03521","R24-03523","R24-03525","R24-03527","R24-03533","R24-03540","R24-03893","R24-03899","R24-03904","R24-03906","R24-03907","R24-03908","R24-03909","R24-03911","R24-03912","R24-03917","R24-03919","R24-03922","R24-03924","R24-03928","R24-03933","R24-03938","R24-03940","R24-03942","R24-03945","R24-03948","R24-03950","R24-03952","R24-03956","R24-03958","R24-03961","R24-03963","R24-03964","R24-03969","R24-03974","R24-03976","R24-03977","R24-03978","R24-03980","R24-03985","R24-03986","R24-03990","R24-03992","R24-03993","R24-03994","R24-03996","R24-04130","R24-04131","R24-04132","R24-04133","R24-04134","R24-04135","R24-04514","R24-04515","R24-04516","R24-04517","R24-04611","R24-04612","R24-04613","R24-04614","R24-04615","R24-04616","R24-04617","R24-04618","R24-04652","R24-04653","R24-04654","R24-04655","R24-04656","R24-04657","R24-04658","R24-04659","R24-04660","R24-04661","R24-04662","R24-04663","R24-04664","R24-04665","R24-04666","R24-04667","R24-04677","R24-04678","R24-04679","R24-04680","R24-04681","R24-04682","R24-04683","R24-04684","R24-04685","R24-04686","R24-04687","R24-04762","R24-04763","R24-04764","R24-04765","R24-04766","R24-04767","R24-04768","R24-04769","R24-04770","R24-04771","R24-04772","R24-04823","R24-04824","R24-04825","R24-04826","R24-04827","R24-04828","R24-04829","R24-04830","R24-04831","R24-04832","R24-04861","R24-04862","R24-04863","R24-04864","R24-04865","R24-04866","R24-04867","R24-04868","R24-05178","R24-05179","R24-05180","R24-05181","R24-05187","R24-05188","R24-05189","R24-05190","R24-05264","R24-05265","R24-05266","R24-05267","R24-05268","R24-05269","R24-05279","R24-05280","R24-05281","R24-05282","R24-05326","R24-05327","R24-05328","R24-05329","R24-05330","R24-05653","R24-05689","R24-05690","R24-05699","R24-05700","R24-05701","R24-05736","R24-05737","R24-05738","R24-05739","R24-05746","L25-30600-01","L25-30601-01","L25-30600-02","L25-30600-03","L25-30600-04","L25-30600-05","L25-30600-06","L25-30600-07","L25-30600-08","L25-30601-02","L25-30601-03","L25-30601-04","L25-30600-09","L25-30601-05","W3-09381","W3-09084","W3-07870","W3-08596","W3-07540","W3-08397","W3-09125","W3-10925","W3-10113","W3-07547","W3-08491","W3-07757","W3-07786","W3-09863","W3-08816","W3-07970","W3-08597","W3-08483","W3-08936","W3-09744","W3-08161","W3-07658","W3-07661","W3-09158","W3-08947","W3-09770","W3-09383","W3-08869","W3-09804","W3-09411","W3-09769","W3-08817","W3-09887","W3-09276","W3-08943","W3-08100","W3-08093","W3-08848","W3-10167","W3-09223","W3-10092","W3-07788","W3-09363","W3-09412","W3-10136","W3-09458","W3-09226","W3-09219","W3-07962","W3-09177","W3-10177","W3-07876","W3-07913","W3-09426","W3-08281","W3-10111","W3-08041","W3-07791","W3-10926","W3-08870","W3-08584","W3-08897","W3-09559","R28-08939","R28-07566","R28-07705","R28-07688","ACCESS-9659","ACCESS-7676"]}},"Sylvania":{"en":"RR Bus Sylvania","fr":"RR Bus Sylvanie","stops":{"DFL":["R24-01210","R24-01244","R24-01261","R24-01264","R24-01276","R24-01302","R24-01328","R24-01364","R24-01365","R24-02292","R24-02294","R24-02296","R24-02297","R24-02299","R24-02300","R24-02301","R24-02304","R24-02310","R24-02311","R24-02312","R24-02315","R24-02316","R24-02320","R24-02321","R24-02322","R24-02323","R24-02324","R24-02325","R24-02326","R24-02327","R24-02331","R24-02332","R24-02336","R24-02339","R24-02345","R24-02346","R24-02349","R24-02351","R24-02352","R24-02353","R24-02355","R24-02356","R24-02357","R24-02358","R24-02362","R24-02366","R24-02367","R24-02369","R24-02372","R24-02373","R24-02377","R24-02378","R24-02386","R24-02387","R24-02388","R24-02389","R24-02391","R24-02395","R24-02396","R24-02403","R24-02407","R24-02408","R24-02412","R24-02415","R24-02416","R24-02417","R24-02419","R24-02420","R24-02421","R24-02422","R24-02425","R24-02427","R24-02429","R24-02430","R24-02432","R24-02433","R24-02434","R24-02436","R24-02437","R24-02439","R24-02442","R24-02443","R24-02445","R24-02447","R24-02448","R24-02449","R24-02451","R24-02452","R24-02454","R24-02455","R24-02456","R24-02457","R24-02460","R24-02461","R24-02463","R24-02464","R24-02465","R24-02466","R24-02468","R24-02469","R24-02471","R24-02472","R24-02475","R24-02477","R24-02478","R24-02481","R24-02482","R24-02483","R24-02484","R24-02488","R24-02490","R24-02491","R24-02492","R24-02493","R24-02495","R24-02496","R24-02497","R24-02498","R24-02499","R24-02503","R24-02504","R24-02505","R24-02506","R24-02510","R24-02511","R24-02512","R24-02513","R24-02514","R24-02515","R24-02517","R24-02518","R24-02519","R24-02520","R24-02521","R24-02522","R24-02526","R24-02527","R24-02529","R24-02531","R24-02532","R24-02533","R24-02534","R24-02535","R24-02536","R24-02537","R24-02538","R24-02539","R24-02541","R24-02543","R24-02544","R24-02545","R24-02546","R24-02548","R24-02549","R24-02550","R24-02551","R24-02552","R24-02555","R24-02557","R24-02558","R24-02567","R24-02570","R24-02571","R24-02579","R24-02582","R24-02588","R24-02592","R24-02596","R24-02598","R24-02618","R24-02623","R24-02627","R24-02636","R24-02643","R24-02644","R24-02645","R24-02654","R24-02663","R24-02673","R24-02677","R24-03193","R24-03195","R24-03196","R24-03197","R24-03198","R24-03199","R24-03200","R24-03202","R24-03204","R24-03205","R24-03209","R24-03212","R24-03213","R24-03214","R24-03215","R24-03217","R24-03219","R24-03220","R24-03221","R24-03222","R24-03226","R24-03227","R24-03230","R24-03234","R24-03236","R24-03237","R24-03238","R24-03239","R24-03240","R24-03241","R24-03243","R24-03244","R24-03245","R24-03248","R24-03249","R24-03250","R24-03251","R24-03252","R24-03253","R24-03254","R24-03255","R24-03256","R24-03257","R24-03258","R24-03259","R24-03260","R24-03261","R24-03262","R24-03263","R24-03264","R24-03266","R24-03267","R24-03268","R24-03269","R24-03270","R24-03271","R24-03272","R24-03273","R24-03274","R24-03275","R24-03276","R24-03277","R24-03279","R24-03280","R24-03281","R24-03284","R24-03287","R24-03288","R24-03290","R24-03291","R24-03292","R24-03293","R24-03294","R24-03295","R24-03296","R24-03297","R24-03298","R24-03299","R24-03300","R24-03301","R24-03303","R24-03305","R24-03306","R24-03307","R24-03309","R24-03310","R24-03311","R24-03313","R24-03314","R24-03315","R24-03316","R24-03317","R24-03318","R24-03319","R24-03320","R24-03321","R24-03322","R24-03324","R24-03325","R24-03326","R24-03327","R24-03328","R24-03329","R24-03330","R24-03331","R24-03332","R24-03334","R24-03335","R24-03336","R24-03337","R24-03338","R24-03339","R24-03341","R24-03342","R24-03343","R24-03344","R24-03345","R24-03347","R24-03348","R24-03349","R24-03350","R24-03351","R24-03352","R24-03353","R24-03354","R24-03355","R24-03356","R24-03357","R24-03358","R24-03359","R24-03360","R24-03361","R24-03363","R24-03364","R24-03365","R24-03366","R24-03367","R24-03368","R24-03369","R24-03370","R24-03371","R24-03372","R24-03373","R24-03374","R24-03375","R24-03376","R24-03378","R24-03379","R24-03380","R24-03388","R24-03393","R24-03395","R24-03417","R24-04168","R24-04169","R24-04170","R24-04171","R24-04172","R24-04236","R24-04237","R24-04238","R24-04239","R24-04240","R24-04241","R24-04242","R24-04243","R24-04244","R24-04273","R24-04274","R24-04275","R24-04276","R24-04277","R24-04278","R24-04279","R24-04280","R24-04281","R24-04282","R24-04283","R24-04284","R24-04285","R24-04286","R24-04287","R24-04328","R24-04329","R24-04330","R24-04331","R24-04917","R24-04918","R24-04919","R24-04980","R24-05023","R24-05024","R24-05025","R24-05257","R24-05258","R24-05259","R24-05260","R24-05261","R24-05262","R24-05263","R24-05308","R24-05309","R24-05310","R24-05311","R24-05312","R24-05313","R24-05314","R24-05315","R24-05316","R24-05317","R24-05318","R24-05319","R24-05320","R24-05362","R24-05363","R24-05364","R24-05365","R24-05366","R24-05536","R24-05537","R24-05538","R24-05539","R24-05540","R24-05548","R24-05549","R24-05550","R24-05551","R24-05552","R24-05553","R24-05554","R24-05627","R24-05628","R24-05629","R24-05630","R24-05631","R24-05632","R24-05633","R24-05634","R24-05635","R24-05636","R24-05637","R24-05638","R24-05639","R24-05640","R24-05641","R24-05642","R24-05643","R24-05644","R24-05645","R24-05646","R24-05741","W3-04225","W3-05695","W3-04564","W3-04227","W3-05624","W3-04264","W3-05079","W3-07216","W3-04301","W3-06721","W3-04263","W3-04349","W3-09150","W3-05326","W3-05520","W3-04809","W3-07030","W3-05034","W3-07211","W3-05229","W3-06929","W3-04964","W3-05940","W3-05698","W3-04699","W3-07379","W3-04755","W3-04687","W3-04310","W3-09244","W3-06121","W3-10911","W3-06602","W3-05388","W3-07299","W3-04559","W3-10724","W3-04566","W3-10909","W3-07020","W3-05980","W3-10258","W3-06886","R28-04681","R28-05701","R28-04351"],"VND":["R24-01218","R24-02178","R24-02181","R24-02213","R24-02227","R24-02236","R24-02249","R24-02252","R24-02293","R24-02295","R24-02298","R24-02302","R24-02303","R24-02305","R24-02306","R24-02307","R24-02308","R24-02309","R24-02313","R24-02314","R24-02317","R24-02318","R24-02319","R24-02328","R24-02329","R24-02330","R24-02333","R24-02334","R24-02337","R24-02338","R24-02340","R24-02341","R24-02342","R24-02343","R24-02344","R24-02348","R24-02350","R24-02354","R24-02359","R24-02360","R24-02361","R24-02363","R24-02364","R24-02365","R24-02368","R24-02370","R24-02371","R24-02374","R24-02375","R24-02376","R24-02380","R24-02382","R24-02383","R24-02384","R24-02385","R24-02390","R24-02392","R24-02393","R24-02394","R24-02397","R24-02398","R24-02399","R24-02400","R24-02401","R24-02402","R24-02404","R24-02405","R24-02406","R24-02411","R24-02413","R24-02414","R24-02418","R24-02423","R24-03194","R24-03201","R24-03203","R24-03206","R24-03210","R24-03211","R24-03216","R24-03218","R24-03223","R24-03224","R24-03225","R24-03228","R24-03229","R24-03231","R24-03235","R24-03242","R24-03246","R24-03757","R24-03762","R24-03774","R24-03780","R24-03786","R24-03827","R24-03832","R24-04166","R24-04167","R24-04295","R24-04296","R24-04297","R24-04298","R24-04299","R24-04300","R24-04301","R24-04302","R24-04303","R24-04304","R24-04326","R24-04327","R24-04908","R24-04909","R24-04910","R24-04911","R24-04912","R24-04913","R24-04914","R24-04915","R24-04916","R24-04920","R24-04921","R24-04922","R24-04923","R24-04924","R24-04925","R24-04963","R24-04964","R24-04965","R24-04966","R24-04967","R24-04968","R24-05021","R24-05022","R24-05355","R24-05356","R24-05427","R24-05428","R24-05516","R24-05517","R24-05518","R24-05519","R24-05520","R24-05659","R24-05660","R24-05661","R24-05662","R24-05663","R24-05770","L25-20014-01","L25-20003-01","L25-20005-01","L25-20006-01","L25-19011-01","L25-19012-01","L25-19013-01","L25-19014-01","L25-20004-01","L25-20004-02","L25-19011-02","L25-19011-03","L25-19011-04","L25-19011-05","L25-19011-06","L25-19011-07","L25-19011-08","L25-19011-09","L25-19012-02","L25-19012-03","L25-19012-04","L25-19012-05","L25-19012-06","L25-19012-07","L25-19012-08","L25-19013-02","L25-19013-03","L25-19013-04","L25-19013-05","L25-19014-02","L25-19014-03","L25-19014-04","L25-19014-05","L25-19014-06","L25-20003-02","L25-20003-03","L25-20003-04","L25-20003-05","L25-20004-03","L25-20004-04","L25-20004-05","L25-20004-06","L25-20004-07","L25-20004-08","L25-20004-09","L25-20005-02","L25-20005-03","L25-20005-04","L25-20005-05","L25-20006-02","L25-20006-03","L25-20006-04","L25-20006-05","L25-20014-04","L25-20014-05","L25-20014-06","M25-17434-01","M25-17432-01","M25-17430-01","M25-17430-02","M25-17430-03","M25-17420-02","M25-17420-03","L25-19014-07","M25-17421-01","M25-17421-02","M25-17421-03","M25-17423-01","M25-17423-02","M25-17443-01","M25-17443-02","M25-17440-01","M25-17438-01","M25-17438-02","M25-17437-01","M25-957-01","M25-957-02","M25-583-01","M25-17421-04","L25-19012-09","W3-04228","W3-04250","W3-04308","W3-05882","W3-04299","W3-06971","W3-05845","W3-05733","W3-04549","W3-05594","W3-05021","W3-06094","W3-04487","W3-06170","W3-04320","W3-05116","W3-04377","W3-04623","W3-04491","W3-05809","W3-06375","W3-04426","W3-04268","W3-05212","W3-05467","W3-05808","W3-05932","W3-07518","W3-04717","W3-06460","W3-05953","W3-04492","W3-05677","W3-05343","W3-06095","W3-04548","W3-05928","W3-05590","W3-05244","W3-06884","W3-05053","W3-04333","W3-07290","W3-09080","W3-04878","W3-05734","W3-05730","W3-06709","W3-06378","R28-04282","R28-04293","R28-05337","ACCESS-5101"],"ACD":["R24-03278","R24-03283","R24-03286","R24-03308","R24-03323","R24-03346","R24-03362","R24-03377","R24-03711","R24-03714","R24-03716","R24-03717","R24-03718","R24-03719","R24-03720","R24-03721","R24-03722","R24-03723","R24-03724","R24-03725","R24-03726","R24-03727","R24-03728","R24-03729","R24-03730","R24-03731","R24-03732","R24-03733","R24-03734","R24-03735","R24-03736","R24-03737","R24-03738","R24-03739","R24-03740","R24-03741","R24-03742","R24-03743","R24-03744","R24-03746","R24-03748","R24-03749","R24-03750","R24-03751","R24-03753","R24-03754","R24-03755","R24-03756","R24-03758","R24-03759","R24-03760","R24-03761","R24-03763","R24-03764","R24-03765","R24-03766","R24-03767","R24-03768","R24-03769","R24-03770","R24-03771","R24-03772","R24-03773","R24-03775","R24-03776","R24-03777","R24-03778","R24-03779","R24-03781","R24-03782","R24-03783","R24-03784","R24-03785","R24-03787","R24-03788","R24-03789","R24-03790","R24-03791","R24-03792","R24-03793","R24-03794","R24-03795","R24-03796","R24-03797","R24-03798","R24-03799","R24-03800","R24-03802","R24-03803","R24-03804","R24-03805","R24-03806","R24-03807","R24-03808","R24-03809","R24-03810","R24-03811","R24-03812","R24-03813","R24-03816","R24-03817","R24-03818","R24-03819","R24-03820","R24-03821","R24-03822","R24-03823","R24-03824","R24-03825","R24-03826","R24-03828","R24-03830","R24-03831","R24-03833","R24-03834","R24-03837","R24-03838","R24-03840","R24-03841","R24-03842","R24-03844","R24-03845","R24-03846","R24-03848","R24-03849","R24-03850","R24-03851","R24-03852","R24-03853","R24-03854","R24-03855","R24-03856","R24-03857","R24-03859","R24-03860","R24-03861","R24-03862","R24-03864","R24-03866","R24-03867","R24-03869","R24-03870","R24-03871","R24-03872","R24-03873","R24-03874","R24-03875","R24-03876","R24-03877","R24-03878","R24-03879","R24-03881","R24-03882","R24-03883","R24-03884","R24-03885","R24-03886","R24-03888","R24-03889","R24-03890","R24-03891","R24-03892","R24-03894","R24-03895","R24-03896","R24-03897","R24-03898","R24-03900","R24-03901","R24-03902","R24-03998","R24-03999","R24-04000","R24-04001","R24-04003","R24-04004","R24-04005","R24-04058","R24-04059","R24-04060","R24-04061","R24-04062","R24-04268","R24-04269","R24-04270","R24-04271","R24-04272","R24-04546","R24-04547","R24-04548","R24-04549","R24-04550","R24-04555","R24-04556","R24-04895","R24-04896","R24-04897","R24-04898","R24-04899","R24-04900","R24-04969","R24-04970","R24-04971","R24-04972","R24-04973","R24-04974","R24-04975","R24-04976","R24-04977","R24-04978","R24-04979","R24-05219","R24-05220","R24-05221","R24-05222","R24-05223","R24-05224","R24-05225","R24-05332","R24-05333","R24-05334","R24-05335","R24-05336","R24-05337","R24-05338","R24-05408","R24-05409","R24-05410","R24-05411","R24-05412","R24-05413","R24-05441","R24-05442","R24-05443","R24-05444","R24-05445","R24-05446","R24-05447","R24-05448","R24-05449","R24-05450","R24-05451","R24-05761","R24-05767","L25-31900-01","L25-32500-01","L25-31900-02","L25-31900-03","L25-32500-02","L25-32500-03","L25-32500-04","L25-32500-05","L25-31900-04","W3-07636","W3-07532","W3-07567","W3-07646","W3-07551","W3-08358","W3-08384","W3-08129","W3-09877","W3-08891","W3-08340","W3-07889","W3-08652","W3-08260","W3-07561","W3-07599","W3-07897","W3-07630","W3-08778","W3-08784","W3-08668","W3-08695","W3-08383","W3-09512","W3-08900","W3-08508","W3-09601","W3-07853","W3-07890","W3-08224","W3-08359","W3-07604","W3-08955","W3-09487","W3-08083","W3-08653","W3-08412","W3-10673","W3-09119","W3-09509","W3-07569","W3-08272","W3-09306","W3-07885","W3-09708","W3-08124","W3-10935","W3-08595","W3-11091","W3-09727","PORT-SY-1","ACCESS-7629"],"IDL":["R24-04006","R24-04007","R24-04008","R24-04009","R24-04010","R24-04011","R24-04012","R24-04013","R24-04014","W3-10746","PORT-SY-2"]}},"New Frisia":{"en":"RR Bus New Frisia","fr":"RR Bus Nouvelle-Frise","stops":{"NFR":["R24-00001","R24-00003","R24-00004","R24-00005","R24-00006","R24-00007","R24-00164","R24-00165","R24-00168","R24-00172","R24-00173","R24-00174","R24-00178","R24-00179","R24-00183","R24-00184","R24-00185","R24-00186","R24-00187","R24-00188","R24-00189","R24-00190","R24-00191","R24-00192","R24-00193","R24-00194","R24-00195","R24-00196","R24-00197","R24-00198","R24-00199","R24-00200","R24-00201","R24-00202","R24-00203","R24-00204","R24-00205","R24-00206","R24-00207","R24-00209","R24-00210","R24-00211","R24-00212","R24-00213","R24-00214","R24-00215","R24-00216","R24-00217","R24-00218","R24-00219","R24-00220","R24-00221","R24-00222","R24-00223","R24-00224","R24-00225","R24-00228","R24-00231","R24-00238","R24-00241","R24-00247","R24-00251","R24-00253","R24-00255","R24-00256","R24-00266","R24-00271","R24-00272","R24-00282","R24-00516","R24-00527","R24-00529","R24-00533","R24-00535","R24-00555","R24-00557","R24-00561","R24-00564","R24-00568","R24-00581","R24-00585","R24-00588","R24-00617","R24-00634","R24-00638","R24-00639","R24-00641","R24-00646","R24-00649","R24-00658","R24-00659","R24-00663","R24-00672","R24-00680","R24-00685","R24-00698","R24-00708","R24-00709","R24-00710","R24-00731","R24-00745","R24-00756","R24-00766","R24-00768","R24-00770","R24-00780","R24-00782","R24-00784","R24-04047","R24-04048","R24-04049","R24-04050","R24-04051","R24-04052","R24-04383","R24-04384","R24-04385","R24-04398","R24-04399","R24-04400","R24-04401","R24-04402","R24-04607","R24-04608","R24-04609","R24-04610","R24-04709","R24-04710","R24-04711","R24-04712","R24-04713","R24-04714","R24-04715","R24-04716","R24-04717","R24-04718","R24-04719","R24-04720","R24-04721","R24-04722","R24-04723","R24-04724","R24-04725","R24-04726","R24-04727","R24-04728","R24-04729","R24-04730","R24-04731","R24-04732","R24-04733","R24-04734","R24-04735","R24-04736","R24-04737","R24-04738","R24-04739","R24-04740","R24-04741","R24-04742","R24-04743","R24-04744","R24-04745","R24-04746","R24-04747","R24-04748","R24-04749","R24-04799","R24-04800","R24-04801","R24-04802","R24-04803","R24-04804","R24-04805","R24-04806","R24-04807","R24-04808","R24-04809","R24-04810","R24-04811","R24-04812","R24-05007","R24-05008","R24-05009","R24-05010","R24-05011","R24-05012","R24-05013","R24-05014","R24-05082","R24-05083","R24-05454","R24-05455","R24-05664","R24-05665","R24-05666","R24-05667","R24-05668","R24-05669","R24-05670","R24-05671","R24-05672","R24-05673","R24-05674","R24-05675","R24-05750","L25-31000-01","L25-31001-01","L25-31002-01","L25-31004-01","L25-31005-01","L25-31006-01","L25-31007-01","L25-31008-01","L25-31009-01","L25-31010-01","L25-31000-02","L25-31000-03","L25-31000-04","L25-31000-05","L25-31000-06","L25-31000-07","L25-31000-08","L25-31000-09","L25-31001-02","L25-31001-03","L25-31001-04","L25-31002-02","L25-31002-03","L25-31002-04","L25-31004-02","L25-31004-03","L25-31004-04","L25-31004-05","L25-31005-02","L25-31005-03","L25-31006-02","L25-31007-02","L25-31008-02","L25-31009-02","L25-31009-03","L25-31009-04","L25-31010-02","L25-31010-03","M25-16977-01","M25-16977-02","M25-16979-01","M25-16979-02","M25-16979-03","M25-16979-04","M25-16981-01","M25-16981-02","M25-16981-03","M25-16981-04","M25-16981-05","M25-16981-06","M25-16981-07","M25-16981-08","M25-16983-01","M25-16984-01","M25-16984-02","M25-1664-01","R25-2403-01","L25-31006-03","L25-31002-05","W3-26111","W3-26520","W3-27030","W3-26143","W3-27115","W3-26631","W3-26750","W3-26267","W3-26236","W3-26296","W3-26274","W3-26156","W3-26281","W3-26434","W3-26566","W3-26523","W3-26343","W3-26260","W3-27021","W3-26947","W3-26736","W3-26330","W3-26414","W3-26273","W3-26528","W3-26369","W3-26108","W3-27082","W3-26432","W3-26124","W3-26990","W3-26277","W3-26950","W3-26336","W3-26218","W3-26484","W3-26703","W3-27072","R28-26503","R28-26415","R28-26709","R28-26512","R28-26130","R28-26120","R28-26123","R28-27052"]}},"Mapleriver":{"en":"RR Bus Mapleriver","fr":"RR Bus Érableuve","stops":{"MPR":["R24-01206","R24-01207","R24-01208","R24-01209","R24-01214","R24-01215","R24-01216","R24-01219","R24-01220","R24-01221","R24-01225","R24-01226","R24-01227","R24-01228","R24-01229","R24-01230","R24-01231","R24-01232","R24-01234","R24-01235","R24-01236","R24-01237","R24-01240","R24-01241","R24-01242","R24-01243","R24-01245","R24-01246","R24-01247","R24-01250","R24-01251","R24-01252","R24-01253","R24-01254","R24-01255","R24-01256","R24-01257","R24-01258","R24-01260","R24-01263","R24-01265","R24-01266","R24-01267","R24-01268","R24-01269","R24-01270","R24-01271","R24-01272","R24-01273","R24-01274","R24-01275","R24-04633","R24-04634","R24-04635","R24-04636","R24-04637","R24-04785","R24-04786","R24-04787","R24-04788","R24-05064","R24-05065","R24-05147","R24-05321","R24-05322","R24-05323","R24-05324","R24-05325","R24-05429","R24-05430","R24-05431","R24-05432","R24-05433","R24-05497","R24-05498","R24-05499","R24-05500","R24-05521","R24-05522","R24-05568","R24-05569","R24-05570","R24-05753","L25-20015-01","L25-20016-01","L25-20017-01","L25-20018-01","L25-19100-01","L25-20020-01","L25-19002-01","L25-19003-01","L25-19004-01","L25-19005-01","L25-19006-01","L25-21001-01","L25-21002-01","L25-21003-01","L25-21004-01","L25-21005-01","L25-21006-01","L25-21007-01","L25-21008-01","L25-21009-01","L25-21010-01","L25-21011-01","L25-21013-01","L25-19007-01","L25-19007-02","L25-21012-01","L25-21012-02","L25-21012-03","L25-21012-04","L25-21012-05","L25-19001-02","L25-19001-03","L25-19001-04","L25-19001-05","L25-19001-06","L25-19001-07","L25-19001-08","L25-19001-09","L25-19001-10","L25-19001-11","L25-19001-12","L25-19001-13","L25-19001-14","L25-19001-15","L25-19001-16","L25-19001-17","L25-19001-18","L25-19001-19","L25-19001-20","L25-19001-21","L25-19002-02","L25-19002-03","L25-19002-04","L25-19002-05","L25-19002-06","L25-19003-02","L25-19003-03","L25-19003-04","L25-19003-05","L25-19004-02","L25-19004-03","L25-19004-04","L25-19004-05","L25-19004-06","L25-19004-07","L25-19004-08","L25-19005-02","L25-19005-03","L25-19005-04","L25-19005-05","L25-19006-02","L25-19006-03","L25-19006-04","L25-19007-03","L25-19007-04","L25-19007-05","L25-19007-06","L25-19007-07","L25-19007-08","L25-19007-09","L25-19100-02","L25-19100-03","L25-19100-04","L25-19100-05","L25-19100-06","L25-19100-07","L25-19100-08","L25-19100-09","L25-20014-02","L25-20014-03","L25-20015-02","L25-20015-03","L25-20015-04","L25-20015-05","L25-20015-06","L25-20016-02","L25-20016-03","L25-20017-02","L25-20017-03","L25-20017-04","L25-20017-05","L25-20018-02","L25-20018-03","L25-20018-04","L25-20018-05","L25-20018-06","L25-20018-07","L25-20018-08","L25-20020-02","L25-20020-03","L25-20020-04","L25-20020-05","L25-21001-02","L25-21001-03","L25-21002-02","L25-21002-03","L25-21002-04","L25-21002-05","L25-21002-06","L25-21002-07","L25-21002-08","L25-21002-09","L25-21002-10","L25-21002-11","L25-21002-12","L25-21003-02","L25-21003-03","L25-21003-04","L25-21003-05","L25-21003-06","L25-21003-07","L25-21003-08","L25-21003-09","L25-21004-02","L25-21004-03","L25-21004-04","L25-21004-05","L25-21004-06","L25-21004-07","L25-21004-08","L25-21004-09","L25-21004-10","L25-21004-11","L25-21005-02","L25-21005-03","L25-21005-04","L25-21006-02","L25-21006-03","L25-21006-04","L25-21006-05","L25-21006-06","L25-21007-02","L25-21007-03","L25-21007-04","L25-21007-05","L25-21007-06","L25-21007-07","L25-21007-08","L25-21008-03","L25-21009-02","L25-21009-03","L25-21009-04","L25-21009-05","L25-21009-06","L25-21009-07","L25-21010-02","L25-21010-03","L25-21010-04","L25-21010-05","L25-21010-06","L25-21011-02","L25-21011-03","L25-21012-06","L25-21012-07","L25-21012-08","L25-21012-09","L25-21012-10","L25-21012-11","L25-21012-12","L25-21012-13","L25-21012-14","L25-21012-15","L25-21012-16","L25-21012-17","L25-21012-18","L25-21013-02","L25-21013-03","M25-17072-01","M25-17072-02","M25-17070-01","M25-17070-02","M25-17070-03","M25-883-01","M25-17081-01","M25-17081-02","M25-17081-03","M25-17081-04","M25-349-01","M25-347-01","M25-347-02","M25-346-01","M25-345-01","M25-607-01","M25-610-01","M25-610-02","M25-610-03","M25-610-04","L25-20016-04","M25-342-01","M25-766-02","M25-766-03","M25-766-04","M25-766-05","M25-766-06","M25-17089-01","M25-17077-01","M25-17077-02","M25-17077-03","M25-17078-01","M25-17078-02","M25-17078-03","M25-18001-01","M25-18001-02","M25-18001-03","M25-17084-01","M25-17084-02","M25-562-02","M25-562-03","M25-562-04","M25-560-01","M25-559-01","R25-5466-01","R25-5466-02","R25-5466-03","R25-5466-04","L25-21004-12","M25-17070-04","M25-564-02","L25-21008-04","W3-00666","W3-00125","W3-00189","W3-02113","W3-00017","W3-00273","W3-01075","W3-00126","W3-02114","W3-00237","W3-04907","W3-00439","W3-03569","W3-00425","W3-00005","W3-00392","W3-11171","W3-02613","W3-00689","W3-04576","W3-00103","W3-00552","W3-00457","W3-00220","W3-00538","W3-02324","W3-00545","R28-00020"]}},"South Radeland":{"en":"RR Bus South Radeland","fr":"RR Bus Radegne-Sud","stops":{"MEL":["R24-01182","R24-01183","R24-01184","R24-01185","R24-01186","R24-01187","R24-01188","R24-01189","R24-01190","R24-01191","R24-01192","R24-01193","R24-01194","R24-01195","R24-01196","R24-01197","R24-01198","R24-01199","R24-01200","R24-01201","R24-01202","R24-01203","R24-01204","R24-01217","R24-01233","R24-01239","R24-02115","R24-02127","R24-02132","R24-02135","R24-02140","R24-02147","R24-02149","R24-02151","R24-02159","R24-02160","R24-02165","R24-02171","R24-02172","R24-02176","R24-02179","R24-02180","R24-02182","R24-02183","R24-02184","R24-02185","R24-02186","R24-02187","R24-02188","R24-02189","R24-02190","R24-02191","R24-02192","R24-02194","R24-02195","R24-02196","R24-02198","R24-02199","R24-02200","R24-02201","R24-02202","R24-02203","R24-02204","R24-02205","R24-02206","R24-02207","R24-02208","R24-02209","R24-02210","R24-02211","R24-02212","R24-02214","R24-02215","R24-02216","R24-02217","R24-02218","R24-02219","R24-02220","R24-02221","R24-02222","R24-02223","R24-02224","R24-02225","R24-02226","R24-02228","R24-02229","R24-02230","R24-02231","R24-02232","R24-02233","R24-02234","R24-02235","R24-02237","R24-02238","R24-02239","R24-02240","R24-02241","R24-02242","R24-02243","R24-02244","R24-02245","R24-02246","R24-02247","R24-02248","R24-02250","R24-02251","R24-02253","R24-02254","R24-02255","R24-02256","R24-02257","R24-02258","R24-02259","R24-02260","R24-02261","R24-02262","R24-02263","R24-02264","R24-02265","R24-02266","R24-02267","R24-02268","R24-02269","R24-02270","R24-02271","R24-02272","R24-02273","R24-02274","R24-02275","R24-02276","R24-02277","R24-02278","R24-02279","R24-02280","R24-02281","R24-02282","R24-02284","R24-02285","R24-02286","R24-02288","R24-02289","R24-02290","R24-02291","R24-02335","R24-03173","R24-03178","R24-03181","R24-03182","R24-03183","R24-03184","R24-03186","R24-03187","R24-03188","R24-03189","R24-03190","R24-03191","R24-03192","R24-04031","R24-04032","R24-04033","R24-04034","R24-04035","R24-04036","R24-04037","R24-04074","R24-04075","R24-04076","R24-04077","R24-04078","R24-04079","R24-04080","R24-04313","R24-04314","R24-04315","R24-04316","R24-04317","R24-04337","R24-04338","R24-04339","R24-04340","R24-04341","R24-04342","R24-04782","R24-04783","R24-04784","R24-05058","R24-05059","R24-05060","R24-05061","R24-05062","R24-05063","R24-05102","R24-05103","R24-05270","R24-05271","R24-05272","R24-05273","R24-05274","R24-05275","R24-05276","R24-05277","R24-05388","R24-05389","R24-05390","R24-05391","R24-05392","R24-05393","R24-05394","R24-05422","R24-05423","R24-05424","R24-05425","R24-05426","R24-05496","R24-05530","R24-05531","R24-05532","R24-05533","R24-05534","R24-05535","R24-05622","R24-05623","R24-05624","R24-05625","R24-05626","R24-05710","R24-05711","R24-05712","R24-05713","R24-05718","R24-05756","L25-19001-01","L25-19001-22","L25-19001-23","W3-11231","W3-12071","W3-11183","W3-11137","W3-11901","W3-12823","W3-12468","W3-12864","W3-12338","W3-11246","W3-12735","W3-12073","W3-11222","W3-11129","W3-11292","W3-11565","W3-11387","W3-11300","W3-12072","W3-12087","W3-13167","W3-12251","W3-11849","W3-12634","W3-12273","W3-11703","W3-13344","W3-13701","W3-12757","W3-12014","W3-14029","W3-11995","W3-12867","W3-11280"],"RYD":["R24-01969","R24-01975","R24-01985","R24-01986","R24-02000","R24-02009","R24-02012","R24-02026","R24-02027","R24-02033","R24-02034","R24-02035","R24-02036","R24-02037","R24-02038","R24-02039","R24-02040","R24-02041","R24-02042","R24-02043","R24-02044","R24-02045","R24-02046","R24-02047","R24-02048","R24-02049","R24-02050","R24-02051","R24-02052","R24-02053","R24-02054","R24-02055","R24-02056","R24-02057","R24-02058","R24-02059","R24-02060","R24-02061","R24-02062","R24-02063","R24-02064","R24-02065","R24-02066","R24-02067","R24-02068","R24-02069","R24-02070","R24-02071","R24-02072","R24-02073","R24-02074","R24-02075","R24-02076","R24-02077","R24-02078","R24-02079","R24-02080","R24-02081","R24-02082","R24-02083","R24-02084","R24-02085","R24-02086","R24-02088","R24-02089","R24-02090","R24-02091","R24-02092","R24-02093","R24-02094","R24-02095","R24-02096","R24-02097","R24-02098","R24-02099","R24-02100","R24-02101","R24-02102","R24-02103","R24-02104","R24-02105","R24-02106","R24-02107","R24-02108","R24-02109","R24-02110","R24-02111","R24-02112","R24-02113","R24-02114","R24-02116","R24-02117","R24-02118","R24-02119","R24-02120","R24-02121","R24-02122","R24-02123","R24-02124","R24-02125","R24-02126","R24-02128","R24-02129","R24-02130","R24-02131","R24-02133","R24-02134","R24-02136","R24-02137","R24-02138","R24-02139","R24-02141","R24-02142","R24-02143","R24-02144","R24-02145","R24-02146","R24-02148","R24-02150","R24-02152","R24-02153","R24-02154","R24-02155","R24-02156","R24-02157","R24-02158","R24-02161","R24-02162","R24-02163","R24-02164","R24-02166","R24-02167","R24-02168","R24-02169","R24-02170","R24-02173","R24-02174","R24-02175","R24-02177","R24-03110","R24-03114","R24-03119","R24-03125","R24-03132","R24-03146","R24-03147","R24-03151","R24-03152","R24-03153","R24-03154","R24-03155","R24-03156","R24-03157","R24-03159","R24-03162","R24-03163","R24-03164","R24-03165","R24-03166","R24-03168","R24-03170","R24-03176","R24-04205","R24-04206","R24-04207","R24-04208","R24-04465","R24-04466","R24-04467","R24-04468","R24-04469","R24-04470","R24-04471","R24-04472","R24-04495","R24-04496","R24-04497","R24-04498","R24-04499","R24-04500","R24-04501","R24-04624","R24-04625","R24-04626","R24-04627","R24-04628","R24-04629","R24-04630","R24-04631","R24-04632","R24-04940","R24-04941","R24-04942","R24-04943","R24-04944","R24-05098","R24-05099","R24-05100","R24-05101","R24-05130","R24-05131","R24-05132","R24-05133","R24-05134","R24-05135","R24-05136","R24-05137","R24-05138","R24-05139","R24-05140","R24-05141","R24-05226","R24-05227","R24-05228","R24-05229","R24-05230","R24-05251","R24-05252","R24-05253","R24-05254","R24-05255","R24-05256","R24-05283","R24-05284","R24-05285","R24-05286","R24-05287","R24-05288","R24-05289","R24-05290","R24-05291","R24-05292","R24-05293","R24-05294","R24-05295","R24-05414","R24-05415","R24-05416","R24-05417","R24-05418","R24-05419","R24-05420","R24-05421","R24-05467","R24-05468","R24-05719","R24-05720","R24-05721","R24-05722","R24-05728","R24-05729","R24-05730","R24-05731","R24-05749","R24-05768","L25-32600-01","L25-32601-01","L25-32602-01","L25-32603-01","L25-32600-02","L25-32600-03","L25-32600-04","L25-32601-02","L25-32601-03","L25-32602-02","L25-32602-03","L25-32602-04","L25-32602-05","L25-32603-02","L25-32603-03","L25-32603-04","L25-32603-05","M25-17385-01","M25-17385-02","M25-17382-01","W3-11250","W3-11697","W3-12269","W3-11505","W3-11832","W3-11196","W3-14009","W3-12253","W3-11464","W3-11741","W3-13049","W3-11233","W3-12497","W3-13872","W3-11787","W3-11798","W3-12364","W3-13249","W3-11168","W3-13036","W3-11956","W3-13116","W3-14012","W3-11182","W3-12001","W3-12988","W3-13131","W3-12740","W3-11452","W3-12626","W3-11677","W3-12351","W3-12069","W3-11443","W3-11244","W3-11209","W3-11597","W3-11288","W3-11344","W3-12673","W3-12109","W3-12126","W3-12874","W3-11342","W3-12557","W3-12669","W3-11454","W3-14250","W3-11953","W3-13464","W3-11462","W3-12452","W3-14014","W3-11525","W3-13737","W3-13966","W3-13888","W3-12642","W3-12751","W3-13885","R28-11563","R28-11126"],"SCP":["R24-01610","R24-01611","R24-01612","R24-01613","R24-01614","R24-01615","R24-01616","R24-01618","R24-01619","R24-01620","R24-01621","R24-01622","R24-01623","R24-01624","R24-01625","R24-01626","R24-01628","R24-01629","R24-01630","R24-01631","R24-01632","R24-01633","R24-01634","R24-01635","R24-01636","R24-01637","R24-01638","R24-01639","R24-01963","R24-01964","R24-01966","R24-01967","R24-01968","R24-01970","R24-01971","R24-01972","R24-01973","R24-01976","R24-01977","R24-01978","R24-01979","R24-01980","R24-01981","R24-01982","R24-01983","R24-01984","R24-01987","R24-01989","R24-01991","R24-01994","R24-01996","R24-01999","R24-02002","R24-02003","R24-02004","R24-02005","R24-02006","R24-02007","R24-02008","R24-02015","R24-02017","R24-02018","R24-02020","R24-02021","R24-02022","R24-02023","R24-02024","R24-02030","R24-02032","R24-02747","R24-02748","R24-02749","R24-02750","R24-02751","R24-02752","R24-02753","R24-02754","R24-02755","R24-02756","R24-02757","R24-02758","R24-02759","R24-02760","R24-02761","R24-02762","R24-02763","R24-03111","R24-03112","R24-03113","R24-03115","R24-03116","R24-03117","R24-03118","R24-03120","R24-03121","R24-03122","R24-03123","R24-03124","R24-03126","R24-03127","R24-03128","R24-03129","R24-03130","R24-03131","R24-03133","R24-03134","R24-03135","R24-03136","R24-03137","R24-03138","R24-03139","R24-03140","R24-03141","R24-03142","R24-03143","R24-03144","R24-04209","R24-04210","R24-04211","R24-04212","R24-04213","R24-04214","R24-04359","R24-04360","R24-04361","R24-04362","R24-04363","R24-04380","R24-04381","R24-04382","R24-04534","R24-04535","R24-04536","R24-04537","R24-04538","R24-04575","R24-04576","R24-04581","R24-04582","R24-04583","R24-04584","R24-04585","R24-04586","R24-04587","R24-04588","R24-04589","R24-04590","R24-04591","R24-04638","R24-04639","R24-04640","R24-04641","R24-04642","R24-04643","R24-05032","R24-05033","R24-05034","R24-05084","R24-05085","R24-05086","R24-05087","R24-05088","R24-05089","R24-05090","R24-05091","R24-05092","R24-05125","R24-05126","R24-05127","R24-05128","R24-05129","R24-05755","R24-05766","W3-11153","W3-11148","W3-11218","W3-11780","W3-12475","W3-12702","W3-13425","W3-12382","W3-14277","W3-13188","W3-13139","W3-12134","W3-13617","W3-12206","W3-12663","W3-13947","W3-11815","W3-13162","W3-12132","W3-11225","W3-12854","W3-13824","W3-11383","W3-12886","W3-13692","W3-11993","W3-11534","W3-12905","W3-12678","W3-12016","W3-11466","W3-13637","W3-11242","W3-11624","W3-11889","W3-11890","W3-11816","W3-12881","W3-13012","W3-13601","W3-13787","W3-14019","W3-12478","W3-12062","W3-11863","W3-14098","W3-11467","W3-13450","W3-13943","W3-12060","W3-13640","W3-13879","W3-11961","W3-13821","W3-14165","W3-11336"],"FTN":[]}}};
const rrBusAreaByStation=new Map();
for(const [state,division] of Object.entries(rrBusDivisions)){
 for(const [area,ids] of Object.entries(division.stops)){
  const assignment=Object.freeze({area,state});
  for(const id of ids)rrBusAreaByStation.set(id,assignment);
 }
 delete division.stops;
}
const rrBusBookings=new Map([]);
function rrAssignBus(bus){
 const first=S.get(bus.origin)?.station_id,last=S.get(bus.dest)?.station_id;
 const dispatch=rrBusAreaByStation.get(first);
 const key=JSON.stringify([bus.id,first,last]);
 // Only confirmed cancellations dispatched by rrReplacementPlan reach this point.
 // A dated booking can assign another division, a contractor, or leave the job open.
 bus.dispatchArea=dispatch?.area;
 bus.carrier=rrBusBookings.has(key)?rrBusBookings.get(key):dispatch?.state;
}
function rrBusOperator(bus){
 const carrier=bus.carrier;
 if(!carrier)return '';
 const division=typeof carrier==='string'?rrBusDivisions[carrier]:null;
 const label=division||carrier;
 if(!label.en)return '';
 const mark=division?'<svg class="rr-service-logo" viewBox="0 0 108 50" aria-hidden="true" focusable="false"><use href="#rr-service-mark"></use></svg>':'';
 // Keep the division together on a fresh line before breaking inside a name.
 const caption=division
  ? `<span>RR Bus <span class="rr-bus-region" style="display:inline-block;max-width:100%;vertical-align:top" data-rr-fr="${label.fr.slice('RR Bus '.length)}">${label.en.slice('RR Bus '.length)}</span></span>`
  : `<span data-rr-fr="${label.fr}">${label.en}</span>`;
 return `<span class="rr-service-identity rr-bus-operator" style="--rr-service-identity-color:#5C636A;--rr-service-aa-color:#BAC1C8">${mark}${caption}</span>`;
}

let rrRoad={trips:[],byId:new Map(),byTrain:new Map(),yesterday:new Set(),yesterdayRuns:new Map()};
function rrRoadOperations(offset){
 const cancelled=new Set(),delays=new Map(),runs=new Map();   // runs: each affected train's delay and platform changes that day
 function record(t){
  if(t.dailyProblem)runs.set(t.id,{dailyDelay:t.dailyDelay,platforms:t.platforms,plat:t.plat,platformChanged:t.platformChanged});
  if(t.dailyCancelled)cancelled.add(t.id);
  if(t.dailyDelay)delays.set(t.id,stopDelays({...t,status:'Expected +'+t.dailyDelay+' min'}));
 }
 if(offset===0)TRAINS.forEach(record);
 else{
  const {order,target}=rrDailySelection(rrDateKey(rrDay(offset)));
  for(let i=0;i<target;i++){
   const {t,r}=order[i],copy={...t};
   rrAssignOperation(copy,r,i,target);record(copy);
  }
 }
 return {cancelled,delays,runs};
}
function rrReplacementPlan(){
 const key=RR_DAY_KEY,prior=rrDateKey(rrDay(-1));
 // Include adjacent operating days so a late bus survives midnight with
 // the same calls. Only today and overnight carry-ins are made public.
 const days=new Map();
 function operations(day){
  if(!days.has(day))days.set(day,rrRoadOperations(day));
  return days.get(day);
 }
 const yesterday=operations(-1).cancelled,today=operations(0).cancelled;
 const trips=[],byId=new Map(),byTrain=new Map();
 // Index departures by station with packed service and call indices. The
 // temporary index can be discarded as soon as the daily plan is complete.
 const calls=new Map(),stride=1+TRAINS.reduce((n,t)=>Math.max(n,t.route.length),0);
 const count=TRAINS.length*stride;
 for(let i=0;i<TRAINS.length;i++){
  const t=TRAINS[i],times=rrJourneyCallTimes(t.route);
  for(let k=0;k<times.length-1;k++){
   const station=t.route[k][0];
   let list=calls.get(station);
   if(!list)calls.set(station,list=[]);
   list.push(times[k]*count+i*stride+k);
  }
 }
 for(const list of calls.values())list.sort((a,b)=>a-b);

 // Test the whole rail network, including other brands and stopping patterns.
 // A train which skips the affected town is useful only with a valid connection.
 function railAvailable(origin,destination,depart,deadline,offset){
  let wave=[{station:origin,at:depart,train:null}];
  for(let changes=0;changes<=2&&wave.length;changes++){
   const next=new Map(),seen=new Map();
   for(const {station,at,train} of wave){
    const list=calls.get(station);
    if(!list)continue;
    for(let day=offset-1;day<=Math.floor(deadline/1440);day++){
     const shift=day*1440;
     if(Math.floor(list.at(-1)/count)+shift+40<at)continue;
     const {cancelled,delays}=operations(day);
     let lo=0,hi=list.length;
     while(lo<hi){
      const m=(lo+hi)>>1;
      if(list[m]<(at-shift-40)*count)lo=m+1;else hi=m;
     }
     for(let i=lo;i<list.length;i++){
      const id=list[i]%count,scheduled=Math.floor(list[i]/count)+shift;
      if(scheduled>=deadline)break;
      const index=Math.floor(id/stride),t=TRAINS[index],k=id%stride;
      if(cancelled.has(t.id))continue;
      const late=delays.get(t.id),leave=scheduled+(late?.[k]||0);
      if(leave<at)continue;
      if(train&&leave<at+rrRailChangeMinutes(station,train,t))continue;
      const run=day*TRAINS.length+index;
      if((seen.get(run)??Infinity)<=k)continue;
      seen.set(run,k);
      const times=rrJourneyCallTimes(t.route);
      for(let j=k+1;j<times.length;j++){
       const name=t.route[j][0],arr=times[j]+(late?.[j]||0)-rrDwellMinutes(t,j)+shift;
       if(arr>deadline)break;
       if(name===destination)return true;
       if(changes===2||name===origin||arr+1>=deadline)continue;
       // Preserve different interchange minima at protected connections.
       const via=rrVariableChangeStations.has(name)?name+'|'+index:name;
       if(!next.has(via)||next.get(via).at>arr)next.set(via,{station:name,at:arr,train:t});
      }
     }
    }
   }
   wave=Array.from(next.values());
  }
  return false;
 }
 // Working assumptions for an unplanned coach, not measured road times.
 // Round the first departure up to a five-minute slot after mobilisation.
 function firstBus(t,booked){
  const h=Math.floor(booked/60)%24;
  const lead=h<6||h>=22?30:t.type==='Local'?20:25;
  return 5*Math.ceil((booked+lead)/5);
 }
 function roadMinutes(t,k,km,dep,day){
  const hour=Math.floor(dep/60)%24;
  const weekday=(day+Math.floor(dep/1440))%7;
  const peak=weekday>0&&weekday<6&&(hour>=7&&hour<10||hour>=16&&hour<19);
  // Allow for station access, less direct roads and slower urban sections.
  const urban=t.type==='Local';
  const speed=urban?32:km<25?55:68;
  const roadKm=km*(urban?1.22:km<25?1.16:1.10);
  const traffic=peak?(urban?1.25:1.12):1;
  const running=60*roadKm*traffic/speed+1;
  const rail=timeOrdinal(rrBookedArrival(t,k+1))-timeOrdinal(t.route[k][1]);
  return Math.max(5,Math.ceil(running),Math.ceil(rail*1.15),rail+1);
 }
 function dispatch(t,offset){
  const date=offset?prior:key,base=1440*offset,times=rrJourneyCallTimes(t.route);
  // Estimate road timings from the mapped corridor. No road network or bus
  // bays are published. Never trace a coach across a train ferry crossing.
  const path=getTrainPath(t),ends=routeStopPathEnds.get(t.id);
  const distances=[],day=rrDay(offset).getUTCDay();
  for(let k=0;k<times.length-1;k++){
   const a=ends[k],b=ends[k+1];
   let distance=0,water=!!rrSeaAfter(t,k);
   for(let j=a+1;a>=0&&j<=b;j++){
    const x=path[j-1],y=path[j];
    if(rrSea(x,y)){water=true;break}
    distance+=Math.hypot(P[x][0]-P[y][0],P[x][1]-P[y][1])/RR_UNITS_PER_KM;
   }
   distances.push(water?0:distance);
  }
  // Skip yesterday's runs only if even an uninterrupted coach would
  // finish before midnight. A new section can require its own mobilisation.
  if(offset){
   let latest=0;
   for(let k=0;k<distances.length;k++){
    const dep=Math.max(firstBus(t,times[k]),latest+2);
    latest=dep+roadMinutes(t,k,distances[k],dep,day);
   }
   if(latest<1440)return;
  }
  let start=-1,stops=[],arrivals={};
  function emit(end){
   if(start<0)return;
   if(!offset||timeOrdinal(stops.at(-1)[1])>=1440){
    const id='BUS-'+date+'-'+start+'-'+t.id;
    const bus={id,source:t,bus:true,offset,date,start,end,route:stops,arrivals,
     origin:stops[0][0],dest:stops.at(-1)[0],type:t.type,pattern:t.pattern,
     line:t.line,network:t.network,label:rrTrainLabel(t),platforms:{},status:RR_REPLACEMENT_BUS,
     callPoints:t.callPoints};
    rrAssignBus(bus);
    byId.set(id,bus);trips.push(bus);
    const parent=date+'|'+t.id;
    if(!byTrain.has(parent))byTrain.set(parent,[]);
    byTrain.get(parent).push(bus);
   }
   start=-1;stops=[];arrivals={};
  }
  for(let k=0;k<distances.length;k++){
   const a=t.route[k][0],b=t.route[k+1][0],scheduled=times[k];
   if(!distances[k]){emit(k);continue}
   // One mobilisation per shuttle and two minutes at each intermediate call.
   // Avoid duplicate calls across the seam of a circular service.
   if(start>=0&&stops.some(r=>r[0]===b))emit(k);
   const dep=start<0?firstBus(t,scheduled):Math.max(scheduled+1,timeOrdinal(stops.at(-1)[1])+2);
   const arr=dep+roadMinutes(t,k,distances[k],dep,day);
   const deadline=Math.max(times[k+1]-rrDwellMinutes(t,k+1)+60,arr);
   if(railAvailable(a,b,base+scheduled,base+deadline,offset)){emit(k);continue}
   if(start<0){start=k;stops.push([a,rrReplacementTime(dep)])}
   else{arrivals[a]=stops.at(-1)[1];stops.at(-1)[1]=rrReplacementTime(dep)}
   stops.push([b,rrReplacementTime(arr)]);
  }
  emit(times.length-1);
 }
 for(const t of TRAINS){
  if(today.has(t.id))dispatch(t,0);
  if(yesterday.has(t.id))dispatch(t,-1);
 }
 return {trips,byId,byTrain,yesterday,yesterdayRuns:operations(-1).runs};
}
function rrReplacementTime(m){
 return rrMinutesToInput(m%1440)+(m>=1440?' +'+Math.floor(m/1440):'');
}
function rrRebuildRoad(){
 for(const t of rrRoad.trips){routeCache.delete(t.id);routeStopPathEnds.delete(t.id)}
 rrRoad=rrReplacementPlan();
}
function rrRoadAt(t){
 if(t.bus)return t;
 if(t.tomorrow||t.status!=='Cancelled')return null;
 const list=rrRoad.byTrain.get((t.roadDate||RR_DAY_KEY)+'|'+t.id);
 return list?.find(b=>t.isArrival?b.start<t.hereIndex&&t.hereIndex<=b.end:b.start<=t.hereIndex&&t.hereIndex<b.end);
}
function rrRoadIcon(decorative=false){
 const attrs=decorative?'aria-hidden="true"':`role="img" aria-label="${RR_REPLACEMENT_BUS}"`;
 return `<svg class="rr-road-icon" ${attrs} viewBox="0 0 40 40"><use href="#rr-picto-rail-replacement"></use></svg>`;
}
function rrRoadLabel(){
 return `<span class="rr-road-note">${rrRoadIcon(true)}<span>${RR_REPLACEMENT_BUS}</span></span>`;
}
// Both a cancelled board row and a journey leg open the same dated bus.
// The vehicle is the map and calling-list selection, the train is context.
function rrBusCall(bus,hereIndex,isArrival){
 const hereTime=isArrival?rrBookedArrival(bus,hereIndex):bus.route[hereIndex][1];
 return {...bus,hereIndex,hereTime,isArrival,boardRel:timeOrdinal(hereTime)+bus.offset*1440-RR_NOW};
}
function rrSelectedBoardRow(row){
 if(selectedTrain&&rrTrainReturn?.boardTrain)return row.id===rrTrainReturn.boardTrain.id;
 return selectedTrain?.bus?rrRoadAt(row)?.id===selectedTrain.id:row.id===selectedTrain?.id;
}
// Assign the same simulated bus bay for this dated service on every screen.
// Keep road bays separate from the rail platform inventory.
// Lettered street stops by direction. The station seed rotates the
// lettering once per interchange, independent of working, date or language.
function rrBusBay(t,station){
 const tier=rrStationTier(station);
 const count=tier==='national'?6:tier==='major'?4:0;
 if(!count)return '';
 const i=t.route.findIndex(([name])=>name===station);
 if(i<0)return '';
 const a=S.get(t.route[Math.min(i,t.route.length-2)][0]);
 const b=S.get(t.route[Math.min(i+1,t.route.length-1)][0]);
 const [x,y]=a.gisPoint??[a.x,a.y],[u,v]=b.gisPoint??[b.x,b.y];
 const bearing=Math.atan2(v-y,u-x);
 const sector=Math.round(bearing*count/(2*Math.PI));
 const seed=rrHash('stop|'+(S.get(station).station_id??station));
 const first=Math.floor(rrRandom(seed)()*count);
 const letter='ABCDEF'[(first+sector+count)%count];
 return `<span data-rr-fr="Arrêt ${letter}">Bus stop ${letter}</span>`;
}
function rrBusBayMarkup(t,station){
 return `<span class="jt-plat">${rrBusBay(t,station)}</span>`;
}
function rrDetailDate(day){
 const when=day<0?'Yesterday':day>0?'Tomorrow':'Today';
 return `<div class="depart-date"><span>${when}</span><span>${rrFmtDate(rrDay(day),false)}</span></div>`;
}
function rrReplacementSummary(t,here,isArrival,day){
 const source=t.source,sourceIndex=t.start+here;
 const booked=isArrival?rrBookedArrival(source,sourceIndex):source.route[sourceIndex][1];
 const railDay=t.offset+Math.floor(timeOrdinal(booked)/1440);
 const status='Cancelled';
 const original={...source,status,dailyAlert:t.offset?null:source.dailyAlert};
 const operator=rrBusOperator(t);
 const end=isArrival?t.origin:t.dest;
 const target=isArrival?source.origin:source.dest;
 const changed=source.ring||end!==target;
 const point=isArrival?'Drop-off point':'Pick-up point';
 const location=rrBusBay(t,t.route[here][0])||'Station forecourt';
 const fact=(label,value)=>`<div class="fact-row"><dt class="keylabel">${label}</dt><dd class="infoval">${value}</dd></div>`;
 return `<div class="train-hero rr-replaced" style="--service-color:${rrTrainCss(source)}${rrInk(source)}">
   <div class="train-hero-top">
    <div class="service-title"><div ${rrTrainBadgeAttrs(source,'train-number')}>${rrTrainLabel(source)}</div>${statusTag(status)}</div>
    <div class="train-departure"><div class="depart-time">${delayedTimeMarkup(booked,status,null)}</div><div class="depart-label">${isArrival?'Arrival':'Departure'}</div>
   ${rrDetailDate(railDay)}</div>
   </div>
   <div class="destination-label">${source.ring?'Ring line':isArrival?'From':'To'}</div>
   <div class="service-dest">${source.ring?rrRingTag(source):rrStnLink(target)}</div>
  </div>
  ${rrAlertMarkup(original,'rr-alert-banner')}
  <dl class="info-grid rr-bus-facts">
   <div class="rr-bus-clock"><dt>${rrRoadLabel()}</dt><dd>${timeMarkup(t.hereTime,day)}</dd></div>
   ${changed?fact(isArrival?'From':'To',rrStnLink(end)):''}
   ${fact(point,location)}
   ${operator?fact('Operator',operator):''}
   ${!isArrival&&here>0?fact('Origin',rrStnLink(t.origin)):''}
  </dl>`;
}
// A train as it runs on one day, counted from today: boards and journeys both read it. A train keeps the running of the day it
// started, so a delay, a cancellation or a platform change carries on past midnight. Later days are not known yet: as planned.
function rrTrainOn(t,offset){
 if(!offset||t.bus)return t;
 const planned={...t,platforms:t.basePlatforms,plat:t.basePlat,platformChanged:{},status:'On time',tomorrow:offset>0};
 if(offset!==-1)return planned;
 const ran={dailyDelay:0,...rrRoad.yesterdayRuns.get(t.id)};
 return {...planned,...ran,roadDate:rrDateKey(rrDay(-1)),dailyAlert:null,
  status:rrRoad.yesterday.has(t.id)?'Cancelled':rrDelayStatus(t,ran.dailyDelay,RR_NOW+1440)};
}
function rrWithBoardTime(t){
 if(t.throughDay&&t.throughDay>rrDay().getTime()){
  const boardRel=(t.throughDay-rrDay().getTime())/60000+timeOrdinal(t.hereTime)-RR_NOW;
  return {...t,boardRel,tomorrow:true,status:'On time'};
 }
 if(t.bus){
  const boardRel=timeOrdinal(t.hereTime)+1440*t.offset-RR_NOW;
  return boardRel>=-2&&boardRel<1438?{...t,boardRel}:null;
 }
 // Keep the cancellation available until its coach leaves or arrives.
 // Never add a second board entry for the bus.
 if(t.dailyCancelled||rrRoad.yesterday.has(t.id)){
  for(const offset of [-1,0]){
   const railRel=timeOrdinal(t.hereTime)+offset*1440-RR_NOW;
   if(railRel>=-2)continue;
   const row={...t,roadDate:offset?rrDateKey(rrDay(-1)):RR_DAY_KEY,
    status:'Cancelled',tomorrow:false,dailyAlert:offset?null:t.dailyAlert};
   const bus=rrRoadAt(row);
   if(!bus)continue;
   const i=t.hereIndex-bus.start;
   const clock=t.isArrival?rrBookedArrival(bus,i):bus.route[i][1];
   const boardRel=timeOrdinal(clock)+offset*1440-RR_NOW;
   if(boardRel>=-2)return {...row,boardRel:railRel};
  }
 }
 // One row per train: the working of the day it is still due in.
 const rel=row=>stopOrdinal(row,row.hereIndex)-(row.isArrival?rrDwellMinutes(row,row.hereIndex):0)-RR_NOW;
 const yesterday=rrTrainOn(t,-1);
 if(rel(yesterday)-1440>=-2)return {...yesterday,boardRel:rel(yesterday)-1440};
 if(rel(t)>=-2)return {...t,boardRel:rel(t),tomorrow:false};
 const next=rrTrainOn(t,1);
 return {...next,boardRel:rel(next)+1440};
}
function rrBoardStatus(t,isArrival){
 if(t.bus)return t.status;
 const s=stopStatus(t,t.hereIndex);
 if(statusTone(s)==='cancelled'||t.tomorrow)return s;
 const rel=t.boardRel;
 if(!isArrival&&rel>=-2&&rel<=3)return 'Boarding';
 if(isArrival&&rel>=-2&&rel<=0)return 'Arriving';
 return s;
}
function upcoming(station){return TRAINS.map(t=>{const index=t.route.findIndex(s=>s[0]===station);if(index<0||index===t.route.length-1)return null;return{...t,hereTime:t.route[index][1],hereIndex:index}}).filter(Boolean).map(rrWithBoardTime).sort((a,b)=>a.boardRel-b.boardRel||a.id.localeCompare(b.id))}
function arriving(station){return TRAINS.map(t=>{const index=t.route.findLastIndex(s=>s[0]===station);if(index<=0)return null;   /* A ring lap arrives back at its first station. */return{...t,hereTime:rrBookedArrival(t,index),hereIndex:index,isArrival:true}}).filter(Boolean).map(rrWithBoardTime).sort((a,b)=>a.boardRel-b.boardRel||a.id.localeCompare(b.id))}
let departures=[];
let serviceFilter='all',rrStationNetwork=null,rrBoardShown=15,rrBoardKey='';
const RR_BOARD_PAGE=15;
function rrNetworkAt(station){const c=new Map();for(const t of TRAINS)if(t.type==='Regio'&&t.network&&t.route.some(r=>r[0]===station))c.set(t.network,(c.get(t.network)||0)+1);let best=null,n=0;for(const [k,v] of c)if(v>n){best=k;n=v}return best}
new MutationObserver(()=>{if(typeof drawMap==='function'&&document.documentElement.dataset.theme!==rrDrawnTheme){drawMap();if(typeof drawRoute==='function'&&(selectedTrain||selectedJourney||selectedPath.length))drawRoute()}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
const RR_MAINLINE_TYPES=new Set(['Max','VIA','InterCity','Nightline']);
function rrMatchesFilter(t){
 if(serviceFilter==='all')return true;
 if(serviceFilter==='mainline')return RR_MAINLINE_TYPES.has(t.type);
 if(serviceFilter==='regio')return t.type==='Regio';   // every Regio train at the station, from each region serving it
 return t.type==='Local';
}
document.querySelectorAll('.service-chip').forEach(b=>b.addEventListener('click',()=>{
 serviceFilter=b.dataset.filter;app.dataset.sysFocus=serviceFilter;
 document.querySelectorAll('.service-chip').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-checked',String(on))});
 drawBoard();drawMap();
}));
// the board's filter shows only the kinds of train that serve the station (user 2026-11-22: "remove filter if that station does not
// served by that category. adjust filter button length correspondingly"): All plus Mainline / Regio / Local where they call; the
// chips share the row equally
const rrStationKinds=new Map();
function rrKindsAt(name){if(!rrStationKinds.has(name)){const k=new Set();for(const t of TRAINS)if(t.route.some(r=>r[0]===name))k.add(RR_MAINLINE_TYPES.has(t.type)?'mainline':t.type==='Regio'?'regio':'local');rrStationKinds.set(name,k)}return rrStationKinds.get(name)}
function rrSyncServiceChips(name){
 const kinds=name?rrKindsAt(name):new Set(['mainline','regio','local']),chips=[...document.querySelectorAll('.service-chip')];
 for(const c of chips)c.hidden=c.dataset.filter!=='all'&&!kinds.has(c.dataset.filter);
 const bar=document.querySelector('.service-filter');if(bar)bar.style.setProperty('--rr-chips',chips.filter(c=>!c.hidden).length);
 if(serviceFilter!=='all'&&!kinds.has(serviceFilter)){serviceFilter='all';app.dataset.sysFocus='all';for(const c of chips){const on=c.dataset.filter==='all';c.classList.toggle('active',on);c.setAttribute('aria-checked',String(on))}}}
function rrAppendMoreResults(label,loadMore){
 const button=document.createElement('button');
 button.type='button';
 button.className='journey-more';
 button.innerHTML='<span></span>'+RR_DISCLOSURE_CHEVRON;
 button.firstElementChild.textContent=label;
 button.addEventListener('click',loadMore);
 board.append(button);
}
let rrBoardNewList=false;
function drawBoard(){
 if(viewMode==='journeys'){renderJourneyResults();return}
 const isArrival=viewMode==='arrivals';
 app.classList.toggle('no-station',!currentStation);
 $('stationBoardTitle').textContent=isArrival?'Arrivals':'Departures';
 if(!currentStation){
  // Home: no station is assumed. The passenger picks one, or starts from a major station.
  $('stationHeading').textContent='Choose a station';
  board.innerHTML=`<div class="rr-home"><div class="rr-home-title">Major stations</div>${[...LABELS].sort((a,b)=>a.localeCompare(b)).map(n=>`<button type="button" class="rr-home-station" data-station="${n}"><span>${n}</span>${RR_DISCLOSURE_CHEVRON}</button>`).join('')}</div>`;
  board.querySelectorAll('.rr-home-station').forEach(b=>b.addEventListener('click',()=>setCurrentStation(b.dataset.station)));
  return;
 }
 rrStationNetwork=rrNetworkAt(currentStation);
 departures=(isArrival?arriving(currentStation):upcoming(currentStation)).filter(rrMatchesFilter);
 board.replaceChildren();
 $('stationHeading').textContent=currentStation;
 $('stationBoardTitle').textContent=isArrival?'Arrivals':'Departures';
 $('boardRouteHeader').textContent=isArrival?'From / Via':'To / Via';
 if(!departures.length){board.innerHTML=serviceFilter==='local'?'<div class="empty">No Local services yet.</div>':`<div class="empty">No ${isArrival?'arrivals':'departures'}.</div>`;return}
 // Like journeys: a page of trains, then "Show more trains" (no endless scroll).
 const boardKey=currentStation+'|'+viewMode+'|'+serviceFilter;
 if(boardKey!==rrBoardKey){rrBoardKey=boardKey;rrBoardShown=RR_BOARD_PAGE;rrBoardNewList=true}   // a different list (station, departures / arrivals, filter) starts at the top
 const selIndex=selectedTrain?departures.findIndex(rrSelectedBoardRow):-1;
 if(selIndex>=rrBoardShown)rrBoardShown=Math.ceil((selIndex+1)/RR_BOARD_PAGE)*RR_BOARD_PAGE;   // keep the chosen train visible
 let dividerShown=false;
 // via (user 2026-11-20): always for ring trains; for others only where the direction is not clear - another train on this
 // board to the same place goes a different way
 const viaOf=new Map(),ways=new Map();
 for(const t of departures.slice(0,rrBoardShown)){const v=rrVia(t,isArrival);viaOf.set(t.id,v);const k=rrDestText(t,isArrival);if(!ways.has(k))ways.set(k,new Set());ways.get(k).add(v[0]||'')}
 for(const t of departures.slice(0,rrBoardShown)){
  if(rrLocalDayOff(t.boardRel)>0&&!dividerShown){dividerShown=true;const d=document.createElement('div');d.className='rr-day-divider';d.textContent=rrDayLabel(1);board.append(d)}
  const row=document.createElement('button');
  row.type='button';
  row.className='trainrow'+(rrSelectedBoardRow(t)?' selected':'');
  row.style.setProperty('--service-color',rrTrainCss(t));
  row.innerHTML=`<span class="row-time">${stopTimeMarkup(t,t.hereIndex,null,isArrival)}</span>${rrBadge(t)}<span><span class="dest"><span>${rrDestText(t,isArrival)}</span></span>${(()=>{const v=viaOf.get(t.id),full=t.ring||ways.get(rrDestText(t,isArrival)).size>1,sh=t.ring?[]:full?v:v.filter(rrIsAirport);return sh.length||t.fast||t.ring?`<span class="row-via">${rrFastTag(t)}${rrRingTag(t)}${sh.length?`<span>via ${sh.map(rrStnText).join(' · ')}</span>`:''}</span>`:''})()}<span class="rowstatus">${statusTag(rrBoardStatus(t,isArrival))}${rrRoadAt(t)?rrRoadIcon():''}${rrCrowdMarkup(t,t.hereIndex)}</span></span><span class="platform">${rrBoardPlatform(t,currentStation)}</span>`;
  row.addEventListener('click',()=>rrSelectedBoardRow(t)?clear():chooseTrain(t));   // a second click deselects: map back to default
  board.append(row);
 }
 if(rrBoardShown<departures.length)rrAppendMoreResults('Show more trains',()=>{
  const y=board.scrollTop;
  rrBoardShown+=RR_BOARD_PAGE;
  drawBoard();
  board.scrollTop=y;
 });
 rrFitStatus(board);
 if(rrBoardNewList){rrBoardNewList=false;board.scrollTop=0}
}
let rrTextMeasure;
function rrTextWidth(text, style) {
 rrTextMeasure ??= document.createElement('canvas').getContext('2d');
 rrTextMeasure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
 if ('letterSpacing' in rrTextMeasure) rrTextMeasure.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
 return rrTextMeasure.measureText(text).width;
}
function rrHorizontalSpace(style, prefix, suffix = '') {
 return (parseFloat(style[prefix + 'Left' + suffix]) || 0) + (parseFloat(style[prefix + 'Right' + suffix]) || 0);
}
// Keep the full delay label when it can sit beside the other indicators.
function rrFitStatus(root) {
 for (const row of root.querySelectorAll('.rowstatus,.route-dep-status')) {
  const tag = row.querySelector('.status-tag');
  if (!tag || !row.clientWidth || !/^(?:Expected|Expt) \+\d+ min$/.test(tag.textContent)) continue;
  const full = tag.textContent.replace(/^Expt /, 'Expected ');
  const style = getComputedStyle(tag);
  const reserved = [...row.children].filter(child => child !== tag && child.getClientRects().length)
   .reduce((width, child) => width + child.getBoundingClientRect().width + rrHorizontalSpace(getComputedStyle(child), 'margin'), 0);
  const available = row.clientWidth - rrHorizontalSpace(getComputedStyle(row), 'padding') - reserved;
  const needed = rrTextWidth(full, style) + rrHorizontalSpace(style, 'padding') + rrHorizontalSpace(style, 'border', 'Width');
  const label = needed <= available ? full : full.replace(/^Expected /, 'Expt ');
  if (tag.textContent !== label) tag.textContent = label;
  if (tag.title !== full) tag.title = full;
 }
}
new ResizeObserver(() => rrFitStatus(board)).observe(board);
function setCurrentStation(name){rrLocalSystem=null;rrFocusSystem=null;
 viewMode=viewMode==='arrivals'?'arrivals':'departures';
 updateBoardTabs();
 const moved=!!name&&name!==currentStation;
 selectedJourney=null;selectedLegPaths=[];selectedRouteLine=null;currentStation=name;
 window.rrSyncMapAction?.(name);rrSelectValue(stationSelect,name);pickerViews.get('stationSelect')?.sync();
 selectedTrain=null;selectedPath=[];selectedNames=name?[name]:[];manualTrace=false;
 rrSyncServiceChips(name);routeWorld.replaceChildren();drawBoard();app.classList.remove('detail-open');
 requestAnimationFrame(resize);
 detail.innerHTML='<div class="empty">Select a train to view details.</div>';
 $('focusRoute').hidden=true;
 if(moved)rrFocusStation(name);
 drawMap();
}

// SVG artwork supplied by the RR design team.
const ICONS={
 'Wi-Fi':'wifi','Power':'power','Café':'cafe','Dining':'restaurant','Restaurant':'restaurant',
 'Quiet':'quiet','Quiet Zone':'quiet','Accessible':'wheelchair',
 'Places for wheelchair users':'wheelchair','Luggage':'luggage',
 'Cycles':'cycle','Cabin':'sleeper','First Class':'first',
 'Seat':'reserved-seat','Reserved Seats':'reserved-seat',
 'Priority Seating':'priority-seat','Priority seats':'priority-seat',
 'Toilet':'toilet','Family':'family','Family Zone':'family',
 'Baby changing':'baby','Baby Changing':'baby','Shower':'shower',
 'Accessible Toilet':'accessible-toilet','Accessible toilet':'accessible-toilet',
 'Information':'info','Lift':'lift','Escalator':'escalator',
 'Airport':'airport','Interchange':'interchange',
 'Couchette':'couchette','Sleeper':'sleeper',
 'Deluxe Sleeper':'deluxe-sleeper','Parent-and-child compartment':'toddler',
 'Toddler Compartment':'toddler','Power Car':'power-car',
 'Duplex':'duplex','Police':'police','First Class lounge':'first','Lost property':'lost-property','Mobility assistance':'mobility',
 // station pictograms added 2026-11-20 (RR Info/Station)
 'Assistance':'help-point','Car park':'car-park','First aid':'first-aid','Pharmacy':'pharmacy','Business centre':'business-centre','Post office':'post-office','Changing Places':'changing-places',
 'Baby feeding room':'baby-room','Water fountain':'water-fountain','Pet water point':'dog-water','Seating':'seating','Photo booth':'photo-booth',
 'Ticket machines':'ticket-machine','Defibrillator (AED)':'aed','Animal relief area':'animal-relief','Drop-off':'drop-off',
 'City check-in':'city-check-in',
 // station-only names (user 2026-11-22: luggage on a train and at a station are different facilities)
 'Left luggage':'luggage-locker','Cycle parking':'cycle-parking','Family room':'family'
};
const mapFacilityName={'Wi‑Fi':'Wi-Fi','Quiet':'Quiet Zone','Seat':'Reserved Seats','Baby changing':'Baby Changing'};
function facilityLabel(name){return mapFacilityName[name]||name;}

// Facilities reflect the relative scale of RR stations: large city terminals
// offer substantially more than small stops. Airport symbols are shown only
// where a station serves an airport.
// Share the PDF's exact major-station category with the schematic and facilities.
const MAJOR_STATIONS=new Set(LABELS);
const REGIONAL_INTERCHANGES=new Set(["Heathworth","Chingma","Greenbank","Mapleriver Quays","Sound Quays Green","Meijing","Wuma","Kunming","Chaiping","Yujing","Jiamei"].map(rrReviewNames.station));
// Airport pictograms on the PDF, including the two unlabelled airport links.
// airport stations: one rule everywhere (rrIsAirport: 'Airport' in the name, or linked to an airport on the old Mainline map);
// a hand list here went stale with renames and new airports
const AIRPORT_STATIONS={has:n=>rrIsAirport(n)};
// Staffed services and facilities with opening hours, by station tier (minutes past midnight; null = closed that day).
const RR_H=(a,b)=>[a*60,b*60];
const RR_DAILY=(a,b)=>({wk:RR_H(a,b),sat:RR_H(a,b),sun:RR_H(a,b)});
const STATION_HOURS={
 national:{'RR Services':RR_DAILY(5.5,23.5),'Police':RR_DAILY(0,24),'First aid':RR_DAILY(0,24),'Pharmacy':{wk:RR_H(7,21),sat:RR_H(8,20),sun:RR_H(9,18)},'Post office':{wk:RR_H(8,19),sat:RR_H(9,17),sun:null},'Business centre':{wk:RR_H(6,22),sat:RR_H(8,20),sun:RR_H(8,20)},'Mobility assistance':RR_DAILY(5,24),'First Class lounge':{wk:RR_H(5.5,22),sat:RR_H(6,22),sun:RR_H(6,22)},
  'Lost property':{wk:RR_H(8,19),sat:RR_H(9,17),sun:null},'Café':{wk:RR_H(5.5,22),sat:RR_H(6,22),sun:RR_H(7,21)},'Left luggage':{wk:RR_H(6,23),sat:RR_H(6,23),sun:RR_H(7,22)}},
 major:{'RR Services':{wk:RR_H(6,22),sat:RR_H(7,21),sun:RR_H(7,21)},'First aid':{wk:RR_H(6,23),sat:RR_H(7,23),sun:RR_H(7,22)},'Pharmacy':{wk:RR_H(8,20),sat:RR_H(9,18),sun:null},'Police':{wk:RR_H(7,23),sat:RR_H(7,23),sun:RR_H(8,22)},'Mobility assistance':{wk:RR_H(6,22),sat:RR_H(7,21),sun:RR_H(7,21)},
  'Lost property':{wk:RR_H(9,17),sat:null,sun:null},'Café':{wk:RR_H(6,21),sat:RR_H(7,20),sun:RR_H(8,20)},'Left luggage':{wk:RR_H(7,21),sat:RR_H(8,20),sun:RR_H(8,20)}},
 regional:{'RR Services':{wk:RR_H(6.5,19.5),sat:RR_H(8,16),sun:null},'Café':{wk:RR_H(6.5,19),sat:RR_H(8,17),sun:null}},
 local:{'Café':{wk:RR_H(7,14),sat:null,sun:null}}
};
const STATION_HELP=['RR Services','City check-in','Police','First aid','Mobility assistance','First Class lounge','Lost property'];
// Only explicitly classified large airports support City check-in. A new train
// or a change of rolling stock cannot enable baggage acceptance at a regional airport.
let rrCheckInMemo = null;
const RR_METROS = [['Farinport', 'Hiltsbury', 'Amptonside'], ['Somerfield', 'Grafton']];
for(const m of RR_METROS)m.forEach((v,i)=>m[i]=rrReviewNames.city(v));
const rrMetro = city => RR_METROS.find(metro => metro.includes(city)) || [city];

function rrCheckInTimetables() {
 // Departures in one pattern have identical station order and elapsed times.
 const scheduled = TRAINS.slice(0, rrPublishedTrainCount).map(train => ({
  type: train.type,
  pat: train.pattern,
  stops: train.route.map(([name]) => name),
  times: train.route.map(([, time]) => timeOrdinal(time))
 }));
 if (typeof RR_PATTERNS !== 'undefined') {
  for (const pattern of RR_PATTERNS) {
   if (pattern.starts.length) scheduled.push({type: pattern.type, pat: pattern.pat, stops: pattern.stops, times: pattern.off});
  }
 }
 return scheduled;
}

function rrAirportCity(station, scheduled, cities) {
 const info = S.get(station);
 if (info?.airportCity || info?.city) return info.airportCity || info.city;
 const fullName = (info?.conn || []).find(link => link[0] === 'airport')?.[1] || station;
 const shortName = station.replace(/\s*Airport$/, '');
 const airportName = fullName.replace(/\s*Airport$/, '');
 const place = (airportName.endsWith(' ' + shortName) ? airportName.slice(0, -shortName.length - 1) : airportName).trim();
 if (cities.has(place)) return place;
 let closestCity = null;
 let closestMinutes = Infinity;
 for (const {stops, times} of scheduled) {
  const airportIndex = stops.indexOf(station);
  if (airportIndex < 0) continue;
  for (const [index, name] of stops.entries()) {
   const city = S.get(name)?.city;
   if (index === airportIndex || !city || !MAJOR_STATIONS.has(name)) continue;
   const minutes = Math.abs(times[index] - times[airportIndex]);
   if (minutes < closestMinutes) {
    closestMinutes = minutes;
    closestCity = city;
   }
  }
 }
 return closestCity;
}
function rrAirportName(st){const c=(S.get(st)?.conn||[]).find(c=>c[0]==='airport');return c?[c[1],c[3]||c[1]]:[st,st]}
/* First Class lounge (user 2026-11-22 "selectively add first class lounge, use first icon"): every national station, and the major
   stations that are Max hubs (at least RR_LOUNGE_MAX_CALLS Max calls a day); major-station hours there. */
const RR_LOUNGE_MAX_CALLS=50,RR_LOUNGE_MAJOR_HOURS={wk:RR_H(6,21),sat:RR_H(7,21),sun:RR_H(7,21)};let rrMaxCalls=null;
function rrFirstLounge(name){const t=rrStationTier(name);if(t==='national')return true;if(t!=='major')return false;
 if(!rrMaxCalls){rrMaxCalls=new Map();for(const tr of TRAINS)if(tr.type==='Max')for(const [n] of tr.route)rrMaxCalls.set(n,(rrMaxCalls.get(n)||0)+1)}
 return (rrMaxCalls.get(name)||0)>=RR_LOUNGE_MAX_CALLS}
function rrCityCheckIn(name) {
 if (!MAJOR_STATIONS.has(name) || rrIsAirport(name)) return null;
 if (!rrCheckInMemo) {
  const scheduled = rrCheckInTimetables();
  const airports = new Set(STATIONS.filter(s => s.airportSize === 'large' &&
    s.conn?.some(c => c[0] === 'airport')).map(s => s.name));
  const cities = new Set(STATIONS.map(station => station.city).filter(Boolean));
  const airportCities = new Map([...airports].map(station => [station, rrAirportCity(station, scheduled, cities)]));
  const stationAirports = new Map();
  for (const {stops, times} of scheduled) {
   const airportsOnRoute = [];
   for (const [index, station] of stops.entries()) {
    if (airports.has(station)) airportsOnRoute.push({station, index, city: airportCities.get(station)});
   }
   if (!airportsOnRoute.length) continue;
   const visited = new Set();
   for (const [index, station] of stops.entries()) {
    if (!MAJOR_STATIONS.has(station) || rrIsAirport(station) || visited.has(station)) continue;
    visited.add(station);
    const destinationCities = rrMetro(S.get(station)?.city);
    for (const airport of airportsOnRoute) {
     if (airport.index <= index || times[airport.index] - times[index] > 90 || !destinationCities.includes(airport.city)) continue;
     if (!stationAirports.has(station)) stationAirports.set(station, new Set());
     stationAirports.get(station).add(airport.station);
    }
   }
  }
  rrCheckInMemo = new Map([...stationAirports].map(([station, served]) => [station, [...served].sort()]));
 }
 return rrCheckInMemo.get(name) || null;
}
/* City check-in on trains and journeys (user 2026-11-22 "shorter, use City check-in available"): shown at a station with City
   check-in when this train reaches (by stop `last`, within 90 min) one of the airports checked in there; details stay in the facility tab. */
const RR_CHECKIN_LIMIT=['From 24 hours to 90 minutes before your flight','De 24 h à 90 min avant votre vol'];
function rrCheckInHere(t,i,last=t.route.length-1){if(t.bus)return false;const air=rrCityCheckIn(t.route[i]?.[0]);if(!air)return false;
 for(let k=i+1;k<=last;k++)if(air.includes(t.route[k][0])&&timeOrdinal(t.route[k][1])-timeOrdinal(t.route[i][1])<=90)return true;return false}   /* same 90-min rule as the station's check-in */
/* ... and only while City check-in is open when the passenger is at that station (user 2026-11-22: "if train arrives at that station
   city check-in already closed ... do not show this"). City check-in keeps the station's RR Services hours. `date` is the calendar day
   the train's times count from at that stop; times past midnight (ordinal >= 1440) roll into the next day. */
function rrCheckInOpenAt(name,ord,date){const h=STATION_HOURS[rrStationTier(name)]?.['RR Services'];if(!h)return false;
 const day=(date.getUTCDay()+Math.floor(ord/1440))%7,m=((ord%1440)+1440)%1440,t=rrHoursOn(h,day);return !!t&&m>=t[0]&&m<t[1]}
function rrCheckInShown(t,i,last,date){return rrCheckInHere(t,i,last)&&rrCheckInOpenAt(t.route[i][0],stopOrdinal(t,i),date)}
/* train details: the day the current stop's time falls on, and every other stop counted from it */
function rrTrainDayBase(t){const here=rrTrainProgressIndex(t);const d=rrDay(rrLocalDayOff(t.boardRel||0));d.setUTCDate(d.getUTCDate()-Math.floor(stopOrdinal(t,Math.max(0,here))/1440));return d}
function rrCheckInHint(){return `<span class="rr-checkin-hint"><svg class="rr-checkin-icon" aria-hidden="true" focusable="false"><use href="#rr-picto-city-check-in"></use></svg><span>City check-in available</span></span>`}
function rrCheckInNote(name){const a=(rrCityCheckIn(name)||[]).map(rrAirportName),j=(xs,w)=>xs.length>1?xs.slice(0,-1).join(', ')+' '+w+' '+xs.at(-1):xs[0]||'';
 return [`Check in your bags here for flights from ${j(a.map(x=>x[0]),'and')}`,`Enregistrez vos bagages ici pour les vols au départ ${a.map(x=>/^Aéroport /.test(x[1])?'de l’aéroport '+x[1].slice(9):'de '+x[1]).join(' et ')}`]}
const RR_FAC_NOTE={'RR Services':'Tickets, travel advice and help with your journey','Police':'Run by the Federal Police','Mobility assistance':'Help getting on and off trains',
 'First Class lounge':'For First Class ticket holders','First aid':'Staffed first aid room','Pharmacy':'Medicines and toiletries','Business centre':'Desks, printing and meeting rooms','Lost property':'Items found on trains and at the station','Café':'Food and drinks','Left luggage':'Lockers and staffed bag storage'};
// Facility faults: on a given day about 7% of stations have one lift, escalator or toilet out of order (date seed,
// so everyone sees the same faults today). Shown with an amber light and the issue in the facility's panel.
const RR_FAULTS={Lift:['Out of order','The lift to the platforms is out of order. Step-free access: ask RR staff for help or use the next station.'],
 Escalator:['Out of order','The escalator is stopped for repairs. Please use the stairs or the lift.'],
 'Accessible Toilet':['Closed','The accessible toilet is closed for repairs.'],Toilet:['Closed','The toilets are closed for cleaning.']};
function rrStationFault(name){
 const h=rrHash(RR_DAY_KEY+'|fault|'+name);if(h%100>=7)return null;
 const fac=stationFacilities(name).filter(f=>RR_FAULTS[f]);if(!fac.length)return null;
 const f=fac[(h>>>8)%fac.length],back=(8+(h>>>12)%12)*60;
 return {facility:f,title:RR_FAULTS[f][0],text:RR_FAULTS[f][1],back};
}
function rrStationTier(name){return NATIONAL_HUBS.has(name)?'national':MAJOR_STATIONS.has(name)?'major':(REGIONAL_INTERCHANGES.has(name)||AIRPORT_STATIONS.has(name))?'regional':'local'}
function rrHoursOn(h,day){return day===0?h.sun:day===6?h.sat:h.wk}
function rrClock(m){return m>=1440?'24:00':rrMinutesToInput(m)}
function rrOpenStatus(h){
 const d=rrNow(),day=d.getUTCDay(),now=d.getUTCHours()*60+d.getUTCMinutes(),t=rrHoursOn(h,day);
 if(t&&t[0]===0&&t[1]>=1440)return{open:true,text:'Open 24 hours'};
 if(t&&now>=t[0]&&now<t[1])return{open:true,text:'Open now · closes '+rrClock(t[1])};
 for(let k=0;k<8;k++){const dd=(day+k)%7,tt=rrHoursOn(h,dd);if(!tt||(k===0&&now>=tt[0]))continue;
  return{open:false,text:'Closed · opens '+(k===0?'':k===1?'tomorrow ':RR_DAYS[dd].slice(0,3)+' ')+rrClock(tt[0])}}
 return{open:false,text:'Closed'};
}
function rrHoursRows(h){
 const f=t=>!t?'Closed':t[0]===0&&t[1]>=1440?'24 hours':rrClock(t[0])+'–'+rrClock(t[1]),wk=f(h.wk),sat=f(h.sat),sun=f(h.sun);
 return wk===sat&&sat===sun?[['Daily',wk]]:[['Mon–Fri',wk],['Saturday',sat],['Sunday',sun]];
}
// accessibility symbols: drawn on the accessibility plate wherever they appear - station map and facility list alike
// (owner 2026-12-17: access blue; white edge in dark theme). One set, read by the map too.
// every accessibility symbol gets a twin made once on demand: without a sign's own plate (Assistance), white artwork drawn
// in the plate's text colour, and centred - it goes on the shared accessibility plate (owner 2026-12-17)
function rrPictoGlyph(kind){
 const id=`rr-picto-${kind}-glyph`;if(document.getElementById(id))return id;
 const sym=document.getElementById(`rr-picto-${kind}`);if(!sym)return `rr-picto-${kind}`;
 const g=sym.cloneNode(true);g.id=id;
 g.querySelectorAll('path').forEach(e=>{if(/^M4,0 L36,0/.test(e.getAttribute('d')||''))e.remove()});   // the sign's own plate
 g.querySelectorAll('[fill]').forEach(e=>{if(/^#F{4}F[EF]$/i.test(e.getAttribute('fill')))e.setAttribute('fill','currentColor')});
 sym.after(g);
 // centre the artwork on the plate (owner 2026-12-17): the same size of box, moved to the artwork's measured centre
 const [,,w,h]=(sym.getAttribute('viewBox')||'0 0 32 32').split(/[ ,]+/).map(Number);
 const probe=document.createElementNS('http://www.w3.org/2000/svg','svg');probe.setAttribute('viewBox',`0 0 ${w} ${h}`);
 probe.style.cssText='position:absolute;left:-9999px;width:'+w+'px;height:'+h+'px';
 const inner=document.createElementNS('http://www.w3.org/2000/svg','g');[...g.children].forEach(c=>inner.append(c.cloneNode(true)));probe.append(inner);document.body.append(probe);
 try{const b=inner.getBBox();if(b.width&&b.height)g.setAttribute('viewBox',`${(b.x+b.width/2-w/2).toFixed(3)} ${(b.y+b.height/2-h/2).toFixed(3)} ${w} ${h}`)}catch(e){}
 probe.remove();return id}
const RR_ACCESS_KINDS=new Set(['wheelchair','accessible-toilet','mobility','help-point','changing-places']);
// the bare pictogram (a plated sign by its plate-less twin) - the station map draws its own plate round it
function rrFacilityGlyph(name){
 if(name==='RR Services')return `<svg class="fac-rr" viewBox="0 0 108 50" aria-hidden="true"><use href="#rr-service-mark"></use></svg>`;
 const kind=ICONS[name]||ICONS[facilityLabel(name)];if(!kind)return '';
 const sym=document.getElementById(`rr-picto-${kind}`),plated=RR_ACCESS_KINDS.has(kind);
 return `<svg viewBox="0 0 32 32" aria-hidden="true"><use href="#${plated?rrPictoGlyph(kind):`rr-picto-${kind}`}"></use></svg>`;
}
// the list icon: an accessibility symbol on the accessibility plate, everything else bare
function rrFacilityIcon(name){
 const g=rrFacilityGlyph(name),kind=ICONS[name]||ICONS[facilityLabel(name)];
 return g&&RR_ACCESS_KINDS.has(kind)?`<span class="plan-poi-chip is-access fac-access" aria-hidden="true">${g}</span>`:g;
}
// A facility with opening hours is a button: its dot shows open/closed now, and a tap opens the hours under its row.
function rrFacilityTile(name,hours,fault){
 if(fault)return `<button type="button" class="facility has-hours" data-fac="${name}" aria-expanded="false"><span class="fac-icon">${rrFacilityIcon(name)}<i class="fac-dot fault" aria-hidden="true"></i></span><span>${pictoLabel(name)}</span></button>`;
 if(!hours)return pictoItem(name);
 const st=rrOpenStatus(hours);
 // Keep a valid break even on browsers without a French hyphenation dictionary.
 const compactFrench=name==='City check-in'?' data-rr-fr="Enregis&shy;tre&shy;ment en ville"':'';
 return `<button type="button" class="facility has-hours" data-fac="${name}" aria-expanded="false"><span class="fac-icon">${rrFacilityIcon(name)}<i class="fac-dot${st.open?' open':''}" aria-hidden="true"></i></span><span${compactFrench}>${name}</span></button>`;
}
function rrFaultDetail(name,fault){
 return `<div class="fac-detail"><div class="fac-detail-head"><span class="fac-detail-icon">${rrFacilityIcon(name)}</span><div><strong>${pictoLabel(name)}</strong><span class="fac-status fault">${fault.title}</span></div></div><p class="fac-note">${fault.text}</p><dl class="fac-hours"><div><dt>Expected back</dt><dd>${rrClock(fault.back)}</dd></div></dl></div>`;
}
let rrFacStation=null;
function rrFacilityDetail(name,hours){
 const st=rrOpenStatus(hours);
 const ck=name==='City check-in'&&rrFacStation?rrCheckInNote(rrFacStation):null;
 return `<div class="fac-detail"><div class="fac-detail-head"><span class="fac-detail-icon">${rrFacilityIcon(name)}</span><div><strong>${name}</strong><span class="fac-status${st.open?' open':''}">${st.text}</span></div></div>${ck?`<p class="fac-note" data-rr-fr="${ck[1]}">${ck[0]}</p><p class="fac-note fac-checkin-limit" data-rr-fr="${RR_CHECKIN_LIMIT[1]}">${RR_CHECKIN_LIMIT[0]}</p>`:RR_FAC_NOTE[name]?`<p class="fac-note">${RR_FAC_NOTE[name]}</p>`:''}<dl class="fac-hours">${rrHoursRows(hours).map(([d,t])=>`<div><dt>${d}</dt><dd>${t}</dd></div>`).join('')}</dl></div>`;
}
function rrWireFacilityHours(root,hoursOf,faultOf){
 root.querySelectorAll('.facility.has-hours').forEach(btn=>btn.addEventListener('click',()=>{
  const grid=btn.parentElement,open=btn.getAttribute('aria-expanded')==='true';
  grid.querySelectorAll('.fac-detail').forEach(x=>x.remove());grid.querySelectorAll('.has-hours').forEach(b=>b.setAttribute('aria-expanded','false'));
  if(open)return;
  const tiles=[...grid.children],row=tiles.filter(t=>t.offsetTop===btn.offsetTop),last=row[row.length-1];
  const f=btn.dataset.fac,fault=faultOf?.(f);
  last.insertAdjacentHTML('afterend',fault?rrFaultDetail(f,fault):rrFacilityDetail(f,hoursOf(f)));btn.setAttribute('aria-expanded','true');
 }));
}
function pictoLabel(name){return ({'Accessible Toilet':'Accessible toilet','Changing Places':'Changing places','Baby Changing':'Baby changing','Reserved Seats':'Reserved seats','Quiet Zone':'Quiet zone','First Class':'First class','Premium Class':'Premium class'})[name]||name}
function pictoItem(name){
 const kind=ICONS[name]||ICONS[facilityLabel(name)];if(!kind)return '';
 const label=pictoLabel(name);
 return `<div class="facility" title="${label}"><span class="fac-icon">${rrFacilityIcon(name)}</span><span>${label}</span></div>`;   // the icon slot every facility row has
}
// no 'Accessible' at stations (owner 2026-12-17: "accessible is not a facility"); step-free access shows per platform and lift
const STATION_CORE=['Information','Assistance','Defibrillator (AED)','Ticket machines','Accessible Toilet','Toilet','Lift','Escalator'];   // no Seating (user 2026-11-22: "remove seating from facilities")
const STATION_AMENITIES={   // no Wi-Fi at stations (owner 2026-12-17: "do not show wifi as facilities"); on-board Wi-Fi stays a train feature
 national:['Café','Restaurant','Pharmacy','Business centre','Post office','Left luggage','Cycle parking','Car park','Drop-off','Baby Changing','Baby feeding room','Changing Places','Family room','Water fountain','Pet water point','Animal relief area','Photo booth'],
 major:['Café','Restaurant','Pharmacy','Left luggage','Cycle parking','Car park','Drop-off','Baby Changing','Baby feeding room','Changing Places','Family room','Water fountain','Pet water point','Animal relief area','Photo booth'],
 regional:['Café','Left luggage','Drop-off','Baby Changing','Water fountain'],
 local:['Café']
};
function stationFacilities(name){
 const airport=AIRPORT_STATIONS.has(name);
 // The PDF defines major stations; a generic "Central" suffix is not proof
 // of major status (e.g. Medway Central is a smaller station on this map).
 const tier=rrStationTier(name);
 const items=[...STATION_CORE,...STATION_AMENITIES[tier]];
 if(airport)for(const item of ['Left luggage','Baby Changing'])items.push(item);   // an airport is a connection, not a facility (user 2026-11-21)
 return [...new Set(items)];
}
function trainFacilities(train){
 const items=[...new Set(train.fac.map(facilityLabel))];
 if(items.includes('Accessible')&&items.includes('Toilet')&&!items.includes('Accessible Toilet'))items.push('Accessible Toilet');
 return items;
}
// Services calling at a station: one row per RR service or independent operator.
function rrStationServices(name){
 const services=new Map(),operators=new Map();
 const order=['Max','VIA','InterCity','Nightline','Regio'];
 for(const train of TRAINS){
  if(!train.route.some(([station])=>station===name))continue;
  const operator=rrOpenAccessCode(train);
  if(operator){
   operators.set(operator,train);
   continue;
  }
  const {type,network=''}=train,key=type+'|'+network;
  if(!services.has(key))services.set(key,{type,network,badges:new Map()});
  if(type==='Regio'||type==='Local'){
   const badges=services.get(key).badges,label=rrTrainLabel(train);
   if(!badges.has(label))badges.set(label,train);
  }
 }
 const rr=[...services.values()].sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
 const independent=[...operators].sort(([a],[b])=>RR_OPEN_ACCESS.get(a).localeCompare(RR_OPEN_ACCESS.get(b)))
  .map(([,train])=>({type:'OpenAccess',train}));
 return [...rr,...independent];
}
// Station services grouped by kind of transport, as the timetable filter (user 2026-11-20: "categorize services ... in the future
// i add local transport like underground": a new kind is one more entry here). Every network with lines opens as a drop-down
// of its line badges; a Local network's name opens its network page (the rest of the row opens the drop-down; user 2026-11-20:
// a separate Network details link was redundant).
const RR_SERVICE_GROUPS=[['Mainline',['Max','VIA','InterCity','Nightline','OpenAccess']],['Regio',['Regio']],['Local',['Local']]];
function rrServiceRow(s){
 const identity=s.train?rrOpenAccessIdentity(s.train):rrServiceLabel(s.type,s.network);
 const name=`<span class="station-svc-name">${identity}</span>`;
 if(!s.badges?.size)return `<div class="station-svc"><div class="station-svc-row">${name}</div></div>`;
 const lines=[...s.badges.entries()].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true})).map(([,t])=>`<button type="button" class="route-link" data-route-type="${t.type}" data-route-net="${t.network}" data-route-line="${t.line}" title="Route details">${rrBadge(t)}</button>`).join('');
 const head=s.type==='Local'&&s.network?`<button type="button" class="station-svc-name station-svc-link rr-system-link" data-system="${s.network}" data-type="${s.type}" title="Network details">${rrServiceLabel(s.type,s.network)}</button>`:name;
 return `<details class="station-svc"><summary>${head}${RR_DISCLOSURE_CHEVRON}</summary><div class="station-svc-lines">${lines}</div></details>`}
// Connections to local transport (GIS station_connections, exported as STATIONS[].conn = [[mode, name, detail]]; user 2026-11-21):
// pictograms from the user's set; a metro / underground / urban rail system shows the underground pictogram (user 2026-11-22),
// or its own logo once the user provides one (RR_METRO_LOGOS: system name -> symbol id). An airport shows its official name and IATA code
// (user 2026-11-21: "official name of airport + (3-letter IATA code)"; Airport_names_for_approval.csv in the GIS folder).
const RR_CONN_FR=new Map(STATIONS.flatMap(x=>(x.conn||[]).filter(c=>c[3]).map(c=>[c[1],c[3]])));   // English name -> French (English names first; user 2026-11-21)
const RR_CONN_PICTO={airport:'airport',tram:'tram',bus:'bus',coach:'coach',ferry:'ferry',taxi:'taxi'},RR_METRO_LOGOS={};
function rrConnRow([mode,name,detail,translated],station){
 const id=mode==='metro'?RR_METRO_LOGOS[name]||'underground':RR_CONN_PICTO[mode],air=mode==='airport';   // airport: official name (IATA code in detail)
 // an onward row wears the primary sign plate, as the connection does on the station map (owner 2026-12-17, DESIGN_SYSTEM.md)
 const icon=`<span class="station-conn-icon${id?' plan-poi-chip':''}" aria-hidden="true">${id?`<svg viewBox="0 0 32 32"><use href="#rr-picto-${id}"></use></svg>`:''}</span>`;
 return `<div class="station-svc station-conn" data-mode="${mode}"><div class="station-conn-row">${icon}<span class="station-svc-name"><span${air&&translated?` data-rr-fr="${translated}"`:""}>${name}</span>${air&&detail?` (${detail})`:''}</span>${detail&&!air?`<span class="station-conn-detail">${detail}</span>`:''}</div></div>`}
// Station opening hours (user 2026-11-22: "add station operating hours. are stations supposed to be 24 hours?" - no: most close
// overnight, as London's termini do 01:00-04:30; a hub with trains through the night stays open). From the station's own trains: it
// opens 30 min before the first train after its longest quiet spell and closes 15 min after the last one before it; with no quiet
// spell of 3 h or more it is open 24 hours.
// Each station's call minutes, indexed once over TRAINS (fixed after load) rather than scanning every train per station.
let rrStationMinutes=null;
function rrStationHours(name){
 if(!rrStationMinutes){rrStationMinutes=new Map();for(const t of TRAINS)for(const r of t.route){let s=rrStationMinutes.get(r[0]);if(!s)rrStationMinutes.set(r[0],s=new Set());s.add(timeOrdinal(r[1])%1440)}}
 const m=[...(rrStationMinutes.get(name)||[])].sort((a,b)=>a-b);
 if(!m.length)return null;let gap=-1,at=0;
 for(let i=0;i<m.length;i++){const g=((m[(i+1)%m.length]-m[i])+1440)%1440||1440;if(g>gap){gap=g;at=i}}
 if(gap<180)return {allDay:true};
 const hm=x=>{x=((x%1440)+1440)%1440;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0')};
 return {open:hm(m[(at+1)%m.length]-30),close:hm(m[at]+15)}}
// a daily time (first / last train, opening hours), without a day mark
function rrDailyTime(x){return `<span class="time-value"><span class="time-primary">${rrMinutesToInput(timeOrdinal(x))}</span></span>`}
// first and last of a set of daily times: the first after the longest quiet spell, the last before it
function rrFirstLast(times){const m=[...new Set(times.map(x=>timeOrdinal(x)%1440))].sort((a,b)=>a-b);let gap=-1,at=0;
 for(let i=0;i<m.length;i++){const g=((m[(i+1)%m.length]-m[i])+1440)%1440||1440;if(g>gap){gap=g;at=i}}
 const hm=x=>String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');return [hm(m[(at+1)%m.length]),hm(m[at])]}
// opening hours as one line under the station's name, with a clock (user 2026-11-22: "think of a better way to show this")
function rrStationHoursLine(name){const h=rrStationHours(name);if(!h)return '';
 return `<div class="station-hours"><svg class="rr-action-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-clock"></use></svg><span>${h.allDay?'Open 24 hours':`Open ${rrDailyTime(h.open)} – ${rrDailyTime(h.close)}`}</span></div>`}
function rrServicesCard(svc,station){
 const groups=RR_SERVICE_GROUPS.map(([g,types])=>[g,svc.filter(x=>types.includes(x.type))]);
 for(const x of svc)if(!RR_SERVICE_GROUPS.some(([,types])=>types.includes(x.type))){let g=groups.find(([k])=>k===x.type);if(!g)groups.push(g=[x.type,[]]);g[1].push(x)}   // a kind not listed yet still shows, under its own name
 return `<section class="rr-card"><h3 class="rr-card-title">Services</h3>${groups.filter(([,l])=>l.length).map(([g,l])=>`<h4 class="rr-card-sub station-svc-group">${g}</h4><div class="station-services${g==='Mainline'?' station-mainline-services':''}">${l.map(rrServiceRow).join('')}</div>`).join('')}</section>`}
// Onward travel (user 2026-11-23: its own section, not "Local transport", which clashes with RR Local): metro, buses, coaches,
// taxis, ferries, airport, cruise terminal - not RR services, so a card of its own after Services (FR "Correspondances")
function rrOnwardGroup(station){const metro=rrTubeRow(station),c=(S.get(station)?.conn||[]).filter(x=>!metro||x[0]!=='metro');if(!c.length&&!metro)return '';
 return `<h4 class="rr-card-sub station-onward-sub" data-rr-fr="Correspondances">Onward travel</h4><div class="station-services station-onward">${metro}${c.map(x=>rrConnRow(x,station)).join('')}</div>`}
// Facility groups (owner 2026-12-17 "recategorize facilities to make it make sense, including onward travel, learn from
// db.info"): db.info sorts a station by what a passenger is doing - local transport, step-free, service, ways, amenities,
// cycle, car. Here, in that spirit: onward travel first (the card's first group), then tickets and information, access and
// assistance (lifts, escalators and everything step-free), safety, amenities, food and shops, cycles and cars. Each facility
// sits in one group; one not listed falls into Amenities.
const RR_FAC_GROUPS=[
 ['Tickets and information','Billets et information',['RR Services','Information','Assistance','Mobility assistance','Ticket machines','City check-in','First Class lounge','Lost property']],   // assistance is a help desk, like information (owner 2026-12-17)
 ['Accessibility','Accessibilité',['Lift','Escalator','Accessible Toilet','Changing Places']],
 ['Safety','Sécurité',['Police','First aid','Defibrillator (AED)']],
 ['Amenities','Commodités',['Toilet','Left luggage','Baby Changing','Baby feeding room','Family room','Water fountain','Pet water point','Animal relief area','Photo booth','Business centre','Post office']],
 ['Food and shops','Restauration et commerces',['Café','Restaurant','Pharmacy']],
 ['Cycles and cars','Vélos et voitures',['Cycle parking','Car park','Drop-off']]];
function rrFacilityGroups(list){const out=RR_FAC_GROUPS.map(([en,fr,m])=>[en,fr,m.filter(f=>list.includes(f))]);   // in the group's own order
 const amen=out.find(g=>g[0]==='Amenities');for(const f of list)if(!RR_FAC_GROUPS.some(g=>g[2].includes(f)))amen[2].push(f);
 return out.filter(g=>g[2].length)}
// Give each station one position and each consecutive pair one connection.
// A station shared by several runs belongs to the longest run that reaches it.
function rrLocalRouteLayout(runs, stations){
 const [main,...branches]=[...runs].sort((a,b)=>b.length-a.length);
 const mainStops=new Set(main);
 const overlap=new Map(branches.map(run=>[run,run.filter(name=>mainStops.has(name)).length]));
 // Keep branches that rejoin the main run sooner next to it.
 branches.sort((a,b)=>overlap.get(b)-overlap.get(a));
 const orderedRuns=[main,...branches];
 const outgoing=new Map(stations.map(name=>[name,new Set()]));
 const incoming=new Map(stations.map(name=>[name,0]));
 const rank=new Map(stations.map(name=>[name,0]));
 for(const run of orderedRuns){
  for(let i=1;i<run.length;i++){
   const next=outgoing.get(run[i-1]);
   if(next.has(run[i]))continue;
   next.add(run[i]);
   incoming.set(run[i],incoming.get(run[i])+1);
  }
 }
 // Order a narrow diagram by branch, while keeping every join below its approaches.
 const preferred=new Map(stations.map((name,i)=>[name,i]));
 const ready=stations.filter(name=>!incoming.get(name));
 const order=[];
 while(ready.length){
  ready.sort((a,b)=>preferred.get(a)-preferred.get(b));
  const name=ready.shift();
  order.push(name);
  for(const next of outgoing.get(name)){
   rank.set(next,Math.max(rank.get(next),rank.get(name)+1));
   incoming.set(next,incoming.get(next)-1);
   if(incoming.get(next)===0)ready.push(next);
  }
 }
 if(order.length!==stations.length)return null;
 const row=new Map(order.map((name,i)=>[name,i]));
 const columns=new Map();
 const occupied=[];
 const remaining=new Map([...outgoing].map(([name,next])=>[name,new Set(next)]));
 const connections=[];
 for(const run of orderedRuns){
  for(let start=0;start<run.length-1;){
   if(!remaining.get(run[start]).has(run[start+1])){
    start++;
    continue;
   }
   let end=start+1;
   while(end<run.length-1&&!columns.has(run[end])&&remaining.get(run[end]).has(run[end+1]))end++;
   const prefix=run.slice(start,end);
   if(start===0&&!columns.has(run[start])&&columns.has(run[end])&&prefix.every(name=>outgoing.get(name).size===1)){
    // Line up the approach to a join without a long gap above the connecting stop.
    const join=rank.get(run[end]);
    prefix.forEach((name,i)=>rank.set(name,join-prefix.length+i));
   }
   const span=[row.get(run[start]),row.get(run[end]),rank.get(run[start]),rank.get(run[end])];
   // A column can be used again below a completed branch, in either layout.
   const overlaps=([a,b,c,d])=>(a<=span[1]&&b>=span[0])||(c<=span[3]&&d>=span[2]);
   let column=occupied.findIndex(spans=>!spans.some(overlaps));
   if(column===-1)column=occupied.push([])-1;
   occupied[column].push(span);
   for(let i=start;i<=end;i++){
    const name=run[i];
    if(!columns.has(name))columns.set(name,column);
    if(i===end)break;
    const next=run[i+1];
    connections.push({from:name,to:next,column});
    remaining.get(name).delete(next);
   }
   start=end;
  }
 }
 const usedInRow=new Map(order.map(name=>[rank.get(name),new Set()]));
 for(const name of order)usedInRow.get(rank.get(name)).add(columns.get(name));
 for(const connection of connections){
  for(let i=rank.get(connection.from)+1;i<rank.get(connection.to);i++)usedInRow.get(i)?.add(connection.column);
 }
 const spans=new Map(order.map(name=>{
  const column=columns.get(name);
  const next=[...usedInRow.get(rank.get(name))].filter(value=>value>column);
  return [name,Math.min(occupied.length,...next)-column];
 }));
 return {order,rank,columns,spans,connections,columnCount:occupied.length};
}

const rrLocalRouteObserver=new ResizeObserver(entries=>{
 for(const {target} of entries){
  if(target.isConnected)rrDrawLocalRoute(target);
  else rrLocalRouteObserver.unobserve(target);
 }
});
function rrLocalRouteMarkup(layout, from){
 const {order,rank,columns,spans,columnCount}=layout;
 const rows=order.map((name,i)=>`<div class="local-route-stop${name===from?' is-here':''}" style="--branch-column:${columns.get(name)};--wide-row:${rank.get(name)+1};--wide-span:${spans.get(name)};--stack-row:${i+1}"><span class="local-route-mark" aria-hidden="true"></span><button type="button" class="route-stn" data-station="${name}">${rrWrapStationName(name)}</button></div>`).join('');
 return `<div class="local-route-diagram" data-columns="${columnCount}" style="--branch-columns:${columnCount}"><svg class="local-route-rail" aria-hidden="true" focusable="false"></svg>${rows}</div>`;
}
function rrDrawLocalRoute(chart){
 if(!chart.clientWidth)return;
 const css=getComputedStyle(chart);
 const wide=css.getPropertyValue('--branch-layout').trim()==='columns';
 const {left,top,width}=chart.getBoundingClientRect();
 const {columns,connections,columnCount}=chart.routeLayout;
 const inset=parseFloat(css.getPropertyValue('--branch-inset'));
 const step=parseFloat(css.getPropertyValue('--branch-step'));
 const columnX=column=>inset+column*(wide?width/columnCount:step);
 const stops=new Map([...chart.querySelectorAll('.local-route-stop')].map(stop=>{
  const name=stop.querySelector('.route-stn').dataset.station;
  const box=stop.getBoundingClientRect();
  const marker=stop.firstElementChild.getBoundingClientRect();
  return [name,{x:marker.left+marker.width/2-left,y:marker.top+marker.height/2-top,
                top:box.top-top,bottom:box.bottom-top,column:columns.get(name)}];
 }));
 const path=[];
 for(const {from,to,column} of connections){
  const a=stops.get(from),b=stops.get(to),x=columnX(column);
  path.push(`M${a.x},${a.y}`);
  // Put the bends between rows so rails never run behind a station name.
  if(a.column!==column){
   const y=a.bottom+1;
   path.push(`V${y} Q${a.x},${y+2} ${a.x+Math.sign(x-a.x)*3},${y+2} H${x-Math.sign(x-a.x)*3} Q${x},${y+2} ${x},${y+4}`);
  }
  if(b.column!==column){
   const y=b.top-1;
   path.push(`V${y-4} Q${x},${y-2} ${x+Math.sign(b.x-x)*3},${y-2} H${b.x-Math.sign(b.x-x)*3} Q${b.x},${y-2} ${b.x},${y}`);
  }
  path.push(`V${b.y}`);
 }
 chart.firstElementChild.replaceChildren(se('path',{d:path.join(' ')}));
}

function rrLocalFirstLast(trains,from){
 const origins=new Map();
 const at=trains.some(t=>t.route.slice(0,-1).some(([name])=>name===from))?from:null;
 for(const train of trains){
  const stop=at?train.route.find(([name],i)=>name===at&&i<train.route.length-1):train.route[0];
  if(!stop)continue;
  const [origin,time]=stop;
  if(!origins.has(origin))origins.set(origin,{direction:train.dir,destinations:new Map()});
  const group=origins.get(origin);
  group.direction=Math.min(group.direction,train.dir);
  const destinations=group.destinations;
  if(!destinations.has(train.dest))destinations.set(train.dest,new Map());
  const patterns=destinations.get(train.dest);
  const fast=Boolean(train.fast);
  if(!patterns.has(fast))patterns.set(fast,{train,times:[]});
  patterns.get(fast).times.push(time);
 }
 if(!origins.size)return '';
 const collator=new Intl.Collator(document.documentElement.lang||'en');
 const sections=[...origins].sort(([a,x],[b,y])=>x.direction-y.direction||collator.compare(a,b)).map(([origin,{destinations}])=>{
  const rows=[...destinations].sort(([a],[b])=>collator.compare(a,b)).map(([name,patterns])=>
   [...patterns].sort(([a],[b])=>Number(a)-Number(b)).map(([fast,{train,times}],i)=>{
    const [first,last]=rrFirstLast(times);
    const heading=`<span class="rr-firstlast-destination"><span>${rrWrapStationName(name)}</span>${fast?rrFastTag(train):''}</span>`;
    return `<tr class="route-firstlast${i?' fl-variant':''}"><th scope="row">${heading}</th><td>${rrDailyTime(first)}</td><td>${rrDailyTime(last)}</td></tr>`;
   }).join('')
  ).join('');
  const heading=at?'':`<tr class="fl-origin"><th colspan="3" scope="rowgroup">From ${origin}</th></tr>`;
  return `<tbody>${heading}${rows}</tbody>`;
 }).join('');
 return `<section class="rr-card"><h3 class="rr-card-title">First and last trains${at?` from ${at}`:''}</h3><table class="rr-firstlast"><thead><tr><th scope="col">Towards</th><th scope="col" data-rr-fr="Premier">First</th><th scope="col" data-rr-fr="Dernier">Last</th></tr></thead>${sections}</table></section>`;
}

/* Route details: one Regio or Local line on one network. Next departures from the station you came from (3 each way),
   and a line diagram of the whole route with one lane per stopping pattern (RS stops everywhere, RX only at its stops). */
function fillRouteInfo(type,net,line,from=currentStation){rrLocalSystem=null;rrFocusSystem=null;
 // Lanes: RX and RS for a Regio line; every branch of a Local letter line (A1, A2…); otherwise the line itself.
 // (Havenbolme S-lines are separate lines, not branches.)
 const branchOf=l=>String(l).replace(/\d+/g,''),branched=type==='Local',sLines=net===rrReviewNames.city('Havenbolme');
 // (a Havenbolme S-line is a line of its own, but may branch like any other)
 const trains=TRAINS.filter(t=>t.type===type&&t.network===net&&(branched&&!sLines?branchOf(t.line)===branchOf(line):t.line===line));if(!trains.length)return;
 if(trains.some(t=>t.ring))return rrRingRoute(type,net,line,from);
 const branches=branched?rrLocalBranches(trains):[],branchKey=new Map();
 for(const t of trains){const st=t.route.map(r=>r[0]),i=branches.findIndex(b=>st.every(n=>b.route.some(r=>r[0]===n)));branchKey.set(t,'b'+Math.max(i,0))}
 const keyOf=t=>type==='Regio'?t.pattern:branched?branchKey.get(t):t.line;
 let lanes=type==='Regio'?['AX','RX','RS'].filter(p=>trains.some(t=>t.pattern===p)):[...new Set(trains.map(keyOf))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const dir1=k=>branched?branches[+k.slice(1)]:trains.filter(t=>keyOf(t)===k&&t.route?.length)
   .sort((a,b)=>Number(b.dir===1)-Number(a.dir===1)||b.route.length-a.route.length)[0];
 lanes=lanes.filter(k=>dir1(k));if(!lanes.length)return;
 const runs=Object.fromEntries(lanes.map(k=>[k,dir1(k).route.map(r=>r[0])])),stopsOf=Object.fromEntries(lanes.map(k=>[k,new Set(runs[k])]));
 // one station list for all lanes: the longest lane, then each other lane's own stations where they belong;
 // a branch stored the other way round is turned to face the same way first
 const all=[...runs[[...lanes].sort((a,b)=>runs[b].length-runs[a].length)[0]]];
 for(const k of lanes){const ix=runs[k].map(n=>all.indexOf(n)).filter(i=>i>=0);if(ix.length>1&&ix[0]>ix[ix.length-1])runs[k]=[...runs[k]].reverse()}
 for(const k of lanes){let cur=-1,pending=[];
  for(const n of runs[k]){const at=all.indexOf(n);
   if(at<0){pending.push(n);continue}
   if(pending.length){all.splice(cur<0?at:cur+1,0,...pending);pending=[]}
   cur=all.indexOf(n)}
  if(pending.length)all.splice(cur+1,0,...pending)}
 const sample=Object.fromEntries(lanes.map(k=>[k,trains.find(t=>keyOf(t)===k)]));
 const span=Object.fromEntries(lanes.map(k=>{const ix=runs[k].map(n=>all.indexOf(n));return [k,[Math.min(...ix),Math.max(...ix)]]}));
 rrDetailsHeading('Route details','rr-ui-more');$('focusRoute').hidden=false;
 let deps='';
 if(all.includes(from)){
  const up=upcoming(from).filter(t=>trains.includes(t)||(t.type===type&&t.network===net&&lanes.includes(keyOf(t))&&(type!=='Regio'||t.line===line))),groups=new Map();
  for(const t of up){if(!groups.has(t.dest))groups.set(t.dest,[]);if(groups.get(t.dest).length<3)groups.get(t.dest).push(t)}
  deps=`<section class="rr-card"><h3 class="rr-card-title">Next departures from ${from}</h3>${[...groups].map(([dest,list])=>`<div class="route-dir"><div class="rr-card-sub">Towards ${rrStnText(dest)}</div>${list.map(t=>`<button type="button" class="route-dep" data-train="${t.id}"><span class="route-dep-time">${stopTimeMarkup(t,t.hereIndex,null)}</span>${rrBadge(t)}<span class="route-dep-main"><span class="route-dep-dest">${t.dest}</span><span class="route-dep-status">${statusTag(rrBoardStatus(t,false))}${rrRoadAt(t)?rrRoadIcon():''}</span></span><span class="route-dep-plat" title="Platform">${rrBoardPlatform(t,from)}</span></button>`).join('')}</div>`).join('')||'<div class="rr-card-sub">No more departures today.</div>'}</section>`;
 }
 const many=lanes.length>1;
 const localLayout=branched&&many?rrLocalRouteLayout(Object.values(runs),all):null;
 const rows=localLayout?'':all.map((n,i)=>`<div class="route-row${n===from?' is-here':''}${many&&lanes.every(k=>stopsOf[k].has(n))?' all-stop':''}">${lanes.map(k=>{const [a,b]=span[k];return `<span class="route-lane lane-${k}${stopsOf[k].has(n)?' stops':''}${i<a||i>b?' off':''}${i===a?' first':''}${i===b?' last':''}"></span>`}).join('')}<button type="button" class="route-stn" data-station="${n}">${rrWrapStationName(n)}</button></div>`).join('');
 // RX and RS (user's choice 2026-11-20): one line, as on most line maps - where RX (and RS) stop: a big ring and the name in bold;
 // where only RS stops: a small dot and a plain name; the key names the stopping patterns by badge, without the route number. Same marks as the map (ring = RX stop, small dot = RS only).
 const pattern=type==='Regio'&&many&&stopsOf.RX&&stopsOf.RS;
 const pRows=pattern?all.map((n,i)=>{const major=stopsOf.RX.has(n);return `<div class="rp-row${n===from?' is-here':''}${i===0?' is-first':''}${i===all.length-1?' is-last':''}${major?' rp-major':''}"><span class="rp-line" aria-hidden="true"></span><button type="button" class="route-stn" data-station="${n}">${rrWrapStationName(n)}</button></div>`}).join(''):'';
 const pKey=pattern?`<div class="route-legend rp-key"><span><span class="rp-key-mark rp-key-major" aria-hidden="true"></span>${rrBadge({...sample.RX,label:'RX'})}${rrBadge({...sample.RS,label:'RS'})}</span><span><span class="rp-key-mark" aria-hidden="true"></span>${rrBadge({...sample.RS,label:'RS'})}<span>only</span></span></div>`:'';
 // termini: the two ends of the line, each listing its terminus (one per branch when the line branches there)
 const inner=new Set(lanes.flatMap(k=>runs[k].slice(1,-1)));
 const ends=[0,1].map(side=>{const e=[...new Set(lanes.map(k=>side?runs[k][runs[k].length-1]:runs[k][0]))],outer=e.filter(n=>!inner.has(n));return outer.length?outer:e});
 const legend=type==='Regio'&&many?`<div class="route-legend">${lanes.map(k=>`<span>${rrBadge(sample[k])} ${k==='RS'?'all stations':'main stations only'}</span>`).join('')}<span class="route-legend-map"><span class="map-key-rx" aria-hidden="true"></span>RX stop<span class="map-key-rs" aria-hidden="true"></span>RS only</span></div>`
  :'';
 const firstLast=type==='Local'?rrLocalFirstLast(trains,from):'';
 detail.innerHTML=`<div class="train-hero route-hero" data-route="${type}|${net}|${line}"><div class="route-badges">${(type==='Regio'?lanes:[lanes[0]]).map(k=>rrBadge(sample[k])).join('')}</div><div class="route-op">${rrSystemLink(type,net,sample[lanes[0]])}</div>${rrLineEnds(ends[0],ends[1],rrTrainCss(sample[lanes[0]]),true)}</div>${deps}${firstLast}<section class="rr-card" style="--route:${rrTrainCss(sample[lanes[0]])}"><h3 class="rr-card-title">Route</h3>${pattern?`${pKey}<div class="route-pattern" style="--route:${rrTrainCss(sample[lanes[0]])}">${pRows}</div>`:localLayout?rrLocalRouteMarkup(localLayout,from):`${legend}<div class="route-diagram" style="--route:${rrTrainCss(sample[lanes[0]])};--lanes:${lanes.length}">${rows}</div>`}</section>`;
 detail.querySelectorAll('.route-dep').forEach(b=>b.addEventListener('click',()=>{const row=upcoming(from).find(t=>t.id===b.dataset.train);if(row){setCurrentStation(from);chooseTrain(row)}}));
 detail.querySelectorAll('.route-stn').forEach(b=>b.addEventListener('click',()=>{setCurrentStation(b.dataset.station);fillStationInfo(b.dataset.station)}));
 if(localLayout){
  const chart=detail.querySelector('.local-route-diagram');
  chart.routeLayout=localLayout;
  rrLocalRouteObserver.disconnect();
  rrLocalRouteObserver.observe(chart);
 }
 // the map shows the whole line: every branch, in the line colour; RS-only stops get a small dot, RX stops a ring
 const full=lanes.map(dir1).sort((a,b)=>b.route.length-a.route.length)[0];
 selectedJourney=null;selectedLegPaths=[];selectedTrain=null;manualTrace=false;routeColor=rrMapColor(full);routeOutline=lanes.every(k=>rrOutline(dir1(k)));
 if(branched&&many){
  const paths=lanes.map(k=>getTrainPath(dir1(k)));
  selectedLegPaths=paths.map(path=>({path,color:routeColor}));selectedPath=selectedLegPaths.flatMap(leg=>leg.path)}
 else selectedPath=getTrainPath(full);
 selectedNames=all;selectedRouteLine=full;rrRouteEnds={line:full,names:ends.flat()};
 rrRouteMinor=type==='Regio'&&stopsOf.RX&&stopsOf.RS?new Set(runs.RS.filter(n=>!stopsOf.RX.has(n))):new Set();
 drawBoard();drawRoute();drawMap();
 detail.scrollTop=0;app.classList.add('detail-open');requestAnimationFrame(()=>{resize();focusRoute()});rrSyncHash();
}
/* A ring line's route details (user 2026-11-20): the trains go all the way round, so the page shows the ring as a loop - the
   stations in clockwise order (from the station you came from), a return track closing the loop, clockwise down the list and
   anticlockwise up it - and the next departures each way round. */
function rrRingRoute(type,net,line,from=currentStation){
 const ofRing=t=>t.ring&&t.type===type&&t.network===net&&(net===rrReviewNames.city('Havenbolme')||String(t.line)===String(line)||t.label===line);   // this ring only (Marenia: R1160 among other lines)
 const trains=TRAINS.filter(ofRing);if(!trains.length)return;
 const cw=trains.filter(t=>t.ring==='cw').sort((a,b)=>b.route.length-a.route.length)[0]||trains[0];
 const loop=cw.route.map(r=>r[0]);if(loop.length>1&&loop[0]===loop.at(-1))loop.pop();
 const k=loop.indexOf(from),order=k>0?loop.slice(k).concat(loop.slice(0,k)):loop;
 const ccw=trains.find(t=>t.ring==='ccw'),badges=net===rrReviewNames.city('Havenbolme')&&ccw?rrBadge(cw)+rrBadge(ccw):rrBadge(cw);
 rrDetailsHeading('Route details','rr-ui-more');$('focusRoute').hidden=false;
 let deps='';
 if(order.includes(from)){const up=upcoming(from).filter(ofRing),g=new Map();
  for(const t of up){if(!g.has(t.ring))g.set(t.ring,[]);if(g.get(t.ring).length<3)g.get(t.ring).push(t)}
  deps=`<section class="rr-card"><h3 class="rr-card-title">Next departures from ${from}</h3>${['cw','ccw'].filter(w=>g.has(w)).map(w=>`<div class="route-dir"><div class="rr-card-sub ring-dir">${rrRingIcon({ring:w})}<span>${rrRingName(w)}</span></div>${g.get(w).map(t=>`<button type="button" class="route-dep" data-train="${t.id}"><span class="route-dep-time">${stopTimeMarkup(t,t.hereIndex,null)}</span>${rrBadge(t)}<span class="route-dep-main"><span class="route-dep-dest">via ${(rrVia(t,false).map(rrStnText).join('\u00a0· '))||rrStnText(t.dest)}</span><span class="route-dep-status">${statusTag(rrBoardStatus(t,false))}${rrRoadAt(t)?rrRoadIcon():''}</span></span><span class="route-dep-plat" title="Platform">${rrBoardPlatform(t,from)}</span></button>`).join('')}</div>`).join('')||'<div class="rr-card-sub">No more departures today.</div>'}</section>`}
 // the ring as a long oval (user 2026-11-20): stations evenly down both sides - clockwise down the right side from the station
 // you came from, then up the left
 const h=Math.ceil(order.length/2),right=order.slice(0,h),left=order.slice(h).reverse();
 const cell=(n,side)=>n?`<button type="button" class="route-stn ro-${side}${n===from?' is-here':''}" data-station="${n}">${rrWrapStationName(n)}</button>`:'<span></span>';
 const mark=(n,side)=>n?`<span class="ro-mark ro-mark-${side}${n===from?' is-here':''}" aria-hidden="true"></span>`:'';
 const rows=right.map((n,i)=>`<div class="ro-row">${cell(left[i],'l')}<span class="ro-mid">${mark(left[i],'l')}${mark(n,'r')}</span>${cell(n,'r')}</div>`).join('');
 detail.innerHTML=`<div class="train-hero route-hero" data-route="${type}|${net}|${line}"><div class="route-badges">${badges}</div><div class="route-op">${rrSystemLink(type,net,cw)}</div><div class="ring-facts">Ring line</div></div>${deps}<section class="rr-card" style="--route:${rrTrainCss(cw)}"><h3 class="rr-card-title">Route</h3><div class="ring-oval" style="--route:${rrTrainCss(cw)}" role="group" aria-label="Ring line: clockwise down the right side, anticlockwise up it">${rows}</div></section>`;
 detail.querySelectorAll('.route-dep').forEach(b=>b.addEventListener('click',()=>{const row=upcoming(from).find(t=>t.id===b.dataset.train);if(row){setCurrentStation(from);chooseTrain(row)}}));
 detail.querySelectorAll('.route-stn').forEach(b=>b.addEventListener('click',()=>{setCurrentStation(b.dataset.station);fillStationInfo(b.dataset.station)}));
 selectedJourney=null;selectedLegPaths=[];selectedTrain=null;manualTrace=false;routeColor=rrMapColor(cw);routeOutline=rrOutline(cw);
 selectedPath=getTrainPath(cw);selectedNames=order;selectedRouteLine=cw;rrRouteMinor=new Set();
 drawBoard();drawRoute();drawMap();
 detail.scrollTop=0;app.classList.add('detail-open');requestAnimationFrame(()=>{resize();focusRoute()});rrSyncHash();
}
function rrBackToTrainMarkup(train){return `<button type="button" class="back-to-train" id="backToTrain" aria-label="Back to train ${rrTrainLabel(train)}"><span aria-hidden="true"><svg class="rr-arrow-icon rr-chevron-back" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></span><span>Back to</span>${rrBadge(train)}</button>`}
function rrBackToJourneyMarkup(){return `<button type="button" class="back-to-train" id="backToJourney"><span aria-hidden="true"><svg class="rr-arrow-icon rr-chevron-back" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></span><span>Back to journey</span></button>`}
// back to a journey as it was left: chosen, its legs' stops open or shut, its scroll places
function rrReturnToJourney(ret){
 viewMode='journeys';updateBoardTabs();chooseJourney(ret.journey);
 detail.querySelectorAll('.jt-calls-toggle').forEach((b,i)=>{if(ret.calls?.[i])b.click()});
 if(ret.scroll!=null)detail.scrollTop=ret.scroll;if(ret.boardScroll!=null)board.scrollTop=ret.boardScroll;
 rrSyncHash()}
function fillStationInfo(name=currentStation, returnTrain=null, returnJourney=null){rrLocalSystem=null;rrFocusSystem=null;
 rrDetailsHeading('Station information','rr-ui-info');$('focusRoute').hidden=true;
 const facilities=stationFacilities(name);
 const additional=facilities.filter(f=>!STATION_CORE.includes(f));
 const tierHours=STATION_HOURS[rrStationTier(name)],hours0=rrCityCheckIn(name)?{...tierHours,'City check-in':tierHours['RR Services']}:tierHours,hours=rrFirstLounge(name)&&!hours0['First Class lounge']?{...hours0,'First Class lounge':RR_LOUNGE_MAJOR_HOURS}:hours0,help=STATION_HELP.filter(f=>hours[f]),fault=rrStationFault(name);rrFacStation=name;
 const backButton=returnTrain?rrBackToTrainMarkup(returnTrain.train):returnJourney?rrBackToJourneyMarkup():'';
 const svc=rrStationServices(name),plats=new Set(TRAINS.map(t=>t.platforms?.[name]).filter(Boolean));
 detail.innerHTML=`${backButton}<div class="train-hero station-hero" data-station="${name}"><div class="station-name-band">${name}</div>${rrStationHoursLine(name)}<div class="station-actions">${[['services','Services','Services'],['facilities','Facilities','Équipements'],['from','Journey from here',''],['to','Journey to here','']].map(([k,l,f])=>`<button type="button" class="station-action" data-action="${k}"><span${f?` data-rr-fr="${f}"`:''}>${l}</span><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>`).join('')}</div></div>
 ${rrServicesCard(svc,name).replace('<section class="rr-card">','<section class="rr-card station-svc-card">')}
 ${rrFootLink(name)?`<section class="rr-card"><h3 class="rr-card-title" data-rr-fr="Correspondance à pied">Walking connection</h3><p>${rrFootTitle(rrFootLink(name))} · ${rrFootLink(name).minutes} min · ${rrFootLink(name).meters} m</p></section>`:''}
 <section class="rr-card station-facilities"><h3 class="rr-card-title">Facilities</h3>${rrOnwardGroup(name)}${rrFacilityGroups([...help,...STATION_CORE,...additional.filter(f=>!help.includes(f))]).map(([en,fr,l])=>`<h4 class="rr-card-sub" data-rr-fr="${fr}">${en}</h4><div class="station-picto-grid">${l.map(f=>rrFacilityTile(f,STATION_CORE.includes(f)?null:hours[f],fault?.facility===f?fault:null)).join('')}</div>`).join('')}</section>`;
 detail.querySelector('.metro-connection')?.addEventListener('click',e=>rrTubeSelect(name,e.currentTarget));
 rrWireFacilityHours(detail,f=>hours[f],f=>fault?.facility===f?fault:null);
 detail.querySelectorAll('.route-link').forEach(b=>b.addEventListener('click',()=>fillRouteInfo(b.dataset.routeType,b.dataset.routeNet,b.dataset.routeLine,name)));
 detail.querySelectorAll('.station-action').forEach(b=>b.addEventListener('click',()=>{
  const k=b.dataset.action;
  // Services and Facilities jump to their cards (owner 2026-12-18: the board is already beside the station, so no Departures
  // or Arrivals buttons); the card's title takes the focus, so the keyboard and screen readers land where the eye does
  if(k==='services'||k==='facilities'){const c=detail.querySelector(k==='services'?'.station-svc-card':'.station-facilities'),t=c?.querySelector('.rr-card-title');if(!c)return;
   c.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});if(t){t.tabIndex=-1;t.focus({preventScroll:true})}return}
  rrSelectValue($(k),name);pickerViews.get(k)?.sync();setViewMode('journeys');
 }));
 if(returnTrain){
  $('backToTrain').addEventListener('click',()=>{
   viewMode=returnTrain.boardMode==='arrivals'?'arrivals':'departures';
   setCurrentStation(returnTrain.station);
   const stationTrains=viewMode==='arrivals'?arriving(returnTrain.station):upcoming(returnTrain.station);
   const restored=returnTrain.journeyReturn?.previous?returnTrain.train:stationTrains.find(candidate=>candidate.id===returnTrain.train.id)||returnTrain.train;
   chooseTrain(restored,true,returnTrain.journeyReturn);   // a train opened from a journey keeps its Back to journey
  });
 }
 if(returnJourney){$('backToJourney').addEventListener('click',()=>rrReturnToJourney({journey:returnJourney}))}
 detail.scrollTop=0;
 app.classList.add('detail-open');
 requestAnimationFrame(resize);
 rrSyncHash();
}

$('stationInfoLeft').addEventListener('click',()=>fillStationInfo(currentStation));

// RR coach formation · original RR pictograms, neutral carriages, route-colour direction arrows.
const RR_FORMATIONS={"M8":{"key":"M8","name":"RR Max · M8","category":"Max","desc":"Shorter high-speed formation · 8-car EMU","cars":[{"role":"Standard","features":["luggage","cycle"],"detail":"Driving cab · luggage and bicycle spaces"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Step-free wheelchair spaces · priority seating · accessible toilet"},{"role":"Standard","features":["family","toddler","baby"],"detail":"Family area · toddler space"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"Café","features":["cafe"],"detail":"Café counter"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"First","features":["quiet","first"],"detail":"First Class · Quiet Zone"},{"role":"First","features":["first"],"detail":"First Class · driving cab"}],"power":"EMU","notes":"All cars carry passengers. Driving cabs are part of coaches 1 and 8.","highlight":7},"M12":{"key":"M12","name":"RR Max · M12","category":"Max","desc":"Long-distance high-speed formation · 12-car EMU","cars":[{"role":"Standard","features":["luggage","cycle"],"detail":"Driving cab · luggage and bicycle spaces"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Wheelchair and priority seating · accessible toilet"},{"role":"Standard","features":["family","toddler","baby"],"detail":"Family area · toddler space"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"Dining","features":["restaurant"],"detail":"Dining coach with restaurant seating"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"First","features":["first"],"detail":"First Class"},{"role":"First","features":["first","quiet"],"detail":"First Class · Quiet Zone"},{"role":"First","features":["first"],"detail":"First Class · driving cab"}],"power":"EMU","notes":"No dedicated traction heads. The selected coach in the reference example is Coach 11.","highlight":10},"V8":{"key":"V8","name":"RR Via · V8","category":"Via","desc":"High-speed formation · 8-car EMU","cars":[{"role":"Standard","features":["luggage"],"detail":"Standard · driving cab"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Wheelchair and priority seating · accessible toilet"},{"role":"Standard","features":["family","toddler"],"detail":"Family area and toddler compartment"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Café","features":["cafe"],"detail":"Café"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"First","features":["first","quiet"],"detail":"First Class · Quiet Zone"},{"role":"First","features":["first"],"detail":"First Class · driving cab"}],"power":"EMU","notes":"Via retains its own magenta identification; no non-passenger power head.","highlight":7},"V10":{"key":"V10","name":"RR Via · V10","category":"Via","desc":"Extended high-speed formation · 10-car EMU","cars":[{"role":"Standard","features":["cycle","luggage"],"detail":"Standard · driving cab, bicycle spaces"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Wheelchair and priority seating · accessible toilet"},{"role":"Standard","features":["family","toddler"],"detail":"Family / toddler area"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"Café","features":["cafe"],"detail":"Café"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"First","features":["first","quiet"],"detail":"First Class · Quiet Zone"},{"role":"First","features":["first"],"detail":"First Class · driving cab"}],"power":"EMU","notes":"Long Via services can use V10 in place of V8.","highlight":9},"IC10":{"key":"IC10","name":"RR InterCity · IC10","category":"InterCity","desc":"Locomotive + 10 passenger coaches","cars":[{"role":"Standard","features":["cycle","luggage"],"detail":"Bicycles and luggage"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Wheelchair spaces · priority seating · accessible toilet"},{"role":"Standard","features":["family","toddler"],"detail":"Family / toddler area"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"Dining","features":["restaurant"],"detail":"Restaurant / dining"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"First","features":["first"],"detail":"First Class"},{"role":"First","features":["first","quiet"],"detail":"First Class · Quiet Zone"}],"power":"LOCO","notes":"One separate locomotive, no passenger number; can work in reverse direction.","highlight":9},"IC10P":{"key":"IC10P","name":"RR InterCity · IC10-P","category":"InterCity","desc":"2 non-passenger power cars + 10 passenger coaches","cars":[{"role":"Standard","features":["cycle","luggage"],"detail":"Bicycle and luggage spaces"},{"role":"Standard","features":["wheelchair","accessible-toilet"],"detail":"Wheelchair accommodation · accessible toilet"},{"role":"Standard","features":["priority-seat"],"detail":"Priority seating"},{"role":"Standard","features":["family","toddler"],"detail":"Family / toddler area"},{"role":"Standard","features":["quiet"],"detail":"Quiet Zone"},{"role":"Café","features":["cafe"],"detail":"Café counter"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"Standard","features":[],"detail":"Standard accommodation"},{"role":"First","features":["first"],"detail":"First Class"},{"role":"First","features":["first","quiet"],"detail":"First Class · Quiet Zone"}],"power":"POWER","notes":"Two dedicated power heads are unnumbered and have no passenger amenities.","highlight":9},"NL11":{"key":"NL11","name":"RR Nightline · NL11","category":"Nightline","desc":"Locomotive + 11 passenger coaches","cars":[{"role":"Seated","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Accessible seated coach · priority seating"},{"role":"Seated","features":["quiet","reserved-seat"],"detail":"Reserved seats · Quiet Zone"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Café","features":["cafe"],"detail":"Night catering"},{"role":"Sleeper","features":["sleeper","cabin"],"detail":"Sleeper cabins"},{"role":"Sleeper","features":["sleeper","cabin"],"detail":"Sleeper cabins"},{"role":"First sleeper","features":["deluxe-sleeper","shower"],"detail":"First sleepers with showers"},{"role":"First sleeper","features":["deluxe-sleeper","shower"],"detail":"First sleepers with showers"}],"power":"LOCO","notes":"Seated accommodation, couchettes and sleeper classes remain distinct.","highlight":10},"NL9P":{"key":"NL9P","name":"RR Nightline · NL9-P","category":"Nightline","desc":"2 non-passenger power cars + 9 passenger coaches","cars":[{"role":"Seated","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Accessible seated coach · priority seating"},{"role":"Seated","features":["quiet","reserved-seat"],"detail":"Quiet seated coach"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Couchette","features":["couchette"],"detail":"Couchettes"},{"role":"Sleeper","features":["sleeper","cabin"],"detail":"Sleeper cabins"},{"role":"Sleeper","features":["sleeper","cabin"],"detail":"Sleeper cabins"},{"role":"First sleeper","features":["deluxe-sleeper","shower"],"detail":"First sleeper with shower"},{"role":"First sleeper","features":["deluxe-sleeper","shower"],"detail":"First sleeper with shower"}],"power":"POWER","notes":"No separate locomotive: unnumbered power cars at both ends.","highlight":8},"RS3":{"key":"RS3","name":"RR Regio RS · RS3","category":"Regio","desc":"Regional Sprinter · 3-car low-floor EMU","power":"EMU","notes":"Stops at every station. Level boarding at all doors.","highlight":1,"cars":[{"role":"Standard","features":["cycle","wheelchair","priority-seat"],"detail":"Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs · priority seats"},{"role":"Standard","features":["accessible-toilet","wheelchair","family"],"detail":"Level boarding · wheelchair spaces · accessible toilet · family area"},{"role":"Standard","features":["cycle","luggage"],"detail":"Driving cab · multi-purpose area for bicycles and luggage"}]},"RS6":{"key":"RS6","name":"RR Regio RS · RS6","category":"Regio","desc":"Regional Sprinter · two coupled 3-car EMUs","power":"EMU","notes":"Two RS3 units at busy times; you can walk through each unit but not between them.","highlight":1,"cars":[{"role":"Standard","features":["cycle","wheelchair","priority-seat"],"detail":"Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs · priority seats"},{"role":"Standard","features":["accessible-toilet","wheelchair","family"],"detail":"Level boarding · wheelchair spaces · accessible toilet · family area"},{"role":"Standard","features":["cycle","luggage"],"detail":"Driving cab · multi-purpose area for bicycles and luggage"},{"role":"Standard","features":["cycle","wheelchair","priority-seat"],"detail":"Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs · priority seats"},{"role":"Standard","features":["accessible-toilet","wheelchair","family"],"detail":"Level boarding · wheelchair spaces · accessible toilet · family area"},{"role":"Standard","features":["cycle","luggage"],"detail":"Driving cab · multi-purpose area for bicycles and luggage"}]},"RX4D":{"key":"RX4D","name":"RR Regio RX · RX4D","category":"Regio","desc":"Regional Express · 4-car double-deck EMU","power":"EMU","notes":"Limited stops. First Class is on the upper deck of coach 1.","highlight":2,"cars":[{"role":"First","features":["first","quiet","cycle"],"detail":"Driving cab · First Class on the upper deck · multi-purpose area on the lower deck"},{"role":"Standard","features":["quiet","power"],"detail":"Quiet zone on the upper deck · power sockets"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet"},{"role":"Standard","features":["cycle","luggage","toilet"],"detail":"Driving cab · bicycle and luggage area on the lower deck · toilet"}]},"RX8D":{"key":"RX8D","name":"RR Regio RX · RX8D","category":"Regio","desc":"Regional Express · two coupled 4-car double-deck EMUs","power":"EMU","notes":"Two RX4D units at peak times; you cannot walk between the units, so check your car number.","highlight":2,"cars":[{"role":"First","features":["first","quiet","cycle"],"detail":"Driving cab · First Class on the upper deck · multi-purpose area on the lower deck"},{"role":"Standard","features":["quiet","power"],"detail":"Quiet zone on the upper deck · power sockets"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet"},{"role":"Standard","features":["cycle","luggage","toilet"],"detail":"Driving cab · bicycle and luggage area on the lower deck · toilet"},{"role":"First","features":["first","quiet","cycle"],"detail":"Driving cab · First Class on the upper deck · multi-purpose area on the lower deck"},{"role":"Standard","features":["quiet","power"],"detail":"Quiet zone on the upper deck · power sockets"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet"},{"role":"Standard","features":["cycle","luggage","toilet"],"detail":"Driving cab · bicycle and luggage area on the lower deck · toilet"}]},"RX6D":{"key":"RX6D","name":"RR Regio RX · RX6D","category":"Regio","desc":"Regional Express · 6-car double-deck EMU","power":"EMU","notes":"The usual RX train. First Class is on the upper deck of coach 1.","highlight":3,"cars":[{"role":"First","features":["first","quiet","cycle"],"detail":"Driving cab · First Class on the upper deck · multi-purpose area on the lower deck"},{"role":"Standard","features":["quiet","power"],"detail":"Quiet zone on the upper deck · power sockets"},{"role":"Standard","features":["power"],"detail":"Power sockets at every seat"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet"},{"role":"Standard","features":["family","priority-seat"],"detail":"Family area · priority seats"},{"role":"Standard","features":["cycle","luggage","toilet"],"detail":"Driving cab · bicycle and luggage area on the lower deck · toilet"}]},"L4":{"key":"L4","name":"RR Local · L4","category":"Local","desc":"RR Local · 4-car suburban EMU","power":"EMU","notes":"Frequent stopping service with wide doors and level boarding.","highlight":1,"cars":[{"role":"Standard","features":["cycle","wheelchair"],"detail":"Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs"},{"role":"Standard","features":["priority-seat"],"detail":"Priority seats"},{"role":"Standard","features":["wheelchair","priority-seat"],"detail":"Level boarding · wheelchair spaces"},{"role":"Standard","features":["cycle","luggage"],"detail":"Driving cab · multi-purpose area for bicycles and luggage"}]},"L8":{"key":"L8","name":"RR Local · L8","category":"Local","desc":"RR Local · two coupled 4-car EMUs","power":"EMU","notes":"Two L4 units at peak times; you cannot walk between the units.","highlight":1,"cars":[{"role":"Standard","features":["cycle","wheelchair"],"detail":"Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs"},{"role":"Standard","features":["priority-seat"],"detail":"Priority seats"},{"role":"Standard","features":["wheelchair","priority-seat"],"detail":"Level boarding · wheelchair spaces"},{"role":"Standard","features":["cycle","luggage"],"detail":"Driving cab · multi-purpose area for bicycles and luggage"},{"role":"Standard","features":["cycle","wheelchair"],"detail":"Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs"},{"role":"Standard","features":["priority-seat"],"detail":"Priority seats"},{"role":"Standard","features":["wheelchair","priority-seat"],"detail":"Level boarding · wheelchair spaces"},{"role":"Standard","features":["cycle","luggage"],"detail":"Driving cab · multi-purpose area for bicycles and luggage"}]},"AX4":{"key":"AX4","name":"RR Airport Express · AX4","category":"Regio","desc":"Airport Express · 4-car single-deck EMU","power":"EMU","notes":"Every car has large luggage racks by the doors and room for suitcases between the seats. Level boarding.","highlight":1,"cars":[{"role":"First","features":["first","quiet","power","luggage"],"detail":"Driving cab · First Class · quiet · power sockets · luggage racks by every door"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet","luggage"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet · luggage racks"},{"role":"Standard","features":["family","luggage"],"detail":"Family area · room for pushchairs and suitcases · luggage racks"},{"role":"Standard","features":["quiet","luggage"],"detail":"Driving cab · quiet zone · luggage racks by every door"}]},"AX8":{"key":"AX8","name":"RR Airport Express · AX8","category":"Regio","desc":"Airport Express · two coupled 4-car EMUs","power":"EMU","notes":"Two AX4 units on the 15-minute services; luggage racks in every car. You can walk through each unit but not between them.","highlight":1,"cars":[{"role":"First","features":["first","quiet","power","luggage"],"detail":"Driving cab · First Class · quiet · power sockets · luggage racks by every door"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet","luggage"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet · luggage racks"},{"role":"Standard","features":["family","luggage"],"detail":"Family area · room for pushchairs and suitcases · luggage racks"},{"role":"Standard","features":["quiet","luggage"],"detail":"Driving cab · quiet zone · luggage racks by every door"},{"role":"First","features":["first","quiet","power","luggage"],"detail":"Driving cab · First Class · quiet · power sockets · luggage racks by every door"},{"role":"Standard","features":["wheelchair","priority-seat","accessible-toilet","luggage"],"detail":"Level boarding · wheelchair spaces · priority seats · accessible toilet · luggage racks"},{"role":"Standard","features":["family","luggage"],"detail":"Family area · room for pushchairs and suitcases · luggage racks"},{"role":"Standard","features":["quiet","luggage"],"detail":"Driving cab · quiet zone · luggage racks by every door"}]}};
const RR_FACILITY_LABEL={
 'wheelchair':'Places for wheelchair users','accessible-toilet':'Accessible toilet',
 'priority-seat':'Priority seats','quiet':'Quiet zone','family':'Family zone',
 'toddler':'Parent-and-child compartment','baby':'Baby changing',
 'cycle':'Bicycle spaces','luggage':'Luggage','cafe':'Café','restaurant':'Dining',
 'sleeper':'Sleeper','deluxe-sleeper':'First Sleeper','first':'First Class seats','couchette':'Couchette',
 'shower':'Shower','reserved-seat':'Reserved seats','cabin':'Sleeper cabin',
 'power':'Power sockets','wifi':'Wi-Fi'
};
function rrFormationKey(t){
 const serial=Number((t.id.match(/\d+/)||['0'])[0]);
 if(t.type==='Max')return serial%3===0?'M8':'M12';
 if(t.type==='VIA')return serial%3===0?'V10':'V8';
 if(t.type==='InterCity')return serial%4===0?'IC10P':'IC10';
 if(t.type==='Nightline')return serial%3===0?'NL9P':'NL11';
 if(t.type==='Local'){const hh=t.hh??0;return (hh>=6&&hh<=8)||(hh>=16&&hh<=18)?'L8':'L4'}
 if(t.pattern==='AX')return t.form||'AX4';   // Airport Express: AX8 on 15-minute services, AX4 otherwise (user 2026-11-22)
 if(t.type==='Regio'){const hh=t.hh??0,peak=(hh>=6&&hh<=8)||(hh>=16&&hh<=18);   // the run id ends in its starting hour
  return t.pattern==='RX'?(peak?'RX8D':hh>=19?'RX4D':'RX6D'):(peak?'RS6':'RS3')}
 return 'IC10';
}
/* Daily service alerts, in the style of British station screens and journey
   planners. The 5–10% of trains with a problem each day explain it: the reason
   a train is cancelled or delayed, or an on-board notice. Like the delays, they come from
   the date seed, so everyone sees the same alerts today and new ones tomorrow. */
const RR_ALERT_FR=new Map();
const RR_ALERT_CAUSES=[
 ['a fault with the signalling system at {s}','un dérangement de la signalisation à {s}'],
 ['a points failure at {s}','une défaillance d’aiguillage à {s}'],
 ['a broken-down train at {s}','un train en panne à {s}'],
 ['a fault on this train','une panne sur ce train'],
 ['a shortage of train crew','un manque de personnel de bord'],
 ['a problem with the overhead electric wires between {a} and {b}','un incident sur la caténaire entre {a} et {b}'],
 ['trespassers on the railway near {s}','la présence de personnes sur les voies près de {s}'],
 ['an obstruction on the line near {s}','un obstacle sur la voie près de {s}'],
 ['a passenger being taken ill at {s}','un voyageur malade à {s}'],
 ['emergency engineering work near {s}','des travaux d’urgence près de {s}',true],
 ['a speed restriction over a defective rail near {s}','une limitation de vitesse due à un rail défectueux près de {s}',true],
 ['congestion caused by an earlier incident','une congestion due à un incident antérieur'],
 ['a late-running freight train','un train de fret en retard'],
 ['a fire alarm at {s} station','une alarme incendie en gare de {s}'],
 ['an animal on the line near {s}','un animal sur la voie près de {s}']
];
const RR_ALERT_SEASONAL={
 autumn:[['poor rail conditions caused by leaves on the line','une mauvaise adhérence due aux feuilles mortes sur les voies']],
 winter:[['frozen points at {s}','un aiguillage gelé à {s}'],['severe weather','des intempéries']],
 summer:[['a speed restriction because of high rail temperatures','une limitation de vitesse due à la chaleur']],
 spring:[]
};
function rrSeason(){const m=rrNow().getUTCMonth();return m>=8&&m<=10?'autumn':m===11||m<=1?'winter':m>=5&&m<=7?'summer':'spring'}
function rrAlertCause(t,r){
 const pool=[...RR_ALERT_CAUSES,...RR_ALERT_SEASONAL[rrSeason()],...RR_ALERT_SEASONAL[rrSeason()]];
 const [en,fr,works=false]=pool[Math.floor(r()*pool.length)];
 const names=t.route.map(s=>s[0]),i=Math.floor(r()*(names.length-1));
 const fill=x=>x.replace('{s}',names[i]).replace('{a}',names[i]).replace('{b}',names[i+1]);
 return [fill(en),fill(fr).replace(/\bde (?=[AEIOUYÉÈÂ])/g,'d’'),works];
}
function rrAlertNotices(t){
 const form=RR_FORMATIONS[rrFormationKey(t)],f=new Set((form?.cars||[]).flatMap(c=>c.features));const out=[];
 if(f.has('cafe'))out.push(['The café bar on this train is closed today.','La voiture-bar de ce train est fermée aujourd’hui.','Café bar closed','Voiture-bar fermée']);
 if(f.has('restaurant'))out.push(['The restaurant on this train is closed today.','Le restaurant de ce train est fermé aujourd’hui.','Restaurant closed','Restaurant fermé']);
 if((t.fac||[]).some(x=>/^Wi.Fi$/.test(x)))out.push(['Wi‑Fi is not available on this train today.','Le Wi‑Fi n’est pas disponible à bord de ce train aujourd’hui.','Wi‑Fi unavailable','Wi‑Fi indisponible']);
 if(f.has('accessible-toilet'))out.push(['The accessible toilet on this train is out of use.','Les toilettes accessibles de ce train sont hors service.','Accessible toilet out of use','Toilettes accessibles hors service']);
 out.push(['Seat reservations will not be shown on this train today.','Les réservations ne seront pas affichées dans ce train aujourd’hui.','Seat reservations not shown','Réservations non affichées']);
 out.push(['This train is expected to be very busy. Please allow extra time to board.','Ce train devrait être très fréquenté. Prévoyez plus de temps pour monter à bord.','Expected to be very busy','Forte affluence prévue']);
 return out;
}
function rrAssignDailyAlerts(){
 const add=(t,kind,en,fr,works=false)=>{t.dailyAlert={kind,en,works};RR_ALERT_FR.set(en,fr)};
 for(const t of TRAINS){
  t.dailyAlert=null;const r=rrRandom(rrHash('alert|'+RR_DAY_KEY+'|'+t.id));
  if(t.dailyProblem==='cancel'){const [en,fr,works]=rrAlertCause(t,r);add(t,'cancel',`This train has been cancelled because of ${en}.`,`Ce train est supprimé en raison ${rrFrDe(fr)}.`,works)}
  else if(t.dailyProblem==='delay'&&t.dailyDelay>=5){const [en,fr,works]=rrAlertCause(t,r);add(t,'delay',`This train has been delayed by ${en}.`,`Ce train est retardé en raison ${rrFrDe(fr)}.`,works)}
  else if(t.dailyProblem==='notice'){const list=rrAlertNotices(t);const [en,fr]=list[Math.floor(r()*list.length)];add(t,'notice',en,fr)}
 }
}
// “en raison de” contracts with the article that follows.
function rrFrDe(s){return s.replace(/^le /,'du ').replace(/^les /,'des ').replace(/^des (?=[aeiouéàâêîôûh])/i,'d’').replace(/^des /,'de ').replace(/^(?=[aeiouéàâêîôûh])/i,'d’').replace(/^(?!du |de |d’)/,'de ')}
// The alert to show now: delays only while the delay is on the screens.
function rrVisibleAlert(t){
 const a=t.dailyAlert;if(!a||t.tomorrow)return null;
 if(a.kind==='delay'&&!delayMinutes(t.status))return null;
 return a;
}
// Three alert tiers (user 2026-11-20): red - the train is cancelled; yellow - delayed (the warning triangle); blue - a notice
// that does not stop anyone travelling (café closed, Wi-Fi, busy train; the message icon). Engineering works show the
// construction icon in their tier's colour. Only red and yellow flag a train in the timetable.
const RR_WORKS_ICON='rr-picto-construction';
function rrAlertTier(a){return a.kind==='cancel'?'red':a.kind==='delay'?'yellow':'info'}
function rrAlertIconId(a){return a.works&&document.getElementById(RR_WORKS_ICON)?RR_WORKS_ICON:rrAlertTier(a)==='info'?'rr-ui-message':'rr-settings-warning'}
// On boards only an icon flags the train (red and yellow only); the message is in its details.
function rrAlertFlag(t){
 const a=rrVisibleAlert(t);if(!a||rrAlertTier(a)==='info')return '';
 return `<svg class="rr-alert-flag rr-alert-${a.kind}" viewBox="0 0 32 32" role="img" aria-label="${a.works?'Engineering works':'Service alert'}" focusable="false"><use href="#${rrAlertIconId(a)}"></use></svg>`;
}
// All journey messages share the same in-flow disclosure and accessible name.
function rrAlertTip(t,id){
 const a=rrVisibleAlert(t);if(!a)return '';
 return `<span class="rr-alert-tip rr-alert-${a.kind}"><button type="button" class="rr-alert-badge" aria-expanded="false" aria-controls="${id}" aria-labelledby="${id}"><svg class="rr-alert-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#${rrAlertIconId(a)}"></use></svg></button></span>`;
}
function rrWireAlertTips(root){root.querySelectorAll('.rr-alert-tip').forEach(tip=>{const b=tip.querySelector('.rr-alert-badge');
  const note=tip.closest('.jt-card').querySelector('.jt-notice');
  function expand(open){note.hidden=!open;b.setAttribute('aria-expanded',String(open))}
  b.addEventListener('click',e=>{e.stopPropagation();expand(note.hidden)});
  b.addEventListener('keydown',e=>{if(e.key==='Escape'&&!note.hidden){e.stopPropagation();expand(false)}});
})}
function rrAlertMarkup(t,cls='rr-alert-banner'){
 const a=rrVisibleAlert(t);if(!a)return '';
 return `<span class="${cls} rr-alert-${a.kind}"><svg class="rr-alert-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#${rrAlertIconId(a)}"></use></svg><span class="rr-alert-text">${a.en}</span></span>`;
}
rrAssignDailyAlerts();
function rrIcon(name,cls='rr-picto'){
 return `<svg class="${cls}" viewBox="0 0 32 32" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><use href="#rr-picto-${name}"></use></svg>`;
}
// The train formation draws its coaches and their pictograms in the frame they were drawn in (32 x 32, ink at x 2-30): a twin
// of each symbol in that frame, which the station maps' optical reframing (station-maps.js rrOpticalPictos) never touches -
// reframed, a coach's roof and floor shrank inside its slot and the gaps between coaches opened (owner 2026-12-18)
function rrFrameIcon(name,cls){
 const id='rr-picto-'+name,twin=id+'-frame';
 if(!document.getElementById(twin)){const s=document.getElementById(id);
  if(s){const c=s.cloneNode(true);c.id=twin;c.removeAttribute('data-optical');c.setAttribute('viewBox',s.dataset.frame||s.getAttribute('viewBox')||'0 0 32 32');s.after(c)}}
 return rrIcon(name+'-frame',cls);
}
function rrRole(t,car){
 if(car.role==='First sleeper')return 'First Sleeper';if(car.role==='First')return 'First Class';
 return ({Standard:'Standard',Café:'Café',Dining:'Dining',
  Seated:'Seated accommodation',Couchette:'Couchette',Sleeper:'Sleeper'})[car.role]||car.role;
}
function rrFirst(car){return car.role==='First'||car.role==='First sleeper'}
/* Passenger counts are not supplied, so high-frequency timetable corridors
   act as a demand proxy. A given Max, Via or InterCity service is ENTIRELY
   single-deck or ENTIRELY duplex, never a mixed composition. Facilities, stops
   and service categories are unchanged. */
const RR_SEGMENT_FREQUENCY=new Map();
function rrSegmentKey(a,b){return a<b?a+'\u0000'+b:b+'\u0000'+a}
function rrCountSegments(stops, departures){
 for(let i=1;i<stops.length;i++){
  const key=rrSegmentKey(stops[i-1],stops[i]);
  RR_SEGMENT_FREQUENCY.set(key,(RR_SEGMENT_FREQUENCY.get(key)||0)+departures);
 }
}
for(let i=0;i<rrPublishedTrainCount;i++)rrCountSegments(TRAINS[i].route.map(([station])=>station),1);
if(typeof RR_PATTERNS!=='undefined')for(const pattern of RR_PATTERNS)
 if(pattern.starts.length)rrCountSegments(pattern.stops,pattern.starts.length);
function rrHighPatronageProxy(train){
 if(!['Max','VIA','InterCity'].includes(train.type)||train.route.length<4)return false;
 const threshold={Max:78,VIA:70,InterCity:52}[train.type];
 let total=0;
 for(let i=1;i<train.route.length;i++)
  total+=RR_SEGMENT_FREQUENCY.get(rrSegmentKey(train.route[i-1][0],train.route[i][0]))||0;
 return total/(train.route.length-1)>=threshold;
}
const RR_DUPLEX_FORMATIONS=new Set(['M8','M12','V8','V10','IC10','IC10P']);
function rrIsDuplex(train,form,index){
 // The index is retained for older callers; every coach shares one deck type.
 return form.key.startsWith('RX')||(RR_DUPLEX_FORMATIONS.has(form.key)&&rrHighPatronageProxy(train));
}
function rrSelectedVehicleIcon(train,form,car,index){
 // A sleeper remains a sleeper in its facilities and coach drawing; the
 // heading beside the coach number identifies the actual vehicle body.
 return rrIsDuplex(train,form,index)?'duplex':'single';
}
// The ONLY in-coach symbols are accessible seating, bicycles, restaurant,
// cafe, couchette and sleeper; duplex/single is shown in the coach details.
function rrInCarIcon(car,train,form,index){
 if(car.features.includes('wheelchair'))return 'wheelchair';
 if(car.features.includes('cycle'))return 'cycle';
 if(car.role==='Couchette')return 'couchette';
 if(car.role==='Sleeper'||car.role==='First sleeper')return 'sleeper';
 if(car.role==='Dining'||car.features.includes('restaurant'))return 'restaurant';
 if(car.role==='Café'||car.features.includes('cafe'))return 'cafe';
 return null;
}
function rrTotalSections(n){return n>=11?6:n>=9?5:4}
/* Where a station map knows the platform, its sections are FIXED (letters, count and length come from the platform) and
   each train is placed on them by its own length: stock of different lengths stops at different sections, front near
   the end it leaves by (owner 2026-12-17). Returns {letters,length_m,front:'left'|'right'} or null; set by station-maps.js. */
let rrPlatformSectionsAt=t=>null;
/* A real train may stop at any position relative to equally long platform
   sections. Use a stable illustrative offset per service until actual stop
   position data is provided: no rerandomising when clicking a coach. */
function rrStoppingOffset(t,form){
 const seed=String(t.id)+'|'+form.key;
 let hash=2166136261;
 for(let i=0;i<seed.length;i++)hash=Math.imul(hash^seed.charCodeAt(i),16777619)>>>0;
 return 10+(((hash>>>16)^(hash&65535))%13); // stable 10-22 px offset
}
function rrCoachMetrics(form,t){
 const n=form.cars.length,coachWidth=40,gap=0;
 const hasFront=form.power!=='EMU',hasRear=form.power==='POWER';
 const totalVehicles=n+(hasFront?1:0)+(hasRear?1:0);
 const totalWidth=totalVehicles*coachWidth+(totalVehicles-1)*gap;
 const plat=rrPlatformSectionsAt(t);
 if(plat){   // the platform at true scale (a vehicle is drawn 40 px for about 26.5 m); the train stops 10 m short of its front end
  const pxm=coachWidth/26.5,platPx=Math.max(totalWidth,plat.length_m*pxm),room=platPx-totalWidth,stop=Math.min(room,10*pxm);
  const lead=Math.round(plat.front==='right'?room-stop:stop),w=platPx/plat.letters.length;
  // only the sections the train stands in are shown (owner 2026-12-17), starting where its first section starts
  const sections=plat.letters.map((letter,i)=>({letter,width:w,startX:-lead+i*w,endX:-lead+(i+1)*w})).filter(x=>x.startX<totalWidth-.5&&x.endX>.5);
  const carRanges=Array.from({length:n},(_,i)=>{const start=(i+(hasFront?1:0))*(coachWidth+gap);return {start,end:start+coachWidth}});
  // cropped to the train's length: the end sections are cut where the train ends
  for(const x of sections){x.startX=Math.max(0,x.startX);x.endX=Math.min(totalWidth,x.endX);x.width=x.endX-x.startX}
  return {gap,coachWidth,offset:0,lead:0,platformWidth:totalWidth,sections,sectionWidth:w,totalWidth,carRanges};
 }
 const offset=rrStoppingOffset(t,form),count=rrTotalSections(n);
 const sectionWidth=Math.ceil((totalWidth+offset+8)/count);
 const sections=Array.from({length:count},(_,i)=>({
  letter:'ABCDEF'[i],width:sectionWidth,
  startX:-offset+i*sectionWidth,endX:-offset+(i+1)*sectionWidth
 }));
 const carRanges=Array.from({length:n},(_,i)=>{
  const vehicleIndex=i+(hasFront?1:0),start=vehicleIndex*(coachWidth+gap);
  return {start,end:start+coachWidth};
 });
 return {gap,coachWidth,offset,sections,sectionWidth,totalWidth,carRanges};
}
function rrSectionStopText(t,form,index){
 const metrics=rrCoachMetrics(form,t),car=metrics.carRanges[index];
 const touched=metrics.sections.filter(s=>s.startX<car.end-.01&&s.endX>car.start+.01);
 if(touched.length>1)return `Stops between sections ${touched[0].letter} and ${touched[touched.length-1].letter}`;
 return `Stops at section ${(touched[0]||metrics.sections[0]).letter}`;
}
function rrFacilities(car){
 const omit=new Set(['first','seat','reserved-seat','cabin']);
 const names=[...new Set(car.features.filter(x=>!omit.has(x)))];
 // First-class seated coaches show the provided first.svg icon among their facilities.
 if(car.role==='First')names.unshift('first');
 return names.map(name=>`<span class="rr-fac-item">${rrFrameIcon(name,'rr-picto')}<span>${RR_FACILITY_LABEL[name]||name}</span></span>`).join('');
}
function rrDirection(t){
 // The local travel direction follows adjacent calls on the schematic.
 const route=t.route||[];
 const i=route.findIndex(x=>x[0]===currentStation);
 const ia=i>=0?i:0,ib=ia<route.length-1?ia+1:ia,ip=ib===ia?Math.max(0,ia-1):ia;
 const from=route[ip]?.[0]||t.origin,to=route[ib]?.[0]||t.dest;
 const a=S.get(from),b=S.get(to);
 if(a&&b){
  const dx=b.x-a.x,dy=b.y-a.y;
  if(Math.abs(dx)>0.1)return dx>0?'right':'left';
  if(Math.abs(dy)>0.1)return dy>=0?'right':'left';
 }
 return 'right';
}
function rrCoachDetail(t,form,index){
 if(typeof index==='string'){
  const loco=form.power==='LOCO';
  return `<div class="rr-selected-information"><div class="rr-selected-main">${rrFrameIcon('power-car','rr-selected-type')}<span class="rr-selected-role">${'Power car'}</span></div></div>`;
 }
 const car=form.cars[index],role=rrRole(t,car),fac=rrFacilities(car);
 const highlighted=car.role==='First'||car.role==='First sleeper';
 return `<div class="rr-selected-information">
  <div class="rr-selected-main">${rrFrameIcon(rrSelectedVehicleIcon(t,form,car,index),'rr-selected-type')}<strong>${index+1}</strong><span class="rr-selected-role${highlighted?' rr-first-label':''}">${role}</span></div>
  <div class="rr-section-info">${rrSectionStopText(t,form,index)}</div>
  </div>${fac?`<div class="rr-facility-list">${fac}</div>`:''}`;
}
function rrCoachSelectionOutline(shape){
 // Painted ink of every coach shape (2-unit strokes included) spans x 2-30, y 3-25; First Class adds the stripe down to y 29.
 // The selector keeps one clearance on all four sides.
 const y1=shape.includes('first')?29:25,pad=1.2+.45;   // clearance + half of the .9-unit stroke
 return `<svg class="rr-car-selection-outline" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="${2-pad}" y="${3-pad}" width="${28+2*pad}" height="${y1-3+2*pad}" rx="1.4"/></svg>`;
}
function rrCoachFormation(t){
 if(t.type==='Local'||rrOpenAccessCode(t))return '';
 const form=RR_FORMATIONS[rrFormationKey(t)];if(!form)return '';
 const n=form.cars.length;   // no coach selected at first; a coach is selected and deselected by clicking it (user 2026-11-20)
 const color=RR_UI_CSS_COLOR('--ink-soft');
 const leftHead=form.power!=='EMU',rightHead=form.power==='POWER';
 const cars=form.cars.map((car,i)=>{
  const isFirst=rrFirst(car);
  const edgeStart=i===0&&!leftHead,edgeEnd=i===n-1&&!rightHead;
  const outline=edgeStart?(isFirst?'end-first-car-left':'end-car-left'):edgeEnd?(isFirst?'end-first-car-right':'end-car-right'):isFirst?'first-car':'car';
  const icon=rrInCarIcon(car,t,form,i);
  return `<button class="rr-car${isFirst?' rr-class-first':''}${outline.endsWith('-left')?' rr-end-left':''}${outline.endsWith('-right')?' rr-end-right':''}" type="button" data-rr-coach="${i}" aria-label="${i+1}, ${rrRole(t,car)}" aria-pressed="false">
   ${rrFrameIcon(outline,'rr-car-outline')}
   ${rrCoachSelectionOutline(outline)}
   <span class="rr-car-content">${icon?rrFrameIcon(icon,'rr-car-function'):`<span class="rr-car-number">${i+1}</span>`}</span>
  </button>`;
 }).join('');
 const head=leftHead?`<button class="rr-car rr-unpowered rr-end-left" type="button" data-rr-coach="front" aria-label="${'Power car'}" aria-pressed="false">${rrFrameIcon('end-car-left','rr-car-outline')}${rrCoachSelectionOutline('end-car-left')}</button>`:'';
 const tail=rightHead?`<button class="rr-car rr-unpowered rr-end-right" type="button" data-rr-coach="rear" aria-label="Power car" aria-pressed="false">${rrFrameIcon('end-car-right','rr-car-outline')}${rrCoachSelectionOutline('end-car-right')}</button>`:'';
 const metrics=rrCoachMetrics(form,t);
 const allCoachWidth=metrics.platformWidth?Math.round(metrics.platformWidth):metrics.totalWidth;
 const widths=metrics.sections.map(({letter,width})=>
  `<span class="rr-section-cell" style="flex:0 0 ${width}px;width:${width}px">${width>=14?letter:''}</span>`
 ).join('');
 const dir=rrPlatformSectionsAt(t)?.front||rrDirection(t);
 const lead=metrics.lead?`<span class="rr-car-lead" style="flex:0 0 ${metrics.lead}px"></span>`:'';

 return `<section class="rr-formation" style="--rr-direction-color:${color}" data-rr-form="${form.key}" data-rr-train="${t.id}">
  <h3>Train formation</h3>
  <div class="rr-formation-scroll" tabindex="0" aria-label="Train formation">
   <div class="rr-formation-content">
    <div class="rr-section-guide"><span class="rr-section-leading" style="--rr-section-offset:${metrics.offset}px"></span><div class="rr-sections" style="flex:0 0 ${allCoachWidth}px;width:${allCoachWidth}px">${widths}</div></div>
    <div class="rr-car-line rr-direction-${dir}"><span class="rr-arrow-unit">${rrFrameIcon(dir==='left'?'arrow-left':'arrow-right','rr-arrow')}</span>${lead}${head}${cars}${tail}<span class="rr-arrow-unit">${rrFrameIcon(dir==='left'?'arrow-left':'arrow-right','rr-arrow')}</span></div>
   </div>
  </div>
  <div class="rr-selected-summary" aria-live="polite"></div>
 </section>`;
}
function rrSelectCoach(event,t){
 const wrap=event.currentTarget,button=event.target.closest('.rr-car[data-rr-coach]');
 if(!button)return;
 const previous=wrap.querySelector('.rr-car[aria-pressed="true"]');
 const summary=wrap.querySelector('.rr-selected-summary');
 if(previous)previous.setAttribute('aria-pressed','false');
 if(previous===button){summary.replaceChildren();return}
 button.setAttribute('aria-pressed','true');
 const selected=button.dataset.rrCoach;
 summary.innerHTML=rrCoachDetail(t,RR_FORMATIONS[wrap.dataset.rrForm],/^\d+$/.test(selected)?Number(selected):selected);
 summary.scrollIntoView({block:'nearest'});
}
function rrEnsureCoachVisible(){
 detail.querySelectorAll('.rr-formation').forEach(w=>{
  const b=w.querySelector('.rr-car[aria-pressed="true"]'),sc=w.querySelector('.rr-formation-scroll');
  if(b&&sc)sc.scrollLeft=Math.max(0,b.offsetLeft-sc.offsetLeft-(sc.clientWidth-b.clientWidth)/2);
 });
}

function rrTrainProgressIndex(t){
 const index=Number.isInteger(t.hereIndex)?t.hereIndex:t.route.findIndex(([name])=>name===currentStation);
 return index>=0&&index<t.route.length?index:0;
}
function rrTraveledColor(color){
 // Fixed travelled-route palette, matching the actual service line.
 // RR Max and InterCity share blue, RR Via is pink, RR Nightline is purple.
 return RR_TRAVELLED_C[color]||color;
}
const rrFoldOpen=new Set();   // trains whose passed stops are unfolded (kept across live refreshes)
function fillDetails(t){rrDetailsHeading('Train details','rr-ui-more');$('focusRoute').hidden=!t;if(!t){detail.innerHTML='<div class="empty">Select a train.</div>';return}const c=C[t.type],here=rrTrainProgressIndex(t),isArrival=here===t.route.length-1||(here>0&&viewMode==='arrivals');
 // The selected clock already has a date. Other calls count from that
 // date, including when a delay has moved the selected call past midnight.
 const callStation=t.route[here][0],ret=rrTrainReturn?.trainId===t.id?rrTrainReturn:null;
 const booked=isArrival?rrBookedArrival(t,here):t.route[here][1];
 const original=t.bus?(isArrival?rrBookedArrival(t.source,t.start+here):t.source.route[t.start+here][1]):booked;
 const callDay=Math.floor((timeOrdinal(original)+stopDelay(t,here))/1440);
 const callTime=i=>stopTimeMarkup(t,i,i===here&&!t.bus?null:callDay,i===t.route.length-1||(i===here&&isArrival));
 // Many passed stops fold between the origin and the stop before this one (same toggle as a journey leg's stops).
 const fold=here>=5?here-2:0,ckDay=rrTrainDayBase(t);
 const stops=t.route.map(([name,time],i)=>`${fold&&i===1?`<div class="stop travelled stop-fold"><div class="stop-marker"></div><button type="button" class="jt-calls-toggle stop-fold-btn" aria-expanded="${rrFoldOpen.has(t.id)}" data-count="${fold}">${rrEarlierLabel(rrFoldOpen.has(t.id),fold)}</button></div>`:''}<div class="stop${i===here&&name===currentStation?' current':''}${i<here?' travelled':''}${fold&&i>=1&&i<=fold?' stop-folded':''}${i>=here&&rrCheckInShown(t,i,undefined,ckDay)?' has-checkin':''}"><div class="stop-marker"><span class="stop-icon"></span></div><div class="stop-time">${callTime(i)}</div><button class="stop-name stop-station" type="button" data-stop-index="${i}" title="View station information">${name}</button>${t.bus?rrBusBayMarkup(t,name):rrPlatformMarkup(t.platforms?.[name]||'',rrPlatformChangedFrom(t,name),name)}${i>=here&&rrCheckInShown(t,i,undefined,ckDay)?`<div class="stop-marker stop-marker-cont" aria-hidden="true"></div>${rrCheckInHint()}`:rrFerryCall(t,i)}${rrThroughCall(t,i)}</div>`).join('');
 const summary=t.bus?rrReplacementSummary(t,here,isArrival,callDay):`<div class="train-hero" style="--service-color:${rrTrainCss(t)}${rrInk(t)}"><div class="train-hero-top"><div class="service-title">${t.type==='Regio'||t.type==='Local'?`<button type="button" ${rrTrainBadgeAttrs(t,'train-number train-route-link')} style="${rrInk(t).slice(1)}" title="Route details">${rrTrainLabel(t)}</button>`:`<div ${rrTrainBadgeAttrs(t,'train-number')}>${rrTrainLabel(t)}</div>`}</div><div class="train-departure"><div class="depart-time">${callTime(here)}</div><div class="depart-label">${isArrival?'Arrival':'Departure'}</div>${rrDetailDate(rrLocalDayOff(t.boardRel||0))}</div></div>${t.ring?`<div class="destination-label">Ring line</div><div class="service-dest ring-dest"><span class="ring-via">${rrRingDestLinks(t)}</span>${rrRingTag(t)}</div>`:`<div class="destination-label">${isArrival?'From':'To'}</div><div class="service-dest">${rrStnLink(isArrival?t.origin:t.dest)}${rrFastTag(t)}</div>`}</div>${rrAlertMarkup(t,'rr-alert-banner')}<dl class="info-grid" aria-label="Train information"><div class="fact-row"><dt class="keylabel">Platform</dt><dd class="infoval">${rrPlatMapLink(callStation,t.platforms?.[callStation],rrBoardPlatform(t,callStation))}</dd></div><div class="fact-row"><dt class="keylabel">Status</dt><dd class="infoval" data-rr-live-status="${rrBoardStatus(t,isArrival)}">${statusTag(rrBoardStatus(t,isArrival))}</dd></div>${rrCrowd(t,here)?`<div class="fact-row"><dt class="keylabel">Crowding</dt><dd class="infoval">${rrCrowdMarkup(t,here,true)}</dd></div>`:''}${t.type==='Regio'?`<div class="fact-row"><dt class="keylabel">Type</dt><dd class="infoval">${t.pattern==='AX'?'Airport Express':t.pattern==='RX'?'Regional Express':'Regional Sprinter'}</dd></div>`:''}<div class="fact-row"><dt class="keylabel">Operator</dt><dd class="infoval">${rrOpenAccessIdentity(t)??rrSystemLink(t.type,t.network,t)}</dd></div>${t.ring?'':`<div class="fact-row"><dt class="keylabel">Origin</dt><dd class="infoval">${rrStnLink(t.origin)}</dd></div>`}</dl>`;
 detail.innerHTML=`${ret?.previous?rrBackToTrainMarkup(ret.previous):ret?.journey?rrBackToJourneyMarkup():''}${summary}<div class="stops-heading">Calling at</div><div class="stop-list${here>0?' is-en-route':''}${rrFoldOpen.has(t.id)?' show-passed':''}${delayMinutes(t.status)?' has-disruptions':''}" style="--route:${rrTrainCss(t)};--route-travelled:var(--passed)">${stops}${rrRingContinues(t)}</div>${t.bus?'':rrCoachFormation(t)}`;
 if(ret?.previous)$('backToTrain').addEventListener('click',()=>{
  chooseTrain(ret.previous,true,ret.parent);
  detail.scrollTop=ret.scroll;
  detail.querySelector('.rr-through-call button')?.focus({preventScroll:true});
 });
 else if(ret?.journey)$('backToJourney').addEventListener('click',()=>rrReturnToJourney(ret));
 detail.querySelector('.rr-formation')?.addEventListener('click',event=>rrSelectCoach(event,t));
 rrFitFerrySpine();requestAnimationFrame(rrEnsureCoachVisible);
 detail.querySelector('.train-route-link')?.addEventListener('click',()=>fillRouteInfo(t.type,t.network,t.line,currentStation));
 detail.querySelector('.stop-fold-btn')?.addEventListener('click',e=>{const b=e.currentTarget,open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',open);b.innerHTML=rrEarlierLabel(open,b.dataset.count);open?rrFoldOpen.add(t.id):rrFoldOpen.delete(t.id);b.closest('.stop-list').classList.toggle('show-passed',open)});
 detail.querySelector('.rr-through-call .rr-train-link')?.addEventListener('click',()=>rrFollowThrough());
 detail.querySelectorAll(".stop-station").forEach(btn=>btn.addEventListener("click",()=>{const station=t.route[Number(btn.dataset.stopIndex)][0];const returnTrain={train:t,station:currentStation,boardMode:viewMode,journeyReturn:rrTrainReturn};setCurrentStation(station);fillStationInfo(station,returnTrain)}));
}
// A through working changes the train in the drawer only. Keep the original board
// and link each train back to the precise row (and any journey) it came from.
let rrTrainReturn=null;
function rrFollowThrough(expected=null){
 const previous=selectedTrain,link=previous&&!previous.bus&&rrThrough(previous)?.next,next=link?.train;
 if(!next||next.route[0][0]!==previous.route.at(-1)[0]||(expected&&expected!==rrTrainLink(next)))return false;
 // This is the same working even if today's first train has left but the next one hasn't.
 const hereTime=next.route[0][1],arrival=rrBookedArrival(previous,previous.route.length-1);
 const dayShift=Math.round((timeOrdinal(arrival)+link.dwell-timeOrdinal(hereTime))/1440);
 const throughDay=rrDay(dayShift,rrTrainDayBase(previous)).getTime();
 const row=rrWithBoardTime({...next,hereIndex:0,hereTime,isArrival:false,throughDay});
 const parent=rrTrainReturn,boardTrain=parent?.boardTrain||previous;
 chooseTrain(row,true,{previous,parent,boardTrain,scroll:detail.scrollTop});
 $('backToTrain')?.focus({preventScroll:true});
 return true;
}
function chooseTrain(t,openDrawer=true,ret=null){
 const replacement=rrRoadAt(t);
 if(replacement&&!t.bus)t=rrBusCall(replacement,t.hereIndex-replacement.start,!!t.isArrival);
 rrTrainReturn=ret&&{...ret,trainId:t.id};rrLocalSystem=null;rrFocusSystem=null;selectedJourney=null;selectedLegPaths=[];selectedRouteLine=null;selectedTrain=t;routeOutline=rrOutline(t);selectedPath=getTrainPath(t);selectedNames=t.route.map(r=>r[0]);routeColor=rrMapColor(t);manualTrace=false;fillDetails(t);detail.scrollTop=0;drawBoard();drawRoute();drawMap();if(openDrawer){app.classList.add('detail-open');requestAnimationFrame(()=>{resize();focusRoute()})}}
function clear(){rrLocalSystem=null;rrFocusSystem=null;selectedJourney=null;selectedLegPaths=[];selectedRouteLine=null;selectedTrain=null;selectedPath=[];selectedNames=currentStation?[currentStation]:[];manualTrace=false;routeWorld.replaceChildren();drawBoard();$('focusRoute').hidden=true;detail.innerHTML=`<div class="empty">Select ${viewMode==='arrivals'?'an arrival':'a departure'}.</div>`;app.classList.remove('detail-open');requestAnimationFrame(resize);drawMap()}
// The first traversal orients both lanes, even when the return leg runs backwards.
// Only the lookup key is undirected. Survey point IDs carry no direction.
const RR_ROUTE_WIDTH=5.5,RR_OUTLINED_ROUTE_WIDTH=6.5;
const RR_ROUTE_LABEL_CLEARANCE=7;   // half the 10 px route casing, plus 2 px of space
let rrJourneyEdges=new Map(),rrRouteRenderedScale=null;
const rrSharedBands=[];
function rrTrackKey(a,b){return a<b?`${a}:${b}`:`${b}:${a}`}
function rrTrackNormal(a,b){
 const p=P[a],q=P[b];
 const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1;
 return {x:-dy/len,y:dx/len};
}
function rrJourneyEdgeIndex(legs){
 const edges=new Map();
 for(const {path,color,outline} of legs){
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];if(a===b)continue;
   const key=rrTrackKey(a,b);
   let edge=edges.get(key);
   if(!edge){edge={a,b,colors:[],outline:true};edges.set(key,edge)}
   if(!edge.colors.includes(color))edge.colors.push(color);
   edge.outline&&=!!outline;   // hollow only where every leg on this track is an outline-badge train
  }
 }
 return edges;
}
function rrLaneNormalAt(edge,color){
 if(!edge||edge.colors.length<2)return null;
 const i=edge.colors.indexOf(color);if(i<0)return null;
 const side=i-(edge.colors.length-1)/2;
 if(!side)return null;
 const n=rrTrackNormal(edge.a,edge.b),sign=Math.sign(side);
 return {x:n.x*sign,y:n.y*sign};
}
function rrHighlightedRailLegs(){
 return selectedLegPaths.length?selectedLegPaths:[{path:selectedPath,color:routeColor,outline:routeOutline}];
}
function rrHighlightedWalks(){
 const paths=[];
 for(const {from,to} of selectedJourney?.walks||[]){
  const a=S.get(from)?.point,b=S.get(to)?.point;
  if(a!=null&&b!=null)paths.push([a,b]);
 }
 return paths;
}
function rrRouteStroke(d,stroke,outline,attributes={}){
 const path=se('path',{d,class:'route-line',stroke,...attributes});
 if(outline)path.style.strokeWidth=String(RR_OUTLINED_ROUTE_WIDTH);
 return path;
}
// Draw a continuous band through each bend. Bisect adjacent normals and
// bound the join at tight turns so a short survey edge cannot grow a spike.
function rrBandOffsets(points){
 const normals=points.slice(1).map((b,i)=>rrTrackNormal(points[i],b));
 return points.map((id,i)=>{
  const a=normals[i-1]||normals[0],b=normals[i]||a;
  const k=1/Math.max(1,1+a.x*b.x+a.y*b.y);
  return {x:P[id][0],y:P[id][1],dx:(a.x+b.x)*k,dy:(a.y+b.y)*k};
 });
}
// Keep offsets in screen pixels during a pinch, without rebuilding the route.
function rrFitSharedBands(sc){
 if(sc===rrRouteRenderedScale)return;
 rrRouteRenderedScale=sc;
 for(const {lane,offsets,shift} of rrSharedBands){
  const k=shift/Math.max(sc,1e-6);
  lane.setAttribute('d',offsets.map(({x,y,dx,dy},i)=>(i?'L':'M')+(x+dx*k)+' '+(y+dy*k)).join(''));
 }
}
function drawRoute(){rrShowFerries();
 routeWorld.replaceChildren();rrSharedBands.length=0;rrRouteRenderedScale=null;
 rrJourneyEdges=new Map();
 if(!selectedPath.length)return;
 for(const path of rrHighlightedWalks()){
  routeWorld.append(se('path',{d:makePath(path),class:'route-walking-link',fill:'none',
   stroke:RR_UI_CSS_COLOR('--ink'),'stroke-width':'2.25','stroke-dasharray':'3 4','vector-effect':'non-scaling-stroke',
   'pointer-events':'none'}));
 }
 if(selectedTrain){
  const here=rrTrainProgressIndex(selectedTrain);
  const boundary=routeStopPathEnds.get(selectedTrain.id)?.[here];
  if(here>0&&Number.isInteger(boundary)&&boundary>0&&boundary<selectedPath.length){
   // The boundary is recorded at the exact calling point, not the nearest
   // matching node elsewhere on a route that revisits the same tracks.
   routeWorld.append(
    rrRouteStroke(makePath(selectedPath.slice(0,boundary+1)),RR_UI_CSS_COLOR('--passed'),routeOutline),
    rrRouteStroke(makePath(selectedPath.slice(boundary)),rrVisibleServiceAccent(routeColor),routeOutline),
    ...(routeOutline?[se('path',{d:makePath(selectedPath),class:'route-line-core'})]:[])
   );
   return;
  }
 }
 const segments=rrHighlightedRailLegs();
 if(!selectedJourney||segments.length<2){
  const cores=[];
  for(const {path,color,outline} of segments){if(path.length<2)continue;
   routeWorld.append(rrRouteStroke(makePath(path),rrVisibleServiceAccent(color),outline??routeOutline));
   if(outline??routeOutline)cores.push(se('path',{d:makePath(path),class:'route-line-core'}));}
  routeWorld.append(...cores);   // after every coloured stroke, so branches of one hollow line join without seams
  return;
 }
 rrJourneyEdges=rrJourneyEdgeIndex(segments);
 const coloured=[],cores=[],drawn=new Set();
 for(const {path} of segments){
  let run=null;
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   if(a===b)continue;
   const edge=rrJourneyEdges.get(rrTrackKey(a,b));
   if(rrSea(a,b)||drawn.has(edge)){run=null;continue}
   drawn.add(edge);
   const {colors,outline}=edge;
   if(!run||run.outline!==outline||run.colors.length!==colors.length||colors.some((c,k)=>c!==run.colors[k])){
    run={colors,outline,points:[a]};
    coloured.push(run);
   }
   run.points.push(b);
  }
 }
 for(const {points,colors,outline} of coloured){
  const d=makePath(points),inks=colors.map(rrVisibleServiceAccent);
  const base=rrRouteStroke(d,inks[0],outline);
  routeWorld.append(base);
  if(inks.length>1){
   // A full-width underlay prevents a hairline gap even at fractional zoom.
   const width=RR_OUTLINED_ROUTE_WIDTH,band=width/inks.length,offsets=rrBandOffsets(points);
   base.style.strokeWidth=String(width);
   base.dataset.sharedColors=inks.join(',');
   for(let i=1;i<inks.length;i++){
    const lane=rrRouteStroke('',inks[i],false);
    rrSharedBands.push({lane,offsets,shift:(i+.5)*band-width/2});
    lane.style.strokeWidth=String(band);
    routeWorld.append(lane);
   }
  }
  if(outline)cores.push(se('path',{d,class:'route-line-core'}));
 }
 rrFitSharedBands(fit*zoom);
 routeWorld.append(...cores);
}
function rrProjectScreenPoint(x,y){const sc=fit*zoom;return{x:x*sc+offX,y:y*sc+offY}}
function resize(deferLabels=false){const w=container.clientWidth,h=container.clientHeight;if(w&&h&&w===W&&h===H)return;   // same size: the map is already drawn for it
 /* A new map size (the details panel opening or closing narrows the map, often after a station / route was focused) keeps the
    view: the same world point stays at the centre at the same scale. zoom and pan are relative to fit and the old size, so
    keeping them as they were moved the focused station thousands of px off the map at deep zoom (2026-11-22). */
 const old=W&&H&&zoom>1.000001?{sc:fit*zoom,cx:(W/2-offX)/(fit*zoom),cy:(H/2-offY)/(fit*zoom)}:null;
 W=w;H=h;if(!W||!H)return;pathsByType();map.setAttribute('viewBox',`0 0 ${W} ${H}`);fit=Math.max(0.001,Math.min((W-90)/graphWidth,(H-90)/graphHeight));
 if(old){zoom=Math.max(1,Math.min(rrMaxZoom(),old.sc/fit));const sc=fit*zoom;panX=W/2-old.cx*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-old.cy*sc-((H-graphHeight*sc)/2-minY*sc)}
 if(deferLabels===true){rrPlaceWorld();rrRedrawSoon(85)}else updateWorld()}
// At minimum scale, keep the entire country in view.
// When the network fits within the viewport, centre that axis instead of letting it drift.
function clampPan(){
 const sc=fit*zoom, margin=Math.max(32,Math.min(W,H)*0.45);
 const maxX=Math.max(0,(graphWidth*sc-W)/2+margin);
 const maxY=Math.max(0,(graphHeight*sc-H)/2+margin);
 panX=Math.min(maxX,Math.max(-maxX,panX));
 panY=Math.min(maxY,Math.max(-maxY,panY));
 if(zoom<=1.000001){panX=0;panY=0;}
}
/* Moving the map (user 2026-11-20: panning got slow, slower on phones). Every pointer / touch event used to redraw the whole
   map (all station marks, the name-placement search, a layout read) - several times a frame. Now a gesture only moves the
   map: the world is re-placed and the drawn marks and names are shifted (and scaled while zooming) with one transform; the
   full redraw runs once the gesture pauses, so zoom animation does not rebuild the station layer on each frame. */
let rrDrawnAt={x:0,y:0,sc:1},rrRedrawTimer=0,rrRedrawFrame=0;
// The deepest zoom (user 2026-11-20: "maximum extent of zoom in should show all station label"): a scale, not a factor - 60 px
// to the km on any screen (halts 1.2 km apart ~70 px apart, on a phone too); there every station in view is named.
function rrMaxZoom(){return Math.max(1,60/(RR_UNITS_PER_KM*(fit||1)))}
function rrPlaceWorld(){clampPan();const sc=fit*zoom;
 if(!rrIndoorView()){rrFitSharedBands(sc);for(const group of $('trainFerryPaths').children)group.fitRails?.(sc)}
 offX=(W-(graphWidth*sc))/2-minX*sc+panX;offY=(H-(graphHeight*sc))/2-minY*sc+panY;world.setAttribute('transform',`translate(${offX} ${offY}) scale(${sc})`);
 if(!rrIndoorView())rrEnsureTrackLayers(rrMapDetail());
 // Mouse drags and long wheel bursts can span many zoom levels without
 // pausing. Rebase before SVG text and halos become huge or drift offscreen.
 const k=sc/rrDrawnAt.sc;
 const dx=offX-k*rrDrawnAt.x+(k-1)*W/2,dy=offY-k*rrDrawnAt.y+(k-1)*H/2;
 // A pinch may start on an SVG label. Replacing that node mid-gesture
 // detaches the touch target; its move/end events stop bubbling to the map.
 if(!touchGesture&&(k>1.9||k<.53||Math.abs(dx)>W*.72||Math.abs(dy)>H*.72))rrRedrawSoon();
 const t=Math.abs(k-1)<1e-9&&offX===rrDrawnAt.x&&offY===rrDrawnAt.y?'':`translate(${offX} ${offY}) scale(${k}) translate(${-rrDrawnAt.x} ${-rrDrawnAt.y})`;
 layer.setAttribute('transform',t);labels.setAttribute('transform',t);tooltip.style.display='none';$('zoomOut').disabled=zoom<=1.000001}
function rrCancelMapRedraw(){clearTimeout(rrRedrawTimer);cancelAnimationFrame(rrRedrawFrame);rrRedrawTimer=rrRedrawFrame=0}
function rrRedraw(){rrCancelMapRedraw();if(!rrIndoorView())rrFitSharedBands(fit*zoom);drawMap()}
function rrRedrawSoon(pause=0){clearTimeout(rrRedrawTimer);if(pause)rrRedrawTimer=setTimeout(rrRedraw,pause);else if(!rrRedrawFrame)rrRedrawFrame=requestAnimationFrame(rrRedraw)}
function updateWorld(){rrPlaceWorld();rrRedraw()}
{const drawMap0=drawMap;drawMap=function(){drawMap0();rrApplySystemFocus()}}   // every redraw keeps the network focus
// Point and segment collision checks in screen pixels.
const ctx=document.createElement('canvas').getContext('2d');
// A screen-space grid for the name placement (2026-11-22 load/zoom profile): each candidate spot asked every on-screen
// segment, dot and placed name whether it was in the way. The grid hands a test only the items whose box shares a cell with
// the queried box, so the same predicates give the same answers. Boxes are clamped to just beyond the map.
function rrScreenGrid(){
 const cellSize=48,cells=new Map(),minEdge=-cellSize,maxX=W+cellSize,maxY=H+cellSize;
 const lower=(a,b)=>Math.floor(Math.max(minEdge,Math.min(a,b))/cellSize);
 const upper=(a,b,limit)=>Math.floor(Math.min(limit,Math.max(a,b))/cellSize);
 return{
  add(x0,y0,x1,y1,value){
   const xMin=lower(x0,x1),xMax=upper(x0,x1,maxX),yMin=lower(y0,y1),yMax=upper(y0,y1,maxY);
   for(let x=xMin;x<=xMax;x++)for(let y=yMin;y<=yMax;y++){
    const key=(x+2)*65536+y+2;
    let cell=cells.get(key);
    if(!cell)cells.set(key,cell=[]);
    cell.push(value);
   }
  },
  some(x0,y0,x1,y1,predicate){
   const xMin=lower(x0,x1),xMax=upper(x0,x1,maxX),yMin=lower(y0,y1),yMax=upper(y0,y1,maxY);
   for(let x=xMin;x<=xMax;x++)for(let y=yMin;y<=yMax;y++){
    const cell=cells.get((x+2)*65536+y+2);
    if(cell)for(const value of cell)if(predicate(value))return true;
   }
   return false;
  }
 };
}
function rectOverlap(a,b,g=5){return a.x-g<b.x+b.w && a.x+a.w+g>b.x && a.y-g<b.y+b.h && a.y+a.h+g>b.y}
function inRect(x,y,r){return x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h}
function lineRect(x1,y1,x2,y2,r){
 const dx=x2-x1,dy=y2-y1;
 let start=0,end=1;
 if(Math.abs(dx)<1e-8){
  if(x1<r.x||x1>r.x+r.w)return false;
 }else{
  const left=(r.x-x1)/dx,right=(r.x+r.w-x1)/dx;
  start=Math.max(start,Math.min(left,right));
  end=Math.min(end,Math.max(left,right));
  if(start>end)return false;
 }
 if(Math.abs(dy)<1e-8)return y1>=r.y&&y1<=r.y+r.h;
 const top=(r.y-y1)/dy,bottom=(r.y+r.h-y1)/dy;
 return Math.max(start,Math.min(top,bottom))<=Math.min(end,Math.max(top,bottom));
}
// Two-line candidates are measured in screen pixels and attached to the actual dot.
// Airport glyph: the RR airport pictogram is a font character (U+2708 in fonts/RRGlyphs.woff), one no-break space after the name
// (user 2026-11-20) so it never wraps onto a line of its own. Map labels add it before they are measured; elsewhere an observer adds it.
// Stations that serve an airport: every name with Airport / Aeroport, and the stations the old Mainline map marks with the airport
// symbol (RR Mainline Map, 7 Nov 2026: Chiangkou, now Jiangkou; Findel; Cartier; Cosgrove). Its Newport mark is Newport Airport now
// (its own station since 2026-11-19): Newport itself has no plane (user 2026-11-20).
const RR_AIR='\u00a0\u2708',RR_AIRPORT_LINKS=new Set(STATIONS.filter(s=>s.conn?.some(c=>c[0]==='airport')).map(s=>s.name));
function rrIsAirport(n){return /\bAirport\b|^A\u00e9roport\b/.test(n)||RR_AIRPORT_LINKS.has(n)}
// a station name inside a longer text (via lists, 'Towards ...'): the observer only marks text that is a name on its own
function rrStnText(n){return rrIsAirport(n)?n+RR_AIR:n}
function splitName(name){
 const parts=name.split(' ');
 if(parts.length<2)return [[name]];
 let best=null, score=Infinity;
 for(let i=1;i<parts.length;i++){
  const a=parts.slice(0,i).join(' '),b=parts.slice(i).join(' ');
  const diff=Math.abs(a.length-b.length), largest=Math.max(a.length,b.length);
  const rank=largest*2+diff;
  if(rank<score){score=rank;best=[a,b]}
 }
 const single=[name],two=best;
 return name.length>=13?[two,single]:[single,two];
}
// Calling-point dots follow their leg's service colour. Interchanges get
// white centres and service-coloured outlines, with split outlines for transfers
// between differently coloured services.
function journeyStationColors(journey){
 const byStation=new Map();
 if(!journey)return byStation;
 for(const leg of journey.legs){
  const color=rrMapColor(leg.train);
  for(const [name] of leg.train.route.slice(leg.fromIdx,leg.toIdx+1)){
   const colors=byStation.get(name)||[];
   if(!colors.includes(color)){colors.push(color);byStation.set(name,colors)}
  }
 }
 return byStation;
}
// Derive split-ring orientation from the highlighted route geometry.
// Opposing/branching legs get one semicircle facing each line. If both legs
// overlap on the same track, the coloured semicircles instead face their
// corresponding half-width lanes, so a line never touches the wrong colour.
function rrJourneyLegOutwardTangent(path,atEnd){
 if(!path||path.length<2)return null;
 const at=atEnd?path.length-1:0,p=P[path[at]];
 for(let i=at+(atEnd?-1:1);i>=0&&i<path.length;i+=atEnd?-1:1){
  const q=P[path[i]],dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy);
  if(length>1e-5)return {x:dx/length,y:dy/length};
 }
 return null;
}
function rrInterchangeStartAngle(inboundRay,outboundRay,sharedLaneNormal=null){
 if(sharedLaneNormal)return Math.atan2(sharedLaneNormal.y,sharedLaneNormal.x)-Math.PI/2;
 if(!inboundRay||!outboundRay)return Math.PI/2;
 const dx=inboundRay.x-outboundRay.x,dy=inboundRay.y-outboundRay.y;
 // The incoming semicircle faces the incoming line and the outgoing one
 // faces the outgoing line; never rotate the colours by a fixed angle.
 if(Math.hypot(dx,dy)>1e-5)return Math.atan2(dy,dx)-Math.PI/2;
 return Math.atan2(-inboundRay.y,inboundRay.x)-Math.PI/2;
}
function journeyInterchangeMarkers(journey){
 const interchanges=new Map();
 if(!journey)return interchanges;
 for(let i=0;i<journey.legs.length-1;i++){
  const inbound=journey.legs[i],outbound=journey.legs[i+1];
  if(inbound.to!==outbound.from)continue;
  if(inbound.to!==outbound.from)continue;
  const colorA=rrMapColor(inbound.train),colorB=rrMapColor(outbound.train);
  const aPath=selectedJourney===journey?selectedLegPaths[i]?.path:getSegmentPath(inbound.train,inbound.from,inbound.to);
  const bPath=selectedJourney===journey?selectedLegPaths[i+1]?.path:getSegmentPath(outbound.train,outbound.from,outbound.to);
  const inboundRay=rrJourneyLegOutwardTangent(aPath,true);
  const outboundRay=rrJourneyLegOutwardTangent(bPath,false);
  // A repeated edge immediately beside the transfer station means both
  // services touch the same side. Use the lane's actual side to orient the ring.
  const aNode=aPath?.at(-1),aPrev=aPath?.at(-2);
  const bNode=bPath?.[0],bNext=bPath?.[1];
  const sameEdge=aNode===bNode&&aPrev===bNext&&aPrev!==undefined;
  const edge=sameEdge?rrJourneyEdges.get(rrTrackKey(aNode,aPrev)):null;
  const sharedNormal=sameEdge&&colorA!==colorB?rrLaneNormalAt(edge,colorA):null;
  interchanges.set(inbound.to,{
   colors:colorA===colorB?[colorA]:[colorA,colorB],
   startAngle:rrInterchangeStartAngle(inboundRay,outboundRay,sharedNormal),
   inboundRay,outboundRay,sharedEdge:!!sharedNormal
  });
 }
 return interchanges;
}
// Draw two open, 180-degree strokes so the white centre has no dividing line.
// Both strokes sit within the existing station-dot outer diameter.
// A journey's change station: one ring in the neutral ink, like the map's interchange dots (user 2026-11-20: not the two lines'
// colours); the lines arriving and leaving carry the colours.
function appendInterchangeDot(group,x,y,r){
 const edge=2.4,innerRadius=r-edge/2;
 group.append(se('circle',{cx:x,cy:y,r:innerRadius,fill:RR_UI_CSS_COLOR('--surface'),stroke:RR_UI_CSS_COLOR('--ink'),'stroke-width':edge,'pointer-events':'none','class':'rr-change-ring'}));
}
function appendStationDisc(group,x,y,r,colors,opacity=1,startAngle=Math.PI/2){
 colors=colors.map(rrVisibleServiceAccent);
 const attrs={'pointer-events':'none'};
 if(opacity!==1)attrs['fill-opacity']=opacity;
 if(colors.length===1){
  group.append(se('circle',{cx:x,cy:y,r,fill:colors[0],...attrs}));
  return;
 }
 const step=2*Math.PI/colors.length;
 for(let i=0;i<colors.length;i++){
  const start=startAngle+i*step,end=start+step;
  const x1=x+r*Math.cos(start),y1=y+r*Math.sin(start);
  const x2=x+r*Math.cos(end),y2=y+r*Math.sin(end);
  const d=`M ${x} ${y} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
  group.append(se('path',{d,fill:colors[i],...attrs}));
 }
}
let rrPendingMapFocus=null;
// A station mark's exact outline in screen pixels, read from what was drawn (no layout read): a capsule - a segment and a radius
// (a dot is a capsule of length 0), stroke and halo included. Name placement tests every name against these outlines.
function rrMarkShape(g,x,y){let r=0,m=null;
 for(const e of g.children){if(e.classList.contains('mapnode'))continue;const sw=+(e.getAttribute('stroke-width')||0)/2;
  if(e.tagName==='rect'){const w=+e.getAttribute('width'),h=+e.getAttribute('height'),a=+(/rotate\(([-\d.e]+)/.exec(e.getAttribute('transform'))?.[1]||0)*Math.PI/180,k=Math.max(0,(h-w)/2);
   if(!m||w/2+sw>m.r)m={x1:x+k*Math.sin(a),y1:y-k*Math.cos(a),x2:x-k*Math.sin(a),y2:y+k*Math.cos(a),r:w/2+sw}}
  else r=Math.max(r,(e.tagName==='circle'?+e.getAttribute('r'):+(/A ([\d.]+)/.exec(e.getAttribute('d'))?.[1]||0))+sw)}
 return m&&m.r>=r?m:{x1:x,y1:y,x2:x,y2:y,r:Math.max(r,m?.r||0)}}
// Gap in px from a box to a mark outline (negative: the box covers the mark).
function rrMarkGap(b,m){const rd=(x,y)=>Math.hypot(Math.max(b.x-x,0,x-b.x-b.w),Math.max(b.y-y,0,y-b.y-b.h));
 if(m.x1===m.x2&&m.y1===m.y2)return rd(m.x1,m.y1)-m.r;
 if(lineRect(m.x1,m.y1,m.x2,m.y2,b))return -m.r;
 const ps=(px,py)=>{const dx=m.x2-m.x1,dy=m.y2-m.y1,t=Math.max(0,Math.min(1,((px-m.x1)*dx+(py-m.y1)*dy)/(dx*dx+dy*dy)));return Math.hypot(px-m.x1-t*dx,py-m.y1-t*dy)};
 return Math.min(rd(m.x1,m.y1),rd(m.x2,m.y2),ps(b.x,b.y),ps(b.x+b.w,b.y),ps(b.x,b.y+b.h),ps(b.x+b.w,b.y+b.h))-m.r}
// Length of a segment inside a box (0 when it misses it).
function rrClipLen(x1,y1,x2,y2,r){let t0=0,t1=1;const dx=x2-x1,dy=y2-y1;
 for(const [p,q] of [[-dx,x1-r.x],[dx,r.x+r.w-x1],[-dy,y1-r.y],[dy,r.y+r.h-y1]]){if(Math.abs(p)<1e-8){if(q<0)return 0}else{const t=q/p;if(p<0){if(t>t1)return 0;t0=Math.max(t0,t)}else{if(t<t0)return 0;t1=Math.min(t1,t)}}}
 return t0<t1?(t1-t0)*Math.hypot(dx,dy):0}
// The nearest edge of the text block is five CSS pixels from the visible
// station outline (including a halo or a rotated Local platform capsule).
const RR_STATION_LABEL_GAP=5,RR_CALL_RADIUS=5.8;
function rrLabelBox(s,dir,width,height){
 const dx=dir[0]==='E'?1:dir[0]==='W'?-1:0,dy=dir.endsWith('N')?-1:dir.endsWith('S')?1:0;
 const k=dx&&dy?Math.SQRT1_2:1,m=s.m;
 const box=d=>({x:s.sx+dx*k*d-(1-dx)*width/2,y:s.sy+dy*k*d-(1-dy)*height/2,w:width,h:height});
 const near=m.r+RR_STATION_LABEL_GAP;
 if(m.x1===m.x2&&m.y1===m.y2)return box(near);
 // Along each ray the gap to a centred capsule increases monotonically.
 let lo=near,hi=near+Math.hypot(m.x1-m.x2,m.y1-m.y2)/2;
 for(let i=0;i<14;i++){const d=(lo+hi)/2;if(rrMarkGap(box(d),m)<RR_STATION_LABEL_GAP)lo=d;else hi=d}
 return box(hi);
}
// Index the fixed railway once in map units. Query only track near a proposed label.
let rrLabelRailIndex;
function rrLabelTracks(scale,ox,oy){
 const size=24,cell=x=>Math.floor(x/size);
 if(!rrLabelRailIndex){
  rrLabelRailIndex=new Map();
  for(const e of E){
   const [a,b]=P[e[0]],[c,d]=P[e[1]];
   for(let i=cell(Math.min(a,c));i<=cell(Math.max(a,c));i++)for(let j=cell(Math.min(b,d));j<=cell(Math.max(b,d));j++){
    const key=i*65536+j;let group=rrLabelRailIndex.get(key);
    if(!group)rrLabelRailIndex.set(key,group=[]);
    group.push(e);
   }
  }
 }
 const extra=rrScreenGrid();
 return {add:extra.add,some(x,y,r,b,test){
  if(extra.some(x,y,r,b,test))return true;
  const left=(x-ox)/scale,right=(r-ox)/scale,top=(y-oy)/scale,bottom=(b-oy)/scale;
  for(let i=cell(left);i<=cell(right);i++)for(let j=cell(top);j<=cell(bottom);j++){
   const group=rrLabelRailIndex.get(i*65536+j);
   if(!group)continue;
   for(const e of group){
    const a=P[e[0]],c=P[e[1]];
    if(Math.max(a[0],c[0])<left||Math.min(a[0],c[0])>right||Math.max(a[1],c[1])<top||Math.min(a[1],c[1])>bottom)continue;
    if(cell(Math.max(left,Math.min(a[0],c[0])))!==i||cell(Math.max(top,Math.min(a[1],c[1])))!==j)continue;
    if(test([a[0]*scale+ox,a[1]*scale+oy,c[0]*scale+ox,c[1]*scale+oy]))return true;
   }
  }
  return false;
 }};
}
// The rail bearings belong to the immutable graph, independent of pan, zoom and theme.
const rrLabelDirectionCache=new Map();
function rrLabelAcross(s){
 const cached=rrLabelDirectionCache.get(s.point);
 if(cached)return cached;
 // All 8 label positions, best first: the one with the widest open angle between the lines
 // that meet at this dot (across a plain line, into the free quadrant at a junction).
 const nb=rrStationNeighbours.get(s.point);if(!nb?.length)return null;
 const ang=nb.map(v=>Math.atan2(P[v][1]-P[s.point][1],P[v][0]-P[s.point][0]));
 const DIR={E:0,ES:45,S:90,WS:135,W:180,WN:225,N:270,EN:315};
 const clear=a=>Math.min(...ang.map(b=>{const d=Math.abs(((a*Math.PI/180-b)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);return d}));
 const room=Object.fromEntries(Object.entries(DIR).map(([dir,a])=>[dir,clear(a)]));
 const order=Object.keys(DIR).sort((x,y)=>x.length-y.length||room[y]-room[x]);
 rrLabelDirectionCache.set(s.point,order);
 return order;
}
const rrStopNamesByPoint=new Map();
for(const s of STATIONS){
 if(!rrStopNamesByPoint.has(s.point))rrStopNamesByPoint.set(s.point,[]);
 rrStopNamesByPoint.get(s.point).push(s.name);
}
function rrTripFocus(){
 if(!(selectedTrain||selectedJourney||selectedRouteLine))return null;
 const calls=new Set(selectedNames),key=new Map(),changes=new Set();
 const tm=(t,i)=>String(t.route[i][1]).split(' ')[0];
 if(selectedJourney){
  const L=selectedJourney.legs;
  key.set(L[0].from,tm(L[0].train,L[0].fromIdx));
  key.set(L[L.length-1].to,tm(L[L.length-1].train,L[L.length-1].toIdx));
  for(let i=0;i<L.length-1;i++){
   if(L[i].to!==L[i+1].from)continue;
   changes.add(L[i].to);
   key.set(L[i].to,tm(L[i].train,L[i].toIdx)+' – '+tm(L[i+1].train,L[i+1].fromIdx));
  }
  for(const {from,to} of selectedJourney.walks||[]){changes.add(from);changes.add(to)}
 }else{
  const t=selectedTrain||selectedRouteLine,r=t.route;
  if(!selectedTrain){for(const n of rrRouteEnds.line===t?rrRouteEnds.names:[r[0][0],r[r.length-1][0]])key.set(n,'')}   // a whole line: termini named (every branch's), no times
  else{key.set(r[0][0],tm(t,0));key.set(r[r.length-1][0],tm(t,r.length-1))}
  const h=r.findIndex(x=>x[0]===currentStation);if(h>=0&&selectedTrain)key.set(currentStation,tm(t,h));
 }
 const through=new Set();
 for(const point of selectedPath){
  const names=rrStopNamesByPoint.get(point);
  if(names)for(const n of names)if(!calls.has(n))through.add(n);
 }
 return {calls,key,changes,through};
}
// A station chosen on the map (its dot or its name) is shown in the timetable panel: on a phone the map and the timetable are
// separate screens, so the phone switches to the timetable (user 2026-11-20: "when i click station on map why no station
// selection on left panel?").
function rrPickStationOnMap(name){
 if(app.classList.contains('folded'))rrSetFolded(false);
 setCurrentStation(name);
 if(app.classList.contains('phone-map')&&matchMedia('(max-width:750px)').matches)rrSetPhoneView(false);
}
const RR_MAP_LABELS = new Set(LABELS);
const rrTrunkStations = new Set(TRAINS.filter(t => t.type === 'Max' || t.type === 'VIA').flatMap(t => t.route.map(([name]) => name)));
function rrZoomTier(s) {
 if (RR_MAP_LABELS.has(s.name) || NATIONAL_HUBS.has(s.name)) return 0;
 if(s.terminus_mask&1)return 0;
 if(rrExpressStations.has(s.name)&&s.terminus_mask&2)return 1;
 if(s.terminus_mask&2)return 2;
 if(s.terminus_mask&4)return 3;
 if (rrTrunkStations.has(s.name)) return 1;
 if (s.sys.includes('M') || rrExpressStations.has(s.name) || s.sys.includes('R') && s.sys.length > 1) return 2;
 if (s.sys.includes('R')) return 3;
 return 4;
}
const RR_RAIL_REGION_NAME_MIN_PX_PER_KM = 2;
function rrCanShowRailRegionNames() {
 return fit * zoom * RR_UNITS_PER_KM >= RR_RAIL_REGION_NAME_MIN_PX_PER_KM;
}
// Names keep off the sea. The coast is detailed, so a point is tested only against the shore
// at its own height (bands of 4 map units), never against the whole country.
let rrCoastBands;
function rrOnLand(x, y) {
 if (!rrCoastBands) {
  rrCoastBands = new Map();
  for (const ring of GRAPH.land || []) ring.forEach((a, i) => {
   const b = ring[(i + 1) % ring.length], last = Math.floor(Math.max(a[1], b[1]) / 4);
   for (let k = Math.floor(Math.min(a[1], b[1]) / 4); k <= last; k++) {
    if (!rrCoastBands.has(k)) rrCoastBands.set(k, []);
    rrCoastBands.get(k).push([...a, ...b, ring]);
   }
  });
 }
 let inside = false, current;   // ring by ring: an island in a lagoon lies inside two rings
 for (const [ax, ay, bx, by, ring] of rrCoastBands.get(Math.floor(y / 4)) || []) {
  if (ring !== current) { if (inside) return true; current = ring; }
  if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
 }
 return inside;
}
// Names keep off lakes too: only the lakes drawn now whose box holds the point are tested (non-zero fill, as drawn).
function rrInLake(x, y) {
 let winding = 0;
 for (const lake of rrLakes) {
  if (lake.level > rrWaterLevel || x < lake.x0 || x > lake.x1 || y < lake.y0 || y > lake.y1) continue;
  const ring = lake.points;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
   const [ax, ay] = ring[j], [bx, by] = ring[i];
   if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) winding += by > ay ? 1 : -1;
  }
 }
 return winding !== 0;
}
function rrLayoutRailRegionNames(placedGrid, dotGrid, segGrid, overlays) {
 const groups = GRAPH.railRegionLabelAnchors;
 if (!groups?.length || !rrCanShowRailRegionNames()) return;
 const boundaryGrid = rrScreenGrid();
 for (const path of GRAPH.railRegionBoundaries) {
  for (let i = 1; i < path.length; i++) {
   const a = rrProjectScreenPoint(...path[i - 1]), b = rrProjectScreenPoint(...path[i]);
   boundaryGrid.add(a.x, a.y, b.x, b.y, [a.x, a.y, b.x, b.y]);
  }
 }
 const scale = fit * zoom;
 const boxIsClear = (box, allowMinorOverlap) => {
  const {x,y,w,h} = box;
  const {cx,cy,tx,ty,nx,ny,halfWidth,halfHeight} = box;
  const local = (px,py) => [(px-cx)*tx+(py-cy)*ty, (px-cx)*nx+(py-cy)*ny];
  const rect = {x:-halfWidth,y:-halfHeight,w:2*halfWidth,h:2*halfHeight};
  const crosses = ([a,b,c,d]) => lineRect(...local(a,b),...local(c,d),rect);
  if (x < 12 || y < 12 || x+w > W-12 || y+h > H-12) return false;
  if (overlays.some(p => rrRegionLabelOverlap(box,p,5))) return false;
  if (placedGrid.some(x-5,y-5,x+w+5,y+h+5,p =>
   !p.dead && (!allowMinorOverlap || p.required) && rrRegionLabelOverlap(box,p,4))) return false;
  if (dotGrid.some(x-5,y-5,x+w+5,y+h+5,v => {
   if (v.hidden) return false;
   const {x1,y1,x2,y2,r} = v.m;
   const [a,b] = local(x1,y1), [c,d] = local(x2,y2);
   return rrMarkGap(rect,{x1:a,y1:b,x2:c,y2:d,r}) < 2;
  })) return false;
  if ((!allowMinorOverlap || selectedPath.length) && segGrid.some(x,y,x+w,y+h,crosses)) return false;
  if (boundaryGrid.some(x,y,x+w,y+h,crosses)) return false;
  const insideLand = (along, across) => {
   const px = (cx+along*tx+across*nx-offX)/scale, py = (cy+along*ty+across*ny-offY)/scale;
   return rrOnLand(px, py) && !rrInLake(px, py);
  };
  return insideLand(0,0) && [-halfWidth,halfWidth].every(along =>
   [-halfHeight,halfHeight].every(across => insideLand(along,across)));
 };
 const result = se('g',{'class':'rail-region-names'}), displaced = new Set(), namedRegions = new Map();
 const language = document.documentElement.lang;
 for (const [regions, anchors] of groups) {
  const names = regions.map(name => (language === 'fr' ? rrFrenchText(name) : name).toLocaleUpperCase(language));
  ctx.font = "400 12px 'RR Glyphs',Frutiger,Arial";
  const halfWidths = names.map(name => Math.ceil(ctx.measureText(name).width+4)/2);
  const nearby = [];
  for (const [x,y,nx,ny] of anchors) {
   const center = rrProjectScreenPoint(x,y);
   if (center.x < 16 || center.y < 16 || center.x > W-16 || center.y > H-16) continue;
   nearby.push({center,nx,ny,priority:(center.x-W/2)**2+(center.y-H/2)**2});
  }
  nearby.sort((a,b) => a.priority-b.priority);
  search: for (const fallback of [false,true]) for (const {center,nx,ny} of nearby) {
   // Use one direction for both names, keeping them upright when the border
   // is read from left to right. The normal still identifies each territory.
   const sign = ny >= 0 ? 1 : -1;
   const tx = ny*sign, ty = -nx*sign;
   const angle = Math.atan2(ty,tx)*180/Math.PI;
   const halfHeight = 7.5;
   for (const gap of [3,5,8,12,16]) {
    const d = halfHeight+gap;
    const pair = halfWidths.map((halfWidth,i) => {
     const side = i ? -1 : 1;
     const cx = center.x+side*d*nx, cy = center.y+side*d*ny;
     const halfX = Math.abs(tx)*halfWidth+Math.abs(nx)*halfHeight;
     const halfY = Math.abs(ty)*halfWidth+Math.abs(ny)*halfHeight;
     return {cx,cy,tx,ty,nx,ny,halfWidth,halfHeight,x:cx-halfX,y:cy-halfY,w:2*halfX,h:2*halfY,required:true};
    });
    if (pair.some((box,i) => namedRegions.get(regions[i])?.some(([x,y]) => Math.hypot(box.cx-x,box.cy-y)<105))) continue;
    if (!pair.every(box => boxIsClear(box,fallback))) continue;
    const group = se('g',{'data-rail-border':regions.join(' / ')});
    pair.forEach((box,i) => {
     const {cx,cy,x,y,w,h} = box;
     const text = se('text',{class:'rail-region-name',transform:`translate(${cx} ${cy}) rotate(${angle})`,
     'text-anchor':'middle','dominant-baseline':'central'});
     text.textContent = names[i];
     group.append(text);
     const placed = namedRegions.get(regions[i]) || [];
     placed.push([cx,cy]);
     namedRegions.set(regions[i],placed);
     if (fallback) placedGrid.some(x-5,y-5,x+w+5,y+h+5,p => {
      if (!p.dead && !p.required && rrRegionLabelOverlap(box,p,4)) displaced.add(p);
      return false;
     });
     placedGrid.add(x,y,x+w,y+h,box);
    });
    result.append(group);
    break search;
   }
  }
 }
 return {result,displaced};
}
function rrRegionLabelOverlap(a,b,pad) {
 if (!rectOverlap(a,b,pad)) return false;
 const other = b.cx === undefined
  ? {cx:b.x+b.w/2,cy:b.y+b.h/2,tx:1,ty:0,nx:0,ny:1,halfWidth:b.w/2,halfHeight:b.h/2}
  : b;
 const radius = (r,x,y) => Math.abs(r.tx*x+r.ty*y)*r.halfWidth + Math.abs(r.nx*x+r.ny*y)*r.halfHeight;
 return [[a.tx,a.ty],[a.nx,a.ny],[other.tx,other.ty],[other.nx,other.ny]].every(([x,y]) =>
  Math.abs((a.cx-other.cx)*x+(a.cy-other.cy)*y) < radius(a,x,y)+radius(other,x,y)+pad);
}

// Treat the surveyed platforms of one interchange as stops of the same station.
const rrLinkedLocalStations=new Set((GRAPH.platformConnections||[]).map(link=>link.station));

// In the overview, a linked Local interchange sits on the crossing of its
// surveyed tracks. A selected service still marks its own boarding point.
const rrLocalPlatformCrossings=new Map();
if(typeof RR_PATTERNS!=='undefined'&&rrLinkedLocalStations.size){
 const linesByStation=new Map();
 for(const pattern of RR_PATTERNS){
  if(pattern.type!=='Local'||pattern.pat!=='L'||pattern.dir!==1||!GRAPH.paths[pattern.mp])continue;
  for(const name of pattern.stops){
   const station=S.get(name);
   if(!station?.gisPoint||!rrLinkedLocalStations.has(station.station_id))continue;
   if(!linesByStation.has(name))linesByStation.set(name,new Map());
   linesByStation.get(name).set(pattern.net+'|'+pattern.line,pattern);
  }
 }
 const range=GRAPH.unitsPerKilometre??(1.93/.857);
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
 for(const [name,patterns] of linesByStation){
  if(patterns.size<2)continue;
  const [x,y]=S.get(name).gisPoint,nearby={x:x-range,y:y-range,w:2*range,h:2*range};
  const paths=[...patterns.values()].map(pattern=>{
   const points=rrMapPath(pattern.mp).map(point=>P[point]),segments=[];
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    if(lineRect(...a,...b,nearby))segments.push([a,b]);
   }
   return segments;
  });
  let distance=range;
  for(let i=0;i<paths.length;i++)for(let j=i+1;j<paths.length;j++){
   for(const [a,b] of paths[i])for(const [c,d] of paths[j]){
    const u=[b[0]-a[0],b[1]-a[1]],v=[d[0]-c[0],d[1]-c[1]],w=[c[0]-a[0],c[1]-a[1]];
    const determinant=cross(u,v);
    if(Math.abs(determinant)<=.15*Math.hypot(...u)*Math.hypot(...v))continue;
    const t=cross(w,v)/determinant,q=cross(w,u)/determinant;
    if(t<0||t>1||q<0||q>1)continue;
    const point=[a[0]+t*u[0],a[1]+t*u[1]],gap=Math.hypot(point[0]-x,point[1]-y);
    if(gap<distance){distance=gap;rrLocalPlatformCrossings.set(name,point)}
   }
  }
 }
}

let rrStationBuckets,rrStationWindow,rrStationSlice;
function rrStationsHere(callPoints){
 const order=window.RR_DOT_ORDER;
 if(!rrStationBuckets){
  const cells=new Map();
  for(let i=0;i<order.length;i++){
   const s=order[i],base=s.gisPoint||P[s.point]||[s.x,s.y];
   const pts=[base,P[s.point],rrLocalPlatformCrossings.get(s.name),...(s.endpoints||[]).map(([k])=>P[k])].filter(Boolean);
   const id=Math.floor(base[0]/70)*65536+Math.floor(base[1]/70);
   let cell=cells.get(id);
   if(!cell)cells.set(id,cell={...rrBounds(pts),indices:[]});
   for(const [x,y] of pts){
    cell.x0=Math.min(cell.x0,x);cell.y0=Math.min(cell.y0,y);
    cell.x1=Math.max(cell.x1,x);cell.y1=Math.max(cell.y1,y);
   }
   cell.indices.push(i);
  }
  rrStationBuckets=[...cells.values()];
 }
 if(rrStationWindow!==rrWindow){
  rrStationWindow=rrWindow;
  const indices=[];
  for(const cell of rrStationBuckets)if(rrInWindow(cell))indices.push(...cell.indices);
  rrStationSlice=indices.length===order.length?order:indices.sort((a,b)=>a-b).map(i=>order[i]);
 }
 if(!callPoints.size||rrStationSlice===order)return rrStationSlice;
 const extra=[];
 for(const [name,idx] of callPoints){
  const p=P[idx],s=S.get(name);
  if(p&&s&&rrInWindow({x0:p[0],y0:p[1],x1:p[0],y1:p[1]})&&!rrStationSlice.includes(s))extra.push(s);
 }
 return extra.length?rrStationSlice.concat(extra):rrStationSlice;
}
const rrMapTextCache=new Map();
document.fonts?.addEventListener('loadingdone',()=>rrMapTextCache.clear());
// At national scale a single name can span thousands of rail segments.
// Reuse only the rail intersection result, never a placement decision.
// The fixed rail index is immutable. The projected extra segments include
// the visible ferry approaches. Keep at most one overview in memory.
let rrOverviewTrackKey,rrOverviewTrackHits;
function drawMap(){if(rrIndoorView()){rrDrawnAt={x:offX,y:offY,sc:fit*zoom};layer.removeAttribute('transform');labels.removeAttribute('transform');return}rrShowFerries();
 if(!W||!H)return;
 const mapDetail=rrMapDetail();
 rrEnsureTrackLayers(mapDetail);
 if(map.dataset.detail!==String(mapDetail))map.dataset.detail=String(mapDetail);
 rrDrawnTheme=document.documentElement.dataset.theme;
 rrDrawnAt={x:offX,y:offY,sc:fit*zoom};layer.removeAttribute('transform');labels.removeAttribute('transform');
 drawLocalColours();
 const focusedStation=document.activeElement?.classList?.contains('mapnode')?document.activeElement.getAttribute('aria-label'):rrPendingMapFocus;
 rrPendingMapFocus=null;
 layer.replaceChildren();labels.replaceChildren();tooltip.style.display='none';
 const sc=fit*zoom,visible=[];
 const rrTrip=rrTripFocus();app.classList.toggle('trip-focus',!!rrTrip);
 // Avoid putting enlarged labels beneath the map legend or zoom controls.
 const mapBounds=container.getBoundingClientRect();
 const overlayRects=[...container.querySelectorAll('.map-legend,.zoom-control')]
  .map(el=>{const b=el.getBoundingClientRect();return {x:b.left-mapBounds.left,y:b.top-mapBounds.top,w:b.width,h:b.height}})
  .filter(r=>r.w>0&&r.h>0);
 const selectedSet=new Set(selectedNames);
 const callPoints=new Map(Object.entries((selectedTrain||selectedRouteLine)?.callPoints||{}));
 for(const leg of selectedJourney?.legs||[]){
  for(const [name,point] of Object.entries(leg.train.callPoints||{})){
   if(leg.train.route.slice(leg.fromIdx,leg.toIdx+1).some(call=>call[0]===name))callPoints.set(name,point);
  }
 }
 const progressIndex=selectedTrain?rrTrainProgressIndex(selectedTrain):0;
 const passedStationNames=new Set(progressIndex>0?selectedTrain.route.slice(0,progressIndex).map(([name])=>name):[]);
 const passedTrainColor=progressIndex>0?rrTraveledColor(routeColor):null;
 const legStationColors=journeyStationColors(selectedJourney);
 const selectedLabelColors=new Map();
 const interchangeMarkers=journeyInterchangeMarkers(selectedJourney);
 if(!window.RR_DOT_ORDER){const rank=s=>RR_MAP_LABELS.has(s.name)?0:s.sys.length>1?1:!s.regio?2:3;window.RR_DOT_ORDER=[...STATIONS].sort((a,b)=>rank(a)-rank(b))}
 const localMarks=app.classList.contains('local-colours')?rrLocalStationMarks():null,localNet=rrLocalSystemShown();
 const rrDotGrid=new Map(),RR_DOT_GAP=mapDetail<2?12:10;
 const rrDotFree=(x,y)=>{const gx=Math.floor(x/RR_DOT_GAP),gy=Math.floor(y/RR_DOT_GAP);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const [px,py] of rrDotGrid.get((gx+i)+','+(gy+j))||[])if(Math.hypot(px-x,py-y)<RR_DOT_GAP)return false;return true};
 const rrDotTake=(x,y)=>{const k=Math.floor(x/RR_DOT_GAP)+','+Math.floor(y/RR_DOT_GAP);if(!rrDotGrid.has(k))rrDotGrid.set(k,[]);rrDotGrid.get(k).push([x,y])};
 const rrSplitDots=[];   // a station's further dots, where its lines end at more than one of its platforms (below)
 for(const s of rrStationsHere(callPoints)){
  // Explicitly selected stops stay visible independently of the background detail level.
  const pin=selectedSet.has(s.name)||s.name===currentStation||s.name===focusedStation;
  const endBit=({mainline:1,regio:2,local:4})[serviceFilter];
  const endpoint=s.endpoints?.find(([pt,m])=>endBit?m&endBit:pt===s.point)??s.endpoints?.[0];
  // Lines of this filter that end at another of the station's platforms (Max at Somerfield St John's high-speed platform,
  // InterCity at the main one, 580 m apart) get the station's dot there too, as split stations on DB/SBB maps: the same
  // dot, one label, either opens the station (HQ 2026-12-19). Not while a train or journey shows where it calls.
  const ends=callPoints.has(s.name)||selectedPath.length||rrLocalPlatformCrossings.get(s.name)?[]:
   [...new Set((s.endpoints||[]).filter(([pt,m])=>(!endBit||m&endBit)&&pt!==endpoint?.[0]&&P[pt]&&
    !(P[endpoint?.[0]]&&Math.hypot(P[pt][0]-P[endpoint[0]][0],P[pt][1]-P[endpoint[0]][1])<0.03*(GRAPH.unitsPerKilometre??1.93/0.857))).map(([pt])=>pt))];   // one dot where two platform points coincide (Fenghua)
  let main=null;   // where the station's own dot went
  for(const split of [null,...ends]){
  const platform=split??callPoints.get(s.name)??endpoint?.[0];
  const crossing=split!=null||selectedPath.length?null:rrLocalPlatformCrossings.get(s.name);
  const lm=localMarks?.get(split??(rrLinkedLocalStations.has(s.station_id)?(platform??s.point):s.point));
  if(!pin&&mapDetail<rrZoomTier(s)&&!(localNet&&lm?.net===localNet))continue;
  const tripRole=rrTrip?(rrTrip.calls.has(s.name)||s.name===currentStation?'call':rrTrip.through.has(s.name)?'through':RR_MAP_LABELS.has(s.name)?'hub':null):null;
  if(rrTrip&&(!tripRole||tripRole==='through'))continue;   // a selected trip hides unrelated stations and those it only passes through                       // a selected trip hides stations it has nothing to do with
  const [px_,py_]=crossing??(platform==null?s.gisPoint:P[platform])??P[s.point]??[s.x,s.y],{x,y}=rrProjectScreenPoint(px_,py_);   // the exact point the line passes through (s.x, s.y are rounded: markers sat up to 3 px beside their line)
  if(split==null)main={x,y};
  else if(main&&Math.hypot(x-main.x,y-main.y)<12)continue;   // a further dot only clear of the first: rings on top of each other read as a fault
  if(x< -18||y< -18||x>W+18||y>H+18)continue;
  const focus=viewMode==='journeys'?'all':localNet?'local':serviceFilter,pinned=pin;
  if(!pinned&&focus!=='all'&&!s.sys.includes({mainline:'M',regio:'R',local:'L'}[focus])&&!RR_MAP_LABELS.has(s.name))continue;   // the filter shows its own system's stations
  const keep=pinned||s.terminus_mask||RR_MAP_LABELS.has(s.name)||(s.sys.length>1&&zoom>=6);   // geographic map: interchanges in a dense city give way too until zoomed in (they still come first)
  if(!keep&&!rrDotFree(x,y))continue;                // too close to a dot already drawn at this zoom
  rrDotTake(x,y);
  const mark=!crossing&&lm&&(!localNet||lm.net===localNet)?lm:null;
  const vis={...s,sx:x,sy:y,split:split!=null};(split==null?visible:rrSplitDots).push(vis);
  const selected=selectedSet.has(s.name),current=s.name===currentStation,important=RR_MAP_LABELS.has(s.name);
  const radius=selected?RR_CALL_RADIUS:(important?4.7:(s.regio?2.2:3.2)),g=se('g',{'data-station':s.name});if(split!=null)g.dataset.point=split;   // a split station's further dot: its platform's point
  const colors=selectedJourney?legStationColors.get(s.name)||[]:[];
  const activeColors=selected&&selectedPath.length?(colors.length?colors:[passedTrainColor&&!current&&passedStationNames.has(s.name)?RR_UI_CSS_COLOR('--passed'):routeColor]):[];
  const transferMarker=selected&&selectedPath.length?interchangeMarkers.get(s.name):null;
  if(activeColors.length&&(selectedTrain||selectedJourney||selectedRouteLine)){
   const neutral=transferMarker?.colors.length>1;
   selectedLabelColors.set(s.name,neutral?RR_UI_CSS_COLOR('--ink'):rrVisibleServiceAccent(activeColors.at(-1)));
  }
  if(activeColors.length)g.setAttribute('data-service-colors',activeColors.map(rrVisibleServiceAccent).join(','));
  if(transferMarker)g.setAttribute('data-interchange-colors',transferMarker.colors.map(rrVisibleServiceAccent).join(','));
  // Interchange stroke and current-station halo meet their actual leg's line.
  if(current){
   const markerColors=activeColors.length?activeColors:[RR_UI_CSS_COLOR('--ui')];
   if(transferMarker){
    appendStationDisc(g,x,y,radius*5/3,[RR_UI_CSS_COLOR('--ink')],0.18);   // the halo of the station you are at: neutral at a change too
    appendInterchangeDot(g,x,y,radius);
   }else if(!activeColors.length&&mark&&!(mark.n<=1&&mark.cols.size===1&&s.sys==='L')){
    // where the other stations are capsules across a bundle of lines, the station you are at is one too: a filled capsule in the
    // current-station colour with the same halo as the dot (user 2026-11-22)
    const t=important?9:7.5,len=mark.span+t,h=t*2/3,tr=`translate(${x} ${y}) rotate(${mark.ang*180/Math.PI})`;
    g.append(se('rect',{x:-(t+h)/2,y:-(len+h)/2,width:t+h,height:len+h,rx:(t+h)/2,transform:tr,fill:markerColors[0],'fill-opacity':0.29,'pointer-events':'none',class:'local-mark-halo'}));
    g.append(se('rect',{x:-t/2,y:-len/2,width:t,height:len,rx:t/2,transform:tr,fill:markerColors[0],'pointer-events':'none',class:'local-mark current'}));
   }else{
    appendStationDisc(g,x,y,radius*5/3,[markerColors[0]],0.29);
    appendStationDisc(g,x,y,radius,[markerColors[0]]);
   }
  }else if(transferMarker){
   appendInterchangeDot(g,x,y,radius);
  }else if(activeColors.length&&selectedRouteLine&&rrRouteMinor.has(s.name)){
   g.append(se('circle',{cx:x,cy:y,r:2.3,fill:RR_UI_CSS_COLOR('--surface'),stroke:rrVisibleServiceAccent(activeColors[0]),'stroke-width':1.2,'pointer-events':'none'}));   // RS only: a small white dot in the line
  }else if(activeColors.length){
   g.append(se('circle',{cx:x,cy:y,r:radius-1.2,fill:RR_UI_CSS_COLOR('--surface'),stroke:rrVisibleServiceAccent(activeColors[0]),'stroke-width':2.4,'pointer-events':'none'}));
  }else if(mark&&mark.n<=1&&mark.cols.size===1&&s.sys==='L'){
   g.append(se('circle',{cx:x,cy:y,r:important?4.6:3.4,fill:RR_UI_CSS_COLOR('--surface'),stroke:rrVisibleServiceAccent([...mark.cols][0]),'stroke-width':important?2.2:1.8,'pointer-events':'none'}));
  }else if(crossing||mark){
   const t=important?9:7.5;
   const ink={fill:RR_UI_CSS_COLOR('--surface'),stroke:RR_UI_CSS_COLOR('--ink'),
    'stroke-width':important?2:1.5,'pointer-events':'none',class:'local-mark'};
   if(crossing){
    g.append(se('circle',{cx:x,cy:y,r:t/2,...ink}));
   }else{
    const len=mark.span+t;
    g.append(se('rect',{x:-t/2,y:-len/2,width:t,height:len,rx:t/2,transform:`translate(${x} ${y}) rotate(${mark.ang*180/Math.PI})`,...ink}));
   }
  }else{
   // The network filter controls the ring colour for ordinary stations.
   const ring=s.sys.length>1?RR_UI_CSS_COLOR('--muted-slate'):focus==='all'?RR_UI_CSS_COLOR('--rail-neutral'):s.sys==='R'?RR_UI_CSS_COLOR('--rail-regio'):s.sys==='L'?RR_UI_CSS_COLOR('--rail-local'):RR_UI_CSS_COLOR('--rail');
   const r=important?5:s.sys.length>1?3.9:s.regio?2.7:3.4;
   g.append(se('circle',{cx:x,cy:y,r,fill:RR_UI_CSS_COLOR('--surface'),stroke:ring,'stroke-width':important?2.2:s.regio?1.4:1.7,'pointer-events':'none'}));
  }
  const hit=se('circle',{cx:x,cy:y,r:12,fill:'transparent',class:'mapnode',role:'button','aria-label':s.name,tabindex:0});
  hit.addEventListener('click',e=>{e.stopPropagation();rrPickStationOnMap(s.name)});
  hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();rrPickStationOnMap(s.name)}});
  hit.addEventListener('mouseenter',()=>{tooltip.textContent=s.name;tooltip.style.display='block';tooltip.style.left=x+'px';tooltip.style.top=(y-13)+'px'});
  hit.addEventListener('mouseleave',()=>tooltip.style.display='none');
  hit.addEventListener('focus',()=>{tooltip.textContent=s.name;tooltip.style.display='block';tooltip.style.left=x+'px';tooltip.style.top=(y-13)+'px'});
  hit.addEventListener('blur',()=>tooltip.style.display='none');
  if(tripRole==='hub')g.querySelectorAll('circle:not(.mapnode)').forEach(c=>{c.setAttribute('stroke',RR_UI_CSS_COLOR('--hub-faded'));c.setAttribute('fill',RR_UI_CSS_COLOR('--surface'))});   // solid faded ring, not transparency
  g.append(hit);layer.append(g);vis.g=g;vis.m=rrMarkShape(g,x,y);
  // A split station's marks join into one pill across its platforms (owner 2026-12-19 chose C of two dots / dots and bar / pill,
  // then "pill only, no wedge!"): always a straight pill from one platform to the other, as thick as the thinner mark (a dot's
  // width, a Local capsule's width), in the station's own colours, in place of both marks; both ends still open the station
  if(split==null){main.g=g;main.vis=vis}
  else if(main?.g){
   const shapes=[main.g,g].map(h=>h.querySelector(':scope>:is(circle,rect):not(.mapnode)'));
   if(shapes.every(Boolean)){
    const [m0]=shapes,w=+m0.getAttribute('stroke-width')||0,t=Math.min(...shapes.map(e=>e.tagName==='circle'?2*e.getAttribute('r'):+e.getAttribute('width'))),
     // the pill runs between the two points of the marks furthest apart: the platforms, or a Local capsule's far end (so the lines it gathers still end in the pill)
     ends=shapes.flatMap(e=>{if(e.tagName==='circle')return [[+e.getAttribute('cx'),+e.getAttribute('cy')]];
      const k=Math.max(0,(+e.getAttribute('height')-+e.getAttribute('width'))/2),tr=e.getAttribute('transform')||'',m=/translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(tr),a=+(/rotate\(([-\d.e]+)/.exec(tr)?.[1]||0)*Math.PI/180,cx=+(m?.[1]||0),cy=+(m?.[2]||0);
      return [[cx-k*Math.sin(a),cy+k*Math.cos(a)],[cx+k*Math.sin(a),cy-k*Math.cos(a)]]}),
     [[ax,ay],[bx,by]]=ends.flatMap((p,i)=>ends.slice(i+1).map(q=>[p,q])).sort((u,v)=>Math.hypot(v[1][0]-v[0][0],v[1][1]-v[0][1])-Math.hypot(u[1][0]-u[0][0],u[1][1]-u[0][1]))[0],
     dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy),mx=(ax+bx)/2,my=(ay+by)/2;
    const pill=se('rect',{x:-t/2,y:-(L+t)/2,width:t,height:L+t,rx:t/2,transform:`translate(${mx} ${my}) rotate(${Math.atan2(-dx,dy)*180/Math.PI})`,
     class:'split-pill','pointer-events':'none',fill:m0.getAttribute('fill'),stroke:m0.getAttribute('stroke')||'none','stroke-width':w});
    for(const e of shapes)e.remove();
    main.g.insertBefore(pill,main.g.querySelector('.mapnode'));
    main.vis.m=vis.m={x1:ax,y1:ay,x2:bx,y2:by,r:t/2+w/2};   // names and other dots keep clear of the whole pill
   }
  }
  // Keep keyboard focus on the same station when the map redraws.
  if(split==null&&focusedStation===s.name){rrPendingMapFocus=s.name;requestAnimationFrame(()=>{if(hit.isConnected){hit.focus({preventScroll:true});if(document.activeElement===hit)rrPendingMapFocus=null}})}
  }
 }
 const byVisible=new Map(visible.map(v=>[v.name,v]));
 // In the country view a hub represents its city. The marker, tooltip,
 // accessible name and departure link always refer to the actual station.
 const overview=mapDetail===0&&!rrTrip&&!selectedPath.length&&!localNet;
 const priorities=currentStation?[currentStation]:[];
 for(const n of selectedNames)if(!priorities.includes(n))priorities.push(n);
 for(const n of LABELS)if(!priorities.includes(n))priorities.push(n);
 if(overview){
  const rank=n=>n===currentStation?0:NATIONAL_HUBS.has(n)?1:2;
  priorities.sort((a,b)=>rank(a)-rank(b));
 }
 if(rrTrip){
  priorities.length=0;
  const add=n=>{if(n&&!priorities.includes(n))priorities.push(n)};
  rrTrip.key.forEach((_,n)=>add(n));rrTrip.changes.forEach(add);rrTrip.calls.forEach(add);
  for(const n of LABELS)add(n);
  for(let i=priorities.length-1;i>=0;i--)if(rrTrip.through.has(priorities[i]))priorities.splice(i,1);
 }else if(mapDetail>=1){
  // Place the few port labels before neighbouring minor stops crowd out their landward options.
  const queued=new Set(priorities);
  for(const s of visible)if(rrFerryStops.has(s.point))queued.add(s.name);
  for(const s of visible)queued.add(s.name);
  priorities.length=0;
  for(const name of queued)priorities.push(name);
 }
 const segments=[],highlighted=selectedPath.length>1;
 const addSegment=(a,b,ferry=false)=>{
  const pa=P[a],pb=P[b];
  const x1=pa[0]*sc+offX,y1=pa[1]*sc+offY,x2=pb[0]*sc+offX,y2=pb[1]*sc+offY;
  if(Math.max(x1,x2)<-20||Math.min(x1,x2)>W+20||Math.max(y1,y2)<-20||Math.min(y1,y2)>H+20)return;
  segments.push([x1,y1,x2,y2,ferry]);
 };
 // Sea legs are drawn separately from the railway. Reserve their full width,
 // including the spaces between dashes, only when the crossing is displayed.
 for(const group of $('trainFerryPaths').children){
  if(!group.childElementCount)continue;
  const ports=group.rrPorts;
  for(let i=1;i<ports.length;i++)addSegment(ports[i-1],ports[i],true);
 }
 // Follow the drawn legs separately. A concatenated journey can invent a line between its rail legs.
 if(highlighted){
  for(const {path} of rrHighlightedRailLegs())for(let i=1;i<path.length;i++){
   if(!rrSea(path[i-1],path[i]))addSegment(path[i-1],path[i]);
  }
  for(const [a,b] of rrHighlightedWalks())addSegment(a,b);
 }
 if(localMarks&&!highlighted)for(const [n,m] of rrNearbyLocals()){if(localNet&&n!==localNet)continue;   // the outer lines of each coloured bundle
  for(const [k,cols] of m){if(cols.length<2)continue;const [a,b]=k.split('_').map(Number),x1=P[a][0]*sc+offX,y1=P[a][1]*sc+offY,x2=P[b][0]*sc+offX,y2=P[b][1]*sc+offY;
   if(Math.max(x1,x2)<-20||Math.min(x1,x2)>W+20||Math.max(y1,y2)<-20||Math.min(y1,y2)>H+20)continue;
   const L=Math.hypot(x2-x1,y2-y1)||1,o=(cols.length-1)/2*rrLocalLaneGap(n)+1.5,nx=-(y2-y1)/L*o,ny=(x2-x1)/L*o;
   segments.push([x1+nx,y1+ny,x2+nx,y2+ny],[x1-nx,y1-ny,x2-nx,y2-ny])}}
 const segGrid=highlighted?rrScreenGrid():rrLabelTracks(sc,offX,offY),dotGrid=rrScreenGrid();let placedGrid,named,plan,misses;
 for(const g of segments)segGrid.add(g[0],g[1],g[2],g[3],g);
 for(const v of [...visible,...rrSplitDots]){const m=v.m;dotGrid.add(Math.min(m.x1,m.x2)-m.r,Math.min(m.y1,m.y2)-m.r,Math.max(m.x1,m.x2)+m.r,Math.max(m.y1,m.y2)+m.r,v)}
 let trackHits;
 if(overview&&!localMarks){
  const key=JSON.stringify([sc,offX,offY,segments]);
  if(key!==rrOverviewTrackKey){
   rrOverviewTrackKey=key;
   rrOverviewTrackHits=new Map();
  }
  trackHits=rrOverviewTrackHits;
 }
 const RR_TRIP_ROOM=22,tripDots=rrTrip?selectedNames.map(n=>byVisible.get(n)).filter(Boolean):[];
 const rrTripCrowded=s=>tripDots.some(o=>o!==s&&Math.hypot(o.sx-s.sx,o.sy-s.sy)<RR_TRIP_ROOM);
 // A spot for one name (opt.noNames: as if no other name were placed; opt.noHide: no mark gives way). null: no name here;
 // {fail} : a name that must be drawn found no spot.
 const rrFindSpot=(name,opt={})=>{
  const s=byVisible.get(name);if(!s||s.hidden)return null;
  const tripKey=!!rrTrip&&(rrTrip.key.has(name)||rrTrip.changes.has(name)),tripHub=!!rrTrip&&!rrTrip.calls.has(name)&&name!==currentStation;
  const important=rrTrip?tripKey:RR_MAP_LABELS.has(name);
  const mixedServiceInterchange=!!(selectedJourney&&selectedPath.length&&selectedSet.has(name)&&interchangeMarkers.get(name)?.colors.length>1);
  const compact=overview&&important&&name!==currentStation&&!selectedSet.has(name);
  const hub=NATIONAL_HUBS.has(name);
  const fontSize=compact?(hub?14:13)+(W<350?-1:0):important?16:13;
  const bold=compact?hub:important||mixedServiceInterchange,weight=bold?700:500,lh=fontSize*1.15;
  const cacheKey=[name,compact?s.city:'',fontSize,weight].join('|');
  let layouts=rrMapTextCache.get(cacheKey);
  if(!layouts){
  ctx.font=`${weight} ${fontSize}px 'RR Glyphs',Frutiger,Arial`;
  const splits=compact&&s.city&&name.startsWith(s.city)?[[s.city]]:splitName(name);
  // Long compound names get an extra option at an existing hyphen when space is tight.
  if(splits.length===1 && !compact){
   const breaks=[...name.matchAll(/-/g)].map(match=>match.index+1).filter(i=>i>=4&&i<=name.length-4);
   const split=breaks.sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0];
   if(split)splits.push([name.slice(0,split),name.slice(split)]);
  }
  if(rrIsAirport(name))for(const lines of splits)lines[lines.length-1]+=RR_AIR;
  const oldSpacing=ctx.letterSpacing;
  if(oldSpacing!=null)ctx.letterSpacing=(-.01*fontSize)+'px';
  layouts=splits.map(lines=>{
   const metrics=lines.map(line=>ctx.measureText(line));
   const width=Math.max(...metrics.map(m=>m.actualBoundingBoxLeft+m.actualBoundingBoxRight));
   const rise=metrics[0].actualBoundingBoxAscent;
   const advance=Math.max(...metrics.map(m=>m.width));
   return {lines,metrics,advance,width,rise,height:rise+(lines.length-1)*lh+metrics.at(-1).actualBoundingBoxDescent};
  });
  if(oldSpacing!=null)ctx.letterSpacing=oldSpacing;
   if(rrMapTextCache.size>=2400)rrMapTextCache.clear();
   rrMapTextCache.set(cacheKey,layouts);
  }
  const dirs=overview?['E','W','N','S','EN','WN','ES','WS']:rrLabelAcross(s)||['E','W','N','S','EN','ES','WN','WS'];
  let chosen=null;
  // Retry on a different side or wrap at a word or hyphen. Never shift a name away from its own mark.
  const tucked=s.sx<24||s.sy<24||s.sx>W-24||s.sy>H-24||overlayRects.some(p=>s.sx>=p.x-8&&s.sx<=p.x+p.w+8&&s.sy>=p.y-8&&s.sy<=p.y+p.h+8);
  // A selected train / journey: give key stops (ends, current station, changes) and major stations priority; other
  // stops only where their dot has room (another highlighted stop >= RR_TRIP_ROOM px away) and never forced across the lines, so a
  // zoomed-out map does not scatter names far from their dots (user 2026-11-20); zooming in names them one by one.
  const deepest=zoom>=rrMaxZoom()-1e-6,tripMajor=!!rrTrip&&(tripKey||RR_MAP_LABELS.has(name));
  // At close range (a kilometre spans the 22 px crowd radius), try every
  // call against the actual marks and text, even at a dense interchange.
  if(rrTrip&&sc*RR_UNITS_PER_KM<RR_TRIP_ROOM&&selectedSet.has(name)&&!tripMajor&&name!==currentStation&&!deepest&&rrTripCrowded(s))return null;
  const mustName=(important&&!tucked&&(!compact||hub||W>=550))||name===currentStation||(selectedSet.has(name)&&(!rrTrip||tripMajor))||(deepest&&!tucked);
  const canHide=!deepest&&!rrTrip&&!opt.noHide,hideable=v=>!RR_MAP_LABELS.has(v.name)&&v.name!==currentStation&&!selectedSet.has(v.name)&&!named.has(v.name);
  const RR_NAME_CLEAR=3,hidden=[];let best=null;   // a pass that hides marks takes the spot that hides the fewest
  const passes=[{lines:false,hide:false}];
  // A square padded line box can touch the route at the station on all
  // eight rays, at every zoom. Retry calls using the actual ink-to-stroke gap.
  if(highlighted&&selectedSet.has(name)){
   if(rrFerryStops.has(s.point))passes.push({lines:false,hide:false,port:true});
   passes.push({lines:false,hide:false,ink:2});
   // A small RS-only dot on a bend may need the regular call's anchor radius.
   if(s.m.r<RR_CALL_RADIUS)passes.push({lines:false,hide:false,ink:2,regular:true});
  }
  if(compact&&!hub&&!mustName)passes.push({lines:true,hide:false});
  if(mustName&&!highlighted){
    if(canHide)passes.push({lines:false,hide:true,max:3});
    passes.push({lines:true,hide:false});
    if(canHide)passes.push({lines:true,hide:true,max:Infinity});
  }
  // Try all clear anchors before breaking a port name at a hyphen.
  if(rrFerryStops.has(s.point)&&layouts.length>1)passes.unshift({lines:false,hide:false,single:true,port:highlighted});
  for(const pass of passes){
  if(best&&!overview){chosen=best.c;hidden.splice(0,hidden.length,...best.h);break}
  if(chosen)break;
  for(const dir of dirs){
   if(chosen)break;
   for(const layout of layouts){
     if(chosen)break;
     const {lines,width,height}=layout;
     if(pass.single&&lines.length!==1)continue;
     const anchor=dir[0]==='E'?'start':dir[0]==='W'?'end':'middle';
     const mark=pass.regular?{...s,m:{...s.m,r:RR_CALL_RADIUS}}:s;
     const r=rrLabelBox(mark,dir,width,height),{x,y}=r;
     // Collisions are tested at the current pixel zoom; no rectangles or label backplates are painted.
     if(x<12||y<12||x+width>W-12||y+height>H-12)continue;
     const own=RR_STATION_LABEL_GAP+mark.m.r-s.m.r;
     // Also reserve the font's line box, including side bearings and descenders.
     const margin=Math.max(0.5,layout.advance-width);
     const bounds={x:x-margin,y:y+layout.rise-fontSize,w:width+2*margin,h:lines.length*fontSize*1.16};
     const fullGap=rrMarkGap(bounds,s.m);
     if(bounds.x<8||bounds.y<8||bounds.x+bounds.w>W-8||bounds.y+bounds.h>H-8)continue;
     if(!opt.noNames&&placedGrid.some(x-9,y-9,x+width+9,y+height+9,p=>!p.dead&&rectOverlap(r,p,7)))continue;
     if(overlayRects.some(p=>rectOverlap(r,p,3)))continue;
     // every other mark: not covered, and further from the name than its own mark (else the name reads as the other station's)
     hidden.length=0;const reach=lh+RR_NAME_CLEAR+2;
     if(dotGrid.some(x-reach,y-reach,x+width+reach,y+height+reach,v=>{if(v===s||v.hidden||v.name===s.name&&v.split)return false;const e=rrMarkGap(r,v.m);
      if(e>=own+1&&rrMarkGap(bounds,v.m)>=Math.max(RR_NAME_CLEAR,fullGap+1))return false;if(pass.hide&&hideable(v)){hidden.push(v);return false}return true}))continue;
     const pad=pass.port?Math.ceil(RR_OUTLINED_ROUTE_WIDTH/2)+1:highlighted?RR_ROUTE_LABEL_CLEARANCE:2;
     const x0=Math.min(x,bounds.x)-pad,y0=Math.min(y,bounds.y)-pad;
     const rr={x:x0,y:y0,w:Math.max(x+width,bounds.x+bounds.w)+pad-x0,h:Math.max(y+height,bounds.y+bounds.h)+pad-y0};
     const hitKey=trackHits&&[rr.x,rr.y,rr.w,rr.h,+pass.lines].join('|');
     let track=trackHits?.get(hitKey);
     if(track===undefined){
      track=0;
      const blocked=segGrid.some(rr.x,rr.y,rr.x+rr.w,rr.y+rr.h,([a,b,c,d,ferry])=>{
       if(pass.ink)return rrMarkGap(r,{x1:a,y1:b,x2:c,y2:d,r:RR_OUTLINED_ROUTE_WIDTH/2})<pass.ink;
       if(!pass.lines||ferry)return lineRect(a,b,c,d,rr);
       track+=rrClipLen(a,b,c,d,rr);return false;
      });
      if(blocked)track=Infinity;
      if(trackHits&&trackHits.size<1024)trackHits.set(hitKey,track);
     }
     if(track===Infinity)continue;
     if(compact&&!hub&&!mustName&&track>width*.55)continue;
     const c={...r,anchor,lines,lh,dir,layout,fontSize,overLines:track>0};
     // At national scale a long name can look like it belongs to a different dot
     // even with an unobstructed anchor. Score the whole word and its centre.
     let ambiguity=0;
     if(overview){
      const cx=x+width/2,cy=y+height/2,self=Math.hypot(cx-s.sx,cy-s.sy);
      for(const v of visible){
       if(v===s||v.hidden||hidden.includes(v))continue;
       const lead=Math.hypot(cx-v.sx,cy-v.sy)-self;
       const edge=rrMarkGap(r,v.m)-own;
       ambiguity=Math.max(ambiguity,Math.max(0,6-lead)*3+Math.max(0,6-edge)*4);
      }
      // Use a fixed 45-degree corner only if axial placements clash or point at a neighbour.
      ambiguity+=dir.length===2?95:dir==='N'||dir==='S'?2:0;
     }
     if(!hidden.length&&!track&&!ambiguity){chosen=c;best=null;break}
     // a fallback spot is scored: fewest marks hidden, then least track under the name (across a line, not along it)
     const marks=hidden.reduce((t,v)=>t+(v.regio?1:3),0);if(marks>(pass.max??0))continue;
     const cost=marks*1000+track+ambiguity;if(!best||cost<best.cost)best={c,h:[...hidden],cost};continue;
   }
  }
  }
  if(!chosen&&best){chosen=best.c;hidden.splice(0,hidden.length,...best.h)}else if(chosen&&!best)hidden.length=0;
  if(!chosen)return mustName?{fail:true}:null;
  return {name,chosen,hidden:[...new Set(hidden)],key:important||name===currentStation||selectedSet.has(name),important:compact?bold:important,mixedServiceInterchange,tripHub,fontSize};
 };
 const commit=e=>{for(const v of e.hidden)v.hidden=true;   // minor halts that give way to a main station's name (they show when zoomed in)
  e.chosen.dead=false;e.chosen.required=e.key;named.add(e.name);placedGrid.add(e.chosen.x,e.chosen.y,e.chosen.x+e.chosen.w,e.chosen.y+e.chosen.h,e.chosen);plan.push(e)};
 const drop=e=>{e.chosen.dead=true;named.delete(e.name);plan.splice(plan.indexOf(e),1)};
 const place=order=>{placedGrid=rrScreenGrid();named=new Set();plan=[];misses=[];for(const v of visible)v.hidden=false;
 for(const name of order){const e=rrFindSpot(name);if(!e)continue;if(!e.fail){commit(e);continue}misses.push(name);
  // a name that must be drawn but is boxed in by names placed before it (a dense spot at the deepest zoom) takes a spot from names
  // that are not required themselves - only if each of them then finds another spot; otherwise all stays as it was
  const f=rrFindSpot(name,{noNames:true,noHide:true});if(!f||f.fail)continue;
  const blockers=plan.filter(p=>rectOverlap(f.chosen,p.chosen,5));if(!blockers.length||blockers.some(p=>p.key))continue;
  blockers.forEach(drop);commit(f);const moved=[];let ok=true;
  for(const q of blockers){const g=rrFindSpot(q.name,{noHide:true});if(!g||g.fail){ok=false;break}commit(g);moved.push(g)}
  if(!ok){moved.forEach(drop);drop(f);blockers.forEach(q=>{q.chosen.dead=false;named.add(q.name);plan.push(q)})}else misses.pop()}};
 // names that must be drawn but found no spot go first in a second (and third) try; the try with fewer misses (a main station
 // weighs most) is kept
 const missCost=()=>misses.reduce((t,n)=>t+(overview&&n===currentStation?1e6:overview&&NATIONAL_HUBS.has(n)?1e4:RR_MAP_LABELS.has(n)||n===currentStation||selectedSet.has(n)?100:1),0);
 place(priorities);
 for(let k=0;k<2&&misses.length;k++){const was={placedGrid,named,plan,misses,hid:visible.filter(v=>v.hidden),cost:missCost()},m=new Set(misses);
  const retry=[...misses,...priorities.filter(n=>!m.has(n))];
  if(overview){
   const rank=n=>n===currentStation?0:NATIONAL_HUBS.has(n)?1:2;
   retry.sort((a,b)=>rank(a)-rank(b));
  }
  place(retry);
  if(missCost()>=was.cost){({placedGrid,named,plan,misses}=was);for(const v of visible)v.hidden=false;for(const v of was.hid)v.hidden=true;break}}
 for(const v of visible)if(v.hidden){v.g.remove();for(const d of rrSplitDots)if(d.name===v.name)d.g?.remove()}   // a split station's far end goes with it
 const regionNames = rrLayoutRailRegionNames(placedGrid, dotGrid, segGrid, overlayRects);
 if (regionNames?.result.childElementCount) labels.append(regionNames.result);
 for(const {name,chosen,important,mixedServiceInterchange,tripHub,fontSize} of plan){
  if (regionNames?.displaced.has(chosen)) continue;
  const group=se('g',{class:'station-label',role:'button',tabindex:0,'aria-label':`Show departures at ${name}`,'data-station':name});
  const textX=chosen.anchor==='end'?chosen.x+chosen.w:chosen.anchor==='middle'?chosen.x+chosen.w/2:chosen.x;
  const text=se('text',{x:textX,y:chosen.y+chosen.layout.rise,'text-anchor':chosen.anchor,style:`font-size:${fontSize}px`,class:'label'+(important?' important':'')+(chosen.overLines?' over-lines':''),'pointer-events':'all'});
  const routeNameColor=selectedLabelColors.get(name);
  if(routeNameColor){
   text.style.fill=routeNameColor;
   if(mixedServiceInterchange){
    text.style.fontWeight='700';
    text.setAttribute('data-interchange-label','mixed');
   }
   text.setAttribute('data-route-label',selectedTrain&&name!==currentStation&&passedStationNames.has(name)?'passed':'forthcoming');
  }
  if(tripHub)text.setAttribute('data-trip','hub');
  if(selectedTrain&&passedStationNames.has(name)&&name!==currentStation)text.setAttribute('data-trip','passed');
  chosen.lines.forEach((line,i)=>{const m=chosen.layout.metrics[i];
   const adjust=chosen.anchor==='start'?m.actualBoundingBoxLeft:chosen.anchor==='end'?m.width-m.actualBoundingBoxRight:(m.width+m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2;
   const span=se('tspan',{x:textX+adjust,dy:i?chosen.lh:0});span.textContent=line;text.append(span)});
  if(overview&&chosen.lines.join(' ')!==name){
   const title=se('title',{});title.textContent=name;group.append(title);
  }
  group.dataset.side=chosen.dir;group.append(text);
  group.addEventListener('click',e=>{e.stopPropagation();rrPickStationOnMap(name)});
  group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();rrPickStationOnMap(name)}});
  labels.append(group);
 }
}
function rrSetMapScale(factor,px,py){
 const old=zoom,next=Math.max(1,Math.min(rrMaxZoom(),old*factor)); // deep zoom for dense Regio areas
 if(Math.abs(old-next)<0.000001)return false;
 // Preserve the point beneath the cursor, but keep the fitted map centred on zoom-out.
 const previous=fit*old,ns=fit*next;
 const wx=(px-offX)/previous,wy=(py-offY)/previous;
 zoom=next;
 if(zoom===1){panX=panY=0;}
 else{
  const defaultX=(W-graphWidth*ns)/2-minX*ns;
  const defaultY=(H-graphHeight*ns)/2-minY*ns;
  panX=px-wx*ns-defaultX;panY=py-wy*ns-defaultY;
 }
 return true;
}
function zoomAt(factor,px=W/2,py=H/2,pause=0){
 if(!rrSetMapScale(factor,px,py))return;
 rrPlaceWorld();rrRedrawSoon(pause);
}
// Keep the map transform responsive while labels and stations are re-laid out once the zoom settles.
let rrZoomMotion=null,rrZoomFrame=0,rrZoomLastFrame=0;
function rrStopZoomMotion(){
 cancelAnimationFrame(rrZoomFrame);
 rrZoomMotion=null;rrZoomFrame=rrZoomLastFrame=0;
}
function rrAnimateZoom(factor,x=W/2,y=H/2){
 const target=Math.max(1,Math.min(rrMaxZoom(),(rrZoomMotion?.target??zoom)*factor));
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  rrStopZoomMotion();
  zoomAt(target/zoom,x,y);
  return;
 }
 rrZoomMotion={target,x,y};
 if(!rrZoomFrame)rrZoomFrame=requestAnimationFrame(rrZoomStep);
}
function rrZoomStep(now){
 const {target,x,y}=rrZoomMotion;
 const elapsed=rrZoomLastFrame?Math.min(50,now-rrZoomLastFrame):16;
 rrZoomLastFrame=now;
 const remaining=Math.log(target/zoom),settled=Math.abs(remaining)<.002;
 zoomAt(settled?target/zoom:Math.exp(remaining*(1-Math.exp(-elapsed/40))),x,y,105);
 if(settled)rrStopZoomMotion();
 else rrZoomFrame=requestAnimationFrame(rrZoomStep);
}
/* Local networks (user 2026-11-20). The map draws each Local line in its own colour on its real track - lines sharing track
   run side by side - when the Local filter is on and the map is zoomed in to city level, and on a Local network's page.
   "RR Local <network>" (train, route and station details) opens that network's page and fits the map to it. */
const RR_LOCAL_COLOUR_ZOOM=5,RR_UNITS_PER_KM=GRAPH.unitsPerKilometre??(1.93/0.857);
let rrLocalEdges=null;
const RR_LOCAL_HOLLOW='~hollow';   // lane-key suffix of a hollow (outlined) Local line
const RR_LOCAL_HOLLOW_RING=1.2;   // px, each side of a hollow Local line's core
const rrLocalOverviewTermini=new Map();
// The branches of a Local line: its longest routes that no other route covers, each by a train facing the line's way (dir 1)
// where there is one. Since R41 every branch of a letter has the line's own code (N to Linwan and N to Longyang), so branches
// come from the routes, never from the code (owner 2026-12-19: "no branch info in here").
function rrLocalBranches(ts){
 const set=new Map(ts.map(t=>[t,new Set(t.route.map(r=>r[0]))])),covers=(a,b)=>[...set.get(b)].every(n=>set.get(a).has(n)),out=[];
 for(const t of [...ts].sort((x,y)=>y.route.length-x.route.length||(x.dir===1?0:1)-(y.dir===1?0:1)))
  if(!out.some(b=>covers(b,t)))out.push(ts.find(u=>u.dir===1&&covers(u,t)&&covers(t,u))||t);
 return out}
function rrLocalLetter(t){return t.network===rrReviewNames.city('Havenbolme')?t.line:String(t.line).replace(/\d+/g,'')}   // passengers see the letter only (S-lines are lines of their own)
function rrLocalNetworkEdges(){   // network -> Map('a_b' (a<b) -> line colours on that track, in letter order)
 if(rrLocalEdges)return rrLocalEdges;rrLocalEdges=new Map();const seen=new Set();
 const L=TRAINS.filter(t=>t.type==='Local').sort((a,b)=>String(a.line).localeCompare(String(b.line),undefined,{numeric:true}));
 // an outline-badge line (IC/RS treatment, RR_LOCAL_OUTLINES) is a lane of its own, drawn hollow like its badge and its
 // selected route (owner 2026-12-19 "why hollow n line still shown as solid line on map?"), even where a solid line of the
 // same colour runs beside it
 for(const t of L){const col=rrMapColor(t)+(rrOutline(t)?RR_LOCAL_HOLLOW:''),k0=t.network+'|'+t.mp+'|'+col;if(seen.has(k0))continue;seen.add(k0);
  if(!rrLocalEdges.has(t.network))rrLocalEdges.set(t.network,new Map());const m=rrLocalEdges.get(t.network),r=getTrainPath(t);
  for(const [name,point] of [[t.route[0]?.[0],r[0]],[t.route.at(-1)?.[0],r.at(-1)]]){
   const crossing=rrLocalPlatformCrossings.get(name);
   if(crossing&&point!=null&&point===rrCallMapPoint(t,name)){
    if(!rrLocalOverviewTermini.has(col))rrLocalOverviewTermini.set(col,new Map());
    rrLocalOverviewTermini.get(col).set(point,crossing);
   }
  }
  for(let i=1;i<r.length;i++){const a=Math.min(r[i-1],r[i]),b=Math.max(r[i-1],r[i]);if(a===b)continue;const k=a+'_'+b;if(!m.has(k))m.set(k,[]);if(!m.get(k).includes(col))m.get(k).push(col)}}
 return rrLocalEdges}
// Limit the width of the largest bundle in each city without combining its route colours.
const rrLocalBundleGaps=new Map();
function rrLocalLaneGap(net){
 if(!rrLocalBundleGaps.has(net)){
  let widest=1;
  for(const colours of rrLocalNetworkEdges().get(net)?.values()||[])widest=Math.max(widest,colours.length);
  rrLocalBundleGaps.set(net,Math.min(3.4,30/Math.max(1,widest-1)));
 }
 return rrLocalBundleGaps.get(net);
}
// Station marks on the coloured Local map, as on RER maps: a station on one line is a ring in that line's colour; where lines
// run side by side (or meet Mainline / Regio) the station is a white capsule across all of them.
let rrLocalStations=null;
function rrLocalStationMarks(){
 if(rrLocalStations)return rrLocalStations;
 const stops=new Map(),boardingAliases=new Map();
 rrLocalStations=new Map();
 for(const train of TRAINS){
  if(train.type!=='Local')continue;
  const color=rrMapColor(train);
  for(const [name] of train.route){
   const station=S.get(name);
   if(!station)continue;
   const boarding=rrCallMapPoint(train,name);
   const separatePlatforms=rrLinkedLocalStations.has(station.station_id);
   const point=separatePlatforms?boarding:station.point;
   if(point==null)continue;
   if(!separatePlatforms&&boarding!=null&&boarding!==point){
    const [x,y]=station.gisPoint??P[point],[bx,by]=P[boarding];
    // Separate graph vertices can represent the same mapped station position.
    if(Math.hypot(x-bx,y-by)<=RR_UNITS_PER_KM*.001)boardingAliases.set(boarding,point);
   }
   if(!stops.has(point))stops.set(point,{net:train.network,cols:new Set()});
   stops.get(point).cols.add(color);
  }
 }
 for(const [net,edges] of rrLocalNetworkEdges())for(const [key,colors] of edges){
  const span=(colors.length-1)*rrLocalLaneGap(net);
  const [a,b]=key.split('_').map(Number);
  for(const vertex of [a,b]){
   const point=boardingAliases.get(vertex)??vertex;
   const stop=stops.get(point);
   if(!stop)continue;
   const mark=rrLocalStations.get(point)||{net:stop.net,cols:stop.cols,n:0,span:0,ang:0};
   if(mark.n===0||span>mark.span){
    mark.n=colors.length;
    mark.span=span;
    mark.ang=Math.atan2(P[b][1]-P[a][1],P[b][0]-P[a][0]);
   }
   rrLocalStations.set(point,mark);
  }
 }
 // Keep actual boarding vertices in the smoothed track as well as their
 // public station markers.
 for(const [boarding,point] of boardingAliases){
  const mark=rrLocalStations.get(point);
  if(mark&&!rrLocalStations.has(boarding))rrLocalStations.set(boarding,mark);
 }
 return rrLocalStations;
}
function rrLocalSystemShown(){return rrLocalSystem}
function rrLocalSystemPoints(){const net=rrLocalSystemShown(),m=net&&rrLocalNetworkEdges().get(net);return m?[...new Set([...m.keys()].flatMap(k=>k.split('_').map(Number)))]:[]}
// Network focus: other stations and labels fade, the base track fades, a Regio network's lines are drawn in colour on top
// (a Local network's lines are coloured by drawLocalColours)
// Regio / Local filter on a station's board: the map shows only the networks serving that station and fades the rest (user 2026-11-22:
// "when filter regio in timetable, only highlight regio regions that station is served by" / "when filter local, only highlight local
// system serving that station. keep zoom out all red - zoom in color coding rule"). Regio: its lines in colour. Local: red when zoomed
// out; zoomed in, drawLocalColours colours that network's lines one by one.
let rrRegioFilterKey='',rrRegioFilterFocus=null;
function rrFilterNets(type){return [...new Set(TRAINS.filter(t=>t.type===type&&t.route.some(r=>r[0]===currentStation)).map(t=>t.network))].sort()}
function rrRegioFilterSystem(){
 const type=serviceFilter==='regio'?'Regio':serviceFilter==='local'?'Local':null;
 if(!type||viewMode==='journeys'||!currentStation||selectedPath.length||rrLocalSystem)return null;
 const close=type==='Local'&&zoom>=RR_LOCAL_COLOUR_ZOOM,key=type+'|'+currentStation+'|'+close;
 if(rrRegioFilterKey!==key){rrRegioFilterKey=key;
  const nets=rrFilterNets(type),ts=TRAINS.filter(t=>t.type===type&&nets.includes(t.network)),col=RR_UI_CSS_COLOR(type==='Local'?'--rail-local':'--rail-regio');   /* the same colour as single-network station rings (user 2026-11-22) */
  rrRegioFilterFocus=nets.length?{type,net:nets.join('+')+(close?'@close':''),nets,filter:true,names:new Set(ts.flatMap(t=>t.route.map(r=>r[0]))),
   lines:close?[]:[...new Map(ts.filter(t=>t.dir===1||t.ring).map(t=>[t.network+'|'+t.line+'|'+(t.pattern||'')+'|'+(t.ring||'')+'|'+t.mp,t])).values()].map(t=>[getTrainPath(t),col])}:null}
 return rrRegioFilterFocus}
function rrApplySystemFocus(){if(!rrFocusSystem||rrFocusSystem.filter)rrFocusSystem=rrRegioFilterSystem();const f=rrFocusSystem;app.classList.toggle('system-focus',!!f);
 let g=$('systemOverlay');if(!g){g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='systemOverlay';g.setAttribute('aria-hidden','true');routeWorld.before(g)}
 const key=f?f.type+'|'+f.net:'';if(g.dataset.key!==key||g.rrSystem!==f){g.rrSystem=f;g.dataset.key=key;g.replaceChildren();
  if(f)f.ferries=new Map();
  if(f)for(const [ids,col] of f.lines){
   for(let i=1;i<ids.length;i++)if(rrFerryStops.has(ids[i])){
    const ship=rrSea(ids[i-1],ids[i]);if(ship)f.ferries.set(ship,col)
   }
   if(ids.length<2)continue;const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',makePath(ids));p.setAttribute('class','system-overlay-line');p.style.stroke=col;g.append(p)}rrShowFerries()}
 for(const el of layer.querySelectorAll('g[data-station]'))el.classList.toggle('off-system',!!f&&!f.names.has(el.dataset.station));
 for(const el of labels.querySelectorAll('.station-label'))el.classList.toggle('off-system',!!f&&!f.names.has((el.getAttribute('aria-label')||'').replace(/^Show departures at /,'')))}
// A linked interchange has one overview dot at its track crossing. If a
// terminating service reaches that crossing before its own boarding point,
// end its overview stroke there. Individual train paths use the platforms.
function rrLocalTerminusTrim(chain,termini,fromStart){
 const step=fromStart?1:-1,first=fromStart?0:chain.length-1;
 const crossing=termini?.get(chain[first]);
 if(!crossing)return null;
 const limit=RR_UNITS_PER_KM,tolerance=limit*.015;
 let distance=0,best=null;
 for(let i=first;i+step>=0&&i+step<chain.length&&distance<=limit;i+=step){
  const a=P[chain[i]],b=P[chain[i+step]],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(!length)continue;
  const t=((crossing[0]-a[0])*dx+(crossing[1]-a[1])*dy)/(length*length);
  if(t>=-1e-6&&t<=1+1e-6&&distance+t*length<=limit){
   const error=Math.hypot(crossing[0]-a[0]-t*dx,crossing[1]-a[1]-t*dy);
   if(error<=tolerance&&(!best||error<best.error)){
    const next=i+step;
    const edge=t>=1-1e-6&&next+step>=0&&next+step<chain.length?Math.min(next,next+step):Math.min(i,next);
    best={edge,point:crossing,error};
   }
  }
  distance+=length;
 }
 return best;
}
// Local lanes are computed as complete networks, even if only part of the
// city is visible. Distant cities need no offset/curve work on this redraw.
const rrLocalBounds=new Map();
function rrNearbyLocals(){
 const near=[];
 for(const [n,m] of rrLocalNetworkEdges()){
  if(!rrLocalBounds.has(n)){
   const pts=[];
   for(const k of m.keys()){const [a,b]=k.split('_');pts.push(P[a],P[b])}
   rrLocalBounds.set(n,rrBounds(pts));
  }
  if(rrInWindow(rrLocalBounds.get(n)))near.push([n,m]);
 }
 return near;
}
function drawLocalColours(){
 const g=$('localColours');if(!g)return;
 const net=rrLocalSystemShown(),all=!net&&viewMode!=='journeys'&&serviceFilter==='local'&&zoom>=RR_LOCAL_COLOUR_ZOOM&&!selectedPath.length,only=all&&currentStation?new Set(rrFilterNets('Local')):null,onlyKey=only&&only.size?[...only].join('+'):'';
 app.classList.toggle('local-colours',!!(net||all));app.classList.toggle('local-system',!!net);
 const nearby=net||all?rrNearbyLocals():[];
 const sc=fit*zoom,key=net||all?[net||'*'+onlyKey,sc,document.documentElement.dataset.theme,...nearby.map(v=>v[0])].join('|'):'';if(g.dataset.key===key)return;g.dataset.key=key;g.replaceChildren();
 if(!net&&!all)return;
 // each line one continuous stroke (user 2026-11-20: "local colored line breaking"): a piece's lane offset used to be drawn as
 // its own short stroke, so pieces pulled apart at every bend. Now each colour's pieces are chained and the offset lines meet
 // at a mitre point (or halfway, where the lane changes or the bend is too sharp).
 const byCol=new Map(),f=v=>v.toFixed(2),stationPoints=rrLocalStationMarks();
 const widths=new Map();
 const lanes=new Map(),rrLocalEdgeCount=new Map();   // colour -> Map(edge key -> offset along the edge's lane frame normal); lines per piece
 // One lane frame per piece of track, the same way along the whole bundle (user 2026-11-20 "what is this?": the frame came
 // from the order of the end points' numbers, so neighbouring pieces could face opposite ways and the lanes swapped sides -
 // the lines crossed between stations in fans). Walked piece to piece: a neighbour faces the way that turns least.
 const FR=new Map(),kOf=(a,b)=>a<b?a+'_'+b:b+'_'+a,nbr=new Map(),bundles=new Map();
 for(const [n,m] of nearby){
  if((net&&n!==net)||(onlyKey&&!only.has(n)))continue;
  for(const [k,colours] of m){
   const [a,b]=k.split('_').map(Number);
   bundles.set(k,colours.join(','));
   for(const u of [a,b]){if(!nbr.has(u))nbr.set(u,[]);nbr.get(u).push(k)}
  }
 }
 // Finish orienting a shared corridor before crossing into a different
 // bundle. Otherwise an intersecting loop can orient each half from
 // opposite directions and make the colours swap sides at the junction.
 const orient=(first,direction)=>{
  const front=[[first,direction]];
  for(let i=0;i<front.length;i++){
   const [start,heading]=front[i];
   if(FR.has(start))continue;
   const bundle=bundles.get(start),queue=[start];
   FR.set(start,heading);
   while(queue.length){
    const k=queue.pop(),[u,v]=FR.get(k),du=[P[v][0]-P[u][0],P[v][1]-P[u][1]];
    for(const end of [u,v])for(const next of nbr.get(end)||[]){
     if(FR.has(next))continue;
     const [a,b]=next.split('_').map(Number),w=a===end?b:a;
     const towards=(P[w][0]-P[end][0])*du[0]+(P[w][1]-P[end][1])*du[1];
     const heading=(towards>=0)?[end,w]:[w,end];
     if(bundles.get(next)!==bundle){front.push([next,heading]);continue}
     FR.set(next,heading);queue.push(next);
    }
   }
  }
 };
 for(const k of bundles.keys()){
  if(FR.has(k))continue;
  const [a,b]=k.split('_').map(Number),east=P[b][0]>P[a][0]||(P[b][0]===P[a][0]&&P[b][1]>P[a][1]);
  orient(k,east?[a,b]:[b,a]);
 }
 // The line order comes from the published line list and stays fixed on consecutive pieces.
 // A branch can change sides at a junction, but shared lanes never exchange places mid-corridor.
 for(const [n,m] of nearby){
  if(net&&n!==net)continue;
  if(onlyKey&&!only.has(n))continue;
  const spacing=rrLocalLaneGap(n),gap=spacing/sc,width=spacing<3.4?spacing*.82:3;
  for(const [k,colours] of m){
   rrLocalEdgeCount.set(k,colours.length);
   colours.forEach((c,i)=>{
    if(!lanes.has(c))lanes.set(c,new Map());
    widths.set(c,Math.min(widths.get(c)??3,width));
    lanes.get(c).set(k,(i-(colours.length-1)/2)*gap);
   });
  }
 }
 for(const [c,em] of lanes){
  const gap=Math.min(3.4,widths.get(c)/.82)/sc;
  const adj=new Map();for(const k of em.keys()){const [a,b]=k.split('_').map(Number);for(const [u,v] of [[a,b],[b,a]]){if(!adj.has(u))adj.set(u,[]);adj.get(u).push(v)}}
  const used=new Set(),chains=[],key=(a,b)=>a<b?a+'_'+b:b+'_'+a;
  const walk=(s0,s1)=>{const ch=[s0,s1];used.add(key(s0,s1));let p=s0,q=s1;
   while((adj.get(q)||[]).length===2){const nx=adj.get(q).find(v=>v!==p);if(used.has(key(q,nx)))break;used.add(key(q,nx));ch.push(nx);p=q;q=nx}return ch};
  for(const [u,vs] of adj)if(vs.length!==2)for(const v of vs)if(!used.has(key(u,v)))chains.push(walk(u,v));
  for(const [u,vs] of adj)for(const v of vs)if(!used.has(key(u,v)))chains.push(walk(u,v));   // closed loops
  // Where one line forks (its branches part at a node), every branch starts from one point: the line's lane on its busiest
  // piece there. Each branch used to end on its own lane, so the fork showed as loose stubs (user 2026-11-25, Birchridge).
  const fork=u=>{if((adj.get(u)||[]).length<3)return null;let best=null,bn=-1;
   for(const v of adj.get(u)){const k=key(u,v),n=(rrLocalEdgeCount.get(k)||0);if(n>bn){bn=n;best=k}}
   const [lo,hi]=FR.get(best)||best.split('_').map(Number),L=Math.hypot(P[hi][0]-P[lo][0],P[hi][1]-P[lo][1])||1,o=em.get(best)||0;
   return [P[u][0]-(P[hi][1]-P[lo][1])/L*o,P[u][1]+(P[hi][0]-P[lo][0])/L*o]};
  let d='';
  const termini=rrLocalOverviewTermini.get(c);
  for(const chain of chains){
   const first=adj.get(chain[0]).length===1?rrLocalTerminusTrim(chain,termini,true):null;
   const last=adj.get(chain.at(-1)).length===1?rrLocalTerminusTrim(chain,termini,false):null;
   const ch=chain.slice(first?.edge??0,(last?.edge??chain.length-2)+2);
   const seg=[];for(let i=0;i+1<ch.length;i++){const a=ch[i],b=ch[i+1],[x1,y1]=P[a],[x2,y2]=P[b],L=Math.hypot(x2-x1,y2-y1)||1;
    const [lo,hi]=FR.get(key(a,b))||[Math.min(a,b),Math.max(a,b)],[cx1,cy1]=P[lo],[cx2,cy2]=P[hi],Lc=Math.hypot(cx2-cx1,cy2-cy1)||1,o=em.get(key(a,b))||0;
    seg.push({p:[x1,y1],q:[x2,y2],d:[(x2-x1)/L,(y2-y1)/L],off:[-(cy2-cy1)/Lc*o,(cx2-cx1)/Lc*o]})}
   if(!seg.length)continue;
   const pts=[first?.point||fork(ch[0])||[seg[0].p[0]+seg[0].off[0],seg[0].p[1]+seg[0].off[1]]];
   for(let i=1;i<seg.length;i++){const A=seg[i-1],B=seg[i],v=B.p,a0=[v[0]+A.off[0],v[1]+A.off[1]],b0=[v[0]+B.off[0],v[1]+B.off[1]];
    const cr=A.d[0]*B.d[1]-A.d[1]*B.d[0];let m=[(a0[0]+b0[0])/2,(a0[1]+b0[1])/2];
    if(Math.abs(cr)>0.02){const t=((b0[0]-a0[0])*B.d[1]-(b0[1]-a0[1])*B.d[0])/cr,q=[a0[0]+A.d[0]*t,a0[1]+A.d[1]*t];if(Math.hypot(q[0]-v[0],q[1]-v[1])<=4*gap+1e-9)m=q}
    pts.push(m)}
   const z=seg.at(-1);pts.push(last?.point||fork(ch.at(-1))||[z.q[0]+z.off[0],z.q[1]+z.off[1]]);
   // Lane offsets can introduce a short backward step at a junction. Keep forward track vertices and station points.
   let lastKept=0,kept=1;
   for(let i=1;i+1<pts.length;i++){
    const [x,y]=pts[i],[lastX,lastY]=pts[kept-1],dx=x-lastX,dy=y-lastY;
    const [railX,railY]=P[ch[i]],[lastRailX,lastRailY]=P[ch[lastKept]];
    const reverses=dx*(railX-lastRailX)+dy*(railY-lastRailY)<0;
    if(reverses&&Math.hypot(dx,dy)<gap/2&&!stationPoints.has(ch[i]))continue;
    pts[kept++]=pts[i];lastKept=i;
   }
   pts[kept++]=pts.at(-1);pts.length=kept;
   // a smooth curve through every point (Catmull-Rom as Bezier; user 2026-11-20 "curve, not zig zag"): it still passes
   // through each station's point, so the markers stay on the line
   d+='M'+f(pts[0][0])+' '+f(pts[0][1]);
   for(let i=0;i+1<pts.length;i++){const p0=pts[i-1]||pts[i],p1=pts[i],p2=pts[i+1],p3=pts[i+2]||p2;
    // handles no longer than a third of their own piece (user 2026-11-25 "what is this": beside a very short piece of track
    // the full-length handles overshot it, so the line drew a small knot or hook at that vertex)
    const L=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]),cap=(v)=>{const l=Math.hypot(v[0],v[1]),k=l>L/3?L/3/l:1;return [v[0]*k,v[1]*k]};
    // and never pointing backwards along their piece: at a sharp corner the handle is dropped, so the line turns at the
    // point instead of looping past it
    const fw=v=>v[0]*(p2[0]-p1[0])+v[1]*(p2[1]-p1[1])>0?v:[0,0];
    const t1=fw(cap([(p2[0]-p0[0])/6,(p2[1]-p0[1])/6])),t2=fw(cap([(p3[0]-p1[0])/6,(p3[1]-p1[1])/6]));
    d+='C'+f(p1[0]+t1[0])+' '+f(p1[1]+t1[1])+' '+f(p2[0]-t2[0])+' '+f(p2[1]-t2[1])+' '+f(p2[0])+' '+f(p2[1])}}
  byCol.set(c,d)}
 const cores=[];
 for(const [c,d] of byCol){
  // a hollow line: the selected route's core (2.5 of a 5.5 line) between two 1.2 px rings (owner 2026-12-19 chose B of
  // 0.8 / 1.0 / 1.2 px rings, "try slightly thicker strokes")
  const hollow=c.endsWith(RR_LOCAL_HOLLOW),core=widths.get(c)*2.5/RR_ROUTE_WIDTH,w=hollow?core+2*RR_LOCAL_HOLLOW_RING:widths.get(c);
  const path=se('path',{d,class:'local-colour',stroke:rrVisibleServiceAccent(hollow?c.slice(0,-RR_LOCAL_HOLLOW.length):c)});
  path.style.strokeWidth=String(w);
  g.append(path);
  if(hollow){const p=se('path',{d,class:'local-colour-core'});p.style.strokeWidth=String(core);cores.push(p)}
 }
 g.append(...cores);   // after every stroke, so crossing lines never cover a hollow line's core
}
// Choosing a station brings it into view, close enough to see its neighbours (about 50 km across the map's shorter side);
// a map already zoomed in further stays at its zoom.
function rrFocusStation(name){const s=S.get(name);if(!s||!W||!H)return;
 zoom=Math.max(1,Math.min(28,rrMaxZoom(),Math.max(zoom,Math.min(W,H)/(50*RR_UNITS_PER_KM)/fit)));const sc=fit*zoom;
 const [px_,py_]=s.gisPoint??P[s.point]??[s.x,s.y];panX=W/2-px_*sc-((W-graphWidth*sc)/2-minX*sc);panY=H/2-py_*sc-((H-graphHeight*sc)/2-minY*sc);updateWorld()}
// A line's ends as on RER line maps: the ends of one side stacked, their branches forking into the line, the line, then the
// other side's branches forking out to its ends. One end a side is a plain line between two names.
function rrLineEnds(a,z,color,links=false){const nm=n=>links?rrStnLink(n):rrWrapStationName(n),side=(e,k)=>`<ul class="le-side le-${k}">${e.map(n=>`<li>${nm(n)}</li>`).join('')}</ul>`;
 return `<div class="line-ends${links?' le-lg':''}" style="--le:${color}" role="group" aria-label="Runs between ${a.join(' or ')} and ${z.join(' or ')}">${side(a,'a')}<span class="le-trunk" aria-hidden="true"></span>${side(z,'z')}</div>`}
function rrSystemLink(type,net,train=null){return type==='Local'&&net?`<button type="button" class="rr-system-link" data-system="${net}" data-type="${type}" title="Network details">${rrServiceLabel(type,net,train)}</button>`:rrServiceLabel(type,net,train)}
/* Local network page (passenger facing, no network statistics): each line with its ends (the letter only, as on the trains),
   the stations to change for Mainline and Regio trains, and when trains run. */
/* Regio networks get the same page (user 2026-11-21: "each regional system get a network page, same treatment as local"): one row
   per line number (RX / RS are stopping patterns of one line), change stations for Mainline and Local. */
function fillLocalSystem(net,from=currentStation,type='Local'){
 if(type!=='Local')return;   // Regio has no network page (user 2026-11-22: "no more dedicated network details for regio")
 const trains=TRAINS.filter(t=>t.type===type&&t.network===net);if(!trains.length)return;
 const regio=type==='Regio';
 const key=t=>regio?String(t.line):t.ring&&net===rrReviewNames.city('Havenbolme')?'S11':rrLocalLetter(t);
 const letters=new Map();for(const t of trains){const k=key(t);if(!letters.has(k))letters.set(k,[]);letters.get(k).push(t)}
 const order=[...letters.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const stations=new Set(trains.flatMap(t=>t.route.map(r=>r[0])));
 const lines=order.map(k=>{const ts=regio?[...letters.get(k)].sort((x,y)=>(x.pattern==='RS'?0:1)-(y.pattern==='RS'?0:1)):letters.get(k),branches=[...new Set(ts.map(t=>regio?t.pattern:t.line))];
  if(ts[0].ring){
   const badges=net===rrReviewNames.city('Havenbolme')?['cw','ccw'].map(direction=>ts.find(t=>t.ring===direction)).filter(Boolean):[ts[0]];
   return `<button type="button" class="system-line" data-line="${badges[0].line}" title="Route details"><span class="system-line-badges">${badges.map(t_=>rrBadge(t_)).join('')}</span><span class="system-line-ends ring-facts">Ring line</span><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>`;
  }
  const runs=(regio?branches.map(b=>ts.filter(t=>t.pattern===b&&t.dir===1).sort((x,y)=>y.route.length-x.route.length)[0]||ts.find(t=>t.pattern===b)):rrLocalBranches(ts)).map(t=>t.route.map(r=>r[0]));
  // ends as on the route page: every branch faces the longest one's way; a branch ending part-way along another is not an end
  runs.sort((x,y)=>y.length-x.length);for(let i=1;i<runs.length;i++){const ix=runs[i].map(n=>runs[0].indexOf(n)).filter(j=>j>=0);if(ix.length>1&&ix[0]>ix.at(-1))runs[i]=[...runs[i]].reverse()}
  const inner=new Set(runs.flatMap(r=>r.slice(1,-1))),side=f=>{const e=[...new Set(runs.map(f))],o=e.filter(n=>!inner.has(n));return o.length?o:e};
  const a=side(r=>r[0]),z=side(r=>r.at(-1));
  if(regio){const pats=[...new Map(ts.map(t=>[t.pattern,t])).values()].sort((x,y)=>(x.pattern==='RX'?0:1)-(y.pattern==='RX'?0:1));
   return `<button type="button" class="system-line system-line-tile${String(ts[0].line).length>2?' system-line-wide':''}" data-line="${ts[0].line}" title="Route details" aria-label="Line ${ts[0].line}: ${pats.map(t=>t.pattern+' '+t.line).join(', ')}"><span class="system-line-badges">${pats.map(t_=>rrBadge(t_)).join('')}</span></button>`}   // a compact tile per line, RX and RS side by side (user 2026-11-22: "more compact way to present")
  return `<button type="button" class="system-line" data-line="${ts[0].line}" title="Route details"><span class="system-line-badge">${rrBadge(ts[0])}</span>${rrLineEnds(a,z,rrTrainCss(ts[0]))}<svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>`}).join('');
 rrDetailsHeading('Network details','rr-ui-more');$('focusRoute').hidden=false;rrLocalSystem=regio?null:net;
 rrFocusSystem={type,net,names:stations,lines:regio?[...new Map(trains.filter(t=>t.dir===1).map(t=>[t.line+'|'+t.pattern+'|'+t.mp,t])).values()].map(t=>[getTrainPath(t),rrMapColor(t)]):[]};
 detail.innerHTML=`<div class="train-hero system-hero" data-system="${net}" data-type="${type}"><div class="system-name">${rrServiceLabel(type,net)}</div></div>
 <section class="rr-card"><h3 class="rr-card-title">Lines</h3><div class="system-lines${regio?' system-lines-tiles':' system-lines-local'}">${lines}</div></section>
 <!-- no change-station list: which trains call where is on each station's page (user 2026-11-21: "is this really useful?") -->
 <!-- no service hours: first / last train of a whole network told passengers nothing (user 2026-11-22: "remove this, no use") -->`;
 detail.querySelectorAll('.system-line').forEach(b=>b.addEventListener('click',()=>fillRouteInfo(type,net,b.dataset.line,from)));
 selectedJourney=null;selectedLegPaths=[];selectedTrain=null;selectedRouteLine=null;selectedPath=[];selectedNames=from&&stations.has(from)?[from]:[];manualTrace=false;rrRouteMinor=new Set();
 routeWorld.replaceChildren();drawBoard();
 const pts=regio?[...new Set(trains.filter(t=>t.dir===1).flatMap(t=>getTrainPath(t)))]:null;   // a Regio network: fit the map to its lines
 detail.scrollTop=0;app.classList.add('detail-open');drawMap();requestAnimationFrame(()=>{resize();regio?(pts.length&&focusRoute(pts)):focusRoute()});rrSyncHash();
}
detail.addEventListener('click',e=>{const b=e.target.closest('.rr-system-link');if(b){e.preventDefault();fillLocalSystem(b.dataset.system,currentStation,b.dataset.type||'Local')}});
function focusRoute(ids=selectedPath.length?selectedPath:rrLocalSystemPoints()){
 if(!ids.length||!W||!H)return;
 const coords=ids.map(i=>P[i]);
 const left=Math.min(...coords.map(p=>p[0])),right=Math.max(...coords.map(p=>p[0]));
 const top=Math.min(...coords.map(p=>p[1])),bottom=Math.max(...coords.map(p=>p[1]));
 // geographic map: a city trip is only a few km across, so fit it closely (the side panels' margin is in pixels)
 // Keep the onward route's end markers clear of the zoom controls at the bottom.
 const height=selectedTrain&&rrTrainReturn?.previous?H-36:H;
 const targetScale=Math.min((W-96)/Math.max(36,right-left+16),(height-96)/Math.max(36,bottom-top+16));
 zoom=Math.max(1,Math.min(28,rrMaxZoom(),targetScale/fit));
 const sc=fit*zoom;
 const centreX=(left+right)/2,centreY=(top+bottom)/2;
 panX=(W/2-centreX*sc)-((W-graphWidth*sc)/2-minX*sc);
 panY=(height/2-centreY*sc)-((H-graphHeight*sc)/2-minY*sc);
 updateWorld();
 if(matchMedia('(max-width:750px)').matches)container.scrollIntoView({behavior:'smooth',block:'nearest'});
}

// Phones: the list and the map each get the whole screen, switched by a
// floating button, instead of two small scrolling boxes stacked together.
function rrSetPhoneView(showMap,scroll=true){
 app.classList.toggle('phone-map',showMap);
 const btn=$('rrPhoneToggle');btn.setAttribute('aria-pressed',String(showMap));
 btn.querySelector('use').setAttribute('href',showMap?'#rr-ui-list':'#rr-ui-map');
 btn.querySelector('.rr-phone-toggle-text').textContent=showMap?'Timetable':'Map';
 if(scroll)window.scrollTo(0,0);
 if(showMap)requestAnimationFrame(()=>{resize();rrTubeResume()});
}
$('rrPhoneToggle').addEventListener('click',()=>rrSetPhoneView(!app.classList.contains('phone-map')));
$('focusRoute').addEventListener('click',()=>{
 if(matchMedia('(max-width:750px)').matches){app.classList.remove('detail-open');rrSetPhoneView(true,false);requestAnimationFrame(()=>{resize();focusRoute()})}
 else focusRoute();
});

function fitMap(){rrStopZoomMotion();zoom=1;panX=panY=0;updateWorld()}
// Pointer gestures: start on empty track, labels, or station dots.
// A short press selects a station; moving >5px pans without selecting text.
let dragging=false,lastX=0,lastY=0,startX=0,startY=0,moved=false,activePointer=null;
map.addEventListener('selectstart',e=>e.preventDefault());
map.addEventListener('dragstart',e=>e.preventDefault());
map.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'||(e.pointerType==='mouse'&&e.button!==0)||e.isPrimary===false)return;
 rrStopZoomMotion();
 dragging=true;moved=false;activePointer=e.pointerId;
 startX=lastX=e.clientX;startY=lastY=e.clientY;
 e.preventDefault(); // prevent native SVG text selection while keeping click/tap behavior
});
map.addEventListener('pointermove',e=>{
 if(!dragging||e.pointerId!==activePointer)return;
 const dx=e.clientX-lastX,dy=e.clientY-lastY;
 if(!moved&&Math.hypot(e.clientX-startX,e.clientY-startY)>5){
  moved=true;map.classList.add('drag');
  try{map.setPointerCapture(e.pointerId)}catch(_){}
 }
 if(moved){e.preventDefault();panX+=dx;panY+=dy;rrPlaceWorld();rrRedrawSoon(120)}
 lastX=e.clientX;lastY=e.clientY;
});
function finishPan(e){
 if(e.pointerId!==activePointer)return;
 if(moved)rrRedraw();
 dragging=false;activePointer=null;map.classList.remove('drag');
 if(map.hasPointerCapture(e.pointerId))try{map.releasePointerCapture(e.pointerId)}catch(_){}
}
map.addEventListener('pointerup',finishPan);
map.addEventListener('pointercancel',finishPan);
// One finger scrolls the page. A two-finger gesture moves the map once per
// frame, then refreshes track detail and labels after the fingers lift.
let touchGesture=null,blockGestureClickUntil=0;
function gesturePoint(touches){
 const a=touches[0],b=touches[1];
 return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
  distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
}
function rrStartTouchGesture(touches){
 rrStopZoomMotion();
 rrCancelMapRedraw();
 const {left,top}=map.getBoundingClientRect();
 touchGesture={point:gesturePoint(touches),left,top,next:null,frame:0};
 blockGestureClickUntil=Date.now()+900;
}
function rrApplyTouchGesture(){
 const gesture=touchGesture;
 cancelAnimationFrame(gesture.frame);
 gesture.frame=0;
 const {point,next,left,top}=gesture;
 if(!next)return;
 rrSetMapScale(next.distance/point.distance,point.x-left,point.y-top);
 panX+=next.x-point.x;
 panY+=next.y-point.y;
 rrPlaceWorld();
 gesture.point=next;
 gesture.next=null;
}
map.addEventListener('touchstart',e=>{
 if(e.touches.length<2){
  // A fresh tap can select a station immediately after a pinch.
  if(!touchGesture){blockGestureClickUntil=0;moved=false}
  return;
 }
 if(touchGesture)rrApplyTouchGesture();
 rrStartTouchGesture(e.touches);
 e.preventDefault();
},{passive:false});
map.addEventListener('touchmove',e=>{
 if(e.touches.length<2)return;
 e.preventDefault();
 if(!touchGesture){rrStartTouchGesture(e.touches);return}
 touchGesture.next=gesturePoint(e.touches);
 if(!touchGesture.frame)touchGesture.frame=requestAnimationFrame(rrApplyTouchGesture);
},{passive:false});
function endTouchGesture(e){
 if(!touchGesture)return;
 rrApplyTouchGesture();
 if(e.touches.length>=2)touchGesture.point=gesturePoint(e.touches);
 else{
  touchGesture=null;
  blockGestureClickUntil=Date.now()+900;
  rrRedrawSoon();
 }
}
map.addEventListener('touchend',endTouchGesture,{passive:true});
map.addEventListener('touchcancel',endTouchGesture,{passive:true});
// A drag must never activate the station click underneath it.
map.addEventListener('click',e=>{
 if(moved||touchGesture||Date.now()<blockGestureClickUntil){e.preventDefault();e.stopImmediatePropagation()}
},true);
map.addEventListener('wheel',e=>{
 if(!e.deltaY)return;
 e.preventDefault();
 const rect=map.getBoundingClientRect();
 const unit=e.deltaMode===1?16:e.deltaMode===2?rect.height:1;
 const delta=Math.max(-160,Math.min(160,e.deltaY*unit));
 rrAnimateZoom(Math.exp(-delta*(e.ctrlKey ? .006 : .0017)),e.clientX-rect.left,e.clientY-rect.top);
},{passive:false});
$('zoomIn').onclick=()=>rrAnimateZoom(1.25);
$('zoomOut').onclick=()=>rrAnimateZoom(.8);
$('zoomFit').onclick=fitMap;

// Passenger journey planning. A connection must be formed by trains actually
// calling at both stations in the correct order, with enough time to change.
let routeOutline=false;   // the selected route belongs to outline-badge trains (IC, RS): its line is drawn hollow, like the badge (user 2026-11-24)
let viewMode='departures',journeyResults=[],selectedJourney=null,journeyShown=12,selectedLegPaths=[],appliedJourneyQuery=null,journeyEditing=false;
const JOURNEY_MAX_RESULTS=260;
function fmtDuration(n){const h=Math.floor(n/60),m=n%60;return h?(m?`${h}h ${String(m).padStart(2,'0')}m`:`${h}h`):`${m} min`}
// Day marks (+1) count Radeland days from a reference day: the selected call in Train details or
// the journey's first departure, so a mark only shows where a train really runs past midnight; the day dividers give the day.
// Boards, next departures and the selected train clock pass base null: no day marks, like real station boards - a rolling list of the next trains,
// where a delay past midnight reads "23:58, expected 00:08" (owner 2026-12-16).
function rrDayIdx(s){return Math.floor(timeOrdinal(s)/1440)}
function timeMarkup(s,base=0){
 if(!/^\d{1,2}:\d{2}(\s*\+\d+)?$/.test(String(s)))return String(s);
 const total=timeOrdinal(s),day=base==null?0:Math.floor(total/1440)-base,hm=rrMinutesToInput(total);
 // Keep time and the day-offset together as one non-wrapping unit.
 return `<span class="time-value"><span class="time-primary">${hm}</span>${day?` <span class="day-offset">${day>0?'+':'−'}${Math.abs(day)}</span>`:''}</span>`;
}
function delayMinutes(status){const m=String(status||'').match(/Expected\s*\+(\d+)\s*min/i);return m?+m[1]:0}
// Existing calls keep their original delay; newly introduced major calls
// have interpolated delays. Only inserted stops have a third field (1).
/* A delayed train's delay stop by stop (user 2026-11-20: "time travel 55-53?" - the delay was cut on a fixed schedule and
   forced to zero at the terminus, so a revised time could fall before the stop before it). Walked along the route: the
   train makes up at most a fifth of each section's scheduled running time, so it never reaches a stop earlier than it left
   the one before; the delay eases off towards the end and wobbles by a minute or two, as in real running. */
const rrDelayCache=new Map();
function stopDelays(t){
 const base=delayMinutes(t.status),key=t.id+'|'+base;
 if(rrDelayCache.has(key))return rrDelayCache.get(key);
 const n=t.route.length,out=new Array(n).fill(0);
 if(base>0){
  const serial=Number((t.id.match(/\d+/)||['0'])[0]);out[0]=base;
  for(let i=1;i<n;i++){
   const run=Math.max(0,timeOrdinal(t.route[i][1])-timeOrdinal(t.route[i-1][1]));
   const target=Math.max(0,Math.min(base+2,Math.round(base*(1-.65*i/Math.max(1,n-1)))+((serial+i*7)%5)-2));
   out[i]=Math.max(target,out[i-1]-Math.floor(run*.2),0);
  }
 }
 rrDelayCache.set(key,out);return out;
}
function stopDelay(t,index){return stopDelays(t)[index]||0}
function stopOrdinal(t,index){return timeOrdinal(t.route[index][1])+stopDelay(t,index)}
function stopStatus(t,index){
 if(!delayMinutes(t.status))return t.status;
 const delay=stopDelay(t,index);
 return delay?`Expected +${delay} min`:'On time';
}
function shiftTimeString(s,mins){
 const total=timeOrdinal(s)+(+mins||0),day=Math.floor(total/1440),h=String(Math.floor(total/60)%24).padStart(2,'0'),m=String(total%60).padStart(2,'0');
 return `${h}:${m}${day?` +${day}`:''}`;
}
function delayedTimeMarkup(s,status,base=0){
 if(base==null)s=rrMinutesToInput(timeOrdinal(s));   // boards: no day marks, in the label either
 if(statusTone(status)==='cancelled')return `<span class="time-cancelled" aria-label="Cancelled, was due ${s}"><span aria-hidden="true">${timeMarkup(s,base)}</span></span>`;   // crossed out (user 2026-11-20)
 const delay=delayMinutes(status);
 if(delay<=0)return timeMarkup(s,base);
 return `<span class="time-delayed" aria-label="Due ${s}; expected ${base==null?shiftTimeString(s,delay).replace(/\s*\+\d+$/,''):shiftTimeString(s,delay)}"><span class="scheduled-time" aria-hidden="true">${timeMarkup(s,base)}</span> <span class="retime-box" aria-hidden="true">${timeMarkup(shiftTimeString(s,delay),base)}</span></span>`;
}
function clockText(v){const day=Math.floor(v/1440);return timeMarkup(String(Math.floor(v/60)%24).padStart(2,'0')+':'+String(v%60).padStart(2,'0')+(day?' +'+day:''))}
function clockTextDelayed(original,status){return delayedTimeMarkup(original,status)}
function stopTimeMarkup(t,index,base=rrDayIdx(t.route[Math.min(t.hereIndex??0,t.route.length-1)][1]),arriving=false){
 return delayedTimeMarkup(arriving?rrBookedArrival(t,index):t.route[index][1],stopStatus(t,index),base);
}
function rrJourneyBase(j){return Math.floor(j.dep/1440)}
let rrJourneyDay=0;   // the day a shown journey's times count from
function journeyLeg(t,a,b,at=stopOrdinal){
 const ia=typeof a==='number'?a:t.route.findIndex(p=>p[0]===a);
 const ib=typeof b==='number'?b:t.route.findIndex((p,i)=>i>ia&&p[0]===b);
 if(ia<0||ib<=ia)return null;
 const dep=at(t,ia),arr=at(t,ib)-rrDwellMinutes(t,ib);
 if(arr<=dep)return null;
 return {train:t,from:t.route[ia][0],to:t.route[ib][0],fromIdx:ia,toIdx:ib,dep,arr};
}
const rrFootLinks=new Map();
for(const {a,b,minutes,meters,platformBuffer} of GRAPH.walkTransfers||[]){
 if(!rrFootLinks.has(a))rrFootLinks.set(a,{from:a,to:b,minutes,meters,platformBuffer});
 if(!rrFootLinks.has(b))rrFootLinks.set(b,{from:b,to:a,minutes,meters,platformBuffer});
}
function rrFootLink(station){return rrFootLinks.get(station)||null}
function rrFootPart(link,before,dep){return {...link,before,dep,arr:dep+link.minutes}}
function rrDirectJourney(j){return j.change===0&&!j.walks?.length}
function rrJourneyEndpoints(j){
 const first=j.legs[0],last=j.legs.at(-1);
 return [j.walks?.find(w=>w.before===0)?.from||first.from,j.walks?.find(w=>w.before===j.legs.length)?.to||last.to];
}
function rrFootTitle(w){
 const en=`Walk to ${w.to}`,fr=`Marcher jusqu’à ${w.to}`;
 return `<span data-rr-fr="${fr}">${en}</span>`;
}
const RR_WALK_ICON='<svg class="rr-action-icon rr-walk-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-change"></use></svg>';
function rrWalkTimeline(w,base,nextLeg){
 const beforeDeparture=nextLeg?nextLeg.dep-w.arr:0;
 const waiting=beforeDeparture>0
  ?`<span class="transfer-detail" data-rr-fr="${beforeDeparture} min avant le départ">${beforeDeparture} min before departure</span>`:'';
 return `<li class="jt-row jt-transfer" data-rr-walking><div class="jt-time">${w.before===0?rrWalkClock(w.dep,base):''}</div><div class="jt-spine jt-in-${w.before===0?'none':'dot'} jt-out-${nextLeg?'dot':'none'}" aria-hidden="true"></div><div class="jt-transfer-box"><strong>${RR_WALK_ICON}${rrFootTitle(w)}</strong><span class="transfer-detail">${w.minutes} min · ${w.meters} m</span>${waiting}</div></li>`;
}
function rrWalkClock(n,base){
 const days=Math.floor(n/1440),within=((n%1440)+1440)%1440;
 let text=rrMinutesToInput(within);
 if(days>0)text+=` +${days}`;
 if(days<0)return `<span class="time-value"><span class="time-primary">${text}</span> <span class="day-offset">−${base-days}</span></span>`;
 return timeMarkup(text,base);
}
// leg.day: the calendar day the train starts, so a journey left open over midnight still reads the right day
function rrDayNumber(){return Date.parse(RR_DAY_KEY)/864e5}
function rrJourneyDisplayTrain(leg){return rrTrainOn(leg.train,leg.day-rrDayNumber())}
function rrJourneyStopTime(leg,index,base,train=rrJourneyDisplayTrain(leg)){
 return stopTimeMarkup(train,index,base-leg.shift/1440,index===leg.toIdx);
}
function rrJourneyTimeEnds(j,base){
 const start=j.legs[0],end=j.legs.at(-1);
 return [
  j.walks?.some(w=>w.before===0)?rrWalkClock(j.dep,base):rrJourneyStopTime(start,start.fromIdx,base),
  j.walks?.some(w=>w.before===j.legs.length)?rrWalkClock(j.arr,base):rrJourneyStopTime(end,end.toIdx,base)
 ];
}
function rrJourneySummary(j){
 const breaks=j.stopovers?.filter(stop=>stop.minutes>0).length||0;
 if(breaks){
  const stops=breaks+' '+(breaks===1?'stopover':'stopovers');
  return j.change?j.change+' '+(j.change===1?'change':'changes')+' · '+stops:stops;
 }
 return j.change||j.walks?.length?`${j.change} ${j.change===1?'change':'changes'}`:'Direct';
}
function rrJourneyOptions(value={}){
 if(typeof value==='boolean')value={trainType:value?'high-speed':'all'};
 const {maxChanges=2,minChange=0,trainType='all',planned=false,via='',stopover=0,window=null}=value;
 const stopovers=(value.stopovers??(via?[{station:via,minutes:stopover}]:[])).map(({station,minutes})=>({
  station,minutes:Number.isInteger(minutes)?Math.max(0,Math.min(720,minutes)):0
 }));
 const first=stopovers[0];
 return {
  maxChanges:[0,1,2,Infinity].includes(maxChanges)?maxChanges:2,
  minChange:Number.isInteger(minChange)?Math.max(0,Math.min(720,minChange)):0,
  trainType:['all','mainline','high-speed','regional'].includes(trainType)?trainType:'all',
  planned,stopovers,via:first?.station??'',stopover:first?.minutes??0,window,today:rrDayNumber()
 };
}
function rrJourneyTrainAllowed(train,options,planned=options.planned){
 if(!planned&&statusTone(train.status)==='cancelled')return false;
 const regional=train.type==='Local'||train.type==='Regio';
 if(options.trainType==='regional')return regional;
 if(options.trainType==='mainline')return !regional;
 return options.trainType!=='high-speed'||(!train.bus&&isHighSpeed(train));
}
function rrJourneyResults(candidates){
 // Keep alternatives with fewer changes even when a faster route exists.
 // Starting with the latest departures makes the dominance test a single pass.
 const earliest=Array(1+candidates.reduce((max,j)=>Math.max(max,j.change),0)).fill(Infinity);
 let previous=null;
 return candidates.sort((a,b)=>b.dep-a.dep||a.arr-b.arr||a.change-b.change||a.key.localeCompare(b.key))
  .filter(j=>{
   const same=previous&&j.dep===previous.dep&&j.arr===previous.arr&&j.change===previous.change;
   const dominated=earliest[j.change]<=j.arr||earliest.slice(0,j.change).some(a=>a<=j.arr);
   if(!dominated||same){earliest[j.change]=j.arr;previous=j;return true}
   return false;
  }).sort((a,b)=>a.dep-b.dep||a.change-b.change||a.arr-b.arr||a.key.localeCompare(b.key));
}
function findJourneys(from,to,value=false){
 const options=rrJourneyOptions(value);
 const rail=findRailJourneys(from,to,options);
 if(!options.maxChanges||from===to)return rail;
 const plus=[],entry=rrFootLink(from),exit=rrFootLink(to);
 if(entry&&entry.to!==to){
  const walkTime=entry.minutes+entry.platformBuffer;
  const window=rrShiftJourneyWindow(options.window,walkTime,0);
  for(const j of findRailJourneys(entry.to,to,{...options,window},false)){
   const depart=j.dep-walkTime;
   plus.push({...j,key:`walk|${from}|${j.key}`,dep:depart,walks:[rrFootPart(entry,0,depart),...(j.walks||[])]});
  }
 }
 if(exit&&exit.to!==from){
  const walkLink={...exit,from:exit.to,to:exit.from};
  const window=rrShiftJourneyWindow(options.window,0,-exit.minutes);
  for(const j of findRailJourneys(from,exit.to,{...options,window},false)){
   plus.push({...j,key:`${j.key}|${to}|walk`,arr:j.arr+exit.minutes,walks:[...(j.walks||[]),rrFootPart(walkLink,j.legs.length,j.arr)]});
  }
 }
 return plus.length?rrJourneyResults([...rail,...plus]):rail;
}
// Compare all legs on one calendar: minute zero is midnight on the search date.
function rrShiftJourneyWindow(window,dep,arr){
 if(!window)return null;
 return {...window,depFrom:window.depFrom+dep,depBefore:window.depBefore+dep,arrFrom:window.arrFrom+arr,arrBy:window.arrBy+arr};
}
const rrJourneyTimetables=new WeakMap();
function rrJourneyCallTimes(route){
 let scheduled=rrJourneyTimetables.get(route);
 if(!scheduled){
  scheduled=route.map(call=>timeOrdinal(call[1]));
  rrJourneyTimetables.set(route,scheduled);
 }
 return scheduled;
}
function rrJourneyRuns(train,options){
 const window=options.window;
 if(!rrJourneyTrainAllowed(train,options,!!window||options.planned))return [];
 const scheduled=rrJourneyCallTimes(train.route);
 if(train.bus){
  if(!window&&(options.planned||train.offset))return [];
  const shift=(window?.liveShift??0)+train.offset*1440;
  if(window&&(scheduled.at(-1)+shift<window.depFrom||scheduled[0]+shift>window.arrBy))return [];
  return [{train,at:(_,i)=>scheduled[i]+shift,shift,day:options.today}];
 }
 // A timetable's scheduled minutes are stable. Use each day's delay separately
 // so neither live delays nor cancellations are cached across searches.
 const run=(day,shift)=>{
  const known=day===0||day===-1&&(rrRoad.yesterdayRuns.has(train.id)||rrRoad.yesterday.has(train.id)),ran=known?rrTrainOn(train,day):null;
  if(ran&&statusTone(ran.status)==='cancelled')return [];
  const live=ran&&delayMinutes(ran.status)>0?stopDelays(ran):null;
  return [{train,at:live?(_,i)=>scheduled[i]+live[i]+shift:(_,i)=>scheduled[i]+shift,shift,day:options.today+day}];
 };
 if(!window)return run(options.planned?1:0,0);
 const startDay=Math.ceil((window.depFrom-scheduled.at(-1)-60)/1440);
 const endDay=Math.floor((Math.min(window.arrBy,window.depBefore+(window.horizon??1440))-scheduled[0])/1440);
 const runs=[];
 for(let day=startDay;day<=endDay;day++){
  const shift=day*1440;
  runs.push(...run((shift-window.liveShift)/1440,shift));
 }
 return runs;
}
function rrViaOnLeg(leg,options){return !options.via||!options.stopover&&leg.viaIdx!==undefined}
function rrViaAtChange(first,second,walk,options){
 return options.stopover>0&&!walk&&first.to===options.via&&second.dep-first.arr>=options.stopover;
}
function rrJourneyStopovers(j,stops){
 const visits=[];
 for(let index=0;index<j.legs.length&&visits.length<stops.length;index++){
  const leg=j.legs[index],next=j.legs[index+1];
  for(let call=leg.fromIdx;call<=leg.toIdx&&visits.length<stops.length;call++){
   const stop=stops[visits.length];
   if(leg.train.route[call][0]!==stop.station)continue;
   if(!stop.minutes)visits.push({station:stop.station,index,call});
   else if(call===leg.toIdx&&next?.from===stop.station&&next.dep-leg.arr>=stop.minutes){
    visits.push({station:stop.station,index,minutes:next.dep-leg.arr});
   }
  }
 }
 return visits;
}
const rrTimedRegioConnections = new Map();
for(const {station,a,b,minutes} of GRAPH.timedRegioConnections||[]){
 const key=(x,y)=>[station,...x,...y].join('|');
 rrTimedRegioConnections.set(key(a,b),minutes);
 rrTimedRegioConnections.set(key(b,a),minutes);
}
const rrPlatformInterchanges = new Map();
for(const {station,a,b,minutes} of GRAPH.platformInterchanges||[]){
 rrPlatformInterchanges.set([station,a,b].join('|'),minutes);
 rrPlatformInterchanges.set([station,b,a].join('|'),minutes);
}
const rrVariableChangeStations=new Map();
for(const changes of [GRAPH.timedRegioConnections,GRAPH.platformInterchanges]){
 for(const {station,minutes} of changes||[]){
  rrVariableChangeStations.set(station,Math.max(rrVariableChangeStations.get(station)??12,minutes));
 }
}
function rrRailChangeMinutes(station,arriving,departing){
 if(arriving.bus||departing.bus)return 12;
 if(!rrVariableChangeStations.has(station))return 12;
 const from=(arriving.basePlatforms||arriving.platforms)?.[station];
 const to=(departing.basePlatforms||departing.platforms)?.[station];
 const platformTime=rrPlatformInterchanges.get([station,from,to].join('|'));
 if(platformTime!==undefined)return platformTime;
 if(![arriving.type,departing.type].every(type=>type==='Local'||type==='Regio'))return 12;
 const key=[station,arriving.network,arriving.line,departing.network,departing.line].join('|');
 return rrTimedRegioConnections.get(key)??12;
}
function rrJourneyTransferTargets(station,allowWalking){
 const walk=allowWalking&&rrFootLink(station);
 return walk?[[station,null],[walk.to,walk]]:[[station,null]];
}
function rrJourneyDeparturesIndex(legs){
 const index=new Map();
 for(const leg of legs){
  if(!index.has(leg.from))index.set(leg.from,[]);
  index.get(leg.from).push(leg);
 }
 for(const list of index.values())list.sort((a,b)=>a.dep-b.dep||a.arr-b.arr);
 return index;
}
function rrJourneyChangeDeadline(at,station,options){
 const stopover=station===options.via?options.stopover:0;
 return at+Math.max(145,options.minChange+60,stopover+145);
}
function* rrJourneyConnections(previous,index,options,allowWalking,excluded){
 const end=rrJourneyChangeDeadline(previous.arr,previous.to,options);
 for(const [station,walk] of rrJourneyTransferTargets(previous.to,allowWalking)){
  const list=index.get(station);
  if(!list)continue;
  const start=previous.arr+Math.max(options.minChange,walk?walk.minutes+walk.platformBuffer:0);
  let lo=0,hi=list.length;
  while(lo<hi){
   const mid=(lo+hi)>>>1;
   if(list[mid].dep<start)lo=mid+1;else hi=mid;
  }
  for(let i=lo;i<list.length&&list[i].dep<=end;i++){
   const leg=list[i];
   if(leg.train.id===previous.train.id||leg.train.id===excluded)continue;
   if(!walk&&leg.dep-previous.arr<rrRailChangeMinutes(previous.to,previous.train,leg.train))continue;
   yield {leg,walk};
  }
 }
}
function rrBestOnward(previous,index,options,allowWalking,excluded,accept=()=>true){
 let best=null;
 for(const candidate of rrJourneyConnections(previous,index,options,allowWalking,excluded)){
  if(!accept(candidate))continue;
  if(!best||candidate.leg.arr<best.leg.arr||candidate.leg.arr===best.leg.arr&&!candidate.walk&&best.walk)best=candidate;
 }
 return best;
}
function rrJourneyRunKey(first,next){
 return next.train.id+(next.shift!==first.shift?'@'+(next.shift-first.shift)/1440:'');
}
// Work backwards through actual calls. Each reachable boarding is added to
// its station's index only after all of its downstream connections are known.
function rrEarlierJourney(choice,best){
 return choice&&(!best||choice.arr<best.arr||choice.arr===best.arr&&choice.change<best.change);
}
// The best two boardings on different runs let a transfer exclude its own
// train. Each new sorted call only updates the states it can improve.
function rrOpenBoardingPrefix(event,previous,states,preferLater=false){
 const improves=(label,old)=>rrEarlierJourney(label,old)||preferLater&&label.arr===old.arr&&label.change===old.change;
 const prefix=previous?previous.slice():Array(states*2);
 for(let state=0;state<states;state++){
  const label=event.board[state];
  if(!label)continue;
  const slot=state*2,best=prefix[slot],second=prefix[slot+1];
  if(improves(label,best?.board[state])){
   prefix[slot]=event;
   if(best?.run!==event.run)prefix[slot+1]=best;
  }else if(best?.run!==event.run&&improves(label,second?.board[state])){
   prefix[slot+1]=event;
  }
 }
 return prefix;
}
function rrOpenBoardingIndex(list,after){
 let low=0,high=list.length;
 while(low<high){
  const middle=(low+high)>>>1;
  if(list[middle].at>=after)low=middle+1;
  else high=middle;
 }
 return low-1;
}
function rrOpenConnections(list,last,at,run,station,state,certain){
 const slot=state*2;
 if(certain===undefined){
  const prefix=list[last]?.prefix,best=prefix?.[slot];
  return best?.run===run?prefix[slot+1]:best;
 }
 // Beyond the longest possible transfer time, every platform pairing is
 // eligible. Only calls inside the narrow interval need individual checks.
 let best=null;
 for(let i=last;i>certain;i--){
  const call=list[i],next=call.run.train,label=call.board[state];
  if(call.run!==run&&rrEarlierJourney(label,best?.board[state])&&call.at-at>=rrRailChangeMinutes(station,run.train,next))best=call;
 }
 const prefix=list[certain]?.railPrefix;
 const primary=prefix?.[slot],valid=primary?.run===run?prefix[slot+1]:primary;
 return rrEarlierJourney(valid?.board[state],best?.board[state])?valid:best;
}
function rrOfferOpenChange(event,best,state,board,boardState,walk){
 const choice=board?.board[boardState];
 if(!choice)return;
 const previous=best[state],change=choice.change+1;
 if(!previous||choice.arr<previous.arr||choice.arr===previous.arr&&change<previous.change){
  best[state]={alight:event,board,choice,walk,arr:choice.arr,change};
 }
}
function rrOpenChangeJourneys(runs,origins,destinations,options,fromWindow,toWindow,allowWalking){
 const {window,stopovers,maxChanges}=options;
 const multiple=stopovers.length>1||Number.isFinite(maxChanges)&&maxChanges>2;
 const budgets=multiple?(maxChanges===Infinity?[0,1,2,Infinity]:Array.from({length:maxChanges+1},(_,i)=>i)):[Infinity];
 const states=budgets.length*(stopovers.length+1);
 const deadline=window?Math.min(window.arrBy,window.depBefore+(window.horizon??1440)):Infinity;
 const events=[];
 for(const run of runs){
  const route=run.train.route;
  let start=route.findIndex(([name])=>origins.has(name));
  while(start>=0&&start+1<route.length&&origins.has(route[start+1][0]))start++;
  let next=null;
  for(let index=route.length-1;index>=0;index--){
   const station=route[index][0],at=run.at(run.train,index),arrival=at-rrDwellMinutes(run.train,index);
   if(arrival>deadline)continue;
   if(window&&at<window.depFrom)break;
   const event={run,index,station,at,next,origin:index===start,destination:destinations.has(station)&&toWindow(arrival)};
   if(arrival<at){
    // Search backwards. Publish the boarding choice at departure, then consider
    // connections available to a passenger who got off at the earlier arrival.
    if(at<=deadline)events.push({...event,departureOnly:true,destination:false});
    event.at=arrival;event.arrivalOnly=true;event.origin=false;
   }
   events.push(event);
   next=event;
  }
 }
 events.sort((a,b)=>b.at-a.at||b.index-a.index);
 const reachable=new Map(),results=[];
 // Precompute which stopovers are completed by each call or by a long wait.
 // All other stations share the same state transitions.
 const stopoverStations=new Set(stopovers.map(stop=>stop.station));
 const stateTransitions=(station)=>Array.from({length:states},(_,state)=>{
  const phase=Math.floor(state/budgets.length),budget=state%budgets.length,stop=stopovers[phase];
  const advance=stop?.station===station&&!stop.minutes?phase+1:phase;
  const afterBudget=budgets[budget]===Infinity?budget:budget-1;
  const wait=stop?.station===station?stop.minutes:0;
  return {
   aboard:advance*budgets.length+budget,finished:advance===stopovers.length,
   change:afterBudget<0?-1:advance*budgets.length+afterBudget,
   wait,waited:afterBudget<0||!wait?-1:(phase+1)*budgets.length+afterBudget
  };
 });
 const defaultTransitions=stateTransitions(null);
 const transitionsByStation=new Map([...stopoverStations].map(station=>[station,stateTransitions(station)]));
 for(const event of events){
  const {station,at,run,index,next,destination}=event;
  const sameStation=!event.departureOnly&&index>0&&maxChanges!==0?reachable.get(station):null;
  const walk=!event.departureOnly&&index>0&&maxChanges!==0&&allowWalking?rrFootLinks.get(station):null;
  const across=walk&&reachable.get(walk.to);
  const downstream=next?.ending;
  if(!destination&&!downstream&&!sameStation&&!across)continue;
  const transitions=transitionsByStation.get(station)||defaultTransitions;
  const end=destination?{alight:event,arr:at,change:0}:null;
  const board=event.board=Array(states),best=Array(states);
  let canBoard=false;
  for(let state=0;state<states;state++){
   const {aboard,finished}=transitions[state];
   const continuation=downstream?.[aboard];
   board[state]=continuation;
   if(continuation)canBoard=true;
   best[state]=end&&finished?end:continuation;
  }
  if(sameStation||across){
   // One lookup per transfer window, shared by all stopover and change states.
   const variable=rrVariableChangeStations.get(station);
   const railMinimum=Math.max(options.minChange,variable?1:12);
   const railLast=sameStation?rrOpenBoardingIndex(sameStation,at+railMinimum):-1;
   const railCertain=variable&&railLast>=0?rrOpenBoardingIndex(sameStation,at+Math.max(railMinimum,variable)):undefined;
   const walkLast=across?rrOpenBoardingIndex(across,at+Math.max(options.minChange,walk.minutes+walk.platformBuffer)):-1;
   const waitPositions=transitions===defaultTransitions?null:new Map();
   for(let state=0;state<states;state++){
    const {change,finished,wait,waited}=transitions[state];
    if(change<0||end&&finished)continue;
    if(railLast>=0){
     const transfer=rrOpenConnections(sameStation,railLast,at,run,station,change,railCertain);
     rrOfferOpenChange(event,best,state,transfer,change,null);
     if(waited>=0){
      let position=waitPositions.get(wait);
      if(position===undefined){
       const last=rrOpenBoardingIndex(sameStation,at+Math.max(railMinimum,wait));
       position={last,certain:variable?Math.min(last,railCertain):undefined};
       waitPositions.set(wait,position);
      }
      const over=rrOpenConnections(sameStation,position.last,at,run,station,waited,position.certain);
      rrOfferOpenChange(event,best,state,over,waited,null);
     }
    }
    if(walkLast>=0){
     const transfer=rrOpenConnections(across,walkLast,at,run,station,change);
     rrOfferOpenChange(event,best,state,transfer,change,walk);
    }
   }
  }
  if(best.some(Boolean))event.ending=best;
  if(!event.arrivalOnly&&maxChanges!==0&&canBoard){
   let list=reachable.get(station);
   if(!list)reachable.set(station,list=[]);
   const previous=list.at(-1);
   event.prefix=rrOpenBoardingPrefix(event,previous?.prefix,states);
   if(rrVariableChangeStations.has(station)){
    // The existing platform scan breaks ties in reverse index order.
    event.railPrefix=rrOpenBoardingPrefix(event,previous?.railPrefix,states,true);
   }
   list.push(event);
  }
  if(!event.origin||!fromWindow(at))continue;
  const found=new Set();
  for(let budget=0;budget<budgets.length;budget++){
   const first=event.board[budget];
   // For zero or one via, the existing capped search supplies simpler trips.
   if(!first||!multiple&&first.change<3||first.arr-at>(window?.horizon??1440)||found.has(first))continue;
   found.add(first);
   const legs=[],walks=[],visited=new Set();
   let boarding=event;
   for(let path=first;path;path=path.choice){
    const {run:service,index:fromIdx}=boarding;
    const toIdx=path.alight.index;
    const leg=journeyLeg(service.train,fromIdx,toIdx,service.at);
    if(!leg)break;
    // Ignore a revisit caused by riding away from a transfer station and
    // returning to it later. Consecutive legs can share their interchange.
    const stations=service.train.route.slice(fromIdx+(legs.at(-1)?.to===leg.from?1:0),toIdx+1);
    if(!stopovers.length&&stations.some(([name])=>visited.has(name)))break;
    stations.forEach(([name])=>visited.add(name));
    legs.push(Object.assign(leg,{
     shift:service.shift,day:service.day
    }));
    if(path.walk)walks.push(rrFootPart(path.walk,legs.length,path.alight.at));
    boarding=path.board;
   }
   if(legs.length!==first.change+1)continue;
   const ids=legs.map(leg=>rrJourneyRunKey(legs[0],leg));
   if(first.change===1)ids.push(...(walks.length?['walk']:[]),legs[0].to);
   else ids.push(...walks.map(w=>'walk:'+w.before+':'+w.from));
   const key=ids.join('|');
   if(found.has(key))continue;
   found.add(key);
   results.push({key,legs,walks,dep:at,arr:first.arr,change:first.change});
  }
 }
 return results;
}
function findRailJourneys(from,to,value=false,allowWalking=true){
 if(from===to)return [];
 const options=rrJourneyOptions(value);
 const origins=rrPlace(from),destinations=rrPlace(to);
 if([...origins].some(n=>destinations.has(n)))return [];
 const {stopovers}=options;
 // The path finder counts vehicle boundaries. Reserve one boundary per
 // requested timed break, then report only ordinary interchanges to riders.
 const timed=stopovers.filter(stop=>stop.minutes>0).length;
 options.maxChanges+=timed;
 const direct=[],departures=[],arrivals=[],eligible=[];
 const window=options.window;
 const fromWindow=dep=>!window||dep>=window.depFrom&&dep<window.depBefore;
 const toWindow=arr=>!window||arr>=window.arrFrom&&arr<=window.arrBy;
 const results=items=>rrJourneyResults(items.flatMap(j=>{
  const visits=rrJourneyStopovers(j,stopovers);
  return visits.length===stopovers.length?[Object.assign(j,{stopovers:visits,change:j.change-timed})]:[];
 }));
 const callsAtBoth=train=>train.route.some(([station])=>origins.has(station))
                         &&train.route.some(([station])=>destinations.has(station));
 if(stopovers.length>1||Number.isFinite(options.maxChanges)&&options.maxChanges>2){
  const trains=TRAINS.concat(rrRoad.trips).filter(t=>options.maxChanges||callsAtBoth(t));
  const runs=trains.flatMap(t=>rrJourneyRuns(t,options));
  return results(rrOpenChangeJourneys(runs,origins,destinations,options,fromWindow,toWindow,allowWalking));
 }
 const leg=(run,i,k)=>{
  const segment=journeyLeg(run.train,i,k,run.at);
  return segment&&Object.assign(segment,{shift:run.shift,day:run.day,viaIdx:run.calls.find(index=>i<=index&&index<=k)});
 };
 for(const t of TRAINS.concat(rrRoad.trips)){
  if(!options.maxChanges&&!callsAtBoth(t))continue;
  const runs=rrJourneyRuns(t,options);
  if(!runs.length)continue;
  const route=t.route;
  const calls=[];
  if(options.via)for(let i=0;i<route.length;i++)if(route[i][0]===options.via)calls.push(i);
  for(const run of runs)run.calls=calls;
  eligible.push(...runs);
  // Board at the last consecutive call in the originating city.
  let first=route.findIndex(([n])=>origins.has(n));
  while(first>=0&&first+1<route.length&&origins.has(route[first+1][0]))first++;
  const arrive=route.findIndex(([n])=>destinations.has(n));
  const last=first>=0?route.findIndex(([n],i)=>i>first&&destinations.has(n)):-1;
  for(const run of runs){
   if(first>=0&&first<route.length-1&&fromWindow(run.at(t,first))){
    if(last>=0){
     const segment=leg(run,first,last);
     if(segment&&toWindow(segment.arr)&&rrViaOnLeg(segment,options))direct.push({
      key:t.id,legs:[segment],dep:segment.dep,arr:segment.arr,change:0
     });
    }
    if(options.maxChanges)for(let k=first+1;k<(last>=0?last:route.length);k++){
     if(origins.has(route[k][0])||window&&run.at(t,k)-rrDwellMinutes(t,k)>window.arrBy)continue;
     const segment=leg(run,first,k);
     if(segment&&segment.arr-segment.dep<=1440)departures.push(segment);
    }
   }
   if(options.maxChanges&&arrive>0&&toWindow(run.at(t,arrive)-rrDwellMinutes(t,arrive)))for(let i=0;i<arrive;i++){
    if(origins.has(route[i][0])||window&&run.at(t,i)<window.depFrom)continue;
    const segment=leg(run,i,arrive);
    if(segment&&segment.arr-segment.dep<=1440)arrivals.push(segment);
   }
  }
 }
 if(!options.maxChanges||!departures.length||!arrivals.length)return results(direct);

 const onward=rrJourneyDeparturesIndex(arrivals);
 const firstKey=run=>run.train.id+'|'+run.fromIdx+'|'+run.shift;
 const earliestDirect=new Map(direct.map(j=>[firstKey(j.legs[0]),j.arr]));
 const bestOne=new Map();
 for(const first of departures){
  const next=rrBestOnward(first,onward,options,allowWalking,null,({leg,walk})=>
   rrViaOnLeg(first,options)||rrViaOnLeg(leg,options)||rrViaAtChange(first,leg,walk,options));
  if(!next||next.leg.arr-first.dep>1300)continue;
  const second=next.leg,key=firstKey(first),previous=bestOne.get(key);
  if(previous&&(previous.arr<second.arr||previous.arr===second.arr&&(!previous.walks?.length||next.walk)))continue;
  const j={key:[first.train.id,rrJourneyRunKey(first,second),...(next.walk?['walk']:[]),first.to].join('|'),
   legs:[first,second],dep:first.dep,arr:second.arr,change:1};
  if(next.walk)j.walks=[rrFootPart(next.walk,1,first.arr)];
  bestOne.set(key,j);
 }
 if(options.maxChanges===1)return results([...direct,...bestOne.values()]);

 // Index only middle legs whose two ends can connect to the first and last
 // trains. Searching those time windows also keeps busy local routes bounded.
 const starts=new Set(departures.flatMap(run=>rrJourneyTransferTargets(run.to,allowWalking).map(([station])=>station)));
 const ends=new Set(arrivals.flatMap(run=>rrJourneyTransferTargets(run.from,allowWalking).map(([station])=>station)));
 const middle=[];
 for(const run of eligible){
  const t=run.train,boarding=[];
  for(let k=0;k<t.route.length;k++){
   const station=t.route[k][0];
   if(origins.has(station)||destinations.has(station)){boarding.length=0;continue}
   if(ends.has(station))for(const i of boarding){
    const segment=leg(run,i,k);
    if(segment&&segment.arr-segment.dep<1100)middle.push(segment);
   }
   if(starts.has(station))boarding.push(k);
  }
 }
 const middleIndex=rrJourneyDeparturesIndex(middle),lastCache=new Map(),bestTwo=new Map();
 for(const first of departures){
  const key=firstKey(first);
  const simpler=Math.min(earliestDirect.get(key)??Infinity,bestOne.get(key)?.arr??Infinity);
  for(const hop of rrJourneyConnections(first,middleIndex,options,allowWalking)){
   const second=hop.leg;
   const previous=bestTwo.get(key),limit=Math.min(simpler,previous?.arr??Infinity);
   if(second.arr>=limit||second.arr-first.dep>1340||second.to===first.to)continue;
   const visited=rrViaOnLeg(first,options)||rrViaOnLeg(second,options)||rrViaAtChange(first,second,hop.walk,options);
   const accept=({leg,walk})=>visited||rrViaOnLeg(leg,options)||rrViaAtChange(second,leg,walk,options);
   const cacheKey=[second.train.id,second.toIdx,second.shift,visited].join('|');
   if(!lastCache.has(cacheKey))lastCache.set(cacheKey,rrBestOnward(second,onward,options,allowWalking,null,accept));
   let next=lastCache.get(cacheKey);
   if(next?.leg.train.id===first.train.id)next=rrBestOnward(second,onward,options,allowWalking,first.train.id,accept);
   if(!next||next.leg.arr>=limit||next.leg.arr-first.dep>1340)continue;
   const third=next.leg,walks=[];
   if(hop.walk)walks.push(rrFootPart(hop.walk,1,first.arr));
   if(next.walk)walks.push(rrFootPart(next.walk,2,second.arr));
   const ids=[first.train.id,rrJourneyRunKey(first,second),rrJourneyRunKey(first,third)];
   if(walks.length)ids.push(...walks.map(w=>'walk:'+w.before+':'+w.from));
   bestTwo.set(key,{key:ids.join('|'),legs:[first,second,third],dep:first.dep,arr:third.arr,change:2,walks});
  }
 }
 const unrestricted=options.maxChanges===Infinity
  ?rrOpenChangeJourneys(eligible,origins,destinations,options,fromWindow,toWindow,allowWalking):[];
 return results([...direct,...bestOne.values(),...bestTwo.values(),...unrestricted]);
}
function updateBoardTabs(){
 const journey=viewMode==='journeys',arrival=viewMode==='arrivals';
 app.classList.toggle('journey-mode',journey);
 if(!journey)document.querySelector('.journey-results-head').hidden=true;
 $('journeyPanel').hidden=!journey;$('stationPanel').hidden=journey;
 // Stations / Journeys on top; Departures / Arrivals under the chosen station (user 2026-11-20)
 for(const [id,active] of [['stationsTab',!journey],['journeysTab',journey],['departuresTab',!arrival],['arrivalsTab',arrival]]){
  $(id).classList.toggle('active',active);
  $(id).setAttribute('aria-selected',String(active));
 }
}
function setViewMode(mode){
 if(mode!=='journeys'){viewMode=mode;updateBoardTabs();setCurrentStation(currentStation);return}
 // Opening Journeys shows the last submitted search, without running another.
 selectedJourney=null;selectedTrain=null;selectedPath=[];selectedLegPaths=[];selectedRouteLine=null;
 selectedNames=appliedJourneyQuery?[appliedJourneyQuery.from,...appliedJourneyQuery.stopovers.map(stop=>stop.station),appliedJourneyQuery.to]:[];
 manualTrace=false;viewMode='journeys';updateBoardTabs();renderJourneyResults();
 routeWorld.replaceChildren();drawMap();rrDetailsHeading('Journey details','rr-ui-more');
 detail.innerHTML='<div class="empty">Select a journey to see train-specific facilities.</div>';
 $('focusRoute').hidden=true;app.classList.remove('detail-open');
 requestAnimationFrame(resize);
}
function rrTimeInputMinutes(v){const m=String(v||'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):RR_NOW}
function rrMinutesToInput(n){n=((n%1440)+1440)%1440;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function rrJourneyDate(value=$('journeyWhenDate').value){const m=value.match(/^(\d{4})-(\d\d)-(\d\d)$/);return m?new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12)):rrDay(0)}
function rrJourneyDayOffset(date=rrJourneyDate()){return Math.max(0,Math.round((date-rrDay(0))/864e5))}
function rrSyncWhenTabs(){const v=$('journeyWhenMode').value;document.querySelectorAll('.rr-when-tab').forEach(b=>{const on=b.dataset.when===v;b.classList.toggle('active',on);b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1})}
function rrSyncWhenDate(){rrSyncWhenTabs();$('journeyWhenDateLabel').textContent=rrJourneyDayOffset()===0?'Today':rrFmtDate(rrJourneyDate(),false)}
function rrJourneyWhen(){return{mode:$('journeyWhenMode').value,time:rrTimeInputMinutes($('journeyWhenTime').value)%1440,date:$('journeyWhenDate').value}}
function rrJourneyWindow(list,when=appliedJourneyQuery?.when??rrJourneyWhen()){
 return [...list].sort(when.mode==='arrive'?(a,b)=>b.arr-a.arr||b.dep-a.dep||a.change-b.change:
  (a,b)=>a.dep-b.dep||a.change-b.change||a.arr-b.arr);
}
$('journeyWhenTime')?.addEventListener('click',e=>{try{e.currentTarget.showPicker?.()}catch(_){}});
// a touch screen gets no focused field after Edit (no keyboard or selection handles until a field is tapped); the audit sets rrForceCoarsePointer
const rrCoarsePointer=()=>window.rrForceCoarsePointer??matchMedia('(pointer: coarse)').matches;
$('journeyEdit')?.addEventListener('click',()=>{journeyEditing=true;$('sidebarContent').classList.remove('jp-collapsed');document.querySelector('.journey-results-head').hidden=true;$('sidebarContent').scrollTop=0;
 {/* focus now, not on the next frame: a frame can be late or never come in a background tab */const panel=$('journeyPanel');if(rrCoarsePointer()){panel.tabIndex=-1;panel.focus({preventScroll:true})}else panel.querySelector('input,select,button')?.focus()}});
function rrJourneyMiniRoute(journey){
 const walking=new Set(journey.walks?.map(walk=>walk.before));
 const ring='<span class="journey-route-ring"></span>';
 let diagram=ring;
 for(let i=0;i<=journey.legs.length;i++){
  if(i)diagram+='<span class="journey-route-rail"></span>'+ring;
  if(walking.has(i))diagram+='<span class="journey-route-walk"></span>'+ring;
 }
 const label=walking.size?'<span class="rr-sr-only" data-rr-fr="Avec une correspondance à pied">Includes a walking connection</span>':'';
 return `<span class="journey-line"><span class="journey-route" aria-hidden="true">${diagram}</span>${label}</span>`;
}
const rrStopoverFields=$('journeyViaFields');
let rrStopoverId=0;
function rrAppendStopover({station='',minutes=0}={}){
 const row=$('journeyStopoverTemplate').content.firstElementChild.cloneNode(true);
 const select=row.querySelector('select'),duration=row.querySelector('input');
 const error=row.querySelector('.journey-via-error');
 const id='journeyVia'+ ++rrStopoverId;
 select.id=id;
 select.append(new Option('Choose station',''));
 rrSelectValue(select,station);
 row.querySelector('.journey-via-station>label').htmlFor=id+'Input';
 duration.value=minutes||'';
 error.id=id+'Error';
 rrStopoverFields.append(row);
 rrStopoverFields.hidden=false;
 setupSearchPicker(id,'Via station');
 const picker=$(id+'Input');
 picker.setAttribute('aria-describedby',error.id);
 const clear=()=>{error.hidden=true;picker.removeAttribute('aria-invalid')};
 select.addEventListener('change',clear);
 duration.addEventListener('input',clear);
 row.querySelector('.journey-via-remove').addEventListener('click',()=>{
  const neighbour=row.nextElementSibling||row.previousElementSibling;
  pickerViews.delete(id);
  row.remove();
  rrStopoverFields.hidden=!rrStopoverFields.childElementCount;
  (neighbour?.querySelector('.picker-input')||$('journeyViaAdd')).focus();
 });
 return picker;
}
function rrSetJourneyStopovers(stops=[]){
 for(const select of rrStopoverFields.querySelectorAll('select'))pickerViews.delete(select.id);
 rrStopoverFields.replaceChildren();
 rrStopoverFields.hidden=true;
 stops.forEach(rrAppendStopover);
}
$('journeyViaAdd').addEventListener('click',()=>{
 const pending=[...rrStopoverFields.querySelectorAll('select')].find(select=>!select.value);
 (pending?$(pending.id+'Input'):rrAppendStopover()).focus();
});
function rrReadJourneyStopovers(from,to){
 const used=new Set([...rrPlace(from),...rrPlace(to)]),stops=[];
 for(const row of rrStopoverFields.children){
  const station=row.querySelector('select').value,duration=row.querySelector('input[type="number"]');
  const error=row.querySelector('.journey-via-error'),picker=row.querySelector('.picker-input');
  const message=!station?'Choose a via station or remove it.':
   used.has(station)?'Choose a different station for each stop.':'';
  error.textContent=message;error.hidden=!message;
  if(message){picker.setAttribute('aria-invalid','true');picker.focus();return null}
  picker.removeAttribute('aria-invalid');
  if(!duration.reportValidity())return null;
  used.add(station);
  stops.push({station,minutes:Number(duration.value)||0});
 }
 return stops;
}
const rrJourneyChangeLimits=[0,1,2,Infinity];
function rrJourneyChangeValue(value){return value==='any'?Infinity:Number(value)}
function rrReadJourneyOptions(){
 const min=$('journeyMinChange');
 return rrJourneyOptions({
  maxChanges:rrJourneyChangeValue($('journeyMaxChanges').value),
  minChange:Math.round(Number(min.value)||0),
  trainType:$('journeyTrainType').value
 });
}
function rrSetJourneyOptions(options=rrJourneyOptions({maxChanges:Infinity})){
 $('journeyMaxChanges').value=options.maxChanges===Infinity?'any':String(options.maxChanges);
 $('journeyMinChange').value=options.minChange||'';
 $('journeyTrainType').value=options.trainType;
 rrSyncJourneyOptions();
}
function rrActiveJourneyOptions(options){
 const active=[];
 if(options.maxChanges===0)active.push(['maxChanges','Direct only']);
 else if(options.maxChanges===1)active.push(['maxChanges','Up to 1 change']);
 else if(options.maxChanges===2)active.push(['maxChanges','Up to 2 changes']);
 if(options.maxChanges>0&&options.minChange)active.push(['minChange',`At least ${options.minChange} min to change`]);
 const trainType={mainline:'Mainline only','high-speed':'High-speed only',regional:'Regio & Local only'}[options.trainType];
 if(trainType)active.push(['trainType',trainType]);
 return active;
}
const rrChangeStepButtons=[...document.querySelectorAll('[data-change-step]')];
const rrJourneyTrainPicker=$('journeyTrainPicker'),rrJourneyTrainToggle=$('journeyTrainToggle');
const rrJourneyTrainMenu=$('journeyTrainMenu'),rrJourneyTrainItems=[...rrJourneyTrainMenu.querySelectorAll('[data-train-type]')];
const rrJourneyTrainLabels=new Map(rrJourneyTrainItems.map(item=>[item.dataset.trainType,item.firstElementChild.textContent]));
function rrSyncJourneyOptions(){
 const options=rrReadJourneyOptions(),count=$('journeyOptionsCount');
 const changes=options.maxChanges,position=rrJourneyChangeLimits.indexOf(changes);
 const value=$('journeyChangeValue');
 if(changes===0)value.dataset.rrFr='Direct';
 else delete value.dataset.rrFr;
 value.textContent=changes===Infinity?'Any':changes||'Direct only';
 rrChangeStepButtons.forEach(button=>{
  const next=position+Number(button.dataset.changeStep);
  button.setAttribute('aria-disabled',String(rrJourneyChangeLimits[next]===undefined));
 });
 $('journeyTrainValue').textContent=rrJourneyTrainLabels.get(options.trainType);
 rrJourneyTrainItems.forEach(item=>item.setAttribute('aria-checked',String(item.dataset.trainType===options.trainType)));
 $('journeyMinChange').disabled=options.maxChanges===0;
 count.textContent=rrActiveJourneyOptions(options).length;
 count.hidden=count.textContent==='0';
}
for(const button of rrChangeStepButtons)button.addEventListener('click',()=>{
 if(button.getAttribute('aria-disabled')==='true')return;
 const max=$('journeyMaxChanges');
 const next=rrJourneyChangeLimits[rrJourneyChangeLimits.indexOf(rrJourneyChangeValue(max.value))+Number(button.dataset.changeStep)];
 max.value=next===Infinity?'any':String(next);
 max.dispatchEvent(new Event('input'));
});
function rrSetJourneyTrainMenu(open,item=rrJourneyTrainItems.find(item=>item.getAttribute('aria-checked')==='true')){
 rrJourneyTrainMenu.hidden=!open;
 rrJourneyTrainToggle.setAttribute('aria-expanded',String(open));
 if(open){
  const bounds=rrJourneyTrainToggle.getBoundingClientRect();
  const menuHeight=rrJourneyTrainMenu.offsetHeight+5;
  const sidebar=$('sidebarContent').getBoundingClientRect();
  const below=Math.min(window.innerHeight,sidebar.bottom)-bounds.bottom;
  const above=bounds.top-Math.max(0,sidebar.top);
  rrJourneyTrainMenu.classList.toggle('opens-up',below<menuHeight&&above>below);
  item?.focus({preventScroll:true});
 }
}
rrJourneyTrainToggle.addEventListener('click',()=>rrSetJourneyTrainMenu(rrJourneyTrainMenu.hidden));
rrJourneyTrainToggle.addEventListener('keydown',event=>{
 if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
 event.preventDefault();
 rrSetJourneyTrainMenu(true,event.key==='ArrowDown'?rrJourneyTrainItems[0]:rrJourneyTrainItems.at(-1));
});
rrJourneyTrainMenu.addEventListener('keydown',event=>{
 const index=rrJourneyTrainItems.indexOf(document.activeElement);
 if(event.key==='Escape'){
  event.preventDefault();rrSetJourneyTrainMenu(false);rrJourneyTrainToggle.focus();
 }else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
  event.preventDefault();
  const count=rrJourneyTrainItems.length;
  const next=event.key==='Home'?0:event.key==='End'?count-1:(count+index+(event.key==='ArrowDown'?1:-1))%count;
  rrJourneyTrainItems[next].focus({preventScroll:true});
 }
});
for(const item of rrJourneyTrainItems)item.addEventListener('click',()=>{
 const type=$('journeyTrainType');
 type.value=item.dataset.trainType;
 type.dispatchEvent(new Event('input'));
 rrSetJourneyTrainMenu(false);rrJourneyTrainToggle.focus();
});
rrJourneyTrainPicker.addEventListener('focusout',event=>{
 if(!rrJourneyTrainPicker.contains(event.relatedTarget))rrSetJourneyTrainMenu(false);
});
document.addEventListener('pointerdown',event=>{
 if(!rrJourneyTrainMenu.hidden&&!rrJourneyTrainPicker.contains(event.target))rrSetJourneyTrainMenu(false);
});
$('journeyOptions').addEventListener('toggle',()=>{
 if(!$('journeyOptions').open)rrSetJourneyTrainMenu(false);
});
function rrJourneyOptionChip(label,click){
 const button=document.createElement('button');
 button.type='button';button.className='journey-option-chip';
 const text=document.createElement('span');text.textContent=label;button.append(text);
 button.setAttribute('aria-label',`Remove ${label}`);
 const close=document.createElement('span');close.textContent='×';close.setAttribute('aria-hidden','true');button.append(close);
 button.addEventListener('click',click);
 return button;
}
function rrRenderAppliedOptions(options){
 const row=$('journeyAppliedOptions');
 row.replaceChildren(...(options?rrActiveJourneyOptions(options).map(([key,label])=>
  rrJourneyOptionChip(label,()=>{
   refreshJourneyFilters({...options,[key]:rrJourneyOptions({maxChanges:Infinity})[key]});
   (row.querySelector('button')||$('journeyEdit')).focus({preventScroll:true});
  })
 ):[]));
 row.hidden=!row.childElementCount;
}
function rrSearchJourneyResults(query){
 if(!query.from||!query.to)return [];
 const {mode,time,date}=query.when,stops=query.stopovers;
 const liveShift=-1440*rrJourneyDayOffset(rrJourneyDate(date));
 const horizon=1440+(stops.length>1?stops.reduce((sum,stop)=>sum+stop.minutes,0):0);
 const window=mode==='arrive'
  ?{depFrom:-horizon,depBefore:time+1,arrFrom:0,arrBy:time,liveShift,horizon}
  :{depFrom:time,depBefore:time+1440,arrFrom:time,arrBy:Infinity,liveShift,horizon};
 return findJourneys(query.from,query.to,{...query.options,stopovers:stops,window});
}
function rrJourneyRelativeDate(day){
 const date=rrJourneyDate(appliedJourneyQuery?.when?.date ?? rrJourneyWhen().date);
 date.setUTCDate(date.getUTCDate()+day);
 return date;
}
function rrJourneyDayDivider(day){
 const divider=document.createElement('div');
 divider.className='rr-day-divider';
 divider.textContent=rrDayLabel(Math.round((rrJourneyRelativeDate(day)-rrDay(0))/864e5));
 return divider;
}
function rrJourneyDepartureDate(j){
 const day=rrJourneyBase(j);
 return appliedJourneyQuery?.when?.mode==='arrive'&&day<0
  ?'<span class="journey-departure-date">'+rrFmtDate(rrJourneyRelativeDate(day),false)+'</span>':'';
}
function rrJourneyConnectionList(journey){
 const list=document.createElement('ol');
 list.className='journey-via';list.setAttribute('role','list');list.hidden=true;
 const add=(label,station,minutes,icon,destination)=>{
  const item=document.createElement('li'),place=document.createElement('span');
  if(icon){
   place.className='journey-transfer-place';
   place.innerHTML=`<svg class="rr-action-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#rr-ui-${icon}"></use></svg><span class="rr-sr-only"></span><span></span>`;
   const prefix=place.children[1];
   prefix.textContent=label+' ';
   prefix.dataset.rrFr=icon==='change'?'Marcher de ':icon==='clock'?'Arrêt prolongé à ':'Correspondance à ';
   const name=place.lastElementChild;
   name.textContent=station;
   if(destination){
    name.insertAdjacentHTML('beforeend',' <svg class="rr-arrow-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#rr-picto-arrow-right"></use></svg><span class="rr-sr-only" data-rr-fr=" à "> to </span> ');
    name.append(destination);
   }
  }else place.textContent=label+' '+station;
  item.append(place);
  if(minutes!==undefined){
   const time=document.createElement('span');
   time.className='journey-transfer-duration';time.textContent=minutes+' min';
   item.append(time);
  }
  list.append(item);
 };
 for(let i=0;i<=journey.legs.length;i++){
  const walk=journey.walks?.find(part=>part.before===i);
  const stop=journey.stopovers.find(stop=>stop.index===i-1&&stop.minutes);
  const next=journey.legs[i];
  if(stop)add('Stopover at',stop.station,stop.minutes,'clock');
  else if(walk)add('Walk from',walk.from,(next?.dep??walk.arr)-walk.dep,'change',walk.to);
  else if(i>0&&next){
   const previous=journey.legs[i-1];
   add('Change at',previous.to,next.dep-previous.arr,'change-trains');
  }
  for(const via of journey.stopovers){
   if(via.index===i&&!via.minutes)add('Via',via.station);
  }
 }
 return list.childElementCount?list:null;
}
function rrJourneyConnectionToggle(card,list,id){
 const current=card.querySelector('.change'),button=document.createElement('button');
 list.id=id;
 button.type='button';button.className='change journey-change-toggle';
 button.innerHTML=RR_DISCLOSURE_CHEVRON;
 const counts=current.textContent.split(' · ');
 if(counts.length===2){
  const first=document.createElement('span'),last=document.createElement('span');
  const separator=document.createElement('span');
  first.textContent=counts[0];
  separator.className='journey-counts-separator';
  separator.textContent=' · ';
  last.className='journey-last-count';
  last.append(separator,counts[1],button.firstElementChild);
  button.classList.add('journey-counts');
  button.append(first,last);
 }else button.prepend(...current.childNodes);
 button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',id);
 button.addEventListener('click',()=>{
  const open=list.hidden;
  list.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
 });
 current.replaceWith(button);
 card.append(list);
}
function rrRenderJourneyPair(from,to,stopovers=[]){
 const start=$('journeyFromName'),finish=$('journeyToName');
 start.textContent=from;finish.textContent=to;
 const pair=start.closest('.journey-pair');
 pair.querySelectorAll('.journey-pair-via').forEach(stop=>stop.remove());
 for(const {station,minutes} of stopovers){
  const row=document.createElement('li'),stop=document.createElement('span');
  row.className='journey-pair-via';stop.className='journey-pair-stop';
  const name=document.createElement('span'),via=document.createElement('span');
  via.className='rr-sr-only';via.textContent='Via ';
  name.append(via,station);
  stop.append(name);
  if(minutes){
   const time=document.createElement('span'),label=document.createElement('span');
   time.className='journey-pair-time';label.className='rr-sr-only';label.textContent='Minimum stopover';
   const clock=$('journeyStopoverTemplate').content.querySelector('.journey-stopover-clock').cloneNode(true);
   time.append(clock,label,minutes+' min');
   stop.append(time);
  }
  row.append(stop);finish.parentElement.before(row);
 }
}
function renderJourneyResults(){
 // The form is a draft. Results always reflect the last Find trains action.
 const query=appliedJourneyQuery;
 const from=query?.from??$('from').value,to=query?.to??$('to').value;
 rrRenderJourneyPair(from,to,query?.stopovers);
 rrRenderAppliedOptions(query?.options);
 const searched=!!query&&!!from&&!!to&&from!==to;
 document.querySelector('.journey-results-head').hidden=!searched||journeyEditing;   // the summary appears once a search has run; while editing the form replaces it
 // once a search has run the form folds away so the results get the column; Change opens it again
 $('sidebarContent').classList.toggle('jp-collapsed',searched&&!journeyEditing);
 board.replaceChildren();
 if(!query){
  $('journeyCount').textContent='';
  // nothing to show until a search has run
  return;
 }
 if(!from||!to){$('journeyCount').textContent='';board.innerHTML='<div class="empty">Choose a From and a To station.</div>';return}
 const list=rrJourneyWindow(journeyResults).slice(0,JOURNEY_MAX_RESULTS);
 {const w=query.when,off=rrJourneyDayOffset(rrJourneyDate(w.date));$('journeyCount').innerHTML=`<span>${list.length} ${list.length===1?'journey':'journeys'}</span><span class="jr-when"><span class="jr-sep" aria-hidden="true">·</span><span>${w.mode==='arrive'?'Arrive by':'Depart after'}</span> <span class="jr-time">${rrMinutesToInput(w.time)}</span></span><span class="jr-date"><span class="jr-sep" aria-hidden="true">·</span>${off===0?'Today':off===1?'Tomorrow':rrFmtDate(rrJourneyDate(w.date),false)}</span>`}
 if(from===to){board.innerHTML='<div class="empty">Choose two different stations.</div>';return}
 if(!list.length){
  board.innerHTML='<div class="empty journey-no-results"><div>No journeys match your search.</div></div>';
  const options=query.options,alternatives=[];
  const widerLimits=['Allow 1 change','Allow 2 changes','Remove change limit'];
  for(const [index,maxChanges] of rrJourneyChangeLimits.slice(1).entries()){
   if(maxChanges>options.maxChanges)alternatives.push([widerLimits[index],{...options,maxChanges}]);
  }
  if(options.trainType!=='all')alternatives.push(['Show all train types',{...options,trainType:'all'}]);
  if(options.maxChanges>0&&options.minChange)alternatives.push(['Use station minimum',{...options,minChange:0}]);
  const available=alternatives.find(([,next])=>rrSearchJourneyResults({...query,options:next}).length);
  if(available){
   const [label,relaxed]=available;
   const action=document.createElement('button');
   action.type='button';action.className='journey-empty-action';
   action.innerHTML='<span></span><svg class="rr-action-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><use href="#rr-ui-chevron-right"></use></svg>';
   action.firstElementChild.textContent=label;
   action.addEventListener('click',()=>{
    refreshJourneyFilters(relaxed);
    board.querySelector('.journey-row-open')?.focus({preventScroll:true});
   });
   board.firstElementChild.append(action);
  }
  return;
 }
 const arriveBy=query.when.mode==='arrive';
 const fromCity=RR_CITIES.has(from),toCity=RR_CITIES.has(to);   // a whole-city search: each result names its departure and arrival stations under the times (user 2026-11-22, option B)
 const shown=list.slice(0,journeyShown);
 let previousDay=null;
 for(const [index,j] of shown.entries()){
  const day=rrJourneyBase(j);
  if(!arriveBy&&day!==previousDay&&(previousDay!==null||day!==0||rrJourneyDayOffset(rrJourneyDate(query.when.date))>0)){
   board.append(rrJourneyDayDivider(day));
  }
  previousDay=day;
  const el=document.createElement('div');el.className='journey-row'+(selectedJourney?.key===j.key?' selected':'');
  el.style.setProperty('--journey-color',rrTrainCss(j.legs[0].train));
  const badges=j.legs.map(l=>rrBadge(l.train,l.from)+(l.train.bus?rrRoadLabel():'')).join('');
  const jb=rrJourneyBase(j),[depMarkup,arrMarkup]=rrJourneyTimeEnds(j,jb),[origin,destination]=rrJourneyEndpoints(j);
  // the open button covers the card (::after); the train badges are buttons of their own above it (a button holds no button)
  el.innerHTML=`<button type="button" class="journey-row-open"><span class="journey-times"><span class="journey-clock">${depMarkup}${rrJourneyDepartureDate(j)}</span>${rrJourneyMiniRoute(j)}<span class="journey-clock">${arrMarkup}</span></span>${fromCity||toCity||j.walks?.length?`<span class="journey-stations"><span class="journey-from-station">${origin}</span><span class="journey-to-station">${destination}</span></span>`:''}</button><div class="journey-row-meta">${badges}<span class="journey-row-summary"><span class="change">${rrJourneySummary(j)}</span><span class="duration">${fmtDuration(j.arr-j.dep)}</span></span></div>`;
  const transfers=rrJourneyConnectionList(j);
  if(transfers)rrJourneyConnectionToggle(el,transfers,'journey-connections-'+index);
  el.querySelector('.journey-row-open').addEventListener('click',()=>selectedJourney?.key===j.key?clear():chooseJourney(j));rrWireTrainLinks(el,j);board.append(el);
 }
 if(journeyShown<list.length)rrAppendMoreResults(arriveBy?'Show earlier journeys':'Show more journeys',()=>{
  journeyShown+=12;
  renderJourneyResults();
 });
}
function searchJourneys(autoSelect=false){
 const from=$('from').value,to=$('to').value;
 const stopovers=rrReadJourneyStopovers(from,to);
 if(!stopovers)return;
 journeyEditing=false;
 if(selectedJourney||selectedTrain)clear();
 const options=rrReadJourneyOptions();rrSetJourneyOptions(options);
 appliedJourneyQuery={from,to,stopovers,options,when:rrJourneyWhen()};
 journeyResults=rrSearchJourneyResults(appliedJourneyQuery);
 journeyShown=12;setViewMode('journeys');board.scrollTop=0;
 const first=autoSelect&&rrJourneyWindow(journeyResults)[0];
 if(first)chooseJourney(first);
 rrSyncHash();
}
function refreshJourneyFilters(options=appliedJourneyQuery?.options){
 if(!appliedJourneyQuery)return;
 rrSetJourneyOptions(options);
 const previous=selectedJourney;
 appliedJourneyQuery.options=options;
 journeyResults=rrSearchJourneyResults(appliedJourneyQuery);
 journeyShown=12;
 const stillAvailable=previous&&journeyResults.find(j=>j.key===previous.key);
 if(previous&&!stillAvailable){clear();app.classList.remove('detail-open');$('focusRoute').hidden=true}
 else if(stillAvailable){
  selectedJourney=stillAvailable;
  if(detail.querySelector('.jt-timeline'))fillJourneyDetails(selectedJourney);
 }
 renderJourneyResults();board.scrollTop=0;rrSyncHash();
}
function getSegmentPath(t,a,b,start=t.route.findIndex(p=>p[0]===a),end=t.route.findIndex((p,i)=>i>start&&p[0]===b)){
 // Use the booked call indices where known, since a ring can call twice at one station.
 if(start<0||end<=start)return[];
 const real=getTrainPath(t),ends=routeStopPathEnds.get(t.id)||[];
 return ends[start]>=0&&ends[end]>ends[start]?real.slice(ends[start],ends[end]+1):[];
}
function chooseJourney(j){rrLocalSystem=null;rrFocusSystem=null;
 selectedJourney=j;selectedTrain=null;manualTrace=false;
 selectedLegPaths=j.legs.map(l=>({path:getSegmentPath(l.train,l.from,l.to,l.fromIdx,l.toIdx),color:rrMapColor(l.train),outline:rrOutline(l.train)}));routeOutline=false;
 selectedPath=selectedLegPaths.flatMap((p,i)=>i?p.path.slice(1):p.path);
 selectedNames=[...new Set([...j.legs.flatMap(l=>l.train.route.slice(l.fromIdx,l.toIdx+1).map(s=>s[0])),...(j.walks||[]).flatMap(w=>[w.from,w.to])])];
 routeColor=rrMapColor(j.legs[0].train);
 fillJourneyDetails(j);detail.scrollTop=0;renderJourneyResults();drawRoute();drawMap();
 app.classList.add('detail-open');
 requestAnimationFrame(()=>{resize();focusRoute()});
}
function rrPlatformAt(t,station){return t.platforms?.[station]||t.plat||''}
// a platform at a station with a station map opens the map at that platform (owner 2026-12-19 "keep current, but add link in train
// details", then "clickable, not extra icon"): the number itself is the link, plain text as rail apps show it (blue plates are the map's sign language)
function rrPlatMapLink(station,face,inner,label=''){return face&&typeof rrPlanFaceAnchor==='function'&&rrPlanFaceAnchor(station,String(face))?`<button type="button" class="station-link plat-map-link" data-face-map="${face}" data-plan-station="${encodeURIComponent(station)}" title="Show on station map"${label?` aria-label="${label}"`:''}>${inner}</button>`:inner}
function rrPlatformMarkup(p,old='',station=''){if(!p)return '<span class="jt-plat"></span>';
 // a changed platform reads like a changed time: the old value struck through, then the new one
 const v=old?`<span class="time-delayed rr-plat-delayed" aria-hidden="true"><span class="scheduled-time">${old}</span> <span class="retime-box"><span class="retime-text">${p}</span></span></span>`:`<span class="pl-num">${p}</span>`;   // word and number in their own boxes: a calling point lines them up on the figures' centreline
 return `<span class="jt-plat" aria-label="Platform ${p}${old?`, changed from ${old}`:''}"${old?` title="Platform changed from ${old}"`:''}>${rrPlatMapLink(station,p,`<span class="pl-long" aria-hidden="true"><span class="pl-word">Platform&nbsp;</span>${v}</span><span class="pl-short" aria-hidden="true"><span class="pl-word">Pl&nbsp;</span>${v}</span>`,`Platform ${p}`)}</span>`}
function rrJourneyNode(leg,t,index,name,kind,spineIn,spineOut,legIndex,lastIdx,ckDay){
 // kind: board | alight. spineIn/spineOut: none | solid | dot
 const ck=kind==='board'&&!!ckDay&&rrCheckInHere(t,index,lastIdx)&&rrCheckInOpenAt(name,stopOrdinal(t,index)%1440,ckDay);   /* ckDay: the calendar day of this boarding */
 return `<li class="jt-row jt-node jt-${kind}${ck?' has-checkin':''}"><div class="jt-time">${rrJourneyStopTime(leg,index,rrJourneyDay,t)}</div><div class="jt-spine jt-in-${spineIn} jt-out-${spineOut}" aria-hidden="true"><span class="jt-dot"></span></div><button type="button" class="jt-station stop-station" data-leg="${legIndex}" data-name="${encodeURIComponent(name)}" title="View station">${name}</button>${t.bus?rrBusBayMarkup(t,name):rrPlatformMarkup(rrPlatformAt(t,name),rrPlatformChangedFrom(t,name),name)}${ck?`<div class="jt-spine jt-in-${spineOut} jt-out-${spineOut} jt-spine-cont" aria-hidden="true"></div>${rrCheckInHint()}`:''}</li>`;
}
function rrJourneyBoardDay(leg){
 const date=rrJourneyDate(appliedJourneyQuery?.when?.date ?? rrJourneyWhen().date);
 date.setUTCDate(date.getUTCDate()+Math.floor(leg.dep/1440));
 return date;
}
function fillJourneyDetails(j){rrJourneyDay=rrJourneyBase(j);
 rrDetailsHeading('Journey details','rr-ui-more');$('focusRoute').hidden=false;
 const [from,to]=rrJourneyEndpoints(j),[depDisplay,arrDisplay]=rrJourneyTimeEnds(j,rrJourneyDay);
 let rows='';
 const lastWalk=j.walks?.find(w=>w.before===j.legs.length);
 j.legs.forEach((leg,index)=>{
  const walking=j.walks?.find(w=>w.before===index);
  if(walking)rows+=rrWalkTimeline(walking,rrJourneyDay,leg);
  const t=rrJourneyDisplayTrain(leg),last=index===j.legs.length-1;
  const accent=`--leg:${rrTrainCss(t)}`;
  const calls=t.route.slice(leg.fromIdx+1,leg.toIdx);
  // Only show crossings on the part of the train that the passenger rides.
  const seaCalls=new Set();
  for(let i=leg.fromIdx;i<leg.toIdx;i++)if(rrSeaAfter(t,i))seaCalls.add(i);
  const notice=rrVisibleAlert(t);
  const operatorTrain=t.bus ? t.source : t;
  const callsId=`jt-calls-${index}`;
  const waypoints=j.stopovers.filter(stop=>stop.index===index&&!stop.minutes);
  const stopsLabel=calls.length?`${calls.length} ${calls.length===1?'stop':'stops'}`:'Non-stop';
  rows+=`<li class="jt-leg" style="${accent}"><ol class="jt-leg-list">`;
  rows+=rrJourneyNode(leg,t,leg.fromIdx,leg.from,'board',index||walking?'dot':'none','solid',index,leg.toIdx,rrJourneyBoardDay(leg));
  rows+=`<li class="jt-row jt-ride"><div class="jt-time"></div><div class="jt-spine jt-in-solid jt-out-solid" aria-hidden="true"></div><div class="jt-card">
   <h3 class="jt-card-head">${rrBadge(t,leg.from)}<span class="jt-service">${rrOpenAccessIdentity(operatorTrain)??rrServiceLabel(operatorTrain.type,operatorTrain.network,operatorTrain)}</span><span class="jt-status">${t.bus?statusTag('Train cancelled'):statusTag(stopStatus(t,leg.fromIdx))+rrAlertTip(t,'jt-alert-'+index)}</span></h3>
   ${t.bus?rrRoadLabel():''}
   ${notice?`<p class="jt-notice rr-alert-${notice.kind}" id="jt-alert-${index}" hidden>${notice.en}</p>`:''}
   <div class="jt-towards">${t.ring?`<span>${rrDestText(t)}</span>${rrRingTag(t)}`:`<span class="jt-towards-label">towards</span> <span>${t.dest}</span>${rrFastTag(t)}`}</div>
   <div class="jt-meta"><span>${fmtDuration(leg.arr-leg.dep)}</span><span class="jt-sep" aria-hidden="true">·</span>${calls.length?`<button type="button" class="jt-calls-toggle" aria-expanded="false" aria-controls="${callsId}"><span>${stopsLabel}</span>${RR_DISCLOSURE_CHEVRON}</button>`:`<span>${stopsLabel}</span>`}</div>
   ${calls.length&&seaCalls.size?RR_FERRY_HINT:''}
   ${waypoints.map(stop=>`<div class="jt-meta"><span>Via</span> ${stop.station} · ${rrJourneyStopTime(leg,stop.call,rrJourneyDay,t)}</div>`).join('')}
  </div></li>`;
  if(calls.length){
   rows+=`<li class="jt-calls" id="${callsId}" hidden><ol class="jt-calls-list">${seaCalls.has(leg.fromIdx)?rrJourneyFerry():''}${calls.map(([name],i)=>{
    const k=leg.fromIdx+1+i;
    return `<li class="jt-row jt-call"><div class="jt-time">${rrJourneyStopTime(leg,k,rrJourneyDay,t)}</div><div class="jt-spine jt-in-solid jt-out-solid" aria-hidden="true"><span class="jt-tick"></span></div><button type="button" class="jt-station stop-station" data-leg="${index}" data-name="${encodeURIComponent(name)}" title="View station">${name}</button>${t.bus?rrBusBayMarkup(t,name):rrPlatformMarkup(t.platforms?.[name]||'',rrPlatformChangedFrom(t,name),name)}</li>`+(seaCalls.has(k)?rrJourneyFerry():'');
   }).join('')}</ol></li>`;
  }
  if(!calls.length&&seaCalls.size)rows+=rrJourneyFerry();
  rows+=rrJourneyNode(leg,t,leg.toIdx,leg.to,'alight','solid',last&&!lastWalk?'none':'dot',index);
  rows+=`</ol></li>`;
  if(!last&&!j.walks?.some(w=>w.before===index+1)){
   const next=j.legs[index+1],station=leg.to;
   const stopover=j.stopovers.some(stop=>stop.index===index&&stop.minutes);
   const label=stopover?'Stopover':'Change',fullLabel=stopover?'Stopover at':'Change at';
   rows+=`<li class="jt-row jt-transfer"><div class="jt-time"></div><div class="jt-spine jt-in-dot jt-out-dot" aria-hidden="true"></div><div class="jt-transfer-box"><strong><svg class="rr-action-icon jt-change-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-${stopover?'clock':'change-trains'}"></use></svg><span aria-hidden="true">${label}</span><span class="rr-sr-only">${fullLabel} ${station}</span></strong><span class="transfer-detail">${fmtDuration(next.dep-leg.arr)}</span></div></li>`;
  }
 });
 if(lastWalk)rows+=rrWalkTimeline(lastWalk,rrJourneyDay);
 detail.innerHTML=`<div class="journey-hero"><div class="journey-summary-time"><div><strong>${depDisplay}</strong><small>Departs</small>${rrJourneyDepartureDate(j)}<span class="station">${from}</span></div><span class="arrow" aria-hidden="true"><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-picto-arrow-right"></use></svg></span><div class="journey-arrival"><strong>${arrDisplay}</strong><small>Arrives</small><span class="station">${to}</span></div></div><div class="journey-summary-sub">${fmtDuration(j.arr-j.dep)} · ${rrJourneySummary(j)}</div></div><ol class="jt-timeline" aria-label="Journey route">${rows}</ol>`;
 detail.querySelectorAll('.jt-calls-toggle').forEach(btn=>btn.addEventListener('click',()=>{
  const open=btn.getAttribute('aria-expanded')!=='true';
  btn.setAttribute('aria-expanded',String(open));
  document.getElementById(btn.getAttribute('aria-controls')).hidden=!open;
 }));
 rrWireTrainLinks(detail,j);rrWireAlertTips(detail);
 detail.querySelectorAll('.stop-station').forEach(btn=>btn.addEventListener('click',()=>{
  const name=decodeURIComponent(btn.dataset.name),returned=j;
  setCurrentStation(name);fillStationInfo(name,null,returned);
 }));
}
let rrStationMode='departures';   // Stations reopens departures or arrivals, as last chosen
$('stationsTab').addEventListener('click',()=>setViewMode(rrStationMode));
// as Depart after / Arrive by: choosing the tab already chosen does nothing (no redraw, the timetable keeps its place)
$('departuresTab').addEventListener('click',()=>{if(viewMode==='departures')return;rrStationMode='departures';setViewMode('departures')});
$('arrivalsTab').addEventListener('click',()=>{if(viewMode==='arrivals')return;rrStationMode='arrivals';setViewMode('arrivals')});
$('journeysTab').addEventListener('click',()=>setViewMode('journeys'));
for(const id of ['journeyMaxChanges','journeyMinChange','journeyTrainType'])$(id).addEventListener('input',rrSyncJourneyOptions);
rrClearButton($('journeyMinChange'));
rrSyncJourneyOptions();
$('journeyWhenTime').value=rrMinutesToInput(RR_NOW);
$('journeyWhenDate').value=$('journeyWhenDate').min=rrIsoDate(rrDay(0));rrSyncWhenDate();
$('journeyWhenDate').addEventListener('change',()=>{if(!$('journeyWhenDate').value||$('journeyWhenDate').value<$('journeyWhenDate').min)$('journeyWhenDate').value=$('journeyWhenDate').min;rrSyncWhenDate();rrJourneyWhenChanged()});
$('journeyWhenDate').addEventListener('click',e=>{try{e.target.showPicker()}catch(_){}});
function rrJourneyWhenChanged(){
 if(!appliedJourneyQuery||journeyEditing)return;
 appliedJourneyQuery.when=rrJourneyWhen();
 refreshJourneyFilters();
}
$('journeyWhenMode').addEventListener('change',()=>{rrSyncWhenTabs();rrJourneyWhenChanged()});
document.querySelectorAll('.rr-when-tab').forEach(b=>{
 b.addEventListener('click',()=>{if($('journeyWhenMode').value===b.dataset.when)return;$('journeyWhenMode').value=b.dataset.when;$('journeyWhenMode').dispatchEvent(new Event('change'))});
 b.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const tabs=[...b.parentElement.children];
  const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs.at(-1):tabs.find(tab=>tab!==b);
  next.click();next.focus();
 });
});
$('journeyWhenTime').addEventListener('change',()=>rrJourneyWhenChanged());
$('journeyWhenNow').addEventListener('click',()=>{$('journeyWhenMode').value='depart';$('journeyWhenDate').value=rrIsoDate(rrDay(0));rrSyncWhenDate();$('journeyWhenTime').value=rrMinutesToInput(rrNowMinutes());rrJourneyWhenChanged()});
// Keep the clock moving: refresh live status every minute, and start a new
// day's running pattern after midnight.
// Re-render an open train or journey panel when its live status changes,
// keeping the scroll position and any sections the viewer has opened.
function rrRefreshOpenDetails(runningChanged, dayChanged){
 const top=detail.scrollTop;
 const badge=detail.querySelector('[data-rr-live-status]');
 if(selectedTrain&&(badge||selectedTrain.bus&&detail.querySelector('.rr-bus-facts'))){
  const live=rrRoad.byId.get(selectedTrain.id)||TRAINS.find(t=>t.id===selectedTrain.id);
  if(!live&&selectedTrain.bus)return clear();
  if(!live)return;
  const updated=rrWithBoardTime({...selectedTrain,roadDate:null,...live});
  if(!updated)return;
  const needsRefresh=dayChanged||updated.status!==selectedTrain.status||updated.tomorrow!==selectedTrain.tomorrow;
  selectedTrain=updated;
  if(needsRefresh){
   if(!updated.bus&&rrRoadAt(updated)){chooseTrain(updated,false,rrTrainReturn);return}
   fillDetails(updated);
  }else{
   if(updated.bus)return;
   const status=rrBoardStatus(updated,!!updated.isArrival);
   if(badge.dataset.rrLiveStatus!==status){
    badge.dataset.rrLiveStatus=status;
    badge.innerHTML=statusTag(status);
   }
  }
 }else if(runningChanged&&selectedJourney&&detail.querySelector('.jt-timeline')){
  const calls=[...detail.querySelectorAll('.jt-calls-toggle')].map(b=>b.getAttribute('aria-expanded')==='true');
  const openNotices=new Set([...detail.querySelectorAll('.rr-alert-tip button[aria-expanded="true"]')].map(b=>b.getAttribute('aria-controls')));
  fillJourneyDetails(selectedJourney);
  detail.querySelectorAll('.rr-alert-tip button').forEach(b=>{if(openNotices.has(b.getAttribute('aria-controls')))b.click()});
  detail.querySelectorAll('.jt-calls-toggle').forEach((b,i)=>{if(calls[i])b.click()});
 }else return;
 detail.scrollTop=top;
}
setInterval(()=>{
 const before=TRAINS.map(t=>t.status).join('|');
 const now=rrNow(),key=rrDateKey(now),dayChanged=key!==RR_DAY_KEY;
 RR_NOW=now.getUTCHours()*60+now.getUTCMinutes();
 if(dayChanged){
  const dateInput=$('journeyWhenDate');
  dateInput.min=key;
  if(!dateInput.value||dateInput.value<key)dateInput.value=key;
  rrSyncWhenDate();
  RR_DAY_KEY=key;rrApplyDailyOperations();rrAssignDailyAlerts();rrRebuildRoad();
  if(viewMode==='journeys'&&appliedJourneyQuery)searchJourneys();
 }else rrRefreshLiveStatus();
 if(viewMode!=='journeys'){const top=board.scrollTop;drawBoard();board.scrollTop=top}
 rrRefreshOpenDetails(TRAINS.map(t=>t.status).join('|')!==before,dayChanged);
},60000);
const rrJourneySearchButton=$('trace');
let rrJourneySearchFrame=0;
function rrFinishJourneySearch(){
 cancelAnimationFrame(rrJourneySearchFrame);
 rrJourneySearchFrame=0;
 rrJourneySearchButton.removeAttribute('aria-busy');
 rrJourneySearchButton.removeAttribute('aria-disabled');
 $('journeySearchStatus').textContent='';
}
rrJourneySearchButton.onclick=()=>{
 if(rrJourneySearchButton.getAttribute('aria-busy')==='true')return;
 rrJourneySearchButton.setAttribute('aria-busy','true');
 rrJourneySearchButton.setAttribute('aria-disabled','true');
 $('journeySearchStatus').textContent='Searching…';
 const run=()=>{
  try{if(viewMode==='journeys')searchJourneys()}
  finally{rrFinishJourneySearch()}
 };
 // Paint the composited spinner before the synchronous timetable search starts.
 if(document.hidden)run();
 else rrJourneySearchFrame=requestAnimationFrame(()=>{
  rrJourneySearchFrame=requestAnimationFrame(run);
 });
};
// Reset: an empty planner in its default state (From / To cleared, Depart after, now, no filters), still on Journeys
// (user 2026-11-21: it used to go back to the Stations tab)
$('clear').onclick=()=>{
 rrFinishJourneySearch();
 appliedJourneyQuery=null;journeyResults=[];journeyEditing=false;selectedJourney=null;selectedLegPaths=[];selectedRouteLine=null;
 for(const id of ['from','to']){rrSelectValue($(id),'');pickerViews.get(id)?.sync()}
 rrSetJourneyStopovers();$('journeyWhenNow').click();rrSetJourneyOptions();$('journeyOptions').open=false;
 clear();app.classList.remove('detail-open');setViewMode('journeys');rrSyncHash();
};
// Swap the draft station values without changing the displayed results.
$('swapStations').addEventListener('click',()=>{
 // the selects only hold the chosen station, so set each through rrSelectValue (adds the option first)
 const from=$('from'),to=$('to'),previousFrom=from.value;
 rrSelectValue(from,to.value);rrSelectValue(to,previousFrom);
 pickerViews.get('from')?.sync();
 pickerViews.get('to')?.sync();
 for(const row of [...rrStopoverFields.children].reverse())rrStopoverFields.append(row);
});

stationSelect.addEventListener('change',e=>setCurrentStation(e.target.value));
// Departures / arrivals: back to choosing a station (user 2026-11-20: "add a reset button to go back to station selection")
$('stationReset').addEventListener('click',()=>{setCurrentStation(null);pickerViews.get('stationSelect')?.sync();document.querySelector('.search-picker-main input')?.focus({preventScroll:true})});
const rrSidebarDesktop=matchMedia('(min-width:751px)');
const rrSidebarContent=$('sidebarContent');
function rrSyncSidebarInteraction(){rrSidebarContent.inert=rrSidebarDesktop.matches&&app.classList.contains('folded')}
rrSidebarDesktop.addEventListener('change',rrSyncSidebarInteraction);
function rrSetFolded(is,persist=true){
 if(!rrSidebarDesktop.matches)return;
 app.classList.toggle('folded',is);
 rrSyncSidebarInteraction();
 const control=$('collapse');
 const action=is?'Expand departures':'Collapse departures';
 control.setAttribute('aria-label',action);
 control.setAttribute('aria-expanded',String(!is));
 control.title=action+' ( [ )';
 if(persist){try{localStorage.setItem('rrSidebarFolded',is?'1':'0')}catch(e){}}

}
$('collapse').onclick=()=>rrSetFolded(!app.classList.contains('folded'));
try{if(localStorage.getItem('rrSidebarFolded')==='1'&&!window.matchMedia('(max-width:750px)').matches)rrSetFolded(true,false)}catch(e){}
document.addEventListener('keydown',e=>{
 if(e.key!=='['||e.metaKey||e.ctrlKey||e.altKey)return;
 const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
 e.preventDefault();rrSetFolded(!app.classList.contains('folded'));
});
$('closeDetail').onclick=()=>{if(selectedRouteLine||rrLocalSystem||rrFocusSystem){clear();rrApplySystemFocus()}app.classList.remove('detail-open');requestAnimationFrame(resize);rrSyncHash()};   // a line shown from route details goes with the panel
const ro=new ResizeObserver(()=>resize(true));ro.observe(container);

/* v46: relocate the functional From/To planner under mobile timetable. */
const rrPlannerMobileQuery=window.matchMedia('(max-width:750px)');
const rrPlannerTools=document.querySelector('.map-tools');
function rrPlacePlanner(){
 const parent=document.getElementById('journeyPlannerSlot');   // the planner belongs to the Journeys tab on every screen size
 const actions=rrPlannerTools.querySelector('.map-actions')||document.querySelector('.map-actions');
 const actionsHome=document.getElementById('journeyActionsSlot');
 if(actions&&actionsHome&&actions.parentElement!==actionsHome)actionsHome.append(actions);
 if(rrPlannerTools.parentElement!==parent){
  for(const {shut} of pickerViews.values())shut();
  parent.append(rrPlannerTools);
 }
 rrPlannerTools.hidden=false;
}
rrPlacePlanner();
rrPlannerMobileQuery.addEventListener('change',()=>{rrPlacePlanner();requestAnimationFrame(resize)});

stationList();
{const AIR=new Set(RR_STATION_NAMES.filter(rrIsAirport));   // any HTML text that is exactly an airport's name gets the glyph (the map draws its own)
 const mark=t=>{if(t.parentElement?.closest('.station-conn'))return;const v=t.data.trim();if(AIR.has(v))t.data=t.data.replace(v,v+RR_AIR)};   // not in Connections: the airport pictogram is already there (user 2026-11-22)
 const scan=el=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);for(let t=w.nextNode();t;t=w.nextNode())mark(t)};
 new MutationObserver(rs=>{for(const r of rs)for(const n of r.addedNodes){if(n.nodeType===3){if(!(n.parentNode instanceof SVGElement))mark(n)}else if(n.nodeType===1&&!(n instanceof SVGElement))scan(n)}}).observe(document.body,{childList:true,subtree:true});
 scan(document.body)}
rrWarmOperatorLogos();
['stationSelect','from','to'].forEach(id=>setupSearchPicker(id));updateBoardTabs();setCurrentStation(currentStation);resize();   // one map draw at boot (resize draws it)
// Recompute map-label collision positions once the hosted fonts are available.
if (document.fonts && document.fonts.load) {
  const rrFontsReady=['400 14px Frutiger','500 15.625px Frutiger','700 15.625px Frutiger'].every(f=>document.fonts.check(f))&&document.fonts.check("15.625px 'RR Glyphs'",'\u2708');
  Promise.all([
    document.fonts.load('400 14px Frutiger'),
    document.fonts.load('500 15.625px Frutiger'),
    document.fonts.load('700 15.625px Frutiger'),
    document.fonts.load("15.625px 'RR Glyphs'",'\u2708')
  ]).then(()=>{if(W&&H&&!rrFontsReady)updateWorld()}).catch(()=>{});
}

/* Appearance is a site preference; System tracks OS changes even after load. */
const rrAppearanceKey='rr-info-appearance';
const rrAppearancePicker=document.getElementById('rrAppearancePicker');
const rrAppearanceToggle=document.getElementById('rrAppearanceToggle');
const rrAppearanceMenu=document.getElementById('rrAppearanceMenu');
const rrAppearanceMedia=window.matchMedia('(prefers-color-scheme: dark)');
function rrCloseAppearance(){
 rrAppearanceMenu.hidden=true;
 rrAppearanceToggle.setAttribute('aria-expanded','false');
}
function rrSetAppearance(selected,persist=false){
 const choice=['light','dark','system'].includes(selected)?selected:'system';
 const dark=choice==='dark'||(choice==='system'&&rrAppearanceMedia.matches);
 document.documentElement.dataset.appearance=choice;
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.documentElement.style.colorScheme=dark?'dark':'light';
 rrAppearanceToggle.setAttribute('aria-label','Appearance: '+choice[0].toUpperCase()+choice.slice(1));
 rrAppearanceToggle.title='Appearance: '+choice[0].toUpperCase()+choice.slice(1);
 rrAppearanceMenu.querySelectorAll('[data-appearance-choice]').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.appearanceChoice===choice));
 });
 const themeMeta=document.querySelector('meta[name="theme-color"]');
 if(themeMeta)themeMeta.content=RR_UI_CSS_COLOR('--surface');
 if(persist){try{localStorage.setItem(rrAppearanceKey,choice)}catch(_){}}
 if(W&&H&&document.documentElement.dataset.theme!==rrDrawnTheme){drawRoute();drawMap()} // Refresh all map route strokes and station colours (only when the theme changed).
}
rrAppearanceToggle.addEventListener('click',()=>{
 rrCloseLanguage();
 const opening=rrAppearanceMenu.hidden;
 rrAppearanceMenu.hidden=!opening;
 rrAppearanceToggle.setAttribute('aria-expanded',String(opening));
});
rrAppearanceMenu.querySelectorAll('[data-appearance-choice]').forEach(button=>{
 button.addEventListener('click',()=>{
  rrSetAppearance(button.dataset.appearanceChoice,true);
  rrCloseAppearance();
  rrAppearanceToggle.focus();
 });
});
document.addEventListener('pointerdown',event=>{
 if(!rrAppearanceMenu.hidden&&!rrAppearancePicker.contains(event.target))rrCloseAppearance();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!rrAppearanceMenu.hidden){
  rrCloseAppearance();rrAppearanceToggle.focus();
 }
});
if(rrAppearanceMedia.addEventListener)rrAppearanceMedia.addEventListener('change',()=>{
 if(document.documentElement.dataset.appearance==='system')rrSetAppearance('system');
});
else rrAppearanceMedia.addListener(()=>{
 if(document.documentElement.dataset.appearance==='system')rrSetAppearance('system');
});
window.addEventListener('storage',event=>{
 if(event.key===rrAppearanceKey)rrSetAppearance(event.newValue||'system');
});
rrSetAppearance(document.documentElement.dataset.appearance||'system');


/* French (France) interface localisation. Station names, routes, map SVG
   and timetable datasets remain unchanged. Original English DOM strings are
   preserved for instantaneous, reversible language changes. */
let rrActiveLocale='en';
const rrEnglishText=new WeakMap();
const rrTranslatedText=new WeakMap();
const rrEnglishAttrs=new WeakMap();
const rrTranslatedAttrs=new WeakMap();
const rrUIRegions='.rr-phone-toggle,.side,.details,.map-tools,.map-legend,.zoom-control,.rr-site-settings,.mobile-site-footer,.desktop-site-footer';
const rrFrenchExact=Object.freeze({
 'Train ferry':'Traversée en ferry','Airport Express':'Express aéroport','Regional Express':'Express régional','Regional Sprinter':'Sprinter régional',   /* user 2026-11-22 */ 'Airport Express · 4-car single-deck EMU':'Express aéroport · rame automotrice de 4 voitures','Airport Express · two coupled 4-car EMUs':'Express aéroport · deux rames de 4 voitures couplées',
 'Regional Sprinter · 3-car low-floor EMU':'Sprinter régional · automotrice à plancher bas, 3 voitures',
 'Regional Sprinter · two coupled 3-car EMUs':'Sprinter régional · deux automotrices de 3 voitures en unités multiples',
 'Regional Express · 4-car double-deck EMU':'Express régional · automotrice à deux niveaux, 4 voitures',
 'Regional Express · 6-car double-deck EMU':'Express régional · automotrice à deux niveaux, 6 voitures',
 'Regional Express · two coupled 4-car double-deck EMUs':'Express régional · deux automotrices à deux niveaux de 4 voitures',
 'Stops at every station. Level boarding at all doors.':'Dessert toutes les gares. Accès de plain-pied à toutes les portes.',
 'Two RS3 units at busy times; you can walk through each unit but not between them.':'Deux unités RS3 aux heures chargées ; pas d’intercirculation entre les unités.',
 'Limited stops. First Class is on the upper deck of coach 1.':'Arrêts limités. La Première classe se trouve à l’étage de la voiture 1.',
 'The usual RX train. First Class is on the upper deck of coach 1.':'Composition RX habituelle. La Première classe se trouve à l’étage de la voiture 1.',
 'Two RX4D units at peak times; you cannot walk between the units, so check your car number.':'Deux unités RX4D aux heures de pointe ; pas d’intercirculation entre les unités : vérifiez votre numéro de voiture.',
 'Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs · priority seats':'Cabine de conduite · espace multifonction pour vélos, poussettes et fauteuils roulants · places prioritaires',
 'Level boarding · wheelchair spaces · accessible toilet · family area':'Accès de plain-pied · emplacements PMR · toilettes accessibles · espace famille',
 'Driving cab · multi-purpose area for bicycles and luggage':'Cabine de conduite · espace multifonction pour vélos et bagages',
 'Driving cab · First Class on the upper deck · multi-purpose area on the lower deck':'Cabine de conduite · Première classe à l’étage · espace multifonction en salle basse',
 'Quiet zone on the upper deck · power sockets':'Espace calme à l’étage · prises électriques',
 'Level boarding · wheelchair spaces · priority seats · accessible toilet':'Accès de plain-pied · emplacements PMR · places prioritaires · toilettes accessibles',
 'Driving cab · bicycle and luggage area on the lower deck · toilet':'Cabine de conduite · espace vélos et bagages en salle basse · toilettes',
 'Power sockets at every seat':'Prises électriques à chaque place',
 'Family area · priority seats':'Espace famille · places prioritaires',
 'Show more trains':'Afficher plus de trains',
 'Choose station':'Choisir une gare',
 'RR Regio Southern':'RR Régional Sud','RR Regio Cathian':'RR Régional Cathien','RR Regio Marenian':'RR Régional Marénien','RR Regio Frisian':'RR Régional Frison','RR Regio Sylvan':'RR Régional Sylvain','RR Regio Novanglian':'RR Régional Novanglien',
 'South Radeland':'Radegne-Sud','Southern':'Sud','Cathia':'Cathagne','New Frisia':'Nouvelle-Frise','Marenia':'Marénie','Sylvania':'Sylvanie','Central':'Centre','Cathian':'cathien','Marenian':'marénien','Frisian':'frison','Sylvan':'sylvain','Novanglian':'novanglien',
 'Regio (trial: South Radeland)':'Régional (essai : Radegne-Sud)','Regio on Mainline track':'Régional sur voie de magistrale',
 'All':'Tous','Mainline':'Magistrale','Regio':'Régional','Local':'Banlieue','Service type':'Type de service',
 'No Local services yet.':'Aucun service de banlieue pour le moment.',
 'Regional Sprinter · 3-car single-deck EMU':'Sprinter régional · automotrice à un niveau, 3 voitures',
 'Regional Sprinter · two coupled 3-car EMUs':'Sprinter régional · deux automotrices de 3 voitures en unités multiples',
 'Regional Express · 4-car duplex EMU':'Express régional · automotrice à deux niveaux, 4 voitures',
 'Regional Express · two coupled 4-car duplex EMUs':'Express régional · deux automotrices à deux niveaux de 4 voitures',
 'Fast-accelerating stopping train; works in pairs as RS6.':'Train omnibus à forte accélération ; circule aussi en RS6 (deux unités).',
 'Two RS3 units in multiple; no gangway between units.':'Deux unités RS3 en unités multiples ; pas d’intercirculation entre les unités.',
 'Double-deck throughout; First Class on the upper deck of coach 1.':'Entièrement à deux niveaux ; Première classe à l’étage de la voiture 1.',
 'Two RX4D units in multiple at busy times.':'Deux unités RX4D en unités multiples aux heures chargées.',
 'Departures':'Départs','Arrivals':'Arrivées','Journeys':'Trajets',
 'Available journeys':'Trajets disponibles','Choose another station':'Choisir une autre gare','Station information':'Informations sur la gare',
 'Pick-up point':'Départ du car','Drop-off point':'Arrivée du car','Station forecourt':'Parvis de la gare',
 'Train details':'Détails du train','Network details':'Détails du réseau','Crowding':'Affluence','Not busy':'Peu fréquenté','Busy':'Fréquenté','Very busy':'Très fréquenté','Ring line':'Ligne circulaire','Outer circle: down the list':'Circulaire extérieure : vers le bas','Inner circle: up the list':'Circulaire intérieure : vers le haut','only':'uniquement','Lines':'Lignes','lines':'lignes','stations':'gares','interchanges':'correspondances','more interchanges':'autres correspondances','Change for Mainline and Regio':'Correspondances Magistrale et Régional','Service hours':'Horaires de service','First train':'Premier train','Last train':'Dernier train','Journey details':'Détails du trajet',
 'Train information':'Informations sur le train','View route':'Itinéraire',
 'Find trains':'Rechercher','Searching…':'Recherche…','Reset':'Effacer','Edit':'Modifier','Edit search':'Modifier la recherche','From':'Départ','To':'Arrivée',
 'Direct only':'Trajets directs uniquement','High-speed only':'Grande vitesse uniquement',
 'Time':'Heure','Train':'Train','Destination':'Destination','To / Via':'Vers / Via','From / Via':'De / Via','Outer circle':'Circulaire extérieure','Continues round the outer circle':'Continue sur la boucle extérieure','Continues round the inner circle':'Continue sur la boucle intérieure','Inner circle':'Circulaire intérieure','Outer circle: clockwise':'Circulaire extérieure : sens horaire','Inner circle: anticlockwise':'Circulaire intérieure : sens antihoraire',
 'Stations':'Gares','First aid':'Premiers secours','Pharmacy':'Pharmacie','Business centre':'Centre d’affaires','Post office':'Bureau de poste','Changing Places':'Toilettes adaptées avec banc','Changing places':'Toilettes adaptées avec banc','Car park':'Parking','Baby feeding room':'Espace allaitement','Water fountain':'Fontaine à eau','Pet water point':'Point d’eau pour animaux','Seating':'Places assises','Photo booth':'Photomaton','Ticket machines':'Distributeurs de billets','Defibrillator (AED)':'Défibrillateur (DAE)','Animal relief area':'Espace pour animaux','Drop-off':'Dépose-minute','Staffed first aid room':'Poste de premiers secours','Medicines and toiletries':'Médicaments et produits d’hygiène','Desks, printing and meeting rooms':'Postes de travail, impression et salles de réunion','Origin':'Provenance','Platform':'Voie','Status':'État','Service':'Type de train','Route details':'Détails de la ligne','Route':'Parcours','all stations':'toutes les gares','main stations only':'gares principales uniquement','No more departures today.':'Plus de départs aujourd’hui.','RR Local · 4-car suburban EMU':'RR Banlieue · automotrice de banlieue, 4 voitures','RR Local · two coupled 4-car EMUs':'RR Banlieue · deux automotrices de 4 voitures','Frequent stopping service with wide doors and level boarding.':'Desserte fréquente, portes larges et accès de plain-pied.','Two L4 units at peak times; you cannot walk between the units.':'Deux unités L4 aux heures de pointe ; pas d’intercirculation entre les unités.','Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs':'Cabine de conduite · espace multifonction pour vélos, poussettes et fauteuils roulants','Priority seats':'Places prioritaires','Level boarding · wheelchair spaces':'Accès de plain-pied · emplacements PMR','Hide earlier stops':'Masquer les arrêts','Out of order':'Hors service','Expected back':'Retour prévu','The lift to the platforms is out of order. Step-free access: ask RR staff for help or use the next station.':'L’ascenseur vers les quais est hors service. Accès de plain-pied : demandez de l’aide au personnel RR ou utilisez la gare suivante.','The escalator is stopped for repairs. Please use the stairs or the lift.':'L’escalier mécanique est arrêté pour réparation. Veuillez utiliser l’escalier ou l’ascenseur.','The accessible toilet is closed for repairs.':'Les toilettes accessibles sont fermées pour réparation.','The toilets are closed for cleaning.':'Les toilettes sont fermées pour nettoyage.','Show earlier stops':'Afficher les arrêts précédents','Help and services':'Aide et services','RR Services':'Services RR','Police':'Police','Mobility assistance':'Assistance PMR','First Class lounge':'Salon Première classe','Lost property':'Objets trouvés','City check-in':'Enregistrement en ville','Cycle parking':'Parking vélos','Family room':'Salle famille','Lockers and staffed bag storage':'Casiers et consigne surveillée','Open 24 hours':'Ouvert 24 h/24','Opening hours':'Horaires d’ouverture','Mainline and high-speed':'Magistrale et grande vitesse','First and last trains':'Premiers et derniers trains','Towards':'Direction','Station':'Gare','Closed':'Fermé','Daily':'Tous les jours','24 hours':'24 h/24','Mon–Fri':'Lun–ven','Saturday':'Samedi','Sunday':'Dimanche','Tickets, travel advice and help with your journey':'Billets, conseils et aide pour votre voyage','Run by the Federal Police':'Assuré par la Police fédérale','Help getting on and off trains':'Aide à la montée et à la descente des trains','For First Class ticket holders':'Réservé aux titulaires d’un billet de Première classe','Items found on trains and at the station':'Objets trouvés dans les trains et en gare','Food and drinks':'Restauration','Left luggage':'Consigne à bagages','Journey from here':'Trajet depuis cette gare','Journey to here':'Trajet vers cette gare','Choose a station':'Choisissez une gare','Plan a journey':'Planifiez un trajet','Major stations':'Grandes gares','Operator':'Transporteur','Services':'Services','Facilities':'Équipements','Choose a From and a To station.':'Choisissez une gare de départ et une gare d’arrivée.',
 'Departure':'Départ','Arrival':'Arrivée','Calling at':'Gares desservies',
 'Radeland time':'Heure du Radeland',
 'Train cancelled':'Train supprimé',[RR_REPLACEMENT_BUS]:'Car de substitution',
 'Yesterday':'Hier','On time':'À l’heure','Boarding':'À quai','Cancelled':'Supprimé',
 'Direct':'Direct','Departs':'Départ','Arrives':'Arrivée',
 'Show more journeys':'Afficher plus de trajets',
 'No departures.':'Aucun départ.','No arrivals.':'Aucune arrivée.',
 'Select a departure.':'Sélectionnez un départ.',
 'Select a train.':'Sélectionnez un train.',
 'Select a train to view details.':'Sélectionnez un train pour voir les détails.',
 'Select a journey to see train-specific facilities.':'Sélectionnez un trajet pour consulter les équipements à bord.',
 'Choose two different stations.':'Choisissez deux gares différentes.',
  'No matching stations':'Aucune gare trouvée',
 'Standard facilities':'Équipements et services',
 'Additional station facilities':'Services complémentaires',
 'Coach formation & on-board facilities':'Composition du train et services à bord',
 'Train formation':'Composition du train',
 'Standard':'Classe Standard','First Class':'Première classe',
 'First Class seats':'Places de première classe','First Sleeper':'Voiture-lits Première','First sleeper':'Voiture-lits Première',
 'Seated accommodation':'Voiture à places assises',
 'Dining':'Voiture-restaurant','Restaurant':'Restaurant',   /* a station has a restaurant, a train a dining car (user 2026-11-21) */'Café':'Bar','Quiet Zone':'Espace calme',
 'Quiet zone':'Espace calme','Family Zone':'Espace famille','Family zone':'Espace famille',
 'Family':'Espace famille','Reserved seats':'Places réservées','Reserved Seats':'Places réservées',
 'Priority seats':'Places prioritaires','Priority Seating':'Places prioritaires',
 'Places for wheelchair users':'Emplacements pour fauteuils roulants',
 'Bicycle spaces':'Emplacements vélos','Power sockets':'Prises électriques',
 'Couchette':'Couchette','Sleeper':'Voiture-lits','Sleeper cabin':'Cabine-lit',
 'Shower':'Douche','Parent-and-child compartment':'Compartiment parents-enfants',
 'Locomotive':'Locomotive','Power car':'Motrice',
 'Information':'Information','Accessible':'Accès PMR',
 'Accessible Toilet':'Toilettes accessibles','Accessible toilet':'Toilettes accessibles',
 'Toilet':'Toilettes','Lift':'Ascenseur','Escalator':'Escalier mécanique',
 'Interchange':'Correspondances','Luggage':'Bagages','Cycles':'Vélos',
 'Baby Changing':'Table à langer','Baby changing':'Table à langer',
 'Airport':'Aéroport','Power':'Prises électriques','Seat':'Places réservées',
 'Quiet':'Espace calme','Cabin':'Cabine-lit','First':'Première classe',
 'Light':'Clair','Dark':'Sombre','System':'Système','Appearance':'Apparence',
 'Language':'Langue','Site preferences':'Préférences du site',
 'Zoom in':'Zoom avant','Zoom out':'Zoom arrière','Fit map':'Ajuster la carte',
 'Close train details':'Fermer les détails du train',
 'Collapse departures':'Réduire le panneau','Expand departures':'Déployer le panneau',
 'Search station':'Rechercher une gare','Connections':'Correspondances','Onward travel':'Correspondances','Buses':'Bus','Coaches':'Cars','City check-in available':'Enregistrement en ville disponible','Taxis':'Taxis','Bus station':'Gare routière','Change for Mainline and Local':'Correspondances Magistrale et Banlieue','Every leg on a high-speed train':'Tous les trains du trajet à grande vitesse','Departures or arrivals':'Départs ou arrivées','Fast: calls at the main stations only':'Rapide : dessert uniquement les gares principales','Open':'Ouvert','Copyright':'Droits d’auteur','Fast':'Rapide','Browse stations':'Parcourir les gares',
 'Current station':'Gare sélectionnée','From station':'Gare de départ',
 'To station':'Gare d’arrivée','Via station':'Gare de passage','Add stopover':'Ajouter un arrêt',
 'Remove stopover':'Retirer l’arrêt','Clear':'Effacer','Via':'Via','Minimum stopover':'Durée minimale de l’arrêt',
 'Minimum stopover in minutes (optional)':'Durée minimale de l’arrêt en minutes (facultatif)',
 'Stopover':'Arrêt prolongé','Stopover at':'Arrêt prolongé à',
 'Choose a via station or remove it.':'Choisissez une gare de passage ou retirez ce champ.',
 'Choose a different station for each stop.':'Choisissez une gare différente pour chaque arrêt.',
 'Swap From and To stations':'Inverser le départ et l’arrivée',
 'View station information':'Voir les informations sur la gare','Continues as':'Continue comme',
 'View station':'Voir la gare','Railway information':'Informations ferroviaires',
 'Journey planner':'Recherche de trajets',
 'Interactive RR Info railway map':'Carte ferroviaire interactive RR Info',
 'High-speed available':'Grande vitesse disponible','Mainline only':'Magistrale uniquement',
 'RR Mainline':'RR Magistrale','RR InterCity':'RR Intercités','RR Nightline':'RR Nocturne',
 'No journeys match your search.':'Aucun trajet ne correspond à votre recherche.',
 'Travel options':'Options de voyage','Changes':'Correspondances','Minimum change time':'Temps de correspondance minimum',
 'Maximum changes':'Maximum de correspondances','Fewer changes':'Moins de correspondances','More changes':'Plus de correspondances',
 'Station minimum':'Selon la gare','Train types':'Types de trains','All trains':'Tous les trains',
 'Station minimum still applies':'Le minimum de la gare s’applique toujours',
 'Up to 2 changes':'Jusqu’à 2 correspondances','Up to 1 change':'Jusqu’à 1 correspondance',
 'Mainline only':'Magistrale uniquement','Regio & Local only':'Régional et Banlieue uniquement',
 'Any':'Sans limite','Remove change limit':'Supprimer la limite de correspondances',
 'Allow 1 change':'Autoriser 1 correspondance','Allow 2 changes':'Autoriser 2 correspondances',
 'Show all train types':'Afficher tous les types de trains','Use station minimum':'Utiliser le minimum de la gare',
 'Back to journey':'Retour au trajet','Back to':'Retour au train','Engineering works':'Travaux',
 'Tomorrow':'Demain','Today':'Aujourd’hui','Depart after':'Partir après','Arrive by':'Arriver avant','Now':'Maintenant','Search by':'Rechercher par',
 'Map':'Carte','Timetable':'Horaires',
 'Show earlier journeys':'Afficher les trajets précédents','Arriving':'À l’approche',
 'Sleeper cabins':'Cabines-lits','Night catering':'Restauration de nuit',
 'Standard accommodation':'Places en classe Standard',
 'Dining coach with restaurant seating':'Voiture-restaurant avec places assises',
 'Café counter':'Bar','Couchettes':'Couchettes',
 'First sleepers with showers':'Voitures-lits Première avec douches',
 'First sleeper with shower':'Voiture-lits Première avec douche',
 'First Class · Quiet Zone':'Première classe · Espace calme',
 'First Class · driving cab':'Première classe · cabine de conduite',
 'First Class':'Première classe',
 'Reserved seats · Quiet Zone':'Places réservées · Espace calme',
 'Accessible seated coach · priority seating':'Voiture accessible avec places prioritaires',
 'Bicycles and luggage':'Vélos et bagages',
 'Bicycle and luggage spaces':'Emplacements vélos et bagages',
 'Family area · toddler space':'Espace famille · espace jeunes enfants',
 'Wheelchair accommodation · accessible toilet':'Emplacement PMR · toilettes accessibles',
 'French edition in preparation':'Version française en préparation',
 'Soon':'Bientôt',
  '© Radelish Railways plc 2026':'© 2026 Société des chemins de fer de Radegne SA'
});
const RR_DAYS_FR=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
function rrFrenchText(source){
 if(!source || !source.trim())return source;
 const leading=source.match(/^\s*/)[0], trailing=source.match(/\s*$/)[0];
 let s=source.slice(leading.length,source.length-trailing.length);
 const minimum=/^At least (\d+) min to change$/.exec(s);
 if(minimum)return leading+`Au moins ${minimum[1]} min pour changer`+trailing;
 if(Object.prototype.hasOwnProperty.call(rrFrenchExact,s))return leading+rrFrenchExact[s]+trailing;
 const remove=/^Remove (.+)$/.exec(s);
 if(remove)return leading+'Retirer '+rrFrenchText(remove[1])+trailing;
 if(S.has(s)&&rrIsAirport(s))return source;
 if(RR_CONN_FR.has(s))return leading+RR_CONN_FR.get(s)+trailing;   // a connection's own French name (airport, metro: GIS name_fr)
 s=s.replace(/([^·:()]+?) \(any station\)/g,(m,c)=>{const k=c.trim()+' (any station)';return (c.match(/^\s*/)[0])+(RR_CITIES.has(k)?rrCityFr(k):c.trim()+' (toutes gares)')});
 if(RR_ALERT_FR.has(s))return leading+RR_ALERT_FR.get(s)+trailing;
 s=s
  .replace(/\b(?:Expected|Expt) \+(\d+) min\b/g,(_,n)=>'Retard +'+n+' min')
  .replace(/\b(\d+) journeys\b/g,(_,n)=>n+' trajets')
  .replace(/\b1 journey\b/g,'1 trajet')
  .replace(/\b(\d+) changes\b/g,(_,n)=>n+' correspondances')
  .replace(/\b1 change\b/g,'1 correspondance')
  .replace(/\b1 stopover\b/g,'1 arrêt prolongé')
  .replace(/\b(\d+) stopovers\b/g,(_,n)=>n+' arrêts prolongés')
  .replace(/^Train (.+?) from (.+)$/,(_,n,st)=>'Train '+n+' au départ de '+st)
  .replace(/\bChange at ([^·]+?)(?=\s*·|$)/g,(_,name)=>'Correspondance à '+name.trim())
  .replace(/^Stopover at (.+)$/,'Arrêt prolongé à $1')
  .replace(/^Change$/,'Correspondance')
  .replace(/^towards$/,'direction')
  .replace(/^From (.+)$/,'Depuis $1').replace(/^from (.+)$/,'depuis $1').replace(/^Open $/,'Ouvert ')
  .replace(/^(\d+) stops$/,'$1 arrêts').replace(/^1 stop$/,'1 arrêt').replace(/^Non-stop$/,'Sans arrêt')
  .replace(/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (\d\d\/\d\d\/\d{4})/g,(_,d,n)=>RR_DAYS_FR[RR_DAYS.indexOf(d)]+' '+n)
  .replace(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (\d\d\/\d\d)\b/g,(_,d,n)=>RR_DAYS_FR[RR_DAYS.findIndex(x=>x.startsWith(d))].slice(0,3)+'. '+n)
  .replace(/^Tomorrow · /,'Demain · ').replace(/^Today · /,'Aujourd’hui · ').replace(/^Yesterday · /,'Hier · ')
  .replace(/^(\d+) departures a day$/,'$1 départs par jour').replace(/^1 departure a day$/,'1 départ par jour').replace(/^(\d+) platforms$/,'$1 voies')
  .replace(/^Open now · closes (\S+)$/,'Ouvert · ferme à $1').replace(/^Closed · opens tomorrow (\S+)$/,'Fermé · ouvre demain à $1').replace(/^Closed · opens (\d\d:\d\d)$/,'Fermé · ouvre à $1')
  .replace(/^Closed · opens (Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\S+)$/,(_,d,t)=>'Fermé · ouvre '+RR_DAYS_FR[RR_DAYS.findIndex(x=>x.startsWith(d))]+' à '+t)
  .replace(/^(\d+) earlier stops$/,'$1 arrêts précédents')
  .replace(/^Next departures from (.+)$/,'Prochains départs de $1').replace(/^Towards (.+)$/,'Direction $1')
  .replace(/^First and last trains from (.+)$/,'Premiers et derniers trains au départ de $1')
  .replace(/^Coach (\d+)$/,'Voiture $1')
  .replace(/^Cancelled, was due (\d\d:\d\d(?: \+\d)?)$/,'Supprimé, prévu à $1')   /* next-day times carry ' +1' */
  .replace(/^(\d+), (.+)$/,(m,n,rest)=>Object.prototype.hasOwnProperty.call(rrFrenchExact,rest)?'Voiture '+n+', '+rrFrenchExact[rest]:m)   // a coach's label: '7, Dining'
  .replace(/^Runs between (.+) and (.+)$/,(_,a,b)=>'Circule entre '+a.replace(/ or /g,' ou ')+' et '+b.replace(/ or /g,' ou '))
  .replace(/^Platform (\S+)$/,'Voie $1')
  .replace(/^Pl (\S+)$/,'Voie $1')   // French keeps the full word: 'Voie 1' is already short; 'V.' is not standard
  .replace(/^Journey route$/,'Itinéraire du trajet')
  .replace(/^(\d+) coaches$/,'$1 voitures')
  .replace(/^Platform changed from (\S+)$/,'Voie modifiée (initialement $1)')
  .replace(/^Platform (\S+), changed from (\S+)$/,'Voie $1, initialement $2')
  .replace(/\bArrive platform (\S+)/g,'Voie d’arrivée : $1')
  .replace(/\bDepart platform (\S+)/g,'Voie de départ : $1')
  .replace(/\bBack to journey\b/g,'Retour au trajet')
  .replace(/\bBack to train ([\w -]+)/g,'Retour au train $1')
  .replace(/\bBack to ([A-Z]{1,5}\s*\d+)\b/g,'Retour au train $1')
  .replace(/\bStops between sections ([A-F]) and ([A-F])\b/g,'Arrêt entre les repères $1 et $2')
  .replace(/\bStops at section ([A-F])\b/g,'Arrêt au repère $1')
  .replace(/\bDay (\d+)\b/g,'Jour $1')
  .replace(/\bDue ([^;]+); expected (.+)/g,'Heure prévue : $1 ; heure estimée : $2')
  .replace(/\bShow departures at (.+)/g,'Afficher les départs de $1')
  .replace(/\bAppearance: (Light|Dark|System)\b/g,(_,v)=>'Apparence : '+rrFrenchExact[v])
  .replace(/\bLanguage: (English|Français)\b/g,(_,name)=>'Langue : '+name)
  .replace(/\b(\d+)h (\d{2})m\b/g,'$1 h $2')
  .replace(/\b(\d+)h\b/g,'$1 h')
  .replace(/\bNo (high-speed )?(direct )?journeys found between these stations in the current timetable\./g,
   (_,high,direct)=>'Aucun trajet'+(high?' à grande vitesse':'')+(direct?' sans correspondance':'')+' trouvé entre ces gares dans les horaires disponibles.')
  .replace(/\bRR InterCity\b/g,'RR Intercités')
  .replace(/\bRR Nightline\b/g,'RR Nocturne')
  .replace(/\bRR Regio\b/g,'RR Régional')
  .replace(/\bRR Local\b/g,'RR Banlieue')
  .replace(RR_CITY_FR_IN_NAME,(m,p,c)=>p+' '+RR_CITY_FR.get(c))   // "RR Banlieue Vindelle", never "RR Banlieue Windale" (user 2026-11-23: no mixing French and English)
  .replace(/\bFirst Sleeper\b/g,'Voiture-lits Première')
  .replace(/\bFirst Class\b/g,'Première classe')
  .replace(/\bPower car\b/g,'Motrice')
  .replace(/\bLocomotive\b/g,'Motrice');
 return leading+s+trailing;
}
function rrLocalizeTextNode(node,reset=false){
 if(node.parentElement?.closest('script,style,svg,option[value]:not([data-rr-l10n])'))return;
 const current=node.nodeValue;
 const previous=rrTranslatedText.get(node);
 if(!reset&&previous!==undefined&&previous===current)return;
 if(!reset||!rrEnglishText.has(node)||(previous!==undefined&&previous!==current))rrEnglishText.set(node,current);
 const original=rrEnglishText.get(node);
 const fr=node.parentElement?.dataset?.rrFr;   // a context-specific French string wins over the shared dictionary
 const wanted=rrActiveLocale==='fr'?(fr??rrFrenchText(original)):original;
 rrTranslatedText.set(node,wanted);
 if(current!==wanted)node.nodeValue=wanted;
}
function rrLocalizeAttrs(el,reset=false){
 if(el.closest('svg,script,style')&&!el.matches('svg.rr-road-icon[aria-label]'))return;
 for(const attr of ['aria-label','title','placeholder']){
  if(!el.hasAttribute(attr))continue;
  const current=el.getAttribute(attr),all=rrEnglishAttrs.get(el)||new Map(),last=rrTranslatedAttrs.get(el)||new Map();
  if(!reset&&last.has(attr)&&last.get(attr)===current)continue;
  if(!reset||!all.has(attr)||(last.has(attr)&&last.get(attr)!==current))all.set(attr,current);
  rrEnglishAttrs.set(el,all);
  const wanted=rrActiveLocale==='fr'?rrFrenchText(all.get(attr)):all.get(attr);
  last.set(attr,wanted);rrTranslatedAttrs.set(el,last);
  if(current!==wanted)el.setAttribute(attr,wanted);
 }
}
function rrLocalizeSubtree(root,reset=false){
 if(!root)return;
 if(root.nodeType===3){rrLocalizeTextNode(root,reset);return}
 if(root.nodeType!==1 || root.closest('svg,script,style'))return;
 rrLocalizeAttrs(root,reset);
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 let node;
 while((node=walker.nextNode())){
  if(node.nodeType===3)rrLocalizeTextNode(node,reset);
  else rrLocalizeAttrs(node,reset);
 }
}
const rrLocaleTargets=[...document.querySelectorAll(rrUIRegions)];
let rrLocaleObserver=null;
// Every open-access operator's logo, both themes, fetched as the page opens (owner 2026-12-18 "load all operator logos when entering
// page, do not load when you open station info"): a CSS background loads only once something shows it, so a hidden shelf shows
// each one; the URLs stay in app.css alone
function rrWarmOperatorLogos(){
 if(document.getElementById('rrLogoShelf'))return;
 const shelf=document.createElement('div');shelf.id='rrLogoShelf';shelf.setAttribute('aria-hidden','true');
 shelf.innerHTML=[...RR_OPEN_ACCESS.keys()].map(c=>`<span data-rr-operator="${c}"><i></i><i></i></span>`).join('');
 document.body.append(shelf);
}
function rrRefreshBrand(code){
 // One RR Info logo for every language.
 const english=true, light='rr-info-long-light.svg', dark='rr-info-long-dark.svg';
 const brand=document.querySelector('.longmark');
 if(brand){
  for(const img of brand.querySelectorAll('img')){
   const file=img.classList.contains('logo-dark')?dark:light;
   const path='./assets/branding/'+file;
   if(img.getAttribute('src')!==path)img.setAttribute('src',path);
   img.alt='RR Info';
   img.width=257;img.height=90;
  }
 }
}
const RR_WRAP_SEL='.plan-dep-dest,.journey-from-station,.journey-to-station,.station-picto-grid .facility>span:not(.fac-icon),.route-stn,.le-side li,.service-dest,.station-name-band,.trainrow .dest,.stop-name,.journey-summary-time .station,.info-grid dd,.fac-note,.fac-detail strong,.rr-card-title,.rr-card-sub,.details-heading h2,.station-svc-name,.route-dep-dest,.jt-station,.jt-towards';
const RR_PHONE_PLACE_SEL='.plan-dep-dest,.journey-from-station,.journey-to-station,.route-stn,.le-side li,.service-dest:not(.ring-dest),.station-name-band,.trainrow .dest,.stop-name:not(.stop-cont-text),.journey-summary-time .station,.route-dep-dest,.jt-station,.jt-towards';
const rrPhoneNames = matchMedia('(max-width:750px)');
const rrPhoneNameText = new WeakMap();

// Where a place name may take a soft hyphen, and at what cost (lower is better).
// Radeland names are compounds of standard place-name parts, so the first choice is a part boundary
// (Niedersachsen-bach, Château-fontaine, Hawthorn-bourne); Cathian Pinyin names break between syllables
// (Tongyuan-shiang). Otherwise a syllable break by the name's own language rules: German keeps ch, ck, sch,
// ph, th, qu and vowel pairs together; French also keeps gn and consonant + l/r together and never splits a
// vowel group. At least two letters before a break and three after it.
const RR_CATH_SYL = new Set('a e o ai an ao ba bi bo bu da de di du ei en er fa fo fu ga ge gu ha he hu ja je ji ju jü ka ke ku la le li lo lu lü ma me mi mo mu na ne ni nu nü ou pa pi po pu ra re ri ru sa se si su ta te ti tu wa wo wu ya ye yi yo yu za ze zi zu ang bai ban bao bei ben bie bin cha che chi chu chü dai dan dao dei den die diu dou dui dun duo eng fan fei fen fou gai gan gao gei gen gou gua gui gun guo hai han hao hei hen hou hua hui hun huo jai jan jao jei jen jia jie jih jin jiu jou jua jui jun juo jüe jün kai kan kao ken kou kua kui kun kuo lai lan lao lei lia lie lin liu lou lun luo lüe mai man mao mei men mie min miu mou nai nan nao nei nen nie nin niu nou nuo nüe pai pan pao pei pen pie pin pou ran rao ren rou rua rui run ruo sai san sao sen sha she shi shu shü sou sui sun suo tai tan tao tie tou tsa tse tsi tsu tui tun tuo wai wan wei wen yan yao yin you yue yun zai zan zao zei zen zou zui zun zuo bang beng bian biao bing chai chan chao chen chia chie chih chin chiu chou chua chui chun chuo chüe chün dang deng dian diao ding dong duan fang feng gang geng gong guai guan hang heng hong huai huan jang jeng jian jiao jing jong juai juan jüan kang keng kong kuai kuan lang leng lian liao ling long luan mang meng mian miao ming nang neng nian niao ning nong nuan pang peng pian piao ping rang reng rong ruan sang seng shai shan shao shei shen shia shie shih shin shiu shou shua shui shun shuo shüe shün song suan tang teng tian tiao ting tong tsai tsan tsao tsen tsou tsui tsun tsuo tuan wang weng yang ying yong yuan zang zeng zong zuan chang cheng chian chiao ching chong chuai chuan chüan guang huang jiang jiong juang kuang liang niang shang sheng shian shiao shing shuai shuan shüan tsang tseng tsong tsuan chiang chiong chuang shiang shiong shuang'.split(' '));
const RR_PLACE_PARTS = ('bach burg berg dorf hausen heim feld felde stedt stadt kirchen kirch brück brücke büttel wede siel werder wald '+
 'hagen horst rode ingen born brunn hof holz weiler wiese moor see '+
 'fontaine court ville mont champ château pont bois val chêne fort roche rivière sainte saint '+
 'thorpe bourne borne field stoke haven forth worth well marsh minster borough hampton thwaite bridge ridge brook stead hurst combe '+
 'croft bury mere gate holme holm wick cote ford beck wood shaw water hill heath mouth wall hatch vale side wold mill stone '+
 'holt leigh stock porth dale chester cester caster ley ton ham').split(' ');
const RR_PLACE_PREFIX = 'nieder ober unter mittel hohen neu alt groß klein friedrichs marien sachsen hawthorn'.split(' ');
function rrNameLang(w) {
 if (/[éèêàâçôîûëïœ]/.test(w) || /(fontaine|court|ville|mont|champ|château|bois|eau|ière)/.test(w)) return 'fr';
 if (/[äöüß]/.test(w) || /(bach|burg|berg|dorf|hausen|heim|feld|stedt|stadt|kirchen|brück|büttel|wede|siel|werder|wald|nieder|ober|hohen|friedrich|sachsen)/.test(w)) return 'de';
 return 'en';
}
function rrCathSyllables(w) {
 // the fewest-syllable split of a whole word into Cathian Pinyin syllables, or null
 const best = [[]];
 for (let k = 1; k <= w.length; k++) {
  for (let n = Math.max(0, k - 6); n < k; n++) {
   if (best[n] && RR_CATH_SYL.has(w.slice(n, k)) && (!best[k] || best[n].length + 1 < best[k].length)) best[k] = [...best[n], k];
  }
 }
 return best[w.length] && best[w.length].length > 1 ? best[w.length] : null;
}
function rrHyphenPoints(letters) {
 const w = letters.join('').toLowerCase(), n = letters.length, cost = new Array(n + 1).fill(1000);
 const base = letters.map(x => x.normalize('NFD').charAt(0).toLowerCase());
 const pin = rrCathSyllables(w.normalize('NFC'));
 if (pin) { for (const k of pin) if (k >= 2 && k <= n - 2) cost[k] = 0; return cost; }
 const lang = rrNameLang(w);
 const vowel = c => 'aeiouyäöü'.includes(c);
 const keepDe = /^(ch|ck|ph|th|qu|ie|ei|eu|au|ai|ee|oo|aa)$/;
 const keepFr = /^(ch|ph|th|gn|qu|bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|tr|vr|au|ai|ou|oi|eu|ei|ui|ie|ée|ue|oe)$/;
 for (let i = 2; i <= n - 3; i++) {
  const a = base[i - 1], b = base[i], c = base[i + 1] || '', z = base[i - 2];
  const pair = a + b, rest = w.slice(i), head = w.slice(0, i);
  // a short part (ton, ham, ley) counts only at the end of the word: Horton-cote, not Hor-toncote
  if (RR_PLACE_PARTS.some(p => p.length > 3 ? rest.startsWith(p) : rest === p) || RR_PLACE_PREFIX.some(p => head === p)) {
   cost[i] = rest.length <= 3 ? 10 : 0;
   continue;
  }
  if ((lang === 'fr' ? keepFr : keepDe).test(pair) || /^[bcdfgkpt][lr]$/.test(pair) || (z + a === 'sc' && b === 'h') || (a === 's' && b === 'c' && c === 'h' && lang !== 'fr')) continue;
  if (lang === 'fr' && vowel(a) && vowel(b)) continue;
  const cluster = (w.slice(i).match(/^(sch|ch|ck|ph|th)/) || [''])[0];
  if (vowel(a) && !vowel(b) && (vowel(c) || (cluster && vowel(base[i + cluster.length] || '')) || /^[bcdfgkptv][lr]/.test(w.slice(i)) || (lang === 'fr' && keepFr.test(b + c)))) cost[i] = 40;
  else if (!vowel(a) && !vowel(b) && (vowel(c) || cluster || /^[bcdfgkptv][lr]$/.test(b + c) || (lang === 'fr' && keepFr.test(b + c)))) cost[i] = 40;
 }
 return cost;
}

function rrWrapPhoneName(el, mobile) {
 const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
 const parts = [];
 for (let node; (node = walker.nextNode());) {
  if (node.data.trim() && !node.parentElement.closest('svg,[aria-hidden="true"]')) parts.push(node);
 }
 if (parts.length !== 1) return;
 const [node] = parts;
 const previous = rrPhoneNameText.get(node);
 const original = previous?.rendered === node.data ? previous.original : node.data;
 let rendered = original;
 if (mobile) {
  const name = original.trim().replace(/\u00ad/g, '');
  rendered = original.replace(/\u00ad/g, '');
  if (/^\p{L}[\p{L}\p{M}’']+$/u.test(name)) {
   const style = getComputedStyle(node.parentElement);
   const width = el.clientWidth - rrHorizontalSpace(getComputedStyle(el), 'padding');
   const whole = rrTextWidth(name, style);
   if (width > 0 && whole > width + 1) {
    const letters = name.match(/\P{M}\p{M}*/gu);
    let split = 0;
    let score = Infinity;
    const points = rrHyphenPoints(letters);
    for (let i = 2; i <= letters.length - 2; i++) {
     const before = rrTextWidth(letters.slice(0, i).join('') + '-', style);
     const after = rrTextWidth(letters.slice(i).join(''), style);
     const overflow = Math.max(0, before - width) + Math.max(0, after - width);
     if (points[i] >= 1000 && points.some(x => x < 1000)) continue;
     const rank = overflow * 10 + Math.abs(before - after) + points[i];
     if (rank < score) {
      split = i;
      score = rank;
     }
    }
    if (split) {
     const word = letters.slice(0, split).join('') + '\u00ad' + letters.slice(split).join('');
     rendered = rendered.replace(name, word);
    }
   }
  }
  rrPhoneNameText.set(node, {original, rendered});
 } else {
  rrPhoneNameText.delete(node);
 }
 if (node.data !== rendered) node.data = rendered;
}

function rrHyphenateLongWords(root = document) {
 for (const el of root.querySelectorAll(RR_WRAP_SEL)) {
  if (el.matches(RR_PHONE_PLACE_SEL)) {
   // Place names: a single word wider than its box gets one soft hyphen at every width. The browser's
   // hyphens:auto has no dictionary for Radeland names and would break such a word with no hyphen.
   el.classList.toggle('rr-phone-place', rrPhoneNames.matches);
   rrWrapPhoneName(el, true);
   el.classList.remove('rr-hyphen');
   continue;
  }
  el.classList.remove('rr-hyphen');
  if (!el.clientWidth) continue;
  el.classList.add('rr-hyphen-probe');
  const long = el.scrollWidth > el.clientWidth + 1;
  el.classList.remove('rr-hyphen-probe');
  if (long) el.classList.add('rr-hyphen');
 }
}

let rrHyphenFrame = 0;
const rrHyphenSoon = () => {
 cancelAnimationFrame(rrHyphenFrame);
 rrHyphenFrame = requestAnimationFrame(() => {
  rrHyphenateLongWords();
  rrFitStatus(board);
  rrFitStatus(detail);
 });
};
new MutationObserver(records=>{
 // Coach details contain no wrap targets or status tags. Leave the board and calls alone.
 if(records.every(({target})=>(target.nodeType===1?target:target.parentElement)?.closest('.rr-selected-summary')))return;
 rrHyphenSoon();
}).observe(document.body,{childList:true,subtree:true,characterData:true});
addEventListener('resize',rrHyphenSoon);
document.fonts?.ready.then(rrHyphenSoon);
function rrApplyLocale(code){
 rrActiveLocale=code==='fr'?'fr':'en';
 rrRefreshBrand(rrActiveLocale);
 if(rrLocaleObserver)rrLocaleObserver.disconnect();
 rrLocaleTargets.forEach(root=>rrLocalizeSubtree(root,true));
 if(rrLocaleObserver)rrLocaleTargets.forEach(root=>rrLocaleObserver.observe(root,{
  subtree:true,childList:true,characterData:true,attributes:true,
  attributeFilter:['title','aria-label','placeholder']
 }));
}
rrLocaleObserver=new MutationObserver(records=>{
 if(rrActiveLocale!=='fr')return;
 rrLocaleObserver.disconnect();
 for(const mutation of records){
  if(mutation.type==='characterData')rrLocalizeTextNode(mutation.target);
  else if(mutation.type==='attributes')rrLocalizeAttrs(mutation.target);
  else for(const child of mutation.addedNodes)rrLocalizeSubtree(child);
 }
 rrLocaleTargets.forEach(root=>rrLocaleObserver.observe(root,{
  subtree:true,childList:true,characterData:true,attributes:true,
  attributeFilter:['title','aria-label','placeholder']
 }));
});

/* Translation-ready language selection. French remains disabled until the
   full content, dynamic timetables and train details are translated. */
const rrLanguageKey='rr-info-language';
const rrLanguagePicker=document.getElementById('rrLanguagePicker');
const rrLanguageToggle=document.getElementById('rrLanguageToggle');
const rrLanguageMenu=document.getElementById('rrLanguageMenu');
const rrSupportedLanguages=Object.freeze({
 en:{label:'English',ready:true},
 fr:{label:'Français',ready:true}
});
function rrCloseLanguage(){
 rrLanguageMenu.hidden=true;
 rrLanguageToggle.setAttribute('aria-expanded','false');
}
function rrSetLanguage(code,persist=false){
 const chosen=rrSupportedLanguages[code]?.ready?code:'en';
 document.documentElement.lang=chosen;
 document.documentElement.dataset.language=chosen;
  rrApplyLocale(chosen);
 if (W && H && rrCanShowRailRegionNames()) drawMap();
 for(const v of pickerViews.values())v.sync();   // the station boxes show the whole-city choice in the chosen language
 rrLanguageToggle.setAttribute('aria-label','Language: '+rrSupportedLanguages[chosen].label);
 rrLanguageMenu.querySelectorAll('[data-language-choice]').forEach(option=>{
   const locale=option.dataset.languageChoice;
   option.disabled=!rrSupportedLanguages[locale]?.ready;
   option.setAttribute('aria-pressed',String(chosen===locale));
 });
 if(persist){try{localStorage.setItem(rrLanguageKey,chosen)}catch(_){}}
}
rrLanguageToggle.addEventListener('click',()=>{
 rrCloseAppearance();
 const opening=rrLanguageMenu.hidden;
 rrLanguageMenu.hidden=!opening;
 rrLanguageToggle.setAttribute('aria-expanded',String(opening));
});
rrLanguageMenu.querySelectorAll('[data-language-choice]').forEach(button=>{
 button.addEventListener('click',()=>{
  if(button.disabled)return;
  rrSetLanguage(button.dataset.languageChoice,true);
  rrCloseLanguage();
  rrLanguageToggle.focus();
 });
});
document.addEventListener('pointerdown',event=>{
 if(!rrLanguageMenu.hidden&&!rrLanguagePicker.contains(event.target))rrCloseLanguage();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!rrLanguageMenu.hidden){rrCloseLanguage();rrLanguageToggle.focus()}
});
window.addEventListener('storage',event=>{
 if(event.key===rrLanguageKey)rrSetLanguage(event.newValue||'en');
});
let rrInitialLanguage='en';
try{rrInitialLanguage=localStorage.getItem(rrLanguageKey)||'en'}catch(_){}
rrSetLanguage(rrInitialLanguage);


/* Shareable links. The address mirrors what is on screen:
   #departures/<station>, #arrivals/<station>, #station/<station>, #train/<id>/<station>,
   #journey/<from>/<to>/<dep|arr>-<hhmm>[/<journey>]. Opening such a link
   restores that view. */
let rrApplyingHash=false;
const rrMainlineByLink = new Map(TRAINS.filter(train=>train.workingKey).map(train=>[train.workingKey,train.id]));
for (const train of TRAINS) {
 for (const id of train.formerIds || []) {
  rrMainlineByLink.set(id,train.id);
  rrMainlineByLink.set('r-'+id,train.id);
 }
}
const rrLegacyMainlineLinks = new Map(TRAINS.filter(train=>train.legacyNumber).map(train=>[train.legacyNumber,train.workingKey]));
function rrTrainLink(train){return train.workingKey||train.id}
function rrLinkedTrainId(id){
 const former=rrLegacyMainlineLinks.get(id);
 return rrMainlineByLink.get(former??id)??(former||/^[wr]-/.test(id)?null:id);
}
function rrJourneyLink(journey){
 const byId=new Map(journey.legs.map(({train})=>[train.id,rrTrainLink(train)]));
 return journey.key.split('|').map(part=>rrJourneyLinkPart(part,id=>byId.get(id))).join('|');
}
function rrJourneyLinkPart(part,resolve){
 const suffix=part.match(/@-?\d+$/)?.[0]??'';
 const id=suffix?part.slice(0,-suffix.length):part;
 return (resolve(id)??id)+suffix;
}
function rrStateHash(){
 const e=encodeURIComponent;
 if(viewMode==='journeys'&&appliedJourneyQuery){
  const {when:w,stopovers}=appliedJourneyQuery,t=rrMinutesToInput(w.time).replace(':','');
  let h=`#journey/${e(appliedJourneyQuery.from)}/${e(appliedJourneyQuery.to)}/${w.mode==='arrive'?'arr':'dep'}-${t}`;
  if(selectedJourney)h+='/'+e(rrJourneyLink(selectedJourney));
  const options=appliedJourneyQuery.options,filters=new URLSearchParams();
  filters.set('changes',options.maxChanges===Infinity?'any':options.maxChanges);
  if(options.minChange)filters.set('minimum',options.minChange);
  if(options.trainType!=='all')filters.set('trains',options.trainType);
  if(w.date!==rrIsoDate(rrDay(0)))filters.set('date',w.date);
  for(const {station,minutes} of stopovers){
   filters.append('via',station);
   if(minutes||stopovers.length>1)filters.append('stopover',minutes);
  }
  return filters.size?h+'?'+filters:h;
 }
 const sysEl=app.classList.contains('detail-open')&&detail.querySelector('.system-hero'),sys=sysEl&&sysEl.dataset.system;
 if(sys)return `#${sysEl.dataset.type==='Regio'?'regio':'local'}/${e(sys)}${currentStation?'/'+e(currentStation):''}`;
 const route=app.classList.contains('detail-open')&&detail.querySelector('.route-hero')?.dataset.route;
 if(route){
  const [ty,nt,ln]=route.split('|');
  const working=ty==='Regio'?rrWorkingRegioLine(nt,ln):null;
  return `#route/${e(ty)}/${e(nt)}/${e(working?'w-'+working:ln)}${currentStation?'/'+e(currentStation):''}`;
 }
 const info=app.classList.contains('detail-open')&&detail.querySelector('.station-hero')?.dataset.station;
 if(info)return `#station/${e(info)}`;
 if(selectedTrain){
  // The board station may not be on the onward train. Replay only real through links on reload.
  let train=selectedTrain,links=[];
  for(let ret=rrTrainReturn;ret?.previous;ret=ret.parent){
   links.unshift('through='+e(rrTrainLink(train.bus?train.source:train)));
   train=ret.previous;
  }
  if(links.length&&viewMode==='arrivals')links.push('arrivals=1');
  return `#train/${e(rrTrainLink(train))}/${e(currentStation)}`+(links.length?'?'+links.join('&'):'');
 }
 if(!currentStation)return '';   // home has a clean address: the logo link
 return `#${viewMode==='arrivals'?'arrivals':'departures'}/${e(currentStation)}`;
}
function rrSyncHash(){
 if(rrApplyingHash)return;
 const h=rrStateHash();
 if(location.hash!==h)try{history.replaceState(null,'',h||location.pathname+location.search)}catch(_){}
}
const rrFormerLocalLines = {};
// Local networks folded into another (owner 2026-12-14: "Wetherby is Prinsburg's satellite town"): old network, route and train links open the new line
const rrMergedLocalNetworks = {Wetherby:{network:'Prinsburg',code:'SH',into:'PR',lines:{A1:'F1',A:'F1',B1:'G1',B:'G1'}}};
const rrFormerLocalNetworkByCode = {};
const rrLocalRouteSplits = {};
function rrFormerLocalRoute(network,line,station){
 const previous=rrFormerLocalLines[network]?.[line];
 if(previous)return previous;
 const split=rrLocalRouteSplits[network]?.[line];
 if(split&&station){
  const callsAt=match=>TRAINS.some(t=>t.type==='Local'&&t.network===network&&match(t)&&t.route.some(([name])=>name===station));
  if(callsAt(t=>t.line===split)&&!callsAt(t=>rrLocalLetter(t)===line))return split;
 }
 return network===rrReviewNames.city('Havenbolme')?line.replace(/^S4([12])$/,'S1$1'):line;
}
const rrFormerRegioLines = {};
function rrFormerCathiaLine(line,station){
 if(line==='802')return '802';
 if(line!=='801')return null;
 return station&&station!=='Hujen'&&TRAINS.some(t=>t.network==='Cathia'&&t.line===rrPublicRegioLine('Cathia','807')&&t.route.some(r=>r[0]===station))?'807':'801';
}
const rrFormerRegioNetworkByCode = {SY:'Sylvania',SO:'Southern',CE:'Central',MA:'Marenia',NF:'New Frisia',CA:'Cathia'};
const rrRegioCodeByNetwork = Object.fromEntries(Object.entries(rrFormerRegioNetworkByCode).map(([key,value])=>[value,key]));
const rrRegioRouteMoves = {};
function rrRegioRouteMove(network,line,station){
 const move=rrRegioRouteMoves[network]?.[line];
 return move&&(!move.stations||move.stations.includes(station))?move:null;
}
function rrApplyHash(hash=location.hash){   // a hash to apply (the audit passes old links without touching the browser history)
 const [path,search]=hash.replace(/^#/,'').split('?');
 let parts;try{parts=path.split('/').map(decodeURIComponent)}catch(_){return}
 const [kind,...parameters]=parts;if(!kind)return;
 const stationSlots=new Map([['departures',[0]],['arrivals',[0]],['station',[0]],['route',[3]],['local',[1]],['regio',[1]],['train',[1]],['journey',[0,1]]]);
 const formerStationNames=new Map([["Eichenwald an der Hunte","Eichenwald (Hunte)"],["Wildau a.d. Aue","Wildau (Aue)"],["Ahlhausen a.d. Hunte","Ahlhausen (Hunte)"],["Friedrichsfeld a.d. Hunte","Friedrichsfeld (Hunte)"],["Altenwerder a.d. Weide","Altenwerder (Weide)"],["Buchbach a.d. Weide","Buchbach (Weide)"],["Friedrichshude a.d. Weide","Friedrichshude (Weide)"],["Saint-Rémy-au-Breuil","Saint-Rémy-Port"],["Aubremont-Central","Aubremont"],["Binchester Central","Binchester"],["Chatham Central","Chatham"],["Chingyin Central","Fenghua"],["Chungsia Central","Chungsia"],["Ravensford Central","Ravensford"],["Fairden Central","Fairden"],["Greyhope Central","Greyhope"],["Havenbolme Centraal","Havenbolme Hbf"],["Hengchu Central","Hengchu"],["Hiltsbury Central","Hiltsbury"],["Marden Central","Marden"],["Marlbury Central","Marlbury"],["Oakmouth Central","Oakmouth"],["Bayarfort Central","Bayarfort"],["Port-des-Étiers-Central","Sancerre"],["Wetherby Fell Central","Wetherby"],["Sianning Central","Sianning"],["Somerfield Central","Somerfield St John"],["Southend Central","Southend"],["Fusui Central","Fusui"],["Yungang Central","Yungang"],["Huakou","Shaojou"],["Hanbao","Ningguo"],["Tong’ao","Tong’an"],["Shihlong","Shihcheng"],["Chingyin","Fenghua"],["Somerfield","Somerfield St John"],["Wetherby Fell","Wetherby"],["Pont-des-Saules","Saulce"],["Meadhampton","Meadham"],["Churchminster","Amptonside Minster"],["Blankenhausen","Blankhaus"],["Niederfriedrichshude","Niederhude"],["Alt-Tannhof","Tannhof"],["Eastbank Green","Greenbank"],["Sound Quays","Mapleriver Quays"],["Breakwater","Mapleriver Breakwater"],["Cliffminster","Cliffside"],["Longwall Green","Wallgreen"],["Highstow Common","Highstow"],["Courthouse","Mapleriver Courthouse"],["Riverside Quarter","Mapleriver Riverside"],["Elmley Park","Elmley"],["Elmley Heath","Elmheath"],["New Docklands","Mapleriver Docklands"],["Lishan","Peiting Lishan"],["Shelham Green","Shelham"],["Fenholme Falls","Harrowden Fenholme"],["Weaverscroft","Weavers"],["Green Park","Greenpark"],["Spitalfield","Spital"],["Rushgate Corner","Rushgate"],["Sallowleigh","Sallow"],["Fernthwaite","Fernleigh"],["Old Cothorpe","Cothorpe"],["Mont-aux-Roches","Montroche"],["Vauclair-lès-Mance","Vauclair"],["Neuville-en-Forêt","Neuville"],["Saint-Damase-en-Vire","Damase"],["Pont-Rouge","Pontrouge"],["Pointe-des-Saules","Vindelle-Pointe"],["Anguan","Peiting Anguan"],["Donglin","Peiting Donglin"],["Oakborne","Mapleriver Oakborne"],["Saint-Paul-aux-Chênes","Chêneval"],["Le Couvent Vert","Guérières"],["Saint-Julien-du-Parc","Parquel"],["La Mare Haute","Gaillac"],["Sainte-Marie-aux-Fontaines","Clavan"],["Saint-Nicolas-au-Gué","Maurais"],["Les Taillis du Haut","Faveron"],["Le Noyer Bas","Noyer"],["Sainte-Cécile-des-Saules","Sainte-Cécile"],["La Roche Neuve","Roche"],["Saint-Omer-aux-Prés","Clairvaux"],["Sainte-Cécile-sous-le-Mont","Vaumont"],["Saint-Simon-de-la-Vallée","Vauville"],["Le Parc Vert","Hervy"],["La Maison Rousse","Marignon"],["La Gorce Haute","Persières"],["Val-de-la-Côte","Marsac"],["Le Marché Neuf","Marché"],["Saint-Luc-des-Cours","Rougeux"],["Saint-Luc-du-Clos","Frénières"],["Le Frêne Vert","Bérelles"],["Saint-Fiacre-en-Plaine","Vinac"],["La Bruyère Rousse","Bruyère Rousse"],["Sainte-Agathe-du-Lac","Lacelle"],["Saint-Méen-au-Mont","Vignebois"],["La Coudraie Basse","Cugny"],["Le Bocage Blanc","Bocage"],["Tertre-des-Étangs","Étangneuf"],["Les Prés de la Rive","Prés"],["Les Loges de la Côte","Loges"],["Forge-de-la-Roche","Rochette"],["Le Fief Bas","Fief"],["Saint-Vincent-de-la-Fontaine","Fontenay"],["Chapelle-de-la-Prairie","Préal"],["La Hêtraie Verte","Argac"],["Les Pins du Val","Pinay"],["Sainte-Marthe-du-Clos","Clouet"],["Val-en-Plaine","Garenvaux"],["La Violette Basse","Violette"],["Saint-Mathurin-des-Bois","Bosville"],["Sainte-Suzanne-des-Étangs","Sainte-Suzanne"],["La Gravière Neuve","Gravière Neuve"],["Roche-des-Champs","Champaix"],["Les Carrières du Haut","Belley"],["Tertre-au-Gué","Vaudranval"],["Saint-Nicolas-du-Verger","Vernet"],["La Hêtraie Haute","Remigny"],["Saint-Roch-des-Pins","Pinais"],["Pont-de-la-Noë","Noëlle"],["Le Bourg Roux","Fargas"],["Le Pin Haut","Pignac"],["Sainte-Marthe-des-Étangs","Ormey"],["Tertre-du-Pont","Tertrel"],["Upper Greengate","Greengate"],["Great Alderby","Bayarfort Alderby"],["East Ridgewell","Ridgewell"],["La Côte Rousse","Cavas"],["Saint-Denis-au-Gué","Saint-Denis"],["Les Rives de la Côte","Cotay"],["Maison-de-la-Prairie","Prée"],["West Stoneden","Stoneden"],["Sainte-Barbe-des-Bruyères","Chigneau"],["Les Landes du Val","Chignac"],["Saint-Vincent-de-la-Noë","Nouet"],["Saint-André-du-Moulin","Moulines"],["Sainte-Marthe-des-Vignes","Vignol"],["Les Taillis du Val","Tailloux"],["La Hêtraie Neuve","Hêtraie"],["Les Taillis de la Rive","Masat"],["Saint-Vincent-de-la-Lande","Landry"],["Saint-Aubin-du-Verger","Claval"],["Tertre-des-Prés","Préval"],["Les Meules de la Côte","Cotière"],["Roche-en-Plaine","Aubray"],["Saint-Roch-de-la-Lande","Landreau"],["La Grange Neuve","Grange"],["Saint-Simon-du-Pont","Rouxvaux"],["Saint-Rémy-du-Pré","Saint-Rémy"],["Saint-Simon-du-Mont","Morinval"],["Roche-aux-Ormes","Ormette"],["La Saulaie Blanche","Louvemont"],["Croix-de-la-Roche","Dravieu"],["Saint-Mathurin-au-Bois","Remac"],["La Favière Basse","Charmel"],["Grange-des-Saules","Saulois"],["Les Noyers du Bois","Lavac"],["Bourg-de-la-Vallée","Vallon"],["La Saulaie Verte","Saulaie Verte"],["Fontaine-des-Roches","Fontroche"],["Le Ruisseau Haut","Clérymont"],["Saint-Nicolas-des-Saules","Saulnes"],["Les Rosiers de la Côte","Costes"],["Le Vivier Roux","Durais"],["La Marette Neuve","Marelle"],["Chapelle-des-Étangs","Dancac"],["Sainte-Anne-du-Pré","Présilly"],["Bourg-des-Forges","Ferrières"],["Saint-Luc-aux-Ormes","Rémychamp"],["Saint-Brice-au-Mont","Blével"],["Saint-Roch-du-Val","Vaucroix"],["Bourg-de-la-Prairie","Rémycourt"],["Bourg-des-Vignes","Vigneul"],["Saint-Michel-de-la-Roche","Cheviers"],["Saint-Louis-des-Sources","Evance"],["La Noue Verte","Marignay"],["Les Basses du Haut","Fauon"],["Saint-Méen-de-la-Vallée","Crécyvaux"],["Pont-des-Prés","Pradeaux"],["Saint-Éloi-des-Roses","Rozay"],["Sainte-Cécile-du-Gué","Guéroux"],["La Pâture Neuve","Pâture"],["La Côte Neuve","Audès"],["Saint-Méen-au-Pont","Férey"],["Les Chênes du Val","Souan"],["La Coudraie Verte","Draveau"],["Le Vivier Neuf","Viviers"],["Le Lavoir Blanc","Daviers"],["Le Coteau Haut","Hérimont"],["Sainte-Barbe-du-Gué","Silvey"],["Le Lavoir Bas","Ronieu"],["Chapelle-du-Pont","Herbebois"],["Sainte-Hélène-de-la-Motte","Mottay"],["Saint-Méen-de-la-Borne","Bournel"],["Saint-Martin-du-Verger","Vergeret"],["Anse-des-Chênes","Chênel"],["Croix-du-Verger","Vergne"],["Lower Kingby","Kingby"],["Saint-Simon-de-la-Lande","Charnat"],["Saint-Benoît-en-Plaine","Plancy"],["Le Noyer Neuf","Garenval"],["Manoir-des-Étangs","Étangs-du-Manoir"],["Saint-Nicolas-aux-Prés","Saint-Nicolas"],["Saint-Joseph-des-Pins","Maurance"],["Saint-Hubert-de-la-Noë","Salan"],["Pont-du-Bocage","Bocquet"],["Roche-au-Pont","Tournal"],["Fontaine-de-la-Roche","Renanpont"],["Saint-Laurent-des-Sources","Linières"],["Le Bocage Vert","Bertrel"],["Saint-Paul-du-Hameau","Hamelot"],["Saint-Paul-au-Breuil","Brevais"],["Port-de-la-Dune","Dunel"],["Saint-Hubert-de-la-Combe","Comberolles"],["Saint-Hubert-des-Champs","Crécyval"],["Le Bourg Bas","Crécypont"],["Les Pierres du Val","Valmer"],["La Prée Haute","Herbepont"],["Saint-Luc-du-Bocage","Drouy"],["Saint-Fiacre-du-Gué","Tourneux"],["Sainte-Croix-au-Pont","Gassonne"],["Sainte-Croix-du-Val","Croisval"],["Les Tilleuls du Haut","Noriers"],["Hameau-de-la-Garenne","Lucet"],["Saint-Rémy-des-Aulnes","Aunelle"],["La Vigne Rousse","Bussiey"],["Saint-Vincent-sous-le-Bois","Boisseau"],["Saint-Rémy-du-Hameau","Hamon"],["East Highmill","Highmill"],["Chapelle-au-Gué","Villonmont"],["Le Prieuré Roux","Moretieu"],["Saint-Paul-de-la-Combe","Combert"],["La Hêtraie Basse","Ménieu"],["Val-du-Mont","Gonnon"],["Les Bruyères de la Rive","Fresnechamp"],["Sainte-Marthe-aux-Fontaines","Fontvieil"],["Aventhwaite","Rellmouth Aventhwaite"],["Le Four Neuf","Four"],["Manoir-au-Pont","Villoncourt"],["Roche-du-Parc","Moretel"],["Chapelle-des-Vignes","Vigneux"],["Grange-au-Pont","Charmet"],["La Calade Verte","Calade"],["Le Breuil Bas","Breuil"],["Les Coteaux de la Rive","Cléryval"],["Saint-André-du-Tertre","Tertreau"],["Les Prés du Bois","Rivan"],["Le Coteau Roux","Coteau"],["Saint-Laurent-des-Pins","Pinson"],["Les Fossés du Bois","Peras"],["Forge-des-Prés","Forget"],["Saint-Rémy-de-la-Prairie","Fontey"],["La Gravière Rousse","Gravière"],["Saint-Julien-du-Tertre","Brégan"],["Les Sources du Haut","Hautes Sources"],["Saint-Méen-de-la-Motte","Mottier"],["Les Loges du Val","Loinpont"],["Sainte-Marthe-de-la-Prairie","Prailles"],["Saint-Michel-de-la-Borne","Bornet"],["Saint-Denis-au-Breuil","Vallac"],["Saint-Omer-du-Pont","Pontenay"],["Saint-Aubin-au-Clos","Neuvepont"],["Cour-des-Vignes","Vignet"],["Saint-Michel-sous-le-Mont","Solbois"],["Saint-Mathurin-de-la-Vallée","Mathurin"],["La Cadène Basse","Ternel"],["La Maison Verte","Maison"],["Mont-aux-Fontaines","Fontenelle"],["Le Champ Neuf","Champagnac"],["Moulin-de-la-Combe","Combel"],["Tertre-aux-Fontaines","Vignechamp"],["Les Viviers du Bois","Castay"],["Les Granges du Haut","Granges"],["Saint-Roch-de-la-Borne","Bornes"],["Roche-de-la-Garenne","Bessières"],["Le Tertre Blanc","Moreton"],["Tertre-au-Mont","Arlécourt"],["Saint-Louis-au-Pont","Auzon"],["La Hêtraie Rousse","Solpont"],["Sainte-Anne-du-Clos","Fonton"],["Chapelle-du-Pré","Pradoux"],["Tertre-en-Plaine","Plainville"],["Saint-Louis-des-Saules","Saules"],["Saint-Julien-du-Hameau","Saint-Julien"],["Chapelle-aux-Chênes","Ormières"],["Maison-au-Gué","Guérigny"],["Les Mauves du Haut","Casteux"],["La Forêt Basse","Mortey"],["Saint-Fiacre-du-Hameau","Herbecourt"],["Saint-Paul-des-Forges","Ferrigny"],["Prieuré-au-Mont","Montail"],["Moulin-des-Étangs","Estang"],["Saint-Paul-sous-le-Bois","Claveux"],["Saint-Denis-du-Moulin","Rémiers"],["Les Ajoncs du Val","Vaucourt"],["Sainte-Agathe-du-Bourg","Auffray"],["Saint-Brice-de-la-Noë","Noës"],["Sainte-Hélène-du-Hameau","Gailliers"],["Saint-Gilles-du-Clos","Puisey"],["Le Parc Roux","Remet"],["Le Moulin Blanc","Cornecourt"],["Saint-Jean-des-Sources","Saint-Jean"],["Pont-au-Breuil","Breuville"],["Clos-du-Bourg","Clareau"],["Bourg-des-Bois","Bourville"],["Les Prés du Val","Pinac"],["Le Verger Neuf","Verger"],["Le Clos Vert","Orvigny"],["Saint-Gilles-des-Cours","Courson"],["Cour-du-Moulin","Moulot"],["Le Pré Roux","Pré"],["Le Prieuré Vert","Aubérières"],["Saint-Florent-du-Val","Valbrun"],["Mont-des-Champs","Jouanel"],["Saint-Alban-des-Sources","Faural"],["La Poterie Blanche","Bernémont"],["Le Perron Blanc","Landemont"],["Le Pont Roux","Varon"],["Les Pins de la Côte","Pins"],["Forge-de-la-Fontaine","Livance"],["Fontaine-du-Parc","Mauran"],["Le Marché Vert","Givranval"],["Les Vignes du Val","Valençot"],["Mont-sous-le-Bois","Boisard"],["Saint-Julien-du-Moulin","Moulinard"],["Saint-Méen-de-la-Noë","Nouette"],["Saint-Roch-du-Parc","Corbay"],["La Vallée Haute","Vaupré"],["La Favière Haute","Closières"],["Saint-Hilaire-de-la-Lande","Landelle"],["Saint-Étienne-de-la-Borne","Loubigny"],["Saint-Luc-aux-Chênes","Chênois"],["Les Meules du Bois","Férigny"],["Saint-Simon-sous-le-Mont","Cambrieu"],["Les Saules du Bois","Jossanpont"],["La Cadène Haute","Thierret"],["Saint-Fiacre-au-Breuil","Breuillac"],["Roche-de-la-Prairie","Marçac"],["Saint-Rémy-de-la-Côte","Moretey"],["Saint-Joseph-sous-le-Bois","Flavac"],["Les Viviers de la Côte","Jouany"],["Hameau-en-Plaine","Plaines"],["La Prairie Blanche","Prat"],["Saint-Méen-aux-Ormes","Baldrigny"],["Le Colombier Neuf","Bienbois"],["Grange-des-Prés","Louvecourt"],["Saint-Alban-du-Tertre","Tertret"],["Mont-des-Landes","Baudoncourt"],["Le Buisson Blanc","Douel"],["Les Rosiers du Bois","Bertinpont"],["Saint-Louis-du-Bocage","Gouran"],["Forge-du-Val","Vaux"],["Saint-André-des-Bois","Charnal"],["Saint-Benoît-des-Roches","Vallal"],["Le Ruisseau Blanc","Ardan"],["La Grange Haute","Lagance"],["Le Clos Roux","Closeaux"],["Saint-Julien-du-Bourg","Bourguet"],["La Chapelle Rousse","Chapelle"],["Bourg-aux-Prés","Drémigny"],["Sainte-Suzanne-de-la-Roche","Corbigny"],["La Masure Blanche","Cherel"],["Le Plessis Roux","Plessis"],["Cour-de-la-Motte","Villarday"],["Saint-Aubin-de-la-Roche","Gailley"],["Les Chênes de la Rive","Chesnette"],["Fontaine-des-Roses","Rozet"],["La Roseraie Basse","Roseraie Basse"],["Les Grèves de la Côte","Cotel"],["Saint-Florent-du-Bocage","Bochet"],["La Source Rousse","Blaneau"],["Le Couvent Roux","Crépigny"],["Saint-Florent-des-Prés","Savey"],["Lower Cotterbeck","Bayarfort Cotterbeck"],["Little Marshstoke","Marshstoke"],["Lower Stoneholm","Stoneholm"],["Whiteborough","Amptonside Whitbury"],["Richepont-en-Brenne","Brennepont"],["Fleurbois-en-Indre","Fleurbois"],["Sarpont-en-Ourse","Sarpont"],["Villeneuve-en-Orne","Villeneuve"],["Bonange-en-Aure","Bonange"],["Malvillers-en-Brenne","Malvillers"],["Fresnevigne-le-Bas","Basse-Fresnevigne"],["Rougerive-en-Orne","Rougerive"],["Plaineferté-la-Forêt","Plaineferté"],["Les Basses du Bois","Basses du Bois"],["Les Granges du Val","Granges du Val"],["Les Mauves du Bois","Mauves du Bois"],["Les Bruyères","Bruyères Hautes"],["La Forêt Verte","Forêt Verte"],["La Prée Basse","Prée Basse"],["Braucourt-sur-Lisle","Braucourt"],["Les Meules du Haut","Meules-du-Haut"],["La Vallée Basse","Vallée Basse"],["La Côte Verte","Côte Verte"],["Les Chênes du Haut","Hautchêne"],["Dornac-en-Coteaux","Dornac"],["Les Chênes","Chênes"],["Les Clayes du Haut","Clayes du Haut"],["Le Hêtre Bas","Hêtre Bas"],["Le Colombier Haut","Colombier Haut"],["La Grange Verte","Grange Verte"],["Châteauange-en-Mer","Châteauange"],["Les Barres du Haut","Barres du Haut"],["La Fontaine Neuve","Fontaine Neuve"],["Les Saules","Sauleraie"],["Saint-Simon-du-Bourg","Saint-Simon"],["Saint-Julien-au-Mont","Julienmont"],["Les Barres","Barres"],["Saint-Nicolas-au-Mont","Nicolay"],["La Motte Blanche","Motte Blanche"],["Le Ruisseau Vert","Ruisseau Vert"],["Grandville-le-Haut","Haute-Grandville"],["Marville-le-Haut","Haute-Marville"],["Sarnac-en-Indre","Sarnac"],["Le Pré Blanc","Pré Blanc"],["La Cadène Verte","Cadène Verte"],["Les Roches du Bois","Roches-du-Bois"],["Les Roches","Roches Blanches"],["La Combe Rousse","Combe Rousse"],["Havenbolme","Havenbolme Hbf"],["Schwarzfeld am See","Schwarzsee"],["Saint-Aubin-sur-Plaine","Aubin"],["Saint-Roch-en-Orne","Saint-Roch"],["Le Launayeau","Launet"],["Le Saintigny","Saintigny"],["Sainte-Suzanne-du-Pré","Suzanne"],["Saint-Omer-des-Bois","Saint-Omer"],["La Palisse Haute","Palisse Haute"],["Les Vigneerie","Vignerie"],["La Saintans","Saintans"],["L’Aubeans","Aubans"],["La Douceac","Doussac"],["Le Hameau","Hameau"],["La Vigne Haute","Vigne Haute"],["Le Pin","Pin"],["La Grandignac","Grandillac"],["La Lormignac","Lormontel"],["Les Champs du Val","Champs-du-Val"],["La Prairie Rousse","Prairie Rousse"],["Les Mousseaux","Mousselles"],["La Courcyonne","Courçon"],["Le Hautac","Hautac"],["Les Fontouze","Fontourel"],["La Mare","Mare"],["Le Clairigny","Clairvalon"],["Les Bruneille","Bruneil"],["Le Frêne","Frêne"],["Les Hautes Dunes","Hautes Dunes"],["Le Monterie","Monterie"],["Les Petitec","Petitval"],["La Mousseelle","Mousselière"],["Le Champ Roux","Champ Roux"],["L’Ormeelle","Ormelle"],["La Vieilleonne","Vielmont"],["La Favière","Favière"],["La Gravière Basse","Gravière Basse"],["Le Roserie","Roseraine"],["Les Clairaux","Clairchâtel"],["Le Hameau Vert","Hameau Vert"],["Le Launayans","Launans"],["Le Montille","Montillon"],["Pont des Saules","Saulce"],["Cap du Moulin","Cap-du-Moulin"],["Pont des Érables","Pont-des-Érables"],["Rivière aux Roches","Rivière-aux-Roches"],["Mont aux Roches","Montroche"],["Pointe des Saules","Vindelle-Pointe"],["Plainesault Centre","Plainesault-Centre"],["Ribeauvillé Faubourg","Ribeauvillé-Faubourg"],["Saint-Félix Centre","Saint-Félix-Centre"],["Lac des Prés","Lac-des-Prés"],["Cap aux Roches","Cap-aux-Roches"],["Gué aux Outardes","Gué-aux-Outardes"],["Cap aux Hérons","Cap-aux-Hérons"],["Grosvoisin Centre","Grosvoisin-Centre"],["Pont aux Pins","Pont-aux-Pins"],["Pointe des Érables","Pointe-des-Érables"],["Cap des Érables","Cap-des-Érables"],["Mont des Prés","Mont-des-Prés"],["Pont aux Hérons","Pont-aux-Hérons"],["Gué des Saules","Gué-des-Saules"],["Port aux Hérons","Port-aux-Hérons"],["Neufpont Centre","Neufpont-Centre"],["Pont des Cèdres","Pont-des-Cèdres"],["Saint-Paul aux Chênes","Chêneval"],["Saint-Julien du Parc","Parquel"],["Sainte-Marie aux Fontaines","Clavan"],["Saint-Nicolas au Gué","Maurais"],["Sainte-Cécile des Saules","Sainte-Cécile"],["Saint-Omer aux Prés","Clairvaux"],["Sainte-Cécile sous le Mont","Vaumont"],["Saint-Simon de la Vallée","Vauville"],["Val de la Côte","Marsac"],["Saint-Luc des Cours","Rougeux"],["Saint-Luc du Clos","Frénières"],["Hameau du Tertre","Hameau-du-Tertre"],["Sainte-Agathe du Lac","Lacelle"],["Saint-Méen au Mont","Vignebois"],["Tertre des Étangs","Étangneuf"],["Forge de la Roche","Rochette"],["Saint-Vincent de la Fontaine","Fontenay"],["Chapelle de la Prairie","Préal"],["Sainte-Marthe du Clos","Clouet"],["Saint-Mathurin des Bois","Bosville"],["Sainte-Suzanne des Étangs","Sainte-Suzanne"],["Roche des Champs","Champaix"],["Tertre au Gué","Vaudranval"],["Saint-Nicolas du Verger","Vernet"],["Saint-Roch des Pins","Pinais"],["Saint-Alban du Gué","Saint-Alban-du-Gué"],["Pont de la Noë","Noëlle"],["Sainte-Marthe des Étangs","Ormey"],["Tertre du Pont","Tertrel"],["Saint-Denis au Gué","Saint-Denis"],["Saint-Julien au Mont","Julienmont"],["Maison de la Prairie","Prée"],["Sainte-Barbe des Bruyères","Chigneau"],["Sainte-Croix au Bois","Sainte-Croix-au-Bois"],["Saint-Vincent de la Noë","Nouet"],["Saint-André du Moulin","Moulines"],["Sainte-Marthe des Vignes","Vignol"],["Saint-Rémy au Breuil","Saint-Rémy-au-Breuil"],["Saint-Vincent de la Lande","Landry"],["Saint-Aubin du Verger","Claval"],["Tertre des Prés","Préval"],["Saint-Roch de la Lande","Landreau"],["Saint-Simon du Pont","Rouxvaux"],["Saint-Rémy du Pré","Saint-Rémy"],["Saint-Simon du Mont","Morinval"],["Roche aux Ormes","Ormette"],["Croix de la Roche","Dravieu"],["Saint-Mathurin au Bois","Remac"],["Grange des Saules","Saulois"],["Saint-Gilles du Parc","Saint-Gilles-du-Parc"],["Bourg de la Vallée","Vallon"],["Fontaine des Roches","Fontroche"],["Saint-Nicolas des Saules","Saulnes"],["Chapelle des Étangs","Dancac"],["Saint-Jean au Clos","Saint-Jean-au-Clos"],["Sainte-Anne du Pré","Présilly"],["Bourg des Forges","Ferrières"],["Saint-Luc aux Ormes","Rémychamp"],["Saint-Brice au Mont","Blével"],["Saint-Roch du Val","Vaucroix"],["Bourg de la Prairie","Rémycourt"],["Bourg des Vignes","Vigneul"],["Saint-Michel de la Roche","Cheviers"],["Saint-Louis des Sources","Evance"],["Saint-Méen de la Vallée","Crécyvaux"],["Pont des Prés","Pradeaux"],["Grand Rosans","Grand-Rosans"],["Saint-Éloi des Roses","Rozay"],["Sainte-Cécile du Gué","Guéroux"],["Saint-Méen au Pont","Férey"],["Sainte-Barbe du Gué","Silvey"],["Chapelle du Pont","Herbebois"],["Sainte-Hélène de la Motte","Mottay"],["Saint-Méen de la Borne","Bournel"],["Saint-Martin du Verger","Vergeret"],["Anse des Chênes","Chênel"],["Croix du Verger","Vergne"],["Saint-Simon de la Lande","Charnat"],["Manoir des Étangs","Étangs-du-Manoir"],["Saint-Nicolas aux Prés","Saint-Nicolas"],["Saint-Joseph des Pins","Maurance"],["Saint-Hubert de la Noë","Salan"],["Pont du Bocage","Bocquet"],["Roche au Pont","Tournal"],["Saint-Simon du Bourg","Saint-Simon"],["Fontaine de la Roche","Renanpont"],["Saint-Laurent des Sources","Linières"],["Saint-Paul du Hameau","Hamelot"],["Saint-Paul au Breuil","Brevais"],["Port de la Dune","Dunel"],["Saint-Hubert de la Combe","Comberolles"],["Saint-Hubert des Champs","Crécyval"],["Saint-Louis du Mont","Saint-Louis-du-Mont"],["Saint-Luc du Bocage","Drouy"],["Saint-Fiacre du Gué","Tourneux"],["Sainte-Croix au Pont","Gassonne"],["Sainte-Croix du Val","Croisval"],["Hameau de la Garenne","Lucet"],["Saint-Rémy des Aulnes","Aunelle"],["Saint-Vincent sous le Bois","Boisseau"],["Saint-Rémy du Hameau","Hamon"],["Chapelle au Gué","Villonmont"],["Saint-Paul de la Combe","Combert"],["Val du Mont","Gonnon"],["Sainte-Marthe aux Fontaines","Fontvieil"],["Manoir au Pont","Villoncourt"],["Roche du Parc","Moretel"],["Chapelle des Vignes","Vigneux"],["Grange au Pont","Charmet"],["Saint-André du Tertre","Tertreau"],["Saint-Laurent des Pins","Pinson"],["Cour du Tertre","Cour-du-Tertre"],["Forge des Prés","Forget"],["Petit Fontac","Petit-Fontac"],["Saint-Rémy de la Prairie","Fontey"],["Saint-Julien du Tertre","Brégan"],["Saint-Méen de la Motte","Mottier"],["Sainte-Marthe de la Prairie","Prailles"],["Saint-Michel de la Borne","Bornet"],["Saint-Denis au Breuil","Vallac"],["Saint-Omer du Pont","Pontenay"],["Saint-Aubin au Clos","Neuvepont"],["Cour des Vignes","Vignet"],["Saint-Michel sous le Mont","Solbois"],["Saint-Mathurin de la Vallée","Mathurin"],["Saint-Denis du Val","Saint-Denis-du-Val"],["Mont aux Fontaines","Fontenelle"],["Moulin de la Combe","Combel"],["Tertre aux Fontaines","Vignechamp"],["Saint-Roch de la Borne","Bornes"],["Saint-Nicolas au Mont","Nicolay"],["Roche de la Garenne","Bessières"],["Tertre au Mont","Arlécourt"],["Saint-Louis au Pont","Auzon"],["Sainte-Anne du Clos","Fonton"],["Chapelle du Pré","Pradoux"],["Saint-Louis des Saules","Saules"],["Saint-Julien du Hameau","Saint-Julien"],["Chapelle aux Chênes","Ormières"],["Maison au Gué","Guérigny"],["Saint-Fiacre du Hameau","Herbecourt"],["Saint-Paul des Forges","Ferrigny"],["Prieuré au Mont","Montail"],["Moulin des Étangs","Estang"],["Saint-Paul sous le Bois","Claveux"],["Saint-Denis du Moulin","Rémiers"],["Sainte-Agathe du Bourg","Auffray"],["Saint-Brice de la Noë","Noës"],["Sainte-Hélène du Hameau","Gailliers"],["Saint-Gilles du Clos","Puisey"],["Saint-Jean des Sources","Saint-Jean"],["Pont au Breuil","Breuville"],["Grand Petitac","Grand-Petitac"],["Clos du Bourg","Clareau"],["Bourg des Bois","Bourville"],["Petit Saveau","Petit-Saveau"],["Saint-Gilles des Cours","Courson"],["Cour du Moulin","Moulot"],["Grand Riveelle","Grand-Riveelle"],["Saint-Florent du Val","Valbrun"],["Mont des Champs","Jouanel"],["Saint-Alban des Sources","Faural"],["Forge de la Fontaine","Livance"],["Fontaine du Parc","Mauran"],["Mont sous le Bois","Boisard"],["Saint-Julien du Moulin","Moulinard"],["Saint-Méen de la Noë","Nouette"],["Saint-André du Hameau","Saint-André-du-Hameau"],["Saint-Roch du Parc","Corbay"],["Petit Vauy","Petit-Vauy"],["Grand Courcyec","Grand-Courcyec"],["Petit Lormaine","Petit-Lormaine"],["Grand Lormonne","Grand-Lormonne"],["Petit Saverie","Petit-Saverie"],["Petit Fleury","Petit-Fleury"],["Petit Grandy","Petit-Grandy"],["Grand Vauans","Grand-Vauans"],["Saint-Hilaire de la Lande","Landelle"],["Saint-Étienne de la Borne","Loubigny"],["Saint-Luc aux Chênes","Chênois"],["Saint-Simon sous le Mont","Cambrieu"],["Saint-Fiacre au Breuil","Breuillac"],["Roche de la Prairie","Marçac"],["Saint-Rémy de la Côte","Moretey"],["Saint-Joseph sous le Bois","Flavac"],["Petit Petity","Petit-Petity"],["Petit Vieilleac","Petit-Vieilleac"],["Saint-Méen aux Ormes","Baldrigny"],["Saint-Aubin au Breuil","Saint-Aubin-au-Breuil"],["Grange des Prés","Louvecourt"],["Petit Rosans","Petit-Rosans"],["Saint-Alban du Tertre","Tertret"],["Mont des Landes","Baudoncourt"],["Saint-Louis du Bocage","Gouran"],["Forge du Val","Vaux"],["Saint-André des Bois","Charnal"],["Saint-Benoît des Roches","Vallal"],["Chapelle au Mont","Chapelle-au-Mont"],["Saint-Julien du Bourg","Bourguet"],["Bourg aux Prés","Drémigny"],["Sainte-Suzanne de la Roche","Corbigny"],["Cour de la Motte","Villarday"],["Saint-Aubin de la Roche","Gailley"],["Fontaine des Roses","Rozet"],["Saint-Florent du Bocage","Bochet"],["Saint-Florent des Prés","Savey"],["Grand Fontelle","Grand-Fontelle"],["Petit Sauleans","Petit-Sauleans"],["Les Étangs","Étangs-du-Manoir"],["Le Noyer","Noyer"],["La Roche","Roche"],["La Maison","Maison"],["Le Verger","Verger"],["La Calade","Calade"],["Le Pré","Pré"],["La Chapelle","Chapelle"],["Le Plessis","Plessis"],["Le Marché","Marché"],["La Roseraie","Roseraie Basse"],["Les Pins","Pins"],["La Bruyère","Bruyère Rousse"],["La Saulaie","Saulaie Verte"],["Le Bocage","Bocage"],["Les Prés","Prés"],["Les Loges","Loges"],["La Pâture","Pâture"],["Le Fief","Fief"],["Les Granges","Granges"],["La Grange","Grange"],["Les Sources","Hautes Sources"],["La Violette","Violette"],["Le Coteau","Coteau"],["La Gravière","Gravière Neuve"],["La Hêtraie","Hêtraie"],["Le Four","Four"],["Windale Vindelle","Vindelle-Central"],["Havenbolme Auenfels","Auenfels"],["Havenbolme Schönfurt","Schönfurt"],["Havenbolme Ahlbrück","Ahlbrück"],["Havenbolme Blankenhausen","Blankhaus"],["Havenbolme Niederfriedrichshude","Niederhude"],["Havenbolme Hagenhude","Hagenhude"],["Havenbolme Brandtal","Brandtal"],["Havenbolme Alt-Tannhof","Tannhof"],["Havenbolme Königleben","Königleben"],["Windale Longignac","Longignac"],["Windale Richepont","Richepont"],["Windale Montroche","Montroche"],["Windale Vauclair","Vauclair"],["Windale Rochebois","Rochebois"],["Windale Neuville","Neuville"],["Windale Saint-Damase","Damase"],["Windale Richeroche","Richeroche"],["Windale Pont-Rouge","Pontrouge"],["Windale Dorières","Dorières"],["Windale Bellemont","Bellemont"],["Windale Bonville","Bonville"],["Windale La Pointe","Vindelle-Pointe"],["Amptonside Meadhampton","Meadham"],["Amptonside Churchminster","Amptonside Minster"],["Havenbolme-Blankenhausen","Blankhaus"],["Havenbolme-Niederfriedrichshude","Niederhude"],["Havenbolme-Alt-Tannhof","Tannhof"],["Mapleriver Eastbank Green","Greenbank"],["Mapleriver Sound Quays","Mapleriver Quays"],["Mapleriver Cliffminster","Cliffside"],["Mapleriver Longwall Green","Wallgreen"],["Mapleriver Highstow Common","Highstow"],["Mapleriver Riverside Quarter","Mapleriver Riverside"],["Mapleriver Elmley Park","Elmley"],["Mapleriver Elmley Heath","Elmheath"],["Mapleriver New Docklands","Mapleriver Docklands"],["Prinsburg Shelham Green","Shelham"],["Harrowden Fenholme Falls","Harrowden Fenholme"],["Prinsburg Weaverscroft","Weavers"],["Prinsburg Green Park","Greenpark"],["Somerfield Spitalfield","Spital"],["Somerfield Rushgate Corner","Rushgate"],["Somerfield Sallowleigh","Sallow"],["Somerfield Fernthwaite","Fernleigh"],["Somerfield Old Cothorpe","Cothorpe"],["Vindelle-Saint-Damase","Damase"],["Vindelle-Pont-Rouge","Pontrouge"],["Bayarfort Upper Greengate","Greengate"],["Bayarfort Great Alderby","Bayarfort Alderby"],["Bayarfort East Ridgewell","Ridgewell"],["Bayarfort West Stoneden","Stoneden"],["Bayarfort Lower Kingby","Kingby"],["Bayarfort East Highmill","Highmill"],["Bayarfort Lower Cotterbeck","Bayarfort Cotterbeck"],["Bayarfort Little Marshstoke","Marshstoke"],["Bayarfort Lower Stoneholm","Stoneholm"],["Amptonside Whiteborough","Amptonside Whitbury"],["Chênes du Haut","Hautchêne"],["Champs du Val","Champs-du-Val"],["Meules du Haut","Meules-du-Haut"],["Roches du Bois","Roches-du-Bois"],["Étangs du Manoir","Étangs-du-Manoir"],["Mapleriver Westgate","Westgate"],["Mapleriver Churchfield","Churchfield"],["Mapleriver Greenbank","Greenbank"],["Peiting Chingma","Chingma"],["Peiting Meijing","Meijing"],["Amptonside Rockbridge","Rockbridge"],["Amptonside Leewell","Leewell"],["Amptonside Wolfcote","Wolfcote"],["Amptonside Welstow","Welstow"],["Amptonside Flaxwood","Flaxwood"],["Amptonside Deanside","Deanside"],["Amptonside Fordridge","Fordridge"],["Amptonside Fenwell","Fenwell"],["Amptonside Dunbeck","Dunbeck"],["Amptonside Meadham","Meadham"],["Amptonside Kenton","Kenton"],["Amptonside Stancote","Stancote"],["Amptonside Brookwick","Brookwick"],["Amptonside Linwood","Linwood"],["Amptonside Falcombe","Falcombe"],["Amptonside Eastcote","Eastcote"],["Chungsia Fangbao","Fangbao"],["Havenbolme-Auenfels","Auenfels"],["Havenbolme-Schönfurt","Schönfurt"],["Havenbolme-Ahlbrück","Ahlbrück"],["Havenbolme-Blankhaus","Blankhaus"],["Havenbolme-Niederhude","Niederhude"],["Havenbolme-Hagenhude","Hagenhude"],["Havenbolme-Brandtal","Brandtal"],["Havenbolme-Tannhof","Tannhof"],["Havenbolme-Königleben","Königleben"],["Hiltsbury Marshden","Marshden"],["Hiltsbury Millfield","Millfield"],["Hiltsbury Corvencombe","Corvencombe"],["Hiltsbury Crowden","Crowden"],["Hiltsbury Ivyholt","Ivyholt"],["Hiltsbury Flintton","Flintton"],["Hiltsbury Goldlow","Goldlow"],["Hiltsbury Wychley","Wychley"],["Hiltsbury Abbotsdale","Abbotsdale"],["Hiltsbury Maplehill","Maplehill"],["Hiltsbury Wrenborough","Wrenborough"],["Hiltsbury Sheafhurst","Sheafhurst"],["Hiltsbury Rillfield","Rillfield"],["Hiltsbury Southforth","Southforth"],["Hiltsbury Norstead","Norstead"],["Hiltsbury Denthorpe","Denthorpe"],["Hiltsbury Lavmouth","Lavmouth"],["Hiltsbury Halworth","Halworth"],["Hiltsbury Limeside","Limeside"],["Hiltsbury Ploverstoke","Ploverstoke"],["Mapleriver Yewcote","Yewcote"],["Mapleriver Cliffside","Cliffside"],["Mapleriver Kellow","Kellow"],["Mapleriver Magdalen","Magdalen"],["Mapleriver Sainsbury","Sainsbury"],["Mapleriver Elmley","Elmley"],["Mapleriver Elmheath","Elmheath"],["Mapleriver Heathbrook","Heathbrook"],["Mapleriver Waterby","Waterby"],["Mapleriver Highstow","Highstow"],["Mapleriver Longwall","Longwall"],["Mapleriver Cresstow","Cresstow"],["Mapleriver Eastbank","Eastbank"],["Peiting Yuekou","Yuekou"],["Peiting Shichi","Shichi"],["Peiting Gongchen","Gongchen"],["Peiting Hongwan","Hongwan"],["Peiting Kangpo","Kangpo"],["Peiting Shinhua","Shinhua"],["Peiting Chinpu","Chinpu"],["Peiting Tongwei","Tongwei"],["Peiting Beiyuan","Beiyuan"],["Peiting Jiantan","Jiantan"],["Peiting Jihcheng","Jihcheng"],["Peiting Wenan","Wenan"],["Peiting Wanshou","Wanshou"],["Peiting Dingshan","Dingshan"],["Peiting Huayan","Huayan"],["Peiting Judian","Judian"],["Peiting Shinguo","Shinguo"],["Peiting Linggu","Linggu"],["Peiting Liushu","Liushu"],["Peiting Jingyin","Jingyin"],["Peiting Guangtou","Guangtou"],["Peiting Huangyun","Huangyun"],["Peiting Jinmen","Jinmen"],["Peiting Guo’an","Guo’an"],["Peiting Heping","Heping"],["Peiting Tiecha","Tiecha"],["Peiting Meiguan","Meiguan"],["Peiting Hengba","Hengba"],["Peiting Nantang","Nantang"],["Peiting Shinglong","Shinglong"],["Peiting Songfeng","Songfeng"],["Bayarfort Threeshaw","Threeshaw"],["Bayarfort Marshstoke","Marshstoke"],["Bayarfort Moorden","Moorden"],["Bayarfort Greengate","Greengate"],["Bayarfort Stratwall","Stratwall"],["Bayarfort Timberworth","Timberworth"],["Bayarfort Deepbeck","Deepbeck"],["Bayarfort Kingby","Kingby"],["Bayarfort Highmill","Highmill"],["Bayarfort Pearhill","Pearhill"],["Bayarfort Timberhill","Timberhill"],["Bayarfort Moorstead","Moorstead"],["Bayarfort Southvale","Southvale"],["Bayarfort Ridgewell","Ridgewell"],["Bayarfort Stoneden","Stoneden"],["Bayarfort Stoneholm","Stoneholm"],["Prinsburg Penwick","Penwick"],["Prinsburg Willowmead","Willowmead"],["Prinsburg Baltimore","Baltimore"],["Prinsburg Abbotsford","Abbotsford"],["Prinsburg Amberby","Amberby"],["Prinsburg Shelham","Shelham"],["Prinsburg Poplarworth","Poplarworth"],["Prinsburg Ryehurst","Ryehurst"],["Sianning Linshan","Linshan"],["Sianning Chudian","Chudian"],["Sianning Fenggang","Fenggang"],["Sianning Danyun","Danyun"],["Somerfield Spital","Spital"],["Somerfield Cothorpe","Cothorpe"],["Somerfield Stoneham","Stoneham"],["Somerfield Rushgate","Rushgate"],["Somerfield Foxdon","Foxdon"],["Somerfield Sudmere","Sudmere"],["Somerfield Sallow","Sallow"],["Somerfield Elmford","Elmford"],["Somerfield Goldshaw","Goldshaw"],["Somerfield Fernleigh","Fernleigh"],["Vindelle-Vauclair","Vauclair"],["Vindelle-Rochebois","Rochebois"],["Vindelle-Neuville","Neuville"],["Vindelle-Damase","Damase"],["Vindelle-Richeroche","Richeroche"],["Vindelle-Pontrouge","Pontrouge"],["Vindelle-Montroche","Montroche"],["Vindelle-Richepont","Richepont"],["Vindelle-Longignac","Longignac"],["Vindelle-Bonville","Bonville"],["Vindelle-Dorières","Dorières"],["Vindelle-Bellemont","Bellemont"],["Yenchia Jaolong","Jaolong"],["Yenchia Kanglin","Kanglin"],["Yenchia Yuetang","Yuetang"],["Yenchia Runlong","Runlong"],["Yenchia Shingjen","Shingjen"],["Mapleriver Redshaw","Redshaw"],["Mapleriver Barkridge","Barkridge"],["Mapleriver Langcote","Langcote"],["Prinsburg Heathwood","Heathwood"],["Prinsburg Marlborough","Marlborough"],["Prinsburg Bramden","Bramden"],["Prinsburg Weavers","Weavers"],["Prinsburg Westminster","Westminster"],["Prinsburg Friththorpe","Friththorpe"],["Prinsburg Sumwell","Sumwell"],["Prinsburg Greenpark","Greenpark"],["Mapleriver Crowbury","Crowbury"],["Mapleriver Oldwick","Oldwick"],["Peiting Yunchang","Yunchang"],["Prinsburg Harden","Harden"],["Peiting Guanghua","Guanghua"],["Peiting Shialin","Shialin"],["Prinsburg Blythampton","Blythampton"],["Mapleriver Wellbrook","Wellbrook"],["Mapleriver Arsenal","Arsenal"],["Mapleriver Moorton","Moorton"],["Mapleriver Leewood","Leewood"],["Mapleriver Amberwall","Amberwall"],["Mapleriver Chalwick","Chalwick"],["Mapleriver Wallgreen","Wallgreen"],["Peiting Zishia","Zishia"],["Peiting Tsangtai","Tsangtai"],["Mapleriver Farnholm","Farnholm"],["Mapleriver Crakegate","Crakegate"],["Mapleriver Lowgate","Lowgate"],["Hengchu Fucheng","Fucheng"],["Mapleriver Pennstead","Pennstead"],["Binchester Leamend","Leamend"],["Somerfield Eavesborne","Eavesborne"],["Cranford Daleham","Daleham"],["Cranford Denley","Denley"],["Peiting Danchang","Danchang"],["Yenchia Hongyun","Hongyun"],["Yenchia Taoning","Taoning"],["Hengchu Yingjingtsun","Yingjingtsun"],["Peiting Shiping","Shiping"],["Crowdon","Bergwich"],["Niederneuwerder","Kingworth South"],["Willowlow","Reeding"],["Nouvelle-Touraine","Wrenley (Marenia)"],["Boisois","Moorstoke South"],["Port-des-Étiers","Sancerre"],["Port-des-Étiers (any station)","Sancerre (any station)"],["Yenchia Central","Yenchia Main"]]);
 for(const [old,label] of formerStationNames)formerStationNames.set(old,rrReviewNames.station(label));
 for(const [old,label] of rrReviewNames.names)formerStationNames.set(old,label);
 for(const [old,label] of rrReviewNames.cities)formerStationNames.set(old+' (any station)',label+' (any station)');
 formerStationNames.set('Windale (any station)','Vindelle (any station)');
 formerStationNames.set('Windale','Vindelle-Central');
 // stations a release retires (R40: 24 Mapleriver Local stops): an old link opens the station whose calls they now get
 for(const [old,now] of Object.entries(RR_RETIRED_STATIONS))formerStationNames.set(old,now);
 const cityAliases=new Map([["Port-des-Étiers", "Sancerre"]]);
 if(kind==='local')parameters[0]=cityAliases.get(parameters[0])??parameters[0];
 if(kind==='route'&&parameters[0]==='Local')parameters[1]=cityAliases.get(parameters[1])??parameters[1];
 if(kind==='local'&&parameters[0]==='Windale')parameters[0]='Vindelle';
 if(kind==='local'){const merged=rrMergedLocalNetworks[parameters[0]==='Wetherby Fell'?'Wetherby':parameters[0]];if(merged)parameters[0]=rrReviewNames.city(merged.network)}
 if(kind==='route'&&parameters[0]==='Local'&&parameters[1]==='Windale')parameters[1]='Vindelle';
 if(kind==='route'&&parameters[0]==='Local')parameters[1]=rrReviewNames.city(parameters[1]==='Wetherby Fell'?'Wetherby':parameters[1]);
 if(kind==='route'&&parameters[0]==='Local'){const merged=rrMergedLocalNetworks[parameters[1]];if(merged){parameters[2]=merged.lines[parameters[2]]??parameters[2];parameters[1]=rrReviewNames.city(merged.network)}}
 for(const slot of stationSlots.get(kind)||[])parameters[slot]=formerStationNames.get(parameters[slot])??parameters[slot];
 // Resolve bookmarked city searches to the named principal station before displaying the form.
 if(kind==='journey')for(const i of [0,1])parameters[i]=rrLegacyCityStation.get(parameters[i])??parameters[i];
 const [a,b,c,d]=parameters;
 rrApplyingHash=true;
 try{
  if((kind==='departures'||kind==='arrivals')&&S.has(a)){viewMode=kind;setCurrentStation(a)}
  else if(kind==='route'&&a&&b&&c){
   if(d&&S.has(d)){viewMode='departures';setCurrentStation(d)}
   if(a==='Local'&&b==='Hiltshire'&&c==='M3'){
    fillRouteInfo('Regio','Central',rrPublicRegioLine('Central','325'),d||currentStation);
    return;
   }
   if(a==='Regio'&&/^w-\d+$/.test(c)){
    const working=c.slice(2),active=rrPublicRegioLines.get(rrRegioLineKey(b,working));
    const replacement=rrFormerRegioLines[b]?.[working]??working;
    fillRouteInfo(a,b,active??rrPublicRegioLine(b,replacement),d||currentStation);
    return;
   }
   let line=c;
   if(a==='Local')line=rrFormerLocalRoute(b,c,d);
   if(a==='Regio'&&b==='Central'&&rrFormerCathiaLine(c,d)){fillRouteInfo(a,'Cathia',rrPublicRegioLine('Cathia',rrFormerCathiaLine(c,d)),d||currentStation);return}
   const move=a==='Regio'&&rrRegioRouteMove(b,c,d);
   const network=move?.network??b;
   if(a==='Regio')line=rrPublicRegioLine(network,move?.line??rrFormerRegioLines[b]?.[c]??c);
   fillRouteInfo(a,network,line,d||currentStation)
  }
  else if(kind==='local'&&TRAINS.some(t=>t.type==='Local'&&t.network===a)){if(b&&S.has(b)){viewMode='departures';setCurrentStation(b)}fillLocalSystem(a,b||currentStation,'Local')}
   else if(kind==='regio'&&b&&S.has(b)){viewMode='departures';setCurrentStation(b);fillStationInfo(b)}   // old Regio network links open the station
  else if(kind==='station'&&S.has(a)){viewMode='departures';setCurrentStation(a);fillStationInfo(a)}
  else if(kind==='train'){
   const id=a?.replace(/^S4([12])(?=·HB-)/,'S1$1');
   const formerGorseby=id?.match(/^M3·HI-([12])(\d{2})(\d{2})(?:-.*)?$/);
   if(formerGorseby){
    const [,direction,hour,minute]=formerGorseby;
    const replacement=TRAINS.find(t=>t.type==='Regio'&&t.network==='Central'&&t.line===rrPublicRegioLine('Central','325')&&
       t.dir===Number(direction)&&t.route[0][1]===hour+':'+minute);
    if(!replacement||!rrOpenTrainAt(replacement.id,b))fillRouteInfo('Regio','Central',rrPublicRegioLine('Central','325'),b);
    return;
   }
   if(id?.startsWith('J·PE-1')){
    const moved='N'+id.slice(1);
    if(TRAINS.some(t=>t.id===moved)&&(!TRAINS.some(t=>t.id===id)||rrFormerLocalRoute('Peiting','J',b)==='N')){
     if(!rrOpenTrainAt(moved,b))fillRouteInfo('Local','Peiting','L',b);
     return;
    }
   }
   const previous=id?.match(/^([A-Z]\d+)·([A-Z]{2})-/);
   const merged=previous&&Object.values(rrMergedLocalNetworks).find(m=>m.code===previous[2]);
   if(merged){
    const line=merged.lines[previous[1]]??previous[1],network=rrReviewNames.city(merged.network);
    if(!rrOpenTrainAt(line+'·'+merged.into+id.slice(previous[1].length+3),b))fillRouteInfo('Local',network,line,b);
    return;
   }
   const network=previous&&rrFormerLocalNetworkByCode[previous[2]];
   const line=network&&rrFormerLocalLines[network]?.[previous[1]];
   if(line){
    const replacement=line+id.slice(previous[1].length);
    if(!rrOpenTrainAt(replacement,b))fillRouteInfo('Local',network,line,b);
   }else{
    const formerId=id?.startsWith('r-')&&!rrLinkedTrainId(id)?id.slice(2):id;
    const formerRegio=formerId?.match(/^(RS|RX) (\d+)·(SY|SO|CE|MA|NF|CA)-/);
    const formerNetwork=formerRegio&&rrFormerRegioNetworkByCode[formerRegio[3]];
    const move=formerNetwork&&rrRegioRouteMove(formerNetwork,formerRegio[2],b);
    if(move){
     const candidate=formerRegio[1]+' '+move.line+'·'+rrRegioCodeByNetwork[move.network]+'-'+formerId.slice(formerRegio[0].length);
     if(move.stations||!rrOpenTrainAt(candidate,b))fillRouteInfo('Regio',move.network,rrPublicRegioLine(move.network,move.line),b||currentStation);
     return;
    }
    const regionalLine=formerNetwork&&(rrFormerRegioLines[formerNetwork]?.[formerRegio[2]]
      ??(formerNetwork==='Southern'&&formerRegio[1]==='RS'&&formerRegio[2]==='17'?'15':null));
    const cathiaLine=formerNetwork==='Central'&&rrFormerCathiaLine(formerRegio[2],b);
    if(cathiaLine)fillRouteInfo('Regio','Cathia',rrPublicRegioLine('Cathia',cathiaLine),b);
    else if(regionalLine)fillRouteInfo('Regio',formerNetwork,rrPublicRegioLine(formerNetwork,regionalLine),b);
    else {
     const linked=rrLinkedTrainId(id),prefs=new URLSearchParams(search);
     if(linked){
      if(rrOpenTrainAt(linked,b,null,prefs.get('arrivals')==='1')){
       for(const key of prefs.getAll('through'))if(!key||!rrFollowThrough(key))break;
      }
     }else if(S.has(b))setCurrentStation(b)
    }
   }
  }
  else if(kind==='journey'&&(S.has(a)||RR_CITIES.has(a))&&(S.has(b)||RR_CITIES.has(b))&&a!==b){
   rrSelectValue($('from'),a);rrSelectValue($('to'),b);pickerViews.get('from')?.sync();pickerViews.get('to')?.sync();
   const m=String(c||'').match(/^(dep|arr)-(\d{2})(\d{2})$/);
   if(m&&+m[2]<24&&+m[3]<60){$('journeyWhenMode').value=m[1]==='arr'?'arrive':'depart';rrSyncWhenTabs();$('journeyWhenTime').value=rrMinutesToInput(+m[2]*60+(+m[3]))}
   const prefs=new URLSearchParams(search);
   rrSetJourneyOptions(rrJourneyOptions({
    maxChanges:rrJourneyChangeValue(prefs.get('changes')??'2'),minChange:Number(prefs.get('minimum')??0),trainType:prefs.get('trains')??'all'
   }));
   const used=new Set([...rrPlace(a),...rrPlace(b)]);
   const minutes=prefs.getAll('stopover');
   const {stopovers}=rrJourneyOptions({stopovers:prefs.getAll('via').map((name,index)=>({
    station:formerStationNames.get(name)??name,minutes:Number(minutes[index])
   }))});
   rrSetJourneyStopovers(stopovers.filter(({station})=>{
    if(!S.has(station)||used.has(station))return false;
    used.add(station);
    return true;
   }));
   const date=prefs.get('date'),input=$('journeyWhenDate');
   input.value=date&&date>=input.min?date:input.min;
   if(!input.value)input.value=input.min;
   rrSyncWhenDate();
   searchJourneys();
   if(d){
    const key=d.split('|').map(part=>rrJourneyLinkPart(part,rrLinkedTrainId)).join('|');
    const j=journeyResults.find(x=>x.key===key);if(j)chooseJourney(j)
   }
  }
 }finally{rrApplyingHash=false}
 rrSyncHash();
}
{const baseDrawMap=drawMap;drawMap=function(){const r=baseDrawMap.apply(this,arguments);rrSyncHash();return r}}
{const baseWhen=rrJourneyWhenChanged;rrJourneyWhenChanged=function(){baseWhen();rrSyncHash()}}
window.addEventListener('hashchange',()=>rrApplyHash());
rrRebuildRoad();
rrApplyHash();
rrSyncHash();
{
 const clock=$('rrHeaderClock');
 const hours=clock?.querySelector('.rr-header-hours');
 const seconds=clock?.querySelector('.rr-header-seconds');
 if(clock){
  let timer;
  const digits=value=>String(value).padStart(2,'0');
  function tick(){
   clearTimeout(timer);
   if(document.hidden)return;
   const now=rrNow();
   const hhmm=digits(now.getUTCHours())+':'+digits(now.getUTCMinutes());
   const ss=digits(now.getUTCSeconds());
   if(hours.textContent!==hhmm)hours.textContent=hhmm;
   seconds.dataset.seconds=ss;
   clock.dateTime=hhmm+':'+ss;
   clock.hidden=false;
   timer=setTimeout(tick,1000-now.getMilliseconds());
  }
  document.addEventListener('visibilitychange',tick);
  tick();
 }
}
app.dataset.rrReady='true';

/* All six preference/swap SVG files now contain real vector outlines.
   Inline SVG symbols render across devices without any system-font probe. */

{const foldStyle=document.createElement("style");foldStyle.textContent="/* Align with the station names: the label stands in for the folded stops, and the time column holds only times (user 2026-12-14). A fixed group of five dots leaves equal space\n   before both solid ends even when a language or font changes row height. */\n.stop-list .stop-fold .stop-fold-btn {\n  grid-column: 3 / -1;\n  justify-self: start;\n  text-align: left;\n  max-width: 100%;\n  min-width: 0;\n}\n/* The chevron follows the last word at the toggle's fixed 5px gap, also when the label wraps (user 2026-12-14). */\n.stop-list .stop-fold .stop-fold-btn {\n  display: block;\n}\n.stop-list .stop-fold .stop-fold-btn > span {\n  display: inline;\n}\n.stop-list .stop-fold .stop-fold-btn > svg {\n  display: inline-block;\n  margin-left: 5px;\n  vertical-align: -0.42em; /* the 18px chevron centred on the text line */\n}\n.stop-list .stop-fold > .stop-marker::before {\n  background: var(--route-travelled, var(--route)) !important;\n}\n/* Five 3px dots plus six 2px gaps. Paint dots and cut-out together to\n   keep their centres aligned at fractional row heights and zoom levels. */\n.stop-list:not(.show-passed) .stop-fold > .stop-marker::before {\n  --fold-ink: var(--route-travelled, var(--route));\n  --fold-dot: var(--fold-ink) 1.25px, transparent 1.75px;\n  background:\n    radial-gradient(circle at 50% calc(50% - 10px), var(--fold-dot)),\n    radial-gradient(circle at 50% calc(50% - 5px), var(--fold-dot)),\n    radial-gradient(circle at 50% 50%, var(--fold-dot)),\n    radial-gradient(circle at 50% calc(50% + 5px), var(--fold-dot)),\n    radial-gradient(circle at 50% calc(50% + 10px), var(--fold-dot)),\n    linear-gradient(to bottom,\n      var(--fold-ink) 0 calc(50% - 13.5px),\n      transparent calc(50% - 13.5px) calc(50% + 13.5px),\n      var(--fold-ink) calc(50% + 13.5px) 100%) !important;\n}\n";document.head.appendChild(foldStyle)}

// Keep #566's grid and reset button. Use the existing narrow heading size
// only when the station name needs it. Never abbreviate a station key.
function rrFitStationHeading(el) {
 const compact='19px';
 el.style.removeProperty('--fs-hero');
 el.style.removeProperty('overflow-wrap');
 el.style.removeProperty('line-height');
 el.style.removeProperty('text-wrap');
 if(!el.clientWidth || app.classList.contains('no-station') || !el.textContent)return;
 const style=getComputedStyle(el);
 if(el.clientHeight>parseFloat(style.lineHeight)+1 || el.scrollWidth>el.clientWidth+1){
  if(parseFloat(style.fontSize)>19)el.style.setProperty('--fs-hero',compact);
  if(el.scrollWidth>el.clientWidth){
   const marked=rrWrapStationName(el.textContent);
   if(marked!==el.textContent)el.textContent=marked;
   if(el.scrollWidth>el.clientWidth)el.style.overflowWrap='anywhere';
  }
  el.style.textWrap='balance';
  if(el.clientHeight>parseFloat(style.lineHeight)+1)el.style.lineHeight='1.24';
 }
}
{
 const heading=$('stationHeading');
 let prev=-1;
 const fit=()=>rrFitStationHeading(heading);
 new MutationObserver(fit).observe(heading,{childList:true,characterData:true,subtree:true});
 new ResizeObserver(([box])=>{
  const width=box.contentRect.width;
  if(width!==prev){prev=width;fit()}
 }).observe(heading);
 document.fonts.ready.then(fit);
 document.fonts.addEventListener('loadingdone',fit);
 matchMedia('(max-width:750px)').addEventListener('change',fit);
 fit();
}
