(() => {
'use strict';
// A gravação pertence somente ao rascunho atual. Não há envio nem armazenamento aqui.
const rate=16000,seconds=180,limit=seconds*rate,phases=96;
const contextClass=()=>window.AudioContext||window.webkitAudioContext;
const supported=()=>window.isSecureContext!==false&&typeof contextClass()==='function'&&
  typeof navigator.mediaDevices?.getUserMedia==='function';
const aborted=()=>new DOMException('Gravação cancelada.','AbortError');
function explain(e){
  switch(e?.name){
    case 'NotAllowedError':case 'SecurityError':
      return new Error('Permita o microfone para o Órbita nas configurações do navegador e do sistema.');
    case 'OverconstrainedError':case 'NotFoundError':
      return new Error('Não encontrei um microfone. Conecte um e tente novamente.');
    case 'NotReadableError':case 'AbortError':
      return new Error('Não consegui acessar o microfone. Confira se outro aplicativo está usando a entrada.');
    default:return new Error('Não consegui iniciar a gravação. Confira o microfone e tente novamente.');
  }
}

// Sinc com janela de Blackman. Aplica o filtro antes de reduzir a taxa,
// inclusive em 44,1 kHz, sem arredondar a posição a cada bloco de áudio.
function filter(inputRate,radius){
  const cutoff=.43*Math.min(1,rate/inputRate);
  return Array.from({length:phases+1},(_,phase)=>{
    const taps=new Float32Array(2*radius+1);
    let sum=0;
    for(let j=0;j<taps.length;j++){
      const distance=j-radius-phase/phases,x=Math.PI*distance;
      if(Math.abs(distance)>radius)continue;
      const window=.42+.5*Math.cos(x/radius)+.08*Math.cos(2*x/radius);
      taps[j]=window*(x===0?2*cutoff:Math.sin(2*cutoff*x)/x);
      sum+=taps[j];
    }
    for(let j=0;j<taps.length;j++)taps[j]/=sum;
    return taps;
  });
}
function recorder(inputRate){
  const radius=inputRate===rate?0:Math.ceil(20*Math.max(1,inputRate/rate));
  const filters=radius&&filter(inputRate,radius);
  const tail=new Float32Array(2*radius);
  // Três minutos de PCM16 mono ocupam no máximo 5,76 MB.
  const bytes=new Uint8Array(2*limit);
  let consumed=0,count=0,sum=0,squares=0,voiced=0;
  function append(data,flush=false){
    const start=consumed-2*radius;
    const source=radius?new Float32Array(tail.length+data.length+(flush?radius:0)):data;
    if(radius){source.set(tail);source.set(data,tail.length)}
    consumed+=data.length;
    const end=Math.min(limit,Math.ceil((consumed-(flush?0:radius))*rate/inputRate));
    for(;count<end;count++){
      const pos=count*inputRate/rate,center=Math.floor(pos);
      let value=0;
      if(!radius)value=source[center-start];
      else{
        const taps=filters[Math.round((pos-center)*phases)];
        const from=center-start-radius;
        for(let j=0;j<taps.length;j++)value+=source[from+j]*taps[j];
      }
      const sample=Math.max(-32768,Math.min(32767,Math.round(value*32768)));
      bytes[2*count]=sample&255;bytes[2*count+1]=sample>>8;
      sum+=sample;squares+=sample*sample;
      // Janelas de 20 ms, descontando a componente contínua.
      if((count+1)%320===0){
        if(squares/320-(sum/320)**2>40**2)voiced++;
        sum=squares=0;
      }
    }
    if(radius&&!flush)tail.set(source.subarray(data.length));
    return consumed>=seconds*inputRate;
  }
  function encode(final=true){
    if(final)append(new Float32Array(0),true);
    if(count<.3*rate)throw new Error('A gravação foi muito curta. Fale um pouco mais e tente novamente.');
    if(voiced<5)throw new Error('Não ouvi sua voz. Confira o microfone e tente novamente.');
    const parts=[];
    // Múltiplos de três evitam preencher o meio da sequência Base64.
    for(let i=0;i<count*2;i+=12288)
      parts.push(btoa(String.fromCharCode(...bytes.subarray(i,Math.min(i+12288,count*2)))));
    return parts.join('');
  }
  function reset(){
    bytes.fill(0,0,count*2);tail.fill(0);
    consumed=count=sum=squares=voiced=0;
  }
  return {append,encode,reset,activity:()=>voiced,clear(){bytes.fill(0);tail.fill(0)}};
}

// Keep continuous recording on the audio thread while Chrome throttles the
// document in the background. Transfer fixed blocks, never loop input to speakers.
async function continuousNode(context,read,interrupt){
  if(!context.audioWorklet||!window.AudioWorkletNode)return null;
  const code=`class OrbitaCapture extends AudioWorkletProcessor{
    constructor(){super();this.block=new Float32Array(2048);this.used=0}
    process(inputs){
      const data=inputs[0]?.[0];
      if(!data)return true;
      for(let i=0;i<data.length;){
        const n=Math.min(data.length-i,this.block.length-this.used);
        this.block.set(data.subarray(i,i+n),this.used);this.used+=n;i+=n;
        if(this.used===this.block.length){
          this.port.postMessage(this.block,[this.block.buffer]);
          this.block=new Float32Array(2048);this.used=0;
        }
      }
      return true;
    }
  }
  registerProcessor('orbita-capture',OrbitaCapture);`;
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  try{
    await context.audioWorklet.addModule(url);
    const node=new window.AudioWorkletNode(context,'orbita-capture',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]});
    node.port.onmessage=e=>read(e.data);
    node.onprocessorerror=interrupt;
    return node;
  }catch{return null}
  finally{URL.revokeObjectURL(url)}
}

