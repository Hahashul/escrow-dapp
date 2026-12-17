import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Check, Clock, Loader2, LockKeyhole, Plus, RefreshCw, Wallet, X } from 'lucide-react'
import {
  NETWORKS, addressFor, STATUS, contractFor, countdown, eth, getBrowserProvider, loadDeals, normalize, parseAmount,
  readable, same, short, validSeller,
} from './lib.js'

const STEPS = ['Create', 'Deposit', 'Deliver', 'Release']

export default function App() {
  const provider = useMemo(getBrowserProvider, [])
  const [account, setAccount] = useState(null)
  const [chainId, setChainId] = useState(null)
  const [balance, setBalance] = useState(null)
  const reqId = useRef(0)
  const offset = useRef(0) // chain time minus wall-clock time, seconds
  const [hasCode, setHasCode] = useState(true)
  const [deals, setDeals] = useState([])
  const [loading, setLoading] = useState(false)
  const [tx, setTx] = useState(null) // {label, state: pending|confirmed|failed, hash, message}
  const [tab, setTab] = useState('buyer')
  const chainNow = () => Math.floor(Date.now() / 1000 + offset.current)
  const [now, setNow] = useState(chainNow)
  const known = NETWORKS[chainId]
  const addr = addressFor(chainId)

  useEffect(() => { const t = setInterval(() => setNow(chainNow()), 1000); return () => clearInterval(t) }, [])

  const refresh = useCallback(async () => {
    if (!provider) return
    const my = ++reqId.current
    const stale = () => my !== reqId.current
    try {
      const net = Number((await provider.getNetwork()).chainId)
      const block = await provider.getBlock('latest')
      if (stale()) return
      offset.current = block.timestamp - Date.now() / 1000
      setNow(chainNow())
      setChainId(net)
      const a = addressFor(net)
      const ok = !!a && (await provider.getCode(a)) !== '0x'
      if (stale()) return
      setHasCode(ok)
      if (!ok) { setDeals([]); return }
      const bal = account ? await provider.getBalance(account) : null
      const list = await loadDeals(provider, net)
      if (stale()) return
      setBalance(bal)
      setDeals(list)
    } catch (e) { if (!stale()) setTx((t) => t || { label: 'Loading deals', state: 'failed', message: readable(e) }) }
  }, [provider, account])

  useEffect(() => {
    if (!provider) return
    provider.send('eth_accounts', []).then((a) => setAccount(a[0] ? normalize(a[0]) : null)).catch(() => {})
    const onAcc = (a) => { setAccount(a[0] ? normalize(a[0]) : null); setBalance(null); setTx(null) }
    const onChain = () => window.location.reload()
    window.ethereum.on?.('accountsChanged', onAcc)
    window.ethereum.on?.('chainChanged', onChain)
    return () => { window.ethereum.removeListener?.('accountsChanged', onAcc); window.ethereum.removeListener?.('chainChanged', onChain) }
  }, [provider])

  useEffect(() => { setLoading(true); refresh().finally(() => setLoading(false)) }, [refresh])
  useEffect(() => { // refresh whenever the contract emits anything
    if (!provider || !hasCode || !addr) return
    const f = { address: addr }
    const h = () => refresh()
    provider.on(f, h)
    return () => { provider.off(f, h) }
  }, [provider, hasCode, addr, refresh])

  async function connect() {
    try {
      const a = await provider.send('eth_requestAccounts', [])
      setAccount(normalize(a[0]))
    } catch (e) { setTx({ label: 'Connect wallet', state: 'failed', message: readable(e) }) }
  }

  async function run(label, fn) {
    setTx({ label, state: 'pending', message: 'Confirm in your wallet' })
    try {
      const signer = await provider.getSigner()
      const sent = await fn(contractFor(signer, chainId))
      setTx({ label, state: 'pending', hash: sent.hash, message: 'Waiting for the network to include it' })
      await sent.wait()
      setTx({ label, state: 'confirmed', hash: sent.hash })
      await refresh()
      return true
    } catch (e) {
      setTx({ label, state: 'failed', message: readable(e) })
      return false
    }
  }

  const mine = deals.filter((d) => (tab === 'buyer' ? same(d.buyer, account) : same(d.seller, account)))
  const buyerCount = deals.filter((d) => same(d.buyer, account)).length
  const sellerCount = deals.filter((d) => same(d.seller, account)).length

  return (
    <div className="shell">
      <Header account={account} chainId={chainId} known={known} balance={balance} connect={connect} provider={provider} />
      <main>
        <section className="intro">
          <div className="intro-text">
            <h1>Pay a stranger without trusting them</h1>
            <p>The buyer locks ETH in a contract. It goes to the seller only when the buyer confirms delivery, and comes back after the deadline if the buyer never does. Runs on the Sepolia test network.</p>
          </div>
          <Vault hasCode={hasCode} deals={deals} />
        </section>

        <HowItWorks />

        {!provider && <Notice title="No wallet found" text="Install MetaMask (metamask.io) or another browser wallet, then reload this page." />}
        {provider && chainId && !known && <Notice title="Wrong network" text="This app runs on the Sepolia test network. Switch your wallet to Sepolia to continue." action={<SwitchButtons />} />}
        {provider && known && !hasCode && <Notice title="Contract not found on this network" text={addr ? `Nothing is deployed at ${short(addr)} on ${known.name}. Switch to Sepolia, or deploy the contract and update src/contract.json.` : `The escrow contract is not deployed on ${known.name}. Switch to Sepolia.`} action={<SwitchButtons />} />}

        {provider && known && hasCode && (
          <div className="grid">
            <CreateDeal account={account} connect={connect} run={run} />
            <section className="card deals">
              <div className="deals-head">
                <h2>My deals</h2>
                <div className="tabs" role="tablist">
                  <button role="tab" aria-selected={tab === 'buyer'} onClick={() => setTab('buyer')}>As buyer <span className="count">{buyerCount}</span></button>
                  <button role="tab" aria-selected={tab === 'seller'} onClick={() => setTab('seller')}>As seller <span className="count">{sellerCount}</span></button>
                </div>
                <button className="icon-btn" onClick={() => { setLoading(true); refresh().finally(() => setLoading(false)) }} aria-label="Refresh"><RefreshCw size={16} className={loading ? 'spin' : ''} /></button>
              </div>
              {!account ? <Empty text="Connect your wallet to see your deals" />
                : mine.length === 0 ? <Empty text={tab === 'buyer' ? 'No deals yet. Create one with the form.' : 'No deals yet. Deals that name you as seller appear here.'} />
                : <ul className="deal-list">{mine.map((d) => <Deal key={d.id} d={d} account={account} now={now} run={run} />)}</ul>}
            </section>
          </div>
        )}
      </main>
      <TxBar tx={tx} chainId={chainId} close={() => setTx(null)} />
      <footer>Contract {known?.explorer && addr ? <a href={`${known.explorer}/address/${addr}`} target="_blank" rel="noreferrer"><code>{addr}</code></a> : <code>{addr || 'not deployed on this network'}</code>}{known ? ` on ${known.name}` : ''}</footer>
    </div>
  )
}

