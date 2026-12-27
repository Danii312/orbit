{
const KEY='orbit-v1',$=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const nf=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',useGrouping:'always'}),eur=c=>nf.format(c/100);
const plain=c=>c?(c/100).toFixed(2).replace('.',',').replace(',00',''):'';
const dt=s=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+(s.slice(8)||1));
const mName=k=>dt(k).toLocaleDateString('es-ES',{month:'long',year:'numeric'}),cap=s=>s[0].toUpperCase()+s.slice(1);
const dShort=s=>dt(s).toLocaleDateString('es-ES',{day:'numeric',month:'short'}),today=()=>iso(new Date());
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const TYPES={semana:'Semana',extra:'Extras',ahorro:'Ahorros',ingreso:'Ingreso'};
let st={v:1,initial:0,months:{},moves:[],pots:[],draft:null},canSave=true,tab='mes',view=null,pending=null,q='',wkEdit=false,potForm=null,downloads=null,timer,day=today();
const okAmt=n=>Number.isSafeInteger(n)&&n>=0;
function clean(o){
  if(!o||o.v!==1||typeof o.months!=='object'||!o.months||!Array.isArray(o.moves)||!okAmt(o.initial))throw 0;
  const months={};
  for(const [k,m] of Object.entries(o.months)){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)||![m.salary,m.saving,m.weekly].every(okAmt)||!Array.isArray(m.fixed)||!m.fixed.every(f=>okAmt(f.amount)))throw 0;
    months[k]={salary:m.salary,saving:m.saving,weekly:m.weekly,upd:+m.upd||0,ok:Array.isArray(m.ok)?m.ok.map(String):[],fixed:m.fixed.map(f=>({id:String(f.id),name:String(f.name),amount:f.amount,paid:!!f.paid}))};
  }
  const moves=o.moves.map(x=>{if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||!TYPES[x.type]||!okAmt(x.amount))throw 0;return{id:String(x.id),date:x.date,type:x.type,amount:x.amount,note:String(x.note||''),...(x.type==='ingreso'?{to:x.to==='ahorro'?'ahorro':'extra'}:x.type==='ahorro'&&x.pot?{pot:String(x.pot)}:{}),upd:+x.upd||0,del:!!x.del}});
  const pots=(Array.isArray(o.pots)?o.pots:[]).map(p=>{if(!okAmt(p.amount)||!okAmt(p.goal||0))throw 0;return{id:String(p.id),name:String(p.name),why:String(p.why||''),amount:p.amount,goal:p.goal||0,upd:+p.upd||0}});
  return {v:1,initial:o.initial,months,moves,pots,draft:null};
}
let rec={},undoing=null,late=false;
function loadLocal(){
  try{const r=localStorage.getItem(KEY);if(!r)return;const o=JSON.parse(r);rec=readRec(JSON.stringify(o.data));const d=o.draft;st=unflat(rec);st.draft=d||null;canSave=true}catch(e){canSave=false}
}
loadLocal();
function store(){try{localStorage.setItem(KEY,JSON.stringify({data:JSON.parse(recText(rec)),draft:st.draft}));canSave=true}catch(e){canSave=false}}
function save(){const ch=stamp(rec,st,Date.now());store();if(ch)drive.changed()}
const busy=()=>!!st.draft&&st.draft.step>0||$('#sheet').open||!!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),select');
// Llegan cambios de otro dispositivo
function applyRec(n){
  const d=st.draft,had=keys().length;rec={...n};st=unflat(rec);st.draft=d&&!had&&keys().length?null:d;store();
  $('#toast').hidden=true;if(busy()){late=true;return}render();
}
setInterval(()=>{if(late&&!busy()){late=false;render()}},1500);
addEventListener('storage',e=>{if(e.key===KEY){loadLocal();if(busy())late=true;else render()}});
const STATE={ok:'Guardado en Drive',busy:'Sincronizando…',pending:'Pendiente de subir',offline:'Sin conexión',auth:'Reconectar con Google',bad:'Archivo de Drive ilegible',api:'Falta activar Drive API'};
function showState(){const b=$('#syn');if(b){b.textContent=STATE[drive.state]||'Conectar con Drive';b.dataset.s=drive.state;b.hidden=!drive.ready}const n=$('#synn');if(n)n.textContent=STATE[drive.state]||'';const m=$('#synm');if(m&&drive.email)m.textContent=' con '+drive.email}
function chooseData(){return new Promise(ok=>{const D=$('#sheet');D.innerHTML=`<div style="display:grid;gap:12px"><h2 id="shh">Hay datos en los dos sitios</h2><p>Este dispositivo tiene datos y tu Drive también. ¿Qué quieres hacer?</p><button class="pri" data-c="drive">Usar los de Drive</button><button data-c="join">Juntar los dos</button><button class="txt" data-c="">Cancelar la conexión</button><small class="mut">«Usar los de Drive» sustituye lo que hay en este dispositivo.</small></div>`;
  let done=false;const end=v=>{if(done)return;done=true;D.removeEventListener('close',onx);if(D.open)D.close();D.innerHTML='';ok(v)},onx=()=>end('');D.addEventListener('close',onx);D.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>end(b.dataset.c));D.showModal()})}
const drive=createDrive({rec:()=>rec,apply:applyRec,busy,status:()=>showState(),choose:chooseData,leave:()=>{try{sessionStorage.setItem('orbit-ui',JSON.stringify({tab,view}))}catch(e){}}});
function toast(msg,undo){const t=$('#toast');t.innerHTML=`<span>${esc(msg)}</span>${undo?'<button>Deshacer</button>':'<span></span>'}`;t.hidden=false;if(undo)t.querySelector('button').onclick=()=>{undo();save();t.hidden=true;render()};clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,6000)}
const keys=()=>Object.keys(st.months).sort();
function pickView(){const c=today().slice(0,7),ks=keys();if(!st.months[view])view=st.months[c]?c:ks.find(k=>k>c)||ks.at(-1)||null}

