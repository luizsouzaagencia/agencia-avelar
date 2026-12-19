// Calendar drafts are editable. Scheduled publications require a separate explicit approval.
window.OrbitaAgenda = function (helpers, run) {
  'use strict';
  const {modal,panel,api,btn,icon,esc,opts,open,fail,settings,update}=helpers;
  const web=!!window.OrbitaWeb;
  const names={instagram:'Instagram',facebook:'Facebook'};
  const states={scheduled:'Agendada',sending:'Enviando',published:'Publicada',failed:'Falha',
    paused:'Pausada',cancelled:'Cancelada',missed:'Horário perdido',review:'Conferir na rede'};
  const zone='America/Recife';
  const dateTime=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,dateStyle:'short',timeStyle:'short'});
  const dayText=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,day:'2-digit',month:'short'});
  const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
  const when=at=>Number.isFinite(at)?dateTime.format(at):'';
  const dayAt=(start,day)=>new Date(Date.parse(start+'T12:00:00Z')+(day-1)*86400000);
  const title=(count,one,many)=>count+' '+(count===1?one:many);
  const networks=channels=>channels.map(c=>names[c]).join(' e ');
  const calendars=settings.calendars||[];
  const getCalendar=()=>run?.tasks?.find(t=>t.calendar)?.calendar;
  const enabled=c=>!web&&(destinations?!!destinations[c]:settings.meta?.[c]===true);
  const isPending=item=>item.state==='scheduled'||item.state==='sending';
  let items=[],routines=[],destinations,preferences=null;
  function sync(result){
    items=result.items;
    routines=(result.routines||[]).filter(r=>r.state!=='cancelled');
    destinations=result.destinations;
  }

  function show(name,body,back) {
    modal(name,'<section class="ag-main">'+body+'</section>',back);
    return panel.querySelector('.ag-main');
  }
  function current(el) {
    return el.isConnected && panel.contains(el) && !el.closest('dialog:not([open])');
  }
  function busy(el,working) {
    el.toggleAttribute('inert',working);
    el.setAttribute('aria-busy',String(working));
  }
  function clearError(){
    const box=panel.querySelector('.m-err');
    if(box)box.textContent='';
  }
  function click(el,action,fn) {
    el.querySelectorAll('[data-act="ag-'+action+'"]').forEach((control,i)=>{
      control.addEventListener('click',async event=>{
        event.stopPropagation();
        try {await fn(control,i)} catch(error) {fail(error)}
      });
    });
  }
  function action(key,label,css='m-stroke',extra='') {
    return btn('ag-'+key,label,css,extra);
  }
  async function planned(){
    const result=await api('planned',{});
    sync(result);
  }
  async function home(notice='') {
    const el=show('Agenda','<p role="status">Consultando as publicações…</p>');
    try {
      await planned();
      if(current(el))list(notice);
    } catch(error) {
      if(!current(el))return;
      el.innerHTML=action('refresh','Tentar novamente');
      click(el,'refresh',()=>home());fail(error);
    }
  }
  function list(notice='') {
    const pending=items.filter(isPending).sort((a,b)=>a.at-b.at);
    const past=items.filter(item=>!isPending(item)&&item.state!=='paused').sort((a,b)=>b.at-a.at);
    const section=(heading,group)=>group.length?`<h3>${heading} <span>${group.length}</span></h3>
      ${group.map(item=>`<article class="ag-row">
        <div><small>${esc(when(item.at))} · ${esc(names[item.channel]||item.channel)}</small>
          ${item.body?'<details class="ag-caption"><summary>'+esc(item.title)+'</summary><p>'+esc(item.body)+'</p></details>':'<strong>'+esc(item.title)+'</strong>'}
          ${item.error?`<p class="ag-warn">${esc(item.error)}</p>`:''}</div>
        <div class="ag-side"><small class="ag-state" data-state="${esc(item.state)}">${esc(states[item.state]||'Em análise')}</small>
        ${item.state==='scheduled'?action('cancel','Cancelar','ag-light'):''}
        ${item.state==='published'&&/^https:\/\/(?:www\.)?(?:instagram|facebook)\.com\//i.test(item.url)
          ?'<a href="'+esc(item.url)+'" target="_blank" rel="noreferrer">Ver publicação</a>':''}</div>
      </article>`).join('')}`:'';
    const el=show('Agenda',`
      <div class="ag-tools">${action('create',web?'Planejar a semana':'Criar rotina diária','m-green')}${web?'':action('import','Importar calendário')}${action('refresh','Atualizar','ag-light')}</div>
      ${notice?`<p class="ag-note" role="status">${esc(notice)}</p>`:''}
      ${routines.map(r=>`<section class="ag-routine">
        <div class="ag-tools"><strong>${esc(networks(r.channels))}</strong>
        <span data-status="${r.state}">${r.state==='paused'?'Pausada':r.renewing?'Renovando':'Ativa'}</span></div>
        ${r.title?'<small>Primeira pauta · '+esc(r.title)+'</small>':''}
        <p>${title(r.perWeek/7,'post','posts')} por dia em cada rede · ${r.perWeek*r.channels.length} envios por semana</p>
        <p>${r.fresh?'Novas legendas a cada semana':'Mesmas legendas toda semana'} · Fotos da semana inicial</p>
        <p>${r.state==='paused'?'Os próximos envios estão suspensos.':r.nextAt?'Próximo envio em '+esc(when(r.nextAt))+' · Recife':'Próxima semana em preparação'}</p>
        ${r.error?`<p class="ag-warn">${esc(r.error)}</p>`:''}
        <div class="ag-tools">${action('toggle',r.state==='paused'?'Retomar rotina':'Pausar rotina')}${action('end','Encerrar rotina','ag-light')}</div>
      </section>`).join('')}
      ${web?'<p class="ag-note">Revise o calendário aqui e baixe o arquivo para o Mac. A conexão das redes e a aprovação dos envios são feitas na Agenda do aplicativo local.</p>':(!enabled('instagram')||!enabled('facebook'))?`<div class="ag-tools ag-note"><p>${!enabled('instagram')&&!enabled('facebook')?'Conecte suas redes para programar os envios.':!enabled('instagram')?'Instagram ainda não configurado.':'Facebook ainda não configurado.'}</p>${action('connect','Conectar redes','ag-light')}</div>`:''}
      ${calendars.length?`<h3>Calendários <span>${calendars.length}</span></h3>
      ${calendars.map(d=>`<article class="ag-row"><div><small>${esc(when(d.at))} · ${title(d.count,'pauta','pautas')}</small>
        <strong>${esc(d.title||'Calendário de publicações')}</strong></div>${action('draft','Revisar')}</article>`).join('')}`:''}
      ${pending.length?'<p class="ag-note">Horário do Recife. Mantenha o Mac acordado e conectado, com o serviço do Órbita ativo. Você pode fechar a aba.</p>':''}
      ${section('Próximas publicações',pending)}
      ${section('Histórico',past)}
      ${!items.length&&!web?'<p class="ag-note">Nenhuma publicação agendada.'+(calendars.length?' Abra um calendário para revisar os textos.':' Peça um calendário ao Social Media no chat.')+'</p>':''}`);
    click(el,'refresh',()=>home());
    if(!web)click(el,'import',importDialog);
    click(el,'create',()=>helpers.startRoutine());
    click(el,'connect',()=>helpers.connections());
    async function changeRoutine(r,op,notice){
      busy(el,true);clearError();
      try {
        const result=await api(op,{id:r.id});
        if(current(el)){sync(result);list(notice)}
      } catch(error){if(current(el))fail(error)}
      finally {busy(el,false)}
    }
    click(el,'toggle',(_,i)=>routines[i].state==='active'
      ?changeRoutine(routines[i],'pauseRoutine','Rotina pausada. Um envio já recebido pela rede pode ser concluído.')
      :changeRoutine(routines[i],'resumeRoutine','Rotina retomada para os próximos horários. Os horários perdidos ficam no histórico.'));
    click(el,'end',(control,i)=>{
      const row=control.closest('.ag-routine');
      const controls=document.createElement('div');
      controls.className='ag-confirm';
      controls.innerHTML='<p>Cancelar os envios futuros desta rotina nas redes selecionadas?</p>'+action('end-back','Voltar','ag-light')+action('end-confirm','Confirmar encerramento','m-stroke');
      control.hidden=true;row.append(controls);
      controls.querySelector('button').focus();
      click(controls,'end-back',()=>{controls.remove();control.hidden=false;control.focus()});
      click(controls,'end-confirm',()=>changeRoutine(routines[i],'cancelRoutine','Rotina encerrada. As publicações anteriores foram mantidas.'));
    });
    click(el,'draft',async (_,i)=>{
      busy(el,true);clearError();
      try {
        const data=await api('run',{id:calendars[i].id});
        if(!current(el))return;
        run=data;preferences=null;editor();
      } catch(error){if(current(el))fail(error)}
      finally {busy(el,false)}
    });
    const cancelable=pending.filter(x=>x.state==='scheduled');
    click(el,'cancel',(control,i)=>{
      const row=control.closest('.ag-row');
      const controls=document.createElement('div');
      controls.className='ag-confirm';
      controls.innerHTML=action('cancel-back','Voltar','ag-light')+action('cancel-confirm','Confirmar cancelamento','m-stroke');
      control.hidden=true;row.append(controls);
      controls.querySelector('button').focus();
      click(controls,'cancel-back',()=>{controls.remove();control.hidden=false;control.focus()});
      click(controls,'cancel-confirm',async ()=>{
        busy(el,true);clearError();
        try {
          const result=await api('unschedule',{id:cancelable[i].id});
          if(!current(el))return;
          sync(result);list('Somente este envio foi cancelado.');
        } catch(error){if(current(el))fail(error)}
        finally {busy(el,false)}
      });
    });
  }

  function importDialog(){
    const el=show('Importar calendário',`
      <p class="ag-note">Selecione o JSON baixado na Agenda do Órbita Web. O arquivo cria um rascunho para revisão. Nenhum envio será agendado.</p>
      <label>Arquivo de calendário<input type="file" accept=".json,application/json"></label>
      <div class="ag-tools">${action('back','Voltar','ag-light')}${action('read','Importar rascunho','m-green','disabled')}</div>`,()=>home());
    const file=el.querySelector('input'),submit=el.querySelector('[data-act="ag-read"]');
    file.onchange=()=>{clearError();submit.disabled=!file.files.length};
    click(el,'back',()=>home());
    click(el,'read',async()=>{
      const chosen=file.files[0];
      if(web||!chosen||submit.disabled)return;
      submit.disabled=true;busy(el,true);clearError();
      try{
        if(!/\.json$/i.test(chosen.name)||!chosen.size||chosen.size>1048576)throw Error('Use um arquivo JSON de até 1 MB.');
        let calendar;
        try{calendar=JSON.parse(await chosen.text())}catch{throw Error('Não consegui ler o JSON. Baixe novamente o calendário na web.')}
        if(!current(el))return;
        if(!Array.isArray(calendar?.posts)||!calendar.posts.length)throw Error('Selecione um calendário do Órbita com pautas.');
        const draft=await api('importCalendar',{calendar});
        if(!current(el))return;
        run=draft;preferences=null;
        const cal=getCalendar();
        calendars.unshift({id:run.id,title:cal.posts[0].title,count:cal.posts.length,at:Date.now()});
        editor();
      }catch(error){if(current(el))fail(error)}
      finally{busy(el,false);submit.disabled=false}
    });
  }

  function exportDraft(){
    const {days,perDay,channels,recurring,posts}=getCalendar();
    const draft={days,perDay,channels,recurring:recurring===true,posts:posts.map(post=>({
      day:post.day,time:post.time,title:post.title,channels:Object.fromEntries(channels.map(c=>[c,post.channels[c]]))
    }))};
    const blob=new Blob([JSON.stringify(draft)],{type:'application/json'});
    if(blob.size>1048576)throw Error('O arquivo excede 1 MB. Divida o calendário em períodos menores.');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='orbita-calendario-v'+getCalendar().version+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }

  function exportCsv(){
    const cal=getCalendar();
    const cell=value=>{
      const text=String(value);
      // Prevent formulas in captions from being executed when the sheet is opened.
      return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
    };
    const rows=[
      ['Dia','Horário (Recife)','Pauta',...cal.channels.map(c=>names[c])],
      ...cal.posts.map(p=>[p.day,p.time,p.title,...cal.channels.map(c=>p.channels[c])])
    ];
    const csv='\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='orbita-calendario-v'+cal.version+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }

  function editor(){
    const cal=getCalendar();
    if(!cal?.posts?.length){fail(new Error('Este pedido não tem um calendário disponível.'));return}
    const {posts,channels,days}=cal;
    const available=channels.filter(enabled);
    const routine=routines.find(r=>r.run===run.id);
    const scheduled=routine?[routine]:items.filter(x=>x.run===run.id&&x.state==='scheduled');
    const rows=posts.map((post,i)=>`
      <details class="ag-post" data-day="${post.day}">
        <summary><time>${esc(post.time)}</time><strong>${esc(post.title)}</strong></summary>
        <form data-row="${i}">
          <label>Horário do Recife<input type="time" name="time" required value="${esc(post.time)}"></label>
          ${channels.map(c=>`<label>${names[c]}
            <textarea name="${c}" required rows="4" maxlength="5000">${esc(post.channels[c])}</textarea>
          </label>`).join('')}
          ${scheduled.length?`<label class="ag-check"><input type="checkbox" name="accept" required>
            Ao salvar, autorizo encerrar a programação e cancelar os envios futuros deste calendário.</label>`:''}
          <div class="ag-tools"><span role="status"></span>
          ${action('save',icon('save')+'Salvar alterações','m-stroke','disabled')}</div>
        </form>
      </details>`).join('');
    const el=show('Calendário de publicações',`
      <div class="ag-tools"><div><strong>${title(posts.length,'pauta','pautas')} · ${title(days,'dia','dias')}</strong>
        <p>${networks(channels)} · <span class="ag-version">Versão ${cal.version}</span></p></div>
        ${action('csv','Baixar CSV')}${web?action('export','Baixar para o Mac','m-green'):''}</div>
      ${web?'<p class="ag-note">No aplicativo do Mac, abra Agenda → Importar calendário. Selecione o JSON, confira as contas e as fotos e aprove os envios.</p>':''}
      ${cal.recurring&&!routine?'<p class="ag-note"><strong>Rotina diária · '+title(cal.perDay,'post','posts')+' por rede</strong>Confira a primeira semana. A rotina só começa após sua autorização.</p>':''}
      ${scheduled.length?'<p class="ag-note ag-invalidation">Você está vendo a grade original. Uma alteração encerra a programação e cancela os envios futuros. Para publicar, aprove a nova versão.</p>':''}
      <div class="ag-tools ag-pager">
        <label>Dia <select class="ag-day">${opts(Array.from({length:days},(_,i)=>[String(i+1), (i+1)+' de '+days]))}</select></label>
        <div>${action('prev','Anterior','ag-light')}${action('next','Próximo','ag-light')}</div>
      </div>
      <div class="ag-rows">${rows}</div>
      ${!web&&available.length<channels.length?'<p class="ag-note">Conecte '+networks(channels.filter(c=>!enabled(c)))+' para publicar '+(channels.length>1?'nas duas redes.':'nessa rede.')+'</p>':''}
      <div class="ag-tools">${action('conversation','Ver conversa','ag-light')}
        ${!web&&available.length<channels.length?action('connect','Conectar redes'):''}
        ${routine?action('manage','Gerenciar rotina','m-green'):''}
        ${available.length?action('schedule','Revisar agendamento','m-green',routine?'hidden':''):''}</div>`,
      ()=>{if(saved())home()});
    const day=el.querySelector('.ag-day');
    const entries=Array.from(el.querySelectorAll('.ag-post'));
    const dirty=new Set();
    function switchDay(value) {
      day.value=String(value);
      for(const row of entries)row.hidden=row.dataset.day!==day.value;
      el.querySelector('[data-act="ag-prev"]').disabled=+day.value===1;
      el.querySelector('[data-act="ag-next"]').disabled=+day.value===days;
    }
    function saved(){
      if(!dirty.size)return true;
      const i=dirty.values().next().value;
      switchDay(posts[i].day);entries[i].open=true;
      entries[i].scrollIntoView({block:'nearest'});
      fail(new Error('Salve as alterações da pauta antes de continuar.'));
      return false;
    }
    day.onchange=()=>switchDay(day.value);
    click(el,'next',()=>switchDay(+day.value+1));
    click(el,'prev',()=>switchDay(+day.value-1));
    click(el,'conversation',()=>{if(saved())return open(run.chat,run.id)});
    if(web)click(el,'export',()=>{if(saved())exportDraft()});
    click(el,'csv',()=>{if(saved())exportCsv()});
    click(el,'schedule',()=>{if(saved())setup()});
    click(el,'manage',()=>{if(saved())return home()});
    click(el,'connect',()=>{if(saved())return helpers.connections()});
    switchDay('1');
    entries.forEach((entry,index)=>{
      const form=entry.querySelector('form');
      const save=form.querySelector('[data-act="ag-save"]');
      const status=form.querySelector('[role="status"]');
      const input=name=>form.elements.namedItem(name);
      function changed(){
        const original=getCalendar().posts[index];
        const modified=input('time').value!==original.time||channels.some(c=>input(c).value!==original.channels[c]);
        if(modified)dirty.add(index);else dirty.delete(index);
        status.textContent=modified?'Alterações pendentes':'';
        save.disabled=!modified;
      }
      form.oninput=changed;
      save.onclick=event=>{event.stopPropagation();form.requestSubmit()};
      form.onsubmit=async event=>{
        event.preventDefault();
        if(!dirty.has(index))return;
        clearError();busy(el,true);status.textContent='Salvando…';
        try {
          const values=Object.fromEntries(channels.map(c=>[c,input(c).value]));
          const cancelScheduled=Boolean(input('accept')?.checked);
          const next=await api('calendar',{id:run.id,version:getCalendar().version,index,time:input('time').value,...values,
            ...(cancelScheduled?{cancelScheduled:true}:{})});
          run=next;update(run);
          if(!current(el))return;
          const updated=getCalendar(),post=updated.posts[index];
          el.querySelector('.ag-version').textContent='Versão '+updated.version;
          entry.querySelector('time').textContent=input('time').value=post.time;
          channels.forEach(c=>input(c).value=post.channels[c]);
          if(cancelScheduled){
            items=items.filter(x=>!(x.run===run.id&&['scheduled','paused'].includes(x.state)));
            routines=routines.filter(x=>x.run!==run.id);
            el.querySelector('[data-act=ag-manage]')?.remove();
            const approve=el.querySelector('[data-act=ag-schedule]');if(approve)approve.hidden=false;
            el.querySelectorAll('[name="accept"]').forEach(x=>x.closest('label').remove());
            el.querySelector('.ag-invalidation').textContent='Os agendamentos pendentes da versão anterior foram cancelados. Revise a nova versão antes de agendar.';
          }
          changed();status.textContent='Alterações salvas.';
        } catch(error){
          if(current(el)){status.textContent=error.message;fail(error)}
        } finally {busy(el,false)}
      };
    });
  }
  function setup(){
    const cal=getCalendar();
    const {channels,posts,version}=cal;
    if(!channels.some(enabled))return;
    const initial=localDay.format(dayAt(localDay.format(Date.now()),2));
    const el=show('Revisar agendamento',`
      <form class="ag-setup">
        <div class="ag-config">
          <label>Primeiro dia<input name="start" type="date" required min="${localDay.format(Date.now())}" value="${initial}"></label>
          <fieldset><legend>Publicar em</legend>
          ${channels.map(c=>`<label class="ag-check"><input name="channel" value="${c}" type="checkbox" ${enabled(c)?'checked':'disabled'}>
            <span>${names[c]}${enabled(c)?'<small class="ag-dest">'+esc(destinations?.[c])+'</small>':' · sem conexão'}</span></label>`).join('')}
          </fieldset>
        </div>
        ${cal.days===7?`<div class="ag-frequency">
          <label>Frequência<select name="frequency">
            <option value="once">Somente esta semana</option>
            <option value="fresh">Toda semana com novas legendas</option>
            <option value="weekly">Toda semana com as mesmas legendas</option>
          </select></label><p class="ag-renew"></p>
        </div>`:''}
        <p>Horário do Recife. Mantenha o Mac acordado, com internet e o serviço do Órbita ativo.</p>
        <div class="ag-tools"><h3>Fotos</h3>${settings.store?.shopify?action('shop','Usar fotos da Shopify','m-stroke'):''}</div>
        <p class="ag-progress" role="status"></p>
        <p class="ag-hint"></p>
        ${posts.length>1?'<p>Para preencher de uma vez, cole no primeiro campo uma lista com um endereço por linha.</p>':''}
        <div class="ag-photos">${posts.map((p,i)=>`<label class="ag-photo"><span><time></time><strong>${esc(p.title)}</strong></span>
            <input name="mediaUrl" type="url" autocomplete="off" spellcheck="false" maxlength="2048" placeholder="https://loja.com.br/foto-${i+1}.jpg">
            <small hidden></small>
          </label>`).join('')}</div>
        <div class="ag-review">
          <strong></strong><p></p>
          <label class="ag-check"><input type="checkbox" name="approved" required>
            <span class="ag-authorization"></span></label>
        </div>
        <div class="ag-tools">${action('edit','Voltar às pautas','ag-light')}
          ${action('confirm','Aprovar e agendar','m-green','disabled')}</div>
      </form>`,editor);
    const form=el.querySelector('form');
    const frequency=form.elements.namedItem('frequency');
    if(frequency)frequency.value=preferences?.frequency||(cal.recurring?'fresh':'once');
    const mode=()=>frequency?.value||'once';
    const start=form.elements.namedItem('start');
    const consent=form.elements.namedItem('approved');
    const urls=Array.from(el.querySelectorAll('[name="mediaUrl"]'));
    const confirm=el.querySelector('[data-act="ag-confirm"]');
    const selected=()=>Array.from(form.querySelectorAll('[name="channel"]:checked'),x=>x.value);
    const explain=()=>{
      const selectedChannels=selected(),ig=selectedChannels.includes('instagram');
      const date=start.value;
      el.querySelector('.ag-hint').textContent=!selectedChannels.length?'Escolha uma rede para continuar.':ig
        ? 'Use um link HTTPS público para uma foto JPEG por pauta.'+(selectedChannels.includes('facebook')?' A mesma foto será usada no Facebook.':'')
        : 'No Facebook, você pode usar uma foto com link HTTPS público ou deixar o campo vazio para publicar só o texto.';
      urls.forEach((input,i)=>{
        input.required=ig;
        const p=posts[i];
        const caption=date?dayText.format(dayAt(date,p.day)):'Dia '+p.day;
        input.closest('label').querySelector('time').textContent=caption+' · '+p.time;
        input.setCustomValidity('');
      });
      const weekly=mode()!=='once',fresh=mode()==='fresh';
      const count=posts.length*selectedChannels.length;
      const photoCount=urls.filter(x=>x.value.trim()).length;
      if(frequency)el.querySelector('.ag-renew').textContent=fresh
        ?'O Social Media usará o Codex para renovar os textos semanalmente. As fotos e os horários serão mantidos.'
        :weekly?'Os mesmos textos, fotos e horários se repetem até você pausar ou encerrar a rotina.':'A programação termina no sétimo dia.';
      el.querySelector('.ag-review strong').textContent=count
        ?title(count,'envio','envios')+(weekly?' por semana':'')+' · '+networks(selectedChannels)
        :'Selecione pelo menos uma rede.';
      const summary=el.querySelector('.ag-review p');
      summary.textContent=selectedChannels.length?title(cal.perDay,'publicação','publicações')+' por dia em cada rede · '+photoCount+' de '+posts.length+' fotos.':'';
      if(!weekly&&items.some(x=>x.run===run.id&&['published','review'].includes(x.state)&&!x.routine))
        summary.textContent+=' Envios realizados ou em conferência serão preservados.';
      el.querySelector('.ag-authorization').textContent=fresh?
        'Autorizo os envios desta semana e a publicação automática de novas legendas nas semanas seguintes, sem nova revisão, até eu pausar ou encerrar.':
        weekly?'Autorizo repetir estes textos, horários e fotos toda semana até eu pausar ou encerrar.':
        'Revisei os textos, os horários e as fotos. Autorizo a publicação nas redes selecionadas.';
      consent.disabled=!selectedChannels.length;
      confirm.textContent=weekly?'Ativar rotina':'Aprovar e agendar';
      confirm.disabled=!consent.checked||consent.disabled;
      preferences={date,channels:selectedChannels,urls:urls.map(input=>input.value),frequency:mode()};
    };
    form.oninput=event=>{
      if(event.target!==consent)consent.checked=false;
      if(event.target.name==='mediaUrl'){
        const hint=event.target.closest('label').querySelector('small');
        hint.hidden=true;hint.textContent='';
      }
      clearError();explain();
    };
    click(el,'shop',async control=>{
      const progress=el.querySelector('.ag-progress');
      clearError();control.disabled=true;consent.checked=false;explain();busy(el,true);
      progress.textContent='Procurando fotos JPEG na Shopify…';
      try{
        const {photos}=await api('socialPhotos');
        if(!current(el))return;
        const words=s=>new Set(s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]{4,}/g)||[]);
        const used=new Set(urls.map(u=>u.value.trim()));
        let filled=0;
        for(const [index,input] of urls.entries()){
          if(input.value.trim())continue;
          const p=posts[index],tokens=words(p.title+' '+Object.values(p.channels).join(' '));
          const score=photo=>[...words(photo.title)].reduce((n,t)=>n+Number(tokens.has(t)),0);
          const best=photos.filter(x=>!used.has(x.url)).sort((a,b)=>score(b)-score(a))[0];
          if(!best)break;
          used.add(best.url);filled++;
          input.value=best.url;
          const info=input.closest('label').querySelector('small');
          info.hidden=false;info.textContent='Sugestão · '+best.title;
          const a=document.createElement('a');a.href=best.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Conferir foto';
          info.append(' · ',a);
        }
        consent.checked=false;explain();
        const missing=urls.filter(u=>!u.value.trim()).length;
        progress.textContent=filled?title(filled,'foto sugerida','fotos sugeridas')+'. Confira se cada foto combina com a pauta. '+(missing?'Faltam '+missing+' fotos.':''):
          missing?'Nenhum outro JPEG compatível encontrado nos produtos ativos.':'Todas as pautas já têm fotos.';
      }finally{busy(el,false);control.disabled=false;if(progress.textContent.startsWith('Procurando'))progress.textContent=''}
    });
    urls[0].onpaste=event=>{
      const lines=event.clipboardData?.getData('text/plain').trim().split(/\r?\n/);
      if(!lines||lines.length<2)return;
      event.preventDefault();
      if(lines.length!==urls.length){
        fail(new Error('Cole exatamente '+urls.length+' endereços, um por linha.'));return;
      }
      urls.forEach((input,i)=>input.value=lines[i].trim());
      el.querySelectorAll('.ag-photo small').forEach(h=>{h.hidden=true;h.textContent=''});
      urls[0].dispatchEvent(new Event('input',{bubbles:true}));
    };
    click(el,'edit',editor);
    click(el,'confirm',()=>form.requestSubmit());
    form.onsubmit=async event=>{
      event.preventDefault();
      if(confirm.disabled||!consent.checked||!selected().length)return;
      clearError();
      const channels=selected();
      const ig=channels.includes('instagram');
      const mediaUrls=urls.map(x=>x.value.trim());
      for(const [i,url] of mediaUrls.entries()){
        if(ig&&Array.from(posts[i].channels.instagram).length>2200){
          fail(new Error('Reduza a legenda de “'+posts[i].title+'” para até 2.200 caracteres.'));return;
        }
        if(!url&&!ig)continue;
        let address;
        try{address=new URL(url)}catch{}
        if(address?.protocol!=='https:'||address.username||address.password||
           ig&&/\.(png|webp|svg|avif|gif|heic|mp4|mov)$/i.test(address.pathname)){
          urls[i].setCustomValidity('Use um link HTTPS público'+(ig?' para uma foto JPEG.':'.'));
          urls[i].reportValidity();return;
        }
      }
      busy(el,true);confirm.disabled=true;confirm.textContent='Agendando…';
      try {
        const weekly=mode()!=='once';
        const result=await api('schedule',{id:run.id,version,start:start.value,mediaUrls,channels,destinations,
          repeat:weekly?'weekly':'once',fresh:mode()==='fresh'});
        if(!current(el))return;
        sync(result);
        if(weekly){list('Rotina ativada. Você pode acompanhar os envios e pausar a qualquer momento.');return}
        const count=items.filter(x=>x.run===run.id&&x.state==='scheduled'&&channels.includes(x.channel)).length;
        list(count?title(count,'publicação agendada','publicações agendadas')+' para '+networks(channels)+'.':'Nenhum novo envio. Confira o histórico desta agenda.');
      } catch(error){
        if(current(el)){consent.checked=false;explain();fail(error);panel.scrollTop=panel.scrollHeight}
      } finally{busy(el,false)}
    };
    if(preferences) {
      start.value=preferences.date;
      for(const field of form.querySelectorAll('[name="channel"]'))field.checked=enabled(field.value)&&preferences.channels.includes(field.value);
      urls.forEach((input,i)=>input.value=preferences.urls[i]||'');
    }
    explain();
  }

  async function review(){
    const el=show('Calendário de publicações','<p role="status">Consultando agendamentos…</p>');
    try{
      await planned();
      if(current(el))editor();
    }catch(error){
      if(!current(el))return;
      el.innerHTML=action('retry','Tentar novamente');
      click(el,'retry',review);fail(error);
    }
  }

  return run?review():home();
};

