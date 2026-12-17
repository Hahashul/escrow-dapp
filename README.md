# Buyer-Seller Escrow DApp

A smart contract that holds a buyer's ETH until the buyer confirms delivery. Many deals live in one contract.

## How a deal works

1. **Buyer** calls `createDeal(seller, amount, durationSeconds)`. Status: `Created`.
2. **Buyer** calls `deposit(id)` and sends exactly `amount` ETH. Status: `Funded`. The deadline starts now (`now + duration`).
3. Then one of:
   - `confirmDelivery(id)`: the money goes to the seller. Status: `Released`.
   - `refund(id)`: only after the deadline, the money goes back to the buyer. Status: `Refunded`.
   - `cancel(id)`: only before funding. Status: `Cancelled`.

Only the buyer can move money. The seller can never withdraw on their own, so a seller who does not deliver gets nothing and the buyer waits for the deadline to get a refund. Before funding, the `deadline` field holds the duration in seconds; after funding it is the Unix time.

Safety: state changes before ETH is sent, a reentrancy lock on both payouts, exact-amount deposits, no double deposit, release or refund.

## Run the tests

```bash
npm install
npx hardhat test          # 24 tests, includes a reentrancy attack contract
npx hardhat run scripts/deploy.js     # deploys on a temporary chain and writes web/src/contract.json
```

Compiling uses the `solc` package from npm, so nothing is downloaded at build time.

## Deploy in Remix / Sepolia

You need MetaMask with a little Sepolia ETH (get free test ETH from a Sepolia faucet; test ETH has no value).

1. Open <https://remix.ethereum.org>. Create `Escrow.sol` and paste in the whole of `contracts/Escrow.sol` (it has no imports).
2. **Solidity compiler** tab: pick version 0.8.20 or newer, click **Compile**.
3. **Deploy & run** tab: set **Environment** to *Injected Provider - MetaMask*, and switch MetaMask to the **Sepolia** network. Click **Deploy** and confirm in MetaMask.
4. Copy the deployed address (under *Deployed Contracts*). Check it on <https://sepolia.etherscan.io>.
5. To use it from the web app, put that address in `web/src/contract.json` (`"address"`). The `abi` there is already correct.
6. Try it in Remix: `createDeal(<seller address>, 1000000000000000, 3600)` (amount is in wei), then `deposit(0)` with *Value* set to the same amount in wei, then `confirmDelivery(0)`.

Deploying from the command line instead (optional): set `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` in your shell (never in a file or in git), then `npx hardhat run scripts/deploy.js --network sepolia`.

## Files

- `contracts/Escrow.sol`: the contract (the only file Remix needs).
- `contracts/test/Attacker.sol`: a malicious contract used by the tests only.
- `test/Escrow.test.js`: the tests.
- `scripts/deploy.js`: deploys and writes `web/src/contract.json` (`{address, abi}`).
- `web/`: the front end.
