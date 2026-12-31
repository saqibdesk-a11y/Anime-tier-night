/* Last Fuse, bodies and movement: the soldiers, your own hands, and every animation.
   Loaded after fuse3d.js, which draws what this works out.
   Skins bend smoothly: a point can follow two bones at once (see Mesher.vert and the "body" shader). */
(function(){
'use strict';
const {M4, Mesher, GUNS} = F3D, {sin, cos, PI, min, max, abs, floor, sqrt, hypot} = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b-a)*k, mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const add = (a, b, k = 1) => [a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k], sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm = v => { const d = hypot(v[0], v[1], v[2]) || 1; return [v[0]/d, v[1]/d, v[2]/d]; }, cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const smooth = k => { k = clamp(k, 0, 1); return k*k*(3-2*k); }, ease = (r, dt) => 1-Math.exp(-r*dt), wrap = a => Math.atan2(sin(a), cos(a)), org = m => [m[12], m[13], m[14]];
const basis = (x, y, z, o) => new Float32Array([x[0],x[1],x[2],0, y[0],y[1],y[2],0, z[0],z[1],z[2],0, o[0],o[1],o[2],1]);
/* a frame at o whose -y runs along d, facing `front` */
function limb(o, d, front){ const y = norm([-d[0], -d[1], -d[2]]); let x = cross(front, y); if(hypot(...x) < .02) x = cross([0,1,.2], y); x = norm(x); return basis(x, y, cross(x, y), o); }
/* a frame at o whose +z runs along d */
function reach(o, d, up){ const z = norm(d); let x = cross(up, z); if(hypot(...x) < .02) x = cross([0,0,1], z); x = norm(x); return basis(x, cross(z, x), z, o); }

/* ---------- turning, stored so that two turns can be blended ---------- */
function quat(m){ const t = m[0]+m[5]+m[10]; let q; if(t > 0){ const s = sqrt(t+1)*2; q = [(m[6]-m[9])/s, (m[8]-m[2])/s, (m[1]-m[4])/s, s/4]; } else if(m[0] > m[5] && m[0] > m[10]){ const s = sqrt(1+m[0]-m[5]-m[10])*2; q = [s/4, (m[1]+m[4])/s, (m[8]+m[2])/s, (m[6]-m[9])/s]; } else if(m[5] > m[10]){ const s = sqrt(1+m[5]-m[0]-m[10])*2; q = [(m[1]+m[4])/s, s/4, (m[6]+m[9])/s, (m[8]-m[2])/s]; } else{ const s = sqrt(1+m[10]-m[0]-m[5])*2; q = [(m[8]+m[2])/s, (m[6]+m[9])/s, s/4, (m[1]-m[4])/s]; } return q; }
function place(p, q){ const [x, y, z, w] = q; return new Float32Array([1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w), 0, 2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w), 0, 2*(x*z+y*w), 2*(y*z-x*w), 1-2*(x*x+y*y), 0, p[0], p[1], p[2], 1]); }
function qmix(a, b, k){ const s = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3] < 0 ? -1 : 1, q = [0,1,2,3].map(i => a[i]*(1-k)+b[i]*k*s), d = hypot(...q) || 1; return q.map(v => v/d); }

/* Key poses with a flowing curve through them: [[time, a, b, ...], ...]. It never overshoots a key, so holds stay still. */
function kf(keys, t){
  const n = keys.length; if(t <= keys[0][0]) return keys[0].slice(1); if(t >= keys[n-1][0]) return keys[n-1].slice(1); let i = 0; while(keys[i+1][0] < t) i++;
  const A = keys[i], B = keys[i+1], h = B[0]-A[0], u = (t-A[0])/h, u2 = u*u, u3 = u2*u, o = [], sl = (a, b, c) => (b[c]-a[c])/(b[0]-a[0]), tan = (k, c) => { if(k <= 0 || k >= n-1) return 0; const p = sl(keys[k-1], keys[k], c), q = sl(keys[k], keys[k+1], c); return p*q <= 0 ? 0 : 2*p*q/(p+q); };
  for(let c = 1; c < A.length; c++) o.push((2*u3-3*u2+1)*A[c] + (u3-2*u2+u)*h*tan(i, c) + (3*u2-2*u3)*B[c] + (u3-u2)*h*tan(i+1, c)); return o;
}
/* a weight on a spring */
class Spring{ constructor(k, d){ this.k = k; this.d = d; this.x = 0; this.v = 0; } hit(v){ this.v += v; } step(dt, to = 0){ let n = max(1, Math.ceil(dt/.006)); const h = dt/n; while(n--){ this.v += ((to-this.x)*this.k - this.v*this.d)*h; this.x += this.v*h; } return this.x; } }

/* ======================================================================
   SMOOTH SHAPES: a skin stretched over a row of rings
   ring: [x, y, z, half width, half depth, bone, second bone, its share, paint]
   ====================================================================== */
function loft(b, rings, o = {}){
  const n = o.n || 12, e = 2/(o.sq || 2.3), zAxis = o.axis === "z", R = rings.length, P = [], keep = b.bone, look = b.look;
  for(const r of rings){ const row = []; for(let k = 0; k < n; k++){ const a = k/n*2*PI, c = cos(a), s = sin(a), u = Math.sign(c)*abs(c)**e*r[3], v = Math.sign(s)*abs(s)**e*r[4]; row.push(zAxis ? [r[0]+u, r[1]+v, r[2]] : [r[0]+u, r[1], r[2]+v]); } P.push(row); }
  let sign = 0; const N = P.map((row, i) => row.map((p, k) => { const up = P[min(R-1, i+1)][k], dn = P[max(0, i-1)][k], q = cross(sub(row[(k+1)%n], row[(k+n-1)%n]), sub(up, dn)); sign += dot(q, sub(p, rings[i])); return q; })); sign = sign < 0 ? -1 : 1;
  const code = r => (r[5]||0) + 32*(r[6]||0) + 1024*Math.round((r[6] == null ? 0 : r[7]||0)*63), tri = (a, c, d) => { const v = b.v, g = i => [v[i*13], v[i*13+1], v[i*13+2]], f = cross(sub(g(c), g(a)), sub(g(d), g(a))), m = [v[a*13+3]+v[c*13+3]+v[d*13+3], v[a*13+4]+v[c*13+4]+v[d*13+4], v[a*13+5]+v[c*13+5]+v[d*13+5]]; dot(f, m) < 0 ? b.i.push(a, d, c) : b.i.push(a, c, d); };
  const lay = i => { b.bone = code(rings[i]); return P[i].map((p, k) => { const q = N[i][k]; return b.vert(p, norm([q[0]*sign, q[1]*sign, q[2]*sign])); }); };
  let last = null; for(let i = 0; i < R; i++){ let row; if(rings[i][8] && i){ row = lay(i); join(last, row); b.look = rings[i][8]; row = lay(i); } else{ if(rings[i][8]) b.look = rings[i][8]; row = lay(i); if(last) join(last, row); } last = row; }
  function join(A, B){ for(let k = 0; k < n; k++){ const m = (k+1)%n; tri(A[k], A[m], B[m]); tri(A[k], B[m], B[k]); } }
  for(const [i, d] of [[0, -1], [R-1, 1]]){ if(o.open) break; const q = zAxis ? [0,0,1] : [0,1,0], up = (zAxis ? rings[R-1][2]-rings[0][2] : rings[R-1][1]-rings[0][1]) > 0 ? d : -d, nn = q.map(v => v*up); b.look = i ? b.look : rings[0][8] || look; b.bone = code(rings[i]); const c = b.vert(rings[i].slice(0, 3), nn), E = P[i].map(p => b.vert(p, nn)); for(let k = 0; k < n; k++) tri(c, E[k], E[(k+1)%n]); }
  b.bone = keep; b.look = look; return b;
}
const paint = (c, r = .8, m = 0, t = 0) => [c, r, m, t];
const TEAMC = paint([.5,.5,.5], .86, 0, 1), TEAMD = paint([.36,.36,.36], .86, 0, 1), KHAKI = paint([.125,.118,.092], .9), KHAKI2 = paint([.098,.092,.07], .9), VEST = paint([.034,.037,.040], .82), WEB = paint([.052,.055,.055], .78), INK = paint([.02,.021,.024], .7), RUB = paint([.014,.014,.016], .92), SKIN = paint([.46,.275,.185], .62), GLOVE = paint([.036,.037,.041], .82), PAD = paint([.075,.077,.082], .55), LEATH = paint([.030,.023,.017], .74), GLASS = paint([.035,.045,.06], .08, .6), STEELP = paint([.42,.43,.45], .35, .9);

/* ======================================================================
   HANDS. Wrist at 0,0,0 · fingers point north (-z) · palm down (-y) · this is a right hand (thumb on -x); s = -1 mirrors it.
   Bones: 0 upper arm, 1 forearm, 2 palm, 3-5 index, 6-8 middle, 9-11 ring, 12-14 little, 15-17 thumb
   ====================================================================== */
