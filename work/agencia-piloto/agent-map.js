(() => {
  'use strict';
  const rowSelector = 'button.agent-row[data-agent]';
  const interactive = 'button, a, input, select, textarea, [contenteditable="true"]';
  const keySteps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const degrees = angle => ((angle % 360) + 360) % 360;

  function mount({root, controls, onSelect}) {
    const events = new AbortController();
    const listen = (node, type, fn) => node.addEventListener(type, fn, {signal: events.signal});
    let percent = 100;
    let rotation = 0;
    let x = 0;
    let y = 0;
    let drag = null;
    let ignoreClick = false;
    let plane;
    const initialCursor = root.style.cursor;

    const motion=controls.querySelector('[data-orbit-motion]');
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const key='orbita.orbit.motion';
    let enabled=!preference.matches;
    try{if(localStorage.getItem(key)==='off')enabled=false}catch{}
    let outerPhase=0,innerPhase=0,frame=0,previousFrame=0,resume=0,hovering=false;
    let inView=false,keyboard=false;
    let elements=[], links=[], expanded=false;
    // Derive the graph only when the team or its status changes. Idle motion
    // updates the same elements and keeps the selected button and focus intact.
    function snapshot(){
      const rows=[...plane.querySelectorAll(rowSelector)];
      const satellites=rows.filter(row=>!['Orquestrador','Mestre'].includes(row.dataset.agent));
      expanded=satellites.length>8;
      // Reserve space for the longer labels on the smaller ring.
      const outerCount=Math.max(Math.ceil(satellites.length*.6),satellites.length-8);
      const editor=satellites.findIndex(row=>row.dataset.agent==='CapCut');
      if(editor>=outerCount)satellites.splice(outerCount-1,0,...satellites.splice(editor,1));
      plane.classList.toggle('expanded-team',expanded);
      const graph=plane.querySelector('.agent-links');
      const previous=new Map(Array.from(graph?.children||[],el=>[el.dataset.runningAgent,el]));
      links=[];
      elements=rows.map(row=>{
        const i=satellites.indexOf(row);
        const outer=expanded?i<outerCount:i%2===0;
        const part=expanded?(outer?i/outerCount:(i-outerCount+.5)/(satellites.length-outerCount)):i/Math.max(1,satellites.length);
        row.dataset.orbitRing=i<0?'center':outer?'outer':'inner';
        const item={row,center:i<0,outer,angle:part*360-90};
        if(i>=0&&graph&&row.querySelector('.agent-status.running')){
          const name=row.dataset.agent;
          let line=previous.get(name);
          if(!line){
            line=document.createElementNS('http://www.w3.org/2000/svg','line');
            line.dataset.runningAgent=name;
            line.setAttribute('x1','50');line.setAttribute('y1','50');
            graph.append(line);
          }
          links.push({item,line});
          previous.delete(name);
        }
        return item;
      });
      for(const line of previous.values())line.remove();
      const small=root.clientWidth<630;
      const rx=expanded?(small?40:39.5):38,ry=expanded?37.5:34;
      // Oito agentes no anel interno precisam de mais arco para os nomes em tablets.
      const dense=satellites.length-outerCount>=8 && root.clientWidth>=600 && root.clientWidth<800;
      const ix=dense?22.5:expanded?20:24,iy=dense?20.5:expanded?19.5:21.5;
      for(const [prop,n] of Object.entries({rx,ry,ix,iy}))plane.style.setProperty('--'+prop,n+'%');
      for(const e of elements){
        e.rx=e.outer?rx:ix;e.ry=e.outer?ry:iy;
      }
    }
    function layoutAgents(){
      for(const item of elements){
        const angle=(item.angle+rotation+(item.outer?outerPhase:innerPhase))*Math.PI/180;
        item.left=item.center?50:50+item.rx*Math.cos(angle);
        item.top=item.center?50:50+item.ry*Math.sin(angle);
        item.row.style.setProperty('--x',item.left.toFixed(4)+'%');
        item.row.style.setProperty('--y',item.top.toFixed(4)+'%');
      }
      for(const {line,item} of links){
        line.setAttribute('x2',item.left.toFixed(4));
        line.setAttribute('y2',item.top.toFixed(4));
      }
    }
    function mayRun(){
      return !events.signal.aborted&&enabled&&inView&&plane&&!document.hidden&&!drag&&!hovering&&!keyboard;
    }
    function syncLoop(){
      if(!mayRun()){
        if(frame)cancelAnimationFrame(frame);
        frame=previousFrame=0;
      }else if(!frame)frame=requestAnimationFrame(advance);
    }
    function advance(now){
      frame=0;
      if(!mayRun())return;
      if(!previousFrame||now<resume)previousFrame=now;
      const elapsed=now-previousFrame;
      if(elapsed>=32){
        const dt=Math.min(70,elapsed)/1000;
        previousFrame=now;
        outerPhase=degrees(outerPhase+dt*2.55);
        innerPhase=degrees(innerPhase-dt*3.25);
        layoutAgents();
      }
      syncLoop();
    }
    function setMotion(next){
      enabled=next;
      root.dataset.motion=enabled?'on':'off';
      if(motion){
        const label=enabled?'Pausar movimento':'Retomar movimento';
        motion.setAttribute('aria-label',label);
        motion.title=label;motion.dataset.paused=String(!enabled);
        motion.querySelector('span').textContent=enabled?'Pausar':'Retomar';
      }
      resume=0;
      syncLoop();
    }
    const visibility=new IntersectionObserver(entries=>{
      inView=entries.at(-1).isIntersecting;
      syncLoop();
    });
    visibility.observe(root);
    listen(document,'visibilitychange',syncLoop);
    listen(preference,'change',e=>{
      let paused=false;
      try{paused=localStorage.getItem(key)==='off'}catch{}
      setMotion(!paused&&!e.matches);
    });
    listen(root,'pointermove',e=>{
      if(drag||e.pointerType==='touch')return;
      const over=!!e.target.closest(rowSelector);
      if(hovering!==over){hovering=over;syncLoop()}
    });
    listen(root,'pointerleave',()=>{hovering=false;syncLoop()});
    listen(root,'focusout',()=>{keyboard=false;syncLoop()});
    setMotion(enabled);
    function refresh(rebuild=true) {
      if (events.signal.aborted) return;
      plane = root.querySelector('[data-orbit-plane]');
      // A hidden tab has no dimensions. Keep its viewport until it becomes visible.
      if (root.clientWidth && root.clientHeight) {
        const fraction = 0.16 + Math.max(0, percent / 100 - 1) / 2;
        x = clamp(x, -root.clientWidth * fraction, root.clientWidth * fraction);
        y = clamp(y, -root.clientHeight * fraction, root.clientHeight * fraction);
      }
      if (plane) {
        plane.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + percent / 100 + ')';
        if(rebuild)snapshot();
        layoutAgents();
      }
      syncLoop();
      root.dataset.rotation = String(rotation);
      for (const button of controls.querySelectorAll('[data-orbit-zoom]')) {
        button.disabled = button.dataset.orbitZoom === '1' ? percent >= 160 : percent <= 80;
      }
      const output = controls.querySelector('[data-orbit-scale]');
      if (output && output.textContent !== percent + '%') output.textContent = percent + '%';
      const resetButton = controls.querySelector('[data-orbit-reset]');
      if (resetButton) resetButton.disabled = percent === 100 && rotation === 0 && x === 0 && y === 0 && (enabled || (!innerPhase && !outerPhase));
    }

    function endDrag() {
      if (!drag) return;
      const id = drag.id;
      if(drag.started)resume=performance.now()+2400;
      drag = null;
      syncLoop();
      delete root.dataset.dragging;
      root.style.cursor = initialCursor;
      if (root.hasPointerCapture(id)) root.releasePointerCapture(id);
    }

    function reset() {
      endDrag();
      percent = 100;
      rotation = outerPhase = innerPhase = 0;
      resume=performance.now()+1800;
      x = y = 0;
      refresh();
    }

    listen(controls, 'click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled || !controls.contains(button)) return;
      if(button.hasAttribute('data-orbit-motion')){
        hovering=keyboard=false;
        setMotion(!enabled);refresh(false);
        try{localStorage.setItem(key,enabled?'on':'off')}catch{}
        return;
      }
      resume=performance.now()+2400;
      if (button.hasAttribute('data-orbit-reset')) return reset();
      const turn = Number(button.dataset.orbitTurn);
      if (turn === -1 || turn === 1) {
        rotation = degrees(rotation + 30 * turn);
        refresh();
        return;
      }
      const direction = Number(button.dataset.orbitZoom);
      if (direction === -1 || direction === 1) {
        percent = clamp(percent + direction * 20, 80, 160);
        refresh();
      }
    });
    listen(root, 'pointerdown', event => {
      if (!event.isPrimary) { endDrag(); return; }
      if (drag || event.button !== 0 || !plane) return;
      if (event.target.closest(interactive) && !event.target.closest(rowSelector)) return;
      ignoreClick = false;
      hovering=keyboard=false;
      drag = {
        id:event.pointerId, clientX:event.clientX, clientY:event.clientY, rotation, x, y,
        pan:event.shiftKey && event.pointerType !== 'touch', started:false
      };
      syncLoop();
    });
    listen(window, 'pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.clientX;
      const dy = event.clientY - drag.clientY;
      if (!drag.started) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
        // Leave vertical touch gestures and pinch zoom to the browser.
        if (event.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) return endDrag();
        drag.started = true;
        root.setPointerCapture(event.pointerId);
        root.dataset.dragging = 'true';
        root.style.cursor = 'grabbing';
        ignoreClick = true;
      }
      if (drag.pan) {
        x = drag.x + dx;
        y = drag.y + dy;
      } else {
        rotation = degrees(drag.rotation + dx * 270 / Math.max(1,root.clientWidth));
      }
      refresh(false);
    });
    for (const type of ['pointerup','pointercancel']) {
      listen(window, type, event => { if (drag?.id === event.pointerId) endDrag(); });
    }
    listen(root,'lostpointercapture',event => {
      if (event.target === root && drag?.id === event.pointerId) endDrag();
    });
    listen(window,'blur',endDrag);
    root.addEventListener('click',event => {
      if (!ignoreClick || event.detail === 0) return;
      ignoreClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },{capture:true,signal:events.signal});

    function reveal(button) {
      const area = root.getBoundingClientRect();
      if (!area.width || !area.height) return;
      const node = button.getBoundingClientRect();
      const margin = 4;
      x += Math.max(0, area.left + margin - node.left) - Math.max(0, node.right - area.right + margin);
      y += Math.max(0, area.top + margin - node.top) - Math.max(0, node.bottom - area.bottom + margin);
      refresh();
    }

    listen(root, 'focusin', event => {
      const button = event.target.closest(rowSelector);
      if(button&&!drag&&button.matches(':focus-visible')){keyboard=true;syncLoop()}
      // Keep the target under the pointer until its native click has fired.
      if (button && !drag && !button.matches(':active')) reveal(button);
    });

    listen(root, 'keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const current = event.target.closest(rowSelector);
      const {key} = event;
      if (!current || !(Object.hasOwn(keySteps,key) || key === 'Home' || key === 'End')) return;
      const rows = [...root.querySelectorAll(rowSelector)];
      const index = rows.indexOf(current);
      if (index < 0) return;
      let next;
      if (key === 'Home') next = rows[0];
      else if (key === 'End') next = rows.at(-1);
      else next = rows[(index + keySteps[key] + rows.length) % rows.length];
      event.preventDefault();
      const name = next.dataset.agent;
      onSelect(name);
      // Selecting an agent can rebuild the plane and replace every button.
      const active = [...root.querySelectorAll(rowSelector)].find(button => button.dataset.agent === name);
      if (active) active.focus({preventScroll:true});
    });
    const resize = new ResizeObserver(refresh);
    resize.observe(root);
    refresh();

    return {refresh, reset, destroy() {
      events.abort();
      visibility.disconnect();
      cancelAnimationFrame(frame);
      resize.disconnect();
      endDrag();
    }};
  }

  window.OrbitaAgentMap = Object.freeze({mount});
})();
