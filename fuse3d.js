/* Last Fuse's 3D engine: plain WebGL2, no libraries, nothing to download.
   Every texture, gun and soldier is made here in code. The world's soft light (corners, tunnels, lamps) is worked
   out once while the map loads; the sun casts real shadows from the walls and, every frame, from the players.
   Used by fusematch.js:  const R = F3D.create(canvas);  await R.load(map, progress);  R.frame(scene, dt);
   Directions: x east, y up, z south. Yaw 0 looks north and grows clockwise. */
(function(){
'use strict';
const {sin, cos, sqrt, floor, ceil, min, max, abs, PI, hypot} = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
/* the same "random" numbers every time, so every screen builds the same town */
function seeded(n){ let s = n * 2654435761 >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- 4x4 matrices (column by column, as WebGL wants them) ---------- */
const M4 = {
  id: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
  mul(a, b, o = new Float32Array(16)){
    for(let c = 0; c < 4; c++) for(let r = 0; r < 4; r++) o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    return o;
  },
  move: (x, y, z) => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]),
  scale: (x, y, z) => new Float32Array([x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1]),
  rx(a){ const c = cos(a), s = sin(a); return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]); },
  ry(a){ const c = cos(a), s = sin(a); return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]); },
  rz(a){ const c = cos(a), s = sin(a); return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]); },
  all(...m){ return m.reduce((a, b) => M4.mul(a, b)); },
  persp(fov, asp, n, f){ const t = 1/Math.tan(fov/2); return new Float32Array([t/asp,0,0,0, 0,t,0,0, 0,0,(f+n)/(n-f),-1, 0,0,2*f*n/(n-f),0]); },
  ortho: (l, r, b, t, n, f) => new Float32Array([2/(r-l),0,0,0, 0,2/(t-b),0,0, 0,0,-2/(f-n),0, -(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]),
  inv(m){
    const o = new Float32Array(16), [a,b,c,d,e,f,g,h,i,j,k,l,n,p,q,r] = m;
    const A=a*f-b*e,B=a*g-c*e,C=a*h-d*e,D=b*g-c*f,E=b*h-d*f,F=c*h-d*g,G=i*p-j*n,H=i*q-k*n,I=i*r-l*n,J=j*q-k*p,K=j*r-l*p,L=k*r-l*q;
    let t = A*L-B*K+C*J+D*I-E*H+F*G; if(!t) return M4.id(); t = 1/t;
    o[0]=(f*L-g*K+h*J)*t;o[1]=(c*K-b*L-d*J)*t;o[2]=(p*F-q*E+r*D)*t;o[3]=(k*E-j*F-l*D)*t;o[4]=(g*I-e*L-h*H)*t;o[5]=(a*L-c*I+d*H)*t;o[6]=(q*C-n*F-r*B)*t;o[7]=(i*F-k*C+l*B)*t;
    o[8]=(e*K-f*I+h*G)*t;o[9]=(b*I-a*K-d*G)*t;o[10]=(n*E-p*C+r*A)*t;o[11]=(j*C-i*E-l*A)*t;o[12]=(f*H-e*J-g*G)*t;o[13]=(a*J-b*H+c*G)*t;o[14]=(p*B-n*D-q*A)*t;o[15]=(i*D-j*B+k*A)*t;
    return o;
  },
  at: (m, x, y, z) => [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]],
};
const norm = v => { const d = hypot(v[0], v[1], v[2]) || 1; return [v[0]/d, v[1]/d, v[2]/d]; };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/* a matrix at `o` whose -y axis points along d, with its front (-z) turned toward `front` */
function along(o, d, front){
  const y = norm([-d[0], -d[1], -d[2]]); let x = norm(cross(front, y)); const z = cross(x, y);
  return new Float32Array([x[0],x[1],x[2],0, y[0],y[1],y[2],0, z[0],z[1],z[2],0, o[0],o[1],o[2],1]);
}

/* ======================================================================
   WALLS: what's in the way (the same maths as fuse_maps.py on the server)
   ====================================================================== */
class World{
  constructor(map){
    this.map = map; this.w = map.w; this.h = map.h; this.x0 = map.x0; this.z0 = map.z0;
    this.list = map.boxes.map(b => ({a:[b[0], b[1], b[2]], b:[b[0]+b[3], b[1]+b[4], b[2]+b[5]], mat:b[6], tint:b[7], skin:b[8]}));
    this.cols = Array.from({length:map.w * map.h}, () => []);
    for(const q of this.list)
      for(let z = max(0, floor(q.a[2] - this.z0)); z < min(this.h, ceil(q.b[2] - this.z0)); z++)
        for(let x = max(0, floor(q.a[0] - this.x0)); x < min(this.w, ceil(q.b[0] - this.x0)); x++) this.cols[z*this.w + x].push(q);
  }
  /* distance to the first wall along a direction of length 1; `hit` (if given) gets the surface facing and material */
  ray(ox, oy, oz, dx, dy, dz, far, hit){
    let x = ox - this.x0, z = oz - this.z0, cx = floor(x), cz = floor(z), best = far, ax = -1, who = null;
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = 1/(dx || -1e-12), iy = 1/(dy || 1e-12), iz = 1/(dz || -1e-12);
    let tx = (cx + (sx > 0 ? 1 : 0) - x) * ix, tz = (cz + (sz > 0 ? 1 : 0) - z) * iz; const ux = abs(ix), uz = abs(iz);
    if(dy < 0){ const t = -oy * iy; if(t >= 0 && t < best){ best = t; ax = 1; } }
    while(cx >= 0 && cz >= 0 && cx < this.w && cz < this.h){
      for(const q of this.cols[cz*this.w + cx]){
        let a = (q.a[0]-ox)*ix, b = (q.b[0]-ox)*ix, k = 0, t; if(a > b){ t = a; a = b; b = t; }
        let c = (q.a[1]-oy)*iy, d = (q.b[1]-oy)*iy; if(c > d){ t = c; c = d; d = t; } if(c > a){ a = c; k = 1; } if(d < b) b = d;
        c = (q.a[2]-oz)*iz; d = (q.b[2]-oz)*iz; if(c > d){ t = c; c = d; d = t; } if(c > a){ a = c; k = 2; } if(d < b) b = d;
        if(a <= b && b > 0){ t = a > 0 ? a : 0; if(t < best){ best = t; ax = k; who = q; } }
      }
      if(tx < tz){ if(tx > best) break; cx += sx; tx += ux; }else{ if(tz > best) break; cz += sz; tz += uz; }
    }
    if(hit){ hit.n = ax === 0 ? [-sx, 0, 0] : ax === 1 ? [0, dy > 0 ? -1 : 1, 0] : [0, 0, -sz]; hit.mat = who ? who.mat : -1; hit.any = ax >= 0; }
    return best;
  }
  clear(ax, ay, az, bx, by, bz){ const dx = bx-ax, dy = by-ay, dz = bz-az, d = hypot(dx, dy, dz); return d < .01 || this.ray(ax, ay, az, dx/d, dy/d, dz/d, d) >= d - .02; }
  solid(x, y, z){
    const cx = floor(x - this.x0), cz = floor(z - this.z0); if(cx < 0 || cz < 0 || cx >= this.w || cz >= this.h) return true;
    for(const q of this.cols[cz*this.w + cx]) if(q.a[0] < x && x < q.b[0] && q.a[1] < y && y < q.b[1] && q.a[2] < z && z < q.b[2]) return true;
    return false;
  }
  /* every wall box touching a body of half-width r between y and y+h */
  touching(x, y, z, r, h){
    const out = [];
    for(let cz = max(0, floor(z-r-this.z0)); cz <= min(this.h-1, floor(z+r-this.z0)); cz++) for(let cx = max(0, floor(x-r-this.x0)); cx <= min(this.w-1, floor(x+r-this.x0)); cx++)
      for(const q of this.cols[cz*this.w + cx]) if(x+r > q.a[0] && x-r < q.b[0] && z+r > q.a[2] && z-r < q.b[2] && y+h > q.a[1] && y < q.b[1]) out.push(q);
    return out;
  }
}

/* ======================================================================
   TEXTURES, painted in code: colour + shininess, and bumps
   ====================================================================== */
