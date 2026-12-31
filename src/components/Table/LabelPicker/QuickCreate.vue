<template>
  <form
    class="quick-label"
    @submit.prevent="create"
    @keydown.up.stop
    @keydown.down.stop
    @keydown.esc.stop="!$event.isComposing && cancel()"
  >
    <el-input
      ref="name"
      v-model="label.name"
      class="quick-label__name"
      :aria-label="$t('LabelName')"
      :placeholder="$t('LabelNamePlaceholder')"
      :disabled="busy"
      maxlength="64"
      @input="error = ''"
    />
    <el-input
      ref="value"
      v-model="label.value"
      class="quick-label__value"
      :aria-label="$t('LabelFilterValueLabel')"
      :placeholder="$t('LabelValuePlaceholder')"
      :disabled="busy"
      maxlength="64"
      @input="error = ''"
    />
    <div class="quick-label__preview">
      <LabelPreview :label="label" tooltip-placement="top" />
    </div>
    <div class="quick-label__color">
      <LabelColorInput
        v-model="label.color"
        compact
        :disabled="busy"
        @update:model-value="error = ''"
        @blur="validateColor"
        @invalid="validateColor"
      />
    </div>
    <div class="quick-label__actions">
      <LabelEditorActions
        :show-cancel="false"
        :busy="busy"
        :disabled="!ready"
        :submit-label="$t('CreateLabel')"
      />
    </div>
    <div v-if="error" class="quick-label__error" role="alert">{{ error }}</div>
  </form>
</template>

<script>
import LabelPreview from '@/components/Widgets/ILabel/LabelPreview.vue'
import LabelEditorActions from '@/components/Widgets/ILabel/LabelEditorActions.vue'
import LabelColorInput from '@/components/Widgets/ILabel/LabelColorInput.vue'
import { labelHex, randomLabelColor } from '@/components/Widgets/ILabel/colorPresets'
import { LABEL_API } from '../labelSelector'
import { normalizeLabelFormErrors } from '@/views/labels/utils'

export default {
  name: 'QuickLabelCreate',
  components: { LabelPreview, LabelColorInput, LabelEditorActions },
  props: {
    initialKey: { type: String, default: '' }
  },
  emits: ['created', 'cancel', 'busy'],
  data() {
    return {
      label: { name: this.initialKey, value: '', color: randomLabelColor() },
      error: '',
      busy: false
    }
  },
  computed: {
    validColor() {
      return Boolean(labelHex(this.label.color))
    },
    ready() {
      return Boolean(
        !this.busy && this.validColor && this.label.name.trim() && this.label.value.trim()
      )
    }
  },
  mounted() {
    this.$refs.name.focus()
    this.$refs.name.select()
  },
  methods: {
    validateColor() {
      if (!this.validColor) this.error = this.$t('InvalidLabelColor')
    },
    resume() {
      const input = this.label.name.trim() ? this.$refs.value : this.$refs.name
      input.focus()
    },
    cancel() {
      if (!this.busy) this.$emit('cancel')
    },
    async create() {
      if (!this.ready) return
      this.busy = true
      this.$emit('busy', true)
      this.error = ''
      try {
        const { name, value, color } = this.label
        const created = await this.$axios.post(
          LABEL_API,
          { name: name.trim(), value: value.trim(), color },
          { handleBadRequestInline: true }
        )
        this.$emit('created', created)
        this.$message.success(this.$t('LabelCreateSuccess'))
      } catch (error) {
        // Other failures use the request layer's standard notification.
        if (error.response?.status !== 400) return
        const detail = normalizeLabelFormErrors(error.response.data)
        const messages = typeof detail === 'string' ? [detail] : Object.values(detail || {}).flat()
        this.error = messages.filter(Boolean).join(' ') || this.$t('BadRequestErrorMsg')
      } finally {
        this.busy = false
        this.$emit('busy', false)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.quick-label {
  $column-gap: 8px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) var(--label-action-size);
  grid-template-areas:
    'name value actions'
    'preview color color';
  align-items: center;
  gap: 12px $column-gap;
  padding: 18px var(--label-create-inset);
  min-width: 0;

  &__name,
  &__value {
    :deep(.el-input__inner::placeholder) {
      font-size: 12px;
    }
  }
  &__name {
    grid-area: name;
  }
  &__value {
    grid-area: value;
  }
  &__preview {
    --label-max-width: 100%;
    grid-area: preview;
    min-width: 0;
    display: flex;
  }
  &__color {
    grid-area: color;
    min-width: 0;

    // The color field and refresh button share the value and submit tracks.
    :deep(.label-color-input) {
      gap: $column-gap;
      --label-color-size: var(--label-action-size);
    }
  }
  &__actions {
    grid-area: actions;
    display: flex;
    --submit-hover-bg: var(--el-color-primary);

    html.dark & {
      --submit-hover-bg: var(--color-primary-light-1);
    }
    :deep(.label-editor__submit[type='submit']) {
      color: #000;
      background: #fff;

      &:disabled {
        color: #a8abb2;
        background: #e4e7ed;
      }
      &:enabled:is(:hover, :focus-visible, :active) {
        color: #fff;
        background: var(--submit-hover-bg);
      }
      &:enabled:active {
        background: color-mix(in srgb, var(--submit-hover-bg) 88%, black);
      }
    }
  }
  &__error {
    grid-column: 1 / -1;
    color: var(--el-color-danger);
    font-size: 12px;
    overflow-wrap: anywhere;
  }
}
</style>
