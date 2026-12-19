import os
os.environ['PYTHONUTF8']='1'
import json, re, subprocess, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
src=root/'work/agencia-piloto'
cfg=json.loads((root/'config/marca.json').read_text(encoding='utf-8-sig'))
nome=cfg['nome']
assert re.fullmatch(r'[\w -]{1,48}',nome)
(root/'outputs').mkdir(exist_ok=True)
subprocess.run([sys.executable,'-X','utf8',str(root/'work/orbita-vercel/prepare-site.py')],check=True)
def marca(page):
    if not cfg['aprovarLogotipo']:
        page=re.sub(r'(class="(?:account-)?wordmark"[^>]*>)Órbita<',r'\1__MARCA_ORIGINAL__<',page)
    page=page.replace('Órbita — Estúdio da loja',nome)
    for antes,depois in [('do','da'),('no','na'),('ao','à'),('o','a'),('O','A'),('pelo','pela')]:
        page=re.sub(r'\b'+antes+' Órbita',depois+' Órbita',page)
    page=re.sub(r'Órbita(?: Estúdio)?',nome,page).replace('__MARCA_ORIGINAL__','Órbita')
    if cfg.get('placa'):
        css=(root/'windows/placa.css').read_text(encoding='utf8').replace('__NOME__',nome)
        page=page.replace('</head>','<style>'+css+'</style>\n</head>',1)
    return page.replace('ÓRBITA',nome.upper())
web=root/'work/orbita-vercel/public/index.html'
web.write_text(marca(web.read_text(encoding='utf8')),encoding='utf8')
page=marca((root/'outputs/Orbita-Estudio-da-loja.html').read_text(encoding='utf8'))
page=re.sub(r'<option value="mac">Rápido · Mac \+ Codex</option>','',page)
page=re.sub(r'(No modo rápido, o Mac usa|Modo rápido usa) Apple Intelligence para falas curtas\.','As respostas usam o Codex.',page)
page=re.sub(r'\bMac(?:OS)?\b','Windows',page)
# A chave do agente permanece a mesma no protocolo e nos rascunhos.
page=page.replace("'Meu Windows'","'Meu Mac'").replace('value="Meu Windows"','value="Meu Mac"')
page=page.replace("new Option('Meu Mac','Meu Mac')","new Option('Meu Windows','Meu Mac')").replace("icon('mac')+'Meu Mac'","icon('mac')+'Meu Windows'")
page=page.replace("el.innerHTML=opts(options);","el.innerHTML=opts(options);for(const o of el.options)if(o.value==='Meu Mac')o.textContent='Meu Windows';")

(src/'index.html').write_text(page,encoding='utf8')
