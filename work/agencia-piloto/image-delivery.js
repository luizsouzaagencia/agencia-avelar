(() => {
  'use strict';

  const imagePrefix = /^data:image\/(?:png|jpeg|webp);base64,/;
  const webpPrefix = 'data:image/webp;base64,';
  const maxBodyBytes = 4_400_000;
  const missingMessage = 'O arquivo desta imagem não está mais disponível neste navegador.';

  async function openImage(src) {
    const image = new Image();
    image.src = src;
    try { await image.decode(); }
    catch { throw new Error('Não foi possível abrir o arquivo da imagem.'); }
    return image;
  }

  async function fitImage(src, signal, limit) {
    signal.throwIfAborted();
    if (!imagePrefix.test(src)) throw new Error('Uma das imagens de referência está em um formato incompatível.');
    if (src.length <= limit) return src;
    if (limit < 100) return null;
    const image = await openImage(src);
    signal.throwIfAborted();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('O navegador não conseguiu preparar a referência visual.');
    const originalSide = Math.max(image.naturalWidth,image.naturalHeight);
    const largest = Math.min(originalSide,2560);
    const sizes = [largest,...[2048,1536,1280,1024,768,512,384].filter(size=>size<largest)];
    for (const longest of sizes) {
      signal.throwIfAborted();
      const scale = longest / originalSide;
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      for (const quality of [.94,.84]) {
        const smaller = canvas.toDataURL('image/webp',quality);
        if (imagePrefix.test(smaller) && smaller.length <= limit) return smaller;
      }
    }
    return null;
  }

  function imageBudget(body) {
    // Count the actual UTF-8 JSON. Data URLs themselves are ASCII.
    return maxBodyBytes - new Blob([JSON.stringify(body)]).size;
  }

  async function fitReferences(inputs, signal, budget) {
    const result = Array(inputs.length);
    // Small files keep their original pixels and release unused space to larger files.
    const order = inputs.map((src,index)=>({src,index})).sort((a,b)=>a.src.length-b.src.length);
    for (const [n,{src,index}] of order.entries()) {
      const limit = Math.floor(budget / (order.length - n));
      const fitted = await fitImage(src,signal,limit);
      if (!fitted) return null;
      result[index] = fitted;
      budget -= fitted.length;
    }
    return result;
  }

  async function prepareReferences(inputs, signal, body) {
    const budget = imageBudget({...body,referenceImages:inputs.map(()=>'')});
    const fitted = await fitReferences(inputs,signal,budget);
    if (!fitted) throw new Error('As imagens juntas excedem o limite de envio. Anexe referências menores.');
    return fitted;
  }

  async function reviewPayload(file, original, campaign, signal) {
    const payload = {prompt:file.instruction,direction:file.art.direction,image:''};
    const fields = [], inputs = [];
    if (original) { fields.push('originalImage'); inputs.push(original); }
    if (campaign) { fields.push('campaignReferenceImage'); inputs.push(campaign); }
    for (const field of fields) payload[field] = '';
    const budget = imageBudget(payload);
    let fitted;
    // Preserve the actual delivered pixels whenever there is room for usable comparisons.
    const spare = budget - file.src.length;
    if (spare >= 0 && (!inputs.length || spare >= inputs.reduce((sum,src)=>sum+Math.min(src.length,150_000),0))) {
      const refs = await fitReferences(inputs,signal,spare);
      if (refs) fitted = [file.src,...refs];
    }
    fitted ??= await fitReferences([file.src,...inputs],signal,budget);
    if (!fitted) throw new Error('Não foi possível preparar a comparação visual dentro do limite de envio.');
    payload.image = fitted[0];
    fields.forEach((field,i)=>{ payload[field] = fitted[i+1]; });
    return payload;
  }

  async function imageReferences(originalId, attachments, assets) {
    const inputs = [];
    if (originalId) {
      const previous = await assets.find(originalId);
      if (!previous?.src) throw new Error('Não foi possível localizar a arte anterior neste navegador para fazer o ajuste.');
      inputs.push(previous.src);
    }
    for (const file of attachments.filter(file => file.type === 'image')) {
      if (!file.src) throw new Error('A referência “' + file.name + '” não está disponível neste navegador.');
      if (!inputs.includes(file.src)) inputs.push(file.src);
    }
    return inputs;
  }

  async function generate({prompt, attachments = [], source, brand, assets, direct, generate:requestImage, review,
      signal, operationId, onTasks, reviewReference, assignedAgent, requiredSize}) {
    const id = 'arte-' + (operationId || crypto.randomUUID());
    const saved = operationId ? await assets.find(id) : null;
    signal.throwIfAborted();
    let file = saved;
    const tasks = (saved?.tasks || []).filter(task => !assignedAgent || task.agent !== 'Revisor')
      .map(task => assignedAgent ? {...task,agent:assignedAgent} : {...task});
    onTasks(tasks);
    // Older, finished images predate visual review. Their recorded authorship is preserved.
    if (file?.proposal && file.src?.startsWith(webpPrefix) && (!review || !file.art || file.proposal.visualReview)) {
      return file.proposal;
    }

    async function stage(agent, title, action, output) {
      signal.throwIfAborted();
      const task = {agent,title,state:'running',startedAt:Date.now()};
      tasks.push(task);
      onTasks(tasks);
      try {
        const result = await action();
        Object.assign(task,{state:'done',finishedAt:Date.now(),model:result.model,output:output(result),
          ...(result.reasoningEffort === 'max' ? {reasoningEffort:'max'} : {})});
        onTasks(tasks);
        return result;
      } catch (error) {
        Object.assign(task,{state:'failed',finishedAt:Date.now(),output:error.message});
        onTasks(tasks);
        throw error;
      }
    }

    const texts = attachments.filter(file => file.type === 'text');
    const instruction = saved?.instruction || [prompt,...texts.map(file => '\nMaterial de referência (' + file.name + ')\n' + file.text)].join('\n');
    if (instruction.length > 32000) throw new Error('O pedido e os anexos de texto juntos excedem 32.000 caracteres. Envie um trecho menor.');
    // Pin the exact previous version across retries, even if chat routes a new turn differently.
    const originalId = saved && Object.hasOwn(saved,'originalImageId') ? saved.originalImageId :
      source?.kind === 'image' ? source.generatedImageId : null;
    const editing = Boolean(originalId);
    // An ID pins the campaign asset for retries. Inline-only references also survive a reload.
    const selectedReview = reviewReference || (!editing && attachments.find(file=>file.type==='image' && file.id));
    const campaignReference = saved && Object.hasOwn(saved,'campaignReference') ? saved.campaignReference :
      selectedReview?.id ? {id:selectedReview.id} : selectedReview?.src ? {src:selectedReview.src} : null;
    if (!file?.src) {
      if (!saved && source?.kind === 'image' && !originalId) throw new Error('A arte anterior não está disponível para edição.');
      const inputs = await imageReferences(originalId,attachments,assets);
      const directBody = {prompt:instruction,brand,editing,previousPrompt:editing ? source?.copy || '' : '',
        ...(assignedAgent ? {agent:assignedAgent} : {})};
      let prepared;
      const art = saved?.art || await stage(assignedAgent || 'Design','Definir a direção de arte',
        async () => {
          prepared = await prepareReferences(inputs,signal,directBody);
          const result = await direct({...directBody,referenceImages:prepared,signal});
          return requiredSize ? {...result,size:requiredSize} : result;
        },
        result => result.direction);
      if (!saved?.art) await assets.store([{id,art,instruction,originalImageId:originalId,campaignReference,tasks:[...tasks]}]);
      const result = await stage(assignedAgent || 'Design',editing ? 'Editar a imagem' : 'Gerar a imagem',
        async () => {
          const body = {prompt:instruction,direction:art.direction,size:art.size};
          const referenceImages = prepared && imageBudget({...body,referenceImages:prepared}) >= 0
            ? prepared : await prepareReferences(inputs,signal,body);
          const result = await requestImage({...body,referenceImages,signal});
          if (!result?.src?.startsWith(webpPrefix)) throw new Error('A geração terminou sem um arquivo WebP válido.');
          const decoded = await openImage(result.src);
          return {...result,width:decoded.naturalWidth,height:decoded.naturalHeight};
        },() => 'Imagem gerada.');
      const proposal = {kind:'image',format:'image',generatedImageId:id,productIds:[],title:art.title,heading:art.title,
        copy:prompt,cta:'',target:'Imagem',artDirection:{title:art.title,model:art.model,direction:art.direction,size:art.size,
          ...(art.reasoningEffort==='max' ? {reasoningEffort:'max'} : {})},
        model:result.model,imageWidth:result.width,imageHeight:result.height};
      file = {id,art,instruction,originalImageId:originalId,campaignReference,proposal,name:'arte.webp',type:'image',mime:'image/webp',src:result.src,
        size:Math.floor((result.src.length-webpPrefix.length)*.75),tasks:[...tasks]};
      // Save the pixels before starting review so a retry cannot purchase a second image.
      await assets.store([file]);
    }
    if (!review) return file.proposal;

    let visualReview;
    try {
      visualReview = await stage('Revisor','Revisar a imagem gerada',async () => {
        const original = originalId && await assets.find(originalId);
        if (originalId && !original?.src) throw new Error('A imagem original não está disponível para comparar a edição.');
        let campaign = campaignReference?.src;
        if (campaignReference?.id) {
          campaign = (await assets.find(campaignReference.id))?.src;
          if (!campaign && selectedReview?.id === campaignReference.id) campaign = selectedReview.src;
          if (!campaign) throw new Error('A referência principal da campanha não está disponível para a comparação.');
        }
        const payload = await reviewPayload(file,original?.src,campaign,signal);
        signal.throwIfAborted();
        return review({...payload,signal});
      },result => result.observations);
    } catch (error) {
      signal.throwIfAborted();
      visualReview = {status:'unavailable',observations:'A imagem foi salva. O parecer técnico está indisponível.',adjustments:[]};
    }
    const proposal = {...file.proposal,visualReview};
    await assets.store([{...file,proposal,tasks}]);
    return proposal;
  }

  async function inspect({draft,prompt,assets,review,signal}) {
    const file = await assets.find(draft.generatedImageId);
    signal.throwIfAborted();
    if (!file?.src) throw new Error(missingMessage);
    const direction = draft.artDirection?.direction || file.art?.direction || 'Confira a imagem em relação ao pedido.';
    const instructions = [prompt,file.instruction && 'Briefing da imagem:\n' + file.instruction].filter(Boolean).join('\n\n').slice(0,32000);
    const original = file.originalImageId && (await assets.find(file.originalImageId))?.src;
    const ref = file.campaignReference;
    const campaign = ref?.id ? (await assets.find(ref.id))?.src : ref?.src;
    const payload = await reviewPayload({src:file.src,instruction:instructions,art:{direction}},original,campaign,signal);
    signal.throwIfAborted();
    return review({...payload,signal});
  }

  async function hydrate(container, assets) {
    const frames = container.querySelectorAll('[data-generated-image]');
    await Promise.all([...frames].map(async frame => {
      const id = frame.dataset.generatedImage;
      let file;
      try { file = assets.cached(id) || await assets.find(id); } catch {}
      if (!frame.isConnected || frame.dataset.generatedImage !== id) return;
      const img = frame.querySelector('img');
      const feedback = frame.querySelector('[data-image-feedback]');
      if (file?.src?.startsWith(webpPrefix)) {
        if (img.getAttribute('src') !== file.src) img.src = file.src;
        img.hidden = false;
        feedback.hidden = true;
      } else {
        img.hidden = true;
        feedback.textContent = missingMessage;
        feedback.hidden = false;
      }
    }));
  }

  async function download(draft, assets) {
    const file = await assets.find(draft.generatedImageId);
    if (!file?.src?.startsWith(webpPrefix)) throw new Error(missingMessage);
    const link = document.createElement('a');
    const name = draft.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'') || 'imagem';
    link.href = file.src;
    link.download = name + '-v' + draft.version + '.webp';
    document.body.append(link);
    link.click();
    link.remove();
  }

  window.OrbitaImages = Object.freeze({generate,inspect,hydrate,download});
})();
