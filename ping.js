/* How far each player is from the server, in milliseconds there and back. Used by the live games.
   The server times everyone once a second: a picture carries a number, the page sends it straight back. */
(function(){
'use strict';
const KEY = "agn:ping", tr = s => window.I18n ? I18n.t(s) : s, now = () => performance.now();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let chip = null, list = null, who = null, open = false;
const css = document.createElement("style");
css.textContent = `.pingchip{position:absolute;z-index:5;display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:0 10px;border:0;border-radius:8px;background:rgba(10,14,18,.66);color:#fff!important;font:700 13px/1 system-ui,sans-serif!important;font-variant-numeric:tabular-nums;cursor:pointer;direction:ltr;box-shadow:none}
.pingchip::after{content:"";position:absolute;inset:-7px}.pingchip[hidden],.pinglist[hidden]{display:none}
.pingchip::before,.png-n::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;color:var(--pc,#9aa7b4);flex:none}
.pinglist{position:absolute;z-index:5;min-width:170px;max-width:250px;max-height:60%;overflow:auto;padding:8px 11px;border-radius:9px;background:rgba(10,14,18,.92);color:#fff;font:600 13px/1.3 system-ui,sans-serif;pointer-events:none}
.pinglist div{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:3px 0}.pinglist div>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.png-n{display:inline-flex;align-items:center;gap:6px;direction:ltr;white-space:nowrap;font-variant-numeric:tabular-nums}`;
document.head.append(css);
const colour = ms => ms == null ? "#9aa7b4" : ms < 100 ? "#4fdc7c" : ms < 200 ? "#ffd23c" : "#ff6a5c";
const Ping = window.Ping = {
  all:{}, mine:0, me:null, n:0,
  /* pg: [number to send back, {player id: ms}] */
  take(pg, sock){ if(!pg) return; if(pg[0] && sock && sock.readyState === 1) sock.send(`{"e":${pg[0]}}`); this.all = pg[1] || {}; this.n++; this.draw(); },
  /* plain web requests: the page times its own */
  timed(ms){ this.mine = Math.round(this.mine ? this.mine*.8 + ms*.2 : ms); },
  of(pid){ return pid ? this.all[pid] ?? null : null; },
  num(v, unit = ""){ return `<span class="png-n" style="--pc:${colour(v)}">${v == null ? "–" : v + unit}</span>`; },
  html(pid){ return this.num(this.of(pid)); },
  on(){ try{ return localStorage.getItem(KEY) !== "0"; }catch(e){ return true; } },
  set(v){ try{ localStorage.setItem(KEY, v ? "1" : "0"); }catch(e){} if(!v) open = false; this.draw(); },
  /* a small button with your own delay; press it to see everyone's. place: css for both, people(): [[pid, name]] */
  mount(parent, me, people){ this.all = {}; this.mine = 0; this.me = me; who = people; open = false; if(!chip){ chip = document.createElement("button"); chip.type = "button"; chip.className = "pingchip"; chip.setAttribute("data-no-i18n", "1"); list = document.createElement("div"); list.className = "pinglist"; list.setAttribute("data-no-i18n", "1");
      const flip = e => { e.preventDefault(); e.stopPropagation(); open = !open; this.draw(); }; let touched = 0; chip.addEventListener("touchstart", e => { touched = now(); flip(e); }, {passive:false}); chip.addEventListener("click", e => { if(now()-touched > 700) flip(e); chip.blur(); }); for(const t of ["mousedown", "pointerdown"]) chip.addEventListener(t, e => e.stopPropagation()); }
    parent.append(chip, list); this.draw(); },
  draw(){ if(!chip) return; const v = this.of(this.me), show = this.on() && v != null; chip.hidden = !show; list.hidden = !show || !open; if(!show) return; chip.textContent = v + " ms"; chip.style.setProperty("--pc", colour(v)); chip.setAttribute("aria-label", `${tr("Ping")}: ${v} ms`); chip.setAttribute("aria-expanded", open);
    if(open) list.innerHTML = who().filter(p => this.of(p[0]) != null).sort((a, b) => this.of(a[0])-this.of(b[0])).map(([p, n]) => `<div><span>${esc(n)}</span>${this.html(p)}</div>`).join(""); },
};
})();
