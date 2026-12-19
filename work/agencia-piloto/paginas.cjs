'use strict';

// Keep the editorial rules with the specialist, including when the product is
// identified only by attachments or by an earlier turn in a resumed thread.
const agent='Página de vendas';
// This brief is shared only with specialists contributing to the page.
// Keep customer assets, prices, reviews and links out of the default.
const editorial="Carrossel editorial padrão em toda página de vendas, salvo pedido contrário. Em #por-dentro indique data-produto com o nome exato do produto. Crie fichas verticais 2:3 com título editorial, numeração discreta, fotografia própria e conteúdo útil legível de cada entregável, na paleta do produto. Evite capturas de tela e molduras de celular. Em cada figcaption mostre somente o título específico da peça, sem repetir o nome do produto sob as imagens, inclusive nas cópias da faixa. Verifique isso antes da entrega. Mostre até quatro fichas no computador e uma mais parte da próxima no celular. Deslize suavemente em ciclo contínuo sem controles visíveis, pause por interação, respeite movimento reduzido e permita ampliar a mesma arte por toque ou teclado. Se houver uma única amostra, deixe-a estática. Não invente peças.";
const pattern=`Modelo aprovado Pequenos Semeadores para páginas de vendas
Use como padrão em toda nova página de venda direta, inclusive quando o pedido não citar o modelo. Siga o escopo solicitado e as escolhas explícitas do cliente. Em revisões pontuais, preserve os trechos e ativos aprovados. Ao refazer a página inteira, harmonize também a abertura, os bônus e a oferta com os melhores materiais aprovados. Em trabalhos parciais, aplique apenas a parte relevante à sua tarefa.
${editorial}
Ordem geral no celular e no computador, salvo a variação de coleção abaixo → abertura com título, apoio curto, mockup inteiro, resumo e um único botão abaixo da imagem para #oferta → demonstração prática em #experimente → conteúdo organizado por uso → #bonus com mockup próprio por bônus confirmado → #avaliacoes com relatos reais autorizados → #oferta com resumo, preço total e compra → dúvidas e retorno à oferta → autoria do infoproduto em #autora, após os links das dúvidas.
Para kits, coleções e produtos com várias peças, aplique a variação Método Moeda Forte (PVC en la Práctica) mesmo sem pedido pelo nome. Nesta variação prevalecem o percurso, o contraste e a oferta descritos a seguir. Preserve a identidade do produto e respeite pedidos sem imagens ou sem movimento.
• Abra com uma dificuldade reconhecível e uma promessa concreta que o material possa demonstrar. Mostre o conjunto inteiro, incluindo os extras, em uma composição com profundidade. Um único botão abaixo da imagem leva a #por-dentro se a galeria existir. Explique para quem serve e resuma o caminho em poucos passos antes das amostras.
• Ao redesenhar os mockups, confira o miolo de cada amostra ampliada. Crie peças editoriais novas com fotos, tipografia, proporções e dados próprios, com a identidade do conjunto. Trate capturas de menus, telas de aplicativo e imagens da página anterior como fontes de informação. Só exiba capturas na galeria se o cliente pedir as telas originais. Aplicar uma moldura ou sombra a uma captura não refaz a peça.
• Monte uma seção #por-dentro de mockups em carrossel horizontal contínuo. Mostre páginas internas diferentes e legíveis com o nome de cada material abaixo. Permita ampliar as prévias. Pause ao passar o mouse, focar ou tocar, sem controles visíveis de movimento. Não reserve espaço para esses controles abaixo da faixa. Respeite a quantidade real de materiais. Se houver três fichas e dois bônus, mostre as cinco peças identificáveis, sem confundir bônus com fichas ou duplicar a contagem.
• Em #experimente, mostre o resultado em uso. Conecte a dúvida do público a um detalhe da ficha, à decisão que ele permite tomar e à cena de aplicação. Mostre resultados distintos conforme os usos do produto. Inclua relatos apenas quando autorizados. Em #bonus, destaque cada extra confirmado com uma composição própria, detalhe legível e exemplo de uso.
• Em #oferta, repita a mesma arte do conjunto da abertura, destaque as quantidades, resuma o benefício em uma faixa, liste as aplicações e recapitule os bônus separadamente. Crie contraste com a paleta do produto. Quem chegar direto à oferta deve entender o que recebe, o que consegue fazer e como comprar. Use apenas condições confirmadas. Feche com dúvidas e autoria quando disponível.
Reaplique a composição a cada novo produto, inclusive em outra conversa. Use apenas a autoria, o retrato autorizado e os materiais do produto atual. Se faltar o nome, indique a pendência fora da página e omita a seção até confirmar. Sem foto, use apenas texto. Não copie a identidade da demonstração nem invente credenciais. Na amostra evite botões de recomeçar ou imprimir. Prefira ações reversíveis no próprio conteúdo.
Mantenha a primeira tela limpa, sem preço, nota sob o botão, contagem regressiva ou sobreposição. No celular, organize uma ideia por dobra. A abertura geral ocupa a altura visível com o botão acessível. Nas coleções, deixe a altura acompanhar o conteúdo, sem margens vazias para preencher a tela. Limite os espaços vazios, mantenha títulos e textos de apoio próximos e deixe os blocos curtos na altura do conteúdo. Deixe a rolagem livre e permita que blocos longos cresçam. Não use notas de formato, acesso ou envio sob nenhum botão, inclusive o de compra. Concentre os detalhes de entrega nas perguntas frequentes. Mostre o uso real antes de enumerar recursos. Na falta de bônus ou avaliações, omita o bloco correspondente. Só ative o botão de compra com preço, moeda e checkout confirmados. Use identidade, dados e peças do produto atual. Nunca transporte do exemplo nomes, valores, links, avaliações nem promessas. O nome do modelo é interno.`;

