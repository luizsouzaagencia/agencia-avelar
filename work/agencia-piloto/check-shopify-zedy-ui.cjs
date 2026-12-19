'use strict';

// Run the packaged panel, its real routes, and its own temporary account store.
// The server preloads this file to replace only the external services.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const bundle=path.resolve(__dirname,'../../../01 Aplicativo/Orbita-Mac');
const screenshots=path.resolve(__dirname,'../qa-shopify');
const domain='example.myshopify.com',shop='https://'+domain;
const clientId='a'.repeat(32),secret='shpss_'+'b'.repeat(32),badSecret='shpss_'+'c'.repeat(32);
const token='qa-private-token-shopify',coupon='LINHO10';
const noSecrets=text=>assert.ok(![token,secret,badSecret].some(v=>text.includes(v)),'Segredo devolvido pelo painel');

function installFixtures(){
  require(path.join(bundle,'codex-bridge.cjs')).createBridge=()=>({
    status:async()=>({ready:true,models:[{id:'gpt-6.3-astra',efforts:['ultra']}]}),close(){}
  });
  const pageInfo={hasNextPage:false,endCursor:null};
  const product={id:'gid://shopify/Product/87',title:'Camisa de linho',status:'ACTIVE',
    onlineStoreUrl:shop+'/products/camisa',requiresSellingPlan:false,featuredMedia:null};
  const variants=['Areia','Azul'].map((title,i)=>({
    id:'gid://shopify/ProductVariant/'+(123+i),title,sku:'LINHO-'+(i+1),price:'149.90',
    availableForSale:true,product,media:{nodes:[]}
  }));
  const discount={__typename:'DiscountCodeBasic',title:'Coleção de linho',status:'ACTIVE',
    codes:{nodes:[{code:coupon}],pageInfo}};
  const scopes=['read_products','read_discounts','read_orders','read_customers'];
  const report=op=>process.stdout.write('QA '+op+'\n');
  globalThis.fetch=async(url,options={})=>{
    assert.equal(options.method,'POST');
    const headers=new Headers(options.headers);
    const host=new URL(url).hostname;
    assert.ok([domain,'segunda.myshopify.com'].includes(host));
    const base='https://'+host;
    if(String(url)===base+'/admin/oauth/access_token'){
      assert.match(headers.get('content-type'),/^application\/x-www-form-urlencoded/);
      const fields=new URLSearchParams(options.body);
      assert.equal(fields.get('grant_type'),'client_credentials');
      assert.equal(fields.get('client_id'),clientId);
      if(fields.get('client_secret')===badSecret){
        report('oauth-rejected');
        return Response.json({error:'invalid_client',error_description:badSecret},{status:401});
      }
      assert.equal(fields.get('client_secret'),secret);
      report('oauth-accepted');
      return Response.json({access_token:token,expires_in:86399,scope:scopes.join(',')});
    }
    assert.equal(String(url),base+'/admin/api/2026-10/graphql.json');
    assert.equal(headers.get('x-shopify-access-token'),token);
    const {query}=JSON.parse(options.body);
    const op=query.match(/\bquery\s+(\w+)/)?.[1];
    report(op);
    switch(op){
      case 'VerifyShop':return Response.json({data:{
        shop:{myshopifyDomain:host,name:'Exemplo'},products:{nodes:[]},
        currentAppInstallation:{accessScopes:scopes.map(handle=>({handle}))}
      }});
      case 'SyncProducts':return Response.json({data:{
        shop:{currencyCode:'BRL'},productVariants:{nodes:variants,pageInfo}
      }});
      case 'SyncCoupons':return Response.json({data:{discountNodes:{
        nodes:[{id:'gid://shopify/DiscountCodeNode/222',discount}],pageInfo
      }}});
      default:throw Error('Consulta fora do cenário da Shopify');
    }
  };
}

