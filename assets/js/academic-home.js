(() => {
  "use strict";
  const root = document.documentElement;
  const mast = document.querySelector(".mast");
  const hero = document.querySelector(".hero");
  const nav = document.querySelector("#section-nav");
  const menu = document.querySelector("#menu-toggle");
  const theme = document.querySelector(".theme-toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lightPreference = matchMedia("(prefers-color-scheme: dark)");
  const mobile = matchMedia("(max-width: 650px)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const links = Array.from(nav.querySelectorAll("a"));
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  const reveal = document.querySelectorAll("[data-reveal], .record-list li");
  const clamp = value => Math.min(1, Math.max(0, value));
  let frame = 0;
  let pointerX = 0;
  let pointerY = 0;

  function paint() {
    frame = 0;
    const height = window.innerHeight;
    const top = Math.max(0, window.scrollY);
    const headerHeight = mast.offsetHeight;
    const heroBounds = hero.getBoundingClientRect();
    mast.dataset.hero = String(heroBounds.bottom > headerHeight);
    mast.style.setProperty("--read", clamp(top / Math.max(1, root.scrollHeight - height)).toFixed(4));

    let active = -1;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= headerHeight + height * .16) active = index;
    });
    if (top + height >= root.scrollHeight - 2) active = sections.length - 1;
    links.forEach((link, index) => {
      if (index === active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });

    if (reduced.matches) return;
    const heroProgress = clamp(-heroBounds.top / heroBounds.height);
    hero.style.setProperty("--hero-p", heroProgress.toFixed(4));
    hero.style.setProperty("--glint", (9 + 91 * heroProgress + 5 * pointerX).toFixed(2) + "%");
    hero.style.setProperty("--pointer-x", pointerX.toFixed(3));
    hero.style.setProperty("--pointer-y", pointerY.toFixed(3));
    reveal.forEach(element => {
      const bounds = element.getBoundingClientRect();
      const value = clamp((height - bounds.top) / Math.max(1, Math.min(bounds.height * .7, height * .38)));
      element.style.setProperty("--reveal", (value * value * (3 - 2 * value)).toFixed(4));
    });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(paint); }
  function closeMenu() {
    nav.removeAttribute("data-open");
    menu.setAttribute("aria-expanded", "false");
  }
  menu.hidden = false;
  root.classList.add("nav-ready");
  menu.addEventListener("click", () => {
    const open = nav.toggleAttribute("data-open");
    menu.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link) return;
    closeMenu();
    if (mobile.matches) {
      const section = document.getElementById(link.hash.slice(1));
      section.setAttribute("tabindex", "-1");
      section.focus({preventScroll: true});
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && nav.hasAttribute("data-open")) {
      closeMenu();
      menu.focus();
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!mast.contains(event.target) && nav.hasAttribute("data-open")) closeMenu();
  });
  mobile.addEventListener("change", closeMenu);

  function setTheme(value) {
    root.dataset.theme = value;
    theme.setAttribute("aria-pressed", String(value === "dark"));
  }
  theme.hidden = false;
  setTheme(root.dataset.theme);
  theme.addEventListener("click", () => {
    const value = root.dataset.theme === "dark" ? "light" : "dark";
    setTheme(value);
    try { localStorage.setItem("theme", value); } catch {}
  });
  lightPreference.addEventListener("change", event => {
    let value;
    try { value = localStorage.getItem("theme"); } catch {}
    if (!["dark", "light"].includes(value)) setTheme(event.matches ? "dark" : "light");
  });

  hero.addEventListener("pointermove", event => {
    if (reduced.matches || !finePointer.matches) return;
    const bounds = hero.getBoundingClientRect();
    pointerX = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    pointerY = 2 * (event.clientY - bounds.top) / bounds.height - 1;
    schedule();
  });
  hero.addEventListener("pointerleave", () => { pointerX = pointerY = 0; schedule(); });
  window.addEventListener("scroll", schedule, {passive: true});
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
  reduced.addEventListener("change", schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.querySelector("main"));
  paint();
})();
