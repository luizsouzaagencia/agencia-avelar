# 07 e 09 • Fit Even em espanhol e português

**Espanha e Portugal · plano alimentar individual · consulta em 14/12/2026 · HTML até a captação de contato**

Os links de [ES](https://fiteven.com/lp-survey-longer-ol/?l=es) e [PT](https://fiteven.com/lp-survey-longer-ol/?l=pt) distribuem variantes. A [ficha 09 do levantamento](../levantamento.md) tem 57 IDs em ES e 56 em PT, com 54 em comum. São 59 IDs distintos no conjunto. Esse cruzamento impede tratar as duas listas como amostras independentes de desempenho.

## Evidência e método

- As versões [ES base](https://fiteven.com/lp-survey-longer-ol/?l=es&utm_ab=665ac79ad4a8f42e3437f045_0) e [PT base](https://fiteven.com/lp-survey-longer-ol/?l=pt&utm_ab=67d83f7d0bf9e391b175f7ca_0) têm **40 blocos** de etapa, com a mesma ordem de identificadores e condições. Dois blocos dependem de respostas.
- Também apareceram a [variante PT nova](https://fiteven.com/lp-survey-longer-ol-new/?l=pt&utm_ab=67d83f7d0bf9e391b175f7ca_2), com 49 blocos, e uma [variante ES com outra rota](https://fiteven.com/lp-survey-longer-ol-v2-lp/?l=es&utm_ab=665ac79ad4a8f42e3437f045_1). O inventário abaixo compara as bases e detalha as inserções na PT nova. A rota ES adicional não recebeu auditoria separada.
- A leitura estática incluiu HTML, estilos e lógica pública de avanço. Só o primeiro bloco inicia ativo. A função de avanço chama uma rotina de salvamento de respostas antes da etapa de contato. Nenhum controle foi acionado e nenhum formulário foi enviado.

## Inventário das versões base

As perguntas de escolha única avançam pelo botão da alternativa. As múltiplas usam marcação e um botão para continuar. Os campos passam pela validação do HTML. Os intervalos abaixo seguem a ordem declarada, com desvios em 05 e 07. O texto foi resumido.

| Posição | Pergunta ou função | Entrada e continuidade | Interpretação e risco a testar |
|---|---|---|---|
| 01 | Convite para um teste e plano individual. Gênero. | 2 botões com imagem. A escolha muda a classe visual e formas gramaticais. | Um toque simples, mas a divisão binária pode excluir pessoas. Só pedir se houver motivo. |
| 02 | Objetivo, entre perder ou ganhar peso, manter, ganhar músculo, tonificar ou ajustar hábitos. | 6 opções. | O objetivo cobre vários públicos. Verificar se as perguntas posteriores respeitam uma escolha diferente de emagrecer. |
| 03–04 | Rotina física e regiões de interesse. | 5 opções com exemplos. Depois 6 múltiplas, com saída alternativa. | Exemplos tornam a rotina mais fácil de reconhecer. A pergunta sobre corpo é delicada. |
| 05–06 | Frequência de exercícios e mensagem de acolhimento. | 3 opções. A opção de menor frequência ativa 06, com botão para prosseguir. As demais levam a 07. | O bloco intermediário trata uma possível objeção no momento em que ela aparece. |
| 07–08 | Água diária e orientação complementar. | 4 faixas. As três primeiras ativam 08. A quarta vai a 09. | A mensagem é ampla e inclui afirmações de saúde sem validação nesta análise. |
| 09–11 | Álcool, bebidas do dia e frequência em restaurantes. | 3 ilustradas, 6 múltiplas, 4 simples. | Alterna formatos. Perguntas pessoais podem parecer excessivas sem justificativa. |
| 12–15 | Doces, petiscos salgados, contagem de calorias e sono. | 2, 2, 3 e 4 respostas. | Escolhas rápidas podem aliviar a repetição, mas as preferências podem ser mais nuançadas. |
| 16–20 | Volta a hábitos anteriores, distração ao comer, terminar o prato, roupa e prazer de cozinhar. | Cinco afirmações, cada uma com escala de 5 pontos e imagem de apoio. | Identifica barreiras percebidas. Cinco escalas consecutivas favorecem respostas automáticas. |
| 21 | Evento próximo. | 7 opções, incluindo ausência de evento. Há uma estatística persuasiva sem fonte confirmada. | Um horizonte pode ajudar a organizar o plano. Não usar o dado publicitário como evidência. |
| 22 | Alimentos a excluir. | Campo de texto opcional de 4 linhas. É permitido avançar vazio. | Alergias e preferências têm implicações diferentes. Evitar texto livre com informações pessoais quando dispensável. |
| 23–26 | Quantidade de refeições, repetição, preparo rápido e custo. | 3 opções de quantidade, depois 3 perguntas com 2 opções cada. | É o conjunto mais acionável para propor uma rotina. A implementação final desse ajuste não foi observada. |
| 27–31 | Histórico familiar, energia, alimentação por emoção, regularidade e refeições sociais. | 3 opções na primeira, incluindo recusa. Depois 2, 2, 2 e 4. | A recusa explícita é útil. Remover perguntas clínicas de quizzes comerciais sem finalidade demonstrada. |
| 32–35 | Métodos anteriores, satisfação corporal, conhecimento e recuperação de peso. | 8 múltiplas, 6 respostas, 5 respostas e 2 respostas. Textos de 32–33 possuem variantes por gênero. | Poderia distinguir falta de informação de dificuldade de aplicação. O assunto pode causar desconforto. |
| 36–37 | Importância da meta e sentimento imaginado ao alcançá-la. | 4 alternativas em cada. | Pode revelar motivação. Evitar condicionar autoestima ao resultado. |
| 38 | Idade, altura, peso atual e desejado. | 4 campos numéricos obrigatórios, com unidades e validação. | Depois de muitas escolhas, a digitação exige esforço extra. |
| 39 | Preparação dos resultados. | Barra animada e botão liberado após 5 s. | A espera é definida por tempo. Não se pode inferir um cálculo real do movimento da barra. |
| 40 | Criação do plano. | Nome e e-mail obrigatórios, botão de envio. | Sem prévia suficiente, a exigência de contato pode gerar desistência. |

```mermaid
flowchart TD
  A["01–04 · gênero, meta e contexto"] --> B{"05 · exercícios"}
  B -->|Menor frequência| C["06 · acolhimento"]
  B -->|Outras opções| D{"07 · água"}
  C --> D
  D -->|Três primeiras faixas| E["08 · orientação"]
  D -->|Faixa superior| F["09–15 · rotina"]
  E --> F
  F --> G["16–21 · hábitos e evento"]
  G --> H["22–26 · restrições e preferências"]
  H --> I["27–35 · histórico e barreiras"]
  I --> J["36–38 · motivação e medidas"]
  J --> K["39 · espera de 5 s"]
  K --> L["40 · nome e e-mail"]
  L -.-> M["Destino pós-envio desconhecido"]
```

## O que muda na variante PT nova

As nove inserções abaixo explicam os 49 blocos do documento. A posição na coluna central é da variante nova. A contagem inclui condicionais.

| Depois da base | Posição nova | Inserção e condição |
|---|---|---|
| 02 | 03 | Citação sobre transformar uma meta em plano. |
| 10 | 12 | Comparação educativa com uma bebida. |
| 14 | 17 | Avaliação atribuída a usuários. Origem não verificada. |
| 16 | 20 | Acolhimento quando a resposta de concordância vale 4 ou 5. |
| 19 | 24 | Mensagem sobre dificuldade com roupa, também para 4 ou 5. |
| 24 | 30 | Relato de sucesso. Autenticidade não verificada. |
| 33 | 40 | Agradecimento pela resposta e depoimento. |
| 35 | 43 | Texto sobre recuperação de peso. A condição `JojoYes` aparece no bloco, sem ativador correspondente localizado no HTML. Exibição incerta. |
| 39 | 48 | Gráfico de IMC antes do contato. O método de cálculo e a interpretação não foram avaliados. |

**Localização.** A base em português alterna tratamento por “tu” e “você” e reúne termos de diferentes regiões. Em 04 e 32, a última alternativa em ES indica outra opção e a de PT indica nenhuma das anteriores. Não são respostas semanticamente idênticas. Revisar idioma, tratamento e significado antes de reunir eventos de países diferentes.

## Direção visual

| Elemento | Evidência no código público |
|---|---|
| Cabeçalho | Marca central com imagem de altura 80 px e volta escondida no início. A abertura usa duas colunas com imagens. |
| Base | Bootstrap 4.5.0, fonte do sistema em 1 rem, títulos de pergunta em 1,5 rem. Opções em bloco, contorno `#28A745`, fundo branco, seleção `#30C553` com texto branco. O botão padrão tem raio 0,25 rem e espaçamento vertical de 0,5 rem entre blocos adjacentes. |
| Responsividade | A partir de 1200 px, limite de 800 px no contêiner. Até 576 px o texto precede a imagem de apoio. Ícones pequenos com largura máxima de 65 px. |
| Processamento | Barra branca com 40 px de altura, preenchimento azul `#007BFF` de 30 px e raio de 100 px. Animação de 0 a 100% em 5 s. |
| PT nova | Opções de 75% de largura, fundo `#CEF3D6`, texto `#333333` de 16 px, preenchimento de 1 rem por 1,5 rem. A escala usa ícones de 24 px, raio de 10 px e transição de 0,2 s. |

## Oferta, limites e testes derivados

O formulário aponta para `/lead/` e o rodapé identifica Fonetiko, Inc. A última ação cria ou solicita o plano. Não foi possível verificar se há pagamento imediato, página de venda, VSL posterior, preço, condição de renovação, garantia ou checkout. A inspeção não inclui capturas, cliques nem medições reais de telas.

- **Caminho curto esperado na base.** Com a maior frequência de exercício e a faixa superior de água, esperar 38 blocos, pulando 06 e 08. Com a menor frequência de exercício e a primeira faixa de água, esperar os 40. São previsões do código.
- **Risco de retorno.** O avanço consulta a condição do bloco seguinte. A volta usa o elemento anterior do documento. Assim, uma volta de 09 pode mostrar 08 mesmo se o usuário o pulou. No agente, registrar o histórico realmente percorrido e invalidar ramos antigos ao trocar uma resposta.
- **Teste de valor.** Adaptar o núcleo 23–26 e devolver uma amostra que mostre o efeito de pouco tempo e orçamento limitado. Comparar com uma versão que só repete a meta. Medir chegada à recomendação e avanço à oferta, sem transmitir respostas de saúde à publicidade.
