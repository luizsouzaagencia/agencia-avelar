'use strict';
const {DatabaseSync}=require('node:sqlite');
const {createBrain}=require('./cerebro.cjs');
const assert=require('node:assert/strict');
const test=require('node:test');

function setup(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE chats(id TEXT PRIMARY KEY,owner TEXT,title TEXT,thread TEXT,at INTEGER);'+
    'CREATE TABLE runs(id TEXT PRIMARY KEY,chat TEXT,at INTEGER,record TEXT,inputs TEXT);'+
    'CREATE TABLE images(id TEXT PRIMARY KEY,run TEXT,src TEXT);');
  for (const owner of ['a','b']) {
    const chat='chat-'+owner,run='run-'+owner,img='img-'+owner;
    const r={message:'Faça uma peça de verão para o estúdio '+owner,files:['camisa.jpg','roteiro.txt'],tasks:[
      {agent:'Mestre',text:'',state:'done'},
      {agent:'Design',text:'Criação de campanha',state:'done',images:[img]},
      {agent:'Social Media',text:'Calendário',state:'done',calendar:{posts:[{day:2,time:'19:00',title:'Café da manhã',channels:{instagram:'Veja a coleção de linho',facebook:'Detalhes incríveis'}}]}},
      {agent:'Copy',text:'Texto incompleto',state:'failed'}
    ]};
    const inputs={context:{secret:'confidencial'},files:[
      {name:'camisa.jpg',type:'image',src:'data:image/png;base64,segredo'},
      {name:'roteiro.txt',type:'text',text:'Começo. '+'Linha '.repeat(120)+'Último parágrafo.'}
    ]};
    db.prepare('INSERT INTO chats VALUES(?,?,?,?,?)').run(chat,owner,'Editorial de moda','privado',100);
    db.prepare('INSERT INTO runs VALUES(?,?,?,?,?)').run(run,chat,100,JSON.stringify(r),JSON.stringify(inputs));
    db.prepare('INSERT INTO images VALUES(?,?,?)').run(img,run,'data:image/png;base64,segredo');
  }
  return {db,brain:createBrain(db)};
}
test('busca em pedidos, respostas completas, documentos, agenda, imagens e notas',t=>{
  const {brain}=setup(t);
  brain.note('a',{title:'Coleção',text:'Reunião sobre tecidos.'});
  const {total,items}=brain.search('a');
  assert.equal(total,8);
  assert.deepEqual([...new Set(items.map(r=>r.kind))].sort(),['agenda','arquivo','imagem','nota','pedido','resposta']);
  const data=JSON.stringify(items);
  assert(!/img-b|chat-b|run-b|privado|segredo|confidencial|incompleto/.test(data));
  const [image]=brain.search('a',{q:'verao',kind:'imagem'}).items;
  assert.equal(image.id,'img-a');
  assert.equal(image.run,'run-a');
  assert.equal(brain.search('a',{q:'criacao design'}).items[0].agent,'Design');
  assert.equal(brain.search('a',{q:'peça ESTUDIO',kind:'pedido'}).items[0].chat,'chat-a');
  assert.equal(brain.search('a',{q:'colecao reuniao',kind:'nota'}).total,1);
  const [post]=brain.search('a',{q:'Cafe facebook incriveis'}).items;
  assert.equal(post.kind,'agenda');assert.equal(post.index,0);
  const [file]=brain.search('a',{q:'ultimo paragrafo'}).items;
  assert.equal(file.kind,'arquivo');assert.equal(file.index,1);
  assert(file.text.length<=262);assert(file.text.endsWith('Último parágrafo.'));
  assert.equal(brain.search('a',{q:'camisa'}).items[0].index,0);
});
test('paginação estável e ordenação determinada',t=>{
  const {brain}=setup(t);
  for(let i=1;i<=6;i++) brain.note('a',{title:'Nota '+i,text:'Paleta',pinned:i===2});
  const all=brain.search('a');
  assert.equal(all.items[0].title,'Nota 2');
  const part=brain.search('a',{limit:3,offset:4});
  assert.equal(part.total,all.total);
  assert.deepEqual(part.items,all.items.slice(4,7));
  assert.deepEqual(brain.search('a',{offset:all.total}).items,[]);
});
test('notas persistem por conta e só permitem consultar, editar ou apagar a própria nota',t=>{
  const {brain,db}=setup(t);
  const note=brain.note('a',{title:'Tom',text:'Versão inicial',pinned:true});
  const other=createBrain(db);
  assert.equal(other.search('b',{kind:'nota'}).total,0);
  assert.throws(()=>other.note('b',{id:note.id,title:'No',text:'Outro'}),{status:404});
  assert.throws(()=>other.remove('b',{id:note.id}),{status:404});
  const text='Azul '.repeat(300).trim();
  const saved=other.note('a',{id:note.id,title:'Versão revisada',text});
  assert.equal(saved.pinned,true);
  assert.equal(brain.search('a',{kind:'nota'}).items[0].text,text);
  assert.deepEqual(brain.remove('a',note),{id:note.id,removed:true});
  assert.equal(other.search('a',{kind:'nota'}).total,0);
});
test('lembrança limitada às decisões relevantes da própria conta',t=>{
  const {brain}=setup(t);
  brain.note('b',{title:'Paleta da marca',text:'proibido'});
  brain.note('a',{title:'Aniversário',text:'Outra decisão',pinned:true});
  for(let i=0;i<6;i++)brain.note('a',{title:'Versão '+i,text:'Paleta '+('referência '.repeat(150))});
  brain.note('a',{title:'Paleta da marca',text:'Areia e marinho'});
  assert.deepEqual(brain.recall('a','Oi, tudo bem?'),[]);
  const matches=brain.recall('a','Qual é a paleta da marca?');
  assert.equal(matches.length,3);assert.equal(matches[0].text,'Areia e marinho');
  assert(!JSON.stringify(matches).includes('proibido'));assert(!JSON.stringify(matches).includes('Aniversário'));
  assert(matches.every(n=>n.text.length<=482));
});
test('campos e limites inválidos são recusados',t=>{
  const {brain}=setup(t);
  assert.throws(()=>brain.search(''),{status:401});
  assert.throws(()=>brain.search('a',{kind:'outros'}),{status:400});
  assert.throws(()=>brain.search('a',{limit:0}),{status:400});
  assert.throws(()=>brain.search('a',{offset:-1}),{status:400});
  assert.throws(()=>brain.note('a',{title:' ',text:'x'}),{status:400});
  assert.throws(()=>brain.note('a',{title:'x',text:'x'.repeat(12001)}),{status:400});
});
