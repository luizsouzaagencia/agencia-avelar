"""Assemble the approved interactive sales view in the agency shell."""
import json
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
work = here.parent
shell = (work / "dashboard-fragment.html").read_text()
start = shell.index('<section class="pv-team"')
end = shell.index('</section>', start) + len('</section>')
team = """<button class="pv-team" type="button" data-open-agents aria-label="Abrir constelação de agentes"><span class="pv-team-content"><span class="pv-orbit" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="pv-team-name">AGENTES</span><span class="pv-team-state">Ver equipe</span></span></button>"""
shell = shell[:start] + team + shell[end:]
data = json.dumps(json.loads((work / "globe-data.json").read_text()), separators=(',', ':'), ensure_ascii=False).replace('<', r'\u003c')
styles = """<style>html,body{margin:0}html{background:#f7f9f7;color-scheme:light}html[data-theme="dark"]{background:#101915;color-scheme:dark}</style>"""
parts = ['<!doctype html><html lang="pt-BR" data-sales-mode="account" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vendas da loja</title>'+styles+'</head><body>', shell]
for library in ('d3-array','d3-geo'):
    parts.append('<script>\n/*\n'+(work / (library+'-LICENSE.txt')).read_text()+'\n*/\n'+(work / (library+'.min.js')).read_text()+'\n</script>')
