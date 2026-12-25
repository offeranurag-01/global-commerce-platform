/**
 * Copy guard (25 Dec 2026). The host builds extra copies of the app from other branches and starts them with the same
 * settings as the live site. A copy built from any branch but the production one must never touch the live data: it runs
 * no migrations, seed, agents or keep-awake, opens no database connection and only answers with a short notice.
 * The branch comes from build-info.json, written at build time by scripts/build-info.mjs.
 * Fails open: when the branch can't be read (file missing, empty or broken), the app starts as before and logs a warning,
 * so a problem with this guard can never take the live site down.
 */
import { readFileSync } from 'node:fs';

export function readBuildInfo(file) {
  let raw;
  try { raw = readFileSync(file, 'utf8'); } catch { return { branch: null, commit: null, problem: 'build-info.json not found' }; }
  if (!raw.trim()) return { branch: null, commit: null, problem: 'build-info.json is empty' };
  try {
    const j = JSON.parse(raw);
    const branch = typeof j?.branch === 'string' && j.branch.trim() ? j.branch.trim() : null;
    const commit = typeof j?.commit === 'string' && j.commit.trim() ? j.commit.trim() : null;
    return { branch, commit, problem: branch ? null : 'build-info.json has no branch' };
  } catch { return { branch: null, commit: null, problem: 'build-info.json is not valid JSON' }; }
}

/** 'copy' = built from another branch (stay inert); 'production' = the live branch; 'unknown' = start normally, with a warning. */
export function deployRole(info, env = process.env) {
  const prod = (env.PRODUCTION_BRANCH ?? 'main').trim() || 'main';
  if (!info.branch) return { role: 'unknown', warning: `[deploy-guard] WARNING: branch unknown (${info.problem}); starting normally. If this is not the live site, it is running on live settings.` };
  if (info.branch === prod) return { role: 'production', warning: null };
  return { role: 'copy', warning: `[deploy-guard] built from branch "${info.branch}", not "${prod}": no database, migrations or agents in this copy.` };
}