// ---- Asistente del mes ----
function startWizard(k){
  const ks=keys(),src=st.months[k]||st.months[ks.filter(x=>x<k).at(-1)||ks.at(-1)];
  st.draft={step:k?1:0,key:k||null,...fill(k,src)};save();render();
}
function fill(k,src){const same=k&&st.months[k];return{salary:src?plain(src.salary):'',saving:src?plain(src.saving):'',weekly:src?plain(src.weekly):'',initial:plain(st.initial),fixed:src?src.fixed.map(f=>({id:f.id,name:f.name,amount:plain(f.amount),paid:same?f.paid:false})):[{id:uid(),name:'',amount:'',paid:false}]}}
const val=s=>parseMoney(s)||0;
function rest(d){return val(d.salary)-sum(d.fixed,f=>val(f.amount))-val(d.saving)-(d.key?sum(weeksOf(d.key),w=>Math.round(val(d.weekly)*w.days/7)):0)}
function wizard(){
  const d=st.draft,c=today().slice(0,7),n=addMonth(c,1),late=+today().slice(8)>=20,first=!keys().length;
  const field=(id,label,v)=>`<label for="${id}">${label}<input class="huge" id="${id}" data-d="${id}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(v)}"></label>`;
  const S=[
   ()=>`<h1>¿Qué mes preparamos?</h1><p class="mut">Hoy es ${dt(today()).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})}.</p>
    <div class="pick">${[[c,'El mes en el que estamos'],[n,'El mes en el que vamos a entrar']].map(([k,t])=>`<button data-a="month" data-k="${k}" class="${k===(late&&!st.months[n]?n:c)?'on':''}">${cap(mName(k))}<small>${t}${st.months[k]?' · ya preparado, puedes cambiarlo':''}</small></button>`).join('')}</div>
    <label for="other">Otro mes<select id="other"><option value="">Elegir…</option>${[-6,-5,-4,-3,-2,-1,2,3,4,5,6].map(i=>addMonth(c,i)).map(k=>`<option value="${k}">${cap(mName(k))}</option>`).join('')}</select></label>`,
   ()=>`<h1>¿Cuánto has cobrado?</h1><p class="mut">La nómina neta que usarás en ${mName(d.key)}.</p>${field('salary','Nómina',d.salary)}`,
   ()=>`<h1>Gastos fijos</h1><p class="mut">Alquiler, facturas, suscripciones y todo lo que pagas sí o sí.</p><div class="pick" id="fixed">${d.fixed.map((f,i)=>`<div class="fx"><input id="fn${i}" data-f="${i}" data-p="name" aria-label="Concepto" placeholder="Concepto" value="${esc(f.name)}"><input id="fa${i}" data-f="${i}" data-p="amount" aria-label="Importe" inputmode="decimal" placeholder="0,00" value="${esc(f.amount)}"><button data-a="delfix" data-i="${i}" aria-label="Quitar gasto fijo">✕</button></div>`).join('')}</div><button data-a="addfix">Añadir otro gasto fijo</button>`,
   ()=>`<h1>Ahorro fijo</h1><p class="mut">Se aparta el primer día, antes de gastar nada.</p>${field('saving','Ahorro de este mes',d.saving)}${first?`<label for="initial">¿Cuánto tienes ya ahorrado? (opcional)<input id="initial" data-d="initial" inputmode="decimal" placeholder="0,00" value="${esc(d.initial)}"></label>`:''}`,
   ()=>`<h1>Dinero por semana</h1><p class="mut">Lo que te das para una semana completa de lunes a domingo.</p>${field('weekly','Para cada semana',d.weekly)}<div id="wk"></div>`,
   ()=>{const r=rest(d),w=sum(weeksOf(d.key),w=>Math.round(val(d.weekly)*w.days/7));return`<h1>Así queda ${mName(d.key)}</h1><div>${[['Nómina',val(d.salary),'good'],['Gastos fijos',sum(d.fixed,f=>val(f.amount)),'bad'],['Ahorro fijo',val(d.saving),''],['Dinero para las semanas',w,''],['Fondo de extras',r,r<0?'bad':'']].map(([a,b,c],i)=>`<div class="li row"><p>${a}${i?` <span class="mut">· ${Math.round(b/val(d.salary)*100)} %</span>`:''}</p><b class="${c}">${c==='bad'&&b>0?'−':''}${eur(b)}</b></div>`).join('')}</div>`}
  ];
  return `<div class="wz"><div class="steps" role="img" aria-label="Paso ${d.step+1} de 6">${S.map((_,i)=>`<i class="${i<=d.step?'on':''}"></i>`).join('')}</div>
   ${S[d.step]()}${d.step>1?'<div class="left" id="left"></div>':''}<p class="bad" id="err" role="alert"></p>
   <div class="row">${d.step?'<button data-a="back">Atrás</button>':'<span></span>'}${d.step?`<button class="pri" data-a="next">${d.step===5?'Guardar el mes':'Continuar'}</button>`:''}</div>
   ${keys().length?'<button class="txt" data-a="cancel">Cancelar</button>':d.step?'':(drive.ready&&!drive.on?'<button data-a="glogin">Ya uso Orbit: conectar con Drive</button>':'')+(drive.on?'<p class="mut" id="synn" role="status"></p>':'')+'<label>¿Ya tienes una copia? Restáurala<input type="file" id="imp" accept=".json,application/json"></label><p class="mut"><small>Orbit es una app personal para llevar tus gastos y ahorros. No es un banco, no pide contraseñas ni datos de tarjetas. <a href="privacidad.html">Privacidad</a> · <a href="condiciones.html">Condiciones</a></small></p>'}</div>`;
}
function live(){
  const d=st.draft;if(!d)return;const l=$('#left'),w=$('#wk');
  if(l){const r=rest(d);l.innerHTML=`<p>${r<0?'Has repartido más de lo que cobras. Te faltan':d.step===5?'Fondo para gastos extraordinarios':'Te queda por repartir'}</p><b>${eur(Math.abs(r))}</b>`}
  if(w)w.innerHTML=`<p class="note">Las semanas que el mes corta reciben su parte proporcional por días:</p>`+weeksOf(d.key).map(x=>`<div class="li row"><p>${dShort(x.start)} a ${dShort(x.end)} <span class="mut">· ${x.days} ${x.days===1?'día':'días'}</span></p><b>${eur(Math.round(val(d.weekly)*x.days/7))}</b></div>`).join('');
}
function next(){
  const d=st.draft,err=m=>{$('#err').textContent=m},good=s=>s===''||parseMoney(s)!==null,bad='Revisa el importe. Ejemplo: 1.250,50';
  if(d.step===1&&!parseMoney(d.salary))return err('Escribe cuánto has cobrado. Ejemplo: 1.250,50');
  if(d.step===2&&d.fixed.some(f=>!good(f.amount)||(f.name.trim()&&!val(f.amount))))return err('Hay un gasto fijo sin un importe válido.');
  if(d.step===3&&(!good(d.saving)||!good(d.initial)))return err(bad);
  if(d.step===4&&!good(d.weekly))return err(bad);
  if(d.step<5){d.step++;save();render();scrollTo(0,0);return}
  if(rest(d)<0)return err('No se puede guardar: baja el ahorro, el dinero semanal o algún gasto fijo.');
  if(!keys().length)st.initial=val(d.initial);
  st.months[d.key]={salary:val(d.salary),saving:val(d.saving),weekly:val(d.weekly),upd:Date.now(),ok:st.months[d.key]?.ok||[],fixed:d.fixed.filter(f=>val(f.amount)).map(f=>({id:f.id,name:f.name.trim()||'Gasto fijo',amount:val(f.amount),paid:f.paid}))};
  view=d.key;st.draft=null;tab='mes';save();render();scrollTo(0,0);
}

