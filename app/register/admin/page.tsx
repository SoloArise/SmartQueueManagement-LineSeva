'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BarChart3, Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { clearEphemeralQueueClientState, setAuthToken, setUserEmail, setUserId } from '@/lib/auth-client'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { api } from '@/lib/api-client'

export default function AdminRegisterPage() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    organization: '',
    industry: '',
    industryOther: '',
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match')
      return
    }
    const finalIndustry =
      formData.industry === 'other'
        ? formData.industryOther.trim() || 'Other'
        : formData.industry
    setLoading(true)
    try {
      const org = await api.createOrganization({
        name: formData.organization,
        type: finalIndustry || 'general',
        avgServiceMinutes: 5,
      })
      const response = await api.register({
        name: formData.name,
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        role: 'ADMIN',
        orgId: org.id,
      })
      clearEphemeralQueueClientState()
      setUserEmail(response.user.email)
      setUserId(response.user.id)
      setAuthToken(response.token)
      toast.success('Admin account created', {
        description: 'Organization details saved. Please sign in to continue.',
      })
      setTimeout(() => {
        router.push('/login')
      }, 700)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted flex items-center justify-center px-4 py-8">
      {/* Decorative elements */}
      <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 blur-3xl"></div>
      <div className="absolute -bottom-40 -left-40 h-80 w-80 rounded-full bg-gradient-to-br from-secondary/20 to-primary/20 blur-3xl"></div>

      <div className="relative w-full max-w-md">
        {/* Back button */}
        <Link
          href="/register"
          className="mb-6 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Back
        </Link>

        <Card className="border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 p-8 shadow-xl">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-accent">
                <BarChart3 className="h-7 w-7 text-primary-foreground" />
              </div>
            </div>
            <h1 className="text-2xl font-bold text-foreground">Admin Registration</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Create your admin account to manage queues
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-foreground font-medium">
                Full Name
              </Label>
              <Input
                id="name"
                name="name"
                type="text"
                placeholder="John Doe"
                value={formData.name}
                onChange={handleChange}
                className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-foreground font-medium">
                Email Address
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@company.com"
                value={formData.email}
                onChange={handleChange}
                className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="organization" className="text-foreground font-medium">
                Organization Name
              </Label>
              <Input
                id="organization"
                name="organization"
                type="text"
                placeholder="Your Company"
                value={formData.organization}
                onChange={handleChange}
                className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="industry" className="text-foreground font-medium">
                Industry
              </Label>
              <Select value={formData.industry} onValueChange={(value) => handleSelectChange('industry', value)}>
                <SelectTrigger className="border-border bg-background text-foreground">
                  <SelectValue placeholder="Select your industry" />
                </SelectTrigger>
                <SelectContent className="border-border bg-card">
                  <SelectItem value="banking">Banking</SelectItem>
                  <SelectItem value="healthcare">Healthcare</SelectItem>
                  <SelectItem value="retail">Retail</SelectItem>
                  <SelectItem value="government">Government</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.industry === 'other' && (
              <div className="space-y-2">
                <Label htmlFor="industryOther" className="text-foreground font-medium">
                  Specify industry
                </Label>
                <Input
                  id="industryOther"
                  name="industryOther"
                  type="text"
                  placeholder="e.g., Education, Hospitality, Telecom…"
                  value={formData.industryOther}
                  onChange={handleChange}
                  className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary"
                  required
                />
              </div>
            )}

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
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-foreground font-medium">
                Confirm Password
              </Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                placeholder="••••••••"
                value={formData.confirmPassword}
                onChange={handleChange}
                className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary"
                required
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer hover:text-foreground transition-colors">
              <input type="checkbox" className="rounded border-border" required />
              I agree to the Terms of Service and Privacy Policy
            </label>

            <Button
              type="submit"
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
              size="lg"
              disabled={loading}
            >
              {loading ? 'Creating admin account...' : 'Create Admin Account'}
            </Button>
          </form>

          {/* Sign in link */}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-primary hover:text-primary/80 transition-colors">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