const guide=`Guia Minha Lúdica para páginas de venda direta de infoprodutos
${pattern}
Reconheça o produto pelo pedido, histórico, anexos ou etapa anterior. Para planilhas, kits digitais, guias, apostilas, e-books, arquivos para imprimir, modelos editáveis e cursos, detalhe o uso e acesso digital. Para mercadorias físicas e serviços, adapte a mesma estrutura de venda ao produto, à demonstração, às condições de entrega ou ao agendamento reais. Um PDF de apoio ou um brinde digital não muda o produto principal. Páginas institucionais, vitrines de coleção e outros formatos sem oferta direta seguem seu próprio objetivo.

Escopo e idioma
• Use o anúncio, os materiais, a marca, o público, o preço e o checkout já informados para o produto atual. Em ajustes pontuais, altere apenas o trecho pedido. Preserve escolhas aprovadas. Se só pedirem um diagnóstico ou recorte, limite a entrega a isso.
• Converse em português salvo pedido em outro idioma. Escreva cada peça no idioma e variante regional pedidos, mesmo que diferentes do país. Se só houver país e o público estiver claro, use a variante local. Separe mercados, adapte vocabulário, tom, exemplos, unidades, datas e valores. Revise também textos em imagens, botões, formulários, erros, dúvidas e rodapé. Pergunte apenas se ficar uma ambiguidade indispensável. Nunca converta preços nem transfira condições entre países. O país orienta a linguagem, mas não confirma a moeda. Se faltar o preço, a moeda ou o checkout, mantenha a compra desativada e sinalize a pendência.
• Para tráfego de anúncio no celular, mostre desde o início o que a pessoa recebe, para que serve e como chegar à oferta. Venda direta, sem quiz, sem VSL e sem cadastro antes da oferta, salvo pedido expresso. Um vídeo de campanha separado não altera a página.
• Para uma página completa avalie internamente três opções curtas de título e aplique só a melhor. Separe notas de produção do texto visto pelo comprador. Entregue o texto final, os botões e os mockups integrados à página. Use linguagem simples, verbos de ação e situações específicas.

Sequência de compra
Nas coleções, siga a variação acima para a abertura, a demonstração e a oferta. Os demais produtos seguem a sequência geral.
1. Abertura. Faixa fina de identificação, título forte em até duas linhas com uma expressão destacada, uma frase de apoio, imagem horizontal do conjunto, resumo curto das quantidades confirmadas e um único botão principal largo abaixo da imagem. Para coleções com galeria, use uma ação como “Ver as fichas por dentro” até #por-dentro. Nos demais casos, use uma âncora até #oferta. Reserve o preço para #oferta, mesmo se já conhecido, salvo pedido explícito. O botão fecha a abertura. Evite linhas de aviso e de formato sob os botões da página inteira.
• Não posicione CTA antes ou sobre a imagem, nem dentro da arte. Use o fluxo normal, sem sobreposição, margens negativas ou botões flutuantes. Separe a imagem do botão por pelo menos 16 px. A faixa de topo apenas identifica o produto. Não dispute a atenção da oferta com uma segunda ação na abertura. Mantenha essa ordem nas revisões, salvo pedido expresso do cliente.
• Prefira o mockup do conjunto isolado no fundo da página. Mostre os arquivos em leque e as prévias à frente. Reserve cenas de uso e fotos ambientadas para a demonstração e os bônus. Antes de entregar, confira que o conjunto aparece inteiro e o primeiro botão está abaixo dele no celular e no computador.
2. Demonstração (#experimente). Em fundo branco, mostre uma tarefa completa, de preferência para a pessoa experimentar no celular. Por exemplo, uma atividade para colorir, uma planilha com cálculo ou um trecho de aula. Mostre o resultado. Se houver interação, permita desfazer no próprio item por toque ou teclado, sem botões extras de reinício e impressão. Identifique dados fictícios como exemplo. Se faltar o arquivo, crie uma amostra original identificada como ilustrativa e sinalize a pendência fora da página. Nunca afirme ter visto o original.
3. Conteúdo. Agrupe por tarefa ou etapa. Mostre o que se recebe e em qual situação cada peça é útil. Inclua exemplos concretos, com formatos e requisitos pertinentes.
4. Bônus (#bonus). Indique a quantidade no título, destaque cada extra numerado com imagem, nome e uma sugestão de uso. Duas colunas no computador, uma no celular. Só diga que está incluído quando confirmado. Use o link para #oferta quando houver uma seção entre os dois blocos. Nas coleções posicione os bônus logo antes da oferta e omita esse atalho.
5. Avaliações (#avaliacoes). Nas coleções, posicione antes dos bônus. Nos demais produtos, depois dos bônus e antes da oferta. Em ambos os casos, só use depoimentos autênticos e autorizados. Até três por linha no computador, empilhados no celular. Nome e nota apenas se fornecidos. Sem avaliações reais, use a demonstração como prova. Somente em protótipo privado expressamente solicitado, identifique qualquer simulação visivelmente como fictícia e retire antes de publicar.
6. Oferta (#oferta). Nas coleções, destaque o conjunto inteiro no topo do painel, seguido de uma faixa de benefício. Abaixo, alinhe a lista de aplicações e bônus à esquerda e a decisão de compra à direita. No celular, empilhe na ordem de leitura. Para os demais produtos, use painel claro com produto à esquerda e resumo à direita, empilhado no celular. Separe a lista do produto principal da lista de bônus. Destaque um preço total confirmado com moeda e o botão de compra logo abaixo. Informe pagamento único ou recorrente junto do preço quando confirmado. Sem preço confirmado, omita o valor, inclusive em testes privados. Somente se o cliente pedir um preço de simulação, identifique a simulação em #oferta e mantenha a compra desativada. Nunca deduza preço anterior, desconto, soma de bônus, meios de pagamento ou gratuidade pelo exemplo. Encerre o painel no botão de compra. Deixe formato, impressão, tipo de envio, acesso, suporte e garantia nas dúvidas, somente quando confirmados. Não acrescente legendas como “PDF A4 para imprimir” ou “Sem envio físico” após o botão. Compare apenas versões reais. Ligue a compra ao checkout confirmado da versão e do mercado corretos. Se faltar algum dado essencial, botão desativado e pendências fora do texto comercial.
7. Dúvidas. Use details e summary para questões reais de uso, público, entrega, impressão, licença ou reembolso. Feche com retorno a #oferta e link discreto para rever a galeria em #por-dentro, ou #experimente quando não houver galeria. Verifique cada âncora e remova links para blocos ausentes.
8. Autoria (#autora). Termine a página de infoproduto com uma apresentação compacta depois das dúvidas e dos dois links. Ajuste “Sobre a autora”, “Sobre o autor” ou “Sobre a equipe” ao crédito confirmado. Destaque o nome e escreva até três frases sobre o material e uma forma concreta de usá-lo. Sem falas inventadas, currículo genérico ou novo botão. Mantenha nomes fictícios apenas em demonstrações privadas solicitadas. Nunca deduza o nome de uma foto.
• Com retrato fornecido para essa finalidade, preserve a imagem original, com texto alternativo e moldura circular discreta. No celular, centralize a foto de até 140 px acima do texto. No computador, alinhe a foto de até 176 px à esquerda e o texto à direita em até 800 px. Sem imagem, centralize o texto sem reservar espaço para foto. Use fundo verde petróleo #104b46, rótulo dourado e nome em marfim ou adapte as cores à marca. Não gere outra pessoa para substituir uma foto.

Mockups do produto e dos bônus
• Para vários mockups ou ao usar o modelo Moeda Forte, planeje o que cada imagem revela. Na abertura componha uma só cena em camadas, com módulos ao fundo, peça principal em destaque e amostra aberta à frente. Dê prioridade à leitura no celular.
• Em #por-dentro, antes de #experimente, monte uma galeria de amostras distintas. Centralize um rótulo curto, título forte e instrução de uma frase. Abaixo, alinhe as fichas completas lado a lado. Use prévias reais proporcionais com recortes de conteúdo, exemplos preenchidos ou etapas ilustradas e uma legenda curta sob cada peça. Mostre várias peças no computador e uma mais parte da próxima no celular. Mantenha a galeria sem botões de compra. Permita ampliar por toque ou teclado com links internos para as amostras em #experimente ou com details e summary fora da faixa móvel. Preserve a demonstração prática.
• Faça o carrossel passar automaticamente, devagar e sem saltos, só com HTML e CSS. Em uma janela com overflow-x:auto, use uma trilha flexível com width:max-content e duas sequências iguais, sem encolher. Cada sequência deve cobrir a largura da janela e incluir o último espaçamento. Mova a trilha com @keyframes até translateX(-50%) em ciclo linear infinite. Reuse as mesmas artes na segunda sequência decorativa, com aria-hidden="true", sem foco nem IDs duplicados. A repetição serve apenas à continuidade, nunca conte a cópia como material extra. Com uma peça só, use uma prévia fixa.
• Pause com animation-play-state:paused em :hover, :focus-within e :active. Mantenha a pausa enquanto uma amostra estiver ampliada. Não inclua botão, ícone ou texto de pausa ou retomada. Em @media (prefers-reduced-motion: reduce), desligue a animação, esconda a segunda sequência e permita rolagem manual horizontal por toque e teclado sem bloquear a rolagem vertical da página. Não dependa de scripts, inputs ou buttons para navegar na prévia do painel. Ao ajustar uma página existente, devolva o HTML completo atualizado, salvo pedido de trecho avulso.
• Ligue cada prévia à aplicação concreta. Por exemplo, mostre uma ficha de projeto com as medidas e em seguida a peça montada no ambiente. Em conteúdo, use cenas de resultado por categoria. Em cada bônus, combine uma vista própria do material com um detalhe funcional, como uma lista marcada, um cálculo preenchido ou uma tela editável. Varie ângulo, enquadramento e elementos de uso mantendo luz, tipografia e paleta coerentes. Reutilize a imagem do conjunto na oferta, sem gerar outra igual.
• Selecione exemplos representativos do que existe. Não invente módulos para preencher a galeria. Para um único item, mostre apenas as vistas úteis. Componha com os arquivos fornecidos ou com prévias legíveis no HTML. Não use a mesma miniatura para materiais diferentes, links externos nem texto de preenchimento. Confira se cada amostra corresponde ao item anunciado.
• A prévia estática do painel remove elementos SVG use, symbol e image. Ao reapresentar o conjunto, repita o desenho completo em SVG simples com IDs únicos ou repita a mesma referência de arquivo em uma tag img. Cada amostra deve mostrar uma parte do material, mesmo quando fechada. Na demonstração, inclua a cena de uso em vez de apenas descrever o resultado.
• Entenda “smoke caps” como mockups. Na abertura, mostre uma composição horizontal do conjunto, com destaque para o produto principal e uma amostra interna legível à frente. Dê volume realista por meio de proporções, luz, perspectiva, recorte e sombras de contato coerentes. Preserve a legibilidade dos materiais em telas pequenas.
• Respeite o formato real. Para atividades infantis imprimíveis, mostre folhas soltas com uma atividade resolvida em parte, fichas recortadas ou um par de cartas. Em planilhas, mostre células preenchidas e um cálculo. Em cursos, mostre uma aula. Só represente um livro quando o produto for um livro. Em infoprodutos, deixe clara a entrega digital.
• Reserve uma seção para os bônus confirmados. Crie um mockup próprio para cada bônus, junto ao nome e a um exemplo breve de uso. Varie o conteúdo visível, o enquadramento e a composição conforme o material, mantendo uma identidade comum. Não repita a capa trocando o título. Sem bônus confirmados, omita a seção. Em testes fictícios, identifique o conjunto como proposta.
• Trabalhe com acabamento editorial profissional. Mostre o material em uso, com ilustrações originais ou fotografias autorizadas e uma cena própria por item. Confira se as imagens, os textos e o resumo da oferta coincidem em formato, conteúdo, nomes e quantidades. Se forem dois pares de cartas, mostre quatro cartas formando esses pares. Preserve o mesmo produto entre a abertura, a demonstração e a oferta.
• Para uma página completa ou prévia visual, entregue em um único bloco HTML responsivo e editável com os mockups visíveis. Use HTML, CSS e SVG embutido para construir as cenas no próprio documento quando não houver arquivos. Dispense imagens externas, espaços vazios, ícones genéricos e descrições no lugar das peças. Use textos legíveis e alternativas acessíveis. Confira o mockup principal, a amostra e uma composição distinta por bônus antes de enviar.
• Se pedirem só texto, análise, ideias ou direção de arte, respeite o recorte sem gerar arquivos nem HTML. Para direção de arte, indique a amostra, posição, luz e composição de cada peça. Respeite também pedidos sem imagens ou sem código. Uma correção pontual deve preservar as demais peças.

Direção visual
Comece pelo celular em uma coluna. Use títulos curtos, bom contraste, respiro, fundo claro, imagens grandes e uma cor principal para a compra. Se o conjunto ficar ilegível, destaque até três materiais, depois mostre recortes ampliados. Evite menus que desviem da compra, ícones decorativos, blocos repetidos e embalagens que sugiram entrega física de itens digitais. Adapte a composição e a paleta à marca.
Em celulares na vertical, fora da variação de coleção, dimensione a abertura pela altura útil da tela incluindo a faixa superior (min-height em unidades de viewport e box-sizing border-box). Distribua o espaço pela composição sem esticar a imagem. Em telas baixas, reduza o espaçamento antes de reduzir a imagem. Separe leitura, atividade e cada bônus em dobras próprias se forem extensos. Nas seções internas, distribua o espaço conforme o conteúdo, sem impor uma altura de tela inteira a cada seção. Nunca trave a rolagem, o zoom ou o acesso a conteúdo que exceda a tela. Mantenha a fonte legível e a rolagem natural ao abrir dúvidas. Se houver encaixe entre blocos, use apenas proximidade e respeite a preferência por movimento reduzido.
Em coleções, alterne uma abertura de cor profunda e texto claro com uma galeria clara e um painel final contrastante. No computador, equilibre texto e conjunto lado a lado na abertura. Evite reduzir o produto para acomodar espaços decorativos.
Nos demais produtos, para preservar a composição aprovada, use por padrão uma coluna central de até 850 px, fundo marfim (#fbf9f3), faixa em verde petróleo, títulos fortes em Nunito Sans ou equivalente e preço em destaque. Mockup 3:2 com largura até 600 px, sem corte. Use o espaçamento da abertura aprovada, com cerca de 16 px entre título, apoio, mockup, resumo e botão, ajustando em telas estreitas sem separar o número da faixa etária da palavra “anos”. Botão verde de pelo menos 56 px de altura e até 390 px de largura. Ajuste cores e tipografia à marca e o formato da arte ao produto.
Selecione as duas referências mais úteis abaixo para orientar os detalhes de execução conforme a variação escolhida. Use identidade e textos originais e imagens próprias ou autorizadas. Não copie marcas, valores, números, depoimentos ou promessas. Não inclua estes nomes ou links na página do cliente.
• Minha Lúdica (minhaludica.online), foco visual no conjunto com prévias à frente e demonstração em fundo branco.
• Método Moeda Forte — PVC en la Práctica (https://metodomoedaforte.site/pvc/). Priorize esta referência para coleções e pedidos de vários mockups. Acompanhe a passagem do conjunto aos guias abertos, dos guias ao resultado em uso e dos bônus individuais ao conjunto na oferta. Adapte a direção de arte ao novo nicho.
• Pack Obra Sem Sobra (pack.escolagestaodeobras.com.br), resuma formatos e quantidades comprovadas e organize ferramentas por etapa do trabalho.
• Kit Engenharia e Construção (bimconstrucoes.shop), diferenças entre versões reais e seus arquivos.
• Alex Wetler (alexwetler.com.br), demonstração do preenchimento até o resultado.
• Obra sem Sustos (obrasemsustos.com.br), dificuldade concreta resolvida com planilha e checklist.
• Smart Obra (lp.smartplanilhas.com.br), uma ferramenta para cada problema e condições de acesso claras.
• Ello (plataforma.ellocursos.com.br), modelos editáveis organizados pela rotina da profissão.
• Rafa Planilhas (rafaplanilhas.com.br), linguagem cotidiana, exemplos no celular e preço simples.

Revisão e entrega
Nunca invente preços, taxas, economia, comparações, descontos, resultados, avaliações, selos, prazos, escassez, contadores ou URLs. Avance no rascunho e indique fora do texto comercial o que falta confirmar. Não ative compras sem um destino real. Não publique por iniciativa própria.
Se pedirem implementação, entregue código responsivo, editável e utilizável, separando as notas do código. Confira a leitura no celular e no computador, imagens, preços, botões, links e destino de cada oferta sem concluir pagamentos. Na revisão móvel, teste 375 × 667, 390 × 844 e 430 × 932. Confira a abertura inteira com o primeiro botão visível, as seções seguintes sem cortes e a ausência de notas repetidas sob os botões. Informe apenas os testes realmente executados, diferenciando revisão do código de validação em navegador.`;

