'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const g=require('./galeria-editorial.cjs'),qa=require('./revisao-visual.cjs');
function previous(){
 const images=[randomUUID(),randomUUID(),randomUUID()];
 const files=images.map(k=>'orbita-'+k.slice(0,8)+'.webp');
 const items=files.slice(1).map((filename,i)=>'<a href="#t-'+i+'"><figure><img alt="Amostra" src="'+filename+'"><figcaption>Item '+i+'</figcaption></figure></a>').join('');
 const text='<html><head></head><body><img src="'+files[0]+'"><section id="por-dentro">'+items+items+'</section><section id="oferta">12x R$ 10,03 <button disabled>Comprar</button></section></body></html>';
 return {tasks:[{agent:'Página de vendas',collection:true,images,state:'done',text}]};
}
const request='Refaça os mockups da galeria da página com novas fotografias e preserve o preço.';
test('edição depende da intenção, da página e de uma galeria anterior',()=>{
 const last=previous();
 assert(!g.target(undefined,request));
 for(const ask of ['Crie um carrossel para o Instagram','Refaça os mockups do carrossel sem gerar novas imagens','Troque a legenda','Refaça os mockups do carrossel com novas fotografias e altere o preço'])assert(!g.target(last,ask));
 assert.equal(g.target(last,request).slides,2);
 last.tasks[0].state='failed';
 assert(!g.target(last,request));
});
test('a mesma ficha toma o lugar do anexo em toda a página, preservando a oferta',()=>{
 const t=g.target(previous(),request);
 const spec={css:'.orb-folio{display:block}',pecas:[1,2].map(numero=>({numero,html:'<span>@FOTO@</span>'}))};
 const photos=new Map([[1,{file:'orbita-aaaaaaaa.webp'}],[2,{file:'orbita-bbbbbbbb.webp'}]]);
 const result=g.assemble(t,g.render(spec,t.items,photos));
 assert.equal(result.split('orbita-aaaaaaaa.webp').length,3);
 for(const key of t.items.keys())assert(!result.includes(key));
 assert.equal(result.split('id="oferta"')[1],t.page.text.split('id="oferta"')[1]);
 for(const html of ['@FOTO@<img>','@FOTO@<script></script>','@FOTO@<i onclick="a"></i>','<b>somente texto</b>']){
   spec.pecas[0].html=html;assert.throws(()=>g.render(spec,t.items,photos));
 }
});
test('ocultar o preço da abertura não apaga a oferta',()=>{
 assert.deepEqual(qa.approvedPrices('Sem preço na abertura. Oferta de 12x R$ 10,03'),['R$10,03']);
 assert.deepEqual(qa.approvedPrices('Remova o preço no topo','12x R$ 10,03'),['R$10,03']);
 assert.deepEqual(qa.approvedPrices('Sem preço na página toda','12x R$ 10,03'),[]);
});
test('revisão rejeita ampliações ausentes e imagens quebradas',()=>{
 const item={missingPrices:[],broken:0,width:390,scrollWidth:390,offer:true,activeOfferControls:0,missingAnchors:[],gallery:{issues:[]}};
 const result={metrics:[item,item],verdict:'APROVADO'};
 assert.equal(qa.needsFix(result),false);item.gallery.issues.push('amostra');assert.equal(qa.needsFix(result),true)
});
test('um pedido posterior não aninha fichas e respeita a origem na conversa',()=>{
 const original={...previous(),id:randomUUID(),state:'done',chat:randomUUID()};
 const last={...previous(),id:randomUUID(),state:'done',chat:original.chat};
 last.tasks[0].gallery={origin:original.id,slides:2,pieces:2};
 assert.equal(g.target(last,request,[original,last]).page,original.tasks[0]);
 assert.equal(g.target(last,request,[{...original,chat:randomUUID()},last]),undefined);
 assert.equal(g.target(last,request,[last]),undefined);
 last.tasks[0].gallery.pieces=6;
 assert.equal(g.target(last,request,[original,last]),undefined);
 assert.equal(g.target(last,request+' Inclua os pilares.',[original,last]).page,original.tasks[0]);
});
test('a CSS das fichas aceita seletores de filhos e bloqueia comandos e mídia externa',()=>{
 const t=g.target(previous(),request),photos=new Map([[1,{file:'orbita-aaaaaaaa.webp'}],[2,{file:'orbita-bbbbbbbb.webp'}]]);
 const spec={css:'.orb-folio > img {display:block}',pecas:[1,2].map(numero=>({numero,html:'<span>@FOTO@</span>'}))};
 assert.doesNotThrow(()=>g.render(spec,t.items,photos));
 for(const css of ['.orb-folio {background:url(x)}','.orb-folio{}</style>','@import "x";.orb-folio{}']){
   assert.throws(()=>g.render({...spec,css},t.items,photos));
 }
});
test('retomar a edição conserva fotos e só adota o ajuste após a nova revisão',async t=>{
 const last=previous();last.id=randomUUID();
 const target=g.target(last,request);
 const images=[randomUUID(),randomUUID()];
 const resume={tasks:[{collection:true,state:'done',agent:'Design',command:'Refazer as imagens das peças internas da coleção',images}]};
 const run={message:request,tasks:[]};
 const spec={css:'.orb-folio > img{display:block}',pecas:[1,2].map(numero=>({numero,html:'<span>@FOTO@</span>'}))};
 const measures={missingPrices:[],broken:0,width:390,scrollWidth:390,offer:true,activeOfferControls:0,missingAnchors:[],gallery:{issues:[]}};
 let reviews=0;
 t.mock.method(qa,'reviewPage',async ({page})=>{
   reviews++;
   assert.equal(page.text.includes('line-height:1.1'),reviews===2);
   return {verdict:reviews===1?'AJUSTAR um título':'APROVADO',metrics:[measures,{...measures,width:1440}]};
 });
 let calls=0;
 const bridge={run:async({generateImage})=>{
   assert(!generateImage);calls++;
   return {text:JSON.stringify(calls===1?spec:calls===2?{fotos:[]}:{css:'.orb-folio-slot .orb-folio{line-height:1.1}'})}
 }};
 await g.execute({run,target,resume,bridge,reference:[],log(){},ensure(){},asset:()=> 'data:image/webp;base64,AA==',store(){assert.fail('Não deve armazenar fotos repetidas.')}});
 assert.equal(reviews,2);assert.equal(calls,3);assert.equal(run.tasks[1].visualCheck.approved,true);
 assert.deepEqual(run.tasks[0].images,images);assert.equal(run.tasks[1].gallery.origin,last.id);
 assert(run.tasks[1].text.includes('12x R$ 10,03'));assert(run.tasks[1].text.includes('line-height:1.1'));
});
test('carrossel preserva títulos e capítulos sem repetir o produto',async t=>{
 const pages=require('./paginas.cjs');
 for(const brief of [pages.pattern,pages.collectionBrief('Design'),pages.collectionBrief('Revisão')])assert.match(brief,/sem repetir o nome do produto/);
 const {chromium}=require(require('os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const b=await chromium.launch({channel:'chrome'});
 t.after(()=>b.close());
 const tab=await b.newPage();
 const out=await tab.evaluate(code=>new Function(code+'\nreturn staticPage')()('<html><body><h1>Horta na Janela</h1><section id="por-dentro" data-produto="Horta na Janela">'+ '<figure><figcaption><span>Horta na Janela</span>Plantio</figcaption></figure>'.repeat(2)+'<figure><figcaption><span>Manjericão</span>Rega</figcaption></figure></section><footer>Horta na Janela</footer></body></html>',[],()=>{}),require('./preview-source.cjs'));
 assert.equal(out.split('Horta na Janela').length-1,2);
 assert.equal(out.split('Plantio').length-1,2);
 assert.match(out,/Manjericão/);
});