// ---- Pantallas ----
const monthSel=add=>`<select id="view" aria-label="Mes">${keys().map(k=>`<option value="${k}" ${k===view?'selected':''}>${cap(mName(k))}</option>`).join('')}${add?'<option value="+">Preparar otro mes…</option>':''}</select>`;
const potName=id=>st.pots.find(p=>p.id===id)?.name;
const ic=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const FILT={todos:['Todos','<path d="M5 6h14M5 12h14M5 18h14"/>'],semana:['Semana','<path d="M4 6h16v14H4zM4 11h16M8 3v5M16 3v5"/>'],extra:['Extras','<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"/>'],ahorro:['Ahorros','<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>'],ingreso:['Ingresos','<path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 16v4h16v-4"/>']};
let filt='todos';
const inFilt=x=>filt==='todos'||x.type===filt||x.type==='ingreso'&&filt===(x.to||'extra'); // Extras y Ahorros incluyen los ingresos que van ahí
const moveLi=(x,hist)=>`<button class="mv row" data-a="editmv" data-id="${esc(x.id)}"><p class="g">${esc(x.note||TYPES[x.type])}<br><small class="mut">${hist===true?'':dShort(x.date)+' · '}${TYPES[x.type]}${x.type==='ingreso'?x.to==='ahorro'?' a ahorros':' a extras':potName(x.pot)?': '+esc(potName(x.pot)):''}</small></p><b class="${x.type==='ingreso'?'good':'bad'}">${x.type==='ingreso'?'+':'−'}${eur(x.amount)}</b></button>`;
const opened={},sec=(id,title,val,body,def)=>`<details data-k="${id}" ${opened[id]??def?'open':''}><summary class="row"><span>${title}</span>${val}</summary>${body}</details>`;
let editId=null;
function openSheet(x,on,fix){
  const at=x?x.date:on;if(at)view=at.slice(0,7);
  editId=x?x.id:null;const t=today(),d=x?x.date:on?on:t.slice(0,7)===view?t:view+'-01',inc=x?.type==='ingreso',src=x&&!inc?x.type:'semana',D=$('#sheet');
  const seg=(name,cls,opts,sel)=>opts.map(([k,v])=>`<label><input type="radio" name="${name}" value="${k}" ${k===sel?'checked':''}><span>${v}</span></label>`).join('');
  D.innerHTML=`<form id="add"><div class="row"><h2 id="shh">${x?'Editar':fix?'Nuevo gasto fijo':'Añadir'}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <fieldset class="seg to" aria-label="Tipo" ${fix?'hidden':''}>${seg('kind','',fix?[['fijo','Gasto fijo']]:[['gasto','Gasto'],['ingreso','Ingreso']],inc?'ingreso':fix?'fijo':'gasto')}</fieldset>
  <label for="amt">Importe<input class="huge" id="amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x?plain(x.amount):''}"></label>
  <div class="${fix?'':'f2'}"><label for="note">Concepto<input id="note" autocomplete="off" maxlength="80" placeholder="Opcional" value="${esc(x?.note||'')}"></label><label for="date" id="datebox">Fecha<input id="date" type="date" value="${d}" min="${view}-01" max="${view}-${lastDay(view)}"></label></div>
  <fieldset class="seg t3" id="srcbox" ${inc?'hidden':''}><legend>¿De dónde sale?</legend>${seg('src','',[['semana','Semana'],['extra','Extras'],['ahorro','Ahorros']],src)}</fieldset>
  <fieldset class="seg to" id="dest" ${inc?'':'hidden'}><legend>¿A dónde va?</legend>${seg('to','',[['extra','Extras'],['ahorro','Ahorros']],inc?x.to||'extra':'')}</fieldset>
  ${st.pots.length?`<label for="pot" id="potbox" ${src==='ahorro'&&!inc?'':'hidden'}>¿De qué parte?<select id="pot"><option value="">Elegir…</option>${st.pots.map(p=>`<option value="${esc(p.id)}" ${x?.pot===p.id?'selected':''}>${esc(p.name)} (${eur(potBal(st,p)+(x?.pot===p.id?x.amount:0))})</option>`).join('')}<option value="-" ${x?.type==='ahorro'&&!potName(x.pot)?'selected':''}>Sin asignar (${eur(unassigned(st,t))})</option></select></label>`:''}
  <p class="mut" id="fixhint" hidden><small>Se descuenta de extras en ${mName(view)} y se repetirá en los meses que prepares después.</small></p>
  <p class="bad" id="err" role="alert"></p><button class="pri">Guardar</button>${x?`<button type="button" class="bad" data-a="del" data-id="${esc(x.id)}">Borrar</button>`:''}</form>`;
  syncSheet();D.showModal();$('#amt').focus();
}
function syncSheet(){ // muestra solo los campos del tipo elegido
  const k=$('[name=kind]:checked').value,fj=k==='fijo';
  $('#dest').hidden=k!=='ingreso';$('#srcbox').hidden=k!=='gasto';$('#datebox').hidden=fj;$('#fixhint').hidden=!fj;$('#note').placeholder=fj?'Seguro':'Opcional';
  if($('#potbox'))$('#potbox').hidden=k!=='gasto'||$('[name=src]:checked').value!=='ahorro';$('#err').textContent='';
}
const shut=()=>{const D=$('#sheet');if(D.open)D.close();D.innerHTML='';editId=null};
// Una semana desplegable: gasto de cada día, total y resultado.
const daySel={};
const weekName=(w,i)=>`Semana ${i+1} <span class="rng">(${w.days===1?'día '+ +w.start.slice(8):`del ${+w.start.slice(8)} al ${+w.end.slice(8)}`})</span>`;
const weekState=w=>w.left<0?`Te pasaste ${eur(-w.left)}, cubierto con extras`:w.closed?w.ok?'Pasado a ahorros':'Sobrante sin confirmar':w.now?'En curso':'Sin empezar';
function weekSec(c,w,i){
  const t=today(),days=Array.from({length:w.days},(_,j)=>w.start.slice(0,8)+pad(+w.start.slice(8)+j)),row=(a,b,cl)=>`<div class="day row tot"><p>${a}</p><b class="${cl||''}">${b}</b></div>`;
  return sec('w'+w.start,`${weekName(w,i)}<br><small class="mut">${weekState(w)}</small>`,`<b class="${w.spent?'bad':''}">${w.spent?'−':''}${eur(w.spent)}</b>`,
   dayGrid(c,w,days)
   +row('Total gastado',(w.spent?'−':'')+eur(w.spent),w.spent?'bad':'')+row('Dinero de la semana',eur(w.budget))+row(w.left<0?'Te pasaste':w.closed?'Sobró':'Queda',eur(Math.abs(w.left)),w.left<0?'bad':''),w.now).replace('<details','<details name="semana"');
}
// Los días como hojas de calendario; al tocar una se ve lo que hay en ese día.
function dayGrid(c,w,days){
  const t=today(),of=d=>c.mv.filter(x=>x.type==='semana'&&x.date===d),key=w.start,sel=daySel[key]||(w.now?t:days.find(d=>of(d).length)),m=sel?of(sel):[],wd=(d,o)=>cap(dt(d).toLocaleDateString('es-ES',o));
  return `<div class="cal">${days.map(d=>{const g=sum(of(d),x=>x.amount);return`<button class="${d===t?'hoy':''}" data-a="day" data-k="${key}" data-d="${d}" aria-pressed="${d===sel}" aria-label="${wd(d,{weekday:'long',day:'numeric'})}${d===t?', hoy':''}: ${g?eur(g)+' gastados':'sin gastos'}"><i>${wd(d,{weekday:'long'})}</i><strong>${d.slice(8)}</strong><span class="${g?'bad':'mut'}">${g?'−'+eur(g):d>t?'—':'0 €'}</span></button>`}).join('')}</div>
  ${sel?`<div class="dd"><div class="row"><strong>${wd(sel,{weekday:'long',day:'numeric'})}</strong><button class="txt" data-a="newday" data-d="${sel}">Añadir gasto</button></div>${m.map(x=>moveLi(x)).join('')||'<p class="mut"><small>Sin gastos este día.</small></p>'}</div>`:''}`;
}
function weekCard(){
  const a=toConfirm(st,today()),w=a[0];if(!w)return'';
  return `<section class="conf"><h2>¿Te sobraron ${eur(w.left)}?</h2><p class="mut">Del ${dShort(w.start)} al ${dShort(w.end)}. Compruébalo con tu banco.${a.length>1?` ${a.length===2?'Queda 1 semana más':`Quedan ${a.length-1} semanas más`}.`:''}</p>
  ${wkEdit?`<form id="wkform"><label for="real">¿Cuánto te sobró de verdad?<input id="real" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><small class="mut">La diferencia se apuntará como gasto de esa semana.</small><p class="bad" id="wkerr" role="alert"></p><div class="row"><button type="button" data-a="wkback">Atrás</button><button class="pri">Ajustar y pasar</button></div></form>`
  :`<div class="btns"><button class="pri" data-a="wkok">Sí, pasar a ahorros</button><button data-a="wkno">No, fue menos</button></div>`}</section>`;
}
function mes(){
  const t=today(),c=calc(st,view,t),w=c.weeks.find(x=>x.now)||(c.ended?null:c.weeks[0]),future=view+'-01'>t,nx=addMonth(t.slice(0,7),1);
  const left=w?Math.round((dt(w.end)-dt(future?w.start:t))/864e5)+1:0,sorted=[...c.mv].sort((a,b)=>b.date.localeCompare(a.date)||b.upd-a.upd);
  const card=(l,v,pct,txt)=>`<div class="hero"><p>${l}</p><p class="big ${v<0?'bad':''}">${eur(v)}</p>${pct===null?'':`<div class="bar"><i style="width:${Math.min(100,Math.max(0,pct))}%"></i></div>`}<p><small>${txt}</small></p></div>`;
  const hero=w?card(future?`Semana del ${dShort(w.start)}`:'Esta semana',w.left,w.budget?w.spent/w.budget*100:w.spent?100:0,w.left<0?'Lo que falta sale de extras':`${eur(Math.floor(w.left/left))} al día · ${left===1?'último día':`quedan ${left} días`}`):card('Ahorrado en el mes',c.saved,null,'Mes terminado');
  const unpaid=sum(c.m.fixed.filter(f=>!f.paid),f=>f.amount);
  return `<h1 class="sr">Inicio</h1><div class="top row">${monthSel(true)}<button id="syn" class="syn" data-a="syn"></button></div>${weekCard()}
  ${t.slice(8)>='20'&&!st.months[nx]?`<button class="sav row" style="margin:0 0 12px" data-a="month" data-k="${nx}"><span>Preparar ${mName(nx)}</span><span aria-hidden="true">→</span></button>`:''}
  <div class="heros">${hero}${card('Extras',c.extraLeft,c.extraBase>0?(c.extraSpent+c.over)/c.extraBase*100:100,c.extraLeft<0?(c.ended?'La diferencia salió de ahorros':'Si el mes acaba así, saldrá de ahorros'):c.over?`${eur(c.over)} han cubierto semanas`:`de ${eur(c.extraBase)}`)}</div>
  <button class="sav row" data-a="tab" data-t="aho"><span>Ahorros</span><b>${eur(totalSaved(st,t))}</b></button>
  <section class="more" style="gap:6px"><div class="row"><h2>Últimos movimientos</h2>${sorted.length>4?'<button class="txt" data-a="tab" data-t="mov">Ver todos</button>':''}</div><div>${sorted.slice(0,4).map(x=>moveLi(x)).join('')||'<p class="mut">Pulsa «Añadir» para apuntar el primero.</p>'}</div></section>
  <section class="more" style="gap:6px"><div class="row"><h2>Semanas</h2><small class="mut">${eur(sum(c.weeks,x=>x.spent))} gastados</small></div><div class="wks">${c.weeks.map((w,i)=>weekSec(c,w,i)).join('')}</div></section>
  <div class="more">${sec('fx','Gastos fijos',`<small class="mut">${unpaid?eur(unpaid)+' por pagar':'Todo pagado'}</small>`,c.m.fixed.map(f=>`<div class="li row ${f.paid?'done':''}"><label class="chk"><input type="checkbox" data-paid="${esc(f.id)}" ${f.paid?'checked':''}><p>${esc(f.name)}</p></label><b class="bad">−${eur(f.amount)}</b></div>`).join('')+`<div class="btns" style="margin-top:12px"><button data-a="newfix">Nuevo gasto fijo</button><button data-a="editfix">Editar lista</button></div>`)}
  ${sec('more','Más opciones','',`<div class="btns"><button data-a="edit">Cambiar reparto del mes</button>${downloads?'<button data-a="file" data-f="xlsx">Descargar Excel</button><button data-a="file" data-f="pdf">Descargar PDF</button>':''}</div>`)}</div>`;
}
const gone=c=>c?`<b class="bad">${eur(c)}</b>`:eur(c);
function movList(){
  const f=q.toLowerCase(),t=today(),a=st.moves.filter(x=>!x.del&&x.date.startsWith(view)&&inFilt(x)&&(x.note+' '+TYPES[x.type]).toLowerCase().includes(f)).sort((a,b)=>b.date.localeCompare(a.date)||b.upd-a.upd);
  const spent=l=>sum(l,x=>x.type==='ingreso'?0:x.amount),got=l=>sum(l,x=>x.type==='ingreso'?x.amount:0);
  return `<div class="sumr"><div><small>Gastado</small><b class="${spent(a)?'bad':''}">${spent(a)?'−':''}${eur(spent(a))}</b></div><div><small>Ingresado</small><b class="${got(a)?'good':''}">${got(a)?'+':''}${eur(got(a))}</b></div></div>`+
  ([...new Set(a.map(x=>x.date))].map(d=>{const l=a.filter(x=>x.date===d),g=spent(l);return`<section class="dg"><div class="row"><h2>${cap(dt(d).toLocaleDateString('es-ES',{weekday:'long',day:'numeric'}))}${d===t?' · hoy':''}</h2>${g?`<small class="mut">−${eur(g)}</small>`:''}</div><div>${l.map(x=>moveLi(x,true)).join('')}</div></section>`}).join('')||`<p class="mut" style="margin-top:20px">${q||filt!=='todos'?'No hay movimientos con este filtro.':'Aún no hay movimientos este mes.'}</p>`);
}
const mov=()=>`<h1 class="sr">Historial</h1><div class="top">${monthSel()}</div><div class="filt" role="group" aria-label="Filtrar">${Object.entries(FILT).map(([k,[n,p]])=>`<button data-a="filt" data-f="${k}" aria-pressed="${k===filt}">${ic(p)}${n}</button>`).join('')}</div><input id="q" type="search" aria-label="Buscar" value="${esc(q)}" placeholder="Buscar"><div id="list">${movList()}</div>`;
function potEdit(p){
  const f=(id,l,v,ph,m)=>`<label for="${id}">${l}<input id="${id}" autocomplete="off" ${m?'inputmode="decimal"':'maxlength="80"'} placeholder="${ph}" value="${esc(v)}"></label>`;
  return `<form id="potform" class="pot">${f('pn','Nombre',p?p.name:'','Emergencias')}${f('pw','¿Para qué es? (opcional)',p?p.why:'','Imprevistos y averías')}<div class="f2">${f('pa',p?'Meter dinero':'¿Cuánto metes?','','0,00',1)}${p?f('ps','Sacar dinero','','0,00',1):f('pg','Objetivo (opcional)','','0,00',1)}</div>${p?f('pg','Objetivo (opcional)',plain(p.goal),'0,00',1):''}
  <small class="mut">Tienes ${eur(unassigned(st,today()))} sin asignar.</small><p class="bad" id="perr" role="alert"></p><div class="btns"><button class="pri">Guardar</button><button type="button" data-a="potcancel">Cancelar</button>${p?`<button type="button" class="bad" data-a="potdel" data-id="${esc(p.id)}">Quitar</button>`:''}</div></form>`;
}
function potsView(){
  const u=unassigned(st,today());
  if(!st.pots.length&&potForm!=='new')return `<button class="sav row" data-a="potnew"><span>Separar por objetivos</span><span aria-hidden="true">+</span></button>`;
  return `<section class="pots"><div class="row"><h2>Objetivos</h2>${potForm==='new'?'':'<button data-a="potnew">Nuevo</button>'}</div>
  ${u<0?`<p class="note bad">Has repartido ${eur(-u)} más de lo que tienes ahorrado. Saca dinero de alguna parte.</p>`:''}
  <div class="grid">${st.pots.map(p=>{if(potForm===p.id)return potEdit(p);const b=potBal(st,p);return`<div class="pot"><div class="row"><p><strong>${esc(p.name)}</strong>${p.why?`<br><small class="mut">${esc(p.why)}</small>`:''}</p><b>${eur(b)}</b></div>${p.goal?`<div class="bar"><i style="width:${Math.max(0,Math.min(100,b/p.goal*100))}%"></i></div><small class="mut">${b>=p.goal?'Objetivo conseguido':`Faltan ${eur(p.goal-b)} para llegar a ${eur(p.goal)}`}</small>`:''}<div><button data-a="potedit" data-id="${esc(p.id)}">Editar</button></div></div>`}).join('')}
  ${potForm==='new'?potEdit(null):''}<div class="pot"><div class="row"><p><strong>Sin asignar</strong><br><small class="mut">Lo que aún no has repartido</small></p><b class="${u<0?'bad':''}">${eur(u)}</b></div></div></div></section>`;
}
function aho(){
  const t=today(),line=(a,b,n,c)=>`<div class="li row"><p>${a}${n?`<br><small class="mut">${n}</small>`:''}</p><b class="${c||''}">${b}</b></div>`;
  const one=(k,i)=>{const c=calc(st,k,t),ins=c.mv.filter(x=>x.type==='ingreso'&&x.to==='ahorro'),outs=c.mv.filter(x=>x.type==='ahorro');
    return sec('a'+k,cap(mName(k)),`<b>${eur(c.saved)}</b>`,`    ${line('Ahorro fijo',eur(c.m.saving),'Apartado de la nómina')}
    <p class="grp">Lo que sobró cada semana</p>
    ${c.weeks.map((w,i)=>w.closed||w.now?line(weekName(w,i),w.closed&&w.ok?eur(Math.max(w.left,0)):'—',weekState(w)):'').join('')||'<p class="mut">El mes aún no ha empezado.</p>'}
    ${line('<b>Total de las semanas</b>',eur(c.fromWeeks))}
    <p class="grp">Fondo de extras</p>
    ${c.ended?line(c.extraLeft<0?'Faltó dinero y salió de ahorros':'Sobrante del mes',eur(c.extraLeft),'',c.extraLeft<0?'bad':''):line('Sobrante del mes','—',c.extraLeft<0?`Se sabrá al acabar el mes. Ahora faltan ${eur(-c.extraLeft)}`:`Se sumará al acabar el mes. Ahora quedan ${eur(c.extraLeft)}`)}
    ${ins.length?'<p class="grp">Ingresos directos a ahorros</p>'+ins.map(x=>line(esc(x.note||'Ingreso'),'+'+eur(x.amount),dShort(x.date),'good')).join(''):''}
    ${outs.length?'<p class="grp">Gastado de ahorros</p>'+outs.map(x=>line(esc(x.note||'Gasto'),'−'+eur(x.amount),dShort(x.date)+(potName(x.pot)?' · '+esc(potName(x.pot)):''),'bad')).join(''):''}`,!i)};
  return `<div class="row top"><h1>Ahorros</h1></div><div class="hero"><p>Tienes ahorrado</p><p class="big">${eur(totalSaved(st,t))}</p>${st.initial?`<p><small>${eur(st.initial)} ya los tenías al empezar</small></p>`:''}</div>${potsView()}<h2 class="more" style="margin-bottom:10px">Mes a mes</h2><div>${keys().reverse().map(one).join('')}</div>`;
}
const aju=()=>`<div class="row top"><h1>Ajustes</h1></div><div class="cols" style="margin-top:0"><section><h2>Google Drive</h2>${!drive.ready?'<p>Falta el ID de cliente de Google en el archivo config.js. Hasta entonces, los datos se guardan solo en este dispositivo.</p>':drive.on?`<p>Conectado<span id="synm">${drive.email?' con '+esc(drive.email):''}</span>. Tus datos están en el archivo <strong>orbit-datos.json</strong> de tu Drive.</p><p class="mut" id="synn" role="status"></p><div class="btns"><button data-a="syn">Sincronizar ahora</button><button data-a="goff">Desconectar</button></div>`:'<p>Conéctalo para ver lo mismo en el PC y en el móvil. Orbit solo podrá ver el archivo que ella misma cree.</p><button class="pri" data-a="glogin">Conectar con Google Drive</button>'}</section><section><h2>Copia de seguridad</h2>${downloads?'<button class="pri" data-a="exp">Descargar copia</button>':''}<label for="imp">Restaurar una copia<input type="file" id="imp" accept=".json,application/json"></label>${pending?`<div class="note"><p>La copia tiene ${Object.keys(pending.months).length} meses y ${pending.moves.filter(x=>!x.del).length} movimientos. Sustituirá todo lo que hay ahora.</p><div class="row"><button data-a="impno">Cancelar</button><button class="pri" data-a="impyes">Sustituir</button></div></div>`:''}</section>
 <section><h2>Ahorros que ya tenías</h2><form id="ini"><label for="inival">Importe al empezar<input id="inival" inputmode="decimal" value="${esc(plain(st.initial))}" placeholder="0,00"></label><p class="bad" id="err" role="alert"></p><button>Guardar</button></form>
 <h2 style="margin-top:16px">Borrar todo</h2><p class="mut">Elimina los meses y movimientos${drive.on?' de este dispositivo y también de tu Drive':' de este dispositivo'}.</p><button data-a="wipe" class="bad">Borrar todos los datos</button><p class="mut" style="margin-top:16px"><small>Orbit es una app personal para llevar tus gastos y ahorros. No es un banco, no pide contraseñas ni datos de tarjetas. <a href="privacidad.html">Privacidad</a> · <a href="condiciones.html">Condiciones</a></small></p></section></div>`;