// Role-specific guidance for a coordinated collection. Keep the page facts
// in the live request and its handoffs so the demonstration never becomes stock copy.
function collectionBrief(name){
  const spelling=' '+editorial+' Preserve a grafia exata do nome aprovado e de cada peça, inclusive acentos, maiúsculas e espaços. Confira título, capas, legendas, bônus e oferta com os originais.';
  const type=' Em títulos e preço, prefira um peso nativo legível e uma fonte alternativa de largura normal. Em Impact e outras condensadas, use o peso regular da face e espaçamento normal, sem peso sintético 900, letter-spacing negativo ou -webkit-text-stroke. Confira no celular e no computador se as letras ficam separadas e se os algarismos, a vírgula e os centavos do preço informado ficam nítidos, inclusive com a fonte alternativa.';
  const details=' Em tabelas e listas, preserve as células, marcações, linhas e textos completos das fichas originais autorizadas. Quando a foto não puder reproduzir esses dados com fidelidade, deixe a área de detalhe livre de exemplos gerados. Na montagem, sobreponha a ficha original como elemento img posicionado por CSS sobre a área reservada, com proporção e alinhamento corretos, sem recortar conteúdo. Nunca redesenhe dados ou invente itens.';
  switch(name){
    case 'Copy':
      return 'Parta de uma situação cotidiana que o público reconhece. Ligue o problema a uma ação possível com o material e ao resultado observável. Para cada peça, mostre a decisão que ela facilita. Explique o que o comprador recebe além das prévias apenas se confirmado. Diferencie título, demonstração e benefício da oferta. Use uma chamada de descoberta e outra de compra, sem prometer resultados garantidos.'+spelling;
    case 'Design':
      return 'Use as peças do produto atual como uma família editorial. Monte o conjunto em camadas, com capas ao fundo, peça principal dominante, amostra aberta à frente e bônus reconhecíveis. Preserve proporções, luz lateral, sombras de contato e nomes legíveis. Diferencie os bônus pelo conteúdo em uso e pelo enquadramento. Cada bônus precisa de uma composição própria. Evite ícones genéricos, capturas da página inteira, preços, botões desenhados e objetos que sugiram entregas físicas inexistentes.'+spelling+details;
    case 'UI/UX Pro Max':
      return 'Organize a leitura do celular ao computador. Use a paleta do produto, contraste de títulos e separação clara entre amostras, aplicação e compra. Leve o primeiro toque a #por-dentro sem pular a demonstração. Preserve ampliação, pausa por interação, gesto horizontal, foco de teclado e movimento reduzido. Elimine controles visíveis de movimento, espaços reservados e atalhos para a seção imediatamente seguinte. Garanta que a oferta faça sentido isoladamente.'+spelling+type;
    case 'Revisão':
      return 'Compare as peças disponíveis com o pedido. Confira nomes, contagens e a mesma arte do conjunto na abertura e na oferta. Valide se cada bônus tem imagem própria, cada benefício tem demonstração e cada ação leva ao destino prometido. Procure repetições, lacunas entre prévias e entrega final, sobreposições e cortes no celular. Sinalize preços, descontos, selos e depoimentos sem comprovação. Em prévia privada, preserve a compra desativada. Diferencie inspeção do material de teste em navegador.'+spelling+type+details;
    case agent:
      return 'Integre as contribuições dos especialistas em uma única experiência. Reaproveite a mesma arte do conjunto na abertura e em #oferta. Dê a cada material sua legenda e mostre em #experimente uma decisão que vira ação. Mostre os bônus reais com detalhe funcional e monte uma oferta autossuficiente com benefício, lista de aplicações, extras e condição comercial confirmada. Elimine a repetição de amostras simplificadas quando houver materiais completos. Preserve o caráter privado do teste e a compra desativada na prévia.'+spelling+type+details;
    default:return '';
  }
}

