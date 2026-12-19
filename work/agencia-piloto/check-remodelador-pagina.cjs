'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const dns=require('node:dns'),https=require('node:https');
const {EventEmitter}=require('node:events');
const {Readable}=require('node:stream');
const {analyzePage}=require('./remodelador-pagina.cjs');
const base='https://oferta.exemplo.com';
const html='<!doctype html><html><head><title>Guia de caf&eacute;</title><meta name="key" content="privado">'+
  '<style> .privado{background:url(/privado)}</style><script>if(x<y){alert("privado")}</script></head><body>'+
  '<h1>Dois ingredientes no caf&#233; da manhã</h1><p>Escolha uma dupla que já está em casa e abra o passo a passo para testar novas combinações.</p>'+
  '<div hidden><p>privado</p></div><div aria-hidden="true">privado</div><span style="display:none">privado</span>'+
  '<input value="privado"><script type="application/json">{"token":"privado"}</script><p>Contato contato@exemplo.com</p>'+
  '<p>Visite https://privado.exemplo.com/?token=privado</p><p>de &euro; 24,99 por <strong>&euro;14,90</strong> ou R$ 85,90</p>'+
  '<a href="https://checkout.example.org/comprar"><span>Obter guia</span></a><button>Obter guia</button>'+
  '<p>Veja dois exemplos completos com ingredientes simples da sua região. Garantia de sete dias.</p></body></html>';

function sample(t,pages,addresses=['1.1.1.1']){
  const calls=[],sockets=[];
  t.mock.method(dns,'lookup',(host,options,callback)=>{
    assert.deepEqual(options,{all:true,family:4});
    callback(null,addresses.map(address=>({address,family:4})));
  });
  t.mock.method(https,'get',(url,options,cb)=>{
    calls.push(url.href);
    assert.equal(options.agent,false);
    assert.equal(options.rejectUnauthorized,true);
    assert.equal(options.family,4);
    assert.equal(options.autoSelectFamily,false);
    assert.deepEqual(Object.keys(options.headers).sort(),['accept','accept-encoding','user-agent']);
    const request=new EventEmitter();
    queueMicrotask(()=>options.lookup(url.hostname,{},(err,address)=>{
      if(err)return request.emit('error',err);
      sockets.push(address);
      const page=pages[calls.length-1];
      if(!page)return request.emit('error',Error('Resposta não prevista'));
      const response=Readable.from([Buffer.from(page.body??html)]);
      cb(Object.assign(response,{statusCode:page.code??200,headers:{'content-type':'text/html',...page.headers},complete:true}));
    }));
    return request;
  });
  return {calls,sockets};
}

test('Página do Remodelador · texto, preços e botões reais sem scripts, contatos, links de checkout ou cookies',async t=>{
  const {calls,sockets}=sample(t,[{code:302,headers:{location:'/promocao?utm_source=teste','set-cookie':'privado'}},{}]);
  const {evidence:e,images}=await analyzePage({url:base+'/kit?fbclid=123#x'});
  assert.equal(e.titulo,'Guia de café');
  assert.match(e.texto,/Dois ingredientes no café da manhã/);
  assert.doesNotMatch(e.texto,/privado|token|@|checkout|https?:/i);
  assert.deepEqual(e.precos,['€ 24,99','€14,90','R$ 85,90']);
  assert.deepEqual(e.chamadas,[{texto:'Obter guia',ocorrencias:2}]);
  assert.equal(e.url,base+'/promocao');
  assert.equal(e.truncado,false);assert.deepEqual(images,[]);
  assert.deepEqual(calls,[base+'/kit',base+'/promocao']);assert.deepEqual(sockets,['1.1.1.1','1.1.1.1']);
});

test('Página do Remodelador · sem rede para credenciais, serviços locais, esquemas arbitrários e cancelamento',async t=>{
  const {calls}=sample(t,[]);
  for(const url of ['file:///tmp/local','http://minha.loja/','https://127.0.0.1/','https://[::1]/','https://nome:segredo@loja.com.br/',
    base+':4444/',base+'?token=privado',base+'/checkout',base+'/logout','https://mac.local','https://127.0.0.1.nip.io']){
    await assert.rejects(analyzePage({url}),{status:422});
  }
  await assert.rejects(analyzePage({url:base,signal:AbortSignal.abort()}),{name:'AbortError'});
  assert.equal(calls.length,0);
});
test('Página do Remodelador · valida todos os IPv4 na resolução do socket',async t=>{
  const {sockets}=sample(t,[{}],['1.1.1.1','169.254.169.254']);
  await assert.rejects(analyzePage({url:base}),{status:422});
  assert.equal(sockets.length,0);
});
test('Página do Remodelador · não segue redirecionamento para host local',async t=>{
  const {calls}=sample(t,[{code:301,headers:{location:'https://192.168.0.1/privado'}}]);
  await assert.rejects(analyzePage({url:base}),{status:422});
  assert.equal(calls.length,1);
});
test('Página do Remodelador · não inventa conteúdo quando o servidor exige login, JS ou entrega dados excessivos',async t=>{
  sample(t,[{code:401},{body:'<body><script>abra()</script></body>'},{headers:{'content-type':'video/mp4'}},
    {body:'<html><head><title>Access denied</title></head><body>'+html+'</body></html>'},{body:'x'.repeat(2097153)}]);
  for(const status of [502,422,502,422,413])await assert.rejects(analyzePage({url:base}),{status});
});
test('Página do Remodelador · os limites preservam o início, os preços e o fechamento',async t=>{
  sample(t,[{body:html.replace('<h1>','<h1>Começo ').replace('Visite',('<div>Bônus de receitas</div>'.repeat(1000))+'Visite')}]);
  const {evidence}=await analyzePage({url:base});
  assert.equal(evidence.truncado,true);assert.ok(evidence.texto.length<=12000);
  assert.match(evidence.texto,/Começo/);assert.match(evidence.texto,/Garantia de sete dias/);
  assert.ok(evidence.precos.includes('€14,90'));
});
