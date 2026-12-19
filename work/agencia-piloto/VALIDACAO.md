# Órbita e CapCut · validação dos pedidos e da edição

**O Mestre encaminhou os nove pedidos aos especialistas previstos.** O painel local produziu e reproduziu um MP4 com legendas. No CapCut Desktop, o ensaio chegou à biblioteca de mídia. Ao tentar exportar, o aplicativo informou que a linha do tempo estava vazia. A montagem nativa editável continua sem comprovação.

## §25 · Pedidos no Automático e no Mestre

O [teste de rotas](../capcut-auditoria/../agencia-piloto/check-capcut-rotas.cjs) percorre os dois seletores com cada pedido literal, inclusive quando recebe sugestões de outros agentes. O [registro da execução](../capcut-auditoria/extra.log) identifica os casos de §25.1 a §25.9. A coluna final distingue a decisão de encaminhamento do que chegou a ser executado.

| Nº | Pedido | Rota confirmada | Alcance da prova |
| --- | --- | --- | --- |
| 1 | Corte as pausas e entregue somente o MP4. | Vórtex | O plano dispensa CapCut. O teste de rota termina antes da geração do arquivo. |
| 2 | Abra essa edição no CapCut com as legendas editáveis. | CapCut | O cenário indica Vórtex como agente anterior. Há teste separado de recuperação do projeto no chat. A importação de legendas editáveis no aplicativo continua pendente. |
| 3 | Mantenha minha voz original e somente adicione legendas. | Vórtex | A Mesa recebeu a transcrição de teste, manteve a voz e retornou uma lista de cortes vazia. |
| 4 | Substitua todo o áudio pela voz de Malu do ElevenLabs e deixe o projeto editável no CapCut. | Vórtex → Voz → CapCut | A rota completa foi verificada. A Mesa testou a troca de voz com provedor simulado em um pedido separado. A montagem local usou uma faixa Malu já disponível. A edição no Desktop segue pendente. |
| 5 | Crie uma vinheta animada e coloque no início desse vídeo. | HyperFrames → CapCut | O lote local de cerâmica gerou uma abertura de dois segundos antes do conteúdo em dois formatos. |
| 6 | Sem CapCut, quero somente o arquivo SRT. | Vórtex | A Mesa manteve a lista de cortes vazia e dispensou Voz e CapCut. O download do SRT foi conferido em outro cenário, no painel. |
| 7 | Como funciona o CapCut? | Mestre | A pergunta ficou com o Mestre, sem tarefa de edição. O teste verifica a rota, sem avaliar o texto da resposta. |
| 8 | Crie cinco versões desse criativo alterando apenas o gancho. | CapCut | Cinco IDs e ganchos distintos no plano. Ordem, chamada, abordagem, cenas e estilo iguais. O lote real usou dois ganchos em dois formatos. |
| 9 | Não publique nada, apenas edite. | CapCut | A verificação excluiu agendamento e agentes de publicação. |

## §27 · Prova de conceito no CapCut Desktop

O ensaio de interface usou o projeto separado **Orbita Ensaio 1512**. “Na interface” indica uma ação observada no aplicativo durante o ensaio. A capacidade do agente de repetir a ação pelo controlador do Órbita exige verificação própria. Os registros do painel exemplificam a alternativa local.

