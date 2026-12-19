'use strict';
// Browser acceptance for populated workspaces and immutable approvals. All services are intercepted.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {navigate}=require('../agencia-piloto/check-navigation.cjs');
let chromium;
try {({chromium}=require('playwright'));} catch {({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}
const base='http://127.0.0.1:43883';
const markup=fs.readFileSync(process.argv[2]||path.join(__dirname,'public/index.html'),'utf8');
const photo=Buffer.from(markup.match(/<div class="brief-photo"[^>]*><img src="data:image\/webp;base64,([^"]+)/)[1],'base64');
const brand='Ateliê Linha do Horizonte';
const bio='Cerâmica para a mesa de todos os dias. Conheça as cores e as formas da coleção e os detalhes do trabalho do ateliê.';
const longName='JARRADEAGUAEMCERAMICAARTESANALCOMALCAESMALTADAEACABAMENTONATURAL';
const products=[
  {id:'jarra-linha-001',name:longName,description:'Jarra de cerâmica com alça esmaltada.',collection:'Rota',stock:7,price:219.4,image:base+'/media/linha.webp'},
  {id:'prato-raso-002',name:'Prato de cerâmica com borda suave e acabamento esmaltado em tom de areia',description:'Prato artesanal com acabamento em tom de areia.',collection:'Rota',stock:11,price:54.5,image:base+'/media/prato.webp'}
];
const titleLong='Um olhar sobre os pequenos detalhes que transformam o ritmo das refeições';
const slideCopy='Observe os detalhes da composição, o contorno e o acabamento de cada peça. Antes de escolher, observe as cores e as formas que combinam com aquilo que você já usa quando prepara a mesa da sua casa.';
const caption='Texturas se encontram na coleção Rota. Observe cada detalhe e escolha o que faz sentido para os seus dias.';
const profilePrompt='Prepare a bio e os destaques do Instagram da marca usando a foto anexada como avatar.';
const carouselPrompt='Crie um carrossel de 3 slides para Instagram sobre a coleção Rota, usando a imagem anexada como capa.';
const revisePrompt='Troque o título para “A coleção em movimento”.';
const waitPrompt='Leia o briefing e aguarde. Ainda não crie nenhuma peça.';
const recallPrompt='Qual detalhe de acabamento está no arquivo que enviei?';
const unrelatedPrompt='Por enquanto só confirme que a conversa está aberta.';
const rewritePrompt='Reescreva a legenda com base no material do briefing original.';
const material='acabamento acetinado em azul mineral';
const revisedCopy='A luz realça o acabamento acetinado em azul mineral das peças da coleção Rota.';
const pfile='prancha-editorial-para-apresentacao-da-colecao-rota-com-referencia-de-imagem.webp';
const tfile='orientacoes-editoriais-de-marca-para-producao-dos-conteudos-da-colecao-rota.md';
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-conteudo-e2e-'));
const record=(p,width,label)=>p.screenshot({path:path.join(process.env.ORBITA_QA_SCREENSHOTS || '/tmp','orbita-conteudo-'+width+'-'+label+'.png'),animations:'disabled'});
const trim=s=>s.replace(/\s+/g,' ').trim();

