'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {bad}=require('./capcut-timeline.cjs');
const root=path.join(process.env.LOCALAPPDATA,'CapCut','Apps');
const exe=path.join(root,'CapCut.exe');
function probe(){
 const installed=fs.existsSync(exe);
 const version=installed?fs.readdirSync(root).filter(v=>/^\d+(\.\d+){3}$/.test(v)&&fs.existsSync(path.join(root,v,'CapCut.exe'))).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0]:undefined;
 return {installed,version,controller:false,issue:installed?'Importe as cenas, faixas WAV e legendas SRT da pasta de intercâmbio em um projeto novo.':'CapCut não localizado no perfil do Windows.'};
}
function open(folder){
 if(folder&&(!path.isAbsolute(folder)||!fs.lstatSync(folder).isDirectory()))throw bad('Pasta indisponível.');
 if(!folder&&!probe().installed)throw bad('Instale o CapCut para Windows.');
 return new Promise((resolve,reject)=>{
   const child=spawn(folder?path.join(process.env.SystemRoot,'explorer.exe'):exe,folder?[folder]:[],{stdio:'ignore',detached:true});
   child.once('error',()=>reject(bad('Falha ao abrir o aplicativo no Windows.')));
   child.once('spawn',()=>{child.unref();resolve()});
 });
}
// Portable Shotcut/MLT timeline and individual CapCut imports. Never touch the user's drafts.
function exchange({directory,tracks,width,height,frames}){
 const clips=tracks.filter(t=>t.kind==='video'),audio=tracks.filter(t=>t.kind==='audio');
 if(!clips.length||clips.reduce((s,t)=>s+t.frames,0)!==frames)throw bad('Duração das cenas divergente.');
 const lists=[clips,...audio.map(t=>[t])],sources=[],playlists=[],lanes=[];
 for(const [i,list] of lists.entries()){
   const entries=[];
   for(const t of list){
     const id='source'+sources.length,name=path.basename(t.file),out=(t.frames||frames)-1;
     if(path.dirname(t.file)!==directory||!/^(C\d+\.mp4|(?:Voz|Musica|Efeito)\.wav)$/.test(name))throw bad('Faixa inválida.');
     sources.push('<producer id="'+id+'" in="0" out="'+out+'"><property name="resource">'+name+'</property><property name="mlt_service">avformat</property></producer>');
     entries.push('<entry producer="'+id+'" in="0" out="'+out+'"/>');
   }
   playlists.push('<playlist id="list'+i+'"><property name="shotcut:'+(i?'audio':'video')+'">1</property>'+entries.join('')+'</playlist>');
   lanes.push('<track producer="list'+i+'"'+(i?' hide="video"':'')+'/>');
 }
 const mix=audio.map((_,i)=>'<transition><property name="a_track">0</property><property name="b_track">'+(i+1)+'</property><property name="mlt_service">mix</property><property name="always_active">1</property><property name="sum">1</property></transition>');
 const xml=['<?xml version="1.0" encoding="UTF-8"?>','<mlt producer="timeline">','<profile width="'+width+'" height="'+height+'" progressive="1" frame_rate_num="30" frame_rate_den="1" sample_aspect_num="1" sample_aspect_den="1" display_aspect_num="'+width+'" display_aspect_den="'+height+'"/>',...sources,...playlists,'<tractor id="timeline" in="0" out="'+(frames-1)+'">',...lanes,...mix,'</tractor></mlt>'];
 fs.writeFileSync(path.join(directory,'timeline.mlt'),xml.join('\n'),{flag:'wx'});
 fs.writeFileSync(path.join(directory,'IMPORTAR.txt'),'CapCut para Windows: crie um projeto vazio a 30 fps. Importe os arquivos C*.mp4 em ordem numérica, sem intervalos. Alinhe os WAV presentes em faixas separadas no instante zero. Importe Fala.srt se disponível. Os efeitos já renderizados nos clipes não são camadas nativas. timeline.mlt é para editores MLT, não para o CapCut.',{flag:'wx'});
}
module.exports={probe,open,exchange};
