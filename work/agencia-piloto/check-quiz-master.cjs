'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const quiz = require('./quiz.cjs');
const funil = require('./funil.cjs');
const {funnelGuide} = require('./quiz-master.cjs');

// Exercita a configuração e a resposta JSON localmente, sem chamar o gerador.
function configurar(msg, previous) {
  const spec = quiz.spec(msg, previous);
  quiz.configure(spec, msg, previous);
  return spec;
}

function resposta({profileCount, count, master}) {
  const perfis = Array.from({length: profileCount}, (_, i) => i + 1);
  const pergunta = text => ({
    text,
    options: perfis.map(i => 'Escolha ' + i),
    keys: [...perfis].reverse()
  });
  const dados = {
    mode: 'perfil', title: 'Oficina', intro: 'Escolha um percurso.', brand: 'Ateliê',
    profiles: perfis.map(i => ({name: 'Estilo ' + i, description: 'Pratique o exercício ' + i})),
    questions: Array.from({length: count}, (_, i) => pergunta('Situação ' + (i + 1) + '?'))
  };
  if (master.adaptive) dados.branches = perfis.slice(1).map(i => pergunta('Cenário alternativo ' + i + '?'));
  if (master.pause) dados.insights = perfis.map(i => 'Experimente a técnica ' + i + '.');
  if (master.sell) dados.pitch = {name: 'Curso de desenho', copy: 'Usamos papel e lápis nas aulas.'};
  return dados;
}

function rejeita(spec, editar, caso) {
  const dados = resposta(spec);
  editar(dados);
  assert.throws(() => quiz.validate(dados, spec), {code: 'QUIZ_INVALID'}, caso);
}

for (const [id, tipo, tamanho, nome] of [
  ['01', 'curto', 7, 'curto'],
  ['02', 'personalizado', 15, 'de personalização'],
  ['03', 'preferencias', 20, 'de diagnóstico de preferências'],
  ['04', 'premium', 10, 'premium'],
  ['05', 'direto', 7, 'de venda direta']
]) {
  test('Modelo ' + id + ' por número e por nome • ' + tipo, () => {
    for (const pedido of ['modelo ' + id, nome]) {
      const spec = configurar('Crie um quiz ' + pedido);
      assert.equal(spec.mode, 'perfil');
      assert.equal(spec.master.type, tipo);
      assert.equal(spec.master.sell, tipo === 'direto');
      assert.equal(spec.count, tamanho);
      assert.equal(spec.profileCount, 3);
      const dados = resposta(spec);
      const q = quiz.validate(dados, spec);
      assert.deepEqual(q.master, spec.master);
      assert.equal(q.questions.length, tamanho);
      assert.equal(q.branches.length, 2);
      assert.equal(q.insights.length, 3);
      assert.equal(Boolean(q.offer), tipo === 'direto');
      const prompt = quiz.prompt(spec);
      for (const campo of ['branches', 'insights', 'pt-BR']) assert.ok(prompt.includes(campo));
      const roteiro = quiz.outline(q);
      for (const ramo of q.branches) assert.ok(roteiro.includes(ramo.text));
      for (const dica of q.insights) assert.ok(roteiro.includes(dica));
    }
  });
}

test('Reconhece nomes comuns dos modelos e distingue uma recomendação personalizada', () => {
  assert.equal(configurar('Crie um quiz personalizado').master.type, 'personalizado');
  assert.equal(configurar('Crie um quiz de preferências').master.type, 'preferencias');
  assert.equal(configurar('Crie um quiz de vendas').master.type, 'direto');
  assert.notEqual(configurar('Quiz com recomendação personalizada').master?.type, 'personalizado');
});

