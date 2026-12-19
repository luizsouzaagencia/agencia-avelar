const {fixtureAccount,stateKey,mockAccount,prepareTestStore}=require('./check-account-fixture.cjs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const page=await browser.newPage();
    let fail=true;
    const submitted=[];
    await page.route('**/api/compose',route=>{
      const body=route.request().postDataJSON();
      submitted.push(body);
      return route.fulfill({status:fail?503:200,json:fail?{error:'Codex indisponível no teste.'}:{model:'modelo-de-teste',edits:body.drafts.map((d,index)=>({index,headline:'Teste',body:'Uma caneca de cerâmica.',cta:'Ver',slides:[]}))}});
    });
    await page.route('**/api/design',route=>route.fulfill({json:{model:'modelo-de-teste',designs:[{index:0,layout:'compacto',position:'esquerda',reason:'Vitrine compacta.'}]}}));
    await mockAccount(page);
    await page.route('http://127.0.0.1:43817/',route=>route.fulfill({path:require('node:path').resolve(__dirname,'../../../01 Aplicativo/Orbita-Mac/index.html'),contentType:'text/html; charset=utf-8'}));
    await page.goto('http://127.0.0.1:43817');
    await prepareTestStore(page);
    await page.locator('nav [data-view="chat"]').click();
    await page.locator('#chat-files').setInputFiles({name:'briefing.txt',mimeType:'text/plain',buffer:Buffer.from('Título: Canecas da mesa')});
    await page.getByText('1 arquivo pronto para envio.').waitFor();
    await page.locator('#chat-input').fill('Crie uma seção para a loja.');
    await page.locator('#send').click();
    await page.getByText('Codex indisponível no teste.').waitFor();
    assert.equal(await page.locator('#messages .delivery-card').count(),0);
    await page.reload();
    await page.locator('nav [data-view="chat"]').click();
    fail=false;
    await page.getByRole('button',{name:'Tentar novamente'}).click();
    await page.locator('#messages .delivery-card').waitFor();
    assert.equal(submitted[0].attachments[0].text,submitted[1].attachments[0].text);
    assert.equal(await page.locator('#messages .user').count(),1);
    assert.equal(await page.getByRole('button',{name:'Tentar novamente'}).count(),0);
    await page.locator('#messages .delivery-card').click();
    assert.equal(await page.locator('.preview-visual h3').innerText(),'Canecas da mesa');
    assert.ok(await page.locator('.preview-visual.layout-compact').count());
    console.log('Falha sem entrega fantasma; reload, tentativa com o mesmo anexo e entrega única aprovados.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
