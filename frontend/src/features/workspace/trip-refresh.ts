import type { Trip } from '@/shared/lib/contracts'

const privilege: Record<Trip['access'], number> = { viewer: 0, editor: 1, owner: 2 }

export function shouldApplyPolledTrip(
  current: Pick<Trip, 'revision' | 'access'> | null,
  incoming: Pick<Trip, 'revision' | 'access'>,
  mutationPending: boolean,
) {
  if (mutationPending) return false
  if (!current) return true
  const incomingPrivilege = privilege[incoming.access] ?? -1
  const currentPrivilege = privilege[current.access] ?? -1
  if (incomingPrivilege < currentPrivilege) return true
  if (current.revision > incoming.revision) return false
  if (current.revision === incoming.revision && incoming.access === current.access) return false
  return true
}

export function accessAfterPollFailure(status: number, current: Trip['access']): Trip['access'] {
  if (status === 401 || status === 403) return 'viewer'
  return current
}
