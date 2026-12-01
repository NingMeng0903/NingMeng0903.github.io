// Sample the diffuse light at a modest resolution, then draw the small caustics
// from the same curves at screen resolution. All distances below are viewport fractions.
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const profiles = Float32Array.from({length: 1025}, (_, i) => Math.exp(-.5 * (i / 256) ** 2));
function bell(d, scale) {
  const i = Math.abs(d) * scale | 0;
  return i < 1024 ? profiles[i] : 0;
}
function ease(v) {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
}

// All randomness is sampled once, never inside the animation loop. Advection of
// smooth noise through independent channels changes shape, thickness and exposure.
function lightField(seed) {
  let state = seed >>> 0;
  function rand() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const range = (a, b) => a + (b - a) * rand();
  const lattice = Float32Array.from({length: 512}, () => range(-1, 1));
  function noise(t, channel) {
    const i = Math.floor(t), f = t - i;
    const k = f * f * f * (f * (f * 6 - 15) + 10);
    const a = lattice[(i + channel) & 511];
    return a + (lattice[(i + channel + 1) & 511] - a) * k;
  }
  function layers(x, t, key) {
    return .59 * noise(x + t, key) + .27 * noise(2.19 * x - .76 * t, key + 47)
         + .14 * noise(4.61 * x + 1.27 * t, key + 157);
  }

  const groups = [], branches = [];
  const roll = {
    front:range(-1.2,1.2), rear:range(-1.45,1.45), inclination:range(.29,.49),
    bend:range(.085,.153), color:range(-.08,.095), dominant:Math.floor(rand()*3)
  };
  const anchors = [range(.12,.27), range(.42,.63), range(.75,.91)];
  for (let j = 0; j < anchors.length; j++) {
    const group = {
      anchor: anchors[j], phase: range(0, 32), span: range(.12, .23),
      spread: range(.080, .157), strength: range(.79, 1.09), width: range(.055, .125),
      dominant:j===roll.dominant
    };
    groups.push(group);
    // Splits grow in either flow direction. Some reconverge. Others leave their
    // parent's optical surface and fade. The shorter channels inherit a fork of
    // an existing path, so their branches stay attached as the field rolls.
    const forward = j === 0 ? 1 : j === 2 ? -1 : rand() < .5 ? 1 : -1;
    function make(parent, root, length, depth, rejoin, exposure) {
      const mothership = parent < 0, pearl = rand() < .83;
      branches.push({
        group, parent, root, length, depth, rejoin, exposure,
        offset: range(0, 40), belly: range(.29, .67), radius: mothership ? range(.013,.024) : range(.006,.014),
        glint: range(.29, .76), hair: range(.9, 2.4),
        pearl, tint: pearl ? '255,255,251' : j === 2 ? '201,204,226' : '184,213,215'
      });
      return branches.length - 1;
    }
    const side = j === 1 && rand() < .58 ? 1 : -1;
    const length = forward * range(.22, .38);
    const depth = side * range(.055, .118);
    const root = -length * range(.26, .54);
    const primary = make(-1, root, length, depth, rand() < .57, range(.75, 1.09));
    const q = range(.22,.54);
    const offspring = make(primary, root + length * q, length * range(.34,.68),
      depth * range(.42,.83) * (rand() < .64 ? 1 : -1), rand() < .43, range(.50,.81));
    if (rand() < .72 || j === 1) {
      const q2 = range(.34,.65);
      const p = branches[offspring];
      make(offspring, p.root + p.length * q2, p.length * range(.35,.80),
        -depth * range(.20,.39), rand() < .46, range(.30,.59));
    }
    if (rand() < .74 || j === 0) {
      make(-1, root + length * range(.28,.79), -length * range(.42,.85),
        -depth * range(.44,.95), rand() < .47, range(.49,.74));
    }
  }
  return {noise,layers,groups,branches,roll};
}

