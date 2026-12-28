{
const KEY='orbit-v1',$=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const nf=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',useGrouping:'always'}),eur=c=>nf.format(c/100);
const plain=c=>c?(c/100).toFixed(2).replace('.',',').replace(',00',''):'';
const dt=s=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+(s.slice(8)||1));
const mName=k=>dt(k).toLocaleDateString('es-ES',{month:'long',year:'numeric'}),cap=s=>s[0].toUpperCase()+s.slice(1);
const dShort=s=>dt(s).toLocaleDateString('es-ES',{day:'numeric',month:'short'}),today=()=>iso(new Date());
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const TYPES={semana:'Dinero semanal',extra:'Extras',ahorro:'Ahorros',ingreso:'Ingreso'};
let st={v:1,initial:0,months:{},moves:[],pots:[],draft:null},canSave=true,tab='mes',view=null,pending=null,q='',wkEdit=false,potForm=null,downloads=null,timer,day=today();
const okAmt=n=>Number.isSafeInteger(n)&&n>=0;
function clean(o){
  if(!o||o.v!==1||typeof o.months!=='object'||!o.months||!Array.isArray(o.moves)||!okAmt(o.initial))throw 0;
  const months={};
  for(const [k,m] of Object.entries(o.months)){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)||![m.salary,m.saving,m.weekly].every(okAmt)||!Array.isArray(m.fixed)||!m.fixed.every(f=>okAmt(f.amount)&&okAmt(f.year||0)))throw 0;
    months[k]={salary:m.salary,saving:m.saving,weekly:m.weekly,upd:+m.upd||0,ok:Array.isArray(m.ok)?m.ok.map(String):[],fixed:m.fixed.map(f=>({id:String(f.id),name:String(f.name),amount:f.amount,paid:!!f.paid,...(f.year?{year:f.year,...(Number.isInteger(f.every)&&f.every>1&&f.every<12?{every:f.every}:{})}:{}),...(/^\d{4}-(0[1-9]|1[0-2])$/.test(f.from)?{from:f.from}:{}),...fixedExtra({sub:f.sub,year:f.year,date:/^\d{4}-\d\d-\d\d$/.test(f.date)?f.date:'',end:/^\d{4}-(0[1-9]|1[0-2])$/.test(f.end)?f.end:''})}))};
  }
  const moves=o.moves.map(x=>{if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||!TYPES[x.type]||!okAmt(x.amount))throw 0;return{id:String(x.id),date:x.date,type:x.type,amount:x.amount,note:String(x.note||''),...(x.type==='ingreso'?{to:x.to==='ahorro'?'ahorro':'extra'}:x.type==='ahorro'&&x.pot?{pot:String(x.pot)}:{}),...(x.type!=='ingreso'&&x.cat?{cat:String(x.cat)}:{}),upd:+x.upd||0,del:!!x.del}});
  const pots=(Array.isArray(o.pots)?o.pots:[]).map(p=>{if(!okAmt(p.amount)||!okAmt(p.goal||0))throw 0;return{id:String(p.id),name:String(p.name),why:String(p.why||''),amount:p.amount,goal:p.goal||0,...(/^\d{4}-(0[1-9]|1[0-2])$/.test(p.by)?{by:p.by}:{}),upd:+p.upd||0}});
  return {v:1,initial:o.initial,months,moves,pots,draft:null};
}
let rec={},late=false;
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
addEventListener('storage',e=>{if(e.key===KEY){loadLocal();$('#toast').hidden=true;if(busy())late=true;else render()}});
const STATE={ok:'Guardado en Drive',busy:'Sincronizando…',pending:'Pendiente de subir',offline:'Sin conexión',auth:'Reconectar con Google',bad:'Archivo de Drive ilegible',api:'Falta activar Drive API'};
function showState(){const b=$('#syn');if(b){b.textContent=STATE[drive.state]||'Conectar con Drive';b.dataset.s=drive.state;b.hidden=!drive.ready}const n=$('#synn');if(n)n.textContent=STATE[drive.state]||'';const m=$('#synm');if(m&&drive.email)m.textContent=' con '+drive.email}
function chooseData(){return new Promise(ok=>{const D=$('#sheet');D.innerHTML=`<div style="display:grid;gap:12px"><h2 id="shh">Hay datos en los dos sitios</h2><p>Este dispositivo tiene datos y tu Drive también. ¿Qué quieres hacer?</p><button class="pri" data-c="drive">Usar los de Drive</button><button data-c="join">Juntar los dos</button><button class="txt" data-c="">Cancelar la conexión</button><small class="mut">«Usar los de Drive» sustituye lo que hay en este dispositivo.</small></div>`;
  let done=false;const end=v=>{if(done)return;done=true;D.removeEventListener('close',onx);if(D.open)D.close();D.innerHTML='';ok(v)},onx=()=>end('');D.addEventListener('close',onx);D.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>end(b.dataset.c));D.showModal()})}
const drive=createDrive({rec:()=>rec,apply:applyRec,busy,status:()=>showState(),choose:chooseData,leave:()=>{try{sessionStorage.setItem('orbit-ui',JSON.stringify({tab,view}))}catch(e){}}});
function toast(msg,undo,label='Deshacer',ms=6000){const t=$('#toast');t.innerHTML=`<span>${esc(msg)}</span>${undo?`<button>${label}</button>`:'<span></span>'}`;t.hidden=false;if(undo)t.querySelector('button').onclick=()=>{undo();save();t.hidden=true;render()};clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,ms)}
const keys=()=>Object.keys(st.months).sort();
function pickView(){const c=today().slice(0,7),ks=keys();if(!st.months[view])view=st.months[c]?c:ks.find(k=>k>c)||ks.at(-1)||null}

