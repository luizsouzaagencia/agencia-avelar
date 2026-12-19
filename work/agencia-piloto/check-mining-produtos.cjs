'use strict';
// Fonte, criativos e datas simulados. Só usamos SQLite em memória.
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {parse}=require('./mining-query.js');
const {adAge}=require('./meta-browser.cjs');
const {research,continueSearch,finalize,prompt}=require('./mining-run.cjs');
const {createOffers}=require('./ofertas.cjs');
const {plan}=require('./mestre.cjs');
const message='Pesquise infoprodutos escalados com mais de 30 anúncios por mais de cinco dias. No Brasil e em Portugal, na Espanha.';
const query={country:'BR',countries:['BR','PT','ES'],keyword:'curso online',minAds:31,minDays:6,product:true,limit:null};
const day='2026-12-15';
const when=Date.UTC(2026,11,15,16);
const signal=new AbortController().signal;
const opts={signal,log(){},searchStores:async()=>assert.fail('Uma loja não prova o volume de uma oferta.')};
const card=(country,n)=>({id:String(1000+n),page:'Caderno de atividades',productUrl:'https://aulas.example.com/curso',
  period:'Veiculação iniciada em 9 de dez de 2026',format:'VIDEO'});
const creative=({id,page,productUrl})=>({id,page,storePage:productUrl,format:'VIDEO',creativeVerified:true,
  videoUrl:'https://video.xx.fbcdn.net/'+id+'.mp4'});
