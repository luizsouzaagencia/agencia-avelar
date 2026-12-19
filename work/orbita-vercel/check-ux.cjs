'use strict';

// Run against the final bundled HTML, without an authenticated external service or external traffic.
// ORBITA_QA_SCREENSHOTS can point to a private temporary directory for visual inspection.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
let chromium;
try {({chromium}=require('playwright'));} catch {({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}
const production=process.argv[2]==='--online';
const html=fs.readFileSync(production?path.join(__dirname,'public/index.html'):(process.argv[2]||path.join(__dirname,'public/index.html')),'utf8');
const base='http://127.0.0.1:43989';
const views=['sales','chat','catalog','brand','instagram','agents'];
const widths=[1440,1024,390,360];
const images=process.env.ORBITA_QA_SCREENSHOTS;
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-ux-'));
if(images) fs.mkdirSync(images,{recursive:true});
const pause=()=>{let release;const wait=new Promise(done=>{release=done;});return {wait,release};};
const focused=(page,selector)=>page.evaluate(s=>document.activeElement?.matches(s),selector);
const inView=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Há rolagem horizontal da página');
const hold=p=>p.locator('#mobile-nav-toggle');
async function shot(page,width,label) {
  if(images) await page.screenshot({path:path.join(images,'orbita-ux-'+width+'-'+label+'.png'),animations:'disabled'});
}

async function go(page,view) {
  const toggle=hold(page);
  if(await toggle.isVisible() && await toggle.getAttribute('aria-expanded')!=='true') await toggle.click();
  const control=page.locator('#main-nav [data-view="'+view+'"]');
  await control.click();
  await page.locator('#view-'+view).waitFor();
  assert.equal(await control.getAttribute('aria-current'),'page');
  assert.equal(await page.locator('.view:visible').count(),1);
  assert.equal(await page.locator('#main-nav [aria-current="page"]').count(),1);
  if(await toggle.isVisible()) assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await inView(page);
}

async function verifyMenu(page,width) {
  const toggle=hold(page),nav=page.locator('#main-nav');
  assert.deepEqual((await nav.locator('[data-view]').evaluateAll(items=>items.map(i=>i.dataset.view))).sort(),[...views].sort());
  if(width<=390) assert.ok(await toggle.isVisible(),'Menu compacto ausente no celular');
  if(!await toggle.isVisible()) {assert.ok(await nav.isVisible());return;}
  assert.deepEqual((await toggle.getAttribute('aria-controls')).split(/\s+/).sort(),['main-nav','workspace-summary']);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await nav.isHidden() || await nav.evaluate(n=>n.inert || n.closest('[inert]')));
  await toggle.focus();await page.keyboard.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert.ok(await nav.isVisible());
  assert.ok(await page.locator('#app-header').evaluate(h=>h.hasAttribute('data-menu-open')),'Sem estado público de abertura no cabeçalho');
  await nav.locator('[data-view=brand]').focus();await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.ok(await focused(page,'#mobile-nav-toggle'),'Escape precisa devolver foco ao menu');
  await toggle.press('Space');assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await shot(page,width,'menu');
  await nav.locator('[data-view=chat]').press('Enter');await page.locator('#view-chat').waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await page.evaluate(()=>!document.activeElement.closest('[hidden],[inert]')),'Foco caiu dentro de uma região escondida após navegar');
}

