'use strict';

// Two disposable desks, no network, no desktop and no real account or media.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {issue,redeem}=require('./capcut-transfer.cjs');
const {create}=require('./capcut.cjs');
const {run}=require('./capcut-media-io.cjs');
const {sha,digest}=require('./capcut-assets.cjs');
const {prepare}=require('./capcut-tracks.cjs');
const controller=require('./capcut-controller.cjs');
const account=randomUUID(),owner=randomUUID(),guest=randomUUID(),device=sha(randomUUID());
const root=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-test-transfer-'));
const web=path.join(root,'Web');
const media=(dir,user,p)=>path.join(dir,'CAPCUT','PROJETOS',sha(user).slice(0,20),p.id,'r'+(p.folderRevision||p.revision));
const verify=()=>{};
let project,original,source,webDb,pairs,webJobs;
function openDB(base){
  const dir=path.join(base,'conversas');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path.join(dir,'mesa.sqlite3'));db.exec('PRAGMA journal_mode=WAL');
  return db;
}
before(async()=>{
  webDb=openDB(web);
  fs.writeFileSync(path.join(web,'titular'),guest);
  pairs=new DatabaseSync(path.join(web,'pareamentos.sqlite3'));
  pairs.exec('CREATE TABLE browsers(device TEXT PRIMARY KEY,owner TEXT NOT NULL,spki TEXT NOT NULL)');
  pairs.prepare('INSERT INTO browsers VALUES(?,?,?)').run(device,account,'fixture');
  webJobs=create({db:webDb,directory:web,studio:{status(){return {configured:false}}}});
  for(const [name,color] of [['A','orange'],['B','cyan']])
    await run({dir:root},['-f','lavfi','-i','color=c='+color+':s=108x192:r=30:d=1','-an','-c:v','libx264',name+'.mp4']);
  await run({dir:root},['-f','lavfi','-i','sine=frequency=270:duration=2','-ar','48000','-c:a','pcm_s16le','tom.wav']);
  fs.writeFileSync(path.join(root,'fala.srt'),'1\n00:00:00,100 --> 00:00:01,700\nUm teste.');
  const inputs=[['video','A.mp4'],['video','B.mp4'],['voice','tom.wav'],['captions','fala.srt']].map(([kind,file])=>
    ({kind,name:'privado-'+file,file:path.join(root,file)}));
  const signal=new AbortController().signal;
  const preview=await webJobs.campaign(account,{session:'web',verify,signal,title:'Ensaio',duration:2,music:false,
    captions:true,voice:true,inputs,onChange:()=>{},proof:({project})=>project});
  const p=webJobs.get(account,preview.id);
  assert.equal(p.approved,false);
  assert.throws(()=>issue({directory:web,db:webDb,owner:account,device,project:p}));
  project=(await webJobs.handle(account,{action:'accept',id:p.id,revision:p.revision,hash:p.hash},'web',verify)).project;
  original=JSON.stringify(project);
  source=media(web,account,project);
});
after(async()=>{
  await webJobs?.close();webDb?.close();pairs?.close();
  fs.rmSync(root,{recursive:true,force:true});
});
function setup(t){
  const db=openDB(root),jobs=create({directory:root,db});
  const emit=(overrides={})=>issue({directory:web,db:webDb,device,owner:account,project,...overrides});
  const receive=(code,overrides={})=>redeem({directory:root,db,owner,verify,code,...overrides});
  const dest=media(root,owner,project);
  t.after(async()=>{
    await jobs.close();
    db.exec('DELETE FROM capcut_jobs;DELETE FROM capcut_ops');
    db.close();
    fs.rmSync(path.join(root,'CAPCUT'),{recursive:true,force:true});
    webDb.prepare('UPDATE capcut_jobs SET data=? WHERE id=?').run(original,project.id);
    pairs.prepare('INSERT OR REPLACE INTO browsers VALUES(?,?,?)').run(device,account,'fixture');
  });
  return {db,jobs,emit,receive,dest};
}
test('Transferência • prévia web real, duas cenas, som e legenda editáveis, escopo local e código de uso único',async t=>{
  const {jobs,db,dest}=setup(t);
  const {id,revision,hash}=project;
  const request={id,revision,hash,action:'transfer'};
  await assert.rejects(webJobs.handle(account,request,'web',verify),{status:403});
  const {code,expires}=await webJobs.handle(account,request,'web',verify,{device});
  assert.equal(Buffer.from(code,'base64url').length,24);
  assert.ok(expires>Date.now()+290000&&expires<=Date.now()+300000);
  const ticket=webDb.prepare('SELECT * FROM capcut_transfer_codes WHERE digest=?').get(sha(code));
  assert.ok(ticket&&!JSON.stringify(ticket).includes(code));
  await assert.rejects(webJobs.handle(account,{action:'receive',code},'web',verify,{device}),{status:403});
  await assert.rejects(jobs.handle(owner,{action:'receive',code},'local'),{status:403});
  const results=await Promise.allSettled([1,2].map(()=>jobs.handle(owner,{action:'receive',code},'local',verify)));
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(results.find(x=>x.status==='rejected').reason.status,410);
  const copy=jobs.get(owner,id);
  assert.throws(()=>jobs.get(account,id),{status:404});
  assert.equal(copy.approved,true);assert.equal(copy.desktopName,project.desktopName);
  assert.equal(copy.hash,sha(JSON.stringify([id,revision,copy.plan,copy.assets,undefined,false,undefined])));
  assert.equal(db.prepare('SELECT count(*) AS n FROM capcut_ops').get().n,1);
  assert.ok(!JSON.stringify(copy).includes('privado-'));
  const row=copy.results[0],manifest=fs.readFileSync(path.join(dest,row.files.manifest),'utf8');
  assert.ok(!manifest.includes('privado-')&&!manifest.includes(sha(account)));
  assert.equal(JSON.parse(manifest).planHash,copy.hash);
  assert.equal(JSON.parse(manifest).owner,sha(owner));
  for(const [role,name] of Object.entries(row.files)){
    const destFile=path.join(dest,name),srcFile=path.join(source,name);
    if(process.platform==='win32')require('./windows-test-acl.cjs')(destFile);
  else assert.equal(fs.statSync(destFile).mode&0o777,0o600);
    assert.notEqual(fs.statSync(destFile).ino,fs.statSync(srcFile).ino);
    assert.equal(await digest(destFile),row.digests[role]);
    assert.equal(await digest(srcFile),project.results[0].digests[role]);
  }
  const prepared=await prepare({dir:dest,row,project:copy.desktopName});
  assert.deepEqual(prepared.tracks.map(x=>x.kind),['video','video','audio','subtitle']);
  assert.equal(JSON.stringify(webJobs.get(account,id)),original);
  const next=(await jobs.handle(owner,{action:'update',id,message:'Edite sem música.'},'local',verify)).project;
  assert.notEqual(next.id,id);
  assert.equal(next.assets.length,project.assets.length);
  const second=await webJobs.handle(account,request,'web',verify,{device});
  await assert.rejects(jobs.handle(owner,{action:'receive',code:second.code},'local',verify),{status:409});
});
test('Transferência • validade, troca de código, convidado, proprietário, versão e revogação',async t=>{
  const {emit,receive,dest}=setup(t);
  assert.throws(()=>emit({owner:randomUUID()}),{status:403});
  assert.throws(()=>emit({device:sha(randomUUID())}),{status:403});
  pairs.prepare('UPDATE browsers SET owner=?').run(guest);
  assert.throws(()=>emit({owner:guest}),{status:403});
  pairs.prepare('UPDATE browsers SET owner=?').run(account);
  assert.throws(()=>emit({project:{...project,revision:99}}));
  await assert.rejects(receive('../arquivo'),{status:400});
  const a=emit(),b=emit();
  await assert.rejects(receive(a.code),{status:410});
  webDb.exec('UPDATE capcut_transfer_codes SET expires=0');
  await assert.rejects(receive(b.code),{status:410});
  const c=emit();
  pairs.exec('DELETE FROM browsers');
  await assert.rejects(receive(c.code),{status:403});
  assert.equal(fs.existsSync(dest),false);
});
test('Transferência • cópia interrompida e autorização revogada não deixam projetos parciais',async t=>{
  const {emit,receive,db,dest}=setup(t);
  const a=emit(),controller=new AbortController();
  let n=0;
  await assert.rejects(receive(a.code,{signal:controller.signal,verify(){if(++n===3)controller.abort()}}),{name:'AbortError'});
  await assert.rejects(receive(a.code),{status:410});
  n=0;
  await assert.rejects(receive(emit().code,{verify(){if(++n===4)pairs.exec('DELETE FROM browsers')}}),{status:403});
  assert.equal(fs.existsSync(path.dirname(dest)),false);
  assert.equal(db.prepare('SELECT count(*) AS n FROM capcut_jobs').get().n,0);
});
test('Transferência • rejeita atalhos, links físicos, alteração de mídia, colisão e mudança da assinatura',async t=>{
  const {emit,receive,dest}=setup(t);
  const file=path.join(source,project.results[0].files.clean);
  const backup=file+'.bak';
  fs.renameSync(file,backup);
  try{
    fs.symlinkSync(backup,file);
    await assert.rejects(receive(emit().code),{status:422});fs.unlinkSync(file);
    fs.linkSync(backup,file);
    await assert.rejects(receive(emit().code),{status:422});fs.unlinkSync(file);
    fs.writeFileSync(file,'corrompido');
    await assert.rejects(receive(emit().code),{status:422});
  }finally{
    fs.rmSync(file,{force:true});fs.renameSync(backup,file);
  }
  const current=emit();
  webDb.prepare('UPDATE capcut_jobs SET data=?').run(JSON.stringify({...project,plan:{...project.plan,duration:3}}));
  assert.throws(()=>emit(),{status:422});
  await assert.rejects(receive(current.code),{status:422});
  webDb.prepare('UPDATE capcut_jobs SET data=?').run(original);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  await assert.rejects(receive(emit().code),{status:409});
  assert.ok(fs.statSync(path.dirname(dest)).isDirectory());
});

