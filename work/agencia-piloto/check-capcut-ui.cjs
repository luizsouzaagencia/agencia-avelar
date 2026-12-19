'use strict';
// Fixture isolada em memória. Nem o Codex, nem o Mac, nem a internet recebem pedidos.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const html='<!doctype html><style>:root{--app-font:Arial;--orbita-header:5px;--line:#ccc;--line-quiet:#ddd;--surface:white;--ink:#222}*{box-sizing:border-box}'+read('mesa.css')+read('capcut-ui.css')+'</style>'+
  '<div id="view-chat"><div id="chat-layout"></div></div><div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div>'+
  '<script>'+read('mesa.js')+'\n'+read('capcut-ui.js')+
  '\nconst account={id:"session",device:true};window.OrbitaAccount={current:()=>account};window.OrbitaMac={create:()=>({})};'+
  'window.AgencyFiles={mount:()=>({setDisabled(){},clear(){},snapshot:()=>[],busy:()=>false})};'+
  'window.OrbitaOffers={libraryChoice:\'<label><input data-open-library type=checkbox></label>\',skipLibrary:()=>false,mount:()=>({})};'+
  'window.desk=OrbitaDesk.mount({account,context:()=>({}),activity(){}});</script>';
test('CapCut · pedido, aprovação, pausa, revisão, mídia local, desempenho e bloqueio na web',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  page.setDefaultTimeout(4000);
  const errors=[],unexpected=[],calls=[];
  page.on('pageerror',e=>errors.push(e.message));
  const origin='http://127.0.0.1:46789',project={id:'local-1',state:'waiting_permission',revision:1,title:'Coleção <teste>',hash:'123',
    plan:{duration:20,formats:['9:16'],variants:[{id:'item',hook:'Abertura',angle:'Descoberta',cta:'Comprar'}],preset:{name:'Luxo'}},assets:[],results:[],events:[]};
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.isNavigationRequest())return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(u.origin==='https://web.test'&&u.pathname==='/api/desk/status')return route.fulfill({json:{ready:false,agents:['CapCut']}});
    if(u.origin==='https://web.test'&&u.pathname==='/api/desk/learning')return route.fulfill({json:{}});
    if(u.origin!==origin||req.method()!=='POST'||req.headers()['x-orbita-account']!=='session'){unexpected.push(req.url());return route.abort()}
    if(u.pathname==='/api/capcut/upload'){
      const h=req.headers();project.assets.push({id:'source',name:decodeURIComponent(h['x-orbita-name']),kind:h['x-orbita-kind']});
      calls.push({upload:h['x-orbita-project']});project.hash='456';project.revision++;
      return route.fulfill({json:{project}});
    }
    const data=req.postDataJSON();calls.push(data);
    if(u.pathname==='/api/capcut/download')return route.fulfill({body:'00:00:00.000',contentType:data.file.endsWith('.mp4')?'video/mp4':'application/octet-stream'});
    switch(u.pathname.replace('/api/desk/','')){
      case 'status':return route.fulfill({json:{ready:true,models:[{id:'mock',efforts:['high']}],agents:['CapCut']}});
      case 'list':return route.fulfill({json:{chats:[]}});
      case 'learning':return route.fulfill({json:{feedback:[]}});
      case 'send':return route.fulfill({json:{id:data.id,chat:data.chat,at:Date.now(),events:[{label:'Plano salvo',agent:'CapCut',at:Date.now()}],message:data.message,files:[],state:'done',tasks:[{agent:'CapCut',images:[],capcut:project,state:'done'}]}});
      case 'capcut':
        if(data.action==='list')return route.fulfill({json:{projects:[project],presets:[{name:'Luxo'}],capabilities:{installed:true,controller:true}}});
        if(data.action==='memoryList')return route.fulfill({json:{memories:[],presets:[{name:'Luxo'}],references:[]}});
        if(data.action==='performanceQuery')return route.fulfill({json:{rows:[{id:'item',roas:2}],summary:'Resultado simulado'}});
        if(data.action==='performanceImport')return route.fulfill({json:{imported:1}});
        if(data.action==='approve')project.state='editing';
        if(data.action==='pause')project.state='paused';
        if(data.action==='resume'){project.state='completed';project.results=[{id:'item',files:{video:'exports/v.mp4',srt:'exports/cc.srt'},quality:{status:'passed',warnings:[]}}]}
        if(data.action==='create'){
          project.state='waiting_permission';project.results=[];project.approved=false;project.plan.needsVoice=true;
          project.voiceName='Voz simulada';project.assets.push({id:'speech',kind:'transcript',name:'tempos.json'});
          project.reference={meanSceneDuration:2.5,palette:['#00ff00','<inj>']};
        }
        if(data.action==='detach')project.assets=project.assets.filter(x=>x.id!==data.assetId);
        if(data.action==='accept'){project.approved=true;project.desktopName='Ateliê'}
        if(data.action==='copyVideo')return route.fulfill({json:{copied:true}});
        return route.fulfill({json:{project}});
      default:unexpected.push(req.url());return route.abort();
    }
  });
  await page.goto(origin);
  const click=key=>page.locator('[data-act="'+key+'"]:visible').first().click();
  const cc=key=>click('cc-'+key);
  const fit=()=>page.locator('.m-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1);
  const area=page.locator('.m-box textarea');
  await area.fill('Quero um anúncio no CapCut');
  await click('send');
  await click('capcut-get');
  await page.locator(".cc-head").waitFor();
  assert.match(await page.locator('.cc-body').innerText(),/Aguardando sua aprovação/);
  assert.equal(await page.locator('teste').count(),0);
  assert.ok(await page.locator('[data-act=cc-approve]').isDisabled());
  await page.locator('.cc-attach input').setInputFiles({name:'São João.mp4',mimeType:'video/mp4',buffer:Buffer.from('fixture-local')});
  await cc('attach');await cc('approve');await cc('pause');await cc('resume');
  assert.equal(calls.find(x=>x.upload).upload,project.id);
  assert.deepEqual(calls.find(x=>x.action==='approve'),{action:'approve',id:project.id,revision:2,hash:'456'});
  assert.equal(calls.some(x=>JSON.stringify(x).includes('fixture-local')),false);
  await page.locator('.cc-result summary').click();
  const incoming=page.waitForEvent('download');
  await page.locator('[data-act=cc-download]').last().click();
  assert.equal((await incoming).suggestedFilename(),'orbita-local-1-v1-9x16-cc.srt');
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'canShare',{value:({files})=>files[0].type==='video/mp4'});
    Object.defineProperty(navigator,'share',{value:async({files})=>{window.fileTest=[files.length,files[0].name,await files[0].text()]}});
  });
  await cc('share');
  await page.locator('[data-native]').click();
  await page.waitForFunction(()=>window.fileTest?.length);
  assert.deepEqual(await page.evaluate(()=>window.fileTest),[1,'orbita-local-1-v1-9x16.mp4','00:00:00.000']);
  assert.equal(await page.locator('[data-copy-video]').count(),0);
  await cc('accept');
  await cc('share');await page.locator('[data-copy-video]').click();
  await page.getByText(/Vídeo copiado/).waitFor();
  assert.deepEqual(calls.find(c=>c.action==='copyVideo'),{action:'copyVideo',hash:'456',id:project.id,index:0,revision:2});
  assert.equal(await page.locator('.cc-share a[target]').getAttribute('href'),'https://web.whatsapp.com/');
  await page.getByText('Arquivos e CapCut Desktop',{exact:true}).first().click();
  await page.locator('[name=desktopName]').fill('Errado');await cc('importDesktop');
  assert(!calls.some(x=>x.action==='importDesktop'));
  await page.locator('[name=desktopName]').fill('Ateliê');await cc('importDesktop');
  await cc('chat');
  for(const action of ['resume','accept','importDesktop']){
    const request=calls.find(x=>x.action===action);
    assert.equal(request.hash,'456');assert.equal(request.revision,2);
  }
  assert.equal(calls.find(x=>x.action==='importDesktop').desktopName,'Ateliê');
  assert.equal(await page.locator('#m-choice-0').inputValue(),'CapCut');
  await area.fill('Use ganchos diferentes.');await click('send');
  await page.locator('article').nth(1).waitFor();
  assert.ok(calls.some(x=>x.capcutId===project.id));
  await click('capcut-list');await cc('new');
  await page.setViewportSize({width:360,height:790});
  assert.ok(await fit());
  await page.locator('.cc textarea').fill('Monte um Reel.');await cc('save');
  await page.locator('.cc-attach').waitFor();assert.ok(await fit());
  assert.equal(await page.locator('.cc-color').count(),1);
  assert.equal(await page.locator('inj').count(),0);
  assert.ok(await page.locator('[data-act=cc-approve]').isDisabled());
  page.once('dialog',dialog=>dialog.dismiss());
  await cc('narrate');
  assert(!calls.some(x=>x.action==='narrate'),'O cancelamento não pode consumir créditos.');
  await cc('detach');await page.locator('[data-act=cc-detach][data-asset=source]').waitFor({state:'detached'});
  assert.equal(calls.find(x=>x.action==='detach').assetId,'source');
  await click('back');await cc('library');
  await page.locator('.cc summary').first().click();assert.ok(await fit());
  await page.locator('.cc [name=name]').first().fill('Estilo 1');await cc('preset');
  await click('back');await cc('metrics');
  await page.locator('.cc summary').first().click();assert.ok(await fit());
  await page.locator('.cc [name=metrics]').setInputFiles({name:'resultados.csv',mimeType:'text/csv',buffer:Buffer.from('id,roas\nitem,2')});
  await cc('import');await page.getByText('1 registro importado.').waitFor();
  await page.goto('https://web.test');
  assert.equal(await page.locator('[data-editor-tools]:visible').count(),0);
  assert.equal(await page.locator('#m-choice-0 option[value=CapCut]').count(),0);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
});

