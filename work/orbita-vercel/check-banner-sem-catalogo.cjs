'use strict';
const {navigate,signOut}=require('../agencia-piloto/check-navigation.cjs');

// Default: exercise the bundled application with explicit local fixtures for account, Copy and Design.
// ORBITA_QA_DIRECT=1 checks OpenAI IDs, research citations and mobile re-login in the same synthetic account.
// ORBITA_QA_BANNER_TYPOGRAPHIC=1 checks the full-width treatment and title emphasis.
// ORBITA_QA_BANNER_ARTWORK=1 checks one Design-owned illustrated banner, revision and export.
// --online uses the production alias, a fresh synthetic account and live models. No credentials are retained.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
let playwright;
try { playwright=require('playwright'); } catch {
  playwright=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
}
const args=process.argv.slice(2);
const online=args[0]==='--online';
assert.ok(!args.length || (online && args.length===1) || (args[0]==='--html' && args.length===2),'Use --html ARQUIVO ou --online.');
const base=online ? 'https://orbita-estudio.vercel.app' : 'http://127.0.0.1:43973';
const direct=process.env.ORBITA_QA_DIRECT==='1' ? require('./check-openai-direta.cjs') : null;
const fixtureModel=role=>direct?(role==='design'?'gpt-5.2-2025-12-11':'gpt-6.2-astra'):'qa-'+role;
const password=crypto.randomBytes(26).toString('base64url');
const preferences='Meu público são mulheres que preferem peças discretas.';
const recall='Qual público eu descrevi?';
const emulateOverquestioning=!online && process.env.ORBITA_QA_ROUTE_REPLY==='1';
const emulateCatalogBlock=!online && process.env.ORBITA_QA_ROUTE_CATALOG==='1';
const typography=!online && process.env.ORBITA_QA_BANNER_TYPOGRAPHIC==='1';
const artwork=!online && process.env.ORBITA_QA_BANNER_ARTWORK==='1';
assert.ok(!(typography && artwork),'Selecione apenas um dos dois tratamentos do banner em cada teste.');
const artworkBrief='Monotipia de uma trama de fios em verde-petróleo no terço direito sobre papel marfim.';
const requested=artwork ? 'Crie um banner para uma loja de roupas em linho com uma ilustração original da trama dos fios, sem fotografia e sem texto de apoio.' :
  'quero criar uma banner para uma loja de roupa extremamente profissional.';
const expandedBrief='Crie um banner institucional para uma loja de roupas dirigido a mulheres que preferem peças discretas. Não invente produtos, preços ou estoque.';
const oneLine=s=>s.replace(/\s+/g,' ').trim();
const revisedHeading='Entre linhas e formas';
const adjust='Troque o título para “'+revisedHeading+'”.';
const adjustLayout='Ajuste apenas o botão da composição para o estilo sólido. Preserve a arte, o título e os textos.';
const unsupported=/R\$|US\$|\d\s*%|\bSKU\b|frete grátis|\d+\s*x\s+(?:de|sem juros)|caneca brisa|prato duna|vaso terra|casa senda|mesa natural/i;
const identity={id:crypto.randomUUID(),name:'Órbita QA Banner',email:'qa-banner-'+crypto.randomUUID()+'@example.com'};
const retained=process.env.ORBITA_QA_BANNER_DIR;
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-banner-'));
if(retained) fs.mkdirSync(retained,{recursive:true});
const workspace=page=>page.evaluate(()=>{
  const me=window.OrbitaAccount.current();
  if (!me || !me.email.startsWith('qa-banner-')) throw Error('Identidade sintética não confirmada.');
  return JSON.parse(localStorage.getItem('orbita-estudio-v1:'+me.id));
});

