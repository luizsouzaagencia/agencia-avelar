(() => {
'use strict';
// Keep the standalone player independent of the chat. Previews and downloads
// share the same simulation code. Edits never change the saved conversation.
const previews=new WeakMap();
function play(root,q){
  root.replaceChildren();
  root.classList.add('orb-funil');
  const steps=q.steps;
  const el=(p,tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    p.append(node);return node;
  };
  const btn=(p,cls,text,fn)=>{
    const b=el(p,'button',cls,text);b.type='button';b.onclick=fn;return b;
  };
  const index=i=>String(i+1).padStart(2,'0');
  const smooth=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  const header=el(root,'div','fn-head');
  el(header,'h3','fn-title',q.title);
  const strategy=el(header,'details','fn-strategy');
  el(strategy,'summary','','Estratégia');
  el(strategy,'p','',q.strategy);
  const tools=el(root,'div','fn-tools');
  el(tools,'span','fn-legend fn-positive','Sim');
  el(tools,'span','fn-legend fn-negative','Não');
  const path=[];
  const back=btn(tools,'fn-back','Voltar',()=>{if(path.length)show(path.pop())});
  btn(tools,'fn-reset','Início',()=>{path.length=0;show(0)});
  const map=el(root,'div','fn-map');
  map.setAttribute('role','group');map.setAttribute('aria-label','Mapa do funil. Selecione uma etapa.');
  map.tabIndex=0;
  const canvas=el(map,'div','fn-canvas');
  const panel=el(root,'div','fn-panel');
  panel.setAttribute('aria-live','polite');
  let current=0;

  // Assign one column per depth in the graph. Rejoining branches line up
  // after all their predecessors, independent of their numbering.
  const edges=[],incoming=steps.map(()=>0),depth=steps.map(()=>0);
  for(const [from,step] of steps.entries()){
    for(const branch of ['yes','no']){
      const to=step[branch]-1;
      if(!Number.isInteger(to)||!steps[to]||from===to)continue;
      edges.push({from,to,branch});incoming[to]++;
    }
  }
  const queue=steps.map((s,i)=>i).filter(i=>!incoming[i]);
  for(const i of queue){
    for(const edge of edges.filter(e=>e.from===i)){
      depth[edge.to]=Math.max(depth[edge.to],depth[i]+1);
      if(!--incoming[edge.to])queue.push(edge.to);
    }
  }
  const width=144,height=70,col=204,row=94,pad=18;
  const groups=Array.from({length:Math.max(...depth)+1},()=>[]);
  depth.forEach((d,i)=>groups[d].push(i));
  const rows=Math.max(...groups.map(g=>g.length));
  const long=edges.filter(e=>depth[e.to]>depth[e.from]+1);
  const upper=long.filter(e=>e.branch==='yes'),lower=long.filter(e=>e.branch==='no');
  const top=pad+upper.length*9,left=pad;
  const bottom=top+height+(rows-1)*row;
  const coords=depth.map((d,i)=>{
    const group=groups[d];
    return {x:left+col*d,y:top+row*(group.indexOf(i)+(rows-group.length)/2)};
  });
  const W=2*pad+width+col*(groups.length-1),H=bottom+lower.length*9+pad;
  canvas.style.width=W+'px';canvas.style.height=H+'px';
  function svg(tag,parent,attrs){
    const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))item.setAttribute(k,v);
    parent.append(item);return item;
  }
  const links=svg('svg',canvas,{width:W,height:H,'aria-hidden':'true'});
  for(const edge of edges){
    const {from,to,branch}=edge,a=coords[from],b=coords[to];
    const yes=branch==='yes',sign=yes?-1:1;
    const x=a.x+width,y=a.y+height/2+sign*10;
    const end=b.x-5,mid=b.y+height/2+sign*7;
    let d='M '+x+' '+y;
    if(long.includes(edge)){
      const rail=yes?top-13-upper.indexOf(edge)*9:bottom+13+lower.indexOf(edge)*9;
      d+=' h 10 Q '+(x+20)+' '+y+' '+(x+20)+' '+(y+sign*10)+
        ' V '+(rail-sign*10)+' q 0 '+sign*10+' 10 '+sign*10+' H '+(end-30)+
        ' q 10 0 10 '+(-sign*10)+' V '+(mid+sign*10)+' Q '+(end-20)+' '+mid+' '+(end-10)+' '+mid+' H '+end;
    }else d+=' C '+(x+29)+' '+y+' '+(end-29)+' '+mid+' '+end+' '+mid;
    edge.line=svg('g',links,{class:'fn-link '+(yes?'fn-positive':'fn-negative')});
    svg('path',edge.line,{d,fill:'none',stroke:'currentColor','stroke-width':1.8});
    svg('path',edge.line,{d:'M '+(end-3)+' '+(mid-4)+' l 7 4 -7 4 z',fill:'currentColor'});
  }
  const nodes=steps.map((s,i)=>{
    const b=btn(canvas,'fn-node','',()=>go(i));
    b.dataset.step=i+1;
    b.style.left=coords[i].x+'px';b.style.top=coords[i].y+'px';
    b.style.width=width+'px';b.style.height=height+'px';
    b.title=s.name;
    el(b,'span','fn-node-no','Etapa '+index(i));
    el(b,'span','fn-node-name',s.name);
    return b;
  });
  let drag;
  map.onpointerdown=e=>{
    if(e.pointerType!=='mouse'||e.button!==0||e.target.closest('button'))return;
    drag={x:e.clientX,y:e.clientY,left:map.scrollLeft,top:map.scrollTop};
    map.setPointerCapture(e.pointerId);
  };
  map.onpointermove=e=>{
    if(!drag)return;
    map.scrollLeft=drag.left+drag.x-e.clientX;
    map.scrollTop=drag.top+drag.y-e.clientY;
  };
  map.onlostpointercapture=()=>{drag=null};
  function go(i){
    if(i!==current){path.push(current);show(i)}
  }
  function show(i,focus=true){
    current=i;back.disabled=!path.length;
    const s=steps[i];
    nodes.forEach((node,j)=>node.setAttribute('aria-pressed',String(j===i)));
    for(const edge of edges)edge.line.classList.toggle('fn-lit',edge.from===i);
    if(s)map.scrollTo({left:coords[i].x-pad,top:coords[i].y-(map.clientHeight-height)/2,behavior:focus?smooth():'instant'});
    panel.replaceChildren();
    const desc=el(panel,'div','fn-desc');
    el(desc,'span','fn-position',s?'Etapa '+(i+1)+' de '+steps.length:'Fim do percurso');
    const title=el(desc,'h4','fn-name',s?s.name:'Percurso encerrado');
    title.tabIndex=-1;
    if(s){
      el(desc,'p','fn-objective',s.objective);
      const copy=el(panel,'div','fn-script');
      el(copy,'span','fn-label','Texto sugerido');
      el(copy,'p','fn-copy',s.copy);
      const metric=el(panel,'div','fn-watch');
      el(metric,'span','fn-label','O que acompanhar');
      el(metric,'span','fn-metric',s.metric);
    }
    const choices=el(panel,'div','fn-paths');
    if(s&&(s.yes||s.no)){
      for(const [key,label] of [['yes','Sim'],['no','Não']]){
        const to=s[key]-1;
        const next=btn(choices,'fn-'+key,'',()=>go(to));
        el(next,'span',key==='yes'?'fn-positive':'fn-negative',label);
        el(next,'span','',steps[to]?index(to)+' · '+steps[to].name:'Encerrar percurso');
      }
    }else{
      el(choices,'span','fn-end','Fim deste caminho');
      btn(choices,'fn-restart','Voltar ao início',()=>{path.length=0;show(0)});
    }
    if(focus){
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
  show(0,false);

  const sim=el(root,'details','fn-sim');
  el(sim,'summary','','Simular ticket e margem');
  const section=el(sim,'div','fn-finance');
  el(section,'p','fn-hint','Simulação editável. A taxa indica a parcela de todas as vendas de entrada que inclui cada adicional. Campos vazios indicam dados não informados.');
  const data=q.economics||{},base={price:data.price??null,cost:data.cost??null};
  // play() is also embedded as-is in the standalone download.
  const code=data.currency||'BRL';
  const locale=data.locale||({BRL:'pt-BR',EUR:'pt-PT',USD:'en-US'})[code];
  const currency=new Intl.NumberFormat(locale,{style:'currency',currency:code});
  const unit=({BRL:'R$',EUR:'€',USD:'US$'})[code];
  const labelPattern=({BRL:/^(?:R\$|BRL)|(?:R\$|BRL|real|reais)$/i,
    EUR:/^(?:€|EUR)|(?:€|EUR|euros?)$/i,USD:/^(?:US\$|\$|USD)|(?:US\$|\$|USD|d[óo]lar(?:es)?)$/i})[code];
  const extras=(data.extras||[]).map(({name,price,cost,rate})=>({name,price:price??null,cost:cost??null,rate:rate??null}));
  const edited={...base,extras};
  if(data.currency)Object.assign(edited,{currency:code,locale});
  const fields=[];
  function inputs(item,isBase){
    const group=el(section,'div',isBase?'fn-base':'fn-extra');
    el(group,'strong','fn-product',isBase?'Oferta de entrada':item.name);
    for(const [key,title] of [['price','Preço ('+unit+')'],['cost','Custo ('+unit+')'],['rate','Taxa (%)']]){
      if(isBase&&key==='rate')continue;
      const label=el(group,'label','',title);
      const input=el(label,'input','fn-'+key);
      input.setAttribute('aria-label',label.textContent+' · '+(isBase?'Oferta de entrada':item.name));
      input.type='text';input.inputMode='decimal';input.autocomplete='off';input.placeholder='—';
      input.value=item[key]==null?'':item[key].toLocaleString(locale,{useGrouping:false,maximumSignificantDigits:21});
      input.maxLength=20;
      fields.push({item,input,key,initial:input.value});
      input.oninput=update;
    }
  }
  inputs(edited,true);extras.forEach(item=>inputs(item,false));
  const warning=el(section,'p','fn-warning');
  warning.setAttribute('role','status');
  const outputs=el(section,'div','fn-outputs');
  outputs.setAttribute('aria-live','polite');
  function outcome(cls,title){
    const box=el(outputs,'div');
    el(box,'span','',title);
    return el(box,'strong',cls,'—');
  }
  const ticket=outcome('fn-ticket','Ticket médio');
  const margin=outcome('fn-margin','Margem antes da mídia');
  el(section,'p','fn-hint','O ticket soma a entrada ao valor dos adicionais ponderado pelas taxas. A margem desconta apenas os custos informados. Valores simulados por pedido.');
  btn(section,'fn-restore','Restaurar valores',()=>{for(const field of fields)field.input.value=field.initial;update()});
  function update(){
    let invalid=false,places=0;
    const rates=new Map();
    for(const {item,input,key} of fields){
      const raw=input.value.trim();
      const rate=key==='rate';
      let normalized=rate?raw.replace(/\s*%$/,''):raw.replace(labelPattern,'').trim();
      if(!rate&&/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(normalized))normalized=normalized.replace(/\./g,'');
      else if(!rate&&/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(normalized))normalized=normalized.replace(/,/g,'');
      else if(!rate&&/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(normalized))normalized=normalized.replace(/\s/g,'');
      normalized=normalized.replace(',','.');
      const pattern=rate?/^\d+(?:\.\d+)?$/:/^\d+(?:\.\d{1,2})?$/;
      const n=pattern.test(normalized)?Number(normalized):NaN;
      const ok=Number.isFinite(n)&&n<=(rate?100:1e9)&&!(rate&&n===100&&/\.\d*[1-9]/.test(normalized));
      input.setAttribute('aria-invalid',String(!!raw&&!ok));
      if(raw&&!ok)invalid=true;
      item[key]=ok?n:null;
      if(ok&&rate){
        const [whole,fraction='']=normalized.split('.');
        rates.set(item,{whole,fraction});
        places=Math.max(places,fraction.length);
      }
    }
    // Keep each rate at its entered precision. Round only the final value.
    const units=n=>BigInt(Math.round(n*100));
    const scale=100n*10n**BigInt(places);
    function total(key){
      if(edited[key]===null||extras.some(x=>x.rate===null||x[key]===null))return null;
      return extras.reduce((sum,x)=>{
        const {whole,fraction}=rates.get(x);
        return sum+units(x[key])*BigInt(whole+fraction.padEnd(places,'0'));
      },units(edited[key])*scale);
    }
    function format(v){
      if(v===null)return '—';
      const cents=(v+(v<0n?-1n:1n)*scale/2n)/scale;
      return currency.format(Number(cents)/100);
    }
    const sales=total('price'),cost=total('cost');
    ticket.textContent=format(sales);
    margin.textContent=format(sales!==null&&cost!==null?sales-cost:null);
    margin.classList.toggle('fn-negative',sales!==null&&cost!==null&&sales<cost);
    warning.textContent=invalid?'Confira os valores em '+code+' com até duas casas decimais e as taxas de 0 a 100%.':
      sales===null?'Para calcular o ticket, preencha os preços e as taxas.':cost===null?'Preencha os custos para calcular a margem.':'';
    warning.hidden=!warning.textContent;
    warning.classList.toggle('fn-negative',invalid);
  }
  update();
  if(typeof previews!=='undefined')previews.set(q,edited);
}
function save(q,download){
  const data=JSON.stringify({...q,economics:previews.get(q)||q.economics}).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const css=document.getElementById('orbita-funil-styles').textContent;
  const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
    '<title>Funil de vendas</title><style>'+css+'</style></head><body id="funil-page"><main class="orb-funil"></main><script>'+
    'const funnel='+data+';document.title=funnel.title;('+play.toString()+')(document.querySelector("main"),funnel);<\/script></body></html>';
  const slug=q.title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/^-+|-+$/g,'');
  download('funil-'+(slug||'orbita')+'.html',URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})));
}
window.OrbitaFunil={play,save};
})();
