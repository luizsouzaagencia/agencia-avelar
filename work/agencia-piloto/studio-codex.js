(() => {
  'use strict';

  const localServer = location.protocol === 'http:' && location.hostname === '127.0.0.1';
  const cloud = document.querySelector?.('meta[name="orbita-runtime"]')?.content === 'cloud';
  const server = localServer || cloud;
  const chatActions = ['reply','create','revise','research','image'];
  const chatAgents = new Set(['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo']);
  const label = document.getElementById('connection-state');
  const nonempty = value => typeof value === 'string' && Boolean(value.trim());
  let accountId;
  let remoteReady;
  let specialistReady = false;
  let singleAgentReady = false;
  let cloudUnavailableUntil = 0;
  let statusRequest;
  function modelLabel(model, reasoningEffort) {
    const id = String(model || '').split('/').at(-1);
    if (/^gpt-6\.[23]-astra(?:-\d{4}-\d{2}-\d{2})?$/.test(id)) return 'GPT-'+id.slice(4,7)+' Astra' + (reasoningEffort === 'ultra' ? ' · Ultra' : reasoningEffort === 'max' ? ' · raciocínio máximo' : '');
    if (id === 'gpt-5.2') return 'GPT-5.2';
    return id;
  }

  function check() {
    if (!server) {
      label.textContent = 'Modo local · abra “Abrir Orbita.command” no Mac para usar o Astra.';
      return;
    }
    if (!accountId || window.OrbitaAccount?.current?.()?.device) return;
    if (cloud && Date.now() < cloudUnavailableUntil) return;
    if (!statusRequest) statusRequest = refreshStatus().finally(() => { statusRequest = null; });
    return statusRequest;
  }

  async function refreshStatus() {
    try {
      const response = await fetch('/api/status', {cache:'no-store',signal:AbortSignal.timeout(16000)});
      const status = await response.json();
      if (!response.ok || status.service !== 'orbita-local') throw new Error();
      if (status.accountRequired && !status.authenticated) {
        remoteReady = false;
        specialistReady = false;
        singleAgentReady = false;
        window.OrbitaAccount?.expired();
        return;
      }
      remoteReady = status.ready === true;
      specialistReady = status.specialists === true;
      singleAgentReady = status.singleAgent === true;
      label.textContent = status.ready
        ? (cloud ? status.reasoningEffort === 'max' ? 'Conectado · '+modelLabel(status.model,status.reasoningEffort)
          : status.message || 'Agentes online · O Oráculo recebe somente a pergunta.'
          : 'Copy e Design · Astra recebe o briefing e os textos anexados. O Oráculo recebe somente a pergunta.')
        : status.message || (cloud ? 'A conexão com os agentes está indisponível.' : 'Confira o login no Codex deste Mac.');
    } catch {
      remoteReady = false;
      label.textContent = cloud ? 'Conexão com os agentes indisponível.' : 'Codex indisponível · confira a conexão e o login neste Mac.';
    }
  }

  if (server) {
    window.addEventListener('online', check);
    window.addEventListener('focus', check);
  }

  async function post(endpoint, body, signal) {
    const timeout = AbortSignal.timeout(cloud ? 250000 : 180000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response, result;
    try {
      response = await fetch('/api/'+endpoint, {
        method:'POST',headers:{'Content-Type':'application/json','X-Orbita-Account':accountId || ''},body:JSON.stringify(body),signal:combined
      });
      const raw = await response.text();
      try { result = JSON.parse(raw); } catch { result = null; }
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Pedido interrompido por você.','AbortError');
      if (timeout.aborted || error.name === 'TimeoutError') throw new Error(cloud
        ? 'O painel excedeu o tempo de espera do agente. Tente novamente.'
        : 'O painel excedeu o tempo de espera do Astra. Tente novamente.');
      if (error.name === 'AbortError') throw error;
      throw new Error(cloud ? 'O painel perdeu a conexão com os agentes online. Tente novamente.' : 'O painel perdeu a conexão com o Codex. Abra o iniciador e tente novamente.');
    }
    if (response.status === 401) window.OrbitaAccount?.expired();
    if (cloud && ['compose','design','research'].includes(endpoint) && ([402,503].includes(response.status) || (endpoint !== 'research' && [502,504].includes(response.status)))) {
      remoteReady = false;
      cloudUnavailableUntil = Date.now()+60_000;
      label.textContent = 'O agente não concluiu o pedido.';
    }
    if (!response.ok) throw new Error(nonempty(result?.error) ? result.error : 'O agente não concluiu este pedido. Tente novamente.');
    if (!nonempty(result?.model)) throw new Error('O agente devolveu uma resposta incompleta. Tente novamente.');
    if (cloud && endpoint === 'chat' && result.reasoningEffort === 'max') specialistReady = true;
    if (cloud && endpoint !== 'image-review' && endpoint !== 'image') label.textContent = 'Conectado · '+modelLabel(result.model,result.reasoningEffort);
    return result;
  }

  async function generate(endpoint,{drafts,request,catalog,attachments = [],signal,agent,context}) {
    const {name,tagline,tone,handle,url,platform,color,products} = catalog;
    const brand = {name,tagline,tone,handle,url,platform,color};
    const selected = new Map(products.map(product => [product.id, product]));
    const input = drafts.map(draft => ({
      kind:draft.kind,format:draft.format,title:draft.title,target:draft.target,heading:draft.heading,copy:draft.copy,
      ...(endpoint === 'design' && context?.referenceImageId && context.design?.bannerTreatment === 'art-led' ? {hasBannerArtwork:true} : {}),
      cta:draft.cta || '',priceVisible:draft.priceVisible !== false,
      slides:(draft.slides || []).map(({title,body,productId})=>({title,body,productId})),
      products:(draft.productIds || []).map(id => selected.get(id)).filter(Boolean)
        .map(({id,name,price,stock,description,collection}) => ({id,name,price,stock,description,collection}))
    }));
    const refs = attachments.map(file => {
      if (file.type !== 'text') return {name:file.name};
      if (file.text.length > 20000) throw new Error('“' + file.name + '” passa de 20 mil caracteres. Anexe um trecho menor em um novo pedido.');
      return {name:file.name,text:file.text};
    });
    return post(endpoint,{request,brand,drafts:input,attachments:refs,...(agent ? {agent} : {})},signal);
  }

  async function compose(params) {
    const result = await generate('compose',params);
    const agent = params.agent || 'Copy';
    if (params.agent && result.agent !== params.agent) throw new Error('O serviço devolveu uma resposta de outro agente.');
    if (!Array.isArray(result.edits) || result.edits.length !== params.drafts.length) throw new Error(agent + ' devolveu uma entrega incompleta. Tente novamente.');
    return params.drafts.map((draft,index) => {
      const edit = result.edits.find(item => item?.index === index);
      const optionalBody = draft.kind === 'store' && draft.format === 'banner';
      if (!edit || !nonempty(edit.headline) || typeof edit.body !== 'string' || (!optionalBody && !nonempty(edit.body)) || !nonempty(edit.cta)) throw new Error(agent + ' devolveu uma peça sem o texto completo.');
      const carousel = draft.kind === 'instagram' && /carrossel/i.test(draft.title);
      const slides = edit.slides;
      if (!Array.isArray(slides) || slides.length > 12 ||
          (carousel ? !slides.length || (draft.slides?.length && slides.length !== draft.slides.length) : slides.length) ||
          slides.some((s,i) => !nonempty(s?.title) || typeof s.body !== 'string' || typeof s.productId !== 'string' ||
            (s.productId ? !draft.productIds?.includes(s.productId) : i !== 0 && Boolean(draft.productIds?.length)))) {
        throw new Error(agent + ' devolveu slides incompatíveis com os produtos ou a quantidade da peça.');
      }
      return {...draft,heading:edit.headline,copy:edit.body,cta:edit.cta,slides,model:result.model,
        ...(result.reasoningEffort === 'max' ? {reasoningEffort:'max'} : {})};
    });
  }

  async function design(params) {
    const result = await generate('design',params);
    if (!Array.isArray(result.designs) || result.designs.length !== params.drafts.length) throw new Error('Design devolveu uma composição incompleta.');
    return params.drafts.map((_,index) => {
      const item = result.designs.find(item => item?.index === index);
      if (!item || !['editorial','compacto'].includes(item.layout) ||
          !['centro','esquerda','direita'].includes(item.position) || !nonempty(item.reason)) {
        throw new Error('O agente de Design devolveu uma composição inválida. Tente novamente.');
      }
      return {index,layout:item.layout,position:item.position,reason:item.reason,model:result.model,
        bannerTreatment:item.bannerTreatment,bannerPalette:item.bannerPalette,bannerCta:item.bannerCta,bannerEmphasis:item.bannerEmphasis,
        bannerArtworkBrief:item.bannerArtworkBrief,
        ...(result.reasoningEffort === 'max' ? {reasoningEffort:'max'} : {})};
    });
  }

  async function research({question,signal}) {
    const result = await post('research',{question},signal);
    if (!nonempty(result.answer) || !Array.isArray(result.sources) || !result.sources.length || result.sources.length > 5) {
      throw new Error('A pesquisa terminou sem fontes verificáveis.');
    }
    for (const source of result.sources) {
      let url;
      try { url=new URL(source?.url); } catch {}
      if (url?.protocol !== 'https:' || url.username || url.password || !nonempty(source?.title)) {
        throw new Error('O Oráculo devolveu uma referência inválida. Tente novamente.');
      }
    }
    return result;
  }

  async function specialist({role,request,evidence,signal}) {
    const result = await post('specialist',{role,request,evidence},signal);
    if (!nonempty(result.answer) || result.reasoningEffort !== 'max' || result.role !== role) {
      throw new Error(role + ' devolveu uma análise incompleta. Tente novamente.');
    }
    return result;
  }

  async function artDirection({prompt,referenceImages,brand,editing,previousPrompt,signal,agent}) {
    const result = await post('art-direction',{prompt,referenceImages,brand,editing,previousPrompt,...(agent ? {agent} : {})},signal);
    if (!nonempty(result.title) || !nonempty(result.direction) || !nonempty(result.size)) {
      throw new Error('Design devolveu uma direção de arte incompleta. Tente novamente.');
    }
    return result;
  }
  function image({prompt,referenceImages,direction,size,signal}) {
    return post('image',{prompt,referenceImages,direction,size},signal);
  }
  async function imageReview({prompt,direction,image,originalImage,campaignReferenceImage,signal}) {
    const result = await post('image-review',{prompt,direction,image,originalImage,campaignReferenceImage},signal);
    if (!['ready','needs_changes'].includes(result.status) || !nonempty(result.observations) ||
        !Array.isArray(result.adjustments) || result.adjustments.some(item => !nonempty(item))) {
      throw new Error('O Revisor devolveu um parecer incompleto.');
    }
    return result;
  }

  async function chat({message,history,catalog,attachments=[],drafts=[],contextId,signal,mode,requestedAgent}) {
    const selected = drafts.find(draft=>draft.id===contextId);
    const image = drafts.findLast(draft => draft.kind === 'image');
    const searchable = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
    const messageLower = searchable(message);
    const mentions = name => typeof name === 'string' && name.trim().length > 2 && messageLower.includes(searchable(name));
    const namedHeadings = drafts.filter(draft => mentions(draft.heading));
    const namedTitles = drafts.filter(draft => mentions(draft.title));
    const preferred = [selected,...namedHeadings.slice(-4).reverse(),...namedTitles.slice(-4).reverse(),image].filter(Boolean);
    const available = new Set([...preferred,...drafts.slice().reverse()]);
    const chosen = [...available].slice(0,6);
    const recent = drafts.filter(draft => draft !== selected && chosen.includes(draft));
    if (selected) recent.push(selected);
    const result = await post('chat',{
      message,mode,supportedActions:chatActions,photoInDeliveries:true,distinctCampaign:true,singleAgent:true,
      ...(requestedAgent ? {requestedAgent} : {}),
      history:history.slice(-16).map(item => {
        const delivered = (item.drafts || []).slice(0,8).map(id => drafts.find(draft => draft.id === id)).filter(Boolean);
        const labels = delivered.map(draft => recent.includes(draft) ? draft.id + ' · ' + draft.title : draft.title);
        return {role:item.role,content:item.content.slice(0,3000) + (labels.length ? '\nEntregas desta mensagem: ' + labels.join(', ') : '')};
      }),
      brand:Object.fromEntries(['name','tagline','tone','handle','url','platform','color'].map(key=>[key,catalog[key] || ''])),
      products:catalog.products.slice(0,20).map(({id,name,price,stock,description,collection})=>
        ({id,name,price,stock,description:description?.slice(0,1200),collection})),
      attachments:attachments.map(file=>({name:file.name,...(file.type==='text' ? {text:file.text} : file.type==='image' ? {type:'image'} : {})})),
      drafts:recent.map(draft=>({
        id:draft.id,kind:draft.kind,format:draft.format || '',title:draft.title,heading:draft.heading,
        copy:draft.copy.slice(0,2000),cta:draft.cta,productIds:draft.productIds,
        ...(draft.slides?.length ? {slides:draft.slides.map(({title,productId})=>({title,productId}))} : {}),
        ...(draft.referenceImageId ? {hasCover:true} : {})
      })),
      contextId:contextId || ''
    },signal);
    if ((singleAgentReady && !result.agent) ||
        (result.agent !== undefined && (!chatAgents.has(result.agent) || (requestedAgent && requestedAgent !== result.agent))) ||
        !chatActions.includes(result.action) || typeof result.answer!=='string' ||
        typeof result.brief!=='string' || typeof result.draftId!=='string' ||
        (result.photoBrief!==undefined && (typeof result.photoBrief!=='string' || result.photoBrief.length>12000 ||
          (result.photoBrief.trim() && !['create','revise'].includes(result.action)))) ||
        (result.photoMode!=null && (!['shared','distinct'].includes(result.photoMode) || result.action!=='create' || !result.photoBrief?.trim())) ||
        (result.campaignReferenceId!==undefined && (typeof result.campaignReferenceId!=='string' || (result.campaignReferenceId &&
          (result.photoMode!=='distinct' || !drafts.some(d=>d.id===result.campaignReferenceId && d.referenceImageId))))) ||
        (result.action!=='reply' && !result.brief.trim()) ||
        (mode==='text' && result.action!=='reply') ||
        (result.action==='image' && result.draftId && !drafts.some(d=>d.id===result.draftId && d.kind==='image')) ||
        (result.action==='revise' && !drafts.some(draft=>draft.id===result.draftId))) {
      throw new Error('O Orquestrador devolveu uma resposta incompleta. Tente novamente.');
    }
    return result;
  }

  async function capabilities() {
    if (cloud && (statusRequest || remoteReady === undefined || (cloudUnavailableUntil && Date.now()>=cloudUnavailableUntil))) {
      if (Date.now()>=cloudUnavailableUntil) cloudUnavailableUntil=0;
      await check();
    }
    if (cloud) return {chat,research,compose,design,artDirection,image,imageReview,
      get specialist() { return specialistReady ? specialist : undefined; }};
    return localServer ? {research,compose,design} : {};
  }

  window.StudioCodex = {check,capabilities,modelLabel,cloud,setAccount:id => { accountId=id; },research:server ? research : undefined,compose:server ? compose : undefined,design:server ? design : undefined};
})();
