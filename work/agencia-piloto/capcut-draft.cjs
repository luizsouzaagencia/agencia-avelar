'use strict';
// Formato local do CapCut Desktop 10.0.0 (Mac). Não editar um rascunho
// existente. Publicar no índice somente após validar a cópia completa.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {execFileSync,spawnSync}=require('node:child_process');
const assets=require('./capcut-assets.cjs'),schema=require('./capcut-schema.json');
const {bad,lines}=require('./capcut-timeline.cjs');
const uuid=()=>randomUUID().toUpperCase();
const us=n=>Math.floor(n*1000000/30);
const check=(ok,reason)=>{if(!ok)throw bad(reason||'Não foi possível validar a edição completa. Confira as faixas do projeto.')};
const write=(file,bytes)=>fs.writeFileSync(file,bytes,{mode:0o600,flag:'wx',flush:true});
const read=(dir,file)=>fs.readFileSync(assets.local(dir,file),{flag:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW});
const refs={
  video:['speeds','placeholder_infos','canvases','sound_channel_mappings','material_colors','vocal_separations'],
  text:['material_animations'],
  audio:['speeds','placeholder_infos','beats','sound_channel_mappings','vocal_separations']
};
function build(prepared,name,root){
  const {directory,tracks,frames,width,height,wide}=prepared;
  check(/^Orbita-[A-F0-9]{8}$/.test(name)&&Number.isInteger(frames)&&frames>0&&frames<=9000&&
    Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0&&fs.realpathSync(directory)===directory);
  const at=Date.now(),second=Math.floor(at/1000),duration=us(frames),folder=path.join(root,name);
  const draft=structuredClone(schema.header);
  draft.id=uuid();draft.duration=duration;
  Object.assign(draft.canvas_config,{width,height});
  function track(type){
    const t={attribute:0,flag:type==='text'?1:0,id:uuid(),is_default_name:true,name:'',track_color_tag:'',type,segments:[]};
    draft.tracks.push(t);
    return t;
  }
  function material(key){
    const mat=structuredClone(schema.materials[key]);
    mat.id=uuid();draft.materials[key].push(mat);
    return mat;
  }
  function add(t,from,to,file,text){
    check(Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&to>from&&to<=frames);
    const type=t.type,seg=structuredClone(schema.segments[type]);
    const mat=material(type+'s'),span=us(to)-us(from);
    seg.id=uuid();seg.material_id=mat.id;
    seg.track_render_index=draft.tracks.indexOf(t);
    seg.target_timerange={start:us(from),duration:span};
    seg.extra_material_refs=refs[type].map(key=>material(key).id);
    if(type==='text'){
      mat.group_id='import_'+at;
      mat.content.text=text;
      mat.content.styles[0].range=[0,Array.from(text).length];
      mat.content=JSON.stringify(mat.content);
      seg.render_index=14000+t.segments.length;
    }else{
      seg.source_timerange={start:0,duration:span};
      Object.assign(mat,{duration:span,path:file,unique_id:randomUUID().replaceAll('-','')});
      if(type==='video')Object.assign(mat,{material_name:path.basename(file),width,height});
      else mat.name=path.basename(file);
    }
    t.segments.push(seg);
  }
  const video=track('video'),catalog=[],seen=new Set();
  let size=0,cursor=0;
  for(const item of tracks){
    const {file,kind}=item,base=path.basename(file);
    check(!seen.has(file)&&assets.local(directory,base)===file);
    seen.add(file);
    size+=fs.statSync(file).size;
    const visual=kind==='video',sub=kind==='subtitle';
    check(visual?base==='C'+String(video.segments.length+1).padStart(2,'0')+'.mp4':
      sub?base==='Fala.srt':kind==='audio'&&/^(Voz|Musica|Efeito)\.wav$/.test(base));
    const len=visual?us(cursor+item.frames)-us(cursor):sub?0:duration;
    catalog.push({ai_group_type:'',create_time:second,duration:len,enter_from:0,extra_info:base,file_Path:file,
      height:visual?height:0,id:randomUUID(),import_time:second,import_time_ms:at*1000,item_source:1,
      material_color_tag:'',md5:'',metetype:visual?'video':sub?'none':'music',roughcut_time_range:{start:0,duration:len},
      sub_time_range:{duration:-1,start:-1},type:sub?2:0,width:visual?width:0});
    if(visual){add(video,cursor,cursor+item.frames,file);cursor+=item.frames}
  }
  check(cursor===frames);
  const subtitle=tracks.find(t=>t.kind==='subtitle');
  if(subtitle){
    const t=track('text');
    let end=0;
    for(const cue of assets.parse(read(directory,path.basename(subtitle.file)).toString('utf8'),'captions')){
      const from=Math.round(30*cue.t),to=Math.round(30*cue.f);
      check(from>=end&&to>from&&to<=frames,'Uma legenda não cabe na grade de 30 quadros por segundo.');
      add(t,from,to,null,lines(cue.w,wide?48:26));
      end=to;
    }
  }
  for(const a of tracks.filter(t=>t.kind==='audio'))add(track('audio'),0,frames,a.file);
  const common={draft_id:uuid(),draft_name:name,draft_fold_path:folder,draft_root_path:root,
    tm_duration:duration,tm_draft_create:at*1000,tm_draft_modified:at*1000};
  const meta={...schema.meta,...common,draft_timeline_materials_size_:size,
    draft_materials:[0,1,2,3,6,7,8].map(type=>({type,value:catalog.filter(c=>c.type===type)}))};
  const entry={...schema.index,...common,draft_timeline_materials_size:size,
    draft_json_file:path.join(folder,'draft_info.json'),draft_cover:path.join(folder,meta.draft_cover)};
  const store={draft_materials:[],draft_virtual_store:[
    {type:0,value:[{creation_time:0,display_name:'',filter_type:0,id:'',import_time:0,import_time_us:0,material_color_tag:'',sort_sub_type:0,sort_type:0,subdraft_filter_type:0}]},
    {type:1,value:catalog.map(c=>({child_id:c.id,parent_id:''}))},{type:2,value:[]}]};
  const layout={dockItems:[{dockIndex:0,ratio:1,timelineIds:[draft.id],timelineNames:[draft.id]}],layoutOrientation:1};
  const settings='[General]\ncloud_last_modify_platform=mac\ndraft_create_time='+second+'\ndraft_last_edit_time='+second+'\nreal_edit_keys=1\nreal_edit_seconds=0\n';
  return {draft,meta,store,entry,layout,settings};
}
function running(){
  const proc=spawnSync('/usr/bin/pgrep',['-x','-u',String(process.getuid()),'CapCut'],{timeout:2500});
  check([0,1].includes(proc.status));return proc.status===0;
}
function copyHash(file){
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  const hash=createHash('sha256'),buffer=Buffer.allocUnsafe(256*1024);
  try{
    let n;
    while((n=fs.readSync(fd,buffer,0,buffer.length,null))>0)hash.update(buffer.subarray(0,n));
    return hash.digest('hex');
  }finally{fs.closeSync(fd)}
}
function register(prepared,name,root,cover,verify,isOpen=()=>false){
  const index='root_meta_info.json';
  verify();
  check(fs.realpathSync(root)===root&&fs.lstatSync(root).isDirectory()&&fs.statSync(assets.local(root,index)).size<32*1024*1024);
  const original=read(root,index),library=JSON.parse(original),items=library.all_draft_store;
  check(library.root_path===root&&Array.isArray(items)&&Number.isSafeInteger(library.draft_ids)&&
    library.draft_ids>=0&&!items.some(e=>e.draft_name===name),'Confira a biblioteca de projetos locais do CapCut.');
  const {draft,meta,store,entry,layout,settings}=build(prepared,name,root);
  const live=isOpen();
  const folder=live?path.join(path.dirname(root),'.orbita-'+uuid()):entry.draft_fold_path,tmp=path.join(root,'.orbita-'+uuid()+'.tmp');
  // A reserva usa mkdir exclusivo. Na falha, só removemos arquivos desta tentativa.
  const created=[];
  const media=path.join(folder,'Resources','Media');
  function put(file,data){
    const target=path.join(folder,file),bytes=Buffer.from(data);
    write(target,bytes);created.push(target);
    check(read(folder,file).equals(bytes));
  }
  verify();
  fs.mkdirSync(folder,{mode:0o700});
  let staged=false;
  try{
    fs.mkdirSync(path.join(folder,'Resources'),{mode:0o700});
    // A edição na App Store é isolada. O CapCut lê sua própria biblioteca,
    // mas o acesso a uma pasta de trabalho externa não é garantido.
    fs.mkdirSync(media,{mode:0o700});
    const mediaPaths=new Map();
    for(const item of prepared.tracks){
      verify();
      const file=path.basename(item.file),dest=path.join(media,file);
      fs.copyFileSync(assets.local(prepared.directory,file),dest,fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE);
      created.push(dest);
      fs.chmodSync(dest,0o600);
      check(copyHash(assets.local(media,file))===item.digest,'A cópia de uma faixa divergiu da origem.');
      mediaPaths.set(item.file,path.join(entry.draft_fold_path,'Resources','Media',file));
    }
    for(const a of [...draft.materials.videos,...draft.materials.audios])a.path=mediaPaths.get(a.path);
    for(const group of meta.draft_materials)for(const a of group.value)a.file_Path=mediaPaths.get(a.file_Path);
    put('draft_info.json',JSON.stringify(draft));
    put('draft_meta_info.json',JSON.stringify(meta));
    put('draft_virtual_store.json',JSON.stringify(store));
    put('timeline_layout.json',JSON.stringify(layout));
    put('draft_settings',settings);
    put(meta.draft_cover,cover);
    const saved=JSON.parse(read(folder,'draft_info.json'));
    const video=saved.tracks[0].segments;
    check(video.length===prepared.tracks.filter(t=>t.kind==='video').length&&
      video.reduce((sum,s)=>sum+s.target_timerange.duration,0)===saved.duration&&
      saved.materials.audios.length===prepared.tracks.filter(t=>t.kind==='audio').length);
    for(const a of [...saved.materials.videos,...saved.materials.audios])
      check(assets.local(media,path.basename(a.path))&&a.path===path.join(entry.draft_fold_path,'Resources','Media',path.basename(a.path)));
    // Com o editor ativo, só entregar uma pasta completa. O índice pertence ao CapCut.
    if(live){
      verify();
      check(!fs.existsSync(entry.draft_fold_path));
      fs.renameSync(folder,entry.draft_fold_path);
      return {name,clips:video.length,captions:saved.materials.texts.length,audio:saved.materials.audios.length,frames:prepared.frames};
    }
    items.unshift(entry);library.draft_ids=Math.max(library.draft_ids+1,items.length);
    write(path.join(prepared.directory,'indice-anterior.json'),original);
    write(tmp,JSON.stringify(library));staged=true;
    check(JSON.parse(fs.readFileSync(tmp)).all_draft_store[0].draft_id===meta.draft_id);
    verify();
    check(!isOpen()&&read(root,index).equals(original),'A biblioteca mudou. Nenhum projeto existente foi alterado.');
    fs.renameSync(tmp,path.join(root,index));
    return {name,clips:video.length,captions:saved.materials.texts.length,audio:saved.materials.audios.length,frames:prepared.frames};
  }catch(e){
    if(staged)try{fs.unlinkSync(tmp)}catch{}
    for(const file of created)try{fs.unlinkSync(file)}catch{}
    for(const d of [media,path.join(folder,'Resources'),folder])try{fs.rmdirSync(d)}catch{}
    throw e;
  }
}
function preflight(){
  check(process.platform==='darwin','A montagem nativa exige o CapCut Desktop no Mac.');
  const version=execFileSync('/usr/bin/plutil',['-extract','CFBundleShortVersionString','raw','-o','-',
    '/Applications/CapCut.app/Contents/Info.plist'],{encoding:'utf8',timeout:3000}).trim();
  check(version===schema.header.platform.app_version,'A versão do CapCut mudou. A montagem direta requer validação nesta versão.');
  running();
}
function create({prepared,name,dir,row,verify}){
  const root=path.join(os.homedir(),'Movies','CapCut','User Data','Projects','com.lveditor.draft');
  const cover=read(dir,row.files.thumbnail);
  check(assets.sha(cover)===row.digests.thumbnail);
  return register(prepared,name,root,cover,verify,running);
}
module.exports={build,register,preflight,create};