const LAYERS = ["plaster","brick","stone","wood","metal","concrete","sand","asphalt","sheet","tile","window","door", ...FWorlds.LAYERS, "flat"], LI = Object.fromEntries(LAYERS.map((k, i) => [k, i]));
const TILE = [4, 2, 2, 1, 2, 4, 4, 5, 2, 2, 1, 1, ...FWorlds.LAYERS.map(k => FWorlds.SIZE[k]), 1];   // metres one picture covers
const {THEME, TINT} = FWorlds;
function paintTextures(S){
  const N = S*S, R = seeded(7);
  function noise(cells, oct){   // soft random clouds that repeat without a seam
    const out = new Float32Array(N); let amp = 1, sum = 0;
    for(let o = 0; o < oct; o++, cells *= 2, amp *= .5){
      const g = Float32Array.from({length:cells*cells}, R), st = cells/S; sum += amp;
      for(let y = 0; y < S; y++){
        const v = y*st, y0 = floor(v), fy = v-y0, ky = fy*fy*(3-2*fy), a = y0 % cells * cells, b = (y0+1) % cells * cells;
        for(let x = 0; x < S; x++){ const u = x*st, x0 = floor(u), fx = u-x0, kx = fx*fx*(3-2*fx), c = x0 % cells, d = (x0+1) % cells;
          const p = g[a+c], q = g[b+c]; out[y*S+x] += amp * mix(p + (g[a+d]-p)*kx, q + (g[b+d]-q)*kx, ky); }
      }
    }
    for(let i = 0; i < N; i++) out[i] /= sum; return out;
  }
  const big = noise(4, 5), midn = noise(16, 4), fine = noise(64, 2), alb = new Uint8Array(N*4*LAYERS.length), nrm = new Uint8Array(N*4*LAYERS.length);
  const H = new Float32Array(N), step = (a, b, x) => { x = clamp((x-a)/(b-a), 0, 1); return x*x*(3-2*x); };
  const edge = (u, w) => step(0, w, min(u, 1-u));   // 0 at the rim of a cell, 1 inside
  const paint = {
    plaster(u, v, i){ const b = big[i], m = midn[i], f = fine[i], patch = step(.60, .66, b); const c = .80 + (b-.5)*.26 + (m-.5)*.10 + (f-.5)*.06 - patch*.05;
      return [c, c*.985, c*.96, .85, .5 + (m-.5)*.16 + (f-.5)*.10 - patch*.10]; },
    brick(u, v, i){ const row = floor(v*8), uu = (u*4 + (row&1)*.5) % 1, vv = (v*8) % 1, id = (floor(u*4 + (row&1)*.5) % 4 + row*7) * 12.9898, r = abs(sin(id)*43758.5) % 1, e = edge(uu, .07) * edge(vv, .13);
      const c = .5 + r*.22 + (fine[i]-.5)*.2 + (midn[i]-.5)*.2; return [mix(.62, c*1.12, e), mix(.58, c*.72, e), mix(.52, c*.56, e), .88, e*(.7 + r*.2) + (fine[i]-.5)*.3]; },
    stone(u, v, i){ const row = floor(v*2), uu = (u*2 + (row&1)*.5) % 1, vv = (v*2) % 1, r = abs(sin((floor(u*2+(row&1)*.5)%2 + row*3+1)*78.2)*437.5) % 1, e = edge(uu, .03) * edge(vv, .03);
      const c = (.62 + r*.1 + (big[i]-.5)*.25 + (fine[i]-.5)*.12) * mix(.55, 1, e); return [c, c*.97, c*.91, .8, e*.7 + (midn[i]-.5)*.5 + (fine[i]-.5)*.2]; },
    wood(u, v, i){ const fr = min(u, 1-u, v, 1-v) < .11, dg = !fr && abs(u-v) < .075, pl = (v*6) % 1, along = fr ? (min(u, 1-u) < .11 ? u : v) : dg ? u-v : v, g = noiseLine(fr && min(u, 1-u) < .11 ? v : u, along);
      const gap = fr || dg ? 1 : edge(pl, .07), rim = fr ? step(0, .012, abs(min(u, 1-u, v, 1-v)-.11)) : dg ? step(0, .012, .075-abs(u-v)) : 1;
      const nail = fr && hypot((u*4%1)-.5, min(v, 1-v)*9-.5) < .11 || fr && hypot((v*4%1)-.5, min(u, 1-u)*9-.5) < .11;
      let c = (.52 + (g-.5)*.34 + (fr || dg ? .1 : 0) + (abs(sin(floor(v*6)*9.1+1)*91.7)%1-.5)*.1*(fr || dg ? 0 : 1)) * mix(.35, 1, gap*rim); if(nail) c *= .45;
      return [c*1.12, c*.84, c*.53, .75, (fr || dg ? .85 : .5) * mix(.3, 1, gap) + (g-.5)*.25 - (1-rim)*.3]; },
    metal(u, v, i){ const w = (u*8) % 1, h = step(.12, .3, w) * step(.88, .7, w), rust = step(.6, .75, big[i]*.6 + midn[i]*.45), c = .74 + (fine[i]-.5)*.08 - rust*.2 + h*.05 - step(.55, .75, midn[i])*.06;
      return [c + rust*.02, c - rust*.16, c - rust*.24, mix(.42, .85, rust), h*.9 + (fine[i]-.5)*.05]; },
    concrete(u, v, i){ const seam = edge(u*2%1, .012) * edge(v*2%1, .012), hole = hypot((u*2%1-.5)*2, (v*2%1-.5)*2), dot = step(.03, .045, hypot(abs(u*2%1-.5)-.3, abs(v*2%1-.5)-.3));
      const c = (.58 + (big[i]-.5)*.3 + (fine[i]-.5)*.13 - step(.6, .7, big[i])*.07) * mix(.6, 1, seam) * mix(.55, 1, dot); return [c, c*.99, c*.965, .8, .6*seam*dot + (fine[i]-.5)*.35 + (midn[i]-.5)*.25]; },
    sand(u, v, i){ const peb = step(.66, .76, fine[i]), c = .63 + (big[i]-.5)*.3 + (midn[i]-.5)*.18 + (fine[i]-.5)*.14 + peb*.06; return [c*1.06, c*.92, c*.70, .95, (midn[i]-.5)*.9 + fine[i]*.5 + peb*.3]; },
    asphalt(u, v, i){ const crack = step(.01, 0, abs(midn[i]-.5)) * step(.52, .64, big[i]), c = .47 + (big[i]-.5)*.12 + (fine[i]-.5)*.11 - crack*.12; return [c, c*1.0, c*1.03, .88 - step(.6, .72, big[i])*.2, fine[i]*.32 - crack*.6]; },
    sheet(u, v, i){ const w = .5 + .5*cos(u*24*PI), c = .66 + (big[i]-.5)*.16 + w*.05 - step(.985, 1, 1-min(v, 1-v))*.2; return [c, c*1.01, c*1.03, .5, w*.55]; },
    tile(u, v, i){ const e = edge(u*2%1, .02) * edge(v*2%1, .02), c = (.7 + (big[i]-.5)*.18 + (fine[i]-.5)*.1) * mix(.6, 1, e); return [c, c*.97, c*.92, .7, e*.6 + (fine[i]-.5)*.2]; },
    window(u, v, i){ const fr = min(u, 1-u) < .09 || min(v, 1-v) < .07, bar = abs(u-.5) < .025 || abs(v-.42) < .02; if(fr || bar){ const c = .42 + (fine[i]-.5)*.12; return [c*1.05, c*.95, c*.82, .7, .9]; }
      const g = .10 + v*.16 + (big[i]-.5)*.1; return [g*.75, g*.95, g*1.2, .08, .3]; },
    door(u, v, i){ const fr = min(u, 1-u) < .08 || v > .95, p = edge(clamp((u-.14)/.72, 0, 1), .06) * edge(clamp((v*2%1-.08)/.84, 0, 1), .05), c = .4 + (noiseLine(v, u)-.5)*.16, k = hypot((u-.82)*2, (v-.48)*4) < .07; return k ? [.7, .62, .4, .3, 1] : [c*(fr ? 1 : .75), c*(fr ? .95 : .9), c*(fr ? .85 : .78), .65, fr ? .9 : .35 + p*.35]; },
  };
  function noiseLine(a, b){ const x = floor(((b*6 % 1)+1) % 1 * (S-1)), y = floor(((a*.7 % 1)+1) % 1 * (S-1)); return midn[y*S + x]*.55 + big[(y>>1)*S + x]*.45; }
  Object.assign(paint, FWorlds.paints({edge, step, big, midn, fine, S}), {flat:() => [1, 1, 1, .62, .5]});
  LAYERS.forEach((name, L) => {
    const f = paint[name], o = L*N*4;
    for(let y = 0; y < S; y++) for(let x = 0; x < S; x++){ const i = y*S+x, c = f(x/S, y/S, i), p = o + i*4; alb[p] = clamp(c[0], 0, 1)*255; alb[p+1] = clamp(c[1], 0, 1)*255; alb[p+2] = clamp(c[2], 0, 1)*255; alb[p+3] = c[3]*255; H[i] = c[4]; }
    const k = S/512 * (name === "sand" || name === "asphalt" ? 1.6 : 2.6);
    for(let y = 0; y < S; y++) for(let x = 0; x < S; x++){ const i = y*S+x, dx = (H[y*S+(x+1)%S] - H[y*S+(x+S-1)%S])*k, dy = (H[(y+1)%S*S+x] - H[(y+S-1)%S*S+x])*k, d = sqrt(dx*dx+dy*dy+1), p = o + i*4;
      nrm[p] = (-dx/d*.5+.5)*255; nrm[p+1] = (-dy/d*.5+.5)*255; nrm[p+2] = big[i]*255; nrm[p+3] = 255; }
  });
  return {alb, nrm};
}
/* small pictures for smoke, sparks, bullet marks and the painted site letters */
const SPR = {soft:0, puff:1, flash:2, hole:3, scorch:4, A:5, B:6, drop:7};
function paintSprites(){
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"), R = seeded(3);
  const cell = (i, f) => { g.save(); g.translate(i%4*256, floor(i/4)*256); g.beginPath(); g.rect(2, 2, 252, 252); g.clip(); g.translate(128, 128); f(); g.restore(); };
  const blob = (x, y, r, a, col = "255,255,255") => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.5, `rgba(${col},${a*.55})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x-r, y-r, 2*r, 2*r); };
  cell(0, () => blob(0, 0, 124, 1));
  cell(1, () => { for(let i = 0; i < 46; i++){ const a = R()*6.28, d = R()*68; blob(cos(a)*d, sin(a)*d, 22+R()*34, .2); } });
  cell(2, () => { blob(0, 0, 70, 1); g.fillStyle = "#fff"; for(let i = 0; i < 9; i++){ g.rotate(.7+R()*.12); g.beginPath(); g.moveTo(0, -9); g.lineTo(60+R()*58, 0); g.lineTo(0, 9); g.fill(); } });
  cell(3, () => { blob(0, 0, 100, .5, "210,205,195"); blob(0, 0, 60, .8, "40,36,32"); g.fillStyle = "rgba(10,8,8,.95)"; g.beginPath(); for(let i = 0; i < 12; i++){ const r = 24+R()*13; g.lineTo(cos(i*.52)*r, sin(i*.52)*r); } g.fill(); });
  cell(4, () => { for(let i = 0; i < 40; i++){ const a = R()*6.28, d = R()*R()*88; blob(cos(a)*d, sin(a)*d, 18+R()*30, .28, "18,15,12"); } });
  for(const [i, t] of [[5, "A"], [6, "B"]]) cell(i, () => { g.strokeStyle = g.fillStyle = "rgba(255,255,255,.95)"; g.lineWidth = 13; g.beginPath(); g.arc(0, 0, 108, 0, 7); g.stroke(); g.font = "900 156px Arial,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 0, 10); g.globalCompositeOperation = "destination-out"; for(let k = 0; k < 90; k++) blob((R()-.5)*230, (R()-.5)*230, 3+R()*11, .5); });
  cell(7, () => { for(let i = 0; i < 14; i++){ const a = R()*6.28, d = R()*60; blob(cos(a)*d, sin(a)*d, 10+R()*22, .8); } });
  return c;
}

/* ======================================================================
   MODELS: rounded boxes, tubes and balls put together
   ====================================================================== */
class Mesher{
  constructor(){ this.v = []; this.i = []; this.m = M4.id(); this.bone = 0; this.look = [[.5,.5,.5], .6, 0, 0]; }
  /* colour, roughness, metal, how much of the team colour */
  paint(col, rough = .6, metal = 0, team = 0){ this.look = [col, rough, metal, team]; return this; }
  vert(p, n){ const m = this.m, q = M4.at(m, ...p), a = norm([m[0]*n[0]+m[4]*n[1]+m[8]*n[2], m[1]*n[0]+m[5]*n[1]+m[9]*n[2], m[2]*n[0]+m[6]*n[1]+m[10]*n[2]]), [c, r, k, t] = this.look; this.v.push(...q, ...a, ...c, t, r, k, this.bone); return this.v.length/13 - 1; }
  /* a box (centre, size) with rounded edges, optionally narrower at its far (-z) or lower (-y) end */
  box(x, y, z, w, h, d, r = .006, o = {}){
    const s = [w/2, h/2, d/2]; r = min(r, s[0]*.98, s[1]*.98, s[2]*.98); const keep = this.m; let t = M4.move(x, y, z); if(o.ry) t = M4.mul(t, M4.ry(o.ry)); if(o.rx) t = M4.mul(t, M4.rx(o.rx)); if(o.rz) t = M4.mul(t, M4.rz(o.rz)); this.m = M4.mul(keep, t);
    for(let ax = 0; ax < 3; ax++) for(const sg of [-1, 1]){
      const u = (ax+1)%3, v = (ax+2)%3, cu = [-s[u], -s[u]+r, s[u]-r, s[u]], cv = [-s[v], -s[v]+r, s[v]-r, s[v]], id = [];
      for(let a = 0; a < 4; a++) for(let b = 0; b < 4; b++){
        const p = [0,0,0]; p[ax] = sg*s[ax]; p[u] = cu[a]; p[v] = cv[b]; const q = p.map((e, k) => clamp(e, -s[k]+r, s[k]-r)), n = norm([p[0]-q[0], p[1]-q[1], p[2]-q[2]]), e = [q[0]+n[0]*r, q[1]+n[1]*r, q[2]+n[2]*r];
        if(o.front){ const k = mix(1, o.front, clamp(.5 - e[2]/d, 0, 1)); e[0] *= k; e[1] *= k; } if(o.foot){ const k = mix(1, o.foot, clamp(.5 - e[1]/h, 0, 1)); e[0] *= k; e[2] *= k; }
        id.push(this.vert(e, n));
      }
      for(let a = 0; a < 3; a++) for(let b = 0; b < 3; b++){ const k = a*4+b; sg > 0 ? this.i.push(id[k], id[k+4], id[k+5], id[k], id[k+5], id[k+1]) : this.i.push(id[k], id[k+5], id[k+4], id[k], id[k+1], id[k+5]); }
    }
    this.m = keep; return this;
  }
  /* a tube along z from z0 (radius r0) to z1 (radius r1) */
  tube(x, y, z0, z1, r0, r1 = r0, n = 12, o = {}){
    const keep = this.m; let t = M4.move(x, y, 0); if(o.up) t = M4.mul(M4.move(x, 0, y), M4.rx(-PI/2)); this.m = M4.mul(keep, t); if(z1 < z0){ [z0, z1] = [z1, z0]; [r0, r1] = [r1, r0]; }
    const k = (r0-r1)/(z1-z0 || 1), a = [], b = [];
    for(let i = 0; i <= n; i++){ const c = cos(i/n*2*PI), s = sin(i/n*2*PI); a.push(this.vert([c*r0, s*r0, z0], [c, s, k])); b.push(this.vert([c*r1, s*r1, z1], [c, s, k])); }
    for(let i = 0; i < n; i++) this.i.push(a[i], a[i+1], b[i+1], a[i], b[i+1], b[i]);
    for(const [z, r, s] of [[z0, r0, -1], [z1, r1, 1]]) if(r > 0 && !o.open){ const c = this.vert([0, 0, z], [0, 0, s]), e = []; for(let i = 0; i <= n; i++) e.push(this.vert([cos(i/n*2*PI)*r, sin(i/n*2*PI)*r, z], [0, 0, s])); for(let i = 0; i < n; i++) s > 0 ? this.i.push(c, e[i], e[i+1]) : this.i.push(c, e[i+1], e[i]); }
    this.m = keep; return this;
  }
  /* a ball stretched to rx, ry, rz; `from` keeps only the part above that height (-1..1) */
  ball(x, y, z, rx, ry, rz, from = -1, n = 14){
    const rows = 9, id = [], t0 = Math.asin(from);
    for(let a = 0; a <= rows; a++) for(let b = 0; b <= n; b++){ const t = mix(t0, PI/2, a/rows), p = b/n*2*PI, q = [cos(t)*cos(p), sin(t), cos(t)*sin(p)]; id.push(this.vert([x+q[0]*rx, y+q[1]*ry, z+q[2]*rz], norm([q[0]/rx, q[1]/ry, q[2]/rz]))); }
    for(let a = 0; a < rows; a++) for(let b = 0; b < n; b++){ const k = a*(n+1)+b; this.i.push(id[k], id[k+n+1], id[k+n+2], id[k], id[k+n+2], id[k+1]); }
    return this;
  }
  /* one flat four-sided face, turned to look along n; r (optional) rounds it across its first edge */
  face(a, b, c, d, n, r){ const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]]; let f = norm(cross(u, v)); const ok = f[0]*n[0]+f[1]*n[1]+f[2]*n[2] > 0; if(!ok) f = f.map(q => -q); const N = r ? [r[0], r[1], r[1], r[0]].map(q => norm([q[0], q[1], 0])) : [f, f, f, f], id = [a, b, c, d].map((p, i) => this.vert(p, N[i])); ok ? this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]) : this.i.push(id[0], id[2], id[1], id[0], id[3], id[2]); return this; }
  on(bone){ this.bone = bone; return this; }
}
const INK = [.022,.023,.026], GUN = [.05,.053,.06], STEEL = [.42,.43,.45], TAN = [.24,.17,.095], OLIVE = [.075,.09,.045], SKIN = [.45,.27,.18], CLOTH = [.085,.088,.075], VEST = [.035,.038,.04], LEATHER = [.06,.038,.025], GLOVE = [.035,.036,.04];
/* Guns point north (-z); 0,0,0 is the top of the grip. Moving parts: 1 = magazine, 2 = bolt, slide or pump.
   m: muzzle · h: left hand · s: height of the sights · at: where it sits on screen */
const WOOD = [.165,.060,.020], BLUED = [.035,.037,.042], POLY = [.028,.029,.031], GREEN = [.085,.105,.05];
const GUNS = {
  ak47: {m:[0,.045,-.735], h:[0,.005,-.36], s:.1085, at:[.122,-.162,-.45], mag:[0,-.07,-.14], make(b){
    /* stamped receiver, ribbed dust cover, selector lever */
    b.paint(BLUED, .42, .85).box(0,.026,-.095,.042,.062,.285,.004).box(0,.062,-.075,.040,.034,.24,.012); for(let i = 0; i < 5; i++) b.box(0,.076,-.165+i*.04,.0405,.022,.006,.009);
    b.paint(STEEL, .4, .9).box(.0225,.034,-.06,.003,.008,.13,.001,{rx:.04}).box(.0225,.028,.0,.004,.016,.016,.002); b.paint(BLUED, .5, .8); for(const z of [-.2,-.16,.03]) b.ball(.0212,.012,z,.0035,.0035,.0035).ball(-.0212,.012,z,.0035,.0035,.0035);
    /* wooden handguards with a gas tube above the barrel */
    b.paint(WOOD, .42).box(0,.026,-.355,.047,.042,.19,.015).box(0,.071,-.345,.034,.030,.155,.014); b.paint([.16,.06,.02], .6).box(0,.026,-.315,.0478,.012,.075,.004).box(0,.026,-.395,.0478,.012,.05,.004);
    b.paint(BLUED, .38, .9).box(0,.034,-.256,.049,.054,.016,.005).box(0,.034,-.456,.046,.05,.014,.005).tube(0,.071,-.42,-.50,.0105).box(0,.058,-.512,.021,.044,.034,.005).tube(0,.045,-.24,-.69,.0082);
    b.box(0,.056,-.645,.018,.036,.024,.004).box(0,.083,-.645,.0035,.036,.0035,.0008).box(-.0105,.088,-.645,.003,.034,.014,.0012).box(.0105,.088,-.645,.003,.034,.014,.0012).tube(0,.045,-.685,-.735,.0112).box(0,.0555,-.722,.014,.006,.026,.002).tube(0,.022,-.47,-.68,.0028);
    /* rear sight: a block with a notched leaf */
    b.box(0,.082,-.222,.026,.018,.05,.004).box(0,.096,-.2,.018,.008,.055,.002,{rx:.05}).box(-.0068,.1055,-.176,.0062,.0085,.004,.0006).box(.0068,.1055,-.176,.0062,.0085,.004,.0006);
    /* stock, grip and trigger */
    b.paint(WOOD, .42).box(0,.018,.115,.034,.052,.13,.013,{rx:.12}).box(0,-.006,.235,.036,.098,.17,.014,{rx:.13}).paint(BLUED,.5,.8).box(0,-.018,.322,.037,.112,.008,.003,{rx:.13}).paint([.13,.047,.018], .5).box(0,-.062,.022,.031,.112,.044,.013,{rx:-.32});
    b.paint(BLUED, .45, .8).box(0,-.028,-.045,.012,.004,.085,.0015).box(0,-.016,-.088,.012,.026,.004,.0015).box(0,-.012,-.03,.006,.028,.006,.002,{rx:.25});
    /* the curved magazine and the charging handle */
    b.on(1).paint([.05,.052,.058], .38, .85); for(let i = 0; i < 6; i++){ const a = .05+i*.105, y = -.018-i*.0335, z = -.134-i*i*.0036; b.box(0,y,z,.026,.042,.066,.004,{rx:a}); if(i < 5) b.box(0,y,z+.004,.0285,.036,.012,.002,{rx:a}).box(0,y,z-.018,.0285,.036,.008,.002,{rx:a}); }
    b.on(2).paint(STEEL, .28, 1).box(.022,.056,-.115,.004,.015,.09,.001).tube(.034,.056,-.158,-.146,.0065).box(.029,.056,-.152,.016,.007,.01,.002).on(0); }},
  m4a1: {m:[0,.045,-.70], h:[0,.0,-.35], s:.1225, at:[.120,-.170,-.45], mag:[0,-.07,-.125], make(b){
    b.paint(POLY, .5, .55).box(0,.05,-.09,.040,.046,.23,.008).box(0,.016,-.065,.036,.036,.19,.007).box(0,.004,-.125,.034,.05,.075,.006); b.paint(INK,.5,.6).box(0,.078,-.09,.021,.010,.225,.002); for(let i = 0; i < 12; i++) b.box(0,.0845,-.194+i*.019,.0212,.005,.0095,.001);
    /* round ribbed handguard, front sight tower, short thin barrel and birdcage */
    b.paint(POLY, .7).tube(0,.047,-.215,-.405,.0285,.0255,16); for(let i = 0; i < 9; i++) b.tube(0,.047,-.232-i*.0195,-.238-i*.0195,.0302-i*.0003,.0302-i*.0003,16); b.paint(GUN,.4,.9).tube(0,.047,-.203,-.216,.031,.031,16).tube(0,.047,-.404,-.411,.027,.027,16).tube(0,.045,-.40,-.655,.0078).tube(0,.045,-.5,-.52,.0105).tube(0,.045,-.655,-.70,.0112);
    b.box(0,.062,-.462,.015,.05,.022,.003).box(0,.088,-.462,.012,.022,.012,.003).box(-.0075,.103,-.462,.0025,.02,.012,.001).box(.0075,.103,-.462,.0025,.02,.012,.001).tube(0,.070,-.41,-.46,.004); b.paint(INK,.4,.4); for(const a of [-1, 0, 1]) b.box(a*.0085,.054,-.682,.0022,.008,.026,.0008);
    /* six-position stock on its tube, grip, trigger guard */
    b.paint(GUN,.45,.8).tube(0,.044,.03,.215,.0135).paint(POLY,.7).box(0,.038,.185,.034,.05,.13,.01).box(0,-.012,.215,.024,.07,.055,.008,{rx:.22}).box(0,.008,.255,.036,.115,.016,.006).box(0,-.056,.022,.030,.108,.042,.013,{rx:-.36}).paint(GUN,.5,.7).box(0,-.03,-.035,.012,.004,.075,.0015).box(0,-.014,-.028,.006,.026,.006,.002,{rx:.2});
    b.paint(STEEL,.5,.8).box(.0205,.052,-.115,.002,.016,.055,.0008).paint(GUN,.5,.7).box(.0225,.05,-.045,.008,.014,.018,.004).box(0,.066,.03,.034,.008,.012,.003);
    /* an open red-dot sight */
    b.paint(INK, .35, .6).box(0,.0915,-.115,.036,.010,.052,.003).box(-.0215,.121,-.12,.0032,.048,.03,.0014).box(.0215,.121,-.12,.0032,.048,.03,.0014).box(0,.1455,-.12,.046,.0034,.03,.0014).box(.027,.106,-.115,.009,.014,.02,.004);
    b.on(1).paint([.05,.052,.055], .6, .4); for(let i = 0; i < 4; i++) b.box(0,-.032-i*.036,-.125-i*i*.0032,.0235,.042,.058,.004,{rx:.03+i*.07}); for(let i = 0; i < 3; i++) b.box(0,-.05-i*.036,-.126-i*i*.004-i*.002,.0255,.03,.009,.002,{rx:.05+i*.07}); b.on(2).paint(STEEL,.3,1).box(.0195,.052,-.115,.003,.013,.05,.001).on(0); }},
  mp5: {m:[0,.04,-.47], h:[0,.0,-.27], s:.0965, at:[.108,-.148,-.40], mag:[0,-.07,-.14], make(b){
    b.paint(BLUED, .45, .8).box(0,.045,-.10,.039,.052,.33,.017).box(0,.008,-.13,.028,.036,.09,.006).tube(0,.070,-.20,-.375,.0098).paint(INK,.5,.6).tube(0,.04,-.36,-.43,.0085).tube(0,.04,-.425,-.47,.0118);
    b.paint(POLY,.75).box(0,.022,-.292,.045,.050,.165,.017); for(let i = 0; i < 6; i++) b.box(0,.012,-.232-i*.022,.0462,.026,.007,.003); b.box(0,-.004,-.02,.034,.044,.115,.009).box(0,-.062,.018,.031,.104,.044,.013,{rx:-.3}).box(0,-.035,-.055,.012,.004,.06,.0015).box(0,-.018,-.083,.012,.034,.004,.0015).paint(GUN,.5,.7).box(0,-.018,-.045,.006,.026,.006,.002,{rx:.2});
    /* drum rear sight, hooded front ring, fixed stock */
    b.paint(BLUED,.45,.8).box(0,.078,-.0,.021,.018,.03,.004).box(-.0095,.094,.0,.0042,.02,.014,.001).box(.0095,.094,.0,.0042,.02,.014,.001).box(0,.078,-.372,.016,.022,.014,.003).box(0,.0885,-.372,.0026,.016,.003,.0006).box(-.0125,.098,-.372,.0026,.024,.011,.001).box(.0125,.098,-.372,.0026,.024,.011,.001).box(0,.1105,-.372,.0245,.0026,.011,.001);
    b.paint(POLY,.7).box(0,.038,.095,.032,.05,.07,.01).box(0,.016,.2,.030,.082,.17,.014,{rx:.1}).paint(INK,.9).box(0,.002,.287,.033,.108,.012,.005,{rx:.05});
    b.on(1).paint([.055,.057,.062], .4, .8); for(let i = 0; i < 5; i++) b.box(0,-.028-i*.034,-.138-i*i*.0022,.0215,.040,.037,.004,{rx:.04+i*.05}); b.on(2).paint(STEEL,.3,1).box(-.017,.070,-.30,.018,.010,.013,.003).on(0); }},
  nova: {m:[0,.052,-.735], h:[0,.012,-.37], s:.092, at:[.122,-.162,-.45], mag:[0,-.02,-.3], make(b){
    /* one-piece polymer body, ribbed pump, long barrel over the shell tube */
    b.paint(POLY,.6,.25).box(0,.036,-.09,.044,.078,.27,.017).box(0,.0,-.07,.036,.04,.16,.012).box(0,.022,.075,.036,.055,.11,.015,{rx:.12}).box(0,-.01,.205,.038,.088,.2,.018,{rx:.13}).box(0,-.056,.03,.033,.09,.05,.015,{rx:-.45}).paint(INK,.95).box(0,-.024,.31,.040,.115,.020,.007,{rx:.08});
    b.paint(BLUED,.35,.9).tube(0,.052,-.22,-.735,.0132,.0125,16).tube(0,.022,-.22,-.61,.0128).tube(0,.022,-.605,-.63,.0145,.012).box(0,.038,-.59,.02,.052,.014,.004).box(0,.068,-.44,.007,.005,.5,.001); b.paint([.9,.12,.05],.4).tube(0,.0775,-.705,-.728,.0026).paint(BLUED,.4,.8).box(0,.0745,-.717,.005,.004,.024,.001);
    b.box(0,.078,-.1,.014,.006,.12,.002).box(-.0065,.088,-.05,.005,.012,.006,.001).box(.0065,.088,-.05,.005,.012,.006,.001).paint(INK,.5,.5).box(0,-.026,-.03,.012,.005,.08,.0015).box(0,-.012,-.025,.006,.024,.006,.002,{rx:.2}).paint(STEEL,.45,.9).box(.0215,.045,-.125,.003,.022,.075,.001);
    b.on(2).paint([.04,.041,.044],.75).box(0,.022,-.385,.048,.048,.19,.017); b.paint(INK,.8); for(let i = 0; i < 8; i++) b.box(0,.02,-.46+i*.0215,.0498,.044,.009,.013); b.on(0); }},
  awp: {m:[0,.05,-.99], h:[0,-.005,-.33], s:.135, at:[.112,-.168,-.42], mag:[0,-.05,-.15], make(b){
    /* the green thumbhole stock */
    b.paint(GREEN,.72).box(0,.012,-.19,.052,.062,.50,.013).box(0,-.012,-.14,.046,.03,.24,.01).box(0,.022,.085,.042,.055,.12,.012).box(0,-.058,.022,.038,.105,.05,.014,{rx:-.2}).box(0,-.082,.12,.034,.022,.19,.009,{rx:-.1}).box(0,-.018,.255,.044,.135,.115,.014).box(0,.047,.205,.040,.050,.20,.012).paint(INK,.9).box(0,-.018,.322,.045,.14,.022,.007);
    b.paint([.05,.062,.03],.8); for(const x of [-.0265,.0265]) b.box(x,.012,-.3,.003,.022,.16,.001).box(x,.012,-.12,.003,.03,.1,.001);
    /* heavy fluted barrel, big muzzle brake, long scope */
    b.paint(GUN,.35,.9).box(0,.05,-.11,.036,.034,.27,.010).tube(0,.05,-.24,-.91,.0145,.0115,14).tube(0,.05,-.90,-.99,.0185,.0185,14); for(const z of [-.925,-.95,-.972]) b.box(0,.05,z,.046,.016,.010,.003);
    b.paint(INK,.3,.6).tube(0,.135,-.24,.06,.0155,.0155,16).tube(0,.135,-.36,-.24,.029,.0155,16).tube(0,.135,.06,.13,.0155,.0225,16).tube(0,.135,-.365,-.35,.031,.031,16).box(0,.096,-.19,.022,.056,.024,.004).box(0,.096,.0,.022,.056,.024,.004).tube(0,.163,-.105,-.07,.0115).box(.024,.135,-.088,.02,.02,.02,.006).paint([.10,.16,.3],.05,.5).tube(0,.135,-.3665,-.362,.0275,.0275,16).tube(0,.135,.129,.133,.0195,.0195,16);
    b.paint(INK,.5,.6).box(.02,-.03,-.41,.009,.012,.2,.003,{ry:-.03}).box(-.02,-.03,-.41,.009,.012,.2,.003,{ry:.03}).box(0,-.038,-.04,.012,.004,.075,.0015);
    b.on(1).paint(INK,.5,.4).box(0,-.045,-.15,.030,.065,.09,.006).on(2).paint(STEEL,.25,1).tube(.022,.053,-.03,.045,.0068).box(.042,.036,.028,.042,.009,.009,.003,{rz:-.5}).ball(.062,.024,.028,.0125,.0125,.0125).on(0); }},
  glock: {m:[0,.044,-.185], h:[-.012,-.05,.0], s:.0685, at:[.09,-.12,-.44], mag:[0,-.09,.02], make(b){
    /* polymer frame with a rail and a square trigger guard, blocky slide */
    b.paint(POLY,.7).box(0,.012,-.068,.027,.026,.185,.005).box(0,-.05,.02,.0295,.106,.047,.011,{rx:-.3}).box(0,-.026,-.052,.012,.004,.062,.0015).box(0,-.010,-.083,.012,.034,.0045,.0015).box(0,-.006,.030,.024,.018,.026,.006); for(let i = 0; i < 4; i++) b.box(0,-.05-i*.016+.024,-.006+i*.005-.001,.024,.006,.006,.002); b.paint(INK,.5).box(0,-.008,-.040,.006,.024,.006,.002,{rx:.25}).box(0,-.002,-.12,.020,.004,.05,.001);
    b.on(2).paint([.045,.047,.052],.38,.85).box(0,.042,-.078,.0275,.034,.20,.004); b.paint(INK,.5,.6); for(let i = 0; i < 7; i++) b.box(0,.040,.012-i*.0068,.0284,.026,.0024,.0006); b.box(.010,.052,-.085,.011,.016,.045,.002).tube(0,.044,-.175,-.185,.0072); b.box(-.006,.0635,.006,.006,.010,.007,.001).box(.006,.0635,.006,.006,.010,.007,.001).box(0,.0635,-.165,.0036,.009,.006,.0008); b.paint([.9,.9,.85],.5).ball(0,.0645,-.1612,.0013,.0013,.0008);
    b.on(1).paint(INK,.6,.3).box(0,-.106,.037,.0265,.014,.048,.004,{rx:-.3}).on(0); }},
  deagle: {m:[0,.052,-.245], h:[-.012,-.05,.0], s:.0825, at:[.092,-.128,-.44], mag:[0,-.09,.02], make(b){
    /* big brushed-steel slide with a flat-sided barrel on top */
    b.paint([.25,.25,.26],.3,1).box(0,.014,-.085,.031,.034,.235,.005).box(0,-.028,-.055,.013,.005,.07,.0015).box(0,-.010,-.09,.013,.038,.005,.0015).paint(INK,.8).box(0,-.054,.022,.034,.112,.052,.012,{rx:-.26}).paint([.25,.25,.26],.3,1).box(0,-.052,.026,.0355,.10,.018,.004,{rx:-.26});
    b.paint([.30,.30,.31],.24,1).box(0,.057,-.165,.026,.034,.16,.007,{}).box(0,.076,-.165,.012,.006,.155,.002).paint(INK,.4,.5).tube(0,.052,-.235,-.2455,.0088).paint(STEEL,.4,.9).box(0,.018,.024,.012,.03,.014,.003,{rx:.4}).box(0,-.008,-.045,.007,.026,.007,.002,{rx:.25}).box(0,.0805,-.236,.004,.010,.008,.001);
    b.on(2).paint([.28,.28,.29],.26,1).box(0,.052,-.028,.034,.042,.115,.006); b.paint([.1,.1,.11],.5,.8); for(let i = 0; i < 6; i++) b.box(0,.050,.022-i*.008,.0348,.032,.003,.0008); b.paint(INK,.5,.5).box(-.0072,.0775,.012,.0068,.010,.007,.001).box(.0072,.0775,.012,.0068,.010,.007,.001).on(1).paint([.22,.22,.23],.4,.9).box(0,-.112,.037,.031,.014,.05,.004,{rx:-.26}).on(0); }},
  /* like: which older gun it moves and reloads like */
  xm: {like:"nova", m:[0,.052,-.70], h:[0,.012,-.37], s:.098, at:[.122,-.164,-.45], mag:[0,-.02,-.3], make(b){
    /* a self-loading shotgun: alloy receiver, thick handguard, two gas pistons, ghost-ring sights, sliding wire-and-pad stock */
    b.paint(BLUED,.42,.75).box(0,.042,-.095,.044,.068,.27,.010).box(0,.080,-.09,.020,.010,.25,.003); for(let i = 0; i < 12; i++) b.box(0,.087,-.20+i*.019,.0205,.005,.0095,.001);
    b.paint(POLY,.65,.2).box(0,.002,-.05,.034,.036,.14,.010).box(0,-.058,.026,.031,.100,.046,.014,{rx:-.36}).box(0,.026,-.345,.056,.062,.21,.020); b.paint(INK,.85); for(let i = 0; i < 7; i++) b.box(0,.020,-.42+i*.025,.0575,.040,.010,.014);
    b.paint(GUN,.4,.9).tube(0,.052,-.22,-.70,.0132,.0125,16).tube(0,.022,-.44,-.625,.0135,.0135,14).tube(0,.022,-.62,-.64,.0150,.012,14).box(0,.038,-.60,.021,.050,.014,.004); for(const x of [-.017,.017]) b.tube(x,.045,-.445,-.505,.0062,.0062,10);
    b.paint(BLUED,.4,.8).box(0,.074,-.675,.010,.020,.020,.002).box(0,.090,-.675,.0032,.020,.0045,.0006).box(-.0095,.089,-.675,.0028,.022,.014,.001).box(.0095,.089,-.675,.0028,.022,.014,.001).box(0,.091,-.012,.024,.008,.020,.002).box(-.0088,.101,-.012,.0034,.016,.006,.001).box(.0088,.101,-.012,.0034,.016,.006,.001).box(0,.1095,-.012,.021,.0032,.006,.001);
    b.paint(GUN,.45,.8).tube(0,.040,.03,.235,.0135).paint(POLY,.8).box(0,.052,.150,.030,.026,.11,.010).box(0,-.006,.250,.036,.125,.026,.010).box(0,-.030,.205,.022,.050,.075,.010,{rx:.5}).paint(INK,.95).box(0,-.006,.267,.038,.130,.012,.006);
    b.paint(BLUED,.45,.8).box(0,-.028,-.040,.012,.004,.080,.0015).box(0,-.014,-.030,.006,.024,.006,.002,{rx:.2}); b.paint([.62,.05,.03],.5); for(let i = 0; i < 4; i++) b.tube(-.0265,.052,-.155+i*.027,-.135+i*.027,.0082,.0082,10);
    b.on(2).paint(STEEL,.3,1).box(.0225,.050,-.125,.003,.022,.075,.001).box(.031,.050,-.150,.018,.008,.010,.002).on(0); }},
  mac10: {like:"glock", m:[0,.040,-.255], h:[0,-.04,-.1], s:.1005, at:[.098,-.135,-.42], mag:[0,-.12,.012], make(b){
    /* a stamped steel box with a stubby threaded barrel; the magazine goes up through the grip */
    b.paint(BLUED,.46,.8).box(0,.040,-.045,.043,.062,.255,.005).box(0,.007,-.030,.036,.014,.215,.003).tube(0,.040,-.170,-.255,.0135,.0135,16); for(let i = 0; i < 6; i++) b.tube(0,.040,-.196-i*.0095,-.200-i*.0095,.0150,.0150,16);
    b.box(0,-.052,.012,.034,.118,.052,.006).box(0,-.028,-.050,.013,.004,.075,.0015).box(0,-.012,-.087,.013,.036,.004,.0015).paint(INK,.85); for(let i = 0; i < 6; i++) b.box(0,-.025-i*.014,.0385,.035,.006,.003,.001);
    b.paint(GUN,.5,.7).box(0,-.010,-.035,.006,.026,.006,.002,{rx:.2}).box(0,.078,.060,.026,.018,.008,.002).box(-.0085,.092,.060,.0045,.018,.006,.001).box(.0085,.092,.060,.0045,.018,.006,.001).box(0,.080,-.158,.012,.016,.008,.002).box(0,.0915,-.158,.0032,.016,.004,.0006);
    /* folded wire stock and the web strap in front */
    for(const x of [-.0245,.0245]) b.tube(x,.022,.075,.205,.0036); b.box(0,-.010,.205,.052,.070,.007,.003).paint([.075,.078,.060],.95).box(0,-.022,-.160,.026,.066,.005,.002,{rx:.12});
    b.on(2).paint(STEEL,.3,1).box(0,.0725,-.075,.012,.008,.07,.002).tube(0,.080,-.082,-.068,.0095,.0095,12).on(1).paint([.045,.047,.052],.42,.8).box(0,-.150,.014,.026,.090,.036,.004).box(0,-.196,.014,.030,.007,.041,.002).on(0); }},
  galil: {like:"ak47", m:[0,.045,-.715], h:[0,.005,-.36], s:.1085, at:[.120,-.164,-.45], mag:[0,-.07,-.14], make(b){
    /* milled receiver, black ribbed handguard, folding tube stock */
    b.paint([.062,.066,.060],.48,.75).box(0,.028,-.095,.043,.066,.285,.005).box(0,.066,-.072,.039,.032,.235,.013).paint(GUN,.45,.8).box(0,.082,.030,.020,.012,.026,.003).box(.0225,.034,-.055,.003,.008,.12,.001,{rx:.04}).box(-.0225,.012,.0,.003,.016,.022,.002); b.paint(BLUED,.5,.8); for(const z of [-.2,-.16,.03]) b.ball(.0216,.008,z,.0035,.0035,.0035).ball(-.0216,.008,z,.0035,.0035,.0035);
    b.paint(POLY,.72).box(0,.034,-.345,.052,.056,.20,.018).box(0,.074,-.335,.034,.026,.165,.012); for(let i = 0; i < 9; i++) b.box(0,.030,-.265-i*.020,.0535,.034,.0075,.012); b.paint(BLUED,.38,.9).box(0,.040,-.450,.048,.056,.012,.005).tube(0,.071,-.42,-.505,.0100).box(0,.058,-.515,.021,.044,.030,.005).tube(0,.045,-.24,-.665,.0084).tube(0,.045,-.665,-.715,.0112); for(const a of [-1, 0, 1]) b.box(a*.0085,.054,-.692,.0022,.008,.028,.0008);
    b.box(0,.056,-.610,.018,.036,.022,.004).box(0,.083,-.610,.0035,.036,.0035,.0008).tube(0,.097,-.617,-.603,.0125,.0125,16).paint(INK,.5).tube(0,.097,-.6172,-.6028,.0100,.0100,16).paint(BLUED,.38,.9).box(0,.093,-.610,.0032,.020,.018,.0008); b.box(0,.090,-.005,.022,.012,.022,.003).box(-.0068,.1035,-.005,.0060,.0125,.005,.0008).box(.0068,.1035,-.005,.0060,.0125,.005,.0008);
    b.paint(GUN,.42,.85).box(0,.020,.052,.030,.056,.022,.005).tube(0,.044,.06,.300,.0088).tube(0,-.012,.06,.300,.0088).box(0,.014,.302,.030,.125,.012,.005).paint(POLY,.75).box(0,-.060,.024,.031,.108,.046,.014,{rx:-.34}).paint(BLUED,.45,.8).box(0,-.030,-.045,.012,.004,.085,.0015).box(0,-.018,-.088,.012,.026,.004,.0015).box(0,-.012,-.03,.006,.028,.006,.002,{rx:.25});
    b.on(1).paint([.048,.050,.050],.45,.75); for(let i = 0; i < 6; i++){ const a = .04+i*.085, y = -.020-i*.034, z = -.134-i*i*.0030; b.box(0,y,z,.025,.042,.062,.004,{rx:a}); if(i < 5) b.box(0,y,z,.0270,.036,.008,.002,{rx:a}); }
    b.on(2).paint(STEEL,.28,1).box(.022,.058,-.115,.004,.015,.09,.001).tube(.032,.058,-.158,-.146,.0062).box(.033,.070,-.152,.007,.026,.009,.002).on(0); }},
  ssg: {like:"awp", m:[0,.05,-.93], h:[0,-.005,-.33], s:.130, at:[.110,-.164,-.42], mag:[0,-.05,-.15], make(b){
    /* a light scout rifle: slim sand-coloured stock with spacers, thin barrel, short scope */
    const SAND = [.205,.165,.105]; b.paint(SAND,.74).box(0,.014,-.200,.044,.050,.46,.014).box(0,.010,-.415,.038,.036,.060,.012).box(0,.018,.060,.036,.050,.13,.014,{rx:.10}).box(0,-.050,.024,.034,.096,.046,.014,{rx:-.36}).box(0,-.012,.195,.036,.094,.17,.014,{rx:.10}).box(0,.044,.185,.030,.034,.13,.012); b.paint([.10,.08,.05],.85); for(const x of [-.0225,.0225]) for(let i = 0; i < 5; i++) b.box(x,.010,-.31-i*.020,.002,.022,.010,.001);
    b.paint(INK,.8); for(let i = 0; i < 3; i++) b.box(0,-.014,.282+i*.009,.037,.110,.005,.004); b.paint(INK,.95).box(0,-.014,.312,.039,.120,.016,.006);
    b.paint(GUN,.35,.9).box(0,.052,-.105,.032,.030,.24,.010).tube(0,.05,-.22,-.88,.0112,.0085,14).tube(0,.05,-.86,-.93,.0125,.0125,14); for(const z of [-.885,-.905]) b.box(0,.05,z,.0265,.006,.008,.001);
    b.paint(INK,.3,.6).tube(0,.130,-.205,.045,.0140,.0140,16).tube(0,.130,-.290,-.205,.0235,.0140,16).tube(0,.130,.045,.110,.0140,.0205,16).tube(0,.130,-.296,-.284,.0250,.0250,16).box(0,.092,-.165,.020,.052,.020,.004).box(0,.092,-.010,.020,.052,.020,.004).tube(0,.154,-.095,-.065,.0100).box(.021,.130,-.080,.018,.018,.018,.005).paint([.10,.16,.3],.05,.5).tube(0,.130,-.2975,-.294,.0222,.0222,16).tube(0,.130,.109,.113,.0175,.0175,16);
    b.paint(INK,.5,.6).box(0,-.030,-.045,.012,.004,.075,.0015).box(0,-.014,-.040,.006,.024,.006,.002,{rx:.2}).box(.010,-.016,-.36,.006,.008,.17,.002).box(-.010,-.016,-.36,.006,.008,.17,.002);
    b.on(1).paint(INK,.6,.3).box(0,-.034,-.15,.026,.050,.075,.006).on(2).paint(STEEL,.25,1).tube(.022,.053,-.03,.045,.0062).box(.042,.036,.028,.042,.008,.008,.003,{rz:-.5}).ball(.062,.024,.028,.0115,.0115,.0115).on(0); }},
  lmg: {like:"m4a1", m:[0,.048,-.80], h:[0,.0,-.35], s:.1185, at:[.126,-.180,-.44], mag:[0,-.075,-.125], make(b){
    /* a belt-fed machine gun: long ribbed cover, carry handle, folded bipod, box of bullets under the left side */
    b.paint(BLUED,.48,.75).box(0,.030,-.110,.054,.070,.36,.006).box(0,.076,-.095,.046,.026,.27,.008); b.paint(INK,.5,.6); for(let i = 0; i < 12; i++) b.box(0,.092,-.205+i*.0195,.022,.006,.010,.001);
    b.paint(POLY,.72).box(0,.016,-.385,.058,.050,.19,.016); b.paint(INK,.8); for(let i = 0; i < 7; i++) b.box(0,.010,-.315-i*.023,.0595,.034,.009,.010); b.paint(GUN,.4,.9).box(0,.062,-.385,.046,.024,.19,.006); for(let i = 0; i < 6; i++) b.paint(INK,.8).box(0,.070,-.315-i*.027,.047,.008,.014,.001);
    b.paint(GUN,.38,.9).tube(0,.048,-.29,-.735,.0125,.0105,14).tube(0,.018,-.48,-.590,.0092).box(0,.034,-.590,.024,.050,.030,.005).tube(0,.048,-.735,-.80,.0135,.0135,14); b.paint(INK,.5).box(0,.058,-.770,.0025,.010,.034,.0008); for(const a of [-1, 1]) b.box(a*.009,.054,-.770,.0025,.009,.034,.0008);
    b.paint(BLUED,.4,.8).box(0,.070,-.675,.014,.036,.018,.003).box(0,.100,-.675,.0034,.034,.0045,.0008).box(-.0095,.102,-.675,.0028,.032,.013,.001).box(.0095,.102,-.675,.0028,.032,.013,.001).box(0,.098,.012,.026,.012,.024,.003).box(-.0072,.113,.012,.0060,.014,.006,.001).box(.0072,.113,.012,.0060,.014,.006,.001);
    b.paint(POLY,.7).box(.046,.112,-.255,.020,.016,.115,.007).box(.030,.090,-.300,.010,.050,.012,.003,{rz:-.5}); b.paint(GUN,.45,.8); for(const x of [-.017,.017]) b.tube(x,-.018,-.31,-.585,.0058).box(x,-.018,-.592,.014,.010,.022,.003);
    b.paint(POLY,.7).box(0,.026,.115,.036,.052,.10,.012).box(0,-.004,.225,.038,.108,.13,.016).paint(INK,.95).box(0,-.004,.296,.040,.118,.014,.006).paint(POLY,.72).box(0,-.058,.022,.032,.108,.046,.014,{rx:-.34}).paint(BLUED,.45,.8).box(0,-.028,-.040,.013,.004,.080,.0015).box(0,-.012,-.030,.006,.026,.006,.002,{rx:.2});
    b.on(1).paint([.085,.098,.060],.78).box(-.018,-.072,-.125,.090,.115,.120,.012).box(-.018,-.012,-.125,.080,.014,.108,.004).paint([.060,.070,.042],.8).box(-.0640,-.072,-.125,.004,.080,.085,.002).paint([.55,.38,.12],.3,1); for(let i = 0; i < 6; i++) b.tube(-.034+(i%2)*.0,.000+i*.0115,-.160,-.108,.0052,.0052,8);
    b.on(2).paint(STEEL,.3,1).box(-.030,.050,-.105,.010,.010,.060,.002).box(-.040,.050,-.128,.018,.012,.010,.003).on(0); }},
  usp: {like:"glock", m:[0,.044,-.375], h:[-.012,-.05,.0], s:.0715, at:[.09,-.12,-.45], mag:[0,-.09,.02], make(b){
    /* a taller pistol with a long silencer screwed on */
    b.paint(POLY,.7).box(0,.012,-.070,.029,.028,.190,.005).box(0,-.05,.021,.0305,.108,.048,.011,{rx:-.28}).box(0,-.028,-.054,.012,.004,.066,.0015).box(0,-.012,-.087,.012,.034,.0045,.0015,{rx:-.2}).box(0,-.004,.034,.022,.016,.022,.005).box(0,-.003,-.135,.022,.006,.050,.001).paint(INK,.8).box(0,-.052,.044,.026,.080,.004,.002,{rx:-.28}).paint(INK,.5).box(0,-.009,-.042,.006,.024,.006,.002,{rx:.25});
    b.paint([.050,.052,.056],.55,.6).tube(0,.044,-.180,-.375,.0175,.0175,20).tube(0,.044,-.176,-.182,.0125,.0125,16); b.paint(INK,.6); for(const z of [-.20,-.345,-.356]) b.tube(0,.044,z,z-.005,.0180,.0180,20); b.tube(0,.044,-.3752,-.3760,.0065,.0065,12);
    b.on(2).paint([.040,.042,.047],.40,.85).box(0,.044,-.080,.0290,.036,.205,.006); b.paint(INK,.5,.6); for(let i = 0; i < 6; i++) b.box(0,.042,.012-i*.0076,.0298,.026,.0026,.0006); b.box(.0105,.054,-.088,.011,.016,.042,.002).box(-.0062,.0665,.006,.006,.011,.007,.001).box(.0062,.0665,.006,.006,.011,.007,.001).box(0,.0665,-.168,.0038,.010,.006,.0008); b.paint([.9,.9,.85],.5).ball(0,.0680,-.1642,.0014,.0014,.0008);
    b.on(1).paint(INK,.6,.3).box(0,-.108,.038,.0275,.014,.050,.004,{rx:-.28}).on(0); }},
  knife: {m:[0,0,-.24], h:[0,0,0], s:.1, at:[.17,-.15,-.36], mag:[0,0,0], make(b){
    /* a clip-point fighting knife: flat above, ground to an edge below. [distance out, top, where the grind starts, edge, half thickness] */
    const S = [[.066,.0165,-.0010,-.0150,.0024],[.100,.0165,-.0010,-.0158,.0024],[.150,.0165,-.0012,-.0165,.0023],[.178,.0150,-.0010,-.0162,.0021],[.200,.0100,-.0022,-.0142,.0017],[.220,.0040,-.0040,-.0104,.0011],[.236,-.0042,-.0052,-.0062,.0003]];
    for(let i = 0; i < S.length-1; i++){ const [z, t, g, e, w] = S[i], [z2, t2, g2, e2, w2] = S[i+1]; for(const s of [1, -1]){ b.paint([.30,.31,.33],.30,1).face([w*s,t,-z],[w*s,g,-z],[w2*s,g2,-z2],[w2*s,t2,-z2],[s,0,0]); b.paint([.72,.74,.77],.13,1).face([w*s,g,-z],[0,e,-z],[0,e2,-z2],[w2*s,g2,-z2],[s,-.16,0]); if(i > 0 && i < 3) b.paint([.10,.105,.115],.4,.9).face([w*s*1.02,.0105,-z],[w*s*1.02,.0050,-z],[w2*s*1.02,.0050,-z2],[w2*s*1.02,.0105,-z2],[s,0,0]); } b.paint([.24,.25,.27],.35,1).face([w,t,-z],[w2,t2,-z2],[-w2,t2,-z2],[-w,t,-z],[0,1,0]); }
    for(let i = 0; i < 5; i++) b.paint([.2,.21,.22],.4,1).box(0,.0172,-.074-i*.0055,.0046,.0022,.0026,.0004);
    /* guard, a rubber grip with finger grooves, steel butt with a lanyard hole */
    b.paint([.16,.165,.175],.32,.95).box(0,.001,-.0625,.0135,.052,.0075,.0028).box(0,-.026,-.0660,.0120,.009,.013,.003);
    const H = [[-.0590,.0100,.0145],[-.050,.0112,.0158],[-.038,.0118,.0142],[-.027,.0122,.0160],[-.015,.0122,.0146],[-.003,.0124,.0164],[.010,.0124,.0150],[.022,.0126,.0168],[.035,.0124,.0156],[.048,.0126,.0172],[.058,.0116,.0168]]; for(let i = 0; i < H.length-1; i++){ const [z, w, h] = H[i], [z2, w2, h2] = H[i+1]; b.paint([.030,.031,.034],.86); for(let k = 0; k < 14; k++){ const p = (a, W, Q, Z) => [cos(a)*W, sin(a)*Q, Z], a = k/14*2*PI, c = (k+1)/14*2*PI, m = (a+c)/2; b.face(p(a,w,h,z), p(c,w,h,z), p(c,w2,h2,z2), p(a,w2,h2,z2), [cos(m)/w, sin(m)/h, 0], [[cos(a)/w,sin(a)/h],[cos(c)/w,sin(c)/h]]); } }
    b.paint([.055,.057,.062],.7); for(let i = 0; i < 7; i++) b.box(0,.0,-.044+i*.0145,.0250,.018,.0030,.0012); b.paint([.16,.165,.175],.32,.95).box(0,0,.0635,.0235,.0340,.012,.0045).paint(INK,.9).tube(0,-.009,.0685,.0700,.0035); }},
};
/* long guns sit a little further out, so they show their side and hide less */
for(const [k, g] of Object.entries(GUNS)) if(g.at[2] < -.415 && !["glock", "deagle", "usp", "mac10"].includes(k)) g.at = [g.at[0]+.024, g.at[1]-.018, g.at[2]-.045];
const PROPS = {
  kit(b){ b.paint([.05,.10,.20],.75).box(0,.045,0,.26,.09,.17,.02).paint([.02,.02,.025],.6).box(0,.092,0,.10,.012,.03,.005).box(0,.047,-.087,.20,.012,.004,.002).paint([.55,.56,.58],.35,.9).box(-.07,.094,-.02,.012,.010,.11,.003,{ry:.3}).box(-.045,.094,-.02,.012,.010,.11,.003,{ry:-.3}).paint([.8,.12,.06],.5).box(-.082,.096,.045,.016,.014,.06,.005,{ry:.3}).box(-.034,.096,.045,.016,.014,.06,.005,{ry:-.3}); },
  frag(b){ b.paint(OLIVE,.6,.2).ball(0,0,0,.05,.062,.05).paint(GUN,.4,.8).box(0,.066,0,.026,.024,.026,.004).box(.024,.04,0,.007,.075,.014,.003,{rz:.15}); },
  smoke(b){ b.paint([.32,.34,.36],.5,.4).tube(0,0,-.055,.055,.034,.034,14,{up:1}).paint([.75,.75,.72],.6).tube(0,0,-.012,.012,.0345,.0345,14,{up:1}).paint(GUN,.4,.8).box(0,.066,0,.024,.02,.024,.004); },
  bomb(b){ b.paint([.13,.13,.12],.7).box(0,.05,0,.4,.1,.26,.02).paint([.55,.1,.06],.55); for(let i = 0; i < 4; i++) b.tube(-.12+i*.055,.115,-.11,.05,.024); b.paint(INK,.4,.3).box(.12,.115,-.03,.12,.05,.14,.008).paint([.02,.16,.05],.2).box(.12,.142,-.065,.09,.004,.04,.001);
    b.paint([.3,.3,.3],.5); for(let i = 0; i < 9; i++) b.box(.09+i%3*.03,.142,-.02+floor(i/3)*.022,.02,.006,.014,.002); b.paint([.7,.55,.1],.5).box(0,.12,-.03,.02,.012,.17,.004,{ry:.5}).paint([.1,.2,.6],.5).box(-.02,.128,.0,.012,.01,.2,.003,{ry:-.6}); },
};
/* ======================================================================
   SHADERS
   ====================================================================== */
/* which bones a point follows: first + 32 x second + 1024 x (how much of the second, 0-63) */
const BONES = `mat4 bone(float c){ int k=int(c+.5), w=k>>10; mat4 a=uB[k&31]; if(w>0){ float t=float(w)/63.; a=a*(1.-t)+uB[(k>>5)&31]*t; } return a; }
`;
const GLSL_COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform vec3 uEye,uSun,uSunCol,uSkyHi,uSkyLo,uGround,uFogCol; uniform float uFog,uExpose;
uniform vec4 uLight; uniform vec3 uLightCol;
vec3 skyColor(vec3 d){ float h=clamp(d.y,0.,1.); vec3 c=mix(uSkyLo,uSkyHi,pow(h,.42)); float s=max(dot(d,uSun),0.); return c+uSunCol*(pow(s,6.)*.05+pow(s,64.)*.12); }
vec3 finish(vec3 c){ c*=uExpose; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(.4545)); }
vec3 fog(vec3 c,vec3 p){ vec3 d=p-uEye; float l=length(d); return mix(c,uFogCol+uSunCol*.05*pow(max(dot(d/l,uSun),0.),5.),1.-exp(-l*l*uFog)); }
vec3 glow(vec3 p,vec3 n){ vec3 d=uLight.xyz-p; float r=length(d); return uLightCol*max(dot(n,d/r),0.)*max(0.,1.-r/uLight.w)/(1.+r*r*.35); }
`;
const GLSL_SHADOW = `
uniform sampler2DShadow uShadA,uShadB; uniform mat4 uShadM; uniform vec2 uShadPx;
float shade(vec3 p,vec3 n){ vec4 q=uShadM*vec4(p+n*.045,1.); vec3 s=q.xyz*.5+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.) return 1.; s.z-=.0006; float a=0.;
 #ifdef SOFT
 for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) a+=texture(uShadA,vec3(s.xy+vec2(x,y)*uShadPx.x,s.z)); a/=9.;
 #else
 a=texture(uShadA,s);
 #endif
 float b=texture(uShadB,vec3(s.xy+vec2(-.5,-.5)*uShadPx.y,s.z))+texture(uShadB,vec3(s.xy+vec2(.5,.5)*uShadPx.y,s.z)); return min(a,b*.5); }
`;
const SH = {
  world: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aUV; layout(location=3) in vec3 aC; layout(location=4) in vec4 aL;
uniform mat4 uVP; out vec3 vP,vN,vUV,vC; out vec4 vL; void main(){ vP=aP; vN=aN; vUV=aUV; vC=aC; vL=aL; gl_Position=uVP*vec4(aP,1.); }`,
  GLSL_COMMON + GLSL_SHADOW + `
in vec3 vP,vN,vUV,vC; in vec4 vL; out vec4 o; uniform sampler2DArray uAlb,uNrm; uniform float uTime,uNight,uWet;
/* the big video screens: a few moving pictures in turn */
vec3 show(vec2 q,float k){ float t=uTime*.6+k*9., part=mod(floor(t/5.)+floor(k*7.),3.), f=fract(t/5.); vec2 p=q-.5; vec3 a=.5+.5*cos(6.283*(k+vec3(0.,.33,.67))), b=.5+.5*cos(6.283*(k+.45+vec3(0.,.33,.67))), c;
 if(part<.5){ float r=atan(p.y,p.x)*1.9099+uTime*.35; c=mix(a,vec3(1.,.95,.85),step(.5,fract(r))); c=mix(c,b,smoothstep(.26,.24,length(p))); c=mix(c,vec3(1.),smoothstep(.17,.15,length(p))); }
 else if(part<1.5){ float s=fract((p.x+p.y*.6)*4.-uTime*.5); c=mix(a*.35,b,step(.5,s)); c=mix(c,vec3(1.,.96,.9),step(abs(p.y),.13)); c=mix(c,a,step(abs(p.y),.07)*step(.25,fract(q.x*7.+uTime*.8))); }
 else{ vec2 g=fract(q*vec2(14.,9.))-.5; float w=.5+.5*sin(q.x*8.+q.y*5.-uTime*2.2); c=mix(a*.25,mix(a,b,q.y),smoothstep(.02,-.02,length(g)-.12-w*.36)); }
 return c*(.55+.45*smoothstep(0.,.06,min(f,1.-f))); }
void main(){ int lay=int(vUV.z+.5); vec3 tc=vUV; if(lay==L_WATER) tc.xy+=vec2(uTime*.010,uTime*.006)+.006*sin(vUV.yx*40.+uTime); vec4 a=texture(uAlb,tc);
 if(lay==L_GLOW||lay==L_SIGN||lay==L_SCREEN||lay==L_SHOP){ vec3 g=lay==L_SCREEN?pow(show(fract(vUV.xy),fract(vC.r*431.7)),vec3(2.2))*(.75+.25*step(.12,fract(vUV.y*90.)))*vC*1.15:pow(a.rgb,vec3(2.2))*vC*(lay==L_SIGN?mix(.75,1.5,uNight):1.); o=vec4(finish(fog(g,vP)),1.); return; }
 float pud=0.; if(uWet>0.&&vN.y>.9&&vP.y<.05){ pud=uWet*smoothstep(.50,.62,texture(uNrm,vec3(vP.xz*.055,0.)).b); a.a=mix(a.a,.10,pud*.85); a.rgb*=1.-pud*.35; }
 vec3 alb=pow(a.rgb,vec3(2.2))*vC; vec4 nt=texture(uNrm,tc); vec3 n=normalize(vN), t=abs(n.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.), b=abs(n.y)>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
 vec2 k=(nt.xy*2.-1.)*(1.-pud*.8); vec3 N=normalize(n+(t*k.x+b*k.y)*1.1);
 float big=texture(uNrm,vec3((abs(n.y)>.5?vP.xz:vP.xy+vP.zz)*.045,vUV.z)).b; alb*=.78+big*.44;
 vec3 V=normalize(uEye-vP); float nl=max(dot(N,uSun),0.)*step(0.,dot(n,uSun)), s=nl>0.?shade(vP,n):0.;
 float sky=vL.a*vL.a; vec3 amb=mix(uGround,uSkyHi*.55+uSkyLo*.45,N.y*.5+.5)*(sky*1.45+.10)+vL.rgb*(.75+.25*dot(N,n))*1.6;
 vec3 c=alb*(uSunCol*nl*s+amb+glow(vP,N)); float gl=(1.-a.a); vec3 H=normalize(V+uSun); c+=uSunCol*s*pow(max(dot(N,H),0.),mix(6.,90.,gl))*gl*.5;
 float fr=pow(1.-max(dot(N,V),0.),4.); c+=skyColor(reflect(-V,N))*gl*gl*(.08+fr*.6)*sky;
 c+=vL.rgb*pud*.55; if(uNight>0.&&lay==L_TOWER) c+=alb*smoothstep(.55,.70,a.r)*uNight*.62; if(lay==L_WATER) c+=uSunCol*.10*smoothstep(.62,.72,nt.b)*(1.-fr);
 o=vec4(finish(fog(c,vP)),1.); }`.replace(/L_[A-Z]+/g, k => LI[k.slice(2).toLowerCase()])],
  body: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec3 aR;
uniform mat4 uVP,uM; uniform mat4 uB[20];
${BONES}out vec3 vP,vN,vC,vO; out vec2 vR; uniform vec3 uTeam,uFrom; uniform float uInk;
void main(){ mat4 m=uM*bone(aR.z); vec4 p=m*vec4(aP,1.); vN=mat3(m)*aN; if(uInk>0.) p.xyz+=normalize(vN)*uInk*clamp(distance(p.xyz,uFrom)*.42,.8,4.); vP=p.xyz; vC=mix(aC.rgb,uTeam*(aC.g*2.),aC.a); vR=aR.xy; vO=aP; gl_Position=uVP*p; }`,
  GLSL_COMMON + GLSL_SHADOW + `
in vec3 vP,vN,vC,vO; in vec2 vR; out vec4 o; uniform vec4 uAmb; uniform float uSelf,uFade,uRim,uToon,uInk;
void main(){ if(uFade<1.&&fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5)>uFade) discard;
 vec3 n=normalize(vN),V=normalize(uEye-vP); float nl=max(dot(n,uSun),0.), s=uSelf<0.?(nl>0.?shade(vP,n):0.):uSelf; float r=vR.x,m=vR.y;
 if(uToon>0.){ /* anime people: two tones with a crisp edge, and an ink line round them */
  float d=dot(n,uSun), lit=smoothstep(.02,.10,d)*(d>0.?shade(vP+n*.035+uSun*.03,n):0.); vec3 a=mix(uGround,uSkyHi*.5+uSkyLo*.5,.62+.18*n.y)*(uAmb.a*uAmb.a*1.3+.14)+uAmb.rgb*1.45, L=a+glow(vP,n), k=uSunCol*.62;
  if(uInk>0.){ o=vec4(finish(fog(vC*.10*(L+k*.3),vP)),1.); return; }
  vec3 t=vR.y>1.5 ? vC*(L*.95+k*max(lit,.45)) : vC*(L*mix(vec3(.86,.84,1.02),vec3(1.),lit)+k*lit);
  float e=1.-max(dot(n,V),0.); if(vR.y<1.5) t+=(k*.5+L*.35)*mix(vC,vec3(.6),.25)*smoothstep(.66,.74,e)*step(.0,d+.35)*.55; o=vec4(finish(fog(t+vec3(pow(e,5.))*uRim,vP)),1.); return; }
 vec3 q=vO*330.; float far=max(max(fwidth(q.x),fwidth(q.y)),fwidth(q.z)), wv=fract(sin(dot(floor(q),vec3(12.98,78.23,37.72)))*4375.85), big=sin(vO.x*31.+sin(vO.z*23.)*1.7)*sin(vO.y*27.+vO.z*19.);
 vec3 col=vC*(1.+smoothstep(.6,.85,r)*((wv-.5)*.42*clamp(1.4-far,0.,1.)+big*.10));
 vec3 amb=mix(uGround,uSkyHi*.55+uSkyLo*.45,n.y*.5+.5)*(uAmb.a*uAmb.a*1.4+.12)+uAmb.rgb*1.5; vec3 H=normalize(V+uSun); float g=mix(180.,6.,sqrt(r)), sp=pow(max(dot(n,H),0.),g)*mix(2.4,.12,r); vec3 f0=mix(vec3(.05),col*1.5+.08,m);
 vec3 c=col*(1.-m*.75)*(uSunCol*nl*s+amb+glow(vP,n)); c+=uSunCol*s*sp*(f0*3.); float fr=pow(1.-max(dot(n,V),0.),5.); vec3 rd=reflect(-V,n); vec3 env=mix(uGround*.6,skyColor(rd),smoothstep(-.15,.25,rd.y))*(uAmb.a*.9+.1)+uAmb.rgb;
 c+=env*(f0+fr*.35)*(1.-r)*(1.-r)*1.5+glow(vP,n)*f0*2.+uTeamRim(fr)*uRim; o=vec4(finish(fog(c,vP)),1.); }`.replace("uTeamRim(fr)", "vec3(fr)")],
  depthW: [`#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uVP; void main(){ gl_Position=uVP*vec4(aP,1.); }`, `#version 300 es
precision mediump float; void main(){}`],
  depthB: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=3) in vec3 aR; uniform mat4 uVP,uM; uniform mat4 uB[20];
