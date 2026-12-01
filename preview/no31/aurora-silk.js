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

// Optical density adjustments at the two ends of the sheet, in reading order.
// About retains the original mint and lilac. Only the light field changes hue.
const sectionDyes = [
  [0, 0, 0, 0, 0, 0],
  [7, 12, -14, 7, -5, 4],
  [-13, -5, 12, 1, -26, 15],
  [-37, 12, 24, -22, -7, 13]
];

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
      group.center = group.anchor + .044 * Math.sin(.23 * t + f) + .035 * layers(f, .052 * t, 79);
      group.scale = .94 + .12 * noise(.060 * t + f, 128) + pulse * .08;
      group.currentWidth = group.width * (1 + .22 * noise(.046 * t + f, 201));
      // The bright front can move through and out of a swelling fold.
      group.focus = group.center + .045 * Math.sin(.36 * t - f) + group.span * .39 * noise(.070 * t + f, 243);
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

  function draw(time, scroll, mouseX, mouseY, fold=0, speed=0, section=0) {
    if (!image) return;
    const position=clamp(section,0,sectionDyes.length-1), index=Math.floor(position);
    const from=sectionDyes[index], to=sectionDyes[Math.min(index+1,sectionDyes.length-1)];
    const dye=from.map((value,i)=>value+(to[i]-value)*(position-index));
    const {width:w,height:h,data}=image;
    const span=clamp(.78+aspect*.17,.84,1.14);
    const origin=.5-.5*span+mouseX*.031;
    const sweep=ease((fold-.06)/.88);
    const t=time+14.6*sweep, rearT=time+5.1*sweep;
    const pulse=Math.sin(Math.PI*sweep)**2, traveling=-.17+1.41*sweep;
    // Give the broad sheet its own rolling crest. The thinner one intersects
    // it at a drifting point, with an independent tangent, curvature and depth.
    const crossing=.50+.22*Math.sin(.32*time+roll.front+2.35*sweep+1.1*scroll)
      +.057*Math.sin(.51*time+roll.rear-.85-1.1*sweep+.64*scroll)+.065*mouseX-.023*mouseY;
    const frontLevel=.55-.080*scroll+.048*Math.sin(.27*time+roll.front+2.1*sweep)+.027*mouseY;
    const frontTilt=roll.inclination+.093*Math.sin(.25*time+roll.rear+.85+1.8*sweep+.90*scroll)+.030*mouseX;
    const frontBend=roll.bend+.026+.016*Math.sin(.29*time+roll.front+.72-1.1*sweep);
    const frontPhase=.23*time+roll.front+.41+2.9*sweep+.88*scroll-.18*mouseX;
    const rearTilt=.252+.131*Math.sin(.36*time+roll.rear-.95-1.8*sweep+.82*scroll)-.030*mouseX;
    const rearBend=.060+.022*Math.sin(.32*time+roll.front+.48+1.6*sweep);
    const rearPhase=1.28+roll.rear-.29*time-1.8*sweep+1.1*scroll+.23*mouseX;
    const rearNear=ease(.5+.56*Math.sin(.35*time+roll.rear-.85+2.15*sweep+1.1*scroll+.21*mouseY));
    const rearFocus=.50+.23*Math.sin(.27*rearT+roll.rear+.80);
    function frontHeight(u, lift) {
      return frontLevel-frontTilt*(u-.5)+frontBend*Math.sin(3.45*(u-.5)+frontPhase)
        +.020*layers(1.55*u,.043*t,3)-lift*(.051+.012*speed);
    }
    function rearShape(u) {
      return rearTilt*(u-.5)+rearBend*Math.sin(4.1*(u-.5)+rearPhase);
    }
    const rearLevel=frontHeight(crossing,pulse*bell(crossing-traveling,256/.27))-rearShape(crossing);
    prepareFlow(t,sweep,pulse);
    for (let x=0;x<w;x++) {
      const u=origin+(x+.5)/w*span, back=u-mouseX*.019;
      const swell=layers(1.8*u,.039*t,100);
      const foldShade=layers(2.0*u,-.052*t,266);
      const lift=pulse*bell(u-traveling,256/.27);
      const edge=frontHeight(u,lift);
      const rear=rearLevel+rearShape(u);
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
      const rearSpot=bell(back-rearFocus,256/.30);
      const rearWidth=.028+.020*rearSpot+.007*layers(back*1.7,.037*rearT,435);
      const rearFalloff=256/rearWidth, rearFoot=256/.020;
      const rearHighlight=256/(.005+.003*rearSpot);
      const rearPower=(.52+.22*ease((layers(2.1*back,-.055*rearT,381)+.44)/.96))
        *(.60+.40*rearSpot)*(1-.12*scroll);
      const violet=ease((u-.43+roll.color)/.41+.11*layers(u*1.5,.038*t,20));
      const blue=bell(u-(.54+.05*noise(.038*t,35)),256/.24);
      const dr=dye[0]+(dye[3]-dye[0])*violet, dg=dye[1]+(dye[4]-dye[1])*violet, db=dye[2]+(dye[5]-dye[2])*violet;
      const r=57-21*violet+3*blue+dr,g=13+31*violet+7*blue+dg,b=26-17*violet-9*blue+db;
      const rearR=44-10*violet+.70*dr, rearG=20+15*violet+.70*dg, rearB=10-6*violet+.70*db;
      const veinR=42-14*violet+.55*dr, veinG=16+13*violet+.55*dg, veinB=17-8*violet+.55*db;
      sampleBranches(u,x,edge-wide*.12,t);
      for (let y=0,i=x*4;y<h;y++,i+=4*w) {
        const v=(y+.5)/h, a=v-edge, z=v-rear;
        const face=bell(a+wide*.22,a < -wide*.22 ? tail : cut);
        const lip=bell(a+wide*.12,edgeScale);
        const inside=bell(a+wide*(.62+.49*swell),inner)*(.22+.58*concentration);
        const bank=bell(a+wide*.042,glass);
        const body=.72*face+.17*bell(a+wide*.25,256/.16)+.07*inside+.07*bank;
        const rearBody=bell(z+.006,z<-.006?rearFalloff:rearFoot);
        const rearLip=bell(z+.002,rearHighlight);
        // Trade occlusion only where the sheets overlap. Outside the crossing,
        // their exposure stays continuous as they pass in front of one another.
        const transmission=1-.85*rearNear*rearBody*rearPower;
        const front=Math.max(0,local*(body-lip*(.20+.55*concentration)))*transmission;
        const narrow=Math.max(0,rearBody-.58*rearLip)*rearPower*(1-.62*(1-rearNear)*face);
        const ambient=bell(v-far,256/.18)*(.17+.07*swell)*(1-.24*face);
        const sparks=Math.min(1.3,shine[y])*transmission;
        const vein=Math.min(.70,ink[y])*transmission;
        const dither=(((x&1)*2+(y&1))^((x>>1^y>>1)&1))*.21-.315;
        const red = r*front+rearR*narrow+22*ambient+veinR*vein-39*sparks;
        const green = g*front+rearG*narrow+12*ambient+veinG*vein-32*sparks;
        const blueInk = b*front+rearB*narrow+11*ambient+veinB*vein-19*sparks;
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
