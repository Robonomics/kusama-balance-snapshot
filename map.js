#!/usr/bin/env node
// Usage: node map.js snapshot-<n>.json [...]
// Maps SS58 addresses to H160 like pallet_revive AccountId32Mapper::to_address and writes snapshot-<n>-mapped.json
// as [[address, amount], ...], the input format of genmerkle.cjs.
// Accounts ending with twelve 0xEE bytes map to their first 20 bytes; others to the last 20 bytes of keccak256(accountId).
// Balances of accounts that map to the same H160 are summed.
import { readFileSync, writeFileSync } from 'node:fs';
import { decodeAddress, ethereumEncode, keccakAsU8a } from '@polkadot/util-crypto';

const isEthDerived = (id) => id.subarray(20).every((b) => b === 0xee);

export const toH160 = (address) => {
  const id = decodeAddress(address);
  return ethereumEncode(isEthDerived(id) ? id.subarray(0, 20) : keccakAsU8a(id, 256).subarray(12));
};

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('Usage: node map.js snapshot-<n>.json [...]');
    process.exit(1);
  }
  for (const file of files) {
    const balances = new Map();
    for (const [address, value] of Object.entries(JSON.parse(readFileSync(file, 'utf8')))) {
      const h160 = toH160(address);
      balances.set(h160, (balances.get(h160) ?? 0n) + BigInt(value));
    }
    const out = file.replace(/\.json$/, '-mapped.json');
    const mapped = [...balances].map(([address, value]) => [address, value.toString()]);
    writeFileSync(out, JSON.stringify(mapped, null, 2) + '\n');
    console.error(`${out}: ${mapped.length} addresses`);
  }
}