function render(){
  pickView();const wz=!!st.draft||!view;if(!view&&!st.draft)st.draft={step:0,key:null,...fill(null,null)};
  $('#nav').hidden=wz&&tab!=='aju';
  const tb=(k,v,p)=>`<button data-a="tab" data-t="${k}" ${k===tab?'aria-current="page"':''}>${ic(p)}${v}</button>`;
  $('#nav .wrap').innerHTML=tb('mes','Inicio','<path d="M4 11l8-7 8 7v9H4z"/>')+tb('mov','Historial','<path d="M5 6h14M5 12h14M5 18h9"/>')+(view?`<button class="add" data-a="new">${ic('<path d="M12 5v14M5 12h14"/>')}<span>Añadir</span></button>`:'')+tb('aho','Ahorros','<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>')+tb('aju','Ajustes','<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/>');
  app.innerHTML=(canSave?'':'<p class="note bad" role="alert" style="margin-bottom:16px">Este dispositivo no está guardando los datos. Lo que apuntes se perderá al cerrar.</p>')+(wz&&!pending?wizard():pending?aju():{mes,mov,aho,aju}[tab]());
  live();showState();
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,d=st.draft;
  if(a==='tab'){tab=b.dataset.t;wkEdit=false;potForm=null;render();scrollTo(0,0)}
  else if(a==='wkno'||a==='wkback'){wkEdit=a==='wkno';render();$('#real')?.focus()}
  else if(a==='wkok')confirmWeek(toConfirm(st,today())[0]);
  else if(a==='potnew'||a==='potedit'||a==='potcancel'){potForm=a==='potnew'?'new':a==='potedit'?b.dataset.id:null;render();$('#pn')?.focus()}
  else if(a==='potdel'){const old=st.pots;st.pots=old.filter(p=>p.id!==b.dataset.id);potForm=null;save();render();toast('Quitado. Su dinero está sin asignar',()=>{st.pots=old})}
  else if(a==='new')openSheet(null);
  else if(a==='editmv')openSheet(st.moves.find(x=>x.id===b.dataset.id));
  else if(a==='newday')openSheet(null,b.dataset.d);
  else if(a==='day'){const k=b.dataset.k,dd=b.dataset.d;daySel[k]=dd;render();$(`.cal [data-k="${k}"][data-d="${dd}"]`)?.focus({preventScroll:true})}
  else if(a==='filt'){filt=b.dataset.f;render();$(`.filt [data-f="${filt}"]`).focus({preventScroll:true})}
  else if(a==='newfix')openSheet(null,null,true);
  else if(a==='editfix'){startWizard(view);st.draft.step=2;save();render();scrollTo(0,0)}
  else if(a==='shut')shut();
  else if(a==='glogin')drive.login();
  else if(a==='goff'){drive.off();render();toast('Desconectado. Los datos siguen aquí y en tu Drive')}
  else if(a==='syn'){if(!drive.on){tab='aju';render();scrollTo(0,0)}else if(drive.state==='auth')drive.login();else drive.sync()}
  else if(a==='wiz')startWizard(null);
  else if(a==='edit')startWizard(view);
  else if(a==='month'){if(!st.draft)startWizard(null);choose(b.dataset.k);scrollTo(0,0)}
  else if(a==='next')next();
  else if(a==='back'){d.step--;save();render()}
  else if(a==='cancel'){st.draft=null;save();render()}
  else if(a==='addfix'){d.fixed.push({id:uid(),name:'',amount:'',paid:false});save();render();$('#fn'+(d.fixed.length-1)).focus()}
  else if(a==='delfix'){d.fixed.splice(+b.dataset.i,1);save();render()}
  else if(a==='del'){const m=st.moves.find(x=>x.id===b.dataset.id);shut();m.del=true;m.upd=Date.now();save();render();toast('Movimiento borrado',()=>{m.del=false;m.upd=Date.now()})}
  else if(a==='wipe'){const old=st;st={v:1,initial:0,months:{},moves:[],pots:[],draft:null};view=null;tab='mes';save();render();toast('Datos borrados',()=>{st=old})}
  else if(a==='impno'){pending=null;render()}
  else if(a==='impyes'){st=pending;pending=null;view=null;tab='mes';save();render();toast('Copia restaurada')}
  else if(a==='file'){const f=b.dataset.f,h=cap(mName(view)),t=monthTables(st,view,today());
    try{await downloads.save({filename:`gastos-${view}.${f}`,data:f==='xlsx'?toXlsx(t,h):toPdf(t,h,eur)})}catch(x){if(x?.code!=='declined')toast(x?.code==='host_unavailable'?'Desde aquí no se puede descargar. Prueba en el navegador o en el PC.':'No se ha podido descargar. Inténtalo otra vez.')}}
  else if(a==='exp'){try{await downloads.save({filename:'orbit-copia-'+today()+'.json',data:JSON.stringify({...st,draft:null},null,1)})}catch(x){toast('No se ha descargado la copia')}}
});
function addFixed(){
  const n=parseMoney($('#amt').value),name=$('#note').value.trim(),bad=m=>{$('#err').textContent=m};
  if(!n)return bad('Escribe un importe. Ejemplo: 23,50');if(!name)return bad('Escribe el concepto para reconocerlo.');
  const m=st.months[view],f={id:uid(),name,amount:n,paid:false};m.fixed.push(f);m.upd=Date.now();opened.fx=true;
  shut();save();render();toast('Gasto fijo añadido: '+eur(n),()=>{m.fixed=m.fixed.filter(x=>x!==f);m.upd=Date.now()});
}
function confirmWeek(w,adj){
  if(!w)return;const m=st.months[w.k];let x;m.ok=[...(m.ok||[]),w.start];m.upd=Date.now();
  if(adj)st.moves.push(x={id:uid(),date:w.end,type:'semana',amount:adj,note:'Ajuste: gastos sin apuntar',upd:Date.now(),del:false});
  wkEdit=false;save();render();toast('Pasado a ahorros: '+eur(w.left-(adj||0)),()=>{m.ok=m.ok.filter(s=>s!==w.start);m.upd=Date.now();if(x){x.del=true;x.upd=Date.now()}});
}
function choose(k){const ks=keys(),src=st.months[k]||st.months[ks.filter(x=>x<k).at(-1)||ks.at(-1)];if(st.draft.key!==k)Object.assign(st.draft,src||st.draft.key===null?fill(k,src):{});st.draft.key=k;st.draft.step=1;save();render()}
document.addEventListener('click',e=>{const D=e.target.closest('summary')?.parentElement;if(!D?.dataset.k)return;if(D.name)document.querySelectorAll(`details[name="${D.name}"]`).forEach(x=>opened[x.dataset.k]=false);opened[D.dataset.k]=!D.open});
$('#sheet').addEventListener('click',e=>{if(e.target.id==='sheet')shut()});
$('#sheet').addEventListener('close',()=>{editId=null});
document.addEventListener('input',e=>{const t=e.target,d=st.draft;
  if(t.dataset.d){d[t.dataset.d]=t.value.trim();save();live()}
  else if(t.dataset.f){d.fixed[+t.dataset.f][t.dataset.p]=t.dataset.p==='amount'?t.value.trim():t.value;save();live()}
  else if(t.id==='q'){q=t.value;$('#list').innerHTML=movList()}
});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.name==='kind'||t.name==='src')syncSheet();
  else if(t.id==='view'){if(t.value==='+')return startWizard(null);view=t.value;render()}
  else if(t.id==='other'&&t.value)choose(t.value);
  else if(t.dataset.paid){const m=st.months[view];m.fixed.find(f=>f.id===t.dataset.paid).paid=t.checked;m.upd=Date.now();save();render()}
  else if(t.id==='imp'&&t.files[0]){try{const o=JSON.parse(await t.files[0].text());pending=['orbit','growallet'].includes(o.app)?unflat(readRec(JSON.stringify(o))):clean(o);render()}catch(x){toast('Ese archivo no es una copia válida de esta aplicación')}}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&st.draft&&e.target.matches('.wz input:not([type=file])')){e.preventDefault();next()}});
