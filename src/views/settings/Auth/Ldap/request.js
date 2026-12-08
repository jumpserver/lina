import i18n from '@/i18n/i18n'
import { createWsUrl } from '@/utils/common/index'

// Reopening the dialog while the directory is still being read must not start a second sync.
const listSyncs = new Map()

export function syncLdapUsers(category) {
  if (!listSyncs.has(category)) {
    const sync = requestLdap(category, { msg_type: 'sync_user' }, 120000).finally(() =>
      listSyncs.delete(category)
    )
    listSyncs.set(category, sync)
  }
  return listSyncs.get(category)
}

// Each LDAP command has one result. Always close the socket and settle on denial/disconnect.
export function requestLdap(category, payload, timeout = 0) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(createWsUrl(`/ws/ldap/?category=${encodeURIComponent(category)}`))
    let settled = false
    let timer
    const finish = (error, data) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve(data)
      socket.close()
    }
    if (timeout) {
      timer = setTimeout(() => finish(new Error(i18n.t('LdapSettings.SyncListTimeout'))), timeout)
    }
    socket.onopen = () => {
      try {
        socket.send(JSON.stringify(payload))
      } catch (error) {
        finish(error)
      }
    }
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (!data.ok) {
          const message = data.msg === 'Permission denied' ? i18n.t('BadRoleErrorMsg') : data.msg
          throw new Error(message || i18n.t('ConnectWebSocketError'))
        }
        finish(null, data)
      } catch (error) {
        finish(error)
      }
    }
    socket.onerror = () => finish(new Error(i18n.t('ConnectWebSocketError')))
    socket.onclose = (event) => {
      const key = event.code === 1008 ? 'BadRoleErrorMsg' : 'WebSocketDisconnect'
      finish(new Error(i18n.t(key)))
    }
  })
}
