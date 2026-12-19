import { authHeaders } from "../../features/session/supabase.ts"
import type { Activity, ActivityDraft, EditorGrant, Trip, TripDraft, TripSummary } from './contracts'

export class ApiError extends Error {
  readonly status: number
  constructor(status: number) {
    super('TripPlan API request failed')
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers)
  headers.set('Accept', 'application/json')
  await authHeaders(headers)
  if (options?.body) headers.set('Content-Type', 'application/json')
  const response = await fetch('/api' + path, {
    cache: 'no-store',
    credentials: 'same-origin',
    referrerPolicy: 'no-referrer',
    ...options,
    headers,
  })
  if (!response.ok) throw new ApiError(response.status)
  return (await response.json()) as T
}

function activityPath(tripId: string, date: string) {
  return '/trips/' + encodeURIComponent(tripId) + '/days/' + encodeURIComponent(date) + '/activities'
}

export const tripApi = {
  list(signal?: AbortSignal) { return request<TripSummary[]>('/trips', { signal }) },
  get(id: string, signal?: AbortSignal, viewKey?: string) {
    return request<Trip>('/trips/' + encodeURIComponent(id), {
      signal, headers: viewKey ? { 'X-Trip-View-Key': viewKey } : undefined,
    })
  },
  listEditors(id: string, signal?: AbortSignal) {
    return request<EditorGrant[]>('/trips/' + encodeURIComponent(id) + '/editors', { signal })
  },
  changeEditor(id: string, email: string, revoke: boolean) {
    return request<EditorGrant[]>('/trips/' + encodeURIComponent(id) + '/editors', {
      method: revoke ? 'DELETE' : 'POST', body: JSON.stringify({ email }),
    })
  },
  createShareLink(id: string) {
    return request<{ key: string }>('/trips/' + encodeURIComponent(id) + '/share-link', { method: 'POST' })
  },
  create(draft: TripDraft) { return request<Trip>('/trips', { method: 'POST', body: JSON.stringify(draft) }) },
  saveActivity(tripId: string, date: string, draft: ActivityDraft, edit?: { id: string; expectedRevision: number }) {
    return request<Activity>(activityPath(tripId, date) + (edit ? '/' + encodeURIComponent(edit.id) : ''), {
      method: edit ? 'PUT' : 'POST',
      body: JSON.stringify(edit ? { ...draft, expectedRevision: edit.expectedRevision } : draft),
    })
  },
}


export const sessionApi = {
  get(signal?: AbortSignal) { return request<{ signedIn: boolean }>('/session', { signal }) },
}
