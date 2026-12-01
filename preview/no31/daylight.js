import {createProfileScene} from "./profile-motion.js?v=3";

(() => {
  const header=document.querySelector(".header");
  const navBar=header.querySelector("nav");
  const lens=document.querySelector(".portrait-lens");
  const nav=Array.from(header.querySelectorAll("nav a"));
  const sections=nav.map(a=>document.getElementById(a.hash.slice(1)));
  const canvas=document.querySelector(".aurora");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const fine=matchMedia("(any-hover: hover) and (any-pointer: fine)");
  const context=canvas.getContext("2d",{alpha:false});
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const scene=createProfileScene(reduced);
  let progress=0, active=-1, geometryPending=0, layoutPending=0;
  let targetX=0,targetY=0, pointerX=0,pointerY=0, travel=0;
  let introTravel=0, glint=-1;
  let frame=0, last=0, time=0, image, aspect=1;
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

  // Samples of a Gaussian profile. The only trigonometry is per column, never per pixel.
  const gaussian=new Float32Array(1025);
  for (let i=0;i<gaussian.length;i++) gaussian[i]=Math.exp(-.5*(i/256)**2);
  const glow=(distance,inverseWidth)=>{
    const i=(Math.abs(distance)*inverseWidth)|0;
    return i>=1024?0:gaussian[i];
  };
  function draw(t,s,px,py,fold=0,speed=0) {
    const w=image.width, h=image.height, data=image.data;
    const invH=1/h, span=clamp(.72+aspect*.16,.77,1.12);
    // Scroll traverses a short section of each wave at different speeds. Going back
    // retraces those phases. Ambient time continues independently while reading.
    const q=clamp((fold-.09)/.82,0,1), sweep=q*q*(3-2*q);
    const nearTime=t+14.2*sweep, farTime=t+4.2*sweep, silkTime=t+9.6*sweep;
    const crest=Math.sin(Math.PI*sweep)**2;
    const front=-.20+1.40*sweep;
    for (let x=0;x<w;x++) {
      const u=.5+((x+.5)/w-.5)*span;
      // Different optical depths change phase and curvature as the reader travels.
      const nearX=u+px*.025, farX=u+px*.008;
      const lift=crest*Math.exp(-((u-front)**2)/.078);
      const base=.63-.29*nearX-.095*s-lift*(.095+.031*speed);
      const near=base+(.126+.032*Math.sin(.19*nearTime+s*2.4))*Math.sin(5.25*nearX+.245*nearTime+2.8*s+.32)
                   +.052*Math.sin(8.4*nearX-.147*nearTime-1.7*s+.26)+py*.018;
      const far=.57-.16*farX-.031*s+.144*Math.sin(3.8*farX-.156*farTime+.8*s+.87)
                  +.052*Math.sin(6.7*farX+.125*farTime-1.2*s)+py*.006;
      const satin=.66-.36*u-.15*s+.114*Math.sin(4.55*u+.195*silkTime+2.15*s-.38)
                    +.064*Math.sin(7.1*u-.17*silkTime-1.4*s+.91)+py*.026+.035*lift;
      const foldWidth=(.065+.027*(.5+.5*Math.sin(6*nearX+.18*nearTime+3*s)))*(1-.19*lift);
      const opening=.5+.5*Math.sin(5.3*u-.19*nearTime+2.4*s);
      const lip=near-.029-.047*opening;
      const rimWidth=256/(.030+.011*opening), rimLight=.36+.17*opening;
      const wid=256/foldWidth;
      const tint=clamp((u-.28)*1.58+.08*Math.sin(.09*t),0,1);
      const opacity=.90-.12*s+.09*lift;
      const r=(41-22*tint)*opacity, g=(9+21*tint)*opacity, b=(21-17*tint)*opacity;
      const deepR=28-10*tint, deepG=7+14*tint, deepB=9-6*tint;
      const veil=.52+.15*Math.cos(4.2*u-.14*t-1.8*s);
      let i=x*4;
      for (let y=0;y<h;y++,i+=w*4) {
        const v=(y+.5)*invH;
        const mist=glow(v-far,256/.157)*veil;
        const broad=glow(v-near,256/.149)*.49;
        const ribbon=glow(v-near,wid)*.64;
        const pearl=glow(v-lip,rimWidth)*rimLight;
        const silk=glow(v-satin,256/.063)*.47;
        const light=broad+ribbon-pearl;
        data[i]=255-r*light-deepR*mist-(19+7*(1-tint))*silk;
        data[i+1]=255-g*light-deepG*mist-(11+13*tint)*silk;
        data[i+2]=255-b*light-deepB*mist-(8-5*tint)*silk;
      }
    }
    context.putImageData(image,0,0);
  }
  function schedule() {
    if (context && !document.hidden && !reduced.matches && !frame) frame=requestAnimationFrame(animate);
  }
  function animate(now) {
    frame=0;
    if (document.hidden || reduced.matches) return;
    const elapsed=last?(now-last)/1000:1/30;
    if (elapsed>=.0315) {
      const dt=Math.min(elapsed,.10);
      time+=dt; last=now;
      travel+=(progress-travel)*(1-Math.exp(-dt*6));
      const distance=scene.fraction-introTravel;
      introTravel+=distance*(1-Math.exp(-dt*13));
      const follow=1-Math.exp(-dt*3.1);
      pointerX+=(targetX-pointerX)*follow;
      pointerY+=(targetY-pointerY)*follow;
      const highlight=Math.round(36+pointerX*22+introTravel*16);
      if (highlight!==glint) {
        glint=highlight;
        header.style.setProperty("--glint-x",glint+"%");
        lens.style.setProperty("--glint-x",glint+"%");
      }
      draw(time,travel,pointerX,pointerY,introTravel,clamp(distance*3,-1,1));
    }
    schedule();
  }
  function resetClock() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; last=0;
    if (document.hidden || !context || !image) return;
    if (reduced.matches) { draw(0,0,0,0); return; }
    travel=progress; introTravel=scene.fraction;
    draw(time,travel,pointerX,pointerY,introTravel);
    schedule();
  }
  function resize() {
    layoutPending=0;
    scene.measure(); active=-1; readPage();
    if (!context) return;
    const width=Math.max(1,canvas.clientWidth), height=Math.max(1,canvas.clientHeight);
    aspect=width/height;
    const scale=Math.min(.43,392/width,320/height);
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    if (!image || image.width!==w || image.height!==h) {
      canvas.width=w; canvas.height=h;
      image=context.createImageData(w,h);
      image.data.fill(255);
    }
    resetClock();
  }
  function queueLayout() { if (!layoutPending) layoutPending=requestAnimationFrame(resize); }
  window.addEventListener("pointermove",e=>{
    if (e.pointerType!=="mouse" || !fine.matches || reduced.matches) return;
    targetX=clamp(2*e.clientX/window.innerWidth-1,-1,1);
    targetY=clamp(2*e.clientY/window.innerHeight-1,-1,1);
  },{passive:true});
  function center() { targetX=targetY=0; }
  document.documentElement.addEventListener("pointerleave",center);
  window.addEventListener("blur",center);
  fine.addEventListener("change",center);
  reduced.addEventListener("change",queueLayout);
  document.addEventListener("visibilitychange",resetClock);
  window.addEventListener("resize",queueLayout);
  window.addEventListener("pageshow",queueLayout);
  resize();
  if ("ResizeObserver" in window) {
    const observer=new ResizeObserver(queueLayout);
    [document.querySelector(".introduction"),...sections.slice(1)].forEach(el=>observer.observe(el));
  }
  document.fonts?.ready.then(queueLayout);
})();
