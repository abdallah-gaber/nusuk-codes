/* global HTMLScriptElement, URL, window */
// Inlined before the module entry so startup failures can recover even if
// none of the application JavaScript is available.
(() => {
  const url = new URL(window.location.href);
  const parameter = "__nusuk_recover";
  let attempted = url.searchParams.has(parameter);

  function recover() {
    if (attempted) return;
    attempted = true;
    const fresh = new URL(window.location.href);
    fresh.searchParams.set(parameter, Date.now().toString());
    window.location.replace(fresh);
  }

  window.addEventListener("error", (event) => {
    const script = event.target;
    if (script instanceof HTMLScriptElement && script.type === "module" &&
        script.src.startsWith(window.location.origin + "/assets/")) recover();
  }, true);
  window.addEventListener("vite:preloadError", recover);
  window.addEventListener("nusuk:ready", () => {
    const current = new URL(window.location.href);
    if (!current.searchParams.has(parameter)) return;
    current.searchParams.delete(parameter);
    window.history.replaceState(window.history.state, "", current);
  }, { once: true });
})();
