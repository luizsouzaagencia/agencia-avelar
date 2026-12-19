'use strict';

// Default: local fixtures only. --online: one directed, generated and reviewed image plus one text question.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const {navigate, signOut} = require('../agencia-piloto/check-navigation.cjs');
const {mockAccount} = require('../agencia-piloto/check-account-fixture.cjs');
let chromium;
try { ({chromium} = require('playwright')); } catch {
  ({chromium} = require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));
}

const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 1 && args[0] === '--online'), 'Uso: node check-imagens.cjs [--online]');
const production = args.includes('--online');
const base = production ? 'https://orbita-estudio.vercel.app' : 'http://127.0.0.1:43994';
const markup = fs.readFileSync(path.join(__dirname, 'public/index.html'));
const initialPrompt = 'Faça uma imagem de um sofá verde com uma planta ao lado, em uma sala iluminada pela janela. Quero uma fotografia com luz natural, sem texto.';
const question = 'Como a luz difusa afeta as sombras de uma fotografia? Responda brevemente.';
const editPrompt = 'Mude a cor do sofá para terracota e preserve a planta e a perspectiva. Use a foto anexada como referência de cor.';
const adjustment = 'Afaste a planta da borda direita, mantendo sua sombra de contato.';
const durationLimit = production ? 610000 : 12000;
const deadline = {timeout:durationLimit};
const noCatalog = /(?:importe|conecte|cadastre|adicione|precisa.*?produto).{0,75}(catálogo|produto)|não (?:há|tem) produtos/i;
const out = fs.mkdtempSync(path.join(os.tmpdir(), production ? 'orbita-imagem-real-' : 'orbita-imagem-qa-'));
const report = {production,checks:[],responses:[]};
const okay = msg => {report.checks.push(msg); console.log('OK ' + msg);};
const summarize = p => p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('orbita-estudio-v1:' + window.OrbitaAccount.current().id));
  return {products:s?.products?.length || 0, messages:(s?.messages || []).map(m => ({who:m.who,agent:m.agent,body:m.body,retry:!!m.retry})),
    drafts:(s?.drafts || []).map(d => ({id:d.id,version:d.version,previous:d.previous,approved:!!d.approvedAt,kind:d.kind,asset:d.generatedImageId,model:d.model,title:d.title,direction:d.artDirection,review:d.visualReview})),
    tasks:s?.runs?.at(-1)?.tasks?.map(t => ({name:t.agent,title:t.title,state:t.state,model:t.model}))};
});
async function send(page, prompt) {
  await navigate(page,'chat');
  await page.locator('#chat-input').fill(prompt);
  await page.locator('#send').click();
}
async function waitAnswer(page, userMessagesBefore) {
  await page.waitForFunction(n => {
    const s = JSON.parse(localStorage.getItem('orbita-estudio-v1:' + window.OrbitaAccount.current().id));
    return (s?.messages || []).filter(m => m.who === 'assistant').length > n;
  }, userMessagesBefore, deadline);
  return summarize(page);
}
function assertAnswered(state) {
  const answer = state.messages.at(-1);
  assert.equal(answer.who,'assistant');
  assert.ok(!answer.retry,'O agente devolveu erro: ' + answer.body);
  assert.doesNotMatch(answer.body,noCatalog);
  return answer;
}
const image = (page,id) => page.locator('#messages .generated-image-card[data-draft="'+id+'"] img');
async function decoded(locator) {
  await locator.waitFor({state:'visible',timeout:12000});
  const result = await locator.evaluate(async el => {
    await el.decode();
    return {width:el.naturalWidth,height:el.naturalHeight};
  });
  assert.ok(result.width >= (production ? 512 : 30) && result.height >= (production ? 512 : 30),'Imagem não decodificou com as dimensões esperadas.');
  return result;
}

