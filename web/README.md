# Escrow web page

React + Vite + ethers v6. No backend. Talks to the contract in `src/contract.json` (`{address, abi}`).

## Run locally
1. In the repo root: `npx hardhat node` (keeps running)
2. In `web/`: `node dev-deploy.mjs` (deploys to the local node, rewrites `src/contract.json`; uses the node's unlocked account 0, no keys)
3. In `web/`: `npm install && npm run dev`, open http://127.0.0.1:5174, connect MetaMask on "Localhost 8545" (chain 31337)

No MetaMask? Open `http://127.0.0.1:5174/?mock=1&acct=0` (dev server only). It uses the Hardhat node's unlocked accounts. Switch account with `?acct=1` or `window.__switchAccount(1)` in the console.

## Sepolia
Deploy there, put the address and ABI in `src/contract.json`, switch MetaMask to Sepolia. Transactions then link to Etherscan.

`npm run build` makes the static site in `dist/`.
