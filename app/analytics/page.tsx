'use client'

import { Sidebar } from '@/components/sidebar'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { TrendingUp, Users, Clock, AlertCircle } from 'lucide-react'

const queueLoadData = [
  { time: '08:00', load: 12 },
  { time: '09:00', load: 28 },
  { time: '10:00', load: 45 },
  { time: '11:00', load: 62 },
  { time: '12:00', load: 78 },
  { time: '13:00', load: 65 },
  { time: '14:00', load: 52 },
  { time: '15:00', load: 38 },
  { time: '16:00', load: 25 },
  { time: '17:00', load: 18 },
]

const tokensPerQueueData = [
  { queue: 'General', tokens: 285 },
  { queue: 'Priority', tokens: 94 },
  { queue: 'Emergency', tokens: 28 },
  { queue: 'Consultation', tokens: 156 },
]

const queueDistribution = [
  { name: 'General', value: 58, color: '#4F46E5' },
  { name: 'Priority', value: 19, color: '#F59E0B' },
  { name: 'Emergency', value: 6, color: '#EF4444' },
  { name: 'Consultation', value: 32, color: '#A855F7' },
]

const peakHours = [
  { hour: '10:00 - 11:00', customers: 62 },
  { hour: '11:00 - 12:00', customers: 78 },
  { hour: '12:00 - 13:00', customers: 75 },
]

export default function AnalyticsPage() {
  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <main className="flex-1 ml-64">
        {/* Top Navigation */}
        <div className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center justify-between px-8 py-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Analytics</h1>
              <p className="text-sm text-muted-foreground">Queue Performance & Insights</p>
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
          <div className="max-w-7xl mx-auto p-8 space-y-8">
            {/* Overview Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Served</p>
                    <p className="text-3xl font-bold text-foreground mt-2">563</p>
                    <p className="text-xs text-muted-foreground mt-2">Today</p>
                  </div>
                  <Users className="h-5 w-5 text-primary" />
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Avg Wait Time</p>
                    <p className="text-3xl font-bold text-foreground mt-2">12 min</p>
                    <p className="text-xs text-green-600 mt-2">↓ 8% from yesterday</p>
                  </div>
                  <Clock className="h-5 w-5 text-green-500" />
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Peak Hours</p>
                    <p className="text-3xl font-bold text-foreground mt-2">10-12 AM</p>
                    <p className="text-xs text-muted-foreground mt-2">High traffic period</p>
                  </div>
                  <TrendingUp className="h-5 w-5 text-yellow-500" />
                </div>
              </Card>

              <Card className="border-border bg-card p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Efficiency</p>
                    <p className="text-3xl font-bold text-foreground mt-2">94%</p>
                    <p className="text-xs text-green-600 mt-2">↑ 3% from last week</p>
                  </div>
                  <AlertCircle className="h-5 w-5 text-blue-500" />
                </div>
              </Card>
            </div>

            {/* Charts Section */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Queue Load Over Time */}
              <Card className="border-border bg-card p-6">
                <h3 className="text-lg font-semibold text-foreground mb-6">Queue Load Over Time</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={queueLoadData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="time" stroke="var(--muted-foreground)" />
                    <YAxis stroke="var(--muted-foreground)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.75rem',
                      }}
                      labelStyle={{ color: 'var(--foreground)' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="load"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Card>

              {/* Tokens Per Queue */}
              <Card className="border-border bg-card p-6">
                <h3 className="text-lg font-semibold text-foreground mb-6">Tokens Per Queue</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={tokensPerQueueData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="queue" stroke="var(--muted-foreground)" />
                    <YAxis stroke="var(--muted-foreground)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.75rem',
                      }}
                      labelStyle={{ color: 'var(--foreground)' }}
                    />
                    <Bar dataKey="tokens" fill="var(--primary)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            {/* Queue Distribution & Peak Hours */}
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Distribution Pie */}
              <Card className="border-border bg-card p-6 lg:col-span-2">
                <h3 className="text-lg font-semibold text-foreground mb-6">Queue Distribution</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={queueDistribution}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, value }) => `${name} (${value})`}
                      outerRadius={100}
                      fill="var(--primary)"
                      dataKey="value"
                    >
                      {queueDistribution.map((entry) => (
                        <Cell key={`cell-${entry.name}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.75rem',
                      }}
                      labelStyle={{ color: 'var(--foreground)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </Card>

              {/* Peak Hours */}
              <Card className="border-border bg-card p-6">
                <h3 className="text-lg font-semibold text-foreground mb-6">Peak Hours</h3>
                <div className="space-y-4">
                  {peakHours.map((item, index) => (
                    <div key={index} className="bg-muted/50 rounded-lg p-4">
                      <p className="text-sm text-muted-foreground mb-2">{item.hour}</p>
                      <div className="flex items-end justify-between">
                        <p className="text-2xl font-bold text-foreground">{item.customers}</p>
                        <div
                          className="h-10 bg-gradient-to-r from-primary to-accent rounded"
                          style={{ width: `${(item.customers / 80) * 100}px` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Insights */}
            <Card className="border-border bg-gradient-to-br from-primary/10 to-accent/10 p-6 border-primary/30">
              <h3 className="text-lg font-semibold text-foreground mb-4">Key Insights</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Busiest Period</p>
                  <p className="font-semibold text-foreground">10 AM - 12 PM</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Most Used Queue</p>
                  <p className="font-semibold text-foreground">General Service (58%)</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Recommendation</p>
                  <p className="font-semibold text-foreground">Add staff during peak hours</p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}
