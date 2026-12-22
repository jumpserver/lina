import request from '@/utils/request'

export const WEBHOOK_URL = '/api/v1/notifications/webhooks/'
export const WEBHOOK_DELIVERY_URL = '/api/v1/notifications/webhook-deliveries/'

let metadataRequest = null

// Event types and bot formats only change with a server upgrade, so one request serves the page.
export function getWebhookMetadata() {
  if (!metadataRequest) {
    metadataRequest = request({ url: `${WEBHOOK_URL}metadata/`, method: 'get' }).catch((error) => {
      metadataRequest = null
      throw error
    })
  }
  return metadataRequest
}

// Sends one test event. Without an id it tests unsaved settings; with an id the
// submitted fields override the saved webhook.
export function testWebhook(id, data) {
  const url = id ? `${WEBHOOK_URL}${id}/test/` : `${WEBHOOK_URL}test/`
  return request({ url, method: 'post', data })
}

export function getWebhookDelivery(id) {
  return request({ url: `${WEBHOOK_DELIVERY_URL}${id}/`, method: 'get' })
}

export function redeliverWebhook(id) {
  return request({ url: `${WEBHOOK_DELIVERY_URL}${id}/redeliver/`, method: 'post' })
}
