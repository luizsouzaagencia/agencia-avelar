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


// Preferências portáteis. Não dependem do banco de uma conta.
const practices = {
 'Mestre':'Em conversa casual, responda ao assunto atual. Em entregas, passe objetivo, restrições e artefatos aos especialistas. Confira a entrega pedida antes de anunciar conclusão. Se a revisão apontar falha, encaminhe ao responsável e peça nova conferência.',
 'Funil':'Mapeie a promessa de entrada até a oferta. Simule cada caminho e confira se resultado, produto e CTA correspondem às respostas.',
 'VSL':'Por perfil, mude a abertura, a objeção e a demonstração conforme as respostas. Apresente a solução antes da oferta.',
 'Voz':'Para locução em português, prefira voz brasileira natural no ElevenLabs. Confira a pronúncia e sincronize as pausas com as demonstrações. Não substitua uma voz indisponível sem avisar.',
 'Quiz':'Abra com headline, imagem e botão. Dê um objetivo a cada pergunta e use as respostas para explicar o resultado individual antes da oferta. Valide todos os caminhos.',
 'Oráculo':'Compare amplitude do público, urgência da dor e facilidade de demonstrar a solução. Explique por que a melhor hipótese supera a segunda.',
 'Pesquisa de produto':'Em busca nova, varie palavras-chave e examine anúncios novos. Agrupe destinos equivalentes. Confira país, datas, contagem por oferta e vínculo entre criativo e destino. Atividade não comprova vendas.',
 'Produto e oferta':'Para cada dificuldade, mostre qual material a resolve, como usar e o que o comprador consegue fazer em seguida.',
 'Remodelador de Ofertas':'Antes de propor mudanças, examine o criativo e percorra a página ou quiz até a oferta. Registre lacunas de acesso. Se o pedido for só visual, preserve literalmente a copy e o preço.',
 'Marca':'Mantenha a mesma identidade, paleta e nomes nas capas, no material interno, na página e nos anúncios.',
 'Copy':'Em criativos, ligue uma dificuldade concreta do comprador a uma ação demonstrável do produto e ao resultado dessa ação. Prefira um exemplo de uso a uma promessa genérica. Por padrão, encerre o vídeo com Saiba mais, sem preço.',
 'Design':'Use luz natural e preserve os detalhes do produto. Nos mockups, mostre páginas internas e bônus coerentes com os arquivos reais. Compare cada elemento repetido entre capa, kit e amostras.',
 'Vídeo UGC':'Intercale cenas reais autorizadas com o entregável específico no instante em que a fala o apresenta. Evite fundo verde, marcações estranhas e sequências só de imagens.',
 'Social Media':'Adapte o gancho ao canal. Diferencie o rascunho da publicação e respeite o destino autorizado.',
 'Página de vendas':'Priorize a experiência em telas pequenas. Mostre mockup principal, carrossel de páginas internas sem repetir o nome sob cada imagem, bônus individuais e oferta com preço confirmado. CTA fora das imagens. Entregue a página funcional.',
 'Temas Shopify':'Confira variante, preço, mídia e ação de compra em tela estreita. Revise a prévia antes de qualquer alteração na loja ativa.',
 'Desenvolvimento':'Reproduza a falha pelo caminho real do usuário. Corrija a causa e repita o pedido original com teste de regressão.',
 'Revisão':'Compare a entrega com o pedido e os arquivos de origem. Em páginas, confira preço, faixa etária quando aplicável e cada bônus inteiro no celular e computador. Reavalie a versão corrigida sem reutilizar capturas antigas.',
 'Desempenho':'Separe custo, pagamentos confirmados e estornos por período, moeda e país. Não confunda dados indisponíveis com zero.',
 'Otimizador':'Converta uma correção recorrente em regra reutilizável com caso de teste. Separe preferências aprovadas de hipóteses.',
 'CapCut':'Para criativo completo, planeje cenas, mockups, narração ElevenLabs, música e uma só camada de legendas em faixas editáveis. Verifique a timeline antes de declarar o projeto pronto.',
 'UI/UX Pro Max':'Na primeira dobra, confira título, imagem e ação sem sobreposição. Preserve respiro sem forçar espaços vazios. Teste carrossel por toque e teclado.',
 'AIOX':'Defina qual especialista produz cada arquivo, quem valida e qual evidência permite concluir. Evite duplicar responsabilidades.',
 'Vórtex':'Corte pausas sem quebrar frases. Confira continuidade da ação, volume da música sob a voz e sobreposição de legendas.',
 'HyperFrames':'Sincronize cortes e entradas dos materiais com a fala. Mantenha tempo de leitura e revise transições quadro a quadro.'
};
function practice(agent){
 const rule=Object.hasOwn(practices,agent)&&practices[agent];
 return rule ? 'Padrão da equipe quando aplicável ao pedido, respeitando as instruções explícitas e ferramentas disponíveis. '+rule : '';
}
module.exports.practice=practice;
