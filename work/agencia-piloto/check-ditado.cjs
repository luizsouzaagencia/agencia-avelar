'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {EventEmitter,once}=require('node:events');
const {PassThrough}=require('node:stream');
const {transcribe,available}=require('./ditado.cjs');

function tmp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'teste-ditado-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function sample(count=16000){
  const b=Buffer.alloc(count*2);
  for(let i=0;i<count;i++)b.writeInt16LE(Math.round(Math.sin(i*.08)*2700),i*2);
  return b.toString('base64');
}
function fake(t,{native=false}={}){
  const home=tmp(t),root=path.join(home,'Library','Application Support','Orbita','Motion');
  // Isolate both recognizers from any models or executables installed on this Mac.
  const lstat=fs.lstatSync;
  t.mock.method(fs,'lstatSync',(file,...rest)=>{
    if(file===path.join(__dirname,'voz-pt')){
      if(native)return {isFile:()=>true,mode:0o700,uid:0};
      throw Object.assign(Error(),{code:'ENOENT'});
    }
    return lstat(file,...rest);
  });
  t.mock.method(os,'homedir',()=>home);
  t.mock.method(os,'tmpdir',()=>home);
  fs.mkdirSync(path.join(root,'models'),{recursive:true});
  fs.mkdirSync(path.join(root,'bin'),{recursive:true});
  const cli=path.join(root,'bin','whisper-cli'),model=path.join(root,'models','ggml-small.bin');
  fs.writeFileSync(cli,'fake',{mode:0o700});
  fs.writeFileSync(model,'fake',{mode:0o600});
  const f={events:new EventEmitter(),result:'  Olá,\nÓrbita!  ',status:0,waiting:false,killed:0,cli,model};
  if(native){
    if(process.platform!=='darwin')t.mock.property(process,'platform','darwin');
    f.nativeText='Texto da fala';
    t.mock.method(cp,'execFile',(file,args,opts,callback)=>{
      assert.equal(file,path.join(__dirname,'voz-pt'));
      const stdin=new PassThrough(),chunks=[];
      stdin.on('data',chunk=>chunks.push(chunk));
      stdin.on('end',()=>{f.nativePCM=Buffer.concat(chunks);callback(null,f.nativeText)});
      return {stdin};
    });
  }
  t.mock.method(cp,'spawn',(file,args,opts)=>{
    f.file=file;f.args=args;f.opts=opts;
    f.child=Object.assign(new EventEmitter(),{
      stdout:new PassThrough(),stdin:new PassThrough(),kill(){
        f.killed++;setImmediate(()=>this.emit('close',null));
      }
    });
    const chunks=[];
    f.child.stdin.on('data',b=>chunks.push(b));
    f.child.stdin.on('end',()=>{
      f.bytes=Buffer.concat(chunks);
      f.events.emit('started');
      if(!f.waiting){
        f.child.stdout.end(f.result);
        setImmediate(()=>f.child.emit('close',f.status));
      }
    });
    return f.child;
  });
  return f;
}

test('Ditado • base64 canônico, tamanho de amostra, contêiner e limite de 180 segundos',async()=>{
  const wav=Buffer.alloc(16000);wav.write('RIFF');wav.write('WAVE',8);
  for(const audio of [null,7,'','+===','A!=*','AAB=',sample().slice(1),Buffer.alloc(15001).toString('base64'),wav.toString('base64')])
    await assert.rejects(transcribe({audio}),{status:400});
  await assert.rejects(transcribe({audio:'A'.repeat(7680004)}),{status:413});
  await assert.rejects(transcribe({audio:sample(3999)}),{status:422});
});

test('Ditado • silêncio, offset e estalo não iniciam o Whisper',async t=>{
  t.mock.method(cp,'spawn',()=>assert.fail('Não há fala para transcrever'));
  const b=Buffer.alloc(32000);
  for(const n of [0,255]){
    b.fill(n);b.writeInt16LE(32766,410);
    await assert.rejects(transcribe({audio:b.toString('base64')}),{status:422,message:/fala/});
  }
  assert.equal(cp.spawn.mock.callCount(),0);
});

