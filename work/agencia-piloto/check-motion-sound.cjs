'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {sync,mux}=require('./motion-sound.cjs');
const {validate}=require('./hyperframes.cjs');
const source=validate({palette:'ink',format:'16:9',scenes:['Um','Dois','Três'].map(title=>({title,duration:2}))});
const track=(starts=[0,1.3,2.6],span=1)=>({
  times:starts,
  words:starts.map((t,i)=>({text:source.scenes[i].title,start:t,end:t+span}))
});
const code={code:'ORBITA_VOZ_DURACAO',status:422};
test('Narração · preserva o roteiro e mantém os 30 fps sem alterar a entrada',()=>{
  const original=structuredClone(source);
  const exact=sync(source,track());
  assert.deepEqual(source,original);
  assert.deepEqual(exact,source);
  assert.notEqual(exact.scenes,source.scenes);
  assert.equal(sync(source,track([0,2,4],1.98)).duration,6);
  const extra=sync(source,track([0,3.07,6.72],2.4));
  assert.deepEqual(extra.scenes.map(s=>s.start),[0,92/30,202/30]);
  assert.equal(extra.duration,Math.ceil(9.27*30)/30);
  assert.deepEqual(sync(extra,track([0,3.07,6.72],2.4)),extra);
  assert.deepEqual(extra.scenes.map(s=>s.layout),source.scenes.map(s=>s.layout));
  const revised=sync(source,track([0,2.8,4.25],1.3));
  assert.equal(revised.duration,6);
  assert.ok(revised.scenes[0].duration>=2.8);
});
test('Narração · rejeita texto longo, tempos ausentes, trocados ou sobrepostos',()=>{
  assert.throws(()=>sync(source,track([0,13,20])),code);
  assert.throws(()=>sync(source,track([0,12,24],7)),code);
  for(const value of [{},track([0,2]),track([0,0.5,1.7]),track([0,2,1]),track([0,NaN,3]),{...track(),times:[0,2,3]}])
    assert.throws(()=>sync(source,value),{status:422});
});

const bin=path.join(os.homedir(),'Library','Application Support','Orbita','Motion','bin');
function ff(...args){return execFileSync(path.join(bin,'ffmpeg'),['-nostdin','-v','error','-y',...args],{maxBuffer:4*1024*1024})}
test('Narração · MP3 em H264 real, ajuste de volume, silêncio e validação de saída',async t=>{
  if(!['ffmpeg','ffprobe'].every(s=>fs.existsSync(path.join(bin,s))))return t.skip('Requer os componentes locais de vídeo do Órbita.');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-check-mux-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'filme.mp4'),sound=path.join(dir,'voz.mp3'),out=path.join(dir,'falado.mp4');
  const spec={...source,width:320,height:180};
  ff('-f','lavfi','-i','testsrc2=size=320x180:rate=30','-t','6','-threads','2','-pix_fmt','yuv420p','-c:v','libx264',file);
  const video=fs.readFileSync(file);
  function voice(formula,seconds=3.8){
    ff('-f','lavfi','-i','aevalsrc='+formula+':s=44100','-t',String(seconds),'-c:a','libmp3lame','-b:a','128k',sound);
    return {...track(),src:'data:audio/mpeg;base64,'+fs.readFileSync(sound).toString('base64')};
  }
  for(const power of [0.03,0.96]){
    const speech=voice('if(lt(mod(t\\,1.3)\\,1)\\,'+power+'*sin(2*PI*440*t)\\,0)');
    const mp4=await mux(video,sync(spec,speech),speech);
    assert.ok(Buffer.isBuffer(mp4)&&mp4.length<24*1024*1024);
    fs.writeFileSync(out,mp4);
    const h264=name=>ff('-i',name,'-map','0:v','-c:v','copy','-f','h264','-');
    assert.deepEqual(h264(file),h264(out));
    const bytes=ff('-i',out,'-map','0:a','-f','f32le','-');
    const samples=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
    const peak=(start,end)=>samples.subarray(start*48000,end*48000).reduce((n,v)=>Math.max(n,Math.abs(v)),0);
    const max=peak(0,6);
    assert.ok(max>0.18&&max<0.4,max+' tras normalizar '+power);
    for(const start of [0,2,4]){
      assert.ok(peak(start+0.01,start+0.1)>0.16);
      assert.ok(peak(start+0.9,start+0.99)>0.16);
      assert.ok(peak(start+1.1,start+1.95)<0.005);
    }
    t.diagnostic('Amplitude original '+power+' · pico após AAC '+max.toFixed(3)+' · 3 frases em 6 segundos');
  }
  await mux(video,spec,voice('if(lt(t\\,3.47)\\,0.2*sin(2*PI*440*t)\\,0)',3.52));
  await assert.rejects(mux(video,spec,voice('0.2*sin(2*PI*440*t)',3.52)),{status:422});
  await assert.rejects(mux(video,spec,voice('0.2*sin(2*PI*440*t)',3.25)),{status:422});
  const missing=voice('0.2*sin(2*PI*440*t)',3.52);
  missing.words.push({text:'fim',start:3.6,end:3.61});
  await assert.rejects(mux(video,spec,missing),{status:422});
  await assert.rejects(mux(video,spec,voice('0')),{status:422});
  await assert.rejects(mux(video,spec,voice('0.2*sin(2*PI*440*t)',7)),code);
  await assert.rejects(mux(video,spec,{...track(),src:'https://example.org/som.mp3'}),{status:422});
  await assert.rejects(mux(video,spec,voice('0.2*sin(2*PI*440*t)'),AbortSignal.abort()),{name:'AbortError'});
  await assert.rejects(mux(video,{...spec,width:400},voice('0.1*sin(2*PI*440*t)')),{status:422});
});

