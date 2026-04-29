'use client'

import { useEffect, useMemo, useState } from 'react'
import { Sidebar } from '@/components/sidebar'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api-client'
import { getOrgId } from '@/lib/auth-client'

type HistoryItem = {
  id: string
  tokenNumber: string
  action: string
  note?: string
  createdAt: string
}

export default function HistoryPage() {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<HistoryItem[]>([])

  useEffect(() => {
    const orgId = getOrgId()
    if (!orgId) return
    api.history(orgId).then(setItems).catch(() => setItems([]))
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((i) => i.tokenNumber.toLowerCase().includes(q) || i.action.toLowerCase().includes(q))
  }, [items, query])

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <main className="flex-1 ml-64">
        <div className="max-w-6xl mx-auto p-8 space-y-6">
          <Card className="p-6">
            <h1 className="text-2xl font-bold">Queue History</h1>
            <p className="text-sm text-muted-foreground">All queue events from backend history log.</p>
            <Input
              className="mt-4"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by token or action"
            />
          </Card>

          <Card className="p-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Token</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.tokenNumber}</TableCell>
                    <TableCell>{item.action}</TableCell>
                    <TableCell>{item.note || '-'}</TableCell>
                    <TableCell>{new Date(item.createdAt).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      </main>
    </div>
  )
}
