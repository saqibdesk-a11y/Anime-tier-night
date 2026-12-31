/* Which server a match runs on (Circle Royale, Last Fuse): the picker in the lobby, with everyone's delay to each one.
   The room itself always stays on the main server; see regions.py. */
(function(){
'use strict';
const tr = s => window.I18n ? I18n.t(s) : s, esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])), wait = ms => new Promise(r => setTimeout(r, ms));
const CITY = {singapore:"Singapore", frankfurt:"Frankfurt", virginia:"Virginia", ohio:"Ohio", oregon:"Oregon"};
const css = document.createElement("style");
css.textContent = `.srv-l{display:block;font-weight:700;font-size:14px;margin-bottom:6px}.srv-g{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}
.srv-g button{min-height:64px;border:1px solid var(--line);background:var(--srv-bg,var(--night-3));color:var(--fg);border-radius:var(--srv-r,0);padding:9px 12px;display:grid;gap:4px;align-content:center;text-align:start;font:700 15px/1.25 var(--body);cursor:pointer}
.srv-g button:disabled{cursor:default;opacity:1}.srv-g button.on{border-color:var(--gold,var(--lantern));box-shadow:inset 0 0 0 1px var(--gold,var(--lantern))}
.srv-g button:focus-visible{outline:3px solid var(--fg);outline-offset:2px}.srv-g .r{display:flex;justify-content:space-between;gap:8px;align-items:center}.srv-g small{color:var(--muted);font:500 13px/1.35 var(--body)}.srv-g .best{color:var(--fg);font-weight:800}.srv-g .png-n{color:inherit}`;
document.head.append(css);
let box = null, o = null, running = false, list = [], all = {}, since = {}, got = {}, warm = {}, drawn = "", codeWas = "";
const middle = a => { const b = [...a].sort((x, y) => x-y); return Math.max(1, Math.round(b[b.length >> 1])); };
const mine = () => Object.fromEntries(Object.entries(got).filter(([, a]) => a.length).map(([k, a]) => [k, middle(a)]));
async function sample(s){
  if(!since[s.id]) since[s.id] = performance.now(); const c = new AbortController(), t = setTimeout(() => c.abort(), 6000), at = performance.now();
  try{ const r = await fetch(s.url + "/api/ping?" + Math.random().toString(36).slice(2), {cache:"no-store", credentials:"omit", signal:c.signal}); if(!r.ok) throw 0; await r.json(); const ms = performance.now()-at;
    if(!warm[s.id]) warm[s.id] = true; else{ (got[s.id] ||= []).push(ms); if(got[s.id].length > 7) got[s.id].shift(); } }   // the first answer also paid for opening the connection
  catch(e){ warm[s.id] = false; got[s.id] = []; } finally{ clearTimeout(t); }
}
async function loop(){
  if(running) return; running = true; let n = 0;
  while(box && box.isConnected){
    if(document.hidden){ await wait(1000); continue; }
    try{ const r = await fetch(`/api/rooms/${o.code}/servers`, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({pid:o.me?.pid, key:o.me?.key, ms:mine()})}); if(r.ok){ const j = await r.json(); list = j.servers; all = j.all; } }catch(e){}
    if(list.length > 1) await Promise.all(list.map(s => Promise.race([sample(s), wait(2500)]))); draw(); await wait(n++ < 7 ? 500 : 5000);
  }
  running = false;
}
function draw(){
  if(!box) return; box.hidden = list.length < 2; if(box.hidden) return; const my = mine(), who = {...all}; if(o.me) who[o.me.pid] = my; const pids = Object.keys(who).filter(p => o.names[p]), slow = {};
  for(const s of list){ const v = pids.map(p => [who[p][s.id], o.names[p]]); slow[s.id] = pids.length > 1 && v.every(x => x[0] > 0) ? v.sort((a, b) => b[0]-a[0])[0] : null; }
  const best = list.filter(s => slow[s.id]).sort((a, b) => slow[a.id][0]-slow[b.id][0])[0], pick = list.some(s => s.id === o.pick) ? o.pick : "main";
  const html = `<span class="srv-l">${tr("Server")}</span><div class="srv-g">${list.map(s => { const v = my[s.id], late = performance.now()-(since[s.id] || performance.now()), on = s.id === pick;
    return `<button type="button" data-srv="${s.id}" class="${on ? "on" : ""}" aria-pressed="${on}" ${o.host ? "" : "disabled"}><span class="r"><span>${tr(CITY[s.place] || "Main server")}</span>${v ? Ping.num(v, " ms") : ""}</span><small>${v ? slow[s.id] ? `${tr("Slowest")}: <span data-no-i18n="1">${esc(slow[s.id][1])} ${slow[s.id][0]} ms</span>` : tr("Your ping") : tr(late < 5000 ? "Checking…" : late < 150000 ? "Waking up, about a minute…" : "Not answering")}</small>${best && best.id === s.id ? `<small class="best">${tr("Best for everyone")}</small>` : ""}</button>`; }).join("")}</div>`;
  if(html !== drawn){ const f = document.activeElement?.dataset?.srv; drawn = html; box.innerHTML = html; if(f && box.querySelector(`[data-srv="${f}"]`)) box.querySelector(`[data-srv="${f}"]`).focus(); }
}
window.Servers = {
  /* slot: where the picker goes. opts: {code, me, host, pick, names:{pid:name}, choose(id)} */
  mount(slot, opts){ o = opts; if(codeWas !== o.code){ codeWas = o.code; all = {}; }
    if(!box){ box = document.createElement("div"); box.className = "srv"; box.setAttribute("data-no-i18n", "1"); box.hidden = true; box.addEventListener("click", e => { const b = e.target.closest("[data-srv]"); if(b && o.host && b.dataset.srv !== o.pick){ o.pick = b.dataset.srv; draw(); o.choose(b.dataset.srv); } }); }
    slot.append(box); draw(); loop(); },
  live:(host, code) => `${(host || location.origin).replace(/^http/, "ws")}/api/rooms/${code}/live`,
  /* the plain-request way to a match server. Sent as text so the browser needn't ask for permission first */
  async rt(host, code, body){ const r = await fetch(`${host}/api/rooms/${code}/rt`, {method:"POST", body:JSON.stringify(body)}); if(!r.ok) throw new Error("no answer"); return r.json(); },
};
})();
