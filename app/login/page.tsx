'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BarChart3, Eye, EyeOff } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getUserRole, setUserEmail, setUserRole, type UserRole } from '@/lib/auth-client'
import { ThemeToggle } from '@/components/theme-toggle'

export default function LoginPage() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({ email: '', password: '' })
  const [role, setRole] = useState<UserRole>('customer')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const existing = getUserRole()
    if (!existing) return
    router.replace(existing === 'admin' ? '/admin' : '/dashboard')
  }, [router])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    // Demo auth: accept any credentials and route by selected role
    setError(null)

    const email = formData.email.trim().toLowerCase()
    const password = formData.password

    // Prevent signing into Customer with Admin demo credentials
    if (role === 'customer' && email === 'admin@smartqueue.com' && password === 'admin123') {
      setError('These are admin credentials. Please switch to the Admin tab to sign in.')
      return
    }

    if (role === 'admin') {
      // Demo admin credentials (replace with real auth later)
      if (email !== 'admin@smartqueue.com' || password !== 'admin123') {
        setError('Invalid admin email or password.')
        return
      }
    }

    setUserRole(role)
    setUserEmail(email)
    router.push(role === 'admin' ? '/admin' : '/dashboard')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted flex items-center justify-center px-4">
      {/* Decorative elements */}
      <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 blur-3xl"></div>
      <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-gradient-to-br from-secondary/20 to-primary/20 blur-3xl"></div>

      <div className="relative w-full max-w-md">
        <div className="absolute right-0 top-0">
          <ThemeToggle />
        </div>

        {/* Back button */}
        <Link
          href="/"
          className="mb-6 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Back to Home
        </Link>

        <Card className="border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 p-8 shadow-xl">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-accent">
                <BarChart3 className="h-7 w-7 text-primary-foreground" />
              </div>
            </div>
            <h1 className="text-2xl font-bold text-foreground">Welcome Back</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in as a Customer or Admin
            </p>
          </div>

          <Tabs value={role} onValueChange={(v) => setRole(v as UserRole)} className="mb-6">
            <TabsList className="w-full">
              <TabsTrigger value="customer" className="flex-1">
                Customer
              </TabsTrigger>
              <TabsTrigger value="admin" className="flex-1">
                Admin
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-foreground font-medium">
                Email Address
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-foreground font-medium">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 text-muted-foreground cursor-pointer hover:text-foreground transition-colors">
                <input type="checkbox" className="rounded border-border" />
                Remember me
              </label>
              <Link href="#" className="text-primary hover:text-primary/80 transition-colors">
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
              size="lg"
            >
              Continue to {role === 'admin' ? 'Admin Dashboard' : 'Customer Dashboard'}
            </Button>

            {role === 'admin' && (
              <p className="text-center text-sm text-muted-foreground">
                Need an admin account?{' '}
                <Link
                  href="/register/admin"
                  className="font-medium text-primary hover:text-primary/80 transition-colors"
                >
                  Create admin account
                </Link>
              </p>
            )}
          </form>

          {/* Divider */}
          <div className="my-6 flex items-center gap-3">
            <div className="flex-1 h-px bg-border"></div>
            <span className="text-xs text-muted-foreground uppercase tracking-wide">Or</span>
            <div className="flex-1 h-px bg-border"></div>
          </div>

          {/* Social buttons */}
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              className="border-border hover:bg-muted text-foreground"
            >
              Google
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-border hover:bg-muted text-foreground"
            >
              Microsoft
            </Button>
          </div>

          {/* Sign up link */}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link
              href="/register/user"
              className="font-medium text-primary hover:text-primary/80 transition-colors"
            >
              Create customer account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
