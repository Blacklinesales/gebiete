// Blackline Team – App
// Tabellen fürs Handy beschriften (Spaltenname vor jedem Wert)
(function(){function lab(){document.querySelectorAll('table:not(.grid):not([data-lb])').forEach(t=>{t.dataset.lb=1;const h=t.querySelector('tr');if(!h||!h.querySelector('th'))return;h.classList.add('hd');const n=[...h.children].map(x=>x.textContent.trim());t.querySelectorAll('tr').forEach(r=>{if(r===h)return;[...r.children].forEach((c,i)=>{if(n[i])c.dataset.l=n[i]})})})}
new MutationObserver(lab).observe(document.documentElement,{childList:true,subtree:true});document.addEventListener('DOMContentLoaded',lab)})();

{
const DOMAIN='team.blacklinesales.com';
const COL=["#e0312b","#1f9d55","#2f5bd8","#f08a17","#8e3bc4","#0fa3b8","#d6339b","#8a5a24","#6f7d12","#1d2b7a"];
const colOf=g=>g<=COL.length?COL[g-1]:`hsl(${Math.round(((g-1)*137.5)%360)} ${(g-1)%2?62:72}% ${(g-1)%3?38:46}%)`;
const WD=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const TODAY=iso(new Date());
const fmtDay=d=>{const [y,m,dd]=d.split('-');const w=new Date(+y,+m-1,+dd).getDay();return WD[w]+', '+(+dd)+'.'+(+m)+'.'+(y!==TODAY.slice(0,4)?y:'')};
const loginToEmail=l=>l.toLowerCase().trim().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9._-]/g,'')+'@'+DOMAIN;
const slugName=n=>n.toLowerCase().trim().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');
const townName=k=>(TOWNS[k]||{}).name||k;
// Zuletzt bearbeitet: jüngste abgehakte Straße eines Gebiets
const lastOf=rows=>(rows||[]).reduce((m,r)=>r&&r.done_at&&(!m||new Date(r.done_at)>new Date(m.done_at))?r:m,null);
const whenTxt=ts=>{const d=new Date(ts),hm=d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}),ds=iso(d);return (ds===TODAY?'heute':ds===addDays(TODAY,-1)?'gestern':WDS[d.getDay()]+' '+d.getDate()+'.'+(d.getMonth()+1)+'.')+', '+hm+' Uhr'};
const werTxt=r=>r.done_by===uid?'dir':(r.done_name||'einem Kollegen');
const lastTxt=r=>r?`<b>${esc(r.street)}</b> · von ${esc(werTxt(r))} · ${esc(whenTxt(r.done_at))}`:'';
const lastLine=r=>`<div class="last">${r?`Zuletzt bearbeitet: ${lastTxt(r)}`:'Noch keine Straße abgehakt.'}</div>`;
const SITE=location.origin+location.pathname;

if(!window.SUPABASE_URL||!window.SUPABASE_KEY){app.innerHTML='<div class="auth"><img class="alogo" src="logo-weiss.png" alt="Blackline"><div class="acard"><h1>Teambereich</h1><p>Wird gerade eingerichtet.</p></div></div>';throw new Error('nicht eingerichtet')}
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let me=null,uid=null;
// ---------- Offline: Zwischenspeicher und Warteschlange ----------
const LS={get(k,d){try{const v=localStorage.getItem('bl-'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('bl-'+k,JSON.stringify(v))}catch(e){}}};
const isNetErr=e=>!navigator.onLine||/fetch|network|Load failed|NetworkError/i.test((e&&(e.message||e.details))||'');
function queue(){return LS.get('queue',[])}
async function flushQueue(){
 const q=queue();if(!q.length||!navigator.onLine)return;const rest=[];
 for(const it of q){const r=it.op==='add'?await sb.from('progress').insert({town:it.town,gebiet:it.gebiet,street:it.street,done_by:uid}):await sb.from('progress').delete().eq('town',it.town).eq('gebiet',it.gebiet).eq('street',it.street);
  if(r.error&&!/duplicate/i.test(r.error.message||'')){if(isNetErr(r.error))rest.push(it)}}
 LS.set('queue',rest);offlineBadge()}
function offlineBadge(){let b=document.getElementById('offb');const n=queue().length,off=!navigator.onLine;
 if(!off&&!n){if(b)b.remove();return}
 if(!b){b=document.createElement('div');b.id='offb';document.body.appendChild(b)}
 b.textContent=off?(n?`Offline · ${n} Haken warten auf Netz`:'Offline – Karte und Haken funktionieren weiter'):`${n} Haken werden gesendet …`}
addEventListener('online',()=>{offlineBadge();flushQueue()});addEventListener('offline',offlineBadge);

function msg(el,type,text){el.innerHTML=`<div class="msg ${type}">${esc(text)}</div>`}
function errText(e){const m=(e&&(e.message||e.error_description))||String(e||''),c=e&&e.code;
 if(/Invalid login/i.test(m))return 'Benutzername oder PIN falsch.';
 if(/already registered/i.test(m))return 'Diesen Benutzernamen gibt es schon.';
 if(/Email not confirmed/i.test(m))return 'Konto nicht bestätigt. In Supabase muss „Confirm email“ ausgeschaltet sein.';
 if(/Failed to fetch|NetworkError|Load failed|network ?error|ERR_INTERNET/i.test(m))return 'Keine Verbindung zum Server. Bitte Internet prüfen und nochmal versuchen.';
 if(/JWT|token.*expired|refresh token|not authenticated/i.test(m))return 'Deine Anmeldung ist abgelaufen. Bitte einmal ab- und wieder anmelden.';
 if(c==='42501'||/row-level security|permission denied/i.test(m))return 'Dafür fehlen die Rechte – das darf nur der Teamleiter.';
 if(c==='23505'||/duplicate key/i.test(m))return 'Das gibt es schon.';
 if(/timeout|timed out|statement_timeout/i.test(m))return 'Der Server antwortet gerade nicht. Bitte gleich nochmal versuchen.';
 if(/Berater|Gebiet|PIN|Benutzer/.test(m))return m;
 return 'Das hat nicht geklappt ('+m+'). Bitte nochmal versuchen.'}
const skel=(n=3)=>`<div class="skel" aria-label="Wird geladen">${'<div class="sk"></div>'.repeat(n)}</div>`;
const leer=(ico,title,text,btn='')=>`<div class="card empty">${ico||''}<b>${title}</b><p>${text}</p>${btn}</div>`;
// Hinweis, wenn eine neue Version online ist
function checkUpdate(){if(!window.APP_V||document.getElementById('upd'))return;
 fetch('version.json?'+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(!j||!j.v||j.v===window.APP_V||document.getElementById('upd'))return;
  const b=document.createElement('button');b.id='upd';b.type='button';b.textContent='Neue Version – tippen zum Aktualisieren';
  b.onclick=async()=>{b.textContent='Wird aktualisiert …';try{const rs=navigator.serviceWorker?await navigator.serviceWorker.getRegistrations():[];for(const r of rs)await r.update()}catch(e){}location.reload()};
  document.body.appendChild(b)}).catch(()=>{})}
setTimeout(checkUpdate,8000);setInterval(checkUpdate,5*60e3);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkUpdate()});

// ---------- Anmeldung ----------
async function start(){
 const {data:{session}}=await sb.auth.getSession();
 if(!session)return showLogin();
 uid=session.user.id;
 let {data:p,error}=await sb.from('profiles').select('*').eq('id',uid).maybeSingle();
 if(error&&isNetErr(error)){const c=LS.get('me',null);if(c&&c.id===uid){p=c;error=null}}
 if(p)LS.set('me',p);
 if(error){app.innerHTML=`<div class="auth"><img class="alogo" src="logo-weiss.png" alt="Blackline"><div class="acard"><div class="msg err">${esc(errText(error))}</div></div></div>`;return}
 if(!p){const {data:has}=await sb.rpc('has_teamleader');if(!has)return showClaim();return showNoAccess('Für dieses Konto ist kein Zugang angelegt.')}
 if(!p.active)return showNoAccess('Dein Zugang ist gesperrt. Bitte beim Teamleiter melden.');
 me=p;offlineBadge();flushQueue();
 try{await loadEigen()}catch(e){}
 if(me.role==='teamleiter')tlHome('heute');else beraterHome();
}
function showNoAccess(t){app.innerHTML=`<div class="auth"><img class="alogo" src="logo-weiss.png" alt="Blackline"><div class="acard"><h1>Kein Zugang</h1><div class="msg err">${esc(t)}</div><button class="btn sec" id="lo" style="width:100%">Abmelden</button></div></div>`;document.getElementById('lo').onclick=logout}
async function logout(){await sb.auth.signOut();me=null;uid=null;showLogin()}
async function showLogin(){
 app.innerHTML=`<div class="auth"><img class="alogo" src="logo-weiss.png" alt="Blackline"><div class="acard"><h1>Teambereich</h1><p>Melde dich mit deinem Benutzernamen und deiner PIN an.</p>
 <form id="lf"><div class="field"><label for="lu">Benutzername</label><input id="lu" autocomplete="username" autocapitalize="none" required></div>
 <div class="field"><label for="lp">PIN</label><input id="lp" type="password" inputmode="numeric" autocomplete="current-password" required></div>
 <button class="btn red" style="width:100%">Anmelden</button><div id="lm"></div></form><div id="setup"></div></div><p class="foot">Blackline Sales · Gebietsplanung</p></div>`;
 document.getElementById('lf').onsubmit=async e=>{e.preventDefault();const m=document.getElementById('lm');msg(m,'info','Anmeldung läuft …');
  const {error}=await sb.auth.signInWithPassword({email:loginToEmail(document.getElementById('lu').value),password:document.getElementById('lp').value});
  if(error)return msg(m,'err',errText(error));start()};
 const {data:has}=await sb.rpc('has_teamleader');
 if(has===false)document.getElementById('setup').innerHTML=`<div class="msg info">Noch kein Teamleiter angelegt. <a href="#" id="su">Ersteinrichtung starten</a></div>`,document.getElementById('su').onclick=e=>{e.preventDefault();showSetup()};
}
function showSetup(){
 app.innerHTML=`<div class="auth"><img class="alogo" src="logo-weiss.png" alt="Blackline"><div class="acard"><h1>Ersteinrichtung</h1><p>Lege das Konto des Teamleiters an. Danach legt er alle Berater selbst an.</p>
 <form id="sf"><div class="field"><label for="sn">Name</label><input id="sn" required></div>
 <div class="field"><label for="su2">Benutzername</label><input id="su2" autocapitalize="none" required></div>
 <div class="field"><label for="sp">PIN (mindestens 6 Ziffern)</label><input id="sp" type="password" inputmode="numeric" minlength="6" required></div>
 <button class="btn red" style="width:100%">Teamleiter anlegen</button><div id="sm"></div></form></div></div>`;
 document.getElementById('sn').oninput=e=>{document.getElementById('su2').value=slugName(e.target.value)};
 document.getElementById('sf').onsubmit=async e=>{e.preventDefault();const m=document.getElementById('sm');msg(m,'info','Wird angelegt …');
  const name=document.getElementById('sn').value.trim(),login=document.getElementById('su2').value.trim().toLowerCase(),pin=document.getElementById('sp').value;
  const {data,error}=await sb.auth.signUp({email:loginToEmail(login),password:pin});
  if(error)return msg(m,'err',errText(error));
  if(!data.session)return msg(m,'err','Konto angelegt, aber nicht aktiv. In Supabase muss „Confirm email“ ausgeschaltet sein.');
  const r=await sb.rpc('claim_first_teamleader',{p_name:name,p_login:login});
  if(r.error)return msg(m,'err',errText(r.error));start()};
}
function showClaim(){showSetup()}

// ---------- Berater ----------
let heroMap=null;
async function beraterHome(){
 app.innerHTML=`<div class="top"><img class="tlogo" src="logo-weiss.png" alt="Blackline"><h1>Hallo ${esc(me.name)}<small>Deine freigegebenen Einsätze</small></h1><button id="lo">Abmelden</button></div><main id="bm">${skel(2)}</main>`;
 document.getElementById('lo').onclick=logout;
 let {data,error}=await sb.from('assignments').select('*').gte('day',TODAY).order('day');
 const bm=document.getElementById('bm');let note='';
 if(error&&isNetErr(error)){const c=LS.get('einsaetze',null);if(c){data=c.data.filter(a=>a.day>=TODAY);error=null;note=`<div class="msg info">Offline – Stand von ${new Date(c.at).toLocaleString('de-DE',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}</div>`}}
 if(error)return msg(bm,'err',errText(error));
 if(!note)LS.set('einsaetze',{at:Date.now(),data});
 let prs=LS.get('letzte',[]);
 if(!note&&data.length){const r=await sb.from('progress').select('town,gebiet,street,done_by,done_name,done_at').in('town',[...new Set(data.map(a=>a.town))]);if(!r.error){prs=r.data;LS.set('letzte',prs)}}
 const lastFor=a=>lastOf(prs.filter(p=>p.town===a.town&&p.gebiet===a.gebiet));const seen=new Set();
 if(!data.length){bm.innerHTML=leer(ICO.plan,'Noch nichts freigegeben','Sobald dein Teamleiter einen Einsatz freigibt, steht er hier – mit Karte und Straßen.',`<button class="btn sec" onclick="location.reload()">Neu laden</button>`);return}
 const hero=data.find(a=>a.day===TODAY)||data[0],heute=hero.day===TODAY,rest=data.filter(a=>a!==hero);
 const hLast=lastFor(hero);seen.add(hero.town+'|'+hero.gebiet);
 bm.innerHTML=note+`<div class="card hero"><div class="pad"><div class="hrow1">${heute?'<span class="pill on">Heute</span>':`<span class="pill">Nächster Einsatz · ${fmtDay(hero.day)}</span>`}${hero.part?`<span class="mut">Tag ${hero.part} von ${hero.parts}</span>`:''}</div><div class="htitle">${esc(gLabel(hero.town,hero.gebiet))}</div></div>
  <div id="hmap" class="hmap"></div>
  <div class="pad"><div id="htreff"></div>${lastLine(hLast)}<div id="hweiter"></div><div class="hbtns"><button class="btn red big" id="hstart">${ICO.go}${heute?'Heute starten':'Karte ansehen'}</button><a class="btn sec" id="hroute" target="_blank" rel="noopener" hidden>${ICO.car}Route zum Start</a></div></div></div>`
  +(rest.length?`<h3 class="sub">Weitere Einsätze</h3><div class="card">${rest.map(a=>`<div class="erow"><span class="edot" style="background:${colOf(a.gebiet)}"></span><div class="ed"><b>${esc(fmtDay(a.day))}</b><span>${esc(gLabel(a.town,a.gebiet))}${a.part?` · Tag ${a.part} von ${a.parts}`:''}</span></div><button class="btn sec sm" data-t="${esc(a.town)}" data-g="${a.gebiet}">Karte</button></div>`).join('')}</div>`:'');
 const los=()=>openMap(hero.town,hero.gebiet,beraterHome);document.getElementById('hstart').onclick=los;
 if(!note){const base=TOWNS[hero.town]&&TOWNS[hero.town].base||hero.town;sb.from('treffpunkte').select('*').eq('day',hero.day).eq('town',base).maybeSingle().then(r=>{const x=r&&r.data,el=document.getElementById('htreff');if(!x||!el)return;
  el.innerHTML=`<div class="treff"><div><span class="mut">Treffpunkt${x.uhrzeit?' · '+esc(x.uhrzeit)+' Uhr':''}</span><b>${esc(x.name)}</b>${x.adresse?`<span class="mut">${esc(x.adresse)}</span>`:''}</div>${x.lat?`<a class="btn sec sm" href="${routeUrl(x.lat,x.lon)}" target="_blank" rel="noopener">${ICO.car}Route</a>`:''}</div>`})}
 (async()=>{const box=document.getElementById('hmap');try{
  const ST=await townData(hero.town),mine=ST.filter(s=>s.t===hero.gebiet);if(!mine.length||!box.isConnected)throw 0;
  const done=new Set(prs.filter(p=>p.town===hero.town&&p.gebiet===hero.gebiet).map(p=>p.street));
  if(heroMap){try{heroMap.remove()}catch(e){}}
  const m=heroMap=L.map(box,{zoomSnap:.25,zoomControl:false,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false,tap:false});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);m.attributionControl.setPrefix(false);
  const col=colOf(hero.gebiet),b=[];
  for(const s of mine){const dn=done.has(s.n);if(!s.l.length){L.circleMarker(s.c,{radius:5,color:dn?'#8a9099':col,weight:3,fillOpacity:.4}).addTo(m);b.push(s.c);continue}
   L.polyline(s.l,{color:dn?'#8a9099':col,weight:dn?3:5,opacity:dn?.7:.8,dashArray:dn?'1 7':null,lineCap:'round'}).addTo(m);s.l.forEach(l=>l.forEach(p=>b.push(p)))}
  const ls=hLast&&mine.find(s=>s.n===hLast.street);
  if(ls)L.marker(ls.c,{icon:L.divIcon({className:'',html:'<div class="zlabel">Zuletzt hier</div>',iconSize:null}),interactive:false}).addTo(m);
  if(b.length)m.fitBounds(b,{padding:[18,18]});m.on('click',los);
  const open=mine.filter(s=>!done.has(s.n));let w=null;
  if(ls&&open.length){let bd=1e12;for(const s of open){const d=mDist(s.c,ls.c);if(d<bd){bd=d;w=s}}}
  document.getElementById('hweiter').innerHTML=`<div class="last">${w?`Weiter bei: <b>${esc(w.n)}</b> · `:''}${open.length} von ${mine.length} Straßen offen</div>`;
  const ziel=w||open[0]||mine[0],hr=document.getElementById('hroute');if(ziel&&hr){hr.href=routeUrl(ziel.c[0],ziel.c[1]);hr.hidden=false;hr.title='Navigation zu: '+ziel.n}
 }catch(e){if(box&&box.isConnected)box.remove()}})();
 bm.onclick=e=>{const b=e.target.closest('button[data-t]');if(b)openMap(b.dataset.t,+b.dataset.g,beraterHome)};
}

// ---------- Karte ----------
const townCache={};
const houseCache={};
async function houseData(k){if(isEig(k)){if(!houseCache[k]){const T=TOWNS[k],[BS,BH]=await Promise.all([townData(T.base),houseData(T.base)]);let ES=await townData(k);if(!ES.some(s=>s.h))ES=ensureH(ES,T.poly,BS,BH);const out=[];ES.forEach((s,i)=>(s.h||[]).forEach(j=>{const x=BH[j];if(x){const y=x.slice();y[3]=1;y[4]=i;out.push(y)}}));houseCache[k]=out}return houseCache[k]}
 if(!houseCache[k]){try{const r=await fetch(TOWNS[k].path.replace('data.json','houses.json')+'?v='+(window.DATA_V||''));houseCache[k]=r.ok?await r.json():[]}catch(e){houseCache[k]=[]}}return houseCache[k]}
