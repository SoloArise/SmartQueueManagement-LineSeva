'use client'

import { useState } from 'react'
import { Sidebar } from '@/components/sidebar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Search, Download, Filter } from 'lucide-react'

interface TokenHistory {
  id: number
  token: string
  name: string
  queue: string
  checkedIn: string
  served: string
  waitTime: string
  serviceTime: string
  status: 'completed' | 'no-show'
}

const mockHistory: TokenHistory[] = [
  {
    id: 1,
    token: 'A1001',
    name: 'John Smith',
    queue: 'General',
    checkedIn: '09:15 AM',
    served: '09:28 AM',
    waitTime: '13 min',
    serviceTime: '5 min',
    status: 'completed',
  },
  {
    id: 2,
    token: 'A1002',
    name: 'Sarah Johnson',
    queue: 'General',
    checkedIn: '09:20 AM',
    served: '09:35 AM',
    waitTime: '15 min',
    serviceTime: '8 min',
    status: 'completed',
  },
  {
    id: 3,
    token: 'P2001',
    name: 'Mike Chen',
    queue: 'Priority',
    checkedIn: '09:10 AM',
    served: '09:18 AM',
    waitTime: '8 min',
    serviceTime: '10 min',
    status: 'completed',
  },
  {
    id: 4,
    token: 'A1003',
    name: 'Emma Davis',
    queue: 'General',
    checkedIn: '09:25 AM',
    served: '-',
    waitTime: '-',
    serviceTime: '-',
    status: 'no-show',
  },
  {
    id: 5,
    token: 'E3001',
    name: 'Emergency Case',
    queue: 'Emergency',
    checkedIn: '09:05 AM',
    served: '09:08 AM',
    waitTime: '3 min',
    serviceTime: '12 min',
    status: 'completed',
  },
  {
    id: 6,
    token: 'P2002',
    name: 'Alex Brown',
    queue: 'Priority',
    checkedIn: '09:30 AM',
    served: '09:42 AM',
    waitTime: '12 min',
    serviceTime: '7 min',
    status: 'completed',
  },
  {
    id: 7,
    token: 'A1004',
    name: 'Lisa Anderson',
    queue: 'General',
    checkedIn: '09:35 AM',
    served: '09:55 AM',
    waitTime: '20 min',
    serviceTime: '6 min',
    status: 'completed',
  },
  {
    id: 8,
    token: 'C4001',
    name: 'Robert Wilson',
    queue: 'Consultation',
    checkedIn: '09:40 AM',
    served: '10:05 AM',
    waitTime: '25 min',
    serviceTime: '15 min',
    status: 'completed',
  },
]

export default function HistoryPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [filterQueue, setFilterQueue] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')

  const filteredHistory = mockHistory.filter((item) => {
    const matchesSearch =
      item.token.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.name.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesQueue = filterQueue === 'all' || item.queue === filterQueue
    const matchesStatus = filterStatus === 'all' || item.status === filterStatus
    return matchesSearch && matchesQueue && matchesStatus
  })

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800'
      case 'no-show':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <main className="flex-1 ml-64">
        {/* Top Navigation */}
        <div className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center justify-between px-8 py-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Token History</h1>
              <p className="text-sm text-muted-foreground">View all processed tokens</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm font-medium text-foreground">Admin User</p>
                <p className="text-xs text-muted-foreground">Manager</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-primary to-accent"></div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="overflow-auto h-[calc(100vh-73px)]">
          <div className="max-w-7xl mx-auto p-8 space-y-6">
            {/* Stats Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-border bg-card p-6">
                <p className="text-sm text-muted-foreground mb-2">Total Processed</p>
                <p className="text-3xl font-bold text-foreground">{mockHistory.length}</p>
              </Card>
              <Card className="border-border bg-card p-6">
                <p className="text-sm text-muted-foreground mb-2">Completed</p>
                <p className="text-3xl font-bold text-green-600">
                  {mockHistory.filter((h) => h.status === 'completed').length}
                </p>
              </Card>
              <Card className="border-border bg-card p-6">
                <p className="text-sm text-muted-foreground mb-2">No-Shows</p>
                <p className="text-3xl font-bold text-red-600">
                  {mockHistory.filter((h) => h.status === 'no-show').length}
                </p>
              </Card>
              <Card className="border-border bg-card p-6">
                <p className="text-sm text-muted-foreground mb-2">Avg Wait Time</p>
                <p className="text-3xl font-bold text-foreground">15 min</p>
              </Card>
            </div>

            {/* Filters & Search */}
            <Card className="border-border bg-card p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex-1 space-y-2">
                  <label className="text-sm font-medium text-foreground">Search</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input
                      type="text"
                      placeholder="Search by token or name..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 border-border bg-background text-foreground placeholder:text-muted-foreground"
                    />
                  </div>
                </div>

                <div className="flex gap-3">
                  <Select value={filterQueue} onValueChange={setFilterQueue}>
                    <SelectTrigger className="w-40 border-border bg-background text-foreground">
                      <SelectValue placeholder="Queue" />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-card">
                      <SelectItem value="all">All Queues</SelectItem>
                      <SelectItem value="General">General</SelectItem>
                      <SelectItem value="Priority">Priority</SelectItem>
                      <SelectItem value="Emergency">Emergency</SelectItem>
                      <SelectItem value="Consultation">Consultation</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-40 border-border bg-background text-foreground">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-card">
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="no-show">No-Show</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    variant="outline"
                    className="border-border hover:bg-muted gap-2"
                  >
                    <Download className="h-4 w-4" />
                    Export
                  </Button>
                </div>
              </div>
            </Card>

            {/* History Table */}
            <Card className="border-border bg-card">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-foreground font-semibold">Token</TableHead>
                      <TableHead className="text-foreground font-semibold">Name</TableHead>
                      <TableHead className="text-foreground font-semibold">Queue</TableHead>
                      <TableHead className="text-foreground font-semibold">Checked In</TableHead>
                      <TableHead className="text-foreground font-semibold">Served</TableHead>
                      <TableHead className="text-foreground font-semibold">Wait Time</TableHead>
                      <TableHead className="text-foreground font-semibold">Service Time</TableHead>
                      <TableHead className="text-foreground font-semibold">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredHistory.length > 0 ? (
                      filteredHistory.map((item) => (
                        <TableRow key={item.id} className="border-border hover:bg-muted/50">
                          <TableCell className="font-semibold text-foreground">{item.token}</TableCell>
                          <TableCell className="text-foreground">{item.name}</TableCell>
                          <TableCell className="text-foreground">{item.queue}</TableCell>
                          <TableCell className="text-muted-foreground">{item.checkedIn}</TableCell>
                          <TableCell className="text-muted-foreground">{item.served}</TableCell>
                          <TableCell className="text-muted-foreground">{item.waitTime}</TableCell>
                          <TableCell className="text-muted-foreground">{item.serviceTime}</TableCell>
                          <TableCell>
                            <Badge className={getStatusColor(item.status)}>
                              {item.status === 'completed' ? 'Completed' : 'No-Show'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                          No tokens found matching your search criteria
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}
