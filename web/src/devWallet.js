// Dev-only stand-in for MetaMask (loaded with ?mock=1 on the dev server). It talks to a local Hardhat node,
// whose accounts are unlocked, so no private keys live here. ?acct=N picks the account; window.__switchAccount(n) changes it.
const RPC = 'http://127.0.0.1:8545'
let accounts = []
let current = Number(new URLSearchParams(location.search).get('acct') || 0)
let connected = false
const listeners = {}

async function rpc(method, params = []) {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }) })
  const j = await r.json()
  if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; e.data = j.error.data; throw e }
  return j.result
}
const fakeChain = new URLSearchParams(location.search).get('chain')
async function load() { if (!accounts.length) accounts = await rpc('eth_accounts') }

window.ethereum = {
  isMock: true,
  request: async ({ method, params }) => {
    if (method === 'eth_chainId' && fakeChain) return '0x' + Number(fakeChain).toString(16) // ?chain=1 simulates a wrong network
    if (method === 'eth_requestAccounts') { await load(); connected = true; return [accounts[current]] }
    if (method === 'eth_accounts') { await load(); return connected ? [accounts[current]] : [] }
    if (method === 'wallet_switchEthereumChain') return null
    return rpc(method, params)
  },
  on: (ev, fn) => { (listeners[ev] ||= []).push(fn) },
  removeListener: (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn) },
}
window.__switchAccount = async (i) => { await load(); current = i; (listeners.accountsChanged || []).forEach((f) => f([accounts[i]])) }
