'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {createOffers}=require('./ofertas.cjs');
const {analyze}=require('./minerador.cjs');
const a=randomUUID(),b=randomUUID();
function desk(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  return {db,...createOffers(db)};
}
function ad(id,extra={}){
  return {id:String(id),page:'Ateliê Brisa',title:'Linho de verão',format:'IMAGE',
    days:7,variants:3,active:true,...extra};
}
const ids=result=>result.rows.map(x=>x.id);
const product='https://loja.example.com/linho?item=9';
const image='https://cdn.example.com/a.jpg?sig=S%2Bq&signature=2';
const video='https://cdn.example.com/a.mp4';
const library='https://www.facebook.com/ads/library/?id=';

test('Do CSV ao SQLite sem perder precisão do ID, mídia, links ou favoritos',t=>{
  const {add,list,save}=desk(t);
  const id='9912381726354519819963';
  const header='ad_id;page_name;link_url;image_url;video_url;days_running;variants;is_active\n';
  const report=analyze([{name:'amostra.csv',text:header+[id,'Acácia',product+'&utm_content=123',image,video,7,3,true].join(';')}]);
  assert.deepEqual(add(a,report,{source:'arquivo',at:1}),{added:1,updated:0});
  assert.deepEqual(save(a,{id,saved:true}),{saved:true});
  assert.throws(()=>save(b,{id,saved:false}),{status:404});
  assert.equal(list(b,{filter:'todos'}).total,0);
  assert.deepEqual(add(b,{rows:[ad(id,{page:'Outro perfil'})]}),{added:1,updated:0});
  assert.equal(list(b).rows[0].saved,false);
  assert.equal(list(b).rows[0].productUrl,undefined);
  const chat=randomUUID(),run=randomUUID();
  assert.deepEqual(add(a,{rows:[ad(id,{page:'Anunciante desconhecido',days:15,url:'javascript:alert(1)',
    productUrl:'http://localhost/',imageUrl:'data:bad',videoUrl:'file:///tmp/a'})]},{source:'web',at:3,chat,run}),{added:0,updated:1});
  add(a,{rows:[ad(id,{days:9,active:false})]},{at:2});
  const row=list(a,{filter:'salvos'}).rows[0];
  assert.equal(row.id,id);assert.equal(row.page,'Acácia');assert.equal(row.domain,'loja.example.com');
  assert.equal(row.productUrl,product);assert.equal(row.imageUrl,image);assert.equal(row.videoUrl,video);
  assert.equal(row.url,library+id);assert.equal(row.active,true);assert.equal(row.score,21);
  assert.equal(row.source,'web');assert.equal(row.at,3);assert.equal(row.chat,chat);assert.equal(row.run,run);
  add(a,{rows:[ad(id,{active:null,variants:null})]},{at:4});
  const uncertain=list(a,{filter:'salvos'}).rows[0];
  assert.equal(uncertain.escala,false);assert.equal(uncertain.score,null);assert.equal(uncertain.active,null);
  assert.equal(list(b).rows[0].page,'Outro perfil');
  assert.deepEqual(save(a,{id,saved:false}),{saved:false});
  assert.equal(list(a,{filter:'salvos'}).total,0);
});

test('Escala, recentes, encerrados, desconhecidos e busca literal sem acentos',t=>{
  const {add,list,save}=desk(t);
  add(a,{rows:[
    ad(1,{format:'Vídeo',title:'Linho 100% natural'}),ad(2,{format:'VIDEO',days:6,variants:17}),
    ad(3,{days:0,variants:null,format:'CARROSSEL'}),ad(4,{active:null,days:30}),
    ad(5,{days:99,active:false}),ad(6,{days:null}),ad(7,{variants:2}),ad(8,{variants:null})
  ]});
  save(a,{id:'5',saved:true});
  assert.deepEqual(list(a).counts,{todos:8,escala:1,encerrados:1,recentes:2,salvos:1,lojas:1});
  assert.deepEqual(ids(list(a)),['1']);
  assert.deepEqual(ids(list(a,{filter:'encerrados'})),['5']);
  assert.deepEqual(ids(list(a,{filter:'recentes'})),['2','3']);
  assert.deepEqual(ids(list(a,{filter:'todos',format:'CAROUSEL'})),['3']);
  assert.deepEqual(ids(list(a,{filter:'todos',format:'VIDEO',q:'atelie VERAO'})),['2']);
  assert.deepEqual(ids(list(a,{filter:'todos',q:'%'})),['1']);
  assert.deepEqual(ids(list(a,{filter:'todos',q:'_'})),[]);
  assert.deepEqual(ids(list(a,{filter:'todos',q:"' OR 1=1 --"})),[]);
  assert.deepEqual(ids(list(a,{filter:'todos'})).slice(0,2),['1','5']);
});

