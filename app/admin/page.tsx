'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AdminSidebar } from '@/components/admin-sidebar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { toast } from 'sonner'
import { Trash2, Phone, Clock, Users, Check, Search, Filter, UserRound, Download, Megaphone } from 'lucide-react'
import { getUserRole } from '@/lib/auth-client'
import { getOrgId } from '@/lib/auth-client'
import { ThemeToggle } from '@/components/theme-toggle'
import { ProfileMenu } from '@/components/profile-menu'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'
import { api } from '@/lib/api-client'

interface Token {
  id: string
  number: string
  name: string
  queue: string
  status: 'waiting' | 'serving' | 'completed' | 'cancelled'
  time: string
}

const queues = [
  { id: 1, name: 'General', color: 'from-blue-500 to-indigo-600' },
  { id: 2, name: 'Priority', color: 'from-yellow-500 to-orange-600' },
  { id: 3, name: 'Emergency', color: 'from-red-500 to-rose-600' },
] as const

export default function AdminDashboard() {
  const router = useRouter()
  const [tokens, setTokens] = useState<Token[]>([])
  const [currentServing, setCurrentServing] = useState<string>('E3001')
  const [query, setQuery] = useState('')
  const [statusTab, setStatusTab] = useState<'all' | Token['status']>('all')
  const [queueFilter, setQueueFilter] = useState<'all' | (typeof queues)[number]['name']>('all')
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [deleteTokenId, setDeleteTokenId] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [counterId, setCounterId] = useState('')
  const [analytics, setAnalytics] = useState({
    totalTokensServed: 0,
    averageServiceTimeMinutes: 0,
    averageWaitingTimeMinutes: 0,
    currentQueueLength: 0,
  })

  useEffect(() => {
    const role = getUserRole()
    if (role !== 'admin') router.replace('/login')
    const savedOrgId = getOrgId()
    setOrgId(savedOrgId)
  }, [router])

  useEffect(() => {
    if (!orgId) return
    const loadTokens = async () => {
      try {
        const result = await api.tokens(orgId)
        setTokens(
          result.map((item) => ({
            id: item.id,
            number: item.tokenNumber,
            name: item.customerName,
            queue:
              item.queueType === 'EMERGENCY'
                ? 'Emergency'
                : item.queueType === 'PRIORITY'
                  ? 'Priority'
                  : 'General',
            status:
              item.status === 'SERVING'
                ? 'serving'
                : item.status === 'COMPLETED'
                  ? 'completed'
                  : item.status === 'CANCELLED'
                    ? 'cancelled'
                    : 'waiting',
            time: `${item.estimatedWait} mins`,
          })),
        )
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load tokens')
      }
    }
    loadTokens()
  }, [orgId])

  useEffect(() => {
    if (!orgId) return

    const loadAnalytics = async () => {
      try {
        const data = await api.queueAnalytics(orgId)
        setAnalytics(data)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load analytics')
      }
    }

    loadAnalytics()
    const poller = setInterval(loadAnalytics, 10000)
    return () => clearInterval(poller)
  }, [orgId])

  const getStatusColor = (status: Token['status']) => {
    switch (status) {
      case 'serving':
        return 'bg-primary/10 text-primary'
      case 'waiting':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
      case 'completed':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      case 'cancelled':
        return 'bg-muted text-muted-foreground'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const handleCallNext = async (_queueId: number) => {
    if (!orgId) return
    const served = await api.serveNext(orgId, counterId.trim() ? { counterId: counterId.trim() } : {})
    if ('message' in served) {
      toast.message(served.message)
      return
    }
    setTokens((prev) => prev.map((t) => (t.id === served.id ? { ...t, status: 'serving', time: 'In Progress' } : t)))
    setCurrentServing(served.tokenNumber)
  }

  const handleCompleteToken = async (tokenId: string) => {
    if (!orgId) return
    await api.completeToken(orgId, tokenId)
    setTokens(tokens.map((t) => (t.id === tokenId ? { ...t, status: 'completed' } : t)))
    const token = tokens.find((t) => t.id === tokenId)
    if (token) toast.success(`Completed ${token.number}`)
  }

  const handleRemoveToken = (tokenId: string) => {
    setTokens(tokens.filter((t) => t.id !== tokenId))
    const token = tokens.find((t) => t.id === tokenId)
    if (token) toast.message(`Removed ${token.number}`)
  }

  const calculateStats = () => {
    const total = tokens.length
    const serving = tokens.filter((t) => t.status === 'serving').length
    const waiting = tokens.filter((t) => t.status === 'waiting').length
    return { total, serving, waiting }
  }

  const stats = calculateStats()

  const queueMeta = useMemo(() => {
    return queues.map((q) => {
      const qTokens = tokens.filter((t) => t.queue === q.name)
      const waiting = qTokens.filter((t) => t.status === 'waiting').length
      const servingToken = qTokens.find((t) => t.status === 'serving')?.number ?? '—'
      return { ...q, waiting, servingToken }
    })
  }, [tokens])

  const statusChartData = useMemo(
    () => [
      { name: 'Waiting', value: stats.waiting },
      { name: 'Serving', value: stats.serving },
      { name: 'Completed', value: Math.max(stats.total - stats.waiting - stats.serving, 0) },
    ],
    [stats.serving, stats.total, stats.waiting],
  )

  const statusChartConfig = {
    value: {
      label: 'Tokens',
      theme: { light: 'var(--chart-1)', dark: 'var(--chart-1)' },
    },
  } satisfies ChartConfig

  const selectedToken = useMemo(
    () => tokens.find((t) => t.id === selectedTokenId) ?? null,
    [selectedTokenId, tokens],
  )

  const filteredTokens = useMemo(() => {
    const q = query.trim().toLowerCase()

    return tokens.filter((t) => {
      if (statusTab !== 'all' && t.status !== statusTab) return false
      if (queueFilter !== 'all' && t.queue !== queueFilter) return false
      if (!q) return true
      return (
        t.number.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.queue.toLowerCase().includes(q)
      )
    })
  }, [queueFilter, query, statusTab, tokens])

  return (
    <div className="flex h-screen bg-background">
      <AdminSidebar />
      <main className="flex-1 ml-64">
        {/* Top Navigation */}
        <div className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center justify-between px-8 py-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
              <p className="text-sm text-muted-foreground">LineSeva • Operations</p>
            </div>
            <div className="flex items-center gap-4">
              <ThemeToggle className="hidden sm:flex" />
              <ProfileMenu name="Admin User" role="admin" />
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="overflow-auto h-[calc(100vh-73px)]">
          <div className="max-w-7xl mx-auto p-8 space-y-8">
            {/* Analytics Overview */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Tokens Served</p>
                    <p className="text-3xl font-bold text-foreground mt-2">{analytics.totalTokensServed}</p>
                  </div>
                  <Users className="h-5 w-5 text-primary" />
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Average Service Time</p>
                    <p className="text-3xl font-bold text-foreground mt-2">{analytics.averageServiceTimeMinutes} min</p>
                  </div>
                  <Check className="h-5 w-5 text-blue-500" />
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Average Waiting Time</p>
                    <p className="text-3xl font-bold text-foreground mt-2">{analytics.averageWaitingTimeMinutes} min</p>
                  </div>
                  <Clock className="h-5 w-5 text-yellow-500" />
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Current Queue Length</p>
                    <p className="text-3xl font-bold text-foreground mt-2">{analytics.currentQueueLength}</p>
                  </div>
                  <Phone className="h-5 w-5 text-green-500" />
                </div>
              </Card>
            </div>

            {/* Insights + Quick actions */}
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="border-border bg-card p-6 lg:col-span-2">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">Status distribution</h3>
                    <p className="text-sm text-muted-foreground">Snapshot of tokens by state.</p>
                  </div>
                  <Button
                    variant="outline"
                    className="border-border"
                    onClick={() => toast.message('Export coming next: wire this to your backend')}
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Export
                  </Button>
                </div>

                <div className="mt-4 h-[220px]">
                  <ChartContainer config={statusChartConfig} className="h-full w-full">
                    <BarChart data={statusChartData} margin={{ left: 8, right: 8, top: 8 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis
                        dataKey="name"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={10}
                      />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="value" fill="var(--color-value)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <h3 className="text-lg font-semibold text-foreground">Quick actions</h3>
                <p className="text-sm text-muted-foreground">Common ops for busy hours.</p>
                <div className="mt-4 grid gap-2">
                  <Button
                    className="justify-start"
                    onClick={() => toast.success('Announcement sent', { description: 'Demo action (no backend yet).' })}
                  >
                    <Megaphone className="mr-2 h-4 w-4" />
                    Send announcement
                  </Button>
                  <Button
                    variant="outline"
                    className="justify-start border-border"
                    onClick={() => {
                      setQuery('')
                      setQueueFilter('all')
                      setStatusTab('waiting')
                      toast.message('Showing waiting tokens')
                    }}
                  >
                    <Users className="mr-2 h-4 w-4" />
                    Focus waiting list
                  </Button>
                </div>
              </Card>
            </div>

            {/* Filters */}
            <Card className="border-border bg-card p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="relative w-full sm:w-[360px]">
                    <Search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search token, name, or queue…"
                      className="pl-9"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Filter className="text-muted-foreground h-4 w-4" />
                    <Select
                      value={queueFilter}
                      onValueChange={(v) => setQueueFilter(v as typeof queueFilter)}
                    >
                      <SelectTrigger className="w-full sm:w-[200px]">
                        <SelectValue placeholder="All queues" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All queues</SelectItem>
                        {queues.map((q) => (
                          <SelectItem key={q.id} value={q.name}>
                            {q.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as typeof statusTab)}>
                  <TabsList>
                    <TabsTrigger value="all">All</TabsTrigger>
                    <TabsTrigger value="waiting">Waiting</TabsTrigger>
                    <TabsTrigger value="serving">Serving</TabsTrigger>
                    <TabsTrigger value="completed">Completed</TabsTrigger>
                    <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </Card>

            <Card className="border-border bg-card p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-4 max-w-xl">
                <div className="flex-1 space-y-2">
                  <label htmlFor="counter-id" className="text-sm font-medium text-foreground">
                    Counter ID (multi-counter)
                  </label>
                  <Input
                    id="counter-id"
                    value={counterId}
                    onChange={(e) => setCounterId(e.target.value)}
                    placeholder="e.g. Desk-2"
                  />
                  <p className="text-xs text-muted-foreground">
                    Stored on the served token so dashboards know which desk is busy.
                  </p>
                </div>
              </div>
            </Card>

            {/* Queue Sections */}
            <div className="grid gap-6 lg:grid-cols-3">
              {queueMeta.map((queue) => (
                <Card key={queue.id} className="border-border bg-card p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-foreground">{queue.name}</h3>
                      <p className="text-sm text-muted-foreground">{queue.waiting} waiting</p>
                    </div>
                    <Badge className={`bg-gradient-to-r ${queue.color}`}>
                      {queue.waiting}
                    </Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="bg-muted/50 rounded-lg p-3">
                      <p className="text-xs text-muted-foreground mb-1">Current Serving</p>
                      <p className="text-lg font-bold text-foreground">{queue.servingToken}</p>
                    </div>

                    <Button
                      onClick={() => handleCallNext(queue.id)}
                      className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      size="sm"
                    >
                      Call Next Token
                    </Button>
                  </div>
                </Card>
              ))}
            </div>

            {/* Tokens Table */}
            <Card className="border-border bg-card p-6">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-semibold text-foreground">Tokens</h2>
                  <p className="text-sm text-muted-foreground">
                    Click a row to view details and take actions.
                  </p>
                </div>
                <Badge className="bg-muted text-muted-foreground">
                  {filteredTokens.length} shown
                </Badge>
              </div>

              {filteredTokens.length === 0 ? (
                <Empty className="border-border bg-background/50">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <UserRound />
                    </EmptyMedia>
                    <EmptyTitle>No tokens found</EmptyTitle>
                    <EmptyDescription>
                      Try clearing filters or searching for a different token.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setQuery('')
                        setQueueFilter('all')
                        setStatusTab('all')
                      }}
                    >
                      Clear filters
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-foreground font-semibold">Token</TableHead>
                        <TableHead className="text-foreground font-semibold">Name</TableHead>
                        <TableHead className="text-foreground font-semibold">Queue</TableHead>
                        <TableHead className="text-foreground font-semibold">Status</TableHead>
                        <TableHead className="text-foreground font-semibold">Time</TableHead>
                        <TableHead className="text-foreground font-semibold">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredTokens.map((token) => (
                        <TableRow
                          key={token.id}
                          className="border-border hover:bg-muted/50 cursor-pointer"
                          onClick={() => {
                            setSelectedTokenId(token.id)
                            setIsDetailsOpen(true)
                          }}
                        >
                          <TableCell className="font-semibold text-foreground">{token.number}</TableCell>
                          <TableCell className="text-foreground">{token.name}</TableCell>
                          <TableCell className="text-foreground">{token.queue}</TableCell>
                          <TableCell>
                            <Badge className={getStatusColor(token.status)}>
                              {token.status.charAt(0).toUpperCase() + token.status.slice(1)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{token.time}</TableCell>
                          <TableCell className="space-x-2">
                            {token.status === 'serving' && (
                              <Button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleCompleteToken(token.id)
                                }}
                                size="sm"
                                variant="outline"
                                className="border-emerald-500/50 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                              >
                                Complete
                              </Button>
                            )}
                            <Button
                              onClick={(e) => {
                                e.stopPropagation()
                                setDeleteTokenId(token.id)
                              }}
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </div>
        </div>
      </main>

      {/* Token Details Drawer */}
      <Sheet
        open={isDetailsOpen}
        onOpenChange={(open) => {
          setIsDetailsOpen(open)
          if (!open) setSelectedTokenId(null)
        }}
      >
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Token details</SheetTitle>
            <SheetDescription>Review token info and take actions.</SheetDescription>
          </SheetHeader>

          {selectedToken ? (
            <div className="px-4 pb-4 space-y-6">
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Token</p>
                    <p className="text-2xl font-bold text-foreground">{selectedToken.number}</p>
                  </div>
                  <Badge className={getStatusColor(selectedToken.status)}>
                    {selectedToken.status.charAt(0).toUpperCase() + selectedToken.status.slice(1)}
                  </Badge>
                </div>

                <div className="mt-4 grid gap-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Name</span>
                    <span className="text-foreground font-medium">{selectedToken.name}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Queue</span>
                    <span className="text-foreground font-medium">{selectedToken.queue}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">ETA / Time</span>
                    <span className="text-foreground font-medium">{selectedToken.time}</span>
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                {selectedToken.status === 'serving' ? (
                  <Button
                    variant="outline"
                    className="justify-start border-emerald-500/50 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                    onClick={() => handleCompleteToken(selectedToken.id)}
                  >
                    <Check className="mr-2 h-4 w-4" />
                    Mark as completed
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="justify-start"
                    onClick={() => toast.message('Tip: Use “Call Next Token” in queue cards to serve next')}
                  >
                    <Phone className="mr-2 h-4 w-4" />
                    Call next from queue
                  </Button>
                )}

                <Button
                  variant="ghost"
                  className="justify-start text-destructive hover:bg-destructive/10"
                  onClick={() => setDeleteTokenId(selectedToken.id)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove token
                </Button>
              </div>
            </div>
          ) : (
            <div className="px-4 pb-4">
              <Empty className="border-border">
                <EmptyHeader>
                  <EmptyTitle>Select a token</EmptyTitle>
                  <EmptyDescription>Click a token row to view details.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Confirm delete */}
      <AlertDialog open={deleteTokenId !== null} onOpenChange={(open) => !open && setDeleteTokenId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this token?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the token from the list. You can’t undo this action.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTokenId === null) return
                handleRemoveToken(deleteTokenId)
                if (selectedTokenId === deleteTokenId) {
                  setIsDetailsOpen(false)
                  setSelectedTokenId(null)
                }
                setDeleteTokenId(null)
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
