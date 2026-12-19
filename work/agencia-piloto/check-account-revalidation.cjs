'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate,legacyChatHtml} = require('./check-navigation.cjs');
const {fixtureAccount:alice, stateKey} = require('./check-account-fixture.cjs');

const origin = 'http://127.0.0.1:43967';
// This scenario exercises the legacy draft editor and its modal, hidden in the Codex desk.
const html = legacyChatHtml();
const bruno = {id:'fixture-b', name:'Bruno', email:'bruno@example.test'};
const draftId = 'peca-privada-de-alice';
const brand = {name:'Loja de Alice', tagline:'', tone:'', color:'', url:'', platform:'', handle:''};
const draft = {id:draftId, kind:'store', format:'banner', title:'Banner de Alice', heading:'Coleção de Alice', target:'Página inicial',
  copy:'Uma nova coleção.', cta:'Conheça', productIds:[], products:[], files:[], brand, version:1, at:Date.now()};
const state = {workspaceVersion:2, brand, products:[], drafts:[draft], messages:[{who:'assistant',body:'Entrega privada de Alice.',drafts:[draftId]}], runs:[], pendingRuns:[]};
const statement = 'Ajuste o texto da campanha da loja.';

function deferred() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

async function fixture(browser, session = alice) {
  const ctx = await browser.newContext({viewport:{width:1400,height:900}});
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const pending = [], errors = [];
  let calls = 0;
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({origin,key,state}) => {
    if (location.origin === origin && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
  }, {origin,key:stateKey(alice),state});
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/') return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if (url.origin === origin && url.pathname === '/api/status') {
      return route.fulfill({json:{service:'orbita-cloud',authenticated:!!session,ready:true,model:'fixture'}});
    }
    if (url.origin === origin && url.pathname === '/api/account') {
      calls++;
      const gate = pending.shift();
      if (!gate) return route.fulfill({json:{account:session}});
      gate.started.resolve();
      const response = await gate.reply.promise;
      return route.fulfill(response);
    }
    errors.push('Requisição inesperada '+url.pathname);
    await route.abort();
  });
  function hold() {
    const gate = {started:deferred(),reply:deferred()};
    pending.push(gate);
    return {
      async wait() {
        const timer = AbortSignal.timeout(6000);
        await Promise.race([gate.started.promise,new Promise((_,reject) => timer.addEventListener('abort',() => reject(Error('A verificação de sessão não chegou.')),{once:true}))]);
      },
      async send(account, status=200) {
        const finished = page.waitForEvent('requestfinished', req => req.url() === origin+'/api/account');
        gate.reply.resolve({status,json:status === 200 ? {account} : {error:'Falha de teste'}});
        await finished;
      }
    };
  }
  return {ctx,page,hold,calls:() => calls,setSession:account => {session = account;},errors};
}

const tick = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const wake = page => page.evaluate(() => {
  if (document.hidden) throw Error('A aba de teste deve estar em primeiro plano.');
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
});
const identityNotice = page => page.evaluate(() => {
  const channel = new BroadcastChannel('orbita-account-change');
  channel.postMessage('revalidar');
  channel.close();
});

async function checkCold(page) {
  for (const selector of ['#orbita-shell','.account-masthead','.account-atlas','#account-heading','#account-form','#account-submit']) {
    assert(await page.locator(selector).isHidden(), selector+' apareceu antes de confirmar a sessão.');
  }
  assert(await page.locator('#orbita-shell').evaluate(node => node.inert));
}

async function checkEditor(page) {
  const current = await page.locator('#chat-input').evaluate(el => [el.value, el.selectionStart, el.selectionEnd, document.activeElement === el]);
  assert.deepEqual(current,[statement,7,14,true],'Texto, seleção ou foco do editor mudou.');
  assert(await page.locator('#view-chat').isVisible());
  assert(await page.locator('#account-screen').isHidden());
}

async function openPreview(page) {
  await page.locator('#messages [data-draft="'+draftId+'"]').click();
  await page.locator('#request-edit').focus();
}

async function checkPreview(page) {
  assert(await page.locator('#preview-dialog').evaluate(el => el.open && el.matches(':modal')));
  assert(await page.locator('#request-edit').evaluate(el => document.activeElement === el));
  assert.equal(await page.locator('#preview-title').innerText(),draft.title);
  assert(await page.locator('#account-screen').isHidden());
}

