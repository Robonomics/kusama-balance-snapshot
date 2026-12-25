// SS58 -> H160 like pallet_revive AccountId32Mapper::to_address. Browser-safe: shared by map.js and the dapp.
// Accounts ending with twelve 0xEE bytes map to their first 20 bytes; others to the last 20 bytes of keccak256(accountId).
import { decodeAddress, ethereumEncode, keccakAsU8a } from '@polkadot/util-crypto';

const isEthDerived = (id) => id.subarray(20).every((b) => b === 0xee);

export const toH160 = (address) => {
  const id = decodeAddress(address);
  return ethereumEncode(isEthDerived(id) ? id.subarray(0, 20) : keccakAsU8a(id, 256).subarray(12));
};
