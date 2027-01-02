import { describe, it, expect } from 'vitest';
import { senderLines, SENDER_NAME, SENDER_PHONE } from '../src/handlers/outreach.js';
import { smtpConfig, senderFrom } from '@gacp/db';

// Owner 31 Dec 2026: "sender name - Team Buysense not Anurag" for all emails and messages from now on.
describe('Team BuySense as sender', () => {
  it('signs automatic emails as Team BuySense, keeping the saved team line and the public phone', () => {
    expect(SENDER_NAME).toBe('Team BuySense');
    expect(SENDER_PHONE).toBe('+91 91515 54418');
    expect(senderLines('BuySense sourcing team')).toBe(`Team BuySense\nPhone: +91 91515 54418`);
    expect(senderLines('BuySense team')).toBe(`Team BuySense\nPhone: +91 91515 54418`);
    expect(senderLines('Procurement desk, Lucknow')).toBe(`Team BuySense\nProcurement desk, Lucknow\nPhone: +91 91515 54418`);
  });
  it('drops a saved team line that still names the owner, and never repeats the name', () => {
    expect(senderLines('Anurag Srivastava')).toBe(`Team BuySense\nPhone: +91 91515 54418`);
    expect(senderLines('Anurag Srivastava, BuySense')).toBe(`Team BuySense\nPhone: +91 91515 54418`);
    expect(senderLines('team buysense')).toBe(`Team BuySense\nPhone: +91 91515 54418`);
    expect(senderLines('')).toBe(`Team BuySense\nPhone: +91 91515 54418`);
  });
  it('adds no job title', () => {
    expect(senderLines('BuySense team')).not.toMatch(/founder|ceo|director|manager|head of/i);
  });
  it('shows "Team BuySense" as the From name whatever MAIL_FROM says, keeping its address', () => {
    expect(senderFrom({ SMTP_USER: 'info@example.test' })).toBe('Team BuySense <info@example.test>');
    expect(senderFrom({ SMTP_USER: 'info@example.test', MAIL_FROM: 'Anurag Srivastava <info@example.test>' })).toBe('Team BuySense <info@example.test>');
    expect(senderFrom({ SMTP_USER: 'info@example.test', MAIL_FROM: 'hello@example.test' })).toBe('Team BuySense <hello@example.test>');
    expect(smtpConfig({ SMTP_USER: 'info@example.test', SMTP_PASSWORD: 'x', MAIL_FROM: 'Anurag <info@example.test>' })?.from).toBe('Team BuySense <info@example.test>');
  });
});
