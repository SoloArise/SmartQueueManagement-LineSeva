'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BarChart3, MapPin, Users, Zap } from 'lucide-react'

interface Organization {
  id: number
  name: string
  type: 'bank' | 'hospital' | 'retail' | 'government'
  status: 'active' | 'busy'
  queues: number
  users: number
}

const organizations: Organization[] = [
  {
    id: 1,
    name: 'Downtown Bank Branch',
    type: 'bank',
    status: 'active',
    queues: 3,
    users: 45,
  },
  {
    id: 2,
    name: 'City Hospital',
    type: 'hospital',
    status: 'busy',
    queues: 5,
    users: 128,
  },
  {
    id: 3,
    name: 'Shopping Mall Service Center',
    type: 'retail',
    status: 'active',
    queues: 2,
    users: 32,
  },
  {
    id: 4,
    name: 'Government Services Office',
    type: 'government',
    status: 'active',
    queues: 4,
    users: 67,
  },
]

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

export default function OrganizationsPage() {
  const [selectedOrg, setSelectedOrg] = useState<number | null>(null)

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
            <Button variant="outline" className="border-border text-foreground hover:bg-muted">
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
                      <div className="text-5xl">{typeIcons[org.type]}</div>
                      <Badge
                        className={`${
                          org.status === 'active'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {org.status === 'active' ? 'Active' : 'Busy'}
                      </Badge>
                    </div>

                    {/* Organization Info */}
                    <h3 className="text-2xl font-bold text-foreground mb-2">{org.name}</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      {typeLabels[org.type]} · Since 2024
                    </p>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4 py-6 border-y border-border">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                          <Zap className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Queues</p>
                          <p className="text-lg font-bold text-foreground">{org.queues}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/10">
                          <Users className="h-5 w-5 text-accent" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Users</p>
                          <p className="text-lg font-bold text-foreground">{org.users}</p>
                        </div>
                      </div>
                    </div>

                    {/* Action */}
                    <Link href={`/dashboard?org=${org.id}`}>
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

          {/* Add New Organization */}
          <div className="mt-12 text-center">
            <p className="text-muted-foreground mb-4">Don&apos;t see your organization?</p>
            <Button
              size="lg"
              variant="outline"
              className="border-border hover:bg-muted text-foreground"
            >
              Create New Organization
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
