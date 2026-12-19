'use strict';

// node --test check-vortex-export.cjs
// Servidor descartável, conta do Mac isolada, vídeos e sinais gerados no teste.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const http=require('node:http');
const {setTimeout:delay}=require('node:timers/promises');
const {analyze}=require('./vortex.cjs');

const bin=path.join(os.homedir(),'Library','Application Support','Orbita','Motion','bin');
function ffmpeg(...args){
  return execFileSync(path.join(bin,'ffmpeg'),['-nostdin','-v','error',...args],{maxBuffer:4*1024*1024});
}
function metadata(file){
  return JSON.parse(execFileSync(path.join(bin,'ffprobe'),['-v','error','-of','json','-show_entries',
    'stream=duration,width,height,codec_name,sample_rate,channels,avg_frame_rate:format=duration:format_tags=title',file]));
}
async function until(fn){
  for(let n=0;n<200;n++){if(fn())return;await delay(15)}
  assert.fail('Tempo excedido ao esperar '+fn);
}

async function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-check-export-'));
  const socket=http.createServer().listen(0,'127.0.0.1');
  await once(socket,'listening');
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const env={...process.env,ORBITA_DATA_DIR:path.join(dir,'perfil'),TMPDIR:dir,ORBITA_PORT:String(port)};
  const child=spawn(process.execPath,['local-server.cjs'],{cwd:__dirname,env,stdio:['ignore','pipe','inherit']});
  t.after(async()=>{
    if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'close')}
    fs.rmSync(dir,{recursive:true,force:true});
  });
  await once(child.stdout,'data');
  // Synchronous fixture generation can outlast the server's keep-alive window.
  const post=(url,body,headers={})=>fetch(origin+url,{method:'POST',headers:{Origin:origin,Connection:'close',...headers},body,redirect:'error'});
  const ticket=execFileSync(process.execPath,['-e',"process.stdout.write(require('./device.cjs').ticket())"],{cwd:__dirname,env,encoding:'utf8'});
  const login=await post('/api/account/device',JSON.stringify({ticket}),{'Content-Type':'application/json'});
  const {account}=await login.json();
  assert.ok(account.device);
  const session={Cookie:login.headers.get('set-cookie').split(';')[0],'X-Orbita-Account':account.id};
  const endpoint='/api/vortex/export';
  const headers={...session,'Content-Type':'application/octet-stream','X-Orbita-Cuts':'[{"start":0.49,"end":0.93}]'};
  const render=(bytes,cuts,extra={})=>post(endpoint,bytes,{...headers,...(cuts?{'X-Orbita-Cuts':JSON.stringify(cuts)}:{}),...extra});
  const openRequest=(size)=>http.request(origin+endpoint,{agent:false,method:'POST',headers:{Origin:origin,...headers,'Content-Length':size}});
  const pending=()=>fs.readdirSync(dir).filter(s=>s.startsWith('orbita-vortex-render-'));
  return {dir,render,pending,post,openRequest,session};
}

test('Vórtex local · conta, origem, limite, cancelamento e limpeza',async t=>{
  const {dir,render,pending,post,openRequest,session}=await setup(t);
  const fake=Buffer.from('Não é um filme.','utf8');
  const guest=await post('/api/account/register',JSON.stringify({
    name:'Outra conta',email:'teste@example.org',password:'chave só de teste'
  }),{'Content-Type':'application/json'});
  assert.equal(guest.status,201);
  assert.equal((await render(fake,null,{
    Cookie:guest.headers.get('set-cookie').split(';')[0],
    'X-Orbita-Account':(await guest.json()).account.id
  })).status,403);
  for(const [extra,status] of [
    [{Cookie:''},401],[{'X-Orbita-Account':'outra'},401],[{Origin:'https://example.org'},403],
    [{'Content-Type':'application/json'},415],[{'Content-Encoding':'gzip'},415],
    [{'X-Orbita-Cuts':'{}'},400],[{'X-Orbita-Cuts':'not-json'},400]
  ]){
    const res=await render(fake,null,extra);
    assert.equal(res.status,status);
    assert.ok((await res.json()).error);
  }
  for(const invalid of [[],[{start:'0.5',end:1}],[{start:0,end:1}],[{start:1,end:0.2}],
      [{start:1,end:2},{start:1.5,end:3}],[{start:0.1,end:1,path:'/tmp/test'}],
      Array.from({length:121},(_,i)=>({start:i+0.1,end:i+0.2}))]){
    assert.equal((await render(fake,invalid)).status,400);
  }
  const large=openRequest(200*1024*1024+1);
  large.end('0');
  const [res]=await once(large,'response');
  assert.equal(res.statusCode,413);
  res.resume();
  assert.equal((await render(fake)).status,415);
  assert.equal((await render(Buffer.from('#EXTM3U\n#EXTINF:1\nclip.mp4'))).status,415);
  assert.deepEqual(pending(),[]);

  // Uma transferência incompleta mantém a trava. Ao fechar a aba ou encerrar
  // a sessão, os arquivos e a trava precisam desaparecer antes de outra edição.
  for(const action of ['fechar','sair']){
    const slow=openRequest(50000);
    slow.on('error',()=>{});
    slow.write(fake);
    await until(()=>pending().length===1);
    assert.equal(fs.statSync(path.join(dir,pending()[0])).mode&0o777,0o700);
    assert.equal((await render(fake)).status,429);
    if(action==='sair')assert.equal((await post('/api/account/logout','{}',{...session,'Content-Type':'application/json'})).status,200);
    else slow.destroy();
    await until(()=>pending().length===0);
    slow.destroy();
  }
  assert.equal((await render(fake)).status,401);
});

