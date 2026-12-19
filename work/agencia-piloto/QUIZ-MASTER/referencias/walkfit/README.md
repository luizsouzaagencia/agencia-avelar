# 05 • WalkFit

**Espanha · plano de caminhada indoor · consulta em 14/12/2026 · evidência parcial**

O [levantamento, ficha 07](../levantamento.md) descreve um criativo em espanhol sobre oito semanas de caminhada Tai Chi e uma entrada por idade. Os 88 IDs da amostra incluem variações do anúncio. A duração anunciada não estabelece o prazo de uma eventual assinatura.

## O que foi possível verificar

A [entrada da campanha](https://walk-fit.io/?branch-name=indoor&link-id=go132lhc) respondeu com o HTML de carregamento. O documento usa os parâmetros da campanha e o idioma para buscar o fluxo em tempo de execução, com identificação de sessão. O HTML inicial contém a marca, sem o formulário de respostas. A análise ficou restrita ao documento público e aos estilos que ele importa.

| Ordem | Evidência | O que falta confirmar |
|---|---|---|
| 0 | O anúncio apresenta uma atividade e uma duração, segundo o levantamento. | Qual criativo abriu qual versão. |
| 1 | O HTML coloca o logotipo centralizado sobre fundo vermelho durante o carregamento. | Tempo real, falha de rede, modo de movimento reduzido. |
| 2 | A ficha local registra idade como primeira pergunta. | Faixas, imagens, apoio, gesto de avanço e efeitos sobre as próximas telas. |
| 3 em diante | O restante depende da execução do aplicativo. | Perguntas, resultados, personalização, oferta e checkout. |

```mermaid
flowchart TD
  A["Anúncio de caminhada · ficha 07"] --> B["Carregamento com marca · HTML"]
  B -.-> C["Idade · ficha 07"]
  C -.-> D["Sequência e oferta desconhecidas"]
```

## Direção visual

A [folha de estilos da edição consultada](https://walk-fit.io/assets/walking-B_vnK7eP.css) define variáveis para a marca WalkFit. Estes valores indicam opções do sistema visual. A aplicação de cada um nas perguntas não foi medida.

| Elemento | Valor declarado |
|---|---|
| Entrada | Fundo `#DC4B4B`, área central de 100 × 100 px e zoom em ciclos de 2 s no HTML. |
| Texto | Inter para títulos e texto principal, Lora como serifada. Escala com corpo médio de 16 px e tamanhos de 20, 24, 28 e 32 px, entre outros. Pesos 400, 500, 600 e 700 disponíveis. |
| Área de tela | Largura mínima do documento de 320 px. Variáveis de 16 px laterais, 24 px acima, 8 px abaixo e 32 px entre grupos. |
| Botão | Fundo `#DC4B4B`, texto branco, borda de 1 px, intervalo de 8 px. Alturas mínimas de 44, 48 e 56 px, ou 64 px no modelo fixo. Raios de 8, 12 e 12 px. |
| Superfície e campo | Raio de 12 px. Área interna de 16 px na superfície e 12 px horizontais no campo. |

## Oferta e limites

O plano de caminhada é identificável pelo anúncio. Preço, desconto, cobrança, garantia, bônus, prova social, VSL, formas de pagamento, complementos e rota de compra permanecem em aberto. Nenhuma tela de compra foi acessada. Não há capturas, medição de aparelhos ou teste de retorno nesta ficha.

## Hipóteses para projetos próprios

- Uma faixa etária pode facilitar o primeiro toque quando muda a recomendação. Se a idade não mudar o plano, testar uma escolha de rotina que tenha efeito claro, como tempo disponível.
- Manter atividade e duração visíveis na abertura ajuda a pessoa a reconhecer o anúncio. Avaliar o avanço até a segunda pergunta e a conclusão, separando por criativo.
- Separar o tempo até a primeira resposta disponível do tempo até o toque. Uma espera longa pode parecer rejeição da pergunta. Exibir uma opção de tentar novamente em caso de erro e reduzir o movimento quando solicitado.
