/* Optional Account System (Username + Password + Security Question Reset + Watched Anime Profile).
   - Zero email required; 100% optional (guests play normally).
   - Auto-attaches X-Auth-Token to same-origin /api/* fetch calls so joining any game syncs your watched anime!
   - Auto-mounts a sleek account pill in the Hub & game top bars. */
(function(){
  const TOK_KEY = "agn:authToken";
  let token = "";
  let user = null;
  let questions = [
    "What was the very first anime you watched?",
    "Who is your all-time favorite anime character?",
    "What is your childhood nickname?",
    "What was the name of your first pet?",
    "What city were you born in?",
    "What is your favorite food?",
  ];
  let catalog = null;
  let btnEl = null;

  try{ token = localStorage.getItem(TOK_KEY) || ""; }catch(e){}

  // Transparently attach X-Auth-Token to same-origin /api/ requests
  const rawFetch = window.fetch.bind(window);
  window.fetch = function(input, init){
    try{
      if(token){
        const url = typeof input === "string" ? input : (input && input.url) || "";
        if(url.startsWith("/api/") || url.startsWith(location.origin + "/api/")){
          init = init ? {...init} : {};
          const h = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
          if(!h.has("X-Auth-Token")) h.set("X-Auth-Token", token);
          init.headers = h;
        }
      }
    }catch(e){}
    return rawFetch(input, init);
  };

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const isAr = () => !!(window.I18n && I18n.isAr && I18n.isAr());
  const T = (en, ar) => isAr() ? ar : en;

  const css = `
  .acc-btn{
    display:inline-flex;align-items:center;gap:6px;flex:none;
    height:36px;padding:0 12px;border-radius:999px;
    border:1px solid var(--line);background:var(--night-3);color:var(--fg);
    font:700 12.5px var(--body,system-ui);cursor:pointer;white-space:nowrap;
    transition:transform .12s,border-color .16s,background .16s;
  }
  .acc-btn:hover{border-color:var(--line-2)}
  .acc-btn:active{transform:scale(.95)}
  .acc-btn.in{border-color:color-mix(in srgb,var(--shrine) 50%,transparent)}
  .acc-btn .acc-cnt{background:color-mix(in srgb,var(--shrine) 22%,transparent);color:var(--shrine);border-radius:999px;padding:1px 6px;font:700 10.5px var(--body,system-ui)}
  @media (max-width:520px){.acc-btn .acc-lbl{max-width:72px;overflow:hidden;text-overflow:ellipsis}}

  .acc-scrim{
    position:fixed;inset:0;z-index:280;background:rgba(8,9,14,.62);
    display:grid;align-items:end;justify-items:center;animation:accFade .18s ease;
  }
  @media (min-width:620px){.acc-scrim{align-items:center;padding:20px}}
  @keyframes accFade{from{opacity:0}}
  .acc-sheet{
    width:min(520px,100%);max-height:88vh;max-height:88svh;overflow-y:auto;box-sizing:border-box;
    background:var(--night-2);color:var(--fg);
    border:1px solid var(--line);border-radius:22px 22px 0 0;
    padding:18px 18px calc(20px + env(safe-area-inset-bottom,0px));
    display:grid;gap:12px;box-shadow:0 -12px 40px rgba(0,0,0,.4);
    font-family:var(--body,system-ui);overscroll-behavior:contain;
  }
  .acc-sheet.enter{animation:accUp .26s cubic-bezier(.22,1,.36,1)}
  @media (min-width:620px){.acc-sheet{border-radius:22px}}
  @keyframes accUp{from{transform:translateY(36px);opacity:0}}
  .acc-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
  .acc-head h3{margin:0;font:700 19px var(--display,system-ui)}
  .acc-x{width:34px;height:34px;border-radius:50%;border:0;background:var(--night-3);color:inherit;font-size:20px;line-height:1;cursor:pointer;flex:none}
  .acc-sub{margin:0;font-size:13px;color:var(--muted);line-height:1.45}
  .acc-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;background:var(--night-3)}
  .acc-tab{border:0;background:transparent;color:var(--muted);border-radius:10px;padding:9px;font:700 13.5px var(--body,system-ui);cursor:pointer;transition:background .16s,color .16s}
  .acc-tab.on{background:var(--night-2);color:var(--fg);box-shadow:0 1px 3px rgba(0,0,0,.25)}
  .acc-fld{display:grid;gap:5px}
  .acc-fld label{font:600 12.5px var(--body,system-ui);color:var(--muted)}
  .acc-inp,.acc-sel{
    width:100%;box-sizing:border-box;border-radius:12px;
    border:1px solid var(--line-2);background:var(--night);color:var(--fg);
    padding:10px 12px;font:500 15px var(--body,system-ui);outline:none;
  }
  .acc-inp:focus,.acc-sel:focus{border-color:var(--muted)}
  .acc-sel option{background:var(--night-2);color:var(--fg)}
  .acc-err{color:var(--danger);font:600 13px var(--body,system-ui);min-height:16px}
  .acc-ok{color:var(--shrine);font:600 13px var(--body,system-ui)}
  .acc-pri{width:100%;border:0;border-radius:13px;padding:12px;background:var(--lantern);color:var(--on-lantern);font:700 15px var(--body,system-ui);cursor:pointer}
  .acc-pri:disabled{opacity:.45;cursor:wait}
  .acc-ghost{border:1px solid var(--line);background:transparent;color:var(--fg);border-radius:12px;padding:9px 14px;font:600 13px var(--body,system-ui);cursor:pointer}
  .acc-link{border:0;background:none;color:var(--muted);font:600 13px var(--body,system-ui);cursor:pointer;text-decoration:underline;padding:2px}
  .acc-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .acc-grid{display:flex;flex-wrap:wrap;align-content:flex-start;gap:6px;max-height:32vh;overflow-y:auto;padding:2px;overscroll-behavior:contain}
  .acc-chip{border:1px solid var(--line);background:var(--night-3);color:var(--fg);border-radius:999px;padding:6px 11px;font:600 13px var(--body,system-ui);cursor:pointer;transition:background-color .14s,border-color .14s,color .14s,transform .1s}
  .acc-chip:active{transform:scale(.95)}
  .acc-chip.on{border-color:color-mix(in srgb,var(--shrine) 55%,transparent);background:color-mix(in srgb,var(--shrine) 18%,var(--night-3));color:var(--shrine)}
  .acc-grid .acc-chip.on::before{content:"✓ "}
  .acc-wsel{display:flex;flex-wrap:wrap;gap:5px;max-height:76px;overflow-y:auto}
  .acc-wsel:empty{display:none}
  .acc-tog{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;background:var(--night-3)}
  .acc-sw{width:46px;height:26px;border-radius:999px;border:0;background:var(--line-2);position:relative;cursor:pointer;flex:none;direction:ltr}
  .acc-sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .18s}
  .acc-sw.on{background:var(--shrine)}.acc-sw.on::after{transform:translateX(20px)}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  async function apiAuth(path, body){
    const r = await rawFetch(path, body ? {
      method: "POST",
      headers: {"Content-Type": "application/json", ...(token ? {"X-Auth-Token": token} : {})},
      body: JSON.stringify(body),
    } : {headers: token ? {"X-Auth-Token": token} : {}});
    const j = await r.json().catch(() => ({}));
    if(!r.ok) throw new Error(j.error || "Something went wrong");
    return j;
  }

  function saveSession(tok, u){
    token = tok || "";
    user = u || null;
    try{
      if(token) localStorage.setItem(TOK_KEY, token);
      else localStorage.removeItem(TOK_KEY);
      if(user && user.username){
        localStorage.setItem("agn:name", JSON.stringify(user.username));
        localStorage.setItem("mk:name", JSON.stringify(user.username));
      }
    }catch(e){}
    paintButton();
    autofillInputs();
  }

  function autofillInputs(){
    if(!user || !user.username) return;
    document.querySelectorAll('input[id$="Name"], input[placeholder*="name" i]').forEach(el => {
      if(!el.value && !el.closest(".acc-sheet")) el.value = user.username;
    });
  }

  function loadCatalog(){
    if(catalog) return Promise.resolve(catalog);
    return rawFetch("/api/animes").then(r => r.json()).then(j => { catalog = (j && j.animes) || []; return catalog; }).catch(() => []);
  }

  function paintButton(){
    if(!btnEl) return;
    if(user){
      const n = (user.watchedAnime || []).length;
      btnEl.className = "acc-btn in";
      btnEl.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg><span class="acc-lbl">${esc(user.username)}</span>${n ? `<span class="acc-cnt">${n}</span>` : ""}`;
      btnEl.title = T("Account & Watched Anime", "الحساب والأنميات المشاهدة");
    } else {
      btnEl.className = "acc-btn";
      btnEl.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg><span class="acc-lbl">${esc(T("Sign in", "دخول"))}</span>`;
      btnEl.title = T("Sign in / Create optional account", "تسجيل الدخول أو إنشاء حساب اختياري");
    }
  }

  function mountButton(){
    if(btnEl && btnEl.isConnected) return;
    const slot = document.querySelector(".top-act, header.top, .bar .wrap");
    if(!slot) return;
    btnEl = document.createElement("button");
    btnEl.type = "button";
    btnEl.setAttribute("data-no-i18n", "1");
    btnEl.onclick = () => openModal();
    if(slot.classList.contains("top-act")){
      slot.insertBefore(btnEl, slot.firstChild);
    } else {
      const th = slot.querySelector("[data-theme-slot], .theme-btn, .mute");
      th ? slot.insertBefore(btnEl, th) : slot.appendChild(btnEl);
    }
    paintButton();
  }

  function openModal(initialView){
    let view = initialView || (user ? "profile" : "login"); // "login" | "signup" | "onboard" | "reset" | "profile"
    let errMsg = "", okMsg = "", busy = false;
    let resetUser = "", resetQ = "";
    let query = "";
    let draftWatched = user ? (user.watchedAnime || []).slice() : [];
    let draftUse = user ? (user.useWatched !== false) : true;

    const sc = document.createElement("div");
    sc.className = "acc-scrim";
    sc.setAttribute("data-no-i18n", "1");
    document.body.appendChild(sc);

    const close = () => sc.remove();

    const toggleAnime = nm => {
      const clean = String(nm || "").replace(/\s+/g, " ").trim().slice(0, 48);
      if(!clean) return;
      const k = norm(clean);
      if(draftWatched.some(x => norm(x) === k)) draftWatched = draftWatched.filter(x => norm(x) !== k);
      else if(draftWatched.length < 80) draftWatched.push(clean);
      if(window.Juice) Juice.sfx.click();
      syncWatched();
    };
    const selHTML = () => draftWatched.map(nm => `<button type="button" class="acc-chip on" data-w-pick="${esc(nm)}">✓ ${esc(nm)} ×</button>`).join("");
    const syncWatched = () => {
      const wSet = new Set(draftWatched.map(norm));
      sc.querySelectorAll(".acc-grid [data-w-pick]").forEach(b => b.classList.toggle("on", wSet.has(norm(b.dataset.wPick))));
      const box = sc.querySelector("#wSel"); if(box) box.innerHTML = selHTML();
      const lbl = sc.querySelector("#wSelLbl"); if(lbl){ lbl.hidden = !draftWatched.length; lbl.textContent = T(`Selected (${draftWatched.length}):`, `المختارة (${draftWatched.length}):`); }
    };
    const filterWatched = () => {
      const qn = norm(query);
      sc.querySelectorAll(".acc-grid [data-w-pick]").forEach(b => { b.hidden = !!qn && !norm(b.dataset.wPick).includes(qn); });
    };
    // one listener for every anime chip, so chips can come and go freely
    sc.addEventListener("click", e => { const b = e.target.closest("[data-w-pick]"); if(b) toggleAnime(b.dataset.wPick); });

    let entered = false;
    const paint = () => {
      // keep anything typed and the list's scroll position across a redraw (an error message, a busy state)
      const keep = {}; sc.querySelectorAll("input[id],select[id]").forEach(i => { keep[i.id] = i.value; });
      const gridTop = sc.querySelector(".acc-grid")?.scrollTop || 0;
      const dir = isAr() ? "rtl" : "ltr";
      let bodyHtml = "";

      if(view === "login" || view === "signup"){
        bodyHtml = `
          <div class="acc-head">
            <h3>👤 ${esc(T("Optional Account", "حساب اختياري"))}</h3>
            <button type="button" class="acc-x" id="accX">×</button>
          </div>
          <p class="acc-sub">${esc(T("Save the anime you've watched so Who Am I? & other games pick characters you actually know. No email needed!", "احفظ الأنميات التي شاهدتها حتى تختار لعبة من أنا؟ وبقية الألعاب شخصيات تعرفها فعلاً. بدون بريد إلكتروني!"))}</p>
          <div class="acc-tabs">
            <button type="button" class="acc-tab ${view==="login"?"on":""}" data-v="login">${esc(T("Sign In", "تسجيل الدخول"))}</button>
            <button type="button" class="acc-tab ${view==="signup"?"on":""}" data-v="signup">${esc(T("Create Account", "إنشاء حساب"))}</button>
          </div>
          ${view === "login" ? `
            <form id="loginF" style="display:grid;gap:10px">
              <div class="acc-fld"><label>${esc(T("Username", "اسم المستخدم"))}</label><input class="acc-inp" id="lUser" maxlength="16" autocomplete="username" required></div>
              <div class="acc-fld"><label>${esc(T("Password", "كلمة المرور"))}</label><input class="acc-inp" id="lPass" type="password" maxlength="72" autocomplete="current-password" required></div>
              <div class="acc-err">${esc(errMsg)}</div>
              <button type="submit" class="acc-pri" ${busy?"disabled":""}>${esc(T("Sign In", "دخول"))}</button>
              <div style="text-align:center"><button type="button" class="acc-link" id="goReset">${esc(T("Forgot password? Reset with security question", "نسيت كلمة المرور؟ استعدها بسؤال الأمان"))}</button></div>
            </form>
          ` : `
            <form id="signupF" style="display:grid;gap:10px">
              <div class="acc-fld"><label>${esc(T("Unique Username (no spaces)", "اسم مستخدم فريد (بدون مسافات)"))}</label><input class="acc-inp" id="sUser" maxlength="16" placeholder="e.g. GojoFan99" required></div>
              <div class="acc-fld"><label>${esc(T("Password (4+ characters)", "كلمة المرور (4 أحرف أو أكثر)"))}</label><input class="acc-inp" id="sPass" type="password" maxlength="72" required></div>
              <div class="acc-fld">
                <label>${esc(T("Security Question (for password reset)", "سؤال الأمان (لاستعادة كلمة المرور)"))}</label>
                <select class="acc-sel" id="sQ">${questions.map(q => `<option value="${esc(q)}">${esc(q)}</option>`).join("")}</select>
              </div>
              <div class="acc-fld"><label>${esc(T("Your Answer", "إجابتك السرية"))}</label><input class="acc-inp" id="sA" maxlength="80" placeholder="${esc(T("Remember this to reset your password!", "تذكّرها لاستعادة حسابك!"))}" required></div>
              <div class="acc-err">${esc(errMsg)}</div>
              <button type="submit" class="acc-pri" ${busy?"disabled":""}>${esc(T("Create Account → Pick Anime", "إنشاء الحساب ← اختر الأنميات"))}</button>
            </form>
          `}`;
      } else if(view === "reset"){
        bodyHtml = `
          <div class="acc-head">
            <h3>🔑 ${esc(T("Reset Password", "استعادة كلمة المرور"))}</h3>
            <button type="button" class="acc-x" id="accX">×</button>
          </div>
          ${!resetQ ? `
            <p class="acc-sub">${esc(T("Enter your username to see your security question.", "أدخل اسم المستخدم لإظهار سؤال الأمان الخاص بك."))}</p>
            <form id="rStep1" style="display:grid;gap:10px">
              <div class="acc-fld"><label>${esc(T("Username", "اسم المستخدم"))}</label><input class="acc-inp" id="rUser" maxlength="16" value="${esc(resetUser)}" required></div>
              <div class="acc-err">${esc(errMsg)}</div>
              <button type="submit" class="acc-pri" ${busy?"disabled":""}>${esc(T("Find My Question →", "عرض سؤال الأمان ←"))}</button>
              <button type="button" class="acc-ghost" data-v="login">${esc(T("Back to Sign In", "العودة لتسجيل الدخول"))}</button>
            </form>
          ` : `
            <div style="padding:10px 12px;border-radius:12px;background:rgba(31,230,168,.12);border:1px solid rgba(31,230,168,.38);font:800 13.5px var(--body)">
              ${esc(resetUser)}: “${esc(resetQ)}”
            </div>
            <form id="rStep2" style="display:grid;gap:10px">
              <div class="acc-fld"><label>${esc(T("Security Answer", "إجابة سؤال الأمان"))}</label><input class="acc-inp" id="rAns" maxlength="80" required></div>
              <div class="acc-fld"><label>${esc(T("New Password (4+ chars)", "كلمة المرور الجديدة (4+ أحرف)"))}</label><input class="acc-inp" id="rNew" type="password" maxlength="72" required></div>
              <div class="acc-err">${esc(errMsg)}</div>
              <button type="submit" class="acc-pri" ${busy?"disabled":""}>${esc(T("Reset Password & Sign In", "تغيير كلمة المرور والدخول"))}</button>
              <button type="button" class="acc-ghost" id="rBack">${esc(T("Try another username", "تجربة اسم مستخدم آخر"))}</button>
            </form>
          `}`;
      } else {
        // "onboard" (post-signup skippable anime picker) OR "profile"
        const isOnboard = view === "onboard";
        const qn = norm(query);
        const list = catalog || [];
        const wSet = new Set(draftWatched.map(norm));
        bodyHtml = `
          <div class="acc-head">
            <h3>${isOnboard ? "✨ " + esc(T("What anime have you watched?", "ما الأنميات التي شاهدتها؟")) : "👤 @" + esc(user ? user.username : "")}</h3>
            <button type="button" class="acc-x" id="accX">×</button>
          </div>
          <p class="acc-sub">${esc(isOnboard
            ? T("Pick the shows you know so games give you characters you recognize—or skip and add them anytime!", "اختر الأنميات التي تعرفها لتظهر لك شخصيات مألوفة — أو تخطّها وعدّلها بأي وقت!")
            : T("Tap anime to add or remove them from your watched list. Updates live across all games!", "اضغط على أي أنمي لإضافته أو إزالته من قائمتك. يتحدّث فوراً في جميع الألعاب!"))}</p>

          ${!isOnboard ? `
            <div class="acc-tog">
              <div><b style="font-size:13.5px">${esc(T("Personalize games to my watched anime", "تخصيص الألعاب حسب الأنميات التي شاهدتها"))}</b></div>
              <button type="button" class="acc-sw ${draftUse ? "on" : ""}" id="togUse" aria-pressed="${draftUse}"></button>
            </div>` : ""}

          <form id="wAddF" style="display:flex;gap:7px">
            <input class="acc-inp" id="wSearch" value="${esc(query)}" placeholder="${esc(T("Search or type any anime…", "ابحث أو اكتب اسم أي أنمي…"))}">
            <button type="submit" class="acc-ghost" style="white-space:nowrap">+ ${esc(T("Add", "إضافة"))}</button>
          </form>

          <div id="wSelLbl" style="font:600 12.5px var(--body);color:var(--shrine)" ${draftWatched.length ? "" : "hidden"}>${esc(T(`Selected (${draftWatched.length}):`, `المختارة (${draftWatched.length}):`))}</div>
          <div class="acc-wsel" id="wSel">${selHTML()}</div>

          <div class="acc-grid">
            ${catalog === null ? `<span class="acc-sub">${esc(T("Loading anime list…", "جارٍ تحميل القائمة…"))}</span>`
            : list.map(nm => `<button type="button" class="acc-chip ${wSet.has(norm(nm)) ? "on" : ""}" data-w-pick="${esc(nm)}">${esc(nm)}</button>`).join("")}
          </div>

          ${errMsg ? `<div class="acc-err">${esc(errMsg)}</div>` : ""}
          ${okMsg ? `<div class="acc-ok">${esc(okMsg)}</div>` : ""}

          <div class="acc-row">
            ${isOnboard
              ? `<button type="button" class="acc-ghost" id="skipOnboard">${esc(T("Skip for now", "تخطي الآن"))}</button>
                 <button type="button" class="acc-pri" id="saveWatched" style="flex:1" ${busy?"disabled":""}>${esc(T("Save & Finish ✓", "حفظ وإنهاء ✓"))}</button>`
              : `<button type="button" class="acc-ghost" id="signOutBtn" style="color:#FFA6B7;border-color:rgba(255,77,109,.4)">${esc(T("Sign Out", "تسجيل الخروج"))}</button>
                 <button type="button" class="acc-pri" id="saveWatched" style="flex:1" ${busy?"disabled":""}>${esc(T("Save Changes ✓", "حفظ التغييرات ✓"))}</button>`}
          </div>`;
      }

      sc.innerHTML = `<div class="acc-sheet ${entered ? "" : "enter"}" role="dialog" aria-modal="true" dir="${dir}">${bodyHtml}</div>`;
      entered = true;
      Object.entries(keep).forEach(([id, v]) => { const i = sc.querySelector("#" + id); if(i && (i.tagName === "SELECT" || !i.value)) i.value = v; });
      const g2 = sc.querySelector(".acc-grid"); if(g2) g2.scrollTop = gridTop;
      sc.onclick = e => { if(e.target === sc) close(); };
      const x = sc.querySelector("#accX"); if(x) x.onclick = close;
      sc.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { errMsg = ""; okMsg = ""; view = b.dataset.v; paint(); });

      const gr = sc.querySelector("#goReset");
      if(gr) gr.onclick = () => { errMsg = ""; resetQ = ""; view = "reset"; paint(); };
      const rb = sc.querySelector("#rBack");
      if(rb) rb.onclick = () => { errMsg = ""; resetQ = ""; paint(); };

      const lf = sc.querySelector("#loginF");
      if(lf) lf.onsubmit = async e => {
        e.preventDefault(); busy = true; errMsg = ""; paint();
        try{
          const res = await apiAuth("/api/auth/login", {username: lf.querySelector("#lUser").value.trim(), password: lf.querySelector("#lPass").value});
          saveSession(res.token, res.user);
          if(window.Juice) Juice.sfx.pop();
          close();
        }catch(err){ errMsg = err.message; busy = false; paint(); }
      };

      const sf = sc.querySelector("#signupF");
      if(sf) sf.onsubmit = async e => {
        e.preventDefault(); busy = true; errMsg = ""; paint();
        try{
          const res = await apiAuth("/api/auth/signup", {
            username: sf.querySelector("#sUser").value.trim(),
            password: sf.querySelector("#sPass").value,
            secQuestion: sf.querySelector("#sQ").value,
            secAnswer: sf.querySelector("#sA").value,
            watchedAnime: [],
          });
          saveSession(res.token, res.user);
          draftWatched = []; draftUse = true; busy = false;
          view = "onboard";
          loadCatalog().then(() => { if(sc.isConnected) paint(); });
          paint();
        }catch(err){ errMsg = err.message; busy = false; paint(); }
      };

      const r1 = sc.querySelector("#rStep1");
      if(r1) r1.onsubmit = async e => {
        e.preventDefault(); busy = true; errMsg = "";
        resetUser = r1.querySelector("#rUser").value.trim(); paint();
        try{
          const res = await apiAuth("/api/auth/reset/question", {username: resetUser});
          resetUser = res.username; resetQ = res.secQuestion; busy = false; paint();
        }catch(err){ errMsg = err.message; busy = false; paint(); }
      };

      const r2 = sc.querySelector("#rStep2");
      if(r2) r2.onsubmit = async e => {
        e.preventDefault(); busy = true; errMsg = ""; paint();
        try{
          const res = await apiAuth("/api/auth/reset/confirm", {
            username: resetUser,
            secAnswer: r2.querySelector("#rAns").value,
            newPassword: r2.querySelector("#rNew").value,
          });
          saveSession(res.token, res.user);
          if(window.Juice) Juice.sfx.pop();
          close();
        }catch(err){ errMsg = err.message; busy = false; paint(); }
      };

      const tu = sc.querySelector("#togUse");
      if(tu) tu.onclick = () => { draftUse = !draftUse; tu.classList.toggle("on", draftUse); tu.setAttribute("aria-pressed", draftUse); };
      const ws = sc.querySelector("#wSearch");
      if(ws){ ws.oninput = e => { query = e.target.value; filterWatched(); }; filterWatched(); }
      const wa = sc.querySelector("#wAddF");
      if(wa) wa.onsubmit = e => {
        e.preventDefault();
        if(query.trim()){ const v = query.trim(); query = ""; ws.value = ""; filterWatched(); toggleAnime(v); }
      };
      const sk = sc.querySelector("#skipOnboard");
      if(sk) sk.onclick = close;
      const sv = sc.querySelector("#saveWatched");
      if(sv) sv.onclick = async () => {
        busy = true; errMsg = ""; okMsg = ""; paint();
        try{
          const res = await apiAuth("/api/auth/profile", {watchedAnime: draftWatched, useWatched: draftUse});
          saveSession(token, res.user);
          if(window.Juice) Juice.sfx.pop();
          if(view === "onboard"){ close(); return; }
          busy = false; okMsg = T("Saved! Your games now use your watched anime.", "تم الحفظ! ستعتمد الألعاب على أنمياتك المشاهدة.");
          paint();
        }catch(err){ errMsg = err.message; busy = false; paint(); }
      };
      const so = sc.querySelector("#signOutBtn");
      if(so) so.onclick = async () => {
        try{ await apiAuth("/api/auth/logout", {}); }catch(e){}
        saveSession("", null);
        close();
      };
    };

    paint();
    if(view === "profile" || view === "onboard") loadCatalog().then(() => { if(sc.isConnected) paint(); });
  }

  async function boot(){
    mountButton();
    if(window.I18n && I18n.onChange) I18n.onChange(paintButton);
    try{
      const j = await apiAuth("/api/auth/me");
      if(j.questions && j.questions.length) questions = j.questions;
      if(j.user) saveSession(token, j.user);
      else if(token) saveSession("", null);
    }catch(e){}
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.Account = {
    open: openModal,
    user: () => user,
    token: () => token,
    isSignedIn: () => !!user,
  };
})();
