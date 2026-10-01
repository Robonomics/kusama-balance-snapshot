export const DEFAULT_WS = 'wss://kusama.rpc.robonomics.network';

export function formatBalance(raw, decimals, symbol) {
  const v = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const frac = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  const whole = (v / base).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${whole}${frac ? '.' + frac.slice(0, 4) : ''} ${symbol}`;
}

export function printSummary(snap) {
  const { chain, block, token, accounts } = snap;
  const fmt = (v) => formatBalance(v, token.decimals, token.symbol);
  const sum = (key) => accounts.reduce((s, a) => s + BigInt(a[key]), 0n);
  const totals = accounts.map((a) => BigInt(a.free) + BigInt(a.reserved));
  const totalSum = totals.reduce((s, v) => s + v, 0n);
  const sorted = accounts
    .map((a, i) => ({ ...a, total: totals[i] }))
    .sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : 0));

  console.log('=== Balance snapshot summary ===');
  console.log(`Chain:            ${chain}`);
  console.log(`Block:            #${block.number} (${block.hash})`);
  if (block.timestamp) console.log(`Block time:       ${new Date(block.timestamp).toISOString()}`);
  console.log(`Accounts:         ${accounts.length}`);
  console.log(`Non-zero accounts: ${totals.filter((t) => t > 0n).length}`);
  console.log(`Sum free:         ${fmt(sum('free'))}`);
  console.log(`Sum reserved:     ${fmt(sum('reserved'))}`);
  console.log(`Sum frozen:       ${fmt(sum('frozen'))}`);
  console.log(`Sum total:        ${fmt(totalSum)}`);
  if (snap.totalIssuance) console.log(`Total issuance:   ${fmt(snap.totalIssuance)}`);
  if (accounts.length) {
    const median = sorted[Math.floor(sorted.length / 2)].total;
    console.log(`Median balance:   ${fmt(median)}`);
    console.log(`\nTop ${Math.min(10, sorted.length)} holders:`);
    sorted.slice(0, 10).forEach((a, i) => {
      const pct = totalSum ? Number((a.total * 1000000n) / totalSum) / 10000 : 0;
      console.log(`${String(i + 1).padStart(3)}. ${a.address}  ${fmt(a.total).padStart(24)}  ${pct.toFixed(2)}%`);
    });
  }
}

const isZero = (bytes) => bytes.every((b) => b === 0);

// Classifies well-known keyless account derivations by their raw AccountId32 layout.
export function classifyAccount(publicKey) {
  const b = Buffer.from(publicKey);
  const tag = b.subarray(0, 4).toString('latin1');
  if (tag === 'modl' && /^[\x20-\x7e]{8}$/.test(b.subarray(4, 12).toString('latin1')) && isZero(b.subarray(12))) {
    return { type: 'pallet', detail: b.subarray(4, 12).toString('latin1') };
  }
  if ((tag === 'para' || tag === 'sibl') && isZero(b.subarray(8))) {
    return { type: tag === 'para' ? 'parachain' : 'sibling', detail: String(b.readUInt32LE(4)) };
  }
  if (b.subarray(0, 6).toString('latin1') === 'Parent' && isZero(b.subarray(6))) {
    return { type: 'parent', detail: 'relay chain' };
  }
  return null;
}
