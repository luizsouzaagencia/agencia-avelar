'use strict';
// One idle (empty) local session. Claims are atomic and no process sees two turns.
const {spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'voz-dialogo');
let slot,unavailableUntil=0;
function open(){
  if(process.platform!=='darwin'||Date.now()<unavailableUntil)return null;
  try{
    const st=fs.lstatSync(file);
    if(!st.isFile()||st.mode&0o022||![process.getuid(),0].includes(st.uid))return null;
  }catch{return null}
  const child=spawn(file,[],{stdio:['pipe','pipe','ignore'],env:{LANG:'pt_BR.UTF-8'}});
  const item={child,data:''};
  function clear(){
    if(slot===item)slot=null;
    clearTimeout(item.timer);
  }
  item.timer=setTimeout(()=>{clear();child.kill()},65000);item.timer.unref();
  child.stdin.on('error',()=>{});
  item.result=new Promise(resolve=>{
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',v=>{item.data+=v;if(item.data.length>4096)child.kill();else if(item.data.endsWith('\n'))resolve(item.data.trim())});
    child.on('error',()=>{clear();unavailableUntil=Date.now()+60000;resolve('')});
    child.on('close',code=>{
      clear();
      if(code===2)unavailableUntil=Date.now()+60000;
      resolve(code===0?item.data.trim():'');
    });
  });
  return item;
}
function prepare(){slot??=open()}
async function answer(input,signal){
  signal.throwIfAborted();
  const item=slot||open();slot=null;
  if(!item)return '';
  clearTimeout(item.timer);
  const stop=()=>item.child.kill();
  const timer=setTimeout(stop,2300);
  signal.addEventListener('abort',stop,{once:true});
  try{
    item.child.stdin.end(JSON.stringify(input)+'\n');
    const value=await item.result;
    signal.throwIfAborted();
    if(!value||value.length>440||/https?:|[<>{}]|\b(?:enviei|publiquei|executei|agendei|acessei|pesquisei|desculpe|não posso|não consigo)\b/i.test(value))return '';
    return guard(input.agent,value);
  }finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
}
// Use only the bounded same-question group supplied by the meeting. Keep no
// global transcript and never infer speakers from a user's words or line breaks.
function previousReplies(replies,agents){
  if(!Array.isArray(replies))return [];
  const valid=new Map();
  for(const r of replies.slice(0,agents.length)){
    if(!agents.includes(r?.agent)||typeof r.text!=='string')continue;
    const text=r.text.slice(0,900).replace(/\s+/g,' ').trim();
    if(text)valid.set(r.agent,{agent:r.agent,text});
  }
  return [...valid.values()];
}
function normalized(s){
  return s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
function repeated(a,b){
  const x=normalized(a),y=normalized(b);
  if(x===y)return true;
  const tokens=s=>new Set(s.split(' ').filter(w=>w.length>1&&!/^(?:uma?|os|as|de|do|da|no|na|eu|sim|sugiro|acho|que|concordo|tambem|para|com|muito|bom|vamos)$/.test(w)));
  const l=tokens(x),r=tokens(y);
  if(Math.min(l.size,r.size)<3)return false;
  // Preserve negation, different quantities and short, different proposals.
  if(x.match(/\b(?:nao|sem|\d+)\b/g)?.join()!==y.match(/\b(?:nao|sem|\d+)\b/g)?.join())return false;
  return [...l].filter(w=>r.has(w)).length>=.85*Math.max(l.size,r.size);
}
function fresh(text,replies){
  if(!replies.length||!text)return text;
  const sentences=s=>s.split(/(?<=[.!?])\s+|[\r\n]+/).filter(Boolean);
  const seen=replies.flatMap(r=>[r.text,...sentences(r.text)]);
  if(seen.some(s=>repeated(s,text)))return '';
  return sentences(text).filter(line=>!seen.some(s=>repeated(s,line))).join(' ').trim();
}
module.exports={prepare,answer,previousReplies,fresh};

function identityQuestion(s){
  return /^(?:oi |ola |mas |entao |e |afinal |me diga |me diz |agora |design |designer |mestre |dev )*(?:(?:quem (?:e voce|ta falando|esta falando)|com quem (?:eu )?(?:to|estou) falando|qual (?:e )?(?:o )?seu nome)|(?:voce |tu |voces )?(?:nao )?(?:e|sao|faz parte|fazem parte|trabalha|participa|pertence) (?:mesmo )?(?:do|da|no|na|ao|a) (?:equipe d[ao] |time d[ao] |agencia )?(?:orbita|orbita estudio|orbita studio))(?: mesmo| ne| aqui| ou nao| afinal| heim| hein)*$/.test(s);
}
function introduction(agent){
 const label=agent==='Pesquisa de produto'?'Minerador':agent==='Desenvolvimento'?'Dev, de Desenvolvimento':agent;
 return 'Aqui é '+label+', da equipe do Órbita. '+(agent==='Design'?'Cuido das imagens, dos mockups e da identidade visual.':'Como posso ajudar?');
}
function guard(agent,text){
 const s=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(/\b(?:nao (?:sou|somos|faco parte|fazemos parte|trabalho|pertenco|participo|estou (?:ligad[oa]|vinculad[oa]))[^.!?]{0,65}orbita|(?:sou|como) (?:um |uma )?(?:modelo de linguagem|assistente da apple|siri)|nao (?:tenho acesso|consigo (?:falar|acessar))[^.!?]{0,50}(?:agente|equipe|time))\b/.test(s))return introduction(agent);
 return text;
}
Object.assign(module.exports,{identityQuestion,introduction,guard});