test('CapCut web · navegador aprovado usa só o conector para planejar, anexar e baixar, revogação fecha o editor',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const site='https://orbita-estudio.vercel.app',mac='http://127.0.0.1:43818',errors=[],requests=[],unexpected=[];
  const fixture=html.replace('<script>','<script>'+read('../orbita-vercel/codex-web.js')+'\n')
    .replace('window.desk=','window.startDesk=()=>window.desk=');
  const project={id:'isolated',title:'Vídeo de teste',state:'waiting_permission',revision:1,hash:'demo',assets:[],events:[],results:[],
    plan:{preset:{name:'Ensaio'},formats:['9:16'],duration:6,variants:[{id:'item'}]}};
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.isNavigationRequest()&&u.origin===site)return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
    if(u.origin!==mac){unexpected.push(req.url());return route.abort()}
    const headers={'Access-Control-Allow-Origin':site,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Private-Network':'true',
      'Access-Control-Allow-Headers':'Content-Type, Authorization, X-Orbita-Account, X-Orbita-Project, X-Orbita-Name, X-Orbita-Kind'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const json=data=>route.fulfill({headers,json:data});
    if(u.pathname==='/challenge')return json({challenge:'simulada'});
    if(u.pathname==='/resume')return json({token:'simulado',account:{id:'session'},deviceId:'pareado'});
    const h=await req.allHeaders();
    if(h.authorization!=='Bearer simulado'||h['x-orbita-account']!=='session'||req.method()!=='POST'){unexpected.push('Autenticação incorreta');return route.abort()}
    requests.push(u.pathname);
    if(u.pathname==='/api/capcut/upload'){
      if(h['x-orbita-project']!==project.id||h['x-orbita-kind']!=='video'||h['content-type']!=='application/octet-stream')unexpected.push('Metadados incorretos');
      project.assets.push({id:'file',name:decodeURIComponent(h['x-orbita-name']),kind:'video'});
      project.revision++;return json({project});
    }
    if(u.pathname==='/api/capcut/download')return route.fulfill({headers:{...headers,'Cross-Origin-Resource-Policy':'same-origin'},body:'vídeo',contentType:'video/mp4'});
    const data=req.postDataJSON();
    switch(u.pathname){
      case '/api/desk/status':return json({ready:true,agents:['CapCut'],models:[{id:'mock',efforts:['high']}]});
      case '/api/desk/learning':return json({feedback:[]});
      case '/api/desk/list':return json({chats:[]});
      case '/api/desk/send':return json({id:data.id,chat:data.chat,at:Date.now(),message:data.message,state:'done',events:[{at:Date.now(),agent:'CapCut',label:'Plano pronto'}],files:[],tasks:[{agent:'CapCut',capcut:project,state:'done',images:[]}]});
      case '/api/desk/capcut':
        if(data.action==='list')return json({projects:[project],presets:[],capabilities:{web:true,controller:true,installed:true}});
        if(data.action==='approve'){project.state='completed';project.results=[{id:'item',files:{video:'ensaio/result.mp4'}}]}
        return json({project});
      default:unexpected.push(req.url());return route.abort();
    }
  });
  await page.goto(site);
  await page.evaluate(async()=>{
    const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open('orbita-codex',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('devices');
      open.onerror=reject;
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('devices','readwrite');
        tx.objectStore('devices').put({id:'session',accountId:'session',deviceId:'pareado',key:keys.privateKey},'session');
        tx.oncomplete=()=>{db.close();resolve()};tx.onabort=reject;
      };
    });
    window.startDesk();
  });
  const click=key=>page.locator('[data-act="'+key+'"]:visible').first().click();
  await page.locator('[data-editor-tools]').waitFor();
  assert.equal(await page.locator('#m-choice-0 option[value=CapCut]').count(),1);
  await page.locator('.m-box textarea').fill('Prepare uma edição no CapCut.');
  await click('send');await click('capcut-get');
  await page.locator('.cc-attach input').setInputFiles({name:'edição.mp4',mimeType:'video/mp4',buffer:Buffer.from('fixture')});
  await click('cc-attach');await click('cc-approve');
  await page.locator('.cc-result summary').click();
  assert.equal(await page.locator('[data-act=cc-desktop],[data-act=cc-open],[data-act=cc-importDesktop]').count(),0);
  const download=page.waitForEvent('download');
  await click('cc-download');assert.equal((await download).suggestedFilename(),'orbita-isolated-v1-9x16-result.mp4');
  for(const path of ['/api/desk/send','/api/capcut/upload','/api/capcut/download'])
    assert.equal(requests.filter(p=>p===path).length,1);
  await page.evaluate(()=>{new BroadcastChannel('orbita-codex-revoke').postMessage('pareado')});
  await page.locator('[data-editor-tools]').waitFor({state:'hidden'});
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.locator('#m-choice-0 option[value=CapCut]').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
});

