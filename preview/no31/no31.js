import {createCarRenderer} from "./no31-model.js";

const car = document.getElementById("pet-car");
const render = createCarRenderer(car.querySelector("canvas"));
if (render && window.PointerEvent) attachCar();

function attachCar() {
  const clamp = (n, low, high) => Math.max(low, Math.min(high,n));
  const parkingAngle = Math.PI*.86;
  const arrows = new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"]);
  const keys = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let x=0, y=0, half=0, left=0, right=0, top=0, bottom=0;
  let angle=parkingAngle, goal=parkingAngle, parked=true;
  let pointer=null, grabX=0, grabY=0;
  let lastX=0, lastY=0, anchorX=0, anchorY=0;
  let hoverBlocked=false, frame=0, previous=0;

  function position() {
    car.style.transform = "translate3d("+(x-half).toFixed(2)+"px,"+(y-half).toFixed(2)+"px,0)";
  }
  function moveTo(nextX,nextY) {
    nextX=clamp(nextX,left,right);
    nextY=clamp(nextY,top,bottom);
    if (x===nextX && y===nextY) return;
    x=nextX; y=nextY; parked=false;
    position();
    car.toggleAttribute("data-moving",true);
    schedule();
  }
  function resetSteering() {
    lastX=anchorX=x; lastY=anchorY=y;
  }
  function steer(dt) {
    const dx=x-lastX, dy=y-lastY, step=Math.hypot(dx,dy);
    if (!step) return;
    lastX=x; lastY=y;
    // Fast strokes and arrow keys give a reliable direction in a single frame.
    if (keys.size || step>=Math.max(3,190*dt)) {
      goal=Math.atan2(dy,dx);
      anchorX=x; anchorY=y;
      return;
    }
    // At walking speed, measure a longer chord so rounding each pointer
    // coordinate to a pixel does not repeatedly steer the nose left and right.
    const sx=x-anchorX, sy=y-anchorY, span=Math.hypot(sx,sy);
    if (span<6) return;
    const difference=Math.atan2(sy,sx)-goal;
    const error=Math.atan2(Math.sin(difference),Math.cos(difference));
    if (Math.abs(error)>.052) goal+=error*(1-Math.exp(-step/5));
    const trim=Math.max(0,1-18/span);
    anchorX+=sx*trim; anchorY+=sy*trim;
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
    steer(dt);
    // Interpolate only yaw. The car stays under the grab point, even during a fast release.
    const delta=Math.atan2(Math.sin(goal-angle),Math.cos(goal-angle));
    const step=reduced.matches || Math.abs(delta)<.003 ? delta :
      clamp(delta*(1-Math.exp(-dt*19)), -dt*11, dt*11);
    if (Math.abs(step)>.000001) { angle+=step; render(angle); }
    if (Math.abs(delta-step)>.000001 || dx || dy) schedule();
    else if (!frame) {
      previous=0;
      if (pointer===null) car.removeAttribute("data-moving");
    }
  }
  function resize() {
    if (car.hidden) return;
    half=car.offsetWidth/2;
    const v=window.visualViewport, style=getComputedStyle(car);
    const safe=side=>parseFloat(style.getPropertyValue("--safe-"+side))||0;
    const ox=v?.offsetLeft||0, oy=v?.offsetTop||0;
    left=ox+half+safe("left"); top=oy+half+safe("top");
    right=Math.max(left,ox+(v?.width||document.documentElement.clientWidth)-half-safe("right"));
    bottom=Math.max(top,oy+(v?.height||window.innerHeight)-half-safe("bottom"));
    x=parked ? Math.max(left,right-14) : clamp(x,left,right);
    y=parked ? bottom : clamp(y,top,bottom);
    resetSteering(); position();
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
    resetSteering();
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
    if (!frame) car.removeAttribute("data-moving");
    // Pointer capture changes the target of leave events. Also handle a release beyond the viewport.
    const r=car.getBoundingClientRect();
    if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) hoverBlocked=false;
  }
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) car.addEventListener(type,end);
  function stop() {
    clearPointer(); keys.clear(); hideHover(); hoverBlocked=false;
    if (frame) cancelAnimationFrame(frame);
    frame=0; previous=0; goal=angle; resetSteering();
    car.removeAttribute("data-moving");
  }
  car.addEventListener("keydown",event=>{
    if (pointer!==null) return;
    car.removeAttribute("data-pointer");
    hideHover();
    if (event.key==="Home") {
      event.preventDefault(); stop(); parked=true;
      angle=goal=parkingAngle; render(angle); resize(); return;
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
  function updateAvailability() {
    const show=document.documentElement.hasAttribute("data-profile-reading");
    const visible=!car.hidden;
    if (show===visible) return;
    if (!show) { stop(); if (document.activeElement===car) car.blur(); }
    car.hidden=!show;
    if (show) { render(angle); resize(); }
  }
  document.addEventListener("profileviewchange",updateAvailability);
  updateAvailability();
}
