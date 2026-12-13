import { describe, it, expect } from 'vitest';
import { validateTrackedUrl, trackedLinkHosts, parseCommissionReport, normaliseCommissionStatus } from '../src/index';

describe('tracked link validation (A19)', () => {
  it('accepts network or merchant hosts only, over https, without credentials', () => {
    const hosts = trackedLinkHosts('https://www.awin1.com/cread.php?awinaffid={publisherId}&ued={encodedUrl}', ['acme.example']);
    expect(hosts).toEqual(['acme.example', 'www.awin1.com']);
    expect(validateTrackedUrl('https://www.awin1.com/cread.php?x=1', hosts).ok).toBe(true);
    expect(validateTrackedUrl('https://shop.acme.example/p', hosts).ok).toBe(true);
    expect(validateTrackedUrl('https://evilacme.example/p', hosts).ok).toBe(false);
    expect(validateTrackedUrl('http://www.awin1.com/', hosts).ok).toBe(false);
    expect(validateTrackedUrl('https://u:p@www.awin1.com/', hosts).ok).toBe(false);
    expect(trackedLinkHosts('{url}', ['acme.example'])).toEqual(['acme.example']);
  });
});

describe('commission reports (A47)', () => {
  it('normalises network statuses', () => {
    expect(normaliseCommissionStatus('Declined')).toBe('reversed');
    expect(normaliseCommissionStatus('LOCKED')).toBe('approved');
    expect(normaliseCommissionStatus('pending')).toBe('pending');
    expect(normaliseCommissionStatus('weird')).toBeNull();
  });
  it('parses an Awin-style export and reports bad lines', () => {
    const csv = 'id,commissionStatus,commissionAmount,saleAmount,transactionDate,clickRef,currency\n'
      + 'T1,approved,4.50,90.00,2026-12-01,abc,GBP\nT2,declined,"1,20",24,2026-12-02,,GBP\nT3,mystery,1,1,2026-12-02,,GBP\n,pending,1,1,2026-12-02,,GBP';
    const r = parseCommissionReport(csv, 'USD');
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ transactionId: 'T1', status: 'approved', amount: 4.5, saleAmount: 90, currency: 'GBP', subId: 'abc' });
    expect(r.rows[1]).toMatchObject({ status: 'reversed', amount: 1.2, subId: null });
    expect(r.errors).toHaveLength(2);
  });
  it('explains a report with no usable columns', () => {
    expect(parseCommissionReport('a,b\n1,2', 'USD').errors[0]).toMatch(/no column for transactionId/);
  });
});
