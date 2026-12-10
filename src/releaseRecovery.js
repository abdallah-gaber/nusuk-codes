/* global AbortController, HTMLScriptElement, URL, window */
// Inlined before the module entry so startup failures can recover even if
// none of the application JavaScript is available.
(() => {
  const url = new URL(window.location.href);
  const parameter = "__nusuk_recover";
  const assetPrefix = window.location.origin + "/assets/";
  let attempted = url.searchParams.has(parameter);

  async function recover(failedAsset) {
    if (attempted) return;
    attempted = true;

    // A new document can still use a cached 404 at the same asset URL.
    // Reload only failed build assets into the HTTP cache before navigating.
    const assets = new Set(window.performance.getEntriesByType("resource")
      .filter(entry => entry.name.startsWith(assetPrefix) && entry.responseStatus >= 400)
      .map(entry => entry.name));
    if (failedAsset?.startsWith(assetPrefix)) assets.add(failedAsset);
    if (assets.size) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 1500);
      await Promise.allSettled([...assets].map(async asset => {
        const response = await window.fetch(asset, { cache: "reload", signal: controller.signal });
        if (response.ok) await response.arrayBuffer();
      }));
      window.clearTimeout(timeout);
    }

    const fresh = new URL(window.location.href);
    fresh.searchParams.set(parameter, Date.now().toString());
    window.location.replace(fresh);
  }

  window.addEventListener("error", (event) => {
    const script = event.target;
    if (script instanceof HTMLScriptElement && script.type === "module" &&
        script.src.startsWith(assetPrefix)) void recover(script.src);
  }, true);
  window.addEventListener("vite:preloadError", () => void recover());
  window.addEventListener("nusuk:ready", () => {
    const current = new URL(window.location.href);
    if (!current.searchParams.has(parameter)) return;
    current.searchParams.delete(parameter);
    window.history.replaceState(window.history.state, "", current);
  }, { once: true });
})();
