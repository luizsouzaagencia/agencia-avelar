'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {randomUUID, webcrypto:{subtle}} = require('node:crypto');
const {once} = require('node:events');
const http = require('node:http');
const {companion} = require('./codex-web.cjs');
const web = 'https://orbita-estudio.vercel.app';

async function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'orbita-web-test-'));
  const salesDirectory=path.join(directory,"test-store");
  const calls = [];
  let now = Date.now(), app, port, origin;
  const createBridge = ({cwd}) => {
    assert.ok(cwd.startsWith(path.join(directory, 'conversas', 'codex') + path.sep));
    return {
      status: async () => ({ready:true, models:[{id:'mock', efforts:['ultra']}]}),
      async run(input) {
        calls.push(input);
        const threadId = randomUUID();
        input.onEvent({type:'thread', threadId});
        const text=input.prompt.includes('HTML completo com CSS responsivo')
          ? '<!doctype html><html><body><section id="oferta">E-book</section></body></html>'
          : 'Linho para os dias de sol.';
        return {threadId, model:'mock', effort:'ultra', text};
      },
      close() {}
    };
  };
  async function restart() {
    if (app) await app.close();
    app = companion({directory, salesDirectory, createBridge, now:()=>now});
    app.server.listen(0, '127.0.0.1');
    await once(app.server, 'listening');
    port = app.server.address().port;
    origin = 'http://127.0.0.1:' + port;
  }
  t.after(async () => {
    await app?.close();
    fs.rmSync(directory, {recursive:true, force:true});
  });
  await restart();

  const request = (url, method='GET', headers={}, data) => new Promise((resolve, reject) => {
    const req = http.request({hostname:'127.0.0.1', port, path:url, method, headers, agent:false}, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', part => text+=part);
      res.once('end', () => resolve({status:res.statusCode, headers:res.headers, text,
        data:res.headers['content-type']?.startsWith('application/json') ? JSON.parse(text) : null}));
    });
    req.on('error', reject);
    req.end(data);
  });
  const post = (url, data, extra={}) => request(url, 'POST', {origin:web, 'content-type':'application/json', ...extra}, JSON.stringify(data));
  const challenge = async () => {
    const page = await request('/conectar');
    assert.equal(page.status, 200);
    assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(page.headers['access-control-allow-origin'], undefined);
    assert.doesNotMatch(page.text, /orbita:pair/);
    return page.text.match(/name="challenge" value="([\w-]{43})"/)[1];
  };
  const confirm = (nonce, extra={}, remember=false, voice=false) => request('/confirmar', 'POST', {
    'content-type':'application/x-www-form-urlencoded', origin, 'sec-fetch-site':'same-origin',
    'sec-fetch-mode':'navigate', 'sec-fetch-dest':'document', 'sec-fetch-user':'?1', ...extra
  }, 'challenge='+nonce+(remember ? '&remember=1' : '')+(voice ? '&voice=1' : ''));
  async function getCode(remember=false, voice=false) {
    const result = await confirm(await challenge(), {}, remember, voice);
    assert.equal(result.status, 200);
    assert.equal(result.headers['access-control-allow-origin'], undefined);
    assert.ok(result.text.includes("}, '"+web+"')"));
    return result.text.match(/orbita:pair',code:'([\w-]{43})'/)[1];
  }
  async function pair(id=null){
    const result = await post('/pair', {code:await getCode(), accountId:id});
    assert.equal(result.status, 200);
    const {token, account} = result.data;
    assert.equal(account.device, true);
    assert.match(token, /^[\w-]{43}$/);
    const headers = {authorization:'Bearer '+token, 'x-orbita-account':account.id};
    return {headers, account, op:(name, data={}) => post('/api/desk/'+name, data, headers)};
  }
  return {directory, salesDirectory, request, post, getCode, challenge, confirm, pair, restart, calls, advance:ms=>{now+=ms;}};
}

test('CORS exclusivo, preflight PNA, Host, e consentimento sem CORS', async t => {
  const f = await fixture(t);
  const health = await f.request('/health', 'GET', {origin:web});
  assert.deepEqual(health.data, {service:'orbita-codex-web'});
  assert.equal(health.headers['access-control-allow-origin'], web);
  assert.equal(health.headers['access-control-allow-credentials'], undefined);
  assert.equal(health.headers['set-cookie'], undefined);
  const preflight = await f.request('/api/desk/status','OPTIONS',{origin:web,'access-control-request-private-network':'true'});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers['access-control-allow-private-network'],'true');
  for (const [url,method,headers] of [
    ['/health','GET',{origin:web,host:'localhost:43818'}],
    ['/health','GET',{origin:web+'.invalid'}],
    ['/pair','OPTIONS',{origin:'null'}],
    ['/pair','POST',{}],
    ['/conectar','OPTIONS',{origin:web}],
    ['/conectar','GET',{origin:web,'sec-fetch-mode':'cors'}],
    ['/conectar','GET',{'sec-fetch-dest':'iframe'}]
  ]){
    const result = await f.request(url,method,headers);
    assert.equal(result.status,403);
    assert.equal(result.headers['access-control-allow-origin'],undefined);
  }
  const challenge = await f.challenge();
  for (const change of [{origin:web}, {'sec-fetch-user':'?0'}, {'sec-fetch-mode':'cors'}])
    assert.equal((await f.confirm(challenge,change)).status,403);
  assert.equal((await f.confirm(challenge)).status,200);
  assert.equal((await f.confirm(challenge)).status,403);
});

