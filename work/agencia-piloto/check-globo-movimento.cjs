'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const runtime=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(runtime)?runtime:'playwright');
(async()=>{
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined)});
try {
const html=fs.readFileSync(path.join(__dirname,'globe.html'),'utf8').replace('data-sales-mode="account"','data-sales-mode="device"');
const p=await browser.newPage({viewport:{width:1440,height:960}});
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
p.setDefaultTimeout(5000);
await p.setContent('<style>body{margin:0}iframe{width:100%;height:950px;border:0}</style><iframe></iframe>');
await p.evaluate(src=>{window.views=[];window.addEventListener('message',e=>{if(e.data.type==='orbita:globe-view')views.push(e.data.view)});document.querySelector('iframe').srcdoc=src},html);
const f=p.frameLocator("iframe"),canvas=f.locator('[data-earth]'),btn=f.locator('[data-rotate]'),sel=f.locator('[data-country]');
await canvas.waitFor();
await p.waitForFunction(()=>window.views.length>1);
const snap=()=>p.evaluate(()=>views.at(-1));
const post=data=>p.evaluate(data=>document.querySelector('iframe').contentWindow.postMessage(data,'*'),data);

const pause=async()=>{
  await p.waitForTimeout(100);
  const count=await p.evaluate(()=>views.length);
  await p.waitForTimeout(540);
  assert.equal(await p.evaluate(()=>views.length),count,'Movimento suspenso');
};
const playing=async state=>{
  await f.locator('[data-rotate][data-state="'+(state?'playing':'paused')+'"]').waitFor();
  assert.match(await btn.getAttribute('aria-label'),state?/Pausar/:/Retomar/);
};
const moved=async()=>{
  const old=await snap();
  await p.waitForFunction(lon=>views.at(-1).lon!==lon,old.lon);
};
await playing(true);
const initial=await snap();
await moved();
assert.ok((await snap()).lon>initial.lon,'Giro progressivo');
await btn.click();
await playing(false);
await pause();
const paused=await snap();
assert.equal(paused.rotation,false);
await p.evaluate(src=>{
  document.querySelector('iframe').remove();
  const frame=document.createElement('iframe');
  frame.srcdoc=src;
  window.views=[];
  document.body.append(frame);
},html);
await sel.locator('option[value="BR"]').waitFor({state:'attached'});
await post({type:'orbita:restore-view',view:paused});
await playing(false);
await pause();
assert.deepEqual(await snap(),paused);
await canvas.press('Space');
await playing(true);
await moved();
await sel.selectOption('BR');
await playing(false);
await pause();
assert.equal((await snap()).iso,'BR');
await post({type:'orbita:theme',theme:'dark'});
await f.locator('html[data-theme="dark"]').waitFor({state:'attached'});
await pause();
assert.equal(await sel.inputValue(),'BR');
await f.locator('[data-reset]').click();
await playing(true);
await moved();
await f.locator('[data-zoom-in]').click();
await playing(false);
await pause();
assert.ok((await snap()).zoom>1);
const box=await canvas.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
await p.mouse.move(x,y);await p.mouse.down();
await p.mouse.move(x+80,y+10,{steps:8});await p.mouse.up();
await p.waitForTimeout(100);
const release=await snap();
await moved();
assert.ok((await snap()).lon<release.lon,'A inércia conserva a direção do arraste');
await p.waitForTimeout(1340);
await pause();
await canvas.press('Home');
await playing(true);
await moved();
await p.evaluate(()=>document.querySelector('iframe').style.display='none');
await pause();
await p.evaluate(()=>document.querySelector('iframe').style.display='');
await moved();
await p.emulateMedia({reducedMotion:'reduce'});
await playing(false);
await pause();
await p.emulateMedia({reducedMotion:'no-preference'});
await playing(true);
await moved();
for(const width of [320,390,768,1440]){
  await p.setViewportSize({width,height:960});
  await p.waitForTimeout(80);
  assert.ok(await f.locator('.pv-map-tools').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Controles em '+width+' px');
  assert.ok(await f.locator('#painel-vendas-terra').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Painel em '+width+' px');
}
console.log('Globo · rotação, pausa, remontagem, teclado, país, tema, zoom, inércia, tela oculta, preferência do sistema e 320–1440 px aprovados.');

assert.deepEqual(errors,[]);
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
