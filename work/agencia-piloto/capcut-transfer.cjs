'use strict';

// Single-use handoff between two isolated desks on one Mac. No path, device
// identity, project metadata or desktop command comes from the redeem request.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes,randomUUID,createHash}=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const files=require('./capcut-assets.cjs');
const {maxBytes}=require('./capcut-media-io.cjs');
const {formats}=require('./capcut-timeline.cjs');
const tracks=require('./capcut-tracks.cjs');

const invalid='A prévia mudou ou está incompleta. Revise os arquivos na web e gere outro código.';
const expired='Código inválido, vencido ou já utilizado. Gere outro no navegador pareado.';
const denied='Abra o painel do titular neste Mac e confira o pareamento do navegador.';
const conflict='Já existe uma edição com esse identificador no Mac. Confira os projetos locais.';
const ttl=5*60*1000;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const revision=v=>Number.isSafeInteger(v)&&v>=1;
const flags=fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK;
const signature=p=>files.sha(JSON.stringify([p.id,p.revision,p.plan,p.assets,p.voiceName,p.voiceReady,p.reference?.hash]));
const names={video:'edicao.mp4',clean:'limpo.mp4',thumbnail:'capa.jpg',original:'original.wav',voice:'voz.wav',
  music:'musica.wav',sfx:'efeitos.wav',srt:'legendas.srt',ass:'texto.ass',timeline:'edit-plan.json',
  quality:'quality-report.json',manifest:'manifest.json'};
