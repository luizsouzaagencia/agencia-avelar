(() => {
'use strict';
const qmHeroIllustrations=/* QUIZ_HERO_ILLUSTRATIONS */{};

function heroIllustration(q){
  if(!q.master?.sell||q.master.cover===false||q.story||
     /^data:image\/(?:png|jpeg|webp);base64,/i.test(q.photos?.[0]||''))return '';
  return qmHeroIllustrations[q.master.niche]||qmHeroIllustrations.padrao||'';
}

// Use the saved entry offer only. Keep internal metrics, branches,
// strategy and simulation edits out of the customer-facing HTML.
function withOffer(q,funnel){
  if(q.master)return q;
  if(q.mode!=='perfil'||!funnel?.steps)return q;
  if(q.vsl&&(q.vsl.checkout||!q.vsl.paths?.length))return q;
  const matches=funnel.steps.filter(step=>/^oferta(?: principal)?(?:$|\s*[:·–—-]\s*\S)/i.test(step.name));
  const main=matches.filter(step=>/^oferta principal\b/i.test(step.name));
  const candidates=main.length?main:matches;
  if(candidates.length!==1)return q;
  const {name,copy,yes}=candidates[0],price=funnel.economics?.price;
  const offer={name,copy,price:Number.isFinite(price)?price:null};
  // Only an explicitly simulated confirmation on the accepted branch
  // belongs in this preview. Never export an upsell or a real receipt.
  const end=yes&&funnel.steps[yes-1];
  if(q.vsl&&end&&!end.yes&&!end.no&&/^(?:confirmação|pós[- ]compra) simulad[ao]$/iu.test(end.name))
    offer.confirmation=end.copy;
  return {...q,offer};
}
// Self-contained by design. Export only the quiz fields and the player.
// Render every generated label as text, including in downloaded files.
// Same isolated renderer for the chat and the portable HTML. The only
// possible destination is an explicit checkout approved in the brief.
// The 38 positions describe the actual participant journey, not the number of answers.
// Only the rendering function and the position data travel with the private export.
function journeySteps(){
  const questionSteps=[1,3,5,6,7,8,9,12,13,14,15,16,17,19,20,22,24,25,26,27,28,29,30,36];
  const notes=[2,4,10,11,18,21,23,31,33,34,35];
  const reflect=[[0],[1],[2,6],[4],[12],[14],[15],[22],[16,17,18],[19,21],[20]];
  return Array.from({length:38},(_,i)=>{
    const step=i+1,ask=questionSteps.indexOf(step),note=notes.indexOf(step);
    const chapter=step<=4?'Ponto de partida':step<=11?'Seu objetivo':step<=18?'Seu contexto':
      step<=23?'Seu ritmo':step<=30?'Sua semana':step<=36?'Seu plano':step===37?'Seu perfil':'Programa';
    return {step,ask,note,reflect:reflect[note]||[],chapter};
  });
}
function trainingPlay(root,q,steps){
  const {questions,profiles,story,offer}=q,days=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
  let picks=[],current=1,editing=0,slots=[],saved;
  const suggestedDays=()=>[[1,3],[0,2,4],[0,2,4,6]][picks[16]];
  const answer=i=>questions[i].options[picks[i]],focus=()=>picks[0]??0;
  const pad=n=>String(n).padStart(2,'0');
  const el=(parent,tag,cls,text)=>{
    const node=document.createElement(tag);node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);return node;
  };
  function button(parent,cls,text,run){
    const b=el(parent,'button',cls,text);b.type='button';b.onclick=run;return b;
  }
  function icon(parent,kind='arrow'){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),shape=document.createElementNS(ns,'path');
    const paths={arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7 7-7-7 7-7',tick:'m4 12 5 5L20 6',
      time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
      date:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
      sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
      night:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
      rise:'M2 18h20M3 21h18M6 15a6 6 0 0 1 12 0M12 3v3M3 7l2 2m14 0 2-2',
      mark:'M5 3h14v18l-7-4-7 4Z'};
    shape.setAttribute('d',paths[kind]);svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');svg.append(shape);parent.append(svg);return svg;
  }
  function image(parent,index){
    const src=q.photos?.[index];
    if(!/^data:image\/(?:png|jpeg|webp);base64,/i.test(src||''))return;
    const img=el(parent,'img','b-photo');img.alt='';img.src=src;img.draggable=false;
    img.dataset.n=index;
  }
  function heading(p,text){
    const h=el(p,'h2','b-title',text);h.tabIndex=-1;return h;
  }
  function label(p,text){return el(p,'div','b-label',text);}
  function action(p,text,run=()=>go(current+1),cls='q-next'){
    const b=button(p,'b-action '+cls,text,run);icon(b);return b;
  }
  function next(p,text){action(p,text||'Continuar');}
  function go(n){current=n;draw(true);}
  function back(){const dest=editing||current-1;editing=0;go(dest);}
  function calendar(p,afterChange){
    if(!slots.length)slots=suggestedDays();
    const panel=el(p,'div','b-calendar');
    const bar=el(panel,'div','b-facts');
    [16,17,18].forEach((i,index)=>{
      const fact=el(bar,'span','');icon(fact,['date','time',['rise','sun','night'][picks[18]]][index]);el(fact,'span','',answer(i));
    });
    const row=el(panel,'div','b-week');row.setAttribute('role','group');row.setAttribute('aria-label','Dias de treino');
    const hint=el(panel,'p','b-hint');hint.setAttribute('aria-live','polite');
    let moving=null;
    function paint(){
      Array.from(row.children).forEach((b,i)=>{
        const on=slots.includes(i);
        b.setAttribute('aria-pressed',String(on));b.classList.toggle('b-move',moving===i);
        b.setAttribute('aria-label',days[i]+(on?' · treino':' · livre'));
        const mark=b.lastChild;mark.replaceChildren();if(on)icon(mark,'tick');else mark.textContent='–';
      });
      hint.textContent=moving==null?'Para mudar um treino de dia, toque em um dia marcado e depois em um dia livre.':
        'Treino de '+days[moving].toLowerCase()+' selecionado. Escolha um dia livre ou toque de novo para cancelar.';
    }
    days.forEach((day,i)=>{
      const b=button(row,'','',()=>{
        if(slots.includes(i))moving=moving===i?null:i;
        else if(moving!=null){slots[slots.indexOf(moving)]=i;slots.sort((a,b)=>a-b);moving=null;}
        else{hint.textContent='Primeiro, toque no treino que quer mover para '+day.toLowerCase()+'.';return;}
        paint();afterChange?.();
      });
      el(b,'span','',day.slice(0,3));el(b,'span','b-day');
    });
    paint();
  }
  function review(p){
    const all=el(p,'details','j-review b-list');
    const limit=current===32?23:24;
    el(all,'summary','','Revisar minhas '+limit+' respostas');
    questions.slice(0,limit).forEach((x,i)=>{
      const row=el(all,'div','b-edit'),wrap=el(row,'div','');
      el(wrap,'small','',x.text);el(wrap,'strong','',answer(i));
      const edit=button(row,'j-edit','Alterar',()=>{
        editing=current;go(steps.find(s=>s.ask===i).step);
      });
      edit.setAttribute('aria-label','Alterar resposta '+(i+1)+' · '+x.text);
    });
  }
  function question(p,ask,chapter){
    const x=questions[ask],start=ask===0;
    label(p,editing?'Alterar resposta':start?q.title:chapter);
    heading(p,x.text);
    if(start)el(p,'p','b-intro',q.intro);
    const group=el(p,'div',start?'b-gallery':'b-options');
    x.options.forEach((option,i)=>{
      const tile=button(group,'q-option '+(start?'b-tile':'b-row'),'',()=>{
        if(ask===16&&picks[16]!==i)slots=[];
        picks[ask]=i;
        const dest=editing||current+1;editing=0;go(dest);
      });
      const on=picks[ask]===i;
      tile.setAttribute('aria-pressed',String(on));
      if(start)image(tile,i);
      else{
        const mark=el(tile,'span','b-radio');
        if(on)icon(mark,'tick');
        else if(ask>=16&&ask<=18)icon(mark,ask===16?'date':ask===17?'time':['rise','sun','night'][i]);
        else if(ask===15){
          for(let k=0;k<3;k++)el(mark,'i',k<=i?'filled':'');
        }
      }
      el(tile,'span','b-answer',option);
      icon(el(tile,'span','b-arrow'),start&&on?'tick':'arrow');
    });
  }
  function note(p,index){
    const card=story.notes[index],copy=card.variants[picks[card.anchor]];
    const withPhoto=[0,2,5].includes(index)&&q.photos?.[focus()];
    if(withPhoto){
      p.classList.add('b-split');image(el(p,'div','b-inset'),index===2&&q.photos?.[0]&&picks[6]===0?0:focus());
    }
    const box=el(p,'div','b-copy');
    label(box,answer(card.anchor));heading(box,copy.title);
    el(box,'p','b-para',copy.text);
    if(index===8)calendar(box);
    if(index===3||index===4){
      const rows=index===3?[['Seu treino hoje',3],['O que você busca',5]]:[['Seu dia a dia',11],['Semana passada',7]];
      const sheet=el(box,'div','b-sheet');
      for(const [name,i] of rows){const line=el(sheet,'div','');el(line,'span','',name);el(line,'strong','',answer(i));}
    }
    if(index===9||index===10||index===7||index===6){
      const pair={6:['Seu espaço',8],7:['Seu foco',0],9:['Seu lembrete',21],10:['O que te motiva',13]}[index];
      const line=el(box,'div','b-strip');icon(line,'mark');
      const left=el(line,'div','');el(left,'small','',pair[0]);el(left,'strong','',answer(pair[1]));
    }
    next(box,index===0?'Montar minha semana':index===8?'Confirmar meus dias':index===10?'Última pergunta':'Continuar');
  }
  function sample(p){
    const record=el(p,'div','b-sample');
    const exercise=[
      [picks[8]===0?'Flexão na parede':'Flexão com apoio','Agachamento','Agachamento e flexão'],
      ['Alcance dos braços','Sentar e levantar','Agachar e alcançar'],
      ['Sequência de empurrar a parede','Marcha no lugar','Marcha com movimento de braços']
    ][focus()][picks[6]];
    const observation=['Quantas repetições saíram com o mesmo controle?','Que parte do gesto ficou mais fácil?','Em que momento veio a primeira pausa?'][focus()];
    const update=()=>{
      record.replaceChildren();
      label(record,'Exemplo de ficha · '+days[slots[0]]+' · '+answer(18));
      el(record,'strong','',exercise+' · '+answer(17));
      el(record,'p','',observation);
      el(record,'small','','Na '+days[slots.at(-1)].toLowerCase()+', compare sua anotação com a de '+days[slots[0]].toLowerCase()+'.');
    };
    update();return update;
  }
  function summary(p,result){
    const profile=profiles[focus()];
    label(p,result?'Sua primeira semana':'Confira seu plano');
    heading(p,result?profile.name:answer(0));
    if(result)el(p,'p','b-para',profile.description);
    let refresh;
    calendar(p,()=>refresh?.());
    if(result)refresh=sample(p);
    const sheet=el(p,'div','b-sheet');
    const rows=result?[['Prioridade',6],['Ritmo',15],['Como medir',22],['Se o dia apertar',20]]:
        [['Na prática',2],['Seu espaço',8],['Equipamento',14],['Como você aprende',10],['Ritmo inicial',15]];
    rows.forEach(([key,i])=>{
      const line=el(sheet,'div','');el(line,'span','',key);el(line,'strong','',answer(i));
    });
    if(result){
      const tip=el(p,'div','b-tip');
      el(tip,'strong','',['Seu primeiro registro','Uma dúvida por vez','Um jeito de retomar'][picks[23]]);
      el(tip,'p','',[story.notes[7].variants[picks[22]].text,'Comece pela demonstração. Observe '+answer(9).toLocaleLowerCase('pt-BR')+' antes de passar para o próximo movimento.',story.notes[4].variants[picks[12]].text][picks[23]]);
      if(picks[23]===1)el(tip,'p','','Seu jeito de aprender · '+answer(10));
    }
    review(p);next(p,result?'Ver o programa de 4 semanas':'Ajustar minha semana');
  }
  function product(p){
    const hero=el(p,'div','b-hero');
    image(hero,focus());
    const wrap=el(hero,'div','b-pitch');
    label(wrap,'Programa de 4 semanas');
    heading(wrap,offer.name);
    el(wrap,'div','b-goal',answer(0)+' · '+answer(16)+' por semana');
    el(p,'p','b-para',offer.copy);
    if(!slots.length)slots=suggestedDays();
    const demo=el(p,'div','b-sample');
    label(demo,'Seu calendário');
    el(demo,'strong','',slots.map(i=>days[i].slice(0,3)).join(' · ')+'   /   '+answer(17)+'   /   '+answer(18));
    el(demo,'p','',q.applications[focus()]);
    el(demo,'small','','Detalhe a observar · '+answer(9));
    const target=el(p,'div','b-sell');
    action(target,'Ver a oferta',()=>{buy.focus({preventScroll:true});buy.scrollIntoView({block:'center'});},'b-jump');
    el(p,'h3','b-sub','Seu mês de treino');
    const weeks=el(p,'div','b-weeks');
    story.weeks.forEach((item,i)=>{
      const row=el(weeks,'div','');el(row,'span','b-num',pad(i+1));
      const text=el(row,'div','');el(text,'strong','',item.title);el(text,'p','',item.text);
    });
    const deal=el(p,'div','b-deal');label(deal,'Programa digital');
    el(deal,'h3','b-sub',offer.name);
    if(q.features?.length)el(deal,'p','',q.features.join('  ·  '));
    if(Number.isFinite(offer.price)){
      const price=new Intl.NumberFormat('pt-BR',{style:'currency',currency:q.master.currency}).format(offer.price);
      el(deal,'div','b-price',price);if(q.master.singlePayment)el(deal,'span','','Pagamento único');
    }
    const buy=action(deal,'Simular inscrição',()=>{
      buy.hidden=true;done.hidden=false;done.focus();
    },'j-cta');
    const done=el(deal,'div','b-done','Fim da simulação. Nenhuma compra foi feita e nenhum dado foi enviado.');
    done.hidden=true;done.tabIndex=-1;done.setAttribute('role','status');
    el(deal,'small','','Prévia privada · Sem cobrança');
    el(p,'h3','b-sub','Dúvidas frequentes');
    story.faq.forEach(item=>{
      const d=el(p,'details','b-list');el(d,'summary','',item.title);el(d,'p','',item.text);
    });
    button(p,'q-restart','Refazer o quiz',()=>{picks=[];editing=0;slots=[];go(1);});
  }
  function draw(move){
    root.replaceChildren();root.dataset.step=String(current);
    const head=el(root,'div','b-head');
    if(current>1||editing){const b=button(head,'q-back','',back);icon(b,'back');b.setAttribute('aria-label',editing?'Cancelar alteração':'Voltar');}
    const logo=el(head,'div','b-logo');el(logo,'i','');el(logo,'span','',q.brand||'Calistenia');
    const counter=el(head,'div','b-count');el(counter,'b','',pad(current));el(counter,'span','',' / 38');
    const meter=el(root,'div','b-track');el(meter,'div','').style.width=current/38*100+'%';
    const {ask,note:index,chapter}=steps[current-1];
    const p=el(root,'div','b-main'+(ask===0?' b-cover':current===38?' b-product':''));
    if(ask>=0)question(p,ask,chapter);
    else if(index>=0)note(p,index);
    else if(current===38)product(p);
    else summary(p,current===37);
    if(move){
      p.querySelector('h2').focus({preventScroll:true});
      const top=root.getBoundingClientRect().top;
      if(top<0||top>innerHeight*.22)root.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  root.classList.add('b40');root.lang='pt-BR';draw(false);
  return {preview(index,stage=37){
    if(index===null){
      if(!saved)return;
      ({current,picks,editing,slots}=saved);saved=null;draw(true);return;
    }
    if(!Number.isInteger(index)||index<0||index>=profiles.length||!Number.isInteger(stage)||stage<1||stage>38)return;
    saved??={current,picks,editing,slots};editing=0;slots=[];
    picks=questions.map(x=>x.keys.indexOf(index+1));go(stage);
  }};
}


function journeyPlay(root,q,steps){
  const {questions,profiles,brand,story,offer}=q;
  const picks=[];
  let current=1,editing=0;
  root.classList.add('q-master','q-journey');
  root.lang='pt-BR';
  const labels=['Prioridade','Experiência','Objetivo','Ponto de partida','Desafio','Situação','Foco','Frequência','Espaço','Demonstração','Aprendizado','Rotina','Retomada','Motivação','Logística','Ritmo','Dias','Tempo','Período','Organização','Imprevistos','Lembrete','Progresso','Confiança'];
  const el=(parent,type,cls,text)=>{
    const v=document.createElement(type);v.className=cls;
    if(text!=null)v.textContent=text;
    parent.append(v);return v;
  };
  const btn=(p,c,label,action)=>{
    const b=el(p,'button',c,label);b.type='button';b.onclick=action;return b;
  };
  const photo=(p,n)=>{
    const src=q.photos?.[n]||q.photos?.[0];
    if(!/^data:image\/(?:png|jpeg|webp);base64,/i.test(src||''))return;
    const img=el(p,'img','j-photo');img.alt='';img.src=src;
  };
  function winner(){
    if(story.edition===2)return picks[0]??0;
    const votes=picks.map((v,i)=>questions[i].keys[v]-1);
    const counts=profiles.map((_,index)=>votes.filter(x=>x===index).length);
    return votes.find(i=>counts[i]===Math.max(...counts));
  }
  function reflect(parent,indices){
    const group=el(parent,'dl','j-choices');
    for(const i of indices){
      if(!Number.isInteger(picks[i]))continue;
      const row=el(group,'div','');
      el(row,'dt','',labels[i]);
      el(row,'dd','',questions[i].options[picks[i]]);
    }
  }
  function review(p){
    const box=el(p,'details','j-review');
    el(box,'summary','', 'Revisar minhas '+picks.length+' respostas');
    picks.forEach((v,i)=>{
      const row=el(box,'div','j-choice');
      const text=el(row,'div','');
      el(text,'small','',questions[i].text);
      el(text,'strong','',questions[i].options[v]);
      btn(row,'j-edit','Alterar',()=>{
        editing=current;
        go(steps.find(x=>x.ask===i).step);
      }).setAttribute('aria-label','Alterar resposta de '+questions[i].text);
    });
  }
  let stopVsl=()=>{};
  function presentation(parent,index){
    const narration=q.narrations?.[index];
    const lines=q.vsl.paths[index].map(s=>s.replace(/\{\{?\s*(?:nome|name)\s*\}?\}/gi,'você'));
    const narrated=typeof narration?.src==='string'&&narration.src.startsWith('data:audio/mpeg;base64,')&&
      Array.isArray(narration.times)&&narration.times.length===lines.length&&
      narration.times.every((t,i,a)=>Number.isFinite(t)&&(i?t>a[i-1]:t===0));
    const media=narrated?narration:q.videos?.[index];
    const box=el(parent,'section','j-vsl');
    box.setAttribute('aria-label','Apresentação · '+profiles[index].name);
    const screen=el(box,'div','j-screen');
    let clip,timer,scene=0,active=false,voice,ended=false,detached=false,frame=0;
    const film=media?.src?.startsWith('data:video/mp4;base64,')&&media.times?.length===lines.length;
    const timeline=el(box,'div','j-timeline');
    const controls=el(box,'div','j-player');
    const previous=btn(controls,'j-prev-scene','‹',()=>seek(scene-1));
    previous.setAttribute('aria-label','Cena anterior');
    const play=btn(controls,'j-play','Reproduzir',()=>active?pause():start());
    const next=btn(controls,'j-next-scene','›',()=>seek(scene+1));
    next.setAttribute('aria-label','Próxima cena');
    const counter=el(controls,'span','j-scene-index');
    const caption=el(box,'p','j-scene-text');
    caption.setAttribute('aria-live','polite');
    const transcript=el(box,'details','j-transcript');
    el(transcript,'summary','','Ler transcrição');
    lines.forEach(line=>el(transcript,'p','',line));
    function label(){
      play.textContent=active?'Pausar':ended?'Rever':'Reproduzir';
      previous.disabled=scene===0;next.disabled=scene===lines.length-1;
      counter.textContent='Cena '+(scene+1)+' de '+lines.length;
      if(caption.textContent!==lines[scene])caption.textContent=lines[scene];
    }
    function pause(){
      active=false;clearTimeout(timer);
      if(clip&&!clip.paused)clip.pause();
      if(voice){voice.onend=voice.onerror=null;voice=null;window.speechSynthesis.cancel()}
      label();
    }
    function seek(i){
      if(i<0||i>=lines.length)return;
      pause();scene=i;ended=false;
      if(clip)clip.currentTime=media.times[i]+0.03;
      label();
    }
    function timed(){
      const delay=Math.max(4300,lines[scene].split(/\s+/).length*415+900);
      const advance=()=>{
        if(!active||detached)return;
        pause();
        if(scene===lines.length-1){ended=true;label();return}
        scene++;start();
      };
      const speech=window.speechSynthesis;
      const local=!q.narrations&&speech?.getVoices?.().find(v=>v.localService&&/^pt[-_]BR/i.test(v.lang));
      if(local&&window.SpeechSynthesisUtterance){
        voice=new window.SpeechSynthesisUtterance(lines[scene]);voice.voice=local;voice.lang=local.lang;
        voice.onend=advance;
        voice.onerror=()=>{clearTimeout(timer);timer=setTimeout(advance,delay)};
        timer=setTimeout(advance,delay*2+4000);
        speech.speak(voice);
      }else timer=setTimeout(advance,delay);
    }
    function start(){
      if(detached||!root.isConnected)return;
      if(ended)seek(0);
      active=true;label();
      if(clip)clip.play().catch(e=>{if(!detached&&clip&&active&&e.name!=='AbortError')fallback()});
      else timed();
    }
    function fallback(){
      const resume=active;
      pause();
      if(clip){release();clip.remove();clip=null}
      timeline.hidden=true;screen.replaceChildren();photo(screen,index);box.classList.remove('j-has-clip','j-narrated');
      if(q.narrations&&!q.silent){
        const msg=el(screen,'small','j-note','Narração indisponível para este perfil. Você pode acompanhar pelo texto.');
        msg.setAttribute('role','status');
      }
      if(resume&&!narrated)start();
    }
    function release(){
      cancelAnimationFrame(frame);
      clip.onerror=clip.onplay=clip.onpause=clip.ontimeupdate=clip.onended=clip.onloadedmetadata=clip.onseeked=null;
      clip.removeAttribute('src');clip.load();
    }
    // Keep the full line available to assistive technologies. Only the visual
    // caption changes word by word, using the audio clock even after a seek.
    function subtitles(){
      box.classList.add('j-narrated');
      const poster=el(screen,'div','j-poster');
      photo(poster,index);
      const portrait=poster.firstElementChild;
      const motion=window.matchMedia('(prefers-reduced-motion: no-preference)');
      const words=Array.isArray(media.words)?media.words.filter(w=>typeof w?.text==='string'&&w.text.trim()&&
        Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>w.start):[];
      const track=el(screen,'div','j-cues');
      track.setAttribute('aria-hidden','true');
      const cues=lines.map((line,i)=>{
        const start=media.times[i],end=media.times[i+1]??Infinity;
        const speech=words.filter(w=>w.start>=start&&w.start<end);
        const plain=text=>text.normalize('NFC').replace(/\s/gu,'').toLowerCase();
        if(!speech.length||plain(speech.map(w=>w.text).join(''))!==plain(line))
          return [{start,phrase:[{text:line}]}];
        const groups=[];
        // Break at punctuation or before a preposition where possible.
        const join=/^(?:a|o|as|os|um|uma|e|ou|pra|para|que|do|da|dos|das|ao|aos|em|de|na|no|com|se|por)$/iu;
        for(let from=0;from<speech.length;){
          let until=from,length=0;
          while(until<speech.length&&length<35){
            const w=speech[until++].text;length+=w.length+1;
            if(/[.!?]$/.test(w)||length>=20&&/[,;:]$/.test(w))break;
          }
          if(speech.length-until<3)until=speech.length;
          else while(until>from+2&&join.test(speech[until-1].text))until--;
          groups.push({start:speech[from].start,phrase:speech.slice(from,until)});
          from=until;
        }
        return groups;
      });
      let shown,lit;
      return ()=>{
        const sec=clip.currentTime;
        if(portrait&&Number.isFinite(clip.duration)&&clip.duration>0){
          const scale=1+.06*(sec/clip.duration);
          portrait.style.transform=motion.matches?'scale('+scale.toFixed(4)+')':'none';
        }
        const cue=cues[scene].findLast(c=>c.start<=sec)||cues[scene][0];
        if(cue!==shown){
          track.replaceChildren();
          for(const word of cue.phrase){
            if(track.firstChild)track.append(' ');
            el(track,'span','',word.text.trim());
          }
          shown=cue;
        }
        const next=sec>0?track.children[cue.phrase.findIndex(w=>w.start<=sec&&sec<w.end)]:null;
        if(next!==lit){lit?.classList.remove('j-spoken');next?.classList.add('j-spoken');lit=next}
      };
    }
    if(film||narrated){
      clip=el(screen,narrated?'audio':'video',narrated?'j-audio':'j-film');
      clip.playsInline=true;clip.preload='auto';
      const update=narrated?subtitles():null;
      const clock=sec=>Math.floor(sec/60)+':'+String(Math.floor(sec%60)).padStart(2,'0');
      const scrub=el(timeline,'input','j-scrub');
      scrub.type='range';scrub.min='0';scrub.max='1';scrub.value='0';scrub.step='0.05';scrub.disabled=true;
      scrub.setAttribute('aria-label',narrated?'Posição da narração':'Posição do vídeo');
      const time=el(timeline,'span','j-time','0:00');
      function sync(){
        if(!clip||!isFinite(clip.duration)||clip.duration<=0)return;
        scrub.disabled=false;scrub.max=String(clip.duration);scrub.value=String(clip.currentTime);
        const read=clock(clip.currentTime)+' / '+clock(clip.duration);
        scrub.setAttribute('aria-valuetext',read);time.textContent=read;
      }
      scrub.oninput=()=>{if(clip){ended=false;clip.currentTime=Number(scrub.value);sync();label()}};
      const mute=btn(timeline,'j-mute','Silenciar',()=>{
        if(!clip)return;
        clip.muted=!clip.muted;
        mute.textContent=clip.muted?'Ativar som':'Silenciar';
      });
      screen.onclick=()=>active?pause():start();
      clip.onloadedmetadata=sync;
      clip.setAttribute('aria-label',(narrated?'Narração de ':'Vídeo para ')+profiles[index].name);
      box.classList.add('j-has-clip');
      function tick(){
        if(!active||!clip||detached)return;
        if(document.hidden||!box.getClientRects().length){pause();return}
        syncScene();
        frame=requestAnimationFrame(tick);
      }
      clip.onplay=()=>{
        active=true;ended=false;label();
        if(narrated){cancelAnimationFrame(frame);tick()}
      };
      clip.onpause=()=>{active=false;cancelAnimationFrame(frame);label()};
      clip.onended=()=>{active=false;ended=true;label()};
      function syncScene(){
        if(detached||!clip)return;
        const at=media.times.reduce((a,t,i)=>clip.currentTime>=t?i:a,0);
        if(at!==scene){scene=at;label()}
        update?.();
      }
      clip.onseeked=clip.ontimeupdate=()=>{sync();syncScene()};
      clip.onerror=fallback;
      clip.src=media.src;
      syncScene();
    }else fallback();
    label();
    function leave(){pause()}
    function visibility(){if(document.hidden)leave()}
    const observer=new MutationObserver(()=>{if(!box.isConnected)dispose()});
    function dispose(){
      if(detached)return;
      detached=true;observer.disconnect();pause();
      if(clip)release();
      window.removeEventListener('pagehide',leave);
      document.removeEventListener('visibilitychange',visibility);
    }
    observer.observe(document.body,{childList:true,subtree:true});
    window.addEventListener('pagehide',leave);
    document.addEventListener('visibilitychange',visibility);
    stopVsl=dispose;
  }

  function go(step){
    current=step;
    draw(true);
  }
  function draw(focus){
    stopVsl();stopVsl=()=>{};
    const {ask,note,reflect:previous,chapter}=steps[current-1];
    const sale=current===38,first=current===1,result=current===37;
    root.dataset.step=String(current);
    root.dataset.stage=ask>=0?'question':sale?'offer':result?'result':'editorial';
    root.replaceChildren();
    const header=el(root,'div','j-header');
    const wordmark=el(header,'strong','j-wordmark');
    el(wordmark,'i','').setAttribute('aria-hidden','true');
    el(wordmark,'span','',brand||'CALISTENIA');
    const label=el(header,'span','j-count');
    el(label,'span','',chapter);
    el(label,'b','',String(current).padStart(2,'0')+' / 38');
    const progress=el(root,'progress','q-bar');
    progress.max=38;progress.value=current;progress.setAttribute('aria-label','Etapa '+current+' de 38');
    const body=el(root,'div','j-body');
    let title;
    const titleOf=text=>{title=el(body,'h3','q-title',text);title.tabIndex=-1};
    const prose=text=>el(body,'p','j-text',text);
    const kicker=text=>el(body,'div','j-kicker',text);
    const foot=el(root,'div','q-nav');
    if(!first||editing)btn(foot,'q-back','Voltar',()=>{
      if(editing){const step=editing;editing=0;go(step)}else go(current-1)
    });
    const forward=name=>btn(foot,'q-next',name,()=>go(current+1));
    if(ask>=0){
      if(first){
        const hero=el(body,'div','j-hero');
        photo(hero,0);
        el(hero,'span','','Calistenia  /  40+');
        if(q.title!==questions[0].text)el(body,'h2','j-headline',q.title);
        prose(q.intro);
      }else kicker('Pergunta '+(ask+1)+' de '+questions.length);
      const item=questions[ask];
      titleOf(item.text);
      const box=el(body,'div','q-options');
      const next=btn(foot,'q-next',editing?'Salvar alteração':current===36?'Ver meu perfil':'Continuar',()=>{
        if(editing){const step=editing;editing=0;picks[ask]=choice;go(step);return}
        picks[ask]=choice;go(current+1);
      });
      let choice=picks[ask];
      next.disabled=choice==null;
      item.options.forEach((opt,i)=>{
        const b=btn(box,'q-option',null,()=>{
          choice=i;next.disabled=false;
          for(const button of box.children)button.setAttribute('aria-pressed',String(b===button));
        });
        b.setAttribute('aria-pressed',String(choice===i));
        el(b,'span','j-letter',String.fromCharCode(65+i)).setAttribute('aria-hidden','true');
        el(b,'span','q-option-label',opt);
      });
      if(first)el(body,'small','j-note','24 perguntas em 38 etapas. As respostas ficam só nesta tela.');
    }else if(note>=0){
      const base=story.notes[note],card=base.variants?.[picks[base.anchor]]||base;
      if([4,11,18,23,35].includes(current))photo(body,{4:1,11:2,18:0,23:1,35:2}[current]);
      kicker(current===33?'Sua agenda':'De acordo com suas escolhas');
      titleOf(card.title);
      reflect(body,previous);
      prose(card.text);
      if(current===18||current===34){
        const i=winner(),block=el(body,'div','j-stripe');
        el(block,'small','','Prioridade até aqui');
        el(block,'strong','',profiles[i].name);
      }
      forward(current===35?'Última pergunta':'Continuar');
    }else if(current===32){
      kicker('Antes de seguir');
      titleOf('Confira o que combina com você');
      reflect(body,[0,6,15,22]);
      prose('Se algo mudou, ajuste suas escolhas. A recomendação acompanha as suas respostas.');
      review(body);forward('Ver minha semana');
    }else if(result){
      const p=profiles[winner()];
      kicker('Seu ponto de partida');
      titleOf(p.name);
      if(q.vsl)presentation(body,winner());
      prose(p.description);
      reflect(body,[0,15,17,23]);
      review(body);forward(q.vsl?.cta||'Conhecer o programa');
    }else if(sale){
      const id=winner();
      const hero=el(body,'div','j-hero');
      photo(hero,q.photos?.length>2?2:0);
      el(hero,'span','','Calistenia  /  40+');
      kicker('Programa digital');
      titleOf(offer.name);prose(offer.copy);
      const priceText=Number.isFinite(offer.price)?new Intl.NumberFormat(q.master.locale,{style:'currency',currency:q.master.currency}).format(offer.price):null;
      const price=p=>{
        if(priceText){
          const line=el(p,'div','j-row');
          el(line,'strong',p===body?'q-price':'j-price',priceText);
          el(line,'span','',q.master.singlePayment?'Pagamento único':'Valor do programa');
        }
      };
      price(body);
      btn(body,'j-cta','Ver a proposta para mim  ↓',()=>{
        close.focus({preventScroll:true});close.scrollIntoView({block:'center'});
      });
      const wrap=el(body,'div','j-stripe qm-usage');
      el(wrap,'small','','Para o seu perfil');
      el(wrap,'strong','',profiles[id].name);
      el(wrap,'p','',q.applications[id]);
      if(q.features?.length){
        el(body,'h4','j-heading','O que você recebe');
      const features=el(body,'div','j-features');
      for(const [i,x] of q.features.entries()){
        const row=el(features,'div','');el(row,'span','','0'+(i+1));el(row,'b','',x);
      }
      }
      el(body,'h4','j-heading','Semana a semana');
      story.weeks.forEach((week,i)=>{
        const row=el(body,'div','j-week');
        el(row,'span','',String(i+1).padStart(2,'0'));
        const txt=el(row,'div','');
        el(txt,'strong','',week.title);
        el(txt,'p','',week.text);
      });
      el(body,'h4','j-heading','Dúvidas frequentes');
      story.faq.forEach(row=>{
        const d=el(body,'details','j-faq');
        el(d,'summary','',row.title);el(d,'p','',row.text);
      });
      const close=el(body,'div','j-order');close.tabIndex=-1;
      el(close,'small','','Resumo da oferta');
      el(close,'strong','',offer.name);
      price(close);
      const preview=btn(close,'j-cta','Simular minha inscrição',()=>{
        preview.hidden=true;confirm.hidden=false;
        confirm.focus({preventScroll:true});confirm.scrollIntoView({block:'nearest'});
      });
      const confirm=el(close,'div','j-confirm','Simulação concluída. Nenhum cadastro foi criado e nenhum valor foi cobrado.');
      confirm.tabIndex=-1;confirm.hidden=true;confirm.setAttribute('role','status');
      el(close,'div','j-fine','Prévia privada · Pagamento desativado');
      btn(foot,'q-restart','Refazer quiz',()=>{picks.length=0;go(1)});
    }
    if(focus){
      title.focus({preventScroll:true});
      root.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  draw(false);
  if(q.vsl){
    let saved;
    return {preview(index){
      if(index===null){
        if(!saved)return;
        current=saved.current;editing=saved.editing;
        picks.splice(0,picks.length,...saved.picks);saved=null;
        draw(true);return;
      }
      if(!Number.isInteger(index)||index<0||index>=profiles.length)return;
      saved??={current,editing,picks:picks.slice()};
      editing=0;
      picks.splice(0,picks.length,...questions.map(x=>x.keys.indexOf(index+1)));
      go(37);
    }};
  }
}

function masterPlay(root,q,scope='',hero=''){
  const m=q.master,locale=m.locale,n=q.questions.length,offline=document.body.id==='quiz-page';
  const labels={
    pt:['perguntas','Começar','Pergunta','de','Continuar','Ver resultado','Voltar','Para o seu dia','Seu resultado','Conferir escolhas','Ver oferta','Refazer quiz','Oferta','Voltar ao resultado','Ir ao checkout','Agora não','Sem checkout vinculado. Esta prévia não realiza compras.','Sua primeira escolha','Mudar resposta','Recomeçar','Abrir o pagamento em outra aba','Ao refazer, suas respostas serão apagadas.','pergunta'],
    es:['preguntas','Empezar','Pregunta','de','Continuar','Ver resultado','Volver','Para tu día','Tu resultado','Revisar respuestas','Ver oferta','Repetir el cuestionario','Oferta','Volver al resultado','Ir al pago','Ahora no','Esta vista previa no admite compras.','Tu primera elección','Cambiar respuesta','Reiniciar','Abrir el pago en otra pestaña','Al reiniciar se eliminarán tus respuestas.','pregunta'],
    en:['questions','Get started','Question','of','Continue','See my result','Back','A tip for you','Your result','Review answers','View offer','Retake quiz','Offer','Back to result','Go to checkout','Not now','No checkout connected. Purchases are disabled in this preview.','Your first choice','Change answer','Start over','Open payment in a new tab','Starting over clears your answers.','question']
  };
  const l=labels[locale.slice(0,2)]||labels.pt;
  const first=()=>q.questions[0].keys[picks[0]]-1;
  const question=i=>i===1&&q.branches&&first()>0?q.branches[first()-1]:q.questions[i];
  let page=-1,picks=[],seen=new Set(),journey;
  const theme=/^#[a-f\d]{6}$/i.test(m.accent)?m.accent:'#14594c';
  const rgb=theme.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  const light=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179;
  root.style.setProperty('--q-tint',theme);
  root.style.setProperty('--q-inverse',light?'#000':'#fff');
  root.style.setProperty('--q-ink',light?'#172624':theme);
  root.dataset.font=m.font;
  root.dataset.template=m.type;
  root.classList.add('q-master');
  root.lang=locale;
  // No names or free-form answers. Session-only indexes; a new revision, run
  // or account receives its own key. Health-related briefs stay in memory.
  const fingerprint=JSON.stringify([scope,q.title,q.questions,q.branches,q.profiles,q.insights,q.offer,q.applications,m]);
  let hash=2166136261;
  for(let i=0;i<fingerprint.length;i++)hash=Math.imul(hash^fingerprint.charCodeAt(i),16777619);
  const key='orbita.quiz.v2.'+(hash>>>0).toString(36);
  const path=[-1,...q.questions.flatMap((_,i)=>i===2&&q.insights?[i,'tip']:[i]),n,...(q.offer?[n+1]:[])];
  function store(){
    if(m.sensitive)return;
    try{
      if(page<0&&!picks.length)sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify({page,picks,seen:[...seen],journey,ts:Date.now()}));
    }catch{}
  }
  if(!m.sensitive)try{
    const d=JSON.parse(sessionStorage.getItem(key));
    if(d&&Date.now()-d.ts<6*3600000&&d.ts<=Date.now()&&path.includes(d.page)&&Array.isArray(d.picks)&&
       d.picks.length<=n&&d.picks.length>=(d.page==='tip'?3:Math.min(n,d.page))){
      for(const [i,v] of d.picks.entries()){
        if(!Number.isInteger(v)||v<0||v>=question(i).options.length)throw Error();
        picks.push(v);
      }
      if(typeof d.journey==='string'&&/^[0-9a-f-]{36}$/.test(d.journey))journey=d.journey;
      if(Array.isArray(d.seen))seen=new Set(d.seen);
      page=d.page;
    }
  }catch{picks=[];page=-1}
  function emit(name){
    if(!m.events||m.sensitive||!offline)return;
    journey ||= crypto.randomUUID();
    const step=path.indexOf(page),event=name+'.'+step;
    if(seen.has(event))return;
    seen.add(event);
    const detail={name,step,variant:m.variant,eventId:journey+'.'+event};
    window.dispatchEvent(new CustomEvent('orbita:quiz',{detail}));
    store();
  }
  if(m.events&&!m.sensitive&&offline)window.addEventListener('pagehide',()=>{
    if(page<n||page==='tip')emit('step_exit');
  });
  function el(parent,tag,cls,text){
    const node=document.createElement(tag);
    node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  function btn(parent,cls,text,onclick){
    const b=el(parent,'button',cls,text);
    b.type='button';b.onclick=onclick;
    return b;
  }
  function go(next){page=next;store();show()}
  function move(by){go(path[path.indexOf(page)+by])}
  function reset(){picks=[];seen.clear();journey=null;go(0)}
  function winning(limit=n){
    const points=picks.slice(0,limit).map((opt,i)=>question(i).keys[opt]-1);
    const totals=q.profiles.map((_,i)=>points.filter(x=>x===i).length);
    const high=Math.max(...totals);
    return points.find(i=>totals[i]===high);
  }
  function visual(parent,cover=false){
    if(m.cover===false)return;
    const supplied=q.photos?.[0];
    const src=/^data:image\/(?:png|jpeg|webp);base64,/i.test(supplied||'')?supplied:cover&&hero;
    if(src){
      const img=el(parent,'img','qm-art');
      img.alt='';img.src=src;return;
    }
    // Original, fixed vector illustration. No model-supplied markup.
    const art=el(parent,'div','qm-art');
    art.setAttribute('aria-hidden','true');
    art.innerHTML='<svg viewBox="0 0 520 146" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" fill="none"><rect width="520" height="146" fill="currentColor" opacity=".10"/><circle cx="375" cy="52" r="32" fill="#E7A56A"/><path d="M-25 106 Q63 31 187 85 T425 73 Q495 45 540 49 V148 H-25" fill="currentColor" opacity=".28"/><path d="M-6 84 Q80 63 231 117 Q280 132 385 92 T555 76 V150 H-6" fill="currentColor" opacity=".5"/><path d="M-4 127 Q114 100 231 130 T475 116 L530 107 V150 H-4" fill="currentColor"/><path d="M243 151 C228 117 357 113 363 93 C365 88 348 84 344 85 C360 84 372 87 369 94 C365 109 267 122 279 151" fill="#FFF9EA"/><g transform="translate(105 136) rotate(15)" fill="currentColor"><path d="M0 22Q-6-56 22-111" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3-36Q-37-44-36-83Q6-71 3-36M10-69Q-16-93-8-115Q21-87 10-69M0-9Q-40-3-55-37Q-7-41 0-9M1-19Q13-58 43-57Q38-29 1-19M9-60Q32-98 58-92Q40-65 9-60M19-101Q26-131 43-138Q48-116 19-101"/></g></svg>';
  }
  function checkout(){
    if(!m.checkout||!/^https:\/\//i.test(m.checkout))return null;
    try{
      const u=new URL(m.checkout);
      if(u.username||u.password||u.protocol!=='https:')return null;
      if(m.sensitive||!offline)return u;
      const from=new URLSearchParams(location.search);
      for(const k of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id','fbclid','gclid','ttclid']){
        const v=from.get(k);
        if(v&&!u.searchParams.has(k)&&/^[\p{L}\d ._~+-]{1,180}$/u.test(v))u.searchParams.set(k,v);
      }
      return u;
    }catch{return null}
  }
  function show(focus=true){
    root.replaceChildren();
    const start=page===-1,tip=page==='tip',result=page===n,offer=page===n+1;
    const cover=start&&m.sell;
    root.dataset.stage=start?'start':tip?'tip':result?'result':offer?'offer':'question';
    root.toggleAttribute('data-cover',cover);
    if(!cover){
      const head=el(root,'div','q-meta');
      const label=start?(q.brand||n+' '+l[n===1?22:0]):tip?l[7]:result?l[8]:offer?l[12]:l[2]+' '+(page+1)+' '+l[3]+' '+n;
      el(head,'span','q-label',label);
      if(!start||q.brand)el(head,'span','q-detail',start?n+' '+l[n===1?22:0]:q.brand||q.title);
      if(!start){
        const bar=el(root,'progress','q-bar');
        bar.max=n;bar.value=tip?3:Math.min(page+1,n);bar.setAttribute('aria-label',label);
      }
    }
    const body=el(root,'div','q-body');
    if(start&&!cover&&(m.type==='premium'||q.photos?.[0]||m.sensitive))visual(body);
    const heading=el(body,'h3','q-title');heading.tabIndex=-1;
    const foot=el(root,'div','q-nav');
    const back=()=>btn(foot,'q-back',l[6],()=>move(-1));
    if(start){
      heading.textContent=q.title;
      if(cover)visual(body,true);
      else el(body,'p','q-description',q.intro);
      btn(foot,'q-next',l[1],()=>move(1));
    }else if(tip){
      heading.textContent=q.insights[winning(3)];
      back();btn(foot,'q-next',l[4],()=>move(1));
    }else if(result){
      const profile=q.profiles[winning()];
      heading.textContent=profile.name;
      el(body,'p','q-description',profile.description);
      const review=el(body,'details','q-review');
      el(review,'summary','',l[9]);
      picks.forEach((v,i)=>{
        const row=el(review,'div','q-item'),item=question(i);
        el(row,'strong','',item.text);
        el(row,'p','',item.options[v]);
        btn(row,'qm-edit',l[18],()=>go(i));
      });
      back();
      if(q.offer)btn(foot,'q-next q-view-offer',l[10],()=>move(1));
      else btn(foot,'q-next',l[11],reset);
    }else if(offer){
      const {name,copy,price}=q.offer;
      heading.textContent=name;
      const selected=winning();
      el(body,'p','q-description',copy);
      if(q.applications){
        const usage=el(body,'div','qm-usage');
        el(usage,'strong','',q.profiles[selected].name);
        el(usage,'div','',q.applications[selected]);
      }
      if(price!=null)el(body,'strong','q-price',new Intl.NumberFormat(locale,{style:'currency',currency:m.currency}).format(price));
      const url=checkout();
      btn(foot,'q-back',l[13],()=>move(-1));
      if(url){
        const a=el(foot,'a','qm-cta',l[14]+' ↗');
        a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.title=l[20];
        el(body,'p','q-help',url.hostname);
        a.onclick=()=>emit('checkout_click');
      }else{
        el(body,'p','q-help',l[16]);
        btn(foot,'q-next q-restart',l[11],reset);
      }
    }else{
      const item=question(page);
      heading.textContent=item.text;
      const choices=el(body,'div','q-options');
      back();
      const next=btn(foot,'q-next',page===n-1?l[5]:l[4],()=>{emit('step_complete');move(1)});
      next.disabled=picks[page]===undefined;
      item.options.forEach((label,i)=>{
        const b=btn(choices,'q-option',null,()=>{
          // Invalidate subsequent choices if their underlying question changed.
          if(page===0&&q.branches&&item.keys[i]-1!==first())picks.length=0;
          picks[page]=i;
          for(const x of choices.children)x.setAttribute('aria-pressed',String(x===b));
          next.disabled=false;store();
        });
        b.setAttribute('aria-pressed',String(picks[page]===i));
        el(b,'span','q-letter','').setAttribute('aria-hidden','true');
        el(b,'span','q-option-label',label);
      });
    }
    if((result&&q.offer)||(offer&&m.checkout))btn(root,'qm-reset',l[11],reset);
    if(focus){
      heading.focus({preventScroll:true});
      root.scrollIntoView({block:'nearest',behavior:'instant'});
    }
    emit(start?'start_view':result?'result_view':offer?'offer_view':tip?'tip_view':'step_view');
  }
  show(false);
}

function play(root,q,scope){
  if(q.story?.edition===2&&!q.vsl)return trainingPlay(root,q,journeySteps());
  if(q.story&&q.master?.journey===38)return journeyPlay(root,q,journeySteps());
  if(q.master)return masterPlay(root,q,scope,heroIllustration(q));
  let step=-1;
  let invite,decision;
  const answers=[];
  const n=q.questions.length,profile=q.mode==='perfil';
  function tag(name,cls,text,parent=root){
    const node=document.createElement(name);
    node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  function button(area,cls,label,fn){
    const b=tag('button',cls,label,area);
    b.type='button';b.onclick=fn;
    return b;
  }
  function restart(){
    decision=null;
    step=0;answers.length=0;show();
  }
  function show(focus=true){
    invite=null;
    root.replaceChildren();
    const start=step<0,end=step>=n,offer=step>n;
    const head=tag('div','q-meta');
    const label=offer?(decision?'Simulação concluída':'Simulação da oferta'):end?'Seu resultado':
      start?(profile?'Descubra seu perfil':'Teste de conhecimento'):'Pergunta '+(step+1)+' de '+n;
    tag('span','q-label',label,head);
    tag('span','q-detail',start?n+(n===1?' pergunta':' perguntas'):end&&!offer?'Concluído':q.title,head);
    if(!start){
      const progress=tag('progress','q-bar');
      progress.max=n;progress.value=end?n:step+1;progress.setAttribute('aria-label','Progresso');
    }
    const body=tag('div','q-body');
    const heading=tag('h3','q-title','',body);
    heading.tabIndex=-1;
    const foot=tag('div','q-nav');
    if(offer&&decision){
      body.classList.add('q-finish');
      heading.textContent=decision==='accept'?'Você escolheu aceitar a oferta.':'Você escolheu recusar a oferta.';
      tag('p','q-description','A simulação terminou. Nenhuma compra ou cobrança foi realizada.',body);
      foot.classList.add('q-decisions');
      button(foot,'q-revisit','Rever oferta',()=>{decision=null;show()});
      button(foot,'q-next q-restart','Refazer quiz',restart);
    }else if(offer){
      body.classList.add('q-offer');
      heading.textContent=q.offer.name;
      // Keep the original offer in the export. Move standalone calls to
      // action into the buttons and highlight an existing price only once.
      const {copy,price}=q.offer;
      const cta=/\n[ \t]*(Simular compra|Aceitar oferta|Quero (?:o|a|os|as) [\p{L}\p{N} ’'-]{1,42})(?:\s*\n[ \t]*(Não quero|Recusar oferta|Agora não))?\s*$/iu.exec(copy);
      const text=cta&&copy.slice(0,cta.index).trim()?copy.slice(0,cta.index).trimEnd():copy;
      const paragraph=tag('p','q-description q-offer-copy',null,body);
      const inline=price===null?null:Array.from(text.matchAll(/R\$\s*(\d+(?:\.\d{3})*(?:,\d{2})?)(?!\d|[.,]\d)/g))
        .find(m=>Number(m[1].replaceAll('.','').replace(',','.'))===price);
      if(inline){
        paragraph.append(text.slice(0,inline.index));
        tag('strong','q-price q-inline',inline[0],paragraph);
        paragraph.append(text.slice(inline.index+inline[0].length));
      }else{
        paragraph.textContent=text;
        if(price!==null)tag('strong','q-price',new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(price),body);
      }
      tag('p','q-help','Escolha uma opção para simular. Não há compra nem cobrança.',body);
      foot.classList.add('q-decisions');
      button(foot,'q-accept',cta?.[1]||'Aceitar oferta',()=>{decision='accept';show()});
      button(foot,'q-refuse',cta?.[2]||'Recusar oferta',()=>{decision='refuse';show()});
      button(foot,'q-decline','Voltar ao resultado',()=>{step=n;show()});
    }else if(start){
      heading.textContent=q.title;
      tag('p','q-description',q.intro,body);
      button(foot,'q-next','Iniciar quiz',()=>{step=0;show()});
    }else if(!end){
      const question=q.questions[step];
      heading.textContent=question.text;
      const choices=tag('div','q-options',null,body);
      const next=button(foot,'q-next',step===n-1?'Ver resultado':'Continuar',()=>{step++;show()});
      next.disabled=answers[step]===undefined;
      for(const [j,option] of question.options.entries()){
        const b=button(choices,'q-option',null,()=>{
          answers[step]=j;
          for(const el of choices.children)el.setAttribute('aria-pressed',String(el===b));
          next.disabled=false;
        });
        b.setAttribute('aria-pressed',String(answers[step]===j));
        tag('span','q-letter',String.fromCharCode(65+j),b).setAttribute('aria-hidden','true');
        tag('span','q-option-label',option,b);
      }
      foot.prepend(button(foot,'q-back','Voltar',()=>{step--;show()}));
    }else{
      if(profile){
        const picks=answers.map((a,i)=>q.questions[i].keys[a]-1);
        const counts=q.profiles.map((_,k)=>picks.filter(p=>p===k).length);
        const max=Math.max(...counts);
        const winner=picks.slice().reverse().find(k=>counts[k]===max);
        const result=q.profiles[winner];
        heading.textContent=result.name;
        tag('p','q-description',result.description,body);
        if(counts.filter(c=>c===max).length>1)tag('p','q-help','Houve empate. Valeu a última escolha entre os perfis empatados.',body);
        invite=()=>{
          const box=tag('div','q-invite',null,body);
          tag('span','','Conheça a oferta para o perfil “'+result.name+'”.',box);
          button(box,'q-view-offer','Ver oferta',()=>{step=n+1;show()});
          const review=body.querySelector('.q-review');
          if(review)review.before(box);
        };
        if(q.offer)invite();
      }else{
        const correct=answers.filter((a,i)=>a+1===q.questions[i].answer).length;
        heading.textContent='Você acertou '+correct+' de '+n;
      }
      const review=tag('details','q-review',null,body);
      tag('summary','',profile?'Conferir escolhas':'Ver gabarito comentado',review);
      q.questions.forEach((question,i)=>{
        const row=tag('div','q-item',null,review);
        tag('strong','',(i+1)+'. '+question.text,row);
        tag('p','','Sua escolha · '+question.options[answers[i]],row);
        if(profile)tag('p','q-help',q.profiles[question.keys[answers[i]]-1].name,row);
        else{
          tag('p','q-correct','Correta · '+question.options[question.answer-1],row);
          tag('p','',question.explanation,row);
        }
      });
      button(foot,'q-back','Voltar',()=>{step--;show()});
      button(foot,'q-next','Refazer quiz',restart);
    }
    if(focus){
      heading.focus({preventScroll:true});
      root.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
  show(false);
  // The user can already be answering or checking their result when
  // the later funnel stage finishes. Never replay or reset that progress.
  if(profile&&!q.offer)return next=>{
    if(!next.offer||q.offer)return;
    q=next;
    invite?.();
  };
}
function exportHtml(q){
  if(q.master?.cover===false&&!q.story&&q.photos){
    q={...q};
    delete q.photos;
  }
  if(Array.isArray(q.narrations)){
    // Never include provider metadata or a superseded movie in a voice export.
    const narrations=q.vsl.paths.map((lines,i)=>{
      const a=q.narrations[i];
      if(typeof a?.src!=='string'||!a.src.startsWith('data:audio/mpeg;base64,')||
        !Array.isArray(a.times)||a.times.length!==lines.length||
        !a.times.every((t,i,all)=>Number.isFinite(t)&&(i?t>all[i-1]:t===0)))return null;
      const words=Array.isArray(a.words)?a.words.filter(w=>typeof w?.text==='string'&&Number.isFinite(w.start)&&
        Number.isFinite(w.end)&&w.end>=w.start).map(({text,start,end})=>({text,start,end})):[];
      return {src:a.src,times:a.times,words};
    });
    q={...q,narrations,videos:q.videos?.map((v,i)=>narrations[i]?null:v)};
  }
  const data=JSON.stringify(q).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const css=document.getElementById('orbita-quiz-styles').textContent;
  const renderer=q.story?.edition===2&&!q.vsl?trainingPlay:q.story?journeyPlay:q.master?masterPlay:play;
  const parameters=q.story?','+JSON.stringify(journeySteps()):q.master?', "",'+JSON.stringify(heroIllustration(q)):'';
  return '<!doctype html><html lang="'+(q.master?.locale||'pt-BR')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; font-src data:; img-src data:; media-src data:; base-uri \'none\'; form-action \'none\'">'+
    '<title>Quiz</title><style>'+css+'</style><body id="quiz-page"><main class="orb-quiz"></main><script>'+
    'const quiz='+data+';document.title=quiz.title;('+renderer.toString()+')(document.querySelector("main"),quiz'+parameters+');<\/script></body></html>';
}
function save(q,download){
  const slug=q.title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/-+$/,'');
  download((q.story&&q.vsl?'quiz-vsl-':'quiz-')+(slug||'orbita')+'.html',URL.createObjectURL(new Blob([exportHtml(q)],{type:'text/html;charset=utf-8'})));
}
window.OrbitaQuiz={play,save,withOffer,journeySteps};
})();
