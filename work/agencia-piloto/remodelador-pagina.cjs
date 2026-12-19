'use strict';

// Somente o endereço da ficha do Minerador. Não há perfil de navegador,
// credenciais, carregamento de recursos, execução de JS ou clique em links.
const dns=require('node:dns');
const https=require('node:https');
const net=require('node:net');
const {safeUrl}=require('./minerador.cjs');
const maxBytes=2*1024*1024;
const blocked=new net.BlockList();
for(const range of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
  '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
  const [base,bits]=range.split('/');
  blocked.addSubnet(base,Number(bits),'ipv4');
}
const error=(status,message)=>Object.assign(new Error(message),{status});
const unsafe=()=>error(422,'Use uma página pública de vendas com endereço HTTPS válido no Minerador.');
const unavailable=()=>error(502,'A página da oferta não respondeu. Confira o link da ficha no Minerador.');
const large=()=>error(413,'O HTML da página de vendas excede 2 MB.');
const sensitive=/\b(?:password|senha|secret|bearer|authorization|(?:access|refresh|id)?[_ -]?token|session(?:id)?|api[_ -]?key|cookie|chave privada)\b|\b(?:sk|ghp|github_pat|xoxb|shpat)[_-]|[\w+=-]{48,}/i;

function target(raw){
  const clean=safeUrl(raw);
  if(!clean||clean.length>1024)throw unsafe();
  const url=new URL(clean);
  let path;
  try{path=decodeURIComponent(url.pathname)}catch{throw unsafe()}
  if(url.port||/%(?:25|40|2f|5c)/i.test(url.pathname)||sensitive.test(path)||
     /\/(?:login|logout|sign[-_]?in|sign[-_]?out|checkout|admin|account|cart|oauth|wp-admin|api)(?:\/|$)/i.test(path))throw unsafe();
  for(const [key,value] of url.searchParams){
    if(!/^(?:p|id|item|product_id|variant|sku|page_id)$/i.test(key)||!/^[\w-]{1,36}$/.test(value))throw unsafe();
  }
  return url;
}

