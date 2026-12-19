'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyze,fromWeb,safeUrl}=require('./minerador.cjs');

const library='https://www.facebook.com/ads/library/?id=';
const ad=(id,changes={})=>({ad_id:String(id),page_id:'74',page_name:'Ateliê',days_running:10,
  variants:4,start_date:'2026-12-01',title:'Vitrine',body:'Coleção de verão',format:'IMAGE',
  cta:'Saiba mais',link_url:'https://www.minhaloja.com.br/vestidos?ref=demo',is_active:true,...changes});
const json=ads=>({name:'resultado.json',text:JSON.stringify(ads)});
const csv=text=>({name:'ofertas.CSV',text});
const bad=(files,expected)=>assert.throws(()=>analyze(files),e=>e.status===400&&expected.test(e.message));

test('Minerador · lê o CSV do aplicativo por library_url com BOM, CRLF, campos vazios e aspas',()=>{
  const {rows,advertisers,...totals}=analyze([csv('\uFEFFpage_name;days_running;variants;start_date;format;cta;title;body;link_url;library_url;busca\r\n'+
    '"Marca; Original";"6";"3";"2026-12-01";"VIDEO";"Saiba mais";"Bem ""leve""";"Linha 1\r\nLinha 2";"https://www.lojax.com/a";"'+library+'123456789123456789";"verão"\r\n'+
    'Outro;;;2026-12-12;IMAGE;;;;;'+library+'2;\r\n\r\n')]);
  assert.deepEqual(totals,{total:2,unique:2,grouped:2,discarded:0});
  assert.deepEqual(rows[0],{id:'123456789123456789',page:'Marca; Original',days:6,variants:3,stage:'recente',score:12,
    start:'2026-12-01',format:'VIDEO',cta:'Saiba mais',title:'Bem "leve"',body:'Linha 1 Linha 2',domain:'lojax.com',
    productUrl:'https://www.lojax.com/a',active:null,url:library+'123456789123456789'});
  assert.equal(rows[1].stage,'outro');
  assert.equal(rows[1].score,null);
  assert.equal(rows[1].days,null);
  assert.equal(rows[1].variants,null);
  assert.deepEqual(advertisers,[{page:'Marca; Original',count:1},{page:'Outro',count:1}]);
});

test('Minerador · identifica repetição por ID e agrupa criativo apenas na própria página',()=>{
  const base=ad(1,{collation_id:'grupo'});
  const result=analyze([json({ads:[base,ad(2,{collation_id:'grupo',variants:7}),ad(3,{collation_id:'grupo',page_id:'75',page_name:'Oficina'})]}),
    json([base,ad(4),ad(5,{page_id:'76',page_name:'Terceira',collation_id:'grupo'}),null,{ad_id:'erro'}])]);
  assert.equal(result.total,8);assert.equal(result.unique,5);assert.equal(result.grouped,4);assert.equal(result.discarded,2);
  assert.deepEqual(result.rows.map(r=>r.id),['2','3','4','5']);
  assert.deepEqual(result.advertisers,[{page:'Ateliê',count:3},{page:'Oficina',count:1},{page:'Terceira',count:1}]);
  const mixed=analyze([json([ad(1),ad(2,{page_name:'Outra página',page_id:'75'})]),
    csv('page_name;library_url\nAteliê;'+library+'3')]);
  assert.equal(mixed.advertisers[0].count,2);
  const differentPages=analyze([json([ad(1,{collation_id:'mesmo'}),ad(2,{collation_id:'mesmo',page_id:'13'})])]);
  assert.equal(differentPages.grouped,2);
});

test('Minerador · pontua dias mais duas vezes as variações sem confundir atividade ou estimar vendas',()=>{
  const rows=analyze([json([
    ad(1,{days_running:7,variants:1}),ad(2,{days_running:6,variants:2}),
    ad(3,{days_running:0,variants:31}),ad(4,{days_running:60,variants:2,is_active:false}),
    ad(5,{days_running:'-',variants:'9'}),ad(6,{variants:0,days_running:10}),
    ad(7,{days_running:0,variants:1,is_active:null})
  ])]).rows;
  assert.deepEqual(rows.map(r=>[r.id,r.score,r.stage]),[
    ['4',64,'encerrado'],['3',62,'recente'],['2',10,'outro'],['1',9,'persistente'],
    ['7',2,'outro'],['6',null,'persistente'],['5',null,'outro']
  ]);
  assert.equal(rows[0].active,false);assert.equal(rows[3].active,true);assert.equal(rows[4].active,null);
  assert.ok(rows.every(r=>!('sales' in r)&&!('revenue' in r)));
});

