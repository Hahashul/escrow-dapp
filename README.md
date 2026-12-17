# Trustless Buyer–Seller Escrow on Ethereum

A smart contract holds the buyer's ETH until the buyer confirms delivery, with a React app to use it. Live on the Sepolia test network.

![Solidity](https://img.shields.io/badge/Solidity-363636?logo=solidity&logoColor=white)
![Hardhat](https://img.shields.io/badge/Hardhat-F7DF1E?logo=ethereum&logoColor=black)
![React](https://img.shields.io/badge/React_18-20232A?logo=react)
![Sepolia](https://img.shields.io/badge/network-Sepolia-627EEA)
![Tests](https://img.shields.io/badge/tests-24_passing-2ea44f)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

![The Escrow web app on the Sepolia test network](docs/screenshots/01-empty-state.png)

## The problem

Online deals between strangers have a trust gap. If the buyer pays first, the seller can vanish. If the seller ships first, the buyer can refuse to pay. An escrow contract closes the gap: the money sits in code that neither side can bend.

## Screenshots

| | |
|---|---|
| **Create a deal**<br>![A new deal in the Created state](docs/screenshots/02-deal-created.png) | **Deposit**<br>![A funded deal with a countdown to the deadline](docs/screenshots/03-deal-funded.png) |
| **Confirm delivery**<br>![A released deal, ETH paid to the seller](docs/screenshots/04-deal-released.png) | **Wrong network**<br>![Notice asking the user to switch to Sepolia](docs/screenshots/05-wrong-network.png) |
| **On a phone (390px)**<br>![The app at phone width](docs/screenshots/06-mobile-390px.png) | **On Etherscan**<br>![The release transaction on Sepolia Etherscan](docs/screenshots/07-sepolia-etherscan-tx.png) |

## How it works

Many deals live in one contract. Each deal moves through these states:

| Step | Who | Call | Status after |
|---|---|---|---|
| Create | Buyer | `createDeal(seller, amount, durationSeconds)` | `Created` |
| Deposit | Buyer | `deposit(id)` with exactly `amount` ETH | `Funded` (deadline starts) |
| Release | Buyer | `confirmDelivery(id)` | `Released`, ETH goes to the seller |
| Refund | Buyer | `refund(id)`, only after the deadline | `Refunded`, ETH returns to the buyer |
| Cancel | Buyer | `cancel(id)`, only before funding | `Cancelled` |

```mermaid
stateDiagram-v2
    [*] --> Created: createDeal
    Created --> Funded: deposit (exact amount)
    Created --> Cancelled: cancel
    Funded --> Released: confirmDelivery
    Funded --> Refunded: refund (after deadline)
```

Only the buyer can move money. A seller who does not deliver gets nothing, and the buyer gets a refund once the deadline passes.

## Features

- Several deals in one contract, each with its own seller, amount and deadline.
- Web app with a four-step rail (Create, Deposit, Deliver, Release) on every deal.
- Live deadline countdown, and a "Locked" figure for ETH currently held.
- "As buyer" and "As seller" views of your deals.
- Plain-English error messages, and a notice when your wallet is on the wrong network.
- Works at phone width.

## Security measures

- **Reentrancy lock** on both payouts, tested with an attacker contract.
- **Checks-effects-interactions:** state changes before any ETH is sent.
- **Exact deposit:** the amount sent must equal the deal amount.
- **Buyer-only:** only the buyer can deposit, release, refund or cancel.
- No double deposit, release or refund.

## Honest limits

- **No dispute judge.** If the buyer and seller disagree, there is no arbiter. The buyer can withhold release, and the seller can only wait.
- **ETH only.** No ERC-20 tokens.
- **Not audited.** A learning and portfolio project, run on a test network. Do not use it with real funds.

## Live on Sepolia

Contract: [`0x4d7bfe62b8A80E9340301F56D977c45269693115`](https://sepolia.etherscan.io/address/0x4d7bfe62b8A80E9340301F56D977c45269693115)

A full deal run on it:

- [Create deal](https://sepolia.etherscan.io/tx/0xc49addbc4e45e4e513e14e2ccc3befb17fbff0805ef2c8e278f08ab3df8b528d)
- [Deposit](https://sepolia.etherscan.io/tx/0xffc4989f20f8bcd7c5d4c0d2368680af7cfb92fecc846aaa88344de824948510)
- [Release to seller](https://sepolia.etherscan.io/tx/0x38886245a281d1f3ba3fb1a4830448d5329f7954c5b84020520c48f4aac221d2)

## Tech stack

- **Contract:** Solidity 0.8, compiled with `solc` from npm.
- **Tests and tooling:** Hardhat, ethers v6.
- **Web app:** React 18, Vite 5, ethers v6, lucide-react. No backend: the app talks to the wallet directly.

## Quick start

```bash
npm install
npx hardhat test          # 24 tests, includes a reentrancy attack contract
```

Run the web app against a local chain:

```bash
npx hardhat node                  # terminal 1: local chain on 127.0.0.1:8545
node web/dev-deploy.mjs           # terminal 2: deploy and write the local address
cd web && npm install && npm run dev
```

Open the printed URL and connect a wallet on Sepolia. For a quick look with no wallet extension, add `?mock=1` to the URL. That is a dev-only wallet that talks to the local chain and is not included in production builds.

Compiling uses the `solc` package from npm, so nothing is downloaded at build time.

## Deploy in Remix / Sepolia

You need MetaMask with a little Sepolia ETH (get free test ETH from a Sepolia faucet; test ETH has no value).

1. Open <https://remix.ethereum.org>. Create `Escrow.sol` and paste in the whole of `contracts/Escrow.sol` (it has no imports).
2. **Solidity compiler** tab: pick version 0.8.20 or newer, click **Compile**.
3. **Deploy & run** tab: set **Environment** to *Injected Provider - MetaMask*, and switch MetaMask to the **Sepolia** network. Click **Deploy** and confirm in MetaMask.
4. Copy the deployed address (under *Deployed Contracts*). Check it on <https://sepolia.etherscan.io>.
5. To use it from the web app, put that address in `web/src/contract.json` under `address."11155111"`. The `abi` there is already correct.
6. Try it in Remix: `createDeal(<seller address>, 1000000000000000, 3600)` (amount is in wei), then `deposit(0)` with *Value* set to the same amount in wei, then `confirmDelivery(0)`.

Deploying from the command line instead (optional): set `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` in your shell (never in a file or in git), then `npx hardhat run scripts/deploy.js --network sepolia`.

## Project structure

```
contracts/Escrow.sol          the contract (the only file Remix needs)
contracts/test/Attacker.sol   malicious contract, used by tests only
test/Escrow.test.js           24 tests
scripts/deploy.js             deploy script
web/                          React front end
docs/                         report, setup guide, screenshots
```

## More docs

- [Project report context](docs/Escrow_DApp_Report_Context.md)
- [Setup guide](docs/Escrow_DApp_Setup_Guide.md)

## Future work

- An arbiter role to settle disputes.
- ERC-20 token deals.
- Partial release for milestone-based deals.
- A contract audit before any mainnet use.

## Licence

[MIT](LICENSE)
