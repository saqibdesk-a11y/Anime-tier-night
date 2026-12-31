/* Last Fuse, the match on this screen: your movement and shots happen here at once, the server (fuse_sim.py)
   decides what they did, and everyone else is drawn a moment late so they move smoothly.
   Used by fuse.html:  Match.init({act, api, player});  Match.show(info, me, code, isHost);  Match.hide(); */
(function(){
'use strict';
const $ = s => document.querySelector(s), {sin, cos, PI, hypot, min, max, abs} = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
const turn = (a, b, k) => { const d = b - a; return a + Math.atan2(sin(d), cos(d)) * k; };
const tr = s => window.I18n ? I18n.t(s) : s, r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 1e4) / 1e4;
const store = (k, v) => { try{ if(v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); }catch(e){ return null; } };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let D = null, WK = [], hooks = {};                 // maps, guns and rules, from the server
const dataReady = fetch("/fuse-data.json").then(r => r.json()).then(d => { D = d; WK = Object.keys(d.guns); return d; });
const PH = ["freeze", "live", "planted", "end"], BS = ["carried", "dropped", "planted", "defused", "gone"];
const R0 = .34, HIGH = 1.8, LOW = 1.25, EYE = 1.62, EYE_LOW = 1.08, STEP = .55, GRAV = 15.5, JUMP = 5.45;

/* ---------- your settings, kept on this device ---------- */
const FOV = 62;   // the view, in degrees from top to bottom on a 16:9 screen. The same for everyone, on purpose: no setting changes it.
const CROSS = {k:"cross", col:"#ffffff", len:9, w:2, gap:5, dot:true, line:true, a:1, grow:true};
const DEF = {sens:1, touch:1, aimS:1, scopeS:1, auto:true, help:true, gfx:"auto", vol:.8, invert:false, keys:{}, lay:{}, cx:{}, tAim:"tap", tCrouch:"tap", stick:"float", left:true, see:1, gyro:"off", gyroS:2, gyroA:1.5, gyroX:false, gyroY:false, padX:1, padY:.8, padDead:.12, padHelp:true, padInv:false, padAim:"hold", padCr:"tap", rumble:true, pads:{}};
const {Phone, Hid, Pad} = FInput, PADS = {jump:0, crouch:1, reload:2, last:3, frag:4, smoke:5, aim:6, fire:7, score:8, menu:9, walk:10, three:11, buy:12, drop:13, use:14, dropb:15};
const KEYS = {fwd:["Move forward","KeyW"], back:["Move back","KeyS"], left:["Move left","KeyA"], right:["Move right","KeyD"], jump:["Jump","Space"], crouch:["Crouch","KeyC"], walk:["Walk quietly","ShiftLeft"],
  fire:["Fire","Mouse0"], aim:["Aim","Mouse2"], reload:["Reload","KeyR"], use:["Plant, defuse or pick up","KeyE"], one:["Main gun","Digit1"], two:["Pistol","Digit2"], three:["Knife","Digit3"], last:["Last weapon","KeyQ"],
  frag:["Throw grenade","KeyG"], smoke:["Throw smoke","KeyF"], drop:["Drop your gun","KeyX"], dropb:["Drop the bomb","KeyZ"], buy:["Buy menu","KeyB"], score:["Scoreboard","Tab"]};
const S = {...DEF, ...(store("fuse:set") || {})}; delete S.fov; S.keys = {...S.keys}; S.lay = {...S.lay}; S.cx = {...CROSS, ...S.cx}; S.pads = {...S.pads}; S.ping = Ping.on(); const padOf = a => S.pads[a] ?? PADS[a];
const save = () => store("fuse:set", S), keyOf = a => S.keys[a] || KEYS[a][1], ctrlKeys = () => Object.keys(KEYS).some(a => keyOf(a).startsWith("Control"));
if(S.fs === undefined && ctrlKeys()) S.fs = true;
const keyName = c => c.replace(/^Key|^Digit/, "").replace("Mouse0", "Left click").replace("Mouse2", "Right click").replace("Mouse1", "Middle click").replace("ShiftLeft", "Shift").replace("ControlLeft", "Ctrl").replace(/^Arrow/, "Arrow ");

/* ======================================================================
   SOUND: real recordings (sounds/fuse.pack, see art/fuse_sounds.py), placed left/right and near/far
   ====================================================================== */
const Snd = {
  ctx:null, out:null, noise:null, raw:null, buf:{}, turn:{},
  async load(){ if(this.raw) return; this.raw = {}; try{ const b = await (await fetch("/fuse.pack")).arrayBuffer(), n = new DataView(b).getUint32(0, true); this.data = new Uint8Array(b, 4+n); this.raw = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); }catch(e){ console.error(e); } },
  /* one recording, unpacked the first time it's needed (8-bit mu-law, 32 kHz) */
  clip(n){ if(this.buf[n]) return this.buf[n]; const r = this.raw && this.raw[n]; if(!r) return null; const b = this.ctx.createBuffer(1, r[1], 32000), d = b.getChannelData(0); for(let i = 0; i < r[1]; i++){ const u = ~this.data[r[0]+i] & 255, m = ((u & 15) << 3) + 132 << (u >> 4 & 7); d[i] = (u & 128 ? 132-m : m-132) / 32768; } return this.buf[n] = b; },
  /* plays a recording; when there are several takes (ak470, ak471...) they alternate, so bursts don't sound copied */
  rec(to, n, vol = 1, rate = 1, delay = 0, from = 0, len = 0){ if(!this.raw) return false; if(!this.raw[n]){ let k = 0; while(this.raw[n+k]) k++; if(!k) return false; n += this.turn[n] = ((this.turn[n] ?? -1) + 1 + (k > 2 ? Math.floor(Math.random()*(k-1)) : 0)) % k; } const b = this.clip(n); if(!b) return false; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(to); len ? s.start(c.currentTime+max(0, delay), from, len) : s.start(c.currentTime+max(0, delay)); return s; },
  wake(){ this.load(); if(!this.ctx){ const A = window.AudioContext || window.webkitAudioContext; if(!A) return; this.ctx = new A(); const c = this.ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; this.out = this.ctx.createGain(); this.out.connect(c); c.connect(this.ctx.destination); const n = this.ctx.createBuffer(1, this.ctx.sampleRate*2, this.ctx.sampleRate), d = n.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; this.noise = n; } if(this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); this.out.gain.value = window.Juice && Juice.muted() ? 0 : S.vol; },
  /* where a sound is, compared with you: louder when near, dull behind walls */
  place(p, reach){ const c = this.ctx, g = c.createGain(); if(!p){ g.connect(this.out); return {to:g, k:1}; } const dx = p[0]-cam.x, dz = p[2]-cam.z, d = hypot(dx, (p[1]||0)-cam.y, dz); if(d > reach) return null; const k = Math.pow(1 - d/reach, 2) / (1 + d*.05), pan = c.createStereoPanner ? c.createStereoPanner() : null; g.gain.value = k; let to = g;
    if(d > 3 && world && !world.clear(cam.x, cam.y, cam.z, p[0], (p[1]||0)+.5, p[2])){ const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900; f.connect(g); to = f; }
    if(pan){ pan.pan.value = d < .5 ? 0 : clamp((dx*cos(cam.yaw) + dz*sin(cam.yaw))/d, -1, 1)*.85; g.connect(pan); pan.connect(this.out); }else g.connect(this.out); return {to, k}; },
  hiss(to, t, len, vol, type, f0, f1, q = .7){ const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(max(30, f1), t+len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t+len); s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random()*1.2, len+.02); },
  tone(to, t, len, vol, f0, f1 = f0, type = "sine"){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(max(20, f1), t+len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t+len); o.connect(g); g.connect(to); o.start(t); o.stop(t+len+.02); },
  hush(){ for(const s of this.mine || []) if(s) try{ s.stop(); }catch(e){} this.mine = null; },
  play(name, p, a){ if(!this.ctx || this.ctx.state !== "running") return; const reach = {step:20, shot:130, gundrop:24, land:22, reload:18, boom:160, blast:300, clink:26, beep:60}[name] || 40, w = this.place(p, reach); if(!w) return; const t = this.ctx.currentTime, to = w.to, H = this.hiss.bind(this), T = this.tone.bind(this);
    if(name === "shot"){ if(a === "knife"){ H(to, t, .12, .22, "bandpass", 2600, 700, 1.4); return; } const far = p ? hypot(p[0]-cam.x, p[2]-cam.z) : 0, j = rnd(.975, 1.025), v = SHOT[a] || .8; if(far > 34) this.rec(to, a+"far", v*1.9, j); else{ this.rec(to, a, v*(p ? 1.15 : .8), j); if(far > 14) this.rec(to, a+"far", v*(far-14)/20, j); } }
    else if(name === "step") this.rec(to, "step", .34*(a||1), rnd(.92, 1.08));
    else if(name === "land") this.rec(to, "land", .5);
    else if(name === "hit"){ T(to, t, .06, .22, a ? 1750 : 980, a ? 2300 : 760, "triangle"); if(a) T(to, t+.05, .09, .2, 2500, 2100, "triangle"); }
    else if(name === "kill"){ T(to, t, .09, .22, 660, 660, "triangle"); T(to, t+.07, .16, .22, 990, 990, "triangle"); }
    else if(name === "hurt") this.rec(to, "land", .9, 1.35);
    else if(name === "fall") this.rec(to, "land", .9, .75);
    else if(name === "reload"){ const [w, d] = a, L = []; if(w === "nova"){ const n = FAnim.shells(d); for(let i = 0; i < n; i++) L.push(this.rec(to, "shell", .55, rnd(.95, 1.05), .17+i*.38)); L.push(this.rec(to, "pump", .55, 1, d-.50)); }
      else{ const T = FAnim.TIMES(w); if(w === "glock" || w === "deagle") L.push(this.rec(to, "reloadpistol", .6, 1, T.out*d-.15, .04, .30), this.rec(to, "reloadpistol", .8, 1, T.inn*d-.16, .64, .42), this.rec(to, "reloadpistol", .6, 1, T.bolt*d-.05, 1.24, .34)); else L.push(this.rec(to, "reloadlong", .75, 1, T.out*d-.24, .12, .36), this.rec(to, "reloadlong", .6, 1, T.inn*d-.06, .98, .17), w === "awp" ? this.rec(to, "bolt", .5, 1, (T.bolt-.06)*d+.08) : this.rec(to, "reloadlong", .6, 1, T.bolt*d-.03, 1.16, .40)); } if(!p) this.mine = L; }
    else if(name === "click") this.rec(to, "dry", .5);
    else if(name === "draw") this.rec(to, "draw", .4, rnd(.95, 1.05));
    else if(name === "bolt") this.rec(to, a === "nova" ? "pump" : "bolt", .5, 1, a === "nova" ? .3 : .45);
    else if(name === "buy") this.rec(to, "buy", .4);
    else if(name === "gundrop") this.rec(to, "gundrop", .55, rnd(.93, 1.07));
    else if(name === "throw") H(to, t, .16, .16, "bandpass", 700, 1900, 1);
    else if(name === "clink") this.rec(to, "bounce", .5, rnd(.9, 1.15));
    else if(name === "smoke") H(to, t, 1.6, .3, "bandpass", 3200, 900, .5);
    else if(name === "boom") this.rec(to, "boom", 1.5, rnd(.95, 1.05));
    else if(name === "blast") this.rec(to, "blast", 2.2);
    else if(name === "beep") T(to, t, .07, .34, 1950, 1950, "square");
    else if(name === "tick") T(to, t, .04, .12, 1300, 1300, "square");
    else if(name === "planted"){ T(to, t, .13, .25, 760, 760, "square"); T(to, t+.16, .2, .25, 1010, 1010, "square"); }
    else if(name === "go"){ T(to, t, .12, .2, 520, 520, "triangle"); T(to, t+.12, .24, .24, 780, 780, "triangle"); }
    else if(name === "win") [523, 659, 784, 1047].forEach((f, i) => T(to, t+i*.11, .32, .22, f, f, "triangle"));
    else if(name === "lose") [440, 370, 311].forEach((f, i) => T(to, t+i*.16, .36, .2, f, f, "triangle")); }
};

const SHOT = {ak47:1, m4a1:.95, mp5:.8, nova:1.15, awp:1.3, glock:.75, deagle:1.05};   // how loud each gun is

/* ======================================================================
   THE STATE OF THE MATCH ON THIS SCREEN
   ====================================================================== */
let R = null, world = null, info = null, me = null, code = null, host = false, gen = 0, G = null, mapOn = "", mapErr = "";
const cam = {x:0, y:2, z:0, yaw:0, pitch:0, roll:0, fov:1.08};
const P = {};                                      // you
const freshMe = () => Object.assign(P, {on:false, x:0, y:0, z:0, vx:0, vy:0, vz:0, yaw:0, pitch:0, kp:0, ky:0, bloom:0, ground:true, cr:0, eye:EYE, lift:0, cur:0, prev:1, cool:0, draw:0, rel:0, relDur:1, aim:0, fix:-1, walk:0, kick:0, cycle:1, flash:0, swx:0, swy:0, stab:0, toss:0, use:false, mags:{}, res:{}, prim:null, side:"glock", money:null, armor:0, gear:0, bought:0, fresh:true, hold:0, stepAt:0, hurt:0, shake:0, dry:false, dead:0, killer:0});
const slotGun = i => [P.prim, P.side, "knife"][i], weapon = () => slotGun(P.cur) || "knife";
const O = {n:0, seq:0, q:[]};                      // things you did that the server hasn't answered yet
const order = (...e) => { O.q.push([++O.n, ...e]); if(O.q.length > 40) O.q.shift(); };
const TL = {q:[], offs:[], rt:null, delay:.12, newest:-1, n:0, at:0};
const name = i => G.by[i] ? G.by[i].name : "?";

function takeStatic(st){
  const keep = G && G.base === st.gid.split("-")[0];
  const g = {gid:st.gid, base:st.gid.split("-")[0], map:st.map, need:st.need, half:st.half, men:[], by:{}, ev:keep ? G.ev : 0, evNow:keep ? G.evNow : 0, snap:null, bomb:null, smokes:keep ? G.smokes : new Map(), nades:[], last:keep ? G.last : null, me:null, phase:keep ? G.phase : "freeze", clock:keep ? G.clock : 0, score:keep ? G.score : [0,0], round:keep ? G.round : 0, att:keep ? G.att : 0, over:null, seenAt:{}, loot:keep ? G.loot : new Map()};
  for(const [id, pid, nm, team] of st.roster){ const old = keep && G.by[id], f = old || {id, x:0, y:0, z:0, yaw:0, pitch:0, hp:100, alive:true, cr:0, crouch:false, w:0, gun:"glock", money:0, armor:0, gear:0, walk:rnd(0, 6), speed:0, side:0, kick:0, dead:0, fall:0, rel:0, relDur:2, k:0, d:0, a:0, prog:0, fresh:true}; Object.assign(f, {pid, name:nm, team}); g.men.push(f); g.by[id] = f; }
  g.me = me ? g.men.find(f => f.pid === me.pid) || null : null; G = g; TL.q = []; TL.rt = keep ? TL.rt : null; if(!keep){ TL.offs = []; TL.newest = -1; TL.delay = .12; freshMe(); O.q = []; }
  if(mapOn !== st.map || R && R.lost) loadMap(st.map); else if(world) setMsg(""); else setMsg(D.maps[st.map].name, "Building the map…"); if(R && world) R.fx.clear(); drawBoard();
}
async function loadMap(id){
  mapOn = id; world = null; miniBase = null; setMsg(D.maps[id].name, "Building the map…");
  try{ if(!R || R.lost) R = F3D.create($("#fv"), {fast:lowGfx(), onLost:() => { mapErr = "The graphics stopped. Reload the page to come back."; }}); if(!R){ mapErr = "This browser can't show 3D (WebGL 2). Update it, or try Chrome."; return; } resize(); const w = await R.load(D.maps[id], k => { const b = $("#loadBar i"); if(b) b.style.width = Math.round(k*100) + "%"; }); if(mapOn === id){ world = w; paintMini(D.maps[id]); setMsg(""); } }
  catch(e){ console.error(e); mapErr = "The 3D view couldn't start on this device."; }
}
const lowGfx = () => S.gfx === "low" || S.gfx === "auto" && (isTouch || (navigator.hardwareConcurrency || 8) < 4);

