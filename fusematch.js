/* Last Fuse, the match on this screen: your movement and shots happen here at once, the server (fuse_sim.py)
   decides what they did, and everyone else is drawn a moment late so they move smoothly.
   Used by fuse.html:  Match.init({act, api, player});  Match.show(info, me, code, isHost);  Match.hide(); */
(function(){
'use strict';
/* trying out an anime fighter: /fuse?look=raiko shows everyone as them, only on your own screen */
const TRY = new URLSearchParams(location.search).get("look") || "";
const $ = s => document.querySelector(s), {sin, cos, PI, hypot, min, max, abs} = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
const turn = (a, b, k) => { const d = b - a; return a + Math.atan2(sin(d), cos(d)) * k; };
const tr = s => window.I18n ? I18n.t(s) : s, r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 1e4) / 1e4;
const store = (k, v) => { try{ if(v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); }catch(e){ return null; } };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let D = null, WK = [], hooks = {};                 // maps, guns and rules, from the server
const dataReady = fetch("/fuse-data.json").then(r => r.json()).then(d => { D = d; WK = Object.keys(d.guns); return d; });
const PH = ["freeze", "live", "planted", "end"], BS = ["carried", "dropped", "planted", "defused", "gone"];
const SLIDE = .78, R0 = .34, HIGH = 1.8, LOW = 1.25, EYE = 1.62, EYE_LOW = 1.08, STEP = .55, GRAV = 15.5, JUMP = 5.45;

/* ---------- your settings, kept on this device ---------- */
const FOV = 62;   // the view, in degrees from top to bottom on a 16:9 screen. The same for everyone, on purpose: no setting changes it.
const CROSS = {k:"cross", col:"#ffffff", len:9, w:2, gap:5, dot:true, line:true, a:1, grow:true};
const DEF = {sens:1, touch:1, aimS:1, scopeS:1, auto:true, help:false, gfx:"auto", vol:.8, invert:false, keys:{}, lay:{}, cx:{}, tAim:"tap", tCrouch:"tap", tPeek:"tap", kPeek:"hold", stick:"float", stickR:52, peekB:true, left:true, see:1, gyro:"off", gyroS:2, gyroA:1.5, gyroX:false, gyroY:false, padX:1, padY:.8, padDead:.12, padHelp:false, kAim:"hold", kCrouch:"hold", hrtf:false, bombMsg:false, padInv:false, padAim:"hold", padCr:"tap", rumble:true, pads:{}};
const {Phone, Hid, Pad} = FInput, PADS = {jump:0, crouch:1, reload:2, last:3, frag:4, smoke:5, aim:6, fire:7, score:8, menu:9, walk:10, three:11, buy:12, drop:13, use:14, dropb:15};
const KEYS = {fwd:["Move forward","KeyW"], back:["Move back","KeyS"], left:["Move left","KeyA"], right:["Move right","KeyD"], jump:["Jump","Space"], crouch:["Crouch","KeyC"], peekL:["Peek left","Digit4"], peekR:["Peek right","Digit5"], walk:["Walk quietly","ShiftLeft"],
  fire:["Fire","Mouse0"], aim:["Aim","Mouse2"], reload:["Reload","KeyR"], use:["Plant, defuse or pick up","KeyE"], one:["Main gun","Digit1"], two:["Pistol","Digit2"], three:["Knife","Digit3"], last:["Last weapon","KeyQ"],
  frag:["Throw grenade","KeyG"], smoke:["Throw smoke","KeyF"], drop:["Drop your gun","KeyX"], dropb:["Drop the bomb","KeyZ"], buy:["Buy menu","KeyB"], melee:["Quick knife","KeyV"], ping:["Point at a spot","Mouse1"], look:["Look at your gun","KeyT"], score:["Scoreboard","Tab"]};
const S = {...DEF, ...(store("fuse:set") || {})}; delete S.fov; S.keys = {...S.keys}; S.lay = {...S.lay}; S.cx = {...CROSS, ...S.cx}; S.pads = {...S.pads}; S.ping = Ping.on();
/* relaxed or classic: until you choose, a phone starts relaxed and a computer classic. Aim help follows it, and can be changed by itself */
if(S.easy == null || !S.v36){ S.easy = S.easy ?? matchMedia("(pointer:coarse)").matches; S.help = S.padHelp = S.easy; S.v36 = 1; }
/* how much the gun jumps, spreads and takes moving badly; calm = how fast your aim settles after you stop (per second) */
const EASY = {kick:.72, side:.65, spread:.78, move:.7, bloom:.7, calm:99, back:7.5}, FULL = {kick:1.3, side:1.45, spread:1.08, move:1.5, bloom:1.45, calm:4.6, back:5.6}, feel = () => G && G.me && G.me.easy ? EASY : FULL; const padOf = a => S.pads[a] ?? PADS[a];
const save = () => store("fuse:set", S), keyOf = a => S.keys[a] || KEYS[a][1], ctrlKeys = () => Object.keys(KEYS).some(a => keyOf(a).startsWith("Control"));
if(S.fs === undefined && ctrlKeys()) S.fs = true;
const keyName = c => c.replace(/^Key|^Digit/, "").replace("Mouse0", "Left click").replace("Mouse2", "Right click").replace("Mouse1", "Middle click").replace("ShiftLeft", "Shift").replace("ControlLeft", "Ctrl").replace(/^Arrow/, "Arrow ");

/* ======================================================================
   THE STATE OF THE MATCH ON THIS SCREEN
   ====================================================================== */
let R = null, world = null, info = null, me = null, code = null, host = false, gen = 0, G = null, mapOn = "", mapErr = "";
const cam = {x:0, y:2, z:0, yaw:0, pitch:0, roll:0, fov:1.08};
const Snd = FSound({cam, world:() => world, guns:() => D.guns, map:() => G ? G.map : "", set:S});
const P = {};                                      // you
const freshMe = () => Object.assign(P, {on:false, x:0, y:0, z:0, vx:0, vy:0, vz:0, yaw:0, pitch:0, kp:0, ky:0, bloom:0, ground:true, cr:0, eye:EYE, lift:0, cur:0, prev:1, cool:0, draw:0, rel:0, relDur:1, aim:0, fix:-1, walk:0, kick:0, cycle:1, flash:0, swx:0, swy:0, stab:0, toss:0, use:false, mags:{}, res:{}, prim:null, side:"glock", money:null, armor:0, gear:0, bought:0, sl:0, slCd:0, slK:0, ln:0, tap:0, jb:0, look:0, qk:null, cools:{}, streak:0, got:{}, gave:{}, want:{}, bornAt:0, dip:0, back:0, fresh:true, hold:0, stepAt:0, hurt:0, shake:0, dry:false, dead:0, killer:0});
const slotGun = i => [P.prim, P.side, "knife"][i], weapon = () => slotGun(P.cur) || "knife";
const O = {n:0, seq:0, q:[]};                      // things you did that the server hasn't answered yet
const order = (...e) => { O.q.push([++O.n, ...e]); if(O.q.length > 40) O.q.shift(); };
const TL = {q:[], offs:[], rt:null, delay:.12, newest:-1, n:0, at:0};
const name = i => G.by[i] ? G.by[i].name : "?";

function takeStatic(st){
  const keep = G && G.base === st.gid.split("-")[0];
  const g = {gid:st.gid, base:st.gid.split("-")[0], map:st.map, need:st.need, half:st.half, men:[], by:{}, ev:keep ? G.ev : 0, evNow:keep ? G.evNow : 0, snap:null, bomb:null, smokes:keep ? G.smokes : new Map(), nades:[], mode:st.mode || "bomb", open:!!st.mode && st.mode !== "bomb", solo:!!st.solo, ladder:st.ladder && st.ladder.length ? st.ladder : null, hist:keep ? G.hist : [], pts:keep ? G.pts : {}, loss:[0,0], pings:{}, clutch:0, seenBomb:keep && G.seenBomb, ten:keep && G.ten, solo1:keep && G.solo1, last:keep ? G.last : null, me:null, phase:keep ? G.phase : "freeze", clock:keep ? G.clock : 0, score:keep ? G.score : [0,0], round:keep ? G.round : 0, att:keep ? G.att : 0, over:null, seenAt:{}, loot:keep ? G.loot : new Map()};
  for(const [id, pid, nm, team, look, easy] of st.roster){ const old = keep && G.by[id], f = old || {id, x:0, y:0, z:0, yaw:0, pitch:0, hp:100, alive:true, cr:0, crouch:false, w:0, gun:"glock", money:0, armor:0, gear:0, walk:rnd(0, 6), speed:0, side:0, kick:0, dead:0, fall:0, rel:0, relDur:2, k:0, d:0, a:0, prog:0, fresh:true}; Object.assign(f, {pid, name:nm, team, look, easy:!!easy}); g.men.push(f); g.by[id] = f; }
  g.me = me ? g.men.find(f => f.pid === me.pid) || null : null; G = g; TL.q = []; TL.rt = keep ? TL.rt : null; if(!keep){ TL.offs = []; TL.newest = -1; TL.delay = .12; freshMe(); O.q = []; }
  if(mapOn !== st.map + G.open || R && R.lost) loadMap(st.map, G.open); else if(world) setMsg(""); else setMsg(D.maps[st.map].name, "Building the map…"); if(R && world) R.fx.clear(); drawBoard();
}
/* the bomb sites are only drawn when there is a bomb */
async function loadMap(id, open){
  const key = id + open, m = open ? {...D.maps[id], sites:{}} : D.maps[id]; mapOn = key; world = null; miniBase = null; setMsg(D.maps[id].name, "Building the map…");
  try{ if(!R || R.lost) R = F3D.create($("#fv"), {fast:lowGfx(), onLost:() => { mapErr = "The graphics stopped. Reload the page to come back."; }}); if(!R){ mapErr = "This browser can't show 3D (WebGL 2). Update it, or try Chrome."; return; } if(S.gfx === "auto") R.level = min(R.level, fxTop); resize(); const w = await R.load(m, k => { const b = $("#loadBar i"); if(b) b.style.width = Math.round(k*100) + "%"; }); if(R.warm) await R.warm(); if(mapOn === key){ world = w; slow = performance.now()+4000; avg = 16; hot = 0; paintMini(m); setMsg(""); } }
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
  if(s.ls) G.loss = s.ls; if(s.lv) G.men.forEach((f, i) => f.lv = s.lv[i] || 0);
  const a = G.me && s.by[G.me.id]; if(!a){ for(const e of s.e) if(e[0] > G.evNow) G.evNow = e[0]; return; }
  /* what the server says about you counts right away */
  while(O.q.length && O.q[0][0] <= a[20]) O.q.shift();
  if(s.w) takeLoot(s.w);
  const w = WK[a[8]], prim = WK[a[12]] || null, sideG = WK[a[21]] || null, m = a[25] || [], was = [P.prim, P.side]; P.prim = prim; P.side = sideG; if(prim){ P.mags[prim] = m[0]; P.res[prim] = m[1]; } if(sideG){ P.mags[sideG] = m[2]; P.res[sideG] = m[3]; }
  if(P.money != null && a[22] !== P.money && !P.fresh) cash(a[22]-P.money); { const now = a[26] || 0; if(!P.fresh && now !== P.bought){ let n = 0; D.rules.shop.forEach((k, i) => { const b = 1 << i; if((now & b) && !(P.bought & b)) setTimeout(() => Snd.play("buy", null, k), n++*140); else if(!(now & b) && P.bought & b && n++ === 0) Snd.play("sell"); }); if(n) P.quietDraw = performance.now()+300; } } P.money = a[22]; P.armor = a[23]; P.gear = a[24]; P.bought = a[26] || 0;
  const alive = !!(a[7] & 1), born = alive && !P.on && G.open; P.shield = !!(a[7] & 16);
  if(born) Object.assign(P, {fresh:true, rel:0, cool:0, cools:{}, draw:.25, drawDur:.5, aim:0, bloom:0, dead:0, back:0, killer:0, hurt:0, cr:0, sl:0, toss:0, qk:null, got:{}, gave:{}, streak:0}), aimOn = crouchOn = false, P.bornAt = now;
  if(P.fresh){ P.fresh = false; P.cur = prim ? 0 : sideG ? 1 : 2; P.prev = prim && sideG ? 1 : 2; }
  else if(prim && prim !== was[0]) equip(0); else if(sideG && sideG !== was[1] && (!prim || G.open)) equip(1); else if(!slotGun(P.cur)) equip(prim ? 0 : sideG ? 1 : 2);
  P.frag = a[13]; P.smoke = a[14]; P.hp = a[6]; P.prog = a[18];
  if(w === weapon()){ if(a[11] > 0 && P.rel <= 0 && a[11] > .25){ P.rel = a[11]; P.relDur = D.guns[w].reload; } else if(!a[11] && P.rel > 0 && P.rel < P.relDur - .6) P.rel = 0; }
  if(P.on && !alive){ P.dead = now; P.use = false; P.sl = 0; P.ln = peekOn = 0; P.look = 0; if(G.open) P.back = now+D.rules.open.back; if(buyOpen && !G.open) openBuy(false); } if(P.on !== alive) letUp(); P.on = alive;
  if(a[19] !== P.fix){ const again = P.fix >= 0 && P.fixRound === s.rd && !born; P.fix = a[19]; P.x = a[1]; P.y = a[2]; P.z = a[3]; P.vx = P.vy = P.vz = 0; if(!again){ P.yaw = a[4]; P.pitch = 0; P.kp = P.ky = 0; } P.fixRound = s.rd; }
  for(const e of s.e) if(e[0] > G.evNow){ G.evNow = e[0]; soon(e); }
}
function newRound(){
  buyOpen = false; G.loot.clear(); Object.assign(P, {fresh:true, prev:1, rel:0, cool:0, draw:0, aim:0, bloom:0, mags:{}, res:{}, cools:{}, sl:0, look:0, qk:null, streak:0, got:{}, gave:{}, dead:0, killer:0, hurt:0}); G.ten = G.solo1 = G.seenBomb = false; G.clutch = 0; G.pings = {}; el.killb.hidden = true; G.smokes.clear(); if(R) R.fx.clear(); for(const f of G.men){ f.dead = 0; f.rag = null; } Spec.id = 0;
}
/* guns and kits lying on the floor */
function takeLoot(l){ const old = G.loot, now = performance.now(); G.loot = new Map(l.map(([id, k, x, y, z, r]) => { const o = old.get(id) || {id, k:WK[k] || "kit", at:now, r}; o.p = [x, y, z]; if(!old.has(id) && old.on) Snd.play("gundrop", o.p); return [id, o]; })); G.loot.on = true; }
function cash(n){ const d = document.createElement("i"); d.textContent = (n > 0 ? "+$" : "−$") + abs(n); d.className = n > 0 ? "up" : "dn"; el.cashes.append(d); setTimeout(() => d.remove(), 2400); }
/* things about you are shown at once */
function soon(e){
  const id = G.me.id;
  if(e[1] === "hit" && e[2] === id && e[3] !== id){ const g = P.gave[e[3]] = P.gave[e[3]] || [0, 0]; g[0] += e[4]; g[1]++; if(weapon() === "knife") Snd.play("stab"); else Snd.play("hit", null, e[5]); mark(e[5], e[6]); }
  if(e[1] === "kill" && e[2] === id && e[3] !== id && G.by[e[3]] && !mate(G.by[e[3]])){ P.streak++; Snd.play("kill", null, P.streak); killed(G.by[e[3]], e[5]); }
  if(e[1] === "hit" && e[3] === id){ const g = P.got[e[2]] = P.got[e[2]] || [0, 0]; g[0] += e[4]; g[1]++; P.hurt = min(1, P.hurt + e[4]/45); P.shake = min(1, P.shake + e[4]/60); Snd.play("hurt"); buzz(35); if(e[2] && G.by[e[2]]) hurtFrom(G.by[e[2]]); }
  if(e[1] === "kill" && e[3] === id){ P.killer = e[2]; P.killW = e[4]; P.killH = e[5]; P.streak = 0; deathCard(); }
  if(e[1] === "back" && e[2] === id){ Snd.play("back"); el.death.hidden = true; }
  if(e[1] === "level" && e[2] === id) Snd.play("up");
}
/* everything else happens when its moment comes on this screen */
function happen(e){
  const k = e[1], F = R && world ? R.fx : null;
  if(k === "shot"){
    const f = G.by[e[2]], w = WK[e[3]], mine = G.me && e[2] === G.me.id; if(!f) return; f.kick = 1; f.shotAt = performance.now(); if(!F) return;
    const o = [e[4], e[5], e[6]], first = Spec.id === e[2]; if(!mine) Snd.play("shot", first ? null : o, w); if(first && w !== "knife"){ P.kick = 1; P.flash = .04; P.cycle = 0; }
    for(let i = 0; i < e[7].length; i += 4){ const q = [e[7][i], e[7][i+1], e[7][i+2]], d = [q[0]-o[0], q[1]-o[1], q[2]-o[2]], L = hypot(...d) || 1, u = d.map(v => v/L);
      if(e[7][i+3]) F.blood(q); else if(!mine && w !== "knife" && L < 88){ const h = {}; world.ray(o[0], o[1], o[2], u[0], u[1], u[2], L+.4, h); if(h.any) F.impact(q, h.n, h.mat); }
      if(!mine && w !== "knife"){ const m = first ? R.muzzle : R.muzzles[e[2]] || [o[0]+u[0]*.75+cos(f.yaw)*.1, o[1]-.1+u[1]*.75, o[2]+u[2]*.75+sin(f.yaw)*.1]; if(i % 12 === 0) F.tracer(m, q, first); if(i === 0 && !first) F.flash(m, u); if(i === 0 && !first && L > 4 && !(G.by[e[2]] && mate(G.by[e[2]]))) nearMiss(o, u, L); } }
  }
  else if(k === "hit"){ const f = G.by[e[3]]; if(f) f.flinch = 1; }
  else if(k === "kill"){ const f = G.by[e[3]], by = G.by[e[2]]; if(f && by){ const o = e[4] === "bomb" || by === f ? [0, 0] : [f.x-by.x, f.z-by.z]; f.push = [o[0], {awp:2.5, ssg:2.1, nova:2.7, xm:2.4, deagle:1.9, frag:3.2, knife:1.2}[e[4]] || 1.45, o[1]]; } feed(e); lastOne(); if(f) Snd.play("fall", at(e[3])); }
  else if(k === "take"){ const f = G.by[e[2]]; if(f && f !== G.me) Snd.play("draw", at(e[2])); }
  else if(k === "throw"){ Snd.play("throw", at(e[2])); const f = G.by[e[2]]; if(f && f.an) f.an.throwT = .24; }
  else if(k === "clink") Snd.play("clink", [e[2], e[3], e[4]]);
  else if(k === "boom"){ const p = [e[2], e[3], e[4]]; Snd.play("boom", p); if(F) F.boom(p); P.shake = max(P.shake, clamp(1.1 - hypot(cam.x-p[0], cam.z-p[2])/16, 0, 1)); }
  else if(k === "smoke") Snd.play("smoke", [e[2], e[3], e[4]]);
  else if(k === "reload"){ const f = G.by[e[2]]; if(f && f !== G.me){ f.rel = f.relDur = D.guns[f.gun].reload || 1; Snd.play("reload", at(e[2]), [f.gun, f.relDur]); } }
  else if(k === "back"){ const f = G.by[e[2]]; if(f){ f.rag = null; f.dead = 0; f.fresh = true; if(f !== G.me) Snd.play("back", [f.x, f.y+1, f.z]); } }
  else if(k === "level"){ const f = G.by[e[2]]; if(f && f !== G.me && G.ladder && e[3] >= G.ladder.length-1) note(f.name + " is on the knife"); }
  else if(k === "mark"){ const f = G.by[e[2]]; if(f && G.me && f.team === G.me.team && !G.solo){ G.pings[e[2]] = {p:[e[3], e[4], e[5]], foe:e[6], at:performance.now()}; Snd.play("ping"); } }
  else if(k === "planting"){ const f = G.by[e[2]]; if(S.bombMsg && f && G.me && f.team === G.me.team) note(f.name + " is planting"); }
  else if(k === "round" && G.open){ const M = D.rules.modes[G.mode]; big(M.name, {dm:"You come back after every death. Choose any gun.", snipe:"Snipers and pistols only. You come back after every death.", shot:"Shotguns only. You come back after every death.", race:"Every kill gives you the next gun. Finish with the knife."}[G.mode], 4600); }
  else if(k === "round"){ const a = G.me && G.me.team === e[3]; if(G.me) big(a ? "Attack" : "Defend", a ? "Plant the bomb at A or B" : "Don't let them plant the bomb", 4200); else big("Round " + e[2], "", 2500); }
  else if(k === "go") Snd.play("go");
  else if(k === "planted"){ Snd.play("armed", [G.bomb.p[0], G.bomb.p[1]+.3, G.bomb.p[2]]); if(S.bombMsg) big("Bomb planted at " + e[3], G.me ? G.me.team === G.att ? "Guard it until it blows" : "Get there and defuse it" : "", 3200); buzz(80); }
  else if(k === "drop"){ if(!G.me || G.me.team === G.att) note(name(e[2]) + " dropped the bomb", 0); }
  else if(k === "pick"){ if(!G.me || G.me.team === G.att) note(name(e[2]) + " has the bomb", 0); if(G.me && e[2] === G.me.id) big("You have the bomb", "Plant it at A or B", 2600); }
  else if(k === "defusing"){ if(S.bombMsg) note(name(e[2]) + " is defusing", 0); }
  else if(k === "defused") Snd.play("off", [G.bomb.p[0], G.bomb.p[1]+.3, G.bomb.p[2]]);
  else if(k === "blast"){ const p = [e[2], e[3], e[4]]; Snd.play("blast", p); if(F){ F.boom(p, 2.6); for(let i = 0; i < 6; i++) setTimeout(() => R && R.ready && F.boom([p[0]+rnd(-3, 3), p[1]+rnd(0, 2), p[2]+rnd(-3, 3)], 1.4), 60+i*70); } P.shake = 1; }
  else if(k === "end" && G.open){ const w = e[2], mine = G.me ? G.me.team === w : null, f = G.solo && G.men.find(q => q.team === w); Snd.play(w < 0 || mine === false ? "lose" : "win"); buyOpen = false; el.death.hidden = true; big(w < 0 ? "It's a draw" : G.solo ? mine ? "You win" : f ? f.name + " wins" : "" : (w ? "Orange" : "Blue") + " wins the match", e[3] === "time" ? "Time ran out" : e[3] === "left" ? "Everyone else left" : G.ladder ? "Finished the gun race" : `Reached ${G.need} kills`, 7000, w < 0 ? "" : G.solo ? mine ? "blu" : "org" : w ? "org" : "blu"); }
  else if(k === "end"){ G.hist.push(e[2]); const w = e[2], mine = G.me ? G.me.team === w : null, why = G.clutch > 1 && mine && P.on ? `Won alone against ${G.clutch}` : {wiped:"Everyone on the other team is out", defused:"The bomb was defused", exploded:"The bomb went off", left:"Everyone on the other team left", time:"Time ran out"}[e[3]]; Snd.play(mine === false ? "lose" : "win"); if(G.over){ const v = G.over[1]; big(v === null ? "It's a draw" : (v ? "Orange" : "Blue") + " wins the match", why, 7000, v === null ? "" : v ? "org" : "blu"); } else big((w ? "Orange" : "Blue") + " wins the round", e[4] ? "Half-time: teams swap sides" : why, e[4] ? 6500 : 4600, w ? "org" : "blu"); }
}
/* are they on your side, and which of the two colours are they? Alone, you're blue and everyone else is orange. */
const mate = f => !!G.me && f !== G.me && !G.solo && f.team === G.me.team, cidx = f => G.solo ? f === G.me ? 0 : 1 : f.team;
/* a bullet that passed close by cracks past your ear */
function nearMiss(o, u, L){ const rx = cam.x-o[0], ry = cam.y-o[1], rz = cam.z-o[2], t = rx*u[0]+ry*u[1]+rz*u[2]; if(t < 3 || t > L+.5) return; const p = [o[0]+u[0]*t, o[1]+u[1]*t, o[2]+u[2]*t], d = hypot(p[0]-cam.x, p[1]-cam.y, p[2]-cam.z); if(d < 2.4 && d > .15) Snd.play("whiz", p); }
/* the last one standing on your team */
function lastOne(){ if(G.open || !G.me || G.solo1 || G.phase === "end") return; const a = G.men.filter(f => f.alive && f.dead === 0 && f.hp > 0), us = a.filter(f => f.team === G.me.team), them = a.filter(f => f.team !== G.me.team); if(us.length === 1 && us[0] === G.me && P.on && them.length && G.men.filter(f => f.team === G.me.team).length > 1){ G.solo1 = true; G.clutch = them.length; Snd.play("last"); big("Last one alive", `1 v ${them.length}`, 2400); } }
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
  for(const a of s.f){ const f = G.by[a[0]]; if(!f) continue; const pw = f.prog || 0; if(a[18] > pw && a[18]-pw < .5) Snd.work(pw, a[18], f.team === G.att, at(a[0])); { const sl = !!(a[7]&8); if(sl && !f.slide && f !== G.me) Snd.play("slide", [f.x, f.y, f.z]); f.slide = sl; { const n = a[7]>>5&15; f.lean = n ? n/7-1 : 0; } f.shield = !!(a[7]&16); } f.hp = a[6]; const al = !!(a[7]&1); if(f.alive && !al) f.dead = .001; if(al) f.dead = 0; f.alive = al; f.crouch = !!(a[7]&2); f.gun = WK[a[8]]; f.mag = a[9]; f.res = a[10]; f.k = a[15]; f.d = a[16]; f.a = a[17]; f.prog = a[18]; f.prim = WK[a[12]]; f.side2 = WK[a[21]]; f.money = a[22]; f.armor = a[23]; f.gear = a[24]; }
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
  /* a slide: crouch while you're running forward */
  P.slCd = max(0, P.slCd-dt); { const sp = hypot(P.vx, P.vz), fw = sp ? (P.vx*sin(P.yaw)-P.vz*cos(P.yaw))/sp : 0; if(wantLow && !P.crWas && P.ground && P.slCd <= 0 && !P.busy && P.aim < .5 && fw > .55 && sp > D.rules.run*W.speed*.7 && G.phase !== "freeze"){ P.sl = SLIDE; P.slCd = SLIDE+.55; P.sdx = P.vx/sp; P.sdz = P.vz/sp; P.look = 0; Snd.play("slide"); } P.crWas = wantLow; if(P.sl > 0 && (P.busy || sp < 1.6 || Q.jump)) P.sl = 0; }
  /* peeking: your head goes to one side, as far as the wall beside you allows */
  { if(P.sl > 0 || Q.jump || !P.ground) peekOn = 0; const want = P.sl > 0 || !P.ground || P.busy ? 0 : c.lean, d = want || Math.sign(P.ln); let room = 1; if(d) room = clamp((world.ray(P.x, P.y+P.eye, P.z, cos(P.yaw)*d, 0, sin(P.yaw)*d, .9)-.2)/D.rules.lean, 0, 1); P.ln += clamp(want*room-P.ln, -dt*6.5, dt*6.5); if(P.ln*d > room) P.ln = room*d; }
  P.sl = max(0, P.sl-dt); P.slK += ((P.sl > 0 ? 1 : 0)-P.slK)*min(1, dt*(P.sl > 0 ? 16 : 8));
  const cr = clamp(P.cr + (wantLow || P.sl > 0 ? dt*(P.sl > 0 ? 10 : 7) : -dt*6), 0, 1); if(cr < P.cr){ const h = HIGH - (HIGH-LOW)*cr; if(!world.touching(P.x, P.y+.05, P.z, R0-.02, h).length) P.cr = cr; }else P.cr = cr; hi = HIGH - (HIGH-LOW)*P.cr;
  let mx = c.mx, my = c.my; const m = hypot(mx, my); if(m > 1){ mx /= m; my /= m; } if(P.busy || G.phase === "freeze") mx = my = 0;
  const top = D.rules.run * W.speed * (P.cr > .5 ? .46 : c.walk ? .5 : 1) * mix(1, .6, P.aim) * mix(1, .7, abs(P.ln)), s = sin(P.yaw), k = cos(P.yaw);
  const tx = (k*mx + s*my)*top, tz = (s*mx - k*my)*top, a = min(1, dt*(P.ground ? m > .05 ? 12 : 16 : 2.2));
  if(P.sl > 0 && P.ground){ const f = D.rules.run*mix(.86, 1.46, Math.pow(P.sl/SLIDE, .8)), st = (k*mx)*dt*1.5, dx = P.sdx+k*st, dz = P.sdz+s*st, l = hypot(dx, dz); P.sdx = dx/l; P.sdz = dz/l; const e = min(1, dt*14); P.vx += (P.sdx*f-P.vx)*e; P.vz += (P.sdz*f-P.vz)*e; }
  else{ P.vx += (tx-P.vx)*a; P.vz += (tz-P.vz)*a; }
  if(Q.jump) P.jb = .12; Q.jump = false; P.jb -= dt; if(P.ground && P.jb > 0 && !P.busy && G.phase !== "freeze"){ P.vy = JUMP; P.ground = false; P.jb = 0; }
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
  function land(){ if(!P.ground && P.vy < -4){ Snd.play("land", null, clamp(-P.vy/7, .6, 1.4)); P.dip = clamp(-P.vy*.011, 0, .11); } }
  P.lift *= Math.exp(-dt*14); P.dip *= Math.exp(-dt*9); P.eye = mix(EYE, EYE_LOW, P.cr); const sp = hypot(P.vx, P.vz); P.speed = sp; if(P.ground && sp > .4 && P.sl <= 0){ P.walk += dt*sp*PI/FAnim.stepLen(sp); if(P.walk - P.stepAt > PI){ P.stepAt = P.walk; if(sp > 3.1) Snd.play("step", null, .55); } }
}
const pending = w => O.q.reduce((n, e) => n + (e[1] === "shot" && e[2] === w ? 1 : 0), 0);
const magNow = (w = weapon()) => w === "knife" ? 1 : max(0, (P.mags[w] ?? D.guns[w].mag) - pending(w));
const aimDir = (yaw, pitch) => { const c = cos(pitch); return [sin(yaw)*c, sin(pitch), -cos(yaw)*c]; };
const eyeOf = () => { const l = P.ln*D.rules.lean; return [P.x+cos(P.yaw)*l, P.y + P.eye - .06*abs(P.ln), P.z+sin(P.yaw)*l]; };
function equip(i, quick = 0){ const now = performance.now()/1000; Snd.hush(); P.cools[weapon()] = now+P.cool; P.prev = P.cur; P.cur = i; P.cool = max(0, (P.cools[weapon()] || 0)-now); P.rel = 0; P.draw = P.drawDur = quick || D.rules.swap; P.aim = 0; P.bloom = 0; P.look = 0; P.tap = 0; if(!(P.quietDraw > performance.now())) Snd.play("draw", null, weapon()); aimOn = false; }
function pick(i){ P.qk = null; if(i === P.cur || P.busy || !slotGun(i)) return; equip(i); }
/* one quick swing of the knife, then back to the gun you had */
function melee(){ if(!P.on || P.busy || P.qk || G.phase === "freeze" || P.toss > 0) return; if(P.cur === 2){ P.tap = .2; return; } const back = P.cur; equip(2, .13); P.qk = {back, t:0, hit:false}; }
function inspect(){ if(P.on && !P.busy && P.rel <= 0 && P.draw <= 0 && P.aim < .1 && !(P.look > 0) && P.toss <= 0) P.look = .001; }
/* points at what you're looking at, for your team */
function pingSpot(){ if(!P.on || G.solo || !G.me || performance.now() < (P.pingAt || 0)) return; P.pingAt = performance.now()+850; const o = eyeOf(), d = aimDir(P.yaw+P.ky, P.pitch+P.kp), t = min(world.ray(...o, ...d, 90), 90), m = inLine(o, d, t), q = (m || t)-.05; order("mark", [o[0]+d[0]*q, o[1]+d[1]*q, o[2]+d[2]*q].map(r2), m ? 1 : 0); send(true); }
function nextGun(d){ for(let k = 1; k < 3; k++){ const i = (P.cur + d*k + 6) % 3; if(slotGun(i)) return pick(i); } }
/* let go of what you're holding (the bomb, if it's just the knife) */
function dropHeld(){ if(P.busy) return; const w = weapon(); if(w === "knife"){ order("dropb", 0); return; } order("drop", w); send(true); }
function reload(){ const w = weapon(); if(w === "knife" || P.rel > 0 || P.draw > 0 || magNow(w) >= D.guns[w].mag || !(P.res[w] ?? 1) || G.phase === "freeze") return; order("reload", 0); P.rel = P.relDur = D.guns[w].reload; aimOn = false; P.look = 0; Snd.play("reload", null, [w, P.relDur]); }
function toss(kind){ if((kind === "frag" ? P.frag : P.smoke) <= 0 || P.toss > 0 || P.busy || G.phase === "freeze") return; if(kind === "frag") P.frag--; else P.smoke--; P.toss = 1; P.tossK = kind; P.tossed = false; aimOn = false; P.look = 0; Snd.play("pin"); }
/* it leaves your hand when the arm comes over, toward wherever you're looking by then */
function letGo(){ P.tossed = true; order("throw", P.tossK, eyeOf().map(r2), aimDir(P.yaw, P.pitch).map(r4)); Snd.play("throw"); send(true); }
let fireWas = false, aimOn = false, peekOn = 0, mustLift = false, upAt = 0;
/* knocked out or just back: let go of the trigger. Nothing fires again until you press it again */
function letUp(){ held.fire = held.aim = false; touch.fire = touch.fire2 = touch.aimb = null; aimOn = fireWas = false; P.tap = Help.held = 0; mustLift = true; upAt = performance.now(); for(const b of document.querySelectorAll("#t-fire,#t-fire2,#t-aim")) b.classList.remove("on"); }
function gunplay(dt, c){
  const w = weapon(), W = D.guns[w]; P.cool = max(-.1, P.cool-dt); P.draw = max(0, P.draw-dt); if(P.rel > 0) P.rel = max(0, P.rel-dt); if(P.toss > 0){ P.toss = max(0, P.toss-dt/.62); if(!P.tossed && P.toss < .5) letGo(); } P.stab = max(0, P.stab-dt*3); P.cycle = min(1, P.cycle + dt*(W.bolt ? w === "ssg" ? 1.02 : .85 : 1.7)); P.flash -= dt; P.kick *= Math.exp(-dt*(W.bolt || W.tube ? 7 : 15)); P.bloom = max(0, P.bloom - dt*(W.auto ? 5.5 : 3.4));
  const want = c.aim && P.rel <= 0 && w !== "knife" && !P.busy && P.toss < .2 && P.draw <= 0 && !(W.bolt && P.cycle < .75 && P.cool > 0) ? 1 : 0; P.aim += clamp(want-P.aim, -dt*7, dt*(W.scope ? w === "ssg" ? 5.4 : 4.5 : 6.5)); if(P.look > 0){ P.look += dt/3.1; if(P.look >= 1 || c.aim || c.fire || P.sl > 0) P.look = 0; }
  const F = feel(), back = Math.exp(-dt*F.back); { const v = clamp(P.speed/D.rules.run, 0, 1); P.mv = max(v, (P.mv||0)-dt*F.calm); } P.kp *= back; P.ky *= back;
  if(c.fire && !fireWas) P.tap = .14; else P.tap = max(0, P.tap-dt); fireWas = c.fire; const fresh = P.tap > 0, go = c.fire || fresh;
  if(P.qk){ P.qk.t += dt; if(!P.qk.hit && P.draw <= 0 && P.cool <= 0){ P.qk.hit = true; P.tap = .1; } else if(P.qk.hit && P.qk.t > .48 || P.qk.t > 1){ const b = P.qk.back; P.qk = null; if(slotGun(b)) equip(b, .34); return; } else return; if(!P.qk) return; }
  if(!c.fire) P.dry = false; if(!go && !P.qk || G.phase === "freeze" || P.busy || P.draw > 0 || P.cool > 0 || P.toss > .22) return; if(!W.auto && !fresh && !c.auto) return; P.tap = 0;
  if(P.rel > 0) return; if(w !== "knife" && magNow(w) <= 0){ if(!P.dry){ P.dry = true; Snd.play("click"); reload(); if(!(P.res[w] ?? 1)) pick(P.cur === 0 && P.side ? 1 : 2); } return; }
  const o = eyeOf(), move = P.mv, base = P.aim > .85 ? (W.aimed ?? W.spread*(W.pellets ? .85 : .3)) : W.spread, sp = (base*F.spread + W.move*F.move*move*move*(P.aim > .85 ? .6 : 1) + (P.ground ? 0 : .07) + (W.auto ? .0016*P.bloom : .002*P.bloom)*F.bloom)*(P.cr > .5 && P.sl <= 0 ? .75 : 1) + (P.sl > 0 ? .012 : 0), dirs = [];
  for(let i = 0; i < (W.pellets || 1); i++){ const a = rnd(0, 2*PI), r = sp*Math.sqrt(Math.random()); dirs.push(aimDir(P.yaw+P.ky+cos(a)*r, P.pitch+P.kp+sin(a)*r).map(r4)); }
  P.cool = max(P.cool, -dt) + 1/W.rate; order("shot", w, o.map(r2), dirs); Snd.play("shot", null, w); buzz(w === "knife" ? 8 : 12); if(usePad && S.rumble) Pad.buzz(w === "knife" ? .15 : {awp:1, ssg:.9, nova:1, xm:.9, deagle:.8, ak47:.45, lmg:.5}[w] || .3, .4, W.bolt || W.tube ? 160 : 60);
  if(w === "knife") P.stab = 1; else{ P.kick = 1; P.flash = .04; P.cycle = 0; P.bloom = min(12, P.bloom+1); const n = P.bloom, up = F.kick*W.kick*(.0085 + min(n, 7)*.0011)*(P.aim > .85 ? .75 : 1)*(P.cr > .5 ? .8 : 1); P.kp += up; P.ky += F.side*W.kick*.0042*(n > 5 ? sin(n*.9+P.shots*.31)*2 : rnd(-1, 1)); P.pitch += up*.28; P.shots = (P.shots||0)+1; if(W.bolt || W.pump) Snd.play("bolt", null, w); { const left = magNow(w), few = W.mag*.25; if(left < few && W.mag > 5) Snd.play("low", null, 1-left/few); }
    if(R && world) for(let i = 0; i < dirs.length; i++){ const d = dirs[i], h = {}, t = world.ray(...o, ...d, 90, h), e = [o[0]+d[0]*t, o[1]+d[1]*t, o[2]+d[2]*t], man = t < 90 && inLine(o, d, t); if(!man && h.any) R.fx.impact(e, h.n, h.mat); if(i % 3 === 0 && !W.scope) R.fx.tracer(R.muzzle, man ? [o[0]+d[0]*man, o[1]+d[1]*man, o[2]+d[2]*man] : e, true); } if(R){ if(!W.quiet) R.fx.light([...R.muzzle], [9,6,3], 7, .05); if(R.fx.shell && !W.bolt && !W.pump) R.fx.shell(W.tube ? 1 : 0); } }
  send(true);
}
/* is an enemy on this line? (distance or 0). Used for aim help and to skip a wall mark behind them */
function inLine(o, d, far, wide = 0){ let best = 0; const a = d[0]*d[0]+d[2]*d[2]; for(const f of G.men){ if(!f.alive || !G.me || f.team === G.me.team) continue; const L = (f.ln||0)*D.rules.lean*.6, rx = o[0]-f.x-cos(f.yaw)*L, rz = o[2]-f.z-sin(f.yaw)*L, b = rx*d[0]+rz*d[2], r = .34+wide, q = b*b-a*(rx*rx+rz*rz-r*r); if(q < 0) continue; const t = (-b-Math.sqrt(q))/a, y = o[1]+d[1]*t-f.y; if(t > 0 && t < far && y > -.05-wide && y < (f.crouch ? LOW : HIGH)+wide && (!best || t < best)) best = t; } return best; }
/* phones get a hand: the view slows on an enemy and follows them a little, and the gun can fire by itself */
const Help = {on:0, held:0};
function aimHelp(dt, c){
  Help.on = 0; c.auto = false; const thumbs = usePad ? S.padHelp : isTouch && !useMouse && S.help; if(!usePad && (!isTouch || useMouse) || !G.me || weapon() === "knife") return; const o = eyeOf(); let best = null, bd = (G.me.easy ? .15 : .11) + P.aim*.02;
  if(thumbs) for(const f of G.men){ if(!f.alive || f.team === G.me.team) continue; const tl = (f.ln||0)*D.rules.lean*.85, tx = f.x+cos(f.yaw)*tl, tz = f.z+sin(f.yaw)*tl, dx = tx-o[0], dz = tz-o[2], L = hypot(dx, dz); if(L > 50 || L < .5) continue; const h = f.crouch ? LOW : HIGH, ty = f.y+h*.72-o[1], dy = Math.atan2(sin(Math.atan2(dx, -dz)-P.yaw), cos(Math.atan2(dx, -dz)-P.yaw)), dp = Math.atan2(ty, L)-P.pitch, off = hypot(dy, dp*.8); if(off < bd + .3/L && world.clear(o[0], o[1], o[2], tx, f.y+h*.8, tz) && !inSmoke(o, [tx, f.y+1, tz])){ bd = off; best = {dy, dp, L}; } }
  if(best){ Help.on = 1; const busy = touch.look || touch.move || c.fire || usePad && hypot(Pad.lx, Pad.ly, Pad.rx, Pad.ry) > .1 ? 1 : 0, k = min(1, dt*(c.fire || P.aim > .5 ? 5.5 : 3.2)*(G.me.easy ? 1.45 : 1))*busy; P.yaw += best.dy*k; P.pitch += best.dp*k*.7; }
  if(S.auto && !usePad && performance.now()-upAt > 700 && G.phase !== "freeze" && P.rel <= 0){ const d = aimDir(P.yaw+P.ky, P.pitch+P.kp), t = inLine(o, d, world.ray(...o, ...d, 60), .04); const Wg = D.guns[weapon()], far = Wg.tube ? 15 : Wg.kind === "SMG" ? 35 : Wg.slot === 1 ? weapon() === "deagle" ? 40 : 32 : 60; const ok = t && t < far && !(Wg.scope && P.aim < .9) && !inSmoke(o, [o[0]+d[0]*t, o[1]+d[1]*t, o[2]+d[2]*t]); Help.held = ok ? Help.held+dt : 0; if(Help.held > .09){ c.fire = true; c.auto = true; } }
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
const canPick = () => !!G && !!G.me && G.open && !G.ladder && G.phase !== "end";
function canBuy(){ if(!G || !G.me || !P.on || G.open) return false; if(G.phase === "freeze") return true; if(G.phase !== "live" || D.rules.live-G.clock > D.rules.buyLive) return false; return D.maps[G.map].spawn[G.me.team === G.att ? "att" : "def"].some(q => hypot(P.x-q[0], P.z-q[1]) < D.rules.buyNear); }

/* ======================================================================
   CONTROLS: mouse and keys, or fingers
   ====================================================================== */
const held = {}, touch = {move:null, look:null, fire:null, fire2:null, use:null, aimb:null, crb:null, peekL:null, peekR:null};
let isTouch = matchMedia("(pointer:coarse)").matches, useMouse = !isTouch, usePad = false, padWalk = false, side = false, vw = 1, vh = 1, EDIT = null, locked = false, menuOpen = false, buyOpen = false, crouchOn = false, boardOn = false;
const on = () => document.body.classList.contains("playing"), root = $("#play"), cv = $("#fv");
const spot = e => side ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY], buzz = ms => { if(isTouch && window.Juice && Juice.hapticsEnabled()) try{ navigator.vibrate(ms); }catch(e){} };
const actOf = c => Object.keys(KEYS).find(a => keyOf(a) === c);
let binding = null;
function press(c){
  if(binding && !binding.startsWith("pad:")){ if(c !== "Escape"){ for(const a in KEYS) if(keyOf(a) === c && a !== binding) S.keys[a] = keyOf(binding); S.keys[binding] = c; if(c.startsWith("Control")) S.fs = true; save(); } binding = null; drawMenu(); return true; }
  if(buyOpen && !menuOpen){ if(/^Digit[1-9]$/.test(c)){ shopKey(c); return true; } if(c === "Escape" || c === "Backspace"){ if(buyCol >= 0){ buyCol = -1; buyKey = ""; buyMenu(); } else openBuy(false); return true; } }   // the number keys only buy while the shop is open
  const a = actOf(c); if(!a) return false; held[a] = true; if(!G || menuOpen) return true; if(usePad) padMode(false); return doAct(a);
}
const peek = d => { peekOn = peekOn === d ? 0 : d; };
/* one of the actions in KEYS, whichever way it was asked for */
function doAct(a){
  if(a === "score") boardOn = true;
  if(a === "buy") openBuy(!buyOpen);
  if(P.on && a === "aim" && S.kAim === "tap" && !usePad) aimOn = !aimOn; if(P.on && a === "crouch" && S.kCrouch === "tap" && !usePad) crouchOn = !crouchOn;
  if(P.on && S.kPeek === "tap" && (a === "peekL" || a === "peekR")) peek(a === "peekL" ? -1 : 1);
  if(!P.on){ if(a === "fire" || a === "jump") Spec.next(); return true; }
  if(a === "jump"){ Q.jump = true; if(S.kCrouch === "tap") crouchOn = false; } if(a === "melee") melee(); if(a === "look") inspect(); if(a === "ping") pingSpot(); if(a === "reload") reload(); if(a === "one") pick(0); if(a === "two") pick(1); if(a === "three") pick(2); if(a === "last") pick(P.prev); if(a === "frag") toss("frag"); if(a === "smoke") toss("smoke"); if(a === "drop") dropHeld(); if(a === "dropb") order("dropb", 0); if(a === "use") grab(); return true;
}
const free = c => { const a = actOf(c); if(a){ held[a] = false; if(a === "score") boardOn = false; } };
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
addEventListener("keydown", e => { if(!on() || typing(e)) return; if(e.code === "Escape" && !binding){ if(buyOpen) press("Escape"); else if(!locked){ if(menuOpen) menuBack(); else menu(true); } else document.exitPointerLock(); return; } if(e.code.startsWith("Control") && !menuOpen) guard(true); if(locked && e.ctrlKey) e.preventDefault(); if(e.repeat && !binding){ if(actOf(e.code) || ["Space", "Tab"].includes(e.code)) e.preventDefault(); return; } if(press(e.code) || ["Space", "Tab"].includes(e.code)) e.preventDefault(); });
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
function lock(n = 0){ if(isTouch && !useMouse || !cv.requestPointerLock) return; try{ let p; try{ p = cv.requestPointerLock({unadjustedMovement:true}); }catch(e){ p = cv.requestPointerLock(); } if(p && p.catch) p.catch(er => { if(er.name === "NotSupportedError"){ const q = cv.requestPointerLock(); if(q && q.catch) q.catch(() => {}); } else if(n < 6) setTimeout(() => { if(on() && !menuOpen && !buyOpen && !locked) lock(n+1); }, 300); }); }catch(e){} if(!n) goFull(); }   // just after Esc, browsers refuse for a second
document.addEventListener("pointerlockchange", () => { locked = document.pointerLockElement === cv; if(locked) menu(false); else if(on() && G && !EDIT && useMouse && !usePad && !buyOpen) menu(true); });
document.addEventListener("mousemove", e => { if(!locked || abs(e.movementX) > 600) return; look[0] += e.movementX*.0021*S.sens; look[1] -= e.movementY*.0021*S.sens*(S.invert ? -1 : 1); });

