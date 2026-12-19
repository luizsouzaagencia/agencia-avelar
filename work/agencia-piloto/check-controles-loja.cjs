'use strict';

const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const key = 'orbita-estudio-v1';
const storeURL = 'https://vitrine-do-teste.invalid/colecao?origem=painel';
const file = path.resolve(process.argv[2] || path.join(__dirname,'../../outputs/Orbita-Estudio-da-loja.html'));
const fields = {name:'Ateliê Jatobá',tagline:'Madeira maciça para sua casa.',tone:'Direto e acolhedor',color:'#2a6457',url:storeURL,platform:'Loja da oficina',handle:'@atelie_jatoba'};
const products = [
  {id:'jm-1',name:'Mesa Horizonte',collection:'Pau-brasil',description:'Tampo fosco.',stock:3,price:367.5},
  {id:'jb-2',name:'Banco Luar',collection:'Pau-brasil',description:'Assento de madeira.',stock:4,price:159}
];

(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'orbita-botoes-'));
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const ctx = await browser.newContext({viewport:{width:375,height:812},acceptDownloads:true});
    const unexpected=[], errors=[];
    await ctx.route(/^https?:/,route=>{
      if(route.request().url()===storeURL) return route.fulfill({contentType:'text/html',body:'<h1>Loja de teste</h1>'});
      unexpected.push(route.request().url());
      return route.abort();
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(pathToFileURL(file).href);
    const nav=view=>p.locator('nav [data-view="'+view+'"]').click();
    const state=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const isDialogOpen=()=>p.locator('#preview-dialog').evaluate(d=>d.open);
    const stateCount=async()=>((await state())?.drafts||[]).length;
    const send=async(text)=>{
      const count=await stateCount();
      if(text) await p.locator('#chat-input').fill(text);
      await p.locator('#send').click();
      await p.waitForFunction(([k,c])=>(JSON.parse(localStorage.getItem(k))?.drafts?.length||0)>c,[key,count]);
      return (await state()).drafts.at(-1);
    };
    const download=async(button,name)=>{
      const [wanted]=await Promise.all([p.waitForEvent('download'),button.click()]);
      const output=path.join(dir,name+path.extname(wanted.suggestedFilename()));
      await wanted.saveAs(output);
      return output;
    };
    const popup=async locator=>{
      const [tab]=await Promise.all([p.waitForEvent('popup'),locator.click()]);
      await tab.getByText('Loja de teste').waitFor();
      assert.equal(tab.url(),storeURL);
      assert(await tab.evaluate(()=>window.opener===null));
      await tab.close();
    };
    const approve=async()=>{
      assert(await p.locator('#download-draft').isHidden());
      await p.locator('#approve-draft').click();
      await p.locator('#approve-draft').filter({hasText:'Versão aprovada'}).waitFor();
      assert(await p.locator('#approve-draft').isDisabled());
    };

    await nav('brand');
    const initial = await p.locator('#brand-name').inputValue();
    await p.locator('#brand-name').fill('');
    await p.locator('#brand-form [type=submit]').click();
    assert(await p.locator('#brand-name').evaluate(el=>el.validity.valueMissing));
    await p.locator('#brand-name').fill(initial);
    await p.locator('#brand-url').fill('ftp://vitrine-do-teste.invalid');
    await p.locator('#brand-form [type=submit]').click();
    assert.equal((await state())?.brand?.url || '','');
    await p.locator('#brand-url').fill('https://exemplo:valor-publico@vitrine-do-teste.invalid/');
    await p.locator('#brand-form [type=submit]').click();
    assert.equal((await state())?.brand?.url || '','');
    await p.locator('#brand-url').fill(storeURL);
    await p.locator('#brand-handle').fill('@nome com espaços!');
    await p.locator('#brand-form button').click();
    await p.locator('#brand-feedback').filter({hasText:/usuário do Instagram/}).waitFor();
    assert.notEqual((await state())?.brand?.handle,'@nome com espaços!');
    for(const [name,value] of Object.entries(fields)) await p.locator('#brand-'+name).fill(value);
    await p.locator('#brand-form button').click();
    await p.locator('#brand-feedback').filter({hasText:/salva/}).waitFor();
    for(const [name,value] of Object.entries(fields)) assert.equal((await state()).brand[name],value);
    console.log('Marca: sete campos persistidos, nome obrigatório e protocolo inválido cobertos.');

    await nav('catalog');
    const template=JSON.parse(await fs.readFile(await download(p.locator('#export-catalog'),'modelo'),'utf8'));
    assert(template.products.every(d=>d.id && d.name && Number.isFinite(d.price)));
    async function openPicker() {
      const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#import-catalog').click()]);
      return chooser;
    }
    const before=(await state()).products;
    await (await openPicker()).setFiles([]);
    assert.deepEqual((await state()).products,before);
    await (await openPicker()).setFiles({name:'colecao.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products}))});
    await p.locator('#catalog-feedback').filter({hasText:/2 produtos importados/}).waitFor();
    for(const [i,product] of products.entries()){
      await p.locator('#products button').nth(i).click();
      assert.match(await p.locator('#chat-input').inputValue(),new RegExp(product.name));
      assert(await p.locator('#chat-input').evaluate(el=>el===document.activeElement));
      if(i===0) await nav('catalog');
    }
    const storeDraft=await send();
    await nav('catalog');
    await p.locator('#store-sections [data-draft="'+storeDraft.id+'"]').click();
    assert(await isDialogOpen());
    await popup(p.locator('.preview-caption a'));
    await approve();
    const store=await download(p.locator('#download-draft'),'secao');
    const page=await ctx.newPage();
    await page.goto(pathToFileURL(store).href);
    assert.equal(await page.locator('h1').innerText(),storeDraft.heading);
    await page.locator('a.cta').click();
    await page.getByText('Loja de teste').waitFor();
    assert.equal(page.url(),storeURL);
    await page.close();
    await p.locator('#request-edit').click();
    assert(await p.locator('#chat-input').evaluate(el=>el===document.activeElement));
    const next=await send('Troque o título para “Madeira natural”.');
    await nav('catalog');
    await p.locator('#store-sections [data-draft="'+next.id+'"]').click();
    assert.equal(await p.locator('.preview-visual h3').innerText(),'Madeira natural');
    await p.locator('#preview-content [data-draft="'+storeDraft.id+'"]').click();
    assert.equal(await p.locator('.preview-visual h3').innerText(),storeDraft.heading);
    assert(await p.locator('#request-edit').isDisabled());
    assert(await p.locator('#approve-draft').isDisabled());
    assert(await p.locator('#download-draft').isEnabled());
    await p.keyboard.press('Escape');
    assert.equal(await isDialogOpen(),false);
    console.log('Catálogo e revisão: modelo real, chooser, cancelamento, importação, propostas por SKU, cartão de seção, CTA da seção e do HTML, ajuste, histórico e Escape.');

    await nav('instagram');
    await popup(p.locator('#instagram-profile a'));
    await p.locator('#view-instagram [data-prompt]').click();
    assert.match(await p.locator('#chat-input').inputValue(),/bio e os destaques/);
    const profile=await send();
    await nav('instagram');
    await p.locator('#instagram-drafts [data-draft="'+profile.id+'"]').click();
    await popup(p.locator('#preview-content .profile-card a'));
    await approve();
    const zip=await download(p.locator('#download-draft'),'perfil');
    execFileSync('unzip',['-tqq',zip]);
    assert.equal(execFileSync('unzip',['-p',zip,'bio.txt'],{encoding:'utf8'}),profile.copy);
    assert(execFileSync('unzip',['-p',zip,'avatar.png']).subarray(1,4).equals(Buffer.from('PNG')));
    await p.locator('#close-preview').click();
    await nav('chat');
    const carousel=await send('Crie um carrossel para o Instagram da coleção Pau-brasil com três slides.');
    await nav('instagram');
    await p.locator('#instagram-drafts [data-draft="'+carousel.id+'"]').click();
    assert(await p.locator('[data-slide="-1"]').isDisabled());
    await p.locator('[data-slide="1"]').focus();
    await p.keyboard.press('Enter');
    assert.match(await p.locator('.slide-tools').innerText(),/Slide 2 de 3/);
    assert.equal(await p.evaluate(()=>document.activeElement?.dataset.slide),'1');
    await p.keyboard.press('Enter');
    assert(await p.locator('[data-slide="1"]').isDisabled());
    await p.locator('[data-slide="-1"]').click();
    await p.locator('[data-slide="-1"]').click();
    assert.match(await p.locator('.slide-tools').innerText(),/Slide 1 de 3/);
    await approve();
    const carouselZip=await download(p.locator('#download-draft'),'carrossel');
    assert.equal(execFileSync('unzip',['-Z1',carouselZip],{encoding:'utf8'}).match(/slide-\d+\.png/g).length,3);
    await p.locator('#close-preview').click();
    assert.equal(await isDialogOpen(),false);
    // Simulate an approved file saved before public URLs with credentials were rejected.
    await p.evaluate(([k,id])=>{
      const data=JSON.parse(localStorage.getItem(k));
      data.drafts.find(d=>d.id===id).brand.url='https://exemplo:valor-publico@vitrine-do-teste.invalid/';
      localStorage.setItem(k,JSON.stringify(data));
    },[key,profile.id]);
    await p.reload();await nav('instagram');
    await p.locator('#instagram-drafts [data-draft="'+profile.id+'"]').click();
    assert.equal(await p.locator('#preview-content .profile-card a').count(),0);
    const legacy=await download(p.locator('#download-draft'),'perfil-legado');
    const metadata=JSON.parse(execFileSync('unzip',['-p',legacy,'versao.json'],{encoding:'utf8'}));
    assert.equal(metadata.pagina,'');
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    console.log('Instagram: loja aberta em nova aba isolada, CTA do perfil, bio, highlights, ZIP de perfil e lâminas, ida/volta/limites/Fechar no celular.');
  } finally {await browser.close();await fs.rm(dir,{force:true,recursive:true});}
})().catch(error=>{console.error(error);process.exitCode=1});
