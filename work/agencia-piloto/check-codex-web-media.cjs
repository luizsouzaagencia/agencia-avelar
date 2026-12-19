'use strict';
// Integração no Chrome. O endereço do site é interceptado pelo teste e o
// conector usa perfil local temporário, sem acesso a provedores externos.
const test=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{once}=require('node:events');
const localLib=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(localLib)?localLib:'playwright');
const {companion}=require('./codex-web.cjs');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const site='https://orbita-estudio.vercel.app';
test('ElevenLabs · consentimento no Chrome e download dos anexos MP4 e MP3 pela ponte Web', async t=>{
 const bin=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
 if(!fs.existsSync(bin))return t.skip('Requer os componentes locais de vídeo do Órbita.');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-voice-web-download-'));
 const salesDirectory=path.join(directory,'sales');
 const app=companion({directory,salesDirectory,createBridge:()=>({status:async()=>({ready:true,models:[]}),close(){}})});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const db=new DatabaseSync(path.join(directory,'conversas/mesa.sqlite3'));
 try{
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  const local='http://127.0.0.1:'+app.server.address().port;
  const ctx=await browser.newContext();
  await ctx.grantPermissions(['local-network-access'],{origin:site});
  const code=fs.readFileSync(path.join(__dirname,'../orbita-vercel/codex-web.js'),'utf8').replaceAll('http://127.0.0.1:43818',local);
  const page=await ctx.newPage();
  const owner=randomUUID(),chat=randomUUID(),id=randomUUID(),digest=randomUUID(),motionKey=randomUUID();
  const html='<meta charset="utf-8"><script>'+code+'</script><button onclick="window.job=window.OrbitaWeb.pair(window.account)">Entrar</button>';
  const errors=[];
  await ctx.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(local+'/'))return route.continue();
    if(url===site+'/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
    errors.push(url);return route.abort();
  });
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  page.setDefaultTimeout(8000);
  await page.goto(site+'/');
  await page.evaluate(x=>window.account=x,owner);
  const [prompt]=await Promise.all([page.waitForEvent('popup'),page.getByText('Entrar').click()]);
  const remember=prompt.locator('[name=remember]'),voice=prompt.locator('[name=voice]');
  assert.ok(await voice.isDisabled());
  assert.ok(!await voice.isChecked());
  await remember.check();await voice.check();
  await remember.uncheck();
  assert.ok(await voice.isDisabled());
  assert.ok(!await voice.isChecked());
  await remember.check();await voice.check();
  await prompt.locator('button[type=submit]').click();
  assert.ok(await page.evaluate(()=>window.job.then(a=>!!a.id)));
  const media=path.join(directory,'teste.mp4'),speech=path.join(directory,'teste.mp3');
  execFileSync(bin,['-nostdin','-v','error','-f','lavfi','-i','testsrc2=size=640x360:rate=30','-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',media]);
  execFileSync(bin,['-nostdin','-v','error','-i',media,'-vn','-c:a','libmp3lame',speech]);
  const film=fs.readFileSync(media),mp3=fs.readFileSync(speech);
  const run={id,chat,state:'done',tasks:[{state:'done',motion:{duration:2},motionKey},{state:'done',voice:{clips:[{digest}]}}]};
  db.prepare('INSERT INTO chats VALUES (?,?,?,?,?)').run(chat,owner,'Teste',null,Date.now());
  db.prepare('INSERT INTO runs VALUES (?,?,?,?,?)').run(id,chat,Date.now(),JSON.stringify(run),'{}');
  db.prepare('INSERT INTO motion_files VALUES (?,?,?)').run(motionKey,id,film);
  db.prepare('INSERT INTO narrations VALUES (?,?,?,?)').run(owner,digest,mp3,'{}');
  for(const [index,ext] of ['mp4','mp3'].entries()){
   const [file,info]=await Promise.all([page.waitForEvent('download'),page.evaluate(async({id,index,ext})=>{
    const post=await window.OrbitaWeb.desk(window.account,'attachment',{id,task:index,...(index?{voiceIndex:0}:{motion:true})});
    const data=await post.json();
    if(!post.ok)throw Error(data.error);
    const item=document.createElement(index?'audio':'video');
    await new Promise((resolve,reject)=>{item.onloadeddata=resolve;item.onerror=reject;item.src=data.src});
    const link=document.createElement('a');link.download='teste.'+ext;link.href=data.src;link.click();
    return {duration:item.duration,w:item.videoWidth};
   },{id,index,ext})]);
   assert.ok(Math.abs(info.duration-2)<.06);
   const bytes=fs.readFileSync(await file.path());
   assert.ok(bytes.equals(index?mp3:film));
   t.diagnostic(ext.toUpperCase()+' · '+bytes.length+' bytes · '+info.duration+' s');
  }
  assert.deepEqual(errors,[]);
 }finally{db.close();await browser.close();await app.close();fs.rmSync(directory,{recursive:true,force:true})}
});