async function fit(p, selectors) {
  const overflow=await p.evaluate(selectors=>{
    const found=[];
    if(document.documentElement.scrollWidth>innerWidth+1)found.push('documento');
    for(const sel of selectors) for(const el of document.querySelectorAll(sel)) if(el.getClientRects().length && el.clientWidth && el.scrollWidth>el.clientWidth+2) found.push([sel,el.clientWidth,el.scrollWidth]);
    return found;
  },selectors);
  assert.deepEqual(overflow,[],'Conteúdo excede a largura interna: '+JSON.stringify(overflow));
}
async function download(p,width,kind) {
  const started=Date.now();let asset;
  try { [asset]=await Promise.all([p.waitForEvent('download',{timeout:24000}),p.locator('#download-draft').click()]); }
  catch(error){throw Error('Falha de exportação '+kind+': '+await p.locator('#export-status').innerText()+'; '+error.message);}
  console.log('ZIP '+kind+' a '+width+' px em '+(Date.now()-started)+' ms.');
  assert.match(asset.suggestedFilename(),/\.zip$/);
  const target=path.join(scratch,width+'-'+kind+'.zip');await asset.saveAs(target);
  const contents=JSON.parse(execFileSync('python3',['-c',[
    'import sys,zipfile,json,struct',
    'with zipfile.ZipFile(sys.argv[1]) as z:',
    ' assert z.testzip() is None',
    ' pngs={n:list(struct.unpack(">II",z.read(n)[16:24])) for n in z.namelist() if n.endswith(".png")}',
    ' texts={n:z.read(n).decode("utf-8") for n in z.namelist() if n.endswith(".txt")}',
    ' print(json.dumps({"pngs":pngs,"texts":texts,"meta":json.loads(z.read("versao.json"))}))'
  ].join('\n'),target],{encoding:'utf8',timeout:5000}));
  return contents;
}
async function run(browser,width) {
  let phase='entrada';
  const ctx=await browser.newContext({viewport:{width,height:width===1440?900:844},hasTouch:width<500,isMobile:width<500,acceptDownloads:true,reducedMotion:'reduce'});
  const identity={id:crypto.randomUUID(),name:'Equipe de teste',email:'conteudo-'+width+'@example.com'};
  const issued=[],chats=[],external=[],errors=[];
  await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin!==base){external.push(url.origin);return r.abort();}
    const send=json=>r.fulfill({json});
    if(url.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:markup});
    if(url.pathname.startsWith('/media/'))return r.fulfill({contentType:'image/webp',body:photo});
    if(url.pathname==='/api/account')return send({account:identity});
    if(url.pathname==='/api/status')return send({service:'orbita-local',ready:true,provider:'openai',model:'teste',authenticated:true,accountRequired:true});
    const d=r.request().method()==='POST'?r.request().postDataJSON():null;
    if(url.pathname==='/api/chat') {
      chats.push(d);
      if([waitPrompt,recallPrompt,unrelatedPrompt].includes(d.message)) {
        const note=d.attachments.find(a=>a.name===tfile);
        const answer=d.message===recallPrompt ? (note?.text.includes(material)?material:'O arquivo não chegou.') : 'Confirmado.';
        return send({model:'teste',action:'reply',answer,brief:'',draftId:''});
      }
      return send({model:'teste',action:d.contextId?'revise':'create',answer:'Vou preparar a entrega.',brief:d.message,draftId:d.contextId||''});
    }
    if(url.pathname==='/api/compose'){
      issued.push(d);
      return send({model:'teste',edits:d.drafts.map((draft,index)=>{
        const profile=/perfil|bio/i.test(draft.title);
        const slides=(draft.slides||[]).map((slide,i)=>({...slide,title:i===1?longName:titleLong+(i===2?' na coleção Rota':''),body:slideCopy}));
        // For a slide mentioning a specific SKU, keep the association explicit.
        if(slides[1])slides[1].productId=products[0].id;
        return {index,headline:profile?brand:titleLong,body:profile?bio:d.request===rewritePrompt && d.attachments.some(a=>a.name===tfile && a.text?.includes(material))?revisedCopy:caption,cta:'Conheça a coleção',slides};
      })});
    }
    if(url.pathname==='/api/design')return send({model:'teste',designs:d.drafts.map((v,index)=>({index,layout:'editorial',position:'centro',reason:'Composição legível para a coleção.'}))});
    return r.fulfill({status:404,body:''});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  const key='orbita-estudio-v1:'+identity.id;
  const state=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const submit=async message=>{
    const n=(await state())?.drafts.length||0;
    await p.locator('#chat-input').fill(message);await p.locator('#send').click();
    await p.waitForFunction(({key,n,message})=>{const s=JSON.parse(localStorage.getItem(key));return s?.drafts.length>n||s?.messages.some(x=>x.who==='assistant'&&s.messages.find(y=>y.who==='user'&&y.body===message&&y.runId===x.runId));},{key,n,message});
    const s=await state();assert.equal(s.drafts.length,n+1,s.messages.at(-1)?.body);return s.drafts.at(-1);
  };
  const talk=async message=>{
    const before=await state(),offset=before.messages.length,ids=before.drafts.map(d=>d.id);
    await p.locator('#chat-input').fill(message);await p.locator('#send').click();
    await p.waitForFunction(({key,offset})=>{
      const state=JSON.parse(localStorage.getItem(key));
      return state.messages.slice(offset).some(m=>m.who==='assistant');
    },{key,offset});
    const after=await state();assert.deepEqual(after.drafts.map(d=>d.id),ids);
    return after.messages.at(-1).body;
  };
  const upload=async title=>{
    await p.locator('#chat-files').setInputFiles([
      {name:tfile,mimeType:'text/markdown',buffer:Buffer.from('A marca prefere português simples. Material: '+material+'. '+title)},
      {name:pfile,mimeType:'image/webp',buffer:photo}
    ]);
    await p.locator('#attachment-status').filter({hasText:/2 arquivos prontos/}).waitFor();
    assert.equal(await p.locator('#chat-attachments .attachment-chip').count(),2);
    await fit(p,['#chat-attachments','.attachment-chip','#chat-form']);
  };
  const preview=async id=>{
    await p.locator('#messages [data-draft="'+id+'"]').click();await p.locator('#preview-dialog').waitFor();
  };
  const approve=async()=>{assert.ok(await p.locator('#download-draft').isHidden());await p.locator('#approve-draft').click();await p.locator('#download-draft').waitFor();};
  try {
    await p.goto(base);await navigate(p,'brand');
    await p.locator('#brand-name').fill(brand);await p.locator('#brand-handle').fill('@inválido!!');
    await p.locator('#brand-form [type=submit]').click();
    await p.locator('#brand-feedback.error').filter({hasText:/Confira o usuário/i}).waitFor();
    assert.equal(await p.locator('#brand-handle').getAttribute('aria-invalid'),'true');
    assert.ok(!(await state())?.brand?.name,'Marca inválida não pode ser persistida');
    await p.locator('#brand-handle').fill('@linhadohorizonte');
    await p.locator('#brand-tagline').fill('Cerâmicas e objetos para a mesa de todos os dias.');await p.locator('#brand-form [type=submit]').click();
    await p.locator('#brand-feedback').filter({hasText:/salva/}).waitFor();
    assert.equal(await p.locator('#brand-feedback.error,#brand-handle[aria-invalid="true"]').count(),0);
    phase='catálogo';
    await navigate(p,'catalog');
    await p.locator('#catalog-file').setInputFiles({name:'quebrado.json',mimeType:'application/json',buffer:Buffer.from('{')});
    await p.locator('#catalog-feedback.error').filter({hasText:/JSON válido/i}).waitFor();
    assert.deepEqual((await state()).products,[]);
    await p.locator('#catalog-file').setInputFiles({name:'rota.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products}))});
    await p.locator('#catalog-feedback').filter({hasText:/2 produtos/}).waitFor();
    assert.equal(await p.locator('#catalog-feedback.error').count(),0);
    assert.deepEqual(await p.locator('#products h2').allInnerTexts(),products.map(x=>x.name));
    await p.locator('#products img').first().evaluate(async el=>{await el.decode();});
    await fit(p,['.catalog-grid','.product-card','.product-info','.product-info h2']);await record(p,width,'catalogo');
    phase='perfil com avatar e destaques';await navigate(p,'chat');await upload(profilePrompt);await record(p,width,'anexos');
    phase='memória de arquivo após aguarde';
    assert.equal(await talk(waitPrompt),'Confirmado.');
    assert.ok(chats.at(-1).attachments.find(a=>a.name===tfile)?.text.includes(material));
    await p.reload();await navigate(p,'chat');
    assert.equal(await p.locator('#chat-attachments .attachment-chip').count(),0);
    assert.equal(await talk(recallPrompt),material);
    assert.deepEqual(chats.at(-1).attachments.map(a=>a.name),[tfile,pfile]);
    assert.ok(chats.at(-1).attachments[0].text.includes(material));
    await talk(unrelatedPrompt);
    assert.deepEqual(chats.at(-1).attachments,[],'Pergunta sem referência não deve transportar arquivos históricos');
    phase='perfil com arquivo anteriormente enviado';
    const profile=await submit(profilePrompt);assert.ok(profile.referenceImageId);assert.ok(profile.highlights?.length);
    assert.equal(profile.copy,bio);assert.equal(profile.files.length,2);
    await preview(profile.id);await p.locator('#preview-content .profile-avatar img').waitFor();
    assert.equal(await p.locator('#preview-content .profile-card p').innerText(),bio);
    await approve();const profileFile=await download(p,width,'perfil');assert.deepEqual(profileFile.pngs['avatar.png'],[1080,1080]);
    assert.equal(profileFile.texts['bio.txt'],bio);for(const note of profile.highlights)assert.ok(profileFile.texts['destaques.txt'].includes(note.title));
    await p.locator('#close-preview').click();await navigate(p,'instagram');
    assert.deepEqual(await p.locator('#instagram-profile .highlight-block dt').allInnerTexts(),profile.highlights.map(h=>h.title));
    assert.equal(await p.locator('#instagram-profile .profile-avatar img').count(),1);
    await fit(p,['.profile-card','.highlight-block','#instagram-profile']);await record(p,width,'perfil');
    phase='carrossel e lâminas extensas';await navigate(p,'chat');await upload(carouselPrompt);
    const carousel=await submit(carouselPrompt);
    assert.equal(carousel.slides.length,3);assert.equal(carousel.files.length,2);assert.ok(carousel.referenceImageId);
    assert.deepEqual(issued.map(req=>req.attachments.map(a=>a.name)),[[tfile,pfile],[tfile,pfile]]);
    await preview(carousel.id);
    const center=p.locator('#preview-content');
    const next=p.locator('[data-slide="1"]'),back=p.locator('[data-slide="-1"]');
    assert.ok(await back.isDisabled());await center.locator('.preview-visual img').first().evaluate(async el=>el.decode());
    assert.ok(await center.locator('.preview-visual img').first().evaluate(img=>/^data:image\/(jpeg|png|webp);/i.test(img.src)),'Capa anexada ausente');
    for(let i=0;i<3;i++){
      const d=carousel.slides[i];assert.equal(trim(await center.locator('.preview-visual h3').innerText()),trim(d.title));
      assert.equal(trim(await center.locator('.slide-copy').innerText()),trim(d.body));assert.match(await p.locator('.slide-tools').innerText(),new RegExp('Slide '+(i+1)+' de 3'));
      if(i>0)assert.equal(await center.locator('.preview-visual img').getAttribute('src'),products.find(product=>product.id===d.productId).image);
      await fit(p,['#preview-dialog','#preview-content','.preview-visual','.preview-visual h3','.slide-tools','.preview-caption','.preview-caption li','.file-names']);
      if(i===1)await record(p,width,'carrossel');
      if(i<2)await next.click();
    }
    assert.ok(await next.isDisabled());await back.click();await approve();
    const exported=await download(p,width,'carrossel');assert.equal(Object.keys(exported.pngs).length,3);
    assert.ok(Object.values(exported.pngs).every(([w,h])=>w===1080&&h===1080));assert.ok(exported.texts['legenda.txt'].includes(caption));
    const frozen=structuredClone((await state()).drafts.find(d=>d.id===carousel.id));
    phase='revisão anterior e recarga';await p.locator('#request-edit').click();const revision=await submit(revisePrompt);
    assert.equal(revision.previous,carousel.id);assert.equal(revision.version,2);assert.equal(revision.heading,'A coleção em movimento');
    await preview(revision.id);await approve();await p.reload();await navigate(p,'instagram');
    await p.locator('#instagram-drafts [data-draft="'+revision.id+'"]').click();
    await center.locator('[data-draft="'+carousel.id+'"]').click();assert.ok(await p.locator('#approve-draft').isDisabled());
    assert.ok(await p.locator('#request-edit').isDisabled());assert.ok(await p.locator('#download-draft').isVisible());
    for(const name of [tfile,pfile])assert.ok((await center.locator('.file-names').innerText()).includes(name));
    assert.deepEqual((await state()).drafts.find(d=>d.id===carousel.id),frozen);
    await center.evaluate(node=>{node.scrollTop=node.scrollHeight;});await record(p,width,'versao-anterior');
    await p.locator('#close-preview').click();
    phase='reescrita com briefing original';
    await p.locator('#instagram-drafts [data-draft="'+revision.id+'"]').click();
    await p.locator('#request-edit').click();
    assert.equal(await p.locator('#chat-attachments .attachment-chip').count(),0);
    const rewritten=await submit(rewritePrompt);
    assert.equal(rewritten.previous,revision.id);assert.equal(rewritten.version,3);
    assert.equal(rewritten.copy,revisedCopy);assert.equal(rewritten.heading,revision.heading);
    assert.equal(rewritten.referenceImageId,revision.referenceImageId);
    const sent=issued.findLast(req=>req.request===rewritePrompt);
    assert.deepEqual(sent.attachments.map(a=>a.name),[tfile,pfile]);
    assert.ok(sent.attachments[0].text.includes(material));
    assert.deepEqual((await state()).drafts.find(d=>d.id===carousel.id),frozen);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('OK '+width+' px · recuperação de erros de catálogo/marca, aguarde + retomada do briefing, bio e avatar, anexos, carrossel/ZIP, v1/v2 aprovadas preservadas e v3 reescrita com arquivo no Copy.');
  } catch(error) {await record(p,width,'falha').catch(()=>{});throw Error(width+' px · '+phase+' · '+error.message);}
  finally {await ctx.close();}
}
(async()=>{const bin='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN || (fs.existsSync(bin)?bin:undefined)});
 try {const widths=process.env.ORBITA_QA_WIDTH?[Number(process.env.ORBITA_QA_WIDTH)]:[320,390,1440];
   const r=await Promise.allSettled(widths.map(w=>run(browser,w)));
   const failures=r.filter(x=>x.status==='rejected').map(x=>x.reason.message);if(failures.length)throw Error(failures.join('\n'));
 } finally {await browser.close();fs.rmSync(scratch,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