parts.append('<script>\n(() => {\nconst geo='+data+';\n'+(work/'globo.js').read_text()+'\n'+(work/'globo-painel.js').read_text()+r"""
document.querySelector('[data-open-agents]').onclick=()=>parent.postMessage({type:'orbita:agents'},'*');
// Only country totals and a short list of payments, never customer addresses.
const recife = 'America/Recife';
const localClock = new Intl.DateTimeFormat('pt-BR',{timeZone:recife,timeStyle:'medium'});
const localDate = new Intl.DateTimeFormat('pt-BR',{timeZone:recife,dateStyle:'short'});
const orderDate = new Intl.DateTimeFormat('pt-BR',{timeZone:recife,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const regionNames = new Intl.DisplayNames('pt-BR',{type:'region'});
const ranges = new Map([['today','Hoje'],['yesterday','Ontem'],['7d','Últimos 7 dias'],['30d','Últimos 30 dias'],['history','Histórico disponível']]);
const countFmt = new Intl.NumberFormat('pt-BR');
const count = n => Number.isSafeInteger(n) && n >= 0 ? countFmt.format(n) : '—';
const payments = n => count(n)+(n===1?' pedido pago':' pedidos pagos');
const regionName = code => byIso.has(code)?labelFor(byIso.get(code)):
  typeof code==='string'&&/^[A-Z]{2}$/.test(code)?regionNames.of(code):'Não informado';
function salesCountries(sales,money) {
  if(!sales||sales.geographyUnavailable||!Array.isArray(sales.countries)||
     !Number.isSafeInteger(sales.unlocated)||sales.unlocated<0)return null;
  const seen=new Set(),places=[],unmapped=[];
  let total=sales.unlocated;
  for(const row of sales.countries){
    if(!row||typeof row.code!=='string'||!/^[A-Z]{2}$/.test(row.code)||seen.has(row.code)||
       !Number.isSafeInteger(row.orders)||row.orders<1)return null;
    const {code,orders,grossCents}=row;
    seen.add(code);
    total+=orders;
    const name=regionName(code);
    const gross=Number.isSafeInteger(grossCents)&&grossCents>=0?money(grossCents):'—';
    const description=payments(orders)+(gross==='—'?'':' · '+gross+' em pagamentos');
    if(!byIso.has(code)){
      unmapped.push(name+' · '+description);
      continue;
    }
    places.push({code,orders,name,gross,description,label:name+' · '+count(orders)});
  }
  if(!Number.isSafeInteger(total)||total!==sales.ordersWithPayment)return null;
  places.sort((a,b)=>b.orders-a.orders||a.name.localeCompare(b.name,'pt-BR'));
  return {places,unmapped,unlocated:sales.unlocated};
}
function renderDestinations(sales,busy,error,money) {
  const legend=root.querySelector('.pv-legend');
  const data=salesCountries(sales,money);
  const places=data?.places||[];
  globe.setDestinations(places);
  const focused=document.activeElement?.dataset.destination;
  const scrollTop=legend.querySelector('.pv-destinations')?.scrollTop||0;
  legend.replaceChildren();
  legend.hidden=!sales&&!busy&&!error;
  const note=document.createElement('p');
  note.className='pv-geo-note';
  if(busy)note.textContent='Consultando pedidos…';
  else if(!sales)note.textContent=error?'Não foi possível consultar os pedidos.':'Loja desconectada';
  else if(sales.ordersWithPayment===0)note.textContent='Nenhum pedido pago neste período.';
  else if(!data)note.textContent=sales.geographyUnavailable?'A Shopify não informou os países nesta consulta.':
    'Dados por país indisponíveis nesta consulta.';
  else {
    note.textContent=[
      data.unlocated?payments(data.unlocated)+' sem país informado'+
        (Number.isSafeInteger(sales.unlocatedGrossCents)?' · '+money(sales.unlocatedGrossCents):''):'',
      data.unmapped.length?'Fora do mapa · '+data.unmapped.join(', '):''
    ].filter(Boolean).join(' · ');
  }
  const buttons=[];
  if(places.length){
    const heading=document.createElement('h3');
    heading.textContent=places.some(place=>place.gross!=='—')?'Pedidos pagos e faturamento bruto por país':'Pedidos pagos por país';
    const list=document.createElement('div');
    list.className='pv-destinations';
    for(const place of places){
      const button=document.createElement('button');
      button.type='button';
      button.dataset.destination=place.code;
      button.setAttribute('aria-label',place.name+' · '+place.description);
      const name=document.createElement('span'),value=document.createElement('b');
      name.textContent=place.name;
      value.textContent=count(place.orders);
      button.append(name,value);
      if(place.gross!=='—'){
        const gross=document.createElement('span');
        gross.className='pv-country-gross';
        gross.textContent=place.gross;
        button.append(gross);
      }
      button.onclick=()=>focusCountry(place.code);
      list.append(button);
      buttons.push(button);
    }
    legend.append(heading,list);
    if(focused)buttons.find(b=>b.dataset.destination===focused)?.focus({preventScroll:true});
    list.scrollTop=scrollTop;
  }
  if(note.textContent)legend.append(note);
  salesSelection=country=>{
    const found=places.find(row=>row.code===country?.iso);
    selection.textContent=!country?(places.length?'Toque em um ponto ou escolha um país.':'Arraste para girar a Terra'):
      labelFor(country)+' · '+(found?found.description:!sales||!data?note.textContent:
      'Nenhum pedido pago identificado neste país');
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.destination===country?.iso));
  };
  salesSelection(byIso.get(selectedIso));
  root.querySelector('[data-source-status]').textContent='Horário do Recife · '+
    (data?'País de entrega ou, na ausência dele, de cobrança · ':'')+'Geografia de Natural Earth';
}
const paymentLabels={
  PENDING:'Aguardando pagamento',AUTHORIZED:'Autorizado',PAID:'Pago',PARTIALLY_PAID:'Parcialmente pago',
  REFUNDED:'Reembolsado',PARTIALLY_REFUNDED:'Reembolso parcial',VOIDED:'Pagamento anulado',EXPIRED:'Pagamento expirado'
};
function renderOrders(sales,money,range,created=false) {
  const panel=root.querySelector(created?'[data-created-orders]':'[data-paid-orders]');
  const list=created?sales?.recentOrders:sales?.paidOrders;
  const orders=Array.isArray(list)?list.slice(0,20):[];
  const table=panel.querySelector('tbody'),rows=document.createDocumentFragment();
  const scroll=panel.querySelector('.pv-order-list');
  if(panel.dataset.range!==range)scroll.scrollTop=0;
  panel.dataset.range=range;
  for(const order of orders){
    const date=created?order?.createdAt:order?.paidAt;
    const amount=created?order?.totalCents:order?.grossCents;
    if(typeof date!=='string'||!Number.isFinite(Date.parse(date)))continue;
    if(!created&&(!Number.isSafeInteger(amount)||amount<0))continue;
    const row=document.createElement('tr');
    const number=typeof order.name==='string'||Number.isSafeInteger(order.name)?String(order.name):'';
    const values=[number||'—',regionName(order.code),orderDate.format(new Date(date)),money(amount)];
    values.forEach((value,i)=>{
      const cell=document.createElement(i===0?'th':'td');
      if(i===0)cell.scope='row';
      cell.textContent=value;
      if(i===0&&created){
        const label=document.createElement('small');
        label.textContent=order.cancelled?'Cancelado':paymentLabels[order.status]||'Situação indisponível';
        cell.append(label);
      }
      row.append(cell);
    });
    rows.append(row);
  }
  table.replaceChildren(rows);
  const shown=table.rows.length;
  panel.hidden=created?!Array.isArray(list):!shown;
  scroll.hidden=!shown;
  if(created)panel.querySelector('.pv-orders-empty').hidden=!!shown;
  const total=created?sales?.ordersCreated:sales?.ordersWithPayment;
  panel.querySelector('.pv-orders-total').textContent=shown<total?count(shown)+' de '+count(total):count(shown);
}
function mountStore() {
  root.dataset.store = 'true';
  const style = document.createElement('style');
  style.textContent = `
    #painel-vendas-terra[data-store] .pv-header {flex-wrap:wrap;margin-bottom:20px}
    #painel-vendas-terra[data-store] .pv-capsules {gap:8px;align-items:center;justify-content:start}
    #painel-vendas-terra[data-store] .pv-capsules :is(button,select) {
      border:1px solid var(--pv-rule);background:var(--pv-panel);color:var(--pv-ink);
      font-size:13px;font-weight:550;border-radius:8px;min-height:38px;padding:7px 13px;
    }
    #painel-vendas-terra[data-store] .pv-capsules select {cursor:pointer}
    #painel-vendas-terra[data-store] .pv-capsules button:enabled:hover {background:var(--pv-subtle)}
    #painel-vendas-terra[data-store] .pv-capsules button:disabled {opacity:.6;cursor:wait}
    #painel-vendas-terra[data-store] .pv-capsules button[data-connect-store] {color:var(--pv-accent)}
    #painel-vendas-terra[data-store] .pv-capsules [hidden] {display:none}
    #painel-vendas-terra[data-store] [data-metric=grossCents] {color:var(--pv-accent);font-weight:650}
    #painel-vendas-terra[data-store] .pv-refresh-info {overflow-wrap:anywhere;font-size:12px;color:var(--pv-dim);margin-right:6px}
    #painel-vendas-terra[data-store] .pv-store-notice {
      padding:13px 16px;border-radius:10px;background:var(--pv-subtle);
      margin-bottom:18px;font-size:14px;line-height:1.5;overflow-wrap:anywhere
    }
    #painel-vendas-terra[data-store] [data-view-orders] {
      justify-self:start;margin:8px 0 0;background:none;color:var(--pv-accent);
      border:none;padding:4px 0;font-size:13px;font-weight:550;line-height:1.4
    }
    #painel-vendas-terra[data-store] [data-view-orders]:hover {text-decoration:underline}
    #painel-vendas-terra[data-store] .pv-kpi strong {
      white-space:normal;overflow-wrap:anywhere;font-size:clamp(14px,157cqw / var(--metric-width,10),26px)
    }
    #painel-vendas-terra[data-store] .pv-kpi {
      container-type:inline-size;min-height:106px;display:grid;align-content:center;grid-template-columns:minmax(0,1fr)
    }
    #painel-vendas-terra[data-store] .pv-kpis,#painel-vendas-terra[data-store] .pv-rail {padding-top:0;gap:12px}
    #painel-vendas-terra[data-store] .pv-team-state {overflow-wrap:anywhere}
    #painel-vendas-terra[data-store] {--pv-marker:#2855c8}
    #painel-vendas-terra[data-store] .pv-stage {grid-template-columns:minmax(0,1fr)}
    #painel-vendas-terra[data-store] .pv-legend {
      display:grid;justify-content:stretch;justify-self:center;width:min(100%,550px);
      grid-template-columns:minmax(0,1fr);text-align:center;gap:6px;margin:9px 0 0;font-size:13px
    }
    #painel-vendas-terra[data-store] .pv-legend h3 {color:var(--pv-ink);font-size:13px;font-weight:600}
    #painel-vendas-terra[data-store] .pv-destinations {
      display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-height:200px;overflow:auto;padding:4px
    }
    #painel-vendas-terra[data-store] .pv-destinations button {
      display:grid;grid-template-columns:8px minmax(0,1fr) auto;align-items:center;gap:3px 8px;
      min-width:min(130px,100%);text-align:left;min-height:36px;
      padding:7px 12px;border-radius:9px;color:var(--pv-ink);background:var(--pv-panel);
      border:1px solid var(--pv-rule);overflow-wrap:anywhere;max-width:100%
    }
    #painel-vendas-terra[data-store] .pv-country-gross {grid-column:2/-1;color:var(--pv-dim);font-size:12px}
    #painel-vendas-terra[data-store] .pv-destinations button::before {
      content:'';width:8px;height:8px;flex:none;border-radius:50%;background:var(--pv-marker);box-shadow:0 0 0 1px #fff
    }
    #painel-vendas-terra[data-store] .pv-destinations button:hover {border-color:var(--pv-border)}
    #painel-vendas-terra[data-store] .pv-destinations button[aria-pressed=true] {
      background:var(--pv-subtle);border-color:var(--pv-accent);color:var(--pv-accent)
    }
    #painel-vendas-terra[data-store] .pv-geo-note {font-size:12px}
    #painel-vendas-terra[data-store] .pv-orders {
      margin-top:22px;background:var(--pv-panel);border:1px solid var(--pv-rule);border-radius:12px
    }
    #painel-vendas-terra[data-store] .pv-orders summary {
      display:flex;align-items:center;gap:12px;padding:16px 20px;cursor:pointer;list-style:none;
      font-size:14px;font-weight:600;border-radius:12px
    }
    #painel-vendas-terra[data-store] .pv-orders summary::-webkit-details-marker {display:none}
    #painel-vendas-terra[data-store] .pv-orders summary:hover {background:var(--pv-subtle)}
    #painel-vendas-terra[data-store] .pv-orders summary::after {
      content:'';width:7px;height:7px;flex:none;border:solid var(--pv-dim);border-width:0 1.5px 1.5px 0;
      transform:rotate(45deg);margin:-3px 2px 0 4px
    }
    #painel-vendas-terra[data-store] .pv-orders[open] summary::after {transform:rotate(225deg);margin-top:4px}
    #painel-vendas-terra[data-store] .pv-orders-total {
      margin-left:auto;font-size:12px;font-weight:500;color:var(--pv-dim);white-space:nowrap
    }
    #painel-vendas-terra[data-store] .pv-order-list small {display:block;font-size:12px;color:var(--pv-dim);font-weight:400;margin-top:3px}
    #painel-vendas-terra[data-store] .pv-orders-empty {color:var(--pv-dim);font-size:13px;padding:0 18px 16px;margin:0}
    #painel-vendas-terra[data-store] .pv-order-list {max-height:340px;overflow:auto}
    #painel-vendas-terra[data-store] .pv-order-list table {
      width:100%;border-spacing:0;table-layout:fixed;font-size:13px;text-align:left
    }
    #painel-vendas-terra[data-store] .pv-order-list :is(th,td) {
      border-top:1px solid var(--pv-rule);padding:12px 20px;overflow-wrap:anywhere
    }
    #painel-vendas-terra[data-store] .pv-order-list thead th {
      position:sticky;top:0;background:var(--pv-subtle);color:var(--pv-dim);font-size:12px;font-weight:500
    }
    #painel-vendas-terra[data-store] .pv-order-list tr>:last-child {text-align:right;font-weight:600}
    @media(pointer:coarse),(max-width:690px) {
      #painel-vendas-terra[data-store] .pv-destinations button {min-height:44px}
    }
    #painel-vendas-terra[data-store] .pv-footer {
      margin-top:24px;padding-top:14px;border-top:1px solid var(--pv-rule);font-size:12px
    }
    @container (691px <= width <= 900px) {
      #painel-vendas-terra[data-store] .pv-board {grid-template-columns:25% minmax(0,1fr) 23%}
    }
    @container (max-width:690px){
      #painel-vendas-terra[data-store] .pv-header {margin-bottom:12px;gap:9px}
      #painel-vendas-terra[data-store] .pv-refresh-info {flex-basis:100%}
      #painel-vendas-terra[data-store] .pv-capsules :is(button,select) {min-height:44px}
      #painel-vendas-terra[data-store] .pv-capsules select {font-size:16px}
      #painel-vendas-terra[data-store] .pv-capsules {width:100%}
      #painel-vendas-terra[data-store] .pv-capsules :is(button,select) {flex:auto}
      #painel-vendas-terra[data-store] .pv-orders summary {padding-inline:14px}
      #painel-vendas-terra[data-store] .pv-order-list thead {
        position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden
      }
      #painel-vendas-terra[data-store] .pv-order-list tbody tr {
        display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);padding:12px 14px;
        gap:5px 10px;border-top:1px solid var(--pv-rule)
      }
      #painel-vendas-terra[data-store] .pv-order-list tbody :is(th,td) {padding:0;border:0}
      #painel-vendas-terra[data-store] .pv-order-list td:last-child {grid-column:2;grid-row:1}
      #painel-vendas-terra[data-store] .pv-order-list td:is(:nth-child(2),:nth-child(3)) {color:var(--pv-dim);font-size:12px}
      #painel-vendas-terra[data-store] .pv-order-list td:nth-child(3) {text-align:right}
      #painel-vendas-terra[data-store] .pv-stage {order:1}
      #painel-vendas-terra[data-store] .pv-kpis {order:0}
      #painel-vendas-terra[data-store] .pv-rail {grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      #painel-vendas-terra[data-store] .pv-kpis .pv-kpi:first-child,
      #painel-vendas-terra[data-store] .pv-rail .pv-kpi:last-child,
      #painel-vendas-terra[data-store] .pv-team {grid-column:1/-1}
      #painel-vendas-terra[data-store] .pv-team {order:1}
    }`;
  document.head.append(style);
  root.querySelector('.pv-stage').setAttribute('aria-label','Globo de vendas por país');
  globe.updatePalette();
  for (const el of root.querySelectorAll('.pv-hour,.pv-legend')) el.hidden=true;
  const notice=document.createElement('p');
  notice.className='pv-store-notice';
  notice.setAttribute('role','status');
  root.querySelector('.pv-header').after(notice);
  const header=root.querySelector('.pv-capsules');
  header.innerHTML='<span class="pv-refresh-info" role="status"></span><select aria-label="Período de vendas" data-sales-range></select><button type="button" data-connect-store>Conectar loja</button><button type="button" data-refresh-store>Atualizar</button>';
  const range=header.querySelector('[data-sales-range]');
  for(const [key,label] of ranges)range.append(new Option(label,key));
  const refresh=()=>parent.postMessage({type:'orbita:refresh-store',range:range.value},'*');
  range.onchange=refresh;
  header.querySelector('[data-connect-store]').onclick=()=>parent.postMessage({type:'orbita:connect-store'},'*');
  header.querySelector('[data-refresh-store]').onclick=refresh;
  function orderPanel(created) {
    const panel=document.createElement('details');
    panel.className='pv-orders';
    panel.dataset[created?'createdOrders':'paidOrders']='';
    panel.hidden=true;
    const title=created?'Últimos pedidos criados':'Últimos pedidos pagos';
    const region=created?'Últimos pedidos criados':'Últimos pagamentos';
    const caption=created?'Pedidos criados no período':'Pedidos pagos no período';
    const columns=created?'<th>Criação · Recife</th><th>Total do pedido</th>':'<th>Pagamento · Recife</th><th>Valor bruto</th>';
    panel.innerHTML='<summary>'+title+'<span class="pv-orders-total"></span></summary>'+
      (created?'<p class="pv-orders-empty" hidden>Nenhum pedido criado neste período.</p>':'')+
      '<div class="pv-order-list" role="region" aria-label="'+region+'" tabindex="0">'+
      '<table aria-label="'+caption+'"><thead><tr><th>Pedido</th><th>País</th>'+columns+'</tr></thead><tbody></tbody></table></div>';
    return panel;
  }
  root.querySelector('.pv-board').after(orderPanel(true),orderPanel(false));
  const left=root.querySelector('.pv-kpis'),right=root.querySelector('.pv-rail');
  left.replaceChildren();
  right.querySelector('.pv-live').remove();
  right.setAttribute('aria-label','Pedidos, clientes e equipe');
  for (const [column,key,label,note] of [
    [left,'grossCents','Faturamento bruto','Pagamentos confirmados no período'],
    [left,'ordersWithPayment','Pedidos pagos','Com pagamento no período'],
    [left,'ticketCents','Ticket médio','Valor médio por pedido pago'],
    [right,'ordersCreated','Pedidos criados','Inclui os que aguardam pagamento'],
    [right,'netCents','Recebido líquido','Reembolsos no período · '],
    [right,'customers','Clientes cadastrados','Total da loja, sem filtro de data']
  ]) {
    const card=document.createElement('section');
    card.className='pv-box pv-kpi';
    card.innerHTML='<h3></h3><strong></strong><p class="pv-note"></p>';
    card.querySelector('h3').textContent=label;
    card.querySelector('strong').dataset.metric=key;
    card.querySelector('p').textContent=note;
    if(key==='netCents'){
      const refunded=document.createElement('span');
      refunded.dataset.metric='refundedCents';
      card.querySelector('p').append(refunded);
      card.title='Pagamentos confirmados menos reembolsos, antes de taxas e despesas';
    }
    if(key==='ordersCreated'){
      const orders=document.createElement('button');
      orders.type='button';
      orders.dataset.viewOrders='';
      orders.hidden=true;
      orders.textContent='Ver todos na Shopify ↗';
      orders.setAttribute('aria-label','Ver todos os pedidos na Shopify em nova aba');
      orders.onclick=()=>parent.postMessage({type:'orbita:orders'},'*');
      card.append(orders);
    }
    column.append(card);
  }
}
function renderStore(payload) {
  if(!payload||typeof payload!=='object'||demoSales)return;
  if(!root.dataset.store)mountStore();
  const busy=!!payload.loading;
  const error=typeof payload.error==='string'?payload.error.trim():'';
  const ready=!!payload.configured && !busy;
  const partial=error&&ready&&(payload.sales||Number.isSafeInteger(payload.customers));
  const sales=ready?payload.sales:null;
  const now=Date.now();
  const short=value=>{
    const date=Date.parse(value+'T12:00:00Z');
    return Number.isFinite(date)?localDate.format(date):'';
  };
  const today=localDate.format(now);
  const range=root.querySelector('[data-sales-range]');
  if(!busy)range.querySelector('option[value="history"]').hidden=!payload.shopifyHandle&&payload.range!=='history';
  if(ranges.has(payload.range))range.value=payload.range;
  range.disabled=busy||!payload.configured;
  const first=short(payload.period?.first),last=short(payload.period?.last)||first;
  const period=!first?(range.value==='today'?'Hoje · '+today:ranges.get(range.value)):
    first!==last?first+' a '+last:first===today?'Hoje · '+today:
    range.value==='yesterday'?'Ontem · '+first:first;
  root.querySelector('.pv-eyebrow').textContent=period+' · Recife';
  const source=[sales?.shopName,payload.source].filter(Boolean).join(' · ')||'Loja';
  const notify=root.querySelector('.pv-store-notice');
  const missingSales=!sales && ready;
  notify.textContent=busy?'':error || (!payload.configured?
    'Conecte a Shopify ou o Firebase para acompanhar as vendas da loja.':
    missingSales?'A consulta não trouxe dados de pedidos e pagamentos. Confira a conexão da loja.':'');
  if(!notify.textContent&&sales&&payload.period?.limited)notify.textContent='A Shopify liberou apenas os últimos 60 dias de pedidos.';
  notify.hidden=!notify.textContent;
  root.querySelector('.pv-refresh-info').textContent=busy?'Consultando a loja…':
    partial?source+' · Dados parciais às '+localClock.format(now):
    error?'Falha na consulta':ready?source+' · Consulta às '+localClock.format(now):'Loja desconectada';
  root.querySelector('[data-connect-store]').hidden=!!payload.readOnly;
  root.querySelector('[data-connect-store]').textContent=payload.configured?'Conexão da loja':'Conectar loja';
  root.querySelector('[data-refresh-store]').disabled=busy;
  root.querySelector('.pv-board').setAttribute('aria-busy',String(busy));
  root.querySelector('[data-view-orders]').hidden=!sales||!/^[a-z0-9][a-z0-9-]{0,62}$/i.test(payload.shopifyHandle||'');
  const currency=sales?.currency;
  const formatter=typeof currency==='string'&&/^[A-Z]{3}$/.test(currency)?
    new Intl.NumberFormat('pt-BR',{style:'currency',currency}):null;
  const money=cents=>!Number.isSafeInteger(cents)?'—':formatter?formatter.format(cents/100):cents===0?'0':'—';
  let maxWidth=9;
  for(const field of root.querySelectorAll('[data-metric]')) {
    const key=field.dataset.metric;
    field.textContent=key==='customers'?count(ready?payload.customers:null):
      key==='ticketCents'?money(sales?.ordersWithPayment>0&&Number.isSafeInteger(sales.grossCents)?
        Math.round(sales.grossCents/sales.ordersWithPayment):null):
      key.endsWith('Cents')?money(sales?.[key]):count(sales?.[key]);
    if(key.endsWith('Cents'))maxWidth=Math.max(maxWidth,field.textContent.length);
  }
  root.querySelector('.pv-kpis').style.setProperty('--metric-width',String(maxWidth));
  renderDestinations(sales,busy,error,money);
  renderOrders(sales,money,range.value,true);
  renderOrders(sales,money,range.value);
}
if(document.documentElement.dataset.salesMode==='device')renderStore({configured:false,loading:true});
window.addEventListener('message', event => {
  if(event.source !== parent) return;
  if(event.data?.type === 'orbita:store') {
    renderStore(event.data.payload);
    return;
  }
  if(event.data?.type === 'orbita:theme') {
    const theme = event.data.theme;
    if ((theme === 'dark' || theme === 'light') && document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
      globe.updatePalette();
    }
    return;
  }
  if(event.data?.type === 'orbita:restore-view') {
    globe.restoreView(event.data.view);
    const chartButton = [...root.querySelectorAll('[data-series]')].find(el => el.dataset.series === event.data.view?.series);
    if(chartButton) chartButton.click();
    if(Number.isInteger(event.data.view?.hour)) root.dispatchEvent(new CustomEvent('orbita:chart-hour',{detail:event.data.view.hour}));
    rememberView();
    return;
  }
  if(event.data?.type !== 'orbita:activity') return;
  const label = document.querySelector('.pv-team-state');
  label.textContent = event.data.label;
  label.closest('button').setAttribute('aria-label', 'Abrir constelação de agentes · ' + label.textContent);
});
function rememberView() {
  const series = root.querySelector('[data-series][aria-pressed="true"]')?.dataset.series;
  const hour = root.querySelector('[data-hour-chart]').getAttribute('aria-valuenow');
  parent.postMessage({type:'orbita:globe-view',view:{...globe.getView(),series,hour:hour===null ? null : Number(hour)}},'*');
}
for(const type of ['pointerup','pointercancel','wheel','keydown','change','click','orbita:globe-motion']) root.addEventListener(type,rememberView);
parent.postMessage({type:'orbita:globe-ready'},'*');
function sendHeight(){ parent.postMessage({type:'orbita:height',value:Math.ceil(document.querySelector('#painel-vendas-terra').getBoundingClientRect().height)},'*'); }
new ResizeObserver(sendHeight).observe(document.querySelector('#painel-vendas-terra'));
sendHeight();
})();</script></body></html>""")
output = Path(sys.argv[1]) if len(sys.argv) > 1 else here / 'globe.html'
output.write_text('\n'.join(parts))