async function fixtures(context, mode) {
  const canvasPage = await context.newPage();
  const photos = await canvasPage.evaluate(() => ['green','brown','tan','blue'].map((tint,index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 120 + index*2; canvas.height = 80;
    const ctx = canvas.getContext('2d'); ctx.fillStyle=tint; ctx.fillRect(0,0,canvas.width,80);
    return canvas.toDataURL('image/webp');
  }));
  await canvasPage.close();
  const hash = src => crypto.createHash('sha256').update(src).digest('hex');
  mode.sampleHashes = photos.map(hash);
  let release;
  const hold = new Promise(resolve => {release=resolve;});
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== base) {mode.unexpected.push(u.origin); return route.abort();}
    if (u.pathname === '/') return route.fulfill({contentType:'text/html; charset=utf-8',body:markup});
    if (!['/api/chat','/api/art-direction','/api/image','/api/image-review'].includes(u.pathname)) {mode.unexpected.push(u.pathname); return route.abort();}
    const d = route.request().postDataJSON();
    const answer = json => route.fulfill({json}).catch(() => {});
    if (u.pathname === '/api/chat') {
      mode.turns.push({message:d.message,mode:d.mode || 'route'});
      let action, brief = d.message, text = 'Vou preparar a imagem.', draftId = '';
      if (d.message === question) {
        if (d.mode === 'text') {action='reply'; text='A luz difusa suaviza o contorno das sombras.'; brief='';}
        else {action='create'; brief='Explique como a luz difusa afeta as sombras; esta é apenas uma pergunta.';}
      } else if (d.message === editPrompt) {action='image'; draftId=d.contextId;}
      else if (d.message === mode.natural) {
        action = 'image'; draftId = d.drafts.find(draft => draft.title==='Sofá terracota e folhagem')?.id;
        mode.linkedHistory = d.history.some(turn => turn.role==='assistant' && turn.content.includes(draftId));
      }
      else action = d.message === initialPrompt ? 'create' : 'image';
      return answer({action,brief,answer:text,draftId,model:'fixture-astra'});
    }
    const progress = await route.request().frame().page().locator('.chat-progress-label').textContent();
    mode.stages.push({route:u.pathname,progress});
    if (u.pathname === '/api/art-direction') {
      mode.directions.push({editing:d.editing,previous:d.previousPrompt,refs:d.referenceImages.map(hash),prompt:d.prompt});
      const title = d.prompt === initialPrompt ? 'Sofá verde à janela' : d.prompt === editPrompt ? 'Sofá terracota e folhagem' : 'Estudo de interiores';
      return answer({title,direction:'Preserve o sofá e o vaso à direita. Luz natural pela janela.',size:'1536x1024',model:'fixture-astra'});
    }
    if (u.pathname === '/api/image-review') {
      mode.reviews.push({image:hash(d.image),original:d.originalImage && hash(d.originalImage),direction:d.direction,prompt:d.prompt});
      if (mode.reviewError) return route.fulfill({status:503,json:{error:'Serviço de revisão indisponível.'}});
      const issues = mode.reviews.length === 1;
      return answer({status:issues?'needs_changes':'ready',observations:'A planta está junto à margem direita.',
        adjustments:issues?[adjustment]:[],model:'fixture-vision'});
    }
    mode.images.push({prompt:d.prompt,refs:d.referenceImages.map(hash),size:d.size,direction:d.direction});
    if (mode.cancel) await hold;
    if (mode.error) return route.fulfill({status:503,json:{error:'O serviço de imagens está indisponível.'}});
    return answer({src:photos[Math.min(mode.images.length-1,photos.length-1)],model:'fixture-image'});
  });
  await mockAccount(context);
  return release;
}

