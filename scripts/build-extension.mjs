#!/usr/bin/env node
// Packs extension/ into apps/web/public/downloads/buysense-extension.zip (served at /downloads/buysense-extension.zip).
// Needs the `zip` command. Run after any change under extension/ and commit the zip (a test checks the versions match).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'extension'); const outDir = path.join(root, 'apps/web/public/downloads'); const out = path.join(outDir, 'buysense-extension.zip');
const { version } = JSON.parse(readFileSync(path.join(src, 'manifest.json'), 'utf8'));
mkdirSync(outDir, { recursive: true }); rmSync(out, { force: true });
// -X: no extra file attributes, so the zip only changes when the files do.
execFileSync('zip', ['-X', '-r', out, 'manifest.json', 'background.js', 'content.js', 'lib.js', 'popup.html', 'popup.js', 'icons'], { cwd: src, stdio: 'inherit' });
console.log(`extension ${version} → ${path.relative(root, out)}`);
