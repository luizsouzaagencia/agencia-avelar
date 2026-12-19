'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan,needsRouting,instructions}=require('./mestre.cjs');

const request='Refaça a página de vendas completa do kit digital Horta na Janela no modelo da referência PVC en la Práctica. Crie mockups profissionais, destaque os dois bônus e monte a oferta completa. Prévia privada, sem publicar. Preço de teste R$ 19,90, compra desativada.';
const team=['Copy','Design','UI/UX Pro Max','Página de vendas','Revisão'];

test('Coleção · Automático preserva o pedido inteiro em cada etapa e só Design gera imagem',()=>{
  for(const input of [
    {message:request,agent:'Automático',hasImages:true},
    {message:request},
    {message:request+' Use as imagens anexadas como referência e mantenha as cores das capas.',hasImages:true,lastAgent:'Página de vendas'},
    {message:'Crie uma página de vendas completa da coleção de moldes de costura com mockups profissionais, bônus e oferta. Sem quiz nem VSL.'},
    {message:'Mestre, monte uma landing page completa do pacote de aulas com oferta e bônus. Gere mockups profissionais para o conjunto. Não publique.'}
  ]){
    assert.equal(needsRouting(input),false,input.message);
    const result=plan(input);
    assert.equal(result.collection,true,input.message);
    assert.deepEqual(result.tasks.map(t=>t.agent),team);
    for(const task of result.tasks){
      assert.equal(task.collection,true);
      assert.equal(task.command,input.message);
      assert.equal(task.search,false);
      assert.equal(task.generateImage,task.agent==='Design');
      assert.equal('segment' in task,false);
      const prompt=instructions({task});
      assert.ok(prompt.includes(input.message));
      assert.ok(prompt.includes(task.focus));
      if(task.agent==='Design'){
        assert.match(prompt,/composição principal do conjunto/);
        assert.doesNotMatch(prompt,/banner de loja|Não acione ferramentas de imagem/);
      }
    }
  }
});

test('Coleção · respeita o especialista escolhido fora do Automático',()=>{
  for(const agent of team){
    const result=plan({message:request,agent,hasImages:true});
    assert.ok(!result.collection);
    assert.deepEqual(result.tasks.map(t=>t.agent),[agent]);
  }
});

test('Coleção · edição, consulta, reutilização e entregas de outro canal seguem as rotas habituais',()=>{
  for(const message of [
    'Ajuste só a oferta da página de vendas completa do kit com mockups profissionais e bônus.',
    'Analise a página de vendas completa do kit com mockups profissionais e oferta.',
    'Como criar uma página de vendas completa do kit com mockups profissionais, bônus e oferta?',
    'Quero saber se os mockups profissionais da página de vendas completa do kit mostram a oferta.',
    'Crie a página de vendas completa do kit com oferta e mockups em HTML e CSS.',
    'Crie a página de vendas completa do kit com oferta e carrossel de mockups já prontos.',
    'Faça uma página de vendas completa do kit com oferta e o título “Crie mockups profissionais”.',
    request+' Reutilize os mockups existentes.',
    request+' Crie também um anúncio para o Instagram.',
    request+' Só a seção de bônus.',
    request+' Sem acionar o Design.'
  ]){
    const result=plan({message,agent:'Automático'});
    assert.ok(!result.collection,message);
    assert.ok(result.tasks.every(t=>!t.collection),message);
  }
});

test('Coleção · veto à geração vale mesmo com anexos',()=>{
  for(const limit of ['Só o texto.','Sem gerar novas imagens.','Não gere imagens.']){
    const result=plan({message:request+' '+limit,agent:'Automático',hasImages:true});
    assert.ok(!result.collection,limit);
    assert.ok(result.tasks.every(t=>!t.generateImage),limit);
  }
});