const FING = [{x:-.0310, z:-.0930, l:[.043,.027,.022], r:.0098}, {x:-.0102, z:-.0975, l:[.047,.031,.023], r:.0102}, {x:.0108, z:-.0945, l:[.043,.029,.022], r:.0098}, {x:.0305, z:-.0865, l:[.034,.022,.020], r:.0088}];
const THUMB = {p:[-.0290,-.0100,-.0330], l:[.040,.032,.027], r:.0118}, THB = s => M4.all(M4.ry(.72*s), M4.rx(-.30), M4.rz(.5*s)), FORE = .265;
/* joints of the hand for a grip: f = [[bend, bend, bend, spread] x4, [up, in, bend, bend]] */
function handBones(f, s, out, at){
  const put = (i, m) => out.set(m, (at+i)*16);
  FING.forEach((g, i) => { const c = f[i]; let m = M4.all(M4.move(g.x*s, 0, g.z), M4.ry((c[3]||0)*s), M4.rx(-c[0])); put(3+i*3, m); m = M4.all(m, M4.move(0, 0, -g.l[0]), M4.rx(-c[1])); put(4+i*3, m); m = M4.all(m, M4.move(0, 0, -g.l[1]), M4.rx(-c[2])); put(5+i*3, m); });
  const t = f[4]; let m = M4.all(M4.move(THUMB.p[0]*s, THUMB.p[1], THUMB.p[2]), M4.ry(t[1]*s), M4.rx(t[0]), THB(s)); put(15, m); m = M4.all(m, M4.move(0, 0, -THUMB.l[0]), M4.ry(-t[2]*s)); put(16, m); m = M4.all(m, M4.move(0, 0, -THUMB.l[1]), M4.ry(-t[3]*s)); put(17, m);
}
/* finger points are stored next to their own joint, so a finger bone needs no "rest pose" */
function digit(b, r, l, k, glove, tip){
  const J = [[0, l[0]], [l[0], l[1]], [l[0]+l[1], l[2]]]; void J;
  for(let i = 0; i < 3; i++){ const a = r*(1-i*.085), c = r*(1-(i+1)*.085), L = l[i], p = i === 2 && tip ? glove : glove; b.bone = 0;
    loft(b, i < 2 ? [[0,0,a*.7,a*.62,a*.6,k+i,null,0,p],[0,0,a*.25,a*.96,a*.93,k+i],[0,0,-L*.3,a*.97,a*.95,k+i],[0,.0006,-L*.72,c*.96,c*.95,k+i],[0,0,-L,c*1.0,c*.97,k+i],[0,0,-L-c*.55,c*.72,c*.7,k+i]] : [[0,0,a*.7,a*.62,a*.6,k+i,null,0,p],[0,0,a*.25,a*.97,a*.94,k+i],[0,-.0004,-L*.45,a*.95,a*.9,k+i],[0,-.0008,-L*.78,a*.82,a*.74,k+i],[0,-.0012,-L*.95,a*.52,a*.46,k+i],[0,-.0014,-L,a*.2,a*.18,k+i]], {axis:"z", n:10, sq:2.2}); }
}
function handShape(b, s, k0, glove = GLOVE, bare = false){   // palm and fingers; k0 = where bone 2 sits in this mesh
  const g = glove; b.bone = k0;
  loft(b, [[0,-.001,.014,.0255,.0185,k0,null,0,g],[0,-.001,-.004,.0290,.0180,k0],[-.001*s,-.002,-.028,.0365,.0175,k0],[-.001*s,-.0015,-.058,.0415,.0160,k0],[0,.0,-.084,.0418,.0140,k0],[0,.0,-.0985,.0370,.0110,k0],[0,-.001,-.1045,.0280,.0070,k0]], {axis:"z", n:18, sq:3.0});
  b.on(k0); b.look = g; b.ball(-.0215*s,-.0115,-.036,.0165,.0115,.0270).ball(.021*s,-.0105,-.034,.0135,.0095,.0290);
  /* knuckle guard, back plate and strap */
  if(!bare) b.look = PAD; FING.forEach(q => b.ball(q.x*s, .0085, q.z+.002, .0092, .0068, .0098)); b.box(.001*s,.0148,-.052,.050,.0055,.034,.0026); b.look = WEB; b.box(0,-.001,-.002,.0610,.0400,.020,.0085); b.look = INK; b.box(.006*s,.0185,-.002,.022,.0045,.017,.0015);
  FING.forEach((q, i) => digit(b, q.r, q.l, k0+1+i*3, g, PAD)); digit(b, THUMB.r, THUMB.l, k0+13, g, PAD);
}
/* your own arm: a sleeve that bends at the elbow, a cuff and a hand */
function makeHand(s){
  const b = new Mesher(), T = TEAMC, D = TEAMD, f = [];
  /* cloth folds: the sleeve gets a little wider and narrower along its length */
  const Z = [[.018,.0300,.0285,GLOVE],[.034,.0335,.0320],[.050,.0345,.0330],[.052,.0385,.0370,KHAKI2],[.062,.0405,.0385],[.074,.0395,.0378],[.076,.0410,.0392,KHAKI],[.098,.0432,.0412],[.112,.0420,.0402],[.134,.0458,.0440],[.150,.0444,.0428],[.176,.0484,.0466],[.194,.0474,.0459],[.195,.0500,.0486,D],[.198,.0508,.0494,T],[.228,.0516,.0502],[.231,.0508,.0494,KHAKI],[.244,.0492,.0482],[FORE,.0520,.0510],[.290,.0522,.0512],[.315,.0545,.0535],[.345,.0540,.0530],[.420,.0590,.0580],[.560,.0640,.0630]];
  for(const [z, w, h, p] of Z){ const k = smooth((z-(FORE-.05))/.1); f.push([0, -.001, z, w, h, 1, 0, k, p]); } loft(b, f, {axis:"z", n:18, sq:2.1, open:true});
  handShape(b, s, 2); return b;
}

/* ---------- grips: where the wrist goes and how the fingers bend, measured on the gun ---------- */
const grab = (R, c, h) => { const w = M4.at(R, ...h); return M4.mul(M4.move(c[0]-w[0], c[1]-w[1], c[2]-w[2]), R); };
const G5 = (a, b, c, d, t) => [a, b, c, d, t];
const POSE = {
  grip:G5([.30,.62,.30,.02],[1.12,1.42,.72,0],[1.16,1.45,.75,0],[1.20,1.42,.75,-.04],[-.18,-.34,.42,.35]), pull:G5([.42,.98,.42,.02],[1.12,1.42,.72,0],[1.16,1.45,.75,0],[1.20,1.42,.75,-.04],[-.18,-.34,.42,.35]),
  fore:G5([.72,.92,.50,.06],[.74,.96,.52,.01],[.76,.98,.52,-.03],[.78,1.0,.52,-.08],[.30,-.10,.12,.18]), cup:G5([.80,1.18,.62,.02],[.82,1.22,.62,0],[.86,1.22,.62,0],[.90,1.22,.62,-.03],[.10,-.42,.12,.10]),
  mag:G5([.62,.88,.42,.04],[.66,.92,.42,0],[.68,.94,.42,-.02],[.72,.94,.42,-.06],[.02,-.10,.25,.25]), pinch:G5([.62,1.02,.45,.02],[.70,1.10,.50,0],[1.25,1.45,.8,0],[1.35,1.45,.8,0],[-.10,-.30,.45,.42]), hook:G5([.55,1.20,.70,.0],[.62,1.24,.72,0],[1.2,1.4,.8,0],[1.3,1.4,.8,0],[.1,-.05,.3,.3]),
  open:G5([.22,.30,.18,.10],[.20,.30,.18,.02],[.24,.34,.2,-.05],[.30,.4,.24,-.13],[.12,.12,.12,.12]), fist:G5([1.25,1.45,.72,0],[1.28,1.48,.75,0],[1.32,1.48,.78,0],[1.36,1.45,.8,-.03],[-.42,-.52,.55,.55]), knife:G5([.98,1.38,.70,.03],[1.10,1.42,.74,0],[1.18,1.45,.76,0],[1.26,1.44,.78,-.04],[-.30,-.46,.38,.30]),
  ball:G5([.62,.72,.42,.10],[.62,.74,.42,.02],[.66,.76,.42,-.05],[.74,.8,.45,-.13],[-.10,.02,.3,.3]), point:G5([.18,.22,.12,0],[1.15,1.35,.7,0],[1.25,1.42,.75,0],[1.3,1.42,.75,0],[-.35,-.45,.45,.4]), guard:G5([.75,.95,.5,.04],[.82,1.0,.52,0],[.9,1.05,.55,-.03],[1.0,1.05,.58,-.07],[-.1,-.2,.3,.3]), relax:G5([.45,.55,.3,.05],[.5,.6,.32,0],[.56,.66,.35,-.03],[.64,.7,.4,-.08],[0,0,.2,.2])};
const RG = tilt => M4.all(M4.rx(tilt), M4.ry(-.10), M4.rz(-PI/2)), LF = (yaw = -.62) => M4.all(M4.ry(yaw), M4.rx(.16), M4.rz(PI-.12)), LP = M4.all(M4.rx(-.34), M4.ry(.18), M4.rz(PI/2+.12)), LM = M4.all(M4.ry(-.30), M4.rx(.30), M4.rz(PI*.62)), LT = M4.all(M4.ry(-.95), M4.rx(-.15), M4.rz(.35)), LB = M4.all(M4.ry(-.25), M4.rx(.85), M4.rz(PI*.75));
const HC = [0,-.0310,-.0820], HW = [0,-.0420,-.0880];
/* the knife sits across the palm, blade out past the thumb and leaning forward */
const KH = basis([0,1,0], [-.60,0,.80], [.80,0,.60], [.002,-.0315,-.0850]), KNIFE_H = M4.inv(KH);
const GRIPS = {
  ak47:{r:[RG(-.30),[0,-.052,.020]], l:[LF(),[0,.028,-.36]], mag:[0,-.105,-.150], bolt:[.034,.056,-.152], top:false}, m4a1:{r:[RG(-.34),[0,-.050,.020]], l:[LF(),[0,.045,-.335]], mag:[0,-.095,-.130], bolt:[-.02,.052,-.09], top:false}, mp5:{r:[RG(-.28),[0,-.056,.016]], l:[LF(),[0,.020,-.285]], mag:[0,-.095,-.145], bolt:[-.020,.072,-.30], top:false},
  nova:{r:[RG(-.44),[0,-.050,.026]], l:[LF(),[0,.022,-.385]], mag:[0,-.012,-.10], bolt:null}, awp:{r:[RG(-.22),[0,-.050,.022]], l:[LF(),[0,.010,-.32]], mag:[0,-.075,-.150], bolt:[.062,.024,.028]},
  glock:{r:[RG(-.30),[0,-.045,.018]], l:[LP,[.002,-.050,.012]], mag:[0,-.115,.040], bolt:[0,.050,.004], small:true}, deagle:{r:[RG(-.26),[0,-.046,.020]], l:[LP,[.002,-.050,.014]], mag:[0,-.122,.040], bolt:[0,.056,.010], small:true}, knife:{},
  xm:{r:[RG(-.36),[0,-.050,.024]], l:[LF(),[0,.012,-.350]], mag:[0,-.012,-.10], bolt:null}, mac10:{r:[RG(-.12),[0,-.046,.014]], l:[LM,[0,-.012,-.150]], mag:[0,-.165,.014], bolt:[0,.074,-.070], small:true}, galil:{r:[RG(-.32),[0,-.052,.022]], l:[LF(),[0,.024,-.350]], mag:[0,-.105,-.150], bolt:[.034,.062,-.152]},
  ssg:{r:[RG(-.34),[0,-.046,.022]], l:[LF(),[0,.010,-.32]], mag:[0,-.062,-.150], bolt:[.062,.024,.028]}, lmg:{r:[RG(-.32),[0,-.052,.020]], l:[LF(),[0,.014,-.370]], mag:[-.018,-.115,-.125], bolt:[-.040,.050,-.128]}, usp:{r:[RG(-.28),[0,-.045,.019]], l:[LP,[.002,-.050,.013]], mag:[0,-.118,.040], bolt:[0,.052,.004], small:true},
};
for(const k in GRIPS){ const g = GRIPS[k]; if(!g.r){ g.R = KNIFE_H; g.L = null; continue; } g.R = grab(...g.r, HC); g.L = grab(...g.l, g.small ? HW : HC); g.R0 = {p:org(g.R), q:quat(g.R), f:POSE.grip}; g.L0 = {p:org(g.L), q:quat(g.L), f:g.small ? POSE.cup : POSE.fore}; }
const hold = (R, c, f, h = HC) => { const m = grab(R, c, h); return {p:org(m), q:quat(m), f}; };
const fmix = (a, b, k) => a.map((r, i) => r.map((v, j) => mix(v, b[i][j], k)));
/* a hand travelling through grips: [[time, grip], ...] */
function trip(keys, t){ let i = 0; while(i < keys.length-2 && keys[i+1][0] <= t) i++; const A = keys[i], B = keys[i+1], k = smooth((t-A[0])/(B[0]-A[0])), p = kf(keys.map(q => [q[0], ...q[1].p]), t); return {p, q:qmix(A[1].q, B[1].q, k), f:fmix(A[1].f, B[1].f, smooth(k*1.15))}; }

