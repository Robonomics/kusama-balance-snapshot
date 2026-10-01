#!/usr/bin/env node
// Usage: node convert.js [snapshot-<n> ...]
// Merges every *.json in each snapshot-<n>/ directory into snapshot-<n>.json as { address: balance }.
// Accepts full snapshots ({ accounts: [...] }, balance = free + reserved) and plain { address: balance } maps.
// Addresses are re-encoded with the Robonomics SS58 prefix (32).
// Service accounts (pallet, parachain sovereign and parent accounts, see lib.js) and addresses with a balance below 0.01 XRT (including zero) are dropped. Balances for the same address are summed and written as decimal strings.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import { classifyAccount } from './lib.js';

const SS58_ROBONOMICS = 32;
const MIN_BALANCE = 10n ** 7n; // 0.01 XRT
const toRobonomics = (address) => encodeAddress(decodeAddress(address), SS58_ROBONOMICS);

const dirs = process.argv.slice(2);
if (!dirs.length) {
  dirs.push(...readdirSync('.').filter((d) => /^snapshot-[^/]+$/.test(d) && statSync(d).isDirectory()));
}
if (!dirs.length) {
  console.error('Usage: node convert.js [snapshot-<n> ...]');
  process.exit(1);
}

for (const dir of dirs.map((d) => d.replace(/\/+$/, ''))) {
  const balances = {};
  const add = (rawAddress, value) => {
    const address = toRobonomics(rawAddress);
    balances[address] = (BigInt(balances[address] ?? 0) + BigInt(value)).toString();
  };
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    if (Array.isArray(data.accounts)) {
      for (const a of data.accounts) add(a.address, BigInt(a.free) + BigInt(a.reserved));
    } else {
      for (const [address, value] of Object.entries(data)) add(address, value);
    }
  }
  for (const [address, value] of Object.entries(balances)) {
    if (BigInt(value) < MIN_BALANCE || classifyAccount(decodeAddress(address))) delete balances[address];
  }
  const out = `${dir}.json`;
  writeFileSync(out, JSON.stringify(balances, null, 2) + '\n');
  console.error(`${out}: ${Object.keys(balances).length} addresses`);
}
