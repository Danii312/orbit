// ---- Cálculos (sin interfaz). Importes en céntimos; fechas 'AAAA-MM-DD'. ----
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const lastDay=k=>new Date(+k.slice(0,4),+k.slice(5),0).getDate();
const addMonth=(k,n)=>iso(new Date(+k.slice(0,4),+k.slice(5)-1+n,1)).slice(0,7);
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
function parseMoney(s){
  s=String(s).replace(/[\s€]/g,'');
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  return /^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(s)?Math.round(+s*100):null;
}
const endOf=k=>k+'-'+pad(lastDay(k));
// Semanas de lunes a domingo, recortadas al mes. start: primer día, que puede ser de finales del mes anterior.
function weeksOf(k,start=k+'-01'){
  const n=lastDay(k),out=[],p=addMonth(k,-1),pl=lastDay(p),day=d=>d>0?k+'-'+pad(d):p+'-'+pad(pl+d);
  for(let d=+start.slice(8)-(start<k?pl:0);d<=n;){
    const wd=(new Date(+k.slice(0,4),+k.slice(5)-1,d).getDay()+6)%7,e=Math.min(n,d+6-wd);
    out.push({start:day(d),end:day(e),days:e-d+1});d=e+1;
  }
  return out;
}
// Quien cobra a finales de mes puede empezar el siguiente unos días antes (m.early), sin preparar el que acaba.
// Si el mes anterior está preparado, esos días son suyos y m.early no cuenta.
// m.early también puede ser un día del propio mes: un mes empezado a medias, con lo que quedaba de él.
const EARLY=15; // como mucho, los últimos 15 días del mes anterior
function startOf(st,k){const e=st.months[k]?.early;return e&&(e.slice(0,7)===k||e.slice(0,7)===addMonth(k,-1)&&!st.months[e.slice(0,7)])?e:k+'-01'}
// Un mes a medias no sirve para saber lo que se suele gastar o ahorrar.
function isPart(st,k){const m=st.months[k];return startOf(st,k)>k+'-01'||!m.saving&&!m.weekly&&!isWhole(m)&&!m.fixed.length}
// Mes al que pertenece una fecha.
function monthOf(st,d){const k=d.slice(0,7);if(k.length<7||st.months[k])return k;const n=addMonth(k,1);return st.months[n]&&d.length>7&&startOf(st,n)<=d?n:k}
// Mes que podría empezar en esa fecha, o null.
function canEarly(st,d){const k=d.slice(0,7);if(k.length<7||st.months[k]||+d.slice(8)<=lastDay(k)-EARLY)return null;const n=addMonth(k,1);return st.months[n]&&startOf(st,n)>d?n:null}
const weeksIn=(st,k)=>weeksOf(k,startOf(st,k));
// Un mes se lleva por semanas o entero. Entero: m.whole es el dinero de todo el mes y m.weekly su equivalente por semana,
// que usan los cálculos comunes. calc().weeks tiene entonces un solo periodo, del primer al último día.
const perWeek=(whole,k)=>Math.round(whole*7/lastDay(k)),isWhole=m=>m?.whole!=null;
// f.from: primer mes en el que descuenta un gasto que ya estaba pagado de antes.
const due=(f,k)=>f.from&&f.from>k?0:f.amount;
// Lo que faltó en un mes sale de ahorros o, con m.carry=1, de los extras del mes siguiente (0: se eligió ahorros).
// owes: lo que el mes k descuenta de sus extras por el anterior.
function owes(st,k){const p=addMonth(k,-1);return st.months[p]?.carry?Math.max(0,-calc(st,p,'').extraLeft):0}
// moves: los movimientos del mes, si ya se han separado antes.
function calc(st,k,today,moves){
  const m=st.months[k],start=startOf(st,k),end=endOf(k),from=start<k?start:k+'-01',mv=moves||st.moves.filter(x=>!x.del&&x.date>=from&&x.date<=end),of=t=>sum(mv.filter(x=>x.type===t),x=>x.amount);
  const whole=isWhole(m),weeks=(whole?[{start,end,days:daysTo(start,end)+1}]:weeksOf(k,start)).map((w,i)=>{ // lo anterior al primer día, si lo hay, cuenta en el primer periodo
    const budget=whole?m.whole:Math.round(m.weekly*w.days/7),spent=sum(mv.filter(x=>x.type==='semana'&&(!i||x.date>=w.start)&&x.date<=w.end),x=>x.amount);
    return {...w,budget,spent,left:budget-spent,closed:w.end<today,ok:budget<=spent||(m.ok||[]).includes(w.start),now:w.start<=today&&today<=w.end};
  });
  const fixed=sum(m.fixed,f=>due(f,k)),weekSum=sum(weeks,w=>w.budget),direct=sum(mv.filter(x=>x.type==='ingreso'&&x.to==='ahorro'),x=>x.amount),income=of('ingreso')-direct,extraSpent=of('extra'),out=of('ahorro');
  const over=sum(weeks,w=>Math.max(-w.left,0)),fromWeeks=sum(weeks,w=>w.closed&&w.ok?Math.max(w.left,0):0);
  const debt=owes(st,k),extraBase=m.salary+income-fixed-m.saving-weekSum-debt,extraLeft=extraBase-extraSpent-over,ended=end<today,kept=start<=today?m.saving:0,next=addMonth(k,1),passed=m.carry&&(st.months[next]||st.upto===k)?Math.max(0,-extraLeft):0; // el ahorro fijo cuenta desde el primer día, no al preparar el mes
  return {m,mv,whole,start,end,weeks,fixed,weekSum,income,direct,extraSpent,out,over,fromWeeks,extraBase,extraLeft,debt,passed,ended,kept,saved:kept+fromWeeks+(ended?extraLeft+passed:0)+direct-out};
}
// Semanas de calendario de un mes, también si se lleva entero. En ese caso el presupuesto es la parte proporcional y no hay sobrante propio.
function calWeeks(st,k,today){
  const c=calc(st,k,today);if(!c.whole)return c.weeks;
  return weeksOf(k,c.start).map((w,i)=>({...w,budget:Math.round(c.m.whole*w.days/c.weeks[0].days),spent:sum(c.mv.filter(x=>x.type==='semana'&&(!i||x.date>=w.start)&&x.date<=w.end),x=>x.amount),left:null,closed:w.end<today,now:w.start<=today&&today<=w.end}));
}
// Gasto que se paga cada varios meses: f.year es el importe de cada pago, f.every cada cuántos meses (12 si no está)
// y f.amount la parte que se aparta cada mes (hacia arriba, para no quedarse corto).
const EVERY=[1,2,3,4,6,12],every=f=>f.year?f.every||12:1,everyTxt=n=>n===1?'cada mes':n===12?'al año':`cada ${n} meses`;
const monthPart=(total,n)=>Math.ceil(total/n);
// Lo apartado para uno de esos gastos hasta el mes k. Al marcarlo como pagado se descuenta y vuelve a empezar.
function reserve(st,id,k){
  let kept=0,before=0,paid=false;
  for(const m of Object.keys(st.months).sort()){
    if(m>k)break;const f=st.months[m].fixed.find(x=>x.id===id);if(!f?.year||!due(f,m))continue;
    before=kept+f.amount;paid=f.paid;kept=paid?Math.max(0,before-f.year):before;
  }
  return {kept,before,paid};
}
// Semanas terminadas cuyo sobrante aún no se ha confirmado, de más antigua a más reciente.
const toConfirm=(st,today)=>Object.keys(st.months).sort().flatMap(k=>calc(st,k,today).weeks.filter(w=>w.closed&&!w.ok).map(w=>({...w,k})));
// Partes de los ahorros: p.amount es lo metido; el saldo descuenta los gastos hechos desde esa parte.
const potBal=(st,p)=>p.amount-sum(st.moves.filter(x=>!x.del&&x.type==='ahorro'&&x.pot===p.id),x=>x.amount);
const unassigned=(st,today)=>totalSaved(st,today)-sum(st.pots,p=>potBal(st,p));
function totalSaved(st,today){
  const by={};for(const x of st.moves)if(!x.del)(by[monthOf(st,x.date)]||=[]).push(x); // se separan una sola vez para todos los meses
  return st.initial+sum(Object.keys(st.months),k=>calc(st,k,today,by[k]||[]).saved);
}
// ---- Categorías, evolución y consejos. ----
const CATS=['Comida','Casa','Recibos','Transporte','Ocio','Salud','Ropa','Regalos','Otros'];
const isGasto=x=>!x.del&&x.type!=='ingreso';
// Categorías propias, de la más reciente a la más antigua.
const ownCats=st=>[...new Set(st.moves.filter(x=>isGasto(x)&&x.cat&&!CATS.includes(x.cat)).sort((a,b)=>b.upd-a.upd).map(x=>x.cat))];
const sameCat=(st,s)=>[...CATS,...ownCats(st)].find(c=>c.toLowerCase()===s.toLowerCase())||s;
// Gastado por categoría en el mes k hasta el día dado (los días adelantados cuentan siempre).
function byCat(st,k,day){
  const s=startOf(st,k),o={},start=s<k?s:k+'-01',end=k+'-'+pad(day);for(const x of st.moves)if(isGasto(x)&&x.date>=start&&x.date<=end)o[x.cat||'Sin categoría']=(o[x.cat||'Sin categoría']||0)+x.amount;
  return o;
}
// Conceptos que más se repiten en los últimos cuatro meses, con su última categoría y origen.
function habits(st,today){
  const from=addMonth(today.slice(0,7),-4),o={};
  for(const x of [...st.moves].sort((a,b)=>a.upd-b.upd))if(isGasto(x)&&x.note&&x.date.slice(0,7)>=from&&!x.note.startsWith('Ajuste:')){const k=x.note.toLowerCase();o[k]={note:x.note,cat:x.cat||'',type:x.type,n:(o[k]?.n||0)+1,upd:x.upd}}
  return Object.values(o).sort((a,b)=>b.n-a.n||b.upd-a.upd);
}
const nextDay=s=>iso(new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8)+1));
// Total ahorrado tal como estaba al acabar el día end (del mes k).
const savedAt=(st,k,end,today)=>totalSaved({...st,upto:k,months:Object.fromEntries(Object.entries(st.months).filter(([m])=>m<=k)),moves:st.moves.filter(x=>x.date<=end)},end<today?nextDay(end):today);
// Últimos periodos ya empezados, por semanas o por meses.
function periods(st,today,by,max){
  const ks=Object.keys(st.months).sort().filter(k=>startOf(st,k)<=today);
  const a=by==='semanas'?ks.flatMap(k=>calWeeks(st,k,today).filter(w=>w.start<=today).map(w=>({k,start:w.start,end:w.end,spent:w.spent,budget:w.budget,left:w.left,open:!w.closed})))
    :ks.map(k=>{const c=calc(st,k,today);return{k,start:c.start,end:c.end,spent:sum(c.mv.filter(isGasto),x=>x.amount),saved:c.saved,open:!c.ended}});
  return a.slice(-max).map(p=>({...p,total:savedAt(st,p.k,p.end,today)}));
}
// Gasto semanal real: media de las últimas semanas terminadas (las partidas cuentan por sus días), se lleve el mes como se lleve.
function lastWeeks(st,today){ // las diez últimas terminadas, sin las anteriores al primer gasto apuntado
  let first='9';for(const x of st.moves)if(isGasto(x)&&x.date<first)first=x.date;
  return Object.keys(st.months).sort().flatMap(k=>calWeeks(st,k,today)).filter(w=>w.closed&&w.end>=first).slice(-10);
}
function weekAvg(st,today){
  const w=lastWeeks(st,today),days=sum(w,x=>x.days);
  return days?{avg:Math.round(sum(w,x=>x.spent)/days*7),days}:null;
}
const monthsTo=(a,b)=>(+b.slice(0,4)-+a.slice(0,4))*12+ +b.slice(5)- +a.slice(5);
// Ahorro habitual al mes: media de los últimos tres meses terminados, sin ingresos sueltos ni gastos de ahorros.
function habitSave(st,today){
  const ks=Object.keys(st.months).sort(),cs=ks.map(k=>calc(st,k,today)).filter((c,i)=>c.ended&&!isPart(st,ks[i])).slice(-3);
  if(cs.length)return{amount:Math.max(0,Math.round(sum(cs,c=>c.saved-c.direct+c.out)/cs.length)),real:true};
  const k=ks.filter(k=>k<=monthOf(st,today)).at(-1)||ks[0];return{amount:k?st.months[k].saving:0,real:false};
}
// Plan de cada objetivo con fecha: lo que falta, lo que hace falta al mes y si llega con el ahorro habitual.
// El dinero sin asignar y el ahorro habitual se reparten por orden de fecha.
function goalPlans(st,today){
  const h=habitSave(st,today),out={};let free=Math.max(0,unassigned(st,today)),cap=h.amount;
  const base=monthOf(st,today); // el ahorro fijo de este mes ya está contado
  for(const p of st.pots.filter(p=>p.goal&&p.by&&potBal(st,p)<p.goal).sort((a,b)=>a.by.localeCompare(b.by))){
    const rem=p.goal-potBal(st,p),use=Math.min(free,rem),left=rem-use,months=monthsTo(base,p.by),need=months>0?Math.ceil(left/months):left;free-=use;
    const r={rem,use,left,months,need,cap,real:h.real,late:p.by<base};
    r.state=r.late?'late':!left?'covered':months<=0?'now':cap>=need*1.2?'easy':cap>=need?'ok':'short';
    if(r.state==='short'){r.more=need-cap;r.week=Math.ceil(r.more*12/52);r.eta=cap>0?addMonth(base,Math.ceil(left/cap)):null;const w=weekAvg(st,today);r.hard=need>cap*2||!!w&&w.days>=21&&r.week>w.avg/2}
    if(r.state==='easy')r.spare=cap-need;
    if(!r.late&&months>0)cap=Math.max(0,cap-need);out[p.id]=r;
  }
  // El margen que se puede gastar es lo que queda tras TODOS los objetivos.
  for(const r of Object.values(out))if(r.spare)r.spare=Math.min(r.spare,cap);
  return out;
}
// ---- Suscripciones y gastos a plazos. f.sub: suscripción; f.date: una fecha de cobro; f.end: último mes que se paga. ----
const fixedExtra=f=>({...(f.sub?{sub:1}:{}),...((f.sub||f.year)&&f.date?{date:f.date}:{}),...(f.end?{end:f.end}:{})});
// Primer mes que se descuenta si el mes k ya estaba pagado: el siguiente, o el del próximo cobro si es una suscripción mensual que se cobra más tarde.
function startFrom(f,k,today){const n=addMonth(k,1),r=f.year?null:renewal(f,today)?.slice(0,7);return r&&r>n?r:n}
// Próxima renovación, contando hoy. El día 31 pasa al último día en los meses más cortos.
function renewal(f,today){
  if(!(f.sub||f.year)||!f.date)return null;const step=every(f),m0=f.date.slice(0,7),at=n=>{const m=addMonth(m0,n*step);return m+'-'+pad(Math.min(+f.date.slice(8),lastDay(m)))};
  let n=Math.max(0,Math.floor(monthsTo(m0,today.slice(0,7))/step));while(at(n)<today)n++;return at(n);
}
const daysTo=(a,b)=>Math.round((Date.UTC(+b.slice(0,4),+b.slice(5,7)-1,+b.slice(8))-Date.UTC(+a.slice(0,4),+a.slice(5,7)-1,+a.slice(8)))/864e5);
// Cobros cercanos: los mensuales con 3 días de antelación y los demás con 14.
function upcoming(st,today){
  const c=monthOf(st,today),k=Object.keys(st.months).sort().filter(k=>k<=c).at(-1);if(!k)return[];
  return st.months[k].fixed.map(f=>({f,on:renewal(f,today)})).filter(r=>r.on&&daysTo(today,r.on)<=(r.f.year?14:3)&&!(r.f.paid&&r.on.slice(0,7)===k)&&!(r.on.slice(0,7)!==k&&st.months[r.on.slice(0,7)]&&!st.months[r.on.slice(0,7)].fixed.some(x=>x.id===r.f.id))).map(r=>({...r,days:daysTo(today,r.on)})).sort((a,b)=>a.days-b.days);
}
// Eventos para el calendario de avisos: uno por suscripción o pago con fecha, que se repite. El identificador sale de su contenido,
// así que si algo cambia se crea otro y se quita el anterior. eur: función que escribe un importe.
function calEvents(st,today,eur){
  const c=monthOf(st,today),k=Object.keys(st.months).sort().filter(k=>k<=c).at(-1)||Object.keys(st.months).sort()[0];if(!k)return[];
  return st.months[k].fixed.filter(f=>(f.sub||f.year)&&f.date).map(f=>{
    const d=+f.date.slice(8),n=every(f),days=d>28?Array.from({length:d-27},(_,i)=>28+i).join()+';BYSETPOS=-1':d;
    const e={summary:`${f.name} · ${eur(f.year||f.amount)}`,description:`${f.sub?'Se renueva':'Se paga'} ${everyTxt(n)}. Aviso creado por Orbitra.`,start:{date:f.date},end:{date:nextDay(f.date)},recurrence:[`RRULE:FREQ=MONTHLY;INTERVAL=${n};BYMONTHDAY=${days}`],reminders:{useDefault:false,overrides:[{method:'popup',minutes:2*1440-600}]},transparency:'transparent'};
    return {id:'orb'+hex(f.id+JSON.stringify(e)),...e};
  });
}
// Resumen en hexadecimal de un texto (FNV-1a en dos mitades).
const hex=s=>[2166136261,3335557771].map(h=>{for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return(h>>>0).toString(16).padStart(8,'0')}).join('');
// ---- ¿Me lo puedo permitir? Solo aconseja: no apunta ni bloquea nada. ----
// Semana: lo de casi todas las semanas. Extras: lo que no pasa cada semana y los imprevistos. Ahorros: lo grande y planeado.
const WEEKLY=['Comida','Transporte','Ocio'],BASIC=['Comida','Transporte'],NEEDED=[...BASIC,'Casa','Recibos','Salud']; // en NEEDED no se propone recortar
// De dónde se suele pagar una categoría: lo que haya hecho la persona o, sin datos, lo habitual.
function usualFreq(st,cat){
  const a=st.moves.filter(x=>isGasto(x)&&x.cat===cat&&x.type!=='ahorro').slice(-20),w=a.filter(x=>x.type==='semana').length;
  return a.length>=3?w*2>=a.length?'often':'rare':WEEKLY.includes(cat)?'often':'rare';
}
// q: {price, cat, freq:'often'|'rare', need:'need'|'nice'|'whim'}
function advise(st,q,today){
  const r=adviceFor(st,q,today),k=monthOf(st,today),c=calc(st,k,today),fw=weeksIn(st,k).filter(x=>x.start>today).length,sol=r.sol={};
  // Si ya faltan extras, lo que se pueda evitar deja de ser buena idea aunque quepa en la semana.
  if(c.extraLeft<0){r.lack=-c.extraLeft;if(r.need!=='need'&&r.level==='good')r.level='warn'}
  if(r.level==='good')return r;
  // Salidas: hasta cuánto iría bien, cómo recuperarlo en las semanas que quedan, pagarlo por partes o bajar el ahorro del mes.
  const cap=down1(r.freq==='often'?r.week-r.rest:r.need==='need'?0:r.extra-(r.keep||0));if(cap>=500&&cap<r.price)sol.cap=cap;
  const back=r.code==='none'?r.miss:r.over!==undefined&&r.freq==='often'?r.over:r.keep?r.keep-r.after:c.whole&&r.code==='weekTight'?r.rest-r.after:0;
  if(back>0&&fw&&(c.whole?r.over===undefined&&back<=(r.freq==='often'?r.after:r.week)*.5:back/fw<=c.m.weekly*.4))sol.cut={per:Math.ceil(back/fw/100)*100,weeks:fw};
  if(['saved','goals','none'].includes(r.code)||r.price>=10000)sol.split=Math.ceil(r.price/3);
  if(r.need==='need'&&['saved','goals','none','extraWeek'].includes(r.code)&&c.m.saving>0)sol.saving=c.m.saving;
  if(!Object.keys(sol).length&&!r.lack&&r.code!=='extraWait')sol.wait=r.next;
  return r;
}
const down1=n=>Math.floor(n/100)*100;
function adviceFor(st,q,today){
  const {price,cat,need}=q,k=monthOf(st,today),c=calc(st,k,today),w=c.weeks.find(x=>x.now)||c.weeks[0],
    freq=c.whole&&c.extraBase<=0?'often':q.freq, // todo en un solo fondo: no hay extras de donde sacarlo
    len=daysTo(c.start,c.end)+1,left=daysTo(today,c.end)+1;
  const week=Math.max(0,w.left),days=daysTo(today,w.end)+1,free=Math.max(0,Math.min(unassigned(st,today),totalSaved(st,today))),must=need==='need';
  // Pagos de cada varios meses que tocan antes de fin de mes y aún no están apartados del todo.
  const bills=c.m.fixed.filter(f=>f.year&&!f.paid&&due(f,k)).map(f=>({name:f.name,on:renewal(f,today),short:f.year-reserve(st,f.id,k).kept})).filter(b=>b.on&&b.on.slice(0,7)===k&&b.short>0),owed=sum(bills,b=>b.short);
  const extra=Math.max(0,c.extraLeft-owed),base=Math.max(0,c.extraBase-owed);
  // Lo que conviene conservar en extras: una parte proporcional a los días que quedan o lo que se suele usar, lo que sea mayor.
  const past=Object.keys(st.months).sort().filter(m=>m<k&&!isPart(st,m)).slice(-3).map(m=>calc(st,m,today)),usual=past.length?Math.round(sum(past,p=>p.extraSpent+p.over)/past.length):null;
  const keep=(n,kind)=>Math.round(Math.max(base*(kind==='whim'?.9:.65),Math.min(usual||0,base))*n/len);
  // Semanas terminadas, para saber lo normal.
  const ws=lastWeeks(st,today),wd=sum(ws,x=>x.days),known=wd>=21;
  const inWeek=(f,a,b)=>sum(st.moves.filter(x=>isGasto(x)&&x.date>=a&&x.date<=b&&f(x)),x=>x.amount),avg=f=>known?Math.round(inWeek(f,ws[0].start,ws.at(-1).end)/wd*7):null;
  const r={price,cat,freq,need,week,days,end:w.end,extra,left,free,bills,usual,known,whole:c.whole,weekly:c.whole?c.m.whole:c.m.weekly,next:w.end<c.end?nextDay(w.end):addMonth(k,1)+'-01',goals:[],src:freq==='often'?'semana':'extra'};
  if(cat&&freq==='often'){const a=avg(x=>x.cat===cat);r.catAvg=a!==null&&c.whole?Math.round(a*w.days/7):a;r.catNow=inWeek(x=>x.cat===cat,w.start,w.end)}
  if(cat&&freq==='rare'){r.catAvg=past.length?Math.round(sum(past,p=>sum(p.mv.filter(x=>isGasto(x)&&x.cat===cat),x=>x.amount))/past.length):null;r.catNow=sum(c.mv.filter(x=>isGasto(x)&&x.cat===cat),x=>x.amount)}
  const set=(code,level,o)=>Object.assign(r,{code,level},o);
  // Con ahorros: cuánto sale de ellos y qué cambia en los objetivos con fecha.
  const fromSaved=n=>{r.saved=n;const a=goalPlans(st,today),b=goalPlans({...st,moves:[...st.moves,{id:'_',date:today,type:'ahorro',amount:Math.min(n,free),upd:0,note:'',del:false}]},today);
    for(const p of st.pots)if(a[p.id]&&b[p.id]&&!a[p.id].late&&b[p.id].left>a[p.id].left)r.goals.push({name:p.name,by:p.by,from:a[p.id],to:b[p.id]});
    if(r.goals.length>3)r.goals.length=3;
    if(n<=free)return set('saved','warn');return n<=Math.max(0,totalSaved(st,today))?set('goals','bad'):set('none','bad',{miss:n-Math.max(0,totalSaved(st,today))})};
  if(freq==='often'){
    const a=avg(x=>x.type==='semana'&&BASIC.includes(x.cat)),basic=a?Math.max(0,Math.min(a*w.days/7-inWeek(x=>x.type==='semana'&&BASIC.includes(x.cat),w.start,w.end),a/7*days*1.5)):null;
    r.rest=Math.round(basic===null?c.m.weekly/7*(days-1)*.4:BASIC.includes(cat)?Math.max(0,basic-price):basic);r.basic=basic!==null;
    // Con un solo fondo para todo el mes no hay lunes que lo reponga: se guarda la parte de los días que faltan, más cuanto menos falta haga.
    if(c.whole){const pace=c.m.whole/w.days*(days-1);r.fair=Math.round(c.m.whole/w.days*days);r.rest=Math.round(Math.max(r.basic?r.rest:0,pace*(must||BASIC.includes(cat)?.5:need==='nice'?.75:.9))/100)*100}
    if(price<=week)return set(week-price>=r.rest?'week':'weekTight',week-price>=r.rest?'good':c.whole&&!must&&week-price<r.rest*.5?'bad':'warn',{after:week-price});
    const over=price-week;r.over=over;r.after=extra-over;
    if(must){if(over<=extra)return set('split',r.after>=keep(left,'nice')*.5?'good':'warn');return fromSaved(over-extra)}
    if(price>r.weekly)return set('weekBig',over<=extra-keep(left,need)?'warn':'bad');
    return set('weekWait',over<=extra-keep(left,need)?'warn':'bad');
  }
  r.after=extra-price;
  if(must){if(price<=extra)return set('extraNeed',r.after>=keep(left,'nice')*.5?'good':'warn');
    if(price<=extra+week){r.src='extra';return set('extraWeek','warn',{over:price-extra,after:week+extra-price})}
    return fromSaved(price-extra)}
  if(price>extra)return set('plan','bad',{by:addMonth(k,price<=base?1:3),slice:up5(price/3)});
  r.keep=keep(left,need);if(r.after>=r.keep)return set('extra','good');
  // Primer día del mes en el que, sin más gastos de extras, quedaría margen suficiente.
  let on=null;for(let n=left-1,d=nextDay(today);n>0&&!on;n--,d=nextDay(d))if(r.after>=keep(n,need))on=d;
  return set('extraWait',r.after<r.keep*.6?'bad':'warn',{on});
}
// ---- Cuando faltan extras: qué se puede hacer este mes. null si no falta nada. ----
function rescue(st,today){
  const k=monthOf(st,today);if(!st.months[k])return null;const c=calc(st,k,today);if(c.extraLeft>=0)return null;
  const short=-c.extraLeft,ahead=c.weeks.filter(w=>w.end>=today&&w.left>0),room=sum(ahead,w=>w.left),free=Math.max(0,Math.min(unassigned(st,today),totalSaved(st,today)));
  const subs=c.m.fixed.filter(f=>f.sub),flex=Object.entries(byCat(st,k,31)).filter(([n])=>!NEEDED.includes(n)&&n!=='Sin categoría').sort((a,b)=>b[1]-a[1])[0];
  // El ahorro fijo ya cuenta dentro del total: lo que falte de verdad es lo que no cubren ni las semanas ni los ahorros.
  return {short,room,share:room?short/room:null,weeks:ahead.length,saving:Math.min(c.m.saving,short),free,hole:Math.max(0,short-room-Math.max(0,totalSaved(st,today))),subs:{n:subs.length,sum:sum(subs,f=>f.amount)},flex:flex?{name:flex[0],sum:flex[1]}:null,later:c.m.fixed.filter(f=>!f.paid&&!f.year&&due(f,k)&&f.amount>0).sort((a,b)=>b.amount-a.amount)[0]||null};
}
// ---- Resumen de un mes y propuesta de reparto para el siguiente. ----
const up5=n=>Math.ceil(n/500)*500,down5=n=>Math.floor(n/500)*500; // múltiplos de 5 €
function summary(st,k,today){
  const c=calc(st,k,today),of=k=>sum(Object.values(byCat(st,k,31)),x=>x),p=addMonth(k,-1),prev=st.months[p]?{k:p,saved:calc(st,p,today).saved,spent:of(p)}:null;
  return {c,prev,spent:of(k),cats:Object.entries(byCat(st,k,31)).sort((a,b)=>b[1]-a[1]),good:c.weeks.filter(w=>w.left>=0).length,pending:c.weeks.filter(w=>w.closed&&!w.ok).length};
}
// Devuelve {why, saving, weekly} o {why} si no hay nada que cambiar; null si ya no toca proponer.
function propose(st,k,today){
  const to=addMonth(k,1),t=st.months[to];if(isPart(st,k)||to<today.slice(0,7)||t&&to===today.slice(0,7)&&+today.slice(8)>10||t?.ok?.length||endOf(k)>=today)return null;
  const c=calc(st,k,today),base=t||c.m,wa=weekAvg(st,today),whole=isWhole(base),b=whole?base.whole:base.weekly,w=wa&&whole?{...wa,avg:Math.round(wa.avg*lastDay(to)/7)}:wa,r={to,whole,avg:w?.avg||0,from:{saving:base.saving,weekly:b}}; // con el mes entero, weekly y avg son importes al mes
  const wk=n=>whole?n:sum(weeksIn(st,to),x=>Math.round(n*x.days/7)),room=t?calc(st,to,today).extraBase:c.m.salary-sum(c.m.fixed.filter(f=>!f.end||f.end>=to),f=>due(f,to))-base.saving-wk(b)-owes(st,to),fits=(saving,weekly)=>room-(saving-base.saving)-(wk(weekly)-wk(b))>=0;
  const set=(why,saving,weekly)=>fits(saving,weekly)&&(saving!==base.saving||weekly!==b)?{...r,why,saving,weekly}:null;
  if(w&&w.days>=21&&b&&w.avg>b*1.05)return set('over',base.saving,up5(w.avg))||{...r,why:'tight'};
  if(w&&w.days>=21&&b&&w.avg<b*.8){const n=Math.min(b,up5(w.avg*1.1)),p=n<b&&set('under',base.saving+down5(wk(b)-wk(n)),n);if(p)return p}
  if(c.extraLeft<0&&base.saving>=c.m.saving&&base.saving>0){const p=set('minus',Math.max(down5(base.saving/2),down5(base.saving+c.extraLeft)),b);if(p)return p}
  if(c.extraBase>0&&c.extraLeft>c.extraBase*.5&&base.saving<=c.m.saving&&c.extraLeft>=2000){const p=set('spare',base.saving+down5(c.extraLeft/2),b);if(p)return p}
  return {...r,why:'ok'};
}

