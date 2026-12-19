'use strict';

// Run against an extracted Mac package. All accounts, cookies, PDFs/assets and database files
// created by this suite live under its own temporary directory.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout:wait} = require('node:timers/promises');
const {DatabaseSync} = require('node:sqlite');
let chromium;
try { ({chromium} = require('playwright')); }
catch { ({chromium} = require('playwright')); }

const host = '127.0.0.1';
const stateName = 'orbita-estudio-v1';
const dbName = 'orbita-arquivos-v1';
const input = id => '#account-'+id;
const A = {name:'Ana QA',email:'ana.qa@example.com',password:'Ceramica!Teste47Az'};
const B = {name:'Bruno QA',email:'bruno.qa@example.com',password:'Oficina!Linho62Qr'};
const legacyText = 'Briefing anterior ao cadastro';
const legacyFile = {id:'qa-legado-001',name:'direcao-legada.txt',type:'text',mime:'text/plain',text:'Slogan: Criado no ateliê.',size:27};
const legacyState = {
  brand:{name:'Ateliê do Legado',tagline:'Vasos de cerâmica.',tone:'Editorial',color:'#d6ae80',platform:'',url:'',handle:'@atelie'},
  products:[{id:'argila',name:'Vaso Argila',collection:'Mesa',price:98,stock:3}],
  imported:true,importedAt:1700000000000,runs:[],drafts:[],
  messages:[{who:'user',body:legacyText,files:[{id:legacyFile.id,name:legacyFile.name,type:'text',mime:'text/plain',size:legacyFile.size}]}],
};
const passed = [];
function ok(description) { passed.push(description); console.log('OK — '+description); }