${BONES}void main(){ gl_Position=uVP*(uM*(bone(aR.z)*vec4(aP,1.))); }`, `#version 300 es
precision mediump float; void main(){}`],
  sky: [`#version 300 es
out vec2 v; void main(){ v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(v,.99999,1.); }`,
  GLSL_COMMON + `in vec2 v; out vec4 o; uniform mat4 uInv; uniform sampler2DArray uNrm; uniform float uTime,uCloud,uStars,uMoon;
void main(){ vec4 a=uInv*vec4(v,1.,1.); vec3 d=normalize(a.xyz/a.w-uEye); vec3 c=skyColor(d); float s=max(dot(d,uSun),0.); if(d.y>.01){ vec2 q=d.xz/(d.y+.12)*.09+uTime*.0006; float n=texture(uNrm,vec3(q,0.)).b*.62+texture(uNrm,vec3(q*2.7+.3,0.)).b*.38; float k=smoothstep(uCloud,uCloud+.2,n)*smoothstep(.01,.2,d.y); c=mix(c,uSunCol*.34+uSkyLo*.62,k*.85); if(uStars>0.){ vec3 g=floor(d*150.); float h=fract(sin(dot(g,vec3(12.98,78.23,37.71)))*43758.5); c+=uStars*step(.9965,h)*(.5+.5*sin(uTime*2.+h*900.))*vec3(.9,.95,1.1)*(1.-k)*smoothstep(.02,.25,d.y)*1.3; }
 if(uMoon>0.){ float e=1.-.0011*uMoon; c+=uSunCol*smoothstep(e,e+.00025,s)*(1.7+.9*texture(uNrm,vec3(d.xy*9.,0.)).b)*(1.-k*.6)+uSunCol*pow(s,220./uMoon)*.35; } else c+=uSunCol*smoothstep(.9994,.9998,s)*20.*(1.-k*.9); } else c=mix(c,uFogCol,smoothstep(.0,-.12,d.y));
 o=vec4(finish(c),1.); }`],
  quad: [`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aUV; layout(location=2) in vec4 aC; uniform mat4 uVP; out vec2 vUV; out vec4 vC; void main(){ vUV=aUV; vC=aC; gl_Position=uVP*vec4(aP,1.); }`,
  `#version 300 es
