'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const root=path.join(os.homedir(),'Library/Application Support/Orbita/Insights');
const dep=require('node:module').createRequire(path.join(root,'package.json'));
const num=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(+x)?+x:null;
function aggregate(rows){
 return Array.from(rows).slice(0,50).map(r=>({ad:String(r.ad_id||'').replace(/\D/g,''),currency:r.account_currency,
  spend:num(r.spend),clicks:num(r.clicks),impressions:num(r.impressions),
  attributedPurchases:num(r.actions?.find(x=>x.action_type==='purchase')?.value)}))
}
async function ads(conf,period){
 const {AdAccount,FacebookAdsApi}=dep('facebook-nodejs-business-sdk');
 const api=new FacebookAdsApi(conf.token);
 const account=new AdAccount('act_'+conf.account,{},undefined,api);
 const rows=await account.getInsights(['ad_id','account_currency','spend','clicks','impressions','actions'],{level:'ad',date_preset:period,limit:50});
 return {source:'Meta, compras atribuídas, não pagamentos',period,partial:rows.hasNext(),rows:aggregate(rows)};
}
async function analytics(conf,period,signal){
 const {Client}=dep('@modelcontextprotocol/sdk/client/index.js');
 const {StdioClientTransport}=dep('@modelcontextprotocol/sdk/client/stdio.js');
 const client=new Client({name:'orbita',version:'1.0.0'});
 const transport=new StdioClientTransport({command:conf.executable,args:[],stderr:'ignore'});
 try{
  await client.connect(transport,{signal,timeout:10000});
  const report=await client.callTool({name:'run_funnel_report',arguments:{property_id:conf.property,funnel_steps:conf.steps,
   date_ranges:[{start_date:period==='yesterday'?'yesterday':'7daysAgo',end_date:'yesterday'}]}},undefined,{signal,timeout:18000});
  if(report.isError)throw Error();
  const data=report.structuredContent||JSON.parse(report.content[0].text);
  const table=data.funnel_table||data.funnelTable;
  if(!table?.rows?.length)throw Error();
  return {source:'GA4, funil configurado',period,steps:conf.steps.map(x=>x.name),headers:(table.metricHeaders||table.metric_headers).map(x=>x.name),
   rows:table.rows.slice(0,50).map(x=>({step:(x.dimensionValues||x.dimension_values)[0].value,values:(x.metricValues||x.metric_values).map(v=>num(v.value))}))};
 }finally{await client.close()}
}
async function read(owner,message,signal){
 const file=path.join(root,'accounts.json');
 if(!fs.existsSync(file))return;
 const st=fs.lstatSync(file);
 if(!st.isFile()||st.uid!==process.getuid()||st.mode&0o077)return;
 const config=JSON.parse(fs.readFileSync(file,'utf8'));
 if(config.owner!==owner)return;
 const period=/\bontem\b/i.test(message)?'yesterday':'last_7d';
 if(period!=='yesterday'&&!/\b(?:7|sete) dias\b/i.test(message))return;
 const reports=[];
 if(config.meta?.token&&/^\d+$/.test(config.meta.account)&&/meta|anúncio|anuncio|campanha|roas/i.test(message))reports.push(ads(config.meta,period));
 if(config.ga4?.steps?.length&&path.isAbsolute(config.ga4.executable)&&/quiz|funil|ga4/i.test(message))reports.push(analytics(config.ga4,period,signal));
 return (await Promise.allSettled(reports)).map(x=>x.status==='fulfilled'?x.value:{status:'consulta indisponível'});
}
module.exports={read,aggregate};

