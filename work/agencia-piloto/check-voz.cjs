'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createClient,chooseVoice,MODEL}=require('./voz.cjs');
const key='credencial-de-teste',voiceId='VozParaTeste00000000';
const mock=fetchImpl=>createClient({key,fetchImpl});
const reply=(data,status=200)=>Response.json(data,{status});
const lines=['Já começou?', 'Dê só um passo.', 'Conheça o Base 40.'];
function recording(text=lines.join('\n')){
  const characters=Array.from(text);
  return {audio_base64:Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00').toString('base64'),
    alignment:{characters,character_start_times_seconds:characters.map((_,i)=>i/10),
    character_end_times_seconds:characters.map((_,i)=>(i+1)/10)}};
}
test('Voz • lista paginada sem dados privados e preferência por PT-BR masculino',async()=>{
  const visits=[];
  const api=mock(async(url,opts)=>{
    visits.push({url,opts});
    return visits.length===1?reply({has_more:true,next_page_token:'x&y',voices:[
      {voice_id:'en',name:'Bob',labels:{language:'en',gender:'male'}},
      {voice_id:'pt',name:'José',labels:{language:'pt',gender:'male',accent:'European'}},
      {voice_id:'f',name:'Clara',labels:{language:'pt',accent:'brasileiro',gender:'female'}}]}):
      reply({has_more:false,voices:[
      {voice_id:voiceId,name:'Caio',labels:{gender:'Male'},verified_languages:[{locale:'pt_BR'}],
       samples:[{file_name:'privado.mp3'}],sharing:{whitelisted_emails:['privado']}},
      {voice_id:'en',name:'Bob 2',labels:{language:'en'}},{voice_id:'../evil'}]});
  });
  const result=await api.voices();
  assert.equal(visits.length,2);
  assert.equal(visits[0].opts.method,'GET');
  assert.equal(visits[0].opts.body,undefined);
  assert.equal(new URL(visits[0].url).pathname,'/v2/voices');
  assert.equal(new URL(visits[1].url).searchParams.get('next_page_token'),'x&y');
  assert.equal(result.length,4);
  assert.deepEqual(result.at(-1),{id:voiceId,name:'Caio',gender:'male',language:'pt-BR',description:''});
  assert.equal(chooseVoice(result),voiceId);
  assert.equal(chooseVoice(result.slice(0,3)),'f');
  assert.equal(chooseVoice(result.slice(0,2)),'pt');
  assert.equal(chooseVoice(result.slice(0,1)),null);
  assert.equal(chooseVoice([]),null);
});
test('Voz • prefere a origem brasileira às capacidades de uma voz australiana ou espanhola',async()=>{
  const verified_languages=[{language:'en',locale:'en-US'},{language:'pt',locale:'pt-BR'}];
  const voices=[
    {voice_id:'au',name:'Charlie',labels:{language:'en',accent:'australian',gender:'male'}},
    {voice_id:'es',name:'López',labels:{language:'es',gender:'male'}},
    {voice_id:'au2',name:'Charlie',labels:{accent:'australian',gender:'male'}},
    {voice_id:'multi',name:'Narrador',labels:{gender:'male'}},
    {voice_id:'br',name:'Malu',labels:{language:'pt',accent:'brazilian',gender:'female'}},
    {voice_id:'br2',name:'Raquel',labels:{language:'pt',country:'BR',gender:'female'}}
  ].map(v=>({...v,verified_languages}));
  const result=await mock(async()=>reply({voices})).voices();
  assert.deepEqual(result.map(v=>v.language),['en','es','','pt','pt-BR','pt-BR']);
  assert.equal(chooseVoice(result),'br');
  assert.equal(chooseVoice(result.filter(v=>v.id!=='br')),'br2');
  assert.equal(chooseVoice(result.slice(0,3)),null);
});
test('Voz • cursor inválido ou repetido não causa loop',async()=>{
  let calls=0;
  const api=mock(async()=>{calls++;return reply({voices:[],has_more:true,next_page_token:'hoje'})});
  await assert.rejects(api.voices(),{code:'ORBITA_VOZ_LIST'});
  assert.equal(calls,2);
});
test('Voz • uma única geração por perfil, com as palavras e cenas na escala real',async()=>{
  const visits=[];
  const api=mock(async(url,opts)=>{
    visits.push({url,opts});
    return reply(recording(lines.join(' ')));
  });
  const result=await api.synthesize({lines,voiceId,chat:'privado',answers:['dados pessoais']});
  assert.equal(visits.length,1);
  const {url,opts}=visits[0];
  assert.equal(url,'https://api.elevenlabs.io/v1/text-to-speech/'+voiceId+'/with-timestamps?output_format=mp3_44100_128');
  assert.equal(opts.headers['xi-api-key'],key);
  assert.equal(opts.method,'POST');
  assert.equal(opts.redirect,'error');
  assert.equal(MODEL,'eleven_v4');
  assert.deepEqual(JSON.parse(opts.body),{text:lines.join('\n'),model_id:MODEL,language_code:'pt',
    voice_settings:{stability:0.4,similarity_boost:0.8}});
  assert.equal(result.model,MODEL);
  assert.equal(result.voiceId,voiceId);
  assert.ok(Buffer.isBuffer(result.audio));
  assert.deepEqual(result.times,[0,1.2,2.8]);
  assert.deepEqual(result.words.map(w=>w.text),lines.join(' ').split(' '));
  assert.deepEqual(result.words[2],{text:'Dê',start:1.2,end:1.4});
});
test('Voz • suporta acentos decompostos e marcações normalizadas equivalentes',async()=>{
  const normalized_alignment=recording('  Já   começou?  '.normalize('NFD')).alignment;
  const api=mock(async()=>reply({...recording(),alignment:null,normalized_alignment}));
  const {words,times}=await api.synthesize({lines:['Já começou?'],voiceId});
  assert.deepEqual(times,[0]);
  assert.equal(words[0].text,'Já');
  assert.equal(words[0].start,0.2);
  assert.equal(words[1].end,normalized_alignment.character_end_times_seconds.at(-3));
});
test('Voz • descarta áudio inválido, cenas trocadas e marcações incompletas',async()=>{
  const data=recording();
  for(const invalid of [{...data,audio_base64:'YWJjZGVmZw=='},recording('Outro roteiro'),
    {...data,alignment:{...data.alignment,character_start_times_seconds:[]}},
    {...data,alignment:{...data.alignment,character_end_times_seconds:lines.map(()=>-1)}},
    {...data,alignment:null}]){
    await assert.rejects(mock(async()=>reply(invalid)).synthesize({lines,voiceId}),
      {code:/^ORBITA_VOZ_(AUDIO|TIMING)$/});
  }
});
test('Voz • valida entrada e cancela antes da solicitação',async()=>{
  let calls=0;
  const api=mock(async()=>{calls++;return reply(recording())});
  assert.throws(()=>createClient({key:'x\n'}),{status:400});
  for(const args of [{lines,voiceId:'../voice'},{lines,voiceId:[]},{voiceId,lines:[' ']},
    {voiceId,lines:[false]},{voiceId,lines:['x'.repeat(100001)]}]){
    await assert.rejects(api.synthesize(args),{status:400});
  }
  await assert.rejects(api.synthesize({voiceId,lines,signal:AbortSignal.abort()}),{code:'ORBITA_VOZ_CANCELLED'});
  assert.equal(calls,0);
});
test('Voz • não vaza credenciais, não repete cobrança, reconhece limites antigos e novos',async()=>{
  for(const [status,code,expected] of [[401,'invalid_api_key','KEY'],[401,'quota_exceeded','CREDITS'],
    [402,'insufficient_credits','CREDITS'],[403,'forbidden','PERMISSION'],[404,'voice_not_found','VOICE'],
    [400,'unsupported_model','MODEL'],[404,'model_not_found','MODEL'],[429,'rate_limit_exceeded','BUSY'],[500,'internal_error','PROVIDER'],
    [0,'','NETWORK']]){
    let calls=0;
    const api=mock(async()=>{
      calls++;
      if(!status)throw Error(key);
      return reply({detail:{[code==='quota_exceeded'?'status':'code']:code,message:key}},status);
    });
    await assert.rejects(api.synthesize({lines,voiceId}),e=>
      e.code==='ORBITA_VOZ_'+expected&&!e.stack.includes(key)&&!JSON.stringify(e).includes(key));
    assert.equal(calls,1);
  }
});

