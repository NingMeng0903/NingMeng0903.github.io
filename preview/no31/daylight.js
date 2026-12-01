import {createAurora} from "./aurora-silk.js?v=8";
import {createProfileScene} from "./profile-motion.js?v=9";
import {connectSectionTravel} from "./section-travel.js?v=2";

function connectPortraitGarden(portrait, reduced, readPointer) {
  const wide=matchMedia("(min-width: 801px)");
  const canvas=document.querySelector(".sunflower-garden");
  const status=document.getElementById("garden-status");
  let ticket=0, waiting=false, stop=null, assets=null;
  function reset() {
    ticket++; waiting=false;
    if (stop) stop();
    stop=null; status.textContent="";
  }
  function availability() {
    portrait.disabled=!wide.matches || document.documentElement.hasAttribute("data-profile-reading");
    if (!wide.matches) reset();
    else if (portrait.disabled) {
      ticket++; waiting=false;
      stop?.({fade:true});
    }
  }
  function warm() {
    if (portrait.disabled || assets) return;
    assets=import("./sunflowers.js?v=7").then(({loadHeads,playGarden})=>
      ({heads:loadHeads(),playGarden})
    ).catch(()=>{ assets=null; return null; });
  }
  portrait.addEventListener("pointerenter",warm,{passive:true});
  portrait.addEventListener("focus",warm);
  portrait.addEventListener("click",async ()=>{
    if (portrait.disabled || waiting || stop) return;
    waiting=true;
    warm();
    const id=++ticket, ready=await assets;
    if (id!==ticket) return;
    waiting=false;
    if (!ready || document.hidden || !wide.matches) return;
    stop=ready.playGarden(canvas,ready.heads,reduced.matches,readPointer,()=>{
      stop=null; status.textContent="";
    });
    if (stop) status.textContent="A small garden of sunflowers is in bloom.";
  });
  portrait.addEventListener("keydown",e=>{
    if (e.repeat && (e.key==="Enter" || e.key===" ")) e.preventDefault();
  });
  document.addEventListener("keydown",e=>{ if (e.key==="Escape" && (waiting || stop)) reset(); });
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) reset(); });
  window.addEventListener("pagehide",reset);
  wide.addEventListener("change",availability);
  reduced.addEventListener("change",reset);
  document.addEventListener("profileviewchange",availability);
  availability();
}

