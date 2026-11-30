/* Shared Anime Arcade Juice Engine: rich multi-layered Web Audio synthesis inspired by
   Persona 5, Nintendo Switch, JRPG menus, and Japanese game shows (zero external files needed!),
   plus canvas confetti, radial neon bursts, screen shake, and global mute toggle. */
(function(){
  if(window.Juice) return;
  const REDUCED = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
  let ac = null;
  let muted = false;
  let hapticsOn = true;
  try{
    muted = localStorage.getItem("gn:muted") === "1";
    hapticsOn = localStorage.getItem("gn:haptics") !== "0";
  }catch(e){}

  /* ---------- Cross-Platform Mobile Haptics (Android vibrate + iOS 17.4+ Safari Taptic switch) ---------- */
  const HAPTIC_PATTERNS = {
    soft: 25,
    tap: 35,
    pop: 45,
    card: [30, 35, 45],
    turn: [35, 45, 50],
    warn: [70, 40, 70],
    boom: [110, 45, 160],
    win: [40, 50, 40, 50, 120],
  };
  const HAPTIC_PRIO = {soft:1, tap:2, pop:3, card:4, turn:4, warn:5, boom:6, win:6};
  let iosSwitchLabel = null, lastHapticAt = 0, lastHapticPrio = 0;
  const isIOSWebKit = /iP(hone|ad|od)/.test(navigator.userAgent || "") && !window.MSStream;
  function iosTapticTick(){
    if(!isIOSWebKit || !document.body) return;
    try{
      if(!iosSwitchLabel){
        const wrap = document.createElement("div");
        wrap.setAttribute("aria-hidden", "true");
        wrap.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.001;pointer-events:none;overflow:hidden;z-index:-1";
        const inp = document.createElement("input");
        inp.type = "checkbox"; inp.id = "agn-haptic-sw"; inp.tabIndex = -1;
        inp.setAttribute("switch", "");
        const lbl = document.createElement("label");
        lbl.htmlFor = "agn-haptic-sw";
        wrap.append(inp, lbl);
        document.body.appendChild(wrap);
        iosSwitchLabel = lbl;
      }
      iosSwitchLabel.click();
    }catch(e){}
  }
  function haptic(kind="tap", fromGesture=false){
    if(!hapticsOn) return false;
    const now = performance.now();
    const prio = HAPTIC_PRIO[kind] || 2;
    // Prevent rapid double-calls (e.g. click + sfx.click) from cancelling the motor before it spins up!
    if(now - lastHapticAt < 65 && prio <= lastHapticPrio) return true;
    lastHapticAt = now;
    lastHapticPrio = prio;
    const pat = HAPTIC_PATTERNS[kind] ?? kind;
    // 1. Native Android APK hardware Vibrator bridge (guaranteed crisp hardware haptics!)
    if(window.AndroidHaptic){
      try{
        if(Array.isArray(pat)) window.AndroidHaptic.pattern("0," + pat.join(","));
        else window.AndroidHaptic.vibrate(Number(pat) || 30);
        return true;
      }catch(e){}
    }
    if(typeof navigator !== "undefined" && typeof navigator.vibrate === "function"){
      // browsers refuse (and log an error) until the person has tapped the page at least once
      if(navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
      try{ return !!navigator.vibrate(pat); }catch(e){ return false; }
    } else if(fromGesture){
      iosTapticTick();
      return true;
    }
    return false;
  }
  function testHaptic(){
    lastHapticAt = performance.now(); lastHapticPrio = 99;
    if(window.AndroidHaptic){
      try{ window.AndroidHaptic.pattern("0,60,40,100"); return {supported: true, ok: true, native: true}; }catch(e){}
    }
    if(typeof navigator !== "undefined" && typeof navigator.vibrate === "function"){
      try{ return {supported: true, ok: !!navigator.vibrate(200)}; }catch(e){ return {supported: true, ok: false}; }
    }
    if(isIOSWebKit){ iosTapticTick(); return {supported: true, ok: true}; }
    return {supported: false, ok: false};
  }
  function setHaptics(on){
    hapticsOn = !!on;
    try{ localStorage.setItem("gn:haptics", hapticsOn ? "1" : "0"); }catch(e){}
    if(hapticsOn){ lastHapticAt = 0; haptic("pop", true); }
  }
  const TAP_SEL = "button:not(:disabled):not([data-haptest]), a.gcard, a.noren-back, .opt:not(:disabled), .pack:not(:disabled), .tab, [role='tab'], .card, .disc, .av-tile, .th-tile, .rb-stall, .chips button:not(:disabled), .seg button:not(:disabled), .seg3 button:not(:disabled), .vcard:not(:disabled)";
  const POP_SEL = "a.gcard, .btn.primary, .f-btn.primary, .pwa-go";
  // Fire inside click (guaranteed Android Chrome & Brave User Activation v2!)
  document.addEventListener("click", e => {
    if(!e.isTrusted) return;
    const el = e.target && e.target.closest ? e.target.closest(TAP_SEL) : null;
    if(!el) return;
    haptic(el.matches(POP_SEL) ? "pop" : "tap", true);
  }, {passive: true, capture: true});

  function ctx(){
    if(muted) return null;
    if(!ac){
      const C = window.AudioContext || window.webkitAudioContext;
      if(!C) return null;
      ac = new C();
    }
    if(ac.state === "suspended") ac.resume().catch(()=>{});
    return ac;
  }

  // Warm bell/koto harmonic voice (fundamental + octave shimmer + optional filter sweep)
  function bell(freq, dur=0.22, vol=0.13, delay=0, slideTo=null, type="triangle"){
    const c = ctx(); if(!c) return;
    const t0 = c.currentTime + delay;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o1.type = type; o2.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    o2.frequency.setValueAtTime(freq * 2.003, t0); // slight detuned anime shimmer
    if(slideTo){
      o1.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      o2.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo * 2.003), t0 + dur);
    }
    const g2 = c.createGain(); g2.gain.value = 0.35;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination);
    o1.start(t0); o2.start(t0);
    o1.stop(t0 + dur + 0.03); o2.stop(t0 + dur + 0.03);
  }

  // Filtered noise swoosh / percussive snap
  function sweepNoise(dur=0.12, vol=0.11, delay=0, fStart=900, fEnd=3800, q=1.8){
    const c = ctx(); if(!c) return;
    const t0 = c.currentTime + delay;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for(let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.3);
    const src = c.createBufferSource(); src.buffer = buf;
    const flt = c.createBiquadFilter(); flt.type = "bandpass"; flt.Q.value = q;
    flt.frequency.setValueAtTime(fStart, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(c.destination);
    src.start(t0);
  }

  // Punchy synth note through resonant lowpass (for Persona / arcade brass & buzzers)
  function synth(freq, dur=0.18, vol=0.12, delay=0, type="sawtooth", cutStart=2600, cutEnd=500, slideTo=null){
    const c = ctx(); if(!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(), flt = c.createBiquadFilter(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    flt.type = "lowpass"; flt.Q.value = 3.2;
    flt.frequency.setValueAtTime(cutStart, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(120, cutEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(flt); flt.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  /* ---------- Studio Sample Engine (Real Playing Cards + Expressive Game SFX) ---------- */
  const SFX_KEYS = ["card","deal","flip","slide","clack","click","reverse","wild","warn","boom","tick","win"];
  const rawBufs = {};   // key -> ArrayBuffer
  const decBufs = {};   // key -> AudioBuffer
  const loading = {};
  let warmed = false;

  function fetchSample(key){
    if(rawBufs[key] || loading[key]) return loading[key] || Promise.resolve(rawBufs[key]);
    loading[key] = fetch(`/sounds/sfx${key}`)
      .then(r => r.ok ? r.arrayBuffer() : null)
      .then(ab => {
        if(ab){
          rawBufs[key] = ab;
          decodeIfReady(key);
        }
        return ab;
      })
      .catch(() => null);
    return loading[key];
  }

  function decodeIfReady(key){
    const c = ctx();
    if(!c || !rawBufs[key] || decBufs[key]) return;
    try{
      // slice(0) so decodeAudioData never detaches our cached ArrayBuffer
      c.decodeAudioData(rawBufs[key].slice(0), buf => { decBufs[key] = buf; }, () => {});
    }catch(e){}
  }

  function warmSamples(){
    if(warmed || muted) return;
    warmed = true;
    // Warm card + tactile UI samples first, then the rest
    SFX_KEYS.forEach(k => fetchSample(k));
  }
  document.addEventListener("pointerdown", () => { if(!muted){ ctx(); warmSamples(); } }, {passive: true, once: true});

  // One overall level for every sample: game sounds sit in the background instead of blasting.
  const MASTER = 0.4;
  function playSample(key, vol=0.72, jitter=0.06, baseRate=1.0, maxDur=0){
    if(muted) return;
    vol *= MASTER;
    const c = ctx();
    const rate = baseRate * (jitter ? (1 + (Math.random() - 0.5) * jitter) : 1);
    if(c && decBufs[key]){
      try{
        const src = c.createBufferSource();
        src.buffer = decBufs[key];
        src.playbackRate.value = rate;
        const g = c.createGain();
        g.gain.setValueAtTime(vol, c.currentTime);
        if(maxDur > 0){
          const fadeAt = c.currentTime + Math.max(0.05, maxDur - 0.06);
          g.gain.setValueAtTime(vol, fadeAt);
          g.gain.linearRampToValueAtTime(0.0001, c.currentTime + maxDur);
        }
        src.connect(g); g.connect(c.destination);
        src.start(0);
        if(maxDur > 0) src.stop(c.currentTime + maxDur + 0.02);
        return;
      }catch(e){}
    }
    // Kick off Web Audio buffer load for subsequent zero-latency calls
    fetchSample(key).then(() => decodeIfReady(key));
    // Immediate real-MP3 fallback on very first cold tap (never falls back to ding-ding!)
    try{
      const a = new Audio(`/sounds/sfx${key}`);
      a.volume = Math.min(1, vol);
      a.playbackRate = rate;
      a.play().catch(() => {});
      if(maxDur > 0) setTimeout(() => { try{ a.pause(); }catch(e){} }, maxDur * 1000);
    }catch(e){}
  }

  const sfx = {
    // UI taps stay quiet: a soft, short tick, never a loud bubble on every button
    click(){
      haptic("soft");
      playSample("click", 0.32, 0.06, 1.15, 0.12);
    },
    pop(){
      haptic("pop");
      playSample("click", 0.36, 0.06, 1.05, 0.14);
    },
    // Real playing card flick off the deck (UNO / Skull / Who Am I)
    deal(){
      haptic("soft");
      playSample("deal", 0.78, 0.10, 1.0, 0.45);
    },
    // Real playing card placement slap on the felt!
    card(){
      haptic("card");
      playSample("card", 0.85, 0.09, 1.0, 0.50);
    },
    // Real crisp card deck hit / flip
    flip(){
      haptic("card");
      playSample("flip", 0.76, 0.08, 1.0, 0.55);
    },
    // Crisp card glide across the tabletop felt
    slide(){
      haptic("card");
      playSample("slide", 0.78, 0.08, 1.0, 0.55);
    },
    // Real tactile wooden coaster / tile clack
    clack(){
      haptic("card");
      playSample("clack", 0.80, 0.09, 1.0, 0.45);
    },
    // Subtle crisp card-flick turn cue (short, tactile, zero ringtone!)
    turn(){
      haptic("turn");
      playSample("deal", 0.56, 0.05, 1.16, 0.34);
    },
    // Crisp physical air-whip reverse
    reverse(){
      haptic("card");
      playSample("reverse", 0.70, 0.06, 1.0, 0.65);
    },
    // Dramatic anime magic sparkle whoosh (Wild / +4 / Power play!)
    wild(){
      haptic("turn");
      playSample("wild", 0.72, 0.04, 1.0, 0.95);
    },
    // Expressive comedic game-show bass buzzer
    warn(){
      haptic("warn");
      playSample("warn", 0.66, 0.04, 1.0, 0.75);
    },
    // Punchy dramatic impact boom (Skull trap / Assassin!)
    boom(){
      haptic("boom");
      playSample("boom", 0.76, 0.05, 1.0, 1.25);
    },
    // Authentic crisp mechanical clock tick
    tick(){
      haptic("soft");
      playSample("tick", 0.48, 0.04, 1.0, 0.22);
    },
    // Celebratory arcade game-show victory fanfare!
    win(){
      haptic("win");
      playSample("win", 0.76, 0.02, 1.0, 1.45);
    },
  };

  function confetti(opts={}){
    if(REDUCED()) return;
    const count = opts.count || 75;
    const colors = opts.colors || ["#FF3E78", "#00E0FF", "#FFC83D", "#00D4AA", "#B56BFF", "#FFFFFF"];
    const cvs = document.createElement("canvas");
    cvs.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:400";
    document.body.appendChild(cvs);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    cvs.width = W * dpr; cvs.height = H * dpr;
    const c = cvs.getContext("2d"); c.scale(dpr, dpr);
    const ox = opts.x ?? W * 0.5, oy = opts.y ?? H * 0.38;
    const parts = Array.from({length: count}, () => {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 11;
      return {
        x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5.5,
        w: 6 + Math.random() * 6, h: 4 + Math.random() * 4,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.28,
        col: colors[Math.floor(Math.random() * colors.length)], life: 1,
      };
    });
    const tStart = performance.now();
    function frame(now){
      const dt = Math.min(0.05, (now - tStart) / 1000);
      c.clearRect(0, 0, W, H);
      let alive = 0;
      for(const p of parts){
        p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.vx *= 0.985; p.rot += p.vr;
        p.life -= 0.011;
        if(p.life <= 0 || p.y > H + 30) continue;
        alive++;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
        c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        c.restore();
      }
      if(alive > 0 && dt < 3.4) requestAnimationFrame(frame);
      else cvs.remove();
    }
    requestAnimationFrame(frame);
  }

  function shake(el=document.body, power=7){
    if(REDUCED() || !el) return;
    el.animate([
      {transform:"translate3d(0,0,0)"},
      {transform:`translate3d(${-power}px,${power*0.4}px,0)`},
      {transform:`translate3d(${power}px,${-power*0.4}px,0)`},
      {transform:`translate3d(${-power*0.6}px,${power*0.2}px,0)`},
      {transform:`translate3d(${power*0.4}px,0,0)`},
      {transform:"translate3d(0,0,0)"},
    ], {duration:340, easing:"cubic-bezier(.36,.07,.19,.97)"});
  }

  function burst(x, y, color="#FF3E78"){
    if(REDUCED()) return;
    const ring = document.createElement("div");
    ring.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;border:3px solid ${color};box-shadow:0 0 24px ${color};pointer-events:none;z-index:390`;
    document.body.appendChild(ring);
    ring.animate([
      {transform:"scale(.4)", opacity:1},
      {transform:"scale(5.5)", opacity:0},
    ], {duration:460, easing:"cubic-bezier(.16,1,.3,1)"}).onfinish = () => ring.remove();
  }

  function setMuted(m){
    muted = !!m;
    try{ localStorage.setItem("gn:muted", muted ? "1" : "0"); }catch(e){}
    document.querySelectorAll("[data-juice-mute]").forEach(b => {
      b.setAttribute("aria-pressed", String(muted));
      b.innerHTML = muted ? MUTE_OFF : MUTE_ON;
      b.title = muted ? "Unmute sound" : "Mute sound";
    });
  }
  const MUTE_ON = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
  const MUTE_OFF = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

  function mountMute(container){
    const host = container || document.querySelector("header.top, .bar .wrap");
    if(!host || host.querySelector("[data-juice-mute]") || host.querySelector("#soundBtn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "iconbtn"; b.dataset.juiceMute = "1";
    b.setAttribute("aria-pressed", String(muted));
    b.innerHTML = muted ? MUTE_OFF : MUTE_ON;
    b.title = muted ? "Unmute sound" : "Mute sound";
    b.setAttribute("aria-label", b.title);
    b.onclick = () => { setMuted(!muted); if(!muted) sfx.click(); };
    const before = host.querySelector(":scope > .timer");
    before ? host.insertBefore(b, before) : host.appendChild(b);
  }

  window.Juice = {sfx, haptic, testHaptic, hapticsEnabled: () => hapticsOn, setHaptics, confetti, shake, burst, muted: () => muted, setMuted, toggleMute: () => setMuted(!muted), mountMute};
})();

/* Calm re-renders. Game screens redraw from scratch on every room update (someone joins, votes,
   changes a setting), which used to replay every fade-in and made the page look like it refreshed.
   This watches what gets added: an element that comes back with the same content within a minute
   keeps still, while anything genuinely new still animates in. Looping animations and one-off
   effects (ripples, bursts, confetti, pops, shakes) are left alone. */
(function(){
  if(window.__calmRerender) return;
  window.__calmRerender = true;
  const WINDOW = 60000;
  const SKIP = /ripple|burst|confetti|spark|pop|shake|fly|toast|flip|fx|pulse|wave|dot/i;
  const seen = new Map();
  const sig = el => el.tagName + "|" + el.className + "|" + (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 90);
  function check(el, now){
    const cls = typeof el.className === "string" ? el.className : "";
    if(SKIP.test(cls)) return;
    const cs = getComputedStyle(el);
    if(cs.animationName === "none" || cs.animationIterationCount === "infinite") return;
    const k = sig(el);
    const last = seen.get(k);
    if(last && now - last < WINDOW){ el.style.animationDuration = "0s"; el.style.animationDelay = "0s"; }  // jump to the end state (some elements only appear at the end)
    seen.set(k, now);
  }
  function sweep(){ const now = performance.now(); for(const [k, t] of seen) if(now - t > WINDOW) seen.delete(k); }
  const mo = new MutationObserver(muts => {
    const now = performance.now();
    for(const m of muts) for(const n of m.addedNodes){
      if(n.nodeType !== 1 || n.closest(".af-scrim,.acc-scrim,.wn-scrim,.th-scrim,.howto-scrim,.pk-feed")) continue;
      check(n, now);
      n.querySelectorAll("*").forEach(el => check(el, now));
    }
  });
  const start = () => mo.observe(document.body, {childList: true, subtree: true});
  document.body ? start() : document.addEventListener("DOMContentLoaded", start);
  setInterval(sweep, 30000);
})();
