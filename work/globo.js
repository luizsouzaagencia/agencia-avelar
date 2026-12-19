function initSalesGlobe(root,geo,stats,onSelect) {
  const canvas=root.querySelector('[data-earth]'),ctx=canvas.getContext('2d');
  const control=root.querySelector('[data-rotate]');
  const rad=Math.PI/180,turn=2*Math.PI,step=.80*rad;
  const initial={lon:-78*rad,lat:15*rad};
  const byIso=new Map(geo.countries.map((c,i)=>[c.iso,i+1]));
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const wrap=v=>((v+Math.PI)%turn+turn)%turn-Math.PI;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const projection=d3.geoOrthographic(),pointers=new Map();
  let lon=initial.lon,lat=initial.lat,zoom=1,selected=0;
  let width=0,height=0,dpr=1,cx=0,cy=0,radius=1,palette;
  let mask,maskWidth,maskHeight,dots,grid=[],equator=[];
  let raf=0,previous=null,visible=true,transition=null,choice=null,inspect=false;
  let drag=null,pinch=0,vx=0,vy=0,settle=0,reported=0,wasCoasting=false;
  let destinations=[],hits=[],firstView=true;

  function setDestinations(rows){
    hits=[];
    destinations=rows.map(({code,orders,label})=>{
      const id=byIso.get(code),country=geo.countries[id-1],point=[];
      vertex(point,country.lon*rad,country.lat*rad);
      return {id,point,label,size:4+4*Math.sqrt(orders/rows[0].orders)};
    });
    if(firstView&&destinations.length){
      firstView=false;
      // Reveal a distant market on first load only. Subsequent refreshes
      // must respect a restored view and any manual camera movement.
      const c=geo.countries[destinations[0].id-1];
      if(!selected&&!inspect&&choice===null&&!pointers.size&&!transition&&
         Math.cos(c.lon*rad-lon)*Math.cos(c.lat*rad)*Math.cos(lat)+Math.sin(c.lat*rad)*Math.sin(lat)<.35){
        navigate(c.lon*rad,c.lat*rad,zoom);
      }
    }
    redraw();
  }

  function drawDestinations(r,co,sy,sl,cl){
    hits=[];
    if(!destinations.length)return;
    for(const marker of destinations){
      const [x,y,z]=marker.point,h=x*co+z*sy;
      if(h*cl+y*sl<=0)continue;
      const px=cx+(z*co-x*sy)*r,py=cy-(y*cl-h*sl)*r;
      if(px<0||py<0||px>width||py>height)continue;
      hits.push({...marker,px,py});
    }
    if(!hits.length)return;
    const focus=selected?hits.find(hit=>hit.id===selected):hits[0];
    ctx.save();
    const pin=({px,py,size})=>{
      ctx.beginPath();ctx.arc(px,py,size+4,0,turn);
      ctx.fillStyle='rgba(33, 78, 175, .23)';ctx.fill();
      ctx.beginPath();ctx.arc(px,py,size,0,turn);
      ctx.fillStyle=palette.marker;ctx.fill();
      ctx.strokeStyle='#fff';ctx.lineWidth=1.8;ctx.stroke();
    };
    // Larger markets come first in the legend and are painted on top.
    for(let i=hits.length-1;i>=0;i--)if(hits[i]!==focus)pin(hits[i]);
    if(focus){
      const {px,py,size,label}=focus;
      pin(focus);
      ctx.font='600 12px system-ui,sans-serif';
      const w=Math.min(width-8,Math.ceil(ctx.measureText(label).width)+20);
      const x=clamp(px-w/2,4,width-w-4),y=py>size+36?py-size-32:py+size+7;
      ctx.beginPath();ctx.roundRect(x,y,w,25,7);
      ctx.fillStyle=palette.ink;ctx.fill();
      ctx.fillStyle=palette.panel;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(label,x+w/2,y+12.5,Math.max(1,w-16));
      focus.tag={x,y,w};
    }
    ctx.restore();
  }

  function countryAt(lambda,phi){
    if(!mask)return 0;
    const x=Math.min(maskWidth-1,Math.floor((wrap(lambda)+Math.PI)/turn*maskWidth));
    const y=clamp(Math.floor((.5-phi/Math.PI)*maskHeight),0,maskHeight-1);
    return mask[(y*maskWidth+x)*4+2];
  }
  function vertex(points,lambda,phi){
    const c=Math.cos(phi);
    points.push(c*Math.cos(lambda),Math.sin(phi),c*Math.sin(lambda));
  }
  function prepare(){
    // Stagger equal-area rows on the sphere. Each dot retains a fixed
    // geographic location as it turns, including at the antimeridian.
    const land=[];
    for(let phi=-Math.PI/2+step/2,row=0;phi<Math.PI/2;phi+=step,row++){
      const n=Math.max(1,Math.round(turn*Math.cos(phi)/step));
      for(let j=0;j<n;j++){
        const lambda=turn*(j+(row%2)*.5)/n-Math.PI;
        const id=countryAt(lambda,phi);
        if(!id)continue;
        vertex(land,lambda,phi);
        const edge=countryAt(lambda+turn/n,phi)!==id||countryAt(lambda,phi+step)!==id;
        land.push(id,edge?1.11:1);
      }
    }
    dots=new Float32Array(land);
    for(let a=-180;a<180;a+=15){
      const line=[];
      for(let p=-90;p<=90;p+=2)vertex(line,a*rad,p*rad);
      grid.push(new Float32Array(line));
    }
    for(let p=-75;p<=75;p+=15){
      const line=[];
      for(let a=-180;a<=180;a+=2)vertex(line,a*rad,p*rad);
      (p===0?equator:grid).push(new Float32Array(line));
    }
    redraw();
  }
  const img=new Image();
  img.onload=()=>{
    const texture=document.createElement('canvas');
    maskWidth=texture.width=img.naturalWidth;maskHeight=texture.height=img.naturalHeight;
    const source=texture.getContext('2d',{willReadFrequently:true});
    source.drawImage(img,0,0);
    mask=source.getImageData(0,0,maskWidth,maskHeight).data;
    prepare();
  };
  img.src=geo.mask;

  function updatePalette(){
    const styles=getComputedStyle(root);
    palette={};
    for(const k of ['ocean-light','ocean-mid','ocean-dark','rim','land-light','land-shadow',
      'selected-light','selected-shadow','graticule','equator','edge','shadow','marker','ink','panel'])
      palette[k]=styles.getPropertyValue('--pv-'+k).trim();
    redraw();
  }
  function paint(){
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const r=radius*zoom,co=Math.cos(lon),sy=Math.sin(lon),sl=Math.sin(lat),cl=Math.cos(lat);
    const sphere=()=>{ctx.beginPath();ctx.arc(cx,cy,r,0,turn)};
    if(zoom<1.12){
      ctx.save();ctx.translate(cx,cy+r*.997);ctx.scale(1,.115);
      const shadow=ctx.createRadialGradient(0,0,0,0,0,r*.66);
      shadow.addColorStop(0,palette.shadow);shadow.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=shadow;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
    }
    const material=(light,dark,mid)=>{
      const g=ctx.createRadialGradient(cx-r*.34,cy-r*.41,r*.02,cx-r*.14,cy-r*.14,r*1.17);
      g.addColorStop(0,palette[light]);
      if(mid)g.addColorStop(.66,palette[mid]);
      g.addColorStop(1,palette[dark]);
      return g;
    };
    sphere();ctx.fillStyle=material('ocean-light','ocean-dark','ocean-mid');ctx.fill();
    ctx.save();ctx.clip();
    function lines(set,color,thickness){
      ctx.beginPath();
      for(const line of set){
        let drawing=false;
        for(let i=0;i<line.length;i+=3){
          const x=line[i],y=line[i+1],z=line[i+2],h=x*co+z*sy;
          if(h*cl+y*sl<0){drawing=false;continue}
          const px=cx+(z*co-x*sy)*r,py=cy-(y*cl-h*sl)*r;
          if(drawing)ctx.lineTo(px,py);else ctx.moveTo(px,py);
          drawing=true;
        }
      }
      ctx.strokeStyle=palette[color];ctx.lineWidth=thickness;ctx.stroke();
    }
    lines(grid,'graticule',.65);lines(equator,'equator',.8);
    const landPath=new Path2D(),focusPath=selected?new Path2D():null;
    let focused=0;
    const base=Math.max(.62,r*step*.355);
    for(let i=0;i<dots.length;i+=5){
      const x=dots[i],y=dots[i+1],z=dots[i+2],h=x*co+z*sy;
      const depth=h*cl+y*sl;
      if(depth<=.008)continue;
      const px=cx+(z*co-x*sy)*r,py=cy-(y*cl-h*sl)*r;
      if(px<-5||py<-5||px>width+5||py>height+5)continue;
      const active=selected===dots[i+3];
      const size=base*(.2+.8*Math.sqrt(depth))*dots[i+4]*(active?1.24:1);
      const shape=active?focusPath:landPath;
      shape.moveTo(px+size,py);shape.arc(px,py,size,0,turn);
      if(active)focused++;
    }
    ctx.fillStyle=material('land-light','land-shadow');ctx.fill(landPath);
    if(selected){
      ctx.fillStyle=material('selected-light','selected-shadow');ctx.fill(focusPath);
      // Islands narrower than the sampling step receive only a focus ring
      // when explicitly selected. The map has no synthetic activity markers.
      if(focused<12){
        const c=geo.countries[selected-1],a=c.lon*rad-lon,p=c.lat*rad;
        const h=Math.cos(p)*Math.cos(a);
        if(h*cl+Math.sin(p)*sl>0){
          ctx.beginPath();ctx.arc(cx+r*Math.cos(p)*Math.sin(a),cy-r*(Math.sin(p)*cl-h*sl),7,0,turn);
          ctx.strokeStyle=palette['selected-shadow'];ctx.lineWidth=1.6;ctx.stroke();
        }
      }
    }
    const edge=ctx.createRadialGradient(cx,cy,r*.65,cx,cy,r);
    edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(.61,'rgba(0,0,0,.015)');edge.addColorStop(1,palette.edge);
    ctx.fillStyle=edge;ctx.fillRect(cx-r,cy-r,r*2,r*2);ctx.restore();
    sphere();ctx.strokeStyle=palette.rim;ctx.lineWidth=.8;ctx.stroke();
    drawDestinations(r,co,sy,sl,cl);
  }

  function autoplay(){return (choice??!reduced.matches)&&!inspect&&!selected}
  function updateControl(){
    const playing=autoplay();
    control.dataset.state=playing?'playing':'paused';
    control.title=playing?'Pausar rotação do globo':'Retomar rotação do globo';
    control.setAttribute('aria-label',control.title);
  }
  function redraw(){
    if(!raf&&visible&&!document.hidden&&width&&height&&dots)raf=requestAnimationFrame(render);
  }
  function stopCoasting(){vx=vy=settle=0}
  function render(time){
    raf=0;
    if(!visible||document.hidden||!width||!height)return;
    const dt=previous===null?0:clamp((time-previous)/1000,0,.06);
    previous=time;
    let moving=false;
    if(transition){
      const f=transition;
      f.elapsed+=dt;
      const t=clamp(f.elapsed/.38,0,1),e=t*t*(3-2*t);
      lon=wrap(f.lon+e*f.delta);lat=f.lat+e*(f.toLat-f.lat);zoom=f.zoom+e*(f.toZoom-f.zoom);
      if(t===1)transition=null;
    }else if(!pointers.size){
      const coasting=Math.abs(vx)+Math.abs(vy)>.003;
      if(coasting){
        const damping=Math.exp(-dt*4.7),delta=(1-damping)/4.7;
        lon=wrap(lon+vx*delta);lat=clamp(lat+vy*delta,-Math.PI/2,Math.PI/2);
        vx*=damping;vy*=damping;moving=true;
      }else vx=vy=0;
      if(autoplay()){
        settle=Math.max(0,settle-dt);
        const ramp=clamp(1-settle/.55,0,1);
        lon=wrap(lon+(3.6*rad/zoom)*ramp*dt);
        moving=true;
      }
      // Report motion at a low rate, plus its final rest point, for the
      // host's existing remove/restore iframe handshake.
      if((moving&&time-reported>380)||(wasCoasting&&!coasting)){
        root.dispatchEvent(new Event('orbita:globe-motion'));reported=time;
      }
      wasCoasting=coasting;
    }
    paint();
    if(transition||moving||(autoplay()&&!pointers.size))redraw();else previous=null;
  }
  function refreshVisibility(){
    previous=null;
    if(!visible||document.hidden){
      cancelAnimationFrame(raf);raf=0;stopCoasting();pointers.clear();drag=null;canvas.style.cursor='grab';
    }else redraw();
  }
  document.addEventListener('visibilitychange',refreshVisibility);
  new IntersectionObserver(entries=>{
    visible=entries[entries.length-1].isIntersecting;
    refreshVisibility();
  }).observe(canvas);
  function resize(){
    const b=canvas.getBoundingClientRect();
    width=b.width;height=b.height;
    dpr=clamp(window.devicePixelRatio||1,1.5,2);
    canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));
    cx=width/2;cy=height/2;radius=Math.max(1,Math.min(width*.45,height*.442));
    redraw();
  }
  function navigate(toLon,toLat,toZoom){
    stopCoasting();
    if(reduced.matches){transition=null;lon=wrap(toLon);lat=toLat;zoom=toZoom}
    else transition={elapsed:0,lon,lat,zoom,delta:wrap(toLon-lon),toLat,toZoom};
    updateControl();redraw();
  }
  function select(id){
    selected=id;onSelect(id?geo.countries[id-1].iso:null);updateControl();redraw();
  }
  function toggle(){
    const wasPlaying=autoplay();
    stopCoasting();choice=!wasPlaying;inspect=false;
    if(selected){transition=null;select(0)}
    updateControl();redraw();
  }
  control.addEventListener('click',toggle);
  function pick(x,y){
    let nearest=null,distance=15;
    for(const hit of hits){
      const d=Math.hypot(x-hit.px,y-hit.py),tag=hit.tag;
      if(tag&&x>=tag.x&&x<=tag.x+tag.w&&y>=tag.y&&y<=tag.y+25){nearest=hit;break}
      if(d<distance){nearest=hit;distance=d}
    }
    if(nearest){focusCountry(geo.countries[nearest.id-1].iso);return}
    const sx=(x-cx)/(radius*zoom),up=(cy-y)/(radius*zoom);
    if(sx*sx+up*up>1)return;
    const p=projection.translate([cx,cy]).scale(radius*zoom).rotate([-lon/rad,-lat/rad]).invert([x,y]);
    if(p)select(countryAt(p[0]*rad,p[1]*rad));
  }
  function zoomBy(factor){
    stopCoasting();inspect=true;updateControl();
    if(transition)transition.toZoom=clamp(transition.toZoom*factor,.7,3.25);
    else zoom=clamp(zoom*factor,.7,3.25);
    redraw();
  }
  function focusCountry(iso){
    const id=byIso.get(iso);
    if(!id)return;
    const c=geo.countries[id-1];
    select(id);navigate(c.lon*rad,c.lat*rad,Math.max(zoom,1));
  }
  function reset(){inspect=false;select(0);navigate(initial.lon,initial.lat,1)}
  function pinchDistance(){
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  function point(e){pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,time:e.timeStamp})}
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    firstView=false;
    transition=null;stopCoasting();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);point(e);
    if(pointers.size===1)drag={x:e.clientX,y:e.clientY,moved:false};
    if(pointers.size===2){drag.moved=true;pinch=pinchDistance()}
    canvas.style.cursor='grabbing';
  });
  canvas.addEventListener('pointermove',e=>{
    const last=pointers.get(e.pointerId);
    if(!last)return;
    if(pointers.size===1&&!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    point(e);
    if(pointers.size===2){
      const d=pinchDistance();
      if(d&&pinch)zoomBy(d/pinch);
      pinch=d;return;
    }
    if(pointers.size!==1)return;
    drag.moved=true;
    if(selected){inspect=true;select(0)}
    const dx=(last.x-e.clientX)/(radius*zoom),dy=(e.clientY-last.y)/(radius*zoom);
    lon=wrap(lon+dx);lat=clamp(lat+dy,-Math.PI/2,Math.PI/2);
    const dt=clamp((e.timeStamp-last.time)/1000,.008,.1);
    vx=.55*vx+.45*clamp(dx/dt,-2.9,2.9);
    vy=.55*vy+.45*clamp(dy/dt,-1.7,1.7);
    redraw();
  });
  function finishPointer(e){
    const last=pointers.get(e.pointerId);
    if(!last)return;
    if(e.type==='pointerup'&&pointers.size===1&&!drag.moved){
      const b=canvas.getBoundingClientRect();pick(e.clientX-b.left,e.clientY-b.top);
    }
    if(e.type!=='pointerup'||reduced.matches||e.timeStamp-last.time>95)stopCoasting();
    pointers.delete(e.pointerId);
    if(pointers.size===2)pinch=pinchDistance();
    if(!pointers.size){
      if(drag.moved)settle=1.2;
      drag=null;canvas.style.cursor='grab';reported=performance.now();redraw();
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,finishPointer);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?height:1;
    zoomBy(Math.exp(-clamp(e.deltaY*unit,-280,280)*.0015));
  },{passive:false});
  canvas.addEventListener('keydown',e=>{
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      transition=null;inspect=true;stopCoasting();
      if(selected)select(0);updateControl();
    }
    switch(e.key){
      case 'ArrowLeft':lon=wrap(lon-8*rad/zoom);break;
      case 'ArrowRight':lon=wrap(lon+8*rad/zoom);break;
      case 'ArrowUp':lat=clamp(lat+8*rad/zoom,-Math.PI/2,Math.PI/2);break;
      case 'ArrowDown':lat=clamp(lat-8*rad/zoom,-Math.PI/2,Math.PI/2);break;
      case '+':case '=':zoomBy(1.2);break;
      case '-':zoomBy(1/1.2);break;
      case 'Home':reset();break;
      case 'Enter':pick(cx,cy);break;
      case ' ':if(!e.repeat)toggle();break;
      default:return;
    }
    e.preventDefault();redraw();
  });
  function getView(){
    return {lon:transition?wrap(transition.lon+transition.delta):lon,lat:transition?.toLat??lat,
      zoom:transition?.toZoom??zoom,iso:selected?geo.countries[selected-1].iso:'',
      rotation:choice,inspect};
  }
  function restoreView(view){
    if(!view||![view.lon,view.lat,view.zoom].every(Number.isFinite))return;
    firstView=false;
    transition=null;stopCoasting();
    lon=wrap(view.lon);lat=clamp(view.lat,-Math.PI/2,Math.PI/2);zoom=clamp(view.zoom,.7,3.25);
    inspect=view.inspect===true;
    choice=typeof view.rotation==='boolean'&&(!reduced.matches||!view.rotation)?view.rotation:null;
    select(byIso.get(view.iso)||0);
  }
  reduced.addEventListener('change',()=>{
    if(reduced.matches){
      stopCoasting();
      if(choice===true)choice=null;
      if(transition){const v=getView();transition=null;lon=v.lon;lat=v.lat;zoom=v.zoom}
    }
    updateControl();redraw();
  });
  new ResizeObserver(resize).observe(canvas);
  updatePalette();resize();updateControl();
  return {focusCountry,reset,zoomBy,getView,restoreView,updatePalette,setDestinations};
}
