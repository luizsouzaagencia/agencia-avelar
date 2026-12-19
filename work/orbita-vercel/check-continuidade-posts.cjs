'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {mockAccount}=require('../agencia-piloto/check-account-fixture.cjs');
const {navigate}=require('../agencia-piloto/check-navigation.cjs');
const base='http://127.0.0.1:43989';
const html=fs.readFileSync(path.join(__dirname,'public/index.html'));
const explicit='Agora faça apenas os dois posts desta campanha com uma foto diferente em cada peça. Quero ver o resultado no Instagram.';
const brief='Crie dois posts para o Instagram sobre a campanha anterior. Use o banner de lançamento como referência visual da modelo e da paleta. Post 1 apresenta a silhueta e Post 2 mostra a trama.';
const origin='antigo-com-escopo-errado';
const bannerId='banner-base', assetId='foto-base', oldImageId='arte-capa-'+origin+'-peca-1';
const routeResponse={model:'fixture',action:'create',answer:'Vou refazer os dois posts.',brief,draftId:'',photoMode:'distinct',campaignReferenceId:bannerId,
  photoBrief:'Direção comum: conservar alfaiataria em linho da campanha original.\nPost 1: retrato de perfil.\nPost 2: detalhe do punho do blazer.'};

async function check(browser,stale,user=explicit) {
  const context=await browser.newContext();
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  const records={plans:[],directions:[],images:[],reviews:[]};
  const extras=[];
  let photos;
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base) {extras.push(url.origin);return route.abort();}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    const d=route.request().postDataJSON();
    const send=value=>route.fulfill({json:{model:'fixture',...value}});
    if(url.pathname==='/api/chat')return send(routeResponse);
    if(url.pathname==='/api/compose'){
      records.plans.push(d.drafts.map(x=>x.kind));
      return send({edits:d.drafts.map((x,index)=>({index,headline:'Estudo '+(index+1),body:'Legenda '+(index+1),cta:'Veja os detalhes',slides:[]}))});
    }
    if(url.pathname==='/api/design')return send({designs:d.drafts.map((_,index)=>({index,layout:'editorial',position:'centro',reason:'Priorizar a forma e o tecido.'}))});
    if(url.pathname==='/api/art-direction'){
      records.directions.push(d);
      return send({size:'auto',title:'Tomada '+records.directions.length,direction:'Enquadramento vertical.'});
    }
    if(url.pathname==='/api/image'){
      records.images.push(d);
      return send({src:photos[2+(records.images.length-1)%2]});
    }
    if(url.pathname==='/api/image-review'){
      records.reviews.push(d.image);
      return send({status:'ready',observations:'Imagem recebida.',adjustments:[]});
    }
    extras.push(url.pathname);return route.abort();
  });
  await mockAccount(context);
  try {
    await page.goto(base);
    await navigate(page,'chat');
    photos=await page.evaluate(()=>['#a55d23','#df00b6','#324ec6','#387925'].map(tint=>{
      const c=document.createElement('canvas');c.width=96;c.height=120;
      const ctx=c.getContext('2d');ctx.fillStyle=tint;ctx.fillRect(0,0,c.width,c.height);return c.toDataURL('image/webp');
    }));
    await page.evaluate(async({photos,bannerId,assetId,oldImageId,origin,user,routeResponse,stale})=>{
      const account=OrbitaAccount.current().id, key='orbita-estudio-v1:'+account;
      const brand={name:'Loja de teste',tagline:'',tone:'',color:'',url:'',platform:'',handle:''};
      const store=AgencyAssets.forAccount(account);
      const banner={kind:'store',format:'banner',id:bannerId,title:'Banner da loja',heading:'A linha original',referenceImageId:assetId,cta:'Veja',target:'Página inicial',productIds:[],products:[],files:[],version:1,approvedAt:null,at:Date.now(),copy:'Referência editorial original.',brand};
      const different={...banner,id:'outra-campanha',title:'Outra campanha',heading:'Outra campanha',referenceImageId:'outra-foto'};
      const post={...banner,kind:'instagram',format:'post',target:'Instagram',title:'Post para o Instagram 1',heading:'Texto antigo'};
      const imageFile=(id,src)=>({id,src,type:'image',mime:'image/webp',name:id+'.webp',size:src.length});
      const rows=[imageFile(assetId,photos[0]),imageFile('outra-foto',photos[1])];
      const s={workspaceVersion:2,brand,products:[],drafts:[banner,different],messages:[],runs:[],pendingRuns:[]};
      s.messages.push({who:'assistant',body:'A campanha está pronta.',drafts:[bannerId]});
      if(stale) {
        const plan={title:'Campanha incorreta',summary:'Três peças.',tasks:[],drafts:[banner,post,{...post,title:'Post para o Instagram 2'}]};
        rows.push({id:'campanha-'+origin,campaignPlan:plan,referenceId:assetId,referenceTitle:banner.heading});
        const art={title:'Banner fora de escopo',model:'fixture',direction:'Composição quadrada para o banner.',size:'auto'};
        const proposal={kind:'image',format:'image',title:art.title,copy:'Foto equivocada do banner.',heading:art.title,
          generatedImageId:oldImageId,productIds:[],model:'fixture',imageWidth:96,imageHeight:120,artDirection:art,visualReview:{status:'ready',model:'fixture',observations:'Pronta.',adjustments:[]}};
        rows.push({...imageFile(oldImageId,photos[1]),proposal,art,instruction:proposal.copy,tasks:[]});
        s.runs.push({id:origin,originRunId:origin,at:Date.now(),request:user,files:[],tasks:[],drafts:[],error:'Pedido interrompido por você.',coverRoute:routeResponse});
        s.messages.push({who:'user',body:user,runId:origin},{who:'assistant',body:'Pedido interrompido por você.',operational:true,runId:origin,retry:origin});
      }
      await store.store(rows);localStorage.setItem(key,JSON.stringify(s));
    },{photos,bannerId,assetId,oldImageId,origin,user,routeResponse,stale});
    await page.reload();await navigate(page,'chat');
    if(stale) await page.locator('[data-retry]').click();
    else {await page.locator('#chat-input').fill(user);await page.locator('#send').click();}
    await page.waitForFunction(stale=>{
      const s=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+OrbitaAccount.current().id));
      return !s.pendingRuns?.length && s.messages.length===(stale?4:3) && s.messages.at(-1).who==='assistant';
    },stale);
    const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+OrbitaAccount.current().id)));
    const run=state.runs.at(-1);
    assert.ok(!state.messages.at(-1).retry,state.messages.at(-1).body);
    assert.deepEqual(records.plans,[['instagram','instagram']],'A redação recebeu um banner que só serve de referência.');
    assert.deepEqual(records.images.map(d=>d.prompt.match(/Peça: ([^.]+)\./)?.[1]),['Post 1','Post 2']);
    assert.deepEqual(records.directions.map(d=>d.referenceImages),[[photos[0]],[photos[0]]],'Cada direção deve usar a mesma campanha original.');
    assert.deepEqual(records.images.map(d=>d.referenceImages),[[photos[0]],[photos[0]]]);
    assert.deepEqual(records.reviews,[photos[2],photos[3]],'O parecer deve receber os dois posts desta retomada.');
    assert.deepEqual(state.drafts.slice(0,2).map(d=>[d.id,d.referenceImageId]),[[bannerId,assetId],['outra-campanha','outra-foto']]);
    const posts=state.drafts.slice(2);
    assert.deepEqual(posts.map(d=>d.kind),['instagram','instagram']);
    assert.deepEqual(posts.map(d=>d.postComposition),['full-photo','photo-detail']);
    assert.ok(posts.every(d=>d.coverCampaignReference==='A linha original'));
    assert.deepEqual(run.drafts,posts.map(d=>d.id));
    assert.deepEqual([...new Set(run.tasks.map(t=>t.subject).filter(Boolean))],['Post 1','Post 2']);
    const final=await page.evaluate(async ids=>{
      const store=AgencyAssets.forAccount(OrbitaAccount.current().id);
      return Promise.all(ids.map(async id=>(await store.find(id)).src));
    },posts.map(d=>d.referenceImageId));
    assert.deepEqual(final,[photos[2],photos[3]],'Uma foto de banner antiga foi reutilizada no post.');
    assert.deepEqual(extras,[]);
    console.log('OK '+(stale?'Retomada do plano antigo com três peças':user)+': somente dois posts, referência original confirmada em todas as chamadas.');
  } finally {await context.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {await check(browser,false);await check(browser,true);await check(browser,false,'Agora faz cada post com uma foto diferente.');}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
