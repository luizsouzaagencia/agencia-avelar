'use strict';

// Default is a local browser with simulated network. --online uses one isolated QA account
// and caps photo requests at the exact number requested (one shared, three with --distinct).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {navigate, signOut} = require('../agencia-piloto/check-navigation.cjs');
const {mockAccount} = require('../agencia-piloto/check-account-fixture.cjs');
const {chromium} = require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const carouselChecks = require('./check-carrossel-fotografico.cjs');
const args = process.argv.slice(2);
assert.ok(args.every(arg => ['--online','--distinct','--carousel'].includes(arg)) && new Set(args).size===args.length,
  'Use --carousel para um carrossel, --distinct para fotos distintas e --online para produção.');
const online = args.includes('--online');
const distinct = args.includes('--distinct');
const carousel = args.includes('--carousel');
const carouselBrief = carouselChecks.briefs(distinct);
const maxImages = distinct ? 3 : 1;
const pauseAfter = distinct ? 2 : 1;
const hash = input => crypto.createHash('sha256').update(input).digest('hex');
const base = online ? 'https://orbita-estudio.vercel.app' : 'http://127.0.0.1:43986';
const html = fs.readFileSync(path.join(__dirname,'public/index.html'));
const out = fs.mkdtempSync(path.join(os.tmpdir(),'orbita-campanha-'+(online?'real-':'local-')));
const sharedBrief = 'Crie um banner para a página inicial da loja e dois posts estáticos separados para o Instagram, cada um com seu próprio título e legenda. Faça uma fotografia editorial de moda mostrando uma modelo adulta com blazer de linho cru e calça de alfaiataria, à luz natural. Use exatamente a mesma fotografia como capa nas três peças. O primeiro post apresenta a silhueta e o segundo destaca a textura do linho. Use o formato vertical 4:5 nos posts. Evite ofertas, links, descontos e chamadas para compra. Entregue as três peças prontas para aprovação.';
const brief = carousel ? carouselBrief.prompt : distinct ? sharedBrief.replace('Use exatamente a mesma fotografia como capa nas três peças.',
  'Faça três fotografias realmente diferentes para esta campanha, com a mesma identidade visual. No banner, mostre a modelo de corpo inteiro. No primeiro post, um retrato lateral. No segundo, um detalhe da manga e da trama. Use uma foto diferente em cada peça.') : sharedBrief;
const photo = 'Fotografia editorial de moda de uma modelo adulta com alfaiataria em linho cru, à luz da janela, sem tipografia.';
const photoBrief = carousel ? carouselBrief.photo : distinct ? ['Direção comum: '+photo,'Banner: modelo de corpo inteiro em pé contra uma parede clara.',
  'Post 1: retrato lateral da modelo, mostrando o caimento do blazer.','Post 2: macro da manga e da trama do linho.'].join('\n') : photo;
const expandedBrief = carousel ? (distinct ? brief+'\nSlide 3, macro da manga.\nTítulo: A manga em movimento' : brief) : [
  brief,
  'Banner da loja','Título: “Alfaiataria à luz da janela”','Texto: “Conheça a proposta editorial da coleção.”',
  'Post 1 — silhueta','Título: “O corte em movimento”','Legenda: “O blazer desenha uma linha contínua.”',
  'Post 2 — textura','Título: “Trama em detalhe”','Legenda: “A luz revela as fibras do linho cru.”'
].join('\n');
const postsWithCaptions = 'Crie os posts para o Instagram e escreva uma legenda para cada. São dois posts estáticos de moda, o primeiro sobre caimento e o segundo sobre textura, com tipografia e sem fotografia.';
const typeOnly = 'Crie um banner tipográfico para a loja. Use apenas texto e formas geométricas, sem foto.';
const useAttachment = 'Crie um banner para a loja com a foto anexada como capa.';
const stageNames = ['chat','art-direction','image','image-review','compose','design'];
const report = {mode:online?'production':'fixture',campaign:distinct?'distinct':'shared',format:carousel?'carousel':'banner-and-posts',responses:[],exports:[],errors:[]};
const pending = [];
const campaignCopy = [
  {headline:'Corte e caimento',body:'O linho sob a luz natural reúne as três peças desta campanha.'},
  {headline:'Linhas da silhueta',body:'As linhas do blazer acompanham o corpo.'},
  {headline:'A trama do linho',body:'Na trama do linho ficam os detalhes.'}
];
const sleepTimeout = online ? (distinct ? 1400000 : 720000) : 18000;

