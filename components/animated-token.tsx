'use client'

import { useEffect, useState } from 'react'

interface AnimatedTokenProps {
  number: string
  size?: 'sm' | 'md' | 'lg'
  animate?: boolean
}

export function AnimatedToken({ number, size = 'md', animate = true }: AnimatedTokenProps) {
  const [isAnimating, setIsAnimating] = useState(animate)

  useEffect(() => {
    if (animate) {
      setIsAnimating(true)
      const timer = setTimeout(() => setIsAnimating(false), 1000)
      return () => clearTimeout(timer)
    }
  }, [number, animate])

  const sizeClasses = {
    sm: 'text-3xl',
    md: 'text-5xl',
    lg: 'text-7xl',
  }

  return (
    <div
      className={`font-bold text-primary transition-all duration-500 ${sizeClasses[size]} ${
        isAnimating ? 'scale-125 animate-pulse' : 'scale-100'
      }`}
    >
      {number}
    </div>
  )
}

interface TokenCardProps {
  number: string
  queue: string
  position: number
  estimatedWait: string
  isPriority?: boolean
  isEmergency?: boolean
}

export function TokenCard({
  number,
  queue,
  position,
  estimatedWait,
  isPriority = false,
  isEmergency = false,
}: TokenCardProps) {
  const [showAnimation, setShowAnimation] = useState(true)

  useEffect(() => {
    const timer = setTimeout(() => setShowAnimation(false), 2000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      className={`relative rounded-2xl p-8 transition-all duration-500 ${
        isEmergency
          ? 'bg-gradient-to-br from-red-500 to-rose-600'
          : isPriority
            ? 'bg-gradient-to-br from-yellow-500 to-orange-600'
            : 'bg-gradient-to-br from-primary to-accent'
      }`}
    >
      {showAnimation && (
        <div className="absolute inset-0 rounded-2xl border-2 border-white/30 animate-ping opacity-75"></div>
      )}

      <div className="relative space-y-6">
        <div className="text-center">
          <p className="text-white/80 text-sm font-medium mb-2">Your Token</p>
          <AnimatedToken number={number} size="lg" animate={true} />
        </div>

        <div className="grid grid-cols-3 gap-4 bg-white/10 rounded-lg p-4 backdrop-blur-sm">
          <div className="text-center">
            <p className="text-white/70 text-xs mb-1">Queue</p>
            <p className="text-white font-semibold text-sm">{queue}</p>
          </div>
          <div className="text-center">
            <p className="text-white/70 text-xs mb-1">Position</p>
            <p className="text-white font-semibold text-sm">#{position}</p>
          </div>
          <div className="text-center">
            <p className="text-white/70 text-xs mb-1">Est. Wait</p>
            <p className="text-white font-semibold text-sm">{estimatedWait}</p>
          </div>
        </div>

        {(isPriority || isEmergency) && (
          <div className="bg-white/20 rounded-lg p-3 backdrop-blur-sm">
            <p className="text-white text-sm font-medium text-center">
              {isEmergency ? '🚨 Emergency Priority' : '⚡ Priority Queue'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
