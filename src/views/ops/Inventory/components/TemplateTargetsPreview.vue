<template>
  <TargetsPreview
    :empty-text="$t('OpsInventory.PreviewEmpty')"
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
import { idOf, isEmptyDefinition, normalizeDefinition, TARGET_MODES } from '@/utils/jms/targets'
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
  'target_group',
  'type'
]

/**
 * The hosts a job template form would run on, refreshed a moment after its targets or
 * run identity change (`job-templates/preview-targets/`, needs the edit role).
 */
export default {
  name: 'TemplateTargetsPreview',
  components: { TargetsPreview },
  setup() {
    return { form: inject(FORM_RENDERER_KEY, null) }
  },
  data() {
    return { preview: null, loading: false, error: '', seq: 0, targetGroup: '' }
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
      if (!this.form?.getFormValue) return
      this.$watch(() => JSON.stringify(this.values()), this.scheduleLoad, { immediate: true })
    })
  },
  beforeUnmount() {
    this.scheduleLoad.cancel()
  },
  methods: {
    values() {
      const value = this.form?.getFormValue?.() || {}
      return Object.fromEntries(WATCHED.map((key) => [key, value[key]]))
    },
    body(value) {
      const body = {
        runas: value.runas || '',
        runas_policy: value.runas_policy || 'skip',
        module: value.module || ''
      }
      if (value.target_mode === TARGET_MODES.inventory) {
        const inventory = idOf(value.inventory)
        if (!inventory) return null
        return { ...body, inventory, inventory_revision: value.inventory_revision || 'latest' }
      }
      const targets = normalizeDefinition(value.targets)
      if (isEmptyDefinition(targets)) return null
      return { ...body, targets }
    },
    async load() {
      const value = this.values()
      const current = ++this.seq
      const body = this.body(value)
      this.targetGroup =
        (value.type?.value ?? value.type) === 'adhoc' ? value.target_group || '' : ''
      if (!body) {
        this.preview = null
        this.error = ''
        return
      }
      this.loading = true
      try {
        const data = await this.$axios.post('/api/v1/ops/job-templates/preview-targets/', body, {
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
  max-width: 640px;
}
</style>
