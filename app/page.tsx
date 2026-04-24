'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ThemeToggle } from '@/components/theme-toggle'
import { Shield, Ticket } from 'lucide-react'
export default function HomePage() {
  return (
    <div className="relative min-h-screen bg-gradient-to-br from-background via-background to-muted px-4 py-12">
      <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 blur-3xl" />
      <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-gradient-to-br from-secondary/20 to-primary/20 blur-3xl" />

      <div className="relative mx-auto flex w-full max-w-3xl flex-col items-center gap-10">
        <div className="absolute right-0 top-0">
          <ThemeToggle />
        </div>

        <div className="text-center">
          <h1 className="text-3xl font-bold text-foreground sm:text-4xl">
            LineSeva
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            Choose how you want to continue.
          </p>
        </div>

        <div className="grid w-full gap-4 md:grid-cols-2">
          <Card className="border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 p-8">
            <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent shadow-sm">
              <Ticket className="h-6 w-6 text-primary-foreground" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">Customer</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Generate a token, track your position, and get updates.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Button asChild className="w-full">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild variant="outline" className="w-full border-border">
                <Link href="/register/user">Create customer account</Link>
              </Button>
              <Button asChild variant="secondary" className="w-full">
                <Link href="/token">Track token</Link>
              </Button>
            </div>
          </Card>

          <Card className="border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 p-8">
            <div className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent shadow-sm">
              <Shield className="h-6 w-6 text-primary-foreground" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">Admin</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Manage queues, call next tokens, and view analytics.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Button asChild className="w-full">
                <Link href="/login">Admin sign in</Link>
              </Button>
              <Button asChild variant="outline" className="w-full border-border">
                <Link href="/register/admin">Create admin account</Link>
              </Button>
            </div>
          </Card>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Tip: If you’re already signed in, use Logout in the sidebar.
        </p>
      </div>
    </div>
  )
}
