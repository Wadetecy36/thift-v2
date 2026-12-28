'use client'

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { createDemoBackend, type DemoBackend } from '@/lib/demo/backend'
import type { DemoState } from '@/lib/types'

type MarketplaceValue = {
  state: DemoState
  backend: DemoBackend
  hydrated: boolean
}

const MarketplaceContext = createContext<MarketplaceValue | null>(null)

export function MarketplaceProvider({ children }: { children: ReactNode }) {
  const backendRef = useRef<DemoBackend | null>(null)
  if (!backendRef.current) backendRef.current = createDemoBackend()
  const backend = backendRef.current

  const [state, setState] = useState<DemoState>(() => backend.getState())
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const unsubscribe = backend.subscribe(() => setState(backend.getState()))
    backend.hydrate()
    setState(backend.getState())
    setHydrated(true)
    return unsubscribe
  }, [backend])

  return (
    <MarketplaceContext.Provider value={{ state, backend, hydrated }}>
      {children}
    </MarketplaceContext.Provider>
  )
}

export function useMarketplace(): MarketplaceValue {
  const context = useContext(MarketplaceContext)
  if (!context) {
    throw new Error('useMarketplace must be used inside a MarketplaceProvider')
  }
  return context
}
