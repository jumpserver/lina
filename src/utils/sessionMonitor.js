import { getBasePath } from './storage.js'

export function getSessionMonitorUrl(sessionId, params) {
  const { origin, pathname } = window.location
  // A reverse proxy can mount Lina under a prefix without injecting __BASE_PATH__.
  const prefix = getBasePath() || pathname.match(/^(.*)\/ui(?:\/|$)/)?.[1] || ''
  const url = new URL(origin)
  url.pathname = `${prefix.replace(/\/+$/, '')}/luna/monitor/${encodeURIComponent(sessionId)}`
  if (params) url.search = new URLSearchParams(params).toString()
  return url.href
}
