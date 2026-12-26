// Claim logic for the Agreement contract (xrt-claim-contracts/src/AgreementKusama.sol). No DOM, so node can test it.
// Eligible addresses are keccak-mapped Substrate accounts: only a Substrate-signed revive.call makes them msg.sender.
import { toH160 } from '../h160.js';
import { formatBalance } from '../lib.js';

export const CONTRACT = '0x76f21A0ee27bdA6370Fd96E136008d1384D9017F';
export const WS = 'wss://polkadot-asset-hub-rpc.polkadot.io';
export const XRT_DECIMALS = 9;
// ERC20 precompile of the XRT foreign asset; equals the contract's immutable XRT()
export const XRT = '0x0000002900000000000000000000000002200000';

const word = (v) => BigInt(v).toString(16).padStart(64, '0');

// migrate(bytes32[] merkleProof, uint256 amount)
export const migrateCalldata = ({ amount, proof }) =>
  '0xe1a6a6d7' + word(0x40) + word(amount) + word(proof.length) + proof.map((p) => p.slice(2)).join('');

// hasClaimed(address)
export const hasClaimedCalldata = (h160) => '0x73b2e80e' + word(h160);

// ERC20 balanceOf(address)
const balanceOfCalldata = (h160) => '0x70a08231' + word(h160);

export const entryFor = (proofs, address) => proofs[toH160(address)];

// Same integer math as the contract: amount += amount / 5
export const payout = (amount) => BigInt(amount) + BigInt(amount) / 5n;

const REVERTS = {
  '0x646cf558': 'This account has already claimed.',
  '0x09bde339': 'The proof was rejected by the contract.',
};

// Why a claim cannot go through, most specific reason first; undefined when it can be sent.
// failure: revert data or dispatch error of the dry-run. free/need in DOT units, held/due in XRT units.
export function claimProblem({ failure, free, need, held, due, dot }) {
  if (REVERTS[failure]) return REVERTS[failure];
  // XRT is not a "sufficient" asset: an account without the existential deposit in DOT cannot receive it
  if (free < need) {
    return `This account has ${dot(free)} on Polkadot Asset Hub and needs at least ${dot(need)} to claim. Send it some DOT and try again.`;
  }
  if (held < due) {
    return `The contract holds ${formatBalance(held, XRT_DECIMALS, 'XRT')} right now, less than this claim of ${formatBalance(due, XRT_DECIMALS, 'XRT')}. Try again after it is topped up.`;
  }
  if (failure !== undefined) return `The claim would fail (${failure}).`;
}

const errorText = (api, e) => {
  if (!e.isModule) return e.toString();
  const { section, name } = api.registry.findMetaError(e.asModule);
  return `${section}.${name}`;
};

// failure is set when the call would not succeed: revert data (hex) or the dispatch error name.
export async function dryRun(api, origin, data, to = CONTRACT) {
  const r = await api.call.reviveApi.call(origin, to, 0, null, null, data);
  const ok = r.result.isOk && r.result.asOk;
  const out = ok ? ok.data.toHex() : undefined;
  return {
    weight: r.weightRequired,
    deposit: r.maxStorageDeposit.isCharge ? r.maxStorageDeposit.asCharge.toBigInt() : 0n,
    data: out,
    failure: !ok ? errorText(api, r.result.asErr) : ok.flags.bits.toNumber() & 1 ? out : undefined,
  };
}

const view = async (api, origin, data, to) => {
  const r = await dryRun(api, origin, data, to);
  if (r.failure !== undefined) throw new Error(`Contract read failed (${r.failure})`);
  return BigInt(r.data);
};

export const hasClaimed = async (api, address) => (await view(api, address, hasClaimedCalldata(toH160(address)))) !== 0n;

// Returns { tx } ready to sign, or { error } with a message for the user.
export async function prepareClaim(api, address, entry) {
  const data = migrateCalldata(entry);
  const dry = await dryRun(api, address, data);
  const tx = api.tx.revive.call(CONTRACT, 0, dry.weight, dry.deposit, data);
  const [{ partialFee }, account, held] = await Promise.all([
    tx.paymentInfo(address),
    api.query.system.account(address),
    view(api, address, balanceOfCalldata(CONTRACT), XRT),
  ]);
  const error = claimProblem({
    failure: dry.failure,
    free: account.data.free.toBigInt(),
    // 0.0001 DOT on top: the fee is an estimate and formatBalance truncates
    need: api.consts.balances.existentialDeposit.toBigInt() + dry.deposit + partialFee.toBigInt() + 10n ** 6n,
    held,
    due: payout(entry.amount),
    dot: (v) => formatBalance(v, api.registry.chainDecimals[0], api.registry.chainTokens[0]),
  });
  return error ? { error } : { tx };
}

export const send = (api, tx, address, signer) =>
  new Promise((resolve, reject) => {
    tx.signAndSend(address, { signer, withSignedTransaction: true }, ({ status, dispatchError, txHash }) => {
      if (dispatchError) reject(new Error(`Claim failed: ${errorText(api, dispatchError)}`));
      else if (status.isInBlock) resolve(txHash.toHex());
      else if (status.isInvalid || status.isDropped || status.isUsurped) reject(new Error(`Transaction ${status.type}`));
    }).catch(reject);
  });
