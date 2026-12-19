$ErrorActionPreference='Stop'
. "$PSScriptRoot\ambiente-avelar.ps1"
Set-Location -LiteralPath $PSScriptRoot
. .\windows\git.ps1
$remote=git remote get-url --push origin
if($LASTEXITCODE -or $remote -ne 'https://github.com/luizsouzaagencia/agencia-avelar.git'){throw 'Destino inesperado.'}
if((git branch --show-current) -ne 'windows-port' -or (git status --porcelain)){throw 'Revise a branch e os arquivos pendentes.'}
if((git config --local core.hooksPath) -ne 'windows/hooks' -or !(Test-Path windows/hooks/pre-push)){throw 'Verificacao de privacidade ausente.'}
& .\.venv\Scripts\python.exe windows\conferir.py
if($LASTEXITCODE){throw 'Revise os alertas.'}
$commit=git rev-parse HEAD
$privado=gh api repos/luizsouzaagencia/agencia-avelar --jq .private
if($LASTEXITCODE -or $privado -ne 'true'){throw 'Repositorio privado nao confirmado.'}
Get-Content -Encoding UTF8 .local\arquivos.txt
$ok=Read-Host "Digite APROVO $commit para confirmar o primeiro envio"
if($ok -cne "APROVO $commit"){throw 'Envio cancelado.'}
try{
 git config --local avelar.aprovado $commit
 if($LASTEXITCODE){throw 'Falha no registro da aprovacao.'}
 git push --set-upstream origin refs/heads/windows-port:refs/heads/windows-port
 if($LASTEXITCODE){throw 'Envio recusado.'}
}finally{git config --local --unset avelar.aprovado}
