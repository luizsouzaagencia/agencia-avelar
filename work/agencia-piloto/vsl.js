(() => {
'use strict';
// Only presentation fields travel in the downloaded file. No session, chat,
// attachment names or participant answers are part of this object.
function publicOffer(value){
  const valid=(s,max)=>typeof s==='string'&&s.trim()&&[...s].length<=max&&
    !/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]|<[^>]*>|https?:\/\/|www\.|javascript:|data:text\/html/iu.test(s);
  if(!valid(value?.name,110)||!valid(value.copy,2600))return null;
  const {name,copy,price,confirmation}=value;
  return {name,copy,price:Number.isFinite(price)&&price>=0&&price<=1e9&&Math.round(price*100)/100===price?price:null,
    ...(valid(confirmation,2600)?{confirmation}:{})};
}
function material(q){
  const {title,intro,profiles,questions,vsl}=q;
  let checkout=null;
  try{
    const u=new URL(vsl.checkout);
    if(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&
       !/^[.\d]+$|\.(?:local|localhost|internal)$/i.test(u.hostname))checkout=u.href;
  }catch{}
  // The cover precedes the questions. Don't ask for the same choices
  // again if the model repeated the cover invitation at the end of its speech.
  let opening=vsl.opening;
  const invitation=opening.match(/(?:^|(?<=[.!?])\s+)((?:faça|responda|escolha|selecione|comece|inicie)\b[^.!?]*[.!?]?)$/iu);
  if(invitation&&intro.trim().toLowerCase().endsWith(invitation[1].toLowerCase()))
    opening=opening.slice(0,invitation.index).trim()||'Confira sua seleção.';
  const offer=checkout?null:publicOffer(q.offer);
  const narrations=Array.isArray(q.narrations)&&vsl.paths.map((path,i)=>{
    const a=q.narrations[i];
    if(typeof a?.src!=='string'||!a.src.startsWith('data:audio/mpeg;base64,')||
      !Array.isArray(a.times)||![path.length,path.length+1].includes(a.times.length)||
      !a.times.every((t,i,all)=>Number.isFinite(t)&&(i?t>all[i-1]:t===0)))return null;
    const words=Array.isArray(a.words)?a.words.filter(w=>typeof w?.text==='string'&&Number.isFinite(w.start)&&
      Number.isFinite(w.end)&&w.end>=w.start).map(({text,start,end})=>({text,start,end})):[];
    return {src:a.src,times:a.times,words};
  });
  return {title,intro,...(offer?{offer}:{}),profiles:profiles.map(({name,description})=>({name,description})),
    questions:questions.map(({text,options,keys})=>({text,options,keys})),
    ...(narrations?{narrations,silent:q.silent===true}:{}),
    photos:(q.photos||[]).filter(src=>typeof src==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(src)),
    vsl:{opening,paths:vsl.paths,cta:vsl.cta,checkout}};
}
// Self-contained so the HTML export can run fully offline.
function presentation(root,q){
  let name='',index=0,scene=0,selected=0,tied=false,voiceEnabled=false,stop=()=>{};
  const answers=[],n=q.questions.length;
  const speech=window.speechSynthesis;
  function localVoice(){
    try{
      const available=speech?.getVoices().filter(v=>v.localService===true&&/^pt(?:[-_]|$)/i.test(v.lang))||[];
      return available.find(v=>/^pt[-_]br$/i.test(v.lang))||available[0];
    }catch{return null}
  }
  function node(tag,cls,text,parent=root){
    const item=document.createElement(tag);
    item.className=cls;
    if(text!=null)item.textContent=text;
    parent.append(item);
    return item;
  }
  function button(parent,cls,label,action){
    const item=node('button',cls,label,parent);
    item.type='button';item.onclick=action;return item;
  }
  function personalized(text){
    return text.replace(/\{\{?nome\}?\}/gi,()=>name||'você');
  }
  // Loading a new frame is asynchronous even for cached data URLs. Apply
  // the known orientation before first paint and keep unknown photos whole.
  const orientations=new Map();
  function setPhoto(img,position){
    const key=position%q.photos.length;
    if(img.dataset.photo===String(key))return;
    img.dataset.photo=String(key);
    const shell=img.parentElement;
    shell.classList.toggle('v-wide',orientations.get(key)??true);
    img.onload=()=>{
      const wide=img.naturalWidth>img.naturalHeight;
      orientations.set(key,wide);
      shell.classList.toggle('v-wide',wide);
    };
    img.src=q.photos[key];
  }
  function frame(state,photo){
    stop();stop=()=>{};
    root.replaceChildren();
    root.dataset.stage=state;
    const shell=node('div','v-frame');
    if(photo!=null&&q.photos.length){
      const img=node('img','v-photo',null,shell);
      img.alt='';
      img.onerror=()=>{img.remove();shell.classList.remove('v-split','v-wide')};
      setPhoto(img,photo);
      shell.classList.add('v-split');
    }
    return node('div','v-body',null,shell);
  }
  function title(body,text,focus=true){
    const h=node('h3','v-title',text,body);
    h.tabIndex=-1;
    if(focus){
      h.focus({preventScroll:true});
      root.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
  function cover(focus=false){
    const body=frame('cover',0);
    const intro=node('div','v-intro',null,body),entry=node('div','v-entry',null,body);
    node('div','v-kicker',n+(n===1?' pergunta':' perguntas')+' · Apresentação personalizada',intro);
    title(intro,q.title,focus);
    node('p','v-description',q.intro,intro);
    const label=node('label','v-field','Como podemos chamar você? (opcional)',entry);
    const input=node('input','v-name',null,label);
    input.type='text';input.maxLength=42;input.value=name;input.autocomplete='off';input.placeholder='Seu primeiro nome';
    node('small','v-note','Seu nome e suas respostas ficam nesta tela.',entry);
    const start=()=>{
      name=input.value.trim().replace(/[\p{C}]/gu,'').replace(/\s+/g,' ');
      index=0;question();
    };
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();start()}};
    button(entry,'v-start v-primary','Iniciar',start);
  }
  function question(){
    const row=q.questions[index],body=frame('question');
    node('div','v-kicker','Pergunta '+(index+1)+' de '+n,body);
    const bar=node('progress','v-progress',null,body);
    bar.max=n;bar.value=index+1;bar.setAttribute('aria-label','Progresso');
    title(body,row.text);
    const options=node('div','v-options',null,body);
    const nav=node('div','v-nav',null,body);
    button(nav,'v-back','Voltar',()=>{if(index===0)cover(true);else{index--;question()}});
    const next=button(nav,'v-next v-primary',index+1===n?'Ver apresentação':'Continuar',()=>{
      if(index+1<n){index++;question();return}
      const picks=answers.map((a,i)=>q.questions[i].keys[a]-1);
      const scores=q.profiles.map((_,j)=>picks.filter(k=>k===j).length);
      const best=Math.max(...scores);
      tied=scores.filter(s=>s===best).length>1;
      selected=picks.reverse().find(k=>scores[k]===best);
      scene=0;player();
    });
    next.disabled=answers[index]===undefined;
    row.options.forEach((option,j)=>{
      const b=button(options,'v-option',option,()=>{
        answers[index]=j;
        for(const el of options.children)el.setAttribute('aria-pressed',String(el===b));
        next.disabled=false;
      });
      b.setAttribute('aria-pressed',String(answers[index]===j));
    });
  }
  function player(){
    const recording=q.narrations?.[selected],path=q.vsl.paths[selected];
    const separate=recording?.times.length===path.length;
    // Names stay in the local greeting. Recorded captions match the neutral
    // wording of the MP3, even when the template originally used {nome}.
    const lines=(separate?path:[q.vsl.opening,...path]).map(recording?
      s=>s.replace(/\{\{?\s*(?:nome|name)\s*\}?\}/gi,'você'):personalized);
    const body=frame('player',scene);
    const kicker=node('div','v-kicker','',body);
    title(body,q.profiles[selected].name);
    body.querySelector('.v-title').classList.add('v-profile');
    if(separate)node('small','v-opening',personalized(q.vsl.opening),body);
    const caption=node('p','v-caption',null,body);
    caption.setAttribute('aria-live','polite');
    const steps=node('div','v-steps',null,body);
    lines.forEach(()=>node('span','',null,steps));
    if(recording){
      const clip=node('audio','v-recording',null,body);
      clip.controls=true;clip.preload='auto';
      clip.setAttribute('aria-label','Narração de '+q.profiles[selected].name);
      const nav=node('div','v-controls',null,body);
      button(nav,'v-back','Voltar',()=>scene?seek(scene-1):question());
      const forward=button(nav,'v-forward v-primary','Avançar',()=>scene===lines.length-1?result():seek(scene+1));
      const note=node('small','v-note','',body);
      note.setAttribute('role','status');
      let rendered=-1,words=[],lit,frame;
      function seek(i){
        if(!clip.error)clip.currentTime=recording.times[i];
        draw(i);
      }
      function draw(i){
        if(i!==rendered){
          scene=rendered=i;
          kicker.textContent=(name?name+' · ':'')+'Cena '+(i+1)+' de '+lines.length;
          for(const [j,bar] of [...steps.children].entries())bar.classList.toggle('v-on',j<=i);
          forward.textContent=i===lines.length-1?'Ver resultado':'Avançar';
          const img=root.querySelector('.v-photo');
          if(img)setPhoto(img,i);
          const next=recording.times[i+1]??Infinity;
          words=recording.words.filter(w=>w.start>=recording.times[i]&&w.start<next);
          const line=lines[i].trim().replace(/\s+/gu,' ');
          caption.textContent='';
          if(words.map(w=>w.text).join(' ')===line){
            for(const word of words){
              if(caption.firstChild)caption.append(' ');
              node('span','',word.text,caption);
            }
          }else caption.textContent=line;
        }
        const active=clip.currentTime>0?caption.children[words.findIndex(w=>w.start<=clip.currentTime&&clip.currentTime<w.end)]:null;
        if(active!==lit){lit?.classList.remove('v-speaking');active?.classList.add('v-speaking');lit=active}
      }
      function sync(){draw(recording.times.reduce((a,t,i)=>clip.currentTime>=t?i:a,0))}
      function tick(){
        if(clip.paused)return;
        if(document.hidden||!body.getClientRects().length){clip.pause();return}
        sync();frame=requestAnimationFrame(tick);
      }
      clip.onplay=()=>{cancelAnimationFrame(frame);tick()};
      clip.onpause=()=>cancelAnimationFrame(frame);
      clip.ontimeupdate=clip.onseeked=sync;
      clip.onerror=()=>{
        clip.hidden=true;
        note.textContent='Narração indisponível. Use os botões para ler as cenas.';
      };
      const pause=()=>clip.pause();
      const hide=()=>{if(document.hidden)pause()};
      const observer=new MutationObserver(()=>{if(!body.isConnected)dispose()});
      function dispose(){
        observer.disconnect();cancelAnimationFrame(frame);pause();
        clip.onerror=clip.onpause=clip.onplay=clip.ontimeupdate=clip.onseeked=null;
        clip.removeAttribute('src');clip.load();
        document.removeEventListener('visibilitychange',hide);
        window.removeEventListener('pagehide',pause);
      }
      document.addEventListener('visibilitychange',hide);
      window.addEventListener('pagehide',pause);
      observer.observe(document.body,{subtree:true,childList:true});
      stop=dispose;draw(0);clip.src=recording.src;
      return;
    }
    const nav=node('div','v-controls',null,body);
    const play=button(nav,'v-play v-primary','Reproduzir',()=>playing?pause():resume());
    const forward=button(nav,'v-forward','Avançar',()=>advance(false));
    const tools=node('div','v-tools',null,body);
    button(tools,'v-back','Voltar',()=>{if(scene===0)question();else{pause();scene--;draw()}});
    const audio=button(tools,'v-voice','Narração',()=>{
      const active=playing;pause();voiceEnabled=!voiceEnabled;voiceLabel();if(active)resume();
    });
    const note=node('small','v-note','',body);
    let playing=false,timer,utterance,remaining=0,started=0;
    function voiceLabel(){
      const ready=!q.narrations&&!!(localVoice()&&window.SpeechSynthesisUtterance);
      if(!ready)voiceEnabled=false;
      audio.hidden=!ready;
      audio.setAttribute('aria-pressed',String(voiceEnabled));
      audio.textContent=voiceEnabled?'Desativar narração':'Ativar narração';
      note.textContent=q.silent?'Apresentação em texto.':ready?'Voz em português deste dispositivo.':q.narrations?
        'Narração indisponível para este perfil. Você pode acompanhar pelo texto.':'Legendas disponíveis. Não há voz local em português.';
    }
    function draw(){
      caption.textContent=lines[scene];
      kicker.textContent=(name?name+' · ':'')+'Cena '+(scene+1)+' de '+lines.length;
      for(const [i,bar] of [...steps.children].entries())bar.classList.toggle('v-on',i<=scene);
      forward.textContent=scene===lines.length-1?'Ver resultado':'Avançar';
      const img=root.querySelector('.v-photo');
      if(img)setPhoto(img,scene);
      remaining=Math.max(4500,lines[scene].split(/\s+/).length*410+1200);
    }
    function pause(){
      clearTimeout(timer);
      if(playing)remaining=Math.max(300,remaining-(performance.now()-started));
      playing=false;play.textContent='Reproduzir';
      if(utterance){
        utterance.onend=utterance.onerror=null;utterance=null;
        speech.cancel();
      }
    }
    function resume(){
      if(playing||!root.isConnected)return;
      playing=true;play.textContent='Pausar';started=performance.now();
      const voice=voiceEnabled&&localVoice();
      if(voice){
        try{
          utterance=new window.SpeechSynthesisUtterance(lines[scene]);
          utterance.voice=voice;utterance.lang=voice.lang;
          utterance.onend=()=>{utterance=null;advance(true)};
          utterance.onerror=()=>{
            utterance=null;voiceEnabled=false;voiceLabel();
            note.textContent='Narração indisponível. A apresentação continua com legendas.';
            clearTimeout(timer);timer=setTimeout(()=>advance(true),remaining);
          };
          timer=setTimeout(()=>advance(true),Math.max(15000,remaining*2));
          speech.speak(utterance);
          return;
        }catch{clearTimeout(timer);utterance=null;voiceEnabled=false;voiceLabel()}
      }
      timer=setTimeout(()=>advance(true),remaining);
    }
    function advance(auto){
      if(auto&&!playing)return;
      const run=playing;
      pause();
      if(!root.isConnected)return;
      if(++scene===lines.length){result();return}
      draw();if(run)resume();
    }
    const hide=()=>{if(document.hidden)pause()};
    const observer=new MutationObserver(()=>{if(!body.isConnected)dispose()});
    function dispose(){
      pause();observer.disconnect();
      speech?.removeEventListener?.('voiceschanged',voiceLabel);
      document.removeEventListener('visibilitychange',hide);
    }
    observer.observe(document.body,{subtree:true,childList:true});
    speech?.addEventListener?.('voiceschanged',voiceLabel);
    document.addEventListener('visibilitychange',hide);
    stop=dispose;draw();voiceLabel();
  }
  function restart(){
    answers.length=0;name='';voiceEnabled=false;cover(true);
  }
  function invite(){
    const nav=root.querySelector('.v-tools');
    const cta=button(nav.parentElement,'v-cta v-primary',personalized(q.vsl.cta),showOffer);
    nav.before(cta);
  }
  function result(){
    const body=frame('result',selected);
    const profile=q.profiles[selected];
    node('div','v-kicker',name?'Resultado de '+name:'Sua recomendação',body);
    title(body,profile.name);
    node('p','v-description',personalized(profile.description),body);
    if(tied)node('small','v-note','Em caso de empate, vale a última escolha entre os perfis empatados.',body);
    if(q.vsl.checkout){
      const link=node('a','v-cta v-primary',q.vsl.cta,body);
      link.href=q.vsl.checkout;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
      node('small','v-note','Abre '+new URL(link.href).hostname+' em outra aba.',body);
    }
    const nav=node('div','v-tools',null,body);
    button(nav,'v-replay','Rever apresentação',()=>{scene=0;player()});
    button(nav,'v-restart','Recomeçar',restart);
    if(q.offer)invite();
  }
  function showOffer(){
    const {copy,price}=q.offer;
    const body=frame('offer');
    node('div','v-kicker','Simulação da oferta',body);
    title(body,q.offer.name);
    // Final standalone actions become buttons. Keep the original copy in
    // the file, with an inline amount if it already matches the entry price.
    const cta=/\n[ \t]*(Simular compra|Aceitar oferta|Quero (?:o|a|os|as) [\p{L}\p{N} ’'-]{1,42})(?:\s*\n[ \t]*(Não quero|Recusar oferta|Agora não))?\s*$/iu.exec(copy);
    const text=personalized(cta?copy.slice(0,cta.index).trimEnd():copy);
    const paragraph=node('p','v-description v-offer-copy',null,body);
    const inline=price===null?null:Array.from(text.matchAll(/R\$\s*(\d+(?:\.\d{3})*(?:,\d{2})?)(?!\d|[.,]\d)/gi))
      .find(m=>Number(m[1].replaceAll('.','').replace(',','.'))===price);
    if(inline){
      paragraph.append(text.slice(0,inline.index));
      node('strong','v-price',inline[0],paragraph);
      paragraph.append(text.slice(inline.index+inline[0].length));
    }else{
      paragraph.textContent=text;
      if(price!==null)node('strong','v-price',new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(price),body);
    }
    node('small','v-note','Esta é uma simulação. Não há compra nem cobrança.',body);
    const nav=node('div','v-nav v-decisions',null,body);
    button(nav,'v-primary v-accept',cta?.[1]||'Aceitar oferta',()=>finish(true));
    button(nav,'v-refuse',cta?.[2]||'Recusar oferta',()=>finish(false));
    button(node('div','v-tools',null,body),'v-return','Voltar ao resultado',result);
  }
  function finish(accepted){
    const body=frame(accepted?'accepted':'refused');
    node('div','v-kicker','Simulação concluída',body);
    title(body,accepted?'Você aceitou a oferta.':'Você recusou a oferta.');
    const confirmation=accepted&&q.offer.confirmation?personalized(q.offer.confirmation):'';
    const close=/\n[ \t]*((?:Encerrar|Concluir|Finalizar) (?:a )?simulação)[.!]?\s*$/iu.exec(confirmation);
    const notice='Nenhuma compra ou cobrança foi realizada.';
    const hasNotice=confirmation.includes(notice);
    if(!hasNotice)node('p','v-description v-finish',notice,body);
    if(confirmation)
      node('p','v-description v-confirmation'+(hasNotice?' v-finish':''),
        close?confirmation.slice(0,close.index).trimEnd():confirmation,body);
    const nav=node('div','v-nav v-decisions',null,body);
    button(nav,'v-revisit','Rever oferta',showOffer);
    button(nav,'v-restart v-primary',close?.[1]||'Recomeçar',restart);
  }
  cover();
  // A subsequent funnel may complete while the questions or presentation
  // are already open. Only add the invitation, never remount the player.
  return offer=>{
    if(!offer||q.offer||q.vsl.checkout)return;
    q.offer=offer;
    if(root.dataset.stage==='result')invite();
  };
}
function save(q,download){
  const data=JSON.stringify(material(q)).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const css=document.getElementById('orbita-vsl-styles').textContent;
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>Seleção personalizada</title>
<style>${css}</style></head><body id="vsl-page"><main class="orb-vsl"></main><script>
const q=${data};document.title=q.title;(${presentation.toString()})(document.querySelector("main"),q);
<\/script></body></html>`;
  const slug=q.title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/-+$/,'');
  download('vsl-'+(slug||'orbita')+'.html',URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})));
}
window.OrbitaVSL={play(root,q){
  const connect=presentation(root,material(q));
  return next=>connect(publicOffer(next?.offer));
},save};
})();
