const {navigate}=require('./check-navigation.cjs');
'use strict';

const {randomUUID} = require('node:crypto');
const fixtureAccount = {id:'27bff7f2-e2b6-41ed-842f-2ac1c1d1a63c',name:'Conta de teste',email:'orbita-qa@example.com'};
const stateKey = account => 'orbita-estudio-v1:'+account.id;

async function mockAccount(target) {
  await target.route('**/api/account', route => route.fulfill({json:{account:fixtureAccount}}));
  await target.route('**/api/status', route => route.fulfill({json:{
    service:'orbita-local',accountRequired:true,authenticated:true,ready:true,model:'fixture'
  }}));
}

async function registerTestAccount(page, base) {
  const url = new URL(base);
  if (url.hostname !== '127.0.0.1' || url.port === '43817') {
    throw new Error('Informe o endereço de um servidor Órbita de teste em outra porta local.');
  }
  const example = {name:'Conta de teste',email:'qa-'+randomUUID()+'@example.com',password:randomUUID()};
  const result = await page.request.post(url.origin+'/api/account/register',{
    headers:{Origin:url.origin},data:example
  });
  if (!result.ok()) throw new Error('Cadastro da conta de teste recusado: '+result.status());
  return (await result.json()).account;
}

// Scenarios that exercise deliveries start with an explicitly imported store.
async function prepareTestStore(page) {
  const open = view => navigate(page,view);
  await open('brand');
  await page.locator('#brand-name').fill('Loja de teste');
  await page.locator('#brand-form button[type="submit"]').click();
  await page.locator('#brand-feedback').filter({hasText:/salva/i}).waitFor();
  await open('catalog');
  const products = [
    {id:'caneca-brisa',name:'Caneca Brisa',collection:'Mesa Natural',price:50,stock:5},
    {id:'prato-raso',name:'Prato Raso',collection:'Mesa Natural',price:32,stock:3}
  ];
  await page.locator('#catalog-file').setInputFiles({
    name:'catalogo-qa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products}))
  });
  await page.locator('#catalog-feedback').filter({hasText:/2 produtos importados/}).waitFor();
  await open('sales');
}

module.exports={fixtureAccount,stateKey,mockAccount,registerTestAccount,prepareTestStore};
