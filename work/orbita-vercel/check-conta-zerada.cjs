'use strict';
const {navigate,signOut}=require('../agencia-piloto/check-navigation.cjs');

// Local by default. --html accepts a freshly built bundle. --online explicitly registers
// one synthetic account on the production alias and runs all fixtures in an isolated context.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
let playwright;
try { playwright = require('playwright'); } catch {
  playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
}

const args = process.argv.slice(2);
const online = args[0] === '--online';
const origin = online ? 'https://orbita-estudio.vercel.app' : 'http://127.0.0.1:43973';
assert.ok(!args.length || (online && args[1] === origin) || (args[0] === '--html' && args[1]), 'Use --html CAMINHO ou --online https://orbita-estudio.vercel.app');
const localMarkup = online ? null : fs.readFileSync(args[0] === '--html' ? args[1] : path.join(__dirname,'public/index.html'),'utf8');
const syntheticEmail = 'qa-conta-zerada-' + crypto.randomUUID() + '@example.com';
const syntheticName = 'QA Conta zerada';
const fixtureId = crypto.randomUUID();
const demoBrand = {name:'Casa Senda',tagline:'Cerâmica artesanal para rituais de todos os dias.',tone:'Acolhedor, direto e sensorial',color:'#c3835b',url:'',platform:'',handle:'@casasenda'};
const demoProducts = [
  {id:'caneca-brisa',name:'Caneca Brisa',description:'Caneca de cerâmica com esmalte verde sálvia.',collection:'Mesa Natural',price:79.90,stock:22},
  {id:'prato-duna',name:'Prato Duna',description:'Prato artesanal em cerâmica de tom areia.',collection:'Mesa Natural',price:98,stock:12},
  {id:'vaso-terra',name:'Vaso Terra',description:'Vaso de cerâmica terracota com textura fosca.',collection:'Mesa Natural',price:149,stock:0}
];
const blankBrand = Object.fromEntries(Object.keys(demoBrand).map(k=>[k,'']));
const demoWords = /casa senda|@casasenda|mesa natural|caneca brisa|prato duna|vaso terra/i;
const oldState = () => structuredClone({brand:demoBrand,products:demoProducts,imported:false,drafts:[],messages:[],runs:[]});

async function nav(page, view) {
  await navigate(page,view);
  const panel = page.locator('#view-'+view);
  await panel.waitFor();
  return panel;
}

async function brandForm(page, expected) {
  await nav(page,'brand');
  for (const [field, value] of Object.entries(expected)) {
    if (field === 'color' && !value) continue; // native color inputs must display an RGB value
    assert.equal(await page.locator('#brand-'+field).inputValue(), value, 'Campo '+field);
  }
}

async function viewAfter(page, action) {
  const count = await page.evaluate(()=>window.salesEvents);
  await action();
  await page.waitForFunction(last=>window.salesEvents>last,count,{timeout:5000,polling:20});
  return page.evaluate(()=>window.lastSalesView);
}

