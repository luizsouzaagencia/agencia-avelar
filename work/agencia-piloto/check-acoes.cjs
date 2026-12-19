const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const p=await browser.newPage();
    const key='orbita-estudio-v1';
    await p.goto(pathToFileURL(path.resolve(__dirname,'../../outputs/Orbita-Estudio-da-loja.html')).href);
    const state=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const names=['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor','Oráculo'];
    for(const name of names) {
      await p.locator('nav [data-view="agents"]').click();
      await p.locator('#constellation [data-agent="'+name+'"]').click();
      await p.locator('#agent-details .agent-command').click();
      if(name==='Revisor'){
        assert.ok(await p.locator('#messages .delivery-card').count()>0);
        assert.ok(await p.locator('#messages .delivery-card').last().evaluate(el=>el===document.activeElement));
        continue;
      }
      const before=(await state())?.messages.length||0;
      const prompt=await p.locator('#chat-input').inputValue();
      assert.ok(prompt.length>10);
      if(name==='Oráculo') await p.locator('#chat-input').fill(prompt+'uma referência de apresentação de produtos.');
      await p.locator('#chat-input').press('Enter');
      await p.waitForFunction(({k,before})=>JSON.parse(localStorage.getItem(k))?.messages.length>=before+2 && !document.querySelector('#send').disabled,{k:key,before});
      const data=await state();
      const msg=data.messages.at(-1);
      assert.ok(!msg.retry,msg.body);
      if(name==='Oráculo'){
        assert.match(msg.body,/precisa da conexão/);
        assert.ok(!msg.sources?.length);
      } else {
        const task=data.runs.at(-1).tasks.find(t=>t.agent===name);
        assert.ok(task?.state==='done' && task.output,name);
        if(name==='Marca') assert.match(data.drafts.at(-1).title,/bio|perfil/i);
        if(name==='Social Media') assert.ok(data.drafts.at(-1).slides.length);
      }
    }
    console.log('As oito ações da constelação abriram o fluxo correspondente; Oráculo em modo local comunicou a necessidade de conexão.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
