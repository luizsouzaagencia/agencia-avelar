'use strict';
// Adapted from heygen-com/hyperframes dc4d1fa, skills/hyperframes (Apache 2.0).
// Only the scene data comes from Codex. HTML, animations, file names and CLI arguments are trusted code.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const root=path.join(os.homedir(),'Library','Application Support','Orbita','Motion');
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const cli=path.join(root,'node_modules','hyperframes','bin','hyperframes.mjs');
const gsap=path.join(root,'node_modules','gsap','dist','gsap.min.js');
const probe=path.join(root,'bin','ffprobe');
const {composition,styles}=require('./motion-art.cjs');
const instructions=`Você é o diretor de arte e motion designer HyperFrames do Órbita. Planeje a cadência de leitura antes dos efeitos. Na abertura mostre o produto ou uma ideia concreta imediatamente. Na sequência revele outro detalhe e feche com uma ação ligada ao pedido. Evite chavões e repetir o mesmo título. Leia a imagem, escolha o ponto de interesse e deixe as áreas de texto livres. Preserve nomes, acentos, ordem, restrições de texto e duração. Em uma revisão mantenha as decisões aprovadas em animacaoAnterior, inclusive enquadramento.
O renderizador local faz filmes tipográficos com ilustração animada, texturas e fotos fornecidas. Quando acionado pelo Mestre, o agente Voz cuida da narração pelo ElevenLabs. Não prometa trilhas, imagens ausentes ou filmagens. Em uma consulta de roteiro ou plano, responda em texto normal.`;
const schema=`Para gerar o vídeo devolva exclusivamente JSON sem Markdown. Exemplo de estrutura {"format":"9:16","style":"editorial","palette":"clay","scenes":[{"duration":3,"title":"Título","line":"","photo":0,"focus":50,"layout":"cover"}]}. O painel compõe e verifica o MP4 no Mac.
- Direção única do filme (style). editorial para moda, decoração, joias e artesanato com tipografia de revista e tecido. botanical para jardim, alimentos naturais e ervas com ilustração botânica. kinetic para esporte, tecnologia, impacto ou ritmo rápido. studio para mensagem sóbria, negócios e produto minimalista.
- Paletas ink (antracite e lima), forest (verde e creme), clay (terracota e areia), cobalt (azul e céu), noir (preto e marfim), rose (vinho e blush). Respeite o pedido acima das sugestões de estilo.
- 16:9, 9:16 ou 1:1. De 1 a 8 cenas de 1 a 12 s cada, total de 2 a 30 s. Confira a soma. Use 2,5 a 4 segundos por ideia quando possível.
- Defina a função de cada cena pelo layout. cover abre com destaque, detail aproxima ou mostra uma textura, feature apresenta o produto ou argumento em nova composição e close fecha. Alterne. photo vale 0 para ilustração ou o índice da foto entre os anexos de imagem, a partir de 1. Aproveite fotos pertinentes e varie planos. Nas fotos escolha focus (0 a 100, posição horizontal percentual do assunto, padrão 50). Sem foto, use 0 em photo.
- Título de preferência até 5 palavras (máximo 54 caracteres), apoio opcional line curto (máximo 72). Limite a leitura a cerca de 3 palavras por segundo. Sem descrições de cena, numeração, indicação de efeito, texto adicional não solicitado ou promessas inventadas. Se o cliente deu os títulos reproduza-os literalmente e deixe line vazio salvo se solicitado. Devolva todas as cenas mesmo para revisões.
- Se a peça exigir material ausente, som obrigatório ou exceder os limites, retorne somente {"notice":"explique em uma frase o que falta ou o limite"}. Não devolva código, HTML ou links.`;
const narratedSchema=schema.replace('som obrigatório','trilha ou efeitos obrigatórios')+
  '\nO Mestre acionou Voz. Inclua em cada cena um campo speech para o ElevenLabs. Escreva uma frase natural em português do Brasil que acrescente algo à imagem, com até duas palavras por segundo e uma pausa entre ideias. Faça as falas formarem uma história contínua. Respeite literalmente narração ou títulos solicitados. Não inclua instruções, links, rubricas, emojis, siglas técnicas ou marcações na fala. O campo speech não aparece na tela.';
