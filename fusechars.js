/* Last Fuse, anime fighters: original characters on the same skeleton and the same size as the soldiers.
   Loaded after fuseanim.js. Bones 16-18 are the scarf, everything else is as in fuseanim.js. */
(function(){
'use strict';
const {M4, Mesher} = F3D, {loft, paint, handBones, handShape, blank, POSE, kf} = FAnim.kit, {sin, cos, PI, max, min, abs, hypot, sqrt} = Math;
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], add = (a, b, k = 1) => [a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], norm = v => { const d = hypot(...v) || 1; return v.map(q => q/d); }, dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], mix = (a, b, k) => a+(b-a)*k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const two = (a, b, k) => a + 32*b + 1024*Math.round(k*63);
/* a triangle turned to agree with its corners' normals */
function tri(b, a, c, d){ const v = b.v, g = i => [v[i*13], v[i*13+1], v[i*13+2]], n = [0,1,2].map(k => v[a*13+3+k]+v[c*13+3+k]+v[d*13+3+k]); dot(cross(sub(g(c), g(a)), sub(g(d), g(a))), n) < 0 ? b.i.push(a, d, c) : b.i.push(a, c, d); }
const quadF = (b, p, q, r, s) => { tri(b, p, q, r); tri(b, p, r, s); };

/* ---------- the head: one smooth shape that eyes, brows and hair are laid onto ---------- */
let HEAD = [[1.526,.010,.012,-.066],[1.538,.030,.034,-.047],[1.558,.053,.060,-.026],[1.590,.073,.082,-.010],[1.625,.083,.092,-.003],[1.665,.0885,.097,.001],[1.705,.088,.097,.003],[1.745,.076,.085,.005],[1.775,.050,.057,.006],[1.790,.010,.012,.006]];
const headAt = y => kf(HEAD, y);
const onFace = (x, y, up = 0) => { const [w, d, z] = headAt(y), k = min(.97, abs(x/w)), n = norm([x/(w*w), 0, -sqrt(1-k*k)/d]); return {p:[x+n[0]*up, y, z-d*sqrt(1-k*k)+n[2]*up], n}; };
/* a painted shape lying on the face. pts = outline as [x, y] */
function decal(b, pts, look, up){
  const c = pts.reduce((a, p) => [a[0]+p[0]/pts.length, a[1]+p[1]/pts.length], [0, 0]), R = 4, rows = []; b.look = look;
  for(let i = 0; i <= R; i++) rows.push(pts.map(p => { const q = onFace(mix(c[0], p[0], i/R), mix(c[1], p[1], i/R), up); return b.vert(q.p, q.n); }));
  for(let i = 0; i < R; i++) for(let k = 0; k < pts.length; k++){ const m = (k+1)%pts.length; quadF(b, rows[i][k], rows[i][m], rows[i+1][m], rows[i+1][k]); }
}
/* a brush stroke on the face: points [x, y, half thickness] */
function stroke(b, pts, look, up){ const n = 14, L = [], H = [], keys = pts.map((p, i) => [i/(pts.length-1), ...p]); for(let i = 0; i <= n; i++){ const p = kf(keys, i/n), q = kf(keys, min(1, i/n+.02)), o = kf(keys, max(0, i/n-.02)), d = norm([q[0]-o[0], q[1]-o[1]]); L.push([p[0]-d[1]*p[2], p[1]+d[0]*p[2]]); H.push([p[0]+d[1]*p[2], p[1]-d[0]*p[2]]); }
  b.look = look; const id = [L, H].map(r => r.map(p => { const q = onFace(p[0], p[1], up); return b.vert(q.p, q.n); })); for(let i = 0; i < n; i++) quadF(b, id[0][i], id[0][i+1], id[1][i+1], id[1][i]); }
const oval = (x, y, rx, ry, n = 20) => Array.from({length:n}, (_, i) => [x+cos(i/n*2*PI)*rx, y+sin(i/n*2*PI)*ry]);

/* ---------- a lock of hair: thick at the root, a point at the end, the tip in another colour ---------- */
function lock(b, path, w, th, look, tip, from = .72, pw = .72){
  const N = 11, n = 8, keys = path.map((p, i) => [i/(path.length-1), ...p]), at = t => kf(keys, t), rows = [];
  for(let i = 0; i <= N; i++){ const t = i/N, p = at(t), d = norm(sub(at(min(1, t+.03)), at(max(0, t-.03)))), out = norm(sub(p, [0, 1.66, .01])), side = norm(cross(d, out)), up = cross(side, d), k = max(.004, (t < .25 ? .72+t*1.12 : 1)*(1-t)**pw); rows.push({p, side, up, a:w*k, c:th*k, t}); }
  const lay = (r, L) => { b.look = L; return Array.from({length:n}, (_, k) => { const c = cos(k/n*2*PI), s = sin(k/n*2*PI); return b.vert(add(add(r.p, r.side, c*r.a), r.up, s*r.c), norm(add(r.side.map(v => v*c/r.a), r.up, s/r.c))); }); };
  let last = lay(rows[0], look), L = look; for(let i = 1; i <= N; i++){ let row = lay(rows[i], L); for(let k = 0; k < n; k++) quadF(b, last[k], last[(k+1)%n], row[(k+1)%n], row[k]); if(L === look && rows[i].t >= from && tip){ L = tip; row = lay(rows[i], L); } last = row; }
}

/* ---------- cloth that is open at the front, with a lining: rings [y, half width, half depth, z, bone, bone 2, share], gap = how far it opens ---------- */
function coat(b, rings, look, lining, gap, n = 26){
  const lay = (k, s, L) => rings.map((r, j) => { b.look = L; b.bone = two(r[4], r[5], r[6]); const g = typeof gap === "function" ? gap(j/(rings.length-1)) : gap; return Array.from({length:n+1}, (_, i) => { const a = -PI/2+g+(2*PI-2*g)*i/n, c = cos(a), q = sin(a), e = .84, u = Math.sign(c)*abs(c)**e, v = Math.sign(q)*abs(q)**e; return b.vert([u*r[1]*k, r[0], r[3]+v*r[2]*k], norm([s*u/r[1], 0, s*v/r[2]])); }); });
  const O = lay(1, 1, look), I = lay(.955, -1, lining); for(const G of [O, I]) for(let j = 0; j < rings.length-1; j++) for(let i = 0; i < n; i++) quadF(b, G[j][i], G[j][i+1], G[j+1][i+1], G[j+1][i]);
  const edge = (P, Q, nrm) => { b.look = look; const put = r => r.map(i => { const v = b.v; b.bone = v[i*13+12]; return b.vert([v[i*13], v[i*13+1], v[i*13+2]], nrm); }), A = put(P), B = put(Q); for(let i = 0; i < A.length-1; i++) quadF(b, A[i], A[i+1], B[i+1], B[i]); };
  edge(O[0], I[0], [0,-1,0]); edge(O.at(-1), I.at(-1), [0,1,0]); edge(O.map(r => r[0]), I.map(r => r[0]), [-.3,0,-1]); edge(O.map(r => r[n]), I.map(r => r[n]), [.3,0,-1]);
}

/* metal 2 or more = painted flat, like ink on a drawing */
const flat = c => paint(c, .5, 2), SKIN = paint([.66,.37,.235], .55), HAIR = paint([.012,.105,.125], .5), TIPS = paint([.78,.86,.84], .5), WRAP = paint([.66,.60,.49], .55), WRAP2 = paint([.47,.42,.34], .55), PANTS = paint([.052,.048,.085], .55), PANTS2 = paint([.032,.030,.055], .55), BOOT = paint([.040,.036,.038], .5), SOLE = paint([.016,.016,.018], .55), BRASS = paint([.62,.38,.10], .35), JACKET = paint([.46,.46,.46], .55, 0, 1), LINING = paint([.17,.17,.17], .55, 0, 1), SCARF = paint([.66,.66,.66], .55, 0, 1), SCARF2 = paint([.42,.42,.42], .55, 0, 1);

/* ======================================================================
   RAIKO, a storm fighter
   ====================================================================== */
