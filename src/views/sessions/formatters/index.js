import { h } from 'vue'
import { RouterLink } from 'vue-router'
import { ElTag } from 'element-plus'
import BaseFormatter from '@/components/Table/TableFormatters/base'

export { default as OutputExpandFormatter } from './OutputExpandFormatter'

export const AIAuditFormatter = {
  extends: BaseFormatter,
  render() {
    const { row, cellValue } = this
    const value = cellValue || '-'
    if (!row.user?.endsWith(' - AI')) return value

    const name = 'ChatAIConversationAudit'
    const id = row.session
    const linked =
      id && this.$hasPerm('chat_ai.view_auditconversation') && this.$router.hasRoute(name)
    const label = this.$t('ChatAI') + (linked ? ' →' : '')
    const type = linked ? 'primary' : 'info'
    const tag = () => h(ElTag, { size: 'small', effect: 'plain', type }, () => label)
    if (!linked) return h('span', [tag(), ' ', value])

    const to = { name, query: { session_id: id, oid: row.org_id || this.$route.query.oid } }
    const title = this.$t('ChatAIConversationAudit')
    const link = { to, title, 'aria-label': title, onClick: (e) => e.stopPropagation() }
    return h('span', [h(RouterLink, link, tag), ' ', value])
  }
}
