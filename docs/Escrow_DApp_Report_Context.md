# Project Context for the Report

## Main title

**Trustless Buyer–Seller Escrow on Ethereum: A Smart-Contract DApp**

Other title options:
- Blockchain-Based Escrow System Using Solidity, MetaMask and Sepolia
- Decentralised Escrow for Safe Online Payments: Smart Contract and Web Interface

Subtitle for the cover page: *Design, implementation, testing and deployment on the Ethereum Sepolia test network*

---

## 1. Abstract (ready to paste)

When a buyer and a seller who do not know each other trade online, one of them has to trust the other first. If the buyer pays first, the seller may never deliver. If the seller delivers first, the buyer may never pay. Banks and marketplaces solve this with an escrow service, but that needs a trusted middleman who charges fees and can make mistakes or be corrupted.

This project replaces that middleman with a smart contract on the Ethereum blockchain. The buyer deposits ETH into the contract. The money is locked and neither side can touch it freely. The seller delivers the goods or service off-chain. When the buyer confirms delivery, the contract sends the ETH to the seller. If the buyer never confirms, the buyer can take the ETH back after a deadline. The seller can never withdraw alone.

The contract is written in Solidity, tested with 24 automated tests (including four reentrancy attacks), deployed on the public Sepolia test network, and used through a web page built with React and ethers.js that connects to MetaMask. Every step is visible on the Etherscan blockchain explorer.

**Keywords:** blockchain, Ethereum, smart contract, Solidity, escrow, MetaMask, DApp, Sepolia, trustless payment.

---

## 2. Problem statement

- Online buyers and sellers often have no reason to trust each other.
- A traditional escrow agent (bank, platform) is a single point of trust: it costs money, can be slow, and can fail or cheat.
- Goal: a payment holder that **no person controls**, where the rules are fixed in code and everyone can inspect them.

## 3. Objectives

1. Lock the buyer's ETH in a contract until delivery is confirmed.
2. Make sure the seller can never withdraw money by themselves.
3. Give the buyer a safe exit (refund after a deadline) if the seller does not deliver.
4. Protect the contract against common attacks (reentrancy, wrong amounts, double payout).
5. Provide a simple web page so a non-technical user can run a deal.
6. Prove it works on a public blockchain, with transactions visible on an explorer.

## 4. How it works (plain words)

| Step | Who | What happens | Deal status |
|------|-----|--------------|-------------|
| 1. Create | Buyer | Names the seller, the amount and a time limit | Created |
| 2. Deposit | Buyer | Sends exactly the agreed ETH to the contract. The deadline clock starts | Funded |
| 3. Deliver | Seller | Delivers the goods or service outside the blockchain | Funded |
| 4a. Confirm | Buyer | Confirms delivery, the contract pays the seller | Released |
| 4b. Refund | Buyer | Only after the deadline, takes the ETH back | Refunded |
| 4c. Cancel | Buyer | Only before funding, closes the deal | Cancelled |

Flow diagram (Mermaid, can be pasted into a Mermaid renderer or redrawn in Word):

```mermaid
flowchart LR
  A[Buyer creates deal] --> B[Buyer deposits ETH]
  B --> C{Seller delivers off-chain}
  C -->|Buyer confirms| D[Contract pays seller: Released]
  C -->|Deadline passes, buyer asks| E[Contract returns ETH: Refunded]
  A -->|Before deposit| F[Cancelled]
```

## 5. Technology used

| Part | Tool | Why |
|------|------|-----|
| Smart contract | Solidity 0.8.x (single file, no imports) | Standard language for Ethereum contracts; built-in overflow checks |
| Online IDE | Remix IDE | Compile and deploy from the browser |
| Wallet | MetaMask | Signs transactions, holds the keys |
| Test network | Ethereum Sepolia | Public network with free test ETH; same behaviour as mainnet |
| Explorer | Etherscan (Sepolia) | Shows every transaction publicly |
| Testing | Hardhat, Mocha/Chai, ethers.js | Automated tests on a local chain |
| Web page | React 18, Vite, ethers.js v6 | Simple interface that talks to MetaMask |

