import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import pg from 'pg';
import {createCloudIntegrations} from '../lib/cloud-integrations.mjs';

const owner = '10000000-0000-4000-8000-000000000001';
const other = '20000000-0000-4000-8000-000000000002';
const raw = JSON.stringify({owner,domain:'demo.myshopify.com',clientId:'private-client',clientSecret:'private-app'});
const key = randomBytes(32).toString('base64');
const token = 'private-token-fixture';
const current = async () => ({id:owner});
const facebook = {id:'1111',name:'Página de teste'};
const instagram = {id:'2222',name:'teste'};
const pair = {facebook,instagram};
const status = {action:'status'};
const discover = {action:'discover',token};
const connect = {action:'connect',token,channels:['instagram','facebook'],
  ids:{facebook:facebook.id,instagram:instagram.id},revisions:{facebook:'',instagram:''}};
const solo = {action:'connect',token,channels:['facebook'],ids:{facebook:facebook.id},revisions:{facebook:''}};
const action = (service,revision,action='test') => ({action,service,revision});

// In-memory fixture with transaction rollback, primary keys and optimistic revisions.
function database() {
  const db = {calls:[], rows:new Map(), migrations:0, sessions:0};
  let pending;
  db.query = async (sql,args=[]) => {
    const q = sql.trim().replace(/\s+/g, ' ');
    db.calls.push([q,args]);
    if (q === 'BEGIN') { pending = new Map(db.rows); return; }
    if (q === 'ROLLBACK') { pending = undefined; return; }
    if (q === 'COMMIT') { db.rows = pending; pending = undefined; return; }
    if (q.includes('FROM orbita.sessions')) { db.sessions++; return {rows:[{id:owner}]}; }
    if (q.startsWith('SELECT pg_advisory_xact_lock')) return;
    if (q.startsWith('CREATE TABLE IF NOT EXISTS')) { db.migrations++; return; }
    assert.ok(pending);
    assert.equal(args[0],owner);
    const [,channel,id,name,sealed,revision,expected] = args;
    const saved = pending.get(channel);
    if (q.startsWith('SELECT channel,')) return {rows:[...pending.values()]};
    if (q.startsWith('SELECT remote_id,')) return {rows:saved?.revision === id ? [saved] : []};
    if (q.startsWith('DELETE')) {
      if (saved?.revision !== id) return {rowCount:0};
      pending.delete(channel);
      return {rowCount:1};
    }
    if (q.startsWith('INSERT')) {
      if (saved) return {rowCount:0};
    } else if (q.startsWith('UPDATE')) {
      if (!expected || saved?.revision !== expected) return {rowCount:0};
    } else assert.fail(q);
    assert.ok(Buffer.isBuffer(sealed));
    assert.equal(sealed.includes(token),false);
    pending.set(channel,{channel,remote_id:id,name,sealed_token:sealed,revision,verified_at:new Date()});
    return {rowCount:1};
  };
  db.transaction = async fn => {
    await db.query('BEGIN');
    try {
      const result = await fn(db);
      await db.query('COMMIT');
      return result;
    } catch (err) { await db.query('ROLLBACK'); throw err; }
  };
  return db;
}
function fixture() {
  const db = database();
  const meta = {calls:[],result:pair};
  const discoverMeta = async credential => {
    meta.calls.push(credential);
    if (meta.error) throw meta.error;
    return meta.result;
  };
  const make = (install=raw,secret=key) => createCloudIntegrations(install,secret,{transaction:db.transaction,discoverMeta});
  const run = make();
  const request = data => run(current,owner,data);
  return {db,meta,run,make,request};
}

test('Integrações · autenticação, titular e chave são obrigatórios antes de qualquer acesso',async()=>{
  const {run,make,db,meta} = fixture();
  await assert.rejects(run(async()=>null,owner,discover),{status:401});
  await assert.rejects(run(current,other,status),{status:401});
  await assert.rejects(run(async()=>({id:other}),other,status),{status:403});
  for (const bad of [make(''),make('{}'),make(raw,''),make(raw,key+'!!!'),make(raw,Buffer.alloc(16).toString('base64'))]) {
    await assert.rejects(bad(current,owner,connect),{status:503});
  }
  assert.deepEqual(db.calls,[]);
  assert.deepEqual(meta.calls,[]);
});

