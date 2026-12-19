'use strict';
// The planner has no OS tools. Only the local owner's session can approve an
// immutable plan. Neither the browser nor an agent can supply actions to run.
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {createFiles}=require('./mac-files.cjs');
const {createApps,webURL}=require('./mac-apps.cjs');
const planner=require('./mac-plan.cjs');
const fileTypes=new Set(['mkdir','list','find','copy','move','write','saveImage']);
const error=(message,status=400)=>Object.assign(new Error(message),{status,code:'ORBITA_MAC'});
const readable=e=>e?.code==='ORBITA_MAC'?e.message:'Não consegui realizar esta etapa. Confira as permissões do Mac.';
const ttl=10*60*1000;
const agent='Meu Mac';
const isShortcut=message=>!!planner.routine(message);
// The companion rechecks the browser's authorization synchronously. Avoid
// returning its internal exceptions or results after a lost authorization.
function verifyAccess(job){
  if(!job.verifyMac)return;
  let accepted;
  try{accepted=job.verifyMac()}catch{accepted=false}
  if(accepted!==true&&accepted!==undefined)
    throw error('O acesso ao Mac expirou. Confira o que já foi executado antes de repetir o pedido.',403);
}
function isRequest(input) {
  return input.agent===agent||/^(?:\/mac\b|@mac\b)/i.test(input.message)||
    (['Automático','Mestre',undefined,''].includes(input.agent)&&planner.detect(input.message));
}
async function nativeChooser(signal) {
  const script='try\nreturn POSIX path of (choose folder with prompt "Escolha a pasta que o Órbita poderá usar nesta sessão")\non error number -128\nreturn ""\nend try';
  try{
    const {stdout}=await promisify(execFile)('/usr/bin/osascript',['-e',script],
      {timeout:90000,signal,maxBuffer:8192,env:{PATH:'/usr/bin:/bin',HOME:os.homedir()}});
    return stdout.replace(/\n$/,'');
  }catch{throw error('Não consegui abrir a janela de escolha de pasta. Tente novamente no Mac.')}
}
function createMac({persist,asset,log,home=os.homedir(),chooser=nativeChooser,apps=createApps,now=Date.now}){
  const pending=new Map(),folders=new Map(),dialogs=new Map();
  const folderInfo=session=>({folder:folders.get(session)?.label||null});
  function discard(item,reason){
    clearTimeout(item.timer);
    pending.delete(item.run.id);
    const r=item.run;
    r.mac.state=r.state='cancelled';r.mac.notice=reason;
    for(const step of r.mac.steps)step.state='skipped';
    delete r.mac.ticket;
    r.tasks.at(-1).state='skipped';
    r.finishedAt=now();r.rev++;
    r.events.push({agent,at:r.finishedAt,label:reason});persist(r);
    return r;
  }
  function clear(owner,chat,session){
    for(const p of pending.values())if(p.owner===owner&&(!chat||p.run.chat===chat)&&(session===undefined||p.session===session))
      discard(p,'Pedido encerrado sem executar.'); 
  }
  function revokeSession(session){
    if(!session)return;
    for(const item of pending.values())if(item.session===session)
      discard(item,'Acesso ao Mac encerrado. Nenhuma ação foi iniciada.');
    folders.delete(session);
    dialogs.get(session)?.controller.abort();
  }
  function stop(owner){
    clear(owner);
    for(const [session,info] of folders)if(info.owner===owner)folders.delete(session);
    for(const info of dialogs.values())if(info.owner===owner)info.controller.abort();
  }
  function close(){
    for(const item of pending.values())discard(item,'A prévia expirou ao fechar o Órbita. Nenhuma ação foi iniciada.');
    for(const d of dialogs.values())d.controller.abort();
    folders.clear();
  }
  async function folder(owner,session,mode){
    if(!session)throw error('Abra o Órbita pelo iniciador neste Mac.',403);
    if(mode==='status')return folderInfo(session);
    if(dialogs.has(session))throw error('Conclua a seleção no Finder antes de continuar.',409);
    if(mode==='clear'){folders.delete(session);clear(owner,null,session);return folderInfo(session)}
    if(mode!=='choose')throw error('Use o seletor de pastas deste Mac.');
    const controller=new AbortController();
    dialogs.set(session,{controller,owner});
    try {
      const target=await chooser(controller.signal);
      if(!target||controller.signal.aborted)return folderInfo(session);
      const folder=path.resolve(target);
      const rel=path.relative(home,folder);
      if(!rel||rel.startsWith('..')||path.isAbsolute(rel)||rel.split('/').some(s=>s.startsWith('.')||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s))||
        /^(?:Library|Applications|Public)(\/|$)/i.test(rel)||!fs.lstatSync(folder).isDirectory())throw error('Escolha uma pasta pessoal, como uma pasta de projeto em Documentos.');
      createFiles({home,folder}).resolve('Pasta');
      const stat=fs.lstatSync(folder);
      clear(owner,null,session);
      folders.set(session,{owner,folder,label:'~/'+rel,dev:stat.dev,ino:stat.ino});
      return folderInfo(session);
    }catch(e){throw error(readable(e))}finally{dialogs.delete(session)}
  }
  function verifyFolder(session,selection){
    if(!selection)return;
    const stat=fs.lstatSync(selection.folder,{throwIfNoEntry:false});
    if(selection!==folders.get(session)||!stat?.isDirectory()||stat.dev!==selection.dev||stat.ino!==selection.ino)
      throw error('A pasta selecionada mudou. Selecione a pasta novamente.');
  }
  async function plan({job,prior,inputs,bridge,options,session,delivery}){
    const {run:r,owner}=job;
    if(!session)throw error('Abra o Órbita pelo iniciador neste Mac.',403);
    verifyAccess(job);
    const selection=folders.get(session);
    const signal=options.signal;
    r.tasks[0].state='done';r.tasks[0].finishedAt=now();
    const message=delivery?.instruction||r.message;
    const t={agent,command:message,state:'running',startedAt:now(),text:'',images:[]};
    r.tasks.push(t);
    r.mac={state:'planning',steps:[]};
    log(job,'Mestre','Enviou para Meu Mac');
    log(job,agent,'Preparando a prévia');
    const previous=prior.filter(x=>x.mac?.state==='done').flatMap(x=>x.mac.steps)
      .filter(s=>!s.nativeShortcut&&s.title.includes('/')&&!s.title.includes('https://')).map(s=>s.title).slice(-8);
    const history=prior.flatMap(x=>x.tasks.filter(t=>t.state==='done'&&t.agent!==agent&&
      (x.state==='done'||x.mac&&['Copy','Design'].includes(t.agent))));
    const lastImage=delivery?delivery.image:history.flatMap(t=>t.images).at(-1);
    const lastText=delivery?delivery.text:history.filter(t=>t.text?.trim()).at(-1)?.text;
    if(!delivery&&inputs.files.length>1)throw error('Para salvar um anexo no Mac, envie um arquivo por vez.');
    const file=delivery?null:inputs.files[0];
    const source=file?.type==='text'?file.text:!file&&lastText;
    const hasImage=file?file.type==='image':!!lastImage;
    const shortcut=delivery?null:planner.shortcut(message,!!selection);
    const saveType=delivery&&(delivery.image?'saveImage':'saveText');
    let actions=shortcut;
    if(actions){
      if(file)throw error('Envie o comando rápido sem anexos ou descreva o que quer salvar.');
      log(job,agent,'Comando local · sem consulta ao modelo');
    }else{
      const prompt=planner.prompt(message,{delivery:saveType,hasFolder:!!selection,previous,hasImage,previousText:!!source,attachmentType:file?.type});
      const response=await bridge.run({...options,prompt,images:[],search:false,generateImage:false,onEvent:()=>{}});
      signal.throwIfAborted();
      verifyAccess(job);
      actions=planner.parse(response.text);
      t.model=response.model;t.effort=response.effort;
    }
    if(typeof actions==='string'){
      t.text=actions;t.state='done';t.finishedAt=now();r.state='done';r.mac.state='question';
      log(job,agent,'Nenhuma ação iniciada');return;
    }
    if(actions.some(a=>a.type==='openFile')&&!/\b(?:abra|abre|abrir|exiba|visualize|reproduza|toque)\b/i.test(message))
      throw error('Para abrir um arquivo, peça a abertura no chat.');
    if(delivery){
      const saves=actions.filter(a=>a.type===saveType),dest=saves[0]?.path;
      const valid=saves.length===1&&actions.every((a,i)=>{
        if(a===saves[0])return true;
        if(a.type==='mkdir')return dest.startsWith(a.path+'/')&&i<actions.indexOf(saves[0]);
        if(i<actions.indexOf(saves[0]))return false;
        if(a.type==='openFile')return a.path===dest;
        if(a.type==='list')return a.path===path.posix.dirname(dest);
        return a.type==='reveal'&&(a.path===dest||a.path===path.posix.dirname(dest));
      });
      if(!valid)throw error('A entrega está no chat. Peça para salvar em uma pasta com o nome e o formato do arquivo.');
    }
    const files=createFiles({home,folder:selection?.folder});
    const driver=apps({resolve:files.resolve,signal,verify:()=>verifyAccess(job)});
    const native=shortcut?.[0]?.type==='shortcutRun'||shortcut?.[0]?.type==='shortcutList';
    if(native&&shortcut[0].type==='shortcutRun'){
      actions=[await driver.resolveShortcut(shortcut[0].name)];
      signal.throwIfAborted();
      verifyAccess(job);
    }
    const steps=[],savedNames=new Map();
    const urls=new Set();
    // Only the local matcher can select a named site. Model-generated URLs
    // still need to appear verbatim in the current request.
    for(const step of shortcut||[])if(step.type==='web')urls.add(webURL(step.url));
    for(const part of r.message.match(/https:\/\/[^\s<>"'“”‘’]+/gi)||[]){
      for(const raw of [part,part.replace(/[.,;:!?\])]+$/,'')])try{urls.add(webURL(raw))}catch{}
    }
    const ops=actions.map(raw=>{
      let action={...raw};
      let imageId,buffer;
      if(action.type==='web'&&!urls.has(webURL(action.url)))throw error('Para abrir um site, inclua o endereço HTTPS completo no seu pedido.');
      if(['reveal','openFile','copy','move'].includes(action.type)&&savedNames.has(action.path)){
        action.path=savedNames.get(action.path);
        if(action.to){
          action.to=action.to.replace(/\.(?:png|jpe?g|webp)$/i,path.extname(action.path));
          savedNames.set(raw.to,action.to);
        }
      }
      if(action.type==='saveText'){
        if(!source)throw error('Ainda não há texto para salvar nesta conversa. Gere um texto ou anexe um arquivo.');
        action={type:'write',path:action.path,text:source};
      }
      if(action.type==='saveImage'){
        if(!hasImage)throw error('Ainda não há uma imagem nesta conversa. Peça uma ao Design ou anexe uma foto.');
        const uri=file?file.src:asset(owner,lastImage);
        const m=uri.match(/^data:image\/(jpeg|png|webp);base64,/);
        if(!m)throw error('Escolha uma imagem PNG, JPEG ou WebP.');
        const ext=m[1]==='jpeg'?'jpg':m[1];
        action.path=action.path.replace(/\.(?:png|jpe?g|webp)$/i,'.'+ext);
        if(!action.path.toLowerCase().endsWith('.'+ext))throw error('Confira a extensão do arquivo de imagem.');
        savedNames.set(raw.path,action.path);
        buffer=Buffer.from(uri.slice(m[0].length),'base64');
        imageId=file?null:lastImage;
      }
      const title=(fileTypes.has(action.type)?files:driver).describe(action);
      steps.push({title,state:'queued',...(native?{nativeShortcut:true}:{}),...(action.type==='write'?{preview:action.text}:{}),
        ...(imageId?{imageId}:{}),...(buffer&&file?{source:file.name}:{})});
      return {action,buffer};
    });
    if(!ops.length||ops.length>8)throw error('Divida o pedido em até oito ações por vez.');
    if(folders.get(session)!==selection||dialogs.has(session))throw error('A seleção de pasta mudou. Envie novamente o pedido.');
    verifyAccess(job);
    review(job,{session,selection,files,ops,steps});
  }
  // Esta operação é construída internamente. Não faz parte da lista de
  // comandos do modelo nem aceita caminhos ou opções do navegador.
  function reviewTimeline(job,title,mount){
    if(!job.macSession)throw error('Ative Meu Mac neste navegador.',403);
    verifyAccess(job);
    job.run.tasks.push({agent,command:'Montar timeline no CapCut',state:'queued',text:'',images:[]});
    review(job,{session:job.macSession,steps:[{title,state:'queued'}],ops:[{mount}]});
  }
  function review(job,{session,selection,files,ops,steps}){
    const {owner,run:r}=job,t=r.tasks.at(-1);
    const ticket=randomUUID(),expires=now()+ttl;
    const item={owner,session,selection,files,ops,ticket,expires,run:r};
    r.mac={state:'review',ticket,expires,steps,folder:selection?.label};
    r.state='review';t.state='queued';
    pending.set(r.id,item);
    item.timer=setTimeout(()=>{if(pending.get(r.id)===item)discard(item,'A prévia expirou. Nenhuma ação foi iniciada.')},ttl);
    item.timer.unref?.();
    log(job,agent,'Aguardando sua confirmação');
  }
  function claim(owner,session,b,cancel){
    const p=pending.get(b.id);
    if(!session||!p||p.session!==session||p.owner!==owner||p.ticket!==b.ticket||p.run.state!=='review')
      throw error('Esta prévia não está mais disponível nesta sessão. Reabra a conversa e confira o resultado.',409);
    if(Object.keys(b).some(k=>!['ticket','id'].includes(k)))throw error('Confirme a prévia original sem alterar os passos.');
    if(cancel)return discard(p,'Cancelado antes de começar.');
    if(now()>=p.expires){discard(p,'A prévia expirou. Nenhuma ação foi iniciada.');throw error('A prévia expirou. Envie o pedido novamente.',409)}
    pending.delete(b.id);clearTimeout(p.timer);delete p.run.mac.ticket;
    return p;
  }
  async function execute(job,p){
    const {run:r,controller}=job,signal=controller.signal,t=r.tasks.at(-1);
    let completed=0;
    const timer=setTimeout(()=>controller.abort(error('Tempo esgotado. Confira o resultado antes de tentar de novo.')),90000);
    try{
      const driver=p.files&&apps({resolve:p.files.resolve,signal,verify:()=>verifyAccess(job)});
      for(const [i,{action,buffer,mount}] of p.ops.entries()){
        signal.throwIfAborted();verifyAccess(job);verifyFolder(p.session,p.selection);
        const step=r.mac.steps[i];step.state='running';
        log(job,agent,'Executando etapa '+(i+1)+' de '+p.ops.length,step.title);
        verifyAccess(job);
        const result=mount?await mount({signal,verify:()=>verifyAccess(job)}):buffer?p.files.saveImage(action.path,buffer):
          fileTypes.has(action.type)?p.files.execute(action):await driver.execute(action);
        verifyAccess(job);
        signal.throwIfAborted();
        step.result=String(result).slice(0,12000);
        step.state='done';completed++;
        log(job,agent,'Etapa '+(i+1)+' concluída');
        if(i+1<p.ops.length)await new Promise(done=>setImmediate(done));
      }
      t.state=r.mac.state=r.state='done';
      log(job,agent,'Ações concluídas no Mac');
    }catch(e){
      const cancelled=signal.aborted&&!signal.reason?.status;
      r.mac.state=r.state=cancelled?'cancelled':'failed';t.state=r.state;
      for(const step of r.mac.steps){
        if(step.state==='running')step.state='failed';
        if(step.state==='queued')step.state='skipped';
      }
      const detail=p.ops[0]?.mount&&e.code==='ORBITA_CAPCUT_MEDIA'?e.message:readable(e);
      r.mac.notice=(cancelled?'Execução interrompida.':detail)+
        (completed?' As etapas já concluídas foram mantidas.':'');
      log(job,agent,cancelled?'Interrompido':'Execução interrompida',r.mac.notice);
    }finally{
      clearTimeout(timer);r.finishedAt=t.finishedAt=now();
      r.rev++;persist(r);
    }
  }
  return {folder,plan,reviewTimeline,claim,execute,clear,stop,revokeSession,close};
}
module.exports={createMac,isRequest,isShortcut,agent,splitExport:planner.splitExport};
