(() => {
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
  mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4',
  acceptVoice:'M5 12l4.5 4.5L19 7',
  film:'M3 5h18v14H3zM8 5v14M16 5v14M3 10h5m8 0h5M3 14h5m8 0h5',
  quiz:'M4 4h16v16H4zM8 9l1.5 1.5L12 8m2 1h3M8 15h1m3 0h5',
  mac:'M4 4h16a1 1 0 0 1 1 1v11H3V5a1 1 0 0 1 1-1ZM2 19h20M10 16h4',
  adjust:'M3 6h7M14 6h7M3 17h12M19 17h2M10 3h4v6h-4zM15 14h4v6h-4z',
  plus:'M12 5v14M5 12h14',new:'M15 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9M10 14l1-4 8-8 3 3-8 8-4 1Z',
  memory:'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10 1V5c-4-1-7-1-10 1v14',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4M16 3v4M8 15h2M14 15h2',
  send:'M12 20V4M5 11l7-7 7 7',stop:'M6 6h12v12H6z',close:'M6 6l12 12M18 6 6 18',
  arrow:'M5 12h14m-6-6 6 6-6 6',in:'M7 17 18 6M7 6h11v11',
  menu:'M3 5h18v14H3zM9 5v14',copy:'M8 8h12v13H8zM15 5V3H3v13h2',
  down:'M5 9l7 7 7-7',back:'M19 12H5m6-6-6 6 6 6',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  design:'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8h.2',doc:'M5 3h10l4 4v14H5zM9 10h6M9 14h6M9 18h3'
};
const icon=n=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="'+(n==='stop'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[n]+'"/></svg>';
const btn=(key,inside,css='',extra='')=>'<button type="button" class="'+css+'" data-act="'+key+'" '+extra+'>'+inside+'</button>';
const ib=(key,n,label,css='')=>btn(key,icon(n),'m-square '+css,'aria-label="'+label+'" title="'+label+'"');
const opts=items=>items.map(x=>'<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>').join('');
const clock=d=>new Date(d).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const labels={instagram:'Instagram',facebook:'Facebook',low:'Baixo',medium:'Médio',high:'Alto',xhigh:'Extra alto',max:'Máximo',ultra:'Ultra',persistent:'Persistente'};
const shortName=s=>String(s||'').replace(/^gpt-/i,'').replace(/^([\d.]+)[ -](\w+)/i,(_,no,name)=>name[0].toUpperCase()+name.slice(1)+' '+no);
const preferredModel='gpt-6.3-astra';
function modelChoices(models,saved){
  // Preserve explicit choices when reconnecting. Never guess IDs or effort levels.
  const selected=[saved,preferredModel,'gpt-6.2-astra'].map(id=>models.find(m=>m.id===id)).find(Boolean)||models[0];
  const options=models.slice().sort((a,b)=>Number(b.id===preferredModel)-Number(a.id===preferredModel));
  return {options:options.map(m=>[m.id,shortName(m.label||m.id)]),id:selected?.id};
}
function effortChoice(model,saved){
  return [saved,'ultra',model.defaultEffort,...model.efforts].find(e=>model.efforts.includes(e));
}
function inline(s) {
  return esc(s).replace(/\x60([^\x60\n]+)\x60|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*/g,(_,code,name,url,bold)=>
    code?'<code>'+code+'</code>':url?'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+name+'</a>':'<strong>'+bold+'</strong>');
}
function markdown(s) {
  return s.split('\x60\x60\x60').map((part,i)=>{
    if(i%2)return '<pre><code>'+esc(part.replace(/^\w*\n/,''))+'</code></pre>';
    const lines=part.trim().split('\n');let out='';
    for(let n=0;n<lines.length;n++){
      const line=lines[n],next=lines[n+1];
      if(line.includes('|')&&next&&/^\s*\|?\s*:?-{2,}[\s|:-]*$/.test(next)){
        const tr=(t,tag)=>'<tr>'+t.trim().replace(/^\||\|$/g,'').split('|').map(x=>'<'+tag+'>'+inline(x.trim())+'</'+tag+'>').join('')+'</tr>';
        out+='<div class="m-table"><table>'+tr(line,'th'); n++;
        while(lines[n+1]?.includes('|'))out+=tr(lines[++n],'td');
        out+='</table></div>';
      }else if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line))continue;
      else if(/^\*[^*]+\*$/.test(line))out+='<div><em>'+inline(line.slice(1,-1))+'</em></div>';
      else if(/^#{1,6} /.test(line))out+='<h4>'+inline(line.replace(/^#+ /,''))+'</h4>';
      else if(/^\s*[-*] /.test(line))out+='<div class="m-bullet">'+inline(line.replace(/^\s*[-*] /,''))+'</div>';
      else out+=line.trim()?'<div>'+inline(line)+'</div>':'<div class="m-gap"></div>';
    }
    return out;
  }).join('');
}
// A generated page is untrusted. Keep the separately reviewed local export
// on its own path and only offer static previews of complete documents.
function reviewedPage(web,r,t){
  return !web&&r.hasPagePreview&&t?.agent==='Página de vendas'&&t.state==='done';
}
function generatedPage(t){
  if(t?.state!=='done'||!['Página de vendas','Desenvolvimento'].includes(t.agent)||typeof t.text!=='string'||t.text.length>2_000_000)return null;
  const text=t.text.trim(),parts=text.split('\x60\x60\x60');
  const candidates=parts.length===1?[text]:parts.filter((part,i)=>i%2&&i<parts.length-1).map(s=>s.replace(/^html\s+/i,'').trim());
  const docs=candidates.filter(s=>/^(?:<!doctype\s+html\s*>\s*)?<html(?:\s[^>]*)?>/i.test(s)&&
    /<body(?:\s[^>]*)?>/i.test(s)&&/<\/body\s*>\s*<\/html\s*>$/i.test(s)&&!/<\/html\s*>[\s\S]*\S/i.test(s));
  return docs.length===1?docs[0]:null;
}
async function staticPage(source,ids,photo){
  // A template keeps the source inert, including images and frame URLs.
  // Rebuild a fresh document from a visual subset. Never serialize original nodes.
  const template=document.createElement('template');
  template.innerHTML=source;
  // Keep item titles on both tracks of the editorial carousel.
  const gallery=template.content.querySelector('#por-dentro');
  if(gallery){
    const normalizeLabel=value=>(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
    const product=normalizeLabel(gallery.dataset.produto||gallery.dataset.productName);
    const names=new Set(product?[product]:['h1','title','#por-dentro .entrelinha'].map(s=>normalizeLabel(template.content.querySelector(s)?.textContent)).filter(Boolean));
    for(const caption of gallery.querySelectorAll('figcaption')){
      for(const child of [...caption.children]){
        const label=normalizeLabel(child.textContent);
        if(!names.has(label)&&!child.matches('.nome-produto,.product-name'))continue;
        if([...caption.childNodes].some(n=>n!==child&&normalizeLabel(n.textContent)))child.remove();
      }
    }
  }
  const html=new Set('main section header footer aside nav article div span figure figcaption picture img h1 h2 h3 h4 h5 h6 p b i strong em small u s sub sup mark br hr ul ol li dl dt dd table thead tbody tfoot tr th td caption a button details summary blockquote pre code time address'.split(' '));
  const svg=new Set('svg g path rect circle ellipse line polyline polygon text tspan defs linearGradient radialGradient stop clipPath mask title desc'.split(' '));
  const attrs=new Set('id class lang dir style title role aria-label aria-hidden alt width height colspan rowspan open'.split(' '));
  const drawing=new Set('viewBox preserveAspectRatio d cx cy x y x1 y1 x2 y2 r rx ry points fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-opacity transform opacity clip-path mask offset stop-color stop-opacity gradientUnits gradientTransform text-anchor font-size font-family font-weight'.split(' '));
  const files=new Map();
  for(const id of ids||[]){
    const name='orbita-'+id.slice(0,8);
    files.set(name,files.has(name)?null:id);
  }
  let bytes=0,nodes=0;
  const limit=()=>{throw Error('A página é muito grande para a prévia. Peça uma versão mais leve.')};
  function properties(node,isSvg){
    let out='';
    for(const {name,value} of node.attributes){
      if(attrs.has(name)||(isSvg&&drawing.has(name))||(name==='href'&&node.localName==='a'&&/^#[\w-]+$/.test(value)))
        out+=' '+name+'="'+esc(value)+'"';
    }
    return out;
  }
  const styles=[];
  async function render(node,depth){
    if(++nodes>20000||depth>100)limit();
    if(node.nodeType===3)return esc(node.data);
    if(node.nodeType!==1)return '';
    const tag=node.localName,isSvg=node.namespaceURI==='http://www.w3.org/2000/svg';
    if(tag==='style'&&!node.textContent.includes('<')){
      styles.push('<style>'+node.textContent+'</style>');
      return '';
    }
    if(!(isSvg?svg:html).has(tag))return '';
    let attributes=properties(node,isSvg);
    if(tag==='img'){
      const ref=node.getAttribute('src')||'';
      const match=/^(orbita-[a-f0-9]{8})\.(?:png|jpe?g|webp)$/i.exec(ref);
      const id=match&&files.get(match[1]);
      const src=id?await photo(id):ref;
      if(!/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(src)){
        if(/^orbita-/i.test(ref))throw Error('Falta uma imagem da entrega. Peça ao agente para completar os mockups.');
        return esc(node.getAttribute('alt')||'');
      }
      bytes+=src.length;
      if(bytes>24*1024*1024)limit();
      return '<img'+attributes+' src="'+src+'">';
    }
    if(tag==='br'||tag==='hr')return '<'+tag+'>';
    if(tag==='button')attributes+=' type="button" disabled';
    let inside='';
    for(const child of node.childNodes)inside+=await render(child,depth+1);
    return '<'+tag+attributes+'>'+inside+'</'+tag+'>';
  }
  let body='';
  for(const node of template.content.childNodes)body+=await render(node,0);
  if(!body.trim())throw Error('A página não tem conteúdo para uma prévia estática.');
  // Templates omit the html and body wrappers. Preserve their visual attributes.
  function wrapper(tag){
    const opening=source.match(new RegExp('<'+tag+'(\\s[^>]*)?>','i'));
    template.innerHTML='<div'+(opening?.[1]||'')+'></div>';
    return properties(template.content.firstElementChild,false);
  }
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:";
  return '<!doctype html><html'+wrapper('html')+'><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Prévia da página</title>'+styles.join('')+
    '</head><body'+wrapper('body')+'>'+body+'</body></html>';
}
function mount({account,context,activity,switchView,onShopify=()=>{},onVideo=()=>{},deferConnection=false}){
  const web=window.OrbitaWeb;
  const editorAvailable=account.device&&(!web||(!account.localPair&&typeof web.capcut==='function'));
  const root=document.createElement('div');root.id='mesa-codex';
  const $=q=>root.querySelector(q),uid=()=>crypto.randomUUID(),key='orbita.mesa.'+account.id+'.';
  const get=(k,d='')=>{try{return localStorage.getItem(key+k)||d}catch{return d}};
  const set=(k,v)=>{try{localStorage.setItem(key+k,v)}catch{}};
  let alive=true,settings={},chats=[],runs=[],chat=uid(),pending=false,reading=false,epoch=0;
  const watches=new Map();
  const abort=new AbortController(),images=new Map(),drafts=new Map();
  let votes=[];
  const examples=[
    ['design','Criar um banner','Crie um banner para a minha loja de roupas com uma foto editorial realista, luz natural e uma chamada curta para a coleção de verão.'],
    ['doc','Escrever uma legenda','Escreva uma legenda curta para o lançamento de uma coleção de verão em linho.'],
    ['calendar','Planejar a semana','Planeje três posts por dia durante uma semana para Instagram e Facebook sobre a nova coleção de verão em linho.'],
    ['quiz','Criar um quiz','Crie um quiz de estilo com 5 perguntas e 3 perfis para recomendar peças da minha loja de roupas.']
  ];
  const old=document.getElementById('chat-layout');old.hidden=true;
  root.innerHTML='<div class="m-shade" data-act="nav"></div><aside class="m-rail" aria-label="Conversas">'+
    '<div class="m-launch">'+btn('new',icon('new')+'Nova conversa','m-new')+btn('brain',icon('memory')+'Cérebro')+btn('agenda',icon('calendar')+'Agenda')+btn('learn',icon('adjust')+'Otimizador')+'</div>'+
    '<div class="m-launch" hidden data-mac-tools>'+btn('mac-menu',icon('mac')+'Meu Mac')+'</div>'+
    (editorAvailable?'<div class="m-launch" hidden data-editor-tools>'+btn('capcut-list',icon('film')+'Projetos CapCut')+'</div>':'')+
    '<div class="m-sidehead">Conversas '+ib('search','search','Buscar nas conversas')+'</div><div class="m-list"></div>'+
    '<div class="m-link"><button type="button" data-act="connection"><i></i><div><strong>Conexões</strong><span>Conectando ao Codex</span></div>'+icon('in')+'</button></div></aside>'+
    '<div class="m-main"><div class="m-bar">'+ib('nav','menu','Mostrar ou ocultar conversas')+'<strong>Nova conversa</strong><button type="button" data-act="voiceMeet" title="Conversar sem apertar o microfone a cada fala · usa créditos do ElevenLabs" style="display:flex;flex:none;align-items:center;gap:5px;margin-left:auto;color:var(--accent);font-weight:600;font-size:13px">'+icon('mic')+'Chat por voz</button><button type="button" data-act="teamVoice" title="Discutir uma decisão com a equipe por voz · usa créditos do ElevenLabs" style="flex:none;color:var(--accent);font-weight:600;font-size:13px">Reunião</button>'+ib('new','new','Nova conversa')+'</div>'+
    '<div class="m-body"><div class="m-thread" tabindex="0" aria-label="Mensagens"><div class="m-log"></div></div>'+
    '<div class="m-center"><div class="m-welcome"><h1>O que vamos criar hoje?</h1></div>'+
    '<div class="m-box"><div class="upload-list" hidden></div><textarea aria-label="Mensagem para o Órbita" rows="2" placeholder="Escreva uma mensagem ou faça um pedido…"></textarea>'+
    window.OrbitaOffers.libraryChoice+
    '<label class="m-writer" hidden><span>Método de escrita</span><select aria-label="Método de escrita do Copy" disabled></select></label>'+
    '<label class="m-writer m-aiox" hidden><span>Perfil AIOX</span><select aria-label="Perfil AIOX" disabled></select></label>'+
    (editorAvailable?'<div class="cc-hint" hidden><span></span> '+btn('capcut-list','Ver projetos')+btn('capcut-detach','Desvincular')+'</div>':'')+
    '<div class="m-tools"><input type="file" multiple hidden accept=".txt,.md,.csv,.json,.jpg,.jpeg,.webp,.png">'+ib('add','plus','Anexar arquivos')+
    ['Agente','Modelo','Esforço'].map((l,i)=>'<label class="m-pick"><select aria-label="'+l+'" id="m-choice-'+i+'"></select><span></span>'+icon('down')+'</label>').join('')+
    ib('dictate','mic','Gravar áudio','m-mic')+
    ib('send','send','Enviar mensagem','m-send')+'</div>'+
    '<div class="m-dictation" style="flex-wrap:wrap;gap:8px" hidden>'+ib('dictateCancel','close','Cancelar gravação')+
    '<span role="status"></span><time></time><canvas height="64" aria-hidden="true"></canvas>'+
    ib('dictateDone','acceptVoice','Só transcrever','')+'<button type="button" class="m-green" style="padding:8px 12px;border-radius:16px;white-space:nowrap;font-size:13px" data-act="voiceSend" title="Enviar transcrição e ouvir resposta com créditos ElevenLabs">Enviar áudio</button>'+'</div></div>'+
    '<div class="m-feedback" role="status"><span></span><span></span></div><div class="m-examples">'+examples.map(([i,t],j)=>btn('example',icon(i)+t,'','data-i="'+j+'"')).join('')+'</div></div></div></div>'+
    '<dialog aria-labelledby="m-head"><header>'+ib('back','back','Voltar')+'<h2 id="m-head"></h2>'+ib('close','close','Fechar')+'</header><div class="m-panel"></div></dialog>';
  document.getElementById('view-chat').prepend(root);
  const area=$('.m-box textarea'),file=$('input[type=file]'),thread=$('.m-thread'),log=$('.m-log'),panel=$('.m-panel'),dlg=$('dialog');
  const [agent,model,effort]=root.querySelectorAll('.m-pick select');
  const writer=$('.m-writer select');
  const technical=$('.m-aiox select');
  const profilesPT={'aiox-master':'Coordenação',analyst:'Análise de negócio',architect:'Arquitetura','data-engineer':'Engenharia de dados',dev:'Desenvolvimento',devops:'DevOps',pm:'Gestão de produto',po:'Priorização do produto',qa:'Qualidade e testes',sm:'Organização de sprints','squad-creator':'Criação de equipes','ux-design-expert':'Experiência do usuário'};
  technical.innerHTML=opts([['','Escolha automática'],...Object.entries(profilesPT).map(([id,title])=>[id,title+' · @'+id])]);
  const libraryToggle=$('[data-open-library]');
  // The preference belongs to this account in this browser. It never grants
  // permission, and a temporary disconnect must not overwrite an opt-out.
  let preferLibrary=get('library')!=='off';
  function chooseLibrary(enabled){
    if(web&&settings.metaLibrary!==true)return;
    libraryToggle.checked=enabled;
    if(web){
      preferLibrary=enabled;
      set('library',enabled?'on':'off');
    }
  }
  function syncLibrary(){
    const allowed=settings.metaLibrary===true;
    libraryToggle.checked=allowed&&preferLibrary;
    offers.setLibrary?.(allowed);
    for(const button of log.querySelectorAll('[data-act=search-meta]'))button.hidden=!allowed;
  }
  const feedback=$('.m-feedback span:last-child');
  const tell=s=>{feedback.textContent=s||''};
  if(web){
    libraryToggle.checked=false;
    libraryToggle.onchange=()=>chooseLibrary(libraryToggle.checked);
    $('.m-box').insertAdjacentHTML('beforebegin','<div class="m-pair-web" hidden>'+btn('pair-web','Conectar Codex','m-stroke')+'<span>Confirme a conexão neste Mac para enviar pedidos.</span></div>');
  }
  const webId=account.localPair?null:account.id;
  const rememberedMac=()=>Boolean(web&&webId&&window.top===window&&web.macAccess&&web.remembered(webId));
  function macAccessChanged(enabled){
    settings.mac=enabled;
    $('[data-mac-tools]').hidden=!enabled;
    if(enabled&&!agent.querySelector('option[value="Meu Mac"]')){
      agent.add(new Option('Meu Mac','Meu Mac'),1);
    }
    if(!enabled){
      if(agent.value==='Meu Mac'){agent.value='Automático';showChoice(agent)}
      agent.querySelector('option[value="Meu Mac"]')?.remove();
      for(const draft of drafts.values())if(draft.agent==='Meu Mac')draft.agent='Automático';
      if(dlg.open&&panel.querySelector('.mac-menu'))close();
      for(const run of runs)if(run.mac&&run.mac.state!=='hidden'){
        update({...run,error:undefined,events:[],tasks:run.tasks.map(t=>({...t,text:''})),mac:{state:'hidden',steps:[],notice:'Confira o acesso a Meu Mac em Conexões.'}});
      }
    }
    controls();
  }
  async function refreshMacCards(){
    const id=chat,have=new Set(runs.filter(r=>r.mac).map(r=>r.id));
    if(!have.size)return;
    const data=await api('history',{chat:id});
    if(!alive||chat!==id)return;
    for(const run of data.runs)if(have.has(run.id))update(run);
  }
  let retryTimer, retryDelay=1200;
  function retryConnection(){
    clearTimeout(retryTimer);
    if(!alive||settings.ready||!web?.remembered(account.id))return;
    retryTimer=setTimeout(()=>connect().catch(error),retryDelay);
    retryDelay=Math.min(30000,retryDelay*2);
  }
  function disconnected(){
    if(!web||!alive)return;
    cancelDictation();
    settings.ready=false;
    macAccessChanged(false);
    settings.metaLibrary=false;
    syncLibrary();
    const saved=web.remembered(account.id);
    if(!saved)setupEditor(false);
    $('.m-pair-web').hidden=saved;
    $('.m-link span').textContent=saved?'Reconectando ao Mac…':'Conectar Codex';
    $('.m-link i').classList.remove('ready');
    retryConnection();
    controls();
  }
  const voiceBar=$('.m-dictation'),mic=$('[data-act=dictate]'),confirmVoice=$('[data-act=dictateDone]');
  const waveform=$('.m-dictation canvas'),timer=$('.m-dictation time'),placeholder=area.placeholder;
  let recording=null;
  let upload,editor,editing;
  upload=window.AgencyFiles.mount({maxRequestBytes:36*1024*1024,input:file,list:$('.upload-list'),status:$('.m-feedback span'),trigger:$('[data-act=add]'),onChange:controls});
  async function api(op,b={},signal=abort.signal,meetingDelivery=false){
    if(op==='feedback')b={...b,model:model.value,effort:effort.value};
    let res;
    if(web){
      try {
        // Opening Minerador can race the IndexedDB lookup on a remembered Mac.
        // Share the same restore for this account before the first list request.
        if(op==='offers'&&!web.paired(account.id))await web.restore(webId);
        if(signal.aborted)throw signal.reason;
        res=await web.desk(account.id,op,b,signal);
      }
      catch(e){
        if(!signal.aborted){
          disconnected();
          if(op==='dictate')tell('A conexão com o Mac foi interrompida. Reconecte e grave de novo.');
        }
        throw e;
      }
    }else res=await fetch('/api/desk/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Orbita-Account':account.id},body:JSON.stringify(b),signal});
    const data=await res.json().catch(()=>null);
    if(web&&res.status===403&&/Meu Mac/.test(data?.error)&&alive){
      macAccessChanged(false);
      if(op==='send'&&!meetingDelivery)await connections('Seu pedido ficou no campo de mensagem. Depois de permitir o acesso, clique em Enviar.');
    }
    if(!res.ok||!data)throw Object.assign(Error(data?.error||'Sem conexão com o Órbita neste Mac.'),{status:res.status});
    if(op==='feedback'&&data.researchId)refresh().catch(error);
    return data;
  }
  const error=e=>{if(alive){const msg=e.name==='TypeError'?'Sem conexão. Verifique se a janela do Órbita está aberta no Mac.':e.message;if(dlg.open)panel.querySelector('.m-err').textContent=msg;else tell(msg)}};
  function choice(el,options,selected){
    el.innerHTML=opts(options);
    if(options.some(x=>x[0]===selected))el.value=selected;
    showChoice(el);
  }
  function showChoice(el){el.nextElementSibling.textContent=el.selectedOptions[0]?.textContent||'—'}
  function efforts(){
    const m=settings.models?.find(m=>m.id===model.value);
    const saved=get('effort.'+model.value);
    choice(effort,(m?.efforts||[]).map(e=>[e,labels[e]||e]),m&&effortChoice(m,saved));
    return !!(saved&&saved!==effort.value);
  }
  for(const sel of [agent,model,effort])sel.onchange=()=>{
    if(sel===agent){technical.value='';editing=null}
    if(sel===model){set('model',sel.value);efforts()}
    if(sel===effort)set('effort.'+model.value,sel.value);
    showChoice(sel);controls();
  };
  function libraryRequest(name,message,files,followup=false,previous){
    const text=message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
    if(/\b(?:sem (?:usar |consultar |acessar )?|nao (?:use|acesse|consulte) )(?:a |na )?(?:web|internet|biblioteca)\b/.test(text))return false;
    const findAds=/\b(?:anuncios?|ads?)\b/.test(text)&&/\b(?:pesquis\w*|procure|busque|encontre|ache|traga|buscar|procurar)\b/.test(text)&&
      !/\b(?:minh[ao]s? (?:campanhas?|anuncios?)|gerenciador|google ads|tiktok|roas|metricas|relatorio de vendas)\b/.test(text);
    const auto=(name==='Automático'||name==='Mestre')&&(findAds||window.OrbitaMiningQuery.discovery(message)||/\b(?:minerador|minerar|minere|minera|mineracao|biblioteca (?:de anuncios|da meta)|ads? library|escalad[ao]s?|(?:em|de) escala|\d+\s*(?:\+|ou mais)?\s*anuncios?)\b/.test(text));
    const requested=auto||name==='Pesquisa de produto'||(followup&&libraryContinuation(name,text,files,previous));
    return requested&&!files.some(f=>/\.(?:csv|json)$/i.test(f.name||f))&&!window.OrbitaOffers.skipLibrary(text);
  }
  function libraryContinuation(name,text,files,last=runs.findLast(r=>r.tasks?.[0]?.command!=='Participar da reunião')){
    // A short follow-up inherits only a previously allowed, completed search.
    if(files.length||!['Automático','Mestre'].includes(name)||last?.state!=='done'||
      last.tasks.findLast(task=>task.miningSearch)?.miningSearch?.openLibrary!==true)return false;
    if(!/^(?:agora |por favor |e )*(?:mais|outr[ao]s?|continue|prossiga|repita|refaca|em|no|na|nos|nas|so|apenas|com)\b/.test(text)||
      /\b(?:nao|sem (?!repetir)|legendas?|copy|crie|escreva|foto|video|imagens?|posts?|analis\w*|compar\w*)\b/.test(text))return false;
    const change=window.OrbitaMiningQuery.refinement(text);
    return !!(change.limit||change.resultLimit||change.minAds||change.minDays||change.country!=='ALL'||change.worldwide||change.keyword||
      /^(?:continue|prossiga|repita|refaca|mais|outr[ao]s?)[.!?]*$/.test(text));
  }
  function libraryContext(name,message,files){
    return (!web||settings.metaLibrary===true)&&libraryRequest(name,message,files,true);
  }
  function controls(){
    const files=upload?.snapshot()||[];
    writer.parentElement.hidden=agent.value!=='Copy'||!settings.copySquad?.length;
    writer.disabled=writer.parentElement.hidden||pending;
    technical.parentElement.hidden=agent.value!=='AIOX';
    technical.disabled=technical.parentElement.hidden||pending;
    if(editor){
      $('.cc-hint').hidden=agent.value!=='CapCut';
      $('.cc-hint span').textContent=editing?'Projeto · '+editing.title:'Adicione os vídeos no projeto após enviar o pedido.';
      $('[data-act=capcut-detach]').hidden=!editing;
    }
    libraryToggle.parentElement.hidden=!libraryContext(agent.value,area.value,files);
    libraryToggle.disabled=pending;
    mic.disabled=!!(recording||pending||reading);
    $('[data-act=send]').disabled=!!(recording||pending||reading||upload?.busy()||!settings.ready||!model.value||!effort.value||(!area.value.trim()&&!files.length));
    $('[data-act=add]').disabled=!!pending;
    root.classList.toggle('m-empty',!runs.length);
  }
  function size(){area.style.height='auto';area.style.height=Math.min(area.scrollHeight+2,200)+'px';controls()}
  function voiceState(label,live=false){
    voiceBar.querySelector('span').textContent=label;
    timer.hidden=waveform.hidden=confirmVoice.hidden=$('[data-act=voiceSend]').hidden=!live;
    voiceBar.hidden=!recording;
    $('.m-tools').hidden=area.readOnly=!!recording;
    area.placeholder=live?'Fale agora…':recording?'':placeholder;
    controls();
  }
  function cancelDictation(){
    const rec=recording;
    if(!rec)return;
    recording=null;
    clearInterval(rec.tick);
    rec.controller.abort();
    if(alive)voiceState('');
  }
  function voiceError(rec,e){
    if(rec!==recording)return;
    cancelDictation();
    tell(e.message||'Não consegui transcrever. Grave de novo.');
    mic.focus();
  }
  function drawLevels(rec){
    const seconds=Math.min(180,Math.floor((performance.now()-rec.started)/1000));
    timer.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    const width=waveform.clientWidth*2;
    if(!width)return;
    if(waveform.width!==width)waveform.width=width;
    const ctx=waveform.getContext('2d');
    if(!ctx)return;
    ctx.clearRect(0,0,width,64);
    ctx.fillStyle=getComputedStyle(waveform).color;
    rec.levels.push(rec.peak);
    rec.peak=0;
    if(rec.levels.length>Math.ceil(width/9))rec.levels.splice(0,rec.levels.length-Math.ceil(width/9));
    for(let x=width-5,i=rec.levels.length-1;x>=0;x-=9,i--){
      const h=2+Math.round((rec.levels[i]||0)*29);
      ctx.fillRect(x,32-h,4,h*2);
    }
  }
  function fastVoice(){
    try{return localStorage.getItem('orbita-estudio-v1:'+account.id+'-live-mode')!=='codex'}catch{return true}
  }
  function meetingOwnsMic(){
    if(!document.getElementById('orbita-call-dock'))return false;
    tell('Sua reunião está ativa. Use o microfone da reunião ou encerre a chamada para gravar no chat.');
    return true;
  }
  async function startDictation(){
    if(meetingOwnsMic())return;
    stopDialogue();
    if(recording||mic.disabled)return;
    hush();
    if(!window.OrbitaDitado?.supported())return tell('Abra o Órbita em uma aba segura do Chrome ou Safari para usar o microfone.');
    if(!settings.dictation)return tell(!settings.ready?'Conecte o Órbita a este Mac para ditar.':
      settings.dictation===false?'Instale o Whisper no Mac para transcrever a gravação.':'Atualize o serviço do Órbita no Mac para usar o microfone.');
    tell('');
    api('conference',{prepare:true,local:fastVoice()}).catch(()=>{});
    const rec=recording={controller:new AbortController(),chat,start:area.selectionStart,end:area.selectionEnd,peak:0,levels:[]};
    voiceState('Aguardando o microfone…');
    $('[data-act=dictateCancel]').focus();
    try{
      rec.capture=await window.OrbitaDitado.start({signal:rec.controller.signal,
        onLevel:level=>{rec.peak=Math.max(rec.peak,level)},
        onLimit:()=>{if(recording===rec)finishDictation()},
        onError:e=>voiceError(rec,e)});
      if(recording!==rec)return;
      rec.started=performance.now();
      voiceState(fastVoice()?'Gravando · rápido':'Gravando',true);
      drawLevels(rec);
      rec.tick=setInterval(()=>drawLevels(rec),65);
      confirmVoice.focus();
    }catch(e){voiceError(rec,e)}
  }
  const spokenRuns=new Set();
  let voiceCtx,voiceSource,voiceGeneration=0;
  const replyButton=document.createElement('button');
  replyButton.type='button';replyButton.hidden=true;replyButton.style.cssText='color:inherit;background:transparent;border:0;cursor:pointer;font-size:13px';
  $('.m-box').prepend(replyButton);
  function hush(){
    voiceGeneration++;voiceSource?.stop();voiceSource=null;replyButton.hidden=true;spokenRuns.clear();
  }
  function warmChat(){
    api('conference',{prepare:true,local:true}).catch(()=>{});
    api('conference',{}).catch(()=>{});
  }
  function beginOpening(d,body){
    const token=d.opening={controller:new AbortController()};
    const current=()=>dialogue===d&&d.opening===token&&d.waiting&&!token.controller.signal.aborted;
    const timer=setTimeout(()=>token.controller.abort(),3400);
    token.ready=(async()=>{
      try{
        const clip=await api('conference',{action:'opening',agent:body.agent,question:body.message},token.controller.signal);
        if(!current()||!clip.src)return;
        const buf=await voiceCtx.decodeAudioData(Uint8Array.from(atob(clip.src.split(',')[1]),x=>x.charCodeAt(0)).buffer);
        await token.accepted;
        if(!current()||voiceCtx.state!=='running'||d.finished)return;
        const src=token.source=voiceCtx.createBufferSource();
        src.buffer=buf;src.connect(voiceCtx.destination);
        talkStatus.textContent=(clip.idea?'Ideia inicial':'Pedido recebido')+' · '+clip.agent+' · preparando entrega…';
        await new Promise(resolve=>{src.onended=resolve;src.start();token.text=clip.text});
        if(current())talkStatus.textContent='Preparando a entrega completa…';
      }catch{}finally{clearTimeout(timer)}
    })();
    token.accepted=new Promise(resolve=>{token.accept=resolve});
  }
  function cancelOpening(d){
    const o=d?.opening;if(!o)return;
    d.opening=null;o.accept();o.controller.abort();o.source?.stop();
  }
  let dialogue=null;
  const talkButton=$('[data-act=voiceMeet]');
  const talkStatus=document.createElement('small');
  talkStatus.setAttribute('role','status');
  talkStatus.style.cssText='display:block;padding:5px 12px;font-size:13px;color:var(--accent)';
  talkStatus.hidden=true;
  $('.m-box').prepend(talkStatus);
  function stopDialogue(){
    const d=dialogue;if(!d)return;
    d.early?.controller.abort();cancelOpening(d);dialogue=null;d.controller.abort();d.capture?.cancel();d.watch.disconnect();
    talkStatus.hidden=true;talkButton.textContent='Chat por voz';talkButton.setAttribute('aria-pressed','false');
    hush();
  }
  function listenAgain(d){
    if(!d||dialogue!==d)return;
    cancelOpening(d);d.finished=false;d.capture?.reset();d.frames=0;d.last=0;d.quiet=d.position??0;d.waiting=false;d.id=null;
    talkStatus.textContent='Ouvindo · fale quando quiser';
  }
  async function toggleDialogue(){
    if(dialogue)return stopDialogue();
    if(meetingOwnsMic())return;
    if(!settings.ready||!settings.dictation||!window.OrbitaDitado?.supported())return tell('Conecte o Mac e permita o microfone para conversar.');
    if(recording||pending||reading||upload.busy()||area.value.trim()||upload.snapshot().length||editing)return tell('Conclua seu rascunho ou envio antes de iniciar a conversa.');
    hush();hideNav();tell('');
    warmChat();
    const d=dialogue={controller:new AbortController(),waiting:true,chat};
    const active=()=>dialogue===d&&alive&&chat===d.chat&&root.getClientRects().length&&!dlg.open;
    d.watch=new MutationObserver(()=>{if(!active())stopDialogue()});
    for(let el=root;el;el=el.parentElement)d.watch.observe(el,{attributes:true,attributeFilter:['class','style','hidden']});
    talkButton.textContent='Encerrar voz';talkButton.setAttribute('aria-pressed','true');
    talkStatus.hidden=false;talkStatus.textContent='Abrindo microfone…';
    const fail=e=>{if(dialogue===d){stopDialogue();tell(e.message||'Confira a conexão com o Mac.')}};
    async function finish(){
      if(!active()||d.waiting||!d.last)return;
      d.waiting=true;talkStatus.textContent='Transcrevendo…';
      try{
        if(d.early&&d.early.activity!==d.capture.activity?.()){d.early.controller.abort();d.early=null}
        const audio=d.capture.snapshot();d.capture.reset();
        if(!audio)return listenAgain(d);
        const early=d.early;d.early=null;
        const hint=await early?.result;
        let final=hint;
        for(let attempt=0;!final?.text?.trim()&&active();attempt++){
          try{final=await api('dictate',{audio},d.controller.signal);break}
          catch(e){
            if(e.status!==429||attempt>=3)throw e;
            await new Promise(resolve=>setTimeout(resolve,55*(attempt+1)));
          }
        }
        const text=final?.text;
        if(!active())return;
        if(!text?.trim())return listenAgain(d);
        if(area.value.trim()||upload.snapshot().length||editing||pending||reading||upload.busy())throw Error('Conversa pausada para preservar seu rascunho.');
        area.value=text.trim();size();
        if($('[data-act=send]').disabled||/^\/mac$/i.test(area.value))throw Error('Confira a transcrição no chat antes de enviar.');
        talkStatus.textContent='Aguardando a resposta no chat…';
        await send(undefined,false,true,d);
      }catch(e){fail(e)}
    }
    function level(v,position){
      d.position=position??performance.now();
      if(!d.capture||!active()||d.waiting)return;
      const now=d.position;
      if(v>.31){
        if(d.early){d.early.controller.abort();d.early=null}
        if(++d.frames>=2){d.last=now;talkStatus.textContent='Ouvindo sua fala…'}
      }else{
        d.frames=0;
        if(d.last&&now-d.last>420)finish();
        else if(d.last&&!d.early&&now-d.last>150){
          const audio=d.capture.snapshot();
          if(audio){
            const controller=new AbortController();
            d.early={controller,activity:d.capture.activity?.(),result:api('dictate',{audio},controller.signal).catch(()=>null)};
          }
        }
        else if(!d.last&&now-d.quiet>750){d.capture.reset();d.quiet=now}
      }
    }
    try{
      voiceCtx??=new (window.AudioContext||window.webkitAudioContext)();
      await voiceCtx.resume();
      if(!active())return stopDialogue();
      const capture=await window.OrbitaDitado.start({continuous:true,signal:d.controller.signal,onLevel:level,onLimit:finish,onError:fail});
      if(dialogue!==d){capture.cancel();return}
      d.capture=capture;listenAgain(d);
    }catch(e){fail(e)}
  }
  abort.signal.addEventListener('abort',stopDialogue,{once:true});
  window.addEventListener('pagehide',stopDialogue,{signal:abort.signal});
  area.addEventListener('input',stopDialogue);
  replyButton.onclick=()=>{hush();listenAgain(dialogue)};


  abort.signal.addEventListener('abort',()=>{hush();voiceCtx?.close().catch(()=>{})},{once:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&!dialogue)hush();
    if(!document.hidden&&dialogue&&voiceCtx?.state==='suspended')voiceCtx.resume().catch(()=>{});
  },{signal:abort.signal});
  async function speakResult(r){
    if(r.state==='running'||!spokenRuns.delete(r.id)||r.state!=='done'||(document.hidden&&!dialogue)||!root.getClientRects().length)return;
    const d=dialogue?.id===r.id?dialogue:null;
    if(d){
      d.finished=true;
      if(!d.opening?.source)cancelOpening(d);
      else await d.opening.ready;
      if(d!==dialogue||d.id!==r.id)return;
    }
    const t=r.tasks.findLast(x=>x.state==='done'&&x.text?.trim()&&!x.voice&&x.agent!=='Otimizador');
    if(!t||r.mac||t.kind==='mining')return;
    const n=voiceGeneration;
    const message=t.text.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*#_`]/g,'').trim();
    const text=message.length>850||/https?:|<html|<!doctype|@|\d{9}/i.test(message)?'Pronto. Confira o resultado no chat.':message;
    const key=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    if(d?.opening?.text&&key(d.opening.text)===key(text))return;
    replyButton.hidden=false;replyButton.textContent='Preparando voz · cancelar';
    try{
      const clip=await api('conference',{agent:t.agent,text});
      if(n!==voiceGeneration||r.chat!==chat)return;
      const buf=await voiceCtx.decodeAudioData(Uint8Array.from(atob(clip.src.split(',')[1]),x=>x.charCodeAt(0)).buffer);
      if(n!==voiceGeneration||r.chat!==chat||!root.getClientRects().length)return;
      if(voiceCtx.state!=='running')throw Error('O navegador pausou o áudio. Permita som para o Órbita.');
      const src=voiceSource=voiceCtx.createBufferSource();src.buffer=buf;src.connect(voiceCtx.destination);
      replyButton.textContent='Parar voz · '+clip.name;src.onended=()=>{if(voiceSource===src){replyButton.hidden=true;voiceSource=null;if(dialogue?.id===r.id)listenAgain(dialogue)}};src.start();
    }catch(e){if(n===voiceGeneration)tell('Resposta disponível em texto. '+e.message)}
    finally{if(n===voiceGeneration&&!voiceSource)replyButton.hidden=true}
  }
  async function finishDictation(deliver=false){
    const rec=recording;
    if(!rec?.capture||rec.finishing)return;
    rec.finishing=true;
    if(deliver){
      hush();
      voiceCtx??=new (window.AudioContext||window.webkitAudioContext)();
      voiceCtx.resume().catch(()=>{});
    }
    clearInterval(rec.tick);
    voiceState('Transcrevendo no Mac…');
    $('[data-act=dictateCancel]').focus();
    try{
      const audio=await rec.capture.stop();
      if(recording!==rec)return;
      const {text}=await api('dictate',{audio},rec.controller.signal);
      if(!alive||recording!==rec||chat!==rec.chat)return;
      if(!text?.trim())throw Error('Não ouvi sua voz. Grave novamente.');
      const before=area.value.slice(0,rec.start),after=area.value.slice(rec.end);
      const phrase=(/\S$/.test(before)?' ':'')+text.trim()+(/^[^\s.,!?;:]/.test(after)?' ':'');
      area.setRangeText(phrase,rec.start,rec.end,'end');
      cancelDictation();
      size();
      area.focus();
      if(!after)area.scrollTop=area.scrollHeight;
      if(deliver){
        if($('[data-act=send]').disabled)return tell('Transcrição pronta. Confira a conexão com o Mac e o modelo antes de enviar.');
        try{await send(undefined,false,true)}catch(e){error(e)}
      }
    }catch(e){voiceError(rec,e)}
  }
  // A conversation has no server record before its first send. Keep these
  // entries private to this mounted workspace, just like the draft files.
  const localDraft=id=>drafts.get(id)?.local&&!chats.some(c=>c.id===id);
  function sidebar(){
    const unsent=[];
    for(const [id,d] of drafts)if(localDraft(id)){
      const preview=d.text.trim().replace(/\s+/g,' ').slice(0,70)||d.files[0].name;
      unsent.push({id,title:'Rascunho · '+preview});
    }
    const entries=unsent.reverse().concat(chats);
    $('.m-list').innerHTML=entries.map(c=>btn('open',(c.active?'<i aria-label="Em andamento"></i>':'')+'<span>'+esc(c.title)+'</span>',c.id===chat?'m-current':'','data-id="'+c.id+'" title="'+esc(c.title)+'"')).join('')||'<p>Suas conversas vão aparecer aqui.</p>';
    $('.m-bar strong').textContent=entries.find(c=>c.id===chat)?.title||'Nova conversa';
    controls();
  }
  let listing=0;
  async function refresh(){
    const rev=++listing;
    const res=await api('list');if(rev!==listing||!alive)return;
    chats=res.chats;sidebar();
    for(const active of chats.filter(c=>c.active&&![...watches.values()].some(r=>r.chat===c.id))){
      const h=await api('history',{chat:active.id});
      if(!alive||rev!==listing)return;
      for(const r of h.runs)if(r.state==='running')track(r);
    }
  }
  function hideNav(){root.classList.remove('m-open')}
  let reviewExpiry;
  async function checkReviews(){
    for(const old of runs.filter(x=>x.mac?.state==='review')){
      const current=await api('run',{id:old.id});
      if(!alive||chat!==old.chat)continue;
      if(current.state==='running')track(current);
      else if(current.rev!==old.rev||current.state!==old.state||current.mac?.state!==old.mac?.state)update(current);
    }
  }
  function prepare(prompt,role){
    cancelDictation();
    if(role==='Remodelador de Ofertas'){
      if(pending||reading||upload.busy())return tell('Aguarde o carregamento do chat antes de remodelar a oferta.');
      if(area.value.trim()||upload.snapshot().length)change(uid());
    }
    if(role){editing=null;technical.value='';agent.value=role;if(!agent.value)agent.selectedIndex=0;showChoice(agent)}
    area.value=prompt||'';size();area.focus();area.setSelectionRange(area.value.length,area.value.length);
  }
  function remember(){
    if(pending)return;
    const files=upload.snapshot(),local=!runs.length&&!chats.some(c=>c.id===chat);
    if(local&&!area.value.trim()&&!files.length)drafts.delete(chat);
    else drafts.set(chat,{text:area.value,agent:agent.value,writer:writer.value,technical:technical.value,files,local,editing});
  }
  function change(id){
    stopDialogue();cancelDictation();
    clearTimeout(reviewExpiry);
    hideNav();remember();epoch++;chat=id;runs=[];log.replaceChildren();set('chat',id);
    const d=drafts.get(id);area.value=d?.text||'';agent.value=d?.agent||'Automático';showChoice(agent);
    technical.value=d?.technical||'';
    editing=d?.editing;
    writer.value=d?.writer||'';
    if(writer.selectedIndex<0)writer.selectedIndex=0;
    upload.clear();if(d?.files?.length)upload.restore(d.files);tell('');sidebar();size();
  }
  async function open(id,focusRun){
    hush();
    if(pending)return;
    cancelDictation();
    if(!id||localDraft(id)){change(id||uid());reading=false;controls();area.focus();return}
    const my=++epoch;reading=true;controls();
    try {
      const h=await api('history',{chat:id});if(my!==epoch)return;
      change(id);runs=h.runs;reading=false;controls();
      for(const r of runs)render(r,false);
      if(runs.length)reportActivity(runs.find(r=>r.state==='running'&&!r.queued)||runs.at(-1),runs);
      for(const r of runs)if(r.state==='running')track(r);
      const target=focusRun&&$('#r-'+focusRun);
      if(target){target.scrollIntoView({block:'start'});target.classList.add('m-found');setTimeout(()=>target.classList.remove('m-found'),1900)}
      else thread.scrollTop=thread.scrollHeight;
    }finally{if(my===epoch){reading=false;controls()}}
  }
  let connecting=0;
  async function connect(){
    const start=epoch,sequence=++connecting,wasMac=settings.mac;
    clearTimeout(retryTimer);
    let next;
    try{
      if(web){
        await web.restore(webId);
        if(!alive||sequence!==connecting)return;
        if(!web.paired(account.id)){disconnected();sidebar();return}
      }
      next=await api('status');
    }catch(e){
      if(web){
        if(!alive||sequence!==connecting)return;
        disconnected();sidebar();
        if(!web.remembered(account.id))tell(e.message);
        return;
      }
      next={ready:false,models:[],message:'Não foi possível conectar. Abra o Órbita neste Mac.'};
    }
    if(!alive||sequence!==connecting)return;
    if(settings.message&&feedback.textContent===settings.message)tell('');
    settings=next;
    if(web){
      settings.mac=settings.mac===true&&rememberedMac();
      syncLibrary();
      $('.m-pair-web').hidden=web.paired(account.id);
      offers.recover?.();
      if(settings.ready)retryDelay=1200;
      else retryConnection();
    }
    if('shopifyCatalog' in settings)onShopify(settings.shopifyCatalog?{}:null);
    $('.m-link span').textContent=settings.ready?'Codex neste Mac':'Reconectar ao Codex';
    $('.m-link i').classList.toggle('ready',!!settings.ready);
    $('[data-mac-tools]').hidden=!settings.mac;
    if(web)setupEditor(!!settings.agents?.includes('CapCut')&&web.remembered(account.id));
    choice(agent,['Automático',...(settings.mac?['Meu Mac']:[]),...(settings.agents||[]).filter(x=>x!=='CapCut'||editor)].map(x=>[x,x==='Pesquisa de produto'?'Pesquisa de produto · Minerador':x==='Voz'?'Voz · ElevenLabs':x]),agent.value);
    if(web&&wasMac!==settings.mac){
      macAccessChanged(settings.mac);
      refreshMacCards().catch(error);
    }
    const previousWriter=writer.value,profiles=settings.copySquad||[];
    writer.innerHTML=opts([['','Escolha automática'],...profiles.map(p=>[p.id,p.name+(p.specialty?' · '+p.specialty:'')])]);
    if(profiles.some(p=>p.id===previousWriter))writer.value=previousWriter;
    const saved=get('model'),selected=modelChoices(settings.models||[],saved);
    choice(model,selected.options,selected.id);
    const changed=efforts()||!!(saved&&saved!==model.value);
    chats=settings.chats||[];sidebar();
    if(!web||settings.ready)api('learning').then(info=>feedbackChanged(info.feedback)).catch(error);
    // A link may select only a conversation returned for this signed-in account.
    const link=new URLSearchParams(location.hash.slice(1));
    const linked=chats.find(c=>c.id===link.get('conversa'));
    const current=linked||chats.find(c=>c.id===get('chat'))||chats.find(c=>c.active);
    if(start===epoch&&current&&!area.value&&!runs.length&&!recording){
      if(linked){
        switchView('chat');
        history.replaceState(null,'',location.pathname+location.search);
      }
      await open(current.id);
      if(linked&&chat===linked.id){
        const article=[...log.querySelectorAll('article')].find(el=>el.id==='r-'+link.get('pedido'));
        const stage=link.get('etapa');
        const view=article&&['vsl','quiz','funil'].includes(stage)?article.querySelector('.orb-'+stage):null;
        const panel=view?.closest('.m-quiz');
        const target=panel?.querySelector('.m-vsl-review')?panel:view||article?.querySelector('details')||log.querySelector('article details');
        target?.scrollIntoView({block:'start'});
        if(link.get('previa')==='1')article?.querySelector('[data-act="page-open"]')?.click();
        // Photos, voices and earlier cards load after history. Reanchor once the
        // layout above this delivery settles, unless the reader moved on.
        if(panel){
          const stop=new AbortController();
          for(const event of ['wheel','pointerdown','keydown','touchstart'])
            thread.addEventListener(event,()=>stop.abort(),{passive:true,signal:stop.signal});
          const before=[...log.querySelectorAll('.m-quiz')].filter(x=>x===panel||x.compareDocumentPosition(panel)&Node.DOCUMENT_POSITION_FOLLOWING);
          Promise.allSettled(before.map(x=>x.interactiveReady)).then(()=>document.fonts.ready).then(()=>{
            if(!stop.signal.aborted&&alive&&chat===linked.id&&panel.isConnected&&thread.clientHeight)
              target.scrollIntoView({block:'start',behavior:'instant'});
          }).finally(()=>stop.abort());
        }
      }
    }
    if(!alive||sequence!==connecting)return;
    if(!settings.ready)tell(settings.message||'Entre no Codex e reconecte.');
    else if(changed)tell('A escolha salva ficou indisponível. Confira o modelo e o esforço antes de enviar.');
    if(location.hash==='#shopify'){
      history.replaceState(null,'',location.pathname+location.search);
      visit(shopify);
    }
    if(chats.some(c=>c.active)&&!watches.size)await refresh();
  }
  async function photo(id){
    if(!images.has(id)){
      if(images.size>=18)images.delete(images.keys().next().value);
      images.set(id,api('image',{id}).then(x=>x.src).catch(e=>{images.delete(id);throw e}));
    }
    return images.get(id);
  }
  // Review the strategy in the editor. Only participant-facing data goes to the player.
  function quizPlan({quiz:q,quizPlan:notes}){
    if(!q?.master||(q.vsl&&!q.story))return '';
    const steps=[];
    function add(title,goal,detail='',extra=''){
      steps.push('<li><strong>'+esc(title)+'</strong><p>'+esc(goal)+'</p>'+
        (detail?'<small>'+esc(detail)+'</small>':'')+extra+'</li>');
    }
    function options(item){
      if(q.story?.edition===2&&item!==q.questions[0]){
        const note=q.story.notes.find(n=>n.anchor===q.questions.indexOf(item));
        return item.options.map((o,i)=>'<div>'+esc(o)+(note?' → '+esc(note.variants[i].title):'')+'</div>').join('');
      }
      return item.options.map((o,i)=>'<div>'+esc(o)+' → <b>'+esc(q.profiles[item.keys[i]-1].name)+'</b></div>').join('');
    }
    function fallback(i){
      if(i===0)return q.branches?'Identificar a prioridade que define a próxima pergunta.':'Identificar a prioridade inicial.';
      if(i===1&&q.branches)return 'Testar a prioridade inicial em uma situação concreta e ajustar a recomendação.';
      if(i===q.questions.length-1)return 'Conferir qual alternativa combina com a decisão final.';
      return 'Distinguir as preferências que pesam na recomendação.';
    }
    if(q.story){
      const goals=[
        'Devolver a prioridade escolhida e explicar como ela orienta o plano.',
        'Apresentar a calistenia de acordo com a familiaridade do participante.',
        'Ligar o movimento desejado a uma situação do dia a dia.',
        'Reduzir o obstáculo apontado para começar em casa.',
        'Dar uma alternativa para retomar depois de uma pausa.',
        'Mostrar como preparar o espaço sem complicar a rotina.',
        'Ajustar o ponto de partida ao ritmo escolhido.',
        'Escolher um sinal de progresso que a pessoa consiga registrar.',
        'Combinar os dias, o período e o tempo disponível em uma semana possível.',
        'Relacionar a forma de organizar a semana com o lembrete escolhido.',
        'Propor um plano simples para quando a agenda mudar.'
      ];
      for(const {step,ask,note} of window.OrbitaQuiz.journeySteps()){
        if(ask>=0){
          const item=q.questions[ask];
          add(item.text,notes?.questions?.[ask]||fallback(ask),'',
            '<details><summary>'+(q.story.edition===2?'Ver opções e efeitos':'Ver como cada resposta conta')+'</summary>'+options(item)+'</details>');
        }else if(note>=0){
          const card=q.story.notes[note];
          const details=card.variants?'<details><summary>Ver as três orientações</summary>'+card.variants.map((v,i)=>'<div><b>'+esc(q.questions[card.anchor].options[i])+'</b><p>'+esc(v.text)+'</p></div>').join('')+'</details>':'';
          add(card.title,goals[note],'',details);
        }
        else if(step===32)add('Revisão','Conferir o resumo e permitir que o participante corrija as escolhas antes de seguir.');
      }
    }else{
      add(q.title,'Mostrar o que a pessoa vai receber e quanto precisa responder.',q.questions.length+' '+(q.questions.length===1?'pergunta':'perguntas'));
      q.questions.forEach((item,i)=>{
        const forks=i===1&&q.branches;
        const rows=[item,...(forks||[])].map((v,j)=>{
          const info=forks?'<h4>'+esc(q.profiles[j].name)+' · '+esc(v.text)+'</h4>':'';
          const goal=forks&&(j?notes?.branches?.[j-1]:notes?.questions?.[i]);
          return info+(goal?'<p>'+esc(goal)+'</p>':'')+options(v);
        }).join('');
        add(forks?'Segunda pergunta conforme a primeira escolha':item.text,
          forks?fallback(i):(notes?.questions?.[i]||fallback(i)),
          i===0&&q.branches?'A resposta também define qual versão da pergunta 2 aparece.':'',
          '<details><summary>'+(forks?'Ver as '+q.profiles.length+' versões':'Ver como cada resposta conta')+'</summary>'+
          rows+'</details>');
        if(i===2&&q.insights)add('Dica personalizada','Entregar uma sugestão útil com base no perfil que lidera após três respostas. A recomendação ainda pode mudar.');
      });
    }
    if(q.story?.edition===2)add('Resultado','Entregar uma semana ajustável com foco, dias, tempo e horário.','A primeira escolha define o objetivo. As demais ajustam a rotina e a apresentação do programa.');
    else add(q.story&&q.vsl?'Resultado e VSL por perfil':'Resultado',(q.story&&q.vsl?'Reproduzir a apresentação do perfil vencedor antes da oferta.':'Mostrar qual perfil recebeu mais pontos e recomendar uma ação prática.')+(q.offer?' A pessoa decide se quer ver a oferta.':''),'Cada escolha vale um ponto. Em empate, vence o primeiro perfil entre os empatados na ordem das respostas.');
    if(q.offer)add(q.offer.name,q.applications?'Mostrar como usar o produto na situação de cada perfil.':'Relacionar a oferta à recomendação e apresentar o que está incluído.',
      q.master.checkout?'O botão abre o checkout. O clique sozinho não confirma uma venda.':'Prévia sem checkout. Nenhuma compra é realizada.',
      q.applications?'<details><summary>Ver a oferta por perfil</summary>'+q.profiles.map((v,i)=>'<div><b>'+esc(v.name)+'</b> · '+esc(q.applications[i])+'</div>').join('')+'</details>':'');
    return '<details class="m-quiz-plan"><summary>Objetivo de cada etapa</summary><p>Só no painel · '+steps.length+' telas por percurso</p><ol>'+steps.join('')+'</ol></details>';
  }
  function interactiveCard(t,j){
    const key=t.funnel?'funil':t.quiz.vsl&&!t.quiz.story?'vsl':'quiz';
    const label=key==='quiz'&&t.quiz.vsl?'quiz com VSL':key==='vsl'?'VSL':key;
    const caption=key==='funil'?'Inclui a simulação atual':key==='vsl'?'Respostas e nome ficam neste aparelho':t.quiz.master?(t.quiz.master.sensitive?'Respostas apenas nesta tela': 'Progresso salvo nesta aba'):'Funciona offline · Respostas ficam nesta tela';
    const review=t.quiz?.story&&(t.quiz.vsl||t.quiz.story.edition===2)?'<div class="m-vsl-review" role="group" aria-label="Prévia dos três resultados"><span>'+(t.quiz.vsl?'Ver VSL por perfil':'Conferir resultados')+'</span>'+
      t.quiz.profiles.map((p,i)=>'<button type="button" data-profile="'+i+'" aria-pressed="false" disabled>'+esc(p.name)+'</button>').join('')+
      '<button type="button" data-profile="reset" hidden>Voltar ao quiz</button><small hidden>Prévia com respostas de exemplo</small></div>':'';
    return '<div class="m-quiz" data-quiz="'+j+'">'+review+'<section class="orb-'+key+'" aria-label="'+label+' interativo"></section>'+
      '<div class="m-quiz-foot">'+btn('quiz-save',icon('save')+'Baixar '+label+' em HTML')+'<small>'+caption+'</small></div>'+quizPlan(t)+'</div>';
  }
  function quizWithOffer(r,t){
    if(t.quiz?.story){
      const q=t.quiz,brief=t.journeyBrief||r.message||'';
      const features=[[/\bguia de movimentos\b/i,'Guia de movimentos'],[/calend[áa]rio/i,'Calendário'],[/\bfichas de registro\b/i,'Fichas de registro']]
        .filter(([re])=>re.test(brief)).map(([,name])=>name);
      return {...q,features,master:{...q.master,singlePayment:/pagamento [úu]nico/i.test(brief)}};
    }
    const funnel=r.tasks.find(other=>other.state==='done'&&other.funnel)?.funnel;
    return window.OrbitaQuiz.withOffer(t.quiz,funnel);
  }
  const sounds=new WeakMap();
  function loadAudio(r,index){
    const t=r.tasks[index];
    if(!sounds.has(t)){
      sounds.set(t,Promise.all(t.voice.clips.map((_,voiceIndex)=>api('attachment',{id:r.id,task:index,voiceIndex})))
        .catch(e=>{sounds.delete(t);throw e}));
    }
    return sounds.get(t);
  }
  function voiceControls(t,j){
    const name=t.voice.name.split(' - ')[0];
    return '<section class="m-audios" aria-label="Narrações do ElevenLabs" data-voice="'+j+'"><header><b>'+esc(name)+'</b><span>ElevenLabs · '+esc(t.voice.model.replace('eleven_v','Eleven v'))+'</span></header>'+
      t.voice.clips.map((clip,i)=>'<div><span>'+esc(clip.label)+'</span><audio preload="metadata" controls aria-label="Ouvir '+esc(clip.label)+'"></audio>'+
      '<a hidden download="orbita-'+(i+1)+'-'+esc(clip.label.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,60))+'.mp3" aria-label="Baixar MP3 de '+esc(clip.label)+'">'+icon('save')+' MP3</a></div>').join('')+'</section>';
  }
  async function mountAudio(r,node){
    const rows=Array.from(node.querySelectorAll('audio'));
    const files=await loadAudio(r,Number(node.dataset.voice));
    if(!node.isConnected)return;
    rows.forEach((a,i)=>{
      a.src=files[i].src;
      a.nextElementSibling.href=a.src;
      a.nextElementSibling.hidden=false;
    });
  }
  function audioTask(r,i){
    return r.tasks.findIndex((t,j)=>t.state==='done'&&t.voice&&(i===j||t.voiceFor===i));
  }
  const localVideo=!web&&account.device?account.id:null;
  const dubFor=(r,vi)=>r.tasks.find(x=>x.dub&&x.voiceFor===vi&&x.state==='done');
  function cutControls(r,vi){
    const {state,cuts}=r.tasks[vi];
    if(state!=='done'||(!cuts?.remove?.length&&!cuts?.words?.length))return '';
    const next=r.tasks[vi+1];
    if(next?.agent==='Voz'&&['queued','running'].includes(next.state))return '';
    const dub=dubFor(r,vi);
    if(dub&&!localVideo)return '<p class="m-method">Na web, a dublagem fica disponível em MP3. Para editar e dublar o vídeo, repita o pedido com a transcrição no <a href="http://127.0.0.1:43817/" rel="noopener noreferrer" target="_blank">painel local do Mac ↗</a> e selecione o original.</p>';
    const label=dub?'Revisar e dublar':cuts.remove.length?'Revisar cortes no vídeo':'Revisar legendas';
    return '<div class="m-page-controls">'+btn('cuts-open',label,'m-green')+
      (cuts.remove.length?btn('cuts-save',icon('save')+'Baixar cortes','m-stroke'):'')+'</div>';
  }
  async function interactiveAction(r,panel,save=false){
    const t=r.tasks[Number(panel.dataset.quiz)];
    const module=t.funnel?window.OrbitaFunil:t.quiz.vsl&&!t.quiz.story?window.OrbitaVSL:window.OrbitaQuiz;
    // The funnel preview stores local edits by object identity. Polling
    // parses fresh JSON, but a download must use the displayed simulation.
    let q=panel.funnel||t.funnel||t.quiz;
    if(t.funnel)panel.funnel=q;
    if(t.quiz)q=quizWithOffer(r,t);
    if(t.photoRefs?.length){
      const photos=await Promise.all(t.photoRefs.map(ref=>ref.image?photo(ref.image):api('attachment',ref).then(f=>f.src)));
      q={...q,photos};
    }
    const audioIndex=audioTask(r,Number(panel.dataset.quiz));
    if(q.vsl&&audioIndex>=0)q={...q,narrations:await loadAudio(r,audioIndex)};
    else if(q.vsl&&(t.muteVoice||r.tasks[Number(panel.dataset.quiz)+1]?.agent==='Voz'))q={...q,narrations:[],silent:t.muteVoice===true};
    else if(q.story&&q.vsl){
      const videos=await Promise.all(q.vsl.paths.map((_,vslIndex)=>api('attachment',{id:r.id,task:Number(panel.dataset.quiz),vslIndex})));
      if(videos.every(v=>v.src))q={...q,videos};
    }
    if(save)module.save(q,download);
    else if(panel.isConnected){
      const connect=module.play(panel.querySelector('section'),q,account.id+'.'+r.id);
      if(t.quiz&&typeof connect==='function')panel.connectOffer=connect;
      if(connect?.preview){
        const chips=panel.querySelectorAll('.m-vsl-review button');
        for(const chip of chips){
          chip.disabled=false;
          chip.onclick=()=>{
            const pick=chip.dataset.profile;
            for(const b of chips){
              if(b.dataset.profile==='reset')b.hidden=pick==='reset';
              else b.setAttribute('aria-pressed',String(chip===b));
            }
            panel.querySelector('.m-vsl-review small').hidden=pick==='reset';
            connect.preview(pick==='reset'?null:Number(pick));
            panel.scrollIntoView({block:'start',behavior:'instant'});
          };
        }
      }
    }
  }
  function canSearchMeta(r){
    return web&&r.openLibrary===false&&!r.files.length&&r.state!=='running'&&
      r.tasks.every(t=>t.agent==='Mestre'||t.kind==='mining')&&
      libraryRequest(r.agent,r.message,r.files);
  }
  function miningResult(t,r,index){
    const {added=0,updated=0,stores=0}=t.offers||{};
    const saved=added>0||updated>0;
    const note={
      not_started:'A pesquisa na web não começou.',
      failed:'A pesquisa na web foi interrompida.',
      unverified:'Nenhum anúncio pôde ser confirmado na Biblioteca da Meta.',
      partial:'Pesquisa parcial. Confira os resultados na Biblioteca da Meta.'
    }[t.searchStatus];
    const retry=!saved&&!r.error&&r.state!=='running'&&['not_started','failed'].includes(t.searchStatus);
    const status=note||(!saved&&t.offers?'Nenhum anúncio confirmado para guardar.':'');
    return '<div class="m-offers" data-i="'+index+'">'+(status?'<span role="status">'+esc(status)+'</span>':'')+
      (saved?btn('show-offers',stores?'Ver lojas no Minerador →':'Abrir Minerador →','m-stroke','data-stores="'+esc(stores)+'"')+
        '<span>'+esc(added)+' '+(added===1?'novo':'novos')+' · '+esc(updated)+' '+(updated===1?'atualizado':'atualizados')+'</span>':'')+
      (retry?btn('retry','Tentar novamente','m-stroke'):'')+
      (!saved&&canSearchMeta(r)?btn('search-meta','Pesquisar na Meta pelo Chrome','m-stroke',settings.metaLibrary===true?'':'hidden'):'')+
      '</div><div class="m-library-search"></div>';
  }
  function librarySearch(el,message){
    const {country,keyword}=window.OrbitaMiningQuery.parse(message);
    const countries=[['BR','Brasil'],['PT','Portugal'],['ES','Espanha'],['US','EUA'],['ALL','Todos os países']];
    if(/^[A-Z]{2}$/.test(country)&&!countries.some(([code])=>code===country)){
      countries.push([country,new Intl.DisplayNames(['pt-BR'],{type:'region'}).of(country)||country]);
    }
    el.innerHTML='<label>Produto ou marca<input aria-label="Produto na Biblioteca de Anúncios" maxlength="90" placeholder="Termo de busca"></label>'+
      '<label>País<select aria-label="País da busca">'+opts(countries)+'</select></label>'+
      '<a rel="noopener noreferrer" referrerpolicy="no-referrer" target="_blank">Abrir Biblioteca da Meta ↗</a>';
    const input=el.querySelector('input'),select=el.querySelector('select');
    input.value=keyword||'';
    select.value=country||'BR';
    const change=()=>{
      const u=new URL('https://www.facebook.com/ads/library/');
      u.search=new URLSearchParams({active_status:'active',ad_type:'all',country:select.value,media_type:'all',search_type:'keyword_unordered',q:input.value.trim()});
      el.querySelector('a').href=u;
    };
    input.addEventListener('input',change);select.addEventListener('change',change);change();
  }
  // The comparison belongs only to the conversation. The player and HTML
  // export receive the final quiz, never the editorial drafts.
  function writingPanel(t){
    if(t.writer?.name)return '<p class="m-method">Método de escrita · <b>'+esc(t.writer.name)+'</b>'+
      (t.writer.specialty?' · '+esc(t.writer.specialty):'')+'</p>';
    const group=t.squad;
    if(!group?.contributors?.length)return '';
    const names=[...new Set(group.contributors.map(c=>c.name))].map(esc).join(', ');
    const script=(name,lines)=>'<div><b>'+esc(name)+'</b>'+lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'</div>';
    const decisions=(group.decision||[]).map((d,i)=>{
      const final=t.quiz?.vsl?.paths?.[i];
      const drafts=(group.drafts||[]).filter(draft=>draft.paths?.[i]?.length);
      return '<details><summary>'+esc(d.profile)+(d.words?' · '+esc(d.words)+' palavras':'')+icon('down')+'</summary>'+
        '<p>'+esc(d.reason)+'</p>'+(final?.length?script('Versão final',final):'')+
        (drafts.length?'<div class="m-versions">'+drafts.map(draft=>script(draft.name,draft.paths[i])).join('')+'</div>':'')+'</details>';
    }).join('');
    return '<div class="m-squad"><p class="m-method">Métodos de roteiro · <b>'+names+'</b></p>'+
      (decisions?'<details><summary>Comparar roteiros por perfil'+icon('down')+'</summary><small>Só no painel. O quiz inclui apenas as versões finais.</small>'+decisions+'</details>':'')+'</div>';
  }
  function render(r,scroll=true){
    if(r.mac?.state==='review'){
      clearTimeout(reviewExpiry);
      reviewExpiry=setTimeout(()=>checkReviews().catch(error),Math.max(100,r.mac.expires-Date.now()+200));
    }
    const bottom=thread.scrollHeight-thread.scrollTop-thread.clientHeight<100&&!thread.querySelector('.m-quiz:focus-within');
    let row=$('#r-'+r.id);
    if(!row){row=document.createElement('article');row.id='r-'+r.id;log.append(row)}
    const expanded=row.querySelector('details')?.open;
    const chain=[...new Set(['Mestre',...r.tasks.filter(t=>t.agent==='Meu Mac'||!['queued','skipped'].includes(t.state)).map(t=>t.agent)])];
    const stages=r.tasks.filter(t=>t.agent!=='Mestre'||t.kind==='decision');
    const last=r.events.at(-1)||{},live=r.state==='running';
    const active=r.tasks.findLast(t=>t.state==='running');
    const speaker=active?.kind==='mining'?'Minerador':active?.agent||'Mestre';
    const writing=active?.kind==='vsl'&&last.agent!=='Mestre'&&last.agent!==active.agent;
    const stage=stages.indexOf(active);
    const progress=active?.kind==='campaign'?speaker+' · ':stages.length>1&&stage>=0?(stage+1)+' de '+stages.length+' · '+speaker+' · ':'';
    const route=chain.length===1?'Mestre':chain.slice(1).map(n=>n==='Pesquisa de produto'&&r.tasks.some(t=>t.kind==='mining')?'Minerador':n).join(', ');
    const state=active?.pageChars&&!/^(Corrigindo|Conferindo|Gerando|Revis)/.test(last.label)?'Montando a página · '+active.pageChars.toLocaleString('pt-BR')+' caracteres recebidos':active?.kind==='decision'?last.label:active?.kind==='campaign'?(last.agent==='Mestre'?active.command:last.label):active?.agent==='CapCut'||active?.kind==='remodel'?last.label:active?.kind==='motion'?(/renderizando|narrando|narração|áudio|voz|sincronizando/i.test(last.label)?last.label:'Compondo as cenas'):writing?'Método '+last.agent+' · '+last.label:
      active?.kind==='voice'?last.label:active?.kind==='mining'&&/^(Abrindo a Biblioteca|Conferindo |Biblioteca da Meta aberta|Pesquisando |Consultando |Buscando )/.test(last.label)?last.label:/^(Corrigindo |Conferindo o texto|Retomando |Retomou |Tentando novamente )/.test(last.label)?last.label:r.tasks.some(t=>t.state==='running'&&t.kind==='vsl')?'Preparando a apresentação':r.tasks.some(t=>t.state==='running'&&t.kind==='funil')?'Montando o funil':r.tasks.some(t=>t.state==='running'&&t.kind==='quiz')?'Criando o quiz':r.mac?.state==='planning'?'Preparando a prévia':r.mac?.state==='running'?'Executando no Mac':last.label==='Pesquisando na web'?'Pesquisando na web':last.label==='Gerando imagem'?'Gerando imagem':active?.kind==='image'?'Preparando a imagem':last.label==='Identificando o especialista'?'Escolhendo o agente':r.tasks.some(t=>t.state==='running'&&t.text)?'Escrevendo':'Pensando';
    const next=document.createElement('article');
    const imported=r.source==='local-quiz-import';
    const header=imported?'<div class="m-deliveries"><strong>'+esc(r.message)+'</strong><span>Importado neste Mac · '+clock(r.at)+'</span></div>':
      '<div class="m-ask">'+esc(r.message)+r.files.map(f=>'<small>'+esc(f)+'</small>').join('')+'</div>'+
      '<details '+(expanded?'open':'')+'><summary aria-label="Ver atividade do Mestre · '+esc(route)+'">'+
      (chain.length===1?esc(route):'Mestre'+icon('arrow')+'<strong>'+esc(route)+'</strong>')+icon('down')+'</summary>'+
      '<div class="m-trace">'+r.events.map(e=>'<div><time>'+clock(e.at)+'</time><span><b>'+esc(e.agent)+'</b> · '+esc(e.label)+(e.detail?'<small>'+esc(e.detail)+'</small>':'')+'</span></div>').join('')+
      '<small>'+(r.tasks.some(t=>t.kind==='videoAction')?'Ação local sobre a edição':r.tasks.some(t=>t.mining&&(t.fromFile||!t.miningSearch&&!t.model))?'Análise local de arquivo':esc(shortName(r.model))+(r.effort?' · '+esc(labels[r.effort]||r.effort):''))+'</small></div></details>';
    next.innerHTML=header+r.tasks.map((t,j)=>{
        if(t.agent==='Meu Mac')return web&&!settings.mac?macUI.render({state:'hidden',notice:'Confira o acesso a Meu Mac em Conexões.'}):
          r.mac?.state==='question'?'<div class="m-answer"><div class="m-doc">'+esc(t.text)+'</div></div>':macUI.render(r.mac);
        if(t.quiz?.vsl&&live&&r.tasks[j+1]?.agent==='Voz'&&r.tasks[j+1].state!=='done')return '';
        const mining=t.kind==='mining'&&(t.state==='done'||t.state==='failed');
        const videoReady=t.state==='done'&&t.motion;
        const audioReady=t.state==='done'&&t.voice;
        const project=editor&&t.agent==='CapCut'&&t.capcut?.id?editor.card(t.capcut,t.campaign):'';
        const images=t.images||[];
        const reviewed=reviewedPage(web,r,t),pageReady=reviewed||Boolean(generatedPage(t));
        if(!project&&!t.text&&!images.length&&!t.calendar&&!mining&&!t.quiz&&!t.funnel&&!videoReady&&!audioReady&&!(t.cuts&&t.state==='done'))return '';
        const feedback=!imported&&t.agent!=='Otimizador'?btn('feedback',voteText(r.id,t.agent)):'';
        const actions=t.state==='done'&&!t.voice&&(t.text||images.length)?'<div class="m-actions" data-i="'+j+'">'+(t.text&&!t.artOnly?ib('copy','copy','Copiar resposta')+ib('remember','memory','Guardar como nota')+ib('export','save','Baixar em texto'):'')+feedback+'</div>':'';
        return '<div class="m-answer" data-stage="'+j+'">'+(chain.length>2?'<h4>'+esc(t.kind==='decision'?'Conclusão do Mestre':t.kind==='mining'?'Minerador':t.agent)+(t.reused?' · Entrega anterior':'')+'</h4>':'')+
          writingPanel(t)+
          (t.agent==='Vídeo UGC'&&t.state==='done'&&window.OrbitaPersonagem?.matches(r.message)?
            '<div class="m-page-controls">'+btn('ugc-swap','Preparar troca','m-green')+'</div>':'')+
          (t.profiles?.length?'<p class="m-method">AIOX · '+t.profiles.map(id=>'@'+esc(id)).join(' · ')+'</p>':'')+
          (pageReady?'<div class="m-page-controls">'+btn('page-open',icon('in')+'Ver página','m-green')+btn('page-save',icon('save')+'Baixar HTML','m-stroke')+'</div>'+
            (reviewed?'':'<p class="m-method">Prévia e HTML estáticos. Scripts, links externos e compras ficam desativados.</p>'):'')+
          images.map(id=>'<figure data-id="'+id+'"><img alt="Imagem de '+esc(t.agent)+'" loading="lazy"><figcaption>'+btn('zoom','Ampliar')+btn('download',icon('save')+'Baixar imagem')+'</figcaption></figure>').join('')+
          (pageReady?'<details><summary>Ver código do agente'+icon('down')+'</summary><div class="m-doc">'+markdown(t.text||'')+'</div></details>':
            t.artOnly?'':t.quiz||t.funnel?interactiveCard(t,j):t.mining?'<div data-mining="'+j+'" class="orb-miner"></div>':t.voice&&!videoReady?'':'<div class="m-doc">'+markdown(t.text||'')+'</div>')+
          (videoReady?'<div class="m-page-controls">'+btn('motion-open',icon('in')+'Ver vídeo','m-green')+btn('motion-save',icon('save')+'Baixar MP4','m-stroke')+(window.OrbitaCapCut?.sharePanel?btn('motion-share','Compartilhar','m-stroke'):'')+'</div>':'')+
          (t.kind==='decision'&&t.evidence?.length?'<details><summary>Pareceres considerados</summary>'+t.evidence.map(e=>'<p><strong>'+esc(e.agent)+'</strong> · '+esc(e.quote)+'</p>').join('')+'</details>':'')+
          project+cutControls(r,j)+
          (audioReady?voiceControls(t,j):'')+
          (mining?miningResult(t,r,j):'')+
          (t.improvement?btn('learn','Ver melhorias','m-stroke'):'')+(t.calendar&&r.state==='done'?btn('calendar',icon('calendar')+'Revisar '+t.calendar.posts.length+' pautas'+icon('arrow'),'m-stroke'):'')+actions+'</div>';
      }).join('')+(live?'<div class="m-live"><span role="status"><i></i>'+(r.queued?'Na fila de pedidos':esc(progress)+esc(state)+'…')+'</span>'+btn('stop',r.queued?'Retirar da fila':'Parar resposta','m-stroke')+'</div>':r.error?'<div class="m-failure">'+esc(r.error)+btn('retry','Tentar novamente','m-stroke')+'</div>':'');
    // Keep a stable slot during streaming so adding the navigator doesn't
    // move an active quiz or reset an edited simulation on the final poll.
    if(stages.length>2){
      const jump=document.createElement('div');
      jump.className='m-deliveries';
      jump.hidden=r.state!=='done'||next.querySelectorAll('.m-answer[data-stage]').length<2;
      next.querySelector('details').after(jump);
      if(!jump.hidden){
        const entries=Array.from(next.querySelectorAll('.m-answer[data-stage]'),el=>[el.dataset.stage,el.querySelector('h4').textContent]);
        jump.innerHTML='<span>'+entries.length+' entregas salvas nesta conversa</span><select aria-label="Ir para uma entrega">'+opts([['','Ir para…'],...entries])+'</select>';
        jump.querySelector('select').onchange=event=>{
          const control=event.target;
          if(!control.value)return;
          const target=row.querySelector('[data-stage="'+control.value+'"] h4');
          control.value='';
          if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'})}
        };
        const back=next.appendChild(document.createElement('button'));
        back.className='m-deliveries-back';back.type='button';
        back.textContent='Voltar às entregas ↑';
        back.onclick=()=>{jump.scrollIntoView({block:'center'});jump.querySelector('select').focus({preventScroll:true})};
      }
    }
    // Finished stages are immutable within a run. Keep each player mounted
    // while later agents stream, including focus, answers and playback.
    const children=Array.from(next.children);
    for(const [i,child] of children.entries()){
      const current=row.children[i],card=child.querySelector('[data-quiz]');
      const mounted=card&&current?.querySelector('[data-quiz]');
      if(mounted&&mounted.dataset.quiz===card.dataset.quiz){
        mounted.connectOffer?.(quizWithOffer(r,r.tasks[Number(card.dataset.quiz)]));
        if(child.firstElementChild.matches('h4')&&!current.firstElementChild.matches('h4'))
          current.prepend(child.firstElementChild);
        continue;
      }
      if(current)current.replaceWith(child);
      else row.append(child);
      if(card)card.interactiveReady=interactiveAction(r,card).catch(error);
      const audioNode=child.querySelector('[data-voice]');
      if(audioNode)mountAudio(r,audioNode).catch(error);
    }
    while(row.children.length>children.length)row.lastElementChild.remove();
    for(const panel of row.querySelectorAll('[data-mining]'))window.OrbitaMinerador.report(panel,r.tasks[Number(panel.dataset.mining)].mining,download);
    for(const search of row.querySelectorAll('.m-library-search'))librarySearch(search,r.tasks.find(t=>t.miningSearch)?.miningSearch.message||r.message);
    for(const fig of row.querySelectorAll('figure[data-id]'))photo(fig.dataset.id).then(src=>{
      const img=fig.querySelector('img');
      img.onload=()=>{if(scroll&&bottom&&row===log.lastChild)thread.scrollTop=thread.scrollHeight};
      img.src=src;
    }).catch(error);
    if(scroll&&bottom)thread.scrollTop=thread.scrollHeight;
  }
  function update(r){
    if(!r||r.chat!==chat)return;
    const i=runs.findIndex(x=>x.id===r.id);
    if(i>=0&&runs[i].rev>r.rev)return;
    if(i<0)runs.push(r);else runs[i]=r;
    controls();render(r);
    const d=dialogue;
    const resume=d&&d.id===r.id&&r.state!=='running'&&spokenRuns.has(r.id);
    speakResult(r).catch(error).finally(()=>{if(resume&&!voiceSource&&d.id===r.id)listenAgain(d)});
  }
  const meetingTasks=new Map();
  function deliveryStatus(room,miningOnly=false){
    const active=[...watches.values()].filter(run=>run.chat===room&&run.state==='running'&&
      run.tasks?.length&&run.tasks[0].command!=='Participar da reunião');
    const isMining=run=>run.tasks.some(task=>task.agent==='Pesquisa de produto'||task.kind==='mining')||
      /^Minerador, pesquise na Biblioteca de Anúncios da Meta\. Pedido:/i.test(run.message||'');
    const candidates=miningOnly?active.filter(isMining):active;
    const run=candidates.find(item=>!item.queued)||candidates[0];
    if(!run)return null;
    const mining=isMining(run);
    const query=mining&&window.OrbitaMiningQuery.parse(run.message);
    const count=query&&(query.resultLimit||query.limit);
    return {queued:!!run.queued,worker:run.tasks.find(task=>task.state==='running')?.agent,mining,...(count&&{resultLimit:count})};
  }
  function meetingProgress(run){
    const task=meetingTasks.get(run.id);
    if(!task?.progress)return;
    if(run.queued && !task.queued){
      task.queued=true;
      try{task.progress({queued:true})}catch(e){error(e)}
    }else if(task.queued && !task.started && run.events?.some(event=>event.label==='Iniciou o pedido da fila')){
      task.started=true;
      try{task.progress({started:true})}catch(e){error(e)}
    }
    // Poll responses carry the whole event log. Only announce confirmed
    // assignments once, never the event detail (which can contain a prompt).
    for(const {agent,label} of run.events||[]){
      let event;
      if(agent==='Mestre'&&label?.startsWith('Enviou para ')){
        const assigned=label.slice('Enviou para '.length);
        if(task.assigned.has(assigned)||!settings.agents?.includes(assigned)||
           !run.tasks?.some(t=>t.agent===assigned&&t.state!=='queued'&&t.state!=='skipped'))continue;
        task.assigned.add(assigned);
        event={agent,label,assigned};
      }else if(!task.opened&&run.state==='running'&&agent==='Pesquisa de produto'&&label==='Biblioteca da Meta aberta no Mac'){
        task.opened=true;event={agent,label};
      }
      if(event)try{task.progress(event)}catch(e){error(e)}
    }
  }
  function reportActivity(current,history=[]){
    // One spoken turn can end while another delivery is still running.
    const active=[...watches.values()].find(r=>r.id!==current.id&&r.state==='running'&&!r.queued);
    try{
      if(active&&(current.state!=='running'||current.queued))
        activity(active,[...history.filter(r=>r.id!==current.id&&r.id!==active.id),current,active]);
      else activity(current,history);
    }catch(e){error(e)}
  }
  function finishWatch(r){
    watches.delete(r.id);
    const notify=meetingTasks.get(r.id)?.notify;
    meetingTasks.delete(r.id);
    if(r.state==='unavailable')reportActivity({...r,at:Date.now(),tasks:[]});
    try{notify?.(r)}catch(e){error(e)}
  }
  const retryRead=e=>!(e instanceof ReferenceError||e instanceof SyntaxError)&&
    (!e.status||e.status>=500||[200,408,425,429].includes(e.status));
  function canContinueMining(message,previous){
    const text=message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
    return previous?.state==='done'&&!window.OrbitaOffers.skipLibrary(text)&&libraryContinuation('Automático',text,[],previous);
  }
  function updateTracked(r){
    // Rendering errors must not strand a delivery or stop its completion callback.
    try{update(r)}catch(e){error(e)}
  }
  function track(r){
    if(!r||!alive)return;
    if(watches.has(r.id))return;
    if(!r.queued)reportActivity(r);
    updateTracked(r);
    if(r.state!=='running'){
      if(r.state==='done'&&r.tasks.some(t=>t.kind==='mining'))offers.refresh();
      return;
    }
    watches.set(r.id,r);
    let lost=0;
    const poll=async()=>{
      if(!alive)return;
      try{
        const latest=await api('run',{id:r.id});
        if(!alive)return;
        if(lost&&chat===r.chat)tell('');
        lost=0;
        if(r.rev!==latest.rev||latest.state!=='running'){
          if(!latest.queued&&(r.events.length!==latest.events.length||latest.state!=='running'))reportActivity(latest);
          r=latest;updateTracked(latest);meetingProgress(latest);
        }
        if(latest.state!=='running'){
          finishWatch(latest);
          if(latest.tasks.some(t=>t.kind==='mining'))offers.refresh();
          refresh().catch(error);return;
        }
        watches.set(r.id,latest);
      }catch(e){
        if(!alive)return;
        // A failed read is not a failed delivery. Never send the order again.
        if(!watches.has(r.id))return;
        lost++;
        if(!retryRead(e)||(meetingTasks.has(r.id)&&lost>=15)){
          finishWatch({id:r.id,chat:r.chat,state:'unavailable',tasks:[],error:'Perdi o acesso ao andamento do pedido. Confira o chat antes de repetir.'});
          if(dialogue?.id===r.id)stopDialogue();if(chat===r.chat)error(e);return;
        }
        if(chat===r.chat)tell('Tentando retomar a conexão com o Mac…');
      }
      setTimeout(poll,lost||r.queued?2000:spokenRuns.has(r.id)?65:380);
    };
    setTimeout(poll,spokenRuns.has(r.id)?60:220);
  }
  async function send(retry,directSearch=false,spoken=false,session=null){
    if(!session)stopDialogue();
    if(recording)return;
    if(!retry&&/^\/mac$/i.test(area.value.trim())){
      if(settings.mac){area.value='';size();return macUI.menu()}
      if(web)return connections();
    }
    if(reading||pending||!settings.ready||(!retry&&$('[data-act=send]').disabled))return;
    const body=chatRequest(chat,retry?.agent||agent.value,retry?.message||area.value.trim(),retry?[]:upload.snapshot(),retry);
    if(directSearch){
      // This explicit action starts a new, attachment-free search. A normal
      // retry retains the original decision, even after a permission change.
      if(settings.metaLibrary!==true||!canSearchMeta(retry))return;
      delete body.retry;
      body.openLibrary=true;
    }
    const method=retry?retry.writer:writer.value;
    if(body.agent==='Copy'&&method)body.writer=method;
    if(!retry&&editor&&editing&&body.agent==='CapCut')body.capcutId=editing.id;
    if(!retry&&body.agent==='AIOX'&&technical.value&&!body.message.startsWith('@'+technical.value+' ')){
      body.message='@'+technical.value+' '+(body.message||'Analise o anexo.');
    }
    upload.checkPayload?.(body);
    pending=true;area.readOnly=true;upload.setDisabled(true);controls();tell('Enviando…');
    try{
      const sent=api('send',body);
      if(session&&session===dialogue&&body.message)beginOpening(session,body);
      const r=await sent;
      if(session&&session===dialogue)session.opening?.accept();
      if(!alive)return;
      checkReviews().catch(error);
      if(!retry){editing=null;area.value='';upload.clear();drafts.delete(chat)}
      if(spoken&&(!session||dialogue===session)){spokenRuns.add(r.id);if(session)session.id=r.id}
      set('chat',chat);tell('');track(r);size();thread.scrollTop=thread.scrollHeight;refresh().catch(error);
    }catch(e){refresh().catch(()=>{});throw e}
    finally{pending=false;area.readOnly=false;upload.setDisabled(false);controls();area.focus()}
  }
  function modal(title,html,back){
    stopDialogue();cancelDictation();
    hideNav();$('#m-head').textContent=title;
    panel.innerHTML=html+'<div class="m-err" role="alert"></div>';
    const b=$('[data-act=back]');b.hidden=!back;b.onclick=back||null;
    if(!dlg.open)dlg.showModal();panel.scrollTop=0;
  }
  const close=()=>dlg.close();
  dlg.addEventListener('close',()=>{if(!dlg.open)panel.replaceChildren()});
  const helpers=()=>({modal,panel,api,btn,icon,esc,opts,open:(c,id)=>{close();return open(c,id)},close,settings,update,fail:error,photo,
    insert:text=>{close();prepare([area.value,text].filter(Boolean).join('\n\n'))}});
  const brain=()=>window.OrbitaBrain(helpers());
  function setupEditor(enabled){
    if(!editorAvailable||!window.OrbitaCapCut||enabled===!!editor)return;
    if(!enabled){
      editor.disconnect();
      editor=null;editing=null;
      $('.cc-hint').hidden=true;
      if(agent.value==='CapCut'){agent.value='Automático';showChoice(agent)}
      agent.querySelector('option[value="CapCut"]')?.remove();
    }else editor=window.OrbitaCapCut.create({accountId:account.id,root,modal,panel,close,esc,btn,icon,opts,clock,signal:abort.signal,
      prepare:(message,project)=>{
        if(!settings.ready||!settings.agents?.includes('CapCut'))throw Error('Conecte o Codex para editar no chat.');
        if(pending||reading||upload.busy())throw Error('Aguarde a conclusão do envio.');
        close();if(area.value.trim()||upload.snapshot().length)change(uid());
        prepare(message,project?'CapCut':'Automático');
        if(project){editing={id:project.id,title:project.title};controls()}
      }
    });
    $('[data-editor-tools]').hidden=!editor;
    if(web)onVideo(!!editor);
  }
  if(!web)setupEditor(true);
  const macUI=window.OrbitaMac.create({modal,panel,close,esc,btn,icon,api,fail:error,
    prepare:(value,role)=>{
      if(area.value.trim()||upload.snapshot().length)change(uid());
      prepare(value,role);
    },
    sendState:checkReviews
  });
  async function decideMac(r,approve){
    if(!settings.mac||!r?.mac||r.mac.state!=='review'||pending||reading)return;
    if(approve&&watches.size){tell('Aguarde a conclusão do pedido em andamento.');return}
    const buttons=$('#r-'+r.id).querySelectorAll('button[data-act^="mac-"]');
    for(const b of buttons)b.disabled=true;
    pending=true;controls();tell('');
    try{
      const latest=await api(approve?'macApprove':'macReject',{id:r.id,ticket:r.mac.ticket});
      if(alive)track(latest);
    }catch(e){
      const latest=await api('run',{id:r.id}).catch(()=>null);
      if(latest&&alive)track(latest);
      if(!latest||latest.state==='review')throw e;
    }finally{pending=false;controls();for(const b of buttons)b.disabled=false}
  }
  const routineExample='Publique três postagens todos os dias da semana no Instagram e no Facebook, às 9h, 14h e 19h. Crie novas legendas a cada semana para a minha marca.';
  async function agenda(r){
    settings.calendars=(await api('calendars')).calendars;
    return window.OrbitaAgenda({...helpers(),connections:web?()=>{close();switchView('integrations')}:connections,startRoutine:async()=>{
      close();await open();prepare(routineExample,'Automático');
    }},r);
  }
  function download(name,url){
    const link=document.createElement('a');link.href=url;link.download=name;link.click();
    if(url.startsWith('blob:'))setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function voteText(id,name){
    const v=votes.find(x=>x.id===id&&x.agent===name);
    return v?.value?'Avaliação salva':'Avaliar';
  }
  function feedbackChanged(feedback){
    votes=feedback||[];
    for(const b of log.querySelectorAll('[data-act=feedback]')){
      const r=runs.find(x=>'r-'+x.id===b.closest('article').id);
      const t=r?.tasks[b.closest('.m-actions').dataset.i];
      if(t)b.textContent=voteText(r.id,t.agent);
    }
  }
  const learning=target=>window.OrbitaLearning({...helpers(),feedbackChanged,research:async name=>{
    close();await open();
    prepare('Otimizador, pesquise uma boa prática para melhorar o agente '+name+'. Traga uma sugestão com fonte para eu avaliar.','Otimizador');
  }},target);
  const services={
    shopify:['Shopify','Consulte preços, estoque, pedidos e totais de clientes. Use o domínio permanente da loja e um token Admin com leitura desses dados.',[
      ['SHOPIFY_STORE_DOMAIN','Domínio da loja','sua-loja.myshopify.com'],['SHOPIFY_ADMIN_TOKEN','Token Admin','',true]]],
    instagram:['Instagram','Use o ID da conta profissional e o token da Página vinculada pelo Facebook. Publicar fotos exige autorização de publicação.',[
      ['ORBITA_IG_USER_ID','ID da conta profissional'],['ORBITA_IG_TOKEN','Token da Página','',true]]],
    facebook:['Facebook','Use a Página que receberá as publicações. O token precisa permitir a criação de posts.',[
      ['ORBITA_FB_PAGE_ID','ID da Página'],['ORBITA_FB_PAGE_TOKEN','Token da Página','',true]]],
    firebase:['Firebase','Use uma conta de serviço com acesso de leitura ao Firestore. Informe pelo menos a coleção de clientes ou a de pedidos. Para conferir o mapeamento, o teste lê os campos de um pedido, se houver.',[
      ['FIREBASE_SERVICE_ACCOUNT_PATH','Caminho do arquivo da conta de serviço no Mac','/Users/…/conta.json'],
      ['FIREBASE_CUSTOMERS_COLLECTION','Coleção de clientes','customers'],
      ['FIREBASE_ORDERS_COLLECTION','Coleção de pedidos','orders']]]
  };
  function configureVoice(info){
    const back=()=>connections().catch(error);
    modal('Voz · ElevenLabs','<form class="m-note m-voice-config" autocomplete="off">'+
      '<p>O Eleven v4 recebe só as falas. O áudio fica salvo neste Mac. Gerar uma nova fala usa os créditos do ElevenLabs.</p>'+
      '<label>Chave de API'+(info.configured?' · opcional para trocar':'')+'<input name="key" type="password" autocomplete="new-password" spellcheck="false" placeholder="'+(info.configured?'Chave salva no Mac':'Cole sua chave do ElevenLabs')+'"></label>'+
      btn('voices-test','Verificar e listar vozes','m-stroke')+
      '<label>Voz<select disabled required name="voiceId"><option value="">Verifique a conexão</option></select></label>'+
      '<label class="m-auto"><input name="auto" type="checkbox" '+(info.auto?'checked':'')+'>Narrar cada nova VSL automaticamente</label>'+
      '<label class="m-auto"><input name="autoVideo" type="checkbox" '+((info.autoVideo??(info.auto!==false))?'checked':'')+'>Narrar novos vídeos animados do HyperFrames</label>'+
      '<small>Inclua “sem áudio” para pular a narração. O Vórtex só dubla vídeos existentes quando você pede e envia a transcrição com os tempos de fala.</small>'+
      '<div>'+(info.configured?btn('voices-off','Desconectar','m-stroke'):'')+'<button type="submit" class="m-stroke" disabled>Salvar voz</button></div></form>',back);
    const form=panel.querySelector('form'),select=form.elements.voiceId,input=form.elements.key;
    const test=form.querySelector('[data-act=voices-test]'),off=form.querySelector('[data-act=voices-off]'),save=form.querySelector('[type=submit]');
    const update=async(mode)=>{
      const value=input.value.trim();
      panel.querySelector('.m-err').textContent='';
      test.disabled=save.disabled=input.disabled=true;if(off)off.disabled=true;
      try{
        const data=await api('voice',{mode,revision:info.revision,key:mode==='disconnect'?'':value,
          auto:form.elements.auto.checked,autoVideo:form.elements.autoVideo.checked,voiceId:select.value});
        if(!form.isConnected||!dlg.open)return;
        if(mode!=='voices'){form.reset();await connections(mode==='save'?'Voz salva.':'ElevenLabs desconectado do Órbita.');return}
        const voices=data.voices.sort((a,b)=>Number(b.language==='pt-BR')-Number(a.language==='pt-BR')||a.name.localeCompare(b.name));
        select.innerHTML=opts(voices.map(v=>[v.id,v.name+(v.language?' · '+v.language:'')]));
        select.value=voices.some(v=>v.id===info.voiceId)?info.voiceId:data.preferred||voices[0]?.id||'';
        select.disabled=!voices.length;
        test.textContent='Conectado · Atualizar vozes';
      }catch(e){if(form.isConnected)error(e)}
      finally{test.disabled=input.disabled=false;save.disabled=select.disabled||!select.value;if(off)off.disabled=false}
    };
    input.oninput=()=>{select.disabled=save.disabled=true;test.textContent='Verificar e listar vozes'};
    test.onclick=()=>update('voices');
    if(off)off.onclick=()=>{if(off.dataset.confirm)update('disconnect');else{off.dataset.confirm='yes';off.textContent='Confirmar desconexão'}};
    form.onsubmit=e=>{e.preventDefault();if(!save.disabled)update('save')};
    if(info.configured)update('voices');
  }
  async function connections(notice=''){
    if(web){
      const saved=web.remembered(account.id);
      const linked=saved||web.paired(account.id);
      const canGrant=rememberedMac()&&settings.macAvailable===true;
      const accessInfo=account.localPair?'Entre no Órbita com seu e-mail para autorizar ações neste Mac.':
        !saved?'Conecte o Codex com a reconexão automática para autorizar ações neste Mac.':
        !settings.ready&&!canGrant?'Verifique a conexão com o Mac.':
        !canGrant?'Atualize o conector do Órbita no Mac e abra o painel no navegador principal.':
        settings.mac?'Ativo neste navegador. Peça uma ação no Automático ou escolha Meu Mac. Confira os passos antes de executar.':
        'O Mestre pode abrir apps, organizar arquivos e consultar o Mac. Você revisa cada pedido antes de executar.';
      modal('Conexões','<div class="m-doc m-settings">'+(notice?'<div role="status" class="m-ok">'+esc(notice)+'</div>':'')+'<h4>Codex neste Mac</h4><p>'+
        esc(saved?(settings.ready?'Reconexão automática ativada neste navegador.':'Aguardando o Codex neste Mac. A reconexão é automática.'):
          linked?'Conexão temporária de até 12 horas nesta aba.':web.instructions)+'</p>'+
        (linked?btn('m-reconnect','Verificar conexão','m-stroke'):'')+
        (!saved?btn('m-pair-web',linked?'Ativar reconexão automática':'Conectar Codex','m-stroke'):'')+
        (linked?btn('m-disconnect-web','Desconectar este navegador','m-stroke'):'')+
        '<h4>Meu Mac</h4><p>'+esc(accessInfo)+'</p>'+
        (canGrant?btn('m-mac-access',settings.mac?'Desativar Meu Mac':'Permitir Meu Mac',settings.mac?'m-stroke':'m-green'):'')+
        (saved&&!account.localPair&&web.libraryAccess?
          '<h4>Minerador</h4><p>Com a permissão ativa, o Minerador abre a Biblioteca da Meta em uma janela separada do Chrome ao pesquisar anúncios. Desmarque a opção no chat para manter a abertura automática desligada neste navegador.</p>'+
          btn('m-library',settings.metaLibrary?'Desativar a Biblioteca da Meta':'Permitir a Biblioteca da Meta','m-stroke'):'')+
        (editorAvailable?'<h4>Projetos CapCut</h4><p>'+esc(editor?(settings.mac?'Com Meu Mac, abra um projeto aprovado para montar as faixas no CapCut Desktop.':'Edição disponível neste navegador. Abra os projetos na barra lateral do chat.'):saved?'Confira se o conector do Mac está atualizado.':'Para editar seus vídeos, ative a reconexão automática neste navegador.')+'</p>':'')+
        '<h4>Painel local</h4><p>Entre com o e-mail da conta vinculada à Shopify para acompanhar as vendas em qualquer dispositivo. Gerencie Instagram e Facebook na seção Integrações.</p>'+btn('integrations','Abrir integrações','m-stroke')+
        '<a href="http://127.0.0.1:43817/" rel="noopener noreferrer" target="_blank">Abrir painel local ↗</a></div>');
      return;
    }
    const [status,voiceSettings]=await Promise.all([api('connections'),api('voice',{mode:'status'}).catch(()=>null)]);
    if(!alive)return;
    settings.meta={instagram:status.instagram.configured,facebook:status.facebook.configured};
    settings.store={shopify:status.shopify.configured,firebase:status.firebase.configured};
    if(status.shopify.mode!=='client_credentials')onShopify(null);
    modal('Conexões','<div class="m-doc m-settings">'+(notice?'<div role="status" class="m-ok">'+esc(notice)+'</div>':'')+
      '<h4>Codex neste Mac</h4><p>'+esc(settings.ready?'Cada conversa usa uma sessão própria do Codex.':settings.message||'Abra o Codex neste Mac.')+'</p>'+
      '<p>As conversas, notas e entregas ficam neste Mac. As notas relevantes podem acompanhar os pedidos enviados ao Codex.</p>'+
      btn('m-reconnect','Verificar conexão','m-stroke')+
      (voiceSettings?'<h4>Narração</h4><div class="m-pair"><b>ElevenLabs</b><span>'+
        (voiceSettings.configured?esc((voiceSettings.name||'Voz padrão').split(' - ')[0])+
          (voiceSettings.autoVideo?(voiceSettings.auto?' · Narra VSLs e animações':' · Narra animações'):
          voiceSettings.auto?' · Narra VSLs':' · Sob pedido'):'Pendente')+
        '</span>'+btn('voice-setup',voiceSettings.configured?'Gerenciar':'Configurar','m-stroke')+'</div>':'')+'<h4>Loja e redes sociais</h4>'+
      Object.entries(services).map(([s,[name]])=>'<div class="m-pair"><b>'+name+'</b><span>'+(status[s].external?'Gerenciada no Mac':status[s].configured?'Configurada':'Pendente')+'</span>'+
        (status[s].configured?btn('test','Testar','m-stroke','data-verify="'+s+'"'):'')+
        (status[s].external?'':btn('config',status[s].configured?'Gerenciar':'Configurar','m-stroke','data-service="'+s+'"'))+'</div><p class="m-verification" role="status" data-tested="'+s+'"></p>').join('')+
      (Object.values(status).filter(s=>s.configured).length>1?btn('verify-all','Testar todas as conexões','m-stroke'):'')+
      '<p>O teste consulta os serviços sem publicar. Para postar todos os dias, abra a Agenda e autorize uma rotina.</p></div>');
    const voiceButton=panel.querySelector('[data-act=voice-setup]');
    if(voiceButton)voiceButton.onclick=()=>configureVoice(voiceSettings);
    const tests=Array.from(panel.querySelectorAll('[data-verify]'));
    const all=panel.querySelector('[data-act=verify-all]');
    async function verify(b){
      if(b.disabled||!b.isConnected)return;
      const service=b.dataset.verify;
      const result=panel.querySelector('[data-tested="'+service+'"]');
      b.disabled=true;if(all)all.disabled=true;
      result.textContent='Verificando acesso…';result.classList.remove('m-warn');
      try{
        const data=await api('checkConnection',{service,revision:status[service].revision});
        result.textContent=data.message;result.classList.toggle('m-warn',!!data.warning);
      }
      catch(e){result.classList.add('m-warn');result.textContent=e.message}
      finally{b.disabled=false;if(all)all.disabled=tests.some(t=>t.disabled)}
    }
    for(const b of tests)b.onclick=()=>verify(b);
    if(all)all.onclick=()=>Promise.all(tests.map(verify));
    for(const b of panel.querySelectorAll('[data-service]'))b.onclick=()=>configure(b.dataset.service,status[b.dataset.service]);
  }
  async function shopify(){
    if(web)return connections();
    const {shopify:info}=await api('connections');
    if(alive)return info.external?connections():configure('shopify',info);
  }
  function configure(service,info,legacy=false){
    const [name,hint,fields]=services[service],back=()=>connections().catch(error);
    if(service==='shopify'&&!legacy){
      return window.OrbitaShopify.open({...helpers(),onShopify,info,back,reload:()=>shopify().catch(error),legacy:()=>configure(service,info,true),
        changed:next=>{
          if(!alive)return;
          onShopify(next.mode==='client_credentials'?{}:null);
          settings.store={...settings.store,shopify:next.configured};
          const section=document.querySelector('[data-shopify-shelf]');
          section?.replaceChildren();
          if(section)section.hidden=true;
          configure(service,next);
        }});
    }
    const mapping={id:'id',amount:'amount',refunded:'refunded',currency:'currency',status:'status',createdAt:'createdAt',paidAt:'paidAt',refundedAt:'refundedAt',unit:'cents',statuses:{paid:'paid',pending:'pending',cancelled:'cancelled',refunded:'refunded',partially_refunded:'partially_refunded'}};
    modal(name,'<form class="m-note m-config" autocomplete="off"><p>'+hint+'</p>'+
      fields.map(([key,label,h,secret],i)=>'<label>'+label+'<input name="'+key+'" type="'+(secret?'password':'text')+'" placeholder="'+esc(h||'')+'" autocomplete="'+(secret?'new-password':'off')+'" spellcheck="false" autocapitalize="none" '+(service!=='firebase'||!i?'required':'')+'></label>').join('')+
      (service==='firebase'?'<div class="m-mapping" hidden><label>Campos dos pedidos em JSON<textarea name="FIREBASE_ORDER_FIELDS" rows="9" spellcheck="false" disabled>'+esc(JSON.stringify(mapping,null,2))+'</textarea></label><p>Substitua os valores pelos nomes dos campos na sua loja. Use “cents” para centavos e “decimal” para valores em reais.</p></div>':'')+
      '<p>Esta configuração fica em um arquivo local com acesso restrito ao seu usuário do Mac. Os tokens não aparecem no histórico.</p>'+
      '<div class="m-config-actions">'+(info.configured?btn('unlink','Desconectar','m-stroke'):'')+'<button type="submit" class="m-green">Salvar configuração</button></div></form>',back);
    const form=panel.querySelector('form');
    if(service==='firebase'){
      const input=form.elements.FIREBASE_ORDERS_COLLECTION;
      input.oninput=()=>{form.querySelector('.m-mapping').hidden=form.elements.FIREBASE_ORDER_FIELDS.disabled=!input.value.trim()};
    }
    async function save(remove){
      const values=remove?{}:Object.fromEntries(new FormData(form));
      const all=form.querySelectorAll('button');all.forEach(b=>b.disabled=true);
      try{
        await api('configure',{service,values,remove,revision:info.revision});
        form.reset();if(dlg.open&&form.isConnected)await connections(remove?name+' desconectado.':'Configuração salva para '+name+'.');
      }catch(e){error(e)}finally{all.forEach(b=>b.disabled=false)}
    }
    form.onsubmit=e=>{e.preventDefault();save(false)};
    if(info.configured){
      const unlink=form.querySelector('[data-act=unlink]');
      unlink.onclick=()=>{if(unlink.dataset.confirm)save(true);else{unlink.dataset.confirm='1';unlink.textContent='Confirmar desconexão'}};
    }
  }
  function visit(target){
    switchView('chat');
    Promise.resolve().then(target).catch(error);
  }
  // The dialog lives under Chat. Return to the originating section on close.
  function manageConnection(view,target){
    visit(async()=>{
      await target();
      if(alive&&dlg.open)dlg.addEventListener('close',()=>{
        if(alive&&!dlg.open)switchView(view);
      },{once:true});
    });
  }
  const shelfHeaders=[];
  function installShelf(view){
    const header=document.querySelector('#view-'+view+' .view-head');
    const bar=document.createElement('div');bar.className='m-shelfbar';
    bar.innerHTML=(view==='instagram'?btn('plan',icon('calendar')+'Abrir agenda','btn ghost')+btn('weekly','Planejar a semana','btn ghost')+btn('routine','Criar rotina diária','btn ghost'):'')+
      (view==='catalog'?btn('shopify','Shopify','btn ghost'):'')+
      btn('setup',view==='instagram'?'Conectar redes sociais':'Conectar loja','btn ghost');
    bar.onclick=e=>{
      const action=e.target.closest('[data-act]')?.dataset.act;
      if(action==='plan')visit(()=>agenda());
      if(action==='weekly')visit(()=>prepare(examples[2][2],'Social Media'));
      if(action==='routine')visit(async()=>{await open();prepare(routineExample,'Automático')});
      if(action==='shopify'){if(web)switchView('integrations');else manageConnection(view,shopify)}
      if(action==='setup')switchView('integrations');
    };
    header.after(bar);shelfHeaders.push(bar);
    if(view==='catalog'){
      const section=document.createElement('section');
      section.dataset.shopifyShelf='';section.hidden=true;
      bar.after(section);shelfHeaders.push(section);
    }
  }
  installShelf('catalog');installShelf('instagram');
  const seqShelf={catalog:0,instagram:0};
  async function library(view){
    const seq=++seqShelf[view],social=view==='instagram';
    if(!social&&!web){
      const section=document.querySelector('[data-shopify-shelf]');
      if(section)window.OrbitaShopify.shelf({...helpers(),onShopify,section,current:()=>alive&&seqShelf[view]===seq,manage:()=>manageConnection(view,shopify)});
    }
    const shelf=document.getElementById(social?'instagram-drafts':'store-sections');
    try{
      const result=await api('library');
      if(!alive||seq!==seqShelf[view])return;
      const items=result.items.filter(item=>item.section===view).slice(0,12);
      shelf.innerHTML=items.map((x,i)=>btn('work',(x.image?'<img loading="lazy" alt="">':'')+
          '<span><small>'+esc(x.agent)+' · '+esc(new Date(x.at).toLocaleDateString('pt-BR'))+'</small>'+
          '<strong>'+esc(x.title)+'</strong><span>'+esc(x.description)+'</span><b>'+(x.calendar?'Revisar calendário':'Ver no chat')+' ↗</b></span>','m-work','data-index="'+i+'"')).join('')||
        '<div class="empty-state"><p class="empty">'+(social?'Os posts e calendários da equipe ficam aqui.':'Os banners e as seções da sua loja ficam aqui.')+'</p>'+
        btn('make',social?'Criar um post':'Criar um banner','btn ghost')+'</div>';
      shelf.querySelector('[data-act=make]')?.addEventListener('click',()=>visit(()=>prepare(social?'Crie uma arte para o Instagram da minha loja.':examples[0][2],'Design')));
      shelf.querySelectorAll('.m-work').forEach((b,i)=>{
        const x=items[i];
        if(x.image){const img=b.querySelector('img');photo(x.image).then(src=>{img.src=src}).catch(()=>img.remove())}
        b.onclick=()=>visit(async()=>x.calendar?agenda(await api('run',{id:x.id})):open(x.chat,x.id));
      });
    }catch(e){if(alive)shelf.textContent='Não foi possível consultar as entregas. Abra o painel neste Mac e tente novamente.'}
  }
  async function click(ev){
    const b=ev.target.closest('[data-act]');if(!b)return;
    if(b.closest('.m-panel')&&!b.dataset.act.startsWith('m-'))return;
    const r=runs.find(x=>'r-'+x.id===b.closest('article')?.id);
    const t=r?.tasks[b.closest('.m-actions,.m-offers')?.dataset.i],pic=b.closest('figure')?.dataset.id;
    switch(b.dataset.act){
      case 'nav':root.classList.toggle(matchMedia('(max-width: 800px)').matches?'m-open':'m-hide');return;
      case 'new':return open();
      case 'open':return open(b.dataset.id);
      case 'add':file.click();return;
      case 'teamVoice':{
        stopDialogue();cancelDictation();hush();hideNav();switchView('office');
        document.querySelector('#view-office [data-o=quickcall]')?.click();return;
      }
      case 'voiceMeet':return toggleDialogue();
      case 'dictate':return startDictation();
      case 'voiceSend':return finishDictation(true);
      case 'dictateDone':return finishDictation();
      case 'dictateCancel':cancelDictation();mic.focus();return;
      case 'send':return send();
      case 'ugc-swap':if(r)return window.OrbitaPersonagem.open(helpers(),r.message);return;
      case 'show-offers':offers.select(Number(b.dataset.stores)?'lojas':'todos',r?.message,t?.offerIds);switchView('minerador');return;
      case 'stop':if(r){b.disabled=true;try{update(await api('cancel',{id:r.id}))}finally{b.disabled=false}}return;
      case 'retry':return send(r);
      case 'search-meta':if(t?.kind==='mining')return send(r,true);return;
      case 'example':return prepare(examples[b.dataset.i][2],'Automático');
      case 'search':case 'brain':return brain();
      case 'learn':return learning();
      case 'mac-menu':return macUI.menu();
      case 'mac-refresh':{
        if(b.disabled)return;
        b.disabled=true;
        try{await refreshMacCards()}finally{b.disabled=false}
        return;
      }
      case 'capcut-list':return editor?.list();
      case 'capcut-detach':editing=null;return controls();
      case 'capcut-rewrite':return editor?.rewrite(r?.tasks[b.closest('[data-stage]')?.dataset.stage]?.capcut);
      case 'capcut-get':case 'capcut-watch':case 'capcut-save':case 'capcut-share':
        return editor?.show(r?.tasks[b.closest('[data-stage]')?.dataset.stage]?.capcut?.id,null,'',
          {'capcut-watch':'play','capcut-save':'download','capcut-share':'share'}[b.dataset.act]);
      case 'mac-yes':return decideMac(r,true);
      case 'mac-no':return decideMac(r,false);
      case 'feedback':return learning({id:r.id,agent:t.agent});
      case 'calendar':return agenda(r);
      case 'quiz-save':return interactiveAction(r,b.closest('[data-quiz]'),true);
      case 'agenda':return agenda();
      case 'close':return close();
      case 'cuts-open':case 'cuts-save':{
        const vi=Number(b.closest('[data-stage]').dataset.stage);
        const cuts=r?.tasks[vi]?.cuts;
        if(!cuts?.remove?.length&&!cuts?.words?.length)return;
        const dub=dubFor(r,vi);
        if(dub&&!localVideo)return error(new Error('Abra a edição com dublagem no painel local do Mac.'));
        if(b.dataset.act==='cuts-save')return download('vortex-cortes.json',URL.createObjectURL(new Blob([JSON.stringify({unidade:'segundos',remove:cuts.remove,savedSeconds:cuts.savedSeconds,endOfSpeech:cuts.endOfSpeech},null,2)],{type:'application/json'})));
        return window.OrbitaVortex.open({words:cuts.words,localId:localVideo,pace:cuts.pace,remove:cuts.fast||cuts.remove,
          ...(dub?{dub:r.id,voiceName:dub.voice?.name}:{}),endOfSpeech:cuts.endOfSpeech,modal,download,error});
      }
      case 'motion-open':case 'motion-save':case 'motion-share':{
        const task=Number(b.closest('[data-stage]').dataset.stage);
        if(!r?.tasks[task]?.motion||b.disabled)return;
        b.disabled=true;
        try{
          const {src}=await api('attachment',{id:r.id,task,motion:true});
          if(!alive||!b.isConnected)return;
          if(b.dataset.act==='motion-save')return download('orbita-'+r.id.slice(0,8)+'.mp4',src);
          if(b.dataset.act==='motion-share'){
            if(!/^data:video\/mp4;base64,/i.test(src))throw Error('Confira a exportação da animação.');
            const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
            const file=new File([bytes],'orbita-'+r.id.slice(0,8)+'.mp4',{type:'video/mp4'});
            const url=URL.createObjectURL(file);
            modal('HyperFrames','<div class="cc"><div class="cc-share"></div></div>');
            const box=panel.querySelector('.cc-share');
            dlg.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
            return window.OrbitaCapCut.sharePanel({box,file,url,active:()=>alive&&box.isConnected&&dlg.open});
          }
          const film=r.tasks[task].motion;
          modal('Vídeo · HyperFrames','<video playsinline controls style="background:#101113;width:100%;max-height:54vh;display:block;border-radius:10px"></video>'+
            '<div class="m-scenes" aria-label="Cenas do vídeo">'+film.scenes.map((scene,i)=>
              '<button type="button" data-scene="'+i+'" title="'+esc(scene.title)+'"><small>'+Number(scene.start.toFixed(2)).toLocaleString('pt-BR')+' s</small><span>'+esc(scene.title)+'</span></button>').join('')+'</div>');
          const movie=panel.querySelector('video'),scenes=panel.querySelectorAll('[data-scene]');
          movie.src=src;
          scenes.forEach((button,i)=>button.onclick=()=>{movie.currentTime=film.scenes[i].start+1/30});
          const indicate=()=>{
            const active=film.scenes.findLastIndex(scene=>scene.start<=movie.currentTime+.001);
            scenes.forEach((button,i)=>button.setAttribute('aria-current',String(i===active)));
          };
          movie.addEventListener('timeupdate',indicate);indicate();
        }finally{b.disabled=false}
        return;
      }
      case 'page-open':case 'page-save':{
        if(!r||b.disabled)return;
        const task=r.tasks[Number(b.closest('[data-stage]').dataset.stage)];
        const reviewed=reviewedPage(web,r,task);
        const source=!reviewed&&generatedPage(task);
        if(!reviewed&&!source)return;
        b.disabled=true;
        try{
          const html=reviewed?(await api('pagePreview',{id:r.id})).html:await staticPage(source,task.images,photo);
          if(!alive||chat!==r.chat||!b.isConnected)return;
          const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
          if(b.dataset.act==='page-save')return download('pagina-de-vendas.html',url);
          modal('Prévia privada','<iframe title="Página de vendas" class="m-page-frame" sandbox="'+(reviewed?'allow-scripts allow-modals':'')+'" referrerpolicy="no-referrer"></iframe>');
          dlg.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
          panel.querySelector('.m-page-frame').src=url;
        }finally{b.disabled=false}
        return;
      }
      case 'zoom':modal('Imagem de Design','<img class="m-full" alt="Prévia da imagem">');$('.m-full').src=await photo(pic);return;
      case 'download':{const url=await photo(pic);return download('orbita-'+pic.slice(0,8)+'.'+url.split(';')[0].split('/')[1],url);}
      case 'copy':await navigator.clipboard.writeText(t.text);b.textContent='Copiado';setTimeout(()=>{b.innerHTML=icon('copy')},1500);return;
      case 'export':return download('orbita-'+t.agent+'.md',URL.createObjectURL(new Blob([t.text],{type:'text/markdown'})));
      case 'remember':
        modal('Guardar no Cérebro','<form class="m-note"><label>Título<input name="title" maxlength="160" required value="'+esc(r.message.slice(0,130))+'"></label><label>Nota<textarea name="text" maxlength="12000" required rows="8">'+esc(t.text)+'</textarea></label><button class="m-green">Guardar nota</button></form>');
        $('.m-note').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;form.querySelector('button').disabled=true;
          try{await api('note',Object.fromEntries(new FormData(form)));if(form.isConnected)brain()}catch(err){error(err)}finally{form.querySelector('button').disabled=false}};
        return;
      case 'integrations':close();switchView('integrations');return;
      case 'connection':case 'mac-settings':return connections();
      case 'm-mac-access':{
        if(!rememberedMac()||!settings.macAvailable||b.disabled)return;
        b.disabled=true;
        const enable=!settings.mac;
        b.textContent=enable?'Confirme na janela do Mac…':'Desativando…';
        try{
          const granted=await web.macAccess(account.id,enable);
          if(!alive)return;
          macAccessChanged(granted);
          if(b.isConnected&&dlg.open)await connections(granted?'Meu Mac ativado.':'Meu Mac desativado neste navegador.');
          await refreshMacCards();
        }finally{
          b.disabled=false;
          b.textContent=settings.mac?'Desativar Meu Mac':'Permitir Meu Mac';
        }
        return;
      }
      case 'm-library':{
        if(!web?.libraryAccess||b.disabled)return;
        b.disabled=true;
        try{
          const enabled=await web.libraryAccess(account.id,!settings.metaLibrary);
          if(!alive)return;
          settings.metaLibrary=enabled;
          syncLibrary();
          size();
          if(b.isConnected&&dlg.open)await connections();
        }finally{b.disabled=false}
        return;
      }
      case 'm-disconnect-web':
        if(!web)return;
        b.disabled=true;
        try{
          await web.logout(webId);
          location.reload();
        }finally{b.disabled=false}
        return;
      case 'm-pair-web':case 'pair-web':{
        if(!web)return;
        if(dlg.open)close();
        tell('Confirme a conexão na janela do Mac.');
        b.disabled=true;
        try {
          await web.pair(account.localPair?null:account.id);
          if(!alive)return;
          tell('');await connect();
        }finally{b.disabled=false}
        return;
      }
      case 'm-reconnect':close();tell('');return connect();
    }
  }
  root.addEventListener('click',e=>click(e).catch(error));
  area.oninput=size;
  area.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();send().catch(error)}};
  area.onpaste=e=>{if(e.clipboardData.files.length){e.preventDefault();upload.addFiles(e.clipboardData.files)}};
  root.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()};
  root.ondrop=e=>{if(e.dataTransfer.files.length){e.preventDefault();if(!dlg.open)upload.addFiles(e.dataTransfer.files)}};
  document.addEventListener('keydown',e=>{
    if(!root.offsetWidth||dlg.open)return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();brain()}
    if(e.key==='Escape'){
      if(recording){cancelDictation();mic.focus()}
      else hideNav();
    }
  },{signal:abort.signal});
  const view=root.parentElement;
  let lastWidth=0;
  const composerSize=new ResizeObserver(([entry])=>{
    const width=entry.contentRect.width;
    if(width&&width!==lastWidth&&alive)size();
    lastWidth=width;
  });
  composerSize.observe($('.m-box'));
  const leaveChat=new MutationObserver(()=>{if(view.hidden)cancelDictation()});
  leaveChat.observe(view,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&recording&&!recording.finishing){
      cancelDictation();tell('Gravação cancelada ao sair da aba.');
    }
  },{signal:abort.signal});
  window.addEventListener('pagehide',cancelDictation,{signal:abort.signal});
  abort.signal.addEventListener('abort',()=>{composerSize.disconnect();leaveChat.disconnect();cancelDictation()},{once:true});
  abort.signal.addEventListener('abort',()=>{clearTimeout(reviewExpiry);clearTimeout(retryTimer)},{once:true});
  if(web){
    window.addEventListener('orbita-codex-revoked',disconnected,{signal:abort.signal});
    window.addEventListener('orbita-mac-changed',async()=>{
      if(!rememberedMac())return;
      try{
        const next=await api('status');
        if(!alive||!rememberedMac())return;
        macAccessChanged(next.mac===true);
        if(dlg.open&&panel.querySelector('[data-act=m-mac-access]'))await connections();
        await refreshMacCards();
      }catch(e){error(e)}
    },{signal:abort.signal});
    window.addEventListener('online',retryConnection,{signal:abort.signal});
  }
  window.addEventListener('focus',()=>{if(settings.ready&&!pending){refresh().catch(error);checkReviews().catch(error)}},{signal:abort.signal});
  const offers=window.OrbitaOffers.mount({
    root:document.getElementById('view-minerador'),accountId:account.id,api,signal:abort.signal,libraryPreference:libraryToggle,
    openChat:async (chat,id)=>{switchView('chat');await open(chat,id)},
    remodel:async (id,title)=>{
      if(!/^[1-9]\d{0,39}$/.test(id))throw Error('Não encontrei o identificador desta oferta.');
      if(pending||reading||upload.busy())throw Error('Aguarde o carregamento do chat antes de remodelar a oferta.');
      if(!settings.agents?.includes('Remodelador de Ofertas'))throw Error('Conecte o chat ao serviço atualizado do Órbita neste Mac.');
      // Use apenas o ID como referência. O título do anúncio não deve virar uma instrução.
      await open();
      switchView('chat');
      prepare('Remodele a oferta minerada (ID '+id+') para a nossa marca.','Automático');
      const name=title.replace(/\s+/g,' ').trim();
      tell('Referência do Minerador · '+(name.length>72?name.slice(0,71)+'…':name));
    },
    research:async (text,openLibrary)=>{
      if(pending||reading)throw Error('Aguarde o pedido em andamento antes de iniciar a pesquisa.');
      if(upload.busy())throw Error('Aguarde o carregamento do anexo no chat antes de iniciar a pesquisa.');
      if(!settings.ready||!model.value||!effort.value)throw Error('Conecte o Codex no chat antes de começar a pesquisa.');
      await open();
      if(libraryRequest('Pesquisa de produto',text,[]))chooseLibrary(openLibrary);
      switchView('chat');prepare(text,'Pesquisa de produto');
      await send().catch(error);
    }
  });
  let started=false;
  function start(){
    if(started)return;
    started=true;
    connect().catch(error);
  }
  controls();
  if(!deferConnection)start();
  function manageService(service){
    manageConnection('integrations',async()=>{
      if(service==='codex'||web)return connections();
      if(service==='shopify')return shopify();
      if(service==='voice')return configureVoice(await api('voice',{mode:'status'}));
      const info=(await api('connections'))[service];
      if(info&&!info.external)configure(service,info);
      else await connections();
    });
  }
  function socialStatus(info){
    if(!web)settings.meta={instagram:info.instagram.configured,facebook:info.facebook.configured};
  }
  function quickEffort(){
    const levels=settings.models?.find(m=>m.id===model.value)?.efforts||[];
    return ['low','minimal','medium'].find(v=>levels.includes(v))||effort.value;
  }
  function chatRequest(room,role,message,files,retry,previous){
    const ctx=context();
    const body={id:uid(),chat:room,agent:role,message,files,retry:retry?.id,liveVoice:false,
      model:model.value,effort:effort.value,context:{brand:ctx.brand,products:(ctx.products||[]).slice(0,250).map(p=>Object.fromEntries(Object.entries(p).filter(([k,v])=>!/(photo|src|dataUrl|thumb)/i.test(k)&&typeof v!=='object'&&String(v).length<2000)))}};
    // undefined uses the active chat history. Meetings always supply their
    // own previous search or null so unrelated chats never authorize a query.
    if(web)body.openLibrary=libraryToggle.checked&&(!retry||retry.openLibrary===true)&&settings.metaLibrary===true&&
      libraryRequest(role,message,retry?.files||files,true,previous);
    else if(!libraryToggle.checked||retry?.openLibrary===false||window.OrbitaOffers.skipLibrary(message))body.openLibrary=false;
    return body;
  }
  async function deliver(room,message,notify,previous=null,progress=null,role='Automático',files=[]){
    if(!alive||!settings.ready||!model.value||!effort.value)throw Error('Conecte o chat para criar a entrega.');
    const denied=message=>Object.assign(Error(message),{delivery:true});
    if(role==='Meu Mac'){
      if(settings.mac!==true)throw denied('Ative Meu Mac em Conexões para revisar e executar este pedido no Mac.');
    }else if(role!=='Automático'&&!settings.agents?.includes(role)){
      throw denied('Esse especialista está indisponível neste Mac. Confira a conexão do Órbita.');
    }
    const explicitMeta=/^Minerador, pesquise na Biblioteca de Anúncios da Meta\. Pedido:/i.test(message)&&!window.OrbitaOffers.skipLibrary(message);
    if(explicitMeta&&web&&settings.metaLibrary!==true){
      throw denied('Em Conexões, selecione “Permitir a Biblioteca da Meta” neste Mac. Depois repita o pedido na reunião.');
    }
    if(explicitMeta&&!libraryToggle.checked){
      throw denied('A abertura da Biblioteca da Meta está desmarcada no chat. Ative a opção para pesquisar no Chrome.');
    }
    const continuation=previous?.chat===room?previous:null;
    const body=chatRequest(room,role,message,files,null,continuation);
    upload.checkPayload?.(body);
    let r;
    try{r=await api('send',body,undefined,true)}
    catch(e){
      if(e.status===403&&/Meu Mac|Biblioteca da Meta|editar vídeos|ElevenLabs/i.test(e.message))e.delivery=true;
      if(!alive||!retryRead(e))throw e;
      // An interrupted POST may already have been accepted. Read by the
      // original id instead of issuing a second command or retrying a charge.
      r=await api('run',{id:body.id}).catch(()=>null);
      if(r?.id!==body.id||r.chat!==room)throw e;
    }
    if(!alive)throw Error('Sessão encerrada.');
    checkReviews().catch(error);
    meetingTasks.set(r.id,{notify,progress,assigned:new Set()});
    meetingProgress(r);
    track(r);
    refresh().catch(error);
    if(r.state!=='running')finishWatch(r);
    return r.id;
  }
  async function round(room,role,message,signal,preview,quick){
    if(!alive||!settings.ready||!model.value||!effort.value)throw Error('Conecte o serviço no chat e tente novamente.');
    if(!role||message.length>11000)throw Error('Confira o especialista e o tamanho do texto antes de continuar.');
    signal?.throwIfAborted();
    const body={id:uid(),chat:room,officeRound:true,liveVoice:!!preview,...quick,agent:role,message,files:[],model:model.value,effort:preview?quickEffort():effort.value,openLibrary:false,context:{brand:context().brand,products:[]}};
    // A connection drop can happen after the Mac accepts the message. Recover
    // its original ID so a second send never creates another spoken turn.
    let r;
    try{r=await api('send',body,undefined,true)}
    catch(e){
      if(!alive)throw e;
      if(signal?.aborted){
        await api('cancel',{id:body.id}).catch(()=>{});
        throw signal.reason;
      }
      if(!retryRead(e))throw e;
      r=await api('run',{id:body.id},signal).catch(()=>null);
      if(r?.id!==body.id||r.chat!==room)throw e;
    }
    const until=Date.now()+600000;
    let misses=0;
    try{
      while(alive&&r.state==='running'){
        signal?.throwIfAborted();
        if(!preview&&!misses)reportActivity(r);
        if(Date.now()>until)throw Error('O agente excedeu dez minutos. Confira o chat.');
        await new Promise(resolve=>setTimeout(resolve,misses?250*misses:preview?38:350));
        signal?.throwIfAborted();
        if(!alive)throw Error('Sessão encerrada');
        try{
          r=await api('run',{id:r.id},signal);
          misses=0;
        }catch(e){
          if(!signal?.aborted&&retryRead(e)&&++misses<=3)continue;
          throw e;
        }
        signal?.throwIfAborted();
        if(preview&&r.state==='running'&&r.tasks[0]?.text)preview(r.tasks[0].text);
      }
    }catch(e){
      // Only cancel our own interrupted discussion turn. Deliveries have their own lifecycle.
      if(alive&&r.state==='running'&&(signal?.aborted||Date.now()>until))await api('cancel',{id:r.id}).catch(()=>{});
      throw e;
    }
    if(!alive)throw Error('Sessão encerrada');
    if(preview)setTimeout(()=>{if(alive){reportActivity(r);refresh().catch(error)}},0);
    else {reportActivity(r);refresh().catch(error)}
    if(preview&&r.state==='done'&&r.tasks[0]?.skipVoice)return '';
    const result=r.tasks.find(t=>t.agent===role&&t.state==='done')?.text;
    if(r.state!=='done'||!result?.trim())throw Error('A etapa não entregou texto. Confira a conversa.');
    return result;
  }
  return {deliver,round,canContinueMining,deliveryStatus,speech:(op,b,signal)=>api(op,op==='conference'&&b.prepare?{...b,model:model.value,effort:quickEffort()}:b,signal),pick(role){if(!area.value.trim()&&!upload.snapshot().length)prepare("",role)},start,prepare,library,offers,manageService,socialStatus,openTask:(chat,id)=>open(chat,id).catch(error),learning:()=>learning().catch(error),connections:()=>connections().catch(error),destroy(){shelfHeaders.forEach(el=>el.remove());alive=false;abort.abort();dlg.close();root.remove();old.hidden=false;images.clear();drafts.clear()}};
}
window.OrbitaDesk={mount};
})();