precision mediump float; in vec2 vUV; in vec4 vC; out vec4 o; uniform sampler2D uTex; void main(){ vec4 t=texture(uTex,vUV); float a=t.a*min(abs(vC.a),1.); if(a<.004) discard; vec3 c=vC.rgb*(t.a>0.?mix(vec3(1.),t.rgb,step(vC.a,0.)):vec3(1.)); o=vC.a<-1.5?vec4(c*t.a,0.):vec4(c*a,a); }`],
};
/* the finishing touches on strong graphics cards: soft contact shadows, glow around bright things, colour and a slight vignette */
const FULL = `#version 300 es
out vec2 v; void main(){ v=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.); gl_Position=vec4(v*2.-1.,0.,1.); }`;
const POST = {
  /* how much each spot is tucked into a corner, seen from the depth picture. rgb: shade, then the distance in two parts */
  ao: [FULL, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uD; uniform vec4 uL; uniform vec2 uPx;
float Z(vec2 q){ return uL.z/(uL.w-textureLod(uD,q,0.).r); } vec3 P(vec2 q){ return vec3((q*2.-1.)*uL.xy,-1.)*Z(q); }
void main(){ float z=Z(v); float e=clamp(z/64.,0.,.999); o=vec4(1.,floor(e*255.)/255.,fract(e*255.),1.); if(z>42.) return;
 vec3 p=P(v), l=P(v-vec2(uPx.x,0.)), r=P(v+vec2(uPx.x,0.)), d=P(v-vec2(0.,uPx.y)), u=P(v+vec2(0.,uPx.y));
 vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p, dy=abs(d.z-p.z)<abs(u.z-p.z)?p-d:u-p, n=normalize(cross(dx,dy));
 float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, s=0., R=.62, rad=min(R/(z*uL.y)*.5,.16);
 for(int i=0;i<12;i++){ float t=(float(i)+.5)/12., w=a+float(i)*2.39996; vec2 q=v+vec2(cos(w)*uL.y/uL.x,sin(w))*rad*t; vec3 k=P(q)-p; float dd=dot(k,k); s+=max(dot(n,k)-.012*z*.35,0.)/(sqrt(dd)*(.25+dd)+.02)*max(0.,1.-dd/(R*R)); }
 o.r=mix(clamp(1.-s*.17,.32,1.),1.,smoothstep(26.,42.,z)); }`],
  /* laid over the picture, smoothed without crossing edges */
  lay: [FULL, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uA,uD; uniform vec4 uL; uniform vec2 uPx;
void main(){ float z=uL.z/(uL.w-textureLod(uD,v,0.).r); if(z>42.) discard; float s=0.,w=0.; for(int y=-2;y<=1;y++) for(int x=-2;x<=1;x++){ vec4 t=textureLod(uA,v+(vec2(x,y)+.5)*uPx,0.); float k=1./(.02+abs((t.g+t.b/255.)*64.-z)/z*6.); s+=t.r*k; w+=k; } float a=s/w; o=vec4(mix(vec3(a),vec3(a*a*(3.-2.*a)),.35),1.); }`],
  /* what glows: only the brightest parts, then smaller and softer copies */
  cut: [FULL, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec3 t=texture(uA,v+vec2(i&1,i>>1)*2.*uPx-uPx).rgb; float m=max(t.r,max(t.g,t.b)); c+=t*smoothstep(uK,1.02,m)/(1.+m); } o=vec4(c*.42,1.); }`],
  down: [FULL, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uA; uniform vec2 uPx;
void main(){ vec3 c=texture(uA,v).rgb*4.; for(int i=0;i<4;i++) c+=texture(uA,v+(vec2(i&1,i>>1)*2.-1.)*uPx).rgb; o=vec4(c/8.,1.); }`],
  up: [FULL, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uA; uniform vec2 uPx;
void main(){ vec3 c=texture(uA,v).rgb*4.; for(int i=0;i<4;i++){ vec2 q=vec2(i&1,i>>1)*2.-1.; c+=texture(uA,v+q*uPx).rgb+2.*texture(uA,v+(i<2?vec2(q.x,0.):vec2(0.,q.x))*uPx).rgb; } o=vec4(c/16.*.72,1.); }`],
  end: [FULL, `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uA,uG; uniform vec2 uPx; uniform vec4 uK; uniform vec3 uLow,uHigh;
void main(){ vec3 c=texture(uA,v).rgb;
 if(uK.w>0.){ vec3 a=texture(uA,v+vec2(uPx.x,0.)).rgb, b=texture(uA,v-vec2(uPx.x,0.)).rgb, d=texture(uA,v+vec2(0.,uPx.y)).rgb, e=texture(uA,v-vec2(0.,uPx.y)).rgb, lo=min(c,min(min(a,b),min(d,e))), hi=max(c,max(max(a,b),max(d,e))); c=clamp(c+(c*4.-a-b-d-e)*uK.w,lo,hi); }
 vec3 g=texture(uG,v).rgb; g=max(mix(vec3(dot(g,vec3(.33))),g,1.25),0.)*uK.x; c=1.-(1.-c)*(1.-min(g,vec3(1.)));
 float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,uK.y); c=mix(c,c*c*(3.-2.*c),.16); c*=mix(uLow,uHigh,smoothstep(.12,.75,l));
 vec2 q=(v-.5)*vec2(1.12,1.); c*=1.-uK.z*smoothstep(.22,.95,dot(q,q)*2.2); c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; o=vec4(c,1.); }`],
};

