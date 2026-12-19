# Agência Avelar | Estado da instalação

**Instalação local utilizável, migração parcial.** Abra Agência Avelar na Área de Trabalho ou ABRIR-AVELAR.bat em Documentos\Agencia Avelar. Confira os [testes e evidências](TESTES_REALIZADOS.md) e o [inventário](INVENTARIO_AGENTES.md).

| Funcionalidade | Responsável | Dependências | Estado | Evidência | Pendência |
|---|---|---|---|---|---|
| Aplicativo local | Supervisor | Node 24 e Chrome | ✅ | Janela, atalho, recuperação e encerramento | Login automático opcional sem teste em nova sessão |
| Marca e escritório | Interface | CSS e recursos originais | ✅ | Nome de janela, cabeçalho, placa aprovada e 25 agentes | Referências técnicas e componentes macOS preservam nomes internos |
| Chat e especialistas | Mestre | Codex via ChatGPT | ✅ | Conversa, três pareceres e decisão | Nem todos os 25 foram exercitados individualmente no painel |
| Projetos simultâneos | Mesa | SQLite e Codex | ✅ | Página e quiz em execução ao mesmo tempo | Recursos físicos compartilhados ainda exigem ordem |
| Página | Página de vendas e Revisão | Codex e Chrome | 🟡 | HTML em 390 e 1440 px | Prévia estática. Conferir revisão e checkout próprio antes de usar |
| Quiz | Quiz | QUIZ-MASTER e Codex | ✅ | Três resultados distintos com acesso à oferta | Compra externa não testada |
| Mineração | Pesquisa de produto | Chrome e Meta | 🟡 | Biblioteca consultada | Não confirmou as cinco ofertas e houve divergência de progresso entre tela e banco |
| Remodelação real | Remodelador | Anúncio validado | 🔧 | Módulo de vídeo testado | Falta oferta verificável |
| Vídeo e timeline | Vídeo UGC e CapCut | FFmpeg, ativos e CapCut | 🟡 | Mídia, sincronização e intercâmbio testados | Falta mockup. Importação manual e exportação nativa não comprovada |
| Ditado | Voz | Whisper local | 🟡 | Frase sintética transcrita | Validar microfone real |
| Reunião | Escritório e Voz | ElevenLabs | 🔑 | Interface e testes de código | Vozes da conta, interrupção, latência e segundo plano |
| Ações locais | Meu Windows | Permissões e aplicativos | 🟡 | Versão, memória, disco, bateria e processador | Atalhos Apple, temporizador e controle completo de janelas sem equivalência |
| Vendas e redes | Integrações | Shopify, Meta | 🔑 | Tela e validação local | Conectar apenas contas próprias |
| Hospedagem | Web | Vercel e PostgreSQL | ❌ | Suíte web local | Serviço próprio não implantado |
| Manutenção | Instalador e Git | GitHub CLI e Git | 🟡 | Backup restaurado em teste, merge conferido, envio bloqueado | Confirmar visibilidade privada, autenticar e aprovar arquivos |

O banco é local. O histórico preserva o trabalho da agência e não constitui treinamento do modelo. Consulte [instalação](INSTALACAO_WINDOWS.md), [integrações](CONFIGURACAO_INTEGRACOES.md) e [atualizações](COMO_ATUALIZAR.md).
