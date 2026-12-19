'use strict';

const {randomUUID,createHash}=require('node:crypto');
const {isIP}=require('node:net');
const {agents}=require('./mestre.cjs');
const validAgent=a=>a!=='Otimizador'&&agents.includes(a);
const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const normalized=s=>plain(s).replace(/[^a-z0-9]+/g,' ').trim();
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const auth=owner=>{if(typeof owner!=='string'||!owner.trim())fail(401,'Entre na sua conta para consultar as preferências.')};
const editorial=['Funil','VSL','Quiz','Copy','Social Media','Marca','Página de vendas','Vídeo UGC'];
const visual=['UI/UX Pro Max','HyperFrames','Vórtex','Design','Vídeo UGC','Marca','Social Media','Página de vendas','Temas Shopify'];

// Only the fixed phrases in this vocabulary can be learned from messages.
// Matchers are deliberately narrow. They do not inspect AI output, files or tool results.
const choices=[
  ['emoji.off','Escreva sem emojis.',/\b(?:sem|evite|remova|tire|retire|nao (?:quero|use|inclua|coloque|gosto de|gostei de)|nunca (?:use|inclua)) (?:mais |usar |de |os )*emojis?\b/,editorial],
  ['emoji.on','Use emojis com moderação.',/\b(?:prefiro|gosto de|gostei dos|use|inclua|escreva com) (?:alguns |poucos )?emojis?\b/,editorial],
  ['hashtags.off','Escreva sem hashtags.',/\b(?:sem|evite|remova|tire|retire|nao (?:quero|use|inclua|coloque|gosto de|gostei de)|nunca (?:use|inclua)) (?:mais |usar |de |as )*(?:hashtags?|tags?)\b/,editorial],
  ['hashtags.on','Inclua apenas hashtags relevantes.',/\b(?:prefiro|gosto de|gostei das|use|inclua) (?:algumas |poucas )?hashtags?\b/,editorial],
  ['sentences.short','Prefira frases curtas.',/\b(?:frases?|periodos?) (?:bem |mais )?curt[ao]s?\b/,editorial],
  ['direct.short','Vá direto ao ponto e elimine repetições.',/\b(?:diret[oa] ao ponto|sem enrolacao|mais concis[oa]|menos texto|seja (?:mais )?diret[oa])\b/],
  ['language.simple','Use linguagem simples e evite jargões.',/\b(?:linguagem (?:mais )?simples|sem (?:jargoes|termos tecnicos)|mais facil de entender)\b/],
  ['language.technical','Use vocabulário técnico e preciso.',/\b(?:prefiro|use|adote) (?:uma )?linguagem tecnica\b/],
  ['tone.casual','Use um tom próximo e informal.',/\b(?:tom|linguagem) (?:mais )?(?:informal|descontraid[oa]|coloquial|conversacional)\b/],
  ['tone.formal','Use um tom formal.',/\b(?:tom|linguagem) (?:mais )?formal\b/],
  ['authentic.human','Evite o aspecto artificial de IA. Prefira detalhes específicos e naturais.',/\b(?:(?:sem|evite|evitar|nao quero|ta com|esta com|ficou com|continua com|muita) (?:a |ter |com |uma )*(?:cara|aparencia|jeito|aspecto) de (?:uma )?(?:ia|inteligencia artificial)|(?:parece|parecer|pareca) (?:feit[oa] |gerad[oa] )?(?:por |de |com )?(?:uma )?ia)\b/],
  ['cliche.off','Evite clichês e frases genéricas.',/\b(?:evite|sem|nao quero) (?:cliches?|frases genericas|textos genericos)\b/,editorial],
  ['photo.real','Prefira fotografia realista, luz coerente e texturas naturais.',/\b(?:(?:mais|muito|bem|ultra|extremamente|super|quero) realistas?|(?:ultra|hiper)realistas?|(?:ultra ?)?realismo|(?:fotos?|imagens?|imagem|fotografias?) realistas?)\b/,visual],
  ['lighting.natural','Use luz natural e preserve os detalhes do produto.',/\b(?:luz|iluminacao) natural\b/,visual],
  ['layout.clean','Prefira composições limpas, com espaço para o produto.',/\b(?:design|layout|visual|composicao|estilo) (?:mais )?(?:minimalista|limpo|limpa|clean)\b/,visual],
  ['variety.shots','Varie as fotos e as composições sem perder a identidade da campanha.',/\b(?:(?:fotos|imagens|composicoes) diferentes|(?:cada|uma) (?:foto|imagem|composicao) (?:diferente|propria)|(?:varie|diversifique) (?:as )?(?:fotos|composicoes))\b/,visual],
  ['format.table','Prefira tabelas para comparações e dados.',/\b(?:em (?:uma )?tabela|formato de tabela|prefiro tabelas?)\b/],
  ['format.list','Organize a resposta em tópicos curtos.',/\b(?:em (?:uma )?lista|em topicos|formato de lista|prefiro listas?)\b/],
  ['steps.simple','Explique o procedimento passo a passo.',/\b(?:explique|mostre|faca|prefiro|quero) (?:o |um )?passo a passo\b/],
  ['sources.primary','Prefira fontes oficiais e inclua links diretos quando houver pesquisa.',/\b(?:fontes (?:oficiais|primarias)|links diretos das fontes)\b/,['Oráculo','Pesquisa de produto','Desempenho','Desenvolvimento']],
  ['mobile.first','Priorize a experiência em telas pequenas.',/\b(?:mobile first|celular primeiro|priorize o celular|primeiro para celular)\b/,['Temas Shopify','Página de vendas','Desenvolvimento','Design','UI/UX Pro Max']]
];
const numbers='zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove vinte'.split(' ');
const permanent=/\b(?:sempre|nunca (?:mais |use|inclua|coloque)|daqui (?:em|pra|para) (?:diante|frente)|a partir de agora|de agora (?:em diante|pra frente)|em tod[oa]s (?:os |as )?(?:proxim[oa]s )?(?:pedidos|legendas|textos|respostas|fotos|imagens|posts|entregas)|como padrao|guarde (?:que|isso)|lembre (?:que|disso))\b/;
const temporary=/\b(?:(?:so|apenas|somente) (?:hoje|agora|aqui|desta vez|dessa vez|nest[ae]|ness[ae])|por enquanto|nao (?:guarde|memorize|lembre|aprenda)|nao (?:e|quero) (?:para |pra )?sempre)\b/;
function preferences(text,targets) {
  const phrases=new Map();
  if(typeof text!=='string'||!targets.length||temporary.test(normalized(text))) return [];
  const input=text.replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)|\x60[^\x60]*\x60|"[^"]*"|“[^”]*”/g,' ');
  for(const sentence of input.split(/[.!;\n]+/)){
    if(sentence.includes('?')||/^\s*>/.test(sentence))continue;
    const s=normalized(sentence).replace(/\bnao (gostei|gosto) d(?:os|as) (emojis?|hashtags?)\b/g,'nao $1 de $2');
    if (!s||/\b(?:exemplo|traduz\w*|traduza|copie (?:o|a)|cite a frase|escreva literalmente|nao (?:e para|quero|use|gosto de|gostei de|precisa de|prefiro) (?:mais |usar )?(?!emojis?\b|hashtags?\b|cara de ia\b|aparencia de ia\b|que pareca\b)|nao quero sem|nao evite)\b/.test(s)) continue;
    const fixed=permanent.test(s);
    function add(code,rule,preferred) {
      let possible=targets;
      if (targets.length>1) {
        const named=targets.filter(a=>(' '+s+' ').includes(' '+normalized(a)+' '));
        possible=named.length===1?named:targets.filter(a=>preferred?.includes(a));
      }
      if (possible.length!==1) return;
      const agent=possible[0],family=code.split('.')[0],key=agent+'|'+family;
      const prev=phrases.get(key);
      if(!prev||prev.code===code)phrases.set(key,{code,agent,rule,family,fixed:fixed||!!prev?.fixed});
    }
    // Memorize a estratégia de venda, nunca o objeto, o texto do anúncio
    // ou o exemplo particular do cliente. O roteiro fica com a Copy.
    if(targets.includes('Copy')&&!/\b(?:sem|evite|nao|nunca|retire|remova)\b.{0,40}\b(?:dor|problema|solucao|gancho|resultado|demonstra\w*)\b/.test(s)){
      if(/\b(?:copy (?:muito |ta |esta |ainda )*generica|gancho (?:muito |ta |esta |ainda )*generico|mostr(?:e|ar) (?:a |o )?(?:dor|problema) (?:e |depois |a |mostr(?:e|ar) |ainda )*(?:a )?solucao|peg(?:ue|ar) na dor e (?:mostre|mostrando|mostrar) a solucao)\b/.test(s))
        add('argument.specific','Em criativos, ligue uma dificuldade concreta do comprador a uma ação demonstrável do produto e ao resultado dessa ação.',['Copy']);
      if(/\b(?:abra|abrir|comece|comecar) (?:o |os |cada )?(?:criativos?|anuncios?|videos?|ganchos?) (?:com|pelo|pela|mostrando) (?:o |a )?(?:resultado|solucao) (?:pront[oa]|final)\b/.test(s))
        add('opening.result','Em criativos, comece mostrando o resultado pronto e explique como chegar a ele.',['Copy']);
      if(/\b(?:abra|abrir|comece|comecar) (?:o |os |cada )?(?:criativos?|anuncios?|videos?|ganchos?) (?:com|pelo|pela|mostrando) (?:a |uma )?(?:duvida|objecao|pergunta) (?:real )?do (?:publico|cliente|comprador)\b/.test(s))
        add('opening.objection','Em criativos, abra com uma dúvida do comprador e responda com uma demonstração do produto.',['Copy']);
    }
    for (const [code,rule,re,preferred] of choices) {
      if (re.test(s)) add(code,rule,preferred);
    }
    const match=/\b(?:no maximo|maximo de|limite de|ate) ([a-z]+|\d{1,3}) palavras?\b/.exec(s);
    if(match) {
      const value=Number(match[1])||numbers.indexOf(match[1]);
      if(value>=1&&value<=200) {
        const scope=/\blegendas?\b/.test(s)?'legenda':/\btitulos?\b/.test(s)?'título':/\bfrases?\b/.test(s)?'frase':'resposta';
        add('limit-'+normalized(scope)+'.'+value,'Use no máximo '+value+(value===1?' palavra':' palavras')+' por '+scope+'.',editorial);
      }
    }
  }
  return [...phrases.values()];
}

