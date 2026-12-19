'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const derive = promisify(scrypt);
const scheme = 'scrypt:N=131072,r=8,p=1';
const params = {N:2**17,r:8,p:1,maxmem:192*1024*1024};
const sessionSeconds = 30*24*60*60;
const cookieName = 'orbita_session_43817';
const cookie = (value,age) => cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age;
const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (status,message) => Object.assign(new Error(message),{status});
function sessionKey(header) {
  const match = typeof header === 'string' && header.match(/(?:^|;\s*)orbita_session_43817=([A-Za-z0-9_-]{43})(?:;|$)/);
  return match ? hash(match[1]) : null;
}
function credentials(data,register) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw fail(400,'Envie os dados da conta.');
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (!email || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\u0000-\u001f\u007f]/u.test(email)) {
    throw fail(400,'Informe um e-mail válido.');
  }
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (register && (!name || [...name].length>100 || /[\u0000-\u001f\u007f]/u.test(name))) {
    throw fail(400,'Informe um nome com até 100 caracteres.');
  }
  const password = data.password;
  if (typeof password !== 'string' || [...password].length<12 || [...password].length>128) {
    throw fail(400,'Use uma senha de 12 a 128 caracteres.');
  }
  return {email,name,password};
}

function openAccountStore(directory=path.join(os.homedir(),'Library','Application Support','Orbita')) {
  const dir = path.resolve(directory);
  if ([os.homedir(),os.tmpdir(),path.parse(dir).root].includes(dir)) throw new Error('Escolha uma pasta exclusiva para os dados do Órbita.');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if (!fs.lstatSync(dir).isDirectory()) throw new Error('Pasta de contas inválida.');
  fs.chmodSync(dir,0o700);
  const location = path.join(dir,'accounts.sqlite3');
  const flags = fs.constants.O_CREAT | fs.constants.O_RDWR | fs.constants.O_NOFOLLOW;
  const fd = fs.openSync(location,flags,0o600);
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error('Arquivo de contas inválido.');
    fs.fchmodSync(fd,0o600);
  } finally { fs.closeSync(fd); }

  const db = new DatabaseSync(location);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=4000;
    PRAGMA trusted_schema=OFF;
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      scheme TEXT NOT NULL, salt BLOB NOT NULL, verifier BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS auth_limits (
      bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
  `);

  const accountByEmail = db.prepare('SELECT id,name,email,scheme,salt,verifier FROM accounts WHERE email=?');
  const addAccount = db.prepare('INSERT INTO accounts (id,name,email,scheme,salt,verifier) VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING');
  const addSession = db.prepare('INSERT INTO sessions (token_hash,account_id,expires_at) VALUES (?,?,?)');
  const who = db.prepare('SELECT a.id,a.name,a.email FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?');
  const revoke = db.prepare('DELETE FROM sessions WHERE token_hash=?');
  const expired = db.prepare('DELETE FROM sessions WHERE expires_at<=?');
  const expiredAttempts = db.prepare('DELETE FROM auth_limits WHERE expires_at<=?');
  const attempts = db.prepare('SELECT hits,expires_at FROM auth_limits WHERE bucket=?');
  const increment = db.prepare('INSERT INTO auth_limits (bucket,hits,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1');
  const forget = db.prepare('DELETE FROM auth_limits WHERE bucket=?');
  const dummySalt = randomBytes(16), dummyVerifier = randomBytes(32);
  let inFlight=0;
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result=fn(); db.exec('COMMIT'); return result; }
    catch(error) { db.exec('ROLLBACK'); throw error; }
  }
  function current(header) {
    const key=sessionKey(header);
    return key ? who.get(key,Date.now()) || null : null;
  }
  function throttle(kind,email) {
    const now=Date.now(), until=now+10*60*1000;
    const field=kind+':'+hash(email);
    transaction(()=>{
      expiredAttempts.run(now);
      for(const [bucket,limit] of [['all',80],[field,8]]) {
        const row=attempts.get(bucket);
        if (row?.hits>=limit) {
          throw Object.assign(fail(429,'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.'),{retryAfter:Math.ceil((row.expires_at-now)/1000)});
        }
        increment.run(bucket,until);
      }
    });
    return field;
  }
  function issue(account,oldHeader) {
    const now=Date.now(),token=randomBytes(32).toString('base64url');
    expired.run(now);
    const oldKey=sessionKey(oldHeader);
    if (oldKey) revoke.run(oldKey);
    addSession.run(hash(token),account.id,now+sessionSeconds*1000);
    return {account:{id:account.id,name:account.name,email:account.email},cookie:cookie(token,sessionSeconds)};
  }
  async function authenticate(kind,raw,previousHeader) {
    const registering=kind==='register';
    const {name,email,password}=credentials(raw,registering);
    if (inFlight>=2) throw Object.assign(fail(429,'O Órbita está verificando outros acessos. Tente novamente em instantes.'),{retryAfter:2});
    const field=throttle(kind,email);
    inFlight++;
    const encoded=Buffer.from(password,'utf8');
    let computed;
    try {
      const found=accountByEmail.get(email);
      if(registering && found) throw fail(409,'Este e-mail já está cadastrado neste Mac. Entre com sua senha.');
      const salt=registering ? randomBytes(16) : found?.salt || dummySalt;
      computed=await derive(encoded,salt,32,params);
      if(!registering) {
        const expected=found?.verifier || dummyVerifier;
        const equal=expected.length===computed.length && timingSafeEqual(expected,computed);
        if(!found || found.scheme!==scheme || !equal) throw fail(401,'E-mail ou senha incorretos.');
      }
      return transaction(()=>{
        const account=registering ? {id:randomUUID(),name,email} : found;
        if(registering && !addAccount.run(account.id,name,email,scheme,salt,computed).changes) {
          throw fail(409,'Este e-mail já está cadastrado neste Mac. Entre com sua senha.');
        }
        forget.run(field);
        return issue(account,previousHeader);
      });
    } finally {
      encoded.fill(0);
      if(computed)computed.fill(0);
      inFlight--;
    }
  }
  function logout(header) {
    const key=sessionKey(header);
    if (key) revoke.run(key);
    return {account:null,cookie:cookie('',0)};
  }
  // Only a one-use proof created by the Mac launcher can open this identity.
  db.exec('CREATE TABLE IF NOT EXISTS device_owner (singleton INTEGER PRIMARY KEY CHECK(singleton=1),account_id TEXT NOT NULL REFERENCES accounts(id))');
  const owner=db.prepare('SELECT a.id,a.name,a.email FROM device_owner d JOIN accounts a ON a.id=d.account_id WHERE singleton=1');
  function onDevice(header) {
    return transaction(()=>{
      let user=owner.get();
      if (!user) {
        const id=randomUUID();
        user={id,name:'Neste Mac',email:id+'@device.invalid'};
        addAccount.run(id,user.name,user.email,'local-only',randomBytes(16),randomBytes(32));
        db.prepare('INSERT INTO device_owner VALUES (1,?)').run(id);
      }
      return issue(user,header);
    });
  }
  // A local grant applies to one account ID and one Shopify shop. No HTTP setter.
  db.exec('CREATE TABLE IF NOT EXISTS shopify_sales_readers (account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,domain TEXT NOT NULL)');
  const grant=db.prepare('SELECT domain FROM shopify_sales_readers WHERE account_id=?');
  function salesDomain(id){return grant.get(id)?.domain || null}
  function setSalesAccess(email,domain){
    const account=db.prepare("SELECT id FROM accounts WHERE email=? AND scheme<>'local-only'").get(email.trim().toLowerCase());
    if(!account)throw new Error('Perfil local não encontrado.');
    if(domain===null){
      db.prepare('DELETE FROM shopify_sales_readers WHERE account_id=?').run(account.id);
      return;
    }
    const shop=require('./shopify-auth.cjs').domain(domain);
    if(!shop)throw new Error('Domínio da loja inválido.');
    db.prepare('INSERT INTO shopify_sales_readers(account_id,domain) VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET domain=excluded.domain').run(account.id,shop);
  }
  return {current,authenticate,logout,onDevice,setSalesAccess,salesDomain,isOwner:id=>Boolean(id&&owner.get()?.id===id),close:()=>db.close()};
}

module.exports={openAccountStore,sessionKey};