const HTYP=['Einfamilienhaus','Mehrfamilienhaus','Wohngebäude (Typ unbekannt)','Kein Wohnhaus (Gewerbe, Scheune)'];
const mfhIcon=L.divIcon({className:'',html:'<div class="mfh">M</div>',iconSize:[16,16],iconAnchor:[8,8]});
function houseLayer(map,list,{minZoom=16,onlyMfh=false,col=null,on=true}={}){
 const cv=L.canvas({padding:.5}),gM=L.layerGroup(),gE=L.layerGroup(),icons={},an={mfh:on,efh:on};
 const mIcon=c=>c?(icons[c]||(icons[c]=L.divIcon({className:'',html:`<div class="mfh" style="background:${c};border-color:#fff">M</div>`,iconSize:[16,16],iconAnchor:[8,8]}))):mfhIcon;
 for(const x of list){const c=col&&x[2]!==3?col(x):null;const pop=`<b>${HTYP[x[2]]}</b>${col?` · Gebiet ${x[3]}`:''}${x[6]?`<br>${x[6]} ${x[6]===1?'Wohnung':'Wohnungen'}`:''}<br><small>${x[5]===6?'vor Ort geprüft'+(x[7]?' am '+new Date(x[7]).toLocaleDateString('de-DE'):''):x[5]===7?'Kataster (ALKIS) + Zensus 2022':x[5]===5?'Wohnungen laut Zensus 2022 – Gebäude fehlt in der Karte':x[5]===4?'nach Zensus 2022':x[5]?'geschätzt nach Gebäudegröße':'aus OpenStreetMap'}</small>`;
  if(x[2]===1)L.marker([x[0],x[1]],{icon:mIcon(c),keyboard:false,zIndexOffset:500}).bindPopup(pop).addTo(gM);
  else if(x[2]!==3&&!onlyMfh)L.circleMarker([x[0],x[1]],{renderer:cv,radius:x[2]===0?4.5:4,color:c?'#fff':(x[2]===0?'#151416':'#8d8a85'),weight:c?1.2:1.5,fillColor:c||'#fff',fillOpacity:1}).bindPopup(pop).addTo(gE)}
 const one=(g,v)=>{if(v&&map.getZoom()>=minZoom){if(!map.hasLayer(g))g.addTo(map)}else if(map.hasLayer(g))map.removeLayer(g)};
 const upd=()=>{one(gM,an.mfh);one(gE,an.efh)};
 map.on('zoomend',upd);upd();return {mfh:gM,efh:gE,setOn:(k,b)=>{an[k]=b;upd()}}}
async function townData(k){if(isEig(k)){if(!townCache[k]){const {data,error}=await sb.from('eigengebiete').select('streets').eq('id',+k.slice(1)).single();if(error)throw error;townCache[k]=data.streets.map(x=>({...x,t:1}))}return townCache[k]}
 if(!townCache[k]){const r=await fetch(TOWNS[k].path+'?v='+(window.DATA_V||''));townCache[k]=await r.json()}return townCache[k]}


// MFH/EFH-Punkte: nur für den Teamleiter, per Knopf ein-/ausblendbar (Zustand wird gemerkt)
const isTL=()=>!!(me&&me.role==='teamleiter');
const HK={mfh:'MFH',efh:'EFH'},hausAn=k=>!!LS.get('h_'+k,false);
function hausKnopf(btn,k,layer,map,minZoom,after){if(!btn||!layer)return;
 const set=v=>{LS.set('h_'+k,v);layer.setOn(k,v);btn.classList.toggle('on',v);btn.textContent=HK[k]+(v?' aus':' ein');btn.title=HK[k]+(v?' ausblenden':' einblenden');btn.setAttribute('aria-pressed',v)};
 set(hausAn(k));btn.onclick=()=>{const v=!hausAn(k);set(v);if(v&&map.getZoom()<minZoom){map.setZoom(minZoom);toast('Hineingezoomt – die Häuser erscheinen ab dieser Zoomstufe')}if(after)after()}}
const hausKnoepfe=(pre,layer,map,minZoom,after)=>{for(const k of ['mfh','efh'])hausKnopf(document.getElementById(pre+k),k,layer,map,minZoom,after)};
const hausBtns=(pre,cls,st='')=>`<button class="${cls}" id="${pre}mfh"${st}>MFH ein</button><button class="${cls}" id="${pre}efh"${st}>EFH ein</button>`;
let mapCtx=null;
async function openMap(town,g,back){
 const host=document.createElement('div');host.id='mv';host.innerHTML='<div class="map"></div><div class="mbar"><button class="fb" id="mback">‹ Zurück</button><div class="chip" id="mchip"><b>Wird geladen …</b></div><button class="fb" id="mlay">Satellit</button>'+(isTL()?'<div class="hrow">'+hausBtns('mh','fb')+'</div>':'')+'</div>';
 document.body.appendChild(host);
 const [ST,HS]=await Promise.all([townData(town),isTL()?houseData(town):Promise.resolve([])]);
 const pk='prog-'+town+'-'+g;let {data:pr,error:pe}=await sb.from('progress').select('street,done_by,done_name,done_at').eq('town',town).eq('gebiet',g);
 if(pe||!pr)pr=LS.get(pk,[]);else LS.set(pk,pr);
 queue().filter(q=>q.town===town&&q.gebiet===g).forEach(q=>{if(q.op==='add')pr.push({street:q.street,done_by:uid,done_at:new Date(q.ts||Date.now()).toISOString()});else pr=pr.filter(x=>x.street!==q.street)});
 let rows=(pr||[]).slice(),last=lastOf(rows);
 const done=new Set((pr||[]).map(x=>x.street));
 const map=L.map(host.querySelector('.map'),{zoomControl:false});
 const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);
 const sat=L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Luftbild © Esri'}),L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxZoom:19})]);
 let satOn=false;const layers=L.layerGroup().addTo(map);
 const mine=ST.filter(s=>s.t===g);
 const myH=HS.filter(x=>x[3]===g);const hc={};myH.forEach(x=>{const c=hc[x[4]]=hc[x[4]]||[0,0];if(x[2]===1)c[0]++;else if(x[2]===0)c[1]++});
 const mfhTxt=s=>{if(!isTL()||!hausAn('mfh'))return '';const c=hc[ST.indexOf(s)];return c&&c[0]?` · ${c[0]} MFH`:''};
 const nav=s=>`https://www.google.com/maps/dir/?api=1&destination=${s.c[0]},${s.c[1]}&travelmode=walking`;
 const pop=s=>`<b>${esc(s.n)}</b><br>${s.a} Adressen${done.has(s.n)?' · <b style="color:#1f9d55">erledigt</b>':''}<br><a href="${nav(s)}">Hinlaufen mit Google Maps</a><br><button class="pbtn" data-n="${esc(s.n)}">${done.has(s.n)?'Wieder öffnen':'Als erledigt abhaken'}</button>`;
 function drawLayers(){layers.clearLayers();
  for(const s of ST){const own=s.t===g,dn=own&&done.has(s.n),col=dn?'#8a9099':colOf(s.t);
   if(!s.l.length){L.circleMarker(s.c,{radius:own?8:4,color:col,weight:3,fillOpacity:own?.45:.12,opacity:own?.65:.2,interactive:own}).addTo(layers).bindPopup(()=>pop(s));continue}
   if(own&&!dn)L.polyline(s.l,{color:col,weight:20,opacity:.14,lineCap:'round',interactive:false}).addTo(layers);
   const pl=L.polyline(s.l,{color:col,weight:own?6:2,opacity:own?.6:.2,lineCap:'round',dashArray:dn?'1 9':null,interactive:own}).addTo(layers);if(own)pl.bindPopup(()=>pop(s))}
  const ls=last&&mine.find(s=>s.n===last.street);if(ls)L.marker(ls.c,{icon:L.divIcon({className:'',html:'<div class="zlabel">Zuletzt hier</div>',iconSize:null}),interactive:false,zIndexOffset:900}).addTo(layers)}
 const weiter=()=>{const ls=last&&mine.find(s=>s.n===last.street);const open=mine.filter(s=>!done.has(s.n));if(!open.length)return null;if(!ls)return null;let b=null,bd=1e12;for(const s of open){const d=mDist(s.c,ls.c);if(d<bd){bd=d;b=s}}return b};
 const zoomTo=s=>{if(s)map.fitBounds(L.latLngBounds(s.l.flat().length?s.l.flat():[s.c]),{maxZoom:18,padding:[60,60]})};
 function drawUI(){
  const adr=mine.reduce((x,s)=>x+s.a,0),dnS=mine.filter(s=>done.has(s.n)),pct=adr?Math.round(dnS.reduce((x,s)=>x+s.a,0)/adr*100):0;
  host.querySelector('#mchip').innerHTML=`<b>${esc(gLabel(town,g))}</b><span>${dnS.length} von ${mine.length} Straßen · ${pct} %</span>${last?`<button class="lastb" id="mlast">Zuletzt: <b>${esc(last.street)}</b> · ${last.done_by===uid?'':esc(werTxt(last))+' · '}${esc(whenTxt(last.done_at))}</button>`:''}${(()=>{const w=weiter();return w?`<button class="lastb" id="mweiter" title="Nächste offene Straße anzeigen">Weiter: <b>${esc(w.n)}</b> ›</button>`:''})()}${isTL()&&(hausAn('mfh')||hausAn('efh'))?`<span class="lg">${hausAn('mfh')?`<i class="mfh sm">M</i>${myH.filter(x=>x[2]===1).length} MFH `:''}${hausAn('efh')?`<i class="efh"></i>${myH.filter(x=>x[2]===0).length} EFH`:''}</span>`:''}<div class="bar"><div style="width:${pct}%"></div></div>`;
  let pn=host.querySelector('.mpanel');const open=host.querySelector('.sheet')?.classList.contains('on');const keep=host.querySelector('#mst')?.outerHTML;
  host.querySelectorAll('.mpanel,.sheet').forEach(x=>x.remove());
  const list=[...mine].sort((a,b)=>(done.has(a.n)-done.has(b.n))||a.n.localeCompare(b.n,'de'));
  host.insertAdjacentHTML('beforeend',`<div class="mpanel"><div class="status" id="mst">Standort wird gesucht …<small>Bitte den Standortzugriff erlauben.</small></div><div class="mrow"><button class="fb dark" id="mme">Wo bin ich?</button><button class="fb" id="mls">Meine Straßen (${mine.length-dnS.length} offen)</button></div></div>
  <div class="sheet ${open?'on':''}"><header>${dnS.length} von ${mine.length} erledigt<button class="fb" id="mcl" style="box-shadow:none;min-height:40px">Schließen</button></header><ul>${list.map(s=>`<li class="${done.has(s.n)?'dn':''}"><input type="checkbox" data-n="${esc(s.n)}" ${done.has(s.n)?'checked':''} aria-label="${esc(s.n)} erledigt"><button data-z="${esc(s.n)}">${esc(s.n)}</button><small>${last&&last.street===s.n?'<b>zuletzt</b> · ':''}${s.a} Adr.${mfhTxt(s)}</small></li>`).join('')}</ul></div>`);
  if(keep)host.querySelector('#mst').outerHTML=keep;
  const lb=host.querySelector('#mlast');if(lb)lb.onclick=()=>zoomTo(mine.find(s=>s.n===last.street));
  const wb=host.querySelector('#mweiter');if(wb)wb.onclick=()=>zoomTo(weiter());
  host.querySelector('#mme').onclick=()=>{if(pos)map.setView(pos,18)};
  host.querySelector('#mls').onclick=()=>host.querySelector('.sheet').classList.add('on');
  host.querySelector('#mcl').onclick=()=>host.querySelector('.sheet').classList.remove('on');
  const sh=host.querySelector('.sheet');
  sh.onchange=e=>{const c=e.target.closest('input[data-n]');if(c)toggle(c.dataset.n)};
  sh.onclick=e=>{const b=e.target.closest('button[data-z]');if(!b)return;const s=mine.find(x=>x.n===b.dataset.z);sh.classList.remove('on');map.fitBounds(L.latLngBounds(s.l.flat().length?s.l.flat():[s.c]),{maxZoom:18,padding:[60,60]})};
 }
 async function toggle(n){const was=done.has(n);was?done.delete(n):done.add(n);
  const prevRows=rows,prevLast=last;rows=was?rows.filter(x=>x.street!==n):[...rows.filter(x=>x.street!==n),{street:n,done_by:uid,done_name:me&&me.name,done_at:new Date().toISOString()}];last=lastOf(rows);
  drawLayers();drawUI();check();
  LS.set(pk,[...done].map(s=>({street:s})));
  const enq=()=>{const q=queue().filter(x=>!(x.town===town&&x.gebiet===g&&x.street===n));q.push({op:was?'del':'add',town,gebiet:g,street:n,ts:Date.now()});LS.set('queue',q);offlineBadge()};
  if(!navigator.onLine)return enq();
  const r=was?await sb.from('progress').delete().eq('town',town).eq('gebiet',g).eq('street',n):await sb.from('progress').insert({town,gebiet:g,street:n,done_by:uid});
  if(r.error&&isNetErr(r.error))return enq();
  if(r.error&&!/duplicate/i.test(r.error.message)){was?done.add(n):done.delete(n);rows=prevRows;last=prevLast;drawLayers();drawUI();alertBox('Konnte nicht gespeichert werden: '+errText(r.error))}}
 function alertBox(t){const st=host.querySelector('#mst');if(st){st.className='status out';st.innerHTML=esc(t)}}
 if(isTL())hausKnoepfe('mh',houseLayer(map,myH,{minZoom:15,on:false}),map,15,()=>drawUI());
 map.on('popupopen',e=>{const b=e.popup.getElement().querySelector('.pbtn');if(b)b.onclick=()=>{toggle(b.dataset.n);map.closePopup()}});
 drawLayers();drawUI();
 const bounds=[];mine.forEach(s=>s.l.length?s.l.forEach(l=>l.forEach(p=>bounds.push(p))):bounds.push(s.c));
 if(bounds.length)map.fitBounds(bounds,{paddingTopLeft:[20,90],paddingBottomRight:[20,170]});
 host.querySelector('#mlay').onclick=e=>{satOn=!satOn;if(satOn){map.removeLayer(osm);sat.addTo(map)}else{map.removeLayer(sat);osm.addTo(map)}e.target.textContent=satOn?'Karte':'Satellit'};
 // GPS
 let pos=null,mk=null,ac=null,watch=null;
 const seg=(p,a,b)=>{const kx=Math.cos(p[0]*Math.PI/180)*111320,ky=110540;const ax=(a[1]-p[1])*kx,ay=(a[0]-p[0])*ky,bx=(b[1]-p[1])*kx,by=(b[0]-p[0])*ky;const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?-(ax*dx+ay*dy)/l:0;t=Math.max(0,Math.min(1,t));return Math.hypot(ax+t*dx,ay+t*dy)};
 const nearest=f=>{let best=null,bd=1e9;for(const s of ST){if(f&&!f(s))continue;if(!s.l.length){const d=seg(pos,s.c,s.c);if(d<bd){bd=d;best=s}}for(const l of s.l)for(let i=1;i<l.length;i++){const d=seg(pos,l[i-1],l[i]);if(d<bd){bd=d;best=s}}}return[best,bd]};
 function setSt(c,t,s){const el=host.querySelector('#mst');if(el){el.className='status '+c;el.innerHTML=esc(t)+'<small>'+esc(s)+'</small>'}}
 function check(){if(!pos)return;const [s,d]=nearest();
  if(s&&d<45&&s.t===g)return setSt('in','Du bist richtig: '+s.n,done.has(s.n)?'Diese Straße ist schon abgehakt.':s.a+' Adressen · noch offen');
  const [m,dm]=nearest(x=>x.t===g);setSt('out',s&&d<45?'Du bist in '+s.n+' (nicht dein Gebiet)':'Du bist außerhalb deines Gebiets',m?'Nächste Straße von dir: '+m.n+', ca. '+(dm<1000?Math.round(dm/10)*10+' m':(dm/1000).toFixed(1).replace('.',',')+' km'):'')}
 if('geolocation' in navigator)watch=navigator.geolocation.watchPosition(p=>{pos=[p.coords.latitude,p.coords.longitude];
  if(!mk){mk=L.marker(pos,{icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[20,20],iconAnchor:[10,10]}),interactive:false,zIndexOffset:1000}).addTo(map);ac=L.circle(pos,{radius:p.coords.accuracy,color:'#1a73e8',weight:1,fillOpacity:.1,interactive:false}).addTo(map)}else{mk.setLatLng(pos);ac.setLatLng(pos).setRadius(p.coords.accuracy)}check()},
  err=>setSt('out','Kein Standort',err.code===1?'Standortzugriff wurde abgelehnt. In den Browser-Einstellungen erlauben.':'Standort konnte nicht ermittelt werden.'),{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
 else setSt('out','Standort nicht verfügbar','');
 host.querySelector('#mback').onclick=()=>{if(watch!==null)navigator.geolocation.clearWatch(watch);map.remove();host.remove();back&&back()};
}

