'use strict';
const path=require('node:path'),fs=require('node:fs');
const win=process.platform==='win32';
const data=process.env.ORBITA_DATA_DIR||path.resolve(__dirname,'../../.local/dados');
const keys=win?['USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP','SystemRoot','WINDIR','PATHEXT','ComSpec','ProgramData','USERNAME']:[];
function cli(mac){
 if(!win)return fs.existsSync(mac)?mac:'codex';
 const exe=process.env.AVELAR_CODEX;
 return exe&&path.isAbsolute(exe)&&/\.exe$/i.test(exe)?exe:'codex.exe';
}
// Only base64-encoded bytes on stdin/stdout. Never pass secrets via argv.
function protect(value,read=false){
 if(!win)return value;
 if(read&&!value.startsWith('DPAPI:'))throw Error('Formato privado inválido');
 const input=read?value.slice(6):Buffer.from(value).toString('base64');
 const command="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $data=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $out=[Security.Cryptography.ProtectedData]::"+(read?'Unprotect':'Protect')+"($data,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($out))";
 const result=require('node:child_process').spawnSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',command],{input,encoding:'ascii',windowsHide:true,timeout:10000});
 if(result.status!==0||!result.stdout)throw Error('Falha de proteção local');
 return read?Buffer.from(result.stdout,'base64').toString('utf8'):'DPAPI:'+result.stdout;
}
module.exports={win,data,keys,cli,protect};
