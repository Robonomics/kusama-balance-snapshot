#!/usr/bin/env node
// Usage: node bsx.js snapshot-bsx.csv [snapshot-<n> ...]
// Converts a Basilisk snapshot CSV (Account, ..., Total_XRT) into { address: total } and writes it as bsx.json
// into every snapshot-<n>/ directory (all of them if none are given). Run convert.js afterwards to merge it
// into snapshot-<n>.json.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [csv, ...dirs] = process.argv.slice(2);
if (!csv) {
  console.error('Usage: node bsx.js snapshot-bsx.csv [snapshot-<n> ...]');
  process.exit(1);
}
if (!dirs.length) {
  dirs.push(...readdirSync('.').filter((d) => /^snapshot-[^/]+$/.test(d) && statSync(d).isDirectory()));
}
if (!dirs.length) {
  console.error('No snapshot-<n> directories found');
  process.exit(1);
}

const [header, ...rows] = readFileSync(csv, 'utf8').split(/\r?\n/).filter((l) => l.trim());
const columns = header.split(',').map((c) => c.trim());
const accountCol = columns.indexOf('Account');
const totalCol = columns.indexOf('Total_XRT');
if (accountCol < 0 || totalCol < 0) {
  console.error('CSV must have Account and Total_XRT columns');
  process.exit(1);
}

const balances = {};
for (const row of rows) {
  const cells = row.split(',').map((c) => c.trim());
  const address = cells[accountCol];
  balances[address] = (BigInt(balances[address] ?? 0) + BigInt(cells[totalCol])).toString();
}

for (const dir of dirs.map((d) => d.replace(/\/+$/, ''))) {
  const out = join(dir, 'bsx.json');
  writeFileSync(out, JSON.stringify(balances, null, 2) + '\n');
  console.error(`${out}: ${Object.keys(balances).length} addresses`);
}
