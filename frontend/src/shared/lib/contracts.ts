export interface TripSummary {
  id: string
  title: string
  startDate: string
  endDate: string
}

export interface TripDraft {
  title: string
  startDate: string
  endDate: string
}

export interface ActivityDraft {
  title: string
  time: string
  location: string
  notes: string
}

export interface Activity extends ActivityDraft {
  id: string
}

export interface TripDay {
  id: string
  date: string | null
  activities: Activity[]
}

export type ItineraryMode = 'grouped' | 'chronological'

export interface TripPreferences {
  title: string
  itineraryMode: ItineraryMode
  expectedRevision: number
}

export interface Trip extends TripSummary {
  itineraryMode: ItineraryMode
  revision: number
  access: 'owner' | 'editor' | 'viewer'
  days: TripDay[]
}


export interface EditorGrant {
  email: string
  status: 'pending' | 'active'
}
