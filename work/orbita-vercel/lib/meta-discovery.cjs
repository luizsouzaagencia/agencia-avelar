'use strict';

// Read-only discovery. Never forward a Graph response or its diagnostic text.
const id=value=>typeof value==='string'&&/^\d{1,40}$/.test(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const pageRequired='Use o token de acesso da Página do Facebook. Um perfil pessoal não serve para esta conexão.';
const linkInstagram='Vincule uma conta profissional do Instagram à Página do Facebook e tente conectar novamente.';
const allowInstagram='Autorize o acesso à conta profissional e a publicação no Instagram. Depois, gere um novo token da Página.';
const unavailable='Não foi possível confirmar os dados da Meta. Tente novamente.';

async function discoverMeta(token,{fetch=globalThis.fetch,version='v27.0',signal}={}){
  if(typeof token!=='string'||!/^[!-~]{1,8192}$/.test(token))fail(400,pageRequired);
  if(typeof version!=='string'||!/^v\d{1,3}\.\d{1,3}$/.test(version))fail(400,'Confira a versão da API da Meta.');
  const timeout=AbortSignal.timeout(20000);
  const stop=signal?AbortSignal.any([timeout,signal]):timeout;
  async function read(endpoint,instagram=false){
    let response,body;
    try {
      stop.throwIfAborted();
      response=await fetch('https://graph.facebook.com/'+version+'/'+endpoint,{
        method:'GET',redirect:'error',cache:'no-store',signal:stop,
        headers:{Authorization:'Bearer '+token,Accept:'application/json'}
      });
      body=await response.json();
      stop.throwIfAborted();
    }catch{
      if(signal?.aborted)fail(408,'Consulta à Meta interrompida.');
      if(timeout.aborted)fail(504,'A Meta demorou para responder. Tente novamente.');
      fail(502,unavailable);
    }
    const code=body?.error?.code;
    if(response.redirected||!record(body))fail(502,unavailable);
    if(response.status===429||[4,17,32,613].includes(code))fail(429,'A Meta limitou as consultas. Aguarde alguns minutos e tente novamente.');
    if(code===190||response.status===401)fail(400,'O token da Página expirou ou é inválido. Gere um novo token no Facebook.');
    if(!response.ok||body.error){
      if(response.status>=500)fail(502,unavailable);
      if([10,100,200].includes(code)||response.status===403){
        if(instagram)return null;
        if(code===100)fail(400,pageRequired);
        fail(403,'Autorize o acesso à Página do Facebook e gere um novo token.');
      }
      fail(502,unavailable);
    }
    return body;
  }
  const page=await read('me?fields=id,name,category');
  if(!id(page.id)||typeof page.category!=='string'||!page.category.trim())fail(400,pageRequired);
  if(typeof page.name!=='string'||!page.name.trim()||page.name.length>255||page.name.includes(token))fail(502,unavailable);
  const facebook={id:page.id,name:page.name.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim()};
  if(!facebook.name)fail(502,unavailable);
  const partial=notice=>({facebook,instagram:null,notice});
  const linked=await read('me?fields=instagram_business_account{id,username}',true);
  if(!linked)return partial(allowInstagram);
  if(linked.id!==undefined&&linked.id!==page.id)fail(502,unavailable);
  const account=linked.instagram_business_account;
  if(account==null)return partial(linkInstagram);
  if(!id(account.id))fail(502,unavailable);
  if(typeof account.username!=='string'||!/^[a-zA-Z0-9_.]{1,30}$/.test(account.username)||account.username.includes(token))
    return partial(allowInstagram);
  const limit=await read(account.id+'/content_publishing_limit?fields=quota_usage',true);
  if(!limit||!Array.isArray(limit.data)||!limit.data.length)return partial(allowInstagram);
  const usage=limit.data[0]?.quota_usage;
  if(!Number.isSafeInteger(usage)||usage<0)fail(502,unavailable);
  return {facebook,instagram:{id:account.id,name:account.username}};
}

module.exports={discoverMeta};
