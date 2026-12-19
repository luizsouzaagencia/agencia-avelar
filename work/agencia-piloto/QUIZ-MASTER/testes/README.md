# Verificação · 14/12/2026

**Geração real.** Em uma área local isolada, o Mestre recebeu um único pedido em Automático e chamou Quiz e Funil no Codex com Astra 6.3 Ultra. O último resultado trouxe sete perguntas, três perfis, duas versões adicionais da segunda pergunta, três dicas e três aplicações do mesmo caderno. A oferta de R$ 39,90 manteve o valor até a simulação.

**Prévia.** O teste de interface reproduziu a entrega real com histórico simulado no painel local para manter o exemplo separado da conta pessoal. Abriu o plano de etapas, baixou os HTMLs e testou o quiz offline em Chromium com tamanhos de celular, incluindo 320, 390 e 430 px. Foram verificados os três perfis, a troca de resposta, o botão voltar, a ausência de notas internas no HTML do participante e a ausência de chamadas externas. Uma outra execução usou um exemplo sintético com dois perfis, empate, link de teste, preservação seletiva de UTMs, retomada e eventos locais.

**Cobertura combinatória.** Exercitando o HTML exportado, percorremos todas as 3⁷ sequências de respostas por controles do DOM com cálculo de referência independente. Para cada uma das 2.187 combinações, foram comparados pergunta condicional, dica após três escolhas, perfil final, uso do produto, preço e ausência de link de cobrança. Cada perfil apareceu 729 vezes. Esse número resulta da estrutura das alternativas, sem representar comportamento observado em clientes. Esse teste de lógica desativa o desenho da tela. A legibilidade foi verificada em percursos representativos.

**Regressão.** Dos 126 testes da bateria principal, 125 passaram na execução comum. O teste adicional de retomada com Codex real foi executado separadamente e passou. Também passaram o teste da aplicação local, o acesso web com perfis isolados, a reconexão e o retorno após reinício do serviço. O site publicado devolveu o mesmo HTML validado no empacotamento. O Chrome exibiu Automático, Astra 6.3 e Ultra com o Codex conectado no Mac.

**Limites.** O quiz de Calistenia foi percorrido com um perfil fictício até a oferta liberada. Os demais casos usam os níveis de evidência descritos nas fichas. Não houve pagamento, envio de lead, campanha ativa, teste de venda real, instalação de pixel nem ensaio nos aplicativos nativos de Instagram e Facebook.

## Para repetir no projeto

Os testes da aplicação dependem do ambiente local do Órbita. O catálogo abaixo aponta para scripts no projeto de desenvolvimento. A biblioteca compactada inclui a documentação e o exemplo offline.

| Verificação | Arquivo de desenvolvimento |
|---|---|
| Regras dos cinco modelos, preço e moeda | `check-quiz-master.cjs` |
| Objetivos privados, textos por perfil e alegações | `check-quiz-etapas.cjs` |
| Geração isolada com Codex, sob demanda | `qa-quiz-master.cjs` |
| Experiência no painel e offline | `check-quiz-master-ui.cjs` e opção `--real` para reproduzir os dados do último teste real |
| Todas as respostas do exemplo de sete perguntas | `check-quiz-caminhos.cjs` |
| Integração do painel e da conexão | `check-quiz-app.cjs` e `check-codex-web.cjs` |