test('Preserva pedidos de explicação, conhecimento e VSL explícita', () => {
  assert.equal(configurar('Explique o que é um quiz premium'), null);
  assert.equal(configurar('Crie um quiz premium com VSL').master, undefined);
  const spec = configurar('Crie um quiz curto de conhecimento com 1 pergunta');
  assert.equal(spec.mode, 'conhecimento');
  assert.equal(spec.master, undefined);
  const dados = {mode: 'conhecimento', title: 'Cor', intro: 'Escolha uma cor.',
    questions: [{text: 'Qual é uma cor?', options: ['Verde', 'Papel'], answer: 1, explanation: 'Verde é uma cor.'}]};
  assert.equal(quiz.validate(dados, spec).questions[0].answer, 1);
  dados.questions[0].answer = 0;
  assert.throws(() => quiz.validate(dados, spec), {code: 'QUIZ_INVALID'});
});

test('Guia comercial de cada nicho chega ao Quiz e ao Funil, sem entrar em conhecimento ou outros temas', () => {
  const renda=/minicálculo com material, tempo remunerado e taxas/;
  const relacao=/Respeite recusa, silêncio e bloqueio/;
  const casos=[
    ['renda extra com artesanato','renda-extra',renda,relacao,/exemplo hipotético/],
    ['relacionamento para casais','relacionamento',relacao,renda,/Não presuma sentimentos/]
  ];
  for (const [tema, nicho, guia, outro, detalhe] of casos) {
    const pedido='Crie um funil de quiz de '+tema;
    const spec=configurar(pedido);
    assert.equal(spec.master.niche,nicho);
    for(const prompt of [quiz.prompt(spec),funil.prompt(pedido),funil.prompt('Monte o funil usando os resultados do quiz',{nicho})]){
      assert.match(prompt,guia);
      assert.match(prompt,detalhe);
      assert.match(prompt,/mantenha a mesma promessa verificável/);
      assert.doesNotMatch(prompt,outro);
    }
    assert.match(quiz.prompt(configurar('Crie um quiz de '+tema)),guia);
    assert.doesNotMatch(quiz.prompt(configurar('Crie um quiz de conhecimento de '+tema)),guia);
    assert.doesNotMatch(funil.prompt('Crie um funil com um quiz de conhecimento de '+tema),guia);
  }
  assert.match(funil.prompt('Crie um funil de quiz de renda extra'),/Reserve valores explícitos para o preço confirmado/);
  assert.doesNotMatch(quiz.prompt(configurar('Crie um funil de quiz de renda extra')),/Reserve valores explícitos para o preço confirmado/);
  for(const pedido of ['Crie um funil de quiz de cardápios semanais','Crie um funil de quiz sobre relacionamento com clientes']){
    for(const prompt of [quiz.prompt(configurar(pedido)),funil.prompt(pedido)]){
      assert.doesNotMatch(prompt,renda);
      assert.doesNotMatch(prompt,relacao);
    }
  }
});

test('Respeita os extremos de tamanho e só ativa recursos nas etapas em que cabem', () => {
  for (const [n, perfis] of [[1, 2], [2, 3], [3, 4], [4, 5], [35, 6]]) {
    const spec = configurar(`Quiz premium com ${n} perguntas e ${perfis} perfis, uma pergunta por tela`);
    assert.equal(spec.count, n);
    assert.equal(spec.profileCount, perfis);
    assert.equal(spec.master.adaptive, n >= 2);
    assert.equal(spec.master.pause, n >= 4);
    const q = quiz.validate(resposta(spec), spec);
    assert.equal(q.questions.length, n);
    assert.equal(q.branches?.length ?? 0, n >= 2 ? perfis - 1 : 0);
    assert.equal(q.insights?.length ?? 0, n >= 4 ? perfis : 0);
  }
  for (const limite of ['0 perguntas', '36 perguntas', '0 perfis', '7 perfis']) {
    assert.throws(() => configurar('Quiz premium com ' + limite), {status: 400}, limite);
  }
});

