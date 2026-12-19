'use strict';
// The CLI stores its .env outside both the published site and the Mac bundle.
// The paired web desk can read the selected voice under a device grant. Its cache is isolated.
const fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {parseEnv}=require('node:util');
const {createClient,chooseVoice,MODEL}=require('./voz.cjs');
const problem=(message,status=400)=>Object.assign(new Error(message),{status});
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
// Delimite a fala antes de procurar dois-pontos ou quebras de linha.
// Um complemento após as aspas nunca faz parte do áudio nem autoriza gastos.
function quotedSpeech(message){
  const at=message.search(/["“«‘]|(?<!\p{L})'/u);
  if(at<0)return;
  const head=message.slice(0,at),prefix=fold(head).replace(/[^a-z0-9]+/g,' ').trim();
  // Em “Narre: Ela disse ‘oi’.” a citação é parte da fala completa.
  if(/(?:^|[^\d]):(?!\/\/)\s*\S|\n\s*\S/.test(head))return;
  const error=()=>{throw problem('Para gerar a voz, use um pedido direto, como “Narre este texto” e uma única fala entre aspas.')};
  const command=prefix.replace(/^(?:(?:mestre|voz|eleven ?labs|agente de voz|agora|por favor|me|eu|voce|quero que) )+/,'');
  if(!/^(?:narr[ae]r?|leia|ler|fale|transforme|converta|gere|gerar|grave|crie|faca|faz|quero|preciso|use|adicione)\b/.test(command)||
     !/\b(?:narr[ae]r?|narracao|locucao|audio|voz|mp3|leia|ler|fale)\b/.test(command)||
     /[?]/.test(head)||/\b(?:nao|sem|quanto|como|explique|exemplo|teste se|seria possivel|se puder|so o texto)\b/.test(prefix))error();
  const quote=message[at],end=message.indexOf(({'"':'"','“':'”','«':'»','‘':'’',"'":"'"})[quote],at+1);
  if(end<0)error();
  const suffix=fold(message.slice(end+1)).trim();
  if(!/^[,.!]?\s*(?:(?:com|usando|pelo|no|via) (?:o )?eleven ?labs|em (?:mp3|audio|voz alta))?(?:,?\s*por favor)?[.!]?$/u.test(suffix))error();
  const text=message.slice(at+1,end).trim();
  if(!/[\p{L}\p{N}]/u.test(text))error();
  return text;
}
function source(message,files,previous){
  const quoted=quotedSpeech(message);
  const body=message.match(/^[^:\n]{1,180}(?:(?<!\d):(?!\/\/)\s*|\n+)([\s\S]+)$/);
  const text=(quoted||body?.[1]||'').trim();
  if(text)return {lines:[[text]],labels:['Narração']};
  if(/https?:\/\//i.test(message))throw problem('Remova links e credenciais do texto da narração.');
  const ref=fold(message);
  if(/\b(vsl[s]?|quiz|perfis|perfil|apresentacao|resultado[s]?|video[s]?)\b/.test(ref)){
    if(!previous?.quiz?.vsl)throw problem('Crie uma VSL nesta conversa antes de pedir a narração por perfil.');
    const q=previous.quiz;
    return {previous,lines:q.vsl.paths.map(lines=>lines.map(s=>s.replace(/\{\{?\s*(?:nome|name)\s*\}?\}/gi,'você'))),labels:q.profiles.map(p=>p.name)};
  }
  if(files.length===1&&files[0].type==='text'&&/\.(txt|md)$/i.test(files[0].name))
    return {lines:[[files[0].text.trim()]],labels:['Narração']};
  throw problem('Para narrar, escreva “Narre este texto” seguido da fala entre aspas ou após dois-pontos, anexe um .txt ou peça “Narre a VSL anterior”.');
}
function createStudio({directory,db,client=createClient}){
  const dir=path.join(directory,'Voz');
  const file=path.join(dir,'.env'),prefs=path.join(dir,'preferencias.json');
  db.exec('CREATE TABLE IF NOT EXISTS narrations(owner TEXT, digest TEXT, audio BLOB NOT NULL, meta TEXT NOT NULL, PRIMARY KEY(owner,digest))');
  function read(name){
    try{
      const fd=fs.openSync(name,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
      try{
        const stat=fs.fstatSync(fd);
        if(!stat.isFile()||stat.size>16384||stat.nlink!==1||(process.platform==='win32'?fs.lstatSync(name).isSymbolicLink():(stat.mode&0o077)||stat.uid!==process.getuid()))throw Error();
        const raw=fs.readFileSync(fd,'utf8');
        return process.platform==='win32'&&name===file?require('./windows-local.cjs').protect(raw,true,name):raw;
      }finally{fs.closeSync(fd)}
    }catch(e){if(e.code==='ENOENT')return '';throw problem('Verifique as permissões da configuração de voz neste Mac.',500)}
  }
  function write(name,data){
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const tmp=name+'.'+randomUUID();
    try{
      fs.writeFileSync(tmp,process.platform==='win32'&&name===file?require('./windows-local.cjs').protect(data):data,{mode:0o600,flag:'wx'});
      fs.renameSync(tmp,name);
    }catch{throw problem('Não foi possível salvar a configuração de voz neste Mac.',500)}
    finally{fs.rmSync(tmp,{force:true})}
  }
  const key=()=>parseEnv(read(file)).ELEVENLABS_API_KEY||'';
  const settings=()=>JSON.parse(read(prefs)||'{}');
  function status(){
    const conf=settings();
    return {configured:!!key(),auto:conf.auto!==false,autoVideo:conf.autoVideo??(conf.auto!==false),
      voiceId:conf.voiceId||'',name:conf.name||'',model:MODEL};
  }
  function connect(value=key()){
    if(!value)throw problem('Abra Conexões e configure o ElevenLabs para gerar áudio neste Mac.',409);
    return client({key:value});
  }
  function pick(list,id){
    const result=list.find(v=>v.id===(id||chooseVoice(list)));
    if(!result)throw problem('Escolha uma voz disponível em Conexões → ElevenLabs.');
    return result;
  }
  let revision=randomUUID();
  async function configure(b){
    if(b.mode==='status')return {...status(),revision};
    const version=revision;
    const current=()=>{if(b.revision!==revision||version!==revision)throw problem('A voz mudou em outra janela. Abra as conexões novamente.',409)};
    current();
    if(b.mode==='disconnect'){
      fs.rmSync(file,{force:true});fs.rmSync(prefs,{force:true});revision=randomUUID();
      return {...status(),revision};
    }
    if(!['voices','save'].includes(b.mode))throw problem('Escolha uma ação de voz.');
    const supplied=typeof b.key==='string'?b.key.trim():'';
    if(supplied&&!/^[a-zA-Z0-9_-]{16,512}$/.test(supplied))throw problem('Confira a chave do ElevenLabs.');
    const list=await connect(supplied||key()).voices();
    current();
    const voices=list.map(({id,name,language})=>({id,name,language}));
    if(b.mode==='voices')return {voices,preferred:chooseVoice(list)};
    if(typeof b.auto!=='boolean'||(b.autoVideo!==undefined&&typeof b.autoVideo!=='boolean')||
       typeof b.voiceId!=='string')throw problem('Confira as preferências de voz.');
    const selected=pick(list,b.voiceId);
    if(supplied)write(file,'ELEVENLABS_API_KEY='+supplied+'\n');
    write(prefs,JSON.stringify({name:selected.name,voiceId:selected.id,auto:b.auto,autoVideo:b.autoVideo??b.auto}));
    revision=randomUUID();
    return {...status(),revision};
  }
  async function generate({owner,script,signal,progress,authorize=()=>{}}){
    authorize();
    for(const lines of script.lines){
      if(lines.some(s=>/\b(?:sk[-_]\w{10,}|(?:api[_ -]?key|senha|token)\s*[:=]|https?:\/\/)/i.test(s)))throw problem('Remova links e credenciais do texto da narração.');
    }
    const account=key(),api=connect(account),conf=settings();
    const selected=pick(await api.voices(),conf.voiceId);
    authorize();
    const clips=[];
    for(const [i,lines] of script.lines.entries()){
      signal.throwIfAborted();
      if(account!==key())throw problem('A conexão com o ElevenLabs mudou. Abra Conexões para conferir.',409);
      const digest=createHash('sha256').update(JSON.stringify([MODEL,selected.id,lines])).digest('hex');
      const cached=db.prepare('SELECT meta FROM narrations WHERE owner=? AND digest=?').get(owner,digest);
      progress(i,!!cached,selected.name);
      if(!cached){
        authorize();
        const {audio,words,times,model,voiceId}=await api.synthesize({lines,voiceId:selected.id,signal});
        const meta=JSON.stringify({words,times,model,voiceId,voiceName:selected.name});
        db.prepare('INSERT OR IGNORE INTO narrations VALUES(?,?,?,?)').run(owner,digest,audio,meta);
      }
      signal.throwIfAborted();
      clips.push({digest,label:script.labels[i]});
    }
    authorize();
    return {model:MODEL,name:selected.name,clips};
  }
  function audio(owner,digest){
    const row=db.prepare('SELECT meta,audio FROM narrations WHERE owner=? AND digest=?').get(owner,digest);
    if(!row)throw problem('Narração não encontrada neste Mac.',404);
    return {...JSON.parse(row.meta),src:'data:audio/mpeg;base64,'+Buffer.from(row.audio).toString('base64')};
  }
  db.exec('CREATE TABLE IF NOT EXISTS meeting_voices(owner TEXT NOT NULL,agent TEXT NOT NULL,voice TEXT NOT NULL,PRIMARY KEY(owner,agent))');
  let voicesUntil=0, catalog, revisionOfList, pending, playing;
  async function brazilianCatalog(){
    const rev=revision;
    if(catalog&&revisionOfList===rev&&Date.now()<voicesUntil)return catalog;
    if(pending?.rev===rev)return pending.result;
    const result=(async()=>{
      const api=connect();
      const list=api.meetingVoices?await api.meetingVoices():await api.voices(true);
      if(rev!==revision)throw problem('Conexão alterada.',409);
      const local=list.filter(v=>v.language==='pt-BR');
      if(!local.length)throw problem('Adicione uma voz com sotaque brasileiro à sua biblioteca do ElevenLabs.',409);
      catalog=[...new Map(local.map(v=>[v.id,v])).values()].map(v=>({
        id:v.id,agent:v.agent,name:v.name.split(/\s+[-–—|]\s+/)[0].trim(),language:'pt-BR',
        gender:['male','female'].includes(v.gender)?v.gender:'',
        voice:createHash('sha256').update(v.id).digest('hex').slice(0,24)
      }));
      revisionOfList=rev;voicesUntil=Date.now()+300000;
      return catalog;
    })();
    pending={result,rev};
    try{return await result}finally{if(pending?.result===result)pending=null}
  }
  async function conference({agent,text,action,choice},roles,signal,authorize,owner){
    authorize();
    if(!owner||!Array.isArray(roles))throw problem('Entre na sua conta.',401);
    const rev=revision, list=await brazilianCatalog();
    const verify=()=>{authorize();signal?.throwIfAborted();if(revision!==rev)throw problem('Conexão alterada.',409)};
    verify();
    const ordered=[...new Set(['Mestre','Copy','Design','Marca','Social Media','Revisão',...roles].filter(a=>roles.includes(a)))];
    const find=id=>list.find(v=>v.voice===id);
    const editing=action==='save'||action==='preview';
    if(action!==undefined&&!editing||editing&&(text!==undefined||!ordered.includes(agent)||choice!==''&&!find(choice)))throw problem('Confira a voz brasileira e o agente selecionados.');
    if(list.length<ordered.length)throw problem('Faltam vozes brasileiras distintas para esta equipe.',409);
    const prefs=new Map(db.prepare('SELECT agent,voice FROM meeting_voices WHERE owner=?').all(owner).map(x=>[x.agent,x.voice]));
    // Reserve explicit choices first, then per-agent defaults, then unused voices.
    // This repairs collisions from earlier versions without modifying unrelated accounts.
    function arrange(saved){
      const slots=new Map(),taken=new Set();
      function give(a,v){
        if(!v||slots.has(a)||taken.has(v.voice))return;
        slots.set(a,v);taken.add(v.voice);
      }
      for(const a of ordered)give(a,find(saved.get(a)));
      for(const a of ordered)give(a,list.find(v=>v.agent===a));
      for(const a of ordered)if(!slots.has(a))give(a,list.find(v=>!taken.has(v.voice)));
      return slots;
    }
    const defaults=arrange(new Map()),assigned=arrange(prefs);
    const target=editing?(find(choice)||defaults.get(agent)):assigned.get(agent);
    if(action==='save'){
      const old=assigned.get(agent);
      const other=ordered.find(a=>a!==agent&&assigned.get(a)===target);
      if(other)assigned.set(other,old);
      assigned.set(agent,target);
      // Persist the permutation atomically, keeping untouched assignments stable.
      db.exec('SAVEPOINT voice_swap');
      try{
        const change=db.prepare('INSERT OR REPLACE INTO meeting_voices(owner,agent,voice) VALUES(?,?,?)');
        const remove=db.prepare('DELETE FROM meeting_voices WHERE owner=? AND agent=?');
        for(const [a,v] of assigned){
          if(v===defaults.get(a)){if(prefs.has(a))remove.run(owner,a)}
          else if(prefs.get(a)!==v.voice)change.run(owner,a,v.voice);
        }
        db.exec('RELEASE voice_swap');
      }catch(e){db.exec('ROLLBACK TO voice_swap; RELEASE voice_swap');throw e}
    }
    const safe=({name,voice,language,gender})=>({name,voice,language,gender});
    if(action==='save'||!agent&&!text)return {options:list.map(safe),voices:ordered.map(a=>({
      agent:a,...safe(assigned.get(a)),custom:assigned.get(a)!==defaults.get(a),
      defaultName:defaults.get(a).name,defaultVoice:defaults.get(a).voice
    }))};
    if(!ordered.includes(agent))throw problem('Agente inválido.');
    const selected=target;
    if(editing)text='Oi, tudo bem? Vamos conversar sobre a sua ideia?';
    if(typeof text!=='string'||!text.trim()||text.length>900||/https?:\/\/|sk[-_]\w{10,}|(?:senha|token|api.key)\s*[:=]/i.test(text))throw problem('Fala inválida ou com dados sensíveis.',400);
    // A cancelled clip can still be settling when a new reply arrives. Never synthesize twice.
    if(playing){
      const previous=playing;
      let timer;
      try{await Promise.race([previous,new Promise(resolve=>{timer=setTimeout(resolve,1800)})])}finally{clearTimeout(timer)}
      verify();
      if(playing)throw problem('Já há uma fala em andamento.',409);
    }
    let release;
    playing=new Promise(resolve=>{release=resolve});
    try{
      const {audio}=await connect().synthesize({lines:[text],voiceId:selected.id,signal,live:true});
      verify();
      return {name:selected.name,src:'data:audio/mpeg;base64,'+Buffer.from(audio).toString('base64')};
    }finally{playing=null;release()}
  }
  return {status,generate,audio,configure,conference};
}
module.exports={createStudio,source};
