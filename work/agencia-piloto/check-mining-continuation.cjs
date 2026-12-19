'use strict';
// No external access: both the advertisement library and the public report
// providers are isolated fixtures. The real query parser and planner are used.
const test=require('node:test'),assert=require('node:assert/strict');
const {continueSearch,research,silent}=require('./mining-run.cjs');
const {parse}=require('./mining-query.js');
const {plan}=require('./mestre.cjs');
const {stores,candidates}=require('./mining-sources.cjs');
const {createLibrary}=require('./meta-browser.cjs');
const radar=require('./adradar.cjs');
const initial='Encontre 3 lojas de casa com pelo menos 100 anúncios nos Estados Unidos.';
const domains=['loja1.example.com','loja2.example.com','loja3.example.com'];
const prior={message:initial,query:parse(initial),domains,openLibrary:true};
const signal=new AbortController().signal;
const fail=async()=>assert.fail('Nenhuma outra busca deveria acontecer.');
const options={signal,log:()=>{},searchStores:fail};
// These scenarios exercise advertiser volumes. The corresponding implicit
// offer request has a separate regression test in check-mining-nichos.cjs.
const multi='Procura para mim anúncios escalados de pedagogia, receitas, nesse nicho sabe? Procura para mim pelo menos cinco lojas escaladas, como pelo menos 50 anúncios na Bebiliateca de Anúncios.';
const shop=n=>({id:String(n),pageId:String(n+1000),page:'Marca '+n,domain:'site'+n+'.example.com',
  country:'ALL',storeAds:50,snapshot:'2026-12-15',sourceUrl:'https://www.facebook.com/ads/library/?view_all_page_id='+(1000+n)});

test('Minerador · dois nichos em linguagem falada, intercalados e sem soma de anúncios',async()=>{
  const query={country:'ALL',keyword:'pedagogia',keywords:['pedagogia','receitas'],minAds:50,limit:5};
  assert.deepEqual(parse(multi),query);
  assert.deepEqual(parse('Cinco lojas escaladas de pedagogia e receitas com pelo menos 50 anúncios.'),query);
  assert.deepEqual(plan({agent:'Automático',message:multi}).tasks.map(t=>[t.agent,t.search]),[['Pesquisa de produto',true]]);
  const calls=[];
  const run=await research(multi,{...options,library:{async search(request,opts){
    assert.equal(parse(request).keyword,opts.query.keyword);
    assert.equal(parse(request).keywords,undefined);
    calls.push([opts.query.keyword,opts.query.country,opts.query.minAds,opts.query.limit,opts.stores]);
    return {opened:true,checked:4,rows:opts.query.keyword==='pedagogia'?[shop(1),shop(3),shop(5),{...shop(7),storeAds:49}]:
      [shop(2),shop(4),shop(3),{...shop(8),pageId:shop(1).pageId}]};
  }}});
  assert.deepEqual(calls,[['pedagogia','ALL',50,5,true],['receitas','ALL',50,5,true]]);
  assert.deepEqual(run.samples.map(x=>x.id),['1','2','3','4','5']);
  assert.equal(run.live.checked,8);
  const next=continueSearch('mais 4 no Brasil',{message:multi,query,domains});
  assert.deepEqual(parse(next.message),{...query,country:'BR',limit:4});
  assert.deepEqual(next.exclude,domains);
  const changed=continueSearch('agora de suplementos',{message:multi,query,domains});
  assert.deepEqual(parse(changed.message),{country:'ALL',keyword:'suplementos',minAds:50,limit:5});
});

test('Minerador · histórico por termo sem misturar fontes e sem abrir a Biblioteca quando proibido',async()=>{
  const terms=[];
  const result=await research(multi+' Sem abrir nenhuma guia.',{...options,library:{search:fail},searchStores:async request=>{
    const q=parse(request);
    assert.equal(q.keywords,undefined);
    assert.equal(q.country,'ALL');
    assert.equal(q.minAds,50);
    terms.push(q.keyword);
    return (q.keyword==='pedagogia'?[1,3,5]:[2,4,6]).map(shop);
  }});
  assert.deepEqual(terms,['pedagogia','receitas']);
  assert.deepEqual(result.samples.map(x=>x.id),['1','2','3','4','5']);
});