test('Lojas distintas por domínio ou página, com o melhor anúncio de cada uma',t=>{
  const {add,list}=desk(t);
  add(a,{rows:[
    ad(1,{domain:'WWW.LOJA.example.com'}),ad(2,{page:'Outro anunciante',productUrl:product,days:19}),
    ad(3,{domain:'loja.example.com',active:false,days:92}),ad(4,{page:'atelie BRISA'}),
    ad(5,{days:11}),ad(6,{page:'Anunciante desconhecido'}),ad(7,{page:''}),ad(8,{page:'Casa'})
  ]});
  const stores=list(a,{filter:'lojas'});
  assert.equal(stores.total,3);
  assert.deepEqual(stores.rows.map(x=>[x.id,x.storeCount]),[['2',2],['5',2],['8',1]]);
  assert.equal(stores.counts.escala,7);
  assert.deepEqual(ids(list(a,{filter:'lojas',q:'outro'})),['2']);
  assert.equal(list(a,{filter:'lojas',q:'outro'}).rows[0].storeCount,1);
});

test('Paginação estável em escala e lojas com desempate pela consulta mais recente',t=>{
  const {add,list}=desk(t);
  add(a,{rows:Array.from({length:26},(_,i)=>ad(i+1,{page:'Loja '+(i+1)}))},{at:10});
  add(a,{rows:[ad(25,{page:'Loja 25'})]},{at:20});
  for(const filter of ['escala','lojas']){
    const pages=[0,12,24].map(offset=>list(a,{filter,offset}));
    assert.deepEqual(pages.map(x=>x.rows.length),[12,12,2]);
    assert.equal(pages[0].rows[0].id,'25');
    assert.equal(new Set(pages.flatMap(ids)).size,26);
    assert.equal(list(a,{filter,offset:1000}).offset,24);
    assert.equal(list(b,{filter,offset:12}).offset,0);
  }
});

test('Origem web validada, janela de 60 dias e volume sem declarar atividade individual',t=>{
  const {add,list}=desk(t);
  const now=Date.UTC(2026,11,13,18);
  t.mock.method(Date,'now',()=>now);
  const date=days=>new Date(now-days*86400000).toISOString().slice(0,10);
  const base={variants:null,active:null,storeAds:50,sourceUrl:'https://adradar.digital/loja/brisa',snapshot:date(60),storePage:'https://loja.example.com/'};
  const store=(id,extra)=>ad(id,{...base,...extra});
  add(a,{rows:[store(1),store(2,{storeAds:49}),store(3,{active:false}),store(4,{days:6}),
    store(5,{snapshot:date(61)}),store(6,{snapshot:date(-1)}),store(7,{snapshot:'2026-11-31'}),
    store(8,{sourceUrl:'https://adradar.digital.example.com/'}),store(9,{sourceUrl:'https://adradar.digital@evil.com/'}),
    store(10,{storeAds:'50'}),store(11,{active:true,variants:4}),store(12,{storePage:'file:///tmp/brisa',snapshot:null})
  ]},{source:'web'});
  add(a,{rows:[store(13)]},{source:'arquivo'});
  const result=list(a);
  assert.deepEqual(ids(result),['11','1']);assert.equal(result.rows[0].storeSignal,false);
  const r=result.rows[1];
  assert.equal(r.escala,true);assert.equal(r.storeSignal,true);assert.equal(r.variants,null);
  assert.equal(r.active,null);assert.equal(r.score,null);assert.equal(r.productUrl,undefined);
  assert.equal(r.storePage,base.storePage);assert.equal(r.storeAds,50);
  assert.equal(list(a,{filter:'lojas'}).rows[0].storeCount,2);
  const file=list(a,{filter:'todos',offset:12}).rows.find(x=>x.id==='13');
  assert(file);for(const key of Object.keys(base).slice(2))assert.equal(file[key],undefined);
  Date.now.mock.mockImplementation(()=>now+86400000);
  assert(!ids(list(a)).includes('1'));
  assert.equal(list(a,{filter:'todos'}).total,13);
});

