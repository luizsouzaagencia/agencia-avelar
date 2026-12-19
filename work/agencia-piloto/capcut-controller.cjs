'use strict';
// Um único utilitário de identidade estável. Não conceder acesso ao Node, terminal ou serviço web.
const {execFile}=require('node:child_process');
const run=require('node:util').promisify(execFile);
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {sha,mkdir,local,digest}=require('./capcut-assets.cjs');
const {bad}=require('./capcut-timeline.cjs');
const home=os.homedir(),app='com.lemon.lvoverseas',title='Órbita CapCut',bundle='br.orbita.capcut.controller';
const data=path.join(home,'Library','Application Support','Orbita');
const options={timeout:12000,maxBuffer:16384,env:{PATH:'/usr/bin:/bin',HOME:home}};
const source=path.join(__dirname,'capcut-desktop.swift');
const appPath=path.join(home,'Applications',title+'.app');
let building,exclusive;
const supported=dir=>process.platform==='darwin'&&path.resolve(dir)===data;
// A raiz de um conector de testes ou de outra instalação nunca habilita o
// controlador do titular. Nem a conta, nem o navegador escolhem essa pasta.
function webRoot(directory){
  if(!supported(path.dirname(directory))||directory!==path.join(data,'Web'))return null;
  try{return fs.realpathSync(directory)===directory&&fs.lstatSync(directory).isDirectory()?data:null}
  catch{return null}
}
async function binary(directory){
  if(!supported(directory))throw bad('Use o painel principal deste Mac.');
  const dir=mkdir(directory,'CAPCUT','Controlador');
  const apps=mkdir(home,'Applications');
  const hash=sha(fs.readFileSync(source));
  const record=path.join(dir,'versao.json');
  const bin=path.join(appPath,'Contents','MacOS','OrbitaCapCut');
  if(!fs.existsSync(appPath)){
    if(!building)building=(async()=>{
      const tmp=fs.mkdtempSync(path.join(apps,'Orbita-build-'));
      try{
        const target=path.join(tmp,title+'.app');
        fs.mkdirSync(path.join(target,'Contents','MacOS'),{recursive:true,mode:0o700});
        const executable=path.join(target,'Contents','MacOS','OrbitaCapCut');
        const plist={CFBundleName:title,CFBundleDisplayName:title,CFBundleExecutable:'OrbitaCapCut',CFBundleIdentifier:bundle,
          CFBundleVersion:'1',CFBundleShortVersionString:'1.0',CFBundlePackageType:'APPL',
          LSMinimumSystemVersion:'14.0',NSPrincipalClass:'NSApplication',LSUIElement:true,
          NSAccessibilityUsageDescription:'Montar somente a edição aprovada no projeto reservado do CapCut.',
          NSScreenCaptureUsageDescription:'Verificar localmente o nome e a timeline da janela do CapCut.'};
        const info=path.join(target,'Contents','Info.plist');
        fs.writeFileSync(info,JSON.stringify(plist));
        await run('/usr/bin/plutil',['-convert','xml1',info]);
        await run('/usr/bin/xcrun',['swiftc','-target',process.arch==='arm64'?'arm64-apple-macosx14.0':'x86_64-apple-macosx14.0','-O',source,'-o',executable],{cwd:tmp,timeout:90000});
        await run('/usr/bin/codesign',['--sign','-','--identifier',bundle,target]);
        const binaryHash=await digest(executable);
        if(fs.existsSync(appPath))throw bad('Confira a instalação existente do Órbita CapCut.');
        fs.renameSync(target,appPath);
        fs.writeFileSync(path.join(tmp,'versao.json'),JSON.stringify({hash,binaryHash}),{mode:0o600,flag:'wx'});
        fs.renameSync(path.join(tmp,'versao.json'),record);
      }finally{fs.rmSync(tmp,{recursive:true,force:true})}
    })().finally(()=>{building=undefined});
    await building;
  }
  const saved=JSON.parse(fs.readFileSync(local(dir,'versao.json'),'utf8'));
  if(saved.hash!==hash||!fs.lstatSync(appPath).isDirectory()||await digest(bin)!==saved.binaryHash)throw bad('Confira a versão do app Órbita CapCut antes de autorizar.');
  await run('/usr/bin/codesign',['--verify','--strict','-R','=identifier "'+bundle+'"',appPath],options);
  return {dir,appPath};
}
async function launch(directory,args,signal){
  const {dir,appPath:target}=await binary(directory);
  const runDir=fs.mkdtempSync(path.join(dir,'run-')),out=path.join(runDir,'result');
  try{
    fs.writeFileSync(out,'',{flag:'wx',mode:0o600});
    const live=path.join(runDir,'ativo');
    fs.writeFileSync(live,'',{flag:'wx',mode:0o600});
    await run('/usr/bin/open',['-n','-g','-W','--stdout',out,target,'--args',...args,live],{...options,signal,timeout:args[0]==='mount'?58000:['inspect','showDraft'].includes(args[0])?32000:14000});
    const result=JSON.parse(fs.readFileSync(local(runDir,'result'),'utf8'));
    if(args[0]==='showDraft'&&process.env.ORBITA_CAPCUT_DEBUG==='1'&&fs.existsSync(path.join(runDir,'estado'))){
      console.error(fs.readFileSync(local(runDir,'estado'),'utf8'));
    }
    if(result.error)throw bad(result.error);
    return result;
  }finally{fs.rmSync(runDir,{recursive:true,force:true})}
}
async function probe(directory,{existingOnly=false}={}){
  if(process.platform==='win32')return require('./windows-video.cjs').probe();
  if(!supported(directory))return {installed:process.platform==='darwin'&&fs.existsSync('/Applications/CapCut.app'),controller:false};
  if(existingOnly&&!fs.existsSync(appPath))return {installed:fs.existsSync('/Applications/CapCut.app'),
    controller:false,issue:'Abra Projetos CapCut uma vez no aplicativo local para preparar o Órbita CapCut.'};
  try{
    const info=await launch(directory,['probe']);
    return {...info,controller:info.controller===true&&info.accessibility===true&&info.capture===true&&info.version==='10.0.0'};
  }catch(e){
    return {installed:fs.existsSync('/Applications/CapCut.app'),controller:false,issue:e.status?e.message:'Confira o app Órbita CapCut e as ferramentas de compilação neste Mac.'};
  }
}
async function open(folder){
  if(process.platform==='win32')return require('./windows-video.cjs').open(folder);
  try{await run('/usr/bin/open',folder?[folder]:['-b',app],options)}
  catch{throw bad('Não foi possível abrir o destino neste Mac.')}
}
// A cópia é local e explícita. O texto do chat nunca compõe o programa
// nem o caminho. O app de destino e os contatos são escolhidos pelo titular.
async function copyVideo({directory,file,hash,verify,signal}){
  if(!supported(directory)||path.basename(file)!=='edicao.mp4'||await digest(file)!==hash)
    throw bad('Confira a versão do vídeo no painel local.');
  verify();signal.throwIfAborted();
  try{
    await run('/usr/bin/osascript',['-l','JavaScript','-e',
      'ObjC.import("AppKit"); function run(args){var p=$.NSPasteboard.generalPasteboard;var u=$.NSURL.fileURLWithPath(args[0]);p.clearContents;if(!p.writeObjects($.NSArray.arrayWithObject(u)))throw Error("clipboard")}',
      '--',file],{...options,signal,timeout:5000});
  }catch{throw bad('O Mac não conseguiu copiar o vídeo. Baixe o MP4 e anexe no WhatsApp.')}
}
async function mount({directory,dir,prepared,project,signal,verify,before,existingOnly=false}){
  if(exclusive)throw bad('Já há uma montagem em andamento no CapCut.');
  exclusive=true;
  try{
    const state=await probe(directory,{existingOnly});
    if(!state.controller||!state.running)throw bad('Abra o CapCut e confira a versão e as permissões do Órbita CapCut.');
    if(!/^Orbita-[0-9A-F]{8}$/.test(project)||path.dirname(prepared.directory)!==dir||
        !path.basename(prepared.directory).startsWith(project+'-'))throw bad('Confira o projeto reservado.');
    const args=[project,prepared.directory],hashes=[];
    for(const {file} of prepared.tracks){
      if(local(prepared.directory,path.basename(file))!==file)throw bad('Faixa fora do projeto.');
      hashes.push(path.basename(file)+'='+await digest(file));
    }
    signal.throwIfAborted();verify();
    const pre=await launch(directory,['inspect',...args,...hashes],signal);
    if(pre.empty!==true)throw bad('Abra o projeto reservado vazio no CapCut.');
    signal.throwIfAborted();verify();before();
    const result=await launch(directory,['mount',...args,...hashes],signal);
    verify();signal.throwIfAborted();
    if(!result.delivered)throw bad('Confira as faixas no projeto reservado. A montagem não foi confirmada.');
    return result;
  }catch(e){if(e.status)throw e;throw bad('O controle foi interrompido. Confira a janela e o material antes de repetir.')}
  finally{exclusive=false}
}
async function showDraft(directory,name,signal,verify){
  if(!supported(directory)||!/^Orbita-[A-F0-9]{8}$/.test(name))throw bad('Confira a edição no CapCut.');
  if(exclusive)throw bad('Já há uma montagem em andamento no CapCut.');
  signal.throwIfAborted();verify();
  const ac=new AbortController(),active=AbortSignal.any([signal,ac.signal]);
  const timer=setInterval(()=>{try{verify()}catch(e){ac.abort(e)}},150);
  const lock=path.join(home,'Movies/CapCut/User Data/Projects/com.lveditor.draft',name,'.locked');
  exclusive=true;
  try{
    await run('/usr/bin/open',['-g','-a','/Applications/CapCut.app'],{...options,signal:active});
    active.throwIfAborted();verify();
    // Só o controlador de identidade verificada estabiliza o foco e opera a janela.
    // Nunca recomeçar o comando inteiro em meio à transição para o editor.
    const result=await launch(directory,['showDraft',name],active);
    active.throwIfAborted();verify();
    return result.opened===name && fs.existsSync(lock);
  }catch(e){
    active.throwIfAborted();verify();
    if(e.status)throw e;
    throw bad('O CapCut não confirmou a abertura da timeline dentro do prazo.');
  }finally{clearInterval(timer);exclusive=false}
}
module.exports={showDraft,probe,open,mount,copyVideo,webRoot};
