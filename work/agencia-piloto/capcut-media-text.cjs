'use strict';
const {text,stamp,lines,bad}=require('./capcut-timeline.cjs');
const color=(v,def)=>'&H00'+(/^#[0-9a-f]{6}$/i.test(v)?v:def).slice(1).match(/../g).reverse().join('').toUpperCase();
const fonts=['Arial','Helvetica Neue','Georgia','Trebuchet MS','Avenir Next'];
const tick=10000; // ASS em centésimos. Os mesmos limites são exatos no SRT em ms.
const cs=us=>Math.round(us/tick);
function layout(w,content,title,wideFilm=false){
  const prepared=lines(text(content),wideFilm?(title?32:48):(title?20:26));
  const widest=Math.max(...prepared.split('\n').map(line=>Array.from(line).reduce((n,c)=>n+(/[MW%@]/.test(c)?.99:/[A-ZÁ-Ý]/.test(c)?.75:/[ i.l!]/.test(c)?.34:.62),0)));
  return {prepared,maxSize:Math.floor(w*.79/widest)};
}

// A vinheta já tem seu próprio texto. Só usar os respiros nas extremidades,
// inclusive com as legendas desligadas. Nunca encurtar ou remover falas.
function scheduleTitles(plan,warnings=[],variantCount=1){
  const {hook,cta,width,height}=plan;
  if(!hook&&!cta)return [];
  const start=Math.ceil((plan.introUs||0)/tick),end=Math.floor(plan.durationUs/tick);
  const gap=10; // 100 ms entre título e fala, inclusive em projetos de 24 fps.
  let head=end,tail=start;
  for(const regions of [plan.words,plan.cues,plan.voiceRegions]){
    for(const region of regions||[]){
      head=Math.min(head,Math.floor(region.startUs/tick)-gap);
      tail=Math.max(tail,Math.ceil(region.endUs/tick)+gap);
    }
  }
  function minimum(value){
    if(!value)return 0;
    const duration=Math.max(120,Math.ceil(100*Array.from(value).length/16));
    // Evitar textos minúsculos ou cartelas longas demais para o formato.
    const wideFilm=plan.preset==='Filme de marca'&&width>height;
    return duration<=400&&layout(width,value,true,wideFilm).maxSize>=Math.min(width,height)*.021?duration:Infinity;
  }
  const opening=minimum(hook),closing=minimum(cta);
  const titles=[];
  function omit(name,where,min,required){
    const fix=Number.isFinite(min)?'Reserve '+((min+gap)/100).toFixed(2).replace('.',',')+
      ' s sem fala '+where+', por exemplo com uma foto.':'Encurte o texto e reserve um trecho sem fala '+where+'.';
    if(variantCount>1&&required)throw bad(name+' sem espaço para diferenciar as versões. '+fix);
    warnings.push(name+' omitido para preservar a leitura e a fala. '+fix);
  }
  if(hook){
    if(head-start<opening)omit('Gancho','no início, após a vinheta',opening,true);
    else{
      // Se as duas cartelas disputam a mesma janela, reservar antes o mínimo
      // de cada uma. Se só couber uma, manter o gancho que distingue versões.
      const extra=end-start-gap-opening-closing;
      if(cta&&extra>=0)head=Math.min(head,start+opening+Math.floor(extra/2));
      const stop=Math.min(head,start+Math.max(270,opening));
      titles.push({text:hook,startUs:start*tick,endUs:stop*tick});
      tail=Math.max(tail,stop+gap);
    }
  }
  if(cta){
    if(end-tail<closing)omit('CTA','no final',closing,!hook);
    else titles.push({text:cta,startUs:Math.max(tail,end-Math.max(270,closing))*tick,endUs:end*tick});
  }
  return titles;
}

function subtitles(plan,preset){
  const {width:w,height:h,cues}=plan;
  const film=preset.name==='Filme de marca';
  const font=fonts.includes(preset.font)?preset.font:'Helvetica Neue';
  const primary=color(preset.color,film?'#FAF8F3':'#FFFFFF'),accent=color(preset.accent,film?'#EFE8D8':'#FFD67C');
  const align=preset.position==='top'?8:preset.position==='center'?5:2;
  const titleAlign=film?5:align===8?2:8;
  const emphasis=preset.captionStyle==='dynamic'&&cues.length>0&&cues.every(c=>c.text===c.text.toLocaleUpperCase('pt-BR'));
  const size=Math.round(Math.min(w,h)*(film?.048:emphasis?.074:preset.captionStyle==='bold'?.062:.054));
  const margin=Math.round(h*.18);
  const style=(name,alignment,fg)=>[name,font,size,fg,primary,'&H00150F0D','&H800C0806',
    film||Number(preset.weight)<500?0:-1,0,0,0,100,100,film&&name==='Title'?1:0,0,1,film?1.5:Math.max(2,Math.round(size*.057)),film?1:2,
    alignment,Math.round(w*.08),Math.round(w*.08),margin,1].join(',');
  const out=['[Script Info]','ScriptType: v4.00+','PlayResX: '+w,'PlayResY: '+h,'WrapStyle: 2','ScaledBorderAndShadow: yes',
    '[V4+ Styles]','Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: '+style('Sub',align,primary),'Style: '+style('Title',titleAlign,accent),
    '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
  const begin=Math.ceil((plan.introUs||0)/tick);
  let previous=begin;
  function add(name,content,start,end,active=-1){
    if(start<previous||end<=start)throw bad('Confira os tempos das legendas. Há sobreposição ou uma fala curta demais para o vídeo.');
    previous=end;
    let {prepared,maxSize}=layout(w,content,name==='Title',film&&w>h);
    const px=Math.min(Math.round(size*(name==='Title'?(film?1.18:1.35):1)),maxSize);
    if(px<Math.min(w,h)*.021)throw bad('Encurte o texto em tela para preservar a leitura.');
    const anim=active>=0||preset.animation==='none'?'':film?(name==='Title'?'{\\fad(180,180)}':''):preset.animation==='pop'?
      '{\\fscx96\\fscy96\\t(0,130,\\fscx100\\fscy100)\\fad(45,65)}':preset.animation==='lift'?
      '{\\move('+[w/2,alignY()+12,w/2,alignY(),0,155].join(',')+')\\fad(70,65)}':'{\\fad(70,65)}';
    function alignY(){const pos=name==='Title'?titleAlign:align;return pos===2?h-margin:pos===5?h/2:margin}
    if(active>=0){
      let index=0;
      prepared=prepared.replace(/\S+/gu,word=>index++===active?'{\\1c'+accent+'&}'+word+'{\\1c'+primary+'&}':word);
    }
    out.push('Dialogue: 0,'+stamp(start,true)+','+stamp(end,true)+','+name+',,0,0,0,,'+anim+'{\\fs'+px+'}'+prepared.replace(/\n/g,'\\N'));
  }
  const events=cues.map(cue=>({cue,name:'Sub'}));
  for(const cue of plan.titleCues??scheduleTitles(plan))events.push({cue,name:'Title'});
  let lastUs=plan.introUs||0;
  for(const {cue,name} of events.sort((a,b)=>a.cue.startUs-b.cue.startUs)){
    if(cue.startUs<lastUs)throw bad('Confira os tempos das legendas. Há uma sobreposição.');
    lastUs=cue.endUs;
    const start=Math.max(begin,cs(cue.startUs)),end=cs(cue.endUs);
    // Uma sílaba pode desaparecer ao arredondar para centésimos. Mostrar
    // então a frase inteira, sem criar uma animação com duração zero.
    if(!film&&name==='Sub'&&preset.captionStyle==='dynamic'&&cue.words?.length&&
       cue.words[0].startUs===cue.startUs&&cue.words.every((word,i)=>! /\s/u.test(word.text)&&
         Math.max(start,cs(word.startUs))<cs(cue.words[i+1]?.startUs??cue.endUs))){
      cue.words.forEach((word,i)=>add(name,cue.text,Math.max(start,cs(word.startUs)),cs(cue.words[i+1]?.startUs??cue.endUs),i));
    }else add(name,cue.text,start,end);
  }
  return out.join('\n')+'\n';
}
module.exports={subtitles,scheduleTitles};
