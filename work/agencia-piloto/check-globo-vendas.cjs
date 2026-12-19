'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const runtime=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(runtime)?runtime:'playwright');
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const html=fs.readFileSync(path.join(__dirname,'globe.html'),'utf8').replace('data-sales-mode="account"','data-sales-mode="device"');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined)});
  try {
    const p=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce',offline:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.route('https://orbita.test/',r=>r.fulfill({contentType:'text/html',body:'<style>body{margin:0}iframe{width:100%;height:1500px;border:0}</style><iframe sandbox="allow-scripts"></iframe>'}));
    await p.goto('https://orbita.test/');
    await p.evaluate(src=>{
      window.requests=[];
      window.addEventListener('message',e=>{if(e.data?.type==='orbita:refresh-store')requests.push(e.data.range)});
      document.querySelector('iframe').srcdoc=src;
    },html);
    const f=p.frameLocator('iframe'),globe=f.locator('[data-earth]'),selection=f.locator('[data-selection]');
    const list=f.locator('[data-destination]'),legend=f.locator('.pv-legend');
    const post=data=>p.evaluate(data=>document.querySelector('iframe').contentWindow.postMessage(data,'*'),data);
    const report={countries:[{code:'BR',orders:2},{code:'US',orders:8},{code:'JP',orders:1}],ordersWithPayment:12,
      unlocated:1,currency:'BRL',netCents:82000,grossCents:90000,refundedCents:8000,ordersCreated:16};
    const payments={...report,currency:'USD',unlocatedGrossCents:7500,countries:report.countries.map(place=>({...place,grossCents:place.orders*7500})),
      paidOrders:Array.from({length:12},(_,i)=>({name:'#'+(121-i),code:i===1?'JP':i===2?'':i>9?'BR':'US',grossCents:7500,
        paidAt:new Date(Date.parse('2026-01-31T01:12:00Z')-i*60000).toISOString()}))};
    const range=f.locator('[data-sales-range]'),panel=f.locator('[data-paid-orders]');
    const store=payload=>post({type:'orbita:store',payload:{
      configured:true,source:'Shopify',period:{first:'2026-01-30',last:'2026-01-31'},customers:85,...payload}});
    const pin=async()=>globe.evaluate(async c=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const {width:w,height:h}=c,rgba=c.getContext('2d').getImageData(0,0,w,h).data;
      const pixels=[];
      for(let i=0;i<rgba.length;i+=4){
        if(rgba[i]===40&&rgba[i+1]===85&&rgba[i+2]===200)pixels.push([i/4%w,Math.floor(i/4/w)]);
      }
      return {total:pixels.length,center:pixels.some(([x,y])=>Math.hypot(x-w/2,y-h/2)<3)};
    });
    await globe.waitFor();
    assert.equal(await list.count(),0);
    await store({sales:report,shopifyHandle:'loja-teste'});
    await f.locator('[data-view-orders]').waitFor();
    await list.first().waitFor();
    assert.match(await f.locator('.pv-eyebrow').innerText(),/30\/01\/2026 a 31\/01\/2026/i);
    assert.deepEqual(await list.evaluateAll(items=>items.map(el=>el.dataset.destination)),['US','BR','JP']);
    assert.match(await legend.innerText(),/1 pedido pago sem país informado/);
    assert.match(await f.locator('[data-source-status]').innerText(),/entrega.*cobrança/);
    assert.ok((await pin()).total>100);
    for(const key of ['yesterday','7d','30d','today']){
      await range.selectOption(key);
      await p.waitForFunction(k=>requests.at(-1)===k,key);
    }
    await store({sales:payments,range:'7d',period:{first:'2026-01-25',last:'2026-01-31'}});
    await panel.waitFor();
    assert.equal(await range.inputValue(),'7d');
    await f.locator('[data-refresh-store]').click();
    await p.waitForFunction(()=>requests.length===5&&requests.at(-1)==='7d');
    assert.match(await f.locator('[data-destination="US"]').innerText(),/US\$\s*600,00/);
    assert.match(await legend.innerText(),/sem país informado · US\$\s*75,00/);
    await panel.locator('summary').click();
    const rows=panel.locator('tbody tr');
    assert.equal(await rows.count(),12);
    assert.match(await rows.first().innerText(),/#121.*Estados Unidos.*30\/01.*22:12.*US\$\s*75,00/s);
    assert.match(await rows.nth(2).innerText(),/Não informado/);
    await f.locator('[data-destination="JP"]').click();
    assert.match(await selection.innerText(),/Japão · 1 pedido pago · US\$\s*75,00/);
    await store({sales:{...payments,currency:'BRL'},range:'7d',period:{first:'2026-01-25',last:'2026-01-31'}});
    await rows.first().filter({hasText:/R\$\s*75,00/}).waitFor();
    assert.equal(await panel.evaluate(el=>el.open),true);
    assert.equal(await f.locator('[data-country]').inputValue(),'JP');
    assert.ok((await pin()).center);
    await f.locator('[data-reset]').click();
    await pin();
    if(process.env.GLOBE_CHECK_PREVIEW)await p.screenshot({path:'/tmp/globo-vendas-desktop.png'});
    const many={...payments,paidOrders:payments.paidOrders.concat(payments.paidOrders),ordersWithPayment:24};
    await store({sales:many,range:'30d'});
    await panel.locator('.pv-orders-total').filter({hasText:'20 de 24'}).waitFor();
    assert.equal(await rows.count(),20);
    await store({sales:report,range:'today'});
    await panel.waitFor({state:'hidden'});
    await f.getByRole('button',{name:'Japão · 1 pedido pago'}).click();
    assert.equal(await selection.innerText(),'Japão · 1 pedido pago');
    assert.equal(await f.locator('[data-country]').inputValue(),'JP');
    assert.ok((await pin()).center);
    await f.locator('[data-destination="BR"]').press('Enter');
    assert.equal(await selection.innerText(),'Brasil · 2 pedidos pagos');
    assert.ok((await pin()).center);
    await globe.click();
    assert.equal(await f.locator('[data-destination="BR"]').getAttribute('aria-pressed'),'true');
    await f.locator('[data-reset]').click();
    assert.equal(await f.locator('[data-country]').inputValue(),'');
    assert.equal(await f.locator('[data-destination="BR"]').getAttribute('aria-pressed'),'false');
    await post({type:'orbita:theme',theme:'dark'});
    await f.locator('html[data-theme=dark]').waitFor();
    assert.ok((await pin()).total>100);
    for(const width of [768,390,320]){
      await p.setViewportSize({width,height:900});
      await f.locator('[data-destination="US"]').click();
      assert.equal(await selection.innerText(),'Estados Unidos · 8 pedidos pagos');
      assert.ok((await pin()).center);
      assert.equal(await f.locator('html').evaluate(el=>el.scrollWidth>el.clientWidth),false);
      await store({sales:payments,range:'30d'});
      await panel.waitFor();
      assert.equal(await f.locator('html').evaluate(el=>el.scrollWidth>el.clientWidth),false);
      assert.equal(await rows.first().isVisible(),true);
      if(width===390&&process.env.GLOBE_CHECK_PREVIEW)await panel.screenshot({path:'/tmp/globo-vendas-mobile.png'});
      await store({sales:report,range:'today'});
      await panel.waitFor({state:'hidden'});
    }
    await store({loading:true,sales:report});
    await legend.filter({hasText:'Consultando pedidos'}).waitFor();
    assert.equal(await list.count(),0);
    assert.equal((await pin()).total,0);
    assert.doesNotMatch(await selection.innerText(),/8 pedidos/);
    await store({error:'A conexão falhou'});
    await legend.filter({hasText:'Não foi possível'}).waitFor();
    assert.equal((await pin()).total,0);
    await store({sales:{...report,countries:[],unlocated:12,geographyUnavailable:true}});
    await legend.filter({hasText:'Shopify'}).waitFor();
    assert.equal(await f.locator('[data-metric=ordersWithPayment]').innerText(),'12');
    await store({sales:{...report,unlocated:0}});
    await legend.filter({hasText:'indisponíveis'}).waitFor();
    assert.equal(await list.count(),0,'Inconsistent totals must not generate pins');
    await store({sales:{...report,countries:[],unlocated:0,ordersWithPayment:0}});
    await legend.filter({hasText:'Nenhum pedido pago neste período.'}).waitFor();
    await store({sales:{...report,countries:[{code:'GF',orders:11}],unlocated:1}});
    await legend.filter({hasText:'Guiana Francesa · 11 pedidos pagos'}).waitFor();
    assert.equal((await pin()).total,0);
    await store({sales:report,error:'Clientes indisponíveis'});
    await list.first().waitFor();
    assert.equal(await f.locator('.pv-store-notice').innerText(),'Clientes indisponíveis');
    assert.ok((await pin()).center);
    await store({sales:report});
    await list.first().waitFor();
    assert.equal(await selection.innerText(),'Estados Unidos · 8 pedidos pagos');
    await store({configured:false,sales:report});
    await legend.waitFor({state:'hidden'});
    assert.equal(await f.locator('[data-view-orders]').isVisible(),false);
    assert.equal(await list.count(),0);
    assert.equal(await rows.count(),0);
    assert.equal(await range.isDisabled(),true);
    assert.equal((await pin()).total,0);
    assert.deepEqual(errors,[]);
    console.log('Globo de vendas · pagamentos por país, período, seleção, tema, 320–1440 px e limpeza de dados aprovados.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