const TEAM = [[.03,.13,.42],[.62,.17,.02]];

/* ======================================================================
   THE WORLD'S SURFACE, with the soft light worked out for every corner
   ====================================================================== */
const pause = () => new Promise(r => setTimeout(r));
async function buildWorld(map, world, fast, tell){
  const th = map.theme, look = THEME[th], R = seeded(map.w*31 + map.h), V = [], I = [];
  const boxes = world.list.filter(q => !q.skin).map(q => ({...q, kind:F3D.MATS[q.mat], real:true})), polys = [], T = TINT[th], scene = FWorlds.SCENE[th]; let own = null;
  const add = (x, y, z, w, h, d, kind, col, o = {}) => boxes.push({a:[x, y, z], b:[x+w, y+h, z+d], kind:o.paint ? "flat" : kind, col, L:own, ...o, far:o.far || own ? 1 : 0});
  const poly = (p, kind, col, o = {}) => polys.push({p, kind:o.paint ? "flat" : kind, col, L:own, o});
  const open = (x, y, z) => !world.solid(x, y, z) && x > map.x0 && x < map.x0+map.w && z > map.z0 && z < map.z0+map.h;
  /* soft light: how much open sky each corner sees, plus the lamps */
  const DIRS = [], nd = fast ? 16 : 40; for(let i = 0; i < nd; i++){ const r = sqrt((i+.5)/nd), a = i*2.39996; DIRS.push([cos(a)*r, sqrt(1-r*r), sin(a)*r]); }
  const lamps = map.lamps, seen = new Map();
  const skyAt = (x, y, z, n) => { let s = 0; for(const d of DIRS){ const v = n[1] > .5 ? d : n[1] < -.5 ? [d[0], -d[1], d[2]] : n[0] ? [d[1]*n[0], d[0], d[2]] : [d[0], d[2], d[1]*n[2]]; const t = world.ray(x, y, z, v[0], v[1], v[2], 22); s += t >= 22 ? (v[1] > -.02 ? 1 : .35) : min(.42, t*.035 + .05); } return s/nd; };
  const lampAt = (x, y, z, n) => { const o = [0,0,0]; for(const l of lamps){ const dx = l[0]-x, dy = l[1]-.12-y, dz = l[2]-z, r = hypot(dx, dy, dz); if(r > 13) continue; const k = n ? max(0, (dx*n[0]+dy*n[1]+dz*n[2])/r)*.85+.15 : .7; if(!world.clear(x, y, z, l[0], l[1]-.12, l[2])) continue; const e = k*3.4/(1+r*r*.34)*(1-r/13); for(let c = 0; c < 3; c++) o[c] += l[3+c]*e; } return o; };
  const K = FWorlds.kit({add, poly, R, map, world, MATS:F3D.MATS, fast});
  /* trims, windows and doors on the buildings. They stick out a few centimetres and never block anything. */
  for(const q of world.list){
    const kind = F3D.MATS[q.mat], [x0, y0, z0] = q.a, [x1, y1, z1] = q.b;
    if(q.skin || !["plaster","brick","concrete","sheet","timber","tower","panel","planks","stone"].includes(kind) || y1 < (scene ? 3.4 : 5)) continue;
    const whole = y0 === 0, trim = T.trim || (th === "town" ? [.95,.88,.76] : [.72,.72,.72]);
    if(kind !== "sheet"){ add(x0-.1, y1-.3, z0-.1, x1-x0+.2, .34, z1-z0+.2, "tile", trim, {thin:1}); if(whole) add(x0-.05, 0, z0-.05, x1-x0+.1, .42, z1-z0+.1, "tile", trim.map(c => c*.62), {thin:1, ledge:1}); }
    if(!whole || kind === "sheet") continue;
    for(const [ax, side] of [[0, 0], [0, 1], [2, 0], [2, 1]]){
      const u = ax === 0 ? 2 : 0, from = q.a[u], to = q.b[u], face = side ? q.b[ax] : q.a[ax], out = side ? 1 : -1;
      for(let c = from + 2; c <= to - 1.2; c += scene ? scene.step : th === "town" ? 3 : 4){
        const p = [0, 0, 0]; p[ax] = face + out*.4; p[u] = c; if(!open(p[0], 1, p[2]) || !open(p[0], 4, p[2])) continue;
        const put = (w, y, h, kind, col, dep) => { const a = [0, y, 0], s = [0, h, 0]; a[u] = c - w/2; s[u] = w; a[ax] = out > 0 ? face : face - dep; s[ax] = dep; add(...a, ...s, kind, col, {thin:1, fit:1, ax}); };
        if(scene){ scene.wall(K, {ax, out, at:face}, c, y1, R); continue; }
        const r = R();
        if(r < .62 && y1 > 5.3){ put(1.1, 3.15, 1.4, "window", [1,1,1], .05); put(1.35, 3.0, .12, "tile", trim, .16); if(th === "town" && R() < .4) { const a = [0, 4.7, 0], s = [0, .06, 0]; a[u] = c-.85; s[u] = 1.7; a[ax] = out > 0 ? face : face-.8; s[ax] = .8; add(...a, ...s, "sheet", [[.72,.16,.10],[.12,.36,.42],[.8,.6,.2]][floor(R()*3)], {thin:1}); } }
        if(r > .86) put(1.15, .02, 2.25, "door", th === "town" ? [[.55,.75,.8],[.8,.6,.42],[.5,.62,.45]][floor(R()*3)] : [.6,.66,.72], .05);
      }
    }
  }
  for(const l of map.lamps) if(!scene || [.12, .5, .9].some(d => world.solid(l[0], l[1]+d, l[2]))) add(l[0]-.16, l[1]-.02, l[2]-.16, .32, .1, .32, "tile", [6,5,3.4], {thin:1, lamp:1});
  if(scene){
    for(const q of world.list) if(q.skin){   // cars, trees, lanterns: one light for the whole thing, taken just above it
      const x = (q.a[0]+q.b[0])/2, z = (q.a[2]+q.b[2])/2, y = q.b[1]+.15, up = [0,1,0]; own = q.b[1] > 5 ? [0,0,0,1] : [...lampAt(x, y, z, null).map(v => min(.4, v*.7)), skyAt(x, y, z, up)]; FWorlds.SKIN[q.skin](K, q); own = null; }
    FWorlds.houses(K); scene.build(K);
  }
  /* a skyline beyond the walls */
  else for(let i = 0; i < 46; i++){ const a = i/46*2*PI + R()*.1, r = max(map.w, map.h)*.5 + 9 + R()*26, w = 5+R()*7, d = 5+R()*7, h = th === "town" ? 6+R()*8 : 6+R()*10, x = cos(a)*(r+w/2), z = sin(a)*(r+d/2);
    if(abs(x) < map.w/2+w/2+1 && abs(z) < map.h/2+d/2+1) continue; add(x-w/2, 0, z-d/2, w, h, d, th === "town" ? "plaster" : R() < .5 ? "concrete" : "sheet", th === "town" ? TINT.town.plaster[i%5] : [.62,.66,.72], {far:1}); if(th === "town" && i%6 === 0){ add(x-1.2, h, z-1.2, 2.4, 5+R()*4, 2.4, "plaster", [1,.95,.85], {far:1}); } }
  if(th === "docks") for(const [x, z] of [[-44,-22],[43,8],[-10,-47]]){ const c = [.85,.42,.10]; for(const a of [0, 7]) for(const b of [0, 5]) add(x+a, 0, z+b, .7, 19, .7, "tile", c, {far:1}); add(x-9, 19, z+1.8, 26, 1.3, 2.4, "tile", c, {far:1}); add(x+2, 20, z+1.5, 3, 7, 3, "tile", c, {far:1}); }

  /* faces, cut into about one-metre pieces so the soft light has something to follow */
  const quad = (p, n, uv, layer, col, far) => { const s = V.length; for(let k = 0; k < 4; k++) V.push({p:p[k], n, uv:uv[k], l:layer, c:col, far}); I.push(s, s+1, s+2, s, s+2, s+3); };
  const cuts = (a, b, big) => { const o = [a]; if(!big) for(let k = floor(a)+1; k < b-.001; k++) if(k > a+.001) o.push(k); o.push(b); return o; };
  for(const q of boxes){
    const layer = LI[q.kind], tile = TILE[layer], fit = q.fit || q.kind === "wood" && (q.real || !scene), own = T[q.kind], mx = (q.a[0]+q.b[0])/2;
    const col = q.col || (q.kind !== "plaster" && Array.isArray(own) ? (Array.isArray(own[0]) ? own[q.tint % own.length] : own) : q.kind === "plaster" ? (mx < -.5 ? T.plaster : mx > .5 ? T.cool : T.plaster)[q.tint % T.plaster.length] : q.kind === "metal" ? TINT.metal[q.tint % 4] : q.kind === "wood" ? TINT.wood[q.tint % 3] : q.kind === "brick" ? T.brick : q.kind === "sheet" ? [.55,.66,.74] : q.kind === "stone" ? (th === "town" ? [1,.92,.8] : [.9,.9,.9]) : [1,1,1]);
    for(let ax = 0; ax < 3; ax++) for(const sg of [-1, 1]){
      if(ax === 1 && sg < 0 && q.a[1] < .1) continue; if(q.fit && ax !== q.ax || q.ledge && ax === 1) continue; if(q.lamp && ax !== 1 && sg > 0 && false) continue;
      const u = ax === 0 ? 2 : 0, v = ax === 1 ? 2 : 1, big = q.far || q.fit || ax === 1 && sg > 0 && q.b[1] > 4.6, cu = cuts(q.a[u], q.b[u], big), cv = cuts(q.a[v], q.b[v], big), n = [0,0,0]; n[ax] = sg;
      for(let i = 0; i < cu.length-1; i++) for(let j = 0; j < cv.length-1; j++){
        const mk = (a, b) => { const p = [0,0,0]; p[ax] = sg > 0 ? q.b[ax] : q.a[ax]; p[u] = a; p[v] = b; return p; };
        if(!big && !q.flat){ const c = mk((cu[i]+cu[i+1])/2, (cv[j]+cv[j+1])/2); c[ax] += sg*.02; if(world.solid(...c)) continue; }
        const P = [mk(cu[i], cv[j]), mk(cu[i+1], cv[j]), mk(cu[i+1], cv[j+1]), mk(cu[i], cv[j+1])];
        const back = ax === 0 ? sg > 0 : sg < 0, uv = P.map(p => { if(!fit) return [p[u]/tile, p[v]/tile]; let a = (p[u]-q.a[u])/(q.b[u]-q.a[u]), b = (p[v]-q.a[v])/(q.b[v]-q.a[v]); if(q.cell === undefined) return [a, b]; if(back) a = 1-a; return [(q.cell%4+.02+a*.96)/4, 1-(floor(q.cell/4)+.98-b*.96)/4]; });
        const flip = (ax === 0 ? sg > 0 : ax === 1 ? sg > 0 : sg < 0); quad(flip ? [P[0], P[3], P[2], P[1]] : P, n, flip ? [uv[0], uv[3], uv[2], uv[1]] : uv, layer, col, q.L || (q.far || q.lamp ? 1 : 0));
      }
    }
  }
  /* sloped and round shapes */
  for(const {p, kind, col, L, o} of polys){
    const layer = LI[kind], tile = TILE[layer]*(o.s || 1), sb = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; let n = cross(sb(p[2], p[0]), sb(p[3], p[1])); if(hypot(...n) < 1e-7) continue; n = norm(n);
    const e = sb(p[1], p[0]), f = sb(p[3], p[0]), e1 = norm(o.rot || hypot(...e) < 1e-5 ? f : e), e2 = cross(n, e1), sg = o.rot ? -1 : 1, uv = p.map(q => { const d = sb(q, p[0]); return [dot(d, e1)/tile + (o.rot ? p[0][0]*.13 : p[0][0]*.21), sg*dot(d, e2)/tile + p[0][1]/tile]; }), mid = [0,1,2].map(k => (p[0][k]+p[1][k]+p[2][k]+p[3][k])/4);
    const turn = o.up ? n[1] < 0 : o.out ? dot(n, sb(mid, o.out)) < 0 : false, F = o.ground ? 0 : L || 1, rev = [p[0], p[3], p[2], p[1]], ruv = [uv[0], uv[3], uv[2], uv[1]], m = n.map(q => -q);
    if(!turn || o.two) quad(p, n, uv, layer, col, F); if(turn || o.two) quad(rev, m, ruv, layer, col, F);
  }
  const g = LI[look.ground], gt = TILE[g], tone = T.floor || (th === "town" ? [.86,.80,.72] : [.95,.95,1]);
  for(let z = map.z0; z < map.z0+map.h; z++) for(let x = map.x0; x < map.x0+map.w; x++) if(![[.5,.5],[.03,.03],[.97,.03],[.03,.97],[.97,.97]].every(([i, j]) => world.solid(x+i, .02, z+j))){ const o = scene && scene.floor && scene.floor(x, z), l = o ? LI[o[0]] : g, t = TILE[l]; quad([[x,0,z],[x,0,z+1],[x+1,0,z+1],[x+1,0,z]], [0,1,0], [[x/t,z/t],[x/t,(z+1)/t],[(x+1)/t,(z+1)/t],[(x+1)/t,z/t]], l, o ? o[1] : tone, 0); }
  const E = 140; quad([[-E,-.06,-E],[-E,-.06,E],[E,-.06,E],[E,-.06,-E]], [0,1,0], [[-E/gt,-E/gt],[-E/gt,E/gt],[E/gt,E/gt],[E/gt,-E/gt]], g, tone, 1);

  const data = new Float32Array(V.length*16); let clock = performance.now();
  for(let k = 0; k < V.length; k++){
    const v = V[k]; let L = Array.isArray(v.far) ? v.far : [0,0,0,1];
    if(!v.far){
      const key = v.p[0]*1e6 + v.p[1]*1e3 + v.p[2] + v.n[0]*.0011 + v.n[1]*.0023 + v.n[2]*.0047; L = seen.get(key);
      if(!L){ const x = v.p[0]+v.n[0]*.05, y = max(.03, v.p[1]+v.n[1]*.05), z = v.p[2]+v.n[2]*.05; L = world.solid(x, y, z) ? [0,0,0,.15] : [...lampAt(x, y, z, v.n), skyAt(x, y, z, v.n)]; seen.set(key, L); }
    }
    data.set([...v.p, ...v.n, ...v.uv, v.l, ...v.c, ...L], k*16);
    if(!(k & 255) && performance.now() - clock > 30){ tell(.25 + .6*k/V.length); await pause(); clock = performance.now(); }
  }
  /* the same light at body height, for players and your gun */
  const amb = new Float32Array(map.w*map.h*4), UP = [0,1,0];
  for(let z = 0; z < map.h; z++){ for(let x = 0; x < map.w; x++){ const X = map.x0+x+.5, Z = map.z0+z+.5; amb.set(world.solid(X, 1.2, Z) ? [0,0,0,.4] : [...lampAt(X, 1.2, Z, null), skyAt(X, 1.2, Z, UP)], (z*map.w+x)*4); } if(!(z & 7)){ tell(.85 + .12*z/map.h); await pause(); } }
  return {data, idx:new Uint32Array(I), amb, n:I.length};
}

