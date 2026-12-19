'use strict';
// Two real Chrome tabs, a disposable profile, no account, audio device or network calls.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:wait}=require('node:timers/promises');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let chromium;
try{({chromium}=(process.platform==='win32'?require('./check-windows-browser.cjs'):require('playwright')))}catch{
  ({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));
}

function isolate(){
  const probe=window.probe={opened:0,closed:0,played:[],orders:[],changes:[]};
  document.addEventListener('visibilitychange',()=>probe.changes.push(document.visibilityState));
  window.OrbitaAccount={start({onEnter}){document.querySelector('#orbita-shell').hidden=false;onEnter({device:true,id:'qa-background'})}};
  window.OrbitaIntegrations=()=>({});
  window.AudioContext=class {
    async resume(){this.state='running'}
    async close(){this.state='closed'}
    async decodeAudioData(){return {duration:.05}}
    createAnalyser(){return {connect(){},getFloatTimeDomainData(){}}}
    createBufferSource(){
      return {connect(){},stop(){this.onended?.()},start(){
        probe.played.push([probe.clip,document.visibilityState]);queueMicrotask(()=>this.onended());
      }};
    }
  };
  window.OrbitaDitado={
    supported:()=>true,async start({onLevel,signal}){
      const id=++probe.opened;let closed=false;
      const cancel=()=>{if(!closed){closed=true;probe.closed++}};
      signal.addEventListener('abort',cancel,{once:true});
      probe.speak=words=>{
        if(closed||signal.aborted)throw Error('A captura foi encerrada');
        probe.words=words;
        let now=performance.now();
        // Feed one turn of speech without waiting for throttled background timers.
        performance.now=()=>now;
        try{
          for(let i=0;i<32;i++){now+=43;onLevel(i<15?.54:.01)}
        }finally{delete performance.now}
        return id;
      };
      return {cancel,reset(){},snapshot(){return 'PCM'}};
    }
  };
  window.OrbitaDesk={mount(){return {
    start(){},openTask(room,id){probe.openTask={room,id}},
    async speech(op,body){
      if(op==='dictate')return {text:probe.words};
      if(!body.text)return {voices:[]};
      probe.clip=body.text;
      return {src:'data:audio/mpeg;base64,Ag==',name:'Amostra'};
    },
    async round(room,role,question){
      probe.talks ||= [];
      probe.talks.push({room,role,question});
      return 'Resposta direta de '+role+'.';
    },
    async deliver(room,words,done,previous,progress,role,files=[]){
      if(words==='falha de rede')throw Error('Conexão perdida.');
      const id=crypto.randomUUID();
      probe.orders.push({room,words,id,role,files:files.map(f=>f.name),hidden:document.hidden});
      probe.finish=text=>done({state:'done',tasks:[{agent:'Copy',text,state:'done'}]});
      return id;
    }
  }}};
}