test('código único de 90s, UUID, expiração de 12h, saída e titular estável', async t => {
  const f = await fixture(t);
  const code = await f.getCode(), data = {code, accountId:null};
  f.advance(90000);
  assert.equal((await f.post('/pair',data)).status,403);
  data.code = await f.getCode();
  for (const accountId of [undefined,'../',[],0]) assert.equal((await f.post('/pair',{...data,accountId})).status,400);
  assert.equal((await f.post('/pair',data)).status,200);
  assert.equal((await f.post('/pair',data)).status,403);
  const user = await f.pair();
  assert.equal(user.account.name,'Neste Mac');
  assert.equal((await user.op('list')).status,200);
  assert.equal((await f.post('/api/desk/list',{}, {...user.headers,'x-orbita-account':randomUUID()})).status,401);
  assert.equal((await f.post('/api/desk/list',{}, user.headers)).status,200);
  assert.equal((await f.post('/logout',{},user.headers)).status,200);
  assert.equal((await user.op('list')).status,401);
  const second = await f.pair();
  f.advance(12*60*60*1000);
  assert.equal((await second.op('list')).status,401);
  const third = await f.pair();
  await f.restart();
  assert.equal((await third.op('list')).status,401);
  assert.equal((await f.pair()).account.id,user.account.id);
});

test('mesa e SQLite isolados, Codex simulado, conversa, anexos, aprendizado e propriedade', async t => {
  const f = await fixture(t);
  const id = randomUUID(), chat = randomUUID(), accountId = randomUUID();
  const user = await f.pair(accountId), guest = await f.pair();
  assert.equal(user.account.id,accountId);
  const status = (await user.op('status')).data;
  assert.equal(status.ready,true);
  assert.equal(status.mac,false);
  assert.equal(status.models[0].id,'mock');
  assert.ok(status.agents.includes('Quiz') && status.agents.includes('VSL'));
  assert.ok(!status.agents.includes('Meu Mac'));
  assert.equal(status.copySquad.length,23);
  assert.ok(status.copySquad.every(x=>Object.keys(x).sort().join(',')==='id,name,specialty'));
  const file={name:'tema.txt', type:'text', text:'Linho'};
  const sent=await user.op('send',{id,chat,agent:'Copy',writer:'jon-benson',model:'mock',effort:'ultra',message:'Uma legenda de moda.',files:[file],openLibrary:true});
  assert.equal(sent.status,200);
  assert.equal(sent.data.openLibrary,false);
  assert.equal((await user.op('run',{id})).data.state,'done');
  assert.ok(f.calls.length>0);
  assert.match(f.calls[0].prompt,/COPY_SQUAD=jon-benson/);
  assert.deepEqual((await user.op('attachment',{id,index:0})).data,file);
  assert.equal((await user.op('history',{chat})).data.runs[0].id,id);
  for(const name of ['library','offers','learning','calendars']) assert.equal((await user.op(name)).status,200);
  assert.equal((await guest.op('history',{chat})).status,404);
  assert.equal((await guest.op('attachment',{id,index:0})).status,404);
  assert.deepEqual((await guest.op('list')).data.chats,[]);
  await f.restart();
  const after = await f.pair(accountId);
  assert.equal((await after.op('list')).data.chats[0].id,chat);
});

