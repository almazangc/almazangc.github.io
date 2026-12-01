/*
 * Shared saving for the report pages.
 *
 * The reports keep their data in localStorage. This script mirrors chosen
 * localStorage keys to one Firestore document, so every visitor sees the same
 * data and saved edits reach everyone.
 *
 * Use (in <head>, before the page's own scripts):
 *   <script src="../shared/firebase-config.js"></script>
 *   <script src="../shared/sync.js" data-doc="rptams" data-prefixes="key.prefix.one|key.prefix.two"></script>
 *
 * Reading is open to all. Saving needs the edit passcode, which is the password
 * of the editor account in Firebase Authentication and is checked by Firebase.
 */
(function () {
  const me = document.currentScript;
  const CONFIG = window.FIREBASE_CONFIG;
  const EDITOR_EMAIL = window.EDITOR_EMAIL;
  if (!CONFIG || !me) return; // Not set up yet: pages keep browser-only saving.

  const DOC_ID = me.dataset.doc;
  const PREFIXES = (me.dataset.prefixes || "").split("|").filter(Boolean);
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const RELOAD_FLAG = "sharedSync.reloaded:" + DOC_ID;

  const raw = {
    get: Storage.prototype.getItem,
    set: Storage.prototype.setItem,
    del: Storage.prototype.removeItem,
    key: Storage.prototype.key,
  };
  const ls = window.localStorage;
  const isSynced = (k) => PREFIXES.some((p) => String(k).startsWith(p));

  function localValues() {
    const out = {};
    for (let i = 0; i < ls.length; i++) {
      const k = raw.key.call(ls, i);
      if (k !== null && isSynced(k)) out[k] = raw.get.call(ls, k);
    }
    return out;
  }
  const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
  function sortKeys(o) {
    return Object.keys(o).sort().reduce((r, k) => ((r[k] = o[k]), r), {});
  }
  // Make localStorage hold exactly `values` for the synced keys. Returns true if anything changed.
  function applyLocal(values) {
    const cur = localValues();
    let changed = false;
    for (const k of Object.keys(cur)) if (!(k in values)) { raw.del.call(ls, k); changed = true; }
    for (const [k, v] of Object.entries(values)) if (cur[k] !== v) { raw.set.call(ls, k, v); changed = true; }
    return changed;
  }

  // Keep the page hidden until the shared data is in place (at most 5 s).
  // Constructed stylesheets are not part of the page's HTML, so they never end
  // up in copies the page saves of itself (RPTAMS "Save to file").
  const sheet = (text) => { const s = new CSSStyleSheet(); s.replaceSync(text); return s; };
  const hide = sheet("html{visibility:hidden}");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, hide];
  const reveal = () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== hide); };
  const revealTimer = setTimeout(reveal, 5000);

  let ready = false;          // shared data applied; page writes after this are user edits
  let remote = {};            // last values known to be in Firestore
  let pushTimer = null;
  let api = null;             // Firebase functions once loaded

  // Watch the page's own saves.
  Storage.prototype.setItem = function (k, v) {
    raw.set.call(this, k, v);
    if (this === ls && isSynced(k)) schedulePush();
  };
  Storage.prototype.removeItem = function (k) {
    raw.del.call(this, k);
    if (this === ls && isSynced(k)) schedulePush();
  };
  function schedulePush() {
    if (!ready) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 400);
  }

  // ---------- UI: badge, passcode dialog, banner ----------
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet(`
  .ss-badge{position:fixed;left:12px;bottom:12px;z-index:2147483000;display:flex;align-items:center;gap:8px;
    padding:6px 10px;border-radius:999px;font:600 12px/1.2 "Segoe UI",system-ui,sans-serif;
    background:#1d2433;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.18);opacity:.92}
  .ss-badge button{font:inherit;color:#9cc7ff;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
  .ss-dot{width:8px;height:8px;border-radius:50%;background:#98a2b3}
  .ss-badge[data-mode=edit] .ss-dot{background:#46c96b}
  .ss-banner{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483001;display:flex;gap:12px;align-items:center;
    padding:10px 14px;border-radius:10px;background:#fff7e6;color:#7a4a00;border:1px solid #f0cf8a;
    font:600 13px/1.3 "Segoe UI",system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.12)}
  .ss-banner button,.ss-dlg button{font:inherit;cursor:pointer;border-radius:8px;padding:6px 12px;border:1px solid #c9d2dc;background:#fff;color:#1d2433}
  .ss-dlg button.ss-primary{background:#1976d2;border-color:#1976d2;color:#fff}
  .ss-dlg{border:0;border-radius:14px;padding:20px;width:min(360px,92vw);font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:#1d2433;
    box-shadow:0 20px 50px rgba(0,0,0,.25)}
  .ss-dlg::backdrop{background:rgba(16,24,40,.45)}
  .ss-dlg h2{margin:0 0 6px;font-size:17px}
  .ss-dlg p{margin:0 0 12px;color:#667085}
  .ss-dlg input{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid #c9d2dc;border-radius:8px;font:inherit;letter-spacing:.2em}
  .ss-err{color:#c62828;font-size:13px;min-height:18px;margin:6px 0 0}
  .ss-row{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}
  @media print{.ss-badge,.ss-banner{display:none!important}}`)];

  let badge;
  function renderBadge() {
    if (!document.body) return;
    if (!badge) { badge = document.createElement("div"); badge.className = "ss-badge"; document.body.appendChild(badge); }
    const editing = !!(api && api.auth.currentUser);
    badge.dataset.mode = editing ? "edit" : "view";
    badge.innerHTML = editing
      ? '<span class="ss-dot"></span>Shared editing on <button type="button">Lock</button>'
      : '<span class="ss-dot"></span>View only <button type="button">Unlock editing</button>';
    badge.querySelector("button").onclick = editing
      ? () => api.signOut(api.auth).then(renderBadge)
      : () => askPasscode("Enter the passcode to edit this report.").then(renderBadge);
  }

  function askPasscode(message) {
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "ss-dlg";
      d.innerHTML = `<form method="dialog">
        <h2>Edit passcode</h2><p></p>
        <input type="password" inputmode="numeric" autocomplete="off" aria-label="Passcode" required>
        <div class="ss-err" role="alert"></div>
        <div class="ss-row"><button type="button" value="cancel">Cancel</button><button class="ss-primary" value="ok">Unlock</button></div>
      </form>`;
      d.querySelector("p").textContent = message;
      const input = d.querySelector("input"), err = d.querySelector(".ss-err");
      const done = (ok) => { d.close(); d.remove(); resolve(ok); };
      d.querySelector('button[value=cancel]').onclick = () => done(false);
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(false); });
      d.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        err.textContent = "Checking…";
        try {
          await api.signIn(api.auth, EDITOR_EMAIL, input.value);
          done(true);
        } catch (ex) {
          err.textContent = /too-many-requests/.test(ex.code) ? "Too many tries. Wait a minute and try again." : "Wrong passcode.";
          input.select();
        }
      });
      document.body.appendChild(d);
      d.showModal();
      input.focus();
    });
  }

  let banner;
  function showBanner(text, buttonText, onClick) {
    if (banner) banner.remove();
    banner = document.createElement("div");
    banner.className = "ss-banner";
    banner.setAttribute("role", "status");
    banner.innerHTML = "<span></span><button type=button></button>";
    banner.querySelector("span").textContent = text;
    const b = banner.querySelector("button");
    b.textContent = buttonText;
    b.onclick = onClick;
    document.body.appendChild(banner);
  }

  // ---------- Saving ----------
  let pushing = false;
  async function push() {
    if (pushing) { schedulePush(); return; }
    const values = localValues();
    if (same(values, remote)) return;
    pushing = true;
    try {
      if (!api.auth.currentUser) {
        const ok = await askPasscode("Your change will be saved for everyone who opens this page.");
        renderBadge();
        if (!ok) {
          // Not allowed to save: go back to the shared data.
          applyLocal(remote);
          sessionStorage.setItem(RELOAD_FLAG, "discarded");
          location.reload();
          return;
        }
      }
      const json = JSON.stringify(localValues());
      const by = api.auth.currentUser.email;
      await api.setDoc(api.ref, { json, updatedAt: api.serverTimestamp(), by });
      await api.addDoc(api.history, { json, savedAt: api.serverTimestamp(), by });
      remote = JSON.parse(json);
    } catch (ex) {
      console.error("Shared save failed", ex);
      showBanner("Could not save for everyone. Your change is only in this browser.", "Retry", () => { banner.remove(); push(); });
    } finally {
      pushing = false;
    }
  }

  // ---------- Start ----------
  Promise.all([
    import(SDK + "firebase-app.js"),
    import(SDK + "firebase-firestore.js"),
    import(SDK + "firebase-auth.js"),
  ]).then(async ([app, fs, au]) => {
    const fb = app.initializeApp(CONFIG);
    const db = fs.getFirestore(fb);
    const auth = au.getAuth(fb);
    api = {
      auth,
      ref: fs.doc(db, "reports", DOC_ID),
      history: fs.collection(db, "reports", DOC_ID, "history"),
      setDoc: fs.setDoc, addDoc: fs.addDoc, serverTimestamp: fs.serverTimestamp,
      signIn: au.signInWithEmailAndPassword, signOut: au.signOut,
    };

    const snap = await fs.getDoc(api.ref);
    remote = snap.exists() ? JSON.parse(snap.data().json || "{}") : {};

    // Bring this browser in line with the shared data. The page already read
    // its storage, so reload once if anything changed.
    if (applyLocal(remote) && !sessionStorage.getItem(RELOAD_FLAG)) {
      sessionStorage.setItem(RELOAD_FLAG, "1");
      location.reload();
      return;
    }
    const flag = sessionStorage.getItem(RELOAD_FLAG);
    sessionStorage.removeItem(RELOAD_FLAG);

    ready = true;
    clearTimeout(revealTimer);
    reveal();
    au.onAuthStateChanged(auth, renderBadge);
    if (flag === "discarded") showBanner("Change not saved: editing needs the passcode.", "OK", () => banner.remove());

    // Someone else saved: offer to load it (a reload would drop edits in progress).
    fs.onSnapshot(api.ref, (s) => {
      if (s.metadata.hasPendingWrites) return;
      const next = s.exists() ? JSON.parse(s.data().json || "{}") : {};
      if (same(next, remote)) return;
      remote = next;
      if (same(next, localValues())) return;
      showBanner("This report was updated by another editor.", "Load latest", () => {
        applyLocal(remote);
        location.reload();
      });
    });
  }).catch((ex) => {
    console.error("Shared data could not be loaded", ex);
    ready = false;
    clearTimeout(revealTimer);
    reveal();
    const warn = () => showBanner("Shared data could not be loaded. Showing this browser's copy; edits won't reach others.", "OK", () => banner.remove());
    document.body ? warn() : addEventListener("DOMContentLoaded", warn);
  });
})();