document.addEventListener('submit',e=>{e.preventDefault();const err=m=>{$('#err').textContent=m};
  if(e.target.id==='add'&&$('[name=kind]:checked').value==='fijo')return addFixed();
  if(e.target.id==='add'){const n=parseMoney($('#amt').value),date=$('#date').value;
    if(!n)return err('Escribe un importe. Ejemplo: 23,50');if(date.slice(0,7)!==view)return err('La fecha tiene que ser de '+mName(view)+'.');
    const old=st.moves.find(x=>x.id===editId),type=$('[name=kind]:checked').value==='ingreso'?'ingreso':$('[name=src]:checked').value,to=$('[name=to]:checked')?.value;if(type==='ingreso'&&!to)return err('Elige si el ingreso va al fondo de extras o a los ahorros.');
    const pid=type==='ahorro'&&st.pots.length?$('#pot').value:'-',pt=st.pots.find(p=>p.id===pid);
    if(!pid)return err('Elige de qué parte de tus ahorros sale.');const has=pt?potBal(st,pt)+(old?.pot===pt.id?old.amount:0):0;if(pt&&n>has)return err('En «'+pt.name+'» solo hay '+eur(has)+'.');
    const m={id:old?old.id:uid(),date,type,...(type==='ingreso'?{to}:pt?{pot:pt.id}:{}),amount:n,note:$('#note').value.trim(),upd:Date.now(),del:false};
    if(old)st.moves[st.moves.indexOf(old)]=m;else st.moves.push(m);
    shut();save();render();toast(old?'Cambio guardado':'Apuntado: '+eur(n),()=>{if(old)st.moves[st.moves.indexOf(m)]={...old,upd:Date.now()};else{m.del=true;m.upd=Date.now()}})}
  if(e.target.id==='wkform'){const w=toConfirm(st,today())[0],s=$('#real').value.trim(),n=parseMoney(s),bad=m=>{$('#wkerr').textContent=m};
    if(n===null)return bad('Escribe un importe. Si no sobró nada, pon 0.');if(n>w.left)return bad('Es más de lo que calcula la app. Revisa si hay algún gasto apuntado de más.');
    confirmWeek(w,w.left-n)}
  if(e.target.id==='potform'){const p=st.pots.find(p=>p.id===potForm),g=i=>{const v=$(i)?.value.trim();return v?parseMoney(v):0},name=$('#pn').value.trim(),add=g('#pa'),out=g('#ps'),goal=g('#pg'),bad=m=>{$('#perr').textContent=m},free=Math.max(0,unassigned(st,today()));
    if(!name)return bad('Ponle un nombre.');if([add,out,goal].includes(null))return bad('Revisa los importes. Ejemplo: 1.250,50');
    if(add&&out)return bad('Elige meter o sacar, no las dos cosas a la vez.');
    if(add>free)return bad('Solo tienes '+eur(free)+' sin asignar.');if(p&&out>potBal(st,p))return bad('Aquí solo hay '+eur(potBal(st,p))+'.');
    const v={name,why:$('#pw').value.trim(),goal,upd:Date.now()};
    if(p)Object.assign(p,v,{amount:p.amount+add-out});else st.pots.push({id:uid(),amount:add,...v});
    potForm=null;save();render();toast('Guardado')}
  if(e.target.id==='ini'){const s=$('#inival').value.trim(),n=s?parseMoney(s):0;if(n===null)return err('Revisa el importe.');st.initial=n;save();toast('Guardado')}
});
// La fecha sale del reloj del dispositivo; se revisa al volver a la app y cada minuto.
function checkDay(){if(document.hidden||day===today())return;if(st.draft||$('#sheet').open||document.activeElement?.matches('input,select'))return;day=today();for(const k in opened)if(k[0]==='w')delete opened[k];render()}
document.addEventListener('visibilitychange',checkDay);setInterval(checkDay,6e4);
downloads={async save({filename,data}){
  const T={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf',json:'application/json'},f=new File([data],filename,{type:T[filename.split('.').pop()]});
  if(/iPad|iPhone|iPod/.test(navigator.userAgent)&&navigator.canShare?.({files:[f]}))try{return await navigator.share({files:[f]})}catch(e){if(e.name==='AbortError')throw {code:'declined'}}
  const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),6e4);
}};
try{const u=JSON.parse(sessionStorage.getItem('orbit-ui'));if(u){if(['mes','mov','aho','aju'].includes(u.tab))tab=u.tab;view=u.view;sessionStorage.removeItem('orbit-ui')}}catch(e){}
const msg=drive.back();
render();if(msg)toast(msg);
drive.sync();
navigator.storage?.persist?.();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
}
