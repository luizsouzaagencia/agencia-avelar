'use strict';
// Materiais já autorizados pelo serviço local. Não busca URLs nem acessa a interface do editor.
const fs=require('node:fs/promises'),path=require('node:path');
const {run,input,probe,context,maxBytes}=require('./capcut-media-io.cjs');
const {bad,text}=require('./capcut-timeline.cjs');
const W=1080,H=1920,rate=30;
const formats={'.jpg':'jpeg_pipe','.jpeg':'jpeg_pipe','.png':'png_pipe','.webp':'webp_pipe'};
const clamp=v=>Math.min(1,Math.max(0,v));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const raw=(name,pix='rgb24',w=W)=>['-f','rawvideo','-pixel_format',pix,'-video_size',w+'x'+H,'-framerate','30','-i',name];
const bytes=(dir,name,data)=>fs.writeFile(path.join(dir,name),data,{mode:0o600,flag:'wx'});

async function material(ctx,source,kind,start,frames){
  if(typeof source!=='string'||!path.isAbsolute(source)||!['video','image'].includes(kind))throw bad('Escolha uma imagem ou um vídeo local.');
  const stat=await fs.lstat(source);
  if(!stat.isFile()||stat.size<=0||stat.size>maxBytes)throw bad('Confira o tamanho e o local do material.');
  const ext=path.extname(source).toLowerCase();
  if(kind==='video'){
    if(!['.mov','.mp4'].includes(ext))throw bad('Use um vídeo MP4 ou MOV.');
    const m=await probe(ctx,source);
    const seconds=Number(m.video?.duration)||m.duration;
    if(!m.video||start>=seconds||start+frames/rate>seconds+.067)throw bad('O trecho não cabe nesse vídeo. Ajuste a entrada ou a duração.');
    return input(source,'mov',['-ss',String(start)]);
  }
  if(!Object.hasOwn(formats,ext))throw bad('Use uma foto PNG, JPEG ou WebP.');
  // O importador de projetos não aceita WebP diretamente. A imagem só é decodificada aqui.
  return ext==='.webp'?['-threads','2','-protocol_whitelist','file','-max_pixels','16777216','-codec_whitelist','webp','-f','webp_pipe','-i',source]:
    input(source,formats[ext]);
}

// Somente uma imagem é decodificada. A sombra segue a proporção original e a bandeja
// não recorta produtos nem estica a imagem, inclusive quando há transparência.
async function plate(ctx,args,end,industrial,page){
  const half=!end&&['left','right'].includes(page);
  const cut=half?'crop=iw/2:ih:'+(page==='right'?'iw/2':'0')+':0,':'';
  const maxW=industrial?(end?984:1012):(end?906:932),maxH=end?796:1100;
  const decoded=await run(ctx,[...args,'-map','0:v:0','-frames:v','1','-vf',
    cut+'scale='+maxW+':'+maxH+':force_original_aspect_ratio=decrease:flags=lanczos,format=rgba',
    '-c:v','pam','-f','image2pipe','pipe:1'],{binary:true,max:W*H*4+1024});
  const k=decoded.indexOf('ENDHDR\n')+7;
  const match=/WIDTH (\d+)\s+HEIGHT (\d+)\s+DEPTH 4/.exec(decoded.toString('ascii',0,k));
  if(!match)throw bad('Não foi possível ler o produto para a composição.');
  const w=+match[1],h=+match[2],cx=W/2,cy=end?664:795;
  if(!w||!h||decoded.length-k!==4*w*h)throw bad('A foto recebida está incompleta.');
  const left=Math.round(cx-w/2),top=Math.round(cy-h/2),pixels=Buffer.alloc(W*H*3);
  const edge=industrial?2:21,halfW=w/2+edge,halfH=h/2+edge;
  const corner=industrial?3:33;
  function rounded(x,y){
    const dx=Math.abs(x)-halfW+corner,dy=Math.abs(y)-halfH+corner;
    return Math.sqrt(Math.max(0,dx)**2+Math.max(0,dy)**2)+Math.min(0,Math.max(dx,dy))-corner;
  }
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=3){
    const u=x/W,v=y/H;
    const light=Math.exp(-1.55*((u-.13)**2+(v-.04)**2*2))*.87+.12*(1-v)+.06*Math.cos(9*u+6*v);
    const shadow=1-(end ? .15 : .43)*Math.exp(-(Math.max(0,rounded(x-cx,y-cy-24))**2)/3800);
    const a=clamp(.5-rounded(x-cx,y-cy));
    // Textura determinística para suavizar as faixas de cor na compressão.
    const grain=(((Math.imul(i+1,2654435761)>>>24)/255)-.5)*2;
    const back=(low,high,stroke=255)=>Math.max(0,Math.min(255,((low+(high-low)*light)*shadow+grain)*(1-a)+a*stroke));
    pixels[i]=industrial?back(8,43,230):end?back(239,255):back(10,64);
    pixels[i+1]=industrial?back(11,46,148):end?back(232,250):back(51,117);
    pixels[i+2]=industrial?back(16,52,58):end?back(207,235):back(44,87);
    const col=x-left,row=y-top;
    if(col>=0&&col<w&&row>=0&&row<h){
      const j=k+4*(row*w+col),opacity=decoded[j+3]/255;
      for(let ch=0;ch<3;ch++)pixels[i+ch]=Math.round(255+(decoded[j+ch]-255)*opacity);
    }
  }
  await bytes(ctx.dir,'bandeja.rgb',pixels);
  return raw('bandeja.rgb');
}