test('Abertura importa uma vez por perfil, sem reescrever históricos nem sobrepor dados novos',t=>{
  const {db,add,list,save}=desk(t);
  db.exec('CREATE TABLE chats(id TEXT PRIMARY KEY,owner TEXT);CREATE TABLE runs(id TEXT PRIMARY KEY,chat TEXT,at INTEGER,record TEXT)');
  const chat=randomUUID(),other=randomUUID(),run=randomUUID();
  db.prepare('INSERT INTO chats VALUES(?,?),(?,?)').run(chat,a,other,b);
  const insert=db.prepare('INSERT INTO runs VALUES(?,?,?,?)');
  const record=rows=>JSON.stringify({tasks:[{kind:'mining',mining:{rows},state:'done'}]});
  insert.run(run,chat,1,record([ad(1,{productUrl:product}),{},ad(2)]));
  insert.run(randomUUID(),chat,2,'{"mining":');
  insert.run(randomUUID(),chat,3,JSON.stringify({tasks:[{mining:{rows:[ad(9)]},state:'failed'}]}));
  insert.run(randomUUID(),other,3,record([ad(3)]));
  const before=db.prepare('SELECT * FROM runs').all();
  add(a,{rows:[ad(1,{active:false})]},{at:4});save(a,{id:'1',saved:true});
  const result=list(a,{filter:'todos'});
  assert.deepEqual(ids(result),['2','1']);
  assert.equal(result.rows[0].chat,chat);assert.equal(result.rows[0].run,run);
  assert.equal(result.rows[1].active,false);assert.equal(result.rows[1].saved,true);
  assert.equal(result.rows[1].productUrl,product);
  assert.deepEqual(db.prepare('SELECT * FROM runs').all(),before);
  insert.run(randomUUID(),chat,5,record([ad(4)]));
  const reopened=createOffers(db);
  assert.deepEqual(ids(reopened.list(a)),['2']);
  assert.deepEqual(ids(reopened.list(b)),['3']);
});

test('Identificadores inválidos, mudança de conta e lote atômico',t=>{
  const {list,add,save}=desk(t);
  assert.throws(()=>list(''),{status:401});
  assert.throws(()=>add(a,{rows:[ad(1),{id:'2 OR 1=1'}]}),{status:400});
  assert.equal(list(a).counts.todos,0);
  assert.throws(()=>add(a,{rows:[ad(1)]},{source:'chat'}),{status:400});
  assert.throws(()=>add(a,{rows:[ad(1)]},{chat:'errado'}),{status:400});
  for(const id of ['0','-1','1'.repeat(41),1,{},null])assert.throws(()=>save(a,{id,saved:true}),{status:400});
  assert.throws(()=>save(a,{id:'1',saved:1}),{status:400});
  for(const args of [{offset:-1},{format:'ALL'},{filter:'constructor'},{q:{}}])assert.throws(()=>list(a,args),{status:400});
});

