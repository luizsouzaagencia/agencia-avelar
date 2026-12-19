// Only the dialog holds a candidate token. Never persist it in workspace or chat state.
window.OrbitaIntegrations=function({root,account,desk,show,signal}){
  const web=window.OrbitaWeb;
  const names={instagram:'Instagram',facebook:'Facebook',shopify:'Shopify',firebase:'Firebase',voice:'ElevenLabs',codex:'Codex'};
  const social=['instagram','facebook'];
  const esc=text=>String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const paths={
    instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.25"/><circle cx="17.6" cy="6.5" r=".65" fill="currentColor"/>',
    facebook:'<path fill="currentColor" stroke="none" d="M22 12a10 10 0 1 0-11.6 9.87v-6.96H8V12h2.4V9.8c0-2.46 1.46-3.82 3.7-3.82 1.1 0 2.21.2 2.21.2v2.48h-1.25c-1.24 0-1.63.78-1.63 1.57V12h2.78l-.45 2.91h-2.33v6.96A10 10 0 0 0 22 12Z"/>',
    shopify:'<path d="m5.2 7 13.4-1 2 15-17 0L5.2 7Zm3.1-.2C8.4.5 15.8.4 16 6.2M14.2 10.4c-3.2-1-5.2 1.9-2.4 3.1 3.4 1.4 1.5 4.4-2.1 3.4"/>',
    firebase:'<path d="M5 18 7 3l4 7 2-5 2 5 3-3 2 11-8 4ZM5 18l10-8M5 18l6-8"/>',
    voice:'<path stroke-width="3.1" stroke-linecap="butt" d="M8.6 3v18m6.8-18v18"/>',
    codex:'<rect x="2" y="4" width="20" height="16" rx="4"/><path d="m7 9 3 3-3 3m6 0h4"/>'
  };
  function mark(s){
    return '<span class="ig-mark ig-'+s+'"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+paths[s]+'</svg></span>';
  }
  const btn=(attr,label,kind='ghost')=>'<button class="btn '+kind+'" type="button" '+attr+'>'+label+'</button>';
  const label=(s,info)=>info?.name?(s==='instagram'?'@':'')+info.name:info?.id?'ID '+info.id:names[s];
  let active,info,busy=false;
  root.innerHTML='<header class="view-head"><div><h1>Integrações</h1><p>Gerencie as contas que o Órbita usa na sua operação.</p></div>'+
    btn('data-ig-reload','Atualizar')+'</header><p class="ig-feedback" role="status" tabindex="-1"></p><div class="ig-body"></div>'+
    '<dialog aria-labelledby="ig-heading"><form autocomplete="off" method="dialog"></form></dialog>';
  const get=q=>root.querySelector(q);
  const feedback=get('.ig-feedback'),body=get('.ig-body'),dlg=get('dialog'),form=get('form');
  const alive=run=>active===run&&!run.signal.aborted;
  function message(text='',error=false){
    feedback.textContent=text;
    feedback.classList.toggle('ig-danger',error);
  }
  function row(service,detail,tag,connected,controls){
    return '<div class="ig-row" data-provider="'+service+'">'+mark(service)+'<div class="ig-title"><h3>'+names[service]+'</h3><p>'+esc(detail)+'</p></div>'+
      '<div class="ig-state'+(connected?' is-on':'')+'">'+esc(tag)+'</div><div class="ig-actions">'+controls+'</div></div>';
  }
  function network(s){
    const data=info[s],linked=data.configured;
    const identity=linked?label(s,data):s==='instagram'?'Conta profissional vinculada à sua Página.':'Página da sua empresa no Facebook.';
    const last=Number.isFinite(Date.parse(data.verifiedAt))?' · Verificada em '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(data.verifiedAt)):'';
    let actions=linked?btn('data-test="'+s+'" aria-label="Testar '+names[s]+'"','Testar'):'';
    if(!data.external){
      actions+=btn('data-connect="'+s+'" aria-label="'+(linked?'Reconectar ':'Conectar ')+names[s]+'"',linked?'Reconectar':'Conectar',linked?'ghost':'primary');
      if(linked)actions+=btn('data-disconnect="'+s+'" aria-label="Desconectar '+names[s]+'"','Desconectar','ig-remove');
    }
    return row(s,identity+last,linked?(web?'Conectado na web':'Configurado no Mac'):'Não conectado',linked,actions);
  }
  function section(heading,content,help=''){
    return '<section class="ig-section"><h2>'+heading+'</h2><div class="ig-group">'+content+'</div>'+(help?'<p class="ig-help">'+help+'</p>':'')+'</section>';
  }
  function render(data){
    info=data;
    desk.socialStatus(info);
    const shop=data.shopify,paired=web?.paired(account.id);
    const configure=s=>btn('data-manage="'+s+'"',data[s]?.configured?'Gerenciar':'Configurar');
    body.innerHTML=section(web?'Redes sociais na web':'Redes sociais da agenda no Mac',social.map(network).join(''),
        web?'A agenda usa as contas do Mac. Para agendar posts, abra o Órbita no Mac e conecte cada rede em Integrações. Alterações feitas aqui valem só para a web.':
        'Confira as contas antes de aprovar a agenda. Nos horários de publicação, mantenha este Mac acordado, com internet e o serviço do Órbita ativo.')+
      section('Loja e vendas',row('shopify',shop.domain||'Pedidos, faturamento e vendas por país.',shop.configured?'Conectada':'Não conectada',shop.configured,
        (shop.configured?btn('data-sales','Ver vendas'):'')+(web?'':configure('shopify')))+
        (!web?row('firebase','Clientes e pedidos do Firestore.',data.firebase?.configured?'Configurado':'Não conectado',data.firebase?.configured,configure('firebase')):''))+
      section('Ferramentas do Mac',row('codex','Conversas, agentes e arquivos locais.',web?(paired?'Conectado':'Neste Mac'):'Aplicativo local',paired,
        btn('data-manage="codex"',paired?'Gerenciar':'Ver conexão'))+
        (web?'<details class="ig-more"><summary>Firebase e ElevenLabs</summary><p>Abra o aplicativo do Órbita no Mac. Em Integrações, escolha Firebase para consultar o Firestore ou ElevenLabs para configurar a voz.</p></details>':
        row('voice','Voz e narração dos vídeos.','No Mac',false,configure('voice'))));
  }
  function lock(on){
    busy=on;
    body.inert=on;
    get('[data-ig-reload]').disabled=on;
    root.setAttribute('aria-busy',String(on));
  }
  async function request(data,run){
    const life=AbortSignal.any([signal,run.signal,AbortSignal.timeout(35000)]);
    let res,result;
    try{
      res=await fetch(web?'/api/integrations':'/api/desk/integrations',{
        method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:life,
        headers:{'Content-Type':'application/json','X-Orbita-Account':account.id},body:JSON.stringify(data)
      });
      result=await res.json();
    }catch{throw Error('Não foi possível confirmar a conexão. Atualize a lista e tente novamente.')}
    if(res.status===401&&alive(run)){window.OrbitaAccount.expired();throw Error('A sessão terminou.')}
    if(!res.ok)throw Object.assign(Error(result?.error||'Não foi possível verificar a conexão.'),{status:res.status});
    if(data.action!=='discover'&&(!result?.shopify||!result.instagram||!result.facebook))throw Error('Atualize o painel para carregar as integrações.');
    return result;
  }
  async function refresh(service){
    if(busy||!active)return;
    const run=active;
    if(web&&account.localPair){
      body.innerHTML='<p>Para gerenciar as redes da loja, entre com o e-mail da conta vinculada.</p><a href="#integracoes" data-signin>Entrar com e-mail</a>';
      return;
    }
    lock(true);
    message(service?'Testando o acesso ao '+names[service]+'…':'Consultando integrações…');
    try{
      const data=await request(service?{action:'test',service,revision:info[service].revision}:{action:'status'},run);
      if(!alive(run))return;
      render(data);
      message(service?'Acesso confirmado para '+label(service,data[service])+(web?' na web.':' neste Mac.'):'');
    }catch(e){
      if(!alive(run))return;
      if(!service||e.status===409){body.replaceChildren();info=null}
      message(e.message,true);
    }finally{if(alive(run))lock(false)}
  }
  function resetDialog(){
    form.onsubmit=null;
    form.replaceChildren();
    if(dlg.open)dlg.close();
  }
  function edit(service,disconnect=false){
    const run=active;
    if(!run||busy||!info)return;
    let token='',found=null;
    const title=names[service];
    function paint(heading,html,cta){
      form.innerHTML='<h2 id="ig-heading">'+esc(heading)+'</h2>'+html+
       '<p class="ig-danger" role="alert"></p><footer>'+btn('data-cancel','Cancelar')+
       '<button type="submit" class="btn primary">'+cta+'</button></footer>';
      if(!dlg.open)dlg.showModal();
      dlg.scrollTop=0;
    }
    function enter(){
      token='';found=null;
      paint('Conectar '+title,
       '<p>O Órbita usa o token da Página do Facebook para localizar a Página e o Instagram profissional vinculado.</p>'+
       '<label class="ig-field">Token de acesso da Página<input type="password" autocomplete="off" maxlength="8192" required spellcheck="false" autocapitalize="none" placeholder="Cole o token da Página"></label>'+
       '<details class="ig-how"><summary>Como obter o token</summary><ol>'+
       '<li>Na Meta, vincule o Instagram profissional à Página que você administra.</li>'+
       '<li>Abra o <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener noreferrer">Explorador da API Graph ↗</a> e selecione seu aplicativo da Meta.</li>'+
       '<li>Autorize a leitura da Página e do Instagram. Selecione a Página em “Usuário ou Página” e copie o token gerado.</li></ol>'+
       '<p>Permissões para o Instagram</p><code>pages_show_list, pages_read_engagement, instagram_basic, instagram_content_publish</code>'+
       '<p>Para publicar na Página, inclua <code>pages_manage_posts</code>.</p></details>'+
       '<p class="ig-fine">Use apenas o token da Página. Não cole sua senha. '+(web?'A credencial será criptografada no servidor.':'A credencial ficará restrita ao seu usuário no Mac.')+'</p>','Verificar contas');
      get('input[type=password]').focus();
    }
    function choose(){
      const choices=[service,...social.filter(s=>s!==service)].filter(s=>found[s]&&!info[s].external);
      paint('Escolha as contas','<p>Confira as contas encontradas antes de salvar.</p>'+
        choices.map(s=>{
          const changing=info[s].configured&&info[s].id!==found[s].id;
          return '<label class="ig-choice">'+mark(s)+'<span><strong>'+esc(label(s,found[s]))+'</strong><small>'+names[s]+
            (changing?' · Substitui '+esc(label(s,info[s])):'')+'</small></span>'+
            '<input type="checkbox" value="'+s+'" '+(service===s?'checked':'')+'></label>';
        }).join('')+(found.notice?'<p class="ig-fine">'+esc(found.notice)+'</p>':'')+btn('data-back','Usar outro token','ig-back'),'Conectar');
      const boxes=form.querySelectorAll('input[type=checkbox]');
      const update=()=>{get('button[type=submit]').disabled=!form.querySelector('input:checked')};
      boxes.forEach(el=>el.onchange=update);
      update();
      get('[data-back]').onclick=enter;
      (boxes[0]||get('[data-back]')).focus();
    }
    if(disconnect)paint('Desconectar '+title+'?', '<p>O Órbita vai remover o acesso a <strong>'+esc(label(service,info[service]))+'</strong> '+(web?'apenas na web. A agenda do Mac continuará como está.':'neste Mac.')+' As publicações existentes serão mantidas.</p>','Desconectar');
    else enter();
    form.onsubmit=async event=>{
      event.preventDefault();
      if(busy||!alive(run))return;
      let data;
      if(disconnect)data={action:'disconnect',service,revision:info[service].revision};
      else if(!found){
        token=get('input[type=password]').value.trim();
        if(!token){get('[role=alert]').textContent='Cole o token da Página.';return}
        data={action:'discover',token};
      }else{
        const channels=Array.from(form.querySelectorAll('input:checked'),box=>box.value);
        if(!channels.length)return;
        const ids={},revisions={};
        for(const s of channels){ids[s]=found[s].id;revisions[s]=info[s].revision}
        data={action:'connect',channels,ids,revisions,token};
      }
      const submit=get('button[type=submit]'),caption=submit.textContent;
      get('[role=alert]').textContent='';
      submit.textContent=data.action==='discover'?'Verificando…':'Salvando…';
      form.querySelectorAll('button,input').forEach(el=>el.disabled=true);
      lock(true);
      try{
        const result=await request(data,run);
        if(!alive(run)||!dlg.open)return;
        if(data.action==='discover'){found=result;choose();return}
        const status=(disconnect?title+' desconectado':'Conexão salva para '+data.channels.map(s=>names[s]).join(' e '))+(web?' na web.':' neste Mac.');
        token='';resetDialog();render(result);message(status);feedback.focus();
      }catch(e){
        if(!alive(run)||!dlg.open)return;
        if(e.status===409){resetDialog();message(e.message+' Clique em Atualizar.',true)}
        else get('[role=alert]').textContent=e.message;
      }finally{
        if(alive(run)){
          lock(false);
          if(submit.isConnected){
            form.querySelectorAll('button,input').forEach(el=>el.disabled=false);
            submit.textContent=caption;
          }
        }
      }
    };
  }
  dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();else resetDialog()},{signal});
  root.addEventListener('click',e=>{
    const b=e.target.closest('button,a');
    if(!b||busy||!active)return;
    const d=b.dataset;
    if('cancel' in d)resetDialog();
    if('igReload' in d)refresh();
    if('sales' in d)show('sales');
    if('signin' in d){e.preventDefault();location.hash='integracoes';location.reload()}
    if(d.connect)edit(d.connect);
    if(d.disconnect)edit(d.disconnect,true);
    if(d.test)refresh(d.test);
    if(d.manage)desk.manageService(d.manage);
  },{signal});
  function leave(){
    active?.abort();active=null;info=null;
    resetDialog();lock(false);body.replaceChildren();message();
  }
  window.addEventListener('pagehide',leave,{signal});
  window.addEventListener('pageshow',e=>{if(e.persisted&&!root.hidden)open()},{signal});
  function open(){
    leave();active=new AbortController();refresh();
  }
  return {show:open,leave};
};