test('Minerador · preserva IDs inteiros maiores que o limite numérico do JavaScript',()=>{
  const result=analyze([{name:'dados.json',text:'\uFEFF[{"ad_id":1234567891234567891},{"ad_id":1234567891234567892}]'}]);
  assert.deepEqual(result.rows.map(r=>r.url),[library+'1234567891234567891',library+'1234567891234567892']);
});

test('Minerador · usa um registro por coleta e preserva duração desconhecida quando faltam datas',()=>{
  const earlier={ads:[ad(1)],scraped_at:'2026-12-10T00:00:00.000Z'};
  const later={ads:[ad(1,{is_active:false,days_running:null,end_date:'2026-12-04'}),
    ad(2,{days_running:null}),ad(3,{days_running:null,start_date:'2026-02-30'}),ad(4,{days_running:null,is_active:null})],
    scraped_at:'2026-12-12T00:00:00Z'};
  for(const files of [[json(earlier),json(later)],[json(later),json(earlier)]]){
    const {rows,unique}=analyze(files);
    assert.equal(unique,4);
    assert.equal(rows.find(r=>r.id==='1').stage,'encerrado');
    assert.deepEqual(rows.map(r=>r.days),[11,3,null,null]);
  }
});

test('Minerador · só monta links oficiais, limita campos e descarta dados estranhos',()=>{
  const {rows,discarded}=analyze([json([
    ad(10,{page_name:'<em>Oficina</em>',title:'<script>alert(1)</script>Produto',cta:'<b>Ver</b>',format:'<i>Imagem</i>',
      body:'<img src=x onerror="v()">Texto '+ 'x'.repeat(2000),link_url:'javascript:alert(1)',library_url:'https://site.test/?id=1234'}),
    ad(11,{link_url:'https://user:password@site.test/privado'}),
    {library_url:'https://www.facebook.com.evil.test/ads/library/?id=11'},
    {library_url:library+'1&id=2'},{library_url:'javascript:alert(2)'},{ad_id:1.1},false,[],
    {id:'41',title:'produto comum'},ad(42,{library_url:library+'43'})
  ])]);
  assert.equal(discarded,8);
  assert.deepEqual(rows.map(r=>r.url),[library+'10',library+'11']);
  assert.equal(rows[0].page,'Oficina');assert.equal(rows[0].title,'Produto');assert.equal(rows[0].body.length,240);
  assert.ok(rows.every(r=>!r.domain));
  assert.doesNotMatch(JSON.stringify(rows),/[<>]|alert|password|evil/);
});

test('Minerador · informa arquivos incompatíveis, CSV malformado, lotes sem IDs e tamanhos excedidos',()=>{
  bad([],/quatro/);
  bad(Array(5).fill(json([ad(1)])),/quatro/);
  bad([{name:'dados.html',text:'teste'}],/CSV ou JSON/);
  bad([csv('')],/vazio/);
  bad([csv('ad_id;body\n1;"não terminou')],/aspas/);
  bad([csv('page;title\nA;B')],/cabeçalho/);
  bad([csv('ad_id;ad_id\n1;2')],/cabeçalho/);
  bad([json([ad(1)]),json({ads:[{},null]})],/válidos/);
  bad([json({catalog:[]})],/lista/);
  bad([{name:'teste.json',text:'[{'}],/JSON inválido/);
  bad([csv('á'.repeat(2*1024*1024+1))],/4 MB/);
  bad([json(Array(2000).fill(ad(1))),json(Array(2001).fill(ad(1)))],/4.000/);
});

