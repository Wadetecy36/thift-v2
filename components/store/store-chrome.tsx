'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

type StoreChromeValue = {
  sellOpen: boolean
  setSellOpen: (open: boolean) => void
  openSell: () => void
  menuOpen: boolean
  setMenuOpen: (open: boolean) => void
}

const StoreChromeContext = createContext<StoreChromeValue | null>(null)

export function StoreChromeProvider({ children }: { children: ReactNode }) {
  const [sellOpen, setSellOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const value = useMemo<StoreChromeValue>(
    () => ({
      sellOpen,
      setSellOpen,
      openSell: () => {
        setMenuOpen(false)
        setSellOpen(true)
      },
      menuOpen,
      setMenuOpen,
    }),
    [sellOpen, menuOpen],
  )

  return <StoreChromeContext.Provider value={value}>{children}</StoreChromeContext.Provider>
}

export function useStoreChrome(): StoreChromeValue {
  const context = useContext(StoreChromeContext)
  if (!context) throw new Error('useStoreChrome must be used inside a StoreChromeProvider')
  return context
}
