'use strict';
window.OrbitaBrain = function({modal,panel,api,btn,icon,esc,opts,open,insert,close,fail,photo},initialQuery='') {
  const labels={nota:'Nota',pedido:'Pedido',resposta:'Resposta',arquivo:'Arquivo',agenda:'Agenda',imagem:'Imagem'};
  const limit=12, date=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'});
  let q=String(initialQuery||'').slice(0,500),kind='',offset=0,revision=0;
  const find=selector=>panel.querySelector('.mem-'+selector);
  const action=(key,label,style='',attrs='')=>btn('mem-'+key,label,'mem-'+key+' '+style,attrs);
  const click=(key,fn)=>{const node=find(key);if(node)node.onclick=e=>{e.stopPropagation();fn()};};
  const alive=node=>node?.isConnected&&panel.contains(node)&&!panel.closest('dialog:not([open])');
  const go=(chat,run)=>Promise.resolve(open(chat,run)).catch(fail);
  const display=(title,html,back)=>{revision++;modal(title,'<section class="mem-body">'+html+'</section>',back)};
  function list(feedback='') {
    display('Cérebro',
      '<div class="mem-head"><p>Encontre conversas e arquivos ou guarde uma decisão para os próximos pedidos.</p>'+
      action('new',icon('plus')+'Nova nota','m-green')+'</div>'+
      '<div class="mem-filters"><label class="mem-field">'+icon('search')+
        '<input class="mem-query" type="search" aria-label="Buscar no Cérebro" maxlength="500" placeholder="Buscar por palavra ou nome…" autocomplete="off"></label>'+
        '<select class="mem-kind" aria-label="Tipo de resultado">'+opts([['','Tudo'],['nota','Notas'],['pedido','Pedidos'],['resposta','Respostas'],['arquivo','Arquivos'],['agenda','Agenda'],['imagem','Imagens']])+'</select></div>'+
      '<div class="mem-summary" role="status"></div><div class="mem-list"></div><div class="mem-pages"></div>');
    const search=find('query'),filter=find('kind'),summary=find('summary'),results=find('list'),pages=find('pages');
    search.value=q;filter.value=kind;
    click('new',()=>edit());
    let timer;
    const reload=async()=>{
      if(!alive(results))return;
      const current=++revision;
      results.setAttribute('aria-busy','true');
      const error=panel.querySelector('.m-err');
      if(error)error.textContent='';
      try {
        const {items,total}=await api('search',{q,kind,limit,offset});
        if(current!==revision||!alive(results))return;
        if(!items.length&&offset>0){offset=Math.max(0,offset-limit);return reload()}
        const counter=total>limit?(offset+1)+' a '+(offset+items.length)+' de '+total:
          total+' '+(total===1?'resultado':'resultados');
        summary.textContent=feedback||counter;
        feedback='';
        results.innerHTML=items.map((item,i)=>{
          const label=[labels[item.kind],item.agent,item.pinned?'Fixada':''].filter(Boolean).join(' · ');
          return '<button type="button" class="mem-result" data-mem-index="'+i+'"><span class="mem-content">'+
            '<span class="mem-byline"><span>'+esc(label)+'</span><time>'+esc(date.format(item.at))+'</time></span>'+
            '<strong>'+esc(item.title||labels[item.kind])+'</strong>'+
            (item.text?'<span class="mem-excerpt">'+esc(item.text.slice(0,520))+'</span>':'')+'</span>'+icon('arrow')+'</button>';
        }).join('');
        if(!items.length) {
          const noFilter=!q&&!kind;
          results.innerHTML='<div class="mem-empty"><strong>'+(noFilter?'Guarde a primeira decisão':'Nenhum resultado')+'</strong><p>'+
            (noFilter?'Uma nota pode registrar a paleta da marca, o tom das legendas ou uma escolha da campanha.':'Experimente outra palavra ou escolha outro tipo.')+'</p>'+
            (noFilter?action('create','Escrever nota','m-stroke'):action('clear','Limpar filtros','m-stroke'))+'</div>';
          click('create',()=>edit());
          click('clear',()=>{q=kind='';offset=0;list()});
        }
        results.querySelectorAll('[data-mem-index]').forEach(button=>{
          button.onclick=e=>{
            e.stopPropagation();
            const item=items[Number(button.dataset.memIndex)];
            if(item.kind==='nota')edit(item);
            else if(item.kind==='arquivo'||item.kind==='imagem')preview(item);
            else go(item.chat,item.run);
          };
        });
        pages.innerHTML=total>limit?action('prev','Anterior','m-stroke',offset?'':'disabled')+
          action('next','Próxima','m-stroke',offset+limit<total?'':'disabled'):'';
        click('prev',()=>{offset=Math.max(0,offset-limit);reload();search.focus()});
        click('next',()=>{offset+=limit;reload();search.focus()});
      } catch(error) {
        if(current!==revision||!alive(results))return;
        summary.textContent='';results.innerHTML=action('retry','Tentar novamente','m-stroke');pages.innerHTML='';
        click('retry',reload);fail(error);
      } finally {if(current===revision)results.removeAttribute('aria-busy')}
    };
    search.oninput=()=>{q=search.value.trim();offset=0;revision++;clearTimeout(timer);timer=setTimeout(reload,180)};
    filter.onchange=()=>{kind=filter.value;offset=0;clearTimeout(timer);reload()};
    search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);reload()}};
    summary.textContent='Buscando…';search.focus({preventScroll:true});reload();
  }
  function edit(note={}) {
    display(note.id?'Editar nota':'Nova nota',
      '<form class="mem-form"><label>Título<input type="text" class="mem-title" maxlength="160" required placeholder="Ex. Tom da campanha de verão"></label>'+
      '<label>O que devemos lembrar?<textarea class="mem-text" rows="6" maxlength="12000" required placeholder="Escreva uma escolha ou orientação para a equipe."></textarea></label>'+
      '<p>Quando o assunto voltar ao chat, o Mestre poderá usar esta nota. Evite senhas, chaves e dados pessoais.</p>'+
      '<label class="mem-toggle"><input type="checkbox" class="mem-pin">Fixar no topo</label>'+
      '<div class="mem-actions">'+(note.id?action('remove','Excluir','mem-danger')+action('insert','Usar no chat','m-stroke'):'')+
      '<button type="submit" class="mem-submit m-green">'+icon('save')+'Salvar nota</button></div>'+
      '<div class="mem-question" hidden><p>Excluir esta nota de forma permanente?</p>'+action('keep','Cancelar','m-stroke')+action('confirm','Excluir nota','mem-danger')+'</div></form>',
      ()=>list());
    const form=find('form'),title=find('title'),text=find('text'),pin=find('pin'),question=find('question');
    title.value=note.title||'';text.value=note.text||'';pin.checked=!!note.pinned;
    title.focus({preventScroll:true});
    function busy(value){for(const el of form.elements)el.disabled=value}
    click('insert',()=>{if(form.reportValidity())insert(title.value.trim()+'\n'+text.value.trim())});
    click('remove',()=>{question.hidden=false;find('actions').hidden=true;find('keep').focus()});
    click('keep',()=>{question.hidden=true;find('actions').hidden=false;find('remove').focus()});
    click('confirm',async()=>{
      busy(true);
      try {await api('remove',{id:note.id});if(alive(form))list('Nota excluída.')}
      catch(error){if(alive(form)){busy(false);fail(error)}}
    });
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!question.hidden||find('submit').disabled)return;
      const payload={id:note.id,title:title.value.trim(),text:text.value.trim(),pinned:pin.checked};
      busy(true);
      try {
        await api('note',payload);
        if(!alive(form))return;
        offset=0;q='';kind='nota';list('Nota salva.');
      }catch(error){if(alive(form)){busy(false);fail(error)}}
    };
  }
  async function preview(item) {
    display(item.kind==='imagem'?'Imagem':'Arquivo','<div class="mem-preview" role="status">Abrindo…</div>'+
      '<div class="mem-actions">'+action('open','Abrir conversa','m-stroke')+'</div>',()=>list());
    const target=find('preview'),actions=find('actions');
    click('open',()=>go(item.chat,item.run));
    try {
      const file=item.kind==='imagem'?{type:'image',src:await photo(item.id)}:await api('attachment',{id:item.run,index:item.index});
      if(!alive(target))return;
      const image=file.type==='image';
      if(image&&!/^data:image\/(?:png|webp|jpeg);base64,/i.test(file.src))throw new Error('Imagem indisponível.');
      const name=file.name||(image?'Orbita-'+item.id+'.'+file.src.match(/^data:image\/(\w+)/)[1]:'Anexo.txt');
      target.innerHTML='<strong>'+esc(name)+'</strong>'+(image?'<img alt="">':'<pre></pre>');
      if(image){const img=target.querySelector('img');img.alt=name;img.src=file.src}
      else {
        target.querySelector('pre').textContent=file.text;
        actions.insertAdjacentHTML('beforeend',action('use','Usar no chat','m-stroke'));
        click('use',()=>insert(file.text));
      }
      const link=document.createElement('a');
      link.className='m-green mem-download';link.textContent='Baixar';link.download=name;
      link.href=image?file.src:'data:text/plain;charset=utf-8,'+encodeURIComponent(file.text);
      actions.append(link);
    }catch(error){if(alive(target)){target.textContent='';fail(error)}}
  }
  list();
};
