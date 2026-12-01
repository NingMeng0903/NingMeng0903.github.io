import {createCarRenderer} from "./no31-model.js";
import {createDriveBy} from "./no31-pass.js?v=1";

export function createPageCar(reduced) {
  const car=document.getElementById("pet-car");
  const render=createCarRenderer(car.querySelector("canvas"));
  if (!render || !window.PointerEvent) return () => {};
  const clamp = (n, low, high) => Math.max(low, Math.min(high,n));
  const parkingAngle = .34;
  const arrows = new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"]);
  const keys = new Set();
  let view;
  let x=0, y=0, half=0, left=0, right=0, top=0, bottom=0;
  let angle=parkingAngle, goal=parkingAngle, parked=true;
  let paintedAngle=NaN;
  let pointer=null, grabX=0, grabY=0, sampleX=0, sampleY=0;
  let hoverBlocked=false, frame=0, previous=0;

  function position(scale=1) {
    car.style.transform = "translate3d("+(x-half).toFixed(2)+"px,"+(y-half).toFixed(2)+"px,0) scale("+scale.toFixed(4)+")";
  }
  function draw(heading) {
    if (heading!==paintedAngle) { render(heading); paintedAngle=heading; }
  }
  function moveTo(nextX,nextY) {
    nextX=clamp(nextX,left,right);
    nextY=clamp(nextY,top,bottom);
    if (x===nextX && y===nextY) return;
    x=nextX; y=nextY; parked=false;
    position();
    const dx=x-sampleX, dy=y-sampleY;
    if (Math.hypot(dx,dy)>=1.8) {
      goal=Math.atan2(dy,dx);
      sampleX=x; sampleY=y;
    }
    car.setAttribute("data-moving","");
    schedule();
  }
  function schedule() {
    if (!frame) frame=requestAnimationFrame(tick);
  }
  function tick(now) {
    frame=0;
    const dt=previous ? Math.min(.05,(now-previous)/1000) : 1/60;
    previous=now;
    const dx=Number(keys.has("ArrowRight"))-Number(keys.has("ArrowLeft"));
    const dy=Number(keys.has("ArrowDown"))-Number(keys.has("ArrowUp"));
    if (dx || dy) {
      const stride=dt*240/Math.hypot(dx,dy);
      moveTo(x+dx*stride,y+dy*stride);
    }
    // Interpolate only yaw. The car stays under the grab point, even during a fast release.
    const delta=Math.atan2(Math.sin(goal-angle),Math.cos(goal-angle));
    const step=reduced.matches || Math.abs(delta)<.003 ? delta :
      clamp(delta*(1-Math.exp(-dt*19)), -dt*11, dt*11);
    if (Math.abs(step)>.000001) { angle+=step; draw(angle); }
    if (Math.abs(delta-step)>.000001 || dx || dy) schedule();
    else if (!frame) {
      previous=0;
      car.removeAttribute("data-moving");
    }
  }
  function resize() {
    const v=window.visualViewport, style=getComputedStyle(car);
    half=(parseFloat(style.getPropertyValue("--side")) || 86)/2;
    const safe=side=>parseFloat(style.getPropertyValue("--safe-"+side))||0;
    const ox=v?.offsetLeft||0, oy=v?.offsetTop||0;
    const width=v?.width||document.documentElement.clientWidth, height=v?.height||window.innerHeight;
    left=ox+half+safe("left"); top=oy+half+safe("top");
    right=Math.max(left,ox+width-half-safe("right"));
    bottom=Math.max(top,oy+height-half-safe("bottom"));
    view={ox,oy,width,height,half,dockX:Math.max(left,right-14),dockY:bottom};
    if (car.hidden || car.disabled) return;
    x=parked ? view.dockX : clamp(x,left,right);
    y=parked ? bottom : clamp(y,top,bottom);
    sampleX=x; sampleY=y; position();
  }
  function hideHover() { car.removeAttribute("data-hover"); }
  function hovered(event) {
    if (event.pointerType==="mouse" && !event.buttons && pointer===null && !hoverBlocked && !keys.size)
      car.setAttribute("data-hover","");
  }
  car.addEventListener("pointerenter", hovered);
  car.addEventListener("pointerleave", () => { hideHover(); if (pointer===null) hoverBlocked=false; });
  car.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button!==0 || pointer!==null) return;
    hideHover(); hoverBlocked=true; keys.clear();
    car.setAttribute("data-held",""); car.setAttribute("data-pointer","");
    pointer=event.pointerId; grabX=event.clientX-x; grabY=event.clientY-y;
    sampleX=x; sampleY=y;
    car.setPointerCapture(pointer);
    car.focus({preventScroll:true}); event.preventDefault();
  });
  car.addEventListener("pointermove", event => {
    if (pointer===event.pointerId) moveTo(event.clientX-grabX,event.clientY-grabY);
    else hovered(event);
  });
  function clearPointer() {
    const id=pointer;
    pointer=null;
    car.removeAttribute("data-held");
    if (id!==null && car.hasPointerCapture(id)) car.releasePointerCapture(id);
  }
  function end(event) {
    if (event.pointerId!==pointer) return;
    if (event.type==="pointerup") moveTo(event.clientX-grabX,event.clientY-grabY);
    clearPointer();
    // Pointer capture changes the target of leave events. Also handle a release beyond the viewport.
    const r=car.getBoundingClientRect();
    if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) hoverBlocked=false;
  }
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) car.addEventListener(type,end);
  function stop() {
    clearPointer(); keys.clear(); hideHover(); hoverBlocked=false;
    if (frame) cancelAnimationFrame(frame);
    frame=0; previous=0; goal=angle;
    car.removeAttribute("data-moving");
  }
  car.addEventListener("keydown",event=>{
    if (pointer!==null) return;
    car.removeAttribute("data-pointer");
    hideHover();
    if (event.key==="Home") {
      event.preventDefault(); stop(); parked=true;
      angle=goal=parkingAngle; draw(angle); resize(); return;
    }
    if (!arrows.has(event.key)) return;
    event.preventDefault(); keys.add(event.key);
    schedule();
  });
  car.addEventListener("keyup",event=>{
    if (!arrows.has(event.key)) return;
    event.preventDefault(); keys.delete(event.key);
  });
  car.addEventListener("blur",()=>{ stop(); car.removeAttribute("data-pointer"); });
  window.addEventListener("blur",stop);
  window.addEventListener("pagehide",stop);
  document.addEventListener("visibilitychange",()=>{ if (document.hidden) stop(); });
  window.addEventListener("resize",resize);
  window.visualViewport?.addEventListener("resize",resize);
  window.visualViewport?.addEventListener("scroll",resize);
  function setMode(mode) {
    if (mode!=="parked") {
      stop();
      if (document.activeElement===car) car.blur();
    }
    car.disabled=mode!=="parked";
    car.hidden=mode==="hidden";
    car.dataset.drive=mode;
    if (mode==="parked") { parked=true; sampleX=x; sampleY=y; }
  }
  function place(px,py,heading,scale=1,opacity=1) {
    x=px; y=py; angle=goal=heading;
    car.style.opacity=opacity===1 ? "" : opacity.toFixed(3);
    if (opacity>0) draw(heading);
    position(scale);
  }
  resize();
  return createDriveBy({
    reduced,parkingAngle,setMode,place,
    bounds:()=>view, pose:()=>({x,y,angle})
  });
}