const goTouch = () => { if(usePad) padMode(false); if(!isTouch){ isTouch = true; resize(); } useMouse = false; root.classList.add("touch"); Snd.wake(); };
const stickR = () => S.stick === "fixed" ? placeOf("stickb").d*.44 : S.stickR;
const mk = t => { const [x, y] = spot(t); return {id:t.identifier, ox:x, oy:y, x, y}; };
const drag = (s, t) => { const [x, y] = spot(t), k = .0046*S.touch*(Help.on ? .55 : 1)*mix(1, .62, P.aim)*(D.guns[weapon()].scope ? mix(1, .5*S.scopeS, P.aim) : mix(1, S.aimS, P.aim)); look[0] += (x-s.x)*k; look[1] -= (y-s.y)*k*(S.invert ? -1 : 1); s.x = x; s.y = y; };
/* Every finger has one job: the stick, looking around, or the button it went down on. Each touch message also lists all the fingers
   still on the glass, so a finger whose goodbye never arrived is let go here instead of holding its job for the rest of the match. */
const LET = {};
function letGoOf(k){ if(!touch[k]) return; touch[k] = null; if(LET[k]) LET[k](); }
const allUp = () => { for(const k in touch) letGoOf(k); };
function tidy(e){ for(const k in touch) if(touch[k]){ let here = false; for(const t of e.touches) if(t.identifier === touch[k].id) here = true; if(!here) letGoOf(k); } }
/* a finger on the open screen: the stick on the left, looking on the right. One that lost its job (the screen turned, you came back) gets a new one as soon as it moves. */
function give(t){ for(const k in touch) if(touch[k] && touch[k].id === t.identifier) return; if(spot(t)[0] < vw*.42 && !touch.move){ touch.move = mk(t); if(S.stick === "fixed"){ const p = placeOf("stickb"); touch.move.ox = p.x; touch.move.oy = p.y; } } else if(!touch.look) touch.look = mk(t); }
cv.addEventListener("touchstart", e => { e.preventDefault(); goTouch(); if(EDIT) return; tidy(e); for(const t of e.changedTouches){ if(!P.on && G) Spec.next(); else give(t); } }, {passive:false});
cv.addEventListener("touchmove", e => { e.preventDefault(); if(EDIT) return; for(const t of e.changedTouches){ if(P.on) give(t); const m = touch.move; if(m && m.id === t.identifier){ [m.x, m.y] = spot(t); const dx = m.x-m.ox, dy = m.y-m.oy, d = hypot(dx, dy); const far = stickR()*1.4; if(d > far && S.stick === "follow"){ m.ox = m.x-dx/d*far; m.oy = m.y-dy/d*far; } } else if(touch.look && touch.look.id === t.identifier) drag(touch.look, t); } }, {passive:false});
/* Full screen and turning the screen make a phone drop every finger on it, so that waits until the last one is lifted. */
let fingers = 0, tookAt = -1e9; const count = e => { fingers = e.touches.length; };
const lift = e => { tidy(e); if(S.gyro !== "off" && !Phone.on && !Phone.refused) Phone.start(); };
root.addEventListener("touchstart", count, {capture:true, passive:true});
root.addEventListener("touchend", e => { count(e); if(!fingers && on() && !EDIT && !menuOpen) full(); }, {capture:true, passive:true});
/* three fingers at once is a screenshot on many phones: the phone takes all of them away from the game */
root.addEventListener("touchcancel", e => { const now = performance.now(); if(fingers > 2 && on() && !EDIT && !document.hidden && now-tookAt > 45000){ tookAt = now; note("Your phone took those touches. Turn off the three-finger screenshot in its settings", 6000); } count(e); }, {capture:true, passive:true});
cv.addEventListener("touchend", lift); cv.addEventListener("touchcancel", lift); document.addEventListener("visibilitychange", () => { if(document.hidden) allUp(); });
/* a button you can hold, and keep turning with the same thumb */
function holdBtn(el, key, down, up){ LET[key] = () => { el.classList.remove("on"); if(up) up(); }; el.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); goTouch(); if(EDIT) return; tidy(e); if(touch[key]) return; touch[key] = mk(e.changedTouches[0]); el.classList.add("on"); if(down) down(); }, {passive:false}); el.addEventListener("touchmove", e => { e.preventDefault(); for(const t of e.changedTouches) if(touch[key] && touch[key].id === t.identifier && key !== "use") drag(touch[key], t); }, {passive:false}); el.addEventListener("touchend", tidy); el.addEventListener("touchcancel", tidy); }
function tapBtn(el, fn){ el.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); goTouch(); if(!EDIT) fn(); }, {passive:false}); el.addEventListener("click", e => { e.preventDefault(); if(!EDIT) fn(); }); }
function controls(){
  const c = {mx:0, my:0, lean:0, fire:false, aim:false, crouch:false, walk:false, use:false}; if(menuOpen && !isTouch) return c; if(buyOpen && !isTouch) held.fire = held.aim = false;
  c.mx = (held.right ? 1 : 0) - (held.left ? 1 : 0); c.my = (held.fwd ? 1 : 0) - (held.back ? 1 : 0); c.lean = clamp((S.kPeek === "tap" ? 0 : (held.peekR ? 1 : 0)-(held.peekL ? 1 : 0))+peekOn, -1, 1); c.fire = !!held.fire && (locked || fallback) || !!touch.fire || !!touch.fire2; c.aim = !!held.aim && S.kAim !== "tap" || aimOn; c.crouch = !!held.crouch && S.kCrouch !== "tap" || crouchOn; c.walk = !!held.walk; c.use = !!held.use || !!touch.use;
  if(usePad && !menuOpen && !buyOpen){ const N = a => Pad.now[padOf(a)], l = hypot(Pad.lx, Pad.ly); const slow = l > 0 && l < .55, q = slow ? 1/.55 : 1; c.mx += Pad.lx*q; c.my -= Pad.ly*q; if(slow || padWalk) c.walk = true; c.fire = c.fire || N("fire"); if(S.padAim === "hold" && N("aim")) c.aim = true; if(S.padCr === "hold" && N("crouch")) c.crouch = true; if(N("use") || N("reload") && (useful() || P.busy)) c.use = true; }
  const m = touch.move; if(m){ const R1 = stickR(), dx = (m.x-m.ox)/R1, dy = (m.y-m.oy)/R1, d = hypot(dx, dy); if(d > .16){ const k = min(1, d)/d; c.mx += dx*k; c.my -= dy*k; if(d < .62) c.walk = true; } } return c;
}

