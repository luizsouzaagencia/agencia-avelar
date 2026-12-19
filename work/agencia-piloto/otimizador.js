(() => {
'use strict';

function sourceUrl(value){
  if(typeof value!=='string')return;
  try{
    const link=new URL(value);
    if(link.protocol!=='https:'||link.username||link.password||!link.hostname.includes('.')||
      /(^|\.)(localhost|internal|local|lan)$|^[\d.]+$/i.test(link.hostname.replace(/\.$/,'')))return;
    return link;
  }catch{return}
}

window.OrbitaLearning=async function(helpers,target){
  const {modal,panel,api,btn,icon,esc,opts,open,close,fail,settings,feedbackChanged,research}=helpers;
  const action=(key,label,style='',attrs='')=>btn('ot-'+key,label,'ot-'+key+' '+style,attrs);
  const agents=[...new Set((settings.agents||[]).filter(a=>typeof a==='string'&&a&&a!=='Automático'&&a!=='Otimizador'))];
  let selected=target?.agent||'',data,busy=false,expanded=false;
  const current=el=>el.isConnected&&panel.contains(el)&&!panel.closest('dialog:not([open])');
  const clearError=()=>{const error=panel.querySelector('.m-err');if(error)error.textContent=''};
  function show(title,name,html){
    modal(title,'<div class="ot-shell ot-'+name+'">'+html+'</div>');
    const root=panel.querySelector('.ot-shell');
    root.addEventListener('click',e=>{if(e.target.closest('[data-act]'))e.stopPropagation()});
    return root;
  }
  function message(e,el){if(current(el))fail(e)}
  function focus(node){node?.focus({preventScroll:true})}

  async function load(){
    const root=show(target?'Avaliar entrega':'Otimizador','loading','<p role="status">Carregando preferências…</p>');
    try{
      data=await api('learning',{});
      if(!current(root))return;
      if(target)rate();else home();
    }catch(e){
      if(!current(root))return;
      root.innerHTML=action('retry','Tentar novamente','m-stroke');
      root.querySelector('.ot-retry').onclick=load;
      fail(e);
    }
  }

  function rate(){
    const previous=data.feedback?.find(row=>row.id===target.id&&row.agent===target.agent);
    let value=previous?.value||0;
    const root=show('Avaliar entrega','review',
      '<form class="ot-form"><div class="ot-kicker">'+esc(target.agent)+'</div>'+
      '<h3 id="ot-question">Esta entrega foi útil?</h3>'+
      '<div class="ot-choice" role="group" aria-labelledby="ot-question">'+
        action('positive','Foi útil','','aria-pressed="false"')+
        action('negative','Não foi útil','','aria-pressed="false"')+
      '</div><label class="ot-comment" for="ot-text">Comentário <span>Opcional</span></label>'+
      '<textarea id="ot-text" class="ot-text" rows="4" maxlength="500" placeholder="O que vale manter ou mudar na próxima entrega?"></textarea>'+
      '<div class="ot-hint"><p>Evite links, senhas e dados pessoais.</p><span class="ot-count"></span></div>'+
      (data.autoResearch===true?'<p class="ot-auto-hint" hidden>Uma avaliação negativa pode iniciar uma pesquisa com o modelo do chat.</p>':'')+
      '<div class="ot-actions">'+(value?action('clear','Remover avaliação'):'')+
      '<button type="submit" class="ot-save m-green">Salvar avaliação</button></div></form>');
    const get=key=>root.querySelector('.ot-'+key);
    const form=get('form'),text=get('text');
    text.value=previous?.text||'';
    text.oninput=()=>{get('count').textContent=text.value.length+' / 500'};
    text.oninput();
    function choose(n){
      value=n;
      get('positive').setAttribute('aria-pressed',String(n===1));
      get('negative').setAttribute('aria-pressed',String(n===-1));
      get('save').disabled=!n;
      if(get('auto-hint'))get('auto-hint').hidden=n!==-1;
    }
    choose(value);
    get('positive').onclick=()=>choose(1);
    get('negative').onclick=()=>choose(-1);
    if(get('clear'))get('clear').onclick=()=>save(0);
    form.onsubmit=e=>{e.preventDefault();if(value)save(value)};
    focus(get(value===-1?'negative':'positive'));
    async function save(score){
      if(busy||!current(root))return;
      busy=true;clearError();
      const comment=text.value.trim();
      for(const input of form.elements)input.disabled=true;
      try{
        data=await api('feedback',{id:target.id,agent:target.agent,value:score,...(score&&comment?{text:comment}:{})});
        feedbackChanged(data.feedback);
        if(!current(root))return;
        const done=show('Avaliar entrega','saved','<h3 role="status">'+
          (score?'Avaliação salva.':'Avaliação removida.')+'</h3>'+
          (data.researchId?'<p class="ot-started" role="status">O Otimizador começou uma pesquisa. Acompanhe em Conversas.</p>':'')+
          '<div class="ot-actions">'+action('show','Ver preferências de '+esc(target.agent),'m-stroke')+
          action('done','Concluir','m-green')+'</div>');
        done.querySelector('.ot-show').onclick=()=>home();
        done.querySelector('.ot-done').onclick=close;
        focus(done.querySelector('.ot-done'));
      }catch(e){
        if(!current(root))return;
        for(const input of form.elements)input.disabled=false;
        choose(value);message(e,root);
      }finally{busy=false}
    }
  }

  function home(){
    const root=show('Otimizador','home',
      '<p class="ot-intro">Cada agente segue suas preferências de estilo. Um ajuste passa a valer quando você o repete ou pede para usá-lo sempre.</p>'+
      '<div class="ot-filters" role="group" aria-label="Filtrar por agente"></div>'+
      '<div class="ot-status" role="status"></div><div class="ot-list"></div>'+
      '<div class="ot-lookup"><div><h3>Buscar referências</h3>'+
        '<p>Você envia o pedido pelo chat e aprova cada sugestão antes de usá-la.</p></div>'+
        '<div class="ot-ask"></div></div>'+
      '<label class="ot-auto"><input type="checkbox" class="ot-auto-toggle" aria-describedby="ot-auto-desc" '+(data.autoResearch===true?'checked':'')+'>'+
        '<span><strong>Pesquisar após avaliações negativas</strong>'+
        '<span id="ot-auto-desc">No máximo uma pesquisa por agente a cada 24 horas, usando o modelo escolhido no chat. As sugestões aguardam sua aprovação.</span></span></label>'+
      '<div class="ot-mode" role="status"></div>');
    const get=key=>root.querySelector('.ot-'+key);
    const names=[...new Set([...agents,...data.items.map(r=>r.agent).filter(a=>a&&a!=='Otimizador'&&a!=='Automático')])];
    const first=['Design','Copy','Social Media'].filter(a=>names.includes(a));
    const others=names.filter(a=>!first.includes(a));
    const labels={active:'Em uso',suggested:'Para aprovar',paused:'Pausada'};
    let confirming;
    function filters(){
      const filter=name=>action('filter',esc(name||'Todos'),'','data-ot-agent="'+esc(name)+'" aria-pressed="'+(selected===name)+'"');
      const extra=others.includes(selected)?selected:'';
      get('filters').innerHTML='<div class="ot-row">'+['',...first,...(extra?[extra]:[])].map(filter).join('')+
        (others.length? action('more',(expanded?'Menos':'Mais')+icon('down'),'','aria-expanded="'+expanded+'" aria-controls="ot-others"'):'')+
        '</div><div class="ot-row ot-extras" id="ot-others" '+(expanded?'':'hidden')+'>'+others.filter(name=>name!==extra).map(filter).join('')+'</div>';
    }
    function ask(){
      const options=agents.map(a=>[a,a]);
      const ready=agents.includes(selected);
      get('ask').innerHTML=(ready?'':'<select class="ot-agent" aria-label="Agente para a pesquisa">'+opts([['','Escolha um agente'],...options])+'</select>')+
        action('research',icon('search')+'Preparar no chat','m-stroke',ready?'':'disabled');
      const select=get('agent');
      if(select)select.onchange=()=>{get('research').disabled=!select.value};
    }
    function origin(item){
      const url=sourceUrl(item.url);
      return '<div class="ot-links">'+(item.chat&&item.run?action('origin','Ver pedido'+icon('arrow')):'')+
        (url?'<a class="ot-source" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="'+esc(url.href)+'">Fonte · '+esc(url.hostname.replace(/^www\./,''))+icon('in')+'</a>':'')+'</div>';
    }
    function rule(item,overflow){
      const external=!!item.url||['external','research','web'].includes(item.source);
      const count=Number(item.count);
      const info=external&&item.source?'Pesquisa · '+item.source:external?'Pesquisa':count>1?count+' pedidos':'Chat';
      const controls=item.state==='active'?action('pause','Pausar','m-stroke'):
        action('activate',item.state==='paused'?'Retomar':'Aprovar',item.state==='paused'?'m-stroke':'m-green');
      const confirm=confirming===item.id;
      return '<article class="ot-rule" data-ot-id="'+esc(item.id)+'" data-state="'+esc(item.state)+'">'+
        '<div class="ot-byline"><span><strong>'+esc(item.agent)+'</strong> · '+esc(info)+'</span><span class="ot-state">'+esc(overflow?'Em espera':labels[item.state])+'</span></div>'+
        '<p class="ot-copy">'+esc(item.rule)+'</p>'+
        (confirm?'<div class="ot-confirming"><span>Remover esta preferência?</span><div>'+action('keep','Cancelar','m-stroke')+action('confirm','Remover')+'</div></div>':
        '<div class="ot-bottom">'+origin(item)+'<div class="ot-tools">'+controls+action('dismiss','Remover')+'</div></div>')+
      '</article>';
    }
    function draw(notice='',id){
      const items=data.items.filter(r=>Object.hasOwn(labels,r.state)&&(!selected||selected===r.agent));
      const oldTop=panel.scrollTop;
      const counts=new Map();
      const lines=items.map(item=>{
        if(item.state==='active')counts.set(item.agent,(counts.get(item.agent)||0)+1);
        return rule(item,item.state==='active'&&counts.get(item.agent)>6);
      });
      const limit=[...counts.values()].some(n=>n>6);
      get('list').innerHTML=(limit?'<p class="ot-limit">Cada agente usa as seis preferências ativas mais recentes. Pause uma delas para liberar a próxima da fila.</p>':'')+lines.join('')||
        '<div class="ot-empty"><h3>Nenhuma preferência'+(selected?' para '+esc(selected):'')+' ainda</h3>'+
        '<p>Ao conversar com o agente, experimente pedir “Use sempre frases curtas”.</p></div>';
      get('status').textContent=notice;
      if(notice==='Preferência removida.'&&id)get('status').insertAdjacentHTML('beforeend',action('undo','Restaurar em pausa','m-stroke','data-restore="'+esc(id)+'"'));
      panel.scrollTop=oldTop;
      if(id){
        const row=[...root.querySelectorAll('.ot-rule')].find(el=>el.dataset.otId===id);
        focus(row?.querySelector('.ot-keep,.ot-activate,.ot-pause')||get('filter'));
      }
    }
    function lock(){
      busy=true;clearError();
      const nodes=[...root.querySelectorAll('button:enabled,select:enabled,input:enabled')];
      nodes.forEach(n=>n.disabled=true);
      return ()=>{busy=false;nodes.forEach(n=>n.disabled=false)};
    }
    get('auto-toggle').onchange=async e=>{
      if(busy||!current(root))return;
      const toggle=e.target,unlock=lock(),enabled=toggle.checked;
      get('mode').textContent='Salvando…';
      try{
        const result=await api('researchMode',{enabled});
        if(!current(root))return;
        data.autoResearch=result.autoResearch===true;
        toggle.checked=data.autoResearch;
        get('mode').textContent=toggle.checked?'Pesquisa automática ativada.':'Pesquisa automática desativada.';
      }catch(e){
        toggle.checked=data.autoResearch===true;
        get('mode').textContent='';
        message(e,root);
      }finally{unlock()}
    };
    async function change(item,state){
      const unlock=lock();
      try{
        const updated=await api('learnChange',{id:item.id,state});
        if(!current(root))return;
        data=updated;confirming=null;
        get('auto-toggle').checked=data.autoResearch===true;
        draw(state==='active'?'Preferência em uso.':state==='paused'?'Preferência pausada.':'Preferência removida.',item.id);
      }catch(e){message(e,root)}
      finally{unlock()}
    }
    root.onclick=async e=>{
      const b=e.target.closest('button');
      if(!b||busy||!current(root))return;
      const name=b.dataset.act;
      clearError();
      if(name==='ot-undo'){
        const row=data.items.find(x=>x.id===b.dataset.restore&&x.state==='dismissed');
        if(row)return change(row,'paused');
      }
      if(name==='ot-more'){expanded=!expanded;filters();focus(get('more'));return}
      if(name==='ot-filter'){
        selected=b.dataset.otAgent;expanded=false;confirming=null;
        filters();ask();draw();focus(root.querySelector('.ot-filter[aria-pressed=true]'));
        return;
      }
      if(name==='ot-research'){
        const agent=get('agent')?.value||selected;
        if(!agents.includes(agent))return;
        try{await research(agent)}catch(e){fail(e)}
        return;
      }
      const id=b.closest('.ot-rule')?.dataset.otId,item=data.items.find(r=>r.id===id);
      if(!item)return;
      if(name==='ot-origin'){try{await open(item.chat,item.run)}catch(e){fail(e)}return}
      if(name==='ot-dismiss'||name==='ot-keep'){confirming=name==='ot-dismiss'?id:null;draw('',id);return}
      if(name==='ot-confirm'&&confirming===id)return change(item,'dismissed');
      if(name==='ot-activate')return change(item,'active');
      if(name==='ot-pause')return change(item,'paused');
    };
    filters();ask();draw();
    focus(root.querySelector('.ot-filter[aria-pressed=true]'));
  }
  await load();
};
})();