// A mídia e as faixas são reais, sintéticas, em pasta descartável. As operações
// de Área de Transferência, Finder e interface do CapCut são dublês de teste.
function desktopFixture(t){
  setup(t);
  const context={device,verifyMac:()=>true};
  const action=(op,b={},ctx=context)=>webJobs.handle(account,{...b,action:op},'web',verify,ctx);
  const data=op=>({id:project.id,revision:project.revision,hash:project.hash,desktopName:project.desktopName,
    confirmDesktop:op,...(op==='copyVideo'?{index:0}:{})});
  const confirm=async(op,extra={})=>{
    const b={...data(op),...extra};
    return {...b,...await action('get',b)};
  };
  const calls=[];
  const real=fs.realpathSync(root);
  assert.equal(controller.webRoot(web),null);
  t.mock.method(controller,'webRoot',d=>d===web?real:null);
  t.mock.method(controller,'probe',async(d,opts)=>{
    assert.equal(d,real);assert.equal(opts.existingOnly,true);
    return {controller:true,installed:true,running:true,privateData:'local'};
  });
  t.mock.method(controller,'open',async folder=>calls.push({name:'open',folder}));
  t.mock.method(controller,'copyVideo',async({file,hash,directory})=>{
    assert.equal(directory,real);assert.equal(await digest(file),hash);
    assert.equal(file,fs.realpathSync(path.join(source,project.results[0].files.video)));
    calls.push({name:'copy'});
  });
  t.mock.method(controller,'mount',async({directory,dir,prepared,project:name,verify,before,existingOnly})=>{
    assert.equal(existingOnly,true);assert.equal(directory,real);
    assert.equal(dir,path.join(real,'CAPCUT','PROJETOS',sha('web:'+account).slice(0,20),project.id,'r'+project.revision));
    assert.equal(path.dirname(prepared.directory),dir);assert.equal(name,project.desktopName);
    assert.deepEqual(prepared.tracks.map(a=>path.basename(a.file)),['C01.mp4','C02.mp4','Voz.wav','Fala.srt']);
    verify();before();calls.push({name:'mount'});
    return {delivered:true};
  });
  return {context,action,data,confirm,calls};
}
test('CapCut web • prévia aprovada, tickets por operação e faixas nativas sem importar o banco do Mac',async t=>{
  const {action,data,confirm,calls}=desktopFixture(t);
  const {capabilities:c}=await action('list');
  assert.equal(c.desktopAccess,true);assert.equal(c.privateData,undefined);assert.equal(c.controller,true);
  const ticket=await confirm('desktop');
  assert(!JSON.stringify(webJobs.get(account,project.id)).includes(ticket.desktopTicket));
  assert.equal((await action('desktop',ticket)).project.id,project.id);
  await assert.rejects(action('desktop',ticket),{status:403});
  const prep=await confirm('prepareDesktop');
  await action('prepareDesktop',prep);
  assert(fs.existsSync(path.join(calls[1].folder,'Fala.srt')));
  assert.equal((await action('copyVideo',await confirm('copyVideo'))).copied,true);
  const {project:result}=await action('importDesktop',await confirm('importDesktop'));
  assert.equal(result.native.delivered,true);
  await assert.rejects(action('get',{...data('importDesktop'),confirmEmpty:result.importAttempt}),{status:409});
  assert.deepEqual(calls.map(x=>x.name),['open','open','copy','mount']);
  assert.equal(calls[0].folder,null);
  assert.equal((await action('transfer',{id:project.id,hash:project.hash,revision:project.revision})).code.length,32);
});
test('CapCut web • recusa comandos livres, ação adulterada, navegador diferente, autorização perdida e revisão não aprovada',async t=>{
  const {action,data,confirm,calls,context}=desktopFixture(t);
  const ctx={...context,verifyMac:()=>false};
  assert.equal((await action('list',{},ctx)).capabilities.installed,undefined);
  await assert.rejects(action('open',{id:project.id}),{status:403});
  for(const op of ['desktop','prepareDesktop','importDesktop','copyVideo']){
    const payload=data(op);
    await assert.rejects(action('get',payload,ctx),{status:403});
    await assert.rejects(action('get',{...payload,hash:sha('x')}),{status:409});
    await assert.rejects(action('get',{...payload,desktopName:'Projeto de outro cliente'}),{status:409});
    await assert.rejects(action('get',{...payload,path:'/tmp'}),{status:403});
    await assert.rejects(action(op,payload),{status:403});
    const ticket=await confirm(op);
    await assert.rejects(action(op,ticket,{...context,device:sha('outro')}),{status:403});
    await assert.rejects(action(op,await confirm(op),ctx),{status:403});
  }
  const swap=await confirm('desktop');
  await assert.rejects(action('prepareDesktop',{...swap,confirmDesktop:'prepareDesktop'}),{status:403});
  let active=true;
  const data1=data('desktop');
  const proof=await action('get',data1,{device,verifyMac:()=>active});
  active=false;
  await assert.rejects(action('desktop',{...data1,...proof}),{status:403});
  webDb.prepare('UPDATE capcut_jobs SET data=? WHERE id=?').run(JSON.stringify({...project,approved:false}),project.id);
  await assert.rejects(confirm('importDesktop'),{status:409});
  assert.deepEqual(calls,[]);
});
test('CapCut web • prazos e cancelamento durante a verificação de arquivos',async t=>{
  const {context,confirm,action,calls}=desktopFixture(t);
  const ticket=await confirm('desktop');
  const at=Number(new Date());
  const mock=t.mock.method(Date,'now',()=>at+91000);
  await assert.rejects(action('desktop',ticket),{status:403});
  mock.mock.restore();
  let times=0;
  await assert.rejects(action('importDesktop',await confirm('importDesktop'),{...context,verifyMac:()=>++times<5}),{status:403});
  assert.deepEqual(calls,[]);
});

