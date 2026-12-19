# Estratégia e medição do quiz

## Escolher a estrutura

Os valores são padrões de [quiz-master.cjs](../../quiz-master.cjs). O total informado pelo usuário pode variar de 1 a 35 perguntas e de 2 a 6 perfis. O padrão do Quiz Master é de três perfis. Uma versão alternativa de pergunta não aumenta o total.

| Modelo | Perguntas | Quando escolher | O que precisa mudar para justificar a etapa |
|---|---:|---|---|
| Curto | 7 | Público com pouco contexto | A prioridade orienta a próxima pergunta e uma primeira ação. |
| Personalização | 15 | Rotinas e recursos diferentes | A recomendação distingue as restrições de cada perfil. |
| Preferências | 20 | Escolhas entre formas de uso | Cada cenário separa preferências que poderiam parecer iguais. |
| Premium | 10 | Apresentação com mais destaque para imagem e tipografia | A recomendação continua útil mesmo sem a imagem. |
| Venda direta | 7 | Há produto definido e a pessoa quer comprar sem vídeo | O resultado entrega valor antes da oferta e a saída para pagamento é explícita. |

Os critérios da última coluna orientam a revisão editorial. O motor usa a variação de P2, o voto por resposta e a dica após P3. A [oferta](../ofertas/README.md) pode acompanhar outros modelos quando solicitada.

## Auditar o efeito de cada etapa

Na [Calistenia H40+](../referencias/calistenia-homem/estrutura.md), 12 das 24 telas com resposta ficaram sem efeito posterior identificável na apresentação pública. Em outra tela a regra comparava valores incompatíveis. A análise não alcança eventuais usos externos dessas respostas.

Na [mesa](../../mesa.js), abrir **Objetivo de cada etapa** e expandir a pontuação de cada resposta, as versões da segunda pergunta e a aplicação da oferta por perfil. O painel usa o objetivo fornecido para cada pergunta ou uma descrição geral na ausência da nota. Distinguir se a escolha altera uma pergunta, soma um voto, muda o conteúdo ou apenas repete texto. Conferir os vínculos de `keys` ao reordenar ou traduzir opções. Cortar repetições que só reforçam o mesmo voto.

**Exemplo.** A primeira escolha do [quiz de desenho](../componentes/README.md) identifica o assunto e define a versão de P2. Ao trocar de cena inventada para uma cena observada, esperar outra pergunta sem resposta marcada. Os [casos do mapa](../fluxogramas/README.md) cobrem mudança de ramo e empate.

## Medição implementada

Em temas não marcados como sensíveis, o [player](../../quiz.js) tenta salvar progresso na sessão da aba por até seis horas. Com a preparação de eventos solicitada, o HTML exportado pode emitir o evento local `orbita:quiz`. O painel não emite esses eventos. Em temas marcados como sensíveis, o progresso fica em memória e os eventos são desativados.

| Sinais locais | O que permitem observar |
|---|---|
| `start_view`, `step_view`, `step_complete` | Exibição da abertura, exibição de uma pergunta e avanço confirmado. |
| `tip_view`, `result_view`, `offer_view` | Chegada à dica, ao resultado e à oferta. |
| `step_exit` | A página foi ocultada ou deixada antes do resultado pelo evento `pagehide`. Uma retomada ainda é possível. |
| `checkout_click` | Clique no destino. A chegada e a compra exigem confirmação externa autorizada. |

O objeto local contém `name`, `step`, `variant` e `eventId`. A posição começa em zero na abertura e inclui a dica. O player deduplica por nome e posição na jornada. Refazer começa outra jornada. O HTML não instala Pixel, UTmify ou coleta remota.

## Primeiro teste proposto

Comparar a versão A com dica e a **variante B sem pausa**. Manter perguntas, preço, audiência e destino iguais. Preparar os dois arquivos e distribuir o tráfego em ambiente autorizado. O rótulo da variante não distribui visitantes. Comparar resultados por abertura, ofertas por resultado e compras confirmadas por abertura quando houver dados. Para comparar perguntas entre versões, ajustar os índices posteriores à dica. Revisar também a [síntese das referências](../comparativo.md).
