'use strict';

// Companion of the published app. Never attach web sessions to the Mac desk.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {randomBytes, randomUUID, createHash, createPublicKey, verify:verifySignature} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const WEB = 'https://orbita-estudio.vercel.app';
const HOST = '127.0.0.1';
const PORT = 43818;
const lifetime = 12 * 60 * 60 * 1000;
const allowed = new Set([
  'macFolder','macApprove','macReject',
  'status', 'conference', 'dictate', 'list', 'history', 'send', 'run', 'cancel', 'reviewGallery', 'image', 'attachment',
  'calendars', 'calendar', 'planned', 'library', 'search', 'note', 'remove',
  'offers', 'saveOffer', 'editOffer', 'importOffers', 'downloadCreative','refreshCreative',
  'learning', 'learnChange', 'feedback', 'researchMode', 'capcut'
]);
// Desktop access is a separate grant over the existing isolated web project.
const desktopActions=new Set(['desktop','prepareDesktop','importDesktop','copyVideo']);
const videoActions = new Set([
  ...desktopActions,
  'list','get','create','update','detach','earlier','later','approve','pause','resume','cancel','emergency','priority','accept','narrate',
  'memoryList','memorySave','memoryDelete','referenceSave','referenceDelete','presetSave','presetDelete',
  'performanceImport','performanceQuery','transfer'
]);
const videoFields = new Set([
  'index','confirmEmpty','confirmDesktop','desktopName','desktopTicket',
  'action','id','revision','hash','message','brand','product','country','campaign','format','variants','duration','preset',
  'assetId','scope','note','settings','projectId','name','base','data','metric'
]);
const uuid = s => typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
const random = () => randomBytes(32).toString('base64url');
const hash = s => createHash('sha256').update(s).digest('hex');
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const localOnly = () => fail(403, 'Esta ação só está disponível no painel local. Abra “Abrir Orbita.command” no Mac.');
const unavailable = 'Reabra a conexão pelo painel do Órbita e confirme neste Mac.';

function webDirectory(directory) {
  const base = path.join(os.homedir(), 'Library', 'Application Support', 'Orbita');
  const dir = path.resolve(directory || process.env.ORBITA_WEB_DIR || path.join(base, 'Web'));
  fs.mkdirSync(dir, {recursive:true, mode:0o700});
  if (fs.lstatSync(dir).isSymbolicLink() ||
      [base, process.env.ORBITA_DATA_DIR].some(p => p && fs.existsSync(p) && fs.realpathSync(p) === fs.realpathSync(dir)) ||
      fs.existsSync(path.join(dir, 'conexoes.json')) || fs.existsSync(path.join(dir, 'accounts.sqlite3'))) {
    throw Error('O painel web precisa de uma pasta própria.');
  }
  for (const file of ['conversas', 'conversas/mesa.sqlite3', 'conversas/codex', 'titular', 'pareamentos.sqlite3', 'CAPCUT']) {
    const info = fs.lstatSync(path.join(dir, file), {throwIfNoEntry:false});
    if (info && (info.isSymbolicLink() || (info.isFile() && info.nlink !== 1))) throw Error('A pasta precisa ser privada.');
  }
  return dir;
}

function decode(value, size) {
  if (typeof value !== 'string' || !/^[\w-]+$/.test(value)) fail(403, unavailable);
  const bytes = Buffer.from(value, 'base64url');
  if (bytes.length !== size || bytes.toString('base64url') !== value) fail(403, unavailable);
  return bytes;
}

function browserKey(spki) {
  const keyBytes = decode(spki, 91);
  let key;
  try { key = createPublicKey({key:keyBytes, type:'spki', format:'der'}); } catch {}
  if (key?.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails.namedCurve !== 'prime256v1' ||
      !key.export({type:'spki',format:'der'}).equals(keyBytes)) fail(403, unavailable);
  return key;
}

function ownerId(directory) {
  const file = path.join(directory, 'titular');
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomUUID(), {mode:0o600, flag:'wx'});
  const id = fs.readFileSync(file, 'utf8').trim();
  if (!uuid(id)) throw Error('Perfil local indisponível.');
  return id;
}

