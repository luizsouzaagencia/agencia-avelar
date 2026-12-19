'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
module.exports=async function verify({run,p,row,dir,write,errors}){
 const get=name=>run.tasks.find(t=>t.agent===name);
 const find=selector=>row.locator(selector).first();
 const download=async(button,file)=>{
   const [dl]=await Promise.all([p.waitForEvent('download'),button.click()]);
   const target=path.join(dir,file||'Banner'+path.extname(dl.suggestedFilename()));
   await dl.saveAs(target);
   console.log(path.basename(target),fs.statSync(target).size,'bytes');
   return fs.readFileSync(target);
 };
 const image=find('figure img');
 await image.scrollIntoViewIfNeeded();await image.evaluate(i=>i.decode());
 const banner=await download(find('button[data-act=download]'));
 const src=await image.getAttribute('src');
 assert.ok(Buffer.from(src.split(',')[1],'base64').equals(banner));
 console.log('Dimensões',await image.evaluate(i=>[i.naturalWidth,i.naturalHeight]));
 const answer=agent=>row.locator('.m-answer').filter({has:p.getByRole('heading',{name:agent,exact:true,level:4})}).first();
 const snapshot=async(name,element)=>{
   await element.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await element.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
 };
 await snapshot('Painel',answer('Design'));
 await snapshot('Encaminhamento',find('summary'));
 for(const name of ['Marca','Copy','Otimizador','Revisão']){
   const response=answer(name);
   assert.equal(await response.locator('.m-doc').count(),1);
   const raw=await download(response.locator('[data-act=export]'),name+'.md');
   assert.equal(raw.toString('utf8'),get(name).text);
 }
 for(const name of ['Quiz','VSL','Funil']){
   const response=answer(name);
   await response.locator('section button').first().waitFor();
   const html=await download(response.locator('[data-act=quiz-save]'),name+'.html');
   assert.match(html.toString('utf8',0,512),/<!doctype html>/i);
   assert.equal(html.includes('data-test-secret'),false);
 }
 const quiz=get('Quiz').quiz,vsl=get('VSL').quiz,funil=get('Funil').funnel;
 assert.deepEqual(quiz.profiles,vsl.profiles);
 assert.deepEqual(quiz.questions,vsl.questions);
 assert.equal(quiz.questions.length,4);assert.equal(quiz.profiles.length,3);
 assert.equal(vsl.vsl.paths.length,3);
 assert.equal(vsl.vsl.checkout,null);
 assert.equal(funil.steps.length,5);assert.equal(funil.economics.price,249);
 const photo=find('.v-photo');
 await photo.scrollIntoViewIfNeeded();await photo.evaluate(el=>el.decode());
 assert.equal(await photo.getAttribute('src')===src,true);
 await snapshot('Apresentacao',answer('VSL'));
 const cal=get('Social Media').calendar;
 assert.equal(cal.posts.length,21);assert.ok(!cal.recurring);
 assert.deepEqual(cal.channels,['instagram','facebook']);
 await find('button[data-act=calendar]').click();
 await p.locator('.ag-post:visible').first().waitFor();
 const captions=new Set(),titles=new Set();
 for(let day=1;day<=7;day++){
   const list=p.locator('.ag-post:visible');
   assert.equal(await list.count(),3);
   for(let j=0;j<3;j++){
     const post=cal.posts[3*(day-1)+j],item=list.nth(j);
     assert.equal(post.day,day);assert.equal(post.time,['09:00','14:00','19:00'][j]);
     assert.equal(await item.locator('time').innerText(),post.time);
     assert.equal(await item.locator('summary strong').textContent(),post.title);
     titles.add(post.title);
     for(const channel of cal.channels){
       const text=await item.locator('textarea[name='+channel+']').inputValue();
       assert.equal(text,post.channels[channel]);captions.add(text.trim().toLowerCase());
     }
   }
   if(day!==7)await p.locator('[data-act=ag-next]').click();
 }
 await download(p.locator('[data-act=ag-csv]'),'Calendario.csv');
 console.log('Pautas',titles.size,'legendas',captions.size);
 assert.equal(captions.size,42);assert.equal(titles.size,21);
 await p.reload();
 await p.locator('#mesa-codex .m-link .ready').first().waitFor({state:'attached'});
 if(!await p.locator('#view-chat').isVisible())await require('./check-navigation.cjs').navigate(p,'chat');
 await find('button[data-act=calendar]').waitFor();
 assert.equal(await p.locator('.m-log article').count(),1);
 assert.equal(await row.locator('.m-answer').count(),run.tasks.length-1);
 assert.equal(await row.locator('[data-quiz]').count(),3);
 await image.scrollIntoViewIfNeeded();await image.evaluate(i=>i.decode());
 assert.equal(await image.getAttribute('src')===src,true);
 await photo.scrollIntoViewIfNeeded();await photo.evaluate(i=>i.decode());
 assert.equal(await photo.getAttribute('src')===src,true);
 await p.setViewportSize({width:390,height:844});
 await find('summary').scrollIntoViewIfNeeded();
 console.log('Largura celular',await row.evaluate(e=>[document.documentElement.scrollWidth,e.clientWidth,e.scrollWidth,e.querySelector('summary').clientWidth,e.querySelector('summary').scrollWidth]));
 await snapshot('Rota-celular',find('summary'));
 await p.setViewportSize({width:1460,height:1150});
 await find('button[data-act=calendar]').click();
 await p.locator('.ag-post:visible').first().waitFor();
 assert.equal(await p.locator('.ag-post textarea[name=facebook]').last().inputValue(),cal.posts.at(-1).channels.facebook);
 assert.deepEqual(errors,[]);
 console.log('Recarga e integridade OK');
};
