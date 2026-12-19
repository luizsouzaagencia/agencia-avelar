'use strict';
const win=process.platform==='win32';
const test=require('node:test');
const assert=require('node:assert/strict');
const os=require('node:os');
const path=require('node:path');
const fs=require('node:fs');
const {createFiles}=require('./mac-files.cjs');

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-mac-arquivos-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const home=path.join(root,'usuario'),other=path.join(root,'externo'),folder=path.join(home,'Projetos');
  for(const location of [other,folder,...['Documents','Downloads','Desktop'].map(s=>path.join(home,s))]){
    fs.mkdirSync(location,{recursive:true});
  }
  const api=createFiles({home,folder});
  return {...api,home,folder,other,run:(type,path,props)=>api.execute({type,path,...props})};
}
const blocked=fn=>assert.throws(fn,e=>e.code==='ORBITA_MAC'&&e.message.length<220&&!e.message.includes('orbita-mac-arquivos-'));

test('Mac · prévia não acessa as pastas nem mostra conteúdo e cria os nomes aprovados',t=>{
  const {run,home,describe,resolve}=fixture(t);
  const logical='Órbita/Briefing de verão.txt',text='Bom dia!\nReferência: algodão.';
  const proposal=describe({type:'write',path:logical,text});
  assert.match(proposal,/Briefing/);assert.doesNotMatch(proposal,/algodão|usuario/);
  assert.deepEqual(fs.readdirSync(path.join(home,'Documents')),[]);
  assert.match(run('write',logical,{text}),/salvo/);
  assert.equal(fs.readFileSync(resolve(logical),'utf8'),text);
  if(process.platform==='win32')require('./windows-test-acl.cjs')(resolve(logical));
  else assert.equal(fs.statSync(resolve(logical)).mode&0o777,0o600);
  blocked(()=>run('write',logical,{text:'novo'}));
  assert.equal(fs.readFileSync(resolve(logical),'utf8'),text);
  blocked(()=>run('write','Órbita/Texto.txt',{text:'a'.repeat(131073)}));
  assert.match(run('mkdir','Mesa/Campanha/Briefings'),/criada/);
  assert.match(run('mkdir','Desktop/Campanha/Briefings'),/já existe/);
  assert.equal(fs.statSync(resolve('Área de Trabalho/Campanha')).isDirectory(),true);
  assert.match(run('copy',logical,{to:'Mesa/Campanha/Briefings/Texto.txt'}),/copiado/);
  assert.match(run('move','Mesa/Campanha/Briefings/Texto.txt',{to:'Pasta/Relatório.txt'}),/movido/);
  assert.equal(fs.readFileSync(resolve('Pasta/Relatório.txt'),'utf8'),text);
  blocked(()=>resolve('Mesa/Campanha/Briefings/Texto.txt'));
  assert.equal(fs.readFileSync(resolve(logical),'utf8'),text);
});

test('Mac · copiar, mover e gravar não substituem destinos mesmo após a prévia',t=>{
  const {describe,execute,run,resolve}=fixture(t);
  const from='Downloads/Um.txt',to='Mesa/Dois.txt';
  run('write',from,{text:'conteúdo 1'});
  const batch=[{type:'move',path:from,to},{type:'copy',path:from,to},{type:'write',path:to,text:'novo'}];
  for(const action of batch)assert.ok(describe(action));
  run('write',to,{text:'conteúdo 2'});
  for(const action of batch)blocked(()=>execute(action));
  assert.equal(fs.readFileSync(resolve(from),'utf8'),'conteúdo 1');
  assert.equal(fs.readFileSync(resolve(to),'utf8'),'conteúdo 2');
  blocked(()=>run('move',from,{to:'Pasta/destino.csv'}));
  blocked(()=>run('move','Mesa',{to:'Pasta/arquivo.txt'}));
  blocked(()=>run('copy','Mesa',{to:'Pasta'}));
  const source=Buffer.from('aç '.repeat(60000));
  fs.writeFileSync(path.join(resolve('Downloads'),'arquivo.pdf'),source);
  run('copy','Downloads/arquivo.pdf',{to:'Pasta/cópia.pdf'});
  assert.deepEqual(fs.readFileSync(resolve('Pasta/cópia.pdf')),source);
});