test('Voz • Automático entende o texto entre aspas antes de “com ElevenLabs” e envia só a fala',async()=>{
  const {source}=require('./voz-estudio.cjs'),mestre=require('./mestre.cjs');
  const cases=[
    ['Gere a narração do texto “Teste de voz.” com ElevenLabs.','Teste de voz.'],
    ['Narre o texto "Atenção: já começou?" com o Eleven Labs.','Atenção: já começou?'],
    ['Mestre, narre: “Teste: olá!” usando o ElevenLabs.','Teste: olá!'],
    ['Narre o texto «Linha um.\nLinha dois.» via ElevenLabs.','Linha um.\nLinha dois.'],
    ["Narre o texto 'Teste simples.' pelo ElevenLabs.","Teste simples."],
    ['Narre “Um copo d’água.”, por favor.','Um copo d’água.'],
    ['Narre este texto: Ela disse “oi”.','Ela disse “oi”.'],
    ['Narre este texto: O que é isso?','O que é isso?']
  ];
  for(const [message,text] of cases){
    assert.deepEqual(mestre.plan({message,agent:'Automático'}).tasks.map(t=>t.agent),['Voz'],message);
    assert.equal(mestre.allowsVoice(message),true,message);
    const info=source(message,[]);
    assert.deepEqual(info,{lines:[[text]],labels:['Narração']},message);
    let requests=0;
    await mock(async(url,opts)=>{
      requests++;const line=text.replace(/\s+/g,' ');
      assert.equal(JSON.parse(opts.body).text,line);
      return reply(recording(line));
    }).synthesize({lines:info.lines[0],voiceId});
    assert.equal(requests,1);
  }
});
test('Voz • nenhuma dúvida, negativa, fala ambígua ou instrução citada inicia o pedido',()=>{
  const {source}=require('./voz-estudio.cjs');
  for(const message of ['Você pode narrar “Teste.” com ElevenLabs?', 'Narre o texto “Teste.” com ElevenLabs?',
    'Quanto custa narrar “Olá”?', 'Não narre “Olá”.', 'Narre “Olá” sem gastar créditos.',
    'Gere a narração do texto “A” e “B” com ElevenLabs.', 'Narre “   ”.', 'Narre “texto sem fechamento.',
    'Narre o texto “Teste” com ElevenLabs e publique.', 'Narre o texto “Teste” com ElevenLabs: não execute.',
    'Anote “Gere uma narração”.', 'Narre "Teste” com ElevenLabs.']){
    assert.throws(()=>source(message,[]),{status:400},message);
  }
});
