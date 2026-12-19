const {stateKey,registerTestAccount}=require('./check-account-fixture.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:43817';
const expected = ['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo'];
const fixtureImages = {salina:'caneca-brisa',mare:'prato-duna',bruma:'vaso-terra'};
const products = [
  {id:'salina',name:'Caneca Salina',description:'Cerâmica esmaltada em tom oliva, com alça curva.',collection:'Linha Maré',price:83.5,stock:7},
  {id:'mare',name:'Prato Maré',description:'Prato raso de cerâmica em tom areia.',collection:'Linha Maré',price:121.9,stock:4},
  {id:'bruma',name:'Jarra Bruma',description:'Jarra terracota fosca.',collection:'Linha Maré',price:180,stock:0}
].map(product=>({...product,image:new URL('/teste-imagens/'+product.id+'.webp',base).href}));
(async()=>{
  const output = await fs.mkdtemp(path.join(os.tmpdir(),'orbita-equipe-'));
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:940}});
    const built = await fs.readFile(path.resolve(__dirname,'../../outputs/Orbita-Estudio-da-loja.html'),'utf8');
    const photos=JSON.parse(built.match(/const productMedia = (\{[^\n]+\});/)[1]);
    await page.route('**/teste-imagens/*.webp',route=>{
      const name=path.basename(new URL(route.request().url()).pathname,'.webp');
      const src=photos[fixtureImages[name]];
      return route.fulfill({contentType:'image/webp',body:Buffer.from(src.split(',')[1],'base64')});
    });
    page.setDefaultTimeout(25000);
    const errors = [], requests = [];
    page.on('pageerror',e => errors.push(e.message));
    page.on('response',response => {
      if (response.url().includes('/api/')) {
        const hit=[response.url().split('/').pop(),response.status()];
        requests.push(hit);
        console.log('HTTP',...hit);
      }
    });
    const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const nav=name=>page.locator('nav [data-view="'+name+'"]').click();
    async function send(message) {
      const before=(await state())?.messages.length || 0;
      if (message) await page.locator('#chat-input').fill(message);
      await page.locator('#send').click();
      await page.waitForFunction(({key,before})=>{
        const data=JSON.parse(localStorage.getItem(key));
        return data?.messages.length >= before+2 && !document.getElementById('send').disabled;
      },{key,before},{timeout:310000});
      const data=await state();
      assert.ok(!data.messages.at(-1).retry,data.messages.at(-1).body);
      return data;
    }
    const key=stateKey(await registerTestAccount(page,base));
    await page.goto(base);
    await nav('brand');
    await page.locator('#brand-name').fill('Oficina do Barro');
    await page.locator('#brand-tagline').fill('Cerâmica de uso diário.');
    await page.locator('#brand-tone').fill('Direto, sóbrio, sem emoji');
    await page.locator('#brand-url').fill('https://example.com/colecao');
    await page.locator('#brand-handle').fill('@oficinadobarro');
    await page.locator('#brand-form [type=submit]').click();
    await nav('catalog');
    await page.locator('#catalog-file').setInputFiles({name:'estoque.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products}))});
    await page.getByText(/3 produtos importados/).waitFor();
    await nav('agents');
    assert.equal(await page.locator('#constellation [data-agent]').count(),8);
    for(const name of expected){
      await page.locator('#constellation [data-agent="'+name+'"]').click();
      assert.equal(await page.locator('#agent-details h2').innerText(),name);
      assert.ok(await page.locator('#agent-details .agent-command').isEnabled(),name);
    }
    await page.locator('#constellation [data-agent="Pesquisa"]').click();
    await page.locator('#agent-details .agent-command').click();
    let data=await send();
    const answer=data.messages.at(-1).body;
    assert.match(answer,/Caneca Salina.*83,50.*7 em estoque/);
    assert.match(answer,/Prato Maré.*121,90.*4 em estoque/);
    assert.doesNotMatch(answer,/Jarra Bruma/);
    await nav('agents');
    await page.locator('#constellation [data-agent="Oráculo"]').click();
    await page.locator('#agent-details .agent-command').click();
    data=await send('Oráculo, pesquise na documentação do Google Merchant Center a função do atributo título de um produto. Em português, dê uma orientação com uma fonte oficial.');
    const refs=data.messages.at(-1).sources;
    assert.ok(refs?.some(({url})=>new URL(url).hostname==='support.google.com'),JSON.stringify(refs));
    await page.getByRole('button',{name:'Usar pesquisa em um pedido'}).click();
    await page.getByText('1 arquivo pronto para envio.').waitFor();
    await page.locator('#chat-files').setInputFiles([
      {name:'briefing.txt',mimeType:'text/plain',buffer:Buffer.from('Título: Cerâmica da maré\nCTA: Ver a Linha Maré\nTom: Direto e acolhedor, sem emoji.')},
      {name:'colecao.png',mimeType:'image/png',buffer:await fs.readFile(path.join(__dirname,'ceramicas.png'))}
    ]);
    await page.getByText('3 arquivos prontos para envio.').waitFor();
    data=await send('Crie uma seção para a loja e um carrossel de 3 slides no Instagram para a Linha Maré. Use apenas produtos em estoque, os títulos do briefing e a foto como capa. Sem preços no texto.');
    const run=data.runs.at(-1);
    assert.deepEqual(new Set(run.tasks.map(t=>t.agent)),new Set(expected.filter(n=>n!=='Oráculo')));
    for(const t of run.tasks) assert.ok(t.state==='done' && t.output.trim() && t.finishedAt>=t.startedAt,t.agent);
    assert.match(run.tasks.find(t=>t.agent==='Marca').output,/Oficina do Barro/);
    const [store,social]=['store','instagram'].map(kind=>data.drafts.find(d=>d.kind===kind));
    for(const d of [store,social]){
      assert.ok(d?.design.model==='gpt-6.2-astra' && d.model==='gpt-6.2-astra');
      assert.equal(d.heading,'Cerâmica da maré');
      assert.equal(d.cta,'Ver a Linha Maré');
      assert.strictEqual(d.files.length,3);
      assert.ok(d.referenceImageId);
      assert.ok(d.products.every(p=>p.stock>0));
      assert.doesNotMatch([d.copy,...(d.slides||[]).map(s=>s.body)].join(' '),/Bruma|Casa Senda|R\$|frete gr.tis/i);
    }
    assert.equal(social.slides.length,3);
    for(const slide of social.slides) {
      const mentioned=products.filter(p=>(slide.title+' '+slide.body).toLowerCase().includes(p.name.toLowerCase()));
      if(mentioned.length===1) assert.equal(mentioned[0].id,slide.productId);
    }
    for(const d of [store,social]){
      await page.locator('#messages [data-draft="'+d.id+'"]').click();
      assert.ok(await page.locator('#download-draft').isHidden());
      assert.equal(await page.locator('.preview-visual h3').innerText(),'Cerâmica da maré');
      assert.match(await page.locator('.preview-visual img').getAttribute('src'),/^data:image\//);
      await page.locator('#approve-draft').click();
      const dl=page.waitForEvent('download');
      await page.locator('#download-draft').click();
      await (await dl).saveAs(path.join(output,d.kind==='store'?'secao.html':'instagram.zip'));
      await page.locator('#close-preview').click();
    }
    await page.reload();
    await nav('agents');
    for(const name of expected) {
      await page.locator('#constellation [data-agent="'+name+'"]').click();
      const details=await page.locator('#agent-details').innerText();
      assert.match(details,/Concluída/);
      assert.ok(await page.locator('#agent-details .agent-output').count()>=1,name);
    }
    await nav('instagram');
    assert.equal(await page.locator('#instagram-drafts .delivery-card').count(),1);
    await page.locator('#instagram-drafts .delivery-card').click();
    await page.locator('#request-edit').click();
    data=await send('Mude o título para “Maré em cerâmica”.');
    const revision=data.drafts.find(d=>d.previous===social.id);
    assert.equal(revision?.heading,'Maré em cerâmica',data.messages.at(-1).body);
    assert.equal(revision.referenceImageId,social.referenceImageId);
    assert.equal(data.drafts.filter(d=>d.kind==='store').length,1);
    assert.equal(data.drafts.find(d=>d.id===store.id).heading,'Cerâmica da maré');
    assert.deepEqual(errors,[]);
    assert.ok(requests.some(([route,status])=>route==='research' && status===200));
    const result={output,network:requests,roles:run.tasks.map(t=>t.agent),research:refs,brand:store.brand.name,
      heading:social.heading,cta:social.cta,design:social.design,slides:social.slides,pieces:data.drafts.length};
    await fs.writeFile(path.join(output,'resultado.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
