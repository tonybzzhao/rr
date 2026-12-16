'use strict';
const {STATIONS, GRAPH, LABELS, LABEL_HINTS}=window.rrNetworkData;
delete window.rrNetworkData;
const rrReviewNames={station:v=>v,city:v=>v,names:new Map(),cities:new Map()};


/* Regio and Local trains arrive as timetable patterns (stops, minutes from the start, start times); expand them into
   one train per departure. Labels: "RS 37" / "RX 37" for Regio, the line letter ("A1") for Local. */
// Ring trains (user 2026-11-20): which way round, from the drawn route (screen y points down: a positive turn is clockwise).
// Lettered cities use O in both directions. Havenbolme uses S11 clockwise and S12 anticlockwise.
function rrRingWay(mp){const pts=GRAPH.paths?.[mp]?rrMapPath(mp).map(i=>GRAPH.pts[i]):[];if(pts.length<3)return null;
 const c=[pts.reduce((a,p)=>a+p[0],0)/pts.length,pts.reduce((a,p)=>a+p[1],0)/pts.length];let s_=0;
 for(let i=1;i<pts.length;i++)s_+=(pts[i-1][0]-c[0])*(pts[i][1]-c[1])-(pts[i-1][1]-c[1])*(pts[i][0]-c[0]);return s_>0?'cw':'ccw'}
const rrPublishedTrainCount = TRAINS.length;
const rrScheduledTrainIds = new Set(TRAINS.map(train => train.id));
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
 const prefix = pattern.type === 'Local' ? pattern.line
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
 const platforms=Object.assign(Object.fromEntries(p.stops.map(n=>[n,defaultPlatform])),p.platforms);
 const plat=platforms[p.stops[0]]||defaultPlatform;
 for(const s0 of p.starts){const hh=Math.floor(s0/60)%24,tm=m=>{const d=Math.floor(m/1440),x=m%1440;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0')+(d?' +'+d:'')},route=p.stops.map((n,i)=>[n,tm(s0+p.off[i])]);
  const id=rrScheduledTrainId(p,label,s0);
  const arrivals=p.arrOff&&Object.fromEntries(p.stops.flatMap((name,i)=>p.arrOff[i]!==p.off[i]?[[name,tm(s0+p.arrOff[i])]]:[]));
  TRAINS.push({id,formerIds:p.formerIds?.[s0],workingKey:isNumberedRegio?'r-'+id:undefined,arrivals,label,dir:p.dir,hh,mp:p.mp,type:p.type,pattern:p.type==='Regio'?p.pat:undefined,fast:p.pat==='F'||undefined,form:p.form,line:p.line,network:p.net,origin:route[0][0],dest:route[route.length-1][0],route,plat,status:'On time',stock:p.stock,fac:p.fac,platforms,reviewedPlatforms:p.platforms,callPoints:p.callPoints,ring})}}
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
// Relative minutes from `now` to an ordinal, wrapped into the next 24 hours.
function rrRelative(ordinal,now=RR_NOW,grace=0){let rel=ordinal-now;while(rel<-grace)rel+=1440;while(rel>=1440-grace)rel-=1440;return rel}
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
  const start=timeOrdinal(t.route[0][1]),end=timeOrdinal(t.route[t.route.length-1][1])+t.dailyDelay;
  const live=[RR_NOW,RR_NOW+1440,RR_NOW-1440].some(n=>n>=start-90&&n<=end+30);
  t.status=live?`Expected +${t.dailyDelay} min`:'On time';
 }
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
function rrOutline(t){return t.type==='InterCity'||t.pattern==='RS'}
// Local lines use a shared palette by letter, with network-specific colours where defined.
const RR_LOCAL_COLORS={O:'#5A6B7B',A:'#D3141E',B:'#C25500',C:'#00803A',D:'#005EA8',E:'#7E3F98',F:'#8A4B22',G:'#C2006B',H:'#00808C',I:'#5E7F00',J:'#0079B8',K:'#9A6A00',L:'#4B3F9E',M:'#D6336C',N:'#7A1E3A',P:'#3D5A80',Q:'#8E5BD0',R:'#B5651D',S:'#2E7D32',T:'#A61F5C',U:'#00695C',V:'#6D4C41',W:'#1565C0',X:'#AD1457',Y:'#558B2F',Z:'#4E342E'},RR_PEITING_COLORS={A:'#093D86',B:'#FFD902',C:'#56A823',D:'#FF3400',E:'#DA81EA',F:'#F39400',G:'#AE3535'};   // Peiting: the old RR Local Peiting map's colours
// Letters I-Z for the bigger run-8 networks (user 2026-11-25 "color coding stopped for local": they all fell back to the Local
// red); a ring labelled "Ring" takes the ring grey O.
const rrLocalKey=t=>{const l=String(t.label||t.line);return l==='Ring'?'O':l[0]};
const RR_LOCAL_NETWORK_COLORS={[rrReviewNames.city('Peiting')]:RR_PEITING_COLORS,[rrReviewNames.city('Mapleriver')]:{R:RR_LOCAL_COLORS.L},[rrReviewNames.city('Prinsburg')]:{N:RR_LOCAL_COLORS.R,R:RR_LOCAL_COLORS.N}};
function rrLineColor(t) {
 if (t?.type !== 'Local') return null;
 const line = rrLocalKey(t);
 return RR_LOCAL_NETWORK_COLORS[t.network]?.[line] || RR_LOCAL_COLORS[line] || C.Local;
}
const rrLocalAccentTokens = new Map(
 [...Object.values(RR_LOCAL_COLORS), ...Object.values(RR_PEITING_COLORS)]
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
 }else row=upcoming(st).find(x=>x.id===id);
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
 rrWaterView(sc,fresh);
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
  const [first,last]=f.quays;
  const past=leg&&boundary!=null&&Math.max(leg.path.indexOf(f.fromPt),leg.path.indexOf(f.toPt))<=boundary;
  const stroke=leg&&(past?RR_UI_CSS_COLOR('--passed'):rrVisibleServiceAccent(leg.color));
  const outline=leg&&(leg.outline??routeOutline);
  const key=JSON.stringify([stroke,outline,hasShip]);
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
const NATIONAL_HUBS=new Set(["Mapleriver Central","Peiting Central","Somerfield St John","Prinsburg Central","Amptonside Central","Hiltsbury","Vindelle-Central","Yenchia Central","Havenbolme Hbf","Bayarfort"].map(rrReviewNames.station));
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