// ASS recebe só texto simples. Os dados de oferta nunca entram nas opções do FFmpeg.
function card({theme,title='',price='',cta='Saiba mais'},frames){
  const field=(value,n)=>{
    if(value==null)return '';
    const label=text(String(value));
    if(label.length>n)throw bad('Encurte os textos da oferta para manter a leitura no celular.');
    return label;
  };
  const name=field(title,60),money=field(price,24),action=field(cta,34)||'Saiba mais';
  const stop='0:00:'+String(Math.ceil(frames/rate)).padStart(2,'0')+'.00';
  const dark=theme==='industrial',ink=dark?'&H00F3F7FF':'&H00334B13';
  const rows=['[Script Info]','ScriptType: v4.00+','PlayResX: 1080','PlayResY: 1920','WrapStyle: 2','ScaledBorderAndShadow: yes',
    '[V4+ Styles]','Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
    'Style: Oferta,Avenir Next,66,'+ink+','+ink+',&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1',
    '[Events]','Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text'];
  const line=(level,style,content)=>rows.push('Dialogue: '+level+',0:00:00.00,'+stop+',Oferta,,0,0,0,,{'+style+'}'+content);
  const size=(s,width,limit)=>Math.min(limit,Math.floor(width/Array.from(s,c=>/[MW@%]/.test(c)?1.01:/[il., !]/.test(c)?.32:/[A-ZÁ-Ú]/.test(c)?.78:.61).reduce((a,b)=>a+b,0)));
  const position=(x,y)=>'\\pos('+x+','+y+')';
  if(name){
    const words=name.split(' ');
    const split=words.slice(1).map((_,i)=>[words.slice(0,i+1).join(' '),words.slice(i+1).join(' ')])
      .sort((a,b)=>Math.max(...a.map(x=>x.length))-Math.max(...b.map(x=>x.length)))[0];
    const titles=name.length>28&&split?split:[name];
    const px=Math.min(...titles.map(s=>size(s,930,titles.length===1?72:49)));
    titles.forEach((s,i)=>line(1,position(540,titles.length===1?164:148+i*54)+'\\fs'+px,s));
  }
  if(money)line(1,position(540,1250)+'\\fs'+size(money,910,146),money);
  const y=money?1472:1312;
  // Botão arredondado, com a mesma margem lateral para chamadas curtas ou longas.
  line(0,'\\an7'+position(130,y-76)+'\\1c'+(dark?'&H149AFE&':'&H3B5C0F&')+'\\p1',
    'm 76 0 l 744 0 b 786 0 820 34 820 76 b 820 118 786 152 744 152 l 76 152 b 34 152 0 118 0 76 b 0 34 34 0 76 0');
  line(1,position(540,y-1)+'\\1c'+(dark?'&H16100A&':'&HFAFFFF&')+'\\fs'+size(action,716,63),action);
  return rows.join('\n')+'\n';
}