test('Nome e página relacionados são editáveis, isolados e reversíveis, sem mudar o destino original',t=>{
  const {add,list,save,edit}=desk(t);
  const row=ad(777,{storePage:product,relatedUrl:'https://loja.example.com/produto-original'});
  const read=()=>list(a).rows[0];
  add(a,{rows:[row]},{source:'web',at:1});
  const data={id:'777',title:'Vestido longo de verão',url:'https://www.loja.example.com/products/vestido'};
  assert.throws(()=>edit(b,data),{status:404});
  for(const url of ['file:///tmp/a','https://www.loja.example.com.outra.com/a','https://loja.example.com/','https://loja.example.com/cart']){
    assert.throws(()=>edit(a,{...data,url}),{status:400});
  }
  assert.equal(read().relatedUrl,row.relatedUrl);
  assert.equal(read().changes,undefined);
  assert.deepEqual(edit(a,{...data,url:data.url+'?utm_source=test'}),{edited:true});
  save(a,{id:'777',saved:true});
  add(a,{rows:[{...row,title:'Outro nome'}]},{source:'web',at:2});
  assert.deepEqual(read().changes,{title:data.title,relatedUrl:data.url});
  assert.equal(read().title,'Outro nome');
  assert.equal(read().saved,true);
  assert.equal(read().productUrl,undefined);
  assert.equal(list(a,{q:'vestido verao'}).total,1);
  assert.deepEqual(edit(a,{id:'777',reset:true}),{edited:false});
  assert.equal(read().changes,undefined);
  assert.equal(list(a,{q:'vestido'}).total,0);
  assert.equal(read().relatedUrl,row.relatedUrl);
});

test('Nicho · identifica o produto, respeita a categoria informada e filtra antes de agrupar e paginar',t=>{
  const {list,add,save,edit}=desk(t);
  const titles=['Jogo de cama','Camisa fitness','Creatina monohidratada','Sérum de vitamina C','Café em grãos','Kit de halteres','Brinquedos infantis','Nova seleção'];
  const niches=['casa','vestuario','nutraceuticos','beleza','alimentacao','fitness','outros','indefinido'];
  const rows=titles.map((title,i)=>ad(i+1,{title}));
  rows[0].title='Roupa de cama em algodão';
  const dated=Array.from({length:15},(_,i)=>ad(i+10,{title:'Ômega 3',page:'Fornecedor '+i,days:10+i}));
  add(a,{rows:rows.concat(dated)});
  for(const [i,niche] of niches.entries()){
    const page=list(a,{niche});
    assert.equal(page.total,i===2?16:1);
    assert.ok(page.rows.every(x=>x.niche===niche));
  }
  assert.equal(list(a,{filter:'lojas',niche:'nutraceuticos'}).total,16);
  assert.equal(list(a,{niche:'nutraceuticos',offset:12}).rows.length,4);
  assert.equal(list(a,{niche:'nutraceuticos',format:'IMAGE',q:'OMEGA'}).total,15);
  assert.equal(list(b,{niche:'nutraceuticos'}).total,0);
  const data={id:'3',title:titles[2],url:'',niche:'fitness'};
  save(a,{id:'3',saved:true});edit(a,data);
  assert.deepEqual(ids(list(a,{filter:'salvos',niche:'fitness'})),['3']);
  add(a,{rows:[rows[2]]});
  assert.equal(list(a,{niche:'fitness'}).total,2);
  edit(a,{id:'3',reset:true});assert.equal(list(a,{niche:'fitness'}).total,1);
  for(const niche of [1,null,'constructor','__proto__','outro',{}]){
    assert.throws(()=>list(a,{niche}),{status:400});
    assert.throws(()=>edit(a,{...data,niche}),{status:400});
  }
});
test('Nicho · atualização de registros anteriores mantém o anúncio, a edição, o favorito e o histórico',t=>{
  const {db,add,save,edit}=desk(t);
  const chat=randomUUID(),run=randomUUID();
  add(a,{rows:[ad(91),ad(92,{title:'Vitamina D'}),ad(93,{title:'Lançamento',sourceUrl:'https://adradar.digital/examples/fashion/meta/'})]},{source:'web',chat,run});
  save(a,{id:'91',saved:true});edit(a,{id:'91',title:'Poltrona em linho',url:''});
  db.exec('DROP INDEX mining_niche;ALTER TABLE mining_offers DROP COLUMN niche');
  const before=db.prepare('SELECT data FROM mining_offers').all();
  const reopened=createOffers(db);
  const row=reopened.list(a,{niche:'casa'}).rows[0];
  assert.equal(row.saved,true);assert.equal(row.changes.title,'Poltrona em linho');
  assert.equal(row.chat,chat);assert.equal(row.run,run);
  assert.deepEqual(ids(reopened.list(a,{niche:'nutraceuticos'})),['92']);
  assert.deepEqual(ids(reopened.list(a,{niche:'vestuario'})),['93']);
  assert.deepEqual(db.prepare('SELECT data FROM mining_offers').all(),before);
});

