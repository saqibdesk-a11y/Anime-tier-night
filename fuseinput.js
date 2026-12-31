/* Last Fuse, controllers and motion aiming.
   FInput.Gyro turns the way you tilt a phone (or a controller with a motion sensor) into turning on screen.
   FInput.Pad reads a controller: sticks, buttons, vibration.                                                       */
(function(){
'use strict';
const {sin, cos, PI, hypot, min, max, abs} = Math, DEG = PI/180, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* Turning speeds come in degrees a second around the device's own axes: x to the right, y up, z out of the screen
   (counter-clockwise is positive). Output: how far to turn right and up, in radians. */
class Motion{
  constructor(){ this.bias = [0,0,0]; this.still = 0; this.avg = [0,0,0]; this.g = [.8,.6]; this.x = 0; this.y = 0; this.at = 0; }
  /* w: turning speed [right axis, up axis, out of the screen]; a: gravity along [up axis, out], or null; dt in seconds */
  add(w, a, dt){
    if(!(dt > 0) || dt > .1 || !w.every(isFinite)) return; this.at = performance.now();
    /* lying still on a table, a sensor still reports a tiny turn. Learn it and take it away. */
    const k = min(1, dt*5); let rough = 0; for(let i = 0; i < 3; i++){ rough = max(rough, abs(w[i]-this.avg[i])); this.avg[i] += (w[i]-this.avg[i])*k; } this.still = rough < .45 && w.every((v, i) => abs(v-this.bias[i]) < 4) ? this.still+dt : 0; if(this.still > .7) for(let i = 0; i < 3; i++) this.bias[i] += (this.avg[i]-this.bias[i])*min(1, dt*2);
    if(a){ const l = hypot(a[0], a[1]); if(l > 2){ const q = min(1, dt*4); this.g[0] += (abs(a[0])/l-this.g[0])*q; this.g[1] += (abs(a[1])/l-this.g[1])*q; } }
    /* turning on the spot counts the same whether the screen is upright or flat */
    const v = w.map((q, i) => q-this.bias[i]), l = hypot(...this.g) || 1, up = v[0], turn = -(v[1]*this.g[0]+v[2]*this.g[1])/l, sp = hypot(up, turn), soft = sp < 1.2 ? (sp/1.2)**1.5 : 1;
    this.x += turn*soft*dt*DEG; this.y += up*soft*dt*DEG;
  }
  take(){ const r = [this.x, this.y]; this.x = this.y = 0; return r; }
}

/* ---------- the phone's own sensor ----------
   Three ways in: our Android app (reads the sensor itself), the page's motion events, and the newer Gyroscope object.
   Some browsers send motion events with nothing in them (Brave on Android does, on purpose), so silence is looked into. */
const Phone = {
  m:new Motion(), on:false, asked:false, refused:false, seen:0, side:false, why:"", gyro:null, asking:null, since:0,
  app:() => !!window.AndroidMotion,
  can:() => Phone.app() || "DeviceMotionEvent" in window && navigator.maxTouchPoints > 0,
  mustAsk:() => !Phone.app() && typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function",
  apple:/iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1,
  /* iPhones only ask when it follows a tap. Newer Chrome has the same question but answers it from its settings. Resolves to true when the sensor may be used. */
  async start(){
    if(!this.can()) return false; if(this.on) return true;
    if(this.mustAsk() && !this.asked){
      if(!this.asking) this.asking = DeviceMotionEvent.requestPermission().then(r => { this.asked = r === "granted"; this.refused = !this.asked; }, () => {}).then(() => { this.asking = null; });
      await this.asking; if(!this.asked) return false; if(this.on) return true;
    }
    this.on = true; this.why = ""; this.since = performance.now();
    if(this.app()){ let ok = false; try{ ok = AndroidMotion.start(); }catch(e){} if(!ok) this.why = "none"; return true; }
    addEventListener("devicemotion", this.hear); const at = this.since; setTimeout(() => { if(this.on && this.since === at && !this.seen) this.lookInto(); }, 1500); return true;
  },
  stop(){ if(this.on){ this.on = false; if(this.app()){ try{ AndroidMotion.stop(); }catch(e){} } removeEventListener("devicemotion", this.hear); if(this.gyro){ try{ this.gyro.stop(); }catch(e){} this.gyro = null; } } this.seen = 0; this.m.take(); },
  hear(e){ const r = e.rotationRate; if(!r || r.alpha == null || r.beta == null || Phone.gyro) return; Phone.why = ""; Phone.seen = performance.now(); const g = e.accelerationIncludingGravity; Phone.m.add(...Phone.turned([r.alpha, r.beta, r.gamma], g ? [g.x||0, g.y||0, g.z||0] : null, Phone.angle()), clamp((e.interval > 1 ? e.interval/1000 : e.interval) || 1/60, .002, .05)); },
  /* nothing came: is it the browser, a setting, or does the phone have no gyro? */
  async lookInto(){
    if(navigator.brave) this.why = "brave"; else{ try{ if((await navigator.permissions.query({name:"gyroscope"})).state === "denied") this.why = "blocked"; }catch(e){} }
    if(!this.on || this.seen) return; if(this.why) return; if(!window.Gyroscope){ this.why = "none"; return; }
    try{ const g = new Gyroscope({frequency:60}); let last = 0; g.onerror = e => { if(!Phone.seen) Phone.why = e.error && e.error.name === "NotAllowedError" ? "blocked" : "none"; };
      g.onreading = () => { if(!Phone.on) return; Phone.gyro = g; Phone.why = ""; Phone.seen = performance.now(); const dt = last ? (g.timestamp-last)/1000 : 0; last = g.timestamp; Phone.m.add(...Phone.turned([g.x/DEG, g.y/DEG, g.z/DEG], null, Phone.angle()), min(.05, dt)); }; g.start();
      setTimeout(() => { if(Phone.on && !Phone.seen && !Phone.why) Phone.why = "none"; }, 1500); }catch(e){ this.why = e.name === "SecurityError" ? "blocked" : "none"; }
  },
  /* "live", or what is in the way: ask, refused, brave, blocked, none, wait, off */
  state(){ if(!this.can()) return "off"; if(this.seen && performance.now()-this.seen < 1000) return "live"; if(this.refused) return this.apple ? "refused" : navigator.brave ? "brave" : "blocked"; if(!this.on) return this.mustAsk() && !this.asked ? "ask" : "wait"; return this.why || "wait"; },
  /* the app keeps readings until they are fetched: "x,y,z,gx,gy,gz,seconds;..." in degrees a second */
  take(){ if(this.on && this.app()){ let s = ""; try{ s = AndroidMotion.read(); }catch(e){} if(s){ this.seen = performance.now(); const turn = this.angle(); for(const q of s.split(";")){ const v = q.split(",").map(Number); if(v.length === 7) this.m.add(...this.turned(v.slice(0, 3), v.slice(3, 6), turn), v[6]); } } } return this.m.take(); },
  angle(){ const a = screen.orientation ? screen.orientation.angle : window.orientation||0; return a + (Phone.side ? 90 : 0); },
  /* the phone's axes, seen from how it's being held (0, 90, 180 or 270 degrees) */
  turned(w, g, deg){ const c = cos(deg*DEG), s = sin(deg*DEG); return [[w[0]*c-w[1]*s, w[0]*s+w[1]*c, w[2]], g ? [g[0]*s+g[1]*c, g[2]] : null]; },
};

/* ---------- a controller's sensor. Browsers only allow this in Chrome and Edge on a computer, after you pick it once ---------- */
const SONY5 = [0x0ce6, 0x0df2], SONY4 = [0x05c4, 0x09cc, 0x0ba0], PRO = 0x2009, LSB = 2000/32768;
const Hid = {
  m:new Motion(), dev:null, name:"", last:0, n:0,
  can:() => "hid" in navigator,
  filters:[...SONY5, ...SONY4].map(p => ({vendorId:0x054c, productId:p})).concat({vendorId:0x057e, productId:PRO}),
  known:d => Hid.filters.some(f => f.vendorId === d.vendorId && f.productId === d.productId),
  async pick(){ if(!this.can()) return false; const l = await navigator.hid.requestDevice({filters:this.filters}); return l[0] ? this.open(l[0]) : false; },
  async again(){ if(!this.can() || this.dev) return !!this.dev; try{ const d = (await navigator.hid.getDevices()).find(this.known); return d ? await this.open(d) : false; }catch(e){ return false; } },
  async open(d){ if(!d.opened) await d.open(); this.dev = d; this.name = d.productName || "Controller"; this.last = 0; d.addEventListener("inputreport", e => { const r = Hid.read(d.vendorId, d.productId, e.reportId, e.data); if(!r) return; const t = performance.now(), dt = Hid.last ? min(.05, (t-Hid.last)/1000) : 0; Hid.last = t; Hid.n++; Hid.m.add(r.w, r.a, dt); }); try{ await this.wake(d); }catch(e){ console.warn("controller motion", e); } return true; },
  /* over Bluetooth, Sony's controllers leave the sensor out until you ask for a certain page; Nintendo's needs switching on */
  async wake(d){
    if(d.vendorId === 0x054c){ try{ await d.receiveFeatureReport(SONY5.includes(d.productId) ? 0x05 : 0x02); }catch(e){} return; }
    const wait = ms => new Promise(r => setTimeout(r, ms)); for(const c of [0x02, 0x04]) try{ await d.sendReport(0x80, new Uint8Array([c])); await wait(60); }catch(e){}
    const sub = (c, ...a) => d.sendReport(0x01, new Uint8Array([this.n++ & 15, 0,1,0x40,0x40, 0,1,0x40,0x40, c, ...a])); await sub(0x40, 1); await wait(80); await sub(0x03, 0x30);
  },
  /* one message from the controller -> turning speed and gravity, on the same axes as above */
  read(vendor, product, id, v){
    const at = i => v.getInt16(i, true); let o = -1;
    if(vendor === 0x054c){ if(SONY5.includes(product)) o = id === 0x01 && v.byteLength >= 27 ? 15 : id === 0x31 ? 16 : -1; else o = id === 0x01 && v.byteLength >= 24 ? 12 : id === 0x11 ? 14 : -1; if(o < 0 || v.byteLength < o+12) return null; const w = [at(o)*LSB, at(o+2)*LSB, at(o+4)*LSB]; return {w, a:[at(o+8)/835, at(o+10)/835]}; }
    if(vendor === 0x057e && id === 0x30 && v.byteLength >= 48){ const w = [0,0,0], a = [0,0]; for(let k = 0; k < 3; k++){ const b = 12+k*12; w[0] -= at(b+8)*LSB/3; w[1] += at(b+10)*LSB/3; w[2] -= at(b+6)*LSB/3; a[0] += at(b+4)/418/3; a[1] += at(b)/418/3; } return {w, a}; } return null;
  },
};

/* ---------- sticks and buttons ---------- */
const NAMES = ["A / ✕", "B / ○", "X / □", "Y / △", "LB / L1", "RB / R1", "LT / L2", "RT / R2", "View / Share", "Menu / Options", "Left stick press", "Right stick press", "D-pad up", "D-pad down", "D-pad left", "D-pad right"];
const Pad = {
  now:new Array(17).fill(false), was:new Array(17).fill(false), lx:0, ly:0, rx:0, ry:0, id:"", gp:null, at:0,
  /* reads the controller once a frame. True if you touched it since last time. */
  poll(dead = .12){
    let gp = null; try{ for(const g of navigator.getGamepads ? navigator.getGamepads() : []) if(g && g.connected && g.buttons.length >= 12 && (!gp || g.timestamp > gp.timestamp)) gp = g; }catch(e){} this.gp = gp; [this.was, this.now] = [this.now, this.was]; if(!gp){ this.now.fill(false); this.lx = this.ly = this.rx = this.ry = 0; return false; }
    this.id = gp.id; for(let i = 0; i < 17; i++){ const b = gp.buttons[i]; this.now[i] = !!b && (b.value > (this.was[i] ? .25 : .4) || b.pressed && i !== 6 && i !== 7); }
    const st = (x, y, d) => { const l = hypot(x, y); if(l < d) return [0, 0]; const k = min(1, (l-d)/(.96-d))/l; return [x*k, y*k]; }; [this.lx, this.ly] = st(gp.axes[0]||0, gp.axes[1]||0, max(.1, dead)); [this.rx, this.ry] = st(gp.axes[2]||0, gp.axes[3]||0, dead);
    return this.now.some((v, i) => v && !this.was[i]) || hypot(this.lx, this.ly, this.rx, this.ry) > .3;
  },
  down(i){ return this.now[i] && !this.was[i]; }, up(i){ return !this.now[i] && this.was[i]; },
  buzz(strong, weak, ms){ const v = this.gp && this.gp.vibrationActuator; if(v && v.playEffect) try{ const p = v.playEffect("dual-rumble", {duration:ms, strongMagnitude:clamp(strong, 0, 1), weakMagnitude:clamp(weak, 0, 1)}); if(p && p.catch) p.catch(() => {}); }catch(e){} },
};
window.FInput = {Motion, Phone, Hid, Pad, NAMES};
})();