async function localNetwork(context) {
  let photos;
  if(distinct) {
    const palette=await context.newPage();
    photos=await palette.evaluate(()=>['#a0542a','#184762','#365c34'].map((color,index)=>{
      const canvas=document.createElement('canvas');canvas.width=540;canvas.height=440+index*60;
      const ctx=canvas.getContext('2d'),gradient=ctx.createLinearGradient(0,0,canvas.width,canvas.height);
      gradient.addColorStop(0,color);gradient.addColorStop(1,'#ece3cb');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle=color;ctx.fillRect(80+index*65,65,160,220);
      return canvas.toDataURL('image/webp',.91);
    }));
    await palette.close();
  } else photos=['data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'../agencia-piloto/account-atlas.webp')).toString('base64')];
  let release, emitted=0, reviews=0;
  const interruptedReview=new Promise(resolve=>{release=resolve;});
  await context.route('**/*', async route => {
    const url=new URL(route.request().url());
    if (url.origin!==base) return route.abort();
    if (url.pathname==='/') return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    const endpoint=url.pathname.substring(5);
    const data=route.request().postDataJSON();
    const send=json=>route.fulfill({json:{model:'fixture-'+endpoint,...json}});
    if(endpoint==='chat') {
      if(carousel && data.message===carouselChecks.revisionRequest) {
        return send({action:'revise',answer:'Vou ajustar o título da capa.',brief:data.message,draftId:data.contextId,photoBrief:''});
      }
      if(distinct && data.message===brief && (data.distinctCampaign!==true || data.photoInDeliveries!==true)) {
        return route.fulfill({status:400,json:{error:'O cliente não declarou suporte a campanhas com imagens distintas.'}});
      }
      return send({action:'create',answer:'Vou criar as peças.',brief:data.message===brief ? expandedBrief : data.message,draftId:'',
        photoBrief:data.message===brief ? photoBrief : '',photoMode:data.message!==brief ? null : distinct?'distinct':'shared',campaignReferenceId:''});
    }
    if(endpoint==='art-direction') {
      const shots=['Retrato de corpo inteiro','Silhueta de perfil','Trama da manga'];
      return send({title:distinct?shots[emitted]:'Alfaiataria de linho',
        direction:(distinct?shots[emitted]+'. ':'')+'Luz lateral natural, folga para recorte.',size:'1536x1024'});
    }
    if(endpoint==='image') return send({src:photos[emitted++]});
    if(endpoint==='image-review') {
      if(++reviews===pauseAfter) await interruptedReview;
      return send({status:'ready',observations:carousel ? 'A luz da fotografia '+emitted+' segue a direção editorial.' : 'Referência visual recebida para a composição das peças.',adjustments:[]}).catch(()=>{});
    }
    if(endpoint==='compose') {
      if(carousel) return send({edits:data.drafts.map((draft,index)=>({
        index,...campaignCopy[0],headline:distinct ? carouselChecks.slides[2].title : carouselChecks.slides[0].title,
        cta:'Observe o corte',slides:carouselChecks.slides
      }))});
      const withBanner = data.drafts.some(draft=>draft.format==='banner');
      return send({edits:data.drafts.map((draft,index)=>({index,...campaignCopy[withBanner ? index : index+1],cta:'Observe os detalhes',slides:[]}))});
    }
    if(endpoint==='design') return send({designs:data.drafts.map((draft,index)=>({index,layout:index===1?'compacto':'editorial',position:'centro',reason:'Recorte editorial com contraste.'}))});
    return route.abort();
  });
  await mockAccount(context);
  return release;
}

async function signup(page) {
  const email='qa-campanha-'+crypto.randomUUID()+'@example.com';
  await page.locator('#account-switch').click();
  await page.locator('#account-name').fill('Teste de campanha');
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(crypto.randomBytes(30).toString('base64url'));
  await page.locator('#account-submit').click();
  await page.locator('#orbita-shell').waitFor();
  assert.equal(await page.evaluate(()=>OrbitaAccount.current().email),email);
}
async function send(page,message) {
  await page.locator('#chat-input').fill(message);
  await page.locator('#send').click();
}
async function completed(page,oldMessages) {
  await page.waitForFunction(n=>{
    const s=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+OrbitaAccount.current().id));
    return s && !s.pendingRuns?.length && s.messages.length>n && s.messages.at(-1)?.who==='assistant';
  },oldMessages,{timeout:sleepTimeout});
  return page.evaluate(()=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+OrbitaAccount.current().id)));
}
async function savedPhotos(page) {
  return page.evaluate(async ()=>{
    const account=OrbitaAccount.current();
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('orbita-arquivos-v1:'+account.id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    try {
      const files=await new Promise((resolve,reject)=>{
        const r=db.transaction('files').objectStore('files').getAll();
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      return Promise.all(files.filter(f=>f.proposal?.generatedImageId===f.id && f.src).map(async file=>{
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(file.src));
        return {id:file.id,sha:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),review:file.proposal.visualReview?.status || null};
      }));
    } finally {db.close();}
  });
}
async function pixels(page, selector, bytes) {
  return page.evaluate(async ({selector,bytes})=>{
    let canvas=document.querySelector(selector);
    if(bytes) {
      const img=new Image();
      img.src='data:image/png;base64,'+bytes; await img.decode();
      canvas=document.createElement('canvas'); canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      canvas.getContext('2d').drawImage(img,0,0);
    }
    const context=canvas.getContext('2d',{willReadFrequently:true});
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',context.getImageData(0,0,canvas.width,canvas.height).data)),n=>n.toString(16).padStart(2,'0')).join('');
  },{selector,bytes});
}

async function verifyExport(page,draft) {
  await page.locator('#messages [data-draft="'+draft.id+'"]').click();
  const selector='#preview-content canvas';
  const transcript=await page.locator('#preview-content figcaption').textContent();
  assert.ok(transcript.includes(draft.heading),'O título da peça desapareceu da transcrição da prévia.');
  const copyText=await page.locator('#preview-content').textContent();
  assert.ok(copyText.includes(draft.copy),'O texto individual não consta na prévia.');
  const size=draft.kind==='store' ? [1920,720] : [1080,1350];
  const evidence=await page.evaluate(async ({id,size})=>{
    const state=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+OrbitaAccount.current().id));
    const draft=state.drafts.find(d=>d.id===id);
    const store=AgencyAssets.forAccount(OrbitaAccount.current().id);
    const file=await store.find(draft.referenceImageId);
    if(!file?.src) throw Error('Foto de capa não encontrada no armazenamento da conta.');
    const canvas=document.querySelector('#preview-content canvas');
    if(canvas.width!==size[0]||canvas.height!==size[1]) throw Error('Dimensões da prévia divergentes.');
    const surface=document.createElement('canvas');
    surface.hidden=true;document.body.append(surface);
    // Compare the real preview to the same renderer with and without the exact saved file.
    const sample=target=>{
      const ctx=target.getContext('2d',{willReadFrequently:true}), values=[];
      for(let y=1;y<12;y++) for(let x=1;x<12;x++) values.push(...ctx.getImageData(Math.floor(x*target.width/12),Math.floor(y*target.height/12),1,1).data);
      return values.join(',');
    };
    try {
      AgencyExport.paintPreview(surface,draft,null,null,0,1,draft.slides?.[0]);
      const empty=sample(surface);
      AgencyExport.paintPreview(surface,draft,null,file.src,0,1,draft.slides?.[0]);
      const deadline=performance.now()+6000;
      while(performance.now()<deadline) {
        const rendered=sample(document.querySelector('#preview-content canvas'));
        if(rendered!==empty && rendered===sample(surface)) return {id:draft.referenceImageId,assetBytes:file.src.length};
        await new Promise(r=>requestAnimationFrame(r));
      }
      throw Error('A prévia não desenhou a fotografia salva.');
    } finally {surface.remove();}
  },{id:draft.id,size});
  const preview=await pixels(page,selector);
  assert.ok(await page.locator('#download-draft').isHidden());
  await page.locator('#approve-draft').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download-draft').click()]);
  const target=path.join(out,'peca-'+draft.id+'.zip');
  await download.saveAs(target);
  const png=path.join(out,'peca-'+draft.id+'.png');
  const meta=JSON.parse(execFileSync('python3',['-c',[
    'import sys,json,zipfile,struct,pathlib',
    'with zipfile.ZipFile(sys.argv[1]) as z:',
    ' assert z.testzip() is None',
    ' names=z.namelist(); manifest=json.loads(z.read("versao.json"))',
    ' pngs=[name for name in names if name.endswith(".png")]; assert len(pngs)==1,pngs',
    ' data=z.read(pngs[0]); pathlib.Path(sys.argv[2]).write_bytes(data)',
    ' caption=z.read("legenda.txt").decode("utf-8") if "legenda.txt" in names else None',
    ' print(json.dumps({"manifest":manifest,"dimensions":struct.unpack(">II",data[16:24]),"names":names,"caption":caption}))'
  ].join('\n'),target,png],{encoding:'utf8'}));
  assert.equal(meta.manifest.id,draft.id);
  if (draft.kind==='store') {
    assert.equal(meta.manifest.titulo,draft.heading);
    assert.equal(meta.manifest.texto,draft.copy);
  } else assert.equal(meta.caption,draft.copy,'A legenda.txt deve corresponder a este post.');
  assert.equal(meta.manifest.formato,draft.kind==='store' ? 'banner' : 'post');
  assert.deepEqual([meta.manifest.largura,meta.manifest.altura],size);
  assert.deepEqual(meta.dimensions,size);
  if(distinct && draft.kind==='instagram') assert.equal(meta.manifest.composicao,draft.postComposition);
  assert.ok(meta.names.includes(draft.kind==='store'?'banner.html':'legenda.txt'));
  assert.equal(await pixels(page,selector,fs.readFileSync(png).toString('base64')),preview,'Os pixels do ZIP diferem da prévia.');
  await page.locator('#close-preview').click();
  return {id:draft.id,title:draft.heading,body:draft.copy,kind:draft.kind,dimensions:size,reference:evidence.id,composition:draft.postComposition,pixelHash:preview,file:target};
}

