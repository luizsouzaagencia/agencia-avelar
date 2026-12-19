'use strict';
// O painel vem do build local. Apenas o conector temporário é acessível.
// O Chrome usa um WAV como microfone e o Whisper instalado faz a transcrição.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {once}=require('node:events'),{randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {companion}=require('./codex-web.cjs');
const lib=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(lib)?lib:'playwright');
const site='https://orbita-estudio.vercel.app';
const web=file=>fs.readFileSync(path.join(__dirname,'../orbita-vercel',file),'utf8');

function sample(root){
  const ffmpeg=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
  const wav=path.join(root,'microfone.wav');
  execFileSync('/usr/bin/say',['-v','Luciana','-o','fala.aiff',
    'Quero criar um anúncio para a minha loja de roupas.'],{cwd:root});
  execFileSync(ffmpeg,['-nostdin','-v','error','-i','fala.aiff','-af','adelay=400:all=1,apad=pad_dur=0.4',
    '-ar','48000','-ac','1','-c:a','pcm_s16le',wav],{cwd:root});
  return {wav,duration:Math.ceil(fs.statSync(wav).size/96)};
}

async function checkWidth(page,selectors){
  const errors=await page.evaluate(selectors=>{
    const issues=[];
    if(document.documentElement.scrollWidth>innerWidth)issues.push('documento');
    for(const selector of selectors){
      const el=document.querySelector(selector);
      const {left,right,bottom,top,width,height}=el.getBoundingClientRect();
      if(!width||!height||left<-.5||right>innerWidth+.5||top<-.5||bottom>innerHeight+.5||
         el.scrollWidth>el.clientWidth+1)issues.push(selector);
    }
    return issues;
  },selectors);
  assert.deepEqual(errors,[],'Controles cortados ou fora da tela de 375 px: '+errors.join(', '));
}