function makeRaiko(){
  const b = new Mesher(), N = 16;
  /* body: chest wrapped in cloth strips, trousers with a sash */
  loft(b, [[0,.830,0,.070,.080,0,null,0,PANTS],[0,.870,.002,.140,.104,0],[0,.920,.004,.165,.114,0],[0,.965,.002,.158,.106,0],[0,1.000,0,.148,.098,0,1,.35]], {n:20, sq:2.3});
  const wr = [[0,.995,0,.143,.094,0,1,.35,WRAP]]; for(let i = 0; i < 12; i++){ const t = i/11, y = mix(1.015, 1.40, t), q = kf([[0,.140,.092],[.25,.138,.092],[.55,.158,.108],[.80,.176,.114],[1,.160,.098]], t), k = i < 4 ? [0,1,.5+i*.16] : i < 8 ? [1,2,(i-4)*.25] : [2,null,0]; wr.push([0,y,0,q[0],q[1],...k], [0,y+.026,0,q[0]+.002,q[1]+.002,...k], [0,y+.028,0,q[0]-.0035,q[1]-.0035,...k,WRAP2], [0,y+.034,0,q[0]-.0035,q[1]-.0035,...k,WRAP]); }
  wr.push([0,1.440,.006,.118,.076,2,null,0,SKIN],[0,1.470,.006,.070,.060,2,3,.3]); loft(b, wr, {n:22, sq:2.3});
  loft(b, [[0,.968,0,.164,.114,0,null,0,SCARF2],[0,.978,0,.168,.118,0],[0,1.012,0,.163,.113,0,1,.3],[0,1.020,0,.156,.107,0,1,.3]], {n:22, sq:2.3}); b.on(0); b.look = SCARF2; b.ball(-.150,.990,-.035,.030,.026,.034); b.box(-.160,.905,-.040,.012,.150,.050,.005,{rz:-.10}).box(-.168,.885,-.005,.012,.190,.045,.005,{rz:-.16,rx:.12}); b.look = BOOT; b.box(.158,.925,.020,.040,.090,.080,.012); b.look = BRASS; b.ball(.180,.935,.020,.005,.010,.010);
  /* cropped jacket, open at the front, collar up */
  coat(b, [[1.150,.186,.140,.004,1,2,.7],[1.175,.189,.143,.004,2,2,0],[1.260,.194,.144,.004,2,2,0],[1.340,.197,.140,.004,2,2,0],[1.395,.186,.126,.006,2,2,0],[1.430,.150,.106,.008,2,2,0],[1.455,.112,.092,.010,2,2,0],[1.500,.108,.096,.016,2,2,0],[1.535,.116,.106,.022,2,2,0]], JACKET, LINING, t => mix(.62, .74, sin(t*PI)*.6+t*.5));
  b.on(2); b.look = BRASS; for(const s of [1, -1]) b.ball(s*.128,1.205,-.104,.009,.009,.006).ball(s*.134,1.275,-.103,.009,.009,.006); 
  /* a lightning mark on the back */
  { const z = .1505, pts = [[.022,1.385],[-.050,1.285],[-.008,1.285],[-.030,1.195],[.050,1.305],[.008,1.305]]; b.look = flat([.78,.80,.74]); const id = pts.map(p => b.vert([p[0], p[1], z-(p[1] > 1.35 ? (p[1]-1.35)*.32 : 0)], [0,0,1])); for(const t of [[0,1,2],[0,2,5],[5,2,3],[5,3,4]]) tri(b, id[t[0]], id[t[1]], id[t[2]]); }
  /* neck and head */
  loft(b, [[0,1.445,.008,.060,.056,2,3,.3,SKIN],[0,1.500,.004,.050,.050,3,2,.2],[0,1.560,.000,.050,.052,3]], {n:N, open:true});
  const headFrom = b.v.length, hd = []; for(let i = 0; i <= 26; i++){ const y = mix(HEAD[0][0], HEAD.at(-1)[0], i/26), [w, d, z] = headAt(y); hd.push([0,y,z,w,d,3,null,0,...(i ? [] : [SKIN])]); } loft(b, hd, {n:28, sq:2});
  b.on(3); b.look = SKIN; for(const s of [1, -1]) b.ball(s*.090,1.638,.008,.011,.024,.017); { const f = onFace(0, 1.612).p; b.box(0,1.617,f[2]-.002,.012,.030,.016,.0055,{rx:.32}); }
  /* eyes: tall amber irises under a heavy lash */
  for(const s of [1, -1]){ const X = x => s*x, E = p => p.map(([x, y, r]) => r === undefined ? [X(x), y] : [X(x), y, r]), cx = .0375, cy = 1.648;
    decal(b, E([[.0165,1.640],[.0190,1.6545],[.0270,1.6655],[.0400,1.6690],[.0530,1.6650],[.0595,1.6540],[.0565,1.6400],[.0480,1.6300],[.0360,1.6270],[.0240,1.6305]]), flat([.86,.87,.86]), .0010);
    decal(b, E(oval(cx, cy, .0135, .0190)), flat([.16,.052,.006]), .0018); decal(b, E(oval(cx, cy-.0035, .0112, .0145)), flat([.80,.36,.030]), .0024); decal(b, E(oval(cx, cy-.0095, .0080, .0070)), flat([1,.68,.16]), .0029); decal(b, E(oval(cx, cy+.0010, .0050, .0088)), flat([.035,.012,.004]), .0034); decal(b, [[-.0045,.0085],[0,.0130],[.0045,.0085],[0,.0040]].map(p => [X(cx)-.0050+p[0], cy+p[1]]), flat([1,1,1]), .0040); decal(b, oval(X(cx)+.0055, cy-.0095, .0022, .0028, 10), flat([1,1,1]), .0040);
    stroke(b, E([[.0145,1.6440,.0012],[.0200,1.6600,.0030],[.0380,1.6705,.0042],[.0555,1.6660,.0042],[.0660,1.6560,.0010]]), flat([.012,.016,.020]), .0046); stroke(b, E([[.0300,1.6275,.0004],[.0450,1.6285,.0013],[.0580,1.6390,.0008]]), flat([.10,.035,.022]), .0040);
    stroke(b, E([[.0125,1.6790,.0040],[.0330,1.6900,.0052],[.0560,1.6950,.0040],[.0690,1.6880,.0008]]), flat([.010,.060,.072]), .0044); }
  /* a lopsided grin and a scar across the nose */
  decal(b, [[-.0190,1.5835],[-.0060,1.5800],[.0080,1.5805],[.0215,1.5870],[.0260,1.5925],[.0200,1.5785],[.0080,1.5725],[-.0060,1.5740]], flat([.88,.87,.84]), .0014); stroke(b, [[-.0215,1.5850,.0006],[-.0060,1.5805,.0013],[.0100,1.5812,.0013],[.0290,1.5945,.0010]], flat([.09,.022,.016]), .0024); stroke(b, [[-.0180,1.5790,.0004],[.0030,1.5722,.0009],[.0220,1.5800,.0004]], flat([.20,.07,.045]), .0024); stroke(b, [[-.0300,1.6205,.0006],[-.0100,1.6235,.0020],[.0110,1.6190,.0020],[.0300,1.6225,.0005]], flat([.44,.150,.105]), .0125);
  /* hair: a cap to the hairline, then everything blown back */
  { b.look = HAIR; const n = 36, m = 9, G = []; for(let j = 0; j <= m; j++) G.push(Array.from({length:n}, (_, i) => { const a = i/n*2*PI, f = -sin(a), low = f > .35 ? mix(1.690, 1.722, (f-.35)/.65) : f > -.2 ? mix(1.600, 1.690, (f+.2)/.55) : mix(1.548, 1.600, (f+1)/.8), y = mix(low, 1.7885, 1-(1-j/m)**1.5), [w, d, z] = headAt(y), k = j ? 1 : 0; return b.vert([cos(a)*(w+.002+.010*k), y+.012*(j/m), z+sin(a)*(d+.002+.010*k)], norm([cos(a)/w*.09, (y-1.67)*9, sin(a)/d*.09])); })); for(let j = 0; j < m; j++) for(let i = 0; i < n; i++) quadF(b, G[j][i], G[j][(i+1)%n], G[j+1][(i+1)%n], G[j+1][i]); const c = b.vert([0,1.806,.006], [0,1,0]); for(let i = 0; i < n; i++) tri(b, c, G[m][i], G[m][(i+1)%n]); }
  const root = (a, y, o = .004) => { const [w, d, z] = headAt(y); return [sin(a)*(w+o), y, z-cos(a)*(d+o)]; };
  /* top: three uneven rows, each blown back and a little to one side. [angle, start height, lift, tip x, tip y, tip z, width, white tip] */
  for(const [a, y, up, x, ty, z, w, tp] of [
    [-1.30,1.700,.022,-.150,1.700,.150,.034,0],[-.95,1.712,.050,-.150,1.790,.130,.036,1],[-.58,1.722,.070,-.085,1.870,.135,.040,0],[-.20,1.728,.082,-.020,1.900,.170,.042,1],[.20,1.728,.076,.050,1.885,.140,.040,0],[.58,1.722,.064,.105,1.845,.165,.040,1],[.95,1.712,.046,.165,1.765,.125,.036,0],[1.30,1.700,.020,.150,1.690,.170,.034,1],
    [-.80,1.752,.030,-.110,1.800,.225,.040,0],[-.25,1.764,.040,-.040,1.835,.255,.044,0],[.30,1.764,.036,.060,1.815,.240,.044,1],[.85,1.752,.026,.125,1.755,.225,.040,0]]){
    const r = root(a, y, .002), t = [x, ty, z]; lock(b, [r, [r[0]*1.12+x*.10, r[1]+up, r[2]*.72], [mix(r[0], x, .50), max(r[1]+up*1.05, mix(r[1], ty, .75)), mix(r[2], z, .52)], t], w, .020, HAIR, tp ? TIPS : null, .80); }
  /* back: long and uneven, down to the shoulders */
  for(const [a, y, ty, z, x, w, tp] of [[1.62,1.690,1.560,.150,.165,.032,1],[-1.62,1.690,1.545,.165,-.160,.032,0],[2.05,1.715,1.500,.185,.135,.040,0],[-2.05,1.715,1.480,.180,-.125,.040,1],[2.55,1.725,1.425,.215,.085,.044,1],[-2.55,1.725,1.440,.225,-.070,.044,0],[3.14,1.730,1.390,.225,.008,.046,1],[2.85,1.660,1.470,.155,.060,.040,0],[-2.85,1.660,1.465,.150,-.050,.040,0],[2.2,1.650,1.520,.135,.110,.034,0],[-2.2,1.650,1.515,.130,-.105,.034,0]]){ const r = root(a, y, -.002); lock(b, [r, [r[0]*1.20, y-.012, r[2]*1.18+.026], [mix(r[0], x, .55)*1.10, mix(y, ty, .55), mix(r[2], z, .70)+.020], [x, ty, z]], w, .019, HAIR, tp ? TIPS : null, .80); }
  /* fringe: a big sweep over one brow, short strands beside it */
  for(const [p, w, tp] of [[[[.040,1.750,-.078],[.018,1.764,-.118],[-.040,1.724,-.126],[-.088,1.664,-.078]],.021,1],[[[.020,1.752,-.082],[-.020,1.752,-.116],[-.066,1.710,-.104],[-.100,1.640,-.052]],.020,0],[[[.040,1.750,-.076],[.044,1.748,-.112],[.026,1.714,-.120],[.004,1.688,-.114]],.013,0],[[[.052,1.746,-.070],[.070,1.742,-.100],[.080,1.706,-.092],[.076,1.672,-.082]],.015,0],[[[.066,1.738,-.058],[.092,1.726,-.074],[.104,1.680,-.058],[.098,1.628,-.054]],.015,1]]) lock(b, p, w, .009, HAIR, tp ? TIPS : null, .78);
  for(const s of [1, -1]) lock(b, [[s*.086,1.705,-.022],[s*.101,1.665,-.034],[s*.098,1.608,-.044],[s*.084,1.560,-.054]], .017, .009, HAIR, null);
  /* a slightly bigger head than a soldier's, still inside the same helmet-sized space */
  for(let i = headFrom; i < b.v.length; i += 13) if(b.v[i+1] > 1.500){ const k = 1+.075*min(1, (b.v[i+1]-1.500)/.04); b.v[i] *= k; b.v[i+1] = 1.500+(b.v[i+1]-1.500)*k; b.v[i+2] *= k; }
  /* scarf: two rolls round the neck, two torn tails that fly on their own bones */
  { const ring = (y, w, d, r, tl, L) => { b.look = L; b.bone = two(2, 3, .35); const n = 26, m = 8, G = Array.from({length:n}, (_, i) => { const a = i/n*2*PI, f = 1+sin(a*3+y*40)*.10; return Array.from({length:m}, (_, k) => { const q = k/m*2*PI; return b.vert([cos(a)*(w+cos(q)*r*f), y+sin(q)*r*1.25*f+sin(a)*tl, .004+sin(a)*(d+cos(q)*r*f)], norm([cos(a)*cos(q), sin(q), sin(a)*cos(q)])); }); }); for(let i = 0; i < n; i++) for(let k = 0; k < m; k++) quadF(b, G[i][k], G[(i+1)%n][k], G[(i+1)%n][(k+1)%m], G[i][(k+1)%m]); };
    ring(1.462, .078, .076, .025, .014, SCARF2); ring(1.497, .070, .070, .023, .018, SCARF);
    for(const [x0, wd, len, zz, L] of [[.030,.052,.60,.118,SCARF],[-.036,.044,.47,.112,SCARF2]]){ const rows = 14, V = [1, -1].map(s => Array.from({length:rows+1}, (_, i) => { const t = i/rows, y = 1.488-len*t, bn = y > 1.40 ? two(16, 2, clamp01((y-1.42)/.05)) : y > 1.24 ? two(16, 17, clamp01((1.40-y)/.16)) : y > 1.04 ? two(17, 18, clamp01((1.24-y)/.18)) : 18; b.bone = bn; b.look = L; return [-1, -.5, 0, .5, 1].map(u => { const cut = i === rows ? [0,.05,-.012,.035,-.02][u*2+2] : 0; return b.vert([x0+u*wd*(.72+.38*t), y+cut, zz+.026*min(1, t*4)+cos(u*PI*1.5)*.006+s*.004], norm([sin(u*PI*1.5)*.25*s, 0, s])); }); })); for(const G of V) for(let i = 0; i < rows; i++) for(let k = 0; k < 4; k++) quadF(b, G[i][k], G[i][k+1], G[i+1][k+1], G[i+1][k]); } }
  /* bare arms, taped from the elbow to the wrist */
  for(const [s, u] of [[1, 4], [-1, 7]]){ const x = .188*s, y = q => 1.415-q, tape = []; for(let i = 0; i < 6; i++){ const q = .335+i*.030, r = mix(.0455, .0345, i/5); tape.push([x,y(q),.004,r+.0015,r+.0035,u+1,null,0,WRAP],[x,y(q+.022),.004,r+.001,r+.003,u+1],[x,y(q+.024),.004,r-.002,r,u+1,null,0,WRAP2]); }
    loft(b, [[x-.042*s,y(-.026),.005,.046,.050,2,u,.25,JACKET],[x-.012*s,y(-.026),.005,.061,.064,2,u,.5],[x+.004*s,y(.004),.005,.067,.069,u,2,.3],[x+.004*s,y(.034),.005,.067,.070,u,2,.1],[x+.004*s,y(.036),.005,.055,.060,u,2,.08,SKIN],[x+.004*s,y(.075),.005,.054,.060,u],[x+.002*s,y(.13),.002,.050,.056,u],[x,y(.19),.003,.045,.050,u],[x,y(.245),.007,.041,.045,u,u+1,.22],[x,y(.28),.009,.041,.045,u,u+1,.5],[x,y(.315),.006,.044,.047,u+1,u,.22],...tape,[x,y(.520),.004,.029,.028,u+1,null,0,SKIN]], {n:N, sq:2.15});
    const F = blank(); handBones(s > 0 ? POSE.grip : POSE.fore, s, F, 0); const t = new Mesher(); handShape(t, s, 2, SKIN, true); const at = b.v.length/13; for(let i = 0; i < t.v.length; i += 13){ const k = t.v[i+12] & 31, m = F.subarray(k*16, k*16+16), p = M4.at(m, t.v[i], t.v[i+1], t.v[i+2]), n = sub(M4.at(m, t.v[i+3], t.v[i+4], t.v[i+5]), [m[12], m[13], m[14]]); b.v.push(...p, ...n, ...t.v.slice(i+6, i+12), u+2); } for(const q of t.i) b.i.push(q+at);
  }
  /* loose trousers tucked into tall boots */
  for(const [s, h] of [[1, 10], [-1, 13]]){ const x = .098*s, k = h+1, f = h+2;
    loft(b, [[x-.012*s,.955,.004,.070,.092,0,h,.35,PANTS],[x-.004*s,.905,.004,.086,.104,h,0,.45],[x+.004*s,.840,.002,.093,.108,h,0,.12],[x+.006*s,.760,0,.092,.106,h],[x+.005*s,.660,-.002,.086,.098,h],[x+.003*s,.570,-.002,.080,.090,h],[x+.002*s,.530,-.002,.078,.087,h,k,.22],[x+.002*s,.495,0,.078,.087,h,k,.5],[x+.003*s,.455,.004,.081,.090,k,h,.22],[x+.004*s,.400,.010,.086,.096,k],[x+.004*s,.355,.012,.084,.094,k],[x+.002*s,.325,.010,.070,.080,k,null,0,PANTS2],[x,.312,.008,.060,.070,k],
      [x,.335,.008,.066,.076,k,null,0,BOOT],[x,.338,.008,.061,.071,k],[x,.312,.008,.062,.072,k],[x,.240,.008,.056,.066,k],[x,.150,.004,.047,.056,k,f,.25],[x,.110,.002,.047,.058,f,k,.3],[x,.080,-.002,.047,.063,f]], {n:N, sq:2.2});
    for(const y of [.285, .225]){ const r = y > .25 ? .064 : .0585; loft(b, [[x,y-.012,.008,r,r+.010,k,null,0,SCARF2],[x,y+.012,.008,r+.002,r+.012,k]], {n:N, sq:2.2}); b.on(k); b.look = BRASS; b.box(x+(r+.002)*s,y,.008,.007,.020,.022,.003); }
    loft(b, [[x,.046,.078,.026,.030,f,null,0,BOOT],[x,.054,.070,.040,.044,f],[x,.060,.030,.045,.052,f],[x,.060,-.020,.045,.052,f],[x,.052,-.070,.047,.042,f],[x,.044,-.115,.048,.033,f],[x,.038,-.152,.041,.027,f],[x,.033,-.172,.026,.019,f]], {axis:"z", n:14, sq:2.5}); loft(b, [[x,.010,.084,.034,.012,f,null,0,SOLE],[x,.012,.060,.047,.014,f],[x,.012,-.110,.052,.014,f],[x,.013,-.158,.043,.012,f],[x,.015,-.180,.026,.009,f]], {axis:"z", n:12, sq:3.2});
  }
  return b;
}
/* ======================================================================
   THE OTHERS: shared body parts, then one function each for hair and clothes
   ====================================================================== */
