const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const smooth=n=>{ const t=clamp(n); return t*t*(3-2*t); };
const mix=(a,b,t)=>a+(b-a)*t;
function cubic(a,b,c,d,t) {
  const s=1-t;
  return s*s*s*a+3*s*s*t*b+3*s*t*t*c+t*t*t*d;
}

// The photograph, its contact shadow and the air behind it occupy different
// depths. Only the tiny, steerable canvas survives the hand-off at the curb.
export function createDriveBy({reduced,parkingAngle,bounds,pose,place,setMode}) {
  const layer=document.querySelector(".race-pass");
  const body=layer.querySelector(".race-body"), shadow=layer.querySelector(".race-shadow");
  const wake=layer.querySelector(".race-wake");
  const launchAt=.53, rearmAt=.17;
  let mode="", phase=null, reading=false, armed=false, peak=0;
  let frame=0, start=0, duration=0, launchPhase=0, t=0, plateWidth=0;
  let wantsPhoto=false, usePhoto=false, waitUntil=0, brakingAt=null, brakingFrom=0;
  let exit, restorePending=false;
  let landing=Boolean(location.hash && !["#about-me","#top"].includes(location.hash)) ||
    performance.getEntriesByType("navigation")[0]?.type==="back_forward";

  function warm() {
    if (reduced.matches || body.hasAttribute("src")) return;
    body.sizes="(max-width: 650px) 155vw, 115vw";
    body.srcset="no31-close-900.webp 900w, no31-close.webp 1774w";
    body.src="no31-close.webp";
    body.decode?.().catch(()=>{});
  }
  function state(next) {
    if (mode!==next) { mode=next; setMode(next); }
    layer.hidden=mode!=="arriving" || !usePhoto;
  }
  function dock() {
    const v=bounds();
    place(v.dockX,v.dockY,parkingAngle);
    state("parked");
  }
  function settle() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; brakingAt=null; peak=phase;
    if (reading) { if (mode!=="parked") dock(); }
    else state("hidden");
    armed=phase<=rearmAt;
  }
  function schedule() { if (!frame) frame=requestAnimationFrame(advance); }
  function startEntry(close) {
    const v=bounds();
    if (close) warm();
    wantsPhoto=close; usePhoto=false; brakingAt=null; peak=launchPhase=phase;
    start=0; t=0; armed=false; waitUntil=performance.now()+240;
    state("arriving");
    place(v.dockX,v.dockY,parkingAngle,1,0);
    schedule();
  }
  function transformed(el,x,y,deg,scale) {
    el.style.transform="translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0) rotate("+deg.toFixed(2)+"deg) scale("+scale.toFixed(5)+") translate(-50%,-50%)";
  }
  function approach() {
    const v=bounds(), w=v.width, h=v.height;
    const u=1-Math.pow(1-t,2.45);
    if (!usePhoto) {
      const r=v.half;
      place(cubic(v.dockX-3.2*r,v.dockX-2.35*r,v.dockX-.75*r,v.dockX,u),
        cubic(v.oy+h+1.2*r,v.dockY-.32*r,v.dockY-.27*r,v.dockY,u),mix(-.68,parkingAngle,smooth(u)));
      return;
    }
    const tall=w<h*.85;
    const near=Math.min(w*(tall?1.55:1.16),h*2.18,2350), far=v.half*1.54;
    if (near!==plateWidth) { plateWidth=near; layer.style.setProperty("--close-width",near+"px"); }
    const depth=smooth((t-.16)/.84), width=near*Math.pow(far/near,depth);
    // More scrolling during the pass advances the near camera first. The
    // wake responds less, and both offsets die out at the parking point.
    const parallax=(phase-launchPhase)*(1-depth)*Math.sin(Math.PI*t);
    const x=cubic(v.ox-near*.56-8,v.ox+w*.42,v.dockX-.23*w,v.dockX,u)+parallax*.045*w;
    const y=cubic(v.oy+h*(tall?.44:.48),v.oy+h*(tall?.55:.37),v.dockY-.082*w,v.dockY,u)-parallax*Math.min(100,h*.16);
    const roll=-4.5*(1-u)+2.2*Math.sin(Math.PI*u);
    const small=1-smooth((width/far-1.035)/.54);
    const scale=width/near;
    transformed(wake,x-width*.37-parallax*.055*w,y+width*.13+parallax*.06*h,5+roll*.25,scale*1.48);
    transformed(shadow,x-width*.055,y+width*.175+parallax*.026*h,7+roll*.50,scale*.84);
    transformed(body,x,y,roll,scale);
    wake.style.opacity=((1-small)*(1-depth)*.83).toFixed(3);
    shadow.style.opacity=((1-small)*.84).toFixed(3);
    body.style.opacity=(1-small).toFixed(3);
    if (small>0) place(x,y,parkingAngle+.09*(1-u),width/far,small);
  }
  function startExit() {
    const v=bounds(), p=pose();
    // Prefer an adjacent edge that the nose is already pointing toward,
    // including when the visitor has dragged the car away from its bay.
    const edges=[
      {nx:1,ny:0,gap:v.ox+v.width-p.x},{nx:-1,ny:0,gap:p.x-v.ox},
      {nx:0,ny:1,gap:v.oy+v.height-p.y},{nx:0,ny:-1,gap:p.y-v.oy}
    ];
    const cost=e=>e.gap-v.half*.8*(e.nx*Math.cos(p.angle)+e.ny*Math.sin(p.angle));
    const edge=edges.reduce((best,e)=>cost(e)<cost(best)?e:best);
    const distance=Math.max(0,edge.gap)+v.half*1.6+8;
    const turn=Math.atan2(edge.ny,edge.nx)-p.angle;
    exit={...p,...edge,distance,turn:Math.atan2(Math.sin(turn),Math.cos(turn))};
    duration=clamp(245+distance*.54,310,590); start=performance.now();
    state("leaving"); schedule();
  }
  function advance(now) {
    frame=0;
    if (document.hidden || reduced.matches) { settle(); return; }
    if (mode==="leaving") {
      const f=clamp((now-start)/duration), travel=f*f*(2-f)*exit.distance;
      const arc=Math.sin(Math.PI*f)*bounds().half*.18;
      place(exit.x+exit.nx*travel-exit.ny*arc,exit.y+exit.ny*travel+exit.nx*arc,
        exit.angle+exit.turn*smooth(f/.58));
      if (f<1) schedule();
      else {
        state("hidden");
        if (armed && phase>=launchAt) startEntry(true);
        else if (reading) startEntry(false);
      }
      return;
    }
    if (mode!=="arriving") return;
    if (!start) {
      const ready=body.complete && body.naturalWidth>0;
      if (wantsPhoto && !ready && now<waitUntil) { schedule(); return; }
      usePhoto=wantsPhoto && ready; layer.hidden=!usePhoto;
      duration=usePhoto ? (bounds().width<650 ? 1280 : 1450) : 330;
      start=now;
    }
    const clock=clamp((now-start)/duration);
    const lead=.12*Math.max(0,phase-launchPhase)*(1-clock);
    t=Math.max(t,clamp(clock+lead));
    if (brakingAt!==null) t=Math.max(t,mix(brakingFrom,1,clamp((now-brakingAt)/220)));
    approach();
    if (t<1) schedule();
    else {
      const leave=brakingAt!==null;
      brakingAt=null; dock();
      if (leave) startExit();
    }
  }

  // A restored tab or a direct link to a paper starts in its resting pose.
  // A deliberate fresh trip from the opening re-arms the close pass.
  const intentEvents=["wheel","touchstart","pointerdown","keydown","click"];
  function releaseLanding() {
    landing=false;
    for (const event of intentEvents) window.removeEventListener(event,releaseLanding);
  }
  if (landing) for (const event of intentEvents) window.addEventListener(event,releaseLanding,{passive:true});
  window.addEventListener("pageshow",e=>{if (e.persisted) restorePending=true;});
  reduced.addEventListener("change",()=>{ if (!landing && phase<=launchAt) warm(); settle(); });
  return function update(next,isReading,restore) {
    const old=phase;
    phase=next; reading=isReading;
    if (!landing && phase<=launchAt && !document.hidden) warm();
    if (old===null || restore || restorePending || reduced.matches || document.hidden || landing) {
      restorePending=false; settle();
      if (landing && reading) releaseLanding();
      return;
    }
    if (phase<=rearmAt) armed=true;
    if (mode==="hidden") {
      if (armed && phase>=launchAt && phase>old) startEntry(true);
      else if (reading) startEntry(false);
    } else if (mode==="arriving" || mode==="parked") {
      peak=Math.max(peak,phase);
      if (phase>=peak-.13 || phase>=old) return;
      if (mode==="parked") startExit();
      else if (brakingAt===null) {
        if (t<.055) { state("hidden"); return; }
        // An interrupted close pass continues away from the camera. It can
        // then leave as a miniature without ever growing back across the page.
        brakingAt=performance.now(); brakingFrom=t;
      }
    }
  };
}