| Nº | Operação no Desktop | Resultado e limite |
| --- | --- | --- |
| 1 | Detectar o aplicativo | Confirmado no Mac pela consulta do controlador. |
| 2 | Verificar a versão | Confirmada a versão 10.0.0. |
| 3 | Identificar a janela | Parcial. O projeto foi identificado na interface. Ficou pendente a confirmação automática do título pelo controlador. |
| 4 | Verificar as permissões | Consulta realizada. Na verificação do executável, a captura estava disponível e a Acessibilidade estava indisponível. O controlador indicou que não podia operar. |
| 5 | Criar projeto separado | Confirmado na interface com o nome acima. |
| 6 | Importar dois vídeos | Dois MP4 distintos apareceram na biblioteca. |
| 7 | Adicionar os vídeos à linha do tempo | Bloqueado. A presença dos arquivos na biblioteca foi confirmada, mas a exportação indicou linha do tempo vazia. |
| 8 | Executar um corte | Pendente. Faltou um clipe na linha do tempo para testar a divisão. O Órbita realizou três cortes no ensaio local com transcrição. |
| 9 | Mover um clipe | Pendente no aplicativo. A ordem dos materiais foi testada antes da aprovação na fila do Órbita. |
| 10 | Importar narração | Faixa de Malu confirmada na biblioteca. Posição e sincronização na linha do tempo pendentes. |
| 11 | Importar música | Música em WAV confirmada na biblioteca. A reprodução em faixa separada segue pendente. |
| 12 | Importar SRT | Pendente no Desktop. O painel gerou e baixou um SRT igual ao de referência. |
| 13 | Adicionar texto | Pendente no Desktop. O teste local verificou os títulos e a chamada depois da abertura. |
| 14 | Aplicar transição | Disponibilidade e aplicação entre dois clipes pendentes. |
| 15 | Reproduzir a prévia | Pendente para a sequência nativa. O player do Órbita abriu a exportação e avançou até 4,5 s. |
| 16 | Exportar MP4 | Bloqueado no Desktop pela linha do tempo vazia. A fila do Órbita exportou o MP4 localmente. |
| 17 | Validar o arquivo | Sem saída nativa para examinar. A verificação abaixo se refere ao arquivo do Órbita. |
| 18 | Salvar o projeto | Pendente a comprovação de salvamento de uma montagem com faixas. |
| 19 | Reabrir o projeto | Pendente a conferência de persistência dos clipes, legendas e faixas após reabrir. |
| 20 | Alterar uma legenda | Pendente. Falta uma faixa de legendas nativa para selecionar e editar um bloco. |
| 21 | Mover uma emenda | Pendente. Falta uma divisão editável entre clipes. |
| 22 | Silenciar só a narração | Pendente. A faixa de voz foi importada na biblioteca. |
| 23 | Confirmar que a música continua | Pendente a reprodução com a narração silenciada. |
| 24 | Restaurar o áudio | Pendente a comparação da mixagem antes e depois de reativar a voz. |
| 25 | Confirmar editabilidade | Pendente. A confirmação requer salvar, reabrir e alterar elementos individuais no Desktop. |

## Como conferir as evidências

- **Painel local.** O [ensaio pelo navegador](../capcut-auditoria/painel.cjs) enviou um pedido no Automático, anexou o vídeo e os tempos por palavra, aprovou a montagem e baixou os arquivos. O [resumo](../capcut-auditoria/painel-ltechU/resumo.json) e os [dados das faixas](../capcut-auditoria/painel-ltechU/midia.json) registram 1920 × 1080, H.264 e AAC, 417 quadros a 30 fps, 13,9 s, 33 palavras e quatro trechos de fala. O [controle de qualidade](../capcut-auditoria/painel-ltechU/qualidade.json) pediu revisão pela ampliação da imagem. Estão disponíveis a [prévia](../capcut-auditoria/painel-ltechU/05-previa.png), o [MP4](../capcut-auditoria/painel-ltechU/ceramica.mp4) e o [SRT](../capcut-auditoria/painel-ltechU/legendas.srt).
- **Montagem em lote.** O [teste da fila com mídia](../capcut-auditoria/lote.cjs) e o [relatório das versões](../capcut-auditoria/lote-qgwDUk/relatorio.json) permitem comparar quatro MP4 com abertura, dois ganchos e os formatos 9:16 e 16:9. O teste compara o áudio decodificado e os arquivos de legenda. A [execução registrada](../capcut-auditoria/lote-final.log) mostra a preparação da vinheta pelo HyperFrames.
- **Testes complementares.** O [teste de mídia](../capcut-auditoria/../agencia-piloto/check-capcut-media.cjs) usa o mecanismo de vídeo local e conta com [registro de mídia](../capcut-auditoria/midia.log). O [teste de fila](../capcut-auditoria/../agencia-piloto/check-capcut-fila.cjs) substitui o processamento de vídeo para isolar controles, revisões e autorizações. O [teste de interface](../capcut-auditoria/../agencia-piloto/check-capcut-ui.cjs) usa dados simulados. O [teste de transcrição](../capcut-auditoria/../agencia-piloto/check-capcut-transcribe.cjs) verifica tempos compartilhados e a recusa de cortes sem silêncio confirmado.
- **Controle do Desktop.** O [controlador local](../capcut-auditoria/../agencia-piloto/capcut-desktop.swift) verifica aplicativo, janela e permissões para a importação assistida. O registro da prova de interface foi informado pelo operador do ensaio. Os arquivos de mídia vinculados acima foram gerados pelo Órbita.
