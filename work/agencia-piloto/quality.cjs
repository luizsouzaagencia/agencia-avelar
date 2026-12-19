'use strict';

// Pure checks of the current brief. No model, tools, state or quoted model
// output in the issues: only fixed feedback and observed numbers.
const editorial=new Set(['Copy','Marca','Social Media','Vídeo UGC']);
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const words=s=>fold(s).replace(/[^a-z0-9]+/g,' ').trim();
const digits='zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove vinte'.split(' ');
const numbers={...Object.fromEntries(digits.map((s,i)=>[s,i])),uma:1,duas:2,catorze:14,trinta:30,quarenta:40,cinquenta:50,sessenta:60,setenta:70,oitenta:80,noventa:90,cem:100};
const numeric=s=>s.replace(/\b[a-z]+\b/g,x=>Object.hasOwn(numbers,x)?numbers[x]:x)
  .replace(/\b([2-9]0) e ([1-9])\b/g,(_,a,b)=>Number(a)+Number(b));
const name={legenda:'legenda',titulo:'título',slogan:'slogan'};
const graphemes=new Intl.Segmenter('pt-BR',{granularity:'grapheme'});

function promiseOnly(text){
  if(text.length>240||/[?:\n]/.test(text))return false;
  const s=fold(text).replace(/^(?:claro|certo|sim|ok|perfeito|entendi|combinado)\b[\s,.!–—-]*/,'').replace(/[.!…]+$/,'');
  if(/^(?:aguarde(?: um instante)?|estou (?:preparando|pesquisando|verificando)|vou (?:verificar|pesquisar|preparar|fazer))$/.test(s))return true;
  return !/[.!;]/.test(s)&&/^(?:ja )?(?:vou|irei|estou)\s+(?:agora )?(?:criar|preparar|escrever|gerar|montar|pesquisar|fazer|analisar|revisar|buscar|elaborar|redigir|enviar|criando|preparando|pesquisando|gerando|analisando|escrevendo|montando)\b/.test(s)&&
    /\b(?:agora|para voce|pra voce|isso|as? (?:suas? )?(?:legendas?|copys?|pecas?|pesquisas?|analises?|respostas?|campanhas?|imagens?|artes?)|legendas?|titulos?|slogans?|roteiros?|textos?|posts?|anuncios?|opcoes|variacoes|versoes|sugestoes|ideias|resultados?|pedido|imagens?|banner|material|solicitad[ao]s?)\b/.test(s);
}
function request(s,followup){
  const counts=[...s.matchAll(/\b(\d{1,3}) (?:(?:nov[ao]s?|outr[ao]s?|diferentes?|curt[ao]s?|boas?|bons?|opcoes de|versoes de|variacoes de|ideias de|sugestoes de) ){0,3}(legenda|titulo|slogan)s?\b/g)];
  const kinds=new Set([...s.matchAll(/\b(legenda|titulo|slogan)s?\b/g)].map(m=>m[1]));
  // A campaign with several kinds of deliverables cannot be evaluated as a single list.
  if(kinds.size>1||counts.length>1||/\b(?:por dia|por semana|por produto|por canal|por rede|(?:para|pra) cada (?!legenda|titulo|slogan)|entre \d+ e \d+ (?:legendas|titulos|slogans))\b/.test(s))return null;
  let n=Number(counts[0]?.[1]),mode='exact';
  const before=counts[0]?s.slice(0,counts[0].index).trim():'';
  if(/\b(?:nao quero|em vez de|dentre|das|dos|em uma lista de|a partir de)$/.test(before))return null;
  if(/\b(?:no minimo|pelo menos|ao menos)$/.test(before))mode='min';
  if(/\b(?:ate|no maximo)$/.test(before))mode='max';
  const more=s.match(/\b(?:mais|outr[ao]s|nov[ao]s) (\d{1,3})\b(?! (?:palavras?|caracteres?|dias?|meses?|segundos?|minutos?|linhas?|fotos?|imagens?|hashtags?|emojis?)\b)/);
  if(!n&&more&&(followup||kinds.size||/^(?:agora |quero |me de |mande |faca |crie |gere |escreva )*(?:mais|outr[ao]s) \d+\b/.test(s)))n=Number(more[1]);
  const fresh=!!more||/\b(?:outr[oa]s|nov[ao]s|inedit[oa]s|sem repetir|nao repita)\b/.test(s);
  const [kind]=kinds;
  return {n:n>0&&n<=100?n:0,mode,kind:name[kind]||'opção',fresh};
}

