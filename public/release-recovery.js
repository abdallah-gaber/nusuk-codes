/* global URL, window */
// Previous production documents and cached entrypoints can still request
// removed assets. Navigate once with a fresh cache key and keep browser state.
const url = new URL(window.location.href);
const recoveryParameter = "__nusuk_recover";
if (!url.searchParams.has(recoveryParameter)) {
  url.searchParams.set(recoveryParameter, Date.now().toString());
  window.location.replace(url);
}

// The previous entrypoint can import this as its lazy winners component.
// Let that import resolve while the current document is loading.
export default function RecoveringWinners() {
  return null;
}
