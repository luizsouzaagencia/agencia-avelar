const {navigate,disclose}=require('./check-navigation.cjs');
const {fixtureAccount,stateKey,mockAccount,prepareTestStore}=require('./check-account-fixture.cjs');
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:43817';
const brandUrl='https://example.com/loja';
const names = ['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo'];
(async()=>{
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/status',r=>r.fulfill({json:{service:'orbita-local',model:'teste',ready:true}}));
    await page.route('**/api/compose',r=>r.fulfill({json:{model:'teste',edits:r.request().postDataJSON().drafts.map((d,index)=>({
      index,headline:d.heading,body:d.copy,cta:d.cta,slides:d.slides
    }))}}));
    await page.route('**/api/design',r=>r.fulfill({json:{model:'teste',designs:r.request().postDataJSON().drafts.map((_,index)=>({
      index,layout:'editorial',position:'centro',reason:'Prova de composição para a vitrine.'
    }))}}));
    await page.route('**/api/research',r=>r.fulfill({json:{model:'teste',answer:'Descrição curta sobre a foto [1].',sources:[
      {title:'Referência de teste',url:'https://example.com/guia'}
    ]}}));
    await page.route(brandUrl,r=>r.fulfill({body:'Loja de teste'}));
    await page.route('https://example.com/guia',r=>r.fulfill({body:'Guia de teste'}));
    await mockAccount(page);
    await page.goto(base);
    await prepareTestStore(page);
    const nav = async(name,scope='nav')=>{
      if(scope==='nav') await navigate(page,name);
      else await page.locator(scope+' [data-view="'+name+'"]').click();
      await page.locator('#view-'+name).waitFor();
      assert.equal(await page.locator('nav [aria-current=page]').getAttribute('data-view'),name);
    };
    const submit=async()=>{
      await page.locator('#chat-input').press('Enter');
      await page.locator('#messages .assistant').last().waitFor();
      await page.waitForFunction(()=>!document.getElementById('send').disabled);
    };
    const focusIs=selector=>page.waitForFunction(s=>document.activeElement.matches(s),selector,{timeout:5000});
    await nav('chat');
    for (const btn of await page.locator('#creation-prompts button:visible').all()){
      const prompt=await btn.getAttribute('data-prompt');
      await btn.click();
      assert.equal(await page.inputValue('#chat-input'),prompt);
      await focusIs('#chat-input');
    }
    await page.fill('#chat-input','');
    await disclose(page.locator('#agent-quick'));
    await page.locator('#view-chat [data-view=agents]').click();
    await page.locator('#view-agents').waitFor();
    for(const name of names){
      const button=page.locator('#constellation [data-agent="'+name+'"]');
      await button.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#agent-details h2').innerText(),name);
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      await focusIs('#agent-details');
      await page.locator('#agent-details [data-agent-map-back]').press('Enter');
      await focusIs('#constellation [data-agent="'+name+'"]');
      const action=page.locator('#agent-details .agent-command');
      await action.click();
      await page.locator('#view-chat').waitFor();
      await focusIs('#chat-input');
      await nav('agents');
    }
    await nav('brand');
    await page.locator('#brand-url').fill('https://usuario:senha-teste@example.com/loja');
    await page.locator('#brand-form button[type=submit]').click();
    await page.getByText(/endereço público HTTP/).waitFor();
    await focusIs('#brand-url');
    await page.locator('#brand-url').fill(brandUrl);
    await page.locator('#brand-handle').fill('@não é um usuário !!');
    await page.locator('#brand-form button[type=submit]').click();
    await page.getByText(/Confira o usuário do Instagram/).waitFor();
    await focusIs('#brand-handle[aria-invalid=true]');
    await page.locator('#brand-handle').fill('casasenda.teste');
    await page.locator('#brand-form button[type=submit]').click();
    await page.getByText(/Marca salva/).waitFor();
    assert.equal(await page.inputValue('#brand-handle'),'@casasenda.teste');
    await nav('chat');
    const chooser=page.waitForEvent('filechooser');
    await page.locator('#attach-file').click();
    await (await chooser).setFiles({name:'foto.jpg',mimeType:'image/jpeg',buffer:await require('node:fs/promises').readFile(path.join(__dirname,'referencia.jpg'))});
    await page.getByText('1 arquivo pronto para envio.').waitFor();
    await page.getByRole('button',{name:'Remover foto.jpg'}).press('Enter');
    await focusIs('#attach-file');
    await page.fill('#chat-input','');
    await page.locator('#chat-input').press('Shift+Enter');
    assert.equal(await page.inputValue('#chat-input'),'\n');
    await page.fill('#chat-input','Crie um carrossel de 3 slides para o Instagram da coleção Mesa Natural.');
    await submit();
    await focusIs('#chat-input');
    const gallery=page.locator('#messages .delivery-card').first();
    const id=await gallery.getAttribute('data-draft');
    await gallery.click();
    const modal=page.locator('#preview-dialog');
    const pager=page.locator('.slide-tools');
    const close=page.locator('#close-preview');
    await modal.waitFor();
    assert.ok(await pager.getByRole('button',{name:'Anterior'}).isDisabled());
    const approveRect = await page.locator('#approve-draft').boundingBox();
    assert.ok(approveRect.y+approveRect.height<=844,'Aprovação deve aparecer sem rolar o conteúdo');
    const next=pager.getByRole('button',{name:'Próximo'});
    await next.press('Enter');
    await focusIs('[data-slide="1"]');
    await page.keyboard.press('ArrowRight');
    assert.match(await pager.innerText(),/Slide 3 de 3/);
    assert.ok(await next.isDisabled());
    await focusIs('[data-slide="-1"]');
    await page.keyboard.press('ArrowLeft');
    assert.match(await pager.innerText(),/Slide 2 de 3/);
    const cta=page.locator('.preview-caption a');
    const newTab=page.waitForEvent('popup');
    await cta.click();
    const store=await newTab;
    await store.waitForURL(brandUrl);
    await store.close();
    await page.locator('#approve-draft').press('Enter');
    await focusIs('#download-draft');
    const download=page.waitForEvent('download');
    await page.locator('#download-draft').press('Enter');
    assert.match((await download).suggestedFilename(),/\.zip$/);
    await close.press('Escape');
    await modal.waitFor({state:'hidden'});
    await focusIs('#messages [data-draft="'+id+'"]');
    await gallery.click();
    await page.locator('#request-edit').click();
    assert.match(await page.locator('#chat-context').innerText(),/Ajustando/);
    await page.getByRole('button',{name:'Remover contexto'}).click();
    await page.locator('#chat-context').waitFor({state:'hidden'});
    await focusIs('#chat-input');
    await page.fill('#chat-input','Oráculo, pesquise na web a descrição de fotos de produto.');
    await submit();
    const source=page.getByRole('link',{name:'Referência de teste'});
    const sourceTab=page.waitForEvent('popup');
    await source.click();
    const reference=await sourceTab; await reference.waitForURL('https://example.com/guia'); await reference.close();
    await gallery.click();
    await page.locator('#request-edit').click();
    await page.locator('#chat-files').setInputFiles([1,2,3,4].map(i=>({name:'nota-'+i+'.txt',mimeType:'text/plain',buffer:Buffer.from('Nota da loja '+i)})));
    await page.getByText('4 arquivos prontos para envio.').waitFor();
    await page.getByRole('button',{name:'Usar pesquisa em um pedido'}).click();
    await page.getByText('Você pode enviar até quatro arquivos por pedido.').waitFor();
    assert.equal(await page.inputValue('#chat-input'),'');
    assert.match(await page.locator('#chat-context').innerText(),/Ajustando/);
    for(let i=1;i<=4;i++) await page.getByRole('button',{name:'Remover nota-'+i+'.txt'}).click();
    await page.getByRole('button',{name:'Usar pesquisa em um pedido'}).click();
    await page.getByText('1 arquivo pronto para envio.').waitFor();
    assert.match(await page.locator('#chat-context').innerText(),/Ajustando/);
    assert.match(await page.inputValue('#chat-input'),/^Ajuste esta entrega/);
    await page.getByRole('button',{name:'Remover pesquisa-do-oraculo.txt'}).click();
    await page.locator('#app-header .wordmark').click();
    await page.locator('#view-sales').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.deepEqual(errors,[]);
    console.log('Passou: 3 atalhos, 8 agentes/ações, anexar/remover, Enter/Shift+Enter, revisão, botões com teclado, aprovar/baixar, links, reuso de pesquisa e retorno a Vendas.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
