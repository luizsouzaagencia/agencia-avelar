'use strict';
// Offline browser QA. The synthetic MP3 uses silent MPEG-1 mono frames at 32 kb/s.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require(require.resolve('playwright',{paths:[
  __dirname,path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const frame=Buffer.alloc(104);frame.writeUInt32BE(0xfffb10c0);
const names=['Começo simples','Rotina planejada','Prática com registro'];
const paths=names.map((n,i)=>[n,'Organize a semana.','Conheça o exemplo '+(i+1)+'.']);
const narrations=paths.map((lines,i)=>({
  src:'data:audio/mpeg;base64,'+Buffer.concat(Array(160+i).fill(frame)).toString('base64'),
  times:[0,1.25,2.5],voiceId:'nao-exportar',
  words:lines.flatMap((line,j)=>line.split(' ').map((text,k)=>({
    text,start:j*1.25+k*.3,end:j*1.25+k*.3+.3,secret:'nao-exportar'
  })))
}));
const question={text:'Qual opção?',options:names,keys:[1,2,3]};
const simple={title:'Teste de narração',intro:'Veja a recomendação.',
  questions:[question],profiles:names.map(name=>({name,description:'Plano '+name})),
  vsl:{opening:'Seu programa, {nome}.',paths,cta:'Conhecer o programa',checkout:null},
  offer:{name:'Programa',copy:'Prévia',price:50},narrations};
const long={...simple,mode:'perfil',master:{journey:38,locale:'pt-BR',currency:'BRL'},
  questions:Array(24).fill(question),applications:names,
  story:{weeks:[],faq:[],notes:Array(11).fill({title:'Próxima etapa',text:'Exemplo.'})},
  videos:names.map(()=>({src:'data:video/mp4;base64,nao-exportar',times:[0,1,2]}))};

async function fixture(t,kind,q){
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const bundled=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,args:['--mute-audio','--disable-background-networking'],
    executablePath:[chrome,bundled].find(p=>fs.existsSync(p))});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({offline:true,reducedMotion:'reduce',viewport:{width:320,height:740}});
  const errors=[];
  ctx.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  ctx.on('weberror',e=>errors.push(e.error().message));
  ctx.setDefaultTimeout(5000);
  const page=await ctx.newPage();
  await page.setContent('<body id="mesa-codex"><style id="orbita-'+kind+'-styles">'+read(kind+'.css')+'</style><main class="orb-'+kind+'"></main></body>');
  await page.addScriptTag({content:read(kind+'.js')});
  const html=await page.evaluate(async q=>{
    const api=q.story?OrbitaQuiz:OrbitaVSL;
    window.view=api.play(document.querySelector('main'),q);
    let file;
    api.save(q,(_,url)=>file=url);
    const html=await (await fetch(file)).text();
    URL.revokeObjectURL(file);
    return html;
  },q);
  assert.doesNotMatch(html,/nao-exportar/);
  const out=await ctx.newPage();
  await out.setContent(html);
  return {page,out,errors};
}
const fit=p=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
const ready=p=>p.waitForFunction(()=>document.querySelector('audio')?.duration>3);
const running=p=>p.waitForFunction(()=>!document.querySelector('audio')?.paused&&document.querySelector('audio')?.currentTime>.08);
const detached=p=>p.waitForFunction(()=>window.old.paused&&!window.old.hasAttribute('src'));

