'use strict';

// Isola a interface real em memória, sem iniciar os serviços do Mac ou acionar o Codex.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
let chromium;
try { ({chromium} = (process.platform==='win32'?require('./check-windows-browser.cjs'):require('playwright'))); } catch {
  ({chromium} = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));
}

const read = file => fs.readFileSync(path.resolve(__dirname, file),'utf8');
const extra = ['Remodelador de Ofertas','UI/UX Pro Max','AIOX','Vórtex','HyperFrames','CapCut'];
const replacements = {
  APP_STYLE:'style.css', FINISH_STYLE:'finish.css', ACCOUNT_STYLE:'account.css',
  ATELIER_STYLE:'atelier.css', ORBIT_STYLE:'orbit.css', MESA_STYLE:'mesa.css',
  APP_ENGINE:'engine.js', FILE_STORE:'assets-store.js', FILE_INPUT:'attachments.js',
  TASK_RUNNER:'run-tasks.js', DELIVERY_EXPORT:'export.js', IMAGE_DELIVERY:'image-delivery.js',
  STUDIO_CODEX:'studio-codex.js', AGENT_MAP:'agent-map.js', APP_SCRIPT:'app.js'
};
const fixture = read('page.html').replace('__PHOTO__','data:,')
  .replace('/* GLOBE_SOURCE */','""')
  .replace('/* ACCOUNT_VIEW */',() => [
    'window.OrbitaAccount = {start({onEnter}){document.querySelector("#orbita-shell").hidden=false;onEnter({device:true,id:"test-map"})}};',
    'window.OrbitaDesk = {mount(options){ window.testDesk=options; return {start(){}, prepare(prompt,role){window.selection={prompt,role}}} }};',
    'window.OrbitaIntegrations = () => ({});'
  ].join('\n'))
  .replace(/\/\* (\w+) \*\//g, (match,name) => replacements[name] ? read(replacements[name]) : match);

async function check() {
  const chrome = process.platform==='win32'?require('./check-windows-browser.cjs').chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch(fs.existsSync(chrome) ? {executablePath:chrome} : {});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror', err=>{errors.push(err.message);console.error(err.message)});
    await page.route('**/*',route => route.request().url() === 'https://orbita.test/' ?
      route.fulfill({contentType:'text/html; charset=utf-8', body:fixture}) : route.abort());
    page.setDefaultTimeout(process.platform==='win32'?25000:3500);
    await page.goto('https://orbita.test/');
    await page.click('nav [data-view="office"]');
    const capture=file=>{
      if(process.platform!=='win32')return file;
      const dir=path.resolve(__dirname,'../../.local/testes');fs.mkdirSync(dir,{recursive:true});return path.join(dir,file);
    };
    const walker=page.locator('.oseat .person').first();
    const x=(await walker.boundingBox()).x;
    if(process.platform==='win32'){
      // Keep the measured frame. A second round trip may land back at the starting point.
      const frame=await page.waitForFunction(start=>{
        const current=document.querySelector('.oseat .person').getBoundingClientRect().x;
        return Math.abs(current-start)>2?{current}:false;
      },x);
      assert(Math.abs((await frame.jsonValue()).current-x)>2);
    }else{
      await page.waitForTimeout(1500);
      assert(Math.abs((await walker.boundingBox()).x-x)>2);
    }
    await page.screenshot({path:capture('office.png')});
    await page.click('[data-name="Design"]');
    await page.waitForTimeout(400);
    await page.screenshot({path:capture('office-focus.png')});
    assert.equal(await page.locator('.oseat').count(),25);
    await page.click('[data-o="folder"]');
    await page.click('[data-o="meet"]');
    await page.setViewportSize({width:390,height:844});
    await page.waitForTimeout(800);
    await page.screenshot({path:capture('office-mobile.png')});
    await page.click('[data-o="collapse"]');
    await page.click('[data-o="all"]');
    await page.click('[data-o="plus"]');
    assert.equal(await page.innerText('.opct'),'150%');
    await page.click('[data-o="minus"]');
    assert.equal(await page.innerText('.opct'),'100%');
    await page.setViewportSize({width:1440,height:950});
    await page.waitForTimeout(600);
    const visible=await page.locator('.oseat').evaluateAll(es=>es.filter(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight}).length);
    assert.equal(visible,25);
    console.log('25 agentes, painel e zoom OK');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
