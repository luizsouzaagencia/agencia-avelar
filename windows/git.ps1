$gitAvelar=Get-Command git.exe -ErrorAction SilentlyContinue
if(!$gitAvelar -and (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue)){
 $runtime=(Get-AppxPackage OpenAI.CodexPrimaryRuntime | Select-Object -First 1).InstallLocation
 if($runtime -and (Test-Path "$runtime\dependencies\native\git\cmd\git.exe")){$env:Path="$runtime\dependencies\native\git\cmd;$env:Path"}
}
if(Test-Path "$env:ProgramFiles\GitHub CLI\gh.exe"){$env:Path="$env:ProgramFiles\GitHub CLI;$env:Path"}
