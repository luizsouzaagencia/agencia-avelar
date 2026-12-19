#!/bin/zsh -f
set -eu
setopt EXTENDED_GLOB
fail() { print -u2 -r -- "$1"; exit 1; }
[[ $EUID != 0 && $EUID == $UID && "$HOME" == /* ]] || fail 'Entre na sua conta normal do Mac para desativar o Órbita.'
label='br.com.orbita.estudio.local'
domain="gui/$UID"
agents="$HOME/Library/LaunchAgents"
base="$HOME/Library/Application Support/Orbita"
service="$base/Servico"
plist="$agents/$label.plist"
marker="$service/.orbita-launchagent"
[[ ! -L "$agents" && ! -L "$base" && ! -L "$service" && ! -L "$marker" && ! -L "$plist" ]] || fail 'Encontrei um atalho no local da instalação. Nada foi alterado.'
if [[ ! -e "$plist" && ! -e "$service" ]]; then
  print 'O modo em segundo plano já está desativado.'
  exit 0
fi
[[ -f "$plist" && -O "$plist" && -f "$marker" && -O "$marker" && -O "$service" && "$(<"$marker")" == "$label" ]] || fail 'Não reconheci esta instalação. Nenhum serviço foi alterado.'
[[ "$(/usr/bin/plutil -extract Label raw "$plist")" == "$label" &&
   "$(/usr/bin/plutil -extract ProgramArguments.1 raw "$plist")" == "$service/local-server.cjs" &&
   "$(/usr/bin/plutil -extract WorkingDirectory raw "$plist")" == "$service" ]] || fail 'Esta configuração pertence a outro serviço. Nada foi alterado.'
print 'Isso encerra o servidor em segundo plano e remove o início automático. Conversas, conexões e agendas ficam guardadas no Mac.'
print 'Aguarde o fim de tarefas e envios em andamento. Sem o servidor, as publicações agendadas podem perder o horário.'
if ! read -r "answer?Digite SIM e pressione Enter para desativar. Qualquer outra resposta cancela. " || [[ "$answer" != SIM ]]; then
  print 'Desativação cancelada.'
  exit 0
fi
if loaded=$(/bin/launchctl print "$domain/$label" 2>/dev/null); then
  matching=0
  for line in "${(@f)loaded}"; do
    if [[ "$line" == [[:space:]]#"path = $plist" ]]; then matching=1; break; fi
  done
  (( matching )) || fail 'Encontrei um serviço de outra pasta com esse nome. Nada foi alterado.'
  /bin/launchctl bootout "$domain" "$plist" || fail 'O Mac não encerrou o serviço. Tente novamente depois de finalizar as tarefas.'
fi
# Only remove known installed files, leaving the workspace and any other files alone.
/bin/rm -- "$plist"
for file in index.html local-server.cjs account-store.cjs device.cjs meta-browser.cjs codex-web.cjs ditado.cjs voz-dialogo.cjs voz-dialogo voz-pt codex-bridge.cjs mesa.cjs mestre.cjs ugc-personagem.js paginas.cjs galeria-editorial.cjs remodelador.cjs remodelador-estudo.cjs remodelador-criativos.cjs remodelador-video.cjs remodelador-pagina.cjs pro-max.cjs pro-max-catalogo.json pro-max-LICENSE.txt aiox.cjs aiox-roles.json aiox-LICENSE.txt vortex.cjs vortex-export.cjs vortex-LICENSE.txt hyperframes.cjs motion-art.cjs motion-sound.cjs capcut-campaign.cjs capcut-campaign-plan.cjs capcut-collection.cjs capcut-campaign-discovery.cjs capcut-campaign-media.cjs capcut-campaign-sound.cjs capcut-direction.cjs capcut-assets.cjs capcut-controller.cjs capcut-tracks.cjs capcut-draft.cjs capcut-schema.json capcut-media-io.cjs capcut-media-text.cjs capcut-media.cjs capcut-memory.cjs capcut-planner.cjs capcut-quality.cjs capcut-route.cjs capcut-timeline.cjs capcut-transcribe.cjs capcut-transfer.cjs capcut.cjs capcut-desktop.swift hyperframes-LICENSE.txt agent-flow.cjs quality.cjs copy-squad.cjs squad-source.json voz.cjs voz-estudio.cjs quiz.cjs quiz-master.cjs vsl.cjs funil.cjs minerador.cjs ofertas.cjs nichos.cjs nichos.json adradar.cjs mining-sources.cjs creative-download.cjs mining-query.js mining-run.cjs LICENCA-MINERADOR.txt loja.cjs shopify-auth.cjs shopify-sync.cjs cerebro.cjs meta.cjs meta-discovery.cjs agenda.cjs renovacao.cjs conexoes.cjs otimizador.cjs mac-local.cjs mac-apps.cjs mac-files.cjs mac-plan.cjs .orbita-launchagent; do
  /bin/rm -f -- "$service/$file"
done
/bin/rmdir "$service" 2>/dev/null || print 'A pasta de serviço contém outros arquivos e foi preservada.'
print 'Início automático desativado. Para usar o Órbita manualmente, abra “Abrir Orbita.command”.'
