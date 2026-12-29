// Konto, zdobyte szczyty i automatyczne odhaczanie
(()=>{
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const online=!!(SUPABASE_URL&&SUPABASE_KEY);
const peaks=ATLAS.filter(t=>t[0]!=='Połonina Wetlińska'); // to grzbiet, nie pojedynczy szczyt
let session=online?load('session',null):null;
const key=()=>'done:'+(session?session.user.id:'guest');
let done=load(key(),{}); // {nazwa:{done,at}}
let exact=load('peaks',{}),watch=null;

// --- Supabase (REST) ---
async function api(path,opt={},token){
 const r=await fetch(SUPABASE_URL+path,{...opt,headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...opt.headers}});
 const t=await r.text(),j=t?JSON.parse(t):null;
 if(!r.ok)throw new Error(j?.msg||j?.error_description||j?.message||'Błąd '+r.status);
 return j;
}
const keep=j=>{session={access_token:j.access_token,refresh_token:j.refresh_token,expires:Date.now()+j.expires_in*1000,user:{id:j.user.id,email:j.user.email}};save('session',session)};
async function token(){
 if(Date.now()>session.expires-60000)keep(await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})}));
 return session.access_token;
}
let syncing=false,again=false;
async function sync(){
 if(!session)return;
 if(syncing){again=true;return}
 syncing=true;const uid=session.user.id;
 try{
  const t=await token(),rows=await api('/rest/v1/summits?select=peak,done,at',{},t);
  if(session?.user.id!==uid)return;
  // wygrywa nowsza zmiana
  for(const r of rows)if(!done[r.peak]||Date.parse(r.at)>Date.parse(done[r.peak].at))done[r.peak]={done:r.done,at:r.at};
  save(key(),done);
  const out=Object.entries(done).map(([peak,v])=>({user_id:uid,peak,...v}));
  if(out.length)await api('/rest/v1/summits?on_conflict=user_id,peak',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify(out)},t);
  status('Zsynchronizowano.');
 }catch(e){status('Zapisane na telefonie, synchronizacja później. ('+e.message+')')}
 finally{syncing=false;refresh();if(again){again=false;sync()}}
}

// --- Odhaczanie ---
const isDone=n=>!!done[n]?.done;
function mark(name,value){done[name]={done:value,at:new Date().toISOString()};save(key(),done);refresh();sync()}
window.decorate=(card,name)=>{
 const b=document.createElement('button');b.style.marginTop='8px';
 b.textContent=isDone(name)?'✅ Zdobyty (cofnij)':'Oznacz jako zdobyty';
 if(!isDone(name))b.style.cssText+=';background:var(--soft);color:var(--ink)';
 b.onclick=()=>mark(name,!isDone(name));card.append(b);
};

// Dokładne położenie szczytów z OpenStreetMap (jedno zapytanie, potem z pamięci)
async function locatePeaks(){
 if(peaks.every(t=>exact[t[0]]))return;
 const end=t=>t[6][t[6].length-1];
 const q='[out:json][timeout:25];('+peaks.map(t=>`node(around:1500,${end(t)[1]},${end(t)[0]})[natural=peak];`).join('')+');out;';
 try{
  const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:q})});
  const nodes=(await r.json()).elements;
  for(const t of peaks){
   const names=t[0]==='Babia Góra'?['babia','diablak']:t[0].startsWith('Wysoka (')?['wysok']:[t[0].split(' ')[0].toLowerCase()];
   const c=end(t),hit=nodes.filter(n=>names.some(w=>n.tags?.name?.toLowerCase().includes(w))&&meters(c,[n.lon,n.lat])<1500)
    .sort((a,b)=>meters(c,[a.lon,a.lat])-meters(c,[b.lon,b.lat]))[0];
   if(hit){exact[t[0]]=[hit.lon,hit.lat];t[6][t[6].length-1]=exact[t[0]]}
  }
  save('peaks',exact);
 }catch(e){}
}
for(const t of peaks)if(exact[t[0]])t[6][t[6].length-1]=exact[t[0]];

// Tylko dokładne położenie z OSM i dokładny GPS
function check(pos){
 const c=pos.coords;
 if(c.accuracy>60)return 'gps';
 const here=[c.longitude,c.latitude];
 const t=peaks.find(t=>exact[t[0]]&&meters(here,exact[t[0]])<=100);
 if(!t)return null;
 if(!isDone(t[0])){mark(t[0],true);navigator.vibrate?.(400);status('🏔️ Zdobyto: '+t[0]+'!');$('info').textContent='🏔️ Zdobyto: '+t[0]+'!'}
 return t[0];
}
async function auto(on){
 save('auto',on);$('auto').checked=on;
 if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null}
 if(!on||!navigator.geolocation)return;
 await locatePeaks();
 if(!$('auto').checked||watch!==null)return;
 watch=navigator.geolocation.watchPosition(check,()=>status('Brak dostępu do lokalizacji.'),{enableHighAccuracy:true});
}
$('auto').onchange=e=>auto(e.target.checked);
$('checkNow').onclick=async()=>{
 status('Sprawdzam…');await locatePeaks();
 navigator.geolocation.getCurrentPosition(p=>{
  const r=check(p);
  status(r==='gps'?'GPS za mało dokładny, spróbuj za chwilę.':r?'Jesteś na szczycie: '+r:Object.keys(exact).length?'Nie jesteś w promieniu 100 m od szczytu z atlasu.':'Nie udało się pobrać położenia szczytów.');
 },()=>status('Brak dostępu do lokalizacji.'),{enableHighAccuracy:true,timeout:20000});
};

// --- Panel konta ---
function status(t){$('accMsg').textContent=t}
function refresh(){
 const kgp=ATLAS.filter(t=>t[4]),n=kgp.filter(t=>isDone(t[0])).length;
 $('score').textContent=`Korona Gór Polski: ${n} / ${kgp.length}`;
 $('bar').value=n;
 $('list').textContent=peaks.concat(ATLAS.filter(t=>!peaks.includes(t))).filter(t=>isDone(t[0])).map(t=>'✅ '+t[0]+' ('+new Date(done[t[0]].at).toLocaleDateString('pl')+')').join('\n')||'Jeszcze nic. Pierwszy szczyt przed Tobą.';
 $('form').style.display=online&&!session?'':'none';
 $('logged').style.display=session?'':'none';
 $('who').textContent=session?'Zalogowano: '+session.user.email:'';
 $('offline').style.display=online?'none':'';
 renderAtlas();
}
async function enter(signup){
 const email=$('email').value.trim(),password=$('pass').value;
 if(!email||password.length<8)return status('Podaj e-mail i hasło (min. 8 znaków).');
 status('Chwila…');
 try{
  const j=await api(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});
  if(!j.access_token)return status('Sprawdź e-mail, potwierdź adres, a potem się zaloguj.');
  const guest=load('done:guest',{});keep(j);
  done={...load(key(),{}),...guest};save(key(),done);save('done:guest',{}); // szczyty sprzed logowania trafiają na konto
  $('pass').value='';status('Zalogowano.');refresh();sync();
 }catch(e){status(e.message)}
}
$('form').onsubmit=e=>{e.preventDefault();enter(false)};
$('signup').onclick=()=>enter(true);
$('logout').onclick=()=>{session=null;save('session',null);done=load(key(),{});status('Wylogowano.');refresh()};
$('accBtn').onclick=()=>{$('account').classList.add('open');refresh()};
window.addEventListener('online',sync);
refresh();sync();auto(load('auto',false));
})();
