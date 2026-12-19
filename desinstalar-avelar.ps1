$ErrorActionPreference = 'Stop'
& "$PSScriptRoot\iniciar-avelar.ps1" -Encerrar -Console
& "$PSScriptRoot\preparar-windows.ps1" -Desinstalar
Write-Output 'Serviço encerrado e atalhos removidos. Código, ambiente, perfil e dados pessoais preservados.'
