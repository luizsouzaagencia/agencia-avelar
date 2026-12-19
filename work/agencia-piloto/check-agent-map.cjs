'use strict';

// Use the same map, styles, event handlers and run lifecycle as the published workspace.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {navigate} = require('./check-navigation.cjs');
const {mockAccount} = require('./check-account-fixture.cjs');
let chromium;
try { ({chromium} = require('playwright')); } catch {
  ({chromium} = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));
}

const base = 'http://127.0.0.1:43992';
// Reuse the generated HTML with the cloud marker for this cloud-protocol test.
const html = process.env.ORBITA_PACKAGED
  ? fs.readFileSync(path.resolve(__dirname,'../../outputs/Orbita-Mac/index.html'),'utf8').replace('<head>','<head><meta name="orbita-runtime" content="cloud">')
  : fs.readFileSync(path.resolve(__dirname,'../orbita-vercel/public/index.html'));
const agents = ['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo'];
const map = page => page.locator('#constellation');
const node = (page, name) => map(page).locator('button[data-agent="' + name + '"]');
const reset = page => page.locator('[data-orbit-reset]');
const turn = (page, step) => page.locator('[data-orbit-turn="' + step + '"]');
const angle = page => map(page).evaluate(el => Number(el.dataset.rotation));
const selected = page => map(page).locator('button[aria-pressed=true]').getAttribute('data-agent');
const zoom = (page, step) => page.locator('[data-orbit-zoom="' + step + '"]');
const focusAgent = page => page.evaluate(() => document.activeElement.dataset.agent);

function gate() {
  let release;
  const blocking = new Promise(done => { release = done; });
  return {blocking, release};
}

async function position(page, name) {
  return node(page, name).evaluate(button => {
    const frame = button.closest('#constellation').getBoundingClientRect();
    const point = button.querySelector('.agent-icon').getBoundingClientRect();
    return [point.x - frame.x + point.width / 2, point.y - frame.y + point.height / 2];
  });
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

async function assertRestored(page, name, start) {
  assert.ok(distance(await position(page, name), start) < 1, name + ' perdeu a posição inicial.');
  assert.equal(await page.locator('[data-orbit-scale]').textContent(), '100%');
  assert.ok(await reset(page).isDisabled());
}

async function session(browser, mobile, work) {
  const context = await browser.newContext({
    viewport:mobile ? {width:390, height:844} : {width:1440, height:900},
    hasTouch:mobile, isMobile:mobile, reducedMotion:'reduce'
  });
  const errors = [], unexpected = [], calls = [];
  const heldCopy = gate(), heldDesign = gate();
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === base) {
      if (url.pathname === '/') return route.fulfill({contentType:'text/html; charset=utf-8', body:html});
      if (['/api/chat','/api/compose','/api/design'].includes(url.pathname)) {
        calls.push(url.pathname);
        const request = route.request().postDataJSON();
        let json;
        if (url.pathname === '/api/chat') {
          json = {action:'create', brief:request.message, answer:'Vou preparar a peça.', draftId:'', model:'fixture'};
        } else if (url.pathname === '/api/compose') {
          await heldCopy.blocking;
          json = {edits:request.drafts.map((_,index) => ({index, headline:'Uma nova coleção', body:'Conheça a coleção da loja.', cta:'Conheça', slides:[]})), model:'fixture'};
        } else {
          await heldDesign.blocking;
          json = {designs:request.drafts.map((_,index) => ({index, layout:'editorial', position:'centro', reason:'Priorizar a leitura.'})), model:'fixture'};
        }
        return route.fulfill({json}).catch(() => {});
      }
    }
    unexpected.push(url.href);
    return route.abort();
  });
  await mockAccount(context);
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    await page.goto(base);
    await navigate(page, 'agents');
    assert.equal(await map(page).locator('button[data-agent]').count(), agents.length);
    await work({page, context, heldCopy, heldDesign, calls});
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
  } finally {
    heldCopy.release();
    heldDesign.release();
    await context.close();
  }
}