(() => {
  const header=document.querySelector(".header");
  const navBar=header.querySelector("nav");
  const lens=document.querySelector(".portrait-lens");
  const car=document.getElementById("pet-car");
  const nav=Array.from(header.querySelectorAll("nav a"));
  const sections=nav.map(a=>document.getElementById(a.hash.slice(1)));
  const canvas=document.querySelector(".aurora");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const fine=matchMedia("(any-hover: hover) and (any-pointer: fine)");
  const sky=createAurora(canvas,canvas.getContext("2d",{alpha:false}));
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const scene=createProfileScene(reduced);
  let progress=0, active=-1, geometryPending=0, layoutPending=0;
  let targetX=0,targetY=0, pointerX=0,pointerY=0, travel=0;
  let introTravel=0, glint=-1, targetTone=0, tone=0, stillTone=NaN;
  let frame=0, last=0, time=0;
  connectPortraitGarden(lens,reduced,()=>[targetX,targetY]);
  const selectedDestination=connectSectionTravel(header,nav,sections,reduced,trackScroll);
  function readPage() {
    geometryPending=0;
    const height=Math.max(1,window.innerHeight);
    const full=document.documentElement.scrollHeight;
    const offset=Math.max(0,window.scrollY);
    scene.update(offset,height);
    progress=clamp(offset/Math.max(1,full-height),0,1);
    const threshold=header.offsetHeight+.2*height;
    const readingLine=header.offsetHeight+clamp(height*.032,16,32);
    let current=0, previousTop=0;
    targetTone=0;
    sections.forEach((s,i)=>{
      const top=s.getBoundingClientRect().top;
      if (top<=threshold) current=i;
      if (i) {
        const span=Math.max(1,Math.min(height*.65,(top-previousTop)*.72));
        const f=clamp(1-(top-readingLine)/span,0,1);
        targetTone+=f*f*(3-2*f);
      }
      previousTop=top;
    });
    if (offset+height>=full-2) current=sections.length-1;
    if (reduced.matches && sky && (Number.isNaN(stillTone) || Math.abs(targetTone-stillTone)>.025)) {
      stillTone=targetTone;
      sky.draw(0,0,0,0,0,0,stillTone);
    }
    const chosen=selectedDestination();
    if (chosen>=0) current=chosen;
    if (active!==current) {
      nav.forEach((a,i)=>{ if (i===current) a.setAttribute("aria-current","location"); else a.removeAttribute("aria-current"); });
      const selected=nav[current];
      navBar.style.setProperty("--mark-x",selected.offsetLeft+"px");
      navBar.style.setProperty("--mark-width",selected.offsetWidth+"px");
      navBar.setAttribute("data-mark","");
      active=current;
    }
    header.toggleAttribute("data-scrolled",offset>16);
  }
  function trackScroll() { if (!geometryPending) geometryPending=requestAnimationFrame(readPage); }
  window.addEventListener("scroll",trackScroll,{passive:true});

  function schedule() {
    if (sky && !document.hidden && !reduced.matches && !frame) frame=requestAnimationFrame(animate);
  }
  function animate(now) {
    frame=0;
    if (document.hidden || reduced.matches) return;
    // Keep the glass backdrop on the same frame while the captured car moves above it.
    if (car.hasAttribute("data-held")) { last=now; schedule(); return; }
    const elapsed=last?(now-last)/1000:1/30;
    if (elapsed>=.0315) {
      const dt=Math.min(elapsed,.10);
      time+=dt; last=now;
      travel+=(progress-travel)*(1-Math.exp(-dt*4.5));
      const distance=scene.fraction-introTravel;
      introTravel+=distance*(1-Math.exp(-dt*4.6));
      const follow=1-Math.exp(-dt*3.1);
      pointerX+=(targetX-pointerX)*follow;
      pointerY+=(targetY-pointerY)*follow;
      const highlight=Math.round(36+pointerX*22+introTravel*16);
      if (highlight!==glint) {
        glint=highlight;
        header.style.setProperty("--glint-x",glint+"%");
        lens.style.setProperty("--glint-x",glint+"%");
      }
      // An immediate fraction gives the light a short impulse. The rest of
      // its deformation settles behind the portrait, even after the wheel stops.
      const lightFold=.17*scene.fraction+.83*introTravel;
      tone+=(targetTone-tone)*(1-Math.exp(-dt*5));
      sky.draw(time,travel,pointerX,pointerY,lightFold,clamp(distance*3,-1,1),tone);
    }
    schedule();
  }
  function resetClock() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; last=0;
    if (document.hidden || !sky) return;
    tone=targetTone;
    if (reduced.matches) { stillTone=tone; sky.draw(0,0,0,0,0,0,tone); return; }
    travel=progress; introTravel=scene.fraction;
    sky.draw(time,travel,pointerX,pointerY,introTravel,0,tone);
    schedule();
  }
  function resize() {
    layoutPending=0;
    scene.measure(); active=-1; readPage();
    if (!sky) return;
    sky.resize(Math.max(1,canvas.clientWidth),Math.max(1,canvas.clientHeight));
    resetClock();
  }
  function queueLayout() { if (!layoutPending) layoutPending=requestAnimationFrame(resize); }
  window.addEventListener("pointermove",e=>{
    if (car.hasAttribute("data-held")) return;
    if (e.pointerType!=="mouse") { center(); return; }
    if (!fine.matches || reduced.matches) return;
    targetX=clamp(2*e.clientX/window.innerWidth-1,-1,1);
    targetY=clamp(2*e.clientY/window.innerHeight-1,-1,1);
    scene.point(targetX);
  },{passive:true});
  function center() { targetX=targetY=0; scene.point(0); }
  document.documentElement.addEventListener("pointerleave",center);
  window.addEventListener("blur",center);
  fine.addEventListener("change",center);
  reduced.addEventListener("change",queueLayout);
  document.addEventListener("visibilitychange",()=>{
    scene.update(window.scrollY,window.innerHeight,true);
    resetClock();
  });
  window.addEventListener("resize",queueLayout);
  window.addEventListener("pageshow",queueLayout);
  resize();
  if ("ResizeObserver" in window) {
    const observer=new ResizeObserver(queueLayout);
    [document.querySelector(".introduction"),...sections.slice(1)].forEach(el=>observer.observe(el));
  }
  document.fonts?.ready.then(queueLayout);
})();
