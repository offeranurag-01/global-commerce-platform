/**
 * 24 Dec 2026 (Neon free plan, 100 compute hours a month): the database sleeps only after 5 idle minutes. Timers started
 * at process start fire at arbitrary minutes (:03, :08, ...), so agent runs and page-count writes were spread across every
 * quarter hour and the database never got an idle gap. These helpers start a timer on the clock grid instead, so the work
 * of each quarter hour happens together and the database can sleep in between. Nothing runs less often.
 */

/** Milliseconds from `now` until the next multiple of `everyMs` on the clock, plus `offsetMs`. */
export function msUntilGrid(now, everyMs, offsetMs = 0) {
  const t = now instanceof Date ? now.getTime() : Number(now);
  const next = Math.floor((t - offsetMs) / everyMs) * everyMs + everyMs + offsetMs;
  return next - t;
}

/** Runs `fn` every `everyMs`, on the clock grid shifted by `offsetMs`. Returns `stop()`. Timers don't hold the process open. */
export function alignedEvery(everyMs, offsetMs, fn, { now = () => Date.now() } = {}) {
  let interval = null;
  const first = setTimeout(() => {
    void fn();
    interval = setInterval(() => { void fn(); }, everyMs);
    interval.unref?.();
  }, msUntilGrid(now(), everyMs, offsetMs));
  first.unref?.();
  return { stop: () => { clearTimeout(first); if (interval) clearInterval(interval); } };
}
