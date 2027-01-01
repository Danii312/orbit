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
// Mes entero o por semanas: cómo se llama su dinero en cada sitio.
const wholeAt=d=>isWhole(st.months[monthOf(st,d||'')]),typeName=x=>x.type==='semana'&&wholeAt(x.date)?'Dinero del mes':TYPES[x.type];
let st={v:1,initial:0,months:{},moves:[],pots:[],skip:{},acc:{},draft:null},canSave=true,tab='mes',view=null,pending=null,q='',wkEdit=false,potForm=null,downloads=null,timer,day=today();
const okAmt=n=>Number.isSafeInteger(n)&&n>=0;
function clean(o){
  if(!o||o.v!==1||typeof o.months!=='object'||!o.months||!Array.isArray(o.moves)||!okAmt(o.initial))throw 0;
  const months={};
  for(const [k,m] of Object.entries(o.months)){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)||![m.salary,m.saving,m.weekly].every(okAmt)||!Array.isArray(m.fixed)||!m.fixed.every(f=>okAmt(f.amount)&&okAmt(f.year||0))||m.whole!=null&&!okAmt(m.whole))throw 0;
    months[k]={salary:m.salary,saving:m.saving,weekly:m.weekly,...(m.whole!=null?{whole:m.whole}:{}),...(/^\d{4}-\d\d-\d\d$/.test(m.early)?{early:m.early}:{}),...(m.carry===0||m.carry===1?{carry:m.carry}:{}),upd:+m.upd||0,ok:Array.isArray(m.ok)?m.ok.map(String):[],fixed:m.fixed.map(f=>({id:String(f.id),name:String(f.name),amount:f.amount,paid:!!f.paid,...(f.year?{year:f.year,...(Number.isInteger(f.every)&&f.every>1&&f.every<12?{every:f.every}:{})}:{}),...(/^\d{4}-(0[1-9]|1[0-2])$/.test(f.from)?{from:f.from}:{}),...fixedExtra({sub:f.sub,year:f.year,date:/^\d{4}-\d\d-\d\d$/.test(f.date)?f.date:'',end:/^\d{4}-(0[1-9]|1[0-2])$/.test(f.end)?f.end:''})}))};
  }
  const moves=o.moves.map(x=>{if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||!TYPES[x.type]||!okAmt(x.amount))throw 0;return{id:String(x.id),date:x.date,type:x.type,amount:x.amount,note:String(x.note||''),...(x.type==='ingreso'?{to:x.to==='ahorro'?'ahorro':'extra'}:x.type==='ahorro'&&x.pot?{pot:String(x.pot)}:{}),...(x.type!=='ingreso'&&x.cat?{cat:String(x.cat)}:{}),...(x.bank?{bank:String(x.bank)}:{}),...(x.type!=='ingreso'&&okAmt(x.owed||0)&&okAmt(x.back||0)?owedOf({owed:x.owed,back:x.back,who:x.who&&String(x.who)}):{}),upd:+x.upd||0,del:!!x.del}});
  const pots=(Array.isArray(o.pots)?o.pots:[]).map(p=>{if(!okAmt(p.amount)||!okAmt(p.goal||0))throw 0;return{id:String(p.id),name:String(p.name),why:String(p.why||''),amount:p.amount,goal:p.goal||0,...(/^\d{4}-(0[1-9]|1[0-2])$/.test(p.by)?{by:p.by}:{}),upd:+p.upd||0}});
  return {v:1,initial:o.initial,months,moves,pots,skip:Object.fromEntries(Object.keys(o.skip||{}).filter(k=>/^\w+$/.test(k)).map(k=>[k,1])),acc:Object.fromEntries(Object.entries(o.acc||{}).filter(([k,v])=>['g','a','n'].includes(v))),draft:null};
}
let rec={},late=false;
function loadLocal(){
  try{const r=localStorage.getItem(KEY);if(!r)return;const o=JSON.parse(r);rec=readRec(JSON.stringify(o.data));const d=o.draft;st=unflat(rec);st.draft=d||null;canSave=true}catch(e){canSave=false}
}
loadLocal();try{localStorage.removeItem('orbit-seen')}catch(e){}
function store(){try{localStorage.setItem(KEY,JSON.stringify({data:JSON.parse(recText(rec)),draft:st.draft}));canSave=true}catch(e){canSave=false}}
function save(){const ch=stamp(rec,st,Date.now());store();if(ch){const t=$('#toast');if(t.querySelector('button'))t.hidden=true;drive.changed()}} // un cambio nuevo deja sin efecto el «Deshacer» anterior
const busy=()=>bank.busy||!!st.draft&&st.draft.step>0||$('#sheet').open||!!document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),select');
// Llegan cambios de otro dispositivo
function applyRec(n){
  const d=st.draft,had=keys().length;rec={...n};st=unflat(rec);st.draft=d&&!had&&keys().length?null:d;store();
  linkBank();$('#toast').hidden=true;if(busy()){late=true;return}render();
}
setInterval(()=>{if(late&&!busy()){late=false;render()}},1500);
addEventListener('storage',e=>{if(e.key==='orbit-bank'){bank.fresh();const f=$('#bkform');if(f&&bank.on&&+f.dataset.s<2){shut();render()}else if(f&&bank.S.key&&+f.dataset.s!==bkStep())connectSheet();else if(!busy())render()}if(e.key===KEY){loadLocal();$('#toast').hidden=true;if(busy())late=true;else render()}});
const STATE={ok:'Guardado en Drive',busy:'Sincronizando…',pending:'Pendiente de subir',offline:'Sin conexión',auth:'Reconectar con Google',bad:'Archivo de Drive ilegible',api:'Falta activar Drive API'};
function showState(){drawBell();const cs=$('#calst');if(cs)cs.textContent=calState();const b=$('#syn');if(b){b.textContent=STATE[drive.state]||'';b.dataset.s=drive.state;b.hidden=!drive.on}const n=$('#synn');if(n)n.textContent=STATE[drive.state]||'';const m=$('#synm');if(m&&drive.email)m.textContent=' con '+drive.email}
function chooseData(){return new Promise(ok=>{const D=$('#sheet');D.innerHTML=`<div style="display:grid;gap:12px"><h2 id="shh">Hay datos en los dos sitios</h2><p>Este dispositivo tiene datos y tu Drive también. ¿Qué quieres hacer?</p><button class="pri" data-c="drive">Usar los de Drive</button><button data-c="join">Juntar los dos</button><button class="txt" data-c="">Cancelar la conexión</button><small class="mut">«Usar los de Drive» sustituye lo que hay en este dispositivo.</small></div>`;
  let done=false;const end=v=>{if(done)return;done=true;D.removeEventListener('close',onx);if(D.open)D.close();D.innerHTML='';ok(v)},onx=()=>end('');D.addEventListener('close',onx);D.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>end(b.dataset.c));D.showModal()})}
const drive=createDrive({rec:()=>rec,apply:applyRec,busy,status:()=>showState(),choose:chooseData,events:()=>calEvents(st,today(),eur),cal:()=>st.cal||'',setCal:id=>{if(id)st.cal=id;else delete st.cal;save()},leave:()=>{try{sessionStorage.setItem('orbit-ui',JSON.stringify({tab,view,conf:$('#conf').open}))}catch(e){}}});
const bank=createBank({today,role:c=>role(c),changed:()=>{if($('#bankl')){if(!document.activeElement?.closest('#sheet select'))drawBank()}else if(!busy())render()}});
function toast(msg,undo,label='Deshacer',ms=6000){const t=$('#toast');t.innerHTML=`<span>${esc(msg)}</span>${undo?`<button>${label}</button>`:'<span></span>'}`;t.hidden=false;if(undo)t.querySelector('button').onclick=()=>{undo();save();t.hidden=true;render()};clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,ms)}
const cur=()=>monthOf(st,today()); // mes en curso, que puede haber empezado antes del día 1
const keys=()=>Object.keys(st.months).sort();
function pickView(){const c=cur(),ks=keys();if(!st.months[view])view=st.months[c]?c:ks.find(k=>k>c)||ks.at(-1)||null}

// ---- Asistente del mes ----
function startWizard(k){
  const ks=keys(),src=st.months[k]||st.months[ks.filter(x=>x<k).at(-1)||ks.at(-1)];
  st.draft={step:k?1:0,key:k||null,...fill(k,src)};save();render();
}
function fill(k,src){const same=k&&st.months[k];return{salary:src?plain(src.salary):'',saving:src?plain(src.saving):'',mode:isWhole(src)?'mes':'sem',weekly:src&&!isWhole(src)?plain(src.weekly):'',whole:isWhole(src)?plain(src.whole):'',initial:plain(st.initial),done:src&&k?src.fixed.filter(f=>f.end&&f.end<k).map(f=>({name:f.name,amount:f.amount,end:f.end})):[],fixed:src?src.fixed.filter(f=>!k||!f.end||f.end>=k).map(f=>({id:f.id,name:f.name,amount:plain(f.year||f.amount),per:f.end?'loan':(f.sub?'s':'')+perKey(every(f)),date:f.date||'',left:f.end&&k?String(monthsTo(k,f.end)+1):'',...(k&&f.from>k?{skip:true,from:f.from}:{}),paid:same?f.paid:false})):[{id:uid(),name:'',amount:'',paid:false}]}}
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
// Dinero del día a día que reparte el asistente: el del mes entero o la suma de sus semanas.
const daily=d=>d.mode==='mes'?val(d.whole):d.key?sum(weeksIn(st,d.key),w=>Math.round(val(d.weekly)*w.days/7)):0;
const owed=d=>d.key?owes(st,d.key):0; // lo que faltó el mes anterior, si se eligió descontarlo de este
function rest(d){return val(d.salary)-sum(d.fixed,part)-val(d.saving)-daily(d)-owed(d)}
// Primera vez: qué es y qué se puede conectar. Todo es opcional.
// La conexión con el banco aún falla con algunos bancos: etiqueta corta y aviso completo.
const beta='<b class="beta">En pruebas</b>',trial=()=>`<div class="trial" role="note">${ic('<path d="M12 4l9 16H3zM12 10v4.500M12 17.200v.1"/>')}<p><strong>En pruebas</strong>Puede que tu banco todavía no se deje enlazar. Orbitra funciona igual sin conectarlo.</p></div>`;
function welcome(){
  const row=(i,t,x,at,done)=>`<div class="wl row">${badge(i)}<p class="g"><strong>${t}</strong><br><small class="mut">${x}</small></p>${done?'<span class="good wd">Listo</span>':`<button ${at} aria-label="Conectar ${t}">Conectar</button>`}</div>`;
  return `<div class="wz"><h1>Te damos la bienvenida a Orbitra</h1><p class="mut">Reparte tu nómina, apunta tus gastos y mira cómo crecen tus ahorros.</p>
  <button class="pri" data-a="begin">Empezar</button><button data-a="tour">Ver cómo funciona en un minuto</button>
  <div class="wls"><h2>Conecta lo que quieras</h2><p class="mut"><small>Todo es opcional. Si no conectas nada, tus datos se quedan solo en este dispositivo. Puedes cambiarlo cuando quieras en Ajustes, el engranaje de arriba.</small></p>
  ${drive.ready?row('cloud','Google Drive','Copia en tu nube y en todos tus dispositivos.','data-a="glogin"',drive.on)+row('cal','Google Calendar','Avisos antes de cada pago.','data-a="gcal"',drive.cal):''}${row('bank','Mi banco',bank.on?'Tu saldo y tus movimientos.':beta+' Tu saldo y tus movimientos, si tu banco lo permite.','data-a="bkset"',bank.on)}</div>${drive.on?'<p class="mut" id="synn" role="status"></p>':''}
  <label>¿Tienes una copia? Restáurala<input type="file" id="imp" accept=".json,application/json"></label><p class="mut"><small>Orbitra es una app personal para llevar tus gastos y ahorros. No es un banco, no mueve dinero y no pide contraseñas. <a href="privacidad.html">Privacidad</a> · <a href="condiciones.html">Condiciones</a></small></p></div>`;
}
function wizard(){
  const d=st.draft,c=today().slice(0,7),n=addMonth(c,1),late=+today().slice(8)>=20,first=!keys().length;if(first&&!d.step&&!d.go)return welcome();
  const field=(id,label,v)=>`<label for="${id}">${label}<input class="huge" id="${id}" data-d="${id}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(v)}"></label>`;
  const S=[
   ()=>`<h1>¿Qué mes preparamos?</h1><p class="mut">Hoy es ${dt(today()).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})}.</p>
    <div class="pick">${[[c,'El mes en el que estamos'],[n,'El mes en el que vamos a entrar']].map(([k,t])=>`<button data-a="month" data-k="${k}" class="${k===(late&&!st.months[n]?n:c)?'on':''}">${cap(mName(k))}<small>${t}${st.months[k]?' · ya preparado, puedes cambiarlo':''}</small></button>`).join('')}</div>
    <label for="other">Otro mes<select id="other"><option value="">Elegir…</option>${[-6,-5,-4,-3,-2,-1,2,3,4,5,6].map(i=>addMonth(c,i)).map(k=>`<option value="${k}">${cap(mName(k))}</option>`).join('')}</select></label>`,
   ()=>`<h1>¿Cuánto has cobrado?</h1><p class="mut">La nómina neta que usarás en ${mName(d.key)}.</p>${field('salary','Nómina',d.salary)}`,
   ()=>`<h1>Gastos fijos</h1><p class="mut">Alquiler, facturas, suscripciones y todo lo que pagas sí o sí. Si se paga cada varios meses o al año, pon el importe completo. Si es un préstamo, elige «A plazos» y se quitará solo.</p>${(d.done||[]).length?`<p class="tip"><small>${d.done.map(f=>`<strong>${esc(f.name)}</strong> terminó en ${mName(f.end)}. Tienes ${eur(f.amount)} más al mes.`).join('<br>')}</small></p>`:''}<div class="pick" id="fixed">${d.fixed.map((f,i)=>`<div class="fx"><input id="fn${i}" data-f="${i}" data-p="name" aria-label="Concepto" placeholder="Concepto" value="${esc(f.name)}"><input id="fa${i}" data-f="${i}" data-p="amount" aria-label="Importe" inputmode="decimal" placeholder="0,00" value="${esc(f.amount)}"><select data-per="${i}" aria-label="Tipo de gasto">${perOpts(f)}</select><button data-a="delfix" data-i="${i}" aria-label="Quitar gasto fijo">✕</button><div class="fe" id="fe${i}">${perExtra(f,i)}</div><small class="mut" id="fp${i}" hidden></small></div>`).join('')}</div><button data-a="addfix">Añadir otro gasto fijo</button>`,
   ()=>`<h1>Ahorro fijo</h1><p class="mut">Se aparta el primer día, antes de gastar nada.</p>${field('saving','Ahorro de este mes',d.saving)}${first?`<label for="initial">¿Cuánto tienes ya ahorrado? (opcional)<input id="initial" data-d="initial" inputmode="decimal" placeholder="0,00" value="${esc(d.initial)}"></label>`:''}`,
   ()=>{const mes=d.mode==='mes',m=st.months[d.key],sw=m&&isWhole(m)!==mes&&(m.ok.length||st.moves.some(x=>!x.del&&x.type==='semana'&&monthOf(st,x.date)===d.key));return`<h1>Dinero para el día a día</h1><p class="mut">Para lo de casi todas las semanas: comida, gasolina, salir el finde.</p>
    <fieldset class="seg to"><legend>¿Cómo quieres llevarlo?</legend>${[['sem','Por semanas'],['mes','Mes entero']].map(([k,v])=>`<label><input type="radio" name="mode" value="${k}" ${mes===(k==='mes')?'checked':''}><span>${v}</span></label>`).join('')}</fieldset>
    <p class="mut"><small>${mes?'Una sola cantidad para todo el mes. Tienes más libertad, pero te toca vigilar que llegue al final.':'<strong>Recomendado.</strong> Una cantidad de lunes a domingo. Repartirlo en partes pequeñas suele ayudar a gastar menos.'}</small></p>
    ${mes?field('whole','Para todo el mes',d.whole):field('weekly','Para cada semana',d.weekly)}${sw?`<p class="tip"><small>Los gastos que ya has apuntado se conservan. ${mes?'Lo que sobró en semanas ya terminadas vuelve al dinero del mes.':'Se colocan en su semana, y tendrás que confirmar lo que sobró en las que ya han terminado.'}</small></p>`:''}<div id="wk"></div>`},
   ()=>{const r=rest(d),w=daily(d),mes=d.mode==='mes';return`<h1>Así queda ${mName(d.key)}</h1><div>${[['Nómina',val(d.salary),'good'],['Gastos fijos',sum(d.fixed,part),'bad'],['Ahorro fijo',val(d.saving),''],...(owed(d)?[[`Lo que faltó en ${mon(addMonth(d.key,-1))}`,owed(d),'bad']]:[]),[mes?'Dinero para el mes':'Dinero para las semanas',w,''],['Fondo de extras',r,r<0?'bad':'']].map(([a,b,c],i)=>`<div class="li row"><p>${a}${i?` <span class="mut">· ${Math.round(b/val(d.salary)*100)} %</span>`:''}</p><b class="${c}">${c==='bad'&&b>0?'−':''}${eur(b)}</b></div>`).join('')}</div><p class="tip"><small>El fondo de extras es para lo que no pasa cada semana y para los imprevistos. ${mes?'También cubre lo que te pases del dinero del mes':'También cubre las semanas en las que te pases'}, así que conviene no dejarlo muy bajo.</small></p>`}
  ];
  return `<div class="wz"><div class="steps" role="img" aria-label="Paso ${d.step+1} de 6">${S.map((_,i)=>`<i class="${i<=d.step?'on':''}"></i>`).join('')}</div>
   ${S[d.step]()}${d.step>1?'<div class="left" id="left"></div>':''}<p class="bad" id="err" role="alert"></p>
   <div class="row">${d.step?'<button data-a="back">Atrás</button>':'<span></span>'}${d.step?`<button class="pri" data-a="next">${d.step===5?'Guardar el mes':'Continuar'}</button>`:''}</div>
   ${keys().length?'<button class="txt" data-a="cancel">Cancelar</button>':''}</div>`;
}
function live(){
  const d=st.draft;if(!d)return;const l=$('#left'),w=$('#wk');
  if(l){const r=rest(d);l.innerHTML=`<p>${r<0?'Has repartido más de lo que cobras. Te faltan':d.step===5?'Fondo para gastos extraordinarios':'Te queda por repartir'}</p><b>${eur(Math.abs(r))}</b>`}
  if(d.step===2)d.fixed.forEach((f,i)=>{const p=$('#fp'+i);if(p){p.hidden=!isYear(f)&&f.per!=='loan'&&!skips(f);p.textContent=skips(f)?`Se descuenta desde ${mName(draftFrom(f,d.key))}.`:f.per==='loan'?loanTxt(cuotas(f.left),d.key):partTxt(val(f.amount),evOf(f))}});
  if(w&&d.mode==='mes'){const n=val(d.whole);w.innerHTML=n?`<p class="note">Son unos ${eur(Math.floor(n/lastDay(d.key)))} al día, o ${eur(perWeek(n,d.key))} por semana.</p>`:''}
  else if(w)w.innerHTML=`<p class="note">Las semanas que el mes corta reciben su parte proporcional por días:</p>`+weeksIn(st,d.key).map(x=>`<div class="li row"><p>${dShort(x.start)} a ${dShort(x.end)} <span class="mut">· ${x.days} ${x.days===1?'día':'días'}</span></p><b>${eur(Math.round(val(d.weekly)*x.days/7))}</b></div>`).join('');
}
function next(){
  const d=st.draft,err=m=>{$('#err').textContent=m},good=s=>s===''||parseMoney(s)!==null,bad='Revisa el importe. Ejemplo: 1.250,50';
  if(d.step===1&&!parseMoney(d.salary))return err('Escribe cuánto has cobrado. Ejemplo: 1.250,50');
  if(d.step===2&&d.fixed.some(f=>!good(f.amount)||(f.name.trim()&&!val(f.amount))))return err('Hay un gasto fijo sin un importe válido.');
  if(d.step===2&&d.fixed.some(f=>f.per==='loan'&&val(f.amount)&&!cuotas(f.left)))return err('Escribe cuántas cuotas quedan en los gastos a plazos.');
  if(d.step===3&&(!good(d.saving)||!good(d.initial)))return err(bad);
  if(d.step===4&&!good(d.mode==='mes'?d.whole:d.weekly))return err(bad);
  if(d.step<5){d.step++;save();render();scrollTo(0,0);return}
  if(rest(d)+owed(d)<0)return err('No se puede guardar: baja el ahorro, el dinero del día a día o algún gasto fijo.');
  // Gastos anuales que ya no están: lo que se había apartado no debe perderse.
  const pk=st.months[d.key]?d.key:keys().filter(k=>k<d.key).at(-1),lost=pk?st.months[pk].fixed.filter(f=>f.year&&!d.fixed.some(x=>x.id===f.id&&isYear(x)&&val(x.amount))).map(f=>({name:f.name,amount:reserve(st,f.id,addMonth(d.key,-1)).kept})).filter(x=>x.amount>0):[];
  if(!keys().length)st.initial=val(d.initial);
  const mes=d.mode==='mes',was=st.months[d.key]; // al cambiar de forma de llevarlo, lo confirmado deja de valer
  st.months[d.key]={salary:val(d.salary),saving:val(d.saving),weekly:mes?perWeek(val(d.whole),d.key):val(d.weekly),...(mes?{whole:val(d.whole)}:{}),...(was?.early?{early:was.early}:{}),...(was?.carry!=null?{carry:was.carry}:{}),upd:Date.now(),ok:was&&isWhole(was)===mes?was.ok||[]:[],fixed:d.fixed.filter(f=>val(f.amount)).map(f=>({id:f.id,name:f.name.trim()||'Gasto fijo',amount:part({...f,skip:false}),paid:skips(f)?false:f.paid,...perData(val(f.amount),evOf(f)),...(skips(f)?{from:draftFrom(f,d.key)}:{}),...fixedExtra({sub:isSub(f),year:isYear(f),date:f.date,end:f.per==='loan'?addMonth(d.key,cuotas(f.left)-1):''})}))};
  view=d.key;st.draft=null;tab='mes';save();render();scrollTo(0,0);
  offerKept(lost);
}
// Lo apartado para un gasto anual que se quita: se ofrece pasarlo a ahorros.
function offerKept(lost){
  if(lost.length){const n=sum(lost,x=>x.amount),on=cur()===view?today():view+'-01';toast(`Tenías ${eur(n)} apartados para ${lost.map(x=>x.name).join(' y ')}.`,()=>{for(const x of lost)st.moves.push({id:uid(),date:on,type:'ingreso',to:'ahorro',amount:x.amount,note:'Apartado para '+x.name,upd:Date.now(),del:false})},'Pasar a ahorros',20000)}
}

// ---- Pantallas ----
const monthSel=()=>`<select id="view" aria-label="Mes">${keys().map(k=>`<option value="${k}" ${k===view?'selected':''}>${cap(mName(k))}</option>`).join('')}</select>`;
const mon=k=>dt(k).toLocaleDateString('es-ES',{month:'long'});
// ---- Efectos: cortos y discretos. No hay ninguno si el dispositivo pide menos movimiento. ----
const calm=matchMedia('(prefers-reduced-motion:reduce)'),fx=(el,frames,ms,o)=>{if(el&&!calm.matches)return el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.7,.3,1)',...o})};
const appear=el=>fx(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],220);
// Resalta un momento lo que se acaba de guardar.
const glow=s=>document.querySelectorAll(s).forEach(el=>fx(el,[{backgroundColor:'color-mix(in srgb,var(--acc) 28%,transparent)'},{backgroundColor:'transparent'}],1100,{easing:'ease-out'}));
// Unas pocas estrellas que salen de un punto al pasar dinero a ahorros.
function stars(x,y){
  if(calm.matches)return;
  for(let i=0;i<9;i++){const s=document.createElement('i'),a=(i+Math.random()*.6)/9*Math.PI*2,d=34+Math.random()*34;s.className='star';s.style.left=x+'px';s.style.top=y+'px';($('#sheet').open?$('#sheet'):document.body).append(s);
    fx(s,[{opacity:1,transform:'translate(-50%,-50%) scale(.3)'},{opacity:1,offset:.5},{opacity:0,transform:`translate(calc(-50% + ${Math.cos(a)*d}px),calc(-50% + ${Math.sin(a)*d}px)) scale(1) rotate(60deg)`}],750).onfinish=()=>s.remove()}
}
// Tras un cambio en la misma pantalla: las barras se deslizan y las cifras grandes dan un pequeño salto.
let shown='';const heroes=()=>[...app.querySelectorAll('.hero')].map(h=>[h.querySelector('.big')?.textContent,h.querySelector('.bar i')?.style.width]);
function settle(old){app.querySelectorAll('.hero').forEach((h,i)=>{const [t,w]=old[i]||[],b=h.querySelector('.big'),l=h.querySelector('.bar i');
  if(t&&b&&t!==b.textContent)fx(b,[{transform:'scale(1)'},{transform:'scale(1.045)'},{transform:'scale(1)'}],320);if(w&&l&&w!==l.style.width)fx(l,[{width:w},{width:l.style.width}],450)})}
