param([switch]$IniciarComWindows,[switch]$RemoverInicializacao,[switch]$Desinstalar)
. "$PSScriptRoot\ambiente-avelar.ps1"
if (!$Desinstalar) {
    New-Item -ItemType Directory -Force -Path "$PSScriptRoot\.local" | Out-Null
    & "$PSScriptRoot\.venv\Scripts\python.exe" "$PSScriptRoot\icone-avelar.py"
    if ($LASTEXITCODE) { throw 'Falha ao preparar ícone.' }
}
$wsh = New-Object -ComObject WScript.Shell
foreach ($location in 'Desktop','Startup') {
    if ($location -eq 'Startup' -and !($IniciarComWindows -or $RemoverInicializacao -or $Desinstalar)) { continue }
    $link = Join-Path ([Environment]::GetFolderPath($location)) "$marca.lnk"
    $item = $wsh.CreateShortcut($link)
    $arguments = "-NoProfile -WindowStyle Hidden -File `"$PSScriptRoot\iniciar-avelar.ps1`""
    if ((Test-Path -LiteralPath $link) -and $item.Arguments -ne $arguments) { throw "Atalho diferente já existe em $link" }
    if ($Desinstalar -or ($location -eq 'Startup' -and $RemoverInicializacao)) {
        if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
        continue
    }
    $item.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $item.Arguments = $arguments
    $item.WorkingDirectory = $PSScriptRoot
    $item.Description = $marca
    $item.IconLocation = "$PSScriptRoot\.local\avelar.ico,0"
    $item.WindowStyle = 7
    $item.Save()
    Write-Output $link
}
