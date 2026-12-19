'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {analyze}=require('./vortex.cjs');

test('Vórtex · prévia local, cortes, arquivo com áudio e descarte',async t=>{
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(local)?local:'playwright');
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const app=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>app.close());
  const ctx=await app.newContext({offline:true,viewport:{width:390,height:844}});
  const errors=[],external=[];
  ctx.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7000);
  await page.setContent('<div id="mesa-codex"><dialog><div class="m-panel"></div></dialog></div>');
  await page.addStyleTag({path:path.join(__dirname,'mesa.css')});
  await page.addScriptTag({path:path.join(__dirname,'vortex-editor.js')});
  const {remove}=analyze([{name:'words.json',text:JSON.stringify([{w:'um',t:.1,f:.5},{w:'dois',t:1.67,f:2}])}]);
  await page.evaluate(remove=>{
    const dlg=document.querySelector('dialog');
    window.received=[];
    window.urls=new Set();
    const make=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=o=>{const u=make(o);urls.add(u);return u};
    URL.revokeObjectURL=u=>{urls.delete(u);revoke(u)};
    window.show=(cuts=remove,endOfSpeech=2)=>window.OrbitaVortex.open({remove:cuts,endOfSpeech,
      modal:(name,html)=>{dlg.firstElementChild.innerHTML=html;if(!dlg.open)dlg.showModal()},
      error:e=>window.received.push(e.message),
      download:(name,url)=>{
        window.received.push(name);
        window.result=fetch(url).then(r=>r.blob()).finally(()=>URL.revokeObjectURL(url));
      }
    });
    show([{start:0,end:0}]);
    show();
    window.selectFile=blob=>{
      const input=document.querySelector('input');
      const dt=new DataTransfer();
      dt.items.add(new File([blob],'teste.mp4',{type:'video/mp4'}));
      input.files=dt.files;
      input.dispatchEvent(new Event('change'));
    };
    selectFile(new Blob(['invalid']));
  },remove);
  const status=page.locator('[role=status]');
  await page.getByText('Não foi possível ler o vídeo.',{exact:false}).waitFor();
  assert.match(await page.evaluate(()=>received.shift()),/inválido/);
  await page.evaluate(async()=>{
    // Film a color chart and a generated sine wave, with no external content.
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;
    const c=canvas.getContext('2d');
    const audio=new AudioContext(),output=audio.createMediaStreamDestination(),tone=audio.createOscillator();
    tone.connect(output);tone.start();
    const stream=canvas.captureStream(30);
    stream.addTrack(output.stream.getAudioTracks()[0]);
    const rec=new MediaRecorder(stream,{mimeType:'video/mp4;codecs=avc1.42E01E,mp4a.40.2'});
    const chunks=[];
    rec.ondataavailable=ev=>chunks.push(ev.data);
    const done=new Promise(resolve=>rec.onstop=resolve);
    const start=performance.now();
    const paint=setInterval(()=>{
      const t=(performance.now()-start)/1000;
      c.fillStyle=t<.68?'red':t<1.5?'green':'blue';c.fillRect(0,0,320,180);
    },20);
    rec.start();await new Promise(r=>setTimeout(r,2850));rec.stop();
    await done;clearInterval(paint);
    tone.stop();await audio.close();stream.getTracks().forEach(t=>t.stop());
    window.clip=new Blob(chunks,{type:'video/mp4'});
    selectFile(clip);
  });
  await page.waitForFunction(()=>document.querySelector('[role=status]').textContent.includes('1 corte'));
  assert.match(await status.innerText(),/1 corte/);
  const video=page.locator('video');
  const visible=()=>page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth);
  assert.ok(await visible());
  await video.evaluate(async el=>{el.currentTime=.45;await el.play()});
  await page.waitForTimeout(370);
  assert.ok(await video.evaluate(el=>el.currentTime>=1.6));
  await page.locator('summary').click();
  await page.getByRole('checkbox').uncheck();
  assert.equal(await page.getByRole('button',{name:'Exportar vídeo'}).count(),0);
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'Ouvir pausa original',exact:false}).click();
  await video.evaluate(el=>{el.currentTime=.45});
  await page.waitForTimeout(370);
  assert.ok(await video.evaluate(el=>el.currentTime>.62&&el.currentTime<1.5));
  await page.getByRole('button',{name:'Ver com cortes'}).click();
  await page.getByRole('button',{name:'Exportar vídeo'}).click();
  await page.waitForFunction(()=>document.querySelector('.m-green').textContent==='Exportar vídeo');
  assert.match(await status.innerText(),/Cópia com áudio pronta/);
  assert.match(await page.evaluate(()=>received.shift()),/^orbita-vortex\.(webm|mp4)$/);
  const {amplitude,colors}=await page.evaluate(async()=>{
    const blob=await result;
    const ctx=new AudioContext(),audio=await ctx.decodeAudioData(await blob.arrayBuffer());
    const samples=audio.getChannelData(0);
    const amplitude=samples.reduce((sum,x)=>sum+Math.abs(x),0)/samples.length;
    await ctx.close();
    const output=document.createElement('video'),canvas=document.createElement('canvas'),c=canvas.getContext('2d');
    const loaded=new Promise(resolve=>output.onloadeddata=resolve);
    output.src=URL.createObjectURL(blob);
    await loaded;
    const colors=[];
    for(const time of [.32,.96]){
      const seeked=new Promise(resolve=>output.onseeked=resolve);
      output.currentTime=time;await seeked;
      c.drawImage(output,0,0);
      colors.push([...c.getImageData(4,4,1,1).data]);
    }
    URL.revokeObjectURL(output.src);
    return {amplitude,colors};
  });
  assert.ok(amplitude>.02,JSON.stringify({amplitude,colors}));
  assert.ok(colors[0][0]>180&&colors[1][2]>180,JSON.stringify(colors));
  await page.getByRole('button',{name:'Exportar vídeo'}).click();
  await page.getByRole('button',{name:'Cancelar exportação'}).click();
  await page.evaluate(()=>document.querySelector('dialog').close());
  await page.waitForFunction(()=>urls.size===0);
  await page.evaluate(()=>{show([{start:.2,end:100}]);selectFile(clip)});
  await page.getByText('A duração do vídeo precisa',{exact:false}).waitFor();
  await page.evaluate(()=>{show(undefined,9);selectFile(clip)});
  await page.getByText('A duração do vídeo precisa',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>urls.size),0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
});

