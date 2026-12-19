'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const sample='<!doctype html><html lang="pt-BR"><head><meta http-equiv="refresh" content="0;url=https://externo.test/"><base href="https://externo.test/"><link rel="preload" as="image" href="/foto">'+
  '<style>@import "https://externo.test/test.css";h1{color:#003322}body{background:url(https://externo.test/bg)}</style></head>'+
  '<body class="loja" onload="window.executou=true"><h1>Kit de ervas</h1><img src="orbita-1234abcd.png" alt="Kit" onerror="window.executou=true">'+
  '<a href="https://externo.test" ping="https://externo.test/ping">Comprar</a><a href="#oferta">Oferta</a><div id="oferta">Detalhes</div>'+
  '<img src="https://externo.test/foto" alt="Foto externa"><svg viewBox="0 0 5 5"><script>window.executou=true</script><circle r="2"/><use href="https://externo.test/svg"/></svg>'+
  '<iframe src="https://externo.test/"><\/iframe><form action="https://externo.test"><input></form><script>window.executou=true</script></body></html>';
for(const web of [true,false])test('Página de vendas · HTML estático sem scripts ou rede no '+(web?'site':'Mac'),async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await (await browser.newContext()).newPage();
  page.setDefaultTimeout(3500);
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().route('**/*',route=>{
    if(route.request().url()==='https://orbita.test/')return route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<div id="view-chat"><div id="chat-layout"></div></div><div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div><div id="view-minerador"></div>'});
    requests.push(route.request().url());return route.abort();
  });
  await page.goto('https://orbita.test/');
  for(const file of ['mining-query.js','ofertas.js','mesa.js'])await page.addScriptTag({content:read(file)});
  await page.evaluate(({web,sample})=>{
    window.OrbitaMac={create:()=>({})};
    window.AgencyFiles={mount:()=>({setDisabled(){},clear(){},snapshot:()=>[],busy:()=>false})};
    window.previews=0;
    const desk=async(id,op,b)=>{
      if(op==='status')return Response.json({ready:true,agents:['Página de vendas'],models:[{id:'mock',efforts:['high']}]});
      if(op==='pagePreview'){window.previews++;return Response.json({html:'<h1>Revisada</h1>'})}
      if(op==='image')return Response.json({src:document.createElement('canvas').toDataURL()});
      if(op==='send'){
        const dev=b.message==='código funcional';
        const agent=dev?'Desenvolvimento':'Página de vendas';
        const text=b.message==='incompleta'?sample.slice(0,-15):b.message==='status'?'Ainda preciso criar a página.':'Aqui está\n\x60\x60\x60html\n'+sample+'\n\x60\x60\x60';
        return Response.json({...b,at:Date.now(),state:dev?'failed':'done',hasPagePreview:dev||b.message==='revisada',
          tasks:[{agent,text,state:'done',images:['1234abcd-ace0-4230-9a6e-c2b35017dd85']}],
          events:[{at:Date.now(),label:'OK',agent}]});
      }
      return Response.json({chats:[],feedback:[]});
    };
    if(web)window.OrbitaWeb={remembered:()=>true,paired:()=>true,restore:async()=>{},desk};
    else window.fetch=(url,opts)=>desk('test',url.split('/').at(-1),JSON.parse(opts.body));
    OrbitaDesk.mount({account:{id:'test'},context:()=>({}),activity(){},switchView(){}});
  },{web,sample});
  async function send(msg){
    const index=await page.locator('.m-log article').count();
    await page.fill('.m-box textarea',msg);
    await page.click('[data-act=send]');
    await page.locator('.m-log article').nth(index).locator('.m-answer').waitFor();
  }
  await send('incompleta');
  await send('status');
  assert.equal(await page.locator('[data-act=page-save]').count(),0);
  await send('página');
  await page.click('[data-act=page-open]');
  assert.equal(await page.getAttribute('.m-page-frame','sandbox'),'');
  const frame=page.frameLocator('.m-page-frame');
  assert.equal(await frame.getByRole('heading',{name:'Kit de ervas',exact:true}).textContent(),'Kit de ervas');
  assert.equal(await frame.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth}),300);
  await page.click('[data-act=close]');
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-act=page-save]')]);
  const saved=fs.readFileSync(await download.path(),'utf8');
  assert.doesNotMatch(saved,/<script|<iframe|<form|<input|onload=|onerror=|<link|<use |http-equiv="refresh"/i);
  assert.match(saved,/Content-Security-Policy/);
  assert.match(saved,/<svg viewBox="0 0 5 5"><circle r="2">/);
  const file=await page.context().newPage();
  await file.setContent(saved);
  assert.equal(await file.locator('body').getAttribute('class'),'loja');
  assert.equal(await file.locator('h1').evaluate(n=>getComputedStyle(n).color),'rgb(0, 51, 34)');
  assert.equal(await file.locator('a[href]').getAttribute('href'),'#oferta');
  assert.equal(await file.evaluate(()=>window.executou),undefined);
  await send('código funcional');
  const task=page.locator('.m-log article').last().locator('[data-stage]');
  assert.equal(await task.locator('button[data-act=page-save]').count(),1);
  assert.ok(await task.evaluate(el=>Boolean(el.querySelector('[data-act=page-open]').compareDocumentPosition(el.querySelector('figure'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  await task.locator('[data-act=page-open]').click();
  assert.equal(await page.getAttribute('.m-page-frame','sandbox'),'');
  assert.equal(await frame.getByRole('heading',{name:'Kit de ervas',exact:true}).textContent(),'Kit de ervas');
  await page.click('[data-act=close]');
  assert.equal(await page.evaluate(()=>window.previews),0);
  if(!web){
    await send('revisada');
    await page.locator('[data-act=page-open]').last().click();
    assert.equal(await frame.locator('h1').textContent(),'Revisada');
    assert.equal(await page.evaluate(()=>window.previews),1);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
});
