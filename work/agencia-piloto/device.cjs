'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash,randomBytes}=require('node:crypto');
const directory=process.platform==='win32'?require('./windows-local.cjs').data:process.env.ORBITA_DATA_DIR||path.join(os.homedir(),'Library','Application Support','Orbita');
const deviceFile=token=>path.join(directory,'.mac-'+createHash('sha256').update(token).digest('hex'));
function ticket(){
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  const token=randomBytes(32).toString('base64url');
  for (const f of fs.readdirSync(directory)) if(/^\.mac-[a-f0-9]{64}$/.test(f)){
    try {const loc=path.join(directory,f);if(fs.lstatSync(loc).mtimeMs<Date.now()-90000)fs.unlinkSync(loc)}catch{}
  }
  fs.writeFileSync(deviceFile(token),'',{flag:'wx',mode:0o600});
  return token;
}
function consume(token){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
  try {const f=deviceFile(token),info=fs.lstatSync(f);fs.unlinkSync(f);return info.isFile() && Date.now()-info.mtimeMs<90000}catch{return false}
}
module.exports={ticket,consume,directory};
if(require.main===module){
  const url='http://127.0.0.1:43817/#local='+ticket();
  require('node:child_process').execFile('/usr/bin/open',[url],err=>{if(err){console.error('Abra o Órbita em uma sessão gráfica deste Mac.');process.exitCode=1}});
}
