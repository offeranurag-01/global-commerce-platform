/**
 * Readable form errors (23 Dec 2026). While the site restarts after a deploy (a few minutes per update) the API is
 * unreachable or answers with a non-JSON "starting up" page. A visitor then saw "Something went wrong" and would
 * probably leave, so we say what is happening instead. Forms keep what was typed (inputs are not reset on error).
 */
export const UPDATING_MESSAGE = 'BuySense is updating right now. Please wait a minute and press the button again. What you typed is still here.';

/** fetch() that turns a dropped connection (site restarting, or offline) into the updating message. */
export async function formFetch(input: string, init?: RequestInit): Promise<Response> {
  try { return await fetch(input, init); } catch { throw new Error(UPDATING_MESSAGE); }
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
