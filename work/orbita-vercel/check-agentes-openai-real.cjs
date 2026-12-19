'use strict';
// Paid end-to-end production acceptance. Run explicitly with --online. No API mocking, automatic retry or account credentials in reports.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {navigate,signOut}=require('../agencia-piloto/check-navigation.cjs');
const oracle=require('./check-openai-direta.cjs');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}
assert.deepEqual(process.argv.slice(2),['--online'],'A suíte de inferência real exige --online');
const base='https://orbita-estudio.vercel.app';
const stages=['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo'];
const timestamp=Date.now(),folder=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-agentes-real-'));
const email='qa-oito-agentes-'+crypto.randomUUID()+'@example.com',password=crypto.randomBytes(28).toString('base64url');
const brand='Oficina da Mesa';
const products=[
 {id:'caneca-nevoa',name:'Caneca Névoa',description:'Caneca de cerâmica com esmalte verde.',price:79,stock:8},
 {id:'prato-claro',name:'Prato Claro',description:'Prato de cerâmica em tom de areia.',price:95,stock:6},
 {id:'vaso-barro',name:'Vaso Barro',description:'Vaso de cerâmica em terracota.',price:120,stock:5}
].map(p=>({...p,collection:'Mesa Clara'}));
const request='Crie duas entregas agora para a coleção Mesa Clara: uma seção de vitrine na página inicial da loja e um carrossel de exatamente 3 slides para o Instagram. Apresente os produtos do catálogo e use a foto anexada como capa das duas peças. Siga o tom do briefing.';
const heading='A mesa em três gestos';
const revision='Troque somente o título para “'+heading+'”. Preserve os três slides, as fotos e a legenda.';
const note='Tom de voz: claro, editorial e acolhedor. A coleção Mesa Clara reúne cerâmicas para compor a mesa. Use os dados do catálogo e a foto de referência. Não anuncie ofertas, frete ou descontos.';
const files=['guia-mesa.txt','capa-mesa.webp'];
const report={timestamp,requests:[],runs:[],checks:[],issues:[],pendingSamples:[]};
const storeReport=()=>fs.writeFileSync(path.join(folder,'resultado.json'),JSON.stringify(report,null,2),{mode:0o600});
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+window.OrbitaAccount.current().id)));
const ok=message=>{report.checks.push(message);console.log('OK '+message);};
async function check(label,work){
 try{return await work();}catch(e){const msg=label+' · '+e.message.slice(0,1050);report.issues.push(msg);console.log('FALHA '+msg);return null;}
}
async function submit(page,prompt){
 const length=(await state(page))?.messages.length||0;
 await page.locator('#chat-input').fill(prompt);await page.locator('#send').click();
 await page.waitForFunction(n=>{const s=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+window.OrbitaAccount.current().id));return (s?.messages||[]).slice(n).some(m=>m.who==='assistant');},length,{timeout:290000,polling:120});
 const s=await state(page),user=s.messages.slice(length).find(m=>m.who==='user');
 const answer=s.messages.slice(length).find(m=>m.who==='assistant');
 const run=s.runs.find(r=>r.id===user?.runId);
 assert.ok(run && answer && !answer.retry,answer?.body||'A execução não registrou uma entrega');
 return {run,drafts:s.drafts.filter(d=>run.drafts.includes(d.id))};
}
function recordRun(run){
 return {title:run.title,roles:run.tasks.map(t=>({agent:t.agent,state:t.state,ms:t.finishedAt&&t.startedAt?t.finishedAt-t.startedAt:null,output:t.output?.slice(0,390)}))};
}
async function download(page,draft){
 await navigate(page,draft.kind==='store'?'catalog':'instagram');
 const root=draft.kind==='store'?'#store-sections':'#instagram-drafts';
 await page.locator(root+' [data-draft="'+draft.id+'"]').click();
 const content=page.locator('#preview-content');
 assert.equal(await page.locator('#preview-title').innerText(),draft.title);
 assert.ok((await content.innerText()).includes(draft.heading));
 assert.ok(await content.locator('.preview-visual img').evaluate(async img=>{await img.decode();return img.src.startsWith('data:image/') && img.naturalWidth>200;}),'A foto de referência precisa aparecer na prévia');
 if(draft.kind==='instagram'){
   assert.equal(draft.slides.length,3);
   for (let i=0;i<3;i++){
     assert.ok((await content.innerText()).includes(draft.slides[i].title));
     assert.ok(!draft.slides[i].productId || products.some(p=>p.id===draft.slides[i].productId));
     if(i<2)await content.locator('[data-slide="1"]').click();
   }
 }
 assert.ok(await page.locator('#download-draft').isHidden());await page.locator('#approve-draft').click();
 const [file]=await Promise.all([page.waitForEvent('download',{timeout:30000}),page.locator('#download-draft').click()]);
 const dest=path.join(folder,(draft.kind==='store'?'vitrine.html':'carrossel-v'+draft.version+'.zip'));await file.saveAs(dest);
 if(draft.kind==='instagram'){
   const result=JSON.parse(execFileSync('python3',['-c',[
    'import sys,zipfile,struct,json,hashlib',
    'with zipfile.ZipFile(sys.argv[1]) as z:',
    ' assert z.testzip() is None',
    ' images=[n for n in z.namelist() if n.endswith(".png")]; assert len(images)==3',
    ' for n in images: assert struct.unpack(">II",z.read(n)[16:24])==(1080,1080)',
    ' print(json.dumps({"meta":json.loads(z.read("versao.json")),"caption":z.read("legenda.txt").decode(),"first":hashlib.sha256(z.read(sorted(images)[0])).hexdigest()}))'
   ].join('\n'),dest],{encoding:'utf8'}));
   assert.equal(result.meta.id,draft.id);assert.equal(result.meta.versao,draft.version);assert.ok(result.meta.aprovadoEm);
   assert.ok(result.caption.includes(draft.copy));assert.deepEqual(result.meta.produtos,draft.productIds);
 }else{
   const offline=await page.context().browser().newContext({offline:true});try{
    const document=await offline.newPage();await document.goto(pathToFileURL(dest).href);
    assert.ok((await document.locator('body').innerText()).includes(draft.heading));
    assert.ok(await document.locator('img').first().evaluate(async el=>{await el.decode();return el.src.startsWith('data:image/') && el.naturalWidth>200;}));
   }finally{await offline.close();}
 }
 ok((draft.kind==='store'?'HTML offline da vitrine com foto':'ZIP aprovado com legenda + três PNGs 1080×1080')+' v'+draft.version);
}
async function main(){
 const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||(fs.existsSync(chrome)?chrome:undefined)});
 let page;
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,reducedMotion:'reduce'});
  page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('console',msg=>{if(msg.text().startsWith('AUDITORIA '))console.log(msg.text());});
  page.on('pageerror',e=>{report.issues.push('JavaScript: '+e.message);});
  // Read-only observation: preserve real application requests, authentication, responses and duration.
  await page.addInitScript(()=>{
    window.bannerReceipts=[];window.runFeedback=[];
    function sample(route,event){
      const status=document.querySelector('#run-state');
      const placeholder=document.querySelector('#chat-pending,[data-chat-pending],#messages .message.assistant:last-child');
      const thread=document.querySelector('#thread');
      const p=placeholder?.getBoundingClientRect(),t=thread?.getBoundingClientRect();
      window.runFeedback.push({route,event,at:Date.now(),runState:status?.innerText,teamExpanded:!!status?.closest('details')?.open,
        inlineText:placeholder?.innerText?.slice(0,130),visibleInChat:!!(p&&t&&p.height&&Math.min(p.bottom,t.bottom,innerHeight)>Math.max(p.top,t.top,0)),
        dedicatedIndicator:!!document.querySelector('#chat-pending,[data-chat-pending],#chat-thinking'),sendDisabled:document.querySelector('#send')?.disabled});
    }
    const real=window.fetch;
    window.fetch=async function(input,init){
      const route=new URL(typeof input==='string'?input:input.url,location.href).pathname;
      if(!['/api/chat','/api/compose','/api/design','/api/research'].includes(route))return real.apply(this,arguments);
      const at=performance.now(),req=JSON.parse(init.body),entry={name:route,req};window.bannerReceipts.push(entry);
      sample(route,'início');
      const timer=setTimeout(()=>sample(route,'durante'),450);
      try {const response=await real.apply(this,arguments);entry.status=response.status;entry.out=await response.clone().json();
        console.info('AUDITORIA '+route+' HTTP '+response.status+' '+(entry.out.model||entry.out.error||'')+' '+Math.round(performance.now()-at)+'ms');
        return response;
      }finally{clearTimeout(timer);entry.ms=Math.round(performance.now()-at);sample(route,'fim');}
    };
  });
  const landing=await page.goto(base);assert.equal(landing.status(),200);
  const markup=await landing.text();report.sha1=crypto.createHash('sha1').update(markup).digest('hex');
  const photo=Buffer.from(markup.match(/<div class="brief-photo"[^>]*><img src="data:image\/webp;base64,([^"]+)/)[1],'base64');
  await page.locator('#account-switch').click();await page.locator('#account-name').fill('Auditoria dos oito agentes');await page.locator('#account-email').fill(email);await page.locator('#account-password').fill(password);
  await page.locator('#account-submit').click();await page.locator('#orbita-shell').waitFor();
  assert.equal(await page.evaluate(()=>window.OrbitaAccount.current().email),email);
  await oracle.status(page);
  for(const view of ['sales','chat','catalog','brand','instagram','agents'])await navigate(page,view);
  ok('Cadastro, OpenAI direta e seis áreas em 390 px');
  await navigate(page,'brand');await page.locator('#brand-name').fill(brand);await page.locator('#brand-handle').fill('@oficinadamesa');
  await page.locator('#brand-tone').fill('Editorial, claro e acolhedor.');await page.locator('#brand-form [type=submit]').click();
  await page.locator('#brand-feedback').filter({hasText:/salva/i}).waitFor();
  await navigate(page,'catalog');await page.locator('#catalog-file').setInputFiles({name:'mesa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products}))});
  await page.locator('#catalog-feedback').filter({hasText:/3 produtos/}).waitFor();
  await navigate(page,'chat');await page.locator('#chat-files').setInputFiles([{name:files[0],mimeType:'text/plain',buffer:Buffer.from(note)},{name:files[1],mimeType:'image/webp',buffer:photo}]);
  await page.locator('#attachment-status').filter({hasText:/2 arquivos prontos/}).waitFor();
  const initial=await check('geração das duas peças',()=>submit(page,request));
  if(initial){
    const first=initial.drafts.find(d=>d.kind==='store'),social=initial.drafts.find(d=>d.kind==='instagram');
    await check('equipe e peças',async()=>{assert.equal(initial.drafts.length,2);
      const actual=recordRun(initial.run);for(const agent of stages.slice(0,7)){
        const task=actual.roles.find(t=>t.agent===agent);assert.ok(task?.state==='done' && task.output,agent+' não concluiu com saída');}
      for(const d of initial.drafts){assert.match(d.model,/^gpt-6\.2-astra/);assert.match(d.design?.model||'',/^gpt-6\.2-astra/);assert.ok(d.referenceImageId);assert.deepEqual(d.files.map(f=>f.name),files);}
      assert.ok(first&&social);assert.equal(social.slides.length,3);ok('Orquestrador, Pesquisa, Marca, Copy, Design, Social Media e Revisor concluídos com saídas');});
    if(first)await check('aprovação e exportação da vitrine',async()=>{await download(page,first);await page.locator('#close-preview').click();});
    if(await page.locator('#preview-dialog').isVisible())await page.locator('#close-preview').click();
    if(social){
      const exported=await check('aprovação do carrossel',async()=>{await download(page,social);return true;});
      if(exported){
        const oldCopy=social.copy;
        await page.locator('#request-edit').click();
        const revised=await check('revisão da versão',()=>submit(page,revision));
        if(revised)await check('versão revisada e ZIP',async()=>{const d=revised.drafts[0];assert.equal(d.previous,social.id);assert.equal(d.version,2);
          assert.equal(d.heading,heading);assert.equal(d.copy,oldCopy);assert.equal(d.referenceImageId,social.referenceImageId);
          await download(page,d);await page.locator('#close-preview').click();});
      }
    }
  }
  if(await page.locator('#preview-dialog').isVisible())await page.locator('#close-preview').click();
  // Always run this independent request once, even if an earlier creative action failed.
  await check('Oráculo e fontes',async()=>{await oracle.research(page,true);ok('Pesquisa real e citações W3C verificadas');});
  const s=await state(page);
  report.runs=s.runs.map(recordRun);
  report.requests=await page.evaluate(()=>window.bannerReceipts.map(r=>({route:r.name,status:r.status,model:r.out?.model||null,action:r.out?.action||null,ms:r.ms,error:r.out?.error||null,inputs:r.req.drafts?.map(d=>({kind:d.kind,products:d.products?.map(p=>p.id),slides:d.slides?.length})),references:r.req.attachments?.map(f=>f.name),sources:r.out?.sources?.map(s=>s.url)})));
  report.pendingSamples=await page.evaluate(()=>window.runFeedback);
  await check('histórico das versões',async()=>{
    const historical=s.drafts.filter(d=>d.approvedAt);
    assert.ok(historical.some(d=>d.kind==='store')&&historical.some(d=>d.kind==='instagram'&&d.version===1)&&historical.some(d=>d.kind==='instagram'&&d.version===2));
    await page.reload();await navigate(page,'agents');
    for(const agent of stages){
      const button=page.locator('#constellation .agent-row[data-agent="'+agent+'"]');await button.click();
      const history=page.locator('#agent-details .history-list');assert.ok(await history.count(),agent+' sem histórico');
    }
    ok('Histórico dos oito agentes e aprovações das duas versões após recarga');});
  await signOut(page);await page.locator('#account-form').waitFor();ok('Sessão encerrada');
 }finally{storeReport();await browser.close();console.log('Relatório local: '+path.join(folder,'resultado.json'));}
 if(report.issues.length)throw Error(report.issues.length+' divergência(s) na auditoria.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