test('Criativo • abre apenas a prévia recém-conferida e deixa sua aprovação pendente',async t=>{
  const native=require('./capcut-draft.cjs');
  const shown=[];
  t.mock.method(controller,'webRoot',folder=>folder===web?root:null);
  t.mock.method(native,'preflight',()=>{});
  t.mock.method(native,'create',({prepared,name,verify})=>{
    verify();
    assert.deepEqual(prepared.tracks.map(a=>a.kind),['video','video','audio','subtitle']);
    return {name,clips:2,audio:1,captions:1,frames:60};
  });
  t.mock.method(controller,'showDraft',async(folder,name,signal,check)=>{
    check();assert.equal(folder,root);shown.push(name);return true;
  });
  const inputs=[['video','A.mp4'],['video','B.mp4'],['voice','tom.wav'],['captions','fala.srt']].map(([kind,name])=>({kind,name,file:path.join(root,name)}));
  let checked=false;
  const signal=new AbortController().signal;
  const opts={session:'web',verify,signal,title:'Ensaio',duration:2,music:false,captions:true,voice:true,inputs,
    onChange(){},proof:({project})=>{checked=true;return {id:project.id,warnings:[]}},
    verifyDesktop:()=>assert.ok(checked)};
  const r=await webJobs.campaign(account,opts);
  const p=webJobs.get(account,r.id);
  assert.notEqual(p.id,project.id);
  assert.equal(p.approved,false);
  assert.deepEqual(shown,[p.lastDraft.name]);
  assert.match(r.timelineLabel,/Timeline aberta/);
  assert.equal(JSON.stringify(webJobs.get(account,project.id)),original);
  await assert.rejects(webJobs.editable(account,{id:p.id,stamp:sha(JSON.stringify([p.id,p.hash,p.revision,p.results[0].digests])),fresh:true},{verify,web:true,signal,fresh:true}),/aprovação/);
  const denied=await webJobs.campaign(account,{...opts,verifyDesktop(){throw Object.assign(Error('Revogado'),{status:403})}});
  assert.match(denied.timelineLabel,/Revogado/);
  assert.equal(webJobs.get(account,denied.id).state,'completed');
  await assert.rejects(webJobs.campaign(account,{...opts,proof(){throw Error('Erro de revisão')}}),/Erro de revisão/);
  assert.equal(shown.length,1);
});