async function desktop({page, context, heldCopy, heldDesign, calls}) {
  const start = await position(page, 'Pesquisa');
  const hub = await position(page, 'Orquestrador');
  await assertRestored(page, 'Pesquisa', start);
  await turn(page, 1).focus();
  await page.keyboard.press('Space');
  assert.ok(distance(await position(page, 'Pesquisa'), start) > 4);
  assert.ok(distance(await position(page, 'Orquestrador'), hub) < 1);
  await turn(page,-1).click();
  await assertRestored(page, 'Pesquisa', start);
  const unmounted = await page.evaluate(() => {
    const root = document.querySelector('#constellation').cloneNode(true);
    const controls = document.querySelector('#agent-map-controls').cloneNode(true);
    const controller = window.OrbitaAgentMap.mount({root, controls, onSelect:() => {}});
    const increase = controls.querySelector('[data-orbit-zoom="1"]');
    const output = controls.querySelector('[data-orbit-scale]');
    increase.click();
    const before = output.textContent;
    controller.destroy();
    increase.click();
    return [before, output.textContent];
  });
  assert.deepEqual(unmounted, ['120%', '120%'], 'Desmontar o mapa deve retirar os listeners.');
  for (let i=0; i<3; i++) await zoom(page, 1).click();
  assert.ok(await zoom(page, 1).isDisabled());
  assert.equal(await page.locator('[data-orbit-scale]').textContent(), '160%');
  for (const name of agents) {
    const visible = await node(page,name).evaluate(button => {
      button.focus({preventScroll:true});
      const bounds = button.closest('#constellation').getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
    });
    assert.ok(visible, name + ' deve ser alcançável com o teclado a 160%.');
  }
  for (let i=0;i<4;i++) await zoom(page,-1).click();
  assert.ok(await zoom(page,-1).isDisabled());
  assert.equal(await page.locator('[data-orbit-scale]').textContent(), '80%');
  await reset(page).click();
  await assertRestored(page, 'Pesquisa', start);

  const marker = await node(page, 'Pesquisa').locator('.agent-icon').boundingBox();
  const x = marker.x + marker.width / 2, y = marker.y + marker.height / 2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+95, y+4, {steps:8});
  await page.mouse.up();
  const rotated = await angle(page);
  assert.notEqual(rotated,0, 'O arraste iniciado sobre um agente precisa girar o mapa.');
  assert.equal(await selected(page),'Orquestrador','O fim de um arraste não deve selecionar o agente.');
  assert.ok(distance(await position(page,'Pesquisa'),start)>8);
  assert.ok(distance(await position(page,'Orquestrador'),hub)<1);
  assert.equal(await map(page).getAttribute('data-dragging'),null);
  await node(page,'Copy').click();
  assert.equal(await page.locator('#agent-detail-name').innerText(),'Copy');
  await node(page,'Copy').focus();
  for (const [key,name] of [['ArrowRight','Design'],['End','Oráculo'],['ArrowDown','Orquestrador'],['ArrowLeft','Oráculo'],['Home','Orquestrador']]) {
    await page.keyboard.press(key);
    assert.equal(await selected(page),name);
    assert.equal(await focusAgent(page),name);
  }
  await page.locator('#app-header [data-theme-toggle]').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await angle(page),rotated);
  await navigate(page,'brand');
  await navigate(page,'agents');
  assert.equal(await angle(page),rotated);

  // A second tab starts a real application run. Only provider responses are fixtures.
  const author = await context.newPage();
  await author.goto(base);
  await navigate(author,'chat');
  await author.locator('#chat-input').fill('Crie um banner para uma loja de roupas.');
  await author.locator('#send').click();
  const copy = node(page,'Copy'), design = node(page,'Design');
  await copy.locator('.agent-status.running').waitFor();
  const links = map(page).locator('.agent-links line');
  assert.deepEqual(await links.evaluateAll(lines => lines.map(line => line.dataset.runningAgent)), ['Copy']);
  assert.equal(await links.first().evaluate(line => getComputedStyle(line).animationName),'none','Movimento reduzido deve suprimir a animação do fluxo.');
  const follow = page.locator('[data-follow-agent]');
  await follow.click();
  assert.equal(await follow.getAttribute('aria-pressed'),'true');
  assert.equal(await selected(page),'Copy');
  await node(page,'Marca').click();
  assert.equal(await follow.getAttribute('aria-pressed'),'false');
  await copy.click();
  await copy.focus();
  assert.match(await page.locator('#agent-details').innerText(),/Em execução/);
  await navigate(author,'agents');
  await author.locator('[data-follow-agent]').click();
  assert.equal(await selected(author),'Copy');
  heldCopy.release();
  await design.locator('.agent-status.running').waitFor();
  await author.locator('#agent-detail-name').filter({hasText:'Design'}).waitFor();
  assert.equal(await selected(author),'Design');
  assert.deepEqual(await links.evaluateAll(lines => lines.map(line => line.dataset.runningAgent)), ['Design']);
  assert.equal(await selected(page),'Copy','Mudança de agente ativo roubou a seleção manual.');
  assert.equal(await focusAgent(page),'Copy','Atualizar a etapa removeu o foco do mapa.');
  assert.equal(await angle(page),rotated);
  await design.click();
  heldDesign.release();
  await design.locator('.agent-status.done').waitFor();
  const delivery = page.locator('#agent-details [data-draft]').first();
  await delivery.waitFor();
  await delivery.click();
  assert.ok(await page.locator('#preview-dialog').isVisible());
  await page.locator('#close-preview').click();
  assert.equal(await map(page).locator('.agent-status.running').count(),0);
  assert.equal(await links.count(),0);
  await follow.waitFor({state:'hidden'});
  await author.locator('[data-follow-agent]').waitFor({state:'hidden'});
  assert.equal(await angle(page),rotated);
  assert.deepEqual(calls,['/api/chat','/api/compose','/api/design']);
  await author.close();
}

