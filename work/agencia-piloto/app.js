const mountOrbitaWorkspace = account => {
  'use strict';

  const byId = id => document.getElementById(id);
  const $ = selector => document.querySelector(selector);
  const views = { office:'Escritório', chat:'Chat da agência', catalog:'Loja e catálogo', brand:'Marca', instagram:'Instagram', agents:'Agentes', sales:'Vendas' };
  const agents = {
    'Orquestrador': ['violet','Coordena os pedidos e distribui tarefas.'],
    'Pesquisa': ['blue','Busca referências no catálogo do projeto.'],
    'Marca': ['pink','Aplica o contexto de marca às entregas.'],
    'Copy': ['orange','Prepara chamadas, descrições e legendas.'],
    'Design': ['mint','Define a direção de arte, cria e edita imagens e compõe as peças da loja.'],
    'Social Media': ['pink','Adapta a entrega ao perfil do Instagram.'],
    'Revisor': ['blue','Examina as imagens entregues e confere o conteúdo e os dados de produto nas peças da loja.'],
    'Oráculo': ['orange','Pesquisa referências públicas e entrega as fontes consultadas.']
  };
  const agentActions = {
    'Orquestrador':['Preparar pedido','Crie uma seção para a loja e um carrossel para o Instagram.'],
    'Pesquisa':['Consultar catálogo','Quais produtos estão disponíveis no catálogo?'],
    'Marca':['Aplicar a marca','Prepare a bio do Instagram com o tom de voz da marca.'],
    'Copy':['Pedir texto','Escreva uma página de produto para a loja.'],
    'Design':['Pedir composição','Crie uma seção para a vitrine da loja. Use a foto anexada como capa, se houver.'],
    'Social Media':['Preparar carrossel','Monte um carrossel para o Instagram com os produtos da coleção.'],
    'Revisor':['Ver entregas',''],
    'Oráculo':['Pesquisar com o Oráculo','Oráculo, pesquise na web ']
  };
  // Keep the original project IDs in the interactive map and old histories.
  const studioMode=account?.device===true;
  const salesEnabled=studioMode||account?.salesAccess===true;
  let desk=null,deskRun=null,deskRecent=null,shopifyCatalog=null;
  const visitedRuns=new Map();
  const roleMap={'Mestre':'Orquestrador','Revisão':'Revisor','Pesquisa de produto':'Pesquisa'};
  const roleTitle=name=>studioMode?(Object.keys(roleMap).find(k=>roleMap[k]===name)||name):name;
  const offersNavigation=document.querySelector('#main-nav [data-view="minerador"]');
  const integrationNav=byId('main-nav').querySelector('[data-view="integrations"]');
  let integrations;
  integrationNav.hidden=!studioMode;
  if(studioMode)views.integrations='Integrações';
  offersNavigation.hidden=!studioMode;
  if(studioMode){
    views.minerador='Minerador';
    const extra={
      'Funil':['Planeja a jornada de venda, escreve os textos e simula o resultado com os valores que você informar.','Monte um funil de vendas com quiz de estilo, VSL e oferta complementar para minha loja de roupas.'],
      'Voz':['Narra textos e apresentações com o ElevenLabs. Entrega MP3 por perfil e sincroniza as legendas da VSL.','Narre este texto: '],
      'VSL':['Cria um roteiro para cada resultado do quiz. Compare as versões e veja por que cada uma foi escolhida.','Crie uma VSL de quiz com uma pergunta e três perfis para a coleção de linho.'],
      'Quiz':['Cria quizzes interativos de recomendação ou conhecimento com resultados personalizados.','Crie um quiz de estilo com 5 perguntas e 3 perfis para minha loja de roupas.'],
      'Otimizador':['Aprende com suas correções e pesquisa melhorias para cada especialista.','Abra as preferências da equipe.'],
      'Produto e oferta':['Estuda preço, margem e condições para testar o produto.','Calcule minha margem por venda.'],
      'Remodelador de Ofertas':['Cria uma oferta original a partir de uma referência do Minerador. Propõe um novo nome, uma promessa, bônus e preço para testar.','Remodele para a nossa marca a oferta '],
      'Vídeo UGC':['Escreve roteiros e orienta a gravação de vídeos para redes sociais.','Crie um roteiro de 15 segundos para demonstrar meu produto.'],
      'Página de vendas':['Organiza a oferta, os textos e a estrutura da página.','Prepare uma página de vendas para '],
      'Temas Shopify':['Desenvolve seções editáveis em Liquid para avaliar na loja.','Crie uma seção Shopify em Liquid para '],
      'Desenvolvimento':['Planeja e escreve código para integrações da loja.','Ajude a desenvolver '],
      'Desempenho':['Analisa vendas, clientes e pedidos com base nos dados disponíveis.','Quanto entrou em pagamentos hoje?'],
      'UI/UX Pro Max':['Revisa telas e sugere cores, fontes e ajustes de navegação para celular e computador.','Revise a experiência de compra da minha loja. Confira a navegação, a legibilidade e o contraste no celular e no computador.'],
      'AIOX':['Organiza um projeto em etapas, define critérios de aceite e planeja os testes.','Planeje uma melhoria no checkout da loja. Separe as etapas, os critérios de aceite e os testes.'],
      'Vórtex':['Planeja a edição do vídeo. Com uma transcrição em JSON e os tempos de cada palavra, sugere onde cortar pausas.','Monte um plano de edição para um Reel com base na transcrição anexada. Indique os cortes de pausas e onde inserir imagens de apoio.'],
      'HyperFrames':['Cria vídeos em MP4 com títulos e frases animadas.','Crie uma animação de texto em MP4 vertical para a nova coleção. Use as frases “Nova coleção”, “Linho natural” e “Conheça as peças”.']
    };
    if(!window.OrbitaWeb)extra.CapCut=['Editor profissional de vídeos especializado em anúncios, cortes, legendas, efeitos, animações, narrações e montagem diretamente no CapCut Desktop.','Prepare uma edição no CapCut para um anúncio de 20 segundos em 9:16. Vou adicionar os materiais no projeto.'];
    for(const [name,[about,proposal]] of Object.entries(extra)){
      agents[name]=['mint',about];agentActions[name]=['Pedir pelo chat',proposal];
    }
    agentActions.Funil[0]='Montar funil';
    agentActions['Remodelador de Ofertas'][0]='Remodelar oferta';
    agentActions.Voz[0]='Criar narração';
    agentActions.VSL[0]='Criar apresentação';
    agentActions['UI/UX Pro Max'][0]='Revisar interface';
    agentActions.AIOX[0]='Planejar projeto';
    agentActions['Vórtex'][0]='Planejar edição';
    agentActions.HyperFrames[0]='Criar animação';
    if(agentActions.CapCut)agentActions.CapCut[0]='Planejar edição no chat';
    agentActions.Pesquisa=['Minerar ofertas','Minerador, pesquise anúncios de roupas de linho no Brasil e cite as fontes.'];
    agentActions.Quiz[0]='Criar um quiz';
    agentActions.Otimizador=['Ver melhorias','Ver melhorias'];
    agentActions.Orquestrador=['Conversar com o Mestre','Ajude a planejar minha próxima campanha.'];
    agentActions.Design=['Criar banner','Crie um banner editorial para '];
    agentActions.Copy=['Escrever legenda','Escreva uma legenda para '];
    agents.Copy[1]='Escreve chamadas, descrições e legendas. No chat, escolha um método de escrita ou deixe o Copy decidir.';
    agentActions.Revisor=['Revisar um trabalho','Revise este material e aponte o que precisa melhorar.'];
    agents['Social Media'][1]='Planeja conteúdo para Instagram e Facebook e organiza o calendário editorial.';
    agents.Pesquisa[1]='Consulta o catálogo e pesquisa ofertas. O Minerador também compara anúncios de arquivos CSV ou JSON.';
    agentActions['Social Media']=['Criar calendário','Prepare três posts por dia durante uma semana para Instagram e Facebook.'];
  }
  const photo = $('.brief-photo img').src;
  const productMedia = /* PRODUCT_MEDIA */{};
  const seed = {
    brand: {name:'Casa Senda',tagline:'Cerâmica artesanal para rituais de todos os dias.',tone:'Acolhedor, direto e sensorial',color:'#c3835b',url:'',platform:'',handle:'@casasenda'},
    products: [
      {id:'caneca-brisa',name:'Caneca Brisa',description:'Caneca de cerâmica com esmalte verde sálvia.',collection:'Mesa Natural',price:79.90,stock:22},
      {id:'prato-duna',name:'Prato Duna',description:'Prato artesanal em cerâmica de tom areia.',collection:'Mesa Natural',price:98,stock:12},
      {id:'vaso-terra',name:'Vaso Terra',description:'Vaso de cerâmica terracota com textura fosca.',collection:'Mesa Natural',price:149,stock:0}
    ]
  };
  const blankBrand = Object.fromEntries(Object.keys(seed.brand).map(key => [key,'']));
  const fresh = { ...(account ? {brand:{...blankBrand},products:[],workspaceVersion:2} : seed),
    imported:false, messages:[], drafts:[], runs:[] };
  function isOriginalCatalog(products) {
    return products.length === seed.products.length && seed.products.every(original => products.some(product =>
      product && original.id === product.id && Object.keys(product).length === Object.keys(original).length &&
      Object.entries(original).every(([key,value]) => product[key] === value)));
  }
  function migrateAccountWorkspace(saved) {
    if (saved.workspaceVersion >= 2) return saved;
    if (!saved.imported && !saved.importedAt && isOriginalCatalog(saved.products)) saved.products = [];
    const signature = ['name','handle','tagline'].filter(field => saved.brand[field] === seed.brand[field]);
    if (signature.length >= 2) {
      for (const [field,value] of Object.entries(seed.brand)) {
        if (saved.brand[field] === value) saved.brand[field] = '';
      }
    }
    saved.brand = {...blankBrand,...saved.brand};
    saved.workspaceVersion = 2;
    return saved;
  }
  const legacyKey = 'orbita-estudio-v1';
  const key = account ? legacyKey+':'+account.id : legacyKey;
  const AgencyAssets = window.AgencyAssets.forAccount(account?.id);
  function readSaved(storageKey = key, normalize = true) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.brand && ['products','drafts','messages','runs'].every(field => Array.isArray(saved[field]))) {
        return account && storageKey === key && normalize ? migrateAccountWorkspace(saved) : saved;
      }
    } catch {}
    return null;
  }
  const previouslySaved = readSaved(key,false);
  const migrationNeeded = account && previouslySaved && !(previouslySaved.workspaceVersion >= 2);
  let state = previouslySaved && account ? migrateAccountWorkspace(previouslySaved) : previouslySaved || fresh;
  let launching = false;
  let currentView = 'sales';
  let context = null;
  let openDraft = null;
  let previewOrigin = null;
  let slideIndex = 0;
  let focusedAgent = 'Orquestrador';
  let followedRun = null;
  let agentReturnSource = 'constellation';
  let activeRun = null;
  let controller = null;
  const text = str => String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  const priceLabel = product => Number.isFinite(product.price) ? money.format(product.price) : 'Preço indisponível';
  const stockLabel = product => Number.isInteger(product.stock)
    ? product.stock === 0 ? 'Esgotado' : product.stock + ' em estoque'
    : 'Estoque indisponível';
  const ids = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const newest = () => state.drafts.filter(draft => !state.drafts.some(item => item.previous === draft.id));
  const lookup = id => state.drafts.find(draft => draft.id === id);
  const activityKey = id => key+'-activity-'+id;
  function sharedRun() {
    const pending = state.pendingRuns?.at(-1);
    if (!pending) return null;
    try { return {...pending,...JSON.parse(localStorage.getItem(activityKey(pending.id)))}; } catch { return pending; }
  }
  const time = value => new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const textURL = value => {
    try {
      const address = new URL(value);
      return /^(https?):$/.test(address.protocol) && !address.username && !address.password ? address.href : '';
    } catch { return ''; }
  };
  function feedback(id, message, error = false) {
    const status = byId(id);
    status.classList.toggle('error',error);
    status.textContent = message;
  }

  const editorKey = key+'-editor';
  const filesKey = editorKey+'-files';
  const chatAgent = byId('chat-agent');
  if (chatAgent) chatAgent.closest('label').hidden = !StudioCodex.cloud;
  let restoringFiles = false;
  const uploader = AgencyFiles.mount({input:byId('chat-files'),list:byId('chat-attachments'),status:byId('attachment-status'),trigger:byId('attach-file'),
    onChange:files => {
      byId('send').disabled = Boolean(activeRun) || restoringFiles || uploader.busy();
      if (!restoringFiles) rememberFiles(files);
    }});
  function rememberEditor() {
    const request=byId('chat-input').value;
    const agent=chatAgent?.value || '';
    try {
      if (request || context || agent) sessionStorage.setItem(editorKey,JSON.stringify({request,previous:context?.id,agent}));
      else sessionStorage.removeItem(editorKey);
    } catch { byId('attachment-status').textContent='O navegador não conseguiu guardar o rascunho desta aba.'; }
  }
  function rememberFiles(files) {
    try {
      if (files.length) sessionStorage.setItem(filesKey,JSON.stringify({entries:files}));
      else sessionStorage.removeItem(filesKey);
    } catch {
      // A group of high-resolution photos can exceed the tab's sessionStorage quota.
      // Keep only references in the tab and use the existing attachment database.
      try {
        sessionStorage.removeItem(filesKey);
        sessionStorage.setItem(filesKey,JSON.stringify({refs:files.map(AgencyAssets.metadata)}));
      } catch { byId('attachment-status').textContent='Não foi possível guardar os anexos para recarregar a aba.'; return; }
      AgencyAssets.store(files).catch(() => { byId('attachment-status').textContent='Não foi possível guardar os anexos para recarregar a aba.'; });
    }
  }
  async function restoreEditor() {
    try {
      const editor=JSON.parse(sessionStorage.getItem(editorKey));
      if (editor) {
        byId('chat-input').value=typeof editor.request === 'string' ? editor.request : '';
        context=lookup(editor.previous) || null;
        if (chatAgent && Object.hasOwn(agents,editor.agent)) chatAgent.value=editor.agent;
      }
      const saved=JSON.parse(sessionStorage.getItem(filesKey));
      if (saved) {
        restoringFiles=true;
        byId('attach-file').disabled=true;
        byId('chat-files').disabled=true;
        byId('send').disabled=true;
        const files=saved.entries || await AgencyAssets.load(saved.refs);
        uploader.restore(files);
      }
    } catch (error) { byId('attachment-status').textContent=error.message || 'Anexe novamente os arquivos do rascunho.'; }
    finally {
      restoringFiles=false;
      byId('attach-file').disabled=Boolean(activeRun);
      byId('chat-files').disabled=Boolean(activeRun);
      renderChat();
    }
  }
  byId('chat-input').addEventListener('input',rememberEditor);
  chatAgent?.addEventListener('change',rememberEditor);
  byId('attach-file').onclick = () => byId('chat-files').click();
  const fileNames = (files = []) => files.length
    ? '<div class="file-names" aria-label="Arquivos de referência">' + files.map(file => '<span>' + text(file.name) + '</span>').join('') + '</div>' : '';

  function fileReferences(request, source, selectedFiles, excludeRunId) {
    const selected = selectedFiles.map(AgencyAssets.metadata);
    const currentIds = new Set(selected.map(file => file.id));
    const currentNames = new Set(selected.map(file => file.name));
    let inherited = source?.files || [];
    if (source?.kind === 'image') {
      // The previous generated file is supplied directly. Reuse an auxiliary reference only if requested again.
      const usePreviousFiles = /(?:anexo|arquivo|material|referência)s?\s+(?:original|originais|anterior|anteriores|que (?:eu )?(?:enviei|mandei|anexei))/iu.test(request);
      if (!usePreviousFiles) inherited = inherited.filter(file => file.name && request.toLowerCase().includes(file.name.toLowerCase()));
    }
    if (!source) {
      const message = request.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
      const history = state.messages.filter(item => item.who === 'user' && item.files?.length && (!excludeRunId || item.runId !== excludeRunId)).slice().reverse();
      const named = history.flatMap(item => item.files).filter(file => file.name && request.toLowerCase().includes(file.name.toLowerCase()));
      const asksPrevious = /\b(?:no|do|da|nesse|neste|desse|deste)\s+(?:arquivo|documento|briefing|anexo|material)\b|\b(?:arquivo|documento|briefing|anexo|material|foto|imagem)\s+(?:original|anterior|que\s+(?:eu\s+)?(?:enviei|anexei|mandei))\b|\b(?:foto|imagem)\s+(?:anexada|enviada)\b|\b(?:leia|resuma|analise|use|utilize|consulte|considere)\b.*\b(?:arquivo|documento|briefing|anexo)\b/.test(message);
      const explicitlyEarlier = /\b(?:anterior|original|ontem|passad[oa])\b/.test(message);
      inherited = named.length ? named : asksPrevious && (!selected.length || explicitlyEarlier) ? history[0]?.files || [] : [];
    }
    const unique = new Map();
    for (const file of inherited) {
      if (currentIds.has(file.id) || currentNames.has(file.name)) continue;
      // Delivery metadata is chronological; chat history was reversed above.
      if (source || !unique.has(file.name)) unique.set(file.name,{...file,reference:true});
    }
    // New selections take precedence; past material is bounded by the same file contract.
    return [...[...unique.values()].slice(0,Math.max(0,4-selected.length)),...selected];
  }

  async function loadReferences(references, selectedFiles) {
    const selected = new Map(selectedFiles.map(file => [file.id,file]));
    return Promise.all(references.map(async meta => {
      const file = selected.get(meta.id) || await AgencyAssets.find(meta.id);
      if (!file) throw new Error('O arquivo “'+meta.name+'” não está mais neste navegador. Anexe-o novamente para continuar.');
      if (file.type === 'text') {
        try { AgencyFiles.checkTextLimits(file); }
        catch (error) { throw new Error('“'+file.name+'” — '+error.message); }
      }
      return {...file,reference:meta.reference === true};
    }));
  }

  // Write only the requested mutation against the latest persisted version. The lock
  // is released before network, attachment or rendering work, so other tabs stay usable.
  async function commit(change) {
    function write() {
      const next = readSaved() || structuredClone(state);
      change(next);
      try { localStorage.setItem(key,JSON.stringify(next)); }
      catch { throw new Error('Não foi possível salvar o histórico neste navegador. Confira o espaço disponível e tente novamente.'); }
      state = next;
    }
    if (navigator.locks) await navigator.locks.request(key,write);
    else write();
  }

  function withRunLock(id, action) {
    return navigator.locks ? navigator.locks.request(key+'-run-'+id,{ifAvailable:true},lock => action(Boolean(lock))) : action(true);
  }

  const globeFrame = byId('sales-globe');
  const compactLayout = matchMedia('(max-width: 900px)');
  const mobileToggle = byId('mobile-nav-toggle');
  const appHeader = byId('app-header');
  const workspaceEvents = new AbortController();
  const listen = (target, type, handler) => target.addEventListener(type, handler, {signal:workspaceEvents.signal});
  function attachGlobe() {
    const theme = document.documentElement.dataset.theme;
    if (!globeFrame.srcdoc || (!globeFrame.isConnected && globeFrame.dataset.initialTheme !== theme)) {
      const source = JSON.parse(byId('globe-source').textContent).replace('data-theme="light"', 'data-theme="' + theme + '"');
      globeFrame.srcdoc = !account && location.protocol === 'file:'
        ? source.replace('data-sales-mode="account"', 'data-sales-mode="demo"')
        : salesEnabled ? source.replace('data-sales-mode="account"','data-sales-mode="device"') : source;
      globeFrame.dataset.initialTheme = theme;
    }
    if (!globeFrame.isConnected) byId('view-sales').append(globeFrame);
  }
  function syncGlobeTheme() {
    globeFrame.contentWindow?.postMessage({type:'orbita:theme',theme:document.documentElement.dataset.theme},'*');
  }
  listen(window,'orbita:themechange',syncGlobeTheme);
  document.querySelector('.skip-link').hidden = false;
  function closeMenu(returnFocus = false) {
    const wasOpen = mobileToggle.getAttribute('aria-expanded') === 'true';
    mobileToggle.setAttribute('aria-expanded','false');
    appHeader.removeAttribute('data-menu-open');
    if (wasOpen && currentView === 'sales' && !globeFrame.isConnected) attachGlobe();
    if (wasOpen && returnFocus && compactLayout.matches) mobileToggle.focus({preventScroll:true});
    return wasOpen;
  }
  listen(mobileToggle,'click',() => {
    if (mobileToggle.getAttribute('aria-expanded') === 'true') return closeMenu(true);
    mobileToggle.setAttribute('aria-expanded','true');
    appHeader.dataset.menuOpen = 'true';
    // Release the iframe's native hit surface while the compact navigation expands.
    // Its existing restore-view handshake preserves the globe position on return.
    if (currentView === 'sales' && globeFrame.isConnected) globeFrame.remove();
    byId('main-nav').querySelector('[aria-current="page"]')?.focus({preventScroll:true});
  });
  listen(document,'keydown',event => {
    if (event.key === 'Escape' && mobileToggle.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      closeMenu(true);
    }
  });
  listen(document,'click',event => {
    if (!appHeader.contains(event.target)) closeMenu();
  });
  function syncCompactLayout() {
    const returnFocus = appHeader.contains(document.activeElement);
    closeMenu(returnFocus);
    for (const group of document.querySelectorAll('.activity-group')) group.open = !compactLayout.matches;
    if (!compactLayout.matches && document.activeElement === mobileToggle) {
      byId('main-nav').querySelector('[aria-current="page"]')?.focus({preventScroll:true});
    } else if (compactLayout.matches && returnFocus) mobileToggle.focus({preventScroll:true});
  }
  listen(compactLayout,'change',syncCompactLayout);
  syncCompactLayout();
  const orbit = window.OrbitaAgentMap.mount({
    root:byId('constellation'), controls:byId('agent-map-controls'),
    onSelect(name) { followedRun = null; focusedAgent = name; renderAgents(); }
  });
  let lastGlobeView,shopifyOrders;
  let followingChat = true;
  let messageMarkup = null;
  const chatThread = byId('thread');
  const nearChatEnd = () => chatThread.scrollHeight - chatThread.clientHeight - chatThread.scrollTop < 72;
  listen(chatThread,'scroll',() => { if (chatThread.clientHeight) followingChat = nearChatEnd(); });
  function show(view) {
    if (!views[view]) return;
    const was = currentView;
    currentView = view;
    document.body.dataset.currentView = view;
    byId('mobile-nav-label').textContent = views[view];
    const menuWasOpen = closeMenu();
    try { sessionStorage.setItem(key+'-view',view); } catch {}
    // Remove the embedded browser surface while other views receive pointer events.
    if (view !== 'sales' && globeFrame.isConnected) globeFrame.remove();
    if (was==='sales'&&view!=='sales'&&(window.OrbitaWeb||!studioMode))renderCatalog();
    for (const section of document.querySelectorAll('.view')) section.hidden = section.id !== 'view-' + view;
    for (const btn of document.querySelectorAll('.nav-item')) {
      if (btn.dataset.view === view) btn.setAttribute('aria-current','page');
      else btn.removeAttribute('aria-current');
    }
    document.title = views[view] + ' · Órbita';
    if(was==='integrations'&&view!==was)integrations?.leave();
    if (view === 'sales') attachGlobe();
    else if(view==='integrations')integrations?.show();
    else desk?.start();
    if (view !== was) window.scrollTo(0,0);
    if (menuWasOpen && compactLayout.matches) {
      const heading = byId('view-'+view).querySelector('h1');
      heading?.setAttribute('tabindex','-1');
      heading?.focus({preventScroll:true});
    }
    if(view==='office')office(true);
    if (view === 'agents') orbit.refresh();
    if (view === 'minerador') desk?.offers.show();
    if(desk&&['catalog','instagram'].includes(view))desk.library(view);
    if (view === 'chat' && followingChat) requestAnimationFrame(() => {
      if (followingChat && currentView === 'chat') chatThread.scrollTop = chatThread.scrollHeight;
    });
  }

  function badge(draft) {
    const superseded = state.drafts.some(item => item.previous === draft.id);
    const note = superseded ? (draft.approvedAt ? 'Aprovada · anterior' : 'Versão anterior') : (draft.approvedAt ? 'Aprovada' : 'Em revisão');
    return '<span class="draft-state ' + (draft.approvedAt ? 'approved' : '') + '">' + note + '</span>';
  }

  function draftButton(draft, compact=false) {
    return '<button type="button" class="delivery-card' + (compact ? ' compact':'') + '" data-draft="' + text(draft.id) + '">' +
      '<span><strong>' + text(draft.title) + '</strong><small>' + text(draft.target) + ' · v' + draft.version + '</small></span>' + badge(draft) + '</button>';
  }

  function sourceLinks(sources = []) {
    const links = sources.filter(item => typeof item?.title === 'string' && textURL(item.url)).map(item =>
      '<li><a href="'+text(textURL(item.url))+'" target="_blank" rel="noopener noreferrer">'+text(item.title)+'</a></li>');
    return links.length ? '<div class="research-sources"><strong>Fontes consultadas</strong><ul>'+links.join('')+'</ul></div>' : '';
  }

  function restoreControl(root, attrs) {
    const focused = document.activeElement;
    if (!root.contains(focused)) return () => {};
    const attr = attrs.find(name => focused.hasAttribute(name));
    if (!attr) return () => {};
    const selector = '['+attr+'="'+CSS.escape(focused.getAttribute(attr))+'"]';
    return () => root.querySelector(selector)?.focus({preventScroll:true});
  }

  function reconcileMessages(parent, desired) {
    const children = [...desired.childNodes];
    children.forEach((next,index) => {
      const current = parent.childNodes[index];
      if (!current) { parent.append(next.cloneNode(true)); return; }
      if (current.nodeType !== next.nodeType || current.nodeName !== next.nodeName) {
        current.replaceWith(next.cloneNode(true));
      } else if (current.nodeType === Node.TEXT_NODE) {
        if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
      } else if (current.nodeType === Node.ELEMENT_NODE) {
        // The image loader owns the preview once it has read the file from this account.
        if (next.dataset.generatedImage && next.dataset.generatedImage === current.dataset.generatedImage) return;
        for (const attribute of [...current.attributes]) if (!next.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
        for (const attribute of next.attributes) if (current.getAttribute(attribute.name) !== attribute.value) current.setAttribute(attribute.name,attribute.value);
        reconcileMessages(current,next);
      }
    });
    while (parent.childNodes.length > children.length) parent.lastChild.remove();
  }

  function renderProgress() {
    const run = activeRun || sharedRun();
    const indicator = byId('chat-progress');
    indicator.hidden = !run;
    if (!run) return;
    const task = run.tasks?.find(item => item.state === 'running');
    const labels = {Orquestrador:'Pensando…',Pesquisa:'Consultando o catálogo…',Marca:'Aplicando a marca…',
      Copy:'Escrevendo…',Design:'Criando…','Social Media':'Adaptando…',Revisor:'Revisando…',Oráculo:'Pesquisando…'};
    const stopping = activeRun === run && controller?.signal.aborted;
    const imageLabels = {'Definir a direção de arte':'Definindo a direção de arte…','Gerar a imagem':'Gerando a imagem…','Editar a imagem':'Editando a imagem…'};
    const label = stopping ? 'Interrompendo…' : task ? imageLabels[task.title] || labels[task.agent] || 'Pensando…' : 'Preparando…';
    const detail = [task?.agent && task.agent !== 'Orquestrador' ? task.agent+' · '+task.title : '',task?.subject,activeRun !== run ? 'Em outra aba' : ''].filter(Boolean).join(' · ');
    const heading = indicator.querySelector('.chat-progress-label');
    const description = indicator.querySelector('.chat-progress-detail');
    if (heading.textContent !== label) heading.textContent = label;
    if (description.textContent !== detail) description.textContent = detail;
    description.hidden = !detail;
    indicator.dataset.agent = task?.agent || '';
  }

  function generatedFrame(draft, full = false) {
    const width = Number(draft.imageWidth), height = Number(draft.imageHeight);
    const dimensions = Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0 ?
      ' width="' + width + '" height="' + height + '"' : '';
    return '<span class="generated-image-frame" data-generated-image="' + text(draft.generatedImageId) + '">' +
      '<img hidden' + dimensions + ' alt="' + (full ? text(draft.heading || draft.title) : '') + '">' +
      '<span data-image-feedback>Carregando imagem…</span></span>';
  }

  function renderChat(scroll = false) {
    const thread = byId('thread');
    if (thread.clientHeight) followingChat = nearChatEnd();
    if (scroll === 'force') followingChat = true;
    const shouldFollow = followingChat;
    const isEmpty = state.messages.length === 0 && !activeRun && !sharedRun();
    byId('chat-layout').dataset.empty = String(isEmpty);
    byId('brief').hidden = !isEmpty;
    byId('chat-suggestions').hidden = !isEmpty;
    const markup = state.messages.map((message,index) => {
      const attachments = (message.drafts || []).map(lookup).filter(Boolean).map(draft =>
        draft.kind === 'image' ? '<button type="button" class="delivery-card generated-image-card" data-draft="' + text(draft.id) + '">' +
          generatedFrame(draft) + '<span><strong>' + text(draft.title) + '</strong><small>Imagem · v' + text(draft.version) + '</small></span>' +
          badge(draft) + '</button>' : draftButton(draft)).join('');
      const body = text(message.body).replace(/\[(\d+)\]/g,(marker,number)=>{
        const source = message.sources?.[Number(number)-1];
        const url = textURL(source?.url);
        return url ? '<a href="'+text(url)+'" target="_blank" rel="noopener noreferrer" aria-label="Fonte '+number+'">'+marker+'</a>' : marker;
      });
      return '<article class="message ' + message.who + '"><div class="message-author">' + (message.who === 'user' ? 'Você' : agents[message.agent] ? text(message.agent) : 'Orquestrador') +
        '</div><div class="bubble"><p>' + body + '</p>' + fileNames(message.files) + sourceLinks(message.sources) +
        (message.sources?.length ? '<button type="button" class="btn ghost" data-research-ref="'+index+'" '+(activeRun ? 'disabled' : '')+'>Usar pesquisa em um pedido</button>' : '') +
        (message.retry ? '<button class="btn ghost" data-retry="' + text(message.retry) + '" ' + (activeRun ? 'disabled' : '') + '>Tentar novamente</button>' : '') + (attachments ? '<div class="attachment-list">' + attachments + '</div>' : '') + '</div></article>';
    }).join('');
    if (markup !== messageMarkup) {
      const template = document.createElement('template');
      template.innerHTML = markup;
      reconcileMessages(byId('messages'),template.content);
      messageMarkup = markup;
      if (byId('messages').querySelector('[data-generated-image]')) OrbitaImages.hydrate(byId('messages'),AgencyAssets);
    }
    renderProgress();
    const chip = byId('chat-context');
    chip.hidden = !context;
    chip.innerHTML = context ? '<span>Ajustando <strong>' + text(context.title) + ' · v' + context.version + '</strong></span><button class="btn ghost" type="button" data-clear-context>Remover contexto</button>' : '';
    byId('send').disabled = Boolean(activeRun) || restoringFiles || uploader.busy();
    if (shouldFollow && currentView === 'chat') {
      // Pin the updated DOM now, so another progress update in the same frame
      // cannot mistake newly appended content for the reader scrolling away.
      thread.scrollTop = thread.scrollHeight;
      requestAnimationFrame(() => { if (followingChat && currentView === 'chat') thread.scrollTop = thread.scrollHeight; });
    }
  }

  const taskLabels = {
    queued:['Na fila','Na fila'],running:['Em execução','Em execução'],done:['Concluído','Concluída'],
    failed:['Interrompido','Interrompida'],skipped:['Não iniciado','Não iniciada']
  };
  function statusOf(task, run, history = false) {
    if (!task) return 'Disponível';
    // Older versions kept unfinished tasks queued after the run ended.
    const phase = task.state === 'queued' && run !== deskRun && run !== activeRun && !state.pendingRuns?.some(p=>p.id===run?.id) ? 'skipped' : task.state;
    return taskLabels[phase]?.[history ? 1 : 0] || 'Disponível';
  }
  function interruptTasks(tasks) {
    for (const task of tasks || []) {
      if (task.state === 'running') task.state = 'failed';
      else if (task.state === 'queued') task.state = 'skipped';
    }
  }

  function taskForAgent(run, name) {
    const tasks = run?.tasks?.filter(task => task.agent === name) || [];
    return tasks.find(task => task.state === 'running') || tasks.find(task => task.state === 'failed') ||
      tasks.find(task => task.state === 'queued') || tasks.at(-1);
  }

  function agentRow(name, inOrbit, run) {
    const [color] = agents[name];
    const task = taskForAgent(run,name);
    const index = Object.keys(agents).indexOf(name) + 1;
    const selected = inOrbit && name === focusedAgent;
    // O mapa tem espaço para um rótulo curto. A ficha mantém o nome completo.
    const full=roleTitle(name);
    const short=studioMode&&inOrbit&&({'Pesquisa':'Minerador','Remodelador de Ofertas':'Remodelador'})[name];
    const title=short?'<strong title="'+full+'" aria-label="'+full+'">'+short+'</strong>':'<strong>'+full+'</strong>';
    return '<button type="button" class="agent-row ' + (selected ? 'selected' : '') + '" data-agent="' + text(name) + '" data-index="' + index + '"' +
      (inOrbit ? ' aria-controls="agent-details" aria-pressed="' + selected + '"' : '') + '>' +
      '<span class="agent-icon ' + color + '" aria-hidden="true"><span class="agent-index">' + index + '</span></span><span class="agent-label">'+title+'<small class="agent-status ' + (task?.state || '') + '">' + statusOf(task,run) + '</small></span></button>';
  }

  function updateMapRows(container, run) {
    const rows=container.querySelectorAll('button[data-agent]');
    if (rows.length!==Object.keys(agents).length) {
      rows.forEach(row=>row.remove());
      container.insertAdjacentHTML('afterbegin',Object.keys(agents).map(name => agentRow(name,true,run)).join(''));
      return;
    }
    for (const button of rows) {
      const name = button.dataset.agent;
      const selected = name === focusedAgent;
      button.classList.toggle('selected',selected);
      button.setAttribute('aria-pressed',String(selected));
      const task = taskForAgent(run,name);
      const status = button.querySelector('.agent-status');
      const label = statusOf(task,run);
      status.className = 'agent-status ' + (task?.state || '');
      if (status.textContent !== label) status.textContent = label;
    }
  }

  function summaryOf(value){
    return String(value||'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/(?:^|\n)\s*[-_]{3,}\s*(?=\n|$)/g,' ')
      .replace(/^\s*(?:#+|[-*>])\s*/gm,'').replace(/[\x60*_]/g,'').replace(/\s+/g,' ').trim().slice(0,210);
  }
  const office=(()=>{
    const root=byId('view-office'),seats=[];
    let selected='Orquestrador',zoom=1,mode='team',busy=false,stop=false,note='',feed=[],phase='',last='',participants=[],closing=false;
    let search='',topic='',draft=[],speaker='',guide='',showPeople=false,previousMode='',rosterKey='',meetingHeader='';
    const groups=[['Direção','Orquestrador','Oráculo','Pesquisa','Produto e oferta','Remodelador de Ofertas'],['Criação','Marca','Copy','Design','Social Media','Revisor'],['Vídeo','VSL','Voz','Vídeo UGC','HyperFrames','CapCut'],['Digital','Quiz','Funil','Página de vendas','Temas Shopify','Desenvolvimento'],['Estratégia','Desempenho','Otimizador','UI/UX Pro Max','AIOX','Vórtex']];
    const short={'Pesquisa':'Minerador','Remodelador de Ofertas':'Remodelador','Produto e oferta':'Oferta','Social Media':'Social','Página de vendas':'Páginas','Temas Shopify':'Shopify','Desenvolvimento':'Dev','UI/UX Pro Max':'UI/UX','Vídeo UGC':'UGC','Desempenho':'Métricas','HyperFrames':'Frames'};
    const nick={...short,'Pesquisa':'Minerar','Remodelador de Ofertas':'Remod.','Desempenho':'Dados','Otimizador':'Otimizar','Revisor':'Revisão'};
    const title=a=>a==='Pesquisa'&&studioMode?'Minerador':roleTitle(a);
    const sorted=()=>[...new Set([...groups.flatMap(g=>g.slice(1)),...Object.keys(agents)])].filter(a=>Object.hasOwn(agents,a));
    const normalizeOffice=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const choose=brief=>{
      const rules=[[/vídeo|video|vsl|filme/i,'VSL'],[/tema (da |de )?loja|shopify/i,'Temas Shopify'],[/design|logo|imagem|banner/i,'Design'],[/código|bug|sistema/i,'Desenvolvimento'],[/métrica|tráfego/i,'Desempenho'],[/quiz/i,'Quiz'],[/funil/i,'Funil'],[/marca/i,'Marca']];
      return [...new Set([...rules.filter(([r])=>r.test(brief)).map(x=>x[1]).slice(0,2),'Copy','Revisão'])];
    };
    const icons={
      chat:'M21 11a8.5 8.5 0 0 1-9 8 10 10 0 0 1-4-.8L3 20l1.6-4.4A7.7 7.7 0 0 1 3 11a9 8 0 0 1 18 0ZM8 11h.2m3.7 0h.2m3.7 0h.2',
      back:'M19 12H4m7-7-7 7 7 7',close:'M6 6l12 12M18 6 6 18',
      group:'M15 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 4a3.5 3.5 0 0 1 0 6.5M17 14a5 5 0 0 1 5 5v1',
      expand:'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4',contract:'M4 8h4V4m12 4h-4V4M4 16h4v4m12-4h-4v4',
      plus:'M5 12h14M12 5v14',minus:'M5 12h14',pause:'M7.8 5v14m8.4-14v14',play:'M6 4v16l13-8Z',
      name:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 12h12',
      fit:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 12h6m-3-3v6',
      search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5',
      folder:'M3 5h7l2 3h9v11H3ZM4 11h16',focus:'M10 3H3v7m11-7h7v7M3 14v7h7m4 0h7v-7M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'
    };
    const icon=k=>'<svg class="oi" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
    const button=(action,k,t,caption='',cls='')=>'<button type="button" data-o="'+action+'" aria-label="'+text(t)+'" title="'+text(t)+'" class="'+(caption?'obtn':'osq')+' '+cls+'">'+icon(k)+(caption?'<span class="otext">'+text(caption)+'</span>':'')+'</button>';
    root.dataset.edition='studio-2';
    root.dataset.paused='false';root.dataset.names='auto';root.classList.remove('expanded','details');
    root.innerHTML=`<style>body[data-current-view=office]:has(#orbita-shell:not([hidden])),html:has(body[data-current-view=office] #orbita-shell:not([hidden])){overflow:hidden;overscroll-behavior:none}
body[data-current-view=office] #app-header{display:none}
#workspace-content>#view-office.view:not([hidden]){
 --bg:#10121b;--plate:#191d2a;--elev:#252a3c;--edge:#303648;--ink:#f7f8ff;--muted:#abb4cb;--accent:#b5bcff;--accent-dark:#353e7b;--active:#68e5b0;
 --head:62px;--foot:50px;--pad:14px;--rail:clamp(298px,calc(100vw - (100dvh - var(--head) - var(--foot) - var(--pad)) * 1.5 - 42px),380px);
 color-scheme:dark;color:var(--ink);background:var(--bg);display:grid;grid-template-rows:auto minmax(0,1fr);
 position:fixed;inset:0;z-index:1000;margin:0;padding:0!important;max-width:none!important;width:100%;height:100vh;height:100dvh;min-height:0;overflow:hidden;
 font:450 14px/1.45 var(--app-font,system-ui);text-align:left;isolation:isolate;letter-spacing:normal;overscroll-behavior:none
}
#view-office *{box-sizing:border-box}
#view-office :where(h1,h2,h3,p){margin:0;line-height:1.35;letter-spacing:normal}
#view-office :is(button,select,textarea,input){font:inherit;color:inherit;border:0;border-radius:9px;margin:0;box-shadow:none;min-width:0;min-height:0}
#view-office button{touch-action:manipulation;cursor:pointer;background:none;padding:0;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;line-height:1.2;font-weight:560}
#view-office button:not(.oseat):not(:disabled):hover{background:var(--elev);color:#fff}
#view-office :is(button,input,select,textarea,summary):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#view-office button:disabled{opacity:.42;cursor:default}
#view-office .oi{display:block;width:18px;height:18px;flex:none;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}
#view-office .ohead,#view-office .otoolbar,#view-office .ohead>div,#view-office .ocluster,#view-office .ostat,#view-office .orow{display:flex;align-items:center;gap:8px;min-width:0}
#view-office .ohead{min-height:var(--head);padding:env(safe-area-inset-top) max(16px,env(safe-area-inset-right)) 0 max(20px,env(safe-area-inset-left));gap:22px;background:var(--bg)}
#view-office .ohead .obrand{font-size:22px;font-weight:720;letter-spacing:-1.1px;gap:9px}
#view-office .obrand svg{width:27px;height:27px;overflow:visible}
#view-office .ohead h1{border-left:1px solid var(--edge);padding-left:21px;font-size:16px;font-weight:580;line-height:23px;letter-spacing:-.3px}
#view-office .ostat{color:var(--muted);font-size:13px;gap:12px;font-variant-numeric:tabular-nums}
#view-office .ostat span{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
#view-office .ostat i,#view-office .odot{display:inline-block;background:var(--dot,#8993af);width:7px;height:7px;border-radius:50%;flex:none}
#view-office .ostat .olive{color:var(--active)}
#view-office .ohead .oheadtools{margin-left:auto;gap:6px}
#view-office .obtn,#view-office .osq{height:36px;min-width:36px;padding:0 11px;font-size:13px;color:#e1e5f3}
#view-office .osq{width:36px;padding:0}
#view-office .obtn.outline{border:1px solid var(--edge);background:var(--plate)}
#view-office .osplit{width:1px;align-self:center;flex:none;background:var(--edge);height:20px;margin:0 5px}
#view-office .ogrid{display:grid;grid-template-columns:minmax(0,1fr) var(--rail);gap:var(--pad);min-height:0;min-width:0;padding:0 max(var(--pad),env(safe-area-inset-right)) max(var(--pad),env(safe-area-inset-bottom)) max(var(--pad),env(safe-area-inset-left));width:100%}
#view-office .oroom{position:relative;display:grid;grid-template-rows:minmax(0,1fr) var(--foot);min-height:0;min-width:0;background:var(--bg);overflow:hidden;isolation:isolate}
#view-office .opan{display:flex;position:relative;min-height:0;min-width:0;overflow:hidden;overscroll-behavior:contain;scrollbar-width:none;border-radius:15px;align-self:center;justify-self:center;max-width:100%;max-height:100%;width:100%;height:100%}
#view-office .opan::-webkit-scrollbar{display:none}
#view-office .opan.magnified{cursor:grab;overflow:auto;background:#191a23;touch-action:pan-x pan-y}
#view-office .opan.magnified:active{cursor:grabbing}
#view-office .oworld{position:relative;flex:none;margin:auto;isolation:isolate;container-type:inline-size;user-select:none;-webkit-user-select:none;overflow:hidden;border-radius:14px;background-size:100% 100%;background-color:#895032}
#view-office .magnified .oworld{border-radius:0}
#view-office .otoolbar{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 0 0;color:var(--muted);font-size:13px;font-weight:500;white-space:nowrap}
#view-office .otoolbar .obtn,#view-office .otoolbar .osq{color:#bdc5db}
#view-office .otoolbar .ocluster{gap:2px}
#view-office .otoolbar [aria-pressed=true]{color:#dadfff;background:#272c45}
#view-office .otoolbar .opct{font-variant-numeric:tabular-nums;min-width:45px;font-size:12px}
#view-office .oseat{position:absolute;left:var(--x);top:var(--y);width:7%;height:var(--size);padding:0;border:0;transform:translate(-50%,-100%);transition:none;animation:none;box-shadow:none;background:none;overflow:visible;display:block;touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent}
#view-office .oseat:focus-visible{outline:none}
#view-office .oseat>.oactor{display:block;width:100%;height:100%;flex:none;overflow:visible;pointer-events:none}
#view-office .oseat .tag{position:absolute;bottom:96%;left:50%;transform:translateX(-50%);font:630 clamp(9px,1.08cqw,14px)/1.3 var(--app-font,system-ui);letter-spacing:-.015em;white-space:nowrap;border-radius:20px;padding:.2em .65em;color:#21232e;background:#fffefa;box-shadow:0 1px 4px #39281d31,0 0 0 .5px #53302c25;pointer-events:auto}
#view-office .oseat:is(.ob,:hover,:focus-visible) .tag{background:#3d42b6;color:#fff;box-shadow:0 0 0 1.4px #fffffff0,0 3px 9px #28216b50}
#view-office .oseat.joined .tag{background:#e0deff;color:#2a256a}
#view-office .oseat[data-live=true] .tag{background:#084a38;color:#effff6}
#view-office .oseat:is([data-live=true],.joined) .tag:before{content:"";display:inline-block;vertical-align:.05em;width:.62em;height:.62em;margin-right:.34em;border-radius:50%;background:var(--dot)}
#view-office .oseat .bubble{display:none;pointer-events:none;position:absolute;left:79%;top:20%;font-size:clamp(7px,1.25cqw,20px);letter-spacing:.03em;font-weight:700;background:white;border-radius:10px 10px 10px 2px;color:#39377b;line-height:1;padding:.2em .42em .28em;box-shadow:0 2px 6px #34210f33}
#view-office .oseat[data-speech=true] .bubble{display:block}
#view-office .oseat[data-facing=left] .bubble{left:auto;right:79%;border-radius:10px 10px 2px 10px}
#view-office .oseat[data-live=true] .bubble{background:#084a38;color:#fff}
#view-office[data-names=off] .oseat:not(:hover,:focus-visible,.joined,[data-live=true]) .tag{visibility:hidden}
#view-office .oseat:focus-visible .tag,#view-office .oseat:hover .tag{display:block!important;visibility:visible}
#view-office .oseat:is(:focus-visible,:hover){z-index:300!important}
#view-office .relay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#view-office[data-paused=true] .oworld *{animation-play-state:paused!important}
#view-office .opanel{background:var(--plate);border-radius:16px;border:1px solid #ffffff0c;min-height:0;min-width:0;overflow:hidden;display:flex;flex-direction:column}
#view-office .otabs{flex:none;display:flex;margin:12px;padding:4px;background:#10131f;border-radius:11px;gap:4px}
#view-office .otabs button{flex:1;font-size:13px;height:35px;color:var(--muted)}
#view-office .otabs button[aria-pressed=true]{color:#fff;background:#30364c;box-shadow:0 1px 2px #03081840}
#view-office .oinfo{display:flex;flex-direction:column;min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:6px 18px 16px;scrollbar-width:thin;scrollbar-color:#42465b transparent}
#view-office .oinfo>*,#view-office .oteams>*,#view-office .omeeting>*{flex-shrink:0}
#view-office .osearch{position:relative;display:flex;align-items:center;gap:8px;min-height:37px;color:var(--muted);border-bottom:1px solid var(--edge);padding:0 3px 7px;margin-bottom:4px}
#view-office .osearch input{background:transparent;width:100%;font-size:14px;padding:4px 0;color:var(--ink);border-radius:2px;cursor:text}
#view-office input::placeholder,#view-office textarea::placeholder{color:var(--muted);opacity:.85}
#view-office .oteams{display:grid;grid-template-rows:repeat(var(--groups),minmax(min-content,1fr));flex:1;align-items:center}
#view-office .ogroup{min-width:0;padding:clamp(5px,1vh,11px) 0}
#view-office .ogroup h3{font-size:11px;font-weight:630;color:#b7c0d7;letter-spacing:.06em;text-transform:uppercase;margin:0 0 6px 2px}
#view-office .oroster{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px}
#view-office .oroster button{min-width:0;display:flex;flex-direction:column;gap:4px;font-size:11px;color:#d6dbeb;font-weight:500;padding:3px 0;border-radius:9px}
#view-office .oroster button>span:last-child{display:block;width:100%;overflow:hidden;text-overflow:ellipsis}
#view-office .oface{display:block;position:relative;background:var(--face,#434667);border-radius:50%;width:clamp(34px,5.6vh,51px);aspect-ratio:1;box-shadow:inset 0 0 0 1px #fff2}
#view-office .oface>span{border-radius:50%;display:block;position:absolute;inset:0;overflow:hidden}
#view-office .oface svg{width:135%;height:180%;position:absolute;top:5%;left:-17%;display:block;max-width:none}
#view-office .oface i{position:absolute;width:22%;height:22%;border-radius:50%;right:0;bottom:0;background:var(--dot);box-shadow:0 0 0 2px var(--plate)}
#view-office .oroster button:hover .oface,#view-office .oroster button:focus-visible .oface{box-shadow:0 0 0 2px var(--accent)}
#view-office .oempty{color:var(--muted);font-size:13px;line-height:1.55;margin:12px 0}
#view-office .oteamfoot{margin-top:10px;border-top:1px solid var(--edge);padding-top:14px}
#view-office .oteamfoot .obtn{width:100%}
#view-office .oinfo h2{font-size:21px;letter-spacing:-.035em;font-weight:620;overflow-wrap:anywhere}
#view-office .oinfo p{font-size:14px;color:#c3cce0;line-height:1.48;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}
#view-office .oinfo small{color:var(--muted);font-size:12px}
#view-office .oinfo .oprofile{display:flex;flex-direction:column;align-items:center;text-align:center;padding:8px 0;gap:6px}
#view-office .oprofile .oface{width:80px}
#view-office .oinfo .orow{justify-content:space-between}
#view-office .oinfo .obtn{background:var(--elev);font-size:13px}
#view-office .oinfo .obtn.primary{background:#b7c2ff;color:#171c3e}
#view-office .oinfo .obtn.primary:hover{background:#ced6ff;color:#101528}
#view-office .oactions{display:flex;gap:6px;margin:14px 0 22px;flex-wrap:wrap}
#view-office .oactions button{flex:1}
#view-office .oinfo article{padding:13px 0;border-top:1px solid var(--edge);margin-top:11px;overflow-wrap:anywhere}
#view-office .oinfo article>p{font-size:13px}
#view-office .oinfo article .obtn{height:30px;margin-top:5px}
#view-office .oinfo .ohistory{min-height:0;overflow:auto}
#view-office .oinfo h3:not(.ogroup h3){font-size:15px;letter-spacing:-.015em;font-weight:620}
#view-office .oinfo details{padding:8px 0}
#view-office .oinfo summary{cursor:pointer;color:#c6cded;font-size:13px}
#view-office .oinfo .participants{max-height:155px;overflow:auto;margin:8px 0;overscroll-behavior:contain}
#view-office .oinfo .participants label{display:flex;align-items:center;gap:9px;padding:6px 0}
#view-office .participants input{accent-color:#8995ff}
#view-office .oinfo textarea{background:#10131f;border:1px solid #3d445e;font-size:14px;line-height:1.45;resize:vertical;cursor:text;width:100%;padding:10px 12px;display:block}
#view-office .omeeting .obtn{margin-top:10px;width:100%}
#view-office .ofeed{margin-top:16px}
#view-office .ofeed:empty{display:none}
#view-office .ofeed h3{color:var(--accent)}
#view-office .ofeed p{white-space:pre-wrap;overflow-wrap:anywhere}
#view-office .odirect{margin:10px 0}
#view-office .ofeed article:first-of-type{margin-top:9px}
#view-office .odirect [role=status]{color:var(--active);font-size:12px}
#view-office .orow button{min-height:32px}
#view-office .orow .obtn{padding:0 9px}
#view-office .small-only{display:none}
#view-office .meeting-dot{width:7px;height:7px;border-radius:50%;background:var(--active)}
#view-office .ofull-close{display:none}
#view-office.expanded .ogrid{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important;padding:0}
#view-office.expanded .opanel,#view-office.expanded .ohead{display:none}
#workspace-content>#view-office.view.expanded:not([hidden]){grid-template-rows:minmax(0,1fr)}
#view-office.expanded .oroom{grid-template-rows:minmax(0,1fr);height:100%}
#view-office.expanded .otoolbar{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);width:max-content;max-width:100%;border-radius:14px;background:#151927;padding:5px;box-shadow:0 2px 8px #12172740;z-index:500;gap:6px}
#view-office.expanded .otoolbar .ofull-close{display:inline-flex}
#view-office.expanded .otoolbar .otext,#view-office.expanded .otoolbar .ofit{display:none}
#view-office.expanded .oworld{border-radius:0}
#view-office.expanded .opan{border-radius:0}


#view-office .ocall{display:grid;gap:9px;padding:12px;background:var(--elev);border-radius:12px;margin:12px 0}
#view-office .ocall small,#view-office .olog{color:var(--muted);font-size:12px;white-space:pre-line;overflow-wrap:anywhere}
#view-office .ocall a,#view-office .ocall output{color:var(--active)}
#view-office .ocontrols{display:flex;flex-wrap:wrap;gap:5px}
#view-office .ocall .obtn{flex:auto;font-size:12px}
#view-office .oseat[data-audible=true] .tag{background:#74f1cb;color:#112e27;visibility:visible}
#view-office .ocall{min-width:0;grid-template-columns:minmax(0,1fr)}
#view-office .ocall select{width:100%;background:var(--plate);padding:9px;font-size:12px}
#view-office .ocall [data-o=forget]{font-size:11px;color:var(--muted)}

#view-office .opanel [data-o=quickcall]{background:#b7c2ff;color:#171c3e;font-size:13px;min-height:36px}
#view-office .ocall .ocontrols{display:grid;gap:7px;grid-template-columns:repeat(2,minmax(0,1fr))}
#view-office .ocontrols .obtn{margin-top:0;padding:6px 2px;white-space:normal;background:#343b52;border-radius:9px}
#view-office .ocontrols [data-o=leave]{background:#642e42;color:#ffe5eb}
#view-office .ocontrols [data-o=leave]:hover{background:#85354c}
#view-office .ocall output{font-size:13px;overflow-wrap:anywhere}
#view-office .ocall .olog:empty{display:none}
#view-office .ocall [hidden],#view-office .omeeting [hidden]{display:none!important}

#view-office .ocall [data-o=voices]{margin:0;color:var(--active);border:1px solid var(--edge)}
#view-office .obrazil{border-top:1px solid var(--edge);padding-top:11px;display:grid;gap:10px;font-size:12px;grid-template-columns:minmax(0,1fr)}
#view-office .obrazil label{display:grid;gap:4px}
#view-office .obrazil .obtn{margin:0}
#view-office .obrazil [role=status]{color:var(--active);overflow-wrap:anywhere;line-height:1.4}

#view-office .oroster button>span:last-child{letter-spacing:-.02em}
#view-office .oexpand{display:none}
#view-office .oseat:is(:hover,:focus-visible){z-index:1200!important}
#view-office .otoolbar{z-index:1500}
#view-office[data-paused=true] .office-atmosphere *{animation-play-state:paused!important}
@container (width < 780px){
#view-office[data-names=auto] .oseat:not(.ob,:hover,:focus-visible,[data-live=true],.joined) .tag{visibility:hidden}
#view-office .oseat .tag{font-size:clamp(8px,2cqw,10px);bottom:94%}
#view-office .oseat .bubble{font-size:clamp(7px,1.7cqw,11px)}
}
@media(max-height:795px) and (min-width:901px){
#workspace-content>#view-office.view:not([hidden]){--head:52px;--foot:44px;--pad:10px}
#view-office .ogroup{padding:4px 0}
#view-office .ogroup h3{margin-bottom:3px;font-size:10px}
#view-office .oface{width:clamp(29px,5.25vh,42px)}
#view-office .oteamfoot{margin-top:5px;padding-top:10px}
#view-office .otabs{margin:9px}
#view-office .oinfo{padding:2px 14px 12px}
}
@media(max-width:1120px){
#workspace-content>#view-office.view:not([hidden]){--pad:10px;--rail:264px}
#view-office .oinfo{padding:2px 12px 12px}
#view-office .otabs{margin:9px}
#view-office .oroster button{font-size:10px}
#view-office .ostat{gap:8px;font-size:12px}
#view-office .ohead{gap:14px}
#view-office .ohead h1{padding-left:14px}
#view-office .oface{max-width:38px}
#view-office .oprofile .oface{max-width:68px}
}
@media(max-width:840px),(max-aspect-ratio:6/5){
#workspace-content>#view-office.view:not([hidden]){--head:50px;--pad:9px;--foot:43px}
#view-office .ogrid{grid-template-columns:100%;grid-template-rows:minmax(0,min(65vw,53%)) minmax(0,1fr);gap:7px}
#view-office .oroom{height:100%}
#view-office .ohead{gap:9px;padding-inline:13px}
#view-office .ohead .obrand{font-size:19px;gap:5px}
#view-office .obrand svg{width:22px}
#view-office .ohead h1{font-size:14px;padding-left:10px}
#view-office .ohead .oheadtools{gap:0}
#view-office .oheadtools .obtn{padding:0;width:36px}
#view-office :is(.oheadtools,.otoolbar) .otext,#view-office .oheadtools .osplit{display:none}
#view-office .ogrid{grid-template-rows:minmax(0,min(calc(65.4vw + var(--foot)),60%)) minmax(0,1fr)}
#view-office .otoolbar{padding:3px 0 0;width:100%;gap:2px}
#view-office .otoolbar .obtn:not(.opct){width:36px;min-width:36px;padding:0}
#view-office .otoolbar .osplit{margin:0 2px}
#view-office .oroster{gap:4px}
#view-office .otabs{margin:8px 10px 4px}
#view-office .otabs button{height:31px}
#view-office .oinfo{padding:3px 12px 8px}
#view-office .oinfo textarea,#view-office .osearch input{font-size:16px}
#view-office .osearch{min-height:32px;padding:0 3px 2px}
#view-office .ogroup{display:grid;grid-template-columns:68px minmax(0,1fr);align-items:center;padding:2px 0;gap:2px}
#view-office .ogroup h3{font-size:11px;line-height:1.3;text-transform:none;letter-spacing:-.015em;margin:0}
#view-office .oface{width:clamp(29px,4.2dvh,41px)}
#view-office .oroster button{gap:2px;font-size:11px}
#view-office .oteamfoot{display:none}
#view-office .oprofile{display:grid;grid-template-columns:auto 1fr;text-align:left}
#view-office .oprofile .oface{width:58px;grid-row:1/4}
#view-office .oactions{margin:6px 0 15px}
#view-office .ostat{font-size:11px}
#view-office .ohead .ostat .ocount{display:none}
}
@media(max-width:530px){
#view-office .ohead .obrand b{display:none}
#view-office .ohead h1{border:none;padding:0;font-size:16px}
#view-office .ohead .ostat .oidle{display:none}
#view-office .ohead .ostat .olive{font-size:11px}
#view-office .oworld,#view-office .opan{border-radius:10px}
#view-office .oroster button{font-size:10px}
#view-office .otoolbar .opct{padding:0}
#view-office .ogrid{gap:3px}
#view-office .ogroup{grid-template-columns:55px minmax(0,1fr)}
}
@media(max-height:745px) and (max-width:530px){
#view-office .otabs{margin:5px 6px 2px}
#view-office .oroster .oface{width:clamp(22px,3.6vh,28px)}
#view-office .ogroup{padding:0}
#view-office .osearch{display:none}
}
@media(max-height:630px) and (min-aspect-ratio:6/5),(max-height:465px){
#workspace-content>#view-office.view:not([hidden]){--head:42px;--pad:6px;--rail:clamp(205px,32vw,305px);--foot:38px}
#view-office .ogrid{grid-template-columns:minmax(0,1fr) var(--rail);grid-template-rows:minmax(0,1fr);gap:8px}
#view-office .otoolbar{padding:2px 0}
#view-office .oteams{display:flex;flex-direction:column;align-items:stretch;justify-content:space-evenly}
#view-office .ogroup{display:block;padding:1px 0}
#view-office .ogroup h3,#view-office .oteamfoot,#view-office .osearch{display:none}
#view-office .oroster{gap:1px}
#view-office .oroster .oface{width:clamp(20px,calc(13vh - 25px),39px)}
#view-office .oroster button{font-size:10px;gap:2px}
#view-office .otabs{margin:6px 6px 2px;padding:2px}
#view-office .otabs button{height:29px;font-size:12px}
#view-office .oinfo{padding:2px 6px 6px}
#view-office .otoolbar .otext{display:none}
#view-office .ohead .obrand{font-size:17px}
}
@media(max-width:360px),(max-height:345px){
#view-office .otoolbar .osplit,#view-office .ohead .ostat,#view-office .otoolbar .ofit{display:none}
#view-office .ogroup h3{display:none}
#view-office .ogroup{display:block}
#view-office .oroster button{gap:1px}
#view-office .otoolbar .ocluster{gap:0}
}
@media(prefers-reduced-motion:reduce){#view-office *{animation:none!important;transition:none!important}}
#view-office.expanded .otoolbar {bottom:max(6px,env(safe-area-inset-bottom));width:max-content}
#view-office.expanded .otoolbar .osplit{display:none}
#view-office .opan{height:100%;aspect-ratio:unset}
#view-office.expanded .otoolbar .oexpand{display:inline-flex}

#view-office .oseat .bubble{width:max-content;white-space:nowrap;line-height:.88;min-width:1.9em;padding:.2em .35em .3em;font-size:clamp(7px,1.12cqw,16px);letter-spacing:.06em}
#view-office .osq .oi,#view-office .otoolbar .oi{pointer-events:none}
#view-office .opanel{container-type:size;container-name:roster}
#view-office .oroster button>span:last-child{font-size:clamp(9px,3.57cqw,12px)}
#view-office .otoolbar [data-o=names][aria-pressed=mixed]{color:var(--muted);background:none}
#view-office .otoolbar .oauto{color:var(--muted)}
@container roster (height < 680px) {
#view-office .oroster .oface{width:clamp(22px,6.3cqh,42px)}
#view-office .ogroup{padding:4px 0}
#view-office .ogroup h3{margin-bottom:3px}
}
@container roster (height < 590px){
#view-office .oteamfoot{display:none}
#view-office .ogroup{padding:1px 0}
#view-office .oroster button{gap:2px}
#view-office .oroster .oface{width:clamp(24px,6.3cqh,36px)}
#view-office .oroster button>span:last-child{font-size:clamp(9px,3.15cqw,11px)}
}
@container roster (height < 495px){
#view-office .ogroup h3{font-size:10px}
#view-office .oroster .oface{width:clamp(24px,7.8cqh,38px)}
#view-office .otabs{margin:6px 7px 4px}
#view-office .oinfo{padding:2px 9px 6px}
}
@container roster (height < 405px){
#view-office .osearch{display:none}
#view-office .ogroup h3{display:none}
#view-office .ogroup{display:block;padding:0}
#view-office .oroster .oface{width:clamp(19px,8.25cqh,31px)}
#view-office .otabs{margin:5px 6px 2px;padding:2px}
#view-office .otabs button{height:28px;font-size:12px}
#view-office .oinfo{padding:1px 5px 5px}
#view-office .oroster button{padding:1px 0}
#view-office .oroster button>span:last-child{font-size:clamp(9px,3cqw,10px)}
}
@container roster (height < 252px) {
#view-office .oroster .oface{width:17px}
#view-office .oroster button{gap:0}
}
@media(max-width:840px),(max-aspect-ratio:6/5){
#view-office .ogrid{grid-template-rows:minmax(0,min(calc(65.4vw + var(--foot)),max(42%,100% - 300px))) minmax(0,1fr)}
#view-office .oroster button>span:last-child{font-size:clamp(9px,2.7vw,12px)}
#view-office .oroster .oface{width:clamp(24px,7.5cqh,44px)}
}
@media(max-height:630px) and (min-aspect-ratio:6/5),(max-height:465px){
#view-office .ogrid{grid-template-rows:minmax(0,1fr)}
#view-office .oroster button>span:last-child{font-size:9px}
#view-office .oroster .oface{width:clamp(19px,8.1cqh,39px)}
}
@media(max-height:590px) and (max-aspect-ratio:6/5){
#view-office .oroster .oface{width:21px}
#view-office .oroster button>span:last-child{font-size:9px}
}
@media(max-height:465px) and (max-aspect-ratio:6/5){
#view-office .ogrid{grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr)}
#view-office:not(.details) .opanel{display:none}
#view-office.details:not(.expanded) .oroom{display:none}
}

@media (orientation:portrait) {
  #view-office.expanded .opan{position:absolute;top:calc(50% - 30px);left:50%;transform:translate(-50%,-50%) rotate(90deg);max-width:none;max-height:none}
  #view-office.expanded .otoolbar{min-height:46px;bottom:max(5px,env(safe-area-inset-bottom))}
}
#view-office.expanded .otoolbar{z-index:1600}
#view-office.expanded .otoolbar .ofull-close{background:var(--elev)}
#view-office .oroster button[data-name="Remodelador de Ofertas"]>span:last-child{font-size:clamp(9px,3.2cqw,11px)}

/* Preserve room for one-click voice entry above the five team rows. */
@container roster (680px <= height < 790px) {
  #view-office .ogroup{padding:4px 0}
  #view-office .ogroup h3{margin-bottom:4px}
}
@container roster (252px <= height < 340px) {
  #view-office .oroster .oface{width:clamp(18px,calc(20cqh - 40px),25px)}
  #view-office .oroster button{gap:1px;padding:0}
}

/* Live controls stay in the current view without covering the composer. */
#orbita-call-dock:not([hidden]){
 display:flex;align-items:center;justify-content:center;gap:5px;flex:none;
 height:46px;max-width:100%;padding:4px 6px;background:#191d2a;color:#f7f8ff;
 font:550 13px/1.15 var(--app-font,system-ui);letter-spacing:normal
}
#orbita-call-dock[hidden]{display:none!important}
#orbita-call-dock button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:0;min-height:34px;padding:5px 10px;font:inherit;color:inherit;border:none;border-radius:9px;background:#30364c;white-space:normal;cursor:pointer}
#orbita-call-dock [data-call=return]{color:#b0f6d9;background:transparent}
#orbita-call-dock [data-call=return]::before{content:"";width:7px;height:7px;border-radius:50%;background:#68e5b0;flex:none}
#orbita-call-dock[data-muted=true] [data-call=return]::before{background:#f4bb65}
#orbita-call-dock [data-call=leave]{color:#ffe5eb;background:#642e42}
#orbita-call-dock button:hover{filter:brightness(1.24)}
#orbita-call-dock button:focus-visible{outline:2px solid #b5bcff;outline-offset:1px}
#orbita-shell>#orbita-call-dock{position:sticky;top:0;z-index:40}
#orbita-shell>#orbita-call-dock:not([hidden])~#workspace-content #mesa-codex{height:calc(100dvh - var(--orbita-header) - 46px)}
#view-office.expanded>#orbita-call-dock{position:absolute;z-index:1700;top:max(env(safe-area-inset-top),6px);left:50%;transform:translateX(-50%);width:max-content;border-radius:14px}
#view-office .opanel>#orbita-call-dock{margin-inline:6px;font-size:12px;padding:2px}
#view-office .opanel>#orbita-call-dock button{padding-inline:6px}

/* A single message list and composer move between Chat and the live meeting. */
#view-office .oroom-chat,#view-office .orc{
 display:flex;flex:1;flex-direction:column;min-height:0;min-width:0;max-width:100%
}
#view-office .orc{gap:8px;padding-top:8px}
#view-office .orc [hidden]{display:none!important}
#view-office .orc-empty{
 flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
 padding-inline:10px;text-align:center;gap:6px;color:var(--muted);font-size:13px;line-height:1.48
}
#view-office .orc-empty strong{color:var(--ink);font-size:15px;font-weight:600}
#view-office .orc-empty span{max-width:26ch}
#view-office .orc-empty .oi{color:var(--accent);width:24px;height:24px;margin-bottom:4px}
#view-office .orc-log,#view-office .orc-files,#view-office .orc-feedback{
 overflow:auto;overscroll-behavior:contain;scrollbar-color:#4d5670 transparent;scrollbar-width:thin
}
#view-office .orc-log{
 flex:1;min-height:38px;padding:0 4px 3px 0;font-size:14px;line-height:1.46;
 overflow-wrap:anywhere;white-space:pre-wrap;user-select:text
}
#view-office .orc-log:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:8px}
#view-office .orc-line{margin-top:12px;padding-inline:3px}
#view-office .orc-line:first-child{margin-top:0}
#view-office .orc-line b{display:block;color:var(--active);font-size:12px;margin-bottom:3px;font-weight:620}
#view-office .orc-self{
 width:fit-content;max-width:93%;padding:8px 11px;margin-left:auto;background:#333b5a;border-radius:13px 13px 3px 13px
}
#view-office .orc-self b{color:#c8d0ff}
#view-office .orc-notice{font-size:12px;color:var(--muted)}
#view-office .orc-notice b{display:inline;color:inherit;margin-right:6px}
#view-office .orc-form{
 flex:none;display:grid;grid-template-columns:minmax(0,1fr);gap:6px;margin:0;padding:5px;border:1px solid #404861;
 border-radius:16px;background:#121623
}
#view-office .orc-form:focus-within,#view-office .orc-over .orc-form{border-color:var(--accent)}
#view-office .orc-over .orc-form{background:#222940;border-style:dashed}
#view-office .orc-compose{display:flex;gap:4px;align-items:flex-end;min-width:0}
#view-office .orc-compose button{
 flex:none;min-width:36px;min-height:36px;border-radius:50%;color:#cad1e7
}
#view-office .orc-compose [data-room-chat=send]{background:var(--accent);color:#171c3e}
#view-office .orc-compose [data-room-chat=send]:not(:disabled):hover{background:#d1d8ff;color:#171c3e}
#view-office .orc-compose .oi{stroke-width:2}
#view-office .oinfo .orc-input{
 flex:1;min-width:0;min-height:36px;max-height:clamp(56px,18cqh,138px);padding:8px 0;
 color:var(--ink);background:transparent;border:0;resize:none;outline:none;border-radius:0;
 font:inherit;font-size:14px;line-height:20px;overflow:auto;scrollbar-width:thin
}
#view-office .orc-files{display:grid;gap:5px;max-height:clamp(54px,22cqh,172px)}
#view-office .orc-files .attachment-chip{
 display:flex;flex-wrap:nowrap;min-width:0;align-items:center;background:var(--elev);border:0;border-radius:10px;
 padding:5px 7px;gap:8px;font-size:12px
}
#view-office .orc-files .attachment-chip img{width:36px;height:36px;object-fit:contain;flex:none;border-radius:6px}
#view-office .orc-files .attachment-chip span{flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;color:var(--ink)}
#view-office .orc-files .attachment-chip button{color:var(--accent);text-decoration:none;min-height:34px;font-size:12px}
#view-office .orc-feedback{flex:none;font-size:12px;color:var(--muted);max-height:60px;overflow-wrap:anywhere}
#view-office .orc-feedback:empty,#view-office .ocall .orc-empty{display:none}
#view-office .orc-feedback[data-error=true]{color:#ffbdc8}
#view-office .ocall .orc{padding-top:0}
#view-office .ocall .orc-log{flex:auto;max-height:clamp(84px,22cqh,200px);font-size:13px}
#view-office .ocall .orc-line{margin-top:7px}
#view-office .ocall .orc-line:first-child{margin-top:0}
@container roster (width < 320px){
 #view-office .orc-files .attachment-chip small{display:none}
}
@container roster (height < 310px){
 #view-office .orc-empty span,#view-office .orc-empty .oi{display:none}
}
@media (pointer:coarse),(max-width:840px){
 #view-office .oinfo .orc-input{min-height:40px;padding-block:10px;font-size:16px}
 #view-office .orc-compose button{min-width:40px;min-height:40px}
}
#view-office .oroom-chat-pane{display:flex;flex-direction:column;height:100%;min-height:0}
#view-office .oroom-chat-pane .orow{flex:none}
#view-office .oroom-chat-pane [hidden],#view-office .oroom-chat-pane .orow:not(:has(button:not([hidden]))){display:none}
#view-office .otabs [data-o=roomchat]{flex:.7}
@container roster (width < 355px){
 #view-office .otabs .oi{display:none}
 #view-office .otabs button{padding-inline:2px}
}
</style>
      <header class="ohead">
        <div class="obrand"><svg viewBox="0 0 30 30" fill="none" stroke="#b2baff" stroke-width="2" aria-hidden="true"><circle cx="15" cy="15" r="11"/><ellipse cx="15" cy="15" rx="18" ry="4.5" transform="rotate(-40 15 15)"/></svg><b>Órbita</b></div>
        <h1>Escritório</h1><div class="ostat" role="status"></div>
        <div class="oheadtools">
          <button class="obtn" data-go="agents" aria-label="Agentes" title="Agentes">${icon('group')}<span class="otext">Agentes</span></button>
          <button class="obtn" data-go="chat" aria-label="Conversas" title="Conversas">${icon('chat')}<span class="otext">Conversas</span></button>
          <span class="osplit"></span>${button('expand','expand','Abrir em tela cheia','','oopen')}
          <button class="osq" data-go="chat" aria-label="Sair do escritório" title="Sair do escritório">${icon('close')}</button>
        </div>
      </header>
      <div class="ogrid">
        <div class="oroom">
          <div class="opan" role="region" aria-label="Sala do escritório"><div class="oworld"></div></div>
          <nav class="otoolbar" aria-label="Visualização do escritório">
            <div class="ocluster">${button('pause','pause','Pausar movimento','Pausar')}${button('names','name','Mostrar nomes','Nomes')}</div>
            <div class="ocluster">${button('minus','minus','Diminuir zoom')}<button class="obtn opct" data-o="reset" title="Ajustar à tela" aria-label="Ajustar à tela">100%</button>${button('plus','plus','Aumentar zoom')}<span class="osplit"></span>${button('all','fit','Visão geral','Visão geral','ofit')}${button('expand','contract','Sair da tela cheia','Sair','ofull-close')}</div>
          </nav>
        </div>
        <aside class="opanel" aria-label="Equipe e reuniões">
          <div class="otabs"><button data-o="team">${icon('group')} Equipe</button><button type="button" data-o="roomchat">Chat</button><button data-o="meet">${icon('chat')} Reuniões<i class="meeting-dot" hidden></i></button></div>
          <button type="button" class="obtn primary" data-o="quickcall" style="margin:0 10px 6px;flex:none" title="Conversa contínua com o microfone e as vozes do ElevenLabs">Reunião por voz</button><div class="oinfo"></div>
        </aside>
      </div>`;
    const q=s=>root.querySelector(s),info=q('.oinfo'),world=q('.oworld'),pan=q('.opan');
    // The voice room belongs to the signed-in workspace. Its controls follow navigation.
    const dock=document.createElement('div');
    dock.id='orbita-call-dock';dock.hidden=true;
    dock.setAttribute('role','group');dock.setAttribute('aria-label','Reunião em andamento');
    dock.innerHTML='<button type="button" data-call="return" title="Voltar à reunião">Reunião</button><button type="button" data-call="mute">Silenciar</button><button type="button" data-call="leave">Encerrar</button>';
    const dockMic=dock.querySelector('[data-call=mute]');
    function syncDock(){
      if(workspaceEvents.signal.aborted)return;
      if(!call){dock.remove();return}
      const outside=root.hidden||currentView!=='office',full=root.classList.contains('expanded');
      const slot=outside?byId('orbita-shell'):full?root:q('.opanel');
      if(dock.parentElement!==slot)slot.insertBefore(dock,outside?byId('workspace-content'):full?null:info);
      dock.hidden=!outside&&!full&&mode==='meet'&&root.classList.contains('details');
      dockMic.disabled=!call.connected;
      dockMic.textContent=micOff||call.interrupted?'Ligar microfone':'Silenciar';
      dock.dataset.muted=String(micOff||!!call.interrupted);
    }
    listen(dock,'click',e=>{
      e.stopPropagation();
      if(!call)return;
      const action=e.target.closest('button')?.dataset.call;
      if(action==='leave')return endVoice();
      if(action==='mute')return call.mute();
      if(action==='return'){
        if(root.classList.contains('expanded'))expand(false);
        mode='meet';root.classList.add('details');show('office');info.scrollTop=0;
      }
    });
    workspaceEvents.signal.addEventListener('abort',()=>dock.remove(),{once:true});
    world.style.backgroundImage='url("'+root.dataset.scene+'")';
        // The room is framed in the 1536 × 1024 source photograph. All decoration
    // stays inside its coordinate system, behind the walking people and UI.
    function decorateOffice(world) {
      if (world.querySelector('.office-atmosphere')) return;
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      layer.setAttribute('class','office-atmosphere');
      layer.setAttribute('aria-hidden','true');
      layer.setAttribute('focusable','false');
      layer.setAttribute('viewBox','0 0 1536 1024');
      layer.setAttribute('preserveAspectRatio','none');
      layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;overflow:hidden';

      // Measure each glass face from its upper-left corner. Project the same
      // 150 × 90 artboard onto each screen including the two side-on displays.
      const display = (x, y, w, slope, h, content, dx=0) =>
        `<g transform="matrix(${w/150} ${slope/150} ${dx/90} ${h/90} ${x} ${y})">
          <rect width="150" height="90" rx="2" fill="url(#o-display)"/>
          <path d="M0 10H150M13 10V90" stroke="#7093c8" opacity=".36" stroke-width="1.6"/>
          <path d="M4 5h5m4 0h5m5 0h5M5 19h4m-4 9h4m-4 9h4m-4 9h4" stroke="#accfe8" stroke-width="3" opacity=".85"/>
          ${content}
          <rect width="150" height="90" rx="2" fill="url(#o-glass)"/>
        </g>`;
      const artwork = `
        <rect x="25" y="16" width="76" height="67" rx="2" fill="url(#o-art)"/>
        <circle cx="76" cy="35" r="13" fill="#fff0ae"/>
        <path d="M25 53L47 32 67 51 81 43 101 57V83H25Z" fill="#796bb4"/>
        <path d="M25 58L54 48 74 65 101 55V83H25Z" fill="#372f69"/>
        <path d="M25 73Q50 55 69 67T101 65V83H25Z" fill="#20345d"/>
        <path stroke="#b7caed" stroke-width="3" d="M110 20h29m-29 8h19m-19 34h32m-32 6h21m-21 6h27"/>
        <path stroke="#ff956d" stroke-width="13" d="M110 44h15"/><path stroke="#9c94ff" stroke-width="13" d="M127 44h15"/>`;
      const editor = `
        <path stroke="#b5b4ff" stroke-width="4" d="M22 20h50m-39 18h34M33 47h22M22 74h33"/>
        <path stroke="#76e9c8" stroke-width="4" d="M34 29h27m12 9h34m-61 18h43m-57 9h77"/>
        <path stroke="#ffb68e" stroke-width="4" d="M66 29h27M60 47h36M61 74h24"/>
        <path stroke="#7790bb" stroke-width="4" d="M125 21h15m-15 9h11m-11 9h13m-13 9h6"/>
        <path stroke="#fff" stroke-width="3" d="M91 70v9" class="oe-caret"/>`;
      const sound = `
        <path stroke="#98bdec" stroke-width="3" d="M21 18h43m59 0h16"/>
        <path stroke="#354b73" stroke-width="1.8" d="M22 50h118M22 75h118"/>
        ${[5,11,25,15,7,11,4,10,18,22,8,14,5,12,8,18,16,5,7,12].map((v,i)=>
          `<path d="M${23+i*6} ${50-v}v${v*2}" stroke="${i<12?'#68ecd3':'#8c95ff'}" stroke-width="4"/>`).join('')}
        <path class="oe-seek" d="M29 24v55" stroke="#fbdf9e" stroke-width="3"/>`;
      const chart = `
        <path stroke="#586b90" stroke-width="1.5" d="M23 25h116M23 49h116M23 74h116"/>
        <path d="M24 66L38 58 54 65 70 42 83 49 103 31 118 41 137 22V74H24Z" fill="url(#o-chart)"/>
        <path d="M24 66L38 58 54 65 70 42 83 49 103 31 118 41 137 22" stroke="#63f1c4" stroke-width="4" fill="none"/>
        <path d="M24 52L38 42 54 50 70 61 83 55 103 59 118 52 137 48" stroke="#a69dff" stroke-width="3" fill="none"/>`;
      const steam = (x,y,delay) => `<g transform="translate(${x} ${y})" fill="none" stroke="#fffaf0" stroke-linecap="round">
        <path class="oe-steam" style="animation-delay:${delay}s" d="M-2 0q-4-4 0-9t0-9" stroke-width="1.8"/>
        <path class="oe-steam" style="animation-delay:${delay-2.4}s" d="M1 0q4-6 0-10t0-10" stroke-width="1.45"/></g>`;

      layer.innerHTML = `<style>
        .office-atmosphere .oe-steam{opacity:0}
        @media (prefers-reduced-motion:no-preference){
          .office-atmosphere .oe-seek{animation:oe-seek 12s linear infinite}
          .office-atmosphere .oe-cut{animation:oe-cut 16s linear -4s infinite}
          .office-atmosphere .oe-steam{animation:oe-steam 4.8s ease-out infinite}
          .office-atmosphere .oe-caret{animation:oe-caret 2.6s ease-in-out infinite alternate}
          @keyframes oe-cut{0%{transform:translateX(0);opacity:0}3%,97%{opacity:1}100%{transform:translateX(62px);opacity:0}}
          @keyframes oe-seek{0%{transform:translateX(0);opacity:0}4%,96%{opacity:1}100%{transform:translateX(103px);opacity:0}}
          @keyframes oe-caret{0%,20%{opacity:1}80%,100%{opacity:.1}}
          @keyframes oe-steam{0%{transform:translate(0,0) scale(.75);opacity:0}28%{opacity:.65}100%{transform:translate(4px,-18px) scale(1.18);opacity:0}}
        }
      </style>
      <defs>
        <linearGradient id="o-display" x2=".16" y2="1"><stop stop-color="#151d35"/><stop offset="1" stop-color="#253153"/></linearGradient>
        <linearGradient id="o-glass" x2="1" y2=".6"><stop stop-color="#d6e5ff" stop-opacity=".03"/><stop offset=".58" stop-color="#d6e5ff" stop-opacity=".04"/><stop offset=".59" stop-color="#ffdfbb" stop-opacity=".14"/><stop offset="1" stop-color="#ffdfbb" stop-opacity=".07"/></linearGradient>
        <linearGradient id="o-art" x2="0" y2="1"><stop stop-color="#ffc475"/><stop offset=".65" stop-color="#f67879"/></linearGradient>
        <linearGradient id="o-chart" x2="0" y2="1"><stop stop-color="#49dfbd" stop-opacity=".72"/><stop offset="1" stop-color="#49dfbd" stop-opacity=".05"/></linearGradient>
        <radialGradient id="o-lamp"><stop stop-color="#fffdeb" stop-opacity=".65"/><stop offset=".48" stop-color="#ffda84" stop-opacity=".26"/><stop offset="1" stop-color="#ffdba2" stop-opacity="0"/></radialGradient>
      </defs>
      ${display(164.4,320,46,-13.8,28.3,artwork)}
      ${display(253.7,292.6,41.2,-13.9,27.3,editor)}
      ${display(990.1,294,45.5,-9.2,28.7,sound)}
      ${display(602.3,510.3,15.1,15.6,26.4,editor,-.4)}
      ${display(943.7,501.4,17.6,15,26.4,chart,-.5)}
      ${display(541.2,754.9,48.9,-6.5,27.1,editor,-.2)}
      ${display(851.3,750.5,44.8,-6.1,27.3,chart,.1)}
      <g transform="translate(869 311.5) skewY(-2.6)">
        <path class="oe-cut" d="M0 0l4 0-2 3v15.5V3Z" fill="#fffafa" stroke="#ffcb68" stroke-width="1.25"/>
      </g>
      <circle cx="338.8" cy="762" r="42" fill="url(#o-lamp)"/>
      <ellipse cx="1180" cy="63" rx="60" ry="27" fill="url(#o-lamp)"/>
      <ellipse cx="1239" cy="757" rx="48" ry="16" fill="url(#o-lamp)" opacity=".48"/>
      ${steam(585,530,-.5)}${steam(823,776,-2.4)}`;
      world.prepend(layer);
    }

        // Character art in 100-unit rigs. The origin of each foot is the centre of the sole.
    const officeCast = [
      // complexion, hair colour, cut, top, trousers, accessories
      [1,1,'wave','294677','b79067','glasses badge blazer messenger'],
      [3,0,'afro','eda329','313456','stud blazer tablet'],
      [3,1,'locks','23634f','3b3a47','beard hood phones bag'],
      [1,2,'bun','f4e6ca','b24f30','hoop glasses mug'],
      [1,0,'curls','243e63','c39e77','beard laptop'],
      [1,1,'long','246443','234a3d','hoop blazer badge tablet'],
      [1,1,'crop','b34825','30416a','glasses beard phones bag blazer'],
      [3,0,'braids','f9e2b3','dba673','hoop blazer tablet'],
      [0,2,'sweep','76aade','203352','badge mug'],
      [3,0,'puff','ed9526','435b8d','glasses tablet bag'],
      [3,0,'crop','537457','42425e','beard blazer bag laptop'],
      [1,1,'bun','3c4b72','e1bc96','phones hood bag'],
      [1,1,'wave','273b61','c28c52','glasses beard blazer messenger tablet'],
      [2,1,'afro','b64925','2b3355','hoop badge mug'],
      [1,1,'curls','2f614e','303753','beard bag laptop'],
      [3,0,'braids','eee0b8','b63d27','glasses hoop tablet'],
      [1,1,'wave','f3a721','233453','hood bag phones beard'],
      [1,1,'long','20694c','e7cf99','glasses hoop blazer tablet'],
      [3,0,'crop','528bc3','293c5a','beard blazer bag mug'],
      [0,3,'afro','f5dfb6','273453','stud messenger blazer tablet'],
      [1,1,'bun','eee4cc','2e426a','glasses bag beard laptop'],
      [1,4,'long','344a77','4c6348','phones hood bag'],
      [3,0,'crop','293d63','2b354c','badge blazer beard messenger'],
      [2,0,'afro','e59f2f','253252','hoop blazer tablet'],
      [1,1,'sweep','eee0c3','305143','glasses cap hood bag tablet']
    ];
    const officeRigs = new WeakMap();
    function officePerson(index, copy='') {
      const slot=index%officeCast.length, [tone,hue,cut,cloth,pants,wear]=officeCast[slot];
      const skin=['ffd1aa','eda471','ca784d','985537'][tone];
      const hair=['281c25','462923','723723','a94222','d0954f'][hue];
      const props=wear.split(' '),has=word=>props.includes(word);
      const id='oRig'+index+'-'+String(copy).replace(/[^a-z0-9]/gi,'');
      const ref=name=>'url(#'+id+name+')';
      const mix=(hex,k)=>'#'+hex.match(/../g).map(x=>{
        const c=parseInt(x,16);
        return Math.round(k>0?c+(255-c)*k:c*(1+k)).toString(16).padStart(2,'0')
      }).join('');
      const edge='#28171bd9';
      const grad=(key,c,shine=.28,depth=.47)=>`<radialGradient id="${id+key}" cx=".65" cy=".23" r=".8"><stop stop-color="${mix(c,shine)}"/><stop offset=".52" stop-color="#${c}"/><stop offset="1" stop-color="${mix(c,-depth)}"/></radialGradient>`;
      const e=(x,y,rx,ry,color,stroke='none',sw=.75)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" stroke="${stroke}" stroke-width="${sw}"/>`;
      const p=(d,color,stroke='none',sw=.75)=>`<path d="${d}" fill="${color}" stroke="${stroke}" stroke-width="${sw}"/>`;
      const l=(d,stroke,sw=1)=>p(d,'none',stroke,sw);
      const c=ref('skin'),h=ref('hair'),s=ref('shirt'),tr=ref('trousers');
      const leather=has('messenger')?'#88452d':'#26304a';
      const dark=mix(hair,-.5),highlight=mix(hair,(cut==='braids'||cut==='locks') ? .14 : .34);
      const curls=(x,y,rx,ry,r,start,end,n)=>Array.from({length:n},(_,j)=>{
        const a=start+(end-start)*j/(n-1),b=r*(.9+.13*Math.sin(j*4+slot));
        return e((x+rx*Math.cos(a)).toFixed(1),(y+ry*Math.sin(a)).toFixed(1),b.toFixed(1),b.toFixed(1),h)
      }).join('');
      const bun=cut==='bun'||cut==='puff',long=cut==='long',locks=cut==='locks',braids=cut==='braids';
      const backHair=long?p('M-15 32 Q-24 36 -20 43 C-19 48 -28 50 -22 55 Q-19 61 -10 57 L13 55 C23 56 20 43 17 39 L13 25Z',h,edge)
        :braids?Array.from({length:6},(_,j)=>l('M'+(-7-j*1.7)+' 26 q-4 7 -2 '+(26+j%3*3),mix(hair,(j%3)*.067),3)+e(-9-j*1.7,49+j%3*3,1.8,2,'#e5ab43')).join(''):'';
      const baseHair=cut==='afro'?e(-2,27,23,20,h,edge)+curls(-2,29,19,16,5,.6,5.95,17)
        :long?p('M-14 43 C-23 32 -20 7 -4 10 Q15 4 19 23 L17 44Z',h,edge)
        :e(-2,26,17.5,17.3,h,edge);
      let fringe='';
      if(locks||braids){
        fringe=(locks?curls(-13,14,8,5,4,0,5.8,9):'')+
          p('M-16 32 Q-21 19 -11 13 Q2 3 15 16 Q2 12 -6 26 L-11 34Z',h)+
          [-1,0,1,2].map((j)=>l('M-15 '+(26+3*j)+' Q-5 '+(9+3*j)+' '+(8+j)+' '+(11+2*j),highlight,1.3)).join('');
      }else if(cut==='afro'||cut==='curls'||cut==='crop'||cut==='puff'){
        fringe=curls(-2,23,14,10,cut==='crop'?3.3:4.2,3.07,5.85,11)+
        (cut==='puff'?l('M-16 26 Q-11 9 12 17','#ffb327',3.8):'');
      }else{
        fringe=p('M-14 34 C-23 15 -6 8 1 10 Q12 8 16 18 Q11 15 7 17 C-2 27 -8 20 -11 32Z',h)+
           l('M-15 24 Q-8 13 3 13 M-13 25 Q-4 18 4 16',highlight,.85);
        if(cut==='wave')fringe+=p('M-12 21 C-17 4 -3 13 0 8 Q11 4 14 14 Q11 13 5 17 Q-5 23 -12 21Z',h)+l('M-8 14 Q-5 16 4 11',highlight,1.1);
        if(long)fringe+=p('M-13 20 Q-23 31 -16 39 Q-12 45 -19 47 C-9 52 -5 43 -11 37 Q-16 32 -7 24Z',h)+l('M-14 24 Q-19 31 -13 38 Q-9 44 -14 46',highlight,1.1);
      }
      const eyes=[[-2.5,29,3.7],[10.25,28.25,3.1]].map(([x,y,r])=>
        l(`M${x-r-.5} ${y-5.8} q${r+.6} -2.2 ${2*r} -.1`,dark,1.55)+
        e(x,y,r+.6,3.7,'#fff9e8')+e(x+.73,y,r-.05,3.65,'#5f3326')+
        e(x+.98,y-.4,r-.65,3.15,'#1e1416')+e(x+2,y-1.9,1.1,1.15,'#fff')+
        l(`M${x-r-.8} ${y-.4} Q${x-.5} ${y-7} ${x+r+.5} ${y-1}`,dark,1.12)
      ).join('');
      const specs=has('glasses')?l('M-13 29 L-9 28.4 M3.7 28.8 Q4.7 27.4 5.5 28.3','#241b22',1.55)+
        e(-2.6,29,6.55,5.8,'#b0deff14','#201620',1.5)+e(10.7,28.4,5.46,5.3,'#c1ecff17','#201620',1.5)+l('M-7 26 L-5 25 M8 25 L10 24','#fffc',.9):'';
      const head=`<g class="ohd">
        ${bun?e(-10,12,9.8,8.5,h,edge)+l('M-17 11 Q-11 5 -7 8',highlight,1.3):''}
        ${baseHair}
        ${e(1.2,28,15.8,16.2,c,edge)}
        ${e(-12.3,31.3,4,5,c)+e(-12.4,31,1.5,2.6,'#9f362d68')}
        ${has('beard')?p('M-10 30 Q-6 37 1 35 Q4 33 10 34 Q15 34 16.7 30 Q17 43 8 44 Q-6 47 -10 30',h):e(-5.4,34.1,4.4,2.4,'#e25f493d')+e(13.4,32.9,2.4,1.5,'#e25f4940')}
        ${fringe}
        ${has('cap')?p('M-18 26 Q-21 5 -4 7 Q13 4 16 20 L-10 27Z','#31604a',edge)+l('M-16 24 Q4 17 15 19','#54805f',5)+l('M-9 19 Q-8 11 -4 9','#86ad78',1):''}
        <g class="oeyes">${eyes}</g>
        ${e(5.5,32.6,1.9,1.1,mix(skin,-.23))+e(6,31.8,1.45,1,mix(skin,.24))}
        <g class="olips">${p('M.8 36.6 Q6 38 11 35.8 Q7 43 .8 36.6Z','#702524','#421a19',.45)+p('M1.4 36.9 Q6 38.1 10.4 36.2 Q7 39.4 1.4 36.9Z','#fff8ed')}</g>
        ${specs}
        ${has('stud')?e(-12,35,1.4,1.5,'#ffdd72'):has('hoop')?e(-12,37.7,2.1,3.7,'none','#ffd770',1.6):''}
        ${has('phones')?l('M-16 29 Q-15 8 2 9 Q12 9 16 20','#c3c2c9',2.6)+e(-14.4,31,5.5,6.7,'#352d36',edge)+e(-15,30.6,4.2,5.2,ref('metal'),'#dbcfc6'):''}
      </g>`;

      const bag=has('bag')||has('messenger');
      const backpack=bag?p('M-5 48 Q-21 42 -22 56 L-21 65 Q-19 72 -10 70 L-5 69Z',leather,edge)+l('M-18 55 Q-16 49 -12 50 M-20 62 L-15 62','#efdecb70',1.2):'';
      const body=p('M-10 45 Q-1 39 10 45 C14 48 12 63 11 69 Q1 72 -11 69 L-13 51 Q-13 47 -10 45Z',s,edge)+
        (has('hood')?l('M-11 46 Q1 57 11 45',mix(cloth,-.33),4)+l('M0 50 L-1 57 M5 50 L6 58','#fff1d1',1.2)
          :has('blazer')?p('M0 42 L8 42 L10 68 L-1 68Z','#fdf2dd')+
             p('M-6 44 L0 43 L1 63 L-6 52 L-3 50Z',mix(cloth,-.28))+p('M7 43 L9 44 L11 51 L9 53 L10 62Z',mix(cloth,-.28))
          :p('M-3 43 L3 43 L8 43 L7 50 L3 47 L0 50Z',mix(cloth,-.22))+
            l('M3 47 L4 67',mix(cloth,-.18),.95)+[51,56,61].map(y=>e(4,y,.62,.7,'#fff7')).join(''))+
        e(1,43.6,5,3.6,c)+l('M-9 68 Q-3 70 10 68','#33212c55',1.25)+
        (bag?l('M-14 47 Q-6 38 -6 55 L-10 66',leather,3.3)+l('M-12 46 Q-7 41 -6 51','#fffcad5e'):'')+
        (has('badge')?l('M-5 43 L3 57 L8 44','#263349',1.5)+p('M0 56 L7 56 L7 64 L0 64Z','#ffffff','#625969')+l('M1.5 58 L5.5 58','#09658d',1.6)+l('M1.5 61 L5 61','#b6bac6'):'');
      const arm=(back)=>{
        const x=back?10:-10;
        const held=back&&(has('tablet')||has('laptop')||has('mug'));
        const tint=back?mix(cloth,-.17):s;
        return `<g class="${back?'ofar':'onear'}">
          ${l('M'+x+' 49 q'+(back?6:-3)+' 7 '+(back?5:-2)+' 12',edge,11)}
          ${l('M'+x+' 49 q'+(back?6:-3)+' 7 '+(back?5:-2)+' 12',tint,9.6)}
          ${l('M'+(x+1)+' 50 q1 2 1 4','#fff5',1.1)}
          ${held ? l('M15 61 Q20 62 20 56',c,7)+
            (has('mug')?p('M13 50 H24 L22 63 H15Z','#f6eed6',edge)+l('M14 51 H24','#352929',3.6)+l('M15 56 H23','#ac6232',4.4):
              p(has('laptop')?'M0 63 L4 48 L26 48 L22 64Z':'M9 63 L12 46 L25 46 L22 63Z',ref('metal'),edge)+e(16,55,2,2.2,'#fff8'))+e(22,59,3.6,4,c,edge)
          :'<g class="oforearm">'+l(back?'M15 61 L18 68':'M-12 61 L-10 68',has('hood')?tint:c,7.4)+
          l(back?'M12 62 L19 60':'M-15.8 62 L-8.5 61',mix(cloth,-.38),3)+
          e(back?18:-9.6,69,4.15,4.4,c,edge)+e(back?15.5:-6.5,68,1.9,2.3,c)+'</g>'}
        </g>`;
      };
      const leg=(back)=>{
        const x=back?5:-5,y=back?97:100;
        return `<g class="${back?'orleg':'olleg'}">
          <path d="M${x} 69 L${x} 80 L${x} ${y-6}" fill="none" stroke="${edge}" stroke-width="12.5"/>
          <path d="M${x} 69 L${x} 80 L${x} ${y-6}" fill="none" stroke="${back?mix(pants,-.23):tr}" stroke-width="11.2"/>
          <g transform="translate(${x} ${y})">
            ${p('M-6 -7 L5 -7 Q13 -6 12 -1 Q10 .4 -6 -.2 Q-7 -4 -6 -7Z',ref('shoe'),edge)}
            ${l('M-5 -2 Q4 -1.3 11 -2.3','#fff9ed',1.6)+l('M3 -6 L1 -4 M6 -6 L4 -4',mix(cloth,-.28),1.24)}
            ${p('M-6 -10 Q0 -9 5.7 -10 L5.6 -6 Q0 -5.3 -5.5 -6Z',mix(pants,-.15)) + l('M-4 -7 L4 -7',mix(pants,.24),.52)}
          </g>
        </g>`;
      };
      return `<svg class="oactor" viewBox="-32 0 64 100" preserveAspectRatio="xMidYMax meet" overflow="visible" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
        <defs>
          ${grad('skin',skin,.26,.42)+grad('hair',hair,.16,.49)+grad('shirt',cloth,.28,.44)+grad('metal','817e85',.45,.48)+grad('shoe',slot%5===1?'413e4b':'f5eadd',.2,.3)}
          <linearGradient id="${id}trousers" gradientUnits="userSpaceOnUse" y1="65" y2="95" x1="-2" x2="2"><stop stop-color="${mix(pants,-.24)}"/><stop offset=".55" stop-color="${mix(pants,.08)}"/><stop offset="1" stop-color="${mix(pants,-.15)}"/></linearGradient>
          <radialGradient id="${id}floor"><stop stop-color="#301705" stop-opacity=".53"/><stop offset=".65" stop-color="#532810" stop-opacity=".27"/><stop offset="1" stop-color="#421505" stop-opacity="0"/></radialGradient>
        </defs>
        ${e(-4,98,28,5.7,ref('floor'))}
        <g class="person">
          <g class="ocontact">${e(7,96.8,14,3,ref('floor'))+e(-3,99.5,14,3,ref('floor'))}</g>
          ${leg(true)+leg(false)}
          <g class="ocore">
            ${backHair+backpack+arm(true)+body+arm(false)+head}
          </g>
        </g>
      </svg>`;
    }

    // The gait clocks from displacement, not elapsed time. During support the sole offsets
    // the travel of the button one for one. During swing it clears the ground and advances.
    function poseOfficePerson(el,dx,dy,distance,walking,talking,now,length,progress) {
      let rig=officeRigs.get(el);
      if(!rig){
        const pick=sel=>el.querySelector(sel),foot=cls=>[...pick(cls).children];
        if(!pick('.oactor'))return;
        const i=+el.dataset.slot||0, props=officeCast[i%officeCast.length][5];
        rig={i,prop:/tablet|mug|laptop/.test(props),face:1,person:pick('.person'),body:pick('.ocore'),
          legs:[foot('.orleg'),foot('.olleg')],shadows:foot('.ocontact'),hands:[pick('.ofar'),pick('.onear')],
          elbow:pick('.onear .oforearm'),eyes:pick('.oeyes'),lips:pick('.olips'),head:pick('.ohd'),dist:distance,phase:(i*.287)%1};
        officeRigs.set(el,rig);
      }
      const walk=Math.min(1,Math.max(0,+walking||0)),speech=Math.min(1,Math.max(0,+talking||0));
      const prev=rig.face;
      if(Math.abs(dx)>.07)rig.face=Math.sign(dx);
      const f=rig.face;
      const round=n=>Math.round(n*100)/100;
      const turn=(node,a,x,y)=>node.setAttribute('transform',`rotate(${round(a)} ${x} ${y})`);
      if(prev!==f||!rig.ready)rig.person.setAttribute('transform','scale('+f+' 1)');
      const time=now/1000+rig.i*.631;
      const blink=now>0 && time%4.36<.115;
      if(blink!==rig.blink){
        rig.eyes.setAttribute('transform',blink?'translate(0 26.68) scale(1 .08)':'scale(1)');
        rig.blink=blink;
      }
      if(!walk&&!speech&&rig.idle&&prev===f){rig.dist=distance;return}
      rig.idle=!walk&&!speech;
      rig.ready=true;
      const height=+el.dataset.bodyHeight||parseFloat(el.style.getPropertyValue('--size'))*10||120;
      const cycle=62;
      if(distance>=rig.dist)rig.phase=(rig.phase+(distance-rig.dist)*100/(height*cycle))%1;
      rig.dist=distance;
      // Even half-steps bookend the route. A step starts and finishes with the
      // passing foot above the next contact, so the other foot remains planted
      // throughout acceleration and braking. All anchors are in floor units.
      let beat=rig.phase*Math.PI*2,step;
      if(walk&&length>0&&Number.isFinite(progress)){
        // Choose cadence once per route, using the same perspective as the aisle.
        const baseHeight=height-.047*dy*progress;
        const spans=Math.max(1,Math.round(length/(baseHeight*.30)+.000001));
        const half=.5*length/spans;
        const k=Math.min(spans,Math.floor(.5+progress/(2*half)));
        const start=k===0,end=k===spans;
        const a=start?0:(2*k-1)*half,b=end?length:(2*k+1)*half;
        const t=Math.max(0,Math.min(1,(progress-a)/(b-a)));
        const plant=k*2*half;
        const previous=Math.max(0,plant-2*half),next=Math.min(length,plant+2*half);
        // Smooth the moving foot in world space, independent of how quickly
        // the actor changes speed or the time between frames.
        const ease=t*t*(3-2*t),swing=previous+(next-previous)*ease;
        const ankle=(at)=>((at<.01||at>length-.01) ? .05 : .028)*(baseHeight+.047*dy*at);
        const supportWidth=ankle(plant),swingWidth=ankle(previous)*(1-ease)+ankle(next)*ease;
        step={support:k%2,plant,swing,t,swingWidth,supportWidth,strength:Math.min(1,half/(baseHeight*.145))};
        beat=(k+(start ? .5+t*.5:end?t*.5:t))*Math.PI;
      }
      const weight=walk*(step?.strength??1);
      const bounce=(Math.cos(2*beat)*1.1+.15)*weight;
      for(let i=0;i<2;i++){
        const side=i?-1:1;
        const t=(rig.phase+.5*i)%1, inAir=step?i!==step.support:t>.5, swing=step?step.t:t*2-1;
        const arc=inAir?Math.sin(Math.PI*swing):0;
        const advance=step?((inAir?step.swing:step.plant)-progress)*100/height
          :(inAir?-Math.cos(Math.PI*swing):1-4*t)*cycle*.25*walk;
        const hipX=side*(5-2.1*walk), hipY=68+bounce;
        const stance=step?side*(inAir?step.swingWidth:step.supportWidth)*100/height:hipX;
        const x=stance+advance*Math.abs(dx);
        const floor=(i?100:97)+advance*dy;
        const lift=arc*8.3*(step?step.strength:walk);
        const y=floor-lift, kneeY=(hipY+y-6)*.5;
        const kneeX=(hipX+x)*.5+1.5+(arc*6+1.3)*weight;
        const path=`M${round(hipX)} ${round(hipY)} Q${round(kneeX)} ${round(kneeY-1)} ${round(kneeX)} ${round(kneeY)} L${round(x)} ${round(y-7)}`;
        const [edge,trousers,shoe]=rig.legs[i];
        edge.setAttribute('d',path);trousers.setAttribute('d',path);
        const tilt=(inAir?19*Math.sin(2*Math.PI*swing):0)*walk;
        shoe.setAttribute('transform',`translate(${round(x)} ${round(y)}) rotate(${round(tilt)})`);
        const shadow=rig.shadows[i];
        shadow.setAttribute('cx',round(x+2));shadow.setAttribute('cy',round(floor-.3));
        shadow.setAttribute('opacity',round(1-arc*.84*(step?step.strength:walk)));
        const gesture=i?17+11*Math.sin(time*4):10+8*Math.cos(time*4);
        const sway=side*26*Math.cos(beat)*weight;
        turn(rig.hands[i],(i||!rig.prop)?sway-gesture*speech:4*Math.cos(beat)*walk-6*speech,side*10,49);
      }
      turn(rig.elbow, -weight*(17+11*Math.cos(beat)) -speech*(57+16*Math.sin(time*5+1)), -12,61);
      rig.body.setAttribute('transform',`translate(0 ${round(bounce)}) rotate(${round(walk*2.3)} 0 68)`);
      turn(rig.head,(-1.4+.85*Math.cos(beat))*walk+(3.9*Math.sin(time*6)-2)*speech,2,43);
      const open=round(1+(el.dataset.volume!==undefined?+el.dataset.volume:speech*(.55+.45*Math.cos(time*23))));
      rig.lips.setAttribute('transform',`translate(0 ${round(37*(1-open))}) scale(1 ${open})`);
    }

        // Coordinates denote the point between the shoes on the 1500 × 1000 floor.
    // Keep each walk inside its clear aisle, in front of the desks and rugs.
    const officeAisles=[
      [[92,247],[350,255],[520,229],[740,253],[934,235],[1198,250],[1389,241]],
      [[142,459],[331,440],[553,467],[702,443],[923,459],[1118,433],[1362,455]],
      [[119,696],[349,680],[522,692],[735,670],[896,694],[1119,676],[1363,663]],
      [[474,930],[729,902],[997,932],[1328,945]]
    ];
    const spots=officeAisles.flat().map(([x,y])=>[x/15,y/10]);
    const updateOfficeMotion=(()=>{
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      const signal=workspaceEvents.signal;
      let actors=[],aisles=[],jobs=[],raf=0,lastFrame=0,clock=0,roomWidth=0,relay,transfer;
      let seed=74913;
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
      const visible=()=>!signal.aborted&&!document.hidden&&currentView==='office'&&!root.hidden;
      const moving=()=>visible()&&!reduced.matches&&root.dataset.paused!=='true';
      const set=(el,key,value)=>{if(el.dataset[key]!==value)el.dataset[key]=value};
      const size=y=>98+y*.047;
      // Hold only the target under the cursor, finger or keyboard focus. A
      // touchscreen's synthetic hover must not leave an actor pinned after tap.
      let hovered,pressed,focused;
      const seat=e=>e.target.closest?.('.oseat');
      const held=a=>a.el===hovered||a.el===pressed||a.el===focused;
      world.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')hovered=seat(e)},{signal});
      world.addEventListener('pointerout',e=>{
        if(e.pointerType==='mouse'&&!hovered?.contains(e.relatedTarget))hovered=null;
      },{signal});
      world.addEventListener('pointerdown',e=>{pressed=seat(e)},{signal});
      const release=()=>{pressed=null};
      for(const event of ['pointerup','pointercancel'])document.addEventListener(event,release,{capture:true,signal});
      world.addEventListener('focusin',e=>{focused=e.target.matches(':focus-visible')?seat(e):null},{signal});
      world.addEventListener('focusout',()=>{focused=null},{signal});
      const observer=new ResizeObserver(entries=>{
        roomWidth=entries[0].contentRect.width;
        if(visible())layoutLabels(true);
      });
      observer.observe(world);
      function reset(names){
        actors=[];jobs=[];seats.length=0;clock=0;
        // The browser-only workspace can have just eight members. Space its
        // four pairs across the room rather than filling only the back wall.
        const plan=names.length<=8?[
          [[168,246],[471,229]],[[881,445],[1182,463]],
          [[318,685],[639,674]],[[960,917],[1290,941]]
        ]:names.length<=25?officeAisles:officeAisles.map((row,i)=>{
          const count=row.length+Math.floor((names.length-25+3-i)/4);
          return Array.from({length:count},(_,j)=>[row[0][0]+j*(row.at(-1)[0]-row[0][0])/(count-1),row[j%row.length][1]]);
        });
        aisles=plan.map((row,lane)=>{
          const people=[];
          for(const [x,y] of row){
            const i=actors.length;
            if(i>=names.length)break;
            const el=world.querySelector('[data-slot="'+i+'"]');
            if(!el)break;
            const a={el,tag:el.querySelector('.tag'),name:names[i],x,y,homeX:x,homeY:y,dx:people.length%2?-1:1,dy:0,
              step:0,travel:0,voice:0,active:false,job:null,lane,index:i,tagWidth:0};
            actors.push(a);people.push(a);seats.push([a.name,x/15,y/10-6]);
          }
          return people;
        });
        for(const [i,row] of aisles.entries()){
          row.next=(i===0?0:(i===2 ? .32 : 1+random()*2));
          row.stroll=[2.1,.24,1.8,1.03][i];
          row.turn=i===0?0:Math.max(0,Math.floor(random()*(row.length-1)));
          row.count=0;
        }
      }

      // Each aisle has a reservation for a visit. Visitors remain between their
      // neighbours, so two people never cross through each other. A second,
      // independent walk can take place in another part of a long aisle.
      function visit(row){
        if(row.length<2||clock<row.next)return;
        if(jobs.filter(j=>!j.leaving).length>=2)return;
        for(let n=0;n<row.length-1;n++){
          const i=(row.turn+n)%(row.length-1);
          const l=row[i],r=row[i+1];
          if(l.job||r.job||l.active||r.active||held(l)||held(r))continue;
          const gap=r.x-l.x;
          const closer=Math.max(0,gap-(112+l.y*.03));
          const leftShare=row.count===0&&l.index===0 ? .86 : (random()<.5 ? .12 : .80)+random()*.08;
          const midY=(l.y+r.y)/2;
          const job={row,l,r,meet:0,first:leftShare>.5?l:r};
          l.job=r.job=job;
          go(l,l.x+closer*leftShare,midY-5);
          go(r,r.x-closer*(1-leftShare),midY+5);
          jobs.push(job);
          row.turn=(i+1+Math.floor(random()*2))%(row.length-1);
          row.count++;
          row.next=clock+7+random()*6;
          return;
        }
      }
      // Occasional short walks along the unoccupied part of an aisle.
      // Reserve the destination gap so neighbours cannot head into it together.
      function stroll(row){
        if(row.length<3||clock<row.stroll||row.some(a=>a.solo))return;
        row.stroll=clock+.6;
        const index=Math.floor(random()*row.length);
        for(let n=0;n<row.length;n++){
          const i=(index+n)%row.length,a=row[i];
          if(a.job||a.active||held(a))continue;
          const dir=random()<.5?1:-1;
          for(const side of [dir,-dir]){
            const b=row[i+side];
            if(!b||b.solo||b.active)continue;
            const space=Math.abs(a.homeX-b.homeX)-132;
            if(space<60)continue;
            const distance=space*(.76+random()*.24);
            const y=a.homeY+(b.homeY-a.homeY)*distance/(space+132);
            a.solo={until:0,back:false};a.job=a.solo;
            go(a,a.homeX+distance*side,y);
            row.stroll=clock+3+random()*3;
            return;
          }
        }
      }
      function go(a,x,y){
        const distance=Math.hypot(x-a.x,y-a.y);
        if(distance<1){a.path=null;return}
        a.path={x:a.x,y:a.y,u:x,v:y,length:distance,elapsed:0,
          progress:0,duration:Math.max(.45,distance/(56+a.y*.032)+.24)};
      }
      function walk(a,dt){
        const path=a.path;
        if(!path||held(a)){a.travel=0;return}
        path.elapsed=Math.min(path.duration,path.elapsed+dt);
        // Short acceleration, constant ground speed, then a short braking step.
        // Gait phase is driven by actual travelled distance, independent of FPS.
        const t=path.elapsed/path.duration,k=Math.min(.3,.21/path.duration);
        const s=(t<k?t*t/(2*k):t>1-k?1-k-(1-t)*(1-t)/(2*k):t-k/2)/(1-k);
        path.progress=path.length*s;
        const x=path.x+(path.u-path.x)*s,y=path.y+(path.v-path.y)*s;
        a.dx=(path.u-path.x)/path.length;
        a.dy=(path.v-path.y)/path.length;
        a.step+=Math.hypot(x-a.x,y-a.y);
        a.x=x;a.y=y;
        a.travel=clamp(Math.min(t,1-t)/k,0,1);
        if(t>=1){a.path=null;a.travel=0}
      }
      function gaze(a,b){
        const d=Math.hypot(b.x-a.x,b.y-a.y)||1;
        a.dx=(b.x-a.x)/d;a.dy=(b.y-a.y)/d;
        if(Math.abs(a.dx)<.08)a.dx=b.x<a.x?-.08:.08;
      }
      function leave(j){
        j.leaving=true;
        for(const a of [j.l,j.r])go(a,a.homeX,a.homeY);
      }
      function advance(dt){
        clock+=dt;
        for(const a of actors){a.social=false;a.voice=0}
        for(const row of aisles)visit(row);
        for(const row of aisles)stroll(row);
        for(const a of actors){
          walk(a,dt);
          if(a.solo&&!a.path){
            if(a.solo.back){a.job=a.solo=null;continue}
            if(!a.solo.until)a.solo.until=clock+.75+random()*1.1;
            if(!a.active&&clock>=a.solo.until){
              a.solo.back=true;
              go(a,a.homeX,a.homeY);
            }
          }
        }
        for(let i=jobs.length-1;i>=0;i--){
          const j=jobs[i],{l,r}=j;
          if(j.leaving){
            if(!l.path&&!r.path){
              l.job=r.job=null;gaze(l,r);gaze(r,l);
              jobs.splice(i,1);
            }
            continue;
          }
          if(l.active||r.active)continue;
          if(!l.path)gaze(l,r);
          if(!r.path)gaze(r,l);
          if(l.path||r.path)continue;
          if(!j.meet){
            j.meet=clock;j.turn=1.48+random()*.55;
            j.rounds=2+Math.floor(random()*2);
          }
          const elapsed=(clock-j.meet)/j.turn,round=Math.floor(elapsed);
          if(round>=j.rounds){leave(j);continue}
          // These are silent, illustrative gestures. Only a real run or meeting
          // may set task status, a handoff, transcript, or participation.
          l.social=r.social=true;
          const speaker=round%2===0?j.first:(j.first===l?r:l);
          speaker.voice=clamp(Math.min(elapsed-round,round+.88-elapsed)*8,0,1);
        }
        if(transfer){
          const [a,b]=transfer;
          if(!a.path)gaze(a,b);
          if(!b.path){gaze(b,a);b.voice=clamp(Math.sin(clock*2.5)+.8,0,1)}
        }
      }
      function position(a,animate){
        const {el,x,y}=a;
        const h=size(y);
        if(a.drawX!==x||a.drawY!==y){
          el.style.setProperty('--x',x/15+'%');el.style.setProperty('--y',y/10+'%');
          el.style.setProperty('--size',h/10+'%');el.style.zIndex=Math.round(y);
          el.dataset.bodyHeight=String(h);
          a.drawX=x;a.drawY=y;
          seats[a.index][1]=x/15;seats[a.index][2]=y/10-6;
        }
        set(el,'facing',a.dx<0?'left':'right');
        set(el,'social',String(!!a.social&&animate));
        set(el,'speech',String(a.voice>.16&&animate));
        set(el,'walking',String(a.travel>0&&animate));
        const audible=world.dataset.talker===a.name;set(el,"audible",String(audible));
        poseOfficePerson(el,a.dx,a.dy,a.step,animate?a.travel:0,animate?(audible?1:a.voice):0,clock*1000,a.path?.length,a.path?.progress);
      }
      // Read dimensions only on resize or a state change. During a walk all
      // collision checks are performed in world units without layout reads.
      function layoutLabels(measure){
        if(!roomWidth)return;
        if(measure){
          for(const a of actors)if(a.tag)a.tag.hidden=false;
          for(const a of actors)if(a.tag)a.tagWidth=a.tag.offsetWidth*1500/roomWidth;
        }
        const placed=[];
        const priority=a=>(a.name===selected?8:0)+(a.active?4:0)+(a.social?2:0)+(held(a)?16:0);
        const sorted=[...actors].sort((a,b)=>priority(b)-priority(a));
        for(const a of sorted){
          if(!a.tag)continue;
          const w=a.tagWidth||0;
          const cx=clamp(a.x,w/2+5,1495-w/2);
          const hide=placed.some(b=>Math.abs(b.y-a.y)<90&&Math.abs(b.x-cx)<(w+b.w)/2+8);
          if(a.tag.hidden!==hide)a.tag.hidden=hide;
          if(!hide&&w){
            placed.push({x:cx,y:a.y,w});
            if(a.labelShift!==cx-a.x){
              a.labelShift=cx-a.x;
              a.tag.style.translate=a.labelShift*roomWidth/1500+'px 0';
            }
          }
        }
      }
      function handoff(){
        if(!transfer){relay?.remove();relay=null;return}
        if(!relay){
          relay=document.createElementNS('http://www.w3.org/2000/svg','svg');
          relay.setAttribute('class','relay');relay.setAttribute('aria-hidden','true');
          relay.setAttribute('viewBox','0 0 1500 1000');
          relay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
          relay.innerHTML='<path style="fill:none;stroke:#16745f;stroke-opacity:.8;stroke-width:2.8;stroke-linecap:round;stroke-dasharray:4 8;animation:none"/>';
          world.append(relay);
        }
        const [a,b]=transfer,y=a.y-size(a.y)*.5,v=b.y-size(b.y)*.5;
        const d='M'+a.x+' '+y+' Q'+((a.x+b.x)/2)+' '+(Math.min(y,v)-70)+' '+b.x+' '+v;
        if(relay.firstChild.getAttribute('d')!==d)relay.firstChild.setAttribute('d',d);
      }
      function frame(now){
        raf=0;
        if(!moving()){lastFrame=0;return}
        if(!lastFrame||now-lastFrame>=1000/(world.dataset.conversation==="waiting"?16:32)){
          advance(lastFrame?Math.min((now-lastFrame)/1000,.08):0);
          lastFrame=now;
          for(const a of actors)position(a,true);
          layoutLabels(false);
          if(transfer)handoff();
        }
        raf=requestAnimationFrame(frame);
      }
      function sync(){
        if(raf)cancelAnimationFrame(raf);
        raf=lastFrame=0;
        if(!visible()||!actors.length){pressed=hovered=null;return}
        const play=moving();
        for(const a of actors)position(a,play);
        layoutLabels(true);handoff();
        if(play)raf=requestAnimationFrame(frame);
      }
      document.addEventListener('visibilitychange',sync,{signal});
      reduced.addEventListener('change',sync,{signal});
      signal.addEventListener('abort',()=>{
        if(raf)cancelAnimationFrame(raf);
        observer.disconnect();
      },{once:true});
      return function updateOfficeMotion(names,running,busy,participants,from,to){
        if(signal.aborted)return;
        if(actors.length!==names.length||actors.some((a,i)=>a.name!==names[i]||a.el.parentNode!==world))reset(names);
        const previous=actors.find(a=>a.name===from),next=actors.find(a=>a.name===to);
        transfer=busy&&previous&&next&&previous!==next?[previous,next]:null;
        world.dataset.pair=transfer?from+'→'+to:'';
        for(const a of actors){
          a.active=running.has(a.name)||(busy&&participants.includes(a.name))||!!transfer?.includes(a);
          if(a.active){a.social=false;a.voice=0}
        }
        if(transfer){if(!previous.path)gaze(previous,next);if(!next.path)gaze(next,previous)}
        sync();
      };
    })();

    decorateOffice(world);
    const reducedOffice=matchMedia('(prefers-reduced-motion: reduce)');
    const identity=a=>Object.keys(agents).find(k=>roleTitle(k)===a)||a;
    const face=(a,names,variant='roster')=>{
      const i=names.indexOf(a),bg=['#485783','#584a60','#325459','#685042','#424f69'][i%5];
      return '<span aria-hidden="true" class="oface" style="--face:'+bg+'"><span>'+officePerson(i,variant)+'</span><i></i></span>';
    };
    let viewCenter=[.5,.5],drag,dragged=false,ignoreClick=false;
    function camera(cx,cy){
      const inPortrait=root.classList.contains('expanded')&&root.clientHeight>root.clientWidth;
      if(inPortrait){pan.style.width=Math.max(0,root.clientHeight-60)+'px';pan.style.height=root.clientWidth+'px'}else{pan.style.removeProperty('width');pan.style.removeProperty('height')}
      const w=pan.clientWidth,h=pan.clientHeight;if(!w||!h)return;
      const base=Math.min(w,h*1.5);
      const x=cx??viewCenter[0],y=cy??viewCenter[1];
      const width=base*zoom,height=width/1.5;
      world.style.width=width+'px';world.style.height=height+'px';
      pan.classList.toggle('magnified',zoom>1);
      pan.scrollLeft=Math.max(0,x*width-w/2);pan.scrollTop=Math.max(0,y*height-h/2);
      q('.opct').textContent=Math.round(zoom*100)+'%';
      q('[data-o="minus"]').disabled=zoom<=1;
      q('[data-o="plus"]').disabled=zoom>=4;
      root.dataset.zoom=String(zoom);
      q('[data-o=names]').setAttribute('aria-pressed',String(namesVisible()));
    }
    function reset(){zoom=1;viewCenter=[.5,.5];camera(.5,.5)}
    function focusAgent(){
      const pos=seats.find(r=>r[0]===selected);if(!pos)return;
      viewCenter=[pos[1]/100,pos[2]/100];camera(...viewCenter);
    }
    const sizeWatch=new ResizeObserver(()=>{if(currentView==='office')camera()});
    sizeWatch.observe(pan);sizeWatch.observe(root);
    workspaceEvents.signal.addEventListener('abort',()=>sizeWatch.disconnect(),{once:true});
    listen(pan,'scroll',()=>{
      if(zoom===1)return;
      viewCenter=[pan.clientWidth>=world.offsetWidth?.5:(pan.scrollLeft+pan.clientWidth/2)/world.offsetWidth,pan.clientHeight>=world.offsetHeight?.5:(pan.scrollTop+pan.clientHeight/2)/world.offsetHeight];
    });
    listen(pan,'pointerdown',e=>{
      ignoreClick=false;dragged=false;
      if(zoom===1||e.pointerType==='touch'||e.button!==0)return;
      drag=[e.clientX,e.clientY,pan.scrollLeft,pan.scrollTop];
    });
    listen(pan,'pointermove',e=>{
      if(!drag||!e.buttons)return;
      let dx=e.clientX-drag[0],dy=e.clientY-drag[1];
      if(root.classList.contains('expanded')&&innerHeight>innerWidth)[dx,dy]=[dy,-dx];
      if(!dragged&&Math.hypot(dx,dy)<5)return;
      pan.setPointerCapture(e.pointerId);pan.scrollLeft=drag[2]-dx;pan.scrollTop=drag[3]-dy;dragged=true;
    });
    function endDrag(){ignoreClick=dragged;dragged=false;drag=null}
    listen(pan,'pointerup',endDrag);listen(pan,'pointercancel',endDrag);
    const nativeFull=()=>document.fullscreenElement===root||document.webkitFullscreenElement===root;
    let nativeEntered=false;
    function expand(on){
      root.classList.toggle('expanded',on);
      if(!on&&nativeFull()){
        const exit=document.exitFullscreen||document.webkitExitFullscreen;
        if(exit)Promise.resolve(exit.call(document)).catch(()=>{});
      }
      if(on){
        const open=root.requestFullscreen||root.webkitRequestFullscreen;
        if(open){try{Promise.resolve(open.call(root)).catch(()=>{})}catch{}}
      }
      reset();
      requestAnimationFrame(()=>{camera();q(on?'.ofull-close':'.oopen')?.focus({preventScroll:true})});
    }
    function fullChange(){
      if(nativeFull())nativeEntered=true;
      else if(nativeEntered){nativeEntered=false;if(root.classList.contains('expanded'))expand(false)}
    }
    listen(document,'fullscreenchange',fullChange);listen(document,'webkitfullscreenchange',fullChange);
    listen(document,'keydown',e=>{
      if(currentView!=='office'||e.defaultPrevented||e.key!=='Escape')return;
      if(root.classList.contains('expanded'))expand(false);
      else if(zoom>1)reset();
      else if(mode!=='team'){mode='team';root.classList.remove('details');paint(true)}
    });
    const shrink=s=>s.length>600?s.slice(0,595)+'…':s;
    function records(){return [...new Map([...state.runs,...visitedRuns.values(),deskRecent,activeRun,sharedRun(),deskRun].filter(Boolean).map(r=>[r.id,r])).values()].sort((a,b)=>b.at-a.at)}
    const match=(n,s)=>normalizeOffice([n,title(n),agents[n][1]].join(' ')).includes(normalizeOffice(s).trim());
    function filterTeam(){
      let shown=0;
      for(const group of info.querySelectorAll('.ogroup')){
        let count=0;
        for(const btn of group.querySelectorAll('button')){
          btn.hidden=!match(btn.dataset.name,search);
          if(!btn.hidden)count++;
        }
        group.hidden=!count;shown+=count;
      }
      q('.oteams').style.setProperty('--groups',info.querySelectorAll('.ogroup:not([hidden])').length);
      q('.oteams').style.flex=search?'none':'1';
      q('.oempty').hidden=shown>0;
    }
    function roster(names,running){
      const key=names.join('|');
      if(previousMode!=='team'||key!==rosterKey||!q('.oteams')){
        rosterKey=key;
        const sets=groups.map(([g,...members])=>[g,...members.filter(n=>names.includes(n))]).filter(x=>x.length>1);
        const other=names.filter(a=>!sets.some(g=>g.slice(1).includes(a)));
        if(other.length)sets.push(['Outros',...other]);
        info.innerHTML='<label class="osearch">'+icon('search')+'<input type="search" value="'+text(search)+'" placeholder="Buscar agente" aria-label="Buscar agente"></label><div class="oteams">'+sets.map(([g,...members])=>'<div class="ogroup"><h3>'+g+'</h3><div class="oroster">'+members.map(n=>'<button data-name="'+text(n)+'" aria-label="'+text(title(n))+'" title="'+text(title(n))+'">'+face(n,names)+'<span>'+text(nick[n]||title(n))+'</span></button>').join('')+'</div></div>').join('')+'</div><p class="oempty" hidden>Nenhum agente encontrado.</p><div class="oteamfoot"><button data-o="meet" class="obtn primary">'+icon('chat')+'Nova reunião</button></div>';
        filterTeam();
      }
      for(const btn of info.querySelectorAll('.oroster button')){
        const a=btn.dataset.name,active=running.has(a),joined=busy&&participants.includes(a);
        btn.style.setProperty('--dot',active?'var(--active)':joined?'#9faaff':'#7d879f');
        btn.title=title(a)+' · '+(active?'Trabalhando':joined?'Em reunião':'Disponível');
        btn.setAttribute('aria-label',btn.title);
      }
    }

    // Reuse the same controls and attachment queue as the side panel changes view.
    function mountRoomChat(container,submit){
      const panel=document.createElement('div');
      panel.className='orc';
      panel.innerHTML=`
        <div class="orc-empty">
          <svg aria-hidden="true" class="oi" viewBox="0 0 24 24"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 3V6a2 2 0 0 1 2-2ZM8 9h8M8 13h5"/></svg>
          <strong>Converse com a equipe</strong>
          <span>Escreva um pedido ou envie uma imagem como referência.</span>
        </div>
        <div class="orc-log" role="log" aria-label="Mensagens do escritório" aria-relevant="additions" tabindex="0" hidden></div>
        <form class="orc-form" aria-label="Enviar ao escritório">
          <div class="orc-files" hidden></div>
          <div class="orc-compose">
            <input type="file" hidden multiple>
            <button type="button" data-room-chat="attach" title="Anexar imagem ou arquivo" aria-label="Anexar imagem ou arquivo">
              <svg aria-hidden="true" class="oi" viewBox="0 0 24 24"><path d="m20 11-8.3 8.3a6 6 0 0 1-8.5-8.5L12 2a4 4 0 0 1 5.7 5.7l-8.9 8.9A2 2 0 0 1 6 13.8L14 6"/></svg>
            </button>
            <textarea class="orc-input" aria-label="Mensagem para a equipe" rows="1" placeholder="Mensagem…" enterkeyhint="send"></textarea>
            <button type="submit" data-room-chat="send" title="Enviar mensagem" aria-label="Enviar mensagem" disabled>
              <svg aria-hidden="true" class="oi" viewBox="0 0 24 24"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>
            </button>
          </div>
        </form>
        <div class="orc-feedback" role="status"></div>`;
      const get=selector=>panel.querySelector(selector);
      const log=get('.orc-log'),empty=get('.orc-empty'),area=get('.orc-input'),form=get('form');
      const file=get('input'),add=get('[data-room-chat=attach]'),send=get('[data-room-chat=send]');
      const feedback=get('.orc-feedback');
      let destroyed=false,pending=false,upload,lines=[],follow=true;
      function controls(){
        if(destroyed)return;
        send.disabled=pending||!!upload?.busy()||(!area.value.trim()&&!upload?.snapshot().length);
        add.disabled=pending||!upload;
      }
      upload=window.AgencyFiles?.mount({
        input:file,list:get('.orc-files'),status:feedback,trigger:add,maxRequestBytes:36*1024*1024,
        onChange(){delete feedback.dataset.error;controls()}
      });
      function resize(){
        area.style.height='auto';
        if(area.clientWidth)area.style.height=area.scrollHeight+'px';
      }
      function attach(next){
        if(destroyed||!next||next===panel.parentElement)return;
        const top=log.scrollTop;
        next.append(panel);
        resize();
        log.scrollTop=follow?log.scrollHeight:top;
      }
      function sync(messages,active){
        if(destroyed)return;
        panel.dataset.voice=String(!!active);
        if(!Array.isArray(messages))return;
        // Only append new messages. Repainting the office must not disturb typing or selection.
        let keep=0;
        while(keep<lines.length&&lines[keep]===messages[keep])keep++;
        if(keep===lines.length&&keep===messages.length)return;
        if(!keep)follow=true;
        while(lines.length>keep){log.lastChild.remove();lines.pop()}
        empty.hidden=messages.length>0;
        log.hidden=!messages.length;
        for(const message of messages.slice(keep)){
          const item=document.createElement('div'),s=String(message);
          const split=s.indexOf(' — '),name=split>0&&split<60?s.slice(0,split):'';
          item.className='orc-line';
          if(name==='Você'){item.classList.add('orc-self');follow=true}
          else if(name==='Sistema'||name==='Órbita'||s.startsWith('Mestre → '))item.classList.add('orc-notice');
          if(name){
            const label=document.createElement('b');
            label.textContent=name;
            item.append(label);
          }
          item.append(document.createTextNode(name?s.slice(split+3):s));
          log.append(item);lines.push(message);
        }
        if(follow)log.scrollTop=log.scrollHeight;
      }
      log.addEventListener('scroll',()=>{
        if(log.clientHeight)follow=log.scrollHeight-log.clientHeight-log.scrollTop<32;
      });
      panel.addEventListener('click',e=>e.stopPropagation());
      add.onclick=()=>file.click();
      area.oninput=()=>{
        if(feedback.dataset.error){feedback.textContent='';delete feedback.dataset.error}
        resize();controls();
      };
      area.onkeydown=e=>{
        if(e.key!=='Enter'||e.shiftKey||e.isComposing||e.keyCode===229)return;
        e.preventDefault();
        if(!send.disabled&&!e.repeat)form.requestSubmit();
      };
      function receive(e,files){
        if(!files?.length)return;
        e.preventDefault();
        if(!pending&&!destroyed)upload?.addFiles(files);
      }
      area.onpaste=e=>receive(e,e.clipboardData?.files);
      panel.ondragover=e=>{
        if(e.dataTransfer?.types.includes('Files')){e.preventDefault();panel.classList.add('orc-over')}
      };
      panel.ondragleave=e=>{if(!panel.contains(e.relatedTarget))panel.classList.remove('orc-over')};
      panel.ondrop=e=>{
        panel.classList.remove('orc-over');
        receive(e,e.dataTransfer?.files);
      };
      form.onsubmit=async e=>{
        e.preventDefault();
        if(destroyed||pending||upload?.busy())return;
        const message=area.value.trim(),files=upload?.snapshot()||[];
        if(!message&&!files.length)return;
        pending=true;area.readOnly=true;upload?.setDisabled(true);controls();
        delete feedback.dataset.error;
        feedback.textContent='Enviando…';
        try{
          await submit(message,files);
          if(destroyed)return;
          area.value='';upload?.clear();feedback.textContent='';resize();
        }catch(error){
          if(destroyed)return;
          feedback.dataset.error='true';
          feedback.textContent=error?.message||'Não foi possível enviar. Tente novamente.';
        }finally{
          if(!destroyed){
            pending=false;area.readOnly=false;upload?.setDisabled(false);controls();
            if(document.activeElement===send)area.focus({preventScroll:true});
          }
        }
      };
      function destroy(){
        destroyed=true;
        upload?.clear();area.value='';lines=[];panel.remove();panel.replaceChildren();
      }
      attach(container);controls();
      return {attach,sync,destroy,focus(){if(!destroyed)area.focus()}};
    }
    function profile(names,runs,live,running){
      const a=selected;
      const rows=runs.flatMap(r=>r.tasks.filter(t=>t.agent===a&&(mode!=='folder'||t.state==='done')).map(t=>({r,t})));
      const active=running.has(a),joined=busy&&participants.includes(a);
      const status=active?'Trabalhando':joined?'Em reunião':'Disponível';
  
      const saved=previousMode===mode?info.scrollTop:0;
      const history=rows.map(({r,t})=>{
        const stateLabel=({running:live.some(l=>l.id===r.id)?'Em execução':'Sem atualização',done:'Concluído',queued:'Na fila',failed:'Falhou',error:'Erro',cancelled:'Cancelado'})[t.state]||t.state;
        const when=new Date(r.at);
        return '<article><small>'+text(stateLabel)+(isNaN(when)?'':' · '+when.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</small><p><b>'+text(t.title)+'</b></p>'+(t.output?'<p>'+text(shrink(String(t.output)))+'</p>':'')+(r.chat?'<button class="obtn" data-run="'+text(r.id)+'">Ver no chat</button>':'')+'</article>';
      }).join('');
      info.innerHTML='<div class="orow">'+button('collapse','back','Voltar','Voltar')+button('focus','focus','Localizar na sala','Localizar')+'</div><div class="oprofile" style="--dot:'+(active?'var(--active)':joined?'#b9bcff':'#939fbc')+'">'+face(a,names,'profile')+'<h2>'+text(title(a))+'</h2><small>'+status+'</small><p>'+text(agents[a][1])+'</p></div><div class="oactions"><button class="obtn primary" data-o="talk">'+icon('chat')+'Conversar</button>'+button('folder','folder','Abrir pasta','Entregas')+'</div><h3>'+(mode==='folder'?'Pasta de entregas':'Atividade recente')+'</h3>'+(history||'<p class="oempty">'+(mode==='folder'?'Nenhuma entrega concluída nesta sessão.':'Nenhuma atividade nesta sessão.')+'</p>');
      info.scrollTop=saved;
    }
    function pendingInstructions(){
      const limit=600-note.length-(note?1:0);
      q('.odirect textarea').maxLength=Math.max(0,limit);
      q('[data-o=guide]').disabled=!guide.trim()||guide.length>limit||stop||closing||!busy;
      q('.odirect [role=status]').textContent=note?(limit<1?'Etapa cheia. Aguarde o próximo agente.':'Orientação guardada para a próxima etapa.'):'';
    }
    let call=null,voiceStatus='',voiceLog=[],voiceRoom='',lastDelivery='',micOff=false;
    const rapidKey=key+'-live-mode';
    let rapid=true;
    try{rapid=localStorage.getItem(rapidKey)!=='codex'}catch{}
    const historyKey=key+'-conference-v1';
    function recall(){
      try{
        const rows=JSON.parse(localStorage.getItem(historyKey)||'[]');
        return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.when)&&
          Array.isArray(r.log)&&r.log.length&&r.log.every(v=>typeof v==='string')):[];
      }catch{return []}
    }
    function rememberCall(){
      if(!voiceLog.length||!voiceRoom)return;
      try{localStorage.setItem(historyKey,JSON.stringify([{id:voiceRoom,delivery:lastDelivery,when:Date.now(),log:voiceLog.slice(-100)},...recall().filter(r=>r.id!==voiceRoom)].slice(0,12)))}
      catch{voiceStatus='Sem espaço local. Baixe a conversa antes de sair.'}
    }
    let samples;
    function closeVoices(){
      samples?.controller.abort();
      samples?.ctx?.close().catch(()=>{});
      samples=null;
      const panel=q('.obrazil');
      if(panel)panel.hidden=true;
      q('[data-o=voices]')?.setAttribute('aria-expanded','false');
    }
    async function editVoices(){
      const panel=q('.obrazil');
      if(!panel||!panel.hidden)return closeVoices();
      const session=samples={controller:new AbortController()};
      const signal=session.controller.signal;
      const agent=panel.querySelector('.ovoice-agent'),option=panel.querySelector('.ovoice-choice'),
        play=panel.querySelector('.ovoice-play'),save=panel.querySelector('.ovoice-save'),msg=panel.querySelector('[role=status]');
      const current=()=>samples===session&&panel.isConnected;
      function lock(active){
        for(const el of [agent,option,save])el.disabled=active;
        play.disabled=active||!!call;
      }
      const title=a=>a==='Pesquisa de produto'?'Minerador':a;
      const selected=()=>session.data.voices.find(v=>v.agent===agent.value);
      function swapHint(){
        const item=selected(),target=option.value||item.defaultVoice;
        const other=session.data.voices.find(v=>v.agent!==agent.value&&v.voice===target);
        return other?'Ao salvar, '+title(other.agent)+' passa a usar '+item.name+'.':'';
      }
      function choice(){
        const item=selected();
        option.replaceChildren(new Option('Padrão · '+item.defaultName,''));
        for(const [gender,label] of [['female','Femininas'],['male','Masculinas'],['','Outras vozes brasileiras']]){
          const group=document.createElement('optgroup');
          group.label=label;
          for(const v of session.data.options){
            if(v.voice!==item.defaultVoice&&(v.gender||'')===gender)group.append(new Option(v.name,v.voice));
          }
          if(group.childElementCount)option.append(group);
        }
        option.value=item.custom?item.voice:'';
        msg.textContent='Voz atual · '+item.name;
      }
      panel.hidden=false;
      q('[data-o=voices]').setAttribute('aria-expanded','true');
      msg.textContent='Buscando vozes brasileiras…';
      agent.replaceChildren();option.replaceChildren();lock(true);
      try{
        const data=await desk.speech('conference',{},signal);
        if(!current())return;
        if(!data.options?.length)throw Error('Atualize o serviço de voz do Órbita no Mac.');
        session.data=data;
        agent.replaceChildren(...data.voices.map(v=>new Option(title(v.agent),v.agent)));
        agent.onchange=choice;option.onchange=()=>{msg.textContent=swapHint()||'Salve para aplicar a partir da próxima resposta.'};
        choice();lock(false);
      }catch(e){if(current())msg.textContent=e.message;return}
      async function act(action){
        if(!current()||agent.disabled||action==='preview'&&call)return;
        lock(true);
        try{
          const preview=action==='preview';
          if(preview){
            msg.textContent='Preparando amostra…';
            session.ctx??=new (window.AudioContext||window.webkitAudioContext)();
            await session.ctx.resume();
          }else msg.textContent='Salvando…';
          const result=await desk.speech('conference',{action,agent:agent.value,choice:option.value},signal);
          if(!current())return;
          if(!preview){
            session.data=result;choice();
            msg.textContent='Voz salva para '+agent.selectedOptions[0].text+' no chat e nas reuniões.';
            return;
          }
          const data=Uint8Array.from(atob(result.src.split(',')[1]),b=>b.charCodeAt(0));
          const buf=await session.ctx.decodeAudioData(data.buffer);
          if(!current())return;
          const sample=session.ctx.createBufferSource();
          sample.buffer=buf;sample.connect(session.ctx.destination);
          msg.textContent='Ouvindo '+result.name+'…';
          await new Promise(resolve=>{sample.onended=resolve;signal.addEventListener('abort',resolve,{once:true});sample.start()});
          if(current())msg.textContent='Amostra de '+result.name+' · '+(swapHint()||'Português do Brasil');
        }catch(e){if(current())msg.textContent=e.message}
        finally{if(current())lock(false)}
      }
      play.onclick=()=>act('preview');save.onclick=()=>act('save');
    }
    workspaceEvents.signal.addEventListener('abort',closeVoices,{once:true});
    listen(document,'visibilitychange',()=>{if(document.hidden)closeVoices()});

    const speechKey=v=>normalizeOffice(v).replace(/[^a-z0-9]+/g,' ').trim();
    function sameSpeech(a,b){
      a=speechKey(a);b=speechKey(b);
      if(!a||!b)return false;
      if(a===b)return true;
      if(a.match(/\b(?:nao|sem|\d+)\b/g)?.join()!==b.match(/\b(?:nao|sem|\d+)\b/g)?.join())return false;
      const x=new Set(a.split(' ')),y=new Set(b.split(' '));
      return Math.min(x.size,y.size)>=5&&[...x].filter(w=>y.has(w)).length/Math.max(x.size,y.size)>=.86;
    }
    function addressed(s,names,remaining=false){
      // Recognize the list in a direct address, not role words inside the question.
      const aliases=names.map(a=>[a,speechKey(a)]);
      const nicknames={
        Desenvolvimento:['dev','desenvolvedor','programador','devi','dévi','developer'],
        'Pesquisa de produto':['minerador','pesquisador','pesquisa de produtos'],
        'Vórtex':['vortice','vortex','vorteks','vort ex'],'HyperFrames':['hyper frames','hiper frames','hiperframes'],
        Copy:['copie','copi','copia','cope','coppy','copywriter','redator'],
        Design:['designer','desaine','design gráfico'],Revisão:['revisor','revisora'],
        'Remodelador de Ofertas':['remodelador'],'Página de vendas':['paginas de vendas','criador de paginas'],
        'UI/UX Pro Max':['ui ux','ui ux pro max'], 'Temas Shopify':['shopify'],
        'Produto e oferta':['produto e oferta','ofertas'],'Vídeo UGC':['ugc','video u g c'],
        'CapCut':['cap cut','editor'],'Social Media':['social midia','social media'],
        Voz:['eleven labs','elevenlabs'],Mestre:['orquestrador'],VSL:['v s l'],AIOX:['a i o x']
      };
      for(const [a,keys] of Object.entries(nicknames))if(names.includes(a))for(const k of keys)aliases.push([a,speechKey(k)]);
      aliases.sort((a,b)=>b[1].length-a[1].length);
      const addressedTurn=s.replace(/^\s*enquanto\s+[^,]+,\s*/i,'');
      const raw=speechKey(addressedTurn);
      let rest=raw.replace(/^(?:(?:pronto|entao|agora|beleza|nao e|e|oi|ola|bom dia|boa tarde|boa noite|ei|por favor|agentes?|o|a) )+/,'');
      const call=/^(?:mestre )?(?:(?:eu )?(?:quero|queria|posso|preciso|vamos|gostaria de|deixa eu) (?:ouvir|(?:falar|conversar) com)|(?:voce )?(?:pode |consegue )?(?:chamar|chame|chama|convidar|convide|trazer|traga|traz|passa|passe|me passa|me passe|me conecta|conecte)|cade|onde esta|peca) (?:(?:aqui|para|pra|pro|com|por favor|agente|o|a) )*/;
      const transfer=call.test(rest);
      rest=rest.replace(call,'');
      if(transfer||/^deve (?:cade|voce|ta ai|esta ai|me ouve|tudo bem)/.test(rest))rest=rest.replace(/^deve\b/,'dev');
      const members=[];
      while(rest){
        const entry=aliases.find(([,k])=>k&&(rest===k||rest.startsWith(k+' ')));
        if(!entry)break;
        members.push(entry[0]);
        rest=rest.slice(entry[1].length).trim().replace(/^(?:e |com |mais )?(?:o |a )?/,'');
      }
      return remaining?rest:[...new Set(members)];
    }

    function greetingReply(message,names,fallback='Mestre'){
      const match=speechKey(message).match(/^(bom dia|boa tarde|boa noite|oi|ola|tudo bem)(?: (.*))?$/);
      const rest=addressed(message,names,true);
      const spoken=match?.[1]||rest.match(/^(bom dia|boa tarde|boa noite|oi|ola|tudo bem)(?: tudo bem)?$/)?.[1];
      if(!spoken||!(rest===spoken||rest===spoken+' tudo bem'||match&&!rest||
        /^(?:bom dia|boa tarde|boa noite|oi|ola)(?: (?:equipe|pessoal|time|gente|agentes|tudo bem))*$/.test(speechKey(message))))return null;
      const [agent]=addressed(message,names);
      const openings={'bom dia':'Bom dia','boa tarde':'Boa tarde','boa noite':'Boa noite',oi:'Oi',ola:'Olá','tudo bem':'Tudo bem por aqui'};
      return {agent:agent||fallback,text:openings[spoken]+'! Como posso ajudar?'};
    }

    // Send prose to TTS, never source code, URLs, credentials or local data.
    function audible(value){
      const raw=String(value||'').trim();
      if(!raw||/<!doctype|<\/?[a-z][^>]*>|(?:^|\n)\s*[\[{]|(?:senha|token|api[._ -]?key|segredo|chave secreta|authorization|bearer)\b|\bsk[-_]\w{10,}|@|\d{9}|\/(?:Users|home|private|var)\/|data:.*base64/i.test(raw))return '';
      // Read the significant cells, not markdown separators, color codes or code blocks.
      const prose=raw.replace(/^\s*\|?\s*:?-{3,}[:|\s-]*$/gm,'')
        .replace(/\x60?#(?:[0-9a-f]{6}|[0-9a-f]{3})\b\x60?/gi,'')
        .replace(/^\s*\|?\s*cor\s*\|[^\n]*\bhex\b[^\n]*$/gim,'');
      const text=prose.replace(/```[\s\S]*?(?:```|$)/g,' ').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
        .replace(/https?:\/\/\S+|www\.\S+/gi,'').replace(/[*#_`]/g,'').replace(/^\s*\||\|\s*$/gm,'').replace(/ *\| */g,', ').replace(/(?:, ){2,}/g,', ').replace(/\n+/g,'. ').replace(/([.?!])\./g,'$1').replace(/\s+/g,' ').trim();
      if(text.length<=360)return text;
      const head=text.slice(0,290);
      return (head.match(/^.*[.?!](?=\s)/u)?.[0]||head.replace(/\s+\S*$/,'')+'…')+' O texto completo ficou no chat.';
    }
    function deliveryReport(run){
      const tasks=(run.tasks||[]).filter(t=>t.state==='done'&&t.command!=='Encaminhar o pedido'&&!t.improvement);
      const last=tasks.at(-1);
      const agent=t=>t?.agent&&t.agent!=='Meu Mac'?t.agent:'Mestre';
      if(run.mac)return [{agent:'Mestre',text:run.state==='review'||run.mac.state==='review'?'O pedido precisa da sua aprovação no painel.':'Confira o resultado do Mac no painel.'}];
      const media=tasks.findLast(t=>t.capcut?.id||t.motion||t.cuts||t.quiz||t.funnel||t.calendar||t.voice||t.images?.length||
        t.agent==='Página de vendas'&&(run.hasPagePreview||/<html\b/i.test(t.text)));
      const answer=tasks.findLast(t=>t.text?.trim()&&!t.artOnly);
      const summary=answer&&audible(answer.text);
      if(summary&&(!media||answer.kind==='decision'))return [{agent:agent(answer),text:summary}];
      if(media){
        const text=media.capcut?.id?'O projeto do CapCut está no painel. Confira a etapa de edição.':
          media.funnel?'O funil está disponível para conferir no chat.':
          media.quiz?'O quiz está disponível para testar no chat.':
          media.motion?'O vídeo está disponível no chat.':media.cuts?'Os cortes estão disponíveis no chat.':
          media.calendar?'O calendário está pronto para revisão no chat.':
          media.voice?'A narração está disponível no chat.':
          media.agent==='Página de vendas'&&(run.hasPagePreview||/<html\b/i.test(media.text))?'A prévia da página está pronta no chat.':
          media.images.length===1?'A imagem está pronta no chat.':'As imagens estão prontas no chat.';
        return [{agent:agent(media),text}];
      }
      return [{agent:agent(last),text:'A entrega está pronta. Você pode conferir no chat.'}];
    }
    function reportLines(r){
      const review=r.tasks?.filter(t=>t.state==='done'&&(t.kind==='mining'||t.kind==='miningReview'))||[];
      const lines=[];
      if(r.state==='done'){
        const pending=r.tasks?.find(t=>t.needsReference||t.visualCheck?.approved===false);
        if(pending)lines.push({agent:pending.agent,text:pending.needsReference?
          'Preciso que você identifique a oferta no chat para continuar a remodelação.':
          'A prévia está no chat. A revisão visual ainda está pendente.'});
        if(r.events?.some(e=>e.label==='Criativos pendentes de acesso ao editor deste Mac'))
          lines.push({agent:'Mestre',text:'Faltam os criativos. Conecte o editor em Meu Mac para continuar.'});
        if(!lines.length&&r.tasks?.some(t=>['skipped','failed','queued','running'].includes(t.state)))
          lines.push({agent:'Mestre',text:'Parte do pedido ficou pendente. Confira as etapas no chat.'});
      }
      if(r.state==='done'&&review.length&&!lines.length){
        for(const task of review){
          const count=task.findings?.length||0;
          const unit=task.miningSearch?.query?.product?(count===1?' oferta confirmada.':' ofertas confirmadas.'):(count===1?' anúncio confirmado.':' anúncios confirmados.');
          const names=task.findings?.slice(0,3).map(f=>{
            const name=String(f.loja||f.titulo||'').replace(/https?:\/\/\S+/g,'').trim().slice(0,55);
            return name&&name+(f.anunciosDaOferta?' com '+f.anunciosDaOferta+' anúncios':'');
          }).filter(Boolean).join(', ');
          const text=task.kind==='mining'
            ?(count?'Encontrei '+count+unit+(names?' '+names+'.':'')+(review.length>1?' Passei os dados para a Revisão.':''):
              task.library?.opened?'Consultei a Biblioteca e nenhuma oferta atingiu os filtros confirmados.':'Não consegui confirmar anúncios na Biblioteca da Meta.')
            :audible(task.text);
          if(text)lines.push({agent:task.agent,text});
        }
      }
      if(!lines.length&&r.state==='done')lines.push(...deliveryReport(r));
      if(!lines.length){
        const last=r.tasks?.findLast(t=>t.state==='done');
        const text=r.state==='review'?'Confira a aprovação no chat.':audible(r.error)||'Pedido interrompido. Confira o chat.';
        lines.push({agent:last?.agent||'Mestre',text:text.slice(0,320)});
      }
      return lines;
    }

    // Only text and filenames enter the transcript. Attachments use the same
    // validation, permissions, room and delivery tracking as regular chat.
    let roomChat,typedThread=false,roomSpeaker='';
    function attachChat(){
      const slot=q('.oroom-chat');
      if(!slot)return;
      if(!roomChat)roomChat=mountRoomChat(slot,sendToOffice);
      else roomChat.attach(slot);
    }
    function chatPane(){
      if(!q('.oroom-chat-pane')){
        info.innerHTML='<div class="oroom-chat-pane"><div class="orow"><button class="obtn" data-o="new-room" hidden>Nova conversa</button><button class="obtn" data-o="delivery" hidden>Ver pedido ↗</button></div><div class="oroom-chat"></div></div>';
        attachChat();
      }
      voicePanel();
    }
    function queueNotice(event){
      if(!event.queued&&!event.started)return false;
      voiceLog.push(event.queued?'Órbita — Entrega na fila.':'Órbita — A entrega saiu da fila e começou.');
      voicePanel();
      return true;
    }
    function conversationalFollowup(command){
      return /^(?:e (?:por que|como assim|quanto a|se |qual|o que)|como assim|me explique melhor|pode explicar melhor|pode dar (?:um )?exemplo|me de um exemplo|da um exemplo|qual (?:delas|deles|voce escolheria))\b/.test(command);
    }
    function asksForTaskState(command){
      return /^(?:(?:ta bom|entao|agora|e|ai|ja|voce) )*(?:quem (?:e que |que )?(?:ta|esta|ficou) (?:fazendo|trabalhando|cuidando|com)|(?:qual|como) (?:e |esta )?(?:o |a )?(?:status|andamento|fila)|(?:o que|quais etapas) (?:ja |ainda )?(?:andou|falta|faltam|esta em andamento)|(?:terminou|concluiu|comecou|conseguiu)\b)/.test(command)||
        /^(?:(?:e|ai|entao|agora) )*(?:o |a )?(?:ele|ela|minerador|design|copy|revisao) (?:ja )?(?:terminou|entregou|achou|abriu|comecou)\b/.test(command)||
        /^(?:(?:entao|por favor|ta bom|agora|beleza|ok|ja) )*(?:(?:eu )?(?:to|estou|fico|vou ficar) (?:no aguardo|aguardando|esperando)(?:$| (?:aqui|a|o|ele|ela|por|pela|pelo|da|do)\b)|(?:me )?(?:avise|avisa) (?:assim que|quando) (?:ele |ela |voce )?(?:achar|encontrar|terminar|acabar|ficar pronto)\b)/.test(command)||
        /^(?:(?:por favor|agora|entao) )*(?:(?:manda|mande|pede|peca) (?:pra |para )?(?:ele|ela|o minerador|a equipe|o agente) )?(?:ser (?:mais )?rapid[oa]|ser logo|(?:acabar|terminar) (?:logo|rapido)|seja (?:mais )?rapid[oa]|anda logo)(?: por favor)?$/.test(command);
    }
    function clarifiesSingleResult(command){
      return /^(?:(?:ah e|ah|e|entao|na verdade) )*(?:(?:e )?(?:pra|para) (?:achar|procurar|pesquisar|encontrar|trazer) )?(?:apenas|so|somente) (?:um|uma|1)(?: (?:infoproduto|produto|oferta|anuncio|loja|resultado))?(?: (?:ta|por favor))?$/.test(command);
    }
    function deliveryStatusText(activity,oneResult=false){
      if(!activity)return 'Não há uma entrega em andamento nesta reunião.';
      if(oneResult&&activity.resultLimit!==1)return activity.queued
        ?'Você quer só um resultado. O pedido na fila tem os critérios originais.'
        :'Você quer só um resultado. A busca em andamento tem os critérios do pedido inicial.';
      const prefix=oneResult?'Sim, o pedido é de um resultado. ':'';
      if(activity.queued)return prefix+'A entrega ainda está na fila.';
      const worker=activity.worker;
      if(worker==='Pesquisa de produto')return prefix+'O Minerador está trabalhando na busca.';
      if(worker==='Mestre')return prefix+'O Mestre está encaminhando o pedido.';
      return prefix+(worker?worker+' está trabalhando nessa entrega.':activity.mining?'A busca está em andamento.':'A entrega está em andamento.');
    }
    // A delivery needs an affirmative action or an identifiable deliverable.
    // Unclear speech, questions and comments belong to the conversation.
    function requestsDelivery(message,command){
      const plain=command.replace(/^(?:(?:por favor|agora|entao|ta bom|beleza|pronto|por gentileza|eu|por mim) )+/,'');
      if(!plain||conversationalFollowup(plain)||asksForTaskState(plain))return false;
      if(/^\s*(?:\/mac\b|@mac\b)/i.test(message))return true;
      const salesQuestion=/^(?:como|quanto|quantas|quantos|qual|quais)\b.*\b(?:vendemos|vendeu|faturamos|faturou|recebemos|recebeu|pedidos pagos|reembolsos|faturamento|taxa de conversao|ticket medio|total de vendas)\b/;
      if(salesQuestion.test(plain))return true;
      if(/^(?:nao|sem|e se|se (?:eu|voce|a gente)|quando|qual|quais|quem|por que|o que|que|como|quanto|quantas|quantos|sera que|vale a pena)\b/.test(plain))return false;
      const action=plain.replace(/^(?:(?:eu |a gente )?(?:quero que|preciso que|gostaria que) (?:(?:voce|voces|ele|ela|o agente) )?|voce (?:pode|consegue) |(?:pode|consegue|vamos|me) )+/,'');
      if(/^(?:crie|cria|criar|gere|gera|gerar|faca|faz|fazer|monte|monta|montar|prepare|prepara|preparar|produza|produzir|escreva|escreve|escrever|redija|desenhe|desenha|edite|editar|renderize|implemente|implementa|desenvolva|configure|conecte|integre|documente|compare|comparem|comparar|calcule|analise|analisar|avalie|revise|revisa|confira|confere|verifique|confirme|teste|testa|corrija|corrige|repare|ajuste|ajusta|melhore|melhora|mude|muda|troque|troca|remova|retire|acrescente|adicione|adiciona|reescreva|refaca|refaz|atualize|atualiza|apague|exclua|publique|posta|poste|programe|agende|abra|abre|abrir|feche|salve|exporte|baixe|baixa|importe|envie|manda|mande|encaminhe|pesquise|pesquisa|pesquisar|procure|procura|procurar|minere|minera|minerar|busque|buscar|ache|encontre|garimpe|traga|lista|liste|mostre|mostra|consulte|leia|leiam|entrega|entregue)\b/.test(action))return true;
      const noun=plain.replace(/^(?:(?:quero|queria|preciso (?:de|do|da)|gostaria (?:de|do|da)|me de|me da|o|a|os|as|um|uma|meu|minha|esse|essa|este|esta|mais|outro|outra|dois|duas|tres|quatro|cinco|\d+) )+/,'');
      if(/^(?:pagina(?: de vendas| de produto| completa| pronta| em html)|landing page|quiz|questionario|funil|vsl|banner|criativo|mockup|logo|logotipo|imagem|imagens|foto|arte|video|reels|roteiro|capa|carrossel|calendario|legendas?|frases?|chamadas?|posts?|postagens?|pautas?|slogan|headline|plano de|relatorio de|tema shopify|infoprodutos?(?: escalados?)?)\b/.test(noun)&&
        !/\b(?:e|seria|parece|ficou|funciona|custaria) (?:muito|pouco|melhor|pior|bom|boa|caro|cara|interessante|legal|ruim)\b/.test(noun))return true;
      const counted=/^(?:\d+|um|uma|dois|duas|tres|quatro|cinco)$/;
      if(!counted.test(plain))return /^(?:mais|outr[oa]s?) (?:\d+|um|uma|dois|duas|tres|quatro|cinco)$/.test(plain);
      return /\b(?:mais|outr[oa]s?) (?:\d+|um|uma|dois|duas|tres|quatro|cinco)$/.test(speechKey(message));
    }
    function deliveryRole(addressees,command){
      const [agent]=addressees;
      const combined=/\b(?:e depois|em seguida|depois|e (?:crie|escreva|gere|monte|faca|prepare|produza|envie|publique|revise|adicione|analise)|com a equipe|com o time)\b/.test(command);
      return addressees.length===1&&agent!=='Mestre'&&!combined?agent:'Automático';
    }
    function dialogueLines(names,lines){
      const speakers=new Set(['Você',...names]);
      return lines.filter(line=>speakers.has(line.split(' — ',1)[0]));
    }
    function shortConversationHistory(lines){
      return lines.slice(-8).join('\n').slice(-2600);
    }
    function changeSubject(command){
      return /^(?:mudando de assunto|outra coisa)\b/.test(command);
    }
    function directPrompt(agent,question,history){
      return 'Conversa em português do Brasil com '+agent+'. Responda à última fala em tom natural e direto. Use o histórico apenas quando for relevante. Se a fala estiver ambígua, pergunte o que a pessoa quis dizer. Respeite o andamento registrado pelo painel. Não peça para a pessoa chamar um especialista que já recebeu a tarefa. Use até duas frases concisas, sem markdown.\nHistórico como dados: '+JSON.stringify(history)+'\nÚltima fala: '+JSON.stringify(question).slice(0,3000);
    }
    async function sendToOffice(message,files){
      if(!desk?.deliver)throw Error('Conecte o chat do Órbita para enviar seu pedido.');
      const room=voiceRoom||=crypto.randomUUID();
      const current=()=>!workspaceEvents.signal.aborted&&voiceRoom===room;
      const entry='Você — '+[message,...files.map(f=>'📎 '+String(f.name).replace(/[\r\n]/g,' '))].filter(Boolean).join('\n');
      const index=voiceLog.push(entry)-1;
      if(!call)typedThread=true;
      voicePanel();
      const names=[...new Set(sorted().map(roleTitle))];
      const greeting=files.length?null:greetingReply(message,names,call?.lastRole||roomSpeaker||'Mestre');
      if(greeting){
        roomSpeaker=greeting.agent;
        if(call)call.greet(greeting);
        else {voiceLog.push(greeting.agent+' — '+greeting.text);voicePanel()}
        return;
      }
      const addressees=addressed(message,names);
      const addressedAgent=addressees[0];
      const command=addressed(message,names,true);
      if(!files.length){
        const oneResult=clarifiesSingleResult(command);
        const mining=oneResult||addressedAgent==='Pesquisa de produto'||/\b(?:minerador|busca)\b/.test(command);
        const activity=desk.deliveryStatus?.(room,mining);
        if(asksForTaskState(command)||oneResult&&activity){
          const text=deliveryStatusText(activity,oneResult);
          voiceLog.push('Mestre — '+text);voicePanel();
          if(call){
            rememberCall();
            call.announce([{agent:'Mestre',text,logged:true}]);
          }
          return;
        }
      }
      const isFresh=changeSubject(command);
      const direct=addressedAgent||(!isFresh&&(call?.lastRole||roomSpeaker))||'Mestre';
      if(!files.length&&!requestsDelivery(message,command)){
        try{
          if(!desk.round)throw Error('A conversa direta está indisponível.');
          const question=command?message:'Se apresente em uma frase como '+direct+' e pergunte como pode ajudar.';
          const history=isFresh||!command?'':shortConversationHistory(dialogueLines(names,voiceLog.slice(0,index)));
          const session=call;
          roomSpeaker=direct;
          if(session){
            session.focusConversation();
            session.lastRole=direct;
          }
          const answer=await desk.round(room,direct,directPrompt(direct,question,history),workspaceEvents.signal,session?()=>{}:undefined,
            {question,recent:history.slice(-1100),quick:false});
          if(current()){
            voiceLog.push(direct+' — '+answer);
            voicePanel();
            if(session&&call===session){
              rememberCall();
              const spoken=audible(answer);
              if(spoken&&session.lastRole===direct)session.announce([{agent:direct,text:spoken,logged:true}]);
            }
          }
        }catch(error){
          if(current()&&voiceLog[index]===entry){voiceLog.splice(index,1);voicePanel()}
          throw error;
        }
        return;
      }
      const session=call;
      const previous=session?.previousSearch;
      const role=deliveryRole(addressees,command);
      const ticket={};
      if(session)session.speakDelivery=ticket;
      const complete=run=>{
        if(!current())return;
        const lines=reportLines(run);
        if(session&&call===session)session.deliveryUpdate(ticket,lines);
        else {
          for(const line of lines)voiceLog.push('Órbita — '+line.agent+' · '+line.text);
          voicePanel();
        }
      };
      const progress=event=>{
        if(!current()||queueNotice(event)||!event.assigned)return;
        voiceLog.push('Mestre → '+(event.assigned==='Pesquisa de produto'?'Minerador':event.assigned));
        voicePanel();
      };
      try{
        const id=await desk.deliver(room,message,complete,previous,progress,role,files);
        if(!current())return;
        lastDelivery=id;
        if(call)rememberCall();
        voicePanel();
      }catch(error){
        if(current()&&voiceLog[index]===entry){voiceLog.splice(index,1);voicePanel()}
        throw error;
      }
    }
    workspaceEvents.signal.addEventListener('abort',()=>roomChat?.destroy(),{once:true});
    function voicePanel(){
      syncDock();
      roomChat?.sync(voiceLog,!!call);
      if(mode==='roomchat'&&q('.oroom-chat-pane')){
        q('.oroom-chat-pane [data-o=delivery]').hidden=!lastDelivery;
        q('[data-o=new-room]').hidden=!!call||!voiceLog.length;
      }
      const box=q('.ocall');if(!box)return;
      box.querySelector('[data-o=join]').hidden=!!call||busy;
      box.querySelector('.ocontrols').hidden=!call;
      box.querySelector('[data-o=mute]').textContent=micOff||call?.interrupted?'Ligar microfone':'Silenciar';
      box.querySelector('[data-o=mute]').disabled=!call?.connected;
      q('.obrief').hidden=q('.omeeting>p').hidden=!!call;
      const shortcut=q('[data-o=quickcall]');
      shortcut.hidden=!!call||busy||mode==='meet';
      box.querySelector(':scope > small').textContent=call?'A reunião continua em outras abas. Use Silenciar para pausar o microfone ou Encerrar para sair.':'Microfone contínuo · créditos do ElevenLabs. No modo rápido, o Mac usa Apple Intelligence para falas curtas. Histórico local.';
      const link=box.querySelector('[data-o=delivery]');
      if(link)link.hidden=!lastDelivery;
      const fast=box.querySelector('.ofast');
      fast.value=rapid?'mac':'codex';fast.disabled=!!call;
      fast.onchange=()=>{rapid=fast.value==='mac';try{localStorage.setItem(rapidKey,fast.value)}catch{}};
      const saved=recall(),menu=box.querySelector('.ohistory');
      menu.hidden=!!call||!saved.length;
      if(!call)menu.replaceChildren(new Option('Retomar reunião neste navegador',''),...saved.map(r=>new Option(new Date(r.when).toLocaleString('pt-BR')+' · '+r.log[0].slice(7,45),r.id)));
      box.querySelector('[data-o=forget]').hidden=!!call||!saved.length;
      box.querySelector('output').textContent=voiceStatus;
      box.querySelector('a').hidden=!voiceLog.length;
      if(voiceLog.length)box.querySelector('a').href='data:text/plain;charset=utf-8,'+encodeURIComponent(voiceLog.join('\n\n'));
      box.querySelector('.olog').textContent=voiceLog.slice(-3).join('\n');
      q('[data-o=begin]').hidden=busy||!!call;
    }
    function endVoice(msg='Reunião encerrada'){
      const c=call;if(!c)return;
      closeVoices();rememberCall();delete world.dataset.conversation;call=null;c.abort.abort();c.mic?.cancel();c.ctx?.close().catch(()=>{});
      voiceStatus=msg;micOff=false;world.dataset.talker='';
      speaker='';participants=[];busy=false;closing=false;phase='';paint(true);voicePanel();
    }
    function startVoice(fresh=false){
      if(call||busy)return;
      if(!desk?.speech||!window.OrbitaDitado?.supported()){voiceStatus='Abra o escritório conectado ao Mac e permita o microfone.';voicePanel();return}
      closeVoices();
      if(!typedThread)roomSpeaker='';
      if(fresh){topic='';q('.obrief').value='';draft=[];q('.participants')?.querySelectorAll('input').forEach(i=>i.checked=false)}
      const saved=recall().find(r=>r.id===q('.ohistory').value);
      if(saved||!typedThread){
        voiceLog=saved?.log||[];voiceRoom=saved?.id||crypto.randomUUID();
        lastDelivery=typeof saved?.delivery==='string'?saved.delivery:'';
      }
      typedThread=false;feed=[];phase='';micOff=false;
      const c=call={abort:new AbortController(),seq:0,voices:[],lastRole:roomSpeaker,ctx:new (window.AudioContext||window.webkitAudioContext)()};
      const {signal}=c.abort;
      const status=s=>{if(call===c){world.dataset.conversation=busy&&!c.source?'waiting':'live';voiceStatus=s;voicePanel()}};
      const fail=e=>{if(call===c)endVoice(e.message||'Confira a conexão de voz.')};
      const alive=n=>call===c&&n===c.seq;
      function stopWatch(){
        cancelAnimationFrame(c.sync);
        world.querySelectorAll('.oseat[data-volume]').forEach(el=>delete el.dataset.volume);
      }
      let last=0,frames=0,quietSince=0,preview=null,tries=0,recording=false,audioClock=0;
      function discardDraft(){
        preview?.controller.abort();preview=null;
      }
      function resetInput(){
        discardDraft();last=frames=tries=0;recording=false;quietSince=audioClock;
        c.mic?.reset();
      }
      function turn(){
        c.seq++;c.job?.abort();c.job=new AbortController();
        stopWatch();
        if(c.source){c.source.stop();c.source=null}
        world.dataset.talker='';speaker='';participants=[];busy=closing=false;phase='';
        return c.seq;
      }
      signal.addEventListener('abort',()=>{discardDraft();turn()},{once:true});
      const ready=()=>{status(micOff?'Microfone desligado':c.interrupted?'Microfone interrompido · toque em Ligar microfone':'Ouvindo · fale quando quiser'+(c.lastRole?' · '+c.lastRole:''));drain()};
      function recover(e,n){
        if(!alive(n))return;
        if([401,403].includes(e.status)&&!e.delivery)return fail(e);
        turn();resetInput();paint(true);
        status(micOff?'Microfone desligado':(e.message||'Falha de voz.')+' · Pode falar de novo.');
        if(e.delivery)announce([{agent:'Mestre',text:audible(e.message)||'Não consegui enviar o pedido. Confira a conexão no painel.'}]);
      }
      function previewWords(){
        if(preview||tries>=9||!c.mic?.snapshot||!recording)return;
        const audio=c.mic.snapshot();
        if(!audio||audio.length>900000)return;
        const controller=new AbortController();
        tries++;
        preview={controller,activity:c.mic.activity?.(),result:desk.speech('dictate',{audio},controller.signal).catch(()=>null)};
      }
      async function finish(){
        if(!recording||micOff||call!==c)return;
        const n=c.seq,job=c.job;
        if(preview&&preview.activity!==c.mic.activity?.())discardDraft();
        const early=preview;preview=null;
        job.signal.addEventListener('abort',()=>early?.controller.abort(),{once:true});
        const audio=c.mic.snapshot();
        resetInput();
        if(!audio){busy=closing=false;status('Fala muito curta. Pode repetir?');return}
        busy=closing=true;
        status('Transcrevendo no Mac…');
        try{
          let r=await early?.result;
          for(let retry=0;!r?.text?.trim()&&alive(n);retry++){
            try{r=await desk.speech('dictate',{audio},job.signal);break}
            catch(e){
              if(e.status!==429||retry>=3)throw e;
              await new Promise(resolve=>setTimeout(resolve,55*(retry+1)));
            }
          }
          if(!alive(n))return;
          if(/^(?:e|a|o|ah+|ahn|ahem|uhm|hum+|um)(?: (?:ah+|ahn|ahem|uhm|hum+|um))*$/.test(speechKey(r?.text||''))){turn();ready();return}
          if(!r?.text?.trim()){turn();status('Não entendi. Pode repetir?');return}
          if(c.lastSpoken&&performance.now()-c.lastSpoken.at<4500&&sameSpeech(r.text,c.lastSpoken.text)){
            turn();ready();return;
          }
          await c.ready;
          if(alive(n))await reply(r.text.trim(),n);
        }catch(e){recover(e,n)}
      }
      function onLevel(v,position){
        if(micOff||call!==c||!c.mic)return;
        const now=audioClock=position??performance.now();
        const playing=!!c.source||performance.now()<(c.echoUntil||0);
        if(preview&&v>.22)discardDraft();
        if(v>(recording ? .25 : playing ? .39 : busy ? .34 : .31)){
          if(!frames)c.loudAt=now;
          ++frames;
          if(recording||(frames>=(busy||playing?4:2)&&(!(busy||playing)||now-c.loudAt>=118))){
            if(!recording){
              // Keep the pre-roll in this same stream. Only invalidate the old reply.
              const interrupted=busy;
              turn();recording=true;
              if(interrupted){if(c.lastSpoken)c.lastSpoken.at=performance.now();voiceLog.push('Sistema — fala interrompida pelo usuário.');paint(true)}
              status('Ouvindo sua fala…');
              desk.speech('conference',{prepare:true,local:rapid},signal).catch(()=>{});
            }
            last=now;
          }
        }else frames=0;
        if(!recording&&!frames&&!busy&&announcements.length)drain();
        if(recording&&!frames){
          const pause=now-last;
          if(pause>(preview?380:500))finish();
          else if(pause>150&&v<.22)previewWords();
        }
        // Do not accumulate minutes of silence or the last assistant's speech.
        if(!recording&&!frames&&now-quietSince>(playing?300:700)){c.mic.reset();quietSince=now}
      }
      function inputLost(id){
        if(call!==c||id!==c.openId||micOff)return;
        c.mic=null;c.interrupted=true;resetInput();
        if(!busy)ready();else voicePanel();
      }
      async function openMic(){
        const id=c.openId=(c.openId||0)+1;
        const mic=await window.OrbitaDitado.start({signal,continuous:true,onLevel,
          onError:()=>inputLost(id),onLimit:()=>{if(recording)finish();else resetInput()}});
        if(call!==c||micOff||id!==c.openId){mic.cancel();return}
        c.interrupted=false;c.mic=mic;resetInput();
      }

      function autoRole(s,names){
        const match=[['Design',/\b(?:cores?|cor|paleta|tipografia|estilo visual|layout|azul|verde|vermelho|amarelo|laranja|lilas|roxo|rosa|bege)\b/],
          ['Copy',/\b(?:frase|legenda|slogan|headline|gancho|copy|chamada)\b/],
          ['Pesquisa de produto',/\b(?:biblioteca de anuncios?|miner[ae]\w*|anuncios? escalados?)\b/],
          ['Desenvolvimento',/\b(?:codigo|programar|bug|programacao)\b/],
          ['Marca',/\b(?:nome|posicionamento|identidade)\b/]].find(([a,re])=>names.includes(a)&&re.test(s));
        return match?.[0]||'Mestre';
      }
      function discussion(words,names,mentioned,pool){
        const s=speechKey(words);
        const solo=/\b(?:so voce|somente|apenas|so o|so a|sozinho|sozinha)\b/.test(s);
        const open=words===topic||/\b(?:debater|debatam|conversem|reuniao|vamos|conversar|discutir|discutam|decidir|planejar|estrategia|o que fazer|o que acham|como podemos|como a gente|como vamos|como faco|como vender|quero lancar|preciso de ideias|equipe|voces|time|pessoal|me ajudem|campanha|lancamento|sugestoes|preciso decidir|me ajude a pensar|o que voce sugere|como a gente pode|quero abrir|quero montar|estou pensando|to pensando|estava pensando|tava pensando)\b/.test(s);
        const separate=/\b(?:cada um|cada agente|uma sugestao curta|por pessoa)\b/.test(s);
        const direct=mentioned.length?mentioned:pool;
        const follow=c.panel&&(c.awaiting||/^(?:e |mas |nao |prefiro |agora |acho |vamos |sim |concordo|discordo|gostei|isso|muda|troca|por que|sem |com |ok |pode |na verdade|so tenho)/.test(s+' '));
        if(solo||separate||mentioned.length>1&&!open||direct.length===1&&direct[0]!=='Mestre'||!open&&!follow&&direct.length<2)return;
        const subjects=[
          [/\b(?:video|reels|criativo|tiktok|capcut)\b/,['Copy','CapCut']],
          [/\b(?:instagram|facebook|redes sociais|postagens)\b/,['Social Media','Copy']],
          [/\b(?:quiz|funil|pagina de vendas|checkout)\b/,['Funil','Copy']],
          [/\b(?:shopify|programar|aplicativo|bug|sistema)\b/,['Desenvolvimento','UI/UX Pro Max']],
          [/\b(?:identidade|logo|embalagem|design|visual|banner)\b/,['Marca','Design']],
          [/\b(?:anuncios|trafego|conversao|escala)\b/,['Copy','Desempenho']],
          [/\b(?:produto|oferta|preco|infoproduto)\b/,['Produto e oferta','Copy']]
        ];
        const match=subjects.find(([re])=>re.test(s));
        const fixed=direct.filter(a=>a!=='Mestre');
        const options=fixed.length?fixed:match?.[1]||(follow?c.panel:null)||['Marca','Copy'];
        const members=[...new Set([...options,...(fixed.length?[]:['Marca','Copy','Design'])])].filter(a=>names.includes(a)).slice(0,fixed.length||2);
        if(!members.length)return;
        c.panel=members;
        return mentioned.includes('Mestre')?[...members,'Mestre']:members;
      }
      function player(name,n,job){
          async function prepareClip(text){
          if(!alive(n))return;
          const clip=await desk.speech('conference',{agent:name,text},job);
          if(!alive(n))return;
          desk.speech('conference',{prepare:true,local:rapid},signal).catch(()=>{});
          const bytes=Uint8Array.from(atob(clip.src.split(',')[1]),x=>x.charCodeAt(0));
          const audio=await c.ctx.decodeAudioData(bytes.buffer);
          if(!alive(n))return;
          return {audio,clip};
          }
          async function say(text,prepared){
          if(!alive(n))return;
          status(name+' — '+text.slice(0,220));
          const dataClip=prepared||await prepareClip(text);
          if(!alive(n))return;
          const {audio,clip}=dataClip;
          if(c.ctx.state!=='running')await c.ctx.resume();
          if(!alive(n))return;
          if(c.ctx.state!=='running')throw Error('O navegador pausou o som. Confira a saída de áudio.');
          const source=c.source=c.ctx.createBufferSource();source.buffer=audio;const meter=c.ctx.createAnalyser();meter.fftSize=512;source.connect(meter);meter.connect(c.ctx.destination);
          const data=new Float32Array(512),el=[...world.querySelectorAll('.oseat')].find(el=>el.dataset.name===identity(name));
          function sample(){
            if(!alive(n)||c.source!==source||!el)return;
            meter.getFloatTimeDomainData(data);
            let energy=0;for(const x of data)energy+=x*x;
            el.dataset.volume=Math.min(1.6,Math.sqrt(energy/512)*10).toFixed(2);
            c.sync=requestAnimationFrame(sample);
          }
          sample();
          world.dataset.talker=identity(name);phase=name+' falando';
          c.lastSpoken={text,at:performance.now()};
          await new Promise((resolve,reject)=>{
            const guard=setTimeout(()=>{
              if(c.source===source){source.stop();c.source=null;stopWatch();world.dataset.talker=''}
              reject(Error('O navegador pausou o áudio. A resposta está no texto.'));
            },audio.duration*1000+2500);
            source.onended=()=>{clearTimeout(guard);resolve()};
            source.start();paint(true);status(name+' · '+clip.name)
          });
          if(!alive(n))return;
          stopWatch();world.dataset.talker='';c.source=null;c.lastSpoken.at=performance.now();
          c.echoUntil=performance.now()+180;
          if(!recording&&!frames){c.mic?.reset();quietSince=audioClock}
          }
        return {say,prepareClip};
      }
      const announcements=[];
      const pendingOrders=new Map();
      function logAnnouncements(lines){
        for(const {agent,text,logged} of lines)if(!logged)voiceLog.push(agent+' — '+text);
        voicePanel();rememberCall();
      }
      function announce(lines){
        announcements.push(...lines);
        drain();
      }
      function deliveryText(lines){
        return lines.map(line=>({...line,agent:'Órbita',text:line.agent+' · '+line.text}));
      }
      function deliveryUpdate(ticket,lines){
        if(c.speakDelivery===ticket&&!recording&&!busy)announce(lines.map(line=>({...line,delivery:true})));
        else logAnnouncements(deliveryText(lines));
      }
      function focusConversation(){
        c.speakDelivery=null;
        const keep=announcements.filter(line=>!line.delivery);
        logAnnouncements(deliveryText(announcements.filter(line=>line.delivery)));
        announcements.splice(0,announcements.length,...keep);
      }
      c.focusConversation=focusConversation;
      c.deliveryUpdate=deliveryUpdate;
      c.greet=line=>{
        focusConversation();
        roomSpeaker=c.lastRole=line.agent;
        announce([line]);
      };
      async function drain(){
        if(call!==c||busy||recording||frames||!announcements.length)return;
        const n=turn();
        busy=true;
        try{
          while(alive(n)&&announcements.length){
            const {agent,text,logged,delivery}=announcements.shift();
            speaker=agent;
            if(!logged){voiceLog.push((delivery?'Órbita — '+agent+' · ':agent+' — ')+text);voicePanel();rememberCall()}
            try{await player(agent,n,c.job.signal).say(text)}
            catch(e){
              if(!alive(n))return;
              if([401,403].includes(e.status))throw e;
              voiceLog.push('Sistema — Falha no áudio de '+agent+'. Confira a entrega no chat.');
              voicePanel();
            }
          }
        }catch(e){recover(e,n)}
        finally{
          if(alive(n)){busy=false;speaker=phase='';paint(true);ready()}
        }
      }
      function spokenPrice(words){
        const units='zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ');
        const tens='zero dez vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split(' ');
        function number(s){
          if(/^\d{1,4}$/.test(s))return Number(s);
          const [a,b,...extra]=s.toLowerCase().split(' e ');
          if(extra.length)return;
          if(!b&&units.includes(a))return units.indexOf(a);
          if(tens.indexOf(a)>=2&&(!b||units.indexOf(b)>0&&units.indexOf(b)<10))return tens.indexOf(a)*10+(b?units.indexOf(b):0);
        }
        return words.replace(/(\bpreço (?:de |por )?)([\p{L}\d]+(?: e \p{L}+)?) reais\b(?: e ([\p{L}\d]+(?: e \p{L}+)?) centavos?\b)?(?! e (?:\d|zero|um\b|dois|três|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|quinze|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta))/giu,(full,label,whole,part)=>{
          const amount=number(whole),cents=part?number(part):0;
          if(!amount||cents==null||cents>99)return full;
          return label+'R$ '+amount+','+String(cents).padStart(2,'0');
        });
      }
      function conversationOnly(raw,command){
        if(!command||conversationalFollowup(command))return true;
        if(/^(?:oi|bom dia|boa tarde|boa noite|e ai|ola)(?: minha| equipe| pessoal| linda| time| gente| agentes| tudo bem| ai)*$/.test(raw))return true;
        if(/^(?:a )?biblioteca (?:de anuncios?|da meta)(?: (?:do|da|no|na|em) .+)?$/.test(raw)&&c.filters)return true;
        if(/^(?:ai|equipe|pessoal|time|gente|minha equipe linda)$/.test(command))return true;
        const s=command.replace(/^(?:(?:entao|agora|pessoal|gente|equipe|por favor|voce|voces|eu) )+/,'');
        if(/^(?:mudando de assunto|outra coisa) (?:quero (?:falar|conversar|pensar)|vamos (?:falar|conversar|pensar)|estou pensando|o que voce acha)\b/.test(s))return true;
        if(/^(?:oi|ola|ei|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|tudo (?:bem|bom)|ate mais|ok|beleza|otimo|perfeito|certo|isso|entendi|combinado|sim|nao|pronto|ta|e ai|legal|pode ir|pode comecar|manda ver|vamos la|pode falar|mudando de assunto|outra coisa|esquece|deixa pra la)(?: (?:ai|mesmo|muito|equipe|pessoal|gente|time|minha|linda|obrigad[oa]|por favor))*$/.test(s))return true;
        if(/^(?:ta me ouvindo|esta me ouvindo|me ouve|me escuta|fala comigo|ta ai|esta ai|cade voce|quem (?:e|sao) (?:voce|voces)|faz parte|me ouvindo|voltou|qual (?:e )?(?:a )?sua (?:funcao|especialidade)|como vai|tudo bem|que (?:ta|esta) faltando)\b/.test(s))return true;
        if(/^(?:nao|sem|se (?:a gente|eu|voce|nos)|e se|caso|imagina|imagine|suponha|sera que|quando (?:eu|voce|a gente)|antes de|talvez|depois (?:a gente|nos)|so (?:simule|simula|conversar|discutir)|apenas (?:simule|discuta))\b/.test(s))return true;
        if(/\b(?:conversem|conversar|discutam|discutir|debatam|debater) entre (?:si|voces)\b/.test(raw))return true;
        if(/^(?:(?:eu|vamos|quero|preciso|queria|so|pode|podemos|a gente|me|nos|gostaria de) )*(?:discutir|debater|discutam|debatam|conversar|conversem|falar com|ouvir|chamar|planejar juntos|pensar juntos|trocar ideias|bater um papo|estou pensando|to pensando|tava pensando|estava pensando|sugira|de uma (?:ideia|frase)|outr[ao] (?:nome|ideia)|ajude a pensar|tenho|acho que|prefiro|concordo|discordo)\b/.test(s))return true;
        if(/^(?:(?:o )?que (?:voce |voces |a gente )?(?:acha\w*|faria\w*|sugere\w*|recomenda\w*|e isso|vamos|fazemos)|qual (?:e )?(?:a |o )?(?:sua |melhor )?(?:ideia|opiniao|estrategia|sugestao)|qual nome|como (?:voce |voces |a gente |eu )?(?:faria\w*|criaria\w*|montaria\w*|seria|posso|podemos|funciona|faco|faz|criar|fazer|montar|vender|assim|vamos)|por que|me diga (?:sua opiniao|o que acha)|vale a pena|da pra fazer isso|preciso decidir|preciso de ideias|quero (?:uma? )?(?:opiniao|ideia|sugestao))\b/.test(s))return true;
        if(/^(?:quero |gostaria de |preciso )?(?:saber )?(?:se )?(?:voce )?(?:consegue|pode) (?:fazer isso|me ouvir|me escutar|conversar|me responder|falar|me ajudar)$/.test(s))return true;
        if(/^(?:\d+ reais|so tenho|o preco seria|pra melhor|e dai entao|a gente vai|depois vamos|primeiro nos temos que)\b/.test(raw))return true;
        if(c.filters?.planned&&/^(?:e depois|e remoto|ai temos que|temos que (?:melhorar|pensar|discutir))\b/.test(raw))return true;
        return false;
      }
      // A meeting can span many short turns. The brief only contains recognized
      // filters, never agent replies or actions discussed for after the search.
      const cancelHunt=/\b(?:nao (?:va|vai|ir|corra|traga|trazer|busque|buscar|busca|garimpe|minere|minerar|procure|procurar|pesquise|pesquisar)|sem (?:ir atras|buscar|trazer|garimpar))\b/;
      function collectMiningBrief(words){
        const parser=window.OrbitaMiningQuery;
        if(!parser)return;
        const key=speechKey(words);
        if(cancelHunt.test(key)||window.OrbitaOffers?.skipLibrary(words)||/\b(?:esquece|esqueca|outra coisa|mudando de assunto|mudar de assunto|nova (?:pesquisa|busca)|cancele|cancelar|pare|nao (?:quero|mande|manda|mandar|abra|procure|pesquise|e pra|e para)|sem (?:abrir|procurar|minerar|pesquisar))\b/.test(key)){
          c.filters=null;
          c.brief='';
          if(!/^(?:nova pesquisa|nova busca)\b/.test(key))return;
        }
        const start=/\b(?:minerador|biblioteca (?:de anuncios?|da meta)|(?:ofertas?|anuncios?|infoprodutos?) escalad[oa]s?|minere|minerar)\b/.test(key);
        if(!start&&!c.filters)return;
        if(/^(?:como|por que|sera que|se eu|quem|quando|qual|so simule|apenas simule)\b/.test(key))return;
        const niches=/\b(?:receitas? (?:para |pra |de )?emagrecer|emagrecimento|pedagogia|biblic[oa]s?|relacionamentos?|renda extra|receitas?)\b/g;
        const terms=key.match(niches)||[];
        const onlyTopics=terms.length&&!key.replace(niches,'').replace(/\b(?:e|ou|de|tambem|do|da|nicho|nos|no|os|mais|quero|agora|so)\b/g,'').trim();
        const filter=/^(?:e |com |quero |so |tem que ser |no |na |em |nos |pelo |por |ao |mais |ha |de )*(?:menos|minimo|mais de|\d+|brasil|portugal|espanha|estados unidos|todos os paises|info ?pro(?:dutos?)?|escalad[ao]s?)\b/.test(key);
        if(!start&&!onlyTopics&&!filter)return;
        const q=parser.refinement(words.replace(/\bde\s+de\b/gi,'de'));
        if(!start&&!onlyTopics&&!q.minAds&&!q.minDays&&!q.limit&&!q.worldwide&&q.country==='ALL'&&!/^(?:info ?produtos?|escalad[ao]s?)$/.test(key))return;
        const f=c.filters??={terms:[]};
        const planning=/\b(?:vamos|temos que|tem que|precisamos|quero|preciso|depois|a gente vai)\b.*\b(?:minerar|procurar|pesquisar|buscar|ir atras|minerador (?:para |pra )?(?:ir |va )?atras)\b/.test(key);
        if(planning&&!/\b(?:so conversar|so planejar|apenas discutir|simular)\b/.test(key))f.planned=true;
        if(/\b(?:ofertas?|info ?pro(?:dutos?)?|escaladas|por produto)\b/.test(key))f.offers=true;
        if(/\b(?:lojas?|por marca|por anunciante)\b/.test(key))f.offers=false;
        if(q.minAds)f.minAds=q.minAds;
        if(q.minDays)f.minDays=q.minDays;
        if(q.limit)f.limit=q.limit;
        if(q.country!=='ALL'||q.worldwide)f.countries=q.countries||[q.country];
        if(terms.length){
          if(/\b(?:agora so|apenas|somente|em vez de|na verdade so)\b/.test(key))f.terms=[];
          for(const term of terms){
            const name=term.replace(/^biblic[oa]s?$/,'bíblico').replace(/^relacionamentos$/,'relacionamento');
            if(!f.terms.includes(name))f.terms.push(name);
          }
        }else if(q.keyword&&q.keyword!=='curso online'&&!f.terms.length&&/\b(?:anuncios?|ofertas?|produtos?|infoprodutos?|nichos?) (?:escalad[oa]s? )?(?:de|do|da|sobre)\b/.test(key)){
          f.terms=(q.keywords||[q.keyword]).map(parser.subjectName).filter(Boolean);
        }
        return !!(onlyTopics||filter)&&!start;
      }
      // A saved meeting can be resumed after a reload. Never replay an order.
      for(const entry of voiceLog){
        if(entry.startsWith('Você — '))collectMiningBrief(entry.slice('Você — '.length));
        else if(c.filters&&/^Órbita — (?:Pedido enviado|Entrega na fila)/.test(entry))c.filters.planned=false;
      }
      function briefText(f,now){
        const label=f.offers?'Ofertas escaladas':'Anúncios';
        const markets=f.countries||[];
        const regions=new Intl.DisplayNames('pt-BR',{type:'region'});
        return [
          (f.limit&&!now.limit&&!now.resultLimit?f.limit+' ':'')+label+' de '+f.terms.join(', ')+'.',
          now.country==='ALL'&&!now.worldwide&&markets.length&&(markets[0]==='ALL'?'Todos os países.':'Em '+markets.map(code=>regions.of(code)).join(' e ')+'.'),
          !now.minAds&&f.minAds&&'Pelo menos '+f.minAds+' anúncios ativos'+(f.offers?' por oferta':'')+'.',
          !now.minDays&&f.minDays&&'Há pelo menos '+f.minDays+' dias.'
        ].filter(Boolean).join(' ');
      }
      // Only carry structured filters spoken by the person in this room.
      // Never replay another agent's text as an instruction to the browser.
      function miningOrder(words){
        const parser=window.OrbitaMiningQuery;
        const live=/\b(?:abrir|abre|abra) (?:as? |uma? |novas? |outras? )*(?:abas?|guias?|biblioteca|chrome)\b/.test(speechKey(words));
        const request=[words.replace(/\binfopro\b/gi,'infoprodutos')];
        if(parser){
          const now=parser.refinement(request[0]);
          const discover=parser.discovery(words);
          const broad=!now.keyword;
          if(discover){
            if(c.filters?.planned&&c.filters.terms.length&&!now.keyword&&
              !/\b(?:nov[oa]s? (?:busca|pesquisa)|do zero|outros? nichos?)\b/.test(speechKey(words)))request.push(briefText(c.filters,now));
            if(live)request.push('Em tempo real.');
            return request.join(' ');
          }
          if(broad&&c.filters?.terms.length){
            request.push(briefText(c.filters,now));
            if(live)request.push('Em tempo real.');
            return request.join(' ');
          }
          const info=/\b(?:info ?pro(?:dutos?)?|produtos? digitais|cursos? online)\b/;
          const recent=voiceLog.slice(0,-1).filter(l=>l.startsWith('Você — ')).slice(-9).reverse();
          let subject=!!now.keyword,product=info.test(speechKey(words)),count=now.limit||now.resultLimit,ads=now.minAds,days=now.minDays;
          let market=now.worldwide||now.country!=='ALL';
          if(broad)for(const line of recent){
            const prior=line.slice('Você — '.length),key=speechKey(prior);
            if(window.OrbitaOffers?.skipLibrary(prior)||/\b(?:nao (?:mande|manda|quero|procure|pesquise|abra|e pra)|pare|cancele|cancelar|esquece|outra coisa|mudar de assunto)\b/.test(key))break;
            if(!/\b(?:minerador|escalad[oa]s?|anuncios?|ofertas?|biblioteca|procurar|pesquisar|com pelo menos|por mais de|tem que ser)\b/.test(key)&&!info.test(key)){
              if(/^(?:e ai|pronto|o que e isso|e agora|ok|entendi|sim|certo|beleza|boa noite equipe)$/.test(key))continue;
              break;
            }
            const q=parser.refinement(prior);
            if(!subject&&q.keyword){
              const terms=(q.keywords||[q.keyword]).map(parser.subjectName).filter(Boolean);
              if(terms.length&&q.keyword!=='curso online')request.push((info.test(key)?'Infoprodutos de ':'Anúncios de ')+terms.join(', ')+'.');
              subject=true;
            }
            if(!product&&info.test(key)){
              product=true;
              if(!request.at(-1).startsWith('Infoprodutos de '))request.push('Infoprodutos.');
            }
            if(!ads&&q.minAds){ads=q.minAds;request.push('Pelo menos '+ads+' anúncios ativos.')}
            if(!days&&q.minDays){days=q.minDays;request.push('Há pelo menos '+days+' dias.')}
            if(!count&&(q.limit||q.resultLimit)){count=q.limit||q.resultLimit;request.push(count+(product?' infoprodutos.':' ofertas.'))}
            if(!market&&(q.worldwide||q.country!=='ALL')){
              market=true;
              const regions=new Intl.DisplayNames('pt-BR',{type:'region'});
              request.push(q.worldwide?'Todos os países.':'Em '+(q.countries||[q.country]).map(code=>regions.of(code)).join(' e ')+'.');
            }
            if(q.keyword&&/\b(?:minere|busque|procure|pesquise|procurar|pesquisar|buscar)\b/.test(key))break;
          }
          if(!parser.parse(request.join(' ')).keyword)request.push('Anúncios de oferta.');
        }
        if(live)request.push('Em tempo real.');
        return request.join(' ');
      }
      async function reply(words,n,agendaOnly=false){
        if(!words){turn();ready();return}
        if(/^(?:pare|parar|pausa|pause|um momento|espera|deixa eu falar|so um minuto)$/.test(speechKey(words))){announcements.length=0;turn();ready();return}
        voiceLog.push('Você — '+words);voicePanel();
        const names=[...new Set([...sorted().map(roleTitle),...c.voices.map(v=>v.agent).filter(Boolean)])],s=normalizeOffice(words).replace(/^(?:copie|copia|copi|cope|coppy)(?=,| )/,'copy');
        const mentioned=addressed(s,names),pool=[...new Set(draft.map(roleTitle))];
        const command=addressed(s,names,true),raw=speechKey(words);
        const greeting=greetingReply(words,names,pool.length===1?pool[0]:c.lastRole);
        if(greeting){
          busy=closing=false;
          c.greet(greeting);
          return;
        }
        const talking=conversationOnly(raw,command);
        const miner=mentioned.includes('Pesquisa de produto')||(!mentioned.length&&(!!c.brief||pool.length===1&&pool[0]==='Pesquisa de produto'));
        const veto=cancelHunt.test(command)||/^(?:agora |por favor |entao )*nao (?:e pra|e para|manda|mande|pede|peca)\b/.test(raw)||/^(?:(?:por favor|voce|agora|entao) )*nao (?:publique|publicar|envie|enviar|mande|mandar|poste|postar|agende|agendar|compartilhe|apague|exclua|compre)\b/.test(command)||/\b(?:nao (?:quero|procure|pesquise|busque|minere|abra|execute|precisa|faca)|sem (?:abrir|procurar|pesquisar|minerar)|so (?:conversar|planejar|discutir)|como (?:voce )?(?:faria|pesquisar|minerar)|se (?:eu|voce)|conversem entre)\b/.test(command);
        const blockedSearch=/\b(?:nao (?:manda|mande|mandar|peca|pede|e (?:pra|para)|procura|pesquisa|vai|abre)|(?:apenas|so) (?:simule|simula|discutir|conversar|planejar)|sem (?:mandar|executar)|como (?:eu |a gente )?(?:mando|mandar|pedir|peco|faco)|se (?:eu|voce|a gente)|o que (?:esta|ta) faltando|por que|sera que|nao (?:consegue|comecou|esta|ta|pode|deve|tem acesso)|nao (?:e )?(?:para|pra) (?:abrir|procurar|mandar))\b/.test(speechKey(words));
        const oneResult=clarifiesSingleResult(command);
        const miningStatus=oneResult||mentioned.includes('Pesquisa de produto')||/\b(?:minerador|busca)\b/.test(command);
        const activity=desk.deliveryStatus?.(voiceRoom,miningStatus);
        const tickets=miningStatus?[c.mining].filter(Boolean):[...pendingOrders.values()];
        const activeTicket=tickets.find(ticket=>!ticket.queued)||tickets[0];
        const statusOnly=asksForTaskState(command)||oneResult&&!!(activity||activeTicket)||
          !/\b(?:vendas|faturamento|pagamentos|estornos|estoque|pedidos de hoje)\b/.test(command)&&/^(?:(?:e ai|entao|agora|voce|o minerador|ja) )*(?:abriu|achou|encontrou|foi procurar|foi atras|terminou|comecou|que (?:ta|esta) faltando|o que (?:ta|esta) faltando|ta faltando|falta o que|qual o status|conseguiu|ta conseguindo|quando achar|quando voce achar)\b/.test(command);
        const go=/^(?:(?:agora|entao|pronto|pode|vai|vamos|voce pode|voce tem que|quero que voce|e pra voce|pra voce) )*(?:procurar|buscar|pesquisar|minerar|abrir a aba|abrir uma aba|abre a aba|abrir a biblioteca)\b/.test(command);
        const priorBrief=c.filters;
        const planning=/^(?:(?:ai|primeiro|nao primeiro|nos|a gente|e|entao) )*(?:temos que|tem que|vamos|precisamos) (?:conversar com|falar com|selecionar|escolher|decidir|discutir|pensar|planejar)\b/.test(speechKey(words));
        const fragmentOnly=collectMiningBrief(words);
        const discover=window.OrbitaMiningQuery?.discovery(command);
        const search=/\b(?:minere|minerar|minera|pesquise|pesquisa|pesquisar|procure|procura|procurar|busque|busca|buscar|encontre|encontra|ache|abra|abre|abrir)\b/.test(command);
        const delegation=/^(?:(?:nao primeiro|primeiro|agora|pronto|entao|por favor|mestre|eu quero que|quero que|voce|pode|consegue|a gente tem que|gente tem que|tem que|vamos|e pra|pra) )*(?:(?:manda|mande|mandar|pede|peca|pedir|chama|chame|aciona|acione) (?:(?:para|pra|pro|ao|o|agente) )*(?:minerador|pesquisador|pesquisa de produto) )?(?:(?:pra|para|que|ele|ir|va|vai|comecar|comeca|comece|a|ja) )*(?:procurar|procure|procura|buscar|busque|busca|pesquisar|pesquise|pesquisa|minerar|minere|abrir|abre|abra)\b/.test(command);
        const explicit=/\b(?:minere|minerar|minera|minerador|biblioteca (?:de anuncios?|da meta)|anuncios escalados|ofertas escaladas|info ?pro(?:dutos?)?)\b/.test(command);
        const directHunt=/^(?:(?:ai|agora|pronto|mestre|entao|por favor|pode|voce pode|nos|a gente|gente|temos que|tem que|vamos|quero que|eu quero que|preciso que) )*(?:(?:manda|mande|mandar|pede|peca|pedir|coloca|coloque|bota|acione|aciona|chama|chame) (?:(?:para|pra|pro|ao|o|agente) )*(?:minerador|pesquisador|pesquisa de produto) )?(?:(?:pra|para|ele|que|ja|agora|vai|va|ir|corre|correr|corra) )*(?:atras (?:de|d[ao]s?)|em busca (?:de|d[ao]s?)|traga|trazer|acha|achar|encontrar|garimpar|garimpe|cacar|cace|levantar|levante)\b/.test(command);
        const hunt=directHunt&&(miner||/\b(?:minerador|pesquisador|pesquisa de produto|ofertas? escaladas?|anuncios? escalados?|infoprodutos?)\b/.test(speechKey(words)));
        const librarySubject=/\b(?:ofertas?|anuncios?|infoprodutos?|escalad[ao]s?|biblioteca|abas?|guias?|produtos?|lojas?|nichos?)\b/.test(command);
        const queryVerb=search||/\b(?:traga|trazer|levante|garimpe|mostre|encontre|ache|achem|buscar|busquem|procurem|minerem)\b/.test(command);
        const freshAds=(search||/\b(?:traga|encontre|ache|busquem|procurem|minerem)\b/.test(command))&&/\b(?:anuncios?|ads?)\b/.test(command)&&!/\b(?:meus?|minhas?|gerenciador|google ads|tiktok|roas|metricas|gastos?|desempenho)\b/.test(command);
        const miningIntent=discover||hunt&&(explicit||librarySubject||mentioned.includes('Pesquisa de produto'))||
          queryVerb&&(explicit||freshAds||miner&&(librarySubject||/^(?:pode |vai )?(?:procurar|pesquisar|buscar|procura|pesquise)$/.test(command)));
        const confirm=/^(?:(?:ai|agora|entao|pronto|sim|beleza|ok|ja) )*(?:pode ir|pode comecar|pode executar|pode procurar|pode pesquisar|manda ver|vai procurar|comece a busca)$/.test(command);
        const here=/\b(?:aqui na reuniao|na reuniao mesmo|nao vou abrir (?:o |no )?chat|sem (?:ir|abrir) (?:o |no )?chat)\b/.test(speechKey(words));
        const pendingBrief=priorBrief?.planned&&priorBrief.minAds&&priorBrief.terms.length&&!mentioned.some(a=>!['Mestre','Pesquisa de produto'].includes(a));
        const startBrief=pendingBrief&&(confirm||here&&/\bpode (?:ir|comecar)\b/.test(command))&&!veto&&!blockedSearch&&c.filters===priorBrief&&!window.OrbitaOffers?.skipLibrary(words);
        const fragment=!!(c.brief||c.mining||miner)&&!search&&!c.previousSearch&&
          /^(?:(?:e |com |so |eu quero que |tem que ser |que seja |pelo menos |no minimo |ao menos |por mais de )+)(?:info ?pro(?:dutos?)?|\w+(?: e \w+)? (?:anuncios?|dias?)|\d+ (?:anuncios?|dias?))\b/.test(speechKey(words));
        const mining=startBrief||!planning&&!veto&&!statusOnly&&!blockedSearch&&miningIntent&&(!talking||delegation||go||hunt||/^nao primeiro /.test(raw))&&!window.OrbitaOffers?.skipLibrary(words);
        const resume=!startBrief&&miner&&c.brief&&!veto&&!blockedSearch&&!window.OrbitaOffers?.skipLibrary(c.brief)&&/^(?:pode ir|vai procurar|pode procurar|pode pesquisar|pode comecar|pode executar|manda ver)$/.test(command);
        if(veto||blockedSearch||mentioned.length&&!miner)c.brief='';
        if(veto)c.previousSearch=null;
        const deliveryWords=spokenPrice(words.replace(/\be se publicar([.!]?)$/i,'e sem publicar$1'));
        const order=mining||resume?miningOrder(startBrief?'Procure as ofertas na Biblioteca da Meta.':resume?c.brief:deliveryWords):deliveryWords;
        const filters=(mining||resume)&&window.OrbitaMiningQuery?.parse(order);
        // A repeated request to start the same search is a progress check.
        const orderKey=filters?.keyword?'meta:'+JSON.stringify(filters):speechKey(order);
        const followMining=!veto&&!statusOnly&&!mining&&!resume&&c.previousSearch&&
          (!mentioned.length||miner||mentioned[0]==='Mestre')&&desk.canContinueMining?.(deliveryWords,c.previousSearch);
        const underway=pendingOrders.get(orderKey)||(c.mining&&(here||confirm)&&c.mining)||(statusOnly&&activeTicket)||
          (c.mining&&(resume||/^(?:pode ir|vai procurar|pode procurar|e ai)$/.test(command))&&c.mining);
        if((statusOnly||underway)&&!veto){
          busy=closing=false;
          // A status question is answered from the confirmed ticket; repeated
          // attempts to start it leave just one notice and never block a new turn.
          if(statusOnly||!underway.reported){
            if(underway)underway.reported=true;
            const tracked=underway&&{worker:[...underway.assigned].at(-1),queued:underway.queued,mining:underway.mining,resultLimit:underway.resultLimit};
            const text=deliveryStatusText(statusOnly?activity||tracked:tracked,oneResult);
            announce([{agent:'Mestre',text}]);
          }
          ready();return;
        }
        if((fragment||fragmentOnly&&!c.previousSearch&&!miningIntent&&!planning)&&!veto&&!blockedSearch&&!followMining){
          busy=closing=false;
          voiceLog.push('Órbita — Critérios da busca anotados.');
          ready();return;
        }
        const dispatch=followMining||resume||mining||!talking&&!confirm&&requestsDelivery(words,command);
        if(!agendaOnly&&!planning&&!statusOnly&&!veto&&!(blockedSearch&&miningIntent)&&dispatch){
          c.panel=null;c.awaiting=false;
          status('Enviando o pedido…');
          // A named addressee can arrive without a comma from dictation.
          // Never pin a prior participant or a multi-part order to one role.
          const role=mining||resume||followMining?'Automático':deliveryRole(mentioned,command);
          const room=voiceRoom;
          // The text classifier also understands "Design," as a locked role.
          // Remove only that vocative for a compound brief so Copy can join in.
          const chatWords=role==='Automático'&&!mining&&!resume&&!followMining&&mentioned.length===1&&mentioned[0]!=='Mestre'&&
            /^[^,:]{2,25}[,:]/.test(deliveryWords)&&addressed(deliveryWords.split(/[,:]/,1)[0],names,true)===''
            ?deliveryWords.replace(/^[^,:]{2,25}[,:]\s*/,''):deliveryWords;
          const request=mining||resume?'Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: '+order:chatWords;
          const previous=followMining?c.previousSearch:null;
          const ticket={mining:!!(mining||resume||followMining),resultLimit:filters?.resultLimit||filters?.limit,assigned:new Set()};
          c.latest=c.speakDelivery=ticket;c.previousSearch=null;
          pendingOrders.set(orderKey,ticket);
          if(!mining&&!resume){c.brief='';c.filters=null}
          if(ticket.mining){c.mining=ticket;c.brief=resume?c.brief:words;if(c.filters)c.filters.planned=false}
          try{
          const id=await desk.deliver(room,request,r=>{
            if(call!==c)return;
            if(pendingOrders.get(orderKey)!==ticket)return;
            pendingOrders.delete(orderKey);
            // Retain only the permission flag for this room. The server owns the filters.
            if(c.latest===ticket&&r.state==='done'&&r.tasks?.findLast(t=>t.miningSearch)?.miningSearch.openLibrary===true){
              c.previousSearch={chat:room,state:'done',tasks:[{miningSearch:{openLibrary:true}}]};
            }
            if(c.mining===ticket){c.mining=null;c.brief='';c.filters=null}
            deliveryUpdate(ticket,reportLines(r));
          },previous,event=>{
            if(call!==c||pendingOrders.get(orderKey)!==ticket)return;
            if(queueNotice(event)){ticket.queued=!!event.queued;return}
            if(event.assigned&&names.includes(event.assigned)&&!ticket.assigned.has(event.assigned)){
              ticket.assigned.add(event.assigned);
              voiceLog.push('Mestre → '+(event.assigned==='Pesquisa de produto'?'Minerador':event.assigned));
              voicePanel();
            }
            if(!ticket.mining||ticket.opened)return;
            if(event.label==='Biblioteca da Meta aberta no Mac'){
              ticket.opened=true;
              deliveryUpdate(ticket,[{agent:'Pesquisa de produto',text:'Abri a Biblioteca da Meta. Estou conferindo os anúncios.'}]);
            }
          },role);
          if(call!==c)return;
          if(c.latest===ticket)lastDelivery=id;
          if(!ticket.queued)voiceLog.push(filters?'Órbita — Pedido enviado ao Minerador · '+[...(filters.keywords||[filters.keyword]),...(filters.countries||[filters.country]),filters.resultLimit&&filters.resultLimit+' resultado'+(filters.resultLimit===1?'':'s'),filters.minAds&&filters.minAds+'+ anúncios',filters.minDays&&filters.minDays+'+ dias'].filter(Boolean).join(' · '):'Órbita — Pedido enviado para '+role+'.');voicePanel();rememberCall();
          }catch(e){
            if(pendingOrders.get(orderKey)===ticket)pendingOrders.delete(orderKey);
            if(c.mining===ticket){c.mining=null;c.brief=''}
            if(!alive(n)&&call===c)announce([{agent:'Mestre',text:audible(e.message)||'Falha no envio do pedido.'}]);
            throw e;
          }
          if(alive(n)){busy=closing=false;phase='';paint(true);ready()}
          return;
        }
        if(miner&&!veto&&!blockedSearch&&!window.OrbitaOffers?.skipLibrary(words)&&!statusOnly&&!c.mining&&/\b(?:anuncios|infoprodutos|ofertas)\b/.test(command)&&/\b(?:quero|preciso|meta|pelo menos)\b/.test(command))c.brief=words;
        focusConversation();
        const focus=autoRole(s,names);
        const group=/\b(?:todos|todas|cada um|cada agente|a equipe toda|o time todo|cada especialista|voces|rodada de ideias)\b/.test(s);
        if(mentioned.length){
          c.panel=null;
          draft=mentioned.map(identity);
          q('.participants')?.querySelectorAll('input').forEach(i=>i.checked=draft.includes(i.value));
        }
        const teamTalk=/\b(?:conversem|conversar|discutam|discutir|debatam|debater) entre (?:si|voces)\b/.test(s);
        const debate=teamTalk?discussion(words,names,mentioned.filter(a=>a!=='Mestre'),[]):mentioned.length===1?null:discussion(words,names,mentioned,group&&pool.length===1?[]:pool);
        c.awaiting=false;
        const focusAgent=!changeSubject(command)&&names.includes(c.lastRole)?c.lastRole:focus;
        const team=debate||(mentioned.length?mentioned:group&&pool.length?pool:[pool.length===1&&!changeSubject(command)?pool[0]:focusAgent]);
        const previousReplies=[],earlier=dialogueLines(names,voiceLog.slice(0,-1));
        let question=words;
        if(mentioned.length){
          if(!command)question='Se apresente em uma frase como '+team.join(' e ')+' e pergunte como pode ajudar.';
          else {
            const tokens=Array.from(words.matchAll(/[\p{L}\p{N}]+/gu));
            const start=tokens[tokens.length-command.split(' ').length]?.index;
            if(start!=null)question=words.slice(start);
          }
        }
        if(team.length>1)question=question.replace(/([.?!])\s*cada (?:um|agente|especialista) (?:d[eê]|faça|traga) uma (?:sugestão|ideia|proposta)(?: curta| breve)?[.!]?\s*$/i,'$1').trim()||words;
        roomSpeaker=c.lastRole=team.at(-1);
        participants=team.map(identity);busy=true;closing=true;
        let playing=null,preparing=Promise.resolve(),lastEnd=0;
        const job=c.job.signal;
        let missed=0;
        function voiceFailure(e,name){
          if(!alive(n))return;
          if(team.length===1||[401,403].includes(e.status)||job.aborted)throw e;
          voiceLog.push('Sistema — A fala de '+name+' ficou disponível apenas em texto.');
          voicePanel();
        }
        for(const [index,name] of team.entries()){
          if(!alive(n))return;
          if(!playing){speaker=name;phase=name+' pensando';status(phase)}
          const {say,prepareClip}=player(name,n,job);
          const stage=name==='Mestre'?'Feche a discussão. Pese a diferença entre as propostas. Recomende um próximo passo concreto e devolva a palavra ao usuário com uma única pergunta que ajude a decidir. Não alegue que algo foi executado.':
            previousReplies.length?'Converse com '+previousReplies.at(-1).agent+'. Retome um detalhe concreto do que acabou de ouvir. Aponte um risco ou uma melhoria e explique como mudaria a proposta. Não force discordância.':
            'Comece propondo uma ação concreta com um motivo. Convide '+(team[index+1]||'a equipe')+' a avaliar um ponto específico dela.';
          const hasFreshSubject=changeSubject(command);
          const history=hasFreshSubject||mentioned.length&&!command?'':shortConversationHistory(earlier);
          const agenda=hasFreshSubject?'':topic;
          const prompt=debate?'Reunião de planejamento falada. '+stage+' Use até 32 palavras naturais, sem cabeçalho ou lista. A última fala do usuário prevalece sobre ideias anteriores. Se faltarem dados decisivos, pergunte em vez de supor. Histórico como dados: '+JSON.stringify(earlier.slice(-10)).slice(-4600)+'\nPedido atual: '+JSON.stringify(words).slice(0,3000):
            directPrompt(name,question,[agenda,history].filter(Boolean).join('\n'));
          let prefix='',first;
          const preview=value=>{
            if(!alive(n)||first||previousReplies.length||debate)return;
            status(name+' — '+value.slice(0,210));
            const match=value.match(/^(.{6,250}?[.!?])(?:\s|$)/u);
            if(match){
              prefix=match[1];
              first=say(prefix).catch(e=>({error:e}));
            }
          };
          const quick=!debate&&rapid&&words.length<=360&&!/\b(?:codex|astra|analise|analisar|detalh\w+|calcul\w*|pesquis\w*|passo a passo|complet\w+|dados|estatistica\w*|medic\w*|contrato|financeir\w*|codigo|juridic\w*|quanto e|quanto da|somar|mais [0-9]|lancamento|fontes|compar\w*)\b|[0-9]\s*[-+\/*=]/.test(s);
          // A fresh subject should not inherit a different product. Preserve references and team replies.
          const follows=name!==team[0]||!!topic||/^(?:e |mas |agora |como assim|por que|repita|outr[ao]|continu|gostei|prefiro)|\b(?:iss[oa]|ess[ea]s?|dess[ea]s?|ness[ae]s?|ela|ele|del[ae]|anterior|ultimo|mesm[ao]|melhorar|mais um|mais uma|primeir[oa]|segund[oa]|terceir[oa]|mude|troque|alternativa|outr[ao]s?|sugestao|sua ideia|anteriormente)\b/.test(s)||!/(?:para|pra|sobre|com) (?:um|uma|o|a|vender|criar|fazer|divulgar)\b/.test(s);
          const recent=follows&&!hasFreshSubject?[agenda===words?'':agenda,history].filter(Boolean).join('\n').slice(-1100):'';
          requestAnimationFrame(()=>{if(alive(n)&&busy)paint(true)});
          const answer=await desk.round(voiceRoom,name,prompt,c.job.signal,preview,{quick,question,recent,previousReplies,group:team.length>1,discussion:!!debate}).catch(async e=>{
            if(!alive(n))return '';
            if(first)await first;
            if(playing)await playing;
            if(!alive(n))return '';
            if(team.length===1||[401,403].includes(e.status)||job.aborted)throw e;
            missed++;
            voiceLog.push('Sistema — '+name+' não respondeu nesta rodada.');
            voicePanel();
            return '';
          });
          if(!alive(n))return;
          if(!answer||previousReplies.some(v=>sameSpeech(v.text,answer)))continue;
          previousReplies.push({agent:name,text:answer.slice(0,900)});
          function publish(){
            if(debate)c.awaiting=answer.includes('?');
            voiceLog.push(name+' — '+answer);feed.push({name,body:answer});
          }
          if(!debate)publish();
          if(first){
            const result=await first;
            if(!alive(n))return;
            if(result?.error){voiceFailure(result.error,name);continue}
          }
          // Streamed punctuation can change in the final text. Never read the first sentence twice.
          let rest=answer.trim();
          if(prefix){
            const sentence=rest.match(/^(.{1,260}?[.!?])(?:\s|$)/u)?.[1];
            if(rest.startsWith(prefix))rest=rest.slice(prefix.length).trim();
            else if(sentence&&sameSpeech(sentence,prefix))rest=rest.slice(sentence.length).trim();
            else if(sameSpeech(prefix,rest))rest='';
            else if(speechKey(rest).startsWith(speechKey(prefix)+' '))rest=rest.split(/\s+/).slice(prefix.split(/\s+/).length).join(' ');
          }
          if(rest&&/[\p{L}\p{N}]/u.test(rest)){
            const spoken=rest.length<=900?rest:rest.slice(0,840).replace(/\s+\S*$/,'')+'… O restante está no texto da reunião.';
            if(debate){
              const prior=playing;
              // Serialize paid synthesis, independently of playback. At most one clip ahead.
              const prepared=preparing.then(()=>prepareClip(spoken)).catch(error=>({error}));
              preparing=prepared;
              playing=(async()=>{
                const previous=await prior;
                if(!alive(n))return;
                if(previous?.error)throw previous.error;
                const next=await prepared;
                if(!alive(n))return;
                if(next?.error){publish();voiceFailure(next.error,name);return}
                const gap=lastEnd+850-performance.now();
                if(lastEnd&&gap>0)await new Promise(resolve=>setTimeout(resolve,gap));
                if(!alive(n))return;
                publish();speaker=name;
                await say(spoken,next).catch(e=>voiceFailure(e,name));
                lastEnd=performance.now();
              })().catch(error=>({error}));
              if(prior){
                const result=await prior;
                if(!alive(n))return;
                if(result?.error)throw result.error;
              }
            }else await say(spoken).catch(e=>voiceFailure(e,name));
          }
          if(!alive(n))return;

        }
        if(playing){
          const result=await playing;
          if(!alive(n))return;
          if(result?.error)throw result.error;
        }
        if(missed&&!previousReplies.length)throw Error('A equipe não conseguiu responder nesta rodada.');
        busy=false;closing=false;participants=[];speaker='';phase='';paint(true);ready();
      }
      // Changing tab is not a new turn. Preserve input, in-flight requests and playback.
      async function reconnectMic(){
        if(call!==c||c.reopening||micOff||c.mic)return;
        c.reopening=true;
        try{
          await openMic();
          if(call===c&&!busy&&!recording)ready();
        }catch(e){
          if(call===c&&!micOff){
            micOff=true;c.interrupted=false;
            status(e.message||'Confira o microfone e toque em Ligar microfone.');
          }
        }finally{c.reopening=false}
      }
      c.announce=announce;
      c.visibility=async hidden=>{
        if(call!==c)return;
        if(hidden){rememberCall();return}
        if(c.ctx.state==='suspended'||c.ctx.state==='interrupted')c.ctx.resume().catch(()=>{});
        if(c.interrupted&&c.connected&&!micOff)await reconnectMic();
      };
      c.mute=async()=>{
        if(c.reopening)return;
        micOff=!micOff&&!c.interrupted;
        if(micOff){
          c.openId++;resetInput();c.mic?.cancel();c.mic=null;
          status('Microfone desligado');drain();return;
        }
        status('Abrindo microfone…');
        await reconnectMic();
      };
      turn();paint(true);
      desk.speech('conference',{prepare:true,local:rapid},signal).catch(()=>{});
      status('Conectando ao ElevenLabs…');
      c.ready=Promise.all([c.ctx.resume(),desk.speech('conference',{},signal),openMic()]).then(([,r])=>{
        if(call!==c)return;
        c.voices=r.voices;c.connected=true;
        if(recording||busy){voicePanel();return}
        if(!saved&&topic.trim()){const n=turn();return reply(topic.trim(),n,true).catch(e=>recover(e,n))}
        ready();
      }).catch(e=>{if(call===c)fail(e)});
    }
    listen(window,'pagehide',()=>endVoice());
    listen(document,'visibilitychange',()=>call?.visibility(!!document.hidden));
    workspaceEvents.signal.addEventListener('abort',()=>endVoice(),{once:true});
    const callWatch=new MutationObserver(syncDock);
    callWatch.observe(root,{attributes:true,attributeFilter:['hidden','class']});
    workspaceEvents.signal.addEventListener('abort',()=>callWatch.disconnect(),{once:true});
    function meeting(names){
      const header=names.join('|');
      if(!q('.obrief')||header!==meetingHeader){
        meetingHeader=header;
        info.innerHTML='<div class="omeeting"><div class="orow"><h2>Reunião</h2>'+button('collapse','close','Fechar painel')+'</div><div class="ocall"><button type="button" class="obtn" data-o="delivery" hidden>Ver pedido no chat</button><select class="ofast" aria-label="Modo de conversa"><option value="mac">Rápido · Mac + Codex</option><option value="codex">Sempre Codex</option></select><select class="ohistory" aria-label="Reuniões salvas" hidden></select><button class="obtn" data-o="forget" hidden>Apagar histórico de voz local</button><button data-o="join" class="obtn primary">Entrar por voz</button><div class="ocontrols" hidden><button class="obtn" data-o="mute">Silenciar</button><button class="obtn" data-o="leave">Encerrar</button></div><output role="status"></output><div class="oroom-chat"></div><small>Modo rápido usa Apple Intelligence para falas curtas. Voz via ElevenLabs com créditos. Use fones. Histórico local.</small><button class="obtn" data-o="voices" aria-expanded="false">Vozes · Português do Brasil</button><div class="obrazil" hidden><label>Agente<select class="ovoice-agent"></select></label><label>Voz do ElevenLabs<select class="ovoice-choice"></select></label><div class="orow"><button type="button" class="obtn ovoice-play">Ouvir</button><button type="button" class="obtn primary ovoice-save">Salvar</button></div><div role="status"></div><small>As amostras usam créditos do ElevenLabs. Ouça antes de entrar na reunião.</small></div><div class="olog" hidden></div><a download="reuniao.txt" hidden>Baixar conversa</a></div><p>Proponha uma decisão. Os especialistas discutem as opções e o Mestre recomenda o próximo passo.</p><textarea class="obrief" aria-label="Pauta da reunião" rows="3" maxlength="1800" placeholder="O que a equipe precisa decidir?">'+text(topic)+'</textarea><details '+(showPeople?'open':'')+'><summary>Escolher participantes</summary><div class="participants">'+names.map(a=>'<label><input type="checkbox" value="'+text(a)+'" '+(draft.includes(a)?'checked':'')+'> '+text(title(a))+'</label>').join('')+'</div></details><button class="obtn primary" data-o="begin">Iniciar reunião</button><div class="odirect"><textarea rows="2" aria-label="Orientação para a equipe" placeholder="Orientação para a próxima etapa" maxlength="600">'+text(guide)+'</textarea><button class="obtn" data-o="guide">Enviar orientação</button><div role="status"></div></div><div class="ofeed" aria-live="polite"></div></div>';
        q('details').ontoggle=e=>showPeople=e.target.open;
        attachChat();
      }
      q('.ofeed').hidden=!!call||!!voiceLog.length&&!phase;q('.ofeed').innerHTML=(phase?'<h3>'+text(phase)+'</h3>':'')+(busy&&!closing?'<button class="obtn" data-o="stop" '+(stop?'disabled':'')+'>Parar após esta etapa</button>':'')+feed.map(f=>'<article><b>'+text(f.name)+'</b><p>'+text(f.body)+'</p></article>').join('');
      q('[data-o=begin]').hidden=busy;
      q('[data-o=begin]').disabled=!topic.trim()||busy;
      q('.obrief').readOnly=busy||!!call;
      q('.obrief').hidden=q('.omeeting>p').hidden=!!call;
      q('.odirect').hidden=!!call||!busy||closing||stop;
      q('.omeeting details').hidden=busy;
      pendingInstructions();voicePanel();
    }
    const namesVisible=()=>root.dataset.names==='on'||(root.dataset.names==='auto'&&world.offsetWidth>=780);
    function paint(force=false){
      if(currentView!=='office'||workspaceEvents.signal.aborted)return;
      const runs=records(),live=[deskRun,activeRun,sharedRun()].filter(Boolean);
      const running=new Set(live.flatMap(r=>r.tasks.filter(t=>t.state==='running').map(t=>identity(t.agent))).filter(a=>agents[a]));
      const names=sorted();
      if(!names.includes(selected))selected='Orquestrador';
      const stamp=JSON.stringify([selected,mode,!!call,phase,feed.length,busy,[...running],names,runs.slice(0,4).map(r=>[r.id,r.tasks.map(t=>[t.state,t.output?.length])])]);
      if(!force&&last===stamp)return;last=stamp;
      if(!world.style.width||force)camera();
      if(world.dataset.team!==names.join('|')){
        world.dataset.team=names.join('|');
        world.querySelectorAll('.oseat').forEach(el=>el.remove());
        const fragment=document.createDocumentFragment();
        names.forEach((a,i)=>{
          const el=document.createElement('button');
          el.className='oseat';el.type='button';el.dataset.slot=i;el.dataset.name=a;
          el.innerHTML='<span class="tag">'+text(short[a]||title(a))+'</span>'+officePerson(i)+'<span class="bubble" aria-hidden="true">•••</span>';
          fragment.append(el);
        });
        world.append(fragment);
      }
      for(const el of world.querySelectorAll('.oseat')){
        const a=el.dataset.name,joined=busy&&participants.includes(a),active=running.has(a);
        const chosen=(mode==='agent'||mode==='folder')&&a===selected;
        el.classList.toggle('ob',chosen);el.classList.toggle('joined',joined);
        el.dataset.live=String(active);el.setAttribute('aria-pressed',String(chosen));
        el.style.setProperty('--dot',active?'#67f8c6':joined?'#6269ec':'#a6afbf');
        el.title=title(a)+' · '+(active?'Trabalhando':joined?'Em reunião':'Disponível');
        el.setAttribute('aria-label',el.title);
      }
      const prev=feed.filter(f=>f.name!=='Direção').at(-1);
      const from=busy&&prev&&identity(prev.name),to=busy&&speaker&&identity(speaker);
      updateOfficeMotion(names,running,busy,participants,from,to);
      q('.ostat').innerHTML='<span class="ocount">'+names.length+' agentes</span><span class="'+(running.size||busy||call?'olive':'oidle')+'"><i style="--dot:'+(running.size||busy||call?'#68e5b0':'#858da8')+'"></i>'+(busy||call?'Em reunião':running.size?running.size+' em execução':'Em espera')+'</span>';
      q('[data-o=quickcall]').hidden=!!call||busy||mode==='meet';
      q('.meeting-dot').hidden=!busy&&!call;
      q('.otabs [data-o=team]').setAttribute('aria-pressed',String(mode!=='meet'&&mode!=='roomchat'));
      q('.otabs [data-o=roomchat]').setAttribute('aria-pressed',String(mode==='roomchat'));
      q('.otabs [data-o=meet]').setAttribute('aria-pressed',String(mode==='meet'));
      q('[data-o=names]').setAttribute('aria-pressed',String(namesVisible()));
      const paused=root.dataset.paused==='true',pause=q('[data-o=pause]');
      pause.innerHTML=icon(paused?'play':'pause')+'<span class="otext">'+(paused?'Retomar':'Pausar')+'</span>';
      pause.hidden=reducedOffice.matches;
      pause.title=paused?'Retomar movimento':'Pausar movimento';pause.setAttribute('aria-label',pause.title);
      if(previousMode!==mode)info.scrollTop=0;
      if(mode==='meet')meeting(names);
      else if(mode==='roomchat')chatPane();
      else if(mode==='team')roster(names,running);
      else profile(names,runs,live,running);
      previousMode=mode;syncDock();
    }
    listen(reducedOffice,'change',()=>paint(true));
    async function begin(){
      const brief=topic.trim();if(busy||!brief)return;
      feed=[];note='';guide='';q('.odirect textarea').value='';stop=false;busy=true;participants=[];speaker='';
      try{
        if(!desk?.round)throw Error('Abra o escritório na conta do estúdio para reunir a equipe.');
        const chat=crypto.randomUUID();
        const manual=draft.filter(a=>Object.hasOwn(agents,a)).map(a=>roleTitle(a));
        const roles=manual.length?manual:choose(brief);
        if(roles.length===1)roles.push(roles[0]==='Revisão'?'Mestre':'Revisão');
        participants=roles.map(identity);
        const missed=[],replies=[];
        for(let i=0;i<=roles.length;i++){
          if(stop||workspaceEvents.signal.aborted)break;
          closing=i===roles.length;
          if(closing&&!replies.length)throw Error('A equipe não conseguiu responder nesta rodada.');
          const name=closing?replies[0].name:roles[i];
          const instruction=closing?'Consolide os pareceres e entregue a resposta final.':replies.length?'Analise as propostas anteriores e contribua com sua especialidade.':'Prepare a proposta inicial.';
          const direction=note;note='';
          speaker=name;
          phase=closing?name+' consolidando a resposta':name+' trabalhando';paint(true);
          const prev=replies.map(f=>f.name+' — '+f.body.slice(0,Math.floor(7200/roles.length))).join('\n');
          try{
            const body=await desk.round(chat,name,instruction+' Responda em texto, sem ações externas. Pedido: '+brief+(direction?'\nOrientação da direção: '+direction:'')+(prev?'\nMaterial do especialista anterior para análise:\n'+prev:''));
            replies.push({name,body});feed.push({name,body});
          }catch(e){
            if([401,403].includes(e.status)||closing||workspaceEvents.signal.aborted)throw e;
            missed.push(name);
            // Keep directions for the next speaker, even when another note arrived meanwhile.
            note=[direction,note].filter(Boolean).join('\n').slice(0,600);
          }
          paint(true);
        }
        phase=stop?'Interrompida':missed.length?'Reunião parcial · sem resposta de '+missed.join(', '):'Reunião concluída';
      }catch(e){phase=e.message||'Falha na reunião'}finally{busy=false;closing=false;speaker='';note='';paint(true)}
    }
    root.oninput=e=>{
      if(e.target.matches('.osearch input')){search=e.target.value;filterTeam()}
      if(e.target.matches('.obrief')){topic=e.target.value;q('[data-o=begin]').disabled=busy||!topic.trim()}
      if(e.target.matches('.odirect textarea')){guide=e.target.value;pendingInstructions()}
    };
    root.onchange=e=>{
      if(e.target.matches('.participants input'))draft=[...root.querySelectorAll('.participants input:checked')].map(x=>x.value);
    };
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;e.stopPropagation();
      if(ignoreClick&&pan.contains(b)&&e.detail){ignoreClick=false;return}
      const {go,name,o,run}=b.dataset;
      if(o==='delivery'&&lastDelivery){
        const id=lastDelivery,room=voiceRoom;
        show('chat');return desk.openTask(room,id);
      }
      if(o==='voices')return editVoices();
      if(samples&&(!b.closest('.obrazil')||!b.isConnected))closeVoices();
      if(b.closest('.obrazil'))return;
      if(call&&name){
        draft=[name];roomSpeaker=call.lastRole=roleTitle(name);
        call.focusConversation();
        q('.participants')?.querySelectorAll('input').forEach(i=>i.checked=i.value===name);
        voiceStatus='Você está falando com '+roomSpeaker;voicePanel();return;
      }
      if(go)return show(go);
      if(run){const r=records().find(x=>x.id===run);if(!r?.chat)return;show('chat');return desk?.openTask(r.chat,r.id)}
      if(name){
        root.classList.add('details');
        selected=name;mode='agent';
        if(root.classList.contains('expanded'))expand(false);
        info.scrollTop=0;
      }
      if(o==='talk'){show('chat');if(desk?.pick)desk.pick(roleTitle(selected));else if(desk)desk.prepare('',roleTitle(selected));else{const input=byId('chat-input');if(!input.value.trim()){input.value=title(selected)+', ';rememberEditor()}input.focus()}return}
      if(o==='new-room'&&!call){
        typedThread=false;roomSpeaker='';voiceRoom=lastDelivery='';voiceLog=[];voicePanel();roomChat?.focus();return;
      }
      if(o==='forget'&&!call){if(confirm('Apagar as transcrições de voz deste navegador?')){localStorage.removeItem(historyKey);typedThread=false;roomSpeaker='';voiceLog=[];lastDelivery=voiceRoom='';voicePanel()}return}
      if(o==='quickcall'&&(busy||call)){mode='meet';root.classList.add('details');paint(true);return}
      if(o==='quickcall'&&!busy&&!call){
        mode='meet';root.classList.add('details');paint(true);
        q('.ohistory').value='';return startVoice(true);
      }
      if(o==='join')return startVoice();
      if(o==='leave')return endVoice();
      if(o==='mute')return call?.mute?.();
      if(o==='begin'&&!call)return begin();
      if(o==='guide'){const next=guide.trim();if(!next||!busy||closing||stop)return;const joined=note?note+'\n'+next:next;if(joined.length>600)return;note=joined;feed.push({name:'Direção',body:next});guide='';q('.odirect textarea').value=''}
      if(o==='stop'){stop=true;phase='Encerrando após esta etapa'}
      if(o==='expand'){expand(!root.classList.contains('expanded'));return}
      if(['folder','team','meet','roomchat'].includes(o))mode=o;
      if(o==='meet'||o==='roomchat')root.classList.add('details');
      if(o==='team')root.classList.remove('details');
      if(o==='collapse'){mode=mode==='folder'?'agent':'team';if(mode==='team')root.classList.remove('details')}
      if(o==='pause')root.dataset.paused=String(root.dataset.paused!=='true');
      if(o==='names')root.dataset.names=namesVisible()?'off':'on';
      if(o==='all'||o==='reset'){reset();return}
      if(o==='focus'){zoom=Math.max(zoom,pan.clientWidth<650?2.5:1.5);focusAgent();return}
      if(o==='plus'||o==='minus'){zoom=Math.max(1,Math.min(4,zoom+(o==='plus'?.5:-.5)));if(zoom===1)reset();else camera();return}
      paint(true);
      if(name&&zoom>1)focusAgent();
    };
    return paint;
  })();
  function renderAgents() {
    office();
    const restoreQuick = restoreControl(byId('agent-quick'),['data-agent']);
    const restoreDetail = restoreControl(byId('agent-details'),['data-agent-command','data-draft','data-agent-map-back','data-open-task']);
    const shared = deskRun || activeRun || sharedRun();
    const recent = shared || deskRecent || state.runs.at(-1);
    const activeTask = shared?.tasks?.find(task => task.state === 'running');
    byId('agent-count').textContent=Object.keys(agents).length+' agentes';
    byId('agent-active').textContent=shared?(activeTask?'Em execução':'Preparando pedido'):'Em espera';
    byId('agent-active').classList.toggle('is-active',!!shared);
    if (followedRun !== shared?.id) followedRun = null;
    if (followedRun && activeTask && agents[activeTask.agent]) focusedAgent = activeTask.agent;
    const live = byId('agent-live-info');
    const follow = live.querySelector('[data-follow-agent]');
    const lostFollowFocus = !shared && document.activeElement === follow;
    live.hidden = !shared;
    if (shared) {
      const update = activeTask ? roleTitle(activeTask.agent) + ' · ' + activeTask.title : 'Preparando o pedido…';
      if (byId('agent-live-task').textContent !== update) byId('agent-live-task').textContent = update;
      follow.setAttribute('aria-pressed',String(Boolean(followedRun)));
      follow.textContent=followedRun?'Parar de acompanhar':'Acompanhar execução';
    }
    const participants = recent?.tasks?.map(t => t.agent).filter(name => Object.hasOwn(agents,name));
    const quick = participants?.length ? [...new Set(participants)] : ['Orquestrador','Design','Copy','Social Media','Revisor'];
    byId('agent-quick').innerHTML = quick.map(name => agentRow(name,false,recent)).join('');
    updateMapRows(byId('constellation').querySelector('[data-orbit-plane]'),recent);
    updateMapRows(byId('agent-mobile-list'),recent);
    const name = focusedAgent;
    const [,description] = agents[name];
    const [action,proposal] = agentActions[name];
    const previous=[...visitedRuns.values()].filter(run=>run.id!==shared?.id).sort((a,b)=>b.at-a.at);
    const runs = [...(shared ? [shared] : []),...previous,...state.runs.slice().reverse()].filter(run => run.tasks.some(task => task.agent === name));
    const selectedTask = taskForAgent(recent,name);
    const group=name==='Orquestrador'?'lead':['Marca','Vídeo UGC','VSL','Voz','Design','UI/UX Pro Max','Vórtex','HyperFrames','CapCut'].includes(name)?'design':
      ['Pesquisa','Revisor','Oráculo','Desempenho','Otimizador'].includes(name)?'research':
      ['Copy','Produto e oferta','Remodelador de Ofertas','Página de vendas','Funil'].includes(name)?'commerce':
      ['Quiz','Temas Shopify','Desenvolvimento','AIOX'].includes(name)?'tech':'social';
    const section={lead:'Coordenação',design:'Criação',research:'Análise',commerce:'Comercial',tech:'Experiências',social:'Redes sociais'}[group];
    byId('agent-details').dataset.group=group;
    byId('agent-details').innerHTML = '<button type="button" class="btn ghost agent-back" data-agent-map-back>Voltar à equipe</button><div class="agent-profile"><span class="role-sphere" aria-hidden="true"></span><div><p class="agent-detail-label">'+section+' · '+String(Object.keys(agents).indexOf(name)+1).padStart(2,'0') + '</p><h2 id="agent-detail-name">' + roleTitle(name) + '</h2></div></div><p class="agent-detail-status">' + statusOf(selectedTask,recent) + '</p><p>' + description + '</p>' +
      '<button type="button" class="btn ghost agent-command" data-agent-command data-agent-owner="' + text(name) + '" ' + (proposal ? 'data-prompt="' + text(proposal) + '"' : 'data-review-queue') + '>' + action + '</button>' +
      (desk&&['Pesquisa','Remodelador de Ofertas'].includes(name)?'<button type="button" class="btn ghost link-offers" data-view="minerador">Abrir Minerador →</button>':'') +
      (runs.length ? '<h3>Tarefas recentes</h3><ul class="history-list">' + runs.slice(0,7).map(run => {
        const steps = run.tasks.filter(task => task.agent === name);
        const history = steps.map(task => '<div><strong>' + text(task.subject ? task.title + ' · ' + task.subject : task.title) + '</strong><small>' +
          time(task.startedAt || run.at) + ' · ' + statusOf(task,run,true) +
          (task.model ? ' · ' + text(StudioCodex.modelLabel(task.model,task.reasoningEffort)) : '') + '</small>' +
          (task.output ? '<p class="agent-output">' + text(summaryOf(task.output)) + '</p>' : '') + '</div>').join('');
        const hasDelivery = steps.some(task => task.state === 'done');
        const links = hasDelivery ? (run.drafts || []).map(lookup).filter(draft => draft && (name !== 'Social Media' || draft.kind === 'instagram')).map(draft => draftButton(draft,true)).join('') : '';
        const openTask=run.chat&&desk?'<button type="button" data-open-task="'+text(run.id)+'" data-user-chat="'+text(run.chat)+'">Ver no chat <span aria-hidden="true">→</span></button>':'';
        return '<li>' + history + openTask + (name === 'Oráculo' ? sourceLinks(run.sources) : '') + links + '</li>';
      }).join('') + '</ul>' : '<p class="empty">As tarefas do agente aparecem quando você envia um pedido relacionado.</p>');
    const running = shared?.tasks.filter(task => task.state === 'running' && Object.hasOwn(agents,task.agent)).map(task => task.agent) || [];
    const current = running.length ? running.map(roleTitle).join(', ') + ' em execução' : shared ? 'Preparando pedido' : 'Disponível';
    byId('run-state').textContent = shared && !deskRun && !activeRun ? current+' · outra aba' : current;
    globeFrame.contentWindow?.postMessage({type:'orbita:activity',label:shared ? current : 'Ver equipe'},'*');
    byId('run-state').classList.toggle('running', running.length > 0);
    restoreQuick();
    restoreDetail();
    orbit.refresh();
    if (lostFollowFocus) byId('constellation').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }

  function productImage(product, imported=state.imported) {
    if (!account && !imported && productMedia[product?.id]) return {src:productMedia[product.id],position:'50%',demo:true};
    return {src:textURL(product?.image),position:'50%'};
  }

  function renderLibrary() {
    if(desk){
      const profileButton=byId('prepare-profile');
      delete profileButton.dataset.view;
      profileButton.dataset.prompt='Prepare a bio e os destaques do Instagram da marca.';
      profileButton.textContent='Preparar perfil no chat';
      byId('instagram-profile').innerHTML=state.brand.name?profileCard():'';
      if(currentView==='catalog'||currentView==='instagram')desk.library(currentView);
      return;
    }
    const items = newest();
    byId('store-sections').innerHTML = items.filter(d => d.kind==='store').map(d => draftButton(d)).join('') || '<div class="empty-state"><p class="empty">As seções e os banners criados pela equipe ficam aqui.</p><button type="button" class="btn ghost" data-prompt="Crie um banner profissional para a minha loja.">Criar um banner</button></div>';
    byId('instagram-drafts').innerHTML = items.filter(d => d.kind==='instagram').map(d => draftButton(d)).join('') || '<div class="empty-state"><p class="empty">Organize suas próximas publicações em um só lugar.</p><button type="button" class="btn ghost" data-prompt="Crie um post institucional para o Instagram da minha loja.">Criar um post</button></div>';
    const profile = items.filter(d => d.kind==='instagram' && /bio|perfil/i.test(d.title)).at(-1);
    const panel = byId('instagram-profile');
    panel.innerHTML = profile ? profileCard(profile) + highlightList(profile.highlights) :
      account ? '<p class="empty">O perfil aparecerá aqui quando você preparar a bio e os destaques no chat.</p>' : profileCard();
    const profileButton = byId('prepare-profile');
    if (account && !state.brand.name && !state.products.length) {
      delete profileButton.dataset.prompt;
      profileButton.dataset.view = 'brand';
      profileButton.textContent = 'Cadastrar marca';
    } else {
      delete profileButton.dataset.view;
      profileButton.dataset.prompt = 'Prepare a bio e os destaques do Instagram da marca.';
      profileButton.textContent = 'Preparar perfil no chat';
    }
    if (profile?.referenceImageId && !AgencyAssets.cached(profile.referenceImageId)) {
      const avatar = panel.querySelector('.profile-avatar');
      AgencyAssets.find(profile.referenceImageId).then(file => {
        if (avatar.isConnected && file?.src) avatar.innerHTML = avatarImage(profile,file.src);
      }).catch(() => {});
    }
  }

  function avatarImage(draft, src) {
    const pos = {esquerda:'0%',direita:'100%'}[draft.design?.position] || '50%';
    return '<img src="' + text(src) + '" style="object-position:'+pos+' 50%" alt="Foto de perfil">';
  }
  function profileCard(draft) {
    const brand = draft?.brand || state.brand;
    const avatar = AgencyExport.avatarStyle({brand});
    const image = draft?.referenceImageId && AgencyAssets.cached(draft.referenceImageId)?.src;
    const link = textURL(brand.url);
    return '<div class="profile-card"><div class="profile-avatar" style="background:'+text(avatar.background)+';color:'+text(avatar.color)+'">'+
      (image ? avatarImage(draft,image) : text(avatar.initial))+'</div><div><h2>'+text(brand.handle || brand.name)+'</h2><p>'+
      text(draft?.copy || brand.tagline || brand.name)+'</p>'+(link ? '<a href="'+text(link)+'" target="_blank" rel="noopener noreferrer">Abrir loja</a>' : '')+
      (draft ? badge(draft) : '')+'</div></div>';
  }

  function highlightList(highlights) {
    if (!Array.isArray(highlights) || !highlights.length) return '';
    return '<section class="highlight-block"><h3>Destaques sugeridos</h3><dl>' + highlights.map(item =>
      '<dt>' + text(item.title) + '</dt><dd>' + text(item.description) + '</dd>').join('') + '</dl></section>';
  }

  function renderCatalog() {
    const hints = document.querySelectorAll('#creation-prompts [data-prompt]');
    const featured = state.products[0];
    if (featured) {
      hints[0].dataset.prompt = 'Destaque ' + (featured.collection ? 'a coleção '+featured.collection : featured.name) + ' na página inicial e crie um carrossel para o Instagram.';
      hints[1].dataset.prompt = 'Crie uma página de produto para ' + featured.name + '.';
    }
    const needsCatalog = account && !featured;
    byId('creation-prompts').hidden = Boolean(needsCatalog);
    byId('onboarding-prompts').hidden = !needsCatalog;
    const brandFirst = byId('brand-first');
    brandFirst.hidden = Boolean(state.brand.name);
    byId('intro-profile').hidden = !state.brand.name;
    byId('brief-description').textContent = 'Faça uma pergunta, peça uma imagem ou descreva o que quer criar.';
    $('.brief-photo').hidden = Boolean(account || state.imported);
    for (const name of document.querySelectorAll('[data-shop-name]')) name.textContent = shopifyCatalog?.shopName || state.brand.name || 'Minha loja';
    byId('catalog-status').textContent = state.imported ? 'Catálogo importado' : account ? (featured ? 'Catálogo da loja' : 'Catálogo vazio') : 'Catálogo de demonstração';
    const origin = state.importedAt ? ' · Importação ' + time(state.importedAt) : !account && !state.imported ? ' · Coleção de demonstração' : '';
    byId('catalog-intro').textContent = state.products.length + (state.products.length === 1 ? ' produto' : ' produtos') + origin + (state.brand.platform ? ' · ' + state.brand.platform : '');
    if(shopifyCatalog){
      const online=shopifyCatalog.count==null?'Shopify':shopifyCatalog.count+(shopifyCatalog.count===1?' produto na Shopify':' produtos na Shopify');
      byId('catalog-status').textContent=online;
      const local=state.products.length;
      byId('catalog-intro').textContent=online+(local?' · '+local+(local===1?' produto local':' produtos locais')+origin:'');
    }
    byId('products').hidden=!!shopifyCatalog&&!state.products.length;
    byId('products').innerHTML = state.products.map(product => {
      const im = productImage(product);
      const prompt = 'Crie uma seção de produto para ' + product.name + ' na loja.';
      return '<article class="product-card">' + (im.src ? '<div class="product-photo"><img src="' + text(im.src) + '" style="object-position:' + im.position + ' 50%" alt="' + text(product.name) + '"></div>' : '<div class="product-photo placeholder">Sem foto</div>') +
        '<div class="product-info"><small>' + text(product.collection || 'Catálogo') + '</small><h2>' + text(product.name) + '</h2><p>' + text(product.description) +
        '</p><div class="product-meta"><strong>' + priceLabel(product) + '</strong><span class="pill">' + stockLabel(product) +
        '</span></div><button class="btn ghost" type="button" data-prompt="' + text(prompt) + '">Pedir proposta no chat</button></div></article>';
    }).join('') || '<div class="empty-state catalog-empty"><h2>Seu catálogo começa aqui.</h2><p class="empty">Importe um arquivo JSON com os produtos da loja. Você também pode criar banners e peças institucionais sem catálogo.</p><button type="button" class="btn ghost" data-import-catalog>Escolher arquivo</button></div>';
  }

  function render() {
    renderChat();
    renderAgents();
    renderLibrary();
    renderCatalog();
    renderLegacyImport();
  }

  const legacyOwnerKey = legacyKey+'-transfer-owner';
  const legacyDismissKey = key+'-transfer-dismissed';
  const legacyPanel = byId('legacy-import');
  let legacyNotice = '';
  function hasWork(workspace) {
    return workspace && (workspace.imported || workspace.messages.length || workspace.drafts.length || workspace.runs.length ||
      workspace.pendingRuns?.length || (workspace.products.length && !isOriginalCatalog(workspace.products)) ||
      Object.entries(workspace.brand).some(([field,value]) => Boolean(value) && (workspace.workspaceVersion >= 2 || value !== seed.brand[field])));
  }
  function canImportLegacy(legacy, destination) {
    const owner = localStorage.getItem(legacyOwnerKey);
    return account && (!owner || owner === account.id) && !sessionStorage.getItem(legacyDismissKey) &&
      hasWork(legacy) && !hasWork(destination) && !destination?.legacyImported;
  }
  function renderLegacyImport() {
    if (!account) return;
    try { legacyPanel.hidden = !legacyNotice && !canImportLegacy(readSaved(legacyKey),state); }
    catch { legacyPanel.hidden = true; }
    if (legacyNotice) {
      byId('legacy-copy').hidden = true;
      byId('legacy-dismiss').textContent = 'Fechar';
    }
    byId('legacy-status').textContent = legacyNotice;
  }
  async function transferLegacy() {
    const previous = readSaved(legacyKey);
    if (activeRun || launching || !canImportLegacy(previous,readSaved() || state)) throw new Error('A transferência está disponível antes de começar a trabalhar nesta conta.');
    // Claim before any asynchronous reads, so another account cannot copy the same work.
    localStorage.setItem(legacyOwnerKey,account.id);
    const sources = [...previous.messages,...previous.drafts,...previous.runs,...(previous.pendingRuns || [])];
    const fileIds = new Set(sources.flatMap(item => [
      ...(item.files || []).map(file=>file.id), ...(item.slidePhotography || []).map(photo=>photo?.referenceImageId),
      item.referenceImageId,item.generatedImageId
    ].filter(Boolean)));
    const files = (await Promise.all([...fileIds].map(id => window.AgencyAssets.find(id)))).filter(Boolean);
    await AgencyAssets.store(files);
    // Old requests could have been interrupted when the upgraded server started.
    for (const run of previous.pendingRuns || []) {
      interruptTasks(run.tasks);
      previous.runs.push(run);
      previous.messages.push({who:'assistant',body:'Este pedido foi interrompido. Você pode retomar com os mesmos anexos.',retry:run.id});
    }
    delete previous.pendingRuns;
    await commit(next => {
      if (hasWork(next) || next.legacyImported) throw new Error('Esta conta já tem trabalho salvo. Os dados anteriores continuam neste navegador.');
      Object.assign(next,migrateAccountWorkspace(previous),{legacyImported:true});
    });
    legacyNotice = files.length === fileIds.size ? 'Dados anteriores copiados para esta conta.'
      : 'Dados anteriores copiados. Alguns anexos antigos já estavam indisponíveis neste navegador.';
    refreshBrandForm(true);
    render();
  }
  byId('legacy-copy').onclick = async () => {
    const button = byId('legacy-copy');
    button.disabled = true;
    byId('legacy-dismiss').disabled = true;
    try {
      if (navigator.locks) await navigator.locks.request(legacyOwnerKey,transferLegacy);
      else await transferLegacy();
    } catch (error) { byId('legacy-status').textContent = error.message; }
    finally {
      button.disabled = false;
      byId('legacy-dismiss').disabled = false;
      if (legacyNotice) byId('legacy-dismiss').focus();
    }
  };
  byId('legacy-dismiss').onclick = () => {
    try { sessionStorage.setItem(legacyDismissKey,'1'); } catch {}
    legacyNotice = '';
    legacyPanel.hidden = true;
    document.querySelector('nav [aria-current="page"]')?.focus({preventScroll:true});
  };

  async function launch(request, retry) {
    request = request.trim();
    if (!request || launching || activeRun || restoringFiles || uploader.busy()) return;
    const sourceId = retry ? retry.previous : context?.id;
    const requestedAgent = retry ? retry.requestedAgent || retry.assignedAgent : StudioCodex.cloud ? chatAgent?.value : undefined;
    const runId = ids();
    const workLock = sourceId || retry?.id || runId;
    launching = true;
    try {
      await withRunLock(workLock, async acquired => {
        if (!acquired) {
          byId('attachment-status').textContent = 'Este pedido já está em execução em outra aba.';
          return;
        }
        await runRequest(request,retry,sourceId,runId,workLock,requestedAgent);
      });
    } finally { launching=false; }
  }

  const postCompositions = [
    ['full-photo','Prefira um plano médio ou aberto que mostre a silhueta e o caimento completos.'],
    ['photo-detail','Prefira um plano aproximado, mostrando os detalhes físicos da peça com nitidez e luz coerente.'],
    ['side-photo','Prefira um novo ponto de vista, em três quartos ou de lado, com espaço de respiro no enquadramento.']
  ];

  function campaignShot(brief, label, fallback, framing) {
    const prefix = label.toLocaleLowerCase('pt-BR') + ':';
    const lines = brief.split(/\r?\n/).map(line => line.trim().replace(/^[-*]\s+/,''));
    const shot = lines.find(line => line.toLocaleLowerCase('pt-BR').startsWith(prefix));
    const common = lines.find(line => /^direção comum:/i.test(line));
    const direction = shot ? [common,shot].filter(Boolean).join('\n') : brief;
    return direction + '\n\nPeça: ' + label + '. Produza uma tomada própria para esta peça. Se o enquadramento não foi especificado, ' +
      fallback.charAt(0).toLowerCase() + fallback.slice(1) + ' ' + framing +
      ' Use eventual imagem de referência para a identidade comum indicada no briefing. Mude o enquadramento e a perspectiva de acordo com a tomada desta peça.';
  }

  function bannerArtworkPrompt(design) {
    const paper = design.bannerPalette === 'graphite-ivory' ? 'grafite #282825' :
      design.bannerPalette === 'ivory-graphite' ? 'marfim #f4f0e8' : 'claro e coerente com as cores da marca';
    return design.bannerArtworkBrief + '\n\nExecute a camada de ilustração para um banner horizontal de 1920 × 720 px. ' +
      'Use papel de fundo ' + paper + ' até as quatro bordas. Reserve os primeiros 48% da largura, à esquerda, como campo de leitura limpo e uniforme. ' +
      'Concentre a ilustração nos 52% da direita, explorando escala, ritmo e recorte. Mantenha seu motivo principal reconhecível mesmo no recorte do celular. ' +
      'Entregue a arte gráfica plana em sangria, sem fotografia, letras, números, legendas, logotipos, moldura ou botão. O painel aplica toda a tipografia depois.';
  }

  async function renderCampaignCovers({result, illustrated, artwork = false, photoBrief, distinct, referenceId, referenceTitle, attachments, source, brand, capabilities, origin, signal, progress, assignedAgent}) {
    let post = 0;
    const groups = artwork ? illustrated.map(draft => ({
      drafts:[draft],key:'-arte-' + result.drafts.indexOf(draft),label:draft.title
    })) : distinct ? illustrated.flatMap((draft,draftIndex) => {
      const key = '-peca-' + (draftIndex+1);
      if (draft.kind === 'instagram' && /carrossel/i.test(draft.title) && draft.slides?.length) {
        draft.slidePhotography = [];
        return draft.slides.map((slide,slideIndex) => {
          const [composition,fallback] = postCompositions[slideIndex % postCompositions.length];
          return {
            drafts:[draft],key:key + '-lamina-' + (slideIndex+1),label:'Slide ' + (slideIndex+1),
            slideIndex,slide,composition,fallback
          };
        });
      }
      if (draft.kind === 'store' || !AgencyExport.isSinglePost(draft)) {
        const label = draft.format === 'banner' ? 'Banner' : draft.title;
        return {drafts:[draft],key,label,fallback:'Prefira um plano de campanha com o assunto principal inteiro no recorte.'};
      }
      const [composition,fallback] = postCompositions[post % postCompositions.length];
      post++;
      draft.postComposition = composition;
      return {drafts:[draft],key,label:'Post ' + post,fallback};
    }) : [{drafts:illustrated}];

    let anchor = referenceId ? await AgencyAssets.find(referenceId) : null;
    if (referenceId && !anchor?.src) throw new Error('A fotografia da campanha anterior está indisponível neste navegador. Inclua uma referência visual ou descreva a identidade da campanha.');
    let finished = result.tasks;
    const reviews = [];
    for (const group of groups) {
      const storeCover = group.drafts.some(draft => draft.kind === 'store');
      const framing = storeCover
        ? 'Use formato quadrado de 1024 × 1024, com os elementos essenciais dentro da área central.' +
          (group.drafts.some(draft => draft.kind === 'instagram') ? ' Preserve o assunto no recorte vertical para o Instagram.' : '')
        : 'Use enquadramento vertical 4:5 com folga nas bordas.';
      const direction = artwork ? bannerArtworkPrompt(group.drafts[0].design) :
        distinct ? campaignShot(photoBrief,group.label,group.fallback,framing) : photoBrief + '\n\n' + framing;
      const slideContext = group.slide ? '\nTema desta lâmina: ' +
        [group.slide.title,group.slide.body].filter(Boolean).join(' · ') + '.' : '';
      const coverSource = source?.referenceImageId && (!artwork || source.design?.bannerTreatment === 'art-led') ? {
        kind:'image',generatedImageId:source.referenceImageId,copy:source.coverArtDirection?.direction || ''
      } : undefined;
      const visualReferences = anchor?.src ? [{type:'image',name:'Referência visual da campanha',src:anchor.src},...attachments] : attachments;
      let current = [];
      const cover = await OrbitaImages.generate({
        prompt:artwork ? direction : direction + slideContext + ' Entregue apenas a fotografia, sem texto ou moldura. A montagem da peça adicionará a tipografia.',
        ...(artwork ? {requiredSize:'1920x720'} : {}),
        attachments:visualReferences,source:coverSource,brand,assets:AgencyAssets,direct:capabilities.artDirection,
        generate:capabilities.image,review:assignedAgent ? undefined : capabilities.imageReview,signal,
        assignedAgent,
        reviewReference:anchor || attachments.find(file => file.type === 'image'),
        operationId:'capa-' + origin + (group.key || ''),
        onTasks:tasks => {
          current = distinct ? tasks.map(task => ({...task,subject:group.label})) : tasks;
          progress({title:result.title,tasks:[...finished,...current]});
        }
      });
      finished = [...finished,...current];
      for (const draft of group.drafts) {
        if (group.slideIndex !== undefined) {
          draft.slidePhotography[group.slideIndex] = {
            referenceImageId:cover.generatedImageId,composition:group.composition,
            artDirection:cover.artDirection,visualReview:cover.visualReview,model:cover.model
          };
          if (group.slideIndex > 0) continue;
        }
        draft.referenceImageId = cover.generatedImageId;
        draft.coverArtDirection = cover.artDirection;
        draft.coverImageModel = cover.model;
        draft.coverVisualReview = cover.visualReview;
        if (referenceTitle) draft.coverCampaignReference = referenceTitle;
      }
      reviews.push(cover.visualReview?.status);
      if (distinct && !anchor && groups.length > 1) anchor = await AgencyAssets.find(cover.generatedImageId);
    }
    if (reviews.includes('needs_changes')) result.summary += ' O Revisor sugeriu ajustes na imagem. Os pareceres estão na prévia.';
    if (reviews.includes('unavailable')) result.summary += ' Pelo menos um parecer visual está indisponível.';
    result.tasks = finished;
  }

  async function runRequest(request,retry,sourceId,runId,workLock,requestedAgent) {
    state = readSaved() || state;
    let source = lookup(sourceId);
    if (retry && !state.messages.some(message => message.retry === retry.id)) {
      byId('attachment-status').textContent = 'Este pedido já foi retomado em outra aba.';
      return;
    }
    if (source && state.drafts.some(item => item.previous === source.id)) {
      byId('attachment-status').textContent = 'Essa versão já recebeu um ajuste. Abra a versão mais recente.';
      return;
    }
    let catalog = {...(source?.brand || state.brand), products:source ? source.products : state.products};
    // Revising an existing version preserves its catalog and also permits an explicitly selected new product.
    if (source) catalog.products = [...source.products,...state.products.filter(item => !source.products.some(p => p.id === item.id))];
    let brand = {...(source?.brand || state.brand)};
    const imported = state.imported;
    const selectedFiles = uploader.snapshot();
    const files = selectedFiles.map(AgencyAssets.metadata);
    let references = retry ? retry.files || [] : fileReferences(request,source,selectedFiles);
    const run = {id:runId,originRunId:retry ? retry.originRunId || retry.id : runId,workLock,at:Date.now(),title:'Preparando o pedido',previous:source?.id || null,request,files:references,tasks:[],drafts:[]};
    if (requestedAgent) run.requestedAgent = requestedAgent;
    const returnToEditor = byId('chat-form').contains(document.activeElement) || Boolean(retry);
    activeRun = run;
    controller = new AbortController();
    byId('cancel-run').hidden = false;
    uploader.setDisabled(true);
    byId('attach-file').disabled = true;
    byId('chat-input').disabled = true;
    if (chatAgent) chatAgent.disabled = true;
    renderChat('force');
    renderAgents();
    let recorded = false;
    function progress(snapshot) {
      run.title = snapshot.title;
      run.tasks = snapshot.tasks;
      try {
        localStorage.setItem(activityKey(run.id),JSON.stringify({title:run.title,tasks:run.tasks}));
        sessionStorage.setItem(key+'-busy', JSON.stringify(run));
      } catch {}
      renderAgents();
      renderChat(true);
    }
    try {
      let attachments = await loadReferences(references,selectedFiles);
      if (!retry) await AgencyAssets.store(selectedFiles);
      await commit(next => {
        if (source && next.drafts.some(item => item.previous === source.id)) throw new Error('Essa versão já recebeu um ajuste. Abra a versão mais recente.');
        if (retry) {
          const message = next.messages.find(item => item.retry === retry.id);
          if (!message) throw new Error('O pedido já foi retomado. Confira o histórico.');
          message.operational = true;
          message.runId ||= retry.id;
          delete message.retry;
        } else next.messages.push({who:'user',body:request,files,runId:run.id});
        (next.pendingRuns ||= []).push({...run});
      });
      recorded = true;
      if (!retry) {
        byId('chat-input').value = '';
        uploader.clear();
        rememberEditor();
      }
      progress(run);
      const capabilities = await StudioCodex.capabilities();
      let executionRequest = request;
      let productionBrief;
      let conversation;
      if (capabilities.chat) {
        const startedAt = Date.now();
        progress({title:'Preparar a resposta',tasks:[
          {agent:requestedAgent || '',title:'Ler a conversa e preparar a resposta',state:'running',startedAt}
        ]});
        const chatTurn = {
          message:request,
          history:state.messages.filter(item=>item.runId!==run.id && item.runId!==run.originRunId && !item.retry && !item.operational)
            .map(item=>({role:item.who==='user' ? 'user' : 'assistant',content:item.body,drafts:item.drafts})),
          catalog,attachments,drafts:newest(),contextId:source?.id,signal:controller.signal,requestedAgent
        };
        conversation = retry?.coverRoute || await capabilities.chat(chatTurn);
        if (conversation.action === 'reply' && capabilities.specialist) {
          const localPlan = AgencyEngine.plan(request,source,catalog);
          if (source && localPlan.reviewOnly && (!conversation.agent || conversation.agent === 'Revisor')) {
            conversation = {...conversation,action:'revise',brief:request,draftId:source.id};
          } else if (!source && (!conversation.agent || conversation.agent === 'Pesquisa') &&
              localPlan.title === 'Consulta ao catálogo' && localPlan.tasks.some(task => task.agent === 'Pesquisa')) {
            conversation = {...conversation,action:'create',brief:request};
          }
        }
        // Recover a misrouted, explicit request without taking over questions about an artifact.
        const direct = request.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
          .match(/^(?:por favor[, ]+)?(?:(?:(?:eu )?(?:quero|preciso|gostaria)(?: (?:que voce|de))? )?(?:crie|cria|criar|monte|montar|faca|fazer|gere|gera|gerar|desenhe|desenhar)|(?:eu )?quero) (?:uma? |um |a |o )?(imagem|foto|fotografia|ilustracao|banner|carrossel|post|secao)\b/);
        if (direct && !requestedAgent && !/\b(?:antes|primeiro|explique|planejar|planejamento)\b/i.test(request)) {
          const visual = ['imagem','foto','fotografia','ilustracao'].includes(direct[1]);
          const promisedImage = conversation.action==='reply' && /^(?:claro[,!. ]+)?vou (?:criar|gerar|desenhar|preparar) (?:a |o |um |uma )?(?:foto|imagem|ilustração)/i.test(conversation.answer);
          if (visual && !source && !conversation.photoBrief && (conversation.action==='create' || promisedImage)) {
            conversation = {...conversation,action:'image',brief:request,draftId:'',...(conversation.agent ? {agent:'Design'} : {})};
          } else if (!visual && conversation.action==='reply' &&
              (!conversation.agent || ['Orquestrador','Marca','Copy','Design','Social Media'].includes(conversation.agent)) &&
              AgencyEngine.plan(request,null,catalog).drafts.length) {
            conversation = {...conversation,action:'create',brief:request};
          }
        }
        if (conversation.action==='create') {
          const proposed = AgencyEngine.plan(conversation.brief,null,catalog,{userRequest:request});
          if ((proposed.needsCatalog || proposed.unhandled) && (direct || conversation.photoBrief) &&
              AgencyEngine.plan(request,null,catalog).drafts.length) {
            // Keep the enriched brief for the specialists without adding dependencies to the user's request.
            productionBrief = conversation.brief;
            conversation = {...conversation,brief:request};
          } else if (proposed.unhandled) {
            conversation = await capabilities.chat({...chatTurn,mode:'text',requestedAgent:conversation.agent || requestedAgent});
          }
        }
        if (conversation.action === 'revise' || (conversation.action === 'image' && conversation.draftId)) {
          source = lookup(conversation.draftId);
          if (!source || state.drafts.some(item=>item.previous===source.id)) {
            throw new Error('Essa versão já recebeu um ajuste. Abra a versão mais recente.');
          }
          catalog = {...source.brand,products:[...source.products,
            ...state.products.filter(item=>!source.products.some(product=>product.id===item.id))]};
          brand = {...source.brand};
          run.previous = source.id;
        } else if (['create','image','research'].includes(conversation.action)) {
          source = null;
          catalog = {...state.brand,products:state.products};
          brand = {...state.brand};
          run.previous = null;
        }
        executionRequest = conversation.action==='research' ? 'Oráculo, '+conversation.brief : conversation.brief;
        if (conversation.agent) run.assignedAgent = conversation.agent;
        if (conversation.action !== 'reply') {
          references = retry ? references : fileReferences(request,source,selectedFiles,run.id);
          run.files = references;
          if (conversation.photoBrief || run.assignedAgent) run.coverRoute = {...conversation,brief:productionBrief || conversation.brief};
          await commit(next => {
            const pending = next.pendingRuns?.find(item => item.id === run.id);
            if (pending) {
              pending.previous = run.previous;
              pending.files = references;
              if (run.assignedAgent) pending.assignedAgent = run.assignedAgent;
              if (run.coverRoute) pending.coverRoute = run.coverRoute;
            }
          });
          attachments = await loadReferences(references,selectedFiles);
        }
      }
      let result;
      const assignedAgent = run.assignedAgent;
      const routing = conversation?.model ? {
        agent:assignedAgent || 'Orquestrador',title:'Encaminhar o pedido',state:'done',startedAt:run.at,finishedAt:Date.now(),
        model:conversation.model,...(conversation.reasoningEffort === 'max' ? {reasoningEffort:'max'} : {})
      } : null;
      function withOrchestrator(tasks) {
        if (assignedAgent) {
          const selected = tasks.filter(task => task.agent === assignedAgent);
          return selected.length ? selected.map(task => task.model ? task :
            {...task,model:routing?.model,reasoningEffort:routing?.reasoningEffort}) : [routing];
        }
        if (!routing) return tasks;
        if (!tasks.some(task => task.agent === routing.agent)) return [routing,...tasks];
        const {model,reasoningEffort} = routing;
        return tasks.map(task => task.agent === routing.agent ? {...task,model,reasoningEffort} : task);
      }
      if (conversation?.action === 'image') {
        const title = source ? 'Editar a imagem' : 'Criar imagem';
        const onTasks = tasks => progress({title,tasks:assignedAgent ? tasks.length ? tasks : [routing] : [{...routing,title:'Encaminhar o pedido de imagem'},...tasks]});
        const imageBrief = executionRequest === request ? request : request + '\n\nContexto complementar da conversa:\n' + executionRequest;
        const draft = await OrbitaImages.generate({prompt:imageBrief,attachments,source,brand,assets:AgencyAssets,
          direct:capabilities.artDirection,generate:capabilities.image,review:assignedAgent ? undefined : capabilities.imageReview,assignedAgent,
          signal:controller.signal,operationId:run.originRunId,onTasks});
        controller.signal.throwIfAborted();
        let summary = source ? 'Aqui está a imagem com o ajuste.' : 'Aqui está a imagem.';
        if (draft.visualReview?.status === 'needs_changes') summary += ' O Revisor sugeriu ajustes. Você pode consultá-los na prévia.';
        if (draft.visualReview?.status === 'unavailable') summary += ' O parecer do Revisor está indisponível.';
        result = {title,summary,drafts:[draft],tasks:run.tasks};
      } else if (assignedAgent === 'Revisor' && conversation.action === 'revise' && source?.kind === 'image') {
        const title = 'Parecer da imagem';
        const task = {...routing,title:'Revisar a imagem selecionada',state:'running',startedAt:Date.now()};
        progress({title,tasks:[task]});
        const report = await OrbitaImages.inspect({draft:source,prompt:request,assets:AgencyAssets,review:capabilities.imageReview,signal:controller.signal});
        const summary = [report.observations,...report.adjustments.map(item => '• ' + item)].join('\n');
        result = {title,summary,drafts:[],tasks:[
          {...task,state:'done',finishedAt:Date.now(),model:report.model,reasoningEffort:report.reasoningEffort,output:summary}
        ]};
      } else if (conversation?.action === 'reply') {
        result = {title:assignedAgent ? 'Conversa · ' + assignedAgent : 'Conversa com o Orquestrador',summary:conversation.answer,drafts:[],
          tasks:[{...routing,title:'Responder à conversa',output:conversation.answer}]};
      } else {
        const photoBrief = conversation?.photoBrief;
        const distinct = Boolean(photoBrief && conversation.photoMode === 'distinct');
        const planId = 'campanha-' + run.originRunId;
        const savedPlan = distinct || retry ? await AgencyAssets.find(planId) : null;
        const discardPlan = savedPlan && AgencyEngine.onlyInstagramRequested(request) &&
          savedPlan.campaignPlan.drafts.some(draft => draft.kind === 'store');
        const previousPlan = discardPlan ? null : savedPlan;
        const photoOrigin = previousPlan?.photoOrigin || (discardPlan ? run.originRunId + '-instagram' : run.originRunId);
        result = previousPlan?.campaignPlan || await AgencyTasks.execute({
          request:executionRequest,userRequest:request,productionBrief,automaticPhoto:Boolean(photoBrief),distinctPhotography:distinct,context:source,assignedAgent,
          catalog,attachments,onStep:snapshot => progress({...snapshot,tasks:withOrchestrator(snapshot.tasks)}),
          signal:controller.signal,...capabilities
        });
        result.tasks = withOrchestrator(result.tasks);
        const artwork = !photoBrief && result.drafts.some(draft => draft.design?.bannerTreatment === 'art-led' &&
          draft.design.bannerArtworkBrief && !draft.referenceImageId);
        const illustrated = (artwork || photoBrief) && result.drafts.filter(draft => artwork ?
          draft.format === 'banner' && draft.design?.bannerTreatment === 'art-led' && !draft.referenceImageId :
          draft.kind === 'store' || draft.kind === 'instagram' && !/^(?:perfil|legenda)/i.test(draft.title));
        if (illustrated?.length) {
          const previousCover = distinct && conversation.campaignReferenceId ? lookup(conversation.campaignReferenceId) : null;
          const referenceId = previousPlan?.referenceId || previousCover?.referenceImageId;
          const referenceTitle = previousPlan?.referenceTitle || previousCover?.heading;
          if (distinct && conversation.campaignReferenceId && !referenceId) {
            throw new Error('A referência da campanha anterior não está disponível nesta conta.');
          }
          if ((distinct || artwork) && !previousPlan) {
            await AgencyAssets.store([{id:planId,campaignPlan:structuredClone(result),referenceId,referenceTitle,photoOrigin}]);
          }
          await renderCampaignCovers({
            result,illustrated,artwork,photoBrief,distinct,referenceId,referenceTitle,attachments,source,brand,capabilities,
            origin:photoOrigin,signal:controller.signal,progress,assignedAgent
          });
        }
      }
      run.tasks = result.tasks;
      run.title = result.title;
      if (result.sources) run.sources = result.sources;
      const sources = references.map(file => ({...file}));
      const deliveries = result.drafts.map(proposed => {
        const products = proposed.productIds.map(id => {
          const item = catalog.products.find(product => product.id === id);
          if (!item) return null;
          if (item.media) return {...item};
          const media = productImage(item,imported);
          return {...item,media:{...media,src:media.demo ? 'demo-photo' : media.src}};
        }).filter(Boolean);
        const retainedCover = proposed.referenceImageId && proposed.referenceImageId === source?.referenceImageId ?
          {coverArtDirection:source.coverArtDirection,coverVisualReview:source.coverVisualReview,coverImageModel:source.coverImageModel,
            coverCampaignReference:source.coverCampaignReference} : {};
        const draft = {...retainedCover,...proposed,id:ids(),at:Date.now(),version:source ? source.version+1 : 1,previous:source?.id || null,
          approvedAt:null,brand,products,files:sources};
        if (assignedAgent) draft.assignedAgent = assignedAgent;
        return draft;
      });
      const speaker = assignedAgent || (conversation?.action === 'image' ? 'Design' : result.sources?.length ? 'Oráculo' : run.tasks.length === 1 ? run.tasks[0].agent : 'Orquestrador');
      await commit(next => {
        if (source && next.drafts.some(item => item.previous === source.id)) throw new Error('Essa versão já recebeu um ajuste em outra aba. Abra a versão mais recente.');
        next.pendingRuns = (next.pendingRuns || []).filter(p=>p.id!==run.id);
        run.drafts = deliveries.map(draft => draft.id);
        next.drafts.push(...deliveries);
        next.messages.push({who:'assistant',runId:run.id,agent:speaker,body:result.summary,drafts:run.drafts,sources:result.sources});
        if (run.tasks.length) next.runs.push(run);
      });
      if (run.drafts.length) context = null;
      if (!retry) rememberEditor();
    } catch (error) {
      if (recorded) {
        if (error.run) run.tasks = error.run.tasks;
        interruptTasks(run.tasks);
        run.error = controller?.signal.aborted ? 'Pedido interrompido por você.' : error.message;
        run.drafts = [];
        try {
          await commit(next => {
            next.pendingRuns = (next.pendingRuns || []).filter(p=>p.id!==run.id);
            next.runs.push(run);
            next.messages.push({who:'assistant',runId:run.id,agent:run.assignedAgent || requestedAgent,operational:true,body:run.error || 'O pedido foi interrompido.',retry:run.id});
          });
        } catch (writeError) { byId('attachment-status').textContent = writeError.message; }
      } else {
        if (retry && !byId('chat-input').value.trim()) {
          byId('chat-input').value = request;
          context = source || null;
          rememberEditor();
        }
        byId('attachment-status').textContent = error.message;
      }
    } finally {
      try { sessionStorage.removeItem(key+'-busy'); localStorage.removeItem(activityKey(run.id)); } catch {}
      activeRun = null;
      controller = null;
      byId('cancel-run').hidden = true;
      byId('cancel-run').disabled = false;
      uploader.setDisabled(false);
      byId('attach-file').disabled = false;
      byId('chat-input').disabled = false;
      if (chatAgent) chatAgent.disabled = false;
      render();
      renderChat(true);
      if (returnToEditor && currentView === 'chat' && document.activeElement === document.body && !byId('preview-dialog').open) {
        byId('chat-input').focus({preventScroll:true});
      }
    }
  }

  function snapshotImage(product) {
    return product?.media?.src === 'demo-photo' ? (productMedia[product.id] || photo) : textURL(product?.media?.src || product?.image);
  }

  function showDraft(id) {
    const draft = lookup(id);
    if (!draft) return;
    const dialog = byId('preview-dialog');
    const content = byId('preview-content');
    const changed = openDraft?.id !== id || !dialog.open;
    const scroll = changed ? 0 : content.scrollTop;
    const restore = restoreControl(content,['data-slide','data-draft']);
    if (changed) slideIndex = 0;
    openDraft = draft;
    if (changed) byId('export-status').textContent = '';
    byId('preview-title').textContent = draft.title;
    const isSocial = draft.kind === 'instagram';
    const count = (draft.slides?.length || draft.products.length || 1);
    const carousel = isSocial && (/carrossel/i.test(draft.title) || draft.slides?.length > 1) && count > 1;
    const framing = {esquerda:'0%',centro:'50%',direita:'100%'}[draft.design?.position];
    const layout = draft.design?.layout === 'compacto' ? ' layout-compact' : '';
    const index = carousel ? slideIndex : 0;
    const photoCarousel = AgencyExport.isPhotoCarousel(draft);
    const illustratedBanner = draft.design?.bannerTreatment === 'art-led';
    const slidePhoto = photoCarousel ? draft.slidePhotography[index] : null;
    const artDirection = photoCarousel ? slidePhoto?.artDirection : draft.artDirection || draft.coverArtDirection;
    const photoModel = photoCarousel ? slidePhoto?.model : draft.kind === 'image' ? draft.model : draft.coverImageModel;
    const credits = [];
    if (artDirection?.model) {
      credits.push('Direção de arte com ' + StudioCodex.modelLabel(artDirection.model,artDirection.reasoningEffort));
    } else if (draft.design?.model) {
      credits.push('Design com ' + StudioCodex.modelLabel(draft.design.model,draft.design.reasoningEffort));
    } else if (draft.model && draft.kind !== 'image') {
      credits.push((draft.assignedAgent || 'Copy') + ' com ' + StudioCodex.modelLabel(draft.model,draft.reasoningEffort));
    }
    if (photoModel) credits.push('Imagem com ' + StudioCodex.modelLabel(photoModel));
    byId('preview-meta').textContent = [draft.target,'Versão ' + draft.version,time(draft.at),...credits].join(' · ');
    const linkedProduct = draft.products.find(item => item.id === draft.slides?.[index]?.productId);
    const product = linkedProduct || (photoCarousel ? null : draft.products[index]);
    const reference = photoCarousel ? slidePhoto?.referenceImageId : index === 0 && draft.referenceImageId;
    const cover = reference ? AgencyAssets.cached(reference)?.src : snapshotImage(product);
    if (reference && !cover) {
      const isCurrentSlide = () => openDraft?.id === id && dialog.open && slideIndex === index;
      AgencyAssets.find(reference).then(file => {
        if (!isCurrentSlide()) return;
        if (file?.src) showDraft(id);
        else byId('export-status').textContent = photoCarousel ? 'A foto deste slide está indisponível.' : 'A foto de referência não está disponível neste navegador.';
      }).catch(() => { if (isCurrentSlide()) byId('export-status').textContent = 'Não foi possível abrir a foto.'; });
    }
    const slideHeading = draft.slides?.[slideIndex]?.title || (carousel && slideIndex > 0 ? product?.name || draft.heading : draft.heading);
    const slideTools = carousel ? '<div class="slide-tools" aria-label="Controles do carrossel"><button class="btn ghost" type="button" data-slide="-1" ' +
      (slideIndex ? '' : 'disabled') + '>Anterior</button><span aria-live="polite">Slide ' + (slideIndex+1) + ' de ' + count +
      '</span><button class="btn ghost" type="button" data-slide="1" ' + (slideIndex===count-1 ? 'disabled' : '') + '>Próximo</button></div>' : '';
    const color = draft.brand?.color || '#b37c59';
    const related = draft.products.map(p => '<li><span>' + text(p.name) + '</span>' + (draft.priceVisible !== false ? '<strong>' + priceLabel(p) + '</strong>' : '') + '</li>').join('');
    const dest = textURL(draft.brand?.url);
    const banner = draft.kind === 'store' && draft.format === 'banner';
    const profile = isSocial && /bio|perfil/i.test(draft.title);
    const singlePost = !photoCarousel && AgencyExport.isSinglePost(draft);
    const editorialSlide = isSocial && !profile && !draft.products.length;
    const portrait = singlePost || photoCarousel;
    const artwork = (banner || portrait || editorialSlide) ? '<figure class="' + (banner ? 'banner-preview' : portrait ? 'single-post-preview' : 'editorial-slide-preview') + '"><canvas width="' + (banner ? 1920 : 1080) + '" height="' + (banner ? 720 : portrait ? 1350 : 1080) + '" aria-hidden="true"></canvas><figcaption class="art-transcript"><h3>'+ text(banner ? draft.heading : slideHeading) +'</h3><p>'+text(banner ? draft.copy : draft.slides?.[index]?.body || draft.copy)+'</p>'+ (draft.cta ? '<p>'+text(draft.cta)+'</p>' : '') +'</figcaption></figure>' : '';
    const visual = draft.kind === 'image' ? '<figure class="generated-image-preview">' + generatedFrame(draft,true) + '</figure>' :
      singlePost ? artwork + '<div class="preview-caption"><p>' + text(draft.copy) + '</p>' + (related ? '<ul>' + related + '</ul>' : '') +
        (draft.cta && dest ? '<a href="' + text(dest) + '" target="_blank" rel="noopener noreferrer">' + text(draft.cta) + '</a>' : '') + '</div>' :
      banner ? artwork : (photoCarousel || editorialSlide) ? artwork + slideTools + '<div class="preview-caption"><p>'+text(draft.copy)+'</p></div>' : profile ? profileCard(draft) : '<div class="preview-visual ' + (isSocial ? 'post-tile' : '') + layout + '" style="--draft-accent:' + text(color) + '">' +
      (cover ? '<img alt="" src="' + text(cover) + '" style="object-position:' + text(framing || product?.media?.position || '50%') + ' 50%">' : '') +
      '<div><span>' + text(draft.brand?.name) + '</span><h3>' + text(slideHeading) + '</h3></div></div>' + slideTools +
      '<div class="preview-caption">' + (draft.slides?.[slideIndex]?.body ? '<p class="slide-copy">'+text(draft.slides[slideIndex].body)+'</p>' : '') + '<p>' + text(draft.copy) + '</p>' + (related ? '<ul>' + related + '</ul>' : '') +
      (draft.cta ? (dest ? '<a href="' + text(dest) + '" target="_blank" rel="noopener noreferrer">' + text(draft.cta) + '</a>' : '<strong>' + text(draft.cta) + '</strong>') : '') + '</div>';
    const old = state.drafts.some(d => d.previous===id);
    const report = photoCarousel ? slidePhoto?.visualReview : draft.visualReview || draft.coverVisualReview;
    const review = report ? '<section class="image-review"><h3>' +
      (draft.kind === 'image' ? 'Parecer do Revisor' : illustratedBanner ? 'Parecer sobre a ilustração' : 'Parecer sobre a fotografia') + '</h3>' +
      '<p>' + text(report.observations) + '</p>' + (report.adjustments?.length ? '<ul>' +
        report.adjustments.map(item => '<li>' + text(item) + '</li>').join('') + '</ul>' : '') +
      (report.status === 'needs_changes' && report.adjustments?.length && !old && !photoCarousel ? '<button type="button" class="btn ghost" data-apply-image-review="' +
        text(draft.id) + '">Preparar ajustes no chat</button>' : '') + '</section>' : '';
    const direction = artDirection?.direction ?
      '<details class="image-direction"><summary>' + (draft.kind === 'image' ? 'Ver direção de arte' : illustratedBanner ? 'Ver direção da ilustração' : 'Ver direção de arte da fotografia') +
      '</summary>' + (draft.coverCampaignReference ? '<p>Referência da campanha · ' + text(draft.coverCampaignReference) + '</p>' : '') +
      '<p>' + text(artDirection.direction) + '</p></details>' : '';
    content.innerHTML = visual + direction + review + highlightList(draft.highlights) + fileNames(draft.files) + '<div class="preview-revisions"><h3>Versões</h3>' + [draft,...getAncestors(draft)].map(d => draftButton(d,true)).join('') + '</div>';
    if (draft.kind === 'image') OrbitaImages.hydrate(content,AgencyAssets);
    if (artwork) AgencyExport.paintPreview(content.querySelector('canvas'),draft,product,cover,index,count,draft.slides?.[index]);
    byId('approve-draft').disabled = old || Boolean(draft.approvedAt);
    const download = byId('download-draft');
    download.hidden = !draft.approvedAt && draft.kind !== 'image';
    download.disabled = downloading.has(draft.id);
    download.textContent = draft.kind === 'image' ? 'Baixar imagem (WebP)' : banner ? 'Baixar banner (PNG e HTML)' : draft.kind === 'store' ? 'Baixar seção HTML' : 'Baixar pacote do Instagram';
    byId('request-edit').disabled = old;
    byId('approve-draft').textContent = draft.approvedAt ? 'Versão aprovada' : 'Aprovar versão';
    if (!dialog.open) dialog.showModal();
    content.scrollTop = scroll;
    restore();
  }

  function getAncestors(draft) {
    const history = [];
    for (let earlier=lookup(draft.previous); earlier && history.length<25; earlier=lookup(earlier.previous)) history.push(earlier);
    return history;
  }

  byId('cancel-run').onclick = () => {
    if (!controller) return;
    controller.abort();
    byId('cancel-run').disabled = true;
    renderChat();
  };
  byId('chat-form').addEventListener('submit', e => {
    e.preventDefault();
    launch(byId('chat-input').value);
  });
  byId('chat-input').addEventListener('keydown', e => {
    if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      byId('chat-form').requestSubmit();
    }
  });
  const downloading = new Set();
  byId('download-draft').onclick = async () => {
    const draft = openDraft;
    if (!draft || (!draft.approvedAt && draft.kind !== 'image') || downloading.has(draft.id)) return;
    downloading.add(draft.id);
    byId('download-draft').disabled = true;
    const status = byId('export-status');
    status.textContent = 'Gerando arquivo…';
    try {
      if (draft.kind === 'image') {
        await OrbitaImages.download(draft,AgencyAssets);
        if (openDraft?.id === draft.id) status.textContent = 'Imagem pronta. Confira os downloads do navegador.';
        return;
      }
      const photoCarousel = AgencyExport.isPhotoCarousel(draft);
      const image = !photoCarousel && draft.referenceImageId ? await AgencyAssets.find(draft.referenceImageId) : null;
      if (!photoCarousel && draft.referenceImageId && !image) throw new Error('A foto de capa não está disponível neste navegador.');
      const slideIds = photoCarousel ? new Set(draft.slidePhotography.map(photo => photo?.referenceImageId).filter(Boolean)) : [];
      const slideImages = new Map(await Promise.all([...slideIds].map(async id => [id,(await AgencyAssets.find(id))?.src])));
      const result = await AgencyExport.download({...draft,referenceImage:image?.src}, {productImage:snapshotImage,slideImages});
      if (openDraft?.id === draft.id) status.textContent = result?.missing?.length
        ? 'Arquivo gerado. Fotos externas indisponíveis: ' + result.missing.join(', ') + '.'
        : 'Arquivo gerado. Confira os downloads do navegador.';
    } catch (error) {
      if (openDraft?.id === draft.id) status.textContent = error.message;
    } finally {
      downloading.delete(draft.id);
      if (openDraft?.id === draft.id) byId('download-draft').disabled = false;
    }
  };
  const previewDialog = byId('preview-dialog');
  byId('close-preview').onclick = () => previewDialog.close();
  previewDialog.addEventListener('close', () => {
    const origin = previewOrigin;
    previewOrigin = null;
    if (!origin) return;
    const {button,id,container} = origin;
    const target = button.isConnected ? button : container.querySelector('[data-draft="'+CSS.escape(id)+'"]');
    if (target && !target.closest('[hidden]')) target.focus({preventScroll:true});
    else document.querySelector('nav [aria-current="page"]')?.focus({preventScroll:true});
  });
  function moveSlide(delta) {
    const control = document.activeElement.closest('[data-slide]');
    const count = openDraft.slides?.length || openDraft.products.length || 1;
    const target = Math.max(0,Math.min(count-1,slideIndex+delta));
    if (target === slideIndex) return;
    slideIndex = target;
    if (!downloading.has(openDraft.id)) byId('export-status').textContent = '';
    showDraft(openDraft.id);
    if (control && !document.activeElement.matches('[data-slide]')) byId('preview-content').querySelector('[data-slide]:enabled')?.focus({preventScroll:true});
  }
  previewDialog.addEventListener('keydown', event => {
    if (!event.target.closest('.slide-tools') || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    moveSlide(event.key === 'ArrowLeft' ? -1 : 1);
  });
  function prepareRevision(suggestion = '') {
    if (!openDraft || state.drafts.some(item => item.previous === openDraft.id)) return;
    const input = byId('chat-input');
    if (suggestion && !input.value.includes(suggestion)) {
      const combined = [input.value.trimEnd(),suggestion].filter(Boolean).join('\n\n');
      if (combined.length > input.maxLength) {
        byId('export-status').textContent = 'O texto já salvo no chat e os ajustes excedem o limite da mensagem. Encurte o rascunho e tente novamente.';
        return;
      }
      input.value = combined;
    }
    context = openDraft;
    rememberEditor();
    previewOrigin = null;
    previewDialog.close();
    show('chat');
    renderChat('force');
    input.focus();
  }
  byId('request-edit').onclick = () => prepareRevision();
  byId('approve-draft').onclick = async () => {
    if (!openDraft || byId('approve-draft').disabled) return;
    const id = openDraft.id;
    const fromButton = document.activeElement === byId('approve-draft');
    try {
      await commit(next => {
        const draft = next.drafts.find(item => item.id === id);
        if (draft && !draft.approvedAt && !next.drafts.some(item => item.previous === id)) draft.approvedAt=Date.now();
      });
      render();
      if (openDraft?.id === id && previewDialog.open) {
        showDraft(id);
        if (fromButton && !byId('download-draft').hidden) byId('download-draft').focus({preventScroll:true});
      }
    } catch (error) { byId('export-status').textContent=error.message; }
  };

  document.addEventListener('click', async e => {
    const button = e.target.closest('button');
    if (!button) return;
    const {view,prompt,agent,draft,clearContext} = button.dataset;
    if (desk&&button.hasAttribute('data-open-task')){
      show('chat');await desk.openTask(button.dataset.userChat,button.dataset.openTask);return;
    }
    if (button.hasAttribute('data-follow-agent')) {
      const run = deskRun || activeRun || sharedRun();
      followedRun = followedRun ? null : run?.id;
      renderAgents();
      return;
    }
    if (button.hasAttribute('data-agent-map-back')) {
      const target = byId(agentReturnSource).querySelector('[data-agent="'+CSS.escape(focusedAgent)+'"]');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'center'});
      return;
    }
    if (button.hasAttribute('data-import-catalog')) {
      byId('catalog-file').click();
      return;
    }
    if (button.hasAttribute('data-apply-image-review')) {
      const review = openDraft?.visualReview || openDraft?.coverVisualReview;
      if (openDraft?.id === button.dataset.applyImageReview && review?.status === 'needs_changes' && review.adjustments?.length) {
        const instruction = openDraft.design?.bannerTreatment === 'art-led' ? 'Refine a ilustração desta peça e preserve o texto.' :
          openDraft.kind === 'image' ? 'Ajuste esta imagem mantendo o restante da composição.' :
          'Edite apenas a fotografia desta peça. Preserve o texto, a composição e o destino.';
        prepareRevision(instruction + '\n' + review.adjustments.map(item => '• ' + item).join('\n'));
      }
      return;
    }
    if (button.hasAttribute('data-slide') && openDraft) {
      moveSlide(Number(button.dataset.slide));
      return;
    }
    if (button.hasAttribute('data-research-ref') && !activeRun) {
      const note = state.messages[Number(button.dataset.researchRef)];
      if (!note?.sources?.length) return;
      const briefing = [note.body,'','Fontes consultadas',...note.sources.map(source => source.title + ' — ' + source.url)].join('\n');
      button.disabled = true;
      const added = await uploader.addFiles([new File([briefing], 'pesquisa-do-oraculo.txt',{type:'text/plain'})]);
      button.disabled = false;
      if (!added) {
        if (button.isConnected && document.activeElement === document.body) button.focus({preventScroll:true});
        return;
      }
      renderChat();
      const input = byId('chat-input');
      if (!input.value.trim()) input.value = context ? 'Ajuste esta entrega usando a pesquisa em anexo.' : 'Crie uma seção para a loja usando a pesquisa em anexo.';
      rememberEditor();
      input.focus();
      return;
    }
    if (button.hasAttribute('data-review-queue')) {
      show('chat');
      const cards = byId('messages').querySelectorAll('[data-draft]');
      const target = cards[cards.length-1] || byId('chat-input');
      target.focus();
      return;
    }
    if (button.dataset.retry && !activeRun) {
      const old = state.runs.find(run => run.id === button.dataset.retry);
      if (old) launch(old.request, old);
      return;
    }
    if (view) show(view);
    if (prompt) {
      context = null;
      const owner = button.dataset.agentOwner;
      if(desk){show('chat');if(owner==='Otimizador')desk.learning();else desk.prepare(prompt,roleTitle(owner)||'Automático');return}
      if (StudioCodex.cloud && chatAgent && Object.hasOwn(agents,owner)) chatAgent.value = owner;
      show('chat');
      renderChat();
      byId('chat-input').value = prompt;
      rememberEditor();
      byId('chat-input').setSelectionRange(prompt.length,prompt.length);
      byId('chat-input').focus();
    }
    if (agent) {
      followedRun = null;
      const fromMobileList = Boolean(button.closest('#agent-mobile-list'));
      agentReturnSource = fromMobileList ? 'agent-mobile-list' : 'constellation';
      focusedAgent = agent;
      show('agents');
      renderAgents();
      byId('agent-details').scrollIntoView({block:'nearest'});
      if (compactLayout.matches) byId('agent-details').focus({preventScroll:true});
      else byId('constellation').querySelector('[data-agent="'+CSS.escape(agent)+'"]')?.focus({preventScroll:true});
    }
    if (draft) {
      if (!previewDialog.open) previewOrigin = {button,id:draft,container:button.parentElement.closest('[id]') || document.body};
      showDraft(draft);
    }
    if (clearContext !== undefined) { context = null; rememberEditor(); renderChat(); byId('chat-input').focus(); }
  });

  const brandForm = byId('brand-form');
  const instagramHandle = byId('brand-handle');
  const brandColor = byId('brand-color');
  const syncColorValue = () => { byId('brand-color-value').textContent = brandColor.value.toUpperCase(); };
  listen(brandColor,'input',syncColorValue);
  listen(brandForm,'input',event=>event.target.removeAttribute('aria-invalid'));
  const savedInputs = new Map();
  function refreshBrandForm(force=false) {
    for (const [field,value] of Object.entries(state.brand)) {
      const input = brandForm.elements.namedItem(field);
      if (!input) continue;
      if (force || !savedInputs.has(field) || input.value === savedInputs.get(field)) {
        input.value = value || (field === 'color' ? '#000000' : '');
        savedInputs.set(field,input.value);
      }
    }
    syncColorValue();
  }
  refreshBrandForm();
  brandForm.addEventListener('submit', async e => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(brandForm));
    if (!values.name.trim() || (values.url.trim() && !textURL(values.url.trim()))) {
      feedback('brand-feedback','Confira o nome e informe um endereço público HTTP ou HTTPS da loja.',true);
      const field = brandForm.elements.namedItem(values.name.trim() ? 'url' : 'name');
      field.setAttribute('aria-invalid','true');
      field.focus();
      return;
    }
    const handle = values.handle.trim().replace(/^@/,'');
    if (values.handle.trim() && (!/^(?!.*\.\.)[A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?$/.test(handle))) {
      instagramHandle.setAttribute('aria-invalid','true');
      feedback('brand-feedback','Confira o usuário do Instagram. Use até 30 caracteres com letras sem acento, números, ponto ou sublinhado.',true);
      instagramHandle.focus();
      return;
    }
    const changes = Object.fromEntries(Object.entries(values).filter(([field,value]) => value !== savedInputs.get(field)).map(([field,value]) => [field,value.trim()]));
    if (Object.hasOwn(changes,'handle')) changes.handle = handle ? '@'+handle : '';
    try {
      await commit(next => { Object.assign(next.brand,changes); });
      refreshBrandForm(true);
      render();
      feedback('brand-feedback','Marca salva. O chat já pode usar esta referência.');
    } catch (error) { feedback('brand-feedback',error.message,true); }
  });

  byId('export-catalog').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({products:seed.products},null,2)],{type:'application/json'}));
    const link = document.createElement('a');
    link.href=url; link.download='modelo-catalogo.json'; link.click();
    setTimeout(()=> URL.revokeObjectURL(url), 3000);
  };
  byId('import-catalog').onclick = () => byId('catalog-file').click();
  byId('catalog-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    const importButton = byId('import-catalog');
    importButton.disabled = true;
    feedback('catalog-feedback','Importando ' + file.name + '…');
    try {
      if (activeRun) throw new Error('Aguarde o pedido atual antes de sincronizar outro catálogo.');
      if (file.size>1_000_000) throw new Error('Use um JSON de até 1 MB.');
      const parsed = JSON.parse(await file.text());
      const collection = Array.isArray(parsed) ? parsed : parsed?.products;
      if (!Array.isArray(collection) || !collection.length || collection.length>200) throw new Error('Inclua entre 1 e 200 produtos no arquivo modelo.');
      const seen = new Set();
      const list = collection.map((p,index) => {
        if (!p || typeof p.id!=='string' || !p.id.trim() || typeof p.name!=='string' || !p.name.trim() || !Number.isFinite(p.price) || p.price<0 || !Number.isInteger(p.stock) || p.stock<0 || seen.has(p.id.trim())) throw new Error('Confira ID único, nome, preço e estoque no item '+(index+1)+'.');
        seen.add(p.id.trim());
        return {id:p.id.trim(),name:p.name.trim(),price:p.price,stock:p.stock,description:typeof p.description==='string'?p.description:'',collection:typeof p.collection==='string'?p.collection:'',image:textURL(p.image)};
      });
      if (activeRun) throw new Error('Aguarde o pedido atual antes de sincronizar outro catálogo.');
      await commit(next => { next.products=list; next.imported=true; next.importedAt=Date.now(); });
      render();
      feedback('catalog-feedback',list.length + (list.length===1 ? ' produto importado de ' : ' produtos importados de ') + file.name + '. As próximas peças usarão este catálogo.');
    } catch (err) { feedback('catalog-feedback',err instanceof SyntaxError ? 'O arquivo precisa ser um JSON válido.' : err.message,true); }
    finally { e.target.value=''; importButton.disabled = false; }
  });

  async function recoverInterrupted() {
    if (activeRun) return;
    try {
      const legacy=JSON.parse(sessionStorage.getItem(key+'-busy'));
      const candidates = new Map();
      // Only Web Locks can distinguish a closed tab from another tab still working.
      if (navigator.locks) for (const p of readSaved()?.pendingRuns || []) candidates.set(p.id,p);
      if (legacy) candidates.set(legacy.id,legacy);
      for (const pending of candidates.values()) {
        await withRunLock(pending.workLock || pending.id, async acquired => {
          if (!acquired) return;
          await commit(next => {
            const registered = next.pendingRuns?.some(p=>p.id===pending.id);
            if (!registered && (pending!==legacy || next.runs.some(run=>run.id && run.id===pending.id) ||
                next.messages.some(m=>m.who==='assistant' && m.runId && m.runId===pending.id))) return;
            let savedActivity;
            try { savedActivity=JSON.parse(localStorage.getItem(activityKey(pending.id))); } catch {}
            Object.assign(pending,savedActivity);
            interruptTasks(pending.tasks);
            next.pendingRuns = (next.pendingRuns || []).filter(p=>p.id!==pending.id);
            next.runs.push(pending);
            next.messages.push({who:'assistant',runId:pending.id,operational:true,body:pending.id
              ? 'A aba foi fechada ou recarregada durante o pedido. Você pode retomar o briefing e os anexos.'
              : 'O pedido foi interrompido ao recarregar. Envie o briefing novamente.',retry:pending.id});
          });
          try { localStorage.removeItem(activityKey(pending.id)); } catch {}
        });
      }
      if (legacy && JSON.parse(sessionStorage.getItem(key+'-busy'))?.id === legacy.id) sessionStorage.removeItem(key+'-busy');
      if (candidates.size) render();
    } catch (error) { byId('attachment-status').textContent=error.message; }
  }

  window.addEventListener('focus',recoverInterrupted);
  window.addEventListener('storage',event => {
    if (event.storageArea === localStorage && event.key?.startsWith(key+'-activity-')) { renderAgents(); renderChat(); return; }
    if (event.key !== key || event.storageArea !== localStorage) return;
    const next = readSaved();
    if (!next) return;
    const previewId = openDraft?.id;
    const previous = previewId && lookup(previewId);
    const wasOld = previewId && state.drafts.some(d => d.previous === previewId);
    state = next;
    refreshBrandForm();
    render();
    if (previewId && byId('preview-dialog').open) {
      const updated = lookup(previewId);
      if (updated && (updated.approvedAt !== previous?.approvedAt || next.drafts.some(d => d.previous===previewId) !== wasOld)) {
        const scroll = byId('preview-content').scrollTop;
        showDraft(previewId);
        byId('preview-content').scrollTop=scroll;
      }
    }
  });
  function onSales(report){
    const handle=report.shopifyHandle;
    shopifyOrders=typeof handle==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/i.test(handle)
      ?'https://admin.shopify.com/store/'+handle+'/orders':null;
    if(!studioMode||window.OrbitaWeb){
      if(report.sales?.shopName){
        for(const name of document.querySelectorAll('[data-shop-name]')) name.textContent=report.sales.shopName;
        byId('catalog-status').textContent='Shopify';
      }else if(report.configured===false)renderCatalog();
      return;
    }
    if(report.sales?.shopName){
      if(shopifyCatalog?.shopName!==report.sales.shopName){
        shopifyCatalog={shopName:report.sales.shopName};
        renderCatalog();
      }
    }else if(report.configured===false&&shopifyCatalog){
      shopifyCatalog=null;
      renderCatalog();
    }
  }
  // Vendas lives independently of the Mac chat. Readers only call metrics.
  let salesTimer,salesRange='today',salesDue=0,salesSeq=0;
  function refreshDue(){
    if(!document.hidden&&globeFrame.isConnected&&salesDue&&Date.now()>=salesDue)loadSales(salesRange,true);
  }
  listen(document,'visibilitychange',refreshDue);
  workspaceEvents.signal.addEventListener('abort',()=>clearTimeout(salesTimer),{once:true});
  async function loadSales(range,background=false){
    clearTimeout(salesTimer);
    salesDue=0;
    if(['today','yesterday','7d','30d','history'].includes(range))salesRange=range;
    const seq=++salesSeq,win=globeFrame.contentWindow,web=window.OrbitaWeb;
    const active=()=>!workspaceEvents.signal.aborted&&globeFrame.isConnected&&globeFrame.contentWindow===win&&seq===salesSeq;
    function report(payload){
      if(active())win.postMessage({type:'orbita:store',payload:{...payload,range:salesRange,readOnly:!studioMode||!!web,web:!!web}},'*');
    }
    if(!background)report({configured:true,loading:true});
    let result;
    try{
      if(web&&account.localPair){
        report({configured:false,error:'Para ver as vendas, entre com o e-mail da conta vinculada à loja.'});
        return;
      }
      const res=await fetch(web?'/api/sales':'/api/desk/metrics',{method:'POST',headers:{
        'Content-Type':'application/json','X-Orbita-Account':account.id
      },credentials:'same-origin',cache:'no-store',redirect:'error',body:JSON.stringify({range:salesRange}),
        signal:AbortSignal.any([workspaceEvents.signal,AbortSignal.timeout(45000)])});
      if(!active())return;
      if(res.status===401){window.OrbitaAccount.expired();return}
      const data=await res.json();
      result=res.ok?data:{configured:res.status!==403,error:data?.error||'Falha ao consultar as vendas.'};
    }catch{
      result={configured:true,error:'Não foi possível atualizar as vendas. Confira a conexão com a internet.'};
    }
    if(!active())return;
    if(result.range)salesRange=result.range;
    report(result);
    onSales(result);
    if(result.configured){
      const delay=result.error?60000:10000;
      salesDue=Date.now()+delay;
      salesTimer=setTimeout(refreshDue,delay);
    }
  }
  listen(window,'message', event => {
    const iframe = globeFrame;
    if (!iframe.isConnected || event.source !== iframe.contentWindow) return;
    if (event.data?.type === 'orbita:globe-view') lastGlobeView = event.data.view;
    if(desk&&event.data?.type==='orbita:connect-store'){show('chat');desk.connections();return}
    if(salesEnabled&&event.data?.type==='orbita:orders'){
      if(shopifyOrders&&currentView==='sales'&&navigator.userActivation?.isActive)
        window.open(shopifyOrders,'_blank','noopener,noreferrer');
      return;
    }
    if(salesEnabled&&event.data?.type==='orbita:refresh-store'){loadSales(event.data.range);return}
    if (event.data?.type === 'orbita:globe-ready') {
      if(salesEnabled)loadSales();
      syncGlobeTheme();
      if (lastGlobeView) iframe.contentWindow.postMessage({type:'orbita:restore-view',view:lastGlobeView},'*');
      iframe.contentWindow.postMessage({type:'orbita:activity',label:deskRun || activeRun || sharedRun() ? byId('run-state').textContent : 'Ver equipe'},'*');
    }
    if (event.data?.type === 'orbita:agents') {
      focusedAgent = (deskRun || activeRun || sharedRun())?.tasks.find(task => task.state === 'running')?.agent || focusedAgent;
      show('agents');
      renderAgents();
    }
    if (event.data?.type === 'orbita:height' && Number.isFinite(event.data.value) && event.data.value>100) {
      iframe.style.height = Math.min(3600, Math.ceil(event.data.value)+3) + 'px';
      iframe.style.minHeight = '0';
    }
  });
  if (migrationNeeded) commit(() => {}).catch(error => { byId('attachment-status').textContent = error.message; });
  StudioCodex.setAccount(account?.id);
  let initialView;
  try { initialView = sessionStorage.getItem(key+'-view'); } catch {}
  const directViews={'#escritorio':'office','#agentes':'agents','#chat':'chat','#integracoes':'integrations','#vendas':'sales'};
  if(directViews[location.hash]){
    initialView=directViews[location.hash];
    history.replaceState(null,'',location.pathname+location.search);
  }else if(window.OrbitaWeb&&!account.localPair&&!initialView&&!location.hash&&compactLayout.matches){
    initialView='sales';
  }
  if(studioMode){
    desk=window.OrbitaDesk.mount({
      deferConnection:!!window.OrbitaWeb&&['sales','integrations'].includes(initialView)&&!location.hash,
      account,
      context:()=>({brand:state.brand,products:state.products}),
      activity:(current,history=[])=>{
        const summarize=r=>{
        const routed=r?.tasks.filter(t=>t.agent!=='Mestre').map(t=>t.kind==='mining'?'Minerador':t.agent)||[];
        const record=r&&{id:r.id,chat:r.chat,at:r.at,tasks:r.tasks.map(t=>({agent:roleMap[t.agent]||t.agent,title:(r.message||t.command).slice(0,140),startedAt:t.startedAt,
          model:t.model,reasoningEffort:t.effort,state:t.state,output:t.agent==='Mestre'&&routed.length?'Encaminhado para '+routed.join(', '):t.quiz?.title||t.funnel?.title||(t.artOnly&&t.images?.length?'Imagem disponível no chat.':t.text?.slice(0,510))}))};
        if(record){
          visitedRuns.delete(record.id);visitedRuns.set(record.id,record);
          if(visitedRuns.size>100)visitedRuns.delete(visitedRuns.keys().next().value);
        }
        return record;
        };
        history.slice(-100,-1).forEach(summarize);
        deskRecent=summarize(current);
        deskRun=current?.state==='running'?deskRecent:null;
        renderAgents();
      },
      onShopify:value=>{
        shopifyCatalog=value&&Object.keys(value).length===0&&shopifyCatalog?shopifyCatalog:value;
        renderCatalog();
      },
      onVideo:enabled=>{
        if(enabled){
          agents.CapCut=['mint','Planeja e monta vídeos no Mac conectado. Adicione os arquivos no projeto, aprove a montagem e baixe o MP4 e as faixas no chat.'];
          agentActions.CapCut=['Planejar edição no chat','Prepare uma edição no CapCut para um anúncio de 20 segundos em 9:16. Vou adicionar os materiais no projeto.'];
        }else{
          delete agents.CapCut;delete agentActions.CapCut;
          if(focusedAgent==='CapCut')focusedAgent='Orquestrador';
        }
        renderAgents();
      },
      switchView:show
    });
    integrations=window.OrbitaIntegrations({root:byId('view-integrations'),account,desk,show,signal:workspaceEvents.signal});
  }else StudioCodex.check();
  render();
  listen(window,'hashchange',()=>{
    const page=directViews[location.hash];
    if(!page)return;
    history.replaceState(null,'',location.pathname+location.search);
    show(page);
  });
  show(Object.hasOwn(views,initialView) ? initialView : studioMode?'chat':'sales');
  restoreEditor();
  recoverInterrupted();
  return () => {
    integrations?.leave();
    integrationNav.hidden=true;
    desk?.destroy();
    offersNavigation.hidden=true;
    workspaceEvents.abort();
    orbit.destroy();
    document.querySelector('.skip-link').hidden = true;
    controller?.abort();
    const dialog = byId('preview-dialog');
    if (dialog.open) {
      previewOrigin = null;
      dialog.close();
    }
  };
};

let unmountOrbitaWorkspace;
window.OrbitaAccount.start({
  onEnter(account) {
    if (!unmountOrbitaWorkspace) unmountOrbitaWorkspace = mountOrbitaWorkspace(account);
  },
  onLeave() {
    unmountOrbitaWorkspace?.();
  }
});