/* ======================================================================
   RELOADS. t = seconds in, d = how long it takes. The same moves drive your hands, other soldiers and the sounds.
   Returns: tilt [x, y, z, pitch, yaw, roll] of the gun · L: left hand · mag: where the magazine is · bolt: how far it's pulled
   ====================================================================== */
const kin = w => GUNS[w]?.like || w;   // new guns move like the old one they resemble
const TIMES = w => { const s = GRIPS[w] && GRIPS[w].small; return s ? {out:.20, inn:.60, bolt:.82} : kin(w) === "awp" ? {out:.22, inn:.52, bolt:.74} : {out:.23, inn:.58, bolt:.80}; };
const shells = d => max(1, min(6, floor((d-.7)/.38)));
const MAGS = {};
function reloadAt(w, t, d){
  const g = GRIPS[w], u = t/d; if(!g || !g.r) return null;
  if(kin(w) === "nova"){   // one shell at a time, then rack it
    const n = shells(d), S = .38, i = clamp(floor((t-.08)/S), 0, n-1), q = (t-.08-i*S)/S, on = t > .08 && t < .08+n*S, under = hold(LM, [0,-.045,-.085], POSE.pinch), feed = hold(LM, [0,-.004,-.120], POSE.pinch), low = hold(LM, [-.10,-.24,.02], POSE.pinch), end = .08+n*S, k = smooth(t/.2)*(1-smooth((t-end)/.22)), pump = w !== "nova" ? 0 : kf([[d-.52,0],[d-.40,1],[d-.33,1],[d-.20,0]], t)[0];
    let L; if(t < .08) L = trip([[0, g.L0],[.08, mixHand(g.L0, low, .5)]], t); else if(on) L = trip([[0, low],[.36, under],[.56, feed],[.66, feed],[1, low]], i === 0 ? max(q, 0) : q); else L = trip([[end, low],[end+.2, g.L0],[d, g.L0]], t);
    if(pump > 0) L = {...L, p:add(L.p, [0,0,.095*pump])}; return {tilt:[-.02*k,.045*k,.03*k,.30*k,.10*k,-.62*k], L, mag:null, bolt:pump*.095, shell:on && q > .02 && q < .6};
  }
  const T = TIMES(w), o = T.out, a = T.inn, b = T.bolt, s = g.small, c = g.mag, R = s ? LM : LM, at = hold(R, c, POSE.mag), pull = hold(R, [c[0]-.03, c[1]-.10, c[2]+.03], POSE.mag), pouch = hold(R, [-.17,-.42,.12], POSE.mag), below = hold(R, [c[0]-.012, c[1]-.085, c[2]+.018], POSE.mag), seat = hold(R, [c[0], c[1]+.006, c[2]], POSE.mag);
  const B = g.bolt, rack = kin(w) === "ak47" ? hold(LB, [B[0]+.004, B[1]-.004, B[2]], POSE.hook) : s ? hold(LT, [B[0], B[1]+.004, B[2]], POSE.hook, [0,-.030,-.100]) : hold(LT, [B[0]-.01, B[1]+.01, B[2]], POSE.hook, [0,-.030,-.100]), far = s ? .040 : kin(w) === "m4a1" ? .05 : .075, back = {...rack, p:add(rack.p, [0,0,far])};
  let bolt = 0, L, Rr = null;
  if(kin(w) === "awp"){ L = trip([[0, g.L0],[o-.05, at],[o, at],[o+.08, pull],[(o+a)/2-.02, pouch],[a-.07, below],[a, seat],[a+.05, at],[a+.18, g.L0],[1, g.L0]], u); const z = boltAt((u-(b-.06))*d, .56); bolt = z.back; Rr = z.k ? z : null; }
  else{ bolt = kf([[b-.03,0],[b+.015,far],[b+.03,far],[b+.05,0]], u)[0]; L = trip([[0, g.L0],[o-.06, at],[o, at],[o+.07, pull],[(o+a)/2-.02, pouch],[a-.08, below],[a, seat],[a+.045, at],[b-.05, rack],[b-.03, rack],[b+.015, back],[b+.05, {...back, p:add(back.p, [-.01,.02,.02])}],[.97, g.L0],[1, g.L0]], u); }
  /* the magazine is in the hand from the moment it's pulled until it clicks in */
  const inHand = u > o && u < a, base = MAGS[w] || (MAGS[w] = M4.inv(place(at.p, at.q))), mag = inHand ? M4.mul(place(L.p, L.q), base) : null, gone = u > (o+a)/2-.045 && u < (o+a)/2+.0;
  const tilt = s ? kf([[0,0,0,0,0,0,0],[o-.06,-.035,.035,.03,.22,.10,-.34],[o+.02,-.035,.045,.03,.28,.12,-.40],[(o+a)/2,-.045,.030,.04,.22,.16,-.30],[a-.03,-.040,.035,.04,.26,.14,-.36],[a+.015,-.040,.052,.04,.32,.14,-.33],[a+.07,-.03,.03,.03,.16,.10,-.18],[b-.02,-.03,.02,.04,.10,.16,.22],[b+.02,-.03,.02,.065,.13,.16,.24],[b+.07,-.02,.01,.0,.04,.08,.08],[1,0,0,0,0,0,0]], u)
    : kf([[0,0,0,0,0,0,0],[o-.05,-.03,.030,.02,.20,.08,-.36],[o+.03,-.03,.018,.02,.17,.10,-.44],[(o+a)/2,-.04,.012,.03,.13,.12,-.34],[a-.04,-.035,.022,.03,.18,.10,-.40],[a+.012,-.035,.044,.03,.24,.10,-.36],[a+.07,-.025,.025,.03,.15,.08,-.12],[b-.03,-.02,.02,.03,.10,.06,kin(w) === "ak47" ? .42 : .20],[b+.02,-.02,.018,.06,.13,.05,kin(w) === "ak47" ? .46 : .22],[b+.07,-.01,.004,-.01,.03,.02,.08],[1,0,0,0,0,0,0]], u);
  return {tilt, L, mag, hideMag:gone, bolt, R:Rr};
}
const mixHand = (a, b, k) => ({p:mix3(a.p, b.p, k), q:qmix(a.q, b.q, k), f:fmix(a.f, b.f, k)});
/* the sniper's bolt: hand to the handle, up, back, forward, down, hand home. t = seconds since it started */
function boltAt(t, d){ if(t <= 0 || t >= d) return {k:0, back:0, up:0}; const u = t/d, up = kf([[.14,0],[.28,1],[.72,1],[.84,0]], u)[0], back = kf([[.28,0],[.48,.085],[.54,.085],[.72,0]], u)[0], k = smooth(u/.14)*(1-smooth((u-.84)/.16)); return {k, back, up}; }
const boltHand = z => hold(M4.all(M4.ry(-.25), M4.rx(-.15), M4.rz(-PI/2+.55+z.up*.7)), [.060-.012*z.up, .024+.058*z.up, .028+z.back], POSE.hook);

/* ======================================================================
   YOUR OWN VIEW: gun and hands on screen
   ====================================================================== */
const V0 = () => ({gun:"", t:0, sl:0, shot:9, phase:0, mv:0, side:0, crouch:0, air:0, pull:0, n:0, slash:1, kt:9, plant:0, rz:new Spring(260, 24), rp:new Spring(210, 20), rr:new Spring(190, 17), ry:new Spring(200, 19), sx:new Spring(95, 13), sy:new Spring(95, 13), dip:new Spring(120, 13), wasKick:0, wasStab:0, wasAir:false});
/* turning the gun over in your hands to look at it. k = 0 to 1 */
const LOOK = [[0,0,0,0,0,0,0],[.16,-.05,.035,.05,.12,.62,-.34],[.40,-.055,.040,.05,.16,.72,-.42],[.56,-.015,.055,.03,.22,-.42,.62],[.80,-.010,.060,.03,.26,-.52,.72],[.92,-.005,.01,.0,.04,-.06,.08],[1,0,0,0,0,0,0]];
const AT = {glock:-.40, deagle:-.40, usp:-.40, mac10:-.38, ak47:-.31, galil:-.31, mp5:-.29};
const DRAW = {long:[[0,.10,-.30,.10,-1.05,.55,.75],[.40,.03,-.055,.035,-.26,.16,.22],[.68,-.004,.006,-.008,.045,-.02,-.05],[1,0,0,0,0,0,0]], small:[[0,.05,-.26,.12,-1.1,.15,-.35],[.45,.005,.012,-.02,.16,.02,.10],[.72,0,-.004,.004,-.03,0,-.02],[1,0,0,0,0,0,0]]};
/* knife: x, y, z of the fist, then where the blade points (yaw, pitch, roll) */
const KIDLE = [.150,-.165,-.400,-.62,.70,.16];
const KDRAW = [[0,.24,-.44,-.26,.9,-.6,1.5],[.38,.165,-.150,-.38,-.25,1.10,-.35],[.66,.146,-.172,-.405,-.70,.62,.24],[1,...KIDLE]];
const KCUT = [
  [[0,...KIDLE],[.16,.285,-.050,-.38,.42,.95,-.70],[.25,.215,-.075,-.44,.10,.72,-1.00],[.36,.030,-.130,-.50,-.62,.48,-1.20],[.47,-.150,-.185,-.45,-1.30,.30,-1.25],[.60,-.185,-.235,-.39,-1.50,.24,-1.05],[1,...KIDLE]],
  [[0,...KIDLE],[.17,-.055,-.075,-.40,-1.55,.62,.95],[.26,-.010,-.095,-.45,-1.25,.58,1.15],[.37,.120,-.135,-.50,-.45,.55,1.30],[.48,.255,-.185,-.45,.32,.42,1.25],[.61,.275,-.235,-.39,.50,.34,.95],[1,...KIDLE]]];