async function main() {
  const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:1440,height:960},acceptDownloads:true});
  const page=await context.newPage();
  page.setDefaultTimeout(online?30000:10000);
  let imageCount=0, requestsToReview=0, releaseReview, checkpoint=[];
  try {
    if(!online) releaseReview=await localNetwork(context);
    // This cap is active even if a retry sends a second generation request.
    await context.route('**/api/image',route=>{
      if(++imageCount>maxImages) {report.errors.push('Tentativa de ultrapassar '+maxImages+' geração(ões).');return route.abort();}
      return route.fallback();
    });
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('response',r=>{
      const stage=new URL(r.url()).pathname.slice(5);
      if(!stageNames.includes(stage)) return;
      pending.push((async()=>{
        const value=await r.json().catch(()=>({}));
        const event={stage,status:r.status(),model:value.model};
        if(stage==='chat') Object.assign(event,{action:value.action,photoBrief:value.photoBrief,photoMode:value.photoMode});
        if(stage==='image' && value.src) event.pixelFile=hash(value.src);
        if(stage==='art-direction') {
          const input=r.request().postDataJSON();
          event.piecePrompt=input.prompt;
          event.references=input.referenceImages.map(hash);
        }
        if(!r.ok()) event.error=value.error;
        report.responses.push(event);
        console.log(stage+' HTTP '+event.status+(event.model?' · '+event.model:''));
      })());
    });
    const entry=await page.goto(base);
    assert.equal(entry.status(),200);
    if(online) {assert.ok((await entry.body()).equals(html),'Bundle publicado diferente do que está sendo testado.');await signup(page);}
    await navigate(page,'chat');
    const reviewing=!online && page.waitForRequest(r=>new URL(r.url()).pathname==='/api/image-review' && ++requestsToReview===pauseAfter,{timeout:18000});
    await send(page,brief);
    if(reviewing) {
      await reviewing;
      checkpoint=await savedPhotos(page);
      assert.equal(checkpoint.length,pauseAfter,'Os pixels de cada imagem concluída devem estar salvos antes do parecer.');
      assert.equal(checkpoint.filter(file=>file.review==='ready').length,pauseAfter-1);
      await page.locator('#cancel-run').click();
    }
    let workspace=await completed(page,0);
    if(!online) {
      releaseReview();
      assert.ok(workspace.messages.at(-1).retry && /interrompid/i.test(workspace.messages.at(-1).body),workspace.messages.at(-1).body);
      assert.equal(imageCount,pauseAfter,'A geração se adiantou à revisão em curso.');
      assert.equal(workspace.drafts.length,0,'Peças incompletas salvas após interrupção.');
      const n=workspace.messages.length;
      await page.reload();await navigate(page,'chat');
      await page.locator('[data-retry]').click();
      workspace=await completed(page,n);
    }
    assert.ok(!workspace.messages.at(-1).retry,workspace.messages.at(-1).body);
    assert.equal(workspace.products.length,0);
    assert.equal(workspace.messages.filter(m=>m.who==='user').length,1);
    assert.equal(imageCount,maxImages);
    if(carousel) {
      await carouselChecks.verify({page,workspace,online,distinct,maxImages,checkpoint,pending,report,pixels,savedPhotos,out});
      if(!online && distinct) {
        await carouselChecks.verifyTextRevision({page,workspace,completed,send,savedPhotos,pixels,report});
        assert.equal(imageCount,maxImages,'A revisão do título gerou uma nova fotografia.');
      }
      if(online) await signOut(page);
      assert.deepEqual(report.errors,[]);
      console.log('OK carrossel de três lâminas, '+(distinct?'três fotografias distintas':'uma foto de capa')+', uma entrega e todos os PNG idênticos às prévias.');
      return;
    }
    assert.equal(workspace.drafts.length,3,'O pedido deve entregar as três peças prontas.');
    const pieces=workspace.drafts.filter(d=>d.format==='banner'||d.kind==='instagram');
    assert.equal(pieces.filter(d=>d.format==='banner').length,1);
    assert.equal(pieces.filter(d=>d.kind==='instagram').length,2,'São dois posts diferentes, cada um com prévia e arquivo próprios.');
    for (const field of ['heading','copy']) {
      const texts=pieces.map(d=>d[field].trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' '));
      assert.equal(new Set(texts).size,3,'Cada peça precisa ter seu próprio conteúdo em '+field+'.');
    }
    if(!online) assert.deepEqual(pieces.map(d=>({headline:d.heading,body:d.copy})),campaignCopy,
      'O briefing expandido misturou textos entre o banner e os posts.');
    const assetIds=pieces.map(d=>d.referenceImageId);
    assert.ok(pieces.every(d=>d.referenceImageId && d.coverArtDirection?.model && d.coverVisualReview?.model && !d.approvedAt));
    assert.equal(new Set(assetIds).size,maxImages,'As capas devem seguir a escolha de fotos do pedido.');
    if(distinct) assert.deepEqual(pieces.filter(d=>d.kind==='instagram').map(d=>d.postComposition),['full-photo','photo-detail']);
    await Promise.all(pending);
    const generated=report.responses.filter(r=>r.stage==='image' && r.status===200).map(r=>r.pixelFile);
    const saved=await savedPhotos(page);
    assert.deepEqual(assetIds.map(id=>saved.find(f=>f.id===id)?.sha),distinct?generated:Array(3).fill(generated[0]),
      'O arquivo de cada peça deve ser exatamente a respectiva geração.');
    assert.equal(new Set(generated).size,maxImages);
    for(const file of checkpoint) assert.equal(saved.find(f=>f.id===file.id)?.sha,file.sha,'A retomada alterou uma das imagens já gravadas.');
    report.photos=saved;
    const completedRun=workspace.runs.at(-1);
    assert.equal(completedRun.drafts.length,3);
    assert.deepEqual(new Set(completedRun.drafts),new Set(pieces.map(d=>d.id)));
    assert.ok(pieces.every(d=>workspace.messages.at(-1).drafts.includes(d.id)));
    await page.reload();await navigate(page,'chat');
    for(const draft of pieces) report.exports.push(await verifyExport(page,draft));
    await Promise.all(pending);
    for(const stage of stageNames) assert.ok(report.responses.some(r=>r.stage===stage && r.status===200 && r.model),'Faltou confirmação de '+stage);
    for(const stage of ['image','art-direction',...(online?['image-review']:[])]) assert.equal(report.responses.filter(r=>r.stage===stage).length,maxImages,'Quantidade inesperada de etapas fotográficas: '+stage);
    assert.ok(report.responses.some(r=>r.stage==='chat' && r.action==='create' && r.photoBrief?.trim()));
    if(distinct) {
      const directions=report.responses.filter(event=>event.stage==='art-direction');
      assert.equal(new Set(directions.map(d=>d.piecePrompt)).size,3,'Cada direção deve receber seu próprio enquadramento.');
      assert.deepEqual(directions[0].references,[],'Campanha nova deve começar apenas com o briefing.');
      if(!online) {
        for(const d of directions.slice(1)) assert.deepEqual(d.references,[generated[0]],'As fotos seguintes precisam da referência visual correta.');
      } else assert.ok(directions.slice(1).every(d=>d.references.length===1));
      for(const stage of ['chat','compose','design']) assert.equal(report.responses.filter(r=>r.stage===stage).length,1,
        'O plano persistido deveria dispensar nova chamada de '+stage+' na retomada.');
      await navigate(page,'agents');
      await page.locator('#constellation [data-agent="Design"]').click();
      const history=await page.locator('#agent-details .history-list li').first().innerText();
      for(const name of ['Banner','Post 1','Post 2']) {
        assert.ok(history.includes('Definir a direção de arte · '+name));
        assert.ok(history.includes('Gerar a imagem · '+name));
        const steps=completedRun.tasks.filter(task=>task.subject===name);
        assert.deepEqual(steps.map(t=>[t.agent,t.state]),[['Design','done'],['Design','done'],['Revisor','done']]);
      }
      await navigate(page,'chat');
      assert.ok(report.responses.some(r=>r.stage==='chat' && r.photoMode==='distinct'));
      assert.equal(new Set(report.exports.map(r=>r.pixelHash)).size,3);
    }
    if(!online) {
      await send(page,typeOnly);
      const next=await completed(page,workspace.messages.length);
      assert.ok(!next.messages.at(-1).retry,next.messages.at(-1).body);
      assert.equal(next.drafts.at(-1).format,'banner');
      assert.ok(!next.drafts.at(-1).referenceImageId);
      await page.locator('#chat-files').setInputFiles({
        name:'colecao-autorizada.webp',mimeType:'image/webp',buffer:fs.readFileSync(path.join(__dirname,'../agencia-piloto/account-atlas.webp'))
      });
      await page.locator('#attachment-status').filter({hasText:/pront/i}).waitFor();
      await send(page,useAttachment);
      const supplied=await completed(page,next.messages.length);
      const banner=supplied.drafts.at(-1);
      assert.equal(banner.format,'banner');
      assert.ok(!supplied.messages.at(-1).retry);
      const sent=supplied.messages.findLast(m=>m.who==='user').files;
      assert.equal(sent.length,1);
      assert.equal(banner.referenceImageId,sent[0].id,'A composição deve usar a capa fornecida.');
      await send(page,postsWithCaptions);
      const separate=await completed(page,supplied.messages.length);
      assert.ok(!separate.messages.at(-1).retry,separate.messages.at(-1).body);
      const pair=separate.drafts.slice(supplied.drafts.length);
      assert.equal(pair.length,2,'“Crie os posts e escreva uma legenda para cada” deve gerar duas peças.');
      assert.ok(pair.every(d=>d.kind==='instagram' && d.format==='post' && !d.referenceImageId));
      assert.deepEqual(pair.map(d=>({headline:d.heading,body:d.copy})),campaignCopy.slice(1));
      assert.equal(imageCount,maxImages);
    } else await signOut(page);
    assert.deepEqual(report.errors,[]);
    console.log('OK '+(distinct?'três fotos distintas':'fotografia compartilhada')+', duas peças de Instagram e banner, arquivos aprovados com os mesmos pixels das prévias.');
  } finally {
    releaseReview?.();
    await Promise.allSettled(pending);
    fs.writeFileSync(path.join(out,'resultado.json'),JSON.stringify(report,null,2),{mode:0o600});
    console.log('Evidência: '+out);
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