async function matrix(browser,width) {
  let step='início';
  const pageErrors=[],outsiders=[],otherRequests=[];
  const context=await browser.newContext({viewport:{width,height:width>=1000?900:844},hasTouch:width===360,isMobile:width===360,reducedMotion:'reduce',acceptDownloads:true});
  const identity={id:crypto.randomUUID(),name:'Teste de interface',email:'qa-'+width+'@example.com'};
  const password='Senha sintética sólida 2026';
  const gate=pause();let holdCopy=true,copyReached=false,logged=false;
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base) {outsiders.push(url.origin);return route.abort();}
    const send=body=>route.fulfill({json:body});
    if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(url.pathname==='/api/account')return send({account:logged?identity:null});
    if(['/api/account/register','/api/account/login'].includes(url.pathname)) {
      const d=route.request().postDataJSON();assert.equal(d.email,identity.email);assert.equal(d.password,password);
      logged=true;return send({account:identity});
    }
    if(url.pathname==='/api/account/logout'){logged=false;return send({account:null});}
    if(url.pathname==='/api/status')return send({ready:true,model:'fixture',provider:'openai',service:'orbita-local',accountRequired:true,authenticated:logged});
    const d=route.request().method()==='POST'?route.request().postDataJSON():null;
    if(url.pathname==='/api/chat')return send({model:'fixture',action:d.contextId?'revise':'create',answer:'Vou preparar a peça.',brief:d.message,draftId:d.contextId||''});
    if(url.pathname==='/api/compose') {
      copyReached=true;
      if(holdCopy)await gate.wait;
      return send({model:'fixture',edits:d.drafts.map((draft,index)=>({index,headline:draft.heading,body:draft.copy,cta:draft.cta,slides:[]}))});
    }
    if(url.pathname==='/api/design')return send({model:'fixture',designs:d.drafts.map((draft,index)=>({index,layout:'editorial',position:'direita',reason:'Organização editorial para uma faixa horizontal.'}))});
    otherRequests.push(url.pathname);return route.fulfill({status:404,body:''});
  });
  const page=await context.newPage();page.setDefaultTimeout(7000);
  await page.addInitScript(()=>window.addEventListener('message',e=>{if(e.data?.type==='orbita:globe-view')window.uxSales=e.data.view;}));
  page.on('pageerror',e=>pageErrors.push(e.message));
  const state=()=>page.evaluate(id=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+id)),identity.id);
  try {
    step='login e cadastro';
    await page.goto(base);await page.locator('#account-form').waitFor();
    assert.ok(await page.locator('#orbita-shell').isHidden());await inView(page);await shot(page,width,'login');
    await page.locator('#account-submit').press('Enter');
    assert.ok(await page.locator('#account-email-error').isVisible());assert.ok(await focused(page,'#account-email'));
    await page.locator('#account-switch').press('Enter');await page.locator('#account-name').fill(identity.name);
    await page.locator('#account-email').fill(identity.email);await page.locator('#account-password').fill(password);
    const show=page.locator('#account-password-toggle');await show.press('Space');
    assert.equal(await page.locator('#account-password').getAttribute('type'),'text');
    await show.press('Space');
    assert.equal(await page.locator('#account-password').getAttribute('type'),'password');
    await page.locator('#account-submit').click();await page.locator('#orbita-shell').waitFor();
    step='atalho de teclado';
    const skip=page.locator('.skip-link');await skip.focus();await skip.press('Enter');
    assert.ok(await focused(page,'#workspace-content'),'Pular navegação precisa levar o foco ao conteúdo');
    step='menu e navegação';await verifyMenu(page,width);
    for(const key of views) {
      await go(page,key);
      if(key==='sales') {
        const canvas=page.frameLocator('#sales-globe').locator('[data-earth]');
        await canvas.waitFor();
        await canvas.evaluate(c=>new Promise((resolve,reject)=>{
          const until=performance.now()+7000;
          const painted=()=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
            let opaque=0,transparent=0;
            for(let i=3;i<p.length;i+=100) {
              if(p[i]===255)opaque++;
              else if(p[i]===0)transparent++;
            }
            if(opaque>100 && transparent>100)return resolve();
            if(performance.now()>until)return reject(Error('Globo vazio'));
            requestAnimationFrame(painted);};painted();
        }));
      }
      await shot(page,width,key);
    }
    step='Vendas e globo';await go(page,'sales');
    const globe=page.frameLocator('#sales-globe');await globe.locator('[data-country]').selectOption('JP');
    assert.match(await globe.locator('[data-selection]').innerText(),/Japão/i);
    await globe.locator('[data-zoom-in]').click();
    if(await hold(page).isVisible()) {
      await hold(page).click();
      assert.equal(await page.locator('#sales-globe').count(),0,'O menu precisa receber o clique sem o iframe por cima');
      await page.keyboard.press('Escape');
      await globe.locator('[data-country] option[value=JP]').waitFor({state:'attached'});
      await page.waitForFunction(()=>window.uxSales?.iso==='JP');
      await globe.locator('[data-selection]').filter({hasText:/Japão/}).waitFor();
      await hold(page).click();
      await page.locator('#main-nav [data-view=brand]').click();
      await page.locator('#view-brand').waitFor();
      await go(page,'sales');
      await globe.locator('[data-selection]').filter({hasText:/Japão/}).waitFor();
    }
    const bounds=await globe.locator('canvas[data-earth]').boundingBox();
    assert.ok(bounds && bounds.width>130 && bounds.x>=-1 && bounds.x+bounds.width<=width+1,'Canvas fora da janela');
    step='configuração de marca';await go(page,'brand');
    await page.locator('#brand-name').fill('Linha do Horizonte');
    await page.locator('#brand-handle').fill('@inválido!!');
    await page.locator('#brand-form [type=submit]').click();
    assert.equal(await page.locator('#brand-handle').getAttribute('aria-invalid'),'true');
    assert.ok(await focused(page,'#brand-handle'));
    await page.locator('#brand-handle').fill('linhadohorizonte');
    await page.locator('#brand-form [type=submit]').click();
    await page.locator('#brand-feedback').filter({hasText:/salva/i}).waitFor();
    assert.equal((await state()).brand.handle,'@linhadohorizonte');
    step='Instagram';await go(page,'instagram');
    await page.locator('#prepare-profile').press('Enter');await page.locator('#view-chat').waitFor();
    assert.match(await page.locator('#chat-input').inputValue(),/Instagram/i);
    assert.ok(await focused(page,'#chat-input'));
    const agent=page.getByRole('combobox',{name:'Agente',exact:true});
    assert.ok(await agent.isVisible());
    assert.deepEqual(await agent.locator('option').evaluateAll(options=>options.map(option=>option.value)),
      ['','Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo']);
    assert.equal(await page.locator('#view-chat .activity').getByText('Entregas',{exact:true}).count(),0);
    const picker=await agent.boundingBox(), sendButton=await page.locator('#send').boundingBox();
    assert.ok(picker.x+picker.width<=sendButton.x || picker.y+picker.height<=sendButton.y,
      'O seletor de agentes deve ficar livre do botão de envio');
    step='envio e atividade';const phrase='Crie um banner para a minha loja de roupas.';
    await page.locator('#chat-input').fill(phrase);await page.locator('#send').click();
    const timeout=Date.now()+5000;while(!copyReached && Date.now()<timeout)await new Promise(r=>setTimeout(r,20));assert.ok(copyReached,'Copy não iniciou');
    assert.ok(await page.locator('#cancel-run').isVisible());assert.ok(await page.locator('#send').isDisabled());
    await go(page,'agents');const copy=page.locator('#constellation .agent-row[data-agent="Copy"]');
    await copy.press('Enter');
    if(width<=900) {
      assert.ok(await focused(page,'#agent-details'));
      await page.locator('#agent-details [data-agent-map-back]').press('Enter');
    }
    assert.ok(await focused(page,'#constellation [data-agent="Copy"]'));
    assert.match(await copy.innerText(),/execução/i);assert.equal(await page.locator('#agent-details h2').innerText(),'Copy');
    await shot(page,width,'agentes-trabalhando');
    const layoutTools=page.locator('#agent-map-controls');
    if(await layoutTools.isVisible()) {
      const map=page.locator('#constellation');await map.scrollIntoViewIfNeeded();
      if(width>390) {
        const origin=await map.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          for(let y=rect.top+20;y<Math.min(innerHeight,rect.bottom)-20;y+=18) for(let x=rect.left+35;x<rect.right-65;x+=18) {
            const hit=document.elementFromPoint(x,y);
            if(hit && el.contains(hit) && !hit.closest('button,a'))return {x,y};
          }
        });
        assert.ok(origin,'Sem área para arrastar a constelação');
        const marker=map.locator('[data-agent="Pesquisa"] .agent-icon');
        const before=await marker.boundingBox();
        await page.mouse.move(origin.x,origin.y);await page.mouse.down();
        await page.mouse.move(origin.x+40,origin.y+24,{steps:6});await page.mouse.up();
        const after=await marker.boundingBox();
        assert.ok(Math.hypot(after.x-before.x,after.y-before.y)>3,'O arraste deve girar o agente na órbita');
      }
      await layoutTools.locator('[data-orbit-zoom="1"]').click();
      assert.notEqual(await layoutTools.locator('[data-orbit-scale]').innerText(),'100%');
      await layoutTools.locator('[data-orbit-reset]').click();assert.equal(await layoutTools.locator('[data-orbit-scale]').innerText(),'100%');
    }
    const list=page.locator('#agent-mobile-list');
    if(await list.isVisible()) {
      await list.locator('[data-agent="Design"]').press('Enter');
      assert.equal(await page.locator('#agent-details h2').innerText(),'Design');
      assert.ok(await focused(page,'#agent-details'));
      await page.locator('#agent-details [data-agent-map-back]').press('Enter');
      assert.ok(await focused(page,'#agent-mobile-list [data-agent="Design"]'));
    }
    holdCopy=false;gate.release();
    await go(page,'chat');
    await page.locator('#messages [data-draft]').waitFor();
    step='revisão';const card=page.locator('#messages [data-draft]').first();const firstId=await card.getAttribute('data-draft');
    await card.press('Enter');const dialog=page.locator('#preview-dialog');
    assert.ok(await dialog.isVisible());assert.ok(await page.locator('#download-draft').isHidden());
    assert.ok(await page.evaluate(()=>document.querySelector('#preview-dialog').contains(document.activeElement)));
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    assert.ok(await card.evaluate(el=>el===document.activeElement),'Escape não devolveu o foco à entrega');
    await card.press('Enter');await shot(page,width,'revisao');
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'Modal com rolagem horizontal');
    await page.locator('#approve-draft').focus();await page.keyboard.press('Enter');
    await page.locator('#download-draft').waitFor();
    assert.ok(await page.locator('#approve-draft').isDisabled());assert.ok(await focused(page,'#download-draft'));
    const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#download-draft').press('Enter')]);
    assert.match(file.suggestedFilename(),/\.zip$/i);
    const bundle=path.join(scratch,width+'-banner.zip');await file.saveAs(bundle);
    execFileSync('python3',['-c','import sys,zipfile,struct; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None and {"banner.png","banner.html","versao.json"}==set(z.namelist()); assert struct.unpack(">II",z.read("banner.png")[16:24])==(1920,720)',bundle],{timeout:5000});
    await page.locator('#request-edit').press('Enter');assert.ok(await focused(page,'#chat-input'));
    await page.locator('#chat-input').fill('Troque o título para “Entre linhas”.');await page.locator('#send').click();
    await page.waitForFunction(id=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+id)).drafts.length===2,identity.id);
    const snapshots=(await state()).drafts;assert.equal(snapshots[1].previous,firstId);assert.equal(snapshots[1].heading,'Entre linhas');
    assert.ok(snapshots[0].approvedAt && !snapshots[1].approvedAt);
    step='catálogo e recarga';await go(page,'catalog');
    await page.locator('#store-sections [data-draft="'+snapshots[1].id+'"]').click();assert.ok(await page.locator('#download-draft').isHidden());
    await page.locator('#close-preview').click();
    const chooser=page.waitForEvent('filechooser');await page.locator('#import-catalog').click();
    await (await chooser).setFiles({name:'catalogo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products:[{id:'h1',name:'Camisa de linho com gola arredondada para a coleção de verão',price:149,stock:3}]}))});
    await page.locator('#products .product-card').waitFor();await inView(page);await shot(page,width,'catalogo-dados');
    await page.reload();await page.locator('#orbita-shell').waitFor();await go(page,'catalog');
    assert.equal(await page.locator('#products .product-card').count(),1);assert.equal((await state()).drafts.length,2);
    step='layout após rotação';
    if(await hold(page).isVisible()) {
      await hold(page).click();await page.setViewportSize({width:1440,height:900});
      await hold(page).waitFor({state:'hidden'});assert.ok(await page.locator('#main-nav').isVisible());
      // CSS media rules and the corresponding JS matchMedia change run on separate frames.
      await page.waitForFunction(()=>document.querySelector('#mobile-nav-toggle').getAttribute('aria-expanded')==='false',null,{timeout:3000,polling:'raf'});
      await page.setViewportSize({width,height:844});await hold(page).waitFor();
      assert.equal(await hold(page).getAttribute('aria-expanded'),'false','O menu móvel reabriu sozinho após a rotação');
    }
    if(!await page.locator('#account-logout').isVisible() && await hold(page).isVisible()) await hold(page).click();
    await page.locator('#account-logout').click();await page.locator('#account-form').waitFor();
    assert.ok(await page.locator('#orbita-shell').isHidden());assert.deepEqual(pageErrors,[]);
    assert.deepEqual(outsiders,[]);assert.deepEqual(otherRequests.filter(p=>p!=='/favicon.ico'),[]);
    console.log('OK '+width+' px · seis áreas, menu/teclado, conta, globo, marca, importação, agentes, revisão e download.');
  } catch(error) {
    if(images) await page.screenshot({path:path.join(images,'orbita-ux-'+width+'-falha.png')}).catch(()=>{});
    throw Error(width+' px, '+step+': '+error.message);
  } finally {gate.release();await context.close();}
}