test('A ponte empacotada inicia apenas com os arquivos do instalador, com a Biblioteca isolada do perfil pessoal',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-package-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const script=fs.readFileSync(path.join(__dirname,'Ativar Orbita Web.command'),'utf8');
  const files=[...script.match(/const files\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
  assert.ok(files.includes('meta-browser.cjs'));
  for(const f of files)fs.copyFileSync(path.join(__dirname,f),path.join(dir,f));
  const file=path.join(dir,'squad-source.json'),squad=JSON.parse(fs.readFileSync(file));
  squad.content??=Object.fromEntries(Object.keys(squad.files).map(f=>[f,fs.readFileSync(path.join(__dirname,f),'utf8')]));
  fs.writeFileSync(file,JSON.stringify(squad));
  const salesDirectory=path.join(dir,'profile');
  const c=require(path.join(dir,'codex-web.cjs')).companion({salesDirectory,directory:path.join(salesDirectory,'Web')});
  t.after(()=>c.close());
  require(path.join(dir,'capcut-transfer.cjs'));
  c.server.listen(0,'127.0.0.1');
  await once(c.server,'listening');
  const status=await fetch('http://127.0.0.1:'+c.server.address().port+'/health');
  assert.equal((await status.json()).service,'orbita-codex-web');
});

test('Minerador web · somente dispositivo autorizado e pedido explícito abrem a biblioteca isolada',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-web-library-'));
 const opened=[],closed=[],markets=[];
 const createLibrary=()=>{
   opened.push(1);
   return {
     async scan({country},{until}){
       markets.push(country);
       const [y,m,d]=until.split('-').map(Number);
       const period='Veiculação iniciada em '+d+' de '+'jan fev mar abr mai jun jul ago set out nov dez'.split(' ')[m-1]+' de '+y;
       return {rows:Array.from({length:31},(_,i)=>({id:String(1000*markets.length+i),page:'Caderno de atividades',productUrl:'https://aulas.example.com/curso',period,format:'VIDEO'}))};
     },
     async refresh({id,page,productUrl}){return {id,page,storePage:productUrl,format:'VIDEO',creativeVerified:true,videoUrl:'https://video.xx.fbcdn.net/'+id+'.mp4'}},
     async close(){closed.push(1)}
   };
 };
 const createBridge=()=>({status:async()=>({ready:true,models:[{id:'simulado',efforts:['ultra']}]}),
   async run(){return {text:'{"offers":[]}',model:'simulado',effort:'ultra'}},close(){}});
 const app=companion({directory:path.join(dir,'Web'),salesDirectory:dir,createBridge,createLibrary});
 t.after(async()=>{await app.close();fs.rmSync(dir,{recursive:true,force:true})});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 t.after(()=>browser.close());
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const local='http://127.0.0.1:'+app.server.address().port;
 const code=fs.readFileSync(path.join(__dirname,'../orbita-vercel/codex-web.js'),'utf8').replaceAll('http://127.0.0.1:43818',local);
 for(const mode of ['guest','denied','allowed']){
   const ctx=await browser.newContext();
   await ctx.grantPermissions(['local-network-access'],{origin:site});
   await ctx.route('**/*',route=>{
     const url=route.request().url();
     if(url.startsWith(local+'/'))return route.continue();
     if(url===site+'/')return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><script>'+code+'</script><button onclick="window.job=window.OrbitaWeb.pair(window.account)">Entrar</button>'});
     return route.abort();
   });
   const page=await ctx.newPage();
   page.setDefaultTimeout(5500);
   await page.goto(site+'/');
   await page.evaluate(x=>window.account=x,mode==='guest'?null:randomUUID());
   const [popup]=await Promise.all([page.waitForEvent('popup'),page.getByText('Entrar').click()]);
   const remember=popup.locator('[name=remember]'),permit=popup.locator('[name=library]');
   assert.ok(await permit.isDisabled());await remember.check();await permit.check();await remember.uncheck();
   assert.ok(!await permit.isChecked());await remember.check();
   if(mode!=='denied')await permit.check();
   await popup.locator('button[type=submit]').click();
   await page.evaluate(async()=>{window.account=(await window.job).id});
   const op=(name,data={})=>page.evaluate(async({name,data})=>{
     const res=await window.OrbitaWeb.desk(window.account,name,data);
     return {status:res.status,...await res.json()};
   },{name,data});
   assert.equal((await op('status')).metaLibrary,mode==='allowed');
   if(mode==='denied'){
     const access=enable=>page.evaluate(value=>window.OrbitaWeb.libraryAccess(window.account,value),enable);
     assert.equal((await op('libraryAccess',{code:'forged',library:true})).status,403);
     const confirm=page.waitForEvent('popup');
     await page.evaluate(()=>{window.grant=window.OrbitaWeb.libraryAccess(window.account,true)});
     const panel=await confirm;
     await panel.getByRole('button',{name:'Permitir a Biblioteca da Meta'}).click();
     assert.equal(await page.evaluate(()=>window.grant),true);
     assert.equal((await op('status')).metaLibrary,true);
     assert.equal(await access(false),false);
     assert.equal((await op('status')).metaLibrary,false);
     assert.equal(await page.evaluate(()=>window.OrbitaWeb.remembered(window.account)),true);
   }
   const body={agent:'Automático',id:randomUUID(),chat:randomUUID(),model:'simulado',effort:'ultra',openLibrary:true,
      message:'Pesquise infoprodutos escalados com mais de 30 anúncios por mais de cinco dias. No Brasil e em Portugal, na Espanha.'};
   if(mode!=='allowed'){
     assert.equal((await op('send',body)).status,403);
     assert.equal((await op('refreshCreative',{id:'1000'})).status,403);
     assert.equal(opened.length,0);
   }else{
     const finish=async b=>{
       let r=await op('send',b);
       for(let k=0;k<60&&r.state==='running';k++)r=await op('run',{id:b.id});
       assert.equal(r.state,'done',r.error);
       return r;
     };
     await finish({...body,id:randomUUID(),chat:randomUUID(),openLibrary:false});
     assert.equal(opened.length,0);
     const r=await finish(body);
     assert.deepEqual(markets,['BR','PT','ES']);
     assert.equal(r.tasks.at(-1).offers.added,3);
     assert.equal((await op('refreshCreative',{id:'1000',url:'https://example.org/'})).status,400);
     assert.ok((await op('refreshCreative',{id:'1000'})).ok);
     assert.equal(closed.length,2);
   }
   await ctx.close();
 }
});
