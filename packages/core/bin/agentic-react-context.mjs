#!/usr/bin/env node
// Find a component, where it is rendered, and related tests without requiring a live selection.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { basename, sep } from 'node:path';

const task = readFileSync(0, 'utf8');
const terms = new Set((task.match(/[A-Za-z][A-Za-z0-9_]{2,}/g) || [])
  .filter(word => /[a-z][A-Z]|_/.test(word) || task.includes('`' + word + '`') || task.includes('"' + word + '"'))
  .map(word => word.toLowerCase()));
if (!terms.size) {
  for (const word of task.toLowerCase().match(/[a-z]{5,}/g) || []) terms.add(word);
}
const root = realpathSync('.') + sep;
const files = execFileSync('git', ['ls-files', '-z', '--', '*.tsx', '*.jsx', '*.ts', '*.js'],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0');
const hits = [];
for (const file of files) {
  if (!file || /(^|\/)(?:\.|node_modules\/|vendor\/|dist\/|build\/)|\.min\./.test(file)) continue;
  const st = lstatSync(file, { throwIfNoEntry: false });
  if (!st?.isFile() || st.size > 1024 * 1024 || !realpathSync(file).startsWith(root)) continue;
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  let best = 0, at = 0;
  const found = new Set();
  lines.forEach((line, i) => {
    if (line.length > 800 || /^\s*(?:\/\/|\*)/.test(line)) return;
    let score = 0;
    for (const key of new Set(line.toLowerCase().match(/[a-z][a-z0-9_]*/g))) {
      if (terms.has(key)) { score++; found.add(key); }
    }
    if (score > best) { best = score; at = i; }
  });
  if (!best && !task.includes(file)) continue;
  const test = /(?:^|[/.])(?:tests?|spec|__tests__)[/.]/.test(file);
  const component = /[jt]sx$/.test(file) && !test;
  const name = basename(file).split('.')[0];
  const score = (file.startsWith('src/') ? 8 : 0) + 3 * found.size + best + (task.includes(file) ? 100 : 0) + (terms.has(name.toLowerCase()) ? 12 : 0);
  hits.push({ file, lines, at, name, score, test, component });
}
hits.sort((a, b) => b.score - a.score);
const component = hits.find(h => h.component);
const picked = new Set([component, hits.find(h => !h.component && !h.test), hits.find(h => h.test)]);
if (component) {
  const owner = hits.find(h => !h.test && h !== component && h.lines.some(line => line.includes('<' + component.name)));
  if (owner) picked.add(owner);
}
picked.delete(undefined);
for (const hit of hits) {
  if (picked.size >= 6) break;
  picked.add(hit);
}
for (const hit of picked) {
  const start = Math.max(0, hit.at - 6);
  console.log('--- ' + (hit.test ? 'test ' : hit.component ? 'JSX ' : 'source ') + hit.file + ':' + (start + 1) + ' ---');
  console.log(hit.lines.slice(start, hit.at + 28).join('\n').slice(0, 2000));
}