test('Reunião continua no Chrome em segundo plano, no chat e na equipe até Encerrar',{timeout:process.platform==='win32'?180000:25000},async t=>{
  // Playwright normally forces every tab to remain visible. Attach without those overrides.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-background-'));
  const chrome=spawn(process.platform==='win32'?require('./check-windows-browser.cjs').chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ['--headless','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
  let browser;
  t.after(async()=>{
    await browser?.close();
    if(chrome.exitCode===null&&chrome.signalCode===null){
      const done=once(chrome,'exit');chrome.kill();await done;
    }
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  });
  const file=path.join(dir,'DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(file);i++)await wait(50);
  const [port,route]=fs.readFileSync(file,'utf8').trim().split('\n');
  browser=await chromium.connectOverCDP('ws://127.0.0.1:'+port+route,{noDefaults:true});
  const [ctx]=browser.contexts(),[page]=ctx.pages();
  const html=fs.readFileSync(process.env.ORBITA_TEST_HTML||path.join(__dirname,'../orbita-vercel/public/index.html'),'utf8');
  const fixture=html.replace('window.OrbitaAccount.start({',()=> '('+isolate.toString()+')();\nwindow.OrbitaAccount.start({');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>r.request().url()==='https://orbita.test/'?
    r.fulfill({contentType:'text/html; charset=utf-8',body:fixture}):r.abort());
  page.setDefaultTimeout(process.platform==='win32'?25000:4000);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('https://orbita.test/');
  await page.locator('nav [data-view=office]').click();
  assert.deepEqual(errors,[]);
  const cdp=await ctx.newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  // Chromium on Windows may open window.open in a separate visible window.
  const [other]=process.platform==='win32'?[await ctx.newPage()]:await Promise.all([ctx.waitForEvent('page'),page.evaluate(()=>{window.open('about:blank','_blank')})]);
  await page.bringToFront();
  await page.locator('[data-o=quickcall]').click();
  await page.waitForFunction(()=>document.querySelector('.ocall output').textContent.includes('Ouvindo'));
  const speak=words=>page.evaluate(words=>probe.speak(words),words);
  const finish=text=>page.evaluate(text=>probe.finish(text),text);
  assert.equal(await speak('Copy, crie uma chamada para a cafeteria'),1);
  await page.waitForFunction(()=>probe.orders.length===1);
  await other.bringToFront();
  // Distinct Chrome windows stay visible together. Minimize only the disposable test window.
  let minimized;
  if(process.platform==='win32'&&!await page.evaluate(()=>document.hidden)){
    const {windowId}=await cdp.send('Browser.getWindowForTarget');
    const otherSession=await ctx.newCDPSession(other);
    if((await otherSession.send('Browser.getWindowForTarget')).windowId!==windowId){
      await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'minimized'}});
      minimized=windowId;
    }
  }
  await page.waitForFunction(()=>document.hidden,null,{polling:70});
  await finish('Primeira chamada.');
  await page.waitForFunction(()=>probe.played.length===1,null,{polling:70});
  assert.equal(await speak('Copy, escreva outra frase'),1);
  await page.waitForFunction(()=>probe.orders.length===2,null,{polling:70});
  await finish('Segunda chamada.');
  await page.waitForFunction(()=>probe.played.length===2,null,{polling:70});
  if(minimized!==undefined)await cdp.send('Browser.setWindowBounds',{windowId:minimized,bounds:{windowState:'normal'}});
  await page.bringToFront();
  await page.waitForFunction(()=>!document.hidden);
  const snapshot=await page.evaluate(()=>({played:probe.played,changes:probe.changes,orders:probe.orders}));
  assert.deepEqual(snapshot.changes.slice(-2),['hidden','visible']);
  assert.deepEqual(snapshot.played,[['Primeira chamada.','hidden'],['Segunda chamada.','hidden']]);
  assert.deepEqual(snapshot.orders.map(o=>o.hidden),[false,true]);
  const dock=page.locator('#orbita-call-dock');
  await page.keyboard.press('Escape');
  await dock.locator('[data-call=return]').click();
  await page.locator('.otabs [data-o=team]').click();
  await dock.locator('[data-call=return]').click();
  await page.locator('[data-o=delivery]').click();
  assert.equal(await page.evaluate(()=>document.body.dataset.currentView),'chat');
  const {room,id}=snapshot.orders[1];
  assert.deepEqual(await page.evaluate(()=>probe.openTask),{room,id});
  assert.equal(await speak('Copy, mais uma chamada para café'),1);
  await page.waitForFunction(()=>probe.orders.length===3);
  await finish('Terceira chamada.');
  await page.waitForFunction(()=>probe.played.length===3);
  assert.deepEqual(await page.evaluate(()=>probe.orders.map(o=>o.room)),[room,room,room]);
  assert.equal(await page.evaluate(()=>probe.closed),0);
  await dock.locator('[data-call=return]').click();
  const chat=page.locator('.otabs [data-o=roomchat]');
  await chat.click();
  const input=page.locator('.orc-input');
  const send=page.locator('[data-room-chat=send]');
  const preview=page.locator('.orc-files img');
  await input.fill('Bom dia, Mestre!');
  await send.click();
  await page.locator('.orc-log').getByText('Bom dia! Como posso ajudar?').waitFor();
  assert.equal(await page.evaluate(()=>probe.orders.length),3);
  await page.waitForFunction(()=>probe.played.length===4);
  await input.fill('Quero conversar com Design');
  await send.click();
  await page.locator('.orc-log').getByText('Resposta direta de Design.').waitFor();
  await page.waitForFunction(()=>probe.played.length===5);
  const talks=await page.evaluate(()=>probe.talks);
  assert.equal(talks.length,1);
  assert.equal(talks[0].room,room);
  assert.equal(talks[0].role,'Design');
  assert.equal(await page.evaluate(()=>probe.orders.length),3);

  // A delivery can finish while the user is typing to another agent.
  await input.fill('Crie uma página de vendas de jardinagem');
  await send.click();
  await page.waitForFunction(()=>probe.orders.length===4);
  await input.fill('E por que você escolheria essa opção?');
  await send.click();
  await page.waitForFunction(()=>probe.talks?.length===2);
  await page.waitForFunction(()=>probe.played.length===6);
  const lastTalk=await page.evaluate(()=>probe.talks.at(-1));
  assert.equal(lastTalk.role,'Design');
  assert.match(lastTalk.question,/Resposta direta de Design/);
  await finish('Página concluída no Mac.');
  await page.locator('.orc-log').getByText('Copy · Página concluída no Mac.').waitFor();
  assert.equal(await page.evaluate(()=>probe.played.length),6);
  
  await input.fill('falha de rede');
  await input.evaluate(async area=>{
    const canvas=document.createElement('canvas');
    canvas.width=200;canvas.height=200;
    const blob=await new Promise(r=>canvas.toBlob(r));
    const data=new DataTransfer();
    data.items.add(new File([blob],'teste.png',{type:blob.type}));
    area.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}));
  });
  await preview.waitFor();
  await send.click();
  await page.locator('.orc-feedback[data-error=true]').waitFor();
  assert.equal(await input.inputValue(),'falha de rede');
  await input.fill('Leia a imagem');
  await page.locator('.otabs [data-o=meet]').click();
  await preview.waitFor();
  assert.equal(await input.inputValue(),'Leia a imagem');
  assert(!/reunião continua|microfone contínuo/i.test(await page.locator('.orc-files').innerText()));
  assert.equal(await page.locator('.orc-files').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  await chat.click();
  await page.setViewportSize({width:390,height:844});
  await preview.waitFor();
  if(process.env.ORBITA_QA_SHOTS)await page.screenshot({path:path.join(process.env.ORBITA_QA_SHOTS,'escritorio-chat-mobile.png')});
  assert(await send.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().bottom<=innerHeight));
  await input.press('Enter');
  await page.waitForFunction(()=>probe.orders.length===5);
  const sent=await page.evaluate(()=>probe.orders.at(-1));
  assert.equal(sent.room,room);
  assert.deepEqual(sent.files,['teste.png']);
  assert.equal(sent.role,'Automático');
  await finish('A imagem chegou.');
  await page.waitForFunction(()=>probe.played.length===7);
  assert.equal(await page.locator('.orc-line').filter({hasText:'A imagem chegou.'}).count(),1);
  assert.equal(await input.inputValue(),'');
  assert.equal(await preview.count(),0);
  assert.equal(await page.evaluate(()=>probe.closed),0);

  await dock.locator('[data-call=leave]').click();
  await dock.waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>[probe.opened,probe.closed]),[1,1]);
  // A standalone chat doesn't activate the microphone. A later voice join
  // uses that conversation, even when the first message had only a file.
  await page.setViewportSize({width:1440,height:900});
  await page.locator('[data-o=new-room]').click();
  assert.equal(await page.locator('.orc-line').count(),0);
  await page.locator('.orc input[type=file]').setInputFiles({name:'arquivo.txt',mimeType:'text/plain',buffer:Buffer.from('Teste')});
  await send.click();
  await page.waitForFunction(()=>probe.orders.length===6);
  const own=await page.evaluate(()=>probe.orders.at(-1));
  assert.notEqual(own.room,room);
  assert.equal(own.words,'');
  assert.deepEqual(own.files,['arquivo.txt']);
  await finish('Arquivo recebido.');
  await page.locator('.orc-log').getByText('Arquivo recebido.').waitFor();
  assert.deepEqual(await page.evaluate(()=>[probe.opened,probe.played.length]),[1,7]);
  await page.locator('[data-o=quickcall]').click();
  await page.waitForFunction(()=>document.querySelector('.ocall output').textContent.includes('Ouvindo'));
  assert.equal(await speak('Copy, crie uma chamada para a loja'),2);
  await page.waitForFunction(()=>probe.orders.length===7);
  assert.equal(await page.evaluate(()=>probe.orders.at(-1).room),own.room);
  await page.locator('.ocall [data-o=leave]').click();
  await finish('Resposta atrasada.');
  assert.deepEqual(await page.evaluate(()=>[probe.opened,probe.closed,probe.played.length]),[2,2,7]);
  assert.deepEqual(errors,[]);
});