test('Vórtex local · exportação MP4, MOV e WebM com FFmpeg real',async t=>{
  if(!['ffmpeg','ffprobe'].every(f=>fs.existsSync(path.join(bin,f))))return t.skip('Requer os componentes locais de vídeo do Órbita.');
  const {dir,render,pending,openRequest}=await setup(t);
  async function edit(name,cuts){
    const src=path.join(dir,name);
    const res=await render(fs.readFileSync(src),cuts);
    if(res.status!==200)assert.fail(res.status+' '+await res.text());
    assert.equal(res.headers.get('content-type'),'video/mp4');
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.equal(res.headers.get('cross-origin-resource-policy'),'same-origin');
    const file=src+'-out.mp4';
    const bytes=Buffer.from(await res.arrayBuffer());
    assert.equal(bytes.length,+res.headers.get('content-length'));
    fs.writeFileSync(file,bytes);
    const info=metadata(file),[v,a]=info.streams;
    assert.equal(info.streams.length,2);
    assert.equal(v.codec_name,'h264');
    assert.equal(a.codec_name,'aac');
    assert.equal(a.sample_rate,'48000');
    assert.equal(info.format.tags?.title,undefined);
    const expected=+metadata(src).format.duration-cuts.reduce((n,c)=>n+c.end-c.start,0);
    const [num,den]=v.avg_frame_rate.split('/').map(Number),frame=den/num;
    for(const s of [v,a,info.format])assert.ok(Math.abs(+s.duration-expected)<frame+0.001,JSON.stringify(info));
    assert.ok(Math.abs(+v.duration-+a.duration)<frame+0.001);
    t.diagnostic(name+' · '+cuts.length+' cortes · alvo '+expected.toFixed(3)+' s · áudio '+a.duration+' s · imagem '+v.duration+' s');
    await until(()=>pending().length===0);
    return {file,v,a};
  }
  await t.test('12 sinais de fala e marcas visuais sincronizados após 11 cortes',async()=>{
    const input=path.join(dir,'vozes.mp4');
    ffmpeg('-f','lavfi','-i',"color=black:s=640x360:r=30,drawbox=c=white:t=fill:enable='lt(mod(t,1),0.37)'",
      '-f','lavfi','-i','aevalsrc=if(lt(mod(t\\,1)\\,0.37)\\,0.3*sin(2*PI*(370+floor(t)*100)*t)\\,0):s=48000',
      '-t','12','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-metadata','title=Privado',input);
    const words=Array.from({length:12},(_,i)=>({w:'fala'+i,t:i,f:i+.37}));
    const {remove}=analyze([{name:'falas.json',text:JSON.stringify(words)}],{duration:12});
    assert.equal(remove.length,11);
    const {file,v}=await edit('vozes.mp4',remove);
    assert.deepEqual([v.width,v.height],[640,360]);
    const samples=ffmpeg('-i',file,'-map','0:a','-f','f32le','-');
    const video=ffmpeg('-i',file,'-map','0:v','-vf','scale=2:2','-pix_fmt','gray','-f','rawvideo','-');
    const tones=[],frames=[];
    for(let pos=0;pos+480*4<=samples.length;pos+=480*4){
      let gain=0;
      for(let j=0;j<480;j++)gain+=Math.abs(samples.readFloatLE(pos+j*4));
      const time=pos/(4*48000);
      if(gain/480>0.045){
        if(tones.at(-1)?.end<time-0.005||!tones.length)tones.push({start:time});
        tones.at(-1).end=time+0.01;
      }
    }
    for(let n=0;n<video.length;n+=4)if(video[n]>128&&(n===0||video[n-4]<=128))frames.push(n/4/30);
    assert.equal(tones.length,12);
    assert.equal(frames.length,12);
    for(const [i,tone] of tones.entries()){
      assert.ok(Math.abs(tone.start-i*0.56)<0.011);
      assert.ok(Math.abs((tone.end-tone.start)-0.37)<0.011);
      assert.ok(Math.abs(frames[i]-tone.start)<1/30);
    }
    assert.equal((await render(fs.readFileSync(input),[{start:1,end:13}])).status,422);
    const silent=path.join(dir,'mudo.mp4');
    ffmpeg('-i',input,'-an','-c:v','copy',silent);
    assert.equal((await render(fs.readFileSync(silent),remove)).status,422);
    assert.deepEqual(pending(),[]);
  });
  await t.test('120 emendas sem deriva nem saltos de amplitude no áudio estéreo',async()=>{
    ffmpeg('-f','lavfi','-i','testsrc2=size=128x96:rate=24','-f','lavfi','-i',
      'aevalsrc=0.3*sin(2*PI*440*t)|0.3*sin(2*PI*550*t):s=44100','-t','121',
      '-threads','2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','pcm_s16le',path.join(dir,'longo.mov'));
    // Cancelar também após iniciar o FFmpeg e conferir se outra exportação
    // é possível logo em seguida, sem deixar imagens, áudio ou pasta órfã.
    const bytes=fs.readFileSync(path.join(dir,'longo.mov'));
    const job=openRequest(bytes.length);
    job.on('error',()=>{});
    job.end(bytes);
    await until(()=>pending().some(s=>fs.existsSync(path.join(dir,s,'vortex.mp4'))));
    job.destroy();
    await until(()=>pending().length===0);
    const cuts=Array.from({length:120},(_,i)=>({start:i+0.49,end:i+0.93}));
    const {file,a}=await edit('longo.mov',cuts);
    assert.equal(a.channels,2);
    const pcm=ffmpeg('-i',file,'-map','0:a:0','-af','pan=mono|c0=c0','-ar','12000','-f','f32le','-');
    const level=time=>{
      const offset=Math.round(time*12000);
      let gain=0;
      for(let n=offset-5;n<offset+5;n++)gain+=Math.abs(pcm.readFloatLE(n*4));
      return gain/10;
    };
    for(let i=0;i<cuts.length;i++){
      const join=0.49+0.56*i;
      assert.ok(level(join)<0.035);
      assert.ok(level(join-0.02)>0.09&&level(join+0.02)>0.09);
    }
  });
  await t.test('WebM vertical mantém resolução e cadência fracionária',async()=>{
    ffmpeg('-f','lavfi','-i','testsrc2=size=360x640:rate=30000/1001','-f','lavfi','-i','sine=frequency=550:sample_rate=48000',
      '-t','4','-threads','2','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','8','-c:a','libopus',path.join(dir,'vertical.webm'));
    const {v}=await edit('vertical.webm',Array.from({length:3},(_,i)=>({start:i+0.49,end:i+0.93})));
    assert.deepEqual([v.width,v.height,v.avg_frame_rate],[360,640,'30000/1001']);
  });
  await t.test('Recusa originais truncados, HDR ou com mais de 60 fps',async()=>{
    assert.equal((await render(Buffer.from('0000ftyp0000'))).status,422);
    for(const [name,rate,extra] of [['hdr',30,['-color_trc','smpte2084']],['rapido',120,[]]]){
      const file=path.join(dir,name+'.mp4');
      ffmpeg('-f','lavfi','-i','color=red:size=128x96:rate='+rate,'-f','lavfi','-i','sine=sample_rate=48000',
        '-t','2','-threads','2','-c:v','libx264','-c:a','aac',...extra,file);
      const res=await render(fs.readFileSync(file));
      assert.equal(res.status,422);
      assert.match((await res.json()).error,name==='hdr'?/HDR/:/60 quadros/);
    }
    assert.deepEqual(pending(),[]);
  });
});