## 6. Smart contract design

File: `contracts/Escrow.sol`. One contract holds many deals.

**Data**
- `Deal` struct: `buyer`, `seller`, `amount`, `deadline`, `status`.
- `Status` enum: Created, Funded, Released, Refunded, Cancelled.
- `mapping(uint256 => Deal) deals` and a counter `dealCount`.

**Functions**
| Function | Who can call | Rule |
|----------|-------------|------|
| `createDeal(seller, amount, durationSeconds)` | Anyone (becomes the buyer) | Seller not zero address, seller not the buyer, amount and duration above zero |
| `deposit(id)` (payable) | Buyer only | Status must be Created; the ETH sent must equal the amount exactly |
| `confirmDelivery(id)` | Buyer only | Status must be Funded; pays the seller |
| `refund(id)` | Buyer only | Status must be Funded and the deadline must have passed |
| `cancel(id)` | Buyer only | Only while Created (before funding) |
| `getDeal(id)` | Anyone (read only) | Returns the deal |

**Events** (they make the history visible on Etherscan): `DealCreated`, `Deposited`, `Released`, `Refunded`, `Cancelled`.

**Security measures**
- *Checks-effects-interactions:* the status is changed before any ETH is sent.
- *Reentrancy lock* (`nonReentrant`) on both payout functions.
- *Exact amount* on deposit, so no partial or excess funding.
- *Only the buyer* can deposit, release, refund or cancel. The seller has no function that moves money.
- *No double payout:* once Released, Refunded or Cancelled, the deal cannot be used again.
- No `receive` or fallback function, so ETH cannot be sent to the contract by accident.

**Known limits (be honest in the report)**
- No dispute judge. If buyer and seller disagree, the buyer decides. The seller's protection is reputation or an outside agreement. A future version could add an arbiter.
- The buyer chooses the deadline, so a very long deadline only delays the buyer's own refund.
- A seller that is a contract which refuses ETH would make `confirmDelivery` fail. The buyer is not stuck, because they can still refund after the deadline.
- ETH only (no tokens like USDT) in this version.

## 7. Web interface

Built with React, Vite and ethers.js v6 (folder `web/`).

- Dark theme: black background, white text, one green accent.
- Connect with MetaMask; shows the network and balance.
- **Create deal** form (seller address, amount, deadline).
- **My deals** with tabs *As buyer* and *As seller*, a progress bar per deal (Create, Deposit, Deliver, Release) and the buttons that fit the user's role: Deposit, Confirm delivery, Refund (with countdown), Cancel.
- The seller sees only a waiting message, never a withdraw button.
- A "Locked in escrow" figure, summed from the funded deals.
- Clear messages for wrong network, no wallet, rejected transactions and contract errors.
- On Sepolia, every confirmed transaction links to Etherscan.

## 8. Testing

- **24 automated Hardhat tests, all passing**, on a local test chain. They cover: creating deals (including bad inputs), exact-amount deposit, release to the seller, refund only after the deadline, cancel only before funding, only-buyer rules, the seller being unable to withdraw, no double release or refund, and **four reentrancy attacks** using a malicious contract (`Attacker.sol`) that all fail.
- **Independent code review** found no critical bug; six smaller issues in the web page were fixed (refund countdown now follows chain time, tiny amounts display correctly, error texts, and others).
- **Live test on Sepolia** (real public test network).

Run the tests: `npx hardhat test`.

## 9. Deployment and live results

- Network: Ethereum **Sepolia** (chain ID 11155111).
- Contract address: `0x4d7bfe62b8A80E9340301F56D977c45269693115`
- Deployed from Remix IDE with MetaMask (Environment: Browser Extension / Injected Provider).
- Live run of Deal 0 (amount 0.001 ETH):