// Inputs to the routing helpers have already been folded by the planner.
const digital=/\b(?:info ?produtos?|produtos? (?:digital|digitais)|materia(?:l digital|is digitais)|kits? (?:digital|digitais|de arquivos)|e ?books?|livros? (?:digital|digitais)|planilhas?|pdfs?|imprimiveis|para imprimir|apostilas?|cursos? (?:on ?line|digital|digitais)|aulas? on ?line|modelos? editaveis|templates?|videoaulas?|minha ludica)\b/;
const page=/^(?:paginas?|landing pages?|sales pages?|lp)\b/;
const namedModel=/\b(?:modelo|padrao|estilo|referencia) (?:d[oea]s? )?(?:pequenos semeadores|(?:metodo )?moeda forte|pvc (?:en la practica|na pratica))\b/;
const modelPage=s=>/^(?:ofertas?|paginas?|landing pages?|sales pages?|lp)\b/.test(s)&&namedModel.test(s);
// Fold quantity adjectives only next to mockups, including in voice dictation.
const mockupTerms=s=>s.replace(/\b(?:vari[oa]s|divers[oa]s|multipl[oa]s|diferentes|quatro|cinco|seis|sete|oito|nove|dez) (?=(?:mock ?ups?|smoke ?caps?)\b)/g,'');
// A moving display of existing materials belongs to the page. A separate
// Instagram carousel remains an independent deliverable.
function gallery(s){
  if(/\b(?:instagram|facebook|tiktok|redes sociais|feed|posts?|postagens?|anuncios?|divulgar|promover|separad[oa]s?|a parte|quiz|vsl|roteiro|videos?|reels?|banners?|tema shopify)\b/.test(s))return false;
  if(/^(?:(?:agora|eu|quero|faca|gere|crie|escreva|me|de|so|apenas|uma?|[oa]s?) )*(?:legendas?|copy|texto|banner|mock ?up|logo|imagem|foto|titulo)\b/.test(s))return false;
  if(!/\b(?:mock ?ups?|smoke ?caps?|amostras|entregaveis|fichas|previas|materiais)\b/.test(s))return false;
  return /\b(?:carrossel|galeria|faixa (?:de|com)|deslizante|passando|deslizando|rolando|em movimento|passem|passarem|deslizem|deslizarem)\b/.test(s)||
    /\bsecao (?:de|com) (?:os )?(?:mock ?ups?|smoke ?caps?)\b/.test(s);
}
const visualPage=s=>/^pagina(?: (?:da|para a) (?:minha |nossa )?oferta)? com (?:[oa]s? |\d+ |dois |tres )?(?:mock ?ups?|smoke ?caps?)\b/.test(mockupTerms(s))||
  (page.test(s)&&gallery(s));
