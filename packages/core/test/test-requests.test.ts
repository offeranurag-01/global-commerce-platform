import { describe, expect, it } from 'vitest';
import { isTestRequest, notTestRequestSql } from '../src/index.js';

describe('internal TEST requests (25 Dec 2026)', () => {
  it('needs both the TEST mark and our own domain', () => {
    expect(isTestRequest({ request_text: 'TEST - internal form check, ignore', email: 'info@buysense.online' })).toBe(true);
    expect(isTestRequest({ request_text: ' test- form', email: 'Info@BuySense.online ' })).toBe(true);
    expect(isTestRequest({ request_text: 'TEST - form', email: 'buyer@example.com' })).toBe(false);
    expect(isTestRequest({ request_text: 'Testing equipment, 2 units', email: 'info@buysense.online' })).toBe(false);
    expect(isTestRequest({ request_text: 'TEST - x', email: 'a@notbuysense.online' })).toBe(false);
  });
  it('builds the same rule in SQL', () => {
    expect(notTestRequestSql('r.')).toContain("btrim(r.request_text) ~* '^TEST\\s*-'");
    expect(notTestRequestSql()).toContain("LIKE '%@buysense.online'");
  });
});