async function setUpLocal(context) {
  const markup=fs.readFileSync(args[0]==='--html'?args[1]:path.join(__dirname,'public/index.html'),'utf8');
  let artworkSrc;
  if (artwork) {
    const page=await context.newPage();
    artworkSrc=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=1920; canvas.height=720;
      const g=canvas.getContext('2d');
      g.fillStyle='#efeae0'; g.fillRect(0,0,1920,720);
      g.fillStyle='#156274'; g.fillRect(1220,0,700,720);
      return canvas.toDataURL('image/webp',.94);
    });
    await page.close();
  }
  let registered=false;
  await context.route(base+'/**',async route=>{
    const endpoint=new URL(route.request().url()).pathname;
    const send=json=>route.fulfill({json});
    if(endpoint==='/') return route.fulfill({contentType:'text/html; charset=utf-8',body:markup});
    if(endpoint==='/api/account') return send({account:registered?identity:null});
    if(['/api/account/register','/api/account/login'].includes(endpoint)) {
      assert.equal(route.request().postDataJSON().password,password);
      assert.equal(route.request().postDataJSON().email,identity.email);
      registered=true;
      return send({account:identity});
    }
    if(endpoint==='/api/account/logout') {registered=false;return send({account:null});}
    if(endpoint==='/api/status') return send({service:'orbita-local',ready:true,model:fixtureModel('copy'),provider:'openai',accountRequired:true,authenticated:registered});
    if(endpoint==='/api/chat') {
      const input=route.request().postDataJSON();
      const revision=input.message===adjust || (artwork && input.message===adjustLayout);
      if(direct && input.message===direct.question) return send({model:fixtureModel('conversa'),answer:'Vou consultar a W3C.',action:'research',brief:input.message,draftId:''});
      if(emulateOverquestioning && input.message===requested) return send({
        model:fixtureModel('conversa'),action:'reply',answer:'Antes de criar, preciso do objetivo, das cores e do tamanho.',brief:'',draftId:''
      });
      if(emulateCatalogBlock && input.message===requested) return send({
        model:fixtureModel('conversa'),action:'create',answer:'Vou preparar o banner.',brief:expandedBrief,draftId:''
      });
      const creation=input.message===requested;
      const remembered=input.history?.some(m=>m.role==='user' && m.content===preferences);
      const answer=creation?'Vou preparar o banner da loja.':revision?'Vou ajustar o título do banner.':input.message===preferences?'Anotei sua preferência de público.':
        remembered?'Você descreveu mulheres que preferem peças discretas.':'Ainda não recebi essa informação.';
      return send({model:fixtureModel('conversa'),answer,action:creation?'create':revision?'revise':'reply',brief:creation||revision?input.message:'',
        ...(artwork?{agent:creation||revision?'Design':'Orquestrador',photoBrief:''}:{}),
        draftId:revision?(input.contextId||input.drafts.at(-1)?.id):''});
    }
    if(endpoint==='/api/research' && direct) return send({model:fixtureModel('pesquisa'),answer:'A imagem informativa pede uma descrição pertinente [1]. A decorativa usa alt vazio [2]. A funcional identifica a ação [3].',sources:direct.fixtures});
    if(endpoint==='/api/compose' && process.env.ORBITA_QA_CAPTURE_LOCAL_COMPOSE)
      fs.writeFileSync(process.env.ORBITA_QA_CAPTURE_LOCAL_COMPOSE,JSON.stringify(route.request().postDataJSON(),null,2),{mode:0o600});
    if(endpoint==='/api/compose') return send({model:fixtureModel('copy'),...(artwork?{agent:'Design'}:{}),edits:[{index:0,headline:'Linhas de movimento',body:'Vista as formas que acompanham seu ritmo.',cta:'Explore o estilo',slides:[]}]});
    if(endpoint==='/api/design') return send({model:fixtureModel('design'),designs:[{index:0,layout:'editorial',position:typography?'centro':'direita',
      reason:'Hierarquia editorial com respiro para o título.',
      ...(artwork?{bannerTreatment:'art-led',bannerPalette:'ivory-graphite',bannerCta:route.request().postDataJSON().request.includes('sólido')?'solid':'outline',bannerArtworkBrief:artworkBrief}:{}),
      ...(typography?{bannerTreatment:'type-led',bannerPalette:'ivory-graphite',bannerCta:'outline',bannerEmphasis:'de movimento'}:{})}]});
    if(artwork && endpoint==='/api/art-direction') return send({model:fixtureModel('design'),title:'Trama em monotipia',direction:artworkBrief,size:'1920x720'});
    if(artwork && endpoint==='/api/image') return send({model:'qa-image',src:artworkSrc});
    return route.fulfill({status:404,body:''});
  });
}

