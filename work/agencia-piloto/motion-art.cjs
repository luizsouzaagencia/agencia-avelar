'use strict';
// Trusted HyperFrames compositions. Only the text, numeric timing, crop and
// enumerated art-direction choices cross the boundary from the storyboard.
const styles={editorial:'Editorial',botanical:'Botânica',kinetic:'Cinética',studio:'Estúdio'};
const palettes={
  clay:['#562315','#f8ebd4','#ba5934','#eda978','#82361f'],
  forest:['#103e30','#faf1d4','#478358','#edc547','#1e5938'],
  ink:['#111317','#f5f5eb','#637152','#d0fc47','#25292f'],
  cobalt:['#0b1757','#f1f6ff','#2750eb','#b0eaff','#142fb7'],
  noir:['#171717','#f9f6f1','#666467','#c8c5c0','#323232'],
  rose:['#53152a','#fff1e7','#b9486c','#f2b5aa','#86223e']
};
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const element=(cls,inside='')=>'<div class="'+cls+'">'+inside+'</div>';

// Narrow, backlit leaves with midribs and secondary veins on curved stems.
function sprig(k){
  const blades=[[174,533,-61,.8],[190,443,61,.95],[202,357,-49,1.09],[204,269,50,.93],[191,181,-36,.75],[185,146,23,.7]];
  const leaf=([x,y,r,s],i)=>{
    const veins=Array.from({length:11},(_,j)=>{
      const t=j/12,a=20+154*t,b=6+37*Math.sin(Math.PI*(t+.12)),c=a+20+10*t;
      return '<path d="M0 -'+a+' Q-'+(b*.7)+' -'+a+' -'+b+' -'+c+' M0 -'+a+' Q'+(b*.6)+' -'+a+' '+b+' -'+(c+5)+'"/>';
    }).join('');
    return '<g transform="translate('+x+' '+y+') rotate('+r+') scale('+s+')"><g class="blade">'+
      '<path d="M0 0C-73-38-76-115-4-213Q-6-198 19-163C77-73 45-23 0 0" fill="url(#leaf'+k+')" />'+
      '<path d="M0 0Q-11-147-4-213Q-6-198 19-163C77-73 45-23 0 0" fill="var(--ink)" opacity="'+(i%2?.26:.18)+'"/>'+
      '<g stroke="var(--paper)" opacity=".58" stroke-width="1.1" fill="none">'+veins+'<path d="M-1 8Q-6-81-4-192" stroke-width="2"/></g></g></g>';
  };
  return '<svg viewBox="-65 -25 570 720" fill="none"><defs><linearGradient id="leaf'+k+'" x1="0" y1="1" x2="1" y2="0"><stop stop-color="var(--deep)"/><stop offset=".66" stop-color="var(--hue)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>'+
    '<path d="M132 720 Q234 388 183 128" stroke="var(--hue)" stroke-width="7"/>'+blades.map(leaf).join('')+'</svg>';
}
function illustration(style,id){
  if(style==='botanical')return element('sun')+element('herb large',sprig(id+'a'))+element('herb small',sprig(id+'b'));
  if(style==='editorial')return element('silk','<canvas width="960" height="1200"></canvas>')+element('light')+element('shade');
  if(style==='studio')return element('pedestal')+element('sphere')+element('orbit');
  return element('stripes',Array.from({length:9},()=>'<i></i>').join(''));
}
// Self-contained, serialized into the local page. Use no untrusted JS,
// wall clock, network, or callbacks that depend on a frame playing in order.
function animate(){
  const tl=gsap.timeline({paused:true});
  const main=document.querySelector('main');
  const grain=document.createElement('canvas');
  grain.width=grain.height=248;
  const ctx=grain.getContext('2d'),pixels=ctx.createImageData(248,248);
  let seed=23091;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=Math.imul(seed,1664525)+1013904223|0;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=seed>>>24;pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  main.style.setProperty('--grain','url('+grain.toDataURL()+')');
  // Render broad folds as a shaded height field. The weave is drawn on its
  // own layer, at output resolution, so that it doesn't shimmer on zoom.
  function textile(canvas,shot){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const paper=getComputedStyle(canvas.parentNode).getPropertyValue('--cloth').trim();
    const rgb=paper.slice(1).match(/../g).map(x=>parseInt(x,16));
    const img=c.createImageData(w,h),data=img.data;
    const {sin,cos,pow}=Math;
    for(let y=0;y<h;y++){
      const v=y/h,bend=.35*sin(3.3*v+shot)+v*.32;
      for(let x=0;x<w;x++){
        const u=x/w;
        const a=(u+bend)*9.2+1.6*sin(3*u+2*v+shot)+shot;
        const b=a*1.65+1.35*sin(a*.48+v*4);
        const n=.82+.11*cos(a)+.086*sin(2*a)+.044*cos(b)+.022*sin(b*3+v*6);
        const streak=.18*pow(.5+.5*sin(a+1.4),9)+.055*pow(.5+.5*sin(b+1.1),7);
        const shade=n-.085*v,idx=(w*y+x)*4;
        for(let p=0;p<3;p++)data[idx+p]=rgb[p]*shade+(255-rgb[p])*streak;
        data[idx+3]=255;
      }
    }
    c.putImageData(img,0,0);
  }
  function fit(box){
    const head=box.querySelector('h1'),sub=box.querySelector('p');
    const words=head.textContent.split(' ');
    if(words.length>1&&box.closest('.editorial,.botanical')){
      const tail=document.createElement('em');
      const pivot=words.length>2&&/^(a|o|as|os|de|do|da|ao|em|na|no|e|seu|sua)$/i.test(words.at(-2))?-2:-1;
      tail.textContent=words.slice(pivot).join(' ');
      head.replaceChildren(words.slice(0,pivot).join(' ')+' ',tail);
    }
    // Test real glyph measurements at the output size before any transform.
    const fast=box.closest('.kinetic');
    if(fast){
      head.replaceChildren();
      for(const word of words){
        const span=document.createElement('span');
        span.textContent=word;
        head.append(span,' ');
      }
    }
    const base=parseFloat(getComputedStyle(head).fontSize);
    const subBase=parseFloat(getComputedStyle(sub).fontSize);
    // Never split a normal word to fill the line. First fit the actual
    // letterforms, then allow breaks only for exceptionally long tokens.
    function measure(){
      head.style.overflowWrap=sub.style.overflowWrap='normal';
      for(let size=base;size>=28;size-=2){
        head.style.fontSize=size+'px';
        sub.style.fontSize=Math.max(30,Math.round(subBase*Math.max(.76,size/base)))+'px';
        if(box.firstElementChild.offsetHeight<=box.clientHeight&&head.scrollWidth<=head.clientWidth+2&&sub.scrollWidth<=sub.clientWidth+2)return;
      }
      head.style.overflowWrap=sub.style.overflowWrap='anywhere';
    }
    measure();
    document.fonts.ready.then(measure);
  }
  for(const section of main.querySelectorAll('.clip')){
    const path='#'+section.id+' ',at=Number(section.dataset.start),d=Number(section.dataset.duration);
    const cover=section.classList.contains('cover'),close=section.classList.contains('close');
    const short=Math.min(.78,d*.32),first=at===0;
    const box=section.querySelector('.copy');
    fit(box);
    const from=(q,props,delay=0)=>tl.from(path+q,props,at+delay);
    const glide=(q,props)=>from(q,{duration:d,ease:'none',...props});
    if(section.querySelector('img')){
      const focal=Number(section.dataset.focus);
      // An edge focal point must never slide outside its frame.
      const drift=(50-focal)/50;
      if(section.classList.contains('detail')){
        // Macro pass, keep the subject under the same anchor while pushing in.
        tl.fromTo(path+'img',{scale:1.32},{scale:1.58,transformOrigin:focal+'% 50%',duration:d,ease:'sine.inOut'},at);
      }else glide('img',{scale:cover?1.052:1.14,xPercent:drift*(cover?-1.8:-4),transformOrigin:'50% 50%'});
      if(!first)from('.frame',{clipPath:close?'inset(0% 0% 19% 0%)':'inset(0% 17% 0% 0%)',duration:short,ease:'power3.out'});
    }else if(section.querySelector('.silk')){
      textile(section.querySelector('canvas'),Number(section.dataset.pose));
      glide('.silk',{xPercent:cover?-9:10,scale:1.1,rotation:close?6:-4});
      glide('.shade',{xPercent:cover?17:-16,rotation:8});
      glide('.light',{xPercent:close?12:-16,yPercent:9});
    }else if(section.querySelector('.herb')){
      glide('.large',{rotation:close?-9:8,yPercent:7});
      glide('.small',{rotation:close?12:-9,xPercent:-7});
      from('.blade',{scaleY:first?.84:.57,scaleX:.76,duration:short*1.3,stagger:short*.038,ease:'power2.out'});
      glide('.sun',{scale:.8,xPercent:6});
    }else if(section.querySelector('.sphere')){
      glide('.sphere',{yPercent:9,xPercent:8});
      glide('.orbit',{rotation:16});
      from('.pedestal',{scaleX:.75,duration:short,ease:'power2.out'});
    }else{
      if(section.classList.contains('feature')){
        from('.stripes i',{scaleX:.06,duration:short,stagger:short*.04,ease:'power3.out'});
      }else from('.stripes i',{scaleY:first?.55:.05,duration:short,stagger:short*.055,ease:'expo.out'});
      glide('.stripes',{xPercent:close?7:-8});
    }
    const count=box.querySelectorAll('h1 span').length;
    if(count)from('h1 span',{yPercent:first?10:72,opacity:first?.95:0,duration:short*.7,
      stagger:short*.55/count,ease:'expo.out'});
    else from('h1',{y:first?16:36,opacity:first?.94:.45,duration:short,ease:'power3.out'});
    if(box.querySelector('em'))from('em',{opacity:first?.82:.28,duration:short,ease:'power2.out'},short*.12);
    if(box.querySelector('p').textContent)from('p',{opacity:0,y:24,duration:short*.75,ease:'power2.out'},short*.32);
    if(!section.querySelector('img')&&section.querySelector('.signature'))from('.signature',{scaleX:.45,duration:short*1.15,ease:'power3.out'});
    if(section.querySelector('.wipe')){
      const time=Math.min(d*.16,.32);
      tl.to(path+'.wipe',{scaleY:1,duration:time,ease:'power3.inOut'},at+d-time);
    }
  }
  tl.set('main',{opacity:1},Number(main.dataset.duration));
  window.__timelines={main:tl};
}
function composition(spec,formats=[]){
  const {width:w,height:h,duration,scenes,palette,style}=spec;
  const [ink,paper,hue,accent,deep]=palettes[palette];
  const wide=w>h,tall=h>w,kind=wide?'wide':tall?'tall':'square';
  const base=s=>s.layout==='detail'||s.layout==='close'?paper:
    s.layout==='feature'&&style==='kinetic'&&!s.photo?accent:ink;
  const clips=scenes.map(({title,line,start,duration,photo,focus,layout},i)=>{
    const bg=base(scenes[i]),color=bg===ink?paper:ink;
    const shot=photo?element('frame','<img src="assets/p'+photo+'.'+(formats[photo]||'jpg')+'" alt="">'):illustration(style,i);
    const wipe=scenes[i+1]&&duration>=1.8?'<div class="wipe" style="background:'+base(scenes[i+1])+'"></div>':'';
    return '<section class="clip '+style+' '+layout+(photo?' photo':' art')+'" id="s'+i+'" data-track-index="1" data-start="'+start+'" data-duration="'+duration+'" data-focus="'+focus+'" data-pose="'+i+'" style="background:'+bg+';color:'+color+';--focus:'+focus+'%;--cloth:'+(bg===ink?deep:paper)+'">'+shot+
      element('copy',element('typeset','<h1>'+escape(title)+'</h1><p>'+escape(line)+'</p>'+(layout==='close'&&!photo?element('signature'):'')))+wipe+'</section>';
  }).join('\n');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><script src="gsap.min.js"></script>
<style>
@font-face{font-family:"Baskerville";src:local("Baskerville");font-weight:400}
@font-face{font-family:"Baskerville";src:local("Baskerville-Italic");font-weight:400;font-style:italic}
@font-face{font-family:"Iowan Old Style";src:local("IowanOldStyle-Bold");font-weight:700}
@font-face{font-family:"Iowan Old Style";src:local("IowanOldStyle-BoldItalic");font-weight:700;font-style:italic}
*{margin:0;box-sizing:border-box}body{background:${ink};font-family:"Helvetica Neue",Arial,sans-serif}
main{overflow:hidden;width:${w}px;height:${h}px;position:relative;--ink:${ink};--deep:${deep};--paper:${paper};--hue:${hue};--accent:${accent}}
section{position:absolute;inset:0;overflow:hidden;isolation:isolate}
.art:after{content:"";position:absolute;inset:0;background-image:var(--grain);opacity:.058;pointer-events:none}
.copy{position:absolute;left:9%;top:11%;width:82%;height:75%;display:flex;align-items:center;z-index:2}
.typeset{width:100%;min-width:0}
h1,p{text-wrap:balance;overflow-wrap:normal;word-break:normal}
h1{font-size:${wide?174:tall?169:132}px;font-weight:600;letter-spacing:-.064em;line-height:.99}
p{font-size:${wide?50:tall?48:38}px;letter-spacing:-.022em;line-height:1.15}
p:not(:empty){margin-top:${tall?44:30}px}
em{font-weight:inherit;font-style:italic}
.signature{width:20%;height:3px;background:currentColor;margin:4.4% auto 0;transform-origin:left}
.wipe{position:absolute;inset:-1px;z-index:4;transform:scaleY(0);transform-origin:center bottom}
.editorial h1{font-family:"Baskerville","Times New Roman",serif;font-weight:400;letter-spacing:-.058em;line-height:.93;font-size:${wide?200:tall?195:151}px}
.editorial em{letter-spacing:-.052em}
.editorial.art .copy{text-align:center}
.editorial.art.cover .copy{top:20%;height:56%}
.editorial.art.detail .copy{top:11%;height:33%;text-align:left}
.editorial.art.feature .copy{top:36%;height:45%;text-align:right}
.editorial.art.close .copy{top:45%;height:37%}
.editorial.art.close h1{font-size:${wide?153:tall?157:125}px}
.silk,.shade,.light{position:absolute;inset:-18%}
.silk canvas{width:100%;height:100%;display:block}
.silk:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,#fff2 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,#0001 0 1px,transparent 1px 5px);opacity:.35}
.light{background:linear-gradient(133deg,transparent 40%,#fff5df35 40.6%,transparent 64%);transform:rotate(-4deg)}
.shade{background:linear-gradient(140deg,#23090032 25%,transparent 26% 65%,#300c0029 66% 70%,transparent 71%);filter:blur(12px)}
.detail .silk{inset:61% -25% -43%;transform:rotate(-12deg);--cloth:var(--hue);border-top:3px solid #fff4}
.detail .shade{transform:rotate(-18deg)}
.wide .detail .silk{inset:69% -25% -49%;transform:rotate(-7deg)}
.close .light{background:var(--hue);width:${wide?'14%':tall?'36%':'23%'};aspect-ratio:1;inset:auto;top:${tall?'14%':'9%'};left:50%;border-radius:50%;translate:-50% 0;box-shadow:inset 0 -24px 150px #54160066;mix-blend-mode:multiply}
.close .shade{background:linear-gradient(145deg,transparent 45%,#f8e7ce60 45.5%,#f8e7ce95 53%,transparent 53.6%);filter:none}
.botanical h1{font-family:"Iowan Old Style","Palatino",Georgia,serif;font-size:${wide?152:tall?136:110}px;font-weight:700;line-height:.99;letter-spacing:-.059em}
.botanical.art{background-image:radial-gradient(ellipse at 100% 72%,var(--deep),transparent 65%)!important}
.botanical.art:is(.close,.detail){background-image:linear-gradient(128deg,#fff4,transparent 52%,#c698431a)!important}
.herb,.sun{position:absolute;transform-origin:50% 110%}
.herb svg{display:block;width:100%}
.sun{width:43%;aspect-ratio:1;border-radius:50%;right:-7%;bottom:6%;background:var(--accent)}
.herb.large{width:57%;bottom:-8%;right:-6%;transform:rotate(-16deg)}
.herb.small{width:40%;bottom:-19%;right:14%;transform:rotate(-54deg)}
.botanical.art .copy{width:51%;height:57%;top:13%}
.botanical.art:is(.close,.feature) .copy{left:34%;width:57%;top:20%;text-align:center}
.botanical.art:is(.close,.feature) .large{right:auto;left:-17%;transform:rotate(8deg)}
.botanical.art:is(.close,.feature) .small{right:auto;left:9%;transform:rotate(31deg)}
.botanical.art:is(.close,.feature) .sun{right:auto;left:-18%;bottom:32%}
.square .botanical.art .copy{width:51%;height:46%;top:11%}
.square .botanical.art:is(.close,.feature) .copy{height:53%;top:14%;width:56%}
.tall .botanical.art:is(.cover,.detail,.close,.feature) .copy{width:82%;top:10%;height:34%;left:9%;text-align:center}
.tall .botanical.art:is(.close,.feature) .sun{bottom:4%}
.tall .botanical.art:is(.close,.feature) .large{left:0}
.tall .herb{bottom:-20%}
.tall .herb.large{width:86%}.tall .herb.small{width:72%}.tall .sun{width:72%;bottom:13%}
.wide .herb.large{width:43%;bottom:-15%}.wide .herb.small{width:28%}.wide .sun{width:35%}
.studio.art .copy{width:52%;height:60%;top:19%}
.studio.art.close .copy{left:40%;width:51%;text-align:right}
.studio .signature{margin-right:0}
.sphere,.orbit,.pedestal{position:absolute}
.sphere{right:3%;top:20%;width:31%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 31% 23%,#fff7dc,var(--accent) 16%,var(--hue) 55%,var(--ink) 78%,var(--hue));box-shadow:inset 0 0 4px #fff7}
.orbit{width:47%;height:18%;top:40%;right:-4%;border-radius:100%;border:3px solid currentColor;transform:rotate(-27deg);clip-path:inset(50% 0 0 0)}
.pedestal{background:linear-gradient(90deg,var(--deep),var(--hue),var(--deep),var(--ink));width:32%;bottom:-8%;height:31%;right:2%;border-radius:50% 50% 0 0/12% 12% 0 0}
.pedestal:before{content:"";display:block;background:radial-gradient(ellipse,var(--ink),var(--hue) 64%);border-radius:100%;height:24%}
.studio.art.close :is(.orbit,.sphere,.pedestal){right:auto;left:2%}.studio.art.close .orbit{left:-4%}
.tall .studio.art .copy{left:9%;width:82%;top:10%;height:32%;text-align:center}
.tall .studio.art .sphere{top:48%;left:26%;width:47%}.tall .studio.art .orbit{top:53%;left:16%;width:68%}.tall .studio.art .pedestal{left:14%;width:71%}
.kinetic h1 span{display:inline-block;max-width:100%;overflow-wrap:inherit}
.kinetic h1{word-spacing:.12em;font-weight:900;font-size:${wide?206:tall?146:123}px;letter-spacing:-.06em;line-height:.91}
.kinetic.art .copy{height:49%;top:12%}
.stripes{position:absolute;display:flex;gap:1.5%;inset:64% -23% -19%;transform:skew(-28deg)}
.stripes i{background:var(--accent);width:11%;transform-origin:bottom}
.stripes i:nth-child(3n){height:69%;align-self:flex-end}
.stripes i:nth-child(3n+2){height:84%;align-self:flex-end}
:is(.close,.detail) .stripes{inset:-19% -23% 64%;transform:rotate(180deg) skew(-28deg)}
:is(.close,.detail) .stripes i{background:var(--hue)}
.kinetic.art:is(.close,.detail) .copy{top:38%;text-align:right}
.kinetic.art.feature .stripes{inset:-15% -20% 74%;transform:rotate(-6deg);gap:1%}
.kinetic.art.feature .stripes i{transform-origin:left;background:var(--ink);height:100%}
.kinetic.art.feature .copy{height:60%;top:27%;text-align:center}
.kinetic.art.feature h1{font-size:${wide?226:tall?184:131}px;letter-spacing:-.048em}
.kinetic.art.feature h1 span:last-child{font-style:italic}
.kinetic .signature{height:12px;background:var(--hue);margin-right:0}
/* Photo layouts. Cover preserves a landscape subject on a vertical canvas.
   Detail and close switch from a full crop to an offset inset. */
.frame{position:absolute;overflow:hidden;inset:0}
.frame img{width:100%;height:100%;object-fit:cover;object-position:var(--focus) 50%;display:block}
.photo .copy{height:40%;top:11%}
.photo.cover .frame{inset:49% 0 0}
.photo.cover .copy{top:10%;height:35%;text-align:center}
.photo.cover:before,.photo.close:before{content:"";position:absolute;inset:0;background-image:var(--grain);opacity:.065}
.photo.cover .frame:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,var(--ink),transparent 21%);opacity:.45}
.photo.detail .frame{inset:0 0 45% 0}
.photo.detail .copy{top:59%;height:26%;text-align:left}
.photo.feature .copy{color:var(--paper);top:46%;height:39%}
.photo.feature .frame:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 5%,#000a 43%,#000d)}
.photo.close .frame{inset:6% 8.5% 44%;border-radius:50% 50% 0 0/46% 46% 0 0}
.photo.close .copy{top:58%;height:27%;text-align:center}
.photo.close h1{font-size:${wide?158:tall?152:112}px}
.square .photo .copy{height:35%;top:9%}
.square .photo :is(h1){font-size:109px}
.square .photo:is(.detail,.close) .copy{top:58%;height:32%}
.square .photo.close .frame{inset:0 9% 45%;border-radius:0 0 45% 45%/0 0 44% 44%}
.square .photo.feature .copy{top:55%;height:33%}
.wide .photo:is(.cover,.detail,.close) .copy{left:7%;width:38%;top:12%;height:76%;text-align:left}
.wide .photo h1{font-size:151px}
.wide .photo.cover .frame{inset:0 0 0 50%}
.wide .photo.detail .copy{left:56%}
.wide .photo.detail .frame{inset:0 49% 0 0}
.wide .photo.close .frame{inset:9% 6% 9% 50%;border-radius:52% 52% 0 0/44% 44% 0 0}
</style></head><body><main class="${kind}" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="${w}" data-height="${h}">${clips}</main>
<script>(${animate.toString()})();</script></body></html>`;
}
module.exports={styles,composition};
