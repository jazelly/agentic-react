#!/usr/bin/env node
// Paired summary per task: median per arm, then overall median of per-task ratios (agentic / baseline). See METRICS.md.
import fs from 'node:fs';
import path from 'node:path';
import { BENCH } from '../lib/task-kit.mjs';

const file = process.argv[2] ?? path.join(BENCH, 'results', 'results.jsonl');
const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const metrics = ['total_tokens', 'cost_usd', 'output_tokens', 'reasoning_tokens', 'turns', 'input_tokens', 'cached_input_tokens', 'tool_output_chars', 'wall_ms'];
const byTask = Map.groupBy ? Map.groupBy(rows, (r) => r.task) : rows.reduce((m, r) => m.set(r.task, [...(m.get(r.task) ?? []), r]), new Map());
const ratios = Object.fromEntries(metrics.map((m) => [m, []]));
console.log(['task', 'arm', 'n', 'success', ...metrics].join('\t'));
for (const [task, rs] of byTask) {
  const per = {};
  for (const arm of ['baseline', 'agentic']) {
    const a = rs.filter((r) => r.arm === arm); if (!a.length) continue;
    per[arm] = Object.fromEntries(metrics.map((m) => [m, ['total_tokens', 'cost_usd'].includes(m) && a.some((r) => r[m] == null) ? null : med(a.map((r) => r[m]))]));
    console.log([task, arm, a.length, `${a.filter((r) => r.success).length}/${a.length}`, ...metrics.map((m) => per[arm][m] ?? '-')].join('\t'));
  }
  if (per.baseline && per.agentic) for (const m of metrics) if (per.baseline[m] && per.agentic[m] != null) ratios[m].push(per.agentic[m] / per.baseline[m]);
}
console.log('\nmedian per-task ratio agentic/baseline (lower is better):');
for (const m of metrics) console.log(`  ${m}: ${ratios[m].length ? med(ratios[m]).toFixed(3) : '-'} (n=${ratios[m].length} tasks)`);
function report(arm, attempts) {
  const passed = attempts.filter((r) => r.success).length;
  const priced = attempts.filter((r) => Number.isFinite(r.cost_usd));
  const total = (key) => attempts.length && attempts.every((r) => Number.isFinite(r[key]))
    ? attempts.reduce((s, r) => s + r[key], 0) : null;
  const cost = total('cost_usd'), tokens = total('total_tokens');
  const usd = (n) => cost == null ? 'unknown' : (cost / n).toFixed(6);
  console.log(`${arm}: ${passed}/${attempts.length} passed · ${tokens ?? 'unknown'} tokens · reported USD ${usd(1)} (${priced.length}/${attempts.length} priced) · per attempt ${usd(attempts.length)} · per pass ${passed ? usd(passed) : 'N/A'}`);
  return { cost, tokens };
}
const arms = ['baseline', 'agentic'];
const pairs = new Map();
for (const r of rows.filter((r) => r.success)) {
  const key = JSON.stringify([r.stamp, r.task, r.rep, r.agent, r.model]);
  if (!pairs.has(key)) pairs.set(key, {});
  pairs.get(key)[r.arm] = r;
}
const both = [...pairs.values()].filter((p) => p.baseline && p.agentic).flatMap((p) => [p.baseline, p.agentic]);
const delta = (a, b) => a > 0 && b != null ? ((b / a - 1) * 100).toFixed(2) + '%' : 'N/A';
for (const [label, sample] of [['all', rows], ['joint passes', both]]) {
  console.log('\n' + label);
  if (!sample.length) { console.log('No matching attempts.'); continue; }
  const [a, b] = arms.map((arm) => report(arm, sample.filter((r) => r.arm === arm)));
  console.log(`change · tokens ${delta(a.tokens, b.tokens)} · reported USD ${delta(a.cost, b.cost)}`);
}
