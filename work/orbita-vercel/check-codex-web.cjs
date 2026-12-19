'use strict';
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=process.env.ORBITA_TEST_CHROME || path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const site='https://orbita-estudio.vercel.app';
const production=process.argv.includes('--production'), send=process.argv.includes('--send');
const port=production?43818:43819, localOrigin='http://127.0.0.1:'+port;
const {companion}=require('../agencia-piloto/codex-web.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-qa-web-'));
let browser,app,pg,offset=0;
const logs=[];
async function startCompanion(){
  if(app?.server.listening)await app.close();
  app=companion({directory,now:()=>Date.now()+offset});
  await new Promise((ok,no)=>app.server.once('error',no).listen(port,'127.0.0.1',ok));
}
function localResponse(p,endpoint){
  return p.waitForResponse(r=>r.url()===localOrigin+endpoint&&r.request().method()==='POST'&&r.status()===200,{timeout:42000});
}
async function pair(p,button) {
  const popupEvent=p.waitForEvent('popup');
  await p.click(button);
  const local=await popupEvent;
  await local.waitForLoadState('domcontentloaded');
  assert.equal(local.url(),localOrigin+'/conectar');
  if(!production)await local.locator('input[type=checkbox][name=remember]').check();
  const [paired]=await Promise.all([localResponse(p,'/pair'),local.locator('button[type=submit]').click()]);
  await p.bringToFront();
  await p.locator('.m-link i.ready').waitFor({timeout:42000});
  assert.equal(await p.locator('[data-mac-tools]').isVisible(),false);
  const models=await p.locator('#m-choice-1 option').count(), agents=await p.locator('#m-choice-0 option').count();
  assert.ok(models&&agents>=9);
  console.log('Conectou Codex',models,'modelos e',agents,'opções de agente',await p.locator('#m-choice-1').inputValue(),await p.locator('#m-choice-2').inputValue());
  if(!production){
    const result=await paired.json();
    assert.ok(typeof result.deviceId==='string'&&result.deviceId.length>0,'O pareamento não guardou o navegador.');
    return {deviceId:result.deviceId,id:result.account.id};
  }
}
async function expectResume(p,identity,navigate){
  const [challenge,resume,status]=await Promise.all([
    localResponse(p,'/challenge'),localResponse(p,'/resume'),localResponse(p,'/api/desk/status'),navigate()
  ]);
  const proof=resume.request().postDataJSON();
  assert.equal(proof.accountId,identity.accountId);
  assert.ok(proof.deviceId===identity.deviceId&&proof.challenge===(await challenge.json()).challenge);
  assert.ok(proof.signature,'O navegador não assinou o desafio.');
  assert.equal((await resume.json()).account.id,identity.id);
  assert.equal((await status.json()).ready,true);
  await p.locator('.m-link i.ready').waitFor({timeout:42000});
  assert.equal(await p.locator('[data-mac-tools]').isVisible(),false);
}
async function main(){
  await startCompanion();
  const html=!production&&fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8')
    .replaceAll('http://127.0.0.1:43818',localOrigin);
  browser=await chromium.launch({executablePath,headless:true});
  for(const email of production?[false]:[false,true]){
    const ctx=await browser.newContext({viewport:{width:1366,height:850}});
    await ctx.grantPermissions(['local-network-access'],{origin:site}).catch(()=>{});
    const profile=email?{name:'Órbita QA',email:'qa@example.invalid',id:crypto.randomUUID()}:null;
    let testUser=profile,popups=0,pairings=0;
    if(!production)await ctx.route('http://127.0.0.1:43818/**',route=>route.abort());
    if(!production)await ctx.route(site+'/**',route=>{
      const u=new URL(route.request().url());
      if(u.pathname==='/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
      if(u.pathname==='/api/sales')return route.fulfill({json:{configured:false,range:'today'}});
      if(u.pathname==='/api/account/logout')testUser=null;
      if(u.pathname.startsWith('/api/account'))return route.fulfill({json:{account:testUser}});
      return route.fulfill({status:404,body:''});
    });
    ctx.on('page',tab=>{
      tab.on('popup',()=>popups++);
      tab.on('pageerror',e=>logs.push(['js',e.message.slice(0,140)]));
    });
    const p=pg=await ctx.newPage();
    p.setDefaultTimeout(9000);
    const paid=[];
    ctx.on('request',r=>{
      const u=new URL(r.url());
      if(u.origin===localOrigin&&u.pathname==='/pair'&&r.method()==='POST')pairings++;
      if(u.origin===site&&u.pathname.startsWith('/api/')&&!u.pathname.startsWith('/api/account')&&u.pathname!=='/api/sales'||u.hostname==='api.openai.com')paid.push(u.pathname);
      if(u.origin===site && r.headers().authorization)paid.push('grant leakage');
    });
    ctx.on('response',r=>{const u=new URL(r.url());if(r.status()>=400||u.pathname==='/pair'||u.pathname==='/confirmar')logs.push([r.status(),u.pathname])});
    p.on('requestfailed',r=>logs.push([new URL(r.url()).pathname,r.failure()?.errorText]));
    await p.goto(site+'/',{waitUntil:'domcontentloaded',timeout:22000});
    if(!email){
      await p.waitForSelector('#account-codex');
      await p.click('#account-switch');
      assert(!await p.isVisible('#account-codex'));
      await p.click('#account-switch');
    }
    const paired=await pair(p,email?'[data-act=pair-web]':'#account-codex');
    const identity={...paired,accountId:profile?.id??null};
    if(send&&!email){
      await p.fill('.m-box textarea','Responda somente com a palavra CONECTADO.');
      await p.click('[data-act=send]');
      await p.waitForSelector('.m-answer .m-actions',{timeout:100000});
      assert.match(await p.locator('.m-answer').last().innerText(),/CONECTADO/i);
      console.log('Pedido de teste no Automático confirmado pelo Codex');
    }
    const reload=()=>p.reload({waitUntil:'domcontentloaded'});
    if(production)await reload();
    else{
      // Expire the server grant only. The tab must recover from its stale bearer.
      offset+=12*60*60*1000+1;
      const verifyConnection=async()=>{
        await p.click('.m-link button');
        await p.getByText('Reconexão automática ativada neste navegador.',{exact:true}).waitFor();
        await p.click('[data-act=m-reconnect]');
      };
      await expectResume(p,identity,verifyConnection);
      assert.ok(logs.some(([status,url])=>status===401&&url==='/api/desk/status'));
      // newPage has no opener or copied sessionStorage. IndexedDB must suffice.
      const fresh=pg=await ctx.newPage();
      await expectResume(fresh,identity,()=>fresh.goto(site+'/',{waitUntil:'domcontentloaded'}));
      await fresh.close();
      pg=p;
      await p.bringToFront();
      await startCompanion();
      await expectResume(p,identity,verifyConnection);
      // A browser window restored at login may load before the LaunchAgent.
      await app.close();
      await expectResume(p,identity,async()=>{
        const failed=p.waitForEvent('requestfailed',r=>r.url()===localOrigin+'/challenge');
        await reload();
        await failed;
        await startCompanion();
      });
      assert.equal(popups,1,'A retomada abriu outra confirmação.');
      assert.equal(pairings,1,'A retomada fez um novo pareamento.');
    }
    await p.locator('.m-link i.ready').waitFor({timeout:42000});
    if(send&&!email)await p.locator('.m-answer .m-actions').last().waitFor();
    await p.click('[data-act=agenda]');
    await p.locator('.ag-main [data-act=ag-refresh], .ag-main h3, .ag-main [data-act=ag-new], .ag-main .ag-empty').first().waitFor();
    assert.equal(await p.locator('.m-panel .m-err').innerText(),'');
    await p.click('#mesa-codex dialog [data-act=close]');
    for(const view of ['agents','brand','catalog','instagram','sales','minerador','chat']){
      await p.click('#main-nav [data-view="'+view+'"]');
      await p.locator('#view-'+view).waitFor({state:'visible'});
    }
    if(production)await p.click('#account-logout');
    else await Promise.all([localResponse(p,'/logout'),p.click('#account-logout')]);
    await p.waitForSelector('#account-codex');
    if(!production){
      // Verify revocation on the companion independently of clearing browser data.
      const check=await ctx.request.post(localOrigin+'/challenge',{
        headers:{Origin:site},data:{deviceId:identity.deviceId,accountId:identity.accountId}
      });
      assert.equal(check.status(),403,'O dispositivo ainda recebe desafios após sair.');
      // Simulate signing back into the same web account, not only the guest login form.
      testUser=profile;
      const signedOut=pg=await ctx.newPage();
      await signedOut.goto(site+'/',{waitUntil:'domcontentloaded'});
      await signedOut.locator(email?'[data-act=pair-web]':'#account-codex').waitFor({timeout:9000});
      assert.equal(await signedOut.locator('.m-link i.ready').isVisible(),false);
      assert.equal(popups,1,'Após sair, é preciso aguardar uma nova ação do usuário.');
      assert.equal(pairings,1);
      console.log(email?'E-mail':'Convidado','OK, expiração, nova aba, reinício do companheiro e revogação');
    }
    assert.deepEqual(paid,[]);
    assert.ok(!logs.some(x=>x[0]==='js'));
    console.log(email?'Conta simulada':'Acesso pelo Mac','OK, 7 telas, reload, saída e nenhuma chamada paga');
    await ctx.close();
    pg=null;
  }
}
main().catch(async e=>{
  console.error(e.message.slice(0,390),logs.slice(-15));
  if(pg&&!pg.isClosed())console.error(await pg.locator('body').innerText().then(t=>t.slice(-390)).catch(()=>''));
  process.exitCode=1;
}).finally(async()=>{
  await browser?.close();
  if(app?.server.listening)await app.close();
  fs.rmSync(directory,{recursive:true,force:true});
});
