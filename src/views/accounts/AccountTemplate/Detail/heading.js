import { compactMeta, translator } from '@/layout/components/GenericDetailPage/heading'

export function buildAccountTemplateHeading(vm, template) {
  if (!template || !template.id) return null
  const t = translator(vm)
  const secretType = template.secret_type?.label || ''

  const badges = []
  if (template.privileged) {
    badges.push({ key: 'privileged', level: 'muted', icon: 'fa-star', text: t('Privileged') })
  }
  if (template.is_active === false) {
    badges.push({ key: 'active', level: 'muted', text: t('Disabled') })
  }

  return {
    badges,
    meta: compactMeta([
      // The title is the template name; the username is what accounts made from it sign in as.
      {
        key: 'username',
        text: template.username === template.name ? '' : template.username,
        title: `${t('Username')}: ${template.username}`
      },
      { key: 'secret_type', text: secretType, title: `${t('SecretType')}: ${secretType}` },
      { key: 'comment', text: template.comment, title: template.comment }
    ])
  }
}