function handAt(out, s, H, view){   // H: wrist frame in front of the camera; the arm runs back to a shoulder that's out of sight
  const w = org(H), sh = [.23*s, -.40, .10], z = [H[8], H[9], H[10]], d = norm(add(norm(sub(sh, w)), z, .55)), up = [H[4], H[5], H[6]], elbow = add(w, d, FORE), d2 = norm(add(norm(sub(sh, elbow)), [0,-.25,.35]));
  const iH = M4.inv(H); out.set(M4.mul(iH, M4.mul(reach(elbow, d2, up), M4.move(0, 0, -FORE))), 0); out.set(M4.mul(iH, reach(w, d, up)), 16); out.set(M4.id(), 32); void view;
}
const NB = 20, blank = () => { const a = new Float32Array(16*NB); for(let i = 0; i < NB; i++) a.set(M4.id(), i*16); return a; };
/* st: what this view remembers. v: what's going on. Returns the things to draw, each with a frame in front of the camera (x right, y up, -z ahead) */
function viewmodel(st, v, dt, asp){
  const gun = v.gun, g = GRIPS[gun], G = GUNS[gun], knife = gun === "knife", small = !!g.small, out = [];
  if(st.gun !== gun || st.who !== v.who){ st.gun = gun; if(st.who !== v.who) Object.assign(st, V0(), {gun, who:v.who}); st.t = 0; st.kt = 9; st.shot = 9; st.n = 0; }
  st.t += dt; st.shot += dt; st.kt += dt;
  /* a shot kicks the springs; what follows is their own swing back */
  if(!knife && v.kick > st.wasKick+.2){ const p = {ak47:1, m4a1:.75, mp5:.55, nova:2.5, awp:2.7, glock:1.1, deagle:2.3, xm:1.9, mac10:.42, galil:.9, ssg:2.1, lmg:.85, usp:.95}[gun] || 1, q = mix(1, .5, v.aim); st.shot = 0; st.n++; st.rz.hit(p*1.05*mix(1, .8, v.aim)); st.rp.hit(p*(small ? 3.0 : 1.35)*q); st.rr.hit(p*(Math.random()-.42)*2.3*q); st.ry.hit(p*(Math.random()-.5)*.9*q); } st.wasKick = v.kick;
  if(knife && v.stab > st.wasStab+.2){ st.kt = 0; st.slash ^= 1; } st.wasStab = v.stab;
  if(v.air && !st.wasAir) st.dip.hit(v.vy > 1 ? -.55 : 0); if(!v.air && st.wasAir) st.dip.hit(-.95-min(6, abs(st.vy||0))*.13); st.wasAir = v.air; if(v.air) st.vy = v.vy;
  st.mv += (v.move-st.mv)*ease(9, dt); st.side += ((v.side||0)-st.side)*ease(7, dt); st.crouch += ((v.crouch||0)-st.crouch)*ease(9, dt); st.air += ((v.air ? clamp((v.vy||0)*.16, -1, 1) : 0)-st.air)*ease(8, dt); st.sl += ((v.slide ? 1 : 0)-st.sl)*ease(v.slide ? 14 : 8, dt); st.phase += dt; st.pull += ((st.shot < .09 ? 1 : 0)-st.pull)*ease(38, dt);
  const ads = smooth(v.aim), e = 1-ads*.88, sx = st.sx.step(dt, clamp(v.swayX, -.05, .05)), sy = st.sy.step(dt, clamp(v.swayY, -.05, .05)), kz = st.rz.step(dt), kp = st.rp.step(dt), kr = st.rr.step(dt), ky = st.ry.step(dt), dip = st.dip.step(dt), W = v.walk, mv = st.mv, br = st.phase;
  /* steps: a lazy figure of eight; breathing when still */
  const bx = sin(W)*.0105*mv, by = (cos(2*W)-1)*.0052*mv + sin(br*1.7)*.0014*(1-mv), roll = sin(W+.5)*.016*mv, base = M4.all(M4.move(bx*e + sx*.75*e - st.side*.010*e - st.sl*.030*e, by*e - st.sl*.022*e + sy*.75*e + dip*.055*e - st.air*.016*e - st.crouch*.004*e, mv*.006*e), M4.rx(sy*1.5*e + dip*.20*e + st.air*.05*e + sin(br*1.7+.6)*.0022*e), M4.ry(sx*1.7*e + bx*.5*e), M4.rz(-sx*2.0*e - roll*e - st.side*.045*e + st.crouch*.03*e + st.sl*.24*e));
  const near = asp < 1.4 ? .85 : 1, arm = (H, s, f, team = true) => { const B = blank(); handAt(B, s, H); handBones(f, s, B, 0); out.push({kind:s > 0 ? "handR" : "handL", m:H, B, team}); };

  /* ---------- planting and defusing: both hands on the job ---------- */
  st.plant += ((v.work ? 1 : 0)-st.plant)*ease(v.work ? 9 : 14, dt); const down = smooth(st.plant*1.15);
  if(v.work === "Plant"){
    const y = (1-down)*-.42, p = v.prog, set = smooth((p-.80)/.2), B = M4.all(M4.move(.0, -.235+y-set*.16, -.50-set*.05), M4.rx(.72-set*.42), M4.ry(sin(br*2.1)*.02)); out.push({kind:"bomb", m:B, B:blank()});
    /* six presses on the keypad, a different key each time */
    const n = p*9.5, i = floor(n), q = n-i, press = p < .80 ? sin(clamp((q-.30)/.42, 0, 1)*PI) : 0, key = [.09+((i*7)%3)*.03, .147, -.02+((i*5)%3)*.022], prev = [.09+(((i+8)*7)%3)*.03, .147, -.02+(((i+8)*5)%3)*.022], to = mix3(prev, key, smooth(q/.3)), tipH = M4.all(M4.ry(.42), M4.rx(-.62), M4.rz(-.25)), lift2 = .030-press*.031+set*.10, H = grab(tipH, [to[0]+set*.08, to[1]+lift2, to[2]+set*.05], [-.031,-.030,-.178]);
    arm(M4.mul(B, H), 1, POSE.point); arm(M4.mul(B, grab(M4.all(M4.ry(-.35), M4.rx(-.05), M4.rz(PI/2+.35)), [-.200,.048,.02], [0,-.020,-.075])), -1, fmix(POSE.mag, POSE.open, set)); return {out, g:base, e};
  }
  if(v.work === "Defuse"){
    const y = (1-down)*-.4, a = br*2.3, pl = M4.all(M4.move(.085+sin(a)*.012, -.175+y+cos(a*1.3)*.008, -.47+sin(a*.7)*.015), M4.rx(-.35+sin(a*1.1)*.05), M4.ry(.35+sin(a*.8)*.08), M4.rz(-.35)), bite = max(0, sin(a*1.6))**4; if(v.kit) out.push({kind:"pliers", m:pl, B:(() => { const B = blank(); B.set(M4.ry(.16-bite*.15), 16); B.set(M4.ry(-.16+bite*.15), 32); return B; })()});
    arm(M4.mul(pl, grab(M4.all(M4.rx(-.15), M4.ry(-.12), M4.rz(-PI/2+.5)), [0,-.004,.085], HC)), 1, v.kit ? fmix(POSE.knife, POSE.mag, bite*.4) : fmix(POSE.pinch, POSE.open, bite*.5)); arm(M4.all(M4.move(-.115+cos(a*.9)*.010, -.19+y+sin(a*1.2)*.008, -.37), M4.ry(-.42+sin(a*.6)*.06), M4.rx(-.18), M4.rz(.55)), -1, fmix(POSE.pinch, POSE.relax, .5+.5*sin(a*1.4))); return {out, g:base, e};
  }

  /* ---------- the knife ---------- */
  if(knife){
    const cut = st.kt < .50, dr = clamp(st.t/.5, 0, 1), k = cut ? kf(KCUT[st.slash], st.kt/.50) : dr < 1 ? kf(KDRAW, dr) : KIDLE, low = (1-st.crouch*.1), idle = cut ? .25 : 1;
    const m = M4.all(base, M4.move(k[0]*near + sin(br*1.3)*.002*idle, (k[1]+sin(br*1.7)*.003*idle)*low, k[2]), M4.ry(-k[3]), M4.rx(k[4]), M4.rz(k[5]+(v.look > 0 && !cut ? smooth(clamp((v.look-.1)/.55, 0, 1))*2*PI : 0))), H = M4.mul(m, KNIFE_H), fast = cut ? max(0, 1-abs(st.kt/.5-.36)/.16) : 0;
    out.push({kind:"gun", gun, m, B:blank()}); arm(H, 1, POSE.knife);
    /* the free hand is up as a guard, and swings against the cut */
    const s = cut ? sin(clamp(st.kt/.5, 0, 1)*PI)*(st.slash ? -1 : 1) : 0, up = smooth((st.t-.05)/.4); arm(M4.all(base, M4.move((-.185-s*.045)*near, -.215-(1-up)*.25+sin(br*1.7+1)*.003-abs(s)*.03+throwDip(v)*-.3, -.355+s*.05), M4.ry(-.55-s*.25), M4.rx(.55), M4.rz(-.55)), -1, POSE.guard); toss(); return {out, g:m, e, swipe:fast};
  }

  /* ---------- guns ---------- */
  const a = G.at, d = v.rd || 2, rl = v.reload > 0 ? reloadAt(gun, clamp(v.reload, 0, 1)*d, d) : null, dr = clamp(st.t/.5, 0, 1), dk = dr < 1 ? kf(small ? DRAW.small : DRAW.long, dr) : null, r = rl ? rl.tilt : [0,0,0,0,0,0], arc = sin(ads*PI);
  let hx = 0, hy = 0, hz = 0, hp = 0, hr = 0, bolt = rl ? rl.bolt : 0, L = rl ? rl.L : g.L0, R = {...g.R0, f:fmix(POSE.grip, POSE.pull, st.pull)}, bz = {k:0, back:0, up:0};
  if(gun === "nova" && !rl && st.shot < .75){ const t = st.shot, p = kf([[.27,0],[.36,1],[.42,1],[.54,0]], t)[0], w = kf([[.18,0],[.34,1],[.46,.7],[.66,0]], t)[0]; bolt = .095*p; L = {...L, p:add(L.p, [0,0,bolt])}; hp = .10*w; hr = -.10*w; hz = .018*p; hy = -.010*w; }
  if(kin(gun) === "awp"){ if(rl) bz = rl.R || bz; else if(st.shot < 1.35 && st.n) bz = boltAt(st.shot-.33, .72); if(bz.k){ bolt = bz.back; hr = -.20*bz.k; hp = .05*bz.k+bz.back*.5; hx = -.01*bz.k; hz = bz.back*.25; R = mixHand({...g.R0}, boltHand(bz), bz.k); } }
  if(!bolt && st.shot < .075 && gun !== "nova" && kin(gun) !== "awp") bolt = sin(st.shot/.075*PI)*(small ? .036 : .055); if(small && v.empty && !rl) bolt = .034; if(small && rl && v.empty0 && v.reload < TIMES(gun).bolt) bolt = max(bolt, .034);
  if(v.look > 0 && !rl){ const k = kf(LOOK, v.look), n = 1-ads; for(let i = 0; i < 6; i++) r[i] = k[i]*n; }
  const td = throwDip(v), D = dk || [0,0,0,0,0,0], q = 1-ads*.55;
  const m = M4.all(base, M4.move(mix(a[0]*near, 0, ads) + r[0] + D[0] + hx + ky*.02*e - td*.03, mix(a[1], -G.s, ads) + r[1] + D[1] + hy - arc*.012 + kp*.012*(small ? 1 : .6)*q - td*.13, mix(a[2], AT[gun] ?? -.30, ads) + r[2] + D[2] + hz + kz*.62*q), M4.rx(r[3] + D[3] + hp + kp*(small ? .78 : .52)*q - td*.5), M4.ry(-(r[4] + D[4]) + ky*.55*q), M4.rz(r[5] + D[5] + hr + kr*.34*q + arc*.07 - td*.25));
  /* the gun's own moving parts */
  const B = blank(); if(rl && rl.mag) B.set(rl.hideMag ? M4.move(0, -9, 0) : rl.mag, 16); if(bolt || bz.up){ B.set(kin(gun) === "awp" ? M4.all(M4.move(.022, .053, bolt), M4.rz(bz.up*1.05), M4.move(-.022, -.053, 0)) : M4.move(0, 0, bolt), 32); }
  out.push({kind:"gun", gun, m, B}); arm(M4.mul(m, place(R.p, R.q)), 1, R.f);
  if(td < .02) arm(M4.mul(m, place(L.p, L.q)), -1, L.f); if(rl && rl.shell) out.push({kind:"shell", m:M4.all(m, place(L.p, L.q), M4.move(-.020, -.045, -.150)), B:blank()}); toss(); return {out, g:m, e};

  /* ---------- a throw: the left hand comes up with it, back past the shoulder and over ---------- */
  function toss(){ if(!v.toss) return; const u = 1-v.toss, k = kf([[0,-.20,-.42,-.30,-.2,-.5,.4],[.22,-.150,-.105,-.40,-.25,.25,.5],[.36,-.215,.035,-.28,-.1,1.05,.55],[.50,-.075,.060,-.50,.05,-.10,.35],[.64,-.030,-.120,-.56,.15,-.85,.25],[1,-.14,-.46,-.32,0,-.9,.3]], u), H = M4.all(base, M4.move(...k.slice(0, 3)), M4.ry(-k[3]), M4.rx(k[4]), M4.rz(k[5])); arm(H, -1, u < .48 ? POSE.ball : fmix(POSE.ball, POSE.open, smooth((u-.48)/.12))); if(u < .50) out.push({kind:v.nade || "frag", m:M4.all(H, M4.move(0, -.046, -.088), M4.rx(PI/2), M4.scale(.8, .8, .8)), B:blank()}); }
}
const throwDip = v => v.toss ? smooth((1-v.toss)/.16)*(1-smooth((1-v.toss-.70)/.3)) : 0;

