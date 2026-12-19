# Direção visual do Quiz Master

A experiência atual usa uma coluna, uma pergunta por vez e alternativas em lista. As medidas abaixo vêm de [quiz.css](../../quiz.css) e [quiz.js](../../quiz.js). O [configurador](../../quiz-master.cjs) aceita cor de destaque em HEX com seis dígitos e títulos com ou sem serifa.

| Modelo | Cor padrão | Títulos |
|---|---|---|
| Curto | `#146455` | Sistema |
| Personalização | `#2E538D` | Sistema |
| Preferências | `#78402A` | Georgia |
| Premium | `#4D477F` | Georgia |
| Venda direta | `#14594C` | Sistema |

**Exemplo.** “Crie um quiz premium sobre desenho, com cor #24505A e títulos sem serifa.” O destaque personaliza o botão, a seleção e a barra. O código calcula a luminância para escolher preto ou branco no botão e usa tinta escura em outros elementos quando a cor escolhida é clara.

## Medidas implementadas

| Elemento | Regra |
|---|---|
| HTML exportado | Largura máxima de 560 px. Cartão branco com raio de 20 px. Até 575 px de tela, fundo branco, sem borda externa ou sombra e com espaço para as áreas seguras superior e inferior. |
| Conteúdo | Margens internas laterais de 20–36 px. Texto `#1E2B2B`, apoio `#506164`, borda `#DCE2DF`. Texto de descrição de 16 px com entrelinha 1,65. |
| Hierarquia | Título inicial de 29–42 px. Perguntas em fonte do sistema de 24–32 px e peso 650, ou Georgia de 27–36 px e peso 500. Preço de 29 px. |
| Escolhas | Botões de pelo menos 56 px de altura, raio de 12 px, intervalo de 9 px e indicador circular. A escolha altera fundo, contorno, círculo e `aria-pressed`. |
| Navegação | Barra de 4 px e botões de pelo menos 50 px. Avanço desabilitado até a seleção. O foco vai para o título ao mudar de tela. |
| Oferta por perfil | O bloco de uso do produto tem borda lateral de 3 px na cor de destaque, texto de 15 px e nome do perfil em negrito. |
| Arte e movimento | A abertura pode usar a primeira foto incorporada com recorte de 1,9:1. A ilustração vetorial padrão de 3,25:1 aparece no Premium ou em tema marcado como sensível quando falta foto. Entrada de 160 ms e seleção de 150 ms quando o dispositivo permite movimento. |

## Revisão proposta

Testar largura de 320 px, tela baixa, texto ampliado e o maior rótulo de cada idioma. Conferir teclado, foco, contraste, rolagem e leitura do preço. A imagem é decorativa. Manter a informação indispensável em texto.

Os [cartões do BetterMe](../referencias/betterme/README.md) inspiram uma futura comparação entre imagens e lista. O [WalkFit](../referencias/walkfit/README.md) traz referências de medidas para toque. As grades e os ativos dessas marcas ficam fora da interface atual.
