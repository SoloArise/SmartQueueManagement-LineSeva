'use client'

import { getAuthToken } from '@/lib/auth-client'

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000'

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH'
  body?: unknown
  auth?: boolean
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' }
  if (options.auth) {
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.message || 'API request failed')
  }
  return data as T
}

export type DoctorDto = {
  id: string
  orgId?: string
  name: string
  specialization: string
  maxAppointmentsPerDay?: number
  currentAppointments?: number
  isAvailable?: boolean
  slotsRemaining?: number
  fullyBooked?: boolean
}

export const api = {
  register(payload: {
    name: string
    email: string
    password: string
    role: 'USER' | 'ADMIN'
    orgId?: string
  }) {
    return apiRequest<{
      token: string
      user: { id: string; email: string; role: 'USER' | 'ADMIN'; orgId?: string | null }
    }>('/api/auth/register', { method: 'POST', body: payload })
  },
  login(payload: { email: string; password: string }) {
    return apiRequest<{
      token: string
      user: { id: string; email: string; role: 'USER' | 'ADMIN'; orgId?: string | null }
    }>('/api/auth/login', { method: 'POST', body: payload })
  },
  getOrganizations() {
    return apiRequest<
      Array<{ id: string; name: string; type: string; avgServiceMinutes: number; createdAt?: string }>
    >('/api/orgs', {
      auth: true,
    })
  },
  createOrganization(payload: {
    name: string
    type: string
    avgServiceMinutes: number
    bankServiceMinutes?: Record<string, number>
  }) {
    return apiRequest<{ id: string; name: string; type: string }>('/api/orgs', {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },
  listDoctors(orgId: string) {
    return apiRequest<{ doctors: DoctorDto[]; notification?: string }>(`/api/orgs/${orgId}/doctors`, {
      auth: true,
    })
  },
  createDoctor(
    orgId: string,
    payload: { name: string; specialization: string; maxAppointmentsPerDay: number },
  ) {
    return apiRequest<DoctorDto>(`/api/orgs/${orgId}/doctors`, {
      method: 'POST',
      body: payload,
      auth: true,
    })
  },
  joinQueue(
    orgId: string,
    payload: {
      customerName: string
      issue: string
      queueType?: 'NORMAL' | 'PRIORITY' | 'EMERGENCY'
      priority?: 'normal' | 'urgent' | 'emergency'
      priorityScore?: number
      doctorId?: string
      serviceType?: string
    },
  ) {
    return apiRequest<{
      id: string
      tokenNumber: string
      status: string
      estimatedWait: number
      waitTime?: number
      priority?: string
      priorityTier?: string
      queueType?: string
      notification?: string
      doctorId?: string | null
      serviceType?: string | null
    }>(`/api/orgs/${orgId}/queue/join`, { method: 'POST', body: payload, auth: true })
  },
  serveNext(orgId: string, payload?: { counterId?: string }) {
    return apiRequest<
      | {
          id: string
          tokenNumber: string
          status: string
          counterId?: string | null
        }
      | { message: string; notification?: string }
    >(`/api/orgs/${orgId}/queue/serve-next`, {
      method: 'POST',
      body: payload ?? {},
      auth: true,
    })
  },
  purgeStaleQueue(orgId: string) {
    return apiRequest<{ ok: boolean }>(`/api/orgs/${orgId}/queue/purge-stale`, {
      method: 'POST',
      auth: true,
    })
  },
  queueStatus(orgId: string) {
    return apiRequest<{
      normalCount: number
      priorityCount: number
      emergencyCount?: number
      queueLength?: number
      avgServiceMinutes: number
      totalServiceTime: number
      totalCompletedTokens: number
      totalEstimatedWaitMinutes: number
      etaJoinNormalMinutes: number
      etaJoinPriorityMinutes: number
      etaJoinEmergencyMinutes?: number
      notification?: string
      orgType?: string
    }>(`/api/orgs/${orgId}/queue/status`, { auth: true })
  },
  queueAnalytics(orgId: string) {
    return apiRequest<{
      totalTokensServed: number
      averageServiceTimeMinutes: number
      averageWaitingTimeMinutes: number
      currentQueueLength: number
      doctorWise?: Array<{ doctorId: string; tokensServed: number; avgServiceMinutes: number }>
      serviceWise?: Array<{ serviceType: string; tokensServed: number; avgServiceMinutes: number }>
      notification?: string
    }>(`/api/orgs/${orgId}/queue/analytics`, { auth: true })
  },
  tokenDetails(orgId: string, tokenId: string) {
    return apiRequest<{
      id: string
      tokenNumber: string
      customerName: string
      queueType: 'NORMAL' | 'PRIORITY' | 'EMERGENCY'
      priority?: 'normal' | 'urgent' | 'emergency'
      status: 'WAITING' | 'SERVING' | 'COMPLETED' | 'CANCELLED'
      estimatedWait: number
      queuePosition?: number
      notification?: string
    }>(`/api/orgs/${orgId}/tokens/${tokenId}`, { auth: true })
  },
  tokenPosition(orgId: string, tokenId: string) {
    return apiRequest<{ position: number; queueLength?: number; message?: string }>(
      `/api/orgs/${orgId}/tokens/${tokenId}/position`,
      { auth: true },
    )
  },
  tokenWaitTime(orgId: string, tokenId: string) {
    return apiRequest<{
      estimatedWaitMinutes: number
      wait_time?: number
      avgServiceMinutes: number
      totalServiceTime: number
      totalCompletedTokens: number
      status?: 'WAITING' | 'SERVING' | 'COMPLETED'
      queueLength?: number
      position?: number
      notification?: string
    }>(`/api/orgs/${orgId}/tokens/${tokenId}/wait-time`, {
      auth: true,
    })
  },
  cancelToken(orgId: string, tokenId: string) {
    return apiRequest<{ id: string; status: string; notification?: string }>(
      `/api/orgs/${orgId}/tokens/${tokenId}/cancel`,
      { method: 'PATCH', auth: true },
    )
  },
  completeToken(orgId: string, tokenId: string) {
    return apiRequest<{ id: string; status: string }>(`/api/orgs/${orgId}/tokens/${tokenId}/complete`, {
      method: 'PATCH',
      auth: true,
    })
  },
  history(orgId: string) {
    return apiRequest<
      Array<{ id: string; tokenNumber: string; action: string; note?: string; createdAt: string }>
    >(`/api/orgs/${orgId}/history`, { auth: true })
  },
  tokens(orgId: string) {
    return apiRequest<
      Array<{
        id: string
        tokenNumber: string
        customerName: string
        queueType: 'NORMAL' | 'PRIORITY' | 'EMERGENCY'
        priority?: string
        status: 'WAITING' | 'SERVING' | 'COMPLETED' | 'CANCELLED'
        estimatedWait: number
      }>
    >(`/api/orgs/${orgId}/tokens`, { auth: true })
  },
}