test('Vórtex · substitui todo o som, mantém cada frase e confirma a voz na resposta',async t=>{
  if(!['ffmpeg','ffprobe'].every(f=>fs.existsSync(path.join(bin,f))))return t.skip('Requer os componentes locais de vídeo do Órbita.');
  const {exportVideo}=require('./vortex-export.cjs');
  const id=require('node:crypto').randomUUID();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-check-dub-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'original.mp4'),out=path.join(dir,'dublado.mp4'),mp3=path.join(dir,'voz.mp3');
  ffmpeg('-f','lavfi','-i','testsrc2=size=320x180:rate=30','-f','lavfi','-i','sine=frequency=200:sample_rate=48000',
    '-ac','2','-t','4','-threads','2','-pix_fmt','yuv420p','-c:v','libx264','-c:a','aac',input);
  ffmpeg('-f','lavfi','-i','aevalsrc=if(between(mod(t\\,1)\\,0.1\\,0.8)\\,0.2*sin(2*PI*800*t)\\,0):s=44100',
    '-t','3','-c:a','libmp3lame','-b:a','128k',mp3);
  const lines=['Primeira','Segunda','Terceira'];
  const words=lines.map((w,i)=>({w,t:0.2+i*1.2,f:0.9+i*1.2}));
  const track={times:[0,1.1,2.1],words:lines.map((text,i)=>({text,start:i+0.1,end:i+0.8})),
    src:'data:audio/mpeg;base64,'+fs.readFileSync(mp3).toString('base64')};
  const dub={id,track,words,lines};
  const submit=async(cuts,selected=dub)=>{
    const incoming=fs.createReadStream(input);
    incoming.headers={'content-type':'application/octet-stream','content-length':fs.statSync(input).size,
      'x-orbita-cuts':JSON.stringify(cuts),'x-orbita-dub':id};
    const outgoing=fs.createWriteStream(out);
    const closed=Promise.all([once(incoming,'close'),once(outgoing,'close')]);
    let confirmation;
    outgoing.writeHead=(status,headers)=>{assert.equal(status,200);confirmation=headers['X-Orbita-Dub']};
    try{
      await exportVideo(incoming,outgoing,new AbortController().signal,()=>{},selected);
      assert.equal(confirmation,id);
    }finally{incoming.destroy();outgoing.destroy();await closed}
  };
  const {remove}=analyze([{name:'fala.json',text:JSON.stringify(words)}]);
  assert.equal(remove.length,2);
  for(const cuts of [[],remove]){
    await submit(cuts);
    const pcm=ffmpeg('-i',out,'-map','0:a:0','-f','f32le','-');
    const info=metadata(out);
    assert.equal(info.streams.length,2);
    assert.equal(info.streams[1].channels,1);
    const duration=4-cuts.reduce((sum,c)=>sum+c.end-c.start,0);
    assert.ok(Math.abs(+info.format.duration-duration)<0.035);
    function tone(at,hz){
      const start=Math.round(at*48000);
      let x=0,y=0;
      for(let i=0;i<2400;i++){
        const sample=pcm.readFloatLE((start+i)*4),angle=2*Math.PI*hz*i/48000;
        x+=sample*Math.sin(angle);
        y+=sample*Math.cos(angle);
      }
      return Math.hypot(x,y)/1200;
    }
    for(const {t} of words){
      const start=t-cuts.filter(c=>c.end<=t).reduce((sum,c)=>sum+c.end-c.start,0);
      assert.ok(tone(start-0.09,800)<0.01);
      assert.ok(tone(start+0.01,800)>0.1);
      assert.ok(tone(start+0.62,800)>0.1);
      assert.ok(tone(start+0.01,200)<0.01);
    }
  }
  const short=words.map(({w,t})=>({w,t,f:t+0.12}));
  await assert.rejects(submit([],{...dub,words:short}),{code:'ORBITA_VOZ_DURACAO',status:422});
  await assert.rejects(submit([{start:0.5,end:0.7}]),/palavra/);
  await assert.rejects(submit([],{...dub,lines:['Outra','Segunda','Terceira']}),{status:422});
  await assert.rejects(submit([],{...dub,id:require('node:crypto').randomUUID()}),{status:422});
  await assert.rejects(submit([],null),{status:422});
});
