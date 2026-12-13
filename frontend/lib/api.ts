export type ApiEvent = {
  id: number
  event_code: string
  name: string
  venue: string
  category: string
  date_time: string
  ticket_price: string | number
  seats_available: number
}

export type EventPayload = Omit<ApiEvent, 'id' | 'ticket_price' | 'seats_available'> & {
  ticket_price: number
  seats_available: number
}

export type ApiBooking = {
  id: number
  event: number
  tickets: number
  total_price: string | number
  status: 'confirmed' | 'cancelled'
  created_at: string
}

export type CurrentUser = {
  username: string
  is_staff: boolean
}

type Tokens = { access: string; refresh: string }

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8000/api')
  .replace(/\/+$/, '')
const accessKey = 'ticketflow.access'
const refreshKey = 'ticketflow.refresh'
let refreshRequest: Promise<boolean> | null = null

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export function getTokens(): Tokens | null {
  if (typeof window === 'undefined') return null
  const access = window.localStorage.getItem(accessKey)
  const refresh = window.localStorage.getItem(refreshKey)
  return access && refresh ? { access, refresh } : null
}

export function saveTokens(tokens: Tokens) {
  window.localStorage.setItem(accessKey, tokens.access)
  window.localStorage.setItem(refreshKey, tokens.refresh)
}

export function clearTokens() {
  window.localStorage.removeItem(accessKey)
  window.localStorage.removeItem(refreshKey)
}

function formatErrors(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [`${prefix}${value}`]
  if (Array.isArray(value)) return value.flatMap((item) => formatErrors(item, prefix))
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => {
      const field = key === 'detail' || key === 'non_field_errors'
        ? ''
        : `${key.replaceAll('_', ' ')}: `
      return formatErrors(item, `${prefix}${field}`)
    })
  }
  return []
}

async function responseBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

async function refreshAccessToken(): Promise<boolean> {
  if (refreshRequest) return refreshRequest
  const tokens = getTokens()
  if (!tokens) return false

  refreshRequest = (async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/auth/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: tokens.refresh }),
      })
      const body = await responseBody(response) as Partial<Tokens> | null
      if (!response.ok || !body?.access) {
        clearTokens()
        return false
      }
      saveTokens({ access: body.access, refresh: body.refresh || tokens.refresh })
      return true
    } catch {
      clearTokens()
      return false
    } finally {
      refreshRequest = null
    }
  })()

  return refreshRequest
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true,
  retry = true,
): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (authenticated) {
    const token = getTokens()?.access
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('Could not connect to the server. Check that the Django API is running.')
  }

  if (response.status === 401 && authenticated && retry && await refreshAccessToken()) {
    return request<T>(path, init, authenticated, false)
  }

  const body = await responseBody(response)
  if (!response.ok) {
    if (response.status === 401 && authenticated) clearTokens()
    const messages = formatErrors(body)
    throw new ApiError(messages.length ? messages.join(' ') : `Request failed (${response.status}).`, response.status)
  }
  return body as T
}

export function register(username: string, password: string) {
  return request<{ username: string }>('/auth/register/', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  }, false)
}

export function login(username: string, password: string) {
  return request<Tokens>('/auth/login/', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  }, false)
}

export function getCurrentUser() {
  return request<CurrentUser>('/auth/me/')
}

export function getEvents(params?: URLSearchParams) {
  const suffix = params?.size ? `search/?${params.toString()}` : ''
  return request<ApiEvent[]>(`/events/${suffix}`, {}, false)
}

export function createEvent(payload: EventPayload) {
  return request<ApiEvent>('/events/', { method: 'POST', body: JSON.stringify(payload) })
}

export function updateEvent(id: number, payload: EventPayload) {
  return request<ApiEvent>(`/events/${id}/`, { method: 'PUT', body: JSON.stringify(payload) })
}

export function deleteEvent(id: number) {
  return request<void>(`/events/${id}/`, { method: 'DELETE' })
}

export function addSeats(id: number, seats: number) {
  return request<ApiEvent>(`/events/${id}/add-seats/`, {
    method: 'POST',
    body: JSON.stringify({ seats }),
  })
}

export function bookEvent(id: number, tickets: number) {
  return request<ApiBooking>(`/events/${id}/book/`, {
    method: 'POST',
    body: JSON.stringify({ tickets }),
  })
}

export function getMyBookings() {
  return request<ApiBooking[]>('/bookings/me/')
}

export function cancelBooking(id: number) {
  return request<ApiBooking>(`/bookings/${id}/cancel/`, { method: 'POST' })
}