/* ---------- pictures from the server ---------- */
function takePicture(r){
  if(r.static && (!G || G.gid !== r.static.gid)) takeStatic(r.static);
  const s = r.snap; if(!s || !G || s.gid !== G.gid || s.t <= TL.newest) return;
  const now = performance.now()/1000; TL.newest = s.t; TL.at = now; TL.n = r.n || TL.n; TL.offs.push(now - s.t); if(TL.offs.length > 60) TL.offs.shift();
  s.by = {}; for(const a of s.f) s.by[a[0]] = a; TL.q.push(s); if(TL.q.length > 60) TL.q.splice(0, TL.q.length-60);
  G.phase = PH[s.ph]; G.clock = s.c; G.clockAt = now; G.score = s.sc; G.att = s.att; G.last = s.l; G.over = s.ov || null; if(G.round !== s.rd){ G.round = s.rd; newRound(); }
  const a = G.me && s.by[G.me.id]; if(!a){ for(const e of s.e) if(e[0] > G.evNow) G.evNow = e[0]; return; }
  /* what the server says about you counts right away */
  while(O.q.length && O.q[0][0] <= a[20]) O.q.shift();
  if(s.w) takeLoot(s.w);
  const w = WK[a[8]], prim = WK[a[12]] || null, sideG = WK[a[21]] || null, m = a[25] || [], was = [P.prim, P.side]; P.prim = prim; P.side = sideG; if(prim){ P.mags[prim] = m[0]; P.res[prim] = m[1]; } if(sideG){ P.mags[sideG] = m[2]; P.res[sideG] = m[3]; }
  if(P.money != null && a[22] !== P.money && !P.fresh) cash(a[22]-P.money); if(a[26] > P.bought) Snd.play("buy"); P.money = a[22]; P.armor = a[23]; P.gear = a[24]; P.bought = a[26] || 0;
  if(P.fresh){ P.fresh = false; P.cur = prim ? 0 : 1; P.prev = prim ? 1 : 2; }
  else if(prim && prim !== was[0]) equip(0); else if(sideG && sideG !== was[1] && !prim) equip(1); else if(!slotGun(P.cur)) equip(prim ? 0 : sideG ? 1 : 2);
  P.frag = a[13]; P.smoke = a[14]; P.hp = a[6]; P.prog = a[18];
  if(w === weapon()){ if(a[11] > 0 && P.rel <= 0 && a[11] > .25){ P.rel = a[11]; P.relDur = D.guns[w].reload; } else if(!a[11] && P.rel > 0 && P.rel < P.relDur - .6) P.rel = 0; }
  const alive = !!(a[7] & 1); if(P.on && !alive){ P.dead = now; P.use = false; } P.on = alive;
  if(a[19] !== P.fix){ const again = P.fix >= 0 && P.fixRound === s.rd; P.fix = a[19]; P.x = a[1]; P.y = a[2]; P.z = a[3]; P.vx = P.vy = P.vz = 0; if(!again){ P.yaw = a[4]; P.pitch = 0; P.kp = P.ky = 0; } P.fixRound = s.rd; }
  for(const e of s.e) if(e[0] > G.evNow){ G.evNow = e[0]; soon(e); }
}
function newRound(){
  buyOpen = false; G.loot.clear(); Object.assign(P, {fresh:true, prev:1, rel:0, cool:0, draw:0, aim:0, bloom:0, mags:{}, res:{}, dead:0, killer:0, hurt:0}); G.smokes.clear(); if(R) R.fx.clear(); for(const f of G.men){ f.dead = 0; f.rag = null; } Spec.id = 0;
}
/* guns and kits lying on the floor */
function takeLoot(l){ const old = G.loot, now = performance.now(); G.loot = new Map(l.map(([id, k, x, y, z, r]) => { const o = old.get(id) || {id, k:WK[k] || "kit", at:now, r}; o.p = [x, y, z]; if(!old.has(id) && old.on) Snd.play("gundrop", o.p); return [id, o]; })); G.loot.on = true; }
function cash(n){ const d = document.createElement("i"); d.textContent = (n > 0 ? "+$" : "−$") + abs(n); d.className = n > 0 ? "up" : "dn"; el.cashes.append(d); setTimeout(() => d.remove(), 2400); }
/* things about you are shown at once */
function soon(e){
  const id = G.me.id;
  if(e[1] === "hit" && e[2] === id && e[3] !== id){ Snd.play("hit", null, e[5]); mark(e[5], e[6]); if(e[6]) Snd.play("kill"); }
  if(e[1] === "hit" && e[3] === id){ P.hurt = min(1, P.hurt + e[4]/45); P.shake = min(1, P.shake + e[4]/60); Snd.play("hurt"); buzz(35); if(e[2] && G.by[e[2]]) hurtFrom(G.by[e[2]]); }
  if(e[1] === "kill" && e[3] === id) P.killer = e[2];
}
/* everything else happens when its moment comes on this screen */
function happen(e){
  const k = e[1], F = R && world ? R.fx : null;
  if(k === "shot"){
    const f = G.by[e[2]], w = WK[e[3]], mine = G.me && e[2] === G.me.id; if(!f) return; f.kick = 1; f.shotAt = performance.now(); if(!F) return;
    const o = [e[4], e[5], e[6]], first = Spec.id === e[2]; if(!mine) Snd.play("shot", first ? null : o, w); if(first && w !== "knife"){ P.kick = 1; P.flash = .04; P.cycle = 0; }
    for(let i = 0; i < e[7].length; i += 4){ const q = [e[7][i], e[7][i+1], e[7][i+2]], d = [q[0]-o[0], q[1]-o[1], q[2]-o[2]], L = hypot(...d) || 1, u = d.map(v => v/L);
      if(e[7][i+3]) F.blood(q); else if(!mine && w !== "knife" && L < 88){ const h = {}; world.ray(o[0], o[1], o[2], u[0], u[1], u[2], L+.4, h); if(h.any) F.impact(q, h.n, h.mat); }
      if(!mine && w !== "knife"){ const m = first ? R.muzzle : R.muzzles[e[2]] || [o[0]+u[0]*.75+cos(f.yaw)*.1, o[1]-.1+u[1]*.75, o[2]+u[2]*.75+sin(f.yaw)*.1]; if(i % 12 === 0) F.tracer(m, q, first); if(i === 0 && !first) F.flash(m, u); const near = hypot(cam.x-q[0], cam.z-q[2]); if(near < 2 && i === 0) Snd.play("clink", q); } }
  }
  else if(k === "hit"){ const f = G.by[e[3]]; if(f) f.flinch = 1; }
  else if(k === "kill"){ const f = G.by[e[3]], by = G.by[e[2]]; if(f && by){ const o = e[4] === "bomb" || by === f ? [0, 0] : [f.x-by.x, f.z-by.z]; f.push = [o[0], {awp:2.5, nova:2.7, deagle:1.9, frag:3.2, knife:1.2}[e[4]] || 1.45, o[1]]; } feed(e); if(f) Snd.play("fall", at(e[3])); }
  else if(k === "take"){ const f = G.by[e[2]]; if(f && f !== G.me) Snd.play("draw", at(e[2])); }
  else if(k === "throw"){ Snd.play("throw", at(e[2])); const f = G.by[e[2]]; if(f && f.an) f.an.throwT = .24; }
  else if(k === "clink") Snd.play("clink", [e[2], e[3], e[4]]);
  else if(k === "boom"){ const p = [e[2], e[3], e[4]]; Snd.play("boom", p); if(F) F.boom(p); P.shake = max(P.shake, clamp(1.1 - hypot(cam.x-p[0], cam.z-p[2])/16, 0, 1)); }
  else if(k === "smoke") Snd.play("smoke", [e[2], e[3], e[4]]);
  else if(k === "reload"){ const f = G.by[e[2]]; if(f && f !== G.me){ f.rel = f.relDur = D.guns[f.gun].reload || 1; Snd.play("reload", at(e[2]), [f.gun, f.relDur]); } }
  else if(k === "round"){ const a = G.me && G.me.team === e[3]; if(G.me) big(a ? "Attack" : "Defend", a ? "Plant the bomb at A or B" : "Don't let them plant the bomb", 4200); else big("Round " + e[2], "", 2500); }
  else if(k === "go") Snd.play("go");
  else if(k === "planted"){ Snd.play("planted"); big("Bomb planted at " + e[3], G.me ? G.me.team === G.att ? "Guard it until it blows" : "Get there and defuse it" : "", 3200); buzz(80); }
  else if(k === "drop") note(name(e[2]) + " dropped the bomb", 0);
  else if(k === "pick"){ note(name(e[2]) + " has the bomb", 0); if(G.me && e[2] === G.me.id) big("You have the bomb", "Plant it at A or B", 2600); }
  else if(k === "defusing"){ if(G.me && G.me.team === G.att) Snd.play("tick"); note(name(e[2]) + " is defusing", 0); }
  else if(k === "defused") Snd.play("planted");
  else if(k === "blast"){ const p = [e[2], e[3], e[4]]; Snd.play("blast", p); if(F){ F.boom(p, 2.6); for(let i = 0; i < 6; i++) setTimeout(() => R && R.ready && F.boom([p[0]+rnd(-3, 3), p[1]+rnd(0, 2), p[2]+rnd(-3, 3)], 1.4), 60+i*70); } P.shake = 1; }
  else if(k === "end"){ const w = e[2], mine = G.me ? G.me.team === w : null, why = {wiped:"Everyone on the other team is out", defused:"The bomb was defused", exploded:"The bomb went off", time:"Time ran out"}[e[3]]; Snd.play(mine === false ? "lose" : "win"); if(G.over){ const v = G.over[1]; big(v === null ? "It's a draw" : (v ? "Orange" : "Blue") + " wins the match", why, 7000, v === null ? "" : v ? "org" : "blu"); } else big((w ? "Orange" : "Blue") + " wins the round", e[4] ? "Half-time: teams swap sides" : why, e[4] ? 6500 : 4600, w ? "org" : "blu"); }
}
const at = i => { const f = G.by[i]; return f && f !== G.me ? [f.x, f.y+1.2, f.z] : null; };

/* everyone else, a moment behind so they glide between two real pictures */
function playTimeline(dt){
  const q = TL.q; if(!q.length) return false; const now = performance.now()/1000, so = [...TL.offs].sort((a, b) => a-b), base = so[0], late = so[min(so.length-1, Math.floor(so.length*.94))]-base, want = clamp(.065+late, .08, .35);
  TL.delay += (want-TL.delay)*min(1, dt*(want > TL.delay ? 6 : .6)); const goal = now-base-TL.delay; if(TL.rt == null || abs(goal-TL.rt) > .6) TL.rt = goal; else TL.rt += dt + clamp((goal-TL.rt)*dt*3, -dt*.5, dt*.5);
  while(q.length > 1 && q[1].t <= TL.rt){ reach(q[0]); q.shift(); } if(q[0].t <= TL.rt || !G.snap) reach(q[0]);
  const A = q[0], B = q[1], k = B ? clamp((TL.rt-A.t)/(B.t-A.t), 0, 1) : 0;
  for(const a of A.f){ const f = G.by[a[0]], b = B && B.by[a[0]]; if(!f) continue; const ox = f.x, oz = f.z, oy = f.y;
    if(b && hypot(a[1]-b[1], a[3]-b[3]) < 3){ f.x = mix(a[1], b[1], k); f.y = mix(a[2], b[2], k); f.z = mix(a[3], b[3], k); f.yaw = turn(a[4], b[4], k); f.pitch = mix(a[5], b[5], k); }
    else{ f.x = a[1]; f.y = a[2]; f.z = a[3]; f.yaw = a[4]; f.pitch = a[5]; }
    if(f.fresh || hypot(f.x-ox, f.z-oz) > 2){ f.fresh = false; f.vx = f.vz = 0; continue; }
    const e = min(1, dt*10); f.vx = mix(f.vx||0, (f.x-ox)/dt, e); f.vz = mix(f.vz||0, (f.z-oz)/dt, e); f.speed = hypot(f.vx, f.vz); f.air = abs(f.y-oy)/dt > 1.6 && f.y > .06; }
  G.bomb = {s:BS[A.b[0]], by:A.b[1], p:[A.b[2], A.b[3], A.b[4]], site:A.b[5]}; G.nades = A.n.map(n => { const m = B && B.n.find(v => v[0] === n[0]); return {k:n[1] ? "smoke" : "frag", p:[2,3,4].map(i => m ? mix(n[i], m[i], k) : n[i])}; });
  return true;
}
function reach(s){
  if(s.done) return; s.done = true; G.snap = s;
  for(const a of s.f){ const f = G.by[a[0]]; if(!f) continue; f.hp = a[6]; const al = !!(a[7]&1); if(f.alive && !al) f.dead = .001; if(al) f.dead = 0; f.alive = al; f.crouch = !!(a[7]&2); f.gun = WK[a[8]]; f.mag = a[9]; f.res = a[10]; f.k = a[15]; f.d = a[16]; f.a = a[17]; f.prog = a[18]; f.prim = WK[a[12]]; f.side2 = WK[a[21]]; f.money = a[22]; f.armor = a[23]; f.gear = a[24]; }
  const on = new Set(); for(const m of s.sm){ on.add(m[0]); let k = G.smokes.get(m[0]); if(!k) G.smokes.set(m[0], k = {id:m[0], x:m[1], y:m[2], z:m[3], r:D.rules.smokeR, age:max(0, 15-m[4])}); k.left = m[4]; } for(const k of G.smokes.keys()) if(!on.has(k)) G.smokes.delete(k);
  for(const e of s.e) if(e[0] > G.ev){ G.ev = e[0]; happen(e); }
}

/* ======================================================================
   YOU: walking, jumping, aiming and shooting
   ====================================================================== */
