const {StandardMerkleTree} = require('@openzeppelin/merkle-tree');
const fs = require('fs');

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: node genmerkle.cjs snapshot-*-mapped.json');
  process.exit(1);
}

const snapshot = JSON.parse(fs.readFileSync(args[0]));
const tree = StandardMerkleTree.of(snapshot, ["address", "uint256"]);

const proofs = {"root": tree.root, "proofs": {}};
for (const [i, v] of tree.entries()) {
    proofs["proofs"][v[0]] = { "amount": v[1], "proof": tree.getProof(i) };
}
fs.writeFileSync('xrt_merkle_proofs.json', JSON.stringify(proofs, null, 2));
console.log('Proofs saved');
