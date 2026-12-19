# Agência Avelar | Especialistas e referências

No código de origem aae2d49, `work/agencia-piloto/mestre.cjs` registra 25 perfis. Cada linha abaixo passou pelo teste de composição local de instruções. O teste compara o texto com a regra individual de `quality18.cjs` e exige uma única ocorrência. A disponibilidade em uma sessão depende do servidor, da conta e das ferramentas. O painel pode ocultar CapCut se a sessão não habilitar vídeo.

| Perfil real | Tarefa e limite | Implementação ou recurso associado |
| --- | --- | --- |
| Mestre | Organiza o pedido e escolhe etapas. Só pode relatar delegações executadas. | mestre.cjs, agent-flow.cjs, mesa.cjs |
| Oráculo | Pesquisa fontes primárias, datas e divergências. | Busca autorizada pelo Codex |
| Pesquisa de produto | Opera o Minerador. Confere IDs únicos, duração e país. | minerador.cjs, mining-run.cjs, mining-query.js, meta-browser.cjs |
| Remodelador de Ofertas | Converte dados da referência em proposta original. | remodelador.cjs |
| Produto e oferta | Calcula custos, margens e hipóteses. | Dados fornecidos e catálogo opcional |
| Marca | Define voz, posicionamento, paleta e exemplos. | Histórico, preferências e referências |
| Copy | Produz texto para cada canal e confere alegações. | copy-squad.cjs |
| Design | Dirige a arte e confere enquadramento, fidelidade e leitura. | pro-max.cjs, geração de imagens condicional |
| Página de vendas | Organiza a oferta, prioriza celular e gera implementação. | paginas.cjs, galeria-editorial.cjs, revisao-visual.cjs |
| Quiz | Escolhe estrutura, decisões e recomendações. | quiz.cjs, quiz-master.cjs |
| Funil | Liga etapas, decisões e métricas observáveis. | funil.cjs |
| VSL | Cria roteiro por perfil e conecta demonstração à oferta. | vsl.cjs, copy-squad.cjs |
| Voz | Produz narração em português mantendo o roteiro aprovado. | voz.cjs, voz-dialogo.cjs, voz-estudio.cjs, ElevenLabs |
| Vídeo UGC | Planeja cenas, fala e demonstração vertical. | ugc-personagem.js |
| Social Media | Adapta conteúdo por rede e distingue rascunho, agenda e publicação. | agenda.cjs, Meta |
| Temas Shopify | Cria seções Liquid e orienta validação em cópia. | pro-max.cjs, Shopify |
| Desenvolvimento | Implementa e especifica como testar e reverter. | Ferramentas autorizadas na sessão |
| Desempenho | Reconcilia vendas, moedas, pagamentos e estornos. | Shopify e painel de vendas |
| Revisão | Aponta problema, evidência, impacto e correção. | quality.cjs, revisão visual quando disponível |
| Otimizador | Propõe ajuste mensurável de um especialista. | Histórico e correções |
| CapCut | Planeja e monta mídia editável quando há suporte nativo. | capcut.cjs e módulos de edição |
| UI/UX Pro Max | Projeta e avalia interfaces, estados e acessibilidade. | pro-max-catalogo.json |
| AIOX | Seleciona papéis técnicos e coordena tarefas. | aiox-roles.json, 12 perfis internos, 46 tarefas, 5 fluxos |
| Vórtex | Define ritmo, cortes de fala, composição e sincronismo. | vortex.cjs |
| HyperFrames | Cria animações por cenas. | hyperframes.cjs, navegador e ferramentas de renderização |

## Como as referências chegam ao pedido

- O modo Automático passa por planejamento e execução. As funções de continuidade em `agent-flow.cjs` preservam o contexto de refinamentos editoriais e de pesquisa. Em `mestre.instructions`, o objetivo de cada etapa acompanha o pedido completo, o histórico e os resultados anteriores. O texto recebido é tratado como dado. As regras de deliberação curta seguem outro caminho.
- Uma chamada local para cada perfil com o pedido “Desenvolva uma interface de loja” confirmou a presença integral de `pages.guide` para Página de vendas e das instruções correspondentes de Pro Max, AIOX, Vórtex e HyperFrames. O guia efetivo vem de `paginas.cjs`. Alterar apenas `referencias/guia-paginas.txt` não garante mudança no pedido.
- O Copy Squad inclui 46 arquivos versionados. A leitura dos 23 métodos em `catalog` produziu blocos de referência de 4.080 a 6.757 caracteres no original restaurado em LF. A seleção de VSL retornou `stefan-georgi`. Há instruções adicionais de roteiro e checklist de revisão. Os métodos são referências editoriais internas, sem identidade própria no registro do Mestre.
- Os 30 arquivos de `QUIZ-MASTER` incluem orientações e exemplos. O código de `quiz-master.cjs` traz regras curadas e cinco modelos, curto, personalizado, preferências, premium e direto. A orientação de `AGENTS.md` exige critérios por tela, saída sem compra e validação de percursos. A suíte de configuração avalia regras locais. Ela não comprova leitura dinâmica dos arquivos de pesquisa, acesso a links externos ou conclusão de um quiz pelo painel.
- O registro é compartilhado entre os modelos disponíveis na sessão. ElevenLabs é o provedor da Voz. Os dados persistidos permitem recuperar histórico e preferências. O código original não fornece pesos privados nem memória de outra conta.

Consulte [os testes unitários](TESTES_UNITARIOS.md) para reproduzir as verificações e separar os resultados locais das integrações externas.
