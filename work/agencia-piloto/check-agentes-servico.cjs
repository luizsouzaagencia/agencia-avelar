'use strict';

// Run with node --test check-agentes-servico.cjs. All requests, accounts,
// evidence and subprocess outputs are fixtures. The production port is untouched.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const fixture = `
const fs=require('node:fs');
const args=process.argv.slice(2);
const out=args[args.indexOf('-o')+1];
const productSlide={title:'Caneca Brisa',body:'Peça de cerâmica.',productId:'caneca'};
const documentURL='https://support.google.com/merchants/answer/7052112';
let input='';
process.stdin.on('data',c=>input+=c).on('end',()=>{
  const p=JSON.parse(input), mode=p.question || p.request;
  const model=args[args.indexOf('-m')+1];
  if(model!=='gpt-6.3-astra'||!args.includes('model_reasoning_effort="ultra"'))process.exit(2);
  const event=o=>process.stdout.write(JSON.stringify(o)+'\\n');
  const done=o=>fs.writeFileSync(out,JSON.stringify(o));
  const design={index:0,layout:'editorial',position:'direita',reason:'Composição solicitada.'};
  const copy={index:0,headline:'Coleção',body:'Feita à mão.',cta:'Ver peças',slides:[productSlide]};
  if(mode==='aguardar') { setInterval(()=>{},1000); return; }
  if(mode==='crédito') { event({type:'turn.failed',error:{message:'Payment required: out of credits'}});done({edits:[copy]});return; }
  if(mode==='quota') { event({type:'turn.failed',error:{code:'usage_limit_reached'}});process.exitCode=1;return; }
  if(mode==='login') { process.stderr.write('401 Unauthorized');process.exitCode=1;return; }
  if(mode==='modelo') { event({type:'error',message:'model_not_found'});process.exitCode=1;return; }
  if(mode==='rede') { process.stderr.write('stream disconnected unexpectedly');process.exitCode=1;return; }
  if(mode==='tempo da rede') { event({type:'turn.failed',message:'request timed out'});return; }
  if(mode==='sem arquivo') return;
  if(mode==='ferramenta inesperada') { event({type:'item.completed',item:{type:'command_execution'}});done({edits:[copy]});return; }
  if(p.question) {
    if(!args.includes('--search')||!args.includes('web_search="live"')||!args.includes('shell_tool')||!args.includes('apps')||!args.includes('plugins')) process.exit(3);
    if(mode!=='sem evidência') event({type:'item.completed',item:{type:'web_search',action:{type:'open_page'},results:[
      {type:'text_result',title:'Guia do Merchant Center',url:documentURL,snippet:'Especificação dos produtos.'}]}});
    const url=mode==='não consultada'?'https://support.google.com/sem-evidencia':mode==='local'?'https://localhost/guia':documentURL;
    done({answer:'Guia oficial '+(mode==='nota inválida'?'[3]':'[1]')+'.',sources:[{title:'Título escrito pelo modelo',url}]});return;
  }
  if(args.includes('--search')||!args.includes('web_search="disabled"')) process.exit(4);
  if(mode==='design' || mode==='layout inválido') { if(mode==='layout inválido')design.layout='indefinido';done({designs:[design]});return; }
  if(mode==='id trocado') copy.slides[0].productId='prato';
  if(mode==='id ausente') delete copy.slides[0].productId;
  if(mode==='slides insuficientes') copy.slides=[];
  if(mode==='CTA vazio') copy.cta=' ';
  if(mode==='formato inválido') {fs.writeFileSync(out,'sem json');return;}
  done({edits:[copy]});
});
`;

const product = {id:'caneca',name:'Caneca Brisa',price:35,stock:3};
const plate = {id:'prato',name:'Prato Duna',price:40,stock:2};
const slide = {title:'Caneca Brisa',body:'Cerâmica',productId:'caneca'};
const draft = {kind:'instagram',title:'Carrossel da coleção',productIds:['caneca','prato'],slides:[slide]};
const payload = request => ({request,brand:{name:'Marca fictícia'},drafts:[{...draft,products:[product,plate]}],attachments:[]});
const source = filename => fs.readFileSync(path.join(__dirname, filename),'utf8');

async function testService(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-check-agentes-'));
  const program=path.join(dir,'fixture.cjs');
  fs.writeFileSync(program,fixture);
  let server;
  const children=new Set();
  const accountDir=path.join(dir,'contas');
  const session={};
  let store;
  const runtime={
    timeout:6000,starts:0,
    spawnSync:(_exe,args)=>args[0]==='login' ? {status:0,stdout:'Logged in using ChatGPT'} :
      {status:0,stdout:JSON.stringify({models:[{slug:'gpt-6.3-astra'}]})},
    spawn:(_exe,args,opts)=>{
      runtime.starts++;
      const child=spawn(process.execPath,[program,...args],opts);
      children.add(child.pid);
      child.once('close',()=>children.delete(child.pid));
      return child;
    }
  };
  const locals={
    require(name) {
      if(name==='node:child_process')return runtime;
      if(name==='./device.cjs')return {directory:accountDir};
      if(name==='./account-store.cjs') {
        const actual=require('./account-store.cjs');
        return {...actual,openAccountStore:where=>(store=actual.openAccountStore(where))};
      }
      if(name==='node:http')return {createServer(opts,handler){
        server=http.createServer(opts,handler);
        const listen=server.listen.bind(server);
        server.listen=(_p,host,cb)=>listen(0,host,cb);
        return server;
      }};
      return require(name);
    },
    process:{env:{...process.env,ORBITA_DATA_DIR:accountDir},kill:process.kill.bind(process),once(){}, stdout:{write(){}},stderr:{write(){}}},
    __dirname,AbortController,Buffer,URL,TextDecoder,clearTimeout,
    setTimeout:(cb,ms)=>setTimeout(cb,ms===160000?runtime.timeout:ms)
  };
  vm.runInNewContext(source('local-server.cjs'),locals);
  if(!server.listening) await once(server,'listening');
  t.after(async()=>{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    store.close();
    fs.rmSync(dir,{recursive:true,force:true});
  });
  function post(endpoint,obj,extra={}) {
    const body=JSON.stringify(obj);
    return new Promise((resolve,reject)=>{
      const req=http.request({host:'127.0.0.1',port:server.address().port,path:'/api/'+endpoint,method:extra.method || 'POST',
        headers:{Host:'127.0.0.1:43817',Origin:'http://127.0.0.1:43817','Content-Type':'application/json',...session,...extra.headers},
        signal:extra.signal},res=>{
        let text='';res.on('data',chunk=>text+=chunk);
        res.on('end',()=>resolve({status:res.statusCode,value:JSON.parse(text),headers:res.headers}));
      });
      req.on('error',reject);
      if(extra.waitBeforeEnd) {
        req.write(body.slice(0,1));
        extra.waitBeforeEnd.then(()=>req.end(body.slice(1)),reject);
      } else req.end(body);
    });
  }
  return {post,runtime,children,session,accountDir,server};
}

test('Servidor e subprocesso isolados por teste',async t=>{
  const {post,runtime,children,session,accountDir,server}=await testService(t);
  const get=(route,headers)=>post(route,undefined,{method:'GET',headers});
  const localUser={name:' Visitante de teste ',email:'Visitante@Example.org',password:'🔑'.repeat(12)};
  const cookieOf=res=>res.headers['set-cookie'][0].split(';')[0];
  await t.test('Cadastro, sessão local e proteções das três rotas',async()=>{
    assert.deepEqual((await get('account')).value,{account:null});
    assert.deepEqual((await get('status')).value,{service:'orbita-local',device:true,accountRequired:true,authenticated:false,ready:false});
    for(const endpoint of ['compose','design','research']) assert.equal((await post(endpoint,payload('ok'))).status,401);
    assert.equal((await post('account/register',localUser,{headers:{Origin:'https://outra.example'}})).status,403);
    assert.equal((await post('account/register',{...localUser,email:'inválido'})).status,400);
    assert.equal((await post('account/register',{...localUser,password:'🔑'.repeat(11)})).status,400);
    assert.equal((await post('account/register',{...localUser,password:'x'.repeat(129)})).status,400);
    assert.equal((await post('account/register',{...localUser,name:'x'.repeat(101)})).status,400);
    const [a,b]=await Promise.all([post('account/register',localUser),post('account/register',localUser)]);
    assert.deepEqual([a.status,b.status].sort(),[201,409]);
    const created=a.status===201?a:b,user=created.value.account;
    assert.deepEqual(Object.keys(user).sort(),['email','id','name']);
    assert.equal(user.name,'Visitante de teste');assert.equal(user.email,'visitante@example.org');
    assert.match(created.headers['set-cookie'][0],/HttpOnly; SameSite=Strict; Max-Age=2592000/);
    const firstCookie=cookieOf(created);
    assert.deepEqual((await get('account',{Cookie:firstCookie})).value,{account:user});
    for(const endpoint of ['compose','design','research']) {
      assert.equal((await post(endpoint,payload('ok'),{headers:{Cookie:firstCookie}})).status,401);
      assert.equal((await post(endpoint,payload('ok'),{headers:{Cookie:firstCookie,'X-Orbita-Account':'outra-conta'}})).status,401);
    }
    const invalid=await post('account/login',{...localUser,password:'senha incorreta do teste'});
    const unknown=await post('account/login',{...localUser,email:'ausente@example.org'});
    assert.equal(invalid.status,401);assert.deepEqual(invalid.value,unknown.value);
    const signedIn=await post('account/login',localUser,{headers:{Cookie:firstCookie}});
    assert.equal(signedIn.status,200);assert.equal(signedIn.value.account.id,user.id);
    assert.deepEqual((await get('account',{Cookie:firstCookie})).value,{account:null});
    const secondCookie=cookieOf(signedIn);
    assert.notEqual(firstCookie,secondCookie);
    const missingAccount=await post('account/logout',{},{headers:{Cookie:secondCookie}});
    assert.equal(missingAccount.status,401);assert.equal(missingAccount.headers['set-cookie'],undefined);
    assert.equal((await get('account',{Cookie:secondCookie})).value.account.id,user.id);
    const logout=await post('account/logout',{},{headers:{Cookie:secondCookie,'X-Orbita-Account':user.id}});
    assert.equal(logout.status,200);assert.deepEqual(logout.value,{account:null});assert.match(logout.headers['set-cookie'][0],/Max-Age=0/);
    assert.deepEqual((await get('account',{Cookie:secondCookie})).value,{account:null});
    const again=await post('account/logout',{},{headers:{Cookie:secondCookie}});
    assert.equal(again.status,200);assert.match(again.headers['set-cookie'][0],/Max-Age=0/);
    const next=await post('account/login',localUser);
    session.Cookie=cookieOf(next);session['X-Orbita-Account']=user.id;
    assert.equal((await get('status')).value.authenticated,true);
    assert.equal((await get('status')).value.accountRequired,true);

    const {DatabaseSync}=require('node:sqlite');
    const {openAccountStore}=require('./account-store.cjs');
    const file=path.join(accountDir,'accounts.sqlite3');
    assert.equal(fs.statSync(accountDir).mode & 0o777,0o700);
    assert.equal(fs.statSync(file).mode & 0o777,0o600);
    const verify=new DatabaseSync(file);
    const record=verify.prepare('SELECT * FROM accounts WHERE id=?').get(user.id);
    assert.equal(record.salt.length,16);assert.equal(record.verifier.length,32);assert.match(record.scheme,/scrypt/);
    const rows=verify.prepare('SELECT token_hash FROM sessions').all();
    assert.equal(rows.length,1);assert.match(rows[0].token_hash,/^[a-f0-9]{64}$/);assert.notEqual(rows[0].token_hash,session.Cookie.split('=')[1]);
    const reopened=openAccountStore(accountDir);
    assert.equal(reopened.current(session.Cookie).id,user.id);
    reopened.close();
    verify.prepare('UPDATE sessions SET expires_at=0 WHERE account_id=?').run(user.id);
    assert.deepEqual((await get('account')).value,{account:null});
    assert.equal((await post('compose',payload('ok'))).status,401);
    verify.close();
    session.Cookie=cookieOf(await post('account/login',localUser));
  });
  await t.test('Logout durante a leitura do briefing impede a partida do agente',async()=>{
    const received=new Promise(resolve=>server.once('request',req=>req.once('data',resolve)));
    let finish;
    const waitBeforeEnd=new Promise(r=>{finish=r;});
    const starts=runtime.starts;
    const pending=post('compose',payload('ok'),{waitBeforeEnd});
    await received;
    try { assert.equal((await post('account/logout',{})).status,200); }
    finally { finish(); }
    assert.equal((await pending).status,401);
    assert.equal(runtime.starts,starts);
    session.Cookie=cookieOf(await post('account/login',localUser));
  });
  await t.test('Limite de tentativas persiste por e-mail sem bloquear o perfil válido',async()=>{
    const login={email:'indisponivel@example.org',password:'senha sintética de teste'};
    for(let i=0;i<8;i++) assert.equal((await post('account/login',login)).status,401);
    const limited=await post('account/login',login);assert.equal(limited.status,429);assert.ok(Number(limited.headers['retry-after'])>0);
    assert.equal((await get('account')).status,200);
  });
  await t.test('Copy e Design devolvem decisões e respeitam o catálogo',async()=>{
    const copy=await post('compose',payload('ok'));
    assert.equal(copy.status,200);assert.equal(copy.value.edits[0].slides[0].productId,'caneca');
    const design=await post('design',payload('design'));
    assert.equal(design.status,200);assert.equal(design.value.designs[0].position,'direita');
    for(const request of ['id trocado','id ausente','slides insuficientes','CTA vazio','formato inválido','ferramenta inesperada','sem arquivo']) {
      const res=await post('compose',payload(request));assert.equal(res.status,502,request);assert.ok(res.value.error);
    }
    assert.equal((await post('design',payload('layout inválido'))).status,502);
  });
  await t.test('Oráculo consulta exclusivamente a pergunta e exige fontes compatíveis',async()=>{
    const success=await post('research',{question:'pesquisa confirmada'});
    assert.equal(success.status,200);assert.equal(success.value.sources[0].title,'Guia do Merchant Center');
    for(const question of ['sem evidência','não consultada','nota inválida','local']) {
      const res=await post('research',{question});assert.equal(res.status,502,question);
    }
    assert.equal((await post('research',{question:'pesquisa',drafts:[]})).status,400);
    assert.equal((await post('research',{question:'pesquisa',attachments:[]})).status,400);
  });
  await t.test('Conta, prazo, acesso e conexões retornam erros em português',async()=>{
    for(const [request,status,message] of [
      ['crédito',402,/créditos/],['quota',429,/limite de uso/],['login',503,/login/],
      ['modelo',503,/modelo|Astra/],['tempo da rede',504,/tempo/],['rede',502,/conexão/]
    ]) {
      const res=await post('compose',payload(request));assert.equal(res.status,status,request);assert.match(res.value.error,message);
    }
    assert.equal((await post('compose',payload('ok'),{headers:{Origin:'https://outra.example'}})).status,403);
    assert.equal((await post('compose',payload('ok'),{headers:{Host:'outra.example'}})).status,403);
    assert.equal((await post('compose',payload('ok'),{headers:{'Content-Type':'text/plain'}})).status,415);
    const tooBig=payload('ok');tooBig.attachments=[{name:'grande.txt',text:'a'.repeat(20001)}];
    assert.equal((await post('compose',tooBig)).status,400);
    assert.equal((await post('research',{question:'a'.repeat(270000)})).status,413);
  });
  await t.test('Cancelamento, concorrência e timeout encerram o filho e liberam a próxima execução',async()=>{
    const abort=new AbortController();
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const active=post('compose',payload('aguardar'),{signal:abort.signal});
    for(let i=0;i<100&&!children.size;i++) await delay(10);
    assert.equal(children.size,1);
    assert.equal((await post('research',{question:'aguardar'})).status,429);
    abort.abort();await assert.rejects(active,error=>error.name==='AbortError');
    for(let i=0;i<100&&children.size;i++) await delay(10);
    assert.equal(children.size,0);
    runtime.timeout=120;
    const expired=await post('compose',payload('aguardar'));
    assert.equal(expired.status,504);assert.equal(children.size,0);
    runtime.timeout=6000;
    assert.equal((await post('compose',payload('ok'))).status,200);
    const beforeLogout=post('compose',payload('aguardar'));
    for(let i=0;i<100&&!children.size;i++) await delay(10);
    assert.equal(children.size,1);
    const second=await post('account/register',{...localUser,email:'segunda@example.org'});
    assert.equal(second.status,201);
    assert.equal((await beforeLogout).status,401);
    assert.equal(children.size,0);
    const switched=cookieOf(second);
    const staleLogout=await post('account/logout',{},{headers:{Cookie:switched}});
    assert.equal(staleLogout.status,401);assert.equal(staleLogout.headers['set-cookie'],undefined);
    assert.equal((await get('account',{Cookie:switched})).value.account.id,second.value.account.id);
    assert.equal((await post('compose',payload('ok'),{headers:{Cookie:switched}})).status,401);
    assert.equal((await post('compose',payload('ok'),{headers:{Cookie:switched,'X-Orbita-Account':second.value.account.id}})).status,200);
  });
});

function client(fetcher,location={protocol:'http:',hostname:'127.0.0.1'}) {
  const label={textContent:''};const window=new EventTarget();
  const document={getElementById:()=>label,querySelector:()=>location.protocol==='https:' ? {content:'cloud'} : null};
  vm.runInNewContext(source('studio-codex.js'),{document,location,window,fetch:fetcher,URL,AbortSignal,DOMException});
  return {api:window.StudioCodex,label,window};
}
const model='gpt-6.3-astra';
const args={request:'Uma peça',drafts:[draft],catalog:{name:'Marca',products:[product,plate]},
  attachments:[{name:'foto.png',type:'image',src:'conteúdo que fica no dispositivo'},{name:'nota.txt',type:'text',text:'Texto do briefing'}]};

test('Cliente do painel apresenta erros pelos três canais',async()=>{
  for(const key of ['compose','design','research']) {
    const input=key==='research'?{question:'Fonte'}:args;
    const fail=client(async()=>{throw new TypeError('Failed to fetch');});
    await assert.rejects(fail.api[key](input),/perdeu a conexão/);
    const denied=client(async()=>Response.json({error:'O saldo de créditos disponível no Codex é insuficiente.'},{status:402}));
    await assert.rejects(denied.api[key](input),/saldo de créditos/);
    const bad=client(async()=>new Response('not JSON'));
    await assert.rejects(bad.api[key](input),/resposta incompleta/);
    const controller=new AbortController();
    const abort=client(async()=>({ok:true,text:async()=>{controller.abort();throw new DOMException('aborted','AbortError');}}));
    await assert.rejects(abort.api[key]({...input,signal:controller.signal}),err=>err.name==='AbortError');
    const timeout=client(async()=>{throw new DOMException('expired','TimeoutError');});
    await assert.rejects(timeout.api[key](input),/tempo de espera/);
  }
});

test('Cliente envia somente os materiais previstos e valida as peças e referências',async()=>{
  const records=[];
  const copy={index:0,headline:'Caneca',body:'Peça',cta:'Ver',slides:[slide]};
  const api=client(async(u,o)=>{
    records.push(JSON.parse(o.body));
    const result=u.endsWith('/research')?{answer:'Guia [1].',sources:[{title:'Documentação',url:'https://support.google.com/merchants/'}]}:{edits:[copy]};
    return Response.json({...result,model});
  }).api;
  assert.equal((await api.compose(args))[0].slides[0].productId,'caneca');
  assert.deepEqual(records[0].attachments,[{name:'foto.png'},{name:'nota.txt',text:'Texto do briefing'}]);
  assert.equal(records[0].drafts[0].slides[0].productId,'caneca');
  await api.research({...args,question:'Uma pergunta'});
  assert.deepEqual(records[1],{question:'Uma pergunta'});
  const invalid=(key,data)=>client(async()=>Response.json({...data,model})).api[key];
  await assert.rejects(invalid('compose',{edits:[{...copy,slides:[]}]})(args),/slides/);
  await assert.rejects(invalid('design',{designs:[{index:0,layout:'x'}]})(args),/composição inválida/);
  await assert.rejects(invalid('research',{answer:'Guia.',sources:[]})({question:'x'}),/fontes/);
  await assert.rejects(invalid('research',{answer:'Guia.',sources:[{title:'Guia',url:'http://example.org/'}]})({question:'x'}),/referência inválida/);
  const offline=client(()=>assert.fail('Modo local tentou consultar o servidor.'),{protocol:'file:',hostname:''});
  await offline.api.check();assert.equal(offline.api.research,undefined);assert.match(offline.label.textContent,/Modo local/);
});

test('A conexão reflete a volta do Codex sem recarregar o painel',async()=>{
  let ready=false, calls=0;
  const {api,label,window}=client(async(url)=>{
    assert.equal(url,'/api/status');
    calls++;
    return Response.json({service:'orbita-local',accountRequired:true,authenticated:true,ready,message:'Entre no Codex neste Mac.'});
  });
  await api.check();assert.equal(calls,0);
  api.setAccount('fixture-account');
  await api.check();
  assert.equal(label.textContent,'Entre no Codex neste Mac.');
  ready=true;
  window.dispatchEvent(new Event('focus'));
  window.dispatchEvent(new Event('online'));
  await api.check();
  assert.match(label.textContent,/Astra recebe o briefing/);
  assert.equal(calls,2);
});

test('Cliente encaminha formato e aceita carrossel editorial sem SKU em todas as lâminas',async()=>{
  const editorial={request:'Carrossel sobre estilo',drafts:[{kind:'instagram',title:'Carrossel editorial',
    productIds:[],slides:[{title:'A'},{title:'B'}]}],catalog:{name:'',products:[]}};
  const slide={title:'Combine texturas',body:'Explore as possibilidades.',productId:''};
  let sent;
  const {api}=client(async(_url,options)=>{
    sent=JSON.parse(options.body);
    return Response.json({model,edits:[{index:0,headline:'Seu estilo',body:'Ideias para vestir.',cta:'Salve',
      slides:editorial.drafts[0].slides.map(()=>slide)}]});
  });
  assert.equal((await api.compose(editorial))[0].slides.length,2);
  editorial.drafts[0]={kind:'store',format:'banner',title:'Banner',productIds:[],slides:[]};
  const banner=client(async(_url,options)=>{
    sent=JSON.parse(options.body);
    return Response.json({model,edits:[{index:0,headline:'Vista o seu momento',body:'Um olhar para o seu estilo.',cta:'Explore',slides:[]}]});
  }).api;
  assert.equal((await banner.compose(editorial))[0].format,'banner');
  assert.equal(sent.drafts[0].format,'banner');
});

test('O chat inclui uma versão selecionada antiga ao limitar o contexto recente',async()=>{
  const drafts=Array.from({length:9},(_,i)=>({id:'draft-'+i,kind:'store',format:'banner',title:'Banner '+i,
    heading:'Título',copy:'Texto',cta:'Ver',productIds:[]}));
  let sent;
  const {api}=client(async(_url,options)=>{
    if (_url==='/api/status') return Response.json({service:'orbita-local',ready:true,authenticated:true,accountRequired:true});
    sent=JSON.parse(options.body);
    return Response.json({model,action:'reply',answer:'Podemos ajustar a peça selecionada.',brief:'',draftId:''});
  },{protocol:'https:',hostname:'orbita.test'});
  api.setAccount('fixture');
  const {chat}=await api.capabilities();
  await chat({message:'Quero conversar sobre essa peça.',history:[],catalog:{products:[]},drafts,contextId:drafts[0].id});
  assert.equal(sent.drafts.length,6);
  assert.equal(sent.drafts.at(-1).id,drafts[0].id);
  assert.equal(sent.contextId,drafts[0].id);
  assert.ok(sent.supportedActions.includes('image'));
  assert.equal(sent.photoInDeliveries,true);
  assert.equal(sent.distinctCampaign,true);
});

test('cliente conserva o briefing fotográfico combinado e aceita respostas de servidores anteriores',async()=>{
  const base={model,action:'create',brief:'Crie o banner.',answer:'Vou criar o banner.',draftId:''};
  let out=base,sent;
  const {api}=client(async(url,options)=>{
    if (url==='/api/status') return Response.json({service:'orbita-local',ready:true,authenticated:true,accountRequired:true});
    sent=JSON.parse(options.body); return Response.json(out);
  },{protocol:'https:',hostname:'orbita.test'});
  api.setAccount('fixture');
  const {chat}=await api.capabilities();
  const input={message:'Crie o banner com uma fotografia nova.',history:[],catalog:{products:[]},
    attachments:[{name:'referencia.webp',type:'image',src:'data:privado'}]};
  assert.equal((await chat(input)).photoBrief,undefined);
  assert.deepEqual(sent.attachments,[{name:'referencia.webp',type:'image'}]);
  out={...base,photoBrief:'Modelo em estúdio.'};
  assert.equal((await chat(input)).photoBrief,'Modelo em estúdio.');
  const drafts=Array.from({length:9},(_,i)=>({id:'ref-'+i,kind:'store',title:'Banner da loja',copy:'Texto.',heading:'Outro '+i}));
  drafts[0].heading='Linho à luz do dia';
  drafts[0].referenceImageId='foto-0';
  out={...out,photoMode:'distinct',campaignReferenceId:'ref-0'};
  const campaign=await chat({...input,drafts,message:'Use como referência o banner Linho a luz do dia.'});
  assert.equal(campaign.campaignReferenceId,'ref-0');
  assert.equal(sent.drafts.length,6);
  assert.equal(sent.drafts.find(d=>d.id==='ref-0').hasCover,true);
  const slides=[{title:'Plano aberto',body:'Campanha de linho',productId:'',referenceImageId:'fotografia-privada'},
    {title:'Detalhe da trama',productId:'sku-linho',src:'data:imagem-privada'}];
  const source={...drafts[0],kind:'instagram',title:'Carrossel editorial',slides};
  out={...out,brief:'Crie um carrossel de 2 slides.',photoBrief:'Direção comum: luz de janela.\nSlide 1: plano aberto.\nSlide 2: a trama.'};
  const carousel=await chat({...input,drafts:[source],message:'Agora faz cada slide com uma foto diferente.'});
  assert.equal(carousel.photoBrief,out.photoBrief);
  assert.equal(carousel.campaignReferenceId,source.id);
  assert.deepEqual(sent.drafts[0].slides,[{title:'Plano aberto',productId:''},{title:'Detalhe da trama',productId:'sku-linho'}]);
  assert(!JSON.stringify(sent).includes('privada'));
  out={...out,campaignReferenceId:'ref-1'};
  await assert.rejects(chat({...input,drafts}),/resposta incompleta/);
  out={...out,action:'image'};
  await assert.rejects(chat(input),/resposta incompleta/);
});
