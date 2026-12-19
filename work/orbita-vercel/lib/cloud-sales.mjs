// One installation, one authorized account. Credentials never come from a request.
import salesStore from './loja.cjs';
import shopAuth from './shopify-auth.cjs';

const periods=new Set(['today','yesterday','7d','30d','history']);
function fail(status,message){throw Object.assign(new Error(message),{status})}

function installation(raw){
  let config;
  try{config=JSON.parse(raw)}catch{return null}
  if(typeof config?.owner!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(config.owner))return null;
  const env={
    SHOPIFY_STORE_DOMAIN:config.domain,
    SHOPIFY_CLIENT_ID:config.clientId,
    SHOPIFY_CLIENT_SECRET:config.clientSecret
  };
  if(!shopAuth.settings(env)||shopAuth.domain(config.domain)!==config.domain)return null;
  return {env,owner:config.owner,handle:config.domain.split('.')[0]};
}

export function createCloudSales(raw,{fetch=globalThis.fetch,now=Date.now}={}){
  const config=installation(raw);
  const shop=config&&salesStore.createStore({env:config.env,fetch,now});
  const pending=new Map();
  async function read(range){
    const signal=AbortSignal.timeout(35000);
    try{
      const result=await salesStore.dashboardMetrics(shop,range,signal);
      if(!result.sales||result.source!=='Shopify'){
        fail(502,result.error||'A Shopify não confirmou os dados das vendas. Tente novamente em instantes.');
      }
      return {...result,shopifyHandle:config.handle};
    }catch(e){
      if(signal.aborted)fail(504,'A consulta demorou demais. Escolha um período menor e tente de novo.');
      if(e.status===502)throw e;
      fail(502,'Não foi possível consultar a Shopify. Tente novamente em instantes.');
    }
  }
  return async function sales(current,id,data){
    async function verify(){
      const account=await current();
      if(!account||account.id!==id)fail(401,'Entre de novo para consultar as vendas.');
      if(!config)fail(503,'A conexão da loja está indisponível. Tente novamente em instantes.');
      if(account.id!==config.owner)fail(403,'Esta conta não tem uma loja vinculada.');
    }
    await verify();
    if(!data||Object.keys(data).length!==1||!periods.has(data.range))fail(400,'Escolha um período de vendas válido.');
    const {range}=data;
    // Collapse simultaneous reads on a warm instance. Never cache a response across requests.
    if(!pending.has(range))pending.set(range,read(range).finally(()=>pending.delete(range)));
    const report=await pending.get(range);
    await verify();
    return report;
  };
}
