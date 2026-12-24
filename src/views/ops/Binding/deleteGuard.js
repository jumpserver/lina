import { h } from 'vue'
import i18n from '@/i18n/i18n'
import { responseErrorText } from './messages'

// The jobs and inventories using a credential or variable set, as a list for the blocked dialog.
function usageContent(vm, name, usedBy, fallback) {
  const items = (usedBy || []).map((job) =>
    h(
      'li',
      { key: job.id },
      job.type === 'inventory' ? i18n.t('OpsInventory.Title') + ' · ' + job.name : job.name
    )
  )
  return h('div', { class: 'ops-delete-blocked' }, [
    h('p', i18n.t('OpsCredential.DeleteBlocked', { name })),
    items.length
      ? h('ul', { style: 'margin: 8px 0 0; padding-left: 20px; line-height: 22px' }, items)
      : h('p', fallback)
  ])
}

async function showBlocked(vm, url, name, error) {
  const fallback = responseErrorText(error?.response?.data)
  let usedBy = []
  try {
    usedBy = (await vm.$axios.get(url, { disableFlashErrorMsg: true }))?.used_by || []
  } catch {
    // Shown with the server message instead.
  }
  await vm
    .$alert(usageContent(vm, name, usedBy, fallback), i18n.t('OpsCredential.DeleteBlockedTitle'), {
      type: 'warning',
      confirmButtonText: vm.$t('Confirm')
    })
    .catch(() => {})
}

/**
 * Deletes a credential or variable set after confirming. Ones bound to jobs or inventories
 * cannot be deleted (400); the resources that use them are listed instead of a toast.
 */
export function deleteBound(vm, { url, name, onDeleted, notify = true }) {
  const msg = `${vm.$t('DeleteWarningMsg')} "${name}" ?`
  return vm
    .$alert(msg, vm.$t('Info'), {
      type: 'warning',
      confirmButtonClass: 'el-button--danger',
      closeOnPressEscape: true,
      showCancelButton: true,
      beforeClose: async (action, instance, done) => {
        if (action !== 'confirm') return done()
        instance.confirmButtonLoading = true
        try {
          await vm.$axios.delete(url, { disableFlashErrorMsg: true })
          done()
          if (notify) vm.$message.success(vm.$t('DeleteSuccessMsg'))
          onDeleted?.()
        } catch (error) {
          done()
          if (error?.response?.status === 400) {
            await showBlocked(vm, url, name, error)
          } else {
            vm.$message.error(responseErrorText(error?.response?.data) || String(error))
          }
        } finally {
          instance.confirmButtonLoading = false
        }
      }
    })
    .catch(() => {})
}

/**
 * The delete callback of a detail page (GenericDetailPage binds it to itself): the page
 * closes its drawer or goes back to the list afterwards.
 */
export function deleteFrom(vm, resource) {
  return function () {
    const page = this
    const object = page.object || vm.object
    return deleteBound(vm, {
      url: `/api/v1/ops/${resource}/${object.id}/`,
      name: object.name,
      // Pages leave the drawer silently but announce it on full pages.
      notify: Boolean(page.drawer),
      onDeleted: () => page.afterDelete()
    })
  }
}
