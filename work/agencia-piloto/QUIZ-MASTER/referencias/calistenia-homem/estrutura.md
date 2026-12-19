# Calistenia Asiática H40+ • Estrutura e objetivo das 38 telas

**Brasil · consulta em 14/12/2026 · leitura estática da versão pública**

O [quiz Calistenia by Atlas](https://quiz-calistenia-homem-5790.vercel.app/) usa uma sequência de **38 telas até a venda**. São 21 telas de alternativas, três de medidas, 12 de explicação ou resultado, uma de espera e uma de venda com vídeo. A sequência permanece igual em todos os caminhos acessíveis pelos controles analisados. Algumas respostas mudam o conteúdo da tela seguinte ou do resumo. Nenhuma altera o preço ou o checkout.

O ponto mais útil para um novo quiz aparece nas telas **9 e 10**. A pessoa indica as áreas que quer priorizar e vê na sequência como o programa trataria essas prioridades. O ponto mais problemático aparece nas telas **31 a 37**. A experiência usa escolhas reais para apresentar gráficos, prazos e resultados que o código define de antemão.

## Alcance da análise

O índice de busca não conseguiu abrir a referência. A consulta HTTP direta retornou o [HTML com os estilos](https://quiz-calistenia-homem-5790.vercel.app/), a [configuração das telas](https://quiz-calistenia-homem-5790.vercel.app/assets/build/funnel-data.cb7b3b72f8.js) e a [aplicação que as monta](https://quiz-calistenia-homem-5790.vercel.app/assets/build/app.3c32376b35.js). A numeração segue a posição no arquivo de dados, começando em 1. Os nomes internos das etapas repetem números e às vezes invertem a ordem. Por isso cada linha também traz o identificador técnico da tela.

Os fatos abaixo descrevem o comportamento programado. Os objetivos de conversão e riscos são **hipóteses**. Não há dados de tráfego, desempenho ou lucro nesta fonte. As afirmações clínicas, depoimentos, quantidades de alunos e resultados aparecem como argumentos do anunciante, sem validação independente. Nesta leitura não foram executados scripts, reproduzidos vídeos ou enviados dados.

## Mapa do percurso

```mermaid
flowchart TD
  A["1–4 · Idade, identificação e método"] --> B["5–8 · Objetivo, situação atual e desejo"]
  B --> C["9 · Áreas de interesse"]
  C -->|Uma ou mais| D["10 · Frase com as áreas"]
  C -->|Sem seleção| E["10 · Frase geral"]
  D --> F["11–16 · Formato e experiência"]
  E --> F
  F --> G["17 · Mudança de peso"]
  G -->|Opção 1| H["18 · Texto e imagem A"]
  G -->|Opção 2| I["18 · Texto e imagem B"]
  G -->|Opção 3| J["18 · Texto e imagem C"]
  H --> K["19–21 · Motivação e desconforto"]
  I --> K
  J --> K
  K --> L["22–23 · Intensidade e quatro semanas"]
  L --> M["24–30 · Medidas e hábitos"]
  M --> N["31–32 · Comparativo e espera"]
  N --> O["33–35 · Projeção, perfil e argumento de venda"]
  O --> P["36–37 · Confiança e resumo"]
  P --> Q["38 · Vídeo"]
  Q -->|381 segundos de sessão| R["38 · Oferta, perguntas frequentes e 4 botões"]
  R --> S["Checkout Lastlink"]
```

**Como ler as tabelas.** Em uma escolha simples, o botão muda de estado e a tela avança cerca de 220 ms depois. Em múltipla escolha, o botão inferior confirma. Nas telas 7, 9 e 20, esse botão permite avançar sem marcações. Nas outras telas, a palavra “botão” indica avanço manual para o próximo número. As alternativas e perguntas estão resumidas.

### 1 a 11 • Do primeiro toque à proposta de treino

| Tela e ID | Conteúdo, controle e uso da resposta observados | Objetivo de conversão provável | Risco e decisão para um novo projeto |
|---|---|---|---|
| 1 · `rPgRSG` | Banner e retrato ao lado de quatro faixas, 30–39, 40–49, 50–59 e 60+. Escolha simples. Anuncia teste de um minuto, plano por idade, resultado gratuito e privacidade. | Dar uma razão para tocar sem exigir cadastro. A idade é recuperada logo depois. | O título H40+ convive com uma faixa de 30–39. Verificar público, tempo real e acesso aos termos. |
| 2 · `xjZrL2` | Imagem de grupo e frase que insere a idade escolhida em uma alegação de participação. Botão e aviso de encerramento no dia. | Criar identificação imediata ao devolver um dado reconhecível e reduzir a sensação de começar sozinho. | A contagem permanece igual para todas as idades. Só usar números verificáveis por recorte e datas reais. |
| 3 · `Fg6Khd` | Imagem com pergunta sobre contato prévio. Três opções distinguem prática, familiaridade sem prática e novidade. Há um percentual alegado de iniciantes. | Acolher quem nunca treinou e permitir que um praticante se reconheça. | Todos seguem para a mesma explicação. Testar permitir que quem já conhece pule fundamentos. |
| 4 · `3VrNZ9` | Explicação ilustrada da modalidade, com destaque para uso do peso corporal, casa e pouco equipamento. Botão. | Resolver a dúvida sobre o que é necessário para começar. | A alegação de ausência de esforço exagera a facilidade. Mostrar espaço, materiais e tempo reais. |
| 5 · `p4LAVY` | Três objetivos ilustrados, com escolha única entre redução de peso, força e disposição. Muda o texto de foco na tela 37. | Definir a prioridade pela qual a pessoa avaliará a oferta. | A devolutiva demora 32 telas. Antecipar um exemplo ligado ao objetivo. |
| 6 · `fkNoGL` | Quatro figuras para descrever o físico atual. Escolha simples. Sem uso posterior identificado na apresentação. | Facilitar autodescrição visual e criar referência para comparar com a meta. | Rótulos corporais podem constranger. Suprimir se a resposta não mudar uma recomendação. |
| 7 · `GN604W` | Seis incômodos em lista múltipla com emojis, cobrindo corpo, energia, sono e intimidade. Um sétimo caminho de cuidado geral avança sozinho. Há botão e nota de sigilo. | Permitir reconhecer mais de um motivo para buscar ajuda e oferecer saída neutra. | O atalho está em outro campo e não limpa escolhas anteriores. Evitar coletar intimidade sem uso e tornar alternativas excludentes quando necessário. |
| 8 · `wFVyd6` | Três imagens de físico desejado. Escolha simples, sem mudança posterior identificada. | Mudar da descrição de dificuldades para a visualização de um objetivo. | Pode duplicar a finalidade da tela 5 e reduzir a identificação de quem quer apenas mobilidade. |
| 9 · `LC7WXq` | Quatro imagens para selecionar áreas de interesse. Múltipla escolha de abdômen, peitoral, braços e pernas. Botão permite nenhuma. | Dar controle sobre o foco e criar uma expectativa verificável já na próxima tela. | Incluir uma opção explícita de corpo inteiro e conferir se o resumo respeita as escolhas. |
| 10 · `3vue4o` | Imagem e descrição das aulas. As escolhas da tela 9 viram uma frase em ordem predefinida. Sem escolha, menciona o corpo inteiro. Botão. | Demonstrar que houve escuta antes de pedir mais dados. | O título continua centrado no abdômen mesmo quando a pessoa escolhe só pernas. Ajustar título e exemplo juntos. |
| 11 · `as90YO` | Imagem, duração de sete minutos por dia, mecanismo alegado e botão que convida a criar o treino. | Tratar objeções de tempo e esforço na transição para questões de capacidade. | A chamada pode dar a entender que o resultado já vem. Ainda há 26 telas antes da venda. Informar o que o próximo bloco exige. |

### 12 a 23 • Experiência, dificuldades e intensidade

| Tela e ID | Conteúdo, controle e uso da resposta observados | Objetivo de conversão provável | Risco e decisão para um novo projeto |
|---|---|---|---|
| 12 · `a2tpz4` | Quatro frequências, desde prática quase diária até ausência de exercício. Escolha simples. Combina-se com a tela 3 nas telas 34 e 37. | Calibrar a percepção de dificuldade e justificar um ponto de partida. | Frequência geral e experiência na modalidade são coisas distintas. Explicar qual delas orienta o nível. |
| 13 · `GgiXad` | Foto de movimento identificado como agachamento no arquivo. Conforto percebido em duas opções. | Tornar a avaliação mais concreta que uma pergunta genérica sobre condicionamento. | A resposta não altera o plano visível. Dar uma alternativa de incerteza e não solicitar execução física. |
| 14 · `5HmiP9` | Imagem e quatro intervalos de flexões consecutivas, incluindo zero. Escolha simples. | Permitir autoavaliação rápida, inclusive para quem está começando. | A quantidade não participa do cálculo de nível identificado. Usar apenas se houver adaptação verificável. |
| 15 · `2FVxxT` | Imagem de referência e quatro alternativas de flexibilidade, uma de incerteza. | Oferecer uma resposta legítima a quem não sabe estimar sua capacidade. | Terceira pergunta seguida sem consequência aparente no resultado. Testar condensar as três. |
| 16 · `DN98zI` | Três rotinas com emojis, de pouca movimentação a atividade frequente. Nota sobre supostos alunos antes sedentários. Alimenta a linha de estilo de vida em 34. | Separar atividade cotidiana de prática esportiva e acolher iniciantes. | Manter a distinção clara na interface e remover estatísticas sem fonte. |
| 17 · `Pf57iH` | Três descrições de facilidade de ganho ou perda de peso. Cada opção grava um de três nomes de biotipo. | Criar curiosidade pela classificação que virá a seguir. | Uma escolha declarada determina diretamente o rótulo. Não apresentar o resultado como avaliação biológica. |
| 18 · `bjMTSA` | Mostra o nome atribuído em 17. Uma de três combinações de texto e imagem é exibida. Botão. | Demonstrar diferença perceptível entre respostas e sustentar o interesse no plano. | A segunda descrição fala em perda lenta embora a alternativa anterior mencione facilidade em perder peso. Conferir coerência de cada par pergunta–resumo. |
| 19 · `CvHqNq` | Imagem e quatro períodos desde a última percepção positiva sobre o próprio corpo. Escolha simples. | Recuperar uma motivação pessoal depois de um bloco técnico. | Pode induzir vergonha ou pressupor insatisfação. Perguntar qual conquista a pessoa valoriza hoje. |
| 20 · `EKhNUT` | Duas regiões de desconforto em seleção múltipla ilustrada. A alternativa de ausência de dor avança sozinha. Há botão. | Antecipar a objeção de que a atividade pode ser incompatível com a condição atual. | Os campos podem guardar dor e ausência de dor juntas. As promessas de adaptação não aparecem nas regras de saída. |
| 21 · `AiITme` | Mesma imagem, argumento de baixo impacto, cinco destaques coloridos e botão com ou sem dor relatada. | Tranquilizar quem hesita em começar e explicar o formato proposto. | A fala sobre dor é inadequada quando a pessoa declarou não ter dor. Não prometer segurança universal ou alívio. |
| 22 · `ox1NsU` | Quatro escolhas de intensidade, incluindo delegar a decisão ao responsável. É possível voltar. | Dar autonomia sem exigir conhecimento prévio. | A opção delegada não produz uma intensidade concreta na tela seguinte. Explicitar o critério ou retirar essa alternativa. |
| 23 · `dzqHGb` | Repete a preferência e apresenta quatro cartões semanais com uma sequência fixa de benefícios. Botão. | Dar forma ao plano e tornar visível a organização do primeiro mês. | A intensidade escolhida altera a frase, mas o calendário permanece igual. Em projetos próprios, detalhar entregas semanais e deixar resultados individuais em aberto. |

### 24 a 30 • Medidas e hábitos

| Tela e ID | Conteúdo, controle e uso da resposta observados | Objetivo de conversão provável | Risco e decisão para um novo projeto |
|---|---|---|---|
| 24 · `0pAnGS` | Altura em régua arrastável, de 100 a 250 cm, com opção de polegadas. Começa em 180 cm. Nota justifica o uso e botão avança. | Adiar uma pergunta pessoal até a pessoa entender a proposta. | O padrão já conta como resposta válida. Permitir digitação, teclado, confirmação explícita e saída sem informar. |
| 25 · `Adxzn9` | Peso atual na mesma régua, de 30 a 300 kg, com opção de libras. Começa em 70 kg. Botão. | Oferecer uma referência numérica para o resumo. | Quem apenas continua pode receber uma análise de dados que jamais informou. Não calcular um perfil sobre padrões silenciosos. |
| 26 · `A0t9gu` | Peso desejado, com os mesmos limites e padrão de 70 kg. Botão. O valor volta em 33 e 37. | Permitir que a própria pessoa expresse a meta. | Não há comparação com o peso inicial nem com o objetivo. Testar metas iguais, superiores e inferiores sem projetar mudanças corporais. |
| 27 · `zYVD0U` | Quatro alternativas ilustradas por emojis sobre ingestão de água. Escolha simples. | Ampliar a percepção de que a rotina completa será considerada. | Há categorias vagas e o efeito da resposta no plano visível não foi identificado. Remover se não houver consequência útil. |
| 28 · `XwYoiD` | Quatro faixas de duração do sono com emojis. Escolha simples. | Preparar o argumento de recuperação e energia. | O resumo não mostra como o sono afetou a indicação. Priorizar uma preferência de horário se o produto tiver horários diferentes. |
| 29 · `PhCsLj` | Cinco alternativas alimentares com imagens externas. Só é possível marcar uma. | Ligar o quiz à oferta de alimentação que aparecerá na venda. | Restrições podem coexistir. Não prometer um plano alimentar adaptado com base nessa classificação única. Testar imagens indisponíveis. |
| 30 · `KpW7sl` | Três estados de energia com emojis. A aplicação armazena um código textual diferente do rótulo mostrado. | Encerrar as perguntas de rotina retomando disposição e abrir a transição para o resultado. | A regra de leitura do perfil procura palavras que os valores gravados não contêm. Testar cada valor real armazenado. |

### 31 a 38 • Antecipação, resultado e oferta

| Tela e ID | Conteúdo, controle e uso da resposta observados | Objetivo de conversão provável | Risco e decisão para um novo projeto |
|---|---|---|---|
| 31 · `GQQxo3` | Um gráfico SVG substitui a imagem cadastrada. Duas curvas fixas comparam trajetórias com e sem o programa. O texto indica alta chance de sucesso. Botão para concluir. | Mostrar um contraste simples e incentivar a conclusão. | Nenhuma resposta determina as curvas ou a alegação de probabilidade. Usar um calendário de atividades verificáveis. |
| 32 · `oSe6nL` | Barra de 0 a 100% em 6,5 s, seguida de cerca de 180 ms até avançar. Carrossel de três imagens de antes e depois a cada 2 s, além de duas imagens da configuração. | Manter atenção durante a espera e reforçar prova social. | O relógio determina o percentual. O código local não aguarda um cálculo remoto. Eliminar a espera simulada e exigir autorização e fonte para relatos. |
| 33 · `S1LVoT` | Gráfico descendente com peso atual e alvo em balões. Marca início, dias 7, 14 e 28. Repete o peso desejado em uma previsão. Botão. | Tornar a meta pessoal e facilitar a leitura de um prazo. | A geometria é fixa mesmo quando o peso desejado é maior ou igual. Nunca transformar uma preferência em previsão clínica. |
| 34 · `WMQdBq` | A aplicação troca a métrica padrão e oculta os cinco alertas configurados. Em seu lugar, calcula IMC com uma casa decimal, mostra uma escala, um alerta e três linhas sobre rotina, nível e metabolismo. Botão. | Dar uma síntese das respostas e justificar a recomendação. | Há cálculo aritmético de IMC, mas os textos sobre hormônios e metabolismo não derivam de uma medição. Limitar o perfil ao que a pessoa declarou. |
| 35 · `mIOvKG` | Duas imagens e texto fixo sobre vitalidade, libido e testosterona, com botão de intenção de iniciar. | Aproximar o argumento técnico de uma motivação emocional. | A mensagem é igual para todas as respostas e faz afirmações clínicas sem demonstração. Substituir por uma demonstração do produto. |
| 36 · `YlEzOQ` | Três graus de confiança para uma data calculada como hoje mais 28 dias. Escolha simples e a mesma saída nos três casos. | Obter um pequeno compromisso antes do resumo. | Não há alternativa de recusa nem tratamento específico da incerteza. Oferecer uma amostra para quem quer conhecer melhor. |
| 37 · `plnPrv` | Cartão comparativo com foto, pesos, categorias de gordura, barras de treino, foco derivado da meta da tela 5 e data futura. Botão. | Recapitular a transformação proposta antes da página de vídeo. | O nível final é sempre avançado. A categoria de gordura é inferida do IMC atual. Exibir somente preferências e próximos passos verificáveis. |
| 38 · `oE6633` | Título e vídeo vertical. O conteúdo abaixo do vídeo aguarda um prazo de sessão. Ao liberar, há quatro botões para o mesmo checkout e três repetições do preço. | Demonstrar o produto, responder a objeções e permitir comprar em diferentes pontos da leitura. | O tempo bloqueia inclusive quem já decidiu. Há inconsistência de garantia e escassez programada. Oferecer preço e compra acessíveis sem assistir a um vídeo. |

## O que muda de verdade

### Ordem e condições

Os controles apontam para a próxima posição ou deixam o destino vazio, o que produz o mesmo avanço. A tabela de navegação contém uma exceção com alvo na tela 21, mas a chave de origem não aparece entre os controles deste arquivo. A passagem de 20 a 21 já ocorre pela ordem natural. Há seis blocos condicionais em 18, três textos e três imagens. Nenhum deles cria uma etapa adicional.

**A posição 39, `r0VjXE`, está fora do caminho observado no código.** É outra página de venda, com três períodos de acesso, preços de R$ 47, R$ 77 e R$ 97 e links Kirvano. Os quatro botões da tela 38 apontam diretamente para fora do quiz. Não foi encontrada uma regra que leve visitantes à posição 39. Não classificá-la como teste A/B, oferta posterior ou página exibida após compra.

### Personalização e pontos cegos

| Entradas | Efeito no código de apresentação | O que verificar em uma adaptação |
|---|---|---|
| 1 → 2 e 34 | A faixa aparece na mensagem inicial e influencia um teste textual de idade no perfil. | Conferir se o argumento tem fonte para cada faixa e se a idade é mesmo necessária. |
| 3 + 12 → 34 e 37 | O nível de treino usa frequência e contato anterior. Prática quase diária produz o nível intermediário. Prática semanal depende de já ter treinado. Quem pratica algumas vezes por mês é classificado como retomando. | A aplicação também procura “sim” no texto. Como o reconhecimento sem prática usa internamente `simsim`, testar qual valor prevalece. No fluxo normal, a função consulta primeiro o rótulo visível, diferenciando conhecer de praticar. |
| 5 → 37 | O objetivo escolhe entre três mensagens de foco. | A prioridade de 5 pode competir com a de 9. Definir qual prevalece e mostrar a razão. |
| 9 → 10 | Uma lista de equivalências transforma áreas em ações. Usa ordem fixa e uma frase geral sem marcação. | As quatro áreas permitem 16 combinações contando a lista vazia. Conferir concordância, repetição e título de todas. |
| 16 → 34 | Três categorias de atividade diária viram uma linha de estilo de vida. | Separar atividade cotidiana de nível técnico. |
| 17 → 18 | Relação direta entre as três alternativas e os rótulos endomorfo, mesomorfo e ectomorfo. | Substituir a classificação corporal por uma preferência aplicável e corrigível. |
| 22 → 23 | A frase reproduz a intensidade armazenada. Os quatro cartões semanais são fixos. | Uma indicação de intensidade deve mudar o ponto de partida de forma observável. |
| 24 a 26 → 33, 34 e 37 | Altura e peso atual entram no cálculo de IMC. Pesos aparecem também nos rótulos do gráfico e da comparação. | Testar alteração de unidade e retorno. A régua muda a unidade exibida, mas mantém o valor interno em cm ou kg. |
| 30 → 34 | A regra procura fragmentos equivalentes a exaustão ou variação. As opções armazenam categorias equivalentes a energia quase nula, instável e alta. | Nenhuma das categorias atuais satisfaz essa comparação. A regra ainda pode tomar outro caminho por idade ou IMC. Usar identificadores estáveis para decisões. |
| Relógio → 36, 37 e 38 | O calendário acrescenta 28 dias à data do aparelho em 36 e 37. A validade da promoção em 38 usa o dia da visita. | Separar data relativa de um plano da validade comercial determinada por uma campanha real. |

**Doze das 24 telas com resposta** ficaram sem referência posterior identificável no conteúdo ou nas regras locais de resultado. São 6, 7, 8, 13, 14, 15, 19, 20, 27, 28, 29 e 36. A tela 30 é um caso adicional de regra presente com valores incompatíveis. O escopo dessa conclusão é a aplicação pública examinada. Ela não permite afirmar o que um serviço externo ou a área de membros faz.

## Como a tela 38 vende

### Liberação e tempo

Ao montar a tela, o código move tudo o que vem depois do vídeo para um grupo oculto. Guarda o instante da primeira entrada nessa etapa em `sessionStorage`. A liberação ocorre **381 segundos depois, ou 6 min 21 s**. Ao retornar na mesma sessão, o tempo já transcorrido é descontado. O teste usa o relógio da página. Não há exigência de que o vídeo tenha tocado durante esses segundos.

Há três mecanismos separados, todos identificáveis na [aplicação pública](https://quiz-calistenia-homem-5790.vercel.app/assets/build/app.3c32376b35.js).

- **Vagas** — Iniciam em seis e passam a cinco e quatro após 7 e 17 segundos a partir da montagem da tela. Na primeira visita regular, essas alterações acontecem enquanto a oferta está oculta. Ao revelar, a tendência é já mostrar quatro. Uma revisita pode produzir outra sequência temporária.
- **Expiração** — Quando a venda aparece, uma faixa superior vermelha inicia 15 minutos. Ao chegar a zero, muda o estilo da faixa. Nesse trecho não há bloqueio do botão nem mudança de preço. A aplicação recria o relógio ao montar a oferta novamente.
- **Data** — As três caixas de preço preenchem a data promocional com o dia atual. A leitura local não encontrou uma consulta a estoque ou validade da campanha. Não usar essas regras para afirmar escassez.

### Blocos e papel comercial

| Ordem dentro da tela | Elemento observado | Hipótese de objetivo e verificação necessária |
|---|---|---|
| 1 | Título de plano pronto e vídeo vertical com opção de retomar. | Demonstrar o produto e transferir atenção para a apresentação. Medir quantos chegam ao primeiro preço. |
| 2 | Primeiro botão de compra e indicação de vagas após a espera. | Atender quem já se decidiu. Nessa posição o botão aparece antes da primeira caixa de preço. Tornar o valor legível junto dele. |
| 3 | Seis itens apresentam treino, método, calendário, alimentação, articulações e vitalidade. Uma imagem remete ao aplicativo. | Tornar a entrega tangível. Confirmar quais itens são serviços, materiais ou alegações de resultado. |
| 4 | Primeira caixa de preço e segundo botão. | Converter após explicar a entrega principal. Informar produto, moeda, total e prazo de acesso. |
| 5 | Quatro relatos de transformação, estrelas, segunda caixa de preço e terceiro botão. | Responder à dúvida sobre experiências de outros compradores. Autenticidade, autorização e representatividade não verificadas. |
| 6 | Quatro bônus sobre rotina noturna, alimentação, intimidade e suporte diário. Em seguida, imagem e texto sobre devolução. | Reduzir receio de começar sem orientação. Esclarecer que itens fazem parte do produto e reconciliar a garantia. |
| 7 | Sequência de quatro semanas e FAQ de cinco itens, com o primeiro aberto. Aborda iniciantes, tempo, equipamento, acesso e suporte. | Resolver objeções práticas. A FAQ cita cadeira e pequeno espaço, enquanto o início sugere ausência de equipamento. Explicar os requisitos materiais. |
| 8 | Terceira caixa de preço, quarto botão e duas imagens. | Facilitar a compra após a leitura completa sem exigir retorno ao topo. Confirmar que preço e condições permanecem iguais. |

**Condição anunciada.** Nas três caixas, o preço de comparação é R$ 197,00 e o valor de compra é **R$ 57,90, em pagamento único**. A diferença é R$ 139,10, cerca de 70,61%. A página fala em acesso completo e em envio por e-mail e WhatsApp. Duração do acesso, parcelamento e meios de pagamento não ficaram confirmados na entrada pública.

**Garantia contraditória.** Os selos qualificam a garantia de 30 dias como incondicional. O texto detalhado exige ausência de resultado e prova de cumprimento do plano. Antes de reutilizar uma oferta, exigir uma condição única, autorizada pelo responsável e igual em todos os pontos.

**Destino.** Os quatro botões usam a mesma [entrada Lastlink](https://lastlink.com/p/C68BB37B9/checkout-payment/). O HTML inicial do destino retornou o título Calistenia Asiática Atlas. A confirmação do valor efetivo e de eventuais adicionais depende da tela de compra carregada. Nenhum formulário foi enviado. Não há evidência de compra, oferta posterior ou desconto efetivamente aplicado.

## Direção visual e navegação

As medidas vêm dos [estilos da entrada](https://quiz-calistenia-homem-5790.vercel.app/) combinados com as regras da aplicação. Valores em rem abaixo usam a referência de 16 px. A aparência final em cada aparelho requer validação visual.

| Elemento | Regra ou comportamento encontrado | O que aproveitar ou revisar |
|---|---|---|
| Marca e paleta | Faixa de topo `#FAFAFA`, palavra principal em Anton 400 e selo azul. Fundo `#FFFFFF`, títulos `#000000`, texto `#545454`, destaque `#007AFF`. | Hierarquia nítida com uma cor de ação. Conferir contraste dos rótulos e do botão. |
| Tipografia | O arquivo de dados indica Roboto. O CSS aplicado declara Poppins e o motor preserva essa fonte. Texto-base de 16 px, títulos comuns de 1,4 rem no celular e alternativas de 16 px com peso 600. | Auditar o estilo efetivo. As opções de um editor podem ser sobrescritas pelo aplicativo. |
| Celular | Largura externa de até 480 px, conteúdo comum de até 28 rem e recuo de 0,75 rem. Banner acima das idades. A coluna inicial de escolhas ocupa 60% do espaço com retrato sobreposto à direita. | Reservar área para a foto sem cobrir rótulos em telas pequenas. |
| Desktop | A partir de 769 px a estrutura externa chega a 880 px. A abertura permite largura maior, com opções à esquerda e retrato à direita. A coluna comum continua com até 28 rem. Há outras regras a partir de 768 px. | Verificar a transição em 768 e 769 px e a leitura dos cards de quatro semanas. |
| Controles | A aplicação força as listas em uma coluna. Altura mínima de 56 px, raio usual de 16 px, intervalo de 12 px e sombra discreta. Com miniaturas, a altura mínima passa a 88 ou 104 px. A seleção usa fundo, contorno, leve escala e marca ou seta. | Priorizar alvos amplos. Conferir teclado, indicação de seleção para leitor de tela e possibilidade de corrigir uma resposta. |
| Botão de avanço | Em telas anteriores à venda, o último botão de avanço fica fixo na base com largura máxima de 440 px, gradiente de fundo, área segura e espaço inferior reservado de 140 px. Na venda, os quatro botões ficam no conteúdo. | Evitar cobrir a última alternativa. Testar com navegador interno e texto ampliado. |
| Transições e gráficos | Troca de etapa com entrada de 250 ms. A curva em 31 é desenhada em 1,5 s. Há regras parciais para reduzir movimento. O preço em 38 usa 3,4 rem e o vídeo é configurado com largura de até 400 px, proporção 404:720 e cantos de 16 px. | Manter textos e controles legíveis com animações desativadas. |
| Progresso | Barra de 4 px das telas 2 a 37, com transição de 300 ms. O cálculo usa a posição começando em zero, dividida por 38. Na tela 37 chega a cerca de 94,74% e some na venda. | Ajustar o denominador ao percurso visível. O contador numérico usa outra opção de configuração e não está habilitado nessas telas. |
| Retorno | O botão considera a pilha de histórico local, mesmo em etapas com configuração de retorno desabilitada. A aplicação restaura respostas em memória. Ao voltar de 33, a tela 32 inicia outra espera automática. | Pular telas de processamento no retorno e separar o histórico interno do botão nativo do navegador. |

## Atribuição, privacidade e testes

O HTML contém carregadores identificados em comentários como pixel da UTMify e repasse de UTMs. A navegação para um endereço externo copia os parâmetros da página atual que ainda não existam no destino. A função não seleciona apenas UTMs. A aplicação local guarda perguntas, rótulos e respostas em memória e usa armazenamento de sessão para o relógio da venda. Não foi identificada restauração das respostas após recarregamento no arquivo de aplicação. A leitura estática não confirma eventos efetivamente enviados, consentimento, deduplicação ou comportamento de scripts de terceiros.

**Risco de acessibilidade e transparência.** Na entrada, os títulos de termos e privacidade aparecem no arquivo de dados como texto branco sublinhado, sem links nesse bloco. O fundo padrão é branco e o viewport restringe o zoom. Verificar a legibilidade no aparelho, habilitar ampliação e oferecer links reais antes da coleta. Em projeto próprio, impedir que respostas sobre dor, intimidade, peso ou saúde cheguem a URLs, pixels e registros de navegação.

### Matriz de verificação para o Órbita

Casos derivados do código, sem execução nesta análise. O objetivo é testar uma implementação própria.

| Caso | O que conferir na implementação |
|---|---|
| Nenhuma área, uma área e quatro áreas | Frase geral quando vazio, título coerente com uma área e lista sem repetição quando múltipla. Cobrir todas as 16 combinações em teste automatizado. |
| Voltar de 18 e trocar a resposta de 17 | Trocar simultaneamente título, imagem e texto. Eliminar dados incompatíveis com o novo caminho. |
| Marcar um desconforto e depois a opção neutra | Limpar a seleção anterior. Não produzir inferência médica nem enviar o dado para analytics. |
| Alterar unidade e avançar sem tocar na régua | Preservar a medida ao trocar unidade e impedir que o padrão seja tratado como informação declarada. |
| Indicar meta igual, maior ou menor que o valor atual | Nenhuma curva ilustrativa deve se apresentar como previsão calculada. Não garantir resultado em um prazo. |
| Escolher cada nível de energia | Conferir que cada código interno encontra a regra correta e que a resposta muda algo útil. Remover a pergunta se não houver finalidade. |
| Voltar do resultado e recarregar o quiz | Conferir ausência de espera repetida, retorno ao passo editável e preservação apenas dos dados permitidos. |
| Vídeo indisponível ou rede lenta | Preço, condições, entrega, suporte e checkout continuam acessíveis em texto. Nenhuma contagem artificial impede a compra. |
| Quatro botões de venda | Mesmo produto, valor, garantia, moeda e destino. Preservar só parâmetros de atribuição permitidos. Deduplicar eventos por ação real. |
| Celulares e navegador interno | Testar larguras de 320, 360, 390 e 430 px, movimento reduzido, zoom, último item visível e rotação. Confirmar funcionamento em Instagram e Facebook antes de declarar compatibilidade. |

### Experimentos de conversão

1. **Efeito da devolutiva imediata.** Comparar uma explicação geral com outra que retome a escolha de prioridade. Manter constantes o produto, preço e desenho. Medir avanço da explicação para o próximo bloco e chegada à oferta.
2. **Custo das perguntas sem consequência.** Comparar a sequência completa com uma versão que retenha só perguntas usadas na recomendação. Medir tempo mediano, conclusão por início e chegada ao checkout por início. Não gravar as respostas no sistema de eventos.
3. **Transição para venda sem VSL obrigatória.** Comparar uma oferta textual com a mesma oferta acompanhada de vídeo opcional. Mostrar condições e preço imediatamente nas duas versões. Usar início de checkout por visitante da oferta e compra confirmada quando a integração estiver autorizada. A abertura de checkout não comprova venda.
