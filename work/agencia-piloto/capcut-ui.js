(() => {
'use strict';
const states={pending:'Na fila',preparing:'Preparando materiais',waiting_permission:'Aguardando sua aprovação',
  analyzing:'Analisando materiais',editing:'Editando',reviewing:'Revisando',exporting:'Exportando',
  completed:'Pronto para revisar',paused:'Em pausa',failed:'Edição interrompida',cancelled:'Cancelado'};
const busy=p=>['pending','preparing','analyzing','editing','reviewing','exporting'].includes(p.state);
// Earlier projects inherited the first prompt as a title, even after a format change.
// Keep the name separate from the dimensions, which always come from this revision.
function cleanTitle(raw){
  return String(raw||'').replace(/^(?:@?capcut\b[,: ]*)?(?:(?:crie|edite|monte|prepare|faça)\s+(?:uma?|o|a)\s+)?/i,'')
    .replace(/(?:\b(?:e\s+)?(?:(?:no|em|para|na)\s+)?(?:formatos?\s+)?)?\(?\b(?:16\s*[:x×]\s*9|9\s*[:x×]\s*16|4\s*[:x×]\s*5|1\s*[:x×]\s*1|1920\s*[x×]\s*1080|1080\s*[x×]\s*(?:1920|1350|1080)|vertical|horizontal|quadrad[oa])\b\)?/gi,'')
    .replace(/\s+/g,' ').replace(/\s+([,.;!?])/g,'$1').replace(/^[\s,·:()/-]+|[\s.,·:()/-]+$/g,'').trim();
}
function title(p){
  const name=[p.product,p.plan?.product,p.title,p.plan?.campaign,p.plan?.brand].map(cleanTitle).find(Boolean)||'Edição de vídeo';
  const short=name.split(/[.!?](?:\s|$)/)[0].trim()||name;
  return short.charAt(0).toUpperCase()+short.slice(1,68)+(short.length>68?'…':'');
}
const label=p=>p.approved?'Aprovado':states[p.state]||'Confira o projeto';
const formats=[['9:16','9:16 · Reels e Stories'],['4:5','4:5 · Feed'],['1:1','1:1 · Quadrado'],['16:9','16:9 · YouTube']];
const kinds={
  video:['Vídeo principal','.mp4,.mov,.webm'],image:['Imagem','.jpg,.jpeg,.png'],
  music:['Música','.mp3,.wav'],voice:['Narração','.mp3,.wav'],
  reference:['Referência','.mp4,.mov,.webm,.jpg,.jpeg,.png'],
  transcript:['Transcrição com tempos','.json'],captions:['Legendas','.srt'],intro:['Abertura','.mp4,.mov,.webm']
};
const scopes={global:'Toda a equipe',brand:'Marca',product:'Produto',country:'País',campaign:'Campanha'};
const seconds=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
function measured(rows=[]){
  const lengths=new Set(rows.map(x=>x.duration).filter(n=>Number.isFinite(n)&&n>0));
  return lengths.size===1?[...lengths][0]:null;
}
function summary({plan:q={},results}){
  const duration=measured(results)??q.duration;
  return [q.preset?.name,q.formats?.join(' / '),duration&&seconds(duration)+' s',q.variants?.length>1&&q.variants.length+' versões'].filter(Boolean).join(' · ');
}
function edition(p,x,i){
  const index=p.plan?.variants?.findIndex(v=>v.id===x.id)??-1;
  const version=index>=0?index+1:i+1;
  const format=x.format||formats.find(([ratio])=>{
    const [w,h]=ratio.split(':').map(Number);
    return x.width&&x.height&&x.width*h===x.height*w;
  })?.[0]||(p.plan?.formats?.length===1?p.plan.formats[0]:'');
  return {version,format};
}
const displayDate=at=>new Date(at).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
function create({accountId,root,modal,panel,esc,btn,icon,clock,signal,prepare}){
  const web=window.OrbitaWeb;
  const valid=()=>{
    if(signal.aborted||!accountId||window.top!==window||web!==window.OrbitaWeb)return false;
    const a=window.OrbitaAccount?.current?.();
    if(a?.device!==true||a.id!==accountId)return false;
    return web?location.origin==='https://orbita-estudio.vercel.app'&&!a.localPair&&typeof web.capcut==='function'&&web.remembered(accountId):
      location.protocol==='http:'&&location.hostname==='127.0.0.1'&&!!location.port;
  };
  if(!valid())return null;
  let view,timer,urls=[],catalog;
  const dialog=panel.closest('dialog');
  function reset(){
    clearTimeout(timer);
    view?.controller.abort();
    view=null;
    for(const url of urls)URL.revokeObjectURL(url);
    urls=[];
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)reset()},{signal});
  signal.addEventListener('abort',reset,{once:true});
  const live=v=>v===view&&v?.el?.isConnected&&dialog.open&&valid();
  // Releia a permissão no conector após mudanças em outra aba. Preserve
  // reprodução, anexos e formulários que o titular está preenchendo.
  if(web)window.addEventListener('orbita-mac-changed',async()=>{
    const v=view;
    if(!live(v)||!catalog)return;
    const change=v.change=(v.change||0)+1;
    catalog.capabilities={...catalog.capabilities,desktopAccess:false};
    v.el.querySelector('[data-cc-native]')?.replaceChildren();
    for(const box of v.el.querySelectorAll('.cc-share')){
      box.querySelector('[data-copy-video]')?.remove();
      box.querySelector('[data-help]').textContent='Baixe o MP4 ou reabra Compartilhar para ver as opções atuais.';
    }
    try{
      const next=await api(v,'list');
      if(!live(v)||v.change!==change)return;
      catalog=next;
      const slot=v.el.querySelector('[data-cc-native]');
      if(slot&&v.project)slot.innerHTML=nativeControls(v.project,next.capabilities);
      const info=v.el.querySelector('[data-cc-access]');
      if(info)info.innerHTML=capabilities(next.capabilities);
    }catch(e){if(live(v)&&v.change===change)error(v,e)}
  },{signal});
  const button=(action,label,css='m-stroke',extra='')=>btn('cc-'+action,label,css,extra);
  const tools=html=>'<div class="cc-tools">'+html+'</div>';
  const muted=txt=>'<p class="cc-muted">'+esc(txt)+'</p>';
  const field=(name,text,value='',attrs='maxlength="100"')=>'<label>'+esc(text)+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
  const select=(name,text,values,selected)=>'<label>'+esc(text)+'<select name="'+name+'">'+
    values.map(([k,l])=>'<option value="'+esc(k)+'"'+(k===selected?' selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
  const formData=form=>Object.fromEntries(new FormData(form));
  const keyOf=b=>b.dataset.act?.slice(3);
  function screen(name,back){
    reset();
    modal(name,'<section class="cc"><div class="cc-body"></div><p class="cc-note" role="status">Consultando o Mac…</p></section>',back?()=>back().catch(e=>error(view,e)):null);
    const el=panel.querySelector('.cc');
    view={el,controller:new AbortController(),body:el.querySelector('.cc-body'),note:el.querySelector('.cc-note'),error:panel.querySelector('.m-err')};
    return view;
  }
  function error(v,e){
    if(!v||v!==view||!dialog.open||e.name==='AbortError')return;
    v.note.textContent='';
    v.error.textContent=e.name==='TypeError'?'Não foi possível consultar o editor. Confira sua conexão com o Mac.':e.message;
    v.error.scrollIntoView({block:'nearest'});
  }
  // Both paths stay on loopback. Never fall back to the Vercel origin.
  async function post(v,path,body,headers={}){
    if(!live(v))throw Error('Confirme a conexão com o Mac para abrir o projeto.');
    const binary=body instanceof File;
    const response=web?await web.capcut(accountId,path,body,headers,v.controller.signal):await fetch(location.origin+'/api/'+path,{
      method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',signal:v.controller.signal,
      headers:{'X-Orbita-Account':accountId,'Content-Type':binary?'application/octet-stream':'application/json',...headers},
      body:binary?body:JSON.stringify(body)
    });
    if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'Não foi possível concluir a operação neste Mac.');
    const data=path==='capcut/download'?await response.blob():await response.json();
    if(!live(v))throw Error('A sessão do editor foi encerrada.');
    return data;
  }
  const api=(v,action,data={})=>post(v,'desk/capcut',{...data,action});
  async function desktopAction(v,p,action,extra={}){
    if(!p.approved||p.state!=='completed'||catalog?.capabilities?.desktopAccess!==true)
      throw Error('Revise a edição e autorize Meu Mac em Conexões.');
    const labels={
      desktop:'Abrir o CapCut Desktop neste Mac?',
      prepareDesktop:'Preparar as faixas da primeira versão e abrir a pasta no Finder?',
      importDesktop:'Montar a primeira versão na timeline vazia do projeto reservado? Aguarde sem usar o mouse.'+
        (p.importAttempt?' A tentativa anterior não foi confirmada. Confira se a timeline está vazia antes de repetir.':''),
      copyVideo:'Substituir a área de transferência deste Mac pelo MP4 selecionado? Você escolhe o contato e envia no aplicativo.'
    };
    const payload={id:p.id,revision:p.revision,hash:p.hash,desktopName:p.desktopName,confirmDesktop:action,...extra};
    const {desktopTicket}=await api(v,'get',payload);
    if(!desktopTicket)throw Error('Atualize o conector do Mac e confira a autorização.');
    if(!live(v)||!window.confirm(p.desktopName+' · Revisão '+p.revision+'\n'+labels[action]))
      throw new DOMException('Ação cancelada.','AbortError');
    return api(v,action,{...payload,desktopTicket});
  }
  function wire(v,html,handler,notice=''){
    if(!live(v))return;
    v.body.innerHTML=html;
    v.note.textContent=notice;
    v.error.textContent='';
    v.el.onclick=async e=>{
      const b=e.target.closest('button[data-act^="cc-"]');
      if(!b||b.disabled||!live(v))return;
      const action=keyOf(b);
      if(v.lock&&action!=='emergency')return;
      const form=b.closest('form');
      if(form&&action!=='template'&&!form.reportValidity())return;
      const buttons=[...v.el.querySelectorAll('button:enabled')];
      const stop=v.el.querySelector('[data-act=cc-emergency]');
      if(stop&&['attach','narrate','importDesktop','prepareDesktop'].includes(action))stop.hidden=false;
      v.lock=true;
      for(const item of buttons)if(keyOf(item)!=='emergency')item.disabled=true;
      v.note.textContent='';v.error.textContent='';
      try{await handler(action,b,form)}
      catch(e){error(v,e)}
      finally{v.lock=false;for(const item of buttons)item.disabled=false;if(stop&&stop.hasAttribute('data-temporary'))stop.hidden=true}
    };
    v.el.onsubmit=e=>{e.preventDefault();e.target.querySelector('button')?.click()};
  }
  function rewrite(p){
    if(p?.id)prepare('Refaça esse vídeo com uma nova narração. Mantenha as mesmas cenas. Na fala, ',{...p,title:title(p)});
  }
  function card(p,campaign){
    return '<section class="cc-card" data-cc-card="'+esc(p.id)+'"><div><strong>'+esc(title(p))+'</strong>'+
      '<small>'+esc(summary(p))+'</small><small data-cc-state>'+esc(label(p))+'</small></div>'+
      tools('<span data-cc-ready'+(p.state==='completed'?'':' hidden')+'>'+
        btn('capcut-watch',icon('film')+'Assistir','m-green')+
        btn('capcut-save',icon('save')+'Baixar MP4','m-stroke')+
        btn('capcut-share','Compartilhar','m-stroke')+
        (campaign?.voice&&campaign.shots?.length?btn('capcut-rewrite','Revisar fala','m-stroke'):'')+'</span>'+
        btn('capcut-get','Abrir projeto','m-stroke'))+'</section>';
  }
  function reflect(p){
    for(const n of root.querySelectorAll('[data-cc-card]'))if(n.dataset.ccCard===p.id){
      n.querySelector('strong').textContent=title(p);
      n.querySelector('small').textContent=summary(p);
      n.querySelector('[data-cc-state]').textContent=label(p)+(busy(p)&&Number.isFinite(p.progress)?' · '+p.progress+'%':'');
      n.querySelector('[data-cc-ready]').hidden=p.state!=='completed';
    }
  }
  function capabilities(c={}){
    if(web&&!c.desktopAccess)return muted('Projetos desta conta no Mac conectado. Autorize Meu Mac em Conexões para montar uma edição aprovada no CapCut Desktop.');
    const yes=x=>x===true?'permitida':x===false?'sem permissão':'não verificada';
    const app=c.installed?'CapCut '+(c.version||'Desktop')+(c.running?' aberto':' instalado'):'CapCut Desktop não detectado';
    return '<details><summary>'+esc(app)+'</summary>'+muted('Acessibilidade '+yes(c.accessibility)+' · Captura de tela '+yes(c.capture))+
      muted(c.issue|| (typeof c.controller==='string'?c.controller:'A montagem no aplicativo depende da versão e das permissões do Mac.'))+'</details>';
  }
  async function list(){
    const v=screen('Projetos CapCut');
    try{
      catalog=await api(v,'list');
      const items=catalog.projects||[];
      const collections=(catalog.collections||[]).filter(c=>typeof c.title==='string'&&c.title.trim());
      const shelf=collections.length?'<section class="cc-section"><h3>Criativos do acervo</h3>'+
        muted('Escolha um produto e revise o pedido no chat antes de enviar.')+
        collections.map(({title,clips,hasVoice},i)=>'<div class="cc-file"><div><strong>'+esc(title)+'</strong><small>'+
          esc([Number.isInteger(clips)&&clips+' '+(clips===1?'cena':'cenas'),hasVoice?'Narração disponível':'Nova narração pelo ElevenLabs'].filter(Boolean).join(' · '))+
          '</small></div>'+button('campaign','Preparar no Automático','m-stroke','data-index="'+i+'" aria-label="Preparar no Automático · '+esc(title)+'"')+'</div>').join('')+'</section>':
        muted('Para usar arquivos que você já enviou, abra o projeto, escolha “Editar no chat” e peça “Crie um criativo em vídeo com os materiais deste projeto”.');
      items.forEach(reflect);
      wire(v,tools(button('new',icon('plus')+'Novo projeto','m-green')+button('library','Estilos e memória')+button('metrics','Desempenho'))+
        (!web?'<details><summary>Receber projeto da web</summary><form>'+muted('No Órbita web, abra uma edição aprovada e escolha “Levar ao Mac”. Use o código apenas neste Mac.')+
          field('code','Código de uso único','','required autocomplete="off" maxlength="40" spellcheck="false"')+
          button('receive','Receber cópia','m-green')+'</form></details>':'')+shelf+
        (items.length?'<div class="cc-list">'+items.map((p,i)=>button('project','<span><strong>'+esc(title(p))+'</strong><small>'+
          esc([summary(p),p.updatedAt&&displayDate(p.updatedAt)].filter(Boolean).join(' · '))+'</small></span><span>'+esc(label(p))+icon('in')+'</span>',
          'cc-row','data-index="'+i+'"')).join('')+'</div>':
          muted('Crie um projeto ou peça uma edição ao Mestre. Aqui você adiciona os arquivos e revisa o plano antes da montagem.'))+
        '<div data-cc-access>'+capabilities(catalog.capabilities)+'</div>',async (a,b,f)=>{
          if(a==='receive'&&!web){
            const code=f.elements.code.value.trim();
            if(!/^[A-Za-z0-9_-]{32}$/.test(code))throw Error('Cole o código de 32 caracteres gerado no Órbita web.');
            f.reset();v.note.textContent='Conferindo os arquivos e as faixas…';
            const {project}=await api(v,'receive',{code});
            if(live(v))return show(project.id,project,'Cópia recebida neste Mac. Confira a versão antes de montar na timeline.');
            return;
          }
          if(a==='new')return edit();
          if(a==='campaign'){
            const item=collections[Number(b.dataset.index)];
            return prepare('Crie um criativo em vídeo para '+item.title+' com cenas reais do TikTok disponíveis no acervo, mockups do produto, narração do ElevenLabs, uma legenda por vez e CTA. Sem publicar.');
          }
          if(a==='library')return library();
          if(a==='metrics')return metrics();
          if(a==='project')return show(items[Number(b.dataset.index)].id);
        });
    }catch(e){error(v,e)}
  }
  function contextFields(p={}){
    return '<div class="cc-fields">'+['brand','product','country','campaign'].map(k=>field(k,scopes[k],p[k]||p.plan?.[k]||'',k==='country'?'maxlength="64"':'maxlength="100"')).join('')+'</div>';
  }
  function presetOptions(presets){return presets.map(x=>[x.name,x.name+(x.custom?' · Meu estilo':'')])}
  async function edit(p,variation=false){
    const q=p?.plan||{};
    const v=screen(variation?'Criar variações':p?'Revisar plano':'Novo projeto',p?()=>show(p.id):list);
    const preset=q.preset?.name;
    const options=presetOptions(catalog.presets||[]);
    if(preset&&!options.some(([key])=>key===preset))options.push([preset,preset]);
    const variants=variation?2:q.variants?.length||1;
    const prompt=variation?'Altere apenas o gancho de cada versão. Mantenha o restante da edição.':'';
    wire(v,'<form><label>'+(p?'O que quer alterar?':'Descreva a edição')+
      '<textarea name="message" rows="3" placeholder="Ex. Apresente o produto em uso nos primeiros três segundos." '+(p?'':'required')+'>'+esc(prompt)+'</textarea></label>'+
      '<div class="cc-fields">'+select('preset','Estilo',[['','Escolha do agente'],...options],preset)+
      select('format','Formato',[[ '',p?'Manter '+q.formats?.join(' / '):'Conforme o pedido'],...formats],q.formats?.length===1?q.formats[0]:'')+
      field('duration','Duração alvo em segundos',q.duration||'','type="number" step="0.1" min="1" max="300" placeholder="Automática"')+
      field('variants','Versões',p?variants:'','type="number" min="1" max="10" placeholder="Conforme o pedido"')+
      '</div><details><summary>Marca e campanha</summary>'+contextFields(p)+'</details>'+
      muted(p?'A revisão anterior continua disponível em outra entrada de Projetos CapCut.':'Você poderá adicionar os arquivos na próxima etapa.')+
      tools(button('save',p?'Salvar revisão':'Criar projeto','m-green'))+'</form>',async(a,b,f)=>{
        const data=formData(f);
        for(const k of Object.keys(data))if(!data[k].trim())delete data[k];
        if(!p&&!data.message)throw Error('Descreva a edição que deseja fazer.');
        for(const key of ['duration','variants'])if(data[key])data[key]=Number(data[key]);
        v.note.textContent='Preparando o plano…';
        const {project}=await api(v,p?'update':'create',{...(p?{id:p.id}:{}),...data});
        return show(project.id,project);
      });
  }
  function plan(p){
    const q=p.plan||{},style=q.preset||{};
    function scenes(item){
      const rows=item.scenes||[],scale=rows.at(-1)?.end;
      const results=p.results?.filter(x=>x.id===item.id)||[];
      const length=results.length?measured(results):q.duration;
      const stamp=t=>seconds(t*length/scale);
      return rows.map(x=>'<div>'+(scale>0&&length>0&&Number.isFinite(x.start)&&Number.isFinite(x.end)?
        '<time>'+stamp(x.start)+'–'+stamp(x.end)+' s</time>':'')+
        '<span><b>'+esc(x.role)+'</b> · '+esc(x.action)+'</span></div>').join('');
    }
    const goals=[q.captions&&'Legendas',q.removePauses&&'Redução de pausas',q.goals?.originalAudio&&'Áudio original',q.goals?.music&&'Música',q.goals?.sfx&&'Efeitos sonoros'];
    return '<details><summary>Plano de edição</summary>'+muted([q.platform,q.language,q.campaign,q.brand,q.product,q.country].filter(Boolean).join(' · '))+
      (goals.some(Boolean)?'<p>'+esc(goals.filter(Boolean).join(' · '))+'</p>':'')+
      muted([style.opening,style.framing,style.ending].filter(Boolean).join(' · '))+
      (q.variants?.some(x=>x.scenes?.length)?muted(p.results?.length?
        'Os marcos do roteiro são sugestões proporcionais à duração de cada versão. Consulte a timeline para ver os cortes reais.':
        q.duration?'Os marcos do roteiro são sugestões para a duração escolhida.':'Os marcos do roteiro são sugestões. Os tempos aparecem após a montagem.'):'')+
      (q.variants||[]).map((item,i)=>'<div class="cc-script"><b>'+esc((i+1)+' · '+item.angle)+'</b>'+
        '<p>'+esc(item.hook)+'</p>'+muted(item.cta)+
        scenes(item)+
        '<small>'+esc(item.id)+'</small></div>').join('')+
      (q.notes||[]).map(x=>muted(typeof x==='string'?x:x.note)).join('')+'</details>';
  }
  function materials(p,editable){
    const files=p.assets||[];
    const visual=files.filter(x=>x.kind==='video'||x.kind==='image');
    function material(x){
      const i=visual.indexOf(x),ordered=visual.length>1&&i>=0;
      const attrs='data-asset="'+esc(x.id)+'"';
      const move=(action,text,disabled)=>button(action,text,'m-stroke',attrs+' aria-label="'+text+' '+esc(x.name)+'"'+(disabled?' disabled':''));
      const controls=editable&&x.id?tools((ordered?move('earlier','Subir',i===0)+move('later','Descer',i===visual.length-1):'')+
        button('detach','Remover da montagem','cc-danger',attrs)):'';
      return '<div class="cc-file"><span>'+(ordered?i+1+' · ':'')+esc(kinds[x.kind]?.[0]||x.kind)+'</span><b>'+esc(x.name)+'</b>'+controls+'</div>';
    }
    return '<div class="cc-section"><h3>Materiais <small>'+files.length+'</small></h3>'+
      files.map(material).join('')+
      (editable?'<form class="cc-attach">'+select('kind','Tipo de arquivo',Object.entries(kinds).map(([k,[name]])=>[k,name]),'video')+
        '<label>Arquivo neste Mac<input type="file" name="file" required accept="'+kinds.video[1]+'"></label>'+button('attach','Adicionar')+
        '<small data-limit></small></form>':'')+'</div>';
  }
  function result(p,x,i){
    const {version,format}=edition(p,x,i);
    const q=x.quality||{},fps=x.fps&&typeof x.fps==='object'?x.fps.num/x.fps.den:x.fps;
    const info=[Number.isFinite(x.duration)&&x.duration.toLocaleString('pt-BR',{maximumFractionDigits:2})+' s',x.width&&x.height&&x.width+' × '+x.height,
      Number.isFinite(fps)&&fps.toLocaleString('pt-BR',{maximumFractionDigits:2})+' fps'].filter(Boolean).join(' · ');
    const names={video:'MP4',thumbnail:'Miniatura',srt:'SRT',quality:'Relatório',timeline:'Timeline',manifest:'Manifesto',audio:'Áudio',
      clean:'Vídeo sem texto',original:'Áudio original',voice:'Narração',music:'Música',ass:'Legenda com estilo'};
    const files=Object.entries(x.files||{}).filter(([,file])=>typeof file==='string'&&file);
    const controls=files.map(([key,file],j)=>button('download',icon('save')+'Baixar '+esc(names[key]||file.split('/').at(-1)),'m-stroke','data-file="'+j+'"'+(key==='video'?' data-mp4':''))).join('');
    return '<div class="cc-result" data-result="'+i+'"><div class="cc-media">'+(x.files?.thumbnail?'<img alt="Miniatura da edição" hidden>':'')+
      '<div><strong>Versão '+version+(format?' · '+esc(format):'')+'</strong>'+muted(info)+
      (q.status?muted(q.status==='passed'?'Verificações técnicas concluídas':'Revisão recomendada'):'')+
      (x.files?.video?tools(button('play','Assistir','m-green')+(p.state==='completed'?button('share','Compartilhar'):'')):'')+'</div></div>'+
      (q.warnings||[]).map(w=>muted(w)).join('')+
      '<details><summary>Arquivos e revisão</summary>'+muted(x.id)+tools(controls)+
      (q.manual?.length?muted('Confira também '+q.manual.join(', ').toLowerCase()+'.'):'')+'</details></div>';
  }
  async function share(v,p,b){
    const row=b.closest('[data-result]'),index=Number(row.dataset.result),x=p.results[index];
    if(p.state!=='completed'||!x?.files?.video)throw Error('Escolha uma edição concluída.');
    v.note.textContent='Conferindo o MP4…';
    const blob=await post(v,'capcut/download',{id:p.id,file:x.files.video});
    if(!live(v))return;
    if(!blob.size||blob.type!=='video/mp4')throw Error('Confira a exportação em MP4.');
    const {version,format}=edition(p,x,index);
    const name=['orbita',p.id.slice(0,8),'v'+version,format.replace(/\D+/g,'x')].filter(Boolean).join('-')+'.mp4';
    const file=new File([blob],name,{type:'video/mp4'});
    const copy=(!web||catalog?.capabilities?.desktopAccess===true)&&p.approved?async()=>{
      const result=web?await desktopAction(v,p,'copyVideo',{index}):
        await api(v,'copyVideo',{id:p.id,revision:p.revision,hash:p.hash,index});
      if(!result.copied)throw Error('Não foi possível copiar a edição.');
    }:null;
    const url=URL.createObjectURL(file);urls.push(url);
    const box=document.createElement('div');
    box.className='cc-share';
    const prior=v.el.querySelector('.cc-share');
    if(prior){URL.revokeObjectURL(prior.querySelector('[download]').href);prior.remove()}
    row.querySelector('.cc-media').after(box);
    v.note.textContent='';
    sharePanel({box,url,file,copy,active:()=>live(v)&&box.isConnected});
  }
  async function fileUrl(v,id,file){
    if(typeof file!=='string'||!file||file.startsWith('/')||file.includes('..')||file.includes('\\'))throw Error('Arquivo do projeto inválido.');
    const blob=await post(v,'capcut/download',{id,file});
    const url=URL.createObjectURL(blob);urls.push(url);
    return url;
  }
  async function media(v,p,b,action){
    const row=b.closest('[data-result]'),x=p.results[Number(row.dataset.result)];
    const file=action==='play'?x.files.video:Object.values(x.files).filter(f=>typeof f==='string'&&f)[Number(b.dataset.file)];
    v.note.textContent='Carregando arquivo…';
    const url=await fileUrl(v,p.id,file);
    if(!live(v))return;
    if(action==='play'){
      const video=document.createElement('video');
      video.controls=true;video.playsInline=true;video.src=url;
      video.onerror=()=>{if(live(v)){video.remove();b.hidden=false;error(v,Error('Não foi possível reproduzir no navegador. Baixe o MP4 para revisar.'))}};
      for(const n of v.el.querySelectorAll('video'))n.pause();
      row.querySelector('.cc-media').after(video);
      b.hidden=true;
      video.play().catch(()=>{});
    }else{
      const {version,format}=edition(p,x,Number(row.dataset.result));
      const project=p.id.replace(/[^a-z0-9-]/gi,'').slice(0,8);
      const prefix=['orbita',project,'v'+version,format.replace(/\D+/g,'x')].filter(Boolean).join('-');
      const a=document.createElement('a');a.href=url;a.download=prefix+'-'+file.split('/').at(-1);a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    v.note.textContent='';
  }
  function actions(p,c){
    const running=busy(p),paused=p.state==='paused',done=p.state==='completed',waiting=p.state==='waiting_permission';
    const visible=done||waiting||['cancelled','failed'].includes(p.state);
    const narration=waiting&&p.plan?.needsVoice&&!p.voiceReady&&!p.assets?.some(x=>x.kind==='voice');
    const timed=p.assets?.some(x=>['transcript','captions'].includes(x.kind));
    const missingTimes=waiting&&!timed&&(narration||(!c?.transcription&&(p.plan?.captions||p.plan?.removePauses)));
    const voiceIssue=web&&!c?.voice?'Anexe uma narração pronta ou autorize o ElevenLabs ao conectar o Codex neste navegador.':
      p.narrationUncertain?'A última geração ficou sem confirmação. Confira o histórico de Voz antes de tentar outra revisão.':
      !p.voiceName?'Configure a voz em Conexões e crie uma revisão.':'';
    const primary=waiting?button('approve','Aprovar e montar MP4','m-green',narration||missingTimes||!p.hash||p.revision==null||!p.assets?.some(x=>x.kind==='video'||x.kind==='image')?'disabled':''):
      done&&!p.approved?button('accept','Aprovar edição','m-green'):paused?button('resume','Continuar','m-green'):running?button('pause','Pausar'):'';
    const management=visible?button('edit',done?'Solicitar alteração':'Ajustar plano')+button('variations','Criar variações')+button('chat','Editar no chat'):'';
    const cancel=running||paused||waiting?button('cancel','Cancelar edição','cc-danger'):'';
    const emergency=button('emergency','Parada de emergência · todos os projetos','cc-danger m-stroke',running?'':'hidden data-temporary');
    return (missingTimes?muted('Em Materiais, adicione a transcrição com tempos em JSON ou as legendas em SRT.'):'')+
      (narration?muted(voiceIssue||'A voz '+p.voiceName+' usa créditos do ElevenLabs. Apenas o texto da transcrição será enviado. Você também pode adicionar uma narração pronta.')+
      tools(button('narrate','Gerar voz com ElevenLabs','m-stroke',voiceIssue||!timed?'disabled':'')):'')+
      (p.voiceReady?muted('Narração pronta · '+p.voiceName):'')+
      tools(primary+(p.state==='pending'?button('priority','Priorizar'):'')+management+cancel+emergency)+
      (waiting?muted('Autoriza uma montagem desta revisão no Mac. Para editar as faixas no CapCut, use os arquivos separados.'):'')+
      (web&&done&&p.approved?'<div data-cc-native>'+nativeControls(p,c)+'</div>':nativeControls(p,c))+
      (web&&done&&p.approved&&c?.transfer?tools(button('transfer','Levar ao Mac'))+
        '<div data-transfer hidden></div>':'');
  }
  function nativeControls(p,c){
    const done=p.state==='completed';
    if(busy(p)||web&&(!done||!p.approved||c?.desktopAccess!==true))return '';
    return '<details'+(web?' open':'')+'><summary>Arquivos e CapCut Desktop</summary>'+
      tools((web?'':button('open','Abrir pasta'))+(c?.installed?button('desktop','Abrir CapCut') : ''))+
      (done&&p.approved&&p.desktopName?tools(button('prepareDesktop','Abrir faixas separadas'))+
        muted('Primeira versão · mantenha a pasta com os clipes e áudios no Mac. Use apenas Fala.srt para os textos.')+
        (p.native?.delivered?muted('Material enviado. Confira a ordem, o áudio e a legenda em '+p.desktopName+'.'):
          (p.importAttempt?muted('A tentativa anterior ficou sem confirmação. Verifique se a timeline continua vazia antes de tentar novamente.'):'')+
          tools('<strong>'+esc(p.desktopName)+'</strong>'+button('copyName','Copiar nome'))+
          (c?.controller?'<form>'+muted('Abra esse projeto vazio no CapCut em layout padrão, na tela principal. Confirme o nome para montar as faixas. Aguarde sem usar o mouse até a conclusão.')+
            field('desktopName','Nome do projeto aberto','','required autocomplete="off"')+button('importDesktop','Montar na timeline')+'</form>':
            muted(c?.issue||'Para montar automaticamente, confira o CapCut 10.0.0, o controle e a captura de tela do Órbita CapCut.')+tools(button('refreshCapcut','Rever permissões')))):
        muted('Após aprovar a edição, você pode preparar as faixas separadas para o CapCut.'))+'</details>';
  }
  function log(p){
    const rows=p.events||[];
    return '<details><summary>Histórico da edição</summary>'+rows.slice().reverse().map(e=>'<div class="cc-file"><time>'+esc(clock(e.at))+'</time><span>'+esc(e.label)+'</span></div>').join('')+'</details>';
  }
  function reference(r){
    if(!r)return '';
    const colors=(r.palette||[]).filter(x=>/^#[0-9a-f]{6}$/i.test(x));
    return '<details><summary>Análise da referência</summary>'+
      (Number.isFinite(r.meanSceneDuration)?muted('Tempo médio por cena · '+r.meanSceneDuration.toLocaleString('pt-BR',{maximumFractionDigits:2})+' s'):'')+
      (colors.length?tools(colors.map(c=>'<span class="cc-color"><i style="background-color:'+c+'"></i>'+c+'</span>').join('')):'')+
      muted(r.limits||'')+'</details>';
  }
  const limits={video:250,reference:250,intro:250,image:16,music:50,voice:50,captions:4,transcript:4};
  function picker(form){
    const {kind,file}=form.elements;
    const update=()=>{
      const k=kind.value;
      file.value='';file.accept=kinds[k][1];
      const size=k==='reference'?'250 MB por vídeo ou 16 MB por imagem':limits[k]+' MB';
      form.querySelector('small').textContent=kinds[k][1].replaceAll('.','').replaceAll(',',', ').toUpperCase()+' · Até '+size+'. Uma cópia fica na pasta do projeto neste Mac.';
    };
    kind.onchange=update;update();
  }
  async function attach(v,p,form){
    const file=form.elements.file.files[0],kind=form.elements.kind.value;
    const limit=kind==='reference'&&/\.(png|jpe?g)$/i.test(file?.name)?16:limits[kind];
    if(!file?.size||file.size>limit*1024*1024||!kinds[kind][1].split(',').some(ext=>file.name.toLowerCase().endsWith(ext)))
      throw Error('Confira o tipo e o tamanho do arquivo selecionado.');
    v.note.textContent='Adicionando '+file.name+'…';
    const {project}=await post(v,'capcut/upload',file,{'X-Orbita-Project':p.id,'X-Orbita-Kind':kind,'X-Orbita-Name':encodeURIComponent(file.name)});
    if(live(v))return show(project.id,project,'Arquivo adicionado.');
  }
  async function show(id,source,notice='',shortcut){
    if(!id)return;
    const v=screen('Edição no Mac',list);
    try{
      if(!catalog||web&&!source)catalog=await api(v,'list');
      const p=source||(await api(v,'get',{id})).project;
      if(!live(v))return;
      draw(v,p,notice);
      if(shortcut&&p.state==='completed'){
        const results=p.results||[];
        const i=results.findIndex(x=>x.files?.video);
        if(i<0)return;
        const row=v.body.querySelector('[data-result="'+i+'"]');
        if(results.length>1){
          v.note.textContent='Escolha a versão que deseja '+({play:'assistir.',share:'compartilhar.',download:'baixar.'})[shortcut];
          row.scrollIntoView({block:'nearest'});
          return;
        }
        row.querySelector(shortcut==='download'?'[data-mp4]':'[data-act=cc-'+shortcut+']').click();
      }
    }catch(e){error(v,e)}
  }
  function heading(p){
    const running=busy(p);
    const progress=Number.isFinite(p.progress)&&running?'<progress max="100" value="'+esc(p.progress)+'" aria-label="Montagem"></progress> '+esc(p.progress)+'%':'';
    const latest=p.events?.at(-1);
    const stop=p.events?.findLast(e=>['completed','failed','cancelled','paused'].includes(e.state))?.at;
    const elapsed=p.startedAt?Math.max(0,Math.floor(((running?Date.now():stop||p.updatedAt)-p.startedAt)/1000)):null;
    const meta=[p.revision!=null&&'Revisão '+p.revision,p.updatedAt&&displayDate(p.updatedAt),Number.isFinite(elapsed)&&elapsed+' s de execução'].filter(Boolean);
    return '<div class="cc-head"><small>'+esc(meta.join(' · '))+'</small><h3>'+esc(title(p))+'</h3>'+muted(summary(p))+
      '<div role="status"><b>'+esc(label(p))+'</b> '+progress+'</div>'+
      (latest&&running?muted(latest.label):'')+(p.error?'<p class="cc-danger">'+esc(p.error)+'</p>':'')+'</div>';
  }
  function draw(v,p,notice){
    v.project=p;
    reflect(p);
    const waiting=p.state==='waiting_permission',running=busy(p);
    const results=p.results||[];
    wire(v,heading(p)+
      (running||p.state==='paused'?actions(p,catalog.capabilities):'')+
      (results.length?'<div class="cc-section"><h3>Exportações</h3>'+muted('O MP4 não contém as faixas editáveis do CapCut.')+results.map((x,i)=>result(p,x,i)).join('')+'</div>':'')+
      plan(p)+reference(p.reference)+materials(p,waiting)+(!running&&p.state!=='paused'?actions(p,catalog.capabilities):'')+log(p),
      async (action,b,form)=>{
        if(action==='attach')return attach(v,p,form);
        if(action==='edit'||action==='variations')return edit(p,action==='variations');
        if(action==='chat')return prepare('Neste projeto, ',{...p,title:title(p)});
        if(action==='share')return share(v,p,b);
        if(action==='copyName'||action==='copyCode'){
          const text=action==='copyName'?p.desktopName:v.body.querySelector('[data-transfer] input')?.value;
          if(!text||!navigator.clipboard?.writeText)throw Error('Selecione o texto e use ⌘C.');
          await navigator.clipboard.writeText(text);
          if(live(v))v.note.textContent=action==='copyName'?'Nome copiado. Cole no título do projeto vazio no CapCut.':'Código copiado. No painel local, abra Projetos CapCut e escolha Receber projeto da web.';
          return;
        }
        if(action==='transfer'&&web){
          const {code,expires}=await api(v,'transfer',{id:p.id,revision:p.revision,hash:p.hash});
          if(!live(v))return;
          const slot=v.body.querySelector('[data-transfer]');
          if(!/^[\w-]{32}$/.test(code)||!(expires>Date.now()))throw Error('Gere um novo código no projeto.');
          slot.hidden=false;slot.innerHTML=muted('No painel local deste Mac, abra Projetos CapCut → Receber projeto da web. Não compartilhe o código.')+
            field('code','Uso único até '+clock(expires),code,'readonly autocomplete="off"')+tools(button('copyCode','Copiar código'));
          slot.scrollIntoView({block:'nearest'});
          clearTimeout(timer);timer=setTimeout(()=>{
            if(live(v))slot.textContent='Código expirado. Clique em Levar ao Mac para gerar outro.';
          },expires-Date.now());
          return;
        }
        if(action==='play'||action==='download')return media(v,p,b,action);
        if(action==='refreshCapcut'){catalog=await api(v,'list');return show(p.id,p)}
        if(action==='importDesktop'&&form.elements.desktopName.value!==p.desktopName)throw Error('O nome do projeto aberto precisa ser igual ao nome reservado.');
        if(!web&&action==='importDesktop'&&p.importAttempt&&!window.confirm('Conferiu que a timeline de '+p.desktopName+' está vazia? Autorizar uma nova tentativa neste projeto?'))return;
        if(action==='cancel'&&!window.confirm('Cancelar a edição de “'+title(p)+'”? Os originais serão preservados.'))return;
        if(action==='narrate'&&!window.confirm('Enviar apenas o texto da transcrição ao ElevenLabs para gerar a voz '+(p.voiceName||'configurada')+'? Esta operação consome créditos.'))return;
        const moving=action==='earlier'||action==='later';
        if(!moving&&!['approve','pause','resume','cancel','emergency','accept','open','desktop','importDesktop','prepareDesktop','priority','detach','narrate'].includes(action))return;
        clearTimeout(timer);v.nonce=(v.nonce||0)+1;
        const nonce=v.nonce;
        try{
          v.note.textContent=action==='emergency'?'Interrompendo…':'Aguardando o Mac…';
          const {project}=web&&['desktop','importDesktop','prepareDesktop'].includes(action)?
            await desktopAction(v,p,action,action==='importDesktop'&&p.importAttempt?{confirmEmpty:p.importAttempt}:{}):
            await api(v,action,{id:p.id,...(moving||['approve','importDesktop','prepareDesktop','narrate','detach','resume','accept'].includes(action)?{revision:p.revision,hash:p.hash}:{}),
            ...(moving||action==='detach'?{assetId:b.dataset.asset}:{}),...(action==='importDesktop'?{desktopName:p.desktopName,confirmEmpty:p.importAttempt}:{})});
          if(moving&&live(v)&&nonce===v.nonce){
            const scroll=panel.scrollTop;
            await show(project.id,project,'Ordem da montagem atualizada.');
            panel.scrollTop=scroll;
            const id=CSS.escape(b.dataset.asset),selector=k=>'[data-act=cc-'+k+'][data-asset="'+id+'"]:enabled';
            (panel.querySelector(selector(action))||panel.querySelector(selector(action==='earlier'?'later':'earlier')))?.focus();
            return;
          }
          if(live(v)&&nonce===v.nonce)return show(project.id,project,action==='importDesktop'?'Material enviado. Confira as faixas e a legenda na timeline do CapCut.':
            action==='prepareDesktop'?'Faixas verificadas. Mantenha os arquivos na pasta aberta.':action==='desktop'?'Crie ou abra o projeto vazio com o nome reservado e volte aqui para confirmar a montagem.':'');
        }catch(e){
          if(e.name==='AbortError'){if(live(v))v.note.textContent='Ação cancelada.';return}
          if(action==='importDesktop'&&live(v)&&nonce===v.nonce)return show(p.id,null,e.message);
          if(running&&live(v))poll(v,p);throw e
        }
      },notice);
    const form=v.body.querySelector('.cc-attach');if(form)picker(form);
    for(const img of v.body.querySelectorAll('.cc-media img')){
      const row=img.closest('[data-result]'),x=results[Number(row.dataset.result)];
      fileUrl(v,p.id,x.files.thumbnail).then(url=>{if(live(v)&&img.isConnected){img.onload=()=>img.hidden=false;img.src=url}}).catch(()=>{});
    }
    if(running)poll(v,p);
  }
  function poll(v,p){
    clearTimeout(timer);
    timer=setTimeout(async()=>{
      if(!live(v))return;
      if(v.lock||document.hidden)return poll(v,p);
      const n=v.nonce;
      try{
        const {project}=await api(v,'get',{id:p.id});
        if(!live(v)||n!==v.nonce)return;
        if(!busy(project)||project.state!==p.state)return show(project.id,project);
        reflect(project);
        v.body.querySelector('.cc-head').outerHTML=heading(project);
        const history=v.body.lastElementChild;
        if(history?.matches('details')&&!history.contains(document.activeElement)){
          const open=history.open;history.outerHTML=log(project);v.body.lastElementChild.open=open;
        }
        poll(v,project);
      }catch(e){if(live(v)&&n===v.nonce){error(v,e);poll(v,p)}}
    },1400);
  }
  async function library(message=''){
    const v=screen('Estilos e memória',list);
    try{
      const data=await api(v,'memoryList');
      catalog.presets=data.presets;
      const styles=presetOptions(data.presets);
      const setting=select('preset','Estilo preferido',[['','Sem preferência'],...styles]);
      const tags=[['memory',data.memories],['reference',data.references],['preset',data.presets.filter(x=>x.custom)]];
      const groups=tags.map(([type,rows])=>rows.map((row,i)=>'<div class="cc-file"><span><strong>'+
        esc(row.name||scopes[row.scope])+'</strong>'+muted([row[row.scope],row.note,row.settings?.preset].filter(Boolean).join(' · '))+'</span>'+
        button('delete','Remover','cc-danger','data-index="'+i+'" data-type="'+type+'"')+'</div>').join('')).join('');
      const note='<label>Orientação<textarea name="note" rows="2" maxlength="1200" required></textarea></label>';
      const save=type=>button(type,'Salvar','m-green')+'</form></details>';
      const inherit=[['','Manter do original']];
      wire(v,'<details><summary>Criar estilo a partir de um modelo</summary><form>'+
        field('name','Novo estilo','','required maxlength="90"')+select('base','Estilo de origem',styles)+
        '<div class="cc-fields">'+select('pace','Ritmo',[...inherit,['soft','Suave'],['normal','Normal'],['fast','Rápido']])+
        select('captionStyle','Legendas',[...inherit,['clean','Simples'],['dynamic','Dinâmicas'],['classic','Clássicas'],['bold','Negrito']])+
        select('position','Posição',[...inherit,['bottom','Embaixo'],['center','Centro'],['top','Topo']])+
        select('animation','Animação',[...inherit,['fade','Esmaecer'],['lift','Subir'],['pop','Saltar'],['none','Nenhuma']])+'</div>'+save('preset')+
        '<details><summary>Registrar uma preferência</summary><form>'+select('scope','Aplicar a',Object.entries(scopes))+
        '<div data-scope hidden>'+field('scopeValue','Nome ou código')+'</div>'+setting+note+save('memory')+
        '<details><summary>Guardar referência aprovada</summary><form>'+field('name','Referência','','required maxlength="90"')+
        field('brand','Marca')+setting+note+save('reference')+
        '<h3>Itens salvos</h3>'+(groups||muted('Suas preferências e estilos personalizados ficam neste Mac.')),
        async(a,b,form)=>{
          if(a==='delete'){
            const type=b.dataset.type,row=tags.find(([key])=>key===type)[1][Number(b.dataset.index)];
            if(!window.confirm('Remover este item salvo?'))return;
            await api(v,type+'Delete',{id:row.id});
          }else{
            const {name,brand,base,scope,scopeValue,note,...fields}=formData(form);
            const settings=Object.fromEntries(Object.entries(fields).filter(([,value])=>value));
            await api(v,a+'Save',{name,brand,base,scope,note,settings,...(scope&&scope!=='global'?{[scope]:scopeValue}:{})});
          }
          return library(a==='delete'?'Item removido.':'Item salvo.');
        },message);
      const scope=v.el.querySelector('[name=scope]');
      scope.onchange=()=>{
        const section=v.el.querySelector('[data-scope]');
        section.hidden=scope.value==='global';
        section.querySelector('input').required=!section.hidden;
      };
    }catch(e){error(v,e)}
  }
  async function metrics(){
    const v=screen('Desempenho dos criativos',list);
    const columns=[['roas','ROAS'],['cpa','CPA'],['ctr','CTR'],['retention3s','Retenção em 3 s']];
    async function query(form){
      const filters=formData(form);
      const {rows,summary}=await api(v,'performanceQuery',filters);
      if(!live(v))return;
      v.el.querySelector('[data-rows]').innerHTML=muted(summary)+rows.map(x=>'<div class="cc-file"><span><b>'+esc(x.hook||x.id)+'</b>'+
        muted([x.preset,x.country,x.period,x.currency,x.impressions!=null&&x.impressions+' impressões'].filter(Boolean).join(' · '))+
        '</span><strong>'+esc(x[filters.metric]??'—')+'</strong></div>').join('');
    }
    wire(v,'<details><summary>Importar CSV ou JSON</summary><form>'+
      muted('Até 1.000 linhas e 256 KB. Inclua o ID da versão do plano e pelo menos uma métrica. O modelo inclui os campos recomendados.')+
      button('template','Baixar modelo CSV')+
      '<label>Arquivo de resultados<input type="file" accept=".csv,.json" required name="metrics"></label>'+button('import','Importar','m-green')+'</form></details>'+
      '<form data-filters><div class="cc-fields">'+field('country','País')+select('metric','Classificar por',columns)+'</div>'+button('query','Consultar')+'</form><div data-rows></div>',
      async(a,b,f)=>{
        if(a==='template'){
          const a=document.createElement('a');
          a.href=URL.createObjectURL(new Blob(['id;país;moeda;campanha;período;público;investimento;impressões;cliques;conversões;receita\n'],{type:'text/csv;charset=utf-8'}));
          a.download='desempenho-capcut.csv';urls.push(a.href);a.click();return;
        }
        if(a==='import'){
          const file=f.elements.metrics.files[0];
          if(!file?.size||file.size>262144||!(/\.(csv|json)$/i.test(file.name)))throw Error('Escolha um CSV ou JSON válido de até 256 KB.');
          const {imported}=await api(v,'performanceImport',{data:await file.text()});
          v.note.textContent=imported===1?'1 registro importado.':imported+' registros importados.';f.reset();
        }
        return query(v.el.querySelector('[data-filters]'));
      });
    try{await query(v.el.querySelector('[data-filters]'))}catch(e){error(v,e)}
  }
  function disconnect(){
    if(view?.el?.isConnected&&dialog.open)dialog.close();
    reset();catalog=null;
  }
  return {list,card,show,rewrite,disconnect};
}
// Só criamos o File após o clique. O segundo toque preserva a ativação exigida
// pelo compartilhamento do sistema. Nenhum destinatário é escolhido pelo chat.
function sharePanel({box,url,file,copy,active}){
  let native=false;
  try{native=!!navigator.share&&navigator.canShare?.({files:[file]})}catch{}
  box.innerHTML='<strong>Compartilhar vídeo</strong><p data-help></p><div class="cc-tools">'+
    (native?'<button type="button" data-native class="m-green">Escolher aplicativo</button>':'')+
    (copy?'<button type="button" data-copy-video class="m-stroke">Copiar vídeo</button>':'')+
    '<a download>Baixar MP4</a><a href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer">Abrir WhatsApp Web ↗</a></div><p role="status"></p>';
  const link=box.querySelector('[download]'),status=box.querySelector('[role=status]');
  link.href=url;link.download=file.name;
  box.querySelector('[data-help]').textContent=copy?
    'Copie o vídeo, abra a conversa e use ⌘V. Confira o contato antes de enviar.':
    (native?'Escolha um aplicativo ou baixe o MP4 e anexe na conversa.':'Baixe o MP4 e anexe na conversa do WhatsApp.');
  const on=(selector,action,ok,fail)=>{
    const control=box.querySelector(selector);
    if(control)control.onclick=async()=>{
      if(!active()||control.disabled)return;
      control.disabled=true;status.textContent='';
      try{await action();if(active())status.textContent=ok}
      catch(e){if(active())status.textContent=e.name==='AbortError'?'Compartilhamento cancelado.':fail}
      finally{control.disabled=false}
    };
  };
  on('[data-native]',()=>navigator.share({files:[file]}),'Confira o envio no aplicativo escolhido.','O sistema não conseguiu compartilhar. Baixe o MP4 e anexe na conversa.');
  on('[data-copy-video]',copy,'Vídeo copiado. Cole na conversa com ⌘V.','Não consegui copiar. Baixe o MP4 e anexe na conversa.');
  box.scrollIntoView({block:'nearest'});
}
window.OrbitaCapCut={create,sharePanel};
})();
