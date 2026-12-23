// Chat bots receive a fixed message, so request method, headers and body do not apply.
export const BOT_FORMATS = ['feishu', 'lark', 'dingtalk', 'wecom', 'slack']

// Formats that can sign requests: an HMAC header for JSON formats, the bot's own
// signature for FeiShu, Lark and DingTalk.
export const SIGNED_FORMATS = ['jumpserver', 'custom', 'feishu', 'lark', 'dingtalk']

export const CUSTOM_FORMAT = 'custom'

// Subscribes to every event, including event types added in later versions.
export const ALL_EVENTS = '*'

// Older configurations may include the test ping. It is only sent by the test button.
export const PING_EVENT = 'webhook.ping'

export function subscriptionCodes(events) {
  return (events || []).filter((code) => code !== PING_EVENT)
}

export function formatValue(format) {
  return format && typeof format === 'object' ? format.value : format
}

export const DELIVERY_STATUS_TAG = {
  pending: 'warning',
  success: 'success',
  failed: 'danger'
}
