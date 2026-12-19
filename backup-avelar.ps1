$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if(Test-NetConnection -ComputerName 127.0.0.1 -Port 43817 -InformationLevel Quiet -WarningAction SilentlyContinue){throw 'Feche o painel antes do backup.'}
$dest=Join-Path $PSScriptRoot ('.local\backups\'+(Get-Date -Format yyyyMMdd-HHmmss-fff))
New-Item -ItemType Directory -Path $dest | Out-Null
foreach($dir in 'dados','config','entregas','projetos','referencias'){
 if(Test-Path ".local\$dir"){Copy-Item -LiteralPath ".local\$dir" -Destination $dest -Recurse}
}
Copy-Item config\marca.json $dest
git rev-parse HEAD | Set-Content "$dest\commit.txt"
Write-Host "Backup $dest"
