import { ApiPromise, WsProvider } from '@polkadot/api';
import { encodeAddress } from '@polkadot/util-crypto';
import { formatBalance } from '../lib.js';
import proofsUrl from '../xrt_merkle_proofs.json?url';
import { CONTRACT, WS, XRT_DECIMALS, entryFor, hasClaimed, payout, prepareClaim, send } from './claim.js';

// Every wallet below exposes the same window.injectedWeb3 interface. Wallets not listed still work, under their own key.
const WALLETS = {
  'polkadot-js': ['Polkadot.js', 'https://polkadot.js.org/extension/'],
  talisman: ['Talisman', 'https://talisman.xyz/download'],
  'subwallet-js': ['SubWallet', 'https://www.subwallet.app/download.html'],
  nova: ['Nova Wallet', 'https://novawallet.io/'],
  'fearless-wallet': ['Fearless', 'https://fearlesswallet.io/'],
  enkrypt: ['Enkrypt', 'https://www.enkrypt.com/'],
  polkagate: ['PolkaGate', 'https://polkagate.xyz/'],
};

// Nova's in-app browser injects itself under the polkadot-js key
const walletName = (key) =>
  key === 'polkadot-js' && window.walletExtension?.isNovaWallet ? 'Nova Wallet' : (WALLETS[key]?.[0] ?? key);

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const say = (text) => ($('status').textContent = text);
const xrt = (v) => formatBalance(v, XRT_DECIMALS, 'XRT');

let chain;
const load = () =>
  (chain ??= Promise.all([
    ApiPromise.create({ provider: new WsProvider(WS) }),
    fetch(proofsUrl).then((r) => {
      if (!r.ok) throw new Error(`Cannot load proofs (HTTP ${r.status})`);
      return r.json();
    }),
  ]).catch((e) => {
    chain = undefined;
    throw e;
  }));

$('contract').textContent = CONTRACT;

$('connect').onclick = () => {
  const keys = Object.keys(window.injectedWeb3 ?? {});
  if (!keys.length) {
    say('No Polkadot wallet found in this browser. Install one and reload the page:');
    $('wallets').replaceChildren(
      ...Object.values(WALLETS).map(([name, url]) =>
        el('li', {}, el('a', { href: url, target: '_blank', rel: 'noopener', textContent: name })),
      ),
    );
    return;
  }
  say('Choose a wallet:');
  $('wallets').replaceChildren(
    ...keys.map((key) => el('li', {}, el('button', { type: 'button', textContent: walletName(key), onclick: () => connect(key) }))),
  );
  if (keys.length === 1) connect(keys[0]);
};

async function connect(key) {
  try {
    say(`Connecting to ${walletName(key)}…`);
    const wallet = await window.injectedWeb3[key].enable('XRT claim');
    // Ethereum accounts cannot sign the Substrate extrinsic, and none is in the snapshot
    const accounts = (await wallet.accounts.get()).filter((a) => a.type !== 'ethereum');
    say('Loading snapshot and connecting to Polkadot Asset Hub…');
    const [api, { proofs }] = await load();
    say(accounts.length ? `${walletName(key)}: ${accounts.length} account(s).` : `${walletName(key)} shared no Polkadot accounts with this page.`);
    $('accounts').replaceChildren(...accounts.map((a) => accountRow(api, proofs, wallet.signer, a)));
  } catch (e) {
    say(`Could not connect: ${e.message}`);
  }
}

function accountRow(api, proofs, signer, { address, name }) {
  const state = el('div');
  const show = (kind, ...content) => {
    state.className = `state ${kind}`;
    state.replaceChildren(...content);
  };
  const row = el(
    'li',
    {},
    el('div', { className: 'found-address' }, el('span', { textContent: `${name ?? 'Account'} ` }), encodeAddress(address, 0)),
  );
  const entry = entryFor(proofs, address);
  if (!entry) {
    show('not-found', 'Not eligible: this account is not in the snapshot.');
    row.append(state);
    return row;
  }
  const total = xrt(payout(entry.amount));
  const button = el('button', { type: 'button', className: 'btn-accept', textContent: `Claim ${total}`, hidden: true });
  row.append(
    el(
      'div',
      { className: 'compensation-card' },
      el('div', { className: 'comp-label', textContent: 'XRT balance at snapshot' }),
      el('div', { className: 'comp-amount', textContent: xrt(entry.amount) }),
      el(
        'div',
        { className: 'comp-bonus' },
        el('span', { className: 'bonus-badge', textContent: '+20%' }),
        'Claim bonus — you will receive',
        el('strong', { textContent: total }),
      ),
    ),
    button,
    state,
  );
  button.onclick = async () => {
    button.disabled = true;
    try {
      show('claim-processing', 'Checking the claim…');
      const { tx, error } = await prepareClaim(api, address, entry);
      if (error) {
        show('not-found', `⚠ ${error}`);
        button.disabled = false;
        return;
      }
      show('claim-processing', 'Confirm the transaction in your wallet…');
      const hash = await send(api, tx, address, signer);
      button.remove();
      show(
        'claim-success',
        `Claimed ${total}. `,
        el('a', { href: `https://assethub-polkadot.subscan.io/extrinsic/${hash}`, target: '_blank', rel: 'noopener', textContent: 'View transaction' }),
      );
    } catch (e) {
      show('not-found', `⚠ ${e.message}`);
      button.disabled = false;
    }
  };
  show('loading', 'Checking…');
  hasClaimed(api, address).then(
    (claimed) => {
      show(claimed ? 'claim-success' : '', ...(claimed ? ['This account has already claimed.'] : []));
      button.hidden = claimed;
    },
    (e) => show('not-found', `⚠ Could not check this account: ${e.message}`),
  );
  return row;
}
