/** Read-only QA report for site/ placeholders. Does not modify site/. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TEXT = new Set(['.html', '.js', '.css', '.svg', '.md', '.json']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) walk(path, out);
    else if (TEXT.has(extname(name))) out.push(path);
  }
  return out;
}

export function scanSite(root) {
  const findings = [];
  const files = walk(root);
  for (const file of files) {
    const ext = extname(file);
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    const rel = relative(root, file).split('\\').join('/');
    lines.forEach((line, index) => {
      const lineNo = index + 1;
      const excerpt = line.trim().slice(0, 180);
      if (/\bhref\s*=\s*(["'])#\1/.test(line)) findings.push({ file: rel, line: lineNo, kind: 'href-hash', excerpt });
      if (ext === '.html' && line.includes('TODO')) findings.push({ file: rel, line: lineNo, kind: 'html-todo', excerpt });
      if (ext === '.js' && (/:\s*(["'])#\1/.test(line) || /(?<![=!<>])=\s*(["'])#\1/.test(line))) findings.push({ file: rel, line: lineNo, kind: 'config-hash', excerpt });
    });
  }
  const counts = findings.reduce((acc, item) => ({ ...acc, [item.kind]: (acc[item.kind] || 0) + 1 }), {});
  return { readOnly: true, root: 'site', scannedFiles: files.length, counts, findings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = scanSite(fileURLToPath(new URL('../../site/', import.meta.url)));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (process.argv.includes('--strict') && report.findings.length) process.exitCode = 1;
}
