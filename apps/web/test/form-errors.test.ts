import { describe, it, expect, vi } from 'vitest';
import { formErrorMessage, formFetch, UPDATING_MESSAGE } from '../lib/form-errors';

describe('form errors during a site update (23 Dec)', () => {
  it('says the site is updating for gateway errors and non-JSON 5xx, keeps API messages', () => {
    expect(formErrorMessage(503, null)).toBe(UPDATING_MESSAGE);
    expect(formErrorMessage(502, { message: 'Bad gateway' })).toBe('Bad gateway');
    expect(formErrorMessage(504, null)).toBe(UPDATING_MESSAGE);
    expect(formErrorMessage(500, null)).toBe(UPDATING_MESSAGE);
    expect(formErrorMessage(500, { message: 'Internal server error' })).toBe('Something went wrong. Please try again.');
    expect(formErrorMessage(400, { message: 'Please choose your country.' })).toBe('Please choose your country.');
    expect(formErrorMessage(400, { message: ['a', 'b'] })).toBe('a b');
    expect(formErrorMessage(429, null)).toBe('Too many tries. Please wait a minute.');
  });
  it('turns a dropped connection into the updating message', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    await expect(formFetch('/api/x', undefined, { retryForMs: 0, wait: async () => undefined })).rejects.toThrow(UPDATING_MESSAGE);
    vi.unstubAllGlobals();
  });
});

describe('formFetch waits out a restart (23 Dec)', () => {
  it('retries 503 and dropped connections, then returns the real answer once', async () => {
    const { formFetch } = await import('../lib/form-errors');
    const answers: Array<() => Promise<Response>> = [
      async () => { throw new TypeError('Failed to fetch'); },
      async () => new Response('<h1>BuySense is starting up</h1>', { status: 503 }),
      async () => new Response('{"ok":true}', { status: 201 }),
    ];
    let calls = 0;
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => answers[calls++]!()) as typeof fetch;
    try {
      const res = await formFetch('/api/rfq', { method: 'POST' }, { wait: async () => undefined });
      expect(res.status).toBe(201);
      expect(calls).toBe(3);
    } finally { globalThis.fetch = orig; }
  });
  it('never retries an answer from the app itself (no duplicates)', async () => {
    const { formFetch } = await import('../lib/form-errors');
    let calls = 0;
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => { calls++; return new Response('{"message":"Internal server error"}', { status: 500 }); }) as typeof fetch;
    try { expect((await formFetch('/api/rfq', {}, { wait: async () => undefined })).status).toBe(500); expect(calls).toBe(1); }
    finally { globalThis.fetch = orig; }
  });
  it('gives up with the updating message after the time limit', async () => {
    const { formFetch, UPDATING_MESSAGE } = await import('../lib/form-errors');
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => { throw new TypeError('offline'); }) as typeof fetch;
    try { await expect(formFetch('/api/rfq', {}, { retryForMs: 0, wait: async () => undefined })).rejects.toThrow(UPDATING_MESSAGE); }
    finally { globalThis.fetch = orig; }
  });
});
