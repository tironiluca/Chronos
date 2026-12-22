#!/usr/bin/env node
// Checks the relative links of every tracked Markdown file: the target file or folder exists and,
// for a link with #anchor into Markdown, the heading exists (GitHub's anchor rules). External
// links are not fetched: they fail for reasons outside this repository.
//
//   node .github/scripts/check-links.mjs        exit 1 and list every broken link
//
// No dependencies.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const files = execFileSync('git', ['ls-files', '*.md'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !f.includes('node_modules/'));

/** Blanks HTML comments, whose links nobody sees, and keeps the line numbers. */
const blankComments = (text) => text.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ' '));

/** Lines outside fenced code blocks, with inline code blanked so its brackets are not links. */
function proseLines(text) {
  let fence = null;
  return text.split(/\r?\n/).map((line) => {
    const f = /^\s*(```+|~~~+)/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return '';
    }
    return fence ? '' : line.replace(/(`+)(?:(?!\1).)+\1/g, (m) => ' '.repeat(m.length));
  });
}

/** GitHub's heading anchors for a Markdown file, duplicates numbered as GitHub does. */
const anchorCache = new Map();
function anchors(file) {
  if (anchorCache.has(file)) return anchorCache.get(file);
  const seen = new Map();
  const out = new Set();
  const text = readFileSync(join(root, file), 'utf8');
  for (const line of proseLines(blankComments(text))) {
    for (const m of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) out.add(m[1]);
  }
  let fence = null;
  for (const line of text.split(/\r?\n/)) {
    const f = /^\s*(```+|~~~+)/.exec(line);
    if (f) { fence = fence ? (f[1][0] === fence ? null : fence) : f[1][0]; continue; }
    if (fence) continue;
    const h = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!h) continue;
    const base = h[1]
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images: their text
      .replace(/[`*]/g, '') // code and emphasis marks
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
      .replace(/ /g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  anchorCache.set(file, out);
  return out;
}

const problems = [];
for (const file of files) {
  const lines = proseLines(blankComments(readFileSync(join(root, file), 'utf8')));
  lines.forEach((line, i) => {
    const targets = [
      ...[...line.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
      ...[...line.matchAll(/^\s*\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+"[^"]*")?\s*$/g)].map((m) => m[1]),
      ...[...line.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ];
    for (const target of targets) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue; // http:, mailto:, …
      const [pathPart, anchor] = target.split('#');
      const path = decodeURIComponent(pathPart);
      const resolved = path
        ? normalize(path.startsWith('/') ? path.slice(1) : join(dirname(file), path))
        : file;
      const where = `${file}:${i + 1}`;
      if (relative(root, join(root, resolved)).startsWith('..')) {
        problems.push(`${where}  ${target}  (points outside the repository)`);
        continue;
      }
      if (!existsSync(join(root, resolved))) {
        problems.push(`${where}  ${target}  (no such file)`);
        continue;
      }
      if (anchor && resolved.endsWith('.md') && statSync(join(root, resolved)).isFile()
          && !anchors(resolved).has(decodeURIComponent(anchor).toLowerCase())) {
        problems.push(`${where}  ${target}  (no heading #${anchor} in ${resolved})`);
      }
    }
  });
}

if (problems.length) {
  console.error(`${problems.length} broken link(s):\n${problems.map((p) => '  ' + p).join('\n')}`);
  process.exit(1);
}
console.log(`Links OK in ${files.length} Markdown files.`);
