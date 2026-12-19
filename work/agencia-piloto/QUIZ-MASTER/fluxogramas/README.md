# Percurso do Quiz Master

O mapa descreve o modo de perfil de [quiz.js](../../quiz.js). A contagem do cabeçalho inclui apenas perguntas. As versões alternativas de P2 ocupam a mesma posição. Dica, resultado e oferta são telas separadas.

```mermaid
flowchart TD
  A["Abertura"] --> B["P1 · prioridade"]
  B --> C{"Há P2?"}
  C -->|Não| R["Resultado e revisão"]
  C -->|Sim| D{"Adaptação ativa e perfil inicial acima de 1?"}
  D -->|Sim| E["P2 · versão do perfil"]
  D -->|Não| F["P2 · versão base"]
  E --> G{"Há P3?"}
  F --> G
  G -->|Não| R
  G -->|Sim| H["P3 · escolha comum"]
  H --> I{"Há dica?"}
  I -->|Sim| J["Dica do líder parcial"]
  I -->|Não| K{"Há mais perguntas?"}
  J --> K
  K -->|Sim| L["P4 até a última · parte comum"]
  K -->|Não| R
  L --> R
  R -->|Mudar resposta| M["Pergunta escolhida e continuação do percurso"]
  R -->|Com venda| O["Oferta única e orientação de uso por perfil quando disponível"]
  O -->|Voltar| R
  O -->|Link autorizado| P["Checkout externo em outra aba"]
  O -->|Sem link| Q["Prévia sem compra"]
  R -->|Refazer| B
  O -->|Refazer| B
```

**Condições.** O [configurador](../../quiz-master.cjs) ativa ramificação a partir de duas perguntas e dica a partir de quatro, salvo pedido em contrário. A dica vem depois de P3. Voltar percorre as telas na ordem inversa. Refazer zera as escolhas e abre P1.

## Casos do exemplo de desenho

Use o [JSON de teste](../componentes/README.md). As sequências são números de perfil associados às escolhas, começando em 1. A posição visual das opções varia.

| Votos | Ramo e dica esperados | Resultado |
|---|---|---|
| 1, 1, 2, 1 | P2 sobre registrar a cena. Dica de luz e sombra. | Observação |
| 2, 2, 1, 2 | P2 sobre construir a cena. Dica de combinar formas. | Imaginação |
| 2, 1, 1, 2 | P2 sobre construir a cena. Dica de luz e sombra. | Imaginação pelo primeiro voto entre os empatados |

Ao editar P1 e mudar o perfil inicial, as respostas seguintes são apagadas. Ao editar P3, conferir a dica de novo. O resultado final pode divergir da dica parcial. Neste exemplo, o painel mostra oito telas por percurso. A aplicação do produto acompanha o vencedor final.

## Regra para mapas novos

Marcar em cada seta o que muda e qual condição causa a mudança. Distinguir substituição de pergunta, mudança de texto e mudança de destino. Na [Calistenia H40+](../referencias/calistenia-homem/estrutura.md), as respostas alteram textos mantendo a ordem das telas. Na [Floripa](../referencias/floripa-calistenia/README.md), uma explicação pode entrar ou sair. O segundo comportamento é inspiração para um desvio futuro além da P2.