test('A configuração explícita controla idioma, estilo, variante, pausa e ramificações', () => {
  const spec = configurar('Quiz premium para Portugal, cor #3A676C, sem serifa, variante B, sem pausa e sem ramificações');
  const m = spec.master;
  assert.equal(m.accent.toLowerCase(), '#3a676c');
  assert.equal(m.font, 'sans');
  assert.equal(m.locale, 'pt-PT');
  assert.equal(m.currency, 'EUR');
  assert.equal(m.variant, 'B');
  assert.equal(m.pause, false);
  assert.equal(m.adaptive, false);
  const q = quiz.validate({...resposta(spec), branches: [{}], insights: ['Indevida']}, spec);
  assert.equal(q.branches, undefined);
  assert.equal(q.insights, undefined);
});

test('Desativa eventos por padrão e em tema sensível mesmo com pedido de rastreamento', () => {
  assert.equal(configurar('Quiz curto para artistas').master.events, false);
  assert.equal(configurar('Quiz curto para artistas com rastreamento').master.events, true);
  for (const tema of ['emagrecimento', 'saúde', 'ansiedade', 'gestantes']) {
    const spec = configurar('Quiz curto de ' + tema + ' com rastreamento');
    assert.equal(spec.master.sensitive, true, tema);
    assert.equal(spec.master.events, false, tema);
    const anterior = quiz.validate(resposta(spec), spec);
    assert.equal(configurar('Ajuste o quiz anterior e ative os eventos', anterior).master.events, false);
  }
});

test('Pedido em linguagem natural combina personalização comercial, preço e privacidade', () => {
  const spec = configurar('Crie um quiz de emagrecimento para mulheres acima de 40 anos, com uma oferta de R$ 39,90.');
  const q = quiz.validate(resposta(spec), spec);
  assert.equal(q.master.type, 'direto');
  assert.equal(q.master.sensitive, true);
  assert.equal(q.master.events, false);
  assert.equal(q.master.checkout, null);
  assert.equal(q.offer.price, 39.9);
  assert.equal(q.master.currency, 'BRL');
});

test('Valida quantidade, unicidade e cobertura das opções em todas as perguntas e ramificações', () => {
  const spec = configurar('Quiz de personalização com 5 perguntas e 3 perfis');
  for (const editar of [
    d => { d.mode = 'conhecimento'; },
    d => d.questions.pop(),
    d => d.profiles.pop(),
    d => { d.profiles[1].name = 'ESTÍLO 1!'; },
    d => { d.profiles[2].description = d.profiles[0].description; },
    d => d.branches.pop(),
    d => d.branches.push({...d.branches[0], text: 'Outro cenário?'}),
    d => { d.branches[0].text = d.questions[1].text; },
    d => { d.branches[1].text = 'CENARIO ALTERNATIVO 2'; },
    d => d.insights.pop(),
    d => { d.insights[2] = d.insights[1]; }
  ]) rejeita(spec, editar, editar.toString());

  for (const lista of ['questions', 'branches']) {
    for (const keys of [[1, 1, 2], [1, 2], [0, 1, 2], [1, 2, 4], [1, 2, '3'], [1, 2, 2.5]]) {
      rejeita(spec, d => { d[lista][0].keys = keys; }, lista + ' ' + JSON.stringify(keys));
    }
    rejeita(spec, d => { d[lista][0].options[1] = 'ESCOLHA 1.'; }, lista);
    rejeita(spec, d => {
      d[lista][0].options = Array.from({length: 7}, (_, i) => 'Alternativa ' + i);
      d[lista][0].keys = [1, 2, 3, 1, 2, 3, 1];
    }, lista);
  }
});

test('Respeita os limites dos textos, inclusive nas dicas e na oferta', () => {
  const spec = configurar('Quiz de venda direta com 4 perguntas');
  for (const [limite, gravar] of [
    [60, (d, v) => { d.brand = v; }],
    [110, (d, v) => { d.title = v; }],
    [320, (d, v) => { d.intro = v; }],
    [80, (d, v) => { d.profiles[0].name = v; }],
    [600, (d, v) => { d.profiles[0].description = v; }],
    [240, (d, v) => { d.branches[0].text = v; }],
    [130, (d, v) => { d.questions[0].options[0] = v; }],
    [180, (d, v) => { d.insights[0] = v; }],
    [110, (d, v) => { d.pitch.name = v; }],
    [480, (d, v) => { d.pitch.copy = v; }]
  ]) {
    const dados = resposta(spec);
    gravar(dados, 'á'.repeat(limite));
    assert.doesNotThrow(() => quiz.validate(dados, spec));
    rejeita(spec, d => gravar(d, 'a'.repeat(limite + 1)), gravar.toString());
  }
});