// A short synthetic tone stands in for each spoken word. Reopening the media
// decoder on every splice previously made the 11-cut export fail validation.
test('Vórtex · preserva cada fala em 3 e 11 cortes no Chrome',async t=>{
  const ffmpeg=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
  if(!fs.existsSync(ffmpeg))return t.skip('Requer os componentes locais de vídeo do Órbita.');
  const {execFileSync}=require('node:child_process');
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(local)?local:'playwright');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-vortex-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const page=await browser.newPage({offline:true,viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  await page.setContent('<div id="mesa-codex"><dialog><div class="m-panel"></div></dialog></div>');
  await page.addStyleTag({path:path.join(__dirname,'mesa.css')});
  await page.addScriptTag({path:path.join(__dirname,'vortex-editor.js')});
  for(const count of [4,12]){
    const file=path.join(dir,count+'.mp4');
    execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=size=640x360:rate=30','-f','lavfi','-i',
      'aevalsrc=if(lt(mod(t\\,1)\\,0.37)\\,0.3*sin(2*PI*(370+floor(t)*100)*t)\\,0):s=48000',
      '-t',String(count),'-c:v','libx264','-crf','24','-pix_fmt','yuv420p','-c:a','aac',file]);
    const words=Array.from({length:count},(_,i)=>({w:'fala'+i,t:i,f:i+.37}));
    const cuts=analyze([{name:'palavras.json',text:JSON.stringify(words)}],{duration:count});
    assert.equal(cuts.remove.length,count-1);
    await page.evaluate(cuts=>{
      const dlg=document.querySelector('dialog');
      window.OrbitaVortex.open({...cuts,
        modal:(_,html)=>{dlg.firstElementChild.innerHTML=html;dlg.showModal()},
        error:e=>{throw e},
        download:(name,url)=>{
          window.rendered=fetch(url).then(r=>r.blob()).finally(()=>URL.revokeObjectURL(url));
        }
      });
    },cuts);
    await page.locator('input[type=file]').setInputFiles(file);
    const save=page.getByRole('button',{name:'Exportar vídeo'});
    await save.click();
    await save.waitFor();
    const status=await page.locator('[role=status]').innerText();
    assert.match(status,/Cópia com áudio pronta/);
    const result=await page.evaluate(async()=>{
      const blob=await window.rendered;
      const output=document.createElement('video'),url=URL.createObjectURL(blob);
      const loaded=new Promise((resolve,reject)=>{output.onloadeddata=resolve;output.onerror=reject});
      output.src=url;await loaded;
      const duration=output.duration,width=output.videoWidth;
      URL.revokeObjectURL(url);
      const context=new AudioContext({sampleRate:48000});
      const samples=(await context.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
      await context.close();
      // Count the non-silent windows in the exported audio to catch clipped or missing words.
      const pulses=[];
      let length=0;
      for(let i=0;i+480<=samples.length;i+=480){
        const amplitude=samples.subarray(i,i+480).reduce((sum,x)=>sum+Math.abs(x),0)/480;
        if(amplitude>.045)length+=10;
        else if(length){pulses.push(length);length=0}
      }
      if(length)pulses.push(length);
      return {duration,width,pulses};
    });
    assert.equal(result.width,640);
    assert.ok(Math.abs(result.duration-(count-cuts.savedSeconds))<.35,JSON.stringify(result));
    assert.ok(status.includes(result.duration.toLocaleString('pt-BR',{maximumFractionDigits:3})+' s'),status);
    assert.equal(result.pulses.length,count,JSON.stringify(result));
    assert.ok(result.pulses.every(ms=>ms>=350&&ms<=390),JSON.stringify(result));
    await page.evaluate(()=>document.querySelector('dialog').close());
    await page.waitForFunction(()=>!document.querySelector('video[src]'));
  }
  assert.deepEqual(errors,[]);
});

