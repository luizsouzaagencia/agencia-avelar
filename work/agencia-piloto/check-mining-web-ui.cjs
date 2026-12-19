'use strict';
// Real UI, isolated Chromium. All requests, including navigation, are local fixtures.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
test('Biblioteca no painel web abre por padrão após permissão e respeita a preferência e as restrições do pedido',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(3000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({contentType:'text/html; charset=utf-8',body:
    '<div id="view-chat"><div id="chat-layout"></div></div><div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div><div id="view-minerador"></div>'
  }):route.abort());
  await page.goto('https://orbita.test/');
  for(const file of ['mining-query.js','ofertas.js','mesa.js'])await page.addScriptTag({content:read(file)});
  await page.evaluate(async()=>{
    window.OrbitaMac={create:()=>({})};
    window.AgencyFiles={mount:()=>({setDisabled(){},clear(){},snapshot:()=>[],busy:()=>false})};
    window.sent=[];window.refreshed=0;window.grant=false;
    window.OrbitaWeb={remembered:()=>true,paired:()=>true,restore:async()=>{},libraryAccess:async(id,enable)=>window.grant=enable,desk:async(id,op,b)=>{
      if(op==='status')return Response.json({ready:true,agents:['Pesquisa de produto'],models:[{id:'mock',efforts:['high']}],metaLibrary:window.grant});
      if(op==='offers')return Response.json({rows:[{id:'9',title:'A',source:'web',format:'VIDEO'}],offset:0,counts:{todos:1}});
      if(op==='refreshCreative'){window.refreshed++;return Response.json({ok:true})}
      if(op==='send'){
        window.sent.push(b);
        if(window.failSearch)return Response.json({...b,at:Date.now(),state:'failed',error:'Consulta interrompida.',
          tasks:[{agent:'Mestre',state:'done'},{agent:'Pesquisa de produto',kind:'mining',state:'failed'}],events:[]});
        if(b.openLibrary)return Response.json({...b,at:Date.now(),state:'done',events:[],
          tasks:[{agent:'Mestre',state:'done'},{agent:'Pesquisa de produto',kind:'mining',state:'done',
            miningSearch:{openLibrary:true,message:b.message},offers:{added:1}}]});
        return Response.json({...b,at:Date.now(),state:'done',tasks:[{agent:'Mestre',state:'done',images:[]}],events:[{at:Date.now(),label:'OK',agent:'Mestre'}]});
      }
      return Response.json({chats:[],feedback:[]});
    }};
    window.mount=()=>window.desk=OrbitaDesk.mount({account:{id:'test'},context:()=>({}),activity(){},switchView(){}});
    window.mount();
    await desk.offers.show();
  });
  const chat=page.locator('.m-box [data-open-library]'),modal=page.locator('.of-modal [data-open-library]');
  const text=page.locator('.m-box textarea'),refresh=page.locator('[data-refresh-creative]');
  await text.fill('Minerador, ache 3 ofertas escaladas.');
  assert.equal(await chat.isVisible(),false);
  await page.click('[data-nova]');
  assert.equal(await modal.isVisible(),false);
  assert.equal(await refresh.count(),0);
  assert.match(await page.locator('[data-library-help]').innerText(),/Permitir a Biblioteca da Meta/);
  await page.click('.of-modal [data-dismiss]');
  await page.click('[data-act=connection]');
  await page.getByRole('button',{name:'Permitir a Biblioteca da Meta'}).click();
  await page.getByRole('button',{name:'Desativar a Biblioteca da Meta'}).waitFor();
  await page.click('[data-act=m-reconnect]');
  await chat.waitFor();
  assert.equal(await chat.isChecked(),true);
  await refresh.click();
  assert.equal(await page.evaluate(()=>window.refreshed),1);
  await page.click('[data-act=send]');
  await text.fill('Minerador, procure anúncios sem abrir outra guia.');
  assert.equal(await chat.isVisible(),false);
  await page.click('[data-act=send]');
  await text.fill('Faça uma legenda de verão.');
  await page.click('[data-act=send]');
  for(const enabled of [false,true]){
    await page.click('[data-nova]');
    await page.fill('#of-request','Encontre lojas de casa.');
    await modal.setChecked(enabled);
    await page.click('.of-modal [type=submit]');
    assert.equal(await page.locator('.of-modal [role=alert]').textContent(),'');
  }
  assert.deepEqual(await page.evaluate(()=>window.sent.map(b=>b.openLibrary)),[true,false,false,false,true]);
  const request='Procura para mim anúncios escalados de pedagogia, receitas, pelo menos cinco escalados com 50 anúncios.';
  await page.selectOption('#m-choice-0','Automático');
  await text.fill(request);
  await chat.uncheck();
  await page.evaluate(()=>{desk.destroy();mount()});
  await text.fill(request);
  await chat.waitFor();
  assert.equal(await chat.isChecked(),false);
  await page.evaluate(()=>{window.failSearch=true});
  await page.click('[data-act=send]');
  const direct=page.getByRole('button',{name:'Pesquisar na Meta'});
  await direct.waitFor();
  await page.evaluate(()=>{window.failSearch=false});
  await text.fill('Minerador, pesquise outras ofertas.');
  await chat.check();
  await page.click('[data-act=retry]');
  await direct.click();
  const [original,retry,explicit]=await page.evaluate(()=>window.sent.slice(-3));
  assert.equal(original.openLibrary,false);
  assert.equal(retry.retry,original.id);
  assert.equal(retry.openLibrary,false);
  assert.equal(explicit.retry,undefined);
  assert.equal(explicit.openLibrary,true);
  assert.equal(explicit.message,request);
  assert.equal(explicit.chat,original.chat);
  assert.equal(await text.inputValue(),'Minerador, pesquise outras ofertas.');
  await text.fill('mais 3 legendas');
  assert.equal(await chat.isVisible(),false);
  await text.fill('mais três');
  await chat.waitFor();
  await page.click('[data-act=send]');
  assert.equal(await page.evaluate(()=>window.sent.at(-1).openLibrary),true);
  await text.fill('agora em Portugal');
  await chat.waitFor();
  await text.fill('Minerador, procure anúncios sem usar a internet.');
  assert.equal(await chat.isVisible(),false);
  await page.click('[data-act=send]');
  assert.equal(await page.evaluate(()=>window.sent.at(-1).openLibrary),false);
  await page.evaluate(()=>window.dispatchEvent(new Event('orbita-codex-revoked')));
  assert.equal(await refresh.count(),0);
  assert.equal(await direct.isVisible(),false);
  assert.deepEqual(errors,[]);
});
