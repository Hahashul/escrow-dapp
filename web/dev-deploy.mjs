// Dev only: deploys Escrow to the local Hardhat node using its unlocked account 0, writes src/contract.json
import { ethers } from 'ethers'
import fs from 'node:fs'
const art = JSON.parse(fs.readFileSync('../artifacts/contracts/Escrow.sol/Escrow.json', 'utf8'))
const p = new ethers.JsonRpcProvider('http://127.0.0.1:8545')
const signer = await p.getSigner(0)
const c = await new ethers.ContractFactory(art.abi, art.bytecode, signer).deploy()
await c.waitForDeployment()
const address = await c.getAddress()
const old = JSON.parse(fs.readFileSync('src/contract.json', 'utf8'))
const map = typeof old.address === 'object' ? old.address : {}
map['31337'] = address // keeps other chains (Sepolia) untouched
fs.writeFileSync('src/contract.json', JSON.stringify({ address: map, abi: art.abi }, null, 2))
console.log('deployed', address)