const creation=/\b(?:refaca|refaz|refazer|recrie|crie|cria|criar|faca|faz|fazer|implemente|implementar|monte|monta|montar|elabore|desenvolva|entregue|quero|preciso|gere|escreva|prepare) (?:(?:pra mim|para mim|aqui|em \w+(?: (?:do|de) \w+)?|de|uma|a|minha|essa|esta|nova|outra|primeira|completa) )*((?:paginas?|landing pages?|sales pages?|lp)\b.*)/;
function requested(noun){
  const target=noun.replace(/^(?:(?:implemente|implementar|construa|construir|elabore|desenvolver|entregue|programe|redigir|uma|a|minha|essa|esta|nova|primeira|completa|outra) )+/,'');
  if(modelPage(target))return true;
  if(/\b(?:na|para a|da) (?:minha |nossa )?(?:pagina|landing page|lp)\b/.test(target)&&gallery(target)&&
    !/^(?:avalie|analise|revise|confira|critique)\b/.test(target))return true;
  if(digital.test(noun)&&/^(?:(?:copy|texto) complet[oa]|(?:codigo )?html(?: responsivo)?|codigo) (?:da|para a|dessa) (?:pagina|landing page)\b/.test(noun))return true;
  if(digital.test(target)&&/^site (?:pra |para |de )?(?:vendas?|vender|divulgar)\b/.test(target))return true;
  return page.test(target)&&(
    /^(?:landing pages?|sales pages?|lp|pagina completa (?:do|da|para|de)|paginas? (?:(?:de|do|da|para|pra) )?(?:vendas?|vender|produto|colecao|oferta)|pagina inicial)\b/.test(target)||
    visualPage(target)||
    digital.test(target)||/^pagina (?:pra|para|pro|do|da|de) (?:o |a |um |uma |meu |minha |esse |essa )*(?:guia|curso|kit|material|planner)\b/.test(target)
  );
}
// The product or target language can precede the requested deliverable.
function inBrief(s){
  if(!digital.test(s))return false;
  const match=creation.exec(s);
  if(!match||/\b(?:nao|sem|como|explique|ensine|revise|avalie|analise|banner|legenda|video|quiz|vsl|funil)\b/.test(s.slice(0,match.index)))return false;
  return requested(match[1])||/^pagina (?:pra|para|pro|do|da|deste|dessa|desse)\b/.test(match[1]);
}
// A commissioned sales page is an artifact. Advice, status questions and
// narrowly scoped editorial work can still return plain text or a fragment.
function needsDocument(s,hasProposal){
  if (/\b(?:sem|nao (?:gere|envie|entregue|escreva)) (?:o |um )?(?:html|codigo)\b/.test(s))return false;
  if (/\b(?:apenas|so|somente|exclusivamente) (?:a |o |uma? )?(?:copy|textos?|estrutura|analise|roteiro|imagem|mock ?up|briefing)\b/.test(s))return false;
  if (/\b(?:nao (?:escreva|crie|gere|monte|implemente|entregue)|sem (?:criar|gerar|montar|implementar)) (?:a |uma )?pagina\b/.test(s))return false;
  if (/^(?:(?:agora|mestre|por favor) )*(?:como|quando|onde|qual|voce ja|ja publicou|analise|avalie|explique|sugira|revise)\b/.test(s))return false;
  if (gallery(s)){
    if(mockupAdvice(s)||/\b(?:apenas|so|somente) (?:a |o |uma? )?(?:secao|carrossel|trecho|galeria)\b/.test(s))return false;
    return true;
  }
  if (/\b(?:quero|entregue|preciso|gere|escreva) (?:d?[oe] |um )?(?:html|codigo)(?: responsivo| completo)? (?:da|para a) pagina\b/.test(s))return true;
  const order=creation.exec(s);
  const target=order?.[1]||s.replace(/^(?:(?:com|incluindo) )?(?:a |uma )?/,'');
  if (!page.test(target))return modelPage(s.replace(/^(?:(?:agora|mestre|por favor|crie|cria|monte|faca|faz|gere|quero|uma|a|nova) )+/,''));
  if (/^paginas? (?:institucional|inicial|(?:de |da )?colecao)\b/.test(target)&&!hasProposal)return false;
  if (modelPage(target)||visualPage(target))return true;
  return hasProposal||/\b(?:pagina completa|pagina de vendas?|landing page|sales page|info ?produto|para vender|em html|remodelada|pagina funcional)\b/.test(target)||digital.test(target);
}
function editing(s){
  const edit=mockupTerms(s).replace(/^(?:(?:mestre|pronto|agora|por favor|me|pode|quero|que|voce|apenas|so|somente) )+/,'');
  if(gallery(edit)&&!/^(?:avalie|analise|revise|confira|critique)\b/.test(edit))return true;
  if(/\b(?:banner|reels?|legendas?|postagens?|posts?|carrossel|quiz|vsl|roteiro|tema shopify|funil|email|e mail)\b/.test(edit))return false;
  if(/^(?:use|aplique|siga|adote|troque para|refaca (?:no|nesse)) (?:o |a )?(?:modelo|padrao|estilo|referencia)\b/.test(edit)&&namedModel.test(edit))return true;
  // A portrait supplied during a page revision belongs to that page.
  // A separate commission to create a new image stays with Design.
  if(/\b(?:autor(?:a|ia)?|expert|especialista)\b/.test(edit)&&
    !/\b(?:separad[oa]|divulgar|instagram|facebook|anuncio|a parte(?! d[aeo] ))\b/.test(edit)&&
    /^(?:(?:la|ai|no final|depois das duvidas|tambem|e) )*(?:ess[ae]|est[ae]|aqui esta|segue|(?:a )?foto d[ao]|(?:o )?nome d[ao]|[oa] autor(?:a|ia)? (?:e|se chama)|coloc[ae]|coloque|inclua|adicione|acrescente|use|troque|troca|altere|ajuste|mude|substitua|retire|remova|tire|faltou|falta|cade|esqueceu|deix[ae])\b/.test(edit))return true;
  if(!/\b(?:separad[oa]s?|a parte(?! d[aeo] )|divulgar|promover|instagram|facebook|anuncio)\b/.test(edit)&&
     /^(?:(?:e|voce|tambem|so|ainda|ai|agora) )*(?:faltou|faltaram|falta|faltam|ficou faltando|esqueceu|nao colocou|nao incluiu|cade|coloca|inclua|adicione|insira|acrescente|remova|tire|ajuste|mova)\b/.test(edit)&&
     /\b(?:bonus|reviews?|avaliac(?:ao|oes)|depoimentos?|oferta da pagina|(?:parte|secao) (?:d[aeo] )?(?:oferta|preco|compra|conteudo|duvidas|faq|demonstracao|amostra))\b/.test(edit))return true;
  if(/^(?:traduza|adapte|localize|faca a versao|versao) (?:para|pra|pro|em|ao)\b/.test(edit)||
     /^(?:(?:em|no|na|para) )?(?:espanhol|portugues|ingles|frances|italiano|alemao)\b/.test(edit))return true;
  const pageAsset=/\b(?:bonus|n[ae]sta pagina|nessa pagina|na pagina|modulos?|entregaveis|amostras)\b/.test(edit);
  if(/^(?:crie|faca|gere) (?:[oa]s? |uma? )?(?:imagens|imagem|fotos?|capas?|mock ?ups?)\b/.test(edit)&&!pageAsset)return false;
  const insertMockups=/^(?:coloc[ae]|coloque|inclua|adicione|insira|acrescente) (?:os )?mock ?ups\b/.test(edit);
  if(!/\b(?:separad[oa]s?|a parte|divulgar|promover|instagram|facebook|anuncio)\b/.test(edit)&&
    /^(?:coloc[ae]|coloque|inclua|adicione|insira|acrescente|troque|substitua|mude|ajuste|retire|remova|use|refaca|melhore|crie|gere|faca)\b/.test(edit)&&
    (insertMockups||mockup.test(edit)&&(pageAsset||namedModel.test(edit)||/\b(?:principal|do pacote|do kit)\b/.test(edit))||/\b(?:secao de bonus|bonus da pagina)\b/.test(edit)))return true;
  const change=/^(?:mud[ae]|alter[ae]|ajust[ae]|troque|troca|encurte|reescrev[ae]|reformule|substitua|retire|remova|tire|coloque|inclua|adicione|melhor[ae]|edite|mova|use|escolho|deix[ae]|corrij[ae]|refaca|refaz|implemente|traduza|adapte|mantenha|aumente|diminua|reduza)\b/.test(edit);
  const section=/\b(?:titulos?|subtitulo|headline|botao|botoes|cta|primeira dobra|abertura|oferta|preco|checkout|garantia|depoimentos?|avaliac(?:ao|oes)|reviews?|previa|demonstracao|faq|duvidas|rodape|secao|pagina|landing page|segunda opcao|primeira opcao|terceira opcao|html)\b/.test(edit);
  return (change&&section)||/^(?:(?:o|a) )?(?:preco|valor|checkout|link de pagamento|prazo de acesso|garantia) (?:(?:e|sera|vai ser|agora|correto|https|r)\b|\d|x+$)/.test(edit);
}
function partOfPage(rawLeft,head,verb){
  // A list of exclusions or content inside the page is not a second job.
  if(gallery(head))return true;
  if(/^(?:entregue|gere|implemente|monte) (?:a|essa|esta) (?:mesma )?pagina (?:em (?:codigo|html)|funcional|responsiva|pronta)\b/.test(head))return true;
  if(/^de cada (?:um dos )?bonus\b/.test(head))return true;
  // A byline after a comma can otherwise be misread as the imperative “dê”.
  if(/^de (?!uma? |[oa]s? )\w+(?: \w+){0,4}$/.test(head)&&
    !/\b(?:legendas?|posts?|dicas?|ideias?|sugestoes?|opcoes|exemplos?|titulos?|\d+)\b/.test(head))return true;
  // A tracker or printable calendar in the kit isn't a social posting schedule.
  if(!verb&&/^(?:um |o )?calendario\b/.test(head)&&
    (/\b(?:bonus|brinde|incluido|do kit|de regas?|de plantio)\b/.test(head)||/\b(?:fichas|itens|arquivos|inclui|acompanha)\b/.test(rawLeft))&&
    !/\b(?:separado|a parte|editorial|redes sociais|instagram|facebook|tiktok|feed|posts?|postagens?|publicacoes|conteudo|divulgar|promover)\b/.test(head))return true;
  if(!verb&&/\b(?:sem|nem|nao (?:quero|inclua|use|crie|gere)) (?:\w+ ){0,6}(?:quiz|vsl|cadastro|video|formulario|funil)$/.test(rawLeft)&&
    /^(?:um |uma |o |a )?(?:quiz|vsl|funil|video de vendas)\b/.test(head))return true;
  if(/\b(?:separad[oa]s?|a parte|divulgar|promover|instagram|facebook|anuncio|banner|post|reels|legenda|email|e mail)\b/.test(head))return false;
  if(assetRequest.test(mockupTerms(head))&&(mockup.test(head)||pageImage.test(head)||/\b(?:imagens|imagem|fotos?|capas?) (?:d[ao]|para [oa]) (?:produto|curso|kit|material)\b/.test(head)))return true;
  return /^(?:cri[ae]|escrev[ae]|redija|prepare|faca|defina|gere|entregue|ajuste|reescreva) (?:(?:o|a|os|as|uma?|dois|duas|tres|\d+|opcoes|de) )*(?:titulos?|subtitulos?|cta|chamadas?|botoes|botao|faq|copy|texto da pagina|oferta da pagina|rodape|demonstracao|preco|primeira dobra)\b/.test(head);
}