const P2 = (c, r = .55) => paint(c, r), TM = (v) => paint([v,v,v], .55, 0, 1), STEEL = paint([.50,.53,.58], .35), INKF = flat([.012,.014,.020]), WHITE = P2([.72,.72,.70]);
const ring = (b, c, rx, ry, r, n = 22, tilt = 0) => { const m = 6, G = Array.from({length:n}, (_, i) => { const a = i/n*2*PI; return Array.from({length:m}, (_, k) => { const q = k/m*2*PI, y = sin(a)*(ry+cos(q)*r); return b.vert([c[0]+cos(a)*(rx+cos(q)*r), c[1]+y, c[2]+sin(q)*r+y*tilt], norm([cos(a)*cos(q), sin(a)*cos(q), sin(q)])); }); }); for(let i = 0; i < n; i++) for(let k = 0; k < m; k++) quadF(b, G[i][k], G[(i+1)%n][k], G[(i+1)%n][(k+1)%m], G[i][(k+1)%m]); };
/* trousers or tights up to the waist, then the top. w = shoulder width, wa = waist, ch = chest depth */
function trunk(b, o){
  const h = o.hip || 1, w = o.w || 1, wa = o.wa || 1, d = o.ch || 1, z = -(d-1)*.05;
  loft(b, [[0,.830,0,.068,.078,0,null,0,o.pants],[0,.870,.002,.140*h,.104,0],[0,.920,.004,.164*h,.114,0],[0,.965,.002,.156*h,.105,0],[0,1.000,0,.146*mix(h,wa,.5),.097,0,1,.35],[0,1.010,0,.144*wa,.095,0,1,.4,o.top],[0,1.060,0,.134*wa,.090,1,2,.15],[0,1.110,0,.136*wa,.092,1,2,.45],[0,1.170,z*.5,.150*w,.104*mix(1,d,.6),1,2,.85],[0,1.235,z,.162*w,.112*d,2,null,0],[0,1.290,z,.170*w,.112*d,2],[0,1.350,z*.3,.174*w,.104,2],[0,1.405,.004,.160*w,.092,2],[0,1.440,.006,.115*w,.074,2],[0,1.470,.006,.066,.058,2,3,.3]], {n:22, sq:2.3});
  loft(b, [[0,1.445,.008,.056*(o.neck||1),.053,2,3,.3,o.neckLook || o.skin],[0,1.500,.004,.046*(o.neck||1),.047,3,2,.2],[0,1.560,0,.046*(o.neck||1),.049,3]], {n:16, open:true});
}
/* cl = [where it starts, look, extra width] from the shoulder down to the wrist */
function limbs(b, o){
  const k0 = o.arm || 1, cl = o.sleeve;
  for(const [s, u] of [[1, 4], [-1, 7]]){ const x = .188*s, y = q => 1.415-q, base = [[-.024,.056,.060],[.004,.061,.064],[.036,.057,.061],[.075,.053,.058],[.13,.049,.054],[.19,.044,.048],[.245,.040,.044],[.28,.040,.044],[.315,.042,.045],[.37,.041,.043],[.43,.036,.038],[.475,.032,.033],[.515,.029,.028]], R = [], at = q => cl.reduce((a, c) => q >= c[0]-1e-6 ? c : a, cl[0]);
    const bone = q => q < -.01 ? [2, u, .5] : q < .02 ? [u, 2, .3] : q < .06 ? [u, 2, .1] : q < .23 ? [u, null, 0] : q < .262 ? [u, u+1, .22] : q < .30 ? [u, u+1, .5] : q < .34 ? [u+1, u, .22] : [u+1, null, 0], keys = base.map(r => [r[0]+1, r[1], r[2]]), put = (q, c, first) => { const [w, d] = kf(keys, q+1); R.push([x+(q < 0 ? -.012*s : 0), y(q), .005, w*k0+c[2], d*k0+c[2], ...bone(q), ...(first ? [c[1]] : [])]); };
    R.push([x-.040*s, y(-.026), .005, .044, .048, 2, u, .25, cl[0][1]]); const cuts = cl.map(c => c[0]), qs = [...new Set([...base.map(r => r[0]), ...cuts])].sort((a, c) => a-c); for(const q of qs){ const i = cuts.indexOf(q); if(i > 0) put(q-.0015, cl[i-1]); put(q, at(q), i > 0); } loft(b, R, {n:16, sq:2.15});
    const F = blank(); handBones(s > 0 ? POSE.grip : POSE.fore, s, F, 0); const t = new Mesher(); handShape(t, s, 2, o.hand || o.skin, true); const n0 = b.v.length/13; for(let i = 0; i < t.v.length; i += 13){ const k = t.v[i+12] & 31, m = F.subarray(k*16, k*16+16), p = M4.at(m, t.v[i], t.v[i+1], t.v[i+2]), n = sub(M4.at(m, t.v[i+3], t.v[i+4], t.v[i+5]), [m[12], m[13], m[14]]); b.v.push(...p, ...n, ...t.v.slice(i+6, i+12), u+2); } for(const q of t.i) b.i.push(q+n0);
  }
  /* legs: g = looseness, boot = how high it comes, th = look of the thigh, sh = of the shin */
  const g = o.leg || 1, sn = o.shin || g;
  for(const [s, h] of [[1, 10], [-1, 13]]){ const x = .098*s, k = h+1, f = h+2, bt = o.boot || .30, th = o.thigh || o.pants, sh = o.calf || th, cut = o.cut || .66;
    loft(b, [[x-.012*s,.955,.004,.068,.090,0,h,.35,o.pants],[x-.004*s,.905,.004,.084*mix(1,g,.5),.102,h,0,.45],[x,.840,.002,.084*g,.099*g,h,0,.12],[x,.760,0,.079*g,.092*g,h],[x,cut+.001,-.002,.071*g,.083*g,h],[x,cut,-.002,.071*g-(o.step||0),.083*g-(o.step||0),h,null,0,th],[x,.570,-.002,.063*g,.073*g,h],[x,.530,-.002,.060*g,.069*g,h,k,.22],[x,.495,-.001,.058*g,.068*g,h,k,.5],[x,.455,.003,.058*sn,.068*sn,k,h,.22,sh],[x,.400,.008,.059*sn,.071*sn,k],[x,.340,.011,.057*sn,.069*sn,k],[x,Math.max(bt-.01,.12),.009,.050*sn,.060*sn,k]], {n:16, sq:2.2});
    loft(b, [[x,bt-.004,.009,.052,.062,k,null,0,o.shoe],[x,bt+.006,.009,.061,.071,k],[x,bt-.014,.009,.059,.069,k],[x,bt*.62+.03,.008,.054,.064,k],[x,.150,.004,.047,.056,k,f,.25],[x,.110,.002,.047,.058,f,k,.3],[x,.080,-.002,.047,.063,f]], {n:16, sq:2.2}); if(o.cuff){ loft(b, [[x,bt-.030,.009,.0615,.0715,k,null,0,o.cuff],[x,bt-.004,.009,.0635,.0735,k]], {n:16, sq:2.2}); }
    loft(b, [[x,.046,.078,.026,.030,f,null,0,o.toe || o.shoe],[x,.054,.070,.040,.044,f],[x,.060,.030,.045,.052,f],[x,.060,-.020,.045,.052,f],[x,.052,-.070,.047,.042,f],[x,.044,-.115,.047,.033,f],[x,.038,-.152,.040,.027,f],[x,.033,-.172,.025,.019,f]], {axis:"z", n:14, sq:2.5}); loft(b, [[x,.010,.084,.034,.012,f,null,0,o.sole || SOLE],[x,.012,.060,.047,.014,f],[x,.012,-.110,.052,.014,f],[x,.013,-.158,.043,.012,f],[x,.015,-.180,.026,.009,f]], {axis:"z", n:12, sq:3.2});
  }
}
/* cloth hanging from the hips: rings [y, half width, half depth, how much it follows the legs], gap = open at the front, folds = how wavy */
function skirt(b, rings, look, lining, o = {}){
  const n = o.n || 40, gap = o.gap || 0, a0 = o.back ? -PI/2+gap : -PI/2+gap, f = o.folds || 0, W = o.waves || 12, lay = (k, s, L) => rings.map((r, j) => { b.look = L; return Array.from({length:n+1}, (_, i) => { const a = a0+(2*PI-2*gap)*i/n, c = cos(a), q = sin(a), t = j/(rings.length-1), w = (1+sin(a*W)*f*t)*k, x = c*r[1]*w; b.bone = two(0, x > 0 ? 10 : 13, clamp01(r[3]*min(1, abs(c)*1.5))); return b.vert([x, r[0]+(o.hem ? o.hem(a, t) : 0), q*r[2]*w], norm([s*c/r[1]+cos(a*W)*f*W*t*-q*s*3, .15*s, s*q/r[2]+cos(a*W)*f*W*t*c*s*3])); }); });
  for(const G of [lay(1, 1, look), lay(.97, -1, lining)]) for(let j = 0; j < rings.length-1; j++) for(let i = 0; i < n; i++) quadF(b, G[j][i], G[j][i+1], G[j+1][i+1], G[j+1][i]);
}
/* a face. e: colours [edge, middle, glow], open = how wide the eyes are, size, lash, brow [colour, tilt, thickness], mouth, blush */
function face(b, o){
  const skin = o.skin, hd = []; for(let i = 0; i <= 26; i++){ const y = mix(HEAD[0][0], HEAD.at(-1)[0], i/26), [w, d, z] = headAt(y); hd.push([0,y,z,w,d,3,null,0,...(i ? [] : [skin])]); } loft(b, hd, {n:28, sq:2});
  b.on(3); b.look = skin; for(const s of [1, -1]) b.ball(s*.088,1.634,.008,.010,.021,.015); { const f = onFace(0, 1.612).p, k = o.nose || .7; b.box(0,1.614,f[2]-.001*k,.010*k,.024*k,.014*k,.0045*k,{rx:.34}); }
  const z = o.size || 1, op = o.open ?? 1, cy = o.eyeY || 1.643, cx = .0385, tilt = o.tilt || 0, lid = 1.6655*0+cy+.0205*z*op;
  for(const s of [1, -1]){ const E = l => l.map(([x, y, r]) => { const dx = (x-cx)*z, dy = (y-1.648)*z, up = dy > 0 ? dy*op : dy, p = [s*(cx+dx), cy+up+dx*tilt]; return r === undefined ? p : [...p, r*z]; }), clip = l => l.map(([x, y]) => [x, min(y, lid)]);
    decal(b, E([[.0165,1.640],[.0190,1.6545],[.0270,1.6655],[.0400,1.6690],[.0530,1.6650],[.0595,1.6540],[.0565,1.6400],[.0480,1.6300],[.0360,1.6270],[.0240,1.6305]]), flat([.86,.87,.88]), .0010);
    const iris = (dy, rx, ry) => clip(oval(s*cx, cy+dy*z, rx*z, ry*z)); decal(b, iris(0, .0140, .0190), flat(o.eyes[0]), .0018); decal(b, iris(-.0035, .0116, .0145), flat(o.eyes[1]), .0024); decal(b, iris(-.0100, .0082, .0070), flat(o.eyes[2]), .0029); decal(b, iris(.0005, .0052, .0085), flat(o.eyes[0].map(v => v*.22)), .0034);
    decal(b, oval(s*cx-.0050*z, cy+.0080*z*op, .0040*z, .0046*z, 12), flat([1,1,1]), .0040); decal(b, oval(s*cx+.0055*z, cy-.0095*z, .0022*z, .0026*z, 10), flat([1,1,1]), .0040);
    stroke(b, E([[.0145,1.6440,.0010],[.0200,1.6600,.0026],[.0380,1.6705,.0036*(o.lash||1)],[.0555,1.6660,.0040*(o.lash||1)],[.0680,1.6570+(o.flick||0),.0008]]), INKF, .0046); if((o.lash||1) > 1.1) stroke(b, E([[.0560,1.6640,.0022],[.0640,1.6640,.0018],[.0715,1.6690,.0004]]), INKF, .0047); stroke(b, E([[.0320,1.6272,.0003],[.0450,1.6282,.0010],[.0570,1.6380,.0006]]), flat(o.line || [.16,.060,.045]), .0040);
    if(op < .8) stroke(b, E([[.0200,1.6700/1,.0004],[.0380,1.6790,.0010],[.0560,1.6750,.0004]]), flat(o.line || [.16,.060,.045]), .0038);
    const [bc, bt, bw] = o.brow; stroke(b, [[s*.0150,1.6830+(o.browY||0)-bt,.0026*bw],[s*.0340,1.6905+(o.browY||0),.0034*bw],[s*.0560,1.6915+(o.browY||0)+bt*.3,.0026*bw],[s*.0670,1.6860+(o.browY||0)+bt*.5,.0006]], flat(bc), .0044);
    if(o.blush) decal(b, oval(s*.0500, 1.6090, .0125, .0055, 14), flat(o.blush), .0011); }
  const M = o.mouth || "calm", ml = flat([.20,.050,.045]); if(M === "calm") stroke(b, [[-.0120,1.5795,.0004],[0,1.5785,.0010],[.0120,1.5800,.0004]], ml, .0024); if(M === "smile") stroke(b, [[-.0170,1.5835,.0005],[-.0060,1.5775,.0011],[.0070,1.5775,.0011],[.0175,1.5838,.0005]], ml, .0024); if(M === "smirk") stroke(b, [[-.0140,1.5775,.0004],[0,1.5770,.0011],[.0120,1.5800,.0011],[.0200,1.5870,.0005]], ml, .0024); if(M === "grin"){ decal(b, [[-.0180,1.5850],[0,1.5815],[.0180,1.5850],[.0130,1.5745],[0,1.5700],[-.0130,1.5745]], flat([.55,.12,.10]), .0014); decal(b, [[-.0165,1.5845],[0,1.5812],[.0165,1.5845],[.0140,1.5795],[0,1.5770],[-.0140,1.5795]], flat([.90,.89,.87]), .0019); stroke(b, [[-.0190,1.5862,.0006],[0,1.5815,.0010],[.0190,1.5862,.0006]], ml, .0026); } if(M === "firm") stroke(b, [[-.0190,1.5770,.0007],[0,1.5795,.0014],[.0190,1.5765,.0007]], ml, .0024);
}
/* hair lying on the head. low(f, a) = how far down it comes: f = 1 at the front, -1 at the back */
function scalp(b, look, low, thick = .010){
  b.on(3); b.look = look; const n = 40, m = 9, G = []; for(let j = 0; j <= m; j++) G.push(Array.from({length:n}, (_, i) => { const a = i/n*2*PI, y = mix(low(-sin(a), a), 1.7885, 1-(1-j/m)**1.5), [w, d, z] = headAt(y), k = j ? 1 : 0; return b.vert([cos(a)*(w+.002+thick*k), y+.012*(j/m), z+sin(a)*(d+.002+thick*k)], norm([cos(a)/w*.09, (y-1.67)*9, sin(a)/d*.09])); }));
  for(let j = 0; j < m; j++) for(let i = 0; i < n; i++) quadF(b, G[j][i], G[j][(i+1)%n], G[j+1][(i+1)%n], G[j+1][i]); const c = b.vert([0,1.804,.006], [0,1,0]); for(let i = 0; i < n; i++) tri(b, c, G[m][i], G[m][(i+1)%n]);
}
const LOW = (front, side, back) => f => f > .35 ? mix(side, front, (f-.35)/.65) : f > -.2 ? mix(mix(back, side, .55), side, (f+.2)/.55) : mix(back, mix(back, side, .55), (f+1)/.8);
const rootAt = (a, y, o = .004) => { const [w, d, z] = headAt(y); return [sin(a)*(w+o), y, z-cos(a)*(d+o)]; };
/* everything from the neck up gets bigger, the way anime heads are */
function grow(b, from, k){ for(let i = from; i < b.v.length; i += 13) if(b.v[i+1] > 1.500 && b.v[i+12] === 3){ const q = 1+k*min(1, (b.v[i+1]-1.500)/.04); b.v[i] *= q; b.v[i+1] = 1.500+(b.v[i+1]-1.500)*q; b.v[i+2] *= q; } }
/* which of the three swinging pieces a point hangs on */
const hang = y => y > 1.44 ? two(16, 2, clamp01((y-1.44)/.05)) : y > 1.24 ? two(16, 17, clamp01((1.40-y)/.16)) : y > 1.04 ? two(17, 18, clamp01((1.24-y)/.18)) : 18;
const FACE_M = HEAD, FACE_F = [[1.540,.012,.014,-.062],[1.550,.033,.037,-.044],[1.568,.056,.063,-.025],[1.596,.074,.083,-.010],[1.627,.082,.092,-.003],[1.665,.0875,.097,.001],[1.705,.087,.097,.003],[1.745,.076,.085,.005],[1.775,.050,.057,.006],[1.790,.010,.012,.006]];
const FAIR = P2([.80,.52,.40]), WARM = P2([.72,.44,.30]), DEEP = P2([.36,.180,.105]), TAN2 = P2([.58,.33,.20]);

