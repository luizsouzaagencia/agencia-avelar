'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('./mining-query.js');
const {libraryUrl,sameLibrary,parsePage,volume}=require('./meta-browser.cjs');

// Dados de cartões já lidos, sem abrir o navegador ou consultar contas.
const message='quero que procure anuncios escalados de loja de casa, pelo menos 3 lojas com pelo menos 100 anuncios . nos estados unidos.';
const query=parse(message);
const now=new Date('2026-12-14T01:10:00Z');
const pageId='92837461239123456789';
const root='https://www.facebook.com/ads/library/';
const source=root+'?active_status=active&ad_type=all&country=US&view_all_page_id='+pageId;
const keyword=libraryUrl(query);
const header='Estados Unidos\nCasa Maré\nAnúncios ativos\n100 resultados';
const product='https://www.mare.example.com/products/sofa';
const cdn='https://scontent.xx.fbcdn.net/foto.jpg?oh=abc%2B123&oe=873';
const card={id:'92345971187182123456',page:'Casa Maré',format:'IMAGE',image:cdn,
  to:'https://l.facebook.com/l.php?u='+encodeURIComponent(product+'?fbclid=abc&color=red#abc'),
  variants:3,clue:'Sofá de linho'};
const read=(changes={},q=query)=>parsePage({header,cards:[card],url:source,...changes},q,pageId,now);

test('Meta · links distintos por palavra e página, com filtros protegidos e IDs exatos',()=>{
  assert.equal(libraryUrl(query,pageId),source);
  const u=new URL(keyword);
  assert.equal(u.origin+u.pathname,root);
  assert.deepEqual(Object.fromEntries(u.searchParams),{active_status:'active',ad_type:'all',
    country:'US',media_type:'all',search_type:'keyword_unordered',q:'home decor'});
  const term='sofá &country=BR #casa';
  const params=new URL(libraryUrl({...query,keyword:term})).searchParams;
  assert.equal(params.get('q'),term);assert.deepEqual(params.getAll('country'),['US']);
  for(const country of ['us','USA','US&country=BR',''])assert.throws(()=>libraryUrl({...query,country}));
  for(const id of ['','0','123&x=1','01','1'.repeat(41),42,null])assert.throws(()=>libraryUrl(query,id));
  assert.ok(sameLibrary(source,'US',pageId));assert.ok(sameLibrary(keyword,'US'));
  assert.ok(!sameLibrary(source,'US'));assert.ok(!sameLibrary(keyword,'US',pageId));
  assert.ok(!sameLibrary(source,'BR',pageId));assert.ok(!sameLibrary(source,'US','111'));
});

test('Meta · recusa origens externas, filtros ambíguos ou divergentes e anúncios avulsos',()=>{
  for(const url of ['','/ads/library/','javascript:void(0)',source.replace('https:','http:'),
    source.replace('www.', 'auth@www.'),source.replace('.com/', '.com.example.org/'),
    source.replace('.com/','.com:444/'),source.replace('/library/','/library/other/'),
    source.replace('=active','=all'),source.replace('ad_type=all','ad_type=issues'),
    source+'&country=US',source+'&active_status=inactive',source+'&ad_type=all',
    source+'&view_all_page_id='+pageId,source+'&q=other',source+'&q=&q=other',source+'&id=5']){
    assert.equal(sameLibrary(url,'US',pageId),false,url);
    assert.deepEqual(read({url}),[],url);
  }
});

test('Meta · volume preserva aproximação e separadores sem somar resultados de filtros distintos',()=>{
  assert.deepEqual(volume(header),{storeAds:100,approximate:false});
  for(const text of ['Anúncios ativos\n~1.234 resultados','Active ads\n≈ 1,234 results',
    'Anuncios activos\n>1\u00a0234 resultados','Active ads\n~1\u202f234 results']){
    assert.deepEqual(volume(text),{storeAds:1234,approximate:true},text);
  }
  for(const text of ['','100 results','Inactive ads\n100 results','Anúncios inativos\n100 resultados',
    'Active ads\nInactive ads\n100 results',header+'\nAnúncios inativos',
    'Active ads\n0 results','Active ads\n100 ads','Active ads\n1.5k results','Active ads\n100 results in the US',
    'Active ads\n1,000,000,000 results',header+'\n202 results'])assert.equal(volume(text),null,text);
});

