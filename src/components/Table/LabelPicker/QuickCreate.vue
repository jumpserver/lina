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
      <ILabel v-if="label.name.trim()" :label="label" tooltip-placement="top" />
      <LabelEditorActions
        :busy="busy"
        :disabled="!ready"
        :submit-label="$t('CreateLabel')"
        @cancel="cancel"
      />
    </div>
    <div v-if="error" class="quick-label__error" role="alert">{{ error }}</div>
  </form>
</template>

<script>
import ILabel from '@/components/Widgets/ILabel'
import LabelEditorActions from '@/components/Widgets/ILabel/LabelEditorActions.vue'
import LabelColorInput from '@/components/Widgets/ILabel/LabelColorInput.vue'
import { labelHex, randomLabelColor } from '@/components/Widgets/ILabel/colorPresets'
import { LABEL_API } from '../labelSelector'
import { normalizeLabelFormErrors } from '@/views/labels/utils'

export default {
  name: 'QuickLabelCreate',
  components: { ILabel, LabelColorInput, LabelEditorActions },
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
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(120px, 42%, 174px);
  grid-template-areas:
    'name actions'
    'value color';
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-radius: 6px;
  background: var(--el-fill-color);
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
  &__color {
    grid-area: color;
    min-width: 0;
  }
  &__actions {
    --label-action-size: 24px;
    --label-action-bg: var(--el-bg-color-overlay);
    grid-area: actions;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  &__error {
    grid-column: 1 / -1;
    color: var(--el-color-danger);
    font-size: 12px;
    overflow-wrap: anywhere;
  }
}
</style>