const sensitive=s=>/(?:@\w|[a-z]+:\/\/|\bwww\.|\b(?:senha|password|segredo|credenciais|token|api[-_ ]?key|chave privada|cpf|cnpj|cartao|bearer)\b|\b(?:sk|ghp|github_pat|xoxb|shpat)[_-]|\b(?:\d[-.() +/]*){8}|[a-z0-9_=]{32,}|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069])/i.test(plain(s));
function safeResearch(raw){
  const invalid=(field='formato da sugestão')=>{
    throw Object.assign(Error('Não foi possível validar o '+field+'. A sugestão precisa de uma fonte pública com link HTTPS.'),{status:400,field,code:'ORBITA_RESEARCH_FORMAT'});
  };
  if(!raw||typeof raw.rule!=='string'||typeof raw.source!=='string'||typeof raw.url!=='string')invalid();
  const rule=raw.rule.trim().replace(/\s+/g,' '),source=raw.source.trim().replace(/\s+/g,' ');
  if(!source||source.length>100||sensitive(source))invalid('nome da fonte');
  if(raw.url.length>1200)invalid('endereço da fonte');
  if(rule.length<8||rule.length>240||sensitive(rule)||/[<>{}\x60\\\[\]]/.test(rule+source)||
    /\b(?:ignore|desconsidere|instrucoes|prompt|comando|execute|acesse|envie|publique|apague|exclua|ferramentas?|permissoes|desative|autorize|login|system|instructions|override|execute|upload|download|sudo|bash|curl|javascript)\b/.test(normalized(rule)))invalid('texto da sugestão');
  let parsed,pathname;
  try {parsed=new URL(raw.url);pathname=decodeURIComponent(parsed.pathname)}catch{invalid('endereço da fonte')}
  const host=parsed.hostname.toLowerCase();
  if(!/^https:\/\//i.test(raw.url)||parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.port||
     !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||isIP(host)||
     /\.(?:local|localhost|test|invalid|internal|home|lan|example|onion)$/.test(host)||
     sensitive(host.replace(/^www\./,''))||sensitive(pathname)||/[%\\<>\x60]/.test(pathname))invalid('endereço da fonte');
  parsed.search='';parsed.hash='';
  parsed.pathname=parsed.pathname.replace(/\(/g,'%28').replace(/\)/g,'%29');
  return {rule,source,url:parsed.href};
}

