'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    const page = await browser.newPage();
    await page.setContent('<textarea>Briefing em elaboração</textarea><input id="upload"><div id="list"></div><p id="status"></p>');
    await page.addScriptTag({path:path.join(__dirname,'attachments.js')});
    await page.evaluate(() => {
      window.uploader = window.AgencyFiles.mount({
        input:document.querySelector('#upload'),list:document.querySelector('#list'),status:document.querySelector('#status')
      });
    });
    const file = (name,text,mimeType='text/plain') => ({name,mimeType,buffer:Buffer.from(text)});
    const exact = '🌿'.repeat(10000); // 40,000 UTF-8 bytes, 20,000 UTF-16 code units, as in the API.
    const over = exact+'!';
    const select = async (files,message) => {
      await page.locator('#upload').setInputFiles(files);
      await page.locator('#status').filter({hasText:message}).waitFor();
    };
    const selection = () => page.evaluate(() => window.uploader.snapshot());
    await select(file('limite.txt',exact),/pronto para envio/);
    const valid = (await selection())[0];
    assert.equal(valid.text,exact);
    await select(file('longo.md',over,'text/markdown'),/longo.md.*20\.000 caracteres/);
    assert.deepEqual(await selection(),[valid]);
    assert.equal(await page.locator('textarea').inputValue(),'Briefing em elaboração');
    await select(file('muito-grande.txt','x'.repeat(1000001)),/1 MB/);
    assert.deepEqual(await selection(),[valid]);

    await page.evaluate(()=>window.uploader.clear());
    await select([file('texto.csv','linha\ntexto','text/csv'),file('longo.json', JSON.stringify(over),'application/json')],/longo.json.*20\.000 caracteres/);
    assert.deepEqual((await selection()).map(item=>item.name),['texto.csv']);

    const legacy = {...valid,id:'legado',name:'rascunho-antigo.md',mime:'text/markdown',text:over,size:Buffer.byteLength(over)};
    await page.evaluate(files => { window.uploader.clear(); window.uploader.restore(files); },[valid,legacy]);
    assert.match(await page.locator('#status').innerText(),/rascunho-antigo.md.*20\.000 caracteres/);
    assert.deepEqual(await selection(),[valid]);
    await page.evaluate(file=>{window.uploader.clear();window.uploader.restore([file]);},legacy);
    assert.equal((await selection()).length,0);
    assert.match(await page.locator('#status').innerText(),/20\.000 caracteres/);
    await page.setContent('<input id="upload"><div id="list"></div><p id="status"></p>');
    await page.evaluate(()=>{
      window.uploader=window.AgencyFiles.mount({input:document.querySelector('#upload'),list:document.querySelector('#list'),status:document.querySelector('#status'),maxRequestBytes:70000});
    });
    const names=Array.from({length:5},(_,i)=>'nota-'+i+'.txt');
    await select([...names.map(name=>file(name,name)),file('referência.txt',over)],/6 arquivos prontos/);
    const ready=await selection();
    assert.equal(ready[5].text,over);
    await page.evaluate(files=>{window.uploader.clear();window.uploader.restore(files);},ready);
    assert.deepEqual(await selection(),ready);
    const message='🌿'.repeat(8000);
    const bytes=Buffer.byteLength(JSON.stringify({files:ready,message}));
    await assert.rejects(page.evaluate(m=>window.uploader.checkPayload({files:window.uploader.snapshot(),message:m}),message),new RegExp(bytes+' bytes.*70000 bytes'));
    await select(file('segundo.txt',over),/segundo.txt.*bytes.*70000 bytes/);
    assert.deepEqual(await selection(),ready);
    console.log('Anexos validados no fluxo legado e no chat, com seis TXT, texto longo íntegro, restauração e capacidade do pedido em bytes.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
