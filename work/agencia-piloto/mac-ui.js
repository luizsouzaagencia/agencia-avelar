(() => {
'use strict';
const samples=[
  ['Consultar o Mac','Confira a bateria e o espaço livre no disco do meu Mac.'],
  ['Criar e salvar uma legenda','Escreva uma legenda curta para uma loja de roupas e salve na pasta Órbita do meu Mac como legenda.txt. Abra o arquivo no TextEdit.','Automático'],
  ['Organizar uma campanha','Crie uma pasta chamada Campanha na Mesa, com as subpastas Fotos, Textos e Vídeos. Mostre a pasta Campanha no Finder.'],
  ['Localizar arquivos','Procure em Downloads arquivos com “campanha” no nome.'],
  ['Abrir um aplicativo','Abra o aplicativo Notas no meu Mac.'],
  ['Manter a tela ligada','Deixe a tela do notebook ligada por cinco horas.'],
  ['Atalhos do macOS','Liste os atalhos do Órbita no meu Mac.'],
  ['Atalho local para a versão do macOS','/mac sw_vers']
];
const status={review:'Revise antes de executar',running:'Em execução',done:'Concluído no Mac',cancelled:'Cancelado',failed:'Execução interrompida'};
const perStep={running:'Em andamento',done:'Concluída',failed:'Interrompida',skipped:'Não executada'};
function create({btn,esc,icon,modal,close,panel,prepare,api,fail,sendState}){
  function render(mac){
    if(mac?.state==='hidden'||mac?.state==='other'){
      return '<section class="mac-card" data-mac-state="'+mac.state+'"><header>'+icon('mac')+'<b>Meu Mac</b></header>'+
        '<p role="status">'+esc(mac.notice||'Confira a permissão neste navegador.')+'</p><footer><div>'+
        (mac.state==='hidden'?btn('mac-settings','Conexões','m-stroke'):'')+btn('mac-refresh','Atualizar','m-stroke')+'</div></footer></section>';
    }
    if(!mac?.steps?.length)return '';
    const reviewing=mac.state==='review';
    const expires=reviewing?new Date(mac.expires).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
    const steps=mac.steps.map((s,i)=>'<li data-step="'+s.state+'"><span class="mac-index">'+(i+1)+'</span><div>'+
      '<strong>'+esc(s.title)+'</strong>'+
      (s.source?'<small>Anexo · '+esc(s.source)+'</small>':'')+
      (s.imageId&&reviewing?'<figure data-id="'+esc(s.imageId)+'"><img alt="Imagem que será salva"></figure>':'')+
      (s.preview!==undefined&&reviewing?'<details class="mac-preview"><summary>Conferir conteúdo</summary><pre>'+esc(s.preview)+'</pre></details>':'')+
      (s.result?'<p>'+esc(s.result)+'</p>':perStep[s.state]?'<small>'+perStep[s.state]+'</small>':'')+
      '</div></li>').join('');
    return '<section class="mac-card" data-mac-state="'+esc(mac.state)+'"><header>'+icon('mac')+'<b>'+esc(status[mac.state])+'</b>'+
      (reviewing?'<small>Até '+esc(expires)+'</small>':'')+'</header>'+
      (mac.folder&&mac.steps.some(s=>/\bPasta(?:\/|$)/.test(s.title))?'<p>Pasta selecionada · '+esc(mac.folder)+'</p>':'')+
      '<ol>'+steps+'</ol>'+(mac.notice?'<p role="status">'+esc(mac.notice)+'</p>':'')+
      (reviewing?'<footer><span>Autorização única neste Mac</span><div>'+btn('mac-no','Cancelar','m-stroke')+
        btn('mac-yes','Executar no Mac','m-green')+'</div></footer>':'')+'</section>';
  }
  async function menu(){
    const {folder}=await api('macFolder',{mode:'status'});
    modal('Meu Mac','<section class="mac-menu"><p>Peça uma ação no Automático ou escolha um exemplo. Confira os passos antes de executar.'+
      (window.OrbitaWeb?' Para desativar o acesso, abra Conexões.':'')+'</p>'+
      '<div class="mac-folder"><strong>Pasta de trabalho</strong><p>'+esc(folder||'Órbita, em Documentos')+'</p>'+
      '<div>'+btn('choose',folder?'Trocar pasta':'Escolher pasta','m-stroke')+(folder?btn('clear','Usar padrão'):'')+'</div>'+
      '<small role="status">A escolha vale para esta sessão. Mudar de pasta cancela as prévias pendentes.</small></div>'+
      '<h3>Experimente no chat</h3>'+samples.map(([label,s],i)=>btn('sample','<span><strong>'+label+'</strong><small>'+esc(s)+'</small></span>'+icon('arrow'),'mac-sample','data-sample="'+i+'"')).join('')+
      '<p class="mac-limit">Para automatizar outros apps, coloque apenas atalhos de confiança na pasta Órbita do app Atalhos e peça “Execute o atalho Nome no meu Mac”. Confira o que cada atalho faz antes de confirmar.</p>'+
      '<p class="mac-limit">Você também pode salvar a última imagem ou resposta, copiar e mover arquivos. O Órbita preserva arquivos existentes. Comandos livres de Terminal e cliques genéricos dentro dos apps ficam fora deste modo.</p></section>');
    const el=panel.querySelector('.mac-menu');
    el.onclick=async e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.act==='sample'){
        const [,message,target='Meu Mac']=samples[Number(b.dataset.sample)];
        close();prepare(message,target);return
      }
      const controls=el.querySelectorAll('button');
      controls.forEach(b=>b.disabled=true);
      const note=el.querySelector('[role=status]');
      note.textContent=b.dataset.act==='choose'?'Escolha a pasta na janela do Mac…':'Restaurando a pasta padrão…';
      try{
        await api('macFolder',{mode:b.dataset.act});
        if(el.isConnected){await sendState();if(el.isConnected)await menu()}
      }catch(e){if(el.isConnected){note.textContent='';fail(e)}}
      finally{controls.forEach(b=>b.disabled=false)}
    };
  }
  return {render,menu};
}
window.OrbitaMac={create};
})();
