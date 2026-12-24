<template>
  <div class="definition-with-preview">
    <div class="definition-with-preview__editor">
      <TargetsEditor
        :disabled="disabled"
        :errors="errors"
        :model-value="modelValue"
        :refs="refs"
        @update:model-value="onInput"
      />
    </div>
    <div class="definition-with-preview__preview">
      <TargetsPreview
        :empty-text="$t('OpsInventory.PreviewEmpty')"
        :error="error"
        :loading="loading"
        :preview="preview"
        refreshable
        @refresh="load"
      />
    </div>
  </div>
</template>

<script>
import { toRaw } from 'vue'
import { debounce } from 'lodash-es'
import { invalidRanges, isEmptyDefinition, normalizeDefinition } from '@/utils/jms/targets'
import { responseErrorText } from '@/views/ops/Binding/messages'
import TargetsEditor from './TargetsEditor.vue'
import TargetsPreview from './TargetsPreview.vue'

/**
 * A target definition editor with the hosts it selects beside it, refreshed a moment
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
  watch: {
    // Loading an object (edit pages) fills the value after mounting.
    modelValue(value, previous) {
      if (toRaw(value) !== toRaw(this.lastEmitted) && previous !== value) {
        this.lastEmitted = null
        this.scheduleLoad()
      }
    }
  },
  methods: {
    onInput(value) {
      this.lastEmitted = value
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
      this.scheduleLoad()
    },
    async load() {
      const current = ++this.seq
      const definition = normalizeDefinition(this.lastEmitted || this.modelValue)
      if (isEmptyDefinition(definition) || invalidRanges(definition.ranges)) {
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
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 16px;
  width: 100%;
}

.definition-with-preview__editor {
  flex: 1 1 520px;
  min-width: 0;
}

.definition-with-preview__preview {
  position: sticky;
  top: 12px;
  flex: 0 1 340px;
  min-width: 280px;
}
</style>