// ---- Asistente del mes ----
function startWizard(k){
  const ks=keys(),src=st.months[k]||st.months[ks.filter(x=>x<k).at(-1)||ks.at(-1)];
  st.draft={step:k?1:0,key:k||null,...fill(k,src)};save();render();
}
function fill(k,src){const same=k&&st.months[k];return{salary:src?plain(src.salary):'',saving:src?plain(src.saving):'',weekly:src?plain(src.weekly):'',initial:plain(st.initial),done:src&&k?src.fixed.filter(f=>f.end&&f.end<k).map(f=>({name:f.name,amount:f.amount,end:f.end})):[],fixed:src?src.fixed.filter(f=>!k||!f.end||f.end>=k).map(f=>({id:f.id,name:f.name,amount:plain(f.year||f.amount),per:f.end?'loan':(f.sub?'s':'')+perKey(every(f)),date:f.date||'',left:f.end&&k?String(monthsTo(k,f.end)+1):'',...(k&&f.from>k?{skip:true,from:f.from}:{}),paid:same?f.paid:false})):[{id:uid(),name:'',amount:'',paid:false}]}}
const val=s=>parseMoney(s)||0;
// Tipo de un gasto fijo en el asistente: month, m2, m3… o year, con una s delante si es suscripción; loan si es a plazos.
const perKey=n=>n===1?'month':n===12?'year':'m'+n,evOf=f=>/year$/.test(f.per)?12:+(/m(\d+)$/.exec(f.per)?.[1]||1),isYear=f=>evOf(f)>1,isSub=f=>/^s/.test(f.per);
const perData=(total,n)=>n>1?{year:total,...(n<12?{every:n}:{})}:{};
const cuotas=s=>/^\d{1,3}$/.test(String(s).trim())&&+s>0?+s:0;
const skips=f=>!!f.skip&&f.per!=='loan',draftFrom=(f,k)=>f.from>k?f.from:startFrom({sub:isSub(f),date:f.date,year:isYear(f)},k,today()); // ya pagado de antes: aún no descuenta
const part=f=>skips(f)?0:monthPart(val(f.amount),evOf(f)); // lo que un gasto fijo del asistente resta cada mes
const partTxt=(v,n)=>v?`Apartas ${eur(monthPart(v,n))} cada mes`:'Se aparta una parte cada mes';
const evName=n=>n===12?'Cada año':cap(everyTxt(n)),perOpts=f=>{const o=(v,l)=>`<option value="${v}" ${v===(f.per||'month')?'selected':''}>${l}</option>`;return`<optgroup label="Fijo">${EVERY.map(n=>o(perKey(n),evName(n))).join('')}</optgroup><optgroup label="Suscripción">${EVERY.map(n=>o('s'+perKey(n),'Suscr. '+evName(n).toLowerCase())).join('')}</optgroup>${o('loan','A plazos')}`};
// Lo que se pregunta de más según el tipo de gasto fijo.
const skipBox=(f,i)=>`<label class="chk"><input type="checkbox" data-skip="${i}" ${f.skip?'checked':''}>Ya estaba pagado: no descontar en ${mName(st.draft.key)}</label>`;
const perExtra=(f,i)=>isSub(f)||isYear(f)&&f.date?`<label for="fd${i}">¿Cuándo es el próximo cobro?${isSub(f)?'':' (opcional)'}<input id="fd${i}" type="date" data-f="${i}" data-p="date" value="${esc(f.date||'')}"></label>${skipBox(f,i)}`:f.per==='loan'?`<label for="fd${i}">Cuotas que quedan, contando esta<input id="fd${i}" data-f="${i}" data-p="left" inputmode="numeric" autocomplete="off" placeholder="5" value="${esc(f.left||'')}"></label>`:f.skip?skipBox(f,i):'';
const loanTxt=(n,k)=>n?`Última cuota en ${mName(addMonth(k,n-1))}. Después se quita solo.`:'Se quitará solo al pagar la última cuota.';
function rest(d){return val(d.salary)-sum(d.fixed,part)-val(d.saving)-(d.key?sum(weeksOf(d.key),w=>Math.round(val(d.weekly)*w.days/7)):0)}
function wizard(){
  const d=st.draft,c=today().slice(0,7),n=addMonth(c,1),late=+today().slice(8)>=20,first=!keys().length;
  const field=(id,label,v)=>`<label for="${id}">${label}<input class="huge" id="${id}" data-d="${id}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(v)}"></label>`;
  const S=[
   ()=>`<h1>¿Qué mes preparamos?</h1><p class="mut">Hoy es ${dt(today()).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})}.</p>
    <div class="pick">${[[c,'El mes en el que estamos'],[n,'El mes en el que vamos a entrar']].map(([k,t])=>`<button data-a="month" data-k="${k}" class="${k===(late&&!st.months[n]?n:c)?'on':''}">${cap(mName(k))}<small>${t}${st.months[k]?' · ya preparado, puedes cambiarlo':''}</small></button>`).join('')}</div>
    <label for="other">Otro mes<select id="other"><option value="">Elegir…</option>${[-6,-5,-4,-3,-2,-1,2,3,4,5,6].map(i=>addMonth(c,i)).map(k=>`<option value="${k}">${cap(mName(k))}</option>`).join('')}</select></label>`,
   ()=>`<h1>¿Cuánto has cobrado?</h1><p class="mut">La nómina neta que usarás en ${mName(d.key)}.</p>${field('salary','Nómina',d.salary)}`,
   ()=>`<h1>Gastos fijos</h1><p class="mut">Alquiler, facturas, suscripciones y todo lo que pagas sí o sí. Si se paga cada varios meses o al año, pon el importe completo. Si es un préstamo, elige «A plazos» y se quitará solo.</p>${(d.done||[]).length?`<p class="tip"><small>${d.done.map(f=>`<strong>${esc(f.name)}</strong> terminó en ${mName(f.end)}. Tienes ${eur(f.amount)} más al mes.`).join('<br>')}</small></p>`:''}<div class="pick" id="fixed">${d.fixed.map((f,i)=>`<div class="fx"><input id="fn${i}" data-f="${i}" data-p="name" aria-label="Concepto" placeholder="Concepto" value="${esc(f.name)}"><input id="fa${i}" data-f="${i}" data-p="amount" aria-label="Importe" inputmode="decimal" placeholder="0,00" value="${esc(f.amount)}"><select data-per="${i}" aria-label="Tipo de gasto">${perOpts(f)}</select><button data-a="delfix" data-i="${i}" aria-label="Quitar gasto fijo">✕</button><div class="fe" id="fe${i}">${perExtra(f,i)}</div><small class="mut" id="fp${i}" hidden></small></div>`).join('')}</div><button data-a="addfix">Añadir otro gasto fijo</button>`,
   ()=>`<h1>Ahorro fijo</h1><p class="mut">Se aparta el primer día, antes de gastar nada.</p>${field('saving','Ahorro de este mes',d.saving)}${first?`<label for="initial">¿Cuánto tienes ya ahorrado? (opcional)<input id="initial" data-d="initial" inputmode="decimal" placeholder="0,00" value="${esc(d.initial)}"></label>`:''}`,
   ()=>`<h1>Dinero por semana</h1><p class="mut">Lo que te das para una semana completa de lunes a domingo.</p>${field('weekly','Para cada semana',d.weekly)}<div id="wk"></div>`,
   ()=>{const r=rest(d),w=sum(weeksOf(d.key),w=>Math.round(val(d.weekly)*w.days/7));return`<h1>Así queda ${mName(d.key)}</h1><div>${[['Nómina',val(d.salary),'good'],['Gastos fijos',sum(d.fixed,part),'bad'],['Ahorro fijo',val(d.saving),''],['Dinero para las semanas',w,''],['Fondo de extras',r,r<0?'bad':'']].map(([a,b,c],i)=>`<div class="li row"><p>${a}${i?` <span class="mut">· ${Math.round(b/val(d.salary)*100)} %</span>`:''}</p><b class="${c}">${c==='bad'&&b>0?'−':''}${eur(b)}</b></div>`).join('')}</div>`}
  ];
  return `<div class="wz"><div class="steps" role="img" aria-label="Paso ${d.step+1} de 6">${S.map((_,i)=>`<i class="${i<=d.step?'on':''}"></i>`).join('')}</div>
   ${S[d.step]()}${d.step>1?'<div class="left" id="left"></div>':''}<p class="bad" id="err" role="alert"></p>
   <div class="row">${d.step?'<button data-a="back">Atrás</button>':'<span></span>'}${d.step?`<button class="pri" data-a="next">${d.step===5?'Guardar el mes':'Continuar'}</button>`:''}</div>
   ${keys().length?'<button class="txt" data-a="cancel">Cancelar</button>':d.step?'':(drive.ready&&!drive.on?'<button data-a="glogin">Ya uso Orbitra: conectar con Drive</button>':'')+(drive.on?'<p class="mut" id="synn" role="status"></p>':'')+'<label>¿Ya tienes una copia? Restáurala<input type="file" id="imp" accept=".json,application/json"></label><p class="mut"><small>Orbitra es una app personal para llevar tus gastos y ahorros. No es un banco, no pide contraseñas ni datos de tarjetas. <a href="privacidad.html">Privacidad</a> · <a href="condiciones.html">Condiciones</a></small></p>'}</div>`;
}
function live(){
  const d=st.draft;if(!d)return;const l=$('#left'),w=$('#wk');
  if(l){const r=rest(d);l.innerHTML=`<p>${r<0?'Has repartido más de lo que cobras. Te faltan':d.step===5?'Fondo para gastos extraordinarios':'Te queda por repartir'}</p><b>${eur(Math.abs(r))}</b>`}
  if(d.step===2)d.fixed.forEach((f,i)=>{const p=$('#fp'+i);if(p){p.hidden=!isYear(f)&&f.per!=='loan'&&!skips(f);p.textContent=skips(f)?`Se descuenta desde ${mName(draftFrom(f,d.key))}.`:f.per==='loan'?loanTxt(cuotas(f.left),d.key):partTxt(val(f.amount),evOf(f))}});
  if(w)w.innerHTML=`<p class="note">Las semanas que el mes corta reciben su parte proporcional por días:</p>`+weeksOf(d.key).map(x=>`<div class="li row"><p>${dShort(x.start)} a ${dShort(x.end)} <span class="mut">· ${x.days} ${x.days===1?'día':'días'}</span></p><b>${eur(Math.round(val(d.weekly)*x.days/7))}</b></div>`).join('');
}
function next(){
  const d=st.draft,err=m=>{$('#err').textContent=m},good=s=>s===''||parseMoney(s)!==null,bad='Revisa el importe. Ejemplo: 1.250,50';
  if(d.step===1&&!parseMoney(d.salary))return err('Escribe cuánto has cobrado. Ejemplo: 1.250,50');
  if(d.step===2&&d.fixed.some(f=>!good(f.amount)||(f.name.trim()&&!val(f.amount))))return err('Hay un gasto fijo sin un importe válido.');
  if(d.step===2&&d.fixed.some(f=>f.per==='loan'&&val(f.amount)&&!cuotas(f.left)))return err('Escribe cuántas cuotas quedan en los gastos a plazos.');
  if(d.step===3&&(!good(d.saving)||!good(d.initial)))return err(bad);
  if(d.step===4&&!good(d.weekly))return err(bad);
  if(d.step<5){d.step++;save();render();scrollTo(0,0);return}
  if(rest(d)<0)return err('No se puede guardar: baja el ahorro, el dinero semanal o algún gasto fijo.');
  // Gastos anuales que ya no están: lo que se había apartado no debe perderse.
  const pk=st.months[d.key]?d.key:keys().filter(k=>k<d.key).at(-1),lost=pk?st.months[pk].fixed.filter(f=>f.year&&!d.fixed.some(x=>x.id===f.id&&isYear(x)&&val(x.amount))).map(f=>({name:f.name,amount:reserve(st,f.id,addMonth(d.key,-1)).kept})).filter(x=>x.amount>0):[];
  if(!keys().length)st.initial=val(d.initial);
  st.months[d.key]={salary:val(d.salary),saving:val(d.saving),weekly:val(d.weekly),upd:Date.now(),ok:st.months[d.key]?.ok||[],fixed:d.fixed.filter(f=>val(f.amount)).map(f=>({id:f.id,name:f.name.trim()||'Gasto fijo',amount:part({...f,skip:false}),paid:skips(f)?false:f.paid,...perData(val(f.amount),evOf(f)),...(skips(f)?{from:draftFrom(f,d.key)}:{}),...fixedExtra({sub:isSub(f),year:isYear(f),date:f.date,end:f.per==='loan'?addMonth(d.key,cuotas(f.left)-1):''})}))};
  view=d.key;st.draft=null;tab='mes';save();render();scrollTo(0,0);
  offerKept(lost);
}
// Lo apartado para un gasto anual que se quita: se ofrece pasarlo a ahorros.
function offerKept(lost){
  if(lost.length){const n=sum(lost,x=>x.amount),on=today().slice(0,7)===view?today():view+'-01';toast(`Tenías ${eur(n)} apartados para ${lost.map(x=>x.name).join(' y ')}.`,()=>{for(const x of lost)st.moves.push({id:uid(),date:on,type:'ingreso',to:'ahorro',amount:x.amount,note:'Apartado para '+x.name,upd:Date.now(),del:false})},'Pasar a ahorros',20000)}
}

// ---- Pantallas ----
const monthSel=add=>`<select id="view" aria-label="Mes">${keys().map(k=>`<option value="${k}" ${k===view?'selected':''}>${cap(mName(k))}</option>`).join('')}${add?'<option value="+">Preparar otro mes…</option>':''}</select>`;
const mon=k=>dt(k).toLocaleDateString('es-ES',{month:'long'});
// ---- Efectos: cortos y discretos. No hay ninguno si el dispositivo pide menos movimiento. ----
const calm=matchMedia('(prefers-reduced-motion:reduce)'),fx=(el,frames,ms,o)=>{if(el&&!calm.matches)return el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.7,.3,1)',...o})};
const appear=el=>fx(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],220);
// Resalta un momento lo que se acaba de guardar.
const glow=s=>document.querySelectorAll(s).forEach(el=>fx(el,[{backgroundColor:'color-mix(in srgb,var(--acc) 28%,transparent)'},{backgroundColor:'transparent'}],1100,{easing:'ease-out'}));
// Unas pocas estrellas que salen de un punto al pasar dinero a ahorros.
function stars(x,y){
  if(calm.matches)return;
  for(let i=0;i<9;i++){const s=document.createElement('i'),a=(i+Math.random()*.6)/9*Math.PI*2,d=34+Math.random()*34;s.className='star';s.style.left=x+'px';s.style.top=y+'px';document.body.append(s);
    fx(s,[{opacity:1,transform:'translate(-50%,-50%) scale(.3)'},{opacity:1,offset:.5},{opacity:0,transform:`translate(calc(-50% + ${Math.cos(a)*d}px),calc(-50% + ${Math.sin(a)*d}px)) scale(1) rotate(60deg)`}],750).onfinish=()=>s.remove()}
}
// Tras un cambio en la misma pantalla: las barras se deslizan y las cifras grandes dan un pequeño salto.
let shown='';const heroes=()=>[...app.querySelectorAll('.hero')].map(h=>[h.querySelector('.big')?.textContent,h.querySelector('.bar i')?.style.width]);
function settle(old){app.querySelectorAll('.hero').forEach((h,i)=>{const [t,w]=old[i]||[],b=h.querySelector('.big'),l=h.querySelector('.bar i');
  if(t&&b&&t!==b.textContent)fx(b,[{transform:'scale(1)'},{transform:'scale(1.045)'},{transform:'scale(1)'}],320);if(w&&l&&w!==l.style.width)fx(l,[{width:w},{width:l.style.width}],450)})}