const Q = {};   // presses waiting to be handled
let look = [0, 0];
function moveMe(dt, c){
  const W = D.guns[weapon()], wantLow = c.crouch; let hi = HIGH - (HIGH-LOW)*P.cr;
  const cr = clamp(P.cr + (wantLow ? dt*7 : -dt*6), 0, 1); if(cr < P.cr){ const h = HIGH - (HIGH-LOW)*cr; if(!world.touching(P.x, P.y+.05, P.z, R0-.02, h).length) P.cr = cr; }else P.cr = cr; hi = HIGH - (HIGH-LOW)*P.cr;
  let mx = c.mx, my = c.my; const m = hypot(mx, my); if(m > 1){ mx /= m; my /= m; } if(P.busy || G.phase === "freeze") mx = my = 0;
  const top = D.rules.run * W.speed * (P.cr > .5 ? .46 : c.walk ? .5 : 1) * mix(1, .6, P.aim), s = sin(P.yaw), k = cos(P.yaw);
  const tx = (k*mx + s*my)*top, tz = (s*mx - k*my)*top, a = min(1, dt*(P.ground ? 12 : 2.2)); P.vx += (tx-P.vx)*a; P.vz += (tz-P.vz)*a;
  if(P.ground && Q.jump && !P.busy && G.phase !== "freeze"){ P.vy = JUMP; P.ground = false; } Q.jump = false;
  let n = max(1, Math.ceil(dt/.012)); const h = dt/n;
  while(n--){
    for(const ax of ["x", "z"]){
      const v = ax === "x" ? P.vx : P.vz; if(!v) continue; const o = P[ax], i = ax === "x" ? 0 : 2; P[ax] += v*h; const hit = world.touching(P.x, P.y+.01, P.z, R0, hi-.02);
      if(hit.length){ const up = max(...hit.map(q => q.b[1])); if(P.vy <= .1 && up-P.y <= STEP && !world.touching(P.x, up+.01, P.z, R0, hi-.02).length && (P.ground || P.vy < 0)){ P.lift += up-P.y; P.y = up; P.vy = 0; P.ground = true; }
        else{ const q = hit.find(b => b.b[1]-P.y > STEP || !P.ground) || hit[0]; P[ax] = v > 0 ? min(...hit.map(b => b.a[i])) - R0 - .001 : max(...hit.map(b => b.b[i])) + R0 + .001; if((P[ax]-o)*v < 0 && abs(P[ax]-o) > .2) P[ax] = o; if(ax === "x") P.vx = 0; else P.vz = 0; } }
    }
    P.vy -= GRAV*h; const y0 = P.y; P.y += P.vy*h; const hit = P.y < 0 ? null : world.touching(P.x, P.y, P.z, R0-.015, hi);
    if(P.y <= 0){ land(); P.y = 0; P.vy = 0; P.ground = true; }
    else if(hit.length){ if(P.vy <= 0){ const up = max(...hit.filter(q => q.b[1] <= y0+.25).map(q => q.b[1]), -1); if(up >= 0){ land(); P.y = up; P.vy = 0; P.ground = true; } else P.y = y0; } else{ P.y = y0; P.vy = 0; } }
    else if(P.ground){ const f = world.ray(P.x, P.y+.05, P.z, 0, -1, 0, STEP+.1); let near = false; if(P.vy <= 0){ const under = world.touching(P.x, P.y-STEP, P.z, R0-.015, STEP); const up = under.length ? max(...under.map(q => q.b[1])) : P.y-STEP <= 0 ? 0 : -1; if(up >= 0 && y0-up <= STEP+.01){ P.lift += up-y0; P.y = up; P.vy = 0; near = true; } } P.ground = near; }
  }
  function land(){ if(!P.ground && P.vy < -4) Snd.play("land"); }
  P.lift *= Math.exp(-dt*14); P.eye = mix(EYE, EYE_LOW, P.cr); const sp = hypot(P.vx, P.vz); P.speed = sp; if(P.ground && sp > .4){ P.walk += dt*sp*PI/FAnim.stepLen(sp); if(P.walk - P.stepAt > PI){ P.stepAt = P.walk; if(sp > 3.1) Snd.play("step", null, .55); } }
}
const pending = w => O.q.reduce((n, e) => n + (e[1] === "shot" && e[2] === w ? 1 : 0), 0);
const magNow = (w = weapon()) => w === "knife" ? 1 : max(0, (P.mags[w] ?? D.guns[w].mag) - pending(w));
const aimDir = (yaw, pitch) => { const c = cos(pitch); return [sin(yaw)*c, sin(pitch), -cos(yaw)*c]; };
const eyeOf = () => [P.x, P.y + P.eye, P.z];
function equip(i){ Snd.hush(); P.prev = P.cur; P.cur = i; P.rel = 0; P.draw = P.drawDur = D.rules.swap; P.aim = 0; P.bloom = 0; Snd.play("draw"); aimOn = false; }
function pick(i){ if(i === P.cur || P.busy || !slotGun(i)) return; equip(i); }
function nextGun(d){ for(let k = 1; k < 3; k++){ const i = (P.cur + d*k + 6) % 3; if(slotGun(i)) return pick(i); } }
/* let go of what you're holding (the bomb, if it's just the knife) */
function dropHeld(){ if(P.busy) return; const w = weapon(); if(w === "knife"){ order("dropb", 0); return; } order("drop", w); send(true); }
function reload(){ const w = weapon(); if(w === "knife" || P.rel > 0 || P.draw > 0 || magNow(w) >= D.guns[w].mag || !(P.res[w] ?? 1) || G.phase === "freeze") return; order("reload", 0); P.rel = P.relDur = D.guns[w].reload; aimOn = false; Snd.play("reload", null, [w, P.relDur]); }
function toss(kind){ if((kind === "frag" ? P.frag : P.smoke) <= 0 || P.toss > 0 || P.busy || G.phase === "freeze") return; if(kind === "frag") P.frag--; else P.smoke--; P.toss = 1; P.tossK = kind; P.tossed = false; aimOn = false; }
/* it leaves your hand when the arm comes over, toward wherever you're looking by then */
function letGo(){ P.tossed = true; order("throw", P.tossK, eyeOf().map(r2), aimDir(P.yaw, P.pitch).map(r4)); Snd.play("throw"); send(true); }
let fireWas = false, aimOn = false;
function gunplay(dt, c){
  const w = weapon(), W = D.guns[w]; P.cool = max(-.1, P.cool-dt); P.draw = max(0, P.draw-dt); if(P.rel > 0) P.rel = max(0, P.rel-dt); if(P.toss > 0){ P.toss = max(0, P.toss-dt/.62); if(!P.tossed && P.toss < .5) letGo(); } P.stab = max(0, P.stab-dt*3); P.cycle = min(1, P.cycle + dt*(w === "awp" ? .85 : 1.7)); P.flash -= dt; P.kick *= Math.exp(-dt*(w === "awp" || w === "nova" ? 7 : 15)); P.bloom = max(0, P.bloom - dt*(W.auto ? 5.5 : 3.4));
  const want = c.aim && P.rel <= 0 && w !== "knife" && !P.busy && P.toss < .2 && P.draw <= 0 && !(w === "awp" && P.cycle < .75 && P.cool > 0) ? 1 : 0; P.aim += clamp(want-P.aim, -dt*7, dt*(w === "awp" ? 4.5 : 6.5));
  const back = Math.exp(-dt*6.5); P.kp *= back; P.ky *= back;
  const fresh = c.fire && !fireWas; fireWas = c.fire; if(!c.fire) P.dry = false; if(!c.fire || G.phase === "freeze" || P.busy || P.draw > 0 || P.cool > 0 || P.toss > .22) return; if(!W.auto && !fresh && !c.auto) return;
  if(P.rel > 0) return; if(w !== "knife" && magNow(w) <= 0){ if(!P.dry){ P.dry = true; Snd.play("click"); reload(); if(!(P.res[w] ?? 1)) pick(P.cur === 0 && P.side ? 1 : 2); } return; }
  const o = eyeOf(), move = clamp(P.speed/D.rules.run, 0, 1), base = P.aim > .85 ? (W.aimed ?? W.spread*(W.pellets ? .85 : .3)) : W.spread, sp = (base + W.move*move*move*(P.aim > .85 ? .6 : 1) + (P.ground ? 0 : .07) + (W.auto ? .0016*P.bloom : .002*P.bloom))*(P.cr > .5 ? .75 : 1), dirs = [];
  for(let i = 0; i < (W.pellets || 1); i++){ const a = rnd(0, 2*PI), r = sp*Math.sqrt(Math.random()); dirs.push(aimDir(P.yaw+P.ky+cos(a)*r, P.pitch+P.kp+sin(a)*r).map(r4)); }
  P.cool = max(P.cool, -dt) + 1/W.rate; order("shot", w, o.map(r2), dirs); Snd.play("shot", null, w); buzz(w === "knife" ? 8 : 12); if(usePad && S.rumble) Pad.buzz(w === "knife" ? .15 : {awp:1, nova:1, deagle:.8, ak47:.45}[w] || .3, .4, w === "awp" || w === "nova" ? 160 : 60);
  if(w === "knife") P.stab = 1; else{ P.kick = 1; P.flash = .04; P.cycle = 0; P.bloom = min(12, P.bloom+1); const n = P.bloom, up = W.kick*(.0085 + min(n, 7)*.0011)*(P.aim > .85 ? .75 : 1)*(P.cr > .5 ? .8 : 1); P.kp += up; P.ky += W.kick*.0042*(n > 5 ? sin(n*.9+P.shots*.31)*2 : rnd(-1, 1)); P.pitch += up*.28; P.shots = (P.shots||0)+1; if(w === "awp" || w === "nova") Snd.play("bolt", null, w);
    if(R && world) for(let i = 0; i < dirs.length; i++){ const d = dirs[i], h = {}, t = world.ray(...o, ...d, 90, h), e = [o[0]+d[0]*t, o[1]+d[1]*t, o[2]+d[2]*t], man = t < 90 && inLine(o, d, t); if(!man && h.any) R.fx.impact(e, h.n, h.mat); if(i % 3 === 0 && w !== "awp") R.fx.tracer(R.muzzle, man ? [o[0]+d[0]*man, o[1]+d[1]*man, o[2]+d[2]*man] : e, true); } if(R) R.fx.light([...R.muzzle], [9,6,3], 7, .05); }
  send(true);
}
/* is an enemy on this line? (distance or 0). Used for aim help and to skip a wall mark behind them */
function inLine(o, d, far, wide = 0){ let best = 0; const a = d[0]*d[0]+d[2]*d[2]; for(const f of G.men){ if(!f.alive || !G.me || f.team === G.me.team) continue; const rx = o[0]-f.x, rz = o[2]-f.z, b = rx*d[0]+rz*d[2], r = .34+wide, q = b*b-a*(rx*rx+rz*rz-r*r); if(q < 0) continue; const t = (-b-Math.sqrt(q))/a, y = o[1]+d[1]*t-f.y; if(t > 0 && t < far && y > -.05-wide && y < (f.crouch ? LOW : HIGH)+wide && (!best || t < best)) best = t; } return best; }
/* phones get a hand: the view slows on an enemy and follows them a little, and the gun can fire by itself */
const Help = {on:0, held:0};
function aimHelp(dt, c){
  Help.on = 0; c.auto = false; const thumbs = usePad ? S.padHelp : isTouch && !useMouse && S.help; if(!usePad && (!isTouch || useMouse) || !G.me || weapon() === "knife") return; const o = eyeOf(); let best = null, bd = .11 + P.aim*.02;
  if(thumbs) for(const f of G.men){ if(!f.alive || f.team === G.me.team) continue; const dx = f.x-o[0], dz = f.z-o[2], L = hypot(dx, dz); if(L > 50 || L < .5) continue; const h = f.crouch ? LOW : HIGH, ty = f.y+h*.72-o[1], dy = Math.atan2(sin(Math.atan2(dx, -dz)-P.yaw), cos(Math.atan2(dx, -dz)-P.yaw)), dp = Math.atan2(ty, L)-P.pitch, off = hypot(dy, dp*.8); if(off < bd + .3/L && world.clear(o[0], o[1], o[2], f.x, f.y+h*.8, f.z) && !inSmoke(o, [f.x, f.y+1, f.z])){ bd = off; best = {dy, dp, L}; } }
  if(best){ Help.on = 1; const busy = touch.look || touch.move || c.fire || usePad && hypot(Pad.lx, Pad.ly, Pad.rx, Pad.ry) > .1 ? 1 : 0, k = min(1, dt*(c.fire || P.aim > .5 ? 5.5 : 3.2))*busy; P.yaw += best.dy*k; P.pitch += best.dp*k*.7; }
  if(S.auto && !usePad && G.phase !== "freeze" && P.rel <= 0){ const d = aimDir(P.yaw+P.ky, P.pitch+P.kp), t = inLine(o, d, world.ray(...o, ...d, 60), .04); const far = {nova:15, mp5:35, glock:32, deagle:40}[weapon()] || 60; const ok = t && t < far && !(weapon() === "awp" && P.aim < .9) && !inSmoke(o, [o[0]+d[0]*t, o[1]+d[1]*t, o[2]+d[2]*t]); Help.held = ok ? Help.held+dt : 0; if(Help.held > .09){ c.fire = true; c.auto = true; } }
}
const inSmoke = (a, b) => { for(const s of G.smokes.values()){ if(s.age < .4) continue; const d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], L = d[0]*d[0]+d[1]*d[1]+d[2]*d[2] || 1, t = clamp(((s.x-a[0])*d[0]+(s.y+1.2-a[1])*d[1]+(s.z-a[2])*d[2])/L, 0, 1); if(hypot(a[0]+d[0]*t-s.x, a[1]+d[1]*t-s.y-1.2, a[2]+d[2]*t-s.z) < s.r*.85) return true; } return false; };
/* can you plant or defuse where you stand? */
function useful(){
  if(!G.me || !P.on || !G.bomb) return ""; const b = G.bomb;
  if(G.me.team === G.att && b.s === "carried" && b.by === G.me.id && G.phase === "live"){ for(const r of Object.values(D.maps[G.map].sites)) if(P.x > r[0] && P.x < r[2] && P.z > r[1] && P.z < r[3] && P.y < 1.2) return "Plant"; }
  if(G.me.team !== G.att && b.s === "planted" && G.phase === "planted" && hypot(P.x-b.p[0], P.z-b.p[2]) < 1.8 && abs(P.y-b.p[1]) < 1.4) return "Defuse"; return "";
}

/* the gun or kit at your feet, if it's worth swapping for */
function atFeet(){ if(!G.me || !P.on || P.busy) return null; let best = null, bd = 2.2; for(const o of G.loot.values()){ if(o.k === "kit" ? P.gear & 2 || G.me.team === G.att : o.k === P.prim || o.k === P.side) continue; const dx = o.p[0]-P.x, dz = o.p[2]-P.z, d = hypot(dx, dz); if(abs(o.p[1]-P.y) > 1.6) continue; const off = d < .8 ? 0 : abs(Math.atan2(sin(Math.atan2(dx, -dz)-P.yaw), cos(Math.atan2(dx, -dz)-P.yaw))); if(off < 1 && d+off*.6 < bd){ bd = d+off*.6; best = o; } } return best; }
const lootName = o => o.k === "kit" ? tr("Defuse kit") : D.guns[o.k].name;
function grab(){ if(useful()) return; const o = atFeet(); if(o){ order("take", o.id); send(true); } }
/* is the shop open to you right now? */
function canBuy(){ if(!G || !G.me || !P.on) return false; if(G.phase === "freeze") return true; if(G.phase !== "live" || D.rules.live-G.clock > D.rules.buyLive) return false; return D.maps[G.map].spawn[G.me.team === G.att ? "att" : "def"].some(q => hypot(P.x-q[0], P.z-q[1]) < D.rules.buyNear); }

