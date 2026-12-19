'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {stores}=require('./adradar.cjs');
const now=Date.parse('2026-12-13T22:00:00Z');
const message='Minerador, encontre três lojas de moda com sinais de escala na Biblioteca de Anúncios da Meta, em qualquer país. Mostre o criativo e a página de produto de cada uma.';
const fashion='https://adradar.digital/examples/fashion/meta/';
const response=content=>new Response(content,{headers:{'content-type':'text/html; charset=utf-8'}});
const brand=(key,total)=>`<li class="ds-row s-brand"><div><p class="ds-row__title">Loja ${key}</p><a href="/ads/${key}/">Mais</a></div><div class="ds-num">${total}</div></li>`;
const ad=(key,id,days=10,start='Nov 10, 2026')=>`<article class="ds-ad"><a href="https://www.facebook.com/ads/library?id=${id}"><img src="/media/${key}-meta-${id}.webp"></a>
<p class="ds-ad__brand"><a href="/ads/${key}/">Nome</a><span class="ds-ad__tag">Meta · Video · Shop now</span></p>
<p class="ds-ad__text">Peças leves de verão para usar na praia e no campo</p><span>Started ${start} · ${days} days</span></article>`;
const product=(url,kind='Product')=>`<li class="ds-row s-product"><span class="ds-row__cat">${kind}</span> · <a class="more" href="${url}">Confira</a></li>`;
const catalog=['a','b','c','d'].map((k,i)=>brand(k,50+i)+ad(k,200+i)).join('');
async function query(text=message,html=catalog,pages=key=>product('https://'+key+'.example.com/products/item')){
  const calls=[];
  const results=await stores(text,{now,fetchImpl:async(url,opts)=>{
    calls.push({url,opts});
    return response(url.includes('/examples/')?html:pages(url.split('/').at(-2)));
  }});
  for(const {url,opts} of calls){
    assert.match(url,/^https:\/\/adradar\.digital\/(?:examples\/[a-z]+\/meta|ads\/[a-z0-9-]+)\/$/);
    assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
    assert.equal(opts.method,'GET');assert.ok(opts.signal instanceof AbortSignal);
  }
  return {results,urls:calls.map(c=>c.url)};
}

test('AdRadar · identifica sinais de escala por loja com fonte, amostra e prévia sem alegar vendas nem destino do anúncio',async()=>{
  const {results,urls}=await query();
  assert.equal(urls[0],fashion);assert.equal(urls.length,4);
  assert.deepEqual(results.map(r=>r.storeAds),[53,52,51]);
  const r=results[0];
  assert.equal(r.page,'Loja d');assert.equal(r.id,'203');
  assert.equal(r.days,10);assert.equal(r.snapshot,'2026-11-20');assert.equal(r.start,'2026-11-10');
  assert.equal(r.url,'https://www.facebook.com/ads/library/?id=203');assert.equal(r.sourceUrl,fashion);
  assert.equal(r.imageUrl,'https://adradar.digital/media/d-meta-203.webp');
  assert.equal(r.format,'Video');assert.equal(r.cta,'Shop now');
  assert.equal(r.domain,'d.example.com');assert.equal(r.storePage,'https://d.example.com/products/item');
  assert.ok(!r.videoUrl&&!r.productUrl&&!r.body);assert.ok(r.title.length<46);
  assert.equal(r.offerClue,'Peças leves de verão para usar na praia e no campo');
  const long=await query(message,catalog.replaceAll('Peças leves','x'.repeat(219)+'😀'));
  assert.equal(long.results[0].offerClue,'x'.repeat(219));
  assert.equal(r.variants,null);assert.equal(r.active,null);assert.equal(r.score,null);
});

test('AdRadar · sem consulta para outros mercados, solicitações mistas, nichos incompatíveis ou pedidos comuns',async()=>{
  for(const q of ['Encontre lojas de moda no Brasil com sinais de escala','Lojas de Portugal escaladas','Marcas de moda em escala na Argentina',
    'Ache lojas escaladas nos Estados Unidos e no Brasil','Lojas de moda escaladas no Japão','Lojas com sinais de escala brasileiras',
    'Traga marcas escalando no Canadá','Marcas de moda escaladas na Europa','Encontre lojas de eletrônicos com sinais de escala',
    'Quero três anúncios de loja de moda','Lojas de calçados','Liste anúncios escalados para capas de celular',
    'Lojas escaladas de brinquedos','Veja lojas de moda em escala 🇧🇷']){
    const {results,urls}=await query(q);
    assert.deepEqual(results,[],q);assert.deepEqual(urls,[],q);
  }
});

