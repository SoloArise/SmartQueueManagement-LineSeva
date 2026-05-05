'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CustomerSidebar } from '@/components/customer-sidebar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ThemeToggle } from '@/components/theme-toggle'
import { ProfileMenu } from '@/components/profile-menu'
import { toast } from 'sonner'
import { AlertCircle, Clock, Users, BadgeCheck, Building2, MapPin, BellRing } from 'lucide-react'
import { getOrgId, getUserRole, setOrgId, getUserEmail, getAuthToken, clearOrgId } from '@/lib/auth-client'
import { api, type DoctorDto } from '@/lib/api-client'

type QueueLaneId = 'general' | 'priority'

const ORGS_CACHE_KEY = 'sq.orgs-cache-v1'
const ORGS_CACHE_TTL_MS = 120_000

type OrgRow = { id: string; name: string; type: string; avgServiceMinutes: number }

function readOrgsCache(): OrgRow[] | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(ORGS_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at: number; list: OrgRow[] }
    if (!parsed?.list || Date.now() - parsed.at > ORGS_CACHE_TTL_MS) return null
    return parsed.list
  } catch {
    return null
  }
}

function writeOrgsCache(list: OrgRow[]) {
  try {
    sessionStorage.setItem(ORGS_CACHE_KEY, JSON.stringify({ at: Date.now(), list }))
  } catch {
    // ignore
  }
}

const queueCards: {
  id: QueueLaneId
  name: string
  description: string
  icon: string
  color: string
  highlight?: boolean
}[] = [
  {
    id: 'general',
    name: 'General Service',
    description: 'Standard queue (first in, first out)',
    icon: '🪟',
    color: 'from-blue-500 to-indigo-600',
  },
  {
    id: 'priority',
    name: 'Priority Service',
    description: 'Urgent / priority tier — served after emergency, before general queue',
    icon: '⚡',
    color: 'from-yellow-500 to-orange-600',
    highlight: true,
  },
]

function formatEtaMinutes(mins: number) {
  if (!Number.isFinite(mins) || mins <= 0) return '0 min'
  if (mins < 1) return '< 1 min'
  const rounded = Math.round(mins * 10) / 10
  return `${rounded} min`
}

const TOKEN_POLL_MS = 2500
const QUEUE_STATS_POLL_MS = 6000
const QUEUE_STATS_POLL_ACTIVE_MS = 4000

