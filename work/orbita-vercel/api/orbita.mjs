import { openCloudAccounts } from '../lib/cloud-accounts.mjs';

import { createCloudSales } from '../lib/cloud-sales.mjs';
import { createCloudIntegrations } from '../lib/cloud-integrations.mjs';
import { discoverMeta } from '../lib/meta-discovery.cjs';

const sales=createCloudSales(process.env.ORBITA_SHOPIFY_SALES);
const routes = new Map([
  ['/api/integrations','integrations'],
  ['/api/sales','sales'],
  ['/api/art-direction','art-direction'],
  ['/api/image-review','image-review'],
  ['/api/account','account'], ['/api/account/register','register'],
  ['/api/account/login','login'], ['/api/account/logout','logout'],
  ['/api/status','status'], ['/api/chat','chat'], ['/api/compose','compose'],
  ['/api/design','design'], ['/api/research','research'], ['/api/image','image'],
  ['/api/specialist','specialist']
]);
const agents = new Set(['chat','compose','design','research','art-direction','image','image-review','specialist']);
const failure = (status,message) => Object.assign(new Error(message),{status});
const database = process.env.DATABASE_URL || process.env.POSTGRES_URL;
let accountStore;
let integrations;

function store() {
  // Authentication remains separately diagnosable when the deployment hasn't linked Storage.
  if (!database) throw failure(503,'O banco de contas do Órbita está indisponível.');
  accountStore ||= openCloudAccounts(database);
  return accountStore;
}

function bodyFrom(req, maxBytes) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '') || req.headers['content-encoding']) {
    throw failure(415,'Envie os dados em JSON sem compressão.');
  }
  if (Number(req.headers['content-length']) > maxBytes) throw failure(413,'O pedido excede o tamanho aceito.');
  let body = req.body;
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  const encoded = typeof body === 'string' ? body : JSON.stringify(body ?? null);
  if (Buffer.byteLength(encoded,'utf8') > maxBytes) throw failure(413,'O pedido excede o tamanho aceito.');
  if (typeof body === 'string') {
    try { body = JSON.parse(encoded); }
    catch { throw failure(400,'O JSON enviado é inválido.'); }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw failure(400,'Os dados enviados são inválidos.');
  return body;
}

export default async function handler(req,res) {
  function json(code,value) {
    if (res.writableEnded || res.destroyed) return;
    res.statusCode=code;
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.end(JSON.stringify(value));
  }
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  try {
    const host=req.headers.host || '';
    if (!/^[a-z0-9][a-z0-9.:-]*$/i.test(host)) throw failure(403,'Origem não autorizada.');
    const origin='https://'+host;
    const url=new URL(req.url,origin);
    const route=routes.get(url.pathname) || (url.pathname==='/api/orbita' && (req.query?.route || url.searchParams.get('route')));
    if (!route || ![...routes.values()].includes(route)) throw failure(404,'Página não encontrada.');
    const cookie=req.headers.cookie;
    if (req.headers.origin && req.headers.origin!==origin) throw failure(403,'Origem não autorizada.');
    if (route==='account' || route==='status') {
      if (req.method!=='GET') throw failure(405,'Método não permitido.');
      if (route==='status') {
        const account=database ? await store().current(cookie) : null;
        return json(200,{service:'orbita-web',accountRequired:true,authenticated:Boolean(account),
          ready:false,provider:'codex',requiresMac:true,message:'Conecte o Codex neste Mac para usar os agentes.'});
      }
      return json(200,{account:await store().current(cookie)});
    }
    if (req.method!=='POST') throw failure(405,'Método não permitido.');
    if (req.headers.origin!==origin || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')) {
      throw failure(403,'Envie o pedido pelo painel do Órbita.');
    }
    const accounts=store();
    if(route==='integrations'){
      res.setHeader('Cache-Control','private, no-store');
      const data=bodyFrom(req,12288);
      integrations ||= createCloudIntegrations(process.env.ORBITA_SHOPIFY_SALES,process.env.ORBITA_META_KEY,
        {transaction:accounts.transaction,discoverMeta});
      const current=client=>accounts.current(cookie,client);
      return json(200,await integrations(current,req.headers['x-orbita-account'],data));
    }
    if(route==='sales'){
      res.setHeader('Cache-Control','private, no-store');
      const data=bodyFrom(req,1024);
      const current=()=>accounts.current(cookie);
      const result=await sales(current,req.headers['x-orbita-account'],data);
      return json(200,result);
    }
    if (!agents.has(route)) {
      const data=bodyFrom(req,8192);
      let result;
      if (route==='logout') {
        if (Object.keys(data).length) throw failure(400,'Os dados da conta são inválidos.');
        const current=await accounts.current(cookie);
        if (current && current.id!==req.headers['x-orbita-account']) throw failure(401,'A sessão nesta aba mudou.');
        result=await accounts.logout(cookie);
      } else {
        const address=typeof req.headers['x-vercel-forwarded-for']==='string' ? req.headers['x-vercel-forwarded-for'].split(',')[0].trim() : req.socket?.remoteAddress;
        result=await accounts.authenticate(route,data,cookie,address);
      }
      res.setHeader('Set-Cookie',result.cookie);
      return json(route==='register' ? 201 : 200,{account:result.account});
    }
    const account=await accounts.current(cookie);
    if (!account || req.headers['x-orbita-account']!==account.id) throw failure(401,'Entre na conta do Órbita para usar os agentes.');
    // Old tabs may still call cloud endpoints. Never forward these requests or fall back to API billing.
    throw failure(410,'Esta versão usa o Codex no Mac. Recarregue o Órbita e clique em Conectar Codex.');
  } catch(error) {
    const status=error.status || 500;
    if (error.retryAfter && !res.headersSent) res.setHeader('Retry-After',String(error.retryAfter));
    if (status>=500 && !error.status) console.error('orbita.request.failed',error.name,error.code || '');
    return json(status,{error:error.status ? error.message : 'O painel encontrou um erro interno. Tente novamente.'});
  }
}
