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
    await expect(formFetch('/api/x')).rejects.toThrow(UPDATING_MESSAGE);
    vi.unstubAllGlobals();
  });
});
