'use strict';
// Partitura e síntese originais do Órbita. Não usa samples nem requisita serviços.
const fs=require('node:fs/promises'),path=require('node:path');
const {setImmediate:yieldTurn}=require('node:timers/promises');
const {run,input}=require('./capcut-media-io.cjs');
const {US,bad,speech,srt,lines}=require('./capcut-timeline.cjs');

const SR=48000,TAU=2*Math.PI;
const chords=[
  [50,57,64,66,69],[49,57,61,64,69],[47,54,57,62,69],[43,50,59,66,69],
  [42,50,57,62,69],[40,47,55,62,66],[43,50,59,62,67],[45,52,57,62,69],
  [45,52,57,61,67],[38,50,57,62,66]
];
// Entrada em tempos dentro do compasso, altura MIDI, duração em tempos.
const melody=[
  [[0,74,1],[1.5,78,.5],[2,81,1]], [[0,76,1.5],[2.5,73,.5]],
  [[0,74,1.5],[2,78,.75]], [[0,71,1.5],[2,74,1]],
  [[0,81,1],[1.5,78,.5],[2,74,1.5]], [[.5,71,.5],[1,76,1.5]],
  [[0,79,1],[1.5,78,.5],[2,74,1]], [[.5,76,.5],[1,74,2.5]],
  [[0,73,1.5],[2.5,69,.5]], [[0,74,4]]
];
const figures=[[.43,1,1.51,2.66],[.24,.91,1.63,2.23],[.5,1.5,1.06,2.57],[.26,.7,1.75,2.52]];
const energy=[.92,.91,.96,1.02,1,.97,1.04,1.01,.87,.96];

function wav(samples,channels){
  const frame=channels*2,bytes=samples*frame;
  const out=Buffer.alloc(44+bytes);
  out.write('RIFF');out.writeUInt32LE(36+bytes,4);out.write('WAVEfmt ',8);
  for(const [off,val] of [[16,16],[24,SR],[28,SR*frame],[40,bytes]])out.writeUInt32LE(val,off);
  for(const [off,val] of [[20,1],[22,channels],[32,frame],[34,16]])out.writeUInt16LE(val,off);
  out.write('data',36);
  return out;
}

// Escreve em área privada, sem seguir atalhos ou sobrescrever uma edição já pronta.
async function produce(dir,signal,build){
  signal?.throwIfAborted();
  if(!path.isAbsolute(dir)||!(await fs.lstat(dir)).isDirectory())throw bad('Escolha a pasta privada da edição.');
  const temp=await fs.mkdtemp(path.join(dir,'.trilha-'));
  const saved=[];
  try{
    const {files,result}=await build(temp);
    for(const [name,content] of Object.entries(files)){
      signal?.throwIfAborted();
      const from=path.join(temp,name),to=path.join(dir,name);
      await fs.writeFile(from,content,{flag:'wx',mode:0o600,signal});
      signal?.throwIfAborted();
      await fs.link(from,to);
      saved.push(to);
    }
    signal?.throwIfAborted();
    return result;
  }catch(err){
    for(const f of saved)await fs.unlink(f);
    throw err;
  }finally{await fs.rm(temp,{recursive:true,force:true})}
}

