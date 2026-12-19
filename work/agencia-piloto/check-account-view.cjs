const {signOut}=require('./check-navigation.cjs');
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async()=>{
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'orbita-teste-conta-'));
  const [js, css] = await Promise.all(['account-view.js','account.css'].map(file=>fs.readFile(path.join(__dirname,file),'utf8')));
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}${css}</style><section id="account-screen"></section><div id="orbita-shell" hidden><div id="account-menu" hidden><span id="account-badge"></span><button id="account-logout">Sair</button></div><div id="conteudo"></div><dialog id="preview-dialog">Peça privada</dialog></div><script>${js}</script><script>
    const el=id=>document.getElementById(id);
    window.entered=[];
    OrbitaAccount.start({onEnter:async a=>{
      entered.push(a);if(window.holdInit)await new Promise(ok=>window.releaseInit=ok);
      if(sessionStorage.getItem('failInit')){sessionStorage.removeItem('failInit');throw Error('teste');}
      el('conteudo').textContent=a?.name||'Demo';
    },onLeave:()=>{sessionStorage.setItem('limpou','sim');el('conteudo').textContent='';}});
  </script></html>`;
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const origin='http://127.0.0.1:49671';
    const ctx=await browser.newContext({viewport:{width:1280,height:800}});
    const accounts=[{id:'uid-1',name:'Alice Diniz',email:'alice@exemplo.com'},{id:'uid-2',name:'Bruno',email:'bruno@exemplo.com'}];
    const routes=[], errors=[];
    let session=null, unavailable=true;
    ctx.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
    await ctx.route(origin+'/**',async route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.pathname==='/') return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(!url.pathname.startsWith('/api/account'))throw Error(url.pathname);
      routes.push(url.pathname);
      if(unavailable){unavailable=false;return route.fulfill({status:503,json:{error:'Serviço temporariamente indisponível.'}});}
      if(url.pathname==='/api/account')return route.fulfill({json:{account:session}});
      assert.equal(req.method(),'POST');
      const data=req.postDataJSON();
      if(url.pathname.endsWith('register')){
        assert.equal(data.name,'Alice Diniz');assert.equal(data.password,'segredo valido 123');
        session=accounts[0];
      }else if(url.pathname.endsWith('login')){
        if(data.password!=='segredo valido 123')return route.fulfill({status:401,json:{error:'E-mail ou senha incorretos.'}});
        session=accounts.find(a=>a.email===data.email);
      }else if(url.pathname.endsWith('logout')){
        assert.equal(req.headers()['x-orbita-account'],session.id);
        session=null;
      }
      return route.fulfill({json:{account:session}});
    });
    const show=(p,id)=>p.locator('#'+id).waitFor({state:'visible'});
    const page=await ctx.newPage();page.setDefaultTimeout(6000);
    await page.goto(origin);await show(page,'account-retry');
    assert(await page.locator('#orbita-shell').isHidden());
    await page.locator('#account-retry').click();await show(page,'account-form');
    await page.locator('#account-submit').click();
    assert(await page.locator('#account-email-error').isVisible());
    assert(await page.locator('#account-password-error').isVisible());
    await page.locator('#account-switch').click();
    await page.locator('#account-name').fill(accounts[0].name);await page.locator('#account-email').fill(accounts[0].email);
    await page.locator('#account-name').fill('🪵'.repeat(101));
    await page.locator('#account-password').fill('🔒'.repeat(11));await page.locator('#account-submit').click();
    assert.match(await page.locator('#account-name-error').innerText(),/100/);
    assert.match(await page.locator('#account-password-error').innerText(),/12 a 128/);
    assert.equal(routes.filter(r=>r.endsWith('register')).length,0);
    await page.locator('#account-name').fill(accounts[0].name);
    await page.locator('#account-password-toggle').click();assert.equal(await page.locator('#account-password').getAttribute('type'),'text');
    await page.locator('#account-password-toggle').click();assert.equal(await page.locator('#account-password').getAttribute('type'),'password');
    await page.locator('#account-password').fill('');
    await page.screenshot({path:path.join(dir,'desktop.png')});
    for(const width of [320,375]) {
      await page.setViewportSize({width,height:740});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert(await page.locator('#account-switch').isVisible());
    }
    await page.screenshot({path:path.join(dir,'mobile.png')});
    const second=await ctx.newPage();second.setDefaultTimeout(6000);await second.goto(origin);await show(second,'account-form');
    await page.evaluate(()=>window.holdInit=true);
    await page.locator('#account-password').fill('segredo valido 123');await page.locator('#account-submit').click();
    await page.waitForFunction(()=>window.releaseInit);
    assert(await page.locator('#orbita-shell').isHidden());
    assert.equal(await page.evaluate(()=>OrbitaAccount.current().id),'uid-1');
    await page.evaluate(()=>releaseInit());await show(page,'orbita-shell');
    await show(second,'orbita-shell');assert.equal(await second.locator('#account-badge').innerText(),accounts[0].name);
    assert.equal(routes.filter(r=>r.endsWith('register')).length,1);
    await page.locator('#preview-dialog').evaluate(dialog=>dialog.showModal());
    await signOut(second);await show(second,'account-form');await show(page,'account-form');
    assert(!await page.locator('#preview-dialog').evaluate(d=>d.open));
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('limpou')),'sim');
    assert(await page.locator('#orbita-shell').isHidden());
    await page.locator('#account-email').fill(accounts[0].email);await page.locator('#account-password').fill('incorreta');
    await page.locator('#account-submit').click();await page.locator('#account-message').filter({hasText:/incorretos/}).waitFor();
    await page.locator('#account-password').fill('segredo valido 123');await page.locator('#account-password').press('Enter');
    await show(page,'orbita-shell');await show(second,'orbita-shell');
    session=accounts[1];
    await page.evaluate(()=>{const bc=new BroadcastChannel('orbita-account-change');bc.postMessage('revalidar');bc.close();});
    await page.waitForFunction(()=>document.getElementById('account-badge').textContent==='Bruno');
    await second.waitForFunction(()=>document.getElementById('account-badge').textContent==='Bruno');
    assert.equal(await page.locator('#conteudo').innerText(),'Bruno');
    session=null;await page.evaluate(()=>{void OrbitaAccount.expired();});
    await show(page,'account-form');await show(second,'account-form');
    session=accounts[0];await page.evaluate(()=>sessionStorage.setItem('failInit','1'));await page.reload();
    await show(page,'account-retry');assert(await page.locator('#orbita-shell').isHidden());
    await page.locator('#account-retry').click();await show(page,'orbita-shell');
    const offlineFile=path.join(dir,'offline.html');await fs.writeFile(offlineFile,html);
    const offline=await ctx.newPage();const before=routes.length;await offline.goto(pathToFileURL(offlineFile).href);await show(offline,'orbita-shell');
    assert.equal(await offline.locator('#conteudo').innerText(),'Demo');
    assert.equal(await offline.locator('#account-menu').isHidden(),true);
    assert.deepEqual(await offline.evaluate(()=>entered),[null]);
    assert.equal(routes.length,before);assert.deepEqual(errors,[]);
    console.log('Conta: cadastro, login, espera do workspace, 401, recuperação do serviço, troca de conta, limpeza entre duas abas, logout, file:// e telas de 320/375/1280 pixels passaram.');
  }finally{
    await browser.close();
    if(process.env.ORBITA_KEEP_ACCOUNT_SCREENSHOTS) console.log('Capturas do teste:',dir);
    else await fs.rm(dir,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
