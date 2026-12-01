const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const unit = x => clamp(x, 0, 1);
function smooth(x) {
  const t = unit(x);
  return t*t*(3-2*t);
}

export function loadHeads() {
  const miniature=new Image(), full=new Image();
  miniature.src=miniatureSource;
  full.decoding="async";
  full.src=new URL("./sunflower-heads.webp?v=2", import.meta.url);
  return {miniature,full};
}

// A fan of three stems from the right corner, painted from back to front.
const planting = [
  {x:.685, height:.55, lean:30,  head:228, face:3, delay:.04, grow:2.43, depth:1,   turn:.08, lift:{2:2.90,1:6.98}},
  {x:.565, height:.28, lean:-40, head:167, face:2, delay:.54, grow:2.21, depth:.74, turn:-.16, lift:{2:3.22}},
  {x:.890, height:.18, lean:-24, head:134, face:1, delay:1.06, grow:2.62, depth:.62, turn:.15, lift:{1:5.29}}
];
const nodes = [.22,.40,.56,.72];

function gust(t, peak, build, fall) {
  return t < peak ? smooth(1+(t-peak)/build) : 1-smooth((t-peak)/fall);
}
function breeze(t) {
  return .15*Math.sin(t*1.45)+.085*Math.sin(t*2.63+.7)
    +gust(t,2.87,.66,1.05)-.45*gust(t,3.94,.48,.88)
    -1.04*gust(t,5.34,.92,1.22)+.52*gust(t,6.49,.51,.91)
    +.84*gust(t,7.89,.64,1.34);
}
function recoil(t, frequency, damping) {
  return t<=0 ? 0 : Math.sin(t*frequency)*Math.exp(-t*damping);
}
function motionAt(plant, age, wind, trailing) {
  const t=age+plant.delay-.57*plant.x;
  return {
    bend:breeze(t)+.81*wind.x+.44*wind.scroll,
    follow:breeze(t-.16-.14*plant.depth)+.81*trailing.x+.44*trailing.scroll,
    lift:wind.y*.34-wind.scroll
  };
}
const calm={bend:0,follow:0,lift:0};