async function freePort() {
  const netServer=net.createServer().listen(0,host);
  await once(netServer,'listening');const {port}=netServer.address();
  await new Promise(resolve=>netServer.close(resolve));return port;
}
async function startServer(folder,data,base) {
  const child=spawn(process.execPath,['local-server.cjs'],{cwd:folder,env:{...process.env,ORBITA_DATA_DIR:data},stdio:['ignore','pipe','pipe']});
  let output=''; for (const stream of [child.stdout,child.stderr]) stream.on('data',chunk=>{output=(output+chunk).slice(-1800);});
  try {
    for(let i=0;i<100;i++) {
      if(child.exitCode!==null || child.signalCode) throw new Error('O serviço de teste terminou antes de ficar pronto. '+output);
      try {
        const r=await fetch(base+'/api/account',{signal:AbortSignal.timeout(800)});
        if(r.status===200 && Object.hasOwn(await r.json(),'account'))return child;
        if(r.status===404)throw new Error('Pacote sem API de contas. Reconstrua o pacote Mac antes de executar esta suíte.');
      } catch(e) { if (e.message.includes('Pacote sem API'))throw e; }
      await wait(50);
    }
    throw new Error('O serviço não ficou pronto. '+output);
  } catch(e) {await stopServer(child);throw e;}
}
async function stopServer(child) {
  if (!child || child.exitCode!==null || child.signalCode) return;
  const closed=once(child,'exit');child.kill('SIGTERM');
  const timer=setTimeout(()=>child.kill('SIGKILL'),4000);
  try {await closed;} finally {clearTimeout(timer);}
}
async function launchProfile(dir,base,issues) {
  const browser=await chromium.launchPersistentContext(dir,{
    executablePath:process.env.ORBITA_TEST_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless:true,viewport:{width:1260,height:840},
  });
  browser.setDefaultTimeout(10000);
  browser.on('page',p=>p.on('pageerror',e=>issues.push(e.message)));
  for(const p of browser.pages())p.on('pageerror',e=>issues.push(e.message));
  await browser.route('**/api/status',r=>r.fulfill({json:{service:'orbita-local',ready:true,model:'teste'}}));
  for(const api of ['compose','design','research']) await browser.route('**/api/'+api,r=>{
    issues.push('A consulta ao catálogo tentou acionar '+api+'.');
    return r.fulfill({status:503,json:{error:'Inteligência externa desativada no teste de contas.'}});
  });
  const page=browser.pages()[0] || await browser.newPage();await page.goto(base);
  return {browser,page};
}
async function seedLegacy(p) {
  await p.evaluate(async({old,db,metadata,stateName})=>{
    localStorage.setItem(stateName,JSON.stringify(old));
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open(db,1);req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'});
      req.onsuccess=()=>{const d=req.result,tx=d.transaction('files','readwrite');tx.objectStore('files').put(metadata);
        tx.oncomplete=()=>{d.close();resolve()};tx.onabort=tx.onerror=()=>reject(tx.error);};
      req.onerror=()=>reject(req.error);
    });
  },{old:legacyState,db:dbName,metadata:legacyFile,stateName});
  await p.reload();
}
const active = async p => (await (await p.request.get(new URL('/api/account',p.url()).href)).json()).account;
const stored = (p,id) => p.evaluate(key=>JSON.parse(localStorage.getItem(key)),stateName+':'+id);
async function asset(p,id) {
  const account=await active(p);
  assert(account?.id);
  return p.evaluate(async({db,id})=>{
    if(!(await indexedDB.databases()).some(d=>d.name===db))return null;
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(db);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{const store=req.result;const read=store.transaction('files').objectStore('files').get(id);
        read.onsuccess=()=>{store.close();resolve(read.result?.text ?? null);};
        read.onerror=()=>{store.close();reject(read.error);};
      };
    });
  },{db:dbName+':'+account.id,id});
}
async function gate(p) {
  await p.locator('#account-screen').waitFor({state:'visible'});
  await p.locator('#orbita-shell').waitFor({state:'hidden'});
}
async function shell(p,user) {
  await p.bringToFront();
  await p.locator('#orbita-shell').waitFor({state:'visible'});
  await p.waitForFunction(name=>document.querySelector('#account-badge')?.textContent.includes(name),user.name);
  await p.locator('#account-screen').waitFor({state:'hidden'});
}
async function authMode(p,register) {
  await p.bringToFront();await gate(p);
  if(await p.locator(input('name')).isVisible()!==register)await p.locator(input('switch')).click();
  await p.locator(input('name')).waitFor({state:register?'visible':'hidden'});
}
async function form(p,register,user) {
  await authMode(p,register);
  if(register)await p.locator(input('name')).fill(user.name);
  await p.locator(input('email')).fill(user.email);
  await p.locator(input('password')).fill(user.password);
}
async function submit(p,register,user,success=true) {
  await form(p,register,user);
  const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/account/'+(register?'register':'login') && r.request().method()==='POST');
  await p.locator(input('password')).press('Enter');const r=await response;
  if(success) {
    assert(r.ok(),'Cadastro/login foi recusado: '+r.status());await shell(p,user);
    const account=await active(p);assert(account?.id);assert.equal(account.email,user.email);return account.id;
  }
  assert(r.status()>=400,'Credenciais inválidas foram aceitas.');await gate(p);assert.equal(await active(p),null);
  await p.waitForFunction(()=>Boolean(document.querySelector('#account-message')?.textContent.trim() || document.querySelector('[id$="-error"]:not([hidden])')?.textContent.trim()));
}
async function logout(p) {
  await p.bringToFront();const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/account/logout' && r.request().method()==='POST');
  await p.locator('#account-logout').click();assert((await response).ok());await gate(p);assert.equal(await active(p),null);
}
async function inquiry(p,id,marker) {
  await p.locator('nav [data-view="chat"]').click();
  await p.locator('#chat-files').setInputFiles({name:marker+'.txt',mimeType:'text/plain',buffer:Buffer.from('Texto particular '+marker)});
  await p.locator('#chat-attachments .attachment-chip').first().waitFor();
  const query='Quais produtos estão disponíveis no catálogo? Pedido '+marker+'.';
  await p.locator('#chat-input').fill(query);
  await p.getByText('1 arquivo pronto para envio.').waitFor();
  await p.locator('#send:not(:disabled)').waitFor();
  await p.locator('#chat-input').press('Enter');
  await p.waitForFunction(({key,query})=>{const s=JSON.parse(localStorage.getItem(key));return s?.messages.some(m=>m.body===query) && s.messages.at(-1)?.who==='assistant' && !s.pendingRuns?.length;},{key:stateName+':'+id,query});
  assert((await p.locator('#messages').innerText()).includes(marker));
  const s=await stored(p,id);const file=s.messages.find(m=>m.body===query).files[0];
  assert.equal(await asset(p,file.id),'Texto particular '+marker);return file.id;
}

