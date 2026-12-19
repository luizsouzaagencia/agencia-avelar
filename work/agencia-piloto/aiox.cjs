'use strict';

// Dados estáticos extraídos dos perfis Codex da SynkraAI. Nada da inicialização,
// dos scripts ou das permissões do framework é carregado no serviço do Órbita.
const {agents,tasks,workflows,source}=require('./aiox-roles.json');
const roles=Object.freeze(Object.keys(agents));
const aliases=new Map(roles.map(id=>[id,id]));
aliases.set('ux','ux-design-expert').set('data','data-engineer').set('squad','squad-creator');
for(const id of roles)if(id!=='aiox-master')aliases.set('aiox-'+id,id);
// As aspas, referências e exclusões do briefing não são pedidos adicionais.
const normalize=focus=>String(focus??'')
  .replace(/`[^`]*`|"[^"]*"|“[^”]*”|https?:\/\/\S+/gi,' ')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/\b(?:sem|nao) (?:quero (?:que )?)?(?:(?:acione?|acionar|chamar?|chame|use|usar|utilizar|utilize|inclua|incluir|envolver|envolva|convocar|convoque) )?(?:(?:o|a|agente) )*(@[a-z0-9-]+|aiox(?:-core)?)\b/g,' ');
function mentions(s){
  const ids=[];
  for(const [,alias] of s.matchAll(/(?:^|[\s([,;:])@([a-z0-9_-]+)(?![\w-]|\.[a-z])/g)){
    const id=aliases.get(alias);
    if(id&&!ids.includes(id))ids.push(id);
  }
  return ids;
}
// Só o nome ou uma menção explícita dá prioridade sobre os demais agentes.
// "dev", "story", "teste" e "design" sozinhos seguem no roteamento do Mestre.
function requested(focus){
  const s=normalize(focus);
  return mentions(s).length>0 || /(?:^|[\s([,;:])@?aiox(?:-core)?(?=$|[\s)\],;:!?]|\.(?!\w))/.test(s);
}

const routes=[
  ['squad-creator',/\b(?:squad\w*|equipe de agentes|time de agentes)\b/],
  ['devops',/\b(?:devops|ci[ /-]?cd|github actions|release|deploy|pre-push|pipeline de entrega)\b/],
  ['po',/\b(?:po|product owner|backlog|criterios de aceite|valid\w* (?:a |uma )?(?:historia|story))\b/],
  ['sm',/\b(?:sm|scrum master|sprint|user stor(?:y|ies)|stor(?:y|ies)|historias? de usuario)\b/],
  ['pm',/\b(?:pm|product manager|prd|epico|mvp|roadmap|requisitos|especificacao de produto)\b/],
  ['analyst',/\b(?:analyst|analista|pesquis\w*|mercado|concorr\w*|brainstorm\w*)\b/],
  ['qa',/\b(?:qa|testar|testes?|valide|quality gate|regressao|revisao de codigo)\b/],
  ['data-engineer',/\b(?:data-engineer|banco de dados|modelagem (?:de|do) (?:banco|dados)|engenharia de dados|sql|postgres\w*|schema|rls|migrac\w*|tabelas?)\b/],
  ['ux-design-expert',/\b(?:ux|ui|wireframes?|design system|acessibilidade|prototipo|usabilidade)\b/],
  ['architect',/\b(?:architect|arquitet\w*|complexidade|estrutura do projeto|plano de implementacao)\b/],
  ['dev',/\b(?:dev|desenvolv\w*|implement\w*|codigo|bug\w*|corrij\w*|refator\w*|program\w*)\b/]
];
// Subconjunto de comandos upstream. Funcionam como seletores, nunca como shell.
const commands=new Map(roles.flatMap(id=>agents[id].commands.map(cmd=>[cmd,id])));
// Cada fluxo adota os papéis da sequência original e somente os procedimentos
// úteis à execução no painel, sem criar processos ou simular outras sessões.
const procedures={
  'story-development-cycle':['create-next-story','validate-next-story','dev-develop-story','qa-review-story','qa-gate'],
  'spec-pipeline':['spec-gather-requirements','spec-assess-complexity','spec-research-dependencies','spec-write-spec','spec-critique','plan-create-implementation'],
  'qa-loop':['qa-review-story','qa-create-fix-request','apply-qa-fixes','qa-run-tests','qa-gate'],
  'design-system-build-quality':['build-component','generate-documentation','calculate-roi'],
  'brownfield-discovery':['analyze-project-structure','security-audit','ux-create-wireframe','architect-analyze-impact','qa-review-story','brownfield-create-epic']
};
const flows={
  'story-development-cycle':[/\bciclo (?:completo |de desenvolvimento )?(?:da |de |do )?(?:historia|story)\b/,
    'Prepare uma história delimitada, valide os dez critérios, implemente o escopo aprovado e confira a entrega. Devolva lacunas ao planejamento e defeitos à implementação.'],
  'spec-pipeline':[/\b(?:pipeline de especificacao|dos requisitos ao plano)\b/,
    'Levante requisitos, classifique a complexidade e escreva uma especificação rastreável. Em casos simples basta a revisão. Nos demais investigue dependências e planeje. Se for complexo, revise novamente após ajustar.'],
  'qa-loop':[/\b(?:ciclo de (?:qa|testes e correcoes)|revise corrija e reteste)\b/,
    'Revise a versão atual, documente falhas reproduzíveis, corrija apenas o autorizado e reteste. Encerre com aprovação ou bloqueio fundamentado, no máximo cinco iterações.'],
  'design-system-build-quality':[/\b(?:qualidade do design system|pipeline de design system)\b/,
    'Confira componentes, documentação e acessibilidade WCAG AA. Só calcule economia de reuso com medidas confiáveis.'],
  'brownfield-discovery':[/\b(?:divida tecnica|diagnostico do sistema existente)\b/,
    'Levante arquitetura, banco e interface. Consolide as evidências, avalie riscos e produza diagnóstico priorizado, impacto no negócio e próximos incrementos.']
};

function chooseTasks(id,s){
  const menu=agents[id].tasks;
  const named=menu.find(t=>s.includes('*'+t));
  if(named)return [named];
  switch(id){
    case 'aiox-master':
      return /valid\w* (?:os )?agentes|validate-agents/.test(s)?['validate-agents']:
        /validate-workflow|valid\w* (?:o )?fluxo/.test(s)?['validate-workflow']:menu.slice(0,2);
    case 'analyst':
      return [/brainstorm|ideias/.test(s)?'facilitate-brainstorming-session':
        /dependencia|research-deps/.test(s)?'spec-research-dependencies':'create-deep-research-prompt'];
    case 'architect':
      return /complexidade|assess-complexity/.test(s)?['spec-assess-complexity']:
        /estrutura do projeto|analyze-project-structure/.test(s)?['analyze-project-structure']:
        ['architect-analyze-impact','plan-create-implementation'];
    case 'data-engineer':
      return /query|consultas?|indices?|desempenho|performance/.test(s)?['analyze-performance']:
        /rls|permiss|security-audit/.test(s)?['security-audit','db-smoke-test']:
        /migrac|migrat|dry-run/.test(s)?['db-dry-run','db-smoke-test']:['db-domain-modeling','db-smoke-test'];
    case 'dev':
      return [/refator|qualidade de codigo/.test(s)?'dev-improve-code-quality':
        /desempenho|performance|lentidao/.test(s)?'dev-optimize-performance':
        /bug|corrij|correc|qa-fixes|fix-qa/.test(s)?'apply-qa-fixes':'dev-develop-story'];
    case 'devops':
      return /ci[ /-]?cd|configure-ci|github actions/.test(s)?['ci-cd-configuration','github-devops-pre-push-quality-gate']:
        ['github-devops-pre-push-quality-gate','release-management'];
    case 'pm':return /epic/.test(s)?['brownfield-create-epic']:menu.slice(0,2);
    case 'po':return [/backlog/.test(s)?'po-manage-story-backlog':/encerr|close-story/.test(s)?'po-close-story':'validate-next-story'];
    case 'qa':
      return /critique-spec|especificacao/.test(s)?['spec-critique']:
        /create-fix-request/.test(s)?['qa-create-fix-request']:
        /revis|review|gate/.test(s)?['qa-review-story','qa-gate']:['qa-test-design','qa-run-tests','qa-gate'];
    case 'sm':return /desvio|mudanca de escopo/.test(s)?['correct-course']:menu.slice(0,2);
    case 'squad-creator':return /valid\w* (?:o )?squad|validate-squad/.test(s)?['squad-creator-validate']:menu.slice();
    case 'ux-design-expert':
      return /calculate-roi|economia/.test(s)?['calculate-roi']:
        /wireframe/.test(s)?['ux-create-wireframe']:
        /\*document/.test(s)?['generate-documentation']:
        /design system|component|\*(?:setup|build|a11y-check)/.test(s)?['setup-design-system','build-component']:menu.slice(0,2);
  }
}
function inferRole(s){
  // O entregável inicial prevalece sobre os termos do contexto, por exemplo
  // o plano de testes de uma história de usuário pertence ao perfil de QA.
  let best=Infinity, role;
  for(const [id,re] of routes){
    const index=s.search(re);
    if(index>=0&&index<best){best=index;role=id;}
  }
  return role;
}
function select(focus){
  const s=normalize(focus);
  const workflow=Object.keys(flows).find(key=>s.includes(key)||flows[key][0].test(s))||null;
  const ids=mentions(s);
  if(!ids.length){
    const command=[...s.matchAll(/(?:^|\s)\*([a-z0-9-]+)\b/g)].map(m=>commands.get(m[1])).find(Boolean);
    const direct=/\baiox[\s:,-]+([a-z-]+)\b/.exec(s)?.[1];
    const forced=aliases.get(direct)||command||(workflow?'aiox-master':null);
    if(forced)ids.push(forced);
    else{
      // "Planeje a arquitetura. Inclua três testes" pede as duas competências.
      // A simples menção de um ambiente de testes não cria uma segunda etapa.
      const parts=s.split(/(?:\s+(?:e|depois|em seguida)\s+|[.,;!?]\s+)(?=(?:(?:crie|monte|prepare|faca|inclua|adicione|defina|escreva|proponha|liste|descreva|entregue)\s+)?(?:(?:um|uma|os?|as?|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|\d+)\s+){0,2}(?:plano de testes|(?:casos? de |cenarios? de )?testes?|prd|arquitetura|backlog|wireframes?|historias? de usuario)\b)/);
      ids.push(...new Set(parts.map(inferRole).filter(Boolean)));
      if(!ids.length)ids.push('aiox-master');
    }
  }
  const id=ids[0],{name,title}=agents[id];
  const selected=workflow?[...procedures[workflow]]:ids.flatMap(role=>chooseTasks(role,s).slice(0,ids.length>3?1:3));
  return {id,ids,name,title,tasks:selected,workflow};
}
function instructions(focus){
  const {ids,workflow,tasks:chosen}=select(focus);
  const lines=['AIOX no Órbita. Aplique apenas os papéis selecionados e entregue o resultado em português.'];
  const participants=new Set(ids);
  if(workflow){
    const order=workflows[workflow].steps.map(step=>step.role);
    for(const role of order)participants.add(role);
    lines.push('Fluxo '+workflow+' ('+order.map(role=>'@'+role).join(' → ')+'). '+flows[workflow][1]);
  }
  for(const id of participants)lines.push('@'+id+' · '+agents[id].name+' · '+agents[id].title);
  for(const task of chosen)lines.push('['+task+'] '+tasks[task].guide);
  lines.push('Os papéis orientam este pedido. Não alegue chamadas, acessos ou testes sem evidências. Respeite o escopo e as ferramentas do Órbita. Não publique, faça push ou altere produção por causa de um comando de perfil.');
  return lines.join('\n');
}
module.exports={instructions,requested,select,roles,source};
