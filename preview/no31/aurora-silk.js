// The soft body of the light can be sampled coarsely. Its few hairline reflections
// are drawn at screen resolution, where they can taper instead of turning blocky.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const profiles = Float32Array.from({length: 1025}, (_, i) => Math.exp(-0.5 * (i / 256) ** 2));
function bell(distance, inverseWidth) {
  const i = Math.abs(distance) * inverseWidth | 0;
  return i < 1024 ? profiles[i] : 0;
}
function ease(value) {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

// A few glints travel along the rolled lip. Each has its own start, length,
// spread and tint. Fade their ends into the body of the fold.
const filaments = [
  {at: .16, span: .29, inset: .13, fan: .26, ink: "255,255,251", alpha: .74, width: 1.3},
  {at: .18, span: .21, inset: .24, fan: .38, ink: "255,255,255", alpha: .54, width: .8},
  {at: .16, span: .25, inset: .29, fan: .56, ink: "100,163,172", alpha: .19, width: .8},
  {at: .21, span: .19, inset: .45, fan: .53, ink: "253,255,252", alpha: .56, width: .8},
  {at: .73, span: .31, inset: .035, fan: -.17, ink: "255,253,245", alpha: .91, width: 1.5},
  {at: .75, span: .26, inset: .15, fan: -.12, ink: "250,255,255", alpha: .67, width: .8},
  {at: .77, span: .22, inset: .25, fan: -.19, ink: "135,132,177", alpha: .20, width: .85}
];

export function createAurora(canvas, context) {
  if (!context) return null;
  const buffer = document.createElement("canvas");
  const fieldContext = buffer.getContext("2d", {alpha: false});
  const softContext = fieldContext || context;
  let image, edges, thicknesses, aspect = 1, pixelScale = 1;

  function resize(width, height) {
    aspect = width / height;
    const fieldScale = Math.min(.48, 448 / width, 326 / height);
    const sw = Math.max(1, Math.round(width * fieldScale));
    const sh = Math.max(1, Math.round(height * fieldScale));
    if (!image || image.width !== sw || image.height !== sh) {
      buffer.width = sw;
      buffer.height = sh;
      image = softContext.createImageData(sw, sh);
      image.data.fill(255);
      edges = new Float32Array(sw);
      thicknesses = new Float32Array(sw);
    }
    const target = fieldContext ? Math.min(window.devicePixelRatio || 1, 1.25, 1792 / width, 1250 / height) : fieldScale;
    const cw = Math.max(1, Math.round(width * target));
    const ch = Math.max(1, Math.round(height * target));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    pixelScale = target;
  }

  function drawFilaments(t, sweep, pulse, px) {
    const w = canvas.width, h = canvas.height, samples = edges.length - 1;
    for (let j = 0; j < filaments.length; j++) {
      const strand = filaments[j];
      const left = j < 4;
      // Both the stroke and its gradient are in the same projected coordinates.
      const drift = (left ? .072 : .048) * Math.sin(.102 * t + (left ? -.3 : 1.8) + 2.9 * sweep);
      const middle = strand.at + drift + px * (left ? .012 : -.008);
      const start = middle - strand.span / 2, end = middle + strand.span / 2;
      const brightness = strand.alpha * (.74 + .26 * pulse);
      const gradient = context.createLinearGradient(start * w, 0, end * w, 0);
      gradient.addColorStop(0, `rgba(${strand.ink},0)`);
      gradient.addColorStop(left ? .42 : .60, `rgba(${strand.ink},${brightness})`);
      gradient.addColorStop(1, `rgba(${strand.ink},0)`);
      context.beginPath();
      for (let k = 0; k <= 36; k++) {
        const q = k / 36, x = start + (end - start) * q;
        const sample = clamp(x * samples, 0, samples), a = Math.floor(sample), b = Math.min(a + 1, samples);
        const mix = sample - a;
        const lip = edges[a] + (edges[b] - edges[a]) * mix;
        const width = thicknesses[a] + (thicknesses[b] - thicknesses[a]) * mix;
        const bow = Math.sin(Math.PI * q) * (.055 + .023 * Math.sin(j * 1.7 + t * .08));
        const depth = strand.inset + strand.fan * (left ? 1 - q : q) ** 2 + bow;
        const y = (lip - width * depth) * h;
        if (k === 0) context.moveTo(x * w, y);
        else context.lineTo(x * w, y);
      }
      context.strokeStyle = gradient;
      context.lineWidth = strand.width * pixelScale;
      context.stroke();
    }
  }

  function draw(time, scroll, mouseX, mouseY, fold = 0, speed = 0) {
    if (!image) return;
    const {width: w, height: h, data} = image;
    const span = clamp(.75 + aspect * .15, .8, 1.12);
    const sweep = ease((fold - .06) / .88);
    const t = time + 13.8 * sweep, rearT = time + 4.9 * sweep, farT = time + 2.8 * sweep;
    const pulse = Math.sin(Math.PI * sweep) ** 2;
    const traveling = -.18 + 1.46 * sweep;
    const leftLobe = .16 + .13 * Math.sin(.071 * t + .4);
    const rightLobe = .78 + .095 * Math.sin(.091 * t + 1.1);
    const weave = .11 * t + 1.3 * scroll;
    for (let x = 0; x < w; x++) {
      const u = .5 + ((x + .5) / w - .5) * span;
      const frontX = u + mouseX * .032, backX = u + mouseX * .012;
      const left = bell(frontX - leftLobe, 256 / .22);
      const right = bell(frontX - rightLobe, 256 / .145);
      const pinch = bell(frontX - (.57 + .10 * Math.sin(weave)), 256 / .115);
      const lift = pulse * bell(frontX - traveling, 256 / .19);
      const split = .5 + .5 * Math.sin(5.6 * frontX - .087 * t + .28);
      const wide = .040 + .134 * left + .058 * right + .030 * split;
      const edge = .76 - .38 * frontX - .082 * scroll
        + .095 * Math.sin(5.0 * frontX + .166 * t + 1.8 * scroll + .12)
        + .045 * Math.sin(9.2 * frontX - .103 * t - 1.1 * scroll + .48)
        + mouseY * .022 - lift * (.10 + .028 * speed);
      edges[x] = edge;
      thicknesses[x] = wide;

      const rear = .68 - .30 * backX - .052 * scroll
        + .125 * Math.sin(5.4 * backX - .113 * rearT + 1.25 * scroll + 2.15)
        + .055 * Math.sin(8.1 * backX + .101 * rearT - .6 * scroll + .59)
        + mouseY * .009;
      const far = .50 - .12 * u + .133 * Math.sin(3.4 * u + .074 * farT + 1.16)
        + .041 * Math.sin(6.5 * u - .059 * farT + .5 * scroll) + mouseY * .004;
      const turn = .5 + .5 * Math.cos(4.5 * backX + .133 * rearT - .63);
      const rearTail = 256 / (.038 + .072 * turn);
      const rearFoot = 256 / (.018 + .016 * (1 - turn));
      const rearLip = 256 / (.006 + .007 * turn);
      const upper = 256 / wide, lower = 256 / (.018 + .024 * (1 - pinch) + .013 * split);
      const glintWidth = 256 / (.0065 + .008 * left + .004 * right);
      const shimmer = (.40 + .52 * right + .21 * lift) * (1 - .61 * pinch);
      const gleam = .20 + .39 * left + .30 * right + .21 * lift;
      const lit = .56 + .37 * left + .22 * right + .14 * lift;
      const innerOffset = wide * (.50 + .36 * split);
      const innerWidth = 256 / (.011 + .010 * split);
      const shadeWidth = 256 / (.020 + .016 * split);
      const rearPower = (.19 + .57 * bell(backX - (.30 + .12 * Math.sin(.13 * rearT)), 256 / .17)
        + .53 * bell(backX - (.71 + .09 * Math.cos(.10 * rearT)), 256 / .11)) * (1 - .15 * scroll);
      const crossing = bell(edge - rear, 256 / .060) * right;

      const violet = ease((frontX - .46) / .36 + .064 * Math.sin(.080 * t));
      const blue = bell(frontX - (.56 + .055 * Math.sin(.08 * t)), 256 / .17);
      const inkR = 48 - 20 * violet + 5 * blue;
      const inkG = 11 + 28 * violet + 10 * blue;
      const inkB = 23 - 15 * violet - 10 * blue;
      const localRays = bell(frontX - leftLobe + .015, 256 / .082) + .71 * bell(frontX - rightLobe, 256 / .071);
      const striation = .046 * localRays * (Math.sin(93 * frontX + weave)
        + .57 * Math.sin(157 * frontX - .65 * weave));
      const rearR = 36 - 8 * violet, rearG = 17 + 6 * violet, rearB = 6 + 3 * violet;
      for (let y = 0, i = x * 4; y < h; y++, i += w * 4) {
        const v = (y + .5) / h;
        const a = v - edge, b = v - rear;
        const face = bell(a + wide * .22, a < -wide * .22 ? upper : lower);
        const lip = bell(a + wide * .12, glintWidth);
        const shade = bell(a + wide * .05, shadeWidth);
        const bloom = bell(a + wide * .28, 256 / .128);
        const inside = bell(a + innerOffset, innerWidth) * left;
        const body = (.67 + striation) * face + .24 * bloom + .25 * shade + .16 * inside;
        const foreground = Math.max(0, lit * body - lip * shimmer * .67);
        // Overlapping sheets mask one another a little. The rear face falls off
        // into a longer, softer tail; the small specular lip is on the front only.
        const distantFace = bell(b + .014, b < -.014 ? rearTail : rearFoot);
        const behind = Math.max(0, distantFace - .47 * bell(b + .004, rearLip)) * rearPower * (1 - .51 * face);
        const ambient = bell(v - far, 256 / .18) * (.18 + .08 * turn) * (1 - .25 * face);
        const pearl = lip * gleam * (1 + .70 * crossing);
        // A stable sub-LSB offset breaks broad bands on 8-bit output without temporal grain.
        const dither = (((x & 1) * 2 + (y & 1)) ^ ((x >> 1 ^ y >> 1) & 1)) * .22 - .33;
        data[i]     = 255 - inkR * foreground - rearR * behind - 24 * ambient + 3.1 * pearl + dither;
        data[i + 1] = 255 - inkG * foreground - rearG * behind - 12 * ambient + 1.9 * pearl + dither;
        data[i + 2] = 255 - inkB * foreground - rearB * behind - 11 * ambient - (1.3 + 2.5 * crossing) * pearl + dither;
      }
    }
    softContext.putImageData(image, 0, 0);
    if (fieldContext) context.drawImage(buffer, 0, 0, canvas.width, canvas.height);
    drawFilaments(time, sweep, pulse, mouseX);
  }
  return {draw, resize};
}