function SwitchButtons() {
  const go = (id) => window.ethereum?.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x' + id.toString(16) }] }).catch(() => {})
  return <div className="row"><button className="btn primary" onClick={() => go(11155111)}>Switch to Sepolia</button></div>
}

function Header({ account, chainId, known, balance, connect, provider }) {
  return (
    <header className="top">
      <div className="brand"><LockKeyhole size={20} strokeWidth={1.75} /><span>Escrow</span></div>
      <div className="wallet">
        {account && <span className={'net' + (known ? '' : ' bad')}><i />{known ? known.name : `Chain ${chainId}`}</span>}
        {account && balance != null && <span className="bal mono">{eth(balance)} ETH</span>}
        {account ? <span className="addr mono" title={account}>{short(account)}</span>
          : <button className="btn primary" onClick={connect} disabled={!provider}><Wallet size={16} />Connect wallet</button>}
      </div>
    </header>
  )
}

function Vault({ hasCode, deals }) {
  const fundedDeals = deals.filter((d) => d.status === 1)
  const funded = fundedDeals.length
  const locked = fundedDeals.reduce((n, d) => n + d.amount, 0n)
  return (
    <aside className="vault" aria-label="Funds locked in escrow">
      <div className="vault-label"><LockKeyhole size={16} strokeWidth={1.5} /> Locked in escrow</div>
      <div className="vault-figure mono">{!hasCode ? '—' : eth(locked)}<span>ETH</span></div>
      <div className="vault-meta">{funded} funded {funded === 1 ? 'deal' : 'deals'} · held by the contract, not by anyone's account</div>
    </aside>
  )
}

