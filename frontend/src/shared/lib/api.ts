import { authHeaders } from "../../features/session/supabase.ts"
import type { TripAttachment, WorkbookAttachmentUpload, Activity, ActivityDraft, EditorGrant, ExpenseDraft, ContributionDraft, ItineraryColumnsEdit, Member, MemberDraft, WorkspaceSection, SectionEntryDraft, BuiltinColumnKind, ItineraryColumn, Trip, PollDraft, TripDraft, TripPreferences, ListedTrip, DaysDraft } from './contracts'

export class ApiError extends Error {
  readonly status: number
  readonly detail?: unknown
  constructor(status: number, detail?: unknown) {
    super('TripPlan API request failed')
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

async function requestResponse(path: string, options?: RequestInit, accept = 'application/json'): Promise<Response> {
  const headers = new Headers(options?.headers)
  headers.set('Accept', accept)
  await authHeaders(headers)
  if (options?.body) headers.set('Content-Type', 'application/json')
  const response = await fetch('/api' + path, {
    cache: 'no-store',
    credentials: 'same-origin',
    referrerPolicy: 'no-referrer',
    ...options,
    headers,
  })
  if (!response.ok) {
    const payload = path.endsWith('/workbook-import') && response.status === 422
      ? await response.json().catch(() => undefined) : undefined
    throw new ApiError(response.status, payload?.detail)
  }
  return response
}

let inFlightWrites = 0

export function mutationInFlight() {
  return inFlightWrites > 0
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const mutating = Boolean(options?.method && options.method !== 'GET')
  if (mutating) inFlightWrites += 1
  try {
    const response = await requestResponse(path, options)
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  } finally {
    if (mutating) inFlightWrites = Math.max(0, inFlightWrites - 1)
  }
}

function dayPath(tripId: string, dayId?: string) {
  return '/trips/' + encodeURIComponent(tripId) + '/days' + (dayId ? '/' + encodeURIComponent(dayId) : '')
}

function activityPath(tripId: string, dayId: string) {
  return dayPath(tripId, dayId) + '/activities'
}


function financePath(tripId: string, resource: 'expenses' | 'fund' | 'contributions', id?: string) {
  return '/trips/' + encodeURIComponent(tripId) + '/' + resource + (id ? '/' + encodeURIComponent(id) : '')
}

function pollPath(tripId: string, pollId?: string) {
  return '/trips/' + encodeURIComponent(tripId) + '/polls' + (pollId ? '/' + encodeURIComponent(pollId) : '')
}

export const tripApi = {
  savePoll(tripId: string, draft: PollDraft, expectedRevision: number, pollId?: string) {
    return request<Trip>(pollPath(tripId, pollId), {
      method: pollId ? 'PUT' : 'POST', body: JSON.stringify({ ...draft, expectedRevision }),
    })
  },
  deletePoll(tripId: string, pollId: string, expectedRevision: number) {
    return request<Trip>(pollPath(tripId, pollId), {
      method: 'DELETE', body: JSON.stringify({ confirm: true, expectedRevision }),
    })
  },
  castBallot(tripId: string, pollId: string, optionId: string, expectedRevision: number) {
    return request<Trip>(pollPath(tripId, pollId) + '/ballot', {
      method: 'POST', body: JSON.stringify({ optionId, expectedRevision }),
    })
  },
  resetBallot(tripId: string, pollId: string, memberId: string, expectedRevision: number) {
    return request<Trip>(pollPath(tripId, pollId) + '/ballots/' + encodeURIComponent(memberId), {
      method: 'DELETE', body: JSON.stringify({ confirm: true, expectedRevision }),
    })
  },
  saveExpense(tripId: string, draft: ExpenseDraft, expectedRevision: number, id?: string) {
    return request<Trip>(financePath(tripId, 'expenses', id), {
      method: id ? 'PUT' : 'POST', body: JSON.stringify({ ...draft, expectedRevision }),
    })
  },
  deleteExpense(tripId: string, id: string, expectedRevision: number) {
    return request<Trip>(financePath(tripId, 'expenses', id), {
      method: 'DELETE', body: JSON.stringify({ confirm: true, expectedRevision }),
    })
  },
  saveFund(tripId: string, initialAmount: string, expectedRevision: number) {
    return request<Trip>(financePath(tripId, 'fund'), {
      method: 'PUT', body: JSON.stringify({ initialAmount, expectedRevision }),
    })
  },
  saveContribution(tripId: string, draft: ContributionDraft, expectedRevision: number, id?: string) {
    return request<Trip>(financePath(tripId, 'contributions', id), {
      method: id ? 'PUT' : 'POST', body: JSON.stringify({ ...draft, expectedRevision }),
    })
  },
  deleteContribution(tripId: string, id: string, expectedRevision: number) {
    return request<Trip>(financePath(tripId, 'contributions', id), {
      method: 'DELETE', body: JSON.stringify({ confirm: true, expectedRevision }),
    })
  },

  list(signal?: AbortSignal) { return request<ListedTrip[]>('/trips', { signal }) },
  get(id: string, signal?: AbortSignal, viewKey?: string) {
    return request<Trip>('/trips/' + encodeURIComponent(id), {
      signal, headers: viewKey ? { 'X-Trip-View-Key': viewKey } : undefined,
    })
  },
  listEditors(id: string, signal?: AbortSignal) {
    return request<EditorGrant[]>('/trips/' + encodeURIComponent(id) + '/editors', { signal })
  },
  changeEditor(id: string, email: string, revoke: boolean, rosterMemberId?: string | null) {
    return request<EditorGrant[]>('/trips/' + encodeURIComponent(id) + '/editors', {
      method: revoke ? 'DELETE' : 'POST', body: JSON.stringify({ email, rosterMemberId: revoke ? undefined : rosterMemberId }),
    })
  },
  createShareLink(id: string) {
    return request<{ key: string }>('/trips/' + encodeURIComponent(id) + '/share-link', { method: 'POST' })
  },
  create(draft: TripDraft) { return request<Trip>('/trips', { method: 'POST', body: JSON.stringify(draft) }) },
  saveSectionEntry(tripId: string, draft: SectionEntryDraft, expectedRevision: number, entryId?: string) {
    const path = '/trips/' + encodeURIComponent(tripId) + '/section-entries'
    return request<Trip>(entryId ? path + '/' + encodeURIComponent(entryId) : path, {
      method: entryId ? 'PUT' : 'POST', body: JSON.stringify({ ...draft, expectedRevision }),
    })
  },
  deleteSectionEntry(tripId: string, entryId: string, expectedRevision: number) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/section-entries/' + encodeURIComponent(entryId), {
      method: 'DELETE', body: JSON.stringify({ expectedRevision, confirm: true }),
    })
  },
  saveSectionColumns(tripId: string, kind: BuiltinColumnKind, draft: ItineraryColumnsEdit) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/section-columns/' + kind, {
      method: 'PUT', body: JSON.stringify(draft),
    })
  },
  saveCustomSection(tripId: string, draft: { title: string; columns: ItineraryColumn[]; expectedRevision: number; confirmRemovedIds: string[] }, sectionId?: string) {
    const path = '/trips/' + encodeURIComponent(tripId) + '/custom-sections'
    return request<Trip>(sectionId ? path + '/' + encodeURIComponent(sectionId) : path, {
      method: sectionId ? 'PUT' : 'POST', body: JSON.stringify(draft),
    })
  },
  saveMember(tripId: string, draft: MemberDraft, expectedRevision: number, memberId?: string) {
    const path = '/trips/' + encodeURIComponent(tripId) + '/members'
    return request<Member>(memberId ? path + '/' + encodeURIComponent(memberId) : path, {
      method: memberId ? 'PUT' : 'POST', body: JSON.stringify({ ...draft, expectedRevision }),
    })
  },
  deleteMember(tripId: string, memberId: string, expectedRevision: number) {
    return request<void>('/trips/' + encodeURIComponent(tripId) + '/members/' + encodeURIComponent(memberId), {
      method: 'DELETE', body: JSON.stringify({ expectedRevision, confirm: true }),
    })
  },
  saveSections(tripId: string, sections: WorkspaceSection[], expectedRevision: number) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/sections', {
      method: 'PUT', body: JSON.stringify({ sections, expectedRevision }),
    })
  },
  saveColumns(tripId: string, draft: ItineraryColumnsEdit) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/columns', {
      method: 'PUT', body: JSON.stringify(draft),
    })
  },
  saveSettings(tripId: string, preferences: TripPreferences) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/settings', {
      method: 'PUT', body: JSON.stringify(preferences),
    })
  },
  addDay(tripId: string, date: string | null, expectedRevision: number) {
    return request<Trip>(dayPath(tripId), { method: 'POST', body: JSON.stringify({ date, expectedRevision }) })
  },
  saveDays(tripId: string, draft: DaysDraft) {
    return request<Trip>(dayPath(tripId), { method: 'PUT', body: JSON.stringify(draft) })
  },
  deleteTrip(tripId: string, expectedRevision: number) {
    return request<void>('/trips/' + encodeURIComponent(tripId), {
      method: 'DELETE', body: JSON.stringify({ expectedRevision, confirm: true }),
    })
  },
  deleteActivity(tripId: string, dayId: string, activityId: string, expectedRevision: number) {
    return request<void>(activityPath(tripId, dayId) + '/' + encodeURIComponent(activityId), {
      method: 'DELETE', body: JSON.stringify({ expectedRevision, confirm: true }),
    })
  },
  listAttachments(tripId: string, signal?: AbortSignal, viewKey?: string) {
    return request<TripAttachment[]>('/trips/' + encodeURIComponent(tripId) + '/attachments', {
      signal, headers: viewKey ? { 'X-Trip-View-Key': viewKey } : undefined,
    })
  },
  deleteAttachment(tripId: string, attachmentId: string, expectedRevision: number) {
    return request<void>('/trips/' + encodeURIComponent(tripId) + '/attachments/' + encodeURIComponent(attachmentId), {
      method: 'DELETE', body: JSON.stringify({ expectedRevision, confirm: true }),
    })
  },
  async readAttachment(tripId: string, attachmentId: string, mimeType: TripAttachment['mimeType'], signal?: AbortSignal, viewKey?: string) {
    const response = await requestResponse('/trips/' + encodeURIComponent(tripId) + '/attachments/' + encodeURIComponent(attachmentId), {
      signal, headers: viewKey ? { 'X-Trip-View-Key': viewKey } : undefined,
    }, mimeType)
    const delivered = (response.headers.get('Content-Type') || '').split(';', 1)[0].trim()
    if (!['image/png', 'image/jpeg'].includes(mimeType) || !['image/png', 'image/jpeg'].includes(delivered)) {
      throw new Error('Unexpected attachment media type')
    }
    return response.blob()
  },
  importWorkbook(tripId: string, payload: {
    mode: 'append' | 'replace'
    expectedRevision: number
    sheets: Partial<Record<string, readonly unknown[]>>
    attachments?: WorkbookAttachmentUpload[]
  }) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/workbook-import', {
      method: 'POST', body: JSON.stringify(payload),
    })
  },
  importItinerary(tripId: string, payload: unknown) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/itinerary-import', {
      method: 'POST', body: JSON.stringify(payload),
    })
  },
  addFirstActivity(tripId: string, draft: ActivityDraft, expectedRevision: number) {
    return request<Trip>('/trips/' + encodeURIComponent(tripId) + '/activities', {
      method: 'POST', body: JSON.stringify({ ...draft, expectedRevision }),
    })
  },
  saveActivity(tripId: string, dayId: string, draft: ActivityDraft, edit?: { id: string; expectedRevision: number; dayId?: string }) {
    return request<Activity>(activityPath(tripId, dayId) + (edit ? '/' + encodeURIComponent(edit.id) : ''), {
      method: edit ? 'PUT' : 'POST',
      body: JSON.stringify(edit ? { ...draft, expectedRevision: edit.expectedRevision, dayId: edit.dayId } : draft),
    })
  },
}


