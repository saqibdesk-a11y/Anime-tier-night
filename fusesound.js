/* Last Fuse, everything you hear: real recordings (sounds/fuse.pack, see art/fuse_sounds.py) placed around you.
   Near and far, left and right, behind you, behind walls, and the echo of the place you're in.
   Used by fusematch.js:  const Snd = FSound({cam, world:() => world, guns:() => D.guns, map:() => id, set:S}); */
(function(){
'use strict';
const {sin, cos, hypot, min, max, floor, random} = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + random()*(b-a);
/* how far each sound carries, in metres */
const REACH = {step:22, shot:140, quiet:30, gundrop:22, land:22, reload:18, boom:160, blast:300, clink:26, beep:85, plant:32, defuse:36, armed:85, off:85, ten:110, slide:24, swing:14, stab:20, fall:26, smoke:45, back:18};
/* how loud each gun is */
const LOUD = {ak47:2.95, m4a1:2.2, mp5:3.1, nova:3.2, awp:3.15, glock:2.75, deagle:3.45, galil:.98, mac10:.58, xm:1.2, ssg:.6, lmg:.46, usp:.88, knife:.6};
/* evens the recordings out: measured, so that guns are the loudest thing and everything you do yourself sits under them. [your own, somebody else's] */
const TRIM = {bolt:[.36,.6], sell:[.53,1], slide:[.4,.75], land:[.66,1], kill:[.81,1], stab:[.73,1], step:[.57,1.6], hit:[1.8,1.8], clink:[1.5,2], ui:[2,2], plant:[1,1.8], defuse:[1,2.7]}, BUY = {vest:.32, helmet:.21, kit:.78, glock:.27, usp:.27, deagle:.27};
/* the recordings made from far away */
const FAR = {deagle:.35, xm:3.4, mac10:3, lmg:3.2};
/* what's under your feet */
const SOFT = {peak:1, cove:1}, WOOD = {wood:1, timber:1, planks:1};
/* planting and defusing, step by step: how far along (0-1), which sound, how loud */
const PLANT = [[.01,"cloth0",.75],[.19,"put",.9],[.27,"cloth2",.6],[.34,"key",.55],[.42,"key",.55],[.50,"key",.55],[.60,"key",.55],[.68,"key",.55],[.76,"key",.55],[.88,"latch",.7]];
const DEFUSE = [[.01,"latch",.95],[.05,"cloth2",.6],[.12,"tool",.75],[.22,"tool",.7],[.31,"cloth1",.4],[.38,"tool",.75],[.48,"tool",.7],[.57,"tool",.75],[.66,"cloth2",.45],[.73,"tool",.75],[.82,"tool",.75],[.93,"snip",.9]];

window.FSound = ({cam, world, guns, map, set}) => {
  const Snd = {
    ctx:null, out:null, raw:null, buf:{}, turn:{}, inside:0, roofAt:0,
    async load(){ if(this.raw) return; this.raw = {}; try{ const b = await (await fetch("/fuse.pack?v=" + (window.__AGN_VER__ || ""))).arrayBuffer(), n = new DataView(b).getUint32(0, true); this.data = new Uint8Array(b, 4+n); this.raw = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); }catch(e){ this.raw = null; console.error(e); } },
    /* one recording, unpacked the first time it's needed (8-bit mu-law, 32 kHz) */
    clip(n){ if(this.buf[n]) return this.buf[n]; const r = this.raw && this.raw[n]; if(!r) return null; const b = this.ctx.createBuffer(1, r[1], 32000), d = b.getChannelData(0); for(let i = 0; i < r[1]; i++){ const u = ~this.data[r[0]+i] & 255, m = ((u & 15) << 3) + 132 << (u >> 4 & 7); d[i] = (u & 128 ? 132-m : m-132) / 32768; } return this.buf[n] = b; },
    /* plays a recording; when there are several takes (ak470, ak471...) they alternate, so bursts don't sound copied */
    rec(to, n, vol = 1, rate = 1, delay = 0, from = 0, len = 0){ if(!this.raw) return false; if(!this.raw[n]){ let k = 0; while(this.raw[n+k]) k++; if(!k) return false; n += this.turn[n] = ((this.turn[n] ?? -1) + 1 + (k > 2 ? floor(random()*(k-1)) : 0)) % k; } const b = this.clip(n); if(!b) return false; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime+max(0, delay); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; if(len){ g.gain.setValueAtTime(vol, t+max(0, len-.03)); g.gain.linearRampToValueAtTime(.0001, t+len); } s.connect(g); g.connect(to); len ? s.start(t, from, len) : s.start(t); return s; },
    wake(){
      this.load(); if(!this.ctx){ const A = window.AudioContext || window.webkitAudioContext; if(!A) return; const c = this.ctx = new A({latencyHint:"interactive"}), G = v => { const g = c.createGain(); g.gain.value = v; return g; };
        /* everything -> volume -> ears ringing after a blast -> kept from clipping */
        const lim = c.createDynamicsCompressor(); lim.threshold.value = -13; lim.knee.value = 9; lim.ratio.value = 6; lim.attack.value = .002; lim.release.value = .16; this.out = G(1); this.ears = c.createBiquadFilter(); this.ears.type = "lowpass"; this.ears.frequency.value = 20000; this.out.connect(this.ears); this.ears.connect(lim); lim.connect(c.destination);
        /* the echo: a short one outside, a longer and brighter one under a roof */
        const room = (len, die, dull) => { const n = floor(len*c.sampleRate), b = c.createBuffer(2, n, c.sampleRate); for(let k = 0; k < 2; k++){ const d = b.getChannelData(k); let y = 0; for(let i = 0; i < n; i++){ const t = i/c.sampleRate; y += ((random()*2-1) - y)*dull; d[i] = y*Math.exp(-t*die)*(t < .012 ? t/.012*.4 : 1); } for(const q of [.019, .031, .047, .073]) d[floor((q+k*.004)*c.sampleRate)] += .5*Math.exp(-q*die); } const v = c.createConvolver(); v.buffer = b; return v; };
        this.wetOut = G(.5); this.wetIn = G(0); const a = room(1.5, 4.2, .16), b = room(1.1, 5.2, .42); this.sendOut = G(1); this.sendIn = G(1); this.send = G(1); this.send.connect(a); this.send.connect(b); a.connect(this.wetOut); b.connect(this.wetIn); this.wetOut.connect(this.out); this.wetIn.connect(this.out);
        const n = c.createBuffer(1, c.sampleRate*2, c.sampleRate), d = n.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = random()*2-1; this.noise = n; }
      if(this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); this.level();
    },
    level(){ if(this.out) this.out.gain.value = window.Juice && Juice.muted() ? 0 : set.vol; },
    /* is there a roof over you? asked a few times a second */
    roof(t){ const w = world(); if(!this.ctx || !w || t < this.roofAt) return; this.roofAt = t+.35; const r = w.ray(cam.x, cam.y, cam.z, 0, 1, 0, 14) < 14 || map() === "bath" ? 1 : 0; if(r !== this.inside){ this.inside = r; const n = this.ctx.currentTime; this.wetIn.gain.setTargetAtTime(r ? .75 : 0, n, .15); this.wetOut.gain.setTargetAtTime(r ? .12 : .5, n, .15); } },
    /* a blast close by dulls your hearing for a moment */
    ring(k){ if(!this.ctx || k < .2) return; const f = this.ears.frequency, t = this.ctx.currentTime; f.cancelScheduledValues(t); f.setValueAtTime(max(500, 2600-2100*k), t); f.setValueAtTime(max(500, 2600-2100*k), t+.25*k); f.exponentialRampToValueAtTime(20000, t+.8+1.9*k); this.tone(this.out, t+.02, 1.2+1.2*k, .035*k, 5200, 5100); },
    /* where a sound is, compared with you. echo: how much of it bounces around */
    place(p, reach, echo = .1, wall = 1500){
      const c = this.ctx, g = c.createGain(), wet = v => { if(v){ const s = c.createGain(); s.gain.value = v; g.connect(s); s.connect(this.send); } };
      if(!p){ g.connect(this.out); wet(echo); return {to:g, d:0}; }
      const dx = p[0]-cam.x, dy = (p[1]||0)-cam.y, dz = p[2]-cam.z, d = hypot(dx, dy, dz); if(d > reach) return null; let k = Math.pow(1-d/reach, 1.8)/(1+d*.045), to = g; const w = world(), hid = d > 2.5 && w && !w.clear(cam.x, cam.y, cam.z, p[0], (p[1]||0)+.5, p[2]);
      const side = d < .5 ? 0 : (dx*cos(cam.yaw)+dz*sin(cam.yaw))/d, front = d < .5 ? 1 : (dx*sin(cam.yaw)-dz*cos(cam.yaw))/d, clear = (set.hrtf ? 20000 : front < 0 ? 20000-14500*Math.pow(-front, .7) : 20000)/(1+d*.012), cut = hid ? min(wall, clear) : clear;
      if(cut < 18000){ const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cut; f.Q.value = .3; f.connect(g); to = f; } if(hid) k *= .82; g.gain.value = k; wet(echo*(1+d*.03));
      if(set.hrtf && c.createPanner){ const q = c.createPanner(); q.panningModel = "HRTF"; q.distanceModel = "linear"; q.rolloffFactor = 0; const L = d || 1, x = side, z = -front, y = clamp(dy/L, -1, 1); if(q.positionX){ q.positionX.value = x; q.positionY.value = y; q.positionZ.value = z; } else q.setPosition(x, y, z); g.connect(q); q.connect(this.out); }
      else if(c.createStereoPanner){ const q = c.createStereoPanner(); q.pan.value = clamp(side, -1, 1)*.86*min(1, d/2.5); g.connect(q); q.connect(this.out); } else g.connect(this.out);
      return {to, d};
    },
    hiss(to, t, len, vol, type, f0, f1, q = .7){ const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(max(30, f1), t+len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t+len); s.connect(f); f.connect(g); g.connect(to); s.start(t, random()*1.2, len+.02); },
    tone(to, t, len, vol, f0, f1 = f0, type = "sine"){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(max(20, f1), t+len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t+.006); g.gain.exponentialRampToValueAtTime(.0008, t+len); o.connect(g); g.connect(to); o.start(t); o.stop(t+len+.02); },
    /* a soft chord for the start and end of rounds */
    chord(to, t, list, len, vol){ list.forEach((f, i) => { this.tone(to, t+i*.07, len, vol, f, f, "triangle"); this.tone(to, t+i*.07, len*.8, vol*.35, f*2.003, f*2.003); }); },
    hush(){ for(const s of this.mine || []) if(s) try{ s.stop(); }catch(e){} this.mine = null; },
    underfoot(p){ const w = world(), m = w && p && (() => { const h = {}; w.ray(p[0], (p[1]||0)+.3, p[2], 0, -1, 0, .7, h); return h.any ? F3D.MATS[h.mat] : ""; })(); return WOOD[m] ? "wstep" : SOFT[map()] && !m || m === "sand" ? "sstep" : "step"; },
    /* the sounds of work on the bomb, one for each point passed between two moments */
    work(was, now, plant, p){ if(now <= was) return; for(const [at, n, v] of plant ? PLANT : DEFUSE) if(was < at && now >= at) this.play(plant ? "plant" : "defuse", p, [n, v]); },
    play(name, p, a){
      if(!this.ctx || this.ctx.state !== "running" || !this.raw) return; const GN = guns(), W = name === "shot" && GN[a], quiet = W && W.quiet, wet = {shot:quiet ? .06 : .3, boom:.5, blast:.8, step:.05, beep:.16, plant:.1, defuse:.1, armed:.2, off:.2, ten:.2, land:.08, gundrop:.12, clink:.12, reload:.06}[name] ?? (p ? .08 : 0);
      const w = this.place(p, name === "shot" && (quiet || a === "knife") ? REACH.quiet : REACH[name] || 40, wet, name === "shot" || name === "boom" ? 1700 : name === "step" ? 1300 : name === "beep" || name === "armed" || name === "off" || name === "plant" || name === "defuse" ? 2300 : 1500); if(!w) return;
      let trim = name === "reload" ? (guns()[a[0]].slot === 1 ? .26 : a[0] === "lmg" ? .87 : guns()[a[0]].tube ? 1.2 : .53) * (p ? 1.5 : 1) : name === "buy" ? BUY[a] || .5 : (TRIM[name] || [1, 1])[p ? 1 : 0]; if(trim !== 1){ const g = this.ctx.createGain(); g.gain.value = trim; g.connect(w.to); w.to = g; }
      const t = this.ctx.currentTime, to = w.to, H = this.hiss.bind(this), T = this.tone.bind(this), X = this.rec.bind(this), far = w.d;
      switch(name){
        case "shot": { if(a === "knife"){ X(to, "swing", p ? .7 : .36, rnd(.93, 1.07)); break; } const j = rnd(.975, 1.025), v = LOUD[a] || .8; if(far > 34) X(to, a+"far", v*2.1*(FAR[a] || 1), j); else{ X(to, a, v*(p ? 1.2 : .78), j); if(far > 14) X(to, a+"far", v*(FAR[a] || 1)*(far-14)/20, j); } break; }
        case "whiz": X(to, "whiz", .75, rnd(.92, 1.1)); break;
        case "stab": X(to, "stab", 1, rnd(.94, 1.06)); break;
        case "step": X(to, this.underfoot(p || [cam.x, cam.y-1.6, cam.z]), .36*(a||1), rnd(.92, 1.08)); break;
        case "slide": X(to, "slide", p ? .9 : .55, rnd(.95, 1.06)); break;
        case "land": X(to, "land", .5*(a||1)); break;
        case "hit": X(to, "thud", .42, rnd(.96, 1.05)); if(a) X(to, "dink", .6, rnd(.98, 1.03)); break;
        case "kill": X(to, "kill", .62, a ? min(1.35, 1+(a-1)*.06) : 1, .03); break;
        case "hurt": X(to, "land", .85, 1.35); X(to, "thud", .4, .7); break;
        case "fall": X(to, "cloth", .8, .85); X(to, "land", .8, .75, .28); break;
        case "reload": { const [g, d] = a, Q = GN[g], L = []; if(Q.tube){ const n = FAnim.shells(d); for(let i = 0; i < n; i++) L.push(X(to, "shell", .55, rnd(.95, 1.05), .17+i*.38)); L.push(X(to, "pump", .5, Q.pump ? 1 : 1.12, d-.50)); }
          else{ const M = FAnim.TIMES(g), k = g === "lmg" ? .88 : 1; if(Q.slot === 1) L.push(X(to, "reloadpistol", .6, k, M.out*d-.15, .04, .30), X(to, "reloadpistol", .8, k, M.inn*d-.16, .64, .42), X(to, "reloadpistol", .6, k, M.bolt*d-.05, 1.24, .34)); else L.push(X(to, "reloadlong", .75, k, M.out*d-.24, .12, .36), X(to, "reloadlong", .6, k, M.inn*d-.06, .98, .17), Q.bolt ? X(to, "bolt", .5, g === "ssg" ? 1.1 : 1, (M.bolt-.06)*d+.08) : X(to, "reloadlong", .6, k, M.bolt*d-.03, 1.16, .40)); }
          L.push(X(to, "cloth", .22, 1, .02)); if(!p) this.mine = L; break; }
        case "bolt": { const Q = GN[a]; X(to, Q.pump ? "pump" : "bolt", .5, a === "ssg" ? 1.12 : 1, Q.pump ? .3 : .45); break; }
        case "click": X(to, "dry", .5); break;
        case "low": X(to, "low", .2+.5*a, 1.15); break;
        case "draw": { const Q = GN[a]; if(a === "knife"){ X(to, "knife", .42); X(to, "cloth2", .2); } else if(Q && Q.slot === 1){ X(to, "cloth2", .32, 1.1); X(to, "draw", .34, 1.12, .12); } else{ X(to, "cloth", .3, rnd(.95, 1.05)); X(to, "draw", .42, rnd(.94, 1.02), .16); } break; }
        case "buy": { const Q = GN[a]; if(!Q){ if(a === "vest") X(to, "strap", .6); else if(a === "helmet"){ X(to, "strap", .5); X(to, "helm", .6, 1, .2); } else if(a === "kit"){ X(to, "cloth0", .4); X(to, "tool", .4, 1, .2); } else{ X(to, "cloth2", .4); X(to, "latch", .4, .9, .1); } } else{ X(to, "cloth", .28); if(Q.slot === 1) X(to, "reloadpistol", .55, 1, .1, 1.24, .34); else if(Q.tube) X(to, "pump", .4, 1, .12); else if(Q.bolt) X(to, "bolt", .4, 1, .1); else X(to, "reloadlong", .55, a === "lmg" ? .85 : 1, .1, 1.16, .40); } break; }
        case "sell": X(to, "cloth1", .5); break;
        case "gundrop": X(to, "gundrop", .55, rnd(.93, 1.07)); break;
        case "pin": X(to, "latch", .4, 1.25); break;
        case "throw": X(to, "swing", .45, .8); X(to, "cloth2", .3); break;
        case "clink": X(to, "bounce", .5, rnd(.9, 1.15)); break;
        case "smoke": H(to, t, 1.6, .3, "bandpass", 3200, 900, .5); break;
        case "boom": X(to, "boom", 1.5, rnd(.95, 1.05)); if(p) this.ring(clamp(1.15-far/9, 0, 1)); break;
        case "blast": X(to, "blast", 2.2); if(p) this.ring(clamp(1.2-far/30, 0, 1)); break;
        case "plant": case "defuse": X(to, a[0], a[1]*(p ? 1.25 : .8), a[0] === "key" ? 1 : rnd(.94, 1.06)); break;
        case "beep": X(to, "beep", a ? 1 : .85, a ? 1.12 : 1); break;
        case "armed": X(to, "armed", 1); break;
        case "off": X(to, "off", 1.1); break;
        case "ten": X(to, "ten", .9); break;
        case "tick": T(to, t, .05, .09, 740, 740, "triangle"); break;
        case "go": this.chord(to, t, [392, 587], .32, .13); break;
        case "win": this.chord(to, t, [392, 494, 587, 784], .85, .11); break;
        case "lose": this.chord(to, t, [392, 349, 294], .8, .1); break;
        case "up": this.chord(to, t, [587, 880], .28, .11); X(to, "draw", .3, 1.1); break;
        case "back": X(to, "cloth0", p ? .5 : .4, 1.1); if(!p) this.chord(to, t+.02, [294, 440], .35, .07); break;
        case "ping": T(to, t, .16, .16, 1175, 1175); T(to, t+.09, .26, .13, 1568, 1568); break;
        case "last": this.chord(to, t, [220, 330], .9, .12); break;
        case "ui": X(to, "ui", .3); break;
        case "no": X(to, "no", .4); break;
      }
    },
  };
  return Snd;
};
})();
