'use strict';
// Microfone, relógio, permissões e grafo Web Audio inteiramente em memória.
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const script=new vm.Script(fs.readFileSync(path.join(__dirname,'ditado.js'),'utf8'));
function bench(sampleRate=48000,{request,resume,webkit=false}={}){
  const track={readyState:'live',stop(){track.readyState='ended';f.stopped++}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const window=new EventTarget();
  const node={connect(){},disconnect(){}};
  const f={window,node,track,stream,stopped:0,closed:0,levels:[],problems:[],limits:0};
  window[webkit?'webkitAudioContext':'AudioContext']=class {
    constructor(){f.context=this;this.state='suspended';this.sampleRate=sampleRate}
    async resume(){if(resume)await resume();this.state='running'}
    async close(){f.closed++;this.state='closed'}
    createMediaStreamSource(value){assert.equal(value,stream);return {connect(){},disconnect(){}}}
    createScriptProcessor(_,inputs,outputs){assert.equal(inputs,1);assert.equal(outputs,1);return node}
  };
  const navigator={mediaDevices:{getUserMedia(options){
    assert.equal(options.audio.channelCount.ideal,1);assert.equal(options.video,false);
    return request?request():Promise.resolve(stream);
  }}};
  script.runInNewContext({window,navigator,btoa,DOMException,
    setTimeout(fn,ms){f.timer={fn,ms};return f.timer},clearTimeout(){f.timer=null}});
  f.api=window.OrbitaDitado;
  f.start=opts=>f.api.start({onLevel:v=>f.levels.push(v),onError:e=>f.problems.push(e),onLimit:()=>f.limits++,...opts});
  f.feed=data=>node.onaudioprocess({inputBuffer:{getChannelData:i=>{assert.equal(i,0);return data}}});
  f.write=(fn,n=sampleRate)=>{
    const samples=Float32Array.from({length:n},(_,i)=>fn(i/sampleRate));
    for(let i=0;i<samples.length;i+=2048)f.feed(samples.subarray(i,i+2048));
  };
  f.released=()=>{
    assert.equal(f.stopped,1);assert.equal(f.closed,1);assert.equal(f.timer,null);
    assert.equal(node.onaudioprocess??null,null);assert.equal(track.onended??null,null);
  };
  return f;
}
const signal=t=>.35*Math.sin(2*Math.PI*611*t);
test('Ditado · captura PCM16LE em 16 kHz nos relógios comuns do Chrome e Safari',async()=>{
  for(const rate of [44100,48000,16000,96000]){
    const f=bench(rate,{webkit:rate===44100});
    assert.ok(f.api.supported());
    const rec=await f.start();
    // A frequência acima da banda de voz não deve produzir uma imagem de alias.
    f.write(t=>signal(t)+(rate>16000?.45*Math.sin(2*Math.PI*10500*t):0));
    const base64=await rec.stop();
    const pcm=Buffer.from(base64,'base64');
    assert.equal(base64,pcm.toString('base64'));
    assert.equal(pcm.length,32000);
    let err=0;
    for(let i=100;i<15900;i++)err=Math.max(err,Math.abs(pcm.readInt16LE(2*i)/32768-signal(i/16000)));
    assert.ok(err<.002,'Erro em '+rate+' Hz: '+err);
    assert.ok(f.levels.length>=8&&f.levels.every(x=>x>0&&x<=1));
    assert.equal(f.problems.length,0);
    f.released();
    await assert.rejects(rec.stop(),{name:'AbortError'});
  }
});
test('Ditado · rejeita silêncio, ruído contínuo sem variação, estalo e gravação curta',async()=>{
  for(const fn of [()=>0,()=>.12,t=>t<.01?.8:0]){
    const f=bench(),rec=await f.start();f.write(fn);
    await assert.rejects(rec.stop(),/Não ouvi/);f.released();
  }
  const f=bench(),rec=await f.start();f.write(signal,4096);
  await assert.rejects(rec.stop(),/curta/);f.released();
});
test('Ditado · revoga o acesso ao dispositivo mesmo se a permissão chegar depois de cancelar',async()=>{
  const ac=new AbortController(),p=Promise.withResolvers(),f=bench(48000,{request:()=>p.promise});
  const open=f.start({signal:ac.signal});
  ac.abort();
  await assert.rejects(open,{name:'AbortError'});
  p.resolve(f.stream);await Promise.resolve();
  f.released();
  await assert.rejects(f.start({signal:ac.signal}),{name:'AbortError'});
  f.released();
});
test('Ditado · cancela enquanto o contexto do dispositivo ainda não está pronto',async()=>{
  const ac=new AbortController(),p=Promise.withResolvers(),f=bench(48000,{resume:()=>p.promise});
  const open=f.start({signal:ac.signal});
  await Promise.resolve();ac.abort();
  await assert.rejects(open,{name:'AbortError'});
  f.released();
});
test('Ditado · recusas de permissão e ambiente inseguro retornam mensagens curtas',async()=>{
  const f=bench(44100,{request:()=>Promise.reject(new DOMException('interno','NotAllowedError'))});
  await assert.rejects(f.start(),/Permita o microfone/);
  assert.equal(f.closed,1);assert.equal(f.stopped,0);
  f.window.isSecureContext=false;
  assert.equal(f.api.supported(),false);
  await assert.rejects(f.start(),/aba segura/);
  assert.equal(f.closed,1);
});
test('Ditado · cancelamento, saída da página e perda da entrada liberam o microfone uma vez',async()=>{
  for(const reason of ['cancel','signal','pagehide','device','suspended']){
    const ac=new AbortController(),f=bench(),rec=await f.start({signal:ac.signal});
    f.write(signal);
    switch(reason){
      case 'cancel':rec.cancel();break;
      case 'signal':ac.abort();break;
      case 'pagehide':f.window.dispatchEvent(new Event('pagehide'));break;
      case 'device':f.track.onended();break;
      case 'suspended':f.context.state='interrupted';f.context.onstatechange();break;
    }
    if(['device','suspended'].includes(reason)){
      assert.equal(f.problems.length,1);assert.match(f.problems[0].message,/interrompida/);
      await assert.rejects(rec.stop(),/interrompida/);
    }else{
      assert.equal(f.problems.length,0);await assert.rejects(rec.stop(),{name:'AbortError'});
    }
    rec.cancel();ac.abort();f.released();
  }
});
test('Ditado · relógio fecha a entrada antes de disparar o limite e mantém o áudio para stop',async()=>{
  const f=bench(),rec=await f.start({onLimit:()=>{f.released();f.limits++}});
  f.write(signal);
  assert.equal(f.timer.ms,180000);f.timer.fn();
  assert.equal(f.limits,1);f.released();
  assert.equal(Buffer.from(await rec.stop(),'base64').length,32000);
  f.released();
});
test('Ditado · teto em amostras limita a fala a 180 segundos mesmo com relógio atrasado',async()=>{
  const f=bench(16000),rec=await f.start();
  const block=Float32Array.from({length:2048},(_,i)=>signal(i/16000));
  for(let n=0;n<16000*180;n+=2048)f.feed(block);
  assert.equal(f.limits,1);
  const base64=await rec.stop();
  assert.equal(base64.length,7680000);
  f.released();
});
