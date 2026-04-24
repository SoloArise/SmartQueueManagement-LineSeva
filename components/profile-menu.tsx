'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronDown, LogOut, Trash2, User } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { clearSession, getUserEmail, type UserRole } from '@/lib/auth-client'

export function ProfileMenu({
  name,
  role,
}: {
  name: string
  role: UserRole
}) {
  const router = useRouter()
  const email = getUserEmail()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [verifyEmail, setVerifyEmail] = useState('')

  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    const a = parts[0]?.[0] ?? 'U'
    const b = parts[1]?.[0] ?? ''
    return (a + b).toUpperCase()
  }, [name])

  const canDelete =
    !!email && verifyEmail.trim().toLowerCase() === email.trim().toLowerCase()

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-10 px-2 gap-2">
            <Avatar className="size-8">
              <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
            </Avatar>
            <div className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-sm font-medium text-foreground">{name}</span>
              <span className="text-xs text-muted-foreground">
                {role === 'admin' ? 'Admin' : 'Customer'}
              </span>
            </div>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex items-center gap-2">
            <User className="h-4 w-4 text-muted-foreground" />
            Profile
          </DropdownMenuLabel>
          {email && (
            <div className="px-2 pb-2">
              <Badge className="bg-muted text-muted-foreground w-full justify-center">
                {email}
              </Badge>
            </div>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              clearSession()
              toast.message('Logged out')
              router.push('/login')
            }}
          >
            <LogOut className="h-4 w-4" />
            Logout
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              setVerifyEmail('')
              setDeleteOpen(true)
            }}
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete your local demo account data and log you out. To confirm,
              type your email below.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Email verification</p>
            <Input
              value={verifyEmail}
              onChange={(e) => setVerifyEmail(e.target.value)}
              placeholder={email ?? 'your@email.com'}
              aria-label="Type your email to confirm deletion"
            />
            {!email && (
              <p className="text-xs text-muted-foreground">
                No email found for this session. Please sign in again so we can verify.
              </p>
            )}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
              disabled={!canDelete}
              onClick={() => {
                clearSession()
                toast.success('Account deleted', { description: 'You have been logged out.' })
                router.push('/')
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