/* MIO, a calm chemist: midnight braid, goggles, a hooded poncho */
function makeMio(){
  const b = new Mesher(), H1 = P2([.022,.036,.130], .5), H2 = P2([.10,.17,.42], .5), TOP = P2([.62,.60,.56]), DARK = P2([.040,.044,.060]); HEAD = FACE_F;
  trunk(b, {skin:FAIR, pants:DARK, top:TOP, neckLook:TOP, w:.90, wa:.90, ch:1.10, hip:1.0, neck:.95}); limbs(b, {skin:FAIR, arm:.88, sleeve:[[-.026,TOP,0],[.42,TOP,.006],[.470,DARK,.004]], hand:DARK, pants:DARK, thigh:DARK, calf:DARK, leg:.92, shin:.92, boot:.215, shoe:P2([.14,.080,.050]), cuff:TM(.5)});
  /* poncho with a hood lying on the back */
  coat(b, [[1.115,.224,.176,-.004,2,1,.35],[1.135,.224,.175,-.004,2,2,0],[1.230,.218,.164,-.003,2,2,0],[1.330,.212,.146,0,2,2,0],[1.400,.186,.122,.004,2,2,0],[1.445,.124,.096,.008,2,2,0],[1.480,.092,.082,.010,2,2,0]], TM(.50), TM(.20), t => mix(.10, .34, t)); coat(b, [[1.108,.228,.180,-.004,2,1,.35],[1.128,.2275,.179,-.004,2,2,0]], WHITE, WHITE, .10);
  b.on(2); b.look = TM(.40); b.ball(0,1.435,.122,.105,.052,.058).ball(0,1.400,.150,.070,.050,.040); b.look = BRASS; b.ball(0,1.440,-.098,.013,.013,.008);
  /* belt with three little bottles */
  loft(b, [[0,.985,0,.152,.102,0,1,.2,P2([.14,.080,.050])],[0,1.015,0,.148,.099,0,1,.3]], {n:22, sq:2.3}); b.on(0); [[.080,[.10,.62,.50]],[.112,[.75,.22,.45]],[.142,[.80,.60,.10]]].forEach(([x, c], i) => { b.look = P2(c, .3); b.tube(x, -.096+i*.018, .930, .985, .0125, .0125, 10, {up:1}); b.look = P2([.30,.18,.10]); b.tube(x, -.096+i*.018, .985, .998, .008, .008, 8, {up:1}); });
  skirt(b, [[1.000,.152,.104,0],[.940,.182,.134,.25],[.860,.206,.158,.50],[.790,.220,.172,.62]], P2([.10,.105,.150]), DARK, {folds:.030, waves:14});
  const h0 = b.v.length; b.on(3); face(b, {skin:FAIR, eyes:[[.10,.14,.17],[.36,.50,.56],[.70,.84,.86]], size:1.16, open:.74, lash:1.15, brow:[[.022,.036,.130],-.001,.75], mouth:"calm", nose:.55, line:[.42,.17,.14]});
  scalp(b, H1, LOW(1.722, 1.660, 1.552)); /* straight fringe */
  for(let i = 0; i < 9; i++){ const a = -.86+i*.215, r = rootAt(a, 1.752, .004), e = rootAt(a*1.04, 1.690+(i%2)*.006, .013), m = rootAt(a, 1.728, .016); b.on(3); lock(b, [r, m, e, [e[0]*1.005, e[1]-.012, e[2]]], .021, .008, i % 4 === 1 ? H2 : H1, null, 2); }
  for(const s of [1, -1]){ lock(b, [rootAt(s*1.05, 1.750), rootAt(s*1.12, 1.690, .016), rootAt(s*1.14, 1.600, .015), [s*.078,1.512,-.040]], .023, .010, H1, H2, .75); lock(b, [rootAt(s*1.50, 1.745), rootAt(s*1.55, 1.680, .014), rootAt(s*1.75, 1.600, .014), rootAt(s*2.2, 1.552, .010)], .036, .013, H1, null); }
  /* goggles pushed up */
  { b.on(3); b.look = P2([.09,.055,.040]); const n = 32, G = [1.742, 1.758].map((y, j) => Array.from({length:n}, (_, i) => { const a = i/n*2*PI, [w, d, z] = headAt(y); return b.vert([cos(a)*(w+.021), y-sin(a)*.012, z+sin(a)*(d+.021)], [cos(a), 0, sin(a)]); })); for(let i = 0; i < n; i++) quadF(b, G[0][i], G[0][(i+1)%n], G[1][(i+1)%n], G[1][i]); for(const s of [1, -1]){ b.look = BRASS; ring(b, [s*.036,1.764,-.106], .026, .023, .0058, 22, .35); b.look = P2([.12,.55,.52], .2); b.ball(s*.036,1.764,-.104,.024,.021,.007); } }
  grow(b, h0, .10);
  /* the braid: crossing knots down the back */
  for(let i = 0; i < 11; i++){ const t = i/10, y = 1.520-t*.52, r = mix(.036, .021, t); b.look = i % 3 === 1 ? H2 : H1; b.bone = hang(y); b.ball((i%2 ? 1 : -1)*r*.42, y, .132+min(1, t*5)*.016, r, .034, r*.86); } b.bone = 18; b.look = TM(.62); b.ball(0,.985,.150,.017,.013,.017); b.look = H1; b.ball(0,.945,.150,.017,.036,.015);
  HEAD = FACE_M; return b;
}