function leafBrush(variant) {
  const brush = document.createElement("canvas");
  brush.width=304; brush.height=192;
  const c=brush.getContext("2d");
  c.scale(2,2); c.translate(4,55);
  const colors=[
    ["#61795a","#b4bf7f","#829964","#536f50"],
    ["#697f6b","#b4c49b","#93a987","#697e67"],
    ["#6f8253","#c4c787","#95a96b","#607751"]
  ][variant];
  const length=140, phase=variant*.83;
  const axis=t=>(-9-variant*2)*t-(5+variant*2.6)*Math.sin(Math.PI*t)+2*Math.sin(2*Math.PI*t+phase)*t*(1-t);
  const spread=t=>Math.pow(Math.max(0,Math.sin(Math.PI*t)),.63+.065*variant)*(38-17*t)*(1-.07*variant);
  function edge(t,side,i) {
    const serration=i%3===1 ? .87 : 1;
    const radius=spread(t)*serration*(side<0 ? 1 : .84);
    return [12+t*(length-12)-5*(1-t)*Math.sin(Math.PI*t),axis(t)+side*radius];
  }
  const blade=new Path2D();
  blade.moveTo(12,0);
  for (let i=1;i<=36;i++) blade.lineTo(...edge(i/36,-1,i));
  for (let i=35;i>=0;i--) blade.lineTo(...edge(i/36,1,i+1));
  blade.closePath();
  const wash=c.createLinearGradient(18,22,80,-39);
  wash.addColorStop(0,colors[0]); wash.addColorStop(.46,colors[2]); wash.addColorStop(1,colors[1]);
  c.fillStyle=wash; c.fill(blade);
  c.save(); c.clip(blade);
  c.beginPath(); c.moveTo(12,0);
  for (let i=1;i<=24;i++) {
    const t=i/24;
    c.lineTo(12+(length-12)*t,axis(t));
  }
  c.lineTo(length,43); c.lineTo(8,39); c.closePath();
  c.fillStyle="rgba(53,83,63,.16)"; c.fill();
  let state=7397+variant*2317;
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  // Two translucent pencil pigments break up the wash. This is painted once, never per frame.
  for (let i=0;i<3000;i++) {
    c.fillStyle=i%3 ? "rgba(242,229,160,.18)" : "rgba(43,75,64,.22)";
    c.fillRect(8+random()*134,-43+random()*74,.34+random()*1.3,.26+random()*1.18);
  }
  c.lineCap="round";
  for (let i=1;i<=7;i++) {
    const t=i*.105;
    for (const side of [-1,1]) {
      const end=Math.min(.99,t+.17+(side<0 ? .03 : 0));
      const [ex,ey]=edge(end,side,i);
      c.beginPath(); c.moveTo(12+(length-12)*t,axis(t));
      c.quadraticCurveTo(18+(length-12)*t,axis(t)+side*spread(t)*.24,ex-1,ey);
      c.lineWidth=1.12-.61*t;
      c.strokeStyle=side<0 ? "rgba(224,225,166,.64)" : "rgba(194,208,156,.51)";
      c.stroke();
    }
  }
  c.restore();
  c.strokeStyle=colors[3]; c.lineWidth=.72; c.stroke(blade);
  c.beginPath(); c.moveTo(0,0); c.bezierCurveTo(12,1,17,0,32,-5);
  c.strokeStyle=colors[0]; c.lineWidth=2.6; c.stroke();
  c.beginPath(); c.moveTo(2,-.3);
  for (let i=0;i<=26;i++) { const t=i/26; c.lineTo(12+(length-12)*t,axis(t)); }
  c.strokeStyle="rgba(218,222,166,.82)"; c.lineWidth=.92; c.stroke();
  return brush;
}

let brushes;
function drawLeaf(c,leaf,brush) {
  if (leaf.length<.3 || leaf.opacity<=0) return;
  c.save();
  c.globalAlpha*=leaf.opacity;
  c.translate(leaf.x,leaf.y); c.scale(leaf.side,1); c.rotate(leaf.angle);
  const s=leaf.length/140;
  c.scale(s,s*leaf.width);
  c.drawImage(brush,-4,-55,152,96);
  c.restore();
}

