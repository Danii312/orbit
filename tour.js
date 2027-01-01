// ---- Tutorial: cinco pantallas cortas con datos inventados. No lee ni cambia los datos de la persona. ----
// En las escenas: data-in = cuándo aparece (ms); data-st = pasos «ms:valor» de una cifra (€) o del ancho de una barra (%).
// El HTML lleva siempre el resultado final, así que sin animaciones se ve completo.
const tour=(()=>{
  const row=(ms,a,b,c='')=>`<div class="t-row" data-in="${ms}"><span>${a}</span><b class="${c}">${b}</b></div>`;
  const num=(st,v)=>`<b class="t-big" data-st="${st}">${v} €</b>`,bar=(st,w)=>`<div class="bar"><i data-st="${st}" style="width:${w}%"></i></div>`;
  const S=[
   ['Tu nómina, repartida','Dices cuánto has cobrado y Orbitra lo reparte en cuatro partes. Así sabes qué puedes gastar.',
    `<div class="t-pay" data-in="0"><small>Nómina</small><b>1.500 €</b></div><div class="t-split">${[['Fijos','750 €',50,'f'],['Ahorro','200 €',13.4,'a'],['Semanas','400 €',26.6,'s'],['Extras','150 €',10,'e']].map(([n,v,w,c],i)=>`<i class="${c}" data-st="0:0|${600+i*450}:${w}" style="width:${w}%"></i>`).join('')}</div><div class="t-leg">${[['Fijos','750 €','f'],['Ahorro','200 €','a'],['Semanas','400 €','s'],['Extras','150 €','e']].map(([n,v,c],i)=>`<div data-in="${700+i*450}"><i class="${c}"></i><span>${n}</span><b>${v}</b></div>`).join('')}</div>`],
   ['Semana y extras','El amarillo es para lo de cada semana: comida, gasolina, salir. El violeta, para lo que surge de vez en cuando.',
    `<div class="t-hero"><small>Esta semana</small>${num('0:100|900:65','65')}${bar('0:100|900:65',65)}</div>${row(700,'Supermercado','−35 €','bad')}<div class="t-hero extra" data-in="1500"><small>Extras</small>${num('0:150|2300:120','120')}${bar('0:100|2300:80',80)}</div>`],
   ['Pagos fijos con aviso','Alquiler, recibos y suscripciones se descuentan solos. La campanita y Google Calendar te avisan antes de cada cobro.',
    `<div class="t-row"><span><i class="t-ck" data-tick="900"></i>Alquiler</span><b class="bad">−600 €</b></div><div class="t-row" data-in="1500"><span><i class="t-ck off"></i>Seguro<small>360 € al año</small></span><b class="bad">−30 €</b></div><div class="t-row t-note" data-in="2300"><span><strong>Spotify</strong> en 3 días</span><b>11 €</b></div>`],
   ['Tu banco, sin copiar nada','Si lo conectas, ves tu saldo y los movimientos nuevos. Tú solo dices de dónde sale cada uno.',
    `<div class="t-row" data-in="0"><span><strong>Mi banco</strong><small>Solo lectura</small></span><b>1.432 €</b></div><div class="t-goal" data-in="700"><div class="t-row"><span><strong>Supermercado</strong><small>Hoy</small></span><b class="bad">−23 €</b></div><div class="t-src"><span class="on"><i class="tp semana"></i>Semana</span><span><i class="tp extra"></i>Extras</span><span><i class="tp ahorro"></i>Ahorros</span></div></div>`],
   ['Ahorra y decide mejor','Lo que sobra pasa a tus ahorros y objetivos. Y si dudas con una compra, pregúntale a Orbitra.',
    `<div class="t-goal"><div class="t-row"><span><strong>Viaje</strong><small>Para agosto</small></span>${num('0:600|900:633','633')}</div>${bar('0:60|900:63.3',63.3)}</div><div class="ver good" data-in="1700"><strong>¿Me lo puedo permitir?</strong><p>Sí. Te quedarían 85 € de extras.</p></div>`]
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
  }
  // box: ventana donde se pinta; end: qué hacer al terminar o saltar; last: texto del último botón.
  function open(box,end,last){
    at=0;box.innerHTML=`<div class="tour"><div class="row"><small class="mut" id="tn"></small><button type="button" class="txt" data-t="end">Saltar</button></div><div id="tb"></div><div class="t-dots" aria-hidden="true">${S.map(()=>'<i></i>').join('')}</div><div class="row"><button type="button" data-t="prev">Atrás</button><button type="button" class="pri" data-t="next"></button></div></div>`;
    const el=box.firstElementChild,q=s=>el.querySelector(s);
    const show=(n,dir)=>{at=n;const [t,p,sc]=S[n],b=q('#tb');q('#tn').textContent=`${n+1} de ${S.length}`;
      b.innerHTML=`<div class="t-sc" aria-hidden="true">${sc}</div><h2 id="shh" tabindex="-1">${t}</h2><p>${p}</p>`;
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