const group=(country,n,start=0)=>Array.from({length:n},(_,i)=>card(country,start+i));
const finish=(run,task)=>finalize(run,{task,text:'',completed:true,evidence:[],openedPages:new Set()});
test('Minerador · pedido de um produto consulta e salva apenas um criativo',async()=>{
  const request='Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: Manda o minerador procurar um produto, apenas um, na biblioteca e passar para vocês.';
  const rows=group('BR',3).map(row=>({...row,country:'BR',active:true}));
  const calls=[];
  const run=await research(request,{...opts,library:{async search(_request,{query,stores,keywords}){
    calls.push(query.country);
    assert.equal(query.keyword,'organizador de cozinha');
    assert.equal(keywords[0],query.keyword);
    assert.equal(query.resultLimit,1);
    assert.equal(stores,false);
    // Some providers can return more rows than requested.
    return {state:'read',opened:true,rows};
  }}});
  assert.deepEqual(calls,['BR']);
  assert.equal(run.samples.length,1);
  const task={command:request};
  const batch=finish(run,task);
  assert.deepEqual(batch.rows.map(row=>row.id),[rows[0].id]);
  assert.equal(task.searchStatus,'verified');
  assert.match(task.text,/· 1 anúncio novo\./);
  const next=continueSearch('Agora em Portugal.',{message:request,query:run.query});
  assert.deepEqual(parse(next.message),{...run.query,country:'PT'});
});
test('Oferta · descarta oferta antiga por destino e consultas anteriores pelo mesmo termo',async t=>{
  t.mock.method(Date,'now',()=>when);
  const previous=group('BR',31);
  const fresh=group('BR',31,200).map(row=>({...row,productUrl:'https://aulas.example.com/novo-curso'}));
  const terms=[];
  const run=await research('Procure 1 infoproduto de pedagogia com 31 anúncios no Brasil.',{...opts,
    knownOffers:()=>({ids:new Set([previous[0].id]),destinations:new Set(['aulas.example.com/curso'])}),
    library:{
      async scan({keyword},{reuse}){
        assert.equal(reuse,false);
        terms.push(keyword);
        return {rows:keyword==='pedagogia'?previous:fresh,previous};
      },refresh:creative
    }
  });
  assert.deepEqual(terms,['pedagogia','atividades para imprimir']);
  assert.deepEqual(run.samples.map(row=>[row.productUrl,row.productAds]),[[fresh[0].productUrl,31]]);
});
test('Minerador · se a Biblioteca não abrir, descoberta avisa e não recupera anúncios do histórico',async()=>{
  const request='Procure um produto novo para vender.';
  const run=await research(request,opts);
  assert.equal(run.discovery,true);
  assert.deepEqual(run.samples,[]);
  const task={command:request};
  const {rows}=finish(run,task);
  assert.deepEqual(rows,[]);
  assert.match(task.text,/Abrir a Biblioteca da Meta/);
});
test('Oferta · mais de dez resultados, sem cortar a sexta verificação nem promover destinos alheios',async t=>{
  t.mock.method(Date,'now',()=>when);
  const terms=[],timers=[];
  const timeout=AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal,'timeout',ms=>{timers.push(ms);return timeout(ms)});
  const message='Encontre 14 infoprodutos de pedagogia e receitas no Brasil com pelo menos 31 anúncios.';
  const cards=(index,n=31)=>group('BR',n,100*index).map(row=>({...row,page:'Página '+index,productUrl:'https://curso'+index+'.example.com/curso'}));
  const library={
    async scan({keyword}){
      terms.push(keyword);
      if(keyword==='pedagogia')return {rows:[0,2,4,6,8,10].flatMap(i=>cards(i))};
      if(keyword==='receitas')return {rows:[1,3,5,7,9,11].flatMap(i=>cards(i)).concat(cards(12,30))};
      return {rows:cards(12).concat(cards(20,100))};
    },refresh:creative
  };
  const run=await research(message,{...opts,library});
  assert.deepEqual(terms,['pedagogia','receitas','curso12.example.com']);
  assert.equal(run.samples.length,13);
  assert.equal(run.limit,14);
  assert(!run.samples.some(r=>r.page==='Página 20'));
  assert.equal(run.samples.at(-1).productAds,31);
  assert.deepEqual(new Set(timers),new Set([30000,20000]));
  const task={command:message};finish(run,task);
  assert.equal(task.searchStatus,'partial');
  assert.equal(task.offerIds.length,13);
});
test('Oferta · preserva mercados, duração, limite estrito e tipo da busca ao continuar',()=>{
  assert.deepEqual(parse(message),query);
  const [task]=plan({message,agent:'Automático'}).tasks;
  assert.equal(task.agent,'Pesquisa de produto');
  assert.equal(task.search,true);
  const refined=continueSearch('mais duas',{message,query});
  assert.deepEqual(parse(refined.message),{...query,limit:2});
  const Portugal=continueSearch('agora em Portugal',{message,query});
  const {countries,...single}=query;
  assert.deepEqual(parse(Portugal.message),{...single,country:'PT',limit:3});
  assert.deepEqual(parse('No Brasil, Portugal e Espanha, busque infoprodutos com 31+ anúncios por pelo menos 6 dias.'),query);
  assert.deepEqual(parse('Busque anúncios com duração nos últimos 5 dias.'),{country:'ALL',minAds:null,keyword:'',limit:null});
});
test('Meta · datas de início em português, inglês e espanhol, sem usar datas mencionadas na copy',()=>{
  for(const period of ['Veiculação iniciada em 9 de dez de 2026','Started running on Dec 9, 2026','En circulación desde el 9 de dic de 2026'])
    assert.deepEqual(adAge(period,day),{start:'2026-12-09',days:6});
  for(const period of ['Comece agora em 2024','Veiculação iniciada em 31 de fev de 2026',
    'Veiculação iniciada em 20 de dez de 2026','Sem dados','',null])assert.equal(adAge(period,day),undefined);
});
test('Oferta · verifica o destino do criativo, percorre os três mercados e persiste evidências no Minerador',async t=>{
  t.mock.method(Date,'now',()=>when);
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const all=[],limits=[];
  const library={
    async scan({country},{until}){
      all.push(country);limits.push(until);
      return {rows:group(country,33,100*query.countries.indexOf(country))};
    },
    async refresh(row){
      const asset=creative(row);
      if(row.id.endsWith('00'))asset.storePage='https://outra.example.com/produto';
      return asset;
    }
  };
  const run=await research(message,{...opts,library});
  assert.deepEqual(all,query.countries);assert(limits.every(d=>d==='2026-12-09'));
  assert.doesNotMatch(prompt(run),/fbcdn|observations/);
  const task={command:message},batch=finish(run,task);
  assert.equal(task.searchStatus,'verified');
  assert.deepEqual(task.offerIds,['1001','1101','1201']);
  assert.equal(batch.stores,0);
  assert(batch.rows.every(r=>r.productProof.observations.length===33&&r.productAds===33&&!r.storeAds));
  const store=createOffers(db),owner=randomUUID();
  store.add(owner,batch,{source:'web'});
  const view=store.list(owner);
  assert.equal(view.total,3);
  assert.deepEqual(view.rows.map(r=>r.country).sort(),['BR','ES','PT']);
  assert(view.rows.every(r=>r.productSignal&&r.downloadable&&!r.productProof&&r.productAds===33));
});
test('Oferta · não soma outros países, destinos, datas recentes, variações ou IDs duplicados',async t=>{
  t.mock.method(Date,'now',()=>when);
  let calls=0;
  const library={
    async scan({country}){
      const set=group(country,30);
      return {rows:[...set,...set,{...card(country,31),variants:100,productUrl:'https://aulas.example.com/outro'},
        {...card(country,32),page:'Outro anunciante'},{...card(country,33),period:'Veiculação iniciada em 10 de dez de 2026'},
        {...card(country,34),period:''}]};
    },async refresh(row){calls++;return creative(row)}
  };
  const run=await research(message,{...opts,library});
  assert.equal(calls,0);
  const task={command:message};
  assert.deepEqual(finish(run,task).rows,[]);
  assert.match(task.text,/Sem confirmação/);
});
test('Oferta · sinaliza lacunas por país, preserva veto ao navegador e cancelamento',async t=>{
  t.mock.method(Date,'now',()=>when);
  const got=[];
  const library={async scan({country}){got.push(country);return {rows:country==='BR'?group(country,31):[]}},refresh:creative};
  const run=await research(message,{...opts,library});
  const task={command:message};
  assert.equal(finish(run,task).rows.length,1);
  assert.equal(task.searchStatus,'partial');
  assert.match(task.text,/Portugal, Espanha/);
  const n=got.length;
  for(const msg of ['Sem abrir uma guia.', 'Não use a internet.', 'Sem consultar a Biblioteca da Meta.']){
    assert.deepEqual((await research(message+msg,{...opts,library})).samples,[]);
    assert.equal(got.length,n);
  }
  await assert.rejects(research(message,{...opts,library,signal:AbortSignal.abort()}),{name:'AbortError'});
});
test('Lojas · elimina novas demais e país incorreto antes de alternar os resultados',async()=>{
  const seen=[];
  const library={async search(_, {query}){
    seen.push(query.country);
    const rows=Array.from({length:3},(_,i)=>{
      const id=String(100*seen.length+i);
      return {page:'Loja '+id,id,pageId:id,country:query.country,domain:id+'.example.com',days:i===0?5:8,
        storeAds:103,snapshot:day,sourceUrl:'https://www.facebook.com/ads/library/?id='+id};
    });
    return {opened:true,rows:[...rows,{...rows[1],country:'US',id:'999'}]};
  }};
  const run=await research('3 lojas de casa com 100 anúncios há mais de cinco dias no Brasil, Portugal e Espanha.',{...opts,library});
  assert.deepEqual(seen,query.countries);
  assert.deepEqual(run.samples.map(row=>row.country),query.countries);
  assert.deepEqual(run.samples.map(row=>row.id),['101','201','301']);
});

