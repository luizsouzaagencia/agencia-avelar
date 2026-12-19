'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {regenerate}=require('./renovacao.cjs');
const {calendar}=require('./mestre.cjs');
const model='gpt-6.3-astra',effort='ultra';
const posts=mark=>Array.from({length:21},(_,i)=>({title:'Tema de linho '+i,instagram:mark+' foto '+i,facebook:'Apenas para Facebook '+i}));
const grade=calendar({posts:posts('Original')},{days:7,perDay:3,channels:['instagram','facebook']});
grade.posts[0].time='09:15';
const setup=reply=>{
  const captures=[];
  const renew=regenerate({getRun:()=>({model,effort,message:'Dado privado'}),bridgeFor:()=>({async run(options){
    captures.push(options);
    return {model,effort,text:JSON.stringify({posts:reply})};
  }})});
  const invoke=()=>renew({owner:'conta',run:'teste',cycle:1,calendar:grade,channels:['instagram'],previousPosts:grade.posts,signal:new AbortController().signal});
  return {invoke,captures};
};
test('Novas legendas são escritas em contexto isolado pelo modelo aprovado e respeitam horários editados',async()=>{
  const {invoke,captures}=setup(posts('Outra'));
  const next=await invoke();
  assert.equal(next.length,21);
  assert.equal(next[0].time,'09:15');
  assert.deepEqual(Object.keys(next[0].channels),['instagram']);
  const [args]=captures;
  assert.equal(args.model,model);assert.equal(args.effort,effort);
  assert(!args.threadId&&!args.search&&!args.generateImage);
  assert.doesNotMatch(args.prompt,/Apenas para Facebook|Dado privado/);
});
test('Uma renovação não pode incluir link, contato, desconto ou conteúdo repetido',async()=>{
  for(const text of ['https://exemplo.com','compre em site.com.br','contato @teste','Cupom de lançamento','50% de desconto','ORİGINAL Foto 0!','Outra foto 2']){
    const batch=posts('Outra');batch[0].instagram=text;
    await assert.rejects(setup(batch).invoke());
  }
});

test('A renovação bloqueia telefone, link curto, preço ou data inventada antes da publicação automática',async()=>{
  for(const text of ['Chame (81) 99887-6543','Novidade em li\u200bnha.shop','Fale em wa.me/123','Só 68 reais','Em até 3x sem juros',
    'Dia 22 de dezembro','Oferta relâmpago','PROMOÇÃO','Somente em 02/12/2026','Temos em estoque','Escreva para @órbita']){
    const batch=posts('Outra');batch[0].instagram=text;
    await assert.rejects(setup(batch).invoke(),/rotina aprovada/,text);
  }
  const ok=posts('Outra');
  ok[0].instagram='Manga 3/4 e modelagem ampla para compor seu look.';
  assert.equal((await setup(ok).invoke())[0].channels.instagram,ok[0].instagram);
});
