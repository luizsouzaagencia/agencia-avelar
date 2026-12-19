'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
process.argv[2]=path.resolve(__dirname,'../../outputs/Orbita-VSL-Relacionamento');
const {read,open,funnel}=require('./qa-conjunto-offline.cjs');
const q=read('VSL','q'),flow=read('Funil','funnel');
const {quiz:source,funnel:plan}=require('../qa-funil-vsl-casais-dados.json');
const original=require('../qa-funil-relacionamento-dados.json').quiz;
assert.deepEqual(flow,plan);
for(const key of ['questions','profiles','title','intro'])assert.deepEqual(q[key],original[key]);
assert.deepEqual(q.vsl,source.vsl);
assert.deepEqual(q.offer,{name:plan.steps[3].name,copy:plan.steps[3].copy,price:37,confirmation:plan.steps[4].copy});
assert.equal(q.vsl.checkout,null);
require('./vsl.cjs').validate(q,{keep:original});
require('./funil.cjs').validate(flow);
async function complete(browser,i){
 const tab=await open(browser,'VSL'),p=tab.page;
 const get=cl=>p.locator('.v-'+cl);
 await p.setViewportSize(i===1?{width:320,height:735}:{width:1366,height:940});
 await p.emulateMedia({colorScheme:i===1?'dark':'light'});
 await get('start').click();
 for(const item of q.questions){
  await get('option').nth(item.keys.indexOf(i+1)).click();await get('next').click();
 }
 assert.equal(await get('profile').textContent(),q.profiles[i].name);
 await p.evaluate(()=>{
   const caption=document.querySelector('.v-caption');window.series=[caption.textContent];
   new MutationObserver(()=>window.series.push(caption.textContent)).observe(caption,{childList:true});
 });
 const local=await get('voice').isVisible();
 await get('play').click();
 await get('cta').waitFor({timeout:110000});
 assert.deepEqual(await p.evaluate(()=>window.series),[q.vsl.opening,...q.vsl.paths[i]]);
 assert.equal(await get('title').textContent(),q.profiles[i].name);
 await get('cta').click();await get('accept').click();await tab.fits();
 assert.ok(await get('confirmation').isVisible());
 console.log('Reprodução contínua real',i+1,'4 cenas, resultado e oferta. Voz disponível',local);
 await tab.close();
}
async function all(browser){
 const tab=await open(browser,'VSL'),p=tab.page;await p.setViewportSize({width:320,height:740});
 const report=await p.evaluate(q=>{
  const el=key=>document.querySelector('.v-'+key), click=key=>el(key).click();
  const check=(n,v)=>{if(!v)throw Error('Rota divergente em '+n)};
  const hits=[0,0,0];let ties=0;
  for(let n=0;n<243;n++){
   const votes=[];let code=n;click('start');
   for(const item of q.questions){
    const pick=code%3;code=Math.floor(code/3);
    votes.push(item.keys[pick]);
    check(n,el('next').disabled);document.querySelectorAll('.v-option')[pick].click();click('next');
   }
   const count=[1,2,3].map(k=>votes.filter(x=>x===k).length);
   const tied=[1,2,3].filter(k=>count[k-1]===Math.max(...count));if(tied.length>1)ties++;
   const i=votes.findLast(k=>tied.includes(k))-1;hits[i]++;
   check(n,el('profile').innerText===q.profiles[i].name);
   for(const line of [q.vsl.opening,...q.vsl.paths[i]]){
    check(n,el('caption').textContent===line);click('forward');
   }
   check(n,el('title').textContent===q.profiles[i].name);click('cta');
   check(n,/37,00/.test(el('price').textContent));click('accept');
   check(n,el('confirmation')&&el('finish'));click('revisit');click('refuse');
   check(n,!el('confirmation')&&el('finish'));click('restart');
  }
  return {hits,ties,decisions:hits.reduce((a,b)=>a+b,0)*2};
 },q);
 assert.deepEqual(report,{hits:[81,81,81],ties:90,decisions:486});
 console.log('Caminhos',report);await tab.close();
 fs.writeFileSync(path.join(process.argv[2],'caminhos.json'),JSON.stringify(report,null,2));
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath});
 try{await Promise.all([all(browser),funnel(browser,flow),...[0,1,2].map(i=>complete(browser,i))])}finally{await browser.close()}
})().catch(e=>{console.error(e.detail||e.stack?.slice(0,600));process.exitCode=1});
