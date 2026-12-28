<template>
  <div class="definition-with-preview">
    <TargetsEditor
      inventory
      :disabled="disabled"
      :errors="errors"
      :model-value="modelValue"
      :refs="refs"
      :resolved-accounts="resolvedAccounts"
      @update:model-value="onInput"
    />
    <div v-if="loading || error || preview" class="definition-with-preview__preview">
      <TargetsPreview
        :error="error"
        :loading="loading"
        :preview="preview"
        compact
        refreshable
        @refresh="load"
      />
    </div>
  </div>
</template>

<script>
import { toRaw } from 'vue'
import { useFormItem } from 'element-plus'
import { debounce } from 'lodash-es'
import { definitionErrors, isEmptyDefinition, normalizeDefinition } from '@/utils/jms/targets'
import { responseErrorText } from '@/views/ops/Binding/messages'
import TargetsEditor from './TargetsEditor.vue'
import TargetsPreview from './TargetsPreview.vue'

/**
 * A target definition editor with the hosts it selects below it, refreshed a moment
 * after each change. `previewUrl` takes `{ [bodyKey]: definition }` by POST (the
 * inventory or template preview API); it needs the edit role, like editing.
 */
export default {
  name: 'DefinitionWithPreview',
  components: { TargetsEditor, TargetsPreview },
  props: {
    modelValue: { type: Object, default: () => ({}) },
    refs: { type: Object, default: () => ({}) },
    disabled: { type: Boolean, default: false },
    errors: { type: [Object, String, Array], default: null },
    previewUrl: { type: String, default: '/api/v1/ops/inventories/preview/' },
    bodyKey: { type: String, default: 'definition' }
  },
  emits: ['update:modelValue', 'change', 'input'],
  setup() {
    return useFormItem()
  },
  data() {
    return { preview: null, loading: false, error: '', seq: 0 }
  },
  created() {
    this.scheduleLoad = debounce(this.load, 600)
  },
  mounted() {
    if (!isEmptyDefinition(this.modelValue)) this.load()
  },
  beforeUnmount() {
    this.scheduleLoad.cancel()
  },
  computed: {
    resolvedAccounts() {
      const hosts = [...(this.preview?.hosts || []), ...(this.preview?.excluded || [])]
      return Object.fromEntries(
        hosts.filter((host) => host.asset_id).map((host) => [host.asset_id, host.account])
      )
    },
    defaultAccount() {
      return this.form?.model?.default_account ?? this.modelValue.default_account ?? ''
    }
  },
  watch: {
    defaultAccount(value) {
      if (value !== this.modelValue.default_account) this.onInput(this.modelValue)
    },
    // Loading an object (edit pages) fills the value after mounting.
    modelValue(value, previous) {
      if (toRaw(value) !== toRaw(this.lastEmitted) && previous !== value) {
        this.lastEmitted = null
        this.refreshPreview()
      }
    }
  },
  methods: {
    refreshPreview() {
      this.seq++
      this.preview = null
      this.error = ''
      this.loading = !isEmptyDefinition(this.lastEmitted || this.modelValue)
      if (this.loading) this.scheduleLoad()
      else this.scheduleLoad.cancel()
    },
    onInput(targets) {
      const value = { ...targets, default_account: this.defaultAccount }
      this.lastEmitted = value
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
      if (this.formItem?.validateState === 'error') {
        this.$nextTick(() => this.formItem.validate('submit', () => {}))
      }
      this.refreshPreview()
    },
    async load() {
      const current = ++this.seq
      const value = this.lastEmitted || this.modelValue
      const definition = normalizeDefinition(value)
      if (isEmptyDefinition(definition) || Object.keys(definitionErrors(value)).length) {
        this.loading = false
        this.preview = null
        this.error = ''
        return
      }
      this.loading = true
      try {
        const data = await this.$axios.post(
          this.previewUrl,
          { [this.bodyKey]: definition },
          { disableFlashErrorMsg: true }
        )
        if (current !== this.seq) return
        this.preview = data
        this.error = ''
      } catch (error) {
        if (current !== this.seq) return
        // Invalid definitions show their errors in the editor once saved; say so here.
        this.error = responseErrorText(error?.response?.data) || String(error)
      } finally {
        if (current === this.seq) this.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.definition-with-preview {
  width: 100%;
  min-width: 0;
}

.definition-with-preview__preview {
  margin-top: 8px;
}
</style>
