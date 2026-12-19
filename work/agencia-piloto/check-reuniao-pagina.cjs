const {test}=require('node:test'),assert=require('node:assert/strict');
const m=require('./mestre.cjs'),p=require('./paginas.cjs');
test('página completa do produto dispensa termos técnicos',()=>{
 for(const message of ['Crie a página completa do Pequenos Semeadores sem publicar','Crie uma página completa da Horta na Janela']){
  assert.deepEqual(m.plan({message,agent:'Automático'}).tasks.map(t=>t.agent),[p.agent]);
  assert.ok(p.needsDocument(m.normalize(message),false))
 }
});
test('oferta privada preserva o preço aprovado sem duplicar nem habilitar compra',()=>{
 const q=require('./revisao-visual.cjs'),html='<section id="oferta"><button disabled>Comprar</button></section>';
 const expected=q.approvedPrices('Crie a página','R$ 24,90');
 const a=q.preserveOffer(html,expected);
 assert.match(a,/R\$ 24,90/);assert.equal(q.preserveOffer(a,expected),a);assert.match(a,/button disabled/);
 assert.deepEqual(q.approvedPrices('sem preço','R$ 24,90'),[]);
 assert.deepEqual(q.approvedPrices('por R$ 14,90','R$ 24,90'),['R$14,90']);
});
test('revisão lê preço visível em duas larguras e recusa preço oculto',async()=>{
 const qa=require('./revisao-visual.cjs');
 const doc=style=>'<html><body><section id="oferta"><strong style="'+style+'">R$ 19,90</strong><button disabled>Comprar</button></section></body></html>';
 const inspect=async text=>qa.reviewPage({page:{text,images:[]},expected:['R$19,90'],inspectOnly:true});
 const ok=await inspect(doc(''));
 assert.deepEqual(ok.metrics.map(v=>v.width),[390,1440]);
 assert.equal(qa.needsFix({...ok,verdict:'**APROVADO**'}),false);
 assert.equal(qa.needsFix({...ok,verdict:'AJUSTAR'}),true);
 const hidden=await inspect(doc('display:none'));
 assert.equal(qa.needsFix({...hidden,verdict:'APROVADO'}),true);
 const repaired=qa.preserveOffer(doc('').replace('19,90','90,00'),['R$19,90']);
 assert.deepEqual(qa.prices(repaired),['R$19,90']);
});
