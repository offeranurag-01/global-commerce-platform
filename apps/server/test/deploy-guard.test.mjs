// Copy guard (25 Dec 2026): a copy built from another branch stays inert; anything unreadable starts the app as before.
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { readBuildInfo, deployRole } from '../deploy-guard.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '..');
const infoFile = path.join(serverDir, 'build-info.json');
const tmp = mkdtempSync(path.join(tmpdir(), 'guard-'));
const file = (name, body) => { const f = path.join(tmp, name); if (body !== undefined) writeFileSync(f, body); return f; };

describe('readBuildInfo and deployRole', () => {
  it('missing, empty, broken or branch-less files start normally with a warning', () => {
    for (const [f, problem] of [[file('none.json'), 'not found'], [file('empty.json', '  \n'), 'empty'], [file('bad.json', '{"branch": "ma'), 'not valid JSON'], [file('nob.json', '{"commit":"abc"}'), 'no branch'], [file('null.json', 'null'), 'no branch']]) {
      const info = readBuildInfo(f);
      expect(info.branch).toBeNull();
      expect(info.problem).toContain(problem);
      const d = deployRole(info, {});
      expect(d.role).toBe('unknown');
      expect(d.warning).toMatch(/WARNING: branch unknown/);
    }
  });
  it('main is production; any other branch is an inert copy; PRODUCTION_BRANCH can rename main', () => {
    expect(deployRole(readBuildInfo(file('m.json', '{"branch":"main","commit":"abc"}')), {})).toEqual({ role: 'production', warning: null });
    expect(deployRole({ branch: 'claude/x' }, {}).role).toBe('copy');
    expect(deployRole({ branch: 'dependabot/npm_and_yarn/x' }, {}).role).toBe('copy');
    expect(deployRole({ branch: 'release' }, { PRODUCTION_BRANCH: 'release' }).role).toBe('production');
  });
});

describe('build-info script', () => {
  it('records the branch git reports, and never fails the build', () => {
    const saved = existsSync(infoFile) ? readFileSync(infoFile, 'utf8') : null;
    try {
      execFileSync('node', [path.resolve(serverDir, '../../scripts/build-info.mjs')], { stdio: 'pipe' });
      const want = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: serverDir }).toString().trim();
      expect(readBuildInfo(infoFile).branch).toBe(want);
    } finally { if (saved === null) rmSync(infoFile, { force: true }); else writeFileSync(infoFile, saved); }
  });
});

describe('server.mjs with the guard', () => {
  let child; let saved = null;
  afterEach(() => { child?.kill('SIGTERM'); child = null; if (saved !== null) { writeFileSync(infoFile, saved); saved = null; } else rmSync(infoFile, { force: true }); });
  const start = async (info) => {
    saved = existsSync(infoFile) ? readFileSync(infoFile, 'utf8') : null;
    if (info === undefined) rmSync(infoFile, { force: true }); else writeFileSync(infoFile, info);
    const port = 20000 + Math.floor(Math.random() * 20000);
    let out = '';
    // A database address that refuses connections: a copy must never try it; a normal start fails at migrations and keeps retrying.
    child = spawn('node', [path.join(serverDir, 'server.mjs')], { env: { ...process.env, PORT: String(port), DATABASE_URL: 'postgres://nobody:x@127.0.0.1:1/none', SITE_URL: 'http://127.0.0.1:9', KEEPALIVE: 'false', SELF_TICK: 'false', API_INTERNAL_URL: 'http://127.0.0.1:9/api' }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
    for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${port}/health`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    await new Promise((r) => setTimeout(r, 1500));
    const health = await fetch(`http://127.0.0.1:${port}/health`);
    return { status: health.status, body: await health.text(), log: () => out };
  };
  it('a copy from another branch only answers with a notice and never starts migrating', async () => {
    const r = await start('{"branch":"claude/some-feature","commit":"abc"}');
    expect(r.status).toBe(503);
    expect(r.body).toBe('This copy of the site is switched off.');
    expect(r.log()).toContain('not "main": no database, migrations or agents');
    expect(r.log()).not.toContain('[server] migrating');
  }, 20000);
  for (const [name, info] of [['missing', undefined], ['empty', ''], ['broken', '{oops']]) {
    it(`a ${name} build-info.json starts the app as before, with a warning`, async () => {
      const r = await start(info);
      expect(r.log()).toMatch(/WARNING: branch unknown/);
      expect(r.log()).toContain('[server] migrating');
      expect(r.body).toContain('"phase"');
    }, 20000);
  }
  it('main starts the app as before, without a warning', async () => {
    const r = await start('{"branch":"main","commit":"abc"}');
    expect(r.log()).not.toMatch(/deploy-guard/);
    expect(r.log()).toContain('[server] migrating');
  }, 20000);
});