async function conversation(page) {
  for(const [i,message] of [preferences,recall].entries()) {
    await page.locator('#chat-input').fill(message);
    await page.locator('#send').click();
    await page.waitForFunction(count=>{
      const current=window.OrbitaAccount.current();
      const state=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+current.id));
      return state?.messages.filter(m=>m.who==='assistant').length>=count;
    },i+1,{timeout:online?165000:8000,polling:100});
    const state=await workspace(page);
    assert.deepEqual(state.drafts,[]);
    const last=state.messages.filter(m=>m.who==='assistant').at(-1);
    assert.ok(last.body.trim() && !last.retry,'A conversa deve responder sem falha');
    if(i===1) {
      assert.match(last.body,/mulher|feminino/i);
      assert.match(last.body,/discret|sóbri|minimalist/i,'A resposta deve recuperar a preferência do primeiro turno');
    }
  }
  const calls=await page.evaluate(()=>window.bannerReceipts);
  assert.equal(calls.length,2);
  for(const [i,call] of calls.entries()) {
    assert.equal(call.name,'/api/chat');assert.equal(call.status,200);assert.equal(call.out.action,'reply');
    if(direct) direct.actualModel(call.out.model);
    assert.ok(call.out.answer?.trim());assert.equal(call.req.message,[preferences,recall][i]);
  }
  assert.ok(calls[1].req.history.some(m=>m.role==='user' && m.content===preferences),'Primeiro turno ausente do histórico');
  console.log('OK conversa de dois turnos: o agente recuperou o público informado, sem entrega ou chamada de criação.');
}

async function send(page,prompt,version) {
  const messageOffset=(await workspace(page))?.messages.length || 0;
  await page.locator('#chat-input').fill(prompt);
  await page.locator('#send').click();
  await page.waitForFunction(({version,prompt,messageOffset})=>{
    const s=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+window.OrbitaAccount.current().id));
    const user=s?.messages?.slice(messageOffset).find(m=>m.who==='user' && m.body===prompt);
    return (user && s.messages.some(m=>m.who==='assistant' && (m.runId===user.runId || m.retry===user.runId))) || s?.drafts?.length>=version;
  },{version,prompt,messageOffset},{timeout:online?285000:9000,polling:100});
  const state=await workspace(page);
  if (state.drafts.length<version) throw Error('Sem entrega v'+version+'. '+(state.messages.at(-1)?.body||''));
  const draft=state.drafts.find(d=>d.version===version);
  assert.equal(draft?.format,'banner');
  assert.equal(draft.kind,'store');
  for(const key of ['products','productIds']) assert.deepEqual(draft[key],[],key);
  assert.deepEqual(draft.slides??[],[],'Banner não contém lâminas do Instagram');
  assert.deepEqual(state.products,[]);
  assert.ok(draft.heading.trim() && draft.cta.trim());
  if (artwork) assert.equal(draft.copy,'','A direção sem texto de apoio deve sobreviver à composição e às revisões.');
  else assert.ok(draft.copy.trim());
  assert.doesNotMatch([draft.heading,draft.copy,draft.cta].join(' '),unsupported);
  return draft;
}

async function openReview(page,draft) {
  await page.locator('#messages [data-draft="'+draft.id+'"]').click();
  const panel=page.locator('#preview-dialog');
  await panel.waitFor();
  const content=page.locator('#preview-content');
  const text=await content.innerText();
  for (const value of [draft.heading,draft.copy,draft.cta]) assert.ok(oneLine(text).includes(oneLine(value)),'Texto aprovado deve aparecer na prévia: '+value);
  assert.doesNotMatch(text,unsupported);
  assert.equal(await content.locator('.product-card,.product-photo,.slide-tools').count(),0);
  const canvas=content.locator('.banner-preview canvas');
  assert.equal(await canvas.getAttribute('width'),'1920');
  assert.equal(await canvas.getAttribute('height'),'720');
  const box=await canvas.boundingBox();
  assert.ok(box.width>180 && Math.abs(box.width/box.height-8/3)<0.02,'Prévia deve manter proporção 8:3');
  if (artwork) {
    await page.waitForFunction(()=>{
      const c=document.querySelector('#preview-content .banner-preview canvas');
      const [r,g,b]=c.getContext('2d').getImageData(1820,350,1,1).data;
      return r<65 && g>75 && b>85 && b>g;
    },null,{timeout:5000});
  }
  for(const value of [draft.heading,draft.copy,draft.cta]) assert.ok(oneLine(await content.locator('.banner-preview figcaption').innerText()).includes(oneLine(value)));
  return canvas.evaluate(async c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))].join(',');
  });
}

