/* Shared avatar picker for every game: pick an anime character, or upload a picture from your
   gallery. Usage: Avatars.open(act) where act(action, body) posts to the room; Avatars.src(player)
   gives the picture URL (or null). */
(function(){
  const css = `
  .av-scrim{position:fixed;left:0;right:0;top:var(--vv-top,0px);height:var(--vv-h,100dvh);z-index:260;background:rgba(4,6,14,.76);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:grid;place-items:stretch;animation:avfade .18s ease-out}
  @media (min-width:700px){.av-scrim{place-items:center;padding:20px}}
  @keyframes avfade{from{opacity:0}}
  .av-sheet{width:100%;height:100%;min-height:0;display:grid;grid-template-rows:auto auto auto auto 1fr;background:linear-gradient(180deg,var(--night-2,#12172B),var(--night,#0A0D18));color:var(--fg,#F4F6FF);border-top:1px solid var(--line-2,color-mix(in srgb,var(--fg) 18%,transparent));border-radius:0 0 0 0;font-family:var(--body,system-ui);animation:avup .26s cubic-bezier(.22,1,.36,1);padding-top:env(safe-area-inset-top,0px);box-shadow:0 -24px 70px rgba(0,0,0,.85)}
  @media (min-width:700px){.av-sheet{width:min(740px,100%);height:auto;max-height:86vh;border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 18%,transparent));border-radius:0;box-shadow:0 30px 80px rgba(0,0,0,.78);padding-top:0}}
  @keyframes avup{from{transform:translateY(36px);opacity:0}}
  .av-handle{width:40px;height:4px;border-radius:0;background:color-mix(in srgb,var(--fg) 22%,transparent);margin:10px auto 0}
  @media (min-width:700px){.av-handle{display:none}}
  .av-head{display:flex;align-items:center;gap:10px;padding:14px 18px 10px}
  .av-head h2{margin:0;font:700 22px/1.15 var(--display,sans-serif);flex:1;color:var(--fg,#F4F6FF)}
  .av-x{border:1px solid var(--line,color-mix(in srgb,var(--fg) 12%,transparent));background:color-mix(in srgb,var(--fg) 7%,transparent);color:var(--fg,#F4F6FF);border-radius:0;width:38px;height:38px;font-size:20px;cursor:pointer;display:grid;place-items:center;transition:background .15s,transform .12s}
  .av-x:active{transform:scale(.92)}
  .av-tools{display:flex;gap:8px;padding:0 18px 12px;flex-wrap:wrap}
  .av-tools input{flex:1;min-width:150px;background:rgba(6,9,20,.78);border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 18%,transparent));border-radius:0;padding:10px 16px;color:var(--fg,#F4F6FF);font:inherit;font-size:16px;outline:none;transition:border-color .15s,box-shadow .15s}
  .av-tools input::placeholder{color:var(--muted,#97A3C6)}
  .av-tools input:focus{border-color:var(--lantern,#FF3E78);box-shadow:0 0 0 3px color-mix(in srgb,var(--lantern,#FF3E78) 20%,transparent)}
  .av-up{border:0;border-radius:0;padding:10px 16px;font:inherit;font-weight:800;font-size:14px;background:linear-gradient(135deg,var(--lantern,#FF3E78),color-mix(in srgb,var(--lantern,#FF3E78) 70%,#A855F7));color:var(--on-lantern,#fff);cursor:pointer;box-shadow:none;transition:transform .12s,filter .15s}
  .av-up:active{transform:scale(.95)}
  .av-chips{display:flex;gap:6px;padding:0 18px 12px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  .av-chips button{flex:none;border:1px solid var(--line,color-mix(in srgb,var(--fg) 14%,transparent));background:color-mix(in srgb,var(--fg) 5%,transparent);color:var(--muted,#97A3C6);border-radius:0;padding:6px 13px;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
  .av-chips button.on{background:color-mix(in srgb,var(--lantern,#FF3E78) 22%,color-mix(in srgb,var(--fg) 8%,transparent));color:var(--fg,#F4F6FF);border-color:var(--lantern,#FF3E78)}
  .av-grid{overflow:auto;min-height:0;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:6px 18px calc(22px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:12px;align-content:start}
  .av-tile{border:1px solid transparent;background:color-mix(in srgb,var(--fg) 3%,transparent);border-radius:0;padding:8px 6px 6px;cursor:pointer;color:var(--fg,#F4F6FF);font:inherit;display:grid;gap:5px;text-align:center;transition:transform .14s,background .15s,border-color .15s}
  .av-tile:hover,.av-tile:focus-visible{background:color-mix(in srgb,var(--fg) 8%,transparent);border-color:color-mix(in srgb,var(--lantern,#FF3E78) 55%,transparent);transform:translateY(-2px)}
  .av-tile:active{transform:scale(.95)}
  .av-tile img{width:100%;aspect-ratio:1/1;object-fit:cover;object-position:50% 20%;border-radius:50%;background:var(--night-3,#1B2340);display:block;border:2px solid color-mix(in srgb,var(--fg) 12%,transparent);transition:border-color .15s,box-shadow .15s}
  .av-tile:hover img,.av-tile:focus-visible img{border-color:var(--lantern,#FF3E78);box-shadow:none}
  .av-tile b{font-size:13px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .av-tile small{font-size:11.5px;color:var(--muted,#97A3C6);line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .av-msg{grid-column:1/-1;color:var(--muted,#97A3C6);text-align:center;padding:24px}`;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
  const file = document.createElement("input"); file.type = "file"; file.accept = "image/*"; file.hidden = true; document.body.appendChild(file);
  let list = null, act = null, close = null, show = "";
  // one filter per show in the list, the shows with the most characters first
  function shows(){
    const n = {};
    (list||[]).forEach(c=>{ if(c.show) n[c.show] = (n[c.show]||0) + 1; });
    return [["", "All"], ...Object.keys(n).sort((a,b)=>n[b]-n[a] || a.localeCompare(b)).map(s=>[s, `${s} · ${n[s]}`])];
  }
  function chips(){
    const el = document.querySelector(".av-chips"); if(!el) return;
    el.innerHTML = shows().map(([v,t])=>`<button data-show="${esc(v)}" class="${v===show?"on":""}">${esc(t)}</button>`).join("");
  }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  async function load(){
    if(list) return list;
    try{ const r = await fetch("/api/avatars"); list = (await r.json()).avatars || []; }catch(e){ list = []; }
    return list;
  }
  load();  // warm the list so the picker opens instantly

  function grid(q){
    const g = document.querySelector(".av-grid"); if(!g) return;
    const ql = q.trim().toLowerCase();
    const items = (list||[]).filter(c=>(!show || c.show === show) && (!ql || c.name.toLowerCase().includes(ql) || c.show.toLowerCase().includes(ql) || (c.alias||"").toLowerCase().includes(ql)));
    g.scrollTop = 0;  // new results start at the top, right under the search box
    g.innerHTML = list === null ? '<div class="av-msg">Loading characters…</div>'
      : items.length ? items.map(c=>`<button class="av-tile" data-url="${esc(c.img)}" title="${esc(c.name)} · ${esc(c.show)}"><img src="${esc(c.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"><b>${esc(c.name)}</b><small>${esc(c.show)}</small></button>`).join("")
      : `<div class="av-msg">${list.length ? "No character matches that." : "Characters couldn't load right now. Upload a picture instead."}</div>`;
  }

  async function open(actFn){
    act = actFn;
    const scrim = document.createElement("div"); scrim.className = "av-scrim";
    scrim.innerHTML = `<div class="av-sheet" role="dialog" aria-label="Pick your picture"><div class="av-handle" aria-hidden="true"></div><div class="av-head"><h2>Pick your picture</h2><button class="av-x" aria-label="Close">×</button></div>
      <div class="av-tools"><input type="text" placeholder="Search a character or show" aria-label="Search characters"><button class="av-up">Upload a photo</button></div>
      <div class="av-chips"></div><div class="av-grid"></div></div>`;
    document.body.appendChild(scrim);
    // the visible area shrinks when the phone keyboard opens: size the picker to it
    const vv = window.visualViewport;
    const fit = ()=>{ if(!vv) return; scrim.style.setProperty("--vv-h", vv.height + "px"); scrim.style.setProperty("--vv-top", vv.offsetTop + "px"); };
    fit(); vv && vv.addEventListener("resize", fit); vv && vv.addEventListener("scroll", fit);
    close = ()=>{ vv && vv.removeEventListener("resize", fit); vv && vv.removeEventListener("scroll", fit); scrim.remove(); close = null; };
    scrim.onclick = e=>{ if(e.target === scrim || e.target.closest(".av-x")) close(); };
    scrim.querySelector(".av-up").onclick = ()=>file.click();
    const search = scrim.querySelector("input");
    search.oninput = ()=>grid(search.value);
    search.onkeydown = e=>{ if(e.key === "Enter"){ e.preventDefault(); search.blur(); } };  // the keyboard's search key closes it and shows results
    search.setAttribute("enterkeyhint", "search");
    scrim.querySelector(".av-chips").onclick = e=>{ const b = e.target.closest("[data-show]"); if(!b) return;
      show = b.dataset.show; scrim.querySelectorAll(".av-chips button").forEach(x=>x.classList.toggle("on", x===b)); grid(search.value); };
    scrim.querySelector(".av-grid").onclick = async e=>{
      const t = e.target.closest(".av-tile"); if(!t) return;
      search.blur();
      try{ await act("avatar", {url: t.dataset.url}); remember({url: t.dataset.url}); close && close(); }catch(err){ alertish(err.message); }
    };
    chips(); grid(""); await load(); chips(); grid(search.value);
  }

  file.onchange = async ()=>{
    const f = file.files[0]; file.value = ""; if(!f || !act) return;
    try{
      const img = await new Promise((res, rej)=>{ const i = new Image(); i.onload = ()=>res(i); i.onerror = ()=>rej(new Error("That file isn't a picture we can read.")); i.src = URL.createObjectURL(f); });
      const c = document.createElement("canvas"); c.width = c.height = 320; const x = c.getContext("2d");
      const m = Math.min(img.width, img.height); x.drawImage(img, (img.width-m)/2, (img.height-m)/2, m, m, 0, 0, 320, 320);
      const data = c.toDataURL("image/jpeg", .85);
      await act("photo", {img: data});
      remember({img: data});
      close && close();
    }catch(err){ alertish(err.message || "That picture didn't work. Try another one."); }
  };

  function alertish(msg){
    const m = document.querySelector(".av-grid"); if(m) m.insertAdjacentHTML("afterbegin", `<div class="av-msg" style="color:#B3261E">${esc(msg)}</div>`);
  }

  /* your profile picture, saved on this device: whatever you pick last follows you into every game */
  const KEY = "gn:avatar", applied = new Set();
  function remember(v){ try{ localStorage.setItem(KEY, JSON.stringify(v)); }catch(e){} }
  function saved(){ try{ const v = JSON.parse(localStorage.getItem(KEY)); return v && v.url && v.url.startsWith("/img/") ? null : v; }catch(e){ return null; } }
  function apply(actFn, player){
    // a player with no picture in this room yet gets their saved one, once per room
    if(!player || player.photo || (player.avatar && !player.avatarAuto)) return;  // a random stand-in face gives way to your own
    const s = saved(), k = location.pathname + location.search + player.name;
    if(!s || applied.has(k)) return;
    applied.add(k);
    (s.url ? actFn("avatar", {url: s.url}) : actFn("photo", {img: s.img})).catch(()=>{});
  }

  window.Avatars = {
    open, apply,
    mine: ()=>{ const s = saved(); return s ? s.url || s.img : null; },
    src: p => p && (p.photo ? `/api/img/${p.photo}` : p.avatar || null),
  };
})();