// ---------- Teamleiter ----------
let tab='plan';
let gebMap=null,gebTown='boennigheim';
// Symbole (einfarbig, folgen der Textfarbe)
const ICO={
 heute:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M9.5 19.5v-5h5v5"/></svg>',
 plan:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/></svg>',
 gebiete:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 4-5.5 2v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/></svg>',
 go:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
 car:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5 20 21l-8-4-8 4z"/></svg>',
 mehr:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'};
const TABS=[['heute','Heute'],['plan','Planen'],['gebiete','Gebiete'],['mehr','Mehr']];
const ALT={geb:'gebiete',kreis:'gebiete',fort:'heute',team:'mehr',treff:'mehr'};
let mehrSub='team',heuteTimer=null;
const subEl=()=>document.getElementById('tmx')||document.getElementById('tm');
async function tlHome(t){
 if(t==='team'||t==='treff')mehrSub=t;
 tab=ALT[t]||t||tab;if(!TABS.some(x=>x[0]===tab))tab='heute';
 if(gebMap){gebMap.remove();gebMap=null}
 if(kreisMap){kreisMap.remove();kreisMap=null}
 if(heuteTimer){clearInterval(heuteTimer);heuteTimer=null}
 document.body.classList.add('tl');
 app.innerHTML=`<div class="top"><img class="tlogo" src="logo-weiss.png" alt="Blackline"><h1>Teamleitung<small>${esc(me.name)}</small></h1><button id="lo">Abmelden</button></div>
 <nav class="tabs" aria-label="Bereiche">${TABS.map(([k,l])=>`<button data-tab="${k}" class="${tab===k?'on':''}"${tab===k?' aria-current="page"':''}>${ICO[k]}<span>${l}</span></button>`).join('')}</nav>
 <main id="tm" class="${['plan','gebiete'].includes(tab)?'wide':''}">${skel()}</main>`;
 document.getElementById('lo').onclick=logout;
 app.querySelector('.tabs').onclick=e=>{const b=e.target.closest('button[data-tab]');if(b){scrollTo(0,0);tlHome(b.dataset.tab)}};
 if(tab==='heute')heuteTab();else if(tab==='plan')planTab();else if(tab==='gebiete')kreisTab();else mehrTab();
}
// Datensicherung (nur Teamleiter)
async function sichTab(){const tm=subEl();
 const {data,error}=await sb.rpc('sicherung_liste');
 if(error)return msg(tm,'err',errText(error));
 const ts=x=>{const d=new Date(x);return fmtLang(iso(d))+' '+d.getFullYear()+', '+d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+' Uhr'};
 const kb=n=>n>1e6?(n/1e6).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1e3))+' KB';
 tm.innerHTML=`<div class="card"><h2><span>Datensicherung</span></h2><div class="pad"><p style="margin-top:0">Jeden <b>Montag um 3 Uhr</b> legt das System automatisch eine Sicherung an: Planung, Einsätze, eingekreiste Gebiete, abgehakte Straßen, Treffpunkte und Zugänge (ohne PINs). Die letzten 8 Sicherungen werden aufbewahrt.</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn red" id="sdl">Aktuellen Stand herunterladen</button><button class="btn sec" id="snew">Jetzt Sicherung anlegen</button></div><div id="smsg"></div></div>
  ${data&&data.length?`<table><tr><th>Sicherung vom</th><th>Größe</th><th></th></tr>${data.map(x=>`<tr><td>${ts(x.stand)}</td><td>${kb(x.groesse)}</td><td><button class="btn sec sm" data-sid="${x.id}">Herunterladen</button></td></tr>`).join('')}</table>`:''}</div>
  <p class="mut pad">Tipp: Einmal im Monat die Datei herunterladen und z. B. in eurer Cloud ablegen. Zum Wiederherstellen kurz Bescheid geben.</p>`;
 const dl=async(id,b)=>{const t=b.textContent;b.disabled=true;b.textContent='Wird vorbereitet …';const r=await sb.rpc('sicherung_holen',{p_id:id});b.disabled=false;b.textContent=t;
  if(r.error)return msg(document.getElementById('smsg'),'err',errText(r.error));
  const stand=(r.data&&r.data.stand)||new Date().toISOString(),blob=new Blob([JSON.stringify(r.data,null,1)],{type:'application/json'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=`blackline-sicherung-${iso(new Date(stand))}.json`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)};
 document.getElementById('sdl').onclick=e=>dl(null,e.currentTarget);
 document.getElementById('snew').onclick=async e=>{e.currentTarget.disabled=true;const r=await sb.rpc('sicherung_anlegen');if(r.error)return msg(document.getElementById('smsg'),'err',errText(r.error));toast('Sicherung angelegt');sichTab()};
 tm.querySelectorAll('[data-sid]').forEach(b=>b.onclick=()=>dl(+b.dataset.sid,b));
}
// Mehr: Berater, Treffpunkte, Datensicherung, Anleitung
function mehrTab(){
 const tm=document.getElementById('tm');
 const SUB=[['team','Berater'],['treff','Treffpunkte'],['sich','Datensicherung']];
 tm.innerHTML=`<div class="seg" role="tablist">${SUB.map(([k,l])=>`<button data-sub="${k}" class="${mehrSub===k?'on':''}">${l}</button>`).join('')}<a href="anleitung.html" class="seglink">Anleitung ↗</a></div><div id="tmx">${skel()}</div>`;
 tm.querySelector('.seg').onclick=e=>{const b=e.target.closest('button[data-sub]');if(b){mehrSub=b.dataset.sub;mehrTab()}};
 if(mehrSub==='treff')treffTab();else if(mehrSub==='sich')sichTab();else teamTab();
}




// ---------- Beraterfarben ----------
const BPAL=['#e0312b','#2f5bd8','#1f9d55','#f08a17','#8e3bc4','#0fa3b8','#d6339b','#8a5a24','#6f7d12','#1d2b7a','#c2185b','#00897b','#ff6f00','#5d4037'];
const GRAU='#9a978f';
let BCOL={};
async function loadColors(list){
 const used=new Set(list.map(p=>p.farbe).filter(Boolean));
 for(const p of [...list].sort((a,b)=>a.name.localeCompare(b.name,'de'))){
  if(!p.farbe&&(p.role!=='teamleiter'||p.planbar!==false)){const c=BPAL.find(x=>!used.has(x))||BPAL[used.size%BPAL.length];used.add(c);p.farbe=c;try{await sb.from('profiles').update({farbe:c}).eq('id',p.id)}catch(e){}}
  if(p.farbe)BCOL[p.id]=p.farbe}
}
const berCol=id=>BCOL[id]||GRAU;
const legend=(list,only)=>`<div class="legend">${list.filter(p=>p.farbe&&(!only||only.has(p.id))).map(p=>`<span><i style="background:${p.farbe}"></i>${esc(p.name.split(' ')[0])}</span>`).join('')}<span><i style="background:${GRAU}"></i>nicht geplant</span></div>`;
const gebCols=who=>{const ids=[...who.entries()].sort((a,b)=>b[1].length-a[1].length).map(x=>x[0]);return ids.length?ids.map(berCol):[GRAU]};
const labelBg=cs=>cs.length>1?`linear-gradient(90deg,${cs[0]} 50%,${cs[1]} 50%)`:cs[0];

// ---------- Plan & Freigabe: Gebiete auf der Karte zuweisen ----------
let planMap=null,planTown=null,planSel=null;
async function planMapInit(ctx){
 const box=document.getElementById('pmapc');if(!box)return;
 let t=planTown||gebTown;if(!TOWNS[t]||TOWNS[t].eigen||isMan(t))t=ORTE().filter(k=>!isMan(k))[0];planTown=t;
 document.getElementById('pchips').innerHTML=ORTE().filter(k=>!isMan(k)).map(k=>`<button data-town="${k}" class="${k===t?'on':''}">${esc(TOWNS[k].name)}</button>`).join('');
 document.getElementById('pchips').onclick=e=>{const b=e.target.closest('button[data-town]');if(b){planTown=b.dataset.town;planSel=null;planMapInit(ctx)}};
 const [ST,HS]=await Promise.all([townData(t),houseData(t)]);
 const K=TOWNS[t].sums.length;
 const G=Array.from({length:K},(_,i)=>({g:i+1,we:(TOWNS[t].we||[])[i]||0,need:needDays(t,i),who:new Map(),cnt:0,streets:ST.filter(s=>s.t===i+1)}));
 ctx.all.forEach(a=>{if(a.town!==t)return;const x=G[a.gebiet-1];if(!x)return;x.cnt++;(x.who.get(a.berater)||x.who.set(a.berater,[]).get(a.berater)).push(a.day)});
 const span=ds=>{ds=[...ds].sort();const f=d=>{const [y,m,dd]=d.split('-');return (+dd)+'.'+(+m)+'.'};return ds[0]===ds[ds.length-1]?f(ds[0]):f(ds[0])+'–'+f(ds[ds.length-1])};
 const whoTxt=x=>x.who.size?[...x.who].map(([b,ds])=>`<i class="bdot" style="background:${berCol(b)}"></i>${esc(ctx.nameOf[b]||'?')} (${span(ds)})`).join(', '):'noch nicht geplant';
 if(planMap){planMap.remove();planMap=null}
 const map=planMap=L.map('pmap',{scrollWheelZoom:false});
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);
 const bounds=[],gb={},hl=L.layerGroup().addTo(map);
 document.getElementById('plegend').innerHTML=legend(ctx.everyone.filter(p=>p.planbar!==false||G.some(x=>x.who.has(p.id))));
 for(const x of G){gb[x.g]=[];const cs=gebCols(x.who),col=cs[0],voll=!x.who.size;let sx=0,sy=0,sw=0;
  for(const s of x.streets){sx+=s.c[0]*s.a;sy+=s.c[1]*s.a;sw+=s.a;
   if(!s.l.length){L.circleMarker(s.c,{radius:6,color:col,weight:2,fillOpacity:.6}).addTo(map).on('click',()=>sel(x.g));gb[x.g].push(s.c);continue}
   L.polyline(s.l,{color:col,weight:16,opacity:voll?.10:.18,lineCap:'round'}).addTo(map).on('click',()=>sel(x.g));
   L.polyline(s.l,{color:col,weight:4,opacity:voll?.5:.75,lineCap:'round'}).addTo(map).on('click',()=>sel(x.g));
   s.l.forEach(l=>l.forEach(p=>{bounds.push(p);gb[x.g].push(p)}))}
  if(sw)L.marker([sx/sw,sy/sw],{icon:L.divIcon({className:'',html:`<div class="glabel" style="background:${labelBg(cs)}">${x.g}</div>`,iconSize:[30,30],iconAnchor:[15,15]})}).addTo(map).on('click',()=>sel(x.g));
 }
 if(bounds.length)map.fitBounds(bounds,{padding:[20,20]});
 hausKnoepfe('ph',houseLayer(map,HS,{minZoom:16,col:h=>G[h[3]-1]?gebCols(G[h[3]-1].who)[0]:GRAU,on:false}),map,16);
 const pa=document.getElementById('pa');
 const tomorrow=(()=>{let d=addDays(TODAY,1);while(!isWork(d))d=addDays(d,1);return d})();
 const absOf=(pid,d)=>ctx.ab.find(x=>x.berater===pid&&d>=x.von&&d<=x.bis);
 const fmt=d=>{const [y,m,dd]=d.split('-');return wdOf(d)+' '+(+dd)+'.'+(+m)+'.'};
 const daysFor=(pid,start,n)=>{const out=[];let d=start;for(let k=0;out.length<n&&k<90;k++){if(isWork(d)&&!absOf(pid,d))out.push(d);d=addDays(d,1)}return out};
 function sel(g){planSel=g;const x=G[g-1];hl.clearLayers();
  for(const s of x.streets)for(const l of s.l)L.polyline(l,{color:'#151416',weight:9,opacity:.55,interactive:false}).addTo(hl);
  const rest=Math.max(1,x.need-x.cnt),def=x.who.size?[...x.who.keys()][0]:'';
  const start=planWeek&&planWeek>tomorrow?(()=>{let d=planWeek;while(!isWork(d))d=addDays(d,1);return d})():tomorrow;
  pa.innerHTML=`<div style="display:flex;gap:10px;align-items:center"><span class="gdot" style="background:${labelBg(gebCols(x.who))}">${g}</span><div><b>${esc(TOWNS[t].name)} · Gebiet ${g}</b><br><span class="mut">≈ ${x.we} WE · ${x.need} Tage · ${x.streets.length} Straßen</span></div></div>
   <p style="margin:8px 0 0">Bisher: ${whoTxt(x)}</p>
   <div class="row"><select id="pab" class="ctl" aria-label="Berater">${ctx.plan.map(p=>`<option value="${p.id}"${p.id===def?' selected':''}>${esc(p.name)}</option>`).join('')}</select>
   <label class="mut">ab <input type="date" id="pad" class="ctl" value="${start}"></label>
   <label class="mut">Tage <input type="number" id="pan" class="ctl" min="1" max="30" value="${rest}" style="width:70px"></label></div>
   <div id="pav"></div>
   <button class="btn red" id="pago">Zuweisen und freigeben</button>
   <p class="mut" style="margin:8px 0 0">Die Freigabe gilt für den ganzen Tag: Auch die anderen Berater sehen dann ihre Einsätze an diesen Tagen.</p>`;
  const upd=()=>{const pid=document.getElementById('pab').value,start=document.getElementById('pad').value||tomorrow,n=Math.max(1,Math.min(30,+document.getElementById('pan').value||1));
   const ds=daysFor(pid,start,n);const conf=ds.map(d=>ctx.A[d+'|'+pid]).filter(a=>a&&!(a.town===t&&a.gebiet===g));
   const others=[...x.who.keys()].filter(b=>b!==pid);
   let w='';
   if(conf.length)w+=`<div class="warn">Überschreibt: ${conf.map(a=>`${fmt(a.day)} ${esc(shortTown(a.town))} ${a.gebiet}`).join(', ')}. Diese Tage werden wieder offen.</div>`;
   if(others.length>=2)w+=`<div class="warn">Dieses Gebiet hat schon zwei Berater (${others.map(b=>esc(ctx.nameOf[b]||'?')).join(', ')}). Mehr als zwei geht nicht.</div>`;
   else if(others.length===1)w+=`<div class="warn">Dann laufen zwei Berater in diesem Gebiet (mit ${esc(ctx.nameOf[others[0]]||'?')}).</div>`;
   if(ds.length<n)w+=`<div class="warn">Nur ${ds.length} Arbeitstage gefunden.</div>`;
   document.getElementById('pav').innerHTML=`<div class="days">${ds.map(d=>`<span>${fmt(d)}</span>`).join('')}</div>`+w;
   const go=document.getElementById('pago');go.disabled=others.length>=2||!ds.length;return {pid,ds}};
  pa.querySelectorAll('select,input').forEach(el=>el.oninput=el.onchange=upd);upd();
  document.getElementById('pago').onclick=async()=>{const {pid,ds}=upd();if(!ds.length)return;const go=document.getElementById('pago');go.disabled=true;go.textContent='Speichere …';
   let r=await sb.from('days').upsert(ds.map(d=>({day:d})),{onConflict:'day',ignoreDuplicates:true});
   if(!r.error)r=await sb.from('assignments').upsert(ds.map((d,i)=>({day:d,berater:pid,town:t,gebiet:g,part:i+1,parts:ds.length})),{onConflict:'day,berater'});
   if(!r.error)r=await sb.from('days').update({released:true,released_at:new Date().toISOString()}).in('day',ds);
   if(r.error){go.disabled=false;go.textContent='Zuweisen und freigeben';return msg(document.getElementById('pav'),'err',errText(r.error))}
   planWeek=mondayOf(ds[0]);
   ctx.done('ok',`${TOWNS[t].name} Gebiet ${g} an ${ctx.nameOf[pid]} vergeben und freigegeben: ${ds.map(fmt).join(', ')}`);
  };
  pa.scrollIntoView({behavior:'smooth',block:'nearest'});
 }
 if(planSel&&G[planSel-1])sel(planSel);
}

// ---------- Selbst eingeteilte Orte: Gebiet freihand einkreisen ----------
const isEig=t=>/^e\d+$/.test(t||''),isMan=t=>!!(TOWNS[t]&&TOWNS[t].manuell);
const ORTE=()=>Object.keys(TOWNS).filter(k=>!TOWNS[k].eigen);
const gLabel=(t,g)=>isEig(t)?TOWNS[t].name:`${townName(t)} · Gebiet ${g}`;
const kurz=(t,g)=>isEig(t)?TOWNS[t].name:shortTown(t)+' '+g;
async function loadEigen(){
 let {data,error}=await sb.from('eigengebiete').select('id,town,name,poly,adr,we,n_str').order('id');
 if(error&&/n_str/.test(error.message||''))({data,error}=await sb.from('eigengebiete').select('id,town,name,poly,adr,we').order('id'));
 if(error)return;
 for(const k of Object.keys(TOWNS))if(TOWNS[k].eigen&&!data.some(r=>'e'+r.id===k))delete TOWNS[k];
 for(const r of data)TOWNS['e'+r.id]={name:r.name,eigen:true,base:r.town,poly:r.poly,sums:[r.adr],we:[r.we],nstr:r.n_str||0};
}
const mDist=(a,b)=>{const kx=Math.cos(a[0]*Math.PI/180)*111320;return Math.hypot((a[1]-b[1])*kx,(a[0]-b[0])*110540)};
function inPoly(p,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const yi=poly[i][0],xi=poly[i][1],yj=poly[j][0],xj=poly[j][1];if(((yi>p[0])!==(yj>p[0]))&&(p[1]<(xj-xi)*(p[0]-yi)/(yj-yi)+xi))c=!c}return c}
function clipLines(lines,inside){const out=[];
 for(const l of lines){let run=[];const push=()=>{if(run.length>1)out.push(run.filter((x,i)=>x.o||i===0||i===run.length-1).map(x=>x.p));run=[]};
  for(let i=0;i<l.length;i++){const a=l[i];
   if(i>0){const b=l[i-1],n=Math.ceil(mDist(a,b)/8);for(let k=1;k<n;k++){const q=[+(b[0]+(a[0]-b[0])*k/n).toFixed(6),+(b[1]+(a[1]-b[1])*k/n).toFixed(6)];if(inside(q))run.push({p:q});else push()}}
   if(inside(a))run.push({p:a,o:1});else push()}
  push()}
 return out}
const lenOf=ls=>ls.reduce((x,l)=>x+l.reduce((y,p,i)=>i?y+mDist(l[i-1],p):0,0),0);
// Straßenstücke und Häuser, die schon zu einem eingekreisten Gebiet gehören
const ringsOf=p=>!p||!p.length?[]:Array.isArray(p[0][0])?p:[p];
function belegt(list){const L={},H=new Set();for(const sts of list)for(const s of sts||[]){(L[s.n]=L[s.n]||[]).push(...s.l);(s.h||[]).forEach(j=>H.add(j))}return {L,H}}
const segD=(p,a,b)=>{const kx=Math.cos(p[0]*Math.PI/180)*111320,ky=110540;const ax=(a[1]-p[1])*kx,ay=(a[0]-p[0])*ky,bx=(b[1]-p[1])*kx,by=(b[0]-p[0])*ky;const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let u=l?-(ax*dx+ay*dy)/l:0;u=Math.max(0,Math.min(1,u));return Math.hypot(ax+u*dx,ay+u*dy)};
const nahe=(q,ls)=>{if(!ls)return false;for(const l of ls)for(let i=1;i<l.length;i++)if(segD(q,l[i-1],l[i])<5)return true;return false};
function neuRechnen(s,HS){const h=s.h||[];const longest=s.l.slice().sort((x,y)=>lenOf([y])-lenOf([x]))[0];
 return {n:s.n,l:s.l,h,a:h.length,we:h.reduce((x,j)=>x+((HS[j]&&HS[j][6])||1),0),c:longest?longest[Math.floor(longest.length/2)]:(h.length&&HS[h[0]]?[HS[h[0]][0],HS[h[0]][1]]:s.c)}}
