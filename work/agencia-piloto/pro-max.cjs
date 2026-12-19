'use strict';

// Catálogo MIT da Next Level Builder. A revisão e os hashes de origem ficam no JSON.
// Consulta local, sem CLI, rede, telemetria ou código executável vindo do catálogo.
const catalog = require('./pro-max-catalogo.json');
const normalize = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/\be[- ]commerce\b/g, 'ecommerce').replace(/[^a-z0-9]+/g, ' ').trim();
const words = s => new Set(normalize(s).split(' ').filter(w => w.length > 2));

const vocabulary = [
  [/^(lojas?|vitrine|varejo|shopify|roupas?|vestuario|checkout|carrinho)$/, 'ecommerce retail'],
  [/^(luxo|joias?|joalheria|premium|sofisticad[ao]|elegante)$/, 'luxury premium'],
  [/^(roupas?|moda|vestuario)$/, 'fashion'],
  [/^(ervas?|cultivo|horta|jardinagem|plantas?|floricultura)$/, 'florist plant organic'],
  [/^(infoprodutos?|ebook|apostila)$/, 'digital downloads'],
  [/^(infantil|criancas?|infantis)$/, 'kids children'],
  [/^(cursos?|ensino|aulas?)$/, 'course learning'],
  [/^(academia|calistenia|treino|exercicio)$/, 'fitness gym'],
  [/^(restaurante|cardapio|gastronomia)$/, 'restaurant food'],
  [/^(padaria|cafeteria)$/, 'bakery cafe'],
  [/^(saude|medico|clinica|hospital)$/, 'medical clinic healthcare'],
  [/^(beleza|cosmeticos|estetica)$/, 'beauty spa'],
  [/^(imoveis|imobiliaria)$/, 'real estate'],
  [/^(financas?|financeir[ao]|faturamento)$/, 'financial finance'],
  [/^(painel|dashboard|graficos?|metricas?|relatorio)$/, 'dashboard analytics'],
  [/^(evolucao|historico|tendencia|diaria|mensal)$/, 'trend timeline'],
  [/^(comparar|comparacao|categorias)$/, 'compare categories'],
  [/^(globo|mapa|pais|paises)$/, 'geographic map'],
  [/^(formularios?|questionario)$/, 'form survey'],
  [/^(funil)$/, 'funnel'],
  [/^(precos?|planos?)$/, 'pricing'],
  [/^(depoimentos?|avaliacoes?)$/, 'testimonials'],
  [/^(minimalista|minimalismo|limpo)$/, 'minimalism clean'],
  [/^(escuro|escura|dark)$/, 'dark mode'],
  [/^(organico|organica|natureza)$/, 'organic biophilic'],
  [/^(teclado|tabulacao)$/, 'keyboard navigation'],
  [/^(animacoes|animacao|movimento)$/, 'reduced motion'],
  [/^contraste$/, 'color contrast'],
  [/^(acessibilidade|acessivel)$/, 'accessible accessibility'],
  [/^(celular|responsivo|responsiva)$/, 'mobile first'],
];

function expand(input) {
  const tokens = words(input);
  for (const token of [...tokens]) {
    for (const [pattern, terms] of vocabulary) {
      if (pattern.test(token)) for (const term of terms.split(' ')) tokens.add(term);
    }
  }
  return tokens;
}

// Título e termos específicos pesam mais que palavras comuns em muitas fichas.
function index(rows, fields) {
  const count = new Map();
  const entries = rows.map(row => {
    const weights = new Map();
    for (const [key, weight] of Object.entries(fields)) {
      for (const token of words(row[key])) weights.set(token, Math.max(weight, weights.get(token) || 0));
    }
    for (const token of weights.keys()) count.set(token, (count.get(token) || 0) + 1);
    return {row, weights};
  });
  for (const {weights} of entries) for (const [term, weight] of weights) {
    weights.set(term, weight * Math.log1p(rows.length / count.get(term)) / (1 + weights.size / 60));
  }
  return (terms, fallback) => {
    let best = fallback, max = 0;
    for (const {weights, row} of entries) {
      let score = 0;
      for (const [term, weight] of weights) if (terms.has(term)) score += weight;
      if (score > max) { max = score; best = row; }
    }
    return best;
  };
}

const product = index(catalog.products, {name: 2, keywords: 1});
const styles = catalog.styles.filter(row => row.status !== 'deprecated');
const style = index(styles, {name: 3, aliases: 2, keywords: 1});
const font = index(catalog.fonts, {name: 2, best: 1.5, keywords: 1});
const chart = index(catalog.charts, {name: 2, keywords: 1});
const landing = index(catalog.landing, {name: 2, keywords: 1});
const ux = index(catalog.ux.filter(row => ['Web','All'].includes(row.platform)), {name: 2, keywords: 1});
const named = (rows, name) => rows.find(row => row.name === name);

function instructions(focus) {
  const text = normalize(String(focus ?? '').slice(0, 12000));
  const tokens = expand(text);
  if (/\bprodutos? digitais?\b|\bproduto digital\b/.test(text)) tokens.add('downloads');
  const panel = tokens.has('dashboard');
  const page = /\b(landing|pagina|oferta|site|infoproduto)\b/.test(text);
  // Os termos do agente e do canal por si só não identificam um setor.
  const subject = new Set([...tokens].filter(w => !/^(interface|design|pro|max|web|mobile|first|online|app|page|landing|digital|form|style|color|navigation|map|tempo|site)$/.test(w)));
  const p = product(subject);
  const explicit = styles.find(s => (' ' + text + ' ').includes(' ' + normalize(s.name) + ' '));
  const chosen = explicit || (tokens.has('minimalism') && styles[0])
    || (tokens.has('dark') && named(styles,'Dark Mode (OLED)'))
    || (panel && named(styles, 'Data-Dense Dashboard'))
    || (p && named(styles, p.style.split(' + ')[0])) || style(subject, styles[0]);
  const pairing = font(subject, font(words(p?.typeMood), named(catalog.fonts,'Modern Professional')));
  const rec = [
    'UI/UX Pro Max · Use estas referências apenas onde o pedido, a marca e o modelo aprovado deixarem escolhas abertas. Aplique direto à entrega, sem listar a pesquisa.',
    'Estilo ' + chosen.name + '. Títulos em ' + pairing.heading + ', corpo em ' + pairing.body + '.',
  ];
  if (p) {
    const c = p.colors;
    rec.push('Paleta de ' + p.name + ' (fundo/texto) · base ' + c.bg + '/' + c.text + ', principal ' + c.primary + '/' + c.onPrimary + ', destaque ' + c.accent + '/' + c.onAccent + ', foco ' + c.ring + '.');
  }
  if (panel) {
    const graph = chart(new Set([...subject].filter(term => !['analytics','dashboard'].includes(term))));
    if (graph) rec.push('Para ' + graph.name + ', considere ' + graph.chart + '. Inclua valores em texto e alternativa em tabela.');
  } else if (page) {
    const layout = landing(subject, named(catalog.landing, p?.layout.split(' + Conversion')[0]));
    if (layout) rec.push('Só se a estrutura estiver livre · ' + layout.order + '.');
  }
  const rule = ux(new Set([...tokens].filter(term => term !== 'accessible')), named(catalog.ux, 'Color Contrast'));
  rec.push('Verifique ' + rule.name + ' · ' + rule.do + '.');
  rec.push('Adapte as cores ao tema. Confira contraste do texto comum ≥ 4,5:1, foco visível e leitura em 360 e 1440 px. Preserve o CTA fora da imagem. Não invente resultados de testes.');
  return rec.join('\n');
}

module.exports = {instructions};