// A point on this quadratic is both the stalk centreline and the leaf's actual attachment.
function point(stem,t) {
  const inv=1-t;
  return {x:inv*inv*stem.x+2*inv*t*stem.cx+t*t*stem.tipX,
          y:inv*inv*stem.y+2*inv*t*stem.cy+t*t*stem.tipY};
}
function stemFor(plant,age,view,air) {
  const k=view.k, d=plant.depth, u=age/plant.grow;
  // Briefly hold at the first pair of leaves, shoot up, then straighten.
  const g=.22*smooth(u/.28)+.61*smooth((u-.24)/.46)+.17*smooth((u-.65)/.35);
  const spring=recoil(age-plant.grow*.73,7.4,2.15);
  const bend=(6+20*d*d)*air.bend+(7+5*d)*spring;
  const x=plant.x*view.w, y=view.h+15*k;
  const rest=x+plant.lean*k, room=Math.max(1,view.w-rest-.57*plant.head*k);
  const swing=bend<=0 ? bend*k : room*Math.tanh(bend*k/room);
  const tipX=rest+swing;
  const tipY=view.h*(1-plant.height)+(air.lift*(8+8*d)+3*air.bend**2)*k;
  return {x,y,cx:x-plant.lean*.37*k+swing*.14,cy:y+(tipY-y)*.53,tipX,tipY,g};
}
function drawStem(c,stem,g,plant,k) {
  const end=point(stem,g);
  const midX=stem.x+(stem.cx-stem.x)*g, midY=stem.y+(stem.cy-stem.y)*g;
  const thick=k*(2.1+3.1*plant.depth);
  c.save(); c.lineCap="round";
  c.beginPath();
  c.moveTo(stem.x-thick*.54,stem.y);
  c.quadraticCurveTo(midX-thick*.45,midY,end.x-thick*.24,end.y);
  c.lineTo(end.x+thick*.24,end.y);
  c.quadraticCurveTo(midX+thick*.48,midY,stem.x+thick*.59,stem.y);
  c.closePath();
  c.fillStyle=plant.depth>.7 ? "#73865b" : "#90a282"; c.fill();
  c.beginPath(); c.moveTo(stem.x-thick*.23,stem.y);
  c.quadraticCurveTo(midX-thick*.22,midY,end.x-thick*.11,end.y);
  c.lineWidth=k*(.55+.48*plant.depth); c.strokeStyle="#becc98"; c.stroke();
  c.restore();
}
function leafAt(plant,index,j,age,stem,k,air,release) {
  const node=nodes[j], at=point(stem,node);
  const open=smooth((stem.g-node)/(.20+.018*j));
  const side=(index+j)%2===0 ? -1 : 1;
  const pull=release===undefined ? 0 : smooth((age-release+.54)/.54);
  const character=Math.sin(index*2.46+j*1.89);
  const length=plant.head*k*(.60-.064*j)*open*(1+.10*character)*(1+.075*pull);
  const ripple=Math.sin(age*(3.8+j*.38)+1.7*j+index);
  const flick=(air.bend-air.follow)*side;
  return {x:at.x,y:at.y,side,length,
    angle:-1.42+open*(1.02-.065*j+.20*character)+.26*Math.sin(Math.PI*open)
      -.56*pull+side*.12*air.follow+.23*flick+(.024+.046*Math.abs(air.bend))*ripple,
    width:(.30+.70*open)*(1-.22*pull)*(1-.20*Math.abs(flick))+.042*ripple,
    opacity:1};
}
function flyingLeaf(origin,dt,view,wind) {
  const p=unit(dt/origin.duration), {w,h,k}=view;
  const base=origin.leaf, side=base.side, arc=Math.sin(Math.PI*p);
  const curl=arc*Math.sin(p*7.7+origin.phase);
  const drift=side*(15*p+35*curl)+origin.inward*48*smooth(p);
  const loft=.64*(1-(1-p)**2)+.36*smooth((p-.23)/.77);
  const dp=wind.x-origin.wind.x, ds=wind.scroll-origin.wind.scroll;
  return {x:base.x*w/origin.w+(drift+15*p*dp)*k,
    y:base.y*h/origin.h-h*origin.rise*loft+k*p*(8*(wind.y-origin.wind.y)-15*ds),
    side,angle:base.angle-1.17*smooth(p/.70)+.57*arc*Math.sin(10*p+origin.phase),
    width:base.width*(1-.69*Math.sin(p*7.1)**2),
    length:base.length*k/origin.k*(1-smooth((p-.06)/.94)),opacity:1-smooth((p-.56)/.44)};
}

// Bend the outer petals in the painted tile while keeping the face intact.
// Rasterise unrotated, on integer scanlines, so the bands share seamless edges.
let petalCanvas, petalContext;
function drawCorolla(c,image,face,width,height,upper,lower) {
  const tile=image.naturalWidth/2, sx=(face%2)*tile, sy=Math.floor(face/2)*tile;
  if (!upper && !lower) {
    c.drawImage(image,sx,sy,tile,tile,-width*.5,-height*.66,width,height);
    return;
  }
  const pad=Math.ceil(tile*.12);
  if (!petalCanvas) {
    petalCanvas=document.createElement("canvas"); petalContext=petalCanvas.getContext("2d");
  }
  if (petalCanvas.height!==tile || petalCanvas.width!==tile+2*pad) {
    petalCanvas.width=tile+2*pad; petalCanvas.height=tile;
  }
  const ctx=petalContext;
  ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,petalCanvas.width,tile);
  let y=0, dx=tile*upper;
  for (let band=1;band<=10;band++) {
    const nextY=Math.round(tile*band/10), v=nextY/tile;
    const nextX=tile*(upper*smooth((.38-v)/.38)+lower*smooth((v-.64)/.36));
    const shear=(nextX-dx)/(nextY-y);
    ctx.setTransform(1,0,shear,1,pad+dx-shear*y,0);
    ctx.drawImage(image,sx,sy+y,tile,nextY-y,0,y,tile,nextY-y);
    y=nextY; dx=nextX;
  }
  const margin=pad*width/tile;
  c.drawImage(petalCanvas,-width*.5-margin,-height*.66,width+2*margin,height);
}

