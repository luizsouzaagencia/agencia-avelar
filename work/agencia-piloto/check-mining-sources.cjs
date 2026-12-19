'use strict';
// Fabricated HTML and counts for the parser only. Never contact a provider.
const test=require('node:test');
const assert=require('node:assert/strict');
const {stores,candidates,matches,currentOnly}=require('./mining-sources.cjs');
const now=Date.UTC(2026,10,20,16),day=86400000;
const request='quero que procure anuncios escalados de loja de casa, pelo menos 3 lojas com pelo menos 100 anuncios . nos estados unidos.';
const slugs=['brooklinen','burrow','caraway','ruggable','parachute','eight-sleep','made-in','our-place','purple','hatch','solo-stove'];
const meta='https://www.facebook.com/ads/library/?';
const origin='https://bloom10x.com/breakdowns/';
const radar='https://adradar.digital/examples/furniture/meta/';
const stamp='Nov 10, 2026';
const pageId=slug=>'900719925474100'+slugs.indexOf(slug);
function html(slug,{count='100',date=stamp,start='Nov 8, 2026',country='US',label='Active US Meta ads',pid=pageId(slug),source=date}={}){
  const id=String(98000+slugs.indexOf(slug));
  return [
    '<title>'+slug+' marketing strategy: Test</title>',
    '<div class="bd-metric"><span class="n">'+count+'</span><span class="w">'+label+'</span>',
    '<span class="src">Meta Ad Library · '+source+'</span></div>',
    '<p>Screenshots of active US ads in the Meta Ad Library, taken '+date+'.</p>',
    '<a href="'+meta+'active_status=active&amp;ad_type=all&amp;country='+country+'&amp;view_all_page_id='+pid+'"></a>',
    '<a href="https://outra.example.com/products/nao-relacionado"></a>',
    '<a href="https://www.'+slug+'.com/products/reference?utm_source=campaign"></a>',
    '<div role="tabpanel"><img src="/images/breakdowns/'+slug+'/ad-original.webp" alt="Screenshot: Exemplo de capa">',
    '<span class="src">Meta Ad Library · started '+start+'</span>',
    '<a href="'+meta+'id='+id+'">Anúncio</a></div></section>'
  ].join('\n');
}
function mocked(report){
  const calls=[],sources=[],badRequests=[];
  const fetchImpl=async(url,options)=>{
    calls.push(url);
    const slug=url.slice(origin.length);
    if(options.redirect!=='error'||options.credentials!=='omit'||!(options.signal instanceof AbortSignal)||
       url!==radar&&(!url.startsWith(origin)||!slugs.includes(slug)))badRequests.push(url);
    const body=url===radar?'':await report(slug,options);
    if(body instanceof Response)return body;
    return new Response(body??'',{headers:{'Content-Type':'text/html; charset=utf-8'}});
  };
  return {calls,sources,badRequests,options:{fetchImpl,now,onSource:name=>sources.push(name)}};
}

test('Fontes · 3 lojas dos EUA, piso inclusivo, estimativa identificada e vínculo entre anúncio e mídia',async()=>{
  const mock=mocked(slug=>html(slug,{count:{brooklinen:'100',burrow:'99',caraway:'~120',ruggable:'1,230'}[slug]}));
  const rows=await stores(request,mock.options);
  assert.deepEqual(rows.map(r=>[r.page,r.storeAds,r.approximate]),[
    ['brooklinen',100,false],['caraway',120,true],['ruggable',1230,false]
  ]);
  for(const r of rows){
    assert.equal(r.sourceUrl,origin+r.page);assert.equal(r.pageId,pageId(r.page));
    assert.equal(r.country,'US');assert.equal(r.nicheHint,'casa');
    assert.equal(r.snapshot,'2026-11-10');assert.equal(r.start,'2026-11-08');
    assert.equal(r.url,meta+'id='+r.id);
    assert.equal(r.imageUrl,'https://bloom10x.com/images/breakdowns/'+r.page+'/ad-original.webp');
    assert.equal(r.storePage,'https://www.'+r.page+'.com/products/reference');
    assert.equal(r.productUrl,undefined);assert.equal(r.active,null);assert.equal(r.days,null);
    assert.equal(r.variants,null);assert.equal(r.score,null);
  }
  assert.deepEqual(mock.sources,['BLOOM10X']);
  assert.equal(mock.calls.length,5);assert.deepEqual(mock.badRequests,[]);
  const single=mocked(html);
  assert.equal((await stores(request.replace('3 lojas','1 loja'),single.options)).length,1);
  assert.equal(single.calls.length,2);
});

test('Fontes · escopo de mercado e termos livres não consultam diretórios incompatíveis',async()=>{
  const mock=mocked(html);
  for(const phrase of ['no Brasil','em Portugal','na França','no Canadá','nos Estados Unidos e no Brasil','na Europa']){
    const text=request.replace('nos estados unidos',phrase);
    assert.deepEqual(await stores(text,mock.options),[]);
    assert.deepEqual(await candidates(text,mock.options),[]);
  }
  assert.deepEqual(await stores('3 lojas de constructor nos EUA com pelo menos 100 anúncios',mock.options),[]);
  assert.equal(mock.calls.length,0);
  assert.equal(matches({country:'US',storeAds:100},{country:'US',minAds:100}),true);
  assert.equal(matches({country:'BR',storeAds:999},{country:'US',minAds:100}),false);
  assert.equal(matches({country:'US',storeAds:'100'},{country:'US',minAds:100}),false);
  assert.equal(matches({storeAds:100},{country:'ALL',minAds:100}),true);
  assert.equal(matches({storeAds:100},{country:'US',minAds:100}),false);
});

