# Manutenção da Agência Avelar

Feche a janela e o serviço em segundo plano. Preserve as mudanças de código em commits locais revisados. Execute ATUALIZAR-AVELAR.bat. O atualizador recusa uma árvore suja, verifica a branch e os remotes, busca upstream/main e simula o merge. Se houver conflito, a árvore fica intacta. Compare os arquivos com upstream/main, resolva as diferenças na branch windows-port, execute o instalador e os testes e revise o commit antes de retomar.

Quando a prévia é limpa, o script salva os dados locais, integra a versão, recompila, executa testes e confere o histórico. Depois do primeiro envio autorizado, só envia windows-port ao origin se a CLI do GitHub confirmar que o repositório é privado. Uma falha de autenticação, teste ou envio preserva o trabalho local. Nunca use push forçado. Para conferir o merge sem aplicá-lo, execute atualizar-avelar.ps1 -Conferir.

O primeiro envio exige a revisão da lista .local/arquivos.txt e autorização do proprietário para o commit. O hook local rejeita envios ao upstream, alterações de destino e commits iniciais sem aprovação. Não remova essa proteção. A verificação de padrões não detecta todos os dados pessoais nem interpreta imagens.

## Recuperação

Com o aplicativo fechado, execute backup-avelar.ps1. Cada subpasta em .local/backups guarda uma cópia de dados, configurações, projetos, entregas e referências, a marca e o identificador do commit. Não inclui o login do Codex, o perfil Chrome, arquivos baixados fora dessas pastas ou o código Git. Mantenha uma segunda cópia protegida em outro dispositivo.

Para restaurar, encerre o servidor, faça um novo backup, preserve as pastas atuais em outro local e copie as pastas do backup para .local com os mesmos nomes. Se necessário, restaure marca.json em config e execute o instalador. Abra o painel e compare o histórico. Em outra conta Windows, reconecte os serviços protegidos por DPAPI.

Para usar a restauração assistida com o painel fechado, execute restaurar-avelar.ps1 -Copia AAAAMMDD-HHMMSS-mmm com o nome da pasta de backup. A rotina exige o banco de contas, cria uma cópia preventiva e guarda os diretórios anteriores. A marca e o perfil do Chrome permanecem como estão.

O primeiro-envio-avelar.ps1 exibe a lista e exige confirmação digitada com o identificador completo. Só o execute depois de verificar o conteúdo e a privacidade. O GitHub CLI precisa estar autenticado com acesso ao repositório. A autenticação do Codex é independente.
