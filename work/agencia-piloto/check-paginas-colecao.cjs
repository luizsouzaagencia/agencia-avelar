'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {setTimeout:pause}=require('node:timers/promises');
const {createDesk}=require('./mesa.cjs');

async function exercise(t,{missingCover=false,reference=false,reject=false}={}){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-paginas-colecao-'));
  const owner=randomUUID(),chat=randomUUID(),id=randomUUID(),calls=[];
  const message='Refaça a página de vendas completa do kit digital Horta na Janela no modelo da referência PVC en la Práctica. Crie mockups profissionais, destaque os dois bônus e monte a oferta completa. Prévia privada, sem publicar. Preço de teste R$ 19,90, compra desativada.';
  const stages=['Copy','Design','UI/UX Pro Max','Página de vendas','Revisão'];
  const data=Array.from({length:6},(_,i)=>'data:image/webp;base64,'+Buffer.from([i]).toString('base64'));
  const art=data.at(-1);
  const files=data.slice(0,5).map((src,i)=>({name:'guia-'+(i+1)+'.webp',type:'image',src}));
  const guides=files.map((_,i)=>'<img src="orbita-anexo-'+(i+1)+'" alt="Guia de cultivo '+(i+1)+'">');
  if(reference)files.push({name:'REF-pvc.webp',type:'image',src:'data:image/webp;base64,AwQ='});
  const inputs=[...files.map(file=>file.src),art];
  const cover='<img src="orbita-mockup-1" alt="Kit Horta na Janela">';
  const marker='CONFERIR_MIOLO_HORTA_7843';
  const content='<p>Observe a luz da janela antes de escolher suas ervas.</p>';
  const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Horta na Janela</title>'+
    '<style>@keyframes passar{to{transform:translateX(-50%)}} #por-dentro{animation:passar 30s linear infinite}</style></head>'+
    '<body><main>'+cover+'<h1>Horta na Janela</h1><a href="#por-dentro">Ver os guias</a>'+
    '<section id="por-dentro"><h2>Por dentro do kit</h2>'+guides.join('')+'</section>'+
    content.repeat(120)+'<p>'+marker+'</p>'+content.repeat(120)+
    '<section id="bonus"><h2>Dois bônus</h2>'+guides[3]+guides[4]+'</section>'+
    '<section id="oferta">'+cover+'<h2>Kit completo</h2><p>R$ 19,90</p><button disabled>Comprar</button></section></main></body></html>';
  assert.ok(html.indexOf(marker)>6000);
  const draft=missingCover?html.replace('<section id="oferta">'+cover,'<section id="oferta">'):
    reference?html.replace(guides[0],'<img src="orbita-anexo-6" alt="Captura PVC">'):html;
  const repair=draft!==html;
  const desk=createDesk({
    directory,limitMs:3000,schedulerOptions:{intervalMs:0,meta:{}},searchStores:async()=>[],
    createBridge:()=>({
      status:async()=>({ready:true,models:[{id:'mock',efforts:['ultra']}]}),
      async run({prompt,images=[],generateImage,onEvent}){
        const correction=prompt.includes('Refaça apenas o HTML completo, incluindo #oferta.');
        const threadId=randomUUID(),stage=stages[calls.filter(call=>!call.correction).length];
        calls.push({prompt,images:images.slice(),generateImage,correction});
        onEvent({type:'thread',threadId});
        if(generateImage){
          onEvent({type:'image',dataUrl:art});
          return {threadId,text:'Mockup do conjunto Horta na Janela.',images:[art]};
        }
        if(correction)return {threadId,text:reject?draft:html};
        const text=stage==='Página de vendas'?draft:stage==='Revisão'?'Prévia revisada.':
          stage==='Copy'?'Cultive ervas na sua janela. Três guias e dois bônus por R$ 19,90.':
          'Use a arte de conjunto na abertura e na oferta. Apresente os cinco guias e destaque os dois bônus.';
        return {threadId,text};
      },
      close(){}
    })
  });
  t.after(async()=>{
    await desk.close();
    fs.rmSync(directory,{recursive:true,force:true});
  });
  let run=await desk.handle(owner,'send',{chat,id,agent:'Automático',message,files,model:'mock',effort:'ultra'});
  const deadline=Date.now()+4000;
  while(run.state==='running'&&Date.now()<deadline){
    await pause(2);
    run=await desk.handle(owner,'run',{id});
  }
  assert.equal(run.state,reject?'failed':'done',run.error);
  assert.deepEqual(run.tasks.map(task=>task.agent),['Mestre',...stages]);
  const regular=calls.filter(call=>!call.correction);
  assert.deepEqual(regular.map(call=>call.generateImage),reject?[false,true,false,false]:[false,true,false,false,false]);
  assert.equal(run.tasks[2].images.length,1);
  assert.equal(calls.filter(call=>call.correction).length,repair?1:0);
  if(repair){
    const correction=calls[4];
    assert.ok(correction.correction);
    assert.equal(correction.generateImage,false);
    assert.deepEqual(correction.images,regular[3].images);
    assert.ok(correction.prompt.includes(JSON.stringify(draft)));
    assert.match(correction.prompt,reference?/sem capturas de referência/:/Repita a imagem do conjunto/);
  }
  for(const [i,call] of regular.entries()){
    if(i<2)continue;
    assert.deepEqual(call.images,inputs,stages[i]+' deve receber todos os anexos e a arte de conjunto');
    assert.doesNotMatch(call.prompt,/data:image\/webp;base64,/);
  }
  const page=run.tasks[4];
  if(reject){
    assert.match(run.error,/página ficou incompleta/);
    assert.equal(page.state,'failed');
    assert.equal(run.tasks[5].state,'skipped');
    assert.deepEqual(page.images,run.tasks[2].images,'A referência não pode ser vinculada à página');
    return;
  }
  const review=regular[4].prompt;
  assert.ok(review.includes('<!doctype html>')&&review.includes(marker)&&review.includes('</html>'),
    'Revisão precisa receber a abertura, o miolo e o final do HTML');
  assert.equal(page.images.length,6);
  assert.doesNotMatch(page.text,/orbita-mockup-|orbita-anexo-|base64|Captura PVC/);
  const coverName='orbita-'+run.tasks[2].images[0].slice(0,8)+'.webp';
  const [opening,offer]=page.text.split('<section id="oferta">');
  assert.ok(opening.includes(coverName)&&offer.includes(coverName),'A abertura e a oferta reutilizam a mesma arte do Design');
  const saved=[];
  for(const image of page.images){
    const {src}=await desk.handle(owner,'image',{id:image});
    saved.push(src);
    const name='orbita-'+image.slice(0,8)+'.webp';
    assert.equal(page.text.split(name).length-1,[art,data[3],data[4]].includes(src)?2:1);
  }
  assert.deepEqual(new Set(saved),new Set(data));
}

