import i18n from '@/i18n/i18n'

// Template detail action publishing a snapshot to the template market (system administrators).
export function libraryActions(vm, onPublish) {
  return [
    {
      title: i18n.t('OpsLibrary.Publish'),
      has: vm.$hasPerm('ops.add_libraryitem'),
      attrs: { type: 'primary', label: i18n.t('OpsLibrary.PublishShort') },
      callbacks: { click: onPublish }
    }
  ]
}
