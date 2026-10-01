#!/usr/bin/env node
// Usage: node snapshot.js [block number | block hash] [--ws <url>] [--out <file>]
import { ApiPromise, WsProvider } from '@polkadot/api';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DEFAULT_WS, printSummary } from './lib.js';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args.splice(i, 2)[1];
};
const ws = opt('--ws') ?? DEFAULT_WS;
let out = opt('--out');
const target = args[0];

const api = await ApiPromise.create({ provider: new WsProvider(ws) });
try {
  let hash;
  if (!target) hash = await api.rpc.chain.getFinalizedHead();
  else if (/^0x[0-9a-fA-F]{64}$/.test(target)) hash = target;
  else if (/^\d+$/.test(target)) hash = await api.rpc.chain.getBlockHash(Number(target));
  else throw new Error(`Invalid block "${target}": expected number or 0x-prefixed hash`);

  const header = await api.rpc.chain.getHeader(hash);
  const number = header.number.toNumber();
  const at = await api.at(hash);
  const timestamp = Number((await at.query.timestamp.now()).toString());
  const totalIssuance = (await at.query.balances.totalIssuance()).toString();
  const decimals = api.registry.chainDecimals[0];
  const symbol = api.registry.chainTokens[0];

  console.error(`Fetching accounts at block #${number} (${hash.toString()})...`);
  const accounts = [];
  let startKey;
  for (;;) {
    const page = await at.query.system.account.entriesPaged({ args: [], pageSize: 500, startKey });
    if (!page.length) break;
    for (const [key, info] of page) {
      const d = info.data;
      accounts.push({
        address: api.createType('AccountId', key.args[0]).toString(),
        nonce: info.nonce.toNumber(),
        free: d.free.toString(),
        reserved: d.reserved.toString(),
        frozen: (d.frozen ?? d.miscFrozen ?? 0).toString(),
      });
    }
    startKey = page[page.length - 1][0].toHex();
    process.stderr.write(`\r  ${accounts.length} accounts`);
  }
  process.stderr.write('\n');

  const snap = {
    chain: (await api.rpc.system.chain()).toString(),
    endpoint: ws,
    block: { number, hash: hash.toString(), timestamp },
    token: { symbol, decimals },
    totalIssuance,
    accounts,
  };
  out ??= `snapshots/${number}.json`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(snap, null, 2));
  console.error(`Saved ${out}\n`);
  printSummary(snap);
} finally {
  await api.disconnect();
}
