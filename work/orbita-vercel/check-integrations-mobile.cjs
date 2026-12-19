'use strict';

// Tests the real web bundle offline. No Mac bridge, production session or Meta
// token is needed. A network request outside the fixtures fails the test.
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {randomUUID}=require('node:crypto');
const home=os.homedir();
const {chromium,webkit,devices}=require(require.resolve('playwright',{paths:[
  __dirname,path.join(home,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const site='https://orbita-estudio.vercel.app';
const html=fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8');
const cache=pattern=>fs.globSync(path.join(home,'Library/Caches/ms-playwright',pattern)).sort().at(-1);
const chrome=process.env.ORBITA_TEST_CHROME||cache('chromium_headless_shell-*/chrome-headless-shell-mac-*/chrome-headless-shell');
const endpoint=site+'/api/integrations';

function empty(){
  return {configured:false,id:'',name:'',revision:'',verifiedAt:null};
}

async function fixture(t,engine,executablePath,device){
  const browser=await engine.launch({headless:true,executablePath});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({...devices[device],locale:'pt-BR',reducedMotion:'reduce',offline:true});
  const account={id:randomUUID(),name:'Perfil de teste',email:'integracoes@example.test'};
  const token='QA'+randomUUID().replaceAll('-','').repeat(3);
  const discovered={
    facebook:{id:'123450010001',name:'Página de teste'},
    instagram:{id:'123450020002',name:'perfil_de_teste'}
  };
  const status={shopify:{configured:true,domain:'loja.myshopify.com'},instagram:empty(),facebook:empty()};
  const unexpected=[],errors=[],calls=[];
  let authenticated=engine!==webkit;
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===site){
      if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(url.pathname==='/api/account/login'&&req.method()==='POST')authenticated=true;
      if(url.pathname==='/api/account'||url.pathname==='/api/account/login')
        return route.fulfill({json:{account:authenticated?account:null}});
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
      if(authenticated&&req.url()===endpoint&&req.method()==='POST'&&req.headers()['x-orbita-account']===account.id){
        const data=req.postDataJSON();
        calls.push(data);
        if(data.action==='discover')return route.fulfill({json:discovered});
        if(data.action==='connect'){
          for(const channel of data.channels)status[channel]={...discovered[channel],configured:true,
            revision:randomUUID(),verifiedAt:new Date().toISOString()};
        }else if(data.action==='test'){
          // The server re-saves the verified channel with a new revision.
          status[data.service]={...status[data.service],revision:randomUUID(),verifiedAt:new Date().toISOString()};
        }else if(data.action==='disconnect')status[data.service]=empty();
        else if(data.action!=='status')unexpected.push(data.action);
        return route.fulfill({json:status});
      }
    }
    unexpected.push(req.method()+' '+url.origin+url.pathname);
    return route.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  const view=page.locator('#view-integrations');
  const nav=page.locator('#main-nav [data-view=integrations]');
  const dialog=view.locator('dialog[open]');
  const click=locator=>device?locator.tap():locator.click();
  const perform=async(locator,expected)=>{
    const [res]=await Promise.all([
      page.waitForResponse(r=>r.url()===endpoint&&r.request().postDataJSON().action===expected.action),
      click(locator)
    ]);
    assert.equal(res.status(),200);
    assert.deepEqual(res.request().postDataJSON(),expected);
    await page.locator('#view-integrations[aria-busy=false]').waitFor();
  };
  const privateStorage=async()=>{
    const snapshot=await ctx.storageState({indexedDB:true});
    const session=await page.evaluate(()=>Object.entries(sessionStorage));
    assert.ok(!JSON.stringify([snapshot,session,page.url()]).includes(token),'O token vazou para o armazenamento ou URL');
    assert.ok(!(await page.locator('body').innerText()).includes(token),'O token ficou em texto aberto na tela');
  };
  const fits=async()=>{
    const overflow=await page.evaluate(()=>{
      const selectors=['html','#app-header','#main-nav','#view-integrations','#view-integrations dialog[open]'];
      return selectors.flatMap(sel=>{
        const el=document.querySelector(sel);
        return el&&el.clientWidth&&el.scrollWidth>el.clientWidth+1?[{sel,width:el.clientWidth,content:el.scrollWidth}]:[];
      });
    });
    assert.deepEqual(overflow,[],'Conteúdo fora da tela em '+page.viewportSize().width+'px '+JSON.stringify(overflow));
  };
  const theme=async value=>{
    const root=page.locator('html');
    if(await root.getAttribute('data-theme')!==value)await click(page.locator('#app-header [data-theme-toggle]'));
    assert.equal(await root.getAttribute('data-theme'),value);
  };
  const finish=async()=>{
    await privateStorage();
    assert.deepEqual(unexpected,[],'Chamadas fora das rotas autorizadas');
    assert.deepEqual(errors,[]);
  };
  await page.goto(site+'/#integracoes');
  if(!authenticated){
    await page.locator('#account-email').fill(account.email);
    assert.equal(await page.locator('#account-codex-choice').isVisible(),false);
    await page.locator('#account-password').fill('senha-de-teste-em-memoria');
    assert.deepEqual(calls,[]);
    await click(page.locator('#account-submit'));
  }
  await view.waitFor();
  await view.locator('[data-connect=instagram]').waitFor();
  await view.locator('[data-connect=facebook]').waitFor();
  assert.match(await view.innerText(),/loja\.myshopify\.com/);
  assert.equal(await nav.getAttribute('aria-current'),'page');
  assert.deepEqual(calls[0],{action:'status'});
  await fits();
  return {page,dialog,view,nav,click,theme,perform,status,token,discovered,privateStorage,finish,fits};
}

async function checkMobile(t,engine,executablePath,device){
  const {page,dialog,view,nav,click,theme,perform,status,token,discovered,privateStorage,finish,fits}=
    await fixture(t,engine,executablePath,device);
  const submit=dialog.locator('button[type=submit]');
  const button=(kind,channel)=>view.locator('[data-'+kind+'="'+channel+'"]');
  await click(page.locator('#mobile-nav-toggle'));
  await nav.waitFor();
  await fits();
  await click(nav);
  await view.waitFor();
  await page.setViewportSize({width:320,height:750});
  await theme('dark');
  await fits();
  await click(button('connect','instagram'));
  const help=dialog.locator('details summary');
  await click(help);
  await fits();
  await click(help);
  await dialog.locator('input[type=password]').fill(token);
  await fits();
  await perform(submit,{action:'discover',token});
  await dialog.getByText(/perfil_de_teste/).first().waitFor();
  assert.equal(await dialog.locator('input[value=instagram]').isChecked(),true);
  assert.equal(await dialog.locator('input[value=facebook]').isChecked(),false);
  await privateStorage();
  await fits();
  await perform(submit,{action:'connect',token,channels:['instagram'],ids:{instagram:discovered.instagram.id},revisions:{instagram:''}});
  await dialog.waitFor({state:'hidden'});
  await button('test','instagram').waitFor();
  assert.match(await view.innerText(),/perfil_de_teste/);
  assert.ok(await button('connect','facebook').isVisible());
  assert.equal(status.facebook.configured,false);
  await privateStorage();
  await fits();
  await theme('light');
  const revision=status.instagram.revision;
  await perform(button('test','instagram'),{action:'test',service:'instagram',revision});
  await click(button('disconnect','instagram'));
  await dialog.waitFor();
  assert.equal(status.instagram.configured,true);
  await fits();
  await perform(submit,{action:'disconnect',service:'instagram',revision:status.instagram.revision});
  await dialog.waitFor({state:'hidden'});
  await button('connect','instagram').waitFor();
  assert.equal(status.instagram.configured,false);
  await click(button('connect','facebook'));
  const password=dialog.locator('input[type=password]');
  await password.waitFor();
  assert.equal(await password.inputValue(),'','O token usado no Instagram não pode reaparecer');
  await password.fill(token);
  await perform(submit,{action:'discover',token});
  await dialog.getByText(/Página de teste/).first().waitFor();
  await perform(submit,{action:'connect',token,channels:['facebook'],ids:{facebook:discovered.facebook.id},revisions:{facebook:''}});
  await dialog.waitFor({state:'hidden'});
  await button('test','facebook').waitFor();
  assert.equal(status.instagram.configured,false);
  await fits();
  // A missing Instagram profile must not silently reconnect a Facebook page.
  discovered.instagram=null;
  discovered.notice='Nenhuma conta profissional foi encontrada nesta Página.';
  await click(button('connect','instagram'));
  await password.fill(token);
  await perform(submit,{action:'discover',token});
  await dialog.getByText(discovered.notice).waitFor();
  assert.equal(await dialog.locator('input:checked').count(),0);
  assert.equal(await submit.isDisabled(),true);
  await click(dialog.locator('[data-back]'));
  assert.equal(await password.inputValue(),'');
  await click(dialog.locator('[data-cancel]'));
  await dialog.waitFor({state:'hidden'});
  await finish();
}

test('Integrações no Android · sem Mac, seletividade, revisão e privacidade',t=>checkMobile(t,chromium,chrome,'Pixel 7'));
test('Integrações no iPhone · login web, conexão, teste e desconexão',t=>
  checkMobile(t,webkit,process.env.ORBITA_TEST_WEBKIT||cache('webkit-*/pw_run.sh'),'iPhone 13'));
test('Integrações no computador · menu e diálogos nos dois temas',async t=>{
  const {page,dialog,view,nav,click,theme,finish,fits}=await fixture(t,chromium,chrome);
  for(const width of [901,1024,1280]){
    await page.setViewportSize({width,height:800});
    for(const mode of ['light','dark']){
      await theme(mode);
      const toggle=page.locator('#mobile-nav-toggle');
      if(await toggle.isVisible())await click(toggle);
      await nav.waitFor();
      await fits();
      await click(nav);
      await click(view.locator('[data-connect=facebook]'));
      await dialog.waitFor();
      await fits();
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
    }
  }
  await finish();
});
