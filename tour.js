// ---- Tutorial: siete pantallas con datos inventados. No lee ni cambia los datos de la persona. ----
// En las escenas: data-in = cuándo aparece (ms); data-st = pasos «ms:valor» de una cifra (€) o del ancho de una barra (%).
// El HTML lleva siempre el resultado final, así que sin animaciones se ve completo.
const tour=(()=>{
  const row=(ms,a,b,c='')=>`<div class="t-row" data-in="${ms}"><span>${a}</span><b class="${c}">${b}</b></div>`;
  const num=(st,v)=>`<b class="t-big" data-st="${st}">${v} €</b>`,bar=(st,w)=>`<div class="bar"><i data-st="${st}" style="width:${w}%"></i></div>`;
  const S=[
   ['Tu nómina, repartida','Al empezar el mes dices cuánto has cobrado y Orbitra lo reparte en cuatro partes.','Alex cobra 1.500 €. Paga 750 € de gastos fijos, ahorra 200 €, se da 100 € por semana y le quedan 150 € para extras.',
    `<div class="t-pay" data-in="0"><small>Nómina</small><b>1.500 €</b></div><div class="t-split">${[['Fijos','750 €',50,'f'],['Ahorro','200 €',13.4,'a'],['Semanas','400 €',26.6,'s'],['Extras','150 €',10,'e']].map(([n,v,w,c],i)=>`<i class="${c}" data-st="0:0|${600+i*450}:${w}" style="width:${w}%"></i>`).join('')}</div><div class="t-leg">${[['Fijos','750 €','f'],['Ahorro','200 €','a'],['Semanas','400 €','s'],['Extras','150 €','e']].map(([n,v,c],i)=>`<div data-in="${700+i*450}"><i class="${c}"></i><span>${n}</span><b>${v}</b></div>`).join('')}</div>`],
   ['El dinero de la semana','Es para lo de casi todas las semanas: comida, gasolina, salir el finde. Si lo prefieres, puedes llevarlo por mes entero.','Alex empieza el lunes con 100 €, apunta sus gastos con el botón + y el domingo le quedan 33 €, que pasan a ahorros.',
    `<div class="t-hero"><small>Esta semana</small>${num('0:100|900:65|1700:45|2500:33','33')}${bar('0:0|900:35|1700:55|2500:67',67)}</div>${row(700,'Supermercado','−35 €','bad')}${row(1500,'Gasolina','−20 €','bad')}${row(2300,'Cine','−12 €','bad')}`],
   ['Los extras','Son para lo que no pasa cada semana y para los imprevistos. También cubren las semanas en las que te pasas.','Alex compra un regalo de 30 € y otra semana se pasa 15 €. De sus 150 € de extras le quedan 105 €.',
    `<div class="t-hero extra"><small>Extras</small>${num('0:150|1000:120|2100:105','105')}${bar('0:0|1000:20|2100:30',30)}</div>${row(800,'Regalo','−30 €','bad')}${row(1900,'Semana 3: se pasó','−15 €','bad')}`],
   ['Gastos fijos','Alquiler, recibos, suscripciones y préstamos. Se descuentan solos y tú marcas los que ya te han cobrado.','El seguro de Alex cuesta 360 € al año. Orbitra aparta 30 € cada mes para que no le pille por sorpresa.',
    `<div class="t-row"><span><i class="t-ck" data-tick="900"></i>Alquiler</span><b class="bad">−600 €</b></div><div class="t-row" data-in="1500"><span><i class="t-ck off"></i>Seguro<small>360 € al año</small></span><b class="bad">−30 €</b></div><div class="t-row t-note" data-in="2300"><span><strong>Spotify</strong> en 3 días</span><b>11 €</b></div>`],
   ['Ahorros y objetivos','Aquí se juntan tu ahorro fijo y lo que te va sobrando. Puedes repartirlo en objetivos y ponerles fecha.','Alex mete en su viaje los 33 € que le sobraron de la semana y ya lleva 633 € de 1.000 €.',
    `<div class="t-row" data-in="0"><span>Sobró esta semana</span><b class="good">33 €</b></div><i class="t-fly" aria-hidden="true"></i><div class="t-goal"><div class="t-row"><span><strong>Viaje</strong><small>Para agosto</small></span>${num('0:600|1700:633','633')}</div>${bar('0:60|1700:63.3',63.3)}<small data-in="2200">Faltan 367 € para llegar a 1.000 €</small></div>`],
   ['¿Me lo puedo permitir?','Pon un precio y te aconseja de dónde sacarlo o si es mejor esperar. No apunta nada y decides tú.','Un juego de 70 € a principios de mes dejaría a Alex con solo 35 € para cualquier imprevisto.',
    `<div class="t-in" data-in="0"><small>¿Cuánto cuesta?</small><b data-type="500">70 €</b></div><div class="t-chips" data-in="1100"><span>De vez en cuando</span><span>Capricho</span></div><div class="ver bad" data-in="1900"><strong>Yo no lo haría ahora</strong><p>Te quedarían 35 € de extras. Si esperas unos días, irás más tranquilo.</p></div>`],
   ['Mira cómo vas','En Historial encuentras cada gasto, en Gráficas ves tu evolución y al acabar el mes tienes un resumen con ideas para el siguiente.','En tres meses, Alex ha pasado de ahorrar 200 € a ahorrar 290 €.',
    `<div class="t-bars">${[['Enero',200,58],['Febrero',245,74],['Marzo',290,92]].map(([m,v,h],i)=>`<div><b data-in="${700+i*500}">${v} €</b><i data-grow="${300+i*500}" style="height:${h}px"></i><small>${m}</small></div>`).join('')}</div><div class="t-row t-note" data-in="2200"><span>Marzo: <strong>45 € más</strong> que en febrero</span></div>`]
  ];
  const calm=matchMedia('(prefers-reduced-motion:reduce)'),ease='cubic-bezier(.2,.7,.3,1)';let timers=[],at=0;
  const stop=()=>{timers.forEach(clearTimeout);timers=[]},after=(ms,f)=>timers.push(setTimeout(f,ms));
  // Cuenta de un número a otro en medio segundo.
  function count(el,from,to){const t0=performance.now(),go=()=>{const p=Math.min(1,(performance.now()-t0)/450);el.textContent=Math.round(from+(to-from)*p)+' €';if(p<1&&el.isConnected)timers.push(setTimeout(go,30))};go()}
  function play(root){
    stop();if(calm.matches)return;const all=(s,f)=>root.querySelectorAll(s).forEach(f);
    all('[data-in]',e=>e.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:380,delay:+e.dataset.in,easing:ease,fill:'backwards'}));
    all('[data-st]',e=>{const st=e.dataset.st.split('|').map(x=>x.split(':').map(Number)),wide=e.tagName==='I';
      if(wide){const end=st.at(-1)[0]+500;e.animate(st.flatMap(([ms,v],i)=>i?[{width:st[i-1][1]+'%',offset:ms/end},{width:v+'%',offset:Math.min(1,(ms+450)/end)}]:[{width:v+'%',offset:0}]),{duration:end,easing:'linear'})}
      else{e.textContent=st[0][1]+' €';st.slice(1).forEach(([ms,v],i)=>after(ms,()=>count(e,st[i][1],v)))}});
    all('[data-tick]',e=>{e.classList.add('off');after(+e.dataset.tick,()=>{e.classList.remove('off');e.animate([{transform:'scale(1)'},{transform:'scale(1.35)'},{transform:'scale(1)'}],280)})});
    all('[data-type]',e=>{const v=e.textContent;e.textContent='0 €';after(+e.dataset.type,()=>e.textContent='7 €');after(+e.dataset.type+250,()=>e.textContent=v)});
    all('[data-grow]',e=>e.animate([{height:0},{height:e.style.height}],{duration:550,delay:+e.dataset.grow,easing:ease,fill:'backwards'}));
    all('.t-fly',e=>e.animate([{opacity:0,transform:'translate(0,-34px) scale(.4)'},{opacity:1,transform:'translate(0,-34px) scale(1.2)',offset:.25},{opacity:1,transform:'translate(-60px,40px) scale(1)',offset:.85},{opacity:0,transform:'translate(-70px,62px) scale(.3)'}],{duration:1300,delay:500,easing:'ease-in-out',fill:'both'}));
  }
  // box: ventana donde se pinta; end: qué hacer al terminar o saltar; last: texto del último botón.
  function open(box,end,last){
    at=0;box.innerHTML=`<div class="tour"><div class="row"><small class="mut" id="tn"></small><button type="button" class="txt" data-t="end">Saltar</button></div><div id="tb"></div><div class="t-dots" aria-hidden="true">${S.map(()=>'<i></i>').join('')}</div><div class="row"><button type="button" data-t="prev">Atrás</button><button type="button" class="pri" data-t="next"></button></div></div>`;
    const el=box.firstElementChild,q=s=>el.querySelector(s);
    const show=(n,dir)=>{at=n;const [t,p,ex,sc]=S[n],b=q('#tb');q('#tn').textContent=`${n+1} de ${S.length}`;
      b.innerHTML=`<div class="t-sc" aria-hidden="true">${sc}</div><h2 id="shh" tabindex="-1">${t}</h2><p>${p}</p><p class="tip"><small><strong>Ejemplo.</strong> ${ex}</small></p>`;
      el.querySelectorAll('.t-dots i').forEach((d,i)=>d.classList.toggle('on',i===n));q('[data-t=prev]').style.visibility=n?'':'hidden';q('[data-t=next]').textContent=n===S.length-1?last:'Siguiente';q('[data-t=end]').style.visibility=n===S.length-1?'hidden':'';
      if(dir&&!calm.matches)b.animate([{opacity:0,transform:`translateX(${dir*28}px)`},{opacity:1,transform:'none'}],{duration:240,easing:ease});
      play(b);if(dir){box.scrollTop=0;q('#shh').focus({preventScroll:true})}};
    const done=()=>{stop();end()},go=d=>{const n=at+d;if(n<0)return;n>=S.length?done():show(n,d)};
    el.addEventListener('click',e=>{const a=e.target.closest('[data-t]')?.dataset.t;if(a)a==='end'?done():go(a==='next'?1:-1)});
    el.addEventListener('keydown',e=>{if(e.key==='ArrowRight'&&at<S.length-1)go(1);if(e.key==='ArrowLeft')go(-1)});
    let x=0,y=0;el.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY},{passive:true});
    el.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*2&&!(dx<0&&at===S.length-1))go(dx<0?1:-1)},{passive:true});
    box.addEventListener('close',stop,{once:true});if(!box.open)box.showModal();show(0,0);q('[data-t=next]').focus({preventScroll:true});
  }
  return {open};
})();
