import { Suspense } from 'react'
import { CustomerSidebar } from '@/components/customer-sidebar'
import CustomerDashboardContent from './dashboard-client'

function DashboardFallback() {
  return (
    <div className="flex h-screen bg-background">
      <CustomerSidebar />
      <main className="flex-1 ml-64">
        <div className="border-b border-border bg-card/95 px-8 py-4">
          <div className="h-8 w-40 rounded bg-muted animate-pulse" />
          <div className="mt-2 h-4 w-56 rounded bg-muted animate-pulse" />
        </div>
        <div className="p-8 space-y-6 max-w-7xl mx-auto">
          <div className="h-40 rounded-xl border border-border bg-card p-6">
            <div className="h-5 w-48 rounded bg-muted animate-pulse mb-4" />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="h-24 rounded-lg bg-muted animate-pulse" />
              <div className="h-24 rounded-lg bg-muted animate-pulse" />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default function UserDashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <CustomerDashboardContent />
    </Suspense>
  )
}
