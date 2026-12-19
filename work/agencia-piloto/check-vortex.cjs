'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {instructions,analyze,words:timedWords}=require('./vortex.cjs');
const input=data=>[{name:'palavras.json',text:JSON.stringify(data)}];
const source=[{w:'Uma',t:1,f:1.3},{w:'flor',t:1.62,f:2},{w:'azul',t:2.6,f:3},{w:'aqui',t:4.2,f:4.9}];

test('Vórtex · preserva margens de fala, abertura e cauda da gravação',()=>{
  const plan=analyze(input(source),{duration:7});
  assert.deepEqual(plan,{pace:'fast',wordCount:4,endOfSpeech:4.9,savedSeconds:1.42,remove:[{start:2.12,end:2.53},{start:3.12,end:4.13}],
    keep:[{start:0,end:2.12},{start:2.53,end:3.12},{start:4.13,end:7}]});
  assert.equal(analyze(input(source)).keep,null);
  assert.deepEqual(analyze(input(source.slice(0,2)),{duration:2}).keep,[{start:0,end:2}]);
});

test('Vórtex · tempos de Scribe, Whisper e Vórtex geram o mesmo plano',()=>{
  const words=source.map(({w:text,t:start,f:end})=>({type:'word',text,start,end}));
  const segments=words.map(({text:word,start,end})=>({words:[{word,start,end}]}));
  words.splice(1,0,{type:'spacing',text:' '});
  for(const data of [{words},{segments}]){
    assert.deepEqual(analyze(input(data)),analyze(input(source)));
    assert.deepEqual(timedWords(input(data)),source);
  }
  assert.deepEqual(timedWords(input([{w:'  Uma\n  flor ',t:0,f:.9,private:'x'}])),[{w:'Uma flor',t:0,f:.9}]);
  assert.equal(timedWords(input(source),{duration:2}),null);
});

test('Vórtex · a margem de cada fala permanece com tempos fracionários',()=>{
  const data=[{w:'uma',t:.0402,f:.2201},{w:'frase',t:.5889,f:.802}];
  const plan=analyze(input(data));
  assert.deepEqual(plan.remove,[{start:.341,end:.518}]);
  assert.ok(plan.remove[0].start-data[0].f>=.12);
  assert.ok(data[1].t-plan.remove[0].end>=.07);
});

test('Vórtex · não deduz pausas de transcrições ambíguas, truncadas ou fora da mídia',()=>{
  for(const f of [[],null,input([]),input({}),input([null]),input({segments:[{}]}),
    [{name:'a.json',text:'[{}'}],input([source[0],{w:'x',t:1.2,f:3}]),
    input([source[0],{w:'x',t:'2',f:3}]),input([{w:'x',t:-1,f:0}]),
    input({words:[{type:'audio_event',text:'Aplausos',start:0,end:4}]}),
    [...input(source),...input(source)]]){
    assert.equal(analyze(f),null);
    assert.equal(timedWords(f),null);
  }
  for(const duration of [0,4.5,'7',NaN,Infinity])assert.equal(analyze(input(source),{duration}),null);
});

test('Vórtex · regras editoriais variam por formato e preservam a privacidade dos anexos',()=>{
  const prompt=instructions('Edite minha aula no YouTube, tela e webcam',input(source));
  for(const item of ['Vórtex','última tentativa','0,32 s','120 ms','1,10×','webcam fixa','−14 LUFS','16:9','1.42 s','2.12','HyperFrames'])assert.ok(prompt.includes(item),item);
  assert.doesNotMatch(prompt,/flor|TikTok|Vinheta de canal/);
  assert.match(instructions('Monte uma vinheta'),/12 s/);
  assert.match(instructions('Edite para YouTube Shorts no iPhone com b-roll'),/9:16.*\n.*HDR.*\n.*licença/);
  assert.doesNotMatch(instructions('DadoPrivado',input([{w:'Segredo',t:0,f:1}])),/DadoPrivado|Segredo|\.env|npx|\.claude/i);
});

test('Vórtex · o ritmo Natural respeita as frases e usa o mesmo mapa no pedido e na prévia',()=>{
  const files=input([
    {w:'Barro?',t:.25,f:2.97},{w:'Esmalte.',t:4.05,f:6.85},
    {w:'Textura.',t:7.77,f:11.13},{w:'Mesa?',t:12.49,f:15.37}
  ]);
  const message='Remova as pausas. Use o ritmo natural.';
  const plan=analyze(files,{duration:16,message});
  assert.equal(plan.pace,'soft');
  assert.equal(plan.savedSeconds,2.1);
  assert.deepEqual(plan.remove,[{start:3.22,end:3.88},{start:7.1,end:7.6},{start:11.38,end:12.32}]);
  assert.deepEqual(plan.keep,[{start:0,end:3.22},{start:3.88,end:7.1},{start:7.6,end:11.38},{start:12.32,end:16}]);
  assert.deepEqual(plan.fast,analyze(files).remove);
  const prompt=instructions(message,files);
  assert.match(prompt,/editor — Natural.*3 pausa.*2\.1 s.*3\.22/);
  assert.doesNotMatch(prompt,/2\.79 s/);
  assert.equal(analyze(files).savedSeconds,2.79);
});

test('Vórtex · o ritmo Natural conserva pausas curtas e mede frações em milissegundos',()=>{
  const files=input([{w:'A',t:0,f:.2101},{w:'B.',t:.6609,f:.81},{w:'C',t:1.329,f:1.5},
                     {w:'D',t:1.95,f:2.17}]);
  const plan=analyze(files,{message:'Deixe os cortes mais naturais.'});
  assert.equal(plan.pace,'soft');
  assert.deepEqual(plan.remove,[{start:1.71,end:1.81}]);
  assert.equal(plan.savedSeconds,.1);
  assert.equal(plan.fast.length,3);
  for(const message of ['Em modo Natural','Ritmo suave','Preserve as pausas naturais','Ritmo ágil, depois mude para ritmo natural.']){
    assert.equal(analyze(files,{message}).pace,'soft',message);
  }
  for(const message of ['Mantenha a voz natural','Grave com luz natural','Ritmo mais ágil','Não use o ritmo natural','Sem ritmo natural','Ritmo natural, troque pelo ritmo ágil.']){
    assert.equal(analyze(files,{message}).pace,'fast',message);
  }
});
