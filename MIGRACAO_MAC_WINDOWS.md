# Agência Avelar | Migração do macOS para Windows

As pastas e os identificadores internos continuam compatíveis com o repositório de origem. A matriz distingue rotas encontradas na base e o que ainda precisa de prova no computador de destino.

| Área | Dependência original | Caminho Windows e critério de aceite |
| --- | --- | --- |
| Inicialização | `preparar-mac.sh`, xcrun, Swift e AppKit | Usar o lançador Windows com o servidor local. Conferir o serviço em 127.0.0.1 e uma janela de Chrome ou Edge com perfil separado. A abertura do domínio do autor não faz parte desse fluxo. |
| Sessão | `device.cjs`, comando open | O lançador abre a URL de entrada com autorização local temporária. Não copiar o fragmento da URL para logs. Validar reconexão depois de fechar a janela. |
| Configuração | Library/Application Support e permissões POSIX | `windows-local.cjs` usa o diretório de dados da instalação e proteção DPAPI vinculada ao usuário para os valores que passam por `protect`. Não presumir criptografia integral das bases SQLite. Ao migrar de conta Windows, reconectar credenciais. |
| Arquivos versionados | Conversão de texto pelo Git no Windows | `.gitattributes` fixa LF nas referências de Copy e nas licenças locais. Restaurar os bytes do índice apenas em arquivos sem alterações do proprietário. Confirmar com `git ls-files --eol` e os testes de procedência. |
| Codex | Caminho interno de aplicativo Mac | Definir um executável Windows confiável localizado pelo instalador. `codex-bridge.cjs` precisa do ambiente de usuário, dos caminhos temporários e da sessão local do Codex. Validar resposta incremental, ferramentas e retomada separadamente. |
| Aplicativos | `mac-local.cjs`, `mac-apps.cjs`, `mac-files.cjs` e `mac-plan.cjs` usam semântica de caminhos Mac, atalhos, osascript, Finder e utilitários do sistema | Mesmo quando há equivalente em PowerShell ou Explorer, conferir autorização por ação, destino e arquivo. Uma URL aberta não certifica automação de janela. |
| Chrome | Caminho fixo para .app, permissões do macOS | Distinguir janela do painel, renderização em `hyperframes.cjs`, análise em `revisao-visual.cjs` e coleta em `meta-browser.cjs`. Validar cada uma com perfil próprio. Exigir login manual quando solicitado pela plataforma. |
| Voz | Compilação de voz-dialogo.swift e voz-pt.swift, reconhecimento e síntese | Conferir permissão do microfone, áudio em português, reconhecimento, interrupção, latência, continuidade e histórico. Testes de texto não certificam o microfone. ElevenLabs depende da conta e do modelo liberado. |
| Vídeo | `capcut-controller.cjs` usa Swift, codesign e AppleScript. `capcut-draft.cjs` lê plist e consulta processos Unix. | `capcut-media-io.cjs` procura FFmpeg e FFprobe no PATH Windows. `capcut-direction.cjs`, `capcut-media.cjs`, `capcut-campaign.cjs` e `capcut-timeline.cjs` separam direção, mídia e montagem. Validar cortes, faixas e legendas em projeto novo. O render por FFmpeg não comprova editabilidade do projeto. |
| Publicação | Site e serviço remoto próprios do ambiente de origem | Usar configurações do proprietário. Para validar a nuvem, preparar uma instância isolada com banco próprio e autorização explícita antes de publicar. |

A instalação local deve manter a coleta de dados e o acesso ao navegador limitados aos projetos autorizados. Para distinguir execução de código, interface real e serviço externo, consulte [os testes unitários](TESTES_UNITARIOS.md) e [a validação da instalação](TESTES_REALIZADOS.md).