/* ---------- the controller ---------- */
function padMode(v){ if(usePad === v) return; usePad = v; if(v){ for(const k in held) held[k] = false; Hid.again(); } else padWalk = false; resize(); buyKey = ""; }
function padFrame(dt){
  const hit = Pad.poll(S.padDead); if(binding && binding.startsWith("pad:")){ for(let i = 0; i < 16; i++) if(Pad.down(i)){ const a = binding.slice(4), old = padOf(a); for(const b in PADS) if(b !== a && padOf(b) === i) S.pads[b] = old; S.pads[a] = i; binding = null; save(); drawMenu(); break; } return; }
  /* some phones list their fingerprint reader as a controller, so on a touch screen only a pressed button counts */
  if(hit && !usePad && (!isTouch || useMouse || !fingers && Pad.now.some((v, i) => v && !Pad.was[i]))) padMode(true); if(!usePad) return; const D1 = a => Pad.down(padOf(a));
  if(menuOpen || buyOpen){ padMenu(dt); return; } if(!on() || !G) return;
  if(D1("menu")){ menu(true); return; } boardOn = !!Pad.now[padOf("score")]; if(D1("buy")) openBuy(true);
  if(!P.on){ if(D1("fire") || D1("jump")) Spec.next(); return; }
  /* while you aim, clicking a stick peeks to that side */
  const sights = P.aim > .5; if(!sights && padPeek){ peekOn = 0; padPeek = false; } if(sights && (D1("walk") || D1("three"))){ peek(D1("walk") ? -1 : 1); padPeek = true; }
  for(const a of ["last", "frag", "smoke", "three", "drop", "dropb"]) if(D1(a) && !(sights && a === "three")) doAct(a); if(D1("jump")){ Q.jump = true; crouchOn = false; } if(D1("crouch") && S.padCr === "tap") crouchOn = !crouchOn; if(D1("aim") && S.padAim === "tap") aimOn = !aimOn; if(D1("walk") && !sights) padWalk = !padWalk; if(D1("use")) grab(); if(D1("reload")){ if(useful()) ; else if(atFeet()) grab(); else reload(); }
}
/* moving around menus and the shop with the stick or D-pad: always to the nearest thing in that direction */
let padAt = 0, padPeek = false;
function padMenu(dt){
  const box = menuOpen ? el.menu : el.buy, all = [...box.querySelectorAll("button,input,select")].filter(e => e.offsetParent), now = performance.now(); if(Pad.down(1) || Pad.down(padOf("menu")) || buyOpen && Pad.down(padOf("buy")) && !Pad.now[13] && !Pad.now[14] && !Pad.now[15] && padOf("buy") !== 12){ if(menuOpen) menuBack(); else openBuy(false); return; }
  if(menuOpen && page === "set" && (Pad.down(4) || Pad.down(5))){ const i = TABS.findIndex(t => t[0] === tab); tab = TABS[(i+(Pad.down(5) ? 1 : -1)+TABS.length) % TABS.length][0]; drawMenu(); const t = el.menu.querySelector(".stn .on"); if(t) t.focus(); return; }
  if(!all.length) return; let cur = document.activeElement; if(!all.includes(cur)){ cur = all.find(e => e.matches(".qb,.go")) || all[0]; cur.focus(); } cur.classList.add("pf"); for(const e of box.querySelectorAll(".pf")) if(e !== cur) e.classList.remove("pf");
  if(Pad.down(0)){ if(cur.type === "checkbox" || cur.tagName === "BUTTON") cur.click(); else if(cur.tagName === "SELECT"){ cur.selectedIndex = (cur.selectedIndex+1) % cur.options.length; cur.dispatchEvent(new Event("input", {bubbles:true})); } return; }
  const x = (Pad.now[15] ? 1 : 0)-(Pad.now[14] ? 1 : 0) || (abs(Pad.lx) > .6 ? Math.sign(Pad.lx) : 0), y = (Pad.now[13] ? 1 : 0)-(Pad.now[12] ? 1 : 0) || (abs(Pad.ly) > .6 ? Math.sign(Pad.ly) : 0); if(!x && !y){ padAt = 0; return; } if(now < padAt) return; padAt = now + (padAt ? 130 : 330);
  if(x && cur.type === "range"){ cur.value = +cur.value + x*(+cur.step || 1); cur.dispatchEvent(new Event("input", {bubbles:true})); padAt = now+70; return; }
  const c = e => { const b = e.getBoundingClientRect(); return side ? [b.top+b.height/2, -(b.left+b.width/2)] : [b.left+b.width/2, b.top+b.height/2]; }, a = c(cur); let best = null, bd = 1e9; for(const e of all){ if(e === cur) continue; const q = c(e), dx = q[0]-a[0], dy = q[1]-a[1], f = y ? dy*y : dx*x, o = y ? abs(dx) : abs(dy); if(f < 6) continue; const d = f+o*2.2; if(d < bd){ bd = d; best = e; } } if(best){ best.focus(); best.scrollIntoView({block:"nearest"}); }
}
function gyroOn(){ if(S.gyro === "off"){ Phone.stop(); return; } if(!Phone.mustAsk() || Phone.asked || !Phone.apple) Phone.start(); Hid.again(); }

