'use client'

export type UserRole = 'admin' | 'customer'

const STORAGE_KEY = 'sq.role'
const EMAIL_KEY = 'sq.email'

export function getUserRole(): UserRole | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    if (value === 'admin' || value === 'customer') return value
    return null
  } catch {
    return null
  }
}

export function setUserRole(role: UserRole) {
  try {
    window.localStorage.setItem(STORAGE_KEY, role)
  } catch {
    // ignore
  }
}

export function clearUserRole() {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function getUserEmail(): string | null {
  try {
    const value = window.localStorage.getItem(EMAIL_KEY)
    return value ? value : null
  } catch {
    return null
  }
}

export function setUserEmail(email: string) {
  try {
    window.localStorage.setItem(EMAIL_KEY, email)
  } catch {
    // ignore
  }
}

export function clearUserEmail() {
  try {
    window.localStorage.removeItem(EMAIL_KEY)
  } catch {
    // ignore
  }
}

export function clearSession() {
  clearUserRole()
  clearUserEmail()
}

