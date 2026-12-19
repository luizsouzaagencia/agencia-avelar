'use strict';
// Run on the files downloaded from the actual conversation. Never sends a prompt.
const assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const key=path.basename(process.argv[2]);
const dir=path.resolve(process.argv[2]);
const {read,open,funnel}=require('./qa-conjunto-offline.cjs');
const expected=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../qa-funil-'+key+'-dados.json')));
const data=read('Quiz','quiz'),flow=read('Funil','funnel');
const {offer,...q}=data;
assert.deepEqual(q,expected.quiz);
assert.deepEqual(flow,expected.funnel);
assert.equal(flow.steps.length,5);
assert.equal(flow.economics.price,key==='diabetes'?27:37);
assert.equal(offer.copy,flow.steps[3].copy);
assert.equal(offer.price,flow.economics.price);
assert.equal(offer.name,'Oferta');
assert.match(offer.copy,key==='diabetes'?/consulta em pauta/i:/a primeira frase/i);
assert.equal(q.profiles.length,3);assert.equal(q.questions.length,5);
assert.ok(q.questions.every(a=>a.options.length===3));
require('./quiz.cjs').validate(q,{mode:'perfil',count:5,profileCount:3});
require('./funil.cjs').validate(flow);
const snap=(tab,name)=>tab.screenshot({path:path.join(dir,name+'.png'),fullPage:true,animations:'disabled'});
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath});
  try{
    const tab=await open(browser,'Quiz'),p=tab.page;
    await p.setViewportSize({width:1280,height:810});await snap(p,'Inicio');
    await p.setViewportSize({width:360,height:780});
    await p.locator('.q-next').click();await snap(p,'Pergunta');
    for(const [i,result] of q.profiles.entries()){
      for(const [j,item] of q.questions.entries()){
        assert.ok(await p.locator('.q-next').isDisabled());
        const choice=p.locator('.q-option').nth(item.keys.indexOf(i+1));
        await choice.click();
        if(j===2){await p.locator('.q-back').click();await p.locator('.q-next').click();assert.equal(await choice.getAttribute('aria-pressed'),'true')}
        await tab.fits();await p.locator('.q-next').click();
      }
      await tab.fits();assert.equal(await p.locator('.q-title').textContent(),result.name);
      await snap(p,'Perfil-'+(i+1));
      await p.locator('.q-view-offer').click();await tab.fits();
      const text=await p.locator('.q-offer-copy').textContent();
      const accept=await p.locator('.q-accept').textContent();
      const refuse=await p.locator('.q-refuse').textContent();
      assert.equal([text,accept,...(key==='diabetes'?[refuse]:[])].join('\n\n'),offer.copy);
      assert.equal((await p.locator('.orb-quiz').innerText()).match(/R\$/g)?.length,1);
      if(i===0)await snap(p,'Oferta');
      for(const decision of ['accept','refuse']){
        await p.locator('.q-'+decision).click();await tab.fits();
        assert.match(await p.locator('.q-finish').innerText(),decision==='accept'?/aceitar a oferta/:/recusar a oferta/);
        await p.locator('.q-revisit').click();
      }
      await p.locator('.q-decline').click();
      assert.equal(await p.locator('.q-title').textContent(),result.name);
      await p.locator('.q-next').click();
    }
    // Exhaustive enumeration uses the actual standalone player and click handlers.
    const report=await p.evaluate(q=>{
      const button=cls=>document.querySelector(cls);
      const counts=[0,0,0];let ties=0;
      for(let n=0;n<243;n++){
        const picks=[];let code=n;
        for(const question of q.questions){
          const index=code%3;code=Math.floor(code/3);
          picks.push(question.keys[index]);
          document.querySelectorAll('.q-option')[index].click();button('.q-next').click();
        }
        const score=q.profiles.map((r,i)=>picks.filter(a=>a===i+1).length);
        const winners=[1,2,3].filter(i=>score[i-1]===Math.max(...score));
        if(winners.length>1)ties++;
        const id=picks.findLast(v=>winners.includes(v))-1;
        if(button('.q-title').textContent!==q.profiles[id].name)throw Error('Perfil incorreto em '+n);
        counts[id]++;
        button('.q-view-offer').click();
        const copy=button('.q-offer-copy').textContent;
        if(!button('.q-price')||!copy||!q.offer.copy.startsWith(copy)||!q.offer.copy.includes(button('.q-accept').textContent))throw Error('Oferta inválida em '+n);
        button('.q-accept').click();
        if(!button('.q-finish').textContent.includes('aceitar a oferta'))throw Error('Aceite inválido em '+n);
        button('.q-revisit').click();
        button('.q-refuse').click();
        if(!button('.q-finish').textContent.includes('recusar a oferta'))throw Error('Recusa inválida em '+n);
        button('.q-restart').click();
        if(!button('.q-next').disabled)throw Error('Respostas antigas em '+n);
      }
      return {counts,ties,answered:counts.reduce((a,b)=>a+b,0),decisions:2*counts.reduce((a,b)=>a+b,0)};
    },data);
    assert.deepEqual(report.counts,[81,81,81]);
    console.log(key,report);
    await tab.close();
    await funnel(browser,flow);
    const map=await open(browser,'Funil');await map.page.setViewportSize({width:1440,height:940});
    await map.page.locator('.fn-node').nth(3).click();await snap(map.page,'Mapa');await map.close();
    fs.writeFileSync(path.join(dir,'caminhos.json'),JSON.stringify(report,null,2));
  }finally{await browser.close()}
})().catch(e=>{console.error(e.detail||e.stack?.slice(0,470));process.exitCode=1});
