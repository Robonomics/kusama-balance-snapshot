import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import { toH160 } from '../h160.js';
import { claimProblem, entryFor, hasClaimedCalldata, migrateCalldata, payout } from './claim.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url)));

test('migrate calldata matches the ABI layout', () => {
  const a = 'aa'.repeat(32);
  const b = 'bb'.repeat(32);
  assert.equal(
    migrateCalldata({ amount: '5', proof: [`0x${a}`, `0x${b}`] }),
    '0xe1a6a6d7' +
      '0000000000000000000000000000000000000000000000000000000000000040' +
      '0000000000000000000000000000000000000000000000000000000000000005' +
      '0000000000000000000000000000000000000000000000000000000000000002' +
      a +
      b,
  );
});

test('hasClaimed calldata pads the address', () => {
  assert.equal(
    hasClaimedCalldata('0x654943460bA398Cda5C46BbF95131a732e1457B3'),
    '0x73b2e80e000000000000000000000000654943460ba398cda5c46bbf95131a732e1457b3',
  );
});

test('every snapshot account resolves to a proof valid for the root', () => {
  const { root, proofs } = read('xrt_merkle_proofs.json');
  const snapshot = Object.entries(read('snapshot-12268835.json'));
  assert.ok(snapshot.length > 0);
  for (const [address, amount] of snapshot) {
    const entry = entryFor(proofs, address);
    assert.ok(entry, `no proof for ${address}`);
    assert.equal(entry.amount, amount);
    assert.ok(StandardMerkleTree.verify(root, ['address', 'uint256'], [toH160(address), entry.amount], entry.proof));
  }
});

test('payout adds the 20% bonus with integer division', () => {
  assert.equal(payout('15932318484690'), 19118782181628n);
  assert.equal(payout('9'), 10n);
});

test('claim problems are reported most specific first', () => {
  const dot = (v) => `${v} planck`;
  const ok = { failure: undefined, free: 200n, need: 162n, held: 10_000_000_000n, due: 9_000_000_000n, dot };
  assert.equal(claimProblem(ok), undefined);
  assert.match(claimProblem({ ...ok, failure: '0x646cf558', free: 0n }), /already claimed/);
  assert.match(claimProblem({ ...ok, failure: '0x09bde339' }), /proof/);
  // an empty revert is what both a DOT-less account and an underfunded contract produce
  assert.match(claimProblem({ ...ok, failure: '0x', free: 0n, due: 20_000_000_000n }), /has 0 planck .* at least 162 planck/);
  assert.match(claimProblem({ ...ok, failure: 'revive.StorageDepositNotEnoughFunds', free: 100n }), /at least 162 planck/);
  assert.match(claimProblem({ ...ok, failure: '0x', due: 20_000_000_000n }), /holds 10 XRT .* claim of 20 XRT/);
  assert.match(claimProblem({ ...ok, failure: '0x' }), /would fail \(0x\)/);
});
