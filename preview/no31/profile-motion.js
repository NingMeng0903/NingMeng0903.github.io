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
  const pieces = [name,focus,bio,portrait,copy,social];
  const reveals = Array.from(document.querySelectorAll("[data-reveal], .record li"), el => ({
    el, type:el.dataset.reveal || "record", top:0, amount:NaN
  }));
  let run=0, start=0, simpleGate=0, previousPhase=NaN, reading=null, first=true;
  let fraction=0;

  function measure() {
    root.setAttribute("data-profile-measuring","");
    // Measure the original text layout, independently of the current scroll pose.
    pieces.forEach(el => {
      el.style.removeProperty("--pose-x");
      el.style.removeProperty("--pose-y");
      el.style.removeProperty("--growth");
    });
    const viewport=root.clientWidth, height=root.clientHeight;
    const headerHeight=header.offsetHeight;
    const available=height-headerHeight;
    const frame=stage.getBoundingClientRect();
    start=Math.max(0,track.getBoundingClientRect().top+window.scrollY-headerHeight);
    const boxes=new Map(pieces.map(el=>{
      const r=el.getBoundingClientRect();
      return [el,{x:r.left-frame.left,y:r.top-frame.top,w:r.width,h:r.height}];
    }));
    const n=boxes.get(name), f=boxes.get(focus), b=boxes.get(bio);
    const p=boxes.get(portrait), c=boxes.get(copy), l=boxes.get(social);
    const place=(el,x,y,scale)=>{
      const box=boxes.get(el);
      el.style.setProperty("--pose-x",(x-box.x).toFixed(2)+"px");
      el.style.setProperty("--pose-y",(y-box.y).toFixed(2)+"px");
      el.style.setProperty("--growth",(scale-1).toFixed(5));
    };
    const phone=window.matchMedia("(max-width: 650px)").matches;
    let enhanced=!reduced.matches && available>=(phone ? 376 : 230);
    if (enhanced && phone) {
      const gutter=clamp(viewport*.052,14,28);
      const width=viewport-2*gutter, x=gutter-frame.left;
      const sn=Math.min(1.69,width/n.w), sf=Math.min(1.28,width/f.w), sb=Math.min(1.065,width/b.w);
      const nameGap=clamp(available*.017,10,18), bioGap=clamp(available*.058,27,51);
      const block=n.h*sn+nameGap+f.h*sf+bioGap+b.h*sb;
      enhanced=block<=available-42;
      if (enhanced) {
        const y=Math.max(10,(available-55-block)*.49);
        const fy=y+n.h*sn+nameGap;
        place(name,x,y,sn);
        place(focus,x,fy,sf);
        place(bio,x,fy+f.h*sf+bioGap,sb);
        // The portrait keeps the text wrap of the natural mobile layout.
        place(portrait,p.x-p.w*.145,p.y-7,1.145);
      }
    } else if (enhanced) {
      const width=Math.min(1392,viewport-2*clamp(viewport*.043,26,84));
      const margin=(viewport-width)/2-frame.left;
      const gap=clamp(width*.055,34,84);
      const leftWidth=(width-gap)*.557, rightWidth=width-gap-leftWidth;
      const rightX=margin+leftWidth+gap;
      const sn=Math.min(1.83,leftWidth/n.w), sf=Math.min(1.49,leftWidth/f.w);
      let sp=clamp(viewport*.132,132,185)/p.w;
      let sc=Math.min(1.235,rightWidth/c.w), sl=Math.min(1.15,rightWidth/l.w);
      const nameGap=clamp(available*.028,15,28);
      let portraitGap=clamp(available*.031,17,29), socialGap=clamp(available*.014,9,15);
      const leftH=n.h*sn+nameGap+f.h*sf;
      let rightH=p.h*sp+portraitGap+c.h*sc+socialGap+l.h*sl;
      if (rightH>available-32) {
        // Low landscape windows can keep the large name while the portrait column uses less height.
        const minimum=p.h+8+c.h+4+l.h;
        const fit=clamp((available-18-minimum)/Math.max(1,rightH-minimum),0,1);
        sp=1+(sp-1)*fit; sc=1+(sc-1)*fit; sl=1+(sl-1)*fit;
        portraitGap=8+(portraitGap-8)*fit; socialGap=4+(socialGap-4)*fit;
        rightH=p.h*sp+portraitGap+c.h*sc+socialGap+l.h*sl;
      }
      enhanced=Math.max(leftH,rightH)<=available-14;
      if (enhanced) {
        const y=Math.max(12,(available-57-leftH)*.49);
        const py=Math.max(12,(available-57-rightH)*.49);
        const cy=py+p.h*sp+portraitGap;
        place(name,margin,y,sn);
        place(focus,margin,y+n.h*sn+nameGap,sf);
        place(portrait,rightX,py,sp);
        place(copy,rightX,cy,sc);
        place(social,rightX,cy+c.h*sc+socialGap,sl);
      } else {
        // Give a short landscape window two independent columns: face and name
        // at the left, the full biography at the right. Both return to the same compact layout.
        const faceH=Math.min(p.h*1.11,available*.34);
        const smallFocus=Math.min(sf,1.12);
        const smallName=Math.min(sn,1.58,(available-36-faceH-f.h*smallFocus)/n.h);
        const smallCopy=Math.min(1.15,rightWidth/c.w);
        const rightHeight=c.h*smallCopy+8+l.h*sl;
        enhanced=smallName>=1.04 && rightHeight<=available-14;
        if (enhanced) {
          const leftHeight=faceH+9+n.h*smallName+9+f.h*smallFocus;
          const py=Math.max(5,(available-leftHeight)*.38), ny=py+faceH+9;
          const cy=Math.max(8,(available-20-rightHeight)*.5);
          place(portrait,margin,py,faceH/p.h);
          place(name,margin,ny,smallName);
          place(focus,margin,ny+n.h*smallName+9,smallFocus);
          place(copy,rightX,cy,smallCopy);
          place(social,rightX,cy+c.h*smallCopy+8,sl);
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
      const mix=.19*fraction+.81*ease(fraction);
      track.style.setProperty("--open",(1-mix).toFixed(6));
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