test('Integrações · recusa campos extras, serviços indevidos e dados inconsistentes',async()=>{
  const {request,db,meta} = fixture();
  for (const bad of [null,{},[],{...status,owner},{...discover,token:'a\nb'},{...discover,version:'v0.1'},
      {...connect,channels:[]},{...connect,channels:['facebook','facebook']},{...solo,channels:['shopify']},
      {...solo,ids:connect.ids},{...solo,revisions:{facebook:'x'}},{...solo,ids:{facebook:1111}},
      action('facebook',''),action('shopify',owner,'disconnect'),{...action('instagram',owner),token}]) {
    await assert.rejects(request(bad),{status:400});
  }
  assert.deepEqual(db.calls,[]);
  assert.deepEqual(meta.calls,[]);
});

test('Integrações · descobre sem gravar, sela por canal e persiste entre instâncias sem devolver segredos',async()=>{
  const {db,meta,request,make} = fixture();
  meta.result = {...pair, token, facebook:{...facebook,access_token:token}};
  assert.deepEqual(await request(discover),pair);
  assert.equal(db.rows.size,0);
  const initial = await request(status);
  assert.deepEqual(initial.shopify,{configured:true,domain:'demo.myshopify.com'});
  assert.equal(initial.instagram.configured,false);
  assert.equal(initial.facebook.revision,'');
  const linked = await request(connect);
  assert.equal(db.migrations,1);
  assert.equal(meta.calls.length,2);
  assert.equal(db.rows.size,2);
  assert.notDeepEqual(db.rows.get('facebook').sealed_token,db.rows.get('instagram').sealed_token);
  assert.doesNotMatch(JSON.stringify(db.calls),/private-/);
  assert.doesNotMatch(JSON.stringify(linked),/private-|sealed|token|secret/i);
  for (const [service,account] of Object.entries(pair)) {
    assert.equal(linked[service].configured,true);
    assert.equal(linked[service].id,account.id);
    assert.equal(linked[service].name,account.name);
    assert.equal(new Date(linked[service].verifiedAt).toISOString(),linked[service].verifiedAt);
  }
  const cold = make();
  assert.deepEqual(await cold(current,owner,status),linked);
  const tested = await cold(current,owner,action('instagram',linked.instagram.revision));
  assert.notEqual(tested.instagram.revision,linked.instagram.revision);
  assert.deepEqual(tested.facebook,linked.facebook);
  assert.equal(meta.calls.at(-1),token);
  const after = await request(action('facebook',linked.facebook.revision,'disconnect'));
  assert.equal(after.facebook.configured,false);
  assert.equal(after.facebook.revision,'');
  assert.deepEqual(after.instagram,tested.instagram);
  assert.equal(db.rows.size,1);
  assert.equal(meta.calls.length,3);
});

test('Integrações · uma revisão antiga não sobrescreve, apaga ou restaura conexões',async()=>{
  const {request,db} = fixture();
  const onlyInsta = {...connect,channels:['instagram'],ids:{instagram:instagram.id},revisions:{instagram:''}};
  const linked = await request(onlyInsta);
  await assert.rejects(request(connect),{status:409});
  assert.equal(db.rows.has('facebook'),false);
  const rev = linked.instagram.revision;
  const next = await request(action('instagram',rev));
  await assert.rejects(request(action('instagram',rev,'disconnect')),{status:409});
  await assert.rejects(request(action('instagram',rev)),{status:409});
  await request(action('instagram',next.instagram.revision,'disconnect'));
  await assert.rejects(request({...onlyInsta,revisions:{instagram:rev}}),{status:409});
  assert.equal(db.rows.size,0);
});

test('Integrações · vínculo ausente, conta trocada e credencial expirada preservam os dados existentes',async()=>{
  const {request,meta} = fixture();
  meta.result = {facebook,instagram:null,notice:'Vincule seu Instagram.'};
  await assert.rejects(request(connect),{status:400});
  const linked = await request(solo);
  assert.equal(linked.facebook.configured,true);
  assert.equal(linked.instagram.configured,false);
  meta.result = {...pair,facebook:{...facebook,id:'9999'}};
  await assert.rejects(request(action('facebook',linked.facebook.revision)),{status:409});
  await assert.rejects(request({...solo,revisions:{facebook:linked.facebook.revision}}),{status:409});
  meta.error = Object.assign(new Error('Graph response '+token),{status:400});
  await assert.rejects(request(action('facebook',linked.facebook.revision)),err=>{
    assert.equal(err.status,502);
    assert.doesNotMatch(err.message,/private-/);
    return true;
  });
  assert.deepEqual(await request(status),linked);
});

test('Integrações · AES-GCM impede a substituição de conta ou canal e a edição do conteúdo',async()=>{
  const {request,meta,db} = fixture();
  const linked = await request(connect);
  const original = db.rows.get('instagram');
  const damaged = Buffer.from(original.sealed_token);
  damaged[damaged.length-1] ^= 1;
  for (const changes of [{remote_id:'3333'},{sealed_token:db.rows.get('facebook').sealed_token},{sealed_token:damaged}]) {
    db.rows.set('instagram',{...original,...changes});
    await assert.rejects(request(action('instagram',linked.instagram.revision)),{status:503});
  }
  assert.equal(meta.calls.length,1);
});

