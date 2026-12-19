'use strict';
const {navigate}=require('./check-navigation.cjs');

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const panel = process.argv[2] || path.join(__dirname,'../../outputs/Orbita-Estudio-da-loja.html');
const key = 'orbita-estudio-v1';
const code = 'REFLETORLEDCRI97CCTDALI2324ULTRASLIMIP653000K24V400LM12WSOLIDA';
const original = {id:'luz-01', name:code, description:'Refletor de acabamento fosco.', collection:'Oficina', stock:12, price:123.75};
const updated = {...original, name:'Refletor de teto', price:395, description:'Modelo branco para teto.'};
const input = (name,mimeType,content) => ({name,mimeType,buffer:Buffer.isBuffer(content) ? content : Buffer.from(content)});
const json = object => input('catalogo.json','application/json',JSON.stringify(object));

(async()=>{
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'orbita-catalogo-'));
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    const context = await browser.newContext({viewport:{width:1280,height:820},acceptDownloads:true});
    const requests = [], errors = [];
    await context.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});
    const p = await context.newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror',error=>errors.push(error.message));
    await p.goto(pathToFileURL(path.resolve(panel)).href);
    const state = () => p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const nav = async view => {
      await navigate(p,view);
      assert.equal(await p.locator('#view-'+view).isVisible(),true);
      assert.equal(await p.locator('nav [aria-current="page"]').getAttribute('data-view'),view);
    };
    const save = async (button,label) => {
      let download;
      try { [download] = await Promise.all([p.waitForEvent('download'),button.click()]); }
      catch (error) { throw new Error(label+' · '+await p.locator('#export-status').innerText()+' · '+error.message); }
      const filename = path.join(dir,label+path.extname(download.suggestedFilename()));
      await download.saveAs(filename);
      return filename;
    };
    const send = async message => {
      const number = (await state())?.messages?.length || 0;
      await p.locator('#chat-input').fill(message);
      await p.locator('#chat-input').press('Enter');
      await p.waitForFunction(([k,count])=>JSON.parse(localStorage.getItem(k)).messages.length >= count + 2,[key,number]);
    };
    const upload = async (file,pattern) => {
      await p.locator('#catalog-file').setInputFiles(file);
      await p.locator('#catalog-feedback').filter({hasText:pattern}).waitFor();
    };
    const attach = async (files,pattern) => {
      await p.locator('#chat-files').setInputFiles(files);
      await p.locator('#attachment-status').filter({hasText:pattern}).waitFor();
    };

    // Use the downloadable panel in its normal offline mode.
    for (const width of [1280,375]) {
      await p.setViewportSize({width,height:820});
      for(const view of ['sales','chat','catalog','brand','instagram','agents']){
        await nav(view);
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      }
    }
    await nav('sales');
    const globe = p.frameLocator('#sales-globe');
    await globe.locator('select').selectOption('BR');
    assert.match(await globe.locator('body').innerText(),/Brasil/);
    await globe.getByRole('button',{name:'Abrir constelação de agentes'}).click();
    await p.locator('#view-agents').waitFor();
    await p.locator('#constellation [data-agent="Design"]').click();
    assert.match(await p.locator('#agent-details').innerText(),/Design/);

    await nav('brand');
    await p.locator('#brand-name').fill('Lume Oficina');
    await p.locator('#brand-handle').fill('@lumeoficina');
    await p.locator('#brand-form button').click();
    await p.locator('#brand-feedback').filter({hasText:/Marca salva/}).waitFor();
    await nav('catalog');
    const model = await save(p.locator('#export-catalog'),'modelo');
    assert.ok(JSON.parse(await fs.readFile(model,'utf8')).products.length > 0);
    await upload(json({products:[original]}),/1 produto importado/);
    assert.equal(await p.locator('#products h2').innerText(),code);
    assert(await p.locator('#products h2').evaluate(el=>el.scrollWidth <= el.clientWidth+1),'O modelo do produto deve quebrar a linha no celular');
    const before = (await state()).products;
    const invalid = [
      [input('corrompido.json','application/json','{'),/JSON válido/],
      [json({products:[original,{...original,stock:4}]}),/item 2/],
      [json([{...original,price:-10}]),/item 1/],
      [json([]),/1 e 200/]
    ];
    for(const [file,pattern] of invalid){
      await upload(file,pattern);
      assert.deepEqual((await state()).products,before);
    }
    await nav('chat');
    await attach([input('titulo.txt','text/plain','Título: Oficina iluminada'),input('texto.md','text/markdown','**Texto**: Luz para a bancada de trabalho.'),input('botao.csv','text/csv','campo;valor\nCTA;Ver o refletor'),json({sku:original.id})],/4 arquivos prontos/);
    await attach(input('extra.txt','text/plain','Não incluir'),/até quatro/);
    assert.equal(await p.locator('#chat-attachments .attachment-chip').count(),4);
    await send('Crie uma seção de produto para a loja usando os arquivos anexados.');
    const first = (await state()).drafts.at(-1);
    assert.equal(first.heading,'Oficina iluminada');
    assert.equal(first.copy,'Luz para a bancada de trabalho.');
    assert.equal(first.cta,'Ver o refletor');
    assert.deepEqual(first.productIds,[original.id]);
    assert.equal(first.files.length,4);
    await p.locator('#messages [data-draft="'+first.id+'"]').click();
    await p.locator('#approve-draft').click();
    await p.locator('#approve-draft').filter({hasText:'Versão aprovada'}).waitFor();
    await p.locator('#close-preview').click();

    await nav('catalog');
    await upload(json([updated]),/1 produto importado/);
    assert.equal(await p.locator('#products h2').innerText(),updated.name);
    await nav('brand');
    await p.locator('#brand-name').fill('Nova Oficina');
    await p.locator('#brand-form button').click();
    await nav('chat');
    await p.locator('#messages [data-draft="'+first.id+'"]').click();
    const v1 = await save(p.locator('#download-draft'),'v1');
    const old = await fs.readFile(v1,'utf8');
    assert(old.includes(code) && old.includes('123,75') && old.includes('Lume Oficina'));
    assert(!old.includes(updated.name) && !old.includes('Nova Oficina'));
    await p.locator('#request-edit').click();

    const images = await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=80;c.height=95;
      const ctx=c.getContext('2d');ctx.fillStyle='#1c68a6';ctx.fillRect(0,0,c.width,c.height);
      return ['png','jpeg','webp'].map(ext=>c.toDataURL('image/'+ext).split(',')[1]);
    });
    await attach(input('com-cabecalho-incorreto.jpg','image/jpeg',Buffer.from(images[0],'base64')),/não corresponde ao formato/);
    await attach(input('sem-pixels.png','image/png',Buffer.from([137,80,78,71,13,10,26,10])),/Não foi possível abrir/);
    await attach(input('corrompido.json','application/json','{"x":'),/erro de sintaxe/);
    await attach(input('ilegivel.txt','text/plain',Buffer.from([0xff,0xff])),/UTF-8/);
    assert.equal(await p.locator('#chat-attachments .attachment-chip').count(),0);
    await attach(['png','jpeg','webp'].map((ext,i)=>input('foto.'+ext,'image/'+ext,Buffer.from(images[i],'base64'))),/3 arquivos prontos/);
    assert.equal(await p.locator('#chat-attachments img').count(),3);
    await p.getByRole('button',{name:'Remover foto.jpeg'}).click();
    await p.getByRole('button',{name:'Remover foto.webp'}).click();
    await send('Use a foto anexada como capa e troque o título para “Leitura na bancada”.');
    const revision = (await state()).drafts.at(-1);
    assert.equal(revision.previous,first.id);
    assert.equal(revision.version,2);
    assert.equal(revision.products[0].name,code);
    assert.equal(revision.products[0].price,original.price);
    assert.equal(revision.brand.name,'Lume Oficina');
    assert(revision.referenceImageId);
    await p.locator('#messages [data-draft="'+revision.id+'"]').click();
    await p.locator('#approve-draft').click();
    await p.locator('#approve-draft').filter({hasText:'Versão aprovada'}).waitFor();
    await p.reload();
    await nav('chat');
    await p.locator('#messages [data-draft="'+revision.id+'"]').click();
    const v2 = await save(p.locator('#download-draft'),'v2');
    const revised = await fs.readFile(v2,'utf8');
    assert(revised.includes('data:image/jpeg;base64,') && revised.includes(code) && revised.includes('123,75'));
    assert(revised.includes('Leitura na bancada') && !revised.includes(updated.name));
    await p.locator('#close-preview').click();
    await nav('catalog');
    await p.locator('#products [data-prompt]').click();
    await send(await p.locator('#chat-input').inputValue());
    const fresh = (await state()).drafts.at(-1);
    assert.equal(fresh.products[0].name,updated.name);
    assert.equal(fresh.brand.name,'Nova Oficina');
    await nav('instagram');
    assert.match(await p.locator('#instagram-profile').innerText(),/@lumeoficina/);
    await p.locator('#prepare-profile').click();
    await send(await p.locator('#chat-input').inputValue());
    const profile=(await state()).drafts.at(-1);
    await p.locator('#messages [data-draft="'+profile.id+'"]').click();
    await p.locator('#approve-draft').click();
    const zip=await save(p.locator('#download-draft'),'perfil');
    execFileSync('unzip',['-tqq',zip]);
    assert.equal(execFileSync('unzip',['-p',zip,'bio.txt'],{encoding:'utf8'}),profile.copy);
    const avatar=execFileSync('unzip',['-p',zip,'avatar.png']);
    assert.equal(avatar.readUInt32BE(16),1080);
    assert.equal(avatar.readUInt32BE(20),1080);
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
    console.log('Seis áreas em desktop e celular, globo, catálogo/JSON, quatro briefs, três formatos de imagem, cabeçalhos inválidos, aprovação, revisão e downloads do catálogo anterior após recarga passaram.');
  } finally {
    await browser.close();
    await fs.rm(dir,{force:true,recursive:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