/* ======================================================================
   CONTROLS: mouse and keys, or fingers
   ====================================================================== */
const held = {}, touch = {move:null, look:null, fire:null, use:null, aimb:null, crb:null};
let isTouch = matchMedia("(pointer:coarse)").matches, useMouse = !isTouch, usePad = false, padWalk = false, side = false, vw = 1, vh = 1, EDIT = null, locked = false, menuOpen = false, buyOpen = false, crouchOn = false, boardOn = false;
const on = () => document.body.classList.contains("playing"), root = $("#play"), cv = $("#fv");
const spot = e => side ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY], buzz = ms => { if(isTouch && window.Juice && Juice.hapticsEnabled()) try{ navigator.vibrate(ms); }catch(e){} };
const actOf = c => Object.keys(KEYS).find(a => keyOf(a) === c);
let binding = null;
function press(c){
  if(binding && !binding.startsWith("pad:")){ if(c !== "Escape"){ for(const a in KEYS) if(keyOf(a) === c && a !== binding) S.keys[a] = keyOf(binding); S.keys[binding] = c; if(c.startsWith("Control")) S.fs = true; save(); } binding = null; drawMenu(); return true; }
  if(buyOpen && !menuOpen){ const i = SHOPKEYS.indexOf(c); if(i >= 0){ const it = shopList()[i]; if(it) shopTap(it); return true; } if(c === "Escape"){ openBuy(false); return true; } }   // the number keys only buy while the shop is open
  const a = actOf(c); if(!a) return false; held[a] = true; if(!G || menuOpen) return true; if(usePad) padMode(false); return doAct(a);
}
/* one of the actions in KEYS, whichever way it was asked for */
function doAct(a){
  if(a === "score") boardOn = true;
  if(a === "buy") openBuy(!buyOpen);
  if(!P.on){ if(a === "fire" || a === "jump") Spec.next(); return true; }
  if(a === "jump") Q.jump = true; if(a === "reload") reload(); if(a === "one") pick(0); if(a === "two") pick(1); if(a === "three") pick(2); if(a === "last") pick(P.prev); if(a === "frag") toss("frag"); if(a === "smoke") toss("smoke"); if(a === "drop") dropHeld(); if(a === "dropb") order("dropb", 0); if(a === "use") grab(); return true;
}
const free = c => { const a = actOf(c); if(a){ held[a] = false; if(a === "score") boardOn = false; } };
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
addEventListener("keydown", e => { if(!on() || typing(e)) return; if(e.code === "Escape" && !binding){ if(buyOpen) openBuy(false); else if(!locked) menu(!menuOpen); else document.exitPointerLock(); return; } if(e.code.startsWith("Control") && !menuOpen) guard(true); if(locked && e.ctrlKey) e.preventDefault(); if(e.repeat && !binding){ if(actOf(e.code) || ["Space", "Tab"].includes(e.code)) e.preventDefault(); return; } if(press(e.code) || ["Space", "Tab"].includes(e.code)) e.preventDefault(); });
addEventListener("keyup", e => { free(e.code); if(e.code.startsWith("Control")) guard(false); }); addEventListener("blur", () => { guard(false); for(const k in held) held[k] = false; boardOn = false; });
cv.addEventListener("mousedown", e => { if(!on() || EDIT) return; if(usePad) padMode(false); if(e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return; useMouse = true; Snd.wake(); if(buyOpen) openBuy(false); if(!locked && !menuOpen){ lock(); if(!fallback) return; } press("Mouse" + e.button); e.preventDefault(); });
addEventListener("mouseup", e => free("Mouse" + e.button)); root.addEventListener("contextmenu", e => e.preventDefault());
cv.addEventListener("wheel", e => { e.preventDefault(); if(G && P.on) nextGun(e.deltaY > 0 ? 1 : -1); }, {passive:false});
/* Ctrl+W closes a tab, and a page can only refuse that in full screen (Chrome, Edge). Anywhere else, ask before leaving while Ctrl is down. */
const askLeave = e => { e.preventDefault(); e.returnValue = ""; setTimeout(() => { guard(false); for(const k in held) held[k] = false; }, 0); };
const guard = v => (v ? addEventListener : removeEventListener)("beforeunload", askLeave);
const GRAB = ["Escape", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map(c => c.length > 1 ? c : "Key" + c).concat([..."0123456789"].map(c => "Digit" + c));
function goFull(){ if(!S.fs || isTouch || document.fullscreenElement || !document.documentElement.requestFullscreen) return; document.documentElement.requestFullscreen({navigationUI:"hide"}).then(() => navigator.keyboard && navigator.keyboard.lock && navigator.keyboard.lock(GRAB)).catch(() => {}); }
document.addEventListener("fullscreenchange", () => { if(!document.fullscreenElement){ if(navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } else if(on() && G && S.fs && !isTouch && !usePad && !buyOpen && !locked){ menu(false); lock(); } });
let fallback = false, wasLocked = 0;
function lock(){ if(isTouch && !useMouse || !cv.requestPointerLock) return; try{ let p; try{ p = cv.requestPointerLock({unadjustedMovement:true}); }catch(e){ p = cv.requestPointerLock(); } if(p && p.catch) p.catch(er => { if(er.name === "NotSupportedError"){ const q = cv.requestPointerLock(); if(q && q.catch) q.catch(() => {}); } }); }catch(e){} goFull(); }
document.addEventListener("pointerlockchange", () => { locked = document.pointerLockElement === cv; if(locked) menu(false); else if(on() && G && !EDIT && useMouse && !usePad && !buyOpen) menu(true); });
document.addEventListener("mousemove", e => { if(!locked || abs(e.movementX) > 600) return; look[0] += e.movementX*.0021*S.sens; look[1] -= e.movementY*.0021*S.sens*(S.invert ? -1 : 1); });

const goTouch = () => { if(usePad) padMode(false); if(!isTouch){ isTouch = true; resize(); } useMouse = false; root.classList.add("touch"); Snd.wake(); };
const mk = t => { const [x, y] = spot(t); return {id:t.identifier, ox:x, oy:y, x, y}; };
const drag = (s, t) => { const [x, y] = spot(t), k = .0046*S.touch*(Help.on ? .55 : 1)*mix(1, .62, P.aim)*(weapon() === "awp" ? mix(1, .5*S.scopeS, P.aim) : mix(1, S.aimS, P.aim)); look[0] += (x-s.x)*k; look[1] -= (y-s.y)*k*(S.invert ? -1 : 1); s.x = x; s.y = y; };
cv.addEventListener("touchstart", e => { e.preventDefault(); goTouch(); if(EDIT) return; full(); for(const t of e.changedTouches){ if(!P.on && G){ Spec.next(); continue; } if(spot(t)[0] < vw*.42 && !touch.move){ touch.move = mk(t); if(S.stick === "fixed"){ const p = placeOf("stickb"); touch.move.ox = p.x; touch.move.oy = p.y; } } else if(!touch.look) touch.look = mk(t); } }, {passive:false});
cv.addEventListener("touchmove", e => { e.preventDefault(); for(const t of e.changedTouches){ const m = touch.move; if(m && m.id === t.identifier){ [m.x, m.y] = spot(t); const dx = m.x-m.ox, dy = m.y-m.oy, d = hypot(dx, dy); if(d > 74 && S.stick !== "fixed"){ m.ox = m.x-dx/d*74; m.oy = m.y-dy/d*74; } } else if(touch.look && touch.look.id === t.identifier) drag(touch.look, t); } }, {passive:false});
const lift = e => { for(const t of e.changedTouches) for(const k of ["move", "look"]) if(touch[k] && touch[k].id === t.identifier) touch[k] = null; if(S.gyro !== "off" && !Phone.on && !Phone.refused) Phone.start(); }; cv.addEventListener("touchend", lift); cv.addEventListener("touchcancel", lift);
/* a button you can hold, and keep turning with the same thumb */
function holdBtn(el, key, down, up){ const end = e => { for(const t of e.changedTouches) if(touch[key] && touch[key].id === t.identifier){ touch[key] = null; el.classList.remove("on"); if(up) up(); } }; el.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); goTouch(); if(EDIT) return; touch[key] = mk(e.changedTouches[0]); el.classList.add("on"); if(down) down(); }, {passive:false}); el.addEventListener("touchmove", e => { e.preventDefault(); for(const t of e.changedTouches) if(touch[key] && touch[key].id === t.identifier && key !== "use") drag(touch[key], t); }, {passive:false}); el.addEventListener("touchend", end); el.addEventListener("touchcancel", end); }
function tapBtn(el, fn){ el.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); goTouch(); if(!EDIT) fn(); }, {passive:false}); el.addEventListener("click", e => { e.preventDefault(); if(!EDIT) fn(); }); }
function controls(){
  const c = {mx:0, my:0, fire:false, aim:false, crouch:false, walk:false, use:false}; if(menuOpen && !isTouch) return c; if(buyOpen && !isTouch) held.fire = held.aim = false;
  c.mx = (held.right ? 1 : 0) - (held.left ? 1 : 0); c.my = (held.fwd ? 1 : 0) - (held.back ? 1 : 0); c.fire = !!held.fire && (locked || fallback) || !!touch.fire; c.aim = !!held.aim || aimOn; c.crouch = !!held.crouch || crouchOn; c.walk = !!held.walk; c.use = !!held.use || !!touch.use;
  if(usePad && !menuOpen && !buyOpen){ const N = a => Pad.now[padOf(a)], l = hypot(Pad.lx, Pad.ly); const slow = l > 0 && l < .55, q = slow ? 1/.55 : 1; c.mx += Pad.lx*q; c.my -= Pad.ly*q; if(slow || padWalk) c.walk = true; c.fire = c.fire || N("fire"); if(S.padAim === "hold" && N("aim")) c.aim = true; if(S.padCr === "hold" && N("crouch")) c.crouch = true; if(N("use") || N("reload") && (useful() || P.busy)) c.use = true; }
  const m = touch.move; if(m){ const dx = (m.x-m.ox)/52, dy = (m.y-m.oy)/52, d = hypot(dx, dy); if(d > .16){ const k = min(1, d)/d; c.mx += dx*k; c.my -= dy*k; if(d < .62) c.walk = true; } } return c;
}

/* ---------- the controller ---------- */
function padMode(v){ if(usePad === v) return; usePad = v; if(v){ for(const k in held) held[k] = false; Hid.again(); } else padWalk = false; resize(); buyKey = ""; }
function padFrame(dt){
  const hit = Pad.poll(S.padDead); if(binding && binding.startsWith("pad:")){ for(let i = 0; i < 16; i++) if(Pad.down(i)){ const a = binding.slice(4), old = padOf(a); for(const b in PADS) if(b !== a && padOf(b) === i) S.pads[b] = old; S.pads[a] = i; binding = null; save(); drawMenu(); break; } return; }
  if(hit && !usePad) padMode(true); if(!usePad) return; const D1 = a => Pad.down(padOf(a));
  if(menuOpen || buyOpen){ padMenu(dt); return; } if(!on() || !G) return;
  if(D1("menu")){ menu(true); return; } boardOn = !!Pad.now[padOf("score")]; if(D1("buy")) openBuy(true);
  if(!P.on){ if(D1("fire") || D1("jump")) Spec.next(); return; }
  for(const a of ["last", "frag", "smoke", "three", "drop", "dropb"]) if(D1(a)) doAct(a); if(D1("jump")){ Q.jump = true; crouchOn = false; } if(D1("crouch") && S.padCr === "tap") crouchOn = !crouchOn; if(D1("aim") && S.padAim === "tap") aimOn = !aimOn; if(D1("walk")) padWalk = !padWalk; if(D1("use")) grab(); if(D1("reload")){ if(useful()) ; else if(atFeet()) grab(); else reload(); }
}
/* moving around menus and the shop with the stick or D-pad: always to the nearest thing in that direction */
let padAt = 0;
function padMenu(dt){
  const box = menuOpen ? el.menu : el.buy, all = [...box.querySelectorAll("button,input,select")].filter(e => e.offsetParent), now = performance.now(); if(Pad.down(1) || Pad.down(padOf("menu")) || buyOpen && Pad.down(padOf("buy")) && !Pad.now[13] && !Pad.now[14] && !Pad.now[15] && padOf("buy") !== 12){ if(menuOpen) menu(false); else openBuy(false); return; }
  if(menuOpen && (Pad.down(4) || Pad.down(5))){ const i = TABS.findIndex(t => t[0] === tab); tab = TABS[(i+(Pad.down(5) ? 1 : -1)+TABS.length) % TABS.length][0]; drawMenu(); const t = el.menu.querySelector(".tabs .on"); if(t) t.focus(); return; }
  if(!all.length) return; let cur = document.activeElement; if(!all.includes(cur)){ cur = all.find(e => e.matches(".qb,.go")) || all[0]; cur.focus(); } cur.classList.add("pf"); for(const e of box.querySelectorAll(".pf")) if(e !== cur) e.classList.remove("pf");
  if(Pad.down(0)){ if(cur.type === "checkbox" || cur.tagName === "BUTTON") cur.click(); else if(cur.tagName === "SELECT"){ cur.selectedIndex = (cur.selectedIndex+1) % cur.options.length; cur.dispatchEvent(new Event("input", {bubbles:true})); } return; }
  const x = (Pad.now[15] ? 1 : 0)-(Pad.now[14] ? 1 : 0) || (abs(Pad.lx) > .6 ? Math.sign(Pad.lx) : 0), y = (Pad.now[13] ? 1 : 0)-(Pad.now[12] ? 1 : 0) || (abs(Pad.ly) > .6 ? Math.sign(Pad.ly) : 0); if(!x && !y){ padAt = 0; return; } if(now < padAt) return; padAt = now + (padAt ? 130 : 330);
  if(x && cur.type === "range"){ cur.value = +cur.value + x*(+cur.step || 1); cur.dispatchEvent(new Event("input", {bubbles:true})); padAt = now+70; return; }
  const c = e => { const b = e.getBoundingClientRect(); return side ? [b.top+b.height/2, -(b.left+b.width/2)] : [b.left+b.width/2, b.top+b.height/2]; }, a = c(cur); let best = null, bd = 1e9; for(const e of all){ if(e === cur) continue; const q = c(e), dx = q[0]-a[0], dy = q[1]-a[1], f = y ? dy*y : dx*x, o = y ? abs(dx) : abs(dy); if(f < 6) continue; const d = f+o*2.2; if(d < bd){ bd = d; best = e; } } if(best){ best.focus(); best.scrollIntoView({block:"nearest"}); }
}
function gyroOn(){ if(S.gyro === "off"){ Phone.stop(); return; } if(!Phone.mustAsk() || Phone.asked || !Phone.apple) Phone.start(); Hid.again(); }