/* full screen and sideways, as in Circle Royale */
const probe = document.createElement("div"); probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)"; document.body.append(probe);
let scaleK = 1, slow = 0, fxTop = 2, hot = 0;
function resize(){
  const W = innerWidth, H = innerHeight, t = isTouch && H > W && (on() || !!EDIT); if(t !== side){ side = t; allUp(); } vw = side ? H : W; vh = side ? W : H;
  root.classList.toggle("side", side); root.classList.toggle("lite", lowGfx()); root.classList.toggle("short", vh <= 460); root.classList.toggle("touch", isTouch && !useMouse && !usePad); Phone.side = side; root.style.setProperty("--see", S.see); root.style.width = side ? vw + "px" : ""; root.style.height = side ? vh + "px" : "";
  const c = getComputedStyle(probe), [a, b, d, e] = ["Top", "Right", "Bottom", "Left"].map(k => parseFloat(c["padding"+k]) || 0), q = side ? {l:a, t:b, r:d, b:e} : {l:e, t:a, r:b, b:d}; for(const k in q) root.style.setProperty("--i"+k, q[k] + "px");
  dots(); placeAll();
}
const dots = () => { if(R) R.resize(vw*dprNow(), vh*dprNow()); };
const dprNow = () => min(devicePixelRatio || 1, S.gfx === "low" ? 1 : lowGfx() ? 1.6 : 2)*scaleK;
addEventListener("resize", resize);
let turned = false; document.addEventListener("fullscreenchange", () => { if(!document.fullscreenElement) turned = false; });
async function full(){ if(!isTouch) return; if(window.AndroidApp){ AndroidApp.play(true); return; } try{ if(!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); else if(turned) return; }catch(e){} turned = !!document.fullscreenElement; try{ const p = screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape"); if(p && p.catch) p.catch(() => {}); }catch(e){} }

/* ---------- the touch buttons, and moving them ---------- */
const BTN = {fire:["Fire", 84, "r", 96, "b", 84], fire2:["Fire", 56, "l", 60, "t", 138], aim:["Aim", 60, "r", 186, "b", 62], jump:["Jump", 58, "r", 38, "b", 176], crouch:["Crouch", 54, "r", 46, "b", 30], reload:["Reload", 52, "r", 168, "b", 134], frag:["Grenade", 48, "r", 104, "b", 176], smoke:["Smoke", 48, "r", 38, "b", 240], stickb:["Move", 118, "l", 104, "b", 96], swap:["Swap", 52, "r", 254, "b", 40], drop:["Drop", 44, "r", 236, "b", 108], peekL:["Peek", 48, "l", 122, "t", 138], peekR:["Peek", 48, "l", 180, "t", 138], mini:["Mini map", 98, "l", 60, "t", 57], use:["Plant", 78, "c", 0, "b", 128]};
function placeOf(id){ const b = BTN[id], s = S.lay[id], g = parseFloat(getComputedStyle(root).getPropertyValue(b[2] === "l" ? "--il" : "--ir")) || 0, k = vh < 340 ? .86 : 1; const z = s && s.s || 1; if(s && s.x != null) return {x:clamp(s.x*vw, 24, vw-24), y:clamp(s.y*vh, 24, vh-24), d:b[1]*z}; return {x:b[2] === "r" ? vw-g-b[3]*k : b[2] === "l" ? g+b[3] : vw/2, y:b[4] === "b" ? vh-b[5]*k : b[5]*k, d:b[1]*k*z}; }
const btnOf = id => id === "mini" ? $("#mini") : $("#t-"+id), seeOf = id => (S.lay[id] || {}).o ?? (id === "mini" ? 1 : S.see);
function placeAll(){ for(const id in BTN){ const el = btnOf(id), p = placeOf(id); if(id === "mini" && !EDIT && !root.classList.contains("touch")){ el.style.cssText = ""; continue; } el.style.cssText = `--see:${seeOf(id)};left:${p.x}px;top:${p.y}px;width:${p.d}px;height:${p.d}px;font-size:${max(11, p.d*.2)}px`; } for(const b of ["peekL", "peekR"]) $("#t-"+b).classList.toggle("gone", !S.peekB); if(EDIT) edDraw(); $("#t-fire2").classList.toggle("gone", !S.left); $("#t-stickb").classList.toggle("gone", S.stick !== "fixed"); }
function editor(open){
  if(open){ EDIT = {id:null}; isTouch = true; useMouse = false; document.body.classList.add("editing"); $("#t-use").hidden = false; full(); resize(); }
  else{ EDIT = null; document.body.classList.remove("editing"); save(); for(const el of document.querySelectorAll(".tb,#mini")) el.classList.remove("pick"); isTouch = matchMedia("(pointer:coarse)").matches; useMouse = !isTouch; resize(); if(!on() && window.AndroidApp) AndroidApp.play(false); if(!on() && document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
}
/* what's picked in the button editor: its name, size and how see-through it is */
const NAMES = {fire2:"Second fire button", stickb:"Move stick", use:"Plant, defuse or pick up", peekL:"Peek left", peekR:"Peek right"};
function edDraw(){ const id = EDIT.id, o = $("#edO"); put($("#edN"), tr(id ? NAMES[id] || BTN[id][0] : "Drag anything to move it")); for(const b of document.querySelectorAll("#edBar [data-e='-'],#edBar [data-e='+'],#edO")) b.disabled = !id; if(id){ o.value = seeOf(id); put($("#edP"), Math.round(seeOf(id)*100)+"%"); } else put($("#edP"), "");
  if(!on()){ const c = $("#mini"), Z = c.width = c.height = 200, g = c.getContext("2d"); g.fillStyle = "rgba(60,72,86,.85)"; g.beginPath(); g.arc(Z/2, Z/2, Z/2-3, 0, 7); g.fill(); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 3; g.stroke(); g.fillStyle = "#fff"; g.font = "700 26px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(tr("Mini map"), Z/2, Z/2, Z-30); } }
$("#edO").addEventListener("input", e => { if(!EDIT || !EDIT.id) return; S.lay[EDIT.id] = {...S.lay[EDIT.id], o:+e.target.value}; placeAll(); btnOf(EDIT.id).classList.add("pick"); });
for(const id in BTN){ const el = id === "mini" ? $("#mini") : document.createElement("button"); if(id !== "mini"){ el.id = "t-"+id; el.type = "button"; el.className = "tb"; el.textContent = BTN[id][0]; $("#touch").append(el); }
  el.addEventListener("pointerdown", e => { if(!EDIT) return; e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); EDIT.id = id; EDIT.on = true; for(const q of document.querySelectorAll(".tb,#mini")) q.classList.toggle("pick", q === el); edDraw(); });
  el.addEventListener("pointermove", e => { if(!EDIT || !EDIT.on || EDIT.id !== id) return; const [x, y] = spot(e); S.lay[id] = {...S.lay[id], x:clamp(x/vw, 0, 1), y:clamp(y/vh, 0, 1)}; placeAll(); el.classList.add("pick"); }); el.addEventListener("pointerup", () => { if(EDIT) EDIT.on = false; }); }
$("#edBar").onclick = e => { const b = e.target.closest("button"); if(!b || !EDIT) return; if(b.dataset.e === "done") editor(false); else if(b.dataset.e === "reset"){ if(!sure(b, "Press again to reset")) return; S.lay = {}; placeAll(); } else if(EDIT.id){ const o = S.lay[EDIT.id] || {}; S.lay[EDIT.id] = {...o, s:clamp((o.s || 1) + (b.dataset.e === "+" ? .1 : -.1), .5, 2.2)}; placeAll(); btnOf(EDIT.id).classList.add("pick"); } };
holdBtn($("#t-fire"), "fire"); holdBtn($("#t-fire2"), "fire2"); holdBtn($("#t-use"), "use", grab); tapBtn($("#t-drop"), dropHeld); holdBtn($("#t-aim"), "aimb", () => { aimOn = S.tAim === "hold" || !aimOn; }, () => { if(S.tAim === "hold") aimOn = false; }); tapBtn($("#t-jump"), () => { Q.jump = true; crouchOn = false; }); holdBtn($("#t-crouch"), "crb", () => { crouchOn = S.tCrouch === "hold" || !crouchOn; }, () => { if(S.tCrouch === "hold") crouchOn = false; }); for(const [b, d] of [["peekL", -1], ["peekR", 1]]) holdBtn($("#t-"+b), b, () => { if(S.tPeek === "hold") peekOn = d; else peek(d); }, () => { if(S.tPeek === "hold") peekOn = 0; }); tapBtn($("#t-reload"), reload); tapBtn($("#t-frag"), () => toss("frag")); tapBtn($("#t-smoke"), () => toss("smoke")); tapBtn($("#t-swap"), () => nextGun(1));
tapBtn($("#menuBtn"), () => menu(!menuOpen)); for(const b of ["#boardBtn", "#mid"]) tapBtn($(b), () => { boardOn = !boardOn; }); tapBtn($("#gunBtn"), () => openBuy(!buyOpen));

/* ======================================================================
   THE CONNECTION: your moves go up, pictures come down
   ====================================================================== */
let sockNow = null, sentAt = 0;
function packet(){ if(!G || !G.me) return {n:TL.n}; return {n:TL.n, inp:{seq:++O.seq, p:[r2(P.x), r2(P.y), r2(P.z)], yaw:r4(P.yaw+P.ky), pitch:r4(clamp(P.pitch+P.kp, -1.55, 1.55)), cr:P.cr > .5 ? 1 : 0, sl:P.sl > 0 ? 1 : 0, ln:r2(P.ln), use:P.use ? 1 : 0, cur:P.cur, fix:P.fix, vt:TL.rt ? Math.round(TL.rt*1000)/1000 : 0, do:O.q.slice(0, 20)}}; }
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
const teamCol = t => t ? "org" : "blu", colOf = f => teamCol(cidx(f));
let bigT = 0, noteT = 0;
function setMsg(a, b = ""){ show(el.wait, !!a); if(a){ put(el.waitA, tr(a)); put(el.waitB, tr(b)); } }
function big(a, b, ms, cls = ""){ el.big.className = "abs big " + cls; el.big.hidden = false; put(el.bigA, words(a)); put(el.bigB, words(b)); el.big.style.animation = "none"; void el.big.offsetWidth; el.big.style.animation = ""; clearTimeout(bigT); bigT = setTimeout(() => el.big.hidden = true, ms); }
/* sentences with a name or number in them */
function words(s){ let m; if((m = s.match(/^Round (\d+)$/))) return tr("Round") + " " + m[1]; if((m = s.match(/^Bomb planted at (.)$/))) return tr("Bomb planted at") + " " + m[1]; if((m = s.match(/^(Orange|Blue) (.+)$/)) && window.I18n) return tr(s); if((m = s.match(/^(.*) wins$/))) return m[1] + " " + tr("wins"); if((m = s.match(/^Reached (\d+) kills$/))) return tr("Reached the goal") + ": " + m[1]; if((m = s.match(/^Won alone against (\d+)$/))) return tr("Won alone against") + " " + m[1]; return tr(s); }
function note(s, ms = 2600){ const m = s.match(/^(.*) (dropped the bomb|has the bomb|is defusing|is planting|is on the knife)$/); put(el.note, m ? `${m[1]} ${tr(m[2])}` : tr(s)); show(el.note, true); clearTimeout(noteT); noteT = setTimeout(() => el.note.hidden = true, ms); }
function mark(head, kill){ const h = el.hitm; h.className = "abs hitm" + (kill ? " kill" : head ? " head" : ""); h.hidden = false; h.style.animation = "none"; void h.offsetWidth; h.style.animation = ""; }
function hurtFrom(f){ const a = document.createElement("i"), d = Math.atan2(f.x-P.x, -(f.z-P.z)) - P.yaw; a.style.transform = `rotate(${d}rad)`; el.dirs.append(a); setTimeout(() => a.remove(), 1100); }
const icons = {}; function icon(w){
  if(icons[w]) return icons[w]; const c = document.createElement("canvas"); c.width = 240; c.height = 80; const g = c.getContext("2d"); g.fillStyle = "#fff"; const m = F3D.shape(w); if(!m) return ""; let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for(const p of m.p){ lo[0] = min(lo[0], p[0]); hi[0] = max(hi[0], p[0]); lo[1] = min(lo[1], p[1]); hi[1] = max(hi[1], p[1]); } const k = min(228/(hi[0]-lo[0]), 70/(hi[1]-lo[1])), ox = 120-(lo[0]+hi[0])/2*k, oy = 40+(lo[1]+hi[1])/2*k; g.beginPath(); for(let i = 0; i < m.i.length; i += 3){ const [a, b, d] = [m.p[m.i[i]], m.p[m.i[i+1]], m.p[m.i[i+2]]]; g.moveTo(ox+a[0]*k, oy-a[1]*k); g.lineTo(ox+b[0]*k, oy-b[1]*k); g.lineTo(ox+d[0]*k, oy-d[1]*k); g.closePath(); } g.fill(); g.lineWidth = 1; g.strokeStyle = "#fff"; g.stroke(); return icons[w] = c.toDataURL(); }
const HEAD = '<svg class="hs" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" aria-label="headshot"><circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/></svg>';
function feed(e){ const [, , by, who, w, head] = e, a = G.by[by], b = G.by[who]; if(!b) return; const d = document.createElement("div"), mine = G.me && (by === G.me.id || who === G.me.id); d.className = "fd" + (mine ? " mine" : ""); d.setAttribute("data-no-i18n", "1"); d.innerHTML = `${a && a !== b ? `<b class="${colOf(a)}">${esc(a.name)}</b>` : ""}${w === "bomb" ? `<em>${tr("Bomb")}</em>` : `<img src="${icon(w)}" alt="${esc(w)}">`}${head ? HEAD : ""}<b class="${colOf(b)}">${esc(b.name)}</b>`; el.feed.append(d); while(el.feed.children.length > 5) el.feed.firstChild.remove(); setTimeout(() => d.classList.add("bye"), 5200); setTimeout(() => d.remove(), 5600); }
/* you knocked someone out: their name, and how many that makes */
let killT = 0; function killed(f, head){ const foes = G.men.filter(q => q !== G.me && !mate(q)).length, n = P.streak, t = !G.open && n >= 3 && n === foes ? "Ace" : n >= 5 ? "" : ["", "", "Double kill", "Triple kill", "Four kills"][n]; el.killb.innerHTML = `<b>${head ? HEAD : ""}${esc(f.name)}</b><span>${n >= 5 && !t ? `${n} ${tr("in a row")}` : t ? tr(t) : tr("Knocked out")}</span><u>${"<i></i>".repeat(min(n, 10))}</u>`; el.killb.className = "abs" + (n > 1 ? " hot" : ""); el.killb.hidden = false; el.killb.style.animation = "none"; void el.killb.offsetWidth; el.killb.style.animation = ""; clearTimeout(killT); killT = setTimeout(() => el.killb.hidden = true, 1900); }
/* what happened to you */
function deathCard(){ const k = G.by[P.killer], w = P.killW, self = !k || k === G.me, got = P.got[P.killer] || [0, 0], gave = P.gave[P.killer] || [0, 0], ln = (t, q) => `<li><span>${tr(t)}</span><b>${q[0]}</b><small>${q[1]} ${tr(q[1] === 1 ? "hit" : "hits")}</small></li>`; el.death.innerHTML = `<div class="dk">${self ? `<b>${tr(w === "bomb" ? "The bomb got you" : "You knocked yourself out")}</b>` : `<small>${tr("Knocked out by")}</small><b class="${colOf(k)}">${P.killH ? HEAD : ""}${esc(k.name)}</b>`}</div>${w && w !== "bomb" ? `<img src="${icon(w)}" alt="${esc(w)}">` : ""}${self ? "" : `<ul>${ln("Damage you took", got)}${ln("Damage you did", gave)}<li><span>${tr("Their health")}</span><b id="dkHp">${max(0, k.hp)}</b><small></small></li></ul>`}<div class="dkb"><span id="dkBack"></span></div>`; el.death.hidden = false; el.killb.hidden = true; }
const face = f => { const s = f.pid && hooks.face(f.pid); return s ? `<img src="${esc(s)}" alt="">` : `<span>${esc(f.name[0])}</span>`; };
let boardKey = "";
function drawBoard(){ if(!G) return; root.classList.toggle("many", G.men.length > 10); for(const t of [0, 1]) (t ? el.menB : el.menA).innerHTML = G.solo ? "" : G.men.filter(f => f.team === t).map(f => `<i data-m="${f.id}" class="${teamCol(t)}" title="${esc(f.name)}">${face(f)}</i>`).join(""); boardKey = ""; }
const order1 = (a, b) => G.ladder ? b.lv-a.lv || b.k-a.k : b.k*2+b.a-a.k*2-a.a, place = f => 1+G.men.filter(q => G.ladder ? q.lv > f.lv : q.k > f.k).length;
function drawScore(){
  const key = G.men.map(f => [f.k, f.d, f.a, f.alive, f.money, f.lv]).join() + G.score + G.round + "|" + Ping.n; if(key === boardKey) return; boardKey = key; const cash = !G.open && G.me, cash1 = t => cash && t === G.me.team;
  const row = (f, t) => `<tr class="${f === G.me ? "me" : ""} ${f.alive ? "" : "out"}"><td><i class="${colOf(f)}">${face(f)}</i><span data-no-i18n="1">${esc(f.name)}</span>${f.pid ? "" : ` <small>${tr("bot")}</small>`}</td>${G.ladder ? `<td>${min(f.lv+1, G.ladder.length)} / ${G.ladder.length}</td>` : ""}<td>${f.k}</td><td>${f.d}</td><td>${f.a}</td><td>${f.pid ? Ping.html(f.pid) : ""}</td>${cash ? `<td>${cash1(t) ? "$" + f.money : ""}</td>` : ""}</tr>`;
  const table = (t, title, list) => `<table class="${teamCol(t)}"><thead><tr><th>${title}</th>${G.ladder ? `<th>${tr("Gun")}</th>` : ""}<th>${tr("Kills")}</th><th>${tr("Deaths")}</th><th>${tr("Assists")}</th><th>${tr("Ping")}</th>${cash ? `<th>${cash1(t) ? tr("Money") : ""}</th>` : ""}</tr></thead><tbody>${[...list].sort(order1).map(f => row(f, t)).join("")}</tbody></table>`;
  el.board.innerHTML = `<h3><b>${tr(D.rules.modes[G.mode].name)}</b> · ${tr(D.maps[G.map].name)}${G.open ? "" : ` · ${tr("Round")} ${G.round}`}${G.ladder ? "" : ` · ${tr("First to")} ${G.need}`}</h3>` + (G.solo ? table(0, tr("Everyone for themselves"), G.men) : [0, 1].map(t => table(t, `${tr(t ? "Orange" : "Blue")} <b>${G.score[t]}</b>${G.open ? "" : ` <small>${tr(t === G.att ? "Attacking" : "Defending")}</small>`}`, G.men.filter(f => f.team === t))).join("")); }
/* ---------- the shop: everything on one screen, a column for each kind ---------- */
const GROUPS = [["Pistols", ["glock", "usp", "deagle"]], ["Close range", ["mac10", "mp5", "nova", "xm"]], ["Rifles", ["galil", "ak47", "m4a1"]], ["Snipers and heavy", ["ssg", "awp", "lmg"]], ["Gear", ["vest", "helmet", "kit", "frag", "smoke"]]];
const ART = {vest:'<path d="M20 3l5 4h14l5-4 7 4-2 9 2 13H13l2-13-2-9z"/>', helmet:'<path d="M14 20a18 16 0 0 1 36 0v6H40l-3 4H21l-7-5z"/>', kit:'<path d="M18 4l14 13L46 4l4 4-14 13 3 3a5 5 0 1 1-3 3l-4-3-4 3a5 5 0 1 1-3-3l3-3L14 8z"/>', frag:'<path d="M28 3h10v4h6v3h-6v2a11 11 0 1 1-10 0z"/>', smoke:'<path d="M24 5h12v3h6v3h-6v18H24z"/>'};
const TELL = {vest:"Takes some of the damage from body hits.", helmet:"Takes some of the damage from body hits and headshots.", kit:"Defuse the bomb in 4.5 seconds instead of 7.5.", frag:"Bounces, then blows up. Bank it round a corner.", smoke:"A thick cloud nobody can see through for 15 seconds."};
const shopGroups = () => { const M = D.rules.modes[G.mode].guns; return GROUPS.map(([t, l]) => [t, l.filter(i => G.open ? D.guns[i] && (!M || M.includes(i)) : i !== "glock" || !P.side || P.side === "glock")]).filter(g => g[1].length); };
const priceOf = i => i === "helmet" && P.armor >= 100 && !(P.gear & 1) ? D.rules.helmetOnly : (D.rules.gear[i] || D.guns[i]).price;
const has = i => G.open ? i === (P.want[D.guns[i].slot] || (D.guns[i].slot ? P.side : P.prim)) : i === P.prim || i === P.side || i === "vest" && P.armor >= 100 || i === "helmet" && P.armor >= 100 && !!(P.gear & 1) || i === "kit" && !!(P.gear & 2) || i === "frag" && P.frag > 0 || i === "smoke" && P.smoke > 0;
const backs = i => !G.open && has(i) && !!(P.bought >> D.rules.shop.indexOf(i) & 1), noKit = i => i === "kit" && G.me.team === G.att, poor = i => !G.open && !has(i) && priceOf(i) > P.money + (D.guns[i] && !D.guns[i].slot && P.prim && backs(P.prim) ? D.guns[P.prim].price : 0);
function shopTap(i){ if(G.open){ if(!canPick()) return; P.want[D.guns[i].slot] = i; order("buy", i); send(true); Snd.play("buy", null, i); P.quietDraw = performance.now()+400; if(!P.on || performance.now()/1000-(P.bornAt || 0) > D.rules.open.swap && G.phase !== "freeze") note("You'll have it when you come back"); return; } if(!canBuy()) return; if(backs(i)){ order("sell", i); send(true); return; } if(has(i) || noKit(i)) return; if(poor(i)){ note("Not enough money"); Snd.play("no"); return; } order("buy", i); send(true); }
let buyCol = -1, buySel = "";
function openBuy(v){ if(v && !canBuy() && !canPick()){ if(G && G.me && G.ladder) note("In the gun race, every kill gives you the next gun"); else if(G && G.me && P.on) note("You can only buy at your start, early in the round"); v = false; } if(v === buyOpen && !v){ buyMenu(); return; } buyOpen = v; buyCol = -1; if(v){ buySel = P.prim || P.side || "ak47"; Snd.play("ui"); held.fire = held.aim = false; if(locked) document.exitPointerLock(); } else if(useMouse && !usePad && !menuOpen && !locked) lock(); buyMenu(); }
/* number keys: first the column, then the gun in it */
function shopKey(c){ const n = +c.slice(5), g = shopGroups(); if(buyCol < 0){ if(n >= 1 && n <= g.length){ buyCol = n-1; buySel = g[buyCol][1][0]; Snd.play("ui"); buyKey = ""; buyMenu(); } return; } const it = g[buyCol] && g[buyCol][1][n-1]; if(it){ buySel = it; shopTap(it); buyCol = -1; buyKey = ""; buyMenu(); } }
let buyKey = ""; const pics = {}, pic = w => pics[w] || (pics[w] = F3D.art(w, 420, 150));
/* the pictures are painted one by one while nothing else is going on, so the shop opens at once */
dataReady.then(() => { const l = WK.filter(w => w !== "knife"), idle = window.requestIdleCallback || (f => setTimeout(f, 120)), go = () => { const w = on() ? l[0] : l.shift(); if(w && on()) setTimeout(go, 3000); else if(w){ pic(w); idle(go); } }; setTimeout(() => idle(go), 1500); });
/* how many shots it takes, on someone with a vest and no helmet, close up */
const shots = (W, head) => Math.ceil(100/(W.dmg*(W.pellets || 1)*(head ? W.head : W.pen)));
function drawSel(){
  const o = $("#bSel"); if(!o) return; const i = buySel, W = D.guns[i], now = W && D.guns[W.slot ? P.side : P.prim], same = now === W;
  if(!W){ const g = D.rules.gear[i]; o.innerHTML = g ? `<div class="pv gearp"><svg viewBox="0 0 64 32" fill="currentColor" aria-hidden="true">${ART[i] || ""}</svg></div><h4>${tr(g.name)}</h4><p>${tr(TELL[i])}</p>${noKit(i) ? `<p>${tr("Defenders only")}</p>` : ""}` : ""; return; }
  const V = w => [clamp(w.dmg*(w.pellets || 1)/130, .05, 1), clamp(w.rate/13.6, .05, 1), clamp((w.near+w.far)/2/80, .05, 1), clamp(1-w.kick/4.6, .05, 1), clamp((w.speed-.78)/.32, .05, 1)], a = V(W), b = now && !same ? V(now) : null;
  o.innerHTML = `<div class="pv"><img src="${pic(i)}" alt=""></div><h4 data-no-i18n="1">${W.name}</h4><p>${tr(W.kind)}${W.quiet ? " · " + tr("Silenced") : ""}</p><dl>${["Damage", "Fire rate", "Range", "Steadiness", "Run speed"].map((n, k) => `<dt>${tr(n)}</dt><dd><s style="width:${a[k]*100}%"></s>${b ? `<i style="left:${b[k]*100}%"></i>` : ""}</dd>`).join("")}</dl><ul data-no-i18n="1"><li>${tr("Bullets")}<b>${W.mag} / ${W.res}</b></li><li>${tr("Shots to the body")}<b>${shots(W)}</b></li><li>${tr("Shots to the head")}<b>${shots(W, 1)}</b></li></ul>${b ? `<p class="cmp"><i></i>${tr("The line is the gun you have now")}</p>` : ""}`;
}
function buyMenu(){
  const open = !!G && !!G.me && !!D && buyOpen && (canBuy() || canPick()); if(buyOpen && !open){ buyOpen = false; if(useMouse && !usePad && !menuOpen && !locked && on()) lock(); } show(el.buy, open); if(root._shop !== open){ root._shop = open; root.classList.toggle("shop", open); } if(!open){ buyKey = ""; return; }
  const mates = G.men.filter(mate), key = [P.money, P.prim, P.side, P.armor, P.gear, P.frag, P.smoke, P.bought, isTouch, usePad, buyCol, JSON.stringify(P.want), window.I18n && document.documentElement.lang, ...mates.map(f => f.money + (f.prim || "") + f.armor)].join(); if(key === buyKey) return; buyKey = key;
  const M = D.rules.money, keys = !isTouch && !usePad, least = P.money + min(M.most, M.loss+M.more*(min(4, (G.loss[G.me.team] || 0)+1)-1)), was = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.b;
  el.buy.innerHTML = `<header>${G.open ? `<h3>${tr("Choose your guns")}</h3>` : `<b class="cash" data-no-i18n="1">$${P.money}</b><small>${tr("Next round, even if you lose")} <b data-no-i18n="1">$${min(16000, least)}</b></small><button type="button" class="qb" data-q="1">${tr("Quick buy")}</button>`}<span>${keys ? tr(buyCol < 0 ? "Press a number for the column, then one for the gun" : "Now press the number of the gun") : ""}</span><button type="button" class="x" data-x="1" aria-label="${tr("Close")}">✕</button></header>
  <div class="bwrap"><div class="cols" style="--n:${shopGroups().length}">${shopGroups().map(([t, l], c) => `<section class="${t === "Gear" ? "gear" : ""} ${buyCol === c ? "sel" : buyCol >= 0 ? "dim" : ""}"><h4>${keys ? `<em>${c+1}</em>` : ""}${tr(t)}</h4>${l.map((i, n) => { const W = D.guns[i], own = has(i), back = backs(i); return `<button type="button" data-b="${i}" class="${own ? "own" : noKit(i) || poor(i) ? "no" : ""}"><span class="pc">${W ? `<img src="${pic(i)}" alt="">` : `<svg viewBox="0 0 64 32" fill="currentColor" aria-hidden="true">${ART[i]}</svg>`}</span>${keys ? `<em>${n+1}</em>` : ""}<b ${W ? 'data-no-i18n="1"' : ""}>${W ? W.name : tr(D.rules.gear[i].name)}</b><small data-no-i18n="1">${G.open ? own ? "✓" : "" : own ? back ? "↩ $" + priceOf(i) : "✓" : "$" + priceOf(i)}</small></button>`; }).join("")}</section>`).join("")}</div><aside id="bSel"></aside></div>
  ${mates.length && !G.open ? `<footer data-no-i18n="1">${mates.map(f => `<span>${esc(f.name)} <b>$${f.money}</b>${f.armor > 0 ? '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z" fill="currentColor"/></svg>' : ""}${f.prim ? `<img src="${icon(f.prim)}" alt="">` : ""}</span>`).join("")}</footer>` : ""}`;
  drawSel(); if(was){ const b = el.buy.querySelector(`[data-b="${was}"]`); if(b) b.focus(); }
}
const shopHit = e => { const b = e.target.closest("button"); if(!b) return; if(b.dataset.x) openBuy(false); else if(b.dataset.q){ order("auto", 0); send(true); } else if(b.dataset.b){ buySel = b.dataset.b; shopTap(b.dataset.b); drawSel(); } };
const shopOver = e => { const b = e.target.closest("[data-b]"); if(b && b.dataset.b !== buySel){ buySel = b.dataset.b; drawSel(); } }; el.buy.addEventListener("mouseover", shopOver); el.buy.addEventListener("focusin", shopOver);
/* A tap buys, a slide scrolls the list. The list may be redrawn under your finger, so the finger itself is followed. */
el.buy.addEventListener("touchstart", e => { const b = e.target.closest("button"), t = e.changedTouches[0], at = e.target; if(!b){ if(!e.target.closest("#bSel,header,footer")) at.addEventListener("touchend", q => { const z = q.changedTouches[0]; if(hypot(z.clientX-t.clientX, z.clientY-t.clientY) < 12){ q.preventDefault(); openBuy(false); } }, {once:true}); return; }
  goTouch(); const end = q => { at.removeEventListener("touchcancel", end); at.removeEventListener("touchend", end); const z = q.changedTouches[0]; if(q.type !== "touchend" || hypot(z.clientX-t.clientX, z.clientY-t.clientY) > 12) return; q.preventDefault(); shopHit({target:b}); }; at.addEventListener("touchend", end); at.addEventListener("touchcancel", end); }, {passive:true}); el.buy.addEventListener("click", shopHit);

/* the little map, drawn once and turned with you */
let miniBase = null; const MS = 5;
function paintMini(m){ const c = document.createElement("canvas"); c.width = m.w*MS; c.height = m.h*MS; const g = c.getContext("2d"); g.fillStyle = "rgba(196,204,212,.32)"; g.fillRect(0, 0, c.width, c.height); g.clearRect(0, 0, 0, 0); for(const b of m.boxes){ if(b[1] > 1 || b[4] < .9) continue; g.fillStyle = b[4] > 3 ? "#20262d" : b[4] > 1.4 ? "#4b545e" : "#77818b"; g.fillRect((b[0]-m.x0)*MS, (b[2]-m.z0)*MS, b[3]*MS, b[5]*MS); } for(const [k, r] of Object.entries(m.sites)){ g.strokeStyle = "rgba(255,196,60,.9)"; g.lineWidth = 3; g.strokeRect((r[0]-m.x0)*MS, (r[1]-m.z0)*MS, (r[2]-r[0])*MS, (r[3]-r[1])*MS); } miniBase = c; }
function drawMini(who){
  const c = el.mini, k = min(devicePixelRatio || 1, 2), Z = c.clientWidth || 130; if(c.width !== Math.round(Z*k)) c.width = c.height = Math.round(Z*k); const g = c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, Z, Z); if(!miniBase) return; const m = D.maps[G.map], z = Z/46; g.save(); g.beginPath(); g.arc(Z/2, Z/2, Z/2-1, 0, 7); g.fillStyle = "rgba(12,16,20,.72)"; g.fill(); g.clip(); g.translate(Z/2, Z/2); g.rotate(-cam.yaw); g.scale(z, z); g.translate(-cam.x, -cam.z); g.drawImage(miniBase, m.x0, m.z0, m.w, m.h);
  const dot = (x, z2, col, r) => { g.fillStyle = col; g.beginPath(); g.arc(x, z2, r, 0, 7); g.fill(); }, now = performance.now(), my = who ? who.team : -1;
  for(const [n, r] of Object.entries(G.open ? {} : m.sites)){ g.save(); g.translate((r[0]+r[2])/2, (r[1]+r[3])/2); g.rotate(cam.yaw); g.fillStyle = "#ffc43c"; g.font = "800 5px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, 0, 0); g.restore(); }
  for(const f of G.men){ if(!f.alive || f === who) continue; const foe = G.me ? f !== G.me && !mate(f) : my >= 0 && f.team !== my; if(foe && now-(f.shotAt || 0) > 900) continue; dot(f.x, f.z, foe ? "#ff4040" : cidx(f) ? "#ff9a3d" : "#5aa2ff", 1.15); if(!foe){ g.strokeStyle = g.fillStyle; g.lineWidth = .6; g.beginPath(); g.moveTo(f.x, f.z); g.lineTo(f.x+sin(f.yaw)*2.4, f.z-cos(f.yaw)*2.4); g.stroke(); } }
  const b = G.bomb; if(b && !G.open && (b.s === "planted" && bombKnown() || my === G.att && b.s !== "gone" && b.s !== "defused" || my < 0)) dot(b.p[0], b.p[2], b.s === "planted" && now % 600 < 300 ? "#ff2a2a" : "#ffd23c", .9); for(const q of Object.values(G.pings)) if(now-q.at < 4500) dot(q.p[0], q.p[2], q.foe ? "#ff4040" : "#7dffb0", 1.2+.5*sin(now*.012)); g.restore(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(Z/2, Z/2-6); g.lineTo(Z/2+4.5, Z/2+5); g.lineTo(Z/2, Z/2+2.5); g.lineTo(Z/2-4.5, Z/2+5); g.fill();
}
/* A, B and the bomb, pointed out through walls */
const tags = {}; function tag(k, txt, p, cls){ let t = tags[k]; if(!t){ t = tags[k] = document.createElement("div"); t.setAttribute("data-no-i18n", "1"); el.tags.append(t); } if(!p || !R){ t.hidden = true; return; } const q = R.project(...p); if(!q || q[0] < .02 || q[0] > .98 || q[1] < .05 || q[1] > .95){ t.hidden = true; return; } t.hidden = false; t.className = "tag " + cls; t.style.transform = `translate(${q[0]*vw}px,${q[1]*vh}px) translate(-50%,-50%)`; const mid = hypot(q[0]-.5, q[1]-.5); t.style.opacity = mid < .07 ? .3 : 1; const h = txt; if(t._h !== h){ t._h = h; t.innerHTML = h; } }

/* watching a teammate after you're out */
const Spec = {id:0, list(){ const a = G.men.filter(f => f.alive), mates = G.me ? a.filter(mate) : a; return mates.length ? mates : a; }, next(){ const l = this.list(); if(!l.length){ this.id = 0; return; } this.id = l[(l.findIndex(f => f.id === this.id)+1) % l.length].id; }, now(){ const f = G.by[this.id]; if(!f || !f.alive || !this.list().includes(f)) this.next(); return G.by[this.id]; } };
let cross = 12, secWas = 0, beepAt = 0, seeAt = 0;
/* the planted bomb is shown once someone on your side has found it; until then you listen for it */
const bombKnown = () => !G.me || G.me.team === G.att || G.seenBomb;
function lookForBomb(now){ if(G.seenBomb || now < seeAt || !G.me || !G.bomb || G.bomb.s !== "planted" || !world) return; seeAt = now+.25; const b = G.bomb.p; for(const f of G.men) if(f.alive && f.team === G.me.team){ const q = f === G.me ? P : f, d = hypot(q.x-b[0], q.z-b[2]); if(d < 9 && abs(q.y-b[1]) < 3 || d < 32 && ((b[0]-q.x)*sin(q.yaw)-(b[2]-q.z)*cos(q.yaw))/d > .5 && world.clear(q.x, q.y+EYE, q.z, b[0], b[1]+.35, b[2])){ G.seenBomb = true; return; } } }
function hud(dt, who){
  const now = performance.now()/1000, left = max(0, G.clock-(G.phase === "planted" || G.phase === "live" || G.phase === "freeze" ? now-(G.clockAt || now) : 0)), me1 = G.me, self = P.on && me1;
  const topN = f => G.ladder ? f.lv : f.k, meF = me1 || who; if(G.solo){ const lead = G.men.filter(f => f !== meF).sort(order1)[0]; put(el.sA, meF ? topN(meF) : 0); put(el.sB, lead ? topN(lead) : 0); } else{ put(el.sA, G.score[0]); put(el.sB, G.score[1]); } lookForBomb(now);
  if(G.open){ const goal = G.ladder ? G.ladder.length : G.need; el.mid.style.setProperty("--pa", clamp(el.sA._v/goal, 0, 1)); el.mid.style.setProperty("--pb", clamp(el.sB._v/goal, 0, 1)); } el.mid.classList.toggle("goal", G.open);
  { const h = G.open ? "" : G.hist.join(""); if(el.pips._k !== h){ el.pips._k = h; el.pips.innerHTML = G.hist.slice(-13).map(w => `<i class="${teamCol(w)}"></i>`).join(""); } } const sec = Math.ceil(left); put(el.clock, G.phase === "planted" ? "" : G.open && G.phase === "end" ? "" : `${Math.floor(sec/60)}:${String(sec%60).padStart(2, "0")}`); el.clock.classList.toggle("bomb", G.phase === "planted"); el.clock.classList.toggle("hot", G.phase === "live" && sec <= 15); put(el.roleT, !me1 ? tr("Watching") : G.solo ? `#${place(me1)} / ${G.men.length}` : G.open ? `${tr("First to")} ${G.need}` : tr(G.phase === "planted" ? "Planted" : me1.team === G.att ? "Attack" : "Defend"));
  if(G.phase === "freeze" && sec !== secWas && sec <= 3 && sec > 0) Snd.play("tick"); secWas = sec;
  if(G.phase === "planted" && G.bomb && now > beepAt){ beepAt = now + clamp(left/38, .09, 1); G.led = now+.12; Snd.play("beep", [G.bomb.p[0], G.bomb.p[1]+.3, G.bomb.p[2]], left < 10); } if(G.phase === "planted" && G.bomb && left <= 10 && left > 1 && !G.ten){ G.ten = true; Snd.play("ten", [G.bomb.p[0], G.bomb.p[1]+.3, G.bomb.p[2]]); } el.clock.classList.toggle("led", (G.led || 0) > now);
  for(const i of root.querySelectorAll("[data-m]")){ const f = G.by[i.dataset.m]; if(f) i.classList.toggle("out", !f.alive); }
  show(el.low, !!who); if(who){ const w = self ? weapon() : who.gun, hp = self ? P.hp : who.hp; put(el.hp, hp); el.hpb.style.width = hp + "%"; el.low.classList.toggle("weak", hp <= 35); put(el.ammo, w === "knife" ? "–" : self ? magNow(w) : who.mag); put(el.resv, w === "knife" ? "" : self ? P.res[w] ?? "" : who.res); el.ammo.classList.toggle("few", w !== "knife" && (self ? magNow(w) : who.mag) <= D.guns[w].mag*.25); if(el.gunI._w !== w){ el.gunI._w = w; el.gunI.src = icon(w); put(el.gunN, D.guns[w].name); } const ar = self ? P.armor : who.armor, gr = self ? P.gear : who.gear; show(el.arm, ar > 0); put(el.armN, ar); el.arm.classList.toggle("hel", !!(gr & 1)); show(el.kit, !!(gr & 2)); show(el.cashB, self && !G.open); show(el.sh, self && P.shield); put(el.money, "$" + P.money); const sl = self ? P.prim + "|" + P.side + "|" + P.cur : ""; if(el.slots._k !== sl){ el.slots._k = sl; el.slots.innerHTML = self ? [0, 1, 2].filter(slotGun).map(i => `<i class="${i === P.cur ? "on" : ""}"><em>${i+1}</em><img src="${icon(slotGun(i))}" alt=""></i>`).join("") : ""; } show(el.hasBomb, G.bomb && G.bomb.s === "carried" && G.bomb.by === who.id); { const k = self ? [P.frag, P.smoke].join() : ""; if(el.nades._k !== k){ el.nades._k = k; el.nades.innerHTML = self ? ["frag", "smoke"].map((n, i) => (i ? P.smoke : P.frag) > 0 ? `<i><svg viewBox="16 0 32 32" fill="currentColor" aria-label="${tr(i ? "Smoke" : "Grenade")}">${ART[n]}</svg>${isTouch || usePad ? "" : `<em>${keyName(keyOf(n))}</em>`}</i>` : "").join("") : ""; } }
    { const f = self ? me1 : who, l = G.ladder, k = l ? f.lv+"" : ""; if(el.race._k !== k){ el.race._k = k; el.race.innerHTML = l ? `<span>${tr("Gun")} ${min(f.lv+1, l.length)} / ${l.length}</span>${l[f.lv+1] ? `<span>${tr("Next")}</span><img src="${icon(l[f.lv+1])}" alt="${esc(l[f.lv+1])}">` : `<b>${tr("Last one")}</b>`}` : ""; } show(el.race, !!l); }
    { const m = self && w !== "knife" ? magNow(w) : 99, t = P.rel > 0 || !self || w === "knife" || P.draw > 0 ? "" : m === 0 && !(P.res[w] ?? 1) ? "No bullets left" : m <= D.guns[w].mag*.2 ? "Reload" : ""; show(el.warn, !!t && G.phase !== "freeze"); if(t) put(el.warn, tr(t) + (t === "Reload" && !isTouch && !usePad ? ` · ${keyName(keyOf("reload"))}` : "")); } }
  if(!self){ el.warn.hidden = true; } if(!el.death.hidden){ const left2 = P.back-now; if(self || !P.dead || G.phase === "end" || !G.open && now-P.dead > 4.5) el.death.hidden = true; else{ const o = $("#dkBack"); if(o) put(o, G.open ? left2 > .1 ? `${tr("Back in")} ${Math.ceil(left2)}` : tr("Coming back…") : ""); } }
  const u = self ? useful() : "", o = self && !u ? atFeet() : null, prog = self ? P.prog : who ? who.prog : 0, shop = self && canBuy(), kn = a => usePad ? tr(FInput.NAMES[padOf(a === "use" ? "reload" : a)]) : keyName(keyOf(a)); G.lit = o && o.id;
  const hint = isTouch && !usePad || P.busy || buyOpen ? "" : self && useMouse && !usePad && !locked && !fallback && !menuOpen ? tr("Click to keep playing") : u ? `${tr("Hold")} ${kn("use")} ${tr(u === "Plant" ? "to plant the bomb" : "to defuse the bomb")}` : o ? `${kn("use")}: ${tr(o.k !== "kit" && slotGun(D.guns[o.k].slot) ? "Swap for" : "Pick up")} ${lootName(o)}` : (shop || canPick()) && G.phase === "freeze" ? `${kn("buy")}: ${tr(G.open ? "Choose your guns" : "Buy guns and gear")}` : ""; show(el.hint, !!hint); if(hint) put(el.hint, hint); if(u || o) put($("#t-use"), u ? tr(u) : lootName(o)); show(el.prog, prog > 0); if(prog > 0) el.progI.style.width = prog*100 + "%"; if(!EDIT) show($("#t-use"), !!u || !!o);
  if(isTouch){ el.touch.classList.toggle("off", !self || G.phase === "freeze" && false); $("#t-aim").classList.toggle("on", aimOn); $("#t-crouch").classList.toggle("on", crouchOn); $("#t-peekL").classList.toggle("on", peekOn < 0); $("#t-peekR").classList.toggle("on", peekOn > 0); $("#t-frag").classList.toggle("none", !P.frag); $("#t-smoke").classList.toggle("none", !P.smoke); const m = touch.move; $("#t-stickb").classList.toggle("on", false); show(el.stick, !!m); if(m){ el.stick.style.transform = `translate(${m.ox}px,${m.oy}px)`; const r = stickR(), kx = m.x-m.ox, ky = m.y-m.oy, q = min(1, r/(hypot(kx, ky)||1)); el.stick.style.setProperty("--r", r+"px"); el.stick.firstElementChild.style.transform = `translate(${kx*q}px,${ky*q}px)`; } }
  /* crosshair opens up with how far shots can stray */
  const W = D.guns[self ? weapon() : who ? who.gun : "glock"], scoped = who && (self ? D.guns[weapon()].scope && P.aim > .9 : false); show(el.scope, scoped); show(el.cross, !!who && !scoped && G.phase !== "end"); el.cross.classList.toggle("dot", self && P.aim > .7 && weapon() !== "knife"); const C = S.cx, gap = C.gap + (self && C.grow ? (W.spread*(W.scope ? .7 : 1) + W.move*feel().move*Math.pow(P.mv||0, 2) + (P.ground ? 0 : .06) + P.bloom*.0018*feel().bloom)*vh*.5/Math.tan(cam.fov/2) : 0); cross += (gap-cross)*min(1, dt*18); el.cross.style.setProperty("--g", min(60, cross).toFixed(1) + "px");
  el.pain.style.opacity = max(P.hurt*.9, self && P.hp <= 35 ? .35+.1*sin(now*5) : 0); P.hurt = max(0, P.hurt-dt*1.6); let sm = 0; for(const s of G.smokes.values()) sm = max(sm, clamp(1.35-hypot(cam.x-s.x, (cam.y-s.y-1.2)*1.1, cam.z-s.z)/s.r*1.25, 0, 1)*min(1, s.age*2)*min(1, s.left)); el.fogs.style.opacity = min(.97, sm*2.4);
  show(el.watch, !!who && !self && el.death.hidden); if(who && !self) put(el.watch, `${tr("Watching")} ${who.name}`); show(el.board, boardOn || G.phase === "end" && !!G.over); if(!el.board.hidden) drawScore(); const joined = info && me && info.humans.includes(me.pid); show(el.hopin, !me1 && me && !joined); if(info) put(el.hopin, tr(info.bots === false ? "Join the match" : "Take over a bot")); show(el.soon, !me1 && !!joined); buyMenu(); const canB = shop || me1 && canPick(); show(el.gunBtn, !!canB); el.gunBtn.classList.toggle("hot", !!shop && !buyOpen);
  const b = G.bomb, sites = G.open ? {} : D.maps[G.map].sites; for(const k in sites){ const r = sites[k], x = (r[0]+r[2])/2, z = (r[1]+r[3])/2, d = hypot(cam.x-x, cam.z-z); tag(k, `<b>${k}</b><small>${Math.round(d)} m</small>`, G.phase === "planted" && bombKnown() || d < 6 ? null : [x, 3.2, z], "site"); }
  tag("bomb", `<b>${b && b.s === "planted" ? tr("Bomb") : tr("Dropped bomb")}</b>`, b && !G.open && (b.s === "planted" && bombKnown() || b.s === "dropped" && me1 && me1.team === G.att) && G.phase !== "end" ? [b.p[0], b.p[1]+.8, b.p[2]] : null, "bomb"); for(const f of G.men){ const pal = mate(f) && f.alive && f !== who, pk = G.pings[f.id], pOn = pk && performance.now()-pk.at < 4500; tag("p"+f.id, pOn ? `<b></b><small>${pk.foe ? tr("Enemy") : esc(f.name)}</small>` : "", pOn ? pk.p : null, "ping" + (pOn && pk.foe ? " foe" : "")); tag("m"+f.id, `<span class="${colOf(f)}">${esc(f.name)}</span>`, pal ? [f.x, f.y+(f.crouch ? 1.55 : 2.1), f.z] : null, "mate"); }
  drawMini(who || null);
}

/* ---------- the menu: a short list first (keep playing, settings, leave), and the settings behind it ---------- */
let page = "set", tab = "move", sureB = null, sureT = 0;
function menu(v){ if(v === menuOpen) return; menuOpen = v; binding = null; page = on() ? "pause" : "set"; el.menu.classList.toggle("solo", v && !on()); (v && !on() ? document.body : root).append(el.menu); el.menu.dir = document.documentElement.dir || "ltr"; show(el.menu, v); if(v){ for(const k in held) held[k] = false; if(!on()) document.addEventListener("keydown", escOut); drawMenu(); if(tab === "gyro" && page === "set") gyroTest(); } else{ document.removeEventListener("keydown", escOut); if(!on()) Phone.stop(); } }
const escOut = e => { if(e.key === "Escape" && !binding){ e.preventDefault(); menu(false); } else if(binding && !binding.startsWith("pad:")){ e.preventDefault(); press(e.code); } };
function resume(){ menu(false); if(on() && (!isTouch || useMouse) && !usePad) lock(); }
/* one step back: out of the settings, or back into the match */
function menuBack(){ if(on() && page !== "pause"){ page = "pause"; binding = null; drawMenu(); } else resume(); }
/* a button that has to be pressed twice */
function sure(b, t){ if(sureB === b && Date.now()-sureT < 3000){ sureB = null; return true; } const was = b.textContent; sureB = b; sureT = Date.now(); b.textContent = tr(t); b.classList.add("ask"); setTimeout(() => { if(b.isConnected){ b.textContent = was; b.classList.remove("ask"); } if(sureB === b) sureB = null; }, 3000); return false; }
const ico = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TABS = [["move", "", '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>'], ["cross", "Crosshair", '<circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/>'], ["gyro", "Gyro", '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 8c-2 3-2 5 0 8M20 8c2 3 2 5 0 8"/>'], ["pad", "Controller", '<path d="M7 7h10a5 5 0 0 1 5 6l-1 4a2.500 2.500 0 0 1-4.500 1L14.500 16h-5L7.500 18A2.500 2.500 0 0 1 3 17l-1-4a5 5 0 0 1 5-6zM8 10v4M6 12h4M16 11v.01M18 13v.01"/>'], ["sound", "Sound", '<path d="M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>'], ["pic", "Picture", '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>']], COLS = ["#ffffff","#4dff6a","#25e6ff","#ffe83d","#ff4fd8","#ff3b30","#ff9a2e","#111111"];
/* what "Reset this page" puts back */
const PAGES = {touch:["touch","aimS","scopeS","invert","tAim","tCrouch","tPeek","stick","stickR","left","peekB","auto","help","see"], move:["sens","aimS","scopeS","invert","kAim","kCrouch","kPeek","keys","fs"], cross:["cx"], gyro:["gyro","gyroS","gyroA","gyroX","gyroY"], pad:["padX","padY","aimS","scopeS","padDead","padInv","padAim","padCr","padHelp","rumble","pads"], sound:["vol","hrtf","bombMsg"], pic:["gfx","ping"]};
function resetPage(){ const l = PAGES[tab === "move" && isTouch && !useMouse ? "touch" : tab], gfx = S.gfx; for(const k of l) if(k === "cx") S.cx = {...CROSS}; else if(k === "fs") delete S.fs; else if(k === "ping"){ Ping.set(true); S.ping = true; } else if(k === "help" || k === "padHelp") S[k] = S.easy; else S[k] = typeof DEF[k] === "object" ? {} : DEF[k]; save(); aimOn = crouchOn = false; peekOn = 0; dress(el.cross); resize(); if(tab === "gyro") gyroOn(); if(S.gfx !== gfx) setS("gfx", S.gfx); else drawMenu(); }
const fmt = (k, v) => /^(cx\.a|see|vol|padDead)$/.test(k) ? Math.round(v*100)+"%" : k === "stickR" ? Math.round(v/52*100)+"%" : k.startsWith("cx.") ? v : v.toFixed(2).replace(/0$/, "")+"×";
/* the crosshair, as drawn in the match and in the preview */
function dress(e){ const C = S.cx; e.className = e.className.replace(/\bk-\w+|\bnodot\b/g, "").trim() + " k-" + C.k + (C.dot ? "" : " nodot"); for(const [k, v] of [["--len", C.len+"px"], ["--w", C.w+"px"], ["--c", C.col], ["--ol", C.line ? "1px" : "0px"], ["--al", C.a]]) e.style.setProperty(k, v); }
dress(el.cross);
function drawMenu(){
  const T = isTouch && !useMouse, keep = el.menu.querySelector(".pane")?.scrollTop || 0, was = drawMenu.tab, big = (a, t, d, cls = "") => `<button type="button" data-a="${a}" class="${cls}">${ico(d)}<span>${tr(t)}</span></button>`;
  const range = (k, n, a, b, st) => { const v = k.startsWith("cx.") ? S.cx[k.slice(3)] : S[k]; return `<label><span>${tr(n)}</span><span class="rg"><input type="range" data-s="${k}" min="${a}" max="${b}" step="${st}" value="${v}"><output data-no-i18n="1">${fmt(k, v)}</output></span></label>`; }, sw = (k, n) => `<label class="sw"><span>${tr(n)}</span><input type="checkbox" role="switch" data-s="${k}" ${(k.startsWith("cx.") ? S.cx[k.slice(3)] : S[k]) ? "checked" : ""}></label>`;
  const pickOf = (k, n, l) => { const v = k.startsWith("cx.") ? S.cx[k.slice(3)] : S[k]; return `<div class="ln"><span>${tr(n)}</span><div class="seg" role="group" aria-label="${tr(n)}">${l.map(([a, b]) => `<button type="button" data-p="${k}" data-v="${a}" class="${v === a ? "on" : ""}" aria-pressed="${v === a}">${tr(b)}</button>`).join("")}</div></div>`; }, TH = [["tap","Tap"],["hold","Hold"]], h4 = t => `<h4>${tr(t)}</h4>`, speed = () => usePad ? range("padX", "Turning speed", .2, 3, .05) : T ? range("touch", "Turning speed", .3, 3, .05) : range("sens", "Mouse speed", .1, 4, .05);
  if(page !== "set"){
    const sc = !G || !G.score ? "" : G.solo ? "" : `<div class="psc" dir="ltr" data-no-i18n="1"><b class="blu">${G.score[0]}</b><i></i><b class="org">${G.score[1]}</b></div>`, head = `<small>${G && D ? `${tr(D.rules.modes[G.mode].name)} · ${tr(D.maps[G.map].name)}` : ""}</small>`;
    el.menu.innerHTML = page === "leave" ? `<div class="pz one"><div class="pzm">${head}<h3>${tr("Leave this match?")}</h3><p>${tr("A bot plays for you while you're gone. To come back, open the room again with this code:")} <b data-no-i18n="1">${esc(code)}</b></p><nav>${big("stay", "Stay", '<path d="M9 14l-5-5 5-5M4 9h11a5 5 0 0 1 0 10h-3"/>', "go")}${big("out", "Leave the match", '<path d="M10 4H4v16h6M15 8l4 4-4 4M19 12H9"/>', "bad")}</nav></div></div>`
    : `<div class="pz"><div class="pzm">${head}${sc}<nav>${big("back", "Keep playing", '<path d="M7 4l13 8-13 8z" fill="currentColor"/>', "go")}${big("set", "Settings", '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>')}${T ? big("lay", "Move the buttons", '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>') : ""}${side ? "" : big("how", "How to play", '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 17v.01"/>')}${big("leave", "Leave the match", '<path d="M10 4H4v16h6M15 8l4 4-4 4M19 12H9"/>')}${host ? big("end", "End the match for everyone", '<rect x="5" y="5" width="14" height="14" rx="1"/>', "bad") : ""}</nav></div>
      <div class="pzq">${h4("Quick settings")}${range("vol", "Sound", 0, 1, .05)}${speed()}${T ? sw("auto", "Fire by itself when aimed at an enemy") : ""}<div class="pzr"><span>${tr("Room code")}</span><b data-no-i18n="1">${esc(code)}</b><button type="button" data-a="inv">${tr("Copy invite link")}</button></div><p>${tr("The match keeps going while this is open.")}</p></div></div>`;
    drawMenu.tab = ""; return;
  }
  const pane = {
    cross:() => `<div class="cxp"><div class="cxs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div></div>${pickOf("cx.k", "Shape", [["cross","Cross"],["t","T shape"],["dot","Dot"],["circle","Circle"]])}
      <div class="ln"><span>${tr("Colour")}</span><div class="cols8">${COLS.map(c => `<button type="button" data-p="cx.col" data-v="${c}" class="${S.cx.col === c ? "on" : ""}" style="background:${c}" aria-label="${c}"></button>`).join("")}<input type="color" data-s="cx.col" value="${S.cx.col}" aria-label="${tr("Any colour")}"></div></div>
      ${S.cx.k === "dot" ? "" : range("cx.len", S.cx.k === "circle" ? "Size" : "Line length", 2, 24, 1)}${range("cx.w", S.cx.k === "dot" ? "Size" : "Thickness", 1, 8, .5)}${S.cx.k === "dot" || S.cx.k === "circle" ? "" : range("cx.gap", "Gap", 0, 20, 1)}${range("cx.a", "Visibility", .2, 1, .05)}${S.cx.k === "dot" ? "" : sw("cx.dot", "Dot in the middle")}${sw("cx.line", "Dark outline")}${S.cx.k === "dot" || S.cx.k === "circle" ? "" : sw("cx.grow", "Opens up when you move or fire")}`,
    move:() => T ? `<div class="ln"><span>${tr("Place, size and visibility of each button")}</span><button type="button" data-a="lay">${tr("Move the buttons")}</button></div>${range("see", "How visible the buttons are", .15, 1, .05)}${sw("left", "Second fire button on the left")}${sw("peekB", "Peek buttons")}${h4("Looking around")}${range("touch", "Turning speed", .3, 3, .05)}${range("aimS", "Turning speed while aiming", .3, 2, .05)}${range("scopeS", "Turning speed in the scope", .3, 2, .05)}${sw("invert", "Invert up and down")}${h4("Move stick")}${pickOf("stick", "Where it is", [["float","Under your thumb"],["follow","Follows your thumb"],["fixed","Stays in place"]])}${S.stick === "fixed" ? "" : range("stickR", "How far it moves", 30, 100, 2)}${h4("Buttons")}${pickOf("tAim", "Aim button", TH)}${pickOf("tCrouch", "Crouch button", TH)}${pickOf("tPeek", "Peek buttons", TH)}${h4("Help")}${sw("auto", "Fire by itself when aimed at an enemy")}${sw("help", "Aim help")}`
      : `${range("sens", "Mouse speed", .1, 4, .05)}${range("aimS", "Mouse speed while aiming", .3, 2, .05)}${range("scopeS", "Mouse speed in the scope", .3, 2, .05)}${sw("invert", "Invert up and down")}${pickOf("kAim", "Aim button", TH)}${pickOf("kCrouch", "Crouch key", TH)}${pickOf("kPeek", "Peek keys", TH)}${sw("fs", "Play in full screen")}${h4("Keys")}<p>${tr("Click one, then press the new key.")}</p><div class="keys">${Object.entries(KEYS).map(([k, [n]]) => `<button type="button" data-k="${k}" class="${binding === k ? "wait" : ""}"><span>${tr(n)}</span><kbd data-no-i18n="1">${binding === k ? "…" : esc(keyName(keyOf(k)))}</kbd></button>`).join("")}</div>${ctrlKeys() ? `<p>${tr("Ctrl and W together close a browser tab. Playing in full screen stops that in Chrome and Edge.")}</p>` : ""}`,
    pad:() => `<p>${Pad.gp ? tr("Controller connected") : tr("Connect a controller and press any button on it.")}</p>${range("padX", "Turning speed", .2, 3, .05)}${range("padY", "Up and down speed", .2, 3, .05)}${range("aimS", "Turning speed while aiming", .3, 2, .05)}${range("scopeS", "Turning speed in the scope", .3, 2, .05)}${range("padDead", "Stick dead zone", .02, .35, .01)}${sw("padInv", "Invert up and down")}${pickOf("padAim", "Aim button", TH)}${pickOf("padCr", "Crouch button", TH)}${sw("padHelp", "Aim help")}${sw("rumble", "Vibration")}${h4("Buttons")}<p>${tr("To peek, click the left or right stick while you aim.")}</p><div class="keys">${Object.keys(PADS).map(k => `<button type="button" data-k="pad:${k}" class="${binding === "pad:"+k ? "wait" : ""}"><span>${tr({menu:"Menu", last:"Swap weapon", reload:"Reload, or use", three:"Knife"}[k] || KEYS[k][0])}</span><kbd data-no-i18n="1">${binding === "pad:"+k ? "…" : tr(FInput.NAMES[padOf(k)])}</kbd></button>`).join("")}</div>`,
    gyro:() => `<p>${tr("Aim by tilting your phone, or a controller with a motion sensor.")}</p>${pickOf("gyro", "Gyro", [["off","Off"],["aim","While aiming"],["on","Always"]])}${S.gyro === "off" ? "" : `<p class="gtS" id="gtS" role="status"></p><div class="gtB" id="gtB"></div><div class="gt"><i></i></div>${range("gyroS", "Gyro speed", .5, 8, .1)}${range("gyroA", "Gyro speed while aiming", .5, 8, .1)}${sw("gyroX", "Invert left and right")}${sw("gyroY", "Invert up and down")}`}${Hid.can() ? `${h4("Controller motion sensor")}<p>${Hid.dev ? `${tr("Connected")}: <b data-no-i18n="1">${esc(Hid.name)}</b>` : tr("Works with PlayStation 4, PlayStation 5 and Switch Pro controllers.")}</p><button type="button" data-a="hid">${tr(Hid.dev ? "Choose another controller" : "Connect the motion sensor")}</button>` : T ? "" : `<p>${tr("To use a controller's motion sensor, open the game in Chrome or Edge on a computer.")}</p>`}`,
    sound:() => `${range("vol", "Sound", 0, 1, .05)}${sw("hrtf", "3D sound for headphones")}${sw("bombMsg", "Show messages about the bomb")}<p>${tr("Planting, defusing and the bomb itself are heard, not announced. Listen for where they come from.")}</p>`,
    pic:() => `${pickOf("gfx", "Graphics", [["auto","Automatic"],["low","Low"],["high","High"]])}${sw("ping", "Show ping")}<p>${tr("Everyone has the same field of view, so nobody sees more than anyone else.")}</p>`,
  };
  el.menu.innerHTML = `<div class="st"><header><h3>${tr("Settings")}</h3><small>${tr("Changes are saved as you make them")}</small></header><div class="stn" role="tablist">${TABS.map(([k, n, d]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-t="${k}" class="${k === tab ? "on" : ""}">${ico(d)}<span>${tr(n || (T ? "Touch" : "Mouse and keys"))}</span></button>`).join("")}</div><div class="pane">${pane[tab]()}</div><footer><button type="button" class="rst" data-a="reset">${tr("Reset this page")}</button>${on() ? `<button type="button" data-a="up">${tr("Back")}</button><button type="button" class="go" data-a="back">${tr("Keep playing")}</button>` : `<button type="button" class="go" data-a="back">${tr("Done")}</button>`}</footer></div>`;
  { const t = el.menu.querySelector(".stn"), b = t.querySelector(".on"); t.scrollLeft += side ? 0 : b.getBoundingClientRect().left-t.getBoundingClientRect().left-40; }
  const c = el.menu.querySelector(".cxs"); if(c){ dress(c); c.style.setProperty("--g", S.cx.gap+"px"); } drawMenu.tab = tab; if(was === tab) el.menu.querySelector(".pane").scrollTop = keep;
}
const fresh = () => { if(tab === "cross"){ dress(el.cross); const c = el.menu.querySelector(".cxs"); if(c){ dress(c); c.style.setProperty("--g", S.cx.gap+"px"); } } };
const setS = (k, v) => { if(k === "ping") Ping.set(v); if(k.startsWith("cx.")) S.cx[k.slice(3)] = v; else S[k] = v; save(); fresh(); if(k === "vol") Snd.wake(); if(k === "kAim" || k === "kCrouch") aimOn = crouchOn = false; if(["left", "stick", "see", "peekB"].includes(k)) resize(); if(k === "fs" && !v && document.fullscreenElement) document.exitFullscreen().catch(() => {}); if(k === "gfx" && R){ R.free(); R = null; location.reload(); } };
el.menu.addEventListener("input", e => { const t = e.target, k = t.dataset.s; if(!k) return; const v = t.type === "checkbox" ? t.checked : t.type === "range" ? +t.value : t.value; setS(k, v); if(t.type === "range"){ const o = t.nextElementSibling; o.textContent = fmt(k, v); } });
el.menu.addEventListener("click", async e => { const q = s => e.target.closest(s), k = q("[data-k]"), a = q("[data-a]"), t = q("[data-t]"), p = q("[data-p]"); if(k){ binding = k.dataset.k; drawMenu(); return; } if(t){ tab = t.dataset.t; binding = null; drawMenu(); if(tab === "gyro") gyroTest(); return; }
  if(p){ const n = p.dataset.p, v = p.dataset.v; if(n === "gyro" && v !== "off" && Phone.can()) await Phone.start(); setS(n, v); if(n === "gyro"){ gyroOn(); } drawMenu(); if(n === "gyro") gyroTest(); return; }
  if(!a) return; const d = a.dataset.a; if(d === "motion"){ await Phone.start(); return; } if(d === "chrome"){ location.href = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`; return; } if(d === "app"){ location.href = "/app"; return; } if(d === "back") resume(); if(d === "up" || d === "stay"){ page = "pause"; binding = null; drawMenu(); } if(d === "set" || d === "leave"){ page = d; drawMenu(); if(d === "set" && tab === "gyro") gyroTest(); } if(d === "out"){ guard(false); location.href = "/"; } if(d === "how") HowTo.open("fuse"); if(d === "inv") $("#hCode").click(); if(d === "reset" && sure(a, "Press again to reset")) resetPage(); if(d === "lay"){ menu(false); editor(true); } if(d === "hid"){ try{ await Hid.pick(); }catch(x){ hooks.toast(tr("That controller couldn't be opened.")); } if(menuOpen) drawMenu(); } if(d === "end"){ if(!sure(a.querySelector("span"), "Press again to end")) return; hooks.act("tolobby").catch(() => {}); } });
/* a dot that follows the tilt, so you can feel the speed before you play */
let gx = 0, gy = 0, gRun = 0;
const WHY = {ask:"Your phone wants your OK before it shares its motion sensor.", refused:"Motion was refused. Close this tab, open the game again, and choose Allow when it asks.", brave:"Brave turns motion sensors off on Android. Open the game in Chrome, or use our Android app.",
  blocked:"This browser is blocking the motion sensor. Allow motion sensors in its site settings, open the game in Chrome, or use our Android app.", none:"No gyro found. Some phones don't have one, and a page can't aim by tilting without it.", wait:"Starting the motion sensor…", off:"Waiting for a motion sensor", live:"Tilt to move the dot"};
/* what the gyro is doing, in words, and the buttons that help */
function gyroSay(st){ const o = $("#gtS"), b = $("#gtB"); if(!o) return; put(o, tr(WHY[st])); o.classList.toggle("bad", ["refused", "brave", "blocked", "none"].includes(st)); if(b._st === st) return; b._st = st; const droid = /Android/i.test(navigator.userAgent) && !Phone.app(), btn = (a, t) => `<button type="button" data-a="${a}">${tr(t)}</button>`; b.innerHTML = st === "ask" ? btn("motion", "Turn on the motion sensor") : droid && (st === "brave" || st === "blocked") ? btn("chrome", "Open in Chrome") + btn("app", "Get the Android app") : ""; }
let gyroTold = false;
/* a match has begun with the gyro on, but nothing is coming from it: say so, once */
function gyroCheck(){ const id = Match.id; setTimeout(() => { const st = Phone.state(); if(gyroTold || Match.id !== id || !on() || S.gyro === "off" || Hid.dev || !["refused", "brave", "blocked", "none"].includes(st)) return; gyroTold = true; hooks.toast(tr(WHY[st])); }, 4000); }
function gyroTest(){ const id = ++gRun; gx = gy = 0; gyroOn(); Phone.take(); Hid.m.take(); const loop = () => { const b = el.menu.querySelector(".gt i"); if(id !== gRun || !menuOpen || page !== "set" || tab !== "gyro" || !b) return; const p = Phone.take(), h = Hid.m.take(); gx = clamp(gx+(p[0]+h[0])*S.gyroS*(S.gyroX ? -1 : 1)*160, -130, 130); gy = clamp(gy-(p[1]+h[1])*S.gyroS*(S.gyroY ? -1 : 1)*160, -44, 44); b.style.transform = `translate(${gx.toFixed(1)}px,${gy.toFixed(1)}px)`; gyroSay(Hid.dev && performance.now()-Hid.m.at < 600 ? "live" : Phone.state()); requestAnimationFrame(loop); }; loop(); }
el.menu.addEventListener("mousedown", e => { if(binding && !e.target.closest("[data-k]")){ e.preventDefault(); press("Mouse" + e.button); } });
el.hopin.onclick = () => hooks.act("hopin").then(() => { info.humans.push(me.pid); }).catch(e => hooks.toast(e.message));

/* ======================================================================
   EVERY FRAME
   ====================================================================== */
let last = performance.now(), avg = 16;
function frame(t){
  requestAnimationFrame(frame); const dt = min(.1, (t-last)/1000); last = t; if(on() || menuOpen) padFrame(dt); if(!on()) return; if(mapErr){ setMsg("Sorry", mapErr); return; } if(!G || !D || !playTimeline(max(dt, .001))) return; if(!world || !R || !R.ready) return; step(max(dt, .001));
  /* if this device can't keep up, draw fewer dots rather than fewer frames */
  avg += (dt*1000-avg)*.03; if(S.gfx === "auto" && t > slow && dt < .09){ hot = avg > 20.5 ? hot+dt : 0; if(hot > 2.5 && R && R.level > 0){ fxTop = --R.level; slow = t+3000; avg = 16; hot = 0; } else if(avg > 24 && scaleK > .5){ scaleK = max(.5, scaleK*.86); slow = t+1500; dots(); } else if(avg < 13 && scaleK < 1){ scaleK = min(1, scaleK*1.08); slow = t+6000; dots(); } }
}
/* Every screen sees the same: a wider one is never shown more than 16:9 is, and a narrower one just loses the sides. */
const smooth = k => k*k*(3-2*k), wrapA = a => Math.atan2(sin(a), cos(a));
function lens(zoom){ const t = Math.tan(FOV/2*PI/180)/zoom, asp = vw/vh; return 2*Math.atan(asp > 16/9 ? t*(16/9)/asp : t); }
const man = f => ({who:TRY || f.look, id:f.id, an:f.an, rag:f.rag, x:f.x, y:f.y, z:f.z, yaw:f.yaw, pitch:clamp(f.pitch, -1.1, 1.1), crouch:f.cr, ln:f.ln||0, gun:f.gun, reload:f.rel > 0 ? 1-f.rel/f.relDur : 0, rd:f.relDur, dead:f.dead, slide:!!f.slide, fade:f.shield && f.alive ? .62+.2*sin(performance.now()*.012) : 1, team:cidx(f), rim:f.shield && f.alive ? 1.4 : G.me && f !== G.me && !mate(f) ? .5 : .15});
function step(dt){
  const me1 = G.me, self = me1 && P.on, c = controls(); if(mustLift){ if(c.fire) c.fire = false; else mustLift = false; } let who = null; for(const s of G.smokes.values()) s.age += dt;
  for(const f of G.men){
    if(f.dead) f.dead = min(1, f.dead + dt*2.1); f.cr = clamp(f.cr + (f.crouch ? dt*6 : -dt*6), 0, 1); f.ln = (f.ln||0)+((f.alive && f.lean || 0)-(f.ln||0))*min(1, dt*14); f.kick *= Math.exp(-dt*14); f.rel = max(0, f.rel-dt); if(f.shotAt && f.shotAt !== f.shotWas){ f.shotWas = f.shotAt; f.kick = 1; }
    if(f === me1) continue; if(f.alive || !f.rag) FAnim.track(f, dt);
    if(f.dead && !f.rag) f.rag = FAnim.fall(man(f), [f.vx||0, 0, f.vz||0], f.push || [0, .4, 0], world); else if(f.alive) f.rag = null; if(f.rag) FAnim.ragStep(f.rag, dt);
    f.walk = f.an.ph*2*PI; const beat = Math.floor(f.an.ph*2); if(f.alive && f.an.go > .5 && beat !== f.beat && f.id !== Spec.id && (f.speed||0) > 3.1 && !f.air) Snd.play("step", [f.x, f.y, f.z], mate(f) ? .45 : 1.1); f.beat = beat;
  }
  if(self){
    const zoom = D.guns[weapon()].zoom, slowK = mix(1, 1/Math.pow(zoom, .85)*(D.guns[weapon()].scope ? S.scopeS : S.aimS), P.aim)*(useMouse ? 1 : mix(1, .8, P.aim)); P.busy = c.use && !!useful() || P.use && P.prog > 0 && c.use; P.use = P.busy; if(P.busy){ P.work = useful() || P.work; c.crouch = true; }
    if(usePad && !menuOpen && !buyOpen){ const m = hypot(Pad.rx, Pad.ry); P.rim = m > .97 && P.aim < .3 ? min(1, (P.rim||0)+dt*3.2) : 0; if(m > 0){ const k = Math.pow(m, 1.9)/m*dt*slowK*(Help.on ? .58 : 1)*(1+P.rim*.55); P.yaw += Pad.rx*k*3.5*S.padX; P.pitch = clamp(P.pitch - Pad.ry*k*2.9*S.padY*(S.padInv ? -1 : 1), -1.5, 1.5); } }
    if(!menuOpen && S.gyro !== "off"){ const a = Phone.take(), b = Hid.m.take(); if(S.gyro === "on" || c.aim || P.aim > .3){ const k = mix(S.gyroS, S.gyroA/Math.pow(zoom, .85), P.aim); P.yaw += (a[0]+b[0])*k*(S.gyroX ? -1 : 1); P.pitch = clamp(P.pitch + (a[1]+b[1])*k*(S.gyroY ? -1 : 1), -1.5, 1.5); } }
    { P.yaw += look[0]*(isTouch && !useMouse ? 1 : slowK); P.pitch = clamp(P.pitch + look[1]*(isTouch && !useMouse ? 1 : slowK), -1.5, 1.5); } look = [0, 0]; { const w = clamp(-wrapA(P.yaw-(P.yawW ?? P.yaw))/dt*.011, -.05, .05), h = clamp(-(P.pitch-(P.pitW ?? P.pitch))/dt*.011, -.05, .05), k = min(1, dt*22); P.swx += (w-P.swx)*k; P.swy += (h-P.swy)*k; P.yawW = P.yaw; P.pitW = P.pitch; } aimHelp(dt, c); moveMe(dt, c); gunplay(dt, c); who = me1;
    { const e = eyeOf(); Object.assign(cam, {x:e[0], y:e[1]-P.lift-P.dip, z:e[2], yaw:P.yaw+P.ky, pitch:clamp(P.pitch+P.kp-P.dip*.25, -1.55, 1.55)}); } cam.fov = lens(mix(1, zoom, smooth(P.aim))*(1-.045*P.slK*(1-P.aim))); if(R.world) cam.y = min(cam.y, P.y + (HIGH-(HIGH-LOW)*P.cr) - .06);
  }else{
    look = [0, 0]; const now = performance.now()/1000; if(me1 && P.dead && (now-P.dead < 2.2 || G.open && now < P.back+2.5)){ const k = G.by[P.killer], h = min(1, (now-P.dead)*1.5); cam.x = P.x; cam.z = P.z; cam.y = P.y + mix(1.5, .5, h); if(k){ const yaw = Math.atan2(k.x-cam.x, -(k.z-cam.z)); cam.yaw = turn(cam.yaw, yaw, min(1, dt*5)); cam.pitch = mix(cam.pitch, Math.atan2(k.y+1.2-cam.y, hypot(k.x-cam.x, k.z-cam.z)), min(1, dt*5)); } cam.roll = h*.25; }
    else{ const f = Spec.now(); if(f){ who = f; const far = hypot(cam.x-f.x, cam.z-f.z) > 3 || Spec.was !== f.id; Spec.was = f.id; { const l = (f.ln||0)*D.rules.lean; cam.x = f.x+cos(f.yaw)*l; cam.z = f.z+sin(f.yaw)*l; } cam.y = f.y + mix(EYE, EYE_LOW, f.cr) - .06*abs(f.ln||0); cam.yaw = far ? f.yaw : turn(cam.yaw, f.yaw, min(1, dt*20)); cam.pitch = far ? f.pitch : mix(cam.pitch, f.pitch, min(1, dt*20)); P.kick = f.kick; } else{ const m = D.maps[G.map], a = now*.05; cam.x = sin(a)*8; cam.z = cos(a)*12; cam.y = m.theme === "bath" ? 2.6 : 11; cam.pitch = -.55; cam.yaw = -a; } cam.roll = 0; } cam.fov = lens(1);
  }
  if(self) cam.roll = P.slK*.035 - P.ln*.15; else if(who) cam.roll = -(who.ln||0)*.15; P.shake = max(0, P.shake-dt*2.2); if(P.shake > 0){ const s = P.shake*P.shake*.035; cam.yaw += rnd(-s, s); cam.pitch += rnd(-s, s); cam.roll += rnd(-s, s); }
  /* the picture */
  Snd.roof(performance.now()/1000); const people = G.men.filter(f => f !== me1 && (f.alive || f.dead) && !(who === f) && !(f.dead >= 1 && G.phase === "freeze")).map(man);
  let view = null; if(who && G.phase){
    const mine = who === me1, w = mine ? weapon() : who.gun, o = [cam.x, cam.y, cam.z], sunny = R.sun && world.ray(...o, ...R.sun, 60) >= 60 ? 1 : 0; step.sun = mix(step.sun ?? sunny, sunny, min(1, dt*8)); const q = mine ? P : who, sd = cos(cam.yaw)*(q.vx||0)+sin(cam.yaw)*(q.vz||0);
    view = {who:who.id+"|"+G.round, gun:w, team:cidx(who), look:mine ? P.look : 0, slide:mine ? P.sl > 0 : !!who.slide, aim:mine ? P.aim : 0, kick:P.kick, stab:mine ? P.stab : w === "knife" ? who.kick : 0, sun:step.sun, flash:P.flash, walk:mine ? P.walk : who.walk/1, move:mine ? (P.ground ? clamp(P.speed/5, 0, 1) : 0) : clamp((who.speed || 0)/5, 0, 1), side:clamp(sd/5, -1, 1), crouch:mine ? P.cr : who.cr, air:mine ? !P.ground : !!who.air, vy:mine ? P.vy : 0,
      swayX:mine ? P.swx : 0, swayY:mine ? P.swy : 0, toss:mine ? P.toss : 0, nade:P.tossK, reload:mine ? P.rel > 0 ? 1-P.rel/P.relDur : 0 : who.rel > 0 ? 1-who.rel/who.relDur : 0, rd:mine ? P.relDur : who.relDur, empty:mine ? magNow(w) <= 0 : who.mag <= 0,
      work:mine ? P.busy ? P.work : "" : who.prog > 0 ? who.team === G.att ? "Plant" : "Defuse" : "", prog:mine ? P.prog || 0 : who.prog, kit:!!((mine ? P.gear : who.gear) & 2), hide:mine && D.guns[w].scope && P.aim > .9};
    view.empty0 = view.empty; if(!mine){ P.flash -= dt; }
  }
  const b = G.bomb, now = performance.now()/1000; R.frame({cam, people, view, bomb:b && (b.s === "planted" || b.s === "dropped" || b.s === "defused") ? {p:b.p, r:.6, led:b.s === "planted" && (G.led || 0) > now} : null, nades:G.nades, loot:[...G.loot.values()].map(o => { const h = min(1, (performance.now()-o.at)/320); return {k:o.k, r:o.r+(1-h)*3, p:[o.p[0], o.p[1]+(1-h*h)*.9, o.p[2]], lit:o.id === G.lit}; }), smokes:[...G.smokes.values()]}, dt); hud(dt, who);
}
requestAnimationFrame(frame);

/* ---------- for the page ---------- */
window.Match = {
  /* the play style, and aim help by itself. With a value: set it */
  easy(v){ if(v !== undefined){ S.easy = S.help = S.padHelp = !!v; save(); } return !!S.easy; },
  help(v){ if(v !== undefined){ S.help = S.padHelp = !!v; save(); } return !!S.help; },
  padOn:() => !!Pad.gp,
  init(h){ hooks = h; }, data:dataReady, icon, pic, sounds:() => Snd.load(), S, editor, settings:() => menu(true), get active(){ return on(); }, wake:() => { Snd.wake(); full(); },
  show(i, m, c, h){ const moved = info && info.id === i.id && info.host !== i.host; info = i; me = m; code = c; if(host !== h){ host = h; if(menuOpen) drawMenu(); } if(on() && Match.id === i.id){ if(moved){ TL.newest = -1; net(++gen, i.id); } return; } if(EDIT) editor(false); document.body.classList.add("playing"); Match.id = i.id; G = null; mapErr = ""; TL.q = []; TL.newest = -1; TL.rt = null; Object.assign(O, {n:0, seq:0, q:[]}); freshMe(); aimOn = crouchOn = buyOpen = boardOn = false; Snd.load(); menu(false); Ping.mount(root, me && me.pid, () => G ? G.men.filter(f => f.pid).map(f => [f.pid, f.name]) : []); gyroOn(); gyroCheck(); el.feed.innerHTML = ""; el.big.hidden = el.death.hidden = el.killb.hidden = true; if(!F3D.supported()) mapErr = "This browser can't show 3D (WebGL 2). Update it, or try Chrome."; setMsg("Getting the match", ""); net(++gen, i.id); resize(); if(isTouch && window.AndroidApp) AndroidApp.play(true); },
  hide(){ if(!on()) return; if(window.AndroidApp) AndroidApp.play(false); Phone.stop(); gen++; document.body.classList.remove("playing"); Match.id = null; G = null; if(document.pointerLockElement) document.exitPointerLock(); menu(false); try{ screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); }catch(e){} if(document.fullscreenElement) document.exitFullscreen().catch(() => {}); resize(); },
  _:{get G(){ return G; }, P, cam, TL, O, Q, held, look:(x, y) => { look[0] += x; look[1] += y; }, get R(){ return R; }, get world(){ return world; }, step, openBuy, shopTap, canBuy, atFeet, grab, dropHeld, Snd, useful, fall:v => { fallback = v; }, setTouch:v => { isTouch = v; useMouse = !v; usePad = false; resize(); }, lens, man, set:(k, v) => { S[k] = v; }, get pad(){ return usePad; }, pick, reload, toss, Spec, melee, inspect, pingSpot, happen, killed, deathCard, shopKey, bombKnown},
};
})();
