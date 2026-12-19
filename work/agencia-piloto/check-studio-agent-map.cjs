'use strict';

// Isola a interface real em memória, sem iniciar os serviços do Mac ou acionar o Codex.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
let chromium;
try { ({chromium} = require('playwright')); } catch {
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
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch(fs.existsSync(chrome) ? {executablePath:chrome} : {});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror', err=>{errors.push(err.message);console.error(err.message)});
    await page.route('**/*',route => route.request().url() === 'https://orbita.test/' ?
      route.fulfill({contentType:'text/html; charset=utf-8', body:fixture}) : route.abort());
    page.setDefaultTimeout(3500);
    await page.goto('https://orbita.test/');
    await page.click('nav [data-view="agents"]');
    assert.equal(await page.locator('#constellation [data-agent]').count(),25);
    assert.equal(await page.locator('#agent-mobile-list [data-agent]').count(),25);
    for(const name of extra){
      await page.click('#constellation [data-agent="'+name+'"]');
      assert.equal(await page.innerText('#agent-detail-name'),name);
      await page.click('#agent-details [data-agent-command]');
      const selected=await page.evaluate(()=>window.selection);
      assert.equal(selected.role,name);
      assert.ok(selected.prompt.length > 15);
      await page.click('nav [data-view="agents"]');
    }
    await page.evaluate(names=>window.testDesk.activity({
      id:'run',chat:'chat',state:'running',message:'Confira o material',at:Date.now(),
      tasks:names.map(agent=>({agent,state:'running'}))
    }),extra);
    assert.equal(await page.locator('#constellation line[data-running-agent]').count(),extra.length);
    for(const width of [320,360,390,681,740,1024,1041,1100,1280,1440,1728]){
      await page.setViewportSize({width,height:950});
      const result=await page.evaluate(async ()=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const root=document.querySelector('#constellation');
        const rect=root.getBoundingClientRect();
        root.setPointerCapture=()=>{};
        const collisions=new Set();
        const rows=[...root.querySelectorAll('[data-agent]')];
        for(let angle=0;angle<360;angle+=5){
          root.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,pointerType:'mouse',isPrimary:true,clientX:0}));
          window.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,pointerType:'mouse',isPrimary:true,clientX:rect.width*5/270}));
          window.dispatchEvent(new PointerEvent('pointerup',{pointerId:1,pointerType:'mouse',isPrimary:true}));
          const boxes=rows.flatMap(row=>[row.querySelector('.agent-icon'),row.querySelector('.agent-label')].map(el=>({name:row.dataset.agent,b:el.getBoundingClientRect()}))).filter(x=>x.b.width>2);
          for(const [i,{name,b}] of boxes.entries()) {
            if(b.left<rect.left-1 || b.right>rect.right+1 || b.top<rect.top-1 || b.bottom>rect.bottom+1) collisions.add(name+' fora do mapa');
            for(const {name:other,b:c} of boxes.slice(i+1)){
              if(name===other)continue;
              if(Math.min(b.right,c.right)-Math.max(b.left,c.left)>1&&Math.min(b.bottom,c.bottom)-Math.max(b.top,c.top)>1)collisions.add(name+' / '+other);
            }
          }
        }
        return {width:rect.width,height:rect.height,collisions:[...collisions]};
      });
      assert.deepEqual(result.collisions,[],width+' px · '+result.collisions.join(', '));
    }
    assert.deepEqual(errors,[]);
    console.log('OK · 25 agentes, 6 ações e conexões, 11 larguras e 72 ângulos do mapa.');
  }finally{
    await browser.close();
  }
}
check().catch(e=>{console.error(e);process.exitCode=1});