test('Meta · volume pertence à loja e à data local, com link público canônico independente do anúncio',()=>{
  const [row]=read({url:source+'&media_type=all',header:header.replace('100','~100')});
  assert.equal(row.pageId,pageId);assert.equal(row.page,card.page);
  assert.equal(row.country,'US');assert.equal(row.snapshot,'2026-12-13');
  assert.equal(row.id,card.id);assert.equal(row.url,root+'?id='+card.id);
  assert.equal(row.sourceUrl,source);assert.equal(row.storeAds,100);assert.equal(row.approximate,true);
  assert.equal(row.active,true);assert.equal(row.days,null);assert.equal(row.variants,3);
  assert.equal(row.storePage,product);assert.equal(row.productUrl,product);assert.equal(row.domain,'mare.example.com');
  assert.equal(row.format,'IMAGE');assert.equal(row.imageUrl,cdn);assert.equal(row.offerClue,card.clue);
});

test('Meta · exige país e anunciante visíveis, mínimo de 100 na solicitação e piso absoluto de 50',()=>{
  for(const bad of [header.replace('Estados Unidos','Brasil'),header.replace('Estados Unidos','Sede nos Estados Unidos'),
    header.replace('Casa Maré','Casa Maré Outlet'),header.replace('100','99'),header.replace('100 resultados',''),
    header.replace('Anúncios ativos','Anúncios inativos')])assert.deepEqual(read({header:bad}),[],bad);
  assert.equal(read({header:header.replace('Estados Unidos','United States')}).length,1);
  assert.deepEqual(read({},parse('Lojas de casa nos EUA com mais de cem anúncios')),[]);
  const low={...query,minAds:10};
  assert.deepEqual(read({header:header.replace('100','49')},low),[]);
  assert.equal(read({header:header.replace('100','50')},low).length,1);
  const br={...query,country:'BR'};
  assert.deepEqual(read({url:libraryUrl(br,pageId)},br),[]);
  assert.equal(read({url:libraryUrl(br,pageId),header:header.replace('Estados Unidos','Brasil')},br)[0].country,'BR');
  const all={...query,country:'ALL'};
  const world={url:libraryUrl(all,pageId),header:header.replace('Estados Unidos','Todos os países')};
  assert.equal(read(world,all)[0].country,'ALL');
  assert.deepEqual(read(world),[]);
  assert.deepEqual(read({cards:[{...card,id:12},{...card,id:'1a'},{...card,page:''},{...card,page:'Outro'}]}),[]);
});

test('Meta · a consulta por palavra nunca atribui o total de resultados a um anunciante',()=>{
  const data={url:keyword,header:'United States\nActive ads\n1,234 results',cards:[card,{...card,id:'42',page:'Outra marca'}]};
  const rows=parsePage(data,query);
  assert.equal(rows.length,2);
  for(const row of rows){
    assert.equal(row.url,root+'?id='+row.id);assert.equal(row.country,'US');
    for(const k of ['storeAds','pageId','snapshot','approximate','sourceUrl'])assert.equal(row[k],undefined,k);
  }
  assert.deepEqual(parsePage({...data,header:'Brazil\nActive ads\n1,234 results'},query),[]);
  assert.deepEqual(parsePage({...data,url:libraryUrl({...query,keyword:'fitness'})},query),[]);
  assert.deepEqual(parsePage({...data,url:keyword+'&q=fitness'},query),[]);
  assert.deepEqual(parsePage({...data,url:source},query),[]);
  assert.deepEqual(parsePage(data,query,pageId),[]);
});