test('Automático · pedido único passa pelo Mestre, pelo Minerador e pela caixa de ofertas do titular',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const {setTimeout:pause}=require('node:timers/promises');
  const {createDesk}=require('./mesa.cjs');
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-qa-ofertas-'));
  const owner=randomUUID(),id=randomUUID();
  const prompts=[];
  const createBridge=()=>({
    status:async()=>({ready:true,models:[{id:'simulado',efforts:['ultra']}]}),
    async run({prompt}){prompts.push(prompt);return {text:'{"offers":[]}',model:'simulado',effort:'ultra'}},
    close(){}
  });
  const library={
    async scan({country},{until}){
      const [year,month,day]=until.split('-').map(Number);
      const period='Veiculação iniciada em '+day+' de '+'jan fev mar abr mai jun jul ago set out nov dez'.split(' ')[month-1]+' de '+year;
      return {rows:group(country,31,100*query.countries.indexOf(country)).map(row=>({...row,period}))};
    },
    refresh:creative
  };
  const desk=createDesk({directory,createBridge,library,searchStores:opts.searchStores,schedulerOptions:{intervalMs:0}});
  t.after(async()=>{try{await desk.close()}finally{fs.rmSync(directory,{recursive:true,force:true})}});
  const op=(name,body,as=owner)=>desk.handle(as,name,body,'simulado');
  let run=await op('send',{id,chat:randomUUID(),agent:'Automático',message,model:'simulado',effort:'ultra'});
  for(let i=0;run.state==='running'&&i<1000;i++){await pause(2);run=await op('run',{id})}
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Pesquisa de produto']);
  assert.equal(prompts.length,1);
  assert.doesNotMatch(prompts[0],/fbcdn|observations/);
  const task=run.tasks.at(-1);
  assert.equal(task.searchStatus,'verified');
  assert.equal(task.offers.added,3);
  assert.equal((await op('offers',{ids:task.offerIds})).total,3);
  assert.equal((await op('offers',{ids:task.offerIds},randomUUID())).total,0);
});
test('Oferta · 50 IDs distintos bastam sem duração pedida e não somam dias de coleta diferentes',async t=>{
  t.mock.method(Date,'now',()=>when);
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const text='Encontre 1 infoproduto de pedagogia no Brasil com pelo menos 50 anúncios por oferta.';
  const list=group('BR',50).map(r=>({...r,period:'Veiculação iniciada em 14 de dez de 2026'}));
  const library={async scan(){return {rows:list}},refresh:creative};
  const success=await research(text,{...opts,library});
  assert.equal(success.samples.length,1);
  const store=createOffers(db),owner=randomUUID();
  store.add(owner,finish(success,{command:text}),{source:'web'});
  assert.equal(store.list(owner).rows[0]?.productAds,50);
  assert.equal((await research(text+' Há mais de cinco dias.',{...opts,library})).samples.length,0);
  const previous=[{...list.pop(),observedDay:'2026-12-14'}];
  library.scan=async()=>({rows:list,previous});
  assert.equal((await research(text,{...opts,library})).samples.length,0);
});
test('Meta · reuso de coletas respeita proprietário, país e validade de 24 horas',t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'orbita-ads-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {scanHistory,libraryUrl}=require('./meta-browser.cjs');
  t.mock.method(Date,'now',()=>when);
  const cache=scanHistory(path.join(dir,'a')),other=scanHistory(path.join(dir,'b'));
  const source=libraryUrl({country:'BR',keyword:'pedagogia'});
  const row={...card('BR',1),body:'Atividades de alfabetização'};
  cache.store({source,rows:[row],header:'Brasil'});
  assert.equal(cache.related('BR','pedagogia').length,1);
  assert.equal(other.related('BR','pedagogia').length,0);
  assert.equal(cache.related('PT','pedagogia').length,0);
  assert.equal(cache.related('BR','relacionamento').length,0);
  Date.now.mock.mockImplementation(()=>when+86400000);
  assert.equal(cache.recent('BR','pedagogia').length,0);
  assert.equal(cache.related('BR','pedagogia').length,0);
});