test('Minerador · pagina pedidos maiores que dez e para ao repetir, esgotar ou cancelar',async()=>{
  const message='Encontre 23 lojas de pedagogia com pelo menos 50 anúncios.';
  const calls=[];
  const library={async search(_,opts){
    const start=opts.exclude.length;
    calls.push([opts.query.limit,start]);
    return {opened:true,rows:Array.from({length:opts.query.limit},(_,i)=>shop(start+i+1))};
  }};
  const result=await research(message,{...options,library});
  assert.deepEqual(calls,[[10,0],[10,10],[3,20]]);
  assert.equal(result.samples.length,23);
  for(const count of [0,10]){
    let n=0;
    const repeated=await research(message,{...options,library:{async search(){
      n++;
      return {opened:true,rows:Array.from({length:count},(_,i)=>shop(i+1))};
    }}});
    assert.equal(n,count===0?1:2);
    assert.equal(repeated.samples.length,count);
  }
  const controller=new AbortController();
  await assert.rejects(research(message,{...options,signal:controller.signal,library:{async search(){
    controller.abort();return {rows:[]};
  }}}),{name:'AbortError'});
});
function expectNext(prompt,changes={},exclude=[],context=prior){
  const next=continueSearch(prompt,context);
  assert.ok(next,prompt);
  assert.deepEqual(parse(next.message),{...prior.query,...changes},prompt);
  assert.deepEqual(next.exclude,exclude,prompt);
  assert.deepEqual(plan({message:next.message}).tasks.map(t=>[t.agent,t.search]),[['Pesquisa de produto',true]]);
  return next;
}

test('Continuação · muda apenas os critérios novos e encaminha uma única tarefa',()=>{
  expectNext('mais 3',{},domains);
  expectNext('Faz mais três',{},domains);
  expectNext('Faça mais três',{},domains);
  expectNext('Faça mais duas e não repita as anteriores',{limit:2},domains);
  expectNext('Mais 2 diferentes!',{limit:2},domains);
  expectNext('mais duas lojas no Brasil',{country:'BR',keyword:'decoração',limit:2},domains);
  expectNext('agora no Brasil',{country:'BR',keyword:'decoração'});
  expectNext('E em Portugal?',{country:'PT',keyword:'decoração'});
  expectNext('só as que têm pelo menos 200',{minAds:200});
  expectNext('só as acima de 200',{minAds:201});
  expectNext('agora só as que têm mais de 200 anúncios',{minAds:201});
  expectNext('sem mínimo de anúncios',{minAds:null});
  expectNext('agora de suplementos',{keyword:'supplements'});
  expectNext('agora em todos os países',{country:'ALL',keyword:'decoração'});
  const previous=expectNext('agora no Brasil, com pelo menos 150 anúncios',{country:'BR',keyword:'decoração',minAds:150});
  expectNext('mais 2 diferentes',{country:'BR',keyword:'decoração',minAds:150,limit:2},domains,
    {...prior,message:previous.message,query:parse(previous.message)});
  const restricted={...prior,message:initial+' Texto antigo que não faz parte da pesquisa.',domains:['WWW.Loja1.example.com','loja1.example.com','só texto','https://outro.example.com/']};
  const result=expectNext('mais três',{},[domains[0]],restricted);
  assert.doesNotMatch(result.message,/Texto antigo|loja1\.example/);
});

test('Continuação · ignora perguntas de análise, outro trabalho e pedidos que proíbem busca',()=>{
  for(const message of ['escreva uma legenda para a segunda','mais 3 legendas','mais 3 dias','analise a segunda',
    'qual vende mais?','por que essas lojas têm tantos anúncios?','compare as lojas dos EUA',
    'agora no Brasil, escreva uma legenda','quais das 3 lojas têm mais de 200 anúncios?',
    'mais 2 sem web','agora em Portugal sem usar a internet','mais 3 e não busque na web',
    'mais 2 sem nova pesquisa','mais 2 sem fazer outra pesquisa','mais 2, mas não procure',
    'mais duas sem consulta à internet','mais três sem buscar nada','mais três sem consultar nada',
    'não faz mais três','não quero mais 3','não traga mais três','só com informações anteriores, mais três',
    'mais três lojas, só com o material anterior','mais três lojas, só das que já pesquisou',
    'mais dois, só o arquivo','obrigado','sem abrir uma guia','agora não','não procure outras lojas']){
    assert.equal(continueSearch(message,prior),null,message);
  }
  assert.equal(continueSearch('mais 3'),null);
  assert.equal(continueSearch('mais 3',{message:initial}),null);
});

test('Continuação · mantém o modo sem guia e bloqueia tanto a guia quanto a fonte pública se proibidas',async()=>{
  const next=expectNext('mais 2 diferentes, sem abrir uma guia',{limit:2},domains);
  assert.equal(silent(next.message),true);
  const bg=expectNext('agora no Brasil, sem abrir outra aba',{country:'BR',keyword:'decoração'});
  assert.equal(silent(bg.message),true);
  assert.equal(silent(expectNext('mais 3',{},domains,{...prior,openLibrary:false}).message),true);
  let opens=0,requests=0;
  const opts={...options,library:{search:async()=>{opens++;return {rows:[]}}},
    searchStores:async()=>{requests++;return []}};
  await research(next.message,{...opts,exclude:next.exclude});
  assert.equal(opens,0);assert.equal(requests,1);
  await research(initial+' Não use a internet.',opts);
  assert.equal(opens,0);assert.equal(requests,1);
});

