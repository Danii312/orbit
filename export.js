// ---- Exportar un mes a Excel o PDF, sin librerías externas. ----
const TIPO={semana:'Dinero semanal',extra:'Extra',ahorro:'Gasto de ahorros',ingreso:'Ingreso'};
// Celdas: texto, {m:céntimos,f:fórmula} o {d:'AAAA-MM-DD'}. Una fila con total:true va en negrita.
function monthTables(st,k,today){
  const c=calc(st,k,today),R=(cells,total)=>({cells,total}),pot=id=>st.pots.find(p=>p.id===id)?.name,pend=sum(c.weeks,w=>w.closed&&!w.ok?w.left:0);
  const tipo=x=>c.whole&&x.type==='semana'?'Dinero del mes':TIPO[x.type];
  const S=n=>r=>`SUM(B${r-n}:B${r-1})`;
  const sav=[['Ahorro fijo',c.kept],[c.whole?'Sobrante del dinero del mes confirmado':'Sobrante de semanas confirmado',c.fromWeeks],['Sobrante del fondo de extras',c.ended?c.extraLeft+c.passed:0],['Ingresos directos a ahorros',c.direct],['Gastado de ahorros',0-c.out]];
  const note=[];if(c.passed)note.push('Lo que faltó en el fondo de extras se descuenta de los extras del mes siguiente, no de los ahorros.');if(!c.ended)note.push('El mes no ha terminado: el sobrante del fondo de extras se sumará al acabar.');if(pend)note.push(c.whole?'El sobrante del dinero del mes está sin confirmar y aún no cuenta como ahorro.':'Hay sobrantes de semanas sin confirmar que aún no cuentan como ahorro.');
  return [
   {sheet:'Resumen',title:'Reparto de la nómina',w:[.72,.28],head:['Concepto','Importe'],rows:[...[['Nómina',c.m.salary],['Ingresos al fondo de extras',c.income],['Gastos fijos',0-c.fixed],['Ahorro fijo',0-c.m.saving],...(c.debt?[['Lo que faltó el mes anterior',0-c.debt]]:[]),[c.whole?'Dinero para el mes':'Dinero para las semanas',0-c.weekSum]].map(([a,m])=>R([a,{m}])),R(['Fondo de extras disponible',{m:c.extraBase,f:S(c.debt?6:5)}],true),R(['Gastado del fondo de extras',{m:0-c.extraSpent}]),R([c.whole?'Exceso del mes cubierto con extras':'Exceso de semanas cubierto con extras',{m:0-c.over}]),R(['Fondo de extras restante',{m:c.extraLeft,f:S(3)}],true)]},
   {sheet:'Resumen',title:'Ahorro del mes',w:[.72,.28],head:['Origen','Importe'],rows:[...sav.map(([a,m])=>R([a,{m}])),R(['Ahorrado este mes',{m:c.saved,f:S(5)}],true)],note:note.join(' ')},
   {sheet:'Gastos fijos',title:'Gastos fijos',w:[.34,.17,.17,.32],head:['Concepto','Importe','Estado','Tipo'],rows:[...c.m.fixed.map(f=>R([f.name,{m:due(f,k)},f.from>k?`Empieza en ${f.from.slice(5)}/${f.from.slice(0,4)}`:f.paid?'Pagado':f.year?'Apartado':'Pendiente',f.end?`A plazos, hasta ${f.end.slice(5)}/${f.end.slice(0,4)}`:(f.sub?'Suscripción ':'Gasto fijo ')+(every(f)===1?'mensual':every(f)===12?'anual':everyTxt(every(f)))])),R(['Total',{m:c.fixed,f:c.m.fixed.length?S(c.m.fixed.length):null},'',''],true)]},
   {sheet:c.whole?'Dinero del mes':'Semanas',title:c.whole?'Dinero del mes':'Semanas',w:[.13,.13,.17,.17,.17,.23],head:['Desde','Hasta','Presupuesto','Gastado','Resultado','Estado'],rows:[...c.weeks.map(w=>R([{d:w.start},{d:w.end},{m:w.budget},{m:w.spent},{m:w.left,f:r=>`C${r}-D${r}`},w.left<0?'Cubierto con extras':!w.closed?w.now?'En curso':'Sin empezar':w.ok?'Pasado a ahorros':'Sin confirmar'])),R(['Total','',...['C','D','E'].map((x,i)=>({m:[c.weekSum,sum(c.weeks,w=>w.spent),sum(c.weeks,w=>w.left)][i],f:r=>`SUM(${x}${r-c.weeks.length}:${x}${r-1})`})),''],true)]},
   {sheet:'Movimientos',title:'Movimientos',w:[.13,.31,.17,.22,.17],head:['Fecha','Concepto','Categoría','Tipo','Importe'],rows:[...c.mv].sort((a,b)=>a.date.localeCompare(b.date)||a.upd-b.upd).map(x=>R([{d:x.date},x.note||tipo(x),x.cat||'',tipo(x)+(x.type==='ingreso'?x.to==='ahorro'?' a ahorros':' a extras':pot(x.pot)?': '+pot(x.pot):''),{m:x.type==='ingreso'?x.amount:-x.amount}])),note:c.mv.length?'':'No hay movimientos este mes.'}
  ];
}
function zip(files){ // ZIP sin compresión
  const T=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=T[(c^x)&255]^(c>>>8);return ~c>>>0};
  const le=(n,s)=>Array.from({length:s},(_,i)=>(n>>>(8*i))&255),enc=new TextEncoder(),out=[],dir=[];let pos=0,dl=0;
  for(const [name,text] of files){
    const n=enc.encode(name),d=enc.encode(text),h=[...le(20,2),...le(0x800,2),...le(0,2),...le(0,2),...le(33,2),...le(crc(d),4),...le(d.length,4),...le(d.length,4),...le(n.length,2),0,0];
    const L=new Uint8Array([80,75,3,4,...h,...n]),C=new Uint8Array([80,75,1,2,20,0,...h,...le(0,2),...le(0,2),...le(0,2),...le(0,4),...le(pos,4),...n]);
    out.push(L,d);pos+=L.length+d.length;dir.push(C);dl+=C.length;
  }
  return new Blob([...out,...dir,new Uint8Array([80,75,5,6,0,0,0,0,...le(files.length,2),...le(files.length,2),...le(dl,4),...le(pos,4),0,0])]);
}
function toXlsx(tables,heading){
  const x=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),col=i=>String.fromCharCode(65+i);
  const serial=d=>Math.round((Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8))-Date.UTC(1899,11,30))/864e5);
  const names=[...new Set(tables.map(t=>t.sheet))],H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',NS='http://schemas.openxmlformats.org/',M=NS+'spreadsheetml/2006/main',RL=NS+'officeDocument/2006/relationships';
  const sheets=names.map(n=>{
    let r=0,rows='';const width=[];
    const row=(cells,total,head)=>{r++;rows+=`<row r="${r}">`+cells.map((c,i)=>{const at=`r="${col(i)}${r}"`;
      if(c&&c.m!==undefined){width[i]=Math.max(width[i]||0,14);return`<c ${at} s="${total?5:2}">${c.f?`<f>${c.f(r)}</f>`:''}<v>${c.m/100}</v></c>`}
      if(c&&c.d){width[i]=Math.max(width[i]||0,12);return`<c ${at} s="3"><v>${serial(c.d)}</v></c>`}
      if(head!=='t'&&head!=='n')width[i]=Math.min(45,Math.max(width[i]||0,c.length+3));
      return`<c ${at} t="inlineStr" s="${head==='t'?6:head==='n'?0:head?1:total?4:0}"><is><t xml:space="preserve">${x(c)}</t></is></c>`}).join('')+'</row>'};
    row([heading],false,'t');r++;
    for(const t of tables.filter(t=>t.sheet===n)){row([t.title],false,'t');row(t.head,false,true);t.rows.forEach(q=>row(q.cells,q.total));if(t.note)row([t.note],false,'n');r++}
    const w=width.map((v,i)=>`<col min="${i+1}" max="${i+1}" width="${v}" customWidth="1"/>`).join('');
    return H+`<worksheet xmlns="${M}"><cols>${w}</cols><sheetData>${rows}</sheetData><pageSetup paperSize="9" orientation="portrait"/></worksheet>`;
  });
  const font=(b,s,c)=>`<font>${b?'<b/>':''}<sz val="${s}"/>${c?`<color rgb="${c}"/>`:''}<name val="Calibri"/></font>`,xf=(n,f,l)=>`<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`;
  return zip([
   ['[Content_Types].xml',H+`<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
   ['_rels/.rels',H+`<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${RL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
   ['xl/workbook.xml',H+`<workbook xmlns="${M}" xmlns:r="${RL}"><sheets>${names.map((n,i)=>`<sheet name="${x(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
   ['xl/_rels/workbook.xml.rels',H+`<Relationships xmlns="${NS}package/2006/relationships">${names.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${RL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${names.length+1}" Type="${RL}/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml',H+`<styleSheet xmlns="${M}"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00&quot; €&quot;;[Red]-#,##0.00&quot; €&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4">${font(0,11)}${font(1,11,'FFFFFFFF')}${font(1,11)}${font(1,14)}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF101418"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7">${xf(0,0,0)}${xf(0,1,2)}${xf(164,0,0)}${xf(165,0,0)}${xf(0,2,0)}${xf(164,2,0)}${xf(0,3,0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
   ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,s])]);
}
function toPdf(tables,heading,money){
  const W=595,X=48,w=W-2*X,FS=9.5,pages=[];let y,o;
  const enc=s=>[...String(s)].map(c=>c==='€'?'\x80':c==='…'?'\x85':c==='−'?'-':c>'\xff'||c<' '?'?':c).join('').replace(/[\\()]/g,'\\$&');
  const g=document.createElement('canvas').getContext('2d'),tw=(s,z,b)=>{g.font=`${b?'bold ':''}${z}px Helvetica,Arial,sans-serif`;return g.measureText(s).width*1.03};
  const nw=(s,z)=>[...s].reduce((t,c)=>t+(/[\d€]/.test(c)?556:c==='-'?333:278),0)*z/1000;
  const fit=(s,max,z,b)=>{s=String(s);if(tw(s,z,b)<=max)return s;while(s&&tw(s+'…',z,b)>max)s=s.slice(0,-1);return s+'…'};
  const text=(s,x,z,b,c='0.06 0.08 0.09')=>o.push(`BT /F${b?2:1} ${z} Tf ${c} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${enc(s)}) Tj ET`);
  const page=()=>{o=[];pages.push(o);y=790},need=h=>{if(y-h<54){page();return true}};
  page();text(heading,X,20,true);y-=34;
  for(const t of tables){
    const num=t.head.map((_,i)=>t.rows.some(r=>r.cells[i]&&r.cells[i].m!==undefined));
    const line=(cells,b,c)=>{let x=X;cells.forEach((q,i)=>{const cw=t.w[i]*w;
      const s=q&&q.m!==undefined?money(q.m).replace(/\s/g,' '):q&&q.d?q.d.split('-').reverse().join('/'):q;
      if(q&&q.m!==undefined)text(s,x+cw-6-nw(s,FS),FS,b,q.m<0?'0.59 0.2 0.2':c);
      else if(num[i]&&s)text(s,x+cw-6-tw(s,FS,b),FS,b,c);else if(s)text(fit(s,cw-12,FS,b),x+6,FS,b,c);x+=cw})};
    const head=()=>{o.push(`0.06 0.08 0.09 rg ${X} ${y-6} ${w} 19 re f`);line(t.head,true,'1 1 1');y-=20};
    need(80);text(t.title,X,13,true);y-=22;head();
    t.rows.forEach(r=>{if(need(20))head();line(r.cells,r.total);o.push(`0.85 0.87 0.88 RG 0.5 w ${X} ${y-6} m ${X+w} ${y-6} l S`);y-=18});
    if(t.note){need(20);const words=t.note.split(' ');let l='';for(const q of [...words,null]){if(q===null||tw(l+' '+q,9)>w-6){text(l,X,9,false,'0.34 0.38 0.42');y-=13;l=q||''}else l=l?l+' '+q:q}}
    y-=22;
  }
  pages.forEach((p,i)=>{o=p;y=30;text(`Página ${i+1} de ${pages.length}`,X,8.5,false,'0.34 0.38 0.42')});
  const objs=['<</Type/Catalog/Pages 2 0 R>>',`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_,i)=>`${5+2*i} 0 R`).join(' ')}]>>`,...['','-Bold'].map(b=>`<</Type/Font/Subtype/Type1/BaseFont/Helvetica${b}/Encoding/WinAnsiEncoding>>`)];
  pages.forEach((p,i)=>{const s=p.join('\n');objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${6+2*i} 0 R>>`,`<</Length ${s.length}>>stream\n${s}\nendstream`)});
  let out='%PDF-1.4\n';const at=objs.map((b,i)=>{const p=out.length;out+=`${i+1} 0 obj\n${b}\nendobj\n`;return p}),sx=out.length;
  out+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n${at.map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')}trailer<</Size ${objs.length+1}/Root 1 0 R>>\nstartxref\n${sx}\n%%EOF`;
  return new Blob([Uint8Array.from(out,c=>c.charCodeAt(0))]);
}
