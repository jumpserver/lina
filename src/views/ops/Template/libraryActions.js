import { workspacePageLocation } from '@/utils/jms/opsWorkspace'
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

export function createJobAction(vm, type) {
  return {
    name: 'createJob',
    title: vm.$t('JobTemplateCreate'),
    has:
      vm.$store.getters['opsWorkspace/perms'].edit &&
      !vm.$store.getters.currentOrgIsRoot &&
      vm.$hasPerm('ops.add_jobtemplate') &&
      vm.$router.hasRoute('JobCreate') &&
      vm.$router.hasRoute('JobManagement'),
    callback: ({ row }) =>
      vm.$router.push({
        ...workspacePageLocation(vm, 'JobManagement'),
        state: {
          createJobType: row.model === 'script' ? 'script' : type,
          createJobResource: row.id
        }
      })
  }
}