// ---- ¿Me lo puedo permitir? ----
function affordSheet(){
  const D=$('#sheet');D.innerHTML=`<form id="aff"><div class="row"><h2 id="shh">¿Me lo puedo permitir?</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <label for="afa">¿Cuánto cuesta?<input class="huge" id="afa" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><div id="afr" aria-live="polite"></div></form>`;
  drawAfford();D.showModal();$('#afa').focus();
}
function drawAfford(){
  const n=val($('#afa').value),box=$('#afr');if(!n){box.innerHTML='<p class="mut"><small>Escribe un precio y te digo de dónde podría salir. No se apunta nada.</small></p>';return}
  const r=afford(st,n,today()),d=s=>dt(s).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}),per=r.days>1?`, ${eur(Math.floor((r.week-n)/r.days))} al día hasta el ${dShort(calc(st,today().slice(0,7),today()).weeks.find(w=>w.now).end)}`:'';
  const wait=r.next?` Si esperas al ${d(r.next)}, cabe en el dinero de esa semana.`:'';
  const [cl,t,m]={
   week:['good','Sí, cabe en esta semana',`Te quedarían ${eur(r.week-n)}${per}.`],
   extra:['good','Sí, con el fondo de extras',`Te quedarían ${eur(r.extra-n)} de extras para el resto del mes.${wait}`],
   both:['warn','Sí, pero muy justo',`Gastarías lo que te queda de la semana y ${eur(n-r.week)} de extras. Te quedarían ${eur(r.week+r.extra-n)} en extras para el resto del mes.${wait}`],
   free:['warn','Solo tirando de ahorros',`No cabe en el dinero de este mes, pero sí en lo que tienes ahorrado sin asignar.${wait}`],
   goals:['warn','Tendrías que tocar tus objetivos',`Saldría de tus ahorros, pero ${eur(n-r.free)} los tienes guardados para objetivos.${wait}`],
   no:['bad','Ahora mismo no',`Te faltarían ${eur(r.miss||0)} aunque usaras todos tus ahorros.${r.when?` A tu ritmo de ${eur(r.habit)} al mes, podrías en ${mName(r.when)}.`:''}`]
  }[r.how];
  const li=(a,have)=>`<div class="li row"><p>${a}<br><small class="mut">Tienes ${eur(have)}</small></p><b class="${have>=n?'':'mut'}">${have>=n?'Quedarían '+eur(have-n):'Faltan '+eur(n-have)}</b></div>`;
  const months=r.habit?n/r.habit:0,eq=['free','goals'].includes(r.how)&&r.habit?`<p class="mut"><small>Equivale a ${months<=1?'menos de un mes':`unos ${Math.round(months)===1?'1 mes':Math.round(months)+' meses'}`} de lo que sueles ahorrar.</small></p>`:'';
  const gl=['free','goals'].includes(r.how)?r.goals.slice(0,3).map(g=>`<p class="tip"><small><strong>${esc(g.name)}.</strong> ${g.to.months>0?`Para llegar en ${mName(g.by)} tendrías que guardar ${eur(g.to.need)} al mes${g.from.need?` en vez de ${eur(g.from.need)}`:''}.${g.to.state==='short'&&g.to.eta?` A tu ritmo llegarías en ${mName(g.to.eta)}.`:''}`:`Te faltarían ${eur(g.to.left)} y la fecha es este mes.`}</small></p>`).join(''):'';
  box.innerHTML=`<div class="ver ${cl}"><strong>${t}</strong><p>${m}</p></div>${gl}${eq}<div class="blk">${li('Esta semana',r.week)}${li('Extras',r.extra)}${li(st.pots.length?'Ahorros sin asignar':'Ahorros',r.free)}</div>${r.how==='no'||r.how==='goals'?'':`<button type="button" data-a="affadd" data-n="${n}" data-src="${{week:'semana',extra:'extra',both:'semana',free:'ahorro'}[r.how]}">Apuntarlo como gasto</button>`}`;
}
// ---- Resumen del mes ----
function sumCard(){
  const k=addMonth(today().slice(0,7),-1);let seen='';try{seen=localStorage.getItem('orbit-sum')||''}catch(e){}
  if(!st.months[k]||seen>=k||toConfirm(st,today()).some(w=>w.k===k))return'';const s=calc(st,k,today()).saved;
  return `<section class="conf"><h2>Así fue ${mon(k)}</h2><p class="mut">${s>0?`Has ahorrado ${eur(s)}.`:'Ya puedes ver cómo ha ido.'} Mira en qué se fue el dinero.</p><div class="btns"><button class="pri" data-a="sum" data-k="${k}">Ver resumen</button><button data-a="sumno" data-k="${k}">Ahora no</button></div></section>`;
}
const sumSeen=k=>{try{if((localStorage.getItem('orbit-sum')||'')<k)localStorage.setItem('orbit-sum',k)}catch(e){}};
function proposal(k){
  const p=tipsOn()?propose(st,k,today()):null;if(!p)return'';const m=mon(p.to),avg=weekAvg(st,today())?.avg||0,ch=p.saving!==undefined;
  const why={over:`Gastas de media ${eur(avg)} por semana y te das ${eur(p.from.weekly)}. Con algo más de dinero semanal no tendrías que tirar de extras.`,
   tight:`Gastas de media ${eur(avg)} por semana y te das ${eur(p.from.weekly)}, pero no hay margen para subirlo. Lo más útil sería recortar un poco o revisar algún gasto fijo.`,
   under:`Gastas de media ${eur(avg)} por semana y te das ${eur(p.from.weekly)}. Puedes darte algo menos y apartar la diferencia desde el día 1.`,
   minus:'El mes acabó en negativo y la diferencia salió de tus ahorros. Un ahorro fijo algo menor sería más realista.',
   spare:'Te sobró más de la mitad del fondo de extras. Puedes apartar una parte desde el principio.',
   ok:'El reparto te está funcionando. No cambiaría nada.'}[p.why];
  const row=(a,x,y)=>`<div class="li row"><p>${a}</p><b>${x===y?eur(x):`<span class="mut">${eur(x)}</span> → ${eur(y)}`}</b></div>`;
  return `<div class="blk"><p class="grp">Propuesta para ${m}</p><p style="padding-bottom:12px"><small>${why}</small></p>${ch?row('Ahorro fijo',p.from.saving,p.saving)+row('Dinero por semana',p.from.weekly,p.weekly):''}</div>${ch?`<button class="pri" data-a="sumok" data-k="${k}">${st.months[p.to]?`Aplicar a ${m}`:`Preparar ${m} con este reparto`}</button>`:st.months[p.to]?'':`<button class="pri" data-a="month" data-k="${p.to}">Preparar ${m}</button>`}`;
}
function sumSheet(k){
  const s=summary(st,k,today()),c=s.c,D=$('#sheet'),max=s.cats[0]?.[1]||1,cmp=(a,b,m)=>a===b?`Lo mismo que en ${m}`:`${eur(Math.abs(a-b))} ${a>b?'más':'menos'} que en ${m}`,pm=s.prev&&mon(s.prev.k);
  const li=(a,v,n)=>`<div class="li row"><p>${a}${n?`<br><small class="mut">${n}</small>`:''}</p><b class="${v<0?'bad':''}">${v<0?'−':''}${eur(Math.abs(v))}</b></div>`;
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">Así fue ${mon(k)}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="hero"><p>${c.saved<0?'Salió de tus ahorros':'Has ahorrado'}</p><p class="big">${eur(Math.abs(c.saved))}</p>${s.prev?`<p><small>${cmp(c.saved,s.prev.saved,pm)}</small></p>`:''}</div>
  ${s.pending?`<p class="note"><small>${s.pending===1?'Falta 1 semana':`Faltan ${s.pending} semanas`} por confirmar en Inicio. La cifra puede cambiar.</small></p>`:''}
  <div class="blk"><p class="grp">De dónde viene</p>${li('Ahorro fijo',c.kept)}${li('Lo que sobró de las semanas',c.fromWeeks,c.m.weekly?`No te pasaste en ${s.good} de ${c.weeks.length} semanas`:'')}${li(c.extraLeft<0?'Lo que faltó en extras':'Lo que sobró de extras',c.extraLeft)}${c.direct?li('Ingresos directos a ahorros',c.direct):''}${c.out?li('Gastado de ahorros',-c.out):''}</div>
  <div class="blk"><p class="grp row"><span>En qué gastaste</span><span>${eur(s.spent)}</span></p>${s.prev?`<p class="mut"><small>${cmp(s.spent,s.prev.spent,pm)}. Sin contar ${eur(c.fixed)} de gastos fijos.</small></p>`:`<p class="mut"><small>Sin contar ${eur(c.fixed)} de gastos fijos.</small></p>`}${s.cats.slice(0,4).map(([n,v])=>`<div class="ct"><div class="row"><span>${esc(n)}</span><b>${eur(v)}</b></div><i class="a" style="width:${v/max*100}%"></i></div>`).join('')||'<p class="mut">No hay gastos apuntados.</p>'}</div>
  ${proposal(k)}</div>`;
  sumSeen(k);D.showModal();D.scrollTop=0;D.querySelector('.x').focus({preventScroll:true});D.querySelectorAll('.ct i').forEach((i,n)=>fx(i,[{width:0},{width:i.style.width}],500,{delay:80*n,fill:'backwards'}));
}
function applyProposal(k){
  const p=propose(st,k,today());if(p?.saving===undefined)return;shut();
  if(!st.months[p.to]){startWizard(p.to);st.draft.saving=plain(p.saving);st.draft.weekly=plain(p.weekly);save();render();scrollTo(0,0);return}
  const m=st.months[p.to],old={saving:m.saving,weekly:m.weekly};Object.assign(m,{saving:p.saving,weekly:p.weekly,upd:Date.now()});view=p.to;save();render();
  toast(`Reparto de ${mon(p.to)} cambiado`,()=>{Object.assign(m,old,{upd:Date.now()})});
}
const nowBtn=()=>{const c=today().slice(0,7);return view!==c&&st.months[c]?`<button class="now" data-a="now">Ir a ${dt(c).toLocaleDateString('es-ES',{month:'long'})}</button>`:''};
const potName=id=>st.pots.find(p=>p.id===id)?.name;
const ic=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const FILT={todos:['Todos','<path d="M5 6h14M5 12h14M5 18h14"/>'],semana:['Semanal','<path d="M4 6h16v14H4zM4 11h16M8 3v5M16 3v5"/>'],extra:['Extras','<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"/>'],ahorro:['Ahorros','<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>'],ingreso:['Ingresos','<path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 16v4h16v-4"/>']};
let filt='todos',fWeek='',fCat='';const NOCAT='Sin categoría',catOf=x=>x.cat||NOCAT;
const inFilt=x=>filt==='todos'||x.type===filt||x.type==='ingreso'&&filt===(x.to||'extra'); // Extras y Ahorros incluyen los ingresos que van ahí
const moveLi=(x,hist)=>`<button class="mv row" data-a="editmv" data-id="${esc(x.id)}"><p class="g">${esc(x.note||TYPES[x.type])}<br><small class="mut">${hist===true?'':dShort(x.date)+' · '}${x.cat?esc(x.cat)+' · ':''}${TYPES[x.type]}${x.type==='ingreso'?x.to==='ahorro'?' a ahorros':' a extras':potName(x.pot)?': '+esc(potName(x.pot)):''}</small></p><b class="${x.type==='ingreso'?'good':'bad'}">${x.type==='ingreso'?'+':'−'}${eur(x.amount)}</b></button>`;
const opened={},sec=(id,title,val,body,def)=>`<details data-k="${id}" ${opened[id]??def?'open':''}><summary class="row"><span>${title}</span>${val}</summary>${body}</details>`;
let editId=null,editFx=null,cat='',catOwn=false; // cat: categoría elegida ('+' = escribir una nueva); catOwn: la ha elegido la persona
function setCat(c,own){cat=c;catOwn=own;document.querySelectorAll('#cats button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===c));$('#catn').hidden=c!=='+'}
function drawSugs(){const v=$('#note').value.trim().toLowerCase(),l=editId?[]:habits(st,today()).filter(h=>h.n>1&&h.note.toLowerCase()!==v&&h.note.toLowerCase().includes(v)).slice(0,4);
  $('#sugs').innerHTML=l.map(h=>`<button type="button" data-a="sug" data-n="${esc(h.note)}">${esc(h.note)}</button>`).join('');$('#sugs').hidden=!l.length||$('[name=kind]:checked').value!=='gasto'}
function openSheet(x,on,fix){
  const at=x?x.date:on;if(at)view=at.slice(0,7);
  editId=x?x.id:null;const o=fix&&fix!==true?fix:null;editFx=o?.id||null;const t=today(),d=x?x.date:on?on:st.months[t.slice(0,7)]?t:t.slice(0,7)>view?view+'-'+lastDay(view):view+'-01',inc=x?.type==='ingreso',src=x&&!inc?x.type:'semana',D=$('#sheet');
  const seg=(name,cls,opts,sel)=>opts.map(([k,v])=>`<label><input type="radio" name="${name}" value="${k}" ${k===sel?'checked':''}><span>${v}</span></label>`).join('');
  D.innerHTML=`<form id="add"><div class="row"><h2 id="shh">${x?'Editar':o?'Editar gasto fijo':fix?'Nuevo gasto fijo':'Añadir'}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <fieldset class="seg to" aria-label="Tipo" ${fix?'hidden':''}>${seg('kind','',fix?[['fijo','Gasto fijo']]:[['gasto','Gasto'],['ingreso','Ingreso']],inc?'ingreso':fix?'fijo':'gasto')}</fieldset>
  <label for="amt"><span id="amtl">Importe</span><input class="huge" id="amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x?plain(x.amount):o?plain(o.year||o.amount):''}"></label>
  ${fix?`<fieldset class="seg t3"><legend>¿Qué tipo de gasto es?</legend>${seg('fk','',[['fijo','Fijo'],['sub','Suscripción'],['loan','A plazos']],o?.end?'loan':o?.sub?'sub':'fijo')}</fieldset><label for="per" id="perbox">¿Cada cuánto se paga?<select id="per">${EVERY.map(n=>`<option value="${n}" ${n===(o?every(o):1)?'selected':''}>${evName(n)}</option>`).join('')}</select></label><label for="fdate" id="fdbox" hidden><span>¿Cuándo es el próximo cobro?</span><input id="fdate" type="date" value="${esc(o?.date||'')}"></label><label class="chk" id="skbox"><input type="checkbox" id="fskip" ${o?.from>view?'checked':''}>Ya estaba pagado: no descontar en ${mName(view)}</label><label for="fleft" id="flbox" hidden>Cuotas que quedan, contando la de ${mName(view)}<input id="fleft" inputmode="numeric" autocomplete="off" placeholder="5" value="${o?.end?monthsTo(view,o.end)+1:''}"></label>`:''}
  <div class="${fix?'':'f2'}"><label for="note">Concepto<input id="note" autocomplete="off" maxlength="80" placeholder="Opcional" value="${esc(x?.note||o?.name||'')}"></label><label for="date" id="datebox">Fecha<input id="date" type="date" value="${d}"></label></div>
  ${fix?'':`<div class="chips" id="sugs" role="group" aria-label="Conceptos habituales"></div>
  <div id="catbox" role="group" aria-labelledby="catl"><p class="lb" id="catl">Categoría <span class="mut">(opcional)</span></p><div class="chips" id="cats">${[...new Set([...CATS,...ownCats(st).slice(0,6),...(x?.cat?[x.cat]:[])])].map(c=>`<button type="button" data-a="cat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}<button type="button" data-a="cat" data-c="+">Otra…</button></div><input id="catn" aria-label="Nombre de la categoría" autocomplete="off" maxlength="24" placeholder="Escribe el nombre" hidden></div>`}
  <fieldset class="seg t3" id="srcbox" ${inc?'hidden':''}><legend>¿De dónde sale?</legend>${seg('src','',[['semana','Semanal'],['extra','Extras'],['ahorro','Ahorros']],src)}</fieldset>
  <fieldset class="seg to" id="dest" ${inc?'':'hidden'}><legend>¿A dónde va?</legend>${seg('to','',[['extra','Extras'],['ahorro','Ahorros']],inc?x.to||'extra':'')}</fieldset>
  ${st.pots.length?`<label for="pot" id="potbox" ${src==='ahorro'&&!inc?'':'hidden'}>¿De qué parte?<select id="pot"><option value="">Elegir…</option>${st.pots.map(p=>`<option value="${esc(p.id)}" ${x?.pot===p.id?'selected':''}>${esc(p.name)} (${eur(potBal(st,p)+(x?.pot===p.id?x.amount:0))})</option>`).join('')}<option value="-" ${x?.type==='ahorro'&&!potName(x.pot)?'selected':''}>Sin asignar (${eur(unassigned(st,t))})</option></select></label>`:''}
  <p class="mut" id="fixhint" hidden><small></small></p>
  <p class="bad" id="err" role="alert"></p><button class="pri">Guardar</button>${x?`<button type="button" class="bad" data-a="del" data-id="${esc(x.id)}">Borrar</button>`:o?'<button type="button" class="bad" data-a="delfx">Quitar gasto fijo</button>':''}</form>`;
  if(!fix)setCat(x?.cat||'',!!x);syncSheet();D.showModal();if(!o)$('#amt').focus();
}
function syncSheet(){ // muestra solo los campos del tipo elegido
  const k=$('[name=kind]:checked').value,fj=k==='fijo';
  $('#dest').hidden=k!=='ingreso';$('#srcbox').hidden=k!=='gasto';$('#datebox').hidden=fj;$('#fixhint').hidden=!fj;$('#note').placeholder=fj?'Seguro':'Opcional';
  if($('#potbox'))$('#potbox').hidden=k!=='gasto'||$('[name=src]:checked').value!=='ahorro';$('#err').textContent='';
  if(fj)fixHint();else{$('#catbox').hidden=k!=='gasto';drawSugs()}
}
function fixHint(){
  const fk=$('[name=fk]:checked').value,loan=fk==='loan',ev=loan?1:+$('#per').value,y=ev>1,n=val($('#amt').value);
  $('#perbox').hidden=loan;$('#fdbox').hidden=loan||fk!=='sub'&&!y;$('#fdbox span').textContent='¿Cuándo es el próximo cobro?'+(fk==='sub'?'':' (opcional)');$('#flbox').hidden=!loan;$('#skbox').hidden=loan;$('#note').placeholder=loan?'Préstamo':fk==='sub'?'Spotify':'Seguro';$('#amtl').textContent=y?ev===12?'Importe de todo el año':'Importe de cada pago':loan?'Importe de cada cuota':'Importe';
  const sk=!loan&&$('#fskip').checked,sf=sk&&startFrom({sub:fk==='sub',date:$('#fdate').value,year:y},view,today());
  $('#fixhint small').textContent=(sk?`En ${mName(view)} no se descuenta nada. Empieza en ${mName(sf)}${y?', y desde entonces '+partTxt(n,ev).replace(/^./,c=>c.toLowerCase()):''}. `:(y?partTxt(n,ev)+'. Esa parte se':'Se')+` descuenta de extras en ${mName(view)} y se repetirá en los meses que prepares después${loan?', hasta la última cuota':''}. `)+(loan?loanTxt(cuotas($('#fleft').value),view):fk==='sub'||y?'Con la fecha de cobro, te avisaré al abrir Orbitra cuando se acerque.':'')+(later=>later?` ${cap(mName(later))} ya está preparado y no cambia.`:'')(keys().find(k=>k>view));
}
const shut=()=>{const D=$('#sheet');if(D.open)D.close();D.innerHTML='';editId=editFx=null};
// Una semana desplegable: gasto de cada día, total y resultado.
const daySel={};
const weekName=(w,i)=>`Semana ${i+1} <span class="rng">(${w.days===1?'día '+ +w.start.slice(8):`del ${+w.start.slice(8)} al ${+w.end.slice(8)}`})</span>`;
const weekState=w=>w.left<0?`Te pasaste ${eur(-w.left)}, cubierto con extras`:w.closed?w.ok?'Pasado a ahorros':'Sobrante sin confirmar':w.now?'En curso':'Sin empezar';
function weekSec(c,w,i){
  const days=Array.from({length:w.days},(_,j)=>w.start.slice(0,8)+pad(+w.start.slice(8)+j)),tile=(a,b,cl)=>`<div><small>${a}</small><b class="${cl||''}">${b}</b></div>`;
  return sec('w'+w.start,`${weekName(w,i)}<br><small class="mut">${weekState(w)}</small>`,`<b class="${w.spent?'bad':''}">${w.spent?'−':''}${eur(w.spent)}</b>`,
   dayGrid(c,w,days)
   +`<div class="tot3">${tile('Dinero',eur(w.budget))}${tile('Gastado',(w.spent?'−':'')+eur(w.spent),w.spent?'bad':'')}${tile(w.left<0?'Te pasaste':w.closed?'Sobró':'Queda',eur(Math.abs(w.left)),w.left<0?'bad':'')}</div>`,w.now).replace('<details','<details name="semana"');
}
// Los días como hojas de calendario; al tocar una se ve lo que hay en ese día.
function dayGrid(c,w,days){
  const t=today(),of=d=>c.mv.filter(x=>x.type==='semana'&&x.date===d),key=w.start,sel=daySel[key]||(w.now?t:days.find(d=>of(d).length)),m=sel?of(sel):[],wd=(d,o)=>cap(dt(d).toLocaleDateString('es-ES',o));
  return `<div class="cal">${days.map(d=>{const g=sum(of(d),x=>x.amount);return`<button class="${d===t?'hoy':''}" data-a="day" data-k="${key}" data-d="${d}" aria-pressed="${d===sel}" aria-label="${wd(d,{weekday:'long',day:'numeric'})}${d===t?', hoy':''}: ${g?eur(g)+' gastados':'sin gastos'}"><i>${wd(d,{weekday:'long'})}</i><strong>${d.slice(8)}</strong><span class="${g?'bad':'mut'}">${g?'−'+eur(g):d>t?'—':'0 €'}</span></button>`}).join('')}</div>
  ${sel?`<div class="dd"><div class="row"><strong>${wd(sel,{weekday:'long',day:'numeric'})}</strong><button class="txt" data-a="newday" data-d="${sel}">Añadir gasto</button></div>${m.map(x=>moveLi(x)).join('')||'<p class="mut"><small>Sin gastos este día.</small></p>'}</div>`:''}`;
}
function weekCard(){
  const a=toConfirm(st,today()),w=a[0];if(!w)return'';
  return `<section class="conf"><h2>¿Te sobraron ${eur(w.left)}?</h2><p class="mut">${w.days===1?`El ${dShort(w.start)}`:`Del ${dShort(w.start)} al ${dShort(w.end)}`}. Compruébalo con tu banco.${a.length>1?` ${a.length===2?'Queda 1 semana más':`Quedan ${a.length-1} semanas más`}.`:''}</p>
  ${wkEdit?`<form id="wkform"><label for="real">¿Cuánto te sobró de verdad?<input id="real" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><small class="mut">La diferencia se apuntará como gasto de esa semana.</small><p class="bad" id="wkerr" role="alert"></p><div class="row"><button type="button" data-a="wkback">Atrás</button><button class="pri">Ajustar y pasar</button></div></form>`
  :`<div class="btns"><button class="pri" data-a="wkok">Sí, pasar a ahorros</button><button data-a="wkno">No, fue menos</button></div>`}</section>`;
}
// Empezó un mes nuevo y aún no está preparado: sin esto los gastos acabarían en el mes anterior.
const needMonth=c=>!st.months[c]&&keys().some(k=>k<c)?`<section class="conf"><h2>Toca preparar ${mName(c)}</h2><p class="mut">Hasta entonces, lo que añadas se apuntará en ${mName(view)}.</p><div><button class="pri" data-a="month" data-k="${c}">Preparar ${mName(c)}</button></div></section>`:'';
function mes(){
  const t=today(),c=calc(st,view,t),w=c.weeks.find(x=>x.now)||(c.ended?null:c.weeks[0]),future=view+'-01'>t,nx=addMonth(t.slice(0,7),1);
  const left=w?Math.round((dt(w.end)-dt(future?w.start:t))/864e5)+1:0,sorted=[...c.mv].sort((a,b)=>b.date.localeCompare(a.date)||b.upd-a.upd);
  const card=(l,v,pct,txt)=>`<div class="hero"><p>${l}</p><p class="big ${v<0?'bad':''}">${eur(v)}</p>${pct===null?'':`<div class="bar"><i style="width:${Math.min(100,Math.max(0,pct))}%"></i></div>`}<p><small>${txt}</small></p></div>`;
  const hero=w?card(future?`Semana del ${dShort(w.start)}`:'Esta semana',w.left,w.budget?w.spent/w.budget*100:w.spent?100:0,w.left<0?'Lo que falta sale de extras':`${eur(Math.floor(w.left/left))} al día · ${left===1?'último día':`quedan ${left} días`}`):card('Ahorrado en el mes',c.saved,null,'Mes terminado');
  const unpaid=sum(c.m.fixed.filter(f=>!f.paid&&!f.year),f=>due(f,view));
  return `<h1 class="sr">Inicio</h1><div class="top row">${monthSel(true)}${nowBtn()}<button id="syn" class="syn" data-a="syn"></button></div>${needMonth(t.slice(0,7))}${renewCard()}${weekCard()}${sumCard()}
  ${t.slice(8)>='20'&&!st.months[nx]?`<button class="sav row" style="margin:0 0 12px" data-a="month" data-k="${nx}"><span>Preparar ${mName(nx)}</span><span aria-hidden="true">→</span></button>`:''}
  <div class="heros">${hero}${card('Extras',c.extraLeft,c.extraBase>0?(c.extraSpent+c.over)/c.extraBase*100:100,c.extraLeft<0?(c.ended?'La diferencia salió de ahorros':'Si el mes acaba así, saldrá de ahorros'):c.over?`${eur(c.over)} han cubierto semanas`:`de ${eur(c.extraBase)}`)}</div>
  <button class="sav row" data-a="tab" data-t="aho"><span>Ahorros</span><b>${eur(totalSaved(st,t))}</b></button>
  ${c.ended?`<button class="sav row" data-a="sum" data-k="${view}"><span>Ver el resumen de ${mon(view)}</span><span aria-hidden="true">→</span></button>`:view===t.slice(0,7)?'<button class="sav row" data-a="afford"><span>¿Me lo puedo permitir?</span><span aria-hidden="true">→</span></button>':''}
  <section class="more" style="gap:6px"><div class="row"><h2>Últimos movimientos</h2>${sorted.length>3?'<button class="txt" data-a="tab" data-t="mov">Ver todos</button>':''}</div><div>${sorted.slice(0,3).map(x=>moveLi(x)).join('')||'<p class="mut">Pulsa «Añadir» para apuntar el primero.</p>'}</div></section>
  <section class="more sems" style="gap:6px"><div class="row"><h2>Semanas</h2><small class="mut">${eur(sum(c.weeks,x=>x.spent))} gastados</small></div><div class="wks">${c.weeks.map((w,i)=>weekSec(c,w,i)).join('')}</div></section>
  <div class="more">${sec('fx','Gastos fijos',`<small class="mut">${!c.m.fixed.length?'Ninguno':unpaid?eur(unpaid)+' por pagar':'Todo pagado'}</small>`,(c.m.fixed.length?'<p class="mut"><small>Marca los que ya te han cobrado. Toca uno para cambiarlo.</small></p>':'')+fixedList(c.m.fixed)+`<div class="btns" style="margin-top:12px"><button data-a="newfix">Nuevo gasto fijo</button></div>`)}
  ${sec('more','Más opciones','',`<div class="btns"><button data-a="edit">Cambiar reparto del mes</button>${downloads?'<button data-a="file" data-f="xlsx">Descargar Excel</button><button data-a="file" data-f="pdf">Descargar PDF</button>':''}</div>`)}</div>`;
}
// Gastos fijos del mes, separados por tipo.
function fixedList(l){
  const row=f=>{const wait=!due(f,view),n=[wait?`Ya estaba pagado. Se descuenta desde ${mName(f.from)}`:'',f.year?wait?eur(f.year)+' '+everyTxt(every(f)):yearTxt(f):'',f.end?(n=>n<=1?'Última cuota':`Quedan ${n} cuotas · termina en ${mName(f.end)}`)(monthsTo(view,f.end)+1):'',f.date?`${f.sub?'Se renueva':'Se paga'} el ${dt(renewal(f,today())).toLocaleDateString('es-ES',{day:'numeric',month:'long'})}`:f.sub?'Sin fecha de cobro. Tócala para ponerla y recibir avisos':''].filter(Boolean);
    return `<div class="li row fxr ${f.paid&&!wait?'done':''}"><label class="ckl"><input type="checkbox" aria-label="${esc(f.name)}: pagado" ${wait?'checked disabled':`data-paid="${esc(f.id)}" ${f.paid?'checked':''}`}></label><button class="mv row" data-a="editfx" data-id="${esc(f.id)}"><p class="g">${esc(f.name)}${n.map(t=>`<br><small class="mut">${t}</small>`).join('')}</p><b class="${wait?'mut':'bad'}">${wait?'':'−'}${eur(due(f,view))}</b></button></div>${renewal(f,today())?`<a class="cl" href="${esc(calLink(f,today(),eur(f.year||f.amount)))}" target="_blank" rel="noopener noreferrer">Crear aviso en Google Calendar<span class="sr"> para ${esc(f.name)}</span></a>`:''}`};
  const g=[['Fijos',l.filter(f=>!f.sub&&!f.end)],['Suscripciones',l.filter(f=>f.sub)],['A plazos',l.filter(f=>f.end)]].filter(x=>x[1].length);
  return g.map(([t,a])=>(g.length>1||a[0].sub||a[0].end?`<p class="grp row"><span>${t}</span><small class="mut">${eur(sum(a,f=>f.amount))} al mes</small></p>`:'')+a.map(row).join('')).join('');
}
const seenRen=()=>{try{return JSON.parse(localStorage.getItem('orbit-seen'))||{}}catch(e){return{}}};
function renewCard(){
  const s=seenRen(),l=upcoming(st,today()).filter(r=>s[r.f.id]!==r.on);
  return l.map(r=>`<div class="ren row"><p><strong>${esc(r.f.name)}</strong> ${r.f.sub?'se renueva':'se paga'} ${r.days===0?'hoy':r.days===1?'mañana':`en ${r.days} días`}<br><small class="mut">${cap(dt(r.on).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}))} · ${eur(r.f.year||r.f.amount)}</small></p><button data-a="seen" data-id="${esc(r.f.id)}" data-on="${r.on}">Vale</button></div>`).join('');
}
// Estado de un gasto de cada varios meses en el mes que se está viendo.
function yearTxt(f){const r=reserve(st,f.id,view);return `${eur(f.year)} ${everyTxt(every(f))} · `+(f.paid?'Pagado este mes'+(f.year>r.before?`, faltaban ${eur(f.year-r.before)}`:''):r.kept>=f.year?'Ya lo tienes todo apartado':`Llevas ${eur(r.kept)} apartados`)}
const weekOf=d=>weeksOf(d.slice(0,7)).find(w=>w.start<=d&&d<=w.end).start;
// Desplegables de semana y categoría: solo lo que hay en el mes. Se quitan solos si dejan de tener sentido.
function movPick(){
  const m=st.moves.filter(x=>!x.del&&x.date.startsWith(view)),ws=weeksOf(view),cs=[...new Set(m.filter(x=>x.type!=='ingreso').map(catOf))].sort((a,b)=>(a===NOCAT)-(b===NOCAT)||a.localeCompare(b,'es'));
  if(!ws.some(w=>w.start===fWeek))fWeek='';if(filt==='ingreso'||!cs.includes(fCat))fCat='';
  return `<div class="f2 fsel"><label for="fweek">Semana<select id="fweek" class="${fWeek?'on':''}"><option value="">Todas</option>${ws.map((w,i)=>`<option value="${w.start}" ${w.start===fWeek?'selected':''}>${i+1} · del ${+w.start.slice(8)} al ${+w.end.slice(8)}</option>`).join('')}</select></label><label for="fcat">Categoría<select id="fcat" class="${fCat?'on':''}" ${filt==='ingreso'||!cs.length?'disabled':''}><option value="">Todas</option>${cs.map(c=>`<option value="${esc(c)}" ${c===fCat?'selected':''}>${esc(c)}</option>`).join('')}</select></label></div>${fWeek||fCat?'<button class="txt" data-a="nofilt">Quitar semana y categoría</button>':''}`;
}
function movList(){
  const flatTxt=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),f=flatTxt(q.trim()),t=today(),a=st.moves.filter(x=>!x.del&&x.date.startsWith(view)&&inFilt(x)&&(!fWeek||weekOf(x.date)===fWeek)&&(!fCat||x.type!=='ingreso'&&catOf(x)===fCat)&&flatTxt(x.note+' '+(x.cat||'')+' '+TYPES[x.type]).includes(f)).sort((a,b)=>b.date.localeCompare(a.date)||b.upd-a.upd);
  const spent=l=>sum(l,x=>x.type==='ingreso'?0:x.amount),got=l=>sum(l,x=>x.type==='ingreso'?x.amount:0);
  return `<div class="sumr"><div><small>Gastado</small><b class="${spent(a)?'bad':''}">${spent(a)?'−':''}${eur(spent(a))}</b></div><div><small>Ingresado</small><b class="${got(a)?'good':''}">${got(a)?'+':''}${eur(got(a))}</b></div></div>`+
  (weeksOf(view).map((w,i)=>({w,i,l:a.filter(x=>w.start<=x.date&&x.date<=w.end)})).filter(g=>g.l.length).reverse().map(({w,i,l})=>`<section class="dg"><div class="row wh"><h2>${weekName(w,i)}</h2>${spent(l)?`<b class="bad">−${eur(spent(l))}</b>`:''}</div>${[...new Set(l.map(x=>x.date))].map(d=>`<div class="dy"><h3>${cap(dt(d).toLocaleDateString('es-ES',{weekday:'long',day:'numeric'}))}${d===t?' · hoy':''}</h3>${l.filter(x=>x.date===d).map(x=>moveLi(x,true)).join('')}</div>`).join('')}</section>`).join('')||`<p class="mut" style="margin-top:20px">${q||fWeek||fCat||filt!=='todos'?'No hay movimientos con este filtro.':'Aún no hay movimientos este mes.'}</p>`);
}
const mov=()=>`<h1 class="sr">Historial</h1><div class="top row">${monthSel()}${nowBtn()}</div><div class="filt" role="group" aria-label="Filtrar">${Object.entries(FILT).map(([k,[n,p]])=>`<button data-a="filt" data-f="${k}" aria-pressed="${k===filt}">${ic(p)}${n}</button>`).join('')}</div><input id="q" type="search" aria-label="Buscar" value="${esc(q)}" placeholder="Buscar">${movPick()}<div id="list">${movList()}</div>`;
function potEdit(p){
  const f=(id,l,v,ph,m)=>`<label for="${id}">${l}<input id="${id}" autocomplete="off" ${m?'inputmode="decimal"':'maxlength="80"'} placeholder="${ph}" value="${esc(v)}"></label>`;
  return `<form id="potform" class="pot">${f('pn','Nombre',p?p.name:'','Emergencias')}${f('pw','¿Para qué es? (opcional)',p?p.why:'','Imprevistos y averías')}<div class="f2">${f('pa',p?'Meter dinero':'¿Cuánto metes?','','0,00',1)}${p?f('ps','Sacar dinero','','0,00',1):f('pg','Objetivo (opcional)','','0,00',1)}</div>${p?f('pg','Objetivo (opcional)',plain(p.goal),'0,00',1):''}
  <label for="pb">¿Para cuándo? (opcional)<select id="pb"><option value="">Sin fecha</option>${[...new Set([...(p?.by?[p.by]:[]),...Array.from({length:60},(_,i)=>addMonth(today().slice(0,7),i))])].sort().map(k=>`<option value="${k}" ${p?.by===k?'selected':''}>${cap(mName(k))}</option>`).join('')}</select></label>
  <small class="mut">Tienes ${eur(unassigned(st,today()))} sin asignar.</small><p class="bad" id="perr" role="alert"></p><div class="btns"><button class="pri">Guardar</button><button type="button" data-a="potcancel">Cancelar</button>${p?`<button type="button" class="bad" data-a="potdel" data-id="${esc(p.id)}">Quitar</button>`:''}</div></form>`;
}
// Consejo de un objetivo con fecha. Solo informa: no cambia ni bloquea nada.
function advice(p,r){
  const al=n=>`${eur(n)} al mes`,has=r.real?`sueles ahorrar ${al(r.cap)}`:`tu ahorro fijo es de ${al(r.cap)}`,when=mName(p.by),use=r.use?` (contando ${eur(r.use)} que tienes sin asignar)`:'';
  const [t,m]={
   late:['La fecha ya ha pasado',`Te faltan ${eur(r.rem)}. Puedes ponerle otra fecha cuando quieras.`],
   covered:['Ya lo puedes completar',`Tienes ${eur(r.use)} sin asignar, suficiente para llegar al objetivo.`],
   now:['Queda muy poco tiempo',`Te faltan ${eur(r.left)}${use}. Dependerá de lo que te sobre hasta entonces; si no llegas, basta con mover la fecha.`],
   easy:['Vas sobrado',`Necesitas ${al(r.need)}${use} y ${has}.${r.spare>=500?` Podrías gastar unos ${al(r.spare)} más y seguirías llegando.`:''}`],
   ok:['Es realista',`Necesitas ${al(r.need)}${use} y ${has}. Vas bien, aunque con poco margen.`],
   short:[r.hard?'Será difícil para esa fecha':'Vas un poco justo',`Necesitas ${al(r.need)}${use} y ${r.cap?has:'ahora mismo no te queda ahorro para él'}. Para llegar en ${when} tendrías que guardar ${eur(r.more)} más al mes, unos ${eur(r.week)} menos de gasto por semana.${r.eta?` A tu ritmo llegarías en ${mName(r.eta)}.`:''}`]
  }[r.state];
  return `<p class="tip"><small><strong>${t}.</strong> ${m}</small></p>`;
}
const tipsOn=()=>localStorage.getItem('orbit-tips')!=='0';
function potsView(){
  const u=unassigned(st,today()),plans=tipsOn()?goalPlans(st,today()):{};
  if(!st.pots.length&&potForm!=='new')return `<button class="sav row" data-a="potnew"><span>Separar por objetivos</span><span aria-hidden="true">+</span></button>`;
  return `<section class="pots"><div class="row"><h2>Objetivos</h2>${potForm==='new'?'':'<button data-a="potnew">Nuevo</button>'}</div>
  ${u<0?`<p class="note bad">Has repartido ${eur(-u)} más de lo que tienes ahorrado. Saca dinero de alguna parte.</p>`:''}
  <div class="grid">${st.pots.map(p=>{if(potForm===p.id)return potEdit(p);const b=potBal(st,p);return`<div class="pot"><div class="row"><p><strong>${esc(p.name)}</strong>${p.why?`<br><small class="mut">${esc(p.why)}</small>`:''}</p><b>${eur(b)}</b></div>${p.goal?`<div class="bar"><i style="width:${Math.max(0,Math.min(100,b/p.goal*100))}%"></i></div><small class="mut">${b>=p.goal?'Objetivo conseguido':`Faltan ${eur(p.goal-b)} para llegar a ${eur(p.goal)}`}${p.by?` · ${cap(mName(p.by))}`:''}</small>`:''}${plans[p.id]?advice(p,plans[p.id]):''}<div><button data-a="potedit" data-id="${esc(p.id)}">Editar</button></div></div>`}).join('')}
  ${potForm==='new'?potEdit(null):''}<div class="pot"><div class="row"><p><strong>Sin asignar</strong><br><small class="mut">Lo que aún no has repartido</small></p><b class="${u<0?'bad':''}">${eur(u)}</b></div></div></div></section>`;
}
function aho(){
  const t=today(),line=(a,b,n,c)=>`<div class="li row"><p>${a}${n?`<br><small class="mut">${n}</small>`:''}</p><b class="${c||''}">${b}</b></div>`;
  const one=(k,i)=>{const c=calc(st,k,t),ins=c.mv.filter(x=>x.type==='ingreso'&&x.to==='ahorro'),outs=c.mv.filter(x=>x.type==='ahorro');
    return sec('a'+k,cap(mName(k)),`<b>${eur(c.saved)}</b>`,`<div class="blk">${c.kept===c.m.saving?line('<b>Ahorro fijo</b>',eur(c.m.saving),'Apartado de la nómina'):line('<b>Ahorro fijo</b>','—',`Se sumarán ${eur(c.m.saving)} el día 1`)}</div>
    <div class="blk"><p class="grp">Lo que sobró cada semana</p>
    ${c.weeks.map((w,i)=>w.closed||w.now?line(weekName(w,i),w.closed&&w.ok?eur(Math.max(w.left,0)):'—',weekState(w)):'').join('')||'<p class="mut">El mes aún no ha empezado.</p>'}
    ${line('<b>Total de las semanas</b>',eur(c.fromWeeks)).replace('li row','li row sumw')}</div>
    <div class="blk"><p class="grp">Fondo de extras</p>
    ${c.ended?line(c.extraLeft<0?'Faltó dinero y salió de ahorros':'Sobrante del mes',eur(c.extraLeft),'',c.extraLeft<0?'bad':''):line('Sobrante del mes','—',c.extraLeft<0?`Se sabrá al acabar el mes. Ahora faltan ${eur(-c.extraLeft)}`:`Se sumará al acabar el mes. Ahora quedan ${eur(c.extraLeft)}`)}</div>
    ${ins.length?'<div class="blk"><p class="grp">Ingresos directos a ahorros</p>'+ins.map(x=>line(esc(x.note||'Ingreso'),'+'+eur(x.amount),dShort(x.date),'good')).join('')+'</div>':''}
    ${outs.length?'<div class="blk"><p class="grp">Gastado de ahorros</p>'+outs.map(x=>line(esc(x.note||'Gasto'),'−'+eur(x.amount),dShort(x.date)+(potName(x.pot)?' · '+esc(potName(x.pot)):''),'bad')).join('')+'</div>':''}`,!i)};
  return `<div class="row top"><h1>Ahorros</h1></div><div class="hero"><p>Tienes ahorrado</p><p class="big">${eur(totalSaved(st,t))}</p>${st.initial?`<p><small>${eur(st.initial)} ya los tenías al empezar</small></p>`:''}</div>${potsView()}<h2 class="more" style="margin-bottom:10px">Mes a mes</h2><div class="wks">${keys().reverse().map(one).join('')}</div>`;
}
// ---- Gráficas ----
let span='semanas',chSel={},cmpA=null,cmpB=null;
const nf0=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',maximumFractionDigits:0,useGrouping:'always'});
function ticks(lo,hi){ // escala con cifras redondas
  if(hi-lo<300)hi=lo+300;const raw=(hi-lo)/3,p=10**Math.floor(Math.log10(raw)),s=Math.max(100,[1,2,5,10].map(x=>x*p).find(x=>x>=raw)),a=Math.floor(lo/s)*s,o=[];
  for(let v=a;v<hi+s;v+=s){o.push(v);if(v>=hi)break}return o;
}
// items: {l etiqueta, v valor, ref marca opcional, t texto al señalarlo}
function chart(id,title,items,line,legend){
  const n=items.length,vs=items.flatMap(x=>x.ref===undefined?[x.v]:[x.v,x.ref]),tk=ticks(line?Math.min(...vs):Math.min(0,...vs),line?Math.max(...vs):Math.max(0,...vs)),lo=tk[0],hi=tk.at(-1),y=v=>(v-lo)/(hi-lo)*100,sel=chSel[id]??n-1,ev=Math.ceil(n/6);
  return `<section class="ch" data-ch="${id}"><h2>${title}</h2><p class="rd" aria-live="polite">${items[sel].t}</p>
  <div class="plot">${tk.map(v=>`<i class="gl ${v===0?'z':''}" style="bottom:${y(v)}%"><small>${nf0.format(v/100)}</small></i>`).join('')}<div class="cols2">
  ${line&&n>1?`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${items.map((x,i)=>`${(i+.5)/n*100},${100-y(x.v)}`).join(' ')}"/></svg>`:''}
  ${items.map((x,i)=>`<button data-a="pt" data-i="${i}" data-t="${esc(x.t)}" aria-pressed="${i===sel}" aria-label="${esc(x.t)}">${line?`<i class="dot" style="bottom:${y(x.v)}%"></i>`:`<i class="br ${x.v<0?'neg':''}" style="bottom:${y(Math.min(0,x.v))}%;height:${Math.abs(x.v)/(hi-lo)*100}%"></i>`}${x.ref===undefined?'':`<i class="rf" style="bottom:${y(x.ref)}%"></i>`}<em>${(n-1-i)%ev?'':x.l}</em></button>`).join('')}</div></div>${legend||''}</section>`;
}
function pick(b){const s=b.closest('.ch');chSel[s.dataset.ch]=+b.dataset.i;s.querySelectorAll('.cols2 button').forEach(x=>x.setAttribute('aria-pressed',x===b));s.querySelector('.rd').textContent=b.dataset.t}
document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'){const b=e.target.closest?.('.cols2 button');if(b&&b.getAttribute('aria-pressed')!=='true')pick(b)}});
function compare(ks,t){
  if(!ks.includes(cmpA))cmpA=ks.at(-1);if(cmpB===cmpA||cmpB&&!ks.includes(cmpB))cmpB=null;if(cmpB===null)cmpB=ks[ks.indexOf(cmpA)-1]||ks.filter(k=>k!==cmpA).at(-1)||'';
  const now=t.slice(0,7),part=cmpA===now||cmpB===now,day=part?+t.slice(8):31,A=byCat(st,cmpA,day),B=cmpB?byCat(st,cmpB,day):{},tot=o=>sum(Object.values(o),x=>x),ta=tot(A),tb=tot(B),d=ta-tb;
  const names=[...new Set([...Object.keys(A),...Object.keys(B)])].sort((a,b)=>(A[b]||0)-(A[a]||0)||(B[b]||0)-(B[a]||0)),max=Math.max(1,...Object.values(A),...Object.values(B));
  const opt=(s,skip)=>ks.filter(k=>k!==skip).reverse().map(k=>`<option value="${k}" ${k===s?'selected':''}>${cap(mName(k))}</option>`).join('');
  const sv=cmpB&&!part?calc(st,cmpA,t).saved-calc(st,cmpB,t).saved:null;
  return `<section class="cmp"><h2>En qué gastas</h2><div class="f2"><label for="cmpa">Mes<select id="cmpa">${opt(cmpA)}</select></label>${cmpB?`<label for="cmpb">Comparado con<select id="cmpb">${opt(cmpB,cmpA)}</select></label>`:''}</div>
  <p>${ta?`Has gastado <strong>${eur(ta)}</strong>`:'No hay gastos apuntados'}${cmpB?d?`, ${eur(Math.abs(d))} ${d>0?'más':'menos'} que en ${mName(cmpB)}`:', lo mismo en los dos meses':''}.${sv?` Ahorraste ${eur(Math.abs(sv))} ${sv>0?'más':'menos'}.`:''}${part&&cmpB?` <span class="mut">Cuenta hasta el día ${day} en los dos meses.</span>`:''}</p>
  ${cmpB&&names.length?`<p class="lg"><i class="a"></i>${cap(mName(cmpA))}<i class="b"></i>${cap(mName(cmpB))}</p>`:''}
  <div>${names.map(c=>`<div class="ct"><div class="row"><span>${esc(c)}</span><span><b>${eur(A[c]||0)}</b>${cmpB?` <small class="mut">${dt(cmpB).toLocaleDateString('es-ES',{month:'short'}).replace('.','')} ${eur(B[c]||0)}</small>`:''}</span></div><i class="a" style="width:${(A[c]||0)/max*100}%"></i>${cmpB?`<i class="b" style="width:${(B[c]||0)/max*100}%"></i>`:''}</div>`).join('')}</div>
  <small class="mut">Suma lo que pagas con tu dinero semanal, los extras y los ahorros. Los gastos fijos van aparte, en Inicio.</small></section>`;
}
function weekTip(w,b,goal){
  if(!w||w.days<21||!b||!tipsOn())return'';const d=w.avg-b,m=Math.round(Math.abs(d)*52/12);
  return `<p class="tip"><small>${d>b*.05?`<strong>Te pasas de media ${eur(d)} por semana.</strong> Puedes recortar un poco o darte más dinero semanal, si el fondo de extras lo permite.`:d<-b*.2&&goal?`<strong>Vas con margen.</strong> Te sobran unos ${eur(-d)} por semana. Si los guardas, te ayudarán a llegar a «${esc(goal)}».`:d<-b*.2?`<strong>Vas con margen.</strong> Te sobran unos ${eur(-d)} por semana. Podrías subir el ahorro fijo hasta ${eur(m)} al mes, o gastar algo más sin problema.`:'<strong>Tu dinero semanal encaja con lo que gastas.</strong> No hace falta tocar nada.'}</small></p>`;
}
function gra(){
  const t=today(),ks=keys().filter(k=>k+'-01'<=t);if(!ks.length)return '<h1>Gráficas</h1><p class="mut" style="margin-top:16px">Aquí verás tu evolución cuando empiece el primer mes que has preparado.</p>';
  const wk=span==='semanas',a=periods(st,t,span,12),w=weekAvg(st,t),bud=st.months[ks.at(-1)].weekly,mo=k=>dt(k).toLocaleDateString('es-ES',{month:'short'}).replace('.','');
  const nm=p=>wk?p.start===p.end?dShort(p.start):`${dShort(p.start)} a ${dShort(p.end)}`:cap(mName(p.k)),lb=p=>wk?dShort(p.start).replace('.',''):mo(p.k),rd=p=>p.open?wk?'Esta semana':'Este mes':nm(p);
  const table=`<details data-k="gt" ${opened.gt?'open':''}><summary class="row"><span>Ver los datos en tabla</span></summary><div class="tb"><table><thead><tr><th>${wk?'Semana':'Mes'}</th><th>Gastado</th><th>${wk?'Sobró':'Ahorrado'}</th><th>Total ahorrado</th></tr></thead><tbody>${[...a].reverse().map(p=>`<tr><th>${nm(p)}</th><td>${eur(p.spent)}</td><td>${eur(wk?p.left:p.saved)}</td><td>${eur(p.total)}</td></tr>`).join('')}</tbody></table></div></details>`;
  return `<div class="row top"><h1>Gráficas</h1></div><div class="seg to" role="group" aria-label="Agrupar por">${['semanas','meses'].map(s=>`<button data-a="span" data-s="${s}" aria-pressed="${s===span}">Por ${s}</button>`).join('')}</div>
  ${chart('tot','Total ahorrado',a.map(p=>({l:lb(p),v:p.total,t:`${rd(p)}: ${eur(p.total)}`})),true)}
  ${wk?'':chart('sav','Ahorrado cada mes',a.map(p=>({l:lb(p),v:p.saved,t:`${rd(p)}: ${eur(p.saved)}`})))}
  ${chart('sp',wk?'Gastado cada semana':'Gastado cada mes',a.map(p=>({l:lb(p),v:p.spent,...(wk?{ref:p.budget}:{}),t:`${rd(p)}: ${eur(p.spent)}${wk?` de ${eur(p.budget)}`:''}`})),false,wk?'<p class="lg"><i class="a"></i>Gastado<i class="r"></i>Dinero de esa semana</p>':'')}
  ${wk?`<div class="sumr"><div><small>Gastas de media</small><b>${w?eur(w.avg):'—'}</b><small class="mut">por semana</small></div><div><small>Te das</small><b>${eur(bud)}</b><small class="mut">por semana</small></div></div>${weekTip(w,bud,(p=>st.pots.find(x=>p[x.id]?.state==='short')?.name)(goalPlans(st,t)))}`:''}
  <div class="more">${table}</div>${compare(ks,t)}`;
}
const aju=()=>`<div class="row top"><h1>Ajustes</h1></div><div class="cols" style="margin-top:0"><section><h2>Aspecto</h2><fieldset class="seg t3" aria-label="Tema">${[['light','Claro'],['dark','Oscuro'],['auto','Automático']].map(([k,v])=>`<label><input type="radio" name="theme" value="${k}" ${theme.choice===k?'checked':''}><span>${v}</span></label>`).join('')}</fieldset><p class="mut"><small>«Automático» usa el tema de tu móvil o PC. Se elige en cada dispositivo.</small></p></section><section><h2>Google Drive</h2>${!drive.ready?'<p>Falta el ID de cliente de Google en el archivo config.js. Hasta entonces, los datos se guardan solo en este dispositivo.</p>':drive.on?`<p>Conectado<span id="synm">${drive.email?' con '+esc(drive.email):''}</span>. Tus datos están en el archivo <strong>orbit-datos.json</strong> de tu Drive.</p><p class="mut" id="synn" role="status"></p><div class="btns"><button data-a="syn">Sincronizar ahora</button><button data-a="goff">Desconectar</button></div>`:'<p>Conéctalo para ver lo mismo en el PC y en el móvil. Orbitra solo podrá ver el archivo que ella misma cree.</p><button class="pri" data-a="glogin">Conectar con Google Drive</button>'}</section><section><h2>Copia de seguridad</h2>${downloads?'<button class="pri" data-a="exp">Descargar copia</button>':''}<label for="imp">Restaurar una copia<input type="file" id="imp" accept=".json,application/json"></label>${pending?`<div class="note"><p>La copia tiene ${Object.keys(pending.months).length} meses y ${pending.moves.filter(x=>!x.del).length} movimientos. Sustituirá todo lo que hay ahora.</p><div class="row"><button data-a="impno">Cancelar</button><button class="pri" data-a="impyes">Sustituir</button></div></div>`:''}</section>
 <section><h2>Consejos</h2><label class="chk"><input type="checkbox" id="tips" ${tipsOn()?'checked':''}><p>Mostrar consejos en los objetivos y en Gráficas</p></label><p class="mut"><small>Son orientativos y no cambian nada de tus datos.</small></p></section>
 <section><h2>Ahorros que ya tenías</h2><p class="mut"><small>Lo que tenías guardado antes de usar Orbitra. Se pone una sola vez: lo que ahorras cada mes se suma solo.</small></p><form id="ini"><label for="inival">Importe al empezar<input id="inival" inputmode="decimal" value="${esc(plain(st.initial))}" placeholder="0,00"></label><p class="bad" id="err" role="alert"></p><button>Guardar</button></form>
 <h2 style="margin-top:16px">Borrar todo</h2><p class="mut">Elimina los meses y movimientos${drive.on?' de este dispositivo y también de tu Drive':' de este dispositivo'}.</p><button data-a="wipe" class="bad">Borrar todos los datos</button><p class="mut" style="margin-top:16px"><small>Orbitra es una app personal para llevar tus gastos y ahorros. No es un banco, no pide contraseñas ni datos de tarjetas. <a href="privacidad.html">Privacidad</a> · <a href="condiciones.html">Condiciones</a></small></p></section></div>`;
function render(){
  const old=shown===tab+view+!!st.draft?heroes():null;
  pickView();const wz=!!st.draft||!view;if(!view&&!st.draft)st.draft={step:0,key:null,...fill(null,null)};
  $('#nav').hidden=wz&&tab!=='aju';
  const tb=(k,v,p)=>`<button data-a="tab" data-t="${k}" ${k===tab?'aria-current="page"':''}>${ic(p)}${v}</button>`;
  $('#nav .wrap').innerHTML=tb('mes','Inicio','<path d="M4 11l8-7 8 7v9H4z"/>')+tb('mov','Historial','<path d="M5 6h14M5 12h14M5 18h9"/>')+(view?`<button class="add" data-a="new">${ic('<path d="M12 5v14M5 12h14"/>')}<span>Añadir</span></button>`:'')+tb('aho','Ahorros','<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>')+tb('gra','Gráficas','<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>')+tb('aju','Ajustes','<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/>');
  app.innerHTML=(canSave?'':'<p class="note bad" role="alert" style="margin-bottom:16px">Este dispositivo no está guardando los datos. Lo que apuntes se perderá al cerrar.</p>')+(wz&&!pending?wizard():pending?aju():{mes,mov,aho,gra,aju}[tab]());
  live();showState();shown=tab+view+!!st.draft;if(old)settle(old);
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,d=st.draft;
  if(a==='tab'){const go=tab!==b.dataset.t;tab=b.dataset.t;wkEdit=false;potForm=null;render();scrollTo(0,0);if(go)appear(app)}
  else if(a==='afford')affordSheet();
  else if(a==='affadd'){const {n,src}=b.dataset;shut();openSheet(null);$('#amt').value=plain(+n);$(`[name=src][value=${src}]`).checked=true;syncSheet();$('#note').focus()}
  else if(a==='sum')sumSheet(b.dataset.k);
  else if(a==='sumno'){sumSeen(b.dataset.k);render()}
  else if(a==='sumok')applyProposal(b.dataset.k);
  else if(a==='wkno'||a==='wkback'){wkEdit=a==='wkno';render();$('#real')?.focus()}
  else if(a==='wkok'){stars(e.clientX||innerWidth/2,e.clientY||innerHeight/2);confirmWeek(toConfirm(st,today())[0])}
  else if(a==='potnew'||a==='potedit'||a==='potcancel'){potForm=a==='potnew'?'new':a==='potedit'?b.dataset.id:null;render();$('#pn')?.focus()}
  else if(a==='potdel'){const old=st.pots;st.pots=old.filter(p=>p.id!==b.dataset.id);potForm=null;save();render();toast('Quitado. Su dinero está sin asignar',()=>{st.pots=old})}
  else if(a==='new')openSheet(null);
  else if(a==='editmv')openSheet(st.moves.find(x=>x.id===b.dataset.id));
  else if(a==='newday')openSheet(null,b.dataset.d);
  else if(a==='day'){const k=b.dataset.k,dd=b.dataset.d;daySel[k]=dd;render();$(`.cal [data-k="${k}"][data-d="${dd}"]`)?.focus({preventScroll:true})}
  else if(a==='filt'){filt=b.dataset.f;render();$(`.filt [data-f="${filt}"]`).focus({preventScroll:true})}
  else if(a==='cat'){setCat(cat===b.dataset.c?'':b.dataset.c,true);if(cat==='+')$('#catn').focus()}
  else if(a==='sug'){const h=habits(st,today()).find(h=>h.note===b.dataset.n);$('#note').value=h.note;setCat(h.cat,false);$(`[name=src][value=${h.type}]`).checked=true;syncSheet();if(!$('#amt').value)$('#amt').focus()}
  else if(a==='span'){span=b.dataset.s;chSel={};render();$(`[data-s="${span}"]`).focus({preventScroll:true})}
  else if(a==='pt')pick(b);
  else if(a==='nofilt'){fWeek=fCat='';render();$('#fweek').focus({preventScroll:true})}
  else if(a==='seen'){const s=seenRen();s[b.dataset.id]=b.dataset.on;try{localStorage.setItem('orbit-seen',JSON.stringify(s))}catch(x){}render()}
  else if(a==='newfix')openSheet(null,null,true);
  else if(a==='editfx')openSheet(null,null,st.months[view].fixed.find(f=>f.id===b.dataset.id));
  else if(a==='delfx')dropFixed();
  else if(a==='now'){view=today().slice(0,7);render();scrollTo(0,0)}
  else if(a==='shut')shut();
  else if(a==='glogin')drive.login();
  else if(a==='goff'){drive.off();render();toast('Desconectado. Los datos siguen aquí y en tu Drive')}
  else if(a==='syn'){if(!drive.on){tab='aju';render();scrollTo(0,0)}else if(drive.state==='auth')drive.login();else drive.sync()}
  else if(a==='edit')startWizard(view);
  else if(a==='month'){shut();if(!st.draft)startWizard(null);choose(b.dataset.k);scrollTo(0,0)}
  else if(a==='next'){const s=d.step;next();if(st.draft?.step!==s)appear(app.firstElementChild)}
  else if(a==='back'){d.step--;save();render();appear(app.firstElementChild)}
  else if(a==='cancel'){st.draft=null;save();render()}
  else if(a==='addfix'){d.fixed.push({id:uid(),name:'',amount:'',paid:false});save();render();$('#fn'+(d.fixed.length-1)).focus()}
  else if(a==='delfix'){d.fixed.splice(+b.dataset.i,1);save();render()}
  else if(a==='del'){const m=st.moves.find(x=>x.id===b.dataset.id);shut();m.del=true;m.upd=Date.now();save();render();toast('Movimiento borrado',()=>{m.del=false;m.upd=Date.now()})}
  else if(a==='wipe'&&!b.dataset.sure){b.dataset.sure=1;b.textContent='Sí, borrar todo';toast('Se borrará todo'+(drive.on?', también en Drive':'')+'. Pulsa otra vez para confirmarlo.')}
  else if(a==='wipe'){const old=st;st={v:1,initial:0,months:{},moves:[],pots:[],draft:null};view=null;tab='mes';save();render();toast('Datos borrados',()=>{st=old})}
  else if(a==='impno'){pending=null;render()}
  else if(a==='impyes'){st=pending;pending=null;view=null;tab='mes';save();render();toast('Copia restaurada')}
  else if(a==='file'){const f=b.dataset.f,h=cap(mName(view)),t=monthTables(st,view,today());
    try{await downloads.save({filename:`gastos-${view}.${f}`,data:f==='xlsx'?toXlsx(t,h):toPdf(t,h,eur)})}catch(x){if(x?.code!=='declined')toast(x?.code==='host_unavailable'?'Desde aquí no se puede descargar. Prueba en el navegador o en el PC.':'No se ha podido descargar. Inténtalo otra vez.')}}
  else if(a==='exp'){try{await downloads.save({filename:'orbitra-copia-'+today()+'.json',data:JSON.stringify({...st,draft:null},null,1)})}catch(x){toast('No se ha descargado la copia')}}
});
function addFixed(){
  const n=parseMoney($('#amt').value),name=$('#note').value.trim(),bad=m=>{$('#err').textContent=m};
  if(!n)return bad('Escribe un importe. Ejemplo: 23,50');if(!name)return bad('Escribe el concepto para reconocerlo.');
  const m=st.months[view],fk=$('[name=fk]:checked').value,loan=fk==='loan',cu=cuotas($('#fleft').value);if(loan&&!cu)return bad('Escribe cuántas cuotas quedan.');
  const skip=!loan&&$('#fskip').checked,later=keys().find(k=>k>view),i=m.fixed.findIndex(f=>f.id===editFx),old=m.fixed[i];if(editFx&&!old)return bad('Este gasto ya no está. Cierra y vuelve a abrir la lista.');if(skip&&later&&!old)return bad(`Ya tienes preparado ${mName(later)}. Cambia a ese mes y añádelo allí, sin marcar la casilla.`);
  const ev=loan?1:+$('#per').value,year=ev>1,f={id:old?old.id:uid(),name,amount:monthPart(n,ev),paid:!!old&&!skip&&old.paid,...perData(n,ev),...fixedExtra({sub:fk==='sub',year,date:$('#fdate').value,end:loan?addMonth(view,cu-1):''})};if(skip)f.from=old?.from>view&&old.date===f.date&&!old.year===!year?old.from:startFrom(f,view,today());
  const kept=old?.year&&!year?reserve(st,old.id,addMonth(view,-1)).kept:0;if(old)m.fixed[i]=f;else m.fixed.push(f);m.upd=Date.now();opened.fx=true;
  shut();save();render();if(kept)return offerKept([{name:old.name,amount:kept}]);
  glow(`[data-a=editfx][data-id="${f.id}"]`);if(old)return toast('Cambio guardado',()=>{m.fixed=m.fixed.map(x=>x===f?old:x);m.upd=Date.now()});
  toast(skip?`Añadido. Se descuenta desde ${mName(f.from)}`:year?`Añadido: apartas ${eur(f.amount)} al mes`:'Gasto fijo añadido: '+eur(n),()=>{m.fixed=m.fixed.filter(x=>x!==f);m.upd=Date.now()});
}
function dropFixed(){
  const m=st.months[view],all=m.fixed,f=all.find(x=>x.id===editFx);shut();if(!f)return;const kept=f.year?reserve(st,f.id,addMonth(view,-1)).kept:0;
  m.fixed=all.filter(x=>x!==f);m.upd=Date.now();save();render();
  if(kept)offerKept([{name:f.name,amount:kept}]);else toast('Quitado: '+f.name,()=>{m.fixed=all;m.upd=Date.now()});
}
function confirmWeek(w,adj){
  if(!w)return;const m=st.months[w.k];let x;m.ok=[...(m.ok||[]),w.start];m.upd=Date.now();
  if(adj)st.moves.push(x={id:uid(),date:w.end,type:'semana',amount:adj,note:'Ajuste: gastos sin apuntar',upd:Date.now(),del:false});
  wkEdit=false;save();render();toast('Pasado a ahorros: '+eur(w.left-(adj||0)),()=>{m.ok=m.ok.filter(s=>s!==w.start);m.upd=Date.now();if(x){x.del=true;x.upd=Date.now()}});
}
function choose(k){const ks=keys(),src=st.months[k]||st.months[ks.filter(x=>x<k).at(-1)||ks.at(-1)];if(st.draft.key!==k)Object.assign(st.draft,src||st.draft.key===null?fill(k,src):{});st.draft.key=k;st.draft.step=1;save();render()}
document.addEventListener('click',e=>{const D=e.target.closest('summary')?.parentElement;if(!D?.dataset.k)return;if(D.name)document.querySelectorAll(`details[name="${D.name}"]`).forEach(x=>opened[x.dataset.k]=false);opened[D.dataset.k]=!D.open;if(!D.open)requestAnimationFrame(()=>[...D.children].slice(1).forEach(appear))});
// Se cierra solo si se pulsa y se suelta fuera: ni en el borde interior ni al arrastrar para seleccionar texto.
let downOut=false;const outside=e=>{const r=$('#sheet').getBoundingClientRect();return e.target.id==='sheet'&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};
$('#sheet').addEventListener('pointerdown',e=>{downOut=outside(e)});
$('#sheet').addEventListener('click',e=>{if(downOut&&outside(e))shut();downOut=false});
$('#sheet').addEventListener('close',()=>{editId=editFx=null});
document.addEventListener('input',e=>{const t=e.target,d=st.draft;
  if(t.dataset.d){d[t.dataset.d]=t.value.trim();save();live()}
  else if(t.dataset.f){d.fixed[+t.dataset.f][t.dataset.p]=t.dataset.p==='amount'?t.value.trim():t.value;if(t.dataset.p==='date')delete d.fixed[+t.dataset.f].from;save();live()}
  else if(t.id==='note'&&$('#cats')){drawSugs();const h=!catOwn&&habits(st,today()).find(h=>h.note.toLowerCase()===t.value.trim().toLowerCase());if(h&&h.cat)setCat(h.cat,false)}
  else if(t.id==='afa')drawAfford();
  else if((t.id==='amt'||t.id==='fleft')&&$('#per'))fixHint();
  else if(t.id==='q'){q=t.value;$('#list').innerHTML=movList()}
});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.name==='kind'||t.name==='src'||t.id==='per'||t.name==='fk'||t.id==='fskip'||t.id==='fdate')syncSheet();
  else if(t.name==='theme')theme.set(t.value);
  else if(t.id==='fweek'||t.id==='fcat'){if(t.id==='fweek')fWeek=t.value;else fCat=t.value;render();$('#'+t.id).focus({preventScroll:true})}
  else if(t.id==='tips'){try{localStorage.setItem('orbit-tips',t.checked?'1':'0')}catch(x){}}
  else if(t.id==='cmpa'){cmpA=t.value;cmpB=null;render()}
  else if(t.id==='cmpb'){cmpB=t.value;render()}
  else if(t.id==='view'){if(t.value==='+')return startWizard(null);view=t.value;render()}
  else if(t.id==='other'&&t.value)choose(t.value);
  else if(t.dataset.per){const i=+t.dataset.per,f=st.draft.fixed[i];f.per=t.value;$('#fe'+i).innerHTML=perExtra(f,i);save();live()}
  else if(t.dataset.skip){const f=st.draft.fixed[+t.dataset.skip];f.skip=t.checked;delete f.from;save();live()}
  else if(t.dataset.paid){const m=st.months[view],f=m.fixed.find(f=>f.id===t.dataset.paid);f.paid=t.checked;m.upd=Date.now();save();render();const ck=$(`[data-paid="${CSS.escape(f.id)}"]`);ck?.focus({preventScroll:true});fx(ck,[{transform:'scale(1)'},{transform:'scale(1.25)'},{transform:'scale(1)'}],240);
    const gap=f.year&&f.paid?f.year-reserve(st,f.id,view).before:0;if(gap>0)toast(`Tenías ${eur(f.year-gap)} apartados. Apunta los ${eur(gap)} que faltan como gasto de Extras o de Ahorros.`)}
  else if(t.id==='imp'&&t.files[0]){try{const o=JSON.parse(await t.files[0].text());pending=['orbit','growallet'].includes(o.app)?unflat(readRec(JSON.stringify(o))):clean(o);render()}catch(x){toast('Ese archivo no es una copia válida de esta aplicación')}}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&st.draft&&e.target.matches('.wz input:not([type=file])')){e.preventDefault();next()}});
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='aff')return document.activeElement.blur(); // recoge el teclado y deja ver la respuesta
  const err=m=>{$('#err').textContent=m};
  if(e.target.id==='add'&&$('[name=kind]:checked').value==='fijo')return addFixed();
  if(e.target.id==='add'){const n=parseMoney($('#amt').value),date=$('#date').value;
    if(!n)return err('Escribe un importe. Ejemplo: 23,50');if(!date)return err('Elige la fecha.');if(!st.months[date.slice(0,7)])return err(`Para apuntar algo en ${mName(date.slice(0,7))}, prepara antes ese mes.`);
    const old=st.moves.find(x=>x.id===editId),type=$('[name=kind]:checked').value==='ingreso'?'ingreso':$('[name=src]:checked').value,to=$('[name=to]:checked')?.value;if(type==='ingreso'&&!to)return err('Elige si el ingreso va al fondo de extras o a los ahorros.');
    let ct=type==='ingreso'?'':cat;if(ct==='+'){ct=$('#catn').value.trim();if(!ct)return err('Escribe el nombre de la categoría o elige otra.');ct=sameCat(st,ct)}
    const pid=type==='ahorro'&&st.pots.length?$('#pot').value:'-',pt=st.pots.find(p=>p.id===pid);
    if(!pid)return err('Elige de qué parte de tus ahorros sale.');const has=pt?potBal(st,pt)+(old?.pot===pt.id?old.amount:0):0;if(pt&&n>has)return err('En «'+pt.name+'» solo hay '+eur(has)+'.');
    const m={id:old?old.id:uid(),date,type,...(type==='ingreso'?{to}:pt?{pot:pt.id}:{}),...(ct?{cat:ct}:{}),amount:n,note:$('#note').value.trim(),upd:Date.now(),del:false};
    if(old)st.moves[st.moves.indexOf(old)]=m;else st.moves.push(m);
    shut();view=date.slice(0,7);save();render();toast(old?'Cambio guardado':`Apuntado: ${eur(n)}${date===today()?'':' · '+dShort(date)}`,()=>{if(old)st.moves[st.moves.indexOf(m)]={...old,upd:Date.now()};else{m.del=true;m.upd=Date.now()}});glow(`[data-a=editmv][data-id="${m.id}"]`)}
  if(e.target.id==='wkform'){const w=toConfirm(st,today())[0],s=$('#real').value.trim(),n=parseMoney(s),bad=m=>{$('#wkerr').textContent=m};
    if(n===null)return bad('Escribe un importe. Si no sobró nada, pon 0.');if(n>w.left)return bad('Es más de lo que calcula la app. Revisa si hay algún gasto apuntado de más.');
    confirmWeek(w,w.left-n)}
  if(e.target.id==='potform'){const p=st.pots.find(p=>p.id===potForm),g=i=>{const v=$(i)?.value.trim();return v?parseMoney(v):0},name=$('#pn').value.trim(),add=g('#pa'),out=g('#ps'),goal=g('#pg'),bad=m=>{$('#perr').textContent=m},free=Math.max(0,unassigned(st,today()));
    if(!name)return bad('Ponle un nombre.');if([add,out,goal].includes(null))return bad('Revisa los importes. Ejemplo: 1.250,50');
    if(add&&out)return bad('Elige meter o sacar, no las dos cosas a la vez.');
    if(add>free)return bad('Solo tienes '+eur(free)+' sin asignar.');if(p&&out>potBal(st,p))return bad('Aquí solo hay '+eur(potBal(st,p))+'.');
    const by=$('#pb').value;if(by&&!goal)return bad('Para ponerle fecha, escribe también el objetivo.');
    const v={name,why:$('#pw').value.trim(),goal,by,upd:Date.now()};
    if(p)Object.assign(p,v,{amount:p.amount+add-out});else st.pots.push({id:uid(),amount:add,...v});
    potForm=null;save();render();toast('Guardado')}
  if(e.target.id==='ini'){const s=$('#inival').value.trim(),n=s?parseMoney(s):0;if(n===null)return err('Revisa el importe.');st.initial=n;save();toast('Guardado')}
});
// La fecha sale del reloj del dispositivo; se revisa al volver a la app y cada minuto.
function checkDay(){if(document.hidden||day===today())return;if(st.draft||$('#sheet').open||document.activeElement?.matches('input,select'))return;const was=day.slice(0,7);day=today();if(view===was&&st.months[day.slice(0,7)])view=day.slice(0,7);for(const k in opened)if(k[0]==='w')delete opened[k];render()}
document.addEventListener('visibilitychange',checkDay);setInterval(checkDay,6e4);
downloads={async save({filename,data}){
  const T={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf',json:'application/json'},f=new File([data],filename,{type:T[filename.split('.').pop()]});
  if(/iPad|iPhone|iPod/.test(navigator.userAgent)&&navigator.canShare?.({files:[f]}))try{return await navigator.share({files:[f]})}catch(e){if(e.name==='AbortError')throw {code:'declined'}}
  const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),6e4);
}};
try{const u=JSON.parse(sessionStorage.getItem('orbit-ui'));if(u){if(['mes','mov','aho','gra','aju'].includes(u.tab))tab=u.tab;view=u.view;sessionStorage.removeItem('orbit-ui')}}catch(e){}
const quick=new URLSearchParams(location.search).get('nuevo')==='gasto';if(quick)history.replaceState(null,'',location.pathname+location.hash);
const msg=drive.back();
render();if(quick&&!st.draft){const c=today().slice(0,7);if(st.months[c]){view=c;tab='mes';render();openSheet(null)}else toast('Prepara primero '+mName(c)+' para apuntar gastos.')}
if(msg)toast(msg);
drive.sync();
navigator.storage?.persist?.();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
}
