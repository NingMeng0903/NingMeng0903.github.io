const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const unit = x => clamp(x, 0, 1);
function smooth(x) {
  const t = unit(x);
  return t*t*(3-2*t);
}

export async function loadHeads() {
  const image = new Image();
  image.src = new URL("./sunflower-heads.webp", import.meta.url);
  await image.decode();
  return image;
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
  const axis=t=>-11*t-8*Math.sin(Math.PI*t)+2*Math.sin(2*Math.PI*t+phase)*t*(1-t);
  const spread=t=>Math.pow(Math.max(0,Math.sin(Math.PI*t)),.67)*(36-17*t);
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
  const length=plant.head*k*(.63-.068*j)*open*(1+.075*pull);
  const sway=Math.sin(1.67*age+.93*index+j*1.6);
  return {x:at.x,y:at.y,side,length,
    angle:-1.23+open*(.83-.068*j)-.41*pull+.066*sway+side*(wind.x*.072+wind.scroll*.087),
    width:(.58+.42*open)*(1-.13*pull)+.044*Math.sin(1.8*age+index+j),
    opacity:1};
}
function flyingLeaf(origin,dt,view,wind,phase) {
  const p=unit(dt/origin.duration), {w,h,k}=view;
  const base=origin.leaf, side=base.side;
  // The first airborne point is identical to the last attached one. The curl
  // builds after liftoff, and the leaf narrows into its own tip as it rises.
  const curl=Math.sin(Math.PI*p)*Math.sin(p*5.9+phase);
  const drift=(32*p+45*curl+13*p*p)*side;
  const rise=origin.rise*h*(.36*p+.64*Math.pow(p,1.37));
  const dp=wind.x-origin.wind.x, ds=wind.scroll-origin.wind.scroll;
  return {x:base.x*w/origin.w+(drift+dp*(5+13*p))*k,
    y:base.y*h/origin.h-rise+(wind.y-origin.wind.y)*k*6-ds*k*(6+15*p),
    side,angle:base.angle-.88*smooth(p/.66)+.38*Math.sin(p*9.7+phase)*Math.sin(p*Math.PI),
    width:base.width*(1-.57*Math.sin(6.3*p)**2)*(.96+.04*Math.cos(4*p)),
    length:base.length*k/origin.k*(1-smooth(p)),opacity:1-smooth((p-.63)/.37)};
}
function drawFlower(c,heads,plant,index,age,tip,k,wind) {
  const d=plant.depth;
  const open=smooth((age-(.96+.24*d))/(1.60+.24*d));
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
    const tile=heads.width/2, col=plant.face%2, row=Math.floor(plant.face/2);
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
            duration:1.64+.16*((i+j)%4),rise:.22+.033*((i+2*j)%5)});
        }
      }
      drawFlower(c,heads,plant,i,age,point(stem,stem.g),k,leafWind);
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
    still(); window.addEventListener("resize",still); timer=setTimeout(finish,2800);
  } else {
    frame=requestAnimationFrame(advance);
  }
  return finish;
}
