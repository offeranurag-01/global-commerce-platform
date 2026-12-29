// Copy guard (25 Dec 2026): a copy built from another branch stays inert; anything unreadable starts the app as before.
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync, renameSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { readBuildInfo, deployRole, siteFromPath } from '../deploy-guard.mjs';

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

describe('site folder (26 Dec: a copy is caught even when its branch cannot be read)', () => {
  const env = { SITE_URL: 'https://buysense.online' };
  it('reads the site name from a host folder path', () => {
    expect(siteFromPath('/home/u123/domains/buysense.online/hbuilds/source/repository/apps/server')).toBe('buysense.online');
    expect(siteFromPath('/home/claude/gacp/apps/server')).toBe(null);
  });
  it('another site folder is a copy, the live one or none follows the branch', () => {
    expect(deployRole({ branch: null, problem: 'x' }, env, '/home/u1/domains/efficient-x-35.hostingersite.com/nodejs/apps/server').role).toBe('copy');
    expect(deployRole({ branch: 'main', site: 'efficient-x-35.hostingersite.com' }, env).role).toBe('copy');
    expect(deployRole({ branch: 'main', site: 'buysense.online' }, env).role).toBe('production');
    expect(deployRole({ branch: 'main' }, { SITE_URL: 'https://www.buysense.online' }, '/home/u1/domains/buysense.online/nodejs').role).toBe('production');
    expect(deployRole({ branch: null, problem: 'x' }, env, '/home/u1/domains/buysense.online/nodejs').role).toBe('unknown');
    expect(deployRole({ branch: 'feature', site: 'buysense.online' }, env).role).toBe('copy');
    expect(deployRole({ branch: null, problem: 'x' }, {}, '/home/u1/domains/other.site/x').role).toBe('unknown');
  });
});

describe('build-info script', () => {
  it('records the branch git reports, and never fails the build', () => {
    const saved = existsSync(infoFile) ? readFileSync(infoFile, 'utf8') : null;
    try {
      execFileSync('node', [path.resolve(serverDir, '../../scripts/build-info.mjs')], { stdio: 'pipe' });
      const ref = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: serverDir }).toString().trim();
      // Detached (CI pull requests): the branch comes from GITHUB_HEAD_REF, or is unknown.
      const want = ref !== 'HEAD' ? ref : (process.env.GITHUB_HEAD_REF || null);
      expect(readBuildInfo(infoFile).branch).toBe(want);
    } finally { if (saved === null) rmSync(infoFile, { force: true }); else writeFileSync(infoFile, saved); }
  });
});

// Below 32768: Linux hands the ports above that to outgoing connections, and a taken one made the server exit (CI, 29 Dec 2026).
const freePort = async () => {
  for (let i = 0; i < 50; i++) {
    const port = 20000 + Math.floor(Math.random() * 12000);
    if (await new Promise((ok) => { const s = createServer().once('error', () => ok(false)).listen(port, '0.0.0.0', () => s.close(() => ok(true))); })) return port;
  }
  throw new Error('no free port between 20000 and 31999');
};

describe('server.mjs with the guard', () => {
  let child; let saved = null;
  afterEach(() => { child?.kill('SIGTERM'); child = null; if (saved !== null) { writeFileSync(infoFile, saved); saved = null; } else rmSync(infoFile, { force: true }); });
  const start = async (info) => {
    saved = existsSync(infoFile) ? readFileSync(infoFile, 'utf8') : null;
    if (info === undefined) rmSync(infoFile, { force: true }); else writeFileSync(infoFile, info);
    const port = await freePort();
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
