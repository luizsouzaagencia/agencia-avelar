$ErrorActionPreference = 'Stop'
$marca = (Get-Content -Raw -Encoding UTF8 -LiteralPath "$PSScriptRoot\config\marca.json" | ConvertFrom-Json).nome
$nodeAvelar = "$PSScriptRoot\.runtime\node_modules\node-win-x64\bin\node.exe"
$perfilAvelar = "$env:LOCALAPPDATA\Agencia Avelar Desktop"
$env:ORBITA_DATA_DIR = "$PSScriptRoot\.local\dados"
$env:ORBITA_PORT = '43817'
$env:PATH = "$(Split-Path $nodeAvelar);$PSScriptRoot\.venv\Scripts;$PSScriptRoot\.runtime\node_modules\.bin;$env:PATH"
$chromeAvelar = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    "$([Environment]::GetEnvironmentVariable('ProgramFiles(x86)'))\Google\Chrome\Application\chrome.exe"
    "$([Environment]::GetEnvironmentVariable('ProgramFiles(x86)'))\Microsoft\Edge\Application\msedge.exe"
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$env:AVELAR_CODEX) {
    $env:AVELAR_CODEX = (Get-Command codex.exe -ErrorAction SilentlyContinue).Source
    if (!$env:AVELAR_CODEX -and (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue)) {
        $codexDir = (Get-AppxPackage OpenAI.Codex | Select-Object -First 1).InstallLocation
        if ($codexDir -and (Test-Path "$codexDir\app\resources\codex.exe")) {
            $env:AVELAR_CODEX = "$codexDir\app\resources\codex.exe"
        }
    }
}
if ($env:AVELAR_CODEX) { $env:PATH = "$(Split-Path $env:AVELAR_CODEX);$env:PATH" }
$env:NODE_PATH = "$PSScriptRoot\.runtime\node_modules"

$env:ORBITA_PLAYWRIGHT_PATH = "$PSScriptRoot\.runtime\node_modules\playwright"
if ($chromeAvelar) { $env:ORBITA_CHROMIUM_PATH = $chromeAvelar }
