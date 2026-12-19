'use strict';
const {navigate,signOut:exitWorkspace}=require('../agencia-piloto/check-navigation.cjs');

// node check-cloud.cjs https://ENDERECO-DO-ORBITA
// Acrescente --testar-retomada para aceitar uma única falha conhecida de Copy e testar
// o botão de retomada em modo catálogo. Sem essa opção, qualquer falha de provedor reprova o teste.
// Requer Playwright/Chromium e Python 3. ORBITA_TEST_CHROME pode indicar o Chrome instalado.
// Cria duas contas de QA. As senhas aleatórias vivem apenas na memória do processo.
// Quando Copy e Design entregam peças com modelo, a suíte também consulta o Oráculo e verifica
// uma página oficial da W3C que ele citou, via HTTPS e sem cookies do painel.
// ORBITA_QA_LOCAL=1 permite exclusivamente ensaio em loopback por HTTP.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');

let chromium;
try { ({chromium} = require('playwright')); }
catch { ({chromium} = require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))); }

function target(raw) {
  if (!raw) throw new Error('Informe a URL HTTPS da implantação do Órbita.');
  const url = new URL(raw);
  const local = process.env.ORBITA_QA_LOCAL === '1' && url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Informe somente a origem HTTPS do painel, sem dados de acesso, parâmetros ou caminho.');
  }
  return url.origin;
}
function user(label) {
  return {
    name:'Órbita QA '+label,
    email:'orbita-qa-'+crypto.randomUUID()+'@example.com',
    password:crypto.randomBytes(32).toString('base64url')
  };
}
const passed = value => console.log('OK  '+value);
const visible = (page,id) => page.locator('#'+id).waitFor({state:'visible'});
const nav = navigate;
async function receiptBody(response) {
  let timer;
  try {
    return await Promise.race([response.json(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('Corpo da resposta indisponível')),6000);
    })]);
  } finally { clearTimeout(timer); }
}

async function authenticate(page, signup, identity) {
  await visible(page,'account-form');
  if (signup) {
    await page.locator('#account-switch').click();
    await page.locator('#account-name').fill(identity.name);
  }
  await page.locator('#account-email').fill(identity.email);
  await page.locator('#account-password').fill(identity.password);
  const endpoint='/api/account/'+(signup ? 'register' : 'login');
  const [res] = await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===endpoint && r.request().method()==='POST'),page.locator('#account-submit').click()]);
  if (!res.ok()) throw new Error(endpoint+' retornou HTTP '+res.status()+'.');
  await visible(page,'orbita-shell');
  assert.equal(await page.locator('#account-badge').innerText(),identity.name);
}
async function signOut(page) {
  await exitWorkspace(page);
  await visible(page,'account-form');
  assert(await page.locator('#orbita-shell').isHidden());
}
async function download(page,dir,name) {
  const [file] = await Promise.all([page.waitForEvent('download'),page.locator('#download-draft').click()]);
  assert.equal(await file.failure(),null);
  assert.equal(path.extname(file.suggestedFilename()),path.extname(name));
  const where=path.join(dir,name);
  await file.saveAs(where);
  return where;
}
async function approve(page) {
  assert(await page.locator('#download-draft').isHidden());
  await page.locator('#approve-draft').click();
  await page.locator('#approve-draft').filter({hasText:/aprovada/i}).waitFor();
  assert(await page.locator('#approve-draft').isDisabled());
}
function inspectZip(file,sku) {
  const script = [
    'import zipfile,json,sys,struct',
    'with zipfile.ZipFile(sys.argv[1]) as z:',
    ' assert z.testzip() is None',
    ' images=[n for n in z.namelist() if n.endswith(".png")]',
    ' assert len(images)==2',
    ' for name in images:',
    '  png=z.read(name); assert png[:8]==bytes([137,80,78,71,13,10,26,10]) and struct.unpack(">II",png[16:24])==(1080,1080)',
    ' assert z.read("legenda.txt").decode("utf-8").strip()',
    ' meta=json.loads(z.read("versao.json")); assert sys.argv[2] in meta["produtos"] and meta["aprovadoEm"]'
  ].join('\n');
  // Keep ZIP contents and potential provider metadata out of the terminal.
  execFileSync('python3',['-c',script,file,sku],{stdio:'pipe'});
}