// Browser smoke for a published visual-only update. All inference routes are blocked before
// navigation and tested for zero attempted requests, independent of frontend behavior.
async function productionSmoke(browser) {
  const site='https://orbita-estudio.vercel.app';
  const email='qa-visual-'+crypto.randomUUID()+'@example.com',password=crypto.randomBytes(30).toString('base64url');
  const blocked=[],errors=[];
  async function open(options) {
    const ctx=await browser.newContext({...options,reducedMotion:'reduce'});
    await ctx.route(/\/api\/(?:chat|compose|design|research)(?:[/?#]|$)/,route=>{
      blocked.push(new URL(route.request().url()).pathname);return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));return page;
  }
  async function credentials(page,register) {
    if(register){await page.locator('#account-switch').click();await page.locator('#account-name').fill('QA Órbita visual');}
    await page.locator('#account-email').fill(email);await page.locator('#account-password').fill(password);
    await page.locator('#account-submit').click();await page.locator('#orbita-shell').waitFor();
    assert.equal(await page.evaluate(()=>window.OrbitaAccount.current()?.email),email);
  }
  async function exit(page) {
    if(await hold(page).isVisible() && !await page.locator('#account-logout').isVisible())await hold(page).click();
    await page.locator('#account-logout').click();await page.locator('#account-form').waitFor();
    assert.equal(await page.evaluate(async()=>(await(await fetch('/api/account',{cache:'no-store'})).json()).account),null);
  }
  const desktop=await open({viewport:{width:1440,height:900}});
  const response=await desktop.goto(site);
  assert.equal(response.status(),200);
  const hash=data=>crypto.createHash('sha1').update(data).digest('hex');
  const received=hash(await response.body());
  assert.equal(received,hash(html),'A versão publicada difere do bundle local aprovado');
  await credentials(desktop,true);
  const status=await desktop.evaluate(async()=>(await(await fetch('/api/status',{cache:'no-store'})).json()));
  assert.equal(status.provider,'openai');assert.equal(status.ready,true);assert.equal(status.authenticated,true);
  for(const view of views)await go(desktop,view);
  await go(desktop,'sales');await desktop.setViewportSize({width:390,height:844});
  const frame=desktop.frameLocator('#sales-globe');
  await frame.locator('[data-country]').selectOption('JP');
  await frame.locator('[data-selection]').filter({hasText:/Japão/}).waitFor();
  await hold(desktop).click();assert.equal(await desktop.locator('#sales-globe').count(),0);
  await desktop.keyboard.press('Escape');await frame.locator('[data-selection]').filter({hasText:/Japão/}).waitFor();
  await hold(desktop).click();await desktop.locator('#main-nav [data-view=brand]').click();
  await desktop.locator('#view-brand').waitFor();await exit(desktop);await desktop.context().close();
  const mobile=await open({viewport:{width:360,height:800},hasTouch:true,isMobile:true});
  await mobile.goto(site);await credentials(mobile,false);
  for(const view of views)await go(mobile,view);
  await mobile.locator('#agent-mobile-list [data-agent="Design"]').tap();assert.ok(await focused(mobile,'#agent-details'));
  await mobile.locator('#agent-details [data-agent-map-back]').tap();assert.ok(await focused(mobile,'#agent-mobile-list [data-agent="Design"]'));
  await exit(mobile);await mobile.context().close();
  assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
  console.log('OK HTTPS '+received+'; cadastro, status autenticado '+status.provider+' / '+status.model+', seis áreas em desktop e touch, clique de mouse em 390 px, Japão após menu/Escape, login e logout. Zero requisições de inferência.');
}

(async()=>{
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN || (fs.existsSync(chrome)?chrome:undefined)});
  const errors=[];
  try {
    if(production){await productionSmoke(browser);return;}
    for(const pair of [[1440,390],[1024,360]]) {
      const results=await Promise.allSettled(pair.map(width=>matrix(browser,width)));
      for(const r of results) if(r.status==='rejected')errors.push(r.reason.message);
    }
  } finally {await browser.close();fs.rmSync(scratch,{recursive:true,force:true});}
  if(errors.length)throw Error(errors.join('\n'));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
