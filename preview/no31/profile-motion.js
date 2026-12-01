// Keep one live profile. The compact layout remains in flow while the opening pose is drawn over it.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const ease = n => n*n*(3-2*n);

export function createProfileScene(reduced) {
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
  const cue = track.querySelector(".intro-cue");
  const pieces = [name,focus,portrait,copy,social];
  const baseline = name.querySelector(".name-baseline");
  const latin = name.querySelector(".name-en");
  const meter = document.createElement("canvas").getContext("2d");
  const reveals = Array.from(document.querySelectorAll("[data-reveal], .record li"), el => ({
    el, type:el.dataset.reveal || "record", top:0, amount:NaN
  }));
  let run=0, start=0, simpleGate=0, previousPhase=NaN, reading=null, first=true;
  let fraction=0;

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
    track.style.setProperty("--intro-run",run+"px");
    track.toggleAttribute("data-stage",enhanced);
    root.toggleAttribute("data-profile-motion",!reduced.matches);
    for (const record of reveals) {
      record.top=record.el.getBoundingClientRect().top+window.scrollY;
      record.amount=NaN;
    }
    root.removeAttribute("data-profile-measuring");
    previousPhase=NaN;
    if (first && enhanced && window.scrollY<=1 && (!location.hash || location.hash==="#top" || location.hash==="#about-me")) {
      track.setAttribute("data-arrival","");
      social.addEventListener("animationend",()=>track.removeAttribute("data-arrival"),{once:true});
    }
    first=false;
  }

  function update(scroll,height) {
    const offset=scroll-start;
    fraction=run ? clamp(offset/run,0,1) : 0;
    if (previousPhase!==fraction) {
      // All curves are functions of scroll, including the shallow arc. Reversing a wheel
      // or touch gesture samples the same pose without a queued or one-way transition.
      const remaining=(from,to)=>1-ease(clamp((fraction-from)/(to-from),0,1));
      const phase=(key,value)=>track.style.setProperty(key,value.toFixed(6));
      phase("--open",remaining(0,1));
      phase("--bow",16*fraction*fraction*(1-fraction)*(1-fraction));
      phase("--name-move",remaining(.035,.91));
      phase("--name-size",remaining(.085,.96));
      const faceMove=remaining(0,.88);
      phase("--face-move",faceMove);
      phase("--face-bow",4*faceMove*(1-faceMove));
      phase("--focus-move",remaining(.085,.96));
      phase("--copy-move",remaining(.10,.95));
      phase("--copy-size",remaining(.12,.97));
      phase("--links-move",remaining(.14,1));
      const showCue=Boolean(run) && fraction<.24;
      cue.hidden=!showCue;
      if (showCue) cue.style.opacity=(1-ease(clamp(fraction/.24,0,1))).toFixed(3);
      previousPhase=fraction;
    }
    if (offset>6) track.removeAttribute("data-arrival");
    const inReading=run ? offset>=run-.5 : offset>=simpleGate;
    if (reading!==inReading) {
      reading=inReading;
      root.toggleAttribute("data-profile-reading",reading);
      document.dispatchEvent(new Event("profileviewchange"));
    }
    if (reduced.matches) return;
    for (const record of reveals) {
      const top=record.top-scroll;
      const visible=ease(clamp((height*.995-top)/(height*.24),0,1));
      const rise=1-visible;
      const drift=record.type==="image" ? 7*clamp((top-height*.4)/(height*.65),-1,1) : 0;
      const depth=record.type==="image" ? 28 : record.type==="paper" ? 21 : record.type==="heading" ? 15 : 11;
      const amount=+(rise*depth+drift).toFixed(2);
      if (amount===record.amount) continue;
      record.el.style.setProperty("--ink-rise",amount+"px");
      record.el.style.setProperty("--ink-opacity",(.16+.84*visible).toFixed(3));
      record.amount=amount;
    }
  }
  cue.addEventListener("click",event=>{
    if (event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // Move keyboard focus to the persistent content before its temporary cue disappears.
    if (cue.matches(":focus-visible")) document.getElementById("main").focus({preventScroll:true});
    window.scrollTo({top:start+run,behavior:reduced.matches?"auto":"smooth"});
  });
  return {measure,update,get fraction(){ return fraction; }};
}