export const sessionApi = {
  get(signal?: AbortSignal) { return request<{ signedIn: boolean }>('/session', { signal }) },
}

export type AgentActivityView = {
  title: string
  time?: string
  location?: string
  notes?: string
  dayPart?: string | null
  locationId?: string | null
}

export type AgentDraftView = {
  draftId: string
  revision: number
  contentHash: string
  operationId: string
  state: string
  expiresAt: string
  approvalUrl: string
  itinerary: {
    title: string
    startDate?: string | null
    endDate?: string | null
    itineraryMode?: string
    days: { date?: string | null; activities: AgentActivityView[] }[]
  }
}

export const agentApi = {
  getDraft(id: string, signal?: AbortSignal) {
    return request<AgentDraftView>('/ai/drafts/' + encodeURIComponent(id), { signal })
  },
  decideDraft(id: string, approve: boolean) {
    return request<AgentDraftView>('/ai/drafts/' + encodeURIComponent(id) + '/decision', {
      method: 'POST', body: JSON.stringify({ approve }),
    })
  },
  consent(body: {
    clientId: string
    redirectUri: string
    codeChallenge: string
    state?: string
    resource?: string | null
    scope?: string
    approve: boolean
  }) {
    return request<{ redirect: string }>('/oauth/consent', {
      method: 'POST', body: JSON.stringify(body),
    })
  },
}
