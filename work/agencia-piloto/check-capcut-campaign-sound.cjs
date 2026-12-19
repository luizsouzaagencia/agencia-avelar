'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {run,probe}=require('./capcut-media-io.cjs');
const {parse}=require('./capcut-assets.cjs');
const {score,narration,silentCues}=require('./capcut-campaign-sound.cjs');
test('as legendas sem locução preservam frases inteiras e param antes do cartão de oferta',()=>{
  const lines=['Pinto a arca de azul ou de amarelo?','Escolha com seu filho.','Depois, procurem a ovelha no labirinto.','E tem dois bônus.','Pequenos Semeadores.','Saiba mais.'];
  const result=silentCues(lines.join(' '),12);
  assert.deepEqual(result.map(c=>c.text),lines);
  assert.ok(result.every((c,i)=>c.endUs-c.startUs>=900000&&(!i||c.startUs>result[i-1].endUs)));
  assert.ok(result.at(-1).endUs<12e6);
  const long='A cada nova página, procure a ovelha no labirinto e pinte a arca com a sua família.';
  assert.equal(silentCues(long,8).map(c=>c.text).join(' '),long);
});
const ffmpeg=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
const audioTest=fs.existsSync(ffmpeg)?test:test.skip;
const folder=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-musica-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
};
function verify(dir,filename,seconds,channels){
  const buf=fs.readFileSync(path.join(dir,filename));
  assert.equal(buf.toString('ascii',0,4),'RIFF');
  assert.equal(buf.readUInt32LE(24),48000);
  assert.equal(buf.readUInt16LE(22),channels);
  assert.equal(buf.readUInt16LE(34),16);
  assert.equal(buf.length,44+Math.round(seconds*48000)*channels*2);
  assert.equal(buf.readUInt32LE(40),buf.length-44);
  assert.equal(fs.statSync(path.join(dir,filename)).nlink,1);
  return buf.subarray(44);
}

test('Trilha · 10–60 s, estéreo, pico controlado, encerramento e duração exatos',async t=>{
  for(const [seconds,style] of [[10,'suave'],[12.625,'infantil'],[60,'dinâmico']]){
    const dir=folder(t);
    const result=await score({dir,seconds,style});
    assert.equal(result.seconds,seconds);
    const bytes=verify(dir,'Musica.wav',seconds,2);
    let peak=0,stereo=false;
    for(let j=0;j<bytes.length;j+=4){
      const a=bytes.readInt16LE(j),b=bytes.readInt16LE(j+2);
      peak=Math.max(peak,Math.abs(a),Math.abs(b));
      stereo||=a!==b;
    }
    assert.ok(peak>21000&&peak<22000&&stereo);
    assert.equal(bytes.readUInt32LE(bytes.length-4),0);
  }
});
test('Trilha · rejeita parâmetros inválidos e interrompe síntese sem artefatos',async t=>{
  const dir=folder(t);
  for(const seconds of [9.999,60.01,Infinity,NaN,'15'])
    await assert.rejects(score({dir,seconds}),{status:422});
  const control=new AbortController();
  const work=score({dir,seconds:60,signal:control.signal});
  setTimeout(()=>control.abort(),20);
  await assert.rejects(work,{name:'AbortError'});
  assert.deepEqual(fs.readdirSync(dir),[]);
});
test('Voz · rejeita URLs, tempos sobrepostos e palavra ilegível sem tocar nos arquivos',async t=>{
  const dir=folder(t),word={text:'Livro',start:0,end:.7};
  for(const words of [[word],[word,word],[{...word,text:'X'.repeat(27)}],[]])
    await assert.rejects(narration({dir,track:{src:'https://example.invalid/audio',words}}),{status:422});
  assert.deepEqual(fs.readdirSync(dir),[]);
});
audioTest('Voz · relógio do áudio, pausa, corte, bloco, reabertura do WAV e proteção contra sobrescrita',async t=>{
  const dir=folder(t);
  const src=await run({dir},['-f','lavfi','-i','sine=frequency=440:duration=5','-f','mp3','pipe:1'],{binary:true});
  const words='Uma história em família Teatro de sombras Depois da escola'.split(' ').map((text,i)=>{
    const start=i*.36+(i>=4?.5:0);
    return {text,start,end:start+.32};
  });
  const track={src:'data:audio/mpeg;base64,'+src.toString('base64'),words,times:[0,words[7].start],cuts:[.7]};
  const {seconds,cues}=await narration({dir,track});
  assert.ok(seconds>=5&&seconds<5.1);
  assert.deepEqual(cues.map(c=>c.text),['Uma história','em família','Teatro de sombras','Depois da escola']);
  assert.equal(cues[2].startUs,1940000);
  verify(dir,'Voz.wav',seconds,1);
  assert.ok(Math.abs((await probe({dir},'Voz.wav','wav')).duration-seconds)<.0001);
  const srt=fs.readFileSync(path.join(dir,'Fala.srt'),'utf8');
  assert.deepEqual(parse(srt,'captions').map(c=>c.w),cues.map(c=>c.text));
  fs.unlinkSync(path.join(dir,'Voz.wav'));
  await assert.rejects(narration({dir,track}),{code:'EEXIST'});
  assert.deepEqual(fs.readdirSync(dir),['Fala.srt']);
  assert.equal(fs.readFileSync(path.join(dir,'Fala.srt'),'utf8'),srt);
  await assert.rejects(narration({dir,track:{src,words:[{text:'Fim.',start:4,end:5.8}]}}),{status:422});
});
