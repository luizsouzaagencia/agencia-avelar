'use strict';

const {randomUUID,createHash}=require('node:crypto');
const {presets,settings,clean,norm,countryCode}=require('./capcut-planner.cjs');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const record=obj=>obj&&typeof obj==='object'&&!Array.isArray(obj);
const kinds={memorySave:'memory',memoryDelete:'memory',presetSave:'preset',presetDelete:'preset',referenceSave:'reference',referenceDelete:'reference'};
const fields=['brand','product','country','campaign'];
const filter=v=>Object.fromEntries(fields.map(k=>[k,k==='country'?countryCode(v[k]):clean(v[k])]));
function matches(row,ctx){
  return fields.every(k=>!row[k]||norm(row[k])===norm(ctx[k]));
}
function identity(value){
  const id=clean(value,180);
  if(!/^[\p{L}\p{N}][\p{L}\p{N}._:-]*$/u.test(id))fail('Informe o identificador válido do criativo.');
  return id;
}
function authorize(owner){
  if(typeof owner!=='string'||!owner.trim()||owner.length>256)fail('Entre na sua conta para acessar as edições.',401);
}
const measureAliases={
  spend:'investimento|valor gasto|gasto',impressions:'impressoes',reach:'alcance',frequency:'frequencia',
  cpm:'custo por mil',ctr:'taxa de cliques',cpc:'custo por clique',cpa:'custo por aquisicao|custo por resultado',
  roas:'retorno',conversions:'conversoes',playRate:'taxa de reproducao',retention3s:'retencao de tres segundos|retencao 3s|retencao 3 segundos',
  retention:'retencao|retencao de video',avgWatchTime:'tempo medio assistido|average watch time',views25:'visualizacoes 25|video25',
  views50:'visualizacoes 50|video50',views75:'visualizacoes 75|video75',views95:'visualizacoes 95|video95',
  views100:'visualizacoes completas|visualizacoes 100|completeViews',clicks:'cliques',revenue:'receita|faturamento',views3s:'reproducoes 3s'
};
const metaAliases={
  id:'creative id|criativo|id do criativo|ad id|variant id',currency:'moeda',country:'pais',brand:'marca',
  campaign:'campanha',product:'produto',period:'periodo|data|date',audience:'publico',format:'formato',
  hook:'gancho',cta:'chamada',preset:'estilo',music:'musica',captionStyle:'legenda',angle:'angulo',
  firstScene:'primeira cena',cutSeconds:'duracao media do corte',duration:'duracao'
};
const key=s=>norm(s).replace(/[\s_%.-]/g,'');
const aliases=new Map();
for(const [k,v] of Object.entries({...measureAliases,...metaAliases}))for(const name of [k,...v.split('|')])aliases.set(key(name),k);
const counters=['impressions','clicks','reach','views3s','views25','views50','views75','views95','views100'];
const rates=['ctr','retention','retention3s','playRate'];
const lower=['cpa','cpc','cpm'];
const numeric=(k,v)=>{
  if(typeof v==='string'){
    v=v.trim();
    if(rates.includes(k))v=v.replace(/%$/,'').trim();
    if(!/^\d+(?:[.,]\d+)?$/.test(v))fail('Confira o valor de '+k+'. Use números sem separador de milhar.');
    v=Number(v.replace(',','.'));
  }
  if(!Number.isFinite(v)||v<0||v>1e12||(rates.includes(k)&&v>100)||(counters.includes(k)&&!Number.isInteger(v)))fail('Valor inválido em '+k+'.');
  return v;
};
function parseCsv(data){
  const delimiter=data.match(/[;,\t]/)?.[0];
  if(!delimiter)fail('Inclua cabeçalho com id e pelo menos uma métrica.');
  let header,line=[],value='',quoted=false,closed=false;
  const rows=[];
  function field(){
    if(line.length>=60)fail('CSV com colunas em excesso.');
    line.push(value.trim()); value=''; closed=false;
  }
  function row(){
    field();
    if(line.length>1||line[0]){
      if(!header){
        if(line.some(s=>!s)||new Set(line).size!==line.length)fail('Cabeçalho inválido.');
        header=line;
      }else{
        if(line.length!==header.length)fail('Quantidade de campos inválida na linha '+(rows.length+2)+'.');
        rows.push(Object.fromEntries(header.map((name,i)=>[name,line[i]])));
        if(rows.length>1000)fail('Importe até 1.000 registros por vez.');
      }
    }
    line=[];
  }
  for(let i=0;i<data.length;i++){
    const c=data[i];
    if(quoted){
      if(c!=='"')value+=c;
      else if(data[i+1]==='"'){i++;value+='"';}
      else {quoted=false;closed=true;}
    }else if(c===delimiter)field();
    else if(c==='\r'||c==='\n'){row();if(c==='\r'&&data[i+1]==='\n')i++;}
    else if(closed){if(c!==' ')fail('Aspas inválidas no CSV.');}
    else if(c==='"'){if(value.trim())fail('Aspas inválidas no CSV.');quoted=true;}
    else value+=c;
  }
  if(quoted)fail('Aspas abertas no CSV.');
  row();
  return rows;
}
function readRows(data){
  if(data==null||Buffer.byteLength(typeof data==='string'?data:JSON.stringify(data))>262144)fail('Envie um CSV ou JSON de até 256 KiB.');
  if(typeof data==='string'){
    data=data.trim().replace(/^\ufeff/,'');
    if(/^[\[{]/.test(data)){
      try{data=JSON.parse(data);}catch{fail('Confira o arquivo JSON.');}
    }else data=parseCsv(data);
  }
  const rows=Array.isArray(data)?data:data?.rows;
  if(!Array.isArray(rows)||!rows.length||rows.length>1000)fail('Importe entre 1 e 1.000 linhas.');
  return rows.map((item,i)=>{
    if(!record(item))fail('Confira a linha '+(i+1)+'.');
    const seen=new Set(),result={};
    for(const [raw,v] of Object.entries(item)){
      const k=aliases.get(key(raw));
      if(!k||seen.has(k))fail('Coluna desconhecida ou repetida na linha '+(i+1)+'.');
      seen.add(k);
      if(v==null||v==='')continue;
      if(Object.hasOwn(measureAliases,k)||k==='cutSeconds'||k==='duration')result[k]=numeric(k,v);
      else if(k==='country')result[k]=countryCode(v);
      else if(k==='id')result[k]=identity(v);
      else if(k==='currency'){
        if(typeof v!=='string'||!/^[A-Za-z]{3}$/.test(v))fail('Use o código de moeda com três letras.');
        result[k]=v.toUpperCase();
      }else result[k]=clean(v,['hook','cta','firstScene'].includes(k)?200:100);
    }
    if(!result.id||!Object.keys(measureAliases).some(k=>result[k]!=null))fail('Inclua id e pelo menos uma métrica em cada linha.');
    return result;
  });
}
function derive(row){
  const metric=(name,num,den,scale=1)=>{
    if(row[name]==null&&row[num]!=null&&row[den]>0)row[name]=Math.round(row[num]/row[den]*scale*10000)/10000;
  };
  metric('frequency','impressions','reach');
  metric('cpm','spend','impressions',1000);
  metric('ctr','clicks','impressions',100);
  metric('cpc','spend','clicks');
  metric('cpa','spend','conversions');
  metric('roas','revenue','spend');
  // "Retenção de 3 s" varia de denominador por plataforma, só exibimos a taxa informada.
  return row;
}
function createMemory(db){
  db.exec('CREATE TABLE IF NOT EXISTS capcut_notes(owner TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(owner,kind,id));'+
    'CREATE INDEX IF NOT EXISTS capcut_notes_order ON capcut_notes(owner,kind,updated DESC);'+
    'CREATE TABLE IF NOT EXISTS capcut_variants(owner TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,id));'+
    'CREATE TABLE IF NOT EXISTS capcut_results(owner TEXT NOT NULL, rowkey TEXT NOT NULL, variant TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,rowkey));'+
    'CREATE INDEX IF NOT EXISTS capcut_variant_result ON capcut_results(owner,variant);');
  const notes=db.prepare('SELECT body FROM capcut_notes WHERE owner=? AND kind=? ORDER BY updated DESC,rowid DESC');
  const selected=db.prepare('SELECT body FROM capcut_notes WHERE owner=? AND kind=? AND id=?');
  const upsert=db.prepare('INSERT INTO capcut_notes(owner,kind,id,body,updated) VALUES(?,?,?,?,?) ON CONFLICT(owner,kind,id) DO UPDATE SET body=excluded.body,updated=excluded.updated');
  const erase=db.prepare('DELETE FROM capcut_notes WHERE owner=? AND kind=? AND id=?');
  const total=db.prepare('SELECT COUNT(*) AS n FROM capcut_results WHERE owner=?');
  const write=db.prepare('INSERT INTO capcut_results(owner,rowkey,variant,body) VALUES(?,?,?,?) ON CONFLICT(owner,rowkey) DO UPDATE SET body=excluded.body');
  const archive=db.prepare('INSERT INTO capcut_variants(owner,id,body) VALUES(?,?,?) ON CONFLICT(owner,id) DO UPDATE SET body=excluded.body');
  const results=db.prepare('SELECT r.body AS metrics,v.body AS creative FROM capcut_results r LEFT JOIN capcut_variants v ON v.owner=r.owner AND v.id=r.variant WHERE r.owner=? ORDER BY r.rowid DESC');
  const list=(owner,kind)=>notes.all(owner,kind).map(x=>JSON.parse(x.body));
  const library=owner=>({memories:list(owner,'memory'),presets:[...presets,...list(owner,'preset')],references:list(owner,'reference'),metricsCount:total.get(owner).n});
  function save(owner,kind,body){
    const now=Date.now(),id=clean(body.id,64)||randomUUID();
    const old=selected.get(owner,kind,id);
    if(body.id&&!old)fail('Registro não encontrado.',404);
    const prior=old?JSON.parse(old.body):{};
    const all=list(owner,kind);
    if(!old&&all.length>=500)fail('Limite de 500 itens nesta coleção. Apague um item antigo para continuar.');
    const value={...prior,...body};
    const name=clean(value.name,90);
    const ctx=filter(value);
    let row;
    if(kind==='preset'){
      if(!name)fail('Dê um nome ao preset.');
      if([...presets,...all].some(p=>p.id!==id&&norm(p.name)===norm(name)))fail('Escolha outro nome para o preset.');
      const base=body.base||(!old&&presets[0].name);
      const item=base?[...presets,...all].find(p=>p.id===base||norm(p.name)===norm(base)):prior;
      if(!item)fail('Preset de origem não encontrado.');
      row={...item,...settings(body.settings,true),...ctx,id,name,custom:true};
    }else{
      const scope=kind==='reference'?'reference':value.scope;
      if(kind==='reference'&&!name)fail('Nomeie a referência aprovada.');
      if(kind==='memory'){
        if(!['global',...fields].includes(scope)||scope!=='global'&&!ctx[scope])fail('Informe o contexto desta preferência.');
        // A marca pode restringir uma regra de produto ou campanha. País é independente.
        for(const k of fields)if(k!==scope&&!(k==='brand'&&['product','campaign'].includes(scope))&&!(k==='product'&&scope==='campaign'))ctx[k]='';
      }
      const note=clean(value.note,1200);
      const prefs=settings(value.settings);
      if(!note&&!Object.keys(prefs).length)fail('Informe uma preferência ou configuração.');
      row={id,name,scope,...ctx,note,settings:prefs,projectId:clean(value.projectId,180),
        effect:clean(value.effect),reason:clean(value.reason,500),alternative:clean(value.alternative,180)};
    }
    row.updatedAt=now;
    upsert.run(owner,kind,id,JSON.stringify(row),now);
    return {...library(owner),saved:row};
  }
  function transaction(work){
    db.exec('SAVEPOINT capcut_memory_write');
    try{const result=work();db.exec('RELEASE capcut_memory_write');return result;}
    catch(error){db.exec('ROLLBACK TO capcut_memory_write; RELEASE capcut_memory_write');throw error;}
  }
  function importMetrics(owner,data){
    const rows=readRows(data),seen=new Set();
    return transaction(()=>{
      for(const row of rows){
        const meta=['id','country','currency','format','campaign','period','audience'].map(k=>norm(row[k]));
        const hash=createHash('sha256').update(JSON.stringify(meta)).digest('hex');
        if(seen.has(hash))fail('Há linhas duplicadas. Diferencie período, público, campanha ou formato.');
        seen.add(hash);
        write.run(owner,hash,row.id,JSON.stringify(row));
      }
      return {imported:rows.length,metricsCount:total.get(owner).n};
    });
  }
  function query(owner,body){
    const ctx=filter(body);
    const metric=aliases.get(key(body.metric||'roas'));
    if(!Object.hasOwn(measureAliases,metric))fail('Métrica de comparação inválida.');
    for(const k of ['period','audience','currency','format','preset','id'])if(body[k])ctx[k]=clean(body[k],180);
    const rows=[];
    for(const pair of results.iterate(owner)){
      const creative=pair.creative?JSON.parse(pair.creative):null;
      const row={...creative,...JSON.parse(pair.metrics),linked:Boolean(creative)};
      if(Object.keys(ctx).some(k=>ctx[k]&&norm(ctx[k])!==norm(row[k])))continue;
      rows.push(derive(row));
    }
    const direction=lower.includes(metric)?1:-1;
    rows.sort((a,b)=>a[metric]==null?Number(b[metric]!=null):b[metric]==null?-1:direction*(a[metric]-b[metric]));
    const measured=rows.filter(r=>r[metric]!=null);
    const mixed=['period','audience','currency','campaign','country','format'].some(k=>new Set(measured.map(r=>norm(r[k]))).size>1);
    const thin=measured.some(r=>!(r.impressions>=1000)||!(r.spend>0)||!r.period||!r.audience||!r.currency);
    const notes=['Compare investimento, público, período e amostra. Uma associação não comprova causa.'];
    if(thin)notes.unshift('Amostra pequena ou contexto incompleto.');
    if(mixed)notes.unshift('Há recortes distintos. Filtre os resultados antes de comparar.');
    let summary='Nenhum resultado para estes filtros.';
    if(rows.length)summary=measured.length?measured.length+' de '+rows.length+' registros com '+metric+'. '+notes.join(' '):'Faltam dados para calcular '+metric+'.';
    return {metric,total:rows.length,measured:measured.length,rows:rows.slice(0,200),summary,mixed,thin};
  }
  function register(owner,project){
    authorize(owner);
    if(!record(project)||!record(project.plan))fail('Informe o plano da edição.');
    const p=project.plan,ctx=filter({...p,...project});
    const projectId=identity(project.id);
    const variants=p.variants?.length?p.variants:project.variants;
    if(!Array.isArray(variants)||variants.length>10||!variants.length)fail('Confira as variantes do projeto.');
    return transaction(()=>{
      for(const v of variants){
        const preset=v.preset||p.preset||{};
        const item={...ctx,projectId,id:identity(v.id),hook:v.hook,cta:v.cta,angle:v.angle,firstScene:v.firstScene,
          duration:p.duration,language:p.language,format:p.formats?.[0],formats:p.formats,
          preset:preset.name,pace:preset.pace,cutSeconds:preset.cutSeconds,music:preset.music,
          captionStyle:p.captions?preset.captionStyle:'',createdAt:project.createdAt||Date.now()};
        archive.run(owner,item.id,JSON.stringify(item));
      }
      return {registered:variants.length};
    });
  }
  function recall(owner,input={}){
    authorize(owner);
    const ctx=filter(input),n=norm(clean(input.message,Infinity));
    const specificity=['global','country','brand','product','campaign'];
    const memories=list(owner,'memory').filter(m=>matches(m,ctx)).reverse()
      .sort((a,b)=>specificity.indexOf(a.scope)-specificity.indexOf(b.scope));
    const prefs=Object.assign({},...memories.map(m=>m.settings));
    const notes=memories.filter(m=>m.note).slice(-12).map(m=>m.note);
    const custom=list(owner,'preset').filter(m=>matches(m,ctx));
    const refs=list(owner,'reference');
    let reference=null;
    if(input.referenceId||/\b(?:referencia|aprovad\w*|aprovamos|aquele estilo|mesmo estilo|criativo de referencia)\b/.test(n)){
      const candidates=refs.filter(r=>{
        if(input.referenceId)return r.id===input.referenceId;
        return fields.every(k=>!r[k]||!ctx[k]||norm(ctx[k])===norm(r[k]));
      }).map(r=>{
        const score=(n.includes(norm(r.name))?100:0)+fields.reduce((sum,k)=>sum+(r[k]&&norm(ctx[k])===norm(r[k])?5:r[k]&&n.includes(norm(r[k]))?10:0),0);
        return {r,score};
      }).filter(x=>input.referenceId||x.score>0||fields.every(k=>!x.r[k])).sort((a,b)=>b.score-a.score);
      if(input.referenceId&&!candidates.length)fail('Referência não encontrada.',404);
      if(candidates.length>1&&candidates[0].score===candidates[1].score)fail('Há várias referências aprovadas. Informe o nome da referência.');
      reference=candidates[0]?.r||null;
    }
    let best=null,performanceNote='';
    if(/\b(?:melhor(?:es)? (?:desempenho|performance|cpa|roas|gancho|criativo)|vencedor\w*)/.test(n)){
      const metric=/\bcpa\b/.test(n)?'cpa':/\bctr\b/.test(n)?'ctr':/retencao/.test(n)?'retention3s':'roas';
      const q=query(owner,{...ctx,metric});
      performanceNote=q.summary;
      const top=q.rows[0];
      if(top?.linked&&q.measured>1&&!q.mixed&&!q.thin&&q.rows[1][metric]!==top[metric])
        best={id:top.id,angle:top.angle,preset:top.preset};
      if(best&&!prefs.preset)prefs.preset=best.preset;
      if(!best)performanceNote='Não foi possível selecionar um criativo de referência. '+performanceNote;
      notes.push(performanceNote);
    }
    return {notes,settings:prefs,presets:custom,reference,best,performanceNote};
  }
  function handle(owner,body){
    authorize(owner);
    if(!record(body)||typeof body.action!=='string')fail('Ação inválida.');
    switch(body.action){
      case 'memoryList':return library(owner);
      case 'performanceQuery':return query(owner,body);
      case 'performanceImport':return importMetrics(owner,body.data);
    }
    if(!Object.hasOwn(kinds,body.action))fail('Ação desconhecida.');
    const kind=kinds[body.action];
    if(body.action.endsWith('Delete')){
      if(!erase.run(owner,kind,clean(body.id,64)).changes)fail('Registro não encontrado.',404);
      return library(owner);
    }
    return save(owner,kind,body);
  }
  return {handle,recall,register};
}
module.exports={createMemory};