const pageId='147021062061602';
const live=(country='US',id=pageId)=>'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country='+country+'&view_all_page_id='+id;
const source='https://bloom10x.com/breakdowns/ruggable';
const screenshot='https://bloom10x.com/images/breakdowns/ruggable/ad-hiltons-holiday-20261110.jpg';
const asset='https://scontent.xx.fbcdn.net/v/image.jpg?oh=abc&oe=123&_nc_cat=8';
const sample=(id,fields={})=>ad(id,{sourceUrl:source,storeAds:320,approximate:true,country:'US',pageId,days:null,variants:null,active:null,
  snapshot:new Date(Date.now()).toISOString().slice(0,10),imageUrl:screenshot,...fields});

test('Escala da página · BLOOM10X e Meta preservam amostra, país e página sem inferir duração do criativo',t=>{
  const {db,add,list}=desk(t);
  const now=Date.UTC(2026,11,13,18);
  t.mock.method(Date,'now',()=>now);
  const stamp=d=>new Date(now-d*86400000).toISOString().slice(0,10);
  const meta=sample(2,{country:'BR',sourceUrl:live('BR')+'&media_type=all&search_type=page',approximate:false,days:1,active:true,imageUrl:asset});
  const snapshot=stamp(60);
  add(a,{rows:[sample(1,{snapshot}),meta,sample(3,{sourceUrl:live('ALL'),country:'ALL',imageUrl:undefined,storeAds:50}),
    sample(4,{storeAds:49}),sample(5,{snapshot:stamp(61)}),sample(6,{snapshot:stamp(-1)}),sample(7,{active:false}),
    sample(8,{sourceUrl:'https://adradar.digital/examples/furniture/meta/',days:6}),
    sample(9,{sourceUrl:'https://adradar.digital/examples/furniture/meta/',days:7,imageUrl:'https://adradar.digital/media/9.webp'})]},{source:'web'});
  const {rows}=list(a);
  assert.deepEqual(ids({rows}),['1','2','3','9']);
  assert.ok(rows.every(r=>r.storeSignal&&r.escala&&r.score===null));
  const [bloom,br,all,radar]=rows;
  assert.equal(bloom.days,null);assert.equal(bloom.active,null);assert.equal(bloom.snapshot,snapshot);
  assert.equal(bloom.approximate,true);assert.equal(bloom.sourceUrl,source);assert.equal(bloom.imageUrl,screenshot);
  assert.equal(br.sourceUrl,live('BR'));assert.equal(br.country,'BR');assert.equal(br.imageUrl,asset);
  assert.equal(br.approximate,false);assert.equal(br.days,1);
  assert.equal(all.country,'ALL');assert.equal(all.pageId,pageId);assert.equal(all.imageUrl,undefined);
  assert.equal(all.url,library+'3');assert.equal(radar.country,'US');assert.equal(radar.pageId,undefined);
  assert.equal(radar.imageUrl,'https://adradar.digital/media/9.webp');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mining_offers WHERE volume_day IS NOT NULL').get().n,4);
  Date.now.mock.mockImplementation(()=>now+86400000);
  assert.deepEqual(ids(list(a)),['2','3','9']);
  add(b,{rows:[sample(1),meta]},{source:'arquivo'});
  assert.equal(list(b).total,0);
  for(const row of list(b,{filter:'todos'}).rows)for(const key of ['country','pageId','approximate','snapshot','sourceUrl','storeAds'])
    assert.equal(row[key],undefined);
});