// ---- ¿Me lo puedo permitir? ----
const FOR={semana:'Para lo de casi todas las semanas: comida, gasolina, salir el finde.',extra:'Para lo que no pasa cada semana y los imprevistos: ropa, un regalo, una avería.',ahorro:'Para compras grandes que ya tenías pensadas.'};
let affOwn=false; // la persona ha elegido cada cuánto lo compra
function affordSheet(){
  affOwn=false;const D=$('#sheet'),seg=(name,opts,sel)=>opts.map(([k,v])=>`<label><input type="radio" name="${name}" value="${k}" ${k===sel?'checked':''}><span>${v}</span></label>`).join('');
  D.innerHTML=`<form id="aff"><div class="row"><h2 id="shh">¿Me lo puedo permitir?</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="f2 affp"><label for="afa">¿Cuánto cuesta?<input class="huge" id="afa" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><label for="afc">¿De qué es?<select id="afc"><option value="">Elegir…</option>${[...CATS,...ownCats(st)].map(c=>`<option>${esc(c)}</option>`).join('')}</select></label></div>
  <fieldset class="seg to"><legend>¿Cada cuánto lo compras?</legend>${seg('aff',[['often','Casi cada semana'],['rare','De vez en cuando']],'rare')}</fieldset>
  <fieldset class="seg t3"><legend>¿Cuánta falta te hace?</legend>${seg('afn',[['need','Lo necesito'],['nice','Vendría bien'],['whim','Capricho']],'nice')}</fieldset>
  <div id="afr" aria-live="polite"></div></form>`;
  drawAfford();D.showModal();$('#afa').focus();
}
function drawAfford(){
  const n=val($('#afa').value),box=$('#afr'),freq=$('[name=aff]:checked').value;
  if(!n){box.innerHTML=`<p class="mut"><small><strong>${wholeAt(today())?'Dinero del mes':'Semana'}.</strong> ${FOR.semana}<br><strong>Extras.</strong> ${FOR.extra}</small></p>`;return}
  const r=advise(st,{price:n,cat:$('#afc').value,freq,need:$('[name=afn]:checked').value},today()),day=s=>dt(s).toLocaleDateString('es-ES',{day:'numeric',month:'long'}),dias=x=>x===1?'1 día':`${x} días`;
  const rest=r.left>1?`para los ${dias(r.left)} que quedan de mes`:'para lo que queda de hoy',each=r.days>1&&r.after>0?`, ${eur(Math.floor(r.after/r.days))} al día`:'',W=r.whole,wk=W?r.week?`Te quedan ${eur(r.week)} del dinero del mes.`:'Ya no te queda dinero del mes.':r.week?`Te quedan ${eur(r.week)} esta semana.`:'Ya no te queda dinero de esta semana.';
  const [t,m]={
   week:[r.lack?`Cabe en ${W?'el mes':'la semana'}, pero ya vas justo`:`Adelante, cabe en ${W?'el mes':'la semana'}`,`Te quedarían ${eur(r.after)} hasta el ${day(r.end)}${each}.`],
   weekTight:[r.level==='bad'?'Yo no lo haría ahora':'Cabe, pero justo',W?`Te quedarían ${eur(r.after)} ${rest}${each}. Para llegar tranquilo a fin de mes convendría guardar unos ${eur(r.rest)}.`:`Te quedarían ${eur(r.after)}. ${r.basic?`Hasta que acabe la semana sueles necesitar unos ${eur(r.rest)} para comida y transporte.`:`Es poco para ${r.days>1?`los ${dias(r.days)} que quedan`:'lo que queda de semana'}.`}`],
   split:['Sí, repartiéndolo',`${wk} ${r.week?`Pon esos ${eur(r.week)} y saca`:'Saca'} ${eur(r.over)} de extras, donde quedarían ${eur(r.after)} ${rest}.`],
   weekWait:[r.level==='bad'?'Yo esperaría':W?'Mejor el mes que viene':'Mejor en la semana que viene',`${wk} Los otros ${eur(r.over)} saldrían de extras${r.after<0?', y tampoco llegan':`, donde quedarían ${eur(r.after)} ${rest}`}. El ${day(r.next)} empiezas ${W?'mes':'semana'} con dinero nuevo.`],
   weekBig:[W?'Es más de lo que te das para todo el mes':'Es más de lo que te das por semana',`Cuesta ${eur(n)} y te das ${eur(r.weekly)}. ${r.after<0?'Con los extras tampoco llega.':`Tendrías que sacar ${eur(r.over)} de extras, donde quedarían ${eur(r.after)} ${rest}.`}`],
   extra:['Adelante, con extras',`Te quedarían ${eur(r.after)} ${rest}, con margen para un imprevisto.`],
   extraNeed:[r.level==='good'?'Sí, para eso están los extras':'Sí, aunque te deja con poco margen',`Te quedarían ${eur(r.after)} de extras ${rest}.`],
   extraWeek:['Sí, pero juntándolo todo',`Usarías todos los extras y ${eur(r.over)} ${W?'del dinero del mes':'de la semana'}. Te quedarían ${eur(r.after)} hasta el ${day(r.end)} y nada para imprevistos.`],
   extraWait:[r.level==='bad'?'Yo no lo haría ahora':'Puedes, pero yo esperaría',`Te quedarían ${eur(r.after)} de extras ${rest}. Si surge un imprevisto o te pasas ${W?'del dinero del mes':'una semana'}, irías muy justo. ${r.on?`Si llegas al ${day(r.on)} sin más gastos de extras, irás más tranquilo.`:`Mejor en ${mon(addMonth(cur(),1))}, con los extras nuevos.`}`],
   plan:['Mejor planéalo',`Tienes ${eur(r.extra)} en extras y no llega. Si apartas ${eur(r.slice||0)} al mes, lo tendrás en 3 meses sin quedarte sin margen.`],
   saved:['Solo tirando de ahorros',`No llega con el dinero de este mes. Al acabarlo saldrían ${eur(r.saved||0)} de lo que tienes ahorrado sin asignar.`],
   goals:['Tendrías que tocar tus objetivos',`Harían falta ${eur(r.saved||0)} de tus ahorros, y ${eur((r.saved||0)-r.free)} ya los tienes guardados para objetivos.`],
   none:['Ahora mismo no llega',`Te faltarían ${eur(r.miss||0)} aunque usaras los extras y todos tus ahorros.`]
  }[r.code];
  const why=[];if(r.lack)why.push(`Este mes ya te faltan ${eur(r.lack)} en extras. Lo que no gastes ahora ayuda a cubrirlos.`);
  if(r.bills.length)why.push(`He dejado aparte ${r.bills.map(b=>`${eur(b.short)} para ${esc(b.name)}, que se cobra el ${day(b.on)}`).join(' y ')}.`);
  if(r.catAvg!==undefined&&r.catAvg!==null&&(r.catAvg||r.catNow)){const c=esc(r.cat),sum2=r.catNow+n,big=sum2>r.catAvg*1.2,u=r.freq==='often'&&!W?['por semana','Esta semana']:['al mes','Este mes'];why.push(`En ${c} sueles gastar ${eur(r.catAvg)} ${u[0]}. ${u[1]} llevas ${eur(r.catNow)}; con esto serían ${eur(sum2)}, ${big?'más de lo normal':'dentro de lo normal'}.`)}
  if(W&&r.freq==='often'&&['week','weekTight'].includes(r.code)&&r.days>1)why.push(r.week>=r.fair?`Vas bien de ritmo: a estas alturas del mes tocaría tener unos ${eur(r.fair)} y tienes ${eur(r.week)}.`:`Vas algo por encima del ritmo: a estas alturas del mes tocaría tener unos ${eur(r.fair)} y tienes ${eur(r.week)}.`);
  if(r.freq==='rare'&&r.usual)why.push(`Sueles usar ${eur(r.usual)} de extras al mes.`);
  for(const g of r.goals)why.push(`<strong>${esc(g.name)}.</strong> ${g.to.months>0?`Para llegar en ${mName(g.by)} tendrías que guardar ${eur(g.to.need)} al mes${g.from.need?` en vez de ${eur(g.from.need)}`:''}.`:`Te faltarían ${eur(g.to.left)} y la fecha es este mes.`}`);
  if(!r.known)why.push('Todavía tengo pocos datos tuyos, así que tómalo como orientativo.');
  const s=r.sol,sol=[r.lack?'En la campanita tienes varias formas de cubrir lo que falta.':'',s.wait?`Si puede esperar, el ${day(s.wait)} empiezas con dinero nuevo para ${W?'el mes':'la semana'}.`:'',s.cap?`Busca una opción de hasta <strong>${eur(s.cap)}</strong>: con eso irías bien.`:'',s.cut?`Gasta unos <strong>${eur(s.cut.per)}</strong> menos ${s.cut.weeks===1?'la semana que queda':`en cada una de las ${s.cut.weeks} semanas que quedan`} de mes y ${r.code==='none'?'cubrirías lo que falta':'lo compensas'}.`:'',s.saving?`Por una vez, baja el ahorro fijo de este mes, que son <strong>${eur(s.saving)}</strong>. Está en Inicio, en el botón de los tres puntos, «Cambiar el reparto».`:'',s.split?`Si te dejan pagarlo en 3 veces, serían <strong>${eur(s.split)}</strong> al mes. Lo apuntas en Gastos fijos como «A plazos».`:''].filter(Boolean).slice(0,3);
  const li=(a,have)=>`<div class="li row"><p>${a}</p><b>${eur(have)}</b></div>`;
  box.innerHTML=`<div class="ver ${r.level}"><strong>${t}</strong><p>${m}</p></div>${why.map(x=>`<p class="tip"><small>${x}</small></p>`).join('')}${sol.length?`<div class="blk"><p class="grp">${r.need==='need'?'Formas de llevarlo mejor':'Si aun así lo quieres'}</p><ul>${sol.map(x=>`<li>${x}</li>`).join('')}</ul></div>`:''}<div class="blk"><p class="grp">Lo que tienes ahora</p>${li(W?'Dinero del mes':'Esta semana',r.week)}${li('Extras',r.extra)}${li(st.pots.length?'Ahorros sin asignar':'Ahorros',r.free)}</div>
  <div class="btns">${r.code==='plan'?`<button type="button" class="pri" data-a="affgoal" data-n="${n}">Crear un objetivo</button>`:''}<button type="button" data-a="affadd" data-n="${n}" data-src="${r.src}" data-c="${esc(r.cat)}">Apuntarlo como gasto</button></div><p class="mut"><small>Es solo un consejo. La decisión es tuya.</small></p>`;
}
// ---- Faltan extras: opciones para arreglarlo ----
function rescueSheet(){
  const r=rescue(st,today());if(!r)return;const D=$('#sheet'),pct=r.share===null?null:Math.ceil(r.share*100),o=[],W=wholeAt(today()),k=cur(),nm=mon(addMonth(k,1));
  o.push([`Descuéntalo de los extras de ${nm}`,carryTxt(k),`<button data-a="carry" data-k="${k}" data-v="1">Descontar de ${nm}</button>`]);
  if(pct!==null&&pct<=100)o.push([W?'Gasta un poco menos lo que queda de mes':'Gasta un poco menos estas semanas',`Te quedan ${eur(r.room)} ${W?'del dinero del mes':'en '+(r.weeks===1?'la semana que falta':`las ${r.weeks} semanas que faltan`)}. Si dejas sin gastar ${eur(r.short)}, llegas a fin de mes sin tocar los ahorros.${pct>60?' Es mucho recorte, así que combínalo con otra opción.':''}`]);
  else if(r.room>0)o.push([W?'Gasta lo mínimo lo que queda de mes':'Gasta lo mínimo estas semanas',`Te quedan ${eur(r.room)} para gastar. No lo cubre todo, pero cada euro que no gastes reduce lo que falta.`]);
  if(r.flex)o.push([`Pon en pausa «${esc(r.flex.name)}»`,`Es donde más llevas gastado sin contar lo necesario: ${eur(r.flex.sum)} este mes.`]);
  if(r.saving)o.push(['Ahorra menos este mes',`Baja el ahorro fijo ${eur(r.saving)} y ese dinero pasa a extras. El mes que viene vuelves al de siempre.`,`<button data-a="lowsave" data-n="${r.saving}">Bajar ${eur(r.saving)} este mes</button>`]);
  if(r.subs.n)o.push(['Revisa tus suscripciones',`${r.subs.n===1?'Tienes 1':`Tienes ${r.subs.n}`} y ${r.subs.n===1?'cuesta':'suman'} ${eur(r.subs.sum)} al mes. Cancelar alguna te ayudará desde la próxima renovación.`]);
  if(r.hole&&r.later)o.push(['Pide aplazar un pago',`El mayor que tienes pendiente es ${esc(r.later.name)}, de ${eur(r.later.amount)}. Muchas compañías dejan pagarlo más tarde o por partes si avisas antes.`]);
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">Cómo arreglarlo</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="ver ${r.hole?'bad':'warn'}"><strong>Te faltan ${eur(r.short)} este mes</strong><p>${r.hole?`Ni gastando cero ${W?'lo que queda de mes':'estas semanas'} ni con todos tus ahorros llegas: faltarían ${eur(r.hole)}. Lo primero es no gastar en nada que pueda esperar y avisar pronto si no vas a poder pagar algo.`:r.free>=r.short?'Si no haces nada, saldrán de tus ahorros sin asignar al acabar el mes. No es grave, pero puedes evitarlo.':'Si no haces nada, saldrán de tus ahorros al acabar el mes, y tocarían lo que guardas para objetivos.'}</p></div>
  ${o.map(([t,m,b])=>`<div class="blk opt"><p class="grp">${t}</p><p><small>${m}</small></p>${b||''}</div>`).join('')}<p class="mut"><small>Puedes combinar varias. La decisión es tuya.</small></p></div>`;
  D.showModal();D.querySelector('.x').focus({preventScroll:true});
}
function lowerSaving(n){
  const m=st.months[cur()],old=m.saving;m.saving=Math.max(0,old-n);m.upd=Date.now();shut();save();render();toast(`Ahorro fijo de este mes: ${eur(m.saving)}`,()=>{m.saving=old;m.upd=Date.now()});
}
// ---- Empezar un mes unos días antes, al cobrar ----
function startEarly(k,d){const m=st.months[k];if(d)m.early=d;else delete m.early;m.upd=Date.now()}
const dLong=d=>dt(d).toLocaleDateString('es-ES',{day:'numeric',month:'long'});
// Qué cambia si el mes k empieza el día d.
function earlyTxt(k,d){
  const n=daysTo(d,startOf(st,k)),a=calc(st,k,d),b=calc({...st,months:{...st.months,[k]:{...st.months[k],early:d}}},k,d),dif=b.weekSum-a.weekSum,x=n===1?'Ese día suma':`Esos ${n} días suman`;
  return a.whole?`El dinero del mes será el mismo, pero tendrá que durar ${n===1?'1 día':`${n} días`} más.`:dif?`${x} ${eur(dif)} a tu dinero semanal. Salen de extras, donde ${b.extraLeft<0?`faltarían ${eur(-b.extraLeft)}`:`quedarían ${eur(b.extraLeft)}`}.`:'';
}
const icoCal='<path d="M4 6h16v14H4zM8 3v5M16 3v5M4 11h16"/>',icoPur='<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>';
// Qué dinero se usa hasta que empiece el mes k: lo que queda del anterior o el del propio mes.
const item=(at,p,t,x)=>`<button type="button" class="mi" ${at}><span class="mic">${ic(p)}</span><span><strong>${t}</strong><small class="mut">${x}</small></span></button>`;
const earlyItems=k=>item(`data-a="left" data-k="${k}"`,icoPur,`Lo que me queda de ${mon(addMonth(k,-1))}`,'Dices cuánto es. Lo que sobre pasará a ahorros.')+(canEarly(st,today())===k?item(`data-a="early" data-k="${k}"`,icoCal,`El dinero de ${mon(k)}`,`${cap(mon(k))} empieza hoy. ${earlyTxt(k,today())}`):'');
const earlyFor=()=>{const t=today(),k=canEarly(st,t);let no='';try{no=localStorage.getItem('orbit-early')||''}catch(e){}return k&&no!==k&&startOf(st,k)>=k?k:null};
function earlySheet(k){
  const D=$('#sheet');D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">¿Qué dinero usas hasta el 1 de ${mon(k)}?</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div><div class="mis">${earlyItems(k)}</div><button class="txt" data-a="earlyno" data-k="${k}">Ahora no</button></div>`;
  D.showModal();D.querySelector('.mi').focus({preventScroll:true});
}
// Mes a medias: solo lo que queda de él, sin planificar nada.
function leftSheet(k){
  const p=addMonth(k,-1),D=$('#sheet');if(D.open)shut();
  D.innerHTML=`<form id="leftf" data-k="${p}"><div class="row"><h2 id="shh">Lo que queda de ${mon(p)}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <label for="lfa">¿Cuánto te queda?<input class="huge" id="lfa" inputmode="decimal" autocomplete="off" placeholder="0,00"></label>
  <p class="mut"><small>Sin contar la nómina nueva. Si ya no te queda nada, pon 0. Apunta tus gastos como siempre y el 1 de ${mon(k)} confirmas lo que ha sobrado para pasarlo a ahorros.</small></p>${st.initial?`<p class="tip"><small>Si ya lo sumaste en «Ahorros que ya tenías», réstalo allí, en Ajustes, para que no cuente dos veces.</small></p>`:''}
  <p class="bad" id="err" role="alert"></p><button class="pri">Guardar</button></form>`;
  D.showModal();$('#lfa').focus();
}
function saveLeft(p,n){
  const from=st.moves.filter(x=>!x.del&&x.date.startsWith(p)).reduce((d,x)=>x.date<d?x.date:d,today());
  st.months[p]={salary:n,saving:0,weekly:perWeek(n,p),whole:n,early:from,ok:[],fixed:[],upd:Date.now()};shut();view=p;save();render();toast(n?`Te quedan ${eur(n)} para ${mon(p)}`:`${cap(mon(p))} empieza en 0 €`,()=>{delete st.months[p];view=null});
}
function doEarly(k,d){
  const old=st.months[k].early;startEarly(k,d);shut();view=k;save();render();toast(`${cap(mon(k))} empieza el ${d?dLong(d):'día 1'}`,()=>startEarly(k,old));
}
// ---- Menú del mes y descargas ----
const IC={edit:'<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',xlsx:'<path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16"/>',pdf:'<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4"/>',plus:'<path d="M4 6h16v14H4zM8 3v5M16 3v5M12 10v6M9 13h6"/>'};
function menuSheet(){
  const D=$('#sheet'),t=today(),c=calc(st,view,t),on=c.start<view,it=(at,i,t,x)=>item(at,IC[i],t,x);
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">${cap(mName(view))}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="mis">${t<view&&!st.months[t.slice(0,7)]&&addMonth(view,-1)===t.slice(0,7)?earlyItems(view):''}${on&&!c.mv.some(x=>x.date<view)?it(`data-a="early1" data-k="${view}"`,'plus',`Empezar ${mon(view)} el día 1`,`Ahora empieza el ${dLong(c.start)}`):''}${it('data-a="edit"','edit','Cambiar el reparto','Nómina, gastos fijos, ahorro y dinero del día a día')}${it('data-a="month+"','plus','Preparar otro mes','Empieza con los datos del último')}</div>
  ${dlBox(view,c.ended)}</div>`;
  D.showModal();D.querySelector('.mi').focus({preventScroll:true});
}
const dlBox=(k,ended)=>downloads?`<div class="dl"><p class="grp">Descargar ${mon(k)}</p><div class="dl2">${[['xlsx','Excel','Para hacer cuentas'],['pdf','PDF','Para guardar o imprimir']].map(([f,t,x])=>`<button data-a="file" data-f="${f}" data-k="${k}"><span class="mic ${f}">${ic(IC[f])}</span><span><strong>${t}</strong><small class="mut">${x}</small></span></button>`).join('')}</div><p class="mut" id="dlmsg" role="status"><small>${ended?'':'El mes no ha terminado: saldrá lo que llevas hasta hoy.'}</small></p></div>`:'';
async function download(b){
  const f=b.dataset.f,k=b.dataset.k,h=cap(mName(k)),say=m=>{const e=$('#dlmsg small');if(e)e.textContent=m;else toast(m)};b.disabled=true;
  try{const t=monthTables(st,k,today());await downloads.save({filename:`gastos-${k}.${f}`,data:f==='xlsx'?toXlsx(t,h):toPdf(t,h,eur)});say(`${f==='pdf'?'PDF':'Excel'} de ${mon(k)} descargado.`)}
  catch(x){if(x?.code!=='declined')say(x?.code==='host_unavailable'?'Desde aquí no se puede descargar. Prueba en el navegador o en el PC.':'No se ha podido descargar. Inténtalo otra vez.')}
  b.disabled=false;b.focus({preventScroll:true});
}
// ---- Resumen del mes ----
const sumSeen=k=>{try{if((localStorage.getItem('orbit-sum')||'')<k)localStorage.setItem('orbit-sum',k)}catch(e){}};
function proposal(k){
  const p=tipsOn()?propose(st,k,today()):null;if(!p)return'';const m=mon(p.to),avg=p.avg,ch=p.saving!==undefined,u=p.whole?'al mes':'por semana';
  const why={over:`Gastas de media ${eur(avg)} ${u} y te das ${eur(p.from.weekly)}. Con algo más de dinero ${p.whole?'para el mes':'semanal'} no tendrías que tirar de extras.`,
   tight:`Gastas de media ${eur(avg)} ${u} y te das ${eur(p.from.weekly)}, pero no hay margen para subirlo. Lo más útil sería recortar un poco o revisar algún gasto fijo.`,
   under:`Gastas de media ${eur(avg)} ${u} y te das ${eur(p.from.weekly)}. Puedes darte algo menos y apartar la diferencia desde el día 1.`,
   minus:'El mes acabó en negativo. Un ahorro fijo algo menor sería más realista.',
   spare:'Te sobró más de la mitad del fondo de extras. Puedes apartar una parte desde el principio.',
   ok:'El reparto te está funcionando. No cambiaría nada.'}[p.why];
  const row=(a,x,y)=>`<div class="li row"><p>${a}</p><b>${x===y?eur(x):`<span class="mut">${eur(x)}</span> → ${eur(y)}`}</b></div>`;
  return `<div class="blk"><p class="grp">Propuesta para ${m}</p><p style="padding-bottom:12px"><small>${why}</small></p>${ch?row('Ahorro fijo',p.from.saving,p.saving)+row(p.whole?'Dinero para el mes':'Dinero por semana',p.from.weekly,p.weekly):''}</div>${ch?`<button class="pri" data-a="sumok" data-k="${k}">${st.months[p.to]?`Aplicar a ${m}`:`Preparar ${m} con este reparto`}</button>`:st.months[p.to]?'':`<button class="pri" data-a="month" data-k="${p.to}">Preparar ${m}</button>`}`;
}
function sumSheet(k){
  const t=today(),end=calc(st,k,t).ended;
  const s=summary(st,k,t),c=s.c,D=$('#sheet'),max=s.cats[0]?.[1]||1,cmp=(a,b,m)=>a===b?`Lo mismo que en ${m}`:`${eur(Math.abs(a-b))} ${a>b?'más':'menos'} que en ${m}`,pm=s.prev&&mon(s.prev.k);if(!end)s.prev=null; // un mes a medias no se compara con uno entero
  const li=(a,v,n)=>`<div class="li row"><p>${a}${n?`<br><small class="mut">${n}</small>`:''}</p><b class="${v<0?'bad':''}">${v<0?'−':''}${eur(Math.abs(v))}</b></div>`;
  if(D.open)shut();
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">Así ${end?'fue':'va'} ${mon(k)}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="hero ahorro"><p>${c.saved<0?'Salió de tus ahorros':end?'Has ahorrado':'Llevas ahorrado'}</p><p class="big">${eur(Math.abs(c.saved))}</p>${s.prev?`<p><small>${cmp(c.saved,s.prev.saved,pm)}</small></p>`:''}</div>
  ${s.pending?`<p class="note"><small>${c.whole?'Falta confirmar en la campanita lo que sobró del mes.':`${s.pending===1?'Falta 1 semana':`Faltan ${s.pending} semanas`} por confirmar en la campanita.`} La cifra puede cambiar.</small></p>`:''}
  <div class="blk"><p class="grp">De dónde viene</p>${li('Ahorro fijo',c.kept)}${c.whole?li('Lo que sobró del dinero del mes',c.fromWeeks,c.over?`Te pasaste ${eur(c.over)}, cubierto con extras`:end?'':`Se confirma al acabar el mes. Ahora quedan ${eur(c.weeks[0].left)}`):li('Lo que sobró de las semanas',c.fromWeeks,c.m.weekly?`No te pasaste en ${s.good} de ${c.weeks.length} semanas`:'')}${end?li(c.extraLeft<0?'Lo que faltó en extras':'Lo que sobró de extras',c.extraLeft):`<div class="li row"><p>Extras<br><small class="mut">${moved(c)?`Faltan ${eur(moved(c))}, que salen de los extras de ${mon(addMonth(k,1))}`:c.extraLeft<0?`Se sabrá al acabar el mes. Ahora faltan ${eur(-c.extraLeft)}`:`Se sumarán al acabar el mes. Ahora quedan ${eur(c.extraLeft)}`}</small></p><b>—</b></div>`}${c.passed?li(`Descontado de los extras de ${mon(addMonth(k,1))}`,c.passed):''}${c.mv.filter(x=>x.type==='ingreso'&&x.to==='ahorro').map(x=>li(esc(x.note||'Ingreso a ahorros'),x.amount,dShort(x.date))).join('')}${c.mv.filter(x=>x.type==='ahorro').map(x=>li(esc(x.note||x.cat||'Gasto de ahorros'),-x.amount,dShort(x.date)+(potName(x.pot)?' · '+esc(potName(x.pot)):''))).join('')}${c.whole?'':`<details class="wd"><summary class="row"><span>Semana a semana</span></summary>${c.weeks.filter(w=>w.closed||w.now).map(w=>`<div class="li row"><p>${weekName(w,c.weeks.indexOf(w))}<br><small class="mut">${weekState(w)}</small></p><b>${w.closed&&w.ok?eur(Math.max(w.left,0)):'—'}</b></div>`).join('')}</details>`}</div>
  <div class="blk"><p class="grp row"><span>En qué ${end?'gastaste':'gastas'}</span><span>${eur(s.spent)}</span></p>${s.prev?`<p class="mut"><small>${cmp(s.spent,s.prev.spent,pm)}. Sin contar ${eur(c.fixed)} de gastos fijos.</small></p>`:`<p class="mut"><small>Sin contar ${eur(c.fixed)} de gastos fijos.</small></p>`}${s.cats.slice(0,3).map(x=>catBar(x,max)).join('')||'<p class="mut">No hay gastos apuntados.</p>'}${s.cats.length?`<button class="txt" data-a="cats" data-k="${k}">Ver todo en Gráficas</button>`:''}</div>
  ${proposal(k)}</div>`;
  if(end)sumSeen(k);D.showModal();D.scrollTop=0;D.querySelector('.x').focus({preventScroll:true});D.querySelectorAll('.ct i').forEach((i,n)=>fx(i,[{width:0},{width:i.style.width}],500,{delay:80*n,fill:'backwards'}));
}
function applyProposal(k){
  const p=propose(st,k,today());if(p?.saving===undefined)return;shut();
  if(!st.months[p.to]){startWizard(p.to);st.draft.saving=plain(p.saving);st.draft[p.whole?'whole':'weekly']=plain(p.weekly);save();render();scrollTo(0,0);return}
  const m=st.months[p.to],old={saving:m.saving,weekly:m.weekly,...(p.whole?{whole:m.whole}:{})};Object.assign(m,{saving:p.saving,...(p.whole?{whole:p.weekly,weekly:perWeek(p.weekly,p.to)}:{weekly:p.weekly}),upd:Date.now()});view=p.to;save();render();
  toast(`Reparto de ${mon(p.to)} cambiado`,()=>{Object.assign(m,old,{upd:Date.now()})});
}
// ---- Lo que faltó en un mes: de los extras del siguiente o de ahorros. ----
function carryTxt(k){ // cómo queda el fondo de extras del mes siguiente
  const n=addMonth(k,1),m=mon(n);if(!st.months[n])return`Cuando prepares ${m}, su fondo de extras empezará con eso de menos. Tus ahorros no se tocan.`;
  const x=calc({...st,months:{...st.months,[k]:{...st.months[k],carry:1}}},n,today()).extraLeft;
  return x<0?`Tus ahorros no se tocan, pero en ${m} faltarían ${eur(-x)} en extras.`:`En ${m} quedarían ${eur(x)} de extras. Tus ahorros no se tocan.`;
}
const carryItems=k=>item(`data-a="carry" data-k="${k}" data-v="1"`,FILT.extra[1],`De los extras de ${mon(addMonth(k,1))}`,(st.months[k].carry?'Elegido ahora. ':'')+carryTxt(k))+item(`data-a="carry" data-k="${k}" data-v="0"`,FILT.ahorro[1],'De mis ahorros',(st.months[k].carry===0?'Elegido ahora. ':'')+`El fondo de extras de ${mon(addMonth(k,1))} queda entero.`);
// Lo que falta en un mes y ya se ha decidido descontar del siguiente: cuenta como resuelto.
const moved=c=>c.m.carry&&c.extraLeft<0&&(c.passed||!c.ended)?-c.extraLeft:0;
// El paso de dinero entre dos meses, como un movimiento más en los dos. No es un gasto: no entra en los totales.
function shifts(k,c=calc(st,k,today())){
  const row=(p,t,x,v)=>`<button class="mv row" data-a="short" data-k="${p}"><span class="cti extra" aria-hidden="true">${ic(SI.swap)}</span><p class="g">${t}<br><small class="mut"><span class="tn">Entre meses</span> · ${x}</small></p><b class="${v<0?'':'good'}">${v<0?'−':'+'}${eur(Math.abs(v))}</b></button>`,p=addMonth(k,-1),n=mon(addMonth(k,1)),o=[],v=moved(c);
  if(v)o.push(row(k,`De los extras de ${n}`,`Cubre lo que ${c.ended?'faltó':'falta'} en ${mon(k)}`,v));
  if(c.debt)o.push(row(p,`Para cubrir ${mon(p)}`,`Sale de los extras de ${mon(k)}`,-c.debt));
  return o;
}
function shortSheet(k){
  const c=calc(st,k,today()),v=moved(c);
  const D=$('#sheet');D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">En ${mon(k)} ${c.ended?'faltaron':'faltan'} ${eur(-c.extraLeft)}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>${v?`<div class="ver good"><strong>Ya está arreglado</strong><p>Salen de los extras de ${mon(addMonth(k,1))}. No tienes que hacer nada más.${c.ended?'':' Si gastas más este mes, la cantidad se ajusta sola.'}</p></div><p class="mut">Si lo prefieres, puedes cambiarlo:</p>`:'<p class="mut">Elige de dónde salen.</p>'}<div class="mis">${carryItems(k)}</div></div>`;
  D.showModal();D.querySelector('.mi').focus({preventScroll:true});
}
function setCarry(k,v){
  const m=st.months[k],old=m.carry,put=x=>{if(x==null)delete m.carry;else m.carry=x;m.upd=Date.now()};put(v);if($('#sheet').open)shut();save();render();
  toast(v?`Se descontará de los extras de ${mon(addMonth(k,1))}`:'Saldrá de tus ahorros',()=>put(old));
}
// ---- Banco: saldo, movimientos nuevos y conexión. ----
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<2?'ahora mismo':m<60?`hace ${m} minutos`:m<120?'hace 1 hora':m<1440?`hace ${Math.floor(m/60)} horas`:m<2880?'hace 1 día':`hace ${Math.floor(m/1440)} días`};
const bankErr=e=>({permiso:'El permiso del banco ha caducado. Renuévalo para seguir viendo tus movimientos.',limite:'El banco no permite más consultas por hoy. Se volverá a intentar solo.',puente:'La conexión con los bancos no responde ahora mismo. Inténtalo dentro de un rato.',red:'Sin conexión.',datos:'Enable Banking no reconoce esa aplicación. Si has elegido un archivo, comprueba que es el último. Si no, vuelve al paso anterior y repite el alta.',vuelta:'En «Allowed redirect URLs» falta la dirección de Orbitra. Cópiala de aquí y añádela en Enable Banking.',activar:'Falta activar la aplicación en Enable Banking con «Activate by linking accounts».',enlace:'Ese enlace ya se ha usado o ha caducado. Pide otro y pégalo sin abrirlo.',nolink:'Eso no parece el enlace del correo. Cópialo entero y vuelve a pegarlo.',correo:'Ese correo no es válido. Revísalo.',espera:'Se han pedido demasiados correos. Inténtalo dentro de un rato.',doble:'Tu cuenta de Enable Banking tiene verificación en dos pasos. Pulsa «Hacerlo a mano».',alta:'Enable Banking no ha dejado crear la aplicación. Vuelve a intentarlo o pulsa «Hacerlo a mano».',prueba:'Esa aplicación es de tipo «Sandbox», que solo sirve para pruebas. Crea otra en Enable Banking eligiendo «Production» y usa aquí su archivo .pem nuevo.',hora:'La hora de este dispositivo no es correcta. Ponla en automático y vuelve a intentarlo.',caido:'El banco no responde ahora mismo. Inténtalo dentro de un rato.',periodo:'El banco no da movimientos de esas fechas.',sitio:'La respuesta no lleva a Enable Banking. Por seguridad no se ha abierto.'})[e]||(/^banco/.test(e)?'El banco ha respondido con un error. '+esc(e.replace(/^banco ?/,'')):esc(e));
// Se empieza por el primer día del mes en curso, cuando ya está preparado.
const bankFrom=()=>{const c=cur(),t=today();if(!bank.S.from&&st.months[c])bank.keep({from:startOf(st,c)<t?startOf(st,c):t});return bank.S.from||t};
// Para qué es cada cuenta: g, gastos; a, ahorros; n, no usar. Una cuenta de ahorro lo es sola si hay otra para gastar.
const ROLES={g:'Gastos',a:'Ahorros',n:'No usar'},accs=()=>bank.S.ses?.acc||[],role=c=>st.acc[c.h]||(c.y==='SVGS'&&accs().some(x=>!x.y)?'a':'g'),roleOf=h=>{const c=accs().find(c=>c.h===h);return c?role(c):st.acc[h]||'g'};
const bkBal=r=>{const B=bank.S;if(!B.bals)return r==='g'?B.bal??null:null;const a=accs().filter(c=>role(c)===r&&B.bals[c.h]!=null),m=a.filter(c=>c.y!=='CARD'),l=m.length?m:r==='g'?a:[];return l.length?sum(l,c=>B.bals[c.h]):null};
const bkUse=()=>bank.list.filter(t=>roleOf(t.c)!=='n'),accName=(c,i)=>c.n||(c.y==='CARD'?'Tarjeta ':c.y==='SVGS'?'Cuenta de ahorro ':'Cuenta ')+(i+1);
const news=()=>bankNew(st,bkUse(),bankFrom(),roleOf);
// Cobros que parecen suscripciones y nómina recién llegada. Los traspasos entre cuentas propias no cuentan.
const bkSeen=(l=news())=>{if(!bank.on)return[];const own=new Set(l.filter(t=>t.own).map(t=>t.id));return bkUse().filter(t=>!own.has(t.id)&&roleOf(t.c)==='g')};
const accSet=()=>accs().length?`<p class="grp">¿Para qué es cada cuenta?</p>${accs().map((c,i)=>`<fieldset class="seg t3 acs"><legend>${esc(accName(c,i))}${bank.S.bals?.[c.h]!=null&&role(c)!=='n'?` · ${eur(bank.S.bals[c.h])}`:''}</legend>${Object.entries(ROLES).map(([k,v])=>`<label><input type="radio" name="acc${i}" data-acc="${esc(c.h)}" value="${k}" ${role(c)===k?'checked':''}><span>${v}</span></label>`).join('')}</fieldset>`).join('')}<p class="mut"><small>Inicio solo enseña el saldo de Gastos. El de Ahorros sale en su pantalla. Las de No usar no se leen.</small></p>`:'';
const bankAt=()=>{const B=bank.S;return bank.running?'Leyendo el banco…':B.at?'Actualizado '+ago(B.at):'Sin datos todavía'};
// El saldo es el de hoy: sale en el mes en curso y en los que ya estén preparados, no en los pasados. En Inicio solo se ve el saldo. Lo que haya por revisar avisa en la campanita.
const bankCard=()=>!bank.on||view<cur()?'':`<button class="sav row bkc" data-a="bkopen">${badge('bank')}<span class="g"><strong>${esc(bank.name||'Banco')}</strong><br><small class="mut">${bankAt()}</small></span><b>${(n=>n==null?'—':eur(n))(bkBal('g'))}</b></button>`;
let bkUndo=null;const bkCat={};
const WHERE={semana:'Semana',extra:'Extras',ahorro:'Ahorros'},whereOf=(k,v)=>v==='semana'&&isWhole(st.months[k])?'Del mes':WHERE[v];
function bankRow(t){
  const b=(v,l,c='')=>`<button data-a="bk" data-id="${t.id}" data-v="${v}" class="${c} ${t.sug===v?'on':''}">${WHERE[v]?`<i class="tp ${v}"></i>`:''}${l}</button>`,c=bkCat[t.id]??t.cat;
  const top=`<div class="row"><p class="g"><strong>${esc(t.note)}</strong><br><small class="mut">${cap(dt(t.date).toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'}))}</small></p><b class="${t.inc?'good':''}">${t.inc?'+':'−'}${eur(t.amount)}</b></div>`;
  if(!t.ready)return `<div class="bk">${top}<p class="mut"><small>Para apuntarlo, prepara antes ${mName(t.date.slice(0,7))}.</small></p><div class="bkb">${b('no','No contar')}</div></div>`;
  if(t.same)return `<div class="bk">${top}<p><small>Parece «${esc(t.same.note||t.same.cat||typeName(t.same))}», que ya apuntaste el ${dShort(t.same.date)}.</small></p><div class="bkb">${b('same','Es el mismo')}${b('new','Es otro')}</div></div>`;
  const own=t.own?'<p class="mut"><small>Parece un traspaso entre tus cuentas.</small></p>':'',fx=t.fixed&&!t.fixed.year&&t.fixed.amount!==t.amount;
  return `<div class="bk">${top}${own}${t.inc?`<div class="bkb">${(t.debts||[]).map(x=>b('d:'+x.id,`Me devuelven «${esc(x.note||x.cat||'gasto')}»${x.who?' · '+esc(x.who):''}`,'wide')).join('')}${b('extra','A extras')}${b('ahorro','A ahorros')}${b('no',t.pay?'Es mi nómina':'No contar')}</div>`
   :`<select data-bkc="${t.id}" aria-label="Categoría de ${esc(t.note)}"><option value="">Sin categoría</option>${[...new Set([...CATS,...ownCats(st),...(c?[c]:[])])].map(x=>`<option ${x===c?'selected':''}>${esc(x)}</option>`).join('')}</select><div class="bkb">${t.fixed?b('fixed',`Es el gasto fijo «${esc(t.fixed.name)}»${fx?`. Pasa de ${eur(t.fixed.amount)} a ${eur(t.amount)}`:''}`,'wide'):''}${b('semana',whereOf(t.k in st.months?t.k:cur(),'semana'))}${b('extra','Extras')}${b('ahorro','Ahorros')}${b('no','No contar')}</div>`}</div>`;
}
const bkOther={}; // «Es otro»: no es el que se había apuntado a mano
const bkList=()=>news().map(t=>bkOther[t.id]&&t.same?{...t,same:null,sug:''}:t);
function drawBank(){
  const l=bkList(),D=$('#bankl');if(!D)return;
  D.innerHTML=`<div class="row"><small class="mut">${bankAt()}</small><button data-a="bkread" ${bank.running||!bank.S.err&&Date.now()-bank.S.at<6e5?'disabled':''}>Actualizar</button></div>${bank.S.err&&!bank.running?`<p class="bad"><small>${bankErr(bank.S.err)}</small></p>`:''}${bkUndo?`<div class="note row"><small>${esc(bkUndo.txt)}</small><button class="txt" data-a="bkundo">Deshacer</button></div>`:''}${l.length?`${l.filter(t=>t.sug&&t.ready).length>1?`<button data-a="bkall">Aceptar las ${l.filter(t=>t.sug&&t.ready).length} propuestas marcadas</button>`:''}${l.slice(0,30).map(bankRow).join('')}`:'<p class="fok">Todo revisado. No hay movimientos nuevos.</p>'}`;
}
function bankSheet(){
  const D=$('#sheet');bkUndo=null;D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">Movimientos nuevos</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div><p class="mut"><small>Elige de dónde sale cada uno. El botón marcado es una propuesta. «No contar» es para traspasos entre tus cuentas o lo que ya esté en el reparto, como la nómina.</small></p><div id="bankl" class="sumd"></div></div>`;
  drawBank();D.showModal();D.querySelector('.x').focus({preventScroll:true});
}
// Apunta un movimiento del banco donde se ha elegido. Devuelve cómo deshacerlo.
function bankPut(t,v){
  const now=Date.now();
  if(v==='no'){st.skip[t.id]=1;return()=>delete st.skip[t.id]}
  if(v==='same'){const x=t.same;x.bank=t.id;x.upd=now;return()=>{delete x.bank;x.upd=Date.now()}}
  if(v.startsWith('d:')){const x=st.moves.find(x=>x.id===v.slice(2)),un=giveBack(x,t.amount);st.skip[t.id]=1;return()=>{un();delete st.skip[t.id]}}
  // Si el cobro trae otro importe, el gasto fijo se pone al día en ese mes y en los siguientes ya preparados que tuvieran el mismo.
  if(v==='fixed'){const f=t.fixed,m=st.months[t.k],was=f.amount,ch=f.year||was===t.amount?[]:keys().filter(k=>k>=t.k).flatMap(k=>st.months[k].fixed.filter(x=>x.id===f.id&&x.amount===was).map(x=>[x,st.months[k]]));ch.forEach(([x,m])=>{x.amount=t.amount;m.upd=now});f.paid=true;m.upd=now;st.skip[t.id]=1;return()=>{ch.forEach(([x,m])=>{x.amount=was;m.upd=Date.now()});f.paid=false;m.upd=Date.now();delete st.skip[t.id]}}
  const ek=canEarly(st,t.date),was=ek&&st.months[ek].early;if(ek)startEarly(ek,t.date);
  const pk=monthOf(st,t.date),old=st.months[pk].early,mv=startOf(st,pk)>t.date;if(mv){st.months[pk].early=t.date;st.months[pk].upd=now}
  const c=bkCat[t.id]??t.cat,m={id:uid(),date:t.date,...(t.inc?{type:'ingreso',to:v}:{type:v,...(c?{cat:c}:{})}),amount:t.amount,note:t.note,bank:t.id,upd:now,del:false};st.moves.push(m);
  return()=>{m.del=true;m.upd=Date.now();if(mv){st.months[pk].early=old;st.months[pk].upd=Date.now()}if(ek)startEarly(ek,was)};
}
function bankDo(l,txt){const u=l.map(([t,v])=>bankPut(t,v));bkUndo={txt,go:()=>u.reverse().forEach(f=>f())};save();drawBank();render()}
// Retira el permiso y olvida el banco. Devuelve si Enable Banking lo ha confirmado.
const BKLEFT='Orbitra ya no tiene tu banco, pero no se ha podido retirar el permiso. Quítalo en la app de tu banco o borra la aplicación en Enable Banking.';
async function dropBank(){const ok=await bank.drop();delete st.link;st.acc={};save();return ok}
const BANK={
  bkopen:()=>bankSheet(),bkread:()=>bank.read(),bkset(){bank.keep({banks:null,other:0});connectSheet()},
  bk(b){const t=bkList().find(t=>t.id===b.dataset.id),v=b.dataset.v;if(!t)return drawBank();if(v==='new'){bkOther[t.id]=1;return drawBank()}
    bankDo([[t,v]],`${t.note}: ${v.startsWith('d:')?'devolución apuntada':({no:'no se cuenta',same:'ya estaba apuntado',fixed:'gasto fijo pagado'})[v]||(t.inc?`a ${WHERE[v].toLowerCase()}`:whereOf(monthOf(st,t.date) in st.months?monthOf(st,t.date):cur(),v).toLowerCase())}`)},
  bkall(){const l=bkList().filter(t=>t.sug&&t.ready).map(t=>[t,t.sug]);bankDo(l,`${l.length} movimientos revisados`)},
  bkundo(){bkUndo?.go();bkUndo=null;save();drawBank();render()},
  // Si ya se sabe el correo, el enlace se pide al elegir el banco. La pantalla anterior lo avisa y deja usar otro.
  async bkpick(b){
    const em=!bank.S.key&&!bkAsk&&bkMail();bank.keep({want:b.dataset.b,step:bank.S.key?2:1,sub:0,man:0,pend:null});bkAsk=false;if(!em)return connectSheet();
    await bkTry(async()=>{try{await bank.mail(em);bank.keep({sub:1})}finally{connectSheet()}});
  },
  bkask(b){bkAsk=true;b.closest('p').textContent='Elige tu banco y te preguntará el correo.'},bkall2(){bkAll=true;drawBanks()},bkother(){bank.keep({other:1});connectSheet()},
  // Sin esperar: el navegador abre la página a la vez que se copia.
  bkcopen(){navigator.clipboard?.writeText(HERE).then(()=>bkSay('Enlace copiado. Lo pegarás en el paso siguiente.'),()=>bkSay('No se ha podido copiar. Podrás copiarlo en el paso siguiente.'))},
  async bkcp(b){try{await navigator.clipboard.writeText(b.dataset.v);document.querySelectorAll('.cpy button').forEach(x=>x.textContent='Copiar');b.textContent='Copiado'}catch(e){bkSay('No se ha podido copiar. Selecciónalo con el dedo o el ratón.')}},
  async bkshare(){try{await navigator.clipboard.writeText(bank.share);bkTell('Código copiado. Es como una llave: pégalo solo en tu otro dispositivo y no se lo mandes a nadie')}catch(e){bkTell('No se ha podido copiar')}},
  bkoff(b){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Sí, desconectar';return toast('Se borrará la conexión en todos tus dispositivos. Lo que ya apuntaste se queda.')}dropBank().then(ok=>{render();toast(ok?'Banco desconectado':BKLEFT,null,'',12000)})},
  bkhand(){bank.keep({man:1,sub:0});connectSheet()},
  async bkmailgo(){await bkTry(async()=>{await bank.mail(bank.S.email);bkSay('Enlace enviado. Usa el del último correo.')})},
  async bkpaste(){let t='';try{t=await navigator.clipboard.readText()}catch(e){bkSay('El navegador no deja pegar con el botón. Pégalo en el recuadro.');return $('#bklink').focus()}bkOld=$('#bklink').value=t.trim();bankSubmit(1)},
  bkdone(){return bkLinked()},
  bknext(){bank.keep({sub:(bank.S.sub||0)+1});connectSheet()},
  bkback(){const s=bkStep(),u=bank.S.sub||0;if(s===1&&bank.S.pend)bank.keep({pend:null,sub:1});bank.keep(s===1&&u?{sub:u-1}:s===1&&bank.S.man?{man:0}:{step:Math.max(0,s-1),sub:0});connectSheet()},
  async bkbanks(){await bkTry(async()=>{await bankLoad();connectSheet()})},
  async bkgo(e){const b=bank.S.banks.find(b=>b.n===e.dataset.b);if(b){bank.keep({want:b.n});await bkTry(()=>bankGo(b))}}
};
const calState=()=>({api:'Falta activar Google Calendar API en el proyecto de Google.',auth:'Google ya no da permiso. Desactívalo y actívalo otra vez.',red:'No se ha podido actualizar. Se volverá a intentar solo.'})[drive.calErr]||(drive.cal?`Te avisa a las 10:00, dos días antes de cada pago con fecha. ${(n=>n===1?'Ahora hay 1 aviso.':`Ahora hay ${n} avisos.`)(calEvents(st,today(),eur).length)}`:'');
const calSet=()=>drive.cal?`<p id="calst">${calState()}</p><button data-a="caloff">Desactivar</button>`:`<p>Te avisa dos días antes de cada suscripción o pago con fecha.</p><p class="mut"><small>Crea un calendario llamado «Orbitra» en Google Calendar y solo puede ver ese.${drive.on?'':' También se conectará Google Drive.'}</small></p><button class="pri" data-a="gcal">Activar avisos</button>`;
const bankSet=()=>bank.on?`<p>Conectado a ${esc(bank.name||'tu banco')}${bank.until?` hasta el ${dLong(bank.until.slice(0,10))}`:''}.</p><p class="mut"><small>Orbitra solo puede leer. No puede mover dinero ni ve tu contraseña.</small></p>${accSet()}<div class="btns"><button data-a="bkset">Renovar permiso</button><button data-a="bkshare">Copiar código para otro dispositivo</button><button data-a="bkoff">Desconectar</button></div>`:`${trial()}<p>Mira tu saldo y revisa los movimientos nuevos sin copiarlos a mano.</p><p class="mut"><small>Orbitra solo podrá leer. No podrá mover dinero ni verá tu contraseña.</small></p><button class="pri" data-a="bkset">Conectar mi banco</button>`;
const bkTell=m=>$('#sheet').open?bkSay(m):toast(m);
const bkSay=m=>{const e=$('#err');if(e){e.textContent=m;e.className='note'}};
// ¿Está ya enlazado el banco? Se mira al pulsar el botón y también al volver a Orbitra.
let bkLook=false,bkAsk=false,bkRun=false,bkOld='';
const bkMail=()=>drive.email||bank.S.email||'',bkCode=/oobCode(?:=|%3D|%253D)[\w-]{10,}/i;
async function bkLinked(auto){
  if(bkLook)return;bkLook=true;
  try{await bkTry(async()=>{
    if(bank.S.pend)try{await bank.enrolled()}catch(e){if(e.message!=='activar')throw e;const d=$('#bkform .mdet');if(d&&!auto)d.open=true;
      throw Error(auto?'Tu banco todavía no está enlazado. Si ya has terminado, espera un momento y pulsa «Ya está enlazado».':'Enable Banking dice que tu banco todavía no está enlazado. Termina ese paso en su web y vuelve a pulsar «Ya está enlazado».')}
    await bankNext(true);
  })}finally{bkLook=false}
}
// Al volver del correo con el enlace copiado, se pega solo si el navegador ya tiene permiso. Solo mira en esa pantalla y solo acepta ese enlace.
async function bkClip(){
  if(!$('#bklink')||$('#bklink').value||bkRun||!document.hasFocus())return;
  try{if((await navigator.permissions.query({name:'clipboard-read'})).state!=='granted')return;const t=(await navigator.clipboard.readText()).trim(),i=$('#bklink');if(!i||i.value||t===bkOld||!bkCode.test(t))return;bkOld=i.value=t;bankSubmit(1)}catch(e){}
}
addEventListener('focus',bkClip);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('#bkform [data-a=bkdone]')&&bank.S.pend)bkLinked(true)});
async function bkTry(f){if(bkRun)return;bkRun=true;try{await bkDo(f)}finally{bkRun=false}}
async function bkDo(f){const D=$('#sheet'),bs=[...D.querySelectorAll('button:not(.x)')];bs.forEach(b=>b.disabled=true);bkSay('Un momento…');$('#err')?.scrollIntoView({block:'nearest'});try{await f()}catch(e){const n=$('#err');if(n){n.className='bad';n.innerHTML=bankErr(e.message);n.scrollIntoView({block:'nearest'})}}bs.forEach(b=>b.disabled=false)}
// Conectar: elegir el banco, darse de alta en Enable Banking y dar permiso.
// Cada paso sigue solo en cuanto tiene lo que necesita.
const EB='https://enablebanking.com/';
const bkStep=()=>{const B=bank.S;return B.on?2:B.step??0};
const bkLive=n=>n&&(bank.S.banks||[]).find(b=>bankKey(b.n)===bankKey(n));
const bkLogo=n=>{const t=TOPKEY[bankKey(n)];return`<i class="bl" style="background:${t?t.c:'#4d4a63'}" aria-hidden="true">${t?t.t:esc(n.replace(/^(banco|caja rural|caixa rural)( de)? /i,'')[0].toUpperCase())}</i>`};
function connectSheet(){
  const D=$('#sheet'),B=bank.S,s=bkStep(),man=!!B.man,u=s!==1?0:man?B.sub||0:B.pend?2:B.sub&&B.email?1:0,last=man?5:4,at=s===2?last:s+u,em=bkMail(),me=B.want||'',live=bkLive(me);
  const field=(k,t,v)=>`<div class="cpy row"><span class="g"><small class="mut">${t}</small><b>${esc(v)}</b></span><button type="button" data-a="bkcp" data-v="${esc(v)}" aria-label="Copiar ${t}">Copiar</button></div>`;
  const next=t=>`<button type="button" ${u?'class="pri" ':''}data-a="bknext">${t}</button>`,web=`<a class="txt" href="${EB}cp/applications" target="_blank" rel="noopener">Volver a Enable Banking</a>`;
  const pick=`<label for="bkq">Busca tu banco<input id="bkq" type="search" autocomplete="off" placeholder="Nombre del banco"></label><div class="bks" id="bks"></div>`;
  const byHand='<button type="button" class="txt" data-a="bkhand">Hacerlo a mano</button>',linkHand=`<p>Entra en Enable Banking, busca la tarjeta «Orbitra», pulsa este botón y elige ${me?`<b>${esc(me)}</b>`:'tu banco'}.</p><div class="mk" role="img" aria-label="Botón Activate by linking accounts"><strong>Orbitra</strong><b class="hit">Activate by linking accounts</b></div><a class="btn" href="${EB}sign-in/?next=/cp/applications" target="_blank" rel="noopener">Abrir Enable Banking</a>`;
  // A mano: el formulario de Enable Banking y su archivo .pem.
  const hand=[
    ()=>`<h3>Entra en Enable Banking</h3><p>Es la empresa que lee tu banco por ti. Es gratis para tus propias cuentas.</p><p>Escribe ${em?`<b>${esc(em)}</b>`:'tu correo'} y abre en este dispositivo el mensaje que te manden.</p><a class="btn pri" data-a="bkcopen" href="${EB}sign-in/?next=/cp/applications" target="_blank" rel="noopener">Abrir Enable Banking</a>${next('Ya he entrado')}`,
    ()=>`<h3>Rellena el formulario así</h3><div class="mk" role="img" aria-label="Pulsa Production. Application name: Orbitra. Email: tu correo. En los otros cuatro campos, pega el enlace. Pulsa Register."><p><i>Sandbox</i><i class="hit">Production</i></p>${['Orbitra','Pega el enlace','Pega el enlace',em||'Tu correo','Pega el enlace','Pega el enlace'].map(t=>`<span>${esc(t)}</span>`).join('')}<b class="hit">Register</b></div>${field(0,'El enlace, que ya está copiado',HERE)}<p class="mut"><small>Pulsa primero Production, porque viene marcado Sandbox. Al terminar se descarga un archivo .pem.</small></p>${next('Ya he pulsado Register')}${web}`,
    ()=>`<h3>Enlaza tu banco</h3><p>En la tarjeta que acaba de salir, pulsa este botón y elige ${me?`<b>${esc(me)}</b>`:'tu banco'}.</p><div class="mk" role="img" aria-label="Botón Activate by linking accounts"><strong>Orbitra</strong><b class="hit">Activate by linking accounts</b></div>${next('Ya está enlazado')}<details class="mdet"><summary>No veo ese botón</summary><p>Quedó marcado Sandbox. Vuelve al paso anterior y crea otra pulsando Production.</p></details>${web}`,
    ()=>`<h3>Elige el archivo .pem</h3><p>Está en tus descargas. Si hay varios, elige el último. No se lo mandes a nadie: es la llave para leer tus cuentas.</p><label class="btn pri" for="bkpem">Elegir el archivo</label><p id="err" role="status"></p><input type="file" id="bkpem" class="sr"><label for="bkapp" id="bkal" hidden>ID de la aplicación<input id="bkapp" autocomplete="off"></label><button class="pri" id="bkok" hidden>Reintentar</button><p class="mut"><small>Se queda en tu dispositivo${drive.on?' y en tu Drive':''}, y no permite mover dinero.</small></p>`
  ];
  const P=[
   ()=>`${trial()}<p>Elige tu banco. Orbitra solo podrá leer: no puede mover dinero ni ve tu contraseña.</p>${!B.key&&em?`<p class="mut"><small>Al elegirlo, Enable Banking, la empresa que lee tu banco por ti, te escribirá a <b>${esc(em)}</b>. Si no tienes cuenta allí, se crea gratis con ese correo y aceptas sus <a href="${EB}terms" target="_blank" rel="noopener">condiciones</a>. <button type="button" class="txt" data-a="bkask">Usar otro correo</button></small></p>`:''}${pick}<details class="mdet"><summary>Ya lo conecté en otro dispositivo</summary><p class="mut"><small>Si usas Google Drive en los dos, se conecta solo. Si no, pega aquí el código que copiaste en Ajustes. No pegues nunca uno que te haya mandado otra persona.</small></p><label for="bkurl">Código<input id="bkurl" autocomplete="off"></label><button class="pri">Conectar</button></details>`,
   ()=>(man?hand:[
    ()=>`<h3>Crea tu acceso</h3><p>Enable Banking es la empresa que lee tu banco por ti. Es gratis para tus propias cuentas.</p><label for="bkmail">Tu correo<input id="bkmail" type="email" autocomplete="email" value="${esc(B.email||em)}"></label><button class="pri">Mandarme el enlace</button><p class="mut"><small>Si no tienes cuenta en Enable Banking, se crea con este correo y aceptas sus <a href="${EB}terms" target="_blank" rel="noopener">condiciones</a>.</small></p>${byHand}`,
    ()=>`<h3>Pega el enlace del correo</h3><p>Enable Banking te ha escrito a <b>${esc(B.email||'')}</b>. <b>No abras el enlace, cópialo:</b> en el móvil, mantenlo pulsado; en el ordenador, usa el botón derecho. Después vuelve aquí.</p><button type="button" class="pri" data-a="bkpaste">Pegar el enlace</button><label for="bklink">O pégalo aquí<input id="bklink" autocomplete="off"></label><button>Continuar</button><details class="mdet"><summary>Ya lo he abierto</summary><p>Saldrá una página que no carga. Es normal: copia su dirección y pégala aquí.</p></details><p class="mut"><small>Orbitra lo usa una sola vez, para crear tu aplicación de solo lectura. No guarda el acceso a tu cuenta. No pegues ese enlace en ningún otro sitio.</small></p><button type="button" class="txt" data-a="bkmailgo">Mandarme otro enlace</button>${byHand}`,
    ()=>`<h3>Enlaza tu banco</h3>${B.pend?.url?`<p>Da permiso en ${me?`<b>${esc(me)}</b>`:'tu banco'}. Cuando termines, vuelve a Orbitra: seguirá sola.</p><p class="mut"><small>La primera vez el banco te pedirá dos permisos seguidos: uno para enlazarlo y otro para leerlo. Al renovarlo, solo uno.</small></p><a class="btn pri" href="${esc(B.pend.url)}" target="_blank" rel="noopener">Abrir mi banco</a>`:linkHand}<button type="button" ${B.pend?.url?'':'class="pri" '}data-a="bkdone">Ya está enlazado</button><p id="err" role="status"></p>${B.pend?.url?`<details class="mdet"><summary>No ha funcionado</summary><p>Si la app de tu banco se cierra sin preguntarte nada o sale «Unable to link accounts», el fallo es del banco o de Enable Banking. Prueba otro día o desde un ordenador.</p>${linkHand}</details>`:''}`
   ])[u](),
   ()=>!B.banks?`<p>Buscando tu banco…</p><button type="button" data-a="bkbanks">Volver a intentarlo</button>`:`${live&&!B.other?`<div class="bme">${bkLogo(live.n)}<strong>${esc(live.n)}</strong></div><p>${B.on?'Renueva el permiso.':'Tu banco ya está enlazado. Falta permitir que Orbitra lo lea, así que te lo pedirá otra vez.'} Al terminar volverás a Orbitra.</p><button type="button" class="pri" data-a="bkgo" data-b="${esc(live.n)}">${B.on?'Renovar el permiso':'Abrir mi banco'}</button><button type="button" class="txt" data-a="bkother">Es otro banco</button>`:`<p>${me&&!live?`${esc(me)} no aparece ahora mismo con ese nombre. Elige tu banco en la lista.`:'Elige tu banco.'}</p>${pick}`}${B.on?'':`<p class="mut"><small>${drive.on?'Si tu banco va mejor en el móvil, abre allí Orbitra y entra en Ajustes, Banco. Podrás seguir desde este punto.':'¿Prefieres seguir en el móvil? Copia el código y pégalo allí.'}</small></p>${drive.on?'':'<button type="button" data-a="bkshare">Copiar código para el móvil</button>'}`}`];
  if(D.open)shut();
  D.innerHTML=`<form id="bkform" class="bkw" data-s="${s}"><div class="row"><h2 id="shh">${B.on?'Renovar el permiso':me&&s?`Conectar ${esc(me)}`:'Conectar mi banco'}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>${B.on?'':`<div class="steps" role="img" aria-label="Paso ${at+1} de ${last+1}">${Array.from({length:last+1},(_,i)=>`<i class="${i<=at?'on':''}"></i>`).join('')}</div>`}${P[s]()}${s===1&&u===(man?3:2)?'':'<p id="err" role="status"></p>'}${s&&!B.on?'<button type="button" class="txt" data-a="bkback">Paso anterior</button>':''}</form>`;
  bkAll=false;bkFile=null;drawBanks();D.showModal();D.querySelector('.x').focus({preventScroll:true});if(s===2&&!B.banks)BANK.bkbanks();
}
// Los más usados en cuadrícula, por orden alfabético para no destacar ninguno; al buscar o pedirlos, todos.
let bkAll=false,bkFile=null;
function drawBanks(){const D=$('#bks');if(!D)return;const q=fold($('#bkq').value.trim()),B=bank.S,on=bkStep()===2,hit=(on?B.banks.map(b=>b.n):BANKS).filter(n=>fold(n).includes(q)).sort((a,b)=>a.localeCompare(b,'es')),top=q||bkAll?[]:hit.filter(n=>TOPKEY[bankKey(n)]?.i<12),show=top.length?top:hit;
  D.innerHTML=show.map(n=>`<button type="button" data-a="${on?'bkgo':'bkpick'}" data-b="${esc(n)}">${bkLogo(n)}<span>${esc(n)}</span></button>`).join('')+(show.length<hit.length?`<button type="button" class="all" data-a="bkall2">Ver los ${hit.length} bancos</button>`:'')||'<p class="mut all"><small>No está en la lista. Puedes seguir usando Orbitra sin conectar el banco.</small></p>'}
