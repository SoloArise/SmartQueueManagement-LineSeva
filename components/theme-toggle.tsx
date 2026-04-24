'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Sun } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  const current = theme === 'system' ? resolvedTheme : theme
  const isDark = current === 'dark'

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Sun className={cn('h-4 w-4', isDark ? 'text-muted-foreground' : 'text-foreground')} />
      <Switch
        aria-label="Toggle theme"
        checked={mounted ? isDark : false}
        onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
      />
      <Moon className={cn('h-4 w-4', isDark ? 'text-foreground' : 'text-muted-foreground')} />
    </div>
  )
}