test('Bloqueia marcação, links, controles invisíveis, diagnósticos, promessas e escassez inventada', () => {
  const spec = configurar('Quiz de venda direta com 4 perguntas');
  for (const texto of ['<b>Conteúdo</b>', 'Veja https://example.org', 'Visite www.example.org',
    'Rótulo\u202eexterno', 'Texto\u0000indevido', 'Linha\nnova', 'Resultado garantido',
    'Você tem diabetes', 'Perca 3 kg', 'Perca 3kg', 'Últimas 3 vagas', 'Últimas vagas!']) {
    rejeita(spec, d => { d.insights[1] = texto; }, texto);
    rejeita(spec, d => { d.branches[0].options[0] = texto; }, texto);
  }
  for (const texto of ['R$ 99', '€ 50', '90 reais', '1 real', 'BRL 99,90', '99,90 BRL', 'USD 99.90', '20% de desconto']) {
    rejeita(spec, d => { d.pitch.copy = texto; }, texto);
    rejeita(spec, d => { d.pitch.name = texto; }, texto);
  }
});

test('Só o pedido pode definir preço e destino, mesmo quando o JSON traz uma oferta alternativa', () => {
  const checkout = 'https://pagamento.example.org/oferta?sku=curso&utm_source=quiz';
  const spec = configurar('Quiz de venda direta sem VSL por R$ 39,90 com checkout: ' + checkout + '.');
  const dados = resposta(spec);
  dados.master = {checkout: 'https://outro.example.org/', price: 999, events: true};
  dados.offer = {name: 'Produto inventado', price: 999};
  dados.pitch.price = 999;
  dados.pitch.checkout = dados.master.checkout;
  const q = quiz.validate(dados, spec);
  assert.equal(q.master.checkout, checkout);
  assert.equal(q.master.events, false);
  assert.deepEqual(q.offer, {name: dados.pitch.name, copy: dados.pitch.copy, price: 39.9});
  assert.match(quiz.outline(q), /R\$\s*39,90/);
  assert.doesNotMatch(JSON.stringify(q), /outro\.example|Produto inventado|999/);
  rejeita(spec, d => { delete d.pitch; }, 'Uma oferta solicitada precisa de texto.');
  const sem = configurar('Quiz de venda direta sem oferta por R$ 39,90 com checkout: ' + checkout);
  const limpo = quiz.validate(dados, sem);
  assert.equal(limpo.offer, undefined);
  assert.equal(limpo.master.checkout, null);
  assert.equal(limpo.master.price, null);
});

test('Distingue preço explícito, preço desconhecido, parcelas, comparação e desconto', () => {
  for (const [idioma, valor, locale, moeda] of [
    ['Brasil', 'R$ 12,50', 'pt-BR', 'BRL'],
    ['Espanha', '€ 12,50', 'es-ES', 'EUR'],
    ['inglês', 'US$ 12.50', 'en-US', 'USD']
  ]) {
    const {master} = configurar('Quiz de venda direta em ' + idioma + ' por ' + valor);
    assert.equal(master.locale, locale);
    assert.equal(master.currency, moeda);
    assert.equal(master.price, 12.5);
  }
  for (const condicao of ['', '8x R$ 8,81', '8x de R$ 8,81', 'de R$ 97 por R$ 29,90', 'desconto de R$ 10', 'a partir de EUR 8']) {
    const spec = configurar('Quiz de venda direta ' + condicao);
    assert.equal(quiz.validate(resposta(spec), spec).offer.price, null, condicao);
  }
});

