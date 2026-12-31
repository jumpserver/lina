<template>
  <el-select
    v-combobox-required="ariaRequired"
    v-bind="selectAttrs"
    class="settings-select"
    :class="{
      'settings-select--single': singleChoice,
      'settings-select--double-caret': defaultSingleSuffix,
      'settings-select--pointer': pointerInteraction
    }"
    :style="optionWidthStyle"
    :model-value="value"
    :show-arrow="false"
    :offset="6"
    :placement="preferStart ? 'bottom-start' : menuPlacement"
    :fallback-placements="fallbackPlacements"
    :popper-class="menuClasses"
    @pointerdown.capture="keyboardNavigating = false"
    @keydown.capture="handleNavigationKey"
    @update:model-value="$emit('input', $event)"
    @change="$emit('change', $event)"
    @visible-change="handleVisibleChange"
  >
    <template v-if="selectedOption?.logo" #prefix>
      <img class="settings-select-logo" :src="selectedOption.logo" alt="" />
    </template>
    <template v-if="options">
      <el-option
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        :label="option.label"
        :disabled="option.disabled"
        @mousemove="keyboardNavigating = false"
      >
        <el-icon
          v-if="singleChoice && option.value === value"
          class="settings-select-option-check"
          aria-hidden="true"
          ><Check
        /></el-icon>
        <slot name="option" :option="option">
          <img v-if="option.logo" class="settings-select-logo" :src="option.logo" alt="" />
          <span>{{ option.label }}</span>
        </slot>
        <span
          v-if="defaultOption !== undefined && option.value === defaultOption"
          class="settings-option-default"
        >
          {{ $t('SettingsForm.DefaultOption') }}
        </span>
      </el-option>
    </template>
    <slot v-else />
    <template v-if="$slots.label" #label="props">
      <slot name="label" v-bind="props" :open="open" />
    </template>
  </el-select>
</template>

<script>
import { markRaw } from 'vue'
import { DCaret } from '@element-plus/icons-vue'
import inputModality from './inputModality'
import { SETTINGS_EDITOR_CONTEXT } from './context'

const singleChoiceSuffixIcon = markRaw(DCaret)