test('web · Automático envia o guia privado só a Página de vendas e registra o uso no painel',async t=>{
  const f=await fixture(t),user=await f.pair(randomUUID());
  const id=randomUUID(),chat=randomUUID(),message='Crie uma página de infoproduto para meu e-book. Sem quiz, VSL ou cadastro.';
  const sent=await user.op('send',{id,chat,agent:'Automático',model:'mock',effort:'ultra',message});
  assert.equal(sent.status,200);
  const run=(await user.op('run',{id})).data;
  assert.equal(run.state,'done');
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Página de vendas']);
  assert.ok(run.events.some(e=>e.label==='Carregou o guia Minha Lúdica'));
  assert.ok(run.events.some(e=>e.detail?.includes('Moeda Forte')));
  assert.match(run.tasks.at(-1).text,/<section id="oferta">/);
  assert.equal(f.calls.length,1);
  assert.match(f.calls[0].prompt,/Guia Minha Lúdica/);
  assert.match(f.calls[0].prompt,/dúvidas e retorno à oferta.*#autora/);
  assert.doesNotMatch(f.calls[0].prompt,/Lia Figueira|19,90|1694400259465/);
  assert.equal(f.calls[0].search,false);
  assert.equal(f.calls[0].generateImage,false);
  assert.doesNotMatch(JSON.stringify(run),/minhaludica\.online/);
});

test('web · a última instrução de um briefing longo chega ao agente e fica no histórico',async t=>{
  const f=await fixture(t),user=await f.pair(randomUUID());
  const id=randomUUID(),chat=randomUUID();
  const end='Feche a legenda com a frase “Até o próximo jantar”.';
  const message='Escreva uma legenda para a campanha. '+('Contexto editorial da coleção. '.repeat(500))+end;
  const context={brand:{notes:'Referência da marca. '.repeat(12000)}};
  const sent=await user.op('send',{id,chat,agent:'Copy',model:'mock',effort:'ultra',message,context});
  assert.equal(sent.status,200);
  assert.equal((await user.op('run',{id})).data.state,'done');
  assert.ok(f.calls.some(call=>call.prompt.includes(end)));
  assert.equal((await user.op('history',{chat})).data.runs[0].message,message);
});

test('ditado exige sessão, valida PCM e não inicia tarefa nem salva uma conversa',async t=>{
  const f=await fixture(t),user=await f.pair(randomUUID());
  assert.equal(typeof (await user.op('status')).data.dictation,'boolean');
  const audio=Buffer.alloc(96000).toString('base64');
  assert.equal((await f.post('/api/desk/dictate',{audio})).status,401);
  assert.equal((await user.op('dictate',{audio,agent:'Copy'})).status,400);
  assert.equal((await user.op('dictate',{audio:'not-base64'})).status,400);
  assert.equal((await user.op('dictate',{audio})).status,422);
  assert.equal((await user.op('dictate',{audio:'A'.repeat(7680004)})).status,413);
  assert.deepEqual((await user.op('list')).data.chats,[]);
  assert.equal(f.calls.length,0);
});

test('nega controle, integrações, publicação, ações desconhecidas e JSON excessivo', async t => {
  const f=await fixture(t), user=await f.pair();
  assert.deepEqual((await user.op('planned')).data,{items:[],routines:[],destinations:{}});
  assert.equal((await user.op('downloadCreative',{id:'123',url:'https://example.invalid'})).status,404);
  for (const name of ['macFolder','macApprove','macReject','connections','configure','checkConnection','shopifySync','metrics',
    'socialPhotos','schedule','unschedule','pauseRoutine','resumeRoutine','cancelRoutine','refreshCreative','constructor','send?x']){
    const response=await user.op(name);
    assert.equal(response.status,403,name);
    assert.match(response.data.error,name.startsWith('mac')?/Meu Mac/:/painel local/);
  }
  for (const [agent,message] of [['Meu Mac','oi'],['Automático',' /mac abra o Finder'],['Mestre','Abra o Finder']]){
    const result=await user.op('send',{agent,message,chat:randomUUID(),id:randomUUID()});
    assert.equal(result.status,403,message);
  }
  assert.equal((await user.op('status',[])).status,400);
  assert.equal((await user.op('history',{x:'*'.repeat(65536)})).status,413);
  assert.equal((await f.post('/pair',{x:'*'.repeat(2048)})).status,413);
  assert.equal((await f.request('/pair','POST',{origin:web},'{}')).status,415);
  assert.equal(f.calls.length,0);
});

// Mirror the browser's WebCrypto representation. The private key never leaves
// WebCrypto; only the SPKI public key and P1363 signatures reach the companion.
async function browserKey(namedCurve='P-256') {
  const keys = await subtle.generateKey({name:'ECDSA',namedCurve},false,['sign','verify']);
  const publicKey = Buffer.from(await subtle.exportKey('spki',keys.publicKey)).toString('base64url');
  async function sign({deviceId,accountId,challenge}, origin=web) {
    const text = JSON.stringify(['orbita-codex-v1',origin,deviceId,accountId,challenge]);
    const bytes = await subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(text,'utf8'));
    return Buffer.from(bytes).toString('base64url');
  }
  return {publicKey,sign};
}

const authHeaders = ({account,token}) => ({'x-orbita-account':account.id,authorization:'Bearer '+token});
const listAs = (f,session) => f.post('/api/desk/list',{},authHeaders(session));
function denied(result) {
  assert.ok([400,401,403,404,410].includes(result.status),'Acesso deveria ser recusado. HTTP '+result.status);
  assert.equal(result.data?.token,undefined);
  assert.equal(result.data?.challenge,undefined);
}