/* full screen and sideways, as in Circle Royale */
const probe = document.createElement("div"); probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)"; document.body.append(probe);
let scaleK = 1, slow = 0;
function resize(){
  const W = innerWidth, H = innerHeight, t = isTouch && H > W && (on() || !!EDIT); if(t !== side){ side = t; for(const k in touch) touch[k] = null; } vw = side ? H : W; vh = side ? W : H;
  root.classList.toggle("side", side); root.classList.toggle("short", vh <= 460); root.classList.toggle("touch", isTouch && !useMouse && !usePad); Phone.side = side; root.style.setProperty("--see", S.see); root.style.width = side ? vw + "px" : ""; root.style.height = side ? vh + "px" : "";
  const c = getComputedStyle(probe), [a, b, d, e] = ["Top", "Right", "Bottom", "Left"].map(k => parseFloat(c["padding"+k]) || 0), q = side ? {l:a, t:b, r:d, b:e} : {l:e, t:a, r:b, b:d}; for(const k in q) root.style.setProperty("--i"+k, q[k] + "px");
  if(R) R.resize(vw*dprNow(), vh*dprNow()); placeAll();
}
const dprNow = () => min(devicePixelRatio || 1, S.gfx === "low" ? 1 : lowGfx() ? 1.6 : 2)*scaleK;
addEventListener("resize", resize);
async function full(){ if(!isTouch) return; if(window.AndroidApp){ AndroidApp.play(true); return; } try{ if(!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); }catch(e){} try{ const p = screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape-primary"); if(p && p.catch) p.catch(() => {}); }catch(e){} }

/* ---------- the touch buttons, and moving them ---------- */
const BTN = {fire:["Fire", 84, "r", 96, "b", 84], fire2:["Fire", 56, "l", 60, "t", 138], aim:["Aim", 60, "r", 186, "b", 62], jump:["Jump", 58, "r", 38, "b", 176], crouch:["Crouch", 54, "r", 46, "b", 30], reload:["Reload", 52, "r", 168, "b", 134], frag:["Grenade", 48, "r", 104, "b", 176], smoke:["Smoke", 48, "r", 38, "b", 240], stickb:["Move", 118, "l", 104, "b", 96], swap:["Swap", 52, "r", 254, "b", 40], drop:["Drop", 44, "r", 236, "b", 108], use:["Plant", 78, "c", 0, "b", 128]};
function placeOf(id){ const b = BTN[id], s = S.lay[id], g = parseFloat(getComputedStyle(root).getPropertyValue(b[2] === "l" ? "--il" : "--ir")) || 0, k = vh < 340 ? .86 : 1; if(s) return {x:clamp(s.x*vw, 24, vw-24), y:clamp(s.y*vh, 24, vh-24), d:b[1]*(s.s || 1)}; return {x:b[2] === "r" ? vw-g-b[3]*k : b[2] === "l" ? g+b[3] : vw/2, y:b[4] === "b" ? vh-b[5]*k : b[5]*k, d:b[1]*k}; }
function placeAll(){ for(const id in BTN){ const el = $("#t-"+id), p = placeOf(id); el.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.d}px;height:${p.d}px;font-size:${max(11, p.d*.2)}px`; } $("#t-fire2").classList.toggle("gone", !S.left); $("#t-stickb").classList.toggle("gone", S.stick !== "fixed"); }
function editor(open){
  if(open){ EDIT = {id:null}; isTouch = true; useMouse = false; document.body.classList.add("editing"); $("#t-use").hidden = false; full(); resize(); }
  else{ EDIT = null; document.body.classList.remove("editing"); save(); for(const el of document.querySelectorAll(".tb")) el.classList.remove("pick"); isTouch = matchMedia("(pointer:coarse)").matches; useMouse = !isTouch; resize(); if(!on() && window.AndroidApp) AndroidApp.play(false); if(!on() && document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
}
for(const id in BTN){ const el = document.createElement("button"); el.id = "t-"+id; el.type = "button"; el.className = "tb"; el.textContent = BTN[id][0]; $("#touch").append(el);
  el.addEventListener("pointerdown", e => { if(!EDIT) return; e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); EDIT.id = id; EDIT.on = true; for(const q of document.querySelectorAll(".tb")) q.classList.toggle("pick", q === el); });
  el.addEventListener("pointermove", e => { if(!EDIT || !EDIT.on || EDIT.id !== id) return; const [x, y] = spot(e); S.lay[id] = {x:clamp(x/vw, 0, 1), y:clamp(y/vh, 0, 1), s:(S.lay[id] || {}).s || 1}; placeAll(); el.classList.add("pick"); }); el.addEventListener("pointerup", () => { if(EDIT) EDIT.on = false; }); }
$("#edBar").onclick = e => { const b = e.target.closest("button"); if(!b || !EDIT) return; if(b.dataset.e === "done") editor(false); else if(b.dataset.e === "reset"){ S.lay = {}; placeAll(); } else if(EDIT.id){ const p = placeOf(EDIT.id), o = S.lay[EDIT.id] || {x:p.x/vw, y:p.y/vh, s:1}; S.lay[EDIT.id] = {...o, s:clamp((o.s || 1) + (b.dataset.e === "+" ? .12 : -.12), .6, 1.9)}; placeAll(); $("#t-"+EDIT.id).classList.add("pick"); } };
holdBtn($("#t-fire"), "fire"); holdBtn($("#t-fire2"), "fire"); holdBtn($("#t-use"), "use", grab); tapBtn($("#t-drop"), dropHeld); holdBtn($("#t-aim"), "aimb", () => { aimOn = S.tAim === "hold" || !aimOn; }, () => { if(S.tAim === "hold") aimOn = false; }); tapBtn($("#t-jump"), () => { Q.jump = true; crouchOn = false; }); holdBtn($("#t-crouch"), "crb", () => { crouchOn = S.tCrouch === "hold" || !crouchOn; }, () => { if(S.tCrouch === "hold") crouchOn = false; }); tapBtn($("#t-reload"), reload); tapBtn($("#t-frag"), () => toss("frag")); tapBtn($("#t-smoke"), () => toss("smoke")); tapBtn($("#t-swap"), () => nextGun(1));
tapBtn($("#menuBtn"), () => menu(!menuOpen)); for(const b of ["#boardBtn", "#mid"]) tapBtn($(b), () => { boardOn = !boardOn; }); tapBtn($("#gunBtn"), () => openBuy(!buyOpen));

/* ======================================================================
   THE CONNECTION: your moves go up, pictures come down
   ====================================================================== */
let sockNow = null, sentAt = 0;
function packet(){ if(!G || !G.me) return {n:TL.n}; return {n:TL.n, inp:{seq:++O.seq, p:[r2(P.x), r2(P.y), r2(P.z)], yaw:r4(P.yaw+P.ky), pitch:r4(clamp(P.pitch+P.kp, -1.55, 1.55)), cr:P.cr > .5 ? 1 : 0, use:P.use ? 1 : 0, cur:P.cur, fix:P.fix, vt:TL.rt ? Math.round(TL.rt*1000)/1000 : 0, do:O.q.slice(0, 20)}}; }
function send(now){ const s = sockNow; if(!s || s.readyState !== 1 || s.bufferedAmount > 4000) return; const t = performance.now(); if(now && t-sentAt < 12) return; sentAt = t; s.send(JSON.stringify(packet())); }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function net(g, mid){ let fails = 0; await dataReady; const far = info.host; while(g === gen && fails < (far ? 25 : 3) && window.WebSocket){ const got = await liveNet(g, mid); if(g !== gen || got === "end") return; fails = got ? 1 : fails+1; await wait(got ? 150 : 400); } if(g === gen) askNet(g, mid); }
function liveNet(g, mid){ return new Promise(done => { let sock, timer = 0, guard = 0, got = false, over = false, heard = performance.now(); const finish = r => { if(over) return; over = true; clearInterval(timer); clearTimeout(guard); if(sockNow === sock) sockNow = null; try{ sock.close(); }catch(e){} done(r); };
  try{ sock = new WebSocket(Servers.live(info.host, code)); }catch(e){ return finish(false); } guard = setTimeout(() => { if(!got) finish(false); }, 6000);
  sock.onopen = () => { sock.send(JSON.stringify({m:mid, pid:me?.pid, key:me?.key})); sockNow = sock; timer = setInterval(() => { if(g !== gen) return finish(got); if(got && performance.now()-heard > 4000) return finish(got); send(); }, 45); };
  sock.onmessage = e => { if(g !== gen) return finish(got); heard = performance.now(); let r; try{ r = JSON.parse(e.data); }catch(x){ return; } if(r.pg) Ping.take(r.pg, sock); if(r.end) return finish("end"); got = true; takePicture(r); }; sock.onclose = sock.onerror = () => finish(got); }); }
async function askNet(g, mid){ let n = 0; const one = async () => { n++; const t0 = performance.now(); try{ const b = {lag:Ping.mine, m:mid, pid:me?.pid, key:me?.key, have:G ? G.gid : null, ...packet()}, r = info.host ? await Servers.rt(info.host, code, b) : await hooks.api(`/api/rooms/${code}/rt`, b); Ping.timed(performance.now()-t0); if(g === gen && r.snap){ Ping.take(r.pg); takePicture(r); } }catch(e){ await wait(300); }finally{ n--; } }; while(g === gen){ if(n < 6) one(); await wait(50); } }

/* ======================================================================
   WHAT'S ON THE GLASS
   ====================================================================== */
const el = {}; for(const q of root.querySelectorAll("[id]")) el[q.id] = q;
const put = (e, v) => { v = String(v); if(e._v !== v){ e._v = v; e.textContent = v; } }, show = (e, v) => { if(e.hidden === !!v) e.hidden = !v; };
const teamCol = t => t ? "org" : "blu";
let bigT = 0, noteT = 0;
function setMsg(a, b = ""){ show(el.wait, !!a); if(a){ put(el.waitA, tr(a)); put(el.waitB, tr(b)); } }
function big(a, b, ms, cls = ""){ el.big.className = "abs big " + cls; el.big.hidden = false; put(el.bigA, words(a)); put(el.bigB, tr(b)); el.big.style.animation = "none"; void el.big.offsetWidth; el.big.style.animation = ""; clearTimeout(bigT); bigT = setTimeout(() => el.big.hidden = true, ms); }
/* sentences with a name or number in them */
function words(s){ let m; if((m = s.match(/^Round (\d+)$/))) return tr("Round") + " " + m[1]; if((m = s.match(/^Bomb planted at (.)$/))) return tr("Bomb planted at") + " " + m[1]; return tr(s); }
function note(s){ const m = s.match(/^(.*) (dropped the bomb|has the bomb|is defusing)$/); put(el.note, m ? `${m[1]} ${tr(m[2])}` : tr(s)); show(el.note, true); clearTimeout(noteT); noteT = setTimeout(() => el.note.hidden = true, 2600); }
function mark(head, kill){ const h = el.hitm; h.className = "abs hitm" + (kill ? " kill" : head ? " head" : ""); h.hidden = false; h.style.animation = "none"; void h.offsetWidth; h.style.animation = ""; }
function hurtFrom(f){ const a = document.createElement("i"), d = Math.atan2(f.x-P.x, -(f.z-P.z)) - P.yaw; a.style.transform = `rotate(${d}rad)`; el.dirs.append(a); setTimeout(() => a.remove(), 1100); }
const icons = {}; function icon(w){
  if(icons[w]) return icons[w]; const c = document.createElement("canvas"); c.width = 240; c.height = 80; const g = c.getContext("2d"); g.fillStyle = "#fff"; const m = F3D.shape(w); if(!m) return ""; let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for(const p of m.p){ lo[0] = min(lo[0], p[0]); hi[0] = max(hi[0], p[0]); lo[1] = min(lo[1], p[1]); hi[1] = max(hi[1], p[1]); } const k = min(228/(hi[0]-lo[0]), 70/(hi[1]-lo[1])), ox = 120-(lo[0]+hi[0])/2*k, oy = 40+(lo[1]+hi[1])/2*k; g.beginPath(); for(let i = 0; i < m.i.length; i += 3){ const [a, b, d] = [m.p[m.i[i]], m.p[m.i[i+1]], m.p[m.i[i+2]]]; g.moveTo(ox+a[0]*k, oy-a[1]*k); g.lineTo(ox+b[0]*k, oy-b[1]*k); g.lineTo(ox+d[0]*k, oy-d[1]*k); g.closePath(); } g.fill(); g.lineWidth = 1; g.strokeStyle = "#fff"; g.stroke(); return icons[w] = c.toDataURL(); }
function feed(e){ const [, , by, who, w, head] = e, a = G.by[by], b = G.by[who]; if(!b) return; const d = document.createElement("div"), mine = G.me && (by === G.me.id || who === G.me.id); d.className = "fd" + (mine ? " mine" : ""); d.setAttribute("data-no-i18n", "1"); d.innerHTML = `${a && a !== b ? `<b class="${teamCol(a.team)}">${esc(a.name)}</b>` : ""}${w === "bomb" ? "<em>BOMB</em>" : `<img src="${icon(w)}" alt="${esc(w)}">`}${head ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#fff" stroke-width="2.4" aria-label="headshot"><circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/></svg>' : ""}<b class="${teamCol(b.team)}">${esc(b.name)}</b>`; el.feed.append(d); while(el.feed.children.length > 5) el.feed.firstChild.remove(); setTimeout(() => d.remove(), 6000); }
const face = f => { const s = f.pid && hooks.face(f.pid); return s ? `<img src="${esc(s)}" alt="">` : `<span>${esc(f.name[0])}</span>`; };
let boardKey = "";
function drawBoard(){ if(!G) return; for(const t of [0, 1]) (t ? el.menB : el.menA).innerHTML = G.men.filter(f => f.team === t).map(f => `<i data-m="${f.id}" class="${teamCol(t)}" title="${esc(f.name)}">${face(f)}</i>`).join(""); boardKey = ""; }
function drawScore(){ const key = G.men.map(f => [f.k, f.d, f.a, f.alive, f.money]).join() + G.score + G.round + "|" + Ping.n; if(key === boardKey) return; boardKey = key; const rows = t => G.men.filter(f => f.team === t).sort((a, b) => b.k*2+b.a-a.k*2-a.a).map(f => `<tr class="${f === G.me ? "me" : ""} ${f.alive ? "" : "out"}"><td><i class="${teamCol(t)}">${face(f)}</i><span data-no-i18n="1">${esc(f.name)}</span>${f.pid ? "" : ` <small>${tr("bot")}</small>`}</td><td>${f.k}</td><td>${f.d}</td><td>${f.a}</td><td>${f.pid ? Ping.html(f.pid) : ""}</td>${G.me && t === G.me.team ? `<td>$${f.money}</td>` : ""}</tr>`).join("");
  el.board.innerHTML = `<h3>${tr(D.maps[G.map].name)} · ${tr("Round")} ${G.round} · ${tr("First to")} ${G.need}</h3>` + [0, 1].map(t => `<table class="${teamCol(t)}"><thead><tr><th>${tr(t ? "Orange" : "Blue")} <b>${G.score[t]}</b> <small>${tr(t === G.att ? "Attacking" : "Defending")}</small></th><th>${tr("Kills")}</th><th>${tr("Deaths")}</th><th>${tr("Assists")}</th><th>${tr("Ping")}</th>${G.me && t === G.me.team ? `<th>${tr("Money")}</th>` : ""}</tr></thead><tbody>${rows(t)}</tbody></table>`).join(""); }
/* ---------- the shop ---------- */
const SHOPKEYS = ["Digit1","Digit2","Digit3","Digit4","Digit5","Digit6","Digit7","Digit8","Digit9","Digit0","Minus"];
const GROUPS = [["Pistols", ["deagle"]], ["Close range", ["nova", "mp5"]], ["Rifles", ["ak47", "m4a1"]], ["Sniper", ["awp"]], ["Gear", ["vest", "helmet", "kit", "frag", "smoke"]]];
const ART = {vest:'<path d="M8 3l4 3h8l4-3 4 3-1 9 2 14H3l2-14-1-9z"/>', helmet:'<path d="M8 3l4 3h8l4-3 4 3-1 9 2 14H3l2-14-1-9z"/><path d="M39 20a11 11 0 0 1 22 0v5h-6l-2 4H43l-4-5z"/>'};
const shopList = () => GROUPS.flatMap(g => g[1]);
const priceOf = i => i === "helmet" && P.armor >= 100 && !(P.gear & 1) ? D.rules.helmetOnly : (D.rules.gear[i] || D.guns[i]).price;
const has = i => i === P.prim || i === P.side || i === "vest" && P.armor >= 100 || i === "helmet" && P.armor >= 100 && !!(P.gear & 1) || i === "kit" && !!(P.gear & 2) || i === "frag" && P.frag > 0 || i === "smoke" && P.smoke > 0;
const backs = i => has(i) && !!(P.bought >> D.rules.shop.indexOf(i) & 1);
function shopTap(i){ if(!canBuy()) return; if(backs(i)){ order("sell", i); send(true); return; } if(has(i) || i === "kit" && G.me.team === G.att) return; if(priceOf(i) > P.money + (D.guns[i] && !D.guns[i].slot && P.prim && backs(P.prim) ? D.guns[P.prim].price : 0)){ note("Not enough money"); Snd.play("click"); return; } order("buy", i); send(true); }
function openBuy(v){ if(v && !canBuy()){ if(G && G.me && P.on) note("You can only buy at your start, early in the round"); v = false; } if(v === buyOpen && !v){ buyMenu(); return; } buyOpen = v; if(v){ held.fire = held.aim = false; if(locked) document.exitPointerLock(); } else if(useMouse && !usePad && !menuOpen && !locked) lock(); buyMenu(); }
let buyKey = "";
function buyMenu(){
  const open = !!G && !!G.me && !!D && buyOpen && canBuy(); if(buyOpen && !open){ buyOpen = false; if(useMouse && !usePad && !menuOpen && !locked && on()) lock(); } show(el.buy, open); if(!open){ buyKey = ""; return; }
  const mates = G.men.filter(f => f.team === G.me.team && f !== G.me), key = [P.money, P.prim, P.side, P.armor, P.gear, P.frag, P.smoke, P.bought, isTouch, usePad, window.I18n && document.documentElement.lang, ...mates.map(f => f.money + (f.prim || ""))].join(); if(key === buyKey) return; buyKey = key;
  const bar = (n, v) => `<span>${tr(n)}</span><u><s style="width:${Math.round(clamp(v, .06, 1)*100)}%"></s></u>`; let n = 0;
  el.buy.innerHTML = `<header><b class="cash" data-no-i18n="1">$${P.money}</b><button type="button" class="qb" data-q="1">${tr("Quick buy")}</button><span>${isTouch || usePad ? "" : tr("Press a number, or click. Press again to give it back.")}</span><button type="button" class="x" data-x="1" aria-label="${tr("Close")}">✕</button></header><div class="cols">${GROUPS.map(([t, l]) => `<section class="${t === "Gear" ? "gear" : ""}"><h4>${tr(t)}</h4>${l.map(i => { n++; const W = D.guns[i], own = has(i), back = backs(i), no = i === "kit" && G.me.team === G.att, poor = !own && priceOf(i) > P.money; return `<button type="button" data-b="${i}" class="${own ? "own" : no || poor ? "no" : ""}">${isTouch || usePad ? "" : `<em>${n === 10 ? 0 : n === 11 ? "-" : n}</em>`}${ART[i] ? `<svg viewBox="0 0 64 32" fill="#fff" aria-hidden="true">${ART[i]}</svg>` : `<img src="${icon(i)}" alt="">`}<b ${W ? 'data-no-i18n="1"' : ""}>${W ? W.name : tr(D.rules.gear[i].name)}</b><small data-no-i18n="1">${back ? "↩ " : ""}$${priceOf(i)}</small>${W ? `<div>${bar("Damage", W.dmg*(W.pellets||1)/120)}${bar("Fire rate", W.rate/13)}${bar("Range", {ak47:.78, m4a1:.8, mp5:.42, nova:.16, awp:1, deagle:.5}[i])}${bar("Run speed", (W.speed-.76)/.32)}</div>` : no ? `<small>${tr("Defenders only")}</small>` : ""}</button>`; }).join("")}</section>`).join("")}</div>${mates.length ? `<footer data-no-i18n="1">${mates.map(f => `<span>${esc(f.name)} <b>$${f.money}</b>${f.prim ? `<img src="${icon(f.prim)}" alt="">` : ""}</span>`).join("")}</footer>` : ""}`;
}
const shopHit = e => { const b = e.target.closest("button"); if(!b) return; if(b.dataset.x) openBuy(false); else if(b.dataset.q){ order("auto", 0); send(true); } else if(b.dataset.b) shopTap(b.dataset.b); };
el.buy.addEventListener("touchstart", e => { if(e.target.closest("button")){ e.preventDefault(); goTouch(); shopHit(e); } }, {passive:false}); el.buy.addEventListener("click", shopHit);

/* the little map, drawn once and turned with you */
let miniBase = null; const MS = 5;
function paintMini(m){ const c = document.createElement("canvas"); c.width = m.w*MS; c.height = m.h*MS; const g = c.getContext("2d"); g.fillStyle = "rgba(196,204,212,.32)"; g.fillRect(0, 0, c.width, c.height); g.clearRect(0, 0, 0, 0); for(const b of m.boxes){ if(b[1] > 1 || b[4] < .9) continue; g.fillStyle = b[4] > 3 ? "#20262d" : b[4] > 1.4 ? "#4b545e" : "#77818b"; g.fillRect((b[0]-m.x0)*MS, (b[2]-m.z0)*MS, b[3]*MS, b[5]*MS); } for(const [k, r] of Object.entries(m.sites)){ g.strokeStyle = "rgba(255,196,60,.9)"; g.lineWidth = 3; g.strokeRect((r[0]-m.x0)*MS, (r[1]-m.z0)*MS, (r[2]-r[0])*MS, (r[3]-r[1])*MS); } miniBase = c; }
function drawMini(who){
  const c = el.mini, k = min(devicePixelRatio || 1, 2), Z = c.clientWidth || 130; if(c.width !== Math.round(Z*k)) c.width = c.height = Math.round(Z*k); const g = c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, Z, Z); if(!miniBase) return; const m = D.maps[G.map], z = Z/46; g.save(); g.beginPath(); g.arc(Z/2, Z/2, Z/2-1, 0, 7); g.fillStyle = "rgba(12,16,20,.72)"; g.fill(); g.clip(); g.translate(Z/2, Z/2); g.rotate(-cam.yaw); g.scale(z, z); g.translate(-cam.x, -cam.z); g.drawImage(miniBase, m.x0, m.z0, m.w, m.h);
  const dot = (x, z2, col, r) => { g.fillStyle = col; g.beginPath(); g.arc(x, z2, r, 0, 7); g.fill(); }, now = performance.now(), my = who ? who.team : -1;
  for(const [n, r] of Object.entries(m.sites)){ g.save(); g.translate((r[0]+r[2])/2, (r[1]+r[3])/2); g.rotate(cam.yaw); g.fillStyle = "#ffc43c"; g.font = "800 5px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, 0, 0); g.restore(); }
  for(const f of G.men){ if(!f.alive || f === who) continue; const foe = my >= 0 && f.team !== my; if(foe && now-(f.shotAt || 0) > 900) continue; dot(f.x, f.z, foe ? "#ff4040" : f.team ? "#ff9a3d" : "#5aa2ff", 1.15); if(!foe){ g.strokeStyle = g.fillStyle; g.lineWidth = .6; g.beginPath(); g.moveTo(f.x, f.z); g.lineTo(f.x+sin(f.yaw)*2.4, f.z-cos(f.yaw)*2.4); g.stroke(); } }
  const b = G.bomb; if(b && (b.s === "planted" || my === G.att && b.s !== "gone" && b.s !== "defused" || my < 0)) dot(b.p[0], b.p[2], b.s === "planted" && now % 600 < 300 ? "#ff2a2a" : "#ffd23c", .9); g.restore(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(Z/2, Z/2-6); g.lineTo(Z/2+4.5, Z/2+5); g.lineTo(Z/2, Z/2+2.5); g.lineTo(Z/2-4.5, Z/2+5); g.fill();
}
/* A, B and the bomb, pointed out through walls */
const tags = {}; function tag(k, txt, p, cls){ let t = tags[k]; if(!t){ t = tags[k] = document.createElement("div"); t.setAttribute("data-no-i18n", "1"); el.tags.append(t); } if(!p || !R){ t.hidden = true; return; } const q = R.project(...p); if(!q || q[0] < .02 || q[0] > .98 || q[1] < .05 || q[1] > .95){ t.hidden = true; return; } t.hidden = false; t.className = "tag " + cls; t.style.transform = `translate(${q[0]*vw}px,${q[1]*vh}px) translate(-50%,-50%)`; const mid = hypot(q[0]-.5, q[1]-.5); t.style.opacity = mid < .07 ? .3 : 1; const h = txt; if(t._h !== h){ t._h = h; t.innerHTML = h; } }

/* watching a teammate after you're out */
const Spec = {id:0, list(){ const a = G.men.filter(f => f.alive), mates = G.me ? a.filter(f => f.team === G.me.team && f !== G.me) : a; return mates.length ? mates : a; }, next(){ const l = this.list(); if(!l.length){ this.id = 0; return; } this.id = l[(l.findIndex(f => f.id === this.id)+1) % l.length].id; }, now(){ const f = G.by[this.id]; if(!f || !f.alive || !this.list().includes(f)) this.next(); return G.by[this.id]; } };
let cross = 12, secWas = 0, beepAt = 0;
function hud(dt, who){
  const now = performance.now()/1000, left = max(0, G.clock-(G.phase === "planted" || G.phase === "live" || G.phase === "freeze" ? now-(G.clockAt || now) : 0)), me1 = G.me, self = P.on && me1;
  put(el.sA, G.score[0]); put(el.sB, G.score[1]); const sec = Math.ceil(left); put(el.clock, G.phase === "planted" ? "" : `${Math.floor(sec/60)}:${String(sec%60).padStart(2, "0")}`); el.clock.classList.toggle("bomb", G.phase === "planted"); el.clock.classList.toggle("hot", G.phase === "live" && sec <= 15); put(el.roleT, me1 ? tr(me1.team === G.att ? "Attack" : "Defend") : tr("Watching"));
  if(G.phase === "freeze" && sec !== secWas && sec <= 3 && sec > 0) Snd.play("tick"); secWas = sec;
  if(G.phase === "planted" && G.bomb && now > beepAt){ beepAt = now + clamp(left/38, .09, 1); G.led = now+.12; Snd.play("beep", [G.bomb.p[0], G.bomb.p[1]+.3, G.bomb.p[2]]); }
  for(const i of root.querySelectorAll("[data-m]")){ const f = G.by[i.dataset.m]; if(f) i.classList.toggle("out", !f.alive); }
  show(el.low, !!who); if(who){ const w = self ? weapon() : who.gun, hp = self ? P.hp : who.hp; put(el.hp, hp); el.hpb.style.width = hp + "%"; el.low.classList.toggle("weak", hp <= 35); put(el.ammo, w === "knife" ? "–" : self ? magNow(w) : who.mag); put(el.resv, w === "knife" ? "" : self ? P.res[w] ?? "" : who.res); el.ammo.classList.toggle("few", w !== "knife" && (self ? magNow(w) : who.mag) <= D.guns[w].mag*.25); if(el.gunI._w !== w){ el.gunI._w = w; el.gunI.src = icon(w); put(el.gunN, D.guns[w].name); } const ar = self ? P.armor : who.armor, gr = self ? P.gear : who.gear; show(el.arm, ar > 0); put(el.armN, ar); el.arm.classList.toggle("hel", !!(gr & 1)); show(el.kit, !!(gr & 2)); show(el.cashB, self); put(el.money, "$" + P.money); const sl = self ? P.prim + "|" + P.side + "|" + P.cur : ""; if(el.slots._k !== sl){ el.slots._k = sl; el.slots.innerHTML = self ? [0, 1, 2].filter(slotGun).map(i => `<i class="${i === P.cur ? "on" : ""}"><em>${i+1}</em><img src="${icon(slotGun(i))}" alt=""></i>`).join("") : ""; } show(el.hasBomb, G.bomb && G.bomb.s === "carried" && G.bomb.by === who.id); put(el.nadeA, self ? P.frag : ""); put(el.nadeB, self ? P.smoke : ""); show(el.nades, self); }
  const u = self ? useful() : "", o = self && !u ? atFeet() : null, prog = self ? P.prog : who ? who.prog : 0, shop = self && canBuy(), kn = a => usePad ? tr(FInput.NAMES[padOf(a === "use" ? "reload" : a)]) : keyName(keyOf(a)); G.lit = o && o.id;
  const hint = isTouch && !usePad || P.busy || buyOpen ? "" : u ? `${tr("Hold")} ${kn("use")} ${tr(u === "Plant" ? "to plant the bomb" : "to defuse the bomb")}` : o ? `${kn("use")}: ${tr(o.k !== "kit" && slotGun(D.guns[o.k].slot) ? "Swap for" : "Pick up")} ${lootName(o)}` : shop && G.phase === "freeze" ? `${kn("buy")}: ${tr("Buy guns and gear")}` : ""; show(el.hint, !!hint); if(hint) put(el.hint, hint); if(u || o) put($("#t-use"), u ? tr(u) : lootName(o)); show(el.prog, prog > 0); if(prog > 0) el.progI.style.width = prog*100 + "%"; if(!EDIT) show($("#t-use"), !!u || !!o);
  if(isTouch){ el.touch.classList.toggle("off", !self || G.phase === "freeze" && false); $("#t-aim").classList.toggle("on", aimOn); $("#t-crouch").classList.toggle("on", crouchOn); $("#t-frag").classList.toggle("none", !P.frag); $("#t-smoke").classList.toggle("none", !P.smoke); const m = touch.move; $("#t-stickb").classList.toggle("on", false); show(el.stick, !!m); if(m){ el.stick.style.transform = `translate(${m.ox}px,${m.oy}px)`; el.stick.firstElementChild.style.transform = `translate(${m.x-m.ox}px,${m.y-m.oy}px)`; } }
  /* crosshair opens up with how far shots can stray */
  const W = D.guns[self ? weapon() : who ? who.gun : "glock"], scoped = who && (self ? weapon() === "awp" && P.aim > .9 : false); show(el.scope, scoped); show(el.cross, !!who && !scoped && G.phase !== "end"); el.cross.classList.toggle("dot", self && P.aim > .7 && weapon() !== "knife"); const C = S.cx, gap = C.gap + (self && C.grow ? (W.spread*(weapon() === "awp" ? .7 : 1) + W.move*Math.pow(clamp(P.speed/D.rules.run, 0, 1), 2) + (P.ground ? 0 : .06) + P.bloom*.0018)*vh*.5/Math.tan(cam.fov/2) : 0); cross += (gap-cross)*min(1, dt*18); el.cross.style.setProperty("--g", min(60, cross).toFixed(1) + "px");
  el.pain.style.opacity = max(P.hurt*.9, self && P.hp <= 35 ? .35+.1*sin(now*5) : 0); P.hurt = max(0, P.hurt-dt*1.6); let sm = 0; for(const s of G.smokes.values()) sm = max(sm, clamp(1.35-hypot(cam.x-s.x, (cam.y-s.y-1.2)*1.1, cam.z-s.z)/s.r*1.25, 0, 1)*min(1, s.age*2)*min(1, s.left)); el.fogs.style.opacity = min(.97, sm*2.4);
  show(el.watch, !!who && !self); if(who && !self) put(el.watch, `${tr("Watching")} ${who.name}`); show(el.board, boardOn || G.phase === "end" && !!G.over); if(!el.board.hidden) drawScore(); const joined = info && me && info.humans.includes(me.pid); show(el.hopin, !me1 && me && !joined); show(el.soon, !me1 && !!joined); buyMenu(); show(el.gunBtn, !!shop); el.gunBtn.classList.toggle("hot", !!shop && !buyOpen);
  const b = G.bomb, sites = D.maps[G.map].sites; for(const k in sites){ const r = sites[k], x = (r[0]+r[2])/2, z = (r[1]+r[3])/2, d = hypot(cam.x-x, cam.z-z); tag(k, `<b>${k}</b><small>${Math.round(d)} m</small>`, G.phase === "planted" || d < 6 ? null : [x, 3.2, z], "site"); }
  tag("bomb", `<b>${b && b.s === "planted" ? tr("Bomb") : tr("Dropped bomb")}</b>`, b && (b.s === "planted" || b.s === "dropped" && me1 && me1.team === G.att) && G.phase !== "end" ? [b.p[0], b.p[1]+.8, b.p[2]] : null, "bomb"); for(const f of G.men){ const mate = me1 && f !== me1 && f.team === me1.team && f.alive && f !== who; tag("m"+f.id, `<span class="${teamCol(f.team)}">${esc(f.name)}</span>`, mate ? [f.x, f.y+(f.crouch ? 1.55 : 2.1), f.z] : null, "mate"); }
  drawMini(who || null);
}

/* ---------- the pause menu: sound, aiming, graphics and every key ---------- */
function menu(v){ if(v === menuOpen) return; menuOpen = v; binding = null; el.menu.classList.toggle("solo", v && !on()); (v && !on() ? document.body : root).append(el.menu); show(el.menu, v); if(v){ for(const k in held) held[k] = false; if(!on()) document.addEventListener("keydown", escOut); drawMenu(); if(tab === "gyro") gyroTest(); } else{ document.removeEventListener("keydown", escOut); if(!on()) Phone.stop(); } }
const escOut = e => { if(e.key === "Escape" && !binding){ e.preventDefault(); menu(false); } else if(binding && !binding.startsWith("pad:")){ e.preventDefault(); press(e.code); } };
let endSure = 0, tab = "cross";
const TABS = [["cross","Crosshair"],["move",""],["pad","Controller"],["gyro","Gyro"],["more","Sound and picture"]], COLS = ["#ffffff","#4dff6a","#25e6ff","#ffe83d","#ff4fd8","#ff3b30","#ff9a2e","#111111"];
/* the crosshair, as drawn in the match and in the preview */
function dress(e){ const C = S.cx; e.className = e.className.replace(/\bk-\w+|\bnodot\b/g, "").trim() + " k-" + C.k + (C.dot ? "" : " nodot"); for(const [k, v] of [["--len", C.len+"px"], ["--w", C.w+"px"], ["--c", C.col], ["--ol", C.line ? "1px" : "0px"], ["--al", C.a]]) e.style.setProperty(k, v); }
dress(el.cross);
function drawMenu(){
  const T = isTouch && !useMouse, keep = el.menu.querySelector(".pane")?.scrollTop || 0, was = drawMenu.tab;
  const range = (k, n, a, b, st, f = v => v) => { const v = k.startsWith("cx.") ? S.cx[k.slice(3)] : S[k]; return `<label><span>${tr(n)}</span><span class="rg"><input type="range" data-s="${k}" min="${a}" max="${b}" step="${st}" value="${v}"><output data-no-i18n="1">${f(v)}</output></span></label>`; }, sw = (k, n) => `<label class="sw"><span>${tr(n)}</span><input type="checkbox" data-s="${k}" ${(k.startsWith("cx.") ? S.cx[k.slice(3)] : S[k]) ? "checked" : ""}></label>`;
  const pickOf = (k, n, l) => { const v = k.startsWith("cx.") ? S.cx[k.slice(3)] : S[k]; return `<div class="ln"><span>${tr(n)}</span><div class="seg" role="group" aria-label="${tr(n)}">${l.map(([a, b]) => `<button type="button" data-p="${k}" data-v="${a}" class="${v === a ? "on" : ""}" aria-pressed="${v === a}">${tr(b)}</button>`).join("")}</div></div>`; }, X = v => v.toFixed(2).replace(/0$/, "") + "×", TH = [["tap","Tap"],["hold","Hold"]];
  const pane = {
    cross:() => `<div class="cxp"><div class="cxs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div></div>${pickOf("cx.k", "Shape", [["cross","Cross"],["t","T shape"],["dot","Dot"],["circle","Circle"]])}
      <div class="ln"><span>${tr("Colour")}</span><div class="cols8">${COLS.map(c => `<button type="button" data-p="cx.col" data-v="${c}" class="${S.cx.col === c ? "on" : ""}" style="background:${c}" aria-label="${c}"></button>`).join("")}<input type="color" data-s="cx.col" value="${S.cx.col}" aria-label="${tr("Any colour")}"></div></div>
      ${S.cx.k === "dot" ? "" : range("cx.len", S.cx.k === "circle" ? "Size" : "Line length", 2, 24, 1)}${range("cx.w", S.cx.k === "dot" ? "Size" : "Thickness", 1, 8, .5)}${S.cx.k === "dot" || S.cx.k === "circle" ? "" : range("cx.gap", "Gap", 0, 20, 1)}${range("cx.a", "Visibility", .2, 1, .05, v => Math.round(v*100)+"%")}${S.cx.k === "dot" ? "" : sw("cx.dot", "Dot in the middle")}${sw("cx.line", "Dark outline")}${S.cx.k === "dot" || S.cx.k === "circle" ? "" : sw("cx.grow", "Opens up when you move or fire")}<button type="button" data-a="cx0">${tr("Back to normal")}</button>`,
    move:() => T ? `${range("touch", "Turning speed", .3, 3, .05, X)}${range("aimS", "Turning speed while aiming", .3, 2, .05, X)}${range("scopeS", "Turning speed in the scope", .3, 2, .05, X)}${sw("invert", "Invert up and down")}${pickOf("tAim", "Aim button", TH)}${pickOf("tCrouch", "Crouch button", TH)}${pickOf("stick", "Move stick", [["float","Under your thumb"],["fixed","Stays in place"]])}${sw("left", "Second fire button on the left")}${sw("auto", "Fire by itself when aimed at an enemy")}${sw("help", "Aim help")}${range("see", "How visible the buttons are", .25, 1, .05, v => Math.round(v*100)+"%")}<button type="button" data-a="lay">${tr("Move the buttons")}</button>`
      : `${range("sens", "Mouse speed", .1, 4, .05, X)}${range("aimS", "Mouse speed while aiming", .3, 2, .05, X)}${range("scopeS", "Mouse speed in the scope", .3, 2, .05, X)}${sw("invert", "Invert up and down")}<h4>${tr("Keys")}</h4><div class="keys">${Object.entries(KEYS).map(([k, [n]]) => `<button type="button" data-k="${k}"><span>${tr(n)}</span><kbd data-no-i18n="1">${binding === k ? "…" : esc(keyName(keyOf(k)))}</kbd></button>`).join("")}</div>${ctrlKeys() ? `<p>${tr("Ctrl and W together close a browser tab. Playing in full screen stops that in Chrome and Edge.")}</p>` : ""}${sw("fs", "Play in full screen")}<button type="button" data-a="keys0">${tr("Put the keys back to normal")}</button>`,
    pad:() => `<p>${Pad.gp ? tr("Controller connected") : tr("Connect a controller and press any button on it.")}</p>${range("padX", "Turning speed", .2, 3, .05, X)}${range("padY", "Up and down speed", .2, 3, .05, X)}${range("aimS", "Turning speed while aiming", .3, 2, .05, X)}${range("scopeS", "Turning speed in the scope", .3, 2, .05, X)}${range("padDead", "Stick dead zone", .02, .35, .01, v => Math.round(v*100)+"%")}${sw("padInv", "Invert up and down")}${pickOf("padAim", "Aim button", TH)}${pickOf("padCr", "Crouch button", TH)}${sw("padHelp", "Aim help")}${sw("rumble", "Vibration")}<h4>${tr("Buttons")}</h4><div class="keys">${Object.keys(PADS).map(k => `<button type="button" data-k="pad:${k}"><span>${tr({menu:"Menu", last:"Swap weapon", reload:"Reload, or use", three:"Knife"}[k] || KEYS[k][0])}</span><kbd data-no-i18n="1">${binding === "pad:"+k ? "…" : tr(FInput.NAMES[padOf(k)])}</kbd></button>`).join("")}</div><button type="button" data-a="pads0">${tr("Put the buttons back to normal")}</button>`,
    gyro:() => `<p>${tr("Aim by tilting your phone, or a controller with a motion sensor.")}</p>${pickOf("gyro", "Gyro", [["off","Off"],["aim","While aiming"],["on","Always"]])}${S.gyro === "off" ? "" : `<p class="gtS" id="gtS" role="status"></p><div class="gtB" id="gtB"></div><div class="gt"><i></i></div>${range("gyroS", "Gyro speed", .5, 8, .1, X)}${range("gyroA", "Gyro speed while aiming", .5, 8, .1, X)}${sw("gyroX", "Invert left and right")}${sw("gyroY", "Invert up and down")}`}${Hid.can() ? `<h4>${tr("Controller motion sensor")}</h4><p>${Hid.dev ? `${tr("Connected")}: <b data-no-i18n="1">${esc(Hid.name)}</b>` : tr("Works with PlayStation 4, PlayStation 5 and Switch Pro controllers.")}</p><button type="button" data-a="hid">${tr(Hid.dev ? "Choose another controller" : "Connect the motion sensor")}</button>` : T ? "" : `<p>${tr("To use a controller's motion sensor, open the game in Chrome or Edge on a computer.")}</p>`}`,
    more:() => `${range("vol", "Sound", 0, 1, .05, v => Math.round(v*100)+"%")}${pickOf("gfx", "Graphics", [["auto","Automatic"],["low","Low"],["high","High"]])}${sw("ping", "Show ping")}<p>${tr("Everyone has the same field of view, so nobody sees more than anyone else.")}</p>${host && on() ? `<button type="button" data-a="end">${tr("End match")}</button>` : ""}`,
  };
  el.menu.innerHTML = `<div class="sheet"><header><h3>${tr("Settings")}</h3><button type="button" class="go" data-a="back">${tr(on() ? "Keep playing" : "Done")}</button></header>${on() ? `<p>${tr("The match keeps going while this is open.")}</p>` : ""}<div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-t="${k}" class="${k === tab ? "on" : ""}">${tr(n || (T ? "Touch" : "Mouse and keys"))}</button>`).join("")}</div><div class="pane">${pane[tab]()}</div></div>`;
  { const t = el.menu.querySelector(".tabs"), b = t.querySelector(".on"), q = t.getBoundingClientRect(), r = b.getBoundingClientRect(); t.scrollLeft += side ? r.top+r.height/2-q.top-q.height/2 : r.left+r.width/2-q.left-q.width/2; }
  const c = el.menu.querySelector(".cxs"); if(c){ dress(c); c.style.setProperty("--g", S.cx.gap+"px"); } drawMenu.tab = tab; if(was === tab) el.menu.querySelector(".pane").scrollTop = keep;
}
const fresh = () => { if(tab === "cross"){ dress(el.cross); const c = el.menu.querySelector(".cxs"); if(c){ dress(c); c.style.setProperty("--g", S.cx.gap+"px"); } } };
const setS = (k, v) => { if(k === "ping") Ping.set(v); if(k.startsWith("cx.")) S.cx[k.slice(3)] = v; else S[k] = v; save(); fresh(); if(k === "vol") Snd.wake(); if(["left", "stick", "see"].includes(k)) resize(); if(k === "fs" && !v && document.fullscreenElement) document.exitFullscreen().catch(() => {}); if(k === "gfx" && R){ R.free(); R = null; location.reload(); } };
el.menu.addEventListener("input", e => { const t = e.target, k = t.dataset.s; if(!k) return; const v = t.type === "checkbox" ? t.checked : t.type === "range" ? +t.value : t.value; setS(k, v); if(t.type === "range"){ const o = t.nextElementSibling; o.textContent = /^(cx\.a|see|vol|padDead)$/.test(k) ? Math.round(v*100)+"%" : k.startsWith("cx.") ? v : v.toFixed(2).replace(/0$/, "")+"×"; } });
el.menu.addEventListener("click", async e => { const q = s => e.target.closest(s), k = q("[data-k]"), a = q("[data-a]"), t = q("[data-t]"), p = q("[data-p]"); if(k){ binding = k.dataset.k; drawMenu(); return; } if(t){ tab = t.dataset.t; binding = null; drawMenu(); if(tab === "gyro") gyroTest(); return; }
  if(p){ const n = p.dataset.p, v = p.dataset.v; if(n === "gyro" && v !== "off" && Phone.can()) await Phone.start(); setS(n, v); if(n === "gyro"){ gyroOn(); } drawMenu(); if(n === "gyro") gyroTest(); return; }
  if(!a) return; const d = a.dataset.a; if(d === "motion"){ await Phone.start(); return; } if(d === "chrome"){ location.href = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`; return; } if(d === "app"){ location.href = "/app"; return; } if(d === "back"){ menu(false); if(on() && (!isTouch || useMouse) && !usePad) lock(); } if(d === "keys0"){ S.keys = {}; save(); drawMenu(); } if(d === "pads0"){ S.pads = {}; save(); drawMenu(); } if(d === "cx0"){ S.cx = {...CROSS}; save(); fresh(); drawMenu(); } if(d === "lay"){ menu(false); editor(true); } if(d === "hid"){ try{ await Hid.pick(); }catch(x){ hooks.toast(tr("That controller couldn't be opened.")); } if(menuOpen) drawMenu(); } if(d === "end"){ if(Date.now()-endSure > 3000){ endSure = Date.now(); a.textContent = tr("Tap again to end"); return; } hooks.act("tolobby").catch(() => {}); } });
/* a dot that follows the tilt, so you can feel the speed before you play */
let gx = 0, gy = 0, gRun = 0;
const WHY = {ask:"Your phone wants your OK before it shares its motion sensor.", refused:"Motion was refused. Close this tab, open the game again, and choose Allow when it asks.", brave:"Brave turns motion sensors off on Android. Open the game in Chrome, or use our Android app.",
  blocked:"This browser is blocking the motion sensor. Allow motion sensors in its site settings, open the game in Chrome, or use our Android app.", none:"No gyro found. Some phones don't have one, and a page can't aim by tilting without it.", wait:"Starting the motion sensor…", off:"Waiting for a motion sensor", live:"Tilt to move the dot"};
/* what the gyro is doing, in words, and the buttons that help */
function gyroSay(st){ const o = $("#gtS"), b = $("#gtB"); if(!o) return; put(o, tr(WHY[st])); o.classList.toggle("bad", ["refused", "brave", "blocked", "none"].includes(st)); if(b._st === st) return; b._st = st; const droid = /Android/i.test(navigator.userAgent) && !Phone.app(), btn = (a, t) => `<button type="button" data-a="${a}">${tr(t)}</button>`; b.innerHTML = st === "ask" ? btn("motion", "Turn on the motion sensor") : droid && (st === "brave" || st === "blocked") ? btn("chrome", "Open in Chrome") + btn("app", "Get the Android app") : ""; }
let gyroTold = false;
/* a match has begun with the gyro on, but nothing is coming from it: say so, once */
function gyroCheck(){ const id = Match.id; setTimeout(() => { const st = Phone.state(); if(gyroTold || Match.id !== id || !on() || S.gyro === "off" || Hid.dev || !["refused", "brave", "blocked", "none"].includes(st)) return; gyroTold = true; hooks.toast(tr(WHY[st])); }, 4000); }
function gyroTest(){ const id = ++gRun; gx = gy = 0; gyroOn(); Phone.take(); Hid.m.take(); const loop = () => { const b = el.menu.querySelector(".gt i"); if(id !== gRun || !menuOpen || tab !== "gyro" || !b) return; const p = Phone.take(), h = Hid.m.take(); gx = clamp(gx+(p[0]+h[0])*S.gyroS*(S.gyroX ? -1 : 1)*160, -130, 130); gy = clamp(gy-(p[1]+h[1])*S.gyroS*(S.gyroY ? -1 : 1)*160, -44, 44); b.style.transform = `translate(${gx.toFixed(1)}px,${gy.toFixed(1)}px)`; gyroSay(Hid.dev && performance.now()-Hid.m.at < 600 ? "live" : Phone.state()); requestAnimationFrame(loop); }; loop(); }
el.menu.addEventListener("mousedown", e => { if(binding && !e.target.closest("[data-k]")){ e.preventDefault(); press("Mouse" + e.button); } });
el.hopin.onclick = () => hooks.act("hopin").then(() => { info.humans.push(me.pid); }).catch(e => hooks.toast(e.message));

/* ======================================================================
   EVERY FRAME
   ====================================================================== */
let last = performance.now(), avg = 16;
function frame(t){
  requestAnimationFrame(frame); const dt = min(.1, (t-last)/1000); last = t; if(on() || menuOpen) padFrame(dt); if(!on()) return; if(mapErr){ setMsg("Sorry", mapErr); return; } if(!G || !D || !playTimeline(max(dt, .001))) return; if(!world || !R || !R.ready) return; step(max(dt, .001));
  /* if this device can't keep up, draw fewer dots rather than fewer frames */
  avg += (dt*1000-avg)*.03; if(S.gfx === "auto" && t > slow && dt < .09){ if(avg > 24 && scaleK > .5){ scaleK = max(.5, scaleK*.86); slow = t+1500; resize(); } else if(avg < 13 && scaleK < 1){ scaleK = min(1, scaleK*1.08); slow = t+6000; resize(); } }
}
/* Every screen sees the same: a wider one is never shown more than 16:9 is, and a narrower one just loses the sides. */
const smooth = k => k*k*(3-2*k), wrapA = a => Math.atan2(sin(a), cos(a));
function lens(zoom){ const t = Math.tan(FOV/2*PI/180)/zoom, asp = vw/vh; return 2*Math.atan(asp > 16/9 ? t*(16/9)/asp : t); }
const man = f => ({id:f.id, an:f.an, rag:f.rag, x:f.x, y:f.y, z:f.z, yaw:f.yaw, pitch:clamp(f.pitch, -1.1, 1.1), crouch:f.cr, gun:f.gun, reload:f.rel > 0 ? 1-f.rel/f.relDur : 0, rd:f.relDur, dead:f.dead, team:f.team, rim:G.me && f.team !== G.me.team ? .5 : .15});
function step(dt){
  const me1 = G.me, self = me1 && P.on, c = controls(); let who = null; for(const s of G.smokes.values()) s.age += dt;
  for(const f of G.men){
    if(f.dead) f.dead = min(1, f.dead + dt*2.1); f.cr = clamp(f.cr + (f.crouch ? dt*6 : -dt*6), 0, 1); f.kick *= Math.exp(-dt*14); f.rel = max(0, f.rel-dt); if(f.shotAt && f.shotAt !== f.shotWas){ f.shotWas = f.shotAt; f.kick = 1; }
    if(f === me1) continue; if(f.alive || !f.rag) FAnim.track(f, dt);
    if(f.dead && !f.rag) f.rag = FAnim.fall(man(f), [f.vx||0, 0, f.vz||0], f.push || [0, .4, 0], world); else if(f.alive) f.rag = null; if(f.rag) FAnim.ragStep(f.rag, dt);
    f.walk = f.an.ph*2*PI; const beat = Math.floor(f.an.ph*2); if(f.alive && f.an.go > .5 && beat !== f.beat && f.id !== Spec.id && (f.speed||0) > 3.1 && !f.air) Snd.play("step", [f.x, f.y, f.z], f.team === me1?.team ? .45 : 1.1); f.beat = beat;
  }
  if(self){
    const zoom = D.guns[weapon()].zoom, slowK = mix(1, 1/Math.pow(zoom, .85)*(weapon() === "awp" ? S.scopeS : S.aimS), P.aim)*(useMouse ? 1 : mix(1, .8, P.aim)); P.busy = c.use && !!useful() || P.use && P.prog > 0 && c.use; P.use = P.busy; if(P.busy){ P.work = useful() || P.work; c.crouch = true; }
    if(usePad && !menuOpen && !buyOpen){ const m = hypot(Pad.rx, Pad.ry); P.rim = m > .97 && P.aim < .3 ? min(1, (P.rim||0)+dt*3.2) : 0; if(m > 0){ const k = Math.pow(m, 1.9)/m*dt*slowK*(Help.on ? .58 : 1)*(1+P.rim*.55); P.yaw += Pad.rx*k*3.5*S.padX; P.pitch = clamp(P.pitch - Pad.ry*k*2.9*S.padY*(S.padInv ? -1 : 1), -1.5, 1.5); } }
    if(!menuOpen && S.gyro !== "off"){ const a = Phone.take(), b = Hid.m.take(); if(S.gyro === "on" || c.aim || P.aim > .3){ const k = mix(S.gyroS, S.gyroA/Math.pow(zoom, .85), P.aim); P.yaw += (a[0]+b[0])*k*(S.gyroX ? -1 : 1); P.pitch = clamp(P.pitch + (a[1]+b[1])*k*(S.gyroY ? -1 : 1), -1.5, 1.5); } }
    { P.yaw += look[0]*(isTouch && !useMouse ? 1 : slowK); P.pitch = clamp(P.pitch + look[1]*(isTouch && !useMouse ? 1 : slowK), -1.5, 1.5); } look = [0, 0]; { const w = clamp(-wrapA(P.yaw-(P.yawW ?? P.yaw))/dt*.011, -.05, .05), h = clamp(-(P.pitch-(P.pitW ?? P.pitch))/dt*.011, -.05, .05), k = min(1, dt*22); P.swx += (w-P.swx)*k; P.swy += (h-P.swy)*k; P.yawW = P.yaw; P.pitW = P.pitch; } aimHelp(dt, c); moveMe(dt, c); gunplay(dt, c); who = me1;
    Object.assign(cam, {x:P.x, y:P.y+P.eye-P.lift, z:P.z, yaw:P.yaw+P.ky, pitch:clamp(P.pitch+P.kp, -1.55, 1.55)}); cam.fov = lens(mix(1, zoom, smooth(P.aim))); if(R.world) cam.y = min(cam.y, P.y + (HIGH-(HIGH-LOW)*P.cr) - .06);
  }else{
    look = [0, 0]; const now = performance.now()/1000; if(me1 && P.dead && now-P.dead < 2.2){ const k = G.by[P.killer], h = min(1, (now-P.dead)*1.5); cam.x = P.x; cam.z = P.z; cam.y = P.y + mix(1.5, .5, h); if(k){ const yaw = Math.atan2(k.x-cam.x, -(k.z-cam.z)); cam.yaw = turn(cam.yaw, yaw, min(1, dt*5)); cam.pitch = mix(cam.pitch, Math.atan2(k.y+1.2-cam.y, hypot(k.x-cam.x, k.z-cam.z)), min(1, dt*5)); } cam.roll = h*.25; }
    else{ const f = Spec.now(); if(f){ who = f; const far = hypot(cam.x-f.x, cam.z-f.z) > 3 || Spec.was !== f.id; Spec.was = f.id; cam.x = f.x; cam.z = f.z; cam.y = f.y + mix(EYE, EYE_LOW, f.cr); cam.yaw = far ? f.yaw : turn(cam.yaw, f.yaw, min(1, dt*20)); cam.pitch = far ? f.pitch : mix(cam.pitch, f.pitch, min(1, dt*20)); P.kick = f.kick; } else{ const m = D.maps[G.map], a = now*.05; cam.x = sin(a)*8; cam.z = cos(a)*12; cam.y = 11; cam.pitch = -.55; cam.yaw = -a; } cam.roll = 0; } cam.fov = lens(1);
  }
  if(self) cam.roll = 0; P.shake = max(0, P.shake-dt*2.2); if(P.shake > 0){ const s = P.shake*P.shake*.035; cam.yaw += rnd(-s, s); cam.pitch += rnd(-s, s); cam.roll += rnd(-s, s); }
  /* the picture */
  const people = G.men.filter(f => f !== me1 && (f.alive || f.dead) && !(who === f) && !(f.dead >= 1 && G.phase === "freeze")).map(man);
  let view = null; if(who && G.phase){
    const mine = who === me1, w = mine ? weapon() : who.gun, o = [cam.x, cam.y, cam.z], sunny = R.sun && world.ray(...o, ...R.sun, 60) >= 60 ? 1 : 0; step.sun = mix(step.sun ?? sunny, sunny, min(1, dt*8)); const q = mine ? P : who, sd = cos(cam.yaw)*(q.vx||0)+sin(cam.yaw)*(q.vz||0);
    view = {who:who.id+"|"+G.round, gun:w, team:who.team, aim:mine ? P.aim : 0, kick:P.kick, stab:mine ? P.stab : w === "knife" ? who.kick : 0, sun:step.sun, flash:P.flash, walk:mine ? P.walk : who.walk/1, move:mine ? (P.ground ? clamp(P.speed/5, 0, 1) : 0) : clamp((who.speed || 0)/5, 0, 1), side:clamp(sd/5, -1, 1), crouch:mine ? P.cr : who.cr, air:mine ? !P.ground : !!who.air, vy:mine ? P.vy : 0,
      swayX:mine ? P.swx : 0, swayY:mine ? P.swy : 0, toss:mine ? P.toss : 0, nade:P.tossK, reload:mine ? P.rel > 0 ? 1-P.rel/P.relDur : 0 : who.rel > 0 ? 1-who.rel/who.relDur : 0, rd:mine ? P.relDur : who.relDur, empty:mine ? magNow(w) <= 0 : who.mag <= 0,
      work:mine ? P.busy ? P.work : "" : who.prog > 0 ? who.team === G.att ? "Plant" : "Defuse" : "", prog:mine ? P.prog || 0 : who.prog, kit:!!((mine ? P.gear : who.gear) & 2), hide:mine && w === "awp" && P.aim > .9};
    view.empty0 = view.empty; if(!mine){ P.flash -= dt; }
  }
  const b = G.bomb, now = performance.now()/1000; R.frame({cam, people, view, bomb:b && (b.s === "planted" || b.s === "dropped" || b.s === "defused") ? {p:b.p, r:.6, led:b.s === "planted" && (G.led || 0) > now} : null, nades:G.nades, loot:[...G.loot.values()].map(o => { const h = min(1, (performance.now()-o.at)/320); return {k:o.k, r:o.r+(1-h)*3, p:[o.p[0], o.p[1]+(1-h*h)*.9, o.p[2]], lit:o.id === G.lit}; }), smokes:[...G.smokes.values()]}, dt); hud(dt, who);
}
requestAnimationFrame(frame);

/* ---------- for the page ---------- */
window.Match = {
  init(h){ hooks = h; }, data:dataReady, icon, S, editor, settings:() => menu(true), get active(){ return on(); }, wake:() => { Snd.wake(); full(); },
  show(i, m, c, h){ const moved = info && info.id === i.id && info.host !== i.host; info = i; me = m; code = c; if(host !== h){ host = h; if(menuOpen) drawMenu(); } if(on() && Match.id === i.id){ if(moved){ TL.newest = -1; net(++gen, i.id); } return; } if(EDIT) editor(false); document.body.classList.add("playing"); Match.id = i.id; G = null; mapErr = ""; TL.q = []; TL.newest = -1; TL.rt = null; Object.assign(O, {n:0, seq:0, q:[]}); freshMe(); aimOn = crouchOn = buyOpen = boardOn = false; Snd.load(); menu(false); Ping.mount(root, me && me.pid, () => G ? G.men.filter(f => f.pid).map(f => [f.pid, f.name]) : []); gyroOn(); gyroCheck(); el.feed.innerHTML = ""; el.big.hidden = true; if(!F3D.supported()) mapErr = "This browser can't show 3D (WebGL 2). Update it, or try Chrome."; setMsg("Getting the match", ""); net(++gen, i.id); resize(); if(isTouch && window.AndroidApp) AndroidApp.play(true); },
  hide(){ if(!on()) return; if(window.AndroidApp) AndroidApp.play(false); Phone.stop(); gen++; document.body.classList.remove("playing"); Match.id = null; G = null; if(document.pointerLockElement) document.exitPointerLock(); menu(false); try{ screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); }catch(e){} if(document.fullscreenElement) document.exitFullscreen().catch(() => {}); resize(); },
  _:{get G(){ return G; }, P, cam, TL, O, Q, held, look:(x, y) => { look[0] += x; look[1] += y; }, get R(){ return R; }, get world(){ return world; }, step, openBuy, shopTap, canBuy, atFeet, grab, dropHeld, Snd, useful, fall:v => { fallback = v; }, setTouch:v => { isTouch = v; useMouse = !v; usePad = false; resize(); }, lens, man, set:(k, v) => { S[k] = v; }, get pad(){ return usePad; }, pick, reload, toss, Spec},
};
})();