const homeRequest='quero que procure anuncios escalados de loja de casa, pelo menos 3 lojas com pelo menos 100 anuncios . nos estados unidos.';
const usHeader='<p>Every ad links to its original. Data from November 15 to 24, 2026, United States.</p>';
const homes=[99,101,100,130,90].map((total,i)=>brand('casa'+i,total)+ad('casa'+i,200+i)).join('');
test('AdRadar · exige o mínimo por loja e comprovação do país de veiculação no pedido original',async()=>{
  const {urls,results}=await query(homeRequest,usHeader+homes);
  assert.equal(urls[0],'https://adradar.digital/examples/furniture/meta/');
  assert.equal(urls.length,4);
  assert.deepEqual(results.map(r=>r.storeAds),[130,101,100]);
  assert.ok(results.every(r=>r.country==='US'&&r.category==='furniture'));
  const smaller=await query(homeRequest,usHeader+catalog);
  assert.deepEqual(smaller.results,[]);
  assert.equal(smaller.urls.length,1);
});

test('AdRadar · não infere o mercado por sede, texto publicitário ou coleta estrangeira',async()=>{
  for(const html of [homes,'<p>United States headquarters</p>'+homes,
      usHeader.replace('United States','Canada')+homes,usHeader.replace('United States','United States and Canada')+homes,
      homes.replace('Peças leves de verão','Data from November 15 to 24, 2026, United States.')]){
    const {urls,results}=await query('Ache lojas escaladas nos Estados Unidos',html);
    assert.deepEqual(results,[]);
    assert.equal(urls.length,1);
  }
  assert.ok((await query(message,homes)).results.every(r=>!r.country));
  assert.ok((await query(message,usHeader+homes)).results.every(r=>r.country==='US'));
});

test('AdRadar · aplica quantidades e comparadores compartilhados e respeita o piso de 50',async()=>{
  for(const [msg,counts] of [['Duas lojas de casa nos EUA com mais de cem anúncios',[130,101]],
    ['Uma loja de móveis nos EUA com pelo menos 100 anúncios',[130]],
    ['Três lojas de casa com 99+ anúncios nos Estados Unidos',[130,101,100]],
    ['Quatro marcas de casa escaladas com 100 anúncios por loja 🇺🇸',[130,101,100]],
    ['Loja de casa, ache duas diferentes marcas com pelo menos cem anúncios',[130,101]]]){
    const {results}=await query(msg,usHeader+homes);
    assert.deepEqual(results.map(r=>r.storeAds),counts,msg);
  }
  const low=await query('Traga duas lojas de casa nos EUA com pelo menos 10 anúncios',
    usHeader+brand('a',49)+ad('a',1)+brand('b',50)+ad('b',2));
  assert.deepEqual(low.results.map(r=>r.storeAds),[50]);
});

test('AdRadar · respeita categoria e quantidade até esgotar as marcas da fonte',async()=>{
  for(const [msg,category,size] of [['Liste lojas escaladas','fashion',3],['Uma marca de moda fitness com sinais de escala','fitness',1],
    ['Encontre 2 lojas de beleza em escala','beauty',2],['Traga quatro marcas de móveis escalando','furniture',4],
    ['Minerador, encontre três lojas de casa com sinais de escala em qualquer país','furniture',3],
    ['Encontre marcas escaladas. Nicho: casa e decoração','furniture',3],
    ['Pesquise duas lojas de vestuário em escala','fashion',2],
    ['Pesquise duas lojas de alimentos com sinais de escala','food',2]]){
    const {results,urls}=await query(msg);
    assert.equal(urls[0],'https://adradar.digital/examples/'+category+'/meta/',msg);
    assert.equal(results.length,size,msg);
    assert.ok(results.every(r=>r.category===category),msg);
  }
  const html=Array.from({length:15},(_,i)=>brand('l'+i,100)+ad('l'+i,300+i)).join('');
  assert.equal((await query('Encontre 25 marcas escaladas',html)).results.length,15);
});