function HowItWorks() {
  const text = ['Buyer names the seller, amount and deadline', 'Buyer sends the exact amount to the contract', 'Seller delivers the goods or service', 'Buyer confirms and the seller is paid']
  return (
    <ol className="how" aria-label="How it works">
      {STEPS.map((s, i) => (
        <li key={s}><span className="n mono">{i + 1}</span><div><b>{s}</b><p>{text[i]}</p></div></li>
      ))}
    </ol>
  )
}

function CreateDeal({ account, connect, run }) {
  const [seller, setSeller] = useState('')
  const [amount, setAmount] = useState('')
  const [dur, setDur] = useState('24')
  const [unit, setUnit] = useState(3600)
  const [touched, setTouched] = useState(false)
  const wei = parseAmount(amount)
  const secs = Number(dur) * unit
  const errors = {
    seller: !validSeller(seller) ? 'Enter a valid Ethereum address (0x…)' : same(seller.trim(), account) ? 'The seller cannot be you' : null,
    amount: !wei ? 'Enter an amount greater than 0' : null,
    dur: !(secs >= 60) || !Number.isFinite(secs) ? 'Deadline must be at least 1 minute' : secs > 3650 * 86400 ? 'Deadline can be at most 3650 days' : null,
  }
  const bad = Object.values(errors).some(Boolean)
  async function submit(e) {
    e.preventDefault(); setTouched(true)
    if (bad) return
    const ok = await run('Create deal', (c) => c.createDeal(normalize(seller), wei, BigInt(Math.floor(secs))))
    if (ok) { setSeller(''); setAmount(''); setTouched(false) }
  }
  return (
    <section className="card create">
      <h2>New deal</h2>
      <form onSubmit={submit} noValidate>
        <label>Seller address
          <input value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="0x…" spellCheck={false} className="mono" aria-invalid={touched && !!errors.seller} />
          {touched && errors.seller && <small className="err">{errors.seller}</small>}
        </label>
        <label>Amount
          <div className="suffix"><input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.5" className="mono" aria-invalid={touched && !!errors.amount} /><em>ETH</em></div>
          {touched && errors.amount && <small className="err">{errors.amount}</small>}
        </label>
        <label>Deadline for delivery
          <div className="pair">
            <input value={dur} onChange={(e) => setDur(e.target.value)} inputMode="numeric" className="mono" aria-invalid={touched && !!errors.dur} />
            <select value={unit} onChange={(e) => setUnit(Number(e.target.value))}><option value={60}>minutes</option><option value={3600}>hours</option><option value={86400}>days</option></select>
          </div>
          {touched && errors.dur && <small className="err">{errors.dur}</small>}
        </label>
        <p className="hint">After the deadline you can take your ETH back if you have not confirmed delivery.</p>
        {account ? <button className="btn primary wide" type="submit"><Plus size={16} />Create deal</button>
          : <button className="btn primary wide" type="button" onClick={connect}><Wallet size={16} />Connect wallet to create</button>}
      </form>
    </section>
  )
}

function Rail({ status }) {
  const at = status === 0 ? 1 : status === 1 ? 2 : status === 2 ? 4 : 1
  const stopped = status >= 3
  return (
    <div className={'rail' + (stopped ? ' stopped' : '')} aria-hidden="true">
      {STEPS.map((s, i) => <span key={s} className={i < at ? 'done' : i === at ? 'now' : ''}><i />{s}</span>)}
    </div>
  )
}

