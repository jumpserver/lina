import { translator } from '@/layout/components/GenericDetailPage/heading'

// Messages of the name and value problems found by @/utils/jms/credentials.
export function nameErrorMessage(vm, code) {
  if (!code) return ''
  const t = translator(vm)
  return t(`OpsCredential.Errors.${code}`)
}

// A 400 response as text: DRF details, field errors and lists.
export function responseErrorText(data) {
  if (!data) return ''
  if (typeof data === 'string') return data
  if (Array.isArray(data)) return data.map(responseErrorText).filter(Boolean).join(' ')
  if (typeof data === 'object') {
    if (data.detail) return responseErrorText(data.detail)
    return Object.values(data).map(responseErrorText).filter(Boolean).join(' ')
  }
  return String(data)
}
