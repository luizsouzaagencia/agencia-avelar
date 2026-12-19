'use strict';
// Entirely offline: deterministic short clips generated using the same engine
// as the application. No user database or ad URL required.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {analyzeVideo}=require('./remodelador-video.cjs');
const {run}=require('./capcut-media-io.cjs');
const whisper=require('./capcut-transcribe.cjs');

async function fixture(t,{landscape=false,sound='',frames=80}={}){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-teste-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const size=landscape?'320x180':'180x320';
  const args=['-f','lavfi','-i','testsrc2=s='+size+':r=10:d='+(frames/10)];
  if(sound)args.push('-f','lavfi','-i',sound,'-t',String(frames/10),'-c:a','aac');
  await run({dir},[...args,'-c:v','libx264','amostra.mp4']);
  return {mime:'video/mp4',bytes:await fs.readFile(path.join(dir,'amostra.mp4')),filename:'../../nao-usar.mp4'};
}
test('Remodelador · rejeita URL, miniatura, vídeo corrompido e pedido cancelado',async()=>{
  for(const file of [null,{url:'https://example.org/test.mp4'},{mime:'image/jpeg',bytes:Buffer.alloc(1)},
    {mime:'video/mp4',bytes:Buffer.from('0000ftypsemvideo')}]){
    await assert.rejects(analyzeVideo({file}),{status:422});
  }
  const error=new Error('cancelado');
  await assert.rejects(analyzeVideo({signal:AbortSignal.abort(error)}),e=>e===error);
});
test('Remodelador · decodifica o original inteiro e organiza amostras do primeiro ao último quadro sem inventar fala',async t=>{
  const file=await fixture(t);
  const {images,evidence:e}=await analyzeVideo({file});
  assert.equal(e.duracao,8);
  assert.equal(e.totalQuadros,80);
  assert.equal(e.quadros.length,24);
  assert.equal(e.quadros[0],0);
  assert.equal(e.quadros.at(-1),7.9);
  assert.deepEqual(e.quadros,[...new Set(e.quadros)].sort((a,b)=>a-b));
  assert.deepEqual(e.pranchas.flatMap(s=>s.segundos),e.quadros);
  assert.deepEqual(e.pranchas.map(s=>s.imagem),[1,2,3,4]);
  assert.ok(e.pranchas.every(s=>s.colunas===3&&s.linhas===2));
  assert.equal(new Set(images).size,4);
  assert.ok(images.every(s=>s.startsWith('data:image/jpeg;base64,/9j/')));
  assert.equal(e.transcricao,null);
  assert.match(e.audio,/Sem faixa/);
  assert.doesNotMatch(JSON.stringify(e),/nao-usar|base64|https?:/);
});
test('Remodelador · cenas muito curtas preservam a sequência em uma prancha e áudio silencioso não aciona o reconhecimento',async t=>{
  const file=await fixture(t,{frames:5,landscape:true,sound:'anullsrc=r=16000:cl=mono'});
  t.mock.method(whisper,'available',()=>true);
  const transcribe=t.mock.method(whisper,'transcribe',()=>assert.fail('Não enviar silêncio ao Whisper.'));
  const {evidence,images}=await analyzeVideo({file});
  assert.equal(images.length,1);
  assert.deepEqual(evidence.quadros,[0,.1,.2,.3,.4]);
  assert.equal(evidence.transcricao,null);
  assert.match(evidence.audio,/Sem som/);
  assert.equal(transcribe.mock.callCount(),0);
});
test('Remodelador · mantém tempos da fala e limpa diretório privado ao terminar ou cancelar',async t=>{
  const file=await fixture(t,{frames:60,landscape:true,sound:'sine=frequency=440:duration=6'});
  const dirs=[];
  t.mock.method(whisper,'available',()=>true);
  t.mock.method(require('./ditado.cjs'),'available',()=>false);
  const abort=new AbortController();
  t.mock.method(whisper,'transcribe',async opts=>{
    dirs.push(opts.dir);
    assert.equal(opts.file,'anuncio.mp4');
    assert.equal(opts.language,'pt');
    if(process.platform==='win32')require('./windows-test-acl.cjs')(opts.dir);else assert.equal((await fs.stat(opts.dir)).mode&0o077,0);
    assert.deepEqual(await fs.readFile(path.join(opts.dir,opts.file)),file.bytes);
    if(dirs.length===2)abort.abort(new Error('Interrompido'));
    return [{w:'Introdução',t:.1},{w:'Fim',t:5}];
  });
  const {evidence}=await analyzeVideo({file});
  assert.equal(evidence.transcricao,'[0.10 s] Introdução\n[5.00 s] Fim');
  assert.ok(evidence.pranchas.every(p=>p.colunas===2&&p.linhas===3));
  await assert.rejects(analyzeVideo({file,signal:abort.signal}),/Interrompido/);
  assert.equal(dirs.length,2);
  assert.notEqual(dirs[0],dirs[1]);
  for(const dir of dirs)await assert.rejects(fs.stat(dir),{code:'ENOENT'});
});
