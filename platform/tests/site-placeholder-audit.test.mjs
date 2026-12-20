import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanSite } from '../scripts/check-site-placeholders.mjs';

const root = fileURLToPath(new URL('../../site/', import.meta.url));

test('read-only site placeholder report finds dead links and does not modify site', () => {
  const before = readFileSync(new URL('../../site/thank-you.html', import.meta.url));
  const report = scanSite(root);
  const after = readFileSync(new URL('../../site/thank-you.html', import.meta.url));
  assert.equal(before.equals(after), true);
  assert.equal(report.readOnly, true);
  assert.ok(report.findings.some((item) => item.file === 'thank-you.html' && item.kind === 'href-hash'));
  assert.ok(report.findings.some((item) => item.file === 'index.html' && item.kind === 'href-hash'));
  assert.ok(report.findings.some((item) => item.file === 'thank-you.html' && item.kind === 'html-todo'));
  assert.ok(report.findings.some((item) => item.file === 'config.js' && item.kind === 'config-hash'));
  assert.equal(report.findings.some((item) => item.kind === 'href-hash' && item.excerpt.includes('href="#')), true);
  const cli = spawnSync(process.execPath, ['platform/scripts/check-site-placeholders.mjs'], { cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8' });
  assert.equal(cli.status, 0);
  const parsed = JSON.parse(cli.stdout);
  assert.equal(parsed.findings.length, report.findings.length);
});
