import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

async function boot() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('mock')) {
    await import('./devWallet.js') // dev only: a stand-in wallet that uses the local node's unlocked accounts
  }
  const { default: App } = await import('./App.jsx')
  createRoot(document.getElementById('root')).render(<App />)
}
boot()