| Step | Result | Transaction |
|------|--------|-------------|
| Create deal | Deal 0 created | https://sepolia.etherscan.io/tx/0xc49addbc4e45e4e513e14e2ccc3befb17fbff0805ef2c8e278f08ab3df8b528d |
| Deposit | Contract balance 0 → 0.001 ETH, status Funded | https://sepolia.etherscan.io/tx/0xffc4989f20f8bcd7c5d4c0d2368680af7cfb92fecc846aaa88344de824948510 |
| Confirm delivery | Seller received 0.001 ETH, contract back to 0, status Released | https://sepolia.etherscan.io/tx/0x38886245a281d1f3ba3fb1a4830448d5329f7954c5b84020520c48f4aac221d2 |

Contract page: https://sepolia.etherscan.io/address/0x4d7bfe62b8A80E9340301F56D977c45269693115

Lessons from the live run (good for a "challenges" section):
- Three early deposits failed because the `createDeal` step had not been done yet (the deal did not exist). Failed transactions return the ETH and only cost gas.
- A deposit also fails if the amount differs by even one digit from the deal amount (the contract demands the exact value). This is a safety feature.

## 10. Demo checklist (matches the teacher's list)

1. Buyer creates a deal. ✔
2. Buyer deposits test ETH. ✔
3. Contract balance increases. ✔ (0 → 0.001 ETH)
4. Seller cannot withdraw directly. ✔ (no seller function exists; the web page shows the seller only a waiting message)
5. Buyer confirms delivery. ✔
6. Seller receives the ETH. ✔
7. Transaction visible on a blockchain explorer. ✔ (Etherscan links above)

## 11. Project structure

```
escrow-dapp/
  contracts/Escrow.sol          the contract (only file Remix needs)
  contracts/test/Attacker.sol   malicious contract used only in tests
  test/Escrow.test.js           24 tests
  scripts/deploy.js             deploy script, writes web/src/contract.json
  hardhat.config.js             Hardhat settings (Sepolia only if env vars are set)
  web/                          React + Vite web page
    src/App.jsx  lib.js  styles.css  contract.json
```

## 12. Future work

- Arbiter or dispute resolution (a third party can decide).
- Support for ERC-20 tokens such as USDT.
- Partial releases and milestones for bigger jobs.
- Fee for the platform, deal expiry notifications, a deal history search.
- A security audit before any use with real money.
- Host the web page publicly (for example Vercel) instead of running it on a laptop.

## 13. Conclusion (ready to paste)

The project shows that a smart contract can replace an escrow middleman for simple trades. The buyer's money is locked by code, the seller cannot withdraw alone, and the buyer has a safe refund path. The contract passed all 24 tests, including attack simulations, and a full deal was completed on the public Sepolia network with every transaction visible on Etherscan. The main limit is that there is no dispute judge, which is the first thing to add in future work.

## 14. Viva questions and short answers

- **What is an escrow?** A neutral holder keeps the money until both sides do their part.
- **Why a smart contract?** No one controls it, the rules are public and cannot be changed after deployment.
- **Why can the seller not withdraw?** The contract has no function that lets the seller pull money. Only `confirmDelivery`, called by the buyer, pays the seller.
- **What if the seller never delivers?** After the deadline the buyer calls `refund` and gets the ETH back.
- **What if the buyer never confirms?** The seller has no on-chain remedy in this version. That is the main limit, and an arbiter would fix it.
- **What is reentrancy?** A malicious receiver calls back into the contract while it is still paying, to be paid twice. We stop it by changing the status first and with a lock.
- **Why Sepolia?** It is a free public test network that behaves like real Ethereum.
- **What is gas?** The fee paid to the network for each transaction.
- **What is Remix and MetaMask for?** Remix compiles and deploys the contract. MetaMask holds the keys and signs transactions.
- **What is the ABI?** The list of the contract's functions, so the web page knows how to call it.