async function rememberBrowser(f,accountId,voice=false) {
  const key = await browserKey();
  const code = await f.getCode(true,voice);
  const paired = await f.post('/pair',{accountId,code,publicKey:key.publicKey});
  assert.equal(paired.status,200);
  const {deviceId,account,token} = paired.data;
  assert.equal(typeof deviceId,'string');
  assert.ok(deviceId.length>0 && ![account.id,token,key.publicKey,code].includes(deviceId));
  if(accountId===null) assert.equal(account.name,'Neste Mac');
  else assert.equal(account.id,accountId);
  const identity = {deviceId,accountId};
  async function proof(signer=key,origin=web) {
    const issued = await f.post('/challenge',identity);
    assert.equal(issued.status,200);
    const {challenge} = issued.data;
    assert.equal(typeof challenge,'string');
    assert.ok(challenge.length>0);
    const data = {...identity,challenge};
    return {...data,signature:await signer.sign(data,origin)};
  }
  async function resume() {
    const response = await f.post('/resume',await proof());
    assert.equal(response.status,200);
    assert.equal(response.data.deviceId,deviceId);
    assert.equal(response.data.account.id,account.id);
    assert.equal(response.data.account.device,true);
    assert.notEqual(response.data.token,token);
    assert.equal((await listAs(f,response.data)).status,200);
    return response.data;
  }
  return {identity,original:paired.data,proof,resume};
}