test('Ditado no painel web · áudio pt-BR, Whisper local, rascunho editável e cancelamento em 375 px',
  {timeout:140000},async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-ditado-ui-'));
  let app,browser;
  t.after(async()=>{
    try{await browser?.close()}finally{
      try{await app?.close()}finally{fs.rmSync(root,{recursive:true,force:true})}
    }
  });
  assert.ok(require('./ditado.cjs').available(),'Requer Whisper local com modelo multilíngue.');
  const {wav,duration}=sample(root);
  const unexpected=[],errors=[],recordings=[];
  app=companion({directory:path.join(root,'Web'),salesDirectory:root,
    createBridge:()=>({status:async()=>({ready:true,models:[{id:'gpt-6.3-astra',efforts:['ultra']}]}),
      async run(){unexpected.push('Codex');throw Error('Ditado não deve acionar agentes.')},close(){}})});
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const origin='http://127.0.0.1:'+app.server.address().port;
  const html=web('public/index.html').replaceAll('http://127.0.0.1:43818',origin);
  assert.ok(html.includes('dictateDone')&&html.includes(origin),'Atualize o build web antes deste teste.');
  const headers=Object.fromEntries(JSON.parse(web('vercel.json')).headers.find(x=>x.source==='/(.*)').headers.map(h=>[h.key,h.value]));
  assert.match(headers['Permissions-Policy'],/microphone=\(self\)/);
  browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+wav+'%noloop'
  ]});
  const ctx=await browser.newContext({locale:'pt-BR',viewport:{width:1366,height:850}});
  await ctx.grantPermissions(['local-network-access','microphone'],{origin:site});
  const account={id:randomUUID(),name:'Teste do ditado',email:'ditado@example.invalid'};
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin){
      if(url.pathname==='/api/desk/dictate'&&req.method()==='POST')recordings.push(req.postDataBuffer()?.length);
      if(url.pathname!=='/api/desk/send')return route.continue();
    }
    if(url.origin===site&&url.pathname==='/api/sales')return route.fulfill({json:{configured:false,range:'today'}});
    if(url.origin===site&&req.method()==='GET'){
      if(url.pathname==='/')return route.fulfill({body:html,headers,contentType:'text/html; charset=utf-8'});
      if(url.pathname==='/api/account')return route.fulfill({json:{account}});
      if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    }
    unexpected.push(req.method()+' '+url.pathname);return route.abort();
  });
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  const page=await ctx.newPage();
  await page.addInitScript(()=>{
    const devices=navigator.mediaDevices,open=devices.getUserMedia.bind(devices);
    window.qaTracks=[];
    devices.getUserMedia=async constraints=>{
      const stream=await open(constraints);
      window.qaTracks.push(...stream.getAudioTracks());
      return stream;
    };
  });
  page.setDefaultTimeout(10000);
  const btn=action=>page.locator('[data-act="'+action+'"]').first();
  const input=page.locator('.m-box textarea'),bar=page.locator('.m-dictation');
  const capture=async name=>{
    if(process.env.ORBITA_QA_SHOTS)await page.locator('.m-box').screenshot({
      path:path.resolve(process.env.ORBITA_QA_SHOTS,name+'.png')
    });
  };
  await page.goto(site+'/');
  const [popup]=await Promise.all([page.waitForEvent('popup'),btn('pair-web').click()]);
  await popup.locator('[name=remember]').check();
  await popup.locator('button[type=submit]').click();
  await page.locator('.m-link i.ready').waitFor();
  await capture('desktop');
  const draft='Rascunho da campanha: ';
  await input.fill(draft);
  async function record(index){
    await btn('dictate').click();
    await bar.waitFor();
    await page.waitForFunction(i=>window.qaTracks[i]?.readyState==='live',index);
    await btn('dictateDone').waitFor();
    assert.ok(await btn('send').isDisabled()&&!(await input.isEditable()),
      'O rascunho deve ficar protegido durante a gravação.');
  }
  const stopped=async()=>{
    await bar.waitFor({state:'hidden'});
    assert.ok(await page.evaluate(()=>window.qaTracks.every(track=>track.readyState==='ended')),
      'O microfone continuou ligado após sair do ditado.');
  };
  await record(0);
  // Aguardar a fala até o fim, sem reproduzi-la em alto-falantes.
  await page.waitForTimeout(duration);
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url()===origin+'/api/desk/dictate'&&r.request().method()==='POST',{timeout:100000}),
    btn('dictateDone').click()
  ]);
  const result=await response.json();
  assert.equal(response.status(),200,result.error);
  assert.match(result.text,/anúncio.*loja/iu);
  await stopped();
  assert.equal(await input.inputValue(),draft+result.text);
  assert.ok(await input.isEditable());
  await input.press('End');
  await input.pressSequentially(' Revisado.');
  const revised=draft+result.text+' Revisado.';
  assert.equal(await input.inputValue(),revised);
  assert.ok(await btn('send').isEnabled());
  await page.setViewportSize({width:375,height:812});
  await page.waitForFunction(()=>{
    const el=document.querySelector('.m-box textarea');
    return el.scrollHeight<=el.clientHeight+1;
  },null,{timeout:2500});
  await checkWidth(page,['.m-box','.m-tools','[data-act=dictate]','[data-act=send]']);
  await capture('mobile');
  await record(1);
  await page.waitForFunction(()=>document.querySelector('.m-dictation time').textContent!=='0:00');
  await capture('mobile-recording');
  await checkWidth(page,['.m-box','.m-dictation','[data-act=dictateCancel]','[data-act=dictateDone]']);
  await btn('dictateCancel').click();
  await stopped();
  assert.equal(await input.inputValue(),revised);
  assert.ok(await input.isEditable()&&await btn('send').isEnabled());
  await record(2);
  await page.keyboard.press('Escape');
  await stopped();
  assert.equal(await input.inputValue(),revised);
  await record(3);
  await page.locator('.m-bar [data-act=new]').click();
  await stopped();
  assert.equal(await input.inputValue(),'');
  await page.locator('.m-bar [data-act=nav]').click();
  await page.locator('.m-list [data-act=open]').filter({hasText:/Rascunho da campanha/}).click();
  assert.equal(await input.inputValue(),revised);
  await ctx.clearPermissions();
  await ctx.grantPermissions(['local-network-access'],{origin:site});
  assert.equal(await page.evaluate(async()=>(await navigator.permissions.query({name:'microphone'})).state),'denied');
  await btn('dictate').click();
  await page.locator('.m-feedback').getByText(/permita o microfone/i).waitFor();
  await stopped();
  assert.equal(await input.inputValue(),revised);
  assert.ok(await input.isEditable()&&await btn('send').isEnabled());
  assert.equal(await page.locator('.m-log .m-ask').count(),0);
  assert.equal(recordings.length,1,'Cancelar não deve enviar áudio para transcrição.');
  assert.ok(recordings[0]>65536,'O teste precisa exercitar uma gravação acima do limite JSON comum.');
  assert.deepEqual(unexpected,[],'O ditado tentou enviar uma mensagem ou acessar um serviço externo.');
  assert.deepEqual(errors,[]);
  t.diagnostic('Whisper local · '+recordings[0]+' bytes no pedido · '+result.text);
});