async function freshWorkspace(page, mobile) {
  const viewKeys = ['sales','chat','catalog','brand','instagram','agents'];
  assert.deepEqual((await page.locator('nav [data-view]').evaluateAll(nodes=>nodes.map(n=>n.dataset.view))).sort(), [...viewKeys].sort());
  for (const key of viewKeys) {
    const panel = await nav(page,key);
    assert.doesNotMatch(await panel.innerText(), demoWords, 'Conteúdo de amostra em '+key);
    const prompts = await panel.locator('[data-prompt]:visible').evaluateAll(items=>items.map(item=>item.dataset.prompt).join('\n'));
    assert.doesNotMatch(prompts, demoWords, 'Comando de amostra em '+key);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1), false, 'Rolagem lateral em '+key);
  }
  const statuses = await page.locator('#constellation .agent-status').allTextContents();
  assert.ok(statuses.length>=8 && statuses.every(status=>status==='Disponível'));
  await page.locator('#constellation [data-agent="Design"]').click();
  assert.equal(await page.locator('#agent-details h2').innerText(), 'Design');
  assert.equal(await page.locator('#agent-details .history-list li').count(), 0);
  assert.equal(await page.locator('#messages .message, #products .product-card, #store-sections [data-draft], #instagram-drafts [data-draft], #instagram-profile img').count(),0);
  await nav(page,'chat');
  assert.equal(await page.locator('#brief').isVisible(),true);
  assert.equal(await page.locator('.brief-photo').isVisible(),false);
  await brandForm(page,blankBrand);
  await nav(page,'sales');
  const frame = page.frameLocator('#sales-globe');
  const country = frame.locator('[data-country]');
  await country.waitFor();
  assert.ok(await country.locator('option').count()>200);
  assert.deepEqual(await frame.locator('.pv-kpi strong').allTextContents(), ['R$ 0,00','R$ 0,00','—','—']);
  assert.equal(await frame.locator('.pv-live-total').innerText(),'0');
  assert.match(await frame.locator('[data-source-status]').innerText(), /aguardando conexão/i);
  assert.equal(await frame.locator('.pv-country,[data-minute-bars] i,[data-hour-chart] circle,[data-spark] path').count(),0);
  await viewAfter(page,()=>country.selectOption('JP'));
  assert.match(await frame.locator('[data-selection]').innerText(),/Japão.*Sem fonte/i);
  const zoomed = await viewAfter(page,()=>frame.locator('[data-zoom-in]').click());
  assert.ok(zoomed.zoom>1);
  const reset = await viewAfter(page,()=>frame.locator('[data-reset]').click());
  assert.equal(reset.zoom,1);
  const canvas = frame.locator('[data-earth]');
  await canvas.scrollIntoViewIfNeeded();
  const {x,y,width,height} = await canvas.boundingBox();
  const point = {x:Math.round(x+width/2),y:Math.round(y+height/2)};
  const rotated = await viewAfter(page,async()=>{
    if (mobile) {
      const session = await page.context().newCDPSession(page);
      try {
        for (const [type,dx] of [['touchStart',0],['touchMove',15],['touchMove',45],['touchMove',65],['touchEnd',0]]) {
          await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:point.x+dx,y:point.y,id:1}]});
        }
      } finally { await session.detach(); }
    } else {
      await page.mouse.move(point.x,point.y);
      await page.mouse.down();
      await page.mouse.move(point.x+65,point.y+12,{steps:8});
      await page.mouse.up();
    }
  });
  assert.notEqual(rotated.lon,reset.lon,'A longitude deve mudar com o gesto real');
  await frame.locator('[data-series=ROAS]').click();
  assert.match(await frame.locator('[data-chart-empty]').innerText(),/anúncios|sem dados de atribuição/i);
  await frame.locator('[data-open-agents]').click();
  await page.locator('#view-agents').waitFor();
  console.log('OK seis espaços em branco, oito agentes disponíveis, métricas e mapa '+(mobile?'com toque em 390 px':'com mouse em 1440 px'));
}

async function migrations(page,account) {
  const scoped = 'orbita-estudio-v1:'+account.id;
  // Check for the exact synthetic identity immediately before any scoped fixture write.
  async function loadLegacy(state) {
    await page.evaluate(({state,scoped,id,email})=>{
      const me=window.OrbitaAccount.current();
      if (!me || me.id!==id || me.email!==email || scoped!=='orbita-estudio-v1:'+me.id) throw Error('Conta sintética não confirmada.');
      localStorage.setItem(scoped,JSON.stringify(state));
    },{state,scoped,id:account.id,email:syntheticEmail});
    await page.reload();
    await page.locator('#orbita-shell').waitFor();
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.workspaceVersion>=2,scoped);
    return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),scoped);
  }
  let old = oldState();
  let result = await loadLegacy(old);
  assert.deepEqual(result.brand,blankBrand);
  assert.deepEqual(result.products,[]);
  await brandForm(page,blankBrand);
  await nav(page,'catalog');
  assert.equal(await page.locator('#products .product-card').count(),0);
  console.log('OK conta anterior sem personalização perde os três produtos e a marca de amostra');

  old = oldState();
  Object.assign(old.brand,{name:'Ateliê Horizonte',url:'https://horizonte.example',platform:'Loja própria',tone:'Preciso e acolhedor',color:'#386765'});
  old.messages=[{who:'user',body:'Preservar este pedido anterior.'}];
  old.drafts=[{id:'prova-vitrine-aprovada',kind:'store',title:'Vitrine de arquivo',heading:'Vitrine da primeira edição',copy:'Texto aprovado antes da migração.',target:'Página inicial',cta:'Ver acervo',products:[structuredClone(demoProducts[0])],brand:structuredClone(demoBrand),at:1700000000000,approvedAt:1700000005000,version:1,previous:null}];
  old.runs=[{id:'prova-historico',at:1700000000000,drafts:['prova-vitrine-aprovada'],tasks:[{agent:'Design',title:'Criar a primeira vitrine',state:'done',output:'Vitrine de arquivo concluída.'}]}];
  result = await loadLegacy(old);
  const preservedBrand = {...old.brand,handle:'',tagline:''};
  assert.deepEqual(result.brand,preservedBrand);
  assert.deepEqual(result.products,[]);
  for (const field of ['messages','drafts','runs']) assert.deepEqual(result[field],old[field]);
  await brandForm(page,preservedBrand);
  await nav(page,'chat');
  assert.equal(await page.locator('#messages .bubble p').innerText(),old.messages[0].body);
  await nav(page,'agents');
  await page.locator('#constellation [data-agent="Design"]').click();
  assert.match(await page.locator('#agent-details .history-list').innerText(),/Vitrine de arquivo concluída/);
  await nav(page,'catalog');
  await page.locator('#store-sections [data-draft="prova-vitrine-aprovada"]').click();
  assert.match(await page.locator('#preview-content').innerText(),/Texto aprovado antes da migração/);
  assert.equal(await page.locator('#download-draft').isEnabled(),true);
  await page.keyboard.press('Escape');
  console.log('OK marca parcialmente personalizada, conversa, execução e snapshot aprovado preservados');

  old = oldState();
  old.imported=true;
  old.importedAt=1700000000000;
  old.products[0]={...old.products[0],name:'Régua modular',description:'Módulo da coleção do usuário.',collection:'Instrumentos',price:117.35,stock:4};
  result = await loadLegacy(old);
  assert.deepEqual(result.products,old.products);
  assert.equal(result.importedAt,old.importedAt);
  await nav(page,'catalog');
  assert.deepEqual(await page.locator('#products h2').allTextContents(),old.products.map(p=>p.name));
  assert.equal(await page.locator('#products img').count(),0);
  assert.match(await page.locator('#products .product-card').first().innerText(),/117,35/);
  await page.reload();
  await page.locator('#orbita-shell').waitFor();
  assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).products,scoped),old.products);

  old = oldState();
  old.imported=true;
  result = await loadLegacy(old);
  assert.deepEqual(result.products,old.products,'Mesmo catálogo importado e idêntico ao exemplo tem autoria explícita');
  old = oldState();
  old.products[0].stock=0;
  result = await loadLegacy(old);
  assert.deepEqual(result.products,old.products,'Edição de um SKU sem carimbo de importação deve sobreviver');
  console.log('OK importação com SKU coincidente, importação idêntica ao exemplo e edição antiga preservadas inclusive após recarga');
}