async function approveDownload(page,name) {
  assert.ok(await page.locator('#download-draft').isHidden(),'Exportação deve aguardar aprovação');
  await page.locator('#approve-draft').click();
  await page.locator('#download-draft').waitFor();
  let downloadFolder;
  let cdp;
  if (process.env.ORBITA_QA_RESUME_CDP) {
    const folder=fs.mkdtempSync(path.join(temp,'download-'));
    cdp=await page.context().newCDPSession(page);
    const {targetInfo}=await cdp.send('Target.getTargetInfo');
    await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',browserContextId:targetInfo.browserContextId,downloadPath:folder,eventsEnabled:true});
    downloadFolder=folder;
  }
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:20000}),page.locator('#download-draft').click()]);
  assert.match(download.suggestedFilename(),/\.zip$/i);
  const filename=path.join(temp,name+'.zip');
  if (downloadFolder) {
    // Chrome writes into the private collection directory, even when the browser's old
    // Playwright controller still owns the original file-downloaded notification.
    const source=path.join(downloadFolder,path.basename(download.suggestedFilename()));
    const until=Date.now()+7000;
    while(!fs.existsSync(source) && Date.now()<until) await new Promise(r=>setTimeout(r,80));
    fs.copyFileSync(source,filename);
    await cdp.detach();
  } else await download.saveAs(filename);
  if(retained) fs.copyFileSync(filename,path.join(retained,name+'.zip'));
  return filename;
}

