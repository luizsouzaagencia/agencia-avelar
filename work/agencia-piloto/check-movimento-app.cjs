'use strict';
// Real packaged renderer and server, temporary account and offline Codex stub.
// The moving map is sampled through DOM coordinates rather than animation names.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate}=require('./check-navigation.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-movimento-'));
const out=path.resolve(__dirname,'../verify-movimento');
fs.mkdirSync(out,{recursive:true});
const port=String(48800+Math.floor(Math.random()*500));
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs'),env={...process.env,ORBITA_PORT:port};
for(const k of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|FIREBASE_|SHOPIFY_|OPENAI_)/.test(k))delete env[k];
const stub=path.join(tmp,'stub.cjs');
fs.writeFileSync(stub,`
const mod=require(require('node:path').resolve('codex-bridge.cjs'));
mod.createBridge=()=>({
  status:async()=>({ready:true,models:[{id:'gpt-6.3-astra',efforts:['ultra']}]}),
  run:async()=>{throw Error('O mapa não deve acionar a IA durante a navegação.')},
  close(){}
});`);
const server=spawn(process.execPath,['-r',stub,'local-server.cjs'],{
  cwd:path.resolve(__dirname,'../../outputs/Orbita-Mac'),env,stdio:['ignore','pipe','inherit']
});
let browser;
const errors=[],failures=[],measurements=[],issues=[];
const map=p=>p.locator('#constellation');
const orbit=(p,key)=>p.locator('#agent-map-controls [data-orbit-'+key+']');
const row=(p,name)=>map(p).locator('button[data-agent="'+name+'"]');
const save=(page,file)=>page.screenshot({path:path.join(out,file+'.png')});
const selected=p=>map(p).locator('button[aria-pressed=true]').getAttribute('data-agent');
const centered=p=>map(p).evaluate(root=>root.scrollIntoView({block:'center',behavior:'instant'}));
const point=async p=>map(p).evaluate(root=>{
  const box=root.getBoundingClientRect();
  return [...root.querySelectorAll('button[data-agent] .agent-icon')].map(el=>{
    const r=el.getBoundingClientRect();
    return [r.left-box.left+r.width/2,r.top-box.top+r.height/2];
  });
});
const delta=(a,b)=>Math.max(...a.map(([x,y],i)=>Math.hypot(b[i][0]-x,b[i][1]-y)));
async function motion(p,what,expect,hold=false){
  if(!hold)await p.mouse.move(1,1);
  if(!hold){
    assert.equal(await map(p).getAttribute('data-motion'),expect?'on':'off');
    assert.equal(await orbit(p,'motion').getAttribute('aria-label'),expect?'Pausar movimento':'Retomar movimento');
  }
  await p.waitForTimeout(180);
  const start=await point(p);
  const offsets=[];
  for(let i=0;i<6;i++){
    await p.waitForTimeout(170);
    offsets.push(delta(start,await point(p)));
    if(expect){
      const check=await map(p).evaluate(geometry);
      if(check.problems.length)issues.push({what,width:p.viewportSize().width,step:i,...check});
    }
  }
  const d=Math.max(...offsets);
  measurements.push({what,offsets:offsets.map(n=>+n.toFixed(3))});
  console.log(what,d.toFixed(2),'px');
  if(expect)assert(d>.25,what+' · os agentes ficaram imóveis.');
  else assert(d<.1,what+' · houve deslocamento com o mapa parado.');
}
async function selectAgent(p,name,mobile=false){
  const button=row(p,name),icon=button.locator('.agent-icon');
  // A continuously animated element may never pass Playwright's "stable" check.
  const rect=await icon.boundingBox();
  const xy=[rect.x+rect.width/2,rect.y+rect.height/2];
  if(mobile)await p.touchscreen.tap(...xy);else await p.mouse.click(...xy);
  const title=await button.locator('strong').textContent();
  await p.waitForFunction(text=>document.querySelector('#agent-detail-name')?.textContent===text,title,{timeout:1600});
  assert.equal(await selected(p),name);
  assert.equal(await p.locator('[data-agent-command]').getAttribute('data-agent-owner'),name);
}
async function controls(p,mobile){
  const activate=locator=>mobile?locator.tap():locator.click();
  const scale=()=>orbit(p,'scale').textContent();
  assert.equal(await scale(),'100%');
  await activate(orbit(p,'zoom="1"'));assert.equal(await scale(),'120%');
  await activate(orbit(p,'zoom="-1"'));assert.equal(await scale(),'100%');
  await centered(p);
  const before=await point(p),agent=await selected(p);
  const box=await map(p).boundingBox(),x=Math.round(box.x+box.width*.16),y=Math.round(box.y+box.height*.25);
  if(mobile){
    const client=await p.context().newCDPSession(p);
    const touch=(type,dx)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:dx===null?[]:[{x:x+dx,y}]});
    await touch('touchStart',0);
    for(const dx of [10,23,48,79,101])await touch('touchMove',dx);
    await touch('touchEnd',null);await client.detach();
  }else{
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+132,y+1,{steps:10});await p.mouse.up();
  }
  await p.waitForTimeout(180);
  assert(delta(before,await point(p))>8,'Arrastar não alterou a posição dos agentes.');
  assert.equal(await selected(p),agent,'Arrastar selecionou outro agente.');
  await activate(orbit(p,'zoom="1"'));
  await activate(orbit(p,'reset'));assert.equal(await scale(),'100%');
  await p.waitForTimeout(250);
  assert(await orbit(p,'reset').isDisabled(),'O mapa não voltou à vista inicial.');
}
async function theme(p,expected){
  const toggle=p.locator('#app-header [data-theme-toggle]');
  if(!await toggle.isVisible())await p.locator('#mobile-nav-toggle').click();
  await toggle.click();
  assert.equal(await p.locator('html').getAttribute('data-theme'),expected);
  if(await p.locator('#mobile-nav-toggle').getAttribute('aria-expanded')==='true')await p.locator('#mobile-nav-toggle').click();
  await p.mouse.move(1,1);await p.waitForTimeout(200);
}
async function desktop(p){
  await save(p,'agentes-claro');
  await motion(p,'Desktop, movimento inicial',true);
  const marker=await row(p,'Design').locator('.agent-icon').boundingBox();
  await p.mouse.move(marker.x+marker.width/2,marker.y+marker.height/2);
  await motion(p,'Desktop, ponteiro sobre o agente',false,true);
  await selectAgent(p,'Design');
  await p.mouse.move(1,1);
  await p.keyboard.press('ArrowRight');
  assert.notEqual(await selected(p),'Design');
  await motion(p,'Desktop, foco pelo teclado',false,true);
  await orbit(p,'motion').click();
  await motion(p,'Desktop, pausa',false);
  await controls(p,false);
  for(const name of await map(p).locator('button[data-agent]').evaluateAll(nodes=>nodes.map(b=>b.dataset.agent))){
    await centered(p);await selectAgent(p,name);
  }
  console.log(require('./mestre.cjs').agents.length,'seleções individuais e detalhes verificados.');
  await orbit(p,'motion').click();
  await motion(p,'Desktop, retomada',true);
  await theme(p,'dark');await save(p,'agentes-escuro');
  await theme(p,'light');
  await centered(p);await selectAgent(p,'Quiz');
  await p.locator('#agent-details [data-agent-command]').click();
  await p.locator('#view-chat').waitFor();
  assert.equal(await p.locator('#m-choice-0').inputValue(),'Quiz');
  assert.match(await p.locator('.m-box textarea').inputValue(),/quiz de estilo/i);
}
async function phone(p){
  await save(p,'agentes-celular');
  await motion(p,'Celular, movimento inicial',true);
  await orbit(p,'motion').tap();await motion(p,'Celular, pausa',false);
  await controls(p,true);
  await centered(p);await selectAgent(p,'Design',true);
  await p.locator('#agent-details [data-agent-map-back]').tap();
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.agent),'Design');
  await orbit(p,'motion').tap();
  await motion(p,'Celular, retomada',true);
  await theme(p,'dark');await centered(p);await save(p,'agentes-celular-escuro');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
