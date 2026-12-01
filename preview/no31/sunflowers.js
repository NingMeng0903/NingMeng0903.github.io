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

// Planted in depth order. The shorter stems lead the eye across the open centre.
const planting = [
  {x:.152, height:.36, lean:38,  head:112, face:1, delay:.34, depth:.46, turn:.05},
  {x:.349, height:.17, lean:-24, head:86,  face:3, delay:.90, depth:.48, turn:-.18},
  {x:.648, height:.20, lean:42,  head:91,  face:1, delay:.70, depth:.49, turn:.20},
  {x:.817, height:.32, lean:-46, head:123, face:2, delay:.38, depth:.58, turn:-.13},
  {x:.064, height:.49, lean:21,  head:177, face:0, delay:.04, depth:.90, turn:-.15},
  {x:.239, height:.26, lean:-18, head:130, face:2, delay:.65, depth:.82, turn:.11},
  {x:.977, height:.25, lean:-13, head:123, face:1, delay:.93, depth:.76, turn:.23},
  {x:.898, height:.54, lean:35,  head:185, face:3, delay:.16, depth:1,   turn:.10}
];

// A released leaf is removed from its stem. Each pair is a node index and
// the local age when its petiole lets go, measured from that plant's first sprout.
const releases = [
  [[1,2.13]], [], [[0,2.68]], [[2,3.23]], [[1,1.90],[3,3.73]], [[2,2.97]], [], [[2,2.31],[1,4.33]]
];
const nodes = [.22,.40,.56,.72];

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
function stemFor(plant,index,age,view,wind) {
  const {w,h,k}=view, d=plant.depth, phase=index*1.87;
  const sway=wind.x*(7+12*d)+Math.sin(age*1.19+phase)*(2.4+2*d);
  const x=plant.x*w, y=h+23*k;
  const tipX=x+(plant.lean+sway)*k;
  const tipY=h*(1-plant.height)+(wind.y*d*6-wind.scroll*(5+17*d))*k;
  return {x,y,cx:x+(-plant.lean*.48+sway*.28)*k,cy:y+(tipY-y)*.53,
          tipX,tipY,g:smooth(age/(2.29+.43*d))};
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
function leafAt(plant,index,j,age,stem,k,wind,release) {
  const node=nodes[j], at=point(stem,node);
  const open=smooth((stem.g-node)/.22);
  const side=(index+j)%2===0 ? -1 : 1;
  const pull=release===undefined ? 0 : smooth((age-release+.48)/.48);
  const character=Math.sin(index*2.46+j*1.89);
  const length=plant.head*k*(.63-.068*j)*open*(1+.095*character)*(1+.075*pull);
  const sway=Math.sin(1.67*age+.93*index+j*1.6);
  return {x:at.x,y:at.y,side,length,
    angle:-1.23+open*(.88-.068*j+.23*character)-.58*pull+.066*sway+side*(wind.x*.072+wind.scroll*.087),
    width:(.58+.42*open)*(1-.13*pull)+.044*Math.sin(1.8*age+index+j),
    opacity:1};
}
function flyingLeaf(origin,dt,view,wind,phase) {
  const p=unit(dt/origin.duration), {w,h,k}=view;
  const base=origin.leaf, side=base.side;
  // The first airborne point is identical to the last attached one. The curl
  // builds after liftoff, and the leaf narrows into its own tip as it rises.
  const curl=Math.sin(Math.PI*p)*Math.sin(p*5.9+phase);
  const drift=(14*p+35*curl)*side+origin.inward*(57*smooth(p/.71)+33*p);
  const rise=origin.rise*h*(.72*p+.28*smooth(p));
  const dp=wind.x-origin.wind.x, ds=wind.scroll-origin.wind.scroll;
  return {x:base.x*w/origin.w+(drift+dp*(5+13*p))*k,
    y:base.y*h/origin.h-rise+(wind.y-origin.wind.y)*k*6-ds*k*(6+15*p),
    side,angle:base.angle-.88*smooth(p/.66)+.38*Math.sin(p*9.7+phase)*Math.sin(p*Math.PI),
    width:base.width*(1-.57*Math.sin(6.3*p)**2)*(.96+.04*Math.cos(4*p)),
    length:base.length*k/origin.k*(1-smooth(p**1.35)),opacity:1-smooth((p-.67)/.33)};
}
function drawFlower(c,heads,plant,index,age,tip,k,wind) {
  const d=plant.depth;
  const open=heads ? smooth((age-(.96+.24*d))/(1.60+.24*d)) : 0;
  const bud=smooth(age/.87);
  const size=plant.head*k;
  c.save(); c.translate(tip.x,tip.y);
  const nod=.035*Math.sin(age*1.53+index)+.048*wind.x+.024*wind.scroll;
  c.rotate(plant.turn+nod-.16*(1-open));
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
    const overshoot=1+.043*Math.sin(Math.PI*open);
    const width=size*(.075+.925*open)*overshoot, height=size*(.20+.80*open)*overshoot;
    const tile=heads.naturalWidth/2, col=plant.face%2, row=Math.floor(plant.face/2);
    c.globalAlpha*=smooth(open/.29);
    c.drawImage(heads,col*tile,row*tile,tile,tile,-width*.5,-height*.66,width,height);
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
  let frame=0, timer=0, last=start, closed=false;
  canvas.hidden=false;
  function finish() {
    if (closed) return;
    closed=true;
    cancelAnimationFrame(frame); clearTimeout(timer);
    window.removeEventListener("resize",still);
    heads.full.removeEventListener("load",still);
    heads.miniature.removeEventListener("load",still);
    canvas.hidden=true; canvas.style.removeProperty("opacity");
    canvas.width=canvas.height=1;
    done();
  }
  function paint(t) {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (!w || !h) return;
    const k=clamp(Math.min(w/1250,h/720),.64,1.58);
    const view={w,h,k}, ratio=Math.min(window.devicePixelRatio||1,1.6,2560/w,1700/h);
    const cw=Math.max(1,Math.round(w*ratio)), ch=Math.max(1,Math.round(h*ratio));
    if (canvas.width!==cw || canvas.height!==ch) {canvas.width=cw; canvas.height=ch;}
    c.setTransform(cw/w,0,0,ch/h,0,0); c.clearRect(0,0,w,h);
    const leave=reduced ? 0 : smooth((t-7.02)/1.45);
    canvas.style.opacity=String(1-leave);
    const available=image=>image.complete && image.naturalWidth>0;
    const art=available(heads.full) ? heads.full : available(heads.miniature) ? heads.miniature : null;
    c.save(); c.translate(0,leave*leave*h*.105);
    for (const [i,plant] of planting.entries()) {
      const age=t-plant.delay;
      if (age<=0) continue;
      const stem=stemFor(plant,i,age,view,wind);
      drawStem(c,stem,stem.g,plant,k);
      for (let j=0;j<nodes.length;j++) {
        if (stem.g<=nodes[j]) continue;
        const release=reduced ? undefined : releases[i].find(pair=>pair[0]===j)?.[1];
        const brush=brushes[(i+j)%brushes.length];
        if (release===undefined || age<release) {
          drawLeaf(c,leafAt(plant,i,j,age,stem,k,leafWind,release),brush);
        } else if (!flights[i].has(j)) {
          const previous=stemFor(plant,i,release,view,wind);
          flights[i].set(j,{leaf:leafAt(plant,i,j,release,previous,k,leafWind,release),
            brush,w,h,k,wind:{...leafWind},birth:plant.delay+release,
            duration:1.8+.16*((i+j)%4),rise:.29+.032*((i+2*j)%5),inward:plant.x<.5 ? 1 : -1});
        }
      }
      drawFlower(c,art,plant,i,age,point(stem,stem.g),k,leafWind);
    }
    if (!reduced) {
      for (const [i,leaves] of flights.entries()) {
        for (const [j,origin] of leaves) {
          const age=t-origin.birth;
          if (age<origin.duration) drawLeaf(c,flyingLeaf(origin,age,view,leafWind,i*1.24+j*.81),origin.brush);
        }
      }
    }
    c.restore();
  }
  function still() { paint(5.6); }
  function advance(now) {
    const t=(now-start)/1000;
    if (t>=8.48) {finish();return;}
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
  return finish;
}

// A 96 px copy of the same four heads travels with the desktop interaction.
// Slow connections see the same silhouette from the first petal onwards.
const miniatureSource="data:image/webp;base64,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";