async function touchPath(client, points) {
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});
  for (const point of points.slice(1)) await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point]});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}

async function hitTargets({page}) {
  const failures = [];
  for (const width of [320,390,680,681,740,900,901,1024,1440]) {
    await page.setViewportSize({width,height:900});
    await map(page).scrollIntoViewIfNeeded();
    for (let step=0;step<12;step++) {
      const covered = await map(page).evaluate(root => {
        const nodes = [...root.querySelectorAll('button[data-agent]')];
        const obscured = nodes.filter(button => {
          const icon = button.querySelector('.agent-icon').getBoundingClientRect();
          const hit = document.elementFromPoint(icon.x+icon.width/2,icon.y+icon.height/2);
          return hit?.closest('button') !== button;
        }).map(button => button.dataset.agent);
        const labels = nodes.map(button => ({name:button.dataset.agent,rect:button.querySelector('.agent-label').getBoundingClientRect()})).filter(label => label.rect.width>5);
        for (const [i, a] of labels.entries()) for (const b of labels.slice(i+1)) {
          const w = Math.min(a.rect.right,b.rect.right)-Math.max(a.rect.left,b.rect.left);
          const h = Math.min(a.rect.bottom,b.rect.bottom)-Math.max(a.rect.top,b.rect.top);
          if (w>2 && h>2) obscured.push(a.name+' / '+b.name);
        }
        return obscured;
      });
      if (covered.length) failures.push({width, deg:30*step, covered});
      await turn(page,1).press('Enter');
    }
  }
  assert.deepEqual(failures,[],'Marcadores encobertos: ' + JSON.stringify(failures));
}

async function phone({page}) {
  const client = await page.context().newCDPSession(page);
  const box = await map(page).boundingBox();
  const start = await position(page,'Pesquisa'), hub = await position(page,'Orquestrador');
  const x = Math.round(box.x + box.width * .12), y = Math.round(box.y + box.height * .12);
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await touchPath(client,[0,9,19,36,54,78,112].map(dx => ({x:x+dx,y})));
  assert.ok(distance(await position(page,'Pesquisa'),start)>8,'Gesto horizontal de toque deixou o mapa parado.');
  assert.ok(distance(await position(page,'Orquestrador'),hub)<1);
  assert.equal(await selected(page),'Orquestrador');
  assert.ok(Math.abs(await page.evaluate(() => window.scrollY) - scrollBefore)<2);
  const rotated = await angle(page);
  await touchPath(client,[0,12,35,58,80,103].map(dy => ({x,y:y+85-dy})));
  await page.waitForFunction(s => window.scrollY > s + 3,scrollBefore);
  assert.equal(await angle(page),rotated,'Gesto vertical destinado a ler a página girou as órbitas.');
  await reset(page).tap();
  await assertRestored(page,'Pesquisa',start);
  await turn(page,-1).tap();
  await node(page,'Design').tap();
  assert.equal(await page.locator('#agent-detail-name').innerText(),'Design');
  assert.equal(await page.evaluate(() => document.activeElement.id),'agent-details');
  await page.locator('[data-agent-map-back]').tap();
  assert.equal(await focusAgent(page),'Design');
  await page.locator('#agent-mobile-list button[data-agent="Copy"]').tap();
  assert.equal(await page.locator('#agent-detail-name').innerText(),'Copy');
  await page.locator('[data-agent-map-back]').tap();
  assert.ok(await page.locator('#agent-mobile-list button[data-agent="Copy"]').evaluate(el => document.activeElement===el));
  await page.locator('#app-header [data-theme-toggle]').tap();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}

(async () => {
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const results = await Promise.allSettled([session(browser,false,desktop), session(browser,true,phone), session(browser,false,hitTargets)]);
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(failure => failure.reason),'Falhas na verificação do mapa');
    console.log('Mapa aprovado no Chrome para desktop e celular. Giro por arraste/toque e teclado, zoom/reset, seleção, rolagem vertical, temas, atividade de duas abas e entrega verificadas.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