// Resume from the stored pixels using a deliberately wrong current selection. Both sheets exceed
// the function request limit together. The persisted original must still win and remain unmodified.
async function reviewReferenceBudget(page) {
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width=1800; canvas.height=1400;
    const ctx=canvas.getContext('2d');
    const texture=ctx.createImageData(canvas.width,canvas.height);
    let state=76293;
    for (let i=0;i<texture.data.length;i+=4) {
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      texture.data[i]=state>>>24; texture.data[i+1]=(state>>>16)&255;
      texture.data[i+2]=(state>>>8)&255; texture.data[i+3]=255;
    }
    ctx.putImageData(texture,0,0);
    const original=canvas.toDataURL('image/png');
    const display=canvas.toDataURL('image/webp',.75);
    const large=canvas.toDataURL('image/webp',1);
    const instruction='Ajuste só a cor do tecido.';
    const art={title:'Teste',direction:'Preservar a luz e a forma.',model:'fixture',size:'auto'};
    const results=[];
    for (const image of [display,large]) {
      const id='arte-retry',asset={id,src:image,instruction,originalImageId:'primeira',art,proposal:{title:art.title},tasks:[]};
      const files=new Map([[id,asset],['primeira',{src:original}],['outra',{src:'errada'}]]);
      const assets={find:async key=>files.get(key),store:async items=>items.forEach(i=>files.set(i.id,i))};
      const options = {prompt:instruction,assets,operationId:'retry',onTasks:()=>{},signal:new AbortController().signal,
        source:{kind:'image',generatedImageId:'outra'},direct:async()=>{throw Error('Direção repetida.');},
        generate:async()=>{throw Error('Geração repetida.');}};
      let stats;
      const draft=await OrbitaImages.generate({...options,review:async({signal,...body})=>{
        const decoded=new Image();decoded.src=body.originalImage;await decoded.decode();
        stats={size:new Blob([JSON.stringify(body)]).size,resultKept:body.image===image,originalReduced:body.originalImage.length<original.length,
          inputKept:files.get('primeira').src===original,expectedOriginalDimensions:decoded.naturalWidth>0};
        return {status:'ready',model:'fixture',observations:'Comparação realizada.',adjustments:[]};
      }});
      results.push({actualLength:original.length+image.length,imageLength:image.length,status:draft.visualReview.status,
        fileKept:files.get(id).src===image,...stats});
    }
    return results;
  });
  for (const data of result) {
    assert.ok(data.actualLength>4_400_000);
    assert.ok(data.size<=4_400_000);
    assert.equal(data.status,'ready');
    assert.ok(data.originalReduced && data.expectedOriginalDimensions && data.inputKept && data.fileKept);
  }
  assert.ok(result[0].resultKept,'A saída deve manter os bytes originais quando basta compactar a comparação.');
  assert.ok(result[1].imageLength>4_400_000 && !result[1].resultKept,'Uma saída maior que o limite também precisa ser reduzida para a revisão.');
}

async function signup(page) {
  const email = 'qa-imagem-' + crypto.randomUUID() + '@example.com';
  await page.locator('#account-switch').click();
  await page.locator('#account-name').fill('Teste de imagens');
  await page.locator('#account-email').fill(email);
  await page.locator('#account-password').fill(crypto.randomBytes(30).toString('base64url'));
  await page.locator('#account-submit').click();
  await page.locator('#orbita-shell').waitFor();
  assert.equal(await page.evaluate(() => window.OrbitaAccount.current().email),email);
}

