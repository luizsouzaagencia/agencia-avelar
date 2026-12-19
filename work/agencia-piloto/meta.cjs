'use strict';

// Private Node adapter for Facebook Login for Business (v27.0).
// https://developers.facebook.com/documentation/instagram-platform/content-publishing/
// https://developers.facebook.com/documentation/pages-api/posts
// The scheduler owns a durable per-delivery lock, approved target and checkpoint.
// Never accept a credential, confirmation or checkpoint from a browser request.
const {createHash} = require('node:crypto');
const {setTimeout:delay} = require('node:timers/promises');
const {isIP} = require('node:net');

const numeric = value=>typeof value==='string' && /^\d{1,40}$/.test(value);
const postIdentifier = value=>typeof value==='string' && /^\d{1,40}(?:_\d{1,40})?$/.test(value);
function failure(code,message) {
  return Object.assign(new Error(message),{code:'META_'+code});
}
const ambiguous=()=>failure('UNCERTAIN','A Meta pode ter recebido o envio. Confira a publicação nessa conta antes de fazer outro pedido.');
const confirmLater=()=>failure('CONFIRM','O envio já tem um ID. Retome a conferência sem publicar novamente.');

function media(value,ig) {
  const invalid=()=>failure('MEDIA',ig?'Use o endereço HTTPS público de uma foto JPEG para o Instagram.':'Use um endereço HTTPS público para a foto da Página.');
  if(value==null||value==='') {
    if(ig) throw invalid();
    return '';
  }
  if(typeof value!=='string'||value.length>8192||/[\x00-\x1f]/.test(value)) throw invalid();
  let url;
  try {url=new URL(value);} catch {throw invalid();}
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  // The adapter never dereferences the supplied address. Only Meta fetches it.
  if(url.protocol!=='https:' || url.username || url.password || !host.includes('.') ||
     isIP(host) || host.includes(':') || /\.(?:local|internal|localhost|test|invalid|lan)$/.test(host)) throw invalid();
  // This adapter only sends photos. A URL with no extension may be a CDN
  // image, but known video/audio/document formats cannot go to /photos.
  let path;
  try {path=decodeURIComponent(url.pathname);} catch {throw invalid();}
  if(/\.(?:mp4|mov|avi|mkv|m4v|webm|mpeg|mpg|m3u8|mp3|wav|ogg|m4a|pdf|zip|docx?|html?)\/?$/i.test(path))throw invalid();
  if(ig && /\.(?:png|webp|svg|avif|gif|heic|bmp|mpo|jps|tiff?)\/?$/i.test(path)) throw invalid();
  url.hash='';
  return url.href;
}
function publicLink(value,domain) {
  try {
    const u=new URL(value);
    if(u.protocol!=='https:' || u.username || u.password || u.port ||
       !(u.hostname===domain||u.hostname.endsWith('.'+domain)))return;
    const params=u.searchParams;
    // Legacy Facebook links identify the post in the query. Rebuild only
    // the public IDs so tracking parameters and access tokens cannot escape.
    const keep=new URLSearchParams();
    if(domain==='facebook.com'&&/^\/(?:story\.php|permalink\.php|photo(?:\.php|\/)?|watch\/?)$/i.test(u.pathname)){
      for(const k of ['story_fbid','id','fbid','v']){
        const id=params.get(k);
        if(numeric(id)||/^pfbid[a-z0-9]{1,140}$/i.test(id||''))keep.set(k,id);
      }
      if(!['story_fbid','fbid','v'].some(k=>keep.has(k)))return;
    }
    u.search=keep.toString();u.hash='';
    return u.href;
  } catch { return undefined; }
}