// Searchable selectors with listbox navigation; original selects remain the source of truth.
const pickerViews=new Map();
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
 const names=RR_STATION_NAMES,normalize=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();const airportAliases={"Clarendon Airport": ["Oxridge", "MCR", "Mapleriver Clarendon Airport", "Aéroport Érableuve-Clarendon"], "Newport Airport": ["Crowford", "MWP", "Mapleriver Newport Airport", "Aéroport Érableuve-Newport"], "Songchiao Airport": ["Peiting Anguan", "PST", "Peiting Songchiao Airport", "Aéroport Pétine-Songchiao"], "Fengshan Airport": ["Shiangying", "PFE", "Peiting Fengshan Airport", "Aéroport Pétine-Fengshan"], "Melton Airport": ["Aerotropolis", "PME", "Prinsburg Melton Airport", "Aéroport Princebourg-Melton"], "Aéroport Cartier": ["Bellepré", "VCR", "Windale Cartier Airport", "Aéroport Vindelle-Cartier"], "Jiangkou": ["Hutang", "YJI", "Yenchia Jiangkou Airport", "Aéroport Yenchia-Jiangkou"], "Medway Airport": ["Heathgate", "MWW", "Medway Airport", "Aéroport de Medway"], "Bayarfort Airport": ["West Beechgate", "BRF", "Bayarfort Airport", "Aéroport de Bayarfort"], "Aéroport Parnay": ["Mirabourg", "TPY", "Touraine Parnay Airport", "Aéroport Touraine-Parnay", "Touraine-Parnay"], "Cranford Airport": ["Monkswell", "CRN", "Cranford Airport", "Aéroport de Cranford"], "Binchester Airport": ["Willowthwaite", "BTE", "Binchester Airport", "Aéroport de Bincastre"], "Barton Airport": ["Thistlehurst", "BAO", "Barton Airport", "Aéroport de Barton"], "Somerfield Airport": ["Waterford", "SFI", "Somerfield Airport", "Aéroport de Somerfield"], "Alderford Airport": ["Falham", "ALK", "Alderford Airport", "Aéroport d’Alderford"], "Yuchow Airport": ["Fengjing", "YUC", "Yuchow Airport", "Aéroport de Yuchou"], "Flughafen Findel": ["Findel", "HFI", "Havenbolme Findel Airport", "Aéroport de Havenbolme-Findel"], "Cosgrove": ["Cosgrove", "VCO", "Victoria Cosgrove Airport", "Aéroport Victoria-Cosgrove"], "Atlantic Airport": ["Birchmere", "SAJ", "Southend Atlantic Airport", "Aéroport Southend-Atlantique"], "Alderbourne Airport": ["Alderbourne", "FAD", "Fairden Alderbourne Airport", "Aéroport de Fairden Alderbourne"], "Hengning Airport": ["Hengning", "CXS", "Hengning Airport", "Aéroport de Hengning"], "Kelvinport Airport": ["Marshwick", "KVN", "Kelvinport Airport", "Aéroport de Kelvinport"], "Haiyang Airport": ["Changtian", "HIY", "Haiyang Airport", "Aéroport de Haiyang"], "Shingtai Airport": ["Shingtai", "CDM", "Shingtai Airport", "Aéroport de Shingtai"], "Aéroport Meunerie": ["Meunerie", "EIR", "Meunerie Airport", "Aéroport Meunerie"], "Aéroport Sauleraie": ["Sauleraie", "AUB", "Sauleraie Airport", "Aéroport Sauleraie"], "Henggu Airport": ["Henggu", "JEN", "Henggu Airport", "Aéroport de Henggu"]};const districtAliases={"Westgate":"Mapleriver Westgate","Churchfield":"Mapleriver Churchfield","Greenbank":"Mapleriver Greenbank","Chingma":"Peiting Chingma","Meijing":"Peiting Meijing","Rockbridge":"Amptonside Rockbridge","Leewell":"Amptonside Leewell","Wolfcote":"Amptonside Wolfcote","Welstow":"Amptonside Welstow","Flaxwood":"Amptonside Flaxwood","Deanside":"Amptonside Deanside","Fordridge":"Amptonside Fordridge","Fenwell":"Amptonside Fenwell","Dunbeck":"Amptonside Dunbeck","Meadham":"Amptonside Meadham","Kenton":"Amptonside Kenton","Stancote":"Amptonside Stancote","Brookwick":"Amptonside Brookwick","Linwood":"Amptonside Linwood","Falcombe":"Amptonside Falcombe","Eastcote":"Amptonside Eastcote","Fangbao":"Chungsia Fangbao","Auenfels":"Havenbolme-Auenfels","Schönfurt":"Havenbolme-Schönfurt","Ahlbrück":"Havenbolme-Ahlbrück","Blankhaus":"Havenbolme-Blankhaus","Niederhude":"Havenbolme-Niederhude","Hagenhude":"Havenbolme-Hagenhude","Brandtal":"Havenbolme-Brandtal","Tannhof":"Havenbolme-Tannhof","Königleben":"Havenbolme-Königleben","Marshden":"Hiltsbury Marshden","Millfield":"Hiltsbury Millfield","Corvencombe":"Hiltsbury Corvencombe","Crowden":"Hiltsbury Crowden","Ivyholt":"Hiltsbury Ivyholt","Flintton":"Hiltsbury Flintton","Goldlow":"Hiltsbury Goldlow","Wychley":"Hiltsbury Wychley","Abbotsdale":"Hiltsbury Abbotsdale","Maplehill":"Hiltsbury Maplehill","Wrenborough":"Hiltsbury Wrenborough","Sheafhurst":"Hiltsbury Sheafhurst","Rillfield":"Hiltsbury Rillfield","Southforth":"Hiltsbury Southforth","Norstead":"Hiltsbury Norstead","Denthorpe":"Hiltsbury Denthorpe","Lavmouth":"Hiltsbury Lavmouth","Halworth":"Hiltsbury Halworth","Limeside":"Hiltsbury Limeside","Ploverstoke":"Hiltsbury Ploverstoke","Yewcote":"Mapleriver Yewcote","Cliffside":"Mapleriver Cliffside","Kellow":"Mapleriver Kellow","Magdalen":"Mapleriver Magdalen","Sainsbury":"Mapleriver Sainsbury","Elmley":"Mapleriver Elmley","Elmheath":"Mapleriver Elmheath","Heathbrook":"Mapleriver Heathbrook","Waterby":"Mapleriver Waterby","Highstow":"Mapleriver Highstow","Longwall":"Mapleriver Longwall","Cresstow":"Mapleriver Cresstow","Eastbank":"Mapleriver Eastbank","Yuekou":"Peiting Yuekou","Shichi":"Peiting Shichi","Gongchen":"Peiting Gongchen","Hongwan":"Peiting Hongwan","Kangpo":"Peiting Kangpo","Shinhua":"Peiting Shinhua","Chinpu":"Peiting Chinpu","Tongwei":"Peiting Tongwei","Beiyuan":"Peiting Beiyuan","Jiantan":"Peiting Jiantan","Jihcheng":"Peiting Jihcheng","Wenan":"Peiting Wenan","Wanshou":"Peiting Wanshou","Dingshan":"Peiting Dingshan","Huayan":"Peiting Huayan","Judian":"Peiting Judian","Shinguo":"Peiting Shinguo","Linggu":"Peiting Linggu","Liushu":"Peiting Liushu","Jingyin":"Peiting Jingyin","Guangtou":"Peiting Guangtou","Huangyun":"Peiting Huangyun","Jinmen":"Peiting Jinmen","Guo’an":"Peiting Guo’an","Heping":"Peiting Heping","Tiecha":"Peiting Tiecha","Meiguan":"Peiting Meiguan","Hengba":"Peiting Hengba","Nantang":"Peiting Nantang","Shinglong":"Peiting Shinglong","Songfeng":"Peiting Songfeng","Threeshaw":"Bayarfort Threeshaw","Marshstoke":"Bayarfort Marshstoke","Moorden":"Bayarfort Moorden","Greengate":"Bayarfort Greengate","Stratwall":"Bayarfort Stratwall","Timberworth":"Bayarfort Timberworth","Deepbeck":"Bayarfort Deepbeck","Kingby":"Bayarfort Kingby","Highmill":"Bayarfort Highmill","Pearhill":"Bayarfort Pearhill","Timberhill":"Bayarfort Timberhill","Moorstead":"Bayarfort Moorstead","Southvale":"Bayarfort Southvale","Ridgewell":"Bayarfort Ridgewell","Stoneden":"Bayarfort Stoneden","Stoneholm":"Bayarfort Stoneholm","Penwick":"Prinsburg Penwick","Willowmead":"Prinsburg Willowmead","Baltimore":"Prinsburg Baltimore","Abbotsford":"Prinsburg Abbotsford","Amberby":"Prinsburg Amberby","Shelham":"Prinsburg Shelham","Poplarworth":"Prinsburg Poplarworth","Ryehurst":"Prinsburg Ryehurst","Linshan":"Sianning Linshan","Chudian":"Sianning Chudian","Fenggang":"Sianning Fenggang","Danyun":"Sianning Danyun","Spital":"Somerfield Spital","Cothorpe":"Somerfield Cothorpe","Stoneham":"Somerfield Stoneham","Rushgate":"Somerfield Rushgate","Foxdon":"Somerfield Foxdon","Sudmere":"Somerfield Sudmere","Sallow":"Somerfield Sallow","Elmford":"Somerfield Elmford","Goldshaw":"Somerfield Goldshaw","Fernleigh":"Somerfield Fernleigh","Vauclair":"Vindelle-Vauclair","Rochebois":"Vindelle-Rochebois","Neuville":"Vindelle-Neuville","Damase":"Vindelle-Damase","Richeroche":"Vindelle-Richeroche","Pontrouge":"Vindelle-Pontrouge","Montroche":"Vindelle-Montroche","Richepont":"Vindelle-Richepont","Longignac":"Vindelle-Longignac","Bonville":"Vindelle-Bonville","Dorières":"Vindelle-Dorières","Bellemont":"Vindelle-Bellemont","Jaolong":"Yenchia Jaolong","Kanglin":"Yenchia Kanglin","Yuetang":"Yenchia Yuetang","Runlong":"Yenchia Runlong","Shingjen":"Yenchia Shingjen","Redshaw":"Mapleriver Redshaw","Barkridge":"Mapleriver Barkridge","Langcote":"Mapleriver Langcote","Heathwood":"Prinsburg Heathwood","Marlborough":"Prinsburg Marlborough","Bramden":"Prinsburg Bramden","Weavers":"Prinsburg Weavers","Westminster":"Prinsburg Westminster","Friththorpe":"Prinsburg Friththorpe","Sumwell":"Prinsburg Sumwell","Greenpark":"Prinsburg Greenpark","Crowbury":"Mapleriver Crowbury","Oldwick":"Mapleriver Oldwick","Yunchang":"Peiting Yunchang","Harden":"Prinsburg Harden","Guanghua":"Peiting Guanghua","Shialin":"Peiting Shialin","Blythampton":"Prinsburg Blythampton","Wellbrook":"Mapleriver Wellbrook","Arsenal":"Mapleriver Arsenal","Moorton":"Mapleriver Moorton","Leewood":"Mapleriver Leewood","Amberwall":"Mapleriver Amberwall","Chalwick":"Mapleriver Chalwick","Wallgreen":"Mapleriver Wallgreen","Zishia":"Peiting Zishia","Tsangtai":"Peiting Tsangtai","Farnholm":"Mapleriver Farnholm","Crakegate":"Mapleriver Crakegate","Lowgate":"Mapleriver Lowgate","Fucheng":"Hengchu Fucheng","Pennstead":"Mapleriver Pennstead","Leamend":"Binchester Leamend","Eavesborne":"Somerfield Eavesborne","Daleham":"Cranford Daleham","Denley":"Cranford Denley","Danchang":"Peiting Danchang","Hongyun":"Yenchia Hongyun","Taoning":"Yenchia Taoning","Yingjingtsun":"Hengchu Yingjingtsun","Shiping":"Peiting Shiping"};const norm=names.map(n=>[n,...(airportAliases[n]||[]),...(districtAliases[n]?[districtAliases[n]]:[])].map(t=>normalize(t).replace(/^windale/,"vindelle")));
 const journey=id==='from'||id==='to';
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
  else{const hit=[];for(let i=0;i<names.length;i++){const k=Math.min(...norm[i].map(s=>s.indexOf(term)).filter(k=>k>=0),Infinity);if(Number.isFinite(k)&&k>=0)hit.push([k===0?0:1,names[i]])}
   hit.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1]));items=hit.slice(0,50).map(h=>h[1]);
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
let rrRoad={trips:[],byId:new Map(),byTrain:new Map(),yesterday:new Set()};
function rrRoadOperations(offset){
 const cancelled=new Set(),delays=new Map();
 function record(t){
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
 return {cancelled,delays};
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
     line:t.line,network:t.network,label:rrTrainLabel(t),platforms:{},status:'Rail replacement bus',
     callPoints:t.callPoints};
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
 return {trips,byId,byTrain,yesterday};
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
 const attrs=decorative?'aria-hidden="true"':'role="img" aria-label="Rail replacement bus"';
 return `<svg class="rr-road-icon" ${attrs} viewBox="0 0 40 40"><use href="#rr-picto-rail-replacement"></use></svg>`;
}
function rrRoadLabel(label='Rail replacement bus'){
 return `<span class="rr-road-note">${rrRoadIcon(true)}<span>${label}</span></span>`;
}
// Both a cancelled board row and a journey leg open the same dated bus.
// The vehicle is the map and calling-list selection, the train is context.
function rrBusCall(bus,hereIndex,isArrival){
 const hereTime=isArrival?rrBookedArrival(bus,hereIndex):bus.route[hereIndex][1];
 return {...bus,hereIndex,hereTime,isArrival,boardRel:timeOrdinal(hereTime)+bus.offset*1440-RR_NOW};
}
function rrSelectedBoardRow(row){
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
 const operator=rrOpenAccessIdentity(source)??rrSystemLink(source.type,source.network,source);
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
   ${fact('Operator',operator)}
   ${!isArrival&&here>0?fact('Origin',rrStnLink(t.origin)):''}
  </dl>`;
}
function rrWithBoardTime(t){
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
 const rel=rrRelative(stopOrdinal(t,t.hereIndex)-(t.isArrival?rrDwellMinutes(t,t.hereIndex):0),RR_NOW,2);
 // A 23:58 service delayed to 00:08 is still today's working. Keep its
 // delay and notice. The board divider and explicit date use the revised time.
 const serviceShift=Math.round((RR_NOW+rel-stopDelay(t,t.hereIndex)-timeOrdinal(t.hereTime))/1440);
 if(serviceShift===-1)return {...t,boardRel:rel,roadDate:rrDateKey(rrDay(-1)),tomorrow:false,
  status:rrRoad.yesterday.has(t.id)?'Cancelled':'On time',dailyAlert:null};
 const tomorrow=serviceShift>0;
 // Tomorrow's running is not known yet: show it as planned.
 return tomorrow?{...t,boardRel:rel,tomorrow,status:'On time'}:{...t,boardRel:rel,tomorrow};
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
 rrSelectValue(stationSelect,name);pickerViews.get('stationSelect')?.sync();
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
 'Assistance':'help-point','First aid':'first-aid','Pharmacy':'pharmacy','Business centre':'business-centre','Changing Places':'changing-places',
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
 national:{'RR Services':RR_DAILY(5.5,23.5),'Police':RR_DAILY(0,24),'First aid':RR_DAILY(0,24),'Pharmacy':{wk:RR_H(7,21),sat:RR_H(8,20),sun:RR_H(9,18)},'Business centre':{wk:RR_H(6,22),sat:RR_H(8,20),sun:RR_H(8,20)},'Mobility assistance':RR_DAILY(5,24),'First Class lounge':{wk:RR_H(5.5,22),sat:RR_H(6,22),sun:RR_H(6,22)},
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
function rrFacilityIcon(name){
 if(name==='RR Services')return `<svg class="fac-rr" viewBox="0 0 108 50" aria-hidden="true"><use href="#rr-service-mark"></use></svg>`;
 const kind=ICONS[name]||ICONS[facilityLabel(name)];return kind?`<svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${kind}"></use></svg>`:'';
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
function pictoLabel(name){return ({'Accessible Toilet':'Accessible toilet','Baby Changing':'Baby changing','Reserved Seats':'Reserved seats','Quiet Zone':'Quiet zone','First Class':'First class','Premium Class':'Premium class'})[name]||name}
function pictoItem(name){
 const kind=ICONS[name]||ICONS[facilityLabel(name)];if(!kind)return '';
 const label=pictoLabel(name);
 return `<div class="facility" title="${label}"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#rr-picto-${kind}"></use></svg><span>${label}</span></div>`;
}
const STATION_CORE=['Information','Assistance','Defibrillator (AED)','Ticket machines','Accessible','Accessible Toilet','Toilet','Lift','Escalator'];   // no Seating (user 2026-11-22: "remove seating from facilities")
const STATION_AMENITIES={
 national:['Café','Restaurant','Pharmacy','Business centre','Wi-Fi','Left luggage','Cycle parking','Drop-off','Baby Changing','Baby feeding room','Changing Places','Family room','Water fountain','Pet water point','Animal relief area','Photo booth'],
 major:['Café','Restaurant','Pharmacy','Wi-Fi','Left luggage','Cycle parking','Drop-off','Baby Changing','Baby feeding room','Changing Places','Family room','Water fountain','Pet water point','Animal relief area','Photo booth'],
 regional:['Café','Wi-Fi','Left luggage','Drop-off','Baby Changing','Water fountain'],
 local:['Café','Wi-Fi']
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
 const icon=`<span class="station-conn-icon" aria-hidden="true">${id?`<svg viewBox="0 0 32 32"><use href="#rr-picto-${id}"></use></svg>`:''}</span>`;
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
 return `<section class="rr-card"><h3 class="rr-card-title">Services</h3>${groups.filter(([,l])=>l.length).map(([g,l])=>`<h4 class="rr-card-sub station-svc-group">${g}</h4><div class="station-services${g==='Mainline'?' station-mainline-services':''}">${l.map(rrServiceRow).join('')}</div>`).join('')}</section>${rrOnwardCard(station)}`}
// Onward travel (user 2026-11-23: its own section, not "Local transport", which clashes with RR Local): metro, buses, coaches,
// taxis, ferries, airport, cruise terminal - not RR services, so a card of its own after Services (FR "Correspondances")
function rrOnwardCard(station){const c=S.get(station)?.conn;if(!c?.length)return '';
 return `<section class="rr-card station-onward"><h3 class="rr-card-title">Onward travel</h3><div class="station-services">${c.map(x=>rrConnRow(x,station)).join('')}</div></section>`}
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
 const branchOf=l=>String(l).replace(/\d+/g,''),branched=type==='Local'&&net!==rrReviewNames.city('Havenbolme');
 const trains=TRAINS.filter(t=>t.type===type&&t.network===net&&(branched?branchOf(t.line)===branchOf(line):t.line===line));if(!trains.length)return;
 if(trains.some(t=>t.ring))return rrRingRoute(type,net,line,from);
 const keyOf=t=>type==='Regio'?t.pattern:t.line;
 let lanes=type==='Regio'?['AX','RX','RS'].filter(p=>trains.some(t=>t.pattern===p)):[...new Set(trains.map(t=>t.line))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const dir1=k=>trains.filter(t=>keyOf(t)===k&&t.dir===1).sort((a,b)=>b.route.length-a.route.length)[0];
 lanes=lanes.filter(k=>dir1(k));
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
 selectedNames=all;selectedRouteLine=full;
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
function rrBackToJourneyMarkup(){return `<button type="button" class="back-to-train" id="backToJourney"><span aria-hidden="true"><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-picto-arrow-left"></use></svg></span><span>Back to journey</span></button>`}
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
 const backButton=returnTrain?`<button type="button" class="back-to-train" id="backToTrain" aria-label="Back to train ${rrTrainLabel(returnTrain.train)}"><span aria-hidden="true"><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-picto-arrow-left"></use></svg></span><span>Back to</span>${rrBadge(returnTrain.train)}</button>`:returnJourney?rrBackToJourneyMarkup():'';
 const svc=rrStationServices(name),plats=new Set(TRAINS.map(t=>t.platforms?.[name]).filter(Boolean));
 detail.innerHTML=`${backButton}<div class="train-hero station-hero" data-station="${name}"><div class="station-name-band">${name}</div>${rrStationHoursLine(name)}<div class="station-actions">${[['departures','Departures'],['arrivals','Arrivals'],['from','Journey from here'],['to','Journey to here']].map(([k,l])=>`<button type="button" class="station-action" data-action="${k}"><span>${l}</span><svg class="rr-arrow-icon" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><use href="#rr-ui-chevron-right"></use></svg></button>`).join('')}</div></div>
 ${rrServicesCard(svc,name)}
 ${rrFootLink(name)?`<section class="rr-card"><h3 class="rr-card-title" data-rr-fr="Correspondance à pied">Walking connection</h3><p>${rrFootTitle(rrFootLink(name))} · ${rrFootLink(name).minutes} min · ${rrFootLink(name).meters} m</p></section>`:''}
 <section class="rr-card"><h3 class="rr-card-title">Facilities</h3>${help.length?`<h4 class="rr-card-sub">Help and services</h4><div class="station-picto-grid">${help.map(f=>rrFacilityTile(f,hours[f])).join('')}</div>`:''}<h4 class="rr-card-sub" data-rr-fr="Standard">Standard</h4><div class="station-picto-grid">${STATION_CORE.map(f=>rrFacilityTile(f,null,fault?.facility===f?fault:null)).join('')}</div>
 ${additional.length?`<h4 class="rr-card-sub" data-rr-fr="Supplémentaires">Additional</h4><div class="station-picto-grid">${additional.map(f=>rrFacilityTile(f,hours[f],fault?.facility===f?fault:null)).join('')}</div>`:''}</section>`;
 rrWireFacilityHours(detail,f=>hours[f],f=>fault?.facility===f?fault:null);
 detail.querySelectorAll('.route-link').forEach(b=>b.addEventListener('click',()=>fillRouteInfo(b.dataset.routeType,b.dataset.routeNet,b.dataset.routeLine,name)));
 detail.querySelectorAll('.station-action').forEach(b=>b.addEventListener('click',()=>{
  const k=b.dataset.action;
  if(k==='departures'||k==='arrivals'){viewMode=k;setCurrentStation(name);return}
  rrSelectValue($(k),name);pickerViews.get(k)?.sync();setViewMode('journeys');
 }));
 if(returnTrain){
  $('backToTrain').addEventListener('click',()=>{
   viewMode=returnTrain.boardMode==='arrivals'?'arrivals':'departures';
   setCurrentStation(returnTrain.station);
   const stationTrains=viewMode==='arrivals'?arriving(returnTrain.station):upcoming(returnTrain.station);
   const restored=stationTrains.find(candidate=>candidate.id===returnTrain.train.id)||returnTrain.train;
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
 return names.map(name=>`<span class="rr-fac-item">${rrIcon(name)}<span>${RR_FACILITY_LABEL[name]||name}</span></span>`).join('');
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
  return `<div class="rr-selected-information"><div class="rr-selected-main">${rrIcon('power-car','rr-selected-type')}<span class="rr-selected-role">${'Power car'}</span></div></div>`;
 }
 const car=form.cars[index],role=rrRole(t,car),fac=rrFacilities(car);
 const highlighted=car.role==='First'||car.role==='First sleeper';
 return `<div class="rr-selected-information">
  <div class="rr-selected-main">${rrIcon(rrSelectedVehicleIcon(t,form,car,index),'rr-selected-type')}<strong>${index+1}</strong><span class="rr-selected-role${highlighted?' rr-first-label':''}">${role}</span></div>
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
   ${rrIcon(outline,'rr-car-outline')}
   ${rrCoachSelectionOutline(outline)}
   <span class="rr-car-content">${icon?rrIcon(icon,'rr-car-function'):`<span class="rr-car-number">${i+1}</span>`}</span>
  </button>`;
 }).join('');
 const head=leftHead?`<button class="rr-car rr-unpowered rr-end-left" type="button" data-rr-coach="front" aria-label="${'Power car'}" aria-pressed="false">${rrIcon('end-car-left','rr-car-outline')}${rrCoachSelectionOutline('end-car-left')}</button>`:'';
 const tail=rightHead?`<button class="rr-car rr-unpowered rr-end-right" type="button" data-rr-coach="rear" aria-label="Power car" aria-pressed="false">${rrIcon('end-car-right','rr-car-outline')}${rrCoachSelectionOutline('end-car-right')}</button>`:'';
 const metrics=rrCoachMetrics(form,t);
 const allCoachWidth=metrics.totalWidth;
 const widths=metrics.sections.map(({letter,width})=>
  `<span class="rr-section-cell" style="flex:0 0 ${width}px;width:${width}px">${letter}</span>`
 ).join('');
 const dir=rrDirection(t);

 return `<section class="rr-formation" style="--rr-direction-color:${color}" data-rr-form="${form.key}" data-rr-train="${t.id}">
  <h3>Train formation</h3>
  <div class="rr-formation-scroll" tabindex="0" aria-label="Train formation">
   <div class="rr-formation-content">
    <div class="rr-section-guide"><span class="rr-section-leading" style="--rr-section-offset:${metrics.offset}px"></span><div class="rr-sections" style="flex:0 0 ${allCoachWidth}px;width:${allCoachWidth}px">${widths}</div></div>
    <div class="rr-car-line rr-direction-${dir}"><span class="rr-arrow-unit">${rrIcon(dir==='left'?'arrow-left':'arrow-right','rr-arrow')}</span>${head}${cars}${tail}<span class="rr-arrow-unit">${rrIcon(dir==='left'?'arrow-left':'arrow-right','rr-arrow')}</span></div>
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
 const booked=isArrival?rrBookedArrival(t,here):t.route[here][1];
 const original=t.bus?(isArrival?rrBookedArrival(t.source,t.start+here):t.source.route[t.start+here][1]):booked;
 const callDay=Math.floor((timeOrdinal(original)+stopDelay(t,here))/1440);
 const callTime=i=>stopTimeMarkup(t,i,i===here&&!t.bus?null:callDay,i===t.route.length-1||(i===here&&isArrival));
 // Many passed stops fold between the origin and the stop before this one (same toggle as a journey leg's stops).
 const fold=here>=5?here-2:0,ckDay=rrTrainDayBase(t);
 const stops=t.route.map(([name,time],i)=>`${fold&&i===1?`<div class="stop travelled stop-fold"><div class="stop-marker"></div><button type="button" class="jt-calls-toggle stop-fold-btn" aria-expanded="${rrFoldOpen.has(t.id)}" data-count="${fold}"><span>${rrFoldOpen.has(t.id)?'Hide earlier stops':fold+' earlier stops'}</span>${RR_DISCLOSURE_CHEVRON}</button></div>`:''}<div class="stop${i===here?' current':''}${i<here?' travelled':''}${fold&&i>=1&&i<=fold?' stop-folded':''}${i>=here&&rrCheckInShown(t,i,undefined,ckDay)?' has-checkin':''}"><div class="stop-marker"><span class="stop-icon"></span></div><div class="stop-time">${callTime(i)}</div><button class="stop-name stop-station" type="button" data-stop-index="${i}" title="View station information">${name}</button>${i>=here&&rrCheckInShown(t,i,undefined,ckDay)?`<div class="stop-marker stop-marker-cont" aria-hidden="true"></div>${rrCheckInHint()}`:rrFerryCall(t,i)}</div>`).join('');
 const summary=t.bus?rrReplacementSummary(t,here,isArrival,callDay):`<div class="train-hero" style="--service-color:${rrTrainCss(t)}${rrInk(t)}"><div class="train-hero-top"><div class="service-title">${t.type==='Regio'||t.type==='Local'?`<button type="button" ${rrTrainBadgeAttrs(t,'train-number train-route-link')} style="${rrInk(t).slice(1)}" title="Route details">${rrTrainLabel(t)}</button>`:`<div ${rrTrainBadgeAttrs(t,'train-number')}>${rrTrainLabel(t)}</div>`}</div><div class="train-departure"><div class="depart-time">${callTime(here)}</div><div class="depart-label">${isArrival?'Arrival':'Departure'}</div>${rrDetailDate(rrLocalDayOff(t.boardRel||0))}</div></div>${t.ring?`<div class="destination-label">Ring line</div><div class="service-dest ring-dest"><span class="ring-via">${rrRingDestLinks(t)}</span>${rrRingTag(t)}</div>`:`<div class="destination-label">${isArrival?'From':'To'}</div><div class="service-dest">${rrStnLink(isArrival?t.origin:t.dest)}${rrFastTag(t)}</div>`}</div>${rrAlertMarkup(t,'rr-alert-banner')}<dl class="info-grid" aria-label="Train information"><div class="fact-row"><dt class="keylabel">Platform</dt><dd class="infoval">${rrBoardPlatform(t,currentStation)}</dd></div><div class="fact-row"><dt class="keylabel">Status</dt><dd class="infoval" data-rr-live-status="${rrBoardStatus(t,isArrival)}">${statusTag(rrBoardStatus(t,isArrival))}</dd></div>${rrCrowd(t,here)?`<div class="fact-row"><dt class="keylabel">Crowding</dt><dd class="infoval">${rrCrowdMarkup(t,here,true)}</dd></div>`:''}${t.type==='Regio'?`<div class="fact-row"><dt class="keylabel">Type</dt><dd class="infoval">${t.pattern==='AX'?'Airport Express':t.pattern==='RX'?'Regional Express':'Regional Sprinter'}</dd></div>`:''}<div class="fact-row"><dt class="keylabel">Operator</dt><dd class="infoval">${rrOpenAccessIdentity(t)??rrSystemLink(t.type,t.network,t)}</dd></div>${t.ring?'':`<div class="fact-row"><dt class="keylabel">Origin</dt><dd class="infoval">${rrStnLink(t.origin)}</dd></div>`}</dl>`;
 detail.innerHTML=`${rrTrainReturn?.trainId===t.id?rrBackToJourneyMarkup():''}${summary}<div class="stops-heading">Calling at</div><div class="stop-list${here>0?' is-en-route':''}${rrFoldOpen.has(t.id)?' show-passed':''}${delayMinutes(t.status)?' has-disruptions':''}" style="--route:${rrTrainCss(t)};--route-travelled:var(--passed)">${stops}${rrRingContinues(t)}</div>${t.bus?'':rrCoachFormation(t)}`;
 if(rrTrainReturn?.trainId===t.id){const ret=rrTrainReturn;$('backToJourney').addEventListener('click',()=>rrReturnToJourney(ret))}
 detail.querySelector('.rr-formation')?.addEventListener('click',event=>rrSelectCoach(event,t));
 rrFitFerrySpine();requestAnimationFrame(rrEnsureCoachVisible);
 detail.querySelector('.train-route-link')?.addEventListener('click',()=>fillRouteInfo(t.type,t.network,t.line,currentStation));
 detail.querySelector('.stop-fold-btn')?.addEventListener('click',e=>{const b=e.currentTarget,open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',open);b.firstElementChild.textContent=open?'Hide earlier stops':b.dataset.count+' earlier stops';open?rrFoldOpen.add(t.id):rrFoldOpen.delete(t.id);b.closest('.stop-list').classList.toggle('show-passed',open)});
 detail.querySelectorAll(".stop-station").forEach(btn=>btn.addEventListener("click",()=>{const station=t.route[Number(btn.dataset.stopIndex)][0];const returnTrain={train:t,station:currentStation,boardMode:viewMode,journeyReturn:rrTrainReturn};setCurrentStation(station);fillStationInfo(station,returnTrain)}));
}
let rrTrainReturn=null;   // the journey a train page was opened from (its train number in a journey result), for Back to journey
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
 rrFitSharedBands(sc);
 for(const group of $('trainFerryPaths').children)group.fitRails?.(sc);
 offX=(W-(graphWidth*sc))/2-minX*sc+panX;offY=(H-(graphHeight*sc))/2-minY*sc+panY;world.setAttribute('transform',`translate(${offX} ${offY}) scale(${sc})`);
 rrEnsureTrackLayers(rrMapDetail());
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
function rrRedraw(){rrCancelMapRedraw();rrFitSharedBands(fit*zoom);drawMap()}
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
  if(!selectedTrain){key.set(r[0][0],'');key.set(r[r.length-1][0],'')}   // a whole line: termini named, no times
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
function rrLayoutRailRegionNames(placedGrid, dotGrid, segGrid, overlays) {
 const groups = GRAPH.railRegionLabelAnchors;
 if (!groups?.length || !rrCanShowRailRegionNames()) return;
 const coast = $('landShape'), water = $('waterShape');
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
   const point = new DOMPoint((cx+along*tx+across*nx-offX)/scale,(cy+along*ty+across*ny-offY)/scale);
   return coast.isPointInFill(point) && !water.isPointInFill(point);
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
function drawMap(){rrShowFerries();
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
 for(const s of rrStationsHere(callPoints)){
  // Explicitly selected stops stay visible independently of the background detail level.
  const pin=selectedSet.has(s.name)||s.name===currentStation||s.name===focusedStation;
  const endBit=({mainline:1,regio:2,local:4})[serviceFilter];
  const endpoint=s.endpoints?.find(([pt,m])=>endBit?m&endBit:pt===s.point)??s.endpoints?.[0];
  const platform=callPoints.get(s.name)??endpoint?.[0];
  const crossing=selectedPath.length?null:rrLocalPlatformCrossings.get(s.name);
  const lm=localMarks?.get(rrLinkedLocalStations.has(s.station_id)?(platform??s.point):s.point);
  if(!pin&&mapDetail<rrZoomTier(s)&&!(localNet&&lm?.net===localNet))continue;
  const tripRole=rrTrip?(rrTrip.calls.has(s.name)||s.name===currentStation?'call':rrTrip.through.has(s.name)?'through':RR_MAP_LABELS.has(s.name)?'hub':null):null;
  if(rrTrip&&(!tripRole||tripRole==='through'))continue;   // a selected trip hides unrelated stations and those it only passes through                       // a selected trip hides stations it has nothing to do with
  const [px_,py_]=crossing??(platform==null?s.gisPoint:P[platform])??P[s.point]??[s.x,s.y],{x,y}=rrProjectScreenPoint(px_,py_);   // the exact point the line passes through (s.x, s.y are rounded: markers sat up to 3 px beside their line)
  if(x< -18||y< -18||x>W+18||y>H+18)continue;
  const focus=viewMode==='journeys'?'all':localNet?'local':serviceFilter,pinned=pin;
  if(!pinned&&focus!=='all'&&!s.sys.includes({mainline:'M',regio:'R',local:'L'}[focus])&&!RR_MAP_LABELS.has(s.name))continue;   // the filter shows its own system's stations
  const keep=pinned||s.terminus_mask||RR_MAP_LABELS.has(s.name)||(s.sys.length>1&&zoom>=6);   // geographic map: interchanges in a dense city give way too until zoomed in (they still come first)
  if(!keep&&!rrDotFree(x,y))continue;                // too close to a dot already drawn at this zoom
  rrDotTake(x,y);
  const mark=!crossing&&lm&&(!localNet||lm.net===localNet)?lm:null;
  const vis={...s,sx:x,sy:y};visible.push(vis);
  const selected=selectedSet.has(s.name),current=s.name===currentStation,important=RR_MAP_LABELS.has(s.name);
  const radius=selected?RR_CALL_RADIUS:(important?4.7:(s.regio?2.2:3.2)),g=se('g',{'data-station':s.name});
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
  // Keep keyboard focus on the same station when the map redraws.
  if(focusedStation===s.name){rrPendingMapFocus=s.name;requestAnimationFrame(()=>{if(hit.isConnected){hit.focus({preventScroll:true});if(document.activeElement===hit)rrPendingMapFocus=null}})}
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
 for(const v of visible){const m=v.m;dotGrid.add(Math.min(m.x1,m.x2)-m.r,Math.min(m.y1,m.y2)-m.r,Math.max(m.x1,m.x2)+m.r,Math.max(m.y1,m.y2)+m.r,v)}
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
     if(dotGrid.some(x-reach,y-reach,x+width+reach,y+height+reach,v=>{if(v===s||v.hidden)return false;const e=rrMarkGap(r,v.m);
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
 for(const v of visible)if(v.hidden)v.g.remove();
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
const rrLocalOverviewTermini=new Map();
function rrLocalLetter(t){return t.network===rrReviewNames.city('Havenbolme')?t.line:String(t.line).replace(/\d+/g,'')}   // passengers see the letter only (S-lines are lines of their own)
function rrLocalNetworkEdges(){   // network -> Map('a_b' (a<b) -> line colours on that track, in letter order)
 if(rrLocalEdges)return rrLocalEdges;rrLocalEdges=new Map();const seen=new Set();
 const L=TRAINS.filter(t=>t.type==='Local').sort((a,b)=>String(a.line).localeCompare(String(b.line),undefined,{numeric:true}));
 for(const t of L){const col=rrMapColor(t),k0=t.network+'|'+t.mp+'|'+col;if(seen.has(k0))continue;seen.add(k0);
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
 const key=f?f.type+'|'+f.net:'';if(g.dataset.key!==key){g.dataset.key=key;g.replaceChildren();
  if(f)for(const [ids,col] of f.lines){if(ids.length<2)continue;const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d','M'+ids.map(i=>P[i][0]+' '+P[i][1]).join('L'));p.setAttribute('class','system-overlay-line');p.style.stroke=col;g.append(p)}}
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
 for(const [c,d] of byCol){
  const path=se('path',{d,class:'local-colour',stroke:rrVisibleServiceAccent(c)});
  path.style.strokeWidth=String(widths.get(c));
  g.append(path);
 }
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
  const runs=branches.map(b=>ts.filter(t=>(regio?t.pattern:t.line)===b&&t.dir===1).sort((x,y)=>y.route.length-x.route.length)[0]||ts.find(t=>t.line===b)).map(t=>t.route.map(r=>r[0]));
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
 const targetScale=Math.min((W-96)/Math.max(36,right-left+16),(H-96)/Math.max(36,bottom-top+16));
 zoom=Math.max(1,Math.min(28,rrMaxZoom(),targetScale/fit));
 const sc=fit*zoom;
 const centreX=(left+right)/2,centreY=(top+bottom)/2;
 panX=(W/2-centreX*sc)-((W-graphWidth*sc)/2-minX*sc);
 panY=(H/2-centreY*sc)-((H-graphHeight*sc)/2-minY*sc);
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
 if(showMap)requestAnimationFrame(()=>resize());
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
function rrJourneyDisplayTrain(leg){return leg.planned?{...leg.train,status:'On time',tomorrow:true}:leg.train}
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
  planned,stopovers,via:first?.station??'',stopover:first?.minutes??0,window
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
  return [{train,at:(_,i)=>scheduled[i]+shift,shift,planned:false}];
 }
 // A timetable's scheduled minutes are stable. Use today's delay separately
 // so neither live delays nor cancellations are cached across searches.
 const live=delayMinutes(train.status)>0?stopDelays(train):null;
 if(!window){
  const at=live&&!options.planned?(_,i)=>scheduled[i]+live[i]:(_,i)=>scheduled[i];
  return [{train,at,shift:0,planned:options.planned}];
 }
 const cancelled=statusTone(train.status)==='cancelled';
 const startDay=Math.ceil((window.depFrom-scheduled.at(-1)-60)/1440);
 const endDay=Math.floor((Math.min(window.arrBy,window.depBefore+(window.horizon??1440))-scheduled[0])/1440);
 const runs=[];
 for(let day=startDay;day<=endDay;day++){
  const shift=day*1440,planned=shift!==window.liveShift;
  if(!planned&&cancelled||shift===window.liveShift-1440&&rrRoad.yesterday.has(train.id))continue;
  const at=live&&!planned?(_,i)=>scheduled[i]+live[i]+shift:(_,i)=>scheduled[i]+shift;
  runs.push({train,at,shift,planned});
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
     shift:service.shift,planned:service.planned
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
  return segment&&Object.assign(segment,{shift:run.shift,planned:run.planned,viaIdx:run.calls.find(index=>i<=index&&index<=k)});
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
  const badges=j.legs.map(l=>rrBadge(l.train,l.from)+(l.train.bus?rrRoadLabel('Replacement bus'):'')).join('');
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
function rrPlatformMarkup(p,old=''){if(!p)return '<span class="jt-plat"></span>';
 // a changed platform reads like a changed time: the old value struck through, then the new one
 const v=old?`<span class="time-delayed rr-plat-delayed" aria-hidden="true"><span class="scheduled-time">${old}</span> <span class="retime-box"><span class="retime-text">${p}</span></span></span>`:p;
 return `<span class="jt-plat" aria-label="Platform ${p}${old?`, changed from ${old}`:''}"${old?` title="Platform changed from ${old}"`:''}><span class="pl-long" aria-hidden="true">Platform ${v}</span><span class="pl-short" aria-hidden="true">Pl ${v}</span></span>`}
function rrJourneyNode(leg,t,index,name,kind,spineIn,spineOut,legIndex,lastIdx,ckDay){
 // kind: board | alight. spineIn/spineOut: none | solid | dot
 const ck=kind==='board'&&!!ckDay&&rrCheckInHere(t,index,lastIdx)&&rrCheckInOpenAt(name,stopOrdinal(t,index)%1440,ckDay);   /* ckDay: the calendar day of this boarding */
 return `<li class="jt-row jt-node jt-${kind}${ck?' has-checkin':''}"><div class="jt-time">${rrJourneyStopTime(leg,index,rrJourneyDay,t)}</div><div class="jt-spine jt-in-${spineIn} jt-out-${spineOut}" aria-hidden="true"><span class="jt-dot"></span></div><button type="button" class="jt-station stop-station" data-leg="${legIndex}" data-name="${encodeURIComponent(name)}" title="View station">${name}</button>${t.bus?rrBusBayMarkup(t,name):rrPlatformMarkup(rrPlatformAt(t,name),rrPlatformChangedFrom(t,name))}${ck?`<div class="jt-spine jt-in-${spineOut} jt-out-${spineOut} jt-spine-cont" aria-hidden="true"></div>${rrCheckInHint()}`:''}</li>`;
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
  const callsId=`jt-calls-${index}`;
  const waypoints=j.stopovers.filter(stop=>stop.index===index&&!stop.minutes);
  const stopsLabel=calls.length?`${calls.length} ${calls.length===1?'stop':'stops'}`:'Non-stop';
  rows+=`<li class="jt-leg" style="${accent}"><ol class="jt-leg-list">`;
  rows+=rrJourneyNode(leg,t,leg.fromIdx,leg.from,'board',index||walking?'dot':'none','solid',index,leg.toIdx,rrJourneyBoardDay(leg));
  rows+=`<li class="jt-row jt-ride"><div class="jt-time"></div><div class="jt-spine jt-in-solid jt-out-solid" aria-hidden="true"></div><div class="jt-card">
   <h3 class="jt-card-head">${rrBadge(t,leg.from)}<span class="jt-service">${rrOpenAccessIdentity(t)??rrServiceLabel(t.type,t.network,t)}</span><span class="jt-status">${t.bus?statusTag('Train cancelled'):statusTag(stopStatus(t,leg.fromIdx))+rrAlertTip(t,'jt-alert-'+index)}</span></h3>
   ${t.bus?rrRoadLabel('Replacement bus'):''}
   ${notice?`<p class="jt-notice rr-alert-${notice.kind}" id="jt-alert-${index}" hidden>${notice.en}</p>`:''}
   <div class="jt-towards">${t.ring?`<span>${rrDestText(t)}</span>${rrRingTag(t)}`:`<span class="jt-towards-label">towards</span> <span>${t.dest}</span>${rrFastTag(t)}`}</div>
   <div class="jt-meta"><span>${fmtDuration(leg.arr-leg.dep)}</span><span class="jt-sep" aria-hidden="true">·</span>${calls.length?`<button type="button" class="jt-calls-toggle" aria-expanded="false" aria-controls="${callsId}"><span>${stopsLabel}</span>${RR_DISCLOSURE_CHEVRON}</button>`:`<span>${stopsLabel}</span>`}</div>
   ${calls.length&&seaCalls.size?RR_FERRY_HINT:''}
   ${waypoints.map(stop=>`<div class="jt-meta"><span>Via</span> ${stop.station} · ${rrJourneyStopTime(leg,stop.call,rrJourneyDay,t)}</div>`).join('')}
  </div></li>`;
  if(calls.length){
   rows+=`<li class="jt-calls" id="${callsId}" hidden><ol class="jt-calls-list">${seaCalls.has(leg.fromIdx)?rrJourneyFerry():''}${calls.map(([name],i)=>{
    const k=leg.fromIdx+1+i;
    return `<li class="jt-row jt-call"><div class="jt-time">${rrJourneyStopTime(leg,k,rrJourneyDay,t)}</div><div class="jt-spine jt-in-solid jt-out-solid" aria-hidden="true"><span class="jt-tick"></span></div><button type="button" class="jt-station stop-station" data-leg="${index}" data-name="${encodeURIComponent(name)}" title="View station">${name}</button>${t.bus?rrBusBayMarkup(t,name):rrPlatformMarkup(t.platforms?.[name]||'',rrPlatformChangedFrom(t,name))}</li>`+(seaCalls.has(k)?rrJourneyFerry():'');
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
   if(!updated.bus&&rrRoadAt(updated)){chooseTrain(updated,false,rrTrainReturn?.journey?rrTrainReturn:null);return}
   fillDetails(updated);
  }else{
   if(updated.bus)return;
   const status=rrBoardStatus(updated,viewMode==='arrivals');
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
 'South Radeland':'Radeland-Sud','Southern':'Sud','Cathia':'Cathagne','New Frisia':'Nouvelle-Frise','Marenia':'Marénie','Sylvania':'Sylvanie','Central':'Centre','Cathian':'cathien','Marenian':'marénien','Frisian':'frison','Sylvan':'sylvain','Novanglian':'novanglien',
 'Regio (trial: South Radeland)':'Régional (essai : Radeland-Sud)','Regio on Mainline track':'Régional sur voie de magistrale',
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
 'Stations':'Gares','First aid':'Premiers secours','Pharmacy':'Pharmacie','Business centre':'Centre d’affaires','Changing Places':'Toilettes adaptées avec banc','Baby feeding room':'Espace allaitement','Water fountain':'Fontaine à eau','Pet water point':'Point d’eau pour animaux','Seating':'Places assises','Photo booth':'Photomaton','Ticket machines':'Distributeurs de billets','Defibrillator (AED)':'Défibrillateur (DAE)','Animal relief area':'Espace pour animaux','Drop-off':'Dépose-minute','Staffed first aid room':'Poste de premiers secours','Medicines and toiletries':'Médicaments et produits d’hygiène','Desks, printing and meeting rooms':'Postes de travail, impression et salles de réunion','Origin':'Provenance','Platform':'Voie','Status':'État','Service':'Type de train','Route details':'Détails de la ligne','Route':'Parcours','all stations':'toutes les gares','main stations only':'gares principales uniquement','No more departures today.':'Plus de départs aujourd’hui.','RR Local · 4-car suburban EMU':'RR Banlieue · automotrice de banlieue, 4 voitures','RR Local · two coupled 4-car EMUs':'RR Banlieue · deux automotrices de 4 voitures','Frequent stopping service with wide doors and level boarding.':'Desserte fréquente, portes larges et accès de plain-pied.','Two L4 units at peak times; you cannot walk between the units.':'Deux unités L4 aux heures de pointe ; pas d’intercirculation entre les unités.','Driving cab · multi-purpose area for bicycles, pushchairs and wheelchairs':'Cabine de conduite · espace multifonction pour vélos, poussettes et fauteuils roulants','Priority seats':'Places prioritaires','Level boarding · wheelchair spaces':'Accès de plain-pied · emplacements PMR','Hide earlier stops':'Masquer les arrêts','Out of order':'Hors service','Expected back':'Retour prévu','The lift to the platforms is out of order. Step-free access: ask RR staff for help or use the next station.':'L’ascenseur vers les quais est hors service. Accès de plain-pied : demandez de l’aide au personnel RR ou utilisez la gare suivante.','The escalator is stopped for repairs. Please use the stairs or the lift.':'L’escalier mécanique est arrêté pour réparation. Veuillez utiliser l’escalier ou l’ascenseur.','The accessible toilet is closed for repairs.':'Les toilettes accessibles sont fermées pour réparation.','The toilets are closed for cleaning.':'Les toilettes sont fermées pour nettoyage.','Show earlier stops':'Afficher les arrêts précédents','Help and services':'Aide et services','RR Services':'Services RR','Police':'Police','Mobility assistance':'Assistance PMR','First Class lounge':'Salon Première classe','Lost property':'Objets trouvés','City check-in':'Enregistrement en ville','Cycle parking':'Parking vélos','Family room':'Salle famille','Lockers and staffed bag storage':'Casiers et consigne surveillée','Open 24 hours':'Ouvert 24 h/24','Opening hours':'Horaires d’ouverture','Mainline and high-speed':'Magistrale et grande vitesse','First and last trains':'Premiers et derniers trains','Towards':'Direction','Station':'Gare','Closed':'Fermé','Daily':'Tous les jours','24 hours':'24 h/24','Mon–Fri':'Lun–ven','Saturday':'Samedi','Sunday':'Dimanche','Tickets, travel advice and help with your journey':'Billets, conseils et aide pour votre voyage','Run by the Federal Police':'Assuré par la Police fédérale','Help getting on and off trains':'Aide à la montée et à la descente des trains','For First Class ticket holders':'Réservé aux titulaires d’un billet de Première classe','Items found on trains and at the station':'Objets trouvés dans les trains et en gare','Food and drinks':'Restauration','Left luggage':'Consigne à bagages','Journey from here':'Trajet depuis cette gare','Journey to here':'Trajet vers cette gare','Choose a station':'Choisissez une gare','Plan a journey':'Planifiez un trajet','Major stations':'Grandes gares','Operator':'Transporteur','Services':'Services','Facilities':'Équipements','Choose a From and a To station.':'Choisissez une gare de départ et une gare d’arrivée.',
 'Departure':'Départ','Arrival':'Arrivée','Calling at':'Gares desservies',
 'Radeland time':'Heure du Radeland',
 'Train cancelled':'Train supprimé','Replacement bus':'Car de substitution','Rail replacement bus':'Car de substitution',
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
 'Remove stopover':'Retirer l’arrêt','Via':'Via','Minimum stopover':'Durée minimale de l’arrêt',
 'Minimum stopover in minutes (optional)':'Durée minimale de l’arrêt en minutes (facultatif)',
 'Stopover':'Arrêt prolongé','Stopover at':'Arrêt prolongé à',
 'Choose a via station or remove it.':'Choisissez une gare de passage ou retirez ce champ.',
 'Choose a different station for each stop.':'Choisissez une gare différente pour chaque arrêt.',
 'Swap From and To stations':'Inverser le départ et l’arrivée',
 'View station information':'Voir les informations sur la gare',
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
 if(el.closest('svg,script,style'))return;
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
const RR_WRAP_SEL='.journey-from-station,.journey-to-station,.station-picto-grid .facility>span:not(.fac-icon),.route-stn,.le-side li,.service-dest,.station-name-band,.trainrow .dest,.stop-name,.journey-summary-time .station,.info-grid dd,.fac-note,.fac-detail strong,.rr-card-title,.rr-card-sub,.details-heading h2,.station-svc-name,.route-dep-dest,.jt-station,.jt-towards';
const RR_PHONE_PLACE_SEL='.journey-from-station,.journey-to-station,.route-stn,.le-side li,.service-dest:not(.ring-dest),.station-name-band,.trainrow .dest,.stop-name:not(.stop-cont-text),.journey-summary-time .station,.route-dep-dest,.jt-station,.jt-towards';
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
 if(selectedTrain)return `#train/${e(rrTrainLink(selectedTrain))}/${e(currentStation)}`;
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
function rrApplyHash(){
 const [path,search]=location.hash.replace(/^#/,'').split('?');
 let parts;try{parts=path.split('/').map(decodeURIComponent)}catch(_){return}
 const [kind,...parameters]=parts;if(!kind)return;
 const stationSlots=new Map([['departures',[0]],['arrivals',[0]],['station',[0]],['route',[3]],['local',[1]],['regio',[1]],['train',[1]],['journey',[0,1]]]);
 const formerStationNames=new Map([["Eichenwald an der Hunte","Eichenwald (Hunte)"],["Wildau a.d. Aue","Wildau (Aue)"],["Ahlhausen a.d. Hunte","Ahlhausen (Hunte)"],["Friedrichsfeld a.d. Hunte","Friedrichsfeld (Hunte)"],["Altenwerder a.d. Weide","Altenwerder (Weide)"],["Buchbach a.d. Weide","Buchbach (Weide)"],["Friedrichshude a.d. Weide","Friedrichshude (Weide)"],["Saint-Rémy-au-Breuil","Saint-Rémy-Port"],["Aubremont-Central","Aubremont"],["Binchester Central","Binchester"],["Chatham Central","Chatham"],["Chingyin Central","Fenghua"],["Chungsia Central","Chungsia"],["Ravensford Central","Ravensford"],["Fairden Central","Fairden"],["Greyhope Central","Greyhope"],["Havenbolme Centraal","Havenbolme Hbf"],["Hengchu Central","Hengchu"],["Hiltsbury Central","Hiltsbury"],["Marden Central","Marden"],["Marlbury Central","Marlbury"],["Oakmouth Central","Oakmouth"],["Bayarfort Central","Bayarfort"],["Port-des-Étiers-Central","Port-des-Étiers"],["Wetherby Fell Central","Wetherby"],["Sianning Central","Sianning"],["Somerfield Central","Somerfield St John"],["Southend Central","Southend"],["Fusui Central","Fusui"],["Yungang Central","Yungang"],["Huakou","Shaojou"],["Hanbao","Ningguo"],["Tong’ao","Tong’an"],["Shihlong","Shihcheng"],["Chingyin","Fenghua"],["Somerfield","Somerfield St John"],["Wetherby Fell","Wetherby"],["Pont-des-Saules","Saulce"],["Meadhampton","Meadham"],["Churchminster","Amptonside Minster"],["Blankenhausen","Blankhaus"],["Niederfriedrichshude","Niederhude"],["Alt-Tannhof","Tannhof"],["Eastbank Green","Greenbank"],["Sound Quays","Mapleriver Quays"],["Breakwater","Mapleriver Breakwater"],["Cliffminster","Cliffside"],["Longwall Green","Wallgreen"],["Highstow Common","Highstow"],["Courthouse","Mapleriver Courthouse"],["Riverside Quarter","Mapleriver Riverside"],["Elmley Park","Elmley"],["Elmley Heath","Elmheath"],["New Docklands","Mapleriver Docklands"],["Lishan","Peiting Lishan"],["Shelham Green","Shelham"],["Fenholme Falls","Harrowden Fenholme"],["Weaverscroft","Weavers"],["Green Park","Greenpark"],["Spitalfield","Spital"],["Rushgate Corner","Rushgate"],["Sallowleigh","Sallow"],["Fernthwaite","Fernleigh"],["Old Cothorpe","Cothorpe"],["Mont-aux-Roches","Montroche"],["Vauclair-lès-Mance","Vauclair"],["Neuville-en-Forêt","Neuville"],["Saint-Damase-en-Vire","Damase"],["Pont-Rouge","Pontrouge"],["Pointe-des-Saules","Vindelle-Pointe"],["Anguan","Peiting Anguan"],["Donglin","Peiting Donglin"],["Oakborne","Mapleriver Oakborne"],["Saint-Paul-aux-Chênes","Chêneval"],["Le Couvent Vert","Guérières"],["Saint-Julien-du-Parc","Parquel"],["La Mare Haute","Gaillac"],["Sainte-Marie-aux-Fontaines","Clavan"],["Saint-Nicolas-au-Gué","Maurais"],["Les Taillis du Haut","Faveron"],["Le Noyer Bas","Noyer"],["Sainte-Cécile-des-Saules","Sainte-Cécile"],["La Roche Neuve","Roche"],["Saint-Omer-aux-Prés","Clairvaux"],["Sainte-Cécile-sous-le-Mont","Vaumont"],["Saint-Simon-de-la-Vallée","Vauville"],["Le Parc Vert","Hervy"],["La Maison Rousse","Marignon"],["La Gorce Haute","Persières"],["Val-de-la-Côte","Marsac"],["Le Marché Neuf","Marché"],["Saint-Luc-des-Cours","Rougeux"],["Saint-Luc-du-Clos","Frénières"],["Le Frêne Vert","Bérelles"],["Saint-Fiacre-en-Plaine","Vinac"],["La Bruyère Rousse","Bruyère Rousse"],["Sainte-Agathe-du-Lac","Lacelle"],["Saint-Méen-au-Mont","Vignebois"],["La Coudraie Basse","Cugny"],["Le Bocage Blanc","Bocage"],["Tertre-des-Étangs","Étangneuf"],["Les Prés de la Rive","Prés"],["Les Loges de la Côte","Loges"],["Forge-de-la-Roche","Rochette"],["Le Fief Bas","Fief"],["Saint-Vincent-de-la-Fontaine","Fontenay"],["Chapelle-de-la-Prairie","Préal"],["La Hêtraie Verte","Argac"],["Les Pins du Val","Pinay"],["Sainte-Marthe-du-Clos","Clouet"],["Val-en-Plaine","Garenvaux"],["La Violette Basse","Violette"],["Saint-Mathurin-des-Bois","Bosville"],["Sainte-Suzanne-des-Étangs","Sainte-Suzanne"],["La Gravière Neuve","Gravière Neuve"],["Roche-des-Champs","Champaix"],["Les Carrières du Haut","Belley"],["Tertre-au-Gué","Vaudranval"],["Saint-Nicolas-du-Verger","Vernet"],["La Hêtraie Haute","Remigny"],["Saint-Roch-des-Pins","Pinais"],["Pont-de-la-Noë","Noëlle"],["Le Bourg Roux","Fargas"],["Le Pin Haut","Pignac"],["Sainte-Marthe-des-Étangs","Ormey"],["Tertre-du-Pont","Tertrel"],["Upper Greengate","Greengate"],["Great Alderby","Bayarfort Alderby"],["East Ridgewell","Ridgewell"],["La Côte Rousse","Cavas"],["Saint-Denis-au-Gué","Saint-Denis"],["Les Rives de la Côte","Cotay"],["Maison-de-la-Prairie","Prée"],["West Stoneden","Stoneden"],["Sainte-Barbe-des-Bruyères","Chigneau"],["Les Landes du Val","Chignac"],["Saint-Vincent-de-la-Noë","Nouet"],["Saint-André-du-Moulin","Moulines"],["Sainte-Marthe-des-Vignes","Vignol"],["Les Taillis du Val","Tailloux"],["La Hêtraie Neuve","Hêtraie"],["Les Taillis de la Rive","Masat"],["Saint-Vincent-de-la-Lande","Landry"],["Saint-Aubin-du-Verger","Claval"],["Tertre-des-Prés","Préval"],["Les Meules de la Côte","Cotière"],["Roche-en-Plaine","Aubray"],["Saint-Roch-de-la-Lande","Landreau"],["La Grange Neuve","Grange"],["Saint-Simon-du-Pont","Rouxvaux"],["Saint-Rémy-du-Pré","Saint-Rémy"],["Saint-Simon-du-Mont","Morinval"],["Roche-aux-Ormes","Ormette"],["La Saulaie Blanche","Louvemont"],["Croix-de-la-Roche","Dravieu"],["Saint-Mathurin-au-Bois","Remac"],["La Favière Basse","Charmel"],["Grange-des-Saules","Saulois"],["Les Noyers du Bois","Lavac"],["Bourg-de-la-Vallée","Vallon"],["La Saulaie Verte","Saulaie Verte"],["Fontaine-des-Roches","Fontroche"],["Le Ruisseau Haut","Clérymont"],["Saint-Nicolas-des-Saules","Saulnes"],["Les Rosiers de la Côte","Costes"],["Le Vivier Roux","Durais"],["La Marette Neuve","Marelle"],["Chapelle-des-Étangs","Dancac"],["Sainte-Anne-du-Pré","Présilly"],["Bourg-des-Forges","Ferrières"],["Saint-Luc-aux-Ormes","Rémychamp"],["Saint-Brice-au-Mont","Blével"],["Saint-Roch-du-Val","Vaucroix"],["Bourg-de-la-Prairie","Rémycourt"],["Bourg-des-Vignes","Vigneul"],["Saint-Michel-de-la-Roche","Cheviers"],["Saint-Louis-des-Sources","Evance"],["La Noue Verte","Marignay"],["Les Basses du Haut","Fauon"],["Saint-Méen-de-la-Vallée","Crécyvaux"],["Pont-des-Prés","Pradeaux"],["Saint-Éloi-des-Roses","Rozay"],["Sainte-Cécile-du-Gué","Guéroux"],["La Pâture Neuve","Pâture"],["La Côte Neuve","Audès"],["Saint-Méen-au-Pont","Férey"],["Les Chênes du Val","Souan"],["La Coudraie Verte","Draveau"],["Le Vivier Neuf","Viviers"],["Le Lavoir Blanc","Daviers"],["Le Coteau Haut","Hérimont"],["Sainte-Barbe-du-Gué","Silvey"],["Le Lavoir Bas","Ronieu"],["Chapelle-du-Pont","Herbebois"],["Sainte-Hélène-de-la-Motte","Mottay"],["Saint-Méen-de-la-Borne","Bournel"],["Saint-Martin-du-Verger","Vergeret"],["Anse-des-Chênes","Chênel"],["Croix-du-Verger","Vergne"],["Lower Kingby","Kingby"],["Saint-Simon-de-la-Lande","Charnat"],["Saint-Benoît-en-Plaine","Plancy"],["Le Noyer Neuf","Garenval"],["Manoir-des-Étangs","Étangs-du-Manoir"],["Saint-Nicolas-aux-Prés","Saint-Nicolas"],["Saint-Joseph-des-Pins","Maurance"],["Saint-Hubert-de-la-Noë","Salan"],["Pont-du-Bocage","Bocquet"],["Roche-au-Pont","Tournal"],["Fontaine-de-la-Roche","Renanpont"],["Saint-Laurent-des-Sources","Linières"],["Le Bocage Vert","Bertrel"],["Saint-Paul-du-Hameau","Hamelot"],["Saint-Paul-au-Breuil","Brevais"],["Port-de-la-Dune","Dunel"],["Saint-Hubert-de-la-Combe","Comberolles"],["Saint-Hubert-des-Champs","Crécyval"],["Le Bourg Bas","Crécypont"],["Les Pierres du Val","Valmer"],["La Prée Haute","Herbepont"],["Saint-Luc-du-Bocage","Drouy"],["Saint-Fiacre-du-Gué","Tourneux"],["Sainte-Croix-au-Pont","Gassonne"],["Sainte-Croix-du-Val","Croisval"],["Les Tilleuls du Haut","Noriers"],["Hameau-de-la-Garenne","Lucet"],["Saint-Rémy-des-Aulnes","Aunelle"],["La Vigne Rousse","Bussiey"],["Saint-Vincent-sous-le-Bois","Boisseau"],["Saint-Rémy-du-Hameau","Hamon"],["East Highmill","Highmill"],["Chapelle-au-Gué","Villonmont"],["Le Prieuré Roux","Moretieu"],["Saint-Paul-de-la-Combe","Combert"],["La Hêtraie Basse","Ménieu"],["Val-du-Mont","Gonnon"],["Les Bruyères de la Rive","Fresnechamp"],["Sainte-Marthe-aux-Fontaines","Fontvieil"],["Aventhwaite","Rellmouth Aventhwaite"],["Le Four Neuf","Four"],["Manoir-au-Pont","Villoncourt"],["Roche-du-Parc","Moretel"],["Chapelle-des-Vignes","Vigneux"],["Grange-au-Pont","Charmet"],["La Calade Verte","Calade"],["Le Breuil Bas","Breuil"],["Les Coteaux de la Rive","Cléryval"],["Saint-André-du-Tertre","Tertreau"],["Les Prés du Bois","Rivan"],["Le Coteau Roux","Coteau"],["Saint-Laurent-des-Pins","Pinson"],["Les Fossés du Bois","Peras"],["Forge-des-Prés","Forget"],["Saint-Rémy-de-la-Prairie","Fontey"],["La Gravière Rousse","Gravière"],["Saint-Julien-du-Tertre","Brégan"],["Les Sources du Haut","Hautes Sources"],["Saint-Méen-de-la-Motte","Mottier"],["Les Loges du Val","Loinpont"],["Sainte-Marthe-de-la-Prairie","Prailles"],["Saint-Michel-de-la-Borne","Bornet"],["Saint-Denis-au-Breuil","Vallac"],["Saint-Omer-du-Pont","Pontenay"],["Saint-Aubin-au-Clos","Neuvepont"],["Cour-des-Vignes","Vignet"],["Saint-Michel-sous-le-Mont","Solbois"],["Saint-Mathurin-de-la-Vallée","Mathurin"],["La Cadène Basse","Ternel"],["La Maison Verte","Maison"],["Mont-aux-Fontaines","Fontenelle"],["Le Champ Neuf","Champagnac"],["Moulin-de-la-Combe","Combel"],["Tertre-aux-Fontaines","Vignechamp"],["Les Viviers du Bois","Castay"],["Les Granges du Haut","Granges"],["Saint-Roch-de-la-Borne","Bornes"],["Roche-de-la-Garenne","Bessières"],["Le Tertre Blanc","Moreton"],["Tertre-au-Mont","Arlécourt"],["Saint-Louis-au-Pont","Auzon"],["La Hêtraie Rousse","Solpont"],["Sainte-Anne-du-Clos","Fonton"],["Chapelle-du-Pré","Pradoux"],["Tertre-en-Plaine","Plainville"],["Saint-Louis-des-Saules","Saules"],["Saint-Julien-du-Hameau","Saint-Julien"],["Chapelle-aux-Chênes","Ormières"],["Maison-au-Gué","Guérigny"],["Les Mauves du Haut","Casteux"],["La Forêt Basse","Mortey"],["Saint-Fiacre-du-Hameau","Herbecourt"],["Saint-Paul-des-Forges","Ferrigny"],["Prieuré-au-Mont","Montail"],["Moulin-des-Étangs","Estang"],["Saint-Paul-sous-le-Bois","Claveux"],["Saint-Denis-du-Moulin","Rémiers"],["Les Ajoncs du Val","Vaucourt"],["Sainte-Agathe-du-Bourg","Auffray"],["Saint-Brice-de-la-Noë","Noës"],["Sainte-Hélène-du-Hameau","Gailliers"],["Saint-Gilles-du-Clos","Puisey"],["Le Parc Roux","Remet"],["Le Moulin Blanc","Cornecourt"],["Saint-Jean-des-Sources","Saint-Jean"],["Pont-au-Breuil","Breuville"],["Clos-du-Bourg","Clareau"],["Bourg-des-Bois","Bourville"],["Les Prés du Val","Pinac"],["Le Verger Neuf","Verger"],["Le Clos Vert","Orvigny"],["Saint-Gilles-des-Cours","Courson"],["Cour-du-Moulin","Moulot"],["Le Pré Roux","Pré"],["Le Prieuré Vert","Aubérières"],["Saint-Florent-du-Val","Valbrun"],["Mont-des-Champs","Jouanel"],["Saint-Alban-des-Sources","Faural"],["La Poterie Blanche","Bernémont"],["Le Perron Blanc","Landemont"],["Le Pont Roux","Varon"],["Les Pins de la Côte","Pins"],["Forge-de-la-Fontaine","Livance"],["Fontaine-du-Parc","Mauran"],["Le Marché Vert","Givranval"],["Les Vignes du Val","Valençot"],["Mont-sous-le-Bois","Boisard"],["Saint-Julien-du-Moulin","Moulinard"],["Saint-Méen-de-la-Noë","Nouette"],["Saint-Roch-du-Parc","Corbay"],["La Vallée Haute","Vaupré"],["La Favière Haute","Closières"],["Saint-Hilaire-de-la-Lande","Landelle"],["Saint-Étienne-de-la-Borne","Loubigny"],["Saint-Luc-aux-Chênes","Chênois"],["Les Meules du Bois","Férigny"],["Saint-Simon-sous-le-Mont","Cambrieu"],["Les Saules du Bois","Jossanpont"],["La Cadène Haute","Thierret"],["Saint-Fiacre-au-Breuil","Breuillac"],["Roche-de-la-Prairie","Marçac"],["Saint-Rémy-de-la-Côte","Moretey"],["Saint-Joseph-sous-le-Bois","Flavac"],["Les Viviers de la Côte","Jouany"],["Hameau-en-Plaine","Plaines"],["La Prairie Blanche","Prat"],["Saint-Méen-aux-Ormes","Baldrigny"],["Le Colombier Neuf","Bienbois"],["Grange-des-Prés","Louvecourt"],["Saint-Alban-du-Tertre","Tertret"],["Mont-des-Landes","Baudoncourt"],["Le Buisson Blanc","Douel"],["Les Rosiers du Bois","Bertinpont"],["Saint-Louis-du-Bocage","Gouran"],["Forge-du-Val","Vaux"],["Saint-André-des-Bois","Charnal"],["Saint-Benoît-des-Roches","Vallal"],["Le Ruisseau Blanc","Ardan"],["La Grange Haute","Lagance"],["Le Clos Roux","Closeaux"],["Saint-Julien-du-Bourg","Bourguet"],["La Chapelle Rousse","Chapelle"],["Bourg-aux-Prés","Drémigny"],["Sainte-Suzanne-de-la-Roche","Corbigny"],["La Masure Blanche","Cherel"],["Le Plessis Roux","Plessis"],["Cour-de-la-Motte","Villarday"],["Saint-Aubin-de-la-Roche","Gailley"],["Les Chênes de la Rive","Chesnette"],["Fontaine-des-Roses","Rozet"],["La Roseraie Basse","Roseraie Basse"],["Les Grèves de la Côte","Cotel"],["Saint-Florent-du-Bocage","Bochet"],["La Source Rousse","Blaneau"],["Le Couvent Roux","Crépigny"],["Saint-Florent-des-Prés","Savey"],["Lower Cotterbeck","Bayarfort Cotterbeck"],["Little Marshstoke","Marshstoke"],["Lower Stoneholm","Stoneholm"],["Whiteborough","Amptonside Whitbury"],["Richepont-en-Brenne","Brennepont"],["Fleurbois-en-Indre","Fleurbois"],["Sarpont-en-Ourse","Sarpont"],["Villeneuve-en-Orne","Villeneuve"],["Bonange-en-Aure","Bonange"],["Malvillers-en-Brenne","Malvillers"],["Fresnevigne-le-Bas","Basse-Fresnevigne"],["Rougerive-en-Orne","Rougerive"],["Plaineferté-la-Forêt","Plaineferté"],["Les Basses du Bois","Basses du Bois"],["Les Granges du Val","Granges du Val"],["Les Mauves du Bois","Mauves du Bois"],["Les Bruyères","Bruyères Hautes"],["La Forêt Verte","Forêt Verte"],["La Prée Basse","Prée Basse"],["Braucourt-sur-Lisle","Braucourt"],["Les Meules du Haut","Meules-du-Haut"],["La Vallée Basse","Vallée Basse"],["La Côte Verte","Côte Verte"],["Les Chênes du Haut","Hautchêne"],["Dornac-en-Coteaux","Dornac"],["Les Chênes","Chênes"],["Les Clayes du Haut","Clayes du Haut"],["Le Hêtre Bas","Hêtre Bas"],["Le Colombier Haut","Colombier Haut"],["La Grange Verte","Grange Verte"],["Châteauange-en-Mer","Châteauange"],["Les Barres du Haut","Barres du Haut"],["La Fontaine Neuve","Fontaine Neuve"],["Les Saules","Sauleraie"],["Saint-Simon-du-Bourg","Saint-Simon"],["Saint-Julien-au-Mont","Julienmont"],["Les Barres","Barres"],["Saint-Nicolas-au-Mont","Nicolay"],["La Motte Blanche","Motte Blanche"],["Le Ruisseau Vert","Ruisseau Vert"],["Grandville-le-Haut","Haute-Grandville"],["Marville-le-Haut","Haute-Marville"],["Sarnac-en-Indre","Sarnac"],["Le Pré Blanc","Pré Blanc"],["La Cadène Verte","Cadène Verte"],["Les Roches du Bois","Roches-du-Bois"],["Les Roches","Roches Blanches"],["La Combe Rousse","Combe Rousse"],["Havenbolme","Havenbolme Hbf"],["Schwarzfeld am See","Schwarzsee"],["Saint-Aubin-sur-Plaine","Aubin"],["Saint-Roch-en-Orne","Saint-Roch"],["Le Launayeau","Launet"],["Le Saintigny","Saintigny"],["Sainte-Suzanne-du-Pré","Suzanne"],["Saint-Omer-des-Bois","Saint-Omer"],["La Palisse Haute","Palisse Haute"],["Les Vigneerie","Vignerie"],["La Saintans","Saintans"],["L’Aubeans","Aubans"],["La Douceac","Doussac"],["Le Hameau","Hameau"],["La Vigne Haute","Vigne Haute"],["Le Pin","Pin"],["La Grandignac","Grandillac"],["La Lormignac","Lormontel"],["Les Champs du Val","Champs-du-Val"],["La Prairie Rousse","Prairie Rousse"],["Les Mousseaux","Mousselles"],["La Courcyonne","Courçon"],["Le Hautac","Hautac"],["Les Fontouze","Fontourel"],["La Mare","Mare"],["Le Clairigny","Clairvalon"],["Les Bruneille","Bruneil"],["Le Frêne","Frêne"],["Les Hautes Dunes","Hautes Dunes"],["Le Monterie","Monterie"],["Les Petitec","Petitval"],["La Mousseelle","Mousselière"],["Le Champ Roux","Champ Roux"],["L’Ormeelle","Ormelle"],["La Vieilleonne","Vielmont"],["La Favière","Favière"],["La Gravière Basse","Gravière Basse"],["Le Roserie","Roseraine"],["Les Clairaux","Clairchâtel"],["Le Hameau Vert","Hameau Vert"],["Le Launayans","Launans"],["Le Montille","Montillon"],["Pont des Saules","Saulce"],["Cap du Moulin","Cap-du-Moulin"],["Pont des Érables","Pont-des-Érables"],["Rivière aux Roches","Rivière-aux-Roches"],["Mont aux Roches","Montroche"],["Pointe des Saules","Vindelle-Pointe"],["Plainesault Centre","Plainesault-Centre"],["Ribeauvillé Faubourg","Ribeauvillé-Faubourg"],["Saint-Félix Centre","Saint-Félix-Centre"],["Lac des Prés","Lac-des-Prés"],["Cap aux Roches","Cap-aux-Roches"],["Gué aux Outardes","Gué-aux-Outardes"],["Cap aux Hérons","Cap-aux-Hérons"],["Grosvoisin Centre","Grosvoisin-Centre"],["Pont aux Pins","Pont-aux-Pins"],["Pointe des Érables","Pointe-des-Érables"],["Cap des Érables","Cap-des-Érables"],["Mont des Prés","Mont-des-Prés"],["Pont aux Hérons","Pont-aux-Hérons"],["Gué des Saules","Gué-des-Saules"],["Port aux Hérons","Port-aux-Hérons"],["Neufpont Centre","Neufpont-Centre"],["Pont des Cèdres","Pont-des-Cèdres"],["Saint-Paul aux Chênes","Chêneval"],["Saint-Julien du Parc","Parquel"],["Sainte-Marie aux Fontaines","Clavan"],["Saint-Nicolas au Gué","Maurais"],["Sainte-Cécile des Saules","Sainte-Cécile"],["Saint-Omer aux Prés","Clairvaux"],["Sainte-Cécile sous le Mont","Vaumont"],["Saint-Simon de la Vallée","Vauville"],["Val de la Côte","Marsac"],["Saint-Luc des Cours","Rougeux"],["Saint-Luc du Clos","Frénières"],["Hameau du Tertre","Hameau-du-Tertre"],["Sainte-Agathe du Lac","Lacelle"],["Saint-Méen au Mont","Vignebois"],["Tertre des Étangs","Étangneuf"],["Forge de la Roche","Rochette"],["Saint-Vincent de la Fontaine","Fontenay"],["Chapelle de la Prairie","Préal"],["Sainte-Marthe du Clos","Clouet"],["Saint-Mathurin des Bois","Bosville"],["Sainte-Suzanne des Étangs","Sainte-Suzanne"],["Roche des Champs","Champaix"],["Tertre au Gué","Vaudranval"],["Saint-Nicolas du Verger","Vernet"],["Saint-Roch des Pins","Pinais"],["Saint-Alban du Gué","Saint-Alban-du-Gué"],["Pont de la Noë","Noëlle"],["Sainte-Marthe des Étangs","Ormey"],["Tertre du Pont","Tertrel"],["Saint-Denis au Gué","Saint-Denis"],["Saint-Julien au Mont","Julienmont"],["Maison de la Prairie","Prée"],["Sainte-Barbe des Bruyères","Chigneau"],["Sainte-Croix au Bois","Sainte-Croix-au-Bois"],["Saint-Vincent de la Noë","Nouet"],["Saint-André du Moulin","Moulines"],["Sainte-Marthe des Vignes","Vignol"],["Saint-Rémy au Breuil","Saint-Rémy-au-Breuil"],["Saint-Vincent de la Lande","Landry"],["Saint-Aubin du Verger","Claval"],["Tertre des Prés","Préval"],["Saint-Roch de la Lande","Landreau"],["Saint-Simon du Pont","Rouxvaux"],["Saint-Rémy du Pré","Saint-Rémy"],["Saint-Simon du Mont","Morinval"],["Roche aux Ormes","Ormette"],["Croix de la Roche","Dravieu"],["Saint-Mathurin au Bois","Remac"],["Grange des Saules","Saulois"],["Saint-Gilles du Parc","Saint-Gilles-du-Parc"],["Bourg de la Vallée","Vallon"],["Fontaine des Roches","Fontroche"],["Saint-Nicolas des Saules","Saulnes"],["Chapelle des Étangs","Dancac"],["Saint-Jean au Clos","Saint-Jean-au-Clos"],["Sainte-Anne du Pré","Présilly"],["Bourg des Forges","Ferrières"],["Saint-Luc aux Ormes","Rémychamp"],["Saint-Brice au Mont","Blével"],["Saint-Roch du Val","Vaucroix"],["Bourg de la Prairie","Rémycourt"],["Bourg des Vignes","Vigneul"],["Saint-Michel de la Roche","Cheviers"],["Saint-Louis des Sources","Evance"],["Saint-Méen de la Vallée","Crécyvaux"],["Pont des Prés","Pradeaux"],["Grand Rosans","Grand-Rosans"],["Saint-Éloi des Roses","Rozay"],["Sainte-Cécile du Gué","Guéroux"],["Saint-Méen au Pont","Férey"],["Sainte-Barbe du Gué","Silvey"],["Chapelle du Pont","Herbebois"],["Sainte-Hélène de la Motte","Mottay"],["Saint-Méen de la Borne","Bournel"],["Saint-Martin du Verger","Vergeret"],["Anse des Chênes","Chênel"],["Croix du Verger","Vergne"],["Saint-Simon de la Lande","Charnat"],["Manoir des Étangs","Étangs-du-Manoir"],["Saint-Nicolas aux Prés","Saint-Nicolas"],["Saint-Joseph des Pins","Maurance"],["Saint-Hubert de la Noë","Salan"],["Pont du Bocage","Bocquet"],["Roche au Pont","Tournal"],["Saint-Simon du Bourg","Saint-Simon"],["Fontaine de la Roche","Renanpont"],["Saint-Laurent des Sources","Linières"],["Saint-Paul du Hameau","Hamelot"],["Saint-Paul au Breuil","Brevais"],["Port de la Dune","Dunel"],["Saint-Hubert de la Combe","Comberolles"],["Saint-Hubert des Champs","Crécyval"],["Saint-Louis du Mont","Saint-Louis-du-Mont"],["Saint-Luc du Bocage","Drouy"],["Saint-Fiacre du Gué","Tourneux"],["Sainte-Croix au Pont","Gassonne"],["Sainte-Croix du Val","Croisval"],["Hameau de la Garenne","Lucet"],["Saint-Rémy des Aulnes","Aunelle"],["Saint-Vincent sous le Bois","Boisseau"],["Saint-Rémy du Hameau","Hamon"],["Chapelle au Gué","Villonmont"],["Saint-Paul de la Combe","Combert"],["Val du Mont","Gonnon"],["Sainte-Marthe aux Fontaines","Fontvieil"],["Manoir au Pont","Villoncourt"],["Roche du Parc","Moretel"],["Chapelle des Vignes","Vigneux"],["Grange au Pont","Charmet"],["Saint-André du Tertre","Tertreau"],["Saint-Laurent des Pins","Pinson"],["Cour du Tertre","Cour-du-Tertre"],["Forge des Prés","Forget"],["Petit Fontac","Petit-Fontac"],["Saint-Rémy de la Prairie","Fontey"],["Saint-Julien du Tertre","Brégan"],["Saint-Méen de la Motte","Mottier"],["Sainte-Marthe de la Prairie","Prailles"],["Saint-Michel de la Borne","Bornet"],["Saint-Denis au Breuil","Vallac"],["Saint-Omer du Pont","Pontenay"],["Saint-Aubin au Clos","Neuvepont"],["Cour des Vignes","Vignet"],["Saint-Michel sous le Mont","Solbois"],["Saint-Mathurin de la Vallée","Mathurin"],["Saint-Denis du Val","Saint-Denis-du-Val"],["Mont aux Fontaines","Fontenelle"],["Moulin de la Combe","Combel"],["Tertre aux Fontaines","Vignechamp"],["Saint-Roch de la Borne","Bornes"],["Saint-Nicolas au Mont","Nicolay"],["Roche de la Garenne","Bessières"],["Tertre au Mont","Arlécourt"],["Saint-Louis au Pont","Auzon"],["Sainte-Anne du Clos","Fonton"],["Chapelle du Pré","Pradoux"],["Saint-Louis des Saules","Saules"],["Saint-Julien du Hameau","Saint-Julien"],["Chapelle aux Chênes","Ormières"],["Maison au Gué","Guérigny"],["Saint-Fiacre du Hameau","Herbecourt"],["Saint-Paul des Forges","Ferrigny"],["Prieuré au Mont","Montail"],["Moulin des Étangs","Estang"],["Saint-Paul sous le Bois","Claveux"],["Saint-Denis du Moulin","Rémiers"],["Sainte-Agathe du Bourg","Auffray"],["Saint-Brice de la Noë","Noës"],["Sainte-Hélène du Hameau","Gailliers"],["Saint-Gilles du Clos","Puisey"],["Saint-Jean des Sources","Saint-Jean"],["Pont au Breuil","Breuville"],["Grand Petitac","Grand-Petitac"],["Clos du Bourg","Clareau"],["Bourg des Bois","Bourville"],["Petit Saveau","Petit-Saveau"],["Saint-Gilles des Cours","Courson"],["Cour du Moulin","Moulot"],["Grand Riveelle","Grand-Riveelle"],["Saint-Florent du Val","Valbrun"],["Mont des Champs","Jouanel"],["Saint-Alban des Sources","Faural"],["Forge de la Fontaine","Livance"],["Fontaine du Parc","Mauran"],["Mont sous le Bois","Boisard"],["Saint-Julien du Moulin","Moulinard"],["Saint-Méen de la Noë","Nouette"],["Saint-André du Hameau","Saint-André-du-Hameau"],["Saint-Roch du Parc","Corbay"],["Petit Vauy","Petit-Vauy"],["Grand Courcyec","Grand-Courcyec"],["Petit Lormaine","Petit-Lormaine"],["Grand Lormonne","Grand-Lormonne"],["Petit Saverie","Petit-Saverie"],["Petit Fleury","Petit-Fleury"],["Petit Grandy","Petit-Grandy"],["Grand Vauans","Grand-Vauans"],["Saint-Hilaire de la Lande","Landelle"],["Saint-Étienne de la Borne","Loubigny"],["Saint-Luc aux Chênes","Chênois"],["Saint-Simon sous le Mont","Cambrieu"],["Saint-Fiacre au Breuil","Breuillac"],["Roche de la Prairie","Marçac"],["Saint-Rémy de la Côte","Moretey"],["Saint-Joseph sous le Bois","Flavac"],["Petit Petity","Petit-Petity"],["Petit Vieilleac","Petit-Vieilleac"],["Saint-Méen aux Ormes","Baldrigny"],["Saint-Aubin au Breuil","Saint-Aubin-au-Breuil"],["Grange des Prés","Louvecourt"],["Petit Rosans","Petit-Rosans"],["Saint-Alban du Tertre","Tertret"],["Mont des Landes","Baudoncourt"],["Saint-Louis du Bocage","Gouran"],["Forge du Val","Vaux"],["Saint-André des Bois","Charnal"],["Saint-Benoît des Roches","Vallal"],["Chapelle au Mont","Chapelle-au-Mont"],["Saint-Julien du Bourg","Bourguet"],["Bourg aux Prés","Drémigny"],["Sainte-Suzanne de la Roche","Corbigny"],["Cour de la Motte","Villarday"],["Saint-Aubin de la Roche","Gailley"],["Fontaine des Roses","Rozet"],["Saint-Florent du Bocage","Bochet"],["Saint-Florent des Prés","Savey"],["Grand Fontelle","Grand-Fontelle"],["Petit Sauleans","Petit-Sauleans"],["Les Étangs","Étangs-du-Manoir"],["Le Noyer","Noyer"],["La Roche","Roche"],["La Maison","Maison"],["Le Verger","Verger"],["La Calade","Calade"],["Le Pré","Pré"],["La Chapelle","Chapelle"],["Le Plessis","Plessis"],["Le Marché","Marché"],["La Roseraie","Roseraie Basse"],["Les Pins","Pins"],["La Bruyère","Bruyère Rousse"],["La Saulaie","Saulaie Verte"],["Le Bocage","Bocage"],["Les Prés","Prés"],["Les Loges","Loges"],["La Pâture","Pâture"],["Le Fief","Fief"],["Les Granges","Granges"],["La Grange","Grange"],["Les Sources","Hautes Sources"],["La Violette","Violette"],["Le Coteau","Coteau"],["La Gravière","Gravière Neuve"],["La Hêtraie","Hêtraie"],["Le Four","Four"],["Windale Vindelle","Vindelle-Central"],["Havenbolme Auenfels","Auenfels"],["Havenbolme Schönfurt","Schönfurt"],["Havenbolme Ahlbrück","Ahlbrück"],["Havenbolme Blankenhausen","Blankhaus"],["Havenbolme Niederfriedrichshude","Niederhude"],["Havenbolme Hagenhude","Hagenhude"],["Havenbolme Brandtal","Brandtal"],["Havenbolme Alt-Tannhof","Tannhof"],["Havenbolme Königleben","Königleben"],["Windale Longignac","Longignac"],["Windale Richepont","Richepont"],["Windale Montroche","Montroche"],["Windale Vauclair","Vauclair"],["Windale Rochebois","Rochebois"],["Windale Neuville","Neuville"],["Windale Saint-Damase","Damase"],["Windale Richeroche","Richeroche"],["Windale Pont-Rouge","Pontrouge"],["Windale Dorières","Dorières"],["Windale Bellemont","Bellemont"],["Windale Bonville","Bonville"],["Windale La Pointe","Vindelle-Pointe"],["Amptonside Meadhampton","Meadham"],["Amptonside Churchminster","Amptonside Minster"],["Havenbolme-Blankenhausen","Blankhaus"],["Havenbolme-Niederfriedrichshude","Niederhude"],["Havenbolme-Alt-Tannhof","Tannhof"],["Mapleriver Eastbank Green","Greenbank"],["Mapleriver Sound Quays","Mapleriver Quays"],["Mapleriver Cliffminster","Cliffside"],["Mapleriver Longwall Green","Wallgreen"],["Mapleriver Highstow Common","Highstow"],["Mapleriver Riverside Quarter","Mapleriver Riverside"],["Mapleriver Elmley Park","Elmley"],["Mapleriver Elmley Heath","Elmheath"],["Mapleriver New Docklands","Mapleriver Docklands"],["Prinsburg Shelham Green","Shelham"],["Harrowden Fenholme Falls","Harrowden Fenholme"],["Prinsburg Weaverscroft","Weavers"],["Prinsburg Green Park","Greenpark"],["Somerfield Spitalfield","Spital"],["Somerfield Rushgate Corner","Rushgate"],["Somerfield Sallowleigh","Sallow"],["Somerfield Fernthwaite","Fernleigh"],["Somerfield Old Cothorpe","Cothorpe"],["Vindelle-Saint-Damase","Damase"],["Vindelle-Pont-Rouge","Pontrouge"],["Bayarfort Upper Greengate","Greengate"],["Bayarfort Great Alderby","Bayarfort Alderby"],["Bayarfort East Ridgewell","Ridgewell"],["Bayarfort West Stoneden","Stoneden"],["Bayarfort Lower Kingby","Kingby"],["Bayarfort East Highmill","Highmill"],["Bayarfort Lower Cotterbeck","Bayarfort Cotterbeck"],["Bayarfort Little Marshstoke","Marshstoke"],["Bayarfort Lower Stoneholm","Stoneholm"],["Amptonside Whiteborough","Amptonside Whitbury"],["Chênes du Haut","Hautchêne"],["Champs du Val","Champs-du-Val"],["Meules du Haut","Meules-du-Haut"],["Roches du Bois","Roches-du-Bois"],["Étangs du Manoir","Étangs-du-Manoir"],["Mapleriver Westgate","Westgate"],["Mapleriver Churchfield","Churchfield"],["Mapleriver Greenbank","Greenbank"],["Peiting Chingma","Chingma"],["Peiting Meijing","Meijing"],["Amptonside Rockbridge","Rockbridge"],["Amptonside Leewell","Leewell"],["Amptonside Wolfcote","Wolfcote"],["Amptonside Welstow","Welstow"],["Amptonside Flaxwood","Flaxwood"],["Amptonside Deanside","Deanside"],["Amptonside Fordridge","Fordridge"],["Amptonside Fenwell","Fenwell"],["Amptonside Dunbeck","Dunbeck"],["Amptonside Meadham","Meadham"],["Amptonside Kenton","Kenton"],["Amptonside Stancote","Stancote"],["Amptonside Brookwick","Brookwick"],["Amptonside Linwood","Linwood"],["Amptonside Falcombe","Falcombe"],["Amptonside Eastcote","Eastcote"],["Chungsia Fangbao","Fangbao"],["Havenbolme-Auenfels","Auenfels"],["Havenbolme-Schönfurt","Schönfurt"],["Havenbolme-Ahlbrück","Ahlbrück"],["Havenbolme-Blankhaus","Blankhaus"],["Havenbolme-Niederhude","Niederhude"],["Havenbolme-Hagenhude","Hagenhude"],["Havenbolme-Brandtal","Brandtal"],["Havenbolme-Tannhof","Tannhof"],["Havenbolme-Königleben","Königleben"],["Hiltsbury Marshden","Marshden"],["Hiltsbury Millfield","Millfield"],["Hiltsbury Corvencombe","Corvencombe"],["Hiltsbury Crowden","Crowden"],["Hiltsbury Ivyholt","Ivyholt"],["Hiltsbury Flintton","Flintton"],["Hiltsbury Goldlow","Goldlow"],["Hiltsbury Wychley","Wychley"],["Hiltsbury Abbotsdale","Abbotsdale"],["Hiltsbury Maplehill","Maplehill"],["Hiltsbury Wrenborough","Wrenborough"],["Hiltsbury Sheafhurst","Sheafhurst"],["Hiltsbury Rillfield","Rillfield"],["Hiltsbury Southforth","Southforth"],["Hiltsbury Norstead","Norstead"],["Hiltsbury Denthorpe","Denthorpe"],["Hiltsbury Lavmouth","Lavmouth"],["Hiltsbury Halworth","Halworth"],["Hiltsbury Limeside","Limeside"],["Hiltsbury Ploverstoke","Ploverstoke"],["Mapleriver Yewcote","Yewcote"],["Mapleriver Cliffside","Cliffside"],["Mapleriver Kellow","Kellow"],["Mapleriver Magdalen","Magdalen"],["Mapleriver Sainsbury","Sainsbury"],["Mapleriver Elmley","Elmley"],["Mapleriver Elmheath","Elmheath"],["Mapleriver Heathbrook","Heathbrook"],["Mapleriver Waterby","Waterby"],["Mapleriver Highstow","Highstow"],["Mapleriver Longwall","Longwall"],["Mapleriver Cresstow","Cresstow"],["Mapleriver Eastbank","Eastbank"],["Peiting Yuekou","Yuekou"],["Peiting Shichi","Shichi"],["Peiting Gongchen","Gongchen"],["Peiting Hongwan","Hongwan"],["Peiting Kangpo","Kangpo"],["Peiting Shinhua","Shinhua"],["Peiting Chinpu","Chinpu"],["Peiting Tongwei","Tongwei"],["Peiting Beiyuan","Beiyuan"],["Peiting Jiantan","Jiantan"],["Peiting Jihcheng","Jihcheng"],["Peiting Wenan","Wenan"],["Peiting Wanshou","Wanshou"],["Peiting Dingshan","Dingshan"],["Peiting Huayan","Huayan"],["Peiting Judian","Judian"],["Peiting Shinguo","Shinguo"],["Peiting Linggu","Linggu"],["Peiting Liushu","Liushu"],["Peiting Jingyin","Jingyin"],["Peiting Guangtou","Guangtou"],["Peiting Huangyun","Huangyun"],["Peiting Jinmen","Jinmen"],["Peiting Guo’an","Guo’an"],["Peiting Heping","Heping"],["Peiting Tiecha","Tiecha"],["Peiting Meiguan","Meiguan"],["Peiting Hengba","Hengba"],["Peiting Nantang","Nantang"],["Peiting Shinglong","Shinglong"],["Peiting Songfeng","Songfeng"],["Bayarfort Threeshaw","Threeshaw"],["Bayarfort Marshstoke","Marshstoke"],["Bayarfort Moorden","Moorden"],["Bayarfort Greengate","Greengate"],["Bayarfort Stratwall","Stratwall"],["Bayarfort Timberworth","Timberworth"],["Bayarfort Deepbeck","Deepbeck"],["Bayarfort Kingby","Kingby"],["Bayarfort Highmill","Highmill"],["Bayarfort Pearhill","Pearhill"],["Bayarfort Timberhill","Timberhill"],["Bayarfort Moorstead","Moorstead"],["Bayarfort Southvale","Southvale"],["Bayarfort Ridgewell","Ridgewell"],["Bayarfort Stoneden","Stoneden"],["Bayarfort Stoneholm","Stoneholm"],["Prinsburg Penwick","Penwick"],["Prinsburg Willowmead","Willowmead"],["Prinsburg Baltimore","Baltimore"],["Prinsburg Abbotsford","Abbotsford"],["Prinsburg Amberby","Amberby"],["Prinsburg Shelham","Shelham"],["Prinsburg Poplarworth","Poplarworth"],["Prinsburg Ryehurst","Ryehurst"],["Sianning Linshan","Linshan"],["Sianning Chudian","Chudian"],["Sianning Fenggang","Fenggang"],["Sianning Danyun","Danyun"],["Somerfield Spital","Spital"],["Somerfield Cothorpe","Cothorpe"],["Somerfield Stoneham","Stoneham"],["Somerfield Rushgate","Rushgate"],["Somerfield Foxdon","Foxdon"],["Somerfield Sudmere","Sudmere"],["Somerfield Sallow","Sallow"],["Somerfield Elmford","Elmford"],["Somerfield Goldshaw","Goldshaw"],["Somerfield Fernleigh","Fernleigh"],["Vindelle-Vauclair","Vauclair"],["Vindelle-Rochebois","Rochebois"],["Vindelle-Neuville","Neuville"],["Vindelle-Damase","Damase"],["Vindelle-Richeroche","Richeroche"],["Vindelle-Pontrouge","Pontrouge"],["Vindelle-Montroche","Montroche"],["Vindelle-Richepont","Richepont"],["Vindelle-Longignac","Longignac"],["Vindelle-Bonville","Bonville"],["Vindelle-Dorières","Dorières"],["Vindelle-Bellemont","Bellemont"],["Yenchia Jaolong","Jaolong"],["Yenchia Kanglin","Kanglin"],["Yenchia Yuetang","Yuetang"],["Yenchia Runlong","Runlong"],["Yenchia Shingjen","Shingjen"],["Mapleriver Redshaw","Redshaw"],["Mapleriver Barkridge","Barkridge"],["Mapleriver Langcote","Langcote"],["Prinsburg Heathwood","Heathwood"],["Prinsburg Marlborough","Marlborough"],["Prinsburg Bramden","Bramden"],["Prinsburg Weavers","Weavers"],["Prinsburg Westminster","Westminster"],["Prinsburg Friththorpe","Friththorpe"],["Prinsburg Sumwell","Sumwell"],["Prinsburg Greenpark","Greenpark"],["Mapleriver Crowbury","Crowbury"],["Mapleriver Oldwick","Oldwick"],["Peiting Yunchang","Yunchang"],["Prinsburg Harden","Harden"],["Peiting Guanghua","Guanghua"],["Peiting Shialin","Shialin"],["Prinsburg Blythampton","Blythampton"],["Mapleriver Wellbrook","Wellbrook"],["Mapleriver Arsenal","Arsenal"],["Mapleriver Moorton","Moorton"],["Mapleriver Leewood","Leewood"],["Mapleriver Amberwall","Amberwall"],["Mapleriver Chalwick","Chalwick"],["Mapleriver Wallgreen","Wallgreen"],["Peiting Zishia","Zishia"],["Peiting Tsangtai","Tsangtai"],["Mapleriver Farnholm","Farnholm"],["Mapleriver Crakegate","Crakegate"],["Mapleriver Lowgate","Lowgate"],["Hengchu Fucheng","Fucheng"],["Mapleriver Pennstead","Pennstead"],["Binchester Leamend","Leamend"],["Somerfield Eavesborne","Eavesborne"],["Cranford Daleham","Daleham"],["Cranford Denley","Denley"],["Peiting Danchang","Danchang"],["Yenchia Hongyun","Hongyun"],["Yenchia Taoning","Taoning"],["Hengchu Yingjingtsun","Yingjingtsun"],["Peiting Shiping","Shiping"]]);
 for(const [old,label] of formerStationNames)formerStationNames.set(old,rrReviewNames.station(label));
 for(const [old,label] of rrReviewNames.names)formerStationNames.set(old,label);
 for(const [old,label] of rrReviewNames.cities)formerStationNames.set(old+' (any station)',label+' (any station)');
 formerStationNames.set('Windale (any station)','Vindelle (any station)');
 formerStationNames.set('Windale','Vindelle-Central');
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
     if(!rrOpenTrainAt(moved,b))fillRouteInfo('Local','Peiting','N',b);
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
    else {const linked=rrLinkedTrainId(id);if(linked)rrOpenTrainAt(linked,b);else if(S.has(b))setCurrentStation(b)}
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
window.addEventListener('hashchange',rrApplyHash);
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