/* ======================================================================
   SOLDIERS. Standing straight, arms down. Bones: 0 hips, 1 waist, 2 chest, 3 head, 4-6 right arm and hand, 7-9 left, 10-12 right leg and foot, 13-15 left
   ====================================================================== */
const J = [[0,.95,0],[0,1.06,0],[0,1.20,0],[0,1.505,0], [.188,1.415,.005],[.188,1.135,.005],[0,0,0], [-.188,1.415,.005],[-.188,1.135,.005],[0,0,0], [.098,.925,0],[.098,.495,0],[.098,.085,.005], [-.098,.925,0],[-.098,.495,0],[-.098,.085,.005]];
const UP = .28, FA = .245, TH = .43, SHN = .41;
function makeSoldier(){
  const b = new Mesher(), N = 14;
  /* trousers up to the belt, then shirt, all one skin */
  loft(b, [[0,.835,.0,.060,.070,0,null,0,KHAKI2],[0,.865,.002,.135,.098,0],[0,.915,.004,.166,.112,0],[0,.965,.002,.163,.108,0],[0,1.005,0,.156,.102,0,1,.35],[0,1.010,0,.158,.104,0,1,.4,TEAMC],[0,1.06,-.002,.153,.102,1,2,.15],[0,1.13,-.004,.160,.108,1,2,.55],[0,1.21,-.004,.172,.116,2,null,0],[0,1.30,-.002,.184,.118,2],[0,1.37,.0,.186,.108,2],[0,1.425,.004,.160,.090,2],[0,1.462,.008,.105,.072,2],[0,1.490,.008,.066,.060,2,3,.4]], {n:20, sq:2.5});
  loft(b, [[0,.985,0,.1655,.1125,0,null,0,LEATH],[0,1.022,0,.1645,.1120,0,1,.3]], {n:20, sq:2.6}); b.on(0); b.look = STEELP; b.box(0,1.004,-.114,.040,.030,.008,.003); b.look = WEB; b.box(.150,.975,.045,.05,.085,.085,.014).box(-.158,.985,.03,.045,.10,.095,.014).box(-.09,.985,.105,.09,.07,.05,.014).box(.06,.985,.108,.10,.08,.05,.016);
  /* plate carrier: front and back plates, side straps, pouches, radio */
  b.on(2); loft(b, [[0,1.115,-.004,.150,.128,1,2,.6,VEST],[0,1.135,-.004,.172,.137,1,2,.7],[0,1.22,-.004,.184,.143,2],[0,1.32,-.002,.186,.143,2],[0,1.375,0,.160,.132,2],[0,1.405,.002,.118,.116,2],[0,1.420,.004,.104,.104,2]], {n:20, sq:3.2});
  b.look = VEST; for(const x of [-.108,.108]) b.box(x,1.432,.004,.050,.030,.175,.012,{rz:x > 0 ? -.22 : .22});
  b.look = WEB; for(const x of [-.092, 0, .092]) b.box(x,1.175,-.152,.080,.120,.044,.012).box(x,1.232,-.158,.074,.028,.046,.008); b.box(0,1.318,-.147,.19,.062,.020,.007).box(0,1.27,.150,.23,.25,.055,.026).box(0,1.215,.182,.18,.10,.035,.016); b.look = INK; b.box(.132,1.352,-.135,.040,.085,.034,.007).tube(.146,.140,1.395,1.50,.0032,.0024,6,{up:1});
  b.look = TEAMC; b.box(0,1.325,-.159,.115,.034,.006,.002).box(0,1.352,.180,.15,.062,.008,.003);
  /* neck, face, balaclava line */
  loft(b, [[0,1.455,.006,.064,.062,2,3,.3,INK],[0,1.500,.002,.055,.056,3,2,.2],[0,1.540,-.004,.053,.056,3]], {n:N, open:true});
  loft(b, [[0,1.512,-.030,.030,.034,3,null,0,INK],[0,1.522,-.026,.046,.056,3],[0,1.548,-.016,.061,.079,3],[0,1.580,-.010,.070,.091,3],[0,1.592,-.009,.072,.0935,3,null,0,SKIN],[0,1.612,-.006,.0745,.0945,3],[0,1.645,-.002,.0765,.0960,3],[0,1.685,.002,.077,.095,3],[0,1.725,.004,.066,.082,3],[0,1.75,.005,.04,.05,3]], {n:18, sq:2.25});
  b.on(3); b.look = INK; b.ball(0,1.585,-.103,.0125,.0130,.0150); b.look = SKIN; b.box(0,1.613,-.101,.016,.034,.020,.007);
  /* ballistic glasses, helmet with cover, rails, headset and strap */
  b.look = GLASS; b.box(.034,1.640,-.0905,.056,.034,.014,.006,{ry:-.30}).box(-.034,1.640,-.0905,.056,.034,.014,.006,{ry:.30}); b.look = INK; b.box(0,1.655,-.099,.024,.007,.010,.002).box(.076,1.645,-.035,.006,.010,.085,.002).box(-.076,1.645,-.035,.006,.010,.085,.002);
  loft(b, [[0,1.662,.004,.1040,.1230,3,null,0,TEAMD],[0,1.672,.004,.1075,.1265,3,null,0,TEAMC],[0,1.700,.005,.1070,.1255,3],[0,1.735,.006,.1000,.1170,3],[0,1.765,.007,.0850,.0990,3],[0,1.788,.008,.0600,.0700,3],[0,1.800,.008,.0280,.0320,3],[0,1.8025,.008,.006,.007,3]], {n:22, sq:2.15});
  b.look = TEAMC; b.box(0,1.640,.095,.150,.060,.055,.022); b.look = INK; b.box(0,1.715,-.121,.040,.040,.016,.004,{rx:-.22}).box(.105,1.697,.004,.010,.020,.095,.003).box(-.105,1.697,.004,.010,.020,.095,.003); b.look = WEB; for(const s of [1, -1]) b.box(s*.090,1.622,.006,.030,.074,.060,.014).box(s*.079,1.560,-.030,.006,.080,.014,.002,{rx:.35}); b.look = INK; b.box(-.086,1.592,-.055,.006,.006,.070,.002,{ry:-.25});
  /* arms */
  for(const [s, u] of [[1, 4], [-1, 7]]){ const x = .188*s, y = q => 1.415-q;
    loft(b, [[x-.040*s,y(-.030),.005,.046,.050,2,u,.25,TEAMC],[x-.012*s,y(-.024),.005,.062,.064,2,u,.5],[x+.004*s,y(.010),.005,.066,.068,u,2,.3],[x+.004*s,y(.055),.005,.062,.066,u,2,.08],[x+.002*s,y(.12),.005,.057,.061,u],[x,y(.19),.005,.053,.056,u],[x,y(.245),.007,.050,.054,u,u+1,.22],[x,y(.28),.009,.049,.054,u,u+1,.5],[x,y(.315),.007,.049,.052,u+1,u,.22],[x,y(.37),.004,.047,.049,u+1],[x,y(.43),.004,.041,.043,u+1],[x,y(.468),.004,.037,.039,u+1],[x,y(.470),.004,.040,.042,u+1,null,0,TEAMD],[x,y(.490),.004,.039,.041,u+1],[x,y(.492),.004,.034,.036,u+1,null,0,GLOVE],[x,y(.530),.004,.030,.028,u+1]], {n:N, sq:2.2});
    b.on(u+1); b.look = PAD; b.box(x,1.140,.056,.074,.090,.026,.012); b.on(u); b.look = WEB; b.box(x+.058*s,1.335,.004,.010,.060,.070,.004);
    /* the hand: the same glove as yours, already holding something */
    const F = blank(); handBones(s > 0 ? POSE.grip : POSE.fore, s, F, 0); const t = new Mesher(); handShape(t, s, 2); for(let i = 0; i < t.v.length; i += 13){ const k = t.v[i+12] & 31, m = F.subarray(k*16, k*16+16), p = M4.at(m, t.v[i], t.v[i+1], t.v[i+2]), o2 = [m[12], m[13], m[14]], n = sub(M4.at(m, t.v[i+3], t.v[i+4], t.v[i+5]), o2); b.v.push(p[0], p[1], p[2], n[0], n[1], n[2], ...t.v.slice(i+6, i+12), u+2); } const at = b.v.length/13 - t.v.length/13; for(const q of t.i) b.i.push(q+at);
  }
  /* legs and boots */
  for(const [s, h] of [[1, 10], [-1, 13]]){ const x = .098*s, k = h+1, f = h+2;
    loft(b, [[x-.012*s,.955,.004,.070,.092,0,h,.35,KHAKI2],[x-.006*s,.905,.004,.084,.100,h,0,.45],[x,.840,.002,.086,.099,h,0,.12],[x,.760,.0,.080,.092,h],[x,.660,-.002,.071,.082,h],[x,.570,-.002,.064,.073,h],[x,.530,-.002,.062,.071,h,k,.22],[x,.495,-.001,.061,.071,h,k,.5],[x,.455,.002,.060,.069,k,h,.22],[x,.400,.008,.061,.072,k],[x,.330,.012,.060,.071,k],[x,.255,.010,.055,.064,k],[x,.215,.006,.057,.064,k],[x,.195,.004,.052,.058,k],[x,.196,.004,.046,.053,k,null,0,LEATH],[x,.150,.004,.045,.052,k,f,.25],[x,.110,.002,.046,.056,f,k,.3],[x,.080,-.002,.046,.062,f]], {n:N, sq:2.3});
    b.on(h+32*k+1024*36); b.look = PAD; b.box(x,.500,-.060,.092,.112,.030,.014).box(x,.505,-.073,.066,.070,.014,.007); b.on(h); b.look = WEB; b.box(x+.082*s,.745,.0,.030,.150,.105,.012);
    loft(b, [[x,.812,.0012,.0845,.0975,h,null,0,WEB],[x,.810,.0012,.0885,.1015,h],[x,.792,.0008,.0880,.1005,h],[x,.790,.0008,.0835,.0960,h]], {n:N, sq:2.3, open:true});
    loft(b, [[x,.046,.078,.026,.030,f,null,0,LEATH],[x,.054,.070,.040,.044,f],[x,.060,.030,.045,.052,f],[x,.060,-.020,.045,.052,f],[x,.052,-.070,.047,.042,f],[x,.044,-.115,.048,.033,f],[x,.038,-.152,.041,.027,f],[x,.033,-.172,.026,.019,f]], {axis:"z", n:14, sq:2.6}); loft(b, [[x,.010,.084,.034,.012,f,null,0,RUB],[x,.012,.060,.046,.014,f],[x,.012,-.010,.047,.014,f],[x,.012,-.110,.052,.014,f],[x,.013,-.158,.043,.012,f],[x,.015,-.180,.026,.009,f]], {axis:"z", n:12, sq:3.2}); b.on(f); b.look = WEB; for(let i = 0; i < 4; i++) b.box(x,.102-i*.010,-.034-i*.020,.040,.005,.007,.0015);
  }
  return b;
}

