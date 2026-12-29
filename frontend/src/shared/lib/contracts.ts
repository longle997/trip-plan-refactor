export interface TripSummary {
  id: string
  title: string
  startDate: string | null
  endDate: string | null
}

export interface ListedTrip extends TripSummary {
  access: 'owner' | 'editor'
}

export interface TripDraft {
  title: string
  startDate?: string
  endDate?: string
  itineraryMode?: ItineraryMode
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
  lat?: number | null
  lng?: number | null
  mapUrl?: string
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
  timeZone?: string | null
  expectedRevision: number
}

export interface DaysDraft {
  days: { id: string; date: string | null }[]
  removedDayIds: string[]
  confirm: boolean
  expectedRevision: number
}

export type BuiltinSectionId = 'itinerary' | 'members' | 'lodging' | 'transport' | 'favorites' | 'expenses' | 'polls'
export type SectionId = BuiltinSectionId | `${string}-${string}-${string}-${string}-${string}`
export type EntryKind = 'lodging' | 'ride' | 'rental' | 'check-in' | 'food' | 'custom'
export interface SectionEntryDraft {
  photo?: PhotoUpload
  photos?: PhotoUpload[]
  kind: EntryKind
  sectionId: SectionId | null
  values: Record<string, string>
}
export interface SectionEntry extends Omit<SectionEntryDraft, 'photo'> { id: string }
export interface CustomSection { id: SectionId; title: string; columns: ItineraryColumn[] }
export type BuiltinColumnKind = 'lodging' | 'ride' | 'rental' | 'expense'
export interface SectionData {
  entries: SectionEntry[]
  customSections: CustomSection[]
  builtinColumns: Partial<Record<BuiltinColumnKind, ItineraryColumn[]>>
}
export interface WorkspaceSection { id: SectionId; visible: boolean }
export interface MemberDraft { name: string; phone: string }
export interface Member extends MemberDraft { id: string }

export interface Trip extends TripSummary {
  itineraryMode: ItineraryMode
  timeZone?: string | null
  revision: number
  access: 'owner' | 'editor' | 'viewer'
  days: TripDay[]
  columns: ItineraryColumn[]
  members: Member[]
  sections: WorkspaceSection[]
  finance: TripFinance
  polls: Poll[]
  sectionData: SectionData
}


export interface EditorGrant {
  email: string
  status: 'pending' | 'active'
  rosterMemberId?: string
}

export interface PhotoUpload {
  mimeType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'
  dataBase64: string
}

export interface ExpenseDraft {
  title: string
  amount: string
  date: string | null
  time: string
  payerId: string
  splitMode: 'all' | 'selected'
  participantIds: string[]
  notes: string
  activityId: string | null
  receipt?: PhotoUpload
  values?: Record<string, string>
}

export interface Expense extends Omit<ExpenseDraft, 'receipt'> { id: string; payerName: string }
export interface ContributionDraft {
  memberId: string
  kind: 'initial' | 'additional'
  amount: string
  date: string | null
}
export interface Contribution extends ContributionDraft { id: string; memberName: string }
export interface TripFinance {
  expenses: Expense[]
  fund: { initialAmount: string; contributions: Contribution[] }
  settlement: {
    expenseTotal: string; fundBalance: string; unattributedInitial: string; unallocatedExpense: string
    rows: { memberId: string; name: string; spent: string; contributed: string; balance: string }[]
  }
}

export type PollCategory = 'activity' | 'hotel' | 'transit' | 'rentalVehicles'
export interface PollOption { id: string; name: string }
export interface PollDraft { title: string; category: PollCategory; options: PollOption[] }
export interface PollMember { id: string; name: string | null; role: 'owner' | 'editor'; optionId: string | null }
export interface Poll extends PollDraft {
  id: string
  members: PollMember[]
  completed: boolean
  optionsLocked: boolean
  myMemberId: string | null
}

export interface TripAttachment {
  id: string
  sheet: WorkbookAttachmentUpload['sheet'] | 'checkIns'
  entryId?: string | null
  expenseId?: string | null
  mimeType: 'image/png' | 'image/jpeg'
  sizeBytes: number
}

export interface WorkbookAttachmentUpload {
  sheet: 'hotels' | 'foodPlaces' | 'expenses'
  row: number
  mimeType: TripAttachment['mimeType']
  dataBase64: string
}