/* VESPER, a thief of the night: wine-red bob, half mask, tailcoat */
function makeVesper(){
  const b = new Mesher(), H1 = P2([.250,.018,.050], .5), H2 = P2([.62,.10,.14], .5), BLK = P2([.022,.020,.030]), GOLD = P2([.72,.46,.12], .3), CREAM = P2([.74,.68,.58]); HEAD = FACE_F;
  trunk(b, {skin:WARM, pants:BLK, top:CREAM, w:.90, wa:.86, ch:1.13, hip:1.02, neck:.93}); limbs(b, {skin:WARM, arm:.88, sleeve:[[-.026,TM(.5),.004],[.395,TM(.5),.012],[.425,GOLD,.013],[.436,CREAM,.008],[.470,BLK,.002]], hand:BLK, pants:BLK, leg:.92, shin:.92, boot:.470, shoe:BLK, cuff:GOLD, step:0});
  coat(b, [[1.010,.158,.110,0,0,1,.5],[1.060,.152,.106,0,1,2,.2],[1.130,.158,.114,-.002,1,2,.6],[1.230,.176,.136,-.006,2,2,0],[1.320,.186,.132,-.002,2,2,0],[1.395,.178,.112,.004,2,2,0],[1.440,.130,.092,.008,2,2,0],[1.475,.088,.080,.012,2,2,0],[1.510,.094,.088,.018,2,2,0]], TM(.50), P2([.16,.02,.05]), t => mix(.16, .82, t**1.2));
  b.on(1); b.look = GOLD; for(const s of [1, -1]) for(let i = 0; i < 3; i++){ b.bone = i < 1 ? 1 : 2; b.ball(s*(.044+i*.014), 1.075+i*.062, -.113-i*.012, .0085, .0085, .005); }
  /* tails: long at the back, cut away in front */
  skirt(b, [[1.030,.160,.112,0],[.960,.180,.134,.20],[.860,.196,.152,.45],[.730,.206,.170,.58],[.600,.210,.186,.55]], TM(.50), P2([.16,.02,.05]), {gap:1.02, folds:.02, waves:6, hem:(a, t) => { const k = max(0, sin(a)); return t*(1-k)*.24 - (abs(cos(a)) < .10 ? t*-.09 : 0); }});
  loft(b, [[0,.992,0,.1605,.1125,0,1,.2,BLK],[0,1.022,0,.1590,.1110,0,1,.3]], {n:22, sq:2.3}); b.on(0); b.look = GOLD; b.box(0,1.007,-.113,.036,.030,.008,.003);
  /* ribbon at the throat */
  b.on(2); b.look = P2([.42,.030,.070]); for(const s of [1, -1]) b.ball(s*.030,1.452,-.092,.030,.017,.012); b.ball(0,1.452,-.097,.011,.012,.010); for(const s of [1, -1]) b.box(s*.013,1.405,-.112,.018,.080,.006,.002,{rz:s*.16,rx:.16});
  const h0 = b.v.length; b.on(3); face(b, {skin:WARM, eyes:[[.03,.13,.08],[.10,.52,.28],[.52,.88,.52]], size:1.12, open:.94, tilt:.16, lash:1.35, flick:.003, brow:[[.17,.012,.034],.003,.8], mouth:"smirk", nose:.55, line:[.36,.13,.10]});
  /* the mask: a band across the eyes with a wing at each side */
  for(const s of [1, -1]){ const L = [[.0000,1.6620],[.0170,1.6760],[.0400,1.6850],[.0640,1.6830],[.0800,1.6920],[.0770,1.6500],[.0640,1.6250],[.0420,1.6130],[.0180,1.6190],[.0000,1.6400]], O = L.map(p => [p[0]*s, p[1]]), inn = [[.0140,1.6440],[.0180,1.6580],[.0280,1.6700],[.0420,1.6735],[.0580,1.6720],[.0690,1.6640],[.0640,1.6440],[.0520,1.6280],[.0370,1.6220],[.0220,1.6280]], I = [9,0,1,2,3,4,5,6,7,8].map(i => inn[(i+1)%10]).map(p => [p[0]*s, p[1]]); b.look = flat([.018,.016,.028]); const A = O.map(p => { const q = onFace(p[0], p[1], .0052); return b.vert(q.p, q.n); }), B = I.map(p => { const q = onFace(p[0], p[1], .0052); return b.vert(q.p, q.n); }); for(let i = 0; i < 10; i++) quadF(b, A[i], A[(i+1)%10], B[(i+1)%10], B[i]); stroke(b, L.slice(0, 5).map(([x, y], i) => [x*s, y, i ? .0010 : .0008]), flat([.80,.54,.16]), .0060); }
  /* a round bob, one side longer, with a curl */
  scalp(b, H1, LOW(1.728, 1.660, 1.560), .014);
  for(const [a, y1, w, tp] of [[1.18,1.560,.034,0],[1.55,1.545,.038,1],[1.95,1.535,.040,0],[2.4,1.530,.042,0],[2.85,1.528,.042,1],[-2.85,1.528,.042,0],[-2.4,1.522,.042,0],[-1.95,1.515,.040,1],[-1.55,1.500,.038,0],[-1.18,1.490,.034,0]]){ const r = rootAt(a, 1.760, .002); lock(b, [r, rootAt(a, 1.690, .030), rootAt(a, 1.600, .038), [rootAt(a, 1.600, .030)[0]*.92, y1, rootAt(a, 1.600, .022)[2]*.86]], w, .017, H1, tp ? H2 : null, .70); }
  for(const [p, w, tp] of [[[[.036,1.772,-.070],[.000,1.768,-.112],[-.050,1.738,-.110],[-.090,1.690,-.062]],.026,0],[[[.040,1.770,-.068],[.062,1.752,-.098],[.086,1.716,-.076],[.096,1.660,-.040]],.024,1],[[[.034,1.774,-.070],[-.010,1.756,-.116],[-.040,1.716,-.116],[-.056,1.694,-.104]],.016,1]]) lock(b, p, w, .010, H1, tp ? H2 : null, .74);
  /* a feather behind the ear */
  for(const [k, w, L] of [[0,.026,CREAM],[.012,.020,TM(.60)]]) lock(b, [[-.100,1.690+k,.004+k],[-.122,1.735,.044+k],[-.136,1.775+k,.100],[-.134,1.800+k,.165-k*2]], w, .004, L, null, 1, .55); b.look = GOLD; b.ball(-.102,1.696,-.006,.012,.012,.008); for(const s of [1, -1]) b.ball(s*.094,1.606,.000,.006,.009,.006);
  grow(b, h0, .09); HEAD = FACE_M; return b;
}

