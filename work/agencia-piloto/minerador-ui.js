(() => {
'use strict';
// Everything in the report is imported data. Never render it as markup or
// follow an imported destination. Only link to a verified Meta Library ID.
const stages={recente:'Recente',persistente:'Persistente',outro:'Outros',encerrado:'Encerrado'};
const formatsPT=new Map([['VIDEO','Vídeo'],['IMAGE','Imagem'],['CAROUSEL','Carrossel'],['MULTI_IMAGES','Várias imagens'],['TEXT','Texto']]);
const formatPT=value=>formatsPT.get(value.toUpperCase())||value;
const number=new Intl.NumberFormat('pt-BR');
const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const str=value=>typeof value==='string'?value.replace(/[\0\u202a-\u202e\u2066-\u2069]/g,'').trim():'';
const fold=value=>str(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const quantity=(n,one,many)=>number.format(n)+' '+(n===1?one:many);
const status=active=>active===true?'Ativo':active===false?'Encerrado':'Status desconhecido';
const metric=n=>n===null?'—':number.format(n);
function normalize(row){
  const id=typeof row.id==='string'&&/^[1-9]\d{0,39}$/.test(row.id)?row.id:'';
  const canonical='https://www.facebook.com/ads/library/?id='+id;
  const url=id&&row.url===canonical?canonical:'';
  const data={id,url,days:count(row.days),variants:count(row.variants),score:count(row.score),
    active:typeof row.active==='boolean'?row.active:null,
    stage:typeof row.stage==='string'&&Object.hasOwn(stages,row.stage)?row.stage:'outro'};
  for(const field of ['page','title','body','format','domain','cta','start','busca'])data[field]=str(row[field]);
  return data;
}
function csv(rows){
  // Quote every field and neutralize spreadsheet formulas, including after
  // invisible characters or compatibility forms of =, +, -, and @.
  function cell(value){
    const text=String(value??'');
    const guard=/^[\s\p{C}]*[=+\-@]/u.test(text.normalize('NFKC'))?"'":'';
    return '"'+guard+text.replace(/"/g,'""')+'"';
  }
  const lines=['page_name;days_running;variants;start_date;format;cta;title;body;link_url;library_url;busca;ad_id;score;is_active;stage;domain'];
  for(const r of rows){
    // A domain does not identify the advertiser's destination page.
    lines.push([r.page,r.days,r.variants,r.start,r.format,r.cta,r.title,r.body,'',r.url,r.busca,
      r.id,r.score,r.active,r.stage,r.domain].map(cell).join(';'));
  }
  return new Blob(['\uFEFF',lines.join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8'});
}
function report(root,data,download){
  const rows=(data.rows||[]).filter(r=>r&&typeof r==='object').slice(0,1000).map(normalize);
  const grouped=Math.max(rows.length,count(data.grouped)||0);
  const books=rows.map(row=>fold([row.page,row.title,row.domain,row.id,row.body,row.cta,row.format,formatPT(row.format)].join(' ')));
  const sponsors=(data.advertisers||[]).filter(a=>a&&str(a.page)&&count(a.count)!==null).slice(0,10);
  const pageSize=6;
  let selected='',filtered=[],offset=0;
  root.replaceChildren();
  root.classList.add('orb-miner');
  function make(parent,tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(parent,cls,text,action){
    const b=make(parent,'button',cls,text);
    b.type='button';b.onclick=action;
    return b;
  }
  function filter(cls,label,options){
    const field=make(controls,'select',cls);
    field.setAttribute('aria-label',label);
    for(const [value,text] of options)make(field,'option','',text).value=value;
    field.onchange=apply;
    return field;
  }
  const heading=make(root,'div','mn-heading');
  make(heading,'h3','','Ranking de anúncios');
  const save=button(heading,'mn-export m-green','Baixar CSV',()=>{
    if(!filtered.length||!download)return;
    const url=URL.createObjectURL(csv(filtered));
    try{download('orbita-anuncios.csv',url)}
    catch{URL.revokeObjectURL(url);notice.textContent='Não foi possível baixar o CSV. Tente novamente.'}
  });
  save.title='Exportar todos os grupos filtrados';
  const metrics=make(root,'div','mn-stats');
  for(const [text,value] of [['Linhas',data.total],['IDs únicos',data.unique],['Grupos',grouped],['Descartadas',data.discarded]]){
    const stat=make(metrics,'div');
    make(stat,'strong','',metric(count(value)));
    make(stat,'span','',text);
  }
  if(grouped>rows.length)make(root,'p','mn-cut','A lista, os filtros e o CSV cobrem os primeiros '+number.format(rows.length)+' de '+number.format(grouped)+' grupos.');
  const about=make(root,'details','mn-about');
  make(about,'summary','','Como ler a pontuação');
  make(about,'p','','A pontuação soma os dias de veiculação ao dobro das variações. Um traço indica dado ausente. Recentes têm menos de 7 dias e pelo menos 3 variações. Persistentes têm 7 dias ou mais. Os dados refletem o arquivo importado.');
  if(sponsors.length){
    const ranking=make(root,'details','mn-advertisers');
    make(ranking,'summary','','Principais anunciantes');
    make(ranking,'p','','IDs únicos no arquivo completo. Selecione uma linha para filtrar pelo nome da página.');
    const max=Math.max(1,...sponsors.map(a=>a.count));
    for(const {page,count:n} of sponsors){
      const name=str(page);
      const b=button(ranking,'mn-advertiser','',()=>{
        selected=selected===name?'':name;
        apply();
      });
      make(b,'span','mn-name',name);
      const bar=make(b,'span','mn-meter');
      make(bar,'i').style.width=(100*n/max)+'%';
      make(b,'span','mn-number',number.format(n));
    }
  }
  const controls=make(root,'div','mn-controls');
  const search=make(controls,'input','mn-search');
  search.type='search';search.placeholder='Buscar texto, página ou ID';
  search.setAttribute('aria-label','Buscar anúncios');
  search.oninput=apply;
  const stage=filter('mn-stage','Fase',[['','Fase'],...Object.entries(stages)]);
  const active=filter('mn-active','Status',[['','Status'],['true','Ativos'],['false','Encerrados'],['null','Sem status']]);
  const formats=[...new Set(rows.map(r=>r.format).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const format=filter('mn-format','Formato',[['','Formato'],...formats.map(f=>[f,formatPT(f)])]);
  const line=make(root,'div','mn-line');
  const countLabel=make(line,'span','mn-count');
  countLabel.setAttribute('role','status');
  const reset=button(line,'mn-reset','Limpar filtros',()=>{
    search.value=stage.value=active.value=format.value=selected='';
    apply();search.focus();
  });
  const picked=button(root,'mn-picked','',()=>{selected='';apply();search.focus()});
  const list=make(root,'div','mn-results');
  const pagination=make(root,'div','mn-pages');
  const prev=button(pagination,'mn-prev m-stroke','Anteriores',()=>move(-1));
  const current=make(pagination,'span');
  const next=button(pagination,'mn-more m-stroke','Próximos',()=>move(1));
  const notice=make(root,'p','mn-notice','Tempo de veiculação e variações não comprovam vendas nem faturamento.');
  function move(dir){
    offset+=dir*pageSize;
    draw();
    list.querySelector('summary')?.focus();
  }
  function apply(){
    offset=0;
    const terms=fold(search.value).split(/\s+/).filter(Boolean);
    filtered=rows.filter((r,i)=>(!stage.value||r.stage===stage.value)&&(!active.value||String(r.active)===active.value)
      &&(!format.value||r.format===format.value)&&(!selected||fold(r.page)===fold(selected))
      &&terms.every(t=>books[i].includes(t)));
    reset.disabled=!search.value&&!stage.value&&!active.value&&!format.value&&!selected;
    save.disabled=!filtered.length||typeof download!=='function';
    picked.hidden=!selected;
    picked.textContent=selected?'Remover filtro · '+selected+' ×':'';
    root.querySelectorAll('.mn-advertiser').forEach((b,i)=>b.setAttribute('aria-pressed',String(selected===str(sponsors[i].page))));
    draw();
  }
  function draw(){
    list.replaceChildren();
    const n=filtered.length;
    countLabel.textContent=number.format(n)+' de '+quantity(rows.length,'grupo','grupos');
    pagination.hidden=n<=pageSize;
    prev.disabled=offset===0;
    next.disabled=offset+pageSize>=n;
    current.textContent=Math.floor(offset/pageSize)+1+' / '+Math.ceil(n/pageSize);
    if(!n)make(list,'p','mn-empty',rows.length?'Nenhum grupo com esses filtros.':'Não há anúncios válidos para mostrar.');
    for(const [i,r] of filtered.slice(offset,offset+pageSize).entries()){
      const row=make(list,'details','mn-row');
      const top=make(row,'summary');
      make(top,'span','mn-pos',String(offset+i+1).padStart(2,'0'));
      const main=make(top,'span','mn-main');
      make(main,'strong','',r.title||r.page||'Anúncio sem título');
      const details=[r.title&&r.page,formatPT(r.format),status(r.active)].filter(Boolean);
      make(main,'span','mn-sub',details.join(' · '));
      const factors=make(top,'span','mn-factors');
      make(factors,'span','',r.days===null?'Dias · —':quantity(r.days,'dia','dias'));
      make(factors,'span','',r.variants===null?'Variações · —':quantity(r.variants,'variação','variações'));
      const score=make(top,'span','mn-score');
      make(score,'strong','',metric(r.score));
      make(score,'span','','pontos');
      const info=make(row,'div','mn-info');
      const values=make(info,'dl');
      for(const [label,value] of [['Página',r.page],['Fase',stages[r.stage]],['Dias',metric(r.days)],
        ['Variações',metric(r.variants)],['Início',r.start.replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$3/$2/$1')],['Formato',formatPT(r.format)],['Status',status(r.active)],
        ['Domínio',r.domain],['Chamada',r.cta],['ID',r.id]]){
        const pair=make(values,'div');
        make(pair,'dt','',label);make(pair,'dd','',value||'—');
      }
      if(r.title)make(info,'strong','',r.title);
      make(info,'p','mn-copy',r.body||'Texto ausente no arquivo.');
      if(r.url){
        const link=make(info,'a','','Ver anúncio na Biblioteca da Meta');
        link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';
      }
    }
  }
  apply();
}
window.OrbitaMinerador={report};
})();