function mergeSt(cur,add,HS){const by=new Map(cur.map(s=>[s.n,{...s,l:s.l.slice(),h:s.h.slice()}]));
 for(const s of add){const e=by.get(s.n);if(e){e.l.push(...s.l);e.h=[...new Set([...e.h,...s.h])];by.set(s.n,neuRechnen(e,HS))}else by.set(s.n,s)}
 return [...by.values()].sort((a,b)=>a.n.localeCompare(b.n,'de'))}
// Straßen und Häuser im Bereich (inside), ohne schon vergebene (B); nur = nur diese Straße
function auswahl(ST,HS,inside,B,nur){
 const by=new Map();let doppelt=0;
 const perSt={};HS.forEach((x,j)=>{if(x[2]===3||B.H.has(j)||!ST[x[4]]||(nur&&ST[x[4]].n!==nur)||!inside([x[0],x[1]]))return;(perSt[x[4]]=perSt[x[4]]||[]).push(j)});
 ST.forEach((s,i)=>{if(nur&&s.n!==nur)return;const own=B.L[s.n];const l=clipLines(s.l,q=>inside(q)&&!nahe(q,own)),h=perSt[i]||[];
  if(!nur&&own&&s.l.length&&lenOf(clipLines(s.l,inside))>lenOf(l)+20)doppelt++;
  if(lenOf(l)<20&&!h.length){if(s.l.length||own||!(nur||inside(s.c)))return}
  const e=by.get(s.n);if(e){e.l.push(...l);e.h.push(...h)}else by.set(s.n,{n:s.n,l,h:h.slice(),c:s.c})});
 const streets=[...by.values()].map(s=>neuRechnen(s,HS)).filter(s=>lenOf(s.l)>=20||s.h.length||!s.l.length);
 return {streets,adr:streets.reduce((x,s)=>x+s.a,0),we:streets.reduce((x,s)=>x+s.we,0),doppelt}}
// Ältere Gebiete ohne Hausliste: Häuser über den eingekreisten Bereich zuordnen
function ensureH(sts,poly,ST,HS){const rs=ringsOf(poly),ix={};sts.forEach((s,i)=>ix[s.n]=i);const hs=sts.map(()=>[]);
 HS.forEach((x,j)=>{if(x[2]===3||!ST[x[4]])return;const i=ix[ST[x[4]].n];if(i===undefined||!rs.some(r=>inPoly([x[0],x[1]],r)))return;hs[i].push(j)});
 return sts.map((s,i)=>neuRechnen({...s,h:hs[i]},HS))}
// WhatsApp
const waLink=t=>'https://wa.me/?text='+encodeURIComponent(t);
const fmtLang=d=>{const [y,m,dd]=d.split('-');return wdOf(d)+' '+(+dd)+'.'+(+m)+'.'};
const einsatzText=(name,gebiet,ds)=>`Hallo ${String(name||'').split(' ')[0]}, dein Einsatz ist freigegeben:\n*${gebiet}*${ds&&ds.length?'\n'+ds.map(fmtLang).join(', '):''}\n\nKarte und Straßen in der Blackline-App: ${SITE}`;
const waKnopf=(name,text)=>`<a class="btn wa sm" href="${waLink(text)}" target="_blank" rel="noopener">WhatsApp an ${esc(String(name||'').split(' ')[0])}</a>`;
// Freihand zeichnen: Finger oder Maus gedrückt halten und um die Straßen fahren
function lasso(map,onDone,onCancel){
 const el=map.getContainer();const was={d:map.dragging.enabled(),t:map.touchZoom.enabled(),z:map.doubleClickZoom.enabled()};
 map.dragging.disable();map.touchZoom.disable();map.doubleClickZoom.disable();el.classList.add('drawing');
 let pts=[],line=null,down=false,pid=null;
 const ll=e=>{const p=map.mouseEventToLatLng(e);return [+p.lat.toFixed(6),+p.lng.toFixed(6)]};
 const dn=e=>{if(e.button>0)return;down=true;pid=e.pointerId;try{el.setPointerCapture(pid)}catch(_){}pts=[ll(e)];if(line)map.removeLayer(line);line=L.polyline(pts,{color:'#e0312b',weight:3,dashArray:'6 6',interactive:false}).addTo(map);e.preventDefault();e.stopPropagation()};
 const mv=e=>{if(!down||e.pointerId!==pid)return;const p=ll(e),q=pts[pts.length-1],a=map.latLngToContainerPoint(p),b=map.latLngToContainerPoint(q);if(a.distanceTo(b)<4)return;pts.push(p);line.setLatLngs(pts);e.preventDefault();e.stopPropagation()};
 const up=e=>{if(!down)return;down=false;e.preventDefault();e.stopPropagation();
  if(pts.length<8){if(line)map.removeLayer(line);line=null;toast('Zu klein – einmal ganz um die Straßen herumfahren');return}
  stop();if(line)map.removeLayer(line);const eat=ev=>{ev.stopPropagation();ev.preventDefault()};el.addEventListener('click',eat,true);setTimeout(()=>el.removeEventListener('click',eat,true),400);onDone(pts)};
 const stop=()=>{el.removeEventListener('pointerdown',dn,true);el.removeEventListener('pointermove',mv,true);el.removeEventListener('pointerup',up,true);el.removeEventListener('pointercancel',up,true);
  el.classList.remove('drawing');if(was.d)map.dragging.enable();if(was.t)map.touchZoom.enable();if(was.z)map.doubleClickZoom.enable()};
 el.addEventListener('pointerdown',dn,true);el.addEventListener('pointermove',mv,true);el.addEventListener('pointerup',up,true);el.addEventListener('pointercancel',up,true);
 return ()=>{stop();if(line)map.removeLayer(line);if(onCancel)onCancel()}}

let kreisTown=null,kreisSel=null,kreisMap=null;
// Abdeckung: wie viel eines Ortes eingekreist, vergeben, erledigt ist
const REG={nord:'Raum Heilbronn, Ludwigsburg & Kraichgau',sued:'Schwarzwald-Baar, Tuttlingen, Rottweil & Hegau'};
function gStatus(k,hat,doneN){const n=TOWNS[k].nstr||0,d=doneN||0;if(n&&d>=n)return 'fertig';if(d>0)return 'arbeit';return hat?'vergeben':'offen'}
const STXT={offen:'offen',vergeben:'vergeben',arbeit:'in Arbeit',fertig:'fertig'};
function abdeckung(t,hatSet,doneMap){const tot=TOWNS[t].wsum||0;let ein=0,ver=0,erl=0;
 for(const k of Object.keys(TOWNS)){const x=TOWNS[k];if(!x.eigen||x.base!==t)continue;const we=x.we[0]||0;ein+=we;if(hatSet.has(k))ver+=we;const n=x.nstr||0;if(n)erl+=we*Math.min(1,(doneMap[k]||0)/n)}
 const p=v=>tot?Math.min(100,Math.round(v/tot*100)):0;return {tot,ein,ver,erl,pe:p(ein),pv:p(ver),pd:p(erl),frei:Math.max(0,tot-ein)}}
