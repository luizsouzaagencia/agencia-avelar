# 11 • Seca pro Verão

**Brasil · venda direta · consulta em 14/12/2026 · entrada do checkout confirmada**

A [página da campanha](https://seca.desafiodajessicaoliveira.com.br/v1-verao) apresenta o desafio de 4 a 10 de janeiro de 2027. O [checkout público da Hotmart](https://pay.hotmart.com/G105597859B?off=d13vh74k&checkoutMode=10) exibe o nome Seca em 7 Dias, a mesma responsável, datas e preços. O [levantamento local, ficha 03](../levantamento.md) também registra R$ 62,00 e entrada sem VSL visível.

## Caminhos observados

O HTML de `/v1-verao` traz **seis links internos** para `#inscricao` e **um link externo** nesse bloco. O primeiro clique encurta a leitura e leva ao preço. É possível ler tudo sem responder a perguntas. O bloco de identificação é uma lista estática. Não há formulário, seleção de respostas, personalização por perfil ou vídeo dentro do conteúdo principal dessa versão.

| Ordem de leitura | Evidência na página | Função provável e risco a testar |
|---|---|---|
| 1. Entrada | Indicador de lote, foto temática, datas, promessa em sete dias, texto sobre objeções, chamada para a inscrição e menção ao grupo. | O calendário torna a disponibilidade verificável cedo. A promessa e a pressão por vagas podem reduzir a confiança. |
| 2. Confiança | Três números institucionais e sete imagens apresentadas como mensagens de alunas. Link para o preço. | Os relatos tentam reduzir incerteza. Autenticidade, consentimento e resultados não foram validados. |
| 3. Benefícios | Quatro imagens comparativas, dez benefícios listados e nova chamada. | A extensão e as comparações corporais podem afastar parte do público. |
| 4. Identificação | Dez situações para a leitora reconhecer mentalmente. A página sugere um corte de três e repete a chamada. | Pode estimular identificação. Não há contagem de respostas nem base demonstrada para o corte. |
| 5. Método e entrega | Três pilares numerados, seguidos de seis itens, entre eles aulas, calendário, grupo, teste e orientação diária. | Converte afirmações abstratas em itens que a pessoa pode conferir. O teste anunciado integra o produto. |
| 6. Inscrição | Preço de referência, parcelas, preço à vista, botão que abre a Hotmart em nova aba e lembrete da data. | Centralizar a oferta reduz o risco de valores divergentes. O total das parcelas merece destaque. |
| 7. Fechamento | Perfil da responsável e chamada final, cada qual com link de volta à inscrição. | Retoma a ação após a leitura. Não foi localizada seção de perguntas frequentes. |
| 8. Checkout | Resumo da compra, dois produtos adicionais e comando de compra. | Ofertas extras podem distrair. A seleção e a conclusão não foram testadas. |

```mermaid
flowchart TD
  A["1 · Entrada"] --> B["2 · Confiança"]
  B --> C["3 · Benefícios"]
  C --> D["4 · Identificação sem coleta"]
  D --> E["5 · Método e entrega"]
  E --> F["6 · Inscrição e preço"]
  F --> G["7 · Perfil e fechamento"]
  A -- "chamada" --> F
  B -- "chamada" --> F
  C -- "chamada" --> F
  D -- "chamada" --> F
  G -- "duas chamadas" --> F
  F -- "nova aba" --> H["8 · Hotmart e adicionais"]
  A -. "programado, não testado" .-> I["Aviso de e-book"]
  I -. "atalho configurado" .-> H
```

## Conferência comercial

- **Produto principal.** A [página](https://seca.desafiodajessicaoliveira.com.br/v1-verao#inscricao) anuncia seis aulas em sete dias e compara com R$ 297,00. A oferta é de **R$ 62,00 à vista** ou **8 × R$ 8,81**, somando **R$ 70,48**. A diferença é de R$ 8,48. A [Hotmart](https://pay.hotmart.com/G105597859B?off=d13vh74k&checkoutMode=10) informa acréscimo no parcelamento. O histórico do preço de referência não foi verificado.
- **Pagamento e garantia.** A prévia não explicita recorrência nem permite confirmar todos os meios de pagamento. Parcelamento por si só não define uma assinatura. A prévia anuncia reembolso condicionado ao resultado, sem detalhar os critérios no trecho lido. Não extrapolar prazo ou garantia de outra versão.
- **Adicionais pagos no checkout.** Planner por R$ 49,00, comparado a R$ 520,00, e áudios por R$ 19,00, comparados a R$ 97,00. Há controles para adicionar e escolher parcelas. Nenhum item foi selecionado. Não houve preenchimento, envio ou compra. Ofertas após a compra permanecem desconhecidas.

## O que o código público permite verificar

Estas observações descrevem a implementação consultada. O comportamento em aparelho real, os eventos enviados e o atendimento posterior não foram medidos.

- **Lote.** O HTML começa em 0% no topo e informa 87% no corpo. O [componente da página](https://seca.desafiodajessicaoliveira.com.br/assets/IndexV1-lFm8lD26.js) programa o indicador para 87% após 300 ms. Essa rotina não consulta estoque. Não há como deduzir quantas vagas foram vendidas. Essa barra se refere ao lote, sem relação com avanço em um quiz.
- **Bônus separado dos adicionais.** A [variante de verão](https://seca.desafiodajessicaoliveira.com.br/assets/v1-verao-C6ur3LPo.js) prevê um aviso de e-book com 15 receitas, anunciado sem cobrança extra, e um atalho ao checkout. A [agenda](https://seca.desafiodajessicaoliveira.com.br/assets/schedule-Ca1SfNfC.js) condiciona a exibição à data. Após a ativação, há um convite em 4 s e abertura em 10 s se o aviso ainda não foi dispensado na sessão. O botão de fechar registra a dispensa. A entrega do material não foi confirmada.
- **Atribuição.** O [gerador do link](https://seca.desafiodajessicaoliveira.com.br/assets/useCheckoutLink-Y61ch39f.js) prevê repasse de `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `sck`, `src` e `xcod`. Isso documenta a intenção do código. Não houve teste com identificadores de visitantes.

## Direção visual declarada

Medidas derivadas do [CSS geral](https://seca.desafiodajessicaoliveira.com.br/assets/styles-CcGCAdCs.css) e do [CSS da variante](https://seca.desafiodajessicaoliveira.com.br/assets/v1-verao-DbAzAgZZ.css), com base de 16 px para conversões de `rem`. Cores aproximadas em HEX a partir de HSL. Sem capturas ou validação visual em dispositivos.

| Elemento | Especificação |
|---|---|
| Paleta | Fundo branco, texto `#0F3738`, títulos `#0C6264`, botão `#C33218`, apoio `#AF2F18`, sol `#FBCA41`, bloco de inscrição `#ECF9F8` e bordas `#CFE2E1`. |
| Até 640 px | Foto de abertura com 200 px de altura e transição para o fundo. Texto centralizado e 20 px nas laterais. Título em Archivo Black 400, 36 px, entrelinha 1,08. Promessa em 28 px. Subtítulos em Outfit 700, 30 px. |
| De 641 a 1100 px | Foto de 340 px acima do texto. Título de 48 px até 1023 px e de 56 px entre 1024 e 1100 px. |
| A partir de 1101 px | Outra imagem de abertura, seção com altura mínima de 650 px. Título de 50 px até 1279 px e 56 px a partir de 1280 px. Coluna textual de até 460 ou 510 px. Subtítulos de 40 px. |
| Conteúdo | Contêiner de até 1024 px e inscrição de até 768 px. Cartões do método, figuras e caixa de inscrição com raio de 8 px. Sombra da oferta em verde-petróleo a 18%, deslocamento vertical de 14 px e desfoque de 50 px. |
| Botões e movimento | Botões em cápsula. O primeiro tem texto de 16 px e 16 px de preenchimento vertical por lado, cerca de 56 px em uma linha. A variante desativa a pulsação contínua e respeita a preferência de movimento reduzido. O aviso de bônus tem animação própria. |
| Imagens e ícones | O texto alternativo descreve uma foto de praia com faixa aérea. A imagem inicial tem prioridade alta. As imagens dos relatos usam carregamento adiado. Ícones de sol, seta, verificação e presente distinguem data, ação, lista e bônus. |

## Aplicação no Órbita

**Hipótese para teste.** Em uma página longa após a recomendação, comparar uma chamada inicial que leva ao resumo comercial com a mesma página sem esse atalho. Manter conteúdo, preço e destino idênticos. Separar os eventos de toque na âncora, visualização da oferta, saída para checkout e compra confirmada. Para medir o efeito, comparar compras por visitante elegível quando houver confirmação autorizada. Um toque interno não comprova início do pagamento.

Usar uma única fonte para produto, datas, preço à vista, parcelas e total. Conferir o nome do produto nos dois destinos. Mostrar bônus e adicionais em grupos separados, com adesão explícita aos itens pagos. Dispensar indicadores de vagas sem fonte verificável, cortes de diagnóstico, comparações corporais e promessas de resultado. Se houver aviso flutuante, testar se cobre a ação em telas estreitas e oferecer fechamento acessível.
