import type { ReactNode } from 'react'

import { DashboardShell } from '@/components/dashboard/dashboard-shell'

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return <DashboardShell scope="owner">{children}</DashboardShell>
}