async function verifyFiles(browser,zip,draft,previewDigest) {
  const dest=path.join(temp,draft.id);
  fs.mkdirSync(dest);
  // Read by extension, verify CRCs and dimensions before copying only the two known contents.
  execFileSync('python3',['-c',[
    'import sys, zipfile, struct, pathlib',
    'dest=pathlib.Path(sys.argv[2])',
    'with zipfile.ZipFile(sys.argv[1]) as z:',
    ' assert z.testzip() is None',
    ' files=[n for n in z.namelist() if not n.endswith("/")]; assert len(files)==len(set(files))',
    ' assert set(files)=={"banner.png","banner.html","versao.json"}',
    ' for ext in (".png",".html",".json"):',
    '  matches=[n for n in files if n.lower().endswith(ext)]; assert len(matches)==1,(ext,files)',
    '  name=matches[0]; assert pathlib.PurePosixPath(name).name==name,name',
    '  data=z.read(name)',
    '  if ext==".png": assert data[:8]==bytes([137,80,78,71,13,10,26,10]) and struct.unpack(">II",data[16:24])==(1920,720)',
    '  (dest/name).write_bytes(data)'
  ].join('\n'),zip,dest],{timeout:8000});
  const meta=JSON.parse(fs.readFileSync(path.join(dest,'versao.json'),'utf8'));
  assert.deepEqual([meta.id,meta.formato,meta.versao,meta.largura,meta.altura],[draft.id,'banner',draft.version,1920,720]);
  assert.deepEqual([meta.titulo,meta.texto,meta.chamada,meta.produtos],[draft.heading,draft.copy,draft.cta,[]]);
  if (typography) assert.deepEqual([meta.tratamento,meta.paleta,meta.estiloDaChamada],['type-led','ivory-graphite','outline']);
  if (artwork) assert.deepEqual([meta.tratamento,meta.referencia],['art-led',draft.referenceImageId]);
  assert.ok(Date.parse(meta.aprovadoEm)>0);
  const files=fs.readdirSync(dest);
  const context=await browser.newContext({viewport:{width:1366,height:768},offline:true});
  const external=[];
  try {
    const page=await context.newPage();
    page.on('request',r=>{if(/^https?:/i.test(r.url())) external.push(r.resourceType());});
    await page.goto(pathToFileURL(path.join(dest,files.find(n=>n.endsWith('.html')))).href);
    const text=await page.locator('body').innerText();
    for(const value of [draft.heading,draft.copy,draft.cta]) assert.ok(oneLine(text).includes(oneLine(value)),'HTML offline precisa preservar o texto: '+value);
    if (artwork) assert.equal(await page.locator('.story p').count(),0);
    assert.doesNotMatch(text,unsupported);
    assert.equal(await page.locator('h1').innerText(),draft.heading);
    assert.equal(await page.locator('a[href]').count(),0,'Conta sem URL não tem destino de loja confirmado');
    if (typography) {
      assert.equal(await page.locator('.mobile-art,.graphic').count(),0,'O banner tipográfico não tem espaço reservado para foto');
      if (draft.heading.endsWith(' de movimento')) {
        assert.equal(await page.locator('h1 em').innerText(),'de movimento');
      } else {
        assert.equal(await page.locator('h1 em').count(),0,'O destaque antigo não pode aparecer em um título revisado.');
      }
      const embedded=await page.locator('.plate').getAttribute('src');
      assert.deepEqual(Buffer.from(embedded.split(',')[1],'base64'),fs.readFileSync(path.join(dest,'banner.png')));
    }
    for(const width of [1366,390,320]) {
      await page.setViewportSize({width,height:800});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'HTML offline deve caber em '+width+'px');
      if (artwork) {
        assert.equal(await page.locator('.mobile-art').isVisible(),width<=390);
        if (width>390) assert.ok((await page.locator('.action').boundingBox()).x<width/2,'A chamada deve ficar na área de leitura da arte.');
        else assert.ok((await page.locator('.mobile-art').boundingBox()).y < (await page.locator('.story').boundingBox()).y,'O celular deve exibir a arte e o texto em sequência.');
      }
      if ((typography || artwork) && width<=390) {
        assert.ok((await page.locator('.action').boundingBox()).height>=44,'O botão deve permanecer legível e acessível no celular');
      }
    }
    assert.deepEqual(external,[],'HTML autocontido fez pedidos externos');
    await page.goto(pathToFileURL(path.join(dest,files.find(n=>n.endsWith('.png')))).href);
    const signature=await page.locator('img').evaluate(async img=>{
      await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=480;canvas.height=180;
      const g=canvas.getContext('2d');
      g.drawImage(img,0,0,480,180);
      const pixels=g.getImageData(0,0,480,180).data,colors=new Set();
      let opaque=0;
      for(let i=0;i<pixels.length;i+=4) {
        if(pixels[i+3]>200) opaque++;
        colors.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);
      }
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;g.drawImage(img,0,0);
      const full=g.getImageData(0,0,canvas.width,canvas.height).data;
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',full))].join(',');
      return {hash,colors:colors.size,coverage:opaque/(480*180),width:img.naturalWidth,height:img.naturalHeight,
        backdrop:[...g.getImageData(1850,350,1,1).data]};
    });
    assert.ok(signature.colors>=60 && signature.coverage>0.8, 'PNG sem composição visível: '+JSON.stringify(signature));
    assert.equal(signature.width,1920);assert.equal(signature.height,720);
    assert.equal(signature.hash,previewDigest,'Raster exportado difere da prévia aprovada');
    if (typography) assert.deepEqual(signature.backdrop,[244,240,232,255],'O marfim deve ocupar toda a largura da peça.');
    return crypto.createHash('sha256').update(fs.readFileSync(path.join(dest,files.find(n=>n.endsWith('.png'))))).digest('hex');
  } finally { await context.close(); }
}

