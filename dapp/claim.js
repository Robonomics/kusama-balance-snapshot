// Claim logic for the Agreement contract (xrt-claim-contracts/src/AgreementKusama.sol). No DOM, so node can test it.
// Eligible addresses are keccak-mapped Substrate accounts: only a Substrate-signed revive.call makes them msg.sender.
import { toH160 } from '../h160.js';
import { formatBalance } from '../lib.js';

export const CONTRACT = '0x76f21A0ee27bdA6370Fd96E136008d1384D9017F';
export const WS = 'wss://polkadot-asset-hub-rpc.polkadot.io';
export const XRT_DECIMALS = 9;

const word = (v) => BigInt(v).toString(16).padStart(64, '0');

// migrate(bytes32[] merkleProof, uint256 amount)
export const migrateCalldata = ({ amount, proof }) =>
  '0xe1a6a6d7' + word(0x40) + word(amount) + word(proof.length) + proof.map((p) => p.slice(2)).join('');

// hasClaimed(address)
export const hasClaimedCalldata = (h160) => '0x73b2e80e' + word(h160);

export const entryFor = (proofs, address) => proofs[toH160(address)];

// Same integer math as the contract: amount += amount / 5
export const payout = (amount) => BigInt(amount) + BigInt(amount) / 5n;

export const revertReason = (data) =>
  ({
    '0x646cf558': 'This account has already claimed.',
    '0x09bde339': 'The proof was rejected by the contract.',
  })[data] ?? 'The contract cannot pay out right now. It may not hold enough XRT yet.';

const errorText = (api, e) => {
  if (!e.isModule) return e.toString();
  const { section, name } = api.registry.findMetaError(e.asModule);
  return `${section}.${name}`;
};

export async function dryRun(api, origin, data) {
  const r = await api.call.reviveApi.call(origin, CONTRACT, 0, null, null, data);
  if (r.result.isErr) return { error: errorText(api, r.result.asErr) };
  const { flags, data: out } = r.result.asOk;
  if (flags.bits.toNumber() & 1) return { error: revertReason(out.toHex()) };
  const deposit = r.maxStorageDeposit.isCharge ? r.maxStorageDeposit.asCharge.toBigInt() : 0n;
  return { weight: r.weightRequired, deposit, data: out.toHex() };
}

export async function hasClaimed(api, address) {
  const r = await dryRun(api, address, hasClaimedCalldata(toH160(address)));
  if (r.error) throw new Error(r.error);
  return BigInt(r.data) !== 0n;
}

// Returns { tx } ready to sign, or { error } with a message for the user.
export async function prepareClaim(api, address, entry) {
  const data = migrateCalldata(entry);
  const dry = await dryRun(api, address, data);
  if (dry.error) return dry;
  const tx = api.tx.revive.call(CONTRACT, 0, dry.weight, dry.deposit, data);
  const [{ partialFee }, account] = await Promise.all([tx.paymentInfo(address), api.query.system.account(address)]);
  const need = partialFee.toBigInt() + dry.deposit;
  if (account.data.free.toBigInt() < need) {
    const dot = formatBalance(need, api.registry.chainDecimals[0], api.registry.chainTokens[0]);
    return { error: `This account needs about ${dot} on Polkadot Asset Hub for the fee and storage deposit.` };
  }
  return { tx };
}

export const send = (api, tx, address, signer) =>
  new Promise((resolve, reject) => {
    tx.signAndSend(address, { signer, withSignedTransaction: true }, ({ status, dispatchError, txHash }) => {
      if (dispatchError) reject(new Error(`Claim failed: ${errorText(api, dispatchError)}`));
      else if (status.isInBlock) resolve(txHash.toHex());
      else if (status.isInvalid || status.isDropped || status.isUsurped) reject(new Error(`Transaction ${status.type}`));
    }).catch(reject);
  });
