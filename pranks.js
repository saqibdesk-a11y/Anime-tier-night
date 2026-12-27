/* Pranks: things players throw at each other for fun. They fly from the thrower's seat to the target's,
   land with a sound and leave a short mark on the target's picture. They never change the game.
   The server says what you may throw (room.prankKinds) and sends recent throws (room.pranks).
   Usage: Pranks.mount({act, seat: pid => element or null}); Pranks.update(room, me, {hide}) after every
   update. Without a seat function, a thrown thing flies between the players' biggest visible pictures
   ([data-pid] elements). Tapping anyone's picture opens the tray aimed at them, unless the picture is
   part of a game move (inside a button or link); in Werewolf the same goes for seats that aren't moves.
   Sounds are files in /sounds named after each prank (fart.mp3, kiss.wav...), plus whoosh for the throw. */
(function(){
  const KINDS = {
    fart:        {e:"💨", name:"Fart",          verb:"farted on"},
    bomb:        {e:"💣", name:"Bomb",          verb:"dropped a bomb on"},
    duck:        {e:"🦆", name:"Duck",          verb:"threw a duck at"},
    pigeon:      {e:"🕊️", name:"Pigeon",        verb:"fed a pigeon to"},
    balloon:     {e:"💦", name:"Water balloon", verb:"soaked"},
    curse:       {e:"📜", name:"Curse charm",   verb:"cursed"},
    goldfish:    {e:"🐟", name:"Goldfish",      verb:"slapped a goldfish on"},
    takoyaki:    {e:"🐙", name:"Takoyaki",      verb:"pelted takoyaki at"},
    kiss:        {e:"💋", name:"Kiss",          verb:"kissed"},
    fahhh:       {e:"😩", name:"Fahhh",         verb:"went FAHHH at"},
    booing:      {e:"👎", name:"Boo them",      verb:"got the crowd to boo"},
    hearts:      {e:"💗", name:"Floating hearts",verb:"sent hearts to"},
    crown:       {e:"👑", name:"Flower crown",  verb:"crowned"},
    boo:         {e:"👻", name:"Boo",           verb:"haunted"},
    chill:       {e:"❄️", name:"Chill",         verb:"froze"},
  };
  const css = `
  .pk-fab{position:fixed;left:max(14px,env(safe-area-inset-left,0px));bottom:calc(var(--chat-lift,0px) + 16px + env(safe-area-inset-bottom,0px));z-index:35;width:56px;height:56px;border-radius:50%;border:2px solid var(--night,#1B1F4B);background:var(--gold,#D9A441);color:var(--ink,#1E1A2E);display:grid;place-items:center;cursor:pointer;font-size:26px;box-shadow:0 10px 26px -8px rgba(0,0,0,.7);transition:transform .15s}
  .pk-fab:active{transform:scale(.92)}
  .pk-fab.cool{background:conic-gradient(var(--gold,#D9A441) calc(var(--p,1) * 360deg),color-mix(in srgb,var(--gold,#D9A441) 35%,var(--night,#1B1F4B)) 0)}
  .pk-fab.cool span{opacity:.5}
  .pk-fab b{position:absolute;inset:0;display:grid;place-items:center;font:900 16px var(--body,system-ui);color:var(--ink,#1E1A2E)}
  .pk-scrim{position:fixed;inset:0;z-index:265;background:rgba(4,6,14,.74);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:grid;align-items:end;justify-items:center;animation:pkfade .18s ease-out}
  @media (min-width:760px){.pk-scrim{align-items:center}}
  @keyframes pkfade{from{opacity:0}}
  .pk-sheet{width:min(520px,100%);max-height:86vh;overflow:auto;overscroll-behavior:contain;background:linear-gradient(180deg,var(--night-2,#12172B),var(--night,#0A0D18));color:var(--fg,#F4F6FF);border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 18%,transparent));border-radius:0 0 0 0;padding:12px 16px calc(18px + env(safe-area-inset-bottom,0px));font-family:var(--body,system-ui);box-shadow:0 -24px 60px rgba(0,0,0,.84);animation:pkup .26s cubic-bezier(.22,1,.36,1)}
  @media (min-width:760px){.pk-sheet{border-radius:0;padding-top:16px}}
  @keyframes pkup{from{transform:translateY(42px);opacity:0}}
  .pk-handle{width:40px;height:4px;border-radius:0;background:color-mix(in srgb,var(--fg) 22%,transparent);margin:0 auto 10px}
  @media (min-width:760px){.pk-handle{display:none}}
  .pk-head{display:flex;align-items:center;gap:8px;margin-bottom:12px}
  .pk-head h2{font:700 22px/1.15 var(--display,sans-serif);margin:0;flex:1;color:var(--fg,#F4F6FF)}
  .pk-head button{border:1px solid var(--line,color-mix(in srgb,var(--fg) 14%,transparent));background:color-mix(in srgb,var(--fg) 7%,transparent);color:var(--fg,#F4F6FF);border-radius:0;height:36px;min-width:36px;padding:0 12px;font:700 13px var(--body,system-ui);cursor:pointer;transition:background .15s,transform .12s}
  .pk-head button:active{transform:scale(.94)}
  .pk-items{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
  @media (max-width:420px){.pk-items{grid-template-columns:repeat(4,1fr)}}
  .pk-items button{border:1.5px solid var(--line,color-mix(in srgb,var(--fg) 10%,transparent));background:color-mix(in srgb,var(--fg) 5%,transparent);border-radius:0;padding:10px 4px 8px;display:grid;justify-items:center;gap:3px;cursor:pointer;font:700 12px/1.2 var(--body,system-ui);color:var(--fg,#F4F6FF);transition:transform .12s,border-color .15s,background .15s}
  .pk-items button:active{transform:scale(.93)}
  .pk-items button span{font-size:28px;line-height:1.1}
  .pk-items button.on{border-color:var(--lantern,#FF3E78);background:color-mix(in srgb,var(--lantern,#FF3E78) 20%,color-mix(in srgb,var(--fg) 6%,transparent));box-shadow:none}
  .pk-items button:disabled,.pk-people button:disabled{opacity:.42;cursor:not-allowed}
  .pk-wait{font:700 13.5px var(--body,system-ui);color:var(--gold,#FFC83D);margin:-4px 0 10px}
  .pk-sheet h3{font:800 12px var(--body,system-ui);text-transform:uppercase;letter-spacing:.07em;margin:16px 0 9px;color:var(--muted,#97A3C6)}
  .pk-people{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:10px}
  .pk-people button{border:0;background:none;padding:0;display:grid;justify-items:center;gap:5px;cursor:pointer;font:700 12.5px var(--body,system-ui);color:var(--fg,#F4F6FF);min-width:0;transition:transform .12s}
  .pk-people button:active{transform:scale(.93)}
  .pk-people .pic{width:54px;height:54px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:var(--night-3,#1B2340);border:2px solid color-mix(in srgb,var(--fg) 16%,transparent);font-weight:900;font-size:20px;box-shadow:0 0 0 0 var(--lantern,#FF3E78);transition:box-shadow .15s,border-color .15s}
  .pk-people .pic img{width:100%;height:100%;object-fit:cover;object-position:50% 20%}
  .pk-people button:hover .pic,.pk-people button:focus-visible .pic{border-color:var(--lantern,#FF3E78);box-shadow:none}
  .pk-people b{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pk-err{color:#FF6B8A;font-size:13.5px;font-weight:700;min-height:1.3em;margin-top:8px}
  .pk-fly{position:fixed;left:0;top:0;z-index:70;pointer-events:none;font-size:38px;line-height:1;will-change:transform}
  .pk-fx{position:fixed;left:0;top:0;z-index:69;pointer-events:none;font-size:24px;line-height:1;will-change:transform,opacity}
  .pk-mark{position:fixed;z-index:68;pointer-events:none;border-radius:50%;display:grid;place-items:center}
  .pk-feed{position:fixed;left:50%;top:calc(70px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:66;display:grid;gap:6px;justify-items:center;pointer-events:none;width:min(92vw,420px)}
  .pk-feed div{background:rgba(15,20,40,.92);color:var(--fg,#F4F6FF);border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 20%,transparent));-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border-radius:0;padding:7px 15px;font:700 13.5px/1.3 var(--body,system-ui);box-shadow:0 12px 28px -8px rgba(0,0,0,.75);animation:pkfeed 3.4s forwards;text-align:center}
  @keyframes pkfeed{0%{opacity:0;transform:translateY(-8px)}10%,80%{opacity:1;transform:none}100%{opacity:0}}
  .pk-back{position:fixed;left:50%;bottom:calc(var(--chat-lift,0px) + 86px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:66;border:0;border-radius:0;padding:11px 18px;background:var(--lantern,#F2603A);color:var(--on-lantern,#1E1A2E);font:900 15px var(--body,system-ui);cursor:pointer;box-shadow:0 12px 30px -8px rgba(0,0,0,.8);animation:pkpop .35s cubic-bezier(.3,1.6,.5,1)}
  .pk-back i{position:absolute;left:14px;right:14px;bottom:4px;height:3px;border-radius:2px;background:rgba(30,26,46,.35);transform-origin:left;animation:pkdrain 5s linear forwards}
  @keyframes pkpop{from{transform:translateX(-50%) scale(.4);opacity:0}}
  @keyframes pkdrain{to{transform:scaleX(0)}}
  .pk-shake{animation:pkshake .5s}
  .pk-on [data-pid]{cursor:pointer}
  @keyframes pkshake{20%{translate:-5px 2px}40%{translate:5px -2px}60%{translate:-3px 1px}80%{translate:3px 0}}`;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

  let act = null, seatOf = pid => anyFace(pid), room = null, me = null, seen = null, close = null, backBtn = null;
  const fab = document.createElement("button");
  fab.className = "pk-fab"; fab.type = "button"; fab.hidden = true; fab.title = "Prank someone"; fab.setAttribute("aria-label", "Prank someone");
  fab.innerHTML = '<span>💣</span><b hidden></b>';
  const feed = document.createElement("div"); feed.className = "pk-feed"; feed.setAttribute("aria-live", "polite");

  /* ---------- sound: effects from /sounds, played through Web Audio ---------- */
  let sound = (()=>{ try{ return localStorage.getItem("gn:prankSound") !== "off"; }catch(e){ return true; } })(), ctx = null;
  const buffers = {}, VOL = {whoosh:.35, bomb:.85}, MAX_DUR = {bomb: 2.1};
  function audio(){
    if(!ctx){ try{ ctx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){ return null; } }
    if(ctx.state === "suspended") ctx.resume().catch(()=>{});
    return ctx;
  }
  // phones only allow sound after the first tap on the page
  ["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, () => audio(), {once:true, capture:true}));
  function load(name){
    if(!buffers[name]) buffers[name] = fetch(`/sounds/${name}`).then(r => r.arrayBuffer()).then(b => audio().decodeAudioData(b)).catch(() => null);
    return buffers[name];
  }
  async function playSound(name){
    if(!sound) return;
    const c = audio(); if(!c) return;
    const buf = await load(name); if(!buf) return;
    const src = c.createBufferSource(), g = c.createGain();
    const vol = VOL[name] ?? 1;
    const cap = MAX_DUR[name] || 0;
    src.buffer = buf; g.gain.setValueAtTime(vol, c.currentTime);
    if(cap > 0 && buf.duration > cap){
      g.gain.setValueAtTime(vol, c.currentTime + Math.max(0.1, cap - 0.3));
      g.gain.linearRampToValueAtTime(0.0001, c.currentTime + cap);
    }
    src.connect(g); g.connect(c.destination); src.start();
    if(cap > 0 && buf.duration > cap) src.stop(c.currentTime + cap + 0.03);
  }
  const SOUND = new Proxy({}, {get: (_, name) => () => playSound(name)});

  /* ---------- where things are on screen ---------- */
  function center(el){ const r = el.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2, w: r.width}; }
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const area = el => { const r = el.getBoundingClientRect(); return r.width * r.height; };
  // the biggest visible picture of that player is their seat or token; small ones are marks, slips and chat
  const anyFace = pid => [...document.querySelectorAll(`[data-pid="${CSS.escape(pid)}"]`)].filter(visible).sort((a, b) => area(b) - area(a))[0] || null;
  function fromPoint(pid){ const el = seatOf(pid); if(el) return center(el); return {x: window.innerWidth/2, y: window.innerHeight + 40, w: 60}; }
  function toPoint(pid){ const el = seatOf(pid); if(el) return center(el); return {x: window.innerWidth/2, y: window.innerHeight*.35, w: 80}; }
  function spawn(cls, text, x, y, size){
    const s = document.createElement("span"); s.className = cls; s.textContent = text;
    if(size) s.style.fontSize = size + "px";
    s.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    document.body.appendChild(s); return s;
  }
  // particles that burst out of a point and fade
  function burst(p, chars, n, spread, dur, up=0){
    for(let i = 0; i < n; i++){
      const a = Math.random()*Math.PI*2, d = spread*(.4 + Math.random()*.6), s = spawn("pk-fx", chars[i % chars.length], p.x, p.y, 16 + Math.random()*14);
      s.animate([{transform:`translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(.4)`, opacity:1},
                 {transform:`translate(${p.x + Math.cos(a)*d}px,${p.y + Math.sin(a)*d - up}px) translate(-50%,-50%) scale(1)`, opacity:0}],
                {duration: dur*(.7 + Math.random()*.5), easing:"cubic-bezier(.1,.8,.3,1)"}).onfinish = ()=>s.remove();
    }
  }
  // a mark that stays on the target's picture for a while and follows it if the table redraws
  function mark(pid, html, ms, cls=""){
    const m = document.createElement("div"); m.className = "pk-mark " + cls; m.innerHTML = html; document.body.appendChild(m);
    const end = performance.now() + ms;
    (function follow(){
      const el = seatOf(pid);
      if(!el || performance.now() > end){ m.animate([{opacity:1},{opacity:0}], {duration:400}).onfinish = ()=>m.remove(); return; }
      const r = el.getBoundingClientRect();
      Object.assign(m.style, {left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px"});
      requestAnimationFrame(follow);
    })();
  }
  function shake(pid){ const el = seatOf(pid); if(!el || calm()) return; el.classList.remove("pk-shake"); void el.offsetWidth; el.classList.add("pk-shake"); setTimeout(()=>el.classList.remove("pk-shake"), 600); }

  const IMPACT = {
    fart(p, pid){ burst(p, ["💨","☁️"], 9, p.w*.9, 1400, 10); mark(pid, '<span style="font-size:22px;position:absolute;right:-10px;top:-10px">🤢</span>', 4000); },
    bomb(p, pid){ burst(p, ["💥","🔥","💣","💨"], 18, p.w*1.45, 950, 15); shake(pid);
      mark(pid, '<span style="font-size:24px;position:absolute;right:-8px;top:-10px">💥</span>', 6000, "pk-soot"); },
    duck(p, pid){ shake(pid); burst(p, ["🦆","🪶","💦"], 10, p.w*1.05, 1100, 25);
      mark(pid, '<span style="position:absolute;left:50%;top:-34%;transform:translateX(-50%);font-size:28px;animation:pkbob .8s ease-in-out infinite">🦆</span>', 6500); },
    pigeon(p, pid){ shake(pid); burst(p, ["🕊️","🪶","🍞","🌾"], 12, p.w*1.1, 1250, 35);
      mark(pid, '<span style="position:absolute;left:50%;top:-34%;transform:translateX(-50%);font-size:28px;animation:pkbob .9s ease-in-out infinite">🕊️</span><span style="position:absolute;right:-6px;bottom:-6px;font-size:18px">🍞</span>', 6500); },
    balloon(p, pid){ burst(p, ["💧","💦"], 12, p.w, 900); mark(pid, '<span style="position:absolute;inset:0;border-radius:50%;background:linear-gradient(180deg,rgba(90,170,255,.55),rgba(90,170,255,.15));"></span><span style="position:absolute;bottom:-14px;left:40%;font-size:16px">💧</span>', 5000); },
    curse(p, pid){ mark(pid, '<span style="position:absolute;left:50%;top:-6%;transform:translateX(-50%) rotate(-6deg);width:34%;height:96%;background:#F7EED7;border:2px solid #B3261E;border-radius:3px;box-shadow:0 4px 10px rgba(0,0,0,.4);display:grid;place-items:center;color:#B3261E;font:900 14px/1 serif;writing-mode:vertical-rl">呪</span>', 8000);
      burst(p, ["💜","✴️"], 6, p.w*.8, 1200); },
    goldfish(p, pid){ shake(pid); burst(p, ["💧"], 6, p.w*.7, 700); mark(pid, '<span style="position:absolute;left:50%;top:-30%;transform:translateX(-50%);font-size:26px;animation:pkbob 1s ease-in-out infinite">🐟</span>', 6000); },
    takoyaki(p, pid){ burst(p, ["🟤","🟫","🐙"], 10, p.w*.8, 900); mark(pid, '<span style="position:absolute;inset:18%;border-radius:50%;background:radial-gradient(circle at 30% 40%,#5a2e12 0 12%,transparent 13%),radial-gradient(circle at 65% 60%,#5a2e12 0 9%,transparent 10%),radial-gradient(circle at 50% 25%,#7a3e18 0 7%,transparent 8%)"></span>', 5000); },
    hearts(p){ burst(p, ["💗","💖","🏮"], 12, p.w, 1600, 60); },
    booing(p, pid){ burst(p, ["👎","🍅"], 10, p.w*1.1, 1100, -20); shake(pid); },
    kiss(p, pid){ burst(p, ["💕","💗"], 6, p.w*.8, 1300, 40);
      mark(pid, '<span style="position:absolute;right:-6%;top:42%;font-size:22px;transform:rotate(-18deg)">💋</span>', 8000); },
    fahhh(p, pid){ shake(pid);
      mark(pid, '<span style="position:absolute;left:50%;bottom:104%;transform:translateX(-50%);white-space:nowrap;background:var(--paper,#F3EBDD);color:var(--ink,#1E1A2E);border-radius:14px;padding:4px 12px;font:400 22px/1.1 var(--display,serif);box-shadow:0 6px 16px rgba(0,0,0,.5);animation:pkfah .5s cubic-bezier(.3,1.7,.5,1)">FAHHH</span>', 2600); },
    crown(p, pid){ burst(p, ["🌸","✨"], 8, p.w*.9, 1200); mark(pid, '<span style="position:absolute;left:50%;top:-34%;transform:translateX(-50%);font-size:30px">👑</span>', 8000); },
    boo(p, pid){ burst(p, ["👻","🕯️"], 5, p.w, 1600, 40); mark(pid, '<span style="position:absolute;inset:0;border-radius:50%;backdrop-filter:grayscale(1) blur(1px);background:rgba(200,200,255,.15)"></span>', 4000); },
    chill(p, pid){ burst(p, ["❄️","✳️"], 10, p.w, 1300); mark(pid, '<span style="position:absolute;inset:-6%;border-radius:50%;box-shadow:inset 0 0 0 4px rgba(190,230,255,.9);background:rgba(190,230,255,.2)"></span>', 6000); },
  };
  style.textContent += `@keyframes pkfah{from{transform:translateX(-50%) scale(.3)}} @keyframes pkbob{50%{translate:0 -5px;rotate:12deg}} .pk-soot::after{content:"";position:absolute;inset:8%;border-radius:50%;background:radial-gradient(circle at 40% 45%,rgba(20,15,10,.75) 0 18%,transparent 40%),radial-gradient(circle at 65% 60%,rgba(20,15,10,.6) 0 12%,transparent 30%)}`;

  function play(x){
    const k = KINDS[x.kind]; if(!k) return;
    const a = fromPoint(x.from), b = toPoint(x.to);
    const thrower = (room.players[x.from] || {}).name || "Someone", target = (room.players[x.to] || {}).name || "someone";
    const line = document.createElement("div");
    line.textContent = x.to === me?.pid ? `${thrower} ${k.verb} you` : x.from === me?.pid ? `You ${k.verb} ${target}` : `${thrower} ${k.verb} ${target}`;
    feed.appendChild(line); setTimeout(()=>line.remove(), 3500);
    const land = ()=>{ (SOUND[x.kind] || (()=>{}))(); IMPACT[x.kind] && IMPACT[x.kind](toPoint(x.to), x.to); };
    if(calm()){ land(); return; }
    SOUND.whoosh();
    const f = spawn("pk-fly", k.e, a.x, a.y);
    const midX = (a.x + b.x)/2, midY = Math.min(a.y, b.y) - 90 - Math.abs(a.x - b.x)*.15;
    f.animate([
      {transform:`translate(${a.x}px,${a.y}px) translate(-50%,-50%) scale(.6) rotate(0deg)`},
      {transform:`translate(${midX}px,${midY}px) translate(-50%,-50%) scale(1.25) rotate(200deg)`, offset:.5},
      {transform:`translate(${b.x}px,${b.y}px) translate(-50%,-50%) scale(.9) rotate(400deg)`},
    ], {duration:720, easing:"cubic-bezier(.35,.1,.6,1)"}).onfinish = ()=>{ f.remove(); land(); };
  }

  /* ---------- throw it back ---------- */
  function offerBack(x){
    if(backBtn) backBtn.remove();
    const name = (room.players[x.from] || {}).name || "them";
    backBtn = document.createElement("button"); backBtn.className = "pk-back"; backBtn.type = "button";
    backBtn.innerHTML = `Throw it back at ${esc(name)}<i></i>`;
    document.body.appendChild(backBtn);
    const b = backBtn, t = setTimeout(()=>{ b.remove(); if(backBtn === b) backBtn = null; }, 5000);
    b.onclick = async ()=>{
      clearTimeout(t); b.remove(); backBtn = null;
      const kinds = room.prankKinds || [], kind = kinds.includes(x.kind) ? x.kind : kinds[0];
      const err = kind ? await send(kind, x.from, true) : "You can't throw anything right now.";
      if(err){ const line = document.createElement("div"); line.textContent = err; feed.appendChild(line); setTimeout(() => line.remove(), 3500); }
    };
  }

  // cooldown: the server says how long until you can throw again; the button fills back up meanwhile
  let readyAt = 0, coolTotal = 6;
  const waitLeft = () => Math.max(0, readyAt - Date.now()) / 1000;
  function tickCool(){
    const left = waitLeft();
    fab.classList.toggle("cool", left > 0);
    fab.style.setProperty("--p", 1 - left / coolTotal);
    const b = fab.querySelector("b"); b.hidden = !(left > 0); b.textContent = Math.ceil(left);
    fab.setAttribute("aria-label", left > 0 ? `Prank someone (ready in ${Math.ceil(left)} seconds)` : "Prank someone");
    const w = document.querySelector(".pk-wait");
    if(w){ w.hidden = !(left > 0); w.textContent = `Reloading. Ready in ${Math.ceil(left)}s.`; document.querySelectorAll(".pk-items button, .pk-people button").forEach(x => x.disabled = left > 0); }
    if(left > 0) requestAnimationFrame(tickCool);
  }
  function startCool(sec){ readyAt = Date.now() + sec * 1000; tickCool(); }
  async function send(kind, to, back=false){
    if(waitLeft() > 0) return `Reloading. Ready in ${Math.ceil(waitLeft())}s.`;
    try{ await act("prank", {kind, to, back}); startCool(coolTotal); return null; }
    catch(err){ return err.message; }
  }

  /* ---------- the tray ---------- */
  function open(target){
    if(close || !room || !(room.prankKinds || []).length) return;
    const kinds = room.prankKinds;
    let pick = kinds[0];
    const scrim = document.createElement("div"); scrim.className = "pk-scrim";
    const people = Object.entries(room.players).filter(([pid]) => pid !== me.pid);
    const pic = p => { const src = window.Avatars ? Avatars.src(p) : null; return src ? `<img src="${esc(src)}" alt="">` : esc((p.name || "?")[0].toUpperCase()); };
    const draw = () => {
      const t = target && room.players[target];
      scrim.innerHTML = `<div class="pk-sheet" role="dialog" aria-label="Prank someone"><div class="pk-handle" aria-hidden="true"></div><div class="pk-head"><h2>${t ? `Prank ${esc(t.name)}` : "Prank someone"}</h2>
        <button type="button" data-sound aria-pressed="${sound}">${sound ? "Sound on" : "Sound off"}</button><button type="button" data-close aria-label="Close">×</button></div>
        <div class="pk-wait" hidden></div><div class="pk-items">${kinds.map(k => `<button type="button" data-kind="${k}" class="${!t && k === pick ? "on" : ""}"><span>${KINDS[k].e}</span>${KINDS[k].name}</button>`).join("")}</div>
        ${t ? "" : `<h3>Then tap who gets it</h3><div class="pk-people">${people.map(([pid, p]) => `<button type="button" data-to="${pid}"><span class="pic">${pic(p)}</span><b>${esc(p.name)}</b></button>`).join("")}</div>`}
        <div class="pk-err" role="alert"></div></div>`;
    };
    draw();
    document.body.appendChild(scrim);
    tickCool();
    close = () => { scrim.remove(); close = null; };
    const fire = async (kind, to) => {
      const err = await send(kind, to);
      if(err){ scrim.querySelector(".pk-err").textContent = err; return; }
      close();
    };
    scrim.onclick = e => {
      if(e.target === scrim || e.target.closest("[data-close]")){ close(); return; }
      const sb = e.target.closest("[data-sound]");
      if(sb){ sound = !sound; try{ localStorage.setItem("gn:prankSound", sound ? "on" : "off"); }catch(err){}
        sb.textContent = sound ? "Sound on" : "Sound off"; sb.setAttribute("aria-pressed", sound); return; }
      const k = e.target.closest("[data-kind]");
      if(k){
        if(target){ fire(k.dataset.kind, target); return; }
        pick = k.dataset.kind;
        scrim.querySelectorAll("[data-kind]").forEach(b => b.classList.toggle("on", b === k));
        return;
      }
      const to = e.target.closest("[data-to]");
      if(to) fire(pick, to.dataset.to);
    };
  }

  function mount(opts){
    act = opts.act; seatOf = opts.seat || seatOf;
    document.body.append(fab, feed);
    fab.onclick = () => open(null);
    // tapping someone's picture (or a Werewolf seat that isn't a game move) aims the tray at them
    document.addEventListener("click", e => {
      if(!room || !me || !room.players[me.pid] || close || e.target.closest(".pk-scrim")) return;
      const s = e.target.closest("[data-seat]");
      if(s){ if(!s.classList.contains("pick") && s.dataset.seat !== me.pid && room.players[s.dataset.seat]) open(s.dataset.seat); return; }
      const f = e.target.closest("[data-pid]");
      if(!f || f.dataset.pid === me.pid || !room.players[f.dataset.pid]) return;
      if(f.closest("button, a, label, input, select, textarea, [data-vote], [data-card]")) return;  // that tap is a game move
      open(f.dataset.pid);
    });
    if(window.BackGuard) BackGuard.onBack(() => { if(!close) return false; close(); return true; });
  }
  function update(r, m, opts={}){
    room = r; me = m;
    const joined = !!(me && room && room.players && room.players[me.pid]);
    fab.hidden = !joined || !(room.prankKinds || []).length || !!opts.hide || Object.keys(room.players).length < 2;
    document.body.classList.toggle("pk-on", joined && !!(room.prankKinds || []).length);
    if(room.prankCooldown) coolTotal = room.prankCooldown;
    if(room.prankWait > 0 && Math.abs(Date.now() + room.prankWait * 1000 - readyAt) > 1500) startCool(room.prankWait);
    const list = (room && room.pranks) || [];
    if(seen === null){ seen = new Set(list.map(x => x.id)); return; }  // don't replay what happened before you arrived
    for(const x of list){
      if(seen.has(x.id)) continue;
      seen.add(x.id);
      play(x);
      if(joined && x.to === me.pid && !x.back) setTimeout(() => offerBack(x), 800);
    }
  }
  window.Pranks = {mount, update, open, KINDS};
})();
