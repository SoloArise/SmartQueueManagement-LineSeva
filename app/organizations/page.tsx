'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BarChart3, Clock, Building2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api-client'
import { clearSession, getAuthToken } from '@/lib/auth-client'

interface Organization {
  id: string
  name: string
  type: string
  avgServiceMinutes: number
  createdAt?: string
}

const typeIcons: Record<string, string> = {
  bank: '🏦',
  hospital: '🏥',
  retail: '🛒',
  government: '🏛️',
}

const typeLabels: Record<string, string> = {
  bank: 'Banking',
  hospital: 'Healthcare',
  retail: 'Retail',
  government: 'Government',
}

function typeIcon(type: string) {
  return typeIcons[type.toLowerCase()] ?? '🏢'
}

function typeLabel(type: string) {
  const key = type.toLowerCase()
  if (typeLabels[key]) return typeLabels[key]
  return type.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function sinceLabel(createdAt?: string) {
  if (!createdAt) return '—'
  const y = new Date(createdAt).getFullYear()
  if (Number.isNaN(y)) return '—'
  return `Since ${y}`
}

export default function OrganizationsPage() {
  const router = useRouter()
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedOrg, setSelectedOrg] = useState<string | null>(null)

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace('/login')
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const list = await api.getOrganizations()
        if (!cancelled) setOrganizations(list)
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : 'Failed to load organizations')
          setOrganizations([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [router])

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <Link href="/dashboard" className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-accent">
                <BarChart3 className="h-6 w-6 text-primary-foreground" />
              </div>
              <span className="text-xl font-bold text-foreground">LineSeva</span>
            </Link>
            <Button
              variant="outline"
              className="border-border text-foreground hover:bg-muted"
              onClick={() => {
                clearSession()
                router.push('/login')
              }}
            >
              Logout
            </Button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          {/* Header */}
          <div className="mb-12 text-center">
            <h1 className="text-4xl font-bold text-foreground">Your Organizations</h1>
            <p className="mt-4 text-lg text-muted-foreground">
              Select an organization to manage its queue operations
            </p>
          </div>

          {/* Organizations Grid */}
          {loading ? (
            <p className="text-center text-muted-foreground">Loading organizations…</p>
          ) : organizations.length === 0 ? (
            <p className="text-center text-muted-foreground">
              No organizations yet. Create one to get started.
            </p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-2">
              {organizations.map((org) => {
                const isSelected = selectedOrg === org.id

                return (
                  <div
                    key={org.id}
                    onClick={() => setSelectedOrg(org.id)}
                    className="cursor-pointer group"
                  >
                    <Card
                      className={`border-border bg-card p-8 transition-all duration-300 ${
                        isSelected
                          ? 'ring-2 ring-primary shadow-lg scale-105'
                          : 'hover:shadow-lg hover:scale-102'
                      }`}
                    >
                      {/* Header */}
                      <div className="flex items-start justify-between mb-4">
                        <div className="text-5xl">{typeIcon(org.type)}</div>
                        <Badge className="bg-green-100 text-green-800">Active</Badge>
                      </div>

                      {/* Organization Info */}
                      <h3 className="text-2xl font-bold text-foreground mb-2">{org.name}</h3>
                      <p className="text-sm text-muted-foreground mb-6">
                        {typeLabel(org.type)} · {sinceLabel(org.createdAt)}
                      </p>

                      {/* Stats */}
                      <div className="grid grid-cols-2 gap-4 py-6 border-y border-border">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                            <Zap className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Avg. service</p>
                            <p className="text-lg font-bold text-foreground">
                              {org.avgServiceMinutes} min
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/10">
                            <Clock className="h-5 w-5 text-accent" />
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Queue lanes</p>
                            <p className="text-lg font-bold text-foreground">2</p>
                          </div>
                        </div>
                      </div>

                      {/* Action */}
                      <Link href={`/dashboard?org=${encodeURIComponent(org.id)}`}>
                        <Button
                          className={`w-full mt-6 ${
                            isSelected
                              ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                              : 'bg-muted text-foreground hover:bg-muted/80'
                          }`}
                          size="lg"
                        >
                          {isSelected ? 'Access Dashboard' : 'Select Organization'}
                        </Button>
                      </Link>
                    </Card>
                  </div>
                )
              })}
            </div>
          )}

          {/* Add New Organization */}
          <div className="mt-12 text-center">
            <p className="text-muted-foreground mb-4">Don&apos;t see your organization?</p>
            <Button
              size="lg"
              variant="outline"
              className="border-border hover:bg-muted text-foreground"
              asChild
            >
              <Link href="/register/admin">
                <Building2 className="mr-2 h-4 w-4" />
                Create New Organization
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
