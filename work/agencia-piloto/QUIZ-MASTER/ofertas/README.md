# Oferta e saída para pagamento

## O que o Quiz Master faz

O participante recebe o resultado antes de decidir se abre a oferta. Com venda ativa, todos os perfis veem o mesmo produto. O nome e a descrição vêm de `pitch`. O [validador](../../quiz.cjs) usa o preço da configuração. O [player](../../quiz.js) exibe o domínio do destino e abre um checkout HTTPS em outra aba quando há endereço válido.

| Pedido | Efeito esperado |
|---|---|
| “Crie um quiz curto sem oferta.” | Termina no resultado e permite refazer. |
| “Crie um quiz de venda direta do Caderno de desenho, sem preço e sem checkout.” | Mostra a proposta e indica que a prévia não realiza compras. |
| “Crie um quiz de venda direta do Caderno de desenho por R$ 39,90, sem checkout.” | Mostra o preço no formato local. O botão de pagamento fica ausente. |
| “Ajuste o quiz anterior. Remova a oferta.” | Desativa a venda e remove o vínculo de pagamento no novo quiz. |

**Texto para adaptar.** “O caderno reúne exercícios de observação e imaginação.” A lista `applications` acrescenta uma frase por perfil, na mesma ordem de `profiles`. Quem prefere observar pode desenhar um objeto de outro ângulo. Quem prefere inventar pode esboçar duas versões da mesma ideia. O [exemplo completo](../componentes/README.md) muda a orientação de uso e mantém produto, preço e link comuns.

## Conferência comercial antes de usar um link real

1. Informar um único preço com moeda explícita. O [configurador](../../quiz-master.cjs) reconhece BRL, USD e EUR. Referências de desconto, parcelamento e valores concorrentes podem deixar o preço sem definição. Em revisões, conferir também valores mantidos do pedido anterior.
2. Identificar o destino como “checkout” seguido da URL HTTPS pública autorizada. Usar **sem checkout** durante protótipos. O link informado pode abrir um site de pagamento real. O quiz não comprova a correspondência entre preço e destino.
3. Conferir produto, moeda, valor, recorrência, soma das parcelas, garantia e adicionais no destino. O componente atual tem um único preço. Planos múltiplos, parcelamento detalhado, cupons, adicionais e condições especiais precisam de tratamento próprio.
4. No mapa de venda direta, usar uma etapa **Oferta**. Uma recusa encerra o caminho comercial. No quiz, a pessoa pode voltar ao resultado ou refazer. Separar clique, chegada e compra confirmada na [medição](../estrategias/README.md).

**Atribuição.** No HTML exportado, em tema sem marcação sensível, o destino pode receber `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `fbclid`, `gclid` e `ttclid` válidos da URL de entrada. Valores já presentes no destino prevalecem. Esse repasse independe dos eventos locais. No painel e em tema sensível, o player conserva a URL fornecida sem acrescentar esses parâmetros. Não incluir dados pessoais no link.

**Origem da recomendação.** O [Seca pro Verão](../referencias/secaproverao/README.md) centraliza preço e link. A [página auxiliar do Jejum](../referencias/jejum-metabolico/README.md) mostra o risco de anunciar um valor no botão e outro no checkout. São exemplos para revisão comercial, sem transferência de preços ou garantias.
