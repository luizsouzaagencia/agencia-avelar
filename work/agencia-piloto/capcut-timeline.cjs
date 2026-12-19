'use strict';

const vortex=require('./vortex.cjs');
const US=1000000;
const micros=n=>Math.round(n*US);
const bad=message=>Object.assign(new Error(message),{status:422,code:'ORBITA_CAPCUT_MEDIA'});
const formats={'9:16':[1080,1920],'4:5':[1080,1350],'1:1':[1080,1080],'16:9':[1920,1080]};
function text(value){
  if(typeof value!=='string')throw bad('Confira o texto da edição.');
  return value.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/[{}<>\\]/g,c=>({'{':'(','}':')','<':'‹','>':'›','\\':'／'})[c]).replace(/\s+/gu,' ').trim();
}

// Intervalos fechados na entrada, abertos na saída. Ambos os lados de cada
// emenda convergem para o mesmo instante, inclusive em legendas longas.
function timeline(duration,cuts=[],offset=0){
  if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(offset)||offset<0||
     !Array.isArray(cuts)||cuts.length>120)throw bad('Confira duração e intervalos do original.');
  const keep=[],remove=[];
  let head=0,at=micros(offset);
  const append=end=>{
    if(end>head)keep.push({inUs:head,outUs:end,startUs:at,endUs:at+end-head});
    at+=end-head;
  };
  for(const item of cuts){
    if(!Number.isFinite(item?.start)||!Number.isFinite(item.end))throw bad('Corte inválido.');
    const start=micros(item.start),end=micros(item.end);
    if(start<head||end<=start||end>micros(duration))throw bad('Confira os cortes no tempo do original.');
    append(start);
    remove.push({inUs:start,outUs:end,atUs:at});
    head=end;
  }
  append(micros(duration));
  if(!keep.length)throw bad('Os cortes removeriam o vídeo inteiro.');
  function map(us){
    let removed=0;
    for(const c of remove){
      if(us<=c.inUs)break;
      removed+=Math.min(c.outUs,us)-c.inUs;
    }
    return us+micros(offset)-removed;
  }
  return {keep,remove,durationUs:at,map};
}
function retime(items,clock){
  return items.flatMap(item=>{
    const startUs=clock.map(item.startUs),endUs=clock.map(item.endUs);
    return endUs<=startUs?[]:[{...item,startUs,endUs}];
  });
}
function speech(list,durationUs){
  let last=0;
  if(!Array.isArray(list)||list.length>10000)throw bad('Transcrição inválida.');
  return list.map(item=>{
    const startUs=micros(item?.t??item?.start),endUs=micros(item?.f??item?.end);
    const word=text(item?.w??item?.text);
    if(!word||word.length>128||!Number.isSafeInteger(startUs)||!Number.isSafeInteger(endUs)||
       startUs<last||startUs>=endUs||endUs>durationUs+1000)throw bad('A transcrição não corresponde à duração do vídeo.');
    last=endUs;
    return {text:word,startUs,endUs};
  });
}
function prepare({duration,intro=0,cuts,words=[],preset={}}){
  const source=speech(words,micros(duration));
  if(cuts==null&&words.length){
    const json=source.map(w=>({w:w.text,t:w.startUs/US,f:w.endUs/US}));
    const plan=vortex.analyze([{name:'transcricao.json',text:JSON.stringify(json)}],
      {duration,maxChars:4194304,message:preset.pace==='fast'?'ritmo rápido':'ritmo natural'});
    if(!plan)throw bad('A transcrição excede o limite do Vórtex. Divida em partes.');
    cuts=plan.remove;
  }
  const clock=timeline(duration,cuts||[],intro);
  // Uma legenda SRT pode cobrir uma pausa inteira ou cruzar uma emenda.
  // O texto é indivisível. Só uma transcrição por palavra protege fonemas.
  const grouped=source.some(w=>/\s/u.test(w.text));
  if(!grouped)for(const w of source)if(clock.remove.some(c=>c.inUs<w.endUs&&c.outUs>w.startUs))
    throw bad('Um corte removeria uma palavra ou parte dela. Ajuste a pausa.');
  return {clock,words:retime(source,clock),source,grouped};
}