test('Escala da página · bloqueia provas ambíguas, outro domínio e divergência de país, página ou filtro',t=>{
  const {add,list}=desk(t);
  const invalid=[{country:'BR'},{pageId:'0001'},{pageId:1},{pageId:null},
    ...[source+'/',source+'?x=1',source+'#hash',source+'/../other',source.replace('.com','.com.evil.com'),
    source.replace('bloom','user@bloom'),live('BR'),live('United States'),live('US','999'),live()+'&country=US',
    live()+'&%63ountry=BR',live()+'&ACTIVE_STATUS=inactive',live()+'&a=1&a=1',live()+'&view_all_page_id='+pageId,
    live().replace('active_status=active','active_status=inactive'),live().replace('ad_type=all','ad_type=political'),
    live().replace('www.',''),live().replace('https:','http:'),live().replace('www.','a:b@www.'),
    live().replace('.com/','.com.evil.com/'),live().replace('/ads/','/test/../ads/'),live()+'#secret'].map(sourceUrl=>({sourceUrl}))];
  add(a,{rows:invalid.map((fields,i)=>sample(i+1,{days:22,...fields}))},{source:'web'});
  assert.equal(list(a).total,0);
  for(let offset=0;offset<invalid.length;offset+=12){
    const result=list(a,{filter:'todos',offset});
    for(const row of result.rows)for(const key of ['country','sourceUrl','storeAds','approximate','pageId','snapshot','imageUrl'])
      assert.equal(row[key],undefined,'Campo '+key+' no exemplo '+row.id);
  }
});

test('Mídia · aceita apenas URLs públicas da origem e descarta parâmetros privados sem afetar links oficiais',t=>{
  const {db,add,list}=desk(t);
  const secret='PRIVADO-NAO-PERSISTIR';
  const media=[screenshot.replace('/ruggable/','/outra/'),screenshot+'?token='+secret,
    screenshot.replace('https://','http://'),asset.replace('fbcdn.net','fbcdn.net.evil.com'),asset+'&cookie='+secret,
    asset+'&c_user='+secret,asset+'&access_token='+secret,asset.replace('.jpg','.html'),'https://loja.example.com/foto.jpg'];
  add(a,{rows:media.map((imageUrl,i)=>sample(i+1,{sourceUrl:i<3?source:live()+'&access_token='+secret,
    imageUrl,videoUrl:'data:video/mp4,bad',productUrl:product+'&session_id='+secret,storePage:product+'&password='+secret,
    cookie:secret,token:secret,headers:{Authorization:secret},offerClue:secret}))},{source:'web'});
  const result=list(a);
  assert.equal(result.total,media.length);
  for(const row of result.rows){
    assert.equal(row.imageUrl,undefined);assert.equal(row.videoUrl,undefined);
    assert.equal(row.url,library+row.id);
    if(Number(row.id)>3)assert.equal(row.sourceUrl,live());
  }
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM mining_offers').all()).includes(secret),false);
});

test('IDs · restringe busca, contagens e paginação ao lote da conta sem interpolação',t=>{
  const {add,list}=desk(t);
  add(a,{rows:Array.from({length:58},(_,i)=>ad(i+1,{page:'Loja '+i}))});
  add(b,{rows:[ad(1,{page:'Pessoa B'}),ad(500)]});
  assert.equal(list(a,{ids:[]}).total,0);
  assert.equal(list(a,{ids:['500']}).total,0);
  assert.deepEqual(ids(list(a,{ids:['8','8','9','500']})),['8','9']);
  const batch=Array.from({length:50},(_,i)=>String(i+1));
  const p=list(a,{ids:batch,offset:48});
  assert.equal(p.total,50);assert.equal(p.counts.lojas,50);assert.equal(p.counts.todos,50);
  assert.deepEqual(ids(p),['49','50']);
  assert.deepEqual(ids(list(b,{ids:batch})),['1']);
  assert.equal(list(a,{ids:['1','2'],q:'Pessoa B'}).total,0);
  assert.deepEqual(ids(list(a,{ids:[...batch,'51'],offset:48})),['49','50','51']);
  for(const value of [null,'1',{},[1],['1 OR 1=1'],['01'],['0'],['1'.repeat(41)],Array(3)])
    assert.throws(()=>list(a,{ids:value}),{status:400});
});

