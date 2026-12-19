'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {fork,spawn} = require('node:child_process');
const {setTimeout: wait} = require('node:timers/promises');
const local = path.join(__dirname,'.local');
const app = path.join(__dirname,'work','agencia-piloto');
const origin = 'http://127.0.0.1:43817';
const {ticket} = require('./work/agencia-piloto/device.cjs');
const mode = process.argv[2];
fs.mkdirSync(path.join(local,'logs'),{recursive:true});
function log(event) {
  fs.appendFileSync(path.join(local,'logs','desktop.log'),new Date().toISOString()+' '+event+'\n');
}
let server, windowProcess;
function ended(proc) {
  if (!proc?.pid || proc.exitCode!==null || proc.signalCode!==null) return true;
  try { process.kill(proc.pid,0); return false; }
  catch(err) { return err.code==='ESRCH'; }
}
async function start() {
  server = fork(path.join(app,'local-server.cjs'),[],{cwd:app,silent:true,windowsHide:true});
  let listening=false;
  server.on('error',err=>log('Node '+err.code));
  server.stderr.on('data',data=>{
    const code = String(data).match(/EADDRINUSE|ENOENT|EACCES|ERR_[A-Z_]+|MODULE_NOT_FOUND|SQLITE_[A-Z_]+/);
    if (code) log(code[0]);
  });
  server.stdout.on('data',data=>{if(String(data).includes(origin)) listening=true});
  for (let i=0;i<100 && !ended(server);i++) {
    await wait(150);
    if (!listening) continue;
    const res = await fetch(origin+'/api/status',{redirect:'error',signal:AbortSignal.timeout(4000)});
    const status = await res.json();
    if (status.service!=='orbita-local'||status.device!==true) throw Error('Resposta local inválida');
    log('Serviço ativo');
    return;
  }
  throw Error('Servidor não iniciou');
}
function open(browser) {
  const url = origin+'/#local='+ticket();
  const child = spawn(process.env.AVELAR_BROWSER,[
    '--user-data-dir='+process.env.AVELAR_PROFILE,'--no-first-run','--no-default-browser-check',
    '--disable-background-mode',browser?url:'--app='+url
  ],{stdio:'ignore',detached:true});
  child.on('error',err=>{log('Navegador '+err.code);process.exitCode=1});
  child.unref();
  if (!windowProcess || ended(windowProcess)) windowProcess=child;
  log(browser?'Navegador':'Janela');
}
function requested(name) {
  try { fs.unlinkSync(path.join(local,name+'.request'));return true; }
  catch (err) { if(err.code!=='ENOENT')throw err;return false; }
}
async function run() {
  for (const action of ['stop','browser','open']) requested(action);
  await start();
  if (mode!=='background') open(mode==='browser');
  let retries=0;
  for(;;) {
    await wait(700);
    if (requested('stop')) break;
    if (mode!=='background' && ended(windowProcess)) break;
    if (ended(server)) {
      if (++retries>3) throw Error('Falhas repetidas');
      log('Recuperando serviço');
      await wait(1000*retries);
      await start();
    }
    if (requested('open')) open(false);
    if (requested('browser')) open(true);
  }
}
run().catch(err=>{log('Falha '+(err.code||err.name));process.exitCode=1}).finally(async()=>{
  if (server && !ended(server)) {
    if (server.connected) server.send('shutdown',()=>{});
    for(let i=0;i<50&&!ended(server);i++) await wait(100);
    if (!ended(server)) { log('Tempo de encerramento esgotado');server.kill(); }
  }
  log('Encerrado');
});