test('AdRadar · deixa suplementos para a pesquisa web mesmo com pistas de outros nichos',async()=>{
  for(const niche of ['nutracêuticos','nutracêutica','nutra','suplementos esportivos','suplementação fitness',
    'suplementos de beleza e colágeno','suplementos alimentares','whey protein fitness','nutraceuticals',
    'multivitamínicos','marcas fitness de creatina','suplementos de moda','vitaminas para treino']){
    const msg='Pesquise três lojas com sinais de escala. Nicho: '+niche;
    const {results,urls}=await query(msg);
    assert.deepEqual(results,[],msg);assert.deepEqual(urls,[],msg);
  }
  for(const msg of ['Lojas de casa em escala no Brasil','Marcas escaladas de vestuário em Portugal',
    'Pesquise lojas de casa','Busque anúncios em escala para vestuário','Lojas de casa de apostas em escala']){
    assert.deepEqual((await query(msg)).urls,[],msg);
  }
});

test('AdRadar · reconhece coleções de móveis conferidas somente nos domínios correspondentes',async()=>{
  const catalog={purple:'https://purple.com/mattresses/purple-bed',wayfair:'https://www.wayfair.com/brand/bnd/exemplo.html',
    ikea:'https://www.ikea.com/us/en/cat/beds-bm003/',outro:'https://site.example.com/mattresses/purple-bed'};
  const html=Object.keys(catalog).map((name,i)=>brand(name,60)+ad(name,401+i)).join('');
  const {results}=await query('Encontre quatro lojas de casa em escala',html,key=>product(catalog[key],'Other'));
  assert.deepEqual(results.map(r=>r.storePage),Object.values(catalog).slice(0,3));
  assert.ok(results.every(r=>r.category==='furniture'));
});

test('AdRadar · filtra coletas antigas, futuras e datas inválidas, menos de 50 anúncios ou 7 dias e falta de criativo',async()=>{
  const html=brand('fraca',49)+ad('fraca',1)+brand('recente',80)+ad('recente',2,6)
    +brand('antiga',100)+ad('antiga',3,7,'Oct 6, 2026')+brand('futura',180)+ad('futura',4,7,'Dec 7, 2026')
    +brand('invalida',90)+ad('invalida',5,14,'Nov 31, 2026')+brand('semfoto',95)+ad('semfoto',6).replace('/media/','https://outro.example.com/media/')
    +brand('limite',50)+ad('limite',7,7,'Oct 7, 2026')+brand('valida',90)+ad('valida',8,11)+ad('valida',9,18);
  const {results,urls}=await query(message,html);
  assert.deepEqual(results.map(r=>r.id),['9','7']);assert.equal(urls.length,3);
  assert.equal(results[1].snapshot,'2026-10-14');
});

test('AdRadar · ignora localizadores de lojas, URLs externas de coleta e páginas sem produto',async()=>{
  const html=catalog+brand('../fora',100)+ad('../fora',20)+brand('falsa',200)+ad('falsa',25).replace('.facebook.com','.facebook.com.outro.com');
  const {results,urls}=await query(message,html,key=>{
    const locator=product('https://example.com/stores')+product('https://example.com/store-locator/stores.html');
    if(key==='d')return locator+product('javascript:alert(1)')+product('https://localhost/p/x');
    if(key==='c')return product('https://exemplo.com/collections/test')+product('https://exemplo.com/products/a?utm_source=ad');
    if(key==='b')return product('https://example.com/post','Content');
    return product('https://example.com/collections/vestidos','Collection');
  });
  assert.equal(urls.length,5);assert.deepEqual(results.map(r=>r.storePage),['https://exemplo.com/products/a','https://example.com/collections/vestidos']);
});

test('AdRadar · interrompe em redirecionamento, resposta grande, tipo incorreto, falha de rede ou cancelamento',async()=>{
  for(const fixture of [()=>Response.redirect('https://outra.example.com'),()=>response(catalog+'x'.repeat(524288)),
    ()=>new Response(catalog,{headers:{'content-type':'application/json'}}),()=>{throw new Error('rede')} ]){
    let calls=0;
    const results=await stores(message,{now,fetchImpl:async()=>{calls++;return fixture()}});
    assert.equal(calls,1);assert.deepEqual(results,[]);
  }
  const abort=new AbortController();
  await assert.rejects(stores(message,{now,signal:abort.signal,fetchImpl:async()=>{abort.abort();return response(catalog)}}),{name:'AbortError'});
});