async function run() {
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const executablePath=process.env.CHROME_BIN || (fs.existsSync(chrome)?chrome:undefined);
  const browser=await playwright.chromium.launch({executablePath,headless:true});
  const errors=[];
  let signedIn=null;
  async function newContext(mobile,storageState) {
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',storageState});
    context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await context.addInitScript(()=>{
      window.salesEvents=0;
      window.addEventListener('message',e=>{
        if(e.data?.type==='orbita:globe-view'){window.lastSalesView=e.data.view;window.salesEvents++;}
      });
    });
    if(!online) await context.route(origin+'/**',async route=>{
      const resource=new URL(route.request().url()).pathname;
      const json=body=>route.fulfill({json:body});
      if(resource==='/') return route.fulfill({contentType:'text/html; charset=utf-8',body:localMarkup});
      if(resource==='/api/account') return json({account:signedIn});
      if(resource==='/api/account/register') {
        const submitted=route.request().postDataJSON();
        assert.equal(submitted.email,syntheticEmail);
        signedIn={id:fixtureId,name:syntheticName,email:syntheticEmail};
        return json({account:signedIn});
      }
      if(resource==='/api/account/logout'){signedIn=null;return json({account:null});}
      if(resource==='/api/status') return json({service:'orbita-local',ready:false,authenticated:Boolean(signedIn)});
      return route.fulfill({status:404,body:''});
    });
    return context;
  }
  try {
    const desktop=await newContext(false);
    const page=await desktop.newPage();
    page.setDefaultTimeout(9000);
    await page.goto(origin);
    await page.locator('#account-switch').click();
    await page.locator('#account-name').fill(syntheticName);
    await page.locator('#account-email').fill(syntheticEmail);
    await page.locator('#account-password').fill(crypto.randomBytes(24).toString('base64url'));
    await page.locator('#account-submit').click();
    await page.locator('#orbita-shell').waitFor();
    const account=await page.evaluate(()=>window.OrbitaAccount.current());
    assert.ok(account.id && account.email===syntheticEmail && account.name===syntheticName);
    await freshWorkspace(page,false);
    const storageState = await desktop.storageState();
    // Mobile shares just this synthetic session cookie, not desktop workspace fixtures.
    const mobile=await newContext(true,{cookies:storageState.cookies,origins:[]});
    try {
      const phone=await mobile.newPage();
      phone.setDefaultTimeout(9000);
      await phone.goto(origin);
      await phone.locator('#orbita-shell').waitFor();
      await freshWorkspace(phone,true);
    } finally { await mobile.close(); }
    await migrations(page,account);
    await signOut(page);
    await page.locator('#account-form').waitFor();
    assert.equal(await page.locator('#orbita-shell').isVisible(),false);
    assert.deepEqual(await page.evaluate(async()=> (await fetch('/api/account',{cache:'no-store'})).json()).then(data=>data.account),null);
    assert.deepEqual(errors,[]);
    console.log('OK saída, sessão encerrada e nenhum erro JavaScript; '+(online?'produção HTTPS':'fixture de conta local'));
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