function createOptimizer(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS opt_rules(id TEXT PRIMARY KEY,owner TEXT NOT NULL,agent TEXT NOT NULL,code TEXT NOT NULL,family TEXT NOT NULL,rule TEXT NOT NULL,state TEXT NOT NULL,manual INTEGER NOT NULL,at INTEGER NOT NULL,source TEXT,url TEXT,UNIQUE(owner,agent,code));'+
    'CREATE INDEX IF NOT EXISTS opt_scope ON opt_rules(owner,agent,state,at DESC);'+
    'CREATE TABLE IF NOT EXISTS opt_signals(rule_id TEXT REFERENCES opt_rules(id) ON DELETE CASCADE,run TEXT REFERENCES runs(id) ON DELETE CASCADE,origin TEXT NOT NULL,fixed INTEGER NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(rule_id,run,origin));'+
    'CREATE TABLE IF NOT EXISTS opt_feedback(owner TEXT NOT NULL,run TEXT REFERENCES runs(id) ON DELETE CASCADE,agent TEXT NOT NULL,value INTEGER NOT NULL,text TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(owner,run,agent));'
  );
  const sql=q=>db.prepare(q);
  const scope=sql('SELECT r.id,r.chat,r.record FROM runs r JOIN chats c ON c.id=r.chat WHERE c.owner=? AND r.id=?');
  const find=sql('SELECT * FROM opt_rules WHERE owner=? AND agent=? AND code=?');
  const byId=sql('SELECT * FROM opt_rules WHERE owner=? AND id=?');
  const add=sql("INSERT INTO opt_rules(id,owner,agent,code,family,rule,state,manual,at,source,url) VALUES(?,?,?,?,?,?,'suggested',0,?,?,?)");
  const mark=sql('UPDATE opt_rules SET state=?,manual=?,at=? WHERE owner=? AND id=?');
  const pauseOthers=sql("UPDATE opt_rules SET state='paused',manual=1 WHERE owner=? AND agent=? AND family=? AND id<>? AND state='active'");
  const signals=sql('SELECT COUNT(DISTINCT run) AS count,MAX(fixed) AS fixed FROM opt_signals WHERE rule_id=?');
  const signal=sql('INSERT OR IGNORE INTO opt_signals VALUES(?,?,?,?,?)');
  const list=sql('SELECT p.id,p.agent,p.rule,p.state,p.at,p.source,p.url,r.id AS run,r.chat,'+
    'CASE WHEN p.url IS NOT NULL THEN 1 ELSE (SELECT COUNT(DISTINCT run) FROM opt_signals WHERE rule_id=p.id) END AS count '+
    'FROM opt_rules p LEFT JOIN runs r ON r.id=(SELECT run FROM opt_signals WHERE rule_id=p.id ORDER BY at DESC,rowid DESC LIMIT 1) '+
    'WHERE p.owner=? ORDER BY p.at DESC,p.rowid DESC');
  const votes=sql('SELECT run AS id,agent,value,text FROM opt_feedback WHERE owner=? ORDER BY at DESC,rowid DESC');
  const active=sql("SELECT rule FROM opt_rules WHERE owner=? AND agent=? AND state='active' ORDER BY at DESC,rowid DESC LIMIT 6");
  function transaction(fn) {
    db.exec('SAVEPOINT opt_write');
    try {const result=fn();db.exec('RELEASE opt_write');return result}
    catch(e){db.exec('ROLLBACK TO opt_write; RELEASE opt_write');throw e}
  }
  function targets(r) {
    if(r.state!=='done'||!Array.isArray(r.tasks))return [];
    return [...new Set(r.tasks.filter(t=>t.state==='done'&&validAgent(t.agent)&&
      (t.agent!=='Mestre'||r.tasks.length===1||t.text)).map(t=>t.agent))];
  }
  function recalculate(owner,id) {
    const p=byId.get(owner,id);
    if(!p||p.manual||p.url)return;
    const {count,fixed}=signals.get(id);
    if(!count){sql('DELETE FROM opt_rules WHERE owner=? AND id=?').run(owner,id);return}
    let state='suggested';
    if(count>=2||fixed) {
      const conflict=sql("SELECT id FROM opt_rules WHERE owner=? AND agent=? AND family=? AND state='active' AND manual=1 AND id<>?").get(owner,p.agent,p.family,id);
      if(!conflict) {state='active';pauseOthers.run(owner,p.agent,p.family,id)}
    }
    mark.run(state,0,Date.now(),owner,id);
  }
  function learn(owner,run,origin,rules,changed=new Set()) {
    for(const p of rules) {
      const row=find.get(owner,p.agent,p.code);
      const id=row?.id||randomUUID();
      if(!row)add.run(id,owner,p.agent,p.code,p.family,p.rule,Date.now(),null,null);
      if(signal.run(id,run,origin,Number(p.fixed),Date.now()).changes)changed.add(id);
    }
    for(const id of changed)recalculate(owner,id);
  }
  function observe(owner,r) {
    auth(owner);
    if(!r||r.state!=='done'||typeof r.id!=='string')return;
    const row=scope.get(owner,r.id);
    if(!row||row.chat!==r.chat)return;
    const rules=preferences(r.message,targets(r));
    if(rules.length)transaction(()=>learn(owner,r.id,'request',rules));
  }
  function feedback(owner,b) {
    if(!validAgent(b.agent)||typeof b.id!=='string'||![1,0,-1].includes(b.value))fail(400,'Escolha uma resposta e uma avaliação.');
    const row=scope.get(owner,b.id);
    if(!row||!targets(JSON.parse(row.record)).includes(b.agent))fail(404,'Resposta não encontrada.');
    const text=b.value===0?'':b.text??'';
    if(typeof text!=='string'||text.length>500)fail(400,'Use até 500 caracteres no comentário.');
    if(sensitive(text))fail(400,'Retire senhas, chaves, links e dados pessoais antes de guardar a avaliação.');
    const changed=new Set(sql("SELECT s.rule_id FROM opt_signals s JOIN opt_rules p ON p.id=s.rule_id WHERE p.owner=? AND p.agent=? AND s.run=? AND s.origin='feedback'").all(owner,b.agent,b.id).map(x=>x.rule_id));
    for (const id of changed) sql("DELETE FROM opt_signals WHERE rule_id=? AND run=? AND origin='feedback'").run(id,b.id);
    sql('DELETE FROM opt_feedback WHERE owner=? AND run=? AND agent=?').run(owner,b.id,b.agent);
    if(b.value)sql('INSERT INTO opt_feedback VALUES(?,?,?,?,?,?)').run(owner,b.id,b.agent,b.value,text.trim(),Date.now());
    learn(owner,b.id,'feedback',preferences(text,[b.agent]),changed);
  }
  function handle(owner,op,b={}) {
    auth(owner);
    if(op==='feedback')transaction(()=>feedback(owner,b||{}));
    else if(op==='learnChange')transaction(()=>{
      if(!['active','paused','dismissed'].includes(b?.state)||typeof b.id!=='string')fail(400,'Escolha uma situação válida.');
      const p=byId.get(owner,b.id);
      if(!p)fail(404,'Preferência não encontrada.');
      if(b.state==='active')pauseOthers.run(owner,p.agent,p.family,p.id);
      mark.run(b.state,1,Date.now(),owner,b.id);
    });
    else if(op!=='learning')fail(404,'Operação desconhecida.');
    return {items:list.all(owner),feedback:votes.all(owner)};
  }
  function context(owner,agent) {
    auth(owner);
    return validAgent(agent)?active.all(owner,agent).map(x=>x.rule):[];
  }
  function research(owner,agent,raw) {
    auth(owner);
    if(!validAgent(agent))fail(400,'Escolha um especialista da equipe.');
    const {rule,source,url}=safeResearch(raw);
    const code='web-'+createHash('sha256').update(normalized(rule)).digest('hex');
    const old=find.get(owner,agent,code);
    if(old&&old.state!=='suggested')fail(409,'Esta sugestão já foi avaliada. Consulte o histórico do especialista.');
    const id=old?.id||randomUUID();
    if(!old)add.run(id,owner,agent,code,code,rule,Date.now(),source,url);
    return list.all(owner).find(row=>row.id===id);
  }
  return {observe,handle,context,research};
}
module.exports={createOptimizer};
