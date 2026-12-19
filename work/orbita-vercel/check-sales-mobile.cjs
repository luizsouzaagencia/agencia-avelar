'use strict';

// Browser-only integration test. Every URL is intercepted. No network, pairing,
// production account, Shopify credentials, or local service are needed.
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {randomUUID}=require('node:crypto');
const home=os.homedir();
const {chromium,webkit,devices}=require(require.resolve('playwright',{paths:[
  __dirname,path.join(home,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const site='https://orbita-estudio.vercel.app';
const html=fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8');
const cache=pattern=>fs.globSync(path.join(home,'Library/Caches/ms-playwright',pattern)).sort().at(-1);

function report(range,newPayment){
  const first={today:'2026-12-14',yesterday:'2026-12-13','7d':'2026-12-08','30d':'2026-11-15',history:'2026-10-15'}[range];
  const last=range==='yesterday'?first:'2026-12-14';
  const orders=[
    {name:'#702',code:'GB',grossCents:12500,paidAt:'2026-12-14T12:05:00Z'},
    {name:'#701',code:'BR',grossCents:7500,paidAt:'2026-12-14T10:30:00Z'}
  ];
  if(newPayment)orders.unshift({name:'#703',code:'PT',grossCents:4000,paidAt:'2026-12-14T16:40:00Z'});
  if(['7d','30d','history'].includes(range))
    orders.push({name:'#700',code:'',grossCents:6000,paidAt:'2026-12-10T12:45:00Z'});
  const paidOrders=orders.filter(order=>order.paidAt.slice(0,10)<=last);
  const unlocated=paidOrders.filter(row=>!row.code);
  const grossCents=paidOrders.reduce((sum,row)=>sum+row.grossCents,0);
  const refundedCents=paidOrders.length?2500:0;
  return {
    range,configured:true,source:'Shopify',shopifyHandle:'fixture-store',customers:17,
    period:{first,last,limited:range==='history',zone:'America/Recife'},
    sales:{
      shopName:'Loja de teste',currency:'GBP',ordersCreated:paidOrders.length+1,
      recentOrders:[
        {name:'#704',code:'GB',createdAt:last+'T18:01:00Z',status:'PENDING',totalCents:13300},
        ...paidOrders.map(o=>({name:o.name,code:o.code,createdAt:o.paidAt,status:'PAID',totalCents:o.grossCents}))
      ],
      ordersWithPayment:paidOrders.length,grossCents,refundedCents,netCents:grossCents-refundedCents,
      paidOrders,unlocated:unlocated.length,unlocatedGrossCents:unlocated.reduce((sum,row)=>sum+row.grossCents,0),
      countries:paidOrders.filter(row=>row.code).map(({code,grossCents})=>({code,grossCents,orders:1}))
    }
  };
}

async function check(t,engine,emulation,executablePath){
  const browser=await engine.launch({headless:true,executablePath});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({...devices[emulation],locale:'pt-BR',reducedMotion:'reduce',offline:true});
  const account={id:randomUUID(),name:'Perfil de teste',email:'vendas@example.test'};
  const requests=[],unexpected=[],errors=[];
  let newPayment=false,refuse=false,authenticated=engine===chromium;
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===site){
      if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(url.pathname==='/api/account/login'&&req.method()==='POST')authenticated=true;
      if(url.pathname==='/api/account'||url.pathname==='/api/account/login')
        return route.fulfill({json:{account:authenticated?account:null}});
      if(url.pathname==='/api/sales'){
        const body=req.postDataJSON();
        requests.push({method:req.method(),account:req.headers()['x-orbita-account'],body});
        if(refuse)return route.fulfill({status:403,json:{error:'Sem permissão para esta loja.'}});
        return route.fulfill({json:report(body.range,newPayment)});
      }
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    }
    unexpected.push(url.origin+url.pathname);
    return route.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  const globe=page.frameLocator('#sales-globe');
  const metric=key=>globe.locator('[data-metric="'+key+'"]');
  const rows=globe.locator('[data-paid-orders] tbody tr');
  const range=globe.locator('[data-sales-range]');
  const expectRange=async key=>{
    await globe.locator('[data-sales-range]:enabled').waitFor();
    assert.equal(await range.inputValue(),key);
    assert.deepEqual(requests.at(-1),{method:'POST',account:account.id,body:{range:key}});
  };
  const fits=async()=>{
    for(const area of [page,globe]){
      const size=await area.locator('html').evaluate(el=>[el.scrollWidth,el.clientWidth]);
      assert.ok(size[0]<=size[1]+1,'Largura do conteúdo e da tela em px '+size.join(' / '));
    }
  };
  await page.goto(site+'/#vendas');
  if(!authenticated){
    await page.locator('#account-email').fill(account.email);
    await page.locator('#account-password').fill('teste-apenas-em-memoria');
    assert.deepEqual(requests,[]);
    await page.locator('#account-submit').tap();
  }
  await globe.locator('.pv-refresh-info').filter({hasText:/Loja de teste/}).waitFor();
  await expectRange('today');
  assert.equal(await metric('ordersWithPayment').innerText(),'2');
  assert.equal(await metric('ordersCreated').innerText(),'3');
  assert.equal(await metric('customers').innerText(),'17');
  for(const [key,value] of Object.entries({grossCents:200,netCents:175,ticketCents:100,refundedCents:25})){
    assert.equal((await metric(key).innerText()).replace(/\s/g,''),'£'+value+',00');
  }
  const created=globe.locator('[data-created-orders]');
  await created.locator('summary').tap();
  const createdRows=created.locator('tbody tr');
  assert.equal(await createdRows.count(),3);
  assert.match(await createdRows.first().innerText(),/#704.*Aguardando pagamento.*Reino Unido.*15:01.*£\s*133,00/s);
  await globe.locator('[data-paid-orders] summary').tap();
  await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  assert.match(await rows.first().innerText(),/#702.*Reino Unido.*09:05.*£\s*125,00/s);
  await fits();
  await globe.locator('[data-destination=BR]').tap();
  assert.match(await globe.locator('[data-selection]').innerText(),/Brasil.*1 pedido pago.*£\s*75,00/);
  assert.equal(await globe.locator('[data-country]').inputValue(),'BR');
  const earth=globe.locator('[data-earth]');
  // The globe suspends painting while offscreen in a narrow mobile viewport.
  await earth.scrollIntoViewIfNeeded();
  assert.ok(await earth.evaluate(async canvas=>{
    const marker=getComputedStyle(canvas).getPropertyValue('--pv-marker').trim();
    for(let frame=0;frame<30;frame++){
      await new Promise(requestAnimationFrame);
      const {width,height}=canvas;
      const data=canvas.getContext('2d').getImageData(Math.floor(width/2),Math.floor(height/2),1,1).data;
      const pixel=Array.from(data.slice(0,3),channel=>channel.toString(16).padStart(2,'0')).join('');
      if('#'+pixel===marker)return true;
    }
    return false;
  }),'O globo deve centralizar o marcador de venda do país selecionado.');
  await range.selectOption('yesterday');
  await globe.locator('.pv-legend').filter({hasText:/Nenhum pedido pago/}).waitFor();
  await expectRange('yesterday');
  assert.equal(await rows.count(),0);
  assert.equal(await createdRows.count(),1);
  assert.equal(await metric('ticketCents').innerText(),'—');
  assert.equal(await globe.locator('[data-destination]').count(),0);
  for(const key of ['7d','30d','history']){
    const [res]=await Promise.all([
      page.waitForResponse(r=>r.url()===site+'/api/sales'&&r.request().postDataJSON().range===key),
      range.selectOption(key)
    ]);
    assert.ok(res.ok());
    await metric('grossCents').filter({hasText:/£\s*260,00/}).waitFor();
    await expectRange(key);
    assert.match(await globe.locator('.pv-legend').innerText(),/1 pedido pago sem país informado.*£\s*60,00/);
    assert.equal(await globe.locator('[data-destination]').count(),2);
  }
  await globe.locator('.pv-store-notice').filter({hasText:'60 dias'}).waitFor();
  await fits();
  const navigate=async view=>{
    await page.locator('#mobile-nav-toggle').tap();
    await page.locator('#main-nav [data-view="'+view+'"]').tap();
    await page.locator('#view-'+view).waitFor();
  };
  await navigate('catalog');
  await navigate('sales');
  await metric('grossCents').filter({hasText:/£\s*260,00/}).waitFor();
  await expectRange('history');
  const before=requests.length;
  let reloads=0;
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())reloads++});
  newPayment=true;
  await globe.locator('[data-destination=PT]').waitFor({timeout:35000});
  await expectRange('history');
  assert.ok(requests.length>before);
  assert.equal(reloads,0);
  assert.equal(await rows.count(),4);
  assert.match(await metric('grossCents').innerText(),/£\s*300,00/);
  assert.match(await metric('ticketCents').innerText(),/£\s*75,00/);
  assert.equal(await metric('ordersWithPayment').innerText(),'4');
  await page.setViewportSize({width:320,height:750});
  await globe.locator('[data-paid-orders] summary').tap();
  await rows.first().waitFor();
  await fits();
  refuse=true;
  const [denied]=await Promise.all([
    page.waitForResponse(r=>r.url()===site+'/api/sales'&&r.status()===403),
    globe.locator('[data-refresh-store]').tap()
  ]);
  assert.equal(denied.request().postDataJSON().range,'history');
  await globe.locator('.pv-store-notice').waitFor();
  await metric('grossCents').filter({hasText:'—'}).waitFor();
  assert.equal(await rows.count(),0);
  assert.equal(await globe.locator('[data-destination]').count(),0);
  assert.equal(await createdRows.count(),0);
  assert.deepEqual(unexpected,[],'Chamadas fora das rotas autorizadas');
  assert.deepEqual(errors,[]);
}

test('Celular sem Mac · Android, pedidos e mapa na nuvem', {timeout:60000},
  t=>check(t,chromium,'Pixel 7',process.env.ORBITA_TEST_CHROME||cache('chromium_headless_shell-*/chrome-headless-shell-mac-*/chrome-headless-shell')));
test('Celular sem Mac · iPhone, pedidos e mapa na nuvem', {timeout:60000},
  t=>check(t,webkit,'iPhone 13',process.env.ORBITA_TEST_WEBKIT||cache('webkit-*/pw_run.sh')));