async function body(req, max, form = false) {
  const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== (form ? 'application/x-www-form-urlencoded' : 'application/json'))
    fail(415, 'Formato de solicitação inválido.');
  const tooLarge = () => fail(413, 'O conteúdo excede o limite para esta operação.');
  if (Number(req.headers['content-length']) > max) tooLarge();
  const parts = [];
  let length = 0;
  for await (const part of req) {
    length += part.length;
    if (length > max) tooLarge();
    parts.push(part);
  }
  const raw = Buffer.concat(parts).toString();
  if (form) return new URLSearchParams(raw);
  let data;
  try { data = JSON.parse(raw); } catch {}
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Envie um objeto JSON válido.');
  return data;
}

// Only local HTML ever sees a challenge. A top-level, user-activated form
// navigation issues a different, single-use code to the fixed web origin.
function page(res, challenge, code, libraryOnly=false, macOnly=false) {
  const nonce = random();
  res.writeHead(200, {
    'Content-Type':'text/html; charset=utf-8',
    'X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'"
  });
  res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar o Codex · Órbita</title>
<style nonce="${nonce}">
:root{color-scheme:light dark;--bg:#f5f8f6;--paper:white;--line:#dbe4de;--ink:#172d24;--muted:#52665c;--green:#08634c;--on:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#101714;--paper:#19251f;--line:#31423a;--ink:#edf6f1;--muted:#b2c7bb;--green:#8edbbd;--on:#10261c}}
body{margin:0;display:grid;min-height:100dvh;place-items:center;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:376px;margin:16px;padding:clamp(22px,6vw,36px);border-radius:18px;background:var(--paper);border:1px solid var(--line)}
header{display:flex;align-items:center;gap:8px;font-size:19px;font-weight:650;letter-spacing:-.04em}
svg,b{color:var(--green)}h1{font-size:26px;letter-spacing:-.04em;line-height:1.2;margin:26px 0 12px}
p{color:var(--muted);margin:12px 0;overflow-wrap:anywhere}
label{display:flex;gap:10px;cursor:pointer;font-weight:600}input[type=checkbox]{width:18px;height:18px;accent-color:var(--green);margin:2px 0;flex:none}
form p{font-size:13px;margin:5px 0 20px 28px}
form{margin-top:22px}button{width:100%;padding:13px;font:inherit;font-weight:600;border-radius:9px;border:0;cursor:pointer;background:var(--green);color:var(--on)}
button:disabled{opacity:.55;cursor:default}button+button{background:transparent;color:var(--muted);margin-top:4px}button:focus-visible{outline:2px solid var(--green);outline-offset:2px}
@media(max-height:670px){main{padding:20px 24px;margin:8px}h1{margin:14px 0 8px}p{margin:8px 0}form{margin-top:16px}form p{margin-bottom:12px}button{padding:10px}}
</style><main><header><svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="14" cy="14" r="10"/><ellipse cx="14" cy="14" rx="16" ry="4" transform="rotate(-42 14 14)"/></svg>Órbita</header>
${code ? `<h1>Conexão autorizada</h1><p id="message">Volte ao painel do Órbita.</p>
<script nonce="${nonce}">
const panel = window.opener;
window.opener = null;
if (panel && !panel.closed) {
  panel.postMessage({type:'orbita:pair',code:'${code}'}, '${WEB}');
  window.close();
} else document.querySelector('#message').textContent = 'Abra o painel e peça para conectar novamente.';
</script>` : `${macOnly?`<h1>Permitir Meu Mac?</h1>
<p>O Mestre em <b>${new URL(WEB).host}</b> poderá preparar ações neste Mac. Confira os passos e confirme cada pedido no chat antes da execução.</p>
<p>Você pode abrir apps e sites, consultar o sistema, organizar arquivos pessoais e preparar uma edição no CapCut. O histórico fica neste Mac.</p>
<p>Use apenas atalhos de confiança na pasta Órbita do app Atalhos. Ao confirmar um atalho, ele poderá agir em outros apps.</p>
<p>A permissão vale só para este navegador. Para revogar, abra Conexões → Meu Mac ou desconecte o navegador.</p>`:libraryOnly?`<h1>Permitir a Biblioteca da Meta?</h1>
<p>O Minerador do <b>${new URL(WEB).host}</b> poderá abrir o Chrome neste Mac para consultar anúncios e atualizar criativos quando você pedir. Ele usa uma janela separada do seu perfil pessoal.</p>
<p>Essa autorização vale para o navegador já conectado. As permissões de vendas e voz continuam iguais.</p>`:`<h1>Usar o Codex deste Mac?</h1>
<p>Você permite que <b>${new URL(WEB).host}</b> envie pedidos ao Codex e acesse as conversas deste painel.</p>
<p>Os pedidos usam os limites do seu Codex. O painel não recebe controle geral do Mac nem permissão para publicar nas suas redes.</p>`}
<form method="post" action="/confirmar" autocomplete="off">
<input type="hidden" name="challenge" value="${challenge}" disabled>
${macOnly?'<button disabled type="submit">Permitir Meu Mac</button>':libraryOnly?'<button disabled type="submit">Permitir a Biblioteca da Meta</button>':`<label><input type="checkbox" name="remember" value="1">Reconectar automaticamente neste navegador</label>
<p>Reconecta após reiniciar o Mac, até você sair ou desconectar. Com sua conta, também permite editar vídeos escolhidos neste navegador. Desmarcado, vale por até 12 horas nesta aba.</p>
<label><input type="checkbox" name="voice" value="1" disabled>Permitir narração com ElevenLabs</label>
<p>Requer conta e reconexão automática. As falas vão ao ElevenLabs e usam seus créditos. A chave fica no Mac. Desconecte para revogar.</p>
<label><input type="checkbox" name="library" value="1" disabled>Permitir a Biblioteca da Meta</label>
<p>Com sua conta e reconexão automática, o Minerador pode abrir o Chrome neste Mac para pesquisar anúncios e atualizar criativos. Usa uma janela separada, sem o seu perfil pessoal.</p>
<button disabled type="submit">Conectar neste Mac</button>`}<button type="button">Cancelar</button>
</form><p id="message" role="status"></p>
<script nonce="${nonce}">
const form = document.querySelector('form'), connect = form.querySelector('button');
form.elements.remember?.addEventListener('change', () => {
  for(const option of [form.elements.voice,form.elements.library]){
    option.disabled = !form.elements.remember.checked;
    if(option.disabled)option.checked = false;
  }
});
if (window.opener && !window.opener.closed) connect.disabled = false;
else document.querySelector('#message').textContent = 'Inicie a conexão pelo botão do painel do Órbita.';
connect.addEventListener('click', event => {
  if (!event.isTrusted || (navigator.userActivation && !navigator.userActivation.isActive)) return event.preventDefault();
  form.elements.challenge.disabled = false;
});
form.addEventListener('submit', event => {
  if (!event.isTrusted || form.elements.challenge.disabled || event.submitter !== connect) event.preventDefault();
});
document.querySelector('button[type=button]').onclick = () => window.close();
</script>`}
</main></html>`);
}

function companion({directory, macOptions={}, createLibrary=require('./meta-browser.cjs').createLibrary, salesDirectory=process.env.ORBITA_DATA_DIR||path.join(os.homedir(),'Library','Application Support','Orbita'), createBridge = require('./codex-bridge.cjs').createBridge, now = Date.now} = {}) {
  const customDirectory=!!(directory||process.env.ORBITA_WEB_DIR);
  directory = webDirectory(directory);
  const guestId = ownerId(directory);
  const desk = require('./mesa.cjs').createDesk({
    directory, createBridge, library:null, store:null, voiceDirectory:salesDirectory,
    schedulerOptions:{intervalMs:0, meta:{}},
    macOptions:{home:customDirectory?directory:os.homedir(),...macOptions}
  });
  // Only the public half of a browser key survives a restart. No reusable bearer on disk.
  const database = path.join(directory, 'pareamentos.sqlite3');
  const devices = new DatabaseSync(database);
  fs.chmodSync(database, 0o600);
  devices.exec('CREATE TABLE IF NOT EXISTS browsers (device TEXT PRIMARY KEY, owner TEXT NOT NULL, spki TEXT NOT NULL)');
  devices.exec('CREATE TABLE IF NOT EXISTS sales_readers (device TEXT PRIMARY KEY REFERENCES browsers(device) ON DELETE CASCADE, domain TEXT NOT NULL)');
  devices.exec('CREATE TABLE IF NOT EXISTS voice_grants (device TEXT PRIMARY KEY REFERENCES browsers(device) ON DELETE CASCADE)');
  devices.exec('CREATE TABLE IF NOT EXISTS library_grants (device TEXT PRIMARY KEY REFERENCES browsers(device) ON DELETE CASCADE)');
  devices.exec('CREATE TABLE IF NOT EXISTS mac_grants (device TEXT PRIMARY KEY REFERENCES browsers(device) ON DELETE CASCADE, grant_id TEXT NOT NULL UNIQUE)');
  const macGrant=devices.prepare('SELECT grant_id FROM mac_grants JOIN browsers USING(device) WHERE device=? AND owner=?');
  const macFor=session=>session.device&&session.id!==guestId?macGrant.get(session.device,session.id)?.grant_id:undefined;
  const macSignals=new Map();
  function revokeMac(session){
    const grant=macFor(session);
    if(!grant)return;
    devices.prepare('DELETE FROM mac_grants WHERE device=?').run(session.device);
    macSignals.get(grant)?.abort();macSignals.delete(grant);
    desk.revokeMac(grant);
  }
  const libraryGrant=devices.prepare('SELECT 1 FROM library_grants JOIN browsers USING(device) WHERE device=? AND owner=?');
  const voiceGrant=devices.prepare('SELECT 1 FROM voice_grants JOIN browsers USING(device) WHERE device=? AND owner=?');
  const registeredBrowser=devices.prepare('SELECT 1 FROM browsers WHERE device=? AND owner=?');
  const grant=devices.prepare('SELECT domain FROM sales_readers JOIN browsers USING(device) WHERE device=? AND owner=?');
  const readShop=require('./conexoes.cjs').shopifyReader(salesDirectory);
  function salesAccess(session){
    if(!session.device||session.id===guestId)localOnly();
    const domain=grant.get(session.device,session.id)?.domain;
    if(!domain)localOnly();
    const store=readShop(domain);
    if(!store)fail(403,'A conexão da loja mudou. Confira a Shopify no painel local.');
    return {store,domain};
  }
  const challenges = new Map(), codes = new Map(), sessions = new Map(), proofs = new Map();
  function prune() {
    for (const map of [challenges, codes, sessions, proofs])
      for (const [key, item] of map) if (item.expires <= now()) map.delete(key);
  }
  function issue(map, ms, details = {}) {
    if (map.size >= 64) fail(429, 'Aguarde um momento antes de conectar novamente.');
    const value = random();
    map.set(hash(value), {...details, expires:now()+ms});
    return value;
  }
  function consume(map, value) {
    if (typeof value !== 'string' || !/^[\w-]{43}$/.test(value)) fail(403, unavailable);
    const key = hash(value), item = map.get(key);
    map.delete(key);
    if (!item || item.expires <= now()) fail(403, unavailable);
    return item;
  }
  function startSession(id, deviceId) {
    const device = deviceId && hash(deviceId);
    if (device) {
      const existing = [...sessions].filter(([,s]) => s.device === device);
      if (existing.length >= 12) sessions.delete(existing[0][0]);
    }
    const token = issue(sessions, lifetime, {id, device});
    return {token, deviceId, account:{id, name:'Neste Mac', email:id+'@device.invalid', device:true}};
  }

  const server = http.createServer({requestTimeout:60000, headersTimeout:10000}, async (req, res) => {
    const {headers:h, method, url} = req;
    const authority = HOST + ':' + req.socket.localPort;
    const json = (status, data) => {
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Vary','Origin');
    try {
      prune();
      if (h.host !== authority || req.headersDistinct.host.length !== 1) fail(403, 'Endereço local inválido.');
      const macPrefix=/^\/meu-mac\?device=([0-9a-f]{20})$/.exec(url)?.[1];
      if (url === '/conectar' || url === '/biblioteca' || url === '/confirmar' || macPrefix) {
        if (url !== '/confirmar' && method === 'GET') {
          if ((h['sec-fetch-mode'] && h['sec-fetch-mode'] !== 'navigate') ||
              (h['sec-fetch-dest'] && h['sec-fetch-dest'] !== 'document')) fail(403, unavailable);
          const libraryOnly=url==='/biblioteca';
          let macDevice;
          if(macPrefix){
            const rows=devices.prepare('SELECT device FROM browsers WHERE substr(device,1,20)=? AND owner<>?').all(macPrefix,guestId);
            if(rows.length!==1)fail(403,unavailable);
            macDevice=rows[0].device;
          }
          return page(res,issue(challenges,5*60000,{libraryOnly,macDevice}),null,libraryOnly,!!macDevice);
        }
        // WebKit omits Sec-Fetch-User even for a trusted click. The nonce is
        // still disabled until actual user activation in the local document.
        const activated = h['sec-fetch-user'] === '?1' ||
          (!h['sec-fetch-user'] && /Version\/\S+ Safari\//.test(h['user-agent'] || ''));
        if (url !== '/confirmar' || method !== 'POST' || h.origin !== 'http://'+authority ||
            h['sec-fetch-site'] !== 'same-origin' || h['sec-fetch-mode'] !== 'navigate' ||
            h['sec-fetch-dest'] !== 'document' || !activated) fail(403, unavailable);
        const form = await body(req, 256, true);
        const {libraryOnly,macDevice}=consume(challenges, form.get('challenge'));
        if(macDevice)return page(res,null,issue(codes,90000,{macDevice}));
        if(libraryOnly)return page(res,null,issue(codes,90000,{libraryOnly:true}));
        const remember=form.get('remember')==='1';
        return page(res, null, issue(codes, 90000, {remember,voice:remember&&form.get('voice')==='1',library:remember&&form.get('library')==='1'}));
      }

      const health = url === '/health';
      if (h.origin !== WEB && !(health && method === 'GET' && !h.origin)) fail(403,'Origem não autorizada.');
      if (h.origin === WEB) {
        res.setHeader('Access-Control-Allow-Origin', WEB);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, X-Orbita-Account'+
          (url==='/api/capcut/upload'?', X-Orbita-Project, X-Orbita-Kind, X-Orbita-Name':''));
        if (method === 'OPTIONS') {
          if (h['access-control-request-private-network'] === 'true')
            res.setHeader('Access-Control-Allow-Private-Network','true');
          res.writeHead(204); res.end(); return;
        }
      }
      if (health && method === 'GET') return json(200, {service:'orbita-codex-web'});
      if (method !== 'POST') fail(405, 'Método não permitido.');
      if (url === '/pair' || url === '/challenge' || url === '/resume') {
        const {code, accountId, publicKey, deviceId, challenge, signature} = await body(req, 2048);
        if (accountId !== null && (!uuid(accountId) || accountId.toLowerCase() === guestId))
          fail(400, 'Conta inválida. Atualize o painel e tente novamente.');
        const id = accountId?.toLowerCase() || guestId;
        if (url === '/pair') {
          const consent=consume(codes, code);
          if(consent.libraryOnly||consent.macDevice)fail(403,unavailable);
          if (!consent.remember || !publicKey) return json(200, startSession(id));
          browserKey(publicKey);
          const handle = random();
          const device=hash(handle);
          devices.prepare('INSERT INTO browsers VALUES (?, ?, ?)').run(device, id, publicKey);
          // Only the one-time local confirmation can grant paid voice access.
          // A flag in a web POST, a remembered guest or an account ID cannot.
          if (consent.voice && id!==guestId)
            devices.prepare('INSERT INTO voice_grants(device) VALUES (?)').run(device);
          if (consent.library && id!==guestId)
            devices.prepare('INSERT INTO library_grants(device) VALUES (?)').run(device);
          return json(200, startSession(id, handle));
        }
        decode(deviceId, 32);
        const device = hash(deviceId);
        const registered = devices.prepare('SELECT spki FROM browsers WHERE device=? AND owner=?').get(device, id);
        if (!registered) fail(403, unavailable);
        if (url === '/challenge') return json(200, {challenge:issue(proofs, 60000, {device, id})});
        const proof = consume(proofs, challenge);
        const signed = Buffer.from(JSON.stringify(['orbita-codex-v1', WEB, deviceId, accountId, challenge]));
        if (proof.device !== device || proof.id !== id ||
            !verifySignature('sha256', signed, {key:browserKey(registered.spki), dsaEncoding:'ieee-p1363'}, decode(signature, 64)))
          fail(403, unavailable);
        return json(200, startSession(id, deviceId));
      }

      const match = /^Bearer ([\w-]{43})$/.exec(h.authorization || '');
      const key = match && hash(match[1]), session = sessions.get(key);
      const verify = () => {
        if (!session || session.expires <= now() || sessions.get(key)!==session ||
            h['x-orbita-account'] !== session.id || req.headersDistinct.authorization.length !== 1)
          fail(401, 'A sessão terminou. Conecte o Codex deste Mac novamente.');
      };
      if (!session) {
        // Only these 401s are safe to retry automatically, including non-idempotent operations.
        res.setHeader('Access-Control-Expose-Headers','X-Orbita-Reconnect');
        res.setHeader('X-Orbita-Reconnect','1');
      }
      verify();
      if (url === '/logout') {
        if (session.device) {
          revokeMac(session);
          devices.prepare('DELETE FROM library_grants WHERE device=?').run(session.device);
          devices.prepare('DELETE FROM voice_grants WHERE device=?').run(session.device);
          devices.prepare('DELETE FROM sales_readers WHERE device=?').run(session.device);
          devices.prepare('DELETE FROM browsers WHERE device=?').run(session.device);
          for (const map of [sessions, proofs])
            for (const [k,s] of map) if (s.device === session.device) map.delete(k);
        }
        sessions.delete(key);
        if (![...sessions.values()].some(s => s.id === session.id)) desk.stop(session.id);
        return json(200, {account:null});
      }
      const verifyVideo=()=>{
        verify();
        return !!(session.device && session.id!==guestId && registeredBrowser.get(session.device,session.id));
      };
      const verifyEditor=()=>{
        if(!verifyVideo())fail(403,'Entre na sua conta e ative a reconexão automática neste navegador para editar vídeos.');
      };
      if(url==='/api/capcut/upload'){
        verifyEditor();
        if(h['content-type']!=='application/octet-stream'||h['content-encoding'])fail(415,'Anexe o arquivo original.');
        if(!Number(h['content-length'])||Number(h['content-length'])>250*1024*1024)fail(413,'Confira o tamanho do arquivo.');
        if(!uuid(h['x-orbita-project']) || ['x-orbita-project','x-orbita-kind','x-orbita-name'].some(k=>req.headersDistinct[k]?.length!==1))
          fail(400,'Confira o projeto, o nome e o tipo de arquivo.');
        const result=await desk.capcut.upload(session.id,req,verifyEditor);
        verifyEditor();
        return json(200,result);
      }
      if(url==='/api/capcut/download'){
        verifyEditor();
        const {id,file}=await body(req,2048);
        verifyEditor();
        if(!uuid(id)||typeof file!=='string')fail(400,'Selecione o arquivo de uma exportação.');
        const monitor=setInterval(()=>{
          try{verifyEditor()}catch{res.destroy()}
        },500);
        try{return await desk.capcut.download(session.id,{id,file},res,verifyEditor)}
        finally{clearInterval(monitor)}
      }
      const op = /^\/api\/desk\/([a-zA-Z]+)$/.exec(url)?.[1];
      if(op==='macAccess'){
        const data=await body(req,256);
        verifyEditor();
        if(Object.keys(data).length!==1)fail(400,'Confirme a alteração de Meu Mac.');
        if(data.disable===true)revokeMac(session);
        else{
          const consent=consume(codes,data.code);
          if(consent.macDevice!==session.device)fail(403,unavailable);
          devices.prepare('INSERT OR IGNORE INTO mac_grants(device,grant_id) VALUES (?,?)').run(session.device,randomUUID());
        }
        return json(200,{mac:!!macFor(session)});
      }
      if(op==='libraryAccess'){
        const {code,disable}=await body(req,256);
        verifyEditor();
        if(disable===true)devices.prepare('DELETE FROM library_grants WHERE device=?').run(session.device);
        else {
          if(!consume(codes,code).libraryOnly)fail(403,unavailable);
          devices.prepare('INSERT OR IGNORE INTO library_grants(device) VALUES (?)').run(session.device);
        }
        return json(200,{metaLibrary:!!libraryGrant.get(session.device,session.id)});
      }
      if(op==='metrics'){
        const {range}=await body(req,1024);
        verify();
        const {store,domain}=salesAccess(session);
        const controller=new AbortController();
        res.once('close',()=>controller.abort());
        const result=await require('./mesa.cjs').dashboardMetrics(store,range,controller.signal);
        verify();
        if(salesAccess(session).store!==store||result.source&&result.source!=='Shopify')localOnly();
        if(result.sales)result.shopifyHandle=domain.split('.')[0];
        return json(200,result);
      }
      if (!allowed.has(op)) localOnly();
      if(op==='capcut')verifyEditor();
      const data = await body(req, op === 'send' || op === 'importOffers' ? 36*1024*1024 : op==='capcut'? 1600*1024 : op==='dictate'? 8*1024*1024 : 65536);
      verify();
      if(op==='dictate'){
        const controller=new AbortController();
        res.once('close',()=>{if(!res.writableEnded)controller.abort()});
        const result=await desk.handle(session.id,op,data,undefined,controller.signal,verify);
        verify();
        return json(200,result);
      }
      if (op === 'downloadCreative') {
        // Resolve an ID only in this user's isolated web store. No arbitrary URLs or Mac paths.
        const controller = new AbortController();
        res.once('close', () => controller.abort());
        const file = await desk.verifiedCreative(session.id, data.id, controller.signal);
        verify();
        res.writeHead(200, {'Content-Type':file.mime, 'Content-Length':file.bytes.length,
          'Access-Control-Expose-Headers':'Content-Disposition',
          'Content-Disposition':'attachment; filename="'+file.filename+'"'});
        return res.end(file.bytes);
      }
      // Keep the local account session (desk argument four) empty. Capture a
      // grant generation so revoking and re-enabling cannot resume old work.
      const grant=macFor(session);
      const verifyMac=()=>!!(grant&&verifyVideo()&&macFor(session)===grant);
      const requireMac=()=>{
        if(!verifyMac())fail(403,'Ative Meu Mac em Conexões para revisar e executar este pedido no Mac.');
      };
      const autoTimeline=()=>{
        if(!verifyMac())return false;
        try{return fs.readFileSync(path.join(directory,'timeline-automatica'),'utf8')===hash('timeline:'+grant)}
        catch{return false}
      };
      const access={grant,verifyMac,requireMac,autoTimeline,browser:session.device&&hash('mac:'+session.device)};
      if(['macFolder','macApprove','macReject'].includes(op))requireMac();
      const canMine=()=>{
        verify();
        return !!(session.device && session.id!==guestId && libraryGrant.get(session.device,session.id));
      };
      const authorizeLibrary=()=>{
        if(!canMine())fail(403,'Use o painel local ou abra Conexões e selecione “Permitir a Biblioteca da Meta” para consultar anúncios neste Mac.');
      };
      const withLibrary=async operation=>{
        authorizeLibrary();
        const context=createLibrary({cacheDir:path.join(directory,'leituras-meta',require('node:crypto').createHash('sha256').update(session.id).digest('hex'))});
        const scoped={};
        for(const name of ['scan','search','refresh'])scoped[name]=async(...args)=>{
          authorizeLibrary();
          const value=await context[name](...args);
          authorizeLibrary();
          return value;
        };
        try{
          const result=await operation(scoped);
          authorizeLibrary();
          return result;
        }finally{await context.close()}
      };
      if(op==='refreshCreative'){
        authorizeLibrary();
        if(Object.keys(data).some(k=>k!=='id')||!/^([1-9]\d{0,39})$/.test(String(data.id)))fail(400,'Escolha um anúncio da lista.');
        const controller=new AbortController();
        res.once('close',()=>controller.abort());
        const updated=await desk.handle(session.id,op,{id:data.id},undefined,controller.signal,undefined,undefined,undefined,undefined,withLibrary);
        authorizeLibrary();
        return json(200,updated);
      }
      if (op === 'send') {
        if (typeof data.message !== 'string') fail(400, 'Confira sua mensagem.');
        if(data.agent==='CapCut'||Object.hasOwn(data,'capcutId'))verifyEditor();
        data.openLibrary = data.openLibrary===true &&
          ['Mestre','Automático','Pesquisa de produto'].includes(data.agent||'Automático');
        if(data.openLibrary)authorizeLibrary();
      }
      // Recheck on every invocation, including work queued before logout or
      // revocation. Never give the web desk a Mac session (fourth argument).
      const verifyVoice=()=>{
        verify();
        return !!(session.device && session.id!==guestId && voiceGrant.get(session.device,session.id));
      };
      const desktop=op==='capcut'&&(desktopActions.has(data.action)||Object.hasOwn(data,'confirmDesktop'));
      let signal;
      if(op==='conference'){
        const controller=new AbortController();
        res.once('close',()=>{if(!res.writableEnded)controller.abort()});
        signal=controller.signal;
      }
      if(op==='capcut'){
        verifyEditor();
        if(!videoActions.has(data.action)||Object.keys(data).some(k=>!videoFields.has(k)))localOnly();
        if(desktop){
          requireMac();
          if(!macSignals.has(grant))macSignals.set(grant,new AbortController());
          const aborted=new AbortController();
          res.once('close',()=>{if(!res.writableEnded)aborted.abort()});
          signal=AbortSignal.any([aborted.signal,macSignals.get(grant).signal]);
        }
        if(data.action==='narrate'&&!verifyVoice())fail(403,'Autorize o ElevenLabs na conexão deste Mac para gerar a voz.');
      }
      const result = await desk.handle(session.id, op, data, undefined, signal, verify, verifyVoice, verifyVideo,session.device, data.openLibrary===true?withLibrary:undefined,access);
      verify();
      if(op==='capcut'){
        verifyEditor();
        if(desktop)requireMac();
        if(data.action==='list'){
          const original=result.capabilities||{};
          result.capabilities={web:true,transfer:directory===path.join(salesDirectory,'Web'),transcription:!!original.transcription,voice:verifyVoice()};
          if(verifyMac())for(const name of ['desktopAccess','installed','controller','capture','accessibility','version','running','issue']){
            if(Object.hasOwn(original,name))result.capabilities[name]=original[name];
          }
        }
      }
      if (op === 'planned') return json(200, {items:result.items, routines:result.routines, destinations:{}});
      if (op === 'status') {
        return json(200, {ready:result.ready, dictation:result.dictation, models:result.models, agents:result.agents, copySquad:result.copySquad, chats:result.chats,
          message:result.message, mac:verifyMac(), macAvailable:verifyVideo(), metaLibrary:canMine(), meta:{instagram:false,facebook:false}, shopifyCatalog:false});
      }
      // Redact the host's details outside the authorized browser.
      function visible(run){
        if(!run?.macBrowser&&!run?.mac)return run;
        const {macBrowser,...out}=run;
        if(macBrowser!==access.browser||!verifyMac()){
          out.events=[];delete out.error;
          out.tasks=out.tasks.map(({voice,...t})=>({...t,text:''}));
          out.mac={state:'hidden',steps:[],notice:'Abra o navegador autorizado em Meu Mac para consultar este resultado.'};
        }
        return out;
      }
      if(op==='history')return json(200,{...result,runs:result.runs.map(visible)});
      if(['run','send','cancel','macApprove','macReject'].includes(op))return json(200,visible(result));
      return json(200, result);
    } catch (e) {
      if (!res.headersSent) json(e.status || 500, {error:e.status ? e.message : 'Não foi possível concluir o pedido neste Mac.'});
      else res.destroy();
    }
  });
  async function close() {
    for(const c of macSignals.values())c.abort();
    macSignals.clear();
    challenges.clear(); codes.clear(); sessions.clear(); proofs.clear();
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    await Promise.all([closed, desk.close()]);
    devices.close();
  }
  return {server, close};
}

module.exports = {companion};
if (require.main === module) {
  // Keep only the environment needed by the local ChatGPT login and Node.
  const keep = new Set(['HOME','PATH','USER','LANG','TMPDIR','CODEX_HOME','ORBITA_WEB_DIR','ORBITA_DATA_DIR']);
  for (const key of Object.keys(process.env)) if (!keep.has(key)) delete process.env[key];
  process.umask(0o077);
  try {
    const app = companion();
    let exiting = false;
    const stop = async () => {
      if (exiting) return;
      exiting = true;
      await app.close();
    };
    process.once('SIGINT',stop);
    process.once('SIGTERM',stop);
    app.server.once('error', async err => {
      console.error(err.code === 'EADDRINUSE' ? 'A porta 43818 já está em uso.' : 'Não consegui iniciar a conexão local.');
      process.exitCode = 1;
      await stop();
    });
    app.server.listen(PORT, HOST, () => console.log('Conector do Órbita disponível neste Mac.'));
  } catch {
    console.error('Não consegui abrir o espaço separado do Órbita Web. Confira a pasta e as permissões.');
    process.exitCode = 1;
  }
}
