# Robonomics Kusama balance snapshot

## Pipeline

Install dependencies once with `npm install`. `<n>` is the snapshot block number.

1. **Fetch balances** at block `<n>` from the Robonomics Kusama parachain and put the result into the source directory `snapshot-<n>/`. Extra sources (e.g. balances on Kusama Asset Hub) are saved there as well.

   ```
   node snapshot.js <n> --out snapshot-<n>/parachain-balances.json
   ```

   Every `*.json` in `snapshot-<n>/` is either a full snapshot (`{ accounts: [...] }`, balance = free + reserved) or a plain `{ address: balance }` map.

2. **Add Basilisk balances** (`snapshot-bsx.csv`, columns `Account`, `Total_XRT`, ...). This writes `snapshot-<n>/bsx.json` as `{ address: total }`.

   ```
   node bsx.js snapshot-bsx.csv [snapshot-<n> ...]
   ```

3. **Merge** all sources of each `snapshot-<n>/` into `snapshot-<n>.json`. Addresses are re-encoded with SS58 prefix 32, balances of the same address are summed, and service accounts (pallet, parachain sovereign `para`/`sibl` and `Parent` accounts) as well as balances below 0.01 XRT are dropped.

   ```
   node convert.js [snapshot-<n> ...]
   ```

4. **Check** the result: `node service-accounts.js snapshot-<n>.json` must report `0 service accounts`; `node summary.js <full snapshot>.json` prints totals and top holders of a full snapshot.

5. **Map to H160** like `pallet_revive`, producing `snapshot-<n>-mapped.json` (`[[address, amount], ...]`; balances of accounts with the same H160 are summed).

   ```
   node map.js snapshot-<n>.json
   ```

6. **Build the Merkle tree** and per-address proofs into `xrt_merkle_proofs.json`.

   ```
   node genmerkle.cjs snapshot-<n>-mapped.json
   ```

## Example output of `snapshot.js`

```
Fetching accounts at block #12268835 (0x1eccd6bc65e97cd797ac8c92d064a5b73bf3d50f777db1df4d96b3a90ce6173b)
3906 accounts Saved snapshots/12268835.json

=== Balance snapshot summary ===
Chain:            Robonomics Kusama
Block:            #12268835 (0x1eccd6bc65e97cd797ac8c92d064a5b73bf3d50f777db1df4d96b3a90ce6173b)
Block time:       2026-09-28T19:48:12.000Z
Accounts:         3906 (non-zero: 3474)
Sum free:         783,007.3800 XRT
Sum reserved:     253.15 XRT
Sum frozen:       46,723.8894 XRT
Sum total:        783,260.5300 XRT
Total issuance:   783,260.5300 XRT
Median balance:   1.61 XRT

Top 10 holders:
   1. 4E1Eji5sy5PSaKHenKJmTLw6RSgpthqAi23oBTAsce5cLd2X          186,324.6045 XRT  23.79%
   2. 4FyEwQB89u3AojYvdv73miYHKuxeyKbS6wf9srX84AuFjvQt           99,178.9801 XRT  12.66%
   3. 4GbnSa33kX7HgeWSRFAg8fERHvz1SpxGCFhodHiDp1Au289t           33,903.4864 XRT  4.33%
   4. 4FKP4GH7was4EyvQLGfjpqqpSUbVS8N9YmaXv6haoMuZVfL2           28,459.5130 XRT  3.63%
   5. 4EoS5sTgv4dDKZVCbRMu7JtKFqxLEWFfG3DFRLykJD4YZwRm           22,668.6087 XRT  2.89%
   6. 4HFwQwkthz3MsjSt2gVwSizoVYNjFSk6btz3eXhpUn9nofM9           21,286.8153 XRT  2.72%
   7. 4CWTyeB1C6WRgSPJ2DLWrZHtqMRnoEPhLMWdE742uKZKupvK           13,889.6245 XRT  1.77%
   8. 4CvtoSt3yC9Gu5tyvhsWoHbXoJgdrcCc9D5T8dsN5ktCT9hU           13,692.0837 XRT  1.75%
   9. 4EyDkBo9fMn2KAFduFh38qNtGEH8WcTggQLwF3CocEqbKUon           12,473.5202 XRT  1.59%
  10. 4HoVN1uxYvwUdkuaBRuJnwLM2v6VRjDaM174PmgNo7JEWGir           10,848.9752 XRT  1.39% 

Service accounts:
  sibling    20900          4EoS5sU7RDXaKipEUvJCNkaKLoWFA94oicgF5cpgBoV1U9vR         49 XRT
  parachain  2048           4EjTamxjRE8hNwo9Z1LFtxhXvpTYTw1R4YHKevXeb9cGCbQa          5 XRT
  sibling    2090           4EoS5sTgv4dDKZVCbRMu7JtKFqxLEWFfG3DFRLykJD4YZwRm  22,668.61 XRT
  sibling    2012           4EoS5sUJafknFho73VnmF3NS1yjUyFGhiDbR8C7GeEzXM8SH          1 XRT
  sibling    1000           4EoS5sULywt6Ufde1YrzoZuT63Ch1a9CbSPE9BE28nwqyES9          6 XRT
  sibling    2023           4EoS5sULnWMmy1zz5R3mN4QD5w24ZDY3o32T4rvT9UNBqiZV   9,904.36 XRT
```
