// Writes apps/server/build-info.json with the branch and commit this build came from (read by apps/server/deploy-guard.mjs).
// Never fails the build: if nothing can be read, it writes what it has and the server starts as before, with a warning.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => { try { return execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
let branch = git('rev-parse', '--abbrev-ref', 'HEAD');
if (!branch || branch === 'HEAD') {
  // No git binary or a detached checkout: read .git/HEAD directly.
  try { const head = readFileSync(path.join(root, '.git', 'HEAD'), 'utf8').trim(); branch = head.startsWith('ref: refs/heads/') ? head.slice(16) : ''; } catch { branch = ''; }
}
// 26 Dec: CI checks out pull requests detached; GitHub then names the branch in GITHUB_HEAD_REF.
if (!branch) branch = (process.env.GITHUB_HEAD_REF ?? '').trim();
const commit = git('rev-parse', 'HEAD');
// 26 Dec: the host builds each site in /home/<user>/domains/<site>/... (live: buysense.online/hbuilds). A copy for another
// site name is never the live site, whatever its branch says. Only the folder's site name is kept, never the full path.
const site = (root.match(/\/domains\/([^/]+)\//) ?? [])[1] ?? null;
try {
  writeFileSync(path.join(root, 'apps/server/build-info.json'), JSON.stringify({ branch: branch || null, commit: commit || null, site, builtAt: new Date().toISOString() }) + '\n');
  console.log(`[build-info] branch ${branch || 'unknown'}, commit ${commit ? commit.slice(0, 7) : 'unknown'}, site folder ${site ?? 'unknown'}`);
} catch (e) { console.warn(`[build-info] could not write build-info.json: ${e instanceof Error ? e.message : e}`); }