test('Minerador · aceita quatro arquivos, ordena antes do corte e limita a mil linhas e dez páginas',()=>{
  const result=analyze(Array.from({length:4},(_,i)=>json(Array.from({length:1000},(_,j)=>{
    const id=i*1000+j+1;
    return ad(id,{days_running:id,page_id:String(id%15+1),page_name:'Marca '+(id%15+1)});
  }))));
  assert.equal(result.total,4000);assert.equal(result.unique,4000);assert.equal(result.grouped,4000);
  assert.equal(result.rows.length,1000);assert.equal(result.rows[0].id,'4000');assert.equal(result.rows.at(-1).id,'3001');
  assert.equal(result.advertisers.length,10);assert.equal(result.advertisers[0].count,267);
});

test('Minerador · misturar planilha e JSON não descarta a identidade do criativo',()=>{
  const sheet=csv('page_name;library_url;days_running;variants\nAteliê;'+library+'1;10;4');
  const detailed=json([ad(1,{collation_id:'grupo'}),ad(2,{collation_id:'grupo'})]);
  for(const batch of [[sheet,detailed],[detailed,sheet]]){
    const {unique,grouped,rows,advertisers}=analyze(batch);
    assert.equal(unique,2);assert.equal(grouped,1);assert.equal(rows[0].active,true);
    assert.deepEqual(advertisers,[{page:'Ateliê',count:2}]);
  }
});