test('Incidente 24 · 3,280 s decodificados, fim alinhado em 3,360 s e cauda da última fala íntegra',async t=>{
  if(!['ffmpeg','ffprobe'].every(s=>fs.existsSync(path.join(bin,s))))return t.skip('Requer o FFmpeg local.');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-voz-24-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const video=path.join(dir,'cena.mp4'),out=path.join(dir,'resultado.mp4'),mp3=path.join(dir,'teste.mp3');
  ff('-f','lavfi','-i','color=c=olive:size=320x180:rate=30','-t','9','-threads','2','-c:v','libx264',video);
  const file=fs.readFileSync(video);
  const spec=validate({palette:'ink',format:'16:9',scenes:['Da terra','Feito à mão','Para a sua mesa'].map(title=>({title,duration:3}))});
  Object.assign(spec,{width:320,height:180});
  const track=(data,last={text:'mesa',start:2.72,end:3.36})=>({
    times:[0,1,2.05],src:'data:audio/mpeg;base64,'+data.toString('base64'),
    words:[{text:'Da terra',start:0,end:.73},{text:'Feito à mão',start:1,end:1.92},{text:'Para a sua',start:2.05,end:2.71},last]
  });
  const decode=path=>ff('-i',path,'-map','0:a','-ar','48000','-ac','1','-f','f32le','-');
  const create=stop=>{
    ff('-f','lavfi','-i','sine=frequency=440:sample_rate=44100:duration=3.28',
      '-af','afade=t=out:st='+stop+':d=0.02','-c:a','libmp3lame','-b:a','128k',mp3);
    return fs.readFileSync(mp3);
  };
  const valid=create(3.18);
  assert.equal(decode(mp3).length/4/48000,3.28);
  const synthetic=track(valid);
  await mux(file,sync(spec,synthetic),synthetic);
  for(const test of [track(create(4)),track(create(2.65)),track(valid,{text:'mesa',start:3.29,end:3.36}),
    track(valid,{text:'mesa',start:2.72,end:3.37})]){
    await assert.rejects(mux(file,sync(spec,test),test),{status:422});
  }
  // Opcional no ambiente de desenvolvimento. O MP3 não vai para o pacote.
  const fixture=path.resolve(__dirname,'../upgrade-video/eleven/integrado/24-atelie-1.mp3');
  if(fs.existsSync(fixture)){
    assert.equal(decode(fixture).length/4/48000,3.28);
    // Marcas de teste posicionadas sobre as pausas medidas do MP3 existente.
    const real=track(fs.readFileSync(fixture));
    fs.writeFileSync(out,await mux(file,sync(spec,real),real));
    const pcm=decode(out),samples=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
    const peak=(start,end)=>samples.subarray(Math.round(start*48000),Math.round(end*48000))
      .reduce((v,s)=>Math.max(v,Math.abs(s)),0);
    assert.ok(peak(6.70,7.03)>.02,'Faltou áudio na região da última palavra.');
    assert.ok(peak(7.32,8.90)<.002,'O respiro final contém ruído.');
    t.diagnostic('MP3 privado do incidente 24 reutilizado localmente. Nenhuma síntese externa.');
  }
});