test('Ditado • cabeçalho WAV correto em stdin, texto limpo, ambiente restrito e descarte',async t=>{
  const f=fake(t),audio=sample();
  assert.equal(available(),true);
  assert.equal(await transcribe({audio}),'Olá, Órbita!');
  assert.equal(f.file,f.cli);assert.ok(f.args.includes(f.model));
  assert.equal(f.args[f.args.indexOf('-l')+1],'pt');
  assert.equal(f.args[f.args.indexOf('-f')+1],'-');
  assert.equal(f.opts.shell,false);assert.equal(f.opts.stdio[2],'ignore');
  assert.deepEqual(f.opts.env,{TMPDIR:f.opts.cwd});
  assert.equal(fs.existsSync(f.opts.cwd),false);
  assert.equal(f.bytes.toString('ascii',0,4),'RIFF');
  assert.equal(f.bytes.toString('ascii',8,12),'WAVE');
  assert.equal(f.bytes.readUInt32LE(24),16000);
  assert.equal(f.bytes.readUInt16LE(22),1);
  assert.equal(f.bytes.readUInt16LE(34),16);
  assert.equal(f.bytes.readUInt32LE(40),32000);
  assert.deepEqual(f.bytes.subarray(44),Buffer.from(audio,'base64'));
});

test('Ditado • pausas antes e depois da fala não mudam as amostras que chegam ao reconhecedor do Mac',async t=>{
  const f=fake(t,{native:true});
  const speech=Buffer.from(sample(8000),'base64');
  speech.writeInt16LE(-50,0);speech.writeInt16LE(50,speech.length-2);
  const silence=ms=>Buffer.alloc(ms*32); // 16 kHz PCM16
  const expected=Buffer.concat([silence(200),speech,silence(200)]);
  // Retain the faint phonemes on both sides of the first and last strong samples.
  expected.writeInt16LE(49,6400-2);
  expected.writeInt16LE(-49,6400+speech.length);
  for(const delay of [10,70,130,190,250,310,370,430,490,750]){
    const input=Buffer.concat([silence(delay),speech,silence(800-delay)]);
    input.writeInt16LE(49,delay*32-2);
    input.writeInt16LE(-49,delay*32+speech.length);
    assert.equal(await transcribe({audio:input.toString('base64')}),f.nativeText);
    assert.ok(expected.equals(f.nativePCM),'O início variou com uma pausa de '+delay+' ms.');
  }
  assert.equal(cp.spawn.mock.callCount(),0);
});

test('Ditado • preserva uma fala de 28 segundos e o PCM original no fallback para Whisper',async t=>{
  const f=fake(t,{native:true});
  const full=sample(28*16000);
  assert.equal(await transcribe({audio:full}),f.nativeText);
  assert.ok(f.nativePCM.equals(Buffer.from(full,'base64')));
  f.nativeText='';
  const audio=sample();
  assert.equal(await transcribe({audio}),'Olá, Órbita!');
  assert.ok(f.nativePCM.length>32000);
  assert.ok(f.bytes.subarray(44).equals(Buffer.from(audio,'base64')));
});

test('Ditado • modelo ausente, falha do processo, resultado vazio e resposta excessiva',async t=>{
  const f=fake(t),audio=sample();
  f.status=1;
  await assert.rejects(transcribe({audio}),{status:502});
  assert.equal(fs.existsSync(f.opts.cwd),false);
  f.status=0;f.result='[Música]';
  await assert.rejects(transcribe({audio}),{status:422});
  f.result='x'.repeat(65537);
  await assert.rejects(transcribe({audio}),{status:502});
  fs.unlinkSync(f.model);assert.equal(available(),false);
  await assert.rejects(transcribe({audio}),{status:503});
});

test('Ditado • cancelamento mata a transcrição, descarta os dados e libera a vez do próximo pedido',async t=>{
  const f=fake(t),audio=sample();
  await assert.rejects(transcribe({audio,signal:AbortSignal.abort()}),{name:'AbortError'});
  f.waiting=true;
  const started=once(f.events,'started'),ctrl=new AbortController();
  const pending=transcribe({audio,signal:ctrl.signal});
  await started;
  await assert.rejects(transcribe({audio}),{status:429});
  ctrl.abort();
  await assert.rejects(pending,{name:'AbortError'});
  assert.equal(f.killed,1);
  assert.equal(fs.existsSync(f.opts.cwd),false);
  f.waiting=false;
  assert.equal(await transcribe({audio}),'Olá, Órbita!');
});

test('Ditado • transcrição real no Mac com voz sintetizada e sem microfone',{
  skip:process.env.ORBITA_TESTE_DITADO_REAL!=='1'
},async t=>{
  assert.equal(available(),true);
  const dir=tmp(t);
  cp.execFileSync('/usr/bin/say',['-v','Luciana','-o','fala.aiff',
    'Abra uma nova conversa no Órbita. Quero criar um anúncio para a minha loja.'],{cwd:dir});
  const ffmpeg=path.join(os.homedir(),'Library/Application Support/Orbita/Motion/bin/ffmpeg');
  const audio=cp.execFileSync(ffmpeg,['-v','error','-i','fala.aiff','-ar','16000','-ac','1','-f','s16le','-'],{cwd:dir}).toString('base64');
  assert.match(await transcribe({audio}),/nova conversa.*anúncio.*loja/iu);
});
