'use strict';
// Standalone renderer check in a temporary browser. No server, credentials,
// real advertiser data, external navigations or files downloaded to disk.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {analyze}=require('./minerador.cjs');
function browser(){
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  return require(fs.existsSync(local)?local:'playwright').chromium;
}
test('Minerador · busca, filtros, paginação, vínculos oficiais e CSV protegido em telas estreitas e largas',async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const app=await browser().launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>app.close());
  const page=await app.newPage();
  const network=[],errors=[];
  await page.route('https://**',route=>{network.push(route.request().url());return route.abort()});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(3000);
  await page.setContent('<!doctype html><div id="mesa-codex"><div class="m-log"><article><div class="m-answer"><section id="root"></section></div></article></div></div>');
  for(const css of ['finish','atelier','mesa','minerador-ui'])await page.addStyleTag({path:path.join(__dirname,css+'.css')});
  await page.addStyleTag({content:'#mesa-codex {display:block;height:auto;overflow:visible} #mesa-codex .m-log{width:100%;margin:0}'});
  await page.addScriptTag({path:path.join(__dirname,'minerador-ui.js')});
  const rows=Array.from({length:10},(_,i)=>({ad_id:String(i+1),page_name:i<2?'Ateliê':i===2?'Outra':'Empresa',
    title:'Coleção '+i,days_running:i===1?2:17,variants:4,format:i===1?'CAROUSEL':'IMAGE',is_active:i===0?false:true}));
  const report=analyze([{name:'dados.json',text:JSON.stringify(rows)}]);
  const recent=report.rows.find(r=>r.id==='2');
  recent.body='=SUM(1;2)\r\n"teste" <img src=x onerror=alert(1)>';
  recent.title='\u200b+formula';
  recent.domain='＠IMPORTRANGE("x")';
  recent.cta='-cmd';
  report.rows[0].url='https://www.facebook.com.evil.test/?id=1';
  report.rows[0].title='a'.repeat(500);
  report.rows[0].body='<script>throw new Error("x")</script>';
  report.advertisers[0].page='z'.repeat(500);
  await page.evaluate(data=>{
    OrbitaMinerador.report(document.getElementById('root'),data,async(name,url)=>{
      const buffer=await (await fetch(url)).arrayBuffer();
      URL.revokeObjectURL(url);
      window.csv={name,text:new TextDecoder().decode(buffer),bom:Array.from(new Uint8Array(buffer).slice(0,3))};
    });
  },report);
  const el=selector=>page.locator('.orb-miner '+selector);
  const noOverflow=async()=>assert(await el('.mn-results').evaluate(node=>{
    const root=node.closest('.orb-miner');
    return root.scrollWidth<=root.clientWidth+1&&root.parentElement.scrollWidth<=root.parentElement.clientWidth+1;
  }));
  for(const width of [740,285]){
    await page.evaluate(width=>{
      document.documentElement.dataset.theme=width<300?'dark':'light';
      document.getElementById('mesa-codex').style.width=width+'px';
    },width);
    assert.equal(await el('.mn-row').count(),6);
    await el('.mn-row summary').first().click();
    await el('.mn-advertisers summary').click();
    await noOverflow();
    assert.equal(await el('.mn-row').first().locator('a').count(),0);
    assert.equal(await el('script,img').count(),0);
    await el('.mn-more').click();
    assert.equal(await el('.mn-row').count(),4);
    await el('.mn-prev').click();
    await el('.mn-advertiser').filter({hasText:'Ateliê'}).click();
    assert.equal(await el('.mn-row').count(),2);
    await el('.mn-advertisers summary').click();
    await el('.mn-search').fill('atelie');
    await el('.mn-stage').selectOption('recente');
    await el('.mn-format').selectOption('CAROUSEL');
    assert.equal(await el('.mn-row').count(),1);
    await el('.mn-row summary').click();
    await noOverflow();
    assert.equal(await el('script,img').count(),0);
    assert.equal(await el('.mn-row a').getAttribute('href'),recent.url);
    assert.equal(await el('.mn-row a').getAttribute('rel'),'noopener noreferrer');
    await el('.mn-export').click();
    await page.waitForFunction(()=>!!window.csv);
    const {bom,text}=await page.evaluate(()=>{const c=window.csv;window.csv=null;return c});
    assert.deepEqual(bom,[239,187,191]);
    assert.ok(text.includes('"\u0027=SUM')&&text.includes('"\u0027-cmd')&&text.includes('"\u0027\u200b+formula')&&text.includes('"\u0027＠IMPORTRANGE'));
    assert.match(text,/^page_name;days_running;variants;/);
    const again=analyze([{name:'teste.csv',text}]);
    assert.equal(again.total,1);assert.equal(again.rows[0].id,'2');
    await el('.mn-active').selectOption('false');
    assert.equal(await el('.mn-row').count(),0);
    assert(await el('.mn-export').isDisabled());
    await el('.mn-reset').click();
    assert.equal(await el('.mn-row').count(),6);
    await noOverflow();
  }
  assert.deepEqual(network,[]);
  assert.deepEqual(errors,[]);
});