(async()=>{
  const bundle=path.resolve(process.argv[2] || path.join(__dirname,'../../outputs/Orbita-Mac'));
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-contas-e2e-'));
  const stage=path.join(temp,'Orbita-Mac'),data=path.join(temp,'contas'),profile=path.join(temp,'chrome');
  let server,browser,other;
  const issues=[];
  try {
    await fs.cp(bundle,stage,{recursive:true});await fs.mkdir(data,{recursive:true});
    const port=await freePort(),base='http://'+host+':'+port;
    const serverPath=path.join(stage,'local-server.cjs'),source=await fs.readFile(serverPath,'utf8');
    assert.match(source,/const PORT\s*=\s*43817\s*;/,'A porta da cópia de teste precisa ser isolada.');
    await fs.writeFile(serverPath,source.replace(/const PORT\s*=\s*43817\s*;/,'const PORT = '+port+';'));
    server=await startServer(stage,data,base);
    let first=await launchProfile(profile,base,issues);browser=first.browser;let p=first.page;
    await gate(p);await seedLegacy(p);await gate(p);
    const second=await browser.newPage();await second.goto(base);await gate(second);
    await form(p,true,{name:'QA',email:'endereco-invalido',password:'1'});await p.locator(input('submit')).click();
    await gate(p);assert.equal(await active(p),null);ok('cadastro inválido não inicia sessão');
    const aId=await submit(p,true,A);await shell(second,A);
    const cookies=await browser.cookies(base);const session=cookies.find(c=>c.httpOnly);
    assert(session,'Cookie de sessão deveria ser HttpOnly.');assert(!((await p.evaluate(()=>document.cookie)).split('; ').some(c=>c.startsWith(session.name+'='))));
    assert(['Lax','Strict'].includes(session.sameSite));ok('cadastro pelo teclado, cookie HttpOnly e entrada propagada para outra aba');
    await p.bringToFront();await p.locator('#legacy-copy').waitFor();
    assert(!(await stored(p,aId))?.messages.some(m=>m.body===legacyText),'Histórico legado apareceu antes da escolha.');
    await p.locator('#legacy-copy').click();
    await p.waitForFunction(({k,v})=>JSON.parse(localStorage.getItem(k))?.messages.some(m=>m.body===v),{k:stateName+':'+aId,v:legacyText});
    assert.equal(await asset(p,legacyFile.id),legacyFile.text);
    const old=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),stateName);assert.deepEqual(old,legacyState);
    await p.reload();await shell(p,A);assert.equal(await p.locator('#legacy-copy').isVisible(),false);
    assert.equal((await stored(p,aId)).messages.filter(m=>m.body===legacyText).length,1);
    ok('importação antiga requer escolha, copia histórico e anexo uma vez e conserva o original');
    const fileA=await inquiry(p,aId,'pedido-ana');await logout(p);await second.bringToFront();await gate(second);
    await submit(p,true,A,false);await submit(p,false,{...A,password:'SenhaIncorreta.123'},false);ok('saída em duas abas, cadastro duplicado e senha errada');
    const bId=await submit(p,true,B);assert.notEqual(aId,bId);await shell(second,B);
    assert.equal(await p.locator('#legacy-copy').isVisible(),false,'O legado já importado foi oferecido a outra conta.');
    assert.equal(await asset(p,fileA),null);assert.equal(await asset(p,legacyFile.id),null);
    const fileB=await inquiry(p,bId,'pedido-bruno');assert(!(await p.locator('#messages').innerText()).includes('pedido-ana'));assert(!(await p.locator('#messages').innerText()).includes(legacyText));
    const databases=await p.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name));
    assert(databases.includes(dbName+':'+aId) && databases.includes(dbName+':'+bId));
    ok('históricos e anexos A/B segregados também no armazenamento de arquivos');
    const oldSession=await browser.cookies(base);const keep=oldSession.find(c=>c.name===session.name).expires>Date.now()/1000;
    await browser.close();browser=null;await stopServer(server);server=null;
    server=await startServer(stage,data,base);first=await launchProfile(profile,base,issues);browser=first.browser;p=first.page;
    if(keep)await shell(p,B);else await submit(p,false,B);
    assert.equal((await active(p)).id,bId);assert.equal(await asset(p,fileB),'Texto particular pedido-bruno');
    await p.locator('nav [data-view="chat"]').click();assert((await p.locator('#messages').innerText()).includes('pedido-bruno'));
    ok('reinício do servidor e reabertura do browser conservam cadastro, histórico e anexo');
    const db=new DatabaseSync(path.join(data,'accounts.sqlite3'));
    try {assert(db.prepare('UPDATE sessions SET expires_at = 0 WHERE account_id = ?').run(bId).changes>0);} finally {db.close();}
    const compose=await browser.request.post(base+'/api/compose',{headers:{Origin:base},data:{}});assert.equal(compose.status(),401);
    await p.reload();await gate(p);assert.equal(await active(p),null);await submit(p,false,A);
    assert.equal(await asset(p,fileA),'Texto particular pedido-ana');assert.equal(await asset(p,fileB),null);
    await p.locator('nav [data-view="chat"]').click();assert((await p.locator('#messages').innerText()).includes('pedido-ana'));assert(!(await p.locator('#messages').innerText()).includes('pedido-bruno'));
    ok('sessão expirada no servidor recusa operação e login posterior recupera só os dados da conta');
    const extra=await launchProfile(path.join(temp,'outro-chrome'),base,issues);other=extra.browser;const q=extra.page;
    await seedLegacy(q);await submit(q,false,B);await q.locator('#legacy-dismiss').click();await q.reload();await shell(q,B);
    assert(!(await stored(q,bId))?.messages.some(m=>m.body===legacyText));assert.equal(await asset(q,legacyFile.id),null);
    assert.deepEqual(await q.evaluate(k=>JSON.parse(localStorage.getItem(k)),stateName),legacyState);
    assert.equal((await active(p)).id,aId);await logout(q);assert.equal((await active(p)).id,aId);
    ok('adiamento de importação não copia dados e uma sessão independente não encerra outra conta');
    assert.deepEqual(issues,[]);console.log(passed.length+' grupos de cenários aprovados.');
  } finally {
    try {await other?.close();} finally {try {await browser?.close();} finally {await stopServer(server);await fs.rm(temp,{recursive:true,force:true});}}
  }
})().catch(e=>{console.error(e.stack || e.message);process.exitCode=1;});
