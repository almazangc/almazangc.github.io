/*
 * Passcode gate for the guide pages.
 *
 * This asks for the passcode once per browser session, then remembers it in
 * sessionStorage. Load it from the <head> of every page that should be covered:
 *
 *   <script src="shared/gate.js"></script>        (landing page)
 *   <script src="../shared/gate.js"></script>     (a page one folder down)
 *
 * Please read this: the pages here are plain files served to the browser, so
 * the gate hides them from a visitor, not from anyone willing to open the
 * developer tools or fetch the file directly. It keeps the link from being
 * casually passed around; it is not a lock on the contents. Real protection
 * needs a private repository or a server that checks the passcode before it
 * sends the page.
 *
 * To change the passcode, run this in any browser console and paste the two
 * lines it prints over DIGEST below:
 *
 *   (p=>{const n=p.trim().toLowerCase().replace(/\s+/g," ");
 *     let a=0x811c9dc5;for(let i=0;i<n.length;i++){a^=n.charCodeAt(i);a=Math.imul(a,0x01000193)>>>0;}
 *     let b=0x84222325;for(let i=n.length-1;i>=0;i--){b^=n.charCodeAt(i);b=Math.imul(b,0x01000193)>>>0;}
 *     console.log(a.toString(16).padStart(8,"0")+b.toString(16).padStart(8,"0"));})("your new passcode")
 */
(function () {
  "use strict";

  var DIGEST = "9e14698627366436";   // the passcode, scrambled so it is not sitting here in plain sight
  var KEY = "site.unlocked";
  var THEME_KEY = "reports.theme";

  // A page shown inside this site's own frame is already past the gate:
  // the page holding the frame asked for the passcode.
  try {
    if (window.top !== window.self && window.top.location.origin === window.location.origin) return;
  } catch (e) { /* framed by another site: ask here too */ }

  function digest(text) {
    var n = String(text).trim().toLowerCase().replace(/\s+/g, " ");
    var a = 0x811c9dc5, b = 0x84222325, i;
    for (i = 0; i < n.length; i++) { a ^= n.charCodeAt(i); a = Math.imul(a, 0x01000193) >>> 0; }
    for (i = n.length - 1; i >= 0; i--) { b ^= n.charCodeAt(i); b = Math.imul(b, 0x01000193) >>> 0; }
    return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
  }

  function remembered() {
    try { return sessionStorage.getItem(KEY) === DIGEST; } catch (e) { return false; }
  }

  if (remembered()) return;

  // Hold the page back until the passcode is in, without hiding the gate itself.
  var hide = document.createElement("style");
  hide.id = "gate-style";
  hide.textContent = [
    "body > * { visibility: hidden !important; }",
    "#site-gate, #site-gate * { visibility: visible !important; }",
    "#site-gate {",
    "  position: fixed; inset: 0; z-index: 2147483647;",
    "  display: flex; align-items: center; justify-content: center; padding: 24px;",
    "  background: #f2f4f7; color: #1d2433;",
    '  font-family: Inter, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif;',
    "}",
    'html[data-theme="dark"] #site-gate { background: #0c1118; color: #f3f6fb; }',
    "#site-gate .card {",
    "  width: 100%; max-width: 348px; padding: 30px 28px 26px;",
    "  background: #fff; border: 1px solid #e3e8ee; border-radius: 14px;",
    "  box-shadow: 0 1px 2px rgba(16,24,40,.04), 0 12px 32px rgba(16,24,40,.10);",
    "  text-align: center;",
    "}",
    'html[data-theme="dark"] #site-gate .card { background: #151c25; border-color: #2b3643; box-shadow: 0 12px 32px rgba(0,0,0,.45); }',
    "#site-gate .mark {",
    "  width: 46px; height: 46px; margin: 0 auto 14px; border-radius: 12px;",
    "  display: grid; place-items: center; color: #fff;",
    "  background: linear-gradient(135deg, #0b2d57, #123c73 55%, #1976d2);",
    "}",
    "#site-gate h1 { margin: 0 0 4px; font-size: 17px; font-weight: 700; letter-spacing: -.01em; }",
    "#site-gate p { margin: 0 0 18px; font-size: 13.5px; color: #667085; }",
    'html[data-theme="dark"] #site-gate p { color: #a8b2c0; }',
    "#site-gate input {",
    "  width: 100%; padding: 11px 13px; font: inherit; font-size: 14.5px; text-align: center;",
    "  color: inherit; background: #f7f9fc; border: 1px solid #e3e8ee; border-radius: 10px;",
    "}",
    'html[data-theme="dark"] #site-gate input { background: #0f151d; border-color: #2b3643; }',
    "#site-gate input:focus { outline: 2px solid #1976d2; outline-offset: 1px; border-color: #1976d2; }",
    "#site-gate button {",
    "  width: 100%; margin-top: 10px; padding: 11px 13px; font: inherit; font-size: 14px; font-weight: 700;",
    "  color: #fff; background: #1976d2; border: 0; border-radius: 10px; cursor: pointer;",
    "}",
    "#site-gate button:hover { background: #1565c0; }",
    "#site-gate button:focus-visible { outline: 2px solid #1976d2; outline-offset: 2px; }",
    "#site-gate .error {",
    "  min-height: 18px; margin: 10px 0 0; font-size: 12.5px; font-weight: 600; color: #d93025;",
    "  opacity: 0; transition: opacity .15s;",
    "}",
    "#site-gate .error.on { opacity: 1; }",
    "@media (prefers-reduced-motion: reduce) { #site-gate .error { transition: none; } }"
  ].join("\n");
  (document.head || document.documentElement).appendChild(hide);

  // Match the light / dark choice the rest of the site saves.
  try {
    var t = localStorage.getItem(THEME_KEY);
    if (!document.documentElement.dataset.theme) {
      document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
    }
  } catch (e) { /* no stored theme: light */ }

  function build() {
    var gate = document.createElement("div");
    gate.id = "site-gate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.setAttribute("aria-label", "Passcode");
    gate.innerHTML =
      '<form class="card" autocomplete="off">' +
        '<span class="mark" aria-hidden="true">' +
          '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>' +
        "</span>" +
        "<h1>Office guides</h1>" +
        "<p>Enter the passcode to open the guides.</p>" +
        '<input id="gate-input" type="password" placeholder="Passcode" aria-label="Passcode" autocomplete="off" spellcheck="false" />' +
        "<button type=\"submit\">View</button>" +
        '<p class="error" id="gate-error" role="alert">That passcode did not match.</p>' +
      "</form>";
    document.body.appendChild(gate);

    var input = gate.querySelector("#gate-input");
    var error = gate.querySelector("#gate-error");
    input.focus();

    gate.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (digest(input.value) !== DIGEST) {
        error.classList.add("on");
        input.select();
        return;
      }
      try { sessionStorage.setItem(KEY, DIGEST); } catch (err) { /* private window: this visit only */ }
      gate.remove();
      hide.remove();
    });

    input.addEventListener("input", function () { error.classList.remove("on"); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build, { once: true });
  } else {
    build();
  }
})();
