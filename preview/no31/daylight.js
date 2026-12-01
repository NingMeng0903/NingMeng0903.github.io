(() => {
  "use strict";
  const sky = document.querySelector(".sky");
  const header = document.querySelector(".header");
  const nav = Array.from(header.querySelectorAll("nav a"));
  const sections = nav.map(link => document.getElementById(link.hash.slice(1)));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  let pointerX = 0, pointerY = 0, frame = 0;
  function paint() {
    frame = 0;
    const height = Math.max(1, window.innerHeight);
    const offset = Math.max(0, window.scrollY);
    const top = header.getBoundingClientRect().height + .2 * height;
    let active = 0;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= top) active = i; });
    if (offset + height >= document.documentElement.scrollHeight - 2) active = sections.length - 1;
    nav.forEach((link, i) => {
      if (active === i) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
    header.toggleAttribute("data-scrolled", offset > 16);
    const reading = Math.min(1, offset / (height * .95));
    const x = reduced.matches ? 0 : pointerX * 12;
    const y = reduced.matches ? 0 : pointerY * 8 - reading * 24;
    sky.style.setProperty("--sky-x", x.toFixed(2) + "px");
    sky.style.setProperty("--sky-y", y.toFixed(2) + "px");
    sky.style.setProperty("--sky-ink", (.83 - .32 * reading).toFixed(3));
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(paint); }
  window.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || !fine.matches || reduced.matches) return;
    pointerX = Math.min(1,Math.max(-1,2 * event.clientX / innerWidth - 1));
    pointerY = Math.min(1,Math.max(-1,2 * event.clientY / innerHeight - 1));
    schedule();
  }, {passive:true});
  function center() { pointerX = 0; pointerY = 0; schedule(); }
  document.documentElement.addEventListener("pointerleave", center);
  window.addEventListener("blur", center);
  window.addEventListener("scroll", schedule, {passive:true});
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
  reduced.addEventListener("change", center);
  fine.addEventListener("change", center);
  if ("ResizeObserver" in window) new ResizeObserver(schedule).observe(document.querySelector("main"));
  paint();
})();