export function createAurora(canvas, context, seed = Math.random() * 4294967296) {
  if (!context) return null;
  const {noise, layers, groups, branches, roll} = lightField(seed);
  const buffer = document.createElement("canvas");
  const fieldContext = buffer.getContext("2d", {alpha:false});
  const softContext = fieldContext || context;
  let image, ink, shine, aspect = 1, pixelScale = 1;

  function resize(width, height) {
    aspect = width / height;
    const small = Math.min(.48, 448 / width, 326 / height);
    const sw = Math.max(1, Math.round(width * small)), sh = Math.max(1, Math.round(height * small));
    if (!image || image.width !== sw || image.height !== sh) {
      buffer.width = sw; buffer.height = sh;
      image = softContext.createImageData(sw, sh);
      image.data.fill(255);
      ink = new Float32Array(sh);
      shine = new Float32Array(sh);
      branches.forEach(branch => { branch.curve = new Float32Array(sw); });
    }
    const target = fieldContext ? Math.min(window.devicePixelRatio || 1, 1.25, 1792 / width, 1250 / height) : small;
    const cw = Math.max(1, Math.round(width * target)), ch = Math.max(1, Math.round(height * target));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    pixelScale = target;
  }

  function prepareFlow(t, sweep, pulse) {
    for (const group of groups) {
      const f = group.phase;
      group.center = group.anchor + .071 * layers(f, .093 * t, 79);
      group.scale = .82 + .26 * noise(.11 * t + f, 128) + pulse * .15;
      group.currentWidth = group.width * (1 + .50 * noise(.073 * t + f, 201));
      // The bright front can move through and out of a swelling fold.
      group.focus = group.center + group.span * .73 * noise(.16 * t + f, 243);
      group.beam = group.strength * ((group.dominant ? 1.06 : .85) + .29 * noise(.12 * t + f, 311));
    }
    for (const b of branches) {
      const g = b.group, phase = b.offset;
      b.start = g.center + b.root * g.scale;
      b.reach = b.length * g.scale;
      b.lift = b.depth * (.90 + .23 * noise(phase + .11 * t, 399));
      b.split = b.belly + .09 * noise(phase + .12 * t, 32);
      const breath = ease((noise(phase + .105 * t + .4 * sweep, 170) + .71) / 1.36);
      const floor = b.parent < 0 ? (g.dominant ? .64 : .40) : .13;
      b.energy = b.exposure * (floor + .91 * breath + .17 * pulse) * (.72 + .30 * g.beam);
      b.focus = b.glint + .14 * noise(.16 * t + phase, 373);
      b.bend = .25 * noise(.10 * t + phase, 227);
    }
  }

  // Add the local optical density on one side of a fork and a thinner bright
  // core on the other. Only a narrow vertical span has to be visited.
  function sampleBranches(u, col, edge, t) {
    const h = image.height;
    ink.fill(0); shine.fill(0);
    for (let i = 0; i < branches.length; i++) {
      const b = branches[i], q = (u - b.start) / b.reach, s = clamp(q,0,1);
      const bow = s < b.split ? ease(s / b.split) : ease((1-s) / (1-b.split));
      const bend = s * s * (3 - 2 * s);
      const shape = b.rejoin ? bow : .35 * bow + .82 * bend;
      const parent = b.parent < 0 ? edge : branches[b.parent].curve[col];
      const pos = parent + b.lift * shape * (1 + b.bend * (s-.5));
      b.curve[col] = pos;
      if (q <= 0 || q >= 1) continue;
      const envelope = ease(s / .16) * ease((1-s) / (b.rejoin ? .14 : .34));
      const focal = bell(s-b.focus, 256 / .19);
      const energy = b.energy * envelope * (.45 + .65 * focal);
      const width = b.radius * (.39 + .73 * bow) * (.87 + .32 * noise(s * 3.3 + b.offset + t * .092, 405));
      const radius = Math.max(1 / h, width), halo = 2.36 * radius;
      const first = Math.max(0, Math.floor((pos - 2.9 * halo) * h));
      const last = Math.min(h-1, Math.ceil((pos + 2.9 * halo) * h));
      const haloScale = 256/halo, bodyScale = 256/radius, coreScale = 256 / (.35 * radius + .0014);
      for (let y=first; y<=last; y++) {
        const d = (y+.5)/h - pos;
        const cloud = bell(d+radius*.31, haloScale);
        const bank = bell(d+radius*.79, bodyScale);
        const glint = bell(d-radius*.13, coreScale);
        ink[y] += energy * (.37 * cloud + .67 * bank);
        shine[y] += energy * (.21 + .44 * focal) * glint;
      }
    }
  }

  // A tapered core follows each branch. Its two ends fade at different rates;
  // the strongest glint rides only a short section of the path.
  function drawCaustics(origin, span) {
    const w=canvas.width, h=canvas.height, sw=image.width;
    for (const b of branches) {
      const first = (b.start-origin)/span, dx=b.reach/span;
      const lo = Math.max(.02, b.focus-.32), hi = Math.min(.98,b.focus+.31);
      const x0=(first+dx*lo)*w, x1=(first+dx*hi)*w;
      if (Math.max(x0,x1)<0 || Math.min(x0,x1)>w) continue;
      const peak = clamp(b.energy * (b.pearl ? .97 : .38), 0, .97);
      const gradient = context.createLinearGradient(x0,0,x1,0);
      gradient.addColorStop(0,'rgba('+b.tint+',0)');
      gradient.addColorStop((b.focus-lo)/(hi-lo),'rgba('+b.tint+','+peak+')');
      gradient.addColorStop(1,'rgba('+b.tint+',0)');
      context.beginPath();
      for (let side=0;side<2;side++) {
        for (let k=0;k<=34;k++) {
          const f=side ? 1-k/34 : k/34;
          const x=first+dx*(lo+(hi-lo)*f);
          const sample=clamp(x*sw-.5,0,sw-1), i=Math.floor(sample);
          const y=(b.curve[i]+(b.curve[Math.min(sw-1,i+1)]-b.curve[i])*(sample-i))*h;
          const thickness=b.hair*pixelScale*(.10+1.85*f*(1-f))*(.74+.51*b.energy);
          const yy=y+(side ? thickness : -thickness);
          if (k===0 && !side) context.moveTo(x*w,yy); else context.lineTo(x*w,yy);
        }
      }
      context.fillStyle=gradient;
      context.fill();
    }
  }

  function draw(time, scroll, mouseX, mouseY, fold=0, speed=0) {
    if (!image) return;
    const {width:w,height:h,data}=image;
    const span=clamp(.78+aspect*.17,.84,1.14);
    const origin=.5-.5*span+mouseX*.031;
    const sweep=ease((fold-.06)/.88);
    const t=time+14.6*sweep, rearT=time+5.1*sweep;
    const pulse=Math.sin(Math.PI*sweep)**2, traveling=-.17+1.41*sweep;
    prepareFlow(t,sweep,pulse);
    for (let x=0;x<w;x++) {
      const u=origin+(x+.5)/w*span, back=u-mouseX*.019;
      const current=layers(3.0*u,.092*t,3);
      const swell=layers(3.9*u,.087*t,100);
      const grain=layers(10.8*u,.154*t,149);
      const foldShade=layers(4.85*u,-.114*t,266);
      const lift=pulse*bell(u-traveling,256/.18);
      const edge=.56+roll.inclination*(.5-u)-.069*scroll + roll.bend*Math.sin(4.6*u+.133*t+1.7*scroll+.35+roll.front)
        + .088*current + .036*layers(6.8*u,-.068*t,215) + mouseY*.023-lift*(.105+.024*speed);
      const rear=.64-.26*back-.044*scroll+.139*Math.sin(4.66*back-.11*rearT+.85*scroll+1.89+roll.rear)
        +.089*layers(back*2.75,-.069*rearT,85)+mouseY*.007;
      const far=.52-.14*u+.12*Math.sin(3.4*u+.070*rearT+1.3)+.039*layers(u*3.3,.061*rearT,321);
      let exposure=0, swelling=0;
      for (const g of groups) {
        exposure+=g.beam*bell(u-g.focus,256/g.spread);
        swelling+=g.currentWidth*bell(u-g.center,256/g.span);
      }
      const wide=clamp(.018+swelling*(.75+.63*swell)+.021*grain,.022,.218);
      const concentration=ease((foldShade+.91)/1.67);
      const local=.065 + exposure*(.62+.42*concentration+.23*grain)+.28*lift;
      const cut=256/(.016+.020*(.5+.5*foldShade)+.012*wide);
      const tail=256/wide, edgeScale=256/(.004+.016*concentration);
      const inner=256/(.012+.019*concentration), glass=256/(.019+.024*concentration);
      const rearWidth=.043+.044*(1+layers(back*3.15,.072*rearT,435));
      const rearFalloff=256/rearWidth, rearFoot=256/(.018+.16*rearWidth);
      const rearPower=(.20+.52*ease((layers(4.6*back,-.12*rearT,381)+.44)/.96))*(1-.15*scroll);
      const violet=ease((u-.43+roll.color)/.41+.24*layers(u*2.2,.075*t,20));
      const blue=bell(u-(.54+.10*noise(.068*t,35)),256/.21);
      const r=57-21*violet+3*blue,g=13+31*violet+7*blue,b=26-17*violet-9*blue;
      sampleBranches(u,x,edge-wide*.12,t);
      for (let y=0,i=x*4;y<h;y++,i+=4*w) {
        const v=(y+.5)/h, a=v-edge, z=v-rear;
        const face=bell(a+wide*.22,a < -wide*.22 ? tail : cut);
        const lip=bell(a+wide*.12,edgeScale);
        const inside=bell(a+wide*(.62+.49*swell),inner)*(.22+.58*concentration);
        const bank=bell(a+wide*.042,glass);
        const body=(.67+.12*grain)*face+.17*bell(a+wide*.25,256/.14)+.22*inside+.17*bank;
        const front=Math.max(0,local*(body - lip*(.20+.55*concentration)));
        const behind=bell(z+.014,z<-.014?rearFalloff:rearFoot)*rearPower*(1-.51*face);
        const ambient=bell(v-far,256/.18)*(.17+.07*swell)*(1-.24*face);
        const sparks=Math.min(1.3,shine[y]);
        const vein=Math.min(1.32,ink[y]);
        const dither=(((x&1)*2+(y&1))^((x>>1^y>>1)&1))*.21-.315;
        const red = r*front+(33-6*violet)*behind+22*ambient+(42-14*violet)*vein-39*sparks;
        const green = g*front+(14+10*violet)*behind+12*ambient+(16+13*violet)*vein-32*sparks;
        const blueInk = b*front+(7+3*violet)*behind+11*ambient+(17-8*violet)*vein-19*sparks;
        // A soft shoulder compresses only the deepest overlapping folds so the
        // quietest text and links can pass over any randomly generated caustic.
        const density=.2126*red+.7152*green+.0722*blueInk;
        const excess=Math.max(0,density-32);
        const gain=excess ? (32+15*excess/(15+excess))/density : 1;
        data[i]=255-red*gain+dither;
        data[i+1]=255-green*gain+dither;
        data[i+2]=255-blueInk*gain+dither;
      }
    }
    softContext.putImageData(image,0,0);
    if (fieldContext) context.drawImage(buffer,0,0,canvas.width,canvas.height);
    drawCaustics(origin,span);
  }
  return {draw,resize};
}
