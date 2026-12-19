'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const quiz=require('./quiz.cjs');
const msg='Crie um quiz de venda direta de calistenia com 4 perguntas e 2 perfis, R$ 55, com eventos';
const spec=quiz.spec(msg);
quiz.configure(spec,msg);
function source(){
  const ask=i=>({text:'Situação '+i+'?',options:['Agenda','Espaço'],keys:[1,2],objective:'Nota privada '+i});
  return {mode:'perfil',title:'Como começar?',intro:'Encontre uma ideia que cabe na sua rotina.',
    profiles:[{name:'Tempo',description:'Comece pela agenda.'},{name:'Espaço',description:'Escolha um lugar.'}],
    questions:[1,2,3,4].map(ask),branches:[ask(5)],insights:['Separe um momento.','Arrume o espaço.'],
    pitch:{name:'Guia de organização',copy:'Duas listas para planejar.'},applications:['Use a agenda semanal.','Confira a lista de materiais.']};
}
test('Etapas · notas do criador ficam fora do quiz e das orientações para o público',()=>{
  const data=source(),q=quiz.validate(data,spec);
  assert.deepEqual(quiz.objectives(data),{questions:[1,2,3,4].map(i=>'Nota privada '+i),branches:['Nota privada 5']});
  assert.doesNotMatch(JSON.stringify(q)+quiz.outline(q),/Nota privada|objective/);
  assert.deepEqual(q.applications,data.applications);
  assert.equal(q.master.events,false);
  for(const text of ['<b>HTML</b>','https://example.org','a'.repeat(161),null]){
    data.questions[0].objective=text;
    assert.equal(quiz.objectives(data).questions[0],'');
  }
});
test('Etapas · aplicações individuais sem preço paralelo e com cobertura de cada perfil',()=>{
  for(const phrases of [['Só um'],['Igual','igual'],['Apenas R$ 5','Outro'],['Use','<img src="a">']]){
    assert.throws(()=>quiz.validate({...source(),applications:phrases},spec),{code:'QUIZ_INVALID'});
  }
});
test('Etapas · evita projeções e alegações clínicas da referência',()=>{
  for(const text of ['Alcance sua meta de 70kg em até 28 dias','Ganhe 5 kg','Testosterona baixa','Produção hormonal reprimida','Seu tipo físico é ectomorfo']){
    assert.throws(()=>quiz.validate({...source(),intro:text},spec),{code:'QUIZ_INVALID'});
  }
});
test('Etapas · conteúdo antigo continua disponível e não produz ramificações em uma pergunta',()=>{
  const m='Crie um quiz de venda direta com apenas 1 pergunta e 2 perfis';
  const s=quiz.spec(m);quiz.configure(s,m);
  const obj=source();obj.questions.length=1;delete obj.applications;
  const q=quiz.validate(obj,s);
  assert.equal(q.questions.length,1);
  assert.ok(!q.applications&&!q.insights&&!q.branches);
});