async function start({signal,onLevel,onLimit,onError,continuous=false}={}){
  if(signal?.aborted)throw aborted();
  if(!supported())throw new Error('Abra o Órbita em uma aba segura do Chrome ou Safari para usar o microfone.');
  let ctx,stream,source,node,pcm,timer,rejectPending,failure,recording=false,closed=false;
  const pending=new Promise((_,reject)=>{rejectPending=reject});
  function release(){
    recording=false;
    clearTimeout(timer);
    if(node){
      if(node.port){node.onprocessorerror=null;node.port.onmessage=null;node.port.close()}
      else node.onaudioprocess=null;
      node.disconnect();
    }
    source?.disconnect();
    if(stream)for(const track of stream.getTracks()){
      track.onended=null;
      track.stop();
    }
    if(ctx){
      ctx.onstatechange=null;
      if(ctx.state!=='closed')ctx.close().catch(()=>{});
    }
    ctx=source=node=stream=null;
  }
  function close(){
    if(closed)return;
    closed=true;
    signal?.removeEventListener('abort',cancel);
    window.removeEventListener('pagehide',cancel);
    release();
    pcm?.clear();pcm=null;
  }
  function cancel(){
    if(closed)return;
    failure=aborted();
    close();
    rejectPending?.(failure);
  }
  function interrupt(){
    if(!recording)return;
    failure=new Error('A gravação foi interrompida. Confira o microfone e tente novamente.');
    close();
    onError?.(failure);
  }
  async function stop(){
    if(closed)throw failure||aborted();
    release();
    try{return pcm.encode()}finally{close()}
  }
  function finish(){
    if(!recording)return;
    // O limite de tempo libera o dispositivo mesmo se a interface estiver ocupada.
    release();
    onLimit?.();
  }
  let audioMs=0;
  function read(data){
    if(!recording)return;
    try{
      audioMs+=1000*data.length/ctx.sampleRate;
      const done=pcm.append(data);
      let energy=0;
      for(const x of data)energy+=x*x;
      const db=10*Math.log10(energy/data.length);
      onLevel?.(Math.max(0,Math.min(1,(db+58)/52)),audioMs);
      if(done){if(continuous){onLimit?.();pcm?.reset()}else finish()}
    }catch{interrupt()}
  }
  signal?.addEventListener('abort',cancel,{once:true});
  window.addEventListener('pagehide',cancel,{once:true});
  try{
    // O Safari exige iniciar o contexto no mesmo gesto que pede o microfone.
    const AudioContext=contextClass();
    ctx=new AudioContext();
    const mic=navigator.mediaDevices.getUserMedia({video:false,audio:{
      channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:true
    }}).then(value=>{
      // O diálogo de permissão pode terminar depois do cancelamento da mensagem.
      if(closed){for(const track of value.getTracks())track.stop();return}
      stream=value;
    });
    await Promise.race([pending,Promise.all([mic,ctx.resume()])]);
    rejectPending=null;
    if(closed)throw aborted();
    const tracks=stream.getAudioTracks();
    if(!tracks.length||tracks.some(t=>t.readyState==='ended')||ctx.state!=='running')throw new Error();
    pcm=recorder(ctx.sampleRate);
    source=ctx.createMediaStreamSource(stream);
    if(continuous){
      const processor=await continuousNode(ctx,read,interrupt);
      if(closed){processor?.port.close();processor?.disconnect();throw aborted()}
      node=processor;
    }
    if(!node){
      node=ctx.createScriptProcessor(ctx.sampleRate>32000?2048:1024,1,1);
      node.onaudioprocess=event=>read(event.inputBuffer.getChannelData(0));
    }
    source.connect(node);
    node.connect(ctx.destination);
    recording=true;
    for(const track of tracks)track.onended=interrupt;
    ctx.onstatechange=()=>{if(ctx&&ctx.state!=='running')interrupt()};
    if(!continuous)timer=setTimeout(finish,seconds*1000);
    // Snapshot for local speech recognition. Never finalize the resampler
    // or alter the input buffer while the speaker may continue the sentence.
    return {stop,cancel,activity:()=>pcm?.activity(),reset(){if(continuous)pcm?.reset()},snapshot(){
      if(!recording||closed||!pcm)return null;
      try{return pcm.encode(false)}catch{return null}
    }};
  }catch(e){
    close();
    throw failure||explain(e);
  }
}
window.OrbitaDitado={supported,start};
})();
