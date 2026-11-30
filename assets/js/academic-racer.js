(() => {
  "use strict";
  const dialog = document.querySelector("#race-dialog");
  const canvas = document.querySelector("#race-track");
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof dialog.showModal !== "function") return;
  const launch = document.querySelector("#race-launch");
  const overlay = dialog.querySelector(".race-overlay");
  const title = document.querySelector("#race-message");
  const detail = document.querySelector("#race-detail");
  const action = document.querySelector("#race-start");
  const pauseButton = dialog.querySelector(".game-pause");
  const gateLabel = document.querySelector("#race-gates");
  const clock = document.querySelector("#race-time");
  const bestLabel = document.querySelector("#race-best");
  const announcer = document.querySelector("#race-announcer");
  const car = new Image();
  const {width, height} = canvas;
  const carY = 177;
  const halfRoad = 106;
  const halfGate = 32;
  const offsets = [-24, 29, -34, 39, -25, 17, 41, -35, 21, -26];
  const gates = offsets.map((offset, index) => ({at: 104 + 135 * index, offset}));
  const finishAt = gates[gates.length - 1].at + 130;
  const recordKey = "pei-liu:slalom31:v1";
  let mode = "ready";
  let distance = 0;
  let seconds = 0;
  let gateIndex = 0;
  let clean = 0;
  let penalty = 0;
  let flash = 0;
  let position = roadCenter(0);
  let target = position;
  let frame = 0;
  let lastFrame = null;
  let best = 0;
  const keys = new Set();

  function roadCenter(station) {
    return width / 2 + 24 * Math.sin(station / 165) + 13 * Math.sin(station / 82 + .4);
  }
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function cone(x, y) {
    rect(x - 5, y - 1, 11, 4, "#182223");
    rect(x - 4, y - 2, 9, 3, "#cd6027");
    rect(x - 3, y - 5, 7, 4, "#f39643");
    rect(x - 2, y - 6, 5, 2, "#f5dfb7");
    rect(x - 1, y - 9, 3, 3, "#fa923c");
  }
  function paintRoad() {
    // Drawing in course coordinates keeps the bends and cones on the same road.
    rect(0, 0, width, height, "#263d37");
    for (let y = 0; y < height; y += 3) {
      const world = distance + carY - y;
      const mid = Math.round(roadCenter(world));
      const stripe = (Math.floor(world / 15) & 1) === 0;
      const shoulder = stripe ? "#bb704c" : "#c2c4af";
      const left = mid - halfRoad;
      const right = mid + halfRoad;
      rect(left - 11, y, 2 * halfRoad + 22, 3, "#3a5044");
      rect(left - 4, y, 2 * halfRoad + 8, 3, shoulder);
      rect(left, y, 2 * halfRoad, 3, "#39434a");
      rect(left + 4, y, 2 * halfRoad - 8, 3, "#343e45");
      rect(left + 10, y, 1, 3, "#718087");
      rect(right - 11, y, 1, 3, "#718087");
      if (Math.floor(world / 12) % 4 === 0) rect(mid - 1, y, 2, 3, "#647174");
    }
    // Sparse, fixed markings give a sense of speed without flashing the screen.
    const first = Math.floor((distance + carY - height - 12) / 23);
    const last = Math.ceil((distance + carY + 12) / 23);
    for (let n = first; n <= last; n++) {
      const station = n * 23;
      const y = carY + distance - station;
      const mid = roadCenter(station);
      const grain = ((n * 31 % 139) + 139) % 139;
      rect(mid - 73 + grain, y, 3, 1, "#49545a");
      rect(mid - 14 - grain / 3, y + 9, 2, 1, "#4a535a");
      for (const side of [-1, 1]) {
        const grass = mid + side * (121 + grain % 42);
        rect(grass, y, 5, 2, "#49634c");
        rect(grass + 1, y - 2, 2, 2, "#526e52");
      }
    }
    const bank = Math.floor((distance + carY - height - 30) / 118);
    for (let n = bank; n <= bank + 3; n++) {
      const station = n * 118;
      const y = carY + distance - station;
      const side = (n & 1) ? -1 : 1;
      const x = roadCenter(station) + side * 143;
      // Small banks of tires on the outside of the course.
      for (let row = 0; row < 3; row++) {
        const by = y + row * 6;
        rect(x, by, 11, 5, "#19282b");
        rect(x + 1, by, 8, 2, row === 1 ? "#ac805e" : "#818c84");
        rect(x + 3, by + 2, 4, 2, "#273438");
      }
    }
    for (const line of [0, finishAt]) {
      const y = Math.round(carY + distance - line);
      if (y < -10 || y > height + 5) continue;
      const left = Math.round(roadCenter(line) - 96);
      for (let n = 0; n < 32; n++) {
        rect(left + n * 6, y - 6, 6, 3, n % 2 ? "#d8ddd5" : "#253035");
        rect(left + n * 6, y - 3, 6, 3, n % 2 ? "#253035" : "#d8ddd5");
      }
    }
  }
  function draw() {
    ctx.imageSmoothingEnabled = false;
    paintRoad();
    for (const gate of gates) {
      const y = carY + distance - gate.at;
      if (y < -12 || y > height + 12) continue;
      const x = roadCenter(gate.at) + gate.offset;
      for (let dx = -halfGate + 6; dx < halfGate - 3; dx += 8) rect(x + dx, y, 4, 1, "#92978a");
      cone(x - halfGate, y);
      cone(x + halfGate, y);
    }
    if (car.complete && car.naturalWidth) {
      ctx.save();
      ctx.translate(Math.round(position), carY);
      ctx.rotate(Math.max(-.16, Math.min(.16, (target - position) * .004)));
      rect(-11, -10, 25, 30, "#253037");
      ctx.drawImage(car, -15, -23, 30, 46);
      ctx.restore();
    }
    if (flash > 0) {
      rect(width - 53, 8, 44, 17, "#342820");
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = "#ffd3a8";
      ctx.fillText("+2.0 s", width - 49, 20);
    }
  }
  function updateHud() {
    clock.textContent = (seconds + penalty).toFixed(1) + " s";
    gateLabel.textContent = clean + " / " + gates.length;
  }
  function setMode(next) {
    mode = next;
    const running = next === "running";
    canvas.toggleAttribute("data-running", running);
    overlay.hidden = running;
    pauseButton.hidden = !running;
    if (running) {
      canvas.focus({preventScroll: true});
    } else {
      cancelAnimationFrame(frame);
      lastFrame = null;
      keys.clear();
      if (next === "paused") {
        title.textContent = "Run paused";
        detail.textContent = "Your No. 31 is ready to continue.";
        action.textContent = "Resume run";
      } else if (next === "finished") {
        title.textContent = "Across the line.";
        detail.textContent = clean + " of " + gates.length + " clean gates in " + (seconds + penalty).toFixed(1) + " s, including " + penalty + " s in penalties.";
        action.textContent = "Race again";
        announcer.textContent = detail.textContent;
      }
      if (dialog.open && next !== "ready") action.focus({preventScroll: true});
    }
  }
  function finish() {
    const time = seconds + penalty;
    if (!best || time < best) {
      best = time;
      try { localStorage.setItem(recordKey, String(best)); } catch {}
      bestLabel.textContent = "Best " + best.toFixed(1) + " s";
    }
    setMode("finished");
  }
  function tick(timestamp) {
    if (mode !== "running" || !dialog.open) return;
    const elapsed = lastFrame === null ? 0 : Math.max(0, (timestamp - lastFrame) / 1000);
    lastFrame = timestamp;
    const dt = Math.min(elapsed, .085);
    seconds += elapsed;
    const turn = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    if (turn) target = Math.min(width - 16, Math.max(16, target + turn * 205 * dt));
    position += (target - position) * (1 - Math.exp(-12 * dt));
    const offRoad = Math.abs(position - roadCenter(distance)) > halfRoad - 8;
    distance += (offRoad ? 54 : 96) * dt;
    flash = Math.max(0, flash - dt);
    while (gateIndex < gates.length && distance >= gates[gateIndex].at) {
      const gate = gates[gateIndex++];
      if (Math.abs(position - roadCenter(gate.at) - gate.offset) <= halfGate - 10) clean++;
      else { penalty += 2; flash = .85; }
    }
    updateHud();
    draw();
    if (distance >= finishAt) finish();
    else frame = requestAnimationFrame(tick);
  }
  function start() {
    if (mode !== "paused") {
      distance = seconds = penalty = flash = gateIndex = clean = 0;
      position = target = roadCenter(0);
      announcer.textContent = "";
      updateHud();
    }
    lastFrame = null;
    keys.clear();
    setMode("running");
    frame = requestAnimationFrame(tick);
  }
  function steer(event) {
    if (mode !== "running") return;
    const box = canvas.getBoundingClientRect();
    target = Math.max(16, Math.min(width - 16, (event.clientX - box.left) * width / box.width));
  }
  try {
    const saved = Number(localStorage.getItem(recordKey));
    if (Number.isFinite(saved) && saved > 0) { best = saved; bestLabel.textContent = "Best " + best.toFixed(1) + " s"; }
  } catch {}
  car.addEventListener("load", () => { if (dialog.open) draw(); });
  car.src = canvas.dataset.car;
  launch.hidden = false;
  launch.addEventListener("click", () => { dialog.showModal(); draw(); });
  dialog.querySelector(".game-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (mode === "running") setMode("paused");
    launch.focus({preventScroll: true});
  });
  action.addEventListener("click", start);
  pauseButton.addEventListener("click", () => setMode("paused"));
  canvas.addEventListener("pointerdown", event => {
    if (mode !== "running") return;
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({preventScroll: true});
    steer(event);
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerType === "mouse" || canvas.hasPointerCapture(event.pointerId)) steer(event);
  });
  dialog.addEventListener("keydown", event => {
    if (mode !== "running") return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      keys.add(event.key);
    } else if (event.code === "Space" && event.target === canvas) {
      event.preventDefault();
      setMode("paused");
    }
  });
  dialog.addEventListener("keyup", event => keys.delete(event.key));
  window.addEventListener("blur", () => { if (mode === "running") setMode("paused"); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && mode === "running") setMode("paused");
  });
})();
