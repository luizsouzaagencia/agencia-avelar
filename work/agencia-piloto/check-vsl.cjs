'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vsl=require('./vsl.cjs');

const previous={mode:'perfil',title:'Linho',intro:'Escolha o seu estilo.',
  profiles:[{name:'Leve',description:'Use com shorts.'},{name:'Clássico',description:'Use com blazer.'}],
  questions:[{text:'Onde usar?',options:['Praia','Trabalho'],keys:[1,2]}]};
const scenes={opening:'Descubra sua peça.',paths:[['Na orla.','Aproveite o vento.'],['Na reunião.','Combine com sapatos.']],cta:'Ver opções'};
test('VSL · confere a quantidade de perfis do quiz, sem confundir perguntas e cenas',()=>{
  const spec=vsl.spec('Crie uma VSL de 1 pergunta e três perfis, com 2 cenas por perfil.');
  assert.equal(spec.count,1);
  assert.equal(spec.profileCount,3);
  assert.match(vsl.prompt(spec),/exatamente 3 perfis/);
  assert.throws(()=>vsl.validate({...previous,vsl:scenes},spec),{code:'QUIZ_INVALID',message:/3 perfis/});
  assert.equal(vsl.spec('Crie uma VSL com até três perfis.').profileCount,undefined);
});
test('VSL · a conversão usa somente os perfis e perguntas do quiz salvo',()=>{
  const original=structuredClone(previous);
  const spec=vsl.spec('Transforme esse quiz em uma VSL, com 3 perfis.',previous);
  assert.equal(spec.profileCount,2);
  const result=vsl.validate({questions:[],profiles:[],vsl:scenes},spec);
  assert.deepEqual(result.profiles,original.profiles);
  assert.deepEqual(result.questions,original.questions);
  assert.deepEqual(previous,original);
});
