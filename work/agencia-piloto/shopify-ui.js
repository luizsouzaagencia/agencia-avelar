(() => {
'use strict';
const svg=(paths,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${paths}</svg>`;
const down=svg('<path d="m6 9 6 6 6-6"/>',15);
const eye=svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');
const copy=svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',15);
const link=svg('<path d="M7 17 18 6M7 6h11v11"/>',16);
const bag=`<svg aria-hidden="true" viewBox="0 0 40 40" width="34" height="34"><path d="M12 15C12 2 23-3 24 12M16 13C18 0 28 0 28 11" fill="none" stroke="#80ae32" stroke-width="1.8"/><path d="M7 11 26 5l4 4 4 .4 3 27L26 39 3 34Z" fill="#92bf40"/><path d="m26 5 4 4 4 .4 3 27L26 39Z" fill="#62962a"/><path d="M22 14c-6-1-11 3-10 8 1 3 6 4 4 6-1 1-3 0-5-1l-1 4c7 5 12 0 11-5-1-4-6-5-4-7 1-1 2-1 4-1Z" fill="white"/></svg>`;
const outbound=(href,text)=>`<a target="_blank" rel="noopener noreferrer" href="${href}">${text} ${link}</a>`;
const copyLine=(text,attr='')=>`<div class="sh-copy"><code ${attr}>${text}</code><button type="button" data-copy aria-label="Copiar ${attr?'escopos':text}">${copy}</button></div>`;
const client=info=>info.configured&&info.mode==='client_credentials';
const access=coupons=>'read_products,read_orders,read_customers'+(coupons?',read_discounts':'');
function guide(coupons){
  const steps=[
    ['Crie o app',`Abra o ${outbound('https://dev.shopify.com/dashboard','Dev Dashboard')} na organização da sua loja. Em Apps, crie um app pelo painel com este nome${copyLine('Órbita')}Na versão do app, desmarque a incorporação no admin (Embed) e use esta URL para o app${copyLine('https://shopify.dev/apps/default-app-home')}Deixe o fluxo de instalação legado desativado.`],
    ['Cole os escopos',`Em Access, cole estas permissões de leitura em Scopes.${copyLine(access(coupons),'data-scopes')}Para importar cupons, marque a opção no formulário antes de copiar.`],
    ['Libere os acessos','Publique a versão pelo botão Release. Se o painel pedir, solicite acesso aos dados protegidos para consultar as métricas de pedidos e clientes.'],
    ['Libere os IPs','Se a loja restringir o acesso por IP, autorize o IP público da rede deste Mac. Sem restrição, siga para o último passo.'],
    ['Instale na loja','No app, clique em Install app e escolha a loja da mesma organização. Confirme as permissões. Em Settings, copie Client ID e Secret. Use o domínio original de Configurações → Domínios da loja.']
  ];
  return `<section class="sh-card sh-guide"><h3>Configure o app na Shopify</h3><p>Faça estes 5 passos antes de conectar.</p>
    ${steps.map(([title,text],i)=>`<details name="sh-guide"><summary><span>${i+1}</span>${title}${down}</summary><div>${text}</div></details>`).join('')}
    <span data-copied role="status"></span></section>
    <div class="sh-card sh-more">${outbound('https://shopify.dev/docs/apps/build/dev-dashboard/create-apps-using-dev-dashboard','Veja como instalar na prática')}</div>`;
}
async function clipboard(button,text,label){
  try{
    await navigator.clipboard.writeText(text);
    label.textContent='Copiado';
    setTimeout(()=>{if(label.textContent==='Copiado')label.textContent=''},2200);
  }catch{
    label.textContent='Use ⌘C para copiar.';
    const el=button.parentElement.querySelector('code');
    if(el)getSelection().selectAllChildren(el);
  }
}
function open({info,api,modal,panel,esc,back,legacy,changed,onShopify,reload}){
  const connected=client(info),old=info.configured&&!connected;
  const domain=info.domain?.replace(/\.myshopify\.com$/i,'')||'';
  const fields=`<div class="sh-fields">
    <label for="sh-domain">Domínio MyShopify</label>
    <div class="sh-input sh-domain"><input id="sh-domain" name="SHOPIFY_STORE_DOMAIN" value="${esc(domain)}" placeholder="sualoja" spellcheck="false" autocapitalize="none" required><span>.myshopify.com</span></div>
    <label for="sh-id">Client ID</label>
    <div class="sh-input"><input id="sh-id" name="SHOPIFY_CLIENT_ID" autocomplete="off" placeholder="Cole o Client ID" autocapitalize="none" spellcheck="false" required></div>
    <label for="sh-secret">Secret</label>
    <div class="sh-input"><input type="password" id="sh-secret" name="SHOPIFY_CLIENT_SECRET" autocomplete="new-password" placeholder="Cole o Secret" spellcheck="false" autocapitalize="none" required>
    <button type="button" data-show-secret aria-label="Mostrar Secret" aria-pressed="false">${eye}</button></div>
    </div>`;
  const check=(key,checked,name,caption)=>`<label class="sh-check"><input type="checkbox" name="${key}" ${checked?'checked':''}><span>${name}<small>${caption}</small></span></label>`;
  modal('Conexões  /  Shopify',`<div class="sh-app">
    <div class="sh-title"><span>${bag}</span><div><h2>Shopify</h2><p>Plataforma global de e-commerce</p></div></div>
    <div class="sh-layout"><div class="sh-main">
      <form autocomplete="off" class="sh-card">
        <h3>${connected?'Sua loja Shopify':'Conecte sua loja Shopify'}</h3>
        ${connected?`<div class="sh-row"><p>${esc(info.domain)}</p><button type="button" data-change>Alterar credenciais</button></div>`:
          `<p>Informe o domínio da sua loja e cole as credenciais do app criado no Dev Dashboard da Shopify.</p>`}
        ${old?'<p>Você já usa um token Admin. A nova conexão só o substitui após a verificação.</p>':''}
        <fieldset ${connected?'hidden disabled':''}>${fields}</fieldset>
        ${check('SHOPIFY_SKIP_CART',info.skipCart,'Pular carrinho','O botão Comprar do Órbita leva direto ao checkout da Shopify.')}
        ${check('SHOPIFY_SYNC_COUPONS',info.syncCoupons,'Importar cupons da Shopify','Escolha um cupom nos links de compra. A Shopify valida o desconto no checkout.')}
        <div class="sh-error" role="alert"></div><button data-reload type="button" class="m-stroke" hidden>Reabrir configuração</button>
        <div class="sh-actions"><button type="submit">${connected?'Salvar alterações':'Conectar loja'}</button><small>Os produtos são sincronizados ao conectar e atualizados a cada 15 min com o painel aberto.</small></div>
      </form>
      <div class="sh-card" data-catalog hidden></div>
    </div>
    <aside>
      <section class="sh-card"><div class="sh-row"><h3>Status da integração</h3>
        <details class="sh-menu"><summary><span class="sh-state" data-state="inactive" role="status">Inativo</span>${down}</summary>
          <div>${info.configured?'<button type="button" data-test>Testar conexão</button><button type="button" data-disconnect>Desconectar</button>':'<button type="button" data-start>Preencher credenciais</button>'}</div>
        </details>
      </div><p data-reason></p></section>
      ${guide(info.syncCoupons)}
      <button type="button" data-legacy>${old?'Gerenciar token Admin':'Usar token Admin'}</button>
    </aside></div></div>`,back);
  const root=panel.querySelector('.sh-app'),find=s=>root.querySelector(s);
  const current=()=>root.isConnected&&root.closest('dialog').open;
  const form=find('form'),group=find('fieldset'),secret=find('#sh-secret'),slug=find('#sh-domain');
  const submit=find('[type=submit]'),visibility=find('[data-show-secret]'),alert=find('.sh-error');
  const menu=find('.sh-menu'),state=find('.sh-state');
  let checking=0;
  find('[data-reload]').onclick=reload;
  function checkConflict(e){
    if(e.status!==409)return;
    ++checking;
    status('error','Revisar',e.message);
    find('[data-catalog]').hidden=true;
    find('[data-reload]').hidden=false;
  }
  function status(code,title,message){
    state.dataset.state=code;state.textContent=title;
    find('[data-reason]').textContent=message;
  }
  function mask(show){
    secret.type=show?'text':'password';
    visibility.setAttribute('aria-pressed',String(show));
    visibility.setAttribute('aria-label',show?'Ocultar Secret':'Mostrar Secret');
  }
  visibility.onclick=()=>mask(secret.type==='password');
  slug.oninput=()=>{
    const match=slug.value.trim().match(/^(?:https:\/\/)?([a-z0-9-]+)\.myshopify\.com\/?$/i);
    if(match)slug.value=match[1].toLowerCase();
  };
  form.elements.SHOPIFY_SYNC_COUPONS.onchange=e=>find('[data-scopes]').textContent=access(e.target.checked);
  for(const b of root.querySelectorAll('[data-copy]'))b.onclick=()=>clipboard(b,b.previousElementSibling.textContent,find('[data-copied]'));
  find('[data-legacy]').onclick=legacy;
  if(connected)find('[data-change]').onclick=e=>{
    group.disabled=group.hidden=!group.hidden;
    e.currentTarget.textContent=group.hidden?'Alterar credenciais':'Cancelar alteração';
    if(group.hidden){secret.value=find('#sh-id').value='';slug.value=domain;mask(false)}else slug.focus();
  };
  async function verify(){
    const id=++checking;
    menu.open=false;
    status('pending','Verificando','Consultando a Shopify…');
    try{
      const result=await api('checkConnection',{service:'shopify',revision:info.revision});
      if(id!==checking||!current())return;
      status('active','Ativo',result.message);
      if(connected)showCatalog({api,esc,current,onShopify,checkConflict,node:find('[data-catalog]'),info});
    }catch(e){
      if(id===checking&&current()){
        status('error','Revisar',e.message);
        find('[data-catalog]').hidden=true;
        checkConflict(e);
      }
    }
  }
  if(info.configured){
    find('[data-test]').onclick=verify;
    find('[data-disconnect]').onclick=()=>{
      menu.open=false;
      if(confirm('Desconectar a Shopify deste Mac? Os produtos e cupons sincronizados vão sair do painel.'))save(true);
    };
    verify();
  }else{
    status('inactive','Inativo','A integração só fica ativa depois que a Shopify confirmar o token de acesso da Admin API.');
    find('[data-start]').onclick=()=>{menu.open=false;slug.focus()};
  }
  form.onsubmit=e=>{e.preventDefault();save(false)};
  async function save(remove){
    if(submit.disabled)return;
    mask(false);alert.textContent='';
    const values=Object.fromEntries(new FormData(form));
    for(const name of ['SHOPIFY_SKIP_CART','SHOPIFY_SYNC_COUPONS'])values[name]=form.elements[name].checked?'1':'0';
    const label=submit.textContent;
    const buttons=[...root.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
    buttons.forEach(b=>b.disabled=true);
    submit.textContent=remove?'Desconectando…':'Verificando…';
    try{
      const next=await api('configure',{service:'shopify',revision:info.revision,...(remove?{remove:true}:{values,updateOptions:group.disabled})});
      secret.value=find('#sh-id').value='';
      if(current())changed(next.shopify);
    }catch(e){
      if(current()){
        checkConflict(e);
        alert.textContent=e.message;
        alert.scrollIntoView({block:'nearest'});
      }
    }finally{
      submit.textContent=label;buttons.forEach(b=>b.disabled=false);
    }
  }
}

function showCatalog({api,esc,current,node,info,manage,onShopify,checkConflict}){
  const owner=node.closest('.m-panel')||node.parentElement;
  node.hidden=false;
  node.innerHTML=`<div class="sh-row"><h3>Produtos da Shopify</h3>
    <div>${manage?'<button type="button" data-manage>Gerenciar</button>':''}
    <button type="button" data-sync>Atualizar</button></div></div>
    <p role="status" data-time></p><span role="status" data-copy-result></span><div class="sh-error" role="alert"></div>
    <div class="sh-filters" hidden><input type="search" aria-label="Buscar produto ou SKU" placeholder="Buscar produto ou SKU">
    <select data-coupon aria-label="Cupom de desconto" hidden></select></div>
    <div data-products></div><button data-more type="button" hidden>Ver mais produtos</button>`;
  const find=s=>node.querySelector(s),search=find('input'),coupons=find('select'),message=find('[data-time]');
  const refresh=find('[data-sync]'),error=find('.sh-error'),list=find('[data-products]'),more=find('[data-more]');
  const valid=()=>current()&&message.isConnected&&!node.hidden;
  if(manage)find('[data-manage]').onclick=manage;
  let timer,data,limit=8;
  const watch=new MutationObserver(()=>{
    if(!valid()){clearTimeout(timer);watch.disconnect()}
  });
  watch.observe(owner,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  function render(){
    const term=search.value.trim().toLowerCase();
    const rows=data.products.filter(p=>(p.title+' '+p.sku).toLowerCase().includes(term));
    const selected=data.coupons.find(c=>c.active&&c.code===coupons.value);
    more.hidden=rows.length<=limit;
    list.innerHTML=rows.slice(0,limit).map(p=>{
      const url=p.available&&p.url?new URL(p.url):null;
      if(url&&selected)url.searchParams.set('discount',selected.code);
      const price=new Intl.NumberFormat('pt-BR',{style:'currency',currency:p.currency}).format(p.price);
      return `<article class="sh-product">
        ${p.image?`<img loading="lazy" src="${esc(p.image)}" alt="" referrerpolicy="no-referrer">`:''}
        <div><strong>${esc(p.title)}</strong><small>${esc([price,p.sku].filter(Boolean).join(' · '))}</small></div>
        ${url?`<div><a data-buy target="_blank" rel="noopener noreferrer" href="${esc(url.href)}">Comprar ${link}</a>
          <button type="button" data-link aria-label="Copiar link de ${esc(p.title)}" title="Copiar link de compra">${copy}</button></div>`:'<small>Indisponível</small>'}
        </article>`;
    }).join('')||'<p>'+(term?'Nenhum resultado para essa busca.':'Nenhum produto ativo nesta loja.')+'</p>';
    for(const button of list.querySelectorAll('[data-link]'))button.onclick=()=>clipboard(button,button.previousElementSibling.href,find('[data-copy-result]'));
    for(const image of list.querySelectorAll('img'))image.onerror=()=>image.remove();
  }
  async function load(force){
    if(!valid()||refresh.disabled)return;
    clearTimeout(timer);refresh.disabled=true;error.textContent='';message.textContent='Sincronizando…';
    try{
      const result=await api('shopifySync',{refresh:force,revision:info.revision});
      if(!valid())return;
      if(result.domain!==info.domain||result.skipCart!==info.skipCart||result.syncCoupons!==info.syncCoupons)
        throw Error('A configuração mudou. Abra a loja de novo.');
      data=result;
      const codes=data.coupons.filter(c=>c.active),last=coupons.value;
      const count=new Set(data.products.map(p=>p.id)).size;
      onShopify({count,shopName:data.shopName});
      const time=new Date(data.syncedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      message.textContent=[count+(count===1?' produto':' produtos'),data.syncCoupons?codes.length+(codes.length===1?' cupom ativo':' cupons ativos'):'','Atualizado às '+time].filter(Boolean).join(' · ');
      find('.sh-filters').hidden=!data.products.length;coupons.hidden=!codes.length;
      coupons.innerHTML='<option value="">Sem cupom</option>'+codes.map(c=>`<option value="${esc(c.code)}">${esc(c.code)}</option>`).join('');
      if(codes.some(c=>c.code===last))coupons.value=last;
      render();
    }catch(e){
      if(!valid())return;
      checkConflict?.(e);
      message.textContent='';error.textContent=e.message;list.replaceChildren();
      more.hidden=find('.sh-filters').hidden=true;
    }finally{
      refresh.disabled=false;
      if(valid())timer=setTimeout(()=>load(false),900000);
    }
  }
  search.oninput=()=>{limit=8;render()};
  coupons.onchange=render;
  more.onclick=()=>{limit+=8;render()};
  refresh.onclick=()=>load(true);
  load(false);
}
async function shelf({api,esc,current,section,manage,onShopify}){
  const node=document.createElement('div');
  node.className='sh-card';node.dataset.catalog='';
  section.hidden=true;section.replaceChildren();
  try{
    const {shopify:info}=await api('connections');
    if(!current())return;
    if(!client(info)){onShopify(null);return}
    onShopify({});
    section.hidden=false;section.append(node);
    showCatalog({api,esc,current,node,info,manage,onShopify});
  }catch{
    if(!current())return;
    section.hidden=false;section.textContent='Não foi possível consultar a conexão da loja.';
  }
}
window.OrbitaShopify={open,shelf};
})();