function drawFlower(c,heads,plant,age,tip,k,air,still) {
  const blooming=age-plant.grow*.54;
  const open=heads ? smooth(blooming/(.92+.25*plant.depth)) : 0;
  const settle=still ? 0 : recoil(blooming-.74,7.7,2.55);
  const bud=smooth(age/.77);
  const size=plant.head*k;
  c.save(); c.translate(tip.x,tip.y);
  const nod=.11*air.follow+.21*(air.follow-air.bend)+.14*settle;
  c.rotate(plant.turn+nod-.40*(1-open));
  const b=size*(.036+.12*bud)*(1-.55*open);
  if (open<.98) {
    c.save(); c.scale(b,b);
    c.beginPath(); c.moveTo(0,.22); c.bezierCurveTo(-1,-.08,-.58,-1.4,.04,-1.79);
    c.bezierCurveTo(.81,-1.18,.86,-.26,0,.22);
    c.fillStyle="#879c69"; c.fill();
    c.beginPath(); c.moveTo(-.32,-.17); c.quadraticCurveTo(.30,-.90,.06,-1.55);
    c.strokeStyle="#c3c991"; c.lineWidth=.072; c.stroke(); c.restore();
  }
  if (open>.002) {
    const width=size*(.07+.93*open)*(1+.14*settle);
    const height=size*(.20+.80*open)*(1-.075*settle);
    const ripple=still ? 0 : Math.sin(4.7*age+plant.face)*(.009+.010*Math.abs(air.bend));
    const upper=.056*air.follow+.041*settle+ripple;
    const lower=-.032*air.bend-.021*settle-ripple*.7;
    c.globalAlpha*=smooth(open/.29);
    drawCorolla(c,heads,plant.face,width,height,upper,lower);
  }
  c.restore();
}