async function reduced(p){
  await motion(p,'Reduzir movimento do sistema',false);
  await orbit(p,'turn="1"').click();
  await motion(p,'Reduzir movimento após giro manual',false);
  await orbit(p,'reset').click();
}
// Distinguish real overlap (visible labels, icons or hit targets) from the
// visually hidden 1x1 names that accompany numbered markers on compact screens.
function geometry(root){
  const bounds=root.getBoundingClientRect();
  const items=[],problems=[];
  for(const button of root.querySelectorAll('button[data-agent]')){
    const name=button.dataset.agent;
    for(const key of ['icon','label']){
      const el=button.querySelector('.agent-'+key),r=el.getBoundingClientRect();
      if(r.width<3||r.height<3||getComputedStyle(el).visibility==='hidden')continue;
      if(key==='icon'){
        const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        if(hit?.closest('button')!==button)problems.push(name+' inacessível no centro');
      }
      if(r.x<bounds.x-1||r.y<bounds.y-1||r.right>bounds.right+1||r.bottom>bounds.bottom+1)problems.push(name+' '+key+' cortado');
      for(const other of items){
        if(name===other.name)continue;
        const b=other.r;
        const dx=Math.min(b.right,r.right)-Math.max(b.x,r.x),dy=Math.min(b.bottom,r.bottom)-Math.max(b.y,r.y);
        if(dx<=2||dy<=2)continue;
        if(key==='icon'&&other.key==='icon'&&Math.hypot(r.x+r.width/2-b.x-b.width/2,r.y+r.height/2-b.y-b.height/2)>=(r.width+b.width)/2-1)continue;
        problems.push(name+' '+key+' / '+other.name+' '+other.key+' ('+Math.round(dx)+'×'+Math.round(dy)+')');
      }
      items.push({name,key,r});
    }
  }
  return {problems,labels:items.filter(item=>item.key==='label').length,icons:items.filter(item=>item.key==='icon').length};
}
async function sweep(p){
  let total=0;
  for(const width of [320,390,680,681,768,981,1024,1152,1280,1440,1728]){
    await p.setViewportSize({width,height:1000});
    await centered(p);await p.waitForTimeout(90);
    let first=true;
    for(let step=0;step<12;step++){
      const {problems,labels,icons}=await map(p).evaluate(geometry);
      if(icons!==require('./mestre.cjs').agents.length)problems.push(icons+' marcadores visíveis');
      if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))problems.push('Rolagem horizontal');
      if(problems.length){
        issues.push({width,step,labels,icons,problems});
        if(first){first=false;await save(p,'colisao-'+width)}
      }
      total++;
      await orbit(p,'turn="1"').press('Enter');
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    }
    if(!await orbit(p,'reset').isDisabled())await orbit(p,'reset').click();
  }
  console.log('Posições e larguras analisadas',total,'· problemas',issues.length);
  if(issues.length)console.log('Amostra',JSON.stringify(issues.slice(0,3)));
  assert.equal(issues.length,0,'Ver posições problemáticas em movimento.json.');
}
async function session(work,mobile=false,reduce=false){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},
    hasTouch:mobile,isMobile:mobile,reducedMotion:reduce?'reduce':'no-preference'});
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto('http://127.0.0.1:'+port+'/#local='+device.ticket());
    await page.locator('.m-link .ready').waitFor({state:'attached'});
    await navigate(page,'agents');
    await orbit(page,'motion').waitFor();
    assert.equal(await map(page).locator('button[data-agent]').count(),require('./mestre.cjs').agents.length);
    await page.mouse.move(1,1);
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(250);
    await work(page);
    fs.rmSync(path.join(out,'erro-'+work.name+'.png'),{force:true});
    console.log(work.name,'OK');
  }catch(e){
    failures.push(work.name+' · '+e.message);
    console.error(work.name,e.message);
    await save(page,'erro-'+work.name).catch(()=>{});
  }finally{await page.close()}
}
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  await Promise.all([session(desktop),session(phone,true),session(reduced,false,true),session(sweep,false,true)]);
  fs.writeFileSync(path.join(out,'movimento.json'),JSON.stringify({measurements,issues,errors,failures},null,2));
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
