// Keep one live profile. The compact layout remains in flow while the opening pose is drawn over it.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const ease = n => n*n*(3-2*n);

export function createProfileScene(reduced, updateCar = () => {}) {
  const root = document.documentElement;
  const header = document.querySelector(".header");
  const track = document.getElementById("about-me");
  const stage = track.querySelector(".introduction");
  const name = stage.querySelector("h1");
  const focus = stage.querySelector(".focus");
  const bio = stage.querySelector(".biography");
  const portrait = bio.querySelector(".portrait-lens");
  const copy = bio.querySelector(".bio-copy");
  const social = bio.querySelector(".social");
  const pieces = [name,focus,portrait,copy,social];
  const baseline = name.querySelector(".name-baseline");
  const latin = name.querySelector(".name-en");
  const meter = document.createElement("canvas").getContext("2d");
  // Each layer follows the real document offset. Bound the distance it can
  // trail, so a fast swipe or an anchor jump still lands in the right section.
  const titleLayer={y:0, rate:14, limit:88};
  const proseLayer={y:0, rate:9, limit:112};
  const figureLayer={y:0, rate:5.6, limit:142};
  const layers=[titleLayer,proseLayer,figureLayer];
  const reveals = Array.from(document.querySelectorAll("[data-reveal], .record li"), el => {
    const type=el.dataset.reveal || "record";
    const layer=type==="paper" ? figureLayer : type==="heading" ? titleLayer : proseLayer;
    return {el,type,layer,top:0,x:NaN,y:NaN,opacity:NaN};
  });
  let run=0, start=0, simpleGate=0, reading=null, first=true, needsSync=true;
  let scrollTop=0, viewHeight=1, fraction=0, frame=0, last=0;
  let aim=0, titlePan=0, figurePan=0, panScale=0, headingSlide=0;
  let lastTitle=NaN, lastFigure=NaN, lastProse=NaN;

  function measure() {
    root.setAttribute("data-profile-measuring","");
    stage.style.setProperty("--face-rest-y","0px");
    const viewport=root.clientWidth, height=root.clientHeight;
    const headerHeight=header.offsetHeight, available=height-headerHeight;
    const frame=stage.getBoundingClientRect();
    start=Math.max(0,track.getBoundingClientRect().top+window.scrollY-headerHeight);
    const boxes=new Map(pieces.map(el=>{
      const r=el.getBoundingClientRect();
      return [el,{x:r.left-frame.left,y:r.top-frame.top,w:r.width,h:r.height}];
    }));
    const n=boxes.get(name), f=boxes.get(focus), p=boxes.get(portrait);
    const c=boxes.get(copy), l=boxes.get(social);
    const textStyle=getComputedStyle(latin);
    let inkCenter=n.h*.48;
    if (meter) {
      meter.font=textStyle.fontWeight+" "+textStyle.fontSize+" "+textStyle.fontFamily;
      const m=meter.measureText(latin.textContent);
      const base=baseline.getBoundingClientRect().top-frame.top-n.y;
      if (m.actualBoundingBoxAscent) inkCenter=base+(m.actualBoundingBoxDescent-m.actualBoundingBoxAscent)/2;
    }
    // The reading grid shares one row. Trim font leading from that row on both
    // screen sizes so the resting portrait is centred on the visible letters.
    const restShift=n.y+inkCenter-(p.y+p.h/2);
    stage.style.setProperty("--face-rest-y",restShift.toFixed(3)+"px");
    p.y+=restShift;
    function place(el,x,y,scale,arcX=0,arcY=0) {
      const box=boxes.get(el);
      for (const [key,value] of [["--pose-x",x-box.x],["--pose-y",y-box.y],["--arc-x",arcX],["--arc-y",arcY]]) {
        el.style.setProperty(key,value.toFixed(2)+"px");
      }
      el.style.setProperty("--growth",(scale-1).toFixed(6));
    }
    function placeFace(x,y,diameter) {
      // Only the horizontal path bends. Vertical position and diameter share
      // one monotone curve, including the top edge and centre of the portrait.
      const bow=clamp((p.x-x)*.15,-28,28);
      place(portrait,x,y,diameter/p.w,bow,0);
    }

    const phone=window.matchMedia("(max-width: 650px)").matches;
    let enhanced=false;
    if (!reduced.matches && phone && available>=355) {
      const gutter=clamp(viewport*.052,15,30);
      const width=viewport-2*gutter, x=gutter-frame.left;
      const face=clamp(width*.39,102,159);
      const nameSpace=width-face-clamp(width*.04,10,19);
      const sn=Math.min(1.92,nameSpace/n.w);
      const sf=Math.min(1.19,width/f.w), sc=Math.min(1.07,width/c.w), sl=Math.min(1.07,width/l.w);
      const nameAxis=inkCenter*sn;
      const above=Math.max(face/2,nameAxis), below=Math.max(face/2,n.h*sn-nameAxis);
      const gap1=clamp(available*.044,18,36), gap2=clamp(available*.028,14,24);
      const bodyHeight=above+below+gap1+f.h*sf+gap2+c.h*sc+10+l.h*sl;
      const y=Math.max(10,(available-45-bodyHeight)*.44,p.y+9-(above-face/2));
      enhanced=sn>=1 && y+bodyHeight<=available-18;
      if (enhanced) {
        const axis=y+above;
        const fy=axis+below+gap1, cy=fy+f.h*sf+gap2;
        place(name,x,axis-nameAxis,sn,4,-8);
        placeFace(x+width-face,axis-face/2,face);
        place(focus,x,fy,sf,0,-4);
        place(copy,x,cy,sc);
        place(social,x,cy+c.h*sc+10,sl);
      }
    } else if (!reduced.matches && !phone && available>=225) {
      const width=Math.min(1344,viewport-2*clamp(viewport*.061,26,108));
      const x=(viewport-width)/2-frame.left, gap=clamp(width*.063,34,86);
      const left=(width-gap)*.536, right=width-left-gap, rx=x+left+gap;
      const sn=Math.min(clamp(viewport*.135,114,216)/parseFloat(textStyle.fontSize),left/n.w);
      const face=clamp(viewport*.171,144,264);
      const sf=Math.min(1.33,left/f.w), sc=Math.min(1.17,right/c.w), sl=Math.min(1.14,right/l.w);
      const verticalGap=clamp(available*.042,16,36), linkGap=clamp(available*.016,8,14);
      // A shared optical axis pairs the ink of the Latin name with the centre of the portrait.
      const above=Math.max(face/2,inkCenter*sn), below=Math.max(face/2,(n.h-inkCenter)*sn);
      const body=Math.max(f.h*sf,c.h*sc+linkGap+l.h*sl);
      const total=above+below+verticalGap+body;
      const top=Math.max(14,(available-40-total)*.46,p.y+12-(above-face/2));
      if (top+total<=available-26) {
        enhanced=true;
        const axis=top+above, textY=axis+below+verticalGap;
        place(name,x,axis-inkCenter*sn,sn,12,-6);
        placeFace(rx,axis-face/2,face);
        place(focus,x,textY,sf,-4,-5);
        place(copy,rx,textY,sc,4,-3);
        place(social,rx,textY+c.h*sc+linkGap,sl,4,0);
      } else {
        // On a short landscape window the portrait and name share the left column.
        const faceSmall=Math.min(face,clamp(available*.38,103,151));
        const nameScale=Math.min(1.64,(left-faceSmall-14)/n.w);
        const focusScale=Math.min(1.14,left/f.w), copyScale=Math.min(1.12,right/c.w);
        const leftRow=Math.max(faceSmall,n.h*nameScale);
        const leftHeight=leftRow+12+f.h*focusScale, rightHeight=c.h*copyScale+8+l.h*sl;
        const lowTop=Math.max(7,(available-leftHeight-22)*.44,p.y+6-(leftRow-faceSmall)/2);
        enhanced=nameScale>=.95 && Math.max(lowTop+leftHeight,rightHeight+12)<=available-10;
        if (enhanced) {
          const axis=lowTop+leftRow/2;
          const textY=Math.max(8,(available-rightHeight-22)*.46);
          place(name,x,axis-inkCenter*nameScale,nameScale,2,-5);
          placeFace(x+left-faceSmall,axis-faceSmall/2,faceSmall);
          place(focus,x,lowTop+leftRow+12,focusScale);
          place(copy,rx,textY,copyScale);
          place(social,rx,textY+c.h*copyScale+8,sl);
        }
      }
    }
    run=enhanced ? Math.ceil(Math.max(clamp(available*.76,265,790),available-stage.offsetHeight+58)) : 0;
    simpleGate=Math.max(72,Math.min(available*.37,stage.offsetHeight*.58));
    panScale=enhanced && !phone ? Math.min(1,viewport/1150) : 0;
    headingSlide=Math.min(36,viewport*.035);
    track.style.setProperty("--intro-run",run+"px");
    track.toggleAttribute("data-stage",enhanced);
    root.toggleAttribute("data-profile-motion",!reduced.matches);
    for (const record of reveals) {
      record.top=record.el.getBoundingClientRect().top+window.scrollY;
      record.x=record.y=record.opacity=NaN;
    }
    root.removeAttribute("data-profile-measuring");
    lastTitle=lastFigure=lastProse=NaN;
    needsSync=true;
    if (first && enhanced && window.scrollY<=1 && (!location.hash || location.hash==="#top" || location.hash==="#about-me")) {
      track.setAttribute("data-arrival","");
      social.addEventListener("animationend",()=>track.removeAttribute("data-arrival"),{once:true});
    }
    first=false;
  }

  const phaseAt=y=>run ? clamp((y-start)/run,0,1) : 0;
  const remaining=(p,from,to)=>1-ease(clamp((p-from)/(to-from),0,1));
  const phase=(key,value)=>track.style.setProperty(key,value.toFixed(6));

  function paint(restore = false) {
    const title=phaseAt(titleLayer.y), figure=phaseAt(figureLayer.y), prose=phaseAt(proseLayer.y);
    if (title!==lastTitle) {
      phase("--open",remaining(title,0,1));
      phase("--bow",16*title*title*(1-title)*(1-title));
      phase("--name-move",remaining(title,.035,.91));
      phase("--name-size",remaining(title,.085,.96));
      lastTitle=title;
    }
    if (figure!==lastFigure) {
      const faceMove=remaining(figure,0,.88);
      phase("--face-move",faceMove);
      phase("--face-bow",4*faceMove*(1-faceMove));
      lastFigure=figure;
    }
    if (prose!==lastProse) {
      phase("--focus-move",remaining(prose,.085,.96));
      phase("--copy-move",remaining(prose,.10,.95));
      phase("--copy-size",remaining(prose,.12,.97));
      phase("--links-move",remaining(prose,.14,1));
      lastProse=prose;
    }
    const offset=scrollTop-start;
    const inReading=run ? offset>=run-.5 && Math.min(title,figure,prose)>=.99 : offset>=simpleGate;
    if (reading!==inReading) {
      reading=inReading;
      root.toggleAttribute("data-profile-reading",reading);
      document.dispatchEvent(new Event("profileviewchange"));
    }
    updateCar(run ? fraction : clamp(offset/simpleGate,0,1),reading,restore);
    if (reduced.matches) return;
    for (const record of reveals) {
      const top=record.top-record.layer.y, height=viewHeight;
      const visible=ease(clamp((height-top)/(height*.24),0,1));
      const rise=1-visible;
      const paper=record.type==="paper", heading=record.type==="heading";
      const drift=paper ? 9*clamp((top-height*.4)/(height*.65),-1,1) : 0;
      const lag=(scrollTop-record.layer.y)*(paper ? .23 : heading ? .10 : .065);
      const depth=paper ? 30 : heading ? 16 : 11;
      const x=heading ? +(-headingSlide*rise).toFixed(2) : 0;
      const y=+(rise*depth+drift+lag).toFixed(2);
      const opacity=+(.20+.80*visible).toFixed(3);
      if (x!==record.x) record.el.style.setProperty("--ink-x",x+"px");
      if (y!==record.y) record.el.style.setProperty("--ink-rise",y+"px");
      if (opacity!==record.opacity) record.el.style.setProperty("--ink-opacity",String(opacity));
      record.x=x; record.y=y; record.opacity=opacity;
    }
  }

  // A monotone exponential settles at the same pose from either direction.
  // The compositor can draw text at the display rate while the aurora samples at 30 Hz.
  function follow(value,target,rate,dt,epsilon) {
    const next=target+(value-target)*Math.exp(-rate*dt);
    return Math.abs(next-target)<epsilon ? target : next;
  }
  function setPan(title,figure) {
    if (title!==titlePan) track.style.setProperty("--name-pan",(9*title).toFixed(2)+"px");
    if (figure!==figurePan) track.style.setProperty("--face-pan",(-14*figure).toFixed(2)+"px");
    titlePan=title; figurePan=figure;
  }
  function schedule() {
    const moving=titlePan!==aim || figurePan!==aim || layers.some(layer=>layer.y!==scrollTop);
    if (moving && !frame && !document.hidden && !reduced.matches) frame=requestAnimationFrame(advance);
    if (!moving) last=0;
  }
  function advance(now) {
    frame=0;
    if (document.hidden || reduced.matches) { last=0; return; }
    const dt=last ? clamp((now-last)/1000,0,.10) : 1/60;
    last=now;
    for (const layer of layers) layer.y=follow(layer.y,scrollTop,layer.rate,dt,.12);
    setPan(follow(titlePan,aim,8,dt,.001),follow(figurePan,aim,4.8,dt,.001));
    paint();
    schedule();
  }
  function update(scroll,height,instant=false) {
    scrollTop=scroll; viewHeight=Math.max(1,height); fraction=phaseAt(scroll);
    if (scroll-start>6) track.removeAttribute("data-arrival");
    if (instant || needsSync || reduced.matches || document.hidden) {
      if (frame) cancelAnimationFrame(frame);
      frame=last=0; needsSync=false;
      for (const layer of layers) layer.y=scroll;
      if (!panScale || reduced.matches) aim=0;
      setPan(aim,aim);
    } else {
      for (const layer of layers) {
        const limit=Math.min(layer.limit,viewHeight*.18);
        layer.y=clamp(layer.y,scroll-limit,scroll+limit);
      }
    }
    paint(instant);
    schedule();
  }
  function point(x) {
    aim=panScale*x;
    schedule();
  }
  return {measure,update,point,get fraction(){ return fraction; }};
}
