import { defineAsyncComponent, h } from 'vue'
import { ElSkeleton } from 'element-plus'

// Keep optional pickers and editors out of the job drawer's initial import graph.
function lazyComponent(loader) {
  return defineAsyncComponent({
    loader,
    loadingComponent: ElSkeleton,
    errorComponent: {
      inheritAttrs: false,
      render() {
        return h('span', { role: 'alert' }, this.$t('LoadFailed'))
      }
    }
  })
}

export const AssetSelect = lazyComponent(() => import('@/components/Apps/AssetSelect/index.vue'))
export const InlineScriptEditor = lazyComponent(() => import('./components/InlineScriptEditor.vue'))
export const SchedulePreview = lazyComponent(() => import('./SchedulePreview.vue'))
export const VariableHelpDialog = lazyComponent(() => import('../Adhoc/VariableHelpDialog.vue'))
export const AdhocOpenDialog = lazyComponent(() => import('../Adhoc/AdhocOpenDialog.vue'))
export const InventoryCreateUpdate = lazyComponent(
  () => import('../Inventory/InventoryCreateUpdate.vue')
)
export const PlaybookEntrySelect = lazyComponent(
  () => import('./components/PlaybookEntrySelect.vue')
)
export const Variable = lazyComponent(() => import('../Template/components/Variable.vue'))
export const InheritedParameters = lazyComponent(
  () => import('../Revision/InheritedParameters.vue')
)
export const BindingSelect = lazyComponent(() => import('../Binding/BindingSelect.vue'))
export const TargetRanges = lazyComponent(() => import('../Inventory/components/TargetRanges.vue'))
export const EnvironmentBindings = lazyComponent(
  () => import('../Inventory/components/EnvironmentBindings.vue')
)
export const DirectTargets = lazyComponent(() => import('./components/DirectTargets.vue'))
export const TargetsEditor = lazyComponent(
  () => import('../Inventory/components/TargetsEditor.vue')
)
export const TemplateTargetsPreview = lazyComponent(
  () => import('../Inventory/components/TemplateTargetsPreview.vue')
)