test('Integrações · sessão revogada durante a consulta bloqueia resposta e desfaz alterações',async()=>{
  const {run,request} = fixture();
  const before = await request(status);
  for (const data of [status,discover,connect]) {
    let count = 0;
    await assert.rejects(run(async()=>++count===1?{id:owner}:null,owner,data),{status:401});
    assert.equal(count,2);
    assert.deepEqual(await request(status),before);
  }
  const linked = await request(connect);
  await assert.rejects(run(async db=>db?{id:other}:{id:owner},owner,
    action('instagram',linked.instagram.revision,'disconnect')),{status:401});
  assert.deepEqual(await request(status),linked);
});

test('Integrações · POST do painel até a Meta com transporte e PostgreSQL simulados',async t=>{
  const db = database(), calls = [];
  const env = {DATABASE_URL:'postgresql://test.invalid/fixture',ORBITA_SHOPIFY_SALES:raw,ORBITA_META_KEY:key,VERCEL:''};
  for (const [name,value] of Object.entries(env)) {
    const previous = process.env[name];
    t.after(()=>{ if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    process.env[name] = value;
  }
  const Pool = pg.Pool;
  t.after(()=>{ pg.Pool = Pool; });
  pg.Pool = class {
    on() {}
    query = db.query;
    async connect(){ return {query:db.query,release(){}}; }
  };
  t.mock.method(globalThis,'fetch',async(url,{method,headers,redirect})=>{
    const endpoint = new URL(url);
    calls.push({url,method,headers,redirect});
    if (endpoint.pathname.endsWith('/content_publishing_limit')) return Response.json({data:[{quota_usage:0}]});
    if (endpoint.searchParams.get('fields') === 'id,name,category') return Response.json({...facebook,category:'Loja'});
    return Response.json({id:facebook.id,instagram_business_account:{id:instagram.id,username:instagram.name}});
  });
  const {default:handler} = await import('../api/orbita.mjs?test=fixture');
  const headers = {host:'app.example.invalid',origin:'https://app.example.invalid','sec-fetch-site':'same-origin',
    'content-type':'application/json','x-orbita-account':owner,cookie:'__Host-orbita_session='+'Z'.repeat(43)};
  async function send(data,options={}) {
    const res = {headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.data=JSON.parse(body);}};
    await handler({url:'/api/integrations',method:'POST',headers,body:JSON.stringify(data),...options},res);
    assert.match(res.headers['Cache-Control'],/no-store/);
    assert.doesNotMatch(JSON.stringify(res.data),/private-|sealed/i);
    return res;
  }
  assert.equal((await send(status,{method:'GET'})).statusCode,405);
  assert.equal((await send(status,{headers:{...headers,origin:'https://evil.invalid'}})).statusCode,403);
  assert.equal((await send(status,{headers:{...headers,'sec-fetch-site':'same-site'}})).statusCode,403);
  assert.equal((await send(status,{headers:{...headers,cookie:''}})).statusCode,401);
  assert.equal((await send(status,{headers:{...headers,'x-orbita-account':other}})).statusCode,401);
  assert.equal((await send(status,{headers:{...headers,'content-type':'text/plain'}})).statusCode,415);
  assert.deepEqual(calls,[]);
  const sessions = db.sessions;
  const discovery = await send(discover,{url:'/api/orbita?route=integrations'});
  assert.deepEqual(discovery.data,pair);
  assert.equal(discovery.headers['Cache-Control'],'private, no-store');
  assert.equal(db.sessions,sessions+2);
  const linked = await send(connect);
  assert.equal(linked.statusCode,200);
  assert.equal(db.sessions,sessions+4);
  const checked = await send(action('facebook',linked.data.facebook.revision));
  assert.equal(checked.statusCode,200);
  assert.equal(checked.data.facebook.name,facebook.name);
  const unlinked = await send(action('instagram',checked.data.instagram.revision,'disconnect'));
  assert.equal(unlinked.data.instagram.configured,false);
  assert.equal(unlinked.data.facebook.configured,true);
  assert.equal(calls.length,9);
  for (const call of calls) {
    assert.equal(new URL(call.url).origin,'https://graph.facebook.com');
    assert.doesNotMatch(call.url,/private-/);
    assert.equal(call.method,'GET');
    assert.equal(call.redirect,'error');
    assert.equal(call.headers.Authorization,'Bearer '+token);
  }
});