function Deal({ d, account, now, run }) {
  const isBuyer = same(d.buyer, account)
  const left = countdown(d.deadline, now)
  const pastDeadline = d.status === 1 && !left
  const [busy, setBusy] = useState(false)
  const act = async (label, fn) => { setBusy(true); await run(label, fn); setBusy(false) }
  return (
    <li className="deal">
      <div className="deal-top">
        <span className="id mono">#{d.id}</span>
        <span className={`badge s${d.status}`}>{STATUS[d.status]}</span>
        <span className="amt mono">{eth(d.amount)} <small>ETH</small></span>
      </div>
      <div className="parties">
        <span>Buyer <code title={d.buyer}>{isBuyer ? 'You' : short(d.buyer)}</code></span>
        <span>Seller <code title={d.seller}>{same(d.seller, account) ? 'You' : short(d.seller)}</code></span>
        {d.status === 1 && <span className="due"><Clock size={14} />{left ? `Refund possible in ${left}` : 'Deadline passed'}</span>}
        {d.status === 0 && d.deadline > 0 && <span className="due"><Clock size={14} />Deadline: {durText(d.deadline)} after deposit</span>}
      </div>
      <Rail status={d.status} />
      <div className="actions">
        {isBuyer && d.status === 0 && <>
          <button className="btn primary" disabled={busy} onClick={() => act('Deposit', (c) => c.deposit(d.id, { value: d.amount }))}>Deposit {eth(d.amount)} ETH</button>
          <button className="btn ghost" disabled={busy} onClick={() => act('Cancel deal', (c) => c.cancel(d.id))}>Cancel</button>
        </>}
        {isBuyer && d.status === 1 && <>
          <button className="btn primary" disabled={busy} onClick={() => act('Confirm delivery', (c) => c.confirmDelivery(d.id))}><Check size={16} />Confirm delivery</button>
          <button className="btn ghost" disabled={busy || !pastDeadline} onClick={() => act('Refund', (c) => c.refund(d.id))} title={pastDeadline ? '' : 'Available after the deadline'}>Refund{left ? ` · ${left}` : ''}</button>
        </>}
        {!isBuyer && d.status === 0 && <span className="wait">Waiting for the buyer to deposit</span>}
        {!isBuyer && d.status === 1 && <span className="wait">Deliver, then ask the buyer to confirm. Payment follows their confirmation.</span>}
        {d.status === 2 && <span className="wait">{eth(d.amount)} ETH paid to the seller</span>}
        {d.status === 3 && <span className="wait">{eth(d.amount)} ETH returned to the buyer</span>}
        {d.status === 4 && <span className="wait">Cancelled before any deposit</span>}
      </div>
    </li>
  )
}

function durText(s) { return s % 86400 === 0 ? `${s / 86400} d` : s % 3600 === 0 ? `${s / 3600} h` : s % 60 === 0 ? `${s / 60} min` : `${s} s` }
function Empty({ text }) { return <div className="empty">{text}</div> }
function Notice({ title, text, action }) { return <div className="notice"><b>{title}</b><p>{text}</p>{action}</div> }

function TxBar({ tx, chainId, close }) {
  const timer = useRef()
  useEffect(() => {
    clearTimeout(timer.current)
    if (tx?.state === 'confirmed') timer.current = setTimeout(close, 8000)
    return () => clearTimeout(timer.current)
  }, [tx])
  if (!tx) return null
  const ex = NETWORKS[chainId]?.explorer
  return (
    <div className={`tx ${tx.state}`} role="status">
      <span className="tx-icon">{tx.state === 'pending' ? <Loader2 size={18} className="spin" /> : tx.state === 'confirmed' ? <Check size={18} /> : <X size={18} />}</span>
      <div>
        <b>{tx.label} · {tx.state}</b>
        {tx.message && <p>{tx.message}</p>}
        {tx.hash && (ex ? <a href={`${ex}/tx/${tx.hash}`} target="_blank" rel="noreferrer">View on Etherscan <ArrowUpRight size={14} /></a> : <code>{short(tx.hash)}</code>)}
      </div>
      <button className="icon-btn" onClick={close} aria-label="Dismiss"><X size={16} /></button>
    </div>
  )
}