/* GENTA, a quiet swordsman: ash topknot, stubble, one huge wrapped blade */
function makeGenta(){
  const b = new Mesher(), H1 = P2([.155,.160,.175], .5), H2 = P2([.42,.43,.45], .5), NAVY = P2([.030,.034,.052]), ROPE = P2([.52,.36,.17]), CL = P2([.48,.42,.33]);
  trunk(b, {skin:TAN2, pants:NAVY, top:P2([.080,.075,.085]), w:1.06, wa:1.08, ch:1.05, hip:1.03, neck:1.28}); const HK = P2([.075,.070,.095]);
  limbs(b, {skin:TAN2, arm:1.16, sleeve:[[-.026,TM(.42),.006],[.060,TAN2,0],[.330,NAVY,.004],[.350,CL,.004],[.365,NAVY,.004],[.440,CL,.004],[.455,NAVY,.004],[.495,TAN2,0]], pants:HK, leg:1.24, shin:1.22, boot:.225, shoe:P2([.11,.075,.050]), cuff:CL});
  /* long sleeveless coat, belted with rope */
  coat(b, [[1.000,.176,.126,0,0,1,.4],[1.070,.172,.124,0,1,2,.2],[1.150,.182,.132,0,1,2,.7],[1.250,.198,.142,0,2,2,0],[1.350,.202,.134,.002,2,2,0],[1.410,.182,.116,.006,2,2,0],[1.450,.128,.094,.010,2,2,0],[1.485,.098,.086,.014,2,2,0]], TM(.42), TM(.16), t => mix(.12, .66, t)); coat(b, [[1.425,.166,.112,.006,2,2,0],[1.455,.128,.098,.010,2,2,0],[1.490,.102,.090,.014,2,2,0]], NAVY, NAVY, .60);
  skirt(b, [[1.010,.178,.128,0],[.900,.202,.156,.40],[.760,.222,.180,.62],[.600,.236,.198,.62],[.470,.242,.208,.55]], TM(.42), TM(.16), {gap:.34, folds:.016, waves:8});
  for(const y of [.992, 1.018]) loft(b, [[0,y-.010,0,.183,.133,0,1,.2,ROPE],[0,y,0,.190,.140,0,1,.2],[0,y+.010,0,.183,.133,0,1,.2]], {n:26, sq:2.3}); b.on(0); b.look = ROPE; b.ball(.060,1.004,-.136,.026,.022,.018); b.box(.050,.930,-.146,.014,.130,.012,.005,{rz:.08}).box(.078,.945,-.142,.014,.100,.012,.005,{rz:-.10});
  /* the blade, wrapped in cloth, across the back */
  { const m0 = b.m; b.on(2); b.m = M4.all(M4.move(.02,1.30,.196), M4.rz(.62)); b.look = CL; b.box(0,-.140,0,.118,.760,.034,.014); b.look = P2([.33,.28,.21]); for(let i = 0; i < 8; i++) b.box(0,-.470+i*.094,0,.126,.013,.040,.005,{rz:i%2 ? .16 : -.16}); b.look = P2([.09,.085,.095], .35); b.box(0,.262,0,.170,.030,.048,.010); b.look = NAVY; b.box(0,.375,0,.034,.200,.032,.012); b.look = TM(.60); for(let i = 0; i < 4; i++) b.box(0,.305+i*.045,0,.038,.012,.036,.004,{rz:.3}); b.look = BRASS; b.ball(0,.482,0,.024,.022,.022); b.m = m0; b.look = ROPE; for(const [x, y, z] of [[.115,1.395,-.110],[.062,1.320,-.140],[.005,1.245,-.146],[-.055,1.170,-.136],[-.110,1.100,-.110]]) { b.on(two(1, 2, clamp01((y-1.08)/.14))); b.box(x, y, z, .108, .024, .024, .008, {rz:.92}); } }
  const h0 = b.v.length; b.on(3); face(b, {skin:TAN2, eyes:[[.030,.040,.060],[.16,.25,.38],[.42,.56,.70]], size:.90, open:.72, tilt:.10, eyeY:1.646, brow:[[.10,.10,.11],.005,1.65], browY:-.005, mouth:"firm", nose:1.25, line:[.24,.10,.07]});
  /* stubble along the jaw, and a beard at the chin */
  b.look = flat([.24,.15,.105]); for(let i = 0; i < 64; i++){ const a = (i%16)/15*2-1, y = 1.552+Math.floor(i/16)*.011+a*a*.030, x = a*headAt(y)[0]*.93; if(abs(x) > .016 || y < 1.566){ const q = onFace(x, y, .0012), m = b.v.length/13; b.vert([q.p[0]-.0011,q.p[1],q.p[2]], q.n); b.vert([q.p[0]+.0011,q.p[1],q.p[2]], q.n); b.vert([q.p[0],q.p[1]-.0050,q.p[2]], q.n); tri(b, m, m+1, m+2); } } b.on(3); lock(b, [[0,1.560,-.090],[0,1.540,-.092],[.002,1.522,-.086]], .017, .009, H1, null); for(const s of [1, -1]) lock(b, [rootAt(s*1.22,1.690,.006), rootAt(s*1.18,1.635,.007), rootAt(s*1.05,1.585,.005)], .015, .007, H1, null);
  /* pulled-back hair and a topknot with loose ends */
  scalp(b, H1, LOW(1.738, 1.672, 1.560), .008); for(let i = 0; i < 9; i++){ const a = -1.35+i*.3375, r = rootAt(a, 1.735-abs(a)*.020, .003); lock(b, [r, [r[0]*1.03, r[1]+.040, r[2]*.62], [r[0]*.62, 1.812, .020], [r[0]*.14, 1.822, .062]], .022, .008, H1, null); } b.look = TM(.60); b.ball(0,1.826,.060,.026,.018,.026); for(const [x, y, z, w] of [[0,1.945,.110,.026],[-.055,1.920,.095,.021],[.058,1.915,.110,.021],[.020,1.890,.180,.022],[-.030,1.900,.165,.020]]) lock(b, [[0,1.828,.060],[x*.35,1.875,.066],[x,y,z]], w, .015, H1, w > .021 ? H2 : null, .74); lock(b, [[.020,1.758,-.088],[.044,1.742,-.120],[.062,1.690,-.112],[.060,1.640,-.100]], .009, .005, H1, null);
  grow(b, h0, .035); return b;
}

