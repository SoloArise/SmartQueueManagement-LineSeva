'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CustomerSidebar } from '@/components/customer-sidebar'
import { ThemeToggle } from '@/components/theme-toggle'
import { ProfileMenu } from '@/components/profile-menu'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { Hash, Clock, Users, Search, BadgeCheck } from 'lucide-react'
import { getUserRole } from '@/lib/auth-client'
import { getOrgId } from '@/lib/auth-client'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api-client'

type TokenStatus = 'waiting' | 'serving' | 'completed'

type TokenInfo = {
  number: string
  queue: string
  position: number
  estimated: string
  status: TokenStatus
}

function statusBadge(status: TokenStatus) {
  switch (status) {
    case 'serving':
      return 'bg-primary/10 text-primary'
    case 'waiting':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
    case 'completed':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  }
}

export default function UserTokenPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tokenFromUrl = searchParams.get('t') ?? ''

  const [tokenNumber, setTokenNumber] = useState(tokenFromUrl)
  const [servedCount, setServedCount] = useState(0)
  const [token, setToken] = useState<TokenInfo | null>(null)
  const [tokenId, setTokenId] = useState<string | null>(null)

  useEffect(() => {
    const role = getUserRole()
    if (role !== 'customer') router.replace('/login')
  }, [router])

  useEffect(() => {
    const savedTokenId = window.localStorage.getItem('sq.lastTokenId')
    if (savedTokenId) setTokenId(savedTokenId)
  }, [])

  useEffect(() => {
    if (!tokenId) return
    const orgId = getOrgId()
    if (!orgId) return

    const loadToken = async () => {
      try {
        const [details, position, wait] = await Promise.all([
          api.tokenDetails(orgId, tokenId),
          api.tokenPosition(orgId, tokenId),
          api.tokenWaitTime(orgId, tokenId),
        ])
        setToken({
          number: details.tokenNumber,
          queue: details.queueType === 'PRIORITY' ? 'Priority Service' : 'General Service',
          position: position.position ?? 0,
          estimated: `${Math.round(wait.estimatedWaitMinutes ?? details.estimatedWait)} mins`,
          status:
            details.status === 'SERVING'
              ? 'serving'
              : details.status === 'COMPLETED'
                ? 'completed'
                : 'waiting',
        })
        setTokenNumber(details.tokenNumber)
      } catch {
        setToken(null)
      }
    }

    loadToken()
    const poller = setInterval(loadToken, 5000)
    return () => clearInterval(poller)
  }, [tokenId])

  useEffect(() => {
    if (!token || token.status !== 'waiting') {
      setServedCount(0)
      return
    }
    setServedCount(0)

    const timer = setInterval(() => {
      setServedCount((c) => {
        const next = c + 1
        if (next >= token.position) {
          clearInterval(timer)
          toast.success('It’s your turn soon!', { description: 'Please be ready at the counter.' })
        }
        return next
      })
    }, 2500)

    return () => clearInterval(timer)
  }, [token])

  const progressValue = useMemo(() => {
    if (!token) return 0
    if (token.status === 'serving' || token.status === 'completed') return 100
    return Math.min(100, (servedCount / Math.max(token.position, 1)) * 100)
  }, [servedCount, token])

  return (
    <div className="flex h-screen bg-background">
      <CustomerSidebar />
      <main className="flex-1 ml-64">
        <div className="sticky top-0 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center justify-between px-8 py-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground">My Token</h1>
              <p className="text-sm text-muted-foreground">Track your queue status</p>
            </div>
            <div className="flex items-center gap-4">
              <ThemeToggle className="hidden sm:flex" />
              <ProfileMenu name="Customer" role="customer" />
            </div>
          </div>
        </div>

        <div className="overflow-auto h-[calc(100vh-73px)]">
          <div className="max-w-4xl mx-auto p-8 space-y-6">
            <Card className="border-border bg-card p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">Enter token number</p>
                  <p className="text-sm text-muted-foreground">Example: A1002, P2001</p>
                </div>

                <div className="flex w-full gap-2 sm:w-[360px]">
                  <div className="relative w-full">
                    <Search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <Input
                      value={tokenNumber}
                      onChange={(e) => setTokenNumber(e.target.value)}
                      placeholder="Your token…"
                      className="pl-9"
                    />
                  </div>
                  <Button
                    variant="outline"
                    className="border-border"
                    onClick={() => {
                      if (!tokenNumber.trim()) return
                      if (!token) toast.error('Token not found', { description: 'Generate token from dashboard first.' })
                      else toast.message(`Tracking ${token.number}`)
                    }}
                  >
                    Track
                  </Button>
                </div>
              </div>
            </Card>

            {token ? (
              <Card className="border-border bg-card p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Token</p>
                    <div className="mt-1 flex items-center gap-2">
                      <Hash className="h-4 w-4 text-muted-foreground" />
                      <p className="text-3xl font-bold text-foreground">{token.number}</p>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{token.queue}</p>
                  </div>
                  <Badge className={statusBadge(token.status)}>
                    {token.status === 'serving' ? 'Serving' : token.status === 'waiting' ? 'Waiting' : 'Completed'}
                  </Badge>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-background/50 p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Users className="h-4 w-4" />
                      <span className="text-sm">Ahead of you</span>
                    </div>
                    <p className="mt-2 text-xl font-semibold text-foreground">
                      {token.status === 'waiting' ? Math.max(token.position - servedCount, 0) : 0}
                    </p>
                  </div>

                  <div className="rounded-lg border border-border bg-background/50 p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span className="text-sm">Estimated Wait Time</span>
                    </div>
                    <p className="mt-2 text-xl font-semibold text-foreground">{token.estimated}</p>
                  </div>

                  <div className="rounded-lg border border-border bg-background/50 p-4">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <BadgeCheck className="h-4 w-4" />
                      <span className="text-sm">Status</span>
                    </div>
                    <p className="mt-2 text-xl font-semibold text-foreground">
                      {token.status === 'serving' ? 'Being served' : token.status === 'waiting' ? 'In queue' : 'Done'}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <p className="mb-3 text-sm font-medium text-foreground">
                    Estimated Wait Time: {token.estimated.replace(' mins', '')} minutes
                  </p>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="text-foreground font-medium">{Math.round(progressValue)}%</span>
                  </div>
                  <Progress value={progressValue} />
                </div>
              </Card>
            ) : (
              <Card className="border-border bg-card p-6">
                <p className="text-sm text-muted-foreground">
                  Enter your token above to see live status.
                </p>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

