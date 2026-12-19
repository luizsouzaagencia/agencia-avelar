'use strict';
// Exercise the packaged app in a temporary local account. No request reaches
// Meta, Codex, the CDN or the user's running service.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events'),{spawn}=require('node:child_process');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate}=require('./check-navigation.cjs');
const app=path.resolve(__dirname,'../../outputs/Orbita-Mac');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-download-'));
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs'),port=String(51800+Math.floor(Math.random()*600));
const env={...process.env,ORBITA_PORT:port,ORBITA_META_BROWSER:'1'};
for(const k of Object.keys(env))if(/^(?:ORBITA_(?:IG_|FB_|META_(?!BROWSER))|FIREBASE_|SHOPIFY_|OPENAI_)/.test(k))delete env[k];
const origin='http://127.0.0.1:'+port,id='933001456';
const videoUrl='https://video.xx.fbcdn.net/v/t42/real.mp4',imageUrl='https://scontent.xx.fbcdn.net/a.jpg';
// A short, two-colour H.264 clip recorded locally with MediaRecorder.
const mp4=Buffer.from('AAAAJGZ0eXBpc29tAAACAGlzb21pc282aXNvMmF2YzFtcDQxAAACym1vb3YAAAB4bXZoZAEAAAAAAAAA50UI9AAAAADnRQj0AAAD6AAAAAAAAAEDAAEAAAEAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAIidHJhawAAAGh0a2hkAQAAAwAAAADnRQj0AAAAAOdFCPQAAAABAAAAAAAAAAAAAAEDAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAgAAAAIAAAAAABsm1kaWEAAAAsbWRoZAEAAAAAAAAA50UI9AAAAADnRQj0AAB1MAAAAAAAAAEDVcQAAAAAAC1oZGxyAAAAAAAAAAB2aWRlAAAAAAAAAAAAAAAAVmlkZW9IYW5kbGVyAAAAAVFtaW5mAAAAFHZtaGQAAAABAAAAAAAAAAAAAAAlZGluZgAAAB1kcmVmAAAAAAAAAAEAAAANdXJsIAAAAAEAAAABEHN0YmwAAAAQc3RzYwAAAAAAAAAAAAAAEHN0dHMAAAAAAAAAAAAAABRzdHN6AAAAAAAAAAAAAAAAAAAAEHN0Y28AAAAAAAAAAAAAAMRzdHNkAAAAAAAAAAEAAAC0YXZjMQAAAAAAAAABAAAAAQAAAAAAAAAAAAAAAAAgACAASAAAAEgAAAAAAAAAAQtBVkMxIENvZGluZwAAAAAAAAAAAAAAAAAAAAAAAAAAABj//wAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAAAAAAAAAAAAACdhdmNDAULAFf/hABBnQsAVjGiUm4CGgIPCIRqAAQAEaM48gAAAABNjb2xybmNseAABAA0AAYAAAAAobXZleAAAACB0cmV4AAAAAAAAAAEAAAABAAAAAAAAAAAAAAAAAAAAcG1vb2YAAAAQbWZoZAAAAAAAAAABAAAAWHRyYWYAAAAUdGZoZAACACAAAAABAQEAAAAAABR0ZmR0AQAAAAAAAAAAAAAAAAAAKHRydW4BAAMFAAAAAgAAAHgCAAAAAAAahAAAAB4AAAPnAAAAYAAAAIZtZGF0AAAAGmW4AAQJ///4IooAAgU+OAAIDMcAAQ3JOuvAAAAAXGHgAH5An+FIoAAgAxQABABigACADFAAEAGKAAIAMUAAQAYoAAgAxQABABigACADFAAEAGKAAIAMUAAQAYoAAgAxQABABigACADFAAEAGOAAIi0cAAQ9cTiueR5/AAAATG1mcmEAAAA0dGZyYQEAAAAAAAABAAAAPwAAAAEAAAAAAAAAAAAAAAAAAALuAAAAAQAAAAEAAAABAAAAEG1mcm8AAAAAAAAATA==','base64');
const poster=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=','base64');
const stub=path.join(tmp,'fixture.cjs'),log=path.join(tmp,'calls');
const sample={id,page:'Ateliê Teste',title:'Camisa de linho',format:'VIDEO',active:true,days:10,variants:4,imageUrl,
  country:'US',pageId:'7401001',storeAds:145,snapshot:new Date().toISOString().slice(0,10),
  sourceUrl:'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id=7401001'};
