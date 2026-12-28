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
// Semanas de lunes a domingo, recortadas al mes.
function weeksOf(k){
  const n=lastDay(k),out=[];
  for(let d=1;d<=n;){
    const wd=(new Date(+k.slice(0,4),+k.slice(5)-1,d).getDay()+6)%7,e=Math.min(n,d+6-wd);
    out.push({start:k+'-'+pad(d),end:k+'-'+pad(e),days:e-d+1});d=e+1;
  }
  return out;
}
// f.from: primer mes en el que descuenta un gasto que ya estaba pagado de antes.
const due=(f,k)=>f.from&&f.from>k?0:f.amount;
function calc(st,k,today){
  const m=st.months[k],mv=st.moves.filter(x=>!x.del&&x.date.slice(0,7)===k),of=t=>sum(mv.filter(x=>x.type===t),x=>x.amount);
  const weeks=weeksOf(k).map(w=>{
    const budget=Math.round(m.weekly*w.days/7),spent=sum(mv.filter(x=>x.type==='semana'&&x.date>=w.start&&x.date<=w.end),x=>x.amount);
    return {...w,budget,spent,left:budget-spent,closed:w.end<today,ok:budget<=spent||(m.ok||[]).includes(w.start),now:w.start<=today&&today<=w.end};
  });
  const fixed=sum(m.fixed,f=>due(f,k)),weekSum=sum(weeks,w=>w.budget),direct=sum(mv.filter(x=>x.type==='ingreso'&&x.to==='ahorro'),x=>x.amount),income=of('ingreso')-direct,extraSpent=of('extra'),out=of('ahorro');
  const over=sum(weeks,w=>Math.max(-w.left,0)),fromWeeks=sum(weeks,w=>w.closed&&w.ok?Math.max(w.left,0):0);
  const extraBase=m.salary+income-fixed-m.saving-weekSum,extraLeft=extraBase-extraSpent-over,ended=k+'-'+pad(lastDay(k))<today,kept=k+'-01'<=today?m.saving:0; // el ahorro fijo cuenta desde el día 1, no al preparar el mes
  return {m,mv,weeks,fixed,weekSum,income,direct,extraSpent,out,over,fromWeeks,extraBase,extraLeft,ended,kept,saved:kept+fromWeeks+(ended?extraLeft:0)+direct-out};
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
const totalSaved=(st,today)=>st.initial+sum(Object.keys(st.months),k=>calc(st,k,today).saved);
// ---- Categorías, evolución y consejos. ----
const CATS=['Comida','Casa','Recibos','Transporte','Ocio','Salud','Ropa','Otros'];
const isGasto=x=>!x.del&&x.type!=='ingreso';
// Categorías propias, de la más reciente a la más antigua.
const ownCats=st=>[...new Set(st.moves.filter(x=>isGasto(x)&&x.cat&&!CATS.includes(x.cat)).sort((a,b)=>b.upd-a.upd).map(x=>x.cat))];
const sameCat=(st,s)=>[...CATS,...ownCats(st)].find(c=>c.toLowerCase()===s.toLowerCase())||s;
// Gastado por categoría en el mes k hasta el día dado.
function byCat(st,k,day){
  const o={};for(const x of st.moves)if(isGasto(x)&&x.date.slice(0,7)===k&&+x.date.slice(8)<=day)o[x.cat||'Sin categoría']=(o[x.cat||'Sin categoría']||0)+x.amount;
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
const savedAt=(st,k,end,today)=>totalSaved({...st,months:Object.fromEntries(Object.entries(st.months).filter(([m])=>m<=k)),moves:st.moves.filter(x=>x.date<=end)},end<today?nextDay(end):today);
// Últimos periodos ya empezados, por semanas o por meses.
function periods(st,today,by,max){
  const ks=Object.keys(st.months).sort().filter(k=>k+'-01'<=today);
  const a=by==='semanas'?ks.flatMap(k=>calc(st,k,today).weeks.filter(w=>w.start<=today).map(w=>({k,start:w.start,end:w.end,spent:w.spent,budget:w.budget,left:w.left,open:!w.closed})))
    :ks.map(k=>{const c=calc(st,k,today);return{k,start:k+'-01',end:k+'-'+pad(lastDay(k)),spent:sum(c.mv.filter(isGasto),x=>x.amount),saved:c.saved,open:!c.ended}});
  return a.slice(-max).map(p=>({...p,total:savedAt(st,p.k,p.end,today)}));
}
// Gasto semanal real: media de las últimas semanas terminadas (las partidas cuentan por sus días).
function weekAvg(st,today){
  const w=Object.keys(st.months).sort().flatMap(k=>calc(st,k,today).weeks).filter(w=>w.closed).slice(-10),days=sum(w,x=>x.days);
  return days?{avg:Math.round(sum(w,x=>x.spent)/days*7),days}:null;
}
const monthsTo=(a,b)=>(+b.slice(0,4)-+a.slice(0,4))*12+ +b.slice(5)- +a.slice(5);
// Ahorro habitual al mes: media de los últimos tres meses terminados, sin ingresos sueltos ni gastos de ahorros.
function habitSave(st,today){
  const ks=Object.keys(st.months).sort(),cs=ks.map(k=>calc(st,k,today)).filter(c=>c.ended).slice(-3);
  if(cs.length)return{amount:Math.max(0,Math.round(sum(cs,c=>c.saved-c.direct+c.out)/cs.length)),real:true};
  const k=ks.filter(k=>k<=today.slice(0,7)).at(-1)||ks[0];return{amount:k?st.months[k].saving:0,real:false};
}
// Plan de cada objetivo con fecha: lo que falta, lo que hace falta al mes y si llega con el ahorro habitual.
// El dinero sin asignar y el ahorro habitual se reparten por orden de fecha.
function goalPlans(st,today){
  const h=habitSave(st,today),out={};let free=Math.max(0,unassigned(st,today)),cap=h.amount;
  const base=today.slice(0,7); // el ahorro fijo de este mes ya está contado
  for(const p of st.pots.filter(p=>p.goal&&p.by&&potBal(st,p)<p.goal).sort((a,b)=>a.by.localeCompare(b.by))){
    const rem=p.goal-potBal(st,p),use=Math.min(free,rem),left=rem-use,months=monthsTo(base,p.by),need=months>0?Math.ceil(left/months):left;free-=use;
    const r={rem,use,left,months,need,cap,real:h.real,late:p.by<today.slice(0,7)};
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
  const c=today.slice(0,7),k=Object.keys(st.months).sort().filter(k=>k<=c).at(-1);if(!k)return[];
  return st.months[k].fixed.map(f=>({f,on:renewal(f,today)})).filter(r=>r.on&&daysTo(today,r.on)<=(r.f.year?14:3)&&!(r.f.paid&&r.on.slice(0,7)===k)&&!(r.on.slice(0,7)!==k&&st.months[r.on.slice(0,7)]&&!st.months[r.on.slice(0,7)].fixed.some(x=>x.id===r.f.id))).map(r=>({...r,days:daysTo(today,r.on)})).sort((a,b)=>a.days-b.days);
}
// Enlace para crear en Google Calendar un aviso que se repite, dos días antes de cada cobro a las 10:00.
function calLink(f,today,price){
  const on=renewal(f,today),d=+f.date.slice(8),m=on.slice(0,7),by=d>2?Math.min(d-2,28):d-3,pm=d>2?m:addMonth(m,-1),day=pm.replace('-','')+pad(by>0?by:lastDay(pm)+by+1);
  const n=every(f),when=n>1&&n<12?everyTxt(n):f.year?`el ${d} de ${new Date(2024,+f.date.slice(5,7)-1,1).toLocaleDateString('es-ES',{month:'long'})}`:`el día ${d}`;
  return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:`${f.name} ${f.sub?'se renueva':'se paga'} ${when} (${price})`,dates:`${day}T100000/${day}T101500`,details:'Aviso creado desde Orbitra. Si lo cancelas, borra también este aviso.',recur:n===12?'RRULE:FREQ=YEARLY':`RRULE:FREQ=MONTHLY;${n>1?`INTERVAL=${n};`:''}BYMONTHDAY=${by}`});
}
// ---- ¿Me lo puedo permitir? Solo calcula: no apunta nada. ----
// Mira por orden la semana, los extras, las dos cosas juntas y los ahorros sin asignar.
function afford(st,price,today){
  const c=calc(st,today.slice(0,7),today),w=c.weeks.find(x=>x.now),week=Math.max(0,w.left),extra=Math.max(0,c.extraLeft),free=Math.max(0,Math.min(unassigned(st,today),totalSaved(st,today))),saved=Math.max(0,totalSaved(st,today)),h=habitSave(st,today).amount;
  const days=daysTo(today,w.end)+1,next=c.weeks.find(x=>x.start>today&&x.left>=price)||null;
  const r={price,week,extra,free,saved,days,habit:h,how:price<=week?'week':price<=extra?'extra':price<=week+extra?'both':price<=free?'free':price<=saved?'goals':'no',next:price>week&&next?next.start:null,goals:[]};
  if(r.how==='no'){r.miss=price-saved;r.when=h>0?addMonth(today.slice(0,7),Math.ceil(r.miss/h)):null}
  // Qué cambiaría en los objetivos con fecha si saliera de ahorros.
  const a=goalPlans(st,today),b=goalPlans({...st,moves:[...st.moves,{id:'_',date:today,type:'ahorro',amount:Math.min(price,free),upd:0,note:'',del:false}]},today);
  for(const p of st.pots)if(a[p.id]&&b[p.id]&&!a[p.id].late&&b[p.id].left>a[p.id].left)r.goals.push({name:p.name,by:p.by,from:a[p.id],to:b[p.id]});
  return r;
}
// ---- Resumen de un mes y propuesta de reparto para el siguiente. ----
const up5=n=>Math.ceil(n/500)*500,down5=n=>Math.floor(n/500)*500; // múltiplos de 5 €
function summary(st,k,today){
  const c=calc(st,k,today),of=k=>sum(Object.values(byCat(st,k,31)),x=>x),p=addMonth(k,-1),prev=st.months[p]?{k:p,saved:calc(st,p,today).saved,spent:of(p)}:null;
  return {c,prev,spent:of(k),cats:Object.entries(byCat(st,k,31)).sort((a,b)=>b[1]-a[1]),good:c.weeks.filter(w=>w.left>=0).length,pending:c.weeks.filter(w=>w.closed&&!w.ok).length};
}
// Devuelve {why, saving, weekly} o {why} si no hay nada que cambiar; null si ya no toca proponer.
function propose(st,k,today){
  const to=addMonth(k,1),t=st.months[to];if(to<today.slice(0,7)||t&&to===today.slice(0,7)&&+today.slice(8)>10||t?.ok?.length||k+'-'+pad(lastDay(k))>=today)return null;
  const c=calc(st,k,today),base=t||c.m,w=weekAvg(st,today),b=base.weekly,r={to,from:{saving:base.saving,weekly:b}};
  const wk=n=>sum(weeksOf(to),x=>Math.round(n*x.days/7)),room=t?calc(st,to,today).extraBase:c.m.salary-sum(c.m.fixed.filter(f=>!f.end||f.end>=to),f=>due(f,to))-base.saving-wk(b),fits=(saving,weekly)=>room-(saving-base.saving)-(wk(weekly)-wk(b))>=0;
  const set=(why,saving,weekly)=>fits(saving,weekly)&&(saving!==base.saving||weekly!==b)?{...r,why,saving,weekly}:null;
  if(w&&w.days>=21&&b&&w.avg>b*1.05)return set('over',base.saving,up5(w.avg))||{...r,why:'tight',avg:w.avg};
  if(w&&w.days>=21&&b&&w.avg<b*.8){const n=Math.min(b,up5(w.avg*1.1)),p=n<b&&set('under',base.saving+down5((b-n)*sum(weeksOf(to),x=>x.days)/7),n);if(p)return p}
  if(c.extraLeft<0&&base.saving>=c.m.saving&&base.saving>0){const p=set('minus',Math.max(down5(base.saving/2),down5(base.saving+c.extraLeft)),b);if(p)return p}
  if(c.extraBase>0&&c.extraLeft>c.extraBase*.5&&base.saving<=c.m.saving&&c.extraLeft>=2000){const p=set('spare',base.saving+down5(c.extraLeft/2),b);if(p)return p}
  return {...r,why:'ok'};
}
