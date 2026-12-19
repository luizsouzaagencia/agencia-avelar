'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {getCreative,downloadable}=require('./creative-download.cjs');

const imageUrl='https://scontent.xx.fbcdn.net/a.jpg?oh=O%2B12&oe=873';
const videoUrl='https://video.cdninstagram.com/v/t42/sofa.mp4?oh=a%2F3&_nc_cat=99';
const radar='https://adradar.digital/examples/furniture/meta/';
const bloom='https://bloom10x.com/breakdowns/loja';
const row={id:'93486208826101900392',format:'IMAGE',imageUrl,creativeVerified:true};
const movie={...row,format:'Vídeo',videoUrl};
const original={id:'420',format:'Image',imageUrl:'https://adradar.digital/media/loja-meta-420.webp',sourceUrl:radar};
// Synthetic headers and ISO BMFF boxes suffice to exercise the container checks.
function jpeg(n=900){
  const b=Buffer.from('ffd8ffe000074a46494600ffc00011080000000003012200021101031101ffd9','hex');
  b.writeUInt16BE(n,16);b.writeUInt16BE(n,18);
  return b;
}
function webp(n=600){
  const b=Buffer.alloc(64);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WEBPVP8X',8);
  b.writeUInt32LE(10,16);b.writeUIntLE(n-1,24,3);b.writeUIntLE(n-1,27,3);return b;
}
function box(name,...data){
  const b=Buffer.concat([Buffer.alloc(8),...data]);
  b.writeUInt32BE(b.length);b.write(name,4);return b;
}
function mp4(video=true){
  const track=type=>box('trak',box('mdia',box('hdlr',Buffer.alloc(8),Buffer.from(type))));
  return Buffer.concat([box('ftyp',Buffer.from('isom0000mp42')),box('mdat',Buffer.alloc(56)),
    box('moov',track('soun'),...(video?[track('vide')]:[]))]);
}
const response=(data,mime,headers={})=>new Response(data,{headers:{'Content-Type':mime,...headers}});
const fetchFile=(r,data,mime,headers)=>getCreative(r,{fetchImpl:async()=>response(data,mime,headers)});

test('Entrega bytes originais da CDN confirmada, sem cookies ou redirecionamentos, mesmo com fonte de volume distinta',async()=>{
  for(const sourceUrl of [undefined,bloom,radar]){
    for(const [r,bytes,mime,extension,url] of [[row,jpeg(),'image/jpeg','jpg',imageUrl],[movie,mp4(),'video/mp4','mp4',videoUrl]]){
      const item={...r,sourceUrl};
      assert.equal(downloadable(item),true);
      const calls=[];
      const result=await getCreative(item,{fetchImpl:async(href,opts)=>{
        calls.push({href,opts});
        return response(bytes,mime+'; charset=binary',{'Content-Length':String(bytes.length)});
      }});
      assert.equal(calls.length,1);
      const [{href,opts}]=calls;
      assert.equal(href,url);
      assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
      assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
      assert.ok(opts.signal instanceof AbortSignal);
      assert.deepEqual(Object.keys(opts.headers).map(k=>k.toLowerCase()).sort(),['accept','accept-encoding']);
      assert.deepEqual(result,{bytes,mime,filename:'criativo-'+r.id+'.'+extension});
      assert.ok(Buffer.isBuffer(result.bytes));
    }
  }
});

test('AdRadar permite imagem explicitamente associada ao anúncio, mas nunca oferece a capa como vídeo',async()=>{
  assert.equal(downloadable(original),true);
  const result=await fetchFile(original,webp(),'image/webp');
  assert.equal(result.filename,'criativo-420.webp');
  for(const format of ['video','VIDEO','Vídeo','Video']){
    assert.equal(downloadable({...original,format}),false);
    assert.equal(downloadable({...row,format}),false);
  }
  assert.ok(!downloadable({...movie,videoUrl:imageUrl}));
  assert.ok(!downloadable({...movie,videoUrl:'blob:fake'}));
  await assert.rejects(fetchFile(movie,jpeg(),'image/jpeg'),{status:422});
  await assert.rejects(fetchFile(movie,mp4(false),'video/mp4'),{status:422});
});