test('Meta · separa página de coleção e produto e prioriza anúncios com prévia e destino',()=>{
  const catalog='https://mare.example.com/collections/linho';
  const cards=[{...card,id:'1',to:undefined,image:'',variants:null,format:''},
    {...card,id:'2',to:catalog+'?utm_source=fb',format:'VIDEO',image:'https://scontent.cdninstagram.com/preview.webp'},card];
  const rows=read({cards});
  assert.deepEqual(rows.map(r=>r.id),[card.id,'2','1']);
  assert.equal(rows[1].format,'VIDEO');assert.equal(rows[1].imageUrl,cards[1].image);
  assert.equal(rows[1].relatedUrl,catalog);assert.ok(!rows[1].productUrl&&!rows[1].videoUrl);
  assert.equal(rows[2].variants,null);assert.ok(!rows[2].domain&&!rows[2].imageUrl&&!rows[2].format);
});

test('Meta · não atribui domínios privados, de redes sociais e links inválidos à loja',()=>{
  for(const to of ['http://mare.example.com/products/p','https://nome@mare.example.com/products/p','javascript:foo',
    'https://localhost/','https://127.0.0.1/p','https://mare.example.com:8443/','https://m.facebook.com/shop',
    'https://instagram.com/loja','https://www.whatsapp.com/','https://scontent.fbcdn.net/photo.jpg',
    'https://lm.facebook.com/l.php?u='+encodeURIComponent('https://127.0.0.1/p')]){
    const [r]=read({cards:[{...card,to}]});
    assert.ok(!r.storePage&&!r.domain&&!r.productUrl&&!r.relatedUrl,to);
  }
});

test('Meta · mídia restrita a CDN pública HTTPS, sem credenciais nem parâmetros de sessão',()=>{
  for(const image of ['blob:xyz','data:image/png;base64,a','http://a.fbcdn.net/x.png','https://fbcdn.net.example.com/x.jpg',
    'https://imgfbcdn.net/a.jpg','https://nome@img.fbcdn.net/x.jpg','https://img.cdninstagram.com:8443/p',
    cdn+'&access_token=abc',cdn+'&%74oken=abc',cdn+'&SESSION=abc',cdn+'&cookie=a']){
    const [r]=read({cards:[{...card,image}]});
    assert.ok(!r.imageUrl,image);assert.equal(r.productUrl,product);
  }
});

test('Criativo do link permanente · só o mesmo ID, anunciante, destino e mídia do detalhe',()=>{
  const {confirmed}=require('./meta-browser.cjs');
  const row={page:card.page,id:card.id,domain:'mare.example.com'};
  assert.equal(confirmed(row,{...card,id:'3'}),undefined);
  assert.equal(confirmed(row,{...card,page:'Alguém',to:'https://outro.example.com/'}),undefined);
  assert.equal(confirmed(row,{...card,video:'https://outra.example.com/test.mp4'}),undefined);
  const ad=confirmed(row,{...card,multiple:true,caption:'MARE.EXAMPLE.COM\nSofá Elo'});
  assert.equal(ad.productUrl,product);assert.equal(ad.creativeVerified,true);
  assert.equal(ad.title,'Sofá Elo');assert.equal(ad.multipleVariants,true);
});

test('Coleta por destino exige país visível e filtros da Meta, preserva início e ignora cartões sem destino',async()=>{
  const {createLibrary}=require('./meta-browser.cjs');
  let link='',country='Brasil',closed=0;
  const card={id:'820',page:'Curso',to:'https://curso.com/guia?utm_source=br',period:'Veiculação iniciada em 1 de dez de 2026',format:'VIDEO'};
  const page={goto:async href=>{link=href},url:()=>link,close:async()=>{closed++},getByText:()=>({first:()=>({waitFor:async()=>{}}),evaluateAll:async()=>({header:country,cards:[card,card,{...card,id:'2',to:''}]})})};
  const lib=createLibrary({openContext:async()=>({browser:()=>({isConnected:()=>true}),newPage:async()=>page})});
  const query={country:'BR',keyword:'receitas'};
  const result=await lib.scan(query,{until:'2026-12-09'});
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].productUrl,'https://curso.com/guia');
  assert.equal(result.rows[0].period,card.period);
  assert.equal(new URL(result.source).searchParams.get('start_date[max]'),'2026-12-09');
  country='Portugal';
  assert.equal((await lib.scan(query)).rows.length,0);
  await assert.rejects(lib.scan(query,{until:'2026-02-31'}));
  await assert.rejects(lib.scan(query,{batches:Infinity}));
  assert.equal(closed,2);
});

