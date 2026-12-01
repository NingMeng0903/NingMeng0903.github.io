// Orthographic miniature of the No. 31 car. All headings share the same body.
function buildCar() {
  const vertices = [], faces = [], vertexIds = new Map();
  const vertex = point => {
    const key = point.join(",");
    if (!vertexIds.has(key)) {
      vertexIds.set(key, vertices.length / 3);
      vertices.push(...point);
    }
    return vertexIds.get(key);
  };
  function surface(points, rgb) {
    const ids = points.map(vertex);
    for (let i = 1; i < ids.length - 1; i++) faces.push([ids[0], ids[i], ids[i + 1], rgb]);
  }
  function box(x0, x1, y0, y1, z0, z1, top, side, end = side) {
    for (const x of [x0, x1]) surface([[x,y0,z0],[x,y1,z0],[x,y1,z1],[x,y0,z1]], end);
    for (const y of [y0, y1]) surface([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]], side);
    surface([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], top);
  }
  // All rods in this model are narrow enough to use crossed strips.
  function rod(a, b, r, color) {
    for (const axis of [0, 1, 2]) {
      const edge = (p,k) => p.map((v,i) => v + (i === axis ? k*r : 0));
      surface([edge(a,-1), edge(a,1), edge(b,1), edge(b,-1)], color);
    }
  }
  function rim(x, y, z, radius) {
    return Array.from({length:16}, (_,i) => {
      const a = i * Math.PI / 8;
      return [x + radius * Math.cos(a), y, z + radius * Math.sin(a)];
    });
  }
  for (const [x,z,r] of [[-19,8.2,8.8],[24,7.4,8]]) {
    for (const s of [-1,1]) {
      const inner = 13.5*s, outer = 21.3*s;
      const a = rim(x,inner,z,r), b = rim(x,outer,z,r);
      for (let i = 0; i < 16; i++) {
        const j = (i+1)%16, k = (i+.5)*Math.PI/8;
        const v = Math.round(29+37*Math.max(0,.78*Math.sin(k)-.18*Math.cos(k)));
        surface([a[i],a[j],b[j],b[i]], ((v-3)<<16) | (v<<8) | (v+4));
      }
      for (const [y,normal] of [[inner,-s],[outer,s]]) {
        surface(rim(x,y,z,r),0x252c32);
        surface(rim(x,y+.08*normal,z,.65*r),0x87939a);
        surface(rim(x,y+.18*normal,z,.48*r),0x3b454c);
        surface(rim(x,y+.27*normal,z,.18*r),0xb6c1c6);
      }
      for (const dx of [-6,5]) rod([x+dx,s*6,6.5],[x,inner,7],.75,0x78858b);
    }
  }
  box(-29,32,-13,13,3,4.6,0x45515a,0x20282d);
  // Each station gives its length, half-width and shoulder height.
  const hull = [[-28,7.4,12],[-16,10.2,17],[-3,10.5,16],[10,8.6,13.3],[20,6.4,11.2],[36,2.7,6.8]];
  for (let i = 1; i < hull.length; i++) {
    const [x,w,z] = hull[i-1], [xx,ww,zz] = hull[i];
    for (const s of [-1,1]) {
      surface([[x,s*w,6],[xx,s*ww,5],[xx,s*ww,zz],[x,s*w,z]],0x323e46);
      surface([[x,s*(w+.1),z-.9],[xx,s*(ww+.1),zz-.9],[xx,s*(ww+.1),zz-3.6],[x,s*(w+.1),z-3.8]],0xf0f1ea);
      surface([[x,s*w,z],[xx,s*ww,zz],[xx,0,zz+1.55],[x,0,z+1.55]],s<0?0x7c8990:0x576670);
    }
    if (x>=10) surface([[x,-2.6,z+1.64],[xx,-1.7,zz+1.64],[xx,1.7,zz+1.64],[x,2.6,z+1.64]],0xff9e36);
  }
  for (const s of [-1,1]) {
    surface([[-17,s*9.1,7],[-5,s*12.1,7.4],[9,s*10.4,8.3],[13,s*8.8,9.5],[-3,s*10.7,10.1],[-14,s*10.2,9.4]],0xf89532);
    rod([-15,s*7,13],[-15,s*4,25],1.12,0x819098);
    rod([-15,s*4,25],[-22,s*6,14],.88,0x35434c);
    rod([-23,s*5,9],[-31,s*6,19],1.15,0x414e56);
  }
  rod([-15,-4,25],[-15,4,25],1.12,0xa5afb3);
  surface([[-14,-5,17.6],[-5,-6,17.9],[5,-4.1,15.6],[7,0,15.2],[5,4.1,15.6],[-5,6,17.9],[-14,5,17.6]],0x172027);
  box(-8,-1,-3.7,3.7,16.4,20.3,0xe8edeb,0x849098);
  box(-6,-.8,-3.8,3.8,17.6,18.6,0x69889a,0x273746);
  box(-35,-25,-16,16,17.5,20.2,0x46545e,0x243039);
  box(-35,-33,-16,16,20.2,21.1,0x819198,0x3f4c53);
  box(31,40,-18.5,18.5,3.1,5.2,0x72818a,0x263039);
  box(34.8,37,-18,18,5.2,5.9,0xa7b3b7,0x4a5860);
  for (const s of [-1,1]) {
    box(-35,-25,16.5*s-1,16.5*s+1,12.7,22.3,0x687780,0x303c46);
    box(31,40,18*s-.85,18*s+.85,3,7,0x57656e,0x27343e);
  }
  const number = ["1110010","0010110","1110010","0010010","1110111"];
  number.forEach((row,j) => Array.from(row).forEach((pixel,i) => {
    if (pixel !== "1") return;
    const x=-32.5+j*1.30, y=5.55-i*1.63, z=20.31;
    surface([[x,y,z],[x+1.29,y,z],[x+1.29,y-1.62,z],[x,y-1.62,z]],0xfffbed);
  }));
  return {vertices:Float32Array.from(vertices), faces};
}