const covBar=c=>`<span class="cov" role="img" aria-label="${c.pe} % eingekreist, ${c.pv} % vergeben, ${c.pd} % erledigt"><i class="c-d" style="width:${c.pd}%"></i><i class="c-v" style="width:${Math.max(0,c.pv-c.pd)}%"></i><i class="c-e" style="width:${Math.max(0,c.pe-c.pv)}%"></i></span>`;
const covTxt=c=>`${c.pe} % eingekreist · ${c.pd} % erledigt · ≈ ${c.frei.toLocaleString('de-DE')} WE frei`;
async function kreisTab(){
 const tm=document.getElementById('tm');
 const orte=ORTE().filter(isMan);
 if(!orte.length){tm.innerHTML='<div class="card pad"><b>Zurzeit gibt es keinen Ort zum Selbsteinteilen.</b><p class="mut" style="margin:6px 0 0">Neue Orte, die ihr selbst einteilen wollt, werden ohne feste Gebiete eingespielt und erscheinen dann hier.</p></div>';return}
 const t=orte.includes(kreisTown)?kreisTown:orte[0];kreisTown=t;
 const since=iso(new Date(Date.now()-7*864e5));
 const [pf,as,all,ab,pc]=await Promise.all([sb.from('profiles').select('*').eq('active',true).order('name'),sb.from('assignments').select('*').gte('day',since),sb.from('assignments').select('town,gebiet,berater,day'),sb.from('absences').select('*').gte('bis',since).order('von'),sb.from('progress').select('town'),loadEigen()]);
 if(pf.error||as.error||all.error||ab.error)return msg(tm,'err',errText(pf.error||as.error||all.error||ab.error));
 const hat=new Set(all.data.map(a=>a.town)),doneN={};(pc.data||[]).forEach(r=>{doneN[r.town]=(doneN[r.town]||0)+1});
 const cov={};orte.forEach(o=>cov[o]=abdeckung(o,hat,doneN));
 const everyone=pf.data,plan=everyone.filter(p=>p.planbar!==false),A={},nameOf={};as.data.forEach(a=>A[a.day+'|'+a.berater]=a);everyone.forEach(p=>nameOf[p.id]=p.name);
 await loadColors(everyone);
 tm.innerHTML=`<div class="card"><div class="pad"><div class="khead"><div><b>Gebiete selbst einkreisen</b><p class="mut" style="margin:4px 0 0">„Gebiet einkreisen“ antippen und mit Finger oder Maus einmal um die Straßen fahren. Graue Straßen gehören noch zu keinem Gebiet. Ein eingekreistes Gebiet antippen, um es zu vergeben oder zu löschen.</p></div>
  <div class="kbtn"><button class="btn red" id="mx">✎ Gebiet einkreisen</button>${hausBtns('kh','btn sec sm')}</div></div>
  <div class="opick"><button class="ocur" id="ocur" aria-expanded="false"><span class="on1"><b>${esc(TOWNS[t].name)}</b><span class="mut">${covTxt(cov[t])}</span></span>${covBar(cov[t])}<span class="ochev">Ort wechseln ▾</span></button>
   <div class="ogrid" id="ogrid" hidden>${['nord','sued'].map(r=>{const os=orte.filter(o=>(TOWNS[o].reg||'nord')===r);return os.length?`<h4>${REG[r]}</h4><div class="otiles">${os.map(o=>`<button data-town="${o}" class="otile${o===t?' on':''}"><b>${esc(TOWNS[o].name)}</b>${covBar(cov[o])}<small>${cov[o].pe} % eingekreist · ≈ ${cov[o].frei.toLocaleString('de-DE')} WE frei</small></button>`).join('')}</div>`:''}).join('')}
   <p class="covleg"><i class="c-d"></i>erledigt <i class="c-v"></i>vergeben <i class="c-e"></i>eingekreist <i class="c-f"></i>frei</p></div></div>
  <div style="margin-top:8px">${legend(everyone.filter(p=>p.planbar!==false))}<p class="mut stleg">Auf der Karte: <b>grau</b> = noch nicht vergeben · Farbe = Berater · Prozent = erledigt · <b>✓</b> = fertig</p></div><div id="kmsg"></div></div>
  <div class="kgrid"><div id="kmap"></div><div class="pad" id="ka"></div></div></div>`;
 const og=document.getElementById('ogrid'),oc=document.getElementById('ocur');
 oc.onclick=()=>{og.hidden=!og.hidden;oc.setAttribute('aria-expanded',String(!og.hidden))};
 og.onclick=e=>{const b=e.target.closest('button[data-town]');if(b){kreisTown=b.dataset.town;kreisSel=null;kreisTab()}};
 const done=async(type,text,extra)=>{const y=scrollY;await kreisTab();scrollTo(0,y);const el=document.getElementById('kmsg');msg(el,type,text);if(extra)el.insertAdjacentHTML('beforeend',`<div style="margin-top:-4px">${extra}</div>`)};
 if(kreisMap){kreisMap.remove();kreisMap=null}
 const map=kreisMap=L.map('kmap');
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);
 await manMapInit({plan,all:all.data,ab:ab.data,A,nameOf,done,everyone,doneN},t,map,document.getElementById('ka'));
}
async function manMapInit(ctx,t,map,pa){
 const [ST,HS]=await Promise.all([townData(t),houseData(t)]);
 const keys=Object.keys(TOWNS).filter(k=>TOWNS[k].eigen&&TOWNS[k].base===t);
 const EST={};await Promise.all(keys.map(async k=>{let s=await townData(k);if(!s.some(x=>x.h))s=townCache[k]=ensureH(s,TOWNS[k].poly,ST,HS).map(x=>({...x,t:1}));EST[k]=s}));
 const who={};keys.forEach(k=>{who[k]=new Map()});
 ctx.all.forEach(a=>{if(who[a.town])(who[a.town].get(a.berater)||who[a.town].set(a.berater,[]).get(a.berater)).push(a.day)});
 const pctOf=k=>{const n=EST[k]?EST[k].length:0;return n?Math.min(100,Math.round(((ctx.doneN||{})[k]||0)/n*100)):0};
 const stOf=k=>{const n=EST[k]?EST[k].length:0,d=(ctx.doneN||{})[k]||0;if(n&&d>=n)return 'fertig';if(d>0)return 'arbeit';return who[k]&&who[k].size?'vergeben':'offen'};
 const baseL=L.layerGroup().addTo(map),areaL=L.layerGroup().addTo(map),hl=L.layerGroup().addTo(map),hit=L.layerGroup();
 const bounds=[];
 for(const s of ST){if(s.l.length){L.polyline(s.l,{color:'#9a968f',weight:3,opacity:.55,interactive:false}).addTo(baseL);s.l.forEach(l=>l.forEach(p=>bounds.push(p)))}}
 const ptsOf=sts=>{const b=[];sts.forEach(s=>{if(s.l.length)s.l.forEach(l=>l.forEach(p=>b.push(p)));else b.push(s.c)});return b};
 function drawAreas(skip){areaL.clearLayers();
  keys.forEach(k=>{if(k===skip||!EST[k].length)return;const cs=gebCols(who[k]),col=cs[0],st=stOf(k),fertig=st==='fertig';
   for(const s of EST[k]){if(!s.l.length){L.circleMarker(s.c,{radius:6,color:col,weight:3,fillOpacity:.5}).addTo(areaL).on('click',()=>sel(k));continue}
    L.polyline(s.l,{color:col,weight:14,opacity:fertig?.1:.18,lineCap:'round'}).addTo(areaL).on('click',()=>sel(k));L.polyline(s.l,{color:col,weight:4,opacity:fertig?.45:.85,lineCap:'round',dashArray:fertig?'2 8':null}).addTo(areaL).on('click',()=>sel(k))}
   const c=L.latLngBounds(ptsOf(EST[k])).getCenter(),pct=pctOf(k);
   L.marker(c,{icon:L.divIcon({className:'',html:`<div class="glabel wide st-${st}" style="background:${fertig?'#167a42':labelBg(cs)}">${fertig?'✓ ':''}${esc(TOWNS[k].name)}${st==='arbeit'?` · ${pct} %`:''}</div>`,iconSize:null,iconAnchor:[0,0]})}).addTo(areaL).on('click',()=>sel(k))})}
 drawAreas();
 if(bounds.length)map.fitBounds(bounds,{padding:[20,20]});else map.setView([49.2,9.2],13);
 hausKnoepfe('kh',houseLayer(map,HS,{minZoom:16,on:false}),map,16);
 const tomorrow=(()=>{let d=addDays(TODAY,1);while(!isWork(d))d=addDays(d,1);return d})();
 const absOf=(pid,d)=>ctx.ab.find(x=>x.berater===pid&&d>=x.von&&d<=x.bis);
 const fmt=d=>{const [y,m,dd]=d.split('-');return wdOf(d)+' '+(+dd)+'.'+(+m)+'.'};
 const daysFor=(pid,start,n)=>{const out=[];let d=start;for(let k=0;out.length<n&&k<90;k++){if(isWork(d)&&!absOf(pid,d))out.push(d);d=addDays(d,1)}return out};
 const startDef=planWeek&&planWeek>tomorrow?(()=>{let d=planWeek;while(!isWork(d))d=addDays(d,1);return d})():tomorrow;
 const nextName=()=>{let n=1;const ns=new Set(keys.map(k=>TOWNS[k].name));while(ns.has(`${TOWNS[t].name} ${n}`))n++;return `${TOWNS[t].name} ${n}`};
 const mx=document.getElementById('mx');
 let cancel=null;
 const stopDraw=()=>{if(cancel){const c=cancel;cancel=null;c()}};
 const formHtml=(def,days)=>`<div class="row"><select id="pab" class="ctl" aria-label="Berater">${ctx.plan.map(p=>`<option value="${p.id}"${p.id===def?' selected':''}>${esc(p.name)}</option>`).join('')}</select>
   <label class="mut">ab <input type="date" id="pad" class="ctl" value="${startDef}"></label>
   <label class="mut">Tage <input type="number" id="pan" class="ctl" min="1" max="30" value="${days}" style="width:70px"></label></div><div id="pav"></div>`;
 const formUpd=(k,others)=>{const pid=document.getElementById('pab').value,start=document.getElementById('pad').value||tomorrow,n=Math.max(1,Math.min(30,+document.getElementById('pan').value||1));
  const ds=daysFor(pid,start,n);const conf=ds.map(d=>ctx.A[d+'|'+pid]).filter(a=>a&&a.town!==k);
  const ot=others.filter(b=>b!==pid);let w='';
  if(conf.length)w+=`<div class="warn">Überschreibt: ${conf.map(a=>`${fmt(a.day)} ${esc(kurz(a.town,a.gebiet))}`).join(', ')}. Diese Tage werden wieder offen.</div>`;
  if(ot.length>=2)w+=`<div class="warn">Dieses Gebiet hat schon zwei Berater (${ot.map(b=>esc(ctx.nameOf[b]||'?')).join(', ')}). Mehr als zwei geht nicht.</div>`;
  else if(ot.length===1)w+=`<div class="warn">Dann laufen zwei Berater in diesem Gebiet (mit ${esc(ctx.nameOf[ot[0]]||'?')}).</div>`;
  if(ds.length<n)w+=`<div class="warn">Nur ${ds.length} Arbeitstage gefunden.</div>`;
  document.getElementById('pav').innerHTML=`<div class="days">${ds.map(d=>`<span>${fmt(d)}</span>`).join('')}</div>`+w;
  return {pid,ds,ok:ot.length<2&&ds.length>0}};
 const vergeben=async(k,pid,ds)=>{let r=await sb.from('days').upsert(ds.map(d=>({day:d})),{onConflict:'day',ignoreDuplicates:true});
  if(!r.error)r=await sb.from('assignments').upsert(ds.map((d,i)=>({day:d,berater:pid,town:k,gebiet:1,part:i+1,parts:ds.length})),{onConflict:'day,berater'});
  if(!r.error)r=await sb.from('days').update({released:true,released_at:new Date().toISOString()}).in('day',ds);return r};
 const waNach=(pid,name,ds)=>waKnopf(ctx.nameOf[pid],einsatzText(ctx.nameOf[pid],name,ds));
 function idle(){hl.clearLayers();pa.innerHTML=`<p class="mut" style="margin:0">${keys.length?`${keys.length} ${keys.length===1?'Gebiet':'Gebiete'} eingekreist. Gebiet antippen zum Vergeben oder Bearbeiten – oder ein neues einkreisen.`:`${esc(TOWNS[t].name)} ist noch nicht eingeteilt. Kreise das erste Gebiet ein.`}</p>`}
 // Neues Gebiet einkreisen
 function start(){if(editing)return;kreisSel=null;hl.clearLayers();
  pa.innerHTML=`<div class="warn" style="margin:0"><b>Jetzt einkreisen:</b> Finger oder Maus auf die Karte setzen und einmal um die Straßen herumfahren, dann loslassen.</div><button class="btn sec sm" id="mxc" style="margin-top:8px">Abbrechen</button>`;
  mx.classList.add('on');
  cancel=lasso(map,pts=>{cancel=null;mx.classList.remove('on');neu(pts)},()=>{mx.classList.remove('on');idle()});
  document.getElementById('mxc').onclick=stopDraw;
  if(innerWidth<1000)map.getContainer().scrollIntoView({behavior:'smooth',block:'center'})}
 function neu(pts){
  const poly=pts.filter((p,i)=>i===0||mDist(p,pts[i-1])>3);
  const R=auswahl(ST,HS,q=>inPoly(q,poly),belegt(keys.map(k=>EST[k])));
  hl.clearLayers();L.polygon(poly,{color:'#151416',weight:2,dashArray:'6 6',fillOpacity:.06,interactive:false}).addTo(hl);
  zeige(R.streets);
  if(!R.streets.length){pa.innerHTML=`<div class="warn" style="margin:0">Im eingekreisten Bereich liegen keine freien Straßen.</div><button class="btn red sm" id="mredo" style="margin-top:8px">Neu einkreisen</button>`;document.getElementById('mredo').onclick=start;return}
  const need=Math.max(1,Math.round(R.we/WEDAY));
  pa.innerHTML=`<label class="mut" style="display:block">Name des Gebiets<input id="mname" class="ctl" style="width:100%;margin-top:4px" value="${esc(nextName())}" maxlength="60"></label>
   <p style="margin:8px 0 0"><b>${R.streets.length} Straßen · ${R.adr} Adressen · ≈ ${R.we} WE · ${need} ${need===1?'Tag':'Tage'}</b></p>
   ${R.doppelt?`<p class="mut" style="margin:4px 0 0">Teile von ${R.doppelt} ${R.doppelt===1?'Straße gehören':'Straßen gehören'} schon zu einem anderen Gebiet und bleiben dort.</p>`:''}
   ${formHtml('',need)}
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn red" id="pago">Speichern, zuweisen und freigeben</button><button class="btn sec" id="msave">Nur speichern</button><button class="btn sec" id="mredo">Neu einkreisen</button></div>
   <p class="mut" style="margin:8px 0 0">Die Freigabe gilt für den ganzen Tag: Auch die anderen Berater sehen dann ihre Einsätze an diesen Tagen.</p>`;
  const u=()=>formUpd('',[]);pa.querySelectorAll('select,input[type=date],input[type=number]').forEach(el=>el.oninput=el.onchange=u);u();
  document.getElementById('mredo').onclick=start;
  const save=async assign=>{const name=document.getElementById('mname').value.trim();if(!name)return msg(document.getElementById('pav'),'err','Bitte einen Namen eingeben.');
   const f=assign?u():null;if(assign&&!f.ok)return;
   pa.querySelectorAll('button').forEach(b=>b.disabled=true);
   const ring=poly.map(p=>[+p[0].toFixed(6),+p[1].toFixed(6)]);
   const ins=await sb.from('eigengebiete').insert({town:t,name,poly:[ring],streets:R.streets,adr:R.adr,we:R.we}).select('id').single();
   if(ins.error){pa.querySelectorAll('button').forEach(b=>b.disabled=false);return msg(document.getElementById('pav'),'err',errText(ins.error))}
   const k='e'+ins.data.id;TOWNS[k]={name,eigen:true,base:t,poly:[ring],sums:[R.adr],we:[R.we]};townCache[k]=R.streets.map(s=>({...s,t:1}));
   if(!assign)return ctx.done('ok',`Gebiet „${name}“ gespeichert. Tippe es auf der Karte an, um es zu vergeben.`);
   const r=await vergeben(k,f.pid,f.ds);
   if(r.error)return ctx.done('err',`Gebiet „${name}“ gespeichert, aber nicht vergeben: ${errText(r.error)}`);
   planWeek=mondayOf(f.ds[0]);ctx.done('ok',`„${name}“ an ${ctx.nameOf[f.pid]} vergeben und freigegeben: ${f.ds.map(fmt).join(', ')}`,waNach(f.pid,name,f.ds))};
  document.getElementById('pago').onclick=()=>save(true);document.getElementById('msave').onclick=()=>save(false);
  if(innerWidth<1000)pa.scrollIntoView({behavior:'smooth',block:'nearest'})}
 function zeige(sts,col='#151416'){hl.clearLayers();for(const s of sts){for(const l of s.l)L.polyline(l,{color:col,weight:7,opacity:.75,interactive:false}).addTo(hl);if(!s.l.length)L.circleMarker(s.c,{radius:6,color:col,weight:3,fillOpacity:.4,interactive:false}).addTo(hl)}}
 // Vorhandenes Gebiet: vergeben, bearbeiten, löschen
 function sel(k){if(cancel||editing)return;kreisSel=k;const x=TOWNS[k],w=who[k],cnt=[...w.values()].reduce((a,d)=>a+d.length,0);
  hl.clearLayers();for(const s of EST[k])for(const l of s.l)L.polyline(l,{color:'#151416',weight:9,opacity:.55,interactive:false}).addTo(hl);
  const need=Math.max(1,Math.round(x.we[0]/WEDAY)),rest=Math.max(1,need-cnt),def=w.size?[...w.keys()][0]:'';
  const span=ds=>{ds=[...ds].sort();const f=d=>{const [y,m,dd]=d.split('-');return (+dd)+'.'+(+m)+'.'};return ds[0]===ds[ds.length-1]?f(ds[0]):f(ds[0])+'–'+f(ds[ds.length-1])};
  pa.innerHTML=`<div style="display:flex;gap:10px;align-items:center"><span class="gdot" style="background:${labelBg(gebCols(w))}"></span><div><b>${esc(x.name)}</b> <span class="pill st-${stOf(k)}">${STXT[stOf(k)]}${stOf(k)==='arbeit'?' · '+pctOf(k)+' %':''}</span><br><span class="mut">${EST[k].length} Straßen · ${x.sums[0]} Adressen · ≈ ${x.we[0]} WE · ${need} ${need===1?'Tag':'Tage'}</span></div></div>
   <div id="klast"></div><p style="margin:8px 0 0">Bisher: ${w.size?[...w].map(([b,ds])=>`<i class="bdot" style="background:${berCol(b)}"></i>${esc(ctx.nameOf[b]||'?')} (${span(ds)})`).join(', '):'noch nicht vergeben'}</p>
   ${w.size?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${[...w].map(([b,ds])=>waKnopf(ctx.nameOf[b],einsatzText(ctx.nameOf[b],x.name,ds.filter(d=>d>=TODAY).sort()))).join('')}</div>`:''}
   ${formHtml(def,rest)}
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn red" id="pago">Zuweisen und freigeben</button><button class="btn sec" id="medit">✎ Bearbeiten</button><button class="btn sec" id="mdel">Löschen</button></div>
   <p class="mut" style="margin:8px 0 0">Die Freigabe gilt für den ganzen Tag: Auch die anderen Berater sehen dann ihre Einsätze an diesen Tagen.</p>`;
  sb.from('progress').select('street,done_by,done_name,done_at').eq('town',k).then(r=>{const el=document.getElementById('klast');if(el&&!r.error)el.innerHTML=lastLine(lastOf(r.data))+(r.data.length?`<div class="last">${r.data.length} von ${EST[k].length} Straßen erledigt</div>`:'')});
  const u=()=>{const f=formUpd(k,[...w.keys()]);document.getElementById('pago').disabled=!f.ok;return f};pa.querySelectorAll('select,input').forEach(el=>el.oninput=el.onchange=u);u();
  document.getElementById('pago').onclick=async()=>{const f=u();if(!f.ok)return;const b=document.getElementById('pago');b.disabled=true;b.textContent='Speichere …';
   const r=await vergeben(k,f.pid,f.ds);if(r.error){b.disabled=false;b.textContent='Zuweisen und freigeben';return msg(document.getElementById('pav'),'err',errText(r.error))}
   planWeek=mondayOf(f.ds[0]);ctx.done('ok',`„${x.name}“ an ${ctx.nameOf[f.pid]} vergeben und freigegeben: ${f.ds.map(fmt).join(', ')}`,waNach(f.pid,x.name,f.ds))};
  document.getElementById('medit').onclick=()=>edit(k);
  document.getElementById('mdel').onclick=async()=>{
   if(!confirm(`„${x.name}“ löschen?${cnt?` Die ${cnt} Einsätze in diesem Gebiet werden dabei entfernt.`:''} Abgehakte Straßen gehen verloren.`))return;
   let r=await sb.from('assignments').delete().eq('town',k);
   if(!r.error)r=await sb.from('progress').delete().eq('town',k);
   if(!r.error)r=await sb.from('eigengebiete').delete().eq('id',+k.slice(1));
   if(r.error)return msg(document.getElementById('pav'),'err',errText(r.error));
   delete TOWNS[k];delete townCache[k];delete houseCache[k];kreisSel=null;ctx.done('ok',`„${x.name}“ gelöscht.`)};
  if(innerWidth<1000)pa.scrollIntoView({behavior:'smooth',block:'nearest'})}
 // Bearbeiten: Name, Straßen antippen, Bereich dazu einkreisen oder wegnehmen
 let editing=null;
 function edit(k){const x=TOWNS[k];editing=k;mx.disabled=true;
  let cur=EST[k].map(s=>({...s,l:s.l.map(l=>l.slice()),h:(s.h||[]).slice()}));const rings=ringsOf(x.poly).slice();
  const andere=()=>belegt(keys.filter(o=>o!==k).map(o=>EST[o]));
  drawAreas(k);hit.clearLayers();
  for(const s of ST){if(!s.l.length)continue;L.polyline(s.l,{color:'#000',weight:22,opacity:0,lineCap:'round'}).addTo(hit).on('click',e=>{L.DomEvent.stop(e);if(!cancel)antippen(s.n)})}
  hit.addTo(map);
  const sum=()=>({adr:cur.reduce((a,s)=>a+s.a,0),we:cur.reduce((a,s)=>a+s.we,0)});
  function render(){zeige(cur);const z=sum(),need=Math.max(1,Math.round(z.we/WEDAY));const el=document.getElementById('estat');if(el)el.innerHTML=`<b>${cur.length} Straßen · ${z.adr} Adressen · ≈ ${z.we} WE · ${need} ${need===1?'Tag':'Tage'}</b>`}
  function antippen(n){
   if(cur.some(s=>s.n===n)){cur=cur.filter(s=>s.n!==n);toast(n+' entfernt')}
   else{const R=auswahl(ST,HS,()=>true,andere(),n);if(!R.streets.length)return toast(n+' gehört schon zu einem anderen Gebiet');cur=mergeSt(cur,R.streets,HS);toast(n+' hinzugefügt')}
   render()}
  function zeichnen(plus){const b=document.getElementById(plus?'eadd':'erem');b.classList.add('on');pa.querySelectorAll('button').forEach(x=>{if(x!==b)x.disabled=true});
   b.textContent='Abbrechen';const old=b.onclick;b.onclick=stopDraw;
   if(innerWidth<1000){map.getContainer().scrollIntoView({behavior:'smooth',block:'center'});toast('Jetzt auf der Karte einkreisen')}
   const fertig=()=>{b.classList.remove('on');b.textContent=plus?'+ Bereich dazu einkreisen':'− Bereich wegnehmen';b.onclick=old;pa.querySelectorAll('button').forEach(x=>x.disabled=false)};
   cancel=lasso(map,pts=>{cancel=null;fertig();const ring=pts.filter((p,i)=>i===0||mDist(p,pts[i-1])>3).map(p=>[+p[0].toFixed(6),+p[1].toFixed(6)]);
    if(plus){const B=andere(),S=belegt([cur]);for(const n in S.L)(B.L[n]=B.L[n]||[]).push(...S.L[n]);S.H.forEach(j=>B.H.add(j));
     const R=auswahl(ST,HS,q=>inPoly(q,ring),B);if(!R.streets.length){toast('Dort sind keine freien Straßen');return}cur=mergeSt(cur,R.streets,HS);rings.push(ring);toast(R.streets.length+' Straßen dazu')}
    else{const vor=cur.length;cur=cur.map(s=>neuRechnen({...s,l:clipLines(s.l,q=>!inPoly(q,ring)),h:s.h.filter(j=>!inPoly([HS[j][0],HS[j][1]],ring))},HS)).filter(s=>lenOf(s.l)>=20||s.h.length);toast(vor-cur.length?`${vor-cur.length} Straßen entfernt`:'Bereich weggenommen')}
    render()},fertig)}
  pa.innerHTML=`<b>Gebiet bearbeiten</b>
   <label class="mut" style="display:block;margin-top:8px">Name des Gebiets<input id="ename" class="ctl" style="width:100%;margin-top:4px" value="${esc(x.name)}" maxlength="60"></label>
   <p style="margin:8px 0 0" id="estat"></p>
   <p class="mut" style="margin:6px 0 10px"><b>Straße antippen:</b> fügt sie hinzu oder nimmt sie heraus. Für mehrere Straßen auf einmal einen Bereich einkreisen.</p>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sec sm" id="eadd">+ Bereich dazu einkreisen</button><button class="btn sec sm" id="erem">− Bereich wegnehmen</button></div>
   <div id="emsg"></div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn red" id="esave">Änderungen speichern</button><button class="btn sec" id="ecan">Abbrechen</button></div>`;
  render();
  document.getElementById('eadd').onclick=()=>zeichnen(true);document.getElementById('erem').onclick=()=>zeichnen(false);
  const ende=()=>{stopDraw();editing=null;mx.disabled=false;map.removeLayer(hit);hit.clearLayers();drawAreas()};
  document.getElementById('ecan').onclick=()=>{ende();sel(k)};
  document.getElementById('esave').onclick=async()=>{const name=document.getElementById('ename').value.trim();
   if(!name)return msg(document.getElementById('emsg'),'err','Bitte einen Namen eingeben.');
   if(!cur.length)return msg(document.getElementById('emsg'),'err','Das Gebiet hat keine Straßen mehr. Zum Entfernen bitte „Löschen“ nehmen.');
   const z=sum(),streets=cur.map(s=>({n:s.n,a:s.a,we:s.we,c:s.c,l:s.l,h:s.h}));
   const b=document.getElementById('esave');b.disabled=true;b.textContent='Speichere …';
   const r=await sb.from('eigengebiete').update({name,streets,adr:z.adr,we:z.we,poly:rings}).eq('id',+k.slice(1));
   if(r.error){b.disabled=false;b.textContent='Änderungen speichern';return msg(document.getElementById('emsg'),'err',errText(r.error))}
   TOWNS[k]={...x,name,poly:rings,sums:[z.adr],we:[z.we]};townCache[k]=streets.map(s=>({...s,t:1}));delete houseCache[k];
   ende();kreisSel=k;ctx.done('ok',`„${name}“ gespeichert: ${streets.length} Straßen, ≈ ${z.we} WE.`)};
  if(innerWidth<1000)pa.scrollIntoView({behavior:'smooth',block:'nearest'})}
 mx.onclick=()=>{if(cancel&&!editing)stopDraw();else start()};
 if(kreisSel&&TOWNS[kreisSel]&&keys.includes(kreisSel)){sel(kreisSel);const b=ptsOf(EST[kreisSel]);if(b.length)map.fitBounds(L.latLngBounds(b),{padding:[30,30],maxZoom:17})}else idle();
}