function category(message) {
  const text=String(message || '');
  if (/não autorizou o modelo|modelo.*não.*disponível/i.test(text)) return 'autorização do modelo';
  if (/créditos|cobrança/i.test(text)) return 'créditos do provedor';
  if (/banco de contas/i.test(text)) return 'banco de contas';
  if (/limite de pedidos|tentativas/i.test(text)) return 'limite de uso';
  if (/configurad|credencia/i.test(text)) return 'configuração do provedor';
  if (/tempo|timeout/i.test(text)) return 'tempo de resposta';
  return '';
}

async function dragGlobe(page, globe) {
  const canvas=globe.locator('canvas[data-earth]');
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  assert(box && box.width>40 && box.height>40);
  const signature=()=>canvas.evaluate(async el=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const data=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    let hash=2166136261;
    for(let i=0;i<data.length;i+=4) hash=Math.imul(hash^data[i],16777619);
    return hash>>>0;
  });
  const initial=await signature();
  const x=box.x+box.width*0.5,y=box.y+box.height*0.5;
  await page.mouse.move(x,y);await page.mouse.down();
  try {
    assert.equal(await canvas.evaluate(el=>el.style.cursor),'grabbing');
    await page.mouse.move(x+Math.min(75,box.width*0.22),y+12,{steps:9});
  }
  finally { await page.mouse.up(); }
  assert.equal(await canvas.evaluate(el=>el.style.cursor),'grab');
  assert.notEqual(await signature(),initial,'O mapa não mudou após arrastar o globo.');
  await globe.locator('[data-country]').selectOption('BR');
  await globe.getByRole('button',{name:'Voltar à vista inicial das Américas'}).click();
  assert.equal(await globe.locator('[data-country]').inputValue(),'');
}

