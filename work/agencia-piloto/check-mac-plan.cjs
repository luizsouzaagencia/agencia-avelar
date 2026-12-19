'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {detect,prompt,parse}=require('./mac-plan.cjs');
const rejected=s=>assert.throws(()=>parse(s),e=>e.code==='ORBITA_MAC'&&!/PRIVATE|segredo|senha/.test(e.message));
const encode=(...actions)=>JSON.stringify({actions});
test('Mac · reconhece pedidos explícitos de arquivos, apps, tela e diagnóstico em português',()=>{
  for(const s of [
    '/mac crie uma pasta para a campanha', 'Mac, abra o Safari', 'Mestre, pode abrir o Notas?',
    'Abra o VS Code', 'Inicie o aplicativo Pré-Visualização', 'Abra o site https://www.shopify.com',
    'No meu Mac, mostre o espaço livre e a bateria','Qual é a versão do meu Mac?','Quanto espaço tenho no meu Mac?',
    'Quero que você crie uma pasta na Mesa e abra no Finder','Cria pra mim um arquivo na pasta selecionada',
    'Liste os arquivos em Downloads','Salve a última foto como campanha.png','Coloque o último banner na área de trabalho',
    'Salve a resposta em um arquivo .txt', 'Renomeie o arquivo Documentos/oferta.md para Documentos/comercial.md',
    'Deixe meu Mac acordado por 20 minutos', 'Não deixe a tela apagar por 5 horas', 'Cancele o temporizador de tela ligada',
    'Rode o comando sw_vers','Passe o banner para a pasta que selecionei','Encerre o temporizador de tela do Órbita.'
  ])assert.equal(detect(s),true,s);
});
test('Mac · não toma para si perguntas, negações ou a criação da agência',()=>{
  for(const s of [
    '',null,'Olá!','/mac','Consegue implementar isso no meu MacBook?',
    'Quanto custa a bateria do Mac?','Como faço para criar uma pasta no Mac?', 'Me explica como abrir Notas.',
    'O que acontece se eu abrir o Safari?', 'Não crie uma pasta','Não mantenha a tela ligada','Não abra o Safari','Não deixe a tela apagar, mas não faça isso agora.',
    '/mac não execute nada','Mac, não mexa nos documentos', 'Mestre, pode me ensinar a criar uma pasta?',
    'Quero saber se você consegue abrir o Finder', 'Crie uma imagem de uma pasta na mesa',
    'Escreva uma legenda para esse banner do Instagram','Faça três posts todos os dias para Instagram e Facebook',
    'Crie um banner para a nova coleção de capas de MacBook', 'Quanto entrou hoje de pedidos pagos?',
    'Mostre o estoque do SKU 37','Monte a marca', 'Crie uma página de vendas para uma loja de baterias',
    'Salve no Cérebro a estratégia dessa marca', 'Busque na biblioteca de anúncios produtos novos',
    'Abra uma loja virtual', 'Crie uma pasta de amendoim', 'Faça um roteiro UGC de 15 segundos para o blazer',
    'Qual comando eu uso para abrir o Finder?', 'Desenvolva um aplicativo para Mac'
  ])assert.equal(detect(s),false,String(s));
});
test('Mac · o planejador recebe somente as referências necessárias, nunca a entrega a ser salva',()=>{
  const p=prompt('Salve a última resposta',{hasFolder:true,previous:['Criar Mesa/Produto',{text:'PRIVATE'}],
    hasImage:true,previousText:'texto PRIVATE',token:'PRIVATE',path:'/Users/PRIVATE'});
  assert.doesNotMatch(p,/PRIVATE/);
  for(const s of ['saveImage','saveText','Pasta (escolhida','Mesa/Produto','Salve a última resposta','apenas'])assert.ok(p.includes(s),s);
  assert.doesNotMatch(prompt('Abra o Finder'),/saveImage|saveText|Pasta \(escolhida/);
  assert.match(p,/use sempre Pasta como raiz padrão/);
  const photo=prompt('Salve o anexo',{attachmentType:'image',previousText:true});
  assert.match(photo,/imagem anexada/);assert.doesNotMatch(photo,/saveText/);
  assert.match(photo,/use sempre Órbita como raiz padrão/);
  const text=prompt('Salve o anexo',{attachmentType:'text',hasImage:true});
  assert.match(text,/texto anexado/);assert.doesNotMatch(text,/saveImage/);
});
test('Mac · aceita só os formatos previstos, sem executar um plano ao analisá-lo',()=>{
  const a=[{type:'mkdir',path:'Mesa/Verão'},{type:'write',path:'Mesa/Verão/Calendário.txt',text:'Dia 1\nPraia'},
    {type:'list',path:'Mesa'},{type:'find',path:'Downloads',query:'Férias'},
    {type:'copy',path:'Pasta/figura.jpg',to:'Documentos/figura.jpg'},
    {type:'move',path:'Órbita/briefing.md',to:'Pasta/briefing.md'},
    {type:'saveText',path:'Órbita/post.csv'},{type:'saveImage',path:'Mesa/post.webp'}];
  assert.deepEqual(parse(encode(...a)),a);
  const b=[{type:'reveal',path:'Pasta'},{type:'app',name:'Finder'},
    {type:'system',info:'battery'},{type:'web',url:'https://www.shopify.com/br'},
    {type:'awake',minutes:300},{type:'sleepDefault'}];
  assert.deepEqual(parse('```json\n'+encode(...b)+'\n```'),b);
  assert.equal(parse(encode({type:'app',name:'Chrome'}))[0].name,'Google Chrome');
  assert.equal(parse('{"question":"Qual é o nome da pasta?"}'),'Qual é o nome da pasta?');
});
test('Mac · rejeita a proposta inteira em caso de ação inválida ou campo extra',()=>{
  const good={type:'list',path:'Mesa'};
  for(const s of [
    null, 'null','[]','{}','texto','segredo','{"actions":[]}','{"actions":[{"type":"list","path":"Mesa"}],"approved":true}',
    '{"actions":[],"question":"Escolha?"}','{"question":""}','{"question":"Feito","__proto__":{}}',
    '{"actions":[{"type":"__proto__"}]}', '{"actions":[{"type":"constructor"}]}',encode(...Array(9).fill(good))
  ])rejected(s);
  for(const invalid of [
    null,'app',{},[],{type:'shell',command:'PRIVATE'},{type:'list',path:'Mesa',extra:true},{type:'list'},
    {type:'write',path:'Mesa/foto.txt',text:'a'.repeat(131073)},
    {type:'write',path:'Mesa/texto.txt',text:[]},{type:'write',path:'Mesa/teste.command',text:'foo'},
    {type:'mkdir',path:'Documentos'},{type:'move',path:'Pasta/abc.txt'},
    {type:'app',name:'foo'},{type:'app',name:'Safari; run'},{type:'app',name:['Finder']},
    {type:'saveImage',path:'Mesa/modelo.svg'},{type:'saveText',path:'Mesa/teste.command'},
    {type:'system',info:'sensitive'},{type:'awake',minutes:301},{type:'awake',minutes:0},
    {type:'awake',minutes:'30'},{type:'sleepDefault',pid:42},{type:'find',path:'Pasta',query:''},
    ...['https://user:PRIVATE@example.com','http://example.com','https://127.0.0.1','javascript:void(0)','https://example.com?token=PRIVATE'].map(url=>({type:'web',url})),
    ...['/etc/passwd','~','Mesa/..','Mesa/a//b','Pasta/.abc','Mesa/a/../b','Mesa/a\\b','Órbita/a\0b','Downloads/\u202e'].map(path=>({type:'list',path}))
  ])rejected(encode(good,invalid));
});