async function bankSubmit(s){
  if(document.activeElement?.id==='bkq'){const l=$('#bks').querySelectorAll('[data-b]');return l.length===1?l[0].click():document.activeElement.blur()} // Intro en el buscador
  await bkTry(async()=>{
    if(!s){if(!bank.link($('#bkurl').value.trim()))throw Error('Ese código no está completo. Cópialo otra vez en el otro dispositivo.');return bank.on?bankReady():connectSheet()}
    if(!bank.S.man){
      if($('#bkmail')){const m=$('#bkmail').value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m))throw Error('correo');await bank.mail(m);bank.keep({sub:1});return connectSheet()}
      if($('#bklink')){await bank.enroll($('#bklink').value);bank.keep({sub:2});connectSheet()}
      return}
    const f=bkFile;if(!f)throw Error('Falta el archivo .pem.');if(f.size>2e4)throw Error('datos');
    $('#bkok').hidden=false; // por si hay que reintentar
    // El archivo descargado se llama como el ID de la aplicación.
    const app=$('#bkapp').value.trim()||(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(f.name)||[''])[0],ask=()=>{$('#bkal').hidden=false};
    if(!app){ask();throw Error('El archivo no lleva el ID en el nombre. Cópialo de Enable Banking y pégalo aquí.')}
    try{await bank.setup(app,await f.text())}catch(e){if(e.message==='datos')ask();throw e}
    await bankNext();
  });
}
// La aplicación ya está lista: se pasa a la pantalla que abre el banco. No se abre solo, porque algunos móviles lo bloquean si no se pulsa un botón.
// go: el banco se acaba de enlazar, así que se pide ya el permiso de lectura sin otra pulsación.
async function bankNext(go){
  bank.keep({step:2,banks:null});linkBank();try{await bankLoad()}catch(e){return connectSheet()}
  connectSheet();const b=go&&!bank.on&&bkLive(bank.S.want);if(b){bkSay('Banco enlazado. Abriendo el segundo permiso…');await bankGo(b)}
}
async function bankLoad(){const l=await bank.banks();bank.keep({banks:l.sort((a,b)=>a.n.localeCompare(b.n,'es'))})}
async function bankGo(b){try{location.assign(await bank.ask(b))}catch(e){if(+$('#bkform')?.dataset.s!==2)connectSheet();throw e}}
// Con Drive, la conexión llega sola a los demás dispositivos, y desconectar en uno desconecta en todos.
function linkBank(){
  const S=bank.S,mine=bank.share;
  if(st.link&&st.link!==mine&&(!mine||S.sync)){const on=bank.on;if(bank.link(st.link)){bank.keep({sync:1});if(bank.on)bankReady(on)}return}
  if(!st.link&&S.sync&&rec['k/eb']?.d)return bank.off();
  if(mine&&st.link!==mine){st.link=mine;save()}
  if(mine&&!S.sync)bank.keep({sync:1});
}
// Ya hay permiso: se empieza a leer desde el primer día del mes en curso.
async function bankReady(quiet){
  bankFrom();bank.keep({other:0});if($('#bkform')){shut();shutConf();tab='mes';view=cur()}if(!busy())render();await bank.read();
  if(!quiet&&!bank.S.err)toast('Banco conectado');
}
// Vuelta desde la página del banco.
const BKBACK={fuera:'Has vuelto en otro navegador. Abre Orbitra donde empezaste y pulsa otra vez «Abrir mi banco».',otro:'Ese permiso no se pidió en este navegador o ha caducado. Vuelve a intentarlo desde aquí.',negado:'El banco no ha dado el permiso. Puedes volver a intentarlo.',cuentas:'El banco no ha compartido ninguna cuenta. Enlázala en Enable Banking con «Activate by linking accounts».'};
async function bankBack(){
  const r=await bank.back();if(r===null){linkBank();return bank.wake()}
  if(r===''){st.link=bank.share;bank.keep({sync:1});save();return bankReady()}
  connectSheet();const n=$('#err');if(n){n.className='bad';n.innerHTML=BKBACK[r]||bankErr(r)}
}
const nowBtn=()=>{const c=cur();return view!==c&&st.months[c]?`<button class="now" data-a="now">Ir a ${dt(c).toLocaleDateString('es-ES',{month:'long'})}</button>`:''};
const potName=id=>st.pots.find(p=>p.id===id)?.name;
const ic=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const FILT={todos:['Todos','<path d="M5 6h14M5 12h14M5 18h14"/>'],semana:['Semana','<path d="M4 6h16v14H4zM4 11h16M8 3v5M16 3v5"/>'],extra:['Extras','<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"/>'],ahorro:['Ahorros','<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>'],ingreso:['Ingresos','<path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 16v4h16v-4"/>']};
const SI={list:FILT.todos[1],cal:FILT.semana[1],goal:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',bill:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',line:'<path d="M4 18l5-6 4 3 7-9"/>',bars:'<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>',swap:'<path d="M4 9h15l-4-4M20 15H5l4 4"/>',pie:'<path d="M12 4a8 8 0 1 0 8 8h-8zM15 3.5A8 8 0 0 1 20.5 9H15z"/>',theme:'<circle cx="12" cy="12" r="8"/><path d="M12 4v16M15 5v14M18 7v10"/>',cloud:'<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',save:'<path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 16v4h16v-4"/>',bank:'<path d="M4 9.5L12 4l8 5.5V11H4zM6 11v7M10 11v7M14 11v7M18 11v7M3.5 20h17"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.300c-.7.3-1 .8-1 1.700M12 16.5h.01"/>',tip:'<path d="M9 17h6M10 20.5h4M8.5 14a6 6 0 1 1 7 0c-.6.5-.7 1.5-.7 3H9.200c0-1.5-.1-2.5-.7-3z"/>',purse:FILT.ahorro[1],bin:'<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>'};
const badge=i=>`<span class="hi">${ic(SI[i])}</span>`,hd=(i,t,right='')=>`<div class="hd row">${badge(i)}<h2 class="g">${t}</h2>${right}</div>`; // título de una sección
let filt='todos',fWeek='',fCat='';const NOCAT='Sin categoría',catOf=x=>x.cat||NOCAT;
const inFilt=x=>filt==='todos'||x.type===filt||x.type==='ingreso'&&filt===(x.to||'extra'); // Extras y Ahorros incluyen los ingresos que van ahí
const debts=()=>st.moves.filter(x=>!x.del&&x.owed).sort((a,b)=>b.date.localeCompare(a.date));
// Icono de cada categoría; las propias llevan su inicial. El color dice de dónde sale el dinero.
const CATIC={__proto__:null,Comida:'<path d="M3 4h2.500l2.200 10.500h9.800L20 7H6.300"/><circle cx="9" cy="19" r="1.300"/><circle cx="16.500" cy="19" r="1.300"/>',Casa:'<path d="M4 11l8-7 8 7v9h-5.500v-5.500h-5V20H4z"/>',Recibos:SI.bill,Transporte:'<path d="M4 16.500v-4.500l2-5.500h12l2 5.500v4.500zM4 12h16M6 16.500V19M18 16.500V19M7.500 14.300h.01M16.500 14.300h.01"/>',Ocio:'<path d="M5 4h14l-7 8zM12 12v8M8 20h8"/>',Salud:'<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>',Ropa:'<path d="M9 4L3.500 7l2 4L8 10v10h8V10l2.500 1 2-4L15 4a3 3 0 0 1-6 0z"/>',Regalos:'<path d="M4 8h16v4H4zM5.500 12v8h13v-8M12 8v12M12 8C9 8 7 6.800 7 5.200S9.500 2.800 12 8c2.500-5.200 5-4.400 5-2.800S15 8 12 8z"/>',Otros:'<path d="M4 4h8l8 8-8 8-8-8zM8 8h.01"/>'};
const catIc=(c,k='')=>`<span class="cti ${k}" aria-hidden="true">${CATIC[c]?ic(CATIC[c]):c&&c!==NOCAT?`<b>${esc([...c][0].toUpperCase())}</b>`:ic(CATIC.Otros)}</span>`;
const catBar=([n,v],max)=>`<div class="ct"><div class="row"><span class="ctn">${catIc(n)}${esc(n)}</span><b>${eur(v)}</b></div><i class="a" style="width:${v/max*100}%"></i></div>`;
const moveLi=(x,hist)=>{const inc=x.type==='ingreso',src=inc?x.to||'extra':x.type,nm=x.note||x.cat||typeName(x);
  return `<button class="mv row" data-a="editmv" data-id="${esc(x.id)}">${inc?`<span class="cti ${src}" aria-hidden="true">${ic(FILT.ingreso[1])}</span>`:catIc(x.cat,src)}<p class="g">${esc(nm)}<br><small class="mut">${hist===true?'':dShort(x.date)+' · '}${x.cat&&nm!==x.cat?esc(x.cat)+' · ':''}<span class="tn">${typeName(x)}</span>${inc?src==='ahorro'?' a ahorros':' a extras':potName(x.pot)?': '+esc(potName(x.pot)):''}${x.back?`<br>Pagaste ${eur(x.amount+x.back)}, te devolvieron ${eur(x.back)}`:''}</small>${x.owed?`<br><small class="ow">${x.who?esc(x.who)+' te debe':'Te deben'} ${eur(x.owed)}</small>`:''}</p><b class="${inc?'good':''}">${inc?'+':'−'}${eur(x.amount)}</b></button>`};