function createMeta({env=process.env,fetchImpl=globalThis.fetch,wait=delay}={}) {
  function account(channel) {
    const ig=channel==='instagram';
    if(!ig&&channel!=='facebook') return;
    const version=env.ORBITA_META_VERSION || 'v27.0';
    const id=ig?env.ORBITA_IG_USER_ID:env.ORBITA_FB_PAGE_ID;
    const token=ig?env.ORBITA_IG_TOKEN:env.ORBITA_FB_PAGE_TOKEN;
    if(!/^v\d{1,3}\.\d+$/.test(version)||!numeric(id)||typeof token!=='string'||!/^[!-~]{1,8192}$/.test(token))return;
    return {id,token,ig,version};
  }
  // Configuration only, no live verification or access token in a status response.
  const status=()=>({instagram:!!account('instagram'),facebook:!!account('facebook')});
  async function processPost({channel,text='',mediaUrl,checkpoint,onCheckpoint,signal},readOnly) {
    const target=account(channel);
    if(!target)throw failure('ACCOUNT','Conecte a conta desta rede antes de publicar.');
    if(!readOnly&&typeof onCheckpoint!=='function')throw failure('STORAGE','Não foi possível proteger o histórico deste envio.');
    const {id:accountId,ig,version}=target;
    const validId=id=>ig?numeric(id):postIdentifier(id)&&(!id.includes('_')||id.startsWith(accountId+'_'));
    const address=media(mediaUrl,ig);
    if(typeof text!=='string'||(!address&&!text.trim()))throw failure('TEXT','Inclua um texto ou uma foto para publicar.');
    if(ig&&Array.from(text).length>2200)throw failure('TEXT','A legenda do Instagram ultrapassa 2.200 caracteres.');
    const fingerprint=createHash('sha256').update(JSON.stringify([channel,accountId,text,address])).digest('hex');
    let state={stage:'ready',fingerprint};
    if(checkpoint!=null){
      if(checkpoint.fingerprint!==fingerprint ||
          !['ready','pending','sending','sent','confirmed'].includes(checkpoint.stage) ||
          (checkpoint.containerId!=null&&(!ig||!numeric(checkpoint.containerId))) ||
          (['sent','confirmed'].includes(checkpoint.stage)&&!validId(checkpoint.id)) ||
          (checkpoint.stage==='pending'&&(!ig||!numeric(checkpoint.containerId)))) {
        throw failure('MISMATCH','A conta ou o conteúdo mudou. Confira o envio anterior antes de aprovar uma nova versão.');
      }
      state={...checkpoint};
    }
    if(readOnly&&state.stage!=='sent')throw failure('MISMATCH','Não há um ID de publicação válido para conferir.');
    const link=value=>publicLink(value,ig?'instagram.com':'facebook.com');
    const proof=({id,url})=>link(url)?{id,url:link(url)}:{id};
    async function save(stage,fields={}) {
      state={fingerprint,stage,...fields};
      try {await onCheckpoint({...state});}
      catch {
        if(['sent','confirmed'].includes(stage))throw ambiguous();
        throw failure('STORAGE','Não foi possível salvar o progresso. A operação foi interrompida.');
      }
    }
    async function graph(endpoint,data) {
      // Processing a photo can span a token renewal. Only reuse the approved
      // destination, and never send a different account's token to its endpoint.
      const active=account(channel);
      if(active?.id!==accountId)throw failure('ACCOUNT','A conta mudou durante o preparo. Confira a conexão da rede.');
      const params={method:data?'POST':'GET',redirect:'error',
        headers:{Authorization:'Bearer '+active.token,Accept:'application/json'},
        signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)};
      if(data)params.body=new URLSearchParams(data);
      let response,result;
      try {
        response=await fetchImpl('https://graph.facebook.com/'+version+'/'+endpoint,params);
        result=await response.json();
      } catch {
        throw failure('NETWORK','Não foi possível consultar a Meta agora.');
      }
      if(!response.ok || !result || result.error){
        // Retrying a publishing POST is only safe after an explicit rejection.
        const code=result?.error?.code;
        if(response.status>=400&&response.status<500&&[10,100,190,200,4,17,32,613].includes(code)) {
          const explanation=code===190?'Renove a conexão da conta com a Meta.':
            code===10||code===200?'A conta não concedeu permissão para publicar.':
            code===100?'A Meta não aceitou o conteúdo. Confira os dados e a foto.':
            'A Meta limitou novos envios. Tente mais tarde.';
          throw failure('REJECTED',explanation);
        }
        throw failure('NETWORK','A Meta não confirmou a solicitação.');
      }
      return result;
    }
    if(state.stage==='confirmed')return proof(state);
    if(state.stage==='sending')throw ambiguous();
    if(state.stage!=='sent'){
      if(signal?.aborted)throw failure('CANCELLED','Envio interrompido antes da publicação.');
      if(ig){
        if(!state.containerId){
          const container=await graph(accountId+'/media',{image_url:address,caption:text});
          if(!numeric(container.id))throw failure('CONTAINER','Não recebi o ID de processamento da foto.');
          await save('pending',{containerId:container.id});
        }
        // Meta recommends one status request per minute, up to five attempts.
        for(let n=0;n<5;n++) {
          if(n>0)await wait(60000,undefined,{signal});
          const {status_code}=await graph(state.containerId+'?fields=status_code');
          if(status_code==='FINISHED')break;
          if(status_code==='PUBLISHED')throw ambiguous();
          if(['EXPIRED','ERROR'].includes(status_code)){
            await save('ready');
            throw failure('PHOTO','A foto expirou ou não foi processada. Confira o JPEG antes de tentar de novo.');
          }
          if(status_code!=='IN_PROGRESS'||n===4)
            throw failure('PROCESSING','A foto ainda não está pronta na Meta. Retome a conferência em alguns minutos.');
        }
      }
      if(signal?.aborted)throw failure('CANCELLED','Envio interrompido antes da publicação.');
      if(account(channel)?.id!==accountId)throw failure('ACCOUNT','A conta mudou durante o preparo. Confira a conexão da rede.');
      const resource=ig?'/media_publish':address?'/photos':'/feed';
      const payload=ig?{creation_id:state.containerId}:address?{url:address,caption:text,published:'true'}:{message:text,published:'true'};
      // Persist intent *before* a side effect. A crash or network failure after
      // this point must not replay the POST automatically on a later attempt.
      await save('sending',ig?{containerId:state.containerId}:{});
      let created;
      try {created=await graph(accountId+resource,payload);}
      catch(e) {
        if(e.code!=='META_REJECTED'&&e.code!=='META_ACCOUNT')throw ambiguous();
        await save('ready');
        throw e;
      }
      const id=!ig&&address?created.post_id:created.id;
      if(!validId(id))throw ambiguous();
      await save('sent',{id});
    }
    const field=ig?'permalink':'permalink_url';
    let item;
    // A transient outage after a successful write must never replay the post.
    // Only repeat the read by ID, with a short wait for the API to catch up.
    const read=()=>graph(state.id+'?fields=id,'+field);
    try {item=await read();}
    catch(e) {
      if(e.code!=='META_NETWORK'||signal?.aborted)throw confirmLater();
      try{await wait(1500,undefined,{signal});item=await read();}
      catch{throw confirmLater();}
    }
    if(item.id!==state.id)throw confirmLater();
    const result=proof({id:item.id,url:item[field]});
    if(!readOnly)await save('confirmed',result);
    return result;
  }
  const publish=job=>processPost(job,false);
  // No POST, even when a checkpoint is missing, malformed or stale. The
  // scheduler commits a positive GET and its publication proof atomically.
  const confirm=job=>processPost(job,true);
  // Let the scheduler bind a future approval to a target without storing its token.
  function targetKey(channel) {
    const row=account(channel);
    return row?createHash('sha256').update(channel+':'+row.id).digest('hex'):null;
  }
  return {status,publish,confirm,targetKey,validateMedia:(channel,value)=>media(value,channel==='instagram')};
}

module.exports={createMeta,...createMeta()};

