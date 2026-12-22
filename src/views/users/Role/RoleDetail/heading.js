import { recordHeading, translator } from '@/layout/components/GenericDetailPage/heading'

export function buildRoleHeading(vm, role) {
  const t = translator(vm)
  return recordHeading(
    [
      { key: 'scope', text: role.scope?.label || role.scope_display },
      role.users_amount != null && {
        key: 'users',
        text: t('DetailHeading.UserCount', { count: role.users_amount })
      },
      { key: 'comment', text: role.comment }
    ],
    [role.builtin && { key: 'builtin', text: t('DetailHeading.Builtin') }]
  )
}