test('Continuação · amostra sem navegador amplia o conjunto antes de retirar os domínios vistos',async t=>{
  const next=expectNext('mais 2 diferentes, sem abrir uma guia',{limit:2},domains);
  const queries=[];
  t.mock.method(radar,'stores',async message=>{
    const q=parse(message);queries.push(q);
    return Array.from({length:q.limit},(_,k)=>({id:String(k+1),country:'US',page:'Loja '+(k+1),
      domain:'loja'+(k+1)+'.example.com',storeAds:150,snapshot:'2026-11-10',sourceUrl:'https://adradar.digital/examples/furniture/meta/'}));
  });
  const result=await research(next.message,{...options,exclude:next.exclude,
    searchStores:(message,opts)=>stores(message,{...opts,fetchImpl:fail})});
  assert.deepEqual(queries,[{...prior.query,limit:5}]);
  assert.deepEqual(result.query,{...prior.query,limit:2});
  assert.deepEqual(result.samples.map(row=>row.id),['4','5']);
});

test('Continuação · relatórios e candidatos passam das três primeiras lojas na fonte',async t=>{
  t.mock.method(radar,'stores',async()=>[]);
  const brands=['brooklinen','burrow','caraway','ruggable','parachute','eight-sleep'];
  const exclude=brands.slice(0,3).map(name=>name+'.com');
  const fetchImpl=async url=>{
    const slug=url.split('/').at(-1),n=brands.indexOf(slug);
    if(n<0)return new Response('',{status:404});
    return new Response([
      '<title>'+slug+' marketing strategy: Test</title>',
      '<div class="bd-metric"><span class="n">150</span><span class="w">Active US ads</span>',
      '<span>Meta Ad Library · Nov 10, 2026</span></div>',
      'Screenshots of active US ads in the Meta Ad Library, taken Nov 10, 2026.',
      '<a href="https://www.facebook.com/ads/library/?active_status=active&amp;ad_type=all&amp;country=US&amp;view_all_page_id=80'+n+'"></a>',
      '<a href="https://'+slug+'.com/products/item"></a>',
      '<div role="tabpanel"><img src="/images/breakdowns/'+slug+'/ad-test.webp" alt="Test">',
      '<span>Meta Ad Library · started Nov 8, 2026</span>',
      '<a href="https://www.facebook.com/ads/library/?id=90'+n+'"></a></div>'
    ].join('\n'),{headers:{'content-type':'text/html'}});
  };
  const opts={fetchImpl,exclude,signal,now:Date.UTC(2026,10,11)};
  assert.deepEqual((await stores(initial,opts)).map(r=>r.page),brands.slice(3));
  assert.deepEqual((await candidates(initial,opts)).map(r=>r.page),brands.slice(3));
});

test('Continuação · guia simulada verifica candidatos adicionais e só confirma os novos criativos',async()=>{
  const visited=[],details=[],seedOptions=[];
  const all=Array.from({length:6},(_,i)=>({page:'Loja '+(i+1),pageId:String(i+1)}));
  const example=n=>({page:'Loja '+n,id:'900'+n,format:'IMAGE',
    image:'https://scontent.xx.fbcdn.net/ad.jpg',to:'https://www.loja'+n+'.example.com/products/item'});
  const context={browser:()=>({isConnected:()=>true}),newPage:async()=>{
    let url='';
    return {url:()=>url,isClosed:()=>false,close:async()=>{},bringToFront:async()=>{},
      goto:async dest=>{url=dest;const p=new URL(url).searchParams;
        if(p.has('view_all_page_id'))visited.push(p.get('view_all_page_id'));
        if(p.has('id'))details.push(p.get('id'));
      },
      getByText:()=>({first:()=>({waitFor:async()=>{}}),
        evaluateAll:async()=>{
          const id=new URL(url).searchParams.get('view_all_page_id');
          return {header:'Estados Unidos\nLoja '+id+'\nAnúncios ativos\n100 resultados',
            cards:id?[example(id)]:[]};
        }}),
      locator:()=>({filter:()=>({first:()=>({waitFor:async()=>{}}),evaluate:async(_,id)=>example(id.slice(3))})})};
  }};
  const library=createLibrary({openContext:async()=>context,discover:async(_,opts)=>{seedOptions.push(opts.exclude);return all}});
  const next=continueSearch('mais 3',prior);
  const result=await research(next.message,{...options,library,exclude:next.exclude});
  assert.deepEqual(seedOptions,[domains]);
  assert.deepEqual(result.query,prior.query);
  assert.deepEqual(visited,['1','2','3','4','5','6']);
  assert.deepEqual(details,['9004','9005','9006']);
  assert.deepEqual(result.samples.map(row=>row.page),['Loja 4','Loja 5','Loja 6']);
  assert.equal(result.live.checked,6);
  assert.ok(result.samples.every(r=>r.creativeVerified));
});
