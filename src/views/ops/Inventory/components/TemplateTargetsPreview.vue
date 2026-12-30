<template>
  <TargetsPreview
    :compact="compact"
    :empty-text="inline ? $t('OpsInventory.PreviewEmpty') : ''"
    :error="error"
    :loading="loading"
    :preview="preview"
    :title="title"
    class="template-targets-preview"
    refreshable
    @refresh="load"
  />
</template>

<script>
import { inject } from 'vue'
import { debounce } from 'lodash-es'
import { FORM_RENDERER_KEY } from '@/components/Form/DataForm/components/el-form-renderer/context'
import {
  INVENTORIES_URL,
  definitionErrors,
  idOf,
  invalidRanges,
  isEmptyDefinition,
  normalizeDefinition,
  normalizeRanges,
  RUNTIME_GROUP,
  TARGET_MODES
} from '@/utils/jms/targets'
import { responseErrorText } from '@/views/ops/Binding/messages'
import TargetsPreview from './TargetsPreview.vue'

const WATCHED = [
  'target_mode',
  'inventory',
  'inventory_revision',
  'targets',
  'runas',
  'runas_policy',
  'module',
  'project_module',
  'detected_module',
  'execution_source',
  'script',
  'script_revision',
  'account_mode',
  'account_overrides',
  'target_group',
  'type'
]

/**
 * Preview the unsaved inventory on its own, or resolve a job's targets with its run identity.
 */
export default {
  name: 'TemplateTargetsPreview',
  components: { TargetsPreview },
  props: {
    compact: Boolean,
    draftTargets: { type: Object, default: null },
    inventoryDefinition: { type: Object, default: null }
  },
  setup() {
    return { form: inject(FORM_RENDERER_KEY, null) }
  },
  data() {
    return { preview: null, loading: false, error: '', seq: 0, targetGroup: '', inline: false }
  },
  computed: {
    title() {
      return this.targetGroup
        ? this.$t('OpsInventory.PreviewOnGroup', { group: `@${this.targetGroup}` })
        : this.$t('OpsInventory.Preview')
    }
  },
  created() {
    this.scheduleLoad = debounce(this.load, 600)
  },
  mounted() {
    // The form provides getFormValue once it is mounted, after its fields.
    this.$nextTick(() => {
      if (!this.inventoryDefinition && !this.form?.getFormValue) return
      this.$watch(
        () => JSON.stringify(this.values()),
        () => {
          // Invalidate the previous request immediately, even during the debounce window.
          this.seq++
          this.preview = null
          this.error = ''
          this.targetGroup = ''
          this.loading = true
          this.scheduleLoad()
        },
        { immediate: true }
      )
    })
  },
  beforeUnmount() {
    this.seq++
    this.scheduleLoad.cancel()
  },
  methods: {
    values() {
      // A new inventory can also be embedded in a job form. Ignore the outer job's fields.
      if (this.inventoryDefinition) return { definition: this.inventoryDefinition }
      const value = this.form?.getFormValue?.() || {}
      const inputs = Object.fromEntries(WATCHED.map((key) => [key, value[key]]))
      if (!this.draftTargets) return inputs
      return {
        ...inputs,
        target_mode: TARGET_MODES.inline,
        targets: this.draftTargets,
        target_group: '',
        account_mode: 'inherit',
        runas_policy: 'skip',
        runas: this.draftTargets.ranges?.[0]?.account
      }
    },
    body(value) {
      if (value.definition) {
        if (Object.keys(definitionErrors(value.definition)).length) return null
        return { definition: normalizeDefinition(value.definition) }
      }
      const body = {
        type: value.type?.value || value.type || 'adhoc',
        account_mode: value.account_mode?.value || value.account_mode || 'inherit'
      }
      if (body.account_mode !== 'inventory') {
        body.runas = value.runas || ''
        body.runas_policy = value.runas_policy?.value || value.runas_policy || 'skip'
      }
      if (body.account_mode === 'custom') {
        if (!value.account_overrides?.length || invalidRanges(value.account_overrides, true)) {
          return null
        }
        body.account_overrides = normalizeRanges(value.account_overrides)
      }
      if (body.type === 'adhoc' || value.target_mode === TARGET_MODES.inventory) {
        body.target_group = value.target_group === RUNTIME_GROUP ? '' : value.target_group || ''
      }
      if (body.type === 'adhoc') {
        if (
          value.execution_source === 'script' ||
          (value.execution_source === 'project' && value.script)
        ) {
          body.script = idOf(value.script)
          if (!body.script) return null
          body.script_revision = value.script_revision || 'latest'
        } else if (value.execution_source === 'project') {
          body.module =
            value.project_module === 'auto' ? value.detected_module : value.project_module
          if (!body.module) return null
        } else body.module = value.module?.value || value.module || ''
      }
      if (value.target_mode === TARGET_MODES.inventory) {
        const inventory = idOf(value.inventory)
        if (!inventory) return null
        return { ...body, inventory, inventory_revision: value.inventory_revision || 'latest' }
      }
      const targets = normalizeDefinition(value.targets)
      if (isEmptyDefinition(targets) || invalidRanges(targets.ranges)) return null
      return { ...body, targets }
    },
    async load() {
      const value = this.values()
      const current = ++this.seq
      const body = this.body(value)
      this.inline = value.target_mode === TARGET_MODES.inline
      this.targetGroup = body?.target_group || ''
      if (!body) {
        this.loading = false
        this.preview = null
        this.error = ''
        return
      }
      this.loading = true
      try {
        const url = value.definition
          ? INVENTORIES_URL + 'preview/'
          : '/api/v1/ops/job-templates/preview-targets/'
        const data = await this.$axios.post(url, body, {
          disableFlashErrorMsg: true
        })
        if (current !== this.seq) return
        this.preview = data
        this.error = ''
      } catch (error) {
        if (current !== this.seq) return
        this.error = responseErrorText(error?.response?.data) || String(error)
      } finally {
        if (current === this.seq) this.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.template-targets-preview {
  width: 100%;
  &:not(.is-compact) {
    max-width: 640px;
  }
}
</style>
