'use strict';
const {randomUUID}=require('node:crypto');

const types = new Set(['nota','pedido','resposta','arquivo','agenda','imagem']);
const normalize = s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const words = s=>[...new Set(normalize(s).match(/[\p{L}\p{N}]+/gu)||[])];
const stopWords = new Set(('ainda agora algo apenas anexo aquela aquele aquele assim com como crie criar da das dessa desse este essa esse esta estes essas forma fora faca fazer aqui minha meu meus para pela pelo por pode por favor qual quais quero que quem uma seu seus sua use usar vamos voce tem tambem mais mesmo outra todas sobre onde nosso pedido preciso mostre').split(' '));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function auth(owner) {
  if(typeof owner!=='string'||!owner.trim()) fail(401,'Acesse sua conta para consultar a memória.');
}
function excerpt(raw,terms,max=260) {
  const text=raw.trim().replace(/\s+/g,' ');
  if(text.length<=max) return text;
  const s=normalize(text);
  const indices=terms.map(q=>s.indexOf(q)).filter(i=>i>=0);
  const start=indices.length ? Math.max(0,Math.min(...indices)-Math.floor(max/4)) : 0;
  return (start?'…':'')+text.slice(start,start+max)+(text.length>start+max?'…':'');
}
function cleanNote(row) {
  return {kind:'nota',id:row.id,title:row.title,text:row.text,at:row.at,pinned:!!row.pinned};
}
function createBrain(db) {
  db.exec('CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,owner TEXT NOT NULL,title TEXT NOT NULL,text TEXT NOT NULL,at INTEGER NOT NULL,pinned INTEGER NOT NULL DEFAULT 0);'+
    'CREATE INDEX IF NOT EXISTS notes_owner_at ON notes(owner,pinned DESC,at DESC);'+
    'CREATE INDEX IF NOT EXISTS chats_owner ON chats(owner);');
  const notes=db.prepare('SELECT id,title,text,at,pinned FROM notes WHERE owner=? ORDER BY pinned DESC,at DESC,rowid DESC');
  const existing=db.prepare('SELECT id,title,text,at,pinned FROM notes WHERE id=? AND owner=?');
  const insert=db.prepare('INSERT INTO notes(id,owner,title,text,at,pinned) VALUES(?,?,?,?,?,?)');
  const update=db.prepare('UPDATE notes SET title=?,text=?,at=?,pinned=? WHERE id=? AND owner=?');
  const del=db.prepare('DELETE FROM notes WHERE id=? AND owner=?');
  const runs=db.prepare('SELECT r.id AS run,r.chat,r.at,r.record,c.title FROM runs r JOIN chats c ON c.id=r.chat WHERE c.owner=? ORDER BY r.at DESC,r.rowid DESC');
  // Project attachment names and text at the database boundary. Never return image bytes or unrelated context.
  const files=db.prepare("SELECT f.key AS idx,json_extract(f.value,'$.name') AS title,json_extract(f.value,'$.text') AS body FROM runs r JOIN chats c ON c.id=r.chat JOIN json_each(r.inputs,'$.files') f WHERE c.owner=? AND r.id=? ORDER BY f.key");
  const images=db.prepare('SELECT i.id FROM images i JOIN runs r ON i.run=r.id JOIN chats c ON c.id=r.chat WHERE c.owner=? AND r.id=? ORDER BY i.rowid');
  function note(owner,{id,title,text,pinned}={}) {
    auth(owner);
    if (typeof title!=='string'||!title.trim()||title.length>160) fail(400,'Informe um título de até 160 caracteres.');
    if (typeof text!=='string'||!text.trim()||text.length>12000) fail(400,'Escreva uma nota de até 12 mil caracteres.');
    if (pinned!==undefined && typeof pinned!=='boolean') fail(400,'Escolha se a nota deve ficar no topo.');
    const at=Date.now();
    if (id!==undefined && id!==null && id!=='') {
      const row=typeof id==='string'&&existing.get(id,owner);
      if (!row) fail(404,'Nota não encontrada.');
      update.run(title.trim(),text.trim(),at,Number(pinned??row.pinned),id,owner);
    } else {
      id=randomUUID();
      insert.run(id,owner,title.trim(),text.trim(),at,Number(!!pinned));
    }
    return cleanNote(existing.get(id,owner));
  }
  function remove(owner,{id}={}) {
    auth(owner);
    if(typeof id!=='string'||!del.run(id,owner).changes) fail(404,'Nota não encontrada.');
    return {id,removed:true};
  }
  function search(owner,{q='',kind='',limit=30,offset=0}={}) {
    auth(owner);
    if (typeof q!=='string'||q.length>500) fail(400,'Use até 500 caracteres na busca.');
    if (kind && !['tudo','todos','all'].includes(kind) && !types.has(kind)) fail(400,'Escolha uma categoria de busca.');
    if (!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(offset)||offset<0) fail(400,'Página de busca inválida.');
    limit=Math.min(limit,100);
    const terms=words(q),want=t=>!types.has(kind)||kind===t;
    const items=[];
    let total=0;
    function add(row) {
      const haystack=normalize([row.title,row.agent,row.text].join(' '));
      if (!terms.every(s=>haystack.includes(s))) return;
      if (total++<offset||items.length>=limit) return;
      items.push(row.kind==='nota'?row:{...row,text:excerpt(row.text,terms)});
    }
    if (want('nota')) for (const n of notes.iterate(owner)) add(cleanNote(n));
    if (kind!=='nota') for (const row of runs.iterate(owner)) {
      const {run,chat,at,title}=row,base={run,chat,at};
      const r=JSON.parse(row.record);
      // Device-scoped results must not be indexed in shared account searches.
      if(r.macBrowser)continue;
      if (want('pedido')) add({...base,title,kind:'pedido',text:r.message||''});
      if (want('arquivo') && r.files?.length) for (const f of files.all(owner,run)) {
        add({...base,kind:'arquivo',title:f.title,index:f.idx,text:f.body||''});
      }
      const tasks=r.tasks||[];
      if (want('imagem')) for (const img of images.all(owner,run)) {
        const t=tasks.find(task=>task.images?.includes(img.id));
        add({...base,kind:'imagem',title,id:img.id,agent:t?.agent||'Design',text:r.message||''});
      }
      for (const task of tasks) {
        if(task.state!=='done') continue;
        if (want('resposta')&&task.text) add({...base,kind:'resposta',agent:task.agent,title,text:task.text});
        if (want('agenda')&&Array.isArray(task.calendar?.posts)) task.calendar.posts.forEach((post,index)=>{
          const text=['Dia '+post.day,post.time,...Object.entries(post.channels).map(([name,copy])=>name+' '+copy)].join(' · ');
          add({...base,kind:'agenda',agent:task.agent,index,title:post.title,text});
        });
      }
    }
    return {total,items};
  }
  function recall(owner,message) {
    auth(owner);
    const terms=words(message).filter(q=>q.length>=3&&!stopWords.has(q));
    if (!terms.length) return [];
    const matches=[];
    for(const row of notes.iterate(owner)) {
      const title=new Set(words(row.title)),body=new Set(words(row.text));
      const hits=terms.filter(q=>title.has(q)||body.has(q));
      if (!hits.length) continue;
      const score=hits.reduce((n,q)=>n+(title.has(q)?3:1),0)+row.pinned;
      matches.push({score,id:row.id,title:row.title,text:excerpt(row.text,hits,480)});
    }
    return matches.sort((a,b)=>b.score-a.score).slice(0,3).map(({id,title,text})=>({id,title,text}));
  }
  return {note,remove,search,recall};
}
module.exports={createBrain};
