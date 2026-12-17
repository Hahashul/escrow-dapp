// Deploys Escrow to the selected network and writes { address, abi } to web/src/contract.json.
//   npx hardhat run scripts/deploy.js                      (temporary in-memory chain: only exports the ABI)
//   npx hardhat node   then   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network sepolia    (needs SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY in your shell, never in a file)
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const escrow = await (await hre.ethers.getContractFactory("Escrow")).deploy();
  await escrow.waitForDeployment();
  const address = await escrow.getAddress();
  const abi = JSON.parse(escrow.interface.formatJson());
  const out = path.join(__dirname, "..", "web", "src", "contract.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ address, abi }, null, 2) + "\n");
  console.log(`Escrow deployed to ${address} on ${hre.network.name}; wrote ${path.relative(process.cwd(), out)}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