const product='https://loja.example.com/produto/camisa?variant=51&cor=azul%20claro';
const tracked=product+'&utm_source=fb&fbclid=321&UTM_medium=cpc&gclid=000&%75tm_campaign=promo#oferta';
const picture='https://cdn.example.com/imagem.jpg?token=AA%2f%20BB&expires=999&ref=assinatura&token=abc';
const video='https://cdn.example.com/filme.mp4?oh=001&oe=ABC&sig=a+b%3D';
test('Minerador · conserva produto e assinaturas de CDN no JSON do minerador e no CSV',()=>{
  const adData=ad(1,{link_url:tracked,images:['http://cdn.example.com/insegura.png',picture],videos:[video]});
  const csvData=csv('Ad ID,Page Name,Product URL,Images,videoUrl\n2,Marca,"'+tracked+'","[""'+picture+'""]","'+video+'"');
  const {rows}=analyze([json({ads:[adData]}),csvData]);
  assert.equal(rows.length,2);
  for(const row of rows){
    assert.equal(row.productUrl,product);assert.equal(row.imageUrl,picture);assert.equal(row.videoUrl,video);
    assert.equal(row.domain,'loja.example.com');
  }
  const [tsv]=analyze([csv('ad_id\tlink_url\timage_url\tvideo_url\n17\t'+tracked+'\t'+picture+'\t'+video)]).rows;
  assert.equal(tsv.productUrl,product);assert.equal(tsv.imageUrl,picture);assert.equal(tsv.videoUrl,video);
});
test('Minerador · lê criativos da Biblioteca, carrossel e prévia de vídeo sem confundir miniatura com filme',()=>{
  const data=[
    {ad_archive_id:1,collation_count:4,snapshot:{page_name:'Oficina',body:{text:'Descrição'},display_format:'VIDEO',
      videos:[{video_preview_image_url:picture,video_hd_url:video}],cards:[{title:'Camisa',link_url:tracked}]}},
    {ad_id:2,snapshot:{cards:[{original_image_url:picture,video_sd_url:video,link_url:tracked}]}},
    {ad_id:3,video_preview:picture,videos:[video],landing_page_url:tracked},
    {ad_id:4,images:[{resized_image_url:picture}],videos:[{url:video}],destination_url:tracked}
  ];
  const {rows}=analyze([json(data)]);
  for(const row of rows){
    assert.equal(row.productUrl,product);assert.equal(row.imageUrl,picture);assert.equal(row.videoUrl,video);
  }
  assert.equal(rows[0].body,'Descrição');assert.equal(rows[0].title,'Camisa');
  assert.equal(rows[0].format,'VIDEO');assert.equal(rows[0].variants,4);
});
test('Minerador · recusa protocolos, HTML, IPs, credenciais e destinos locais sem fabricar links',()=>{
  for(const v of ['http://cdn.example.com/1','https://localhost:3000/','https://admin.local/','https://foo.lan/',
    'https://foo.localhost/','https://example.com:99999','https://127.0.0.1','https://127.1','https://[::1]',
    'https://10.0.0.1/','https://8.8.8.8/','https://0x7f000001','https://2130706433','https://127.0.0.1.nip.io/',
    'https://user:pass@example.com/','https://@example.com','https://cdn.example.com/<img>','https://cdn.example.com/%3Cscript%3E',
    'https://cdn.example.com/a\n.jpg','https://cdn.example.com/a"onclick="','https://cdn.example.com/'+('a'.repeat(4100)),
    'javascript:alert(1)','data:image/svg+xml,bad','//cdn.example.com/1','loja.example.com',null,{},1,library+'19']){
    assert.equal(safeUrl(v),'');assert.equal(safeUrl(v,true),'');
  }
  const row=analyze([json([{ad_id:42,domain:'loja.example.com',link_caption:'loja.example.com',
    image_url:'<img src=x>',video_url:'http://bad.url/x'}])]).rows[0];
  assert.equal(row.domain,'');
  assert.ok(!row.productUrl&&!row.videoUrl&&!row.imageUrl);
});
const block=ads=>'Prévia de resultados.\n\n```orbita-ads\n'+JSON.stringify({ads})+'\n```\n\nFontes em anexo.';
test('Minerador web · só aceita IDs e destinos efetivamente devolvidos pela busca',()=>{
  const data=[
    ad(11,{library_url:library+'11',link_url:tracked,image_url:picture,video_url:video}),
    ad(12,{library_url:library+'12',link_url:'https://loja.example.com/outro',image_url:picture+'&troca=1',video_url:video+'2'}),
    ad(13,{library_url:library+'13'}),ad(14,{library_url:library+'15'}),
    ad(16,{library_url:'https://falso.example.com/ads/library/?id=16'}),
    {library_url:library+'17',page_name:'Sem métricas'}
  ];
  const result=fromWeb(block(data).replaceAll('\n','\r\n'),[
    'https://facebook.com/ads/library/?country=BR&id=11',library+'12',library+'14',library+'16',library+'17',
    'https://www.facebook.com.falso.com/ads/library/?id=13',tracked,picture,video
  ]);
  assert.equal(result.unique,3);assert.equal(result.discarded,3);
  const [full,partial,unknown]=result.rows;
  assert.equal(full.id,'11');assert.equal(full.productUrl,product);assert.equal(full.imageUrl,picture);assert.equal(full.videoUrl,video);
  assert.equal(partial.id,'12');assert.equal(partial.domain,'');
  assert.ok(!partial.productUrl&&!partial.imageUrl&&!partial.videoUrl);
  assert.equal(unknown.id,'17');assert.equal(unknown.days,null);assert.equal(unknown.score,null);assert.equal(unknown.active,null);
});
test('Minerador web · rejeita blocos inválidos e referências escritas pelo próprio modelo e mantém IDs longos',()=>{
  const prompt=block([ad(1)]);
  for(const input of ['texto','',null,prompt.replace('orbita-ads','json'),prompt.split('\n```\n')[0],
    prompt.replace('{"ads":','{'),block([]),block([{ad_id:'2'}])])assert.equal(fromWeb(input,[library+'1']),null);
  for(const sources of [null,[],[product],[library+'1&id=2'],[{url:library+'1'}],['https://www.facebook.com/ads/library/?q=1']])
    assert.equal(fromWeb(prompt+'\n'+library+'1',sources),null);
  const large='1234567891234567891';
  const result=fromWeb(prompt.replace('"ad_id":"1"','"ad_id":'+large),[library+large]);
  assert.equal(result.rows[0].id,large);
});

test('Minerador · completa links do mesmo ID com dados compatíveis e mantém HTTP só como domínio',()=>{
  const sheet=csv('ad_id;link_url\n5;'+product+'\n6;http://www.antiga.com/camisa');
  const other=json([{ad_id:5,image_url:picture,video_url:video}]);
  for(const batch of [[sheet,other],[other,sheet]]){
    const [full,http]=analyze(batch).rows;
    assert.equal(full.productUrl,product);assert.equal(full.imageUrl,picture);assert.equal(full.videoUrl,video);
    assert.equal(http.domain,'antiga.com');assert.ok(!http.productUrl);
  }
});
