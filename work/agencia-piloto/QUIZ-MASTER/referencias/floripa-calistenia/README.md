# 01 • Floripa Calistenia — Desafio 28 Dias

**Brasil · consulta em 14/12/2026 · lógica da variante n verificada em código público**

A [entrada do quiz](https://desafio28.floripacalistenia.com.br/meta/) mostra duas opções ilustradas, explica que as respostas ajudam a escolher um treino e estima dois minutos. O HTML consultado identifica a variante `n`, ativa o fluxo `novo` e já traz a primeira pergunta antes de iniciar a aplicação. O [levantamento local, ficha 01](../levantamento.md) reúne 86 IDs publicitários. O total abrange o destino, sem separar variantes.

O [fluxo da variante](https://desafio28.floripacalistenia.com.br/redesign/compiled/fluxo-novo.js) e o [motor de navegação](https://desafio28.floripacalistenia.com.br/redesign/compiled/engine-perso.js) permitem reconstruir **16 ou 17 telas até o resumo**, incluindo 11 ou 12 perguntas. O caminho masculino sem familiaridade prévia inclui uma explicação adicional. O identificador interno `persona` reserva uma posição para registro e nunca vira uma tela. A contagem abaixo usa números de referência para comparar os caminhos.

## Mapa da variante

```mermaid
flowchart TD
  A["1 · Gênero"] --> B["2 · Faixa etária"]
  B -->|Masculino| C{"3M · Conhece a modalidade?"}
  C -->|Já praticou| D["4M · Nível"]
  C -->|Conhece de nome| E["4M · Outra atividade"]
  C -->|Desconhece| X["3a · Explicação ilustrada"] --> E
  B -->|Feminino| F["3F · Momento de vida"]
  D --> N["5 · Nome"]
  E --> N
  F --> N
  N --> G["6 · Autopercepção"] --> H["7 · Incômodos"]
  H --> I["8 · Meta"] --> J["9 · Altura e peso"] --> K["10 · Devolutiva"]
  K --> L["11 · Mudanças desejadas"] --> M["12 · Obstáculo por perfil"]
  M --> R["13 · Resposta contextual"]
  R -->|Feminino| Y["14 · Explicação ilustrada"] --> T["15 · Tempo diário"]
  R -->|Masculino| T
  T --> P["16 · Preparação"] --> S["17 · Resumo"]
  S -->|Voltar| T
  S -->|Masculino| V["Vídeo padrão"]
  S -->|Feminino| W["Vídeo alternativo"]
  V -.-> Q["Kiwify indicado na página de vídeo"]
  W -.-> Q
```

## Leitura por etapa

A coluna central descreve o que o código implementa. A última coluna contém hipóteses de uso e atrito para testar. Escolhas simples avançam automaticamente, em geral após 150 ms. Múltipla escolha exige pelo menos uma marcação e confirmação no rodapé.

| Etapa | Pergunta, controle e consequência | Função provável e risco |
|---|---|---|
| 1 | Gênero em dois cartões com imagem, rótulo e avanço por toque. Orienta as rotas 3M e 3F. | Começo rápido. As duas opções podem excluir visitantes e presumir preferências. |
| 2 | Quatro faixas de idade a partir de 18 anos. Ajustam opções e trechos explicativos. | Evita pedir data completa. Falta explicar por que a faixa é necessária. |
| 3M | Três níveis de contato com calistenia. Quem já praticou vai para nível, quem conhece de nome vai para atividade e quem desconhece passa por 3a. | Evita repetir fundamentos para quem já domina o assunto. |
| 3a ou 14 | Três exemplos ilustrados com legendas explicam a modalidade e a progressão. Um botão permite continuar. No caminho feminino o bloco aparece depois da resposta ao obstáculo. | Pode esclarecer um termo novo. A apresentação tardia pode repetir conteúdo conhecido. |
| 4M | Quatro níveis de prática ou cinco opções de atividade atual. As respostas distinguem iniciante, praticante de outra atividade, retorno e prática regular. | Muda perguntas posteriores. Uma atividade única pode representar mal rotinas mistas. |
| 3F | Uma frase sobre a situação atual entre cinco opções. A partir dos 40 anos aparece uma sexta. Cada uma seleciona um perfil. | Facilita identificação, com risco de estereótipos e de faltar uma opção neutra. |
| 5 | Nome de uso, de 1 a 32 caracteres após validação. Campo, seta, Enter ou botão. A tela explica que vai usá-lo nas perguntas. | Primeiro esforço de digitação. Testar deixar o nome opcional. |
| 6 | Quatro imagens para autopercepção corporal. A seleção avança e influencia a devolutiva. | Facilita resposta sem texto. Rótulos corporais podem constranger. |
| 7 | Cinco incômodos por rota. Seleção múltipla com marca e contagem. | Separa dificuldade atual de objetivo futuro. Pode induzir respostas negativas. |
| 8 | Quatro metas com ícone e uma linha de apoio. O título retoma o nome. | Ajuda a priorizar. As metas podem se sobrepor. |
| 9 | Dois controles deslizantes de altura e peso, com valores iniciais. Avanço por botão. | Poupa digitação, mas um valor padrão aceito sem revisão distorce o resultado. |
| 10 | Cartão com IMC e escala. O texto varia com meta, faixa etária e autopercepção. Botão para prosseguir. | Devolutiva após pedir dados pessoais. Há risco de interpretação clínica indevida. |
| 11 | Cinco consequências desejadas por rota, com seleção múltipla. | Explora a motivação pessoal. Medir se a resposta muda a recomendação o suficiente para justificar a pergunta. |
| 12 | Uma dificuldade principal entre três e cinco alternativas, conforme o perfil. Por exemplo, custo só aparece em parte das opções de atividade do ramo masculino. | Identifica uma objeção específica. Listas fechadas podem omitir a dificuldade real. |
| 13 | Foto e resposta à dificuldade escolhida. A faixa etária também pode ajustar a mensagem. Um botão leva a 14 ou 15. | O usuário vê como a resposta foi usada. Texto genérico pode parecer uma interrupção. |
| 15 | Quatro faixas de tempo ou três se o obstáculo foi tempo. Nesse caso, o enunciado retoma a escolha e a faixa de 30 minutos ou mais sai da lista. | Demonstra continuidade. Uma restrição de rotina pode coexistir com dias livres mais longos. |
| 16 | Anel com percentual e três mensagens que recuperam peso, incômodos e disponibilidade. O temporizador leva cerca de 5,4 s até avançar. | Explica o que entra no resumo. A espera fixa pode gerar abandono e não mede trabalho concluído. |
| 17 | Síntese de perfil, escolhas, meta, obstáculo e tempo. Conforme o perfil, há gráfico, nota ou resultado sem número. Voltar leva a 15, evitando repetir a espera no retorno. Avançar abre o vídeo. | Facilita conferir os dados. Uma projeção corporal pode ser entendida como promessa. |

## Três percursos para conferir a lógica

Estas são leituras das condições do código, sem execução no site ou submissão de respostas.

| Perfil fictício | Consequência prevista | Total até o resumo |
|---|---|---|
| A · Homem que desconhece a modalidade e não pratica atividade | Vê a explicação inicial, segue para atividade e recebe a pergunta sobre começar. Se escolher falta de tempo, verá três durações. | 17 telas, 12 perguntas |
| B · Homem que já treinou e indica nível médio | Vai direto ao nível. A dificuldade trata de progressão ou rotina. Se escolher organização, verá quatro durações. | 16 telas, 12 perguntas |
| C · Mulher de 40 a 49 anos que indica rotina cheia | Pode escolher entre seis frases. A explicação sobre a modalidade vem depois da objeção. As duas classificações internas de físico levam ao mesmo vídeo feminino. | 16 telas, 11 perguntas |

## Direção visual e comportamento

Medidas declaradas nos estilos de [base](https://desafio28.floripacalistenia.com.br/redesign/styles.css), [quiz](https://desafio28.floripacalistenia.com.br/redesign/quiz.css), [layout responsivo](https://desafio28.floripacalistenia.com.br/redesign/quiz-perso/perso.css) e [telas da variante](https://desafio28.floripacalistenia.com.br/redesign/quiz-perso/fluxo-novo.css). A aparência real no navegador e em aparelhos físicos ficou sem validação.

- **Hierarquia visual** — Fundo `#0A0A0A`, texto `#F5F1EA` e destaque `#E96A2D`. Bricolage Grotesque 700 nos títulos, Hanken Grotesk no corpo. Marca de 44 × 44 px no topo do celular, barra de 3 px, controle de retorno de 40 × 40 px e contador numérico a partir da sétima tela quando o cabeçalho aparece.
- **Celular** — Coluna de até 480 px com recuos de 20 px, rolagem interna e rodapé com espaço para a área segura. Título comum entre 22 e 30 px e abertura entre 26 e 34 px. Em alturas de até 720 px, os intervalos caem para 20–26 e 23–30 px. O botão principal passa de 60 para 50 px de altura e mantém raio de 16 px e sombra.
- **Respostas** — Duas colunas de cartões na abertura, intervalo de 10 px. Alternativas de texto empilhadas com intervalo de 8 px, mínimo de 44 px, raio de 14 px e borda fina. A seleção muda a borda e o fundo e, no controle múltiplo, exibe uma marca de verificação. Fotos de apoio em 3:2. O ciclo de três imagens dura 7,5 s e inclui regra para movimento reduzido.
- **Desktop** — A partir de 768 e 1.024 px, as colunas comuns passam a até 620 e 680 px com recuos de 40 e 48 px. Telas com imagens podem usar largura maior. Há regras próprias para computadores com altura de até 760 px.
- **Retomada** — O motor prevê armazenamento local de respostas, recálculo das etapas visíveis, limpeza de alguns campos dependentes ao trocar gênero e propagação de parâmetros na transição para o vídeo. A existência do código não comprova funcionamento no navegador interno da Meta.

## Oferta e checkout

Os destinos [padrão](https://desafio28.floripacalistenia.com.br/meta/c/video) e [feminino](https://desafio28.floripacalistenia.com.br/meta/c/video-f) incluem um player VTurb. A página de vídeo menciona em comentários de implementação um teste com valor de R$ 127,90 e o identificador da [entrada Kiwify](https://pay.kiwify.com.br/z5Z7Q1N). **O valor final cobrado não ficou visível.** O player não foi reproduzido e o botão dentro dele não foi acionado.

O conteúdo público da Kiwify inclui opção de visitante, identificação, cupom, cartão e parcelas. Anuncia garantia de 28 dias, guia de postura, atendimento por WhatsApp e depoimentos. A disponibilidade de cupons e os relatos não foram validados. Recorrência, adicionais pagos, perguntas frequentes e ofertas posteriores permanecem em aberto. Nenhum campo foi preenchido.

## Aplicação no Órbita

1. Começar por uma decisão que mude a experiência, por exemplo, familiaridade com a atividade. Usar essa escolha para posicionar ou dispensar uma explicação curta.
2. Retomar o obstáculo na pergunta seguinte e oferecer uma forma de corrigir a resposta. Ao mudar de ramo, eliminar respostas incompatíveis e recalcular o progresso.
3. Para venda direta, levar do resumo a uma oferta textual com a razão da recomendação e o preço completo. Preservar apenas parâmetros de atribuição autorizados. Evitar salvar medidas, nome ou perfil em rastreadores.
4. Testar com e sem a explicação da objeção e verificar quantos chegaram ao resumo e à oferta. Conferir retorno após mudar de ramo, toque duplo, teclado, texto ampliado e retomada após recarregar. Remover espera artificial, estimativas corporais sem evidência e escassez sem fonte verificável.
