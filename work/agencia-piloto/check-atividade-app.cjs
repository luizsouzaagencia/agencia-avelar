'use strict';
// Exercise the real packaged map, standalone server and chat. Gate just the
// model response so the in-flight Design task is reproducible even offline.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate}=require('./check-navigation.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-atividade-'));
const out=path.resolve(__dirname,'../../outputs');
const port=String(49350+Math.floor(Math.random()*450));
const video=process.env.ORBITA_QA_VIDEO==='1';
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs'),env={...process.env,ORBITA_PORT:port};
for(const k of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|FIREBASE_|SHOPIFY_|OPENAI_)/.test(k))delete env[k];
const stub=path.join(tmp,'stub.cjs');
fs.writeFileSync(stub,`
const mod=require(require('node:path').resolve('codex-bridge.cjs'));
const fs=require('node:fs'),model='gpt-6.3-astra';
mod.createBridge=()=>({
  status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
  async run({generateImage,onEvent,effort}){
    if(!generateImage)return {model,effort,text:'**Luz** para acompanhar você.'};
    onEvent({type:'image-start'});
    for(let n=0;n<600&&!fs.existsSync(__dirname+'/done');n++)await new Promise(r=>setTimeout(r,50));
    const file='../Orbita-Vivara.png';
    const img=fs.existsSync(file)?fs.readFileSync(file).toString('base64'):'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    return {model,effort,text:'Arte',images:['data:image/png;base64,'+img]};
  },close(){}
});`);
const server=spawn(process.execPath,['-r',stub,'local-server.cjs'],{
  cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']
});
let browser,page;
const errors=[];
const el=selector=>page.locator(selector).first();
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  const size={width:1440,height:940};
  page=await browser.newPage({viewport:size,...(video?{recordVideo:{dir:tmp,size}}:{})});
  page.setDefaultTimeout(5500);page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/#local='+device.ticket());
  await el('.m-link .ready').waitFor();
  await navigate(page,'sales');await page.mouse.move(2,2);
  const frame=page.frameLocator('#sales-globe'),globe=frame.locator('canvas[data-earth]');
  await globe.waitFor();
  const wait=ms=>page.waitForTimeout(video?ms:210);
  await wait(1300);
  const shot=async name=>page.screenshot({path:path.join(out,'Orbita-'+name+'.png')});
  if(video)await shot('Globo');
  const b=await globe.boundingBox();
  await page.mouse.move(b.x+b.width*.48,b.y+b.height*.49);await page.mouse.down();
  await page.mouse.move(b.x+b.width*.35,b.y+b.height*.55,{steps:32});await page.mouse.up();
  await page.mouse.move(2,2);await wait(2100);
  await frame.locator('[data-open-agents]').click();
  await el('#constellation').waitFor();await page.mouse.move(2,2);await wait(1200);
  if(video)await shot('Agentes');
  await wait(2000);
  await navigate(page,'chat');
  await el('#m-choice-0').selectOption('Mestre');
  const send=async message=>{await el('.m-box textarea').fill(message);await el('.m-box [data-act=send]').click()};
  await send('Crie um banner para uma loja da Vivara.');
  await el('.m-log .m-live').waitFor();
  await navigate(page,'agents');await page.mouse.move(1,1);
  const link=el('.agent-links line[data-running-agent=Design]');
  await link.waitFor({state:'attached'});
  assert.equal(await page.locator('.agent-links line').count(),1);
  assert.match(await el('#agent-live-task').innerText(),/Design/);
  await el('[data-follow-agent]').click();await page.mouse.move(1,1);
  assert.equal(await el('#agent-detail-name').innerText(),'Design');
  await wait(950);await page.screenshot({path:path.join(__dirname,'../atividade.png')});
  const before=await link.getAttribute('x2');
  await wait(2450);assert.notEqual(before,await link.getAttribute('x2'));
  fs.writeFileSync(path.join(tmp,'done'),'');
  await link.waitFor({state:'detached'});
  await el('#agent-live-info').waitFor({state:'hidden'});
  assert.match(await el('#agent-details .agent-output').textContent(),/Imagem disponível/);
  await el('#agent-details [data-open-task]').click();await el('.m-answer img').waitFor();
  await wait(1800);
  if(video){const recording=page.video();await page.close();await recording.saveAs(path.join(out,'Orbita-Movimento.webm'));return}
  await send('Agora só uma legenda breve para essa imagem.');
  await page.locator('.m-log article').nth(1).waitFor();
  await el('.m-log .m-live').waitFor({state:'hidden'});
  await page.reload();await page.locator('.m-log article').nth(1).waitFor();
  await navigate(page,'agents');await el('[data-orbit-motion]').click();
  await el('#constellation [data-agent="Copy"]').click();
  assert.match(await el('#agent-details .agent-output').innerText(),/^Luz para/);
  await el('#constellation [data-agent="Design"]').click();
  await el('#agent-details [data-open-task]').click();
  await el('.m-found .m-answer img').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Globo → equipe, linha ativa somente para Design, término, nova legenda e histórico de cada agente após recarregar OK.');
}
main().catch(async e=>{console.error(e,errors);process.exitCode=1;await page?.screenshot({path:path.join(__dirname,'../atividade-erro.png')}).catch(()=>{})}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