test('Automático · Horta na Janela reúne cinco anexos e uma arte, com revisão integral',t=>exercise(t));
test('Automático · repara a oferta sem repetir o Design ou perder os anexos',t=>exercise(t,{missingCover:true}));
test('Automático · substitui a captura REF- por um guia autorizado antes da revisão',t=>exercise(t,{reference:true}));
test('Automático · rejeita a página se a correção insistir em usar uma captura REF-',t=>exercise(t,{reference:true,reject:true}));

test('Coleção · ajuste após a revisão só aceita CSS local e fichas já vinculadas',async()=>{
  const {polishCollection}=require('./mesa.cjs');
  const hero=randomUUID(),sheet=randomUUID(),ref='orbita-'+sheet.slice(0,8)+'.webp';
  const img='<img src="orbita-'+hero.slice(0,8)+'.webp">';
  const page={agent:'Página de vendas',collection:true,state:'done',images:[hero,sheet],text:'<html><head><style>.p{color:black}</style></head><body>'+img+'<img src="'+ref+'"><section id="oferta">'+img+'</section></body></html>'};
  const review={agent:'Revisão',collection:true,state:'done',text:'Sem defeitos visíveis.'};
  const run={message:'Crie uma coleção.',tasks:[page,review],model:'teste',effort:'ultra'};
  const edit={css:'.p > span{letter-spacing:normal}',camadas:[{classe:'detalhe',arquivo:ref}],resumo:'Recuperei a tabela.'};
  let calls=0;
  const options={run,asset:()=> 'data:image/webp;base64,AQ==',bridge:{run:async req=>{
    calls++;assert.equal(req.images.length,2);assert.equal(req.search,false);assert.equal(req.generateImage,false);
    return {model:req.model,effort:req.effort,text:JSON.stringify(edit)}
  }}};
  assert.equal(await polishCollection(options),undefined);assert.equal(calls,0);
  review.text='**Ajuste necessário:** manter a tabela original na oferta.';
  const result=await polishCollection(options);
  assert.ok(result.html.includes(edit.css));
  assert.equal(result.html.split('class="detalhe"').length,3);
  assert.equal(result.finish.layers,1);
  edit.camadas[0].arquivo='orbita-ffffffff.webp';
  assert.equal(await polishCollection(options),undefined);
  edit.camadas[0].arquivo=ref;
  for(const css of ['</style><script>alert(1)</script>', 'body{background:url(https://fora.test)}','@import "outra.css"']){
    edit.css=css;assert.equal(await polishCollection(options),undefined)
  }
});
