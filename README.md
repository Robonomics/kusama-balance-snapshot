# Robonomics Kusama balance snapshot

Snapshot of XRT account balances on the Robonomics Kusama parachain, taken at block **12,268,835**
(2026-09-28 19:48 UTC). Every account in the snapshot can claim the same balance, plus a 20% bonus, as XRT on
Polkadot Asset Hub.

This repository holds the snapshot data, the scripts that produced it, the Merkle proofs that the claim contract
checks, and the claim dapp.

## Claim your XRT

**[Open the claim dapp on GitHub Pages](https://airalab.github.io/kusama-balance-snapshot/)**

The same build on IPFS (CID `QmSa96pbo5mpacZr2XwqLAAHLkZKAhq9GonijMnQK9KjFV`):

- https://dweb.link/ipfs/QmSa96pbo5mpacZr2XwqLAAHLkZKAhq9GonijMnQK9KjFV/
- https://ipfs.io/ipfs/QmSa96pbo5mpacZr2XwqLAAHLkZKAhq9GonijMnQK9KjFV/

How to claim:

1. Open the dapp in a browser with a Polkadot wallet: Polkadot.js, Talisman, SubWallet, Nova Wallet (in-app browser),
   Fearless, Enkrypt or PolkaGate.
2. Connect the account that held XRT at the snapshot. The dapp shows its snapshot balance and the amount with the bonus.
3. Press **Claim** and confirm the transaction in the wallet.

Good to know:

- The account needs about 0.02 DOT on Polkadot Asset Hub: 0.01 DOT so that it exists there and can receive XRT, plus
  the fee and storage deposit. An account without DOT cannot claim.
- Ethereum wallets such as MetaMask cannot claim. Snapshot accounts are Substrate accounts, and the claim must be
  signed by the same key.
- Multisig and proxy accounts cannot claim through the dapp.
- Each account can claim once.

## Snapshot

| | |
|---|---|
| Chain | Robonomics Kusama parachain |
| Block | 12,268,835 (`0x1eccd6bc65e97cd797ac8c92d064a5b73bf3d50f777db1df4d96b3a90ce6173b`) |
| Sources | Parachain balances (free + reserved), XRT on Kusama Asset Hub, XRT on Basilisk |
| Excluded | Service accounts (pallet, parachain sovereign and `Parent` accounts) and balances below 0.01 XRT |
| Accounts | 2,818 |
| Total | 766,116.09 XRT (about 919,339 XRT with the bonus) |

Amounts in all files are in the smallest unit: 1 XRT = 10^9.

| File | Content |
|---|---|
| `snapshot-12268835/` | Raw sources: `parachain-balances.json`, `kah-balances.json`, `bsx.json` |
| `snapshot-12268835.json` | Merged result, `{ address: balance }`, addresses in Robonomics format (SS58 prefix 32) |
| `snapshot-12268835-mapped.json` | The same balances by H160 address, `[[address, amount], ...]` |
| `xrt_merkle_proofs.json` | Merkle root and a proof for every H160 address |

## Claim contract

- Network: Polkadot Asset Hub
- Contract: `0x76f21A0ee27bdA6370Fd96E136008d1384D9017F` (source: [airalab/xrt-claim-contracts](https://github.com/airalab/xrt-claim-contracts))
- XRT token: `0x0000002900000000000000000000000002200000`
- Merkle root: `0x7dce408b613d5bf1c77bc9c1a71eabfae379d93879aafcc0e76719132e2cf532`

The contract pays `amount + amount / 5` to the caller of `migrate(proof, amount)` when the proof matches the root.
The caller is the H160 address that `pallet_revive` derives from the Substrate account, so the dapp sends the claim
as a `revive.call` extrinsic.

## Rebuilding the snapshot

Install dependencies once with `npm install`. `<n>` is the snapshot block number.

1. **Fetch balances** at block `<n>` from the Robonomics Kusama parachain into the source directory `snapshot-<n>/`.
   Extra sources (e.g. balances on Kusama Asset Hub) are saved there as well.

   ```
   node snapshot.js <n> --out snapshot-<n>/parachain-balances.json
   ```

   Every `*.json` in `snapshot-<n>/` is either a full snapshot (`{ accounts: [...] }`, balance = free + reserved) or a
   plain `{ address: balance }` map.

2. **Add Basilisk balances** (`snapshot-bsx.csv`, columns `Account`, `Total_XRT`, ...). This writes
   `snapshot-<n>/bsx.json` as `{ address: total }`.

   ```
   node bsx.js snapshot-bsx.csv [snapshot-<n> ...]
   ```

3. **Merge** all sources of each `snapshot-<n>/` into `snapshot-<n>.json`. Addresses are re-encoded with SS58 prefix
   32, balances of the same address are summed, and service accounts as well as balances below 0.01 XRT are dropped.

   ```
   node convert.js [snapshot-<n> ...]
   ```

4. **Check** the result: `node service-accounts.js snapshot-<n>.json` must report `0 service accounts`;
   `node summary.js <full snapshot>.json` prints totals and top holders of a full snapshot.

5. **Map to H160** like `pallet_revive`, producing `snapshot-<n>-mapped.json`. Balances of accounts with the same H160
   are summed.

   ```
   node map.js snapshot-<n>.json
   ```

6. **Build the Merkle tree** and per-address proofs into `xrt_merkle_proofs.json`.

   ```
   node genmerkle.cjs snapshot-<n>-mapped.json
   ```

## Developing the dapp

The dapp is a static page in `dapp/` (Vite, plain JavaScript). It reads `xrt_merkle_proofs.json` from the repo root.

```
npm run dapp:dev     # local dev server
npm run dapp:build   # static site in dapp/dist
npm test             # calldata and proof checks
```

- **GitHub Pages:** pushing to `master` builds and deploys the page (`.github/workflows/pages.yml`). This needs
  Settings → Pages → Source set to "GitHub Actions" once.
- **IPFS:** publish the build with `ipfs add -r dapp/dist`. The CID changes with every change to the dapp or the
  proofs, so update the links above after publishing.