export default function CustomerDashboardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [selectedQueue, setSelectedQueue] = useState<QueueLaneId | null>(null)
  const [tokenForm, setTokenForm] = useState({
    name: '',
    phone: '',
    issue: '',
    priority: 'normal' as 'normal' | 'urgent',
    emergency: false,
  })
  const [bankServiceType, setBankServiceType] = useState<'deposit' | 'withdrawal' | 'account_opening' | ''>('')
  const [doctorId, setDoctorId] = useState('')
  const [doctors, setDoctors] = useState<DoctorDto[]>([])
  const [doctorsLoading, setDoctorsLoading] = useState(false)
  const [generatedToken, setGeneratedToken] = useState<{
    tokenId: string
    number: string
    queue: string
    position: number
    estimated: string
    ahead: number
    status: 'WAITING' | 'SERVING' | 'COMPLETED' | 'CANCELLED'
  } | null>(null)

  const cachedOrgs = useMemo(() => readOrgsCache(), [])
  const [orgId, setCurrentOrgId] = useState<string | null>(null)
  const [organizations, setOrganizations] = useState<OrgRow[]>(() => cachedOrgs ?? [])
  const [orgsLoading, setOrgsLoading] = useState(() => cachedOrgs === null)
  const [queueStats, setQueueStats] = useState<{
    general: { ahead: number; eta: number }
    priority: { ahead: number; eta: number }
  }>({
    general: { ahead: 0, eta: 0 },
    priority: { ahead: 0, eta: 0 },
  })

  const [yourTurnOpen, setYourTurnOpen] = useState(false)
  const [yourTurnKind, setYourTurnKind] = useState<'serving' | 'next'>('next')
  const announcedRef = useRef({ serving: false, next: false })
  const joinGuardRef = useRef(false)
  const [joinSubmitting, setJoinSubmitting] = useState(false)

  const userEmail = useMemo(() => getUserEmail() ?? undefined, [])

  const selectedOrgName = useMemo(() => {
    if (!orgId) return null
    return organizations.find((o) => o.id === orgId)?.name ?? null
  }, [orgId, organizations])

  const selectedOrg = useMemo(() => {
    if (!orgId) return null
    return organizations.find((o) => o.id === orgId) ?? null
  }, [orgId, organizations])

  const orgKind = (selectedOrg?.type || '').toLowerCase()
  const isBankOrg = orgKind === 'bank'
  const isHealthcareOrg = orgKind === 'healthcare'

  useEffect(() => {
    const role = getUserRole()
    if (role !== 'customer') router.replace('/login')
    if (!getAuthToken()) {
      router.replace('/login')
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const list = await api.getOrganizations()
        if (!cancelled) {
          setOrganizations(list)
          writeOrgsCache(list)
        }
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : 'Failed to load organizations')
          if (!cachedOrgs?.length) setOrganizations([])
        }
      } finally {
        if (!cancelled) setOrgsLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [router, cachedOrgs?.length])

  useEffect(() => {
    if (!orgId || !isHealthcareOrg) {
      setDoctors([])
      setDoctorId('')
      return
    }
    let cancelled = false
    setDoctorsLoading(true)
    ;(async () => {
      try {
        const res = await api.listDoctors(orgId)
        if (!cancelled) setDoctors(res.doctors ?? [])
      } catch {
        if (!cancelled) setDoctors([])
      } finally {
        if (!cancelled) setDoctorsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [orgId, isHealthcareOrg])

  useEffect(() => {
    if (orgsLoading) return
    const queryOrg = searchParams.get('org')
    const storedOrg = getOrgId()
    const candidate = queryOrg || storedOrg
    if (candidate && organizations.some((o) => o.id === candidate)) {
      setOrgId(candidate)
      setCurrentOrgId(candidate)
    } else {
      setCurrentOrgId(null)
      if (candidate) clearOrgId()
    }
  }, [orgsLoading, organizations, searchParams])

  useEffect(() => {
    if (!generatedToken?.tokenId) {
      announcedRef.current = { serving: false, next: false }
    }
  }, [generatedToken?.tokenId])

  const selectOrganization = (id: string) => {
    setOrgId(id)
    setCurrentOrgId(id)
    setSelectedQueue(null)
    setGeneratedToken(null)
    setBankServiceType('')
    setDoctorId('')
    setTokenForm({ name: '', phone: '', issue: '', priority: 'normal', emergency: false })
    router.replace(`/dashboard?org=${encodeURIComponent(id)}`, { scroll: false })
    toast.success('Location selected', { description: 'You can join a queue below.' })
  }

  const handleTokenChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setTokenForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleGenerateToken = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedQueue || !tokenForm.name || !tokenForm.phone || !tokenForm.issue || !orgId) return
    if (joinGuardRef.current || joinSubmitting) return

    if (isBankOrg && !bankServiceType) {
      toast.error('Please choose a banking service type.')
      return
    }
    if (isHealthcareOrg && !tokenForm.emergency && !doctorId) {
      toast.error('Please select a doctor for this visit.')
      return
    }

    const priorityLane = selectedQueue === 'priority'

    let priority: 'normal' | 'urgent' | 'emergency' = 'normal'
    let queueType: 'NORMAL' | 'PRIORITY' | 'EMERGENCY' = 'NORMAL'
    let priorityScore = 0

    if (tokenForm.emergency) {
      priority = 'emergency'
      queueType = 'EMERGENCY'
      priorityScore = 100
    } else {
      priority =
        tokenForm.priority === 'urgent' || priorityLane ? 'urgent' : 'normal'
      queueType = priority === 'urgent' ? 'PRIORITY' : 'NORMAL'
      if (priority === 'urgent') {
        if (priorityLane && tokenForm.priority === 'urgent') priorityScore = 75
        else if (priorityLane) priorityScore = 60
        else if (tokenForm.priority === 'urgent') priorityScore = 50
        else priorityScore = 40
      }
    }

    joinGuardRef.current = true
    setJoinSubmitting(true)
    try {
      const token = await api.joinQueue(orgId, {
        customerName: tokenForm.name,
        issue: tokenForm.issue,
        queueType,
        priority,
        priorityScore,
        ...(isHealthcareOrg && doctorId ? { doctorId } : {}),
        ...(isBankOrg && bankServiceType ? { serviceType: bankServiceType } : {}),
      })
      const [pos, wait, details] = await Promise.all([
        api.tokenPosition(orgId, token.id),
        api.tokenWaitTime(orgId, token.id),
        api.tokenDetails(orgId, token.id),
      ])
      const position = pos.position ?? 0
      const waitMins = wait.estimatedWaitMinutes ?? token.estimatedWait ?? 0
      const status =
        details.status === 'SERVING' ||
        details.status === 'COMPLETED' ||
        details.status === 'CANCELLED'
          ? details.status
          : 'WAITING'
      const queueLabel =
        queueType === 'EMERGENCY'
          ? 'Emergency queue'
          : queueType === 'PRIORITY'
            ? 'Priority Service'
            : 'General Service'
      setGeneratedToken({
        tokenId: token.id,
        number: token.tokenNumber,
        queue: queueLabel,
        position,
        estimated: formatEtaMinutes(waitMins),
        ahead: Math.max(position - 1, 0),
        status,
      })
      window.localStorage.setItem('sq.lastTokenId', token.id)
      announcedRef.current = { serving: false, next: false }
      const dup =
        token.notification?.toLowerCase().includes('already') ||
        token.notification?.toLowerCase().includes('duplicate')
      if (dup) {
        toast.message('Active token', {
          description: token.notification || 'You already have a waiting token for this location.',
        })
      } else {
        toast.success('Token generated', {
          description: token.notification || 'Your place reflects the live multi-tier queue.',
        })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to generate token')
    } finally {
      joinGuardRef.current = false
      setJoinSubmitting(false)
    }
  }

  useEffect(() => {
    if (!orgId) return

    const loadQueueStats = async () => {
      try {
        const status = await api.queueStatus(orgId)
        setQueueStats({
          general: {
            ahead: status.normalCount,
            eta: status.etaJoinNormalMinutes ?? Math.round(status.totalEstimatedWaitMinutes),
          },
          priority: {
            ahead: status.priorityCount,
            eta: status.etaJoinPriorityMinutes ?? Math.round(status.avgServiceMinutes * status.priorityCount),
          },
        })
      } catch {
        // keep previous
      }
    }

    loadQueueStats()
    const intervalMs = generatedToken ? QUEUE_STATS_POLL_ACTIVE_MS : QUEUE_STATS_POLL_MS
    const poller = setInterval(loadQueueStats, intervalMs)
    return () => clearInterval(poller)
  }, [orgId, generatedToken?.tokenId])

  useEffect(() => {
    if (!generatedToken || !orgId) return

    const refreshGeneratedToken = async () => {
      try {
        const [details, position, wait] = await Promise.all([
          api.tokenDetails(orgId, generatedToken.tokenId),
          api.tokenPosition(orgId, generatedToken.tokenId),
          api.tokenWaitTime(orgId, generatedToken.tokenId),
        ])

        const rawStatus = details.status as 'WAITING' | 'SERVING' | 'COMPLETED' | 'CANCELLED'
        const pos = position.position ?? 0
        const waitMins = wait.estimatedWaitMinutes ?? details.estimatedWait ?? 0

        if (rawStatus === 'SERVING' && !announcedRef.current.serving) {
          announcedRef.current.serving = true
          setYourTurnKind('serving')
          setYourTurnOpen(true)
          try {
            const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            if (AudioContextCtor) {
              const ctx = new AudioContextCtor()
              const o = ctx.createOscillator()
              const g = ctx.createGain()
              o.connect(g)
              g.connect(ctx.destination)
              o.frequency.value = 880
              g.gain.setValueAtTime(0.08, ctx.currentTime)
              g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25)
              o.start(ctx.currentTime)
              o.stop(ctx.currentTime + 0.25)
            }
          } catch {
            // ignore audio failures
          }
        } else if (rawStatus === 'WAITING' && pos === 1 && !announcedRef.current.next) {
          announcedRef.current.next = true
          setYourTurnKind('next')
          setYourTurnOpen(true)
        }

        setGeneratedToken((prev) =>
          prev
            ? {
                ...prev,
                number: details.tokenNumber,
                position: pos,
                estimated: formatEtaMinutes(Number(waitMins)),
                ahead: Math.max(pos - 1, 0),
                status: rawStatus,
              }
            : prev,
        )
      } catch {
        // token may have been completed or unavailable
      }
    }

    refreshGeneratedToken()
    const poller = setInterval(refreshGeneratedToken, TOKEN_POLL_MS)
    return () => clearInterval(poller)
  }, [generatedToken?.tokenId, orgId])

  return (
    <>
      <AlertDialog open={yourTurnOpen} onOpenChange={setYourTurnOpen}>
        <AlertDialogContent className="border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-xl">
              <BellRing className="h-6 w-6 text-primary shrink-0" />
              {yourTurnKind === 'serving' ? "It's your turn" : "You're next"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base text-muted-foreground">
              {yourTurnKind === 'serving'
                ? 'Please proceed to the service counter with your token. Staff are ready for you.'
                : 'You are first in the waiting line. Stay nearby — you will be called shortly.'}
              {generatedToken && (
                <span className="mt-3 block font-semibold text-foreground text-lg">
                  Token {generatedToken.number}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction className="bg-primary text-primary-foreground hover:bg-primary/90">
              OK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex h-screen bg-background">
        <CustomerSidebar />
        <main className="flex-1 ml-64">
          <div className="sticky top-0 border-b border-border bg-card/95 backdrop-blur z-10">
            <div className="flex items-center justify-between px-8 py-4">
              <div>
                <h1 className="text-2xl font-bold text-foreground">LineSeva</h1>
                <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {selectedOrgName ?? 'Choose a service location'}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <ThemeToggle className="hidden sm:flex" />
                <ProfileMenu name={userEmail ?? 'Customer'} role="customer" />
              </div>
            </div>
          </div>

          <div className="overflow-auto h-[calc(100vh-73px)]">
            <div className="max-w-7xl mx-auto p-8 space-y-8">
              <Card className="border-border bg-card p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">Service location</h2>
                      <p className="text-sm text-muted-foreground">
                        Pick an organization registered by an admin. Your wait time uses the live queue for that
                        location.
                      </p>
                    </div>
                  </div>
                  {orgId && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 border-border"
                      onClick={() => {
                        setCurrentOrgId(null)
                        clearOrgId()
                        setSelectedQueue(null)
                        setGeneratedToken(null)
                        router.replace('/dashboard', { scroll: false })
                      }}
                    >
                      Change location
                    </Button>
                  )}
                </div>

                {orgsLoading && organizations.length === 0 ? (
                  <div className="mt-4 space-y-2">
                    <div className="h-4 w-48 rounded bg-muted animate-pulse" />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="h-24 rounded-lg bg-muted animate-pulse" />
                      <div className="h-24 rounded-lg bg-muted animate-pulse" />
                    </div>
                  </div>
                ) : organizations.length === 0 ? (
                  <p className="mt-4 text-sm text-muted-foreground">
                    No organizations available yet. Ask your administrator to create one.
                  </p>
                ) : !orgId ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {organizations.map((org) => (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => selectOrganization(org.id)}
                        className="rounded-lg border border-border bg-background p-4 text-left transition-colors hover:bg-muted/60 hover:border-primary/40"
                      >
                        <p className="font-medium text-foreground">{org.name}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Avg. service ~{org.avgServiceMinutes} min · {org.type}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Active: <span className="font-medium text-foreground">{selectedOrgName}</span>
                  </p>
                )}
              </Card>

              {orgId && (
                <>
                  {isHealthcareOrg && (
                    <Card className="border-border bg-card overflow-hidden">
                      <div className="border-b border-border bg-muted/40 px-6 py-4">
                        <h2 className="text-lg font-semibold text-foreground">Clinicians at this location</h2>
                        <p className="text-sm text-muted-foreground mt-1">
                          Choose a doctor when you join <span className="font-medium text-foreground">general</span>{' '}
                          or <span className="font-medium text-foreground">priority</span>. Emergency visits skip
                          doctor selection — staff assign the next available doctor (priority queue still applies).
                        </p>
                      </div>
                      <div className="p-6">
                        {doctorsLoading ? (
                          <p className="text-sm text-muted-foreground">Loading doctors…</p>
                        ) : doctors.length === 0 ? (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
                            No doctors listed yet. Ask your clinic admin to add doctors in MongoDB (or use admin API).
                            You can still join as <strong>Emergency</strong> without picking a doctor.
                          </div>
                        ) : (
                          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {doctors.map((d) => {
                              const blocked = d.fullyBooked || d.isAvailable === false
                              return (
                                <li
                                  key={d.id}
                                  className={`rounded-lg border p-4 text-left transition-colors ${
                                    blocked
                                      ? 'border-destructive/50 bg-destructive/5 opacity-90'
                                      : 'border-border bg-background hover:border-primary/30'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="font-medium text-foreground">{d.name}</p>
                                      <p className="text-xs text-muted-foreground mt-0.5">{d.specialization}</p>
                                    </div>
                                    {blocked ? (
                                      <Badge variant="destructive" className="shrink-0 text-[10px] uppercase">
                                        Not available
                                      </Badge>
                                    ) : (
                                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                                        Open
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="mt-3 text-xs text-muted-foreground">
                                    Daily slots:{' '}
                                    <span className="font-mono text-foreground">
                                      {d.currentAppointments ?? 0}/{d.maxAppointmentsPerDay ?? '—'}
                                    </span>
                                    {!blocked && typeof d.slotsRemaining === 'number' && (
                                      <span className="text-emerald-700 dark:text-emerald-400">
                                        {' '}
                                        · {d.slotsRemaining} left today
                                      </span>
                                    )}
                                  </p>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                    </Card>
                  )}

                  {isBankOrg && (
                    <Card className="border-border bg-card p-6">
                      <h2 className="text-lg font-semibold text-foreground mb-2">Banking desk types</h2>
                      <p className="text-sm text-muted-foreground mb-4">
                        Pick the service below when you request a token — queue timing uses service-specific averages.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-lg border border-border bg-muted/30 p-4">
                          <p className="font-medium text-foreground">Deposit</p>
                          <p className="text-xs text-muted-foreground mt-1">Typical ~8 min · cash &amp; cheque handling</p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-4">
                          <p className="font-medium text-foreground">Withdrawal</p>
                          <p className="text-xs text-muted-foreground mt-1">Typical ~6 min · verification</p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-4">
                          <p className="font-medium text-foreground">Account opening</p>
                          <p className="text-xs text-muted-foreground mt-1">Typical ~25 min · KYC &amp; paperwork</p>
                        </div>
                      </div>
                    </Card>
                  )}

                  <div>
                    <h2 className="text-xl font-semibold text-foreground mb-4">Select your queue</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {queueCards.map((queue) => (
                        <div
                          key={queue.id}
                          onClick={() => setSelectedQueue(queue.id)}
                          className="cursor-pointer group"
                        >
                          <Card
                            className={`p-6 transition-all duration-200 h-full ${
                              selectedQueue === queue.id
                                ? 'ring-2 ring-primary shadow-lg'
                                : 'hover:shadow-md'
                            } ${queue.highlight ? 'border-destructive/40' : 'border-border'}`}
                          >
                            <div className="text-4xl mb-3">{queue.icon}</div>
                            <h3 className="text-lg font-semibold text-foreground mb-1">{queue.name}</h3>
                            <p className="text-xs text-muted-foreground mb-2">{queue.description}</p>
                            {queue.highlight && (
                              <Badge
                                variant="outline"
                                className="mb-2 border-amber-500/50 text-amber-800 dark:text-amber-200"
                              >
                                Priority lane
                              </Badge>
                            )}
                            <p className="text-xs text-muted-foreground">Click to select</p>
                          </Card>
                        </div>
                      ))}
                    </div>
                  </div>

                  {selectedQueue && (
                    <Card className="border-border bg-card p-8">
                      <h2 className="text-xl font-semibold text-foreground mb-6">Get your token</h2>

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

                        {isBankOrg && (
                          <div className="space-y-2">
                            <Label htmlFor="bankService" className="text-foreground font-medium">
                              Banking service
                            </Label>
                            <select
                              id="bankService"
                              value={bankServiceType}
                              onChange={(e) =>
                                setBankServiceType(e.target.value as '' | 'deposit' | 'withdrawal' | 'account_opening')
                              }
                              className="w-full rounded-lg border border-border bg-background p-3 text-foreground focus:ring-2 focus:ring-primary"
                              required
                            >
                              <option value="">Select service…</option>
                              <option value="deposit">Deposit</option>
                              <option value="withdrawal">Withdrawal</option>
                              <option value="account_opening">Account opening</option>
                            </select>
                          </div>
                        )}

                        {isHealthcareOrg && (
                          <div className="space-y-2">
                            <Label htmlFor="doctor" className="text-foreground font-medium">
                              Doctor {tokenForm.emergency ? '(optional for emergency)' : '(required)'}
                            </Label>
                            <select
                              id="doctor"
                              value={doctorId}
                              onChange={(e) => setDoctorId(e.target.value)}
                              disabled={doctorsLoading || tokenForm.emergency}
                              className="w-full rounded-lg border border-border bg-background p-3 text-foreground focus:ring-2 focus:ring-primary disabled:opacity-60"
                              required={!tokenForm.emergency}
                            >
                              <option value="">{doctorsLoading ? 'Loading doctors…' : 'Select doctor…'}</option>
                              {doctors.map((d) => {
                                const blocked = d.fullyBooked || d.isAvailable === false
                                return (
                                  <option key={d.id} value={d.id} disabled={blocked}>
                                    {d.name} — {d.specialization}
                                    {blocked ? ' (fully booked / unavailable)' : ` (${d.slotsRemaining ?? '?'} slots left)`}
                                  </option>
                                )
                              })}
                            </select>
                            <p className="text-xs text-muted-foreground">
                              Emergency cases may skip doctor selection; staff assign the next available clinician.
                            </p>
                          </div>
                        )}

                        <div className="space-y-2">
                          <Label htmlFor="issue" className="text-foreground font-medium">
                            Service type / issue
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
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="priority" className="text-foreground font-medium">
                            Urgency (within this lane)
                          </Label>
                          <select
                            id="priority"
                            name="priority"
                            value={tokenForm.priority}
                            onChange={handleTokenChange}
                            className="w-full rounded-lg border border-border bg-background p-3 text-foreground focus:ring-2 focus:ring-primary"
                          >
                            <option value="normal">Normal</option>
                            <option value="urgent">Urgent</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between bg-muted/50 rounded-lg p-4">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="h-5 w-5 text-destructive" />
                            <span className="text-sm font-medium text-foreground">Emergency (highest priority)</span>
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
                          disabled={joinSubmitting}
                          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
                          size="lg"
                        >
                          {joinSubmitting ? 'Creating token…' : 'Generate token'}
                        </Button>
                      </form>
                    </Card>
                  )}

                  {generatedToken && (
                    <Card className="border-primary/50 bg-gradient-to-br from-primary/10 to-accent/10 p-8">
                      <div className="text-center space-y-6">
                        <div>
                          <p className="text-sm text-muted-foreground mb-2">Your token number</p>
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
                            <p className="text-xs text-muted-foreground mb-1">Est. wait</p>
                            <p className="font-semibold text-foreground">{generatedToken.estimated}</p>
                          </div>
                        </div>

                        <p className="text-sm text-foreground font-medium">
                          Estimated wait: {generatedToken.estimated} (updates every few seconds)
                        </p>

                        <div className="bg-card rounded-lg p-4 border border-border text-left">
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-foreground">Live status</p>
                              <p className="text-sm text-muted-foreground">
                                {generatedToken.status === 'SERVING'
                                  ? 'You are being served at the counter'
                                  : generatedToken.position <= 1
                                    ? 'You are next in line'
                                    : `${generatedToken.ahead} ahead of you in the merged queue`}
                              </p>
                            </div>
                            {generatedToken.status === 'SERVING' || generatedToken.position <= 1 ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                <BadgeCheck className="mr-1 h-4 w-4" />
                                {generatedToken.status === 'SERVING' ? 'Serving' : 'Almost there'}
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300">Waiting</Badge>
                            )}
                          </div>
                          <div className="mt-3 h-2 w-full rounded-full bg-muted">
                            <div
                              className="h-2 rounded-full bg-gradient-to-r from-primary to-accent transition-[width] duration-500"
                              style={{
                                width: `${Math.min(
                                  100,
                                  (1 - generatedToken.ahead / Math.max(generatedToken.position, 1)) * 100,
                                )}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div className="bg-card rounded-lg p-4 border border-border">
                          <p className="text-sm text-muted-foreground">Next steps</p>
                          <p className="text-foreground font-medium mt-1">
                            Please wait in the designated area. We&apos;ll call you when it&apos;s your turn.
                          </p>
                        </div>

                        <Button
                          variant="secondary"
                          className="w-full"
                          onClick={() =>
                            router.push(`/token?t=${encodeURIComponent(generatedToken.number)}`)
                          }
                        >
                          View on token page
                        </Button>

                        <Button
                          onClick={() => {
                            setGeneratedToken(null)
                            setSelectedQueue(null)
                            setTokenForm({
                              name: '',
                              phone: '',
                              issue: '',
                              priority: 'normal',
                              emergency: false,
                            })
                            toast.message('Ready for a new token')
                          }}
                          variant="outline"
                          className="w-full border-border"
                        >
                          Cancel token / get another
                        </Button>
                      </div>
                    </Card>
                  )}

                  <Card className="border-border bg-card p-8">
                    <h2 className="text-xl font-semibold text-foreground mb-2">Live queue status</h2>
                    <p className="text-sm text-muted-foreground mb-6">
                      Estimates if you joined <strong>now</strong>, using the same fair merge (up to two urgent in a
                      row) and priority-heap ordering as the server.
                    </p>

                    <div className="grid gap-6 sm:grid-cols-2">
                      <div className="space-y-3 rounded-lg border border-border p-4">
                        <h3 className="font-semibold text-foreground">General Service</h3>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Users className="h-4 w-4" />
                            <span className="text-sm">Waiting ahead of a new join: {queueStats.general.ahead}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Clock className="h-4 w-4" />
                            <span className="text-sm">Est. wait if you join: {queueStats.general.eta} min</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2">
                            <div
                              className="bg-gradient-to-r from-primary to-accent h-2 rounded-full transition-all"
                              style={{
                                width: `${Math.min(100, queueStats.general.ahead * 10)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="space-y-3 rounded-lg border border-border p-4">
                        <h3 className="font-semibold text-foreground">Priority Service</h3>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Users className="h-4 w-4" />
                            <span className="text-sm">Waiting in priority heap: {queueStats.priority.ahead}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Clock className="h-4 w-4" />
                            <span className="text-sm">Est. wait (typical priority): {queueStats.priority.eta} min</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2">
                            <div
                              className="bg-gradient-to-r from-amber-500 to-orange-500 h-2 rounded-full transition-all"
                              style={{
                                width: `${Math.min(100, queueStats.priority.ahead * 10)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </>
  )
}
