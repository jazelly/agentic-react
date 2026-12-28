#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const usage = 'agentic-react-verify [--matrix assertion.mjs WIDTH ...] [-- COMMAND ARGS...]';

async function verify(args) {
  if (args[0] === '--help') return console.log(usage);
  const split = args.indexOf('--');
  const matrix = split < 0 ? args : args.slice(0, split);
  let command = split < 0 ? [] : args.slice(split + 1);
  if (split >= 0 && !command.length) throw new Error(usage);
  if (matrix.length) {
    const [option, file, ...values] = matrix;
    const widths = values.map(Number);
    if (option !== '--matrix' || !widths.length || widths.some(n => !Number.isSafeInteger(n) || n <= 0)) {
      throw new Error(usage);
    }
    const { default: check } = await import(pathToFileURL(file).href);
    if (typeof check !== 'function') throw new Error('Expected a default export check(width)');
    let failed = false;
    for (const width of widths) {
      try {
        if (await check(width) === false) throw new Error('Layout check returned false');
        console.log('PASS width=' + width);
      } catch (error) {
        failed = true;
        console.error('FAIL width=' + width, error);
      }
    }
    if (failed) {
      process.exitCode = 1;
      return;
    }
  } else if (!command.length) {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    if (!pkg.scripts?.test) throw new Error(usage);
    const manager = pkg.packageManager?.split('@')[0] ??
      (existsSync('pnpm-lock.yaml') ? 'pnpm' : existsSync('yarn.lock') ? 'yarn' : 'npm');
    if (!['npm', 'pnpm', 'yarn', 'bun'].includes(manager)) throw new Error(usage);
    command = [manager, 'run', 'test'];
  }
  if (command.length) {
    const child = spawnSync(command[0], command.slice(1), { stdio: ['ignore', 'inherit', 'inherit'] });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
  }
}

verify(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