function arrangement(seconds,style){
  const label=String(style?.name||style||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const soft=/suave|calm|premium|eleg|cinema|filme de marca|intim|piano solo/.test(label);
  const bright=!soft&&/energ|rapid|agil|dinamic|alegr|animad|pop/.test(label);
  const bpm=soft?80:bright?108:96;
  // Ajusta o andamento no lugar de cortar o compasso. A cadência sempre
  // resolve na tônica, com até um segundo de ressonância após o último tempo.
  const body=seconds-Math.min(seconds*.05,1),count=Math.max(4,Math.round(body*bpm/240));
  const bars=Array.from({length:count-2},(_,i)=>i%8);
  bars.push(8,9);
  return {bars,T:body/(4*count),shift:soft?-2:bright?2:0,bells:soft?.37:bright?1.08:1};
}
async function score({dir,seconds,signal,style}){
  if(!Number.isFinite(seconds)||seconds<10||seconds>60)throw bad('Use de 10 a 60 segundos na trilha.');
  return produce(dir,signal,async()=>{
    const {bars,T,shift,bells}=arrangement(seconds,style);
    const N=Math.round(SR*seconds),L=new Float64Array(N),R=new Float64Array(N);
    let seed=1072213;
    function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const jitter=width=>(rand()-.5)*width;
    const pause=async()=>{await yieldTurn();signal?.throwIfAborted()};
    function play(beat,midi,velocity,len,bell=false){
      const bass=midi<52, freq=440*2**((midi-69)/12),gain=velocity*(.97+rand()*.06);
      const pos=Math.round(SR*(.018+beat*T+jitter(.009))),gate=Math.round(len*T*SR);
      const n=Math.min(N-pos,gate+SR*(bell?1.8:1.27));
      const pan=bell?.06+(midi-74)*.027:(midi-55)*.017;
      const a=new Float64Array(n);
      const modes=bell?[[1,1,1.03],[2.006,.176,.41],[3.994,.122,.23],[5.17,.055,.116],[8.52,.031,.074],[1.0025,.23,.94]]:
        (bass?[[1,.91],[2,.69],[3,.38],[4,.29],[5,.13],[6,.18],[7,.08],[8,.07],[9,.038],[11,.022],[14,.018]]:[[1,1],[2,.385],[3,.153],[4,.113],[5,.075],[6,.035],[7,.022],[8,.007],[10,.01]]);
      const stretch=.000085+.00009*(freq/440)**2;
      for(const [k,amp,tau] of modes){
        const hz=bell?freq*k:freq*k*Math.sqrt(1+stretch*(k*k-1));
        const decay=bell?tau:1.93*(218/freq)**.4/(.77+.215*k**1.30);
        if(hz>10500)continue;
        for(const [detune,scale] of bell?[[0,1]]:[[0,.74],[(k%2?-1:1)*(.00097+rand()*.0003),.30]]){
          const rad=TAU*hz*(1+detune)/SR;
          const c=Math.cos(rad),s=Math.sin(rad),ph=jitter(.2)+k*.4;
          const d=Math.exp(-1/(decay*SR)),d2=Math.exp(-1/(SR*(.07+.25/k)));
          let x=Math.cos(ph),y=Math.sin(ph),env=amp*scale,trans=env*(.20+k*.085);
          for(let i=0;i<n;i++){
            a[i]+=y*(env+trans);env*=d;trans*=d2;
            const next=c*x-s*y;y=c*y+s*x;x=next;
          }
        }
      }
      // Ataque do martelo de feltro, seguido da ressonância da corda ou da lâmina.
      const rise=Math.exp(-1/(SR*(bell?.0022:bass?.0065:.004)));
      const rel=Math.exp(-1/(SR*(bell?.244:bass?.157:.121)));
      const atk=Math.exp(-1/(SR*(bell?.006:.016)));
      let ramp=1,release=1,brush=1,lo=0,hi=0;
      const l=gain*Math.sqrt(1-pan),r=gain*Math.sqrt(1+pan);
      for(let i=0;i<n;i++){
        let v=a[i];
        if(i<SR*.18){const noise=jitter(2);lo+=.03*(noise-lo);hi+=.31*(noise-hi);v+=(hi-lo)*brush*(bell?.037:.12);brush*=atk}
        v*=(1-ramp)*release*Math.min(1,(n-i)/400);ramp*=rise;if(i>gate)release*=rel;
        L[pos+i]+=v*l;R[pos+i]+=v*r;
      }
    }
    // Baixo e arpejos com pedal parcial. As duas mãos desencontram-se por alguns ms.
    for(const [m,bar] of bars.entries()){
      await pause();
      const ch=chords[bar],last=m===bars.length-1,at=m*4,vel=energy[bar];
      const shape=last?[.05,.18,.26,.34]:figures[m%4];
      play(at,ch[0]+shift,.40*vel,last?4.6:3.64);
      for(let i=1;i<5;i++){
        const off=shape[i-1];
        play(at+off,ch[i]+shift,[0,.245,.224,.189,.158][i]*vel,(last?4.8:3.88)-off);
      }
      if(!last&&![1,5,8].includes(bar))play(at+3.04,ch[m%2?1:2]+shift,.148,.9);
    }
    for(const [m,bar] of bars.entries()){
      await pause();
      for(const [off,note,dur] of melody[bar]){
        const at=4*m+off,vel=(dur<=.75?.191:.27)*(off===0?1.11:1)*energy[bar];
        play(at+.034,note+shift,vel*bells,dur,true);
        if(dur>=1)play(at+.019,note+shift,.104,dur+.13);
      }
    }
    // Reflexões estéreo e oito linhas realimentadas por matriz ortogonal, com absorção.
    const delays=[1669,1877,2039,2273,2539,2797,3001,3407].map(n=>({buf:new Float64Array(n),j:0,tap:0,fb:10**(-3*n/(1.73*SR))}));
    const early=[[581,.055],[839,.071],[1259,.074],[1709,.05],[2003,.045]];
    let pk=0,energyL=0,energyR=0,LR=0;
    const ML=new Float64Array(N),MR=new Float64Array(N);
    for(let i=0;i<N;i++){
      if(!(i%65536))await pause();
      let a=L[i],b=R[i],sum=0;
      for(const [d,g] of early){if(i>d)a+=R[i-d]*g;if(i>d+147)b+=L[i-d-147]*g}
      for(const line of delays){line.tap+=.59*(line.buf[line.j]-line.tap);sum+=line.tap}
      for(let k=0;k<delays.length;k++){
        const line=delays[k],x=line.tap;
        line.buf[line.j]=((k%2)?a:b)*((k&2)?-.4:.4)+line.fb*(x-.25*sum);
        if(++line.j===line.buf.length)line.j=0;
      }
      for(let k=0;k<delays.length;k++){
        const v=delays[k].tap*.143;a+=v*(k&4?-1:1);b+=v*([1,2,4,7].includes(k)?-1:1);
      }
      const env=Math.sin(Math.min(1,(N-i-1)/(SR*1.68))*Math.PI/2)**2;
      ML[i]=a*=env;MR[i]=b*=env;pk=Math.max(pk,Math.abs(a),Math.abs(b));energyL+=a*a;energyR+=b*b;LR+=a*b;
    }
    const audio=wav(N,2),gain=10**(-3.7/20)/pk;
    const rms=10*Math.log10((energyL+energyR)/(2*N)*gain**2),corr=LR/Math.sqrt(energyL*energyR);
    if(!(rms>-30&&rms<-9&&corr>.4&&corr<1))throw bad('Confira a dinâmica e o equilíbrio estéreo da trilha.');
    for(let i=0;i<N;i++){
      if(!(i%262144))await pause();
      audio.writeInt16LE(Math.round(ML[i]*gain*32767+(i<N-500?rand()-rand():0)),44+i*4);
      audio.writeInt16LE(Math.round(MR[i]*gain*32767+(i<N-500?rand()-rand():0)),46+i*4);
    }
    return {files:{'Musica.wav':audio},result:{seconds:N/SR}};
  });
}

// Negrito e posicionamento pertencem ao editor. O SRT contém uma só fala,
// com horários do MP3, sem reescrever a transcrição ou preencher silêncios.
function captions(track,reading=false){
  if(!Array.isArray(track?.words)||!track.words.length||track.words.length>600)
    throw bad('Anexe a narração com marcas de tempo por palavra.');
  const words=speech(track.words,60*US);
  const edges=[];
  for(const [list,scale] of [[track.times,US],[track.cuts,US],[track.cutsUs,1]]){
    if(list==null)continue;
    if(!Array.isArray(list)||list.length>600||list.some(t=>!Number.isFinite(t)||t<0||t*scale>60*US))
      throw bad('Confira os tempos dos blocos de locução e das emendas.');
    for(const t of list)edges.push(Math.round(t*scale));
  }
  // Uma emenda no meio de uma palavra não implica corte do seu áudio.
  // Preservar a palavra inteira e fechar a legenda antes da palavra seguinte.
  const stops=words.map((w,i)=>{
    const next=words[i+1];
    return !next||next.startUs-w.endUs>=320000||/[.!?…]["”']?$/u.test(w.text)||
      edges.some(t=>w.startUs<t&&t<=next.startUs);
  });

  // Otimização global evita deixar um artigo solto na borda de cada legenda.
  const costs=Array(words.length+1).fill(Infinity),choice=[];
  costs[words.length]=0;
  for(let i=words.length-1;i>=0;i--){
    const startUs=words[i].startUs;
    let text='';
    for(let j=i;j<words.length;j++){
      const {text:word,endUs}=words[j];
      text+=(i===j?'':' ')+word;
      const span=(endUs-startUs)/US;
      if(text.length>42||!reading&&span>2.5&&j>i)break;
      if(span>=.03&&lines(text,26).split('\n').every(s=>s.length<=26)){
        let cost=reading?5+((text.length-26)/15)**2:
          1.5+2*(span-1.65)**2+6*Math.max(0,1-span)**2+Math.max(0,text.length-20*span)*.15;
        if(!stops[j]){
          const nextWord=words[j+1].text;
          if(/^(?:a|o|as|os|à|às|um|uma|de|em|no|na|pelo|pela|do|da|dos|das|por|e|pra|com|para|que|seu|sua|ou|R\$)$/iu.test(word))cost+=6;
          if(/^(?:de|da|do|das|dos)$/iu.test(nextWord))cost+=1.25;
          if(/^(?:os?|as?|uma?|em|com|para|e|por|pra)$/iu.test(nextWord))cost-=.45;
          if(nextWord==='a'&&/^(?:\d+|um|dois|três|quatro|cinco|seis|sete|oito|nove|dez)$/iu.test(word))cost+=3;
          if(/[,;:]$/u.test(word))cost-=1;
          cost-=Math.min(.65,(words[j+1].startUs-endUs)/300000);
        }
        if(cost+costs[j+1]<costs[i]){
          costs[i]=cost+costs[j+1];
          choice[i]={next:j+1,cue:{text,startUs,endUs}};
        }
      }
      if(stops[j])break;
    }
  }
  if(!choice[0])throw bad('Encurte a palavra longa ou revise as marcações da locução para a tela do celular.');
  const cues=[];
  for(let i=0;i<words.length;i=choice[i].next)cues.push(choice[i].cue);
  return cues;
}

// Na versão sem voz, primeiro separam-se frases completas. Distribua o tempo
// de leitura por caracteres, conservando uma pausa curta antes da oferta.
function silentCues(script,seconds){
  const tokens=script.trim().split(/\s+/u);
  if(!Number.isFinite(seconds)||seconds<=0||seconds>60||!script.trim())throw bad('Confira o texto e a duração das legendas.');
  const cues=captions({words:tokens.map((text,i)=>({text,start:i/10,end:(i+1)/10}))},true);
  const total=cues.reduce((n,c)=>n+c.text.length,0);
  const budget=Math.round(seconds*US),base=Math.min(850000,Math.floor(budget*.48/cues.length));
  let offset=0;
  return cues.map(({text},i)=>{
    const startUs=offset;
    offset=i===cues.length-1?budget:offset+base+Math.round((budget-base*cues.length)*text.length/total);
    return {text,startUs,endUs:offset-60000};
  });
}

async function narration({dir,track,signal}){
  return produce(dir,signal,async temp=>{
    const cues=captions(track);
    const prefix='data:audio/mpeg;base64,';
    let mp3=track.src??track.audio??track.mp3;
    if(typeof mp3==='string'&&mp3.startsWith(prefix)&&mp3.length<16*1024*1024)
      mp3=Buffer.from(mp3.slice(prefix.length),'base64');
    if(!Buffer.isBuffer(mp3)||mp3.length<4||mp3.length>12*1024*1024||
       !(mp3.toString('ascii',0,3)==='ID3'||(mp3.readUInt16BE(0)&0xffe0)===0xffe0))
      throw bad('A faixa de Voz precisa ser um MP3 local do Órbita.');
    await fs.writeFile(path.join(temp,'fala.mp3'),mp3,{flag:'wx',mode:0o600,signal});
    const pcm=await run({dir:temp,signal},[...input('fala.mp3','mp3'),'-map','0:a:0','-vn','-t','61',
      '-ar',String(SR),'-ac','1','-f','s16le','pipe:1'],{binary:true,max:62*SR*2,timeout:30000});
    const duration=pcm.length/2/SR,tail=cues.at(-1).endUs/US;
    if(!duration||duration>60||track.words.at(-1).start>=duration||tail>duration+.100001)
      throw bad('Confira a duração do MP3, a última fala e o limite de 60 segundos.');
    // A última marca do ElevenLabs pode passar alguns ms do fim decodificado.
    // Preserva todas as amostras e completa só essa diferença com silêncio.
    const samples=Math.max(pcm.length/2,Math.ceil(tail*1000-1e-8)*(SR/1000));
    const audio=wav(samples,1);
    pcm.copy(audio,44);
    return {files:{'Voz.wav':audio,'Fala.srt':srt(cues,26)},result:{cues,seconds:samples/SR}};
  });
}

module.exports={score,narration,silentCues};
