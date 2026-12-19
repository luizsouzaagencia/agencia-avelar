'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {chromium}=process.platform==='win32'?require('./check-windows-browser.cjs'):require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const targets=process.env.ORBITA_TEST_HTML?[process.env.ORBITA_TEST_HTML]:['../orbita-vercel/public/index.html','../../../01 Aplicativo/Orbita-Mac/index.html'].map(p=>path.resolve(__dirname,p));
for(const file of targets)test('Entrega do escritório pelo pacote · '+path.basename(path.dirname(file)),async t=>{
 const html=fs.readFileSync(file,'utf8');
 const browser=await chromium.launch({executablePath:process.platform==='win32'?require('./check-windows-browser.cjs').chrome:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({contentType:'text/html; charset=utf-8',body:'<div id="view-chat"><div id="chat-layout"></div></div><div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div><div id="view-minerador"></div>'}):route.abort());
 await page.goto('https://orbita.test/');
 const scripts=Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),m=>m[1]);
 for(const marker of ['window.OrbitaMiningQuery=','window.OrbitaOffers=','window.OrbitaDesk={mount}']){
   const content=scripts.find(s=>s.includes(marker));assert.ok(content,marker);
   await page.addScriptTag({content});
 }
 const orders=await page.evaluate(async()=>{
    const orders=[];
    window.OrbitaMac={create:()=>({})};
    window.AgencyFiles={mount:()=>({setDisabled(){},clear(){},snapshot:()=>[],busy:()=>false})};
    window.OrbitaWeb={remembered:()=>true,paired:()=>true,restore:async()=>{},desk:async(id,op,b)=>{
       if(op==='status')return Response.json({ready:true,agents:['Pesquisa de produto','Copy','Design','Quiz'],models:[{id:'test',efforts:['high']}],metaLibrary:true});
       if(op==='offers')return Response.json({rows:[],offset:0,counts:{todos:0}});
       if(op==='send'){
         orders.push(b);
         const agent=b.agent==='Automático'?'Mestre':b.agent,at=Date.now();
         return Response.json({...b,at,state:'done',tasks:[{agent,state:'done',images:[]}],events:[{agent:'Mestre',label:'Enviou para '+agent,detail:'privado',at}]});
       }
       return Response.json({chats:[],feedback:[]});
    }};
    const desk=OrbitaDesk.mount({account:{id:'test'},context:()=>({products:[{name:'Produto',photo:'privado'}]}),activity(){},switchView(){}});
    await desk.offers.show();
    for(let i=0;i<50&&!document.querySelector('#m-choice-2')?.value;i++)await new Promise(resolve=>setTimeout(resolve,10));
    if(!document.querySelector('#m-choice-2')?.value)throw Error(document.querySelector('.m-feedback span:last-child').textContent||'Sem modelo');
    const room=crypto.randomUUID(),prior={state:'done',chat:room,tasks:[{miningSearch:{openLibrary:true}},{kind:'miningReview'}]};
    let count=0;
    for(const [text,search] of [['Crie uma página de vendas de jardinagem',null],['Mais três.',prior],['Mais três.',{...prior,chat:crypto.randomUUID()}],['Minere anúncios sem usar a internet',null]]){
       const id=await desk.deliver(room,text,()=>count++,search);
       if(orders.at(-1).id!==id)throw Error('Pedido errado');
    }
    const pairs=[],progress=[];
    for(const [role,text] of [['Automático','Crie uma página completa do kit'],['Copy','Escreva a legenda'],['Design','Desenhe uma capa'],['Quiz','Crie um quiz para o projeto'],['Pesquisa de produto','Minere anúncios de jardinagem no Brasil']]){
      desk.prepare(text,role);
      const offset=orders.length;
      document.querySelector('.m-box [data-act=send]').click();
      for(let i=0;i<50&&document.querySelector('.m-box textarea').readOnly;i++)await new Promise(resolve=>setTimeout(resolve,10));
      await desk.deliver(room,text,()=>count++,null,e=>progress.push(e),role);
      pairs.push(orders.slice(offset));
    }
    return {orders,count,pairs,progress};
 });
 assert.equal(orders.count,9);
 for(const pair of orders.pairs){
    assert.equal(pair.length,2);
    const [{id:idChat,chat,...typed},{id:idVoice,chat:meeting,...spoken}]=pair;
    assert.notEqual(idChat,idVoice);
    assert.notEqual(chat,meeting);
    assert.deepEqual(typed,spoken);
 }
 assert.deepEqual(orders.progress.map(e=>e.assigned),['Copy','Design','Quiz','Pesquisa de produto']);
 assert.ok(orders.progress.every(e=>!('detail' in e)));
 assert.equal(orders.orders.length,14);
 assert.deepEqual(orders.orders.slice(0,4).map(x=>x.openLibrary),[false,true,false,false]);
 assert.ok(orders.orders.every(x=>!x.officeRound&&!x.liveVoice&&!('photo' in x.context.products[0])));
 assert.equal(new Set(orders.orders.map(x=>x.id)).size,14);
});