// O filtro perspective amostra posições fracionárias. O zoompan comum arredonda
// o recorte a pixels inteiros, produzindo saltos em ilustrações com traços finos.
function pushIn(frames,amount){
  const p='('+amount+'*(1-cos(PI*on/'+Math.max(1,frames-1)+'))/4)';
  const x='W*'+p,y='H*'+p;
  return "perspective=x0='"+x+"':y0='"+y+"':x1='W-"+x+"':y1='"+y+"':x2='"+x+"':y2='H-"+y+"':x3='W-"+x+"':y3='H-"+y+"':eval=frame:interpolation=cubic";
}
async function render({dir,theme,page,source,kind,start=0,frames,output,signal,style=kind==='image'?'fit':'cover',zoom=1,x=.5,y=.45,insert=false,backdrop,arrow=false,guide=false},end){
  signal?.throwIfAborted();
  if(!Number.isInteger(frames)||frames<1||frames>900||!Number.isFinite(start)||start<0||start>1800)throw bad('Confira a entrada e os quadros do plano.');
  if(typeof output!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,150}\.mp4$/.test(output))throw bad('Dê ao plano um nome MP4 local simples.');
  if(!['fit','full','cover','clean'].includes(style))throw bad('Estilo de plano inválido.');
  if(![x,y,zoom].every(Number.isFinite)||x<0||x>1||y<0||y>1||zoom<1||zoom>3)throw bad('Confira o enquadramento do plano.');
  const ctx=await context(dir,signal);
  try{
    const destination=path.join(ctx.root,output);
    const existing=await fs.lstat(destination).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(existing)throw bad('Esse arquivo de vídeo já existe. Use outro nome.');
    const still=kind==='image',tray=still&&(style==='fit'||end);
    let args=await material(ctx,source,kind,start,frames);
    if(backdrop&&(!still||end||backdrop.kind!=='video'))throw bad('Confira a filmagem de fundo do mockup.');
    let f='[0:v:0]';
    if(backdrop){
      // A arte mantém a proporção e o canal alfa. O fundo é um corte
      // independente do acervo, sem voz ou legenda, com movimento contínuo.
      const n=Math.min(frames,Math.floor(backdrop.duration*rate+.0001));
      if(!(n>=2))throw bad('Filmagem de fundo curta demais.');
      args.push(...await material(ctx,backdrop.file,'video',backdrop.start||0,n));
      f='[1:v]setpts=PTS-STARTPTS,fps=30,trim=end_frame='+n+',setpts=PTS*'+(frames/n)+',fps=30,tpad=stop_mode=clone:stop=10,trim=end_frame='+frames+
        ',scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,eq=brightness=-0.11:saturation=0.88[bg];'+
        '[0:v]scale=1028:928:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,setsar=1,format=rgba[art];'+
        "[bg][art]overlay=x=(W-w)/2:y='825-h/2+48*pow(max(0,1-t/0.15),3)-12*t/"+(frames/rate)+"':eof_action=repeat,format=yuv420p";
      if(guide){
        // A folha deve permanecer inteira acima da legenda, com entrada
        // curta e uma sombra. Reduza o contraste do fundo em movimento.
        f=f.split('eq=brightness=')[0]+
          'scale=270:480,boxblur=7:2,scale=1080:1920,eq=brightness=-0.22:saturation=0.7[bg];'+
          '[0:v]scale=982:1160:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,setsar=1,format=rgba,'+
          'pad=iw+12:ih+12:6:6:color=0xfff8eb,split[art][copy];'+
          '[copy]colorchannelmixer=rr=0:gg=0:bb=0:aa=0.6,pad=iw+80:ih+80:40:40:color=black@0,boxblur=18:1[shade];'+
          "[bg][shade]overlay=x=(W-w)/2:y='736-h/2+46*pow(max(0,1-t/0.22),3)-16*t/"+(frames/rate)+"'[base];"+
          "[base][art]overlay=x=(W-w)/2:y='716-h/2+46*pow(max(0,1-t/0.22),3)-16*t/"+(frames/rate)+"',format=yuv420p";
      }
      if(arrow&&!guide){
        const ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1080','PlayResY: 1920','ScaledBorderAndShadow: yes','[V4+ Styles]',
          'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
          'Style: CTA,Arial,72,&H002020E0,&H002020E0,&H00FFFFFF,&H60000000,0,0,0,0,100,100,0,0,1,5,3,7,0,0,0,1',
          '[Events]','Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text',
          String.raw`Dialogue: 0,0:00:00.00,0:00:30.00,CTA,,0,0,0,,{\move(485,1604,485,1650,0,300)\p1}m 30 0 l 80 0 80 54 110 54 55 122 0 54 30 54 30 0`].join('\n')+'\n';
        await bytes(ctx.dir,'seta.ass',ass);f+=',ass=seta.ass';
      }
    }else if(tray)args=await plate(ctx,args,!!end,theme==='industrial',page);
    if(!backdrop){
    if(!tray){
      if(style==='fit'){
        f+='scale=966:1110:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,pad=1080:1920:(ow-iw)/2:794-ih/2:color=0x174c3e,';
      }else{
        const sar='if(gt(sar,0),sar,1)';
        f+="crop=w='2*floor(min(iw,ih*9/16/"+sar+")/"+(2*zoom)+")':h='2*floor(min(ih,iw*16/9*"+sar+")/"+(2*zoom)+")':x=(iw-ow)*"+x+":y=(ih-oh)*"+y+",scale=1080:1920:flags=lanczos,";
      }
    }
    f+='setsar=1,format=yuv420p,';
    if(still){
      f+='trim=end_frame=1,loop=loop='+(frames-1)+':size=1:start=0,settb=1/30,setpts=N,fps=30:start_time=0,';
      if(style!=='clean'&&frames>1)f+=pushIn(frames,end ? .018 : insert ? .067 : tray ? .043 : .054)+',';
    }else f+='setpts=PTS-STARTPTS,fps=30:start_time=0,';
    f+='tpad=stop_mode=clone:stop=3,trim=end_frame='+frames+',setpts=N/(30*TB)';
    if(end){
      await bytes(ctx.dir,'oferta.ass',card(end,frames));
      f+=',ass=oferta.ass';
    }else if(style==='full'||style==='cover'){
      // Máscara suave apenas na zona de leitura. O topo preserva as cores da fonte.
      const strip=Buffer.alloc(2*H*4);
      for(let i=0;i<H*2;i++){
        const v=Math.floor(i/2)/H;
        strip.set([6,21,17,Math.round(255*(.59*ease((v-.473)/.325)-.115*ease((v-.81)/.19)))],i*4);
      }
      await bytes(ctx.dir,'luz.rgba',strip);
      args.push(...raw('luz.rgba','rgba',2));
      f+='[cena];[1:v]scale=1080:1920,format=yuva420p[mask];[cena][mask]overlay=0:0:eof_action=repeat';
    }
    }
    f+=',format=yuv420p[out]';
    await run(ctx,[...args,'-filter_complex',f,'-map','[out]','-an','-sn','-dn','-map_metadata','-1','-map_chapters','-1',
      '-frames:v',String(frames),'-r','30','-c:v','libx264','-preset','veryfast','-crf','16','-threads','3','-movflags','+faststart','plano.mp4']);
    const {video:v,audio}=await probe(ctx,'plano.mp4');
    if(audio||v?.codec_name!=='h264'||v.width!==W||v.height!==H||v.avg_frame_rate!=='30/1'||
       Number(v.nb_frames)!==frames||Math.abs(Number(v.duration)-frames/rate)>.001)
      throw bad('O plano não contém todos os quadros da edição.');
    signal?.throwIfAborted();
    const file=path.join(ctx.dir,'plano.mp4');
    await fs.chmod(file,0o600);
    await fs.link(file,destination);
    return destination;
  }finally{await fs.rm(ctx.dir,{recursive:true,force:true})}
}
async function renderShot(options){return render(options)}
async function renderEnd({dir,theme,source,frames=90,output,signal,price,cta,title}){
  return render({dir,theme,source,kind:'image',frames,output,signal,style:'fit'},{theme,price,cta,title});
}
module.exports={renderShot,renderEnd};
