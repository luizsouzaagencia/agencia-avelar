'use strict';
// Adapted editorial criteria. No access to external accounts or tools.
const modules=[
 ['product-marketing',['Marca','Produto e oferta','Remodelador de Ofertas'],'Defina público, alternativa atual, diferença verificável e uma situação de uso.'],
 ['customer-research',['Pesquisa de produto','Oráculo','Remodelador de Ofertas'],'Identifique o problema nas palavras observadas do público. Separe evidência com origem de hipótese. Não deduza faturamento pela quantidade de anúncios.'],
 ['offers',['Produto e oferta','Página de vendas','Remodelador de Ofertas'],'Confronte cada promessa com um entregável. Confira preço, moeda, bônus e limitações no pedido, sem importar valores de exemplos.'],
 ['ad-creative',['Copy','CapCut','Vórtex','HyperFrames','Vídeo UGC','VSL'],'Para anúncio, avalie internamente três ganchos de dores distintas. Escolha o que puder demonstrar no primeiro quadro sem áudio. Associe fala, ação e material real. Mostre solução antes do CTA. Não exponha o planejamento na peça.'],
 ['copywriting',['Copy','Social Media','VSL'],'Use uma situação específica e linguagem natural do público. Demonstre o mecanismo em vez de intensificar adjetivos. Termine com uma ação clara.'],
 ['cro',['UI/UX Pro Max','Design','Quiz','Página de vendas','Temas Shopify'],'Revise hierarquia, contraste e foco em tela estreita. Uma decisão por etapa. Use imagens proporcionais, CTA separado da arte e preço legível.'],
 ['analytics',['Desempenho'],'Diferencie usuários de eventos. Exija período, origem e denominador. Para quiz compare usuários únicos em etapas consecutivas da mesma coorte. Sem dados peça o relatório e não estime resultados.'],
 ['ab-testing',['Otimizador','Desempenho'],'Teste uma variável por vez. Declare métrica principal, comparação e condição para decidir. Sem amostra suficiente, resultado inconclusivo.'],
 ['evidence',['Revisão'],'Examine somente material disponível. Se faltar, solicite o arquivo. Indique evidência por trecho, tela ou segundo, gravidade e ajuste. Para vídeo verifique sobreposição de legendas e consistência de cena, produto e fala. Uma imagem não comprova a entrega de uma página.']
];
function route(s){
 if(/\b(?:crie|criar|gere|monte|construa|refaca|desenvolva|implemente|escreva)\b/.test(s))return;
 if(/\b(?:procure|confira|revise|avalie|verifique|analise|identifique|ache)\b/.test(s)&&/\b(?:legendas? (?:duplicad\w*|repetid\w*|sobrepost\w*)|duas legendas|legibilidade|texto cortado|contraste insuficiente|sincronizacao (?:da voz|labial))\b/.test(s))return 'Revisão';
 if(/\b(?:quiz|quizzes|funil|anuncios?|campanhas?|criativos?|ganchos?)\b/.test(s)&&/\b(?:taxa de (?:compra|conclusao|conversao|abandono)|abandono|desistem|desistencias?|estao saindo|quantas pessoas|quantos usuarios|metricas|roas|cpa|ctr)\b/.test(s)&&!/\b(?:como configurar|o que e|como implementar)\b/.test(s))return 'Desempenho';
}
function guidance(agent){return modules.filter(([,a])=>a.includes(agent)).map(([, ,t])=>t).join(' ')}
module.exports={route,guidance,modules};