async function main() {
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context = await browser.newContext({viewport:{width:1280,height:850},acceptDownloads:true,reducedMotion:'reduce'});
  const mode = {images:[],directions:[],reviews:[],stages:[],turns:[],unexpected:[]};
  const errors = [];
  let release = () => {};
  const submitted = {'art-direction':0,image:0,'image-review':0};
  try {
    if (production) {
      for (const action of Object.keys(submitted)) {
        await context.route('**/api/'+action,route => ++submitted[action] > 1 ? route.abort() : route.continue());
      }
    } else release = await fixtures(context,mode);
    const page = await context.newPage();
    page.setDefaultTimeout(production ? 25000 : 8000);
    page.on('pageerror',e=>errors.push(e.message));
    const requests = [];
    page.on('response',response=>{
      const api = new URL(response.url()).pathname;
      if (!['/api/image','/api/art-direction','/api/image-review','/api/chat','/api/design','/api/compose','/api/research'].includes(api)) return;
      requests.push((async () => {
        const json = await response.json().catch(() => ({}));
        report.responses.push({route:api,status:response.status(),model:json.model,action:json.action});
      })());
    });
    const entry = await page.goto(base);
    assert.equal(entry.status(),200);
    const content = await entry.body();
    assert.ok(content.includes(Buffer.from('generated-image-card')), 'O deploy ainda não contém o recurso de imagens.');
    report.sha1 = crypto.createHash('sha1').update(content).digest('hex');
    if (production) {
      assert.ok(content.equals(markup), 'O HTML de produção diverge do build local.');
      await signup(page);
    }
    await navigate(page,'chat');
    const initial = await summarize(page);
    assert.deepEqual([initial.products,initial.drafts.length,initial.messages.length],[0,0,0]);
    await send(page,initialPrompt);
    let state = await waitAnswer(page,0);
    assertAnswered(state);
    assert.equal(state.products,0);
    assert.equal(state.drafts.length,1,'O pedido precisa criar exatamente uma entrega.');
    const draft = state.drafts[0];
    assert.equal(draft.kind,'image'); assert.ok(draft.asset); assert.equal(draft.version,1);
    assert.deepEqual(state.tasks.map(t=>[t.name,t.title,t.state]),[
      ['Orquestrador','Encaminhar o pedido de imagem','done'],['Design','Definir a direção de arte','done'],
      ['Design','Gerar a imagem','done'],['Revisor','Revisar a imagem gerada','done']]);
    assert.equal(state.messages.at(-1).agent,'Design');
    assert.equal(draft.approved,false);
    assert.ok(draft.direction.model && draft.review.model);
    assert.ok(draft.title.trim() && draft.title !== initialPrompt);
    assert.match(await page.locator('.generated-image-card .draft-state').textContent(),/Em revisão/);
    if (!production) {
      assert.equal(draft.title,'Sofá verde à janela');
      assert.deepEqual(mode.stages,[{route:'/api/art-direction',progress:'Definindo a direção de arte…'},
        {route:'/api/image',progress:'Gerando a imagem…'},{route:'/api/image-review',progress:'Revisando…'}]);
      assert.equal(mode.images[0].direction,draft.direction.direction);
      assert.equal(mode.images[0].size,draft.direction.size);
      assert.equal(mode.reviews[0].image,mode.sampleHashes[0]);
      assert.equal(mode.reviews[0].original,undefined);
    }
    report.image = {...await decoded(image(page,draft.id)),model:draft.model,title:draft.title,
      artDirection:draft.direction,visualReview:draft.review};
    const ratio = await image(page,draft.id).evaluate(el => {
      const bounds=el.parentElement.getBoundingClientRect();
      return bounds.width / bounds.height;
    });
    assert.ok(Math.abs(ratio-report.image.width/report.image.height) < .03,'Miniatura recortada ou forçada a quadrada.');
    okay('Uma fotografia entregue como imagem decodificável, sem catálogo.');
    await image(page,draft.id).click();
    const preview = page.locator('#preview-content .generated-image-preview img');
    assert.deepEqual(await decoded(preview),{width:report.image.width,height:report.image.height});
    assert.match(await page.locator('#preview-meta').textContent(),/Direção de arte com .+ · Imagem com /);
    assert.equal(await page.locator('.image-review p').textContent(),draft.review.observations);
    if (!production) {
      await page.locator('#close-preview').click();
      await page.locator('#chat-input').fill('Evite tons azuis.');
      await image(page,draft.id).click();
      await page.locator('[data-apply-image-review]').click();
      assert.match(await page.locator('#chat-input').inputValue(),/Evite tons azuis\./);
      assert.ok((await page.locator('#chat-input').inputValue()).includes(adjustment));
      assert.ok((await page.locator('#chat-context').textContent()).includes(draft.title));
      assert.deepEqual([mode.turns.length,mode.images.length],[1,1]);
      await page.locator('[data-clear-context]').click();
      await page.locator('#chat-input').fill('');
      await image(page,draft.id).click();
    }
    await page.locator('#approve-draft').click();
    const pending = page.waitForEvent('download');
    await page.locator('#download-draft').click();
    const download = await pending;
    assert.match(download.suggestedFilename(),/\.webp$/i);
    const filename = path.join(out,'imagem.webp');
    await download.saveAs(filename);
    const bytes = fs.readFileSync(filename);
    assert.equal(bytes.toString('ascii',0,4),'RIFF'); assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.equal(await preview.evaluate(async el=>{
      const bytes = await (await fetch(el.src)).arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256',bytes);
      return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    }),crypto.createHash('sha256').update(bytes).digest('hex'));
    if (production) fs.copyFileSync(filename,path.join(__dirname,'../../outputs/Orbita-sofa-direcao-de-arte.webp'));
    okay('Prévia, aprovação e download com os mesmos pixels codificados em WebP.');
    await page.locator('#close-preview').click();
    await page.reload();
    await navigate(page,'chat');
    await decoded(image(page,draft.id));
    assert.ok((await summarize(page)).drafts[0].approved);
    await navigate(page,'agents');
    await page.locator('#constellation button[data-agent="Design"]').click();
    const history = await page.locator('#agent-details .history-list').innerText();
    assert.match(history,/Definir a direção de arte/); assert.match(history,/Gerar a imagem/);
    await page.locator('#agent-details [data-draft="' + draft.id + '"]').click();
    await decoded(preview);
    await page.locator('#close-preview').click();
    okay('Imagem e aprovação preservadas após recarga e acessíveis pelo mapa em Design.');
    await send(page,question);
    const conversational = await waitAnswer(page,1);
    assert.match(assertAnswered(conversational).body,/sombr|sombra|transiç|suav/i);
    assert.equal(conversational.drafts.length,1,'A pergunta sobre luz gerou outra peça.');
    okay('Pergunta geral respondida em texto sem exigir produtos.');
    if (production) {
      assert.deepEqual(submitted,{'art-direction':1,image:1,'image-review':1});
      await Promise.all(requests);
      for (const action of Object.keys(submitted)) {
        const matches = report.responses.filter(r=>r.route==='/api/'+action);
        assert.equal(matches.length,1);
        assert.equal(matches[0].status,200); assert.ok(matches[0].model);
      }
      await signOut(page);
      await page.locator('#account-form').waitFor();
    } else {
      assert.deepEqual(mode.turns.filter(t=>t.message===question).map(t=>t.mode),['route','text']);
      assert.equal(mode.images.length,1);
      assert.deepEqual(mode.images[0].refs,[]);
      await image(page,draft.id).click();
      await page.locator('#request-edit').click();
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=', 'base64');
      await page.locator('#chat-files').setInputFiles({name:'tom.png',mimeType:'image/png',buffer:png});
      await page.locator('#attachment-status').filter({hasText:/pront/i}).waitFor();
      await send(page,editPrompt);
      state = await waitAnswer(page,2);
      assertAnswered(state);
      assert.equal(state.drafts[1].previous,draft.id);
      assert.equal(state.drafts[1].version,2);
      assert.equal(mode.images.length,2);
      assert.equal(new Set(mode.images[1].refs).size,2,'A revisão deve enviar a imagem original e a nova referência.');
      assert.deepEqual(mode.images[1].refs,mode.directions[1].refs);
      assert.equal(mode.directions[1].editing,true);
      assert.equal(mode.directions[1].previous,initialPrompt);
      assert.equal(mode.images[1].refs[0],mode.sampleHashes[0]);
      assert.equal(mode.reviews[1].original,mode.sampleHashes[0]);
      assert.equal(mode.reviews[1].image,mode.sampleHashes[1]);
      await decoded(image(page,state.drafts[1].id));
      okay('Revisão v2 com a arte original e foto anexada enviadas ao serviço simulado.');
      mode.error=true;
      await send(page,'Gere uma foto de uma poltrona.');
      state = await waitAnswer(page,3);
      assert.ok(state.messages.at(-1).retry);
      assert.equal(state.drafts.length,2);
      mode.error=false;mode.cancel=true;
      const started = page.waitForRequest(r=>new URL(r.url()).pathname==='/api/image');
      await send(page,'Faça uma imagem de uma sala vazia.');
      await started;
      await page.locator('#cancel-run').click();
      state = await waitAnswer(page,4);
      assert.match(state.messages.at(-1).body,/interrompid/i);
      release();
      assert.equal(state.drafts.length,2);
      assert.equal(await page.locator('#chat-progress').isHidden(),true);
      mode.cancel = false;
      mode.reviewError = true;
      await send(page,'Gere uma imagem de uma poltrona cinza para um projeto independente.');
      state = await waitAnswer(page,5);
      assertAnswered(state);
      assert.equal(state.drafts[2].review.status,'unavailable');
      assert.deepEqual(mode.images.at(-1).refs,[]);
      mode.reviewError = false;
      mode.natural = 'A foto do sofá terracota precisa ficar mais natural. Refaça a luz.';
      await send(page,mode.natural);
      state = await waitAnswer(page,6);
      assertAnswered(state);
      assert.equal(state.drafts.at(-1).previous,state.drafts[1].id);
      assert.equal(mode.linkedHistory,true);
      assert.equal(mode.reviews.at(-1).original,mode.sampleHashes[1]);
      assert.deepEqual(mode.images.at(-1).refs,[mode.sampleHashes[1]],'A revisão deve usar a v2 sem a foto de cor antiga e sem a poltrona mais recente.');
      assert.deepEqual(mode.images.at(-1).refs,mode.directions.at(-1).refs);
      assert.deepEqual(mode.unexpected,[]);
      await reviewReferenceBudget(page);
      okay('Parecer de edição compara as versões corretas, preserva os arquivos e respeita o limite conjunto de 4,4 MB na retomada.');
      okay('Falha do serviço e cancelamento recuperaram o editor sem criar entregas fantasmas.');
    }
    await Promise.all(requests);
    assert.deepEqual(errors,[]);
  } finally {
    release(); await browser.close();
    fs.writeFileSync(path.join(out,'resultado.json'),JSON.stringify(report,null,2),{mode:0o600});
    console.log('Evidência local: ' + out);
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