test('Automático · mineração passa evidências para Revisão e Produto e oferta',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const {setTimeout:pause}=require('node:timers/promises');
  const {createDesk}=require('./mesa.cjs');
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-qa-ofertas-'));
  const owner=randomUUID(),id=randomUUID();
  const prompts=[];
  const createBridge=()=>({
    status:async()=>({ready:true,models:[{id:'simulado',efforts:['ultra']}]}),
    async run({prompt}){prompts.push(prompt);return {text:'{"offers":[]}',model:'simulado',effort:'ultra'}},
    close(){}
  });
  const library={
    async scan({country},{until}){
      const [year,month,day]=until.split('-').map(Number);
      const period='Veiculação iniciada em '+day+' de '+'jan fev mar abr mai jun jul ago set out nov dez'.split(' ')[month-1]+' de '+year;
      return {rows:group(country,31,100*query.countries.indexOf(country)).map(row=>({...row,period}))};
    },
    refresh:creative
  };
  const desk=createDesk({directory,createBridge,library,searchStores:opts.searchStores,schedulerOptions:{intervalMs:0}});
  t.after(async()=>{try{await desk.close()}finally{fs.rmSync(directory,{recursive:true,force:true})}});
  const op=(name,body,as=owner)=>desk.handle(as,name,body,'simulado');
  let run=await op('send',{id,chat:randomUUID(),agent:'Automático',message:'Minere. '+message,model:'simulado',effort:'ultra'});
  for(let i=0;run.state==='running'&&i<1000;i++){await pause(2);run=await op('run',{id})}
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Pesquisa de produto','Revisão','Produto e oferta']);
  assert.equal(prompts.length,3);
  assert.match(prompts[1],/anunciosVerificados/);
  assert.match(prompts[2],/anunciosVerificados/);
  assert.ok(run.events.some(e=>e.agent==='Produto e oferta'&&e.label==='Recebeu o resultado de Revisão'));
  assert.doesNotMatch(prompts[0],/fbcdn|observations/);
  const task=run.tasks[1];
  assert.equal(task.searchStatus,'verified');
  assert.equal(task.offers.added,3);
  assert.equal((await op('offers',{ids:task.offerIds})).total,3);
  assert.equal((await op('offers',{ids:task.offerIds},randomUUID())).total,0);
});

test('voz inicia a biblioteca de verdade no mercado padrão e não agrega mercados globais',async t=>{
  t.mock.method(Date,'now',()=>when);
  const calls=[],events=[];
  const library={async scan({country,keyword}){
    calls.push(country);
    return {rows:keyword==='curso online'?group(country,19):[]};
  },refresh:creative};
  const text='Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: Manda o minerador procurar infoprodutos escalados com pelo -50 anúncios ativos por mais de três dias. Manda abrir as abas aí e começar a procurar. Em tempo real.';
  const initial=await research(text,{...opts,library,log:label=>events.push(label)});
  assert.equal(initial.query.minAds,50);
  assert.equal(initial.query.minDays,4);
  assert.deepEqual([...new Set(calls)],['BR']);
  assert.equal(initial.live.checked,19);
  assert.equal(initial.samples.length,0);
  assert.ok(events.includes('Biblioteca da Meta aberta no Mac'));
  calls.length=0;
  const all=await research(text+' Em todos os países.',{...opts,library});
  assert.deepEqual([...new Set(calls)],['BR','PT','ES']);
  assert.equal(all.live.checked,57);
  assert.equal(all.samples.length,0);
  assert.match(all.live.notice,/separadamente/);
});
