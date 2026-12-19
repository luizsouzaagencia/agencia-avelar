# Agência Avelar no Windows

1. Use o clone em Documentos\Agencia Avelar, branch windows-port. Em outra máquina Windows x64, mantenha a pasta completa, inclusive os arquivos ocultos do Git para receber atualizações. Execute INSTALAR-AVELAR.bat com a sua conta do Windows. O instalador usa PowerShell, winget quando necessário, npm e pip. Na primeira vez, pode ser necessário entrar no Codex.
2. Abra Agência Avelar na Área de Trabalho. O lançador gera uma autorização local temporária. Se entrar por uma janela comum e aparecer apenas a tela de vendas, use o atalho. Para abrir no navegador use iniciar-avelar.ps1 -Navegador. Não compartilhe o endereço com autorização.
3. Em Chat da agência, abra Nova conversa e deixe Automático para o Mestre organizar o trabalho. Descreva público, objetivo e entrega. Para escolher alguém, use Agente. Use uma conversa por projeto e mantenha as revisões na mesma conversa. Baixe as entregas antes de compartilhar.
4. No Escritório, escolha a equipe e abra Reunião. Para usar Reunião por voz, configure o ElevenLabs e permita o microfone no navegador. A síntese pode consumir créditos. Use Encerrar ao terminar.
5. Feche a janela para sair. O modo -SegundoPlano é opcional. Use iniciar-avelar.ps1 -Encerrar para pará-lo. preparar-windows.ps1 -IniciarComWindows ativa a inicialização no login. Use -RemoverInicializacao para desfazer. O recurso vem desligado.
6. Para diagnosticar use diagnosticar-avelar.ps1. Feche o aplicativo antes de usar reparar-avelar.ps1 ou desinstalar-avelar.ps1. A remoção preserva código, dependências e dados.

O nome exibido vem de config/marca.json. Após modificá-lo, rode novamente o instalador. A pasta .local reúne dados, logs, projetos, referências, configurações, backups e entregas locais. Os downloads manuais seguem o destino escolhido no navegador. Não mova o perfil ou o banco enquanto houver processos ativos.
