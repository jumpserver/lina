// Workspace overview helpers. Free of app imports for unit tests.

// Paused schedules need attention: list them first, then by name.
export function sortScheduledJobs(jobs) {
  const list = Array.isArray(jobs) ? [...jobs] : []
  return list.sort((a, b) => {
    const pausedA = Boolean(a?.schedule_paused_reason)
    const pausedB = Boolean(b?.schedule_paused_reason)
    if (pausedA !== pausedB) return pausedA ? -1 : 1
    return String(a?.name || '').localeCompare(String(b?.name || ''))
  })
}
