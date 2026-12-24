import type { AgentContext } from '../context.js';

/**
 * 24 Dec 2026: the owner's open call asks creators to apply for the 1 January videos by email to info@buysense.online with the
 * subject "1 January Reel", until 28 Dec 6 PM IST. A18 lists each application here (sender, subject, date only, never the text)
 * so A60's morning email shows them, and they are never counted as buyer or supplier replies.
 */
export const isCreatorApplication = (subject: string) => /\b1(st)?\s*jan(uary)?\s*reel\b/i.test(subject);

export async function recordCreatorApplication(db: AgentContext['db'], from: string, subject: string, at: Date | string): Promise<void> {
  const row = { from: from.trim().toLowerCase(), subject: subject.slice(0, 200), at: new Date(at).toISOString() };
  await db.query(`INSERT INTO system_settings (key, value, updated_at) VALUES ('creator_applications', jsonb_build_object('items', jsonb_build_array($1::jsonb)), now())
    ON CONFLICT (key) DO UPDATE SET updated_at = now(), value = jsonb_build_object('items',
      CASE WHEN system_settings.value->'items' @> jsonb_build_array(jsonb_build_object('from', $2::text)) THEN system_settings.value->'items'
           ELSE coalesce(system_settings.value->'items', '[]'::jsonb) || jsonb_build_array($1::jsonb) END)`, [JSON.stringify(row), row.from]);
}

export async function creatorApplicationLines(db: AgentContext['db'], now: Date): Promise<string[]> {
  const items = ((await db.query(`SELECT value->'items' v FROM system_settings WHERE key='creator_applications'`)).rows[0]?.v ?? []) as { from: string; subject: string; at: string }[];
  if (!items.length) return [];
  const day = now.getTime() - 86_400_000;
  const fresh = items.filter((i) => Date.parse(i.at) > day);
  return [`CREATOR APPLICATIONS ("1 January Reel", open until 28 Dec 6 PM IST): ${items.length} in all, ${fresh.length} in the last 24 h. Read them in the info@ mailbox.`,
    ...fresh.map((i) => `  ${i.from} (${i.at.slice(0, 16).replace('T', ' ')} UTC): ${i.subject}`)];
}
