'use strict';
const path=require('node:path'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const files=require('./capcut-assets.cjs'),desktop=require('./capcut-controller.cjs');
const planner=require('./capcut-planner.cjs'),media=require('./capcut-media.cjs');
const motion=require('./hyperframes.cjs'),speech=require('./capcut-transcribe.cjs');
const {bad}=require('./capcut-timeline.cjs');
const direction=require('./capcut-direction.cjs');
const active=new Set(['pending','preparing','analyzing','editing','reviewing','exporting']);
const desktopOps=new Set(['desktop','prepareDesktop','importDesktop','copyVideo']);
const guard=(test,message,status=409)=>{if(!test)throw Object.assign(new Error(message),{status})};
const view=p=>({id:p.id,desktopName:p.desktopName,state:p.state,title:p.title,plan:p.plan,approved:p.approved,progress:p.progress,updatedAt:p.updatedAt});
const isVisual=a=>a.kind==='video'||a.kind==='image';
const now=()=>Date.now();
const reason=e=>e?.status?String(e.message).slice(0,260):'Não foi possível concluir a operação local. Confira os arquivos e o espaço disponível.';
const signature=p=>files.sha(JSON.stringify([p.id,p.revision,p.plan,p.assets,p.voiceName,p.voiceReady,p.reference?.hash]));
function create({directory,db,studio,spokenLines,renderer=media}){
  const memory=require('./capcut-memory.cjs').createMemory(db);
  db.exec('CREATE TABLE IF NOT EXISTS capcut_jobs (owner TEXT, id TEXT PRIMARY KEY, stamp INTEGER, data TEXT NOT NULL);'+
          'CREATE INDEX IF NOT EXISTS capcut_owner ON capcut_jobs(owner,stamp);'+
          'CREATE TABLE IF NOT EXISTS capcut_ops (project TEXT, at INTEGER, data TEXT);');
  const save=db.prepare('INSERT INTO capcut_jobs VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET stamp=excluded.stamp,data=excluded.data WHERE capcut_jobs.owner=excluded.owner');
  const history=db.prepare('INSERT INTO capcut_ops VALUES(?,?,?)');
  const getRow=db.prepare('SELECT data FROM capcut_jobs WHERE owner=? AND id=?');
  const recent=db.prepare('SELECT data FROM capcut_jobs WHERE owner=? ORDER BY stamp DESC LIMIT 150');
  const dirOf=(o,p)=>files.mkdir(directory,'CAPCUT','PROJETOS',files.sha(o).slice(0,20),p.id,'r'+(p.folderRevision||p.revision));
  const list=o=>recent.all(o).map(row=>view(JSON.parse(row.data)));
  const busy=new Map(),queue=[],current=new Map();
  // As confirmações de ações nativas são efêmeras e independentes da
  // aprovação da edição. Nenhum ticket entra no histórico ou no projeto.
  const desktopTickets=new Map();
  function confirmAction(o,b,p,device,verifyMac){
    const issue=b.action==='get',action=issue?b.confirmDesktop:b.action;
    const fields=['action','confirmDesktop','id','revision','hash','desktopName'];
    if(!issue)fields.push('desktopTicket');
    if(action==='copyVideo')fields.push('index');
    if(action==='importDesktop'&&p.importAttempt)fields.push('confirmEmpty');
    guard(desktopOps.has(action)&&action===b.confirmDesktop&&
      Object.keys(b).length===fields.length&&fields.every(k=>Object.hasOwn(b,k)),
      'Confira a operação no projeto antes de confirmar.',403);
    exact(p,b);
    guard(p.approved===true&&p.state==='completed'&&p.results?.length&&
      p.desktopName==='Orbita-'+p.id.slice(0,8).toUpperCase()&&p.desktopName===b.desktopName,
      'Abra uma edição aprovada e confira o nome reservado.');
    const index=action==='copyVideo'?b.index:0;
    guard(Number.isInteger(index)&&index>=0&&p.results[index]?.digests?.video,'Revise a versão do MP4.');
    if(action==='importDesktop')guard(!p.native?.delivered&&b.confirmEmpty===p.importAttempt,
      'Confira a tentativa anterior na timeline do CapCut.');
    const stamp=files.sha(JSON.stringify([o,device,p.id,p.revision,p.hash,p.desktopName,action,index,
      p.results[index].digests,p.importAttempt,p.updatedAt]));
    const at=now();
    for(const [key,t] of desktopTickets)if(t.until<=at)desktopTickets.delete(key);
    if(issue){
      guard(desktopTickets.size<128,'Feche as confirmações antigas e tente novamente.',429);
      const desktopTicket=randomUUID();
      desktopTickets.set(desktopTicket,{stamp,owner:o,verifyMac,until:at+90000});
      return {desktopTicket};
    }
    const ticket=desktopTickets.get(b.desktopTicket);
    desktopTickets.delete(b.desktopTicket);
    guard(ticket?.stamp===stamp&&ticket.verifyMac()===true,'Confirmação vencida ou edição alterada. Confira o projeto de novo.',403);
  }
  let working,closing=false;
  function get(o,id){
    guard(typeof id==='string'&&id.length===36,'Selecione um projeto da lista.',404);
    const row=getRow.get(o,id);
    guard(row,'Projeto não encontrado nesta conta.',404);
    return JSON.parse(row.data);
  }
  function event(o,p,label,state=p.state){
    p.updatedAt=now();p.state=state;
    const entry={at:p.updatedAt,label,state,execution:p.execution,revision:p.revision,hash:p.hash,project:p.id,desktopName:p.desktopName,error:p.error||undefined};
    p.events=[...p.events.slice(-79),entry];
    save.run(o,p.id,p.updatedAt,JSON.stringify(p));history.run(p.id,p.updatedAt,JSON.stringify(entry));
  }
  for(const row of db.prepare("SELECT owner,data FROM capcut_jobs WHERE json_extract(data,'$.state') IN ('pending','preparing','analyzing','editing','reviewing','exporting')").all()){
    const p=JSON.parse(row.data);
    event(row.owner,p,'O serviço reiniciou. Confira a última etapa e autorize a retomada.','paused');
  }
  function revision(o,p,label){
    p.hash=signature(p);
    event(o,p,label,'waiting_permission');
  }
  function draft(o,b,previous){
    const input={previous,message:b.message||'',brand:b.brand,campaign:b.campaign,country:b.country,product:b.product,
      duration:b.duration,variants:b.variants,format:b.format,preset:b.preset,reference:previous?.reference};
    input.preferences=memory.recall(o,planner.context(input));
    const plan=planner.plan(input),msg=planner.norm(input.message),prior=previous?.plan;
    const request=require('./mestre.cjs').videoVoice(input.message);
    const keep=/\b(?:mantenha|conserve|preserve|nao (?:mude|altere|troque)) (?:minha |meu |o |a )?(?:audio|voz|narracao)\b/.test(msg);
    plan.preserve=keep||(!request.dub&&prior?.preserve===true);
    plan.needsVoice=!plan.preserve&&request.allowed&&(request.dub||/^\/adicionar-narracao\b/.test(msg)||!!prior?.needsVoice&&!/sem (?:voz|narracao)|nao .*eleven/.test(msg));
    const noIntro=/\b(?:sem|nao|evite|remova|retire) (?:\w+ ){0,3}(?:vinheta|intro|abertura)\b/.test(msg);
    plan.needsIntro=!noIntro&&(/\b(?:vinheta|abertura|intro) animad[ao]\b/.test(msg)&&!/sem (?:a )?(?:vinheta|abertura|intro)/.test(msg)||!!prior?.needsIntro);plan.noIntro=noIntro||!!prior?.noIntro&&!plan.needsIntro;
    if(/^\/adicionar-legendas\b/.test(msg))plan.captions=true;
    if(plan.preserve)plan.goals.originalAudio=true;
    plan.requestedVoice=/\bmalu\b/.test(msg)?'Malu':prior?.requestedVoice;
    const id=randomUUID(),voiceName=plan.needsVoice?studio.status().name||'':undefined;
    const p={id,desktopName:'Orbita-'+id.slice(0,8).toUpperCase(),title:plan.product||previous?.title||String(input.message).trim().slice(0,86)||'Edição no Mac',
      parent:previous?.id,revision:(previous?.revision||0)+1,createdAt:now(),events:[],results:[],progress:0,approved:false,plan,
      brand:plan.brand,product:plan.product,country:plan.country,campaign:plan.campaign,voiceName,reference:previous?.reference,
      assets:previous?.assets.slice()||[],voiceReady:plan.needsVoice&&!!previous?.voiceReady,voiceDigest:plan.needsVoice?previous?.voiceDigest:undefined};
    return p;
  }
  async function createProject(o,b,prior,incoming=[],verify=()=>{},direct){
    guard(b.message||prior,'Descreva a edição.',400);
    const p=draft(o,b,prior),dir=dirOf(o,p);
    if(direct){
      const prompt=direction.brief(p.plan,b.message);
      if(prompt){
        verify();
        try{direction.apply(p.plan,b.message,await direct(prompt))}
        catch{verify();p.plan.direction='fallback';p.plan.notes.push('O Codex não entregou um roteiro válido. Confira as sugestões locais antes da montagem.')}
        verify();
      }
    }
    if(prior)await files.clone(dir,dirOf(o,prior),p.assets);
    for(const item of incoming){
      const a=await files.attach(dir,{...item,verify});
      add(p,a);
    }
    verify();revision(o,p,prior?'Revisão criada a partir de '+prior.title:'Plano preparado. Confira os materiais.');
    return p;
  }
  function add(p,a){
    if(!isVisual(a)){
      p.assets=p.assets.filter(old=>!(['captions','transcript'].includes(a.kind)?['captions','transcript'].includes(old.kind):old.kind===a.kind));
    }
    guard(!p.assets.some(old=>old.sha256===a.sha256&&a.kind===old.kind),'Este arquivo já está na montagem.');
    guard(!isVisual(a)||p.assets.filter(isVisual).length<20,'Limite de 20 imagens e vídeos por montagem.');
    if(['voice','transcript','captions'].includes(a.kind)){delete p.voiceDigest;p.voiceReady=false}
    p.assets.push(a);
  }
  function exact(p,b){
    guard(p.revision===b.revision&&p.hash===b.hash&&p.hash===signature(p),'O plano mudou. Reabra o projeto antes de aprovar.');
  }
  async function lock(o,p,fn){
    guard(!busy.has(p.id)&&!current.has(p.id),'Uma operação está em andamento neste projeto.');
    const controller=new AbortController(),entry={o,controller};
    busy.set(p.id,entry);
    try{entry.promise=Promise.resolve().then(()=>fn(controller.signal));return await entry.promise}finally{busy.delete(p.id)}
  }
  async function upload(o,req,verify){
    const p=get(o,req.headers['x-orbita-project']);
    guard(p.state==='waiting_permission','Crie uma revisão para alterar os materiais.');
    return lock(o,p,async signal=>{
      let name;
      try{name=decodeURIComponent(req.headers['x-orbita-name']||'')}catch{throw bad('Nome inválido.')}
      const kind=req.headers['x-orbita-kind'],dir=dirOf(o,p);
      const asset=await files.attach(dir,{kind,name,source:req,signal,verify});
      add(p,asset);
      if(kind==='reference'){
        p.reference=await renderer.analyze({dir,file:asset.file,signal});
        const preferences=memory.recall(o,p.plan);
        const revised=planner.plan({previous:p.plan,variants:p.plan.variants.length,message:'',reference:p.reference,preferences});
        p.plan.preset=revised.preset;
        // A referência altera só o estilo. Preserva textos, IDs e escolhas aprovadas.
        p.plan.variants.forEach((v,i)=>{v.preset=revised.variants[i].preset});
      }
      verify();signal.throwIfAborted();p.revision+=1;
      // The source folder stays constant for this snapshot, even after attachments.
      p.folderRevision??=p.revision-1;
      revision(o,p,kind==='reference'?'Referência analisada e ritmo atualizado':'Material conferido · '+name);
      return {project:p};
    });
  }
  async function validate(dir,p,signal){
    for(const a of p.assets){
      signal.throwIfAborted();
      guard(await files.digest(files.local(dir,a.file))===a.sha256,'O conteúdo de um material mudou. Crie nova revisão.');
    }
  }
  async function narrate(o,p,b,verify){
    exact(p,b);
    guard(p.state==='waiting_permission'&&p.plan.needsVoice&&!p.voiceReady&&!p.plan.preserve&&!p.assets.some(a=>a.kind==='voice'),'Confira a opção de narração.');
    guard(!p.narrationUncertain,'Geração anterior sem confirmação. Confira o histórico de Voz antes de criar outra revisão.');
    return lock(o,p,async signal=>{
      const dir=dirOf(o,p),settings=studio.status();
      guard(settings.configured&&settings.name&&settings.name===p.voiceName,'Configure a voz em Conexões e revise o plano.');
      guard(!p.plan.requestedVoice||planner.norm(settings.name).includes(planner.norm(p.plan.requestedVoice)),'Escolha a voz solicitada em Conexões e revise o plano.');
      const words=files.transcript(dir,p.assets);
      const lines=spokenLines(words);
      const authorize=()=>{verify();signal.throwIfAborted();guard(studio.status().voiceId===settings.voiceId,'A voz configurada mudou.')};
      authorize();
      p.narrationUncertain=true;event(o,p,'Voz · narração autorizada uma vez para esta transcrição');
      const voice=await studio.generate({owner:o,script:{lines:[lines],labels:['Edição CapCut']},signal,authorize,
        progress:(i,cached,name)=>{guard(name===settings.name,'Confira a voz em Conexões.');event(o,p,cached?'Voz · áudio em cache':'Voz · gerando narração')}});
      authorize();
      p.voiceDigest=voice.clips[0].digest;p.voiceReady=true;delete p.narrationUncertain;
      revision(o,p,'Voz · faixa pronta para sincronizar');
      return {project:p};
    });
  }
  async function execute(job){
    const {o,p,controller,verify}=job,signal=controller.signal,dir=dirOf(o,p),q=p.plan;
    const check=()=>{signal.throwIfAborted();verify();guard(now()<job.until,'O prazo desta montagem expirou. Confira o projeto e retome.')};
    const step=(label,state)=>{check();event(o,p,label,state)};
    step('Conferindo a integridade dos materiais','preparing');
    await validate(dir,p,signal);
    const visual=p.assets.filter(isVisual),videos=visual.map(a=>a.file);
    const find=kind=>p.assets.find(a=>a.kind===kind)?.file;
    let words=files.transcript(dir,p.assets);
    let voice=q.preserve?undefined:find('voice')||(p.voiceReady?studio.audio(o,p.voiceDigest):undefined);
    if(q.needsVoice&&!voice)throw bad('Anexe a narração ou autorize o agente Voz no plano.');
    const automatic=!words.length&&(q.removePauses||q.captions);
    if(automatic){
      guard(speech.available()&&(typeof voice==='string'||visual.length===1&&visual[0].hasAudio),'Anexe a transcrição JSON com tempos ou um SRT. O reconhecimento local requer Whisper e um modelo instalado.');
      step('Transcrevendo no Mac','analyzing');
      words=await speech.transcribe({dir,file:typeof voice==='string'?voice:videos[0],language:q.language,pace:q.preset.pace,signal});
      step('Whisper · tempos estimados no Mac. Confira as pausas e as legendas.','analyzing');
    }
    if(q.removePauses&&typeof voice==='string')throw bad('A faixa importada já deve estar cortada. Use a voz original para reduzir pausas ou anexe a edição com os tempos finais.');
    if(words.length)step('Vórtex · '+words.length+' marcas de fala conferidas','analyzing');
    if(p.reference)step('Referência vinculada à revisão','analyzing');
    const total=q.formats.length*q.variants.length;
    for(const [index,v] of q.variants.entries())for(const format of q.formats){
      check();
      const existing=p.results.find(r=>r.id===v.id&&r.format===format);
      if(existing){
        for(const [role,file] of Object.entries(existing.files))guard(await files.digest(files.local(dir,file))===existing.digests[role],'Uma exportação anterior mudou. Abra uma nova revisão.');
        continue;
      }
      const key=v.id+'_'+format.replace(':','x');
      let intro=q.noIntro?undefined:find('intro');
      if(q.needsIntro&&!intro){
        step('HyperFrames · preparando abertura','editing');
        const theme=planner.norm([q.brand,q.product,p.title,q.preset.name].join(' '));
        const palette=/ceramic|artesan|decor|barro|linho|casa/.test(theme)?'clay':/natural|plant|erva|horta|jardim/.test(theme)?'forest':/beleza|cosmet/.test(theme)?'rose':'noir';
        const spec=motion.validate({format:format==='4:5'?'1:1':format,palette,scenes:[{title:(q.brand||q.product||v.hook||'Em destaque').slice(0,50),line:q.product!==q.brand?q.product.slice(0,64):'',duration:2}]});
        guard(spec,'Confira o título da abertura.');
        const bytes=await motion.render(spec,[],signal);
        check();
        intro=(await files.attach(dir,{source:bytes,signal,kind:'intro',name:'vinheta.mp4',verify})).file;
      }
      if(!p.inflight){p.inflight={key,id:randomUUID()}}
      guard(p.inflight.key===key,'Confira a última exportação antes de continuar.');
      guard(!fs.existsSync(path.join(dir,'edicao-'+p.inflight.id)),'Foi encontrada uma saída sem confirmação. Confira a pasta antes de criar nova revisão.');
      step('Montando '+(index+1)+' de '+q.variants.length+' · '+format,'editing');
      const reviewNotes=[];
      if(automatic){reviewNotes.push('Whisper · tempos estimados no Mac. Confira as pausas e as legendas.'+(words.estimatedCount?' Palavras com tempo compartilhado: '+words.estimatedCount+'.':''))}
      if(q.goals.music&&!q.noMusic&&!find('music')){reviewNotes.push('Música solicitada sem arquivo. Anexe uma faixa autorizada em uma revisão.')}
      const result=await renderer.render({reviewNotes,variantCount:q.variants.length,id:p.inflight.id,dir,videos,words,format,fps:30,duration:q.duration,mode:q.mode,
        preset:v.preset||q.preset,variant:index+1,music:q.noMusic?undefined:find('music'),voice,voiceWords:typeof voice==='string'?words:undefined,intro,captions:q.captions,sfx:q.goals.sfx,
        cuts:q.removePauses?words.safeCuts:[],hook:v.hook,cta:v.cta,signal,onProgress:(msg,n)=>{
          p.progress=Math.floor((100*p.results.length+Math.min(99,n))/total);
          step(msg,n>=80?'reviewing':n>=60?'exporting':n>10?'editing':'analyzing');
        }});
      const {timeline,...row}=result;
      row.id=v.id;row.format=format;row.digests={};
      const folder=path.dirname(row.files.video);
      const manifest={schema:1,owner:files.sha(o),project:p.id,reserved:p.desktopName,run:p.execution,revision:p.revision,planHash:p.hash,
        sources:p.assets,variant:v,format,review:'pending',exportedAt:now(),files:row.files,voice:p.voiceReady?p.voiceName:find('voice')?'arquivo':'original',
        captions:find('captions')?'SRT':find('transcript')?'JSON':automatic?'Whisper':timeline.captionSource,timeline,quality:row.quality};
      const relative=folder+'/manifest.json';
      await fs.promises.writeFile(path.join(dir,relative),JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
      row.files.manifest=relative;
      for(const [role,file] of Object.entries(row.files))row.digests[role]=await files.digest(files.local(dir,file));
      guard(!p.results.some(item=>item.format===format&&item.digests.video===row.digests.video),'Duas versões ficaram idênticas. Revise o tempo do gancho ou a seleção de cenas.',422);
      delete p.inflight;p.results.push(row);p.progress=Math.floor(100*p.results.length/total);
      event(o,p,'Arquivo verificado · '+format+' · versão '+(index+1));
    }
    check();memory.register(o,p);
    event(o,p,'Exportação local concluída. Revise o vídeo e as faixas.','completed');
  }
  function pump(){
    if(working||closing||!queue.length)return;
    const job=queue.shift(),{o,p}=job;
    working=job;
    job.promise=execute(job).catch(e=>{
      const state=job.stop||((e?.status===401||e?.status===403)?'paused':'failed');
      if(!job.stop)p.error=reason(e);
      event(o,p,job.stop==='cancelled'?'Edição cancelada':job.stop?'Pausa confirmada':p.error,state);
    }).finally(()=>{working=null;current.delete(p.id);pump()});
  }
  function halt(job,state){
    job.stop=state;
    if(job===working){job.controller.abort();return job.promise}
    const i=queue.indexOf(job);
    if(i>=0)queue.splice(i,1);
    current.delete(job.p.id);
    event(job.o,job.p,state==='paused'?'Pausa confirmada':'Edição cancelada',state);
  }
  async function stop(o){
    for(const [key,t] of desktopTickets)if(!o||t.owner===o)desktopTickets.delete(key);
    const entries=[...busy.values()].filter(item=>!o||item.o===o);
    for(const entry of entries)entry.controller.abort();
    await Promise.allSettled([...entries.map(e=>e.promise),...[...current.values()].filter(job=>!o||job.o===o).reverse().map(job=>halt(job,'paused'))]);
  }
  async function handle(o,b,session,verify,{device,signal,verifyMac}={}){
    guard(!closing&&session&&o,'Use o painel local do titular.',403);
    const authenticated=typeof verify==='function';
    verify??=()=>{};verify();
    const op=b.action;
    guard(typeof op==='string','Informe uma ação.',400);
    const web=session==='web';
    const native=web&&(desktopOps.has(op)||op==='get'&&Object.hasOwn(b,'confirmDesktop'));
    guard(!web||!['open','receive'].includes(op),'Use o painel local para abrir a pasta do projeto ou receber uma cópia.',403);
    const desktopRoot=web?(native||op==='list')&&desktop.webRoot(directory):directory;
    const authorized=()=>desktopRoot&&authenticated&&typeof device==='string'&&/^[a-f0-9]{64}$/.test(device)&&verifyMac?.()===true;
    if(native){
      const verifyEditor=verify;
      verify=()=>{
        signal?.throwIfAborted();
        verifyEditor();
        guard(authorized()&&desktopRoot===desktop.webRoot(directory),'Permita Meu Mac em Conexões e confira o navegador conectado.',403);
      };
      verify();
    }
    if(op==='receive'){
      guard(authenticated,'Abra o painel do titular.',403);
      const project=await require('./capcut-transfer.cjs').redeem({directory,db,owner:o,code:b.code,verify,signal});
      return {project};
    }
    if(op==='list'){
      let capabilities;
      if(!web)capabilities=await desktop.probe(directory);
      else if(authorized()){
        const state=await desktop.probe(desktopRoot,{existingOnly:true});
        verify();
        capabilities=authorized()?{web:true,desktopAccess:true,installed:!!state.installed,
          controller:state.controller===true,version:state.version,running:!!state.running,
          accessibility:state.accessibility,capture:state.capture,issue:state.issue}:{web:true,controller:false};
      }else capabilities={web:true,controller:false};
      const collections=require('./capcut-collection.cjs').list({directory,owner:o}).map(k=>({
        title:k.title,hasVoice:!!k.voice,clips:k.media.filter(a=>a.kind==='video').length
      }));
      return {collections,projects:list(o),presets:memory.handle(o,{action:'memoryList'}).presets,capabilities:{...capabilities,transcription:speech.available()}};
    }
    if(op==='emergency'){await stop(o);return {project:get(o,b.id)}}
    if(op==='create')return {project:await createProject(o,b,null,[],verify)};
    if(/^(memory|performance|preset|reference)/.test(op))return memory.handle(o,b);
    const p=get(o,b.id);
    if(native){
      const ticket=confirmAction(o,b,p,device,verifyMac);
      if(ticket)return ticket;
    }
    if(op==='get')return {project:p};
    guard(!busy.has(p.id),'Aguarde o processamento do arquivo.');
    const job=current.get(p.id);
    if(op==='pause'||op==='cancel'){
      if(job)await halt(job,op==='pause'?'paused':'cancelled');
      else if(op==='cancel'&&['paused','waiting_permission'].includes(p.state))event(o,p,'Edição cancelada','cancelled');
      else throw bad('A edição não está em andamento.');
      return {project:get(o,p.id)};
    }
    if(op==='priority'){
      const i=queue.indexOf(job);guard(i>=0,'O projeto já saiu da fila.');
      queue.splice(i,1);queue.unshift(job);event(o,job.p,'Próxima montagem da fila');return {project:job.p};
    }
    guard(!job,'A montagem ainda está em andamento.');
    if(op==='update')return {project:await createProject(o,b,p,[],verify)};
    if(op==='open'||op==='desktop'){verify();await desktop.open(op==='open'?dirOf(o,p):null);verify();return {project:p}}
    exact(p,b);
    if(op==='transfer'){
      guard(session==='web'&&device&&p.state==='completed'&&p.approved,'Aprove a edição no navegador pareado.',403);
      return require('./capcut-transfer.cjs').issue({directory,db,owner:o,device,project:p});
    }
    if(op==='copyVideo'){
      const row=Number.isInteger(b.index)&&p.results[b.index];
      guard(p.state==='completed'&&p.approved&&row?.files?.video&&row.digests?.video,'Escolha uma versão aprovada.');
      return lock(o,p,async signal=>{
        const file=files.local(dirOf(o,p),row.files.video);
        guard(await files.digest(file)===row.digests.video,'O arquivo mudou. Confira a revisão.');
        verify();signal.throwIfAborted();
        await desktop.copyVideo({directory:desktopRoot,file,hash:row.digests.video,verify,signal});
        verify();
        return {copied:true};
      });
    }
    if(op==='narrate')return narrate(o,p,b,verify);
    if(op==='earlier'||op==='later'){
      guard(p.state==='waiting_permission','Crie uma revisão para reordenar os materiais.');
      const visual=p.assets.filter(isVisual);
      const i=visual.findIndex(a=>a.id===b.assetId),j=i+(op==='earlier'?-1:1);
      guard(i>=0&&visual[j],'O material já está no limite da sequência.');
      const left=p.assets.indexOf(visual[i]),right=p.assets.indexOf(visual[j]);
      [p.assets[left],p.assets[right]]=[p.assets[right],p.assets[left]];
      p.folderRevision??=p.revision;p.revision++;
      revision(o,p,'Ordem alterada. Confira os tempos de fala antes de montar.');
    }else if(op==='detach'){
      guard(p.state==='waiting_permission','Crie uma nova revisão para alterar materiais.');
      const item=p.assets.find(a=>a.id===b.assetId);
      guard(item,'Este material não está no projeto.');
      p.assets=p.assets.filter(a=>a!==item);
      if(item.kind==='reference')delete p.reference;
      if(['captions','transcript'].includes(item.kind)){delete p.voiceDigest;p.voiceReady=false}
      revision(o,p,'Material retirado da sequência. A cópia original foi preservada.');
    }else if(op==='approve'||op==='resume'){
      guard(p.state===(op==='approve'?'waiting_permission':'paused'),'Esta autorização já foi utilizada ou expirou.');
      guard(p.assets.some(isVisual),'Adicione um vídeo ou uma imagem.');
      guard(!p.plan.needsVoice||p.assets.some(a=>a.kind==='voice')||p.voiceReady,'Anexe a voz ou autorize a narração antes de montar.');
      guard(!p.plan.removePauses||!p.assets.some(a=>a.kind==='voice'),'A narração importada requer tempos finais. Desative a redução de pausas ou use a voz original.');
      guard(!p.plan.removePauses&&!p.plan.captions||speech.available()||p.assets.some(a=>['transcript','captions'].includes(a.kind)),'Adicione a transcrição JSON ou a legenda SRT antes da montagem.');
      const key=files.sha(JSON.stringify([p.assets.map(a=>[a.sha256,a.kind]),p.plan.formats,p.plan.duration,p.plan.variants.map(({id,...v})=>v),p.plan.goals,p.plan.captions,p.plan.removePauses,p.voiceDigest]));
      guard(![...current.values()].some(j=>j.o===o&&j.key===key),'Já há uma montagem idêntica em andamento.');
      p.execution=randomUUID();p.startedAt=now();delete p.error;
      const entry={o,p,verify,key,controller:new AbortController(),until:now()+2*3600000};
      event(o,p,'Autorizada uma montagem local para esta revisão','pending');
      queue.push(entry);current.set(p.id,entry);
      setImmediate(pump);
    }else if(op==='accept'){
      guard(p.state==='completed'&&!p.approved&&p.results.length>0,'Revise as exportações primeiro.');
      return lock(o,p,async signal=>{
        const dir=dirOf(o,p);
        for(const r of p.results)for(const [role,file] of Object.entries(r.files)){
          guard(await files.digest(files.local(dir,file))===r.digests[role],'A exportação mudou. Revise a edição antes de aprovar.');
          verify();signal.throwIfAborted();
        }
        p.approved=true;event(o,p,'Edição aprovada pelo titular');
        return {project:p};
      });
    }else if(op==='importDesktop'||op==='prepareDesktop'){
      const mount=op==='importDesktop';
      // Uma nova confirmação vale apenas para a última tentativa incompleta.
      // O controlador ainda exige duas leituras de uma timeline vazia antes de enviar.
      const retry=p.importAttempt&&b.confirmEmpty===p.importAttempt&&!p.native?.delivered;
      guard(p.state==='completed'&&p.approved&&p.results.length&&(!mount||((!p.importAttempt||retry)&&p.desktopName===b.desktopName)),
        'Confira a aprovação, a timeline vazia e o nome da edição. Não repita uma importação incerta.');
      return lock(o,p,async stopSignal=>{
        const controller=new AbortController();
        const active=AbortSignal.any([stopSignal,controller.signal,...(signal?[signal]:[])]);
        // Um encerramento da sessão durante o controle remove a permissão
        // temporária que o utilitário nativo confere a cada intervenção.
        const watch=web?setInterval(()=>{try{verify()}catch(e){controller.abort(e)}},200):null;
        try{
          verify();active.throwIfAborted();
          const dir=dirOf(o,p),row=p.results[0];
          const outputDir=web?files.mkdir(desktopRoot,'CAPCUT','PROJETOS',files.sha('web:'+o).slice(0,20),
            p.id,'r'+p.revision):dir;
          const prepared=await require('./capcut-tracks.cjs').prepare({dir,row,project:p.desktopName,signal:active,verify,outputDir});
          verify();active.throwIfAborted();
          p.preparedFolder=path.basename(prepared.directory);
          event(o,p,'Faixas da primeira versão verificadas · '+p.preparedFolder);
          if(!web&&process.platform==='win32'){
            require('./windows-video.cjs').exchange(prepared);
            event(o,p,'Faixas e timeline MLT preparadas para importação manual.');
          }
          if(!mount||(!web&&process.platform==='win32')){
            await desktop.open(prepared.directory);
            verify();
            return {project:p};
          }
          p.native=await desktop.mount({directory:desktopRoot,dir:outputDir,prepared,project:p.desktopName,verify,signal:active,existingOnly:web,before(){
            verify();active.throwIfAborted();
            p.importAttempt=now();event(o,p,'Montagem da primeira versão autorizada na timeline vazia');
          }});
          event(o,p,'Material enviado ao CapCut. Confira ordem, sincronismo e estilo das legendas na timeline.');
        }catch(e){event(o,p,reason(e));throw e}
        finally{clearInterval(watch)}
        return {project:p};
      });
    }else throw bad('Ação de edição indisponível.');
    return {project:p};
  }
  const draftStamp=p=>files.sha(JSON.stringify([p.id,p.hash,p.revision,p.results[0].digests]));
  function draftRequest(o,request,ref){
    const {normalizeTitle}=require('./capcut-route.cjs');
    const named=p=>normalizeTitle(p.title)===request.title||normalizeTitle(p.plan?.product)===request.title;
    let id=ref;
    if(request.title&&(!ref||!named(get(o,ref)))){
      const matched=list(o).filter(p=>p.state==='completed'&&p.approved===true&&named(p));
      guard(matched.length<=1,'Há mais de uma edição aprovada com esse nome. Envie o pedido na conversa do projeto.');
      id=matched[0]?.id;
    }
    guard(id,'Não encontrei essa edição aprovada. Abra o projeto em Projetos CapCut e confira a aprovação.');
    const p=get(o,id);
    guard(p.state==='completed'&&p.approved===true&&p.results?.length,'Aprove a edição no Órbita antes de montar as faixas.');
    exact(p,p);
    const name='Orbita-'+randomUUID().slice(0,8).toUpperCase();
    const complete=!!(request.defaultCreative||request.narrate);
    const narrate=!p.results[0].files.voice&&!!(request.narrate||request.defaultCreative&&studio.status().autoVideo);
    if(narrate){
      guard(p.results[0].files.srt,'A edição não tem legendas de fala para narrar. Aprove uma versão com a fala escrita.');
      guard(!p.results[0].files.original,'Esta edição já tem áudio original. Revise a substituição da voz antes de montar.');
    }
    return {id,name,stamp:draftStamp(p),title:p.title,seconds:p.plan.duration,narrate,complete};
  }
  function editable(o,selection,options){
    return mountDraft(o,selection,options,false);
  }
  // Só a campanha que acabou de conferir sua própria renderização pode
  // montar essa prévia privada. Nenhum parâmetro do painel dá esse acesso.
  async function mountDraft(o,selection,{signal,verify,web,narrate},fresh){
    const native=require('./capcut-draft.cjs');
    const p=get(o,selection.id),root=web?desktop.webRoot(directory):directory;
    guard(root&&(!web||typeof verify==='function'),'Abra o painel autorizado neste Mac.',403);
    function ready(){
      const latest=get(o,p.id);
      exact(latest,p);
      guard(latest.state==='completed'&&(fresh||latest.approved===true)&&latest.results?.length&&draftStamp(latest)===selection.stamp,
        'A aprovação ou a versão mudou. Confira o projeto.');
    }
    ready();
    return lock(o,p,async stopSignal=>{
      const active=AbortSignal.any([signal,stopSignal]);
      const guardAccess=()=>{active.throwIfAborted();verify();active.throwIfAborted()};
      guardAccess();if(web||process.platform!=='win32')native.preflight();
      const dir=dirOf(o,p),row=p.results[0];
      const outputDir=web?files.mkdir(root,'CAPCUT','PROJETOS',files.sha('web:'+o).slice(0,20),p.id,'r'+p.revision):dir;
      if(selection.narrate)guard(typeof narrate==='function','A narração do ElevenLabs não foi autorizada.',403);
      const prepared=await require('./capcut-tracks.cjs').prepare({dir,row,project:p.desktopName,signal:active,verify:guardAccess,outputDir,
        ensureMusic:selection.complete,ensureCaptions:selection.complete,
        narrate:selection.narrate?lines=>{ready();guardAccess();return narrate(lines,active,guardAccess)}:undefined});
      try{
        for(const track of prepared.tracks){
          guardAccess();
          guard(await files.digest(track.file)===track.digest,'Uma faixa mudou durante a preparação.');
        }
        ready();guardAccess();
        if(!web&&process.platform==='win32'){
          require('./windows-video.cjs').exchange(prepared);
          p.preparedFolder=path.basename(prepared.directory);
          event(o,p,'Intercâmbio editável · '+p.preparedFolder);
          await desktop.open(prepared.directory).catch(()=>{});
          return 'Pasta '+p.preparedFolder+' preparada. Importe as cenas, WAV e SRT disponíveis em um projeto novo no CapCut. A timeline MLT é para editores compatíveis. A montagem nativa no CapCut não foi executada.';
        }
        p.lastDraft=native.create({prepared,name:selection.name,dir,row,verify:guardAccess});
      }catch(e){
        // A pasta é exclusiva desta tentativa e ainda não foi registrada.
        await fs.promises.rm(prepared.directory,{force:true,recursive:true}).catch(()=>{});
        throw e;
      }
      const {name,clips,captions,audio,frames}=p.lastDraft;
      const audioNames=prepared.tracks.filter(t=>t.kind==='audio').map(t=>({'Voz.wav':selection.narrate?'voz do ElevenLabs':row.files.voice?'voz':'áudio original','Musica.wav':'música','Efeito.wav':'efeitos'})[path.basename(t.file)]);
      const label=name+' · '+(frames/30).toLocaleString('pt-BR')+' s · '+clips+' cortes · '+captions+' legendas · '+audio+(audio===1?' faixa de áudio':' faixas de áudio')+
        (audio?' ('+audioNames.join(', ')+')':'');
      event(o,p,'Timeline registrada no CapCut · '+label);
      guardAccess();
      try{
        if(await desktop.showDraft(root,name,active,guardAccess))return label+'. Timeline aberta no CapCut.';
      }catch(e){guardAccess();return label+'. Projeto salvo. '+reason(e)}
      return label+'. Projeto salvo. Confira a abertura no CapCut.';
    });
  }
  async function chat(o,{message,ref,explicit,initial,files:items=[],session,signal,checkAccess,direct}){
    guard(session,'A edição de vídeo está disponível pelo painel local no Mac.',403);
    const verify=()=>{
      signal.throwIfAborted();
      if(session==='web')guard(checkAccess?.()===true,'A conexão deste navegador expirou.',403);
    };
    verify();
    const msg=planner.norm(message),action=msg.match(/^\/([\w-]+)/)?.[1];
    const prior=ref?get(o,ref):null;
    if(action==='aprender'||/^capcut[, ]+(?:lembre|memorize) (?:que )?/.test(msg)){
      const note=message.trim().replace(/^(?:\/aprender\b|capcut[, ]+(?:lembre|memorize) (?:que )?)\s*/i,'');
      guard(note&&note.length<=1200,'Escreva uma preferência de edição com até 1.200 caracteres.',400);
      const scope=prior?.brand?'brand':'global';
      const settings={};
      if(/\b(?:sem legendas|nao (?:use|adicione) legendas)\b/.test(msg))settings.captions=false;
      else if(/\blegendas dinamicas\b/.test(msg)){settings.captions=true;settings.captionStyle='dynamic'}
      if(/\britmo (?:suave|lento|natural)\b/.test(msg))settings.pace='soft';
      else if(/\britmo (?:rapido|acelerado)\b/.test(msg))settings.pace='fast';
      memory.handle(o,{action:'memorySave',scope,note,settings,brand:prior?.brand,projectId:prior?.id});
      return {text:'Preferência salva '+(scope==='brand'?'para '+prior.brand:'para esta conta')+'. Confira em Memória.'};
    }
    const resume=prior&&(explicit||action||/\b(?:esta|essa|nesse|neste|ultima|anterior|esse|dessa|desse|deste|mesm[ao]|troque|ajuste|refaca|mude|edite novamente|variacoes|versoes|apenas|somente|encurte|reduza|trocar|exporte|mantenha|preserve)\b/.test(msg))&&!/\b(?:novo projeto|outro video|nova edicao|do zero)\b/.test(msg);
    if(action==='listar-projetos'||/^(?:capcut[ ,]*)?(?:liste|mostre|quais sao) (?:meus |os )?projetos\b/.test(msg)){
      const all=list(o);
      return {text:all.length?all.slice(0,10).map(p=>'• '+p.title+' · '+p.desktopName).join('\n'):'Nenhuma edição local nesta conta.'};
    }
    const status=action==='status'||action==='abrir-projeto'||action==='revisar'||/^(?:abra a ultima edicao|qual o status|status|mostre a edicao)[.? ]*$/.test(msg);
    const control=({__proto__:null,pausar:'pause',cancelar:'cancel',continuar:'resume'})[action]||(/^(?:pause|pausar)(?: a edicao)?[. ]*$/.test(msg)?'pause':/^(?:cancele|cancelar)(?: a edicao)?[. ]*$/.test(msg)?'cancel':null);
    if(status||control){
      guard(prior,'Abra o projeto desejado em Projetos CapCut e clique em Editar no chat.');
      const p=control&&control!=='resume'?(await handle(o,{id:prior.id,action:control},session,verify)).project:prior;
      return {project:view(p),text:control==='resume'?'Use Continuar no projeto para autorizar esta revisão.':p.events.at(-1).label};
    }
    const incoming=[];
    for(const f of items){
      if(f.type==='image'&&/^data:image\/(?:png|jpeg);base64,/.test(f.src))incoming.push({kind:'image',name:f.src.startsWith('data:image/png')?'foto.png':'foto.jpg',source:Buffer.from(f.src.split(',')[1],'base64')});
      else if(f.type==='text'&&/\.(json|srt)$/i.test(f.name))incoming.push({kind:/\.json$/i.test(f.name)?'transcript':'captions',name:f.name,source:Buffer.from(f.text)});
    }
    if(!prior&&initial&&/\b(?:essa edicao|ultima edicao|anterior|nesse video|desse video|esta edicao)\b/.test(msg)){
      if(initial.words&&!incoming.some(a=>['transcript','captions'].includes(a.kind)))incoming.push({kind:'transcript',name:'tempos-vortex.json',source:Buffer.from(JSON.stringify(initial.words))});
      if(initial.video)incoming.push({kind:'video',name:'hyperframes.mp4',source:Buffer.from(initial.video)});
    }
    const project=await createProject(o,{message},resume?prior:null,incoming,verify,direct);
    if(!prior&&initial?.voiceDigest&&project.plan.needsVoice&&incoming.some(i=>i.name==='tempos-vortex.json')){
      project.voiceDigest=initial.voiceDigest;project.voiceReady=true;revision(o,project,'Voz · áudio da edição anterior recuperado');
    }
    const parts=[project.assets.some(isVisual)?'Confira o plano e aprove a montagem local.':'Abra o projeto e adicione o vídeo ou as imagens.'];
    if(project.plan.direction==='codex')parts.unshift('O Codex preparou a direção criativa. Confira os textos no plano.');
    if(project.plan.direction==='fallback')parts.unshift('Usei o plano local porque não consegui validar o roteiro do Codex.');
    if(project.plan.needsVoice&&!project.voiceReady)parts.push('Para a voz, use um arquivo ou autorize o ElevenLabs no projeto.');
    if((project.plan.captions||project.plan.removePauses)&&!project.assets.some(a=>['captions','transcript'].includes(a.kind))&&!speech.available())parts.push('Anexe também um SRT ou JSON com os tempos das falas.');
    if(project.plan.goals.music&&!project.assets.some(a=>a.kind==='music'))parts.push('Inclua a música autorizada.');
    if(project.plan.needsIntro)parts.push('O HyperFrames preparará a abertura na montagem.');
    return {project:view(project),text:parts.join(' ')};
  }
  // Acesso interno da Mesa, sempre com proprietário e sem caminhos vindos do chat.
  function materials(o,id){
    const p=get(o,id),dir=dirOf(o,p);
    return {title:p.product||p.title,media:p.assets.filter(isVisual).map((a,i)=>({
      id:'material'+(i+1),kind:a.kind,label:a.name,file:files.local(dir,a.file),sha256:a.sha256,
      start:0,duration:a.duration,style:a.kind==='image'?'fit':'cover'
    }))};
  }
  async function priorScript(o,id,title){
    const p=get(o,id),row=p.results?.[0];
    guard(p.state==='completed'&&p.title===title&&row?.files?.voice&&row.files.timeline,
      'Escolha uma prévia narrada do mesmo produto.');
    const file=files.local(dirOf(o,p),row.files.timeline);
    guard(await files.digest(file)===row.digests.timeline,'A edição anterior mudou. Confira a prévia.');
    const text=JSON.parse(fs.readFileSync(file,'utf8')).cues.map(c=>c.text).join(' ').replace(/\s+/g,' ').trim();
    guard(text&&text.length<=1100,'Não foi possível recuperar a locução completa.');
    return text;
  }
  async function campaign(o,{session,verify,signal,title,duration,music,captions,voice,dynamic=false,inputs,onChange,proof,verifyDesktop}){
    const message='CapCut, nova edição local de '+duration+' segundos, vertical 9:16. Use os planos na ordem. '+
      (voice?'Narração em arquivo. ':'')+(music?'Música discreta. ':'Sem música. ')+
      (captions?dynamic?'Legendas dinâmicas com os tempos anexados. ':'Legendas com os tempos anexados. ':'Sem legendas. ')+
      'Preserve as pausas. Sem gancho. Sem CTA. Sem vinheta. Sem ElevenLabs. Não publique.';
    const incoming=inputs.map(({kind,name,file})=>({kind,name,signal,
      get source(){return fs.createReadStream(file,{flags:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW})}}));
    // Cada execução cria uma prévia separada. Abrir a cópia não aprova a peça.
    verify();
    const project=await createProject(o,{message,product:title,duration,preset:'Resposta Direta',format:'9:16',variants:1},null,incoming,verify);
    const q=project.plan;
    guard(!q.needsVoice&&!q.preserve&&!q.removePauses&&!q.showCTA&&!q.showHook&&!q.needsIntro&&
      !!q.captions===captions&&q.variants.length===1&&q.duration===duration&&q.formats.join()==='9:16',
      'O plano mudou. Confira as opções de montagem antes de continuar.');
    const {id,revision,hash}=project;
    let p=project;
    try{
      await handle(o,{action:'approve',id,revision,hash},session,verify);
      let last;
      for(;;){
        verify();p=get(o,id);
        const stamp=p.state+':'+p.events.length;
        if(stamp!==last){onChange(view(p),p.events.at(-1).label);last=stamp}
        if(!active.has(p.state))break;
        await require('node:timers/promises').setTimeout(400,null,{signal});
      }
      guard(p.state==='completed'&&p.results.length===1,p.error||'A montagem foi interrompida. Confira o projeto no painel.');
      const dir=dirOf(o,p),row=p.results[0];
      for(const [role,name] of Object.entries(row.files)){
        verify();guard(await files.digest(files.local(dir,name))===row.digests[role],'A saída mudou durante a conferência.');
      }
      exact(p,project);
      const stamp=draftStamp(p);
      const checked=await proof({project:view(p),row,timeline:JSON.parse(fs.readFileSync(files.local(dir,row.files.timeline),'utf8')),
        video:files.local(dir,row.files.video)});
      if(!verifyDesktop)return checked;
      verify();signal.throwIfAborted();
      const selection={id,stamp,name:'Orbita-'+randomUUID().slice(0,8).toUpperCase()};
      let timelineLabel;
      try{
        verifyDesktop();
        onChange(view(p),'Montando as faixas editáveis e abrindo o CapCut');
        timelineLabel=await mountDraft(o,selection,{signal,verify:verifyDesktop,web:session==='web'},true);
      }catch(e){
        verify();signal.throwIfAborted();
        timelineLabel='Prévia salva no Órbita. Não consegui concluir a montagem no CapCut. '+reason(e);
      }
      return {...checked,timelineLabel};
    }catch(e){
      const job=current.get(id);
      if(job)await Promise.resolve(halt(job,'cancelled')).catch(()=>{});
      throw e;
    }
  }
  return {materials,priorScript,campaign,handle,get,view,chat,upload,stop,draftRequest,editable,async close(){closing=true;await stop()},
    download(o,b,res,verify){const p=get(o,b.id);return files.download(dirOf(o,p),p,b.file,res,verify)}};
}
module.exports={create};