/* where the elbow (or knee) goes so the hand reaches t */
function bend(a, t, l1, l2, hint){ let d = sub(t, a), L = hypot(...d); d = norm(d); L = clamp(L, abs(l1-l2)+.02, (l1+l2)*.998); const k = (l1*l1-l2*l2+L*L)/(2*L), h = sqrt(max(0, l1*l1-k*k)), s = dot(hint, d), o = norm(sub(hint, [d[0]*s, d[1]*s, d[2]*s])); return [a[0]+d[0]*k+o[0]*h, a[1]+d[1]*k+o[1]*h, a[2]+d[2]*k+o[2]*h]; }
const stepLen = sp => .44 + sp*.128;                 // metres per step: longer the faster you go
const REST = J.map(p => M4.move(-p[0], -p[1], -p[2]));

/* ---------- what a soldier remembers from frame to frame, so nothing snaps ---------- */
const A0 = () => ({leg:0, turn:0, turning:0, ph:Math.random(), go:0, vx:0, vz:0, dx:0, dz:-1, cr:0, sp:0, lean:0, side:0, gun:"", drawT:9, slashT:9, slash:0, throwT:9, wasKick:0, wasAir:false, air:0, dip:new Spring(150, 16), kick:new Spring(230, 20), flinch:new Spring(170, 15), work:0, ready:0, sl:0, br:Math.random()*9, on:false});
function track(f, dt){
  const a = f.an || (f.an = A0()); if(!a.on){ a.on = true; a.leg = f.yaw; }
  const sp = f.alive ? f.speed||0 : 0, s = sin(f.yaw), c = cos(f.yaw), vr = c*(f.vx||0)+s*(f.vz||0), vf = s*(f.vx||0)-c*(f.vz||0), k = ease(11, dt); a.vx += (vr-a.vx)*k; a.vz += (-vf-a.vz)*k; a.sp += (sp-a.sp)*k; if(!a.sc) a.sc = [[0,0],[0,0],[0,0]]; for(let i = 0; i < 3; i++){ const q = ease(9-i*2.6, dt), v = i ? a.sc[i-1] : [a.vx, a.vz]; a.sc[i][0] += (v[0]-a.sc[i][0])*q; a.sc[i][1] += (v[1]-a.sc[i][1])*q; } a.cr += ((f.crouch || f.prog > 0 ? 1 : 0)-a.cr)*ease(11, dt); a.br += dt;
  a.sl += ((f.slide && f.alive ? 1 : 0)-a.sl)*ease(f.slide ? 13 : 9, dt); if(f.slide && a.sp > .35){ const L = hypot(a.vx, a.vz) || 1; a.dx = a.vx/L; a.dz = a.vz/L; a.leg += wrap(f.yaw+Math.atan2(a.dx, -a.dz)-a.leg)*ease(14, dt); }
  const moving = a.sp > .35 && !f.slide; a.go += ((moving ? 1 : 0)-a.go)*ease(moving ? 13 : 9, dt); if(moving){ const L = hypot(a.vx, a.vz) || 1; a.dx = a.vx/L; a.dz = a.vz/L; }
  /* hips turn toward where the legs are going; standing still, the feet stay planted until you've turned far enough */
  if(moving){ let th = Math.atan2(a.dx, -a.dz); a.rev = abs(th) > (a.rev ? 1.45 : 1.75); if(a.rev) th = wrap(th+PI); a.turn += wrap(f.yaw+clamp(th*.72, -1.05, 1.05)-a.leg)*0; a.leg += wrap(f.yaw+clamp(th*.72, -1.05, 1.05)-a.leg)*ease(10, dt); a.turning = 0; a.ph = (a.ph + dt*a.sp/(2*stepLen(a.sp)*(a.cr > .5 ? .8 : 1))) % 1; }
  else if(!f.slide){ const off = wrap(f.yaw+.30-a.leg); if(abs(off) > .85) a.turning = 1; if(a.turning){ a.leg += off*ease(7, dt); a.ph = (a.ph+dt*1.7) % 1; if(abs(off) < .06) a.turning = 0; } } a.shuf = (a.shuf||0)+((a.turning ? 1 : 0)-(a.shuf||0))*ease(12, dt);
  const ax = clamp((a.vx-(a.ox??a.vx))/max(dt, .004), -30, 30), az = clamp((a.vz-(a.oz??a.vz))/max(dt, .004), -30, 30); a.ox = a.vx; a.oz = a.vz; a.lean += (clamp(-az*.010, -.2, .2)-a.lean)*ease(6, dt); a.side += (clamp(ax*.008, -.16, .16)-a.side)*ease(6, dt);
  if(a.gun !== f.gun){ if(a.gun) a.drawT = 0; a.gun = f.gun; } a.drawT += dt; a.slashT += dt; a.throwT += dt; if(f.kick > a.wasKick+.2){ if(f.gun === "knife"){ a.slashT = 0; a.slash ^= 1; } else a.kick.hit({nova:3, awp:3.2, deagle:2.4, xm:2.4, ssg:2.6, mac10:.8}[f.gun] || 1.1); a.ready = 1; } a.wasKick = f.kick; a.kick.step(dt); if(f.flinch){ a.flinch.hit(2.6*(Math.random() < .5 ? -1 : 1)); f.flinch = 0; } a.flinch.step(dt); a.ready = max(0, a.ready-dt*.35);
  if(a.wasAir && !f.air) a.dip.hit(-1.7); a.wasAir = f.air; a.air += ((f.air && f.alive ? 1 : 0)-a.air)*ease(f.air ? 12 : 16, dt); a.dip.step(dt); a.work += ((f.prog > 0 ? 1 : 0)-a.work)*ease(8, dt); return a;
}
/* one foot through a step: on the ground it moves back exactly as fast as the body goes forward, so it never slides */
function foot(ph, sp, cr){
  const Lc = 2*stepLen(sp)*(cr > .5 ? .8 : 1), run = smooth((sp-2.2)/2.6), duty = mix(.60, .36, run), reachA = duty*Lc/2; ph -= floor(ph);
  if(ph < duty){ const s = ph/duty; return {z:reachA*(1-2*s), y:smooth((s-.72)/.28)*.045*mix(1, 1.4, run), p:mix(.26, 0, smooth(s/.22)) - smooth((s-.62)/.38)*mix(.55, .75, run)}; }
  const s = (ph-duty)/(1-duty), h = sin(PI*s**.82); return {z:mix(-reachA, reachA, smooth(s)*.8+s*.2), y:h*mix(.10, .24, run)+.045*(1-s)*mix(1, 1.4, run), p:mix(-mix(.55, .75, run), .26, smooth(s*1.1)) - h*.25*run};
}
/* a scarf blown back by moving: three pieces, each a little later than the one before. Bones 16-18 */
const TAILP = [[0,1.47,.10],[0,1.32,.125],[0,1.14,.13]], TAIL = TAILP.map(p => M4.move(-p[0], -p[1], -p[2]));
function scarf(B, a, p, chest){
  let o = M4.at(chest, 0, .27, .10); const cz = norm([chest[8], 0, chest[10]]), W = a.sc || [[0,0],[0,0],[0,0]];
  for(let i = 0; i < 3; i++){ const w = sin(a.br*(2.1+a.sp*.9)-i*1.25), v = W[i], d = [-v[0]*.20 + w*(.05+a.sp*.030)*(i+1)*.6, -1+a.air*.5, -v[1]*.20 + .10 + cos(a.br*1.7-i)*.03], back = dot(d, cz), need = .14+a.cr*.25+(a.sl||0)*2; if(back < need){ d[0] += cz[0]*(need-back); d[2] += cz[2]*(need-back); }
    const n = norm(d); B.set(limb(o, n, [-chest[8], -chest[9], -chest[10]]), (16+i)*16); o = add(o, n, i ? .18 : .15); }
}
/* p: {x,y,z,yaw,pitch,gun,reload 0-1,rd,crouch,an}. Returns bone matrices, the gun's frame, and everything measured from the soldier's feet */
function soldier(p){
  if(p.rag) return ragPose(p);
  const a = p.an || STILL(p), B = new Float32Array(16*NB), cr = smooth(a.cr), go = a.go, sp = a.sp, run = smooth((sp-2.2)/2.6)*go, ph = a.ph, W2 = cos(4*PI*(ph+.06)), r = -wrap(a.leg-p.yaw), knife = p.gun === "knife", g = GRIPS[p.gun] || GRIPS.glock, small = !!g.small, G = GUNS[p.gun], wk = a.work, pit = clamp(p.pitch, -1.1, 1.1);
  const sway = sin(2*PI*ph)*go, sl = a.sl||0, hipY = mix(mix(.942, .50, cr), .30, sl) - .014*run + W2*mix(.012, .024, run)*go*(1-cr*.5) + a.dip.x*.055 - a.air*.0 + sin(a.br*1.6)*.0025, lean = mix(.05 + run*.13*(-a.dz > 0 ? 1 : -.4) + cr*.30 + a.lean + wk*.25, -.30, sl);
  const ln = p.ln||0, hips = M4.all(M4.move(sway*.012 + a.side*.10 + ln*.20, hipY, cr*.06 + wk*.02), M4.ry(r), M4.rz(-sway*.045*(1-cr*.5) - a.side*.4), M4.rx(-lean*.42)); B.set(hips, 0);
  const bl = small || knife ? .16 : .42, waistP = M4.at(hips, 0, .11, 0), waist = M4.all(M4.move(...waistP), M4.ry(r*.52 - bl*.4 - sin(2*PI*ph)*.05*go), M4.rz(-a.side*.6 - ln*.35), M4.rx(-lean*.8 + pit*.18)); B.set(waist, 16);
  const chP = M4.at(waist, 0, .14, 0), chest = M4.all(M4.move(...chP), M4.ry(-bl + a.flinch.x*.10 + sin(2*PI*ph)*.035*go), M4.rz(a.flinch.x*.06 - ln*.60), M4.rx(-lean + pit*.42 - .03 + sin(a.br*1.6)*.008 + a.kick.x*.05)); B.set(chest, 32);
  const nk = M4.at(chest, 0, .305, 0), head = M4.all(M4.move(...nk), M4.ry(small || knife ? 0 : -.10), M4.rz((small || knife ? 0 : -.13*(1-wk)) - ln*.30), M4.rx(pit*.86 - .02 - wk*.35 - a.dip.x*.04)); B.set(head, 48);

  /* ---------- the gun, held to the shoulder and aimed from there ---------- */
  const t = p.reload > 0 ? reloadAt(p.gun, p.reload*(p.rd||2), p.rd||2) : null, dr = a.drawT < .5 ? kf(small ? DRAW.small : DRAW.long, a.drawT/.5) : [0,0,0,0,0,0], tl = t ? t.tilt : [0,0,0,0,0,0], eye = nk[1]+.135, th = a.throwT < .62 ? a.throwT/.62 : -1, td = th >= 0 ? sin(min(1, th*1.1)*PI) : 0;
  let gun, HR, HL, magM = null, bolt = 0;
  if(knife){
    const k = a.slashT < .5 ? kf(KCUT[a.slash], a.slashT/.5) : KIDLE; gun = M4.all(M4.move(.03+ln*.42, eye-.14, .0), M4.rx(pit*.7), M4.move(k[0]*1.15, k[1]*.95-.03+sway*.02, k[2]*1.02), M4.ry(-k[3]), M4.rx(k[4]), M4.rz(k[5])); HR = M4.mul(gun, KNIFE_H); HL = M4.all(M4.move(-.20, hipY+.33-sway*.03, -.30), M4.ry(-.5), M4.rx(.5), M4.rz(.8));
  }else{
    const pv = [(small ? .02 : .085) + ln*.42, eye-(small ? .11 : .125)-run*.01, small ? -.02 : -.02], off = small ? [0,0,-.455] : [0,-.02,-.315], low = (1-a.ready)*run*.12;
    gun = M4.all(M4.move(...pv), M4.rz(-ln*.25), M4.rx(pit - low), M4.move(off[0]+tl[0]*1.2+dr[0]*.6+W2*0, off[1]+tl[1]+dr[1]*.6-a.dip.x*-.012+W2*.006*go-wk*.18-td*.06, off[2]+tl[2]*.5+dr[2]*.4+a.kick.x*.10+wk*.05), M4.rx(tl[3]*.8+dr[3]*.6+a.kick.x*(small ? .30 : .10)-wk*.7-td*.35), M4.ry(-tl[4]-dr[4]*.5), M4.rz(tl[5]*.8+dr[5]*.5+sin(2*PI*ph)*.02*go));
    const L = t ? t.L : g.L0; HR = M4.mul(gun, g.R); HL = M4.mul(gun, place(L.p, L.q)); if(t){ magM = t.hideMag ? M4.move(0, -9, 0) : t.mag; bolt = t.bolt; }
  }
  if(wk > .02){ const q = a.br*2.6; HL = blend(HL, M4.all(M4.move(-.10+sin(q)*.02, .30, -.46+cos(q*.8)*.02), M4.ry(-.2), M4.rx(-.75), M4.rz(.3)), smooth(wk)); HR = blend(HR, M4.all(M4.move(.11+cos(q*1.2)*.015, .31+max(0, sin(q*2))*.03, -.45), M4.ry(.2), M4.rx(-.75), M4.rz(-.3)), smooth(wk)); }
  if(th >= 0){ const k = kf([[0,-.18,-.30,-.26],[.25,-.24,-.02,-.10],[.42,-.30,.20,.10],[.56,-.14,.24,-.34],[.72,-.02,-.02,-.44],[1,-.10,-.16,-.40]], th), H = M4.all(M4.move(k[0], eye-.08+k[1], k[2]), M4.ry(-.1), M4.rx(kf([[0,.2],[.42,1.5],[.6,-.2],[1,-.5]], th)[0]), M4.rz(.5)); HL = blend(HL, H, smooth(th/.18)*(1-smooth((th-.8)/.2))); }
  scarf(B, a, p, chest);
  const F = [chest[8]*-1, chest[9]*-1, chest[10]*-1], back = [0,-1,0];
  const arm = (s, i, H, hint) => { const sh = M4.at(chest, .188*s, .215, .005); let w = org(H); const far = hypot(...sub(w, sh)); if(far > (UP+FA)*.995){ const k = (UP+FA)*.995/far; w = mix3(sh, w, k); H = new Float32Array(H); H.set(w, 12); } const e = bend(sh, w, UP, FA, hint); B.set(limb(sh, sub(e, sh), F), i*16); B.set(limb(e, sub(w, e), F), i*16+16); B.set(H, i*16+32); };
  arm(1, 4, HR, norm([.62, -1, .42])); arm(-1, 7, HL, norm([-.58, -1, .12])); void back;

  /* ---------- legs ---------- */
  const legM = M4.ry(r), fwd = [-legM[8], 0, -legM[10]], dir = [a.dx, 0, a.dz], kneel = cr*(1-go);
  for(const [s, i] of [[1, 10], [-1, 13]]){
    const q = foot(ph + (s > 0 ? 0 : .5), sp, a.cr), hp = M4.at(hips, .098*s, -.025, 0), stance = M4.at(legM, (.105+cr*.035)*s, 0, (s > 0 ? .085 : -.095)*(1+cr*.9)), width = M4.at(legM, (.075+cr*.05)*s, 0, 0), sh = a.shuf*(1-go), sq = foot(ph+(s > 0 ? 0 : .5), 1, 0);
    let x = mix(stance[0], width[0]+dir[0]*q.z, go), z = mix(stance[2], width[2]+dir[2]*q.z + .02, go), y = .085 + mix(sh*max(0, sq.y)*.8 + (s > 0 ? kneel*.055 : 0), q.y, go), pt = mix(s > 0 ? -kneel*.65 : 0, a.rev ? -q.p*.5 : q.p, go);
    if(a.air > .01){ const k = a.air, up = M4.at(legM, .10*s, 0, s > 0 ? .16 : -.06); x = mix(x, up[0], k); z = mix(z, up[2], k); y = mix(y, hipY-(s > 0 ? .60 : .52), k); pt = mix(pt, -.45, k); }
    if(sl > .01){ const e = M4.at(legM, (s > 0 ? .10 : .13)*s, 0, s > 0 ? -.80 : -.36); x = mix(x, e[0], sl); z = mix(z, e[2], sl); y = mix(y, s > 0 ? .11 : .085, sl); pt = mix(pt, s > 0 ? .75 : .05, sl); }   // sliding: one leg out in front, the other tucked
    const ank = [x, y+max(0, -pt)*.05, z], kn = bend(hp, ank, TH, SHN, norm(add(fwd, [legM[0]*s, 0, legM[2]*s], .16+cr*.35))), d = hypot(...sub(ank, kn)), at = d > SHN*1.02 ? add(kn, norm(sub(ank, kn)), SHN) : ank;
    B.set(limb(hp, sub(kn, hp), fwd), i*16); B.set(limb(kn, sub(at, kn), fwd), i*16+16); B.set(M4.all(M4.move(...at), M4.ry(r - .12*s), M4.rx(pt)), i*16+32);
  }
  const gb = blank(); if(magM) gb.set(magM, 16); if(bolt) gb.set(M4.move(0, 0, bolt), 32);
  return {B:skin(B), J:B, root:M4.mul(M4.move(p.x, p.y, p.z), M4.ry(-p.yaw)), gun, gunB:gb, held:p.held && th >= 0 && th < .52 ? M4.mul(HL, M4.move(0, -.05, -.09)) : null, noGun:wk > .5};
}
const blend = (a, b, k) => place(mix3(org(a), org(b), k), qmix(quat(a), quat(b), k));
const skin = B => { const o = new Float32Array(16*NB); for(let i = 0; i < 16; i++) o.set(M4.mul(B.subarray(i*16, i*16+16), REST[i]), i*16); for(let i = 16; i < 19; i++) o.set(B[i*16+15] ? M4.mul(B.subarray(i*16, i*16+16), TAIL[i-16]) : o.subarray(32, 48), i*16); return o; };
const STILL = p => Object.assign(A0(), {leg:p.yaw+.30, cr:p.crouch||0, br:0, ph:(p.walk||0)/(2*PI), sp:p.speed||0, go:p.speed ? 1 : 0, vz:-1, dz:-1, work:p.work||0, slashT:p.slashT ?? 9, slash:p.slash||0, throwT:p.throwT ?? 9, air:p.air ? 1 : 0, sl:p.slide ? 1 : 0});

