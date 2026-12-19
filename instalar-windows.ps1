$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
& .\instalar-dependencias.ps1
. .\ambiente-avelar.ps1
Write-Host "Preparando $marca"
& .\.venv\Scripts\python.exe -X utf8 windows\painel.py
if($LASTEXITCODE){throw 'Falha na montagem do painel'}
& .\verificar-dependencias.ps1
& .\preparar-windows.ps1
if(Test-Path .git){
 if(!(git config --get user.name)){git config --local user.name 'Agencia Avelar'}
 if(!(git config --get user.email)){git config --local user.email '371246344+luizsouzaagencia@users.noreply.github.com'}
 git config --local push.default nothing
 git config --local core.hooksPath windows/hooks
 if(!((git remote) -contains 'upstream')){git remote add upstream https://github.com/roi20xpicadura-cmyk/orbita-estudio.git}
 git remote set-url --push upstream DISABLED
}
Write-Host "Abra $marca pelo atalho na Area de Trabalho."
