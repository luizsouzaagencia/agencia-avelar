'use strict';

// Fixtures for the previous /api/chat contract need both the original editor
// (Mac bundle, no OrbitaWeb) and the cloud protocol. Local mode alone only
// exposes research, compose and design. Change only the intercepted HTML.
function legacyChatHtml() {
  const locate = name=>require('node:path').resolve(__dirname,name);
  const filename=[locate('../../../01 Aplicativo/Orbita-Mac/index.html'),locate('../../outputs/Orbita-Mac/index.html')].find(f=>require('node:fs').existsSync(f));
  const html=require('node:fs').readFileSync(filename,'utf8');
  if(!html.includes('<head>') || /<meta\b[^>]*name=["']orbita-runtime["']/i.test(html))
    throw new Error('Confira o tipo de runtime do HTML local usado nos testes do chat legado.');
  return html.replace('<head>','<head>\n<meta name="orbita-runtime" content="cloud">');
}

// Interact with the same menu and native disclosure controls a person would use.
async function workspaceControl(page, selector) {
  const control=page.locator(selector);
  const toggle=page.locator('#mobile-nav-toggle');
  if(!await control.isVisible() && await toggle.isVisible() && await toggle.getAttribute('aria-expanded')!=='true') {
    await toggle.click();
  }
  return control;
}

async function navigate(page, view) {
  await page.locator('#orbita-shell').waitFor();
  const button=await workspaceControl(page,'nav [data-view="'+view+'"]');
  await button.click();
  await page.locator('#view-'+view).waitFor();
}
async function signOut(page) {
  const logout=await workspaceControl(page,'#account-logout');
  await logout.click();
}
async function disclose(panel) {
  const closed=panel.locator('xpath=ancestor::details[not(@open)][1]');
  if(await closed.count()) await closed.locator(':scope > summary').click();
}
module.exports={navigate,signOut,disclose,legacyChatHtml};
