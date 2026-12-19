const {navigate}=require('./check-navigation.cjs');
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {once}=require('node:events');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const {fixtureAccount}=require('./check-account-fixture.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
function assemble() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-vendas-'));
  try {
    const globe=path.join(dir,'globo.html');
    execFileSync('python3',[path.join(__dirname,'build-globe.py'),globe]);
    const files={APP_STYLE:'style.css',FINISH_STYLE:'finish.css',ACCOUNT_STYLE:'account.css',ACCOUNT_VIEW:'account-view.js',APP_ENGINE:'engine.js',FILE_STORE:'assets-store.js',
      FILE_INPUT:'attachments.js',TASK_RUNNER:'run-tasks.js',DELIVERY_EXPORT:'export.js',STUDIO_CODEX:'studio-codex.js',AGENT_MAP:'agent-map.js',APP_SCRIPT:'app.js'};
    let page=read('page.html');
    for(const [tag,file] of Object.entries(files)) page=page.replace('/* '+tag+' */',()=>read(file));
    return page.replace('/* GLOBE_SOURCE */',()=>JSON.stringify(fs.readFileSync(globe,'utf8')).replaceAll('<','\\u003c'))
      .replace('__PHOTO__','data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
const actualView=page=>page.evaluate(()=>window.auditView);
async function renderedView(page,action) {
  const old=await page.evaluate(()=>window.auditCount);
  await action();
  await page.waitForFunction(n=>window.auditCount>n,old,{polling:20,timeout:4000});
  return actualView(page);
}
async function prepare(page,url) {
  await page.addInitScript(()=>{
    window.auditCount=0;
    window.addEventListener('message',e=>{
      if(e.data?.type==='orbita:globe-view') { window.auditView=e.data.view;window.auditCount++; }
    });
  });
  await page.goto(url);
  const f=page.frameLocator('#sales-globe');
  await f.locator('[data-country] option[value=BR]').waitFor({state:'attached'});
  return f;
}

(async()=>{
  const html=assemble();
  const server=http.createServer((req,res)=>{
    if(req.url==='/api/account'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({account:fixtureAccount}));}
    else if(req.url==='/api/status'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({service:'orbita-local',ready:false}));}
    else if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);}
    else { res.writeHead(404);res.end(); }
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const errors=[];
  const offlineDir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-vendas-demo-'));
  const offlinePath=path.join(offlineDir,'demo.html');
  fs.writeFileSync(offlinePath,html);
  const offlineURL=pathToFileURL(offlinePath).href;
  async function verifyEmptyAccount(viewport,options={}) {
    const page=await browser.newPage({viewport,reducedMotion:'reduce',...options});
    page.on('pageerror',e=>errors.push(e.message));
    try {
      const account=await prepare(page,url);
      assert.equal(await account.locator('html').getAttribute('data-sales-mode'),'account');
      assert.deepEqual(await account.locator('.pv-kpi strong').allTextContents(),['R$ 0,00','R$ 0,00','—','—']);
      assert.equal(await account.locator('.pv-live-total').innerText(),'0');
      assert.match(await account.locator('[data-source-status]').innerText(),/aguardando conexão/);
      assert.doesNotMatch(await account.locator('.pv-wrap').innerText(),/30 nov|381|Demonstração|últimos 5 minutos/i);
      assert.equal(await account.locator('.pv-country,[data-minute-bars] i,[data-spark] path,[data-hour-chart] circle').count(),0);
      assert.equal(await account.getByRole('slider').count(),0);
      // Country geography must be drawn, while an unconnected store has no event markers.
      for (const theme of ['dark','light']) {
        await page.evaluate(theme => document.querySelector('#sales-globe').contentWindow
          .postMessage({type:'orbita:theme',theme},'*'),theme);
        await account.locator('html[data-theme="'+theme+'"]').waitFor({state:'attached'});
        const result=await account.locator('[data-earth]').evaluate(async canvas=>{
          const styles=getComputedStyle(canvas);
          const rgb=name=>styles.getPropertyValue('--pv-'+name).trim().slice(1).match(/../g).map(v=>parseInt(v,16));
          const code=([r,g,b])=>(r<<16)+(g<<8)+b;
          const dark=document.documentElement.dataset.theme==='dark';
          const sea=rgb(dark?'ocean-light':'ocean-dark')[0];
          const landEdge=rgb(dark?'land-shadow':'land-light')[0];
          // Subpixel dots are blended with the sea on narrow canvases.
          const coastline=(sea+landEdge)/2;
          const markers=new Set(['accent','secondary'].map(name=>code(rgb(name))));
          const end=performance.now()+5000;
          let land=0, events=0;
          do {
            await new Promise(requestAnimationFrame);
            const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
            land=0; events=0;
            for(let i=0;i<data.length;i+=4) {
              if(data[i+3]!==255) continue;
              const color=(data[i]<<16)+(data[i+1]<<8)+data[i+2];
              if(dark ? data[i]>coastline : data[i]<coastline) land++;
              if(markers.has(color)) events++;
            }
          } while(land<=150 && performance.now()<end);
          return {land,events};
        });
        assert.ok(result.land>150, 'Geografia do globo no tema '+theme);
        assert.equal(result.events,0, 'Conta zerada sem marcadores no tema '+theme);
      }
      const select=account.locator('[data-country]');
      assert.equal(await select.locator('option').count(),241);
      await select.selectOption('BR');
      assert.match(await account.locator('[data-selection]').innerText(),/Brasil.*Sem fonte/);
      for(const series of ['Vendas','Compras','Gasto','ROAS']) {
        const button=account.locator('[data-series="'+series+'"]');
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'),'true');
        assert.match(await account.locator('[data-chart-empty]').innerText(),{Vendas:/Nenhuma venda/,Compras:/Nenhuma compra/,Gasto:/Nenhum gasto/,ROAS:/Sem dados de atribuição/}[series]);
        assert.equal(await account.locator('[data-hour-chart] circle').count(),0);
      }
      const before=await renderedView(page,()=>account.locator('[data-zoom-in]').click());
      assert.ok(before.zoom>1);assert.equal(before.hour,null);
      await account.locator('[data-open-agents]').click();
      await page.locator('#view-agents').waitFor();
      await navigate(page,'sales');
      await account.locator('[data-series=ROAS][aria-pressed=true]').waitFor();
      assert.equal(await select.inputValue(),'BR');
      assert.equal(await account.locator('.pv-footer').isVisible(),true);
      assert.ok(await account.locator('#painel-vendas-terra').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    } finally { await page.close(); }
  }
  try {
    await verifyEmptyAccount({width:1440,height:900});
    await verifyEmptyAccount({width:390,height:844},{isMobile:true,hasTouch:true});
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    p.on('pageerror',e=>errors.push(e.message));
    const frame=await prepare(p,offlineURL);
    assert.equal(await frame.locator('html').getAttribute('data-sales-mode'),'demo');
    const select=frame.locator('[data-country]'),canvas=frame.locator('[data-earth]'),details=frame.locator('[data-selection]');
    assert.equal(await select.locator('option').count(),241);
    const countryNames=await select.locator('option').allTextContents();
    assert.equal(new Set(countryNames).size,countryNames.length);
    const rows=await frame.locator('.pv-country').allTextContents();
    assert.equal(rows.reduce((total,row)=>total+Number(row.match(/\d+$/)[0]),0),381);
    assert.equal(await frame.locator('.pv-live-total').innerText(),'381');
    assert.deepEqual(await frame.locator('.pv-cap').allTextContents(),['Demonstração','30 nov','Todas as contas','Ativos  381']);
    assert.match(await frame.locator('.pv-footer').innerText(),/Dados de demonstração/);
    assert.equal(await frame.locator('[data-minute-bars] i').count(),30);
    assert.equal(await frame.locator('[data-spark] path').count(),8);
    for(const row of await frame.locator('button[data-iso]').all()){
      await row.click();const iso=await row.getAttribute('data-iso');assert.equal(await select.inputValue(),iso);
      assert.equal(await row.getAttribute('aria-pressed'),'true');
      assert.equal(await frame.locator('button[data-iso][aria-pressed=true]').count(),1);
    }
    for(const iso of ['MF','SX','IS','JP']) {
      await select.selectOption(iso);
      if(iso==='MF'||iso==='SX')assert.match(await details.innerText(),new RegExp(iso));
      if(iso==='IS')assert.match(await details.innerText(),/Sem atividade/);
    }
    // Tab and zoom during a flight must retain the chosen destination.
    await frame.locator('[data-reset]').click();
    const jp=await renderedView(p,()=>select.selectOption('JP'));
    const tabbed=await renderedView(p,()=>canvas.press('Tab'));
    assert.equal(tabbed.lon,jp.lon);assert.equal(tabbed.lat,jp.lat);
    const zoomed=await renderedView(p,()=>frame.locator('[data-zoom-in]').click());
    assert.equal(zoomed.lon,jp.lon);assert.equal(zoomed.lat,jp.lat);assert.ok(zoomed.zoom>jp.zoom);
    const smaller=await renderedView(p,()=>frame.locator('[data-zoom-out]').click());assert.ok(smaller.zoom<zoomed.zoom);
    const reset=await renderedView(p,()=>frame.locator('[data-reset]').click());
    assert.equal(reset.iso,'');assert.equal(reset.zoom,1);
    await p.waitForTimeout(500);
    const box=await canvas.boundingBox();
    const brasilia=await canvas.evaluate(c=>{const b=c.getBoundingClientRect();return window.d3.geoOrthographic().translate([b.width/2,b.height/2]).scale(Math.min(b.width*.45,b.height*.442)).rotate([78,-15])([-47.88,-15.79]);});
    await canvas.click({position:{x:brasilia[0],y:brasilia[1]}});assert.equal(await select.inputValue(),'BR');
    const dragged=await renderedView(p,async()=>{
      await p.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await p.mouse.down();
      await p.mouse.move(box.x+box.width*.65,box.y+box.height*.56,{steps:9});await p.mouse.up();
    });
    assert.notEqual(dragged.lon,reset.lon);
    const wheel=await renderedView(p,()=>p.mouse.wheel(0,-120));assert.ok(wheel.zoom>dragged.zoom);
    for (const [k,prop] of [['ArrowRight','lon'],['ArrowLeft','lon'],['ArrowUp','lat'],['ArrowDown','lat'],['+','zoom'],['-','zoom']]) {
      const before=await actualView(p),after=await renderedView(p,()=>canvas.press(k));assert.notEqual(after[prop],before[prop],k);
    }
    await renderedView(p,()=>canvas.press('Home'));assert.equal(await select.inputValue(),'');
    await select.selectOption('FR');await p.waitForTimeout(550);await canvas.press('Enter');assert.equal(await select.inputValue(),'FR');
    const chart=frame.getByRole('slider'),output=frame.locator('[data-hour-value]');
    const sample= {};
    for(const series of ['Vendas','Compras','Gasto','ROAS']){
      await frame.locator('[data-series="'+series+'"]').click();
      assert.equal(await frame.locator('[data-series][aria-pressed=true]').count(),1);
      const dots=chart.locator('circle title');assert.equal(await dots.count(),19);
      await chart.press('Home');assert.equal(await chart.getAttribute('aria-valuenow'),'0');
      await chart.press('ArrowRight');assert.match(await output.innerText(),/^01h/);
      await chart.press('End');assert.match(await output.innerText(),/^18h/);
      sample[series]=await dots.allTextContents();
    }
    const nums=(items,currency)=>items.map(s=>Number(s.split(' · ')[1].replace(currency?/[^\d,]/g:/[^\d]/g,'').replace(',','.')));
    assert.equal(nums(sample.Vendas).reduce((a,b)=>a+b,0),238);
    assert.equal(nums(sample.Compras).reduce((a,b)=>a+b,0),150);
    assert.equal(Math.round(nums(sample.Gasto,true).reduce((a,b)=>a+b,0)*100),737458);
    await chart.press('Home');await chart.press('ArrowRight');
    await frame.locator('[data-open-agents]').click();await p.locator('#view-agents').waitFor();
    await navigate(p,'sales');await frame.locator('[data-series=ROAS][aria-pressed=true]').waitFor();
    assert.equal(await select.inputValue(),'FR');assert.equal(await chart.getAttribute('aria-valuenow'),'1');
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
    mobile.on('pageerror',e=>errors.push(e.message));
    const mf=await prepare(mobile,offlineURL),earth=mf.locator('[data-earth]');
    for(const width of [320,390,768]){
      await mobile.setViewportSize({width,height:844});
      await mobile.waitForTimeout(80);
      assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.ok(await mf.locator('#painel-vendas-terra').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await mobile.setViewportSize({width:390,height:844});
    await mf.locator('[data-reset]').tap();await earth.scrollIntoViewIfNeeded();
    const mb=await earth.boundingBox(),cx=mb.x+mb.width/2,cy=mb.y+mb.height/2;
    const cd=await mobile.context().newCDPSession(mobile);
    const touch=(type,points)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([offset,id])=>({x:cx+offset,y:cy,id}))});
    const start=await actualView(mobile);
    const drag=await renderedView(mobile,async()=>{await touch('touchStart',[[0,1]]);for(const d of [10,25,50])await touch('touchMove',[[d,1]]);await touch('touchEnd',[]);});
    assert.notEqual(drag.lon,start.lon);
    const pinched=await renderedView(mobile,async()=>{await touch('touchStart',[[-16,1],[16,2]]);for(const d of [24,32,48])await touch('touchMove',[[-d,1],[d,2]]);await touch('touchEnd',[]);});
    assert.ok(pinched.zoom>drag.zoom);
    const slider=mf.getByRole('slider');await slider.tap({position:{x:2,y:12}});assert.equal(await slider.getAttribute('aria-valuenow'),'0');
    await mf.locator('[data-iso=BR]').tap();assert.equal(await mf.locator('[data-country]').inputValue(),'BR');
    await mf.locator('[data-open-agents]').tap();await mobile.locator('#view-agents').waitFor();
    assert.deepEqual(errors,[]);
    console.log('Contas autenticadas · zeros, razões indefinidas, sem amostras históricas, sem países ou marcadores simulados; navegação e filtros preservados em computador e celular.');
    console.log('Arquivo de demonstração · 4 indicadores, 4 séries × 19 horas, 10 linhas de países e 240 destinos sem nomes repetidos. Totais de vendas, compras, gasto e usuários conferidos.');
    console.log('Globo · clique geográfico, seletor, teclado, Tab durante animação, mouse/roda, toque/pinça e reset aprovados. Mobile 320/390/768 e ida/volta da constelação com país, série e hora preservados.');
  } finally {fs.rmSync(offlineDir,{recursive:true,force:true});await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
