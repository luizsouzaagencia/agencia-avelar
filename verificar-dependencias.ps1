. "$PSScriptRoot\ambiente-avelar.ps1"
Push-Location $PSScriptRoot
try{
 & $nodeAvelar -e "if(process.versions.node.split('.')[0]!='24')process.exit(1);require('node:sqlite');require('playwright');require('sharp');require('./work/agencia-piloto/mestre.cjs');console.log(process.version)"
 if($LASTEXITCODE){throw 'Falha nos modulos Node'}
 & .\.venv\Scripts\python.exe -c "import PIL; print(PIL.__version__)"
 if($LASTEXITCODE){throw 'Falha no Pillow'}
 foreach($cmd in 'git','ffmpeg','ffprobe'){Get-Command $cmd -ErrorAction Stop | Select-Object Name,Source}
 if(!$env:AVELAR_CODEX){throw 'Codex ausente'}
 & $env:AVELAR_CODEX login status
 if($LASTEXITCODE){Write-Warning 'Entre no Codex pelo comando codex login'}
 if(!$chromeAvelar -or !(Test-Path work\agencia-piloto\index.html)){throw 'Navegador ou painel ausente'}
}finally{Pop-Location}