test('Meu Mac · autorização local de uso único, por dispositivo e separada da conta, da biblioteca e do editor',async t=>{
  const f=await fixture(t),owner=randomUUID(),one=await rememberBrowser(f,owner),other=await rememberBrowser(f,owner);
  const guest=await rememberBrowser(f,null),temporary=await f.pair(owner);
  const op=(s,n,b={})=>f.post('/api/desk/'+n,b,authHeaders(s));
  const key=d=>require('node:crypto').createHash('sha256').update(d.identity.deviceId).digest('hex').slice(0,20);
  const url=d=>'/meu-mac?device='+key(d);
  async function approval(){
    const page=await f.request(url(one));
    assert.equal(page.status,200);
    const nonce=page.text.match(/name="challenge" value="([\w-]{43})"/)[1];
    const consent=await f.confirm(nonce);
    assert.equal(consent.status,200);
    return consent.text.match(/orbita:pair',code:'([\w-]{43})'/)[1];
  }
  denied(await f.request(url(guest)));
  denied(await temporary.op('macAccess',{code:await approval()}));
  denied(await op(guest.original,'macAccess',{code:await approval()}));
  denied(await op(other.original,'macAccess',{code:await approval()}));
  denied(await f.post('/pair',{code:await approval(),accountId:owner}));
  denied(await op(one.original,'libraryAccess',{code:await approval()}));
  denied(await op(one.original,'macAccess',{code:await f.getCode(true,true)}));
  denied(await op(one.original,'macAccess',{mac:true}));
  const chat=randomUUID(),data={chat,model:'mock',effort:'ultra',message:'/mac mkdir Prova',agent:'Automático'};
  denied(await op(one.original,'send',{...data,id:randomUUID(),mac:true}));
  const code=await approval();
  assert.equal((await op(one.original,'macAccess',{code})).data.mac,true);
  denied(await op(one.original,'macAccess',{code}));
  assert.equal((await op(other.original,'status')).data.mac,false);
  assert.equal((await op(one.original,'status')).data.metaLibrary,false);
  await f.restart();
  const active=await one.resume(),sibling=await other.resume();
  assert.equal((await op(active,'status')).data.mac,true);
  assert.equal((await op(sibling,'status')).data.mac,false);
  const hold=async(id)=>{
    for(let i=0;i<100;i++){
      const run=await op(active,'run',{id});
      assert.equal(run.status,200);
      if(run.data.state!=='running')return run.data;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.fail('Meu Mac não terminou o pedido');
  };
  const plan=async(message)=>{
    const id=randomUUID();
    assert.equal((await op(active,'send',{...data,message,id})).status,200);
    const run=await hold(id);
    assert.equal(run.state,'review',run.error);
    assert.equal(run.macBrowser,undefined);
    assert.ok(run.mac.ticket);
    return {id,ticket:run.mac.ticket};
  };
  const first=await plan(data.message),folder=path.join(f.directory,'Documents','Órbita','Prova');
  assert.ok(!fs.existsSync(folder));
  const hidden=(await op(sibling,'run',{id:first.id})).data;
  assert.equal(hidden.mac.state,'hidden');
  assert.equal(hidden.mac.ticket,undefined);
  assert.equal(hidden.macBrowser,undefined);
  denied(await op(sibling,'macApprove',first));
  denied(await op(sibling,'cancel',{id:first.id}));
  assert.equal((await op(sibling,'search',{q:'Prova'})).data.total,0);
  assert.equal((await op(active,'macApprove',first)).status,200);
  assert.equal((await hold(first.id)).state,'done');
  assert.ok(fs.statSync(folder).isDirectory());
  assert.equal((await op(active,'macApprove',first)).status,409);
  const next=await plan('/mac mkdir Revogada');
  assert.equal((await op(active,'macAccess',{disable:true})).data.mac,false);
  denied(await op(active,'macApprove',next));
  for(const entry of (await op(active,'history',{chat})).data.runs){
    assert.equal(entry.mac.state,'hidden');
    assert.deepEqual(entry.events,[]);
    assert.ok(entry.tasks.every(t=>!t.text));
  }
  assert.equal((await op(active,'macAccess',{code:await approval()})).data.mac,true);
  assert.equal((await op(active,'macApprove',next)).status,409);
  assert.ok(!fs.existsSync(path.join(path.dirname(folder),'Revogada')));
  assert.equal((await f.post('/logout',{},authHeaders(active))).status,200);
  denied(await op(active,'macFolder',{mode:'status'}));
  denied(await f.request(url(one)));
});

test('só autoriza persistência com consentimento local e chave pública P-256 válida', async t => {
  const f=await fixture(t), accountId=randomUUID();
  const {publicKey}=await browserKey();
  const unmarked=await f.post('/pair',{accountId,code:await f.getCode(),publicKey,remember:true});
  assert.equal(unmarked.status,200);
  assert.equal(unmarked.data.deviceId,undefined);
  assert.equal((await listAs(f,unmarked.data)).status,200);
  for (const invalid of [undefined,'inválida',(await browserKey('P-384')).publicKey]) {
    const response=await f.post('/pair',{accountId,code:await f.getCode(true),publicKey:invalid});
    // The server may reject the request or offer a temporary session only.
    assert.equal(response.data?.deviceId,undefined);
    if (response.status!==200) denied(response);
  }
});

for (const guest of [false,true]) {
  test('reconecta '+(guest?'o convidado do Mac':'a conta web')+' após reiniciar e após 12h, sem trocar a identidade', async t => {
    const f=await fixture(t), accountId=guest?null:randomUUID();
    const device=await rememberBrowser(f,accountId);
    const other=guest?device.original.account.id:null;
    denied(await f.post('/challenge',{...device.identity,accountId:other}));
    denied(await f.post('/challenge',{...device.identity,accountId:randomUUID()}));
    await f.restart();
    assert.equal((await listAs(f,device.original)).status,401);
    const resumed=await device.resume();
    f.advance(12*60*60*1000-1);
    assert.equal((await listAs(f,resumed)).status,200);
    f.advance(1);
    assert.equal((await listAs(f,resumed)).status,401);
    await device.resume();
    assert.equal(f.calls.length,0);
  });
}

test('desafio ECDSA vinculado à chave, origem, conta e dispositivo expira em 60s e só vale uma vez', async t => {
  const f=await fixture(t), accountId=randomUUID();
  const device=await rememberBrowser(f,accountId);
  const another=await rememberBrowser(f,accountId);
  assert.notEqual(device.identity.deviceId,another.identity.deviceId);
  denied(await f.post('/resume',await device.proof(await browserKey())));
  denied(await f.post('/resume',await device.proof(undefined,'https://outra-origem.invalid')));
  denied(await f.post('/resume',{...await device.proof(),accountId:randomUUID()}));
  denied(await f.post('/resume',{...await device.proof(),deviceId:another.identity.deviceId}));
  denied(await f.post('/resume',{...await device.proof(),signature:''}));
  const expired=await device.proof();
  f.advance(60000);
  denied(await f.post('/resume',expired));
  const current=await device.proof();
  assert.notEqual(current.challenge,expired.challenge);
  f.advance(59999);
  const race=await Promise.all([f.post('/resume',current),f.post('/resume',current)]);
  assert.equal(race.filter(r=>r.status===200).length,1);
  denied(race.find(r=>r.status!==200));
  denied(await f.post('/resume',current));
});

test('sair revoga todas as sessões e desafios do dispositivo, inclusive após reiniciar', async t => {
  const f=await fixture(t), accountId=randomUUID();
  const first=await rememberBrowser(f,accountId), second=await rememberBrowser(f,accountId);
  const resumed=await first.resume();
  const pending=await first.proof();
  assert.equal((await listAs(f,first.original)).status,200);
  assert.equal((await f.post('/logout',{},authHeaders(resumed))).status,200);
  for(const session of [first.original,resumed]) assert.equal((await listAs(f,session)).status,401);
  denied(await f.post('/resume',pending));
  denied(await f.post('/challenge',first.identity));
  assert.equal((await listAs(f,second.original)).status,200);
  await f.restart();
  denied(await f.post('/challenge',first.identity));
  await second.resume();
});

test('Shopify somente no navegador e loja autorizados, com revogação no logout',async t=>{
  const f=await fixture(t), accountId=randomUUID();
  const one=await rememberBrowser(f,accountId), other=await rememberBrowser(f,accountId);
  const domain='sales-test.myshopify.com';
  const {DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(path.join(f.directory,'pareamentos.sqlite3'));
  t.after(()=>db.close());
  const metrics=grant=>f.post('/api/desk/metrics',{range:'history',domain:'ignored.myshopify.com'},authHeaders(grant));
  denied(await metrics(one.original));
  const hash=require('node:crypto').createHash('sha256').update(one.identity.deviceId).digest('hex');
  db.prepare('INSERT INTO sales_readers(device,domain) VALUES (?,?)').run(hash,domain);
  fs.mkdirSync(f.salesDirectory);
  function shop(name){
    fs.writeFileSync(path.join(f.salesDirectory,'conexoes.json'),JSON.stringify({shopify:{
      SHOPIFY_STORE_DOMAIN:name,SHOPIFY_ADMIN_TOKEN:'fixture-token-private'
    }}),{mode:0o600});
  }
  shop('outra.myshopify.com');
  denied(await metrics(one.original));
  shop(domain);
  const network=global.fetch;
  t.after(()=>{global.fetch=network});
  let revoke=false;
  global.fetch=async(url,options)=>{
    assert.equal(new URL(url).hostname,domain);
    const {query}=JSON.parse(options.body);
    if(query.startsWith('query HistoryAccess'))return Response.json({data:{shop:{createdAt:new Date(Date.now()-86400000).toISOString()},
      currentAppInstallation:{accessScopes:[{handle:'read_orders'}]}}});
    if(query.startsWith('query Customers')){
      if(revoke)shop('outra.myshopify.com');
      return Response.json({data:{customersCount:{count:9,precision:'EXACT'}}});
    }
    assert.match(query,/^query Sales/);
    return Response.json({data:{shop:{name:'Loja teste',currencyCode:'GBP'},orders:{nodes:[],pageInfo:{hasNextPage:false}}}});
  };
  const session=await one.resume();
  const ok=await metrics(session);
  assert.equal(ok.status,200);
  assert.equal(ok.data.range,'history');
  assert.equal(ok.data.sales.grossCents,0);
  assert.equal(ok.data.sales.currency,'GBP');
  assert.equal(ok.data.customers,9);
  assert.doesNotMatch(ok.text,/fixture-token-private/);
  denied(await metrics(other.original));
  denied(await f.post('/api/desk/configure',{},authHeaders(session)));
  revoke=true;
  denied(await metrics(session));
  shop(domain);
  await f.post('/logout',{},authHeaders(session));
  assert.equal(db.prepare('SELECT count(*) n FROM sales_readers').get().n,0);
  denied(await metrics(session));
});

function voiceDB(f,t){
  const db=new (require('node:sqlite').DatabaseSync)(path.join(f.directory,'pareamentos.sqlite3'));
  t.after(()=>db.close());
  const device=record=>require('node:crypto').createHash('sha256').update(record.identity.deviceId).digest('hex');
  return {
    granted:record=>!!db.prepare('SELECT 1 FROM voice_grants WHERE device=?').get(device(record)),
    sales:record=>db.prepare("INSERT INTO sales_readers(device,domain) VALUES (?,'loja-teste.myshopify.com')").run(device(record)),
    unsell:record=>db.prepare('DELETE FROM sales_readers WHERE device=?').run(device(record)),
    count:()=>db.prepare('SELECT count(*) AS n FROM voice_grants').get().n
  };
}

test('ElevenLabs · só o consentimento no Mac concede voz a um navegador persistente da conta',async t=>{
  const f=await fixture(t),db=voiceDB(f,t),id=randomUUID();
  const html=(await f.request('/conectar')).text;
  assert.match(html,/name="voice" value="1" disabled/);
  assert.match(html,/ElevenLabs.*créditos/);
  const {publicKey}=await browserKey();
  const forged=await f.post('/pair',{code:await f.getCode(true),accountId:id,publicKey,voice:true});
  assert.equal(forged.status,200);
  const temp=await f.post('/pair',{code:await f.getCode(false,true),accountId:id,publicKey});
  assert.equal(temp.status,200);
  assert.equal(temp.data.deviceId,undefined);
  const guest=await rememberBrowser(f,null,true);
  const plain=await rememberBrowser(f,id);
  assert.equal(db.count(),0);
  const approved=await rememberBrowser(f,id,true);
  assert.equal(db.count(),1);
  assert.equal(db.granted(guest),false);
  assert.equal(db.granted(plain),false);
  assert.equal(db.granted(approved),true);
  await f.restart();
  const resumed=await approved.resume();
  const status=await f.post('/api/desk/status',{},authHeaders(resumed));
  assert.equal(status.data.mac,false);
  for(const op of ['voice','configure','macFolder','integrations'])
    denied(await f.post('/api/desk/'+op,{mode:'status'},authHeaders(resumed)));
  assert.equal(db.granted(approved),true);
  assert.equal((await f.post('/logout',{},authHeaders(resumed))).status,200);
  assert.equal(db.count(),0);
  denied(await f.post('/challenge',approved.identity));
});

test('ElevenLabs · ferramenta local exige um único pareamento da loja e rejeita convidado',async t=>{
  const f=await fixture(t),db=voiceDB(f,t),accountId=randomUUID();
  const {access}=require('../upgrade-video/eleven-grant.cjs');
  const one=await rememberBrowser(f,accountId),two=await rememberBrowser(f,accountId),guest=await rememberBrowser(f,null);
  const grant=()=>access(f.directory,'--grant');
  assert.throws(grant,/único navegador/);
  db.sales(guest);
  assert.throws(grant,/convidado/);
  db.unsell(guest);
  db.sales(one);db.sales(two);
  assert.throws(grant,/único navegador/);
  assert.equal(db.count(),0);
  db.unsell(two);
  assert.equal(access(f.directory),false);
  assert.equal(grant(),true);assert.equal(grant(),true);
  assert.equal(db.count(),1);
  assert.equal(db.granted(one),true);
  assert.equal(db.granted(two),false);
  assert.equal(access(f.directory,'--revoke'),false);
  assert.equal(db.count(),0);
  fs.chmodSync(path.join(f.directory,'titular'),0o644);
  assert.throws(grant,/permissões privadas/);
  assert.equal(db.count(),0);
});

test('ElevenLabs · ponte usa a chave do Mac só com concessão válida e preserva anexos na mesa Web',async t=>{
  const f=await fixture(t),db=voiceDB(f,t),id=randomUUID();
  const {access}=require('../upgrade-video/eleven-grant.cjs');
  const key='ensaio-'+randomUUID(),voiceId='locutor-teste';
  const voz=path.join(f.salesDirectory,'Voz');
  fs.mkdirSync(voz,{recursive:true,mode:0o700});
  fs.writeFileSync(path.join(voz,'.env'),'ELEVENLABS_API_KEY='+key+'\n',{mode:0o600});
  fs.writeFileSync(path.join(voz,'preferencias.json'),JSON.stringify({voiceId,name:'Locutor',auto:true}),{mode:0o600});
  const calls=[];
  let revokeAtList=false;
  const audio=Buffer.from('ID3-audio-simulado').toString('base64');
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls.push(opts.method);
    assert.equal(new URL(url).origin,'https://api.elevenlabs.io');
    assert.equal(opts.headers['xi-api-key'],key);
    if(opts.method==='GET'){
      if(revokeAtList)access(f.directory,'--revoke');
      return Response.json({voices:[{voice_id:voiceId,name:'Locutor',labels:{language:'pt-BR'}}]});
    }
    const characters=Array.from(JSON.parse(opts.body).text);
    return Response.json({audio_base64:audio,alignment:{characters,character_start_times_seconds:characters.map((_,i)=>i/10),
      character_end_times_seconds:characters.map((_,i)=>(i+1)/10)}});
  });
  const approved=await rememberBrowser(f,id),sibling=await rememberBrowser(f,id),guest=await rememberBrowser(f,null,true);
  db.sales(approved);
  const op=async(session,name,data)=>{
    const result=await f.post('/api/desk/'+name,data,authHeaders(session));
    assert.equal(result.text.includes(key),false);
    return result;
  };
  const narrate=async(session,text='Narração de teste.')=>{
    const run=randomUUID();
    const result=await op(session,'send',{message:'Narre este texto: '+text,id:run,chat:randomUUID(),
      agent:'Automático',model:'mock',effort:'ultra',verifyVoice:true,voiceDirectory:f.salesDirectory});
    if(result.status===403)return {state:'failed'};
    assert.equal(result.status,200);
    for(let n=0;n<200;n++){
      const {data}=await op(session,'run',{id:run});
      if(data.state!=='running')return data;
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    assert.fail('A narração não terminou.');
  };
  assert.equal((await narrate(approved.original)).state,'failed');
  assert.deepEqual(calls,[]);
  access(f.directory,'--grant');
  assert.equal((await narrate(sibling.original)).state,'failed');
  assert.equal((await narrate(guest.original)).state,'failed');
  assert.deepEqual(calls,[]);
  await f.restart();
  const session=await approved.resume();
  const run=await narrate(session);
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(calls,['GET','POST']);
  assert.deepEqual(run.tasks.map(task=>task.agent),['Mestre','Voz']);
  assert.equal(fs.existsSync(path.join(f.directory,'Voz','.env')),false);
  const selected={id:run.id,task:1,voiceIndex:0};
  const clip=await op(session,'attachment',selected);
  assert.equal(clip.data.src,'data:audio/mpeg;base64,'+audio);
  assert.equal((await op(await guest.resume(),'attachment',selected)).status,404);
  revokeAtList=true;
  const interrupted=await narrate(session,'Outra narração.');
  assert.equal(interrupted.state,'failed');
  assert.deepEqual(calls,['GET','POST','GET']);
  assert.equal((await narrate(session,'Última narração.')).state,'failed');
  assert.deepEqual(calls,['GET','POST','GET']);
});

test('CapCut web · Automático e anexos só no navegador persistente da conta, sem acesso ao Mac ou à voz',async t=>{
  const f=await fixture(t),accountId=randomUUID();
  const temporary=await f.pair(accountId);
  const guest=(await rememberBrowser(f,null)).original;
  const device=await rememberBrowser(f,accountId);
  const user=await device.resume();
  const other=(await rememberBrowser(f,randomUUID())).original;
  const op=(who,name,data={})=>f.post('/api/desk/'+name,data,authHeaders(who));
  const editor=(who,action,data={})=>op(who,'capcut',{...data,action});
  const preflight=path=>f.request(path,'OPTIONS',{origin:web,'access-control-request-headers':'X-Orbita-Name'});
  assert.match((await preflight('/api/capcut/upload')).headers['access-control-allow-headers'],/X-Orbita-Name/);
  assert.doesNotMatch((await preflight('/api/desk/send')).headers['access-control-allow-headers'],/X-Orbita-Name/);
  denied(await temporary.op('capcut',{action:'list',verifyVideo:true}));
  denied(await editor(guest,'list'));
  assert.ok(!(await op(guest,'status')).data.agents.includes('CapCut'));
  const status=(await op(user,'status')).data;
  assert.equal(status.mac,false);
  assert.ok(status.agents.includes('CapCut'));
  const runId=randomUUID(),chat=randomUUID();
  assert.equal((await op(user,'send',{id:runId,chat,agent:'Automático',model:'mock',effort:'ultra',
    message:'Prepare uma edição no CapCut para um anúncio de 20 segundos em 9:16. Vou adicionar os materiais no projeto.'})).status,200);
  let run;
  for(let i=0;i<100;i++){
    run=(await op(user,'run',{id:runId})).data;
    if(run.state!=='running')break;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','CapCut']);
  const {id}=run.tasks.at(-1).capcut;
  const list=(await editor(user,'list')).data;
  assert.ok(list.projects.some(p=>p.id===id&&p.state==='waiting_permission'));
  assert.equal(list.capabilities.web,true);
  assert.equal(list.capabilities.voice,false);
  assert.equal(list.capabilities.installed,undefined);
  for(const action of ['desktop','open','importDesktop','narrate','constructor',['get']])
    denied(await editor(user,action,{id}));
  denied(await editor(user,'get',{id,op:'open'}));
  denied(await editor(other,'get',{id}));
  const srt='1\n00:00:01,000 --> 00:00:02,200\nEnsaio de legenda.\n';
  const upload=(who,more={},path='/api/capcut/upload')=>f.request(path,'POST',{
    origin:web,...authHeaders(who),'content-type':'application/octet-stream',
    'x-orbita-project':id,'x-orbita-name':encodeURIComponent('ensaio á.srt'),'x-orbita-kind':'captions',...more},srt);
  denied(await upload(guest));denied(await upload(other));
  denied(await upload(user,{origin:'https://outro.invalid'}));
  denied(await upload(user,{},'/api/capcut/upload?from=outside'));
  const sent=await upload(user);
  assert.equal(sent.status,200,sent.data?.error);
  assert.equal(sent.data.project.assets[0].name,'ensaio á.srt');
  const download=(who,file)=>f.post('/api/capcut/download',{id,file},authHeaders(who));
  assert.equal((await download(user,sent.data.project.assets[0].file)).status,422);
  assert.equal((await download(user,'../../titular')).status,422);
  // Isolate the media encoder. Only pre-registered output paths with a valid digest may be downloaded.
  const p=sent.data.project,file='ensaios/legendas.srt';
  const {sha}=require('./capcut-assets.cjs');
  const folder=path.join(f.directory,'CAPCUT','PROJETOS',sha(accountId).slice(0,20),id,'r'+p.folderRevision);
  assert.ok(fs.existsSync(folder));
  fs.mkdirSync(path.join(folder,'ensaios'));
  fs.writeFileSync(path.join(folder,file),srt);
  p.results=[{files:{srt:file},digests:{srt:sha(srt)}}];
  const db=new (require('node:sqlite').DatabaseSync)(path.join(f.directory,'conversas','mesa.sqlite3'));
  try{db.prepare('UPDATE capcut_jobs SET data=? WHERE id=?').run(JSON.stringify(p),id)}finally{db.close()}
  assert.equal((await download(user,file)).text,srt);
  denied(await download(other,file));denied(await download(guest,file));
  await f.post('/logout',{},authHeaders(user));
  denied(await download(user,file));denied(await upload(user));denied(await editor(user,'get',{id}));
  assert.equal(f.calls.length,0);
});
