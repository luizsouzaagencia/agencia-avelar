'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');

test('Mesa · etapas seguintes preservam respostas, foco, navegação e simulação exportada',async t=>{
  const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(local)?local:'playwright');
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({offline:true});
  page.setDefaultTimeout(5500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Serve only a fixture. The chat sees a new copy of the run on each poll.
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:
    '<style id="orbita-funil-styles"></style><div id="view-chat"><div id="chat-layout"></div></div>'+
    '<div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div>'}));
  await page.goto('http://localhost/');
  for(const name of ['quiz','vsl','funil','mesa'])await page.addScriptTag({path:path.join(__dirname,name+'.js')});
  await page.evaluate(()=>{
    window.AgencyFiles={mount:()=>({snapshot:()=>[],clear(){},busy:()=>false})};
    window.OrbitaOffers={libraryChoice:'<label><input type="checkbox" data-open-library></label>',mount:()=>({})};
    window.OrbitaMac={create:()=>({})};
    const task=(agent,extra={})=>({agent,state:'done',text:agent,images:[],...extra});
    const quiz={mode:'perfil',title:'Estilo',intro:'Seu estilo',questions:[{text:'Onde?',options:['Rua','Praia'],keys:[1,2]}],
      profiles:[{name:'Urbano',description:'Alfaiataria'},{name:'Praia',description:'Linho'}]};
    const vsl={opening:'Veja seu estilo. Faça duas escolhas.',paths:[['Urbano','Alfaiataria'],['Praia','Linho']],cta:'Ver coleção'};
    const step=(name,yes)=>({name,yes,no:null,copy:name,metric:'Compras',objective:'Conhecer'});
    const funnel={title:'Verão',strategy:'Campanha',steps:[step('Ver',2),step('Escolher',3),step('Comprar',null)],economics:{price:100,cost:40,extras:[]}};
    const run={chat:'conversa',id:'teste',state:'running',rev:1,message:'Campanha completa',files:[],events:[{agent:'Mestre',label:'Criando',at:0}],
      tasks:[task('Mestre',{text:''}),task('Quiz',{quiz}),task('VSL',{quiz:{...quiz,intro:'Vamos começar. Faça duas escolhas.',vsl}}),task('Funil',{funnel}),task('Copy',{state:'running',text:''})]};
    const chats=[{id:run.chat,active:true,title:'Campanha'}];
    window.fetch=async url=>{
      const op=url.split('/').pop();
      if(op==='run')await new Promise(resolve=>{window.advance=done=>{
        delete window.advance;run.rev++;
        run.tasks.at(-1).text=done?'Texto final':'Texto parcial';
        if(done){run.state=run.tasks.at(-1).state='done';chats[0].active=false}
        resolve();
      }});
      return Response.json(({status:{ready:true,models:[],chats},history:{runs:[run]},run,list:{chats},learning:{feedback:[]}})[op]);
    };
    window.OrbitaDesk.mount({account:{id:'qa'},activity(){},switchView(){},context:()=>({})});
  });
  const tick=async done=>{
    await page.waitForFunction(()=>typeof window.advance==='function');
    await page.evaluate(done=>window.advance(done),done);
    await page.getByText(done?'Texto final':'Texto parcial',{exact:true}).waitFor();
  };
  await page.locator('.q-next').click();
  await page.locator('.q-option').last().click();
  await page.locator('.fn-yes').click();
  await page.locator('.fn-sim summary').click();
  await page.locator('.fn-price').fill('187,50');
  await page.locator('.v-name').fill('Ana');
  await tick(false);
  assert.equal(await page.evaluate(()=>document.activeElement.matches('.v-name')),true);
  assert.equal(await page.locator('.v-name').inputValue(),'Ana');
  assert.match(await page.locator('.v-description').innerText(),/Faça duas escolhas/);
  await page.locator('.v-start').click();
  await page.locator('.v-option').first().click();
  await tick(true);
  assert.equal(await page.locator('.m-live').count(),0);
  assert.equal(await page.locator('.q-option').last().getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.v-option').first().getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.fn-name').innerText(),'Escolher');
  assert.equal(await page.locator('.fn-price').inputValue(),'187,50');
  assert.equal(await page.locator('.fn-price').isVisible(),true);
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('.orb-funil + .m-quiz-foot button').click()]);
  const text=fs.readFileSync(await file.path(),'utf8');
  assert.equal(JSON.parse(text.match(/const funnel=(.*?);document.title=/)[1]).economics.price,187.50);
  await page.locator('.v-next').click();
  assert.equal(await page.locator('.v-caption').textContent(),'Veja seu estilo.');
  const jump=page.getByRole('combobox',{name:'Ir para uma entrega'});
  assert.equal(await jump.locator('option').count(),5);
  await jump.selectOption({label:'VSL'});
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'VSL');
  await page.getByRole('button',{name:'Voltar às entregas ↑'}).click();
  assert(await jump.evaluate(e=>e===document.activeElement));
  assert.deepEqual(errors,[]);
});
