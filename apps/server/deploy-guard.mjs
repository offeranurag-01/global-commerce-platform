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
    const site = typeof j?.site === 'string' && j.site.trim() ? j.site.trim().toLowerCase() : null;
    return { branch, commit, site, problem: branch ? null : 'build-info.json has no branch' };
  } catch { return { branch: null, commit: null, problem: 'build-info.json is not valid JSON' }; }
}

/** 'copy' = built from another branch (stay inert); 'production' = the live branch; 'unknown' = start normally, with a warning. */
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
/** The site name in a host folder path like /home/u1/domains/<site>/..., or null. */
export function siteFromPath(p) { return (String(p ?? '').match(/\/domains\/([^/]+)\//) ?? [])[1]?.toLowerCase().replace(/^www\./, '') ?? null; }

export function deployRole(info, env = process.env, runDir = '') {
  const prod = (env.PRODUCTION_BRANCH ?? 'main').trim() || 'main';
  // 26 Dec: a build or run folder for another site name than SITE_URL is a copy, even when the branch can't be read.
  const live = hostOf(env.SITE_URL ?? '');
  const site = (info.site ?? siteFromPath(runDir))?.replace(/^www\./, '') ?? null;
  if (live && site && site !== live) return { role: 'copy', warning: `[deploy-guard] built for site folder "${site}", not "${live}": no database, migrations or agents in this copy.` };
  if (!info.branch) return { role: 'unknown', warning: `[deploy-guard] WARNING: branch unknown (${info.problem}); starting normally. If this is not the live site, it is running on live settings.` };
  if (info.branch === prod) return { role: 'production', warning: null };
  return { role: 'copy', warning: `[deploy-guard] built from branch "${info.branch}", not "${prod}": no database, migrations or agents in this copy.` };
}
