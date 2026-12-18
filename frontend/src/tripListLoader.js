export function loadTripList(user, fetchTrips, setList) {
  let active = true
  setList({ userId: user.id, status: 'loading', trips: [] })
  fetchTrips(user).then(result => {
    if (active) setList({ userId: user.id, status: 'ready', trips: result.trips })
  }).catch(() => {
    if (active) setList({ userId: user.id, status: 'error', trips: [] })
  })
  return () => { active = false }
}