const opened={},sec=(id,title,val,body,def)=>`<details data-k="${id}" ${opened[id]??def?'open':''}><summary class="row"><span>${title}</span>${val}</summary>${body}</details>`;
let editId=null,editFx=null,cat='',catOwn=false; // cat: categoría elegida ('+' = escribir una nueva); catOwn: la ha elegido la persona
function setCat(c,own){cat=c;catOwn=own;document.querySelectorAll('#cats button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===c));$('#catn').hidden=c!=='+'}
function drawSugs(){const v=$('#note').value.trim().toLowerCase(),l=editId?[]:habits(st,today()).filter(h=>h.n>1&&h.note.toLowerCase()!==v&&h.note.toLowerCase().includes(v)).slice(0,4);
  $('#sugs').innerHTML=l.map(h=>`<button type="button" data-a="sug" data-n="${esc(h.note)}">${esc(h.note)}</button>`).join('');$('#sugs').hidden=!l.length||$('[name=kind]:checked').value!=='gasto'}
function openSheet(x,on,fix){
  const at=x?x.date:on;if(at)view=monthOf(st,at);
  editId=x?x.id:null;const o=fix&&fix!==true?fix:null;editFx=o?.id||null;const t=today(),d=x?x.date:on?on:st.months[cur()]||!fix&&canEarly(st,t)?t:t.slice(0,7)>view?view+'-'+lastDay(view):view+'-01',inc=x?.type==='ingreso',src=x&&!inc?x.type:'semana',D=$('#sheet');
  const seg=(name,cls,opts,sel)=>opts.map(([k,v])=>`<label><input type="radio" name="${name}" value="${k}" ${k===sel?'checked':''}><span>${v}</span></label>`).join('');
  const dt0=`<label for="date" id="datebox">Fecha<input id="date" type="date" value="${d}"></label>`,early='<p class="tip" id="earlyh" hidden><small></small></p>';
  D.innerHTML=`<form id="add"><div class="row"><h2 id="shh">${x?'Editar':o?'Editar gasto fijo':fix?'Nuevo gasto fijo':'Añadir'}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <fieldset class="seg to" aria-label="Tipo" ${fix?'hidden':''}>${seg('kind','',fix?[['fijo','Gasto fijo']]:[['gasto','Gasto'],['ingreso','Ingreso']],inc?'ingreso':fix?'fijo':'gasto')}</fieldset>
  <label for="amt"><span id="amtl">Importe</span><input class="huge" id="amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x?plain(x.amount+(x.back||0)):o?plain(o.year||o.amount):''}"></label>
  ${fix?'':'<p class="lft" id="leftp" role="status"></p>'}${fix?`<fieldset class="seg t3"><legend>¿Qué tipo de gasto es?</legend>${seg('fk','',[['fijo','Fijo'],['sub','Suscripción'],['loan','A plazos']],o?.end?'loan':o?.sub?'sub':'fijo')}</fieldset><label for="per" id="perbox">¿Cada cuánto se paga?<select id="per">${EVERY.map(n=>`<option value="${n}" ${n===(o?every(o):1)?'selected':''}>${evName(n)}</option>`).join('')}</select></label><label for="fdate" id="fdbox" hidden><span>¿Cuándo es el próximo cobro?</span><input id="fdate" type="date" value="${esc(o?.date||'')}"></label><label class="chk" id="skbox"><input type="checkbox" id="fskip" ${o?.from>view?'checked':''}>Ya estaba pagado: no descontar en ${mName(view)}</label><label for="fleft" id="flbox" hidden>Cuotas que quedan, contando la de ${mName(view)}<input id="fleft" inputmode="numeric" autocomplete="off" placeholder="5" value="${o?.end?monthsTo(view,o.end)+1:''}"></label>`:''}
  <label for="note">Concepto<input id="note" autocomplete="off" maxlength="80" placeholder="Opcional" value="${esc(x?.note||o?.name||'')}"></label>${fix?dt0+early:''}
  ${fix?'':`<div class="chips" id="sugs" role="group" aria-label="Conceptos habituales"></div>
  <div id="catbox" role="group" aria-labelledby="catl"><p class="lb" id="catl">Categoría <span class="mut">(opcional)</span></p><div class="chips" id="cats">${[...new Set([...CATS,...ownCats(st).slice(0,6),...(x?.cat?[x.cat]:[])])].map(c=>`<button type="button" data-a="cat" data-c="${esc(c)}">${CATIC[c]?ic(CATIC[c]):''}${esc(c)}</button>`).join('')}<button type="button" data-a="cat" data-c="+">Otra…</button></div><input id="catn" aria-label="Nombre de la categoría" autocomplete="off" maxlength="24" placeholder="Escribe el nombre" hidden></div>`}
  <fieldset class="seg t3" id="srcbox" ${inc?'hidden':''}><legend>¿De dónde sale?</legend>${seg('src','',[['semana','Semana'],['extra','Extras'],['ahorro','Ahorros']],src)}</fieldset><p class="mut" id="srcfor"><small></small></p>
  <fieldset class="seg to" id="dest" ${inc?'':'hidden'}><legend>¿A dónde va?</legend>${seg('to','',[['extra','Extras'],['ahorro','Ahorros']],inc?x.to||'extra':'')}</fieldset>
  ${st.pots.length?`<label for="pot" id="potbox" ${src==='ahorro'&&!inc?'':'hidden'}>¿De qué parte?<select id="pot"><option value="">Elegir…</option>${st.pots.map(p=>`<option value="${esc(p.id)}" ${x?.pot===p.id?'selected':''}>${esc(p.name)} (${eur(potBal(st,p)+(x?.pot===p.id?x.amount:0))})</option>`).join('')}<option value="-" ${x?.type==='ahorro'&&!potName(x.pot)?'selected':''}>Sin asignar (${eur(unassigned(st,t))})</option></select></label>`:''}
  ${fix?'':`<details class="opts" ${x||d!==t?'open':''}><summary class="row"><span>Más opciones</span><small class="mut" id="optd"></small></summary>${dt0}<div id="owbox"><label class="chk"><input type="checkbox" id="ow" ${x?.owed?'checked':''}>Me tienen que devolver una parte</label><div id="owf" hidden><div class="f2"><label for="owa">¿Cuánto?<input id="owa" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x?.owed?plain(x.owed):''}"></label><label for="oww">¿Quién?<input id="oww" autocomplete="off" maxlength="40" placeholder="Opcional" value="${esc(x?.who||'')}"></label></div><div class="chips"><button type="button" data-a="owhalf">La mitad</button>${x?.owed?`<button type="button" data-a="owback" data-id="${esc(x.id)}">Ya me lo han devuelto</button>`:''}</div></div>${x?.back?`<p class="mut"><small>Ya te han devuelto ${eur(x.back)}. No se descuentan otra vez.</small></p>`:''}</div></details>${early}`}
  <p class="mut" id="fixhint" hidden><small></small></p>
  <p class="bad" id="err" role="alert"></p><button class="pri">Guardar</button>${x?`<button type="button" class="bad" data-a="del" data-id="${esc(x.id)}">Borrar</button>`:o?'<button type="button" class="bad" data-a="delfx">Quitar gasto fijo</button>':''}</form>`;
  if(!fix)setCat(x?.cat||'',!!x);syncSheet();D.showModal();if(!o)$('#amt').focus();
}
function syncSheet(){ // muestra solo los campos del tipo elegido
  const k=$('[name=kind]:checked').value,fj=k==='fijo';
  $('#dest').hidden=k!=='ingreso';$('#srcbox').hidden=k!=='gasto';$('#srcfor').hidden=k!=='gasto';const eh=!fj&&canEarly(st,$('#date').value||'');$('#earlyh').hidden=!eh;if(eh)$('#earlyh small').textContent=`${cap(mon(eh))} empezará ese día. ${earlyTxt(eh,$('#date').value)}`;
  $('[name=src][value=semana]+span').textContent=wholeAt($('#date').value)||eh&&isWhole(st.months[eh])?'Del mes':'Semana';$('#srcfor small').textContent=FOR[$('[name=src]:checked').value];$('#datebox').hidden=fj;$('#fixhint').hidden=!fj;$('#note').placeholder=fj?'Seguro':'Opcional';
  if($('#potbox'))$('#potbox').hidden=k!=='gasto'||$('[name=src]:checked').value!=='ahorro';$('#err').textContent='';
  if(fj)fixHint();else{$('#catbox').hidden=k!=='gasto';$('#owbox').hidden=k!=='gasto';$('#owf').hidden=!$('#ow').checked;$('#optd').textContent=[(v=>v?v===today()?'Hoy':dShort(v):'')($('#date').value),k==='gasto'&&$('#ow').checked?'te deben una parte':''].filter(Boolean).join(' · ');drawSugs();leftTip()}
}
// Lo que quedará si se guarda, antes de guardarlo.
function leftTip(){
  const e=$('#leftp'),n=parseMoney($('#amt').value),d=$('#date').value,k=d&&monthOf(st,d),inc=$('[name=kind]:checked').value==='ingreso',type=inc?'ingreso':$('[name=src]:checked').value,to=$('[name=to]:checked')?.value;
  const say=(t,bad)=>{e.innerHTML=t;e.classList.toggle('bad',!!bad)};if(!n||!st.months[k]||inc&&!to)return say('');
  const old=st.moves.find(x=>x.id===editId),pot=type==='ahorro'&&$('#pot')?.value,m={id:'_',date:d,type,...(inc?{to}:{}),...(pot&&pot!=='-'?{pot}:{}),amount:Math.max(0,n-(inc?0:old?.back||0)),note:'',upd:0,del:false},s={...st,moves:[...st.moves.filter(x=>x!==old),m]},t=today(),c=calc(s,k,t),now=k===cur(),en=now?'este mes':'en '+mon(k);
  if(inc)return say(to==='ahorro'?`Tendrás <b>${eur(totalSaved(s,t))}</b> ahorrados`:c.extraLeft<0?`Aún faltarán <b>${eur(-c.extraLeft)}</b> en extras ${en}`:`Tendrás <b>${eur(c.extraLeft)}</b> de extras ${en}`);
  if(type==='ahorro'){const p=st.pots.find(p=>p.id===pot),v=p?potBal(s,p):totalSaved(s,t);return say(v<0?`Te faltarían <b>${eur(-v)}</b> en ahorros`:`Te quedarán <b>${eur(v)}</b> ${p?`en «${esc(p.name)}»`:'ahorrados'}`,v<0)}
  const ex=c.extraLeft<0?moved(c)?`y lo que falta, de ${mon(addMonth(k,1))}`:`donde faltarán ${eur(-c.extraLeft)}`:`donde quedarán ${eur(c.extraLeft)}`;
  if(type==='extra')return say(c.extraLeft<0?`Faltarán <b>${eur(-c.extraLeft)}</b> en extras ${en}`:`Te quedarán <b>${eur(c.extraLeft)}</b> de extras ${en}`,c.extraLeft<0);
  const w=c.weeks.find(w=>d<=w.end)||c.weeks.at(-1),wh=c.whole?en:w.now?'esta semana':`en la semana ${rng(w)}`;
  say(w.left<0?`Te pasas <b>${eur(-w.left)}</b> ${wh}. Salen de extras, ${ex}`:`Te quedarán <b>${eur(w.left)}</b> ${wh}`,w.left<0);
}
// ---- Gastos a medias: lo que falta por devolver. Al devolverlo, el gasto baja y el dinero vuelve al sitio de donde salió. ----
function giveBack(x,n){
  const o={amount:x.amount,owed:x.owed,back:x.back,who:x.who};x.amount-=n;x.owed-=n;if(!x.owed)delete x.owed;x.back=(x.back||0)+n;x.upd=Date.now();
  return()=>{for(const k in o)if(o[k]===undefined)delete x[k];else x[k]=o[k];x.upd=Date.now()};
}
function owesSheet(){
  const l=debts(),D=$('#sheet');if(D.open)shut();
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">Te deben ${eur(sum(l,x=>x.owed))}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  ${l.map(x=>`<div class="bk"><div class="row"><p class="g"><strong>${esc(x.who||x.note||x.cat||'Gasto')}</strong><br><small class="mut">${x.who?esc(x.note||x.cat||'Gasto')+' · ':''}${dShort(x.date)} · pagaste ${eur(x.amount+(x.back||0))}</small></p><b>${eur(x.owed)}</b></div><div class="bkb"><button data-a="owback" data-id="${esc(x.id)}" class="on">Ya me lo han devuelto</button><button data-a="owpart" data-id="${esc(x.id)}">Solo una parte</button></div></div>`).join('')}
  <p class="mut"><small>Lo que te devuelven vuelve al sitio de donde salió. Si era de un mes ya acabado, pasa a tus ahorros.</small></p></div>`;
  D.showModal();D.querySelector('.x').focus({preventScroll:true});
}
const OWE={
  owes:owesSheet,
  owhalf(){const n=parseMoney($('#amt').value);if(!n)return $('#amt').focus();$('#owa').value=plain(Math.round(n/2))},
  owback(b){const x=st.moves.find(x=>x.id===b.dataset.id);if(!x?.owed)return;owDone(x,x.owed)},
  owpart(b){const e=b.closest('.bk');e.innerHTML=`<form id="owform" data-id="${esc(b.dataset.id)}"><label for="owp">¿Cuánto te han devuelto?<input id="owp" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><p class="bad" id="err" role="alert"></p><button class="pri">Guardar</button></form>`;$('#owp').focus()}
};
function owDone(x,n){const c=calc(st,monthOf(st,x.date),today()),past=c.ended||x.type==='semana'&&c.weeks.some(w=>w.closed&&w.ok&&w.left>=0&&w.start<=x.date&&x.date<=w.end),un=giveBack(x,n);shut();save();render();toast(`${eur(n)} ${past?'pasan a tus ahorros':'vuelven a '+(x.type==='semana'?wholeAt(x.date)?'tu dinero del mes':'su semana':WHERE[x.type].toLowerCase())}`,un);}
// ---- Un cobro que se repite cada mes: pasarlo a gastos fijos o no volver a proponerlo. ----
const subs=(l=bkSeen())=>st.months[cur()]?repeats(st,l,today()):[],subFrom=r=>r.mine&&monthOf(st,r.last)===cur()?addMonth(cur(),1):'';
function subSheet(id){
  const r=subs().find(r=>r.id===id),D=$('#sheet');if(!r)return;const f=subFrom(r);if(D.open)shut();
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">¿Es un pago de cada mes?</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="bk"><div class="row"><p class="g"><strong>${esc(r.name)}</strong><br><small class="mut">Último cobro: ${dShort(r.last)}</small></p><b>${eur(r.amount)}</b></div></div>
  <p>Si lo pasas a gastos fijos, Orbitra lo descuenta al empezar el mes y te avisa antes de cada cobro.</p>${f?`<p class="mut"><small>El de ${mon(cur())} ya está apuntado, así que empezará a descontarse en ${mon(f)}.</small></p>`:''}
  <div class="btns"><button class="pri" data-a="subyes" data-id="${id}">Pasarlo a gastos fijos</button><button data-a="subno" data-id="${id}">No volver a proponerlo</button></div></div>`;
  D.showModal();D.querySelector('.x').focus({preventScroll:true});
}
function subPut(id,yes){
  const r=subs().find(r=>r.id===id);shut();if(!r)return;
  if(!yes){st.skip['sub'+id]=1;save();render();return toast('De acuerdo, no se volverá a proponer',()=>{delete st.skip['sub'+id]})}
  const f={id:uid(),name:r.name,amount:r.amount,paid:false,sub:1,date:r.last,...(subFrom(r)?{from:subFrom(r)}:{})},l=keys().filter(k=>k>=cur()).map(k=>[st.months[k],{...f}]);
  l.forEach(([m,f])=>{m.fixed.push(f);m.upd=Date.now()});save();tab='mes';view=cur();opened.fx=true;render();glow(`.fxr[data-fid="${f.id}"]`);
  toast(`${r.name}, en gastos fijos`,()=>l.forEach(([m,f])=>{m.fixed=m.fixed.filter(x=>x!==f);m.upd=Date.now()}));
}
// ---- Resumen del año ----
function yearSheet(y){
  const r=yearSum(st,y,today()),D=$('#sheet'),max=r.cats[0]?.[1]||1,li=(a,v,n='')=>`<div class="li row"><p>${a}${n?`<br><small class="mut">${n}</small>`:''}</p><b class="${v<0?'bad':''}">${v<0?'−':''}${eur(Math.abs(v))}</b></div>`;if(D.open)shut();
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">Tu ${y}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>
  <div class="hero ahorro"><p>${r.saved<0?'Salió de tus ahorros':r.open?'Llevas ahorrado':'Has ahorrado'}</p><p class="big">${eur(Math.abs(r.saved))}</p><p><small>En ${r.n} meses con Orbitra</small></p></div>
  <div class="blk"><p class="grp">El dinero del año</p>${li('Ha entrado',r.pay)}${li('Gastos fijos',r.fixed)}${li('Otros gastos',r.spent)}</div>
  ${r.best?`<div class="blk"><p class="grp">Tus meses</p>${li('El que más ahorraste',r.best.c.saved,cap(mon(r.best.k)))}${li('El que menos',r.low.c.saved,cap(mon(r.low.k)))}</div>`:''}
  ${r.cats.length?`<div class="blk"><p class="grp">En qué se fue más</p>${r.cats.slice(0,5).map(x=>catBar(x,max)).join('')}</div>`:''}</div>`;
  D.showModal();D.scrollTop=0;D.querySelector('.x').focus({preventScroll:true});
}
function iniSheet(){
  const D=$('#sheet');D.innerHTML=`<form id="ini"><div class="row"><h2 id="shh">Ahorros que ya tenías</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div><p class="mut"><small>Lo que tenías guardado antes de usar Orbitra. Se pone una sola vez: lo que ahorras cada mes se suma solo.</small></p><label for="inival">Importe al empezar<input id="inival" inputmode="decimal" autocomplete="off" value="${esc(plain(st.initial))}" placeholder="0,00"></label><p class="bad" id="err" role="alert"></p><button class="pri">Guardar</button></form>`;
  D.showModal();$('#inival').focus();
}
function fixHint(){
  const fk=$('[name=fk]:checked').value,loan=fk==='loan',ev=loan?1:+$('#per').value,y=ev>1,n=val($('#amt').value);
  $('#perbox').hidden=loan;$('#fdbox').hidden=loan||fk!=='sub'&&!y;$('#fdbox span').textContent='¿Cuándo es el próximo cobro?'+(fk==='sub'?'':' (opcional)');$('#flbox').hidden=!loan;$('#skbox').hidden=loan;$('#note').placeholder=loan?'Préstamo':fk==='sub'?'Spotify':'Seguro';$('#amtl').textContent=y?ev===12?'Importe de todo el año':'Importe de cada pago':loan?'Importe de cada cuota':'Importe';
  const sk=!loan&&$('#fskip').checked,sf=sk&&startFrom({sub:fk==='sub',date:$('#fdate').value,year:y},view,today());
  $('#fixhint small').textContent=(sk?`En ${mName(view)} no se descuenta nada. Empieza en ${mName(sf)}${y?', y desde entonces '+partTxt(n,ev).replace(/^./,c=>c.toLowerCase()):''}. `:(y?partTxt(n,ev)+'. Esa parte se':'Se')+` descuenta de extras en ${mName(view)} y se repetirá en los meses que prepares después${loan?', hasta la última cuota':''}. `)+(loan?loanTxt(cuotas($('#fleft').value),view):fk==='sub'||y?'Con la fecha de cobro, te avisaré en la campanita cuando se acerque.':'')+(later=>later?` ${cap(mName(later))} ya está preparado y no cambia.`:'')(keys().find(k=>k>view));
}
const shut=()=>{const D=$('#sheet');if(D.open)D.close();D.innerHTML='';editId=editFx=null};
// Una semana desplegable: gasto de cada día, total y resultado.
const daySel={};
const rng=w=>w.start.slice(0,7)===w.end.slice(0,7)?`del ${+w.start.slice(8)} al ${+w.end.slice(8)}`:`del ${dShort(w.start)} al ${dShort(w.end)}`;
const weekName=(w,i)=>`Semana ${i+1} <span class="rng">(${w.days===1?'día '+ +w.start.slice(8):rng(w)})</span>`;
const weekState=w=>w.left!==null&&w.left<0?`Te pasaste ${eur(-w.left)}, cubierto con extras`:w.left===null?w.now?'En curso':w.closed?'':'Sin empezar':w.closed?w.ok?'Pasado a ahorros':'Sobrante sin confirmar':w.now?'En curso':'Sin empezar';
function weekSec(c,w,i){
  const days=Array.from({length:w.days},(_,j)=>iso(new Date(+w.start.slice(0,4),+w.start.slice(5,7)-1,+w.start.slice(8)+j))),tile=(a,b,cl)=>`<div><small>${a}</small><b class="${cl||''}">${b}</b></div>`;
  return sec('w'+w.start,`${weekName(w,i)}${weekState(w)?`<br><small class="mut">${weekState(w)}</small>`:''}`,`<b>${w.spent?'−':''}${eur(w.spent)}</b>`,
   dayGrid(c,w,days)
   +(w.left===null?'':`<div class="tot3">${tile('Dinero',eur(w.budget))}${tile('Gastado',(w.spent?'−':'')+eur(w.spent))}${tile(w.left<0?'Te pasaste':w.closed?'Sobró':'Queda',eur(Math.abs(w.left)),w.left<0?'bad':'')}</div>`),w.now).replace('<details','<details name="semana"');
}
// Los días como hojas de calendario; al tocar una se ve lo que hay en ese día.
function dayGrid(c,w,days){
  const t=today(),of=d=>c.mv.filter(x=>x.type==='semana'&&x.date===d),key=w.start,sel=daySel[key]||(w.now?t:days.find(d=>of(d).length)),m=sel?of(sel):[],wd=(d,o)=>cap(dt(d).toLocaleDateString('es-ES',o));
  return `<div class="cal">${days.map(d=>{const g=sum(of(d),x=>x.amount);return`<button class="${d===t?'hoy':''}" data-a="day" data-k="${key}" data-d="${d}" aria-pressed="${d===sel}" aria-label="${wd(d,{weekday:'long',day:'numeric'})}${d===t?', hoy':''}: ${g?eur(g)+' gastados':'sin gastos'}"><i>${wd(d,{weekday:'long'})}</i><strong>${d.slice(8)}</strong><span class="${g?'':'mut'}">${g?'−'+eur(g):d>t?'—':'0 €'}</span></button>`}).join('')}</div>
  ${sel?`<div class="dd"><div class="row"><strong>${wd(sel,{weekday:'long',day:'numeric'})}</strong><button class="txt" data-a="newday" data-d="${sel}">Añadir gasto</button></div>${m.map(x=>moveLi(x)).join('')||'<p class="mut"><small>Sin gastos este día.</small></p>'}</div>`:''}`;
}
// Semanas o meses terminados: se confirma lo que sobró, uno detrás de otro.
let wkUndo=null;
function weekSheet(){
  const a=toConfirm(st,today()),w=a[0],D=$('#sheet');if(!w)return D.open&&shut();
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">¿Te sobraron ${eur(w.left)}${wholeAt(w.k)?` en ${mon(w.k)}`:''}?</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>${wkUndo?`<div class="note row"><small>${wkUndo.txt}</small><button class="txt" data-a="wkundo">Deshacer</button></div>`:''}
  <p class="mut">${wholeAt(w.k)?'Es lo que quedó del dinero del mes':w.days===1?`El ${dShort(w.start)}`:`Del ${dShort(w.start)} al ${dShort(w.end)}`}. Compruébalo con tu banco.${a.length>1?a.some(x=>wholeAt(x.k))?` ${a.length===2?'Queda':'Quedan'} ${a.length-1} más por confirmar.`:` ${a.length===2?'Queda 1 semana más':`Quedan ${a.length-1} semanas más`}.`:''}</p>
  ${wkEdit?`<form id="wkform"><label for="real">¿Cuánto te sobró de verdad?<input id="real" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><small class="mut">La diferencia se apuntará como gasto de ${wholeAt(w.k)?'ese mes':'esa semana'}.</small><p class="bad" id="wkerr" role="alert"></p><div class="row"><button type="button" data-a="wkback">Atrás</button><button class="pri">Ajustar y pasar</button></div></form>`
  :`<div class="btns"><button class="pri" data-a="wkok">Sí, pasar a ahorros</button><button data-a="wkno">No, fue menos</button></div>`}</div>`;
  if(!D.open)D.showModal();(D.querySelector('#real')||D.querySelector('.pri')).focus({preventScroll:true});
}
let wkAll=false;
function mes(){
  const t=today(),c=calc(st,view,t),w=c.weeks.find(x=>x.now)||(c.ended?null:c.weeks[0]),future=c.start>t,now=cur();
  const left=w?Math.round((dt(w.end)-dt(future?w.start:t))/864e5)+1:0,sorted=[...c.mv].sort((a,b)=>b.date.localeCompare(a.date)||b.upd-a.upd),mv=moved(c);
  const card=(l,v,pct,txt,k)=>`<div class="hero ${k}"><p class="ht">${k?ic(FILT[k][1]):''}${l}</p><p class="big ${v<0?'bad':''}">${eur(v)}</p>${pct===null?'':`<div class="bar"><i style="width:${Math.min(100,Math.max(0,pct))}%"></i></div>`}<p><small>${txt}</small></p></div>`;
  const hero=w?card(c.whole?future?`Para ${mon(view)}`:'Dinero del mes':future?`Semana del ${dShort(w.start)}`:'Esta semana',mv&&w.left<0?0:w.left,w.budget?w.left/w.budget*100:0,w.left<0?mv?`Te pasaste ${eur(-w.left)}, ya cubierto`:'Lo que falta sale de extras':`${eur(Math.floor(w.left/left))} al día · ${left===1?'último día':`quedan ${left} días`}`,'semana'):card('Ahorrado en el mes',c.saved,null,'Mes terminado','ahorro');
  const fs=fixedState(c.m.fixed),unpaid=fs.tot('due');
  // Con una semana en curso, solo se ve esa; las demás se abren con un botón.
  const wa=calWeeks(st,view,t).map((w,i)=>[w,i]),one=!wkAll&&wa.length>1&&wa.some(([w])=>w.now),wl=one?wa.filter(([w])=>w.now):wa;
  return `<h1 class="sr">Inicio</h1><div class="top row">${monthSel()}<button class="dots" data-a="menu" aria-haspopup="dialog" aria-label="Opciones de ${mName(view)}">${ic('<path d="M5 12h.01M12 12h.01M19 12h.01"/>')}</button>${nowBtn()}</div>${bankCard()}
  <div class="heros">${hero}${card('Extras',mv?0:c.extraLeft,c.extraBase>0?c.extraLeft/c.extraBase*100:0,(mv?`Los ${eur(mv)} que faltaban salen de ${mon(addMonth(view,1))}`:c.extraLeft<0?(c.ended?'La diferencia salió de ahorros':'Si el mes acaba así, saldrá de ahorros'):c.over?`${eur(c.over)} han cubierto ${c.whole?'el mes':'semanas'}`:c.extraBase?`de ${eur(c.extraBase)}`:'Este mes no tienes fondo de extras')+(c.debt?` · ${eur(c.debt)} cubren ${mon(addMonth(view,-1))}`:''),'extra')}</div>
  ${c.extraLeft<0&&!mv&&(c.ended?st.months[addMonth(view,1)]:c.m.carry===0)?`<button class="sav row" data-a="short" data-k="${view}"><span>Cambiar de dónde salen esos ${eur(-c.extraLeft)}</span><span aria-hidden="true">→</span></button>`:''}
  ${c.ended?`<button class="sav row" data-a="sum" data-k="${view}"><span>Ver el resumen de ${mon(view)}</span><span aria-hidden="true">→</span></button>`:view===now&&!future?'<button class="sav row" data-a="afford"><span>¿Me lo puedo permitir?</span><span aria-hidden="true">→</span></button>':''}
  <div class="more">${sec('fx',badge('bill')+'Gastos fijos',`<span class="fmini"><small class="mut">${!c.m.fixed.length?'Ninguno':unpaid?eur(unpaid)+' por pagar':fs.keep.length?'Nada por pagar':'Todo pagado'}</small>${fs.n?fixedBar(fs):''}</span>`,fixedList(c.m.fixed)+`<div class="btns" style="margin-top:12px"><button data-a="newfix">Nuevo gasto fijo</button></div>`)}</div>
  <section class="more" style="gap:6px">${hd('list','Últimos movimientos',sorted.length>3?'<button class="txt" data-a="tab" data-t="mov">Ver todos</button>':'')}<div>${shifts(view,c).join('')+sorted.slice(0,3).map(x=>moveLi(x)).join('')||'<p class="mut">Pulsa «Añadir» para apuntar el primero.</p>'}</div></section>
  <section class="more sems" style="gap:6px">${hd('cal',c.whole?'Día a día':'Semanas',`<small class="hn">${eur(sum(c.weeks,x=>x.spent))} gastados${c.whole?`<br>de ${eur(c.m.whole)}`:''}</small>`)}<div class="wks">${wl.map(([w,i])=>weekSec(c,w,i)).join('')}</div>${one||wkAll&&wa.some(([w])=>w.now)?`<button class="wka" data-a="wkall" aria-expanded="${!one}">${one?'Ver todas las semanas':'Ver solo esta semana'}</button>`:''}</section>`;
}
// Gastos fijos del mes según cómo van: por pagar, los que se apartan poco a poco, pagados y los que aún no descuentan.
function fixedState(l){
  const at=f=>{const r=renewal(f,view+'-01');return r&&r.slice(0,7)===view?r:null},o={due:[],keep:[],paid:[],later:[]};
  for(const f of l)o[!due(f,view)?'later':f.paid?'paid':f.year&&!at(f)?'keep':'due'].push(f);
  o.due.sort((a,b)=>(at(a)||'9').localeCompare(at(b)||'9')||b.amount-a.amount);
  return{...o,at,tot:k=>sum(o[k],f=>f.amount),n:l.length-o.later.length};
}
const fixedBar=s=>{const t=s.tot('paid')+s.tot('due')+s.tot('keep')||1;return`<span class="fbar" aria-hidden="true">${['paid','due','keep'].map(k=>`<i class="${k}" style="width:${s.tot(k)/t*100}%"></i>`).join('')}</span>`};
function fixedList(l){
  if(!l.length)return'';const s=fixedState(l),t=today(),D=d=>dt(d).toLocaleDateString('es-ES',{day:'numeric',month:'long'});
  const row=(f,k)=>{const wait=k==='later',on=s.at(f),past=k==='due'&&on&&on<t,n=[wait?`Ya estaba pagado. Se descuenta desde ${mName(f.from)}`:'',f.year?wait?eur(f.year)+' '+everyTxt(every(f)):yearTxt(f):'',f.end?(n=>n<=1?'Última cuota':`Quedan ${n} cuotas · termina en ${mName(f.end)}`)(monthsTo(view,f.end)+1):'',past?`Tocaba el ${D(on)}. ¿Ya te lo han cobrado?`:f.date?`${f.sub?'Se renueva':'Se paga'} el ${D(renewal(f,t))}`:f.sub?'Sin fecha de cobro. Tócala para ponerla y recibir avisos':''].filter(Boolean),tag=f.sub?'Suscripción':f.end?'A plazos':'';
    return `<div class="fxr ${k}" data-fid="${esc(f.id)}"><div class="row"><label class="ckl"><input type="checkbox" aria-label="${esc(f.name)}: pagado" ${wait?'checked disabled':`data-paid="${esc(f.id)}" ${f.paid?'checked':''}`}></label><button class="mv row" data-a="editfx" data-id="${esc(f.id)}"><p class="g"><span class="nm">${esc(f.name)}</span>${tag?` <span class="tag">${tag}</span>`:''}${n.map(t=>`<br><small class="mut">${t}</small>`).join('')}</p><b>${eur(due(f,view))}</b></button></div></div>`};
  const tile=(k,a)=>`<div class="${k}"><small>${a}</small><b>${eur(s.tot(k))}</b></div>`;
  return `<div class="fsum">${fixedBar(s)}<div class="ftl">${tile('paid','Pagado')}${tile('due','Por pagar')}${s.keep.length?tile('keep','Apartado'):''}</div></div>
  ${s.n&&!s.due.length?`<p class="fok"><strong>${s.keep.length?'No queda nada por pagar':'Todo pagado'}</strong> en ${mon(view)}.</p>`:''}
  ${[['due','Por pagar',s.due.length>0?'Marca los ya cobrados':''],['keep','Apartas cada mes','Aún no se cobran'],['paid','Pagado',`${s.paid.length} de ${s.n}`],['later','Empiezan más adelante','']].filter(([k])=>s[k].length).map(([k,h,x])=>`<div class="grp row"><strong>${h}</strong><small class="mut">${x}</small></div><div class="fxs">${s[k].map(f=>row(f,k)).join('')}</div>`).join('')}`;
}
// Estado de un gasto de cada varios meses en el mes que se está viendo.
function yearTxt(f){const r=reserve(st,f.id,view);return `${eur(f.year)} ${everyTxt(every(f))} · `+(f.paid?'Pagado este mes'+(f.year>r.before?`, faltaban ${eur(f.year-r.before)}`:''):r.kept>=f.year?'Ya lo tienes todo apartado':`Llevas ${eur(r.kept)} apartados`)}
// Desplegables de semana y categoría: solo lo que hay en el mes. Se quitan solos si dejan de tener sentido.
function movPick(){
  const m=st.moves.filter(x=>!x.del&&monthOf(st,x.date)===view),ws=weeksIn(st,view),cs=[...new Set(m.filter(x=>x.type!=='ingreso').map(catOf))].sort((a,b)=>(a===NOCAT)-(b===NOCAT)||a.localeCompare(b,'es'));
  if(!ws.some(w=>w.start===fWeek))fWeek='';if(filt==='ingreso'||!cs.includes(fCat))fCat='';
  return `<div class="f2 fsel"><label for="fweek">Semana<select id="fweek" class="${fWeek?'on':''}"><option value="">Todas</option>${ws.map((w,i)=>`<option value="${w.start}" ${w.start===fWeek?'selected':''}>${i+1} · ${rng(w)}</option>`).join('')}</select></label><label for="fcat">Categoría<select id="fcat" class="${fCat?'on':''}" ${filt==='ingreso'||!cs.length?'disabled':''}><option value="">Todas</option>${cs.map(c=>`<option value="${esc(c)}" ${c===fCat?'selected':''}>${esc(c)}</option>`).join('')}</select></label></div>`;
}
function movList(){
  const flatTxt=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),f=flatTxt(q.trim()),t=today(),wk=fWeek&&weeksIn(st,view).find(w=>w.start===fWeek),a=st.moves.filter(x=>!x.del&&monthOf(st,x.date)===view&&inFilt(x)&&(!wk||wk.start<=x.date&&x.date<=wk.end)&&(!fCat||x.type!=='ingreso'&&catOf(x)===fCat)&&flatTxt(x.note+' '+(x.cat||'')+' '+typeName(x)).includes(f)).sort((a,b)=>b.date.localeCompare(a.date)||b.upd-a.upd);
  const sh=['todos','extra'].includes(filt)&&!wk&&!fCat?shifts(view).filter(h=>flatTxt(h.replace(/<[^>]*>/g,' ')).includes(f)):[],between=sh.length?`<section class="dg"><div class="row wh"><h2>Entre meses</h2></div><div class="dy">${sh.join('')}<p class="mut"><small>No cuenta como gasto ni como ingreso.</small></p></div></section>`:'';
  const spent=l=>sum(l,x=>x.type==='ingreso'?0:x.amount),got=l=>sum(l,x=>x.type==='ingreso'?x.amount:0);
  return `<div class="sumr"><div><small>Gastado</small><b>${spent(a)?'−':''}${eur(spent(a))}</b></div><div><small>Ingresado</small><b class="${got(a)?'good':''}">${got(a)?'+':''}${eur(got(a))}</b></div></div>`+
  between+(weeksIn(st,view).map((w,i)=>({w,i,l:a.filter(x=>(!i||w.start<=x.date)&&x.date<=w.end)})).filter(g=>g.l.length).reverse().map(({w,i,l})=>`<section class="dg"><div class="row wh"><h2>${weekName(w,i)}</h2>${spent(l)?`<b>−${eur(spent(l))}</b>`:''}</div>${[...new Set(l.map(x=>x.date))].map(d=>`<div class="dy"><h3>${cap(dt(d).toLocaleDateString('es-ES',{weekday:'long',day:'numeric'}))}${d===t?' · hoy':''}</h3>${l.filter(x=>x.date===d).map(x=>moveLi(x,true)).join('')}</div>`).join('')}</section>`).join('')||(between?'':`<p class="mut" style="margin-top:20px">${q||fWeek||fCat||filt!=='todos'?'No hay movimientos con este filtro.':'Aún no hay movimientos este mes.'}</p>`));
}
let fOpen=false; // los filtros se abren con un botón; cerrados, se dice cuáles hay puestos
function mov(){
  const pick=movPick(),on=[filt!=='todos'?filt==='semana'&&wholeAt(view)?'Del mes':FILT[filt][0]:'',fWeek?`Semana ${weeksIn(st,view).findIndex(w=>w.start===fWeek)+1}`:'',fCat].filter(Boolean);
  return `<h1 class="sr">Historial</h1><div class="top row">${monthSel()}${nowBtn()}</div><div class="qs"><input id="q" type="search" aria-label="Buscar" value="${esc(q)}" placeholder="Buscar"><button class="fbtn ${on.length?'on':''}" data-a="fopen" aria-expanded="${fOpen}">${ic('<path d="M4 6h16M7 12h10M10 18h4"/>')}Filtrar${on.length?` (${on.length})`:''}</button></div>
  ${fOpen?`<div class="fpan"><div class="filt" role="group" aria-label="Filtrar">${Object.entries(FILT).map(([k,[n,p]])=>`<button data-a="filt" data-f="${k}" aria-pressed="${k===filt}">${ic(p)}${k==='semana'&&wholeAt(view)?'Del mes':n}</button>`).join('')}</div>${pick}</div>`:''}${on.length?`<div class="row fon"><small>${on.map(esc).join(' · ')}</small><button class="txt" data-a="nofilt">Quitar filtros</button></div>`:''}${(l=>l.length?`<button class="sav row owr" data-a="owes"><span>Te deben</span><b>${eur(sum(l,x=>x.owed))}</b></button>`:'')(debts())}<div id="list">${movList()}</div>`;
}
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
   covered:['Ya lo puedes completar',`Con ${eur(r.use)} de lo que tienes sin asignar llegas al objetivo.`],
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
  return `<section class="pots">${hd('goal','Objetivos',potForm==='new'?'':'<button data-a="potnew">Nuevo</button>')}
  ${u<0?`<p class="note bad">Has repartido ${eur(-u)} más de lo que tienes ahorrado. Saca dinero de alguna parte.</p>`:''}
  <div class="grid">${st.pots.map(p=>{if(potForm===p.id)return potEdit(p);const b=potBal(st,p);return`<div class="pot"><div class="row"><p><strong>${esc(p.name)}</strong>${p.why?`<br><small class="mut">${esc(p.why)}</small>`:''}</p><b>${eur(b)}</b></div>${p.goal?`<div class="bar"><i style="width:${Math.max(0,Math.min(100,b/p.goal*100))}%"></i></div><small class="mut">${b>=p.goal?'Objetivo conseguido':`Faltan ${eur(p.goal-b)} para llegar a ${eur(p.goal)}`}${p.by?` · ${cap(mName(p.by))}`:''}</small>`:''}${plans[p.id]?advice(p,plans[p.id]):''}<div><button data-a="potedit" data-id="${esc(p.id)}">Editar</button></div></div>`}).join('')}
  ${potForm==='new'?potEdit(null):''}<div class="pot"><div class="row"><p><strong>Sin asignar</strong><br><small class="mut">Lo que aún no has repartido</small></p><b class="${u<0?'bad':''}">${eur(u)}</b></div></div></div></section>`;
}
function aho(){
  const t=today(),all=totalSaved(st,t),bk=bank.on?bkBal('a'):null,d=bk===null?0:bk-all,ks=keys().filter(k=>startOf(st,k)<=t).reverse();
  const row=(at,a,n,v)=>`<button class="mv row" ${at}><p class="g">${a}<br><small class="mut">${n}</small></p><b class="${v<0?'bad':''}">${v<0?'−':''}${eur(Math.abs(v))}</b><span class="mut" aria-hidden="true">→</span></button>`;
  return `<div class="row top"><h1>Ahorros</h1></div><div class="hero ahorro"><p class="ht">${ic(FILT.ahorro[1])}Tienes ahorrado</p><p class="big">${eur(all)}</p></div>
  ${bk===null?'':`<div class="sav row bkc">${badge('bank')}<span class="g"><strong>Cuenta de ahorro</strong><br><small class="mut">${d?`${eur(Math.abs(d))} ${d>0?'más':'menos'} que en Orbitra`:'Coincide con Orbitra'}</small></span><b>${eur(bk)}</b></div>`}
  ${potsView()}<section class="sems more">${hd('cal','Mes a mes')}<div class="mm">${ks.map(k=>{const c=calc(st,k,t);return row(`data-a="sum" data-k="${k}"`,cap(mName(k)),c.ended?'Ver el resumen':'Mes en curso',c.saved)}).join('')}${row('data-a="inised"','Ahorros que ya tenías',st.initial?'De antes de usar Orbitra':'Toca si tenías algo de antes',st.initial)}</div></section>`;
}
// ---- Gráficas ----
let span='', // vacío: según se lleve el último mes
  chSel={},cmpA=null,cmpB=null;
const nf0=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',maximumFractionDigits:0,useGrouping:'always'});
function ticks(lo,hi){ // escala con cifras redondas
  if(hi-lo<300)hi=lo+300;const raw=(hi-lo)/3,p=10**Math.floor(Math.log10(raw)),s=Math.max(100,[1,2,5,10].map(x=>x*p).find(x=>x>=raw)),a=Math.floor(lo/s)*s,o=[];
  for(let v=a;v<hi+s;v+=s){o.push(v);if(v>=hi)break}return o;
}
// items: {l etiqueta, v valor, ref marca opcional, t texto al señalarlo}
function chart(id,title,items,line,legend){
  const n=items.length,vs=items.flatMap(x=>x.ref===undefined?[x.v]:[x.v,x.ref]),tk=ticks(line?Math.min(...vs):Math.min(0,...vs),line?Math.max(...vs):Math.max(0,...vs)),lo=tk[0],hi=tk.at(-1),y=v=>(v-lo)/(hi-lo)*100,sel=chSel[id]??n-1,ev=Math.ceil(n/6);
  return `<section class="ch" data-ch="${id}">${hd(line?'line':'bars',title)}<p class="rd" aria-live="polite">${items[sel].t}</p>
  <div class="plot">${tk.map(v=>`<i class="gl ${v===0?'z':''}" style="bottom:${y(v)}%"><small>${nf0.format(v/100)}</small></i>`).join('')}<div class="cols2">
  ${line&&n>1?`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${items.map((x,i)=>`${(i+.5)/n*100},${100-y(x.v)}`).join(' ')}"/></svg>`:''}
  ${items.map((x,i)=>`<button data-a="pt" data-i="${i}" data-t="${esc(x.t)}" aria-pressed="${i===sel}" aria-label="${esc(x.t)}">${line?`<i class="dot" style="bottom:${y(x.v)}%"></i>`:`<i class="br ${x.v<0?'neg':''}" style="bottom:${y(Math.min(0,x.v))}%;height:${Math.abs(x.v)/(hi-lo)*100}%"></i>`}${x.ref===undefined?'':`<i class="rf" style="bottom:${y(x.ref)}%"></i>`}<em>${(n-1-i)%ev?'':x.l}</em></button>`).join('')}</div></div>${legend||''}</section>`;
}
function pick(b){const s=b.closest('.ch');chSel[s.dataset.ch]=+b.dataset.i;s.querySelectorAll('.cols2 button').forEach(x=>x.setAttribute('aria-pressed',x===b));s.querySelector('.rd').textContent=b.dataset.t}
document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'){const b=e.target.closest?.('.cols2 button');if(b&&b.getAttribute('aria-pressed')!=='true')pick(b)}});
function compare(ks,t){
  if(!ks.includes(cmpA))cmpA=ks.at(-1);if(cmpB===cmpA||cmpB&&!ks.includes(cmpB))cmpB=null;if(cmpB===null)cmpB=ks[ks.indexOf(cmpA)-1]||ks.filter(k=>k!==cmpA).at(-1)||'';
  const now=cur(),part=cmpA===now||cmpB===now,day=!part?31:now===t.slice(0,7)?+t.slice(8):0,A=byCat(st,cmpA,day),B=cmpB?byCat(st,cmpB,day):{},tot=o=>sum(Object.values(o),x=>x),ta=tot(A),tb=tot(B),d=ta-tb;
  const names=[...new Set([...Object.keys(A),...Object.keys(B)])].sort((a,b)=>(A[b]||0)-(A[a]||0)||(B[b]||0)-(B[a]||0)),max=Math.max(1,...Object.values(A),...Object.values(B));
  const opt=(s,skip)=>ks.filter(k=>k!==skip).reverse().map(k=>`<option value="${k}" ${k===s?'selected':''}>${cap(dt(k).toLocaleDateString('es-ES',{month:'short'}).replace('.',''))} ${k.slice(0,4)}</option>`).join('');
  const sv=cmpB&&!part?calc(st,cmpA,t).saved-calc(st,cmpB,t).saved:null;
  return `<section class="cmp">${hd('pie','En qué gastas')}<div class="f2"><label for="cmpa">Mes<select id="cmpa">${opt(cmpA)}</select></label>${cmpB?`<label for="cmpb">Comparado con<select id="cmpb">${opt(cmpB,cmpA)}</select></label>`:''}</div>
  <p>${ta?`Has gastado <strong>${eur(ta)}</strong>`:'No hay gastos apuntados'}${cmpB?d?`, ${eur(Math.abs(d))} ${d>0?'más':'menos'} que en ${mName(cmpB)}`:', lo mismo en los dos meses':''}.${sv?` Ahorraste ${eur(Math.abs(sv))} ${sv>0?'más':'menos'}.`:''}${part&&cmpB?` <span class="mut">${day?`Cuenta hasta el día ${day} en los dos meses.`:`${cap(mon(now))} acaba de empezar, así que aún no se pueden comparar.`}</span>`:''}</p>
  ${cmpB&&names.length?`<p class="lg"><i class="a"></i>${cap(mName(cmpA))}<i class="b"></i>${cap(mName(cmpB))}</p>`:''}
  <div>${names.map(c=>`<div class="ct"><div class="row"><span class="ctn">${catIc(c)}${esc(c)}</span><span><b>${eur(A[c]||0)}</b>${cmpB?` <small class="mut">${dt(cmpB).toLocaleDateString('es-ES',{month:'short'}).replace('.','')} ${eur(B[c]||0)}</small>`:''}</span></div><i class="a" style="width:${(A[c]||0)/max*100}%"></i>${cmpB?`<i class="b" style="width:${(B[c]||0)/max*100}%"></i>`:''}</div>`).join('')}</div>
  <small class="mut">Suma lo que pagas con tu dinero de la semana o del mes, los extras y los ahorros. Los gastos fijos van aparte, en Inicio.${cmpB&&wholeAt(cmpA)!==wholeAt(cmpB)?' Un mes va por semanas y el otro entero, pero se comparan igual porque cuenta el gasto total.':''}</small></section>`;
}
function weekTip(W,big,w,b,goal){
  if(!w||w.days<21||!b||!tipsOn())return'';const d=w.avg-b,m=big?Math.abs(d):Math.round(Math.abs(d)*52/12),u=big?'al mes':'por semana';
  return `<p class="tip"><small>${d>b*.05?`<strong>Te pasas de media ${eur(d)} ${u}.</strong> Puedes recortar un poco o darte más dinero ${W?'para el mes':'semanal'}, si el fondo de extras lo permite.`:d<-b*.2&&goal?`<strong>Vas con margen.</strong> Te sobran unos ${eur(-d)} ${u}. Si los guardas, te ayudarán a llegar a «${esc(goal)}».`:d<-b*.2?`<strong>Vas con margen.</strong> Te sobran unos ${eur(-d)} ${u}. Podrías subir el ahorro fijo hasta ${eur(m)} al mes, o gastar algo más sin problema.`:`<strong>Tu dinero ${W?'del mes':'semanal'} encaja con lo que gastas.</strong> No hace falta tocar nada.`}</small></p>`;
}
function gra(){
  const t=today(),ks=keys().filter(k=>startOf(st,k)<=t);if(!ks.length)return '<h1>Gráficas</h1><p class="mut" style="margin-top:16px">Aquí verás tu evolución cuando empiece el primer mes que has preparado.</p>';
  const last=st.months[ks.at(-1)],W=isWhole(last);span=span||(W?'meses':'semanas');const wk=span==='semanas',a=periods(st,t,span,12),avg=weekAvg(st,t),mix=a.some(p=>p.left===null),big=!wk&&W,w=avg&&big?{...avg,avg:Math.round(avg.avg*lastDay(ks.at(-1))/7)}:avg,bud=big?last.whole:last.weekly,u=big?'al mes':'por semana',mo=k=>dt(k).toLocaleDateString('es-ES',{month:'short'}).replace('.','');
  const nm=p=>wk?p.start===p.end?dShort(p.start):`${dShort(p.start)} a ${dShort(p.end)}`:cap(mName(p.k)),lb=p=>wk?dShort(p.start).replace('.',''):mo(p.k),rd=p=>p.open?wk?'Esta semana':'Este mes':nm(p);
  return `<div class="row top"><h1>Gráficas</h1></div>${compare(ks,t)}<div class="seg to grs" role="group" aria-label="Agrupar por">${['semanas','meses'].map(s=>`<button data-a="span" data-s="${s}" aria-pressed="${s===span}">Por ${s}</button>`).join('')}</div>
  ${chart('tot','Total ahorrado',a.map(p=>({l:lb(p),v:p.total,t:`${rd(p)}: ${eur(p.total)}`})),true)}
  ${wk?'':chart('sav','Ahorrado cada mes',a.map(p=>({l:lb(p),v:p.saved,t:`${rd(p)}: ${eur(p.saved)}`})))}
  ${chart('sp',wk?'Gastado cada semana':'Gastado cada mes',a.map(p=>({l:lb(p),v:p.spent,...(wk?{ref:p.budget}:{}),t:`${rd(p)}: ${eur(p.spent)}${wk?` de ${p.left===null?'unos ':''}${eur(p.budget)}`:''}`})),false,wk?'<p class="lg"><i class="a"></i>Gastado<i class="r"></i>Dinero de esa semana</p>'+(mix?'<p class="mut"><small>En los meses que llevas enteros, la marca es la parte del mes que tocaría a esa semana.</small></p>':''):'')}
  ${wk||W?`<div class="sumr"><div><small>${big?'Gastas en el día a día':'Gastas de media'}</small><b>${w?eur(w.avg):'—'}</b><small class="mut">${u}${big?', de media':''}</small></div><div><small>${W&&wk?'Te das el equivalente a':'Te das'}</small><b>${eur(bud)}</b><small class="mut">${u}</small></div></div>${weekTip(W,big,w,bud,(p=>st.pots.find(x=>p[x.id]?.state==='short')?.name)(goalPlans(st,t)))}`:''}
  ${[...new Set(ks.map(k=>k.slice(0,4)))].reverse().filter(y=>yearSum(st,y,t).n>1).map(y=>`<button class="sav row" data-a="year" data-y="${y}"><span>Resumen de ${y}</span><span aria-hidden="true">→</span></button>`).join('')}`;
}
// ---- Ajustes: tres grupos de filas que se abren. A la derecha, cómo está cada cosa. ----
const icoGear='<path d="M10.2 5.2L10.4 2.5L13.6 2.5L13.8 5.2L15.5 5.9L17.6 4.2L19.8 6.4L18.1 8.5L18.8 10.2L21.5 10.4L21.5 13.6L18.8 13.8L18.1 15.5L19.8 17.6L17.6 19.8L15.5 18.1L13.8 18.8L13.6 21.5L10.4 21.5L10.2 18.8L8.5 18.1L6.4 19.8L4.2 17.6L5.9 15.5L5.2 13.8L2.5 13.6L2.5 10.4L5.2 10.2L5.9 8.5L4.2 6.4L6.4 4.2L8.5 5.9z"/><circle cx="12" cy="12" r="3"/>';
const THEMES={light:'Claro',dark:'Oscuro',auto:'Automático'};
const row1=(k,i,t,v,body,force)=>`<details data-k="a-${k}" ${force||opened['a-'+k]?'open':''}><summary class="row"><span class="g">${badge(i)}${t}</span><small class="mut" id="v-${k}">${v}</small></summary><div class="ab">${body}</div></details>`;
const aju=()=>`<div class="aj">
<section aria-labelledby="ag1"><h2 id="ag1">Conexiones</h2>
 ${row1('drive','cloud','Google Drive',drive.on?'Conectado':'Sin conectar',`${!drive.ready?'<p>Falta el ID de cliente de Google en el archivo config.js. Hasta entonces, los datos se guardan solo en este dispositivo.</p>':drive.on?`<p>Conectado<span id="synm">${drive.email?' con '+esc(drive.email):''}</span>. Tus datos están en el archivo <strong>orbit-datos.json</strong> de tu Drive.</p><p class="mut" id="synn" role="status"></p><div class="btns"><button data-a="syn">Sincronizar ahora</button><button data-a="goff">Desconectar</button></div><p class="mut"><small>«Desconectar» afecta a este dispositivo. Para retirar el permiso en todos, entra en <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">tu cuenta de Google</a>.</small></p>`:'<p>Ahora tus datos están solo en este dispositivo. Conéctalo para ver lo mismo en el PC y en el móvil. Orbitra solo podrá ver el archivo que ella misma cree.</p><button class="pri" data-a="glogin">Conectar con Google Drive</button>'}`)}
 ${drive.ready?row1('cal','cal','Avisos en Calendar',drive.cal?'Activados':'Desactivados',calSet()):''}
 ${row1('bank','bank','Banco',bank.on?esc(bank.name||'Conectado'):beta,bankSet())}</section>
<section aria-labelledby="ag2"><h2 id="ag2">Tus datos</h2>
 ${row1('save','save','Copia de seguridad','',`${downloads?'<button class="pri" data-a="exp">Descargar copia</button>':''}<label for="imp">Restaurar una copia<input type="file" id="imp" accept=".json,application/json"></label>${pending?`<div class="note"><p>La copia tiene ${Object.keys(pending.months).length} meses y ${pending.moves.filter(x=>!x.del).length} movimientos. Sustituirá todo lo que hay ahora.</p><div class="row"><button data-a="impno">Cancelar</button><button class="pri" data-a="impyes">Sustituir</button></div></div>`:''}`,!!pending)}
 <button class="arow row" data-a="wipe"><span class="g">${badge('bin')}Borrar datos</span><small class="mut">Eliges qué</small></button></section>
<section aria-labelledby="ag3"><h2 id="ag3">La aplicación</h2>
 ${row1('theme','theme','Aspecto',THEMES[theme.choice],`<fieldset class="seg t3" aria-label="Tema">${[['light','Claro'],['dark','Oscuro'],['auto','Automático']].map(([k,v])=>`<label><input type="radio" name="theme" value="${k}" ${theme.choice===k?'checked':''}><span>${v}</span></label>`).join('')}</fieldset><p class="mut"><small>«Automático» usa el tema de tu móvil o PC. Se elige en cada dispositivo.</small></p>`)}
 ${row1('tip','tip','Consejos',tipsOn()?'Se muestran':'Ocultos',`<label class="chk"><input type="checkbox" id="tips" ${tipsOn()?'checked':''}><p>Mostrar consejos en los objetivos y en Gráficas</p></label><p class="mut"><small>Son orientativos y no cambian nada de tus datos.</small></p>`)}
 ${row1('help','help','Tutorial y novedades','Versión '+VER,`<p class="mut"><small>Un recorrido de un minuto por cada apartado, con datos inventados. No cambia nada de lo tuyo.</small></p><div class="btns"><button data-a="tour">Ver el tutorial</button><button data-a="bnews">Novedades de la ${VER}</button></div>`)}</section></div>
 <p class="mut aend"><small>Orbitra es una app personal para llevar tus gastos y ahorros. No es un banco, no pide contraseñas ni datos de tarjetas. <a href="privacidad.html">Privacidad</a> · <a href="condiciones.html">Condiciones</a></small></p>`;
// Abre Ajustes por un apartado concreto.
function goSet(k){opened['a-'+k]=true;openConf();const e=$(`#conf [data-k="a-${k}"]`);if(e){e.scrollIntoView({block:'center'});e.querySelector('summary').focus({preventScroll:true})}}
// Ajustes es una ventana propia. Lo que se abre desde ella (banco, borrar, tutorial) sale encima y al cerrarlo se vuelve a Ajustes.
const conf=$('#conf'),drawConf=()=>{const y=conf.scrollTop;$('#cfb').innerHTML=aju();conf.scrollTop=y};
function openConf(){drawConf();if(!conf.open){conf.append($('#toast'));conf.showModal();conf.scrollTop=0;conf.querySelector('.x').focus({preventScroll:true})}showState()}
const shutConf=()=>{if(conf.open)conf.close()};
conf.addEventListener('close',()=>{document.body.append($('#toast'));$('#cfb').innerHTML='';pending=null});
// ---- Borrar datos: se elige qué, se confirma y se puede deshacer unos segundos. ----
let wp=null; // lo elegido: {m: mes o '*', months, moves, pots, initial, bank, cal}
function wipeList(){
  const n=st.moves.filter(x=>!x.del).length,k=keys().length,l=[];
  if(k)l.push(['months','Meses',`${k===1?'1 mes':`${k} meses`}, con su reparto, gastos fijos y movimientos`]);
  if(n)l.push(['moves','Todos los movimientos',`${n===1?'1 gasto o ingreso':`${n} gastos e ingresos`}. Los meses se quedan`]);
  if(st.pots.length)l.push(['pots','Objetivos',`${st.pots.length===1?'1 objetivo':`${st.pots.length} objetivos`}. Su dinero queda sin asignar`]);
  if(st.initial)l.push(['initial','Ahorros que ya tenías',eur(st.initial)]);
  if(bank.S.key)l.push(['bank','Conexión con el banco','Se retira el permiso. No se puede deshacer']);
  if(drive.cal)l.push(['cal','Avisos en Google Calendar','Se borra el calendario «Orbitra»']);
  return l;
}
// Cómo quedarían los datos.
function wiped(w){
  const all=w.months&&w.m==='*',o={...st,draft:null,skip:{...st.skip}},drop=x=>w.moves||all||w.months&&monthOf(st,x.date)===w.m;
  for(const x of st.moves)if(!x.del&&x.bank&&drop(x))o.skip[x.bank]=1;
  o.moves=st.moves.filter(x=>!drop(x));if(w.months)o.months=all?{}:Object.fromEntries(Object.entries(st.months).filter(([k])=>k!==w.m));
  if(w.pots)o.pots=[];if(w.initial)o.initial=0;if(all&&w.bank)o.skip={};return o;
}
function wipeSheet(sure){
  const D=$('#sheet'),l=wipeList(),all=wp.months&&wp.m==='*',on=k=>wp[k]||k==='moves'&&all,pick=l.filter(([k])=>on(k)&&!(k==='moves'&&all)),head=t=>`<div class="row"><h2 id="shh">${t}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>`;
  const a=totalSaved(st,today()),b=totalSaved(wiped(wp),today()),name=([k,t])=>k==='months'&&!all?`${cap(mName(wp.m))} y sus movimientos`:k==='months'?'Todos los meses y sus movimientos':t;
  D.innerHTML=!l.length?`<div class="sumd">${head('Borrar datos')}<p class="fok">No hay nada que borrar.</p></div>`:sure?`<div class="sumd">${head('¿Seguro que quieres borrarlo?')}<ul class="wl2">${pick.map(x=>`<li>${name(x)}</li>`).join('')}</ul>
   ${a!==b?`<p class="note"><small>Tus ahorros pasarán de ${eur(a)} a ${eur(b)}.</small></p>`:''}${drive.on&&pick.some(([k])=>!['bank','cal'].includes(k))?'<p class="mut"><small>También se borrará de tu Drive y de tus otros dispositivos.</small></p>':''}
   ${downloads?'<button data-a="exp">Descargar una copia antes</button>':''}<div class="row"><button data-a="wipeback">Cancelar</button><button class="del" data-a="wipeyes">Sí, borrar</button></div></div>`
  :`<div class="sumd">${head('¿Qué quieres borrar?')}<div class="wps">${l.map(([k,t,x])=>`<label class="chk"><input type="checkbox" data-w="${k}" ${on(k)?'checked':''} ${k==='moves'&&all?'disabled':''}><span><strong>${t}</strong><small class="mut">${x}</small></span></label>${k==='months'&&wp.months&&keys().length>1?`<select id="wm" aria-label="Qué meses"><option value="*">Todos los meses</option>${keys().reverse().map(k=>`<option value="${k}" ${k===wp.m?'selected':''}>Solo ${mName(k)}</option>`).join('')}</select>`:''}`).join('')}</div>
   ${l.length>1?`<button class="txt" data-a="wipeall">${l.every(([k])=>on(k))&&(!wp.months||all)?'No marcar nada':'Marcar todo'}</button>`:''}<div class="row"><button data-a="shut">Cancelar</button><button class="del" data-a="wipego" ${pick.length?'':'disabled'}>Borrar</button></div></div>`;
  if(!D.open){D.showModal();D.querySelector('.x').focus({preventScroll:true})}
}
function wipeDo(){
  const w=wp,old=st,data=w.months||w.moves||w.pots||w.initial;wp=null;shut();
  if(data){st=wiped(w);if(!keys().length){shutConf();tab='mes';for(const k of['orbit-bell','orbit-sum','orbit-early'])localStorage.removeItem(k)}view=null;save()}
  const jobs=[];if(w.bank)jobs.push(dropBank().then(ok=>ok?'':BKLEFT));if(w.cal)jobs.push(drive.calOff().then(ok=>ok?'':'No se ha podido borrar el calendario «Orbitra». Bórralo desde Google Calendar.'));
  render();scrollTo(0,0);if(data)toast('Datos borrados',()=>{const {cal,link}=st;st=old;if(w.cal)st.cal=cal;st.link=link},'Deshacer',12000);
  Promise.all(jobs).then(r=>{const m=r.filter(Boolean).join(' ');if(jobs.length&&!data||m){render();toast(m||'Conexión borrada',null,'',m?12000:6000)}});
}
const WIPE={wipe(){wp={m:'*'};wipeSheet()},wipego:()=>wipeSheet(true),wipeback:()=>wipeSheet(),wipeyes:wipeDo,
  wipeall(){const l=wipeList(),off=l.every(([k])=>wp[k]||k==='moves'&&wp.months)&&(!wp.months||wp.m==='*');wp={m:'*'};if(!off)for(const [k] of l)wp[k]=true;wipeSheet()}};
// ---- Campanita: todo lo pendiente y las novedades de cada versión ----
// Lo leído se guarda en cada dispositivo. Cada aviso tiene un identificador que cambia cuando pasa algo nuevo.
const VER=NEWS[0].v,icoBell='<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 21h4"/>';
const bellGet=()=>{try{return JSON.parse(localStorage.getItem('orbit-bell'))||{}}catch(e){return{}}},bellPut=o=>{try{localStorage.setItem('orbit-bell',JSON.stringify({...bellGet(),...o}))}catch(e){}};
let newer=''; // versión publicada mientras la app estaba abierta
function notices(){
  const t=today(),c=cur(),p=addMonth(c,-1),l=[],add=(id,i,h,x,at)=>l.push({id,i,h,x,at}),m=st.months[c],pm=st.months[p],B=bank.S,bn=bank.on?news():[],seen=bkSeen(bn);
  if(newer)add('v/'+newer,'save',`Versión ${newer} disponible`,'Toca para actualizar Orbitra.','data-a="breload"');
  if(['auth','bad','api'].includes(drive.state))add('d/'+drive.state,'cloud',STATE[drive.state],'Tus cambios no se están guardando en Google Drive.','data-a="syn"');
  if(drive.cal&&['api','auth'].includes(drive.calErr))add('k/'+drive.calErr,'cal','Google Calendar no se actualiza',calState(),'data-a="bset" data-k="cal"');
  if(bank.on){
    const n=m?bn:[],d=bank.until?daysTo(t,bank.until.slice(0,10)):99;
    if(B.err==='permiso'||d<=7)add('p/'+bank.until,'bank',B.err==='permiso'||d<0?'El permiso del banco ha caducado':`El permiso del banco caduca ${d===0?'hoy':d===1?'mañana':`en ${d} días`}`,'Renuévalo para seguir viendo tus movimientos.','data-a="bkset"');
    if(!B.err&&accs().filter(c=>c.y!=='CARD').length>1&&!accs().some(c=>st.acc[c.h]))add('h/'+accs().length,'bank','Di para qué es cada cuenta','Así el saldo de ahorros no se mezcla con el de gastar.','data-a="bset" data-k="bank"');
    for(const x of n)if(x.fixed?.sub&&!x.fixed.year&&x.amount>x.fixed.amount)add(`u/${x.id}`,'bill',`${esc(x.fixed.name)} ha subido de precio`,`De ${eur(x.fixed.amount)} a ${eur(x.amount)}. Revísalo en los movimientos del banco.`,'data-a="bkopen"');
    if(n.length)add('b/'+hex(n.map(x=>x.id).sort().join()),'bank',n.length===1?'1 movimiento nuevo del banco':`${n.length} movimientos nuevos del banco`,'Di de dónde sale cada uno.','data-a="bkopen"');
  }
  const py=bank.on?payday(st,seen,t):null;if(py)add(`y/${py.k}/${py.amount}`,'purse',`Ha llegado tu nómina: ${eur(py.amount)}`,`Toca para preparar ${mName(py.k)} con ese importe.`,`data-a="pay" data-k="${py.k}" data-v="${py.amount}"`);
  if(!m&&py?.k!==c&&keys().some(k=>k<c))add('m/'+c,'cal',`Toca preparar ${mName(c)}`,'Hasta entonces, tus gastos se apuntan en el mes anterior.',`data-a="month" data-k="${c}"`);
  const e=earlyFor(),q=addMonth(c,1);if(e)add('e/'+e,'purse',`¿Qué dinero usas hasta el 1 de ${mon(e)}?`,'El que te queda de antes o el del mes nuevo.',`data-a="bearly" data-k="${e}"`);
  if(m&&py?.k!==q&&c===t.slice(0,7)&&t.slice(8)>='20'&&!st.months[q])add('q/'+q,'cal',`Ya puedes preparar ${mName(q)}`,'Cuando cobres, reparte la nómina nueva.',`data-a="month" data-k="${q}"`);
  for(const r of upcoming(st,t))add(`r/${r.f.id}/${r.on}`,'bill',`${esc(r.f.name)} ${r.f.sub?'se renueva':'se paga'} ${r.days===0?'hoy':r.days===1?'mañana':`en ${r.days} días`}`,`${cap(dt(r.on).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}))} · ${eur(r.f.year||r.f.amount)}`,`data-a="bfix" data-id="${esc(r.f.id)}"`);
  const w=toConfirm(st,t);if(w.length)add(`w/${w.at(-1).k}/${w.at(-1).start}`,'purse',w.length>1?`${w.length} ${w.some(x=>wholeAt(x.k))?'periodos':'semanas'} por confirmar`:wholeAt(w[0].k)?`Confirma lo que sobró en ${mon(w[0].k)}`:'Confirma lo que sobró de la semana',`${w.length>1?'La primera':'Parece que'} ${w.length>1?'dejó':'sobraron'} ${eur(w[0].left)}. Compruébalo y pásalo a ahorros.`,'data-a="bweek"');
  if(m&&m.carry==null){const x=calc(st,c,t).extraLeft;if(x<0)add('x/'+c,'tip',`Te faltan ${eur(-x)} este mes`,'Mira las formas de arreglarlo.','data-a="rescue"')}
  if(pm){const s=calc(st,p,t);if(m&&s.ended&&s.extraLeft<0&&pm.carry==null)add('c/'+p,'purse',`En ${mon(p)} faltaron ${eur(-s.extraLeft)}`,'Elige de dónde salen.',`data-a="short" data-k="${p}"`);
    if(s.ended&&!w.some(x=>x.k===p))add('s/'+p,'bars',`Resumen de ${mon(p)}`,s.saved>0?`Ahorraste ${eur(s.saved)}. Mira en qué se fue el dinero.`:'Mira en qué se fue el dinero.',`data-a="sum" data-k="${p}"`)}
  const ow=debts();if(ow.length)add('o/'+hex(ow.map(x=>x.id+x.owed).sort().join())+'/'+Math.floor(daysTo(ow.at(-1).date,t)/7),'purse',`Te deben ${eur(sum(ow,x=>x.owed))}`,[...new Set(ow.map(x=>esc(x.who||x.note||x.cat||'Gasto')))].slice(0,3).join(', ')+'. Toca cuando te lo devuelvan.','data-a="owes"');
  for(const r of subs(seen).slice(0,2))add('j/'+r.id,'bill',`¿«${esc(r.name)}» es un pago de cada mes?`,`${eur(r.amount)}. Puedes pasarlo a gastos fijos.`,`data-a="sub" data-id="${r.id}"`);
  const ly=String(+t.slice(0,4)-1);if(t.slice(5,7)==='01'&&yearSum(st,ly,t).n>1)add('z/'+ly,'bars',`Tu resumen de ${ly}`,'Lo que has ahorrado y en qué se fue más dinero.',`data-a="year" data-y="${ly}"`);
  if(drive.ready&&!drive.on&&st.moves.length>9)add('l/'+c,'save','Tus datos están solo en este dispositivo','Si lo pierdes, se pierden. Descarga una copia o conecta Google Drive.','data-a="bset" data-k="save"');
  return l;
}
// Sin leer: ni visto en la campanita, ni abierto antes desde Inicio.
function unread(l){
  const seen=new Set(bellGet().ids||[]);let sm='';try{sm=localStorage.getItem('orbit-sum')||''}catch(e){}
  return new Set(l.filter(n=>!seen.has(n.id)&&!(n.id[0]==='s'&&sm>=n.id.slice(2))).map(n=>n.id));
}
const newsNew=()=>bellGet().ver!==VER;
function drawBell(){
  const b=$('#bell');if(!b||!view)return;const l=notices(),n=unread(l).size+(newsNew()?1:0),todo=!n&&l.some(x=>!'rslojz'.includes(x.id[0]));
  b.innerHTML=ic(icoBell)+(n?`<i aria-hidden="true">${n>9?'9+':n}</i>`:todo?'<i class="dot"></i>':'');b.setAttribute('aria-label',n?`Avisos, ${n} sin leer`:todo?'Avisos, hay cosas pendientes':'Avisos');
}
const newsHtml=(r,open)=>`<details class="nw" ${open?'open':''}><summary class="row"><span>Versión ${r.v}</span><small class="mut">${dShort(r.d)} ${r.d.slice(0,4)}</small></summary>${[['nuevo','Nuevo'],['mejor','Mejoras'],['fix','Corregido']].filter(([k])=>r[k]?.length).map(([k,h])=>`<p class="nt ${k}">${h}</p><ul>${r[k].map(x=>`<li>${x}</li>`).join('')}</ul>`).join('')}</details>`;
function bellSheet(only){
  const D=$('#sheet'),l=notices(),u=unread(l),fresh=newsNew();if(D.open)shut();
  const row=n=>`<button type="button" class="mi ${u.has(n.id)?'un':''}" ${n.at} data-n="1"><span class="mic">${ic(SI[n.i])}</span><span class="g"><strong>${n.h}</strong><small class="mut">${n.x}</small></span>${u.has(n.id)?'<span class="sr">Sin leer</span>':''}</button>`;
  D.innerHTML=`<div class="sumd"><div class="row"><h2 id="shh">${only?'Novedades':'Avisos'}</h2><button type="button" class="x" data-a="shut" aria-label="Cerrar">✕</button></div>${only?'':`${l.length?`<div class="mis">${l.map(row).join('')}</div>`:'<p class="fok">Todo al día. No tienes avisos.</p>'}<h3 class="nh">Novedades${fresh?' <span class="tag">Sin leer</span>':''}</h3>`}<div class="nws">${NEWS.map((r,i)=>newsHtml(r,!i&&(only||fresh||!l.length))).join('')}</div></div>`;
  bellPut({ver:VER,...(only?{}:{ids:l.map(n=>n.id)})});drawBell();D.showModal();D.scrollTop=0;D.querySelector('.x').focus({preventScroll:true});
}
const BELL={
  bnews:()=>bellSheet(true),breload:()=>location.reload(),
  bweek(){wkUndo=null;wkEdit=false;weekSheet()},bearly:b=>earlySheet(b.dataset.k),
  bset:b=>goSet(b.dataset.k),
  bfix(b){tab='mes';view=st.months[cur()]?cur():view;opened.fx=true;render();const s=`.fxr[data-fid="${CSS.escape(b.dataset.id)}"]`;$(s)?.scrollIntoView({block:'center'});glow(s)}
};
// Tras actualizarse avisa una vez. A quien empieza de cero no se le cuentan novedades.
function tellNews(){
  if(!keys().length)return bellPut({ver:VER});const g=bellGet();if(g.ver===VER||g.told===VER)return;
  bellPut({told:VER});toast(`Orbitra, actualizada a la versión ${VER}`,()=>bellSheet(true),'Ver novedades',8000);
}
// Se publicó una versión con la app abierta: se avisa y la persona decide cuándo recargar.
async function checkNewer(){
  try{const v=/v:'([\d.]+)'/.exec(await(await fetch('news.js',{cache:'no-store'})).text())?.[1];if(!v||v===VER||v===newer)return;newer=v;drawBell();if(!$('#sheet').open)toast(`Ya está la versión ${v} de Orbitra`,()=>location.reload(),'Actualizar',12000)}catch(e){}
}
function render(){
  const old=shown===tab+view+!!st.draft?heroes():null;
  pickView();const wz=!!st.draft||!view;if(!view&&!st.draft)st.draft={step:0,key:null,...fill(null,null)};
  $('#nav').hidden=wz;
  const tb=(k,v,p)=>`<button data-a="tab" data-t="${k}" ${k===tab?'aria-current="page"':''}>${ic(p)}${v}</button>`;
  $('#nav .wrap').innerHTML=tb('mes','Inicio','<path d="M4 11l8-7 8 7v9H4z"/>')+tb('aho','Ahorros','<path d="M4 8h16v11H4zM4 8l11-4v4M16 13.5h.01"/>')+(view?`<button class="add" data-a="new">${ic('<path d="M12 5v14M5 12h14"/>')}<span>Añadir</span></button>`:'')+tb('mov','Historial','<path d="M5 6h14M5 12h14M5 18h9"/>')+tb('gra','Gráficas','<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>');
  app.innerHTML=(canSave?'':'<p class="note bad" role="alert" style="margin-bottom:16px">Este dispositivo no está guardando los datos. Lo que apuntes se perderá al cerrar.</p>')+(wz?wizard():{mes,mov,aho,gra}[tab]());
  $('#hdr').hidden=wz;$('#gear').innerHTML=ic(icoGear);if(conf.open)drawConf();live();showState();shown=tab+view+!!st.draft;if(old)settle(old);
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,d=st.draft;if(b.dataset.n&&b.classList.contains('mi'))shut();
  if(a==='tab'){const go=tab!==b.dataset.t;tab=b.dataset.t;wkEdit=false;potForm=null;render();scrollTo(0,0);if(go)appear(app)}
  else if(a==='bell')bellSheet();
  else if(a==='conf')openConf();
  else if(a==='confx')shutConf();
  else if(BELL[a])BELL[a](b);
  else if(a==='tour')tour.open($('#sheet'),shut,st.draft?'Empezar':'Terminar');
  else if(a==='afford')affordSheet();
  else if(a==='affadd'){const {n,src,c}=b.dataset;shut();openSheet(null);if(c)setCat(c,true);$('#amt').value=plain(+n);$(`[name=src][value=${src}]`).checked=true;syncSheet();$('#note').focus()}
  else if(a==='rescue')rescueSheet();
  else if(a==='begin'){d.go=1;save();render();scrollTo(0,0);appear(app.firstElementChild)}
  else if(a==='gcal')drive.login(true);
  else if(a==='caloff'){b.disabled=true;drive.calOff().then(ok=>{render();toast(ok?'Avisos quitados de Google Calendar':'Avisos desactivados. Borra el calendario «Orbitra» desde Google Calendar')})}
  else if(BANK[a])BANK[a](b);
  else if(a==='short')shortSheet(b.dataset.k);
  else if(a==='carry')setCarry(b.dataset.k,+b.dataset.v);
  else if(a==='lowsave')lowerSaving(+b.dataset.n);
  else if(a==='affgoal'){const n=+b.dataset.n;shut();tab='aho';potForm='new';render();$('#pg').value=plain(n);$('#pb').value=addMonth(cur(),3);$('#potform').scrollIntoView({block:'center'});$('#pn').focus({preventScroll:true})}
  else if(a==='sum')sumSheet(b.dataset.k);
  else if(a==='wkall'){wkAll=!wkAll;render();$('.wka')?.focus({preventScroll:true})}
  else if(a==='fopen'){fOpen=!fOpen;render();$('.fbtn').focus({preventScroll:true})}
  else if(a==='cats'){shut();tab='gra';cmpA=b.dataset.k;cmpB=null;render();scrollTo(0,0)}
  else if(OWE[a])OWE[a](b);
  else if(a==='inised')iniSheet();
  else if(a==='sub')subSheet(b.dataset.id);
  else if(a==='subyes'||a==='subno')subPut(b.dataset.id,a==='subyes');
  else if(a==='year')yearSheet(b.dataset.y);
  else if(a==='pay'){shut();if(!st.draft)startWizard(null);choose(b.dataset.k);st.draft.salary=plain(+b.dataset.v);save();render();scrollTo(0,0)}
  else if(a==='sumok')applyProposal(b.dataset.k);
  else if(a==='wkno'||a==='wkback'){wkEdit=a==='wkno';weekSheet()}
  else if(a==='wkundo'){wkUndo?.go();wkUndo=null;save();render();weekSheet()}
  else if(a==='wkok'){const x=e.clientX||innerWidth/2,y=e.clientY||innerHeight/2;confirmWeek(toConfirm(st,today())[0]);stars(x,y)}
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
  else if(a==='nofilt'){fWeek=fCat='';filt='todos';render();$('.fbtn').focus({preventScroll:true})}
  else if(a==='newfix')openSheet(null,null,true);
  else if(a==='editfx')openSheet(null,null,st.months[view].fixed.find(f=>f.id===b.dataset.id));
  else if(a==='delfx')dropFixed();
  else if(a==='now'){view=cur();render();scrollTo(0,0)}
  else if(a==='shut')shut();
  else if(a==='glogin')drive.login();
  else if(a==='goff'){drive.off();render();toast('Desconectado. Los datos siguen aquí y en tu Drive')}
  else if(a==='syn'){if(drive.state==='auth')drive.login();else drive.sync()}
  else if(a==='menu')menuSheet();
  else if(a==='early')doEarly(b.dataset.k,today());
  else if(a==='left')leftSheet(b.dataset.k);
  else if(a==='early1')doEarly(b.dataset.k,'');
  else if(a==='earlyno'){try{localStorage.setItem('orbit-early',b.dataset.k)}catch(x){}shut();render();toast('De acuerdo. Lo tienes en el botón de los tres puntos')}
  else if(a==='month+'){shut();startWizard(null);scrollTo(0,0)}
  else if(a==='edit'){shut();startWizard(view);scrollTo(0,0)}
  else if(a==='month'){shut();if(!st.draft)startWizard(null);choose(b.dataset.k);scrollTo(0,0)}
  else if(a==='next'){const s=d.step;next();if(st.draft?.step!==s)appear(app.firstElementChild)}
  else if(a==='back'){d.step--;save();render();appear(app.firstElementChild)}
  else if(a==='cancel'){st.draft=null;save();render()}
  else if(a==='addfix'){d.fixed.push({id:uid(),name:'',amount:'',paid:false});save();render();$('#fn'+(d.fixed.length-1)).focus()}
  else if(a==='delfix'){d.fixed.splice(+b.dataset.i,1);save();render()}
  else if(a==='del'){const m=st.moves.find(x=>x.id===b.dataset.id);shut();m.del=true;m.upd=Date.now();if(m.bank)st.skip[m.bank]=1;save();render();toast('Movimiento borrado',()=>{m.del=false;m.upd=Date.now();if(m.bank)delete st.skip[m.bank]})}
  else if(WIPE[a])WIPE[a]();
  else if(a==='impno'){pending=null;if(view)drawConf();else shutConf()}
  else if(a==='impyes'){st={...pending,skip:{...st.skip,...pending.skip},...(pending.cal||st.cal?{cal:pending.cal||st.cal}:{}),link:st.link,acc:{...pending.acc,...st.acc}};shutConf();view=null;tab='mes';save();render();toast('Copia restaurada')}
  else if(a==='file')download(b);
  else if(a==='exp'){try{await downloads.save({filename:'orbitra-copia-'+today()+'.json',data:JSON.stringify({...st,draft:null,link:undefined},null,1)})}catch(x){toast('No se ha descargado la copia')}}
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
  const txt='Pasado a ahorros: '+eur(w.left-(adj||0)),go=()=>{m.ok=m.ok.filter(s=>s!==w.start);m.upd=Date.now();if(x){x.del=true;x.upd=Date.now()}};
  wkEdit=false;save();render();if(toConfirm(st,today()).length){wkUndo={txt,go};weekSheet()}else{wkUndo=null;if($('#sheet').open)shut();toast(txt,go)}
}
function choose(k){const ks=keys(),src=st.months[k]||st.months[ks.filter(x=>x<k).at(-1)||ks.at(-1)];if(st.draft.key!==k)Object.assign(st.draft,src||st.draft.key===null?fill(k,src):{});st.draft.key=k;st.draft.step=1;save();render()}
document.addEventListener('click',e=>{const D=e.target.closest('summary')?.parentElement;if(!D?.dataset.k)return;if(D.name)document.querySelectorAll(`details[name="${D.name}"]`).forEach(x=>opened[x.dataset.k]=false);opened[D.dataset.k]=!D.open;if(!D.open)requestAnimationFrame(()=>[...D.children].slice(1).forEach(appear))});
// Se cierra solo si se pulsa y se suelta fuera: ni en el borde interior ni al arrastrar para seleccionar texto.
let downOut=false;const outside=e=>{const r=e.target.getBoundingClientRect();return (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};
for(const [D,end] of[[$('#sheet'),shut],[conf,shutConf]]){D.addEventListener('pointerdown',e=>{downOut=e.target===D&&outside(e)});D.addEventListener('click',e=>{if(downOut&&e.target===D&&outside(e))end();downOut=false})}
$('#sheet').addEventListener('close',()=>{editId=editFx=null});
document.addEventListener('input',e=>{const t=e.target,d=st.draft,er=$('#err');if(er)er.textContent='';if(t.id==='bkq')return drawBanks();if(t.id==='bklink'&&bkCode.test(t.value)){bkOld=t.value;return void bankSubmit(1)}
  if(t.dataset.d){d[t.dataset.d]=t.value.trim();if(t.dataset.d==='weekly')d.whole='';if(t.dataset.d==='whole')d.weekly='';save();live()}
  else if(t.dataset.f){d.fixed[+t.dataset.f][t.dataset.p]=t.dataset.p==='amount'?t.value.trim():t.value;if(t.dataset.p==='date')delete d.fixed[+t.dataset.f].from;save();live()}
  else if(t.id==='note'&&$('#cats')){drawSugs();const h=!catOwn&&habits(st,today()).find(h=>h.note.toLowerCase()===t.value.trim().toLowerCase());if(h&&h.cat)setCat(h.cat,false)}
  else if(t.id==='afa')drawAfford();
  else if((t.id==='amt'||t.id==='fleft')&&$('#per'))fixHint();
  else if(t.id==='amt'&&$('#leftp'))leftTip();
  else if(t.id==='q'){q=t.value;$('#list').innerHTML=movList()}
});
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='bkpem'){if(t.files[0]){bkFile=t.files[0];t.value='';bankSubmit(2)}return} // vaciarlo deja elegir otra vez el mismo archivo
  if(t.id==='afc'||t.name==='aff'||t.name==='afn'){if(t.name==='aff')affOwn=true;if(t.id==='afc'&&!affOwn&&t.value)$(`[name=aff][value=${usualFreq(st,t.value)}]`).checked=true;drawAfford();if(val($('#afa').value))$('#afr').scrollIntoView({block:'nearest'});return}
  if(t.dataset.bkc){bkCat[t.dataset.bkc]=t.value;return}
  if(t.name==='kind'||t.name==='src'||t.name==='to'||t.id==='pot'||t.id==='ow'||t.id==='per'||t.name==='fk'||t.id==='fskip'||t.id==='fdate'||t.id==='date'){syncSheet();if(t.id==='ow'&&t.checked)$('#owa').focus()}
  else if(t.dataset.acc){const h=t.dataset.acc,v=t.value,was=roleOf(h);st.acc[h]=v;save();render();$(`[data-acc="${CSS.escape(h)}"][value=${v}]`)?.focus({preventScroll:true});if(was==='n'&&v!=='n')bank.read()}
  else if(t.name==='mode'){const d=st.draft,n=daily(d);d.mode=t.value;
    // La primera vez se propone la cantidad equivalente, en euros justos.
    if(t.value==='mes'&&!d.whole&&n)d.whole=plain(down1(n));if(t.value==='sem'&&!d.weekly&&n)d.weekly=plain(down1(perWeek(n,d.key)));save();render();$(`[name=mode][value=${t.value}]`).focus({preventScroll:true})}
  else if(t.name==='theme'){theme.set(t.value);$('#v-theme').textContent=THEMES[t.value]}
  else if(t.id==='fweek'||t.id==='fcat'){if(t.id==='fweek')fWeek=t.value;else fCat=t.value;render();$('#'+t.id).focus({preventScroll:true})}
  else if(t.dataset.w){wp[t.dataset.w]=t.checked;if(t.dataset.w==='months')wp.m='*';wipeSheet();$(`[data-w=${t.dataset.w}]`).focus({preventScroll:true})}
  else if(t.id==='wm'){wp.m=t.value;wipeSheet();$('#wm').focus({preventScroll:true})}
  else if(t.id==='tips'){$('#v-tip').textContent=t.checked?'Se muestran':'Ocultos';try{localStorage.setItem('orbit-tips',t.checked?'1':'0')}catch(x){}}
  else if(t.id==='cmpa'){cmpA=t.value;cmpB=null;render()}
  else if(t.id==='cmpb'){cmpB=t.value;render()}
  else if(t.id==='view'){view=t.value;render()}
  else if(t.id==='other'&&t.value)choose(t.value);
  else if(t.dataset.per){const i=+t.dataset.per,f=st.draft.fixed[i];f.per=t.value;$('#fe'+i).innerHTML=perExtra(f,i);save();live()}
  else if(t.dataset.skip){const f=st.draft.fixed[+t.dataset.skip];f.skip=t.checked;delete f.from;save();live()}
  else if(t.dataset.paid){const m=st.months[view],f=m.fixed.find(f=>f.id===t.dataset.paid);const pos=()=>Object.fromEntries([...document.querySelectorAll('.fxr')].map(e=>[e.dataset.fid,e.getBoundingClientRect().top])),wd=()=>[...document.querySelectorAll('.fbar i')].map(e=>e.style.width),a=pos(),w0=wd(),left=()=>fixedState(m.fixed).due.length,l0=left();f.paid=t.checked;m.upd=Date.now();save();render();const ck=$(`[data-paid="${CSS.escape(f.id)}"]`);ck?.focus({preventScroll:true});
    // Cada tarjeta se desliza a su sitio nuevo y la barra avanza.
    const z=pos();document.querySelectorAll('.fxr').forEach(e=>{const d=a[e.dataset.fid]-z[e.dataset.fid];if(d)fx(e,[{transform:`translateY(${d}px)`},{transform:'none'}],380)});document.querySelectorAll('.fbar i').forEach((e,i)=>{if(w0[i]!==e.style.width)fx(e,[{width:w0[i]},{width:e.style.width}],450)});
    if(l0&&!left()){const r=$('.fsum').getBoundingClientRect();stars(r.left+r.width/2,Math.max(80,r.top+20))}
    fx(ck,[{transform:'scale(1)'},{transform:'scale(1.25)'},{transform:'scale(1)'}],240);
    const gap=f.year&&f.paid?f.year-reserve(st,f.id,view).before:0;if(gap>0)toast(`Tenías ${eur(f.year-gap)} apartados. Apunta los ${eur(gap)} que faltan como gasto de Extras o de Ahorros.`)}
  else if(t.id==='imp'&&t.files[0]){try{const o=JSON.parse(await t.files[0].text());pending=['orbit','growallet'].includes(o.app)?unflat(readRec(JSON.stringify(o))):clean(o);openConf()}catch(x){toast('Ese archivo no es una copia válida de esta aplicación')}}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&st.draft&&e.target.matches('.wz input:not([type=file])')){e.preventDefault();next()}});
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='aff')return document.activeElement.blur(); // recoge el teclado y deja ver la respuesta
  const err=m=>{$('#err').textContent=m;if($('.opts')&&($('#ow').checked||!$('#date').value))$('.opts').open=true}; // que se vea lo que hay que corregir
  if(e.target.id==='add'&&$('[name=kind]:checked').value==='fijo')return addFixed();
  if(e.target.id==='leftf'){const n=parseMoney($('#lfa').value);return n!==null?saveLeft(e.target.dataset.k,n):err('Escribe cuánto te queda. Ejemplo: 150')}
  if(e.target.id==='owform'){const x=st.moves.find(x=>x.id===e.target.dataset.id),n=parseMoney($('#owp').value);if(!n)return err('Escribe un importe. Ejemplo: 20');if(!x?.owed||n>x.owed)return err(`Solo te deben ${eur(x?.owed||0)}.`);return owDone(x,n)}
  if(e.target.id==='add'){const n=parseMoney($('#amt').value),date=$('#date').value;
    if(!n)return err('Escribe un importe. Ejemplo: 23,50');if(!date)return err('Elige la fecha.');const ek=canEarly(st,date),was=ek&&st.months[ek].early;if(!ek&&!st.months[monthOf(st,date)])return err(`Para apuntar algo en ${mName(date.slice(0,7))}, prepara antes ese mes.`);
    const old=st.moves.find(x=>x.id===editId),type=$('[name=kind]:checked').value==='ingreso'?'ingreso':$('[name=src]:checked').value,to=$('[name=to]:checked')?.value;if(type==='ingreso'&&!to)return err('Elige si el ingreso va al fondo de extras o a los ahorros.');
    let ct=type==='ingreso'?'':cat;if(ct==='+'){ct=$('#catn').value.trim();if(!ct)return err('Escribe el nombre de la categoría o elige otra.');ct=sameCat(st,ct)}
    const pid=type==='ahorro'&&st.pots.length?$('#pot').value:'-',pt=st.pots.find(p=>p.id===pid);
    if(!pid)return err('Elige de qué parte de tus ahorros sale.');const gasto=type!=='ingreso',bk=gasto&&old?.back||0,owe=gasto&&$('#ow').checked?parseMoney($('#owa').value):0;if(n<bk)return err(`Ya te han devuelto ${eur(bk)}, así que no puede ser menos.`);if(gasto&&$('#ow').checked&&!owe)return err('Escribe cuánto te tienen que devolver.');if(owe+bk>n)return err('Te deben más de lo que pagaste. Revisa los importes.');
    const has=pt?potBal(st,pt)+(old?.pot===pt.id?old.amount:0):0;if(pt&&n-bk>has)return err('En «'+pt.name+'» solo hay '+eur(has)+'.');
    const m={id:old?old.id:uid(),date,type,...(type==='ingreso'?{to}:pt?{pot:pt.id}:{}),...(ct?{cat:ct}:{}),...(old?.bank?{bank:old.bank}:{}),...owedOf({owed:owe,back:bk,who:owe?$('#oww').value.trim():bk?old.who:''}),amount:n-bk,note:$('#note').value.trim(),upd:Date.now(),del:false};
    if(ek)startEarly(ek,date); // se apunta un gasto antes del día 1: el mes empieza ahí
    const pk=monthOf(st,date);if(startOf(st,pk)>date){st.months[pk].early=date;st.months[pk].upd=Date.now()} // gasto anterior al primer día de un mes a medias
    if(old)st.moves[st.moves.indexOf(old)]=m;else st.moves.push(m);
    shut();view=monthOf(st,date);save();render();toast(old?'Cambio guardado':`Apuntado: ${eur(n)}${date===today()?'':' · '+dShort(date)}${ek?`. ${cap(mon(ek))} empieza ese día`:''}`,()=>{if(ek)startEarly(ek,was);if(old)st.moves[st.moves.indexOf(m)]={...old,upd:Date.now()};else{m.del=true;m.upd=Date.now()}});glow(`[data-a=editmv][data-id="${m.id}"]`)}
  if(e.target.id==='bkform')return void bankSubmit(+e.target.dataset.s);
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
  if(e.target.id==='ini'){const s=$('#inival').value.trim(),n=s?parseMoney(s):0;if(n===null)return err('Revisa el importe.');const was=st.initial;st.initial=n;shut();save();render();toast('Guardado',()=>{st.initial=was})}
});
// La fecha sale del reloj del dispositivo; se revisa al volver a la app y cada minuto.
function checkDay(){if(document.hidden||day===today())return;if(st.draft||$('#sheet').open||document.activeElement?.matches('input,select'))return;const was=monthOf(st,day);day=today();if(view===was&&st.months[cur()])view=cur();for(const k in opened)if(k[0]==='w')delete opened[k];render()}
document.addEventListener('visibilitychange',checkDay);setInterval(checkDay,6e4);
downloads={async save({filename,data}){
  const T={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf',json:'application/json'},f=new File([data],filename,{type:T[filename.split('.').pop()]});
  if(/iPad|iPhone|iPod/.test(navigator.userAgent)&&navigator.canShare?.({files:[f]}))try{return await navigator.share({files:[f]})}catch(e){if(e.name==='AbortError')throw {code:'declined'}}
  const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),6e4);
}};
let back=false;try{const u=JSON.parse(sessionStorage.getItem('orbit-ui'));if(u){if(['mes','mov','aho','gra'].includes(u.tab))tab=u.tab;view=u.view;back=u.conf;sessionStorage.removeItem('orbit-ui')}}catch(e){}
const quick=new URLSearchParams(location.search).get('nuevo')==='gasto';if(quick)history.replaceState(null,'',location.pathname+location.hash);
const msg=drive.back();
render();if(quick&&!st.draft){const c=canEarly(st,today())||cur();if(st.months[c]){view=c;tab='mes';render();openSheet(null)}else toast('Prepara primero '+mName(c)+' para apuntar gastos.')}
if(back&&view)openConf();if(msg)toast(msg);else if(!quick)tellNews();
drive.sync();
bankBack();document.addEventListener('visibilitychange',()=>{if(!document.hidden)bank.wake()});setInterval(()=>{if(!document.hidden)bank.wake()},6e5);
navigator.storage?.persist?.();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
let lookAt=Date.now();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lookAt>36e5){lookAt=Date.now();checkNewer()}});
}