const video=['.mp4','.webm','.mov'],images=['.png','.jpg','.jpeg'],sound=['.wav','.mp3'];
const kinds={video,image:images,reference:[...video,...images],intro:video,voice:sound,music:sound,transcript:['.json'],captions:['.srt']};
function check(ok,message=invalid,status=422){
  if(!ok)throw Object.assign(new Error(message),{status,code:'ORBITA_TRANSFER'});
}
function root(directory){
  check(path.isAbsolute(directory)&&fs.lstatSync(directory).isDirectory());
  const dir=fs.realpathSync(directory);
  check(dir!=='/');
  return dir;
}
function folder(base,...parts){
  for(const part of parts){
    base=path.join(base,part);
    check(fs.lstatSync(base).isDirectory()&&fs.realpathSync(base)===base);
  }
  return base;
}
function regular(file){
  const st=fs.lstatSync(file);
  check(st.isFile()&&st.nlink===1&&fs.realpathSync(file)===file);
  return st;
}
function database(dir,name,writable=false){
  const file=path.join(dir,name);
  regular(file);
  for(const suffix of ['-wal','-shm','-journal']){
    if(fs.lstatSync(file+suffix,{throwIfNoEntry:false}))regular(file+suffix);
  }
  const db=new DatabaseSync(file,{readOnly:!writable});
  try{db.exec('PRAGMA trusted_schema=OFF;PRAGMA busy_timeout=2000');return db}
  catch(e){db.close();throw e}
}
function paired(web,owner,device){
  check(uuid(owner)&&hash(device),denied,403);
  const file=path.join(web,'titular');
  check(regular(file).size===36,denied,403);
  const guest=fs.readFileSync(file,{flag:flags,encoding:'utf8'});
  check(uuid(guest)&&owner!==guest,denied,403);
  const pairs=database(web,'pareamentos.sqlite3');
  try{check(pairs.prepare('SELECT 1 FROM browsers WHERE device=? AND owner=?').get(device,owner),denied,403)}
  finally{pairs.close()}
}
function snapshot(db,owner,id){
  check(uuid(id));
  const row=db.prepare('SELECT data FROM capcut_jobs WHERE id=? AND owner=? AND length(data)<=8388608').get(id,owner);
  check(row,invalid,404);
  const p=JSON.parse(row.data);
  check(p.id===id&&p.desktopName==='Orbita-'+id.slice(0,8).toUpperCase()&&revision(p.revision)&&
    (p.folderRevision===undefined||revision(p.folderRevision)&&p.folderRevision<=p.revision)&&
    p.state==='completed'&&p.approved===true&&hash(p.hash)&&p.hash===signature(p));
  const q=p.plan;
  check(Array.isArray(q.formats)&&q.formats.length&&q.formats.length<=4&&q.formats.every(f=>Object.hasOwn(formats,f))&&
    new Set(q.formats).size===q.formats.length&&Array.isArray(q.variants)&&q.variants.length&&q.variants.length<=10&&
    Array.isArray(p.results)&&p.results.length===q.variants.length*q.formats.length&&
    Array.isArray(p.assets)&&p.assets.length>0&&p.assets.length<=26&&uuid(p.execution));
  return {p,snapshotHash:files.sha(row.data)};
}
function issue({directory,db,owner,device,project}){
  try{
    paired(root(directory),owner,device);
    const {p,snapshotHash}=snapshot(db,owner,project?.id);
    check(project.revision===p.revision&&project.hash===p.hash&&project.approved===true&&project.state==='completed');
    const code=randomBytes(24).toString('base64url'),expires=Date.now()+ttl;
    db.exec(`CREATE TABLE IF NOT EXISTS capcut_transfer_codes(
      digest TEXT PRIMARY KEY, owner TEXT NOT NULL, device TEXT NOT NULL, project TEXT NOT NULL,
      revision INTEGER NOT NULL, hash TEXT NOT NULL, snapshot TEXT NOT NULL, expires INTEGER NOT NULL,
      UNIQUE(owner,project))`);
    db.prepare('DELETE FROM capcut_transfer_codes WHERE expires<=?').run(Date.now());
    // A new code invalidates an earlier, unredeemed copy for the same project.
    db.prepare('INSERT OR REPLACE INTO capcut_transfer_codes VALUES(?,?,?,?,?,?,?,?)')
      .run(files.sha(code),owner,device,p.id,p.revision,p.hash,snapshotHash,expires);
    return {code,expires};
  }catch(e){
    if(e.code==='ORBITA_TRANSFER')throw e;
    check(false,denied,403);
  }
}
function consume(web,code){
  check(typeof code==='string'&&/^[a-zA-Z0-9_-]{32}$/.test(code),expired,400);
  const db=database(folder(web,'conversas'),'mesa.sqlite3',true);
  try{
    check(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='capcut_transfer_codes'").get(),expired,410);
    // Delete and claim in one statement. Failure or interruption always requires
    // a fresh code. Never hold a transaction during a streaming copy.
    const ticket=db.prepare('DELETE FROM capcut_transfer_codes WHERE digest=? RETURNING *').get(files.sha(code));
    check(ticket&&ticket.expires>Date.now()&&ticket.expires<=Date.now()+ttl,expired,410);
    paired(web,ticket.owner,ticket.device);
    const {p,snapshotHash}=snapshot(db,ticket.owner,ticket.project);
    check(p.hash===ticket.hash&&p.revision===ticket.revision&&snapshotHash===ticket.snapshot);
    return {p,ticket};
  }finally{db.close()}
}

const pick=(obj,keys)=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
function sanitize(p){
  // No original session, notes, reference, voice cache identifier, operations,
  // desktop state or import authorization follows the approved media.
  const plan=pick(p.plan,'brand product country campaign language mode duration formats captions removePauses ad salesAd showHook showCTA fixedPace fixedStyle platform timelineSeconds estimated noMusic preserve needsVoice needsIntro noIntro direction');
  const style=s=>pick(s,'name pace cutSeconds font weight color accent captionStyle animation music sfx transition framing motion position opening ending musicVolume');
  plan.preset=style(p.plan.preset);
  plan.goals=pick(p.plan.goals,'music sfx originalAudio');
  plan.variants=p.plan.variants.map(v=>({...pick(v,'id angle hook cta firstScene order approval'),preset:style(v.preset||p.plan.preset),
    scenes:v.scenes.map(s=>pick(s,'role action start end'))}));
  plan.notes=[];
  const copy={...pick(p,'id desktopName title revision folderRevision createdAt brand product country campaign'),
    plan,state:'completed',progress:100,approved:true,execution:randomUUID(),voiceReady:false,events:[],results:[],assets:[]};
  const seen=new Set();
  for(const a of p.assets){
    check(uuid(a.id)&&!seen.has(a.id)&&Object.hasOwn(kinds,a.kind)&&hash(a.sha256)&&revision(a.size));
    seen.add(a.id);
    const ext=path.extname(a.file);
    check(kinds[a.kind].includes(ext)&&a.file==='originais/'+a.id+ext);
    const max=images.includes(ext)?16:video.includes(ext)?250:sound.includes(ext)?50:4;
    check(a.size<=max*1048576);
    copy.assets.push({...pick(a,'id kind file size sha256 width height duration fps hasAudio codec'),name:a.kind+'-'+copy.assets.length+ext});
  }
  copy.hash=signature(copy);
  return copy;
}
function exportsFor(row,variant,format){
  check(typeof row.files?.video==='string'&&row.id===variant.id&&row.format===format&&row.files.manifest&&row.files.timeline&&row.files.clean);
  const name=path.dirname(row.files.video);
  check(name.startsWith('edicao-')&&uuid(name.slice(7)));
  const entries=Object.entries(row.files);
  check(entries.length<=32&&entries.length===Object.keys(row.digests).length);
  for(const [role,relative] of entries){
    const leaf=/^clipe(?:0[1-9]|1[0-9]|20)$/.test(role)?role+'.mp4':Object.hasOwn(names,role)&&names[role];
    check(leaf&&relative===name+'/'+leaf&&hash(row.digests[role]));
  }
  return {name,entries};
}
async function transferFiles({source,dest,owner,ticket,p,copy,verify,signal}){
  let size=0;
  async function transfer(relative,digest,expectedSize){
    verify();
    const file=files.local(source,relative),st=regular(file);
    const bounded=/\.(?:json|ass|srt)$/.test(file);
    check(st.size&&st.size<=(bounded?16*1048576:maxBytes)&&(!expectedSize||st.size===expectedSize));
    size+=st.size;
    check(size<=8*maxBytes,'A transferência ultrapassa 4 GB. Reduza a quantidade de versões.',413);
    const handle=await fs.promises.open(file,flags);
    try{
      const opened=await handle.stat();
      check(opened.ino===st.ino&&opened.dev===st.dev&&opened.nlink===1&&opened.isFile());
      const stream=handle.createReadStream({autoClose:false,start:0,end:st.size-1});
      const h=createHash('sha256');
      stream.on('data',chunk=>h.update(chunk));
      const target=path.join(dest,relative);
      await pipeline(stream,fs.createWriteStream(target,{flags:'wx',mode:0o600}),{signal});
      const after=regular(file);
      check(after.dev===st.dev&&after.ino===st.ino&&after.ctimeMs===st.ctimeMs&&
        regular(target).size===st.size&&h.digest('hex')===digest);
      verify();
    }finally{await handle.close()}
  }
  files.mkdir(dest,'originais');
  for(const a of copy.assets)await transfer(a.file,a.sha256,a.size);
  for(const [i,row] of p.results.entries()){
    const n=copy.plan.formats.length,variant=copy.plan.variants[Math.floor(i/n)],format=copy.plan.formats[i%n];
    const {name,entries}=exportsFor(row,variant,format);
    fs.mkdirSync(path.join(dest,name),{mode:0o700});
    for(const [role,relative] of entries)await transfer(relative,row.digests[role]);
    const read=role=>JSON.parse(fs.readFileSync(files.local(dest,row.files[role]),{encoding:'utf8',flag:flags}));
    const m=read('manifest'),timeline=read('timeline');
    check(m.schema===1&&m.owner===files.sha(ticket.owner)&&m.project===p.id&&m.planHash===p.hash&&
      m.reserved===p.desktopName&&m.revision===p.revision&&m.format===format&&m.variant.id===variant.id&&
      timeline.schema===1&&'edicao-'+timeline.id===name&&JSON.stringify(m.timeline)===JSON.stringify(timeline)&&
      Object.keys(m.files).length===entries.length-1&&entries.every(([role,file])=>role==='manifest'||m.files[role]===file));
    const quality=row.files.quality?read('quality'):undefined;
    const out={...pick(row,'id format duration width height fps files digests'),quality};
    // Rebind the manifest to this local owner and newly signed, sanitized plan.
    // The rendered audio is still a track. Revisions never inherit a voice grant.
    const metadata={schema:1,owner:files.sha(owner),project:copy.id,reserved:copy.desktopName,run:copy.execution,
      revision:copy.revision,planHash:copy.hash,sources:copy.assets,variant,format,review:'approved',
      exportedAt:m.exportedAt,files:Object.fromEntries(entries.filter(([role])=>role!=='manifest')),
      voice:row.files.voice?'arquivo':'original',captions:timeline.captionSource,timeline,quality};
    const raw=JSON.stringify(metadata,null,2);
    const target=files.local(dest,row.files.manifest);
    fs.unlinkSync(target);
    fs.writeFileSync(target,raw,{flag:'wx',mode:0o600});
    out.digests.manifest=files.sha(raw);
    copy.results.push(out);
  }
  // Check exactly what prepareDesktop would open, without opening Finder or
  // interacting with CapCut. Remove only the disposable validation tracks.
  const prepared=await tracks.prepare({dir:dest,row:copy.results[0],project:copy.desktopName,verify,signal});
  await fs.promises.rm(prepared.directory,{recursive:true,force:true});
}
function vacant(db,p){
  check(!db.prepare("SELECT 1 FROM capcut_jobs WHERE id=? OR json_extract(data,'$.desktopName')=? LIMIT 1")
    .get(p.id,p.desktopName),conflict,409);
}
async function redeem({directory,db,owner,code,verify,signal}){
  check(uuid(owner)&&typeof verify==='function',denied,403);
  let created,identity,committed=false;
  const guard=()=>{
    signal?.throwIfAborted();
    check(verify()!==false,denied,403);
    signal?.throwIfAborted();
  };
  try{
    guard();
    const base=root(directory),web=folder(base,'Web');
    const {p,ticket}=consume(web,code);
    vacant(db,p);
    const copy=sanitize(p);
    const rev='r'+(p.folderRevision||p.revision);
    const source=folder(web,'CAPCUT','PROJETOS',files.sha(ticket.owner).slice(0,20),p.id,rev);
    const parent=files.mkdir(base,'CAPCUT','PROJETOS',files.sha(owner).slice(0,20));
    const projectPath=path.join(parent,p.id);
    check(!fs.lstatSync(projectPath,{throwIfNoEntry:false}),conflict,409);
    fs.mkdirSync(projectPath,{mode:0o700});
    created=projectPath;identity=fs.lstatSync(created);
    const dest=files.mkdir(created,rev);
    await transferFiles({source,dest,owner,ticket,p,copy,verify:guard,signal});
    guard();
    check(ticket.expires>Date.now(),expired,410);
    paired(web,ticket.owner,ticket.device);
    const current=database(folder(web,'conversas'),'mesa.sqlite3');
    try{check(snapshot(current,ticket.owner,p.id).snapshotHash===ticket.snapshot)}
    finally{current.close()}
    guard();
    const stamp=Date.now();
    const event={at:stamp,label:'Edição aprovada na web e copiada para este Mac',state:copy.state,
      execution:copy.execution,revision:copy.revision,hash:copy.hash,project:copy.id,desktopName:copy.desktopName};
    copy.events=[event];copy.updatedAt=stamp;
    db.exec('BEGIN IMMEDIATE');
    try{
      vacant(db,p);
      db.prepare('INSERT INTO capcut_jobs(owner,id,stamp,data) VALUES(?,?,?,?)').run(owner,p.id,stamp,JSON.stringify(copy));
      db.prepare('INSERT INTO capcut_ops(project,at,data) VALUES(?,?,?)').run(p.id,stamp,JSON.stringify(event));
      db.exec('COMMIT');committed=true;
    }catch(e){db.exec('ROLLBACK');throw e}
    return copy;
  }catch(e){
    if(signal?.aborted)throw signal.reason;
    if(e.code==='ORBITA_TRANSFER'||e.code==='ORBITA_CAPCUT_MEDIA'||e.status===401||e.status===403)throw e;
    check(false,invalid);
  }finally{
    if(created&&!committed&&identity){
      const current=fs.lstatSync(created,{throwIfNoEntry:false});
      if(current?.isDirectory()&&current.ino===identity.ino&&current.dev===identity.dev&&fs.realpathSync(created)===created)
        await fs.promises.rm(created,{recursive:true,force:true});
    }
  }
}
module.exports={issue,redeem};
