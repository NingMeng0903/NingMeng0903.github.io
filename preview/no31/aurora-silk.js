// Broad, slowly changing light is sampled at modest resolution. A small number
// of long highlights follow the same field at screen resolution.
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
    return .84 * noise(x + t, key) + .16 * noise(1.73 * x - .54 * t, key + 47);
  }

  const groups = [], branches = [];
  const roll = {
    front:range(-.7,.7), rear:range(-.85,.85), inclination:range(.27,.36),
    bend:range(.031,.052), color:range(-.055,.065), dominant:Math.floor(rand()*2)
  };
  const anchors = [range(.20,.32), range(.70,.82)];
  for (let j = 0; j < anchors.length; j++) {
    const group = {
      anchor: anchors[j], phase: range(0, 32), span: range(.24, .35),
      spread: range(.17, .25), strength: range(.68, .86), width: range(.073, .108),
      dominant:j===roll.dominant
    };
    groups.push(group);
    // Leave one shallow split in the dominant flow. The separation stretches
    // along the light instead of forming curls or a tree of small branches.
    const forward = j === 0 ? 1 : -1;
    function make(parent, root, length, depth, rejoin, exposure) {
      branches.push({
        group, parent, root, length, depth, rejoin, exposure,
        offset: range(0, 40), belly: range(.40, .62), radius: range(.014,.022),
        glint: range(.38, .69), hair: range(.8, 1.3),
        tint: '255,255,253'
      });
      return branches.length - 1;
    }
    const side = j === 1 && rand() < .5 ? 1 : -1;
    const length = forward * range(.34, .47);
    const depth = side * range(.017, .032);
    const root = -length * range(.26, .54);
    const primary = make(-1, root, length, depth, rand() < .6, range(.34, .49));
    if (group.dominant) {
      make(primary, root + length * range(.25,.43), length * range(.59,.76),
        -depth * range(.52,.77), rand() < .5, range(.20,.31));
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
      group.center = group.anchor + .039 * layers(f, .052 * t, 79);
      group.scale = .94 + .12 * noise(.060 * t + f, 128) + pulse * .08;
      group.currentWidth = group.width * (1 + .22 * noise(.046 * t + f, 201));
      // The bright front can move through and out of a swelling fold.
      group.focus = group.center + group.span * .42 * noise(.070 * t + f, 243);
      group.beam = group.strength * ((group.dominant ? 1.06 : .86) + .15 * noise(.065 * t + f, 311));
    }
    for (const b of branches) {
      const g = b.group, phase = b.offset;
      b.start = g.center + b.root * g.scale;
      b.reach = b.length * g.scale;
      b.lift = b.depth * (.94 + .12 * noise(phase + .053 * t, 399));
      b.split = b.belly + .045 * noise(phase + .057 * t, 32);
      const breath = ease((noise(phase + .056 * t + .2 * sweep, 170) + .71) / 1.36);
      b.energy = b.exposure * (.43 + .47 * breath + .11 * pulse) * (.78 + .20 * g.beam);
      b.focus = b.glint + .08 * noise(.070 * t + phase, 373);
      b.bend = .08 * noise(.048 * t + phase, 227);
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
      const focal = bell(s-b.focus, 256 / .27);
      const energy = b.energy * envelope * (.45 + .65 * focal);
      const width = b.radius * (.61 + .38 * bow);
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
      const peak = clamp(b.energy * .76, 0, .46);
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
      const current=layers(1.55*u,.043*t,3);
      const swell=layers(1.8*u,.039*t,100);
      const foldShade=layers(2.0*u,-.052*t,266);
      const lift=pulse*bell(u-traveling,256/.27);
      const edge=.56+roll.inclination*(.5-u)-.069*scroll
        +roll.bend*Math.sin(3.2*u+.095*t+1.15*scroll+.35+roll.front)
        +.026*current+mouseY*.023-lift*(.047+.012*speed);
      // Opposing slopes let the narrow sheet pass behind the main flow. Its
      // slower phase moves the crossing while both curves remain smooth.
      const rear=.36+.24*back-.044*scroll+.055*Math.sin(3.35*back-.075*rearT+.68*scroll+1.89+roll.rear)
        +.017*layers(back*1.65,-.037*rearT,85)+mouseY*.007;
      const far=.51-.14*u+.072*Math.sin(2.85*u+.047*rearT+1.3);
      let exposure=0, swelling=0;
      for (const g of groups) {
        exposure+=g.beam*bell(u-g.focus,256/g.spread);
        swelling+=g.currentWidth*bell(u-g.center,256/g.span);
      }
      const wide=clamp(.061+swelling*(.66+.19*swell),.061,.145);
      const concentration=ease((foldShade+.91)/1.67);
      const local=.065+exposure*(.64+.27*concentration)+.23*lift;
      const cut=256/(.032+.017*(.5+.5*foldShade));
      const tail=256/wide, edgeScale=256/(.013+.012*concentration);
      const inner=256/(.023+.014*concentration), glass=256/(.026+.015*concentration);
      const rearWidth=.038+.008*layers(back*1.7,.037*rearT,435);
      const rearFalloff=256/rearWidth, rearFoot=256/.020;
      const rearHighlight=256/(.0055+.0015*concentration);
      const rearFade=.46+.54*bell(back-(.48+.06*noise(.036*rearT,115)),256/.36);
      const rearPower=(.34+.34*ease((layers(2.1*back,-.055*rearT,381)+.44)/.96))*rearFade*(1-.12*scroll);
      const violet=ease((u-.43+roll.color)/.41+.11*layers(u*1.5,.038*t,20));
      const blue=bell(u-(.54+.05*noise(.038*t,35)),256/.24);
      const r=57-21*violet+3*blue,g=13+31*violet+7*blue,b=26-17*violet-9*blue;
      sampleBranches(u,x,edge-wide*.12,t);
      for (let y=0,i=x*4;y<h;y++,i+=4*w) {
        const v=(y+.5)/h, a=v-edge, z=v-rear;
        const face=bell(a+wide*.22,a < -wide*.22 ? tail : cut);
        const lip=bell(a+wide*.12,edgeScale);
        const inside=bell(a+wide*(.62+.49*swell),inner)*(.22+.58*concentration);
        const bank=bell(a+wide*.042,glass);
        const body=.72*face+.17*bell(a+wide*.25,256/.16)+.07*inside+.07*bank;
        const front=Math.max(0,local*(body - lip*(.20+.55*concentration)));
        const rearBody=bell(z+.006,z<-.006?rearFalloff:rearFoot);
        const rearLip=bell(z+.002,rearHighlight);
        const behind=Math.max(0,rearBody-.62*rearLip)*rearPower*(1-.55*face);
        const ambient=bell(v-far,256/.18)*(.17+.07*swell)*(1-.24*face);
        const sparks=Math.min(1.3,shine[y]);
        const vein=Math.min(.70,ink[y]);
        const dither=(((x&1)*2+(y&1))^((x>>1^y>>1)&1))*.21-.315;
        const red = r*front+(44-10*violet)*behind+22*ambient+(42-14*violet)*vein-39*sparks;
        const green = g*front+(14+17*violet)*behind+12*ambient+(16+13*violet)*vein-32*sparks;
        const blueInk = b*front+(14-6*violet)*behind+11*ambient+(17-8*violet)*vein-19*sparks;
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