test('Recusa checkout HTTP, local, com credenciais ou token privado', () => {
  for (const link of ['http://pagamento.example.org/oferta', 'https://localhost/oferta',
    'https://127.0.0.1/oferta', 'https://192.168.1.2/oferta', 'https://usuario:teste@pagamento.example.org/',
    'https://pagamento.example.org/?token=teste']) {
    assert.throws(() => configurar('Quiz modelo 05 com checkout ' + link), {status: 400}, link);
  }
});

test('Editar a quantidade mantém o modelo e a oferta. Retirar o checkout preserva o preço', () => {
  const link = 'https://pagamento.example.org/oferta';
  const spec = configurar('Quiz de venda direta com 5 perguntas por R$ 39,90 com checkout ' + link);
  const anterior = quiz.validate(resposta(spec), spec);
  for (const [pedido, n] of [['Adicione 2 perguntas', 7], ['Retire uma pergunta', 4], ['Mantenha apenas 3 perguntas', 3]]) {
    const novo = configurar(pedido, anterior);
    assert.equal(novo.count, n, pedido);
    assert.equal(novo.master.type, 'direto', pedido);
    assert.equal(novo.master.checkout, link, pedido);
    assert.equal(quiz.validate(resposta(novo), novo).offer.price, 39.9, pedido);
  }
  const semLink = configurar('Retire o checkout', anterior);
  assert.equal(semLink.master.checkout, null);
  assert.equal(semLink.master.price, 39.9);
  assert.throws(() => configurar('Mude o checkout para javascript:alert(1)', anterior), {status: 400});
});

test('Revisão altera preço, permite remover venda e não modifica a versão anterior', () => {
  const link = 'https://pagamento.example.org/oferta';
  const spec = configurar('Quiz premium com 4 perguntas e 2 perfis por R$ 39,90 com checkout ' + link);
  const anterior = quiz.validate(resposta(spec), spec);
  const revisao = configurar('Altere o preço para R$ 49,90', anterior);
  assert.equal(revisao.master.type, 'premium');
  assert.equal(revisao.count, 4);
  assert.equal(revisao.profileCount, 2);
  assert.equal(revisao.master.checkout, link);
  assert.equal(revisao.master.price, 49.9);
  const destino = 'https://novo.example.org/oferta';
  const troca = configurar('Troque o checkout por ' + destino, anterior);
  assert.equal(troca.master.checkout, destino);
  assert.equal(troca.master.price, 39.9);
  const sem = configurar('Remova a oferta', anterior);
  assert.equal(sem.master.sell, false);
  assert.equal(sem.master.price, null);
  assert.equal(sem.master.checkout, null);
  assert.equal(anterior.master.price, 39.9);
  assert.equal(anterior.master.checkout, link);
});

test('Funil de quiz usa oferta direta por padrão e respeita pedido explícito de vídeo', () => {
  assert.equal(funnelGuide('Crie uma página institucional'), '');
  for (const pedido of ['Funil do quiz', 'Funil de questionário sem VSL']) {
    const guia = funnelGuide(pedido);
    assert.match(guia, /sem VSL/i);
    assert.match(guia, /preço.*null/i);
    assert.match(guia, /compra confirmada/i);
  }
  assert.doesNotMatch(funnelGuide('Funil de quiz com VSL'), /sem VSL/i);
  assert.match(funil.prompt('Crie um funil do quiz'), /quizEmExecucao.*economics\.currency/);
});

function vincular(pedido) {
  const spec = configurar('Quiz de venda direta ' + pedido);
  const q = quiz.validate(resposta(spec), spec);
  const linked = {oferta: q.offer ?? null, moeda: q.master.currency, idioma: q.master.locale};
  const mapa = {
    title: 'Oficina', strategy: 'Apresente a aula indicada.',
    steps: ['Resultado', 'Oferta', 'Checkout'].map((name, i) => ({
      name, objective: 'Explicar o próximo passo.', copy: 'Veja a aula.', metric: 'Visualizações', yes: i < 2 ? i + 2 : null, no: null
    })),
    economics: {price: q.offer?.price ?? null, cost: null, extras: []}
  };
  const validar = () => funil.validate(mapa, true, linked);
  return {q, mapa, validar};
}