fs.writeFileSync(path.join(tmp,'video.mp4'),mp4);
fs.writeFileSync(stub,`
const fs=require('node:fs'),path=require('node:path');
const fixture=`+JSON.stringify({id,sample,videoUrl,imageUrl,log})+`;
const log=s=>fs.appendFileSync(fixture.log,s+'\\n');
let downloads=0;
global.fetch=async(url,opts)=>{
  if(String(url)!==fixture.videoUrl||opts?.credentials!=='omit'||opts?.redirect!=='error'){
    log('unexpected');throw Error('Rede desativada.');
  }
  log('mp4');
  // A stale media URL sometimes returns its JPEG cover. It must not download.
  if(!downloads++)return new Response('cover',{headers:{'content-type':'image/jpeg'}});
  return new Response(fs.readFileSync(path.join(__dirname,'video.mp4')),{headers:{'content-type':'video/mp4'}});
};
require(path.resolve('codex-bridge.cjs')).createBridge=()=>({
  status:async()=>({ready:true,models:[{id:'gpt-6.3-astra',efforts:['ultra']}]}),
  run:async()=>{log('unexpected');throw Error('Sem modelo.')},close(){}
});
require(path.resolve('meta-browser.cjs')).createLibrary=()=>({
  async refresh(row,{signal}={}){
    if(row.id!==fixture.id||signal?.aborted)throw Error('Oferta inválida.');
    log('refresh');
    return {id:row.id,format:'VIDEO',videoUrl:fixture.videoUrl,imageUrl:fixture.imageUrl,creativeVerified:true};
  },close(){}
});
const mod=require(path.resolve('ofertas.cjs')),createOffers=mod.createOffers;
mod.createOffers=db=>{
  const api=createOffers(db),list=api.list;
  let seeded=false;
  api.list=(owner,query)=>{
    if(!seeded){api.add(owner,{rows:[fixture.sample]},{source:'web'});seeded=true}
    return list(owner,query);
  };
  return api;
};`);
const server=spawn(process.execPath,['-r',stub,'local-server.cjs'],{cwd:app,env,stdio:['ignore','pipe','inherit']});
let browser;
async function main(){
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Servidor da conta de teste não iniciou.')})]);
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:920}});
  const errors=[],blocked=[],downloads=[],requests=[];
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('download',d=>downloads.push(d.suggestedFilename()));
  await page.context().route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin){
      if(url.pathname==='/api/desk/downloadCreative')requests.push([req.method(),req.postDataJSON()]);
      return route.continue();
    }
    if(req.url()===imageUrl)return route.fulfill({status:403,body:'expired'});
    if(req.url()===videoUrl){blocked.push('CDN de vídeo');return route.abort()}
    blocked.push(url.origin);return route.abort();
  });
  await page.goto(origin+'/#local='+device.ticket());
  await page.locator('.m-link .ready').waitFor({state:'attached'});
  await navigate(page,'minerador');
  const card=page.locator('#view-minerador [data-oferta="'+id+'"]');
  const download=card.locator('[data-download-creative]');
  const refresh=card.locator('[data-refresh-creative]');
  const status=card.locator('[data-creative] [role=status]');
  await card.waitFor();
  assert.equal(await download.count(),0,'A capa de um vídeo não é o arquivo original.');
  await refresh.click();
  await download.waitFor();
  assert.match(await download.innerText(),/MP4/i);
  await download.click();
  await status.filter({hasText:/indisponível/i}).waitFor();
  assert.equal(await download.isEnabled(),true);
  assert.deepEqual(downloads,[],'O servidor não deve devolver a capa como MP4.');
  const [file]=await Promise.all([page.waitForEvent('download'),download.click()]);
  const name='criativo-'+id+'.mp4';
  assert.equal(file.suggestedFilename(),name);
  const saved=path.join(tmp,name);
  await file.saveAs(saved);
  assert.deepEqual(fs.readFileSync(saved),mp4);
  await status.filter({hasText:/Download iniciado/i}).waitFor();
  assert.deepEqual(downloads,[name]);
  assert.deepEqual(requests,[['POST',{id}],['POST',{id}]]);
  assert.deepEqual(fs.readFileSync(log,'utf8').trim().split('\n'),['refresh','mp4','mp4']);
  const watch=card.locator('[data-watch]');
  await watch.click();
  const dialog=page.locator('.of-preview[open]');
  const video=dialog.locator('video');
  await video.waitFor();
  await page.waitForFunction(()=>document.querySelector('.of-preview video')?.readyState>=2);
  const src=await video.getAttribute('src');
  assert.match(src,/^blob:/);
  assert.equal(await video.evaluate(v=>v.videoWidth),32);
  const [again]=await Promise.all([page.waitForEvent('download'),dialog.locator('[data-download-creative]').click()]);
  await again.saveAs(saved+'-2');
  assert.deepEqual(fs.readFileSync(saved+'-2'),mp4);
  assert.equal(requests.length,3,'A prévia aberta compartilha o MP4 com o botão de baixar.');
  await dialog.locator('[data-close]').click();
  await dialog.waitFor({state:'hidden'});
  assert.equal(await page.locator('.of-preview video').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  console.log('Download testado · atualização na Meta simulada, capa recusada, falha recuperável e MP4 original conferido.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{recursive:true,force:true});
});
