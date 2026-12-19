'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {setTimeout:pause}=require('node:timers/promises');
const {createDesk}=require('./mesa.cjs');

const sales='Página de vendas';

// Run the real planner and its SQLite session store with a private, offline Codex stand-in.
function fixture(t){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-paginas-'));
  const owner=randomUUID(),chat=randomUUID(),calls=[];
  const images=['data:image/png;base64,AA==','data:image/jpeg;base64,AQ==','data:image/webp;base64,Ag=='];
  const open=()=>createDesk({
    directory,limitMs:3000,schedulerOptions:{intervalMs:0,meta:{}},searchStores:async()=>[],
    createBridge:()=>({
      status:async()=>({ready:true,models:[{id:'mock',efforts:['ultra']}]}),
      async run({prompt,threadId,search,generateImage,onEvent,images:attachments}){
        const session=threadId||randomUUID();
        calls.push({prompt,threadId,session,search,generateImage});
        onEvent({type:'thread',threadId:session});
        if(attachments?.length){
          assert.match(prompt,/src="orbita-anexo-1"/);
          assert.ok(!prompt.includes(attachments[0]));
          return {threadId:session,text:'<section id="autora"><img src="orbita-anexo-1" alt="Autora"></section>'};
        }
        if(generateImage){
          for(const dataUrl of images)onEvent({type:'image',dataUrl});
          const text='<html><body><h1>Uma história em família</h1>'+images.map((_,i)=>'<img src="orbita-mockup-'+(i+1)+'">').join('')+'<section id="oferta">O kit</section></body></html>';
          onEvent({type:'delta',text});
          return {threadId:session,text,images};
        }
        const text=prompt.includes('HTML completo com CSS responsivo')?'<html><body><section id="oferta">Organize suas despesas da semana.</section></body></html>':'Organize suas despesas da semana.';
        return {threadId:session,text};
      },
      close(){}
    })
  });
  let desk=open();
  t.after(async()=>{
    await desk.close();
    fs.rmSync(directory,{recursive:true,force:true});
  });
  async function restart(){
    await desk.close();
    desk=open();
  }
  async function send(message,agent='Automático',withArt=false,files=[]){
    const id=randomUUID(),before=calls.length;
    let run=await desk.handle(owner,'send',{chat,id,agent,message,files,model:'mock',effort:'ultra'});
    const deadline=Date.now()+4000;
    while(run.state==='running'&&Date.now()<deadline){
      await pause(2);
      run=await desk.handle(owner,'run',{id});
    }
    assert.equal(run.state,'done',run.error);
    const target=agent==='Automático'?sales:agent;
    assert.deepEqual(run.tasks.map(task=>task.agent),['Mestre',target]);
    assert.equal(calls.length,before+1,'Apenas uma chamada ao especialista por pedido');
    const call=calls.at(-1);
    assert.equal(call.search,false);
    assert.equal(call.generateImage,withArt);
    assert.ok(call.prompt.includes(message));
    return {...call,run};
  }
  return {send,restart,images,history:async()=>desk.handle(owner,'history',{chat}),image:id=>desk.handle(owner,'image',{id})};
}

test('Página de vendas · anexo da autora usa o retrato fornecido, sem gerar outra pessoa',async t=>{
  const {send,restart,images,image}=fixture(t);
  const original=await send('Crie a página de vendas de um curso de cerâmica.');
  await restart();
  const {run,threadId}=await send('Essa é a autora','Automático',false,[
    {name:'retrato.jpeg',type:'image',src:images[1]},{name:'referencia.png',type:'image',src:images[0]}
  ]);
  assert.equal(threadId,original.session);
  const task=run.tasks.at(-1);
  assert.equal(task.images.length,1);
  assert.ok(task.text.includes('src="orbita-'+task.images[0].slice(0,8)+'.jpeg"'));
  assert.doesNotMatch(task.text,/orbita-anexo|base64/);
  assert.equal((await image(task.images[0])).src,images[1]);
});

test('Página de vendas · o Automático mantém o guia ao editar após reiniciar a mesa',async t=>{
  const {send,restart}=fixture(t);
  const original=await send('Crie uma página de infoproduto para meu kit de planilhas. Sem quiz, VSL ou cadastro.');
  assert.match(original.prompt,/Minha Lúdica/);
  await restart();
  const edit=await send('Mude só o título e o botão.');
  assert.equal(edit.threadId,original.session);
  assert.match(edit.prompt,/Minha Lúdica/);
  for(const {prompt} of [original,edit]){
    assert.match(prompt,/imagem horizontal do conjunto, resumo curto das quantidades confirmadas e um único botão principal largo abaixo da imagem/);
    assert.match(prompt,/Não posicione CTA antes ou sobre a imagem/);
  }
});

test('Página de vendas · a escolha direta aplica o guia a um e-book sem citar o método',async t=>{
  const {send}=fixture(t);
  const direct=await send('Monte uma página para vender meu e-book de receitas em Portugal.',sales);
  assert.match(direct.prompt,/Minha Lúdica/);
});

test('Página de vendas · a Copy recebe o contexto da conversa em sessão própria sem herdar o guia',async t=>{
  const {send}=fixture(t);
  const original=await send('Crie uma página de vendas para minha planilha de gastos.');
  assert.match(original.prompt,/Minha Lúdica/);
  const copy=await send('Escreva uma legenda para divulgar essa planilha.','Copy');
  assert.equal(copy.threadId,undefined);
  assert.notEqual(copy.session,original.session);
  assert.match(copy.prompt,/planilha de gastos/);
  assert.doesNotMatch(copy.prompt,/Minha Lúdica/);
});

test('Automático · vários mockups continuam na página completa após o encaminhamento do Mestre',async t=>{
  const {send}=fixture(t);
  const {run,prompt}=await send('Crie uma página com vários mockups no modelo Moeda Forte.','Automático',true);
  assert.match(prompt,/HTML completo com CSS responsivo/);
  assert.match(prompt,/galeria de amostras distintas/);
  const task=run.tasks.at(-1);
  assert.equal(task.images.length,3);
  assert.match(task.text,/<section id="oferta">/);
  for(const id of task.images)assert.ok(task.text.includes('orbita-'+id.slice(0,8)));
  assert.doesNotMatch(task.text,/orbita-mockup-|Moeda Forte|metodomoedaforte/);
});

test('Página de vendas · o HTML referencia os três arquivos reais e continua visível junto às artes',async t=>{
  const {send,restart,history,images}=fixture(t);
  const {run}=await send('Crie a página de vendas do kit digital e gere um mockup do principal e um para cada um dos dois bônus.','Automático',true);
  const task=run.tasks.at(-1);
  assert.ok(!task.artOnly);
  assert.equal(task.images.length,3,'A devolução por evento e por resultado não duplica imagens.');
  assert.match(task.text,/Uma história em família/);
  assert.doesNotMatch(task.text,/orbita-mockup-|base64/);
  for(const [index,id] of task.images.entries()){
    const name='orbita-'+id.slice(0,8)+'.'+images[index].split(';')[0].split('/')[1];
    assert.ok(task.text.includes('src="'+name+'"'),name);
  }
  await restart();
  assert.deepEqual((await history()).runs[0].tasks.at(-1),task);
  await send('Mude só o título.');
});