async function main() {
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  // Optional, loopback-only debugging keeps this synthetic session alive if the live provider fails.
  const resumePort=process.env.ORBITA_QA_RESUME_CDP ? Number(process.env.ORBITA_QA_RESUME_CDP) : 0;
  if(resumePort) assert.ok(online && Number.isInteger(resumePort) && resumePort>0 && resumePort<65536);
  let diagnosticPort;
  if(online && !resumePort && process.env.ORBITA_QA_KEEP_FAILURE==='1') {
    const reserve=require('node:net').createServer();
    await new Promise((resolve,reject)=>reserve.once('error',reject).listen(0,'127.0.0.1',resolve));
    diagnosticPort=reserve.address().port;
    await new Promise(resolve=>reserve.close(resolve));
  }
  const browser=resumePort ? await playwright.chromium.connectOverCDP('http://127.0.0.1:'+resumePort) : await playwright.chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||(fs.existsSync(chrome)?chrome:undefined),
    args:diagnosticPort?['--remote-debugging-address=127.0.0.1','--remote-debugging-port='+diagnosticPort]:[]});
  let page,stage='cadastro';
  const jsErrors=[];
  try {
    let context;
    if (resumePort) {
      for (const candidate of browser.contexts().flatMap(ctx=>ctx.pages())) {
        if (new URL(candidate.url()).origin!==base) continue;
        const me=await candidate.evaluate(()=>window.OrbitaAccount.current());
        if (!me?.email.startsWith('qa-banner-') || me.name!==identity.name) continue;
        page=candidate;
        context=page.context();
        identity.email=me.email;
        break;
      }
      assert.ok(page,'O navegador de QA não tem a aba sintética autenticada.');
    } else {
      context=await browser.newContext({acceptDownloads:true,viewport:{width:1366,height:900},reducedMotion:'reduce'});
      if(!online) await setUpLocal(context);
      page=await context.newPage();
    }
    page.setDefaultTimeout(11000);
    page.on('pageerror',e=>jsErrors.push(e.message));
    // Capture only the synthetic brief, status and structured agent response, in page.
    // The response is still returned to the application and validated by its own protocol.
    if(!resumePort) await page.addInitScript((artwork)=>{
      const nativeFetch=window.fetch;
      window.bannerReceipts=[];
      window.fetch=async function(input,init) {
        const response=await nativeFetch.apply(this,arguments);
        const name=new URL(typeof input==='string'?input:input.url,location.href).pathname;
        if(artwork && (name==='/api/image'||name==='/api/art-direction'||name==='/api/image-review')) {
          const req=JSON.parse(init.body);
          window.bannerReceipts.push({name,status:response.status,req:{prompt:req.prompt,size:req.size,agent:req.agent}});
        } else if(name==='/api/chat'||name==='/api/compose'||name==='/api/design'||name==='/api/research') {
          const req=JSON.parse(init.body);
          const receipt={name,status:response.status,req};
          window.bannerReceipts.push(receipt);
          try {receipt.out=await response.clone().json();} catch {}
        }
        return response;
      };
    },artwork);
    const hasDraft=resumePort && (await workspace(page))?.drafts.length===1;
    if(!hasDraft) await page.goto(base);
    else if(await page.locator('#preview-dialog').isVisible()) await page.locator('#close-preview').click();
    if (!resumePort) {
      await page.locator('#account-switch').click();
      await page.locator('#account-name').fill(identity.name);
      await page.locator('#account-email').fill(identity.email);
      await page.locator('#account-password').fill(password);
      await page.locator('#account-submit').click();
    }
    await page.locator('#orbita-shell').waitFor();
    assert.equal(await page.evaluate(()=>window.OrbitaAccount.current().email),identity.email);
    if(direct) await direct.status(page);
    if(direct && process.env.ORBITA_QA_ORACLE_ONLY==='1') {
      stage='pesquisa isolada do Oráculo';
      await direct.research(page,online);
      await signOut(page);
      await page.locator('#account-form').waitFor();
      assert.deepEqual(jsErrors,[]);
      return;
    }
    await navigate(page,'catalog');
    assert.equal(await page.locator('#products .product-card').count(),0);
    await navigate(page,'chat');
    stage='conversa livre em dois turnos, antes de pedir uma criação';
    if (resumePort) {
      const previous=await workspace(page);
      assert.ok(previous.drafts.length<=1 && !previous.drafts[0]?.approvedAt,'Retomada exige conta com no máximo um banner em revisão');
      assert.ok(previous.messages.some(m=>m.who==='user' && m.body===preferences));
      assert.ok(previous.messages.some(m=>m.who==='user' && m.body===recall));
      console.log('OK retomando a conversa da conta sintética existente, sem novo cadastro.');
    } else await conversation(page);
    stage='geração do banner pelo pedido exato';
    const first=hasDraft ? (await workspace(page)).drafts[0] : await send(page,requested,1);
    const receipts=await page.evaluate(()=>window.bannerReceipts);
    const router=receipts.find(r=>r.name==='/api/chat' && r.req.message===requested);
    assert.ok(router?.status===200 && ['create','reply'].includes(router.out?.action));
    if(emulateOverquestioning) assert.equal(router.out.action,'reply');
    else if(!online) assert.equal(router.out.action,'create');
    if(router.out.action==='create') assert.ok(router.out.brief.trim());
    assert.ok(router.req.history.some(m=>m.role==='user' && m.content===preferences));
    const pair=['compose','design'].map(name=>receipts.find(r=>r.name==='/api/'+name));
    for(const r of pair) {
      assert.ok(r,'Uma rota de agente não foi chamada.');
      assert.equal(r.status,200);assert.ok(r.out?.model);
      if(direct) direct.actualModel(r.out.model);
      // The live conversation agent may expand the brief using the user's previous messages.
      assert.match(r.req.request,/banner|faixa/i);
      if(emulateCatalogBlock) assert.equal(r.req.request,expandedBrief);
      assert.equal(r.req.drafts.length,1);
      assert.equal(r.req.drafts[0].format,'banner');
      assert.deepEqual(r.req.drafts[0].products,[]);assert.deepEqual(r.req.drafts[0].slides,[]);
    }
    assert.equal(first.model,pair[0].out.model);
    assert.equal(first.design.model,pair[1].out.model);
    assert.equal(first.design.layout,pair[1].out.designs[0].layout);
    assert.equal(first.design.position,pair[1].out.designs[0].position);
    assert.equal(oneLine(first.heading),oneLine(pair[0].out.edits[0].headline));
    const initial=await workspace(page);
    const generation=initial.runs.find(run=>run.drafts?.includes(first.id));
    assert.ok(generation);
    if (artwork) {
      assert.equal(first.assignedAgent,'Design');
      assert.deepEqual([...new Set(generation.tasks.map(t=>t.agent))],['Design']);
      assert.equal(first.design.bannerTreatment,'art-led');
      assert.equal(first.coverImageModel,'qa-image');
      assert.ok(first.referenceImageId);
      const layers=receipts.filter(r=>r.name==='/api/image');
      assert.equal(layers.length,1,'Uma arte original deve consumir somente uma geração.');
      assert.equal(layers[0].req.size,'1920x720');
      assert.ok(layers[0].req.prompt.includes(artworkBrief));
      assert.equal(receipts.filter(r=>r.name==='/api/image-review').length,0);
    } else {
      for(const agent of ['Copy','Design','Revisor']) assert.ok(generation.tasks.some(t=>t.agent===agent && t.state==='done'), agent+' não concluiu');
    }
    if(router.out.action==='reply') console.log('OK pedido explícito também avançou quando o roteador sugeriu pedir mais informação.');
    console.log(artwork?'OK Design criou uma arte original em uma única geração.':'OK pedido exato → Copy '+first.model+' e Design '+first.design.model+', com Revisor e catálogo vazio.');
    stage='prévia e exportação v1';
    const view1=await openReview(page,first);
    const png1=await verifyFiles(browser,await approveDownload(page,'banner-v1'),first,view1);
    console.log('OK prévia v1, ZIP aprovado, arquivo HTML offline em 1366/390 px e PNG decodificado de 1920×720.');
    stage='revisão e exportação v2';
    await page.locator('#request-edit').click();
    const second=await send(page,adjust,2);
    assert.equal(second.heading,revisedHeading);assert.equal(second.previous,first.id);
    if (artwork) {
      assert.equal(second.referenceImageId,first.referenceImageId,'Revisar o título deve manter a arte original.');
      assert.equal(await page.evaluate(()=>window.bannerReceipts.filter(r=>r.name==='/api/image').length),1,'Trocar o título não deve comprar outra geração.');
    }
    const revision=await page.evaluate(()=>window.bannerReceipts.filter(r=>r.name==='/api/chat').at(-1));
    assert.equal(revision.req.message,adjust);
    assert.equal(revision.req.contextId,first.id);
    assert.equal(revision.out.action,'revise');
    assert.equal(revision.out.draftId,first.id);
    const view2=await openReview(page,second);
    const png2=await verifyFiles(browser,await approveDownload(page,'banner-v2'),second,view2);
    assert.notEqual(png1,png2,'Trocar título precisa alterar o PNG');
    stage='recarga e histórico';
    await page.reload();
    await page.locator('#orbita-shell').waitFor();
    await navigate(page,'catalog');
    await page.locator('#store-sections [data-draft="'+second.id+'"]').click();
    assert.ok(await page.locator('#download-draft').isVisible());
    await page.locator('#preview-content [data-draft="'+first.id+'"]').click();
    assert.ok((await page.locator('#preview-content').innerText()).includes(first.heading));
    assert.ok(await page.locator('#download-draft').isVisible());
    const state=await workspace(page);
    assert.deepEqual(state.products,[]);assert.equal(state.drafts.length,2);
    assert.deepEqual(state.drafts.map(d=>[d.id,d.heading,Boolean(d.approvedAt)]),[[first.id,first.heading,true],[second.id,revisedHeading,true]]);
    await page.locator('#close-preview').click();
    if (artwork) {
      await page.locator('#store-sections [data-draft="'+second.id+'"]').click();
      await page.locator('#request-edit').click();
      const third=await send(page,adjustLayout,3);
      assert.equal(third.previous,second.id);
      assert.equal(third.heading,second.heading);
      assert.equal(third.referenceImageId,second.referenceImageId);
      assert.equal(third.design.bannerCta,'solid');
      assert.equal(await page.evaluate(()=>window.bannerReceipts.filter(r=>r.name==='/api/image').length),0,'Ajustar o botão não deve gerar outra arte.');
      console.log('OK ajuste de botão após recarga mantém a ilustração, o título revisado e o corpo vazio.');
    }
    if(direct) {stage='pesquisa com o Oráculo e três fontes';await direct.research(page,online);}
    await signOut(page);
    await page.locator('#account-form').waitFor();
    if(direct && !resumePort) {stage='novo login em viewport móvel';await direct.mobileSession(page,identity,password,second.id);}
    assert.deepEqual(jsErrors,[]);
    console.log('OK revisão literal, novo PNG, HTML do banner revisado, aprovação das duas versões após reload e saída.');
  } catch(error) {
    let diag='';
    if(page) try {
      diag=await page.evaluate(()=>JSON.stringify({
        status:document.querySelector('#run-state')?.innerText,
        ultima:document.querySelector('#messages .message:last-child .bubble p')?.innerText,
        feedback:document.querySelector('#attachment-status')?.innerText,
        agentes:(window.bannerReceipts||[]).map(r=>[r.name,r.status,r.out?.model||r.out?.error])
      }));
    } catch {}
    if(page && retained) try {
      const syntheticFailure=await page.evaluate(()=> {
        if(!/^qa-banner-/.test(window.OrbitaAccount?.current()?.email)) return null;
        const calls=window.bannerReceipts||[];
        return calls.filter(r=>r.name==='/api/chat'||r.status>=400).map(r=>({
          route:r.name,status:r.status,model:r.out?.model,action:r.out?.action,brief:r.out?.brief,
          error:r.out?.error,request:r.req?.request,drafts:r.req?.drafts
        }));
      });
      if(syntheticFailure) fs.writeFileSync(path.join(retained,'diagnostico-sintetico.json'),JSON.stringify(syntheticFailure,null,2),{mode:0o600});
    } catch {}
    const problem=stage+': '+error.message+' '+diag;
    if(diagnosticPort) {
      console.error(problem);
      console.error('Sessão sintética preservada; Chromium de diagnóstico em 127.0.0.1:'+diagnosticPort+'. Finalize com Enter.');
      await new Promise(resolve=>{process.stdin.resume();process.stdin.once('data',()=>{process.stdin.pause();resolve();});});
    }
    throw new Error(problem);
  } finally {await browser.close();fs.rmSync(temp,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
