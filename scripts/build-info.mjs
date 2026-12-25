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
const commit = git('rev-parse', 'HEAD');
try {
  writeFileSync(path.join(root, 'apps/server/build-info.json'), JSON.stringify({ branch: branch || null, commit: commit || null, builtAt: new Date().toISOString() }) + '\n');
  console.log(`[build-info] branch ${branch || 'unknown'}, commit ${commit ? commit.slice(0, 7) : 'unknown'}`);
} catch (e) { console.warn(`[build-info] could not write build-info.json: ${e instanceof Error ? e.message : e}`); }
