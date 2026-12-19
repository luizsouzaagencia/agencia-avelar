'use strict';

// Exercise the recorded conversation against the built dashboard without external traffic.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {navigate} = require('../agencia-piloto/check-navigation.cjs');
const {mockAccount} = require('../agencia-piloto/check-account-fixture.cjs');
const {chromium} = require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const origin = 'http://127.0.0.1:43965';
const original = 'crie uma imagem de um sofá com uma planta ao lado, extremamente profissioanl e realista';
const followup = 'crie a imagme que pedi.';
const legacy = 'Vou criar uma imagem de um sofá com uma planta ao lado, com luz natural suave e acabamento de fotografia profissional de interiores.\n\nPosso usar o seu catálogo para preparar a vitrine, uma página de produto, um carrossel ou uma bio para o Instagram. Diga qual entrega você quer e, se quiser, o nome da coleção ou do produto.';
const failure = 'O Orquestrador devolveu uma resposta incompleta. Tente novamente.';
const messages = [
  {who:'user',runId:'first',body:original},
  {who:'assistant',runId:'first',agent:'Orquestrador',body:legacy,drafts:[]},
  {who:'user',runId:'failed',body:followup},
  {who:'assistant',runId:'failed',body:failure,retry:'failed',operational:true}
];
const visual = fs.readFileSync(path.join(__dirname,'../agencia-piloto/account-atlas.webp'));
const markup = fs.readFileSync(path.join(__dirname,'public/index.html'));

async function run() {
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    const context = await browser.newContext({viewport:{width:1280,height:800}});
    const requests = [];
    const images = [], directions = [], reviews = [];
    const errors = [];
    await context.route('**/*',async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/') return route.fulfill({contentType:'text/html; charset=utf-8',body:markup});
      if (url.pathname === '/api/chat') {
        const req = route.request().postDataJSON();
        requests.push(req);
        if (requests.length > 1) return route.abort();
        return route.fulfill({json:{model:'fixture',action:'image',draftId:'',answer:'Vou gerar a imagem.',brief:original}});
      }
      if (url.pathname === '/api/art-direction') {
        directions.push(route.request().postDataJSON());
        return route.fulfill({json:{model:'fixture-astra',title:'Sofá e folhagem',direction:'Ilumine o sofá e a planta à direita.',size:'auto'}});
      }
      if (url.pathname === '/api/image-review') {
        reviews.push(route.request().postDataJSON());
        return route.fulfill({json:{model:'fixture-review',status:'ready',observations:'Sofá e folhagem presentes.',adjustments:[]}});
      }
      if (url.pathname === '/api/image') {
        const input = route.request().postDataJSON();
        images.push(input);
        return route.fulfill({json:{model:'fixture-image',src:'data:image/webp;base64,'+visual.toString('base64')}});
      }
      errors.push('Unexpected route '+url.pathname);
      return route.abort();
    });
    await mockAccount(context);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin);
    await navigate(page,'chat');
    await page.evaluate(({messages,followup,failure}) => {
      const key = 'orbita-estudio-v1:'+window.OrbitaAccount.current().id;
      const workspace = JSON.parse(localStorage.getItem(key)) || {workspaceVersion:2,brand:{},products:[],drafts:[],pendingRuns:[],runs:[],messages:[],imported:false};
      if (workspace.messages.length || workspace.products.length) throw Error('Este teste exige conta sintética vazia.');
      workspace.messages = messages;
      workspace.runs.push({id:'failed',request:followup,originRunId:'failed',at:Date.now(),drafts:[],files:[],error:failure,
        tasks:[{agent:'Orquestrador',title:'Ler a conversa',state:'failed'}]});
      localStorage.setItem(key,JSON.stringify(workspace));
    },{messages,followup,failure});
    await page.reload();
    await navigate(page,'chat');
    const routing = page.waitForResponse(r=>new URL(r.url()).pathname==='/api/chat');
    await page.getByRole('button',{name:'Tentar novamente',exact:true}).click();
    const response = await routing;
    const result = await response.json();
    assert.equal(response.status(),200,JSON.stringify(result));
    assert.equal(result.action,'image',JSON.stringify(result));
    await page.locator('#messages .generated-image-card img').waitFor({state:'visible'});
    await page.reload();
    await navigate(page,'chat');
    const img = page.locator('#messages .generated-image-card img');
    await img.waitFor({state:'visible'});
    await img.evaluate(e=>e.decode());
    assert.equal(await img.count(),1);
    assert.equal(await page.locator('[data-retry]').count(),0);
    const state = await page.evaluate(()=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+window.OrbitaAccount.current().id)));
    assert.deepEqual(state.messages.map(m=>m.body).slice(0,-1),messages.map(m=>m.body));
    assert.equal(state.messages.length,5);
    assert.equal(state.messages.at(-1).agent,'Design');
    assert.equal(state.drafts.length,1);
    assert.equal(state.products.length,0);
    assert.equal(state.pendingRuns.length,0);
    assert.equal(requests.length,1);
    assert.equal(requests[0].message,followup);
    assert.deepEqual(requests[0].history,[{role:'user',content:original},{role:'assistant',content:legacy}]);
    assert.deepEqual([directions.length,images.length,reviews.length],[1,1,1]);
    assert.equal(images[0].direction,reviews[0].direction);
    assert.match(images[0].prompt,/sof[áa]|couch/i);
    assert.match(images[0].prompt,/planta|plant\b/i);
    assert.doesNotMatch(images[0].prompt,/catálogo|catalogue/i);
    assert.deepEqual(errors,[]);
    console.log('OK: histórico original, retomada com a grafia da captura, uma entrega de imagem e persistência após recarga. Roteamento: '+result.model+'; geração de imagem simulada.');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
