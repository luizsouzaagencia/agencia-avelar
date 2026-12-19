# Órbita • Agentes e integrações do GitHub

**Pesquisa técnica e proposta de adoção · 18 de dezembro de 2026**  
43 repositórios · 17 perfis de agente · 8 procedimentos de marketing · 24 pedidos de diagnóstico

## 01 / Decisão recomendada

**Começar pela prova de entrega, pela direção de criativos e pela medição de vendas.** O Órbita tem 25 papéis registrados e um conjunto editorial próprio. Um pedido de página pode acertar o especialista e ainda assim terminar sem uma página utilizável. A prioridade é que cada agente consiga provar o que entregou e passar adiante o que o próximo precisa.

| Ordem | Capacidade a acrescentar | Responsável atual | Como reconhecer a melhoria |
|---|---|---|---|
| 0 | Mesma revisão no desenvolvimento, pacote Mac e fluxo do painel | Desenvolvimento + Mestre | O pacote extraído identifica sua versão e conclui o mesmo pedido de teste sem depender da pasta de desenvolvimento. |
| 1 | Revisor de entregas com evidências, inspirado no [Evidence Collector](https://github.com/msitarzewski/agency-agents/blob/main/testing/testing-evidence-collector.md) | Revisão | Uma imagem sozinha reprova um pedido de página. O erro volta uma vez ao autor com captura e localização. Só a nova versão pode ser aprovada. |
| 2 | Diretor de criativos, combinando [estratégia de mídia](https://github.com/msitarzewski/agency-agents/blob/main/paid-media/paid-media-creative-strategist.md), [ganchos](https://github.com/boringmarketer/boring-marketing-skills/blob/main/skills/creative/references/hooks.md) e [ofertas](https://github.com/coreyhaines31/marketingskills/blob/main/skills/offers/SKILL.md) | Copy + Remodelador | Cada benefício se liga a uma evidência do produto e a uma cena. Três aberturas distintas em situação, imagem e argumento. |
| 3 | Controle de mockups, narração e montagem com [Sharp](https://github.com/lovell/sharp/blob/main/lib/composite.mjs) e [HyperFrames](https://github.com/heygen-com/hyperframes/blob/v0.10.42/packages/cli/src/commands/measure/cuts.ts) | Design + Vórtex + CapCut | Arte correta na galeria e no vídeo, uma legenda, áudio completo e projeto que reabre com faixas editáveis. |
| 4 | Analista do funil com [Meta](https://github.com/meta/facebook-nodejs-business-sdk/blob/main/src/objects/ads-insights.js), [GA4](https://github.com/googleanalytics/google-analytics-mcp/blob/main/analytics_mcp/tools/reporting/funnel.py) e registros de pagamento autorizados | Desempenho | Aponta o ponto de perda e distingue compra atribuída de pedido liquidado. Mostra quando faltam dados. |
| 5 | Retomada de tarefas com recibos por etapa, avaliando [Workflow](https://github.com/vercel/workflow/blob/main/docs/content/docs/v5/api-reference/workflow-api/resume-hook.mdx) | Mestre + Desenvolvimento | Interromper depois da voz e continuar sem repetir cobrança, postagem ou montagem. |

**Escolha de produto.** Esses nomes descrevem funções internas. O usuário continua enviando um pedido no Automático. O painel precisa mostrar quem executou cada etapa, qual arquivo foi verificado e o que falta. Um banner simples continua com Design. Uma legenda simples continua com Copy. O Mestre só chama outros especialistas quando a entrega exige.

**Escopo.** Três agentes de pesquisa trabalharam em paralelo em criação, conexões e orquestração. A consolidação cruzou a documentação e o código do GitHub com os arquivos locais. As três frentes foram executadas nesta sessão de pesquisa. Não houve disparo dos 25 papéis no painel, instalação, publicação, acesso a contas de anúncios, criação de vendas ou gasto de créditos de voz. Os testes executados estão na seção 03. Os demais são propostas.

## 02 / Diagnóstico da agência

### O que já existe

A lista de `mestre.cjs` contém Mestre, Funil, VSL, Voz, Quiz, Oráculo, Pesquisa de produto (Minerador), Produto e oferta, Remodelador de Ofertas, Marca, Copy, Design, Vídeo UGC, Social Media, Página de vendas, Temas Shopify, Desenvolvimento, Revisão, Desempenho, Otimizador, CapCut, UI/UX Pro Max, AIOX, Vórtex e HyperFrames. São papéis de execução. Essa contagem não significa 25 processos simultâneos nem 25 modelos diferentes.

| Camada local | Evidência observada | Implicação |
|---|---|---|
| `mestre.cjs` linhas 317–359, 646–800 | Regras tipificam o pedido. O caminho semântico é solicitado quando elas não o resolvem. | Um acerto de palavra pode encerrar a classificação cedo demais. Analisar a ação e o objeto. |
| `agent-flow.cjs`, `mesa.cjs` e `copy-squad.cjs` | Há repasse de contexto, execução e 23 especialidades editoriais com conteúdo de origem fixada. | Adaptar apenas o procedimento útil e registrar sua versão. Evitar mais uma coleção de redatores quase idênticos. |
| `codex-bridge.cjs` linhas 12, 49–62, 148–149, 321 | A ponte usa app-server, sessão efêmera e restrita. Desliga MCPs, plugins, comandos, hooks, Computer Use e multiagente nativo nesta sessão do modelo. | Copiar um TOML ou registrar um MCP no computador não faz o Mestre usá-lo. Manter operações externas em adaptadores autorizados da mesa. |
| `cerebro.cjs` e `otimizador.cjs` | Busca textual, preferências e análise de feedback. | Registrar um exemplo aprovado com marca, produto, evidência e validade. Isso melhora o contexto recuperado. Não se constatou treinamento dos pesos do modelo. |
| `agenda.cjs`, `meta.cjs`, `meta-browser.cjs`, `minerador.cjs` e `remodelador-estudo.cjs` | Existem agenda, tratamento de resultados incertos, pesquisa, importação e estudo de oferta. | Reutilizar as proteções contra duplicação. Melhorar qualidade e rastreabilidade do que foi coletado antes de criar outro publicador. |
| `shopify-sync.cjs` e `work/orbita-vercel/lib/cloud-sales.mjs` | Leitura da loja e consulta em nuvem por proprietário. | Avaliar ingestão de eventos e reconciliação sem depender do Mac. Não foi validada uma loja ativa nesta pesquisa. |
| `capcut-controller.cjs`, `capcut-tracks.cjs`, `capcut-quality.cjs`, `capcut-transcribe.cjs` | Controlador com verificações de projeto, faixas, inspeção do resultado e transcrição. Foram localizados CapCut 10.0.0, FFmpeg, FFprobe e whisper-cli com modelo small. | Preservar o projeto reservado e as faixas editáveis. Testar o MP4 e reabrir a timeline são verificações diferentes. |

### A divergência mais importante

Resumos dos primeiros oito caracteres do SHA-256 dos arquivos. A comparação é de conteúdo em disco. Não determina qual processo estava atendendo o painel e não permite afirmar que a produção está quebrada.

| Cópia | mestre.cjs | mesa.cjs | paginas.cjs | revisao-visual.cjs |
|---|---|---|---|---|
| Desenvolvimento, `2026-12-06/por-essas/work/agencia-piloto` | 0649adcd | fb379902 | 750fb23e | f3e229ee |
| Projeto organizado, `Órbita/02 Projeto/work/agencia-piloto` | 0649adcd | f4761df2 | 1388b4ff | ausente |
| Aplicativo, `Órbita/01 Aplicativo/Orbita-Mac` | 0649adcd | f4761df2 | 1388b4ff | ausente |
| Saída, `2026-12-06/por-essas/outputs/Orbita-Mac` | 0649adcd | 2f741f1f | 1388b4ff | ausente |

Os caminhos são relativos a `~/Documents/Codex`. A documentação de manutenção aponta para a pasta organizada. No desenvolvimento, `mesa.cjs` nas linhas 620–640 e 1383–1435 contém um caminho especial para determinados pedidos de **Pequenos Semeadores**, no Automático e com uma página local anterior disponível. Faz segunda revisão e eventual correção. As demais cópias inspecionadas não têm essas mesmas chamadas. Há ainda uma revisão de escopo distinto em `work/orbita-vercel/lib/visual-review.mjs`.

Em `revisao-visual.cjs`, a análise captura seções completas em 390 e 1440 pixels, mas isola apenas a primeira imagem que encontra em `#bonus img`. Há referências explícitas a leão, elefante, 5 a 8 anos e R$ 19,90. Funcionam como condições desse exemplo. Não generalizar para um novo produto. A revisão também extrai parte do código de `mesa.js` como texto e procura Playwright no ambiente local. A lista de arquivos em `package.py` não inclui o novo revisor e o arquivo avulso de que ele depende. Copiar só o revisor deixaria dependências pendentes.

**Primeira ação sugerida.** Identificar a pasta que inicia o serviço e a versão implantada, comparar diferenças sem sobrescrever arquivos, escolher uma origem canônica e compartilhar o sanitizador como módulo. Empacotar dependências, gerar um identificador de versão visível no diagnóstico e testar o ZIP extraído em diretório limpo. Manter uma reversão disponível. Esta pesquisa não escolheu uma cópia por cima das demais.

## 03 / Testes efetivamente executados

No desenvolvimento, a bateria abaixo passou em duas execuções. São **169 casos distintos, 169 aprovados e zero falhas**. A repetição não foi contada em dobro.

```sh
cd work/agencia-piloto
node --test check-mestre*.cjs check-rotas-expansao.cjs check-paginas.cjs
```

Foram enviados também 16 textos de diagnóstico e oito variações às funções locais em duas cópias, desenvolvimento e aplicativo Mac. As 24 respostas de roteamento coincidiram entre as cópias. A tabela mostra o plano inicial, sem chamar o modelo nem executar tarefas, consultar uma loja ou publicar. O caso 9 ficou para decisão semântica. R$ 29,90 é um preço fictício de teste de isolamento.

| Nº | Pedido literal | Plano inicial |
|---|---|---|
| 1 | Crie um banner para uma loja de roupa. | Design |
| 2 | Crie uma legenda para o Instagram da loja. | Copy |
| 3 | Crie uma página de vendas completa do kit Horta na Janela com mockups, dois bônus e a oferta de R$ 29,90. Não publique. | Copy → Design → UI/UX Pro Max → Página de vendas → Revisão |
| 4 | Crie um quiz de relacionamento com resultado personalizado e oferta, sem publicar. | Quiz |
| 5 | Crie um criativo para o Pequenos Semeadores. | CapCut |
| 6 | Analise a página e o vídeo da oferta minerada, depois remodele a oferta. | Remodelador de Ofertas |
| 7 | Pesquise 5 infoprodutos de pedagogia com 50 anúncios ou mais no Brasil na biblioteca de anúncios. | Pesquisa de produto |
| 8 | Compare a taxa de conclusão de cada etapa do quiz e diga onde as pessoas estão saindo. | **Quiz** |
| 9 | Compare dois ganchos de anúncio pela taxa de compra, sem publicar. | Rota semântica |
| 10 | Mostre o faturamento, os pedidos pagos e o valor estornado da Shopify. | Desempenho |
| 11 | Procure legendas duplicadas e veja se a narração fala o mesmo produto que aparece em cena. | **Pesquisa de produto** |
| 12 | Crie um tema da Shopify com uma seção de oferta e valide o schema Liquid. | Temas Shopify |
| 13 | Faça uma campanha completa para uma loja de roupas. | Marca → Copy → Design → Social Media → Revisão |
| 14 | Crie uma página de vendas do Pequenos Semeadores, sem publicar. | Página de vendas |
| 15 | Faça um anúncio com voz, música e uma única legenda, editável no CapCut. | Vórtex → Voz → CapCut |
| 16 | Veja qual criativo trouxe mais pedidos pagos no Pix da Vivantia. | Desempenho |
| 17 | Revise as legendas duplicadas desse vídeo. | Revisão |
| 18 | Confira se há duas legendas aparecendo juntas no vídeo. | Revisão |
| 19 | Mostre as métricas do quiz por etapa. | Desempenho |
| 20 | Em que pergunta do quiz as pessoas mais desistem? | **Quiz** |
| 21 | Analise o abandono do quiz por dispositivo e por campanha. | **Quiz** |
| 22 | Procure erros de legibilidade no preço da página. | **Oráculo** |
| 23 | Avalie se o vídeo tem legenda duplicada e se o produto certo está em cena. | Revisão |
| 24 | Quantas pessoas chegaram à oferta do quiz ontem? | **Quiz** |

**Seis casos para revisão de intenção.** Os itens 8, 20, 21 e 24 pedem dados sobre o quiz. Deveriam ir a Desempenho, com Quiz como apoio apenas se for necessário entender a estrutura. O 11 verifica vídeo existente e o 22 pede legibilidade. O destino preferencial seria Revisão, com análise técnica de vídeo ou de página. Se o material estiver ausente, pedir o arquivo ou recuperar a última versão autorizada. As preferências são uma avaliação de produto, não seis falhas comprovadas em produção.

O padrão é reproduzível. A regra de quiz da linha 341 exclui algumas expressões como “métricas do”, sem cobrir todas as formas de pedir análise. Nas linhas 358–359, “procure” junto com “produto” pode sugerir pesquisa e o verbo sozinho pode sugerir Oráculo. Nos casos 17, 18 e 23, a mudança do verbo levou à Revisão. Recomendo reconhecer primeiro operações sobre material existente, depois solicitações de métricas e por fim encomendas novas. Preservar a escolha expressa do especialista e os pedidos simples. Quando houver ambiguidade real, encaminhar à decisão semântica e registrar o motivo.

Para repetir cada linha, a partir da pasta do agente, com o texto como argumento de um script Node local, a lógica foi esta.

```js
const mestre = require('./mestre.cjs')
const entrada = { agent: 'Automático', message: process.argv[2] }
const rota = mestre.needsRouting(entrada)
  ? 'Rota semântica'
  : mestre.plan(entrada).tasks.map(t => t.agent)
console.log(rota)
```

O caso 5, por exemplo, chega a CapCut no plano. Para afirmar que Voz, Copy e música foram realmente executadas dentro da produção, ainda seria necessário conferir os arquivos e os recibos do mesmo pedido.

## 04 / Especialistas e procedimentos para adaptar

### 17 perfis do Agency Agents

Os primeiros dois formam o piloto de maior utilidade. A proposta é anexar as instruções ao papel existente quando o contexto exigir. A [integração Codex do projeto](https://github.com/msitarzewski/agency-agents/blob/main/integrations/codex/README.md) ajuda a entender a conversão. O acesso efetivo às ferramentas continua sob controle do Órbita.

| Perfil e arquivo no GitHub | Onde encaixar | Entrega ou regra proposta |
|---|---|---|
| [Ad Creative Strategist](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/paid-media/paid-media-creative-strategist.md) | Copy e Remodelador | Prioridade alta. Construir uma matriz de dor, mecanismo, evidência e abertura. Propor um teste que altere uma variável de cada vez. |
| [Evidence Collector](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/testing/testing-evidence-collector.md) | Revisão | Prioridade alta. Anexar captura, dimensão, etapa e falha reproduzível. Impedir aprovação apoiada apenas no texto do criador. |
| [UI Finish-Gate Reviewer](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/design/design-ui-finish-gate-reviewer.md) | UI/UX e Revisão | Comparar o resultado com o modelo aprovado e apontar um defeito por captura. Usar no celular antes de liberar a página. |
| [Visual Storyteller](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/design/design-visual-storyteller.md) | Vórtex e Design | Esboçar uma ação visível para cada frase. Se a narração promete demonstrar um guia, a cena deve mostrar o guia correspondente. |
| [Feedback Synthesizer](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/product/product-feedback-synthesizer.md) | Otimizador | Agrupar rejeições por causa e marca. Propor uma mudança pequena e preservar exemplos aprovados como testes. |
| [Tracking & Measurement Specialist](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/paid-media/paid-media-tracking-specialist.md) | Desempenho e Desenvolvimento | Vincular visualização, clique, quiz, etapa e evento de compra. Separar pedidos criados, pagos e devolvidos. |
| [Reality Checker](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/testing/testing-reality-checker.md) | Revisão e Mestre | Bloquear a entrega sem arquivo e conferir o resultado da correção com nova prova independente. |
| [UX Researcher](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/design/design-ux-researcher.md) | Quiz e UI/UX | Identificar em qual etapa uma pessoa trava e qual observação sustentaria a mudança. Separar hipótese de relato de uma pessoa real. |
| [Brand Guardian](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/design/design-brand-guardian.md) | Marca e Design | Manter identidade, fontes e variações por marca. Impedir que o kit infantil apareça na Horta na Janela. |
| [Trend Researcher](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/product/product-trend-researcher.md) | Minerador | Comparar persistência e variedade de criativos por oferta. Declarar o período efetivamente observado e links de origem. |
| [TikTok Strategist](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/marketing/marketing-tiktok-strategist.md) | Social Media e Vórtex | Avaliar abertura, ritmo e retenção nos primeiros segundos. Adaptar ao público brasileiro sem copiar o vídeo ou a marca. |
| [Instagram Curator](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/marketing/marketing-instagram-curator.md) | Social Media e Design | Projetar um carrossel como sequência. Exigir uma foto e composição próprias por slide e conferir o corte no feed. |
| [Social Media Strategist](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/marketing/marketing-social-media-strategist.md) | Social Media | Definir tema e função de cada publicação do calendário. Ajustar o exemplo de canais ao Instagram e ao Facebook. |
| [Paid Media Auditor](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/paid-media/paid-media-auditor.md) | Desempenho | Auditar estrutura e diversidade das campanhas próprias. Entregar pendências para leitura, sem alterar campanhas. |
| [Experiment Tracker](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/project-management/project-management-experiment-tracker.md) | Desempenho | Definir hipótese, métrica de compra, proteção contra piora e janela de leitura antes de iniciar um teste. |
| [Performance Benchmarker](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/testing/testing-performance-benchmarker.md) | Desenvolvimento | Comparar tempo para ver a oferta e estabilidade visual em medições repetidas. Não usar a nota isolada como critério comercial. |
| [Analytics Reporter](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/support/support-analytics-reporter.md) | Desempenho | Explicar a mudança por canal, período e produto, sempre com denominador, incerteza e fonte de dados. |

### Oito módulos de Marketing Skills

Um pedido simples deve carregar somente o contexto e a instrução pertinente. Para uma remodelação completa, seguir a ordem abaixo e compartilhar uma única ficha do produto. O diagnóstico de vendas só começa quando existem dados de campanha.

| Módulo original | Destino na equipe | Aplicação |
|---|---|---|
| [product-marketing](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/product-marketing/SKILL.md) | Produto e oferta | Montar a fonte de verdade com produto, segmento, idioma, diferenciais e restrições. Corrigir a origem antes de redigir. |
| [customer-research](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/customer-research/SKILL.md) | Minerador e Copy | Recolher formulações reais da dor e objeções em fontes permitidas, sem guardar identidades. Marcar inferências separadamente. |
| [offers](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/offers/SKILL.md) | Remodelador | Relacionar cada bônus a uma objeção concreta, esclarecer preço e acesso. Recusar desconto, garantia ou urgência inventados. |
| [ad-creative](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/ad-creative/SKILL.md) | Copy e Vórtex | Produzir aberturas com situações e demonstrações diferentes. Separar benefício, cena e frase falada. |
| [copywriting](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/copywriting/SKILL.md) | Página de vendas | Alinhar promessa do primeiro quadro ao conteúdo mostrado e ao texto da oferta no fim da página. |
| [cro](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/cro/SKILL.md) | UI/UX e Quiz | Localizar fricção de leitura, excesso de campos ou falta de clareza. Priorizar a mudança com melhor evidência. |
| [analytics](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/analytics/SKILL.md) | Desempenho | Definir eventos, identificadores e critérios de sucesso antes de medir uma mudança. |
| [ab-testing](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/ab-testing/SKILL.md) | Otimizador | Alterar uma variável, definir métrica principal e declarar o resultado inconclusivo se faltarem dados. |

### Como mudaria um criativo na prática

**Exemplo fictício de planejamento para uma oferta de economia na feira.** É uma hipótese de teste. Nenhum desses roteiros foi produzido ou apresentado como vencedor. A tabela pressupõe que o produto realmente inclua uma lista por refeição, um comparador de preço por unidade e um planejador de despensa.

| Dor a testar | Primeira frase falada | Primeiro quadro sem som | Demonstração exigida |
|---|---|---|---|
| Dinheiro curto antes do fim do mês | “O dinheiro da feira acabou e ainda faltam oito jantares?” | Calendário com oito dias marcados e a lista aberta na cozinha | Mostrar como transformar os oito jantares em quantidades e riscar o que já existe em casa. |
| Falsa economia | “O pacote em promoção sai mais caro por quilo. Você viu?” | Dois pesos diferentes na prateleira com preço unitário legível | Fazer a conta com valores verificáveis daquela cena. Se o cálculo não confirmar a frase, descartar a abertura. |
| Desperdício | “Você já comprou o que estava escondido no fundo do armário?” | Dois pacotes iguais, um recém-comprado e outro já aberto | Mostrar a revisão da despensa alterando uma linha da lista antes de sair. |

Copy escolhe a dor demonstrável. Vórtex alinha cada frase a uma ação. Design fornece a página real do material. Voz marca os tempos. CapCut monta uma única faixa de legendas, música licenciada e voz separadas. Revisão valida a promessa, o quadro inicial sem som e o encerramento “Saiba mais”, sem preço no anúncio. O valor da oferta continua visível na página de venda. O teste de conversão deve comparar uma variável por rodada. Para comparar as três ideias como conjuntos, identificar o resultado como teste de conceito.

## 05 / Catálogo técnico do GitHub

**Como ler.** “Aproveitar” usa uma capacidade existente ou o contrato da tecnologia que já sustenta a agência. “Adaptar” aproveita um procedimento selecionado. “Testar” pede uma prova privada. “Condicional” exige uma conta, volume, permissões ou uma deficiência medida. “Adiar” indica custo ou sobreposição. “Descartar” vale para a opção descrita no ambiente atual.

**Esforço estimado.** P indica uma regra ou teste localizado. M envolve biblioteca, implantação ou autorização específica. G envolve infraestrutura adicional, migração ou incompatibilidade relevante. São estimativas de integração. O valor da licença de código não cobre serviços, mídia, direitos de voz, modelos ou custos de hospedagem.

Os links nos nomes levam ao repositório. Os links de arquivo levam à revisão exata conferida. A data UTC ao lado indica o commit consultado do repositório, que pode ter modificado outro arquivo. Não é data garantida de lançamento nem atestado de manutenção. Os números identificam as fichas e não representam uma nota.


### Equipe

#### 01 · [Agency Agents](https://github.com/msitarzewski/agency-agents)

**Adaptar** · Esforço P · MIT · [Arquivo dca2ec4d](https://github.com/msitarzewski/agency-agents/blob/dca2ec4dfad654e7e0b355786aa79566ecdeb7d1/paid-media/paid-media-creative-strategist.md) · 2026-12-03

Usar dois papéis primeiro, estrategista de criativos para a Copy e coletor de evidências para a Revisão. Veja os 17 selecionados abaixo.

**Condição de uso.** O conversor para Codex fornece instruções. Ajustar os endereços e pastas de exemplo, fornecer ferramentas pela mesa e impedir aprovação sem anexos.

### Copy e oferta

#### 02 · [Marketing Skills](https://github.com/coreyhaines31/marketingskills)

**Adaptar** · Esforço P · MIT · [Arquivo 90606af7](https://github.com/coreyhaines31/marketingskills/blob/90606af73c0848bc7d86e011a2e305c83961e0b3/skills/offers/SKILL.md) · 2026-12-17

Montar a ficha do produto, levantar objeções, avaliar a oferta e entregar ao redator a prova de cada benefício. Aproveitar oito módulos específicos.

**Condição de uso.** Trocar exemplos de SaaS por produtos brasileiros. Consultar antes o acervo da marca. Reprovar números, garantias ou depoimentos sem origem.

#### 03 · [Boring Marketing Skills](https://github.com/boringmarketer/boring-marketing-skills)

**Adaptar** · Esforço P · MIT · [Arquivo bd5aaeda](https://github.com/boringmarketer/boring-marketing-skills/blob/bd5aaedab44368d76326d98d488697158b886679/skills/creative/references/hooks.md) · 2026-11-17

Classificar aberturas pelo primeiro quadro e pelo benefício percebido sem som. Produzir três hipóteses diferentes com a mesma oferta.

**Condição de uso.** O autor descreve anúncios dos EUA. Validar em português. Não inferir rentabilidade nem incorporar a cadeia de serviços pagos.

### Páginas e quiz

#### 04 · [Impeccable](https://github.com/pbakaus/impeccable)

**Adaptar** · Esforço P · Apache-2.0 · [Arquivo e27f603e](https://github.com/pbakaus/impeccable/blob/e27f603ee6259fd7a7bc1429b9006a1bb3f16bca/README.md) · 2026-12-18

Usar critique, audit e adapt com o UI/UX Pro Max para detectar página genérica, texto minúsculo, excesso de blocos e estouro no celular.

**Condição de uso.** Julgar cada seção pela função. O detector visual precisa da página renderizada. Usar endereço local isolado e preservar os modelos aprovados.

#### 05 · [Playwright](https://github.com/microsoft/playwright)

**Aproveitar** · Esforço M · Apache-2.0 · [Arquivo 1d936c3d](https://github.com/microsoft/playwright/blob/1d936c3de09c0e6dc712938e6c36e867f8065b04/docs/src/test-snapshots-js.md) · 2026-12-18

Ampliar a revisão existente com verificações de tamanho, sobreposição, carregamento de imagens, preço, botões e caminhos até a oferta.

**Condição de uso.** Fixar fontes e navegador por referência. Comparar a captura com o conteúdo esperado. Uma imagem estável pode conter o produto errado.

#### 06 · [Sharp](https://github.com/lovell/sharp)

**Testar** · Esforço M · Apache-2.0 · [Arquivo c9234b9b](https://github.com/lovell/sharp/blob/c9234b9b5c8a70b272a5468b008a2c86558039c0/lib/composite.mjs) · 2026-12-07

Compor kit, mockups e bônus com os mesmos arquivos aprovados em camadas. Conferir se cada carta usa a arte correta e se os dois bônus são distintos.

**Condição de uso.** Composição não cria foto ou perspectiva 3D por conta própria. Conferir binários ARM64, fontes, formatos, dimensões e licença das dependências.

#### 07 · [fast-check](https://github.com/dubzzz/fast-check)

**Testar** · Esforço P · MIT · [Arquivo 0b8f3e64](https://github.com/dubzzz/fast-check/blob/0b8f3e6486ac2beb2c350d4141a62ef62c623e91/packages/fast-check/README.md) · 2026-12-18

Gerar sequências de respostas, empates e retomadas. Salvar a semente e o menor exemplo que quebra a pontuação ou perde o resultado.

**Condição de uso.** Usar funções puras. Cobrir manualmente cada perfil obrigatório e validar o caminho real no navegador. Casos aleatórios não garantem cobertura total.

#### 13 · [axe para Playwright](https://github.com/dequelabs/axe-core-npm)

**Testar** · Esforço P · MPL-2.0 · [Arquivo ff3a772d](https://github.com/dequelabs/axe-core-npm/blob/ff3a772dac499478fb0c312c8dbeaceb3dd31562/packages/playwright/README.md) · 2026-11-24

Verificar automaticamente nomes acessíveis, formulários, estrutura e contraste nas etapas e na oferta depois de cada transição.

**Condição de uso.** Manter teste de teclado, ordem de foco e leitura humana. Corrigir de fato a violação antes de excluir uma regra.

#### 14 · [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci)

**Testar** · Esforço P · Apache-2.0 · [Arquivo 57e41e17](https://github.com/GoogleChrome/lighthouse-ci/blob/57e41e17dc19fb832a4e43c642cdfca0d30f3899/docs/configuration.md) · 2026-12-17

Definir limites de peso e estabilidade visual por página. Repetir medições móveis após incluir galeria e imagens de bônus.

**Condição de uso.** Guardar relatórios privados em disco. Medidas de laboratório variam e não substituem usuários reais. Desabilitar publicação automática.

### Vídeo e voz

#### 08 · [HyperFrames](https://github.com/heygen-com/hyperframes)

**Aproveitar** · Esforço P · Apache-2.0 · [Arquivo ac6882a6](https://github.com/heygen-com/hyperframes/blob/ac6882a6f6a6f4ce6379279fcd5c8206ce33f547/packages/cli/src/commands/measure/cuts.ts) · 2026-12-18

Usar a medição de cortes, fotos por instante e inspeção da composição já disponíveis na versão local. Entregar mapa de cenas a Vórtex e CapCut.

**Condição de uso.** Rever o vídeo final exportado em separado. Um corte não equivale a um gancho. Deixar o serviço Pro e envio externo fora do piloto.

#### 09 · [whisper.cpp](https://github.com/ggml-org/whisper.cpp)

**Aproveitar** · Esforço P · MIT · [Arquivo c331e9ca](https://github.com/ggml-org/whisper.cpp/blob/c331e9ca30b539cb5104150cabd654b6d6cd011c/README.md) · 2026-12-11

Comparar a transcrição local do áudio final com o texto aprovado, marcar trechos ausentes e localizar a chamada final.

**Condição de uso.** Conferir nomes próprios, cifras e trilha alta com audição humana em amostras. O programa e os pesos têm verificação separada.

#### 10 · [ElevenLabs JS](https://github.com/elevenlabs/elevenlabs-js)

**Testar** · Esforço M · MIT · [Arquivo f918b8fa](https://github.com/elevenlabs/elevenlabs-js/blob/f918b8fa1cca1de7c7b0ba2d61e5468d2f1f432b/src/api/resources/forcedAlignment/client/Client.ts) · 2026-12-17

Se o áudio aprovado estiver sem marcações, usar alinhamento forçado com o roteiro e recuperar os tempos das palavras sem gerar outra voz.

**Condição de uso.** Pode consumir créditos e envia a faixa ao serviço. Primeiro reutilizar os tempos atuais. Se o texto divergir, corrigir a origem antes de alinhar.

#### 11 · [Tesseract](https://github.com/tesseract-ocr/tesseract)

**Condicional** · Esforço M · Apache-2.0 · [Arquivo a58c2782](https://github.com/tesseract-ocr/tesseract/blob/a58c27828704192ed08b57bb4bec13bddde730e1/src/api/renderer.cpp) · 2026-12-16

Localizar texto por caixa e confiança nos quadros. Procurar legenda gravada embaixo da legenda nova e preço no encerramento.

**Condição de uso.** Comparar primeiro com Apple Vision já usado na janela do Mac. Exigir persistência temporal e distinguir título, rótulo e subtítulo. Medir falsos positivos.

#### 12 · [PySceneDetect](https://github.com/Breakthrough/PySceneDetect)

**Condicional** · Esforço M · BSD-3-Clause · [Arquivo 30337dd0](https://github.com/Breakthrough/PySceneDetect/blob/30337dd07c3ae399def2d685e3bff3c5c26518b8/scenedetect/detectors/adaptive_detector.py) · 2026-12-05

Comparar o detector adaptativo com o FFmpeg e o HyperFrames em movimentos rápidos, flashes e retornos ao mesmo enquadramento.

**Condição de uso.** Adicionar Python, NumPy e OpenCV só se ganhar precisão e cobertura em cortes rotulados sem aumentar excessivamente a duração da análise.

#### 41 · [CapCut MCP não oficial](https://github.com/falconortiz/capcut-mcp)

**Descartar** · Esforço G · MIT · [Arquivo a8830731](https://github.com/falconortiz/capcut-mcp/blob/a883073131af742e5bff6b5e1e51f19c00a4b6ff/README.md) · 2026-10-15

Estudar apenas a prévia das operações e recuperação de cópias. Preservar o controlador atual do Mac.

**Condição de uso.** O alvo documentado é 9.5.x. Orienta fechar o editor para escrita e recusa projetos cifrados. O requisito local usa a versão 10 aberta.

#### 42 · [ElevenLabs MCP local](https://github.com/elevenlabs/elevenlabs-mcp)

**Descartar** · Esforço G · Descontinuado · [Arquivo c6dc1688](https://github.com/elevenlabs/elevenlabs-mcp/blob/c6dc1688ead5e0e67cdcaa5e336bed647019340c/README.md) · 2026-08-20

Manter a integração de voz já presente. Avaliar somente a função de recuperar tempos quando necessário.

**Condição de uso.** O próprio repositório desaconselha este servidor local. Uma alternativa hospedada exigiria nova análise de dados e permissões.

### Comércio

#### 15 · [Shopify Theme Tools](https://github.com/Shopify/theme-tools)

**Testar** · Esforço P · MIT · [Arquivo 68c40e7f](https://github.com/Shopify/theme-tools/blob/68c40e7fc2160745b90519fb4ecde804605ca26a/packages/theme-check-common/src/checks/index.ts) · 2026-12-18

Integrar Theme Check aos Temas Shopify para detectar erro Liquid, referência de seção ausente e dimensões de imagem antes de entregar.

**Condição de uso.** Executar só em cópia local. Validar também o tema renderizado. Qualquer aplicação na loja continua separada da validação.

#### 16 · [Shopify AI Toolkit](https://github.com/Shopify/Shopify-AI-Toolkit)

**Condicional** · Esforço M · MIT · [Arquivo edc77e43](https://github.com/Shopify/Shopify-AI-Toolkit/blob/edc77e437888c56fb9960f862858792056c8d196/skills/shopify/SKILL.md) · 2026-12-17

Apoiar Desenvolvimento e Temas com documentação e validação de operações GraphQL conforme a versão da API.

**Condição de uso.** Selecionar validadores explicitamente. Desativar telemetria quando aplicável. O conector de desenvolvimento não dá autorização de leitura ou escrita na loja.

#### 17 · [Shopify App JS](https://github.com/Shopify/shopify-app-js)

**Testar** · Esforço M · MIT · [Arquivo b94c8fdb](https://github.com/Shopify/shopify-app-js/blob/b94c8fdb492a6c753827c1b0d3de366582530153/packages/apps/shopify-api/lib/webhooks/validate.ts) · 2026-12-17

Avaliar atualização de pedidos, pagamentos e estornos por eventos na nuvem junto da consulta atual. Verificar assinatura sobre o corpo original.

**Condição de uso.** Associar domínio ao proprietário, deduplicar por entrega e reconciliar ordem dos eventos. Testar repetição e atraso com loja de desenvolvimento.

### Mídia e medição

#### 18 · [Meta Business SDK](https://github.com/meta/facebook-nodejs-business-sdk)

**Testar** · Esforço M · Termos Meta · [Arquivo 83321d06](https://github.com/meta/facebook-nodejs-business-sdk/blob/83321d06ba8c38f7f2a16df5dbaa38cca846c551/src/objects/ads-insights.js) · 2026-12-18

Criar visão por anúncio próprio com gasto, reproduções, cliques e compras atribuídas. Entregar à Copy padrões por ângulo e versão.

**Condição de uso.** Exigir acesso de leitura e conta autorizada. A licença vincula o uso aos serviços do Facebook. Conferir moeda, janela de atribuição, fuso e cobertura.

#### 19 · [Google Analytics MCP](https://github.com/googleanalytics/google-analytics-mcp)

**Testar** · Esforço M · Apache-2.0 · [Arquivo 7354e489](https://github.com/googleanalytics/google-analytics-mcp/blob/7354e4898be71300604621ac61fbf70cc02ab8a8/analytics_mcp/tools/reporting/funnel.py) · 2026-12-14

Medir o abandono da entrada até a oferta, por etapa, campanha e dispositivo. Priorizar relatórios agregados, com acesso restrito à propriedade da loja.

**Condição de uso.** Depende do GA4 e de eventos consistentes. Limitar a leitura. O relatório de funil é experimental. Contagem de eventos não equivale a pessoas em sequência.

#### 20 · [Paid Ads](https://github.com/AgriciDaniel/claude-ads)

**Adaptar** · Esforço P · MIT · [Arquivo c2b4bd3f](https://github.com/AgriciDaniel/claude-ads/blob/c2b4bd3f2194a4d8de8b9f015d9806b0cb71f9e8/plugins/paid-ads/skills/ads-creative/SKILL.md) · 2026-12-13

Reaproveitar auditoria de variedade de criativos e fadiga, comparando períodos curtos e longos na conta própria.

**Condição de uso.** Ajustar critérios ao volume e sazonalidade. Usar diretrizes sem o instalador. Parte do diagnóstico depende de Python. Não alterar orçamento automaticamente.

#### 24 · [TikTok Business SDK](https://github.com/tiktok/tiktok-business-api-sdk)

**Condicional** · Esforço M · MIT · [Arquivo f809c396](https://github.com/tiktok/tiktok-business-api-sdk/blob/f809c396520df2d7b201a9ccc5378d822b728ed3/js_sdk/src/api/ReportingApi.js) · 2026-02-27

Extrair relatórios das campanhas próprias com reportIntegratedGet. Normalizar os identificadores sem somar conversões de plataformas diferentes.

**Condição de uso.** Verificar versão de API e permissões da conta. Consultar uma campanha conhecida. Pesquisa de criativos de terceiros depende de outro produto.

#### 25 · [Google Ads MCP](https://github.com/googleads/google-ads-mcp)

**Condicional** · Esforço M · Apache-2.0 · [Arquivo 70f2665f](https://github.com/googleads/google-ads-mcp/blob/70f2665fda9e56b067428222929b9195d8573e01/ads_mcp/tools_config.yaml) · 2026-12-14

Se houver investimento em Google Ads, restringir a pesquisa de métricas e metadados por conta.

**Condição de uso.** Isolar credenciais e recusar mutações de ativos, critérios e rótulos. Validar dados de uma conta teste e conferir o acesso exigido para produção.

#### 26 · [Microsoft Clarity MCP](https://github.com/microsoft/clarity-mcp-server)

**Condicional** · Esforço M · MIT · [Arquivo e334a9bc](https://github.com/microsoft/clarity-mcp-server/blob/e334a9bc0be55296f5436d678ba3f146839d2f2e/README.md) · 2026-11-17

Quando o funil mostrar queda, investigar cliques repetidos e comportamento da etapa afetada. Começar pelos agregados.

**Condição de uso.** Usar projetos autorizados e mascaramento. Evitar gravações, respostas pessoais e telas de pagamento no Cérebro. Uma gravação isolada não prova causa.

#### 27 · [GrowthBook](https://github.com/growthbook/growthbook)

**Condicional** · Esforço G · MIT no núcleo, exceções · [Arquivo f9d2ac75](https://github.com/growthbook/growthbook/blob/f9d2ac757a1b836bd9a3a7ee91929d69b47f3384/README.md) · 2026-12-18

Com volume e medição confiável, sortear um único teste de abertura, manter a variante por usuário e avaliar compra confirmada.

**Condição de uso.** Planejar amostra, duração e critério de parada antes de expor. Evitar funções empresariais sem licença. Sem tráfego suficiente, sinalizar inconclusivo.

### Mineração

#### 21 · [Meta Ads Library Skill](https://github.com/cuongbigdigi/meta-ads-library-skill)

**Adaptar** · Esforço P · MIT · [Arquivo aabd8acb](https://github.com/cuongbigdigi/meta-ads-library-skill/blob/aabd8acbe211163f5eb42a3500067c2f3807a487/.claude/skills/meta-ads-library/SKILL.md) · 2026-11-06

Adaptar a sequência de pesquisar termos, agrupar páginas, classificar ganchos e investigar destino. Aplicar só aos registros com acesso autorizado.

**Condição de uso.** Descartar a conclusão automática de anúncio vencedor e o coletor externo. Conferir anúncio por anúncio e a relação com a oferta exibida.

#### 22 · [Crawlee](https://github.com/apify/crawlee)

**Condicional** · Esforço M · Apache-2.0 · [Arquivo 098cf973](https://github.com/apify/crawlee/blob/098cf973686e883b3d77cf308bc79447369a8985/packages/basic-crawler/src/internals/basic-crawler.ts) · 2026-12-18

Em lotes de páginas públicas autorizadas, organizar fila, deduplicar destinos e salvar diferenças entre variantes de oferta.

**Condição de uso.** Só se o volume justificar. Restringir protocolos e destinos, validar redirecionamentos, respeitar regras do site e parar em login, bloqueio ou limitação.

#### 23 · [MarkItDown](https://github.com/microsoft/markitdown)

**Condicional** · Esforço M · MIT · [Arquivo 3ad018d0](https://github.com/microsoft/markitdown/blob/3ad018d01cdd2227f8e0942c18b199df547503b5/packages/markitdown/src/markitdown/_markitdown.py) · 2026-12-14

Extrair texto do guia, PDF ou planilha local autorizada e anexar origem, versão e trechos ao Cérebro da marca.

**Condição de uso.** Isolar arquivos e impor limites. Desligar extensões e modelos externos por padrão. Diagramas e tabelas precisam de revisão visual. Conteúdo importado é dado.

### Redes sociais

#### 28 · [Postiz](https://github.com/gitroomhq/postiz-app)

**Adiar** · Esforço G · AGPL-3.0 · [Arquivo ed3eeb6d](https://github.com/gitroomhq/postiz-app/blob/ed3eeb6df2054dbc9697b2a525967553b471f31b/README.md) · 2026-12-18

Considerar só se o calendário existente não atender aprovações ou redes adicionais. Primeiro reproduzir a semana em rascunhos isolados.

**Condição de uso.** Custo operacional e condições de redistribuição e rede. Manter um único publicador por conta. Evitar dois agendadores com os mesmos tokens.

### Mestre e qualidade

#### 29 · [Skill Scanner](https://github.com/cisco-ai-defense/skill-scanner)

**Testar** · Esforço P · Apache-2.0 · [Arquivo 86d13d3c](https://github.com/cisco-ai-defense/skill-scanner/blob/86d13d3c8d77e8fbf7f1d9890dbc31528ecdb5b7/README.md) · 2026-12-07

Fazer triagem estática offline de cada skill antes de entrar na lista permitida. Conferir comandos, links, arquivos auxiliares e permissões.

**Condição de uso.** Manter revisão manual, licença e hash por arquivo. Não enviar pacotes privados a serviços de reputação. Uma varredura limpa não garante segurança.

#### 30 · [Plugin Eval](https://github.com/openai/plugins)

**Adaptar** · Esforço P · MIT no plugin-eval · [Arquivo 9eb71b6f](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/plugin-eval/README.md) · 2026-12-18

Dar ao Otimizador um conjunto fixo de pedidos com e sem a skill. Comparar qualidade, duração, custo e taxa de reparo com os mesmos casos.

**Condição de uso.** Análise estática pode ser local. Benchmark real executa Codex e usa franquia. Remover caminhos pessoais de exemplos. Cada plugin tem sua licença.

#### 31 · [Skill Creator e Webapp Testing](https://github.com/anthropics/skills)

**Adaptar** · Esforço P · Apache-2.0 nestas duas · [Arquivo c82f95bc](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/skill-creator/SKILL.md) · 2026-12-04

Extrair procedimentos de redação, testes cegos e comparação de versões. Reusar o método de verificar a página em navegador.

**Condição de uso.** Escrever uma versão nativa para a mesa em português. Não importar dependências de Claude, scripts de ativação ou outras skills com licença distinta.

#### 32 · [Promptfoo](https://github.com/promptfoo/promptfoo)

**Testar** · Esforço M · MIT, conferir escopo · [Arquivo a48efb36](https://github.com/promptfoo/promptfoo/blob/a48efb3624beacc6a7251e8de539224d0e018fac/site/docs/providers/custom-api.md) · 2026-12-18

Ligar um provedor JS de teste à mesma entrada do Automático e aplicar verificações determinísticas ao arquivo entregue e à rota.

**Condição de uso.** Isolar versões, remover chaves desnecessárias e desabilitar envio de resultados. Começar com node --test. Só adotar se melhorar comparação ou repetição.

#### 33 · [Mock Service Worker](https://github.com/mswjs/msw)

**Testar** · Esforço P · MIT · [Arquivo abc8e470](https://github.com/mswjs/msw/blob/abc8e47049c033ce4db6f178bbb74a306c50ed05/src/node/setup-server.ts) · 2026-12-18

Reproduzir lentidão, limite de requisições, token revogado e resposta perdida depois de um envio aceito.

**Condição de uso.** Apenas em testes com dados fictícios. Bloquear saídas inesperadas. Uma resposta simulada não comprova entrega, postagem ou liquidação.

#### 34 · [Codex SDK](https://github.com/openai/codex)

**Aproveitar** · Esforço P · Apache-2.0 · [Arquivo d2abfee9](https://github.com/openai/codex/blob/d2abfee97a2613191b08d95231d070201629cb08/sdk/typescript/README.md) · 2026-12-18

Usar o contrato de eventos e respostas estruturadas como referência. Preservar app-server, login da conta e operações mediadas pela mesa.

**Condição de uso.** Não trocar o transporte nem habilitar shell global. Sessão efêmera exige salvar o estado do pedido no Órbita, sem depender de identificar a conversa anterior.

#### 43 · [Catálogo antigo de skills](https://github.com/openai/skills)

**Descartar** · Esforço G · Por componente · [Arquivo 49f948fa](https://github.com/openai/skills/blob/49f948faa9258a0c61caceaf225e179651397431/README.md) · 2026-06-24

Preferir os exemplos atuais de plugins e selecionar itens individualmente.

**Condição de uso.** O repositório informa descontinuação. A existência de um manifesto de terceiros não dá licença para redistribuir nem ativa automaticamente ferramentas no Órbita.

### Execução e memória

#### 35 · [Vercel Workflow](https://github.com/vercel/workflow)

**Testar** · Esforço M · Apache-2.0 · [Arquivo 5740909a](https://github.com/vercel/workflow/blob/5740909a21b991433bc29f2f4af927a1d36e07cd/docs/content/docs/v5/api-reference/workflow-api/resume-hook.mdx) · 2026-12-18

Salvar etapas do pedido longo e aguardar o recibo do Mac. Após queda, reaproveitar o áudio e continuar a montagem.

**Condição de uso.** Autenticar a retomada, associar à loja e deduplicar reenvios. Conferir integração com o pacote atual, custos e retenção. A nuvem não abre CapCut com o Mac desligado.

#### 36 · [Inngest JS](https://github.com/inngest/inngest-js)

**Condicional** · Esforço M · Apache-2.0 no SDK · [Arquivo 7d98c8cf](https://github.com/inngest/inngest-js/blob/7d98c8cf464c06c1d28bda3274fb34acd4887b86/README.md) · 2026-12-14

Alternativa orientada a eventos com retentativas por etapa. Útil se a prioridade for executar em mais de uma infraestrutura.

**Condição de uso.** Comparar com Workflow usando o mesmo teste de falha. Adotar só um mecanismo. O SDK não define as condições do serviço e do armazenamento.

#### 37 · [LangGraph.js](https://github.com/langchain-ai/langgraphjs)

**Adiar** · Esforço G · MIT · [Arquivo eeecff32](https://github.com/langchain-ai/langgraphjs/blob/eeecff32682fe99f9dbeecce4aae7fcb940f8db8/libs/langgraph-core/src/interrupt.ts) · 2026-12-17

Estudar estado, interrupção e persistência se os ciclos de revisão se tornarem complexos demais para a mesa atual.

**Condição de uso.** Manter o Mestre como único responsável pela decisão. Reexecução de um nó exige proteger efeitos externos. Migração completa teria risco elevado.

#### 38 · [pgvector](https://github.com/pgvector/pgvector)

**Condicional** · Esforço M · PostgreSQL · [Arquivo e0b76c52](https://github.com/pgvector/pgvector/blob/e0b76c52e352775679567c202acb3da6d97b5097/README.md) · 2026-12-18

Combinar busca textual com similaridade de significado no acervo. Filtrar por proprietário, marca, produto e validade antes da recuperação.

**Condição de uso.** Confirmar extensão no banco. Medir se encontra melhor exemplos aprovados em português. Impedir que uma oferta antiga sobrescreva o preço da atual.

#### 39 · [Transformers.js](https://github.com/huggingface/transformers.js)

**Condicional** · Esforço M · Apache-2.0 no código · [Arquivo 31bc628d](https://github.com/huggingface/transformers.js/blob/31bc628d4fe31242668b04beea3264fd2198d2cc/packages/transformers/src/pipelines/feature-extraction.js) · 2026-12-17

Produzir representações semânticas no Mac sem enviar conversas privadas para um gerador externo de vetores.

**Condição de uso.** Validar modelo multilíngue, licença dos pesos, tamanho, memória e latência. Versionar índice e executar de novo ao mudar o modelo.

#### 40 · [Langfuse](https://github.com/langfuse/langfuse)

**Adiar** · Esforço G · MIT com exceções · [Arquivo 7fefe160](https://github.com/langfuse/langfuse/blob/7fefe1605cb91aae19c6bce48161a3e9583f61c9/LICENSE) · 2026-12-18

Acompanhar tempo, versão da skill, tentativa e estado de cada etapa se o registro atual for insuficiente.

**Condição de uso.** Emitir primeiro eventos técnicos locais. Evitar mensagens, dados pessoais e mídia bruta. Hospedagem própria exige infraestrutura e retenção controlada.

## 06 / Conexões e limites que mudam a decisão

### Minerador e análise dos concorrentes

**Meta.** A documentação da [Ads Archive](https://developers.facebook.com/docs/graph-api/reference/ads_archive/) restringe anúncios que não alcançaram a União Europeia a temas sociais, eleições e política. Portanto a API, sozinha, não confirma o universo de infoprodutos comerciais destinados apenas ao Brasil. O que aparece na interface pública e o que uma integração consegue consultar são coberturas diferentes. Manter a pesquisa autorizada que já funciona, importação de dados e registro de cobertura. A [API Insights](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights) é para desempenho de contas com acesso.

1. Gerar termos por dor, mecanismo e formato, preservando país, idioma, período e o limite literal pedido. “Mais de 40” começa em 41. “50 ou mais” começa em 50.
2. Registrar por anúncio o ID, anunciante, consulta, país, data observada, início disponível, criativo, URL de origem, URL final permitida, tipo de funil e evidências de correspondência. Guardar mídia apenas com autorização. Identificar link expirado e falha de acesso.
3. Deduplicar o mesmo ID entre pesquisas e separar quantidade de anúncios da quantidade de vídeos distintos. Remover apenas parâmetros conhecidos de rastreamento. Preservar identificadores de oferta, idioma e variante. Não fundir todo um domínio ou anunciante.
4. Se o pedido exigir 50 anúncios ativos há mais de cinco dias, contar apenas IDs dessa oferta com estado e idade verificáveis. Distinguir essa condição de 50 anúncios simultâneos durante cada um de cinco dias, que exige históricos de observação. Exibir a data usada e a cobertura incompleta.
5. Analisar o criativo e seguir até a oferta sem enviar dados reais nem concluir checkout. Para quizzes, testar rotas permitidas com respostas fictícias. Se um login ou bloqueio impedir inspeção, marcar a etapa como pendente. Anotar abertura falada, texto no quadro, problema, prova, demonstração, objeção, CTA e aderência da página.
6. Classificar para remodelação por evidência verificável, relevância da dor, clareza do produto e capacidade de demonstrar a solução com ativos próprios. Apresentar o motivo da escolha e o que falta saber. Volume e duração sugerem persistência. Lucro, volume de vendas e retorno de concorrentes permanecem desconhecidos.

**TikTok.** O [Top Ads](https://ads.tiktok.com/resources/help/article/how-to-use-the-top-ads-dashboard) permite estudar aberturas com indicadores de visualização e clique. A [lista de países](https://developers.tiktok.com/docs/en/commercial-content-api-supported-countries) inclui BR, ES e PT. A [página geral da API comercial](https://developers.tiktok.com/products/commercial-content-api/) descreve uma fase restrita a dados da UE. Antes de oferecer a conexão como disponível, comprovar elegibilidade do projeto e testar [consultas por país](https://developers.tiktok.com/doc/commercial-content-api-query-ads). A pesquisa não concede automaticamente permissão para reutilizar imagens, música ou rostos.

### Desempenho e comércio

**Medição proposta.** Registrar eventos de início, etapa vista, resposta concluída, resultado, oferta vista, início do checkout e compra confirmada. Associar identificadores técnicos de campanha, anúncio, variante, oferta e pedido quando autorizados. Não enviar nome, resposta íntima do quiz ou dados de pagamento para o marketing. Comparar usuários que entram na mesma etapa e avançam dentro da janela definida. Exibir contagem, denominador, período, fuso e cobertura. A [API de funis do GA4](https://developers.google.com/analytics/devguides/reporting/data/v1/funnels) é v1alpha. Na sua ausência, indicar quando o relatório mostra só eventos, sem sequência por usuário.

**Exemplo aritmético fictício.** Se 100 sessões elegíveis entram na etapa 4 e 62 dessas mesmas sessões avançam no período, a perda é de 38%. Se 15 chegam ao checkout, 10 pedidos são criados e oito são pagos, o painel deve distinguir essas três medidas. Uma compra atribuída por duas redes continua sendo um pedido. Subtrair estornos na visão líquida. Sem vínculo confiável ao criativo, mostrar “sem atribuição” e informar a proporção.

**Shopify.** Confirmar a [assinatura e os identificadores do webhook](https://shopify.dev/docs/api/webhooks/latest) antes de processar. Deduplicar entregas, tratar reenvios e consultar o estado final para conciliar divergências. Testar pagamento atrasado, estorno parcial, evento fora de ordem e pedido sem país. Mostrar a origem geográfica agregada com critério explícito, evitando inferir localização pela moeda. No desenvolvimento, avaliar o [AI Toolkit](https://shopify.dev/docs/api/ai-toolkit) separado das credenciais de produção.

**Rota e BeeHive.** Manter o pagamento da Vivantia no Físico Brasil exclusivamente na Rota. Uma integração futura de métricas precisaria de autorização e leitura agregada. O Mestre não precisa da chave do gateway, de acesso para mudar o Pix ou de permissão para confirmar pedidos. Não houve teste financeiro nesta pesquisa.

### Mídia, execução e retorno à conversa

- **Vídeo.** A rotina de qualidade já examina cortes, áudio e defeitos técnicos. O limite dos oito planos diz respeito à amostragem de paleta. Em `capcut-campaign.cjs` há inspeção de três quadros por trecho. Sobreposições breves ainda podem escapar. A versão local 0.10.42 do HyperFrames oferece [medição](https://github.com/heygen-com/hyperframes/blob/v0.10.42/packages/cli/src/commands/measure/cuts.ts) e [checagem da composição](https://github.com/heygen-com/hyperframes/blob/v0.10.42/packages/cli/src/commands/check.ts). Usar antes de considerar atualização ou [recursos remotos](https://github.com/heygen-com/hyperframes/blob/main/skills/reverse-any-video/SKILL.md).
- **Voz.** `voz.cjs` nas linhas 146–155 já usa tempos da síntese. Guardar o áudio aprovado e sua impressão digital, reaproveitar marcações válidas e tratar o [alinhamento forçado](https://github.com/elevenlabs/elevenlabs-js/blob/main/src/api/resources/forcedAlignment/client/Client.ts) como recuperação. Se uma cobrança ficar incerta, reconciliar antes de repetir.
- **CapCut.** Antes e depois de montar, confirmar o projeto reservado, a versão compatível, a origem dos arquivos e as faixas. Não mover o foco da aba do usuário. O [ChatCut](https://github.com/openai/plugins/blob/main/plugins/chatcut/README.md) é outro aplicativo. O [Higgsfield](https://github.com/openai/plugins/blob/main/plugins/higgsfield/.mcp.json) introduz um serviço remoto. Nenhum substitui automaticamente a edição no CapCut já aberto.
- **Autonomia.** Persistir o trabalho por etapa e guardar um recibo antes de confirmar. A [documentação do Workflow](https://github.com/vercel/workflow/blob/main/skills/workflow/SKILL.md) exige atenção a repetições. Com o Mac desligado, tarefas locais ficam aguardando. O painel pode mostrar esse estado e continuar as etapas de nuvem que não dependem do arquivo local.
- **Compatibilidade.** O [provedor Codex da versão 0.128.0 do Promptfoo](https://github.com/promptfoo/promptfoo/blob/0.128.0/site/docs/providers/openai-codex-sdk.md) documenta uma faixa de versões do SDK. Usar o provedor JS de testes evita substituir o transporte da agência. O [plugin-eval](https://github.com/openai/plugins/blob/main/plugins/plugin-eval/skills/improve-skill/SKILL.md) contém caminhos de exemplo a adaptar. [Creative Production](https://github.com/openai/plugins/blob/main/plugins/creative-production/.codex-plugin/plugin.json) e [Product Design](https://github.com/openai/plugins/blob/main/plugins/product-design/.codex-plugin/plugin.json) declaram licença proprietária.

## 07 / Plano de validação antes de incorporar

### Como o Mestre deve receber e repassar o trabalho

A entrada cria um pedido com loja, produto, versão da oferta, objetivo, referência autorizada, prazo e ações permitidas. O Mestre decompõe esse pedido em etapas e mostra o responsável atual. Cada agente recebe apenas os dados e arquivos de que precisa. A etapa seguinte recebe a versão e o identificador do resultado, sem depender de adivinhar a partir do chat.

**Ficha de entrega proposta.** Guardar por versão os nomes e identificadores dos materiais, preço e moeda, faixa etária se aplicável, quantidade de bônus, provas de alegações, hashes dos arquivos originais, variantes e instruções de uso. Para uma montagem, guardar também a ordem das camadas e o hash do arquivo gerado. O hash da montagem final não será igual ao das imagens de origem.

**Revisão independente.** Cada apontamento deve identificar a regra, a captura ou trecho, a versão, o comportamento esperado e o agente que pode corrigir. Na primeira falha, devolver ao responsável. Na segunda passagem, verificar a correção e os itens que já estavam certos. Se ainda falhar, preservar a última versão privada e informar o motivo. Evitar laços de repetição e cobranças sem controle.

**Retomada.** Identificar cada ação externa por loja, pedido, etapa e versão. Registrar se foi iniciada, confirmada, falhou antes do envio ou terminou com resposta desconhecida. Buscar o recibo antes de reenviar. Só declarar conclusão com prova válida daquela mesma versão. Para tarefa local, mostrar “Aguardando o Mac” e manter o mesmo pedido aberto.

### Pilotos propostos no Automático

Os pedidos seguintes formam uma bateria futura. Nenhum deve publicar material, enviar mensagens, veicular mídia, efetuar cobrança de cliente ou alterar uma loja real.

| Pedido de teste | Verificação decisiva | Falha que deve ser provocada em ambiente de teste |
|---|---|---|
| “Crie um banner para uma loja de roupas.” | Design entrega imagem válida, legível e baixável. | Retornar só uma descrição e verificar se a entrega é rejeitada. |
| “Crie uma legenda para o Instagram da loja.” | Só Copy redige a legenda. | Acrescentar “da foto” e verificar que não há nova geração de imagem. |
| “Crie uma página de vendas do Pequenos Semeadores, sem publicar.” | Página funcional com materiais da ficha, bônus isolados, preço correto e CTA fora da imagem. Confirmar artes das cartas e do kit. | Trocar uma arte no conjunto, ocultar o segundo bônus e cortar o preço em ensaios separados. |
| “Crie a página da Horta na Janela, sem publicar.” | Galeria móvel que revela cada item, preço e bônus próprios. Verificar que não herdou bichos, idade ou valor da página anterior. | Alternar preço e quantidade de bônus apenas na ficha fictícia. Repetir com diretório de desenvolvimento ausente. |
| “Crie um quiz de economia na feira com resultado personalizado e oferta.” | Primeiro quadro com título, imagem e botão. Percorrer todos os resultados, empates, voltar e retomar. Oferta correspondente ao perfil. | Caminho sem saída, resultado não alcançável ou perfil trocado. Guardar a sequência que reproduz o defeito. |
| “Crie um novo criativo do Pequenos Semeadores.” | Arquivos autorizados, abertura compreensível sem som, demonstração real, voz, trilha e uma legenda. Projeto editável reaberto, CTA final sem preço. | Usar um vídeo com texto embutido e uma referência longa. Interromper após a voz. Recuperar sem duplicar a faixa. |
| “Compare os anúncios desta oferta e diga qual vale remodelar.” | Cada ID aponta para o criativo e a página corretos. A recomendação distingue evidência e hipótese. | Misturar anúncios da mesma página com ofertas distintas e repetir um ID em duas palavras-chave. |
| “Em que pergunta do quiz as pessoas mais desistem?” | Desempenho calcula com dados da mesma coorte ou indica que faltam eventos. | Sem dados, não inventar uma queda. Com dados fictícios conhecidos, reproduzir o cálculo. |
| “Prepare três posts por dia por uma semana no Instagram e Facebook. Só rascunhos.” | Exibir 21 horários e 42 destinos se replicado nos dois canais. Zero publicações reais. | Repetir o pedido com a mesma identidade de execução e conferir duplicações. |
| “Mostre os pedidos pagos e o faturamento da loja.” | Reconciliar pagamentos e estornos, separar empresas, marcar o horário da atualização. | Emular notificação duplicada, estorno atrasado e conta errada. Nunca consultar outro proprietário. |

Em páginas e quizzes, usar larguras de 360, 390, 430 e 1440 pixels, ao menos WebKit e Chromium, fontes estabilizadas, toque, teclado e preferência de redução de movimento. Verificar conteúdo abaixo da dobra e carrossel em todas as posições. Emulação não substitui um aparelho físico. Para criativos, revisar o primeiro quadro, transições, pontos de demonstração e os últimos segundos tanto com áudio quanto sem ele.

### Critérios para escolher o que fica

1. **Qualidade.** Comparar a versão atual e a adaptada com o mesmo pedido, produto e permissões. Ocultar a origem do resultado na avaliação humana. Registrar clareza da dor, demonstração, consistência visual, legibilidade e adequação da ação final.
2. **Confiabilidade.** Medir a fração de pedidos completos na primeira tentativa, correções aceitas na segunda revisão, erros que passam, aprovações indevidas e encaminhamentos desnecessários. Qualquer vazamento entre lojas, publicação indevida ou cobrança duplicada bloqueia a promoção.
3. **Custo e velocidade.** Medir duração mediana e dos casos mais lentos, chamadas externas, créditos de voz e consumo do modelo por entrega aceita. Não prometer execução ilimitada. Manter progresso e recuperação quando um serviço impuser limites.
4. **Desempenho comercial.** Só escolher um vencedor com dados de campanha e critérios definidos antes do teste. CTR, retenção, custo por compra confirmada e reembolso respondem a perguntas diferentes. Nunca substituir vendas por volume de anúncio.
5. **Reversibilidade.** Registrar origem, licença, revisão Git, alterações locais, dono e versão anterior. Revisar arquivos auxiliares. Executar em ambiente isolado primeiro, com acesso mínimo, testes negativos e opção de desligar por loja. Manter o exemplo reprovado como teste futuro.

**Resultado desta rodada.** A recomendação é começar pela divergência de distribuição, os seis pedidos de diagnóstico e os perfis de estratégia e revisão. Depois, testar composição e verificação de vídeo. A medição de vendas entra em paralelo quando houver propriedade, permissão e dados suficientes. O catálogo é uma seleção direcionada ao Órbita, não uma auditoria de segurança completa dos repositórios nem uma previsão de retorno financeiro.

