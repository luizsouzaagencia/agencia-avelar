'use strict';

// Offline by default. --online EXPECTED_SHA1 runs on the canonical HTTPS deployment and
// enforces a two-chat request budget at the browser boundary. No other inference route can run.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {navigate,signOut}=require('../agencia-piloto/check-navigation.cjs');
let chromium;try {({chromium}=require('playwright'));}catch{
  ({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));
}
const args=process.argv.slice(2),online=args[0]==='--online';
assert.ok(args.length===0 || (online && args.length===2 && /^[0-9a-f]{40}$/.test(args[1])),'Use --online SHA1 para executar a prova na implantação autorizada.');
const base=online?'https://orbita-estudio.vercel.app':'http://127.0.0.1:43971';
const auth={id:crypto.randomUUID(),name:'QA Referência',email:'qa-arquivo-'+crypto.randomUUID()+'@example.com'};
const password=crypto.randomBytes(26).toString('base64url');
const title='Maré de Cedro '+crypto.randomBytes(4).toString('hex').toUpperCase();
const name='ficha-editorial.txt',body='Ficha editorial de teste.\nTítulo aprovado: '+title+'\nAcabamento da capa: papel azul.\n';
const first='Leia o TXT que anexei e aguarde. Responda apenas “Recebido” sem citar o conteúdo do arquivo. Ainda não faça nenhuma criação.';
const second='Qual é o título aprovado no arquivo que enviei? Responda só com o título exatamente como está escrito. Não crie uma peça.';
const canonical=s=>s.normalize('NFC').toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
async function run(){
 const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||(fs.existsSync(mac)?mac:undefined),headless:true});
 const blocked=[],calls=[],errors=[];
 let account=null,page,phase='cadastro';
 try {
   const ctx=await b.newContext({viewport:{width:1280,height:850},reducedMotion:'reduce'});
   await ctx.route('**/*',async route=>{
     const u=new URL(route.request().url()),endpoint=u.pathname;
     if(u.origin!==base){blocked.push('origem externa');return route.abort();}
     if(endpoint==='/api/chat'){
       if(route.request().method()!=='POST'||calls.length>=2){blocked.push('/api/chat excedente');return route.abort();}
       const req=route.request().postDataJSON();calls.push(req);
       if(online)return route.continue();
       const note=req.attachments.find(x=>x.name===name)?.text||'';
       const match=note.match(/^Título aprovado: ([^\n]+)$/m);
       return route.fulfill({json:{model:'gpt-6.2-astra',action:'reply',brief:'',draftId:'',answer:calls.length===1?'Recebido':match?.[1]||'Arquivo indisponível'}});
     }
     const safe=['/','/api/account','/api/account/register','/api/account/logout','/api/status','/favicon.ico'];
     if(endpoint.startsWith('/api/') && !safe.includes(endpoint)){blocked.push(endpoint);return route.abort();}
     if(online)return route.continue();
     if(endpoint==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8')});
     if(endpoint==='/api/account/register')account=auth;
     if(endpoint==='/api/account/logout')account=null;
     if(endpoint==='/api/status')return route.fulfill({json:{ready:true,provider:'openai',model:'gpt-6.2-astra',service:'orbita-local',authenticated:Boolean(account),accountRequired:true}});
     return route.fulfill({json:{account}});
   });
   page=await ctx.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
   const landing=await page.goto(base);assert.equal(landing.status(),200);
   if(online)assert.equal(crypto.createHash('sha1').update(await landing.body()).digest('hex'),args[1],'O HTML publicado não é o bundle autorizado');
   await page.locator('#account-switch').click();await page.locator('#account-name').fill(auth.name);
   await page.locator('#account-email').fill(auth.email);await page.locator('#account-password').fill(password);await page.locator('#account-submit').click();
   await page.locator('#orbita-shell').waitFor();
   assert.equal(await page.evaluate(()=>window.OrbitaAccount.current()?.email),auth.email);
   const status=await page.evaluate(async()=>(await(await fetch('/api/status',{cache:'no-store'})).json()));
   assert.equal(status.provider,'openai');assert.equal(status.ready,true);assert.equal(status.authenticated,true);
   async function speak(message,ordinal){
     await page.locator('#chat-input').fill(message);
     const [res]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/chat'&&r.request().method()==='POST',{timeout:150000}),page.locator('#send').click()]);
     assert.equal(res.status(),200,'HTTP do chat '+ordinal);
     const parsed=await res.json();assert.equal(parsed.action,'reply');
     assert.match(parsed.model,/^gpt-6\.2-astra(?:-\d{4}-\d{2}-\d{2})?$/);
     await page.waitForFunction(n=>document.querySelectorAll('#messages .message.assistant .bubble>p').length>=n,ordinal,{timeout:15000});
     const displayed=await page.locator('#messages .message.assistant .bubble>p').last().innerText();
     assert.equal(canonical(displayed),canonical(parsed.answer));
     return {model:parsed.model,answer:parsed.answer};
   }
   await navigate(page,'chat');
   await page.locator('#chat-files').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(body)});
   await page.locator('#attachment-status').filter({hasText:/pronto/i}).waitFor();
   phase='aguarde';const initial=await speak(first,1);
   assert.equal(calls[0].attachments.length,1);assert.equal(calls[0].attachments[0].text,body);
   const firstEcho=canonical(initial.answer).includes(canonical(title));
   phase='releitura após recarga';await page.reload();await navigate(page,'chat');
   assert.equal(await page.locator('#chat-attachments .attachment-chip').count(),0);
   const final=await speak(second,2);
   assert.equal(calls.length,2);
   const note=calls[1].attachments.find(x=>x.name===name);
   assert.equal(note?.text,body,'O segundo /api/chat deveria receber o conteúdo original do TXT');
   assert.ok(calls[1].history.some(x=>x.role==='user'&&x.content===first));
   assert.equal(firstEcho,false,'A resposta anterior repetiu o título e confundiria a verificação de memória');
   assert.ok(!calls[1].history.some(x=>canonical(x.content).includes(canonical(title))),'O título apareceu no histórico em vez de estar apenas no anexo');
   assert.equal(canonical(final.answer),canonical(title),'O segundo turno não reproduziu o título conhecido');
   assert.equal(await page.locator('#messages [data-draft]').count(),0);
   assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
   console.log('OK '+(online?'produção':'fixture')+' · '+status.provider+' / '+initial.model+' e '+final.model+' · TXT íntegro nos dois requests, título ausente do histórico, recarga sem reanexar, resposta exibida “'+final.answer.trim()+'”, zero entregas, apenas 2 chamadas de Chat.');
 }catch(error){throw Error(phase+' · '+error.message+' · '+calls.length+' POST(s) /api/chat; bloqueios='+JSON.stringify(blocked));}
 finally{
   try {if(page && await page.locator('#orbita-shell').isVisible()){await signOut(page);await page.locator('#account-form').waitFor();}} finally{await b.close();}
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