async function run(){
  const home=os.homedir();
  const {chromium}=require(require.resolve('playwright',{paths:[
    __dirname,path.join(home,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
  ]}));
  const executablePath=fs.globSync(path.join(home,'Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac-*/chrome-headless-shell')).sort().at(-1);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-shopify-ui-'));
  const port=String(46100+Math.floor(Math.random()*500)),origin='http://127.0.0.1:'+port;
  const env={HOME:tmp,PATH:process.env.PATH,ORBITA_PORT:port,ORBITA_DATA_DIR:path.join(tmp,'data'),ORBITA_META_BROWSER:'0',ORBITA_QA_SHOPIFY:'1'};
  const errors=[],inspections=[];
  let server,browser,page,log='';
  const pic=file=>page.screenshot({path:path.join(screenshots,file+'.png'),animations:'disabled'});
  async function start(){
    server=spawn(process.execPath,['-r',__filename,'local-server.cjs'],{cwd:bundle,env,stdio:['ignore','pipe','inherit']});
    server.stdout.on('data',chunk=>{log+=chunk});
    const first=await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
    assert.ok(String(first[0]).includes(origin),'Falha ao iniciar o servidor isolado');
  }
  async function stop(){
    if(server?.exitCode===null&&server.signalCode===null){
      const done=once(server,'exit');server.kill();await done;
    }
  }
  try{
    fs.mkdirSync(screenshots,{recursive:true});
    process.env.ORBITA_DATA_DIR=env.ORBITA_DATA_DIR;
    const device=require(path.join(bundle,'device.cjs'));
    await start();
    browser=await chromium.launch({headless:true,executablePath});
    const context=await browser.newContext({viewport:{width:1440,height:940}});
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{
      value:{writeText:async text=>{window.testClipboard=text}}
    }));
    page=await context.newPage();page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{
      if(r.url().startsWith(origin+'/api/desk/'))
        inspections.push(r.text().then(noSecrets).catch(e=>errors.push(e.message)));
    });
    await page.goto(origin+'/#local='+device.ticket());
    const el=q=>page.locator('#mesa-codex '+q);
    const click=q=>el(q).click();
    const field=name=>el('.sh-app [name=SHOPIFY_'+name+']');
    const request=async(name,action)=>{
      const [response]=await Promise.all([page.waitForResponse(r=>r.url()===origin+'/api/desk/'+name),action()]);
      noSecrets(await response.text());
      return response;
    };
    const connections=async()=>{
      await el('.m-link .ready').waitFor();
      const res=await request('connections',()=>click('[data-act=connection]'));
      return (await res.json()).shopify;
    };
    const openShop=async()=>{
      await click('[data-service=shopify]');
      await el('.sh-app').waitFor();
    };
    const layout=async file=>{
      const overflow=await page.locator('#mesa-codex dialog, #mesa-codex .m-panel, .sh-app').evaluateAll(nodes=>
        nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.tagName));
      await pic(file);assert.deepEqual(overflow,[],file+' estourou a largura');
    };

    assert.equal((await connections()).configured,false);
    await openShop();
    assert.equal(await el('.sh-guide details').count(),5);
    await layout('configuracao');
    await page.setViewportSize({width:390,height:844});await layout('configuracao-mobile');
    await page.setViewportSize({width:1440,height:940});
    const guide=el('.sh-guide details').last();
    const initial=await guide.evaluate(node=>node.open);
    await guide.locator('summary').click();
    assert.equal(await guide.evaluate(node=>node.open),!initial);
    await guide.locator('summary').click();
    const credentials=async value=>{
      await field('STORE_DOMAIN').fill('example');
      await field('CLIENT_ID').fill(clientId);
      await field('CLIENT_SECRET').fill(value);
      for(const key of ['SKIP_CART','SYNC_COUPONS'])await field(key).check();
    };
    const submit=()=>request('configure',()=>click('.sh-app form button[type=submit]'));
    await field('STORE_DOMAIN').fill(shop+'/');
    assert.equal(await field('STORE_DOMAIN').inputValue(),'example');
    assert.doesNotMatch(await el('[data-scopes]').textContent(),/read_discounts/);
    await credentials(badSecret);
    assert.match(await el('[data-scopes]').textContent(),/read_discounts/);
    assert.equal(await field('CLIENT_SECRET').getAttribute('type'),'password');
    await click('[data-show-secret]');
    assert.equal(await field('CLIENT_SECRET').getAttribute('type'),'text');
    await click('[data-show-secret]');
    assert.equal(await field('CLIENT_SECRET').getAttribute('type'),'password');
    assert.equal((await submit()).ok(),false);
    assert.ok(log.includes('QA oauth-rejected'));
    assert.equal(await el('.sh-state[data-state=active]').count(),0);
    await el('.sh-error[role=alert]').waitFor();
    assert.match(await el('.sh-error[role=alert]').innerText(),/credenciais|autorizou|Client Secret/i);
    await pic('credencial-invalida');
    await credentials(secret);
    const automatic=await request('shopifySync',async()=>assert.ok((await submit()).ok()));
    await el('.sh-state[data-state=active]').waitFor();
    assert.equal(await field('CLIENT_SECRET').inputValue(),'');
    noSecrets(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])));
    assert.ok(log.includes('QA oauth-accepted')&&log.includes('QA VerifyShop'));
    console.log('Shopify · tutorial, exibição do segredo, recusa e autenticação simulada OK');
    const products=el('.sh-product');
    const checkout=async discounted=>{
      assert.equal(await products.count(),2);
      for(const [name,id] of [['Areia','123'],['Azul','124']]){
        const variant=products.filter({hasText:name});
        assert.match(await variant.innerText(),/Camisa de linho/);
        const href=await variant.locator('a[data-buy]').getAttribute('href');
        assert.equal(href,shop+'/cart/'+id+':1'+(discounted?'?discount='+coupon:''));
      }
    };
    const checkCatalog=async res=>{
      assert.ok(res.ok());
      const data=await res.json();
      assert.deepEqual(data.products.map(p=>p.variantId),['123','124']);
      assert.deepEqual(data.coupons.map(c=>c.code),[coupon]);
      await el('[data-catalog] .sh-product').first().waitFor();
      await checkout(false);
      await el('[data-coupon]').selectOption(coupon);
      await checkout(true);
      assert.ok(log.includes('QA SyncProducts')&&log.includes('QA SyncCoupons'));
    };
    await checkCatalog(automatic);
    await layout('catalogo');
    for(const width of [390,320]){
      await page.setViewportSize({width,height:844});
      await layout('catalogo-mobile-'+width);
      if(width===320){
        await products.last().scrollIntoViewIfNeeded();
        await layout('checkout-mobile-320');
      }
    }
    await page.setViewportSize({width:1440,height:940});
    console.log('Shopify · duas variantes, links de checkout com e sem cupom, desktop e celular OK');
    const syncedAt=await el('[data-time]').innerText();
    await products.filter({hasText:'Azul'}).locator('[data-link]').click();
    assert.equal(await page.evaluate(()=>window.testClipboard),shop+'/cart/124:1?discount='+coupon);
    assert.equal(await el('[data-time]').innerText(),syncedAt);
    await click('[data-act=close]');
    const navigate=view=>page.locator('#main-nav [data-view='+view+']').click();
    await request('shopifySync',()=>navigate('catalog'));
    const shelf=page.locator('[data-shopify-shelf]');
    const search=shelf.locator('[type=search]');
    await search.fill('linho-2');
    assert.equal(await shelf.locator('.sh-product').count(),1);
    assert.match(await shelf.locator('.sh-product').innerText(),/Azul/);
    await search.fill('inexistente');
    assert.match(await shelf.innerText(),/Nenhum resultado/);
    await search.clear();
    assert.equal(await shelf.locator('.sh-product').count(),2);
    assert.equal(await page.locator('#catalog-status').innerText(),'1 produto na Shopify');
    const store=await page.locator('#view-catalog').innerText();
    assert.match(store,/1 produto na Shopify/);
    assert.doesNotMatch(store,/Seu catálogo começa aqui|0 produtos|Catálogo vazio/i);
    await pic('loja');
    await request('shopifySync',()=>shelf.locator('[data-manage]').click());
    await el('.sh-app').waitFor();
    await request('shopifySync',()=>click('[data-act=close]'));
    await shelf.locator('.sh-product').first().waitFor();
    assert.ok(await page.locator('#view-catalog').isVisible());
    await navigate('chat');
    await page.locator('#app-header [data-theme-toggle]').click();
    await Promise.all(inspections);
    await stop();await start();await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    const saved=await connections();
    assert.equal(saved.configured,true);assert.equal(saved.domain,domain);
    assert.equal(saved.skipCart,true);assert.equal(saved.syncCoupons,true);
    await request('shopifySync',openShop);
    await el('.sh-state[data-state=active]').waitFor();
    noSecrets(await page.content());
    const refresh=await request('shopifySync',()=>click('[data-sync]'));
    assert.equal(refresh.request().postDataJSON().refresh,true);
    await checkCatalog(refresh);
    await layout('catalogo-escuro');
    await field('SKIP_CART').uncheck();
    await field('SYNC_COUPONS').uncheck();
    const options=await request('shopifySync',async()=>{
      const saved=await submit();
      assert.ok(saved.ok());
      assert.equal(saved.request().postDataJSON().updateOptions,true);
    });
    assert.deepEqual((await options.json()).coupons,[]);
    await products.first().waitFor();
    assert.ok(await el('[data-coupon]').isHidden());
    assert.equal(await products.first().locator('[data-buy]').getAttribute('href'),shop+'/cart/123:1?storefront=true');
    // A form left open while the owner switches stores must not remove the new shop.
    const other=await context.newPage();
    other.setDefaultTimeout(8000);
    other.on('pageerror',e=>errors.push(e.message));
    await other.goto(origin+'/#shopify');
    await other.locator('.sh-app a[data-buy]').first().waitFor();
    await click('[data-change]');
    await credentials(secret);
    await field('STORE_DOMAIN').fill('segunda');
    await request('shopifySync',async()=>assert.ok((await submit()).ok()));
    const secondShop='https://segunda.myshopify.com/cart/123:1';
    await products.first().waitFor();
    assert.equal(await products.first().locator('a[data-buy]').getAttribute('href'),secondShop);
    await other.locator('.sh-menu summary').click();
    other.once('dialog',dialog=>dialog.accept());
    const conflict=other.waitForResponse(r=>r.url().endsWith('/api/desk/configure'));
    await other.locator('[data-disconnect]').click();
    assert.equal((await conflict).status(),409);
    await other.locator('[data-reload]').click();
    await other.locator('.sh-app a[data-buy]').first().waitFor();
    assert.equal(await other.locator('.sh-app a[data-buy]').first().getAttribute('href'),secondShop);
    await other.close();
    console.log('Shopify · trocar a loja preserva a nova conexão mesmo com uma aba antiga aberta OK');
    const disconnect=async consent=>{
      await click('.sh-menu summary');
      page.once('dialog',dialog=>consent?dialog.accept():dialog.dismiss());
      await click('[data-disconnect]');
    };
    await disconnect(false);
    assert.ok(await el('.sh-state[data-state=active]').isVisible());
    const removed=await request('configure',()=>disconnect(true));
    assert.ok(removed.ok());
    await el('.sh-state[data-state=active]').waitFor({state:'hidden'});
    await Promise.all(inspections);await page.reload();
    assert.equal((await connections()).configured,false);
    await openShop();await field('CLIENT_SECRET').waitFor();
    assert.equal(await field('CLIENT_SECRET').inputValue(),'');
    assert.equal(await products.count(),0);
    await Promise.all(inspections);
    assert.deepEqual(errors,[]);
    console.log('Shopify · tema escuro, reinício sem perda de opções, respostas sem segredos e desconexão OK');
  }catch(e){
    if(page&&!page.isClosed())await pic('erro').catch(()=>{});
    throw e;
  }finally{
    await browser?.close();await stop();fs.rmSync(tmp,{recursive:true,force:true});
  }
}

if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
else if(process.env.ORBITA_QA_SHOPIFY==='1')installFixtures();