export default {
  name: 'SettingsSelect',
  inheritAttrs: false,
  directives: {
    // Element Plus applies unknown attributes to its outer div, not to the focusable input.
    comboboxRequired(el, { value, oldValue }) {
      if (value === oldValue) return
      const input = el.querySelector('input[role="combobox"]')
      if (value) input?.setAttribute('aria-required', 'true')
      else if (oldValue) input?.removeAttribute('aria-required')
    }
  },
  mixins: [inputModality],
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    ariaRequired: { type: Boolean, default: undefined },
    value: { type: [String, Number, Boolean, Array], default: '' },
    options: { type: Array, default: undefined },
    defaultOption: { type: [String, Number, Boolean], default: undefined },
    preferStart: Boolean,
    popperClass: { type: String, default: '' },
    fitContent: { type: Boolean, default: true }
  },
  emits: ['input', 'change'],
  data() {
    return {
      open: false,
      unregisterEditor: null,
      optionWidth: null,
      menuPlacement: 'bottom-start',
      keyboardNavigating: false
    }
  },
  computed: {
    singleChoice() {
      return ![true, ''].includes(this.$attrs.multiple)
    },
    selectedOption() {
      return this.singleChoice && this.options?.find((option) => option.value === this.value)
    },
    defaultSingleSuffix() {
      return (
        this.singleChoice &&
        this.$attrs.suffixIcon === undefined &&
        this.$attrs['suffix-icon'] === undefined
      )
    },
    fitsSingleChoice() {
      return this.fitContent && this.singleChoice && !!this.options?.length
    },
    menuClass() {
      return `settings-select-options-${this.$.uid}`
    },
    menuClasses() {
      return [
        this.menuClass,
        'settings-select-options',
        this.fitsSingleChoice && 'settings-select-options--fit',
        this.pointerInteraction && !this.keyboardNavigating && 'settings-select-options--pointer',
        this.popperClass
      ]
        .filter(Boolean)
        .join(' ')
    },
    fallbackPlacements() {
      if (this.preferStart) return ['bottom-end', 'top-start', 'top-end']
      return [this.menuPlacement === 'bottom-end' ? 'top-end' : 'top-start']
    },
    optionWidthStyle() {
      return this.optionWidth === null
        ? undefined
        : { width: `${this.optionWidth}px`, maxWidth: '100%' }
    },
    selectAttrs() {
      const attrs = { ...this.$attrs }
      delete attrs.modelValue
      delete attrs['model-value']
      delete attrs['onUpdate:modelValue']
      delete attrs['onUpdate:model-value']
      if (this.defaultSingleSuffix) attrs.suffixIcon = singleChoiceSuffixIcon
      if (this.fitsSingleChoice) {
        // The trigger follows its selected label; the menu measures all choices.
        delete attrs['fit-input-width']
        attrs.fitInputWidth = false
      }
      return attrs
    }
  },
  mounted() {
    this.unregisterEditor = this.settingsEditorContext?.register(
      (target) => this.open && !!target.closest?.(`.${this.menuClass}`)
    )
    this.observeOptionWidth()
    this.updateOptionWidth()
    document.fonts?.ready.then(this.updateOptionWidth)
    document.fonts?.addEventListener('loadingdone', this.updateOptionWidth)
  },
  updated() {
    // Covers translated/async options, size changes and suffix icons without
    // rebuilding the select or changing the current selection/focus.
    this.updateOptionWidth()
    if (this.open) this.updateMenuPlacement()
  },
  activated() {
    this.observeOptionWidth()
    this.updateOptionWidth()
  },
  deactivated() {
    this.open = false
    this.stopOptionWidthObserver()
    this.stopPlacementObservers()
  },
  beforeUnmount() {
    this.unregisterEditor?.()
    this.stopOptionWidthObserver()
    this.stopPlacementObservers()
    document.fonts?.removeEventListener('loadingdone', this.updateOptionWidth)
  },
  methods: {
    observeOptionWidth() {
      this.stopOptionWidthObserver()
      // A parent v-show can reveal this select without updating its props or
      // rendering it again. Re-measure when its hidden box becomes visible.
      this.optionWidthResizeObserver = new ResizeObserver(this.updateOptionWidth)
      this.optionWidthResizeObserver.observe(this.$el)
    },
    stopOptionWidthObserver() {
      this.optionWidthResizeObserver?.disconnect()
      this.optionWidthResizeObserver = null
    },
    handleNavigationKey(event) {
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) {
        this.keyboardNavigating = true
      }
    },
    handleVisibleChange(visible) {
      this.open = visible
      this.stopPlacementObservers()
      if (!visible || this.preferStart) return
      this.updateMenuPlacement()
      const row = this.$el.closest('.el-form-item')
      const card = this.$el.closest('.settings-card')
      // Observe only while open; card layout already owns responsive stacking.
      this.placementResizeObserver = new ResizeObserver(this.updateMenuPlacement)
      this.placementResizeObserver.observe(row || this.$el)
      if (card) {
        this.placementMutationObserver = new MutationObserver(this.updateMenuPlacement)
        this.placementMutationObserver.observe(card, {
          attributes: true,
          attributeFilter: ['data-field-layout', 'class']
        })
      }
    },
    stopPlacementObservers() {
      this.placementResizeObserver?.disconnect()
      this.placementMutationObserver?.disconnect()
      this.placementResizeObserver = null
      this.placementMutationObserver = null
    },
    updateMenuPlacement() {
      if (!this.open || this.preferStart || !this.$el?.isConnected) return
      const row = this.$el.closest('.el-form-item')
      const card = this.$el.closest('.settings-card')
      const belowLabel =
        !card ||
        card.matches('.settings-form-card, [data-field-layout="stacked"]') ||
        row?.matches('.settings-row--wide, .settings-row--radio')
      const label = row?.querySelector(':scope > .el-form-item__label')
      // The geometric check covers a naturally wrapped row before its card's
      // shared layout observer has published data-field-layout="stacked".
      const inline =
        !belowLabel &&
        label?.getClientRects().length &&
        this.$el.getBoundingClientRect().top < label.getBoundingClientRect().bottom - 0.5
      this.menuPlacement = inline ? 'bottom-end' : 'bottom-start'
    },
    updateOptionWidth() {
      if (!this.$el?.isConnected) return
      if (!this.fitsSingleChoice) {
        this.optionWidth = null
        return
      }
      const wrapper = this.$el.querySelector('.el-select__wrapper')
      const text = this.$el.querySelector('.el-select__placeholder') || wrapper
      if (!wrapper || !wrapper.getClientRects().length) return
      const textStyle = getComputedStyle(text)
      const style = getComputedStyle(wrapper)
      this.widthCanvas ||= document.createElement('canvas')
      const context = this.widthCanvas.getContext('2d')
      context.font = textStyle.font
      const spacing = parseFloat(textStyle.letterSpacing) || 0
      const label = String(
        this.selectedOption?.label ?? text.textContent?.trim() ?? this.value ?? ''
      )
      const labelWidth = context.measureText(label).width + Array.from(label).length * spacing
      const accessories = ['.el-select__prefix', '.el-select__suffix']
        .map((selector) => this.$el.querySelector(selector)?.getBoundingClientRect().width || 0)
        .filter((width) => width > 0)
      const chrome = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce(
        (sum, property) => sum + (parseFloat(style[property]) || 0),
        0
      )
      // Fit the current value, leaving one character of room beyond its chrome.
      const width = Math.ceil(
        labelWidth +
          chrome +
          accessories.reduce((sum, width) => sum + width, 0) +
          accessories.length * (parseFloat(style.columnGap) || 0) +
          (parseFloat(textStyle.fontSize) || 12) +
          1
      )
      // Changing the trigger width also notifies the observer. Only update Vue
      // when the measured intrinsic width changes, avoiding a resize loop.
      if (width !== this.optionWidth) this.optionWidth = width
    }
  }
}
</script>

