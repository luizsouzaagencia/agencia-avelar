"""Build the portable Mac folder and its downloadable archive."""
from pathlib import Path
from shutil import copy2
from zipfile import ZipFile, ZIP_DEFLATED
import subprocess
import sys
import json
import hashlib

project = Path(__file__).resolve().parent
subprocess.run([sys.executable, str(project / "build.py")], check=True)
output = project.parents[1] / "outputs"
bundle = output / "Orbita-Mac"
bundle.mkdir(exist_ok=True)

squad = json.loads((project / "squad-source.json").read_text())
squad["content"] = {}
for name, sha in squad["files"].items():
    if not name.startswith("squad-copy/") or ".." in Path(name).parts:
        raise ValueError(name)
    blob = (project / name).read_bytes()
    if hashlib.sha1(f"blob {len(blob)}\0".encode() + blob).hexdigest() != sha:
        raise ValueError("Referência alterada: " + name)
    squad["content"][name] = blob.decode()
files = [
    *((project / name, name) for name in ['capcut-campaign.cjs','capcut-campaign-plan.cjs','capcut-collection.cjs','capcut-campaign-discovery.cjs','capcut-campaign-media.cjs','capcut-campaign-sound.cjs','capcut-direction.cjs','capcut-assets.cjs', 'capcut-controller.cjs','capcut-tracks.cjs','capcut-draft.cjs','capcut-schema.json', 'capcut-media-io.cjs', 'capcut-media-text.cjs', 'capcut-media.cjs', 'capcut-memory.cjs', 'capcut-planner.cjs', 'capcut-quality.cjs', 'capcut-route.cjs', 'capcut-timeline.cjs', 'capcut-transcribe.cjs', 'capcut-transfer.cjs','capcut.cjs', 'capcut-desktop.swift']),
    *((project / name, name) for name in ["pro-max.cjs","pro-max-catalogo.json","pro-max-LICENSE.txt","aiox.cjs","aiox-roles.json","aiox-LICENSE.txt","vortex.cjs","vortex-LICENSE.txt","hyperframes.cjs","hyperframes-LICENSE.txt","Preparar vídeo.command","motion-package.json","motion-lock.yaml","Especialistas.txt","GUIA_CAPCUT.md"]),
    *((project / name, name) for name in ["copy-squad.cjs", "squad-source.json", *squad["files"]]),
    (output / "Orbita-Estudio-da-loja.html", "index.html"),
    (project / "local-server.cjs", "local-server.cjs"),
    (project / "ugc-personagem.js", "ugc-personagem.js"),
    (project / "vortex-export.cjs", "vortex-export.cjs"),
    (project / "motion-art.cjs", "motion-art.cjs"),
    (project / "motion-sound.cjs", "motion-sound.cjs"),
    (project / "codex-web.cjs", "codex-web.cjs"),
    (project / "ditado.cjs", "ditado.cjs"),
    *((project / name, name) for name in ["voz-dialogo.cjs","voz-dialogo","voz-pt"]),
    *((project / name, name) for name in ["mac-local.cjs","mac-apps.cjs","mac-files.cjs","mac-plan.cjs"]),
    *((project / name, name) for name in ["account-store.cjs","device.cjs","mesa.cjs","mestre.cjs","insights18.cjs","quality18.cjs","preview-source.cjs","revisao-visual.cjs","paginas.cjs","galeria-editorial.cjs","remodelador.cjs","remodelador-estudo.cjs","remodelador-criativos.cjs","remodelador-video.cjs","remodelador-pagina.cjs","agent-flow.cjs","quality.cjs","quiz.cjs","quiz-master.cjs","vsl.cjs","voz.cjs","voz-estudio.cjs","funil.cjs","minerador.cjs","ofertas.cjs","nichos.cjs","nichos.json","adradar.cjs","mining-sources.cjs","meta-browser.cjs","creative-download.cjs","mining-query.js","mining-run.cjs","LICENCA-MINERADOR.txt","codex-bridge.cjs","loja.cjs","shopify-auth.cjs","shopify-sync.cjs","cerebro.cjs","meta.cjs","meta-discovery.cjs","agenda.cjs","renovacao.cjs","conexoes.cjs","otimizador.cjs"]),
    (project / "Abrir Orbita.command", "Abrir Orbita.command"),
    (project / "Abrir Orbita Web.command", "Abrir Orbita Web.command"),
    (project / "Ativar Orbita Web.command", "Ativar Orbita Web.command"),
    (project / "Desativar Orbita Web.command", "Desativar Orbita Web.command"),
    (project / "Ativar em segundo plano.command", "Ativar em segundo plano.command"),
    (project / "Desativar segundo plano.command", "Desativar segundo plano.command"),
    (project / "LEIA-ME.txt", "LEIA-ME.txt"),
]
archive = output / "Orbita-Estudio-Mac.zip"
with ZipFile(archive.with_suffix(".tmp"), "w", compression=ZIP_DEFLATED) as z:
    for source, name in files:
        dest = bundle / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if name == "squad-source.json":
            dest.write_text(json.dumps(squad, ensure_ascii=False), encoding="utf-8")
        else:
            copy2(source, dest)
        z.write(dest, f"{bundle.name}/{name}")
archive.with_suffix(".tmp").replace(archive)
print(archive)
