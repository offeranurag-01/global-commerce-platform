/**
 * Calls `fire` once, when a person really uses the page: they scroll, tap, type or keep it open and visible for 5 seconds.
 * Link scanners and visits that leave at once never get here. Returns the clean-up.
 */
export function onRealPerson(fire: () => void): () => void {
  let done = false;
  const go = () => { if (done) return; done = true; cleanup(); fire(); };
  const events = ['scroll', 'pointerdown', 'keydown', 'touchstart'] as const;
  events.forEach((e) => window.addEventListener(e, go, { passive: true, once: true }));
  const timer = window.setTimeout(() => { if (document.visibilityState === 'visible') go(); }, 5000);
  function cleanup() { events.forEach((e) => window.removeEventListener(e, go)); window.clearTimeout(timer); }
  return cleanup;
}
