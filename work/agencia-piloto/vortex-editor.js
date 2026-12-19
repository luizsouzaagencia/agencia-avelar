(() => {
  'use strict';
  const seconds=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:3})+' s';
  function recordingType(){
    if(typeof AudioContext==='undefined'||typeof MediaRecorder==='undefined'||!MediaRecorder.isTypeSupported||!HTMLVideoElement.prototype.captureStream)return '';
    return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus'].find(type=>MediaRecorder.isTypeSupported(type))||'';
  }

  function localSession(id){
    if(!id||window.OrbitaWeb||window.top!==window||location.protocol!=='http:'||
       location.hostname!=='127.0.0.1'||!location.port)return false;
    const account=window.OrbitaAccount?.current?.();
    return account?.device===true&&account.id===id;
  }

  // Word boundaries refer to the source video, even while the preview skips gaps.
  // Keep cue groups stable so edits survive changing the rhythm or the selection.
  const plain=s=>s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/[<>]/g,c=>c==='<'?'‹':'›').replace(/[{}]/g,c=>c==='{'?'(' : ')').replace(/\s+/g,' ').trim();
  function phrases(words,remove){
    const cues=[];
    for(const {t,f,w} of words){
      const prev=cues.at(-1),text=plain(w);
      const join=prev&&(prev.text+(/^[,.:!?;…]/.test(text)?'':' ')+text);
      if(prev&&t-prev.f<=.320001&&f-prev.t<=3.5&&join.length<=54&&!/[.!?…]$/.test(prev.text)&&
         !remove.some(c=>c.start>=prev.f&&c.end<=t)){
        prev.text=join;prev.f=f;
      }else cues.push({t,f,text});
    }
    return cues;
  }

  function captionLines(text){
    if(text.length<=32)return text;
    const middle=text.length/2;
    const at=[...text.matchAll(/ /g)].reduce((best,m)=>Math.abs(m.index-middle)<Math.abs(best-middle)?m.index:best,0);
    return at?text.slice(0,at)+'\n'+text.slice(at+1):text;
  }

  function timestamp(ms){
    const pad=(n,size=2)=>String(Math.floor(n)).padStart(size,'0');
    return [pad(ms/3600000),pad(ms/60000%60),pad(ms/1000%60)].join(':')+','+pad(ms%1000,3);
  }

  // Only exported SRT times are shifted. Round once, after summing accepted cuts.
  function captions(video,container,words,remove,download){
    const track=video.addTextTrack('subtitles','Português','pt-BR');
    track.mode='showing';
    const list=container.querySelector('div');
    const save=container.querySelector('button');
    const items=phrases(words,remove).map(({t,f,text},i)=>{
      const row=document.createElement('label'),time=document.createElement('span'),field=document.createElement('input');
      row.className='m-pair';
      field.type='text';field.autocomplete='off';field.spellcheck=false;
      field.setAttribute('aria-label','Legenda '+(i+1));
      field.value=text;field.maxLength=Math.max(64,text.length);
      const cue=new VTTCue(t,f,captionLines(text));
      track.addCue(cue);
      field.oninput=()=>{cue.text=captionLines(plain(field.value));validate()};
      row.append(time,field);list.append(row);
      return {t,f,cue,time};
    });
    function validate(){
      save.disabled=items.some(item=>!item.cue.text||!item.stamp);
      save.textContent=save.disabled?'Confira as legendas':'Baixar SRT';
    }
    save.onclick=()=>{
      const srt=items.map(({cue,stamp},i)=>(i+1)+'\n'+stamp+'\n'+cue.text+'\n').join('\n');
      download('orbita-vortex.srt',URL.createObjectURL(new Blob([srt],{type:'application/x-subrip;charset=utf-8'})));
    };
    return cuts=>{
      let removed=0,index=0;
      for(const item of items){
        while(index<cuts.length&&cuts[index].end<=item.t){
          const cut=cuts[index++];
          removed+=cut.end-cut.start;
        }
        const start=Math.round((item.t-removed)*1000),end=Math.round((item.f-removed)*1000);
        item.stamp=end>start?timestamp(start)+' --> '+timestamp(end):'';
        item.time.textContent=timestamp(start).replace(/^00:/,'');
        item.time.title=item.stamp;
      }
      validate();
    };
  }

  // Intervals come from the validated transcript, never from generated markup.
  // O seletor sempre parte dos intervalos-base do modo Mais ágil, inclusive
  // quando o pedido abre em Natural. As margens só são aplicadas uma vez.
  function open({remove,pace:initialPace='fast',endOfSpeech=0,words,localId,dub,voiceName,modal,download,error}){
    const narration=dub!=null;
    if(narration&&(!localSession(localId)||typeof dub!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(dub)))
      return error(new Error('Abra a narração na conta que a criou, no painel local deste Mac.'));
    if(!Array.isArray(remove)||(!narration&&!remove.length&&!words?.length)||remove.some((cut,i)=>
      !Number.isFinite(cut?.start)||!Number.isFinite(cut.end)||cut.start<=0||cut.end<=cut.start||
      i&&cut.start<remove[i-1].end))return error(new Error('Este mapa de cortes é inválido. Confira a transcrição.'));
    if(words!=null&&(!Array.isArray(words)||!words.length||words.some((p,i)=>
      typeof p?.w!=='string'||!plain(p.w)||!Number.isFinite(p.t)||!Number.isFinite(p.f)||
      p.t<0||p.t>=p.f||i&&p.t<words[i-1].f||remove.some(c=>c.start<p.f&&c.end>p.t))))
      return error(new Error('Os tempos de fala não combinam com os cortes. Confira a transcrição.'));
    const subtitles=words&&typeof VTTCue==='function';
    const onlyCaptions=!remove.length&&!narration;
    const exportLabel=narration?'Exportar com narração':'Exportar vídeo';
    if(onlyCaptions&&!subtitles)return error(new Error('Use um navegador com suporte a legendas de vídeo.'));
    modal(narration?'Vórtex · Nova narração':onlyCaptions?'Vórtex · Revisar legendas':'Vórtex · Revisar cortes',`
      <section class="m-note" data-vortex>
      <style>
        #mesa-codex [data-vortex]{grid-template-columns:minmax(0,1fr);gap:12px}
        #mesa-codex [data-vortex] :is(input,select){box-sizing:border-box;min-width:0}
        #mesa-codex [data-vortex] :is(small,summary,select,.m-pair,.v-top){font-size:13px}
        #mesa-codex [data-vortex] :is(small,.v-top){color:var(--muted)}
        #mesa-codex [data-vortex] :is(.m-page-controls,.m-pair,.v-top){align-items:center;display:flex;flex-wrap:wrap;gap:6px;margin:0}
        #mesa-codex [data-vortex] :is(.v-top,.m-page-controls){justify-content:space-between}
        #mesa-codex [data-vortex] .v-top span{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        #mesa-codex [data-vortex] .m-pair{padding:7px 0;font-variant-numeric:tabular-nums}
        #mesa-codex [data-vortex] :is(button,select){min-height:36px;width:auto;padding:6px 10px}
        #mesa-codex [data-vortex] select{border:1px solid var(--line);background:var(--surface);border-radius:8px;cursor:pointer;color:var(--ink)}
        #mesa-codex [data-vortex] :is(summary,.m-pair label){cursor:pointer}
        #mesa-codex [data-vortex] summary{font-weight:560;list-style:none;display:flex;align-items:center;gap:10px;min-height:38px}
        #mesa-codex [data-vortex] summary:after{content:'';width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:-3px 5px 0 auto}
        #mesa-codex [data-vortex] details[open] summary:after{transform:rotate(225deg);margin-top:3px}
        #mesa-codex [data-vortex] details{border-block-start:1px solid var(--line-quiet)}
        #mesa-codex [data-vortex] details>div{max-height:25vh;overflow:auto;overscroll-behavior:contain}
        #mesa-codex [data-vortex] .v-actions button{font-size:13px;padding-inline:8px}
        #mesa-codex [data-vortex] .v-actions{white-space:nowrap}
        #mesa-codex [data-vortex] [type=checkbox]{display:inline;width:16px;height:16px;min-height:0;margin:0 8px 0 0;vertical-align:middle;accent-color:var(--accent)}
        #mesa-codex [data-vortex] [type=text]{flex:1;padding:7px;margin:0 2px;min-height:36px}
        #mesa-codex [data-vortex] .v-strip{position:relative;display:block;width:100%;height:10px;background:var(--accent);border-radius:3px;overflow:hidden}
        #mesa-codex [data-vortex] .v-strip i{position:absolute;inset-block:0;background:var(--line);min-width:1px}
        #mesa-codex [data-vortex] .v-strip b{position:absolute;inset-block:0;width:2px;background:var(--surface);box-shadow:0 0 0 1px var(--ink)}
        #mesa-codex [data-vortex] [role=status]{font-weight:550;font-variant-numeric:tabular-nums}
        #mesa-codex [data-vortex] [role=status]:empty{display:none}
        #mesa-codex [data-vortex] video::cue{font-size:clamp(13px,3vw,18px);background-color:rgba(0,0,0,.68);color:#fff;font-weight:500}
        #mesa-codex [data-vortex] [data-cues] button{margin-top:8px}
        @media(max-height:820px){
          #mesa-codex [data-vortex]{gap:8px}
          #mesa-codex [data-vortex] video{max-height:31vh!important}
        }
        @media(max-width:375px){
          #mesa-codex [data-vortex] [data-export]>*{width:100%}
        }
      </style>
      <label data-pick>${onlyCaptions?'Adicione o vídeo para conferir a sincronia (opcional)':'Escolha o vídeo original da transcrição'}<input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"></label>
      <div class="v-top" hidden><span></span><button type="button">Trocar vídeo</button></div>
      ${narration?'<small data-dub style="overflow-wrap:anywhere"></small>':''}
      <video hidden playsinline controls preload="auto" style="width:100%;max-height:36vh;background:#111;border-radius:10px" aria-label="Prévia da montagem"></video>
      <div class="v-strip" aria-hidden="true" hidden><b></b></div>
      <p role="status"></p>
      <div class="m-page-controls" data-controls hidden>
        <label>Ritmo <select><option value="fast">Mais ágil</option><option value="soft">Natural</option></select></label>
        <button type="button" class="m-stroke">Ver original</button>
      </div>
      <div data-review hidden>
        <details ${!remove.length?'hidden':''}><summary>Escolher pausas para remover</summary><small>Compare cada pausa com a emenda antes de decidir.</small><div></div></details>
        ${subtitles?'<details data-cues><summary>Revisar legendas</summary><small>As legendas ficam em um arquivo separado. Os tempos acompanham os cortes selecionados.</small><div></div><button type="button" class="m-stroke">Baixar SRT</button></details>':''}
      </div>
      <div class="m-page-controls" data-export hidden>
        <select aria-label="Modo de exportação"><option value="local">Neste Mac · MP4</option><option value="browser">No navegador</option></select>
        <button type="button" class="m-green">${exportLabel}</button>
      </div>
      <small data-hint>Seu vídeo fica neste aparelho. Escolha um MP4, MOV ou WebM com áudio.</small>
      </section>`);
    const root=document.querySelector('#mesa-codex dialog [data-vortex]');
    const $=q=>root.querySelector(q),dialog=root.closest('dialog'),file=$('[type=file]'),video=$('video');
    const status=$('[role=status]'),hint=$('[data-hint]'),top=$('.v-top'),change=top.querySelector('button');
    const controls=$('[data-controls]'),toggle=controls.querySelector('button'),pace=controls.querySelector('select');
    pace.value=initialPace==='soft'?'soft':'fast';
    const actions=$('[data-export]'),save=actions.querySelector('button'),engine=actions.querySelector('select');
    const mime=narration?'':recordingType(),extension=mime.startsWith('video/mp4')?'mp4':'webm';
    if(narration){
      const name=typeof voiceName==='string'?plain(voiceName).slice(0,100):'';
      $('[data-dub]').textContent='A prévia usa o áudio original. No MP4, a narração '+
        (name?'de '+name+' ':'')+'do ElevenLabs substitui todo o áudio, inclusive música e efeitos. Ouça o MP3 no chat.';
      video.setAttribute('aria-label','Prévia com o áudio original');
    }
    const details=$('[data-review]'),list=$('details div'),strip=$('.v-strip'),cursor=strip.firstElementChild;
    const retime=subtitles?captions(video,$('[data-cues]'),words,remove,download):null;
    if(onlyCaptions){
      details.hidden=false;
      $('[data-cues]').open=true;
      $('[data-cues] small').textContent='Os tempos seguem a transcrição original.';
      hint.textContent='';
      retime([]);
    }
    let url='',source=null,edited=true,raf=0,job=null,closed=false,chosen=[],saved=0,until=0;
    const selection=remove.map(({start,end})=>{
      const row=document.createElement('div'),label=document.createElement('label'),range=document.createElement('strong');
      row.className='m-pair';
      const box=document.createElement('input');
      box.type='checkbox';box.checked=true;
      range.style.fontWeight='500';
      label.append(box,range);
      const before=words?.findLast(w=>w.f<=start),after=words?.find(w=>w.t>=end);
      if(before&&after){
        const context=document.createElement('small');
        context.style.cssText='display:block;overflow-wrap:anywhere;padding-left:24px';
        context.textContent=before.w+'  →  '+after.w;label.append(context);
      }
      box.onchange=()=>{until=0;edited=true;update();tick()};
      const compare=document.createElement('span');
      compare.className='v-actions';
      const listen=cut=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=cut?'Emenda':'Original';
        button.setAttribute('aria-label',(cut?'Ouvir emenda em ':'Ouvir pausa original em ')+seconds(start));
        button.onclick=()=>{
          if(job||closed)return;
          edited=cut;update();
          video.currentTime=Math.max(0,start-1);
          until=Math.min(video.duration,end+1);
          video.play().catch(e=>{if(!closed&&!job&&e.name!=='AbortError')failed('Use o botão de reprodução para ouvir o trecho.')});
        };
        compare.append(button);
        return button;
      };
      row.append(label,compare);list.append(row);
      const marker=document.createElement('i');
      strip.prepend(marker);
      // Natural leaves 350 ms of room, or 420 ms at the end of a sentence.
      // A short pause is kept intact. Both profiles stay inside agreed gaps.
      const stop=/[.!?…]$/.test(before?.w||'');
      const natural={start:Math.round(start*1000+(stop?130:90))/1000,end:Math.round(end*1000-(stop?100:70))/1000};
      return {box,range,marker,original:listen(false),splice:listen(true),natural,allowed:true};
    });
    const canLocal=()=>localSession(localId)&&source?.size<=200*1024*1024&&video.duration<=600&&(chosen.length>0||narration)&&chosen.length<=120;
    function lock(active){
      video.controls=!active;
      file.disabled=toggle.disabled=change.disabled=engine.disabled=pace.disabled=active;
      for(const {box,original,splice,allowed} of selection){
        original.disabled=active;
        box.disabled=active||!allowed;
        splice.disabled=active||!box.checked;
      }
      save.textContent=active?'Cancelar exportação':exportLabel;
    }
    function stop(){
      const old=job;
      job=null;
      if(old){
        old.controller?.abort();
        clearTimeout(old.timer);
        cancelAnimationFrame(old.frame);
        if(old.rec?.state==='recording'||old.rec?.state==='paused')old.rec.stop();
        old.stream?.getTracks().forEach(t=>t.stop());
        if(old.player){
          old.player.pause();
          old.player.removeAttribute('src');old.player.load();
          old.player.remove();
          video.hidden=false;
        }
        if(old.context)old.context.close().catch(()=>{});
        if(old.checkUrl)URL.revokeObjectURL(old.checkUrl);
        if(old.check){old.check.removeAttribute('src');old.check.load()}
        old.parts.length=0;
      }
      cancelAnimationFrame(raf);
      video.pause();
      lock(false);
    }
    function clear(){
      stop();
      video.hidden=actions.hidden=top.hidden=strip.hidden=controls.hidden=true;
      details.hidden=!onlyCaptions;
      $('[data-pick]').hidden=false;
      source=null;until=0;
      status.textContent=hint.textContent='';
      video.removeAttribute('src');video.load();
      if(url)URL.revokeObjectURL(url);
      url='';
    }
    function dispose(){
      if(closed)return;
      closed=true;
      observer.disconnect();
      document.removeEventListener('visibilitychange',visibility);
      dialog.removeEventListener('close',dispose);
      clear();
    }
    const observer=new MutationObserver(()=>{if(!root.isConnected)dispose()});
    observer.observe(document.body,{childList:true,subtree:true});
    dialog.addEventListener('close',dispose);
    document.addEventListener('visibilitychange',visibility);
    function visibility(){
      if(document.hidden&&job&&!job.controller)failed('Exportação interrompida. Mantenha a aba visível até o fim.');
    }
    function failed(message){
      stop();
      if(!closed)status.textContent=message;
    }
    function update(){
      if(onlyCaptions)return;
      chosen=[];
      const gentle=pace.value==='soft';
      for(const [i,item] of selection.entries()){
        const {box,range,marker,splice,natural}=item;
        const cut=gentle?natural:remove[i];
        const usable=!gentle||Math.round((cut.end-cut.start)*1000)>=100;
        if(usable!==item.allowed){
          if(usable)box.checked=item.wasChecked;
          else{item.wasChecked=box.checked;box.checked=false}
          item.allowed=usable;
          box.disabled=!usable;
        }
        splice.disabled=!box.checked;
        range.textContent=usable?seconds(cut.start)+' – '+seconds(cut.end):'Pausa mantida';
        marker.hidden=!box.checked||!edited;
        if(box.checked){
          chosen.push({start:cut.start,end:cut.end});
          marker.style.left=(100*cut.start/video.duration)+'%';
          marker.style.width=(100*(cut.end-cut.start)/video.duration)+'%';
        }
      }
      retime?.(chosen);
      saved=chosen.reduce((sum,c)=>sum+c.end-c.start,0);
      if(!chosen.length)edited=narration;
      toggle.textContent=edited?'Ver original':'Ver com cortes';
      toggle.disabled=!chosen.length;
      const local=canLocal();
      engine.options[0].disabled=!local;
      engine.options[1].disabled=!mime;
      engine.value=narration||local&&(!mime||!preferBrowser)?'local':'browser';
      engine.options[1].textContent='No navegador · '+extension.toUpperCase();
      engine.hidden=!local||!mime;
      actions.hidden=(!local&&!mime)||!edited;
      const n=chosen.length;
      status.textContent=edited&&!n?'Sem cortes · '+seconds(video.duration):
        edited?n+(n===1?' corte':' cortes')+' · '+seconds(saved)+' a menos · previsão de '+seconds(video.duration-saved):
        'Original · '+seconds(video.duration);
      if(!edited){
        hint.textContent=n?'A reprodução inclui todas as pausas. Selecione “Ver com cortes” para exportar.':
          'Nenhuma pausa marcada. Ajuste o ritmo ou selecione uma pausa para fazer cortes.';
        return;
      }
      if(narration&&!local){
        hint.textContent=localSession(localId)?'Para exportar com narração, use até 200 MB, 10 minutos e 120 cortes.':
          'A sessão mudou. Reabra a narração na conta que a criou neste Mac.';
        return;
      }
      const limits=!local&&localSession(localId)?'No Mac, o limite é 200 MB, 10 minutos e 120 cortes. ':'';
      const mode=local&&engine.value==='local'?'O MP4 será processado neste Mac, sem envio à nuvem.':
        mime?'O navegador grava em '+extension.toUpperCase()+' em tempo real. Mantenha a aba visível.':
        'Neste navegador, apenas a prévia está disponível.';
      hint.textContent=(n?'As pausas marcadas em cinza serão removidas. ':'')+limits+mode;
    }
    function tick(){
      cancelAnimationFrame(raf);
      if(closed||!url||job||!Number.isFinite(video.duration))return;
      const time=video.currentTime;
      cursor.style.left=(100*time/video.duration)+'%';
      if(video.paused||video.ended)return;
      if(!video.seeking){
        if(until&&time>=until){video.pause();until=0;return}
        if(edited){
          const gap=chosen.find(c=>time>=c.start&&time<c.end);
          if(gap)video.currentTime=gap.end;
        }
      }
      raf=requestAnimationFrame(tick);
    }
    change.onclick=()=>file.click();
    pace.onchange=()=>{until=0;edited=true;update();tick()};
    let preferBrowser=false;
    engine.onchange=()=>{preferBrowser=engine.value==='browser';update()};
    file.onchange=()=>{
      const input=file.files?.[0];
      if(!input||job)return;
      clear();file.value='';
      if(!input.size||!(/\.(mp4|webm|mov)$/i.test(input.name))){
        status.textContent='Selecione um arquivo MP4, WebM ou MOV com conteúdo.';return;
      }
      source=input;
      status.textContent='Lendo o vídeo neste aparelho…';
      url=URL.createObjectURL(source);
      video.src=url;
    };
    video.onerror=()=>{
      if(!url||closed)return;
      clear();
      status.textContent='Não foi possível ler o vídeo. Experimente um MP4 com áudio.';
    };
    video.onloadedmetadata=()=>{
      if(!url||closed)return;
      if(!video.videoWidth||!Number.isFinite(video.duration)||remove.at(-1)?.end>=video.duration||
          !Number.isFinite(endOfSpeech)||Math.max(endOfSpeech,words?.at(-1).f||0)>video.duration){
        clear();
        status.textContent='A duração do vídeo precisa ser conhecida e incluir todos os cortes. Confira o arquivo original.';
        return;
      }
      edited=!onlyCaptions;
      video.hidden=details.hidden=top.hidden=false;
      strip.hidden=controls.hidden=!remove.length;
      actions.hidden=onlyCaptions;
      status.textContent='';
      $('[data-pick]').hidden=true;
      top.querySelector('span').textContent=source.name+' · '+seconds(video.duration);
      update();tick();
    };
    video.onplaying=tick;
    video.onseeked=tick;
    video.onpause=()=>{until=0};
    toggle.onclick=()=>{if(!job){until=0;edited=!edited;update();tick()}};

    // Only the standalone loopback page may hand bytes to the local renderer.
    // Never use the web connector, follow redirects or retry in another mode.
    async function render(current){
      const controller=current.controller=new AbortController();
      current.timer=setTimeout(()=>{if(job===current)failed('O Mac demorou para exportar. Tente novamente.')},360000);
      status.textContent='Exportando o MP4 neste Mac…';
      try{
        const res=await fetch(location.origin+'/api/vortex/export',{
          method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',
          headers:{'Content-Type':'application/octet-stream','X-Orbita-Account':localId,'X-Orbita-Cuts':JSON.stringify(chosen),
            ...(narration?{'X-Orbita-Dub':dub}:{})},
          body:source,signal:controller.signal
        });
        if(job!==current)return;
        if(!res.ok){
          const msg=(await res.json().catch(()=>null))?.error;
          if(job===current)failed(typeof msg==='string'&&msg?msg.slice(0,300):'O Mac não conseguiu exportar o vídeo.');
          return;
        }
        if(res.status!==200||res.headers.get('Content-Type')?.split(';')[0]!=='video/mp4')throw Error();
        // Older renderers can accept cuts while ignoring the voice request.
        if(narration&&res.headers.get('X-Orbita-Dub')!==dub)
          return failed('O Mac não confirmou a nova narração. Atualize o Órbita antes de exportar.');
        const blob=await res.blob();
        if(job!==current)return;
        if(!blob.size||blob.size>320*1024*1024)throw Error();
        if(!localSession(localId))return failed('A sessão mudou. Abra a montagem novamente.');
        // The Mac also checks the two streams with ffprobe before sending MP4.
        verify(current,blob,true);
      }catch{
        if(job===current)failed('Não foi possível concluir a exportação neste Mac.'+(mime?' Você pode selecionar “No navegador”.':''));
      }
    }
    // Export the local element's decoded audio and video only. No access to the
    // microphone, display or network. Never offer an incomplete recording.
    function finish(current){
      if(job!==current)return;
      if(!current.player.ended||current.index!==chosen.length||!current.parts.length)return failed('A gravação foi interrompida. Tente novamente.');
      status.textContent='Conferindo a cópia…';
      const blob=new Blob(current.parts,{type:mime.split(';')[0]});
      verify(current,blob,false);
    }
    function verify(current,blob,local){
      const check=current.check=document.createElement('video');
      const invalid=()=>{if(current===job)failed('Não foi possível confirmar o vídeo com áudio. A prévia continua disponível.')};
      const validate=()=>{
        if(current!==job)return;
        const expected=video.duration-saved,measured=check.duration;
        if(!check.videoWidth||!check.videoHeight||!Number.isFinite(measured)||
          Math.abs(measured-expected)>(local ? .05 : Math.max(.35,expected*.015))||
          (saved>0&&Math.abs(measured-expected)>=saved))return invalid();
        if(local&&!localSession(localId))return failed('A sessão mudou. Abra a montagem novamente.');
        if(!local){
          let stream;
          try{stream=check.captureStream()}catch{return invalid()}
          const ok=stream.getAudioTracks().length&&stream.getVideoTracks().length;
          stream.getTracks().forEach(t=>t.stop());
          if(!ok)return invalid();
        }
        stop();
        download('orbita-vortex.'+(local?'mp4':extension),URL.createObjectURL(blob));
        status.textContent=(narration?'MP4 com narração do ElevenLabs pronto · ':'Cópia com áudio pronta · ')+seconds(measured);
      };
      check.onerror=invalid;
      check.onloadeddata=()=>{
        if(job!==current)return;
        // Streaming WebM can omit duration until the browser seeks to the end.
        if(check.duration===Infinity){check.onseeked=validate;check.currentTime=1e9}
        else validate();
      };
      check.src=current.checkUrl=URL.createObjectURL(blob);
    }
    function record(current){
      if(job!==current)return;
      try{
        const {player,context}=current;
        const stream=current.stream=player.captureStream();
        if(!stream.getAudioTracks().length||!stream.getVideoTracks().length)
          return failed('Para exportar, escolha um vídeo com uma faixa de áudio compatível.');
        // Keep a single decode clock for the whole recording. Seeking once per
        // cut restarts the decoder and adds startup delay to every retained clip.
        // Web Audio supplies the decoded sound without speaker-output latency.
        const source=context.createMediaElementSource(player),destination=context.createMediaStreamDestination();
        source.connect(destination);
        stream.getAudioTracks().forEach(track=>{stream.removeTrack(track);track.stop()});
        stream.addTrack(destination.stream.getAudioTracks()[0]);
        const rec=current.rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});
        rec.onerror=()=>{if(job===current)failed('O navegador não conseguiu gravar esta cópia.')};
        rec.ondataavailable=e=>{
          if(job!==current||!e.data.size)return;
          current.bytes+=e.data.size;
          if(current.bytes>512*1024*1024)return failed('A cópia passou de 512 MB. Exporte um vídeo menor.');
          current.parts.push(e.data);
        };
        rec.onstop=()=>finish(current);
        const follow=()=>{
          if(job!==current||player.ended)return;
          const time=player.currentTime;
          const gap=chosen[current.index];
          if(gap&&time>=gap.start){
            // Never silently skip a cut when the tab or decoder stalls.
            if(time>=gap.end){
              if(rec.state!=='paused'||time-gap.end>.05)
                return failed('A reprodução atrasou durante um corte. Tente exportar novamente.');
              rec.resume();
              current.index++;
            }else if(rec.state==='recording')rec.pause();
          }
          current.frame=requestAnimationFrame(follow);
        };
        player.onended=()=>{if(job===current&&rec.state!=='inactive')rec.stop()};
        rec.start(1000);
        player.play().then(follow).catch(()=>{if(job===current)failed('Não foi possível iniciar a reprodução.')});
      }catch{failed('O navegador não conseguiu exportar o vídeo. Use a prévia para revisar os cortes.')}
    }
    save.onclick=()=>{
      if(job){failed('Exportação cancelada.');return}
      if(!edited||!url||closed)return;
      const local=narration||engine.value==='local';
      if(local&&!canLocal())return failed('Confira a sessão neste Mac e os limites da exportação.');
      if(!local&&!mime)return;
      until=0;
      video.pause();video.playbackRate=1;
      lock(true);
      if(local)return render(job={parts:[]});
      status.textContent='Exportando em tempo real. O original passa sem som durante a gravação. Mantenha a aba visível.';
      const current=job={parts:[],bytes:0,index:0};
      current.timer=setTimeout(()=>{if(job===current)failed('A exportação demorou mais que o esperado. Tente novamente.')},video.duration*1200+15000);
      try{
        // A fresh element isolates recording from preview volume, seeks,
        // playback speed and the one-source-per-element rule in Web Audio.
        const player=current.player=document.createElement('video');
        player.playsInline=true;player.preload='auto';
        player.style.cssText=video.style.cssText;
        video.hidden=true;
        video.after(player);
        const context=current.context=new AudioContext({latencyHint:'interactive'});
        const loaded=new Promise((resolve,reject)=>{
          player.onloadeddata=resolve;
          player.onerror=reject;
        });
        Promise.all([loaded,context.resume()]).then(()=>record(current)).catch(()=>{
          if(job===current)failed('Não foi possível preparar o vídeo com áudio.');
        });
        player.src=url;
      }catch{failed('O navegador não conseguiu iniciar a gravação. Use a prévia para revisar os cortes.')}
    };
    return dispose;
  }
  window.OrbitaVortex={open};
})();
