(() => {
  "use strict";
  const car = document.getElementById("pet-car");
  if (!car || !window.PointerEvent) return;
  const keys = new Set();
  const arrows = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  // The sprite order follows the screen compass, starting east.
  const step = 1 / Math.SQRT2;
  const directions = [[1,0],[step,step],[0,1],[-step,step],[-1,0],[-step,-step],[0,-1],[step,-step]];
  let x = 0, y = 0, face = 4, half = 0, parked = true;
  let left = 0, right = 0, top = 0, bottom = 0;
  let pointerId = null, targetX = 0, targetY = 0, grabX = 0, grabY = 0;
  let frame = 0, last = null;

  function paint() {
    car.style.transform = "translate3d(" + (x-half).toFixed(2) + "px," + (y-half).toFixed(2) + "px,0)";
    car.style.setProperty("--face", (face / 7 * 100) + "%");
  }
  function resize() {
    half = car.offsetWidth / 2;
    const view = window.visualViewport;
    const originX = view?.offsetLeft || 0;
    const originY = view?.offsetTop || 0;
    const margin = getComputedStyle(car);
    const safe = side => parseFloat(margin.getPropertyValue("--safe-" + side)) || 0;
    left = originX + half + safe("left");
    right = Math.max(left, originX + (view?.width || document.documentElement.clientWidth) - half - safe("right"));
    top = originY + half + safe("top");
    bottom = Math.max(top, originY + (view?.height || window.innerHeight) - half - safe("bottom"));
    if (parked) {
      x = Math.max(left, right - 14);
      y = bottom;
    } else {
      x = clamp(x, left, right);
      y = clamp(y, top, bottom);
    }
    targetX = clamp(targetX, left, right);
    targetY = clamp(targetY, top, bottom);
    paint();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function idle() {
    car.removeAttribute("data-driving");
    last = null;
  }
  function tick(timestamp) {
    frame = 0;
    const dt = Math.min(.045, last === null ? 1/60 : Math.max(0, (timestamp-last)/1000));
    last = timestamp;
    const dragging = pointerId !== null;
    const dx = dragging ? targetX-x : Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    const dy = dragging ? targetY-y : Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
    const distance = Math.hypot(dx,dy);
    if (distance < (dragging ? .85 : .1)) { idle(); return; }
    face = (Math.round(Math.atan2(dy,dx) / (Math.PI/4)) + 8) % 8;
    const [vx,vy] = directions[face];
    const speed = dragging ? Math.min(680,110 + 6*distance) : 245;
    const advance = dragging ? Math.min(distance,speed*dt) : speed*dt;
    x = clamp(x + advance*vx, left, right);
    y = clamp(y + advance*vy, top, bottom);
    parked = false;
    car.setAttribute("data-driving","");
    paint();
    schedule();
  }
  function stop() {
    const heldPointer = pointerId;
    pointerId = null;
    keys.clear();
    if (heldPointer !== null && car.hasPointerCapture(heldPointer)) car.releasePointerCapture(heldPointer);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    idle();
  }
  function aim(event) {
    targetX = clamp(event.clientX-grabX, left, right);
    targetY = clamp(event.clientY-grabY, top, bottom);
  }
  car.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || pointerId !== null) return;
    stop();
    pointerId = event.pointerId;
    grabX = event.clientX-x;
    grabY = event.clientY-y;
    targetX = x; targetY = y;
    car.setPointerCapture(pointerId);
    car.focus({preventScroll:true});
    event.preventDefault();
  });
  car.addEventListener("pointermove", event => {
    if (pointerId !== event.pointerId) return;
    aim(event);
    schedule();
  });
  function release(event) {
    if (pointerId !== event.pointerId) return;
    // Browsers can coalesce a quick drag into one event before the first frame.
    // Finish at the release point, carrying the last visible heading into the parked pose.
    if (event.type === "pointerup") {
      aim(event);
      const dx = targetX-x, dy = targetY-y;
      if (Math.hypot(dx,dy) > .85) {
        face = (Math.round(Math.atan2(dy,dx)/(Math.PI/4)) + 8) % 8;
        x = targetX; y = targetY; parked = false;
        paint();
      }
    }
    stop();
  }
  ["pointerup","pointercancel","lostpointercapture"].forEach(type => car.addEventListener(type,release));
  car.addEventListener("keydown", event => {
    if (event.key === "Home") {
      event.preventDefault(); stop(); parked = true; face = 4; resize(); return;
    }
    if (!arrows.has(event.key) || pointerId !== null) return;
    event.preventDefault(); keys.add(event.key); schedule();
  });
  car.addEventListener("keyup", event => {
    if (!arrows.has(event.key)) return;
    event.preventDefault(); keys.delete(event.key);
    if (!keys.size && pointerId === null) stop();
  });
  car.addEventListener("blur", stop);
  window.addEventListener("blur", stop);
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("resize", resize);
  window.visualViewport?.addEventListener("resize", resize);
  window.visualViewport?.addEventListener("scroll", resize);
  car.hidden = false;
  resize();
})();