// ---------- Treffpunkte: Bäcker und Supermärkte ----------
let POI=null;
let treffDay=null,treffTown=null;
const routeUrl=(lat,lon)=>`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`;
async function treffTab(){
 const tm=subEl();
 if(!POI){try{POI=await fetch('../poi.json?v='+(window.DATA_V||'')+Date.now().toString().slice(0,7)).then(r=>r.ok?r.json():{})}catch(e){POI={}}}
 const keys=ORTE();const t=[treffTown,kreisTown,keys[0]].find(k=>k&&TOWNS[k]&&!TOWNS[k].eigen);treffTown=t;
 const P=POI[t];
 const nextWork=(()=>{let d=addDays(TODAY,new Date().getHours()>=14?1:0);while(!isWork(d))d=addDays(d,1);return d})();
 const tday=treffDay&&treffDay>=TODAY?treffDay:nextWork;
 const {data:tps}=await sb.from('treffpunkte').select('*').eq('town',t).gte('day',TODAY).order('day');
 const mapsUrl=x=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.s?`${x.n}, ${x.s}, ${x.o}`:`${x.lat},${x.lon}`);
 const line=x=>x.s?`${x.s}, ${x.o}`:`${x.o} (ohne Hausnummer)`;
 const feats=x=>{const f=[];
  if(x.typ==='b')f.push(x.sitz===true?'<span>✓ Sitzplätze innen</span>':x.sitz===false?'<span class="no">keine Sitzplätze</span>':'<span class="q">Sitzplätze unbekannt</span>');
  if(x.park)f.push(`<span${x.park.frei===false?' class="no"':''}>${x.park.d<=20?'Parkplatz direkt dort':'Parkplatz '+x.park.d+' m'}${x.park.frei===true?' · kostenlos':x.park.frei===false?' · kostenpflichtig':''}${x.park.plaetze?' · '+x.park.plaetze+' Plätze':''}</span>`);else f.push('<span class="q">Parkplatz unbekannt</span>');
  if(x.aussen)f.push('<span>Außenplätze</span>');
  if(x.oh)f.push(`<span class="q">${esc(ohDe(x.oh))}</span>`);return f.join('')};
 const card=(x,i,typ)=>`<div class="tp${i===0&&typ==='b'&&x.sitz&&x.park?' best':''}" data-i="${i}" data-typ="${typ}"><div class="tph"><b>${esc(x.n)}</b>${i===0&&typ==='b'&&x.sitz&&x.park?'<span class="pill">Empfehlung</span>':''}</div><div class="tpa">${esc(line(x))}</div><div class="tpf">${feats(x)}</div>
  <div class="tpb"><button class="btn sm" data-act="adr">Adresse kopieren</button><button class="btn sm" data-act="link">Maps-Link kopieren</button><button class="btn ok sm" data-act="wa">In WhatsApp teilen</button><a class="btn sm" href="${mapsUrl(x)}" target="_blank" rel="noopener">Bewertungen &amp; Route</a><button class="btn red sm" data-act="fest">Als Treffpunkt festlegen</button></div></div>`;
 tm.innerHTML=`<div class="card"><div class="pad"><div class="chips">${keys.map(k=>`<button data-town="${k}" class="${k===t?'on':''}">${esc(TOWNS[k].name)}</button>`).join('')}</div></div></div>
 <div class="card"><h2><span>Treffpunkt festlegen · ${esc(TOWNS[t].name)}</span></h2><div class="pad">
  <div class="row" style="border:0;padding:0"><label class="mut">Tag <input type="date" id="tfd" class="ctl" value="${tday}" min="${TODAY}"></label><label class="mut">Uhrzeit <input type="time" id="tfu" class="ctl" value="08:30" step="300"></label></div>
  <p class="mut" style="margin:8px 0 0">Unten bei einem Bäcker oder Supermarkt „Als Treffpunkt festlegen“ antippen. Die Berater, die an dem Tag in ${esc(TOWNS[t].name)} sind, sehen ihn dann auf ihrer Startseite – mit Route.</p>
  ${(tps||[]).length?`<div class="tplist">${tps.map(x=>`<div class="row"><b>${fmtLang(x.day)}</b><span style="flex:1">${x.uhrzeit?esc(x.uhrzeit)+' Uhr · ':''}${esc(x.name)}${x.adresse?`<br><span class="mut">${esc(x.adresse)}</span>`:''}</span><button class="btn sec sm" data-del="${x.day}">Entfernen</button></div>`).join('')}</div>`:'<p class="mut" style="margin:8px 0 0">Noch kein Treffpunkt festgelegt.</p>'}
  <div id="tfm"></div></div></div>
 ${!P?`<div class="card pad"><p class="mut">Für ${esc(TOWNS[t].name)} sind noch keine Treffpunkte geladen.</p></div>`:`
 <h2><span>Bäcker in ${esc(TOWNS[t].name)}</span></h2><p class="mut" style="margin:-4px 4px 8px">Mit Sitzplätzen innen und Parkplatz zuerst.</p>
 <div class="card">${P.b.length?P.b.map((x,i)=>card(x,i,'b')).join(''):'<div class="pad mut">Keine Bäckerei gefunden.</div>'}</div>
 <h2><span>Supermärkte mit Parkplatz</span></h2><p class="mut" style="margin:-4px 4px 8px">Kostenlose Parkplätze zuerst.</p>
 <div class="card">${P.m.length?P.m.map((x,i)=>card(x,i,'m')).join(''):'<div class="pad mut">Kein Supermarkt mit eingetragenem Parkplatz gefunden.</div>'}</div>
 <p class="mut pad">Quelle: OpenStreetMap, Stand ${esc(P.stand||'')}. Sitzplätze und Parkplätze so, wie sie dort eingetragen sind. Bewertungen und Öffnungszeiten am besten über „Bewertungen &amp; Route“ in Google Maps prüfen.</p>`}`;
 tm.querySelector('.chips').onclick=e=>{const b=e.target.closest('button[data-town]');if(b){treffTown=b.dataset.town;treffTab()}};
 tm.onclick=async e=>{const b=e.target.closest('button[data-act]');if(!b)return;const c=b.closest('.tp');const x=P[c.dataset.typ][+c.dataset.i];
  const url=mapsUrl(x),txt=`${x.n}\n${line(x)}\n${url}`;
  if(b.dataset.act==='adr')copyText(`${x.n}, ${line(x)}`,'Adresse kopiert');
  else if(b.dataset.act==='link')copyText(txt,'Name, Adresse und Maps-Link kopiert');
  else if(b.dataset.act==='wa')window.open('https://wa.me/?text='+encodeURIComponent('Treffpunkt: '+txt),'_blank');
  else if(b.dataset.act==='fest'){const day=document.getElementById('tfd').value,uz=document.getElementById('tfu').value;if(!day)return msg(document.getElementById('tfm'),'err','Bitte einen Tag wählen.');
   b.disabled=true;const r=await sb.from('treffpunkte').upsert({day,town:t,name:x.n,adresse:line(x),lat:x.lat,lon:x.lon,uhrzeit:uz||null},{onConflict:'day,town'});
   if(r.error){b.disabled=false;return msg(document.getElementById('tfm'),'err',errText(r.error))}
   treffDay=day;toast(`Treffpunkt für ${fmtLang(day)} gespeichert`);treffTab()}};
 tm.addEventListener('click',async e=>{const d=e.target.closest('button[data-del]');if(!d)return;const r=await sb.from('treffpunkte').delete().eq('day',d.dataset.del).eq('town',t);if(r.error)return msg(document.getElementById('tfm'),'err',errText(r.error));toast('Treffpunkt entfernt');treffTab()});
}
function ohDe(o){const D={Mo:'Mo',Tu:'Di',We:'Mi',Th:'Do',Fr:'Fr',Sa:'Sa',Su:'So',PH:'Feiertag'};return o.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g,m=>D[m]).replace(/\boff\b/g,'zu').replace(/;\s*/g,' · ')}
function copyText(t,ok){const done=()=>toast(ok||'Kopiert');
 if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(done,()=>fb());else fb();
 function fb(){const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();try{document.execCommand('copy');done()}catch(e){prompt('Zum Kopieren:',t)}a.remove()}}
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),1800)}

// ---------- Heute: Tagesübersicht ----------
async function heuteTab(){
 const tm=document.getElementById('tm');if(!tm)return;const TM=addDays(TODAY,1);
 const [pf,dy,as,ab,pr,tp]=await Promise.all([sb.from('profiles').select('*').eq('active',true).order('name'),sb.from('days').select('*').in('day',[TODAY,TM]),sb.from('assignments').select('*').in('day',[TODAY,TM]),sb.from('absences').select('*').lte('von',TM).gte('bis',TODAY),sb.from('progress').select('*'),sb.from('treffpunkte').select('*').in('day',[TODAY,TM])]);
 const TPS={};((tp&&tp.data)||[]).forEach(x=>(TPS[x.day]=TPS[x.day]||[]).push(x));
 const err=pf.error||dy.error||as.error||ab.error||pr.error;if(err)return msg(tm,'err',errText(err));
 const D={};dy.data.forEach(d=>D[d.day]=d);const nm={};pf.data.forEach(p=>nm[p.id]=p.name);
 const today=as.data.filter(a=>a.day===TODAY),tomorrow=as.data.filter(a=>a.day===TM);
 const towns=[...new Set(today.map(a=>a.town))];await Promise.all(towns.map(townData));
 const t0=new Date();t0.setHours(0,0,0,0);
 const hh=d=>new Date(d).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
 const relBox=(d,label,list)=>{const x=D[d];const n=list.length;
  return `<div class="kpi"><span class="mut">${label} · ${wdOf(d)} ${(+d.slice(8))}.${(+d.slice(5,7))}.</span><b>${n} ${n===1?"Einsatz":"Einsätze"}</b>${!n?'<span class="pill">nichts geplant</span>':x&&x.released?'<span class="pill on">freigegeben</span>':`<button class="btn red sm" data-relday="${d}">Jetzt freigeben</button>`}${n?`<a class="btn wa sm" style="margin-top:6px" href="${waLink(tagText(d,list,nm,TPS[d]))}" target="_blank" rel="noopener">Einsätze teilen</a>`:''}</div>`};
 const absent=ab.data.filter(x=>x.von<=TODAY&&x.bis>=TODAY);
 const busyIds=new Set([...today.map(a=>a.berater),...absent.map(x=>x.berater)]);
 const idle=pf.data.filter(p=>p.planbar!==false&&!busyIds.has(p.id));
 const tiles=today.map(a=>{const ST=townCache[a.town]||[];const streets=ST.filter(s=>s.t===a.gebiet);const pg=pr.data.filter(p=>p.town===a.town&&p.gebiet===a.gebiet);
  const mineToday=pg.filter(p=>p.done_by===a.berater&&new Date(p.done_at)>=t0).sort((x,y)=>new Date(y.done_at)-new Date(x.done_at));
  const pct=streets.length?Math.round(pg.length/streets.length*100):0;const last=mineToday[0];
  const mins=last?Math.max(0,Math.round((Date.now()-new Date(last.done_at))/60000)):null,std=new Date().getHours();
  const dauer=m=>m<120?`${m} Min.`:`${Math.floor(m/60)} Std. ${m%60?m%60+' Min.':''}`.trim();
  const st=!last?(std>=10&&std<19?'<span class="pill warn">noch nichts abgehakt</span>':'<span class="pill">noch nicht gestartet</span>'):mins<60?`<span class="pill on">aktiv · vor ${mins<1?'1':mins} Min.</span>`:std<19?`<span class="pill warn">seit ${dauer(mins)} nichts abgehakt</span>`:`<span class="pill off">zuletzt ${hh(last.done_at)}</span>`;
  return `<div class="tile" style="--gc:${colOf(a.gebiet)}"><div class="th"><b>${esc(nm[a.berater]||'?')}</b>${st}</div>
  <div class="tg">${esc(gLabel(a.town,a.gebiet))}${a.part?` <span class="mut">· Tag ${a.part}/${a.parts}</span>`:''}</div>
  <div class="mut">Heute ${mineToday.length} Straßen · Gebiet gesamt ${pg.length}/${streets.length} (${pct} %)</div><div class="bar"><div style="width:${pct}%"></div></div>${lastLine(lastOf(pg))}
  <button class="btn sec sm" style="margin-top:10px" data-t="${a.town}" data-g="${a.gebiet}">Karte</button></div>`}).join('');
 tm.innerHTML=`<div class="kpis">${relBox(TODAY,'Heute',today)}${relBox(TM,'Morgen',tomorrow)}<div class="kpi"><span class="mut">Heute unterwegs</span><b>${today.length} von ${pf.data.filter(p=>p.planbar!==false).length}</b><span class="mut">${absent.length?absent.length+' abwesend':'niemand abwesend'}</span></div></div>
 <div id="hm"></div>
 ${today.length?`<div class="tiles">${tiles}</div>`:leer(ICO.heute,'Heute ist niemand eingeplant','Unter „Gebiete“ kreist du Gebiete ein und vergibst sie, unter „Planen“ siehst du die Woche.','<button class="btn red" data-go="gebiete">Zu den Gebieten</button>')}
 ${absent.length?`<div class="card"><h2><span>Abwesend heute</span></h2>${absent.map(x=>`<div class="row"><b>${esc(nm[x.berater]||'?')}</b><span class="pill abs">${esc(x.grund)}</span><span class="mut">bis ${(+x.bis.slice(8))}.${(+x.bis.slice(5,7))}.</span></div>`).join('')}</div>`:''}
 ${idle.length?`<div class="card"><h2><span>Heute ohne Einsatz</span></h2><div class="pad">${idle.map(p=>esc(p.name)).join(', ')}</div></div>`:''}
 <p class="mut" style="text-align:center">Stand ${hh(Date.now())} · aktualisiert sich alle 2 Minuten · <a href="#" id="hr">jetzt aktualisieren</a></p>
 <div id="tmx"></div>`;
 fortTab();
 if(!heuteTimer)heuteTimer=setInterval(()=>{if(tab==='heute'&&document.visibilityState==='visible'&&document.getElementById('tm')&&!document.getElementById('mv')&&!document.querySelector('.modal:not([hidden])'))heuteTab()},120000);
 tm.onclick=async e=>{const b=e.target.closest('button[data-relday]');if(b){const r=await sb.from('days').upsert({day:b.dataset.relday,released:true,released_at:new Date().toISOString()},{onConflict:'day'});if(r.error)return msg(document.getElementById('hm'),'err',errText(r.error));return heuteTab()}
  const k=e.target.closest('button[data-t]');if(k)return openMap(k.dataset.t,+k.dataset.g,()=>tlHome('heute'));
  if(e.target.id==='hr'){e.preventDefault();heuteTab()}
  const go=e.target.closest('[data-go]');if(go)tlHome(go.dataset.go)};
}

// ---------- Gebietsübersicht je Ort ----------
async function gebTab(){
 const tm=document.getElementById('tm');
 const t=gebTown;
 const [ST,HS,as,pr,pf]=await Promise.all([townData(t),houseData(t),sb.from('assignments').select('day,berater,gebiet').eq('town',t),sb.from('progress').select('gebiet,street,done_by,done_name,done_at').eq('town',t),sb.from('profiles').select('id,name,farbe,role,planbar')]);
 if(as.error||pr.error)return msg(tm,'err',errText(as.error||pr.error));
 const nm={};(pf.data||[]).forEach(p=>nm[p.id]=p.name);
 if(isMan(t)){const ks=Object.keys(TOWNS).filter(k=>TOWNS[k].eigen&&TOWNS[k].base===t);tm.innerHTML=`<div class="card"><div class="pad"><div class="chips">${ORTE().map(k=>`<button data-town="${k}" class="${k===t?'on':''}">${esc(TOWNS[k].name)}</button>`).join('')}</div></div></div><div class="card pad"><b>${esc(TOWNS[t].name)} teilt ihr selbst ein.</b><p class="mut" style="margin:6px 0 10px">Im Reiter „Einkreisen“ kreist du die Gebiete auf der Karte ein und vergibst sie. ${ks.length?`Bisher eingekreist: ${ks.map(k=>esc(TOWNS[k].name)).join(', ')}.`:'Bisher ist noch kein Gebiet eingekreist.'}</p><button class="btn red sm" id="gplan">Zum Reiter Einkreisen</button></div>`;tm.querySelector('.chips').onclick=e=>{const b=e.target.closest('button[data-town]');if(b){gebTown=b.dataset.town;tlHome('geb')}};document.getElementById('gplan').onclick=()=>{kreisTown=t;kreisSel=null;tlHome('kreis')};return}
 const K=TOWNS[t].sums.length;
 const G=Array.from({length:K},(_,i)=>({g:i+1,adr:TOWNS[t].sums[i],we:(TOWNS[t].we||[])[i]||0,streets:ST.filter(s=>s.t===i+1),who:new Set(),days:[],done:0}));
 await loadColors(pf.data||[]);
 as.data.forEach(a=>{const x=G[a.gebiet-1];if(!x)return;x.who.add(nm[a.berater]||'?');x.days.push(a.day);x.wb=x.wb||new Map();(x.wb.get(a.berater)||x.wb.set(a.berater,[]).get(a.berater)).push(a.day)});
 G.forEach(x=>{x.cs=gebCols(x.wb||new Map())});
 pr.data.forEach(p=>{const x=G[p.gebiet-1];if(x){x.done++;if(!x.last||new Date(p.done_at)>new Date(x.last.done_at))x.last=p}});
 G.forEach(x=>{x.mfh=0;x.efh=0});HS.forEach(h=>{const x=G[h[3]-1];if(!x)return;if(h[2]===1)x.mfh++;else if(h[2]===0)x.efh++});
 const span=ds=>{if(!ds.length)return'—';ds.sort();const f=d=>{const [y,m,dd]=d.split('-');return (+dd)+'.'+(+m)+'.'};return ds[0]===ds[ds.length-1]?f(ds[0]):f(ds[0])+'–'+f(ds[ds.length-1])};
 const total=G.reduce((s,x)=>s+x.adr,0),totWe=G.reduce((s,x)=>s+x.we,0),planned=G.filter(x=>x.who.size).length;
 tm.innerHTML=`<div class="card"><div class="pad"><div class="chips">${ORTE().map(k=>`<button data-town="${k}" class="${k===t?'on':''}">${esc(TOWNS[k].name)}</button>`).join('')}</div></div>
 <h2><span>${esc(TOWNS[t].name)} · ${K} Gebiete · ${total.toLocaleString('de-DE')} Adressen · ≈ ${totWe.toLocaleString('de-DE')} WE</span><span class="mut" style="flex:none">${planned} von ${K} eingeplant</span></h2><div class="pad" style="padding-top:0">${legend(pf.data||[],new Set(G.flatMap(x=>x.wb?[...x.wb.keys()]:[])))}</div><div id="gmap"></div><div class="pad mut" style="padding-top:8px;padding-bottom:10px">${hausBtns('gh','btn sec sm',' style="margin:0 8px 6px 0"')}Grau = noch nicht geplant, farbig = Farbe des Beraters. <i class="mfh sm">M</i> Mehrfamilienhaus &nbsp; <i class="efh"></i> Einfamilienhaus – nach dem Einblenden ab näherem Hineinzoomen sichtbar. Wohnungen und Haustyp nach Zensus 2022 (Statistisches Bundesamt, 100-m-Raster) und amtlichem Kataster (LGL-BW (2026), www.lgl-bw.de), beide Datenlizenz Deutschland – Namensnennung 2.0; Gebäude zusätzlich aus OpenStreetMap.</div></div>
 <div class="card"><table><tr><th>Gebiet</th><th>Umfang</th><th>Häuser</th><th>Berater</th><th>Tage</th><th style="width:26%">Fortschritt</th></tr>${G.map(x=>{const pct=x.streets.length?Math.round(x.done/x.streets.length*100):0;
  return `<tr data-g="${x.g}" style="cursor:pointer"><td><span class="gdot" style="background:${labelBg(x.cs)}">${x.g}</span></td><td><b>≈ ${x.we} WE</b><br><span class="mut">${x.adr} Adr. · ${Math.max(1,Math.round(x.we/WEDAY))} Tage</span></td><td><b>${x.mfh}</b> MFH<br><span class="mut">${x.efh} EFH</span></td><td>${x.wb?[...x.wb.keys()].map(b=>`<i class="bdot" style="background:${berCol(b)}"></i>${esc(nm[b]||'?')}`).join('<br>'):'<span class="pill off">offen</span>'}</td><td>${span(x.days)}</td><td>${x.done} / ${x.streets.length} Straßen<div class="bar"><div style="width:${pct}%"></div></div>${x.last?lastLine(x.last):''}</td></tr>`}).join('')}</table></div>`;
 tm.querySelector('.chips').onclick=e=>{const b=e.target.closest('button[data-town]');if(b){gebTown=b.dataset.town;tlHome('geb')}};
 if(gebMap){gebMap.remove();gebMap=null}
 const map=gebMap=L.map('gmap',{scrollWheelZoom:false});
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);
 const bounds=[],gb={};
 const pop=x=>`<b>Gebiet ${x.g}</b> · ≈ ${x.we} WE · ${x.mfh} MFH, ${x.efh} EFH<br>Berater: ${x.wb?[...x.wb.keys()].map(b=>`<i class="bdot" style="background:${berCol(b)}"></i>${esc(nm[b]||'?')}`).join(', '):'noch nicht geplant'}<br>Tage: ${span(x.days)}<br>Erledigt: ${x.done} von ${x.streets.length} Straßen${x.last?`<br>Zuletzt: ${lastTxt(x.last)}`:''}<br><button class="pbtn" data-open="${x.g}">Gebietskarte öffnen</button> <button class="pbtn" data-assign="${x.g}">Zuweisen</button>`;
 for(const x of G){gb[x.g]=[];let sx=0,sy=0,sw=0;
  for(const s of x.streets){sx+=s.c[0]*s.a;sy+=s.c[1]*s.a;sw+=s.a;
   if(!s.l.length){L.circleMarker(s.c,{radius:5,color:x.cs[0],weight:2,fillOpacity:.6}).addTo(map).bindPopup(()=>pop(x));gb[x.g].push(s.c);continue}
   L.polyline(s.l,{color:x.cs[0],weight:14,opacity:.16,lineCap:'round',interactive:false}).addTo(map);
   L.polyline(s.l,{color:x.cs[0],weight:4,opacity:.75,lineCap:'round'}).addTo(map).bindPopup(()=>pop(x));
   s.l.forEach(l=>l.forEach(p=>{bounds.push(p);gb[x.g].push(p)}))}
  if(sw)L.marker([sx/sw,sy/sw],{icon:L.divIcon({className:'',html:`<div class="glabel" style="background:${labelBg(x.cs)}">${x.g}</div>`,iconSize:[30,30],iconAnchor:[15,15]})}).addTo(map).bindPopup(()=>pop(x));
 }
 if(bounds.length)map.fitBounds(bounds,{padding:[20,20]});
 hausKnoepfe('gh',houseLayer(map,HS,{minZoom:16,col:h=>G[h[3]-1]?G[h[3]-1].cs[0]:GRAU,on:false}),map,16);
 map.on('popupopen',e=>{const b=e.popup.getElement().querySelector('[data-open]');if(b)b.onclick=()=>openMap(t,+b.dataset.open,()=>tlHome('geb'));const z=e.popup.getElement().querySelector('[data-assign]');if(z)z.onclick=async()=>{planTown=t;planSel=+z.dataset.assign;await tlHome('plan');const c=document.getElementById('pmapc');if(c)c.scrollIntoView({block:'start'})}});
 tm.querySelector('table').onclick=e=>{const r=e.target.closest('tr[data-g]');if(!r)return;tm.querySelectorAll('tr.gsel').forEach(x=>x.classList.remove('gsel'));r.classList.add('gsel');const ps=gb[r.dataset.g];if(ps&&ps.length){map.fitBounds(ps,{padding:[30,30],maxZoom:17});document.getElementById('gmap').scrollIntoView({behavior:'smooth',block:'center'})}};
}
const gebietOptions=(()=>{let o='<option value="">— frei —</option>';for(const k in TOWNS){o+=`<optgroup label="${esc(TOWNS[k].name)}">`+TOWNS[k].sums.map((a,i)=>`<option value="${k}|${i+1}">${esc(TOWNS[k].name)} · Gebiet ${i+1} (${a} Adr.)</option>`).join('')+'</optgroup>'}return o})();