// A própria resolução do socket escolhe um IPv4 público. Não há segunda
// resolução entre validação e conexão, nem reaproveitamento entre destinos.
function lookup(host,options,callback){
  dns.lookup(host,{all:true,family:4},(err,rows)=>{
    if(err||!rows?.length)return callback(unavailable());
    if(rows.some(row=>!net.isIPv4(row.address)||blocked.check(row.address,'ipv4')))return callback(unsafe());
    callback(null,rows[0].address,4);
  });
}
function read(url,signal){
  return new Promise((resolve,reject)=>{
    const req=https.get(url,{
      lookup,agent:false,family:4,signal,autoSelectFamily:false,rejectUnauthorized:true,
      headers:{accept:'text/html,application/xhtml+xml','accept-encoding':'identity','user-agent':'Orbita/1.0 (leitura de pagina publica)'}
    },res=>{
      const code=res.statusCode,headers=res.headers;
      if([301,302,303,307,308].includes(code)&&headers.location){
        res.destroy();return resolve({redirect:headers.location});
      }
      const type=headers['content-type']||'';
      if(code!==200||!/^\s*(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(type)||
         !/^(?:identity)?$/i.test(headers['content-encoding']||'')){
        res.destroy();return reject(unavailable());
      }
      if(Number(headers['content-length'])>maxBytes){res.destroy();return reject(large())}
      let length=0;
      const chunks=[];
      res.on('error',()=>reject(unavailable()));
      res.on('data',chunk=>{
        length+=chunk.length;
        if(length>maxBytes){reject(large());res.destroy();return}
        chunks.push(chunk);
      });
      res.on('end',()=>{
        if(!res.complete)return reject(unavailable());
        const charset=/charset\s*=\s*["']?(iso-8859-1|windows-1252)/i.test(type)?'windows-1252':'utf-8';
        resolve({html:new TextDecoder(charset).decode(Buffer.concat(chunks))});
      });
    });
    req.on('error',e=>reject(e.status?e:unavailable()));
  });
}
const entities={amp:'&',quot:'"',apos:"'",gt:'>',lt:'<',nbsp:' ',euro:'€',pound:'£',dollar:'$',ndash:'–',mdash:'—',hellip:'…',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
for(const [key,letter] of Object.entries({aacute:'á',eacute:'é',iacute:'í',oacute:'ó',uacute:'ú',atilde:'ã',otilde:'õ',ntilde:'ñ',acirc:'â',ecirc:'ê',ocirc:'ô',ccedil:'ç',agrave:'à',uuml:'ü'})){
  entities[key]=letter;entities[key[0].toUpperCase()+key.slice(1)]=letter.toUpperCase();
}
function clean(text){
  return text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,14});/gi,(match,k)=>{
    if(k[0]!=='#')return Object.hasOwn(entities,k)?entities[k]:' ';
    const code=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
    return code>0&&code<=0x10ffff?String.fromCodePoint(code):' ';
  }).replace(/(?:https?:\/\/|www\.|data:)\S+|[^\s@]{1,96}@[^\s@]{1,192}|\+?\d(?:[ ()-]*\d){9,15}/gi,' ')
    .replace(/[<>\p{Cc}\p{Cf}\s]+/gu,' ').trim();
}
const price=/(?:R\$|US\$|BRL|EUR|USD|[$€£])\s*\d[\d.,]{0,14}|\b\d[\d.,]{0,14}\s*(?:€|£|reais\b|euros?\b|USD\b|BRL\b|EUR\b)/gi;
function extract(html,url){
  // Read text nodes only. Omit hidden fields, scripts and unrelated markup,
  // including links to payment processors. Retain the label of each CTA.
  const lines=[],buttons=new Map(),stack=[];
  let title='',line='',skipped=0,action=false;
  function flush(){
    const value=clean(line);line='';
    if(!value||sensitive.test(value))return;
    lines.push(value);
    if(action&&value.length<=110)buttons.set(value,(buttons.get(value)||0)+1);
  }
  const voids=/^(?:meta|img|input|br|hr|link|source|area|base|embed|param|track|wbr|col)$/;
  const blocks=/^(?:a|button|br|header|footer|h[1-6]|section|div|p|li|td|tr|article|figure|hr|summary|blockquote)$/;
  const tokens=/<!--[\s\S]*?(?:-->|$)|<\/?[a-z!][^<>]*>|[^<]+/gi;
  for(const match of html.matchAll(tokens)){
    const part=match[0];
    if(part[0]!=='<'){
      if(!skipped)line+=part;
      else if(!title&&stack.at(-1)?.tag==='title'&&stack.at(-2)?.tag==='head')title=clean(part).slice(0,180);
      continue;
    }
    if(part[1]==='!')continue;
    const tag=part.match(/^<\/?([a-z0-9:-]+)/i)?.[1]?.toLowerCase();
    if(!tag)continue;
    const end=part[1]==='/';
    if(skipped&&/^(?:script|style|textarea|title)$/.test(stack.at(-1)?.tag)&&!(end&&stack.at(-1).tag===tag))continue;
    if(blocks.test(tag))flush();
    if(end){
      let i=stack.length-1;
      while(i>=0&&stack[i].tag!==tag)i--;
      if(i>=0)while(stack.length>i){
        const prev=stack.pop();
        if(prev.skip)skipped--;
        if(prev.action)action=false;
      }
    }else if(!voids.test(tag)&&!part.endsWith('/>')){
      const skip=/^(?:head|title|noscript|script|style|svg|template|iframe|textarea|canvas|object|select)$/.test(tag)||
        /\shidden(?:[\s=>])|\saria-hidden\s*=\s*["']?true\b|\sstyle\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(part);
      if(skip)skipped++;
      const button=!skipped&&(tag==='a'||tag==='button');
      if(button)action=true;
      if(stack.length>=200)throw unavailable();
      stack.push({tag,skip,action:button});
    }
  }
  flush();
  const full=lines.join('\n');
  if(full.length<120||(full.match(/[\p{L}]+/gu)?.length||0)<15||/just a moment|access denied|verifique se voc[eê] [eé] humano|verify you are human|p[aá]gina n[aã]o encontrada|404 not found/i.test(title+' '+full.slice(0,240))){
    throw error(422,'A página não forneceu texto público suficiente para a análise. Verifique se exige login ou carregamento por JavaScript.');
  }
  const truncated=full.length>12000;
  const texto=truncated?full.slice(0,7000)+'\n[…]\n'+full.slice(-4900):full;
  return {images:[],evidence:{
    url:url.href,titulo:sensitive.test(title)?'':title,texto,
    chamadas:[...buttons].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([texto,ocorrencias])=>({texto,ocorrencias})),
    precos:[...new Set(full.match(price)||[])].slice(0,20),truncado:truncated,
    lidaEm:new Date().toISOString(),modo:'Texto do HTML público em ordem de documento. Não houve clique, leitura das imagens ou confirmação no checkout.'
  }};
}
async function analyzePage({url,signal}){
  const deadline=AbortSignal.timeout(16000);
  const stop=signal?AbortSignal.any([deadline,signal]):deadline;
  const seen=new Set();
  try{
    let current=target(url);
    for(let i=0;i<=4;i++){
      stop.throwIfAborted();
      if(seen.has(current.href))break;
      seen.add(current.href);
      const result=await read(current,stop);
      if(!result.redirect)return extract(result.html,current);
      current=target(new URL(result.redirect,current).href);
    }
    throw unavailable();
  }catch(e){
    signal?.throwIfAborted();
    if(deadline.aborted)throw error(504,'A página demorou para responder. Tente novamente.');
    throw e.status?e:unavailable();
  }
}
module.exports={analyzePage};
