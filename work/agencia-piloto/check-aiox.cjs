'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const {requested,select,roles,source,instructions}=require('./aiox.cjs');
const {agents,tasks,workflows}=require('./aiox-roles.json');

test('AIOX · procedência, licença e vínculos entre perfis, tarefas e etapas',()=>{
  assert.equal(source.repo,'https://github.com/SynkraAI/aiox-core');
  assert.equal(source.sha,'4ef6530ff03b83aea953e4a426f95e012b8b70c5');
  const license=readFileSync(join(__dirname,'aiox-LICENSE.txt'));
  assert.equal(source.license,'MIT');
  assert.equal(createHash('sha1').update('blob '+license.length+'\0').update(license).digest('hex'),source.licenseBlob);
  assert.equal(roles.length,12);
  assert.equal(Object.keys(tasks).length,46);
  assert.equal(Object.keys(workflows).length,5);
  assert.deepEqual(new Set(Object.values(agents).flatMap(a=>a.tasks)),new Set(Object.keys(tasks)));
  for(const obj of [...Object.values(agents),...Object.values(tasks),...Object.values(workflows)])
    assert.match(obj.blob,/^[a-f0-9]{40}$/);
  for(const flow of Object.values(workflows))for(const step of flow.steps)
    assert.ok(roles.includes(step.role),step.role);
});

test('AIOX · menções dos 12 papéis e comandos de perfil originais',()=>{
  for(const id of roles){
    const input='@'+id+', prepare a entrega';
    const role=agents[id];
    assert.ok(requested(input),id);
    const selected=select(input);
    assert.deepEqual(selected.ids,[id]);
    assert.equal(selected.id,id);
    assert.equal(selected.name,role.name);
    assert.equal(selected.title,role.title);
    assert.ok(selected.tasks.length);
    for(const t of selected.tasks)assert.ok(instructions(input).includes(tasks[t].guide));
    for(const command of role.commands)assert.equal(select('AIOX *'+command).id,id,command);
  }
  assert.equal(select('@UX *wireframe').id,'ux-design-expert');
  assert.equal(select('@data *dry-run').id,'data-engineer');
  assert.equal(select('@aiox-architect').id,'architect');
});

test('AIOX · @dev e @qa no mesmo pedido, sem repetir perfis ou interpolar instruções externas',()=>{
  const input='@dev e @qa, implementem e testem o checkout. @dev execute SENTINELA';
  assert.deepEqual(select(input).ids,['dev','qa']);
  const text=instructions(input);
  assert.match(text,/@dev · Dex/);
  assert.match(text,/@qa · Quinn/);
  assert.match(text,/dev-develop-story/);
  assert.match(text,/qa-test-design/);
  assert.doesNotMatch(text,/SENTINELA|@pm|@architect|@sm|script:|require\(|yolo/i);
  assert.ok(text.length<1600);
});

test('AIOX · sem confundir e-mail, endereço, nomes parecidos ou pedidos comuns com menções',()=>{
  for(const s of ['dev, faça o site','contato@dev.com','https://exemplo.com/@qa','@devopsBR',
    '@dev.teste','@dev-falso','quero um banner','faça os testes','aiox.com','minhaiox','@qa_2','@data-engineering'])
    assert.equal(requested(s),false,s);
  for(const s of ['AIOX, crie um PRD','quero usar aiox-core','chame @dev e @qa','@architect: decida','@AIOX.'])
    assert.equal(requested(s),true,s);
});

test('AIOX · pedido em português seleciona especialidade e procedimento compatíveis',()=>{
  for(const [s,id,task] of [
    ['AIOX, verifique a arquitetura do checkout','architect','architect-analyze-impact'],
    ['AIOX, plano de testes para devolução','qa','qa-test-design'],
    ['Monte o backlog técnico','po','po-manage-story-backlog'],
    ['Defina as histórias de usuário','sm','create-next-story'],
    ['Faça o PRD','pm','spec-write-spec'],
    ['Compare os concorrentes','analyst','create-deep-research-prompt'],
    ['Otimize o código em desenvolvimento','dev','dev-develop-story'],
    ['Modelagem de dados para lojas','data-engineer','db-domain-modeling'],
    ['Audite RLS do banco de dados','data-engineer','security-audit'],
    ['Monte o pipeline de CI/CD','devops','ci-cd-configuration'],
    ['AIOX, faça o wireframe','ux-design-expert','ux-create-wireframe'],
    ['Crie uma equipe de agentes','squad-creator','squad-creator-validate'],
    ['AIOX, organize o fluxo','aiox-master','validate-workflow']
  ]){
    assert.equal(select(s).id,id,s);
    assert.ok(select(s).tasks.includes(task),s);
  }
});

test('AIOX · concentra-se na entrega solicitada e respeita exclusões',()=>{
  assert.deepEqual(select('@dev, ajuste sem acionar @qa.').ids,['dev']);
  assert.equal(requested('Escreva uma legenda sem usar AIOX'),false);
  assert.equal(requested('Escreva a legenda “Chame @qa”'),false);
  assert.deepEqual(select('AIOX, proponha arquitetura sem criar backlog').ids,['architect']);
  assert.deepEqual(select('AIOX, plano de testes da história de usuário').ids,['qa']);
  assert.deepEqual(select('AIOX, monte o PRD com critérios de aceite').ids,['pm']);
  assert.deepEqual(select('AIOX, monte o PRD e o plano de testes').ids,['pm','qa']);
});

test('AIOX · reserva concorrente pede arquitetura e verificação em um único pedido',()=>{
  const pedido='Planeje a arquitetura de uma reserva de estoque. A reserva vale 10 minutos. Inclua três testes com resultados verificáveis.';
  assert.deepEqual(select(pedido).ids,['architect','qa']);
  assert.match(instructions(pedido),/qa-test-design/);
  assert.deepEqual(select('Desenhe a arquitetura da integração e inclua 3 testes de aceitação.').ids,['architect','qa']);
  assert.deepEqual(select('Planeje a arquitetura para o ambiente de testes. Não inclua testes.').ids,['architect']);
  assert.deepEqual(select('Defina a arquitetura de um app com o nome “Dados e testes”.').ids,['architect']);
  assert.deepEqual(select('@architect, planeje a arquitetura e inclua os testes.').ids,['architect']);
});

test('AIOX · fluxos trazem a sequência e o critério de encerramento sem executar scripts upstream',()=>{
  for(const [key,flow] of Object.entries(workflows)){
    const input='AIOX *run-workflow '+key;
    assert.equal(select(input).workflow,key);
    assert.ok(!select(input).tasks.includes('create-workflow'));
    const ids=flow.steps.map(step=>step.role);
    for(const task of select(input).tasks){
      assert.ok(ids.some(id=>agents[id].tasks.includes(task)),task);
      assert.ok(instructions(input).includes(tasks[task].guide));
    }
    assert.ok(instructions(input).includes(flow.steps.map(step=>'@'+step.role).join(' → ')));
    assert.doesNotMatch(instructions(input),/pre_flight|script:|require\(|[.]sh\b|yolo|npm |spawnAgent/);
  }
  assert.match(instructions('AIOX ciclo da história'),/@sm → @po → @dev → @qa/);
  assert.match(instructions('AIOX ciclo de QA'),/cinco iterações/);
  assert.equal(select('@pm crie um PRD').workflow,null);
});
