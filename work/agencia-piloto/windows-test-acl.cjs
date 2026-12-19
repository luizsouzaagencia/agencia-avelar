'use strict';
const path=require('node:path');
module.exports=function checkAcl(name){
  const script="$ErrorActionPreference='Stop'; $p=$env:AVELAR_CHECK_FILE; $acl=if([IO.Directory]::Exists($p)){[IO.Directory]::GetAccessControl($p)}else{[IO.File]::GetAccessControl($p)}; $me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; if($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $me){exit 1}; foreach($ace in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){if($ace.AccessControlType -eq 'Allow' -and $ace.IdentityReference.Value -in 'S-1-1-0','S-1-5-11','S-1-5-32-545'){exit 2}}";
  require('node:child_process').execFileSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,env:{...process.env,AVELAR_CHECK_FILE:name}});
};