// O agrupamento e o limite de velocidade acompanham o Vórtex (motion-sound.dub).
// O conteúdo e a posição de cada palavra vêm da voz realmente usada.
function narration(track,source,clock,decodedSeconds){
  const groups=[];
  for(const word of source){
    if(!groups.length||word.startUs-groups.at(-1).last>=450000)
      groups.push({start:clock.map(word.startUs)/US});
    Object.assign(groups.at(-1),{last:word.endUs,end:clock.map(word.endUs)/US});
  }
  if(!groups.length||groups.length!==track.times?.length||!track.words?.length)return null;
  const words=[];
  let n=0;
  for(const [i,g] of groups.entries()){
    const from=track.words[n]?.start;
    const first=n;
    while(n<track.words.length&&track.words[n].start<(track.times[i+1]??Infinity)-1e-6)n++;
    const to=Math.min(decodedSeconds,track.words[n-1]?.end);
    const gap=(groups[i+1]?.start??clock.durationUs/US)-g.end;
    const room=g.end-g.start+Math.min(.14,Math.max(0,gap-.06));
    const speed=to-from<=room?1:(to-from)/Math.max(.01,room-.025);
    if(!Number.isFinite(speed)||speed>1.12||!(to>from))throw bad('Encurte a frase '+(i+1)+' da narração.');
    g.speed=speed;
    for(const w of track.words.slice(first,n)){
      words.push({text:text(w.text),startUs:micros(g.start+(w.start-from)/speed),
        endUs:micros(g.start+(Math.min(w.end,to)-from)/speed)});
    }
  }
  return {anchors:groups.map(({start,end,speed})=>({start,end,speed})),words};
}

function cues(words,style){
  const list=[];
  for(const w of words){
    if(/\s/u.test(w.text)){list.push({text:w.text,startUs:w.startUs,endUs:w.endUs,words:[w]});continue}
    const prev=list.at(-1),join=prev&&prev.text+(/^[,.:!?;…]/.test(w.text)?'':' ')+w.text;
    if(prev&&!prev.words.some(x=>/\s/u.test(x.text))&&w.startUs-prev.endUs<=320000&&w.endUs-prev.startUs<=3500000&&
       join.length<=(style==='dynamic'?32:52)&&!/[.!?…]$/.test(prev.text)){
      prev.text=join;prev.endUs=w.endUs;prev.words.push(w);
    }else list.push({text:w.text,startUs:w.startUs,endUs:w.endUs,words:[w]});
  }
  return list;
}
function lines(value,limit=30){
  if(value.length<=limit)return value;
  const middle=value.length/2;
  const index=[...value.matchAll(/ /g)].reduce((best,m)=>Math.abs(m.index-middle)<Math.abs(best-middle)?m.index:best,0);
  return index?value.slice(0,index)+'\n'+value.slice(index+1):value;
}
function stamp(n,ass=false){
  const base=ass?100:1000,pad=(value,size=2)=>String(Math.floor(value)).padStart(size,'0');
  return [pad(n/base/3600,ass?1:2),pad(n/base/60%60),pad(n/base%60)].join(':')+
    (ass?'.':',')+pad(n%base,ass?2:3);
}
function srt(captions,limit=30){
  return captions.map(({startUs,endUs,text},i)=>{
    const start=Math.round(startUs/1000),end=Math.round(endUs/1000);
    if(end<=start)throw bad('Legenda curta demais para SRT.');
    return (i+1)+'\n'+stamp(start)+' --> '+stamp(end)+'\n'+lines(text,limit)+'\n';
  }).join('\n');
}
module.exports={formats,US,micros,text,bad,timeline,prepare,speech,retime,narration,cues,srt,lines,stamp};