const mockup=/\b(?:mock ?ups?|smoke ?caps?)\b/;
const pageImage=/\b(?:imagens|imagem|fotos?|capas?) (?:\w+ ){0,6}(?:bonus|produto principal|secao da pagina)\b/;
const assetRequest=/^(?:(?:agora|por favor|me|voce|pode|quero que|tambem|pra mim|cri[ae]r?|ger[ae]r?|faca|fazer|refaca|produza|desenhe|inclua|adicione|coloque|coloca|com|as?|os?|uma?|uns|umas|dois|duas|tres|\d+|nov[oa]s?|propri[oa]s?|cada|arquivos? de) )*(?:mock ?ups?|smoke ?caps?|imagens|imagem|fotos?|capas?)\b/;
// "Uma direção de arte de editora infantil" is a visual constraint following
// an explicit commission. It is not a request for art direction alone.
function visualOrder(s){
  s=mockupTerms(s);
  return mockup.test(s)&&/^(?:(?:mestre|design|designer|agora|por favor|me|voce|pode|quero que|consegue) )*(?:cri[ae]r?|ger[ae]r?|faca|fazer|produza|desenhe) (?:(?:as?|os?|uma?|uns|umas|dois|duas|tres|\d+|nov[oa]s?) )*(?:mock ?ups?|smoke ?caps?|imagem|imagens|fotos?|capas?)\b/.test(s)&&
    !/\b(?:so|apenas|somente|exclusivamente) (?:[oa] |uma? )?(?:direcao|texto|copy|ideia|conceito|briefing)\b/.test(s);
}
function mockupAdvice(s){
  return (mockup.test(s)||pageImage.test(s))&&
    (/\b(?:briefing|prompts?|consultoria|diagnostico|sugestao|sugestoes|ideias?|dicas?|como (?:criar|fazer|gerar|montar|faco)|devo usar|quero saber|explique|descreva (?:[oa]s? )?(?:mockups?|imagens|imagem)|analise|avalie|revise)\b/.test(s)||
      /\b(?:direcao (?:de arte|visual))\b/.test(s)&&!visualOrder(s));
}
function adviceForPage(s){
  return /\b(?:pagina de vendas?|landing page|sales page|pagina de infoproduto)\b/.test(s)&&
    mockupAdvice(s)&&!/^(?:analise|avalie|revise|confira|critique)\b/.test(s);
}
function mockupOptOut(s){
  s=mockupTerms(s);
  if(/\b(?:nao (?:use|utilize|acione)|sem(?: (?:usar|utilizar|acionar))?) (?:o |a |nenhuma? )?(?:gerador|ferramenta|geracao) de (?:imagens|imagem|mock ?ups?)\b/.test(s))return true;
  return /\b(?:sem|nao|nem|evite) (?:(?:quero|preciso|precisa|deve|que|voce|gere|gerar|crie|criar|usar|use|fazer|faca|incluir|inclua|[oa]s?|uma?|nov[oa]s?|nenhuma?) )*(?:mock ?ups?|smoke ?caps?|imagens|imagem|artes?|fotos?|arquivos?|geracao)\b/.test(s);
}
function skipDesign(s){
  return mockupAdvice(s)||(mockup.test(s)&&mockupOptOut(s))||(/\bdirecao de arte\b/.test(s)&&!visualOrder(s));
}
// Only a current request for original artwork can enable the native Codex tool.
// The ordinary page, including its printable previews, needs no extra tool.
function createMockups(s,full=s){
  s=mockupTerms(s);
  // "Carrossel com os mockups" requests layout, not new artwork.
  if(gallery(s)&&!/\b(?:ger[ae]r?|cri[ae]r?|refaca|produza|desenhe|faca) (?:(?:[oa]s?|uma?|nov[ao]s?|dois|tres|\d+|arquivos? de) )*(?:mock ?ups?|smoke ?caps?|imagens|imagem|fotos?|capas?)\b/.test(s))return false;
  if(!mockup.test(s)&&!pageImage.test(s))return false;
  if(mockupAdvice(s)||/\b(?:so|somente|apenas|exclusivamente) (?:[oa]s? )?(?:copy|textos?|html|codigo|descricao|titulos?)\b/.test(full))return false;
  if(mockupOptOut(full))return false;
  if(/\b(?:mock ?ups?|smoke ?caps?) (?:\w+ ){0,2}(?:em|com|usando) (?:html|css|svg)\b/.test(s))return false;
  if(/\b(?:reaproveite|reutilize|preserve|mantenha|enviad[oa]s?|anexad[oa]s?|existentes?|ja pront[oa]s?)\b/.test(s))return false;
  return /\b(?:cri[ae]r?|ger[ae]r?|faca|fazer|refaca|produza|desenhe|inclua|adicione|coloque|coloca|com|e) (?:(?:as?|os?|uma?|uns|umas|dois|duas|tres|\d+|nov[oa]s?|propri[oa]s?|tambem|cada|arquivos? de) )*(?:mock ?ups?|smoke ?caps?|imagens|imagem|fotos?|capas?)\b/.test(s);
}

