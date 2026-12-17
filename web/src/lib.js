import { BrowserProvider, Contract, formatEther, getAddress, isAddress, parseEther } from 'ethers'
import deployed from './contract.json'

export const STATUS = ['Created', 'Funded', 'Released', 'Refunded', 'Cancelled']
export const NETWORKS = {
  31337: { name: 'Local dev network', explorer: null }, // dev and mock testing only, not offered to users
  11155111: { name: 'Sepolia', explorer: 'https://sepolia.etherscan.io' },
}
// contract.json address: one string (any network) or {chainId: address}
export const addressFor = (chainId) => (typeof deployed.address === 'string' ? deployed.address : deployed.address?.[chainId] || null)
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '')
export const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase()
export const eth = (wei) => {
  const [i, f = ''] = formatEther(wei).split('.')
  const frac = f.slice(0, 6).replace(/0+$/, '')
  return frac ? `${i}.${frac}` : wei > 0n && i === '0' ? '<0.000001' : i
}

export function parseAmount(text) {
  try {
    const v = parseEther(text.trim())
    return v > 0n ? v : null
  } catch { return null }
}
export const validSeller = (t) => isAddress(t.trim())
export const normalize = (t) => getAddress(t.trim().toLowerCase())

export const getBrowserProvider = () => (window.ethereum ? new BrowserProvider(window.ethereum, 'any') : null)
export const contractFor = (runner, chainId) => new Contract(addressFor(chainId), deployed.abi, runner)

export async function loadDeals(provider, chainId) {
  const c = contractFor(provider, chainId)
  const count = Number(await c.dealCount())
  const out = []
  for (let id = 0; id <= count; id++) { // ids may start at 0 or 1; unknown ids revert and are skipped
    try {
      let r = await c.getDeal(id)
      if (r.length === 1 && typeof r[0] === 'object') r = r[0]
      if (/^0x0{40}$/i.test(r[0])) continue
      out.push({ id, buyer: r[0], seller: r[1], amount: r[2], deadline: Number(r[3]), status: Number(r[4]) })
    } catch { /* no deal with this id */ }
  }
  return out.sort((a, b) => b.id - a.id)
}

// Turn wallet and contract errors into a sentence a person can act on.
export function readable(e) {
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED') return 'You cancelled the request in your wallet.'
  const raw = [e?.reason, e?.revert?.args?.[0], e?.info?.error?.message, e?.error?.message, e?.shortMessage, e?.message].filter(Boolean).join(' | ')
  const rules = [
    [/insufficient funds/i, 'Your wallet does not have enough ETH for this amount plus network fees.'],
    [/deadline|not yet|too early|not expired/i, 'The deadline has not passed yet, so a refund is not possible.'],
    [/only (the )?buyer|not (the )?buyer|buyer only/i, 'Only the buyer of this deal can do that.'],
    [/only seller|not seller|not the seller/i, 'Only the seller of this deal can do that.'],
    [/above zero|zero/i, 'Amounts and durations must be above zero.'],
    [/exactly|msg\.value|incorrect value|exact/i, 'The deposit must equal the deal amount exactly.'],
    [/already|not funded|not created|invalid status|wrong status|status|state/i, 'This deal is not in the right state for that action. Refresh and check its status.'],
    [/network|chain/i, 'Your wallet is on the wrong network.'],
  ]
  for (const [re, text] of rules) if (re.test(raw)) return text
  const clean = (e?.reason || e?.shortMessage || 'Something went wrong').replace(/^execution reverted:?\s*/i, '')
  return `The contract rejected this action: ${clean}`
}

export function countdown(deadline, now) {
  const left = deadline - now
  if (left <= 0) return null
  const d = Math.floor(left / 86400), h = Math.floor((left % 86400) / 3600), m = Math.floor((left % 3600) / 60), s = left % 60
  if (d) return `${d}d ${h}h ${m}m`
  if (h) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
  return `${m}m ${String(s).padStart(2, '0')}s`
}
