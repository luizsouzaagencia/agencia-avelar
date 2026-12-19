[CmdletBinding()]
param([switch]$Resumo)
. "$PSScriptRoot\ambiente-avelar.ps1"
$checks = [ordered]@{}
$checks.NodeSQLite = (Test-Path $nodeAvelar) -and ((& $nodeAvelar -p "!!require('node:sqlite').DatabaseSync && process.versions.node.startsWith('24.')") -eq 'true')
$checks.PythonPillow = (Test-Path "$PSScriptRoot\.venv\Scripts\python.exe") -and ((& "$PSScriptRoot\.venv\Scripts\python.exe" -c 'import PIL.Image;print(1)') -eq '1')
$checks.Painel = (Test-Path "$PSScriptRoot\work\agencia-piloto\index.html")
$checks.Navegador = [bool]$chromeAvelar
$checks.Atalho = Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) "$marca.lnk")
$checks.Codex = [bool]$env:AVELAR_CODEX -and (Test-Path -LiteralPath $env:AVELAR_CODEX)
$checks.Porta = 'Livre'
$tcp = New-Object Net.Sockets.TcpClient
try {
    $tcp.Connect('127.0.0.1',43817)
    $checks.Porta = 'Ocupada'
    $req = [Net.WebRequest]::Create('http://127.0.0.1:43817/api/status')
    $req.Proxy=$null
    $req.AllowAutoRedirect=$false
    $req.Timeout=3500
    $response = $req.GetResponse()
    try {
        $reader=New-Object IO.StreamReader($response.GetResponseStream())
        $data=$reader.ReadToEnd() | ConvertFrom-Json
        if ($data.service -eq 'orbita-local' -and $data.device) { $checks.Porta='Painel ativo' }
    } finally { $response.Dispose() }
} catch [Net.Sockets.SocketException] {
    if ($_.Exception.SocketErrorCode -ne 'ConnectionRefused') { $checks.Porta='Indeterminada' }
} catch { $checks.Porta='Ocupada ou inacessível' }
finally { $tcp.Dispose() }
if ($Resumo) { return [PSCustomObject]$checks }
Write-Output "$marca | Diagnóstico"
[PSCustomObject]$checks | Format-List
if ($checks.Codex) { & $env:AVELAR_CODEX login status }