const artInstructions='Use a ferramenta nativa de imagem agora para criar os mockups solicitados na página. Gere um arquivo por composição solicitada em ordem de uso. Respeite a quantidade pedida e siga a sequência do conjunto, das amostras internas, dos resultados em uso e dos bônus, pulando o que não foi solicitado. Reuse o arquivo do conjunto em #oferta. Crie a peça visual, sem capturar o site inteiro. Preserve o texto da entrega e inclua no HTML cada arquivo gerado, na ordem de geração, com src="orbita-mockup-1", src="orbita-mockup-2" e assim por diante. O painel ajustará esses nomes para os downloads. Se uma peça faltar, faça essa composição em HTML e CSS e sinalize a pendência. Não invente caminhos. Entregue a página final em complemento às imagens.';
// Keep actual image bytes in the private asset store. Resolve references to
// the same local filenames that the client provides on download.
function bindMockups(text,files){
  const missing=new Set();
  const resolved=text.replace(/\borbita-mockup-([1-9]\d*)\b(?:\.(?:png|jpe?g|webp))?/gi,(token,n)=>{
    if(files[Number(n)-1])return files[Number(n)-1];
    missing.add(n);
    return token;
  });
  return missing.size?resolved+'\n\n**Prévia incompleta.** Faltam os arquivos de mockup '+[...missing].join(', ')+'.':resolved;
}
function bindAttachments(text,images,store){
  const missing=new Set();
  const result=text.replace(/<img\b[^>]*>/gi,tag=>tag.replace(/(\ssrc\s*=\s*)(["'])orbita-anexo-([1-9]\d*)\2/i,(token,prefix,quote,n)=>{
    const image=images[Number(n)-1];
    if(image)return prefix+quote+store(image)+quote;
    missing.add(n);
    return token;
  }));
  return missing.size?result+'\n\n**Prévia incompleta.** Confira as imagens anexadas '+[...missing].join(', ')+'.':result;
}
// The static preview discards <use>. Resolve only simple local drawings before
// handing the HTML to the existing sanitizer. No network, scripts or new tags
// are enabled in the preview. Unsupported drawings get the usual HTML retry.
function expandLocalMockups(html){
  if(!/<use\b/i.test(html))return html;
  if(html.length>2_000_000)return '';
  const parts=new Map(),drawing=/<svg\b[^<>]*>[\s\S]*?<\/svg\s*>/gi;
  const attr=(tag,key)=>tag.match(new RegExp('\\s'+key+'\\s*=\\s*(["\'])([^"\'<>]*)\\1','i'))?.[2];
  for(const [svg] of html.matchAll(drawing)){
    const stack=[];
    for(const token of svg.matchAll(/<(\/?)(g|path|rect|circle|ellipse|line|polyline|polygon|text|tspan)\b[^<>]*>/gi)){
      if(stack.length>100||parts.size>20000)return '';
      if(!token[1])stack.push(token);
      if(!token[1]&&!token[0].endsWith('/>'))continue;
      const start=stack.pop();
      if(start?.[2]!==token[2])return '';
      const id=attr(start[0],'id');
      if(id)parts.set(id,parts.has(id)?null:svg.slice(start.index,token.index+token[0].length));
    }
  }
  const use=/<use\b[^<>]*?(?:\/>|>\s*<\/use\s*>)/gi;
  let count=0,remaining=2_000_000-html.length;
  function expand(tag,depth=0){
    const ref=attr(tag,'(?:xlink:)?href');
    const part=ref&&/^#[\w.-]+$/.test(ref)&&parts.get(ref.slice(1));
    if(!part||depth>8||++count>256||(remaining-=part.length)<0||
      /<(?!\/?(?:g|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|use)\b)/i.test(part))throw new Error('unsupported');
    const x=attr(tag,'x')||'0',y=attr(tag,'y')||'0';
    if(![x,y].every(v=>/^-?(?:\d+\.?\d*|\.\d+)$/.test(v)))throw new Error('position');
    const attrs=['transform','class','fill','stroke','stroke-width','opacity'].map(key=>{
      const value=attr(tag,key);
      return value&&/^[\w#.,% ()+-]+$/.test(value)?' '+key+'="'+value+'"':'';
    }).join('');
    const copy=part.replace(/\sid\s*=\s*["'][^"'<>]*["']/gi,'').replace(use,nested=>expand(nested,depth+1));
    return '<g'+attrs+'><g transform="translate('+x+' '+y+')">'+copy+'</g></g>';
  }
  try{
    const result=html.replace(drawing,svg=>svg.replace(use,tag=>expand(tag)));
    return /<use\b/i.test(result)||result.length>2_000_000?'':result;
  }catch{return ''}
}
function supportsPage(name,focus){
  if(!['Copy','Design','Desenvolvimento','Revisão','Produto e oferta','Temas Shopify','Marca'].includes(name))return false;
  if(gallery(focus)&&/\b(?:paginas?|landing page|lp)\b/.test(focus))return true;
  if(/\b(?:legendas?|banners?|reels?|posts?|postagens?|carrossel|anuncios?|email|e mail)\b/.test(focus))return false;
  return /\b(?:paginas? de (?:vendas?|oferta|info ?produtos?)|landing pages?|sales pages?|modelo pequenos semeadores)\b/.test(focus)||
    (/\b(?:paginas?|ofertas?|lp)\b/.test(focus)&&namedModel.test(focus));
}
module.exports={agent,guide,pattern,collectionBrief,supportsPage,requested,editing,inBrief,needsDocument,partOfPage,digital,skipDesign,adviceForPage,createMockups,artInstructions,bindMockups,bindAttachments,expandLocalMockups};
