'use strict';
// Package the actual downloaded pages together. Each preview keeps its own state.
const path=require('node:path'),fs=require('node:fs');
const out=path.resolve(__dirname,'../../outputs');
const frames=[];
for(const topic of ['relacionamento','diabetes']){
  for(const view of ['Quiz','Funil']){
    const src=fs.readFileSync(path.join(out,'Orbita-Funis',topic,view+'.html'),'utf8');
    const safe=src.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
    frames.push(`<iframe title="${view} de ${topic}" data-topic="${topic}" data-screen="${view}" sandbox="allow-scripts" srcdoc="${safe}" ${frames.length?'hidden':''}></iframe>`);
  }
}
fs.writeFileSync(path.join(out,'Orbita-Funis.html'),`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'self' about:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Órbita · Teste de funis</title>
<style>
:root{color-scheme:light;--bg:#f5f8f5;--paper:#fff;--text:#182d23;--green:#0c6348;--muted:#54655a;--stroke:#d8e3db;--selected:#e6f2eb}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#101a14;--paper:#19271f;--text:#ecf5ee;--green:#99dfba;--muted:#b0c0b5;--stroke:#33453b;--selected:#244432}}
*{box-sizing:border-box}
body{margin:0;height:100vh;height:100dvh;font:14px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;display:flex;flex-direction:column;background:var(--bg);color:var(--text)}
header{background:var(--paper);border-bottom:1px solid var(--stroke)}
.top{display:flex;max-width:1264px;padding:16px 32px;align-items:center;justify-content:space-between;margin:auto;gap:16px}
.brand{display:flex;align-items:center;gap:8px;color:var(--text);font-size:23px;letter-spacing:-1.1px;font-weight:650}
svg{width:29px;height:29px;color:var(--green)}
small{font-size:13px;letter-spacing:0;font-weight:450;border-left:1px solid var(--stroke);padding-left:14px;margin-left:8px;color:var(--muted)}
nav{display:flex;gap:6px}
button{background:none;color:var(--muted);cursor:pointer;border:0;font:inherit;font-weight:550;border-radius:7px;padding:9px 15px}
button:focus-visible{outline:2px solid var(--green);outline-offset:2px}
button:hover{background:var(--bg)}
button[aria-pressed=true]{background:var(--selected);color:var(--green)}
.tabs{border:1px solid var(--stroke);padding:3px;border-radius:9px;font-size:13px;gap:2px}
.tabs button{padding:6px 12px}
.tabs button[aria-pressed=true]{background:var(--green);color:var(--paper)}
main{min-height:0;flex:1}
iframe{display:block;border:0;width:100%;height:100%}
iframe[hidden]{display:none}
footer{color:var(--muted);font-size:12px;text-align:center;padding:12px;border-top:1px solid var(--stroke);background:var(--paper)}
@media(max-width:810px){.top{padding:10px 14px;display:grid;grid-template-columns:1fr auto;gap:9px}.brand{font-size:21px}small{display:none}.topics{grid-row:2;grid-column:1/3}.topics button{flex:1;padding:8px 4px}.tabs button{padding:7px 9px}footer{padding:9px;font-size:11px}}
</style></head><body>
<header><div class="top">
<div class="brand"><svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="13"/><ellipse cx="18" cy="18" rx="20" ry="5" transform="rotate(-40 18 18)"/></svg>Órbita<small>Teste de funis</small></div>
<nav class="topics" aria-label="Tema"><button data-topic="relacionamento" aria-pressed="true">Relacionamento</button><button data-topic="diabetes" aria-pressed="false">Diabetes</button></nav>
<nav class="tabs" aria-label="Visualização"><button data-screen="Quiz" aria-pressed="true">Quiz</button><button data-screen="Funil" aria-pressed="false">Mapa do funil</button></nav>
</div></header><main>${frames.join('\n')}</main>
<footer>Simulação local · Ofertas fictícias · Sem coleta de respostas ou pagamentos</footer>
<script>
for(const button of document.querySelectorAll('button'))button.onclick=()=>{
  for(const item of button.parentElement.children)item.setAttribute('aria-pressed',item===button);
  const topic=document.querySelector('.topics [aria-pressed=true]').dataset.topic;
  const screen=document.querySelector('.tabs [aria-pressed=true]').dataset.screen;
  for(const frame of document.querySelectorAll('iframe'))frame.hidden=frame.dataset.topic!==topic||frame.dataset.screen!==screen;
};
</script></body></html>`);
