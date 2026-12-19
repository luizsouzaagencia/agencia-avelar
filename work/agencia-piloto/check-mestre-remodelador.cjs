'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {agents,plan,needsRouting,routingPrompt,instructions,isMining}=require('./mestre.cjs');
const name='Remodelador de Ofertas';
const auto=(message,options={})=>plan({agent:'Automático',message,...options}).tasks;
const names=tasks=>tasks.map(t=>t.agent);
const namedRequest='então manda os agentes  remodelarem o Receitas Sem Pensar com essa ideia do Semana no Prato. Quero a oferta bem melhor que a original, com a página de vendas e os criativos prontos lá no painel';

test('Automático · usa a oferta escolhida, entrega a página e aciona os criativos após a proposta',()=>{
  const tasks=auto(namedRequest,{lastAgent:'Produto e oferta'});
  assert.deepEqual(names(tasks),[name,'Página de vendas']);
  assert.match(tasks[0].segment,/Receitas Sem Pensar com essa ideia do Semana no Prato/);
  assert.match(tasks[1].segment,/página de vendas/);
  assert.ok(tasks.every(t=>t.command===namedRequest));
  assert.equal(require('./remodelador-criativos.cjs').automatic(namedRequest,'Automático'),true);
  assert.equal(needsRouting({message:namedRequest}),false);
  const direct='Remodelem o Receitas Sem Pensar com essa ideia do Semana no Prato';
  for(const suffix of ['. Quero a página de vendas e os criativos.', ' com a página de vendas e os criativos.']){
    assert.deepEqual(names(auto(direct+suffix)),[name,'Página de vendas']);
  }
});

test('Automático · código da página de vendas retoma a entrega no agente de páginas',()=>{
  const message='quero a pagina funcional em codigo.';
  assert.deepEqual(names(auto(message,{previousRequest:namedRequest,lastAgent:'Design'})),['Página de vendas']);
  assert.deepEqual(names(auto(message,{previousRequest:'Cadê a página?',lastAgent:'Página de vendas'})),['Página de vendas']);
  assert.deepEqual(names(auto(message,{previousRequest:'Faça um sistema de pagamentos',lastAgent:'Desenvolvimento'})),['Desenvolvimento']);
  assert.deepEqual(names(auto(message,{agent:'Desenvolvimento',previousRequest:namedRequest})),['Desenvolvimento']);
  for(const order of ['Crie a página remodelada','Crie aqui a página remodelada','Gere a página remodelada com mockup do produto'])
    assert.deepEqual(names(auto(order)),['Página de vendas']);
});

test('Automático · o mockup já anexado e as instruções de entrega em HTML acompanham a mesma página',()=>{
  const message='Crie a página de vendas remodelada completa de Semana no Prato para o painel. Use como mockup principal a amostra original do kit em anexo. Mantenha os criativos que o Design já entregou. Mostre como o frango de segunda vira o wrap de terça e como a lista muda quando surge um jantar fora. Entregue a página em HTML responsivo com demonstração que funcione na prévia, dúvidas e seção de oferta. Ainda não definimos preço ou checkout. É uma prévia privada.';
  const tasks=auto(message,{hasImages:true});
  assert.deepEqual(names(tasks),['Página de vendas']);
  assert.equal(tasks[0].command,message);
  assert.deepEqual(names(auto(message+' Depois escreva uma legenda separada para o Instagram.')),['Página de vendas','Copy']);
});

test('Automático · o acervo é referência para uma única remodelação',()=>{
  for(const message of [
    'Remodele a oferta minerada (ID 123456) para a nossa marca.',
    'Remodele a oferta minerada “200 pequenos-almoços” para o mercado brasileiro.',
    'Remodele a oferta “Pesquise anúncios escalados, crie uma imagem e narre o vídeo” para Portugal.',
    'Remodela pra mim essa oferta.',
    'Quero remodelar uma das ofertas que a gente já minerou.',
    'Remodelação de ofertas',
    'Remodele a oferta escalada do Minerador, seguindo o nosso padrão. Sem publicar.',
    'Remodele essa oferta e defina nome, promessa, posicionamento, preço e bônus.',
    'Remodele essa oferta e ajuste o público da marca e o CTA.',
    'Pega a oferta do Minerador e remodele para o Brasil, sem publicar.',
    'Sem pesquisar, remodele a oferta salva.',
    'Peça ao Remodelador para adaptar a minha oferta.',
    'Mestre, remodele a oferta do Minerador. Não crie banner, página de vendas nem copy.',
    'Remodele essa oferta com base nos anúncios em vídeo, sem gerar outro criativo.'
  ]){
    const tasks=auto(message);
    assert.equal(needsRouting({message}),false,message);
    assert.deepEqual(names(tasks),[name],message);
    assert.equal(tasks[0].command,message);
    assert.equal(tasks[0].generateImage,false);
    assert.equal(tasks[0].search,false);
    assert.equal(isMining(message),false,message);
  }
});

