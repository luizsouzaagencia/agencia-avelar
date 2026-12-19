'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {sha}=require('./capcut-assets.cjs');
const {list}=require('./capcut-collection.cjs');

// Cabeçalhos sintéticos para o leitor síncrono. O cadastro e o renderizador
// usam ffprobe para identificar as mídias reais.
function fixture(t){
  const directory=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'orbita-acervo-'))),owner='titular-teste';
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const base=path.join(directory,'CAPCUT','ACERVO'),root=path.join(base,sha(owner).slice(0,20));
  const dir=path.join(root,'jardim'),manifest=path.join(dir,'manifest.json');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const files={};
  for(const [name,kind,header,duration] of [
    ['vaso.png','image','89504e470d0a1a0a',0],['plantio.mp4','video','0000002066747970',4],
    ['voz.mp3','voice','494433',1],['trilha.wav','music','524946460000001057415645',5]]){
    const bytes=Buffer.concat([Buffer.from(header,'hex'),Buffer.alloc(128)]);
    fs.writeFileSync(path.join(dir,name),bytes);
    files[name]={size:bytes.length,sha256:sha(bytes),kind,duration};
  }
  const product={schema:1,ownerHash:sha(owner),id:'jardim',title:'Jardim',aliases:['Horta'],brief:'Aprenda a plantar.',
    price:'R$ 12,90',cta:'Ver o jardim',media:[
      {id:'capa',kind:'image',file:'vaso.png',label:'Vaso'},
      {id:'semente',kind:'video',file:'plantio.mp4',label:'Sementes',source:'https://example.org/credito',start:0,duration:1,zoom:1.15,x:.52,y:.01},
      {id:'agua',kind:'video',file:'plantio.mp4',label:'Rega',start:2,duration:2,style:'clean'}],
    script:'Meu\njardim.',voice:{file:'voz.mp3',voiceName:'Teste',model:'local',times:[0],
      words:[{text:'Meu',start:0,end:.22},{text:'jardim.',start:.3,end:1.06}]},
    music:{file:'trilha.wav'},files};
  function write(data=product){fs.writeFileSync(manifest,JSON.stringify(data))}
  write();
  return {directory,owner,dir,root,manifest,base,product,write,read:()=>list({directory,owner})};
}
test('Acervo local · listar não cria pastas e requer uma conta identificada',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-acervo-ausente-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  assert.deepEqual(list({directory,owner:'um'}),[]);
  assert.deepEqual(list({directory,owner:'  '}),[]);
  assert.deepEqual(list({directory,owner:null}),[]);
  assert.deepEqual(list(),[]);
  assert.deepEqual(fs.readdirSync(directory),[]);
});
test('Acervo local · clipes da mesma fonte, crédito, áudio e campos privados',t=>{
  const f=fixture(t),[p]=f.read();
  assert.equal(p.id,'jardim');assert.equal(p.media.length,3);
  assert.equal(p.media[0].file,path.join(f.dir,'vaso.png'));
  assert.equal(p.media[1].file,p.media[2].file);
  assert.equal(p.media[1].source,'https://example.org/credito');
  assert.deepEqual(p.media.map(m=>m.style),['fit','cover','clean']);
  assert.deepEqual([p.media[1].zoom,p.media[1].x,p.media[1].y],[1.15,.52,.01]);
  assert.equal(p.voice.file,path.join(f.dir,'voz.mp3'));
  assert.equal(p.music.file,path.join(f.dir,'trilha.wav'));
  assert.equal(p.voice.words.length,2);
  assert(!p.ownerHash&&!p.files);
  delete f.product.voice;delete f.product.script;delete f.product.music;
  f.write();assert.equal(f.read().length,1);
});
test('Acervo local · separação por titular e isolamento de manifesto danificado',t=>{
  const f=fixture(t),other='segundo',otherRoot=path.join(f.base,sha(other).slice(0,20));
  fs.cpSync(f.root,otherRoot,{recursive:true});
  assert.deepEqual(list({directory:f.directory,owner:other}),[]);
  for(const id of ['repetido','incompleto']){
    fs.mkdirSync(path.join(f.root,id));fs.writeFileSync(path.join(f.root,id,'manifest.json'),id==='incompleto'?'{':JSON.stringify(f.product));
  }
  assert.deepEqual(f.read().map(p=>p.id),['jardim']);
});
test('Acervo local · rejeita atalhos nos diretórios, na ficha e nos materiais, inclusive links físicos',t=>{
  const f=fixture(t);
  for(const file of [path.join(f.dir,'vaso.png'),path.join(f.dir,'voz.mp3'),f.manifest,f.dir,f.root,f.base,path.dirname(f.base)]){
    fs.renameSync(file,file+'.original');
    fs.symlinkSync(file+'.original',file);
    assert.deepEqual(f.read(),[]);
    fs.unlinkSync(file);fs.renameSync(file+'.original',file);
  }
  assert.equal(f.read().length,1);
  fs.linkSync(path.join(f.dir,'plantio.mp4'),path.join(f.directory,'outro.mp4'));
  assert.deepEqual(f.read(),[]);
});
test('Acervo local · descarta caminhos arbitrários, IDs repetidos e trechos inválidos',t=>{
  const f=fixture(t);
  for(const invalid of [
    {file:'../vaso.png'},{file:'/tmp/vaso.png'},{file:'file:///tmp/vaso.png'},{file:'pasta/vaso.png'},
    {source:'file:///tmp/item'},{source:'https://example.org/video?a=1'},{kind:'audio'},{id:'capa'},
    {start:-1},{duration:0},{start:3,duration:2},{y:1.02},{zoom:0},{x:'0.5'},{style:'desconhecido'}
  ]){
    const p=structuredClone(f.product);Object.assign(p.media[1],invalid);
    f.write(p);assert.deepEqual(f.read(),[]);
  }
});
test('Acervo local · voz obrigatoriamente alinhada ao roteiro correspondente',t=>{
  const f=fixture(t);
  for(const change of [p=>p.script='Outro texto',p=>p.voice.words[1].start=.12,p=>p.voice.words[1].end=1.22,
    p=>p.voice.file='plantio.mp4',p=>p.voice.times=[-.12],p=>p.music.file='../../trilha.wav']){
    const p=structuredClone(f.product);change(p);f.write(p);assert.deepEqual(f.read(),[]);
  }
});
test('Acervo local · hash, assinatura de formato e ausência de arquivo invalidam o produto',t=>{
  const f=fixture(t),file=path.join(f.dir,'vaso.png'),buf=fs.readFileSync(file);
  buf[21]=1;fs.writeFileSync(file,buf);assert.deepEqual(f.read(),[]);
  buf.fill(0);fs.writeFileSync(file,buf);f.product.files['vaso.png'].sha256=sha(buf);f.write();assert.deepEqual(f.read(),[]);
  fs.unlinkSync(file);assert.deepEqual(f.read(),[]);
});