/* TOMA, a kind student who can fight: honey hair, round glasses, varsity jacket */
function makeToma(){
  const b = new Mesher(), H1 = P2([.47,.255,.070], .5), H2 = P2([.76,.50,.19], .5), KH = P2([.32,.27,.19]), CREAM = P2([.70,.66,.58]);
  trunk(b, {skin:FAIR, pants:KH, top:WHITE, w:.98, wa:1.0, hip:.98}); limbs(b, {skin:FAIR, arm:.98, sleeve:[[-.026,CREAM,.008],[.430,CREAM,.012],[.445,TM(.5),.010],[.458,WHITE,.010],[.468,TM(.5),.010],[.482,WRAP,.002],[.505,WRAP2,.001]], pants:KH, leg:1.06, shin:1.04, boot:.150, shoe:TM(.46), toe:WHITE, sole:P2([.66,.64,.60]), cuff:WHITE});
  const V = P2([.09,.125,.090]); coat(b, [[.955,.176,.128,0,0,0,0],[1.000,.172,.124,0,0,1,.4]], TM(.34), TM(.2), .10); coat(b, [[1.000,.176,.128,0,0,1,.4],[1.070,.182,.134,0,1,2,.2],[1.150,.186,.136,0,1,2,.7],[1.250,.190,.138,0,2,2,0],[1.350,.192,.130,.002,2,2,0],[1.405,.176,.112,.006,2,2,0],[1.445,.124,.092,.008,2,2,0]], TM(.50), TM(.2), t => mix(.13, .46, t)); coat(b, [[1.430,.140,.100,.008,2,2,0],[1.465,.092,.082,.010,2,2,0],[1.492,.080,.074,.012,2,2,0]], TM(.34), TM(.2), .46);
  /* vest under the jacket, badge, bag strap and bag */
  coat(b, [[1.010,.150,.102,0,0,1,.4],[1.110,.152,.106,0,1,2,.5],[1.230,.168,.120,0,2,2,0],[1.340,.176,.114,0,2,2,0]], V, V, .002); b.on(2); b.look = WHITE; b.box(.112,1.300,-.116,.036,.040,.006,.003,{ry:-.35}); b.look = P2([.20,.115,.060]); for(const [x, y, z] of [[.128,1.415,-.070],[.098,1.350,-.122],[.048,1.265,-.148],[-.010,1.180,-.148],[-.070,1.105,-.140],[-.125,1.040,-.112]]) { b.on(two(1, 2, clamp01((y-1.08)/.14))); b.box(x, y, z, .034, .118, .016, .004, {rz:-.58}); } b.on(0); b.box(-.205,.930,.030,.055,.170,.190,.020); b.look = P2([.27,.160,.085]); b.box(-.234,.965,.030,.010,.100,.196,.004); b.look = BRASS; b.box(-.241,.925,.030,.005,.022,.026,.002);
  const h0 = b.v.length; b.on(3); face(b, {skin:FAIR, eyes:[[.10,.045,.016],[.42,.22,.080],[.78,.52,.24]], size:1.08, open:1.0, brow:[[.25,.12,.035],-.004,1.0], mouth:"smile", nose:.8, line:[.42,.17,.12]});
  for(const [x, y] of [[-.030,1.612],[-.022,1.605],[-.038,1.604],[.030,1.612],[.022,1.605],[.038,1.604]]) decal(b, oval(x, y, .0017, .0015, 8), flat([.56,.28,.17]), .0012);
  b.on(3); b.look = P2([.060,.045,.040], .3); for(const s of [1, -1]){ ring(b, [s*.0395,1.641,-.1085], .0310, .0300, .0021, 26); b.box(s*.0795,1.648,-.056,.0035,.0045,.108,.0012,{ry:s*.13}); } b.box(0,1.647,-.1105,.018,.0040,.0040,.0014);
  scalp(b, H1, LOW(1.726, 1.655, 1.556), .013);
  /* a tousled crown: narrow tufts leaning every which way */
  for(const [a, y, x, ty, z, w, tp] of [[-1.25,1.742,-.140,1.735,.010,.024,0],[-.85,1.762,-.130,1.800,-.040,.024,1],[-.45,1.776,-.075,1.838,-.055,.024,0],[-.05,1.782,-.010,1.852,-.040,.024,0],[.35,1.778,.062,1.846,-.050,.024,1],[.80,1.762,.122,1.806,-.030,.024,0],[1.25,1.742,.144,1.728,.005,.024,0],[-1.7,1.752,-.142,1.690,.060,.030,1],[1.7,1.752,.140,1.700,.055,.030,0],[-2.2,1.752,-.118,1.640,.120,.034,0],[2.2,1.752,.116,1.630,.124,.034,1],[-2.75,1.756,-.055,1.590,.146,.036,0],[2.75,1.756,.052,1.585,.148,.036,0],[3.14,1.760,.000,1.620,.156,.034,1]]){ const r = rootAt(a, y, .002); lock(b, [r, [r[0]*1.18, mix(y, ty, .35)+.020, r[2]*1.16], [mix(r[0], x, .7), mix(y, ty, .75)+.008, mix(r[2], z, .7)], [x, ty, z]], w, .015, H1, tp ? H2 : null, .74); }
  for(const [x0, z0, x, y, z, w, tp] of [[-.030,-.020,-.085,1.862,.010,.026,0],[.030,-.020,.090,1.866,-.005,.026,1],[.000,.000,.020,1.885,.030,.026,0],[-.030,.030,-.070,1.856,.080,.028,1],[.035,.030,.085,1.850,.085,.028,0],[.000,.045,-.008,1.850,.130,.030,0]]) lock(b, [[x0,1.792,z0],[mix(x0,x,.35),1.828,mix(z0,z,.35)],[x,y,z]], w, .015, H1, tp ? H2 : null, .74);
  for(const [p, w, tp] of [[[[-.020,1.770,-.076],[-.040,1.758,-.116],[-.052,1.718,-.118],[-.044,1.686,-.112]],.020,0],[[[.006,1.772,-.078],[.002,1.760,-.120],[-.010,1.718,-.124],[-.004,1.690,-.118]],.019,1],[[[.034,1.770,-.074],[.044,1.756,-.114],[.044,1.716,-.120],[.028,1.688,-.116]],.020,0],[[[.058,1.760,-.062],[.078,1.744,-.092],[.082,1.700,-.092],[.070,1.668,-.092]],.017,0],[[[-.052,1.762,-.064],[-.076,1.744,-.092],[-.088,1.698,-.084],[-.082,1.655,-.074]],.018,1]]) lock(b, p, w, .009, H1, tp ? H2 : null, .74);
  grow(b, h0, .085); return b;
}

