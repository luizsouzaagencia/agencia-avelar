'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawn}=require('node:child_process')
const root=process.env.SystemRoot,local=process.env.LOCALAPPDATA
const system=file=>path.join(root,'System32',file)
const pf=process.env.ProgramFiles,x86=process.env['ProgramFiles(x86)']||pf
const chrome=[pf,local,x86].map(dir=>path.join(dir,'Google/Chrome/Application/chrome.exe')).find(f=>fs.existsSync(f))
const edge=[x86,pf].map(dir=>path.join(dir,'Microsoft/Edge/Application/msedge.exe')).find(f=>fs.existsSync(f))
const explorer=path.join(root,'explorer.exe')
const apps=new Map([['com.apple.finder',explorer],['com.apple.Notes',system('notepad.exe')],['com.apple.TextEdit',system('notepad.exe')],['com.apple.calculator',system('calc.exe')],['com.google.Chrome',chrome],['com.microsoft.edgemac',edge],['com.lemon.lvoverseas',path.join(local,'CapCut/Apps/CapCut.exe')]])
async function execute(a,argv,deny){
 if(a.type==='system'){
   switch(a.info){
    case 'version':return os.version()+' '+os.release()
    case 'model':return os.cpus()[0].model
    case 'date':return new Date().toLocaleString('pt-BR')
    case 'uptime':return Math.floor(os.uptime()/60)+' min'
    case 'memory':return Math.round(os.totalmem()/2**30)+' GiB'
    case 'disk':{const s=fs.statfsSync(root);return Math.floor(s.bavail*s.bsize/2**30)+' GiB disponíveis'}
    case 'battery':{
     const result=await require('node:util').promisify(require('node:child_process').execFile)(system('WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command','(Get-CimInstance Win32_Battery).EstimatedChargeRemaining'],{timeout:10000,windowsHide:true})
     if(/^\d{1,3}$/.test(result.stdout.trim()))return result.stdout.trim()+'%'
    }
   }
   return deny('Leitura indisponível neste dispositivo.')
 }
 let file,args=[]
 if(a.type==='app')file=apps.get(argv[1])
 if(a.type==='web')file=chrome||edge
 if(a.type==='reveal'){file=explorer;args=['/select,',argv.at(-1)]}
 if(a.type==='openFile'){
   const target=argv.at(-1)
   if(/\.(txt|md|csv)$/i.test(target)){file=system('notepad.exe');args=[target]}
   else if(/\.(jpeg|jpg|png|webp|pdf|mp4|m4a|mp3|wav)$/i.test(target)){file=chrome||edge;args=[require('node:url').pathToFileURL(target).href]}
 }
 if(!file||!fs.existsSync(file))return deny('Esta ação não tem um aplicativo compatível configurado no Windows.')
 if(file===chrome||file===edge)args=['--user-data-dir='+path.join(local,'Agencia Avelar Navegacao'),'--no-first-run','--no-default-browser-check',...(a.type==='web'?[argv.at(-1)]:args)]
 await new Promise((resolve,reject)=>{
  const child=spawn(file,args,{shell:false,stdio:'ignore',detached:true})
  child.once('error',reject);child.once('spawn',()=>{child.unref();resolve()})
 })
 return 'O Windows recebeu a solicitação de abertura.'
}
module.exports={execute}