test('Meta · seleciona o anunciante, conserva o anúncio do tema e não soma prazos de navegação',async t=>{
  const {createLibrary}=require('./meta-browser.cjs');
  const signal=new AbortController().signal;
  const timeout=t.mock.method(AbortSignal,'timeout',()=>{throw Error('Prazo para a busca inteira')});
  const topic={...card,brandPath:'/CasaMare',clue:'Sofá de linho'};
  const clicks=[];
  const context={browser:()=>({isConnected:()=>true}),newPage:async()=>{
    let url='';
    const choices=['"Casa Maré"\nPesquise esta frase exata','Casa Maré\n@casamare'].map((label,i)=>({
      innerText:async()=>label,click:async()=>{clicks.push(i);url=i?source:keyword}
    }));
    return {url:()=>url,isClosed:()=>false,close:async()=>{},bringToFront:async()=>{},
      goto:async dest=>{url=dest},
      getByText:()=>({first:()=>({waitFor:async()=>{}}),evaluateAll:async()=>({
        header,cards:url===keyword?[topic]:[{...topic,id:'999',clue:'Outra campanha'}]})}),
      locator:()=>({first:()=>({isVisible:async()=>true,fill:async()=>{}}),
        filter:()=>({first:()=>({waitFor:async()=>{}}),evaluate:async()=>topic})}),
      getByRole:()=>({all:async()=>choices,filter:()=>({first:()=>({waitFor:async()=>{}})})}),
      waitForURL:async predicate=>assert.ok(predicate(new URL(url)))};
  }};
  const lib=createLibrary({openContext:async()=>context,discover:async()=>[]});
  const result=await lib.search(message,{query,signal,stores:true});
  assert.equal(timeout.mock.callCount(),0);
  assert.deepEqual(clicks,[1]);
  assert.equal(result.state,'read');
  assert.deepEqual(result.rows.map(r=>[r.id,r.pageId,r.storeAds,r.creativeVerified]),[[card.id,pageId,100,true]]);
});

test('Meta · um anunciante ilegível não interrompe a conferência dos próximos',async()=>{
  const {createLibrary}=require('./meta-browser.cjs'),signal=new AbortController().signal;
  const visited=[];
  const context={browser:()=>({isConnected:()=>true}),newPage:async()=>{
    let url='';
    return {url:()=>url,isClosed:()=>false,close:async()=>{},bringToFront:async()=>{},
      goto:async dest=>{url=dest;const page=new URL(url).searchParams.get('view_all_page_id');if(page)visited.push(page)},
      getByText:()=>({first:()=>({waitFor:async()=>{if(url===libraryUrl(query,'88'))throw Error('no content')},isVisible:async()=>false}),
        evaluateAll:async()=>({header,cards:url===source?[card]:[]})}),
      locator:()=>({filter:()=>({first:()=>({waitFor:async()=>{}}),evaluate:async()=>card})})};
  }};
  const lib=createLibrary({openContext:async()=>context,discover:async()=>[{pageId:'88',page:'Sem resposta'},{pageId,page:card.page}]});
  const result=await lib.search(message,{query:{...query,limit:1},signal,stores:true});
  assert.deepEqual(visited,['88',pageId]);
  assert.equal(result.state,'read');
  assert.deepEqual(result.rows.map(r=>r.id),[card.id]);
});