/* LIORA, a sleepy mage who has seen everything: long copper-rose hair, star pins, cloak, moon staff */
function makeLiora(){
  const b = new Mesher(), H1 = P2([.60,.195,.155], .5), H2 = P2([.90,.48,.36], .5), PLUM = P2([.085,.045,.120]), GOLD = P2([.78,.56,.20], .3), DR = P2([.50,.46,.58]); HEAD = FACE_F;
  trunk(b, {skin:FAIR, pants:PLUM, top:DR, neckLook:DR, w:.87, wa:.88, ch:1.05, hip:.97, neck:.93}); limbs(b, {skin:FAIR, arm:.86, sleeve:[[-.026,DR,.004],[.26,DR,.010],[.440,DR,.024],[.462,GOLD,.024],[.474,FAIR,0]], pants:PLUM, leg:.90, shin:.90, boot:.265, shoe:P2([.23,.120,.085]), cuff:GOLD});
  skirt(b, [[1.040,.136,.096,0],[.980,.158,.116,.10],[.880,.196,.156,.40],[.760,.226,.188,.60],[.640,.246,.210,.62]], DR, PLUM, {folds:.022, waves:11}); skirt(b, [[.662,.2455,.2095,.62],[.638,.2500,.2140,.62]], GOLD, GOLD, {folds:.022, waves:11}); loft(b, [[0,1.026,0,.1385,.0975,0,1,.4,PLUM],[0,1.066,0,.1300,.0930,1,2,.1]], {n:22, sq:2.3});
  /* short cloak with a high collar and a gold edge */
  coat(b, [[1.010,.236,.190,.010,2,1,.5],[1.035,.236,.188,.010,2,1,.4],[1.140,.228,.172,.008,2,1,.15],[1.260,.218,.154,.006,2,2,0],[1.350,.206,.136,.006,2,2,0],[1.410,.176,.112,.008,2,2,0],[1.450,.116,.090,.010,2,2,0],[1.490,.086,.080,.012,2,2,0],[1.525,.096,.092,.020,2,2,0]], TM(.50), PLUM, t => mix(.86, .30, t)); coat(b, [[1.004,.2385,.1920,.010,2,1,.5],[1.026,.2385,.1905,.010,2,1,.4]], GOLD, GOLD, .86);
  const star = (x, y, z, r, nz, L) => { b.look = L; const c = b.vert([x, y, z+nz*.002], [0,0,nz]), v = Array.from({length:8}, (_, i) => { const a = i/8*2*PI, q = i%2 ? r*.36 : r; return b.vert([x+sin(a)*q, y+cos(a)*q, z], [0,0,nz]); }); for(let i = 0; i < 8; i++) tri(b, c, v[i], v[(i+1)%8]); }; b.on(2); b.look = GOLD; b.ball(0,1.455,-.092,.016,.016,.009);
  /* the staff: a crescent holding a small light, slung on the back */
  { const m0 = b.m; b.on(2); b.m = M4.all(M4.move(-.030,1.26,.212), M4.rz(-.42)); b.look = P2([.24,.140,.085]); b.tube(0, 0, -.62, .50, .0115, .0135, 10, {up:1}); b.look = GOLD; b.tube(0, 0, .49, .53, .019, .019, 10, {up:1}); const n = 18, Q = Array.from({length:n+1}, (_, i) => { const a = -2.50+i/n*5.0-PI/2, r = .013*sin(i/n*PI)+.0015; return Array.from({length:6}, (_, k) => { const q = k/6*2*PI; return b.vert([cos(a)*(.072+cos(q)*r), .608+sin(a)*(.072+cos(q)*r), sin(q)*r], norm([cos(a)*cos(q), sin(a)*cos(q), sin(q)])); }); }); for(let i = 0; i < n; i++) for(let k = 0; k < 6; k++) quadF(b, Q[i][k], Q[i+1][k], Q[i+1][(k+1)%6], Q[i][(k+1)%6]); b.look = flat([.62,.86,1]); b.ball(0,.612,0,.026,.026,.026); b.m = m0; }
  const h0 = b.v.length; b.on(3); face(b, {skin:FAIR, eyes:[[.13,.060,.26],[.42,.26,.70],[.80,.66,.96]], size:1.20, open:.62, lash:1.2, brow:[[.36,.10,.085],-.005,.7], mouth:"calm", nose:.5, line:[.42,.17,.14], blush:[.88,.36,.36]});
  /* parted in the middle, long at the sides and down to the waist at the back */
  scalp(b, H1, LOW(1.746, 1.665, 1.540), .012);
  for(const s of [1, -1]){ for(const [p, w, tp] of [[[[s*.004,1.796,-.050],[s*.030,1.776,-.108],[s*.074,1.722,-.098],[s*.094,1.655,-.060]],.026,0],[[[s*.006,1.800,-.040],[s*.052,1.782,-.090],[s*.092,1.720,-.070],[s*.104,1.640,-.036],[s*.098,1.540,-.044]],.026,1],[[[s*.010,1.800,-.020],[s*.070,1.776,-.040],[s*.108,1.700,-.016],[s*.112,1.610,.004],[s*.104,1.500,-.010]],.034,0]]) lock(b, p, w, .011, H1, tp ? H2 : null, .72); }
  for(const [a, w] of [[1.75,.040],[-1.75,.040],[2.2,.044],[-2.2,.044],[2.65,.046],[-2.65,.046],[3.14,.048]]){ const r = rootAt(a, 1.770, .002); lock(b, [r, rootAt(a, 1.690, .024), rootAt(a, 1.600, .028), [rootAt(a, 1.600, .02)[0]*.95, 1.500, rootAt(a, 1.600, .02)[2]*1.05+.012]], w, .016, H1, null); }
  for(const [x, y, z, r] of [[.076,1.744,-.092,.019],[.098,1.704,-.066,.013]]) { b.on(3); star(x, y, z-.006, r, -1, flat([.95,.74,.28])); } grow(b, h0, .115);
  /* the long part swings by itself */
  for(const [x, w, len, tp] of [[-.092,.040,.46,0],[-.055,.046,.54,1],[-.012,.048,.60,0],[.036,.046,.56,0],[.076,.044,.50,1],[.104,.034,.42,0]]){ const n = 12, m = 8, rows = []; for(let i = 0; i <= n; i++){ const t = i/n, y = 1.560-t*len, k = max(.05, (1-t**3.2)*(.80+.2*min(1, t*5))), z = .098+.056*min(1, t*3.5)+sin(t*7+x*30)*.006, cxx = x*(1+t*.25)+sin(t*5+x*40)*.007; b.bone = hang(y); b.look = tp && t > .66 ? H2 : H1; rows.push(Array.from({length:m}, (_, q) => { const c = cos(q/m*2*PI), s = sin(q/m*2*PI); return b.vert([cxx+c*w*.62*k, y, z+s*.020*k], norm([c/w, 0, s/.030])); })); } for(let i = 0; i < n; i++) for(let q = 0; q < m; q++) quadF(b, rows[i][q], rows[i][(q+1)%m], rows[i+1][(q+1)%m], rows[i+1][q]); }
  HEAD = FACE_M; return b;
}
function clamp01(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
window.FChars = {raiko:{name:"Raiko", make:makeRaiko}, mio:{name:"Mio", make:makeMio}, vesper:{name:"Vesper", make:makeVesper}, genta:{name:"Genta", make:makeGenta}, toma:{name:"Toma", make:makeToma}, liora:{name:"Liora", make:makeLiora}};
})();
