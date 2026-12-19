'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {agents,plan,needsRouting,instructions,allowsVoice}=require('./mestre.cjs');
const names=(message,extra={})=>plan({message,agent:'Automático',...extra}).tasks.map(t=>t.agent);

test('Mestre · uma voz canônica, selecionável por nome ou pelo provedor',()=>{
  assert.equal(agents.filter(a=>a==='Voz').length,1);
  for(const agent of ['Voz','ElevenLabs','Eleven Labs','Voz (ElevenLabs)','Narrador']){
    assert.deepEqual(names('Este é o primeiro dia.',{agent}),['Voz']);
    assert.deepEqual(names(agent+', narre o texto.'),['Voz']);
  }
  assert.match(instructions({task:{agent:'Voz',command:'Teste'}}),/ElevenLabs/);
  assert.deepEqual(names('Narre este texto.',{agent:'Copy'}),['Copy']);
});

test('Mestre · narração paga somente pelo pedido de áudio, sem recriar o quiz',()=>{
  for(const message of [
    'Narre a VSL anterior.', 'Agora narra as três VSLs desse quiz.',
    'Gere o áudio do quiz com a voz do ElevenLabs.',
    'Faça uma locução natural para o vídeo de vendas.',
    'Coloque uma voz masculina nessa VSL.', 'Poderia narrar o texto abaixo?',
    'Transforme essa legenda em áudio.', 'Converta o roteiro da VSL em MP3.',
    'Faça uma leitura do texto.', 'Leia o roteiro em voz alta.', 'Preciso do áudio dessa VSL.',
    'Quero que adicione os áudios nas três VSLs.', 'Faz esse texto virar áudio.',
    'Mestre, leia em voz alta: “Sem voz nem som, a música parou.”',
    'Narre este texto: “Crie um banner e escreva uma legenda”.',
    'Use o ElevenLabs pra narrar o vídeo.',
  ]){
    const input={message,lastAgent:'VSL'};
    assert.equal(allowsVoice(message),true,message);
    assert.equal(needsRouting(input),false,message);
    assert.deepEqual(names(message,input),['Voz'],message);
    const [t]=plan(input).tasks;
    assert.equal(t.command,message);
    assert(!t.search&&!t.generateImage);
  }
});

test('Mestre · a VSL com voz é escrita antes da síntese, sem duplicar a chamada',()=>{
  for(const message of ['Monte uma VSL com narração', 'Crie uma VSL e gere a narração.',
    'Crie uma VSL para esse quiz usando a voz do ElevenLabs.', 'Sem publicar, crie uma VSL narrada.']){
    assert.deepEqual(names(message),['VSL'],message);
    assert.equal(allowsVoice(message),true,message);
  }
  assert.deepEqual(names('Monte um funil de quiz com uma VSL narrada para cada perfil.'),['Quiz','VSL','Funil']);
});

test('Mestre · preserva texto, orientações, identidade de marca e pedidos sem voz',()=>{
  for(const message of ['Crie uma VSL sem áudio.', 'Monte uma VSL, mas não use ElevenLabs.',
    'Não narre o texto.', 'Crie uma VSL e não gere a narração.',
    'Crie uma VSL e não coloque áudio.', 'Crie uma VSL. Por enquanto, só quero o texto.',
    'Escreva para mim só a narração do quiz.', 'Me diga como narrar uma VSL no ElevenLabs.',
    'Sem mandar nada ao ElevenLabs, faça uma VSL.', 'Crie o roteiro da VSL.',
    'Quero somente o roteiro da VSL.', 'Faça só o texto para a locução.',
    'Agora escreva uma narração para VSL.', 'Reescreva as falas da VSL.',
    'Quanto custa a voz do ElevenLabs?', 'Como gerar a voz para uma VSL?',
    'Pode me explicar como funciona a voz do ElevenLabs?', 'Mestre, me explique a narração.',
    'Gere a VSL sem usar o agente de voz.', 'Quero a VSL sem gastar créditos.',
  ]){
    assert.equal(allowsVoice(message),false,message);
    assert(!names(message,{lastAgent:'Voz'}).includes('Voz'),message);
  }
  assert.deepEqual(names('Defina o tom de voz da marca.'),['Marca']);
  assert.deepEqual(names('Escreva o texto para a narração.'),['Copy']);
  assert.deepEqual(names('Crie um banner com a frase “Narre uma VSL”.'),['Design']);
  assert(!names('A voz ficou estranha').includes('Voz'));
  assert(!names('A narração não funciona').includes('Voz'));
  assert(!names('Leia o texto e aguarde.').includes('Voz'));
  assert(!names('Pode continuar',{lastAgent:'Voz',routes:['Voz']}).includes('Voz'));
  assert.deepEqual(names('Preciso de ajuda com isto.',{routes:['ElevenLabs']}),['Mestre']);
});
