'use strict';
// Runs both the embedded view and a standalone export, without a network,
// user profile, cloud voice or credentials.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=';
const q={
  title:'Seu estilo em linho',intro:'Descubra a composição para o seu dia.',
  photos:[png,'https://pendente.invalid/img.jpg'],token:'dado-privado',
  profiles:[{name:'Essencial',description:'Camisa de linho com corte reto.'},{name:'Casual',description:'Calça ampla de linho.'}],
  questions:[{text:'Onde vai usar?',options:['No trabalho','Na praia'],keys:[1,2]},{text:'O que prefere?',options:['Movimento','Estrutura'],keys:[2,1]}],
  vsl:{opening:'Olá, {nome}. Veja a sua seleção.',paths:[['Alfaiataria.','Invista em um corte reto.'],['Leveza.','Aposte em linho.','Explore o movimento.']],cta:'Conheça a coleção',checkout:'https://exemplo.invalid/colecao'}
};
const html='<body id="vsl-page"><style id="orbita-vsl-styles">'+read('vsl.css')+'</style><main class="orb-vsl"></main></body>';
let browser;
async function test(){
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  const ctx=await browser.newContext({offline:true});
  const errors=[],requests=[];
  ctx.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
  const open=async width=>{
    const page=await ctx.newPage();
    page.setDefaultTimeout(4000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize({width,height:860});
    return page;
  };
  const p=await open(1280);
  const mount=async(data,localVoice=false)=>{
    await p.setContent(html);
    await p.addScriptTag({content:read('vsl.js')});
    await p.evaluate(({data,localVoice})=>{
      window.spoken=[];
      const available=[{lang:'pt-BR',localService:false},{lang:'en-US',localService:true}];
      if(localVoice)available.push({lang:'pt-BR',localService:true});
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
        getVoices:()=>available,speak(u){spoken.push([u.text,u.voice.lang,u.voice.localService])},cancel(){}
      }});
      Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text}}});
      window.OrbitaVSL.play(document.querySelector('main'),data);
    },{data,localVoice});
  };
  const fit=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll('.v-frame,.v-body,.v-name,.v-controls,button,.v-cta')].every(e=>e.scrollWidth<=e.clientWidth+1)));
  const act=(page,key)=>page.locator('.v-'+key).click();
  const text=(page,key)=>page.locator('.v-'+key).innerText();
  async function answer(page,last){
    await fit(page);
    await page.locator('.v-name').fill('LeitoraQA');
    await act(page,'start');await fit(page);
    for (const [i,j] of [0,last].entries()){
      assert.ok(await page.locator('.v-next').isDisabled());
      await page.locator('.v-option').nth(j).click();
      if(i===1){
        await act(page,'back');await act(page,'next');
        assert.equal(await page.locator('.v-option').nth(j).getAttribute('aria-pressed'),'true');
      }
      await act(page,'next');
    }
    assert.match(await text(page,'caption'),/LeitoraQA/);
    assert.equal(await page.locator('.v-cta').count(),0);
    await fit(page);
  }
  // Check the first frame before the image load event can adjust cropping.
  const banner=await p.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=720;canvas.height=270;
    return canvas.toDataURL();
  });
  await p.setViewportSize({width:375,height:812});
  await mount({...q,photos:[banner]});
  await p.locator('.v-photo').evaluate(img=>img.decode());
  const framing=await p.evaluate(()=>{
    const click=cls=>document.querySelector('.v-'+cls).click();
    const objectFit=()=>getComputedStyle(document.querySelector('.v-photo')).objectFit;
    click('start');
    for(let i=0;i<2;i++){click('option');click('next')}
    const first=objectFit();
    for(let i=0;i<3;i++)click('forward');
    return [first,objectFit()];
  });
  assert.deepEqual(framing,['contain','contain']);
  await p.setViewportSize({width:1280,height:860});
  await mount(q);
  await answer(p,0);
  assert.equal(await p.locator('.v-voice').isVisible(),false);
  await act(p,'play');
  assert.equal(await text(p,'play'),'Pausar');
  await act(p,'play');
  await act(p,'forward');assert.equal(await text(p,'caption'),'Leveza.');
  for(let i=0;i<3;i++)await act(p,'forward');
  assert.equal(await text(p,'title'),'Casual');
  assert.equal(await p.locator('.v-cta').getAttribute('href'),q.vsl.checkout);
  assert.equal(await p.locator('.v-cta').getAttribute('rel'),'noopener noreferrer');
  assert.match(await p.locator('main').innerText(),/empate/);
  assert.deepEqual(await p.evaluate(()=>spoken),[]);
  await act(p,'replay');assert.match(await text(p,'caption'),/LeitoraQA/);
  const exported=await p.evaluate(async data=>{
    let file;
    window.OrbitaVSL.save(data,(name,url)=>{file={name,url}});
    const html=await (await fetch(file.url)).text();
    URL.revokeObjectURL(file.url);return {html,name:file.name};
  },{...q,intro:'Material </script><b>de teste</b>'});
  assert.match(exported.name,/^vsl-.*\.html$/);
  assert.doesNotMatch(exported.html,/LeitoraQA|dado-privado|pendente.invalid|<b>de teste/);
  assert.match(exported.html,/connect-src 'none'/);
  const mobile=await open(340);
  await mobile.setContent(exported.html);
  assert.equal(await mobile.locator('main b').count(),0);
  await answer(mobile,1);
  await act(mobile,'forward');assert.equal(await text(mobile,'caption'),'Alfaiataria.');
  await act(mobile,'forward');await act(mobile,'forward');await fit(mobile);
  assert.equal(await text(mobile,'title'),'Essencial');
  await act(mobile,'restart');assert.equal(await mobile.locator('.v-name').inputValue(),'');
  await mount({...q,photos:[],vsl:{...q.vsl,checkout:null}},true);
  await answer(p,1);
  assert.equal(await p.locator('img').count(),0);
  assert.deepEqual(await p.evaluate(()=>spoken),[]);
  await act(p,'voice');await act(p,'play');
  assert.deepEqual(await p.evaluate(()=>spoken),[['Olá, LeitoraQA. Veja a sua seleção.','pt-BR',true]]);
  await act(p,'play');
  for(let i=0;i<3;i++)await act(p,'forward');
  assert.equal(await p.locator('.v-cta').count(),0);
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('VSL · perfis, desempate, nome local, voz opcional, replay, link, HTML offline e tela estreita OK');
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>browser?.close());
