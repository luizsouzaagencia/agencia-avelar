'use strict';
// Logical paths are the only file references accepted from a plan. The host
// supplies any selected folder. Planning never probes the user's filesystem.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const C=fs.constants;
const windows=process.platform==='win32';
const aliases=new Map([['orbita','Órbita'],['mesa','Mesa'],['desktop','Mesa'],['area de trabalho','Mesa'],
  ['downloads','Downloads'],['documentos','Documentos'],['documents','Documentos'],['pasta','Pasta']]);
const textTypes=new Set(['.txt','.md','.csv','.json','.tsv']);
const photoTypes=new Set(['.png','.jpg','.jpeg','.webp']);
// Archives can only be transferred intact or revealed. No extraction or launch.
const files=new Set([...textTypes,...photoTypes,'.heic','.avif','.tif','.tiff','.gif','.bmp','.pdf','.zip',
  '.docx','.xlsx','.pptx','.rtf','.odt','.ods','.mp4','.mov','.m4v','.mp3','.wav','.m4a','.aac']);
const fold=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const suffix=s=>path.extname(s).toLowerCase();
const secret=/(?:^|[^a-z0-9])(?:env|passwords?|senhas?|segredos?|secrets?|credenciais|credencial|credentials?|tokens?|api[ _-]?keys?|private[ _-]?keys?|chave[ _-]?privada|service[ _-]?account|cookies?|keychains?|id_rsa|id_ed25519|conexoes|auth|oauth|wallets?|chaves?|login|package|composer|tsconfig|jsconfig)(?:[^a-z0-9]|$)/;
const bundle=/\.(?:app|framework|bundle|plugin|kext|prefpane|scptd?|command|keychain(?:-db)?|photoslibrary|photolibrary|workflow|action|pkg|dmg|sparsebundle|alias|webloc|inetloc|url|lnk|exe|sh|zsh|bat|plist|mobileconfig|pem|p12|pfx|key)(?:\.|$)/;
function fail(message){throw Object.assign(new Error(message),{code:'ORBITA_MAC'})}
const check=(ok,message)=>{if(!ok)fail(message)};
function guarded(fn){
  try{return fn()}catch(e){
    if(e.code==='ORBITA_MAC')throw e;
    const message=({
      ENOENT:'O item não foi encontrado. Confira a pasta e o nome.',
      EEXIST:'Esse nome já existe. Escolha outro para preservar o item atual.',
      ENOSPC:'Não há espaço suficiente no Mac para concluir a gravação.',
      EXDEV:'Para mover entre discos, faça uma cópia e confira o resultado no Finder.',
      EPERM:'O macOS não permitiu o acesso. Confira a permissão para esta pasta.',
      EACCES:'O macOS não permitiu o acesso. Confira a permissão para esta pasta.',
      EROFS:'Esta pasta é somente para leitura.'
    })[e.code];
    fail(message||'Não foi possível concluir a operação. Confira a pasta no Finder antes de tentar novamente.');
  }
}
function safeName(name){
  const normalized=fold(name);
  return !!name && name===name.trim() && Buffer.byteLength(name)<=255 &&
    !/^[.~]|\.$|[\\/:\p{C}\p{Zl}\p{Zp}]/u.test(name.normalize('NFKC')) &&
    (!windows||(!/[<>"|?*~]/.test(normalized)&&!/^(?:con|aux|prn|nul|com[0-9]|lpt[0-9]|conin\$|conout\$)(?:\.|$)/.test(normalized))) &&
    !secret.test(normalized) && !bundle.test(normalized) &&
    !['library','biblioteca','node_modules','applications','aplicativos','system','sistema','ssh','gnupg'].includes(normalized);
}
function same(a,b){return !!a&&!!b&&a.dev===b.dev&&a.ino===b.ino}
const fileOK=(s,name)=>s.isFile()&&s.nlink===1&&!(s.mode&0o111)&&files.has(suffix(name));
const rejected='Escolha uma pasta ou um arquivo comum. Atalhos, programas e itens privados ficam de fora.';
const inspect=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const fresh='Esse nome já existe. Escolha outro para preservar o item atual.';
const invalid='Informe o caminho a partir de Órbita, Mesa, Documentos, Downloads ou da Pasta escolhida.';
function canonicalBase(base){
  check(typeof base==='string'&&path.isAbsolute(base)&&path.resolve(base)!==path.parse(path.resolve(base)).root&&(!windows||/^[A-Za-z]:[\\/]/.test(base)),invalid);
  // macOS gives processes a /var/folders/... temporary directory. Expand only
  // the platform aliases, never an arbitrary symlink supplied by the caller.
  const absolute=path.resolve(base);
  return process.platform==='darwin'?absolute.replace(/^\/(var|tmp)(?=\/)/,'/private/$1'):absolute;
}
function createFiles({home=os.homedir(),folder}={}){
  const base=canonicalBase(home);
  const roots={'Órbita':path.join(base,'Documents','Órbita'),Mesa:path.join(base,'Desktop'),
    Documentos:path.join(base,'Documents'),Downloads:path.join(base,'Downloads')};
  if(folder){
    const selected=canonicalBase(folder);
    const local=selected.startsWith(base+path.sep);
    const temporary=selected.startsWith(canonicalBase(os.tmpdir())+path.sep);
    check((local||temporary||/^\/Volumes\/[^/]+\/.+/.test(selected))&&selected!==base&&
      selected.slice(path.parse(selected).root.length).split(path.sep).every(safeName),'Escolha uma pasta de trabalho sem itens de sistema.');
    roots.Pasta=selected;
  }
  function parse(value){
    check(typeof value==='string'&&value.length>0&&value.length<=900&&value===value.trim(),invalid);
    const [root,...parts]=value.normalize('NFC').replace(/\/$/,'').split('/');
    const key=aliases.get(fold(root));
    check(key,invalid);
    check(roots[key],'Escolha a pasta de trabalho no Mac antes de continuar.');
    check(parts.length<=24&&parts.every(safeName),rejected);
    return {key,parts,full:path.join(roots[key],...parts),label:[key,...parts].join('/')};
  }
  function plan(action){
    check(action&&typeof action==='object'&&!Array.isArray(action),'Confira a ação de arquivo.');
    const item=parse(action.path),type=action.type;
    const ext=suffix(item.full);
    let description,target,query;
    switch(type){
      case 'mkdir': description='Criar a pasta '+item.label;break;
      case 'write':
        check(textTypes.has(ext),'Para criar um texto, use .txt, .md, .csv, .tsv ou .json.');
        check(typeof action.text==='string'&&!action.text.includes('\0')&&Buffer.byteLength(action.text)<=128*1024,
          'O texto deve ter até 128 KB e não pode conter dados binários.');
        description='Criar '+item.label+' · '+[...action.text].length+' caracteres';break;
      case 'saveImage':
        check(photoTypes.has(ext),'Use uma foto PNG, JPEG ou WebP.');
        description='Salvar a imagem em '+item.label;break;
      case 'list': description='Listar nomes em '+item.label;break;
      case 'find':
        check(typeof action.query==='string'&&action.query.trim()&&action.query.length<=100&&
          !/[\p{C}\\/\p{Zl}\p{Zp}]/u.test(action.query),'Escreva uma parte do nome que você quer encontrar.');
        query=action.query.trim();
        description='Procurar “'+query+'” em '+item.label;break;
      case 'copy':case 'move':
        target=parse(action.to);
        check(item.parts.length&&target.parts.length&&files.has(ext)&&suffix(target.full)===ext,
          'Indique dois nomes completos do mesmo tipo de arquivo.');
        check(fold(item.full)!==fold(target.full),'Escolha um destino diferente do arquivo original.');
        description=(type==='copy'?'Copiar ':'Mover ')+item.label+' para '+target.label;break;
      default:fail('Ação de arquivo indisponível.');
    }
    return {item,type,target,query,description};
  }

  // Walk one directory at a time, refusing every intermediate symlink.
  // Only mkdir may create missing subdirectories. The dedicated Órbita
  // folder itself is also created by the first approved save.
  function walk(item,{create=false,output=false}={}){
    let p=path.parse(item.full).root,created=false;
    const steps=item.full.slice(p.length).split(path.sep);
    for(const [i,part] of steps.entries()){
      p=path.join(p,part);
      const last=i===steps.length-1;
      let st=inspect(p);
      if(last&&output){check(!st,fresh);return}
      if(!st&&((create&&p.startsWith(roots[item.key]+path.sep))||
         ((create||output)&&item.key==='Órbita'&&(p===roots['Órbita']||p===roots.Documentos)))){
        fs.mkdirSync(p,{mode:0o700});
        st=inspect(p);created=true;
      }
      check(st,'O item não existe. Confira o nome ou crie a pasta primeiro.');
      check(st.isDirectory()||(last&&!create&&item.parts.length&&fileOK(st,part)),rejected);
      if(last)return {st,created};
    }
    fail(invalid);
  }
  function create(item,writer){
    walk(item,{output:true});
    const fd=fs.openSync(item.full,C.O_CREAT|C.O_EXCL|C.O_WRONLY|C.O_NOFOLLOW,0o600);
    try{
      const size=writer(fd);
      fs.fsyncSync(fd);
      const actual=fs.fstatSync(fd);
      check(actual.size===size&&same(actual,walk(item).st),'Não consegui verificar o arquivo gravado. Confira o destino no Finder.');
    }finally{fs.closeSync(fd)}
  }
  function save(item,bytes){
    create(item,fd=>{fs.writeFileSync(fd,bytes);return bytes.length});
    return 'Arquivo salvo em '+item.label+'.';
  }
  function saveImage(value,buffer){
    return guarded(()=>{
      const {item}=plan({type:'saveImage',path:value});
      check(Buffer.isBuffer(buffer)&&buffer.length<=26*1024*1024,'Use uma imagem de até 26 MB.');
      const ext=suffix(item.full);
      const valid=ext==='.png'?buffer.subarray(0,8).toString('hex')==='89504e470d0a1a0a':
        ext==='.webp'?buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP':
        buffer.subarray(0,3).toString('hex')==='ffd8ff';
      check(valid,'O tipo de imagem não corresponde à extensão do arquivo.');
      return save(item,buffer);
    });
  }
  function transfer({item,target,type}){
    const {st}=walk(item);
    check(st.isFile(),rejected);
    const fd=fs.openSync(item.full,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
    try{
      const original=fs.fstatSync(fd);
      check(same(original,st)&&fileOK(original,item.full),rejected);
      if(type==='move'){
        // rename(2) silently replaces a name. A same-disk exclusive link
        // reserves the new name before removing the old one.
        walk(target,{output:true});
        check(same(walk(item).st,original),rejected);
        fs.linkSync(item.full,target.full);
        const both=fs.fstatSync(fd);
        check(both.nlink===2&&same(both,inspect(item.full))&&same(both,inspect(target.full)),
          'Confira os dois nomes no Finder. A origem foi preservada.');
        fs.unlinkSync(item.full);
      }else{
        check(original.size<=128*1024*1024,'Para copiar arquivos com mais de 128 MB, use o Finder.');
        create(target,out=>{
          const chunk=Buffer.alloc(64*1024);
          let bytes=0;
          while(bytes<original.size){
            const count=fs.readSync(fd,chunk,0,Math.min(chunk.length,original.size-bytes),null);
            check(count>0,'O arquivo mudou durante a cópia. Confira a origem e o destino.');
            fs.writeFileSync(out,chunk.subarray(0,count));
            bytes+=count;
          }
          const latest=fs.fstatSync(fd);
          check(original.size===latest.size&&original.mtimeMs===latest.mtimeMs,'A origem mudou. Confira a cópia no Finder.');
          return bytes;
        });
      }
      const result=walk(target).st;
      check(result.size===original.size&&(type==='copy'||same(result,original)),'Confira o resultado no Finder.');
      return (type==='move'?'Arquivo movido para ':'Arquivo copiado para ')+target.label+'.';
    }finally{fs.closeSync(fd)}
  }
  function scan({item,query}){
    check(walk(item).st.isDirectory(),'Selecione uma pasta para consultar os nomes.');
    const queue=[item],found=[];
    const until=Date.now()+600;
    let visited=0,partial=false;
    while(queue.length){
      const parent=queue.shift();
      try{
        check(walk(parent).st.isDirectory(),rejected);
        const dir=fs.opendirSync(parent.full);
        try{
          for(let entry;(entry=dir.readSync());){
            if(++visited>750||Date.now()>until||found.length>=40){partial=true;queue.length=0;break}
            const name=entry.name;
            if(!safeName(name))continue;
            const child={key:item.key,parts:[...parent.parts,name],full:path.join(parent.full,name)};
            const rel=child.parts.slice(item.parts.length).join('/');
            if(rel.length>350||child.parts.length>24){partial=true;continue}
            const st=inspect(child.full);
            if(!st||(!st.isDirectory()&&!fileOK(st,name)))continue;
            if(!query||fold(name).includes(fold(query)))found.push(rel+(st.isDirectory()?'/':''));
            if(query&&st.isDirectory()){
              if(child.parts.length-item.parts.length<=4&&queue.length<40)queue.push(child);
              else partial=true;
            }
          }
        }finally{dir.closeSync()}
      }catch(e){if(parent===item)throw e;partial=true}
    }
    found.sort((a,b)=>a.localeCompare(b,'pt-BR'));
    let text=found.length?'Em '+item.label+'\n'+found.join('\n'):'Nenhum item compatível em '+item.label+'.';
    if(text.length>3500){text=text.slice(0,text.lastIndexOf('\n',3500));partial=true}
    return text+(partial?'\nResultado parcial. Escolha uma subpasta para refinar.':'');
  }
  function execute(action){
    return guarded(()=>{
      const job=plan(action);
      switch(job.type){
        case 'mkdir':{
          const {created}=walk(job.item,{create:true});
          return (created?'Pasta criada em ':'A pasta já existe em ')+job.item.label+'.';
        }
        case 'list':case 'find':return scan(job);
        case 'write':return save(job.item,Buffer.from(action.text,'utf8'));
        case 'copy':case 'move':return transfer(job);
        default:fail('Escolha uma imagem da conversa para salvar.');
      }
    });
  }
  return {
    describe:action=>guarded(()=>plan(action).description),
    resolve:value=>guarded(()=>{const item=parse(value);walk(item);return item.full}),
    execute,saveImage
  };
}
module.exports={createFiles};