test('Meta · busca por palavras-chave rola a página, ignora o mesmo produto e confere o anúncio novo',async()=>{
  const {createLibrary}=require('./meta-browser.cjs');
  const {offerDestination}=require('./mining-query.js');
  const original={...card,to:'https://loja.exemplo.com/products/organizador',page:'Oficina Criativa'};
  const duplicate={...original,id:'824',to:'https://www.loja.exemplo.com/collections/top/products/organizador/?utm_campaign=a'};
  const fresh={...original,id:'825',to:'https://loja.exemplo.com/products/kit-brocas',caption:'Kit de brocas'};
  const sequence=[],wheels=[],checked=[];
  let pages=0;
  const context={browser:()=>({isConnected:()=>true}),newPage:async()=>{
    let url='',scrolls=0;
    const search=++pages===1;
    return {url:()=>url,isClosed:()=>false,bringToFront:async()=>{},close:async()=>{},
      goto:async next=>{
        url=next;scrolls=0;
        const params=new URL(url).searchParams;
        if(search){
          assert.equal(params.has('view_all_page_id'),false);
          sequence.push(params.get('q'));
        }else checked.push(params.get('id'));
      },
      mouse:{wheel:async(_x,y)=>{assert(y>0);scrolls++;wheels.push(sequence.at(-1))}},
      waitForTimeout:async()=>{},
      getByText:()=>({first:()=>({waitFor:async()=>{}}),evaluateAll:async()=>({
        header:'Brasil',cards:sequence.at(-1)==='kit de brocas'&&scrolls?[duplicate,fresh]:[original,duplicate]
      })}),
      locator:()=>({filter:()=>({first:()=>({waitFor:async()=>{}}),evaluate:async()=>fresh})})
    };
  }};
  const library=createLibrary({openContext:async()=>context,discover:async()=>assert.fail('Descoberta deve começar pela Meta.')});
  const result=await library.search('Procure um produto para oficina.',{
    stores:false,query:{country:'BR',keyword:'ferramentas',resultLimit:1},
    keywords:['organizador de ferramentas','kit de brocas'],signal:new AbortController().signal,
    known:{ids:new Set([original.id]),destinations:new Set([offerDestination({productUrl:original.to})])}
  });
  assert.deepEqual(sequence,['organizador de ferramentas','kit de brocas']);
  assert(wheels.includes(sequence[0])&&wheels.includes(sequence[1]));
  assert.deepEqual(checked,[fresh.id]);
  assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].productUrl,fresh.to);
  assert.equal(result.rows[0].creativeVerified,true);
});

test('Meta · a busca por temas confere o criativo novamente antes de aceitar o anunciante',async()=>{
  const {createLibrary}=require('./meta-browser.cjs');
  for(const [keyword,match,foreign] of [['receitas','E-book com 50 receitas','Grill elétrico para suas receitas'],['pedagogia','Atividades para imprimir','Graduação em Agronomia']]){
    const observed=[];
    const context={browser:()=>({isConnected:()=>true}),newPage:async()=>{
      let url='';
      return {url:()=>url,isClosed:()=>false,close:async()=>{},bringToFront:async()=>{},
        goto:async dest=>{url=dest;const term=new URL(dest).searchParams.get('q');if(term)observed.push(term)},
        getByText:()=>({first:()=>({waitFor:async()=>{}}),evaluateAll:async()=>{
          const pid=new URL(url).searchParams.get('view_all_page_id');
          return {header,cards:pid?[{...card,id:pid,clue:match}]:[]};
        }}),
        locator:()=>({filter:()=>({first:()=>({waitFor:async()=>{}}),evaluate:async(_,id)=>({...card,id,caption:id==='81'?foreign:match})})})};
    }};
    const lib=createLibrary({openContext:async()=>context,discover:async()=>[{pageId:'81',page:'Primeira'},{pageId:'82',page:'Segunda'}]});
    const result=await lib.search(message,{query:{...query,keyword,limit:1},signal:new AbortController().signal,stores:true});
    assert.deepEqual(result.rows.map(r=>r.id),['82']);
    assert.equal(observed.at(-1),keyword);
    assert.ok(observed.length>1);
  }
});