const label='(?:legenda|t[ií]tulo|slogan|op[cç][aã]o|vers[aã]o|varia[cç][aã]o|alternativa)';
const marked=new RegExp('^(?:'+label+'(?:\\s*#?\\s*\\d{1,3}|\\s+[A-Z])?|\\(?\\d{1,3}|[A-Z](?=[.):–—-]))(?:\\s*[.):–—-](?!\\d)\\s*|$)','i');
const intro=/^(?:(?:claro |aqui |seguem |segue |estas sao |estao |vao |as |os |sao |temos |outras |mais |novas ){0,6}(?:\d+ )?(?:opcoes|sugestoes|versoes|variacoes|ideias|legendas|titulos|slogans)\b|(?:claro|aqui vai|aqui esta|aqui estao|segue)$)/;
const unformat=s=>s.replace(/^\s*(?:>\s*|#{1,6}\s+)/,'').replace(/\*\*|__|\x60/g,'').trim();
function pieces(text,n){
  const lines=text.replace(/\r\n?/g,'\n').split('\n').map(unformat);
  if(lines.length>1&&intro.test(numeric(words(lines[0])))&&(/[:!]$/.test(lines[0])||words(lines[0]).split(' ').length<=4))lines.shift();
  if(lines.length>1&&/^(?:se quiser|posso tambem|quer que eu)\b/.test(words(lines.at(-1))))lines.pop();
  const groups=[];
  let current=[],started=false;
  const push=()=>{if(current.length)groups.push(current.join('\n'));current=[]};
  for(const raw of lines){
    if(!raw)continue;
    const line=raw.replace(/^[-*•–—]\s+/,'');
    let value=line.replace(marked,'').trim();
    if(line!==value&&/^(?:legenda|t[ií]tulo|slogan)\s*:/i.test(value))value=value.replace(marked,'').trim();
    if(raw!==value){
      started=true;push();
      if(value)current.push(value);
    }else if(started)current.push(value);
  }
  push();
  if(started)return groups;
  const joined=lines.join('\n').trim();
  if(!joined)return [];
  const paragraphs=joined.split(/\n{2,}/);
  if(n===1)return [joined];
  if(paragraphs.length>1)return paragraphs;
  if(n>1){
    if(joined.includes('\n'))return joined.split('\n');
    const inline=joined.match(/(?:“[^”]+”|"[^"]+")/g);
    if(inline?.length===n)return inline;
    if(joined.includes(';')&&joined.split(/;\s*/).length===n)return joined.split(/;\s*/);
  }
  return [joined];
}

function limits(s){
  const out=[];
  s=s.replace(/\bnao (?:use |usar )?mais de /g,'ate ');
  const span=s.match(/\bentre (\d+) e (\d+) (palavras?|caracteres?)\b/);
  if(span)out.push([+span[1],+span[2],span[3]]);
  for(const m of s.matchAll(/\b(ate|no maximo|maximo de|limite de|limite em|nao (?:passe|passar) de|nao (?:ultrapasse|exceda)|menos de|no minimo|minimo de|pelo menos|exatamente|com) (\d{1,5}) (palavras?|caracter(?:es)?)\b(?! chave)/g)){
    const [,cue,num,unit]=m;
    if(cue==='com'&&/^ (?:no maximo|no minimo|ou menos|ou mais|aproximadamente)/.test(s.slice(m.index+m[0].length)))continue;
    const n=Number(num);
    if(!n)continue;
    if(['no minimo','minimo de','pelo menos'].includes(cue))out.push([n,Infinity,unit]);
    else if(['exatamente','com'].includes(cue))out.push([n,n,unit]);
    else out.push([0,cue==='menos de'?n-1:n,unit]);
  }
  return out;
}
function measure(item,unit,s){
  let plain=item.replace(/^[“"‘']([\s\S]*)[”"’']$/,'$1').replace(/\[([^\]\n]+)\]\(https?:\/\/[^)\s]+\)/g,'$1').normalize('NFC');
  if(unit.startsWith('palavra'))return (plain.match(/https?:\/\/\S+|[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+|[.,](?=\d)\d+)*/gu)||[]).length;
  if(/\b(?:sem (?:contar |incluir )?|desconsiderando )(?:os )?espacos\b/.test(s))plain=plain.replace(/\s/g,'');
  let count=0;
  for(const part of graphemes.segment(plain))count++;
  return count;
}
// O filtro só alcança a abertura de uma peça comercial. Não altera
// transcrições, pedidos de análise, traduções ou trechos literais.
function hollowHook(text){
  const line=words(String(text).replace(/^[\s#*_]*(?:gancho|hook|abertura|roteiro)(?:\s+\d+)?\s*[:.–—-]\s*/iu,'').split(/[.!?\n]/,1)[0]);
  return /^(?:voce (?:ja )?(?:pensou|imaginou) (?:em )?(?:mudar|transformar) (?:a )?sua vida|esta cansad[oa] de (?:sempre )?(?:tentar de tudo|mais do mesmo)|chega de (?:sofrer|perder tempo|complicacao)|quer (?:mudar|transformar) (?:a )?sua vida|pare de rolar (?:a tela|o feed)|voce precisa ver isso|atencao pessoal|descubra (?:agora )?o segredo|quer saber o segredo|isso vai mudar (?:a )?sua vida|a solucao que voce procurava chegou)$/.test(line);
}
function inspect({agent,message,text,previousText,followup=false}={}){
  const answer=typeof text==='string'?text.trim():'';
  if(!answer.replace(/[\s\p{Cf}*_~\x60]/gu,''))return ['A resposta está vazia. Entregue o resultado solicitado em texto.'];
  const input=typeof message==='string'?message:'';
  const s=numeric(words(input.replace(/"[^"\n]*"|“[^”\n]*”|\x60[^\x60\n]*\x60/g,' ')));
  if(/\b(?:literalmente|palavra por palavra|copie sem alterar|transcreva|traduza)\b/.test(s))return [];
  if(promiseOnly(answer))return ['A resposta só anuncia o que será feito. Apresente o resultado agora ou explique o impedimento concreto.'];
  if(!editorial.has(agent)||!s)return [];
  if(!/\b(?:salvar|salvamento|persistencia)\b/.test(s)&&
    /\b(?:sem salvamento|nao (?:foi |esta )?salv[oa]|nao consigo salvar) (?:n[oa] (?:painel|chat|orbita)|nesta conversa)\b/.test(words(answer)))
    return ['Remova o aviso sobre salvamento local. O Órbita guarda a resposta na conversa.'];
  if(/^(?:para (?:poder )?|antes de )?(?:preciso|qual |quais |pode me (?:informar|dizer|confirmar)|nao consigo|nao tenho|nao recebi|faltam? )/.test(words(answer))&&answer.length<300&&!answer.includes('\n'))return [];
  if(/^(?:(?:copy|marca|social media|video ugc|me|por favor) )*(?:como |por que |qual |quais |o que |quant[oa]s? |quando |vale a pena |compare |analise |avalie |explique |ensine |critique |classifique |escolha |selecione |prefere |devo |voce recomenda )/.test(s)||
    /\b(?:publique|poste|agende|agendar|publicar|postar) (?:\d+ |todos os dias|no |na |as )/.test(s))return [];
  const issues=[];
  if(['Copy','Vídeo UGC'].includes(agent)&&/\b(?:criativos?|ganchos?|hooks?|anuncios?|copy (?:de vendas?|para vender|persuasiva)|roteiros? de vendas?)\b/.test(s)&&
     !/\b(?:exemplo ruim|exemplos ruins|evitar|mantenha|preserve|sem alterar)\b/.test(s)&&hollowHook(answer))
    issues.push('A abertura serviria para qualquer produto. Comece pelo objeto ou obstáculo real do público e mostre a escolha que o resolve.');
  const raw=fold(answer).replace(agent==='Vídeo UGC'?/^\[(?:cta|produto|marca)\](?=[ :–—-]+\S)/gm:/^$/,'');
  if(!/\b(?:template|(?<!sem )placeholders?|campos (?:editaveis|em branco)|modelo (?:editavel|preenchivel|para preencher)|variaveis|lacunas|colchetes)\b/.test(s)&&
    /\{\{[^{}\n]{1,60}\}\}|\[(?:inserir|insira|adicione|preencha|coloque|seu nome|nome|marca|produto|preco|link|url|cta|desconto|beneficio|publico|data|sua marca)(?:[ _-][^\]\n]{1,55})?\](?!\()|<(?:nome|marca|produto|preco|link|url)(?:[ _-][^>\n]{1,40})?>|\blorem ipsum\b/.test(raw))
    issues.push('Há campos provisórios. Use informações fornecidas ou retire o trecho sem inventar dados.');
  const avoid=new Set();
  const restrictions=s.replace(/\b(?:nao (?:quero|use|escreva) sem|nao evite)\b/g,'');
  for(const m of restrictions.matchAll(/\b(?:sem|zero|nada de|evite|remova|tire|retire|nao (?:quero|use|usar|inclua|incluir|coloque)|nunca use) ((?:(?:usar|incluir|os|as|qualquer|nenhum[ao]?|nem|e|ou|emojis?|hashtags?)\b ?){1,8})/g)){
    if(/\bemojis?\b/.test(m[1]))avoid.add('emoji');
    if(/\bhashtags?\b/.test(m[1]))avoid.add('hashtag');
  }
  if(avoid.has('emoji')&&/(?:\p{Emoji_Presentation}|\p{Emoji}\ufe0f|\u20e3|❤)/u.test(answer))issues.push('Retire os emojis, conforme solicitado.');
  if(avoid.has('hashtag')&&/(?:^|[^\p{L}\p{N}_])#[\p{L}\p{N}_]+/u.test(answer.replace(/https?:\/\/\S+/ig,'')))issues.push('Retire as hashtags, conforme solicitado.');

  const target=request(s,followup);
  if(!target||/\n\s*\|?:?-{3,}:?\s*\|/.test(answer))return issues;
  const {n,mode,kind,fresh}=target;
  const items=pieces(answer,n);
  const count=items.length;
  if(n&&((count<n&&mode!=='max')||(count>n&&mode!=='min'))){
    const plural=n===1?kind:kind==='opção'?'opções':kind+'s';
    const qualifier=mode==='max'?'no máximo ':mode==='min'?'ao menos ':'';
    issues.push('O pedido exige '+qualifier+n+' '+plural+'. Identifiquei '+count+'. Separe as peças com uma quebra de linha.');
  }
  if((n>1||fresh&&previousText)&&!(/\b(?:repetir|repita|mantenha|preserve|reaproveite)\b/.test(s)&&/\b(?:primeir[ao]|segund[ao]|terceir[ao]|anteriores|original|mesm[oa]s?)\b/.test(s)&&!/\b(?:sem repetir|nao repita)\b/.test(s))){
    const key=piece=>words(piece.replace(/#[\p{L}\p{N}_]+/gu,''));
    const distinct=items.map(key).filter(Boolean);
    if(new Set(distinct).size<distinct.length&&!/\b(?:identic[oa]s|mesm[oa]s? (?:frase|texto|legenda|titulo|slogan))\b/.test(s))
      issues.push('Há peças repetidas. Varie a mensagem de cada uma, além da pontuação e das hashtags.');
    if(fresh&&typeof previousText==='string'&&previousText.trim()){
      const earlier=new Set(pieces(previousText.trim(),Math.max(2,n)).map(key));
      if(distinct.some(k=>earlier.has(k)))issues.push('Uma peça repete a resposta anterior. Entregue alternativas novas.');
    }
  }
  const bounds=limits(s);
  for(const [min,max,unit] of bounds.slice(0,3)){
    const total=/\b(?:no total|ao todo|resposta inteira|somando tod[ao]s)\b/.test(s);
    const scoped=total||(!n&&!/\b(?:cada|por (?:peca|legenda|titulo|slogan)|legendas|titulos|slogans)\b/.test(s))?[items.join('\n')]:items;
    const label=unit.startsWith('palavra')?'palavras':'caracteres';
    for(const [index,item] of scoped.entries()){
      const size=measure(item,unit,s);
      if(size>=min&&size<=max)continue;
      const range=min===max?'exatamente '+min:!min?'até '+max:max===Infinity?'ao menos '+min:'entre '+min+' e '+max;
      issues.push((total?'O texto completo':'A peça '+(index+1))+' tem '+size+' '+label+'. O pedido exige '+range+' '+label+'.');
      break;
    }
  }
  return issues;
}
module.exports={hollowHook,inspect,normalize:input=>numeric(words(input)),request,limits};