const PERDAY=150,WEDAY=200;
const needDays=(t,i)=>{const T=TOWNS[t];return T.we?Math.max(1,Math.round(T.we[i]/WEDAY)):Math.ceil(T.sums[i]/PERDAY)};
const sizeTxt=(t,i)=>{const T=TOWNS[t];return T.we?`≈ ${T.we[i]} WE`:`${T.sums[i]} Adr.`};
const shortTown=t=>TOWNS[t]?TOWNS[t].name.split(' ')[0]:t;
const mondayOf=d=>{const [y,m,dd]=d.split('-').map(Number);const wd=(new Date(y,m-1,dd).getDay()+6)%7;return iso(new Date(y,m-1,dd-wd))};
const kw=d=>{const [y,m,dd]=d.split('-').map(Number);const t=new Date(Date.UTC(y,m-1,dd));const n=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-n);const y0=new Date(Date.UTC(t.getUTCFullYear(),0,1));return Math.ceil(((t-y0)/864e5+1)/7)};
const WDS=['So','Mo','Di','Mi','Do','Fr','Sa'];const wdOf=d=>{const [y,m,dd]=d.split('-').map(Number);return WDS[new Date(y,m-1,dd).getDay()]};
let planWeek=null,planDay=null;
// Tagesliste für die WhatsApp-Gruppe
const tagText=(d,list,nameOf,tps)=>`*Einsätze ${fmtLang(d)}*\n`+((tps||[]).length?tps.map(x=>`📍 Treffpunkt${tps.length>1?' '+townName(x.town):''}: ${x.uhrzeit?x.uhrzeit+' Uhr, ':''}${x.name}${x.adresse?', '+x.adresse:''}${x.lat?'\n'+routeUrl(x.lat,x.lon):''}`).join('\n')+'\n\n':'')+list.slice().sort((a,b)=>(nameOf[a.berater]||'').localeCompare(nameOf[b.berater]||'','de')).map(a=>`• ${nameOf[a.berater]||'?'} – ${gLabel(a.town,a.gebiet)}${a.part?` (Tag ${a.part}/${a.parts})`:''}`).join('\n')+`\n\nKarte und Straßen in der Blackline-App: ${SITE}`;
const FREI=new Set(['2026-12-24','2026-12-25','2026-12-26','2026-12-31','2027-01-01','2027-01-06','2027-03-26','2027-03-29','2027-05-01','2027-05-06','2027-05-17','2027-05-27','2027-10-03','2027-11-01','2027-12-24','2027-12-25','2027-12-26','2027-12-31']);
const addDays=(d,n)=>{const [y,m,dd]=d.split('-').map(Number);return iso(new Date(y,m-1,dd+n))};
const isWork=d=>{const [y,m,dd]=d.split('-').map(Number);return new Date(y,m-1,dd).getDay()!==0&&!FREI.has(d)};
async function planTab(){
 const tm=document.getElementById('tm');
 const since=iso(new Date(Date.now()-7*864e5));
 const [pf,dy,as,all,ab,tp]=await Promise.all([sb.from('profiles').select('*').eq('active',true).order('name'),sb.from('days').select('*').gte('day',since).order('day'),sb.from('assignments').select('*').gte('day',since),sb.from('assignments').select('town,gebiet,berater,day'),sb.from('absences').select('*').gte('bis',since).order('von'),sb.from('treffpunkte').select('*').gte('day',since)]);
 const TPS={};((tp&&tp.data)||[]).forEach(x=>(TPS[x.day]=TPS[x.day]||[]).push(x));
 if(pf.error||dy.error||as.error||all.error||ab.error)return msg(tm,'err',errText(pf.error||dy.error||as.error||all.error||ab.error));
 const absOf=(pid,day)=>ab.data.find(x=>x.berater===pid&&day>=x.von&&day<=x.bis);
 const fmtD=d=>{const [y,m,dd]=d.split('-');return (+dd)+'.'+(+m)+'.'};
 const everyone=pf.data;const plan=everyone.filter(p=>p.planbar!==false);const days=dy.data;const A={};as.data.forEach(a=>A[a.day+'|'+a.berater]=a);
 const nameOf={};everyone.forEach(p=>nameOf[p.id]=p.name);
 await loadColors(everyone);
 const holders={},count={};all.data.forEach(a=>{const k=a.town+'|'+a.gebiet;(holders[k]=holders[k]||new Set()).add(a.berater);count[k]=(count[k]||0)+1});
 const open=[];for(const t in TOWNS)if(!TOWNS[t].eigen&&!TOWNS[t].manuell)TOWNS[t].sums.forEach((adr,i)=>{const k=t+'|'+(i+1),need=needDays(t,i),rest=need-(count[k]||0);if(rest>0)open.push({k,t,g:i+1,need,rest})});
 const optsFor=(pid,v)=>{let o='<option value="">— frei —</option>';const eg=Object.keys(TOWNS).filter(k=>TOWNS[k].eigen);if(eg.length)o+=`<optgroup label="Selbst eingekreiste Gebiete">`+eg.map(k=>{const key=k+'|1',others=[...(holders[key]||[])].filter(b=>b!==pid).map(b=>nameOf[b]||'?'),full=others.length>=2&&key!==v;return `<option value="${key}"${key===v?' selected':''}${full?' disabled':''}>${esc(TOWNS[k].name)} (≈ ${TOWNS[k].we[0]} WE)${others.length?(full?' – voll: ':' – mit ')+esc(others.join(', ')):''}</option>`}).join('')+'</optgroup>';for(const k in TOWNS){if(TOWNS[k].eigen||TOWNS[k].manuell)continue;o+=`<optgroup label="${esc(TOWNS[k].name)}">`+TOWNS[k].sums.map((a,i)=>{const key=k+'|'+(i+1);const others=[...(holders[key]||[])].filter(b=>b!==pid).map(b=>nameOf[b]||'?');const full=others.length>=2&&key!==v;
  return `<option value="${key}"${key===v?' selected':''}${full?' disabled':''}>${esc(TOWNS[k].name)} · Gebiet ${i+1} (${sizeTxt(k,i)})${others.length?(full?' – voll: ':' – mit ')+esc(others.join(', ')):''}</option>`}).join('')+'</optgroup>'}return o};
 const D={};days.forEach(d=>D[d.day]=d);
 if(!planWeek){const f=days.find(d=>d.day>=TODAY);planWeek=mondayOf(f?f.day:addDays(TODAY,1))}
 const WK=[0,1,2,3,4,5].map(i=>addDays(planWeek,i));
 const people=everyone.filter(p=>p.planbar!==false||WK.some(d=>A[d+'|'+p.id]));
 const wkRel=WK.filter(d=>isWork(d)&&D[d]),allRel=wkRel.length&&wkRel.every(d=>D[d].released);
 let html=`<div class="card"><div class="wk"><button class="btn sec sm" data-wk="-7" aria-label="Woche zurück">‹</button><div><b>KW ${kw(planWeek)}</b><span>${fmtD(WK[0])} – ${fmtD(WK[5])}${WK[5].slice(0,4)}</span></div><button class="btn sec sm" data-wk="7" aria-label="Woche vor">›</button>
 <span style="flex:1"></span>${allRel?'<span class="pill on">Woche freigegeben</span>':`<button class="btn red sm" id="relweek">Woche freigeben</button>`}</div>
 <div class="scroll wgrid"><table class="grid"><tr><th class="nm">Berater</th>${WK.map(d=>{const x=D[d],w=isWork(d);return `<th class="${d===TODAY?'tday':''}"><div>${wdOf(d)} ${fmtD(d)}</div>${!w?'<span class="pill">frei</span>':x&&x.released?`<button class="rel on" data-rel="${d}" data-v="0" title="Freigabe zurücknehmen">✓ frei&shy;gegeben</button>`:`<button class="rel" data-rel="${d}" data-v="1">freigeben</button>`}${w&&people.some(p=>A[d+'|'+p.id])?`<button class="rel wa" data-wa="${d}" title="Einsätze dieses Tages per WhatsApp teilen">WhatsApp</button>`:''}</th>`}).join('')}</tr>
 ${people.map(p=>`<tr><td class="nm"><b>${esc(p.name.split(' ')[0])}</b></td>${WK.map(d=>{if(!isWork(d))return '<td class="off"></td>';const a=A[d+'|'+p.id],x=absOf(p.id,d);
   if(x&&!a)return `<td><span class="cab">${esc(x.grund)}</span></td>`;
   if(a)return `<td><button class="cell" data-day="${d}" data-p="${p.id}" style="--gc:${colOf(a.gebiet)}"><b>${esc(kurz(a.town,a.gebiet))}</b>${a.part?`<small>Tag ${a.part}/${a.parts}</small>`:''}</button></td>`;
   return `<td><button class="cell empty" data-day="${d}" data-p="${p.id}" aria-label="${esc(p.name)} ${fmtD(d)} einplanen">+</button></td>`}).join('')}</tr>`).join('')}</table></div>
 ${(()=>{const WD6=WK.filter(isWork);if(!planDay||!WD6.includes(planDay))planDay=WD6.includes(TODAY)?TODAY:(WD6.find(d=>d>TODAY)||WD6[0]);
  return `<div class="dview"><div class="dchips">${WD6.map(d=>`<button data-dsel="${d}" class="${d===planDay?'on':''}${d===TODAY?' tday':''}"><b>${wdOf(d)}</b><span>${fmtD(d)}</span>${D[d]&&D[d].released?'<i>✓</i>':''}</button>`).join('')}</div>
  ${WD6.map(d=>{const x=D[d],list=people.map(p=>A[d+'|'+p.id]).filter(Boolean);return `<div class="dpane" data-dpane="${d}"${d===planDay?'':' hidden'}>
   <div class="dhead"><b>${fmtDay(d)}</b><span style="flex:1"></span>${x&&x.released?`<button class="rel on" data-rel="${d}" data-v="0">✓ freigegeben</button>`:`<button class="rel" data-rel="${d}" data-v="1">freigeben</button>`}${list.length?`<button class="rel wa" data-wa="${d}">WhatsApp</button>`:''}</div>
   <div class="dtreff">${(TPS[d]||[]).map(x=>`<span>📍 ${x.uhrzeit?esc(x.uhrzeit)+' · ':''}<b>${esc(x.name)}</b> <span class="mut">(${esc(townName(x.town))})</span></span>`).join('')}<button class="lnk" data-treff="${d}">${(TPS[d]||[]).length?'Treffpunkt ändern':'+ Treffpunkt festlegen'}</button></div>
   ${people.map(p=>{const a=A[d+'|'+p.id],ab=absOf(p.id,d);return `<div class="drow"><i class="bdot" style="background:${berCol(p.id)}"></i><b>${esc(p.name.split(' ')[0])}</b>${ab&&!a?`<span class="cab">${esc(ab.grund)}</span>`:a?`<button class="cell" data-day="${d}" data-p="${p.id}" style="--gc:${colOf(a.gebiet)}"><b>${esc(kurz(a.town,a.gebiet))}</b>${a.part?`<small>Tag ${a.part}/${a.parts}</small>`:''}</button>`:`<button class="cell empty" data-day="${d}" data-p="${p.id}" aria-label="${esc(p.name)} einplanen">+</button>`}</div>`}).join('')}
   <div class="pad mut" style="padding-top:6px">${list.length} von ${people.length} eingeplant</div></div>`}).join('')}</div>`})()}
 <div class="pad mut" style="padding-top:8px">Feld antippen zum Ändern. Berater sehen einen Tag erst nach der Freigabe. Ein Gebiet kann höchstens an 2 Berater gehen.</div><div class="pad" style="padding-top:0" id="pm"></div></div>`;
 if(ORTE().some(k=>!isMan(k)))html+=`<div class="card" id="pmapc"><div class="pad"><b>Gebiete auf der Karte zuweisen</b><p class="mut" style="margin:4px 0 10px">Ort wählen, Gebiet auf der Karte antippen, Berater wählen – fertig. Grau = noch nicht geplant, farbig = Farbe des Beraters.</p><div class="chips" id="pchips"></div><div id="plegend"></div><div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${hausBtns('ph','btn sec sm')}</div></div><div id="pmap"></div><div class="pad" id="pa"><span class="mut">Tippe ein Gebiet auf der Karte an.</span></div></div>`;
 if(open.length)html+=`<div class="card pad"><b>Offene Gebiete: ${open.length}</b> <span class="mut">(${open.reduce((x,o)=>x+o.rest,0)} Berater-Tage)</span><p class="mut" style="margin:6px 0 10px">${open.slice(0,40).map(o=>esc(TOWNS[o.t].name)+' '+o.g+(o.rest<o.need?` (${o.rest} von ${o.need} Tagen)`:'')).join(' · ')}${open.length>40?' …':''}</p>
 <button class="btn ok sm" id="fill">Offene Gebiete einplanen</button> <span class="mut">Verteilt sie ab morgen auf freie Tage der Berater, jedes Gebiet an einen Berater für alle Tage. Angefangene Gebiete bleiben beim bisherigen Berater. Ausfallzeiten und freigegebene Tage bleiben unberührt.</span></div>`;
 html+=`<details class="card"${ab.data.length?" open":""}><summary>Ausfallzeiten (${ab.data.length})</summary><div class="pad"><p class="mut" style="margin:0 0 10px">Krank, Urlaub oder ein Termin: Der Berater fällt nur für diesen Zeitraum aus. Seine Einsätze in dieser Zeit werden entfernt, danach ist er wieder normal eingeplant. Seine Gebiete erscheinen unten als „offen“ und lassen sich auf die anderen verteilen.</p>
 <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select id="abp" class="ctl" aria-label="Berater">${everyone.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
 <label class="mut">von <input type="date" id="abv" class="ctl" value="${addDays(TODAY,1)}" required></label><label class="mut">bis <input type="date" id="abb" class="ctl" value="${addDays(TODAY,1)}" required></label>
 <select id="abg" class="ctl" aria-label="Grund"><option>Krank</option><option>Urlaub</option><option>Sonstiges</option></select><button class="btn red sm" id="abgo">Ausfallzeit eintragen</button></div></div>
 ${ab.data.length?`<table><tr><th>Berater</th><th>Zeitraum</th><th>Grund</th><th></th></tr>${ab.data.map(x=>`<tr><td><b>${esc(nameOf[x.berater]||'?')}</b></td><td>${fmtD(x.von)}${x.bis!==x.von?' – '+fmtD(x.bis):''}</td><td><span class="pill abs">${esc(x.grund)}</span></td><td style="text-align:right"><button class="btn sec sm" data-delabs="${x.id}">Löschen</button></td></tr>`).join('')}</table>`:''}</details>`;
 html+=`<details class="card"><summary>Weitere Arbeitstage (z. B. Sonntag)</summary><div class="pad"><div style="display:flex;gap:8px;flex-wrap:wrap"><input type="date" id="nd" class="ctl"><button class="btn sec sm" id="addday">Tag hinzufügen</button></div></div></details>`;
 html+=`<div class="modal" id="cm" hidden><div class="mbox"><b id="cmt"></b><select id="cms" class="ctl" style="width:100%;margin:12px 0"></select><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn sec sm" id="cmx">Abbrechen</button><button class="btn sec sm" id="cmf">Frei</button><button class="btn red sm" id="cmo">Speichern</button></div></div></div>`;
 tm.innerHTML=html;
 const pm=document.getElementById('pm');
 const done=async(type,text)=>{const y=scrollY;await planTab();scrollTo(0,y);msg(document.getElementById('pm'),type,text);document.getElementById('pm').scrollIntoView({block:'center'})};
 await loadColors(everyone);
 if(document.getElementById('pmapc'))planMapInit({plan,all:all.data,ab:ab.data,A,nameOf,done,everyone});
 else{const c=document.createElement('div');c.className='card pad';c.innerHTML='<b>Gebiete einkreisen und vergeben</b><p class="mut" style="margin:6px 0 10px">Alle Orte teilt ihr selbst ein: unter „Gebiete“ das Gebiet umkreisen, Berater und Tage wählen – fertig. Die Einsätze erscheinen dann hier im Wochenplan.</p><button class="btn red sm" id="tokreis">Zu den Gebieten</button>';document.getElementById('pm').closest('.card').after(c);c.querySelector('#tokreis').onclick=()=>tlHome('gebiete')}
 tm.onchange=async e=>{const s=e.target.closest('select[data-day]');if(!s)return;const day=s.dataset.day,p=s.dataset.p;
  };
 const setCell=async(day,p,val)=>{if(val&&!D[day]){const r0=await sb.from('days').upsert({day},{onConflict:'day',ignoreDuplicates:true});if(r0.error)return done('err',errText(r0.error))}
  const r=val?await sb.from('assignments').upsert({day,berater:p,town:val.split('|')[0],gebiet:+val.split('|')[1],part:null,parts:null},{onConflict:'day,berater'}):await sb.from('assignments').delete().eq('day',day).eq('berater',p);
  if(r.error)return done('err',errText(r.error));const y=scrollY;await planTab();scrollTo(0,y)};
 tm.onclick=async e=>{
  const wb=e.target.closest('button[data-wk]');if(wb){planWeek=addDays(planWeek,+wb.dataset.wk);planDay=null;return planTab()}
  const ds=e.target.closest('button[data-dsel]');if(ds){planDay=ds.dataset.dsel;tm.querySelectorAll('[data-dsel]').forEach(b=>b.classList.toggle('on',b===ds));tm.querySelectorAll('[data-dpane]').forEach(x=>x.hidden=x.dataset.dpane!==planDay);return}
  const wab=e.target.closest('button[data-wa]');if(wab){const d=wab.dataset.wa,list=everyone.map(p=>A[d+'|'+p.id]).filter(Boolean);if(!list.length)return;window.open(waLink(tagText(d,list,nameOf,TPS[d])),'_blank','noopener');return}
  const trb=e.target.closest('button[data-treff]');if(trb){const d=trb.dataset.treff,a=everyone.map(p=>A[d+'|'+p.id]).find(Boolean);treffDay=d;if(a)treffTown=TOWNS[a.town]&&TOWNS[a.town].base||a.town;mehrSub='treff';return tlHome('mehr')}
  const cb=e.target.closest('button.cell');
  if(cb){const m=document.getElementById('cm'),a=A[cb.dataset.day+'|'+cb.dataset.p];document.getElementById('cmt').textContent=`${nameOf[cb.dataset.p]} · ${wdOf(cb.dataset.day)} ${fmtD(cb.dataset.day)}`;
   document.getElementById('cms').innerHTML=optsFor(cb.dataset.p,a?a.town+'|'+a.gebiet:'');m.hidden=false;
   document.getElementById('cmx').onclick=()=>m.hidden=true;m.onclick=ev=>{if(ev.target===m)m.hidden=true};document.getElementById('cmf').onclick=()=>{m.hidden=true;setCell(cb.dataset.day,cb.dataset.p,'')};document.getElementById('cmo').onclick=()=>{m.hidden=true;setCell(cb.dataset.day,cb.dataset.p,document.getElementById('cms').value)};return}
  if(e.target.id==='relweek'){const ds=WK.filter(d=>isWork(d)&&(D[d]||people.some(p=>A[d+'|'+p.id])));if(!ds.length)return done('info','In dieser Woche ist nichts geplant.');
   const r=await sb.from('days').upsert(ds.map(d=>({day:d,released:true,released_at:new Date().toISOString()})),{onConflict:'day'});if(r.error)return done('err',errText(r.error));return done('okm',`KW ${kw(planWeek)} ist freigegeben (${ds.length} Tage).`)}
  const rb=e.target.closest('button[data-rel]');
  if(rb){const v=rb.dataset.v==='1';const r=D[rb.dataset.rel]?await sb.from('days').update({released:v,released_at:v?new Date().toISOString():null}).eq('day',rb.dataset.rel):await sb.from('days').upsert({day:rb.dataset.rel,released:v,released_at:v?new Date().toISOString():null},{onConflict:'day'});if(r.error)return msg(pm,'err',errText(r.error));const y=scrollY;await planTab();return scrollTo(0,y)}
  if(e.target.id==='addday'){const v=document.getElementById('nd').value;if(!v)return msg(pm,'err','Bitte ein Datum wählen.');const r=await sb.from('days').upsert({day:v},{onConflict:'day',ignoreDuplicates:true});if(r.error)return msg(pm,'err',errText(r.error));return planTab()}
  if(e.target.id==='abgo'){
   const pid=document.getElementById('abp').value,von=document.getElementById('abv').value,bis=document.getElementById('abb').value,grund=document.getElementById('abg').value;
   if(!von||!bis)return done('err','Bitte „von“ und „bis“ angeben.');if(bis<von)return done('err','„bis“ liegt vor „von“.');
   const r0=await sb.from('absences').insert({berater:pid,von,bis,grund});if(r0.error)return done('err',errText(r0.error));
   const r=await sb.from('assignments').delete({count:'exact'}).eq('berater',pid).gte('day',von).lte('day',bis);if(r.error)return done('err',errText(r.error));
   return done('okm',`${nameOf[pid]}: ${grund} vom ${fmtD(von)} bis ${fmtD(bis)} eingetragen, ${r.count||0} Einsätze entfernt. Die frei gewordenen Gebiete stehen unter „Offene Gebiete“.`);
  }
  const da=e.target.closest('button[data-delabs]');
  if(da){const r=await sb.from('absences').delete().eq('id',da.dataset.delabs);if(r.error)return done('err',errText(r.error));return done('okm','Ausfallzeit gelöscht. Der Berater kann in dieser Zeit wieder eingeplant werden.')}
  if(e.target.id==='fill'){
   if(!plan.length)return done('err','Niemand ist eingeplant.');
   const start=addDays(TODAY,1);const rel=new Set(days.filter(d=>d.released).map(d=>d.day));
   const wd=[];let d=start;const grow=n=>{while(wd.length<n){if(isWork(d)&&!rel.has(d))wd.push(d);d=addDays(d,1)}};grow(30);
   const busy=new Set(as.data.map(a=>a.day+'|'+a.berater));const rows=[];const hold={};for(const k in holders)hold[k]=new Set(holders[k]);
   for(const o of open){
    const h=hold[o.k]||new Set();const elig=h.size?plan.filter(p=>h.has(p.id)):plan;/* automatisch nie einen zweiten Berater ins Gebiet – das macht der Teamleiter von Hand */
    if(!elig.length)continue;let best=null;
    for(let i=0;!best&&i<400;i++){grow(i+o.rest);for(const p of elig){let ok=true;for(let j=0;j<o.rest;j++)if(busy.has(wd[i+j]+'|'+p.id)||absOf(p.id,wd[i+j])){ok=false;break}if(ok){best={i,p};break}}}
    if(!best)continue;
    for(let j=0;j<o.rest;j++){const day=wd[best.i+j];busy.add(day+'|'+best.p.id);rows.push({day,berater:best.p.id,town:o.t,gebiet:o.g,part:o.need-o.rest+j+1,parts:o.need})}
    (hold[o.k]=hold[o.k]||new Set()).add(best.p.id);
   }
   if(!rows.length)return done('info','Nichts einzuplanen.');
   const dr=[...new Set(rows.map(r=>r.day))].map(x=>({day:x}));
   let r=await sb.from('days').upsert(dr,{onConflict:'day',ignoreDuplicates:true});
   if(!r.error)r=await sb.from('assignments').insert(rows);
   if(r.error)return done('err',errText(r.error));
   const last=rows.reduce((m,x)=>x.day>m?x.day:m,'');
   return done('okm',`${rows.length} Einsätze eingeplant. Letzter Einsatztag jetzt: ${fmtDay(last)}. Bitte kurz prüfen, dann wie gewohnt freigeben.`);
  }
  if(e.target.id==='vorlage'){
   msg(pm,'info','Wird übernommen …');
   const vr=await sb.from('vorlage').select('*').gte('day',TODAY).order('day');
   if(vr.error)return msg(pm,'err',errText(vr.error));
   if(!vr.data.length)return msg(pm,'err','Keine Planvorlage vorhanden.');
   const byName={},first={};plan.forEach(p=>{const n=p.name.trim().toLowerCase();byName[n]=p;const f=n.split(/\s+/)[0];first[f]=first[f]===undefined?p:null});
   const who=s=>byName[s.toLowerCase()]||first[s.toLowerCase()]||null;
   const miss=[...new Set(vr.data.map(v=>v.slot).filter(n=>!who(n)))];
   const daysRows=[...new Set(vr.data.map(v=>v.day))].map(d=>({day:d}));
   const rows=vr.data.filter(v=>who(v.slot)&&!A[v.day+'|'+who(v.slot).id]&&!absOf(who(v.slot).id,v.day)).map(v=>({day:v.day,berater:who(v.slot).id,town:v.town,gebiet:v.gebiet,part:v.part,parts:v.parts}));
   let r=await sb.from('days').upsert(daysRows,{onConflict:'day',ignoreDuplicates:true});
   if(!r.error&&rows.length)r=await sb.from('assignments').upsert(rows,{onConflict:'day,berater',ignoreDuplicates:true});
   if(r.error)return done('err',errText(r.error));
   return done(miss.length?'info':'okm',`${rows.length} Einsätze übernommen.`+(miss.length?` Ohne Zugang, daher nicht eingeplant: ${miss.join(', ')}. Diese Namen unter „Berater“ anlegen und die Vorlage noch einmal übernehmen.`:''));
  }};
}