/* ======================================================================
   THE RENDERER
   ====================================================================== */
function create(canvas, opts = {}){
  const gl = canvas.getContext("webgl2", {antialias:opts.aa !== false && !!opts.fast, alpha:false, powerPreference:"high-performance", preserveDrawingBuffer:!!opts.keep});
  if(!gl) return null;
  const fast = !!opts.fast, progs = {};
  function prog(name, defs = "", from = SH){
    const [vs, fs] = from[name], p = gl.createProgram();
    for(const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs.replace("#version 300 es\n", "#version 300 es\n" + defs)]]){ const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if(!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(name + ": " + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if(!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ": " + gl.getProgramInfoLog(p));
    const u = {}; for(let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++){ const a = gl.getActiveUniform(p, i), k = a.name.replace("[0]", ""); u[k] = gl.getUniformLocation(p, a.name); }
    gl.useProgram(p); for(const [k, n] of Object.entries({uAlb:0, uNrm:1, uShadA:2, uShadB:3, uTex:4, uA:5, uG:6, uD:7})) if(u[k]) gl.uniform1i(u[k], n);
    return {p, u};
  }
  for(const k of Object.keys(SH)) progs[k] = prog(k, fast ? "" : "#define SOFT\n");

  const texArray = (unit, S, px) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, S, S, LAYERS.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension("EXT_texture_filter_anisotropic"); if(e) gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, fast ? 4 : 8); };
  { const S = fast ? 256 : 512, t = paintTextures(S); texArray(0, S, t.alb); texArray(1, S, t.nrm); }
  { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintSprites()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  const shadowMap = (unit, S) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S); for(const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return {f, S}; };
  const shA = shadowMap(2, fast ? 2048 : 4096), shB = shadowMap(3, fast ? 1024 : 2048);

  const buffer = (data, layout, stride, idx) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); let o = 0; layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride*4, o*4); o += n; }); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null); return {a, n:idx.length, free(){ gl.deleteVertexArray(a); gl.deleteBuffer(b); gl.deleteBuffer(e); }}; };
  const meshOf = m => buffer(new Float32Array(m.v), [3, 3, 4, 3], 13, new Uint32Array(m.i));
  const make = f => { const b = new Mesher(); f(b); return meshOf(b); };
  const GM = Object.fromEntries(Object.entries(GUNS).map(([k, g]) => [k, make(b => g.make(b))])), PM = Object.fromEntries(Object.entries(PROPS).map(([k, f]) => [k, make(f)])), HANDS = {handR:meshOf(FAnim.makeHand(1)), handL:meshOf(FAnim.makeHand(-1))}, BODY = meshOf(FAnim.makeSoldier()); for(const k in FAnim.TOOLS) PM[k] = make(FAnim.TOOLS[k]);
  /* anime fighters, built the first time one is seen */
  const WHO = {}, bodyOf = q => { const c = q.who && window.FChars && FChars[q.who]; return c ? WHO[q.who] || (WHO[q.who] = meshOf(c.make())) : BODY; };
  /* ...or all of them while the map loads: building one in the middle of a fight makes a phone stop for a moment */
  async function warm(){ if(window.FChars) for(const k of Object.keys(FChars)) if(FChars[k] && FChars[k].make && !WHO[k]){ bodyOf({who:k}); await pause(); } }

  /* smoke, sparks, marks: up to 5000 flat pictures rebuilt every frame */
  const QMAX = 5000, qv = new Float32Array(QMAX*4*9), qi = new Uint32Array(QMAX*6); for(let i = 0; i < QMAX; i++) qi.set([i*4, i*4+1, i*4+2, i*4, i*4+2, i*4+3], i*6);
  const qa = gl.createVertexArray(), qb = gl.createBuffer(); gl.bindVertexArray(qa); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, qv.byteLength, gl.DYNAMIC_DRAW); [[3, 0], [2, 3], [4, 5]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o*4); }); { const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, qi, gl.STATIC_DRAW); } gl.bindVertexArray(null);
  let qn = 0;
  /* one flat picture: centre, two half-sides, sprite, colour. alpha -2 = glowing */
  function quad(c, a, b, spr, r, g, bl, al){ if(qn >= QMAX) return; const u = spr%4*.25+.004, v = floor(spr/4)*.5+.006, o = qn++*36, U = [u, u+.242, u+.242, u], W = [v, v, v+.488, v+.488], sa = [-1, 1, 1, -1], sb = [-1, -1, 1, 1]; for(let k = 0; k < 4; k++){ const q = o + k*9; qv[q] = c[0]+a[0]*sa[k]+b[0]*sb[k]; qv[q+1] = c[1]+a[1]*sa[k]+b[1]*sb[k]; qv[q+2] = c[2]+a[2]*sa[k]+b[2]*sb[k]; qv[q+3] = U[k]; qv[q+4] = W[k]; qv[q+5] = r; qv[q+6] = g; qv[q+7] = bl; qv[q+8] = al; } }

  let W = null, world = null, map = null, T = null, shadM = M4.id(), lights = [], parts = [], marks = [], tracers = [], time = 0, lost = false, ready = false, vs = FAnim.V0();
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; if(opts.onLost) opts.onLost(); });
  const lastU = new WeakMap();
  function use(name, vp){
    const {p, u} = progs[name]; gl.useProgram(p); if(vp) gl.uniformMatrix4fv(u.uVP, false, vp); if(!T || !u.uEye) return u;
    gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uSun, T.sun); gl.uniform3fv(u.uSunCol, T.sunCol); gl.uniform3fv(u.uSkyHi, T.hi); gl.uniform3fv(u.uSkyLo, T.lo); gl.uniform3fv(u.uGround, T.bounce); gl.uniform3fv(u.uFogCol, T.fog); gl.uniform1f(u.uFog, T.fogK); gl.uniform1f(u.uExpose, T.exp); if(u.uNight) gl.uniform1f(u.uNight, T.night || 0); if(u.uWet) gl.uniform1f(u.uWet, T.wet || 0); if(u.uTime) gl.uniform1f(u.uTime, time);
    const l = lights[0]; gl.uniform4f(u.uLight, l ? l.p[0] : 0, l ? l.p[1] : -99, l ? l.p[2] : 0, l ? l.r : 1); gl.uniform3fv(u.uLightCol, l ? l.c.map(q => q*l.t/l.m) : [0,0,0]);
    if(u.uShadM){ gl.uniformMatrix4fv(u.uShadM, false, shadM); gl.uniform2f(u.uShadPx, 1/shA.S, 1/shB.S); } return u;
  }
  let eye = [0, 2, 0];

  async function load(m, tell = () => {}){
    ready = false; if(W) W.free(); W = null; map = m; world = new World(m); T = THEME[m.theme]; parts = []; marks = []; tracers = []; lights = [];
    const mine = m; tell(.1); await pause(); const b = await buildWorld(m, world, fast, tell); if(map !== mine) return world;
    W = buffer(b.data, [3, 3, 3, 3, 4], 16, b.idx); W.amb = b.amb;
    /* the sun's own view of the map, for shadows */
    const f = T.sun.map(q => -q), r = norm(cross(f, [0,1,0])), u = cross(r, f), V = new Float32Array([r[0],u[0],-f[0],0, r[1],u[1],-f[1],0, r[2],u[2],-f[2],0, 0,0,0,1]);
    let lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; for(const x of [m.x0, m.x0+m.w]) for(const y of [0, 9.5]) for(const z of [m.z0, m.z0+m.h]){ const p = M4.at(V, x, y, z); for(let k = 0; k < 3; k++){ lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); } }
    shadM = M4.mul(M4.ortho(lo[0]-1, hi[0]+1, lo[1]-1, hi[1]+1, -hi[2]-30, -lo[2]+2), V);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shA.f); gl.viewport(0, 0, shA.S, shA.S); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); use("depthW", shadM); gl.bindVertexArray(W.a); gl.drawElements(gl.TRIANGLES, W.n, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    ready = true; tell(1); return world;
  }
  /* how light it is at a spot, blended between the four nearest squares */
  function lightAt(x, z){ const a = W.amb, u = clamp(x-map.x0-.5, 0, map.w-1.01), v = clamp(z-map.z0-.5, 0, map.h-1.01), i = floor(u), j = floor(v), fx = u-i, fz = v-j, o = [0,0,0,0]; for(const [di, dj, k] of [[0,0,(1-fx)*(1-fz)],[1,0,fx*(1-fz)],[0,1,(1-fx)*fz],[1,1,fx*fz]]){ const q = ((j+dj)*map.w+i+di)*4; for(let c = 0; c < 4; c++) o[c] += a[q+c]*k; } return o; }

  const I11 = new Float32Array(16*20); for(let i = 0; i < 20; i++) I11.set(M4.id(), i*16);
  function drawBody(u, m, mats, root, amb, team, o = {}){ gl.uniformMatrix4fv(u.uB, false, mats); gl.uniformMatrix4fv(u.uM, false, root); if(u.uAmb){ gl.uniform4fv(u.uAmb, amb); gl.uniform3fv(u.uTeam, team || [.5,.5,.5]); gl.uniform1f(u.uSelf, o.self ?? -1); gl.uniform1f(u.uFade, o.fade ?? 1); gl.uniform1f(u.uRim, o.rim || 0); gl.uniform1f(u.uToon, o.toon ? 1 : 0); gl.uniform1f(u.uInk, o.ink || 0); gl.uniform3fv(u.uFrom, eye); } gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }

  /* ---------- little things that fly, glow and fade ---------- */
  const fx = {
    puff(p, v, size, grow, life, col, a, spr = SPR.puff, o = {}){ if(parts.length < (fast ? 500 : 1100)) parts.push({p:[...p], v, s:size, g:grow, t:0, l:life, c:col, a, k:spr, r:rnd(6.28), w:rnd(-.6, .6), ...o}); },
    light(p, col, r, t){ lights.push({p, c:col, r, t, m:t}); lights.sort((a, b) => b.r*b.t - a.r*a.t); if(lights.length > 6) lights.length = 6; },
    tracer(a, b, own){ const d = hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]); if(d > 1.5) tracers.push({a, b, d, t:0, own}); },
    mark(p, n, spr, size, a = .9, life = 40){ marks.push({p:[p[0]+n[0]*.012, p[1]+n[1]*.012, p[2]+n[2]*.012], n, k:spr, s:size, a, r:rnd(6.28), t:0, l:life}); if(marks.length > (fast ? 90 : 220)) marks.shift(); },
    impact(p, n, mat){ const dust = {wood:[.5,.36,.2], metal:[.6,.6,.62], sheet:[.6,.6,.62], brick:[.55,.34,.26]}[F3D.MATS[mat]] || T.dust || [.5,.5,.5]; fx.mark(p, n, SPR.hole, .055); for(let i = 0; i < (fast ? 3 : 6); i++) fx.puff(p, [n[0]*rnd(.5, 2)+rnd(-.5, .5), n[1]*rnd(.5, 2)+rnd(0, .9), n[2]*rnd(.5, 2)+rnd(-.5, .5)], .05, .7, rnd(.25, .6), dust, .5);
      if(mat === 4 || mat === 8 || mat === 12) for(let i = 0; i < 5; i++) fx.puff(p, [n[0]*3+rnd(-2, 2), n[1]*3+rnd(-1, 2.5), n[2]*3+rnd(-2, 2)], .018, 0, rnd(.12, .35), [6,3.6,1.2], -2, SPR.soft, {fall:9}); },
    blood(p){ for(let i = 0; i < 7; i++) fx.puff(p, [rnd(-1.2, 1.2), rnd(-.2, 1.4), rnd(-1.2, 1.2)], .04, .35, rnd(.2, .4), [.42,.02,.02], .75, SPR.drop, {fall:4}); },
    flash(p, d, big = 1){ fx.puff([p[0]+d[0]*.04, p[1]+d[1]*.04, p[2]+d[2]*.04], [0,0,0], .13*big, 0, .045, [7,4.4,1.9], -2, SPR.flash); fx.puff(p, [d[0]*1.4, d[1]*1.4+.3, d[2]*1.4], .05, .5, .35, [.6,.6,.6], .16); fx.light([p[0], p[1], p[2]], [9,6,3], 7, .05); },
    boom(p, big = 1){ fx.light([p[0], p[1]+.6, p[2]], [60*big,34*big,13*big], 16*big, .35); const n = fast ? 14 : 30; for(let i = 0; i < n; i++){ const a = rnd(6.28), e = rnd(0, 1.4), s = rnd(2, 8)*big; fx.puff(p, [cos(a)*cos(e)*s, sin(e)*s, sin(a)*cos(e)*s], .4*big, 2.2*big, rnd(.25, .5), [5,2.1,.5], -2, SPR.puff, {drag:4}); if(i%2) fx.puff(p, [cos(a)*s*.5, rnd(.6, 3)*big, sin(a)*s*.5], .6*big, 1.5*big, rnd(.7, 1.6), [.36,.33,.30], .34, SPR.puff, {drag:2.4}); }
      for(let i = 0; i < 16; i++) fx.puff(p, [rnd(-9, 9), rnd(3, 11), rnd(-9, 9)], .035, 0, rnd(.4, .9), [7,4,1.2], -2, SPR.soft, {fall:11}); fx.mark([p[0], max(0, p[1]-.08), p[2]], [0,1,0], SPR.scorch, 1.5*big, .85, 60); },
    shell(red){ const o = eject; if(!o) return; if(cases.length > 39) cases.shift(); const {r, u, f} = o, s = rnd(1.5, 2.3), h = rnd(1, 1.7); cases.push({k:red ? "red" : "brass", p:[0,1,2].map(i => eye[i]+f[i]*.42+r[i]*.13-u[i]*.10), v:[0,1,2].map(i => r[i]*s+u[i]*h-f[i]*rnd(0, .5)), r:rnd(6.28), w:rnd(-26, 26), a:rnd(-.5, .5), y:Math.atan2(f[0], -f[2])+rnd(-.4, .4), t:0}); },
    clear(){ cases = []; parts = []; marks = []; tracers = []; lights = []; },
  };
  const basis = n => { const a = abs(n[1]) > .9 ? [1,0,0] : [0,1,0], u = norm(cross(a, n)); return [u, cross(n, u)]; };

  /* ---------- the finishing pass: everything is drawn off-screen first ----------
     level 2: contact shadows, glow and colour · 1: glow and colour · 0: just smooth edges (and on phones straight to the screen) */
  let post = null, level = fast ? -1 : 2;
  const PP = {}; if(!fast) try{ for(const k of Object.keys(POST)) PP[k] = prog(k, "", POST); }catch(e){ console.error(e); level = -1; }
  function target(w, h, n = 1){ const T = {w, h, t:[], f:[]}; for(let i = 0; i < n; i++){ const W = max(1, w>>i), H = max(1, h>>i), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); for(const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); T.t.push(t); T.f.push(f); } return T; }
  function freePost(){ if(!post) return; for(const T of [post.flat, post.ao, post.glow]) if(T){ T.t.forEach(t => gl.deleteTexture(t)); T.f.forEach(f => gl.deleteFramebuffer(f)); } gl.deleteFramebuffer(post.f); post.rb.forEach(r => gl.deleteRenderbuffer(r)); if(post.dt){ gl.deleteTexture(post.dt); gl.deleteFramebuffer(post.df); } post = null; }
  function makePost(){
    const [w, h] = size, n = min(4, gl.getParameter(gl.MAX_SAMPLES)); while(gl.getError()); post = {w, h, rb:[]};
    post.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, post.f); for(const [fmt, at] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]){ const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); post.rb.push(r); }
    let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; post.flat = target(w, h); post.glow = target(max(8, w>>2), max(8, h>>2), 5);
    post.dt = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, post.dt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); for(const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    post.df = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, post.df); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, post.dt, 0); gl.drawBuffers([gl.NONE]); post.ao = target(max(2, w>>1), max(2, h>>1)); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, post.ao.t[0]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    if(!ok || gl.getError() && !gl.isContextLost()){ freePost(); level = -1; }
  }
  const pass = (name, to, w, h, a, px, more) => { const {p, u} = PP[name]; gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, w, h); gl.useProgram(p); if(a){ gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, a); } if(u.uPx) gl.uniform2f(u.uPx, ...px); if(more) more(u); gl.bindVertexArray(qa); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  /* shade in the corners: after the solid things, before smoke and sparks */
  function corners(P){
    const {w, h, ao} = post, near = .06, far = 260, L = [1/P[0], 1/P[5], far*near/(far-near), far/(far-near)], lens = u => gl.uniform4f(u.uL, ...L);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, post.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, post.df); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, post.dt); pass("ao", ao.f[0], ao.w, ao.h, null, [1/ao.w, 1/ao.h], lens);
    gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); pass("lay", post.f, w, h, ao.t[0], [1/ao.w, 1/ao.h], lens); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  }
  function finishing(){
    const {w, h, flat, glow} = post, N = glow.t.length, g = T.grade || [[1,1,1],[1,1,1]]; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, post.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.f[0]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); const W = i => max(1, glow.w>>i), H = i => max(1, glow.h>>i);
    if(level > 0){ pass("cut", glow.f[0], W(0), H(0), flat.t[0], [1/w, 1/h], u => gl.uniform1f(u.uK, T.night ? .80 : .86)); for(let i = 1; i < N; i++) pass("down", glow.f[i], W(i), H(i), glow.t[i-1], [.5/W(i-1)*2, .5/H(i-1)*2]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for(let i = N-1; i > 0; i--) pass("up", glow.f[i-1], W(i-1), H(i-1), glow.t[i], [1/W(i), 1/H(i)]); gl.disable(gl.BLEND); }
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, glow.t[0]); pass("end", null, w, h, flat.t[0], [1/w, 1/h], u => { gl.uniform4f(u.uK, level > 0 ? (T.night ? .42 : .30) : 0, level > 0 ? 1.08 : 1, level > 0 ? .20 : 0, level > 0 ? .10 : 0); gl.uniform3fv(u.uLow, level > 0 ? g[0] : [1,1,1]); gl.uniform3fv(u.uHigh, level > 0 ? g[1] : [1,1,1]); }); gl.enable(gl.DEPTH_TEST);
  }

  /* empty cases: thrown out to the right, they bounce and lie there for a while */
  let cases = [], eject = null; const CASE = {brass:make(b => b.paint([.40,.25,.06],.34,1).tube(0,0,-.017,.013,.0052,.0052,10).tube(0,0,.013,.017,.0058,.0058,10)), red:make(b => b.paint([.55,.05,.03],.6).tube(0,0,-.030,.016,.0100,.0100,10).paint([.62,.42,.12],.28,1).tube(0,0,.016,.030,.0106,.0106,10))};
  function stepCases(dt){ for(const q of cases){ q.t += dt; if(q.lie) continue; q.v[1] -= 11*dt; const l = hypot(...q.v)*dt, d = world.ray(q.p[0], q.p[1], q.p[2], ...norm(q.v), l+.02); if(d < l+.02){ const down = world.ray(q.p[0], q.p[1]+.05, q.p[2], 0, -1, 0, .4); if(down < .4 && q.v[1] < 0){ q.p[1] = q.p[1]+.05-down+.008; if(q.v[1] > -1.1){ q.lie = true; q.a = PI/2; continue; } q.v = [q.v[0]*.45, -q.v[1]*.32, q.v[2]*.45]; q.w *= .5; } else q.v = [-q.v[0]*.3, q.v[1], -q.v[2]*.3]; } else for(let i = 0; i < 3; i++) q.p[i] += q.v[i]*dt; q.r += q.w*dt; if(q.p[1] < -3) q.t = 99; } cases = cases.filter(q => q.t < 9); }

  let size = [0, 0];
  function resize(w, h){ w = max(2, w|0); h = max(2, h|0); if(w !== size[0] || h !== size[1]){ canvas.width = w; canvas.height = h; size = [w, h]; } }

  /* Draws one picture. s: {cam:{x,y,z,yaw,pitch,roll,fov}, people:[...pose + team], view:null|{gun,...}, bomb, nades, smokes, light} */
  function frame(s, dt){
    if(lost || !ready || !W) return false; time += dt;
    const c = s.cam, asp = size[0]/size[1]; eye = [c.x, c.y, c.z];
    const view = M4.all(M4.rz(-(c.roll || 0)), M4.rx(-c.pitch), M4.ry(c.yaw), M4.move(-c.x, -c.y, -c.z)), P = M4.persp(c.fov, asp, .06, 260), VP = M4.mul(P, view), sw = cos(c.yaw), cw = sin(c.yaw), right = [sw, 0, cw], fwd = [cw*cos(c.pitch), sin(c.pitch), -sw*cos(c.pitch)], up = cross(right, fwd);
    lights = lights.filter(l => (l.t -= dt) > 0);
    const seen = q => { const dx = q.x-c.x, dz = q.z-c.z, d = hypot(dx, dz); return d < 4 || dx*fwd[0]+dz*fwd[2] > -2; };
    const men = s.people.map(q => ({q, ...FAnim.soldier(q), amb:T.night ? lightAt(q.x, q.z).map((v, i) => i < 3 ? v+.10 : max(v, .85)) : lightAt(q.x, q.z)})); R.muzzles = {}; for(const m of men) if(!m.noGun && m.q.id != null) R.muzzles[m.q.id] = M4.at(M4.mul(m.root, m.gun), ...GUNS[m.q.gun].m);
    /* shadows of the players */
    gl.bindFramebuffer(gl.FRAMEBUFFER, shB.f); gl.viewport(0, 0, shB.S, shB.S); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); let u = use("depthB", shadM);
    for(const m of men){ drawBody(u, bodyOf(m.q), m.B, m.root); if(!m.noGun) drawBody(u, GM[m.q.gun], m.gunB, M4.mul(m.root, m.gun)); } if(s.bomb) drawBody(u, PM.bomb, I11, M4.mul(M4.move(...s.bomb.p), M4.ry(s.bomb.r || 0)));
    if(level >= 0 && (!post || post.w !== size[0] || post.h !== size[1])){ freePost(); makePost(); } const off = level >= 0 && !!post; gl.bindFramebuffer(gl.FRAMEBUFFER, off ? post.f : null); gl.viewport(0, 0, size[0], size[1]); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
    /* walls, then people, then the sky behind them */
    use("world", VP); gl.bindVertexArray(W.a); gl.drawElements(gl.TRIANGLES, W.n, gl.UNSIGNED_INT, 0);
    u = use("body", VP); for(const m of men){ if(!seen(m.q)) continue; const col = TEAM[m.q.team], o = {fade:m.q.fade ?? 1, rim:(m.q.rim || 0) + (T.night ? .30 : 0)}; const bm = bodyOf(m.q); if(bm === BODY) drawBody(u, BODY, m.B, m.root, m.amb, col, o); else{ drawBody(u, bm, m.B, m.root, m.amb, col, {...o, toon:1}); gl.cullFace(gl.FRONT); drawBody(u, bm, m.B, m.root, m.amb, col, {...o, toon:1, ink:.0017}); gl.cullFace(gl.BACK); } if(!m.noGun) drawBody(u, GM[m.q.gun], m.gunB, M4.mul(m.root, m.gun), m.amb, col, o); if(m.held) drawBody(u, PM[m.q.nade || "frag"], I11, M4.mul(m.root, m.held), m.amb, col, o); }
    for(const n of s.loot || []) if(hypot(n.p[0]-c.x, n.p[2]-c.z) < 48) drawBody(u, n.k === "kit" ? PM.kit : GM[n.k], I11, n.k === "kit" ? M4.mul(M4.move(...n.p), M4.ry(n.r)) : M4.all(M4.move(n.p[0], n.p[1]+.028, n.p[2]), M4.ry(n.r), M4.rz(PI/2)), lightAt(n.p[0], n.p[2]), null, {rim:n.lit ? 1.1 : .28});
    stepCases(dt); eject = {r:right, u:up, f:fwd}; for(const q of cases) if(hypot(q.p[0]-c.x, q.p[2]-c.z) < 14) drawBody(u, CASE[q.k], I11, M4.all(M4.move(...q.p), M4.ry(-q.y), q.lie ? M4.ry(q.r) : M4.rx(q.r), M4.rz(q.a)), lightAt(q.p[0], q.p[2]), null, {rim:.2});
    if(s.bomb) drawBody(u, PM.bomb, I11, M4.mul(M4.move(...s.bomb.p), M4.ry(s.bomb.r || 0)), lightAt(s.bomb.p[0], s.bomb.p[2])); for(const n of s.nades || []) drawBody(u, PM[n.k], I11, M4.all(M4.move(...n.p), M4.rx(time*9), M4.ry(time*5)), lightAt(n.p[0], n.p[2]));
    u = use("sky"); gl.uniformMatrix4fv(u.uInv, false, M4.inv(VP)); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uCloud, T.cloud); gl.uniform1f(u.uStars, T.stars || 0); gl.uniform1f(u.uMoon, T.moon || 0); gl.depthMask(false); gl.bindVertexArray(qa); gl.drawArrays(gl.TRIANGLES, 0, 3);

    if(off && level > 1) corners(P); gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
    /* marks on walls and floors */
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); qn = 0;
    for(const [k, r] of Object.entries(map.sites)){ const x = (r[0]+r[2])/2, z = (r[1]+r[3])/2; const f = world.ray(x, 1.9, z, 0, -1, 0, 3), y = 1.9-f+.02, e = lightAt(x, z)[3]; quad([x, y, z], [1.7,0,0], [0,0,1.7], SPR[k], .95*e+.05, .55*e+.03, .16*e, .62); }
    for(const m of marks){ m.t += dt; const [a, b] = basis(m.n), ca = cos(m.r)*m.s, sa = sin(m.r)*m.s; quad(m.p, [a[0]*ca+b[0]*sa, a[1]*ca+b[1]*sa, a[2]*ca+b[2]*sa], [b[0]*ca-a[0]*sa, b[1]*ca-a[1]*sa, b[2]*ca-a[2]*sa], m.k, 1, 1, 1, -m.a*clamp((m.l-m.t)/4, 0, 1)); } marks = marks.filter(m => m.t < m.l);
    const flushQuads = () => { if(!qn) return; use("quad", VP); gl.bindVertexArray(qa); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, qv, 0, qn*36); gl.drawElements(gl.TRIANGLES, qn*6, gl.UNSIGNED_INT, 0); qn = 0; };
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); flushQuads(); gl.disable(gl.POLYGON_OFFSET_FILL);
    /* smoke clouds and particles, far ones first */
    const list = []; for(const k of s.smokes || []){ const n = fast ? 26 : 44, R = seeded(k.id), g = min(1, k.age*1.4), a = min(1, k.left*.6)*min(1, k.age*3); for(let i = 0; i < n; i++){ const t = i*2.39996, h = R(), r = sqrt(R())*k.r*.86*g*(1-h*h*.35), w = time*.1*(i%2 ? 1 : -1); list.push({p:[k.x+cos(t+w)*r, k.y+.35+h*2.7*g, k.z+sin(t+w)*r], s:(1.05+R()*.6)*(.4+.6*g), c:(b => [b, b, b*1.02])(.60+h*.22+R()*.07), a:a*.62, k:SPR.puff, r:t+w}); } }
    /* petals or ash drifting past */
    if(T.air === "steam"){ if(parts.length < 420 && Math.random() < dt*(fast ? 5 : 11)){ const q = map.steam || [[0,-9.3,3,2],[0,9.3,3,2],[-17.6,0,1.2,2.2],[17.6,0,1.2,2.2]], s = q[floor(rnd(q.length))]; fx.puff([s[0]+rnd(-s[2], s[2]), .15, s[1]+rnd(-s[3], s[3])], [rnd(-.08, .08), rnd(.18, .4), rnd(-.08, .08)], rnd(.25, .5), .16, 4.5, [.62,.60,.70], .055); } }
    else if(T.air === "snow"){ const n = dt*(fast ? 26 : 70); for(let i = Math.random() < n%1 ? floor(n)+1 : floor(n); i-- > 0 && parts.length < 420;){ const a = rnd(6.28), r = 1.5+rnd(13)*sqrt(rnd(1)); fx.puff([c.x+cos(a)*r, c.y+rnd(1, 5.5), c.z+sin(a)*r], [rnd(.2, .8), rnd(-1.25, -.75), rnd(-.4, .3)], rnd(.010, .024), 0, 5, [.95,.97,1], .85, SPR.drop, {w:rnd(-1, 1), air:1}); } }
    else if(T.air && parts.length < 420 && Math.random() < dt*(fast ? 14 : 30)){ const a = rnd(6.28), r = rnd(2, 17), ash = T.air === "ash", y = ash ? rnd(2, 7) : rnd(3, 7); fx.puff([c.x+cos(a)*r, c.y+y, c.z+sin(a)*r], [rnd(.3, 1), ash ? -.35 : -.75, rnd(-.4, .4)], ash ? rnd(.012, .03) : rnd(.03, .055), 0, 8, ash ? [.42,.40,.38] : [[.80,.55,1],[.95,.75,1],[.66,.42,.95]][floor(rnd(3))], ash ? .55 : .95, SPR.drop, {w:rnd(-2, 2), air:1}); }
    for(const p of parts){ if(p.air) p.v = [p.v[0]+sin(time*1.7+p.w*3)*.02, p.v[1], p.v[2]+cos(time*1.3+p.w*5)*.02]; p.t += dt; const k = p.drag ? Math.exp(-dt*p.drag) : 1; p.v = [p.v[0]*k, p.v[1]*k - (p.fall || 0)*dt, p.v[2]*k]; p.p = [p.p[0]+p.v[0]*dt, max(.02, p.p[1]+p.v[1]*dt), p.p[2]+p.v[2]*dt]; p.r += p.w*dt; p.s += p.g*dt; const e = clamp(1-p.t/p.l, 0, 1); list.push({p:p.p, s:p.s, c:p.a < -1 ? p.c.map(q => q*e*.22) : p.c, a:p.a < -1 ? -2 : p.a*e, k:p.k, r:p.r}); } parts = parts.filter(p => p.t < p.l);
    for(const q of list) q.d = (q.p[0]-c.x)*fwd[0]+(q.p[1]-c.y)*fwd[1]+(q.p[2]-c.z)*fwd[2]; list.sort((a, b) => b.d-a.d);
    for(const q of list){ if(q.d < -.5) continue; const ca = cos(q.r)*q.s, sa = sin(q.r)*q.s; quad(q.p, [right[0]*ca+up[0]*sa, right[1]*ca+up[1]*sa, right[2]*ca+up[2]*sa], [up[0]*ca-right[0]*sa, up[1]*ca-right[1]*sa, up[2]*ca-right[2]*sa], q.k, q.c[0], q.c[1], q.c[2], q.a); }
    for(const t of tracers){ t.t += dt; const v = 260, h = min(t.d, t.t*v+(t.own ? 2 : 0)), l = max(0, h-9); if(l >= t.d) continue; const d = [(t.b[0]-t.a[0])/t.d, (t.b[1]-t.a[1])/t.d, (t.b[2]-t.a[2])/t.d], m = (h+l)/2, p = [t.a[0]+d[0]*m, t.a[1]+d[1]*m, t.a[2]+d[2]*m], e = [p[0]-c.x, p[1]-c.y, p[2]-c.z], n = norm(cross(d, e)), w = .008+hypot(...e)*.0007, k = (h-l)/2; quad(p, d.map(q => q*k), n.map(q => q*w), SPR.soft, 1, .8, .45, -2); } tracers = tracers.filter(t => t.t*260-9 < t.d);
    if(s.bomb && s.bomb.led) quad([s.bomb.p[0], s.bomb.p[1]+.2, s.bomb.p[2]], right.map(q => q*.2), up.map(q => q*.2), SPR.soft, 1.2, .08, .05, -2);
    flushQuads();

    /* your own gun and arms, drawn on top with their own lens so they never poke into a wall */
    const v = s.view; if(v){
      gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); const G = GUNS[v.gun], ads = v.aim, inv = M4.inv(view), lens = mix(1.02, .82, ads), lensV = asp > 16/9 ? 2*Math.atan(Math.tan(lens/2)*16/9/asp) : lens, VP2 = M4.mul(M4.persp(lensV, asp, .01, 12), view); u = use("body", VP2);
      const amb = lightAt(c.x, c.z), o = {self:v.sun*.62}, team = TEAM[v.team], vm = FAnim.viewmodel(vs, v, dt, asp), g = M4.mul(inv, vm.g);
      if(!v.hide){
        for(const q of vm.out) drawBody(u, q.kind === "gun" ? GM[q.gun] : HANDS[q.kind] || PM[q.kind], q.B, M4.mul(inv, q.m), amb, team, o);
        const mz = M4.at(g, ...G.m), t2 = Math.tan(c.fov/2)/Math.tan(lensV/2), rel = [mz[0]-c.x, mz[1]-c.y, mz[2]-c.z], z = rel[0]*fwd[0]+rel[1]*fwd[1]+rel[2]*fwd[2], x = rel[0]*right[0]+rel[2]*right[2], y = rel[0]*up[0]+rel[1]*up[1]+rel[2]*up[2];
        R.muzzle = [c.x+fwd[0]*z+right[0]*x*t2+up[0]*y*t2, c.y+fwd[1]*z+up[1]*y*t2, c.z+fwd[2]*z+right[2]*x*t2+up[2]*y*t2];
        if(v.flash > 0){ gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE); const r = rnd(6.28), q = (.075+rnd(.03))*({nova:1.7, awp:1.7, xm:1.6, lmg:1.3, usp:.34, mac10:.9}[v.gun] || 1); quad(mz, right.map((w, i) => (w*cos(r)+up[i]*sin(r))*q), up.map((w, i) => (w*cos(r)-right[i]*sin(r))*q), SPR.flash, 1.6, 1.05, .5, -2); use("quad", VP2); gl.bindVertexArray(qa); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, qv, 0, qn*36); gl.drawElements(gl.TRIANGLES, qn*6, gl.UNSIGNED_INT, 0); qn = 0; }
      }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); if(off) finishing(); R.VP = VP; return true;
  }
  /* a spot in the world -> a spot on the screen (0-1), or null if it's behind you */
  function project(x, y, z){ const m = R.VP; if(!m) return null; const w = m[3]*x+m[7]*y+m[11]*z+m[15]; if(w < .1) return null; return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w*.5+.5, .5-(m[1]*x+m[5]*y+m[9]*z+m[13])/w*.5, w]; }
  const R = {get level(){ return level; }, set level(v){ if(level >= 0) level = v; }, gl, load, warm, frame, resize, fx, project, lightAt, get world(){ return world; }, get sun(){ return T && T.sun; }, get ready(){ return ready && !lost; }, get lost(){ return lost; }, muzzle:[0,0,0], muzzles:{}, VP:null, stats:() => ({parts:parts.length, marks:marks.length, tris:W ? W.n/3 : 0}), free(){ const e = gl.getExtension("WEBGL_lose_context"); if(e) e.loseContext(); }};
  return R;
}
/* a gun seen from the side, for the small icons */
function shape(k){ const b = new Mesher(), f = GUNS[k] ? q => GUNS[k].make(q) : PROPS[k]; if(!f) return null; f(b); const p = []; for(let i = 0; i < b.v.length; i += 13) p.push([b.v[i+2], b.v[i+1]]); return {p, i:b.i}; }
/* the same gun as a shaded picture, for the shop: every flat piece painted from the back to the front */
function art(k, w, h){
  const b = new Mesher(), f = GUNS[k] ? q => GUNS[k].make(q) : PROPS[k]; if(!f) return ""; f(b); const v = b.v, Y = -.42, X = .20, cy = cos(Y), sy = sin(Y), cx = cos(X), sx = sin(X), turn = (x, y, z) => { const a = z*cy+x*sy, d = -z*sy+x*cy; return [a, y*cx-d*sx, y*sx+d*cx]; }, L = norm([-.35, .8, .62]), T = [];
  let lo = [1e9, 1e9], hi = [-1e9, -1e9]; const pt = []; for(let i = 0; i < v.length; i += 13){ const p = turn(v[i], v[i+1], v[i+2]); pt.push(p); for(const q of [0, 1]){ lo[q] = min(lo[q], p[q]); hi[q] = max(hi[q], p[q]); } }
  for(let i = 0; i < b.i.length; i += 3){ const [p, q, r] = [pt[b.i[i]], pt[b.i[i+1]], pt[b.i[i+2]]], area = (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]), o = b.i[i]*13, n0 = [0, 1, 2].map(c => (v[o+3+c]+v[b.i[i+1]*13+3+c]+v[b.i[i+2]*13+3+c])/3), n = norm(turn(...n0)); if(n[2] < -.05 || abs(area) < 1e-9) continue; const d = max(0, n[0]*L[0]+n[1]*L[1]+n[2]*L[2]), s = Math.pow(max(0, n[1]*.55+n[2]*.83), 26)*.35, a = .30+.18*n[1]; T.push({p, q, r, z:p[2]+q[2]+r[2], c:[0, 1, 2].map(c => floor(255*Math.pow(clamp((v[o+6+c]*1.7+.035)*(a+.12+d*1.6)+s*.3, 0, 1), .4545)))}); }
  T.sort((a, c) => a.z-c.z); const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), m = 8, K = min((w-2*m)/(hi[0]-lo[0]), (h-2*m)/(hi[1]-lo[1])), ox = w/2-(lo[0]+hi[0])/2*K, oy = h/2+(lo[1]+hi[1])/2*K; g.lineWidth = .8; g.lineJoin = "round";
  for(const t of T){ g.fillStyle = g.strokeStyle = `rgb(${t.c})`; g.beginPath(); g.moveTo(ox+t.p[0]*K, oy-t.p[1]*K); g.lineTo(ox+t.q[0]*K, oy-t.q[1]*K); g.lineTo(ox+t.r[0]*K, oy-t.r[1]*K); g.closePath(); g.fill(); g.stroke(); } return c.toDataURL();
}
window.F3D = {create, shape, art, World, M4, Mesher, GUNS, TEAM, MATS:["plaster","brick","stone","wood","metal","concrete","sand","asphalt","sheet","tile","timber","tower","panel","planks"], supported(){ try{ return !!document.createElement("canvas").getContext("webgl2"); }catch(e){ return false; } }};
})();
