'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const step=(name,yes,no)=>({name,objective:'Objetivo · '+name,copy:'Mensagem · '+name,metric:'Conversão · '+name,yes,no});
const q={title:'Coleção de verão',strategy:'Levar quem se interessou até o pedido.',
  steps:[step('Anúncio',2,3),step('Página do produto',4,3),step('Alternativa',4,null),step('Pedido',null,null)],
  economics:{price:100,cost:40,extras:[{name:'Bolsa',price:32,cost:6,rate:25},{name:'Cinto',price:20,cost:null,rate:10}]}};
q.steps[1].copy='</script><img src=x onerror=alert(1)><script>window.injected=true</script>';
test('Funil · duas rotas, cálculo decimal, campos ausentes, tema escuro e HTML offline sem requisições',async t=>{
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(local)?local:'playwright');
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const app=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'funil-ui-'));
  t.after(async()=>{await app.close();fs.rmSync(dir,{recursive:true,force:true})});
  const ctx=await app.newContext({offline:true,viewport:{width:780,height:1100}});
  const errors=[],external=[];
  ctx.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  async function open(){
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(3000);
    return page;
  }
  const page=await open();
  await page.setContent('<!doctype html><div id="mesa-codex"><div class="m-log"><article><div class="m-answer"><div class="orb-funil"></div></div></article></div></div>');
  for(const css of ['finish','atelier','mesa','funil']){
    const tag=await page.addStyleTag({path:path.join(__dirname,css+'.css')});
    if(css==='funil')await tag.evaluate(el=>el.id='orbita-funil-styles');
  }
  await page.addStyleTag({content:'#mesa-codex {display:block;width:740px;height:auto;overflow:visible} #mesa-codex .m-log{width:100%;margin:0}'});
  await page.addScriptTag({path:path.join(__dirname,'funil.js')});
  await page.evaluate(data=>{
    window.plan=data;
    OrbitaFunil.play(document.querySelector('.orb-funil'),data);
  },q);
  const txt=async(p,selector)=>(await p.locator(selector).innerText()).replace(/\s/g,'');
  const fits=async p=>assert(await p.locator('.orb-funil').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  async function paths(p){
    assert.equal(await p.locator('.fn-node').count(),4);
    assert.equal(await p.locator('.fn-link').count(),5);
    assert.equal(await p.locator('.fn-link.fn-lit').count(),2);
    await p.locator('.fn-yes').click();
    assert.equal(await p.locator('.fn-copy').innerText(),q.steps[1].copy);
    assert.equal(await p.locator('img').count(),0);
    await p.locator('.fn-no').click();
    assert.equal(await p.locator('.fn-metric').innerText(),q.steps[2].metric);
    await p.locator('.fn-no').click();
    assert.equal(await p.locator('.fn-name').innerText(),'Percurso encerrado');
    await p.locator('.fn-back').click();
    assert.equal(await p.locator('.fn-name').innerText(),'Alternativa');
    await p.locator('.fn-node[data-step="4"]').click();
    assert.equal(await p.locator('.fn-restart').count(),1);
    await p.locator('.fn-reset').click();
    assert.equal(await p.locator('.fn-name').innerText(),'Anúncio');
    assert.equal(await p.evaluate(()=>!!window.injected),false);
  }
  await paths(page);
  await page.locator('.fn-sim summary').click();
  assert.equal(await txt(page,'.fn-ticket'),'R$110,00');
  assert.equal(await txt(page,'.fn-margin'),'—');
  await page.locator('.fn-extra .fn-cost').last().fill('10,00');
  assert.equal(await txt(page,'.fn-margin'),'R$67,50');
  await page.locator('.fn-extra .fn-rate').first().fill('100.1');
  assert.equal(await txt(page,'.fn-ticket'),'—');
  await page.locator('.fn-extra .fn-rate').first().fill('12.345');
  await page.locator('.fn-extra .fn-price').first().fill('1.000,00');
  assert.equal(await txt(page,'.fn-ticket'),'R$225,45');
  assert.equal(await txt(page,'.fn-margin'),'R$183,71');
  await page.locator('.fn-base .fn-cost').fill('250');
  assert.equal(await txt(page,'.fn-margin'),'-R$26,29');
  await page.locator('.fn-base .fn-price').fill('');
  assert.equal(await txt(page,'.fn-ticket'),'—');
  await page.locator('.fn-restore').click();
  assert.equal(await txt(page,'.fn-margin'),'—');
  await page.locator('.fn-extra .fn-cost').last().fill('0');
  assert.equal(await txt(page,'.fn-margin'),'R$68,50');
  await fits(page);
  const exported=await page.evaluate(async()=>{
    let link;
    OrbitaFunil.save(window.plan,(name,url)=>{link={name,url}});
    const html=await(await fetch(link.url)).text();
    URL.revokeObjectURL(link.url);
    return {name:link.name,html};
  });
  assert.equal(exported.name,'funil-colecao-de-verao.html');
  assert.deepEqual(await page.evaluate(()=>window.plan),q);
  await page.evaluate(()=>{document.documentElement.dataset.theme='dark';document.getElementById('mesa-codex').style.width='285px'});
  await fits(page);
  const file=path.join(dir,exported.name);
  fs.writeFileSync(file,exported.html);
  const offline=await open();
  await offline.setViewportSize({width:300,height:900});
  await offline.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
  await offline.goto(pathToFileURL(file).href);
  await paths(offline);
  await offline.locator('.fn-sim summary').click();
  assert.equal(await txt(offline,'.fn-margin'),'R$68,50');
  await fits(offline);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
