'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {matches}=require('./ugc-personagem.js');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');

test('UGC · troca a pessoa e distingue roteiro, modelo, legenda e recusa',()=>{
  for(const text of ['trocar o corpo do vídeo pela pessoa da imagem','troque o rosto e o corpo no vídeo',
    'troca de personagem no Muse','Substitua a pessoa do vídeo pela da foto.','Faça um face swap nesse clipe.'])
    assert.equal(matches(text),true,text);
  for(const text of ['troque o corpo do texto do vídeo','Troque o modelo do vídeo','Altere a legenda do vídeo',
    'Mantenha o nome da pessoa no anúncio.','Não quero trocar o rosto no vídeo','Corte sem mudar a pessoa do vídeo',
    'Troque a foto da pessoa no meu catálogo','Troque de pessoa na página de vendas'])
    assert.equal(matches(text),false,text);
});

test('UGC · prévia privada no Chrome, MP4 com rotação, AVIF, troca de arquivos, cópia e limpeza',async t=>{
  const encoder=process.env.ORBITA_TEST_FFMPEG||path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
  if(!fs.existsSync(encoder))return t.skip('Requer FFmpeg do Órbita.');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-personagem-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const ff=(...args)=>execFileSync(encoder,['-nostdin','-v','error',...args],{cwd:dir,timeout:15000});
  ff('-f','lavfi','-i','testsrc2=size=320x180:rate=12:duration=2','-c:v','libx264','-pix_fmt','yuv420p','base.mp4');
  ff('-i','base.mp4','-c','copy','-metadata:s:v:0','rotate=90','vertical.mp4');
  // Solid blue-grey 48 × 64 image, encoded as AVIF by Pillow.
  const avif={name:'<teste>.avif',mimeType:'image/avif',buffer:Buffer.from(
    'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAALwAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAMAAAAEAAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAN21kYXQSAAoJGBVv/aICGg0IMiAUx4eGZQIIIJ5QAAAAwhFo1pUVzZTJ8yNV1RMYGiP4dA==','base64')};
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:795}});
  page.setDefaultTimeout(5500);
  const requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    if(route.request().url()==='https://orbita.test/')return route.fulfill({contentType:'text/html',body:'<main id="mesa-codex"><dialog><header></header><div class="m-panel"></div></dialog></main>'});
    requests.push(route.request().url());return route.abort();
  });
  await page.goto('https://orbita.test/');
  await page.addStyleTag({path:path.join(__dirname,'mesa.css')});
  await page.addScriptTag({path:path.join(__dirname,'ugc-personagem.js')});
  await page.evaluate(()=>{
    const revoke=URL.revokeObjectURL,create=URL.createObjectURL;
    window.active=new Set();
    URL.createObjectURL=b=>{const url=create(b);active.add(url);return url};
    URL.revokeObjectURL=url=>{active.delete(url);revoke(url)};
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});
    const dlg=document.querySelector('dialog'),panel=dlg.querySelector('.m-panel');
    const modal=(title,content)=>{dlg.querySelector('header').textContent=title;panel.innerHTML=content;dlg.showModal()};
    const btn=(id,text,css,attr)=>'<button data-act="'+id+'" class="'+css+'" '+attr+'>'+text+'</button>';
    window.start=()=>{OrbitaPersonagem.open({modal,panel,btn},'Troque o corpo do vídeo pela pessoa da imagem. <img src=x>')};
    start();
  });
  const video=page.locator('[data-media=video] input'),photo=page.locator('[data-media=photo] input');
  const copy=page.locator('[data-act=ugc-copy]');
  assert.ok(await copy.isDisabled());
  await video.setInputFiles(path.join(dir,'vertical.mp4'));
  await page.locator('video').waitFor();
  await photo.setInputFiles(avif);
  await page.locator('img').waitFor();
  assert.match(await page.locator('[data-media=photo] [role=status]').innerText(),/48 × 64/);
  assert.equal(await page.locator('.m-panel').evaluate(el=>el.scrollWidth>el.clientWidth),false);
  await copy.click();
  const prompt=await page.evaluate(()=>window.copied);
  for(const expected of ['9:16','180 × 320','2 s','áudio original','rosto','cabelo','roupa','corpo','movimento da câmera','objetos'])
    assert.ok(prompt.includes(expected),expected);
  assert.ok(!prompt.includes('<img'));
  const link=page.locator('[data-personagem] a');
  assert.equal(await link.getAttribute('href'),'https://muse.ai/');
  assert.match(await link.getAttribute('rel'),/noreferrer/);
  await photo.setInputFiles({...avif,buffer:Buffer.from('inválido')});
  await page.getByText(/Não consegui ler/).waitFor();
  assert.ok(await copy.isDisabled());
  assert.equal(await page.evaluate(()=>active.size),1);
  await photo.setInputFiles(avif);
  await page.locator('img').waitFor();
  await video.setInputFiles(path.join(dir,'base.mp4'));
  await page.locator('video').waitFor();
  await copy.click();
  assert.match(await page.evaluate(()=>window.copied),/16:9/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>active.size===0);
  await page.evaluate(()=>start());
  await photo.setInputFiles(avif);
  await page.locator('img').waitFor();
  await page.evaluate(()=>document.querySelector('.m-panel').replaceChildren());
  await page.waitForFunction(()=>active.size===0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
});
