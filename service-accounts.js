#!/usr/bin/env node
// Usage: node service-accounts.js [snapshot-<n>.json ...] [--json]
// Lists pallet, parachain sovereign (para/sibl) and parent accounts in converted snapshots
// ({ address: balance } files made by convert.js). Defaults to every snapshot-*.json in the cwd.
import { readdirSync, readFileSync } from 'node:fs';
import { decodeAddress } from '@polkadot/util-crypto';
import { classifyAccount } from './lib.js';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const files = args.filter((a) => !a.startsWith('--'));
if (!files.length) files.push(...readdirSync('.').filter((f) => /^snapshot-.+\.json$/.test(f)).sort());
if (!files.length) {
  console.error('Usage: node service-accounts.js [snapshot-<n>.json ...] [--json]');
  process.exit(1);
}

const found = [];
for (const file of files) {
  for (const [address, balance] of Object.entries(JSON.parse(readFileSync(file, 'utf8')))) {
    const info = classifyAccount(decodeAddress(address));
    if (info) found.push({ address, balance, ...info, file });
  }
}

if (asJson) {
  console.log(JSON.stringify(found, null, 2));
} else {
  for (const f of found) {
    console.log(`${f.type.padEnd(10)} ${f.detail.padEnd(14)} ${f.address}  ${f.balance.padStart(18)}  ${f.file}`);
  }
  console.error(`${found.length} service accounts`);
}