test('Recusa URLs sem confirmação, credenciais, capturas e destinos arbitrários antes de solicitar dados',async()=>{
  const blocked=[null,{}, {...row,id:'../arquivo'}, {...row,creativeVerified:false},{...row,creativeVerified:1},
    {...movie,creativeVerified:undefined},{...original,sourceUrl:bloom},{...row,sourceUrl:bloom,imageUrl:bloom+'/ad-1.jpg'},
    {...original,imageUrl:'https://adradar.digital/media/../images/loja.jpg'},
    {...original,imageUrl:'https://adradar.digital/media/loja.jpg?a=1'}];
  for(const href of ['https://img.example.com/a.jpg','http://scontent.fbcdn.net/a.jpg','https://fbcdn.net.example.com/a.jpg',
    'https://evilfbcdn.net/a.jpg','https://x.cdninstagram.com:9443/a.jpg','https://x@xx.fbcdn.net/a.jpg',
    'https://127.0.0.1/a.jpg','file:///a.jpg','data:image/jpeg;base64,abc','https://x.fbcdn.net/a.svg',
    'https://bloom10x.com/images/breakdowns/loja/ad-1.jpg','https://adradar.digital/images/loja.jpg',
    imageUrl+'&%61ccess_token=private',imageUrl+'&cookie=a',imageUrl+'&Session_ID=a',imageUrl+'#secret']){
    blocked.push({...row,imageUrl:href});
  }
  let calls=0;
  for(const r of blocked){
    assert.equal(downloadable(r),false);
    await assert.rejects(getCreative(r,{fetchImpl:async()=>{calls++}}),{status:404});
  }
  assert.equal(calls,0);
});

test('MIME, assinatura, tamanho e dimensões devem corresponder a uma imagem ou vídeo',async()=>{
  for(const [r,data,mime] of [[row,jpeg(64),'image/jpeg'],[original,webp(128),'image/webp'],
      [row,jpeg(),'image/png'],[row,Buffer.from('<html>'.repeat(40)),'image/jpeg'],
      [row,jpeg(),'application/octet-stream'],[row,mp4(),'video/mp4'],[movie,webp(),'video/mp4'],
      [movie,mp4().subarray(0,52),'video/mp4'],[movie,mp4(),'text/html']]){
    await assert.rejects(fetchFile(r,data,mime),{status:422});
  }
  await assert.rejects(fetchFile(row,jpeg(),'image/jpeg',{'Content-Length':'99999999'}),{status:413});
  await assert.rejects(fetchFile(movie,mp4(),'video/mp4',{'Content-Length':'99999999'}),{status:413});
  await assert.rejects(fetchFile(row,jpeg(),'image/jpeg',{'Content-Length':'512'}),{status:502});
  let cancelled=false;
  const chunk=Buffer.alloc(1024*1024);
  const stream=new ReadableStream({pull(c){c.enqueue(chunk)},cancel(){cancelled=true}});
  await assert.rejects(fetchFile(row,stream,'image/jpeg'),{status:413});
  assert.ok(cancelled);
});

test('Falhas da CDN e cancelamento não vazam URL assinada ou descrição interna',async()=>{
  for(const fn of [async()=>{throw Error('URL '+imageUrl)},async()=>new Response('falha',{status:403}),
    async()=>new Response(null,{status:302,headers:{Location:imageUrl}})]){
    await assert.rejects(getCreative(row,{fetchImpl:fn}),e=>e.status===502&&!e.message.includes('oh='));
  }
  for(const props of [{redirected:true},{url:'https://outro.example.com/arquivo.jpg'}]){
    const result=response(jpeg(),'image/jpeg');
    for(const [k,value] of Object.entries(props))Object.defineProperty(result,k,{value});
    await assert.rejects(getCreative(row,{fetchImpl:async()=>result}),{status:502});
  }
  let calls=0;
  await assert.rejects(getCreative(row,{signal:AbortSignal.abort(),fetchImpl:async()=>{calls++}}),{status:499});
  assert.equal(calls,0);
});

test('Tempo limite interrompe a leitura do corpo, sem entregar bytes parciais',async t=>{
  const deadline=new AbortController();
  t.mock.method(AbortSignal,'timeout',()=>deadline.signal);
  await assert.rejects(getCreative(movie,{fetchImpl:async(_url,{signal})=>{
    deadline.abort();
    assert.ok(signal.aborted);
    return response(mp4(),'video/mp4');
  }}),{status:504});
});

test('Acervo de estudo só devolve o vídeo verificado para o titular, ID e referência originais',()=>{
  const db=new (require('node:sqlite').DatabaseSync)(':memory:');
  try{
    const a=require('./creative-download.cjs').createArchive(db);
    const buf=mp4(),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
    assert.throws(()=>a.store('a',movie,buf,hash(jpeg())));
    assert.throws(()=>a.store('a',movie,jpeg(),hash(jpeg())));
    a.store('a',movie,buf,hash(buf));
    assert.deepEqual(a.read('a',movie).bytes,buf);
    assert.equal(a.read('b',movie),undefined);
    for(const change of [{creativeVerified:false},{id:'54'},{videoUrl:movie.videoUrl+'&x=y'}])assert.equal(a.read('a',{...movie,...change}),undefined);
    db.exec("UPDATE mining_study_video SET sha='invalido'");
    assert.equal(a.read('a',movie),undefined);
  }finally{db.close()}
});
