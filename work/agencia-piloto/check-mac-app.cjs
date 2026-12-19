'use strict';
// Exercise the packaged app, including the local session, desk and files.
// Redirect the home used by file operations. Native launches are disabled.
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-mac-panel-')),home=path.join(tmp,'home');
const port=String(46500+Math.floor(Math.random()*200)),out=path.resolve(__dirname,'../../outputs');
const live=process.env.ORBITA_REAL==='mac-app';
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs');
const env={...process.env,ORBITA_PORT:port,ORBITA_TEST_HOME:home};
for(const key of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|SHOPIFY_|FIREBASE_)/.test(key))delete env[key];
fs.mkdirSync(path.join(home,'Documents','Selecao'),{recursive:true});
const target=path.join(home,'Documents','Órbita','Campanha','briefing.txt');
const shim=path.join(tmp,'test.cjs');
fs.writeFileSync(shim,`
const path=require('node:path');
const desk=require(path.resolve('mesa.cjs')), original=desk.createDesk;
const {createApps}=require(path.resolve('mac-apps.cjs'));
const home=process.env.ORBITA_TEST_HOME;
desk.createDesk=options=>original({...options,macOptions:{home,chooser:async()=>path.join(home,'Documents','Selecao'),
  apps:opts=>{const driver=createApps(opts);return {...driver,execute:a=>{
    if(a.type!=='system'||a.info!=='version')throw Error('Native apps disabled in tests');
    return driver.execute(a);
  }}}
}});
if(process.env.ORBITA_REAL!=='mac-app'){
  const mod=require(path.resolve('codex-bridge.cjs'));
  const model='gpt-6.3-astra';
  mod.createBridge=()=>({status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
    async run({effort,prompt}){
      if(!prompt.includes('Coleção Nascente'))throw Error('Pedido inválido');
      return {model,effort,text:JSON.stringify({actions:[{type:'mkdir',path:'Órbita/Campanha'},
        {type:'write',path:'Órbita/Campanha/briefing.txt',text:'Coleção Nascente'},
        {type:'list',path:'Órbita/Campanha'},{type:'system',info:'version'}]})};
    },close(){}});
}
`);
const server=spawn(process.execPath,['-r',shim,'local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']});
const errors=[];
let browser,page;
const el=q=>page.locator(q).first(),btn=key=>el('#mesa-codex [data-act="'+key+'"]');
const visible=q=>el(q).waitFor({state:'visible'});
const pic=name=>page.screenshot({path:live?path.join(out,'Orbita-Meu-Mac-'+name+'.png'):path.resolve(__dirname,'../mac-'+name+'.png')});
const message='No meu Mac, crie uma pasta chamada Campanha na pasta Órbita. Dentro dela crie briefing.txt com o texto exato “Coleção Nascente”. Liste os arquivos de Campanha e consulte a versão do macOS.';
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  page=await browser.newPage({viewport:{width:1440,height:950}});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/#local='+device.ticket());
  await visible('.m-link .ready');
  await btn('mac-menu').click();await visible('.mac-sample');
  if(!live){
    await btn('choose').click();await visible('.mac-menu [data-act=clear]');
    assert.match(await el('.mac-folder').innerText(),/Selecao/);
    await btn('clear').click();
    await page.locator('.mac-menu [data-act=clear]').waitFor({state:'hidden'});
  }
  await el('.mac-sample').click();
  const box=el('.m-box textarea');
  assert.match(await box.inputValue(),/bateria/);
  assert.equal(await el('#m-choice-0').inputValue(),'Meu Mac');
  await el('#m-choice-0').selectOption('Automático');
  await box.fill(message);
  await btn('send').click();
  const review='.mac-card[data-mac-state=review]';
  await page.waitForSelector(review+',.m-failure',{timeout:live?180000:8000});
  await visible(review);
  assert(!fs.existsSync(path.dirname(target)));
  await el('.mac-preview summary').click();
  const titles=await page.locator(review+' li strong').allTextContents();
  console.log(titles);
  assert.deepEqual(titles.map(t=>t.split(' ')[0]),['Criar','Criar','Listar','Consultar']);
  assert.match(titles[3],/versão do macOS/);
  assert.equal((await el('.mac-preview pre').innerText()).trim(),'Coleção Nascente');
  await pic('Previa');
  await page.reload();await visible(review);
  assert(!fs.existsSync(path.dirname(target)));
  await btn('mac-yes').click();
  await visible('.mac-card[data-mac-state=done]');
  assert.match(await el('.mac-card').innerText(),/macOS \d/);
  assert.equal(fs.readFileSync(target,'utf8').trim(),'Coleção Nascente');
  await pic('Resultado');
  await page.setViewportSize({width:390,height:844});
  await visible('.mac-card');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
  assert.equal(await el('.mac-card').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
  if(!live){
    await box.fill(message);await btn('send').click();await visible(review);
    await pic('celular');
    await btn('mac-no').click();await visible('.mac-card[data-mac-state=cancelled]');
    assert.equal(fs.readFileSync(target,'utf8').trim(),'Coleção Nascente');
  }
  assert.deepEqual(errors,[]);
  console.log('OK',live?'Codex conectado':'planejador de teste','· prévia, recarga, confirmação, arquivo, versão e tela estreita');
}
main().catch(async e=>{console.error(e,errors);process.exitCode=1;if(page)await pic('falha').catch(()=>{})}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
