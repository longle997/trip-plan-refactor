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

export type DayPart = 'morning' | 'afternoon' | 'evening'

export type ColumnKind = 'text' | 'time' | 'select' | 'location'

export interface ItineraryColumn {
  id: string
  label: string
  kind: ColumnKind
  options: string[]
}

export interface ItineraryColumnsEdit {
  columns: ItineraryColumn[]
  confirmRemovedIds: string[]
  expectedRevision: number
}

export interface ActivityDraft {
  customValues?: Record<string, string>
  dayPart?: DayPart | null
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

export type SectionId = 'itinerary' | 'members'
export interface WorkspaceSection { id: SectionId; visible: boolean }
export interface MemberDraft { name: string; phone: string }
export interface Member extends MemberDraft { id: string }

export interface Trip extends TripSummary {
  itineraryMode: ItineraryMode
  revision: number
  access: 'owner' | 'editor' | 'viewer'
  days: TripDay[]
  columns: ItineraryColumn[]
  members: Member[]
  sections: WorkspaceSection[]
}


export interface EditorGrant {
  email: string
  status: 'pending' | 'active'
}
