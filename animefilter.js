/* Universal Include / Exclude Anime Filter across all anime-powered games.
   Usage in any game lobby:
     HTML: AnimeFilter.button(settings, isHost)
     Wire: AnimeFilter.bind(rootEl, settings, isHost, ({includeAnime, excludeAnime}) => act("settings", {includeAnime, excludeAnime}))
   The sheet is built once when it opens. Tapping a chip, typing a search or switching tabs only updates
   the parts that changed, so nothing flashes, the slide-up never replays and the list keeps its scroll. */
(function(){
  const SAVED_KEY = "agn:animeFilterDefault";
  let catalog = null;
  let fetching = null;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const isAr = () => !!(window.I18n && I18n.isAr && I18n.isAr());
  const T = (en, ar) => isAr() ? ar : en;
  const click = () => { if(window.Juice && Juice.sfx) Juice.sfx.click(); };

  const css = `
  .af-btn{
    display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;
    border:1px solid var(--line-2);background:var(--night-3);color:var(--fg);
    border-radius:999px;padding:7px 14px;font:700 13px var(--body,system-ui);
    cursor:pointer;transition:transform .12s,border-color .16s,background .16s;
  }
  .af-btn:hover{border-color:var(--muted)}
  .af-btn:active{transform:scale(.97)}
  .af-btn.active{border-color:color-mix(in srgb,var(--shrine) 60%,transparent)}
  .af-btn .af-b{font:700 11px var(--body,system-ui);padding:2px 7px;border-radius:999px}
  .af-btn .af-b.inc{background:color-mix(in srgb,var(--shrine) 20%,transparent);color:var(--shrine)}
  .af-btn .af-b.exc{background:color-mix(in srgb,var(--danger) 18%,transparent);color:var(--danger)}

  .af-scrim{
    position:fixed;inset:0;z-index:275;background:rgba(8,9,14,.62);
    display:grid;align-items:end;justify-items:center;animation:afFade .18s ease;
  }
  @media (min-width:620px){.af-scrim{align-items:center;padding:20px}}
  @keyframes afFade{from{opacity:0}}
  .af-sheet{
    width:min(540px,100%);max-height:88vh;max-height:88svh;display:flex;flex-direction:column;gap:12px;
    background:var(--night-2);color:var(--fg);
    border:1px solid var(--line);border-radius:22px 22px 0 0;
    padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));
    box-sizing:border-box;box-shadow:0 -12px 40px rgba(0,0,0,.4);
    font-family:var(--body,system-ui);animation:afUp .26s cubic-bezier(.22,1,.36,1);
  }
  @media (min-width:620px){.af-sheet{border-radius:22px}}
  @keyframes afUp{from{transform:translateY(36px);opacity:0}}
  .af-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
  .af-head h3{margin:0;font:700 19px var(--display,system-ui)}
  .af-x{width:34px;height:34px;border-radius:50%;border:0;background:var(--night-3);color:inherit;font-size:20px;line-height:1;cursor:pointer;flex:none}
  .af-sub{margin:0;font-size:13px;color:var(--muted);line-height:1.45}

  .af-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;background:var(--night-3)}
  .af-tab{
    border:0;background:transparent;color:var(--muted);
    border-radius:10px;padding:9px 10px;font:700 13.5px var(--body,system-ui);cursor:pointer;
    transition:background .16s,color .16s;
  }
  .af-tab.on{background:var(--night-2);color:var(--fg);box-shadow:0 1px 3px rgba(0,0,0,.25)}
  .af-tab.on.exc{color:var(--danger)}
  .af-tab.on.inc{color:var(--shrine)}

  .af-srow{display:flex;gap:7px}
  .af-inp{
    flex:1;min-width:0;box-sizing:border-box;border-radius:12px;
    border:1px solid var(--line-2);background:var(--night);color:var(--fg);
    padding:10px 13px;font:500 15px var(--body,system-ui);outline:none;
  }
  .af-inp:focus{border-color:var(--muted)}
  .af-add{
    border:0;border-radius:12px;padding:0 16px;font:700 13.5px var(--body,system-ui);cursor:pointer;
    background:var(--shrine);color:var(--on-shrine,#0B1A14);white-space:nowrap;
  }
  .af-add.exc{background:var(--danger);color:#fff}

  .af-sel{display:flex;flex-wrap:wrap;gap:6px;max-height:92px;overflow-y:auto}
  .af-sel:empty{display:none}
  .af-pill{
    display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
    font:600 12.5px var(--body,system-ui);cursor:pointer;border:0;
    animation:afPop .18s ease-out;
  }
  @keyframes afPop{from{transform:scale(.85);opacity:0}}
  .af-pill.inc{background:color-mix(in srgb,var(--shrine) 18%,transparent);color:var(--shrine)}
  .af-pill.exc{background:color-mix(in srgb,var(--danger) 16%,transparent);color:var(--danger)}
  .af-pill i{font-style:normal;opacity:.7}

  .af-grid{
    display:flex;flex-wrap:wrap;align-content:flex-start;gap:7px;overflow-y:auto;padding:2px 2px 6px;
    min-height:110px;max-height:38vh;overscroll-behavior:contain;
  }
  .af-chip{
    border:1px solid var(--line);background:var(--night-3);color:var(--fg);
    border-radius:999px;padding:6px 12px;font:600 13px var(--body,system-ui);cursor:pointer;
    transition:transform .1s,border-color .14s,background-color .14s,color .14s;
  }
  .af-chip:active{transform:scale(.95)}
  .af-chip.inc{background:color-mix(in srgb,var(--shrine) 18%,var(--night-3));border-color:color-mix(in srgb,var(--shrine) 55%,transparent);color:var(--shrine)}
  .af-chip.exc{background:color-mix(in srgb,var(--danger) 14%,var(--night-3));border-color:color-mix(in srgb,var(--danger) 50%,transparent);color:var(--danger);text-decoration:line-through}
  .af-chip.inc::before{content:"✓ "}
  .af-chip.exc::before{content:"✕ "}

  .af-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:12px}
  .af-ghost{border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:999px;padding:7px 12px;font:600 12.5px var(--body,system-ui);cursor:pointer}
  .af-done{border:0;border-radius:999px;padding:10px 22px;background:var(--fg);color:var(--night);font:700 14px var(--body,system-ui);cursor:pointer}
  .af-done:disabled{opacity:.4;cursor:not-allowed}
  .af-count{font:700 12.5px var(--body,system-ui);padding:4px 11px;border-radius:999px;background:var(--night-3);color:var(--muted)}
  .af-count.ok{background:color-mix(in srgb,var(--shrine) 18%,transparent);color:var(--shrine)}
  .af-count.more{background:color-mix(in srgb,var(--gold) 18%,transparent);color:var(--gold)}
  .af-err{color:var(--danger);font:600 13px var(--body,system-ui)}
  .af-err:empty{display:none}`;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  function loadCatalog(){
    if(catalog) return Promise.resolve(catalog);
    if(!fetching){
      fetching = fetch("/api/animes").then(r => r.json()).then(j => {
        catalog = (j && j.animes) || [];
        return catalog;
      }).catch(() => { catalog = []; return catalog; });
    }
    return fetching;
  }

  function norm(s){ return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  const cleanName = name => String(name || "").replace(/\s+/g, " ").trim().slice(0, 48);

  function button(settings, isHost){
    const inc = (settings && settings.includeAnime) || [];
    const exc = (settings && settings.excludeAnime) || [];
    const active = inc.length > 0 || exc.length > 0;
    const label = active ? T("Anime filter", "فلتر الأنمي") : T("Include / Exclude Animes", "تضمين / استبعاد الأنميات");
    return `<button type="button" class="af-btn ${active ? "active" : ""}" data-af-open="1" data-no-i18n="1">
      <span>${esc(label)}</span>
      ${inc.length ? `<span class="af-b inc">✓ ${inc.length}</span>` : ""}
      ${exc.length ? `<span class="af-b exc">✕ ${exc.length}</span>` : ""}
    </button>`;
  }

  function readSaved(){
    try{
      const v = JSON.parse(localStorage.getItem(SAVED_KEY) || "null");
      if(v && (Array.isArray(v.includeAnime) || Array.isArray(v.excludeAnime))) return v;
    }catch(e){}
    return null;
  }

  /* The shared sheet: a scrim with a dialog, closed by the ×, Done, a tap outside, Escape or Back. */
  function makeSheet(html){
    const sc = document.createElement("div");
    sc.className = "af-scrim";
    sc.setAttribute("data-no-i18n", "1");
    sc.innerHTML = `<div class="af-sheet" role="dialog" aria-modal="true" dir="${isAr() ? "rtl" : "ltr"}">${html}</div>`;
    document.body.appendChild(sc);
    const close = () => { sc.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = e => { if(e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    sc.addEventListener("click", e => { if(e.target === sc) close(); });
    return {sc, $: s => sc.querySelector(s), close};
  }
  if(window.BackGuard) BackGuard.onBack(() => { const s = document.querySelector(".af-scrim"); if(s){ s.remove(); return true; } return false; });

  /* Fills the chip list once the catalog arrives; afterwards chips only change class or hide. */
  function fillGrid(grid, onPick, emptyText){
    if(catalog === null){ grid.innerHTML = `<span class="af-sub">${esc(T("Loading anime list…", "جارٍ تحميل قائمة الأنميات…"))}</span>`; return; }
    grid.innerHTML = catalog.map(nm => `<button type="button" class="af-chip" data-k="${esc(norm(nm))}" data-name="${esc(nm)}">${esc(nm)}</button>`).join("")
      + `<span class="af-sub af-none" hidden>${esc(emptyText)}</span>`;
    grid.onclick = e => { const b = e.target.closest(".af-chip"); if(b) onPick(b.dataset.name); };
  }
  function filterGrid(grid, query){
    const qn = norm(query);
    let shown = 0;
    grid.querySelectorAll(".af-chip").forEach(c => { const hit = !qn || c.dataset.k.includes(qn); c.hidden = !hit; if(hit) shown++; });
    const none = grid.querySelector(".af-none"); if(none) none.hidden = shown > 0;
  }
  function markGrid(grid, incSet, excSet){
    grid.querySelectorAll(".af-chip").forEach(c => {
      const k = c.dataset.k;
      c.classList.toggle("inc", incSet.has(k));
      c.classList.toggle("exc", !!excSet && excSet.has(k));
    });
  }

  /* ---------- Host: include / exclude animes for the whole room ---------- */
  function open({includeAnime=[], excludeAnime=[], editable=true, onChange}){
    let inc = includeAnime.slice();
    let exc = excludeAnime.slice();
    let mode = (inc.length && !exc.length) ? "inc" : "exc";
    let query = "";

    const S = makeSheet(`
      <div class="af-head"><h3>${esc(T("Include / Exclude Animes", "تضمين أو استبعاد الأنميات"))}</h3><button type="button" class="af-x" data-close aria-label="Close">×</button></div>
      <p class="af-sub">${esc(editable
        ? T("Exclude shows your group doesn't know, or pick specific animes to play only those.", "استبعد الأنميات التي لا يعرفها أصدقاؤك، أو اختر أنميات محددة لتلعبوا منها فقط.")
        : T("Current room anime filter (only the host can change it).", "فلتر الأنمي الحالي للغرفة (المضيف فقط يمكنه تعديله)."))}</p>
      ${editable ? `
        <div class="af-tabs" role="tablist">
          <button type="button" class="af-tab exc" data-af-mode="exc"></button>
          <button type="button" class="af-tab inc" data-af-mode="inc"></button>
        </div>
        <form class="af-srow" id="afForm">
          <input class="af-inp" id="afSearch" placeholder="${esc(T("Search or type any anime name…", "ابحث أو اكتب اسم أي أنمي…"))}" autocomplete="off" enterkeyhint="done">
          <button type="submit" class="af-add" id="afAdd"></button>
        </form>` : ""}
      <div class="af-sel" id="afSel"></div>
      ${editable ? `<div class="af-grid" id="afGrid"></div>` : ""}
      <div class="af-foot">
        <div style="display:flex;gap:6px;flex-wrap:wrap" id="afTools"></div>
        <button type="button" class="af-done" data-close>${esc(T("Done", "تم"))}</button>
      </div>`);
    const grid = S.$("#afGrid");

    const emit = () => { if(editable && onChange) onChange({includeAnime: inc.slice(), excludeAnime: exc.slice()}); };
    const sync = () => {
      const incSet = new Set(inc.map(norm)), excSet = new Set(exc.map(norm));
      if(editable){
        S.sc.querySelectorAll("[data-af-mode]").forEach(b => {
          const m = b.dataset.afMode, n = m === "exc" ? exc.length : inc.length;
          b.classList.toggle("on", m === mode);
          b.textContent = (m === "exc" ? "✕ " + T("Exclude", "استبعاد") : "✓ " + T("Only include", "تضمين فقط")) + (n ? ` (${n})` : "");
        });
        const add = S.$("#afAdd"); add.className = "af-add " + mode; add.textContent = mode === "exc" ? T("Exclude", "استبعاد") : T("Include", "تضمين");
        markGrid(grid, incSet, excSet);
      }
      S.$("#afSel").innerHTML = inc.map(nm => `<button type="button" class="af-pill inc" data-rm-inc="${esc(nm)}">✓ ${esc(nm)}${editable ? " <i>×</i>" : ""}</button>`).join("")
        + exc.map(nm => `<button type="button" class="af-pill exc" data-rm-exc="${esc(nm)}">✕ ${esc(nm)}${editable ? " <i>×</i>" : ""}</button>`).join("");
      const saved = readSaved(), any = inc.length || exc.length;
      S.$("#afTools").innerHTML = !editable ? "" :
        (any ? `<button type="button" class="af-ghost" data-tool="clear">${esc(T("Clear all", "مسح الكل"))}</button><button type="button" class="af-ghost" data-tool="save">${esc(T("Save as default", "حفظ كافتراضي"))}</button>` : "")
        + (saved ? `<button type="button" class="af-ghost" data-tool="load">${esc(T("Load saved", "تحميل المحفوظ"))}</button>` : "");
    };
    const toggleName = name => {
      if(!editable) return;
      const clean = cleanName(name); if(!clean) return;
      const k = norm(clean);
      if(mode === "inc"){
        exc = exc.filter(x => norm(x) !== k);
        if(inc.some(x => norm(x) === k)) inc = inc.filter(x => norm(x) !== k);
        else if(inc.length < 16) inc.push(clean);
      } else {
        inc = inc.filter(x => norm(x) !== k);
        if(exc.some(x => norm(x) === k)) exc = exc.filter(x => norm(x) !== k);
        else if(exc.length < 16) exc.push(clean);
      }
      click(); emit(); sync();
    };

    S.sc.addEventListener("click", e => {
      if(e.target.closest("[data-close]")) return S.close();
      const m = e.target.closest("[data-af-mode]"); if(m){ mode = m.dataset.afMode; sync(); return; }
      if(!editable) return;
      const ri = e.target.closest("[data-rm-inc]"), re = e.target.closest("[data-rm-exc]");
      if(ri){ inc = inc.filter(x => x !== ri.dataset.rmInc); click(); emit(); sync(); return; }
      if(re){ exc = exc.filter(x => x !== re.dataset.rmExc); click(); emit(); sync(); return; }
      const t = e.target.closest("[data-tool]"); if(!t) return;
      if(t.dataset.tool === "clear"){ inc = []; exc = []; emit(); sync(); }
      if(t.dataset.tool === "save"){
        try{ localStorage.setItem(SAVED_KEY, JSON.stringify({includeAnime: inc, excludeAnime: exc})); }catch(err){}
        t.textContent = "✓ " + T("Saved", "تم الحفظ"); if(window.Juice && Juice.sfx) Juice.sfx.pop();
      }
      if(t.dataset.tool === "load"){ const d = readSaved(); if(d){ inc = (d.includeAnime || []).slice(); exc = (d.excludeAnime || []).slice(); emit(); sync(); } }
    });
    if(editable){
      const inp = S.$("#afSearch");
      inp.addEventListener("input", () => { query = inp.value; filterGrid(grid, query); });
      S.$("#afForm").addEventListener("submit", e => {
        e.preventDefault();
        const val = query.trim(); if(!val) return;
        query = ""; inp.value = ""; filterGrid(grid, ""); toggleName(val);
      });
      fillGrid(grid, toggleName, T("Press Enter or the button above to add this anime.", "اضغط Enter أو الزر بالأعلى لإضافة هذا الأنمي."));
    }
    sync();
    if(editable) loadCatalog().then(() => {
      if(!S.sc.isConnected) return;
      fillGrid(grid, toggleName, T("Press Enter or the button above to add this anime.", "اضغط Enter أو الزر بالأعلى لإضافة هذا الأنمي."));
      filterGrid(grid, query); sync();
    });
  }

  function bind(root, settings, isHost, onChange){
    const btn = (root || document).querySelector("[data-af-open]");
    if(!btn) return;
    btn.onclick = () => open({
      includeAnime: (settings && settings.includeAnime) || [],
      excludeAnime: (settings && settings.excludeAnime) || [],
      editable: !!isHost,
      onChange,
    });
  }

  /* ---------- Per-player lobby anime picker (min 3, no max) ---------- */
  function playerButton(mePlayer, room){
    const mine = (mePlayer && mePlayer.watchedAnime) || [];
    const players = (room && room.players) ? Object.values(room.players) : [];
    const pickedPlayers = players.filter(p => (p.watchedAnime || []).length >= 3).length;
    const active = mine.length >= 3;
    const label = active ? T("My animes", "أنمياتي") : T("Pick my animes (3+)", "اختر أنمياتك (+3)");
    const extra = pickedPlayers > 0 && !active ? ` · ${pickedPlayers}/${players.length}` : "";
    return `<button type="button" class="af-btn ${active ? "active" : ""}" data-af-player="1" data-no-i18n="1">
      <span>${esc(label)}${esc(extra)}</span>
      ${active ? `<span class="af-b inc">✓ ${mine.length}</span>` : ""}
    </button>`;
  }

  function openPlayerPicker({selected=[], onSave}){
    let picks = selected.slice();
    let query = "";
    let busy = false;

    const S = makeSheet(`
      <div class="af-head"><h3>${esc(T("Pick your animes", "اختر الأنميات التي تعرفها"))}</h3><button type="button" class="af-x" data-close aria-label="Close">×</button></div>
      <p class="af-sub">${esc(T("Choose at least 3 (no maximum) so characters and questions come from shows you know.", "اختر 3 أنميات على الأقل (بدون حد أقصى) لتظهر لك شخصيات وأسئلة من أنميات تعرفها."))}</p>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span class="af-count" id="afpCount"></span>
        <button type="button" class="af-ghost" id="afpClear" hidden>${esc(T("Clear all", "مسح الكل"))}</button>
      </div>
      <form class="af-srow" id="afpForm">
        <input class="af-inp" id="afpSearch" placeholder="${esc(T("Search or type any anime name…", "ابحث أو اكتب اسم أي أنمي…"))}" autocomplete="off" enterkeyhint="done">
        <button type="submit" class="af-add">+ ${esc(T("Add", "إضافة"))}</button>
      </form>
      <div class="af-sel" id="afpSel"></div>
      <div class="af-grid" id="afpGrid"></div>
      <div class="af-err" id="afpErr"></div>
      <div class="af-foot">
        <span class="af-sub" id="afpNeed"></span>
        <button type="button" class="af-done" id="afpSave"></button>
      </div>`);
    const grid = S.$("#afpGrid"), inp = S.$("#afpSearch");

    const sync = () => {
      const cnt = picks.length, valid = cnt === 0 || cnt >= 3, needMore = cnt > 0 && cnt < 3;
      const c = S.$("#afpCount");
      c.className = "af-count " + (cnt >= 3 ? "ok" : needMore ? "more" : "");
      c.textContent = cnt >= 3 ? T(`✓ ${cnt} selected`, `✓ تم اختيار ${cnt}`) : T(`${cnt} / 3 minimum`, `${cnt} / 3 الحد الأدنى`);
      S.$("#afpClear").hidden = !cnt;
      S.$("#afpSel").innerHTML = picks.map(nm => `<button type="button" class="af-pill inc" data-rm="${esc(nm)}">✓ ${esc(nm)} <i>×</i></button>`).join("");
      S.$("#afpNeed").textContent = needMore ? T(`Pick ${3 - cnt} more to save`, `اختر ${3 - cnt} إضافية للحفظ`) : "";
      const save = S.$("#afpSave");
      save.disabled = !valid || busy;
      save.textContent = busy ? T("Saving…", "جارٍ الحفظ…") : cnt === 0 ? T("Use all animes", "استخدام كل الأنميات") : T(`Save ${cnt} animes`, `حفظ ${cnt} أنميات`);
      markGrid(grid, new Set(picks.map(norm)), null);
    };
    const toggle = name => {
      const clean = cleanName(name); if(!clean) return;
      const k = norm(clean);
      if(picks.some(x => norm(x) === k)) picks = picks.filter(x => norm(x) !== k);
      else picks.push(clean);
      S.$("#afpErr").textContent = "";
      click(); sync();
    };

    S.sc.addEventListener("click", async e => {
      if(e.target.closest("[data-close]")) return S.close();
      const rm = e.target.closest("[data-rm]"); if(rm){ toggle(rm.dataset.rm); return; }
      if(e.target.closest("#afpClear")){ picks = []; sync(); return; }
      if(e.target.closest("#afpSave")){
        const cnt = picks.length;
        if(busy || !(cnt === 0 || cnt >= 3)) return;
        busy = true; sync();
        try{
          if(onSave) await onSave(picks.slice());
          if(window.Juice && Juice.sfx) Juice.sfx.pop();
          S.close();
        }catch(err){
          busy = false; S.$("#afpErr").textContent = err.message || T("Could not save your picks.", "تعذر حفظ اختياراتك."); sync();
        }
      }
    });
    inp.addEventListener("input", () => { query = inp.value; filterGrid(grid, query); });
    S.$("#afpForm").addEventListener("submit", e => {
      e.preventDefault();
      const v = query.trim(); if(!v) return;
      query = ""; inp.value = ""; filterGrid(grid, ""); toggle(v);
    });
    const empty = T("Press Enter or + Add to include this anime.", "اضغط Enter أو + إضافة لإدراج هذا الأنمي.");
    fillGrid(grid, toggle, empty);
    sync();
    loadCatalog().then(() => { if(!S.sc.isConnected) return; fillGrid(grid, toggle, empty); filterGrid(grid, query); sync(); });
  }

  function bindPlayer(root, mePlayer, onSave){
    const btn = (root || document).querySelector("[data-af-player]");
    if(!btn) return;
    btn.onclick = () => openPlayerPicker({
      selected: (mePlayer && mePlayer.watchedAnime) || [],
      onSave,
    });
  }

  window.AnimeFilter = {button, open, bind, playerButton, openPlayerPicker, bindPlayer, loadCatalog};
})();
