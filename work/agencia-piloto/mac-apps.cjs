'use strict';

// Host-only, closed set of actions. Never accept executable paths, shell
// commands, environment variables or process identifiers from the chat.
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const {isIP}=require('node:net');
const path=require('node:path');
const fs=require('node:fs');
const runFile=promisify(execFile);
const programs=[
  ['CapCut','com.lemon.lvoverseas','cap cut'],
  ['Finder','com.apple.finder'],
  ['Notas','com.apple.Notes','notes','apple notes'],
  ['Calculadora','com.apple.calculator','calculator'],
  ['Calendário','com.apple.iCal','calendar','ical'],
  ['Lembretes','com.apple.reminders','reminders'],
  ['Mail','com.apple.mail','apple mail'],
  ['Mensagens','com.apple.MobileSMS','messages'],
  ['Mapas','com.apple.Maps','maps'],
  ['TextEdit','com.apple.TextEdit','editor de texto'],
  ['Pré-Visualização','com.apple.Preview','preview','pre visualizacao'],
  ['Fotos','com.apple.Photos','photos'],
  ['Música','com.apple.Music','music','apple music'],
  ['Freeform','com.apple.freeform'],
  ['QuickTime Player','com.apple.QuickTimePlayerX','quicktime'],
  ['Monitor de Atividade','com.apple.ActivityMonitor','activity monitor'],
  ['Relógio','com.apple.clock','clock'],
  ['Safari','com.apple.Safari'],
  ['Google Chrome','com.google.Chrome','chrome'],
  ['Firefox','org.mozilla.firefox','mozilla firefox'],
  ['Microsoft Edge','com.microsoft.edgemac','edge'],
  ['WhatsApp','net.whatsapp.WhatsApp'],
  ['ChatGPT','com.openai.codex','codex'],
  ['Canva','com.canva.canvaeditor'],
  ['Figma','com.figma.Desktop'],
  ['Photoshop','com.adobe.Photoshop','adobe photoshop'],
  ['Illustrator','com.adobe.illustrator','adobe illustrator'],
  ['VS Code','com.microsoft.VSCode','visual studio code','vscode'],
  ['Pages','com.apple.iWork.Pages'],
  ['Numbers','com.apple.iWork.Numbers'],
  ['Keynote','com.apple.iWork.Keynote'],
  ['Word','com.microsoft.Word','microsoft word'],
  ['Excel','com.microsoft.Excel','microsoft excel'],
  ['PowerPoint','com.microsoft.Powerpoint','microsoft powerpoint']
];
const appNames=Object.freeze(programs.map(([name])=>name));
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const byName=new Map();
for(const [name,id,...alias] of programs){
  for(const key of [name,...alias])byName.set(normalize(key),{name,id});
}
function denied(message='Não reconheci a ação. Confira o pedido no chat.'){
  throw Object.assign(new Error(message),{code:'ORBITA_MAC'});
}
function check(ok,message){if(!ok)denied(message)}
const plain=s=>typeof s==='string'&&s.trim()&&s.length<=1024&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s);
const appName=value=>plain(value)?byName.get(normalize(value))?.name:undefined;
// The user and planner may name a file, never its handler. Avoid system
// defaults, which could dispatch a CSV or Markdown file to a scripting app.
const viewers=new Map([
  ...['.txt','.md','.csv'].map(ext=>[ext,'TextEdit']),
  ...['.jpeg','.jpg','.png','.webp','.pdf'].map(ext=>[ext,'Pré-Visualização']),
  ...['.mp4','.mov','.m4v','.m4a','.mp3','.wav'].map(ext=>[ext,'QuickTime Player'])
]);
const openFileApp=value=>plain(value)?viewers.get(path.extname(value).toLowerCase()):undefined;
function web(raw){
  const invalid='Use um link HTTPS público, sem credenciais, códigos privados ou downloads de aplicativos.';
  check(plain(raw)&&/^https:\/\//i.test(raw)&&!/[\s\\]/u.test(raw),invalid);
  let url,expanded;
  try{url=new URL(raw);expanded=decodeURIComponent(raw)}catch{denied(invalid)}
  const host=url.hostname;
  check(!url.username&&!url.password&&!url.port&&!url.hash&&!isIP(host)&&host.length<=253&&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)&&
    !/\.(?:localhost|local|internal|test|invalid|lan|home|arpa|onion)$/i.test(host)&&
    !host.split('.').some(s=>s.startsWith('xn--'))&&
    !raw.slice(8).split(/[/?#]/)[0].includes('@')&&plain(expanded)&&url.href.length<=1024,invalid);
  for(const key of url.searchParams.keys()){
    check(!/(token|password|passwd|senha|credential|secret|signature|apikey|^key$|auth|^sig$|^code$|session|cookie|redirect|^next$|^return$)/i.test(key.replace(/[^a-zA-Z]/g,'')),invalid);
  }
  check(!/\.(?:dmg|app|pkg|command|sh|scpt|workflow|mobileconfig|zip|exe|js|applescript)(?:$|[/?#])/i.test(expanded)&&
    !/(?:[?&=]|\/)(?:sk-[A-Za-z0-9_-]{8,}|eyJ[A-Za-z0-9_-]+\.|[A-Za-z0-9_=-]{56,})/.test(expanded),invalid);
  return url.href;
}
const gb=(bytes,base=1e9)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(bytes/base)+' GB';
const invalidInfo='O Mac não devolveu essa informação em um formato reconhecido.';
const diagnostics={
  battery:['Consultar o nível da bateria','/usr/bin/pmset',['-g','batt'],out=>{
    const m=out.match(/InternalBattery[^\n]*?\b(\d{1,3})%/);
    if(!m)return 'O Mac não informou uma bateria interna.';
    check(+m[1]<=100,invalidInfo);
    return 'Bateria em '+m[1]+'%'+(/AC Power/.test(out)?' · conectado à energia':'')+'.';
  }],
  disk:['Consultar o espaço livre no disco de inicialização','/bin/df',['-Pk','/'],out=>{
    const row=out.trim().split('\n').at(-1).trim().split(/\s+/);
    const total=+row[1]*1024,free=+row[3]*1024;
    check(Number.isSafeInteger(total)&&Number.isSafeInteger(free)&&total>0&&free>=0&&free<=total,invalidInfo);
    return gb(free)+' livres de '+gb(total)+' no disco de inicialização.';
  }],
  version:['Consultar a versão do macOS','/usr/bin/sw_vers',['-productVersion'],out=>{
    check(/^\d+(?:\.\d+){0,3}$/.test(out),invalidInfo);
    return 'macOS '+out;
  }],
  date:['Consultar a data e a hora do Mac','/bin/date',['+%d/%m/%Y %H:%M:%S (%z)'],out=>{
    check(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2} \([+-]\d{4}\)$/.test(out),invalidInfo);
    return 'Data e hora do Mac · '+out;
  }],
  memory:['Consultar a memória RAM instalada','/usr/sbin/sysctl',['-n','hw.memsize'],out=>{
    check(/^\d+$/.test(out)&&Number.isSafeInteger(+out)&&+out>0,invalidInfo);
    return gb(+out,1024**3)+' de memória RAM instalada.';
  }],
  uptime:['Consultar o tempo desde a inicialização','/usr/sbin/sysctl',['-n','kern.boottime'],out=>{
    const sec=out.match(/\bsec\s*=\s*(\d+)/);
    const minutes=Math.floor((Date.now()/1000-Number(sec?.[1]))/60);
    check(Number.isSafeInteger(minutes)&&minutes>=0,invalidInfo);
    return 'Tempo desde a inicialização · '+Math.floor(minutes/60)+' h '+minutes%60+' min.';
  }],
  model:['Consultar o identificador do modelo do Mac','/usr/sbin/sysctl',['-n','hw.model'],out=>{
    check(/^(?:Mac[A-Za-z]*|iMac[A-Za-z]*)\d+,\d+$/.test(out),invalidInfo);
    return 'Modelo do Mac · '+out;
  }]
};
const systemInfo=Object.freeze(Object.keys(diagnostics));
const shortcutTool='/usr/bin/shortcuts';
const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const shortcutName=name=>typeof name==='string'&&name.length<=90&&name===name.trim()&&
  /^[\p{L}\d][\p{L}\p{M}\d _()-]*$/u.test(name)&&!uuid.test(name)&&
  !/\b(?:nao|nunca|nem|jamais|depois|execute|mande|envie|publique|edite|abra|rode)\b/.test(normalize(name));
const args={app:['name'],web:['url'],system:['info'],reveal:['path'],openFile:['path'],awake:['minutes'],sleepDefault:[],
  shortcutList:[],shortcutRun:['name','folderId','shortcutId']};
function prepare(a){
  check(a&&typeof a==='object'&&typeof a.type==='string'&&Object.hasOwn(args,a.type));
  const chrome=a.type==='web'&&Object.hasOwn(a,'browser')&&a.browser==='Chrome';
  const keys=chrome?['url','browser']:args[a.type];
  check(keys.every(key=>Object.hasOwn(a,key))&&Object.keys(a).every(key=>key==='type'||keys.includes(key)));
  switch(a.type){
    case 'shortcutList':return ['Listar somente os nomes da pasta Órbita no app Atalhos'];
    case 'shortcutRun':
      check(shortcutName(a.name)&&[a.folderId,a.shortcutId].every(v=>typeof v==='string'&&uuid.test(v)),
        'Confira o nome e a pasta do atalho no Mac.');
      return ['Executar “'+a.name+'” da pasta Órbita. O atalho pode agir em outros apps. Confirme apenas se você conhece e confia nas ações dele.'];
    case 'app':{
      const app=plain(a.name)&&byName.get(normalize(a.name));
      check(app,'Esse aplicativo não está na lista de aplicativos permitidos.');
      return ['Abrir '+app.name,'/usr/bin/open',['-b',app.id],()=>'O macOS aceitou o pedido para abrir '+app.name+'.'];
    }
    case 'web':{
      const url=web(a.url);
      if(chrome)return ['Abrir no Google Chrome · '+url,'/usr/bin/open',['-b','com.google.Chrome','-u',url],()=>'O macOS aceitou o pedido para abrir '+url+' no Chrome.'];
      return ['Abrir no navegador · '+url,'/usr/bin/open',['-u',url],()=>'O macOS aceitou o pedido para abrir '+url];
    }
    case 'reveal':
      // The item might be created in an earlier step in the same plan.
      check(plain(a.path)&&!a.path.includes('\\')&&a.path.split('/').every(part=>part&&part[0]!=='.'&&part===part.trim()),
        'Escolha uma pasta ou um arquivo válido para mostrar no Finder.');
      return ['Mostrar no Finder · '+a.path,'/usr/bin/open',null,()=>'O Finder recebeu o pedido para mostrar '+a.path+'.'];
    case 'openFile':{
      const name=openFileApp(a.path);
      check(name&&a.path.length<=900&&a.path.includes('/')&&!/[\\:]/.test(a.path)&&
        a.path.split('/').every(part=>part&&part[0]!=='.'&&part===part.trim()),
        'Escolha um texto, imagem, PDF, vídeo ou áudio compatível em uma pasta autorizada.');
      const {id}=byName.get(normalize(name));
      return ['Abrir com '+name+' · '+a.path,'/usr/bin/open',['-b',id],()=>'O macOS aceitou o pedido para abrir '+a.path+' com '+name+'.'];
    }
    case 'system':
      check(systemInfo.includes(a.info),'Escolha bateria, disco, versão, data, memória, tempo ligado ou modelo do Mac.');
      return diagnostics[a.info];
    case 'awake':
      check(Number.isInteger(a.minutes)&&a.minutes>=1&&a.minutes<=300,'Informe de 1 a 300 minutos para manter a tela ligada.');
      return ['Manter a tela ligada por '+a.minutes+' min enquanto o Órbita estiver aberto'];
    case 'sleepDefault':return ['Encerrar o temporizador de tela iniciado pelo Órbita'];
  }
}
const localTimer={child:null};
const config=()=>({shell:false,cwd:'/',env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LC_ALL:'C'},timeout:12000});
function createApps({resolve,signal,platform=process.platform,run=runFile,launch=spawn,timer=localTimer,verify}={}){
  function describe(action){return prepare(action)[0]}
  function ready(){
    check(platform==='darwin'||platform==='win32','Esta ação está disponível apenas no Mac.');
    check(!signal?.aborted,'Ação cancelada.');
    verify?.();
  }
  // Only parse Apple's name/identifier pairs. Keep the identifiers in memory
  // until confirmation. Never write them or any CLI output into chat history.
  async function shortcutRows(options){
    ready();
    let stdout;
    try{
      ({stdout}=await run(shortcutTool,['list',...options,'--show-identifiers'],
        {...config(),signal,encoding:'utf8',maxBuffer:256*1024}));
    }catch{denied('Não consegui consultar o app Atalhos. Confira se ele está disponível e autorizado no Mac.')}
    ready();
    const rows=[],seen=new Set();
    for(const line of stdout.split(/\r?\n/)){
      if(!line)continue;
      const pair=/^(.+) \(([\da-f-]+)\)$/i.exec(line);
      check(pair&&uuid.test(pair[2])&&!seen.has(pair[2].toLowerCase()),'Não consegui distinguir os atalhos pela identificação do Mac.');
      seen.add(pair[2].toLowerCase());
      rows.push({name:pair[1].normalize('NFC'),id:pair[2]});
    }
    return rows;
  }
  async function catalog(){
    const folders=(await shortcutRows(['--folders'])).filter(item=>item.name==='Órbita');
    check(folders.length===1,'No app Atalhos, crie uma única pasta chamada Órbita e coloque nela apenas atalhos de confiança.');
    const folderId=folders[0].id;
    const entries=await shortcutRows(['--folder-name',folderId]);
    return {entries,folderId};
  }
  async function resolveShortcut(name){
    check(shortcutName(name),'Digite o nome exato do atalho, sem argumentos.');
    const {entries,folderId}=await catalog();
    const matches=entries.filter(e=>e.name===name);
    check(matches.length===1,'Confira o nome exato e mantenha um só atalho com esse nome na pasta Órbita.');
    return {type:'shortcutRun',name,folderId,shortcutId:matches[0].id};
  }
  async function runShortcut(action){
    const checked=await resolveShortcut(action.name);
    check(checked.folderId===action.folderId&&checked.shortcutId===action.shortcutId,
      'O atalho ou a pasta mudou desde a prévia. Confira no Mac e faça um novo pedido.');
    ready();
    // No shell, no name, no arguments from chat, no input, no captured output.
    // Finishing the CLI is not proof of a specific effect in a third party app.
    const ok=await new Promise(done=>{
      const child=launch(shortcutTool,['run',checked.shortcutId],{...config(),signal,timeout:55000,stdio:'ignore'});
      child.once('error',()=>done(false));
      child.once('close',code=>done(code===0));
    });
    ready();
    check(ok,'O Mac não confirmou a conclusão do atalho. Confira o app Atalhos antes de repetir.');
    return 'O app Atalhos confirmou a conclusão. Confira o resultado no aplicativo de destino.';
  }
  async function execute(a){
    const [,file,planned,format]=prepare(a);
    ready();
    if(platform==='win32'&&!['system','web','app','openFile','reveal'].includes(a.type))
      denied('Esta automação requer um adaptador específico para Windows.');
    try{
      if(a.type==='shortcutList'){
        const {entries}=await catalog();
        const names=entries.map(e=>e.name).filter(shortcutName);
        const unique=names.filter((name,i)=>names.indexOf(name)===i&&names.lastIndexOf(name)===i);
        const tip=unique.length?'Para usar, escreva “Execute o atalho Nome exato no meu Mac”.':'Coloque um atalho de confiança na pasta Órbita.';
        return [tip,...unique.slice(0,100).map(name=>'• '+name),
          ...(unique.length>100?['Mostrando os primeiros 100 nomes.']:[]),
          ...(unique.length<entries.length?['Alguns nomes precisam ser simplificados ou estão repetidos.']:[])].join('\n');
      }
      if(a.type==='shortcutRun')return await runShortcut(a);
      if(a.type==='sleepDefault'){
        const child=timer.child;
        if(!child)return 'Não há um temporizador de tela ativo neste Órbita.';
        const ended=await new Promise(done=>{
          const timeout=setTimeout(()=>done(false),3000);
          const finish=()=>{clearTimeout(timeout);done(true)};
          child.once('exit',finish);
          if(!child.kill('SIGTERM')){child.removeListener('exit',finish);clearTimeout(timeout);done(false)}
        });
        check(ended,'Não consegui confirmar o encerramento do temporizador.');
        return 'Temporizador encerrado. O Mac voltou a seguir os ajustes de repouso.';
      }
      if(a.type==='awake'){
        check(!timer.child,'Já existe um temporizador do Órbita. Encerre o atual antes de iniciar outro.');
        const seconds=a.minutes*60;
        const child=launch('/usr/bin/caffeinate',['-d','-i','-t',String(seconds),'-w',String(process.pid)],
          {...config(),stdio:'ignore',timeout:seconds*1000+5000});
        timer.child=child;
        const clear=()=>{if(timer.child===child)timer.child=null};
        child.once('exit',clear);child.once('error',clear);
        const launched=await new Promise(done=>{
          const timeout=setTimeout(()=>done(false),4000);
          const finish=ok=>{clearTimeout(timeout);done(ok)};
          child.once('spawn',()=>finish(true));child.once('error',()=>finish(false));
        });
        child.unref();
        if(!launched||signal?.aborted){
          if(timer.child===child)child.kill('SIGTERM');
          denied('Não consegui iniciar o temporizador da tela.');
        }
        return 'O Mac iniciou o temporizador de '+a.minutes+' min. Ele termina se o serviço do Órbita for fechado.';
      }
      let argv=planned;
      if(a.type==='reveal'||a.type==='openFile'){
        check(typeof resolve==='function');
        const absolute=resolve(a.path);
        check(typeof absolute==='string'&&path.isAbsolute(absolute)&&path.normalize(absolute)===absolute,'O item não está em uma pasta autorizada.');
        if(a.type==='openFile'){
          // resolve walks the authorized root and refuses intermediate links.
          // It also permits directories for Finder, so verify the final item
          // immediately before opening, including files saved earlier in this plan.
          const stat=fs.lstatSync(absolute);
          check(path.basename(absolute).normalize('NFC')===path.basename(a.path).normalize('NFC')&&
            openFileApp(absolute)===openFileApp(a.path)&&stat.isFile()&&stat.nlink===1&&!(stat.mode&0o111),
            'Escolha um arquivo comum. Pastas, links e executáveis não podem ser abertos.');
          ready();
          argv=[...planned,absolute];
        }else argv=['-R',absolute];
      }
      if(platform==='win32')return await require('../../windows/aplicativos.cjs').execute(a,argv,denied);
      const {stdout}=await run(file,argv,{...config(),signal,encoding:'utf8',maxBuffer:16384});
      return format(String(stdout||'').trim());
    }catch(e){
      if(signal?.aborted)denied('Ação cancelada.');
      if(e?.code==='ORBITA_MAC')throw e;
      if(a.type==='app')denied('Não consegui abrir o aplicativo. Verifique se está instalado no Mac.');
      if(a.type==='web')denied('Não consegui abrir o link no navegador.');
      if(a.type==='reveal')denied('Não consegui mostrar o item no Finder.');
      if(a.type==='openFile')denied('Não consegui abrir o arquivo. Confira se ele existe e está acessível no Mac.');
      denied('O Mac não confirmou a ação. Confira o resultado antes de tentar novamente.');
    }
  }
  return {describe,execute,resolveShortcut};
}
module.exports={createApps,appNames,appName,webURL:web,systemInfo,shortcutName,openFileApp};
