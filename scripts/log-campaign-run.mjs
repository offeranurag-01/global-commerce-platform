#!/usr/bin/env node
/**
 * Record work on one of the owner's 75 campaigns that the site can't see itself (a LinkedIn post, a directory entry), 24 Dec 2026.
 * Workflow logs of a public repository are public: give a public link or a plain register reference, never a name, email or result.
 * Usage: node scripts/log-campaign-run.mjs --id 1 --channel linkedin --at 2026-12-24T19:30:00+05:30 --evidence https://... [--dry-run]
 */
import { createRequire } from 'node:module';

const CHANNELS = ['linkedin', 'email', 'facebook', 'instagram', 'directory', 'website', 'research'];
/** Returns { error } or { run }. */
export function campaignRun(a, now = new Date()) {
  const id = Number(a.id);
  if (!Number.isInteger(id) || id < 1 || id > 75) return { error: 'id must be a campaign number from 1 to 75' };
  const channel = String(a.channel ?? '').trim().toLowerCase();
  if (!CHANNELS.includes(channel)) return { error: `channel must be one of ${CHANNELS.join(', ')}` };
  const raw = String(a.at ?? ''), at = new Date(raw);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(raw) || Number.isNaN(at.getTime())) return { error: 'at must be a full time with zone, like 2026-12-24T19:30:00+05:30' };
  if (at > now) return { error: 'at is in the future: record work only after it happened' };
  const evidence = String(a.evidence ?? '').trim();
  if (evidence.length < 5 || evidence.length > 500 || /[\r\n]/.test(evidence)) return { error: 'evidence must be 5-500 characters on one line' };
  if (/[^\s@/]+@[^\s@/]+\.[a-z]{2,}/i.test(evidence)) return { error: 'evidence must not contain an email address (these logs are public)' };
  return { run: { id, channel, at: at.toISOString(), evidence } };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  return o;
}

async function main() {
  const a = args(process.argv.slice(2));
  const { error, run } = campaignRun(a);
  if (error) throw new Error(error);
  if (a['dry-run']) { console.log(JSON.stringify({ dryRun: true, run })); return; }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const pg = createRequire(process.env.DEPS_DIR ? `${process.env.DEPS_DIR.replace(/\/$/, '')}/` : import.meta.url)('pg');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const r = await db.query(`INSERT INTO marketing_campaign_runs (campaign_id, ran_at, channel, evidence, created_by) VALUES ($1,$2,$3,$4,'workflow') ON CONFLICT DO NOTHING RETURNING id`,
      [run.id, run.at, run.channel, run.evidence]);
    console.log(JSON.stringify({ recorded: r.rowCount === 1, campaign: run.id }));
  } finally { await db.end(); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