test('Vórtex · ritmo, comparação, revisão SRT e MP4 local sem reenvio',async t=>{
  const ffmpeg=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
  if(!fs.existsSync(ffmpeg))return t.skip('Requer os componentes locais de vídeo do Órbita.');
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(local)?local:'playwright');
  const {execFileSync}=require('node:child_process');
  const {exportVideo}=require('./vortex-export.cjs');
  const http=require('node:http'),{once}=require('node:events');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-vortex-editor-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'ensaio.mp4');
  execFileSync(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i','testsrc2=size=640x360:rate=30','-f','lavfi','-i',
    'aevalsrc=if(lt(mod(t\\,1)\\,0.37)\\,0.3*sin(2*PI*400*t)\\,0):s=48000',
    '-t','4','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',file]);
  const words=['Plante','manjericão.','Colha','hoje.'].map((w,t)=>({w,t,f:t+.37}));
  const cuts=analyze([{name:'palavras.json',text:JSON.stringify(words)}]);
  const account={id:'teste-editor',device:true};
  const pageHTML='<meta charset="utf-8"><div id="mesa-codex"><dialog><header><h2>Vórtex · Revisar cortes</h2></header><div class="m-panel"></div></dialog></div>';
  const posts=[],errors=[];
  let mode='ok';
  const server=http.createServer(async(req,res)=>{
    if(req.url==='/'){
      res.writeHead(200,{'Content-Type':'text/html','Set-Cookie':'local=teste; HttpOnly'});res.end(pageHTML);return;
    }
    if(req.url!=='/api/vortex/export'||req.method!=='POST'){res.writeHead(404);res.end();return}
    posts.push(req.headers);
    if(mode==='delay'){req.resume();return}
    if(mode==='redirect'){res.writeHead(307,{Location:'https://exemplo.invalid/leak'});res.end();return}
    if(mode==='fail'){res.writeHead(422);res.end(JSON.stringify({error:'Arquivo não suportado.'}));return}
    try{await exportVideo(req,res,new AbortController().signal,()=>{})}
    catch(e){errors.push(e.message);res.writeHead(500);res.end()}
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close()});
  const origin='http://127.0.0.1:'+server.address().port;
  const app=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>app.close());
  const page=await app.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(origin+'/'))return route.continue();
    if(url==='https://exemplo.invalid/')return route.fulfill({contentType:'text/html',body:pageHTML});
    errors.push(url);
    return route.abort();
  });
  async function setup(url,web=false,plan=cuts){
    await page.goto(url);
    for(const name of ['finish.css','mesa.css'])await page.addStyleTag({path:path.join(__dirname,name)});
    await page.addScriptTag({path:path.join(__dirname,'vortex-editor.js')});
    await page.evaluate(({account,cuts,words,web})=>{
      const dlg=document.querySelector('dialog');
      window.OrbitaWeb=web;
      window.OrbitaAccount={current:()=>account};
      window.OrbitaVortex.open({...cuts,words,localId:account.id,
        modal:(_,html)=>{dlg.lastElementChild.innerHTML=html;dlg.showModal()},
        error:e=>{throw e},
        download:(name,url)=>{
          if(name==='orbita-vortex.srt')window.result=fetch(url).then(r=>r.text()).finally(()=>URL.revokeObjectURL(url));
          else {window.copy=name;URL.revokeObjectURL(url)}
        }
      });
    },{account,cuts:{...plan,remove:plan.fast||plan.remove},words,web});
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByRole('button',{name:'Exportar vídeo'}).waitFor();
  }
  await setup(origin);
  const picker=page.getByLabel('Modo de exportação');
  assert.equal(await picker.inputValue(),'local');
  assert.equal(posts.length,0);
  const pace=page.getByLabel('Ritmo');
  const result=page.locator('[role=status]');
  await page.getByText('Revisar legendas').click();
  await page.getByLabel('Legenda 2').fill('manjericão fresco.');
  const srt=async()=>{
    await page.getByRole('button',{name:'Baixar SRT'}).click();
    return page.evaluate(()=>window.result);
  };
  assert.match(await srt(),/00:00:00,560 --> 00:00:00,930\nmanjericão fresco\./);
  assert.equal(await page.locator('video').evaluate(v=>v.textTracks[0].cues[1].text),'manjericão fresco.');
  await page.getByText('Escolher pausas para remover').click();
  const boxes=page.getByRole('checkbox');
  await boxes.first().uncheck();
  await pace.selectOption('soft');
  assert.match(await result.innerText(),/2 cortes · 0,49 s a menos/);
  assert.equal(await page.locator('.v-strip i:visible').count(),2);
  assert.match(await srt(),/00:00:01,000 --> 00:00:01,370\nmanjericão fresco\./);
  assert.match(await srt(),/00:00:02,510 --> 00:00:02,880\nhoje\./);
  assert.ok(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
  const listen=page.getByRole('button',{name:/Ouvir emenda/});
  assert.ok(await listen.first().isDisabled());
  await listen.nth(1).click();
  await page.waitForFunction(()=>document.querySelector('video').currentTime>2);
  await page.waitForFunction(()=>document.querySelector('video').paused);
  assert.ok(await page.locator('video').evaluate(v=>v.currentTime<3.2));
  assert.equal(posts.length,0);
  const save=page.getByRole('button',{name:'Exportar vídeo'});
  await save.click();
  await save.waitFor();
  assert.match(await result.innerText(),/Cópia com áudio pronta/);
  assert.equal(await page.evaluate(()=>window.copy),'orbita-vortex.mp4');
  assert.equal(posts.length,1);
  assert.equal(posts[0]['x-orbita-account'],account.id);
  assert.equal(posts[0].cookie,'local=teste');
  assert.equal(posts[0]['content-type'],'application/octet-stream');
  assert.equal(+posts[0]['content-length'],fs.statSync(file).size);
  assert.deepEqual(JSON.parse(posts[0]['x-orbita-cuts']),[{start:1.62,end:1.83},{start:2.58,end:2.86}]);
  mode='fail';await save.click();await save.waitFor();
  assert.equal(await result.innerText(),'Arquivo não suportado.');
  mode='redirect';await save.click();await save.waitFor();
  assert.match(await result.innerText(),/Não foi possível concluir/);
  mode='delay';await save.click();
  await page.getByRole('button',{name:'Cancelar exportação'}).click();
  await page.getByText('Exportação cancelada.').waitFor();
  assert.equal(posts.length,4);
  await page.evaluate(()=>{window.OrbitaAccount.current=()=>null});
  await save.click();
  assert.match(await result.innerText(),/sessão/);
  const soft=analyze([{name:'palavras.json',text:JSON.stringify(words)}],{message:'Use o ritmo natural.'});
  await setup(origin,false,soft);
  assert.equal(await pace.inputValue(),'soft');
  assert.match(await result.innerText(),/3 cortes · 0,77 s a menos/);
  assert.equal(soft.savedSeconds,.77);
  await page.getByText('Revisar legendas').click();
  assert.match(await srt(),/00:00:02,230 --> 00:00:02,600\nhoje\./);
  await pace.selectOption('fast');
  assert.match(await result.innerText(),/3 cortes · 1,32 s a menos/);
  await pace.selectOption('soft');
  assert.match(await result.innerText(),/3 cortes · 0,77 s a menos/);
  assert.equal(posts.length,4);
  await setup('https://exemplo.invalid/');
  assert.equal(await picker.inputValue(),'browser');
  assert.ok(await picker.isHidden());
  await setup(origin,true);
  assert.equal(await picker.inputValue(),'browser');
  assert.ok(await picker.isHidden());
  await page.evaluate(()=>{
    const dlg=document.querySelector('dialog');
    window.OrbitaVortex.open({remove:[],words:[{w:'A',t:.02,f:.22},{w:'flor.',t:.22,f:.73}],
      modal:(_,html)=>{dlg.lastElementChild.innerHTML=html},
      error:e=>{throw e},
      download:(name,url)=>{window.result=fetch(url).then(r=>r.text()).finally(()=>URL.revokeObjectURL(url))}
    });
  });
  assert.equal(await srt(),'1\n00:00:00,020 --> 00:00:00,730\nA flor.\n');
  await page.locator('input[type=file]').setInputFiles(file);
  await page.locator('video').waitFor();
  assert.ok(await save.isHidden());
  assert.equal(await page.getByRole('checkbox').count(),0);
  await page.getByLabel('Legenda 1').fill('A rosa.');
  assert.equal(await srt(),'1\n00:00:00,020 --> 00:00:00,730\nA rosa.\n');
  assert.equal(posts.length,4);
  assert.deepEqual(errors,[]);
});

