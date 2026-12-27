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
function calc(st,k,today){
  const m=st.months[k],mv=st.moves.filter(x=>!x.del&&x.date.slice(0,7)===k),of=t=>sum(mv.filter(x=>x.type===t),x=>x.amount);
  const weeks=weeksOf(k).map(w=>{
    const budget=Math.round(m.weekly*w.days/7),spent=sum(mv.filter(x=>x.type==='semana'&&x.date>=w.start&&x.date<=w.end),x=>x.amount);
    return {...w,budget,spent,left:budget-spent,closed:w.end<today,ok:budget<=spent||(m.ok||[]).includes(w.start),now:w.start<=today&&today<=w.end};
  });
  const fixed=sum(m.fixed,f=>f.amount),weekSum=sum(weeks,w=>w.budget),direct=sum(mv.filter(x=>x.type==='ingreso'&&x.to==='ahorro'),x=>x.amount),income=of('ingreso')-direct,extraSpent=of('extra'),out=of('ahorro');
  const over=sum(weeks,w=>Math.max(-w.left,0)),fromWeeks=sum(weeks,w=>w.closed&&w.ok?Math.max(w.left,0):0);
  const extraBase=m.salary+income-fixed-m.saving-weekSum,extraLeft=extraBase-extraSpent-over,ended=k+'-'+pad(lastDay(k))<today;
  return {m,mv,weeks,fixed,weekSum,income,direct,extraSpent,out,over,fromWeeks,extraBase,extraLeft,ended,saved:m.saving+fromWeeks+(ended?extraLeft:0)+direct-out};
}
// Semanas terminadas cuyo sobrante aún no se ha confirmado, de más antigua a más reciente.
const toConfirm=(st,today)=>Object.keys(st.months).sort().flatMap(k=>calc(st,k,today).weeks.filter(w=>w.closed&&!w.ok).map(w=>({...w,k})));
// Partes de los ahorros: p.amount es lo metido; el saldo descuenta los gastos hechos desde esa parte.
const potBal=(st,p)=>p.amount-sum(st.moves.filter(x=>!x.del&&x.type==='ahorro'&&x.pot===p.id),x=>x.amount);
const unassigned=(st,today)=>totalSaved(st,today)-sum(st.pots,p=>potBal(st,p));
const totalSaved=(st,today)=>st.initial+sum(Object.keys(st.months),k=>calc(st,k,today).saved);
