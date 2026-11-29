/* Universal Include / Exclude Anime Filter across all anime-powered games.
   Usage in any game lobby:
     HTML: AnimeFilter.button(settings, isHost)
     Wire: AnimeFilter.bind(rootEl, settings, isHost, ({includeAnime, excludeAnime}) => act("settings", {includeAnime, excludeAnime})) */
(function(){
  const SAVED_KEY = "agn:animeFilterDefault";
  let catalog = null;
  let fetching = null;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const isAr = () => !!(window.I18n && I18n.isAr && I18n.isAr());
  const T = (en, ar) => isAr() ? ar : en;

  const css = `
  .af-btn{
    display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;
    border:1px solid var(--line-2,rgba(255,255,255,.22));
    background:rgba(255,255,255,.06);color:var(--fg,#F4F6FF);
    border-radius:999px;padding:7px 14px;font:800 13px var(--body,system-ui);
    cursor:pointer;transition:transform .12s,border-color .16s,background .16s;
  }
  .af-btn:hover{border-color:var(--acc,#1FE6A8);background:rgba(255,255,255,.1)}
  .af-btn:active{transform:scale(.97)}
  .af-btn.active{border-color:#1FE6A8;background:rgba(31,230,168,.13)}
  .af-btn .af-b{font:800 11px var(--mono,monospace);padding:2px 7px;border-radius:999px}
  .af-btn .af-b.inc{background:rgba(31,230,168,.24);color:#86FAD6}
  .af-btn .af-b.exc{background:rgba(255,77,109,.24);color:#FFA6B7}

  .af-scrim{
    position:fixed;inset:0;z-index:275;
    background:rgba(4,7,16,.78);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
    display:grid;align-items:end;justify-items:center;animation:afFade .18s ease;
  }
  @media (min-width:620px){.af-scrim{align-items:center}}
  @keyframes afFade{from{opacity:0}}
  .af-sheet{
    width:min(540px,100%);max-height:86vh;display:flex;flex-direction:column;gap:12px;
    background:var(--night-2,#12172B);color:var(--fg,#F4F6FF);
    border:1px solid var(--line-2,rgba(255,255,255,.2));border-radius:22px 22px 0 0;
    padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));
    box-sizing:border-box;box-shadow:0 -22px 60px rgba(0,0,0,.85);
    font-family:var(--body,system-ui);animation:afUp .24s cubic-bezier(.22,1,.36,1);
  }
  @media (min-width:620px){.af-sheet{border-radius:22px}}
  @keyframes afUp{from{transform:translateY(42px);opacity:0}}
  .af-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
  .af-head h3{margin:0;font:800 20px var(--display,system-ui)}
  .af-x{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.07);color:inherit;font-size:20px;cursor:pointer}
  .af-sub{margin:0;font-size:13px;color:var(--muted,#97A3C6);line-height:1.45}

  .af-tabs{display:grid;grid-template-columns:1fr 1fr;gap:7px}
  .af-tab{
    border:1.5px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:var(--muted,#97A3C6);
    border-radius:13px;padding:10px 10px;font:800 13.5px var(--body,system-ui);cursor:pointer;
    transition:all .15s;
  }
  .af-tab.on.exc{border-color:#FF4D6D;background:rgba(255,77,109,.18);color:#FFD0D9}
  .af-tab.on.inc{border-color:#1FE6A8;background:rgba(31,230,168,.18);color:#C4FFE9}

  .af-srow{display:flex;gap:7px}
  .af-inp{
    flex:1;min-width:0;box-sizing:border-box;border-radius:12px;
    border:1.5px solid rgba(255,255,255,.18);background:rgba(6,10,22,.78);color:#FFF;
    padding:10px 13px;font:600 14.5px var(--body,system-ui);outline:none;
  }
  .af-inp:focus{border-color:#1FE6A8}
  .af-add{
    border:0;border-radius:12px;padding:0 15px;font:800 13.5px var(--body,system-ui);cursor:pointer;
    background:#1FE6A8;color:#06121C;white-space:nowrap;
  }
  .af-add.exc{background:#FF4D6D;color:#FFF}

  .af-sel{display:flex;flex-wrap:wrap;gap:6px;max-height:84px;overflow-y:auto}
  .af-pill{
    display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
    font:800 12.5px var(--body,system-ui);cursor:pointer;border:1px solid transparent;
  }
  .af-pill.inc{background:rgba(31,230,168,.2);border-color:rgba(31,230,168,.55);color:#C4FFE9}
  .af-pill.exc{background:rgba(255,77,109,.2);border-color:rgba(255,77,109,.55);color:#FFD0D9}

  .af-grid{
    display:flex;flex-wrap:wrap;gap:7px;overflow-y:auto;padding:2px 2px 6px;
    min-height:110px;max-height:36vh;overscroll-behavior:contain;
  }
  .af-chip{
    border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#E5ECFF;
    border-radius:999px;padding:6px 12px;font:700 12.5px var(--body,system-ui);cursor:pointer;
    transition:transform .1s,border-color .14s,background .14s;
  }
  .af-chip:active{transform:scale(.95)}
  .af-chip.inc{background:rgba(31,230,168,.22);border-color:#1FE6A8;color:#C4FFE9}
  .af-chip.exc{background:rgba(255,77,109,.22);border-color:#FF4D6D;color:#FFD0D9;text-decoration:line-through}

  .af-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid rgba(255,255,255,.1);padding-top:10px}
  .af-ghost{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:var(--muted,#97A3C6);border-radius:999px;padding:7px 12px;font:800 12px var(--body,system-ui);cursor:pointer}
  .af-done{border:0;border-radius:999px;padding:9px 20px;background:var(--paper,#F5F7FF);color:var(--ink,#0D1122);font:800 14px var(--body,system-ui);cursor:pointer}`;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  function loadCatalog(){
    if(catalog) return Promise.resolve(catalog);
    if(!fetching){
      fetching = fetch("/api/animes").then(r => r.json()).then(j => {
        catalog = (j && j.animes) || [];
        return catalog;
      }).catch(() => []);
    }
    return fetching;
  }

  function norm(s){ return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

  function button(settings, isHost){
    const inc = (settings && settings.includeAnime) || [];
    const exc = (settings && settings.excludeAnime) || [];
    const active = inc.length > 0 || exc.length > 0;
    const label = active
      ? T("Anime Filter", "فلتر الأنمي")
      : T("Include / Exclude Animes", "تضمين / استبعاد الأنميات");
    return `<button type="button" class="af-btn ${active ? "active" : ""}" data-af-open="1" data-no-i18n="1">
      <span>🎯 ${esc(label)}</span>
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

  function open({includeAnime=[], excludeAnime=[], editable=true, onChange}){
    let inc = includeAnime.slice();
    let exc = excludeAnime.slice();
    let mode = (inc.length && !exc.length) ? "inc" : "exc";
    let query = "";

    const sc = document.createElement("div");
    sc.className = "af-scrim";
    sc.setAttribute("data-no-i18n", "1");
    document.body.appendChild(sc);

    const emit = () => {
      if(editable && onChange) onChange({includeAnime: inc.slice(), excludeAnime: exc.slice()});
    };

    const toggleName = name => {
      if(!editable) return;
      const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 48);
      if(!clean) return;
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
      if(window.Juice) Juice.sfx.click();
      emit();
      paint();
    };

    const paint = () => {
      const saved = readSaved();
      const qn = norm(query);
      const list = (catalog || []).filter(nm => !qn || norm(nm).includes(qn));
      const incSet = new Set(inc.map(norm));
      const excSet = new Set(exc.map(norm));

      sc.innerHTML = `<div class="af-sheet" role="dialog" aria-modal="true" dir="${isAr() ? "rtl" : "ltr"}">
        <div class="af-head">
          <h3>🎯 ${esc(T("Include / Exclude Animes", "تضمين أو استبعاد الأنميات"))}</h3>
          <button type="button" class="af-x" id="afClose">×</button>
        </div>
        <p class="af-sub">${esc(editable
          ? T("Exclude shows your group doesn't know (like Detective Conan), or pick specific animes to play only those!", "استبعد الأنميات التي لا يعرفها أصدقاؤك (مثل المحقق كونان)، أو اختر أنميات محددة لتلعبوا منها فقط!")
          : T("Current room anime filter (only the host can change it).", "فلتر الأنمي الحالي للغرفة (المضيف فقط يمكنه تعديله)."))}</p>

        ${editable ? `
          <div class="af-tabs">
            <button type="button" class="af-tab exc ${mode === "exc" ? "on" : ""}" data-af-mode="exc">✕ ${esc(T("Exclude Animes", "استبعاد أنميات"))} ${exc.length ? `(${exc.length})` : ""}</button>
            <button type="button" class="af-tab inc ${mode === "inc" ? "on" : ""}" data-af-mode="inc">✓ ${esc(T("Only Include", "تضمين فقط"))} ${inc.length ? `(${inc.length})` : ""}</button>
          </div>
          <form class="af-srow" id="afForm">
            <input class="af-inp" id="afSearch" value="${esc(query)}" placeholder="${esc(T("Search or type any anime name…", "ابحث أو اكتب اسم أي أنمي…"))}">
            <button type="submit" class="af-add ${mode}">${mode === "exc" ? esc(T("Exclude", "استبعاد")) : esc(T("Include", "تضمين"))}</button>
          </form>` : ""}

        ${(inc.length || exc.length) ? `
          <div class="af-sel">
            ${inc.map(nm => `<button type="button" class="af-pill inc" data-af-rm-inc="${esc(nm)}">✓ ${esc(nm)} ${editable ? "×" : ""}</button>`).join("")}
            ${exc.map(nm => `<button type="button" class="af-pill exc" data-af-rm-exc="${esc(nm)}">✕ ${esc(nm)} ${editable ? "×" : ""}</button>`).join("")}
          </div>` : ""}

        ${editable ? `
          <div class="af-grid">
            ${catalog === null ? `<span class="af-sub">${esc(T("Loading anime list…", "جارٍ تحميل قائمة الأنميات…"))}</span>`
            : list.length ? list.map(nm => {
                const k = norm(nm);
                const cls = incSet.has(k) ? "inc" : excSet.has(k) ? "exc" : "";
                return `<button type="button" class="af-chip ${cls}" data-af-pick="${esc(nm)}">${cls === "inc" ? "✓ " : cls === "exc" ? "✕ " : ""}${esc(nm)}</button>`;
              }).join("")
            : `<span class="af-sub">${esc(T("Press Enter or the button above to add this custom anime!", "اضغط Enter أو الزر بالأعلى لإضافة هذا الأنمي!"))}</span>`}
          </div>` : ""}

        <div class="af-foot">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${(editable && (inc.length || exc.length)) ? `<button type="button" class="af-ghost" id="afClear">${esc(T("Clear All", "مسح الكل"))}</button>` : ""}
            ${(editable && (inc.length || exc.length)) ? `<button type="button" class="af-ghost" id="afSaveDef">💾 ${esc(T("Save default", "حفظ كافتراضي"))}</button>` : ""}
            ${(editable && saved) ? `<button type="button" class="af-ghost" id="afLoadDef">📋 ${esc(T("Load saved", "تحميل المحفوظ"))}</button>` : ""}
          </div>
          <button type="button" class="af-done" id="afDone">${esc(T("Done", "تم"))}</button>
        </div>
      </div>`;

      const close = () => sc.remove();
      sc.onclick = e => { if(e.target === sc) close(); };
      sc.querySelector("#afClose").onclick = close;
      sc.querySelector("#afDone").onclick = close;

      sc.querySelectorAll("[data-af-mode]").forEach(b => b.onclick = () => { mode = b.dataset.afMode; paint(); });
      sc.querySelectorAll("[data-af-pick]").forEach(b => b.onclick = () => toggleName(b.dataset.afPick));
      sc.querySelectorAll("[data-af-rm-inc]").forEach(b => b.onclick = () => {
        if(!editable) return;
        inc = inc.filter(x => x !== b.dataset.afRmInc); emit(); paint();
      });
      sc.querySelectorAll("[data-af-rm-exc]").forEach(b => b.onclick = () => {
        if(!editable) return;
        exc = exc.filter(x => x !== b.dataset.afRmExc); emit(); paint();
      });
      const sInp = sc.querySelector("#afSearch");
      if(sInp){
        sInp.oninput = e => {
          query = e.target.value;
          const pos = e.target.selectionStart;
          paint();
          const n2 = sc.querySelector("#afSearch");
          if(n2){ n2.focus(); try{ n2.setSelectionRange(pos, pos); }catch(err){} }
        };
      }
      const frm = sc.querySelector("#afForm");
      if(frm) frm.onsubmit = e => {
        e.preventDefault();
        const val = query.trim(); if(!val) return;
        query = "";
        toggleName(val);
      };
      const clr = sc.querySelector("#afClear");
      if(clr) clr.onclick = () => { inc = []; exc = []; emit(); paint(); };
      const sv = sc.querySelector("#afSaveDef");
      if(sv) sv.onclick = () => {
        try{ localStorage.setItem(SAVED_KEY, JSON.stringify({includeAnime: inc, excludeAnime: exc})); }catch(e){}
        sv.textContent = "✓ " + T("Saved!", "تم الحفظ!");
        if(window.Juice) Juice.sfx.pop();
      };
      const ld = sc.querySelector("#afLoadDef");
      if(ld) ld.onclick = () => {
        const d = readSaved();
        if(d){ inc = (d.includeAnime || []).slice(); exc = (d.excludeAnime || []).slice(); emit(); paint(); }
      };
    };

    paint();
    loadCatalog().then(() => { if(sc.isConnected) paint(); });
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

  window.AnimeFilter = {button, open, bind, loadCatalog};
})();
