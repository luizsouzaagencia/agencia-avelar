# 02 • Renato Cariani — Seca Barriga em 15 Dias

**Brasil · consulta em 14/12/2026 · estrutura pública da versão 9, sem interação com o quiz**

O [quiz V9](https://cariani.com.br/secabarriga-quiz-v9/) entrega ao índice público uma página identificada como teste A/B, com opções de abertura, componentes de perguntas, resultados e duas apresentações da oferta. Há campos dinâmicos sem conteúdo resolvido. O acesso HTTP direto retornou 403. O [levantamento local, ficha 04](../levantamento.md) confirma a abertura por gênero e contabiliza 76 IDs específicos dessa versão.

## Inventário do quiz

Os números seguem a ordem dos **blocos no documento**. Uma aplicação pode reaproveitar o mesmo componente para várias perguntas e ocultar outros. As setas tracejadas indicam ligações que não foram confirmadas por navegação.

```mermaid
flowchart TD
  A["1 · Entrada com duas imagens"] -.-> B["2 a 4 · Escolhas, medidas, texto e data"]
  B -.-> C["5 · Perfil e indicador"]
  C -.-> D["6 · Projeção em gráfico"]
  D -.-> E["7 · Preparação e depoimento"]
  E -.-> F["8 · Resumo do plano"]
  F -.-> G["9 · Cupom"]
  G -.-> H["10 · Oferta com lista"]
  G -.-> I["10 · Oferta com imagem e lista"]
  H -.-> J["Destino de compra dinâmico"]
  I -.-> J
```

| Bloco | Observado no [documento público](https://cariani.com.br/secabarriga-quiz-v9/) | Função provável e risco |
|---|---|---|
| 1 | Cabeçalho com nome do desafio e seta de retorno. Duas imagens de gênero com setas. Aviso sobre dados pessoais e política de privacidade. Há também uma mensagem de erro com botão para tentar novamente. | A escolha visual dispensa digitação. O motivo da segmentação precisa ficar claro. |
| 2 | Modelos para alternativas com rótulo, indicação de seleção, imagem ou explicação de apoio. Lista de regiões corporais permite múltipla escolha. | Ajuda a distinguir preferências. O número de opções por pergunta depende dos dados carregados. |
| 3 | Entrada numérica acompanhada de unidade, dica e nota. Há um modelo de texto com campo livre e aviso sobre uso dos dados. | Dicas podem reduzir erros de unidade. Campos pessoais exigem finalidade explícita. |
| 4 | Entrada de data vinculada a um compromisso futuro. Existem controles genéricos de avanço e de pular pergunta. | Pode aproximar o plano de uma ocasião concreta. Fica incerto quais perguntas permitem pular. |
| 5 | Perfil com IMC em escala, textos de risco e um bloco de identificação de obstáculo metabólico com percentual. | Traduz respostas em um rótulo memorável. O cálculo não foi verificado e pode sugerir diagnóstico infundado. |
| 6 | Gráfico com peso estimado, prazo, comparação visual e ressalva de variação individual. Outra ilustração apresenta acompanhamento da evolução. | Facilita interpretar a sequência do programa. Uma estimativa pessoal pode induzir expectativa de resultado garantido. |
| 7 | Percentual de carregamento, mensagem variável, número de participantes alegado, estrelas e campos para depoimento. | Pode ocupar uma espera real. Duração, origem dos números e autenticidade dos relatos não foram confirmadas. |
| 8 | Plano com espaço para nome e resumo em pares de rótulo e valor. A linha do tempo marca início e dias 5, 10 e 15. | Oferece uma prévia concreta. Convém mostrar o que muda com as respostas. |
| 9 | Componente de revelação de cupom com indicação de 50% e reserva por tempo variável. | Chama atenção para o preço. Validade, interação da raspadinha e regra de expiração não foram observadas. |
| 10 | Dois modelos com a mesma condição comercial. Um inclui uma imagem do conjunto de entregas. Nome, perfil e obstáculo aparecem como variáveis no título e no apoio. | Permite testar a imagem do produto. A distribuição das versões e os resultados não são públicos. |

## Oferta e destino de compra

A [versão 9](https://cariani.com.br/secabarriga-quiz-v9/) mostra **R$ 394,00 de referência, R$ 197,00 à vista ou 12 × R$ 20,37**. O desconto de 50% corresponde ao preço à vista. O parcelamento soma R$ 244,44, diferença de R$ 47,44. Os dois modelos anunciam acesso imediato, garantia incondicional de sete dias e aceitação de cartões. A abertura menciona alimentação, treino e manipulados. A lista exata, bônus e condições adicionais dependem de dados não carregados.

O botão do quiz expõe apenas a variável `checkoutUrl`. A [página de vendas masculina da mesma marca](https://cariani.com.br/secabarriga-h/) divulga a mesma condição à vista e parcelada e aponta para a [Kiwify](https://pay.kiwify.com.br/CvQzRBG), cuja entrada pública apresenta compra como visitante, identificação e cartão. Essa página separada usa outra comparação de preço. O vínculo entre o V9 e esse checkout segue sem confirmação. Não transferir para o V9 a lista de bônus, a garantia adicional ou o valor de referência dessa página.

## Direção visual e limites

O conteúdo verificável combina imagens na escolha inicial, setas, unidades ao lado de campos, escala numérica, gráficos, estrelas, listas com marcas de verificação, cupom e preço em destaque. O valor e a garantia ficam próximos da chamada de compra. Não houve captura renderizada para confirmar HEX, fontes, dimensões, posição de controles, transições, barra de progresso do questionário ou comportamento mobile. O percentual do carregamento pertence a um bloco próprio.

Faltam as perguntas preenchidas dinamicamente, as condições para avançar, a ordem real por perfil, eventual VSL, recorrência, FAQ, adicionais e etapas pós-compra. Nenhum dado foi enviado. O volume de anúncios não permite escolher a variante vencedora.

## Aplicação no Órbita

- **Reaproveitar** — Mostrar uma recomendação com dois motivos rastreáveis às escolhas e um calendário de entregas reais. Exibir valor à vista, número e total das parcelas, prazo de acesso e garantia aplicável perto do botão. Oferecer nova tentativa em falhas de carregamento.
- **Testar** — Alternar lista simples e lista com uma imagem própria do produto, mantendo a condição comercial constante. Comparar o início de checkout por visitante da oferta, compras confirmadas quando autorizadas e tempo de carregamento no celular.
- **Evitar** — Percentuais de diagnóstico sem fundamento, comparação corporal preditiva, contagem regressiva sem expiração comprovada e estatísticas sem fonte. Validar que o botão resolve para uma URL autorizada e que nenhum marcador de texto dinâmico chegou à interface.
