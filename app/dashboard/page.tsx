'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CustomerSidebar } from '@/components/customer-sidebar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { ThemeToggle } from '@/components/theme-toggle'
import { ProfileMenu } from '@/components/profile-menu'
import { toast } from 'sonner'
import { AlertCircle, Clock, Users, Phone, BadgeCheck } from 'lucide-react'
import { getOrgId, getUserRole, setOrgId } from '@/lib/auth-client'
import { api } from '@/lib/api-client'

const queueCards = [
  { id: 1, name: 'General Service', icon: '🪟', color: 'from-blue-500 to-indigo-600' },
  { id: 2, name: 'Priority Service', icon: '⚡', color: 'from-yellow-500 to-orange-600' },
  { id: 3, name: 'Emergency', icon: '🚨', color: 'from-red-500 to-rose-600', highlight: true },
  { id: 4, name: 'Consultation', icon: '👨‍💼', color: 'from-purple-500 to-pink-600' },
]

export default function UserDashboard() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [selectedQueue, setSelectedQueue] = useState<number | null>(null)
  const [tokenForm, setTokenForm] = useState({
    name: '',
    phone: '',
    issue: '',
    emergency: false,
  })
  const [generatedToken, setGeneratedToken] = useState<{
    number: string
    queue: string
    position: number
    estimated: string
  } | null>(null)
  const [servedCount, setServedCount] = useState(0)
  const [orgId, setCurrentOrgId] = useState<string | null>(null)
  const [queueStats, setQueueStats] = useState<Record<string, { ahead: number; eta: number }>>({})

  useEffect(() => {
    const role = getUserRole()
    if (role !== 'customer') router.replace('/login')
    const queryOrg = searchParams.get('org')
    const storedOrg = getOrgId()
    const chosenOrg = queryOrg || storedOrg
    if (chosenOrg) {
      setOrgId(chosenOrg)
      setCurrentOrgId(chosenOrg)
    }
  }, [router])

  useEffect(() => {
    if (!generatedToken) return
    setServedCount(0)

    const timer = setInterval(() => {
      setServedCount((c) => {
        const next = c + 1
        if (next >= generatedToken.position) {
          clearInterval(timer)
          toast.success('It’s your turn soon!', { description: 'Please be ready at the counter.' })
        }
        return next
      })
    }, 2500)

    return () => clearInterval(timer)
  }, [generatedToken])

  const handleTokenChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    setTokenForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleGenerateToken = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedQueue && tokenForm.name && tokenForm.phone && tokenForm.issue && orgId) {
      const queueType = tokenForm.emergency || selectedQueue === 2 || selectedQueue === 3 ? 'PRIORITY' : 'NORMAL'
      try {
        const token = await api.joinQueue(orgId, {
          customerName: tokenForm.name,
          issue: tokenForm.issue,
          queueType,
          priorityScore: tokenForm.emergency || selectedQueue === 3 ? 90 : selectedQueue === 2 ? 60 : 0,
        })
        setGeneratedToken({
          number: token.tokenNumber,
          queue: queueType === 'PRIORITY' ? 'Priority Service' : 'General Service',
          position: 1,
          estimated: `${token.estimatedWait} mins`,
        })
        window.localStorage.setItem('sq.lastTokenId', token.id)
        toast.success('Token generated', { description: 'Your token is now in the live queue.' })
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to generate token')
      }
    }
  }

  useEffect(() => {
    if (!orgId) return
    const loadQueueStats = async () => {
      try {
        const status = await api.queueStatus(orgId)
        setQueueStats({
          General: { ahead: status.normalCount, eta: status.totalEstimatedWaitMinutes },
          Priority: { ahead: status.priorityCount, eta: status.priorityCount * 5 },
          Emergency: { ahead: status.priorityCount, eta: status.priorityCount * 5 },
          Consultation: { ahead: status.normalCount, eta: status.totalEstimatedWaitMinutes },
        })
      } catch {
        // keep fallback UI values
      }
    }
    loadQueueStats()
  }, [orgId, generatedToken])

  return (
    <div className="flex h-screen bg-background">
      <CustomerSidebar />
      <main className="flex-1 ml-64">
        {/* Top Navigation */}
        <div className="sticky top-0 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center justify-between px-8 py-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground">LineSeva</h1>
              <p className="text-sm text-muted-foreground">Downtown Branch</p>
            </div>
            <div className="flex items-center gap-4">
              <ThemeToggle className="hidden sm:flex" />
              <ProfileMenu name="John Doe" role="customer" />
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="overflow-auto h-[calc(100vh-73px)]">
          <div className="max-w-7xl mx-auto p-8 space-y-8">
            {/* Queue Selection */}
            <div>
              <h2 className="text-xl font-semibold text-foreground mb-4">Select Your Queue</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {queueCards.map((queue) => (
                  <div
                    key={queue.id}
                    onClick={() => setSelectedQueue(queue.id)}
                    className="cursor-pointer group"
                  >
                    <Card
                      className={`p-6 transition-all duration-200 ${
                        selectedQueue === queue.id
                          ? 'ring-2 ring-primary shadow-lg'
                          : 'hover:shadow-md'
                      } ${queue.highlight ? 'border-destructive/50' : 'border-border'}`}
                    >
                      <div className="text-4xl mb-3">{queue.icon}</div>
                      <h3 className="text-lg font-semibold text-foreground mb-2">{queue.name}</h3>
                      {queue.highlight && (
                        <Badge variant="destructive" className="mb-3">
                          Emergency
                        </Badge>
                      )}
                      <p className="text-xs text-muted-foreground">Click to select this queue</p>
                    </Card>
                  </div>
                ))}
              </div>
            </div>

            {/* Token Generation Form */}
            {selectedQueue && (
              <Card className="border-border bg-card p-8">
                <h2 className="text-xl font-semibold text-foreground mb-6">Get Your Token</h2>

                <form onSubmit={handleGenerateToken} className="space-y-5">
                  <div className="grid gap-6 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name" className="text-foreground font-medium">
                        Full Name
                      </Label>
                      <Input
                        id="name"
                        name="name"
                        type="text"
                        placeholder="Enter your name"
                        value={tokenForm.name}
                        onChange={handleTokenChange}
                        className="border-border bg-background text-foreground"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone" className="text-foreground font-medium">
                        Phone Number
                      </Label>
                      <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        placeholder="+1 (555) 000-0000"
                        value={tokenForm.phone}
                        onChange={handleTokenChange}
                        className="border-border bg-background text-foreground"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="issue" className="text-foreground font-medium">
                      Service Type / Issue
                    </Label>
                    <textarea
                      id="issue"
                      name="issue"
                      placeholder="Briefly describe your service needs..."
                      value={tokenForm.issue}
                      onChange={handleTokenChange}
                      className="w-full rounded-lg border border-border bg-background p-3 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary"
                      rows={3}
                      required
                    ></textarea>
                  </div>

                  <div className="flex items-center justify-between bg-muted/50 rounded-lg p-4">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-5 w-5 text-primary" />
                      <span className="text-sm font-medium text-foreground">Mark as Emergency</span>
                    </div>
                    <Switch
                      checked={tokenForm.emergency}
                      onCheckedChange={(checked) =>
                        setTokenForm((prev) => ({ ...prev, emergency: checked }))
                      }
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
                    size="lg"
                  >
                    Generate Token
                  </Button>
                </form>
              </Card>
            )}

            {/* Token Display */}
            {generatedToken && (
              <Card className="border-primary/50 bg-gradient-to-br from-primary/10 to-accent/10 p-8">
                <div className="text-center space-y-6">
                  <div>
                    <p className="text-sm text-muted-foreground mb-2">Your Token Number</p>
                    <p className="text-5xl font-bold text-primary">{generatedToken.number}</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="bg-card rounded-lg p-4">
                      <p className="text-xs text-muted-foreground mb-1">Queue</p>
                      <p className="font-semibold text-foreground">{generatedToken.queue}</p>
                    </div>
                    <div className="bg-card rounded-lg p-4">
                      <p className="text-xs text-muted-foreground mb-1">Position</p>
                      <p className="font-semibold text-foreground">#{generatedToken.position}</p>
                    </div>
                    <div className="bg-card rounded-lg p-4">
                      <p className="text-xs text-muted-foreground mb-1">Est. Wait Time</p>
                      <p className="font-semibold text-foreground">{generatedToken.estimated}</p>
                    </div>
                  </div>

                  <div className="bg-card rounded-lg p-4 border border-border text-left">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-foreground">Live status</p>
                        <p className="text-sm text-muted-foreground">
                          {servedCount >= generatedToken.position
                            ? 'Now serving your token'
                            : `${Math.max(generatedToken.position - servedCount, 0)} ahead of you`}
                        </p>
                      </div>
                      {servedCount >= generatedToken.position ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          <BadgeCheck className="mr-1 h-4 w-4" />
                          Ready
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          Waiting
                        </Badge>
                      )}
                    </div>
                    <div className="mt-3 h-2 w-full rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-gradient-to-r from-primary to-accent transition-[width] duration-500"
                        style={{
                          width: `${Math.min(
                            100,
                            (servedCount / Math.max(generatedToken.position, 1)) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="bg-card rounded-lg p-4 border border-border">
                    <p className="text-sm text-muted-foreground">Next Steps</p>
                    <p className="text-foreground font-medium mt-1">
                      Please wait in the designated area. We&apos;ll call you when it&apos;s your turn.
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => router.push(`/token?t=${encodeURIComponent(generatedToken.number)}`)}
                  >
                    View on Token page
                  </Button>

                  <Button
                    onClick={() => {
                      setGeneratedToken(null)
                      setSelectedQueue(null)
                      setTokenForm({ name: '', phone: '', issue: '', emergency: false })
                      setServedCount(0)
                      toast.message('Token cancelled')
                    }}
                    variant="outline"
                    className="w-full border-border"
                  >
                    Cancel token / Get another
                  </Button>
                </div>
              </Card>
            )}

            {/* Live Queue Status */}
            <Card className="border-border bg-card p-8">
              <h2 className="text-xl font-semibold text-foreground mb-6">Live Queue Status</h2>

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {queueCards.map((queue) => (
                  <div key={queue.id} className="space-y-3">
                    <h3 className="font-semibold text-foreground">{queue.name}</h3>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Users className="h-4 w-4" />
                        <span className="text-sm">People Ahead: {queueStats[queue.name.split(' ')[0]]?.ahead ?? 0}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        <span className="text-sm">Est: {queueStats[queue.name.split(' ')[0]]?.eta ?? 0} mins</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-primary to-accent h-2 rounded-full"
                          style={{ width: `${Math.random() * 100}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}
