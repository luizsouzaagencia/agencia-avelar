(function(){
'use strict';

// Shared by the Mestre and the browser. Only an explicit change to the person
// should open this workflow. A change to copy, sound or captions stays separate.
function matches(text){
  const s=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  if(!/\b(?:videos?|clipes?|filmagem|gravacao|reels?|ugc|muse)\b/.test(s))return false;
  if(/\b(?:nao|sem|evite) (?:quero |preciso |deve |pode |e para |e pra |que |voce )*(?:troc|troqu|substitu|mud|alter|faz|fac)/.test(s))return false;
  if(/\b(?:o modelo|modelo de video|modelo do video)\b/.test(s)&&!/(?:pessoa|ator|rosto|corpo|foto|imagem)\b/.test(s))return false;
  if(/\b(?:face ?swap|body ?swap|character ?swap)\b/.test(s))return true;
  const action=/\b(?:troc(?:a|ar|ando|amos|a?ria)|troqu(?:e|em)|substitu(?:a|am|ir|indo|i|icao)|mud(?:e|a|ar|ando)|alter(?:e|a|ar)|coloc(?:a|ar)|coloque) (?:(?:d[oa]|n[oa]|[oa]|um|uma|meu|minha|seu|sua|de|esse|essa|este|esta|apenas|so|todo|toda|tambem|video|clipe) )*(?:rosto|corpo|pessoa|ator|atriz|personagem|apresentador[a]?|modelo|homem|mulher|rapaz|moca)\b/;
  return action.test(s)&&!/\b(?:corpo|rosto|modelo|pessoa) (?:d[oa]|de) (?:meu |seu )?(?:texto|anuncio|email|e mail|copy|roteiro|legenda|mensagem|pagina|documento|fonte|titulo|contrato|artigo)\b/.test(s);
}

const kinds={
  video:{types:['video/mp4','video/webm','video/quicktime'],title:'Vídeo original',hint:'MP4, MOV ou WebM'},
  photo:{types:['image/png','image/jpeg','image/webp','image/avif'],title:'Foto da personagem',hint:'JPG, PNG, WebP ou AVIF'}
};
const aspect=(w,h)=>{
  let a=w,b=h;
  while(b)[a,b]=[b,a%b];
  return (w/a)+':'+(h/a);
};
function instruction(video,brief){
  const s=brief.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const faceOnly=/\b(?:apenas|so|somente) (?:o )?rosto\b|\bsem (?:mudar|alterar|trocar) (?:o )?corpo\b/.test(s);
  const sameClothes=/\b(?:mant\w*|preserv\w*) (?:a )?roupa (?:original|do video)\b/.test(s);
  const character=faceOnly?'Altere somente o rosto da pessoa principal para o da foto. Preserve o cabelo, o corpo e a roupa do vídeo.':
    'Substitua a pessoa principal do vídeo pela personagem da foto. Reproduza o rosto, o cabelo, o tom de pele, as proporções do corpo e '+(sameClothes?'os traços da foto. Mantenha a roupa original do vídeo.':'a roupa da referência.');
  return [
    character+' Mantenha a mesma identidade em todos os quadros. Preserve as outras pessoas da cena.',
    'Use a filmagem como base para os gestos, a postura, as expressões, o olhar e o movimento dos lábios. Respeite o contato das mãos com os objetos e as partes que passam na frente da pessoa. Preserve os produtos, rótulos e textos legíveis.',
    'Conserve o cenário, a iluminação, as sombras, o enquadramento, os cortes e o movimento da câmera. Mantenha o áudio original, sem dublar, com a fala sincronizada. Não adicione música, efeitos ou legendas.',
    'Mantenha a duração de '+Number(video.duration.toFixed(3)).toLocaleString('pt-BR')+' s, a proporção '+aspect(video.videoWidth,video.videoHeight)+' e a resolução '+video.videoWidth+' × '+video.videoHeight+'. Revise quadro a quadro as mãos, a boca e as bordas do cabelo para evitar distorções e oscilações.'
  ].join('\n\n');
}

function open({modal,panel,btn},brief=''){
  const slot=([key,spec])=>`<div style="min-width:0" data-media="${key}">
    <label style="display:block;font-weight:600">${spec.title}
      <input style="display:block;box-sizing:border-box;width:100%;font-size:13px;margin:6px 0" type="file" accept="${spec.types.join(',')}">
    </label>
    <div style="font-size:13px;color:var(--muted)" role="status">${spec.hint}</div>
    <div data-preview></div></div>`;
  modal('Trocar personagem',`<section class="m-doc m-settings" data-personagem>
    <h4>1. Confira o vídeo e a foto</h4>
    <p>Escolha materiais autorizados. Use uma foto nítida que mostre o corpo e a roupa. Os arquivos ficam neste navegador e saem da prévia ao fechar.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:16px;margin-top:14px;font-size:14px">${Object.entries(kinds).map(slot).join('')}</div>
    <h4>2. Faça a troca no Muse</h4>
    <p>O Órbita prepara a instrução. Você anexa os dois arquivos na mesma mensagem no Muse, cola a instrução e solicita o vídeo. A geração acontece lá.</p>
    <details hidden><summary style="cursor:pointer;color:var(--accent)">Conferir instrução</summary>
    <textarea readonly aria-label="Instrução para o Muse" rows="7" style="width:100%;box-sizing:border-box;resize:vertical;padding:10px;border-radius:8px;border:1px solid var(--line);font-size:14px;background:var(--page)"></textarea></details>
    <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:12px;font-size:14px">
      ${btn('ugc-copy','Copiar instrução','m-green','disabled')}
      <a href="https://muse.ai/" rel="noopener noreferrer" referrerpolicy="no-referrer" target="_blank">Abrir Muse ↗</a>
    </div><p role="status" data-feedback></p>
    <h4>3. Revise o vídeo gerado</h4>
    <p>Compare o início, o meio e o fim com o original. Pause em movimentos rápidos. Confira se o rosto e a roupa permanecem iguais, os dedos seguram os objetos e a boca acompanha a fala.</p>
  </section>`);
  const root=panel.querySelector('[data-personagem]'),dialog=panel.closest('dialog');
  const details=root.querySelector('details'),prompt=root.querySelector('textarea');
  const copy=root.querySelector('[data-act=ugc-copy]'),feedback=root.querySelector('[data-feedback]');
  const current=new Map();
  function release(key){
    const item=current.get(key);
    if(!item)return;
    current.delete(key);
    item.element.onerror=item.element.onload=item.element.onloadeddata=null;
    item.element.removeAttribute('src');
    if(key==='video')item.element.load();
    item.element.remove();
    URL.revokeObjectURL(item.url);
  }
  function stop(){
    observer.disconnect();
    dialog?.removeEventListener('close',stop);
    for(const key of current.keys())release(key);
    for(const input of root.querySelectorAll('input'))input.value='';
    prompt.value='';
  }
  const observer=new MutationObserver(()=>{if(!root.isConnected||!panel.contains(root))stop()});
  observer.observe(document.body,{childList:true,subtree:true});
  dialog?.addEventListener('close',stop,{once:true});
  function update(){
    const video=current.get('video'),photo=current.get('photo');
    const ready=video?.ready&&photo?.ready;
    prompt.value=ready?instruction(video.element,String(brief||'')):'';
    details.hidden=copy.disabled=!ready;
    details.open=false;
    feedback.textContent=ready?'Instrução pronta. Nenhum arquivo foi enviado.':'Escolha os dois arquivos para preparar a instrução.';
  }
  for(const [key,spec] of Object.entries(kinds)){
    const slot=root.querySelector('[data-media='+key+']'),input=slot.querySelector('input'),status=slot.querySelector('[role=status]');
    input.onchange=()=>{
      release(key);
      update();
      const file=input.files[0];
      status.textContent=spec.hint;
      if(!file)return;
      const reject=()=>{
        release(key);
        input.value='';
        status.textContent='Não consegui ler este arquivo. Escolha outro em '+spec.hint+'.';
        status.style.color='var(--error)';
        update();
      };
      if(!file.size||!spec.types.includes(file.type)&&!(key==='photo'&&!file.type&&/\.avif$/i.test(file.name)))return reject();
      const video=key==='video',element=document.createElement(video?'video':'img');
      const item={element,url:URL.createObjectURL(file),ready:false};
      current.set(key,item);
      element.style.cssText='display:block;width:100%;height:182px;object-fit:contain;background:var(--page);border-radius:10px;margin-top:8px';
      element.hidden=true;
      if(video){element.playsInline=true;element.controls=true;element.preload='auto'}
      else element.alt=spec.title;
      status.style.color='var(--muted)';
      status.textContent='Conferindo arquivo…';
      element.onerror=()=>{if(current.get(key)===item)reject()};
      element[video?'onloadeddata':'onload']=()=>{
        if(current.get(key)!==item)return;
        const w=video?element.videoWidth:element.naturalWidth,h=video?element.videoHeight:element.naturalHeight;
        if(!w||!h||video&&(!Number.isFinite(element.duration)||element.duration<=0))return reject();
        status.textContent=w+' × '+h+(video?' · '+aspect(w,h)+' · '+Number(element.duration.toFixed(3)).toLocaleString('pt-BR')+' s':'');
        item.ready=true;
        element.hidden=false;
        update();
      };
      slot.querySelector('[data-preview]').append(element);
      element.src=item.url;
    };
  }
  copy.onclick=async()=>{
    const value=prompt.value;
    if(!value)return;
    try{
      await navigator.clipboard.writeText(value);
      if(prompt.value===value)feedback.textContent='Instrução copiada. Anexe o vídeo e a foto no Muse e cole o texto.';
    }catch{
      if(prompt.value!==value)return;
      details.open=true;
      prompt.focus();prompt.select();
      feedback.textContent='Texto selecionado. Use ⌘C no Mac ou a opção Copiar.';
    }
  };
  update();
  return stop;
}
if(typeof module!=='undefined'&&module.exports)module.exports={matches};
else window.OrbitaPersonagem=Object.freeze({matches,open});
})();
