'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {render,analyze}=require('./capcut-media.cjs');
const {digest}=require('./capcut-assets.cjs');
const {prepare:prepareTracks}=require('./capcut-tracks.cjs');
const {timeline,retime,prepare}=require('./capcut-timeline.cjs');
const whisper=require('./capcut-transcribe.cjs');
const {run,input,probe}=require('./capcut-media-io.cjs');
const fixture=path.resolve(__dirname,'../upgrade-video/eleven');
async function verifyClips(dir,edit,expected){
  const ctx={dir},files=Object.keys(edit.files).filter(k=>/^clipe[0-9]{2}$/.test(k));
  assert.equal(files.length,expected.length,JSON.stringify(edit.quality.warnings));
  assert.equal(edit.quality.clips.frames,edit.timeline.frames);
  assert.equal(edit.quality.clips.streamCopy,true);
  const decoded=async file=>{
    const data=await run(ctx,[...input(file),'-map','0:V:0','-an','-f','framemd5','pipe:1'],{binary:true});
    return data.toString('utf8').split('\n').filter(line=>/^0,/.test(line)).map(line=>line.split(',').at(-1).trim());
  };
  // Comparar cada quadro decodificado comprova que a divisão no IDR não
  // mudou a imagem, pulou uma emenda ou introduziu dependências entre clipes.
  const clean=await decoded(edit.files.clean),joined=[];
  for(const [i,key] of files.entries()){
    const clip=await probe(ctx,edit.files[key]);
    assert(!clip.audio);
    assert.equal(clip.video.avg_frame_rate,'30/1');
    assert.equal(Number(clip.video.nb_frames),expected[i]);
    assert(Math.abs(Number(clip.video.duration)-expected[i]/30)<.0001);
    assert.equal(edit.timeline.clips[i].startFrame,joined.length);
    joined.push(...await decoded(edit.files[key]));
  }
  assert.equal(clean.length,edit.timeline.frames);
  assert.deepEqual(joined,clean);
  console.log('Clipes individuais idênticos à base sem texto',expected.join(' + '),'=',joined.length);
}
async function ceramics(dir){
  const words=JSON.parse(await fs.readFile(path.join(fixture,'palavras.json'),'utf8'));
  for(const src of ['ceramicas.mp4','malu.mp3']){
    await fs.copyFile(path.join(fixture,src),path.join(dir,src),fs.constants.COPYFILE_EXCL);
  }
  const analyzed=await analyze({dir,file:'ceramicas.mp4'});
  assert.equal(analyzed.sceneCount,4);assert(analyzed.palette.length);
  const args={dir,videos:['ceramicas.mp4'],words,format:'16:9',id:'prova-ceramica',preset:{name:'UGC Natural',pace:'soft'}};
  const edit=await render(args);
  assert.equal(edit.timeline.frames,417);
  assert.equal(edit.duration,13.9);
  assert.equal(edit.timeline.cuts.length,3);
  assert.equal(edit.timeline.words.length,33);
  await verifyClips(dir,edit,[97,96,113,111]);
  const caption=await fs.readFile(path.join(dir,edit.files.srt),'utf8');
  assert.equal(caption.trim(),(await fs.readFile(path.join(fixture,'integrado/26-voz.srt'),'utf8')).trim());
  assert.equal(edit.quality.verification.sections.length,4);
  assert(edit.quality.verification.sections.every(s=>s.audible&&s.correlation>.78));
  console.log('Cerâmica',edit.duration,edit.timeline.frames,edit.quality.verification.correlation,analyzed.sceneTimes,edit.quality.warnings);
  const original=JSON.parse(await fs.readFile(path.join(fixture,'tempo.json'),'utf8'));
  const track={src:'data:audio/mpeg;base64,'+(await fs.readFile(path.join(dir,'malu.mp3'))).toString('base64'),
    times:[0,original[10].start,original[18].start,original[25].start],words:original};
  const dubbed=await render({...args,id:'segunda-voz',voice:track});
  assert.equal(dubbed.timeline.captionSource,'voice');
  assert.deepEqual(dubbed.timeline.clips.map(c=>c.frames),[97,96,113,111]);
  assert.equal(dubbed.timeline.words.length,33);
  assert.equal(dubbed.timeline.voiceRegions.length,4);
  assert(dubbed.quality.verification.sections.every(s=>s.audible&&s.correlation>.78));
  console.log('Voz',dubbed.timeline.frames,dubbed.quality.verification.correlation,dubbed.quality.warnings);
}
async function main(){
  const clock=timeline(10,[{start:2,end:3},{start:6,end:7}]);
  assert.equal(clock.map(8000000),6000000);
  assert.deepEqual(retime([{startUs:1500000,endUs:3500000},{startUs:2100000,endUs:2800000}],clock),[{startUs:1500000,endUs:2500000}]);
  assert.throws(()=>timeline(1,[{start:.2,end:2}]));
  assert.equal(prepare({duration:10,words:[{w:'Uma frase',t:1.5,f:3.5}],cuts:[{start:2,end:3}]}).words[0].endUs,2500000);
  assert.equal(prepare({duration:290,words:Array.from({length:1000},(_,i)=>({w:'palavra',t:i/4,f:i/4+.2}))}).words.length,1000);
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-capcut-private-'));
  try{
    const context={dir};
    if(process.argv.includes('--ceramica'))await ceramics(dir);
    if(process.argv.includes('--only-ceramica'))return;
    for(const i of [0,1])await run(context,['-f','lavfi','-i','testsrc2=s=480x270:r=30:d=1.5','-f','lavfi',
      '-i','sine=frequency='+(300+400*i)+':duration=1.5','-vf',i?'hue=h=130':'hue=h=0','-c:v','libx264','-c:a','aac','c'+i+'.mp4']);
    await run(context,['-f','lavfi','-i','sine=frequency=160:duration=2.5','music.wav']);
    await run(context,['-f','lavfi','-i','sine=frequency=390:duration=1.6','voice.wav']);
    await run(context,['-f','lavfi','-i','testsrc2=s=240x480','-frames:v','1','foto.png']);
    const scope=await require('./capcut-media-io.cjs').context(dir);
    try{
      await whisper.prepareWav(scope,'c0.mp4');
      const wav=await fs.readFile(path.join(scope.dir,'transcrever.wav'));
      assert.equal(wav.readUInt32LE(24),16000);assert.equal(wav.readUInt16LE(22),1);
    }finally{await fs.rm(scope.dir,{recursive:true,force:true})}
    if(!whisper.available())await assert.rejects(whisper.transcribe({dir,file:'c0.mp4'}),{status:503});
    assert.deepEqual(whisper.wordsFromWhisper({transcription:[{text:' Oi',offsets:{from:100,to:200}},
      {text:'!',offsets:{from:200,to:210}}]},1),[{w:'Oi!',t:.1,f:.21}]);
    await fs.copyFile(path.join(dir,'music.wav'),path.join(dir,'false.mp4'));
    await assert.rejects(analyze({dir,file:'false.mp4'}),/extensão/);
    const args={dir,videos:['c0.mp4','c1.mp4'],music:'music.wav',hook:'Você percebeu?',cta:'Confira a coleção',
      words:[{w:'Primeira',t:.1,f:.7},{w:'Segunda',t:1.8,f:2.3}],cuts:[{start:.85,end:1.59}],
      preset:{captionStyle:'dynamic',animation:'lift',transition:'fade'}};
    await assert.rejects(render({...args,videos:['../c0.mp4']}),/Caminho/);
    await assert.rejects(render({...args,cuts:[{start:.1,end:.5}]}),/palavra/);
    await assert.rejects(render({...args,signal:AbortSignal.abort()}),{name:'AbortError'});
    await assert.rejects(render({...args,variantCount:2}),/Gancho sem espaço.*versões.*foto/);
    const result=await render({...args,format:'9:16',sfx:true});
    assert(result.files.sfx&&result.quality.effects.events===2);
    assert(result.quality.effects.peakDb< -20);
    assert(result.files.music&&result.files.original&&result.files.srt&&result.files.ass);
    assert.deepEqual(result.timeline.titleCues,[]);
    assert.equal(result.quality.status,'review');
    assert(result.quality.warnings.some(msg=>msg.includes('Gancho omitido')));
    assert(result.quality.warnings.some(msg=>msg.includes('CTA omitido')));
    assert.equal(result.timeline.cues.length,2);
    assert(result.quality.verification.correlation>.60);
    console.log('9:16',result.quality.verification.correlation,result.quality.warnings);
    const photo=await render({dir,videos:['foto.png'],format:'1:1',duration:2,preset:{motion:20},voice:'voice.wav',music:'music.wav',hook:'Em cena'});
    assert(photo.files.voice&&!photo.files.original&&!photo.files.srt&&!photo.files.ass);
    assert.deepEqual(photo.timeline.titleCues,[]);
    console.log('1:1',photo.quality.verification.correlation);
    const withIntro=await render({dir,videos:['c1.mp4'],format:'4:5',intro:'c0.mp4',captions:true,sfx:true,
      duration:3.1,hook:'Um detalhe novo',cta:'Confira a peça',voice:'voice.wav',
      words:[{w:'Original',t:0,f:.9}],voiceWords:[{w:'Nova fala',t:.2,f:1.45}]});
    const titles=await fs.readFile(path.join(dir,withIntro.files.ass),'utf8');
    assert.deepEqual(withIntro.timeline.titleCues,[]);
    assert.doesNotMatch(titles,/Dialogue: .*Title/);
    assert.match(titles,/Dialogue: 0,0:00:01[.]70,0:00:02[.]95,Sub,.*Nova fala/);
    assert.equal(withIntro.timeline.captionSource,'voice');
    assert.equal(withIntro.timeline.words[0].startUs,1700000);
    assert.match(await fs.readFile(path.join(dir,withIntro.files.srt),'utf8'),/00:00:01,700 --> 00:00:02,950\nNova fala/);
    assert.equal(withIntro.quality.effects.events,2);
    await verifyClips(dir,withIntro,[45,48]);
    assert.equal(withIntro.timeline.introUs,1500000);
    console.log('4:5',withIntro.timeline.frames);
    const film=await render({dir,videos:['foto.png'],format:'16:9',duration:5,words:[{w:'Na caneca, ela revela o verde do esmalte.',t:2.005,f:3.001}],
      cuts:[],hook:'Um detalhe novo',cta:'Confira a peça',variantCount:2,preset:{name:'Filme de marca',animation:'pop'}});
    const filmASS=await fs.readFile(path.join(dir,film.files.ass),'utf8');
    assert.deepEqual(film.timeline.titleCues,[
      {text:'Um detalhe novo',startUs:0,endUs:1900000},
      {text:'Confira a peça',startUs:3110000,endUs:5000000}
    ]);
    assert.match(filmASS,/Dialogue: 0,0:00:00[.]00,0:00:01[.]90,Title,.*Um detalhe novo/);
    assert.match(filmASS,/Dialogue: 0,0:00:02[.]01,0:00:03[.]00,Sub,.*Na caneca, ela revela o verde do esmalte[.]/);
    assert.match(filmASS,/Dialogue: 0,0:00:03[.]11,0:00:05[.]00,Title,.*Confira a peça/);
    assert.doesNotMatch(filmASS,/fscx|move\(/);
    assert.equal((await fs.readFile(path.join(dir,film.files.srt),'utf8')).trim(),'1\n00:00:02,005 --> 00:00:03,001\nNa caneca, ela revela o verde do esmalte.');
    const digests={};
    for(const [key,file] of Object.entries(film.files))digests[key]=await digest(path.join(dir,file));
    const {tracks}=await prepareTracks({dir,project:'Orbita-1234ADEF',row:{files:film.files,digests}});
    const subs=tracks.filter(t=>t.kind==='subtitle');
    assert.equal(subs.length,1);
    assert.deepEqual((await fs.readFile(subs[0].file,'utf8')).trim().split('\n\n'),[
      '1\n00:00:00,000 --> 00:00:01,900\nUm detalhe novo',
      '2\n00:00:02,005 --> 00:00:03,001\nNa caneca, ela revela o verde do esmalte.',
      '3\n00:00:03,110 --> 00:00:05,000\nConfira a peça'
    ]);
    console.log('Filme de marca · dois títulos e uma fala em intervalos separados');
    const horizontal=await render({dir,videos:['c1.mp4'],format:'16:9',fps:29.97,captions:false});
    assert(!horizontal.files.sfx&&!horizontal.quality.effects);
    assert(!horizontal.files.clipe01,'Não repetir a única base limpa.');
    assert.equal(horizontal.timeline.fps.den,1001);
    console.log('16:9',horizontal.timeline.frames);
    for(const [cuts,splitClips,warning] of [
      [[{start:.2,end:.45}],false,/desativada/],
      [Array.from({length:20},(_,i)=>({start:.07*i+.03,end:.07*i+.05})),true,/mais de 20/]
    ]){
      const main=await render({dir,videos:['c0.mp4'],format:'1:1',captions:false,cuts,splitClips});
      assert(main.files.video&&main.files.clean&&!main.files.clipe01);
      assert(main.quality.warnings.some(msg=>warning.test(msg)));
    }
    assert(!(await fs.readdir(dir)).some(s=>s.startsWith('.orbita-')));
    console.log('Teste de mídia concluído.');
  }finally{
    if(process.argv.includes('--keep'))console.log('Diretório privado',dir);
    else await fs.rm(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e,e.diagnostic||'');process.exitCode=1});