<style>
.settings-select {
  max-width: 100%;
}

.settings-select-logo {
  width: 16px;
  height: 16px;
  object-fit: contain;
  vertical-align: middle;
}

.settings-select-options .settings-select-logo {
  margin-inline-end: 8px;
}

.settings-select .el-select__wrapper {
  /* Keep a real border so removing the pointer-focus shadow never removes
     the frame drawn by Element Plus. */
  border: 1px solid var(--el-border-color);
  border-radius: var(--list-corner-radius, 4px);
  box-shadow: none;
}

.settings-select--single .el-select__placeholder {
  font-weight: var(--settings-select-value-weight, 600);
}

.settings-select--double-caret .el-select__suffix > .el-select__caret:not(.el-select__clear) {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  transform: none;
  transition: none;
}

.settings-select--single
  .el-select__wrapper:not(.is-disabled)
  .el-select__placeholder:not(.is-transparent) {
  color: var(--el-text-color-regular);
}

/* Pointer activation keeps the resting border. Keyboard navigation remains
   visible without tying the trigger's background to its persistent focus. */
.settings-select .el-select__wrapper.is-focused:not(.is-disabled) {
  border-color: var(--el-border-color);
  box-shadow: none;
}

.settings-select:not(.settings-select--pointer) .el-select__wrapper.is-focused:not(.is-disabled) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

/* Natural menu sizing uses option typography and check/padding space,
   independently of the trigger. Long translations wrap at the viewport. */
.settings-select-options--fit {
  width: max-content;
  max-width: calc(100vw - 24px);
}

.settings-select-options--fit .el-select-dropdown {
  max-width: calc(100vw - 24px);
}

.settings-select-options.settings-select-options--fit
  .el-select-dropdown:not(.is-multiple)
  .el-select-dropdown__item {
  height: auto;
  min-height: 34px;
  padding-block: 7px;
  padding-inline-end: calc(20px + 1em);
  line-height: 20px;
  white-space: normal;
  overflow-wrap: anywhere;
}

/* Keep selection and keyboard interaction on the option, without nested inputs. */
.settings-select-options .el-select-dropdown:not(.is-multiple) .el-select-dropdown__item {
  padding-inline: 32px 14px;
  font-weight: 400;
}

.settings-select-options
  .el-select-dropdown:not(.is-multiple)
  .el-select-dropdown__item.is-selected {
  font-weight: 400;
}

.settings-select-options
  .el-select-dropdown:not(.is-multiple)
  .el-select-dropdown__item:not(.is-disabled) {
  color: var(--color-text-primary, var(--el-text-color-primary));
}

.settings-select-options .settings-select-option-check {
  position: absolute;
  inset-inline-start: 10px;
  top: 50%;
  width: 14px;
  height: 14px;
  color: inherit;
  transform: translateY(-50%);
}

.settings-select-options--pointer
  .el-select-dropdown:not(.is-multiple)
  .el-select-dropdown__item:not(.is-disabled):hover {
  background-color: var(--dropdown-item-bg);
}

/* Element Plus initially marks the selected item as hovering. Pointer-opened
   menus highlight only the item actually under the pointer; arrows keep the
   native keyboard-navigation highlight and selected check mark. */
.settings-select-options--pointer
  .el-select-dropdown:not(.is-multiple)
  .el-select-dropdown__item.is-hovering:not(.is-disabled, :hover, :active) {
  background-color: transparent;
}
.settings-select-options.settings-page-size-options .el-select-dropdown__item {
  height: 28px;
  line-height: 28px;
  font-size: 12px;
  text-align: start;
}
</style>
