'use strict';
const {run,input,probe}=require('./capcut-media-io.cjs');
const {bad}=require('./capcut-timeline.cjs');

const number=(log,re)=>{const value=log.match(re);return value?Number(value[1]):null};

async function inspect(ctx,media,{reference=false}={}){
  const {file,format,duration,width,height,video,audio}=media;
  const args=input(file,format);
  const log=await run(ctx,[...args,'-t',String(duration||1),
    '-vf','scale=240:136,scdet=t=10,blackdetect=d=0.10:pic_th=0.98,freezedetect=n=-55dB:d=1.2',
    ...(audio?['-af','silencedetect=noise=-45dB:d=0.6,volumedetect']:['-an']),'-f','null','-']);
  const positions=re=>[...log.matchAll(re)].slice(0,500).map(m=>Number(m[1]));
  const sceneTimes=positions(/lavfi\.scd\.time:\s*([\d.]+)/g).filter(t=>t>0&&t<duration);
  const result={width,height,duration,frameRate:video.avg_frame_rate,hasAudio:!!audio,sceneTimes,
    sceneCount:sceneTimes.length+1,meanSceneDuration:duration/(sceneTimes.length+1),
    firstSceneDuration:sceneTimes[0]||duration,
    black:positions(/black_start:([\d.]+)/g),frozen:positions(/freeze_start:\s*([\d.]+)/g),
    silence:positions(/silence_start:\s*([\d.]+)/g),meanDb:number(log,/mean_volume: (-?[\d.]+)/),
    peakDb:number(log,/max_volume: (-?[\d.]+)/)};
  if(reference){
    // Quadros representativos, calculados a partir das transições medidas.
    const marks=[0,...sceneTimes].slice(0,8);
    const colors=new Map(),frames=[];
    for(const [i,t] of marks.entries()){
      const sec=(t+(sceneTimes[i]||duration))/2;
      const pixels=await run(ctx,[...args,'-ss',sec.toFixed(6),'-frames:v','1','-vf','scale=48:28',
        '-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{binary:true,max:16384});
      if(!pixels.length)continue;
      frames.push(sec);
      for(let j=0;j<pixels.length;j+=3){
        const color='#'+[pixels[j],pixels[j+1],pixels[j+2]].map(v=>((v&224)+16).toString(16).padStart(2,'0')).join('');
        colors.set(color,(colors.get(color)||0)+1);
      }
    }
    result.samples=frames;
    result.palette=[...colors.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k])=>k);
    result.limits='Cortes e pausas são estimativas técnicas. A primeira cena não comprova a duração do gancho. Mensagem, fontes e direitos exigem revisão.';
  }
  return result;
}
async function pcm(ctx,file){
  const format=file.endsWith('.wav')?'wav':'mov';
  const samples=await run(ctx,[...input(file,format),'-map','0:a:0','-vn','-ar','8000','-ac','1','-f','s16le','pipe:1'],
    {binary:true,max:11000000});
  return new Int16Array(samples.buffer,samples.byteOffset,samples.length/2);
}
function compare(reference,mix,start,end){
  const lo=Math.round(start*8000),hi=Math.min(reference.length,mix.length,Math.round(end*8000));
  let cross=0,a=0,b=0;
  for(let i=lo;i<hi;i++){
    cross+=reference[i]*mix[i];a+=reference[i]**2;b+=mix[i]**2;
  }
  return {correlation:cross/Math.sqrt(a*b||1),audible:hi>lo&&Math.sqrt(a/(hi-lo))>25};
}
async function check(ctx,file,plan,stem){
  const media=await probe(ctx,file);
  const {video:v,audio:a}=media;
  const {fps,width,height,frames}=plan;
  const rate=fps.num/fps.den;
  const [numerator,denominator]=(v?.avg_frame_rate||'').split('/').map(Number);
  const duration=frames/rate;
  if(v?.codec_name!=='h264'||v.pix_fmt!=='yuv420p'||a?.codec_name!=='aac'||Number(a.sample_rate)!==48000||
     media.width!==width||media.height!==height||Number(v.nb_frames)!==frames||numerator*fps.den!==denominator*fps.num||
     ![v,a].every(s=>Math.abs(Number(s.start_time))<.035&&Math.abs(Number(s.duration)-duration)<.045))
    throw bad('Duração, resolução, sincronização ou codecs incorretos. Mantive os originais.');
  const metrics=await inspect(ctx,media);
  const warnings=[];
  if(metrics.black.length)warnings.push('Confira os trechos escuros.');
  if(metrics.frozen.length)warnings.push('Confira os quadros estáticos, inclusive fotos.');
  if(metrics.peakDb!==null&&metrics.peakDb>=-.1)warnings.push('O áudio está próximo do limite de pico.');
  if(metrics.meanDb==null||metrics.meanDb< -65)warnings.push('Sem som audível na exportação.');
  if(plan.assets.some(asset=>asset.width&&asset.width<width&&asset.height<height))
    warnings.push('Há material ampliado além da resolução original.');
  let effects=null;
  if(plan.effects){
    const stem=await pcm(ctx,'efeitos.wav');
    if(Math.abs(stem.length/8000-duration)>.002)throw bad('Duração incorreta nos efeitos sonoros.');
    let peak=0;
    for(const n of stem)peak=Math.max(peak,Math.abs(n));
    if(peak>3277||plan.effects.some(cue=>!compare(stem,stem,cue.inUs/1000000,cue.outUs/1000000).audible))
      throw bad('Confira o nível dos efeitos sonoros.');
    effects={events:plan.effects.length,peakDb:20*Math.log10(peak/32768),duration:stem.length/8000};
  }
  let verification=null;
  if(stem){
    const ref=await pcm(ctx,stem),mix=await pcm(ctx,file);
    const match=compare(ref,mix,0,duration);
    if(!match.audible||match.correlation<.60)throw bad('A trilha de voz não foi confirmada no áudio final. Confira a faixa e a música.');
    const sections=[];
    for(const cue of plan.cues){
      const result=compare(ref,mix,cue.startUs/1000000,cue.endUs/1000000);
      if(!result.audible||result.correlation<.52)warnings.push('Confira a fala em '+(cue.startUs/1000000).toFixed(2)+' s.');
      sections.push({...result,startUs:cue.startUs,endUs:cue.endUs});
    }
    verification={source:plan.captionSource,...match,sections};
  }
  return {status:warnings.length?'review':'passed',warnings:[...new Set(warnings)],frames,
    checks:{decoded:true,timing:true,geometry:true,codecs:true},metrics,verification,effects,
    manual:['Ortografia, sentido e oferta','Identidade da voz e da marca','Enquadramento do produto e legibilidade final','Editabilidade no CapCut Desktop']};
}
module.exports={inspect,check};