test('Automático · a proposta precede as peças solicitadas, com escopo separado',()=>{
  const source='Remodele a oferta minerada “Dia a dia” para o Brasil';
  const copy='escreva a copy de lançamento';
  const page='crie a página de vendas do produto.';
  const tasks=auto(source+' e '+copy+', depois '+page);
  assert.deepEqual(names(tasks),[name,'Copy','Página de vendas']);
  assert.deepEqual(tasks.map(t=>t.focus),[source,copy,page]);
  assert.ok(tasks.every(t=>!t.generateImage&&!t.search));
  const research=auto('Minere três ofertas escaladas e remodele a melhor delas.');
  assert.deepEqual(names(research),['Pesquisa de produto',name]);
  assert.deepEqual(research.map(t=>t.search),[true,false]);
  const banner=auto(source+' e crie um banner.');
  assert.deepEqual(names(banner),[name,'Design']);
  assert.deepEqual(banner.map(t=>t.generateImage),[false,true]);
});

test('Automático · vídeo e página de origem são referências da mesma remodelação',()=>{
  for(const message of [
    'Agora faz o Remodelador assistir ao vídeo original e analisar a página de vendas da oferta minerada antes de remodelar.',
    'Assista ao vídeo da oferta do Minerador e analise a página de vendas antes de remodelar.',
    'Analise a página de vendas e o vídeo da oferta minerada “200 pequenos-almoços” e remodele para o Brasil.',
    'Remodele a oferta minerada “200 pequenos-almoços” para o Brasil, depois de assistir ao vídeo original e analisar a página de vendas.',
    'Remodelador, assista ao criativo e depois analise a página da oferta (ID 123456) antes de remodelar.',
    'Mestre, peça para o Remodelador de Ofertas analisar o vídeo original e a página de vendas do produto no Minerador antes de remodelar.',
    'Pegue a oferta minerada, assista ao vídeo, analise a página de vendas e remodele ela.',
    'Antes de remodelar, veja o vídeo e a página da oferta minerada.',
    'Assiste o vídeo completo dessa oferta que a gente minerou e estuda a página dela pra remodelar.',
    'Remodele a oferta minerada. Analise o vídeo e a página de vendas. Não crie uma nova página.'
  ]){
    const tasks=auto(message,{lastAgent:'CapCut'});
    assert.deepEqual(names(tasks),[name],message);
    assert.equal(tasks[0].command,message);
    assert.equal(tasks[0].search,false);
    assert.equal(tasks[0].generateImage,false);
    assert.equal(needsRouting({message}),false);
    assert.equal(isMining(message),false);
  }
  for(const message of ['Analise o vídeo da oferta e a página de vendas sem remodelar.','Analise a página da oferta minerada. Não remodele.'])
    assert.ok(!names(auto(message)).includes(name),message);
});

test('Automático · a página nova recebe somente sua etapa e pode gerar os mockups solicitados',()=>{
  const page='Crie também a página de vendas completa do novo kit digital com mockups do produto e dos dois bônus e um preço de teste, sem publicar.';
  for(const source of [
    'Remodele a oferta minerada “200 pequenos-almoços” para o Brasil, depois de assistir ao vídeo original e analisar a página de vendas',
    'Assista ao vídeo original e analise a página de vendas da oferta minerada “200 pequenos-almoços” antes de remodelar para o Brasil',
    'Remodelador de Ofertas, assista ao vídeo e analise a página da oferta “200 pequenos-almoços” e remodele para o Brasil'
  ]){
    const message=source+'. '+page;
    const tasks=auto(message);
    assert.deepEqual(names(tasks),[name,'Página de vendas']);
    assert.deepEqual(tasks.map(t=>t.segment),[source,page]);
    assert.deepEqual(tasks.map(t=>t.generateImage),[false,true]);
    assert.ok(tasks.every(t=>t.command===message&&!t.search));
    assert.deepEqual(names(auto(message,{agent:'Copy'})),['Copy']);
    assert.deepEqual(names(auto(message,{agent:name})),[name]);
  }
});

test('Remodelação · preserva o especialista escolhido, a tarefa anterior e as negativas',()=>{
  for(const [message,agent,options] of [
    ['Remodele essa oferta','Copy',{agent:'Copy'}],
    ['Crie uma página de vendas para a oferta remodelada.','Página de vendas'],
    ['Crie uma legenda para a oferta remodelada.','Copy'],
    ['Calcule a margem dessa oferta.','Produto e oferta',{lastAgent:name}],
    ['Só escreva a copy, sem remodelar a oferta.','Copy'],
    ['Não remodele essa oferta do Minerador.','Mestre'],
    ['Não remodele essa oferta. Só calcule a margem.','Produto e oferta'],
    ['Ajuste o preço da oferta para 19,90.',name,{lastAgent:name}],
    ['Remodele a oferta minerada.',name,{lastAgent:'CapCut'}],
    ['@Remodelador, trabalhe com a ficha já salva.',name],
    ['Prepare uma proposta.',name,{agent:'Remodelador de Ofertas'}],
  ])assert.deepEqual(names(auto(message,options)),[agent],message);
});

