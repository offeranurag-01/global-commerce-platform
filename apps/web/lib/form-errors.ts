/**
 * Readable form errors (23 Dec 2026). While the site restarts after a deploy (a few minutes per update) the API is
 * unreachable or answers with a non-JSON "starting up" page. A visitor then saw "Something went wrong" and would
 * probably leave, so we say what is happening instead. Forms keep what was typed (inputs are not reset on error).
 *
 * 23 Dec (owner: "we will not be aware when a buyer or supplier will be signing up"): formFetch now waits for the site
 * and sends the form by itself, for up to 4 minutes, while a banner tells the visitor to keep the page open. Only answers
 * that mean the request never reached the app are retried (no connection, 502/503/504 from the host or our start-up
 * page), so a sign-up or request is never created twice.
 */
export const UPDATING_MESSAGE = 'BuySense is updating right now. Please wait a minute and press the button again. What you typed is still here.';
export const WAITING_MESSAGE = 'BuySense is updating for a minute. Please keep this page open: we will send what you entered automatically as soon as it is back.';
/** Fired on window after a form request succeeds (form-draft.tsx then forgets the saved copy). */
export const FORM_SENT_EVENT = 'bs-form-sent';

const RETRY_FOR_MS = 4 * 60_000;
const RETRY_EVERY_MS = [5_000, 10_000, 15_000, 20_000, 30_000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** True when the answer means the app never saw the request (host gateway or our own start-up page). */
export function notReachedApp(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

function banner(show: boolean) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('bs-updating-banner');
  if (!show) { el?.remove(); return; }
  if (el) return;
  el = document.createElement('div');
  el.id = 'bs-updating-banner';
  el.setAttribute('role', 'status');
  el.textContent = WAITING_MESSAGE;
  el.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;max-width:560px;padding:12px 16px;border-radius:12px;background:#1f2937;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25)';
  document.body.appendChild(el);
}

/** fetch() that waits out a restart (see above), then turns a still-missing site into the updating message. */
export async function formFetch(input: string, init?: RequestInit, opts: { retryForMs?: number; wait?: (ms: number) => Promise<void> } = {}): Promise<Response> {
  const until = Date.now() + (opts.retryForMs ?? RETRY_FOR_MS);
  const wait = opts.wait ?? sleep;
  let attempt = 0;
  try {
    for (;;) {
      let res: Response | null = null;
      try { res = await fetch(input, init); } catch { res = null; }
      if (res && !notReachedApp(res.status)) {
        if (res.ok && typeof window !== 'undefined') window.dispatchEvent(new Event(FORM_SENT_EVENT));
        return res;
      }
      if (Date.now() >= until) { if (res) return res; throw new Error(UPDATING_MESSAGE); }
      banner(true);
      await wait(RETRY_EVERY_MS[Math.min(attempt++, RETRY_EVERY_MS.length - 1)]!);
    }
  } finally { banner(false); }
}

/** Message for a failed response: the API's own message, else updating (gateway errors or no JSON), else generic. */
export function formErrorMessage(status: number, data: unknown): string {
  const m = (data as { message?: unknown } | null)?.message;
  if (typeof m === 'string' && !(status >= 500 && m === 'Internal server error')) return m;
  if (Array.isArray(m)) return m.join(' ');
  if (status === 429) return 'Too many tries. Please wait a minute.';
  if (status === 502 || status === 503 || status === 504 || (status >= 500 && data == null)) return UPDATING_MESSAGE;
  return 'Something went wrong. Please try again.';
}