/* ======================================================================
   FALLING: when someone's out, their body goes loose. Points joined by sticks, starting from the pose they were in.
   ====================================================================== */
const RP = {hip:0, neck:1, head:2, sR:3, sL:4, eR:5, eL:6, hR:7, hL:8, tR:9, tL:10, kR:11, kL:12, fR:13, fL:14}, RAD = [.11,.10,.10,.07,.07,.05,.05,.045,.045,.09,.09,.065,.065,.055,.055];
const TORSO = [[0,1],[0,3],[0,4],[1,3],[1,4],[3,4],[0,9],[0,10],[9,10],[1,9],[1,10],[3,9],[4,10],[3,10],[4,9],[2,1]], LIMBS = [[3,5],[5,7],[4,6],[6,8],[9,11],[11,13],[10,12],[12,14]];
function fall(p, vel, push, world){
  const s = soldier({...p, rag:null}), M = i => M4.mul(s.root, s.J.subarray(i*16, i*16+16)), P = [org(M(0)), org(M(3)), M4.at(M(3), 0, .17, -.01), org(M(4)), org(M(7)), org(M(5)), org(M(8)), org(M(6)), org(M(9)), org(M(10)), org(M(13)), org(M(11)), org(M(14)), org(M(12)), org(M(15))], len = (a, b) => hypot(...sub(P[a], P[b]));
  const h = hypot(push[0], push[2]) || 1, d = [push[0]/h, 0, push[2]/h], W = [.7,1.15,1.35,1.1,1.1,.9,.9,.8,.8,.55,.55,.25,.25,.05,.05], twist = (Math.random()-.5)*1.6, side = [-d[2], 0, d[0]];
  const V = P.map((q, i) => { const k = W[i]*(push[1]||2), tw = i === 3 || i === 5 ? twist : i === 4 || i === 6 ? -twist : 0; return [vel[0]*.85+d[0]*k+side[0]*tw, (i < 3 ? .35 : 0)*k*.3, vel[2]*.85+d[2]*k+side[2]*tw]; });
  return {P, Q:P.map((q, i) => add(q, V[i], -1/120)), sticks:[...TORSO, ...LIMBS].map(([a, b]) => [a, b, len(a, b)]), t:0, acc:0, still:0, world, y0:P.map(() => null), p:{...p}, cache:null};
}
function ragStep(r, dt){
  if(r.still > .35 || r.t > 4) return; r.t += dt; r.acc = min(.05, r.acc+dt); const H = 1/120, P = r.P, Q = r.Q, w = r.world;
  if(!r.floorAt || r.t-r.floorAt > .06){ r.floorAt = r.t; /* the floor under every part. A part that slipped into a wall or crate has no floor of its own: it uses the hips' one. The floor is never above the part, or it would be thrown into the air */
    const under = (q, up) => { const y = q[1]+up; if(!w) return 0; if(w.solid(q[0], y, q[2])) return null; const d = w.ray(q[0], y, q[2], 0, -1, 0, 8); return d < 8 ? y-d : 0; };
    r.base = under(P[0], .05) ?? r.base ?? r.p.y; r.fl = P.map((q, i) => min(under(q, .05) ?? r.base, max(r.base, q[1]-RAD[i]))); }
  let moved = 0; while(r.acc >= H){ r.acc -= H;
    for(let i = 0; i < 15; i++){ const p = P[i], q = Q[i], v = sub(p, q), hv = hypot(v[0], v[2]), top = 7*H; if(hv > top){ v[0] *= top/hv; v[2] *= top/hv; } v[1] = min(v[1], 1.6*H); const g = p[1]-RAD[i] < r.fl[i]+.012, f = g ? .80 : .994; Q[i] = p; const n = [p[0]+v[0]*f, p[1]+v[1]*.996-13*H*H, p[2]+v[2]*f];
      if(w && hypot(v[0], v[2]) > .0004 && w.touching(n[0], max(n[1]-.04, r.fl[i]+.10), n[2], RAD[i]*.7, .08).length){ n[0] = p[0]; n[2] = p[2]; Q[i] = [p[0], Q[i][1], p[2]]; } P[i] = n; moved = max(moved, hypot(...v)/H); }
    for(let it = 0; it < 7; it++){
      for(const [a, b, L] of r.sticks){ const d = sub(P[b], P[a]), l = hypot(...d) || .001, k = (l-L)/l*.5; P[a] = add(P[a], d, k); P[b] = add(P[b], d, -k); }
      const apart = (a, b, m, s = .5) => { const d = sub(P[b], P[a]), l = hypot(...d) || .001; if(l < m){ const k = (l-m)/l*.5*s; P[a] = add(P[a], d, k); P[b] = add(P[b], d, -k); } }; apart(11, 12, .17); apart(13, 14, .16); apart(9, 13, .42); apart(10, 14, .42); apart(3, 7, .26); apart(4, 8, .26); apart(2, 0, .60); apart(2, 3, .235, 1); apart(2, 4, .235, 1); apart(7, 0, .20); apart(8, 0, .20); apart(11, 1, .42); apart(12, 1, .42);
      /* knees only bend forward, elbows only back */
      const x = norm(sub(P[9], P[10])), up = norm(sub(P[1], P[0])), front = norm(cross(up, x)); for(const [a, b, c, s] of [[9, 11, 13, 1], [10, 12, 14, 1], [3, 5, 7, -1], [4, 6, 8, -1]]){ const mid = mix3(P[a], P[c], .5), k = dot(sub(P[b], mid), front)*s; if(k < .015){ const m = (.015-k)*s*.4; P[b] = add(P[b], front, m); P[a] = add(P[a], front, -m*.4); P[c] = add(P[c], front, -m*.4); } }
      for(let i = 0; i < 15; i++) if(P[i][1] < r.fl[i]+RAD[i]){ P[i] = [P[i][0], r.fl[i]+RAD[i], P[i][2]]; Q[i] = [Q[i][0], P[i][1], Q[i][2]]; }   // landing takes the speed out of it
    } }
  if(moved < .28 && r.t > .5) r.still += dt; else r.still = 0; r.cache = null;
}
function ragPose(p){
  const r = p.rag; if(r.cache) return r.cache; const P = r.P, B = new Float32Array(16*NB), up = norm(sub(P[1], P[0])), fr = (a, b, o, y) => { let x = norm(sub(a, b)); const z = norm(cross(x, y)); x = cross(y, z); return basis(x, y, z, o); }, hips = fr(P[9], P[10], P[0], up), chF = fr(P[3], P[4], [0,0,0], up), F = [-chF[8], -chF[9], -chF[10]], HF = [-hips[8], -hips[9], -hips[10]], L = hypot(...sub(P[1], P[0]));
  B.set(hips, 0); const w = place([0,0,0], qmix(quat(hips), quat(chF), .5)); w.set(add(P[0], up, .11*L/.555), 12); B.set(w, 16); chF.set(add(P[1], up, -.305), 12); B.set(chF, 32); const hy = norm(sub(P[2], P[1])), hd = fr(add(P[1], [chF[0], chF[1], chF[2]]), P[1], P[1], hy); B.set(hd, 48);
  for(const [i, a, b, c] of [[4, 3, 5, 7], [7, 4, 6, 8]]){ B.set(limb(P[a], sub(P[b], P[a]), F), i*16); B.set(limb(P[b], sub(P[c], P[b]), F), i*16+16); const d = norm(sub(P[b], P[c])); B.set(reach(P[c], d, [F[0]*-.5, F[1]*-.5+.6, F[2]*-.5]), i*16+32); }
  for(const [i, a, b, c] of [[10, 9, 11, 13], [13, 10, 12, 14]]){ B.set(limb(P[a], sub(P[b], P[a]), HF), i*16); const s = limb(P[b], sub(P[c], P[b]), HF); B.set(s, i*16+16); const f = M4.all(s, M4.rx(-.35)); f.set(P[c], 12); B.set(f, i*16+32); }
  return r.cache = {B:skin(B), J:B, root:M4.id(), gun:M4.id(), gunB:blank(), noGun:true, held:null};
}

/* small things only seen in the hands */
const TOOLS = {
  pliers(b){ for(const s of [1, -1]){ b.on(s > 0 ? 1 : 2); b.look = paint([.62,.07,.04], .45); b.box(.011*s,0,.075,.010,.012,.120,.0045,{ry:-.06*s}); b.look = STEELP; b.box(.005*s,0,-.022,.010,.011,.050,.003,{ry:.10*s}); } b.on(0); b.look = STEELP; b.tube(0,0,-.008,.008,.009,.009,12,{up:1}); },
  shell(b){ b.look = paint([.62,.05,.03], .5); b.tube(0,0,-.040,.016,.0100,.0100,12); b.look = paint([.72,.52,.18], .3, 1); b.tube(0,0,.016,.030,.0105,.0105,12); },
};
window.FAnim = {kit:{loft, paint, handBones, handShape, blank, POSE, kf}, makeHand, makeSoldier, TOOLS, viewmodel, V0, track, soldier, fall, ragStep, stepLen, TIMES, shells, NB, GRIPS, POSE};
})();
