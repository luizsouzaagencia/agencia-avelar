# 06 • BetterMe Pilates

**Espanha · fluxo 4739 · consulta em 14/12/2026 · abertura e configuração pública**

A [URL original](https://betterme-pilates.com/es/first-page-generated?flow=4739) redirecionou para a [abertura em espanhol](https://betterme-pilates.com/es/first-page-brand-palette?flow=4739). O [levantamento, ficha 08](../levantamento.md) agrupa 72 IDs desse fluxo em vários idiomas.

**Força da evidência.** A abertura estava no HTML. As demais etapas constam da configuração enviada com a página, nos campos `quiz.structure[0]`, `quiz.structureGroups[0]`, `appNavigation.steps` e `generatedSaleFunnel.pagesInfo` do estado inicial. O inventário contém **53 registros internos** com 35 perguntas, 17 telas informativas e um carregador. Inclui alternativas mutuamente exclusivas e uma entrada oculta. Não equivale a 53 telas exibidas. Não houve navegação interativa, fornecimento de dados, pagamento ou captura de tela.

## Entrada observada

A página nomeia o produto e em seguida pede a faixa etária. Quatro botões com imagem, faixa de texto e seta oferecem **18–29, 30–39, 40–49 e 50+**. Há links para termos e privacidade próximos às opções e, na área de documentos, para FAQ e políticas de assinatura e reembolso. Não foi encontrado preço nem vídeo de venda nessa abertura.

**Leitura para o agente.** A escolha combina reconhecimento e clique. Repetir a pergunta de idade exata mais tarde, como ocorre no inventário, exige explicar sua utilidade. Se a faixa for suficiente, manter somente a faixa.

## Mapa configurado

A numeração é a posição no inventário depois da entrada. Cada linha conduz à próxima posição aplicável. Os números entre parênteses indicam quantidades de respostas disponíveis. O comportamento de avanço e retorno por gesto não foi testado.

| Bloco | Posições e conteúdo | Leitura estratégica e risco a testar |
|---|---|---|
| Perfil | 01 apresenta adesão e menções na mídia. 02 pergunta sobre experiência com Pilates (2). 03 devolve uma mensagem. 04 pergunta o objetivo principal (2). 05 ou 06 adapta a resposta. 07 permite escolher outras metas (5, múltipla). | Reconhecer o nível da pessoa antes de aprofundar as perguntas. Verificar qualquer número ou menção antes de usar. |
| Perfil corporal | 08 corpo atual (4), 09 corpo desejado (4), 10 variação de peso (3), 11 rotina curta, 12 tempo desde a melhor forma (4). | A rotina curta responde à falta de tempo. Comparações corporais podem constranger e têm utilidade limitada para escolher uma aula. |
| Atividade | 13 flexibilidade (4), 14 frequência (4), 15 regiões de interesse (6, múltipla), 16 devolutiva, 17 esforço em escadas (4), 18 limitações (3, múltipla), 19 caminhadas (4). | A frequência volta na oferta. Evitar coletar limitações sem finalidade clara e sem condições de tratá-las. |
| Experiências e barreiras | 20 abordagens anteriores (5) e 21 treinos tentados (6), ambas múltiplas. 22–24 escalas de cinco pontos sobre motivação, exposição em público e tempo ou energia. 25 página informativa. 26 carrossel de citações com ressalva. | Uma barreira pode justificar uma amostra de treino em casa. O título interno de 25 sugere objeções, mas as variáveis também mencionam suplemento vendido à parte. A mensagem exibida não foi confirmada. |
| Rotina | 27 trabalho (4), 28 dia típico (3), 29 energia (4), 30 água (4), 31 sono (4). | O horário pode mudar a sugestão. Cortar perguntas que não mudarem a entrega. |
| Nutrição | 32–34 horário de cada refeição (4 por tela), 35 dieta (10), 36 ou 37 prévia de cardápio em moldura de celular, 38 indicação profissional (2), 39 especialistas. | A prévia torna o conteúdo mais concreto. Verificar escopo do produto e credenciais. |
| Dados e devolutiva | 40 acontecimentos ligados ao peso (8, múltipla). 41–44 entradas de altura, peso, meta e idade. 45 recapitula a análise por grupos. 46 perfil de bem-estar. | Vários dados sensíveis seguidos podem elevar o abandono. Preferir uma explicação antes do primeiro campo necessário. |
| Horizonte e confiança | 47 evento próximo (8, inclusive sem evento), 48 data, 49 campo de data oculto, 50 ou 51 gráfico ou marcos, 52 reconhecimentos, 53 carregador. | A existência de um prazo pode mudar o calendário. Não foi confirmado o comportamento de 48 quando a pessoa não tem evento. Evitar projetar resultados garantidos. |

```mermaid
flowchart TD
  A["Abertura · quatro faixas etárias"] --> B["01–04 · experiência e objetivo"]
  B --> C{"Mercado"}
  C -->|EUA| D["06 · devolutiva"]
  C -->|Demais| E["05 · devolutiva"]
  D --> F["07–12 · perfil"]
  E --> F
  F --> G["13–26 · atividade e barreiras"]
  G --> H["27–35 · rotina e alimentação"]
  H --> I["36 ou 37 por mercado · 38–39 especialistas"]
  I --> J["40–49 · medidas, perfil e evento"]
  J --> K{"Perda de peso e um dos cinco mercados?"}
  K -->|Sim| L["51 · marcos"]
  K -->|Não| M["50 · gráfico"]
  L --> N["52–53 · reconhecimentos e preparação"]
  M --> N
  N --> O["E-mail, nome e gráfico pós-contato"]
  O --> P["País e raspadinha"]
  P --> Q["Oferta e checkout configurados"]
  Q -.-> R["Cadastro, duas ofertas adicionais e download"]
```

## Regras que podem orientar testes

| Dado de origem | Efeito identificado na configuração |
|---|---|
| Experiência em 02 | Cada uma das duas respostas seleciona um título e uma orientação diferentes em 03. |
| Objetivo em 04 | Em 05, título e orientação variam por resposta. Existem imagens por idioma. EUA usam a entrada 06 em vez de 05 e 37 em vez de 36. |
| Frequência em 14 | A variável de checkout `fitnessLevel` indica avançado para quase todos os dias, intermediário para várias vezes na semana e iniciante por padrão. É uma segmentação comercial. A adequação física não foi avaliada. |
| Regiões em 15 | Em 16, a mensagem distingue seleção única de múltipla e o título contém regras por região. |
| Mercado e direção da meta | Para perda de peso em Reino Unido, Nova Zelândia, EUA, Austrália ou Canadá, 51 substitui 50. Após o contato, a mesma condição seleciona o gráfico com dois destaques. A Espanha fica na opção padrão se identificada como país do visitante. O idioma espanhol sozinho não determina o país. |

**Casos derivados das regras, sem envio de respostas.** Em ES, com treino várias vezes por semana e uma região, esperar nível intermediário, mensagem no singular e gráfico padrão. Nos EUA, com meta de perda de peso, treino quase diário e duas regiões, esperar nível avançado, texto plural e marcos. Em um quiz próprio, mudar a frequência ao voltar deve atualizar a recomendação e a oferta.

## Oferta configurada

A navegação prevê e-mail, nome, uma de duas versões do gráfico, ajuste de país, raspadinha e a rota `/checkout/reason-to-believe`. As variáveis dessa rota incluem nível de treino, gráfico, carrossel de imagens, três avaliações, FAQ e CTA **Obtener mi plan**. Depois aparecem cadastro, pacote premium de Pilates em casa, oferta adicional do tipo `one-time` e download. O cadastro e as ofertas adicionais estão no mapa do aplicativo. Não houve acesso a essas telas.

A lista inicial de planos está vazia. Preço, moeda, renovação, desconto real, formas de pagamento, garantia, itens adicionais no pedido e condições de reembolso não foram verificados. A presença de políticas no rodapé não estabelece os termos de um plano específico.

## Direção visual confirmada no HTML e CSS

- **Tema.** Fundo `#FFFCF5`, cartões `#F7F1E8`, texto `#1F1000`, faixa de ação `#332726`, texto claro `#FFFEFA` e destaque `#816955`. Gilroy como fonte principal e Inter como secundária.
- **Abertura.** Título em caixa alta com 32 px, peso 600 e entrelinha 1,06. A partir de 1024 px a regra muda para 48 px e entrelinha 1,08. A margem inicial abaixo do título é 8 px. O tema declara raio de 24 px para botões gerais.
- **Cartões.** Grade inicial de duas colunas de 136–186 px, duas linhas de 156–196 px, intervalo de 16 px e 20 px nas laterais. Aos 768 px passam a duas colunas de 186–243 px, com intervalo de 24 px. Aos 1024 px passam a quatro de 243–264 px. Cada cartão tem raio de 16 px, faixa inferior com 12 px de preenchimento e seta. O rótulo base usa 16 px e peso 600.
- **Movimento.** O CSS declara aumento de 5% na imagem em 0,6 s ao passar o ponteiro. A entrada configura movimento de 300 ms e aparecimento de 500 ms. Efeitos por toque, botão voltar, desempenho, contraste calculado e dimensões renderizadas em celulares não foram testados.

## Adaptação recomendada

Prototipar uma abertura com quatro cartões originais e uma pergunta sobre experiência. Mostrar logo em seguida qual parte do plano muda com a resposta. Comparar com uma versão que guarda a explicação para o resultado. Medir avanço, correções ao voltar, chegada à oferta e compra confirmada. A configuração pública sustenta esse teste, sem provar qual variante vende mais.