test('Vórtex · prévia original e exportação local confirmada com ElevenLabs, com e sem cortes',async t=>{
  const ffmpeg=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
  if(!fs.existsSync(ffmpeg))return t.skip('Requer os componentes locais de vídeo do Órbita.');
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(local)?local:'playwright');
  const {execFileSync}=require('node:child_process');
  const {randomUUID}=require('node:crypto');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-vortex-locucao-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const original=path.join(dir,'original.mp4'),whole=path.join(dir,'voz.mp4'),short=path.join(dir,'editado.mp4');
  for(const [file,freq,duration] of [[original,440,2],[whole,660,2],[short,660,1.5]]){
    execFileSync(ffmpeg,['-nostdin','-v','error','-f','lavfi','-i','color=c=gray:size=320x180:rate=30',
      '-f','lavfi','-i','sine=frequency='+freq+':sample_rate=48000','-t',String(duration),'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',file]);
  }
  const app=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>app.close());
  const page=await app.newPage({viewport:{width:360,height:790}});
  const account={id:randomUUID(),device:true},dub=randomUUID(),origin='http://127.0.0.1:51445';
  const errors=[],posts=[];
  let confirm=false;
  page.setDefaultTimeout(6000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>{
    const req=route.request();
    if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',
      body:'<meta charset="utf-8"><div id="mesa-codex"><dialog><div class="m-panel"></div></dialog></div>'});
    if(req.url()===origin+'/api/vortex/export'&&req.method()==='POST'){
      const headers=req.headers();
      posts.push(headers);
      const edited=JSON.parse(headers['x-orbita-cuts']).length;
      return route.fulfill({contentType:'video/mp4',headers:confirm?{'X-Orbita-Dub':dub}:{},path:edited?short:whole});
    }
    errors.push(req.url());
    return route.abort();
  });
  await page.goto(origin);
  for(const name of ['finish.css','mesa.css'])await page.addStyleTag({path:path.join(__dirname,name)});
  await page.addScriptTag({path:path.join(__dirname,'vortex-editor.js')});
  await page.evaluate(({account,dub})=>{
    window.OrbitaAccount={current:()=>account};
    window.blocked=[];
    window.results=[];
    window.show=(remove,options={})=>{
      const dlg=document.querySelector('dialog');
      window.OrbitaVortex.open({remove,words:[{w:'Bom',t:.15,f:.4},{w:'dia.',t:1.09,f:1.6}],
        dub,voiceName:'Malu <img src=x>',localId:account.id,
        modal:(_,html)=>{dlg.firstElementChild.innerHTML=html;if(!dlg.open)dlg.showModal()},
        error:e=>window.blocked.push(e.message),
        download:(name,url)=>{window.results.push(name);window.file=fetch(url).then(r=>r.blob()).finally(()=>URL.revokeObjectURL(url))},
        ...options});
    };
    window.OrbitaWeb=true;show([]);
    window.OrbitaWeb=false;show([],{dub:'invalido'});show([],{localId:null});
    show([]);
  },{account,dub});
  assert.equal(await page.evaluate(()=>blocked.length),3);
  const save=page.getByRole('button',{name:'Exportar com narração'});
  const status=page.locator('[role=status]'),mode=page.locator('[data-export] select');
  const attach=async()=>{
    await page.locator('input[type=file]').setInputFiles(original);
    await save.waitFor();
    assert.ok(await mode.isHidden());
    assert.equal(await mode.inputValue(),'local');
    assert.ok(await page.locator('video').isVisible());
    assert.equal(await page.locator('img').count(),0);
    assert.match(await page.locator('[data-dub]').innerText(),/áudio original.*Malu.*ElevenLabs.*todo o áudio.*MP3 no chat/);
    assert.ok(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
  };
  const captions=async()=>{
    await page.getByText('Revisar legendas').click();
    await page.getByText('Baixar SRT').click();
    await page.getByText('Revisar legendas').click();
    return page.evaluate(async()=>await (await window.file).text());
  };
  await attach();
  assert.ok(await page.locator('[data-controls]').isHidden());
  assert.match(await captions(),/00:00:01,090 --> 00:00:01,600/);
  assert.equal(posts.length,0);
  // A stale local API must not silently return the original soundtrack.
  await mode.evaluate(select=>select.value='browser');
  await save.click();await save.waitFor();
  assert.match(await status.innerText(),/não confirmou a nova narração/);
  assert.deepEqual(await page.evaluate(()=>results),['orbita-vortex.srt']);
  confirm=true;
  await save.click();await save.waitFor();
  assert.match(await status.innerText(),/narração do ElevenLabs pronto · 2 s/);
  assert.deepEqual(JSON.parse(posts[1]['x-orbita-cuts']),[]);
  const cuts=[{start:.52,end:1.02}];
  await page.evaluate(cuts=>show(cuts),cuts);
  await attach();
  assert.match(await captions(),/00:00:00,590 --> 00:00:01,100/);
  await save.click();await save.waitFor();
  assert.match(await status.innerText(),/narração do ElevenLabs pronto · 1,5 s/);
  assert.deepEqual(JSON.parse(posts[2]['x-orbita-cuts']),cuts);
  await page.getByText('Escolher pausas para remover').click();
  await page.getByRole('checkbox').uncheck();
  assert.match(await captions(),/00:00:01,090 --> 00:00:01,600/);
  await save.click();await save.waitFor();
  assert.deepEqual(JSON.parse(posts[3]['x-orbita-cuts']),[]);
  assert.equal(posts.length,4);
  for(const headers of posts){
    assert.equal(headers['x-orbita-dub'],dub);
    assert.equal(headers['x-orbita-account'],account.id);
  }
  assert.equal(await page.evaluate(()=>results.filter(name=>name.endsWith('.mp4')).length),3);
  await page.evaluate(()=>window.OrbitaAccount.current=()=>null);
  await save.click();
  assert.match(await status.innerText(),/sessão/);
  assert.equal(posts.length,4);
  assert.deepEqual(errors,[]);
});
