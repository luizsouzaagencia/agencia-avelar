(() => {
'use strict';
const filters={escala:'Sinais de escala',lojas:'Lojas',todos:'Todos',salvos:'Salvos',recentes:'Recentes',encerrados:'Encerrados'};
const names={IMAGE:'Imagem',VIDEO:'Vídeo',CAROUSEL:'Carrossel',MULTI_IMAGES:'Carrossel',TEXT:'Texto',DYNAMIC:'Dinâmico'};
const niches=/* ORBITA_NICHES */{};
const researchNiches=Object.keys(niches).filter(k=>!['outros','indefinido'].includes(k));
const options=(initial,keys=Object.keys(niches))=>'<option value="">'+initial+'</option>'+keys.map(k=>'<option value="'+k+'">'+niches[k]+'</option>').join('');
const format=new Intl.NumberFormat('pt-BR');
const regions=new Intl.DisplayNames(['pt-BR'],{type:'region'});
const libraryChoice='<label class="of-library-choice"><input type="checkbox" data-open-library checked><span>Abrir a Biblioteca da Meta em uma guia do Chrome no Mac <small>Perfil exclusivo do Órbita</small></span></label>';
const skipLibrary=text=>/\b(?:offline|sem (?:usar |consultar |acessar )?(?:a |na )?(?:web|internet|biblioteca)|nao (?:use|acesse|consulte) (?:a )?(?:web|internet|biblioteca)|(?:sem abrir|nao abr[ai]\w*|nao (?:use|usar|acesse)|sem usar) (?:(?:uma?|a|o|nova|outra|nenhuma|qualquer) )*(?:guia|aba|janela|chrome|navegador|biblioteca|mac)|em segundo plano|sem navegador|sem guia|nao (?:execute|procure|pesquise|busque)|(?:apenas|so) simule)\b/.test(text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' '));
function sourceName(url){
  if(!url)return '';
  if(url.startsWith('https://bloom10x.com/breakdowns/'))return 'BLOOM10X';
  if(url.startsWith('https://www.facebook.com/ads/library/'))return 'Meta';
  if(url.startsWith('https://adradar.digital/'))return 'AdRadar';
  return '';
}
function checkPage(r){
  if(!/^[1-9]\d{0,39}$/.test(r.pageId)||!/^(?:[A-Z]{2}|ALL)$/.test(r.country))return '';
  return 'https://www.facebook.com/ads/library/?'+new URLSearchParams({active_status:'active',ad_type:'all',country:r.country,view_all_page_id:r.pageId});
}
const stamp=day=>day?.split('-').reverse().join('/');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(href,label,attributes='')=>'<a target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="'+esc(href)+'" '+attributes+'>'+esc(label)+' <span aria-hidden="true">↗</span></a>';
const bookmark='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
const modes='<div class="of-modes" aria-label="Visualização"><button type="button" data-mode="grid" title="Grade" aria-label="Grade" aria-pressed="true"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="1.6"/><path d="M10 3v14M3 10h14"/></svg></button><button type="button" data-mode="list" title="Lista" aria-label="Lista" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4h1m-1 6h1m-1 6h1M7 4h11M7 10h11M7 16h11"/></svg></button></div>';
const magnifier='<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
function creative(r,allowLibrary=!window.OrbitaWeb){
  const source=sourceName(r.sourceUrl);
  const bloom=source==='BLOOM10X',sample=source==='AdRadar'&&r.creativeVerified!==true;
  const meta=source==='Meta'||(!source&&r.source==='web');
  const confirmed=r.creativeVerified===true;
  const canRefresh=allowLibrary&&(r.refreshable===true||meta||bloom||sample);
  const capture=bloom&&!confirmed&&!r.refreshable&&r.imageUrl?.startsWith('https://bloom10x.com/images/breakdowns/');
  const visible=confirmed||(!meta&&!r.refreshable&&(!bloom||capture));
  const video=!!r.videoUrl&&!capture,poster=!video&&/^(VIDEO|VÍDEO)$/i.test(r.format);
  const canDownload=r.downloadable===true&&visible&&!capture&&!poster&&(video||!!r.imageUrl);
  return {video,poster,visible,capture,sample,canDownload,canRefresh};
}
const extensions={'video/mp4':'mp4','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
async function creativeFile(r,accountId,signal){
  const {canDownload,video}=creative(r);
  if(!canDownload||!accountId)throw Error();
  const res=window.OrbitaWeb?await window.OrbitaWeb.desk(accountId,'downloadCreative',{id:r.id},signal):
    await fetch('/api/desk/downloadCreative',{method:'POST',credentials:'same-origin',redirect:'error',
    headers:{'Content-Type':'application/json','X-Orbita-Account':accountId},body:JSON.stringify({id:r.id}),signal});
  const mime=res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if(!res.ok)throw Object.assign(Error(),{status:res.status});
  if(!Object.hasOwn(extensions,mime)||video!==(mime==='video/mp4'))throw Error();
  const blob=await res.blob();
  const head=new Uint8Array(await blob.slice(0,16).arrayBuffer());
  const bytes=String.fromCharCode(...head);
  const ext=extensions[mime];
  const valid={mp4:bytes.slice(4,8)==='ftyp'&&!/avif|heic/i.test(bytes),
    jpg:bytes.startsWith('\xff\xd8\xff'),png:bytes.startsWith('\x89PNG\r\n\x1a\n'),
    webp:bytes.startsWith('RIFF')&&bytes.slice(8,12)==='WEBP',gif:/^GIF8[79]a/.test(bytes),avif:bytes.slice(4,12)==='ftypavif'};
  if(signal.aborted||!valid[ext])throw Error();
  const cd=res.headers.get('content-disposition')||'';
  let file=cd.match(/filename="?([^";]+)"?/i)?.[1];
  const encoded=cd.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if(encoded)try{file=decodeURIComponent(encoded)}catch{}
  const name=file?.replace(/\.[^.]+$/,'').replace(/[^\p{L}\p{N}_ -]/gu,'').trim().slice(0,100);
  return {blob,filename:(name||'criativo-'+r.id)+'.'+ext};
}
function saveCreative({blob,filename}){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;
  document.body.append(a);
  try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
function mount({root,api,signal,openChat,research,remodel,libraryPreference,accountId}){
  const $=s=>root.querySelector(s);
  let filter='escala',offset=0,seq=0,debounce,batch=[],ids=null;
  root.innerHTML='<header class="view-head"><div><h1>Minerador</h1><p>Anúncios, criativos e páginas de produto encontrados pela equipe.</p></div>'+
    '<div class="of-actions">'+modes+'<input type="file" hidden accept=".csv,.json" multiple aria-label="Importar anúncios"><button type="button" class="btn ghost" data-importar>Importar arquivo</button>'+
    '<button type="button" class="btn primary" data-nova>'+magnifier+'Nova pesquisa</button></div></header>'+
    '<div class="of-scope" hidden><span>Resultados desta pesquisa</span><button type="button" class="btn ghost" data-todas-pesquisas>Todas as pesquisas</button></div>'+
    '<div class="of-bar"><nav aria-label="Filtrar anúncios">'+Object.entries(filters).map(([key,name])=>'<button type="button" data-filtro="'+key+'" aria-pressed="false">'+name+' <span></span></button>').join('')+'</nav>'+
    '<div class="of-controls"><label>'+magnifier+'<input type="search" maxlength="180" placeholder="Buscar nos resultados" aria-label="Buscar nos resultados"></label>'+
    '<select aria-label="Filtrar por nicho" id="of-niche-filter">'+options('Todos os nichos')+'</select>'+
    '<select aria-label="Filtrar por formato" id="of-format"><option value="">Todos os formatos</option><option value="IMAGE">Imagem</option><option value="VIDEO">Vídeo</option><option value="CAROUSEL">Carrossel</option></select></div></div>'+
    '<details class="of-criteria"><summary>Como identificamos sinais de escala?</summary><p>Um anúncio precisa estar ativo na coleta e ter pelo menos 7 dias de veiculação e 3 variações.</p>'+
    '<p>Para ofertas, contamos anúncios ativos distintos do mesmo anunciante que levam à mesma página, no mesmo país e na mesma data. Com 50 ou mais, a duração só entra no filtro quando solicitada. De 31 a 49, cada anúncio precisa ter pelo menos 6 dias.</p>'+
    '<p>Também entram lojas com pelo menos 50 anúncios em uma coleta dos últimos 60 dias. Na Meta e na BLOOM10X, usamos o volume registrado na página mesmo sem a duração de um criativo. No AdRadar, exigimos também um criativo com pelo menos 7 dias de veiculação.</p>'+
    '<p>O nicho considera a categoria informada e os dados da oferta. Você pode ajustá-lo em Fonte e detalhes → Editar oferta.</p>'+
    '<p>A aba Lojas reúne um exemplo por domínio ou anunciante. No AdRadar, estimamos a data da coleta pelo início e pela duração do anúncio. O símbolo ≈ indica volume aproximado. Esses sinais não confirmam vendas ou lucro.</p></details>'+
    '<div class="of-note" role="status" aria-live="polite"></div><div class="of-grid" aria-label="Resultados"></div><div class="of-pages"></div>'+
    '<dialog class="of-modal" aria-labelledby="of-title"><form><h2 id="of-title">Nova pesquisa</h2>'+
    '<label for="of-brief-niche">Nicho</label><select id="of-brief-niche">'+options('Todos os nichos',researchNiches)+'</select>'+
    '<label for="of-request">O que você quer encontrar?</label>'+
    '<textarea id="of-request" required maxlength="1200" rows="4" placeholder="Ex. Encontre três lojas com sinais de escala."></textarea>'+
    '<p>O Minerador vai pesquisar pelo chat e guardar aqui os anúncios com fonte identificada.</p>'+libraryChoice+
    '<p data-library-help hidden>Para abrir anúncios no Chrome, entre na sua conta e escolha Chat da agência → Conexões → Permitir a Biblioteca da Meta ou use o painel local.</p><div role="alert"></div>'+
    '<div class="of-actions"><button type="button" class="btn ghost" data-dismiss>Cancelar</button><button class="btn primary" type="submit">Pesquisar</button></div></form></dialog>'+
    '<dialog class="of-editor" aria-labelledby="of-edit-title"><form><h2 id="of-edit-title">Editar oferta</h2>'+
    '<label for="of-name">Nome da oferta</label><input id="of-name" required maxlength="160">'+
    '<label for="of-niche">Nicho</label><select id="of-niche">'+options('Automático')+'</select>'+
    '<div data-reference><label for="of-url">Produto relacionado</label><input id="of-url" type="url" maxlength="4096" placeholder="https://…"><p></p></div>'+
    '<div role="alert"></div><div class="of-actions"><button type="button" data-restore>Restaurar</button><button type="button" class="btn ghost" data-dismiss>Cancelar</button>'+
    '<button class="btn primary" type="submit">Salvar</button></div></form></dialog>'+
    '<dialog class="of-preview" aria-label="Criativo do anúncio"><button type="button" class="btn ghost" data-close>Fechar</button><div></div></dialog>';
  const query=$('[type=search]'),formatSelect=$('#of-format'),niche=$('#of-niche-filter'),briefNiche=$('#of-brief-niche'),editNiche=$('#of-niche'),input=$('[type=file]'),grid=$('.of-grid'),pages=$('.of-pages');
  const dialog=$('.of-modal'),preview=$('.of-preview'),message=$('.of-note'),form=$('form'),brief=$('textarea');
  const editor=$('.of-editor'),offerName=$('#of-name'),offerUrl=$('#of-url');
  const library=$('[data-open-library]'),scope=$('.of-scope');
  let allowLibrary=!window.OrbitaWeb;
  function libraryControls(){
    library.parentElement.hidden=!allowLibrary||skipLibrary(brief.value);
    $('[data-library-help]').hidden=allowLibrary||skipLibrary(brief.value);
  }
  function setLibrary(granted){
    const enabled=!window.OrbitaWeb||granted===true;
    if(allowLibrary===enabled)return;
    allowLibrary=enabled;
    if(!enabled)library.checked=false;
    libraryControls();
    if(batch.length)grid.innerHTML=batch.map(card).join('');
    if(preview.open)preview.close();
  }
  const transfers=new Map();
  // A verified video must be read through the owner-bound endpoint. The
  // external poster is optional and must never control playback or downloads.
  let viewing;
  function clearVideo(){
    const v=viewing;
    if(!v)return;
    viewing=null;
    v.controller.abort();
    v.player?.pause();
    v.player?.removeAttribute('src');
    if(v.url)URL.revokeObjectURL(v.url);
    preview.querySelector('div').replaceChildren();
  }
  function fileError(e,r){
    if(e?.status===401||e?.status===403||/Conecte o Codex|conexão expirou/i.test(e?.message||''))
      return 'Reconecte o Codex no chat e tente novamente.';
    if(e?.name==='TypeError'||/conector do Mac|Orbita Web.command/.test(e?.message||''))
      return 'Confira a conexão com o Órbita no Mac e tente novamente.';
    return creative(r,allowLibrary).canRefresh?'O arquivo está indisponível. Atualize o criativo e tente novamente.':'O arquivo está indisponível. Confira o anúncio na Biblioteca da Meta.';
  }
  async function watch(r){
    clearVideo();
    const body=preview.querySelector('div'),controller=new AbortController();
    const v=viewing={controller,r};
    const live=()=>viewing===v&&preview.open&&!controller.signal.aborted&&!signal.aborted;
    body.innerHTML='<div class="of-watch"><strong>'+esc(r.changes?.title||r.title||r.page)+'</strong><div class="of-screen" role="status">Carregando vídeo…</div>'+creativeActions(r)+'</div>';
    const screen=body.querySelector('.of-screen');
    if(!preview.open)preview.showModal();
    function retry(text){
      if(!live())return;
      screen.innerHTML='<p>'+esc(text)+'</p><button class="btn ghost" type="button" data-retry-video>Tentar novamente</button>'+link(r.url,'Ver na Biblioteca');
    }
    try{
      const file=await creativeFile(r,accountId,controller.signal);
      if(!live())return;
      v.file=file;
      v.url=URL.createObjectURL(file.blob);
      const player=v.player=document.createElement('video');
      player.controls=true;player.playsInline=true;
      player.setAttribute('aria-label','Vídeo de '+r.page);
      player.addEventListener('error',()=>retry('Este navegador não conseguiu reproduzir o vídeo. Você pode baixar o MP4.'),{once:true,signal:controller.signal});
      screen.replaceChildren(player);player.src=v.url;
      // Browsers that require a second tap still offer their native controls.
      await player.play().catch(()=>{});
    }catch(e){retry(fileError(e,r))}
  }
  const on=(el,event,fn)=>el.addEventListener(event,fn,{signal});
  const note=(s,fail=false)=>{message.classList.toggle('of-error',fail);message.textContent=s};
  on(preview,'close',()=>{if(!preview.open)clearVideo()});
  on(window,'orbita-codex-revoked',()=>{preview.close();clearVideo()});
  function clear(){query.value='';formatSelect.value='';niche.value='';offset=0}
  function newSearch(){
    form.querySelector('[role=alert]').textContent='';
    briefNiche.value=researchNiches.includes(niche.value)?niche.value:'';
    library.checked=allowLibrary&&(libraryPreference?.checked??!window.OrbitaWeb);
    libraryControls();
    dialog.showModal();brief.focus();
  }
  function setScope(offerIds){
    clearTimeout(debounce);seq++;
    ids=Array.isArray(offerIds)?offerIds:null;
    scope.hidden=!ids;
    batch=[];offset=0;grid.replaceChildren();pages.replaceChildren();
  }
  function select(value,message='',offerIds){
    setScope(offerIds);
    filter=value;clear();note('');
    const fromChat=researchNiches.find(k=>message.includes(scopeFor(k)));
    if(fromChat)niche.value=fromChat;
  }
  function scopeFor(key){return ' Limite a pesquisa ao nicho de '+niches[key]+'.'}
  function fallback(r,expired=false){
    return '<div class="of-missing"><strong>'+(expired?'Prévia indisponível':'Criativo sem prévia')+'</strong>'+
      (r.body?'<p>'+esc(r.body.slice(0,142))+'</p>':'')+link(r.url,'Ver na Biblioteca')+'</div>';
  }
  function media(r){
    const {visible,capture,video,canDownload}=creative(r);
    if(!visible)return fallback(r);
    if(video&&canDownload){
      const poster=r.imageUrl?'<img alt="" loading="lazy" referrerpolicy="no-referrer" src="'+esc(r.imageUrl)+'">':'';
      return '<button type="button" data-watch aria-label="Assistir · '+esc(r.changes?.title||r.title||r.page)+'">'+poster+
        '<span><svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="currentColor"><path d="M4 2v12l10-6z"/></svg>Assistir</span></button>';
    }
    if(video)return '<video controls playsinline preload="none" aria-label="Vídeo de '+esc(r.page)+'"'+(r.imageUrl?' poster="'+esc(r.imageUrl)+'"':'')+' src="'+esc(r.videoUrl)+'"></video>';
    if(r.imageUrl){
      const label=(capture?'Captura de ':'Criativo de ')+esc(r.page);
      return '<button type="button" data-ampliar aria-label="Ampliar '+label[0].toLowerCase()+label.slice(1)+'"><img alt="'+label+'" loading="lazy" referrerpolicy="no-referrer" src="'+esc(r.imageUrl)+'"></button>';
    }
    return fallback(r);
  }
  function creativeActions(r){
    const {canDownload,canRefresh,sample,video}=creative(r,allowLibrary);
    if(!canDownload&&!canRefresh)return '';
    const disabled=transfers.has(r.id)?' disabled':'';
    const type=sample?'Imagem de amostra':video?'Vídeo MP4':'Imagem';
    return '<div class="of-creative" data-creative="'+esc(r.id)+'">'+
      (canDownload?'<button type="button" class="btn primary" data-download-creative'+disabled+'>Baixar criativo <span>'+type+'</span></button>':'')+
      (canRefresh?'<button type="button" class="btn ghost" data-refresh-creative'+disabled+'>Atualizar criativo</button>':'')+
      '<small role="status">'+esc(transfers.get(r.id))+'</small></div>';
  }
  async function transfer(r,update){
    if(transfers.has(r.id)||update&&!allowLibrary)return;
    function feedback(text,busy,fail=false){
      if(busy)transfers.set(r.id,text);else transfers.delete(r.id);
      for(const box of root.querySelectorAll('[data-creative="'+r.id+'"]')){
        for(const b of box.querySelectorAll('button'))b.disabled=busy;
        const status=box.querySelector('small');
        status.classList.toggle('of-error',fail);status.textContent=text;
      }
    }
    feedback(update?'Atualizando pela Biblioteca da Meta…':'Preparando download…',true);
    try{
      if(update){
        const result=await api('refreshCreative',{id:r.id});
        if(!result.ok)throw Error();
        if(preview.open&&preview.querySelector('[data-creative="'+r.id+'"]'))preview.close();
        await show();
      }else{
        const file=viewing?.r===r&&viewing.file||await creativeFile(r,accountId,signal);
        if(!signal.aborted)saveCreative(file);
      }
      feedback(update?'Criativo atualizado.':'Download iniciado.',false);
    }catch(e){
      feedback(update?'Não foi possível confirmar o criativo. Confira o anúncio na Meta.':fileError(e,r),false,true);
    }
  }
  const offerTitle=r=>r.changes?.title||r.title||r.body?.slice(0,90)||'Campanha de '+r.page;
  function card(r){
    const label=r.saved?'Retirar dos salvos':'Salvar anúncio';
    const kind=r.format?.toUpperCase(),source=sourceName(r.sourceUrl),pageLink=checkPage(r);
    const country=r.country==='ALL'?'Todos os países':/^[A-Z]{2}$/.test(r.country)?regions.of(r.country):'';
    const {poster,visible,capture,sample}=creative(r);
    const formatName=capture?'Captura':sample&&r.imageUrl?'Amostra':visible&&poster&&r.imageUrl?'Capa do vídeo':names[kind]||r.format||'Anúncio';
    const when=r.snapshot?'Amostra de '+stamp(r.snapshot):r.active===false?'Encerrado':r.active===true?'Ativo na coleta':'Status desconhecido';
    const details=[source,country,when,r.multipleVariants?'Várias versões':''].filter(Boolean).join(' · ');
    const ad=link(r.url,pageLink?'Ver anúncio na Meta':'Biblioteca da Meta','data-biblioteca');
    const metrics=[];
    if(r.productAds!=null)metrics.push([format.format(r.productAds),'Anúncios da oferta']);
    if(r.storeAds!=null)metrics.push([(r.approximate?'≈ ':'')+format.format(r.storeAds),pageLink?'Anúncios da página':'Anúncios da loja']);
    if(r.days!=null)metrics.push([r.days+(r.days===1?' dia':' dias'),'Veiculação']);
    if(r.variants!=null)metrics.push([format.format(r.variants),'Variações']);
    const related=r.changes?.relatedUrl??r.relatedUrl;
    const relatedLabel=related&&/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:products?|p|t|dp)\//i.test(new URL(related).pathname)?'Produto relacionado':'Linha relacionada';
    const target=r.productUrl?link(r.productUrl,'Página do produto','data-produto'):
      related?link(related,relatedLabel,'data-loja title="Referência do produto na loja. O destino deste anúncio não foi confirmado."'):
      r.storePage?link(new URL(r.storePage).origin,'Site da loja','data-loja title="Página inicial. O destino do anúncio não foi confirmado."'):'<span>Destino indisponível</span>';
    const title=offerTitle(r);
    return '<article data-oferta="'+esc(r.id)+'"><div class="of-media">'+media(r)+'</div><div class="of-label">'+esc(formatName)+'</div>'+
      '<header><div><h2 title="'+esc(title)+'">'+esc(title)+'</h2><span>'+esc(r.page)+' · '+esc(niches[r.niche]||'Sem classificação')+
      (source||country?'</span><span class="of-source">'+esc(details):' · '+esc(when))+'</span></div>'+
      '<button type="button" data-salvar aria-label="'+label+'" title="'+label+'" aria-pressed="'+r.saved+'">'+bookmark+'</button></header>'+
      '<div class="of-info">'+
      (metrics.length?'<dl>'+metrics.map(([n,k])=>'<div><dt>'+k+'</dt><dd>'+n+'</dd></div>').join('')+'</dl>':'<p>Sem dados de veiculação.</p>')+
      creativeActions(r)+
      '<footer>'+target+ad+'</footer>'+
      (remodel?'<button type="button" class="btn" data-remodelar title="Preparar um pedido no chat sem enviar">Remodelar oferta <span aria-hidden="true">→</span></button>':'')+
      '<details><summary>Fonte e detalhes</summary><p>'+(source?link(r.sourceUrl,source,'data-fonte')+(source==='Meta'?' · Coleta da página':' · Amostra histórica da loja'):r.source==='arquivo'?'Arquivo importado':'Pesquisa na web')+
      (r.start?' · Início em '+esc(stamp(r.start)):'')+'</p><p>ID '+esc(r.id)+(r.domain?' · '+esc(r.domain):'')+'</p>'+
      (r.multipleVariants?'<p>A Meta pode mostrar outra versão deste anúncio. O download usa a versão exibida no cartão.</p>':'')+
      (pageLink?'<p>Anúncios da página · '+link(pageLink,'Conferir na Meta','data-conferir')+'</p>':'')+
      (r.storePage&&!r.productUrl?'<p>O destino do anúncio não foi confirmado. '+(related?'A referência pode indicar outra variante do produto.':'Apenas o site da loja está disponível.')+'</p>':'')+
      (r.body?'<p>'+esc(r.body)+'</p>':'')+'<div class="of-actions"><button type="button" data-editar>Editar oferta</button>'+(r.run&&r.chat?'<button type="button" data-conversa>Ver pesquisa no chat →</button>':'')+'</div></details></div></article>';
  }
  function render(data){
    batch=data.rows;offset=data.offset;
    for(const f of root.querySelectorAll('[data-filtro]')){
      f.setAttribute('aria-pressed',String(filter===f.dataset.filtro));
      f.querySelector('span').textContent=format.format(data.counts[f.dataset.filtro]);
    }
    grid.innerHTML=batch.map(card).join('');
    if(!batch.length){
      const filtered=!!(query.value||formatSelect.value||niche.value),empty=!filtered&&!data.counts.todos;
      const heading=empty&&ids?'Os resultados desta pesquisa não estão mais disponíveis':empty?'Encontre sua primeira oferta':filtered?'Nenhum resultado para este filtro':filter==='salvos'?'Nenhum anúncio salvo':filter==='lojas'||filter==='escala'?'Nenhum sinal de escala confirmado':'Nenhum anúncio nesta categoria';
      grid.innerHTML='<div class="of-empty"><h2>'+heading+'</h2><p>'+(empty&&ids?'Abra todas as pesquisas ou faça uma nova consulta.':empty?'Pesquise um produto, nicho ou marca. Você também pode importar anúncios da Biblioteca da Meta em CSV ou JSON.':
        filtered?'Tente outro termo ou remova os filtros.':filter==='salvos'?'Use o marcador no cartão para guardar um anúncio.':'Veja os demais anúncios e confira quais informações a fonte forneceu.')+
        '</p><button type="button" class="btn ghost" data-empty>'+(empty?'Pesquisar com o Minerador':filtered?'Limpar filtros':'Ver todos os anúncios')+'</button></div>';
      $('[data-empty]').onclick=()=>{if(empty)return newSearch();if(!filtered)filter='todos';clear();show()};
    }
    pages.innerHTML=data.total>12?'<button class="btn ghost" data-page="-1" '+(!offset?'disabled':'')+'>Anterior</button><span>'+(offset+1)+'–'+(offset+batch.length)+' de '+format.format(data.total)+'</span><button class="btn ghost" data-page="1" '+(offset+batch.length>=data.total?'disabled':'')+'>Próxima</button>':'';
  }
  let listFailed=false;
  function recover(){
    if(listFailed&&!root.hidden&&!signal.aborted&&!grid.hasAttribute('aria-busy'))show();
  }
  async function show(){
    clearTimeout(debounce);
    if(listFailed&&message.classList.contains('of-error'))note('');
    listFailed=false;
    const rev=++seq;grid.setAttribute('aria-busy','true');
    try{
      const data=await api('offers',{filter,q:query.value.trim(),format:formatSelect.value,niche:niche.value,offset,...(ids&&{ids})});
      if(rev===seq&&!signal.aborted)render(data);
    }catch(e){
      if(rev===seq&&!signal.aborted){
        listFailed=true;
        note(window.OrbitaWeb?.remembered?.(accountId)&&!window.OrbitaWeb.paired(accountId)
          ?'Aguardando a conexão com o Mac…':e.message,true);
        grid.innerHTML='<button class="btn ghost" data-refetch>Tentar de novo</button>';
        pages.replaceChildren();$('[data-refetch]').onclick=()=>{note('');show()};
      }
    }finally{if(rev===seq)grid.removeAttribute('aria-busy')}
  }
  function refresh(){if(!root.hidden)show()}
  const row=el=>batch.find(x=>x.id===(el.closest('[data-oferta]')?.dataset.oferta||el.closest('[data-creative]')?.dataset.creative));
  grid.addEventListener('error',e=>{
    const r=row(e.target),box=e.target.closest('.of-media');
    if(box&&e.target.closest('[data-watch]')){e.target.remove();return}
    if(r&&box)box.innerHTML=fallback(r,true);
  },{capture:true,signal});
  function setMode(mode){
    grid.classList.toggle('of-list',mode==='list');
    for(const el of root.querySelectorAll('[data-mode]'))el.setAttribute('aria-pressed',String(el.dataset.mode===mode));
  }
  try{setMode(localStorage.getItem('orbita.minerador.mode')||'grid')}catch{}
  on(root,'click',async e=>{
    const el=e.target.closest('button');
    if(!el||el.disabled)return;
    if(el.dataset.mode){
      setMode(el.dataset.mode);
      try{localStorage.setItem('orbita.minerador.mode',el.dataset.mode)}catch{}
      return;
    }
    if(el.hasAttribute('data-nova'))newSearch();
    if(el.hasAttribute('data-todas-pesquisas')){
      setScope(null);note('');
      $('[data-filtro="'+filter+'"]').focus({preventScroll:true});
      return show();
    }
    if(el.hasAttribute('data-dismiss'))el.closest('dialog').close();
    if(el.hasAttribute('data-restore'))return saveEdit(true);
    if(el.hasAttribute('data-importar'))input.click();
    if(el.dataset.filtro){filter=el.dataset.filtro;offset=0;note('');return show()}
    if(el.dataset.page){offset=Math.max(0,offset+Number(el.dataset.page)*12);await show();grid.scrollIntoView({block:'start'});return}
    if(el.hasAttribute('data-close')){preview.close();clearVideo();return}
    const r=preview.contains(el)&&viewing?viewing.r:row(el);if(!r)return;
    if(el.hasAttribute('data-watch')||el.hasAttribute('data-retry-video'))return watch(r);
    if(el.hasAttribute('data-download-creative'))return transfer(r,false);
    if(el.hasAttribute('data-refresh-creative'))return transfer(r,true);
    try{
      if(el.hasAttribute('data-remodelar')){
        await remodel(r.id,offerTitle(r));
        return;
      }
      if(el.hasAttribute('data-editar')){
        editor.dataset.id=r.id;
        offerName.value=offerTitle(r);
        editNiche.value=r.changes?.niche||'';
        editNiche.options[0].textContent=editNiche.value?'Automático':'Automático · '+(niches[r.niche]||'Sem classificação');
        offerUrl.value=r.changes?.relatedUrl??r.relatedUrl??'';
        offerUrl.disabled=!!r.productUrl||!r.domain;
        $('[data-reference]').hidden=offerUrl.disabled;
        $('[data-reference] p').textContent='Use uma página de '+r.domain+'. O link fica identificado como referência.';
        editor.querySelector('[role=alert]').textContent='';
        $('[data-restore]').hidden=!r.changes;
        editor.showModal();offerName.focus();
      }
      if(el.hasAttribute('data-ampliar')){
        const clone=el.querySelector('img').cloneNode();clone.loading='eager';
        clone.onerror=()=>{clone.outerHTML=fallback(r,true)};
        const body=preview.querySelector('div');body.replaceChildren(clone);
        body.insertAdjacentHTML('beforeend',creativeActions(r));preview.showModal();
      }
      if(el.hasAttribute('data-conversa'))await openChat(r.chat,r.run);
      if(el.hasAttribute('data-salvar')){
        el.disabled=true;
        const keyboard=el.matches(':focus-visible');
        await api('saveOffer',{id:r.id,saved:!r.saved});
        await show();
        if(keyboard)($('[data-oferta="'+r.id+'"] [data-salvar]')||$('[data-filtro="salvos"]')).focus({preventScroll:true});
      }
    }catch(error){note(error.message,true);el.disabled=false}
  });
  async function saveEdit(reset){
    const id=editor.dataset.id,button=editor.querySelector('[type=submit]');
    if(button.disabled)return;
    button.disabled=true;$('[data-restore]').disabled=true;
    try{
      await api('editOffer',{id,reset,niche:editNiche.value,title:offerName.value.trim(),url:offerUrl.disabled?'':offerUrl.value.trim()});
      editor.close();await show();
      ($('[data-oferta="'+id+'"] summary')||query).focus({preventScroll:true});
    }catch(e){editor.querySelector('[role=alert]').textContent=e.message}
    finally{button.disabled=false;$('[data-restore]').disabled=false}
  }
  on(editor.querySelector('form'),'submit',e=>{e.preventDefault();saveEdit(false)});
  on(query,'input',()=>{seq++;offset=0;note('');clearTimeout(debounce);debounce=setTimeout(show,160)});
  for(const input of [formatSelect,niche])on(input,'change',()=>{offset=0;note('');show()});
  on(brief,'input',libraryControls);
  on(form,'submit',async e=>{
    e.preventDefault();
    const err=form.querySelector('[role=alert]'),text=brief.value.trim();
    if(!text){err.textContent='Descreva o produto, a marca ou o nicho.';brief.focus();return}
    const button=form.querySelector('[type=submit]');button.disabled=true;
    try{
      const scope=briefNiche.value?scopeFor(briefNiche.value):'';
      const prompt='Minerador, pesquise na Biblioteca de Anúncios da Meta.'+scope+' '+text;
      await research(prompt,allowLibrary&&library.checked&&!skipLibrary(text));brief.value='';dialog.close();
    }catch(error){err.textContent=error.message}finally{button.disabled=false}
  });
  on(input,'change',async()=>{
    const files=[...input.files];input.value='';
    if(!files.length)return;
    const trigger=$('[data-importar]');
    trigger.disabled=true;note('Lendo anúncios…');
    try{
      if(files.length>4||files.some(f=>!/\.(csv|json)$/i.test(f.name)||f.size>4194304))throw Error('Escolha até quatro arquivos CSV ou JSON de até 4 MB cada.');
      const result=await api('importOffers',{files:await Promise.all(files.map(async f=>({type:'text',name:f.name,text:await f.text()})))});
      select('escala');
      note('Importação concluída. '+result.added+' novos · '+result.updated+' atualizados'+(result.discarded?' · '+result.discarded+' inválidos':'')+'.');
      await show();
    }catch(error){note(error.message,true)}finally{trigger.disabled=false}
  });
  signal.addEventListener('abort',()=>{seq++;clearTimeout(debounce);dialog.close();editor.close();preview.close();clearVideo();root.replaceChildren()},{once:true});
  return {show,select,refresh,recover,setLibrary};
}
window.OrbitaOffers={mount,libraryChoice,skipLibrary};
})();
