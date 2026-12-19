(function(){
'use strict';

// Same parser for the local desk and the Meta library shortcut. Only explicit
// quantities are filters. A request for 3 ads is not a threshold of 3 per shop.
const fold=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const words=text=>fold(text).replace(/[^a-z0-9]+/g,' ').trim();
const countries=[
  ['US',/\b(?:eua|us|estados unidos|united states|norte american[ao]s?|estadunidenses?|(?<!sul )american[ao]s?)\b/],
  ['BR',/\b(?:br|brasil|brazil|brasileir[ao]s?)\b/],
  ['PT',/\b(?:pt|portugal|portuguesas?|portugueses|(?:mercado|publico|anunciante) portugues)\b/],
  ['GB',/\b(?:uk|gb|inglaterra|reino unido|united kingdom|britanic[ao]s?)\b/],
  ['ES',/\b(?:espanha|espana|spain|espanholas?|espanhois|(?:mercado|publico|anunciante) espanhol)\b/],
  ['MX',/\b(?:mx|mexico|mexican[ao]s?)\b/],
  ['CA',/\b(?:canada|canadenses?)\b/],
  ['AU',/\b(?:australia|australian[ao]s?)\b/]
];
let names;
function region(s){
  if(/\b(?:mundo todo|todos os paises|qualquer pais|mundial|worldwide)\b/.test(s))return 'ALL';
  for(const [code,re] of countries)if(re.test(s))return code;
  // Resolve additional country names, not arbitrary two-letter tokens such
  // as the Portuguese preposition "de". Long names win over contained names.
  if(typeof Intl!=='undefined'&&Intl.DisplayNames){
    if(!names){
      const map=new Map();
      for(const locale of ['pt','en','es']){
        const display=new Intl.DisplayNames(locale,{type:'region',fallback:'none'});
        for(let i=0;i<676;i++){
          const code=String.fromCharCode(65+Math.floor(i/26),65+i%26);
          if(/^(?:EU|EZ|UN|ZZ|XA|XB)$/.test(code))continue;
          const name=display.of(code);
          // Some runtimes return the same label for deprecated region codes
          // (e.g. FX and FR). Keep the current ISO code.
          if(name)map.set(words(name),new Intl.Locale('und-'+code).region);
        }
      }
      names=[...map].sort((a,b)=>b[0].length-a[0].length);
    }
    const padded=' '+s+' ';
    for(const [name,code] of names)if(padded.includes(' '+name+' '))return code;
  }
  return 'ALL';
}
const slimmingRecipes=/\breceitas? (?:(?:para|pra|de) )?(?:emagrecer|emagrecimento)\b/;
const digitalNiches=new Set(['pedagogia','receitas','receitas para emagrecer','relacionamento']);
const subjects=[
  [/\b(?:info ?produtos?|produtos? digitais|cursos? online)\b/,'curso online','online course'],
  [/\bpedagogias?\b/,'pedagogia','pedagogy'],
  [/\brelacionamentos?\b/,'relacionamento','relationships'],
  [slimmingRecipes,'receitas para emagrecer','weight loss recipes'],
  [/\breceitas?\b/,'receitas','recipes'],
  [/\b(?:casas? de apostas?|betting)\b/,'apostas','sports betting'],
  [/\b(?:suplementos?|suplementacao|supplements?|nutra|nutraceutic[oa]s?|nutraceuticals?|vitaminas?)\b/,'suplementos','supplements'],
  [/\b(?:moda fitness|roupas? fitness|sportswear|activewear)\b/,'moda fitness','activewear'],
  [/\b(?:fitness|academia|musculacao|treino|yoga)\b/,'fitness','fitness'],
  [/\b(?:skin ?care|cuidados com a pele)\b/,'skincare','skincare'],
  [/\b(?:beleza|cosmeticos?|beauty|maquiagem|perfumaria)\b/,'cosméticos','beauty'],
  [/\b(?:moveis|mobiliario|furniture)\b/,'móveis','furniture'],
  [/\b(?:casas?|decoracao|decor|homeware|utilidades domesticas|roupas? de (?:cama|mesa|banho)|cama mesa e banho)\b/,'decoração','home decor'],
  [/\b(?:alimentacao|alimentos?|comidas?|food)\b/,'alimentos','food'],
  [/\b(?:calcados?|tenis|sapatos?|shoes)\b/,'calçados','shoes'],
  [/\b(?:joias?|bijuterias?|jewel(?:ry|lery))\b/,'joias','jewelry'],
  [/\b(?:roupas?|moda|vestuarios?|fashion|apparel|camisetas?)\b/,'moda','fashion'],
  [/\b(?:pets?|petshop|animais de estimacao)\b/,'pet shop','pet supplies'],
  [/\b(?:eletronicos?|electronics)\b/,'eletrônicos','electronics'],
  [/\b(?:brinquedos?|toys)\b/,'brinquedos','toys']
];
function topic(s,country){
  const digital=s.match(/\b(?:info ?produtos?|produtos? digitais|cursos? online)(?: escalados?)? (?:de|sobre|do nicho de) ([a-z]+(?: [a-z]+){0,4})/);
  if(digital){
    if(slimmingRecipes.test(digital[1]))return 'receitas para emagrecer';
    const keyword=digital[1].split(/\b(?:com|e|em|no|na|nos|nas|para|por|que|pelo|mais|sem|escalad[ao]s?|ha)\b/)[0].trim()
      .replace(/^(pedagogia|relacionamento)s$/,'$1').replace(/^receita$/,'receitas');
    if(keyword&&region(keyword)==='ALL')return keyword;
  }
  const hit=subjects.find(([re])=>re.test(s));
  if(hit)return hit[['US','GB','CA','AU','NZ','IE'].includes(country)?2:1];
  const match=s.match(/\b(?:(?:(?:nichos?|setor|lojas?|marcas?|produtos?|ofertas?|anuncios?|ads?) (?:escalad[ao]s? )?|escalad[ao]s? )(?:de|da|do)|(?:pesquise|busque|procure|encontre) por) ([a-z][a-z0-9]*(?: [a-z0-9]+){0,4})/);
  if(!match)return '';
  const value=match[1].split(/\b(?:com|e|ou|de|do|da|dos|das|em|no|na|nos|nas|nesse|nesses|neste|nestes|para|por|que|pelo|mais|sem|escalad[ao]s?|\d+)\b/)[0].trim();
  if(country!=='ALL'&&region(value)===country)return '';
  return /^(?:anuncios?|produtos?|lojas?|qualquer|todo|todos|nichos?|varejo|escala|origem|cada)\b/.test(value)?'':value.slice(0,90);
}
// Commas have meaning in a list of niches, but not in quantities or
// country names. Extract only the topic clause before folding punctuation.
function topics(message,country){
  if(typeof message!=='string')return [];
  // Keep "para" inside a compound niche from ending the list prematurely.
  const text=fold(message).replace(/\s+/g,' ').replace(/\bcama,? mesa (?:e )?banho\b/g,'decoracao')
    .replace(slimmingRecipes,'receitas emagrecer');
  const match=text.match(/\b(?:nichos?|lojas?|marcas?|(?:info ?)?produtos?(?: digitais)?|ofertas?|anuncios?|ads?|escalad[ao]s?) (?:escalad[ao]s? )?(?:de|do|da|sobre) ([^.!?;]+)/)||
    text.match(/^((?:receitas?|pedagogias?|relacionamentos?)\b[^.!?;]+)/);
  if(!match)return [];
  const clause=match[1].split(/\b(?:com|em|nos?|nas?|nesse|nesses|neste|nestes|para|por|que|pelo|ao menos|mais|sem|ha|busque|procure|pesquise|quero|todos os paises|nao|mas|seja|apenas|somente|outros?|me|traga|mostre|confira|preciso|agora)\b/)[0];
  const parts=clause.split(/\s*(?:,|\be\b|\bou\b)\s*/).filter(Boolean);
  if(parts.length<2)return [];
  const found=new Set();
  for(const part of parts){
    const term=words(part).replace(/^(?:de|do|da) /,'');
    if(!term||/\d/.test(quantities(term))||region(term)!=='ALL'||/[^\p{L}\s-]/u.test(part))break;
    const key=topic('nicho de '+term,country);
    if(key)found.add(key);
  }
  return [...found];
}
const numberWords={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,
  onze:11,doze:12,treze:13,quatorze:14,catorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,
  vinte:20,trinta:30,quarenta:40,cinquenta:50,sessenta:60,setenta:70,oitenta:80,noventa:90,cem:100,cento:100,
  duzentos:200,trezentos:300,quatrocentos:400,quinhentos:500,seiscentos:600,setecentos:700,oitocentos:800,novecentos:900};
function quantities(text){
  return text.replace(/\b[a-z]+\b/g,w=>Object.hasOwn(numberWords,w)?numberWords[w]:w)
    .replace(/\b(\d{2,3}) e (\d{1,2})(?: e (\d))?\b/g,(all,a,b,c=0)=>+a>+b?+a + +b + +c:all)
    .replace(/\b(?:(\d+)\s*)?mil(?: e (\d{1,3}))?\b|\b(\d+)k\b/g,(_,a,c,b)=>(a||b||1)*1000+Number(c||0));
}
const positive=x=>Number.isSafeInteger(+x)&&+x>0?+x:null;
function shops(s){
  const matches=[...s.matchAll(/\b(\d+)\s*\+? (?:das? )?(?:(?:principais|melhores|diferentes|novas|grandes|outras) )*(?:lojas?|marcas?|anunciantes?|empresas?|stores?|brands?)\b/g)];
  const match=matches.find(m=>m[1]!=='1')||matches[0]||
    s.match(/\b(\d+) escalad[ao]s?\b/)||
    s.match(/\btop ?(\d+)\b(?! (?:anuncios?|ads?|dias?))/);
  return match?positive(match[1]):null;
}
function threshold(s){
  for(const m of s.matchAll(/\b(\d+)\s*(\+|ou mais)?\s*(?:diferentes |novos )?(?:anuncios?|ads?|advertisements?)\b/g)){
    const n=positive(m[1]),left=s.slice(0,m.index).trimEnd(),right=s.slice(m.index+m[0].length).trimStart();
    if(!n||/\b(?:ate|maximo(?: de)?|menos de|abaixo de|sem|valor)$|<$/.test(left)||
      /^(?:(?:ativos?|rodando) )?(?:no maximo|ou menos|(?:por|ao) (?:dia|mes|semana|ano))\b/.test(right))continue;
    if(/\b(?:mais de|acima de|superior a|mais que)$|>$/.test(left))return positive(n+1);
    if(m[2]||/(?:\+|>=)$|\b(?:com|tenham?|tem|rodando|minimo(?: de)?|pelo menos|ao menos|a partir de|igual ou superior a|at least)$/.test(left)||
      /^(?:(?:ativos?|rodando|veiculados?) )?(?:por (?:loja|marca|empresa|anunciante)|cada|no minimo|ou mais)\b/.test(right)||
      /\b(?:lojas?|marcas?|anunciantes?|empresas?)$/.test(left))return n;
  }
  const reverse=s.match(/\b(?:anuncios?|ads?)(?: ativos?)? (?:por (?:loja|marca|empresa|anunciante) )?(?:minimo(?: de)? |pelo menos |>= ?)(\d+)\b(?! (?:dias?|meses|semanas?|anos?|lojas?|marcas?|reais|dolares))/);
  if(reverse)return positive(reverse[1]);
  const plus=s.match(/\b(?:com|anuncios?|ads?|por loja) (\d+)\s*\+(?=$| (?:cada|nos?|nas?|em|por loja)\b)/);
  return plus?positive(plus[1]):null;
}
function normalized(message){
  const raw=typeof message==='string'?message:'';
  // A voz às vezes transcreve “pelo menos cinquenta” como “pelo -50”.
  return fold(raw.replace(/\b(pelo|ao)\s*[-−–]\s*(?=\d+\s*(?:anúncios?|anuncios?|ads?|dias?|ofertas?|infoprodutos?)\b)/gi,'$1 menos ').replace(/\bUSA\b/g,' EUA ').replace(/\bES\b/g,' Espanha ').replace(/🇪🇸/gu,' Espanha ').replace(/🇺🇸/gu,' EUA ').replace(/🇧🇷/gu,' BR ').replace(/🇵🇹/gu,' PT '))
    .replace(/(?:\b(?:brl|usd|eur)\b|(?:\b(?:us|r)\s*)?[$€£])\s*[\d.,]+(?:\s*(?:mil|k)\b)?/g,' valor ')
    .replace(/\b(?:e\s*\.\s*u\s*\.\s*a|u\s*\.\s*s(?:\s*\.\s*a)?)\b|\busa(?=\s*(?:$|[.,;]))|\b(?:nos?|dos?|em) usa\b/g,' eua ')
    .replace(/\b(?:responda|responder|me diga|escreva|resposta|resumo|relatorio|resultado[s]?) (?:em )?pt[-_]br\b/g,' ')
    .replace(/\bpt[-_]br\b/g,' br ')
    .replace(/\b(\d+)[.,](\d{1,3})\s*(?:mil|k)\b/g,(_,units,part)=>units+part.padEnd(3,'0'))
    .replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g,n=>n.replace(/[.,]/g,''))
    .replace(/\b\d+[.,]\d+\b/g,' valor ')
    .replace(/≥/g,' >= ').replace(/[^a-z0-9+>=<]+/g,' ').trim();
}
function keywordFromRequest(message){
  const text=String(message||'');
  const label=/(?:\bpalavras?[- ]chaves?|\btermo de busca)(?:\s*[=:]\s*|\s+(?!que\b|para\b|pra\b|na\b|no\b|e\b|por\b|de\b))/i;
  const tail=text.split(label,2)[1];
  if(!tail)return '';
  if(/^(?:que|para|pra|na|no|e|por|de|coloque|use|com|escolha|pesquise|busque|crie|gere)\b/i.test(tail))return '';
  const quoted=tail.match(/^["“'«]([^"”'»]{2,90})["”'»]/);
  const keyword=(quoted?.[1]||tail.split(/[.!?;:\n,]|\s+(?:na biblioteca|no chrome|e role|e procure)\b/i,1)[0]).trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} \-’']{1,89}$/u.test(keyword)?keyword:'';
}
function discovery(message){
  const request=String(message||'').replace(/^Minerador, pesquise na Biblioteca de Anúncios da Meta\. Pedido:\s*/i,'')
    .replace(/\b(?:sem repetir|evite|ignore|pule|descarte) (?:a |as |o |os )?(?:(?:essa|esta|aquela|mesma|ultima|esse|este|aquele|mesmo|ultimo) )?(?:ofertas?|anuncios?|produtos?)(?: (?:ja )?(?:minerad[ao]s?|salv[ao]s?|anteriores|conhecid[ao]s?))?\b/gi,' ');
  const s=words(request.replace(/https?:\/\/\S+/gi,' url '));
  if(/^(?:(?:mestre|minerador|por favor|agora) )*(?:como (?:funciona|eu|voce)|explique|o que|sera que|se eu|simule|apenas simule|nao)\b/.test(s)||
     /\b(?:meus? (?:produtos|anuncios)|minhas? (?:ofertas|campanhas)|(?:no|do|da|na) (?:meu |nosso |minha |nossa )?(?:catalogo|estoque|shopify)|(?:essa|esta|aquela|a mesma|a ultima) oferta|(?:esse|este|aquele|o mesmo|o ultimo) (?:anuncio|produto)|(?:ofertas?|anuncios?|produtos?) (?:minerad[ao]s?|salv[ao]s?|anteriores|ja conhecid[ao]s?)|(?:a|o) (?:segund[ao]|primeir[ao]) (?:oferta|produto)|id (?:do anuncio )?\d+)\b/.test(s))return false;
  if(/\b(?:minere|minera|minerar|garimpe|garimpar)\b/.test(s))return true;
  const action=/\b(?:pesquise|pesquisar|pesquisa|procure|procurar|procura|ache|achar|encontre|encontrar|busque|buscar|traga|trazer|descubra|descobrir)\b/.test(s);
  return action&&(/\b(?:info ?produtos?|produtos? (?:novos?|em alta|para vender)|nov[ao]s? (?:produtos?|ofertas?|anuncios?)|(?:outros?|outras?) (?:produtos?|ofertas?|anuncios?)|biblioteca (?:da meta|de anuncios?))\b/.test(s)||
    /\b(?:pesquise|pesquisar|pesquisa|procure|procurar|procura|ache|achar|encontre|encontrar|busque|buscar|traga|trazer|descubra) (?:(?:para mim|pra mim|pelo menos|apenas|somente|so|mais|um|uma|dois|duas|tres|alguns|algumas|outros|outras|\d+) )*(?:produtos?|ofertas?)\b/.test(s));
}
function parse(message){
  // O cabeçalho de voz serve ao roteamento, não faz parte da busca.
  if(typeof message==='string')message=message.replace(/^Minerador, pesquise na Biblioteca de Anúncios da Meta\. Pedido:\s*/i,'');
  const text=normalized(message),plain=words(text),s=quantities(text);
  let country=region(plain);
  const markets=country==='ALL'?[]:countries.map(([code,re])=>[code,plain.search(re)])
    .filter(([,i])=>i>=0).sort((a,b)=>a[1]-b[1]).map(([code])=>code);
  if(markets.length>1)country=markets[0];
  const minAds=threshold(s.replace(/\bids? (?:ativos? )?(?:de anuncios?|por oferta)\b/g,'anuncios'));
  const age=s.match(/(?:\b(mais de|mais que|acima de|superior a|pelo menos|no minimo|ao menos|a partir de|ha|por|desde)|([>]=?))\s*(\d+)\s*\+? dias?\b(?! ou menos)/);
  const minDays=age&&positive(Number(age[3])+Number(/^(?:mais de|mais que|acima de|superior a|>)$/.test(age[1]||age[2])));
  const explicit=keywordFromRequest(message);
  const keywords=explicit?[]:topics(message,country),keyword=explicit||keywords[0]||topic(plain,country);
  // In these niches, "cinco escalados" refers to individual offers unless
  // the user asked for merchants or physical goods. Keep explicit markets.
  const digital=(keywords.length?keywords:[keyword]).every(term=>digitalNiches.has(term))&&
    !/\b(?:lojas?|marcas?|anunciantes?|empresas?|varejo|produtos? fisicos?|e ?commerce|restaurantes?)\b/.test(plain);
  const inferred=digital&&/\b(?:escalad[ao]s?|sinais de escala|em escala)\b/.test(plain);
  // Never confuse the number of active ads across a storefront with IDs
  // observed for the same product and destination.
  const product=minAds&&(inferred||/\b(?:info ?produtos?|produtos? digitais|cursos? online|ofertas? escaladas?|por (?:oferta|produto|destino)|(?:a )?mesma oferta)\b/.test(plain))&&
    !/\b(?:por (?:loja|anunciante|marca)|lojas? de|anunciantes? de)\b/.test(plain);
  // Generic infoproducts and custom niches need a concrete market for the ad scanner too.
  const info=/\b(?:info ?produtos?|produtos? digitais|cursos? online)\b/.test(plain);
  if(product&&(digital||info)&&country==='ALL'&&!/\b(?:mundo|paises?|mundial|worldwide|global|internacional|america latina|latam|europa|asia|africa)\b/.test(plain))country='BR';
  const productCount=product&&s.match(/\b(\d+) (?:info ?produtos?|produtos? digitais|ofertas?)\b/);
  const offerCount=productCount?positive(productCount[1]):shops(s);
  const results=!offerCount&&!minAds&&s.match(/\b(?:apenas|somente|so|(?:pesquise|pesquisar|procure|procurar|ache|achar|busque|buscar|encontre|encontrar|traga|trazer|minere|minerar)(?: (?:apenas|somente|so))?) (\d+) (?:info ?produtos?|produtos?|ofertas?|anuncios?|resultados?)\b/);
  const resultLimit=results&&positive(results[1]);
  return {country,keyword,...(keywords.length>1&&{keywords}),minAds,limit:offerCount,...(resultLimit&&{resultLimit}),
    ...(markets.length>1&&{countries:markets}),...(minDays&&{minDays}),...(product&&{product:true})};
}
// Ellipses such as "mais três" and "pelo menos 200" are only meaningful
// inside an existing search. Do not apply these defaults to fresh requests.
function refinement(message){
  const text=normalized(message),s=quantities(text);
  const query=parse(message);
  const amount=s.match(/\b(?:mais|outr[ao]s?|agora|somente|so|apenas) (\d+)(?=$| (?:diferentes?|outr[ao]s?|nov[ao]s?|sem|por favor|de|do|da|com|em|nos?|nas?|que|usando|nao|agora|e)\b)/);
  const minimum=s.match(/\b(?:pelo menos|ao menos|a partir de|no minimo(?: de)?|minimo(?: de)?|mais de|acima de|com) (\d+)\+?(?=$| (?:ativos?|por loja|nos?|nas?|em|cada|sem|por favor|e)\b)/);
  if(!query.limit&&amount)query.limit=positive(amount[1]);
  if(!query.minAds&&minimum)query.minAds=threshold(minimum[0]+' anuncios');
  return {...query,worldwide:/\b(?:mundo todo|todos os paises|qualquer pais|mundial|worldwide)\b/.test(text)};
}
// Build the next request from structured terms only. The destination market
// determines the language when the new request is parsed again.
function subjectName(keyword){
  if(typeof keyword!=='string'||['loja','online store'].includes(keyword))return '';
  const subject=subjects.find(([,pt,en])=>pt===keyword||en===keyword);
  return subject?.[1]||words(keyword).slice(0,90);
}
function domainKey(value){
  if(typeof value!=='string'||value.length>254)return '';
  const key=value.toLowerCase().trim().replace(/^www\./,'').replace(/\.$/,'');
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(key)?key:'';
}
function exclusions(values){
  return new Set(Array.isArray(values)?values.map(domainKey).filter(Boolean):[]);
}
function offerDestination(row){
  const value=[row?.productUrl,row?.relatedUrl,row?.storePage].find(Boolean);
  if(!value||!URL.canParse(value))return '';
  const url=new URL(value);
  const host=domainKey(url.hostname);
  const pathname=url.pathname.replace(/\/+$/,'').replace(/^\/(collections\/[^/]+\/)(?=products\/)/,'/');
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&host&&pathname&&
    !/^\/(?:collections|categorias|search|category|catalog)(?:\/|$)/i.test(pathname)?host+pathname:'';
}
const api={parse,refinement,discovery,keywordFromRequest,subjectName,domainKey,exclusions,offerDestination};
if(typeof window!=='undefined')window.OrbitaMiningQuery=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