test('Minerador · várias páginas da web na mesma busca, sem afrouxar a importação de arquivos',t=>{
  const {add,list}=desk(t);
  const rows=Array.from({length:1001},(_,i)=>ad(i+1));
  assert.throws(()=>add(a,{rows},{source:'arquivo'}),{status:400});
  assert.equal(add(a,{rows},{source:'web'}).added,1001);
  const filter={ids:rows.map(row=>row.id),offset:984};
  assert.equal(list(a,filter).total,1001);
  assert.equal(list(b,filter).total,0);
});

test('Criativo Meta por ID · não mistura versões, mantém edição, salva MP4 e recusa outra conta',t=>{
  const {add,list,save,edit,creative,updateCreative}=desk(t);
  const id='182934344552',domain='casa.example.com',pageId='1836',country='US';
  const sourceUrl='https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id='+pageId;
  const url='https://'+domain+'/products/velho';
  add(a,{rows:[ad(id,{domain,storePage:url,productUrl:url,country,pageId,sourceUrl,storeAds:120,snapshot:new Date().toISOString().slice(0,10)})]},{source:'web'});
  const first=creative(a,id);
  save(a,{id,saved:true});edit(a,{id,title:'Meu tapete',url:'',niche:'casa'});
  assert.throws(()=>creative(b,id),{status:404});
  const data={id,format:'VIDEO',imageUrl:'https://img.xx.fbcdn.net/capa.jpg',videoUrl:'https://video.xx.fbcdn.net/video.mp4',creativeVerified:true,multipleVariants:true};
  assert.throws(()=>updateCreative(a,first,{...data,id:'9876'}),{status:409});
  assert.throws(()=>updateCreative(a,first,{...data,videoUrl:''}),{status:422});
  updateCreative(a,first,data);
  const stored=list(a,{filter:'lojas'}).rows[0];
  assert.equal(stored.downloadable,true);assert.equal(stored.saved,true);
  assert.equal(stored.productUrl,undefined);assert.equal(stored.videoUrl,data.videoUrl);
  assert.equal(stored.changes.title,'Meu tapete');assert.equal(stored.niche,'casa');
  assert.equal(stored.storeAds,120);assert.equal(stored.multipleVariants,true);
});

function confirmedProduct(country='BR'){
  const id='1523204608195721389',snapshot='2026-12-15',start='2026-12-09',page='Aulas de inglês';
  const observations=[{id,start},...Array.from({length:30},(_,i)=>({id:String(i+1),start:'2026-12-01'}))];
  return ad(id,{page,active:true,start,days:6,variants:null,productUrl:product,storePage:product,
    format:'VIDEO',videoUrl:'https://video.xx.fbcdn.net/video.mp4',creativeVerified:true,
    productProof:{country,snapshot,productUrl:product,page,observations}});
}

test('Oferta · no mínimo 31 IDs ativos distintos com seis dias ou mais, sem divulgar a lista de provas',t=>{
  const {db,add,list,save,edit}=desk(t);
  const now=Date.UTC(2026,11,15,15),day=86400000;
  t.mock.method(Date,'now',()=>now);
  for(const country of ['BR','PT','ES']){
    const data=confirmedProduct(country);
    data.productProof.observations.push({id:'1',start:'2026-12-01',body:'DADO PRIVADO'});
    data.productProof.cookie='DADO PRIVADO';
    add(a,{rows:[data]},{source:'web'});
    const r=list(a).rows[0];
    assert.equal(r.escala,true);assert.equal(r.productSignal,true);assert.equal(r.storeSignal,false);
    assert.equal(r.productAds,31);assert.equal(r.country,country);assert.equal(r.snapshot,'2026-12-15');
    assert.equal(r.productProof,undefined);assert.equal(r.storeAds,undefined);assert.equal(r.variants,null);
    assert.equal(r.score,null);assert.equal(r.days,6);assert.equal(r.downloadable,true);
    assert.equal(list(b).total,0);
    const stored=db.prepare('SELECT data FROM mining_offers WHERE owner=? AND ad_id=?').get(a,data.id).data;
    assert.equal(JSON.parse(stored).productProof.observations.length,31);
    assert.ok(!stored.includes('DADO PRIVADO'));
    save(a,{id:r.id,saved:true});edit(a,{id:r.id,title:'Aulas',url:''});
    assert.ok(!JSON.stringify(list(a,{filter:'salvos'})).includes('observations'));
  }
  Date.now.mock.mockImplementation(()=>now+60*day);
  assert.equal(createOffers(db).list(a).total,1);
  Date.now.mock.mockImplementation(()=>now+61*day);
  assert.equal(list(a).total,0);assert.equal(list(a,{filter:'lojas'}).total,0);
  const previous=list(a,{filter:'salvos'}).rows[0];
  assert.equal(previous.escala,false);assert.equal(previous.productSignal,false);assert.equal(previous.snapshot,'2026-12-15');
});

