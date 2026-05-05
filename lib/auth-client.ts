'use client'

export type UserRole = 'admin' | 'customer'

const STORAGE_KEY = 'sq.role'
const EMAIL_KEY = 'sq.email'
const TOKEN_KEY = 'sq.token'
const USER_ID_KEY = 'sq.userId'
const ORG_ID_KEY = 'sq.orgId'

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
  clearEphemeralQueueClientState()
  clearUserRole()
  clearUserEmail()
  clearAuthToken()
  clearUserId()
  clearOrgId()
}

const ORGS_CACHE_KEY = 'sq.orgs-cache-v1'

/** Drop cached queue/org UI state so a new login never inherits another session's tokens. */
export function clearEphemeralQueueClientState() {
  try {
    window.localStorage.removeItem('sq.lastTokenId')
    window.sessionStorage.removeItem(ORGS_CACHE_KEY)
    window.localStorage.removeItem(ORG_ID_KEY)
  } catch {
    // ignore
  }
}

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string) {
  try {
    window.localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // ignore
  }
}

export function clearAuthToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore
  }
}

export function getUserId(): string | null {
  try {
    return window.localStorage.getItem(USER_ID_KEY)
  } catch {
    return null
  }
}

export function setUserId(userId: string) {
  try {
    window.localStorage.setItem(USER_ID_KEY, userId)
  } catch {
    // ignore
  }
}

export function clearUserId() {
  try {
    window.localStorage.removeItem(USER_ID_KEY)
  } catch {
    // ignore
  }
}

export function getOrgId(): string | null {
  try {
    return window.localStorage.getItem(ORG_ID_KEY)
  } catch {
    return null
  }
}

export function setOrgId(orgId: string) {
  try {
    window.localStorage.setItem(ORG_ID_KEY, orgId)
  } catch {
    // ignore
  }
}

export function clearOrgId() {
  try {
    window.localStorage.removeItem(ORG_ID_KEY)
  } catch {
    // ignore
  }
}