test('Remodelação · registro e critérios do agente',()=>{
  assert.equal(agents.filter(a=>a===name).length,1);
  assert.ok(routingPrompt({message:'Transforme essa referência.'}).includes(name));
  const [task]=auto('Remodele essa oferta');
  const prompt=instructions({task});
  assert.match(prompt,/não comprovam faturamento/i);
  assert.match(prompt,/não copie marca/i);
  assert.match(prompt,/não faça busca externa/i);
});

test('Automático · a campanha de vídeo só começa depois da proposta validada na Mesa',()=>{
  for(const message of [
    'Remodele a oferta minerada “200 pequenos-almoços” para o Brasil, sem publicar.',
    'Remodele essa oferta e faça dois criativos no CapCut.',
    'Remodele uma das ofertas que a gente minerou e já faça dois criativos com voz e legendas.',
    'Depois de remodelar a oferta minerada, crie dois criativos em vídeo.',
    'Agora remodele a oferta (ID 123456) e gere um vídeo com a voz do ElevenLabs, música e legenda.',
    'Remodele a oferta e crie dois vídeos no CapCut, sem voz, sem música e sem publicar.',
    'Remodele a oferta e monte os dois anúncios em vídeo com voz e legendas no CapCut.',
    'Remodele a oferta e já crie os criativos. Não crie a página de vendas.',
    'Remodele essa oferta e monte um criativo em vídeo, com mockups, narração e legendas no CapCut.',
    'Crie dois criativos após remodelar a oferta minerada para nossa marca.',
    'Remodele essa oferta, sem página de vendas nem criativos.',
    'Remodele a oferta “Uma página de vendas e dois criativos”.'
  ]){
    const input={agent:'Automático',message,lastAgent:'CapCut'};
    const result=plan(input);
    assert.deepEqual(names(result.tasks),[name],message);
    assert.equal(result.campaign,undefined,message);
    assert.equal(result.tasks[0].command,message);
    assert.equal(result.tasks[0].generateImage,false);
    assert.equal(needsRouting(input),false);
  }
  const source='Remodele uma das ofertas que a gente minerou';
  assert.equal(auto(source+' e faça dois criativos em vídeo.')[0].segment,source);
});

test('Automático · só uma página nova entra entre a remodelação e os criativos',()=>{
  for(const message of [
    'Remodele essa oferta com página de vendas e dois criativos em vídeo',
    'Remodele essa oferta com os dois criativos em vídeo e a landing page.',
    'Remodele essa oferta, faça dois criativos no CapCut e crie a nova página de vendas.',
    'Remodele essa oferta para o Brasil, com uma página de vendas e dois vídeos.',
    'Remodele essa oferta e crie uma página de vendas completa, depois crie os criativos.',
    'Assista ao vídeo e analise a página de vendas da oferta minerada, remodele para o Brasil e crie a nova página de vendas e os criativos.'
  ]){
    const tasks=auto(message);
    assert.deepEqual(names(tasks),[name,'Página de vendas'],message);
    assert.ok(tasks.every(t=>t.command===message));
    assert.doesNotMatch(tasks[1].segment,/criativos?|vídeos?|CapCut/i);
  }
  const source='Remodele essa oferta',page='faça uma página de vendas completa com mockups do kit e dos dois bônus';
  const tasks=auto(source+' e '+page+', depois monte os dois criativos em vídeo.');
  assert.deepEqual(tasks.map(t=>t.segment),[source,page]);
  assert.deepEqual(tasks.map(t=>t.generateImage),[false,true]);
});

test('Automático · outros formatos e ordens avulsas continuam independentes',()=>{
  for(const [message,agent] of [
    ['Remodele essa oferta e crie um vídeo de vendas.','VSL'],
    ['Remodele essa oferta e faça um criativo estático.','Design'],
    ['Remodele essa oferta e faça um criativo em vídeo e um banner.','Design'],
    ['Remodele essa oferta e crie os criativos e uma legenda para o Instagram.','Copy'],
    ['Remodele essa oferta e escreva o roteiro do vídeo.','Vídeo UGC']
  ])assert.deepEqual(names(auto(message)),[name,agent],message);
  assert.deepEqual(names(auto('Remodele a oferta e faça dois criativos.',{agent:'Copy'})),['Copy']);
  for(const message of ['Crie um criativo para a oferta remodelada.','Faça um criativo em vídeo para essa oferta, sem remodelar.']){
    const result=plan({agent:'Automático',message});
    assert.equal(result.campaign,true,message);
    assert.deepEqual(names(result.tasks),['CapCut']);
  }
});