test('CapCut · revisão, roteiro proporcional, várias proporções e reordenação de imagens e vídeos',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:360,height:790}});
  page.setDefaultTimeout(4000);
  const origin='http://127.0.0.1:46789',errors=[],unexpected=[],calls=[];
  page.on('pageerror',e=>errors.push(e.message));
  const planner=require('./capcut-planner.cjs');
  const p={id:'project1',title:'CapCut, edite o anúncio de cerâmica no formato horizontal (16:9).',state:'waiting_permission',
    plan:planner.plan({message:'Anúncio de cerâmica no formato horizontal (16:9).',variants:5}),assets:[
      {id:'a',kind:'image',name:'Primeira imagem.jpg'},{id:'b',kind:'voice',name:'Locução.wav'},{id:'c',kind:'video',name:'Segundo trecho.mp4'}],
    revision:1,hash:'hash1',events:[],results:[]};
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.isNavigationRequest())return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(u.origin!==origin){unexpected.push(req.url());return route.abort()}
    const data=req.postDataJSON();
    switch(u.pathname){
      case '/api/desk/status':return route.fulfill({json:{ready:true,models:[{id:'mock',efforts:['high']}],agents:['CapCut']}});
      case '/api/desk/learning':return route.fulfill({json:{feedback:[]}});
      case '/api/desk/list':return route.fulfill({json:{chats:[]}});
      case '/api/desk/send':return route.fulfill({json:{id:data.id,chat:data.chat,at:Date.now(),events:[{label:'Plano salvo',agent:'CapCut',at:Date.now()}],message:data.message,files:[],state:'done',tasks:[{agent:'CapCut',images:[],capcut:p,state:'done'}]}});
      case '/api/capcut/download':return route.fulfill({body:'vídeo de teste',contentType:'video/mp4'});
      case '/api/desk/capcut':
        calls.push(data);
        if(data.action==='list')return route.fulfill({json:{projects:[p],presets:[p.plan.preset],capabilities:{}}});
        if(data.action==='update'){
          p.plan=planner.plan({...data,previous:p.plan});
          p.id='revision';p.revision=2;p.hash='hash2';
        }
        if(['earlier','later'].includes(data.action)){
          [p.assets[0],p.assets[2]]=[p.assets[2],p.assets[0]];p.hash='hash'+ ++p.revision;
        }
        if(data.action==='approve'){
          p.state='completed';p.plan.formats=['9:16','1:1'];
          p.results=p.plan.variants.flatMap(({id},i)=>p.plan.formats.map(format=>({id,format,duration:i?6:13.9,files:{video:'output/edicao.mp4'}})));
        }
        return route.fulfill({json:{project:p}});
      default:unexpected.push(req.url());return route.abort();
    }
  });
  await page.goto(origin);
  const click=key=>page.locator('[data-act="'+key+'"]').first().click();
  await page.locator('.m-box textarea').fill('Edite o anúncio de cerâmica.');await click('send');
  await click('capcut-get');
  assert.equal(await page.locator('.cc-head h3').innerText(),'Anúncio de cerâmica');
  await click('cc-variations');
  assert.equal(await page.locator('.cc [name=variants]').inputValue(),'2');
  assert.match(await page.locator('.cc textarea').inputValue(),/apenas o gancho/);
  await page.locator('.cc textarea').press('End');
  await page.locator('.cc textarea').pressSequentially(' Teste.');
  await page.locator('.cc [name=format]').selectOption('9:16');
  await click('cc-save');
  await page.locator('.cc-head h3').waitFor();
  assert.match(calls.find(x=>x.action==='update').message,/Teste\./);
  assert.equal(p.plan.mode,'hook');
  assert.equal(p.plan.variants.length,2);
  assert.notEqual(p.plan.variants[0].hook,p.plan.variants[1].hook);
  assert.deepEqual(p.plan.formats,['9:16']);
  assert.equal(await page.locator('.cc-head h3').innerText(),'Anúncio de cerâmica');
  assert.doesNotMatch(await page.locator('.cc-head').innerText(),/16:9|horizontal/);
  assert.equal(await page.locator('.cc-script time').count(),0);
  assert.equal(await page.locator('[data-act=cc-earlier]').count(),2);
  assert.equal(await page.locator('[data-act=cc-later][data-asset=b]').count(),0);
  assert.ok(await page.locator('[data-act=cc-earlier][data-asset=a]').isDisabled());
  assert.ok(await page.locator('[data-act=cc-later][data-asset=c]').isDisabled());
  await click('cc-later');
  await page.locator('[data-act=cc-earlier][data-asset=a]:enabled').click();
  await click('cc-approve');
  await page.locator('.cc-result').first().waitFor();
  assert.deepEqual(calls.filter(x=>['earlier','later'].includes(x.action)),[
    {id:'revision',assetId:'a',action:'later',revision:2,hash:'hash2'},
    {id:'revision',assetId:'a',action:'earlier',revision:3,hash:'hash3'}]);
  assert.equal(await page.locator('[data-act=cc-earlier]').count(),0);
  assert.deepEqual(await page.locator('.cc-result strong').allTextContents(),['Versão 1 · 9:16','Versão 1 · 1:1','Versão 2 · 9:16','Versão 2 · 1:1']);
  const downloaded=[];
  for(const row of await page.locator('.cc-result').all()){
    await row.locator('summary').click();
    const event=page.waitForEvent('download');
    await row.locator('[data-act=cc-download]').click();downloaded.push((await event).suggestedFilename());
  }
  assert.deepEqual(downloaded,['v1-9x16','v1-1x1','v2-9x16','v2-1x1'].map(x=>'orbita-revision-'+x+'-edicao.mp4'));
  await page.getByText('Plano de edição',{exact:true}).click();
  const scripts=page.locator('.cc-script');
  assert.equal(await scripts.first().locator('time').first().innerText(),'0–1,39 s');
  assert.equal(await scripts.first().locator('time').last().innerText(),'12,51–13,9 s');
  assert.equal(await scripts.last().locator('time').last().innerText(),'5,4–6 s');
  assert.ok(await page.locator('.m-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await click('cc-chat');
  assert.doesNotMatch(await page.locator('.cc-hint').innerText(),/16:9|horizontal/);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
});

