$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
function Install-AvelarTool($command,$id){
 if(Get-Command $command -ErrorAction SilentlyContinue){return}
 & winget.exe install --exact --id $id --source winget --silent --disable-interactivity
 if($LASTEXITCODE){throw "Falha ao instalar $id"}
 $env:Path=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')+';'+$env:Path
}
. .\windows\git.ps1
Install-AvelarTool git.exe Git.Git
Install-AvelarTool python.exe Python.Python.3.14
Install-AvelarTool npm.cmd OpenJS.NodeJS.LTS
Install-AvelarTool ffmpeg.exe Gyan.FFmpeg
. "$PSScriptRoot\ambiente-avelar.ps1"
if(!$chromeAvelar){Install-AvelarTool chrome.exe Google.Chrome}
if(!$env:AVELAR_CODEX){Install-AvelarTool codex.exe OpenAI.Codex}
foreach($d in '.local\dados','.local\logs','.local\backups','.local\entregas','.local\projetos','.local\referencias','.local\config','.runtime','outputs'){
 New-Item -ItemType Directory -Force -Path $d | Out-Null
}
function Invoke-AvelarCheck($program,[string[]]$paramsList){
 & $program @paramsList
 if($LASTEXITCODE){throw "Erro ao executar $program ($LASTEXITCODE)"}
}
if(!(Test-Path .venv\Scripts\python.exe)){Invoke-AvelarCheck python.exe @('-m','venv','.venv')}
Invoke-AvelarCheck .\.venv\Scripts\python.exe @('-m','pip','install','-r','requirements.txt')
if(!(Test-Path $nodeAvelar) -or !(Test-Path .runtime\package-lock.json) -or (Get-FileHash windows\package-lock.json).Hash -ne (Get-FileHash .runtime\package-lock.json).Hash){
 Copy-Item windows\package*.json .runtime -Force
 Invoke-AvelarCheck npm.cmd @('ci','--prefix','.runtime','--ignore-scripts','--no-audit','--no-fund')
}
Invoke-AvelarCheck $nodeAvelar @('.runtime/node_modules/pnpm/bin/pnpm.cjs','--dir','work/orbita-vercel','install','--frozen-lockfile','--ignore-scripts')
Invoke-AvelarCheck $nodeAvelar @('.runtime/node_modules/playwright/cli.js','install','chromium')
function Get-AvelarAsset($url,$file,$sha){
 if((Test-Path $file) -and (Get-FileHash $file).Hash -eq $sha){return}
 Invoke-AvelarCheck curl.exe @('-fsSL','--retry','2',$url,'-o',"$file.part")
 if((Get-FileHash "$file.part").Hash -ne $sha){throw "Arquivo divergente $file"}
 Move-Item -LiteralPath "$file.part" -Destination $file -Force
}
Get-AvelarAsset 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip' '.runtime\whisper.zip' 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b'
if(!(Test-Path .runtime\whisper\Release\whisper-cli.exe)){Expand-Archive .runtime\whisper.zip .runtime\whisper -Force}
Get-AvelarAsset 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin' '.runtime\ggml-base.bin' '60ED5BC3DD14EEA856493D334349B405782DDCAF0028D4B5DF4088345FBA2EFE'
