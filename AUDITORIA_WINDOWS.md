# Agência Avelar | Auditoria da base Windows

A base examinada é o commit `aae2d49a469e4e5cacc571159dfd7eea4272e2cc`. A auditoria combina leitura estática, contagem de arquivos rastreados, composição de instruções e testes locais. Os achados deste documento se referem ao original. Consulte [a migração](MIGRACAO_MAC_WINDOWS.md) para as mudanças e [os testes](TESTES_UNITARIOS.md) para a cobertura.

## Arquitetura

| Área | Evidência no original | Implicação |
| --- | --- | --- |
| Painel e execução local | 438 arquivos em `work/agencia-piloto`. `mesa.js` e `office.js` apresentam o painel e o escritório. `local-server.cjs` atende em loopback na porta 43817. | Manter o painel original. A presença de um botão não confirma disponibilidade do serviço. |
| Planejamento | `mestre.cjs` define papéis, critérios e rotas. `mesa.cjs` executa. `agent-flow.cjs` preserva continuações. `quality.cjs` e `quality18.cjs` aplicam regras. | Confirmar no painel as etapas e os arquivos realmente entregues. As revisões automáticas dependem do fluxo acionado. |
| Identidade e persistência | `account-store.cjs` usa SQLite, scrypt e cookie HttpOnly SameSite Strict. `mesa.cjs` usa mesa.sqlite3. `conexoes.cjs` e `voz-estudio.cjs` armazenam configuração. `cerebro.cjs` concentra contexto. | Separar dados de teste e reais. Encerrar processos antes de copiar as bases e incluir arquivos auxiliares do SQLite. |
| Inteligência | `codex-bridge.cjs` consulta modelos e esforços, prepara sessão, transmite eventos e confere o modelo retornado. `codex-web.cjs` trata o acesso pela camada web. O serviço Astra original fixa `gpt-6.3-astra` e esforço `ultra`. | O identificador no código não comprova disponibilidade na assinatura. Usar a lista da conta e testar reconexão. |
| Voz | `voz.cjs` contém `eleven_v4` e `eleven_flash_v2_5`. `voz-dialogo.cjs` e `voz-estudio.cjs` cuidam de conversa e configuração. O build Mac compila dois utilitários Swift. | Testar microfone, interrupção e narração em pt-BR separadamente. Confirmar vozes e custo na própria conta antes de gerar. |
| Site | 50 arquivos em `work/orbita-vercel`. Node 24, pnpm 10.28.0, @vercel/functions 3.12.1 e pg 8.23.1. `prepare-site.py` usa Pillow. | PostgreSQL descartável para testes de banco. O notebook de Colab apenas prepara o site e executa testes web. Não enviar a cópia de trabalho com dados privados. |
| Desktop | Quatro arquivos em `work/orbita-desktop`. `Launcher.swift` usa AppKit e aponta para o domínio público do autor. | Não iniciar esse binário para acessar a instância Windows. |
| Pesquisa e produção | Dois documentos em `referencias`, regras e catálogos locais, globo e bibliotecas D3 em `work`. | A pesquisa inclui propostas futuras. O [inventário](INVENTARIO_AGENTES.md) discrimina referências verificadas e dependências. |

## Bloqueios observados

1. O checkout Windows converteu LF em CRLF. O import de `copy-squad.cjs` falhou em `agents/copy-chief.md` e o teste de procedência do AIOX rejeitou a licença. Isso impedia iniciar a mesa mesmo em tarefas sem copy. A correção mantém os bytes originais e a verificação de integridade.
2. O código de voz pressupunha permissões de arquivos POSIX. Seis testes de fluxo editorial falharam nessa etapa antes da adaptação. A leitura do catálogo é independente da aprovação da voz e da geração de áudio.
3. A automação de aplicativos depende de AppleScript, atalhos e identificadores de aplicativos do macOS. O Chrome estava fixado em um caminho .app em renderização e revisão visual. O controlador do CapCut espera ferramentas da Apple e o formato da versão Mac.
4. Alguns testes exigem dados fora do Git. `check-quiz-caminhos.cjs` busca uma exportação privada ou `work/quiz-master-real.json` e um navegador Mac ARM. A suíte local não deve tratar a ausência dessa evidência como êxito.
5. O painel, os serviços comerciais e a automação de navegador requerem verificações independentes. Uma página local carregada não comprova consulta de anúncios, pedidos de loja, recuperação de sessão ou exportação de vídeo.

## Limites de operação

Usar apenas credenciais do proprietário, loopback e perfis de navegador separados. Manter o microfone e o início automático opcionais. Não publicar campanhas, modificar projetos existentes do CapCut, abrir o banco de produção ou compartilhar logs durante testes. Os controles de acesso a perfis externos e o aceite de operações comerciais continuam necessários.