test('Voz · cada perfil usa seu MP3, sincroniza a legenda e para ao sair ou trocar de perfil',async t=>{
  const {page,out,errors}=await fixture(t,'quiz',long);
  for(const i of [0,1,2]){
    await page.evaluate(i=>window.view.preview(i),i);
    if(i)await detached(page);
    await ready(page);
    const clip=page.locator('audio');
    assert.equal(await page.locator('video').count(),0);
    assert.equal(await clip.evaluate(a=>a.paused),true);
    assert.equal(await clip.getAttribute('src'),narrations[i].src);
    assert.equal(await page.locator('.j-cues').textContent(),names[i]);
    assert.ok(await fit(page));
    await page.locator('.j-next-scene').click();
    await page.waitForFunction(()=>document.querySelector('.j-spoken')?.textContent==='Organize');
    await page.locator('.j-prev-scene').click();
    await page.locator('.j-mute').click();
    assert.equal(await clip.evaluate(a=>a.muted),true);
    await page.locator('.j-play').click();
    await running(page);
    await clip.evaluate(a=>{window.old=a});
  }
  await page.locator('.q-next').click();
  await detached(page);
  assert.equal(await page.locator('main').getAttribute('data-step'),'38');
  await out.evaluate(()=>{
    for(let i=1;i<=36;i++){
      document.querySelectorAll('.q-option')[1]?.click();
      document.querySelector('.q-next').click();
    }
  });
  await ready(out);
  assert.equal(await out.locator('audio').getAttribute('src'),narrations[1].src);
  assert.ok(await fit(out));
  await out.locator('.j-scrub').evaluate(b=>{b.value='2.6';b.dispatchEvent(new Event('input'))});
  await out.waitForFunction(()=>document.querySelector('.j-scene-index').textContent==='Cena 3 de 3');
  await out.locator('.j-play').click();
  await out.waitForFunction(()=>document.querySelector('.j-play').textContent==='Rever');
  await out.locator('.j-play').click();
  await running(out);
  assert.equal(await out.locator('.j-scene-index').textContent(),'Cena 1 de 3');
  await out.locator('.j-play').click();
  assert.ok(await out.locator('audio').evaluate(a=>a.paused));
  assert.deepEqual(errors,[]);
});

test('Voz · falha de áudio mantém transcrição e oferta sem acionar voz local',async t=>{
  const {page,errors}=await fixture(t,'quiz',{...long,videos:null,narrations:[null,
    {...narrations[1],src:'data:audio/mpeg;base64,AAAA'},
    {...narrations[2],src:'https://exemplo.invalid/voz.mp3'}]});
  await page.evaluate(()=>{
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices(){throw Error('Voz local inesperada')}}});
  });
  for(const i of [0,1,2]){
    await page.evaluate(i=>window.view.preview(i),i);
    await page.locator('.j-vsl [role=status]').waitFor();
    assert.equal(await page.locator('audio').count(),0);
    await page.locator('.j-play').click();
    assert.equal(await page.locator('.j-scene-text').textContent(),names[i]);
    await page.locator('.q-next').click();
    assert.equal(await page.locator('main').getAttribute('data-step'),'38');
  }
  assert.deepEqual(errors,[]);
});

test('Voz · VSL simples e HTML privado exibem o nome só na tela e trocam de cena pelo áudio',async t=>{
  const {page,out,errors}=await fixture(t,'vsl',simple);
  for(const p of [page,out]){
    await p.locator('.v-name').fill('João');
    await p.locator('.v-start').click();
    await p.locator('.v-option').nth(2).click();
    await p.locator('.v-next').click();
    await ready(p);
    assert.equal(await p.locator('.v-opening').textContent(),'Seu programa, João.');
    assert.equal(await p.locator('audio').getAttribute('src'),narrations[2].src);
    assert.ok(await p.locator('audio').evaluate(a=>a.paused&&a.controls));
    assert.ok(await fit(p));
    await p.locator('audio').evaluate(a=>{window.old=a;a.currentTime=1.3});
    await p.waitForFunction(()=>document.querySelector('.v-speaking')?.textContent==='Organize');
    await p.locator('audio').evaluate(a=>a.play());
    await running(p);
    await p.locator('.v-forward').click();
    await p.locator('.v-forward').click();
    await detached(p);
    await p.locator('.v-replay').click();
    await ready(p);
    assert.equal(await p.locator('.v-caption').textContent(),names[2]);
    assert.ok(await p.locator('audio').evaluate(a=>a.paused&&a.currentTime===0));
  }
  assert.deepEqual(errors,[]);
});