// ---- Lo que Orbitra ve en los movimientos: cobros que se repiten y la nómina. Solo propone. ----
// Cobros mensuales que no están en los gastos fijos. Dos iguales con un mes de distancia, o tres parecidos.
function repeats(st,list,today){
  const c=monthOf(st,today),k=Object.keys(st.months).sort().filter(k=>k<=c).at(-1);if(!k)return[];
  const low=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),o={},seen=new Set(),skip=st.skip||{},put=(name,date,amount,mine)=>{if(amount&&date<=today)(o[low(name)]||=[]).push({name,date,amount,mine})};
  for(const x of st.moves)if(!x.del){if(x.bank)seen.add(x.bank);if(isGasto(x)&&x.type!=='ahorro'&&x.note&&!x.note.startsWith('Ajuste:'))put(x.note,x.date,x.amount+(x.back||0),true)}
  for(const t of list)if(!t.inc&&!seen.has(t.id)&&!skip[t.id])put(t.note,t.date,t.amount,false);
  const fx=st.months[k].fixed.map(f=>[low(f.name),f.year||f.amount]),near=(a,b)=>Math.abs(a-b)<=b*.15;
  return Object.entries(o).map(([key,l])=>{
    l.sort((a,b)=>b.date.localeCompare(a.date));const z=l[0],gap=i=>daysTo(l[i+1].date,l[i].date),month=i=>l[i+1]&&gap(i)>=25&&gap(i)<=36;
    if(!month(0)||daysTo(z.date,today)>40||!(l[1].amount===z.amount||month(1)&&near(l[1].amount,z.amount)&&near(l[2].amount,z.amount)))return null;
    if(skip['sub'+hex(key)]||fx.some(([n,a])=>a===z.amount||n.length>2&&(key.includes(n)||n.includes(key))))return null;
    return{id:hex(key),name:z.name,amount:z.amount,last:z.date,mine:z.mine};
  }).filter(Boolean);
}
// Nómina recién llegada para un mes sin preparar. Desde el día 20 es para el mes siguiente.
function payday(st,list,today){
  const s=Object.keys(st.months).sort().filter(k=>!isPart(st,k)).map(k=>st.months[k].salary).filter(Boolean).at(-1),used=new Set(st.moves.filter(x=>!x.del&&x.bank).map(x=>x.bank));if(!s)return null;
  for(const t of [...list].sort((a,b)=>b.date.localeCompare(a.date))){
    if(!t.inc||used.has(t.id)||daysTo(t.date,today)>20||t.date>today||!(t.sal?t.amount>=s*.4:t.amount>=s*.75&&t.amount<=s*1.35))continue;
    const k=t.date.slice(0,7),to=+t.date.slice(8)>=20?addMonth(k,1):k;return st.months[to]||to<today.slice(0,7)?null:{k:to,amount:t.amount,date:t.date};
  }
  return null;
}
// ---- Resumen de un año, con los meses ya empezados. ----
function yearSum(st,y,today){
  const ks=Object.keys(st.months).sort().filter(k=>k.startsWith(y)&&startOf(st,k)<=today),cs=ks.map(k=>({k,c:calc(st,k,today)})),cats={};
  for(const k of ks)for(const [n,v] of Object.entries(byCat(st,k,31)))cats[n]=(cats[n]||0)+v;
  const done=cs.filter(x=>x.c.ended&&!isPart(st,x.k)).sort((a,b)=>b.c.saved-a.c.saved);
  return{y,n:ks.length,open:cs.some(x=>!x.c.ended),saved:sum(cs,x=>x.c.saved),pay:sum(cs,x=>x.c.m.salary+x.c.income+x.c.direct),fixed:sum(cs,x=>x.c.fixed),spent:sum(Object.values(cats),v=>v),cats:Object.entries(cats).sort((a,b)=>b[1]-a[1]),best:done.length>1?done[0]:null,low:done.length>1?done.at(-1):null};
}
