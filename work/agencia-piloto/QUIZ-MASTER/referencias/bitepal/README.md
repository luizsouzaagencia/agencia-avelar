# 08 • BitePal

**Amostra da Espanha · ramo ggl_calorie_dec · consulta em 14/12/2026 · configuração pública da experiência e da oferta**

O [levantamento, ficha 10](../levantamento.md) reúne 51 IDs de três versões com início semelhante. Na [entrada informada](https://quiz.bitepal.app/v/ggl_calorie_dec), o título de navegador menciona idade. A configuração pública do aplicativo, em inglês na resposta examinada, define **meta de perda de peso** como primeira escolha, em linha com o levantamento. Não se deve inferir o idioma do visitante pela localização da pesquisa de anúncios.

A análise usa os campos `config.onboarding` e `config.paywall` do HTML, versão 11 do ramo. Foram encontrados **120 registros de etapas** e **13 blocos da área de oferta**. Incluem traduções, opções regionais e experimentos que não aparecem juntos em um percurso comum. O aplicativo não foi executado. Não há observação de cliques, dados enviados, preço em sessão ou captura de tela.

## Como começa e como muda

1. A entrada tem barra com marca, um título, uma pergunta, quatro botões e aviso de políticas. O título padrão fala de déficit calórico. Regras em `utm_content` preveem textos específicos quando o valor contém `Meno` ou `Protein`, ignorando maiúsculas. A precedência quando ambos aparecem não foi testada.
2. A lista usa libras nos EUA, Canadá e Reino Unido. Na variante métrica aparecem as faixas de 1–10 kg, 11–20 kg, mais de 20 kg e uma opção para quem ainda não decidiu. Essa lista traz `manual: false`, consistente com avanço imediato. O gesto não foi validado.
3. O gênero seleciona conjuntos de imagens para a idade. As quatro faixas são 18–29, 30–39, 40–49 e 50+. Um bloco de adesão vem antes da pergunta de objetivo mais amplo. A configuração inclui uma versão com imagens por idade.

**Hipótese de adaptação.** Uma saída para indecisão pode manter na conversa quem ainda não definiu uma meta. Testar se essa escolha gera uma orientação útil. Para a continuidade do anúncio, preferir parâmetros neutros de campanha e uma mensagem padrão segura. Evitar incluir informação de saúde em URLs.

## Mapa do inventário

A numeração corresponde às posições da configuração, incluindo as variantes. As quantidades entre parênteses são alternativas, salvo indicação em contrário. O próximo bloco é o próximo aplicável às regras.

| Posições | Conteúdo configurado | Função provável e risco |
|---|---|---|
| 01–06 | Meta em faixas (4), gênero (2), idade (4), uma de três variantes de adesão por idioma e imagem. | Clique inicial sem digitação. A alegação de popularidade não foi verificada. |
| 07–11 | Meta ampla (4), forma atual e desejada (3 cada), regiões de interesse (6 ou 4, múltipla), satisfação corporal (4). | A meta ampla pode contextualizar a primeira escolha. Perguntas corporais podem soar invasivas. |
| 12–15 | Horário das três refeições (4 opções ilustradas em cada tela) e onde costuma comer (3, múltipla). | Rotina concreta dá contexto à próxima pergunta. |
| 16–20 | Se cozinha em casa e atende às condições de experimento e gênero, aparecem uma devolutiva e dificuldades de preparo (6, múltipla). Depois vêm dieta (8), entendimento de calorias (3) e explicação visual de balanço alimentar. | A explicação cria uma ponte para demonstrar o produto. Avançar sem mostrar o efeito da resposta pode aumentar a sensação de repetição. |
| 21–38 | Primeira posição possível de um desafio com imagens de pratos. Há 6 conjuntos regionais de 3 perguntas, com 4 estimativas cada. | A pessoa pode aprender por tentativa. Falta de contexto sobre cada prato pode fazer a estimativa parecer arbitrária. |
| 39–42 | Duas telas de apresentação do escaneamento da refeição, nível de atividade (4) e uso de relógio ou rastreador (2). | Ilustra o recurso logo após a explicação. Não foi testado reconhecimento de imagens. |
| 43–51 | Idade, altura, peso e meta em entradas individuais. Resumo com duas variantes por idioma. Ocasião (8), data quando aplicável e gráfico com título por dados do usuário. | A data é uma ramificação clara. Não tratar o gráfico como previsão de saúde. |
| 52–60 | Sono (4), água (5), animação de resultados, quatro afirmações sobre terminar o prato, emoções, distração e constância. Processamento em 3 s e gráfico semanal com cartões de benefícios. | Alterna perguntas e retorno visual. Não foi possível contar os botões internos da escala. A espera programada não demonstra cálculo. |
| 61–66 | Acontecimentos de vida (9 ou 8), tentativas anteriores (6), duas telas explicativas e hábitos (10). As três perguntas admitem várias respostas. A devolutiva 66 é condicional. | A resposta precisa refletir um obstáculo reconhecível. Evitar julgar o comportamento da pessoa. |
| 67–85 | Segunda posição possível para o mesmo conjunto de desafios regionais. O componente de resultado está em 85. | Medir se a demonstração funciona melhor junto da explicação ou depois das barreiras. |
| 86–93 | Carrossel de preparação com três variantes, afirmações (5, múltipla), uma de três telas sobre estresse e explicação sobre alimentação emocional. | O ritmo muda entre perguntas. Vários intervalos de preparo podem gerar impaciência. |
| 94–101 | Experiências com dietas (6, múltipla), gatilhos (4), sentimentos (5), mapa com prova social, motivação (5), confiança (5), motivos de dúvida (8) e vantagens do produto. | A posição 100 pressupõe dúvida. Verificar se é dispensada para quem informa alta confiança. |
| 102–109 | Mudança prioritária (5), bloco com três variantes sobre alternativas a pílulas, temas extras (7, múltipla), ritmo preferido (3), curiosidade e outros objetivos (6, múltipla). | O ritmo escolhido pode alterar a organização do plano. Há risco de repetir objetivos já coletados. |
| 110–113 | Personalização com avaliações, gráfico, comparação de antes e depois condicionada ao gênero feminino e confiança ligada a uma data (3). | A prova deve ter origem demonstrável. O agente deve evitar antes e depois enganoso e datas que sugiram resultado garantido. |
| 114–120 | Duas variantes de e-mail, nome, consentimento de e-mail, boas-vindas, animação do plano e raspadinha temática. | A existência de um componente de consentimento não confirma a operação da recusa. O efeito econômico do prêmio não foi verificado. |

```mermaid
flowchart TD
  A["01–11 · meta, idade e perfil"] --> B["12–15 · rotina alimentar"]
  B --> C{"Cozinha em casa e atende às condições?"}
  C -->|Sim| D["16–17 · dificuldades de preparo"]
  C -->|Não| E["18–20 · dieta e explicação"]
  D --> E
  E --> F["21–38 · desafio regional se habilitado"]
  F --> G["39–48 · demonstração, dados e resumo"]
  G --> H{"49 · há ocasião?"}
  H -->|Sim| I["50 · data"]
  H -->|Não| J["51–64 · gráficos e hábitos"]
  I --> J
  J --> K["65–66 · hábitos e retorno condicional"]
  K --> L["67–85 · outra posição do desafio e resultado"]
  L --> M["86–105 · preparo, objeções e confiança"]
  M --> N["106–113 · ritmo, metas, avaliações e gráfico"]
  N --> O{"E-mail antes da compra?"}
  O -->|Sim| P["114 ou 115 · e-mail"]
  O -->|Não| Q["116–120 · nome, consentimento, plano e raspadinha"]
  P --> Q
  Q -.-> R["Oferta e escolha de plano configuradas"]
```

## Ramificações que merecem teste

- **Demonstração por país.** Há conjuntos de alimentos para EUA/Canadá, Reino Unido, Alemanha, França, Itália e demais países. Na faixa padrão, aparecem salada, sanduíche e tigela de grãos. Cada item tem imagem, resposta configurada e mensagens diferentes para acerto, estimativa abaixo ou acima. Duas chaves de experimento controlam as posições, sem comprovação de quais estavam ligadas. Não somar as 36 definições como perguntas de um só visitante.
- **Rotina e barreiras.** As posições 16 e 17 dependem da resposta de preparo doméstico, da ativação de novas mensagens e do filtro que exclui o valor masculino. Em 66, selecionar falta de descanso e doces juntos prioriza a mensagem do primeiro grupo. Adaptar a prioridade de conteúdo por necessidade explícita. Evitar filtros demográficos sem justificativa.
- **Data.** Sem ocasião em 49, a regra dispensa 50. Ao voltar e trocar uma ocasião por nenhuma, verificar que a data antiga deixe de afetar o gráfico e a recomendação.
- **E-mail.** Se o experimento de e-mail pós-compra estiver ativo, 114 e 115 deixam de ser elegíveis. Caso contrário, outra chave escolhe a redação da pergunta. A coleta depois da compra não foi vista.

## Direção visual

A [folha de estilos pública](https://1384583348.rsc.cdn77.org/bitepal-funnel/assets/Layout.ODz16ggo.css) expõe texto `#262626`, verde `#47B25A`, verde claro `#EBF7ED`, laranja `#FFC34D`, coral `#FF8066` e azul `#4F8BEC`. Há definições de Inter Variable, Bricolage Grotesque Variable e Nanum Pen Script. A presença de uma fonte na folha não comprova seu uso em todas as telas.

- Há espaços flexíveis com mínimos de 8 e 12 px no início. A tela de popularidade declara um destaque de 84 px. A imagem educativa em 20 tem largura máxima de 338 px e raio de 24 px. As demonstrações em 39–40 limitam a imagem a 448 px.
- A preparação em 110 usa fundo `#EBF7ED`. Em 119–120 a barra de navegação desativa o progresso. A raspadinha declara fundo `#053E38`, texto branco de 52 px, peso 700, entrelinha de 48 px e destaque `#F83431`.
- O inventário inclui ícones, imagens WebP, gráficos e animações. Altura de botões, seleção visual, retorno, cortes de texto, qualidade das imagens e fluidez em aparelhos reais continuam sem aferição.

## Oferta e aplicação

A configuração da oferta ordena cabeçalho, comparação visual, resumo de IMC, água, plano, benefícios complementares, instruções de acesso com duas variantes, prova social, cartão de resultados, seletor de plano, identificação legal e diálogo após recusa. O plano menciona autoconfiança, energia e estresse como objetivos. Essas alegações não foram validadas.

Preço, periodicidade, desconto, garantia, meios de pagamento, destino de checkout, conteúdo do diálogo de recusa e presença de VSL na experiência final não foram verificados. Não classificar o diálogo como desconto ou oferta mais barata sem observar seu conteúdo.

**Aplicação prioritária.** Demonstrar uma função do produto com uma pergunta curta e uma devolutiva própria para cada erro comum. Testar essa demonstração antes ou depois das perguntas de barreira. Comparar conclusão da demonstração, chegada à oferta e compra confirmada por variante. Não transmitir respostas pessoais ao rastreamento.
