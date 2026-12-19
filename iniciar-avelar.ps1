param([switch]$SegundoPlano,[switch]$Navegador,[switch]$Encerrar,[switch]$Console)
try {
    . "$PSScriptRoot\ambiente-avelar.ps1"
    $mutex = New-Object Threading.Mutex($false,'Local\AgenciaAvelarDesktop43817')
    try { $own = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $own = $true }
    $action = if ($Encerrar) {'stop'} elseif ($Navegador) {'browser'} elseif ($SegundoPlano) {'background'} else {'open'}
    if (!$own) {
        if ($action -eq 'open') {
            $existing = Get-Process -Name chrome,msedge -ErrorAction SilentlyContinue |
                Where-Object { $_.MainWindowHandle -and $_.MainWindowTitle.Contains($marca) } |
                Select-Object -First 1
            if ($existing -and (New-Object -ComObject WScript.Shell).AppActivate($existing.Id)) { return }
        }
        if ($action -ne 'background') {
            [IO.File]::WriteAllText("$PSScriptRoot\.local\$action.request",'')
        }
        if ($Encerrar) { try { $own=$mutex.WaitOne(12000) } catch [Threading.AbandonedMutexException] { $own=$true } }; if ($Encerrar -and !$own) { throw 'O serviço ainda está encerrando.' }
        return
    }
    if ($Encerrar) { return }
    if (!$chromeAvelar) { throw 'Instale o Chrome ou o Microsoft Edge.' }
    if (!(Test-Path $nodeAvelar) -or !(Test-Path "$PSScriptRoot\work\agencia-piloto\index.html")) { throw 'Execute INSTALAR-AVELAR.bat para preparar o ambiente e o painel.' }
    $env:AVELAR_BROWSER = $chromeAvelar
    $env:AVELAR_PROFILE = $perfilAvelar
    & $nodeAvelar "$PSScriptRoot\desktop-avelar.cjs" $action
    if ($LASTEXITCODE) { throw 'Falha na abertura. Confira a porta 43817 e execute diagnosticar-avelar.ps1. Consulte .local\logs\desktop.log.' }
} catch {
    if ($Console) { throw }
    Add-Type -AssemblyName System.Windows.Forms
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,[string]$marca)
    exit 1
} finally {
    if ($mutex) { if ($own) { $mutex.ReleaseMutex() }; $mutex.Dispose() }
}
