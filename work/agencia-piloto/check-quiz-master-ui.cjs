'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),test=require('node:test');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const library=require('./quiz.cjs');
function fixture(){
  const text='Crie um quiz premium de venda direta de renda extra para a marca Ateliê com 4 perguntas, 2 perfis, por R$ 49,90, com eventos e checkout https://example.org/oferta?utm_source=fijo';
  const s=library.spec(text);library.configure(s,text);
  const q=text=>({text,options:['Manhã','Noite'],keys:[1,2]});
  return library.validate({mode:'perfil',brand:'Ateliê',title:'Que horas são suas?',intro:'Um intervalo para cuidar do seu próximo projeto.',
    questions:['Quando criar?','Como começar pela manhã?','Quando voltar?','Quando terminar?'].map(q),
    branches:[q('Como começar à noite?')],insights:['Separe seu caderno à noite.','Reserve um intervalo após o dia.'],
    profiles:[{name:'Cedinho',description:'Escolha um lugar perto da janela.'},{name:'Noite',description:'Leve o caderno para a sala.'}],
    applications:['Prepare sua página pela manhã.','Anote suas ideias antes de dormir.'],
    pitch:{name:'Caderno do Ateliê',copy:'Um roteiro para organizar sua escrita.'}},s);
}
const real=process.argv.includes('--real');
test('Quiz Master · painel, HTML, ramos, revisão, retomada, preço e atribuição',async t=>{
  const working=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-quiz-ui-'));
  const out=real?path.resolve(__dirname,'../../outputs/Quiz-Master'):working;
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath,headless:true});
  t.after(async()=>{await browser.close();fs.rmSync(working,{recursive:true,force:true})});
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  const errors=[],unexpected=[];
  const screen=(p,name)=>real?p.locator('.orb-quiz').screenshot({path:path.join(out,name+'.png'),animations:'disabled'}):null;
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  const {quiz:q,funnel,message,quizPlan}=real?require('../quiz-master-real.json'):{quiz:fixture(),message:'Teste do Ateliê',quizPlan:{questions:['Nota interna do criador'],branches:['Nota interna do ramo']}};
  const task=(agent,extra)=>({agent,state:'done',text:agent,images:[],...extra});
  const run={chat:'conversa',id:'exemplo',state:'done',rev:2,message,files:[],events:[{agent:'Mestre',label:'Entregou',at:Date.now()}],
    tasks:[task('Mestre',{text:''}),task('Quiz',{quiz:q,quizPlan}),...(funnel?[task('Funil',{funnel})]:[])]};
  const account={name:'Teste local',email:'teste@example.invalid',id:crypto.randomUUID(),device:true};
  const chats=[{id:run.chat,active:true,title:'Campanha'}];
  const presets={account:{account},status:{ready:true,models:[{id:'gpt-6.3-astra',efforts:['ultra']}],agents:['Quiz','Funil'],chats},history:{runs:[run]},run,list:{chats},learning:{feedback:[]}};
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!=='http://localhost'){unexpected.push(u.hostname);return route.abort()}
    if(u.pathname==='/')return route.fulfill({path:path.resolve(__dirname,'../../../01 Aplicativo/Orbita-Mac/index.html'),contentType:'text/html; charset=utf-8'});
    return route.fulfill({json:presets[u.pathname.split('/').pop()]||{}});
  });
  await page.goto('http://localhost/');
  const quiz=page.locator('.orb-quiz');
  await quiz.waitFor();
  if(q.master.sell&&!q.story){
    const coverItems=await quiz.locator('.q-body > *').evaluateAll(nodes=>nodes.map(node=>node.className));
    assert.deepEqual(coverItems,['q-title','qm-art']);
    assert.equal(await quiz.locator('.q-title').innerText(),q.title);
    assert.equal(await quiz.locator('.q-meta, .q-description, progress').count(),0);
    assert.equal(await quiz.locator('button').count(),1);
  }
  await screen(page,'Painel');
  const plan=page.locator('.m-quiz-plan');
  await plan.locator(':scope > summary').click();
  assert.equal(await plan.locator('li').count(),q.questions.length+4);
  if(quizPlan?.questions?.[0])assert.ok((await plan.innerText()).includes(quizPlan.questions[0]));
  const branch=plan.locator('li').nth(2);
  await branch.locator('summary').click();
  for(const item of [q.questions[1],...q.branches])assert.ok((await branch.innerText()).includes(item.text));
  if(real){
    const height=Math.ceil((await plan.boundingBox()).height)+1300;
    await page.setViewportSize({width:1400,height});
    await plan.evaluate(el=>el.scrollIntoView({block:'center'}));
    await plan.screenshot({path:path.join(out,'Etapas.png'),animations:'disabled'});
    await page.setViewportSize({width:1400,height:900});
  }
  await plan.locator(':scope > summary').click();
  await quiz.locator('.q-next').click();
  await quiz.locator('.q-option').first().click();
  await quiz.locator('.q-next').click();
  const before=await quiz.locator('h3').innerText();
  await page.reload();
  await quiz.waitFor();
  if(!q.master.sensitive)assert.equal(await quiz.locator('h3').innerText(),before);
  else assert.equal(await quiz.locator('h3').innerText(),q.title);
  for(const type of ['quiz',...(funnel?['funil']:[])]){
    const [file]=await Promise.all([page.waitForEvent('download'),page.locator('.orb-'+type+' + .m-quiz-foot button').click()]);
    await file.saveAs(path.join(out,type+'.html'));
  }
  const player=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true});
  player.setDefaultTimeout(4000);
  player.on('pageerror',e=>errors.push(e.message));
  player.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))unexpected.push(r.url().split('?')[0])});
  await player.addInitScript(()=>{window.signalLog=[];window.addEventListener('orbita:quiz',event=>window.signalLog.push(event.detail))});
  const find=selector=>player.locator(selector),click=selector=>find(selector).click();
  const assertFit=async()=>assert.ok(await player.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const url=pathToFileURL(path.join(out,'quiz.html')).href+'?utm_source=outro&utm_campaign=inverno&email=qa%40example.org&secret=nao';
  const source=fs.readFileSync(path.join(out,'quiz.html'),'utf8');
  assert.doesNotMatch(source,/Objetivo de cada etapa|Nota interna do|quizPlan|m-quiz-plan/);
  for(const note of quizPlan?.questions||[])if(note?.length>15)assert.equal(source.includes(note),false);
  await player.goto(url);
  await screen(player,'Inicio');await assertFit();
  if(q.master.sell&&!q.story){
    assert.equal(await find('[data-cover] .q-title').innerText(),q.title);
    assert.equal(await find('[data-cover] .qm-art').count(),1);
    assert.equal(await find('.q-description, .q-meta, progress').count(),0);
    assert.equal(await find('button').count(),1);
    if(!real){
      const cover='data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'quiz-media','renda-extra.webp')).toString('base64');
      assert.equal(await find('img.qm-art').getAttribute('src'),cover);
      assert.ok(await find('img.qm-art').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
    }
    const titleBox=await find('h3').boundingBox();
    const artBox=await find('.qm-art').boundingBox();
    const actionBox=await find('.q-next').boundingBox();
    assert.ok(titleBox.y+titleBox.height<artBox.y&&artBox.y+artBox.height<actionBox.y);
    assert.ok(actionBox.y+actionBox.height<=812);
  }
  const second=i=>i===0?q.questions[1]:q.branches[i-1];
  const choose=async (item,i)=>{
    assert.equal(await find('h3').textContent(),item.text);
    const opt=item.keys.indexOf(i+1);
    await find('.q-option').nth(opt).click();
    assert.equal(await find('.q-option[aria-pressed=true]').count(),1);
    await click('.q-next');
  };
  await click('.q-next');
  for(let i=0;i<q.profiles.length;i++){
    await player.setViewportSize({width:[390,320,430,375][i%4],height:812});
    await assertFit();
    if(!i)await screen(player,'Pergunta');
    await choose(q.questions[0],i);
    assert.equal(await find('h3').textContent(),second(i).text);
    if(!i){
      await find('.q-option').first().click();
      await click('.q-back');
      await choose(q.questions[0],1);
      assert.equal(await find('.q-next').isDisabled(),true);
      await click('.q-back');await choose(q.questions[0],0);
    }
    await assertFit();
    await choose(second(i),i);
    await choose(q.questions[2],i);
    assert.equal(await find('h3').textContent(),q.insights[i]);
    await click('.q-back');
    assert.equal(await find('.q-option[aria-pressed=true]').count(),1);
    await click('.q-next');await click('.q-next');
    for(const question of q.questions.slice(3))await choose(question,i);
    await assertFit();
    assert.equal(await find('h3').textContent(),q.profiles[i].name);
    if(!i)await screen(player,'Resultado');
    await click('summary');assert.equal(await find('.q-item').count(),q.questions.length);
    assert.equal(await find('.q-item strong').nth(1).textContent(),second(i).text);
    await click('.q-view-offer');
    await assertFit();
    assert.match(await find('.q-price').innerText(),new RegExp(q.offer.price.toFixed(2).replace('.',',')));
    if(q.applications){
      assert.equal(await find('.qm-usage strong').innerText(),q.profiles[i].name);
      assert.equal(await find('.qm-usage div').innerText(),q.applications[i]);
    }
    if(!i)await screen(player,'Oferta');
    if(!real){
      const checkout=new URL(await find('.qm-cta').getAttribute('href'));
      assert.equal(checkout.search,'?utm_source=fijo&utm_campaign=inverno');
    }else assert.equal(await find('a,form,iframe').count(),0);
    await click('.q-back');assert.equal(await find('h3').textContent(),q.profiles[i].name);
    await click('.qm-reset');
  }
  // Change direction after the first answer. The recommendation and its
  // use of the product must follow the final score, including ties.
  for(const votes of [q.questions.map((_,i)=>i===0?0:1),q.questions.map((_,i)=>i%2)]){
    const winner=votes.filter(v=>v===1).length>votes.length/2?1:0;
    for(let i=0;i<votes.length;i++){
      await choose(q.questions[i],votes[i]);
      if(i===2){
        assert.equal(await find('h3').textContent(),q.insights[votes[2]]);
        await click('.q-next');
      }
    }
    assert.equal(await find('h3').textContent(),q.profiles[winner].name);
    await click('.q-view-offer');
    if(q.applications)assert.equal(await find('.qm-usage div').innerText(),q.applications[winner]);
    await click('.q-back');await click('.qm-reset');
  }
  const events=await player.evaluate(()=>window.signalLog);
  if(real)assert.equal(events.length,0);
  else{
    assert.ok(events.length>0);
    assert.equal(events.length,new Set(events.map(e=>e.eventId)).size);
    assert.ok(events.every(e=>Object.keys(e).sort().join(',')==='eventId,name,step,variant'));
    const imageFile=name=>'data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'quiz-media',name+'.webp')).toString('base64');
    const supplied=imageFile('relacionamento'),fallback=imageFile('renda-extra');
    for(const hidden of [false,true]){
      const revision={...q,title:'Revisão · '+q.title,photos:[supplied],master:{...q.master,...(hidden?{cover:false}:{})}};
      const expected=hidden?null:supplied;
      const proof=await page.evaluate(async quiz=>{
        const player=document.createElement('section');
        window.OrbitaQuiz.play(player,quiz,'cover-preview');
        const renderedImage=player.querySelector('.qm-art')?.getAttribute('src')??null;
        const url=await new Promise(resolve=>window.OrbitaQuiz.save(quiz,(_,href)=>resolve(href)));
        try{
          return {renderedImage,source:await (await fetch(url)).text()};
        }finally{URL.revokeObjectURL(url)}
      },revision);
      assert.equal(proof.renderedImage,expected);
      assert.equal(proof.source.includes(supplied),!hidden);
      assert.equal(proof.source.includes(fallback),false);
      const demo=path.join(working,hidden?'sem-capa.html':'capa-do-agente.html');
      fs.writeFileSync(demo,proof.source);
      await player.goto(pathToFileURL(demo).href);
      assert.equal(await find('.q-title').innerText(),revision.title);
      assert.equal(await find('.qm-art').count(),hidden?0:1);
      if(!hidden)assert.equal(await find('.qm-art').getAttribute('src'),supplied);
      await click('.q-next');
      assert.equal(await find('.q-title').innerText(),q.questions[0].text);
    }
  }
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log(q.profiles.length+' ramos e perfis concluídos. Nenhum pedido externo.');
});
