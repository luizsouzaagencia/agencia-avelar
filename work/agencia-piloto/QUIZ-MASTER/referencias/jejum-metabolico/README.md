# 04 • Renan Botelho — Desafio Jejum 5 em 7

**Brasil · consulta em 14/12/2026 · tema documentado no levantamento, venda e checkout auxiliares verificados**

O [quiz 347](https://descubra-idade-metabolica347.desafiodrrenanbotelho.com.br/) não respondeu à consulta pública e o acesso HTTP retornou bloqueio. O [levantamento local, ficha 06](../levantamento.md) identifica o tema de idade metabólica e agrega **51 IDs das versões 347 e 247 juntas**. Nenhum completava 30 dias desde o início e três tinham aviso de baixo volume de impressões. Os números das versões não identificam preços.

## Limites do quiz e mapa de evidências

Não foi possível confirmar sequer a pergunta inicial, as alternativas, o cálculo, a duração, o resultado ou o destino de compra do quiz 347. A [FAQ oficial do produto](https://desafiodrrenanbotelho.com.br/faq/) menciona um questionário **após a inscrição**. A ligação entre esse instrumento e o quiz de aquisição permanece desconhecida.

```mermaid
flowchart TD
  Q["Quiz 347 · Tema de idade metabólica"] -.-> U["Perguntas, resultados e saída desconhecidos"]
  A["Página auxiliar curso-7-224"] --> B["Lotes e botão de R$ 37"]
  B --> C["Depoimentos, apresentação e entregas"]
  C --> D["Resumo de R$ 67 e botão de R$ 37"]
  D --> H["Hotmart BR · R$ 67"]
  H --> I["Cupom e 3 adicionais opcionais"]
  I --> F["Botão de compra · sem envio"]
  T["FAQ do produto"] --> R["Questionário descrito após a inscrição"]
```

As sequências são independentes. A ligação com a Hotmart foi verificada pelo botão do bloco de preço da [página auxiliar](https://desafiodrrenanbotelho.com.br/curso-7-224/). Nenhuma resposta, identificação ou pagamento foi enviado.

## Página de venda auxiliar

| Bloco | Evidência pública em curso-7-224 | Função provável e risco |
|---|---|---|
| 1. Entrada | Identificação de turma, período de sete dias, acesso anual, modalidade online e player VTurb. | Distingue o evento do prazo de acesso. Datas antigas podem levar a uma decisão equivocada. |
| 2. Lotes | Primeiro lote de R$ 37,00 ou 5 × R$ 8,19, total de R$ 40,95. Próximos valores de R$ 67,00 e R$ 97,00. Barra de 72% e contagem de 30 minutos. | Preço e prazo facilitam comparação. A barra tem largura fixa no CSS inspecionado. Capacidade e expiração reais não foram confirmadas. |
| 3. Depoimentos | Carrossel de imagens com botões de navegação antes da explicação do desafio. | Pode antecipar prova social, mas relatos em imagem dificultam leitura e verificação. |
| 4. Método e público | Benefícios alegados, curso, cronograma, materiais, suporte e segmentação por condições de saúde. | Busca aproximação pessoal. O material comercial não valida adequação clínica nem resultados. |
| 5. Bônus e resumo | E-book e avaliação anunciada como individual. Valor de referência de R$ 137,00, à vista de R$ 67,00 ou 12 × R$ 6,70. O botão imediatamente abaixo ainda anuncia R$ 37,00. | A divergência entre o texto do botão e o preço do resumo cria uma expectativa de compra inconsistente. |
| 6. Fechamento | Apresentação do responsável, novo contador e chamada para inscrição. | Pode responder à dúvida sobre quem ministra o curso. Credenciais e alegações quantitativas não foram auditadas. |

O [CSS da página auxiliar](https://desafiodrrenanbotelho.com.br/curso-7-224/) define uma barra de 35 px de altura, cantos de 30 px e preenchimento `#FD00A7`. O botão ocupa a largura disponível, com gradiente entre `#C9007F`, `#FD00A7` e `#FF4DC8`, Arial 900 em branco, tamanho fluido de 17 a 22 px, preenchimento de 18 × 24 px, raio de 50 px e brilho em ciclo de 2,5 s. São estilos do anúncio de venda. O visual do quiz e a experiência em aparelhos reais não foram observados.

## Checkout e diferença de preço

O botão do resumo da [página auxiliar](https://desafiodrrenanbotelho.com.br/curso-7-224/) leva à [oferta Hotmart](https://pay.hotmart.com/E99694970D?checkoutMode=10&off=8x3ylcb3). A consulta do link original em português e com Brasil selecionado exibiu **R$ 67,00 à vista ou 12 × R$ 6,70 com acréscimo**, total de R$ 80,40. O valor à vista excede em R$ 30,00 o anunciado no botão. A URL aqui preserva o identificador de oferta e o modo de checkout, sem parâmetros individuais de rastreamento. A consulta desse endereço limpo retornou a versão dos EUA com US$ 14,00. País, momento da indexação e parâmetros podem influir no que aparece.

Na leitura brasileira foram exibidos campo de cupom, suporte, condições de compra e três adicionais opcionais antes da confirmação.

| Adicional resumido | Preço anunciado no checkout BR |
|---|---:|
| Guia emocional acompanhado de material extra | R$ 27,00 |
| Livro de receitas | R$ 17,90 |
| Conjunto dos dois itens | R$ 31,50 |

Não se testou se o carrinho impede comprar o conjunto junto com um item repetido. Outra [página oficial de inscrição](https://desafiodrrenanbotelho.com.br/cadastro-v1-13-80/) também anuncia R$ 67,00. A [FAQ](https://desafiodrrenanbotelho.com.br/faq/) descreve acesso anual, prazo de sete dias para solicitar reembolso pela Hotmart e possibilidade de acompanhamento posterior. Não há evidência de que o quiz 347 use essas condições ou mostre uma oferta posterior no checkout. Recorrência e venda posterior efetiva seguem sem confirmação.

## Aplicação no Órbita

1. **Validar a mesma condição comercial em toda a rota.** Conferir país, moeda, lote, prazo, valor à vista, total parcelado e produto do botão até a entrada do checkout. Criar um teste que falhe se o texto do botão contiver R$ 37,00 e o resumo indicar R$ 67,00. Manter os valores em uma única configuração por oferta.
2. **Tornar os extras compreensíveis.** Deixar adicionais desmarcados e mostrar o total atualizado. Se houver um conjunto, impedir a cobrança duplicada dos itens. Diferenciar o período do evento do prazo de acesso.
3. **Substituir a promessa clínica por uma escolha útil.** Testar como abertura a preferência por acompanhar uma turma ou estudar no próprio ritmo. Mostrar um calendário sugerido a partir da resposta. Medir a conclusão do quiz e a chegada à oferta. Não calcular idade biológica fictícia nem inferir condições médicas.
4. **Separar o que precisa de evidência.** Só usar contagens de vagas ou de prazo com fonte e validade verificáveis. Confirmar a ligação entre cada versão do anúncio e seu checkout antes de reutilizar as condições em uma comparação.