function primaryURL(raw) {
  try {
    const url=new URL(raw);
    if(url.protocol==='https:' && !url.username && !url.password && !url.port &&
      (url.hostname==='w3.org' || url.hostname==='www.w3.org') && url.pathname!=='/') return url;
  } catch {}
  return null;
}
async function accessibleSource(raw) {
  let source=primaryURL(raw);
  for(let i=0;source && i<4;i++) {
    const response=await fetch(source,{redirect:'manual',headers:{accept:'text/html'},signal:AbortSignal.timeout(15000)});
    await response.body?.cancel();
    if(response.ok && /text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type')||'')) return true;
    const redirect=response.headers.get('location');
    if(response.status<300 || response.status>=400 || !redirect) return false;
    source=primaryURL(new URL(redirect,source).href);
  }
  return false;
}
async function checkOracle(page,activity,receipts) {
  await nav(page,'chat');
  const start=activity.length;
  await page.locator('#chat-input').fill('Oráculo, pesquise na documentação oficial da W3C como escrever texto alternativo para uma foto informativa de produto em uma loja. Dê um exemplo curto e cite a página da W3C que fundamenta a orientação.');
  const [response]=await Promise.all([
    page.waitForResponse(r=>new URL(r.url()).pathname==='/api/research' && r.request().method()==='POST',{timeout:210000}),
    page.locator('#send').click()
  ]);
  assert.equal(response.status(),200,'O Oráculo não retornou uma resposta de pesquisa.');
  await page.locator('#messages [data-research-ref]').last().waitFor();
  await Promise.all(receipts);
  const call=activity.slice(start).find(r=>r.route==='/api/research' && r.status===200);
  assert(call?.model && call?.sources?.length,'O Oráculo não retornou modelo e fonte primária.');
  const message=page.locator('#messages .message.assistant').filter({has:page.locator('[data-research-ref]')}).last();
  assert.match(await message.locator('.message-author').innerText(),/Oráculo/);
  assert.match(await message.locator('.bubble > p').innerText(),/alt|descri|imagem|foto/i);
  const rendered=await message.locator('.research-sources a').evaluateAll(links=>links.map(a=>a.href));
  let reachable=false;
  for(const url of [...new Set(rendered)].filter(url=>call.sources.includes(url) && primaryURL(url)).slice(0,5)) {
    try { reachable=await accessibleSource(url); } catch {}
    if(reachable) break;
  }
  assert(reachable,'Nenhuma página primária W3C citada pelo modelo, exibida no painel e acessível por HTTPS.');
}

async function main(base, allowRetry) {
  const ids=[user('A'),user('B')];
  const brand='Oficina QA '+crypto.randomBytes(3).toString('hex');
  const products=[
    {id:'lume-norte',name:'Luminária Norte',collection:'Linha Norte',description:'Luminária de leitura em aço verde.',price:189.9,stock:6},
    {id:'base-folha',name:'Base Folha',collection:'Linha Norte',description:'Base de apoio em madeira para a linha Norte.',price:79,stock:3}
  ];
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-cloud-'));
  let browser, stage='abrir o navegador';
  const activity=[], receipts=[], errors=[];
  try {
    const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const executablePath=process.env.ORBITA_TEST_CHROME || (process.platform==='darwin' && await fs.access(macChrome).then(()=>true,()=>false) ? macChrome : undefined);
    browser=await chromium.launch({headless:true,executablePath});
    const context=await browser.newContext({viewport:{width:1360,height:840},reducedMotion:'reduce',acceptDownloads:true});
    context.setDefaultTimeout(20000);
    context.on('page',page=>page.on('pageerror',()=>errors.push('Erro JavaScript')));
    context.on('response',res=>{
      const url=new URL(res.url());
      if(url.origin!==base || !/^\/api\/(compose|design|research)$/.test(url.pathname)) return;
      const entry={route:url.pathname,status:res.status(),model:false,outputs:0};
      activity.push(entry);
      if(res.status()===401) return;
      receipts.push(receiptBody(res).then(body=>{
        if (res.status()!==200) {
          entry.problem=category(body?.error);
          if (res.status()!==401 && url.pathname==='/api/compose') console.log('Copy HTTP '+res.status()+(entry.problem ? ' – '+entry.problem : ''));
          return;
        }
        entry.model=typeof body?.model==='string' && Boolean(body.model.trim());
        if (entry.model) {
          const model=body.model.split('/').at(-1);
          const safe=['gpt-5.2','gpt-6.2-astra'].includes(model) ? model : 'modelo identificado';
          console.log(url.pathname+' HTTP 200 – '+safe);
        }
        if(url.pathname==='/api/research') entry.sources=(Array.isArray(body?.sources) ? body.sources : []).map(item=>primaryURL(item?.url)?.href).filter(Boolean);
        const items=url.pathname==='/api/compose' ? body?.edits : body?.designs;
        entry.outputs=Array.isArray(items) ? items.length : 0;
      }).catch(()=>{}));
    });
    const page=await context.newPage();
    stage='verificar acesso anônimo';
    const landing=await page.goto(base,{waitUntil:'domcontentloaded'});
    if(!landing?.ok() || new URL(page.url()).origin!==base) throw new Error('O deploy não abriu diretamente o painel público para o navegador limpo (HTTP '+(landing?.status()||'sem resposta')+').');
    await visible(page,'account-form');
    assert(await page.locator('#orbita-shell').isHidden());
    const guest=await page.evaluate(async()=>{
      const res=await fetch('/api/account',{cache:'no-store'});
      return {code:res.status,empty:(await res.json()).account===null};
    });
    assert(guest.code===200 && guest.empty,'GET /api/account não identificou a sessão anônima.');
    for (const route of ['compose','design','research']) {
      const code=await page.evaluate(async route=>(await fetch('/api/'+route,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,route);
      assert.equal(code,401,'O endpoint '+route+' deve exigir login antes de processar o pedido.');
    }
    passed('Painel protegido e três APIs de agentes responderam 401 sem sessão.');

    stage='cadastrar a primeira conta';
    await authenticate(page,true,ids[0]);
    assert((await context.cookies(base)).some(c=>c.httpOnly && c.path==='/' && (base.startsWith('http:') || c.secure)),'Sessão não forneceu um cookie HttpOnly seguro.');
    const status=await page.evaluate(async()=>{const response=await fetch('/api/status',{cache:'no-store'});return {ok:response.ok,body:await response.json()};});
    assert(status.ok && typeof status.body.ready==='boolean','/api/status não anunciou o modo de execução.');
    if(status.body.accountRequired) assert.equal(status.body.authenticated,true);
    const ready=status.body.ready;
    passed('Cadastro e sessão válidos. Modo anunciado: '+(ready ? 'agentes conectados.' : 'catálogo com provedor offline.'));

    stage='navegar pelas seis áreas e pelo globo';
    for(const width of [1360,390]) {
      await page.setViewportSize({width,height:840});
      for(const view of ['sales','chat','catalog','brand','instagram','agents']){
        await nav(page,view);
        assert(await page.locator('#view-'+view).isVisible());
        assert.equal(await page.locator('nav [aria-current="page"]').getAttribute('data-view'),view);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      }
    }
    await nav(page,'sales');
    const globe=page.frameLocator('#sales-globe');
    await globe.locator('[data-country]').selectOption('BR');
    assert.match(await globe.locator('body').innerText(),/Brasil/);
    await globe.getByRole('button',{name:'Aumentar zoom'}).click();
    await globe.getByRole('button',{name:'Voltar à vista inicial das Américas'}).click();
    await dragGlobe(page,globe);
    await globe.getByRole('button',{name:'Abrir constelação de agentes'}).click();
    await visible(page,'view-agents');
    await page.locator('#constellation [data-agent="Design"]').click();
    assert.match(await page.locator('#agent-details').innerText(),/Design/);
    passed('Seis áreas em desktop e celular, seleção de país, zoom, rotação por arrasto e retorno às Américas.');

    stage='preparar a loja e os anexos';
    await nav(page,'brand');
    await page.locator('#brand-name').fill(brand);
    await page.locator('#brand-tagline').fill('Luz direcionada para a bancada de trabalho.');
    await page.locator('#brand-form button[type=submit]').click();
    await page.locator('#brand-feedback').filter({hasText:/salva/i}).waitFor();
    await nav(page,'catalog');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#import-catalog').click()]);
    await chooser.setFiles({name:'colecao.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products}))});
    await page.locator('#catalog-feedback').filter({hasText:/2 produtos importados/}).waitFor();
    await nav(page,'chat');
    const photo=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=96;c.height=96;
      const g=c.getContext('2d');g.fillStyle='#126951';g.fillRect(0,0,96,96);return c.toDataURL().split(',')[1];
    });
    await page.locator('#chat-files').setInputFiles([
      {name:'briefing-oficina.txt',mimeType:'text/plain',buffer:Buffer.from('Tom: editorial e direto. Use a coleção Linha Norte e a imagem anexada.')},
      {name:'capa-oficina.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')}
    ]);
    await page.locator('#attachment-status').filter({hasText:/2 arquivos prontos/}).waitFor();
    const before=activity.length;
    const waitForDelivery=(previousMessages,timeout)=>page.waitForFunction(previous=>{
      const done=document.querySelectorAll('#messages [data-draft]').length>=2;
      const retry=document.querySelector('#messages [data-retry]');
      return done || (retry && !document.querySelector('#chat-input').disabled &&
        document.querySelectorAll('#messages .message.assistant').length>previous);
    },previousMessages,{timeout});
    const messages=()=>page.locator('#messages .message.assistant').count();
    const initialMessages=await messages();
    stage='gerar seção e carrossel no modo anunciado';
    await page.locator('#chat-input').fill('Destaque a coleção Linha Norte na página inicial da loja e crie um carrossel de 2 slides para o Instagram. Use a foto anexada como capa.');
    await page.locator('#send').click();
    await waitForDelivery(initialMessages,ready ? 380000 : 45000);
    const cards=page.locator('#messages [data-draft]');
    await Promise.all(receipts);
    const calls=activity.slice(before);
    const interrupted=calls.length===1 && calls[0].route==='/api/compose' && [402,502,503,504].includes(calls[0].status);
    let connected=ready;
    if (allowRetry && ready && interrupted && !await cards.count()) {
      const previous=await messages(), mark=activity.length;
      stage='retomar o pedido com o catálogo após falha de Copy';
      await page.locator('#messages [data-retry]').last().click();
      await waitForDelivery(previous,45000);
      assert.equal(activity.length,mark,'A retomada tentou novamente o provedor em vez de usar o catálogo.');
      connected=false;
      passed('Copy retornou HTTP '+calls[0].status+'. Tentar novamente retomou com o catálogo e os anexos do mesmo pedido.');
    }
    assert.equal(await cards.count(),2,'O pedido não gerou as duas entregas.');
    if(connected) {
      for(const kind of ['compose','design']) assert(calls.some(r=>r.route==='/api/'+kind && r.status===200 && r.model && r.outputs===2),'Faltou uma resposta identificada de '+kind+' para as duas entregas.');
    } else if(!ready) assert.equal(calls.length,0,'O catálogo offline tentou chamar o provedor.');
    passed('Briefing e capa anexados; seção e carrossel gerados '+(connected ? 'com respostas de modelo de Copy e Design.' : 'pelo modo de catálogo.'));

    stage='aprovar e inspecionar arquivos';
    await nav(page,'catalog');
    await page.locator('#store-sections [data-draft]').click();
    const title=await page.locator('.preview-visual h3').innerText();
    await approve(page);
    const shopFile=await download(page,temp,'secao.html');
    await page.locator('#close-preview').click();
    const offline=await browser.newContext({offline:true});
    const standalone=await offline.newPage();
    await standalone.goto(pathToFileURL(shopFile).href);
    assert.equal(await standalone.locator('h1').innerText(),title);
    assert.match(await standalone.locator('body').innerText(),/Luminária Norte/);
    const cover=standalone.locator('.cover img');
    assert(await cover.evaluate(async el=>{await el.decode();return el.src.startsWith('data:image/') && el.naturalWidth>0;}),'A capa não ficou embutida no HTML.');
    await offline.close();
    await nav(page,'instagram');
    await page.locator('#instagram-drafts [data-draft]').click();
    await page.locator('[data-slide="1"]').click();
    assert.match(await page.locator('.slide-tools').innerText(),/Slide 2 de 2/);
    await approve(page);
    inspectZip(await download(page,temp,'instagram.zip'),products[0].id);
    await page.locator('#close-preview').click();
    passed('Prévia, aprovação e arquivos reais; HTML abre offline com a capa, ZIP íntegro com dois PNGs de 1080 × 1080.');

    stage='alternar contas e reabrir a loja';
    await page.reload();await visible(page,'orbita-shell');await nav(page,'chat');
    assert.equal(await cards.count(),2);
    const peer=await context.newPage();await peer.goto(base);await visible(peer,'orbita-shell');
    await signOut(page);await visible(peer,'account-form');
    await authenticate(page,true,ids[1]);await visible(peer,'orbita-shell');
    assert.equal(await peer.locator('#account-badge').innerText(),ids[1].name);
    await nav(page,'brand');assert.notEqual(await page.locator('#brand-name').inputValue(),brand);
    await nav(page,'chat');assert.equal(await cards.count(),0);
    assert(!((await page.locator('#messages').innerText()).includes('briefing-oficina.txt')));
    await signOut(page);await visible(peer,'account-form');
    await authenticate(page,false,ids[0]);await nav(page,'brand');
    assert.equal(await page.locator('#brand-name').inputValue(),brand);
    await nav(page,'catalog');assert.match(await page.locator('#products').innerText(),/Luminária Norte/);
    await nav(page,'instagram');
    await page.locator('#instagram-drafts [data-draft]').click();
    inspectZip(await download(page,temp,'instagram-reaberto.zip'),products[0].id);
    await page.locator('#close-preview').click();
    passed('Recarga, saída em duas abas, isolamento da segunda conta e novo download após entrar na primeira.');
    if (connected) {
      stage='pesquisar e confirmar a fonte primária e o modelo do Oráculo';
      await checkOracle(page,activity,receipts);
      passed('Oráculo produziu orientação, modelo identificado e uma página oficial da W3C acessível por HTTPS.');
    } else console.log('Oráculo online não exercitado: a operação de criação usou o catálogo.');
    await signOut(page);
    assert.deepEqual(errors,[]);
    passed('Sessão encerrada e nenhum erro de JavaScript.');
    console.log('Concluído em '+new URL(base).host+'. Foram criadas duas contas sintéticas de teste.');
  } catch(error) {
    // Do not print cookies, response bodies, passwords, API keys or login identifiers.
    let detail=String(error.message).split('\n')[0];
    for (const identity of ids) for(const secret of [identity.email,identity.password]) detail=detail.replaceAll(secret,'[omitido]');
    const statuses=activity.slice(-8).map(r=>r.route+' '+r.status+(r.problem ? ' ('+r.problem+')' : '')).join(', ');
    throw new Error('Falha ao '+stage+': '+detail+(statuses ? ' HTTP dos agentes: '+statuses+'.' : '')+' As etapas marcadas OK acima já terminaram.');
  } finally {
    try { await browser?.close(); } finally { await fs.rm(temp,{force:true,recursive:true}); }
  }
}

Promise.resolve().then(()=>{
  const [raw,option,...rest]=process.argv.slice(2);
  if(rest.length || (option && option!=='--testar-retomada')) throw new Error('A única opção adicional é --testar-retomada.');
  return main(target(raw),option==='--testar-retomada');
}).catch(error=>{console.error(error.message);process.exitCode=1;});
