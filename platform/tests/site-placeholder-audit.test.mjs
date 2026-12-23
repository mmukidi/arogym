import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanSite } from '../scripts/check-site-placeholders.mjs';

const siteRoot = fileURLToPath(new URL('../../site/', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

test('scanSite detects href-hash, html-todo, and config-hash in a fixture directory', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'arogym-placeholders-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  writeFileSync(join(dir, 'sample.html'), [
    '<a href="#">Dead link</a>',
    '<!-- TODO: replace placeholder copy -->',
    '<a href="index.html">Live link</a>',
  ].join('\n'));
  writeFileSync(join(dir, 'sample.js'), [
    'window.SAMPLE = {',
    '  stripeSingle: "#",',
    '  liveUrl: "https://arogym.pages.dev",',
    '};',
  ].join('\n'));

  const report = scanSite(dir);
  assert.equal(report.readOnly, true);
  assert.ok(report.findings.some((item) => item.file === 'sample.html' && item.kind === 'href-hash'));
  assert.ok(report.findings.some((item) => item.file === 'sample.html' && item.kind === 'html-todo'));
  assert.ok(report.findings.some((item) => item.file === 'sample.js' && item.kind === 'config-hash'));
  assert.equal(report.findings.some((item) => item.kind === 'href-hash' && item.excerpt.includes('href="#"')), true);
});

test('read-only site placeholder report does not modify site and thank-you.html is clean', () => {
  const before = readFileSync(new URL('../../site/thank-you.html', import.meta.url));
  const report = scanSite(siteRoot);
  const after = readFileSync(new URL('../../site/thank-you.html', import.meta.url));
  assert.equal(before.equals(after), true);
  assert.equal(report.readOnly, true);
  assert.equal(report.findings.some((item) => item.file === 'thank-you.html' && item.kind === 'href-hash'), false);
  assert.equal(report.findings.some((item) => item.file === 'thank-you.html' && item.kind === 'html-todo'), false);
  const cli = spawnSync(process.execPath, ['platform/scripts/check-site-placeholders.mjs'], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(cli.status, 0);
  const parsed = JSON.parse(cli.stdout);
  assert.equal(parsed.findings.length, report.findings.length);
});