async function sameAndSwitched(browser) {
  const f = await fixture(browser);
  const {page} = f;
  try {
    const cold = f.hold();
    await page.goto(origin);
    await cold.wait();
    await checkCold(page);
    await cold.send(alice);
    await navigate(page,'chat');
    await page.locator('#chat-input').fill(statement);
    await page.locator('#chat-input').evaluate(el => el.setSelectionRange(7,14));
    const before = f.calls(), editor = f.hold();
    await wake(page);
    await editor.wait();
    await checkEditor(page);
    await editor.send(alice);
    await tick(page);
    await checkEditor(page);
    assert.equal(f.calls(),before+1,'pageshow e visibilitychange duplicaram a consulta de conta.');

    await openPreview(page);
    const preview = f.hold();
    await wake(page);
    await preview.wait();
    await checkPreview(page);
    await preview.send(alice);
    await tick(page);
    await checkPreview(page);

    const outage = f.hold();
    await wake(page);
    await outage.wait();
    await outage.send(null,503);
    await tick(page);
    await checkPreview(page);
    const reconnect = f.hold();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await reconnect.wait();
    await checkPreview(page);
    await reconnect.send(alice);
    await tick(page);
    await checkPreview(page);

    const stale = f.hold();
    await wake(page);
    await stale.wait();
    const switched = f.hold();
    f.setSession(bruno);
    await identityNotice(page);
    await switched.wait();
    await checkCold(page);
    assert(!await page.locator('#preview-dialog').evaluate(el => el.open));
    await stale.send(alice);
    await tick(page);
    await checkCold(page);
    await switched.send(bruno);
    await page.waitForFunction(name => document.getElementById('account-badge')?.textContent === name,bruno.name);
    await navigate(page,'chat');
    assert.equal(await page.locator('#chat-input').inputValue(),'');
    assert.equal(await page.locator('[data-draft="'+draftId+'"]').count(),0,'Uma peça de Alice apareceu no painel de Bruno.');
    assert.equal(await page.locator('#messages').getByText('Entrega privada de Alice.').count(),0);

    const revoked = f.hold();
    f.setSession(null);
    await wake(page);
    await revoked.wait();
    assert(await page.locator('#orbita-shell').isVisible());
    await revoked.send(null,401);
    await page.locator('#account-form').waitFor();
    assert(await page.locator('#orbita-shell').isHidden());
    assert.deepEqual(f.errors,[]);
    console.log('Sessão confirmada, foco e seleção no editor, prévia modal, falha 503, reconexão e troca de conta com resposta antiga em trânsito passaram. Sessão revogada (401) voltou ao login.');
  } finally { await f.ctx.close(); }
}

async function failedIdentityChange(browser) {
  const f = await fixture(browser);
  const {page} = f;
  try {
    await page.goto(origin);
    await navigate(page,'chat');
    await openPreview(page);
    const changed = f.hold();
    await identityNotice(page);
    await changed.wait();
    await checkCold(page);
    await changed.send(null,503);
    await page.locator('#account-retry').waitFor();
    assert(await page.locator('#orbita-shell').isHidden());
    assert(!await page.locator('#preview-dialog').evaluate(el => el.open));
    f.setSession(null);
    const retry = f.hold();
    await page.locator('#account-retry').click();
    await retry.wait();
    await checkCold(page);
    await retry.send(null);
    await page.locator('#account-form').waitFor();
    assert(await page.locator('#orbita-shell').isHidden());
    assert.deepEqual(f.errors,[]);
    console.log('Troca notificada seguida de erro 503 manteve o painel oculto; o retorno sem sessão após retry encerrou o acesso anterior.');
  } finally { await f.ctx.close(); }
}

async function anonymousAndFailedStart(browser) {
  const f = await fixture(browser,null);
  const {page} = f;
  try {
    const cold = f.hold();
    await page.goto(origin);
    await cold.wait();
    await checkCold(page);
    await cold.send(null,503);
    await page.locator('#account-retry').waitFor();
    assert(await page.locator('#orbita-shell').isHidden());
    assert(await page.locator('#account-form').isHidden());
    const retry = f.hold();
    await page.locator('#account-retry').click();
    await retry.wait();
    assert(await page.locator('#orbita-shell').isHidden());
    assert(await page.locator('#account-form').isHidden());
    await retry.send(null);
    await page.locator('#account-form').waitFor();
    assert(await page.locator('#account-email').isVisible());
    assert(await page.locator('#orbita-shell').isHidden());
    assert.deepEqual(f.errors,[]);
    console.log('Primeiro acesso anônimo e primeiro acesso com serviço indisponível passaram; o formulário apareceu após o servidor confirmar a ausência da sessão.');
  } finally { await f.ctx.close(); }
}

(async() => {
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try { await Promise.all([sameAndSwitched(browser),anonymousAndFailedStart(browser),failedIdentityChange(browser)]); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
