// Real anchors remain available for sharing, opening a new tab and browser history.
export function connectSectionTravel(header, links, sections, reduced, refresh) {
  let frame=0, selected=-1, landing=null;
  function cancel() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; selected=-1; landing=null;
    refresh();
  }
  function go(event,link,index) {
    if (event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    cancel();
    const section=sections[index], from=window.scrollY, keyboard=event.detail===0;
    const target=()=>{
      if (index===0) return 0;
      const page=document.documentElement;
      const clearance=header.offsetHeight+Math.max(16,Math.min(32,page.clientHeight*.032));
      return Math.max(0,Math.min(page.scrollHeight-page.clientHeight,section.getBoundingClientRect().top+window.scrollY-clearance));
    };
    const move=y=>window.scrollTo({top:y,behavior:"instant"});
    const finish=()=>{
      frame=0;
      landing=target(); move(landing);
      if (keyboard) section.querySelector("h1,h2").focus({preventScroll:true});
      refresh();
    };
    if (location.hash!==link.hash) history.pushState(null,"",link.hash);
    selected=index;
    const distance=Math.abs(target()-from);
    if (reduced.matches || distance<2) { finish(); return; }
    const duration=Math.min(680,Math.max(330,235+Math.sqrt(distance)*8.6));
    const started=performance.now();
    function advance(now) {
      const t=Math.min(1,(now-started)/duration);
      if (t>=1) { finish(); return; }
      // Quintic smoothing starts and stops at zero velocity while crossing sections quickly.
      const u=t*t*t*(10+t*(6*t-15));
      move(from+(target()-from)*u);
      frame=requestAnimationFrame(advance);
    }
    frame=requestAnimationFrame(advance);
    refresh();
  }
  links.forEach((a,i)=>a.addEventListener("click",e=>go(e,a,i)));
  const home=header.querySelector(".wordmark");
  home.addEventListener("click",e=>go(e,home,0));
  for (const type of ["wheel","touchstart","pointerdown","popstate","hashchange"]) {
    window.addEventListener(type,cancel,{passive:true});
  }
  window.addEventListener("keydown",e=>{
    if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(e.key)) cancel();
  });
  reduced.addEventListener("change",cancel);
  return ()=>{
    if (landing!==null && Math.abs(window.scrollY-landing)>2) { selected=-1; landing=null; }
    return selected;
  };
}