test('CapCut · transferência da prévia aprovada entre painel web e painel local',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(4000);
  const errors=[],code='aB_3'.repeat(8);
  page.on('pageerror',e=>errors.push(e.message));
  const template=html.replace('window.desk=OrbitaDesk.mount({account,context:()=>({}),activity(){}});',`
    const web=location.protocol==='https:';
    window.calls=[];
    const p={id:'id',state:'completed',title:'Teste',revision:2,hash:'hash',approved:true,plan:{formats:['9:16'],variants:[]},results:[],assets:[],events:[]};
    function respond(d){
      calls.push(d);
      return Response.json(d.action==='list'?{projects:web?[p]:[],capabilities:{web,transfer:web}}:
        d.action==='transfer'?{code:'${code}',expires:Date.now()+300000}:{project:p});
    }
    if(web)window.OrbitaWeb={remembered:()=>true,capcut:(id,url,d)=>respond(d)};
    else window.fetch=(url,opts)=>respond(JSON.parse(opts.body));
    const dlg=document.body.appendChild(document.createElement('dialog'));
    const panel=dlg.appendChild(document.createElement('div'));
    const ui=OrbitaCapCut.create({accountId:account.id,root:document.body,signal:new AbortController().signal,panel,
      modal:(_,content)=>{panel.innerHTML='<p class="m-err"></p>'+content;if(!dlg.open)dlg.showModal()},
      btn:(a,l,c,extra)=>'<button type="button" data-act="'+a+'" '+(extra||'')+'>'+l+'</button>',
      esc:String,icon:()=>'',clock:String});
    ui.list();
  `);
  await page.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:template}));
  await page.goto('https://orbita-estudio.vercel.app/');
  await page.locator('[data-act=cc-project]').click();
  await page.locator('[data-act=cc-transfer]').click();
  const received=await page.locator('[data-transfer] input').inputValue();
  assert.equal(received,code);
  assert.equal(await page.locator('[data-act=cc-importDesktop]').count(),0);
  assert.deepEqual(await page.evaluate(()=>calls.at(-1)),{action:'transfer',id:'id',hash:'hash',revision:2});
  await page.goto('http://127.0.0.1:46789/');
  await page.getByText('Receber projeto da web',{exact:true}).click();
  await page.locator('input[name=code]').fill(received);
  await page.locator('[data-act=cc-receive]').click();
  await page.getByText(/Cópia recebida neste Mac/).waitFor();
  assert.deepEqual(await page.evaluate(()=>calls.at(-1)),{action:'receive',code});
  assert.deepEqual(errors,[]);
});

