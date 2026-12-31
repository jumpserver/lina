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
    const source = 'AI'
    if (!row.user?.endsWith(` - ${source}`)) return value

    const name = 'ChatAIConversationAudit'
    const id = row.session
    const linked =
      id && this.$hasPerm('chat_ai.view_auditconversation') && this.$router.hasRoute(name)
    const title = linked ? this.$t('ChatAIConversationAudit') : this.$t('ChatAI')
    const type = linked ? 'primary' : 'info'
    const style = {
      color: 'color-mix(in srgb, var(--el-tag-text-color), var(--el-text-color-primary))',
      fontWeight: 600,
      userSelect: 'none'
    }
    const tag = h(ElTag, { size: 'small', type, title, style }, () => source)
    let badge = tag
    if (linked) {
      const to = { name, query: { session_id: id, oid: row.org_id || this.$route.query.oid } }
      const link = { to, 'aria-label': title, onClick: (e) => e.stopPropagation() }
      badge = h(RouterLink, link, () => tag)
    }

    return h('span', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      h('span', { class: 'text-overflow', style: { flex: 1 }, title: value }, value),
      badge
    ])
  }
}
