import { addBasePath, BASE_URL } from '@/utils/common/index'
import { IS_PROD } from '@/utils/env'

export function webTerminalUrl(orgId) {
  const base = IS_PROD ? BASE_URL : BASE_URL.replace('9528', '3000')
  return `${base}/luna/?_=${Date.now()}${orgId ? '&oid=' + encodeURIComponent(orgId) : ''}`
}

export function helpDocumentUrl(settings) {
  if (!settings.HELP_DOCUMENT_URL) return
  try {
    const url = new URL(settings.HELP_DOCUMENT_URL)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {
    // A malformed document link should not break the rest of the header.
  }
}

export function openHeaderLink(url) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function openDownloads() {
  openHeaderLink(addBasePath('/core/download/'))
}
