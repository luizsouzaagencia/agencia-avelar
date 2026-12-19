#!/bin/zsh -f
# Personal LaunchAgent for the Web companion only. No changes to the Mac workspace.
set -eu
umask 077
cd -- "${0:A:h}"
fail() { print -u2 -r -- "$1"; exit 1; }
[[ $EUID != 0 && $EUID == $UID && "$HOME" == /* ]] || fail 'Entre na sua conta normal do Mac para configurar o Órbita Web.'
action=${1:---install}
[[ $action == --install || $action == --ensure || $action == --remove ]] || fail 'Abra o iniciador do Órbita Web sem argumentos.'
zmodload zsh/system
zsystem flock -t 25 -f startup_fd './Ativar Orbita Web.command' || fail 'Outra configuração do Órbita Web está em andamento.'

# Ignore inherited NODE_OPTIONS, API credentials and integration settings.
clean=(/usr/bin/env -i "HOME=$HOME" "USER=$USERNAME" "LANG=${LANG:-pt_BR.UTF-8}" "TMPDIR=${TMPDIR:-/tmp}"
  'PATH=/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin')
if [[ ${CODEX_HOME:-} == /* ]]; then clean+=("CODEX_HOME=$CODEX_HOME"); fi
node_bin=''
for candidate in /Applications/{ChatGPT,Codex}.app/Contents/Resources/node \
  "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" \
  /opt/homebrew/opt/node@24/bin/node /usr/local/opt/node@24/bin/node \
  /opt/homebrew/bin/node /usr/local/bin/node "$(whence -p node || true)"; do
  [[ "$candidate" == /* && -f "$candidate" && -x "$candidate" ]] || continue
  if "${clean[@]}" "$candidate" -e '
    const major=Number(process.versions.node.split(".")[0]);
    if (process.argv[1]==="--remove" && major>=20) process.exit(0);
    if (major!==24) process.exit(1);
    require("node:sqlite");
  ' -- "$action" >/dev/null 2>&1; then
    node_bin="$candidate"
    break
  fi
done
[[ -n "$node_bin" ]] || fail 'O Órbita Web precisa do Node.js 24. Atualize o Codex ou instale essa versão no Mac.'

"${clean[@]}" "$node_bin" - "$action" "$node_bin" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const [action, bin] = process.argv.slice(2);
const uid = process.getuid(), domain = 'gui/'+uid;
const label = 'br.com.orbita.estudio.web';
const base = path.join(process.env.HOME, 'Library', 'Application Support', 'Orbita');
const agents = path.join(process.env.HOME, 'Library', 'LaunchAgents');
const service = path.join(base, 'ServicoWeb');
const plist = path.join(agents, label+'.plist');
const marker = '.orbita-launchagent';
const files = [
  'codex-web.cjs','ditado.cjs','voz-dialogo.cjs','voz-dialogo','voz-pt','codex-bridge.cjs','mesa.cjs','mestre.cjs','insights18.cjs','quality18.cjs','preview-source.cjs','revisao-visual.cjs','ugc-personagem.js','paginas.cjs','galeria-editorial.cjs','remodelador.cjs','remodelador-estudo.cjs','remodelador-criativos.cjs','remodelador-video.cjs','remodelador-pagina.cjs','agent-flow.cjs','quality.cjs',
  'pro-max.cjs','pro-max-catalogo.json','pro-max-LICENSE.txt','aiox.cjs','aiox-roles.json','aiox-LICENSE.txt','vortex.cjs','vortex-LICENSE.txt','hyperframes.cjs','motion-art.cjs','motion-sound.cjs','capcut-campaign.cjs','capcut-campaign-plan.cjs','capcut-collection.cjs','capcut-campaign-discovery.cjs','capcut-campaign-media.cjs','capcut-campaign-sound.cjs','capcut-direction.cjs','capcut-assets.cjs','capcut-controller.cjs','capcut-tracks.cjs','capcut-draft.cjs','capcut-schema.json','capcut-media-io.cjs','capcut-media-text.cjs','capcut-media.cjs','capcut-memory.cjs','capcut-planner.cjs','capcut-quality.cjs','capcut-route.cjs','capcut-timeline.cjs','capcut-transcribe.cjs','capcut-transfer.cjs','capcut.cjs','capcut-desktop.swift','hyperframes-LICENSE.txt',
  'copy-squad.cjs','squad-source.json','voz.cjs','voz-estudio.cjs',
  'quiz.cjs','quiz-master.cjs','vsl.cjs','funil.cjs','minerador.cjs','ofertas.cjs','nichos.cjs','nichos.json',
  'adradar.cjs','mining-sources.cjs','meta-browser.cjs','creative-download.cjs','mining-query.js','mining-run.cjs',
  'LICENCA-MINERADOR.txt','loja.cjs','shopify-auth.cjs','shopify-sync.cjs','cerebro.cjs',
  'meta.cjs','meta-discovery.cjs','agenda.cjs','renovacao.cjs','conexoes.cjs','otimizador.cjs',
  'mac-local.cjs','mac-apps.cjs','mac-files.cjs','mac-plan.cjs'
];
const stat = file => fs.lstatSync(file,{throwIfNoEntry:false});
const fail = message => { throw Object.assign(new Error(message),{userMessage:message}); };
const run = (cmd,args,input) => execFileSync(cmd,args,{input,encoding:'utf8',stdio:['pipe','pipe','ignore'],timeout:15000});
const ctl = (...args) => run('/bin/launchctl',args);
function loaded() {
  let info;
  try {info=ctl('print',domain+'/'+label);} catch {return false;}
  if (!info.split('\n').some(line=>line.trim()==='path = '+plist)) fail('O serviço com esse nome pertence a outra pasta. Nada foi alterado.');
  return true;
}
function healthy() {
  try {
    const output=run('/usr/bin/curl',['-q','--silent','--fail','--noproxy','*','--max-time','1','http://127.0.0.1:43818/health']);
    return JSON.parse(output).service==='orbita-codex-web';
  } catch {return false;}
}
function occupied() {
  try {run('/usr/bin/nc',['-z','-w','1','127.0.0.1','43818']); return true;} catch {return false;}
}
function until(check) {
  const end=Date.now()+12000;
  do {
    if(check()) return true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,250);
  } while (Date.now()<end);
  return false;
}
function start() {
  if(!loaded()) ctl('bootstrap',domain,plist);
  else if(!healthy()) ctl('kickstart',domain+'/'+label);
  if(!until(()=>healthy() && loaded())) fail('O serviço não respondeu. Confira os itens em segundo plano nos Ajustes do Sistema.');
}
function stop() {
  if(!loaded()) return;
  ctl('bootout',domain,plist);
  if(!until(()=>!loaded() && !occupied())) fail('A conexão não foi encerrada. Tente novamente após concluir as tarefas.');
}
function checkDir(dir) {
  const s=stat(dir);
  if(s && (!s.isDirectory() || s.uid!==uid || (s.mode & 0o022))) fail('A instalação precisa de uma pasta privada do usuário. Confira as permissões do Órbita Web.');
}
function installed() {
  checkDir(base); checkDir(agents); checkDir(service);
  const file=stat(plist);
  if(!file && !stat(service) && !loaded()) return false;
  const mark=path.join(service,marker);
  if(!file?.isFile() || file.uid!==uid || (file.mode & 0o022) || !stat(mark)?.isFile() ||
      fs.readFileSync(mark,'utf8')!==label+'\n') fail('Não reconheci a instalação do Órbita Web. Os arquivos foram preservados.');
  const info=JSON.parse(run('/usr/bin/plutil',['-convert','json','-o','-',plist]));
  if(info.Label!==label || info.WorkingDirectory!==service ||
     info.ProgramArguments?.at(-1)!==path.join(service,'codex-web.cjs')) fail('A configuração existente pertence a outro serviço.');
  for(const name of fs.readdirSync(service)) {
    const s=stat(path.join(service,name));
    if(!(files.includes(name)||name===marker) || !s.isFile() || s.uid!==uid || s.nlink!==1 || (s.mode&0o022))
      fail('Encontrei arquivos inesperados em ServicoWeb. A pasta foi preservada.');
  }
  return true;
}
function launchSettings() {
  const env=['HOME','USER','LANG','TMPDIR','PATH','CODEX_HOME'].filter(k=>process.env[k]).map(k=>k+'='+process.env[k]);
  const config={
    Label:label, ProgramArguments:['/usr/bin/env','-i',...env,bin,path.join(service,'codex-web.cjs')],
    WorkingDirectory:service, RunAtLoad:true, KeepAlive:true, ThrottleInterval:20,
    LimitLoadToSessionType:'Aqua', ExitTimeOut:15, Umask:0o077
  };
  return run('/usr/bin/plutil',['-convert','xml1','-o','-','-'],JSON.stringify(config));
}
function install() {
  const exists=installed();
  if(action==='--remove') {
    if(exists) {
      stop();
      fs.unlinkSync(plist);
      for (const name of [...files,marker]) fs.rmSync(path.join(service,name),{force:true});
      fs.rmdirSync(service);
    }
    console.log('Início automático do Órbita Web desativado. Suas conversas continuam guardadas neste Mac.');
    return;
  }
  if(!loaded() && occupied()) fail(healthy()
    ? 'O Órbita Web está no modo manual. Pressione Control + C na janela dele e abra “Ativar Orbita Web.command” de novo.'
    : 'Outro serviço usa a porta 43818. Libere a porta antes de ativar o Órbita Web.');
  if(action==='--ensure') {
    if(!exists) fail('Abra “Ativar Orbita Web.command” para instalar a conexão automática.');
    start();
    return;
  }
  for (const name of files) if(!stat(name)?.isFile()) fail('Extraia a pasta inteira do Órbita. Falta o arquivo '+name+'.');
  const xml=launchSettings();
  if(exists && fs.readFileSync(plist,'utf8')===xml &&
      files.every(name=>stat(path.join(service,name)) && fs.readFileSync(path.join(service,name)).equals(fs.readFileSync(name)))) {
    start();
    console.log('O Órbita Web já está ativo e atualizado.');
    return;
  }
  for(const dir of [base,agents]) {
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    checkDir(dir);
  }
  // Stage and verify the complete new copy before touching a running service.
  const temp=fs.mkdtempSync(path.join(base,'.orbita-web-'));
  const next=path.join(temp,'new'), old=path.join(temp,'old');
  const wasRunning=loaded();
  let changed=false, keepBackup=false;
  try {
    fs.mkdirSync(next,{mode:0o700});
    for (const name of files) {
      const dest=path.join(next,name);
      fs.copyFileSync(name,dest,fs.constants.COPYFILE_EXCL);
      fs.chmodSync(dest,['voz-pt','voz-dialogo'].includes(name)?0o700:0o600);
    }
    fs.writeFileSync(path.join(next,marker),label+'\n',{mode:0o600,flag:'wx'});
    fs.writeFileSync(next+'.plist',xml,{mode:0o600,flag:'wx'});
    run('/usr/bin/plutil',['-lint',next+'.plist']);
    run(bin,['--check',path.join(next,'codex-web.cjs')]);
    // Load the staged dependency graph before stopping a working companion.
    run(bin,['-e',"for(const f of ['codex-web.cjs','ditado.cjs','mesa.cjs','capcut-transfer.cjs'])require(require('node:path').join(process.argv[1],f))",next]);
    if(wasRunning) stop();
    changed=true;
    if(exists) {
      fs.renameSync(service,old);
      fs.renameSync(plist,old+'.plist');
    }
    fs.renameSync(next,service);
    fs.renameSync(next+'.plist',plist);
    start();
  } catch(error) {
    if(changed) {
      try {
        if(loaded()) stop();
        if(!stat(next+'.plist')) fs.renameSync(plist,next+'.plist');
        if(!stat(next)) fs.renameSync(service,next);
        if(stat(old)) fs.renameSync(old,service);
        if(stat(old+'.plist')) fs.renameSync(old+'.plist',plist);
        if(wasRunning) start();
      } catch {
        keepBackup=true;
        fail('Não consegui restaurar a versão anterior. A cópia foi preservada em '+temp+'.');
      }
    }
    throw error;
  } finally {
    if(!keepBackup) fs.rmSync(temp,{recursive:true,force:true});
  }
  console.log('Órbita Web ativo. A conexão iniciará em segundo plano sempre que você entrar neste Mac.');
  console.log('Para acessar o painel, use “Abrir Orbita Web.command”. Para reverter, use “Desativar Orbita Web.command”.');
}
try {install();}
catch(error) {
  console.error(error.userMessage||'Não consegui configurar o Órbita Web. Confira as permissões e os itens em segundo plano nos Ajustes do Sistema.');
  process.exitCode=1;
}
NODE