export function playGarden(canvas,heads,reduced,readPointer,done) {
  const c=canvas.getContext("2d");
  if (!c) return null;
  brushes ||= [0,1,2].map(leafBrush);
  const flights=planting.map(()=>new Map());
  const baseScroll=window.scrollY, start=performance.now();
  const wind={x:0,y:0,scroll:0}, leafWind={x:0,y:0,scroll:0};
  let frame=0, timer=0, last=start, closed=false, exitAnimation=null;
  canvas.hidden=false;
  function finish() {
    if (closed) return;
    closed=true;
    cancelAnimationFrame(frame); clearTimeout(timer);
    if (exitAnimation) { exitAnimation.onfinish=null; exitAnimation.cancel(); }
    window.removeEventListener("resize",still);
    heads.full.removeEventListener("load",still);
    heads.miniature.removeEventListener("load",still);
    canvas.hidden=true;
    canvas.width=canvas.height=1;
    done();
  }
  function paint(t) {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (!w || !h) return;
    const k=Math.min(w/510,h/710,1.82), view={w,h,k};
    const ratio=Math.min(window.devicePixelRatio||1,1.6,1700/h);
    const cw=Math.max(1,Math.round(w*ratio)), ch=Math.max(1,Math.round(h*ratio));
    if (canvas.width!==cw || canvas.height!==ch) {canvas.width=cw; canvas.height=ch;}
    c.setTransform(cw/w,0,0,ch/h,0,0); c.clearRect(0,0,w,h);
    const available=image=>image.complete && image.naturalWidth>0;
    const art=available(heads.full) ? heads.full : available(heads.miniature) ? heads.miniature : null;
    for (const [i,plant] of planting.entries()) {
      const age=t-plant.delay;
      if (age<=0) continue;
      const air=reduced ? calm : motionAt(plant,age,wind,leafWind);
      const stem=stemFor(plant,age,view,air);
      const leave=reduced ? 0 : smooth((t-8.95-.73*plant.depth)/1.14);
      c.save(); c.globalAlpha=1-leave; c.translate(0,leave*leave*42*k);
      drawStem(c,stem,stem.g,plant,k);
      for (let j=0;j<nodes.length;j++) {
        if (stem.g<=nodes[j]) continue;
        const release=reduced ? undefined : plant.lift[j];
        const brush=brushes[(i+j)%brushes.length];
        if (release===undefined || age<release) {
          drawLeaf(c,leafAt(plant,i,j,age,stem,k,air,release),brush);
        } else if (!flights[i].has(j)) {
          const liftAir=motionAt(plant,release,wind,leafWind);
          const previous=stemFor(plant,release,view,liftAir);
          flights[i].set(j,{leaf:leafAt(plant,i,j,release,previous,k,liftAir,release),
            brush,w,h,k,wind:{...leafWind},birth:plant.delay+release,
            duration:1.95+.19*((i+j)%4),rise:.23+.028*((i+2*j)%5),
            phase:1.28*i+.86*j,inward:plant.x<.75 ? 1 : -1});
        }
      }
      drawFlower(c,art,plant,age,point(stem,stem.g),k,air,reduced);
      c.restore();
    }
    if (!reduced) {
      for (const leaves of flights) {
        for (const origin of leaves.values()) {
          const age=t-origin.birth;
          if (age<origin.duration) drawLeaf(c,flyingLeaf(origin,age,view,leafWind),origin.brush);
        }
      }
    }
  }
  function still() { paint(5.6); }
  function advance(now) {
    const t=(now-start)/1000;
    if (t>=10.83) {finish();return;}
    const dt=clamp((now-last)/1000,0,.15);
    last=now;
    const [x,y]=readPointer(), scroll=clamp((window.scrollY-baseScroll)/Math.max(150,window.innerHeight*.49),-1,1);
    const a=1-Math.exp(-dt*3.4), b=1-Math.exp(-dt*2.5);
    wind.x+=(x-wind.x)*a; wind.y+=(y-wind.y)*a; wind.scroll+=(scroll-wind.scroll)*a;
    leafWind.x+=(wind.x-leafWind.x)*b; leafWind.y+=(wind.y-leafWind.y)*b; leafWind.scroll+=(wind.scroll-leafWind.scroll)*b;
    paint(t); frame=requestAnimationFrame(advance);
  }
  if (reduced) {
    heads.full.addEventListener("load",still);
    heads.miniature.addEventListener("load",still);
    still(); window.addEventListener("resize",still); timer=setTimeout(finish,2800);
  } else {
    frame=requestAnimationFrame(advance);
  }
  return function stop({fade=false}={}) {
    if (!fade) { finish(); return; }
    if (closed || exitAnimation) return;
    clearTimeout(timer);
    const end=reduced ? {opacity:0} : {opacity:0,transform:"translateY(16px)"};
    exitAnimation=canvas.animate([{opacity:1},end],{
      duration:reduced ? 180 : 1100, easing:"cubic-bezier(.32,0,.68,1)", fill:"forwards"
    });
    exitAnimation.onfinish=finish;
  };
}

// An embedded half-size atlas keeps the first large bloom legible while the
// full watercolor downloads. Both versions use the same petal silhouettes.
const miniatureSource="data:image/webp;base64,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";
