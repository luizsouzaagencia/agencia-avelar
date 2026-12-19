'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {wordsFromWhisper,safeCuts}=require('./capcut-transcribe.cjs');
const parse=rows=>wordsFromWhisper({transcription:rows.map(([text,from,to])=>({text,offsets:{from,to}}))},16);

test('Whisper · conserva o texto e o intervalo quando duas palavras compartilham o início',()=>{
  const words=parse([['',0,180],[' Na',3800,3800],[' caneca,',3800,4280],[' ela',4280,4540]]);
  assert.deepEqual(words,[{w:'Na',t:3.8,f:3.92},{w:'caneca,',t:3.92,f:4.28},{w:'ela',t:4.28,f:4.54}]);
  assert.equal(words.approximate,true);
  assert.equal(words.estimatedCount,2);
  assert.deepEqual(JSON.parse(JSON.stringify(words)),words);
});
test('Whisper · conserva pontuação e não transforma lacunas em palavras',()=>{
  assert.deepEqual(parse([['Oi',100,200],['!',200,210]]),[{w:'Oi!',t:.1,f:.21}]);
  for(const rows of [
    [['No',100,100]], [['No',100,100],['vaso',200,600]],
    [['No',100,100],['vaso',100,104]], [['No',100,300],['vaso',250,400]],
    [['No',0,100],['vaso',16000,16500]], [['No vaso',0,600]]
  ])assert.throws(()=>parse(rows),{status:422});
});
test('Whisper · cortes só no silêncio confirmado, com margem e ritmo escolhido',()=>{
  const words=parse([['barro?',2450,3240],[' Na',3800,3800],[' caneca,',3800,4280]]);
  const pause='lavfi.silence_start=2.96221\nlavfi.silence_end=3.98717\n';
  assert.deepEqual(safeCuts(words,16,'soft',pause),[{start:3.49,end:3.63}]);
  assert.deepEqual(safeCuts(words,16,'fast',pause),[{start:3.36,end:3.73}]);
  for(const m of ['', 'lavfi.silence_start=2.96221',pause.replace('3.98717','3.65'),pause.replace('2.96221','3.6')])
    assert.deepEqual(safeCuts(words,16,'soft',m),[]);
});
