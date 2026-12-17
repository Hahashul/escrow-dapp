# Setup Guide: Run the Escrow DApp on a New Laptop

Time needed: about 20 minutes. Everything here uses free test ETH. Never use real money.

## Part 0: What you need

1. **Windows, Mac or Linux** laptop with internet.
2. **Node.js 18 or newer** (LTS). Download from https://nodejs.org, install, then check in a terminal: `node -v`
3. **Git** (to copy the project): https://git-scm.com. Check with `git --version`. Skip this if you copy the project folder on a USB drive instead.
4. **Google Chrome** (or Brave/Edge) with the **MetaMask** extension: https://metamask.io/download
5. A code editor is optional (VS Code).

## Part 1: MetaMask wallet

1. Install the MetaMask extension and choose **Create a new wallet**.
2. Write the 12-word recovery phrase on paper and keep it private. **Never share it with anyone, never type it into any website or chat. Nobody legitimate will ever ask for it.**
3. Turn on test networks: MetaMask network list, then **Show test networks** (or "Custom" tab), then pick **Sepolia**.
4. Make a second account for the seller: click the account name, **Add account**. Copy its address (the 0x… text).

## Part 2: Free Sepolia test ETH

1. Copy your main account's address in MetaMask (on the Sepolia network).
2. Open a Sepolia faucet, for example https://cloud.google.com/application/web3/faucet/ethereum/sepolia, paste the address and request ETH (0.05 is enough).
3. Wait 1 to 2 minutes until MetaMask shows the balance.

If a faucet asks you to pay real money or to enter a recovery phrase, close it.

## Part 3: Get the project

With Git (once the code is on GitHub, replace the URL):
```bash
git clone <YOUR-REPOSITORY-URL> escrow-dapp
cd escrow-dapp
```
Or copy the `escrow-dapp` folder from a USB drive (skip the `node_modules` folder, it is rebuilt in the next step) and open a terminal inside it.

## Part 4: Install and test the contract

In the project folder:
```bash
npm install
npx hardhat test
```
Expected: **24 passing**. This checks that the contract works on a temporary local chain. No wallet or internet needed beyond the install.

## Part 5A: Deploy the contract with Remix (recommended, it is what the teacher sees)

1. Open https://remix.ethereum.org
2. Create a file `Escrow.sol` and paste in everything from `contracts/Escrow.sol`.
3. Left bar, **Solidity compiler**: choose version **0.8.20 or newer**, click **Compile** (green tick = good).
4. Left bar, **Deploy & run transactions**:
   - **Environment:** *Browser Extension* (older Remix: *Injected Provider - MetaMask*). Approve the MetaMask connection.
   - Check it shows **Sepolia (11155111)** and your ETH balance. If not, switch the network in MetaMask.
   - Make sure the contract picked is **Escrow**, **Value** is `0`, then click **Deploy** and confirm in MetaMask.
5. Under **Deployed Contracts** you now see Escrow with its address. Click the copy icon and **save the full address** (starts with 0x). Check it on https://sepolia.etherscan.io

## Part 5B: Run a deal inside Remix

Use the Escrow under **Deployed Contracts** (open it with the arrow).

1. **Value box = 0**, run `createDeal`:
   - `seller`: your second MetaMask account address
   - `amount`: `1000000000000000` (this is 0.001 ETH in wei)
   - `durationSeconds`: `3600`
   - Click **Transact**, confirm in MetaMask, wait until it is confirmed.
2. Run `getDeal` with `0` (click **Call**): the deal shows as Created.
3. Set the **Value** box to exactly `1000000000000000` **wei** (a 1 followed by 15 zeros, no extra digit), run `deposit` with `0`, confirm. Check `getDeal(0)`: Funded.
4. Set **Value** back to `0`. Run `confirmDelivery` with `0` from the buyer account. The seller gets the ETH.
5. Click each transaction hash in the Remix console or in MetaMask **Activity** to open it on Etherscan.

Common mistakes:
- *Deposit fails:* the deal was not created yet, the Value is not exactly the deal amount, or you are not the buyer account.
- *createDeal fails:* the seller address equals your own address, or Value is not 0.
- Always do the steps on the **Sepolia** network, not another network.

## Part 6: Run the web page

1. Put the deployed address into `web/src/contract.json`. Open the file and set it so the Sepolia entry is yours:
   ```json
   {
     "address": { "11155111": "0xYOUR_CONTRACT_ADDRESS" },
     "abi": [ ... keep the abi as it is ... ]
   }
   ```
   (If the file currently has an `address` with `31337` and `11155111`, just replace the `11155111` address and leave everything else.)
2. Start the page:
   ```bash
   cd web
   npm install
   npm run dev
   ```
3. Open the address the terminal prints (normally http://localhost:5173 or similar).
4. In MetaMask (Sepolia network), click **Connect** on the page. Create a deal, deposit, confirm delivery. Switch MetaMask to the seller account to see the seller's view (no withdraw button).

Stop the page with Ctrl+C in the terminal.

## Part 7 (optional): Deploy from the command line instead of Remix

Never save a private key in a file or in git. Set it only for the current terminal session.

Mac/Linux:
```bash
export SEPOLIA_RPC_URL="<your Sepolia RPC URL from Alchemy or Infura>"
export DEPLOYER_PRIVATE_KEY="<your test wallet private key>"
npx hardhat run scripts/deploy.js --network sepolia
```
Windows PowerShell:
```powershell
$env:SEPOLIA_RPC_URL="<your Sepolia RPC URL>"
$env:DEPLOYER_PRIVATE_KEY="<your test wallet private key>"
npx hardhat run scripts/deploy.js --network sepolia
```
Use a wallet that only holds test ETH. Remix (Part 5A) is easier and needs no key.

## Part 8 (optional): Practice on a local fake chain

1. Terminal 1: `npx hardhat node` (keeps running, prints test accounts with fake ETH).
2. In MetaMask add network: RPC `http://127.0.0.1:8545`, chain ID `31337`, symbol ETH. Import one of the printed test accounts by its private key. These keys are public, so use them only for this fake local network.
3. Terminal 2: `npx hardhat run scripts/deploy.js --network localhost`, then run the web page as in Part 6.

Note: `deploy.js` overwrites `web/src/contract.json` with the local address. Afterwards put your Sepolia address back (Part 6) before using Sepolia again.

The local chain forgets everything when you stop it. If MetaMask shows a nonce error after a restart: MetaMask Settings, Advanced, **Clear activity tab data**.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `node` or `npm` not found | Install Node.js, close and reopen the terminal |
| `npm install` fails | Check the internet connection, retry; delete `node_modules` and retry |
| Remix shows 0 ETH balance | You are on the wrong network, switch MetaMask to Sepolia |
| Page says "Contract not found" or "not deployed on this network" | The address in `web/src/contract.json` is missing for the network you are on |
| Page shows no wallet | Open it in a browser that has MetaMask installed |
| MetaMask shows "Interaction failed" | Read the reason on the Etherscan page of that transaction; usually the wrong amount or the wrong account |
| Faucet gives nothing | Wait a few minutes, try another Sepolia faucet |

## Safety rules

- Recovery phrase and private keys stay secret. Never paste them into a website, chat or the project.
- Test ETH has no value; never send real ETH while testing.
- Do not commit `.env` files or keys to GitHub.
