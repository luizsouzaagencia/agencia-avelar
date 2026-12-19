# Componentes do Quiz Master

A [configuração](../../quiz-master.cjs) define o modelo e as condições da experiência. O [validador](../../quiz.cjs) recebe dados em texto simples. A função `masterPlay` em [quiz.js](../../quiz.js) monta as mesmas telas no painel e no HTML exportado. Este guia vale para o modo de perfil com `q.master`.

## Exemplo para reutilizar

Pedido de teste com produto fictício e sem destino de compra.

> Crie um quiz curto de venda direta da marca Traço, com 4 perguntas, 2 perfis e uma dica intermediária. O produto Caderno de desenho inclui exercícios de observação e imaginação por R$ 39,90. Use cor #24505A e títulos com serifa. Sem checkout.

Exemplo de resposta estruturada para esse pedido. Preço, tema e destino são resolvidos pelo aplicativo.

```json
{
  "mode": "perfil",
  "brand": "Traço",
  "title": "Por onde começar seu próximo desenho?",
  "intro": "Escolha o que mais combina com seu jeito de criar e leve um exercício para hoje.",
  "profiles": [
    {"name":"Observação","description":"Suas escolhas favorecem referências visíveis. Escolha um objeto e desenhe apenas o contorno. Depois marque a sombra."},
    {"name":"Imaginação","description":"Suas escolhas favorecem experimentar ideias. Desenhe um objeto com uma função inventada e faça uma segunda versão."}
  ],
  "questions": [
    {"text":"O que você quer desenhar hoje?","objective":"Distinguir cena real de cena inventada para escolher o contexto da segunda pergunta.","options":["Uma cena que estou vendo","Uma cena que ainda não existe"],"keys":[1,2]},
    {"text":"Como quer começar a registrar essa cena?","objective":"Ver se a pessoa prefere observar ou transformar a cena e somar o voto correspondente.","options":["Seguir as linhas principais","Mudar um detalhe de lugar"],"keys":[1,2]},
    {"text":"O que ajuda quando você fica sem ideias?","objective":"Identificar o recurso que destrava a prática e completar a pontuação para a dica.","options":["Imaginar outra versão","Olhar uma referência"],"keys":[2,1]},
    {"text":"Qual exercício você repetiria amanhã?","objective":"Ver qual prática a pessoa repetiria e somar o último voto que orienta o exercício final.","options":["Estudar um objeto de outro ângulo","Inventar uma nova função para ele"],"keys":[1,2]}
  ],
  "branches": [
    {"text":"Como quer construir sua cena inventada?","objective":"Distinguir invenção livre de criação apoiada em uma referência e ajustar a pontuação.","options":["Misturar dois lugares imaginários","Usar um objeto da mesa como base"],"keys":[2,1]}
  ],
  "insights": [
    "Observe onde a luz toca um objeto. Desenhe a divisão entre luz e sombra.",
    "Junte as formas de dois objetos em um só desenho. Dê um nome à invenção."
  ],
  "pitch": {"name":"Caderno de desenho","copy":"O caderno reúne exercícios de observação e imaginação."},
  "applications": [
    "Faça o exercício de observação com um objeto próximo e repita o desenho de outro ângulo.",
    "Use o exercício de imaginação para desenhar duas versões de uma invenção."
  ]
}
```

## Como cada componente responde

| Componente | Regra implementada |
|---|---|
| Abertura | Marca opcional, número de perguntas, título, introdução e botão de início. |
| Pergunta | Escolha única entre 2 e 6 opções. Selecionar libera o avanço. Cada posição em `keys` indica o perfil da opção correspondente, numerado a partir de 1. Toda pergunta cobre todos os perfis. |
| Segunda pergunta | Se a adaptação estiver ativa, o perfil 1 usa `questions[1]`. Os demais usam `branches[perfil - 2]`. Uma versão substitui a outra. |
| Dica | Após a terceira escolha, `insights` usa o perfil líder entre as três primeiras respostas quando a pausa está ativa. |
| Resultado | Cada resposta vale um voto. Em empate vence o primeiro voto entre os perfis empatados. A revisão permite mudar uma resposta. Alterar o perfil da primeira escolha em modo adaptativo limpa as respostas seguintes. |
| Oferta | Com venda ativa, o aplicativo converte `pitch` em uma [oferta](../ofertas/README.md) comum e escolhe a aplicação do perfil vencedor em `applications`, quando disponível. Sem venda, o resultado permite refazer. |

**Uso privado.** A [mesa](../../mesa.js) mostra **Objetivo de cada etapa**. As notas `objective` de perguntas e ramos ficam em `quizPlan`, fora do objeto exportado. Os textos de `applications` são públicos e acompanham o HTML.

**Teste rápido.** Escolher a segunda opção na primeira pergunta deve mostrar a construção da cena inventada. Voltar e escolher a primeira deve abrir a pergunta sobre registrar a cena, sem resposta marcada. O [mapa](../fluxogramas/README.md) inclui um caso de empate.

**Fora do componente atual.** Múltipla seleção, entrada aberta, gráfico calculado, captura de contato e checkout diferente por perfil exigiriam implementação específica.
