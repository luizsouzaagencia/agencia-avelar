param([Parameter(Mandatory=$true)][ValidatePattern('^\d{8}-\d{6}-\d{3}$')][string]$Copia)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$base=Join-Path $PSScriptRoot '.local\backups'
$source=Join-Path $base $Copia
if(!(Test-Path -LiteralPath "$source\dados\accounts.sqlite3")){throw 'Copia sem banco de contas.'}
if((Get-Item -LiteralPath $source).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Link de backup recusado.'}
if(Get-ChildItem -LiteralPath $source -Recurse -Force -Attributes ReparsePoint){throw 'Links nao permitidos.'}
& .\backup-avelar.ps1
$guardar=Join-Path $base ('antes-da-restauracao-'+(Get-Date -Format yyyyMMdd-HHmmss-fff))
New-Item -ItemType Directory -Path $guardar | Out-Null
foreach($d in 'dados','config','projetos','entregas','referencias'){
 $atual=Join-Path "$PSScriptRoot\.local" $d
 $origem=Join-Path $source $d
 if(!(Test-Path -LiteralPath $origem -PathType Container)){continue}
 if(Test-Path -LiteralPath $atual){
  if((Get-Item -LiteralPath $atual).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Link recusado.'}
  Move-Item -LiteralPath $atual -Destination $guardar
 }
 Copy-Item -LiteralPath $origem -Destination $atual -Recurse
}
Write-Host "Dados anteriores em $guardar. Marca e perfil do navegador preservados."