test('Funil preserva preço e moeda do quiz, inclusive em mercados que usam outra moeda local', () => {
  for (const pedido of ['no Brasil por R$ 1249,90', 'em Portugal por € 1249,90', 'em espanhol por EUR 1249,90',
    'em inglês por US$ 1249.90', 'no Brasil por USD 1249.90', 'em inglês por € 1249,90']) {
    const {q, mapa, validar} = vincular(pedido);
    const {currency, locale} = q.master;
    const dinheiro = new Intl.NumberFormat(locale, {style: 'currency', currency}).format;
    assert.equal(q.offer.price, 1249.9);
    mapa.economics.price = dinheiro(1249.9);
    mapa.economics.cost = dinheiro(10);
    mapa.economics.extras.push({name: 'Caderno', price: dinheiro(12), cost: 2, rate: 15});
    mapa.steps[1].copy = 'Aulas por 7 dias. Inscreva-se por ' + dinheiro(1249.9) + '.';
    mapa.steps[2].copy = 'Confirme ' + currency + ' 1249.90.';
    const f = validar();
    assert.equal(f.economics.currency, currency);
    assert.equal(f.economics.locale, locale);
    assert.equal(f.economics.price, q.offer.price);
    assert.ok(quiz.outline(q).includes(dinheiro(1249.9)));
    assert.ok(funil.outline(f).includes('Entrada · Preço ' + dinheiro(1249.9) + ' · Custo ' + dinheiro(10)));
    assert.ok(funil.outline(f).includes('Caderno · Preço ' + dinheiro(12)));
    assert.deepEqual(funil.validate(f), f);
  }
});

test('Funil rejeita cifra trocada, conversão, valor divergente e oferta duplicada', () => {
  for (const [pedido, outra, errados] of [
    ['por R$ 39,90', 'EUR', ['€ 39,90', '38 reais', 'BRL 39.99']],
    ['por € 39,90', 'USD', ['R$ 39,90', '$39.90', '40 euros', '€ 35,90']],
    ['por US$ 39.90', 'BRL', ['39,90 €', '39,90 BRL', 'US$ 39.99', '49 dólares']]
  ]) {
    const {mapa, validar} = vincular(pedido);
    for (const [campo, valor] of [['price', null], ['price', 1], ['currency', outra], ['cost', outra + ' 9']]) {
      mapa.economics = {price: 39.9, [campo]: valor};
      assert.throws(validar, {code: 'QUIZ_INVALID'}, campo);
    }
    mapa.economics = {price: 39.9, extras: [{name: 'Caderno', price: outra + ' 10'}]};
    assert.throws(validar, {code: 'QUIZ_INVALID'});
    mapa.economics = {price: 39.9};
    for (const etapa of mapa.steps) {
      for (const valor of errados) {
        etapa.copy = 'Inscreva-se por ' + valor + '.';
        assert.throws(validar, {code: 'QUIZ_INVALID'}, valor);
      }
      etapa.copy = 'Confira sua inscrição.';
    }
    mapa.steps[0].name = 'Oferta principal';
    assert.throws(validar, {code: 'QUIZ_INVALID'});
  }
});

test('Funil distingue preço desconhecido, oferta ausente e zero explícito', () => {
  for (const pedido of ['sem oferta', 'em Portugal', 'em inglês', 'com 8x de R$ 8,81']) {
    const {mapa, validar} = vincular(pedido);
    assert.equal(validar().economics.price, null);
    mapa.economics.price = 0;
    assert.throws(validar, {code: 'QUIZ_INVALID'});
    mapa.economics.price = null;
    for (const texto of ['Inscreva-se por EUR 8,81.', 'Preço de 39', 'Aproveite por 12,90.', 'Pague 15.99.']) {
      mapa.steps[1].copy = texto;
      assert.throws(validar, {code: 'QUIZ_INVALID'}, texto);
    }
  }
  assert.equal(vincular('por EUR 0,00').validar().economics.price, 0);
});

