import {createAurora} from "./aurora-silk.js?v=7";
import {createProfileScene} from "./profile-motion.js?v=10";
import {createPageCar} from "./no31.js?v=2";
import {connectSectionTravel} from "./section-travel.js?v=2";

(() => {
  const header=document.querySelector(".header");
  const navBar=header.querySelector("nav");
  const lens=document.querySelector(".portrait-lens");
  const nav=Array.from(header.querySelectorAll("nav a"));
  const sections=nav.map(a=>document.getElementById(a.hash.slice(1)));
  const canvas=document.querySelector(".aurora");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const fine=matchMedia("(any-hover: hover) and (any-pointer: fine)");
  const sky=createAurora(canvas,canvas.getContext("2d",{alpha:false}));
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const scene=createProfileScene(reduced,createPageCar(reduced));
  let progress=0, active=-1, geometryPending=0, layoutPending=0;
  let targetX=0,targetY=0, pointerX=0,pointerY=0, travel=0;
  let introTravel=0, glint=-1;
  let frame=0, last=0, time=0;
  const selectedDestination=connectSectionTravel(header,nav,sections,reduced,trackScroll);
  function readPage() {
    geometryPending=0;
    const height=Math.max(1,window.innerHeight);
    const full=document.documentElement.scrollHeight;
    const offset=Math.max(0,window.scrollY);
    scene.update(offset,height);
    progress=clamp(offset/Math.max(1,full-height),0,1);
    const threshold=header.offsetHeight+.2*height;
    let current=0;
    sections.forEach((s,i)=>{ if (s.getBoundingClientRect().top<=threshold) current=i; });
    if (offset+height>=full-2) current=sections.length-1;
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
      sky.draw(time,travel,pointerX,pointerY,lightFold,clamp(distance*3,-1,1));
    }
    schedule();
  }
  function resetClock() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; last=0;
    if (document.hidden || !sky) return;
    if (reduced.matches) { sky.draw(0,0,0,0); return; }
    travel=progress; introTravel=scene.fraction;
    sky.draw(time,travel,pointerX,pointerY,introTravel);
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
