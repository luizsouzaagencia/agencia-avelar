#!/bin/zsh -f
# Serviço opcional da sessão gráfica deste usuário. Não muda os ajustes de repouso.
set -eu
setopt PIPE_FAIL
umask 077
cd -- "${0:A:h}"
fail() { print -u2 -r -- "$1"; exit 1; }
[[ $EUID != 0 && $EUID == $UID && "$HOME" == /* ]] || fail 'Entre na sua conta normal do Mac para ativar o Órbita.'
label='br.com.orbita.estudio.local'
domain="gui/$UID"
agents="$HOME/Library/LaunchAgents"
base="$HOME/Library/Application Support/Orbita"
service="$base/Servico"
plist="$agents/$label.plist"
url='http://127.0.0.1:43817/api/status'
files=(index.html local-server.cjs account-store.cjs device.cjs meta-browser.cjs codex-web.cjs ditado.cjs voz-dialogo.cjs voz-dialogo voz-pt codex-bridge.cjs mesa.cjs mestre.cjs ugc-personagem.js paginas.cjs galeria-editorial.cjs remodelador.cjs remodelador-estudo.cjs remodelador-criativos.cjs remodelador-video.cjs remodelador-pagina.cjs pro-max.cjs pro-max-catalogo.json pro-max-LICENSE.txt aiox.cjs aiox-roles.json aiox-LICENSE.txt vortex.cjs vortex-export.cjs vortex-LICENSE.txt hyperframes.cjs motion-art.cjs motion-sound.cjs capcut-campaign.cjs capcut-campaign-plan.cjs capcut-collection.cjs capcut-campaign-discovery.cjs capcut-campaign-media.cjs capcut-campaign-sound.cjs capcut-direction.cjs capcut-assets.cjs capcut-controller.cjs capcut-tracks.cjs capcut-draft.cjs capcut-schema.json capcut-media-io.cjs capcut-media-text.cjs capcut-media.cjs capcut-memory.cjs capcut-planner.cjs capcut-quality.cjs capcut-route.cjs capcut-timeline.cjs capcut-transcribe.cjs capcut-transfer.cjs capcut.cjs capcut-desktop.swift hyperframes-LICENSE.txt agent-flow.cjs quality.cjs copy-squad.cjs squad-source.json voz.cjs voz-estudio.cjs quiz.cjs quiz-master.cjs vsl.cjs funil.cjs minerador.cjs ofertas.cjs nichos.cjs nichos.json adradar.cjs mining-sources.cjs creative-download.cjs mining-query.js mining-run.cjs LICENCA-MINERADOR.txt loja.cjs shopify-auth.cjs shopify-sync.cjs cerebro.cjs meta.cjs meta-discovery.cjs agenda.cjs renovacao.cjs conexoes.cjs otimizador.cjs mac-local.cjs mac-apps.cjs mac-files.cjs mac-plan.cjs)
for file in "${files[@]}"; do
  [[ -f "$file" && ! -L "$file" ]] || fail "Extraia o pacote completo do Órbita. Falta o arquivo $file."
done
[[ ! -L "$agents" && ! -L "$base" && ! -L "$service" && ! -L "$plist" ]] || fail 'Encontrei um atalho no local da instalação. Nada foi alterado.'
if [[ -e "$plist" || -e "$service" ]] || /bin/launchctl print "$domain/$label" >/dev/null 2>&1; then
  fail 'Já existe uma instalação ou um serviço com esse nome. Para atualizar o Órbita, use “Desativar segundo plano.command” antes de ativar a nova versão.'
fi
node_bin=''
for candidate in '/Applications/ChatGPT.app/Contents/Resources/node' '/Applications/Codex.app/Contents/Resources/node' "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" /opt/homebrew/bin/node /usr/local/bin/node; do
  if [[ -x "$candidate" ]] && "$candidate" -e 'require("node:sqlite")' >/dev/null 2>&1; then
    node_bin="$candidate"
    break
  fi
done
[[ -n "$node_bin" ]] || fail 'Abra ou atualize o Codex neste Mac para disponibilizar o Node.js com SQLite.'
orbita_ready() {
  /usr/bin/curl --noproxy '*' --fail --silent --max-time 3 "$url" | "$node_bin" -e '
    try {
      const s=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
      process.exit(s.service==="orbita-local" && s.device===true ? 0 : 1);
    } catch {process.exit(1)}
  '
}
later=0
if orbita_ready; then
  later=1
  print 'O Órbita já está aberto. A sessão atual continuará pelo Terminal. O modo em segundo plano começará no próximo login do Mac.'
elif /usr/bin/nc -z -w 1 127.0.0.1 43817 >/dev/null 2>&1; then
  fail 'Outro serviço está usando a porta 43817. Nenhum processo foi encerrado. Libere a porta e tente novamente.'
fi
print 'Ao entrar no Mac, o Órbita abrirá em segundo plano e executará as agendas já aprovadas, mesmo com o navegador fechado.'
print 'O Mac precisa estar ligado, acordado e conectado à internet. Você poderá reverter com “Desativar segundo plano.command”.'
print -r -- "O servidor será copiado para $service."
if ! read -r "answer?Digite SIM e pressione Enter para instalar. Qualquer outra resposta cancela. " || [[ "$answer" != SIM ]]; then
  print 'Instalação cancelada.'
  exit 0
fi

# Run from Application Support so the agent need not access Documents or Downloads.
# Preserve the bundled Node path across app updates. No shell expansion in the plist.
"$node_bin" - "$label" "$service" "$plist" "$node_bin" "$domain" "$later" "${files[@]}" <<'NODE'
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const [label,service,plist,bin,domain,later,...files]=process.argv.slice(2);
const created=[];
let installed=false;
try {
  const data={
    Label:label,ProgramArguments:[bin,path.join(service,'local-server.cjs')],
    WorkingDirectory:service,RunAtLoad:true,KeepAlive:true,ThrottleInterval:30,
    EnvironmentVariables:{ORBITA_PORT:'43817',ORBITA_DATA_DIR:path.dirname(service),
      PATH:'/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin'}
  };
  const xml=execFileSync('/usr/bin/plutil',['-convert','xml1','-o','-','-'],{input:JSON.stringify(data)});
  for(const dir of [path.dirname(plist),path.dirname(service)]){
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const s=fs.lstatSync(dir);
    if(!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o022))throw Error();
  }
  fs.mkdirSync(service,{mode:0o700});
  created.push(service);
  for(const name of files){
    const dest=path.join(service,name);
    fs.copyFileSync(name,dest,fs.constants.COPYFILE_EXCL);
    created.push(dest);
    fs.chmodSync(dest,['voz-pt','voz-dialogo'].includes(name)?0o700:0o600);
  }
  const marker=path.join(service,'.orbita-launchagent');
  fs.writeFileSync(marker,label+'\n',{flag:'wx',mode:0o600});
  created.push(marker);
  const tmp=path.join(service,'launchagent.tmp');
  fs.writeFileSync(tmp,xml,{flag:'wx',mode:0o600});
  created.push(tmp);
  fs.linkSync(tmp,plist);
  created.push(plist);
  fs.unlinkSync(tmp);
  if(later==='0'){
    try {execFileSync('/bin/launchctl',['bootstrap',domain,plist],{stdio:'ignore'});}
    catch (err) {
      // If launchd actually registered the service, leave it intact for the uninstaller.
      try {execFileSync('/bin/launchctl',['print',domain+'/'+label],{stdio:'ignore'});}
      catch {throw err;}
    }
  }
  installed=true;
} catch {
  if(!installed)for(const file of created.reverse()){
    try {if(file===service)fs.rmdirSync(file);else fs.unlinkSync(file);} catch {}
  }
  console.error('Não consegui ativar o serviço. Confira os itens em segundo plano nos Ajustes do Sistema e as permissões da pasta do Órbita.');
  process.exitCode=1;
}
NODE
if (( later )); then
  print 'Instalado para o próximo login. Até lá, mantenha aberta a janela original do Terminal para cumprir a agenda.'
  exit 0
fi
for attempt in {1..20}; do
  if orbita_ready; then
    print 'Órbita em segundo plano. Pode fechar o Terminal. Para acessar o painel, use “Abrir Orbita.command”.'
    exit 0
  fi
  /bin/sleep 0.5
done
fail 'Serviço instalado, mas o painel ainda não respondeu. Confira os itens em segundo plano nos Ajustes do Sistema antes de contar com a agenda.'