async function fortTab(){
 const tm=subEl();
 const [pr,as,pf]=await Promise.all([sb.from('progress').select('*'),sb.from('assignments').select('*'),sb.from('profiles').select('id,name')]);
 if(pr.error||as.error)return msg(tm,'err',errText(pr.error||as.error));
 const nm={};(pf.data||[]).forEach(p=>nm[p.id]=p.name);
 const keys=new Map();as.data.forEach(a=>{const k=a.town+'|'+a.gebiet;if(!keys.has(k))keys.set(k,new Set());keys.get(k).add(nm[a.berater]||'?')});
 pr.data.forEach(p=>{const k=p.town+'|'+p.gebiet;if(!keys.has(k))keys.set(k,new Set())});
 if(!keys.size){tm.innerHTML='';return}
 const towns=[...new Set([...keys.keys()].map(k=>k.split('|')[0]))];
 await Promise.all(towns.map(townData));
 const doneBy={};pr.data.forEach(p=>{(doneBy[p.town+'|'+p.gebiet]=doneBy[p.town+'|'+p.gebiet]||[]).push(p)});
 let html='';
 for(const t of Object.keys(TOWNS).filter(t=>towns.includes(t))){
  const ST=townCache[t];const gs=[...keys.keys()].filter(k=>k.startsWith(t+'|')).map(k=>+k.split('|')[1]).sort((a,b)=>a-b);
  html+=`<div class="card"><h2><span>${esc(TOWNS[t].name)}</span></h2><table><tr><th>Gebiet</th><th>Berater</th><th style="width:45%">Straßen erledigt</th><th></th></tr>`+gs.map(g=>{
   const streets=ST.filter(s=>s.t===g),tot=streets.length,d=(doneBy[t+'|'+g]||[]).length,pct=tot?Math.round(d/tot*100):0;
   return `<tr><td><b>${g}</b></td><td>${esc([...(keys.get(t+'|'+g)||[])].join(', '))}</td><td>${d} von ${tot} · ${pct} %<div class="bar"><div style="width:${pct}%"></div></div>${lastLine(lastOf(doneBy[t+'|'+g]))}</td><td><button class="btn sec sm" data-t="${t}" data-g="${g}">Karte</button></td></tr>`}).join('')+`</table></div>`}
 tm.innerHTML=`<h3 class="sub">Fortschritt aller Gebiete</h3>`+html;
 tm.onclick=e=>{const b=e.target.closest('button[data-t]');if(b){e.stopPropagation();openMap(b.dataset.t,+b.dataset.g,()=>tlHome('heute'))}};
}

async function teamTab(){
 const tm=subEl();
 const {data,error}=await sb.from('profiles').select('*').order('name');
 if(error)return msg(tm,'err',errText(error));
 await loadColors(data);
 const pin=()=>String(Math.floor(100000+Math.random()*900000));
 tm.innerHTML=`<div class="card pad"><b>Neuen Zugang anlegen</b><form id="nf" style="margin-top:10px">
 <div class="field"><label for="nn">Name</label><input id="nn" required></div>
 <div class="field"><label for="nl">Benutzername</label><input id="nl" autocapitalize="none" required></div>
 <div class="field"><label for="np">PIN</label><input id="np" inputmode="numeric" minlength="6" required value="${pin()}"></div>
 <div class="field"><label for="nr">Rolle</label><select id="nr"><option value="berater">Berater</option><option value="teamleiter">Teamleiter</option></select></div>
 <button class="btn">Zugang anlegen</button><div id="nm"></div></form></div>
 <div class="card"><h2><span>Alle Zugänge (${data.length})</span></h2><table><tr><th>Name</th><th>Farbe</th><th>Benutzername</th><th>Rolle</th><th>Status</th><th></th></tr>${data.map(p=>`<tr><td><b>${esc(p.name)}</b></td><td><input type="color" class="bcol" data-farbe="${p.id}" value="${p.farbe||GRAU}" aria-label="Farbe von ${esc(p.name)}" title="Farbe auf der Karte"></td><td>${esc(p.login)}</td><td>${p.role==='teamleiter'?'Teamleiter':'Berater'}</td><td>${p.active?'<span class="pill on">aktiv</span>':'<span class="pill off">gesperrt</span>'}${p.planbar===false?' <span class="pill off">nicht im Plan</span>':''}</td>
 <td style="white-space:nowrap">${p.id===uid?(p.planbar===false?`<button class="btn sec sm" data-plan="${p.id}">Wieder einplanen</button>`:''):`<button class="btn sec sm" data-act="${p.id}" data-v="${p.active?0:1}">${p.active?'Sperren':'Freischalten'}</button> ${p.planbar===false?`<button class="btn sec sm" data-plan="${p.id}">Wieder einplanen</button> `:''}<button class="btn sec sm" data-pin="${p.id}" data-name="${esc(p.name)}" data-login="${esc(p.login)}">Neue PIN</button>`}</td></tr>`).join('')}</table><div class="pad" id="tmm"></div></div>`;
 document.getElementById('nn').oninput=e=>{document.getElementById('nl').value=slugName(e.target.value)};
 tm.querySelectorAll('input.bcol').forEach(el=>el.onchange=async()=>{const c=el.value;const used=data.find(q=>q.id!==el.dataset.farbe&&q.farbe&&q.farbe.toLowerCase()===c.toLowerCase());const r=await sb.from('profiles').update({farbe:c}).eq('id',el.dataset.farbe);if(r.error)return msg(document.getElementById('tmm'),'err',errText(r.error));BCOL[el.dataset.farbe]=c;const q=data.find(x=>x.id===el.dataset.farbe);if(q)q.farbe=c;msg(document.getElementById('tmm'),used?'err':'ok',used?`Farbe gespeichert – aber ${used.name} hat dieselbe Farbe. Besser eine andere wählen.`:'Farbe gespeichert.')});
 const share=(name,login,p)=>`Hallo ${name}, dein Zugang zum Blackline-Teambereich:\n${SITE}\nBenutzername: ${login}\nPIN: ${p}\nBitte die PIN nicht weitergeben.`;
 const showCopy=(el,text)=>{el.innerHTML=`<div class="msg okm">Fertig. Diese Nachricht kannst du dem Berater per WhatsApp schicken:</div><pre style="white-space:pre-wrap;background:#f1efe9;padding:10px;border-radius:10px;margin:0 0 8px">${esc(text)}</pre><button class="btn sec sm" id="cp">Nachricht kopieren</button>`;
  document.getElementById('cp').onclick=async()=>{try{await navigator.clipboard.writeText(text);document.getElementById('cp').textContent='Kopiert'}catch(e){document.getElementById('cp').textContent='Bitte von Hand markieren und kopieren'}}};
 document.getElementById('nf').onsubmit=async e=>{e.preventDefault();const m=document.getElementById('nm');
  const name=document.getElementById('nn').value.trim(),login=document.getElementById('nl').value.trim().toLowerCase(),p=document.getElementById('np').value.trim(),role=document.getElementById('nr').value;
  if(!/^\d{6,}$/.test(p))return msg(m,'err','Die PIN muss aus mindestens 6 Ziffern bestehen.');
  msg(m,'info','Wird angelegt …');
  const tmp=supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,storageKey:'tmp-anlage'}});
  const {data:su,error:se}=await tmp.auth.signUp({email:loginToEmail(login),password:p});
  if(se)return msg(m,'err',errText(se));
  if(!su.user||(su.user.identities&&!su.user.identities.length))return msg(m,'err','Diesen Benutzernamen gibt es schon.');
  if(!su.session)return msg(m,'err','Zugang angelegt, aber nicht aktiv. In Supabase muss „Confirm email“ ausgeschaltet sein.');
  const r=await sb.from('profiles').insert({id:su.user.id,name,login,role});
  if(r.error)return msg(m,'err',errText(r.error));
  await teamTab();showCopy(document.getElementById('tmm'),share(name,login,p));
 };
 tm.querySelector('table').parentElement.onclick=async e=>{
  const a=e.target.closest('button[data-act]');const pb=e.target.closest('button[data-pin]');const out=document.getElementById('tmm');
  if(a){const r=await sb.from('profiles').update({active:a.dataset.v==='1'}).eq('id',a.dataset.act);if(r.error)return msg(out,'err',errText(r.error));return teamTab()}
  const pl=e.target.closest('button[data-plan]');if(pl){const r=await sb.from('profiles').update({planbar:true}).eq('id',pl.dataset.plan);if(r.error)return msg(out,'err',errText(r.error));return teamTab()}
  if(pb){const np=pin();const r=await sb.rpc('set_pin',{p_user:pb.dataset.pin,p_pin:np});if(r.error)return msg(out,'err',errText(r.error));showCopy(out,share(pb.dataset.name,pb.dataset.login,np))}
 };
}

// Für automatische Tests
window.__bl={om:(...a)=>openMap(...a),km:()=>kreisMap,pm:()=>planMap,gm:()=>gebMap};
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&me)showLogin()});
start();
}
