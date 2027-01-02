/** Owner 2 Jan 2027: wherever we give our email address, give the WhatsApp number too. */
import { describe, it, expect } from 'vitest';
import { withContactLine, contactLine, mailBodies } from '@gacp/db';

describe('contact line on customer emails', () => {
  it('adds email and WhatsApp to customer emails, in the footer', () => {
    const t = withContactLine('rfq_quote', 'Hello\n\nYour quotation.\n\nBuySense');
    expect(t).toMatch(/--\nQuestions\? Email info@buysense\.online or WhatsApp \+91 91515 54418: https:\/\/wa\.me\/919151554418$/);
    expect(mailBodies({ text: t, subject: 's' }).html).toContain('wa.me/919151554418');
    const withFoot = withContactLine('request_confirm', 'Hi\n\n--\nStop emails: x');
    expect(withFoot.split('\n').filter((l) => l.trim() === '--')).toHaveLength(1);
    expect(withFoot.endsWith(contactLine())).toBe(true);
  });
  it('leaves internal emails and emails that already give WhatsApp alone', () => {
    for (const k of ['owner_report', 'owner_alert', 'selftest', 'owner_message']) expect(withContactLine(k, 'x')).toBe('x');
    expect(withContactLine('supplier_outreach', 'Prefer WhatsApp? https://wa.me/919151554418')).toBe('Prefer WhatsApp? https://wa.me/919151554418');
  });
});