export function createCarRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const {vertices, faces} = buildCar();
  const side = canvas.width, image = ctx.createImageData(side,side);
  const pixels = image.data, depth = new Float32Array(side*side);
  const projected = new Float32Array(vertices.length);
  const pitch = .76, sp = Math.sin(pitch), cp = Math.cos(pitch);
  // One cleared color/depth buffer per pose. A rear wheel or wing is occluded by its actual geometry.
  return function draw(heading) {
    pixels.fill(0);
    depth.fill(-Infinity);
    const yaw = Math.atan2(Math.sin(heading), Math.cos(heading)*sp);
    const c = Math.cos(yaw), s = Math.sin(yaw), scale = side*.0099;
    for (let i=0; i<vertices.length; i+=3) {
      const x=vertices[i], y=vertices[i+1], z=vertices[i+2], lateral=s*x+c*y;
      projected[i] = side*.50+scale*(c*x-s*y);
      projected[i+1] = side*.55+scale*(sp*lateral-cp*z);
      projected[i+2] = cp*lateral+sp*z;
    }
    for (const [va,vb,vc,color] of faces) {
      const a=va*3, b=vb*3, c=vc*3;
      const x=projected[a], y=projected[a+1], z=projected[a+2];
      const bx=projected[b]-x, by=projected[b+1]-y, bz=projected[b+2]-z;
      const cx=projected[c]-x, cy=projected[c+1]-y, cz=projected[c+2]-z;
      const area=bx*cy-by*cx;
      if (Math.abs(area)<.001) continue;
      const minX=Math.max(0,Math.floor(x+Math.min(0,bx,cx))), maxX=Math.min(side-1,Math.ceil(x+Math.max(0,bx,cx)));
      const minY=Math.max(0,Math.floor(y+Math.min(0,by,cy))), maxY=Math.min(side-1,Math.ceil(y+Math.max(0,by,cy)));
      const du=cy/area, dv=-by/area;
      for (let row=minY; row<=maxY; row++) {
        const dy=row+.5-y, dx=minX+.5-x;
        let u=dx*du-dy*cx/area, v=dx*dv+dy*bx/area;
        for (let col=minX; col<=maxX; col++,u+=du,v+=dv) {
          if (u<-.0001 || v<-.0001 || u+v>1.0001) continue;
          const i=row*side+col, h=z+u*bz+v*cz;
          if (h<depth[i]) continue;
          depth[i]=h;
          pixels[i*4]=color>>>16; pixels[i*4+1]=(color>>>8)&255; pixels[i*4+2]=color&255; pixels[i*4+3]=255;
        }
      }
    }
    ctx.putImageData(image,0,0);
  };
}
