param([switch]$Conferir)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
. .\windows\git.ps1
function Invoke-GitAvelar {
 $saida=& git @args
 if($LASTEXITCODE){throw "Git interrompido. Confira a mensagem acima."}
 $saida
}
if((Invoke-GitAvelar branch --show-current) -ne 'windows-port'){throw 'Use a branch windows-port.'}
if((Invoke-GitAvelar remote get-url upstream) -ne 'https://github.com/roi20xpicadura-cmyk/orbita-estudio.git' -or (Invoke-GitAvelar remote get-url --push origin) -ne 'https://github.com/luizsouzaagencia/agencia-avelar.git'){throw 'Remote inesperado.'}
Invoke-GitAvelar remote set-url --push upstream DISABLED
if(Invoke-GitAvelar status --porcelain){throw 'Existem alteracoes locais. Revise e salve em commit antes de atualizar.'}
Invoke-GitAvelar fetch --no-tags upstream main
$ref=Invoke-GitAvelar rev-parse FETCH_HEAD
git merge-tree --write-tree HEAD $ref
if($LASTEXITCODE){throw 'Conflito previsto. Nenhuma alteracao aplicada. Resolva o conflito antes do envio.'}
if($Conferir){return}
& .\backup-avelar.ps1
Invoke-GitAvelar merge --no-edit --no-overwrite-ignore $ref
& .\instalar-windows.ps1
. .\ambiente-avelar.ps1
& $nodeAvelar --test 'work/orbita-vercel/test/*.test.mjs' 'work/agencia-piloto/check-praticas.cjs' 'work/agencia-piloto/check-mestre*.cjs'
if($LASTEXITCODE){throw 'Testes falharam. Envio cancelado.'}
if(Invoke-GitAvelar status --porcelain){throw 'Revise os arquivos alterados pela instalacao. Envio cancelado.'}
& .\.venv\Scripts\python.exe windows\conferir.py
if($LASTEXITCODE){throw 'Alertas de privacidade. Envio cancelado.'}
if(!(Invoke-GitAvelar ls-remote origin refs/heads/windows-port)){
 Write-Warning 'Primeiro push bloqueado. Confira .local\arquivos.txt e aprove expressamente o commit.'
 return
}
if((Invoke-GitAvelar config --local core.hooksPath) -ne 'windows/hooks'){throw 'Protecao de envio ausente.'}
Invoke-GitAvelar push origin refs/heads/windows-port:refs/heads/windows-port
