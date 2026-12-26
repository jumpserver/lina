<template>
  <el-popover :visible="!inline && open && !disabled" v-bind="popover">
    <template #reference>
      <div
        class="label-color-input"
        :class="{ 'is-inline': inline, 'is-compact': compact || inline }"
      >
        <el-input
          ref="field"
          :model-value="draft ?? modelValue"
          :disabled="disabled"
          :aria-label="$t('LabelColor')"
          role="combobox"
          :aria-expanded="inline || open"
          :aria-controls="paletteId"
          :aria-activedescendant="active < 0 ? undefined : paletteId + '-' + active"
          class="label-color-input__hex"
          placeholder="#0969da"
          autocomplete="off"
          :spellcheck="false"
          @focus="show"
          @blur="blur"
          @click="show"
          @input="input"
          @keydown="navigate"
        />
        <button
          v-button-tooltip="$t('RandomLabelColor')"
          type="button"
          class="label-color-input__random"
          :aria-label="$t('RandomLabelColor')"
          :style="labelColors(color)"
          :disabled="disabled"
          @click="choose(randomLabelColor(color))"
        >
          <svg-icon icon-class="label-refresh" aria-hidden="true" />
        </button>
        <ILabel v-if="preview" :label="preview" :show-tooltip="false" />
        <slot />
        <LabelPalette v-if="inline" v-bind="palette" @select="choose" @hover="active = -1" />
      </div>
    </template>
    <LabelPalette v-if="!inline" v-bind="palette" @select="choose" @hover="active = -1" />
  </el-popover>
</template>

<script setup>
import { computed, ref, useId } from 'vue'
import { useFormItem } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { bulkActionMenuProps, rowActionMenuProps } from '@/components/Table/actionMenu'
import LabelPalette from './LabelPalette.vue'
import ILabel from './index.vue'
import { labelColors } from './labelColors'
import { labelHex, LABEL_COLORS, labelPalettePopover, randomLabelColor } from './colorPresets'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: String, default: '' },
  inline: Boolean,
  compact: Boolean,
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue', 'blur', 'invalid'])
const { form, formItem } = useFormItem()
const { t } = useI18n()
const color = computed(() => labelHex(props.modelValue) || props.modelValue)
const preview = computed(() => {
  if (props.inline || props.compact) return null
  return {
    name: form?.model?.name?.trim() || t('LabelPreviewName'),
    value: form?.model?.value?.trim() || t('LabelPreviewValue'),
    color: color.value
  }
})
const popover = computed(() => ({
  ...(props.compact ? rowActionMenuProps : bulkActionMenuProps),
  ...labelPalettePopover
}))
const paletteId = useId()
const draft = ref(null)
const open = ref(false)
const active = ref(-1)
const field = ref(null)
const palette = computed(() => ({
  paletteId,
  color: color.value,
  active: active.value,
  disabled: props.disabled
}))
defineExpose({ focus: () => field.value?.focus() })

function show() {
  if (!props.disabled && !props.inline) open.value = true
}

function hide() {
  open.value = false
  active.value = -1
}

function blur() {
  draft.value = null
  hide()
  emit('blur')
}

function input(value) {
  // Preserve the caret while typing, even if a short hex code is already valid.
  show()
  draft.value = value
  active.value = -1
  const hex = labelHex(value)
  if (hex) formItem?.clearValidate()
  emit('update:modelValue', hex || value)
}

function choose(value, index = -1) {
  if (props.disabled) return
  draft.value = null
  formItem?.clearValidate()
  emit('update:modelValue', value)
  active.value = index
}

function navigate(event) {
  if (event.isComposing) return
  const { key } = event
  if (key === 'Enter' && active.value === -1 && !labelHex(color.value)) emit('invalid')
  if (key === 'Escape' && open.value) {
    hide()
  } else if (key === 'Enter' && active.value !== -1) {
    // The palette stays open. Continue arrow navigation from the chosen swatch.
    choose(LABEL_COLORS[active.value], active.value)
  } else if (
    key === 'ArrowDown' ||
    key === 'ArrowUp' ||
    (active.value !== -1 && (key === 'ArrowLeft' || key === 'ArrowRight'))
  ) {
    show()
    const offset = { ArrowDown: 8, ArrowUp: -8, ArrowLeft: -1, ArrowRight: 1 }
    const count = LABEL_COLORS.length
    active.value =
      active.value === -1
        ? Math.max(0, LABEL_COLORS.indexOf(color.value))
        : (active.value + offset[key] + count) % count
  } else {
    return
  }
  event.preventDefault()
  event.stopPropagation()
}
</script>

<style lang="scss" scoped>
.label-color-input {
  --label-color-size: 30px;
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;

  &.is-compact {
    --label-color-size: 24px;
  }

  &.is-inline {
    flex-wrap: wrap;
    row-gap: 10px;
    .label-palette {
      flex: 0 0 100%;
    }
  }

  &__random,
  &__hex {
    flex: none;
  }

  &__random {
    width: var(--label-color-size);
    height: var(--label-color-size);
    font-size: 16px;
    border-radius: var(--list-corner-radius, 4px);

    &:focus-visible:not(:hover) {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
    }
  }

  &__hex.el-input {
    width: 136px;
    height: var(--label-color-size);
    :deep(input) {
      font-size: 14px;
      font-family: ui-monospace, monospace;
    }
  }

  &.is-compact &__hex.el-input {
    width: 116px;
    :deep(input) {
      font-size: 13px;
    }
  }

  &.is-compact:not(.is-inline) &__hex.el-input {
    flex: 1;
    min-width: 0;
  }

  &:not(.is-compact) {
    display: grid;
    grid-template-columns: minmax(0, 136px) var(--label-color-size) minmax(0, auto);
    width: fit-content;
    row-gap: var(--form-section-gap, 15px);

    .resource-label {
      grid-column: 1 / -1;
      margin-inline-start: 0;
      --label-max-width: min(100%, 280px);
    }
  }

  @container (max-width: 270px) {
    &:not(.is-compact) {
      grid-template-columns: auto auto;
    }
  }
}

.label-color-input__random {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--label-color);
  color: var(--label-text);
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  padding: 0;
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
}
</style>