test('Oferta · impede provas insuficientes, copiada de outro país, outro produto, data inválida e arquivo',t=>{
  const {db,add,list}=desk(t);
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,15,15));
  function reject(data,source='web'){
    add(a,{rows:[data]},{source});
    assert.equal(list(a).total,0);
    const r=list(a,{filter:'todos'}).rows[0];
    for(const key of ['productProof','productSignal','productAds','country','snapshot'])assert.equal(r[key],undefined,key);
    assert.equal(JSON.parse(db.prepare('SELECT data FROM mining_offers').get().data).productProof,undefined);
  }
  const d=confirmedProduct(),p=d.productProof,obs=p.observations;
  reject(d,'arquivo');
  for(const change of [{active:false},{active:null},{creativeVerified:false},{videoUrl:''},{days:5},{days:15},
      {page:'Outra página'},{page:''},{productUrl:product+'0'},{start:'2026-12-01'},{country:'PT'},
      {snapshot:'2026-12-10'},{productProof:null,productAds:41}]){
    reject({...d,...change});
  }
  for(const change of [{country:'US'},{country:'ALL'},{snapshot:'2026-12-16'},{snapshot:'2026-11-31'},
    {productUrl:'javascript:foo'},{productUrl:'https://loja.example.com/linho?item=10'},
    {observations:obs.slice(0,30)},{observations:[...obs.slice(0,30),obs[1]]},
    {observations:[...obs.slice(1),{id:'32',start:d.start}]},
    ...[{id:33,start:d.start},{id:'3',start:d.start},{id:'35',start:'2026-12-10'},
        {id:'36',start:'2026-11-31'},{id:'37',start:'2026-12-16'},null].map(bad=>({observations:[...obs,bad]}))]){
    reject({...d,productProof:{...p,...change}});
  }
});

test('Oferta · renovação de mídia respeita o grupo e uma coleta nova não herda a prova antiga',t=>{
  const {add,list,creative,updateCreative}=desk(t);
  t.mock.method(Date,'now',()=>Date.UTC(2026,11,15,15));
  const d=confirmedProduct();
  add(a,{rows:[d]},{source:'web',at:100});
  const original=creative(a,d.id);
  const refreshed={...d,productUrl:'',videoUrl:'https://video.xx.fbcdn.net/updated.mp4'};
  assert.throws(()=>updateCreative(a,original,{...refreshed,page:'Outro anunciante'}),{status:409});
  assert.throws(()=>updateCreative(a,original,{...refreshed,storePage:product+'1'}),{status:409});
  updateCreative(a,original,refreshed);
  assert.equal(list(a).rows[0].productAds,31);assert.equal(list(a).rows[0].productUrl,product);
  const newer={...d,productProof:undefined,productAds:100};
  add(a,{rows:[newer]},{source:'web',at:99});
  assert.equal(list(a).rows[0].productAds,31);
  add(a,{rows:[newer]},{source:'web',at:101});
  assert.equal(list(a).total,0);assert.equal(list(a,{filter:'todos'}).rows[0].productAds,undefined);
});