test('Fontes · rejeita datas impossíveis, amostras vencidas, contagens ambíguas ou de outro país',async()=>{
  const variants=[
    {date:'Feb 30, 2026',start:'Feb 1, 2026'},{date:'Nov 22, 2026'},
    {date:'Sep 20, 2026',start:'Sep 4, 2026'},{start:'Nov 11, 2026'},
    {count:'1,00'},{country:'CA'},{source:'Nov 9, 2026'},
    {label:'Active US ads across two pages'},{label:'Active ads matching a keyword'},
    {label:'Inactive US ads'},{date:'Sep 21, 2026',start:'Sep 1, 2026'}
  ];
  const mock=mocked(slug=>html(slug,variants[slugs.indexOf(slug)]));
  const rows=await stores(request,mock.options);
  assert.deepEqual(rows.map(x=>x.page),['solo-stove']);
  assert.equal(rows[0].snapshot,'2026-09-21');
  assert.deepEqual(await stores(request,{...mock.options,now:now+day}),[]);
});

test('Fontes · não aproveita trechos ocultos nem associa criativos e lojas diferentes',async()=>{
  const mock=mocked(slug=>{
    const sample=html(slug);
    switch(slug){
      case 'brooklinen':return '<!--'+sample+'-->';
      case 'burrow':return '<script>'+sample+'</script>';
      case 'caraway':return sample.replace('www.caraway.com','caraway.fake.com');
      case 'ruggable':return sample.replace('/ruggable/ad-','/outra/ad-');
      case 'parachute':return sample.replace('</section>','<a href="'+meta+'id=1111"></a></section>');
      case 'eight-sleep':return sample.replace('id=98005','id=0');
      case 'made-in':return sample.replace('marketing strategy','sem cabeçalho');
      case 'our-place':return sample.replace('view_all_page_id','id');
      case 'purple':return sample.replace('https://www.purple.com','http://localhost');
      case 'hatch':return sample.replace('country=US','country=CA&amp;country=US');
      default:return sample.replace('id=98010','id=1111').replace('tabpanel','other');
    }
  });
  assert.deepEqual(await stores(request,mock.options),[]);
  assert.deepEqual(mock.badRequests,[]);
});

test('Fontes · exigência de atualidade só permite pistas de identificação para uma nova consulta',async()=>{
  const mock=mocked(slug=>{
    if(slug==='brooklinen')return html(slug,{count:'17'});
    if(slug==='burrow')return html(slug,{count:'200'});
    if(slug==='caraway')return html(slug,{pid:pageId('burrow')});
    if(slug==='ruggable')return html(slug,{count:'125'});
    if(slug==='parachute')return html(slug,{country:'CA'});
    return html(slug,{count:'65'});
  });
  for(const time of ['hoje','em tempo real','neste momento','agora','nos últimos 7 dias','ao vivo']){
    assert.equal(currentOnly(time),true);
    assert.deepEqual(await stores(request+' '+time,mock.options),[]);
  }
  assert.equal(mock.calls.length,0);
  const rows=await candidates(request+' hoje',mock.options);
  assert.deepEqual(rows,['burrow','ruggable','brooklinen','eight-sleep','made-in','our-place'].map(page=>({page,pageId:pageId(page)})));
  assert.deepEqual(rows,await stores(request+' hoje',{...mock.options,candidatesOnly:true}));
  assert.ok(!mock.calls.includes(radar));
  assert.deepEqual(mock.badRequests,[]);
});

test('Fontes · cancelamento antes, durante e depois da consulta de amostras',async()=>{
  const before=new AbortController(),reason=new Error('Cancelado pelo teste');
  before.abort(reason);
  const mock=mocked(html);
  await assert.rejects(stores(request,{...mock.options,signal:before.signal}),e=>e===reason);
  assert.equal(mock.calls.length,0);
  const during=new AbortController();
  await assert.rejects(stores(request,{now,signal:during.signal,fetchImpl:async()=>{
    during.abort(reason);return new Response('');
  }}),e=>e===reason);
  const after=new AbortController();
  const interrupted=mocked(slug=>{after.abort(reason);return html(slug)});
  await assert.rejects(candidates(request,{...interrupted.options,signal:after.signal}),e=>e===reason);
  assert.equal(interrupted.calls.length,1);
});

test('Fontes · ignora resposta inválida, redirecionamento, excesso de tamanho e falha isolada',async()=>{
  const mock=mocked(slug=>{
    if(slug==='brooklinen')throw Error('Servidor indisponível');
    if(slug==='burrow')return new Response(html(slug),{headers:{'content-type':'application/json'}});
    if(slug==='caraway')return new Response(html(slug),{headers:{'content-type':'text/html','content-length':'524289'}});
    if(slug==='ruggable')return html(slug)+' '.repeat(524289);
    if(slug==='parachute')return Response.redirect('https://other.example.com/');
    return html(slug);
  });
  assert.deepEqual((await stores(request,mock.options)).map(x=>x.page),['eight-sleep','made-in','our-place']);
  assert.deepEqual(mock.badRequests,[]);
});