test('Mac · caminhos, pastas de sistema, arquivos ocultos ou perigosos e links não são aceitos',t=>{
  const {describe,run,home,other,resolve}=fixture(t);
  for(const p of ['',null,'/etc/passwd','../../casa','//Mesa','Mesa/..','Downloads/../.ssh','Mesa/.secreto','Mesa//x.txt','Mesa/~','Mesa/a:b','Mesa/a\\b','Mesa/a\nb','Mesa/Fatura\u202etxt','Mesa/．oculta','Pasta/comando.command','Mesa/Nova.app','Documentos/Senhas.txt','Downloads/credentials.json','Mesa/api_key.txt','Pasta/Library']){
    blocked(()=>describe({type:'mkdir',path:p}));
  }
  blocked(()=>run('exec','Downloads'));
  blocked(()=>run('write','Mesa/executar.js',{text:'teste'}));
  blocked(()=>run('write','Mesa/arquivo.txt',{text:'a\0b'}));
  blocked(()=>run('write','Mesa/arquivo.txt'));
  blocked(()=>run('write','Pasta/conexoes.json',{text:'{}'}));
  blocked(()=>run('find','Pasta',{query:' '}));
  blocked(()=>createFiles({home}).resolve('Pasta'));
  blocked(()=>createFiles({home,folder:home}));
  blocked(()=>createFiles({home,folder:'/'}));
  blocked(()=>createFiles({home,folder:'/Applications'}));
  blocked(()=>createFiles({home,folder:path.join(home,'.ssh')}));
  const symlink=path.join(home,'Desktop','Atalho');
  fs.symlinkSync(other,symlink,win?'junction':'dir');
  const file=path.join(other,'privado.txt');
  fs.writeFileSync(file,'dado');
  (win?fs.linkSync:fs.symlinkSync)(file,path.join(home,'Desktop','Ligação.txt'));
  fs.linkSync(file,path.join(home,'Desktop','Cópia.txt'));
  fs.writeFileSync(path.join(home,'Desktop',win?'Programa.exe':'Programa.txt'),'conteúdo',{mode:0o755});
  blocked(()=>resolve('Mesa/Atalho/privado.txt'));
  blocked(()=>resolve(win?'Mesa/Programa.exe':'Mesa/Programa.txt'));
  blocked(()=>run('write','Mesa/Atalho/Novo.md',{text:'teste'}));
  blocked(()=>run('mkdir','Mesa/Atalho/Campanha'));
  blocked(()=>run('copy','Mesa/Ligação.txt',{to:'Documentos/novo.txt'}));
  blocked(()=>run('move','Mesa/Cópia.txt',{to:'Documentos/novo.txt'}));
  blocked(()=>createFiles({home,folder:symlink}).resolve('Pasta'));
  assert.deepEqual(fs.readdirSync(other),['privado.txt']);
  assert.equal(fs.readFileSync(file,'utf8'),'dado');
  assert.doesNotMatch(run('list','Mesa'),/Atalho|Programa|Ligação|Cópia/);
});

test('Mac · revalida pastas trocadas por atalhos após aprovação',t=>{
  const {describe,execute,home,other}=fixture(t);
  const p=path.join(home,'Documents','Órbita');
  fs.mkdirSync(p);
  const action={type:'write',path:'Orbita/Novo.md',text:'relato'};
  assert.ok(describe(action));
  fs.rmdirSync(p);
  fs.symlinkSync(other,p,win?'junction':'dir');
  blocked(()=>execute(action));
  assert.deepEqual(fs.readdirSync(other),[]);
});

test('Mac · busca apenas nomes e limita uma pasta grande',t=>{
  const {run,folder}=fixture(t);
  run('mkdir','Pasta/Campanha/Junho');
  run('write','Pasta/Campanha/Junho/Vídeo 01.txt',{text:'valor privado'});
  for(const n of ['.senha','Tokens.txt','Relatório.command','private_key.txt','service-account.json'])fs.writeFileSync(path.join(folder,n),'valor');
  assert.match(run('list','Pasta'),/Campanha\//);
  assert.doesNotMatch(run('list','Pasta'),/Vídeo|senha|Tokens|command|private|service/);
  const result=run('find','Pasta',{query:'video'});
  assert.match(result,/01.txt/);assert.doesNotMatch(result,/valor privado/);
  for(let i=0;i<78;i++)fs.writeFileSync(path.join(folder,'teste-'+i+'.txt'),'valor');
  const many=run('list','Pasta');
  assert.match(many,/parcial/);
  assert.ok(many.split('\n').length<=42);
});

test('Mac · guarda uma imagem da conversa com formato correspondente, exclusivamente em arquivo novo',t=>{
  const {describe,saveImage,resolve,execute}=fixture(t);
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=','base64');
  const file='Órbita/Coleção.png';
  assert.match(describe({type:'saveImage',path:file}),/Salvar/);
  assert.match(saveImage(file,bytes),/salvo/);
  assert.deepEqual(fs.readFileSync(resolve(file)),bytes);
  blocked(()=>execute({type:'saveImage',path:file}));
  blocked(()=>saveImage(file,bytes));
  blocked(()=>saveImage('Mesa/Teste.jpg',bytes));
  blocked(()=>saveImage('Mesa/Teste.txt',bytes));
  blocked(()=>saveImage('Mesa/Grande.png',Buffer.alloc(26*1024*1024+1)));
});

test('Mac · ZIP é transferido intacto e pode ser localizado no Finder, sem criar ou extrair arquivos internos',t=>{
  const {run,resolve,folder}=fixture(t);
  const archive=Buffer.from('504b0506'+'00'.repeat(18),'hex');
  fs.writeFileSync(path.join(folder,'Entrega.zip'),archive);
  run('copy','Pasta/Entrega.zip',{to:'Downloads/Entrega.zip'});
  run('move','Downloads/Entrega.zip',{to:'Mesa/Campanha.zip'});
  assert.deepEqual(fs.readFileSync(resolve('Mesa/Campanha.zip')),archive);
  assert.deepEqual(fs.readdirSync(resolve('Mesa')),['Campanha.zip']);
  blocked(()=>run('write','Mesa/Outro.zip',{text:'novo'}));
  blocked(()=>run('move','Mesa/Campanha.zip',{to:'Pasta/Entrega.txt'}));
  blocked(()=>run('extract','Mesa/Campanha.zip'));
});

if(win)test('Windows · recusa dispositivos, nomes curtos, curingas e fluxos alternativos',t=>{
  const {run}=fixture(t);
  for(const name of ['CON.txt','COM1.md','LPT².txt','A?.txt','pasta~1/a.txt','A.txt:fonte.txt'])blocked(()=>run('write','Mesa/'+name,{text:'teste'}));
});
