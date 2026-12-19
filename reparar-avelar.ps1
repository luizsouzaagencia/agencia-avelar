$ErrorActionPreference = 'Stop'
$estado = & "$PSScriptRoot\diagnosticar-avelar.ps1" -Resumo
if ($estado.Porta -ne 'Livre') {
    throw "Porta 43817 — $($estado.Porta). Feche o painel antes de reparar. Outros aplicativos não serão interrompidos."
}
if (!$estado.NodeSQLite -or !$estado.PythonPillow -or !$estado.Painel -or !$estado.Codex -or !$estado.Navegador) {
    & "$PSScriptRoot\instalar-windows.ps1"
} else {
    & "$PSScriptRoot\preparar-windows.ps1"
}
& "$PSScriptRoot\diagnosticar-avelar.ps1"