function wantsVideo(text,previous=false){
  // Literal headlines are content, not commands to create or cancel a film.
  const s=String(text??'').replace(/“[^”]*”|"[^"]*"|'[^']*'/g,' trecho ')
    .normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
    .replace(/^(?:(?:hyper ?frames|mestre|por favor|agora|eu|me|voce|pode|poderia) )+/,'');
  if(/^(?:como|qual|quais|explique|o que|posso|ensine|analise|avalie|compare|por que|quero saber|gostaria de saber|quant[oa]s?|sabe|duvida|tem como|e possivel|(?:diga|dizer|confirme) (?:se|quanto|qual|como))\b/.test(s)||
    /\b(?:antes de (?:renderizar|gerar|criar)|(?:so|apenas|somente) (?:o |uma? )?(?:roteiro|plano|texto|codigo|storyboard|ideia|prompt)|(?:ideias?|sugestoes|sugestao|roteiro|plano|storyboard|prompt|codigo) (?:de|para|pra)|planeje|sugira)\b/.test(s)||
    /^(?:(?:escreva|crie|faca|gere|mande|de|da|quero|uma?|a|o|as|duas|tres|\d+) )*(?:legendas?|(?:texto|titulo) (?:d[ao]|para|pra|pro))\b/.test(s)||
    /^(?:agende|programe|publique|poste)\b/.test(s))return false;
  // “Não gere áudio” and “sem criar fotos” leave a requested MP4 intact.
  if(/\b(?:sem|evite|evitar|nao|nem) (?:(?:quero|que|voce|precisa|preciso|gere|gerar|crie|criar|faca|fazer|renderize|renderizar|produza|produzir|exporte|exportar|um|uma|o|a|nenhum|nenhuma|novo|nova|outro|outra) )*(?:mp4|videos?|animacao|vinheta|arquivo|render|renderizacao|nada)\b/.test(s)||
    /\b(?:sem|nao|nem) (?:(?:quero|precisa|preciso|que|voce) )*(?:renderiz\w+|(?:gerar|gere|fazer|faca|criar|crie)(?:$| (?:ainda|agora|mais|por enquanto)\b))\b/.test(s))return false;
  return /\b(?:renderiz\w+|animacao|animad[ao]s?|anime|vinheta|motion (?:graphics?|design)|tipografia cinetica|mp4|video|reel)\b/.test(s)||
    previous&&/\b(?:altere|ajuste|troque|mude|refaca|remova|adicione|encurte|reduza|deixe|outra versao|aumente)\b/.test(s);
}
const sizes={'16:9':[1920,1080],'9:16':[1080,1920],'1:1':[1080,1080]};
const clean=(value,limit,empty=false)=>typeof value==='string'&&value.length<=limit&&(empty||value.trim())?value.trim().replace(/\s+/g,' '):null;
const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function fallbackStyle(palette,text){
  const s=normalize(text);
  if(/\b(horta|ervas|jardim|manjericao|botanica|plantas)\b/.test(s))return 'botanical';
  if(/\b(linho|ceramica|moda|roupas|joias|alfaiataria)\b/.test(s))return 'editorial';
  return ({clay:'editorial',rose:'editorial',forest:'botanical',ink:'kinetic',cobalt:'kinetic'})[palette]||'studio';
}
const layouts=['cover','detail','feature','close'];
function validate(raw,photos=0,request='',previous=null){
  if(!raw||typeof raw.format!=='string'||!Object.hasOwn(sizes,raw.format)||!['ink','clay','cobalt','forest','noir','rose'].includes(raw.palette)||
    !Array.isArray(raw.scenes)||!raw.scenes.length||raw.scenes.length>8)return null;
  const scenes=[];
  let frames=0;
  for(const scene of raw.scenes){
    const title=clean(scene?.title,54),line=clean(scene?.line??'',72,true),photo=scene?.photo??0;
    const focus=scene?.focus??50;
    if(!title||line===null||!Number.isInteger(photo)||photo<0||photo>Math.min(4,photos)||!Number.isFinite(scene.duration)||scene.duration<1||scene.duration>12||
       !Number.isFinite(focus)||focus<0||focus>100||scene.layout!=null&&!layouts.includes(scene.layout))return null;
    const n=Math.round(scene.duration*30),i=scenes.length;
    let layout=scene.layout||(!i?'cover':i===raw.scenes.length-1?'close':i%2?'detail':'feature');
    if(layout===scenes.at(-1)?.layout)layout=layouts[(layouts.indexOf(layout)+1)%4];
    scenes.push({title,line,photo,focus,layout,start:frames/30,duration:n/30});frames+=n;
    if(scene.speech!=null){
      const speech=clean(scene.speech,160,true);
      if(speech===null||speech.split(' ').length>Math.ceil(scene.duration*4)+2)return null;
      if(speech)scenes.at(-1).speech=speech;
    }
  }
  if(frames<60||frames>900)return null;
  const [width,height]=sizes[raw.format];
  const style=raw.style??fallbackStyle(raw.palette,request+' '+scenes.map(x=>x.title).join(' '));
  if(typeof style!=='string'||!Object.hasOwn(styles,style))return null;
  const result={width,height,format:raw.format,palette:raw.palette,style,scenes,duration:frames/30};
  const brief=normalize(request.replace(/“[^”]*”|"[^"]*"/g,' '));
  // A copy-only revision must not change the framing or the other scenes.
  if(previous&&/\b(troque|altere|mude|substitua|corrija|ajuste) (?:apenas |so |somente )?(?:o |a )?(?:titulo|texto|frase|chamada)\b/.test(brief)&&
     !/\b(?:mude|altere|troque|ajuste|aumente|reduza|encurte|refaca|substitua|remova) (?:o |a |as |os )?(?:foto|imagem|formato|paleta|cor|cores|tempo|duracao|video|enquadramento|estilo)\b/.test(brief)){
    const order=brief.match(/\b(primeira|segunda|terceira|quarta|quinta|sexta|setima|oitava|ultima) cena\b/);
    const at=order?(order[1]==='ultima'?previous.scenes.length-1:'primeira segunda terceira quarta quinta sexta setima oitava'.split(' ').indexOf(order[1])):Number(brief.match(/\bcena (\d)\b/)?.[1])-1;
    if(Number.isInteger(at)){
      if(!previous.scenes[at]||scenes.length!==previous.scenes.length)return null;
      const literal=request.match(/\b(?:para|por)\s+[“"]([^”"]+)[”"]/i);
      const revised=previous.scenes.map((s,i)=>i!==at?s:{...s,title:literal?.[1]||scenes[i].title,speech:scenes[i].speech});
      return validate({...previous,scenes:revised},photos);
    }
  }
  // Check only unambiguous constraints. A per-scene duration is not a total.
  const count=brief.match(/\b(\d+|duas|tres|quatro|cinco|seis|sete|oito) cenas\b/);
  if(count&&!/\b(?:ate|pelo menos|entre|ou|mais|menos)\b/.test(brief)){
    const expected=Number(count[1])||['','','duas','tres','quatro','cinco','seis','sete','oito'].indexOf(count[1]);
    if(expected!==scenes.length)return null;
    const each=brief.slice(count.index+count[0].length).match(/^ de (\d+(?:[.,]\d+)?)\s*(?:s|seg|segundos?)\b(?! (?:a|ate|ou)\b)/);
    if(each&&scenes.some(s=>Math.round(s.duration*30)!==Math.round(Number(each[1].replace(',','.'))*30)))return null;
  }
  if(/\b(?:uma )?(?:foto|imagem) diferente por cena\b/.test(brief)&&!/\b(?:sem|nao|evite)\b.{0,16}(?:foto|imagem) diferente/.test(brief)){
    const refs=scenes.map(s=>s.photo);
    if(refs.includes(0)||new Set(refs).size!==refs.length)return null;
    if(/\bna ordem dos anexos\b/.test(brief)&&refs.some((p,i)=>p!==i+1))return null;
  }
  if(/\b(?:use|usar|quero|mantenha) (?:a |essa |esta )?(?:foto|imagem) (?:anexa |enviada )?em todas as cenas\b/.test(brief)&&scenes.some(s=>!s.photo))return null;
  const total=brief.match(/\b(?:video|reel|animacao|mp4|vinheta|vertical|horizontal|quadrado|total) (?:animado |animada )?(?:de |com |em )?(\d+(?:[.,]\d+)?)\s*(?:s|seg|segundos?)\b(?! (?:por|cada))/);
  if(total&&!/\b(?:ate|pelo menos|entre|ou|aproximadamente|cerca)\b/.test(brief)&&Math.round(Number(total[1].replace(',','.'))*30)!==frames)return null;
  const ratios=brief.match(/\b(?:9:16|16:9|1:1)\b/g);
  if(ratios?.length===1&&!/\b(?:de |do |sem |evite |nao )?(?:9:16|16:9|1:1) (?:para|pra|em)\b|\b(?:sem|evite|nao) (?:9:16|16:9|1:1)\b/.test(brief)&&raw.format!==ratios[0])return null;
  if(/\b(?:titulos|frases)\b/.test(brief)&&/\b(?:exatamente|na ordem|sem outros textos|sem texto adicional)\b/.test(brief)){
    const exact=Array.from(request.matchAll(/“([^”]*)”|"([^"]*)"/g),m=>clean(m[1]||m[2],54));
    if(exact.length===scenes.length&&exact.every(Boolean)&&scenes.some((s,i)=>s.title!==exact[i]||s.line&&/\bsem (?:outros textos|texto adicional)\b/.test(brief)))return null;
  }
  return result;
}
function execute(bin,args,dir,signal){
  return new Promise((resolve,reject)=>{
    const env={HOME:dir,TMPDIR:os.tmpdir(),PATH:path.join(root,'bin')+':/usr/bin:/bin',LANG:'en_US.UTF-8',
      HYPERFRAMES_BROWSER_PATH:chrome,HYPERFRAMES_NO_TELEMETRY:'1',HYPERFRAMES_NO_UPDATE_CHECK:'1'};
    const child=spawn(bin,args,{cwd:dir,env,detached:true,stdio:['ignore','pipe','pipe']});
    let out='',err='';
    child.stdout.on('data',d=>{out=(out+d).slice(-16384)});
    child.stderr.on('data',d=>{err=(err+d).slice(-2048)});
    const stop=()=>{if(child.pid)try{process.kill(-child.pid,'SIGKILL')}catch{}};
    const timer=setTimeout(stop,240000);
    signal?.addEventListener('abort',stop,{once:true});
    if(signal?.aborted)stop();
    child.once('error',reject);
    child.once('close',code=>{
      clearTimeout(timer);signal?.removeEventListener('abort',stop);
      if(code===0&&!signal?.aborted)return resolve(out);
      reject(new Error(err||out.slice(-600)));
    });
  });
}
async function render(spec,photos=[],signal){
  if(![chrome,cli,gsap,probe,path.join(root,'bin','ffmpeg')].every(f=>fs.existsSync(f)))
    throw Object.assign(Error('Para gerar MP4, instale o Chrome e execute “Preparar vídeo.command” na pasta do Órbita.'),{status:503});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-motion-'));
  try{
    const file=path.join(dir,'video.mp4');
    fs.mkdirSync(path.join(dir,'assets'));
    fs.copyFileSync(gsap,path.join(dir,'gsap.min.js'));
    const formats=[];
    for(const n of new Set(spec.scenes.map(s=>s.photo).filter(Boolean))){
      const m=/^data:image\/(jpeg|webp|png);base64,([a-zA-Z0-9+/]+=*)$/.exec(photos[n-1]);
      if(!m)throw Error('Foto inválida');
      const bytes=Buffer.from(m[2],'base64');
      if(!(m[1]==='jpeg'&&bytes.readUInt16BE(0)===0xffd8||m[1]==='webp'&&bytes.toString('ascii',8,12)==='WEBP'||m[1]==='png'&&bytes.readUInt32BE(0)===0x89504e47))throw Error('Formato de foto inválido');
      formats[n]=m[1];
      fs.writeFileSync(path.join(dir,'assets','p'+n+'.'+formats[n]),bytes);
    }
    fs.writeFileSync(path.join(dir,'index.html'),composition(spec,formats));
    await execute(process.execPath,[cli,'check','.','--samples','5','--at-transitions','--max-issues','12'],dir,signal);
    await execute(process.execPath,[cli,'render','.','--output',file,'--workers','1','--fps','30','--crf','17','--max-bitrate',spec.duration<=15?'10M':'5M','--no-browser-gpu','--strict'],dir,signal);
    if(fs.statSync(file).size>24*1024*1024)throw Error('Vídeo grande demais');
    const info=JSON.parse(await execute(probe,['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,duration,nb_frames','-of','json',file],dir,signal)).streams[0];
    if(info.codec_name!=='h264'||info.width!==spec.width||info.height!==spec.height||!Number.isFinite(Number(info.duration))||Math.abs(Number(info.duration)-spec.duration)>.05||Number(info.nb_frames)!==Math.round(spec.duration*30))throw Error('Vídeo incompleto');
    return fs.readFileSync(file);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={instructions,schema,narratedSchema,styles,wantsVideo,validate,composition,render};