test('Simulador e HTML exportado mantêm moeda, ticket e margem sem converter valores', async () => {
  const vm = require('node:vm');
  const fonte = require('node:fs').readFileSync(require.resolve('./funil.js'), 'utf8');
  // DOM mínimo em memória para testar também o script independente do arquivo exportado.
  const nos = [];
  function elemento() {
    const no = {style: {}, dataset: {}, classList: {add() {}, toggle() {}},
      setAttribute(k, v) { this[k] = v; }, append() {}, replaceChildren() {}, scrollTo() {}};
    nos.push(no);
    return no;
  }
  const buscar = classe => nos.find(no => no.className === 'fn-' + classe);
  const document = {createElement: elemento, createElementNS: elemento, querySelector: elemento,
    getElementById: () => ({textContent: ''})};
  for (const [pedido, simbolo] of [['no Brasil por R$ 1249,90', 'R$'], ['em Portugal por € 1249,90', '€'],
    ['em inglês por US$ 1249.90', 'US$']]) {
    const plano = vincular(pedido).validar();
    const {currency, locale} = plano.economics;
    const dinheiro = new Intl.NumberFormat(locale, {style: 'currency', currency}).format;
    const window = {};
    vm.runInNewContext(fonte, {window, document, Blob, URL: {createObjectURL: blob => blob}});
    nos.length = 0;
    window.OrbitaFunil.play(elemento(), plano);
    assert.ok(buscar('price')['aria-label'].includes(simbolo));
    assert.equal(buscar('ticket').textContent, dinheiro(1249.9));
    assert.equal(buscar('margin').textContent, '—');
    const custo = buscar('cost');
    custo.value = currency === 'BRL' ? '€ 10' : 'R$ 10';
    custo.oninput();
    assert.equal(custo['aria-invalid'], 'true');
    custo.value = dinheiro(10);
    custo.oninput();
    assert.equal(buscar('margin').textContent, dinheiro(1239.9));
    let arquivo;
    window.OrbitaFunil.save(plano, (_, blob) => { arquivo = blob; });
    assert.equal(plano.economics.cost, null);
    const script = (await arquivo.text()).match(/<script>([\s\S]+)<\/script>/)[1];
    nos.length = 0;
    vm.runInNewContext(script, {document});
    assert.equal(buscar('ticket').textContent, dinheiro(1249.9));
    assert.equal(buscar('margin').textContent, dinheiro(1239.9));
  }
});

test('Calistenia • 38 etapas com página de vendas sem exigir preço ou a palavra funil',()=>{
  const pedido='Cria um quiz de calistenia pra homens acima de 40 anos seguindo essa estrutura das 38 etapas, com a página de vendas no final. Quero ver ele pronto, sem publicar.';
  const spec=configurar(pedido);
  assert.equal(spec.master.journey,38);
  assert.equal(spec.count,24);
  assert.equal(spec.master.price,null);
  assert.equal(spec.master.checkout,null);
  assert.equal(spec.master.events,false);
  const cards=n=>Array.from({length:n},(_,i)=>({title:'Etapa '+(i+1),text:'Uma orientação simples para o exemplo.'}));
  const data={...resposta(spec),notes:cards(11),weeks:cards(4),faq:cards(4),applications:['Use as fichas.','Veja o calendário.','Comece pelo guia.']};
  const q=quiz.validate(data,spec);
  assert.equal(q.story.notes.length+q.questions.length+3,38);
  assert.equal(configurar('Mude o título do quiz anterior',q).master.journey,38);
  assert.throws(()=>quiz.validate({...data,notes:cards(10)},spec),{code:'QUIZ_INVALID'});
  assert.equal(configurar(pedido.replace('38 etapas','12 etapas')).master.journey,undefined);
  assert.equal(configurar(pedido.replace('com a página','sem a página')).master.sell,false);
});
