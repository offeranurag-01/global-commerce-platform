// D22l (24 Dec, daily run step 8 after PR 126): stricter free checks on crawled addresses, a trade-specific general pitch
// (food and FMCG buyers hear about the food lines we source), provable sender facts only, the "not monitored" auto-reply,
// and the owner's demand_focus list steering two in three buyer searches in the GCC, Kenya, Bangladesh and India.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { acceptableContactEmail, plausibleMailbox } from '../src/handlers/outreach.js';
import { isAutoReply } from '../src/handlers/owner-alerts.js';
import { composeBuyerOutreach, foodTrade, openFocus, COMPANY_CIN, DEMAND_FOCUS_COUNTRIES } from '../src/handlers/buyer-outreach.js';
import { EXPLORE } from '../src/handlers/demand-topics.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const env = { SITE_URL: 'https://buysense.online', APP_ENCRYPTION_KEY: 'k' };
const s = { signature: 'BuySense team', postalAddress: 'C-6 Lohia Path, Lucknow' } as never;

beforeAll(async () => { db = new pg.Pool({ connectionString: DB }); });
beforeEach(async () => { await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await migrate(db); await seed(db); });
afterAll(async () => { await db?.end(); });

describe('D22l stricter address checks (free, no paid verification)', () => {
  it('rejects placeholders, image names, hashes, role boxes and disposable domains; keeps real business boxes', () => {
    expect(acceptableContactEmail('sales@acme.co.ke', 'acme.co.ke')).toBe('sales@acme.co.ke');
    expect(acceptableContactEmail('info@acme.ae', 'www.acme.ae')).toBe('info@acme.ae');
    for (const bad of ['example@acme.com', 'yourname@acme.com', 'test@acme.com', 'webmaster@acme.com', 'postmaster@acme.com',
      'logo@2x.png', '3f9a1c2b4d5e6f708192a3b4c5d6e7f8@acme.com', 'user123456@acme.com']) expect(plausibleMailbox(bad)).toBe(false);
    expect(acceptableContactEmail('logo@2x.png', '2x.png')).toBeNull();
    expect(acceptableContactEmail('example@acme.com', 'acme.com')).toBeNull();
    expect(plausibleMailbox('info@mailinator.com')).toBe(false);
    expect(plausibleMailbox('purchase@foods.example.com')).toBe(false);
    expect(plausibleMailbox('export@excelrice.co.th')).toBe(true);
  });

  it('"this address is not monitored" counts as an automatic reply (Eastland Group NZ, 24 Dec)', () => {
    expect(isAutoReply('Re: Supplier enquiry', 'Thank you for your email. Please note this email address is not monitored.')).toBe(true);
    expect(isAutoReply('Re: Supplier enquiry', 'We can offer 1121 sella at USD 1,050/MT FOB Mundra, MOQ 1x20ft.')).toBe(false);
  });
});

describe('D22l general emails: own trade, food pitch, provable facts', () => {
  it('a food importer with no known need hears about our food lines, not "anything you buy"', () => {
    expect(foodTrade('food importers and distributors')).toBe(true);
    expect(foodTrade('construction and engineering')).toBe(false);
    const m = composeBuyerOutreach({ name: 'Gulf Foods', segment: 'food importers and distributors', country_code: 'AE' }, 0, s, env, 'info@gulffoods.ae', null, 'ab-items');
    expect(m.subject).toMatch(/Rice, spices, fresh vegetables and packaged food/);
    expect(m.text).toMatch(/rice \(basmati and non-basmati\), spices, fresh vegetables, packaged food and FMCG/);
    expect(m.text).not.toMatch(/anything your business buys/i);
    expect(m.text).toContain(`CIN ${COMPANY_CIN}`);
    expect(m.text).not.toMatch(/DPIIT|startup|early-stage/i); expect(m.text).toMatch(/Shashwatek Innovations Pvt Ltd/);
  });

  it('a non-food company with no need and no products hears about its own trade', () => {
    const m = composeBuyerOutreach({ name: 'Nairobi Builders', segment: 'construction', country_code: 'KE' }, 0, s, env, 'info@nb.co.ke', null, 'ab-items');
    expect(m.text).not.toMatch(/\brice\b/i);
    expect(m.text).not.toMatch(/anything your business buys/i);
    expect(m.text).toMatch(/Nairobi Builders/);
  });

  it('a stated need still leads, food or not', () => {
    const m = composeBuyerOutreach({ name: 'Gulf Foods', segment: 'food importers', needs: ['steel shelving'], country_code: 'AE' }, 0, s, env, 'info@gulffoods.ae', null, 'ab-items');
    expect(m.subject).toBe('Finding suppliers for steel shelving, free');
  });
});

describe('D22l demand_focus weighting in GCC, KE, BD and IN', () => {
  const setFocus = (topics: string[]) => db.query(`INSERT INTO system_settings (key, value) VALUES ('demand_focus', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ topics })]);

  it('half the searches in a focus country use the owner list; the other half keeps every sector and exploration', async () => {
    await setFocus(['Basmati rice', 'spices']);
    expect(DEMAND_FOCUS_COUNTRIES).toEqual(expect.arrayContaining(['AE', 'SA', 'KE', 'BD', 'IN']));
    const h0 = await openFocus({ db, now: new Date('2026-12-24T00:10:00Z') } as never, { countries: ['IN'] });
    expect(h0).toMatchObject({ country: 'IN', audience: 'buyer' });
    expect(['Basmati rice', 'spices']).toContain(h0!.segment);
    const h1 = await openFocus({ db, now: new Date('2026-12-24T01:10:00Z') } as never, { countries: ['IN'] });
    expect(['Basmati rice', 'spices']).toContain(h1!.segment);
    const h2 = await openFocus({ db, now: new Date('2026-12-24T02:10:00Z') } as never, { countries: ['IN'] });
    expect(h2!.segment).toBe(EXPLORE);
    // Over a day: exactly half of the buyer search hours use the list.
    let focus = 0, other = 0;
    for (let h = 0; h < 24; h++) {
      if (h % 4 === 3) continue; // partner hours
      const r = await openFocus({ db, now: new Date(Date.UTC(2026, 11, 24, h, 10)) } as never, { countries: ['IN'] });
      if (['Basmati rice', 'spices'].includes(r!.segment)) focus++; else other++;
    }
    expect(focus).toBeLessThanOrEqual(other); expect(other).toBeGreaterThanOrEqual(9); // of 18 buyer hours a day, at most half use the list
    expect(other).toBeGreaterThan(0);
  });

  it('other countries, or an empty list, keep the existing rotation', async () => {
    await setFocus(['Basmati rice']);
    const ng = await openFocus({ db, now: new Date('2026-12-24T00:10:00Z') } as never, { countries: ['NG'] });
    expect(ng!.segment).not.toBe('Basmati rice');
    await db.query(`DELETE FROM system_settings WHERE key='demand_focus'`);
    const ind = await openFocus({ db, now: new Date('2026-12-24T00:10:00Z') } as never, { countries: ['IN'] });
    expect(ind!.segment).not.toBe('Basmati rice');
  });
});
