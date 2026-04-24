'use client'

import { useEffect, useState } from 'react'

interface QueueIndicator {
  id: string
  name: string
  count: number
  estimated: number
  status: 'low' | 'medium' | 'high' | 'busy'
}

interface LiveQueueIndicatorProps {
  queue: QueueIndicator
  isLive?: boolean
}

export function LiveQueueIndicator({ queue, isLive = true }: LiveQueueIndicatorProps) {
  const [count, setCount] = useState(queue.count)
  const [pulse, setPulse] = useState(false)

  useEffect(() => {
    if (!isLive) return

    const interval = setInterval(() => {
      setCount((prev) => {
        const change = Math.floor(Math.random() * 3) - 1
        return Math.max(0, prev + change)
      })
      setPulse(true)
      setTimeout(() => setPulse(false), 300)
    }, 5000)

    return () => clearInterval(interval)
  }, [isLive])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'low':
        return { bg: 'bg-green-100', border: 'border-green-300', text: 'text-green-700', indicator: 'bg-green-500' }
      case 'medium':
        return { bg: 'bg-yellow-100', border: 'border-yellow-300', text: 'text-yellow-700', indicator: 'bg-yellow-500' }
      case 'high':
        return { bg: 'bg-orange-100', border: 'border-orange-300', text: 'text-orange-700', indicator: 'bg-orange-500' }
      case 'busy':
        return { bg: 'bg-red-100', border: 'border-red-300', text: 'text-red-700', indicator: 'bg-red-500' }
      default:
        return { bg: 'bg-gray-100', border: 'border-gray-300', text: 'text-gray-700', indicator: 'bg-gray-500' }
    }
  }

  const colors = getStatusColor(queue.status)

  return (
    <div className={`${colors.bg} ${colors.border} border rounded-lg p-4 transition-all duration-300 ${pulse ? 'scale-105' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className={`font-semibold ${colors.text}`}>{queue.name}</h3>
          <div className={`${colors.indicator} rounded-full h-2 w-2`}></div>
        </div>
        {isLive && <span className="text-xs font-medium text-muted-foreground">Live</span>}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-muted-foreground mb-1">In Queue</p>
          <p className={`text-2xl font-bold ${colors.text} transition-all duration-300`}>{count}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-1">Est. Wait</p>
          <p className={`text-2xl font-bold ${colors.text}`}>{queue.estimated} min</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-3 h-1.5 bg-white/50 rounded-full overflow-hidden">
        <div
          className={`${colors.indicator} h-full rounded-full transition-all duration-500`}
          style={{ width: `${Math.min((count / 20) * 100, 100)}%` }}
        ></div>
      </div>
    </div>
  )
}

interface LiveQueueStatusProps {
  queues: QueueIndicator[]
}

export function LiveQueueStatus({ queues }: LiveQueueStatusProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {queues.map((queue) => (
        <LiveQueueIndicator key={queue.id} queue={queue} isLive={true} />
      ))}
    </div>
  )
}