test('CapCut web · Meu Mac só executa a operação confirmada na revisão aprovada',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(4000);
  const errors=[],confirms=[];
  page.on('pageerror',e=>errors.push(e.message));
  let allowed=false;
  page.on('dialog',d=>{
    confirms.push(d.message());
    return allowed?d.accept():d.dismiss();
  });
  const template=html.replace('window.desk=OrbitaDesk.mount({account,context:()=>({}),activity(){}});',`
    const p={id:'id',state:'completed',title:'Teste',revision:2,hash:'hash',desktopName:'Orbita-ACDE0123',approved:false,plan:{formats:['9:16'],variants:[]},
      results:[{id:'local',files:{video:'teste/edicao.mp4'}}],assets:[],events:[]};
    window.calls=[];
    window.OrbitaWeb={remembered:()=>true,capcut:async(id,url,d)=>{
      if(url==='capcut/download')return new Response(new Blob(['media'],{type:'video/mp4'}));
      calls.push(d);
      if(d.action==='list')return Response.json({projects:[p],capabilities:{web:true,transfer:true,controller:true,installed:true,desktopAccess:!window.revoked}});
      if(d.action==='get'&&d.confirmDesktop)return Response.json({desktopTicket:'one-'+d.confirmDesktop});
      if(d.action==='accept')p.approved=true;
      if(d.action==='importDesktop')p.native={delivered:true};
      if(d.action==='copyVideo')return Response.json({copied:true});
      return Response.json({project:p});
    }};
    const dlg=document.body.appendChild(document.createElement('dialog'));
    const panel=dlg.appendChild(document.createElement('div'));
    const ui=OrbitaCapCut.create({accountId:account.id,root:document.body,signal:new AbortController().signal,panel,
      modal:(_,content)=>{panel.innerHTML='<p class="m-err"></p>'+content;if(!dlg.open)dlg.showModal()},
      btn:(a,l,c,extra)=>'<button type="button" data-act="'+a+'" '+(extra||'')+'>'+l+'</button>',
      esc:String,icon:()=>'',clock:String});
    ui.show('id');
  `);
  await page.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:template}));
  await page.goto('https://orbita-estudio.vercel.app/');
  const click=a=>page.locator('[data-act=cc-'+a+']').first().click();
  await page.locator('[data-act=cc-accept]').waitFor();
  assert.equal(await page.locator('[data-act=cc-desktop],[data-act=cc-importDesktop],[data-act=cc-open]').count(),0);
  await click('accept');await click('desktop');
  await page.getByText('Ação cancelada.').waitFor();
  assert.equal(await page.evaluate(()=>calls.filter(c=>c.action==='desktop').length),0);
  allowed=true;
  await click('desktop');
  await click('prepareDesktop');
  assert.equal(await page.locator('[data-act=cc-open]').count(),0);
  await click('share');await page.locator('[data-copy-video]').click();
  await page.getByText(/Vídeo copiado/).waitFor();
  const change=revoked=>page.evaluate(state=>{window.revoked=state;window.dispatchEvent(new Event('orbita-mac-changed'))},revoked);
  await change(true);
  await page.locator('[data-act=cc-desktop]').waitFor({state:'detached'});
  assert.equal(await page.locator('[data-copy-video],[data-act=cc-importDesktop]').count(),0);
  assert.equal(await page.locator('[data-act=cc-transfer]').count(),1);
  await change(false);
  await page.locator('[data-act=cc-desktop]').waitFor();
  await page.locator('[name=desktopName]').fill('Projeto errado');await click('importDesktop');
  assert.equal(await page.evaluate(()=>calls.filter(c=>c.action==='importDesktop').length),0);
  await page.locator('[name=desktopName]').fill('Orbita-ACDE0123');await click('importDesktop');
  await page.getByText(/Confira a ordem/).waitFor();
  const calls=await page.evaluate(()=>window.calls);
  for(const action of ['desktop','prepareDesktop','copyVideo','importDesktop']){
    const end=calls.findIndex(c=>c.action===action);
    const data={action,id:'id',hash:'hash',revision:2,desktopName:'Orbita-ACDE0123',confirmDesktop:action,...(action==='copyVideo'?{index:0}:{})};
    assert.deepEqual(calls[end-1],{...data,action:'get'});
    assert.deepEqual(calls[end],{...data,desktopTicket:'one-'+action});
  }
  assert.equal(confirms.length,5);
  assert.ok(confirms.every(text=>text.includes('Orbita-ACDE0123')&&text.includes('Revisão 2')));
  assert.equal(await page.locator('[data-act=cc-transfer]').count(),1);
  assert.equal(await page.locator('[data-act=cc-importDesktop]').count(),0);
  assert.deepEqual(errors,[]);
});
