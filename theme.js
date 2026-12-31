/* Colour themes, saved per device. Every page builds from the CSS tokens in festival.css
   (--night, --night-2, --night-3, --lantern, --on-lantern, --gold, --shrine), so switching a theme
   recolours every game at once. All of them are soft and low-contrast on purpose: no neon. */
(function(){
  const P = {scheme:"light", night:"#FFFFFF", night2:"#FFFFFF", night3:"#EBEBEB", fg:"#111111", muted:"#575757", line:"rgba(17,17,17,.24)", line2:"#111111", danger:"#C2122B", shrine:"#0B7A4B", onShrine:"#FFFFFF"};
  const K = {scheme:"dark", night:"#0E0E0E", night2:"#0E0E0E", night3:"#292929", fg:"#FFFFFF", muted:"#B9B9B9", line:"rgba(255,255,255,.26)", line2:"#FFFFFF", danger:"#FF6B78", shrine:"#46D693", onShrine:"#0E0E0E"};
  const THEMES = {
    paper:  {...P, name:"White paper", note:"Black ink and one red", lantern:"#DE1B35", onLantern:"#FFFFFF"},
    ink:    {...K, name:"Black paper", note:"Easier on the eyes at night", lantern:"#EC2D46", onLantern:"#FFFFFF"},
    blue:   {...P, name:"Blue ink",    note:"White paper with a pen blue", lantern:"#1D4FD8", onLantern:"#FFFFFF"},
    flash:  {...K, name:"Flash",       note:"Black paper with bright yellow", lantern:"#FFD21F", onLantern:"#111111"},
  };
  const get = (k, d) => { try{ return localStorage.getItem(k) || d; }catch(e){ return d; } };
  const set = (k, v) => { try{ localStorage.setItem(k, v); }catch(e){} };
  const saved = get("gn:theme", "");
  let theme = THEMES[saved] ? saved : "paper";
  const listeners = [];

  const vars = document.createElement("style");
  vars.id = "gn-theme";
  function apply(){
    const t = THEMES[theme];
    document.documentElement.dataset.festival = theme; document.documentElement.dataset.paper = t.scheme;
vars.textContent = `html:root{--scheme:${t.scheme};--night:${t.night};--night-2:${t.night2};--night-3:${t.night3};--fg:${t.fg};--muted:${t.muted};--line:${t.line};--line-2:${t.line2};--danger:${t.danger};--lantern:${t.lantern};--on-lantern:${t.onLantern};--gold:${t.lantern};--shrine:${t.shrine};--on-shrine:${t.onShrine};--paper:#FFFFFF;--paper-2:#EBEBEB;--ink:#111111;--ink-2:#575757}`;
    set("gn:vars", vars.textContent);  // the page head paints with these before this file loads
    const meta = document.querySelector('meta[name="theme-color"]'); if(meta) meta.content = t.night;
    listeners.forEach(f => f());
  }

  const css = document.createElement("style");
  css.textContent = `.th-btn{width:38px;height:38px;border-radius:50%;border:1px solid var(--line,rgba(255,255,255,.14));background:rgba(255,255,255,.06);display:inline-grid;place-items:center;padding:0;cursor:pointer;color:inherit;flex:none}
    .th-btn svg{width:19px;height:19px}
    .th-scrim{position:fixed;inset:0;z-index:300;background:rgba(8,9,14,.62);display:grid;align-items:end;justify-items:center;animation:thfade .2s}
    @keyframes thfade{from{opacity:0}}
    .th-sheet{width:min(520px,100%);max-height:86vh;overflow:auto;background:var(--night-2,#12172B);color:var(--fg,#F4F6FF);border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 18%,transparent));border-radius:0 0 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom,0px));font:15px/1.5 var(--body,system-ui);box-shadow:0 -20px 60px rgba(0,0,0,.75);animation:thup .28s cubic-bezier(.2,.9,.3,1)}
    @media (min-width:600px){.th-scrim{align-items:center}.th-sheet{border-radius:0}}
    @keyframes thup{from{transform:translateY(48px);opacity:0}}
    .th-sheet h2{font:700 24px/1.1 var(--display,sans-serif);margin:0 0 4px}
    .th-sheet p{margin:0 0 14px;color:var(--muted,#97A3C6);font-size:14px}
    .th-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    @media (max-width:440px){.th-grid{grid-template-columns:1fr}}
    .th-tile{position:relative;border:2px solid color-mix(in srgb,var(--fg) 10%,transparent);border-radius:0;padding:14px;cursor:pointer;text-align:start;color:#F4F6FF;min-height:108px;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:12px;font:inherit;transition:transform .14s,border-color .16s,box-shadow .18s}
    .th-tile:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--fg) 28%,transparent)}
    .th-tile.on{border-color:var(--fg,#ECEDF2)}
    .th-tile .dots{display:flex;gap:6px;flex:none}
    .th-tile .dots i{width:14px;height:14px;border-radius:50%}
    .th-tile .info{display:grid;gap:3px;width:100%;min-width:0}
    .th-tile b{font-size:15.5px;line-height:1.25;font-family:var(--display,sans-serif)}
    .th-tile small{font-size:12.5px;line-height:1.35;color:inherit}
    .th-sec{margin-top:16px;padding-top:14px;border-top:1px solid var(--line,color-mix(in srgb,var(--fg) 10%,transparent));display:grid;gap:9px}
    .th-sec h3{font:800 12px var(--body,system-ui);text-transform:uppercase;letter-spacing:.08em;color:var(--muted,#97A3C6);margin:0}
    .th-row{display:flex;align-items:center;justify-content:space-between;gap:12px;background:color-mix(in srgb,var(--fg) 4.5%,transparent);border:1px solid color-mix(in srgb,var(--fg) 8%,transparent);border-radius:0;padding:10px 12px}
    .th-row b{display:block;font-size:14px;line-height:1.25}
    .th-row small{display:block;font-size:12px;color:var(--muted,#97A3C6);line-height:1.3}
    .th-sw{width:48px;height:28px;border-radius:0;border:1px solid color-mix(in srgb,var(--fg) 16%,transparent);background:color-mix(in srgb,var(--fg) 14%,transparent);position:relative;flex:none;cursor:pointer;direction:ltr;transition:background .18s,border-color .18s}
    .th-sw::after{content:"";position:absolute;top:2px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .18s cubic-bezier(.22,1,.36,1)}
    .th-sw.on{background:var(--lantern,#FF3E78);border-color:var(--lantern,#FF3E78)}
    .th-sw.on::after{transform:translateX(19px)}
    .th-pill{border:0;border-radius:0;padding:7px 13px;background:var(--lantern,#FF3E78);color:var(--on-lantern,#fff);font:800 12.5px var(--body,system-ui);cursor:pointer;flex:none;white-space:nowrap}
    .th-pill.ok{background:color-mix(in srgb,var(--shrine) 18%,transparent);color:var(--shrine);border:0;cursor:default}
    .th-close{margin-top:16px;width:100%;border:0;background:var(--paper,#F5F7FF);color:var(--ink,#0D1122);border-radius:0;padding:12px;font:700 15px var(--body,system-ui);cursor:pointer}`;

  let close = null;
  function open(){
    if(close) return;
    const scrim = document.createElement("div"); scrim.className = "th-scrim";
    const hapOn = window.Juice && Juice.hapticsEnabled ? Juice.hapticsEnabled() : true;
    const app = window.AppInstall || null;
    const openAuto = app ? app.getOpenPref() === "auto" : false;
    const installed = app ? app.isInstalled() : false;
    const canInst = app ? app.canInstall() : false;
    scrim.innerHTML = `<div class="th-sheet" role="dialog" aria-label="Theme"><h2>Theme</h2><p>Only you see this. It applies to every game on this device.</p>
      <div class="th-grid">${Object.entries(THEMES).map(([k, t]) => `<button type="button" class="th-tile ${k === theme ? "on" : ""}" data-th="${k}" style="background:${t.night};color:${t.fg}" aria-pressed="${k === theme}">
        <span class="dots"><i style="background:${t.fg}"></i><i style="background:${t.lantern}"></i></span>
        <span class="info"><b>${t.name}</b><small>${t.note}</small></span></button>`).join("")}</div>
      <div class="th-sec"><h3>App &amp; Phone</h3>
        ${window.I18n ? `<div class="th-row"><div><b>Language</b><small data-no-i18n="1">English · العربية · 中文</small></div>
          <button type="button" class="th-pill" data-lang data-no-i18n="1">${I18n.langs[I18n.get()][0]}</button></div>` : ""}
        <div class="th-row"><div><b>Phone Haptics</b><small id="thHapNote">Feel crisp vibration feedback on taps &amp; turns</small></div>
          <div style="display:flex;align-items:center;gap:8px;flex:none">
            <button type="button" class="th-pill" data-haptest style="background:rgba(255,255,255,.1);color:var(--fg);border:1px solid var(--line-2);padding:6px 11px">Test</button>
            <button type="button" class="th-sw ${hapOn ? "on" : ""}" data-hap aria-pressed="${hapOn}" aria-label="Phone Haptics"></button>
          </div></div>
        <div class="th-row"><div><b>Open links in App</b><small>Automatically open game links in the installed app</small></div>
          <button type="button" class="th-sw ${openAuto ? "on" : ""}" data-openapp aria-pressed="${openAuto}" aria-label="Open links in App"></button></div>
        ${installed ? `<div class="th-row"><div><b>Install App</b><small>Already installed on this phone</small></div><span class="th-pill ok">App Installed ✓</span></div>`
          : canInst ? `<div class="th-row"><div><b>Install App</b><small>Install on Home Screen for full-screen play</small></div><button type="button" class="th-pill" data-install>Install</button></div>` : ""}
        <div class="th-row"><div><b>What's New</b><small data-no-i18n="1">Anime Game Night · v${window.__AGN_VER__ || "2.4"}</small></div>
          <button type="button" class="th-pill" data-whatsnew style="background:rgba(255,255,255,.1);color:var(--fg);border:1px solid var(--line-2)">View updates</button></div>
      </div>
      <button type="button" class="th-close">Done</button></div>`;
    document.body.appendChild(scrim);
    close = () => { scrim.remove(); close = null; };
    scrim.onclick = async e => {
      const th = e.target.closest("button[data-th]");
      if(th){
        theme = th.dataset.th; set("gn:theme", theme); apply();
        if(window.Juice && Juice.sfx) Juice.sfx.click();
        scrim.querySelectorAll("button[data-th]").forEach(btn => {
          const on = btn.dataset.th === theme;
          btn.classList.toggle("on", on);
          btn.setAttribute("aria-pressed", String(on));
        });
        return;
      }
      if(e.target.closest("[data-haptest]")){
        const res = window.Juice && Juice.testHaptic ? Juice.testHaptic() : {supported: false, ok: false};
        const note = scrim.querySelector("#thHapNote");
        if(note){
          note.textContent = res.ok
            ? "Sent 200ms buzz! If you felt nothing, Android/Brave has vibration muted (check Ring/Vibrate mode, Touch feedback & Battery Saver)."
            : res.supported
              ? "Brave/Android rejected navigator.vibrate()."
              : "This browser/device doesn't support web vibration.";
        }
        return;
      }
      const hap = e.target.closest("[data-hap]");
      if(hap){
        const next = !hap.classList.contains("on");
        if(window.Juice && Juice.setHaptics) Juice.setHaptics(next);
        hap.classList.toggle("on", next);
        hap.setAttribute("aria-pressed", String(next));
        return;
      }
      const oa = e.target.closest("[data-openapp]");
      if(oa){
        const next = !oa.classList.contains("on");
        if(window.AppInstall) AppInstall.setOpenPref(next ? "auto" : "browser");
        if(window.Juice && Juice.sfx) Juice.sfx.click();
        oa.classList.toggle("on", next);
        oa.setAttribute("aria-pressed", String(next));
        return;
      }
      { const lb = e.target.closest("[data-lang]"); if(lb){ I18n.toggle({currentTarget:lb}); return; } }
      const inst = e.target.closest("[data-install]");
      if(inst && window.AppInstall){
        const ok = await AppInstall.promptInstall();
        if(ok){ inst.className = "th-pill ok"; inst.textContent = "App Installed ✓"; inst.disabled = true; }
        return;
      }
      if(e.target.closest("[data-whatsnew]")){
        close();
        if(window.WhatsNew) WhatsNew.open();
        return;
      }
      if(e.target === scrim || e.target.closest(".th-close")) close();
    };
  }
  if(window.BackGuard) BackGuard.onBack(() => { if(close){ close(); return true; } return false; });

  const ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".8" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".8" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".8" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/></svg>`;
  function addButtons(){
    const slots = document.querySelectorAll("[data-theme-slot]");
    (slots.length ? slots : document.querySelectorAll(document.querySelector("header.top") ? "header.top" : ".bar .wrap, .hero")).forEach(h => {
      if(h.querySelector(":scope > .th-btn")) return;
      const b = document.createElement("button"); b.className = "th-btn"; b.type = "button"; b.title = "Theme and settings"; b.setAttribute("aria-label", "Theme and settings"); b.innerHTML = ICON;
      b.onclick = open;
      if(h.classList.contains("hero")){ b.style.cssText = "position:absolute;top:0;inset-inline-end:0"; if(getComputedStyle(h).position === "static") h.style.position = "relative"; }
      const before = h.querySelector(":scope > #soundBtn, :scope > .timer");
      before ? h.insertBefore(b, before) : h.appendChild(b);
    });
  }
  document.head.append(css, vars);
  apply();
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", addButtons); else addButtons();

  window.Theme = {open, cards: () => "classic", onChange: f => listeners.push(f), get: () => theme};
})();
