<template>
  <div class="settings-duration-input">
    <el-input
      class="settings-number-input__control jms-input-spacing"
      :model-value="baseValue === null ? '' : String(baseValue / factor)"
      :aria-label="fieldLabel"
      :disabled="disabled"
      :placeholder="placeholder"
      inputmode="numeric"
      @update:model-value="updateAmount"
    />
    <SettingsSelect
      v-if="unitOptions.length > 1"
      :value="factor"
      :options="unitOptions"
      :aria-label="$t('Unit')"
      :disabled="disabled"
      :validate-event="false"
      @input="requestUnit"
    />
    <span v-else class="settings-duration-input__unit">{{ unitOptions[0].label }}</span>
    <SettingsDialog
      class="duration-unit-dialog"
      :visible="pendingFactor !== null"
      :title="$t('SettingsForm.ChangeDurationUnit', { field: fieldLabel })"
      width="460px"
      @update:visible="onDialogVisibility"
      @cancel="pendingFactor = null"
    >
      <div v-if="pendingFactor !== null" class="duration-preview">
        <div class="duration-comparison">
          <dl>
            <dt>{{ $t('BeforeChange') }}</dt>
            <dd>{{ formatDuration(baseValue, factor) }}</dd>
          </dl>
          <el-icon class="duration-switch" aria-hidden="true"><Switch /></el-icon>
          <dl>
            <dt>{{ $t('AfterChange') }}</dt>
            <dd class="duration-target jms-form-controls">
              <el-input
                v-model="draftAmount"
                class="settings-number-input__control jms-input-spacing"
                inputmode="numeric"
                :aria-label="$t('AfterChange')"
                :aria-invalid="Boolean(draftError)"
                :validate-event="false"
                @keydown.enter.prevent.stop="confirmUnit"
              />
              <span>{{ unitOptions.find((option) => option.value === pendingFactor)?.label }}</span>
            </dd>
          </dl>
        </div>
        <p v-if="draftError" role="alert" class="duration-limit">{{ draftError }}</p>
        <p v-else aria-live="polite">{{ changeHint }}</p>
      </div>
      <template #footer>
        <el-button class="dialog-cancel-action" @click="pendingFactor = null">{{
          $t('Cancel')
        }}</el-button>
        <el-button
          type="primary"
          :disabled="disabled || Boolean(draftError)"
          @click="confirmUnit"
          >{{ $t('Confirm') }}</el-button
        >
      </template>
    </SettingsDialog>
  </div>
</template>

<script>
import { useFormItem } from 'element-plus'
import SettingsSelect from './SettingsSelect.vue'
import SettingsDialog from './SettingsDialog.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

const secondsPerUnit = { second: 1, minute: 60, hour: 3600, day: 86400 }

export default {
  name: 'SettingsDurationInput',
  components: { SettingsSelect, SettingsDialog },
  inheritAttrs: false,
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    modelValue: { type: [Number, String], default: '' },
    baseUnit: { type: String, required: true },
    min: { type: Number, required: true },
    max: { type: Number, default: Infinity },
    label: { type: String, default: '' },
    placeholder: { type: String, default: undefined },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  setup() {
    const { formItem } = useFormItem()
    return { formItem }
  },
  data() {
    return { selectedFactor: null, pendingFactor: null, draftAmount: '' }
  },
  computed: {
    fieldLabel() {
      return this.label || this.formItem?.label || this.$t('Duration')
    },
    baseValue() {
      return this.modelValue === '' || this.modelValue == null ? null : Number(this.modelValue)
    },
    unitOptions() {
      const labels = {
        second: this.$t('Second'),
        minute: this.$t('Minute'),
        hour: this.$t('Hour'),
        day: this.$t('Days')
      }
      return Object.entries(secondsPerUnit)
        .map(([unit, seconds]) => ({
          unit,
          label: labels[unit],
          value: seconds / secondsPerUnit[this.baseUnit]
        }))
        .filter(
          ({ value }) =>
            value === 1 ||
            (value > 1 &&
              value <= this.max &&
              Math.ceil(this.min / value) <= Math.floor(this.max / value))
        )
    },
    suggestedAmount() {
      if (this.pendingFactor === null || this.baseValue === null) return null
      return Math.min(
        Math.ceil(this.baseValue / this.pendingFactor),
        Math.floor(this.max / this.pendingFactor)
      )
    },
    proposedValue() {
      if (this.pendingFactor === null || !/^\d+$/.test(this.draftAmount)) return null
      const value = Number(this.draftAmount) * this.pendingFactor
      return Number.isSafeInteger(value) ? value : null
    },
    draftError() {
      if (this.pendingFactor === null) return ''
      if (this.proposedValue === null) return this.$t('IntegerRequired')
      if (this.proposedValue >= this.min && this.proposedValue <= this.max) return ''
      const factor = this.pendingFactor
      const min = this.formatDuration(Math.ceil(this.min / factor) * factor, factor)
      if (!Number.isFinite(this.max)) return this.$t('IntegerMinimumRequired', { min })
      return this.$t('SettingsForm.DurationUnitLimit', {
        min,
        max: this.formatDuration(Math.floor(this.max / factor) * factor, factor)
      })
    },
    changeHint() {
      const delta = this.proposedValue - this.baseValue
      const params = { difference: this.formatDuration(Math.abs(delta), this.factor) }
      if (Number(this.draftAmount) === this.suggestedAmount) {
        return delta < 0
          ? this.$t('SettingsForm.DurationRoundedDownAtLimit', params)
          : this.$t('SettingsForm.DurationRoundedUp', params)
      }
      return delta < 0
        ? this.$t('SettingsForm.DurationShorter', params)
        : this.$t('SettingsForm.DurationLonger', params)
    },
    factor() {
      // Loading or restoring a saved value must display its exact duration without rounding it.
      const value = this.baseValue
      const exact = ({ value: factor }) => value % factor === 0
      const selected = this.unitOptions.find((option) => option.value === this.selectedFactor)
      if (selected && (value === null || exact(selected))) return selected.value
      return (value > 0 && this.unitOptions.findLast(exact)?.value) || 1
    }
  },
  watch: {
    baseValue() {
      // A restored or refreshed value needs a new conversion preview.
      this.pendingFactor = null
    }
  },
  deactivated() {
    this.pendingFactor = null
  },
  methods: {
    formatDuration(value, factor) {
      const option = this.unitOptions.find((option) => option.value === factor)
      if (!option) return ''
      if (value === null) return option.label
      const locale = this.$i18n.locale.replace('_', '-')
      const amount = value / factor
      if (locale.startsWith('zh')) {
        return new Intl.NumberFormat(locale).format(amount) + ' ' + option.label
      }
      return new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: option.unit,
        unitDisplay: 'long'
      }).format(amount)
    },
    onDialogVisibility(visible) {
      if (!visible) this.pendingFactor = null
    },
    updateAmount(text) {
      if (!/^\d*$/.test(text)) return
      const value = text === '' ? '' : Number(text) * this.factor
      if (value !== '' && !Number.isSafeInteger(value)) return
      this.selectedFactor = this.factor
      this.$emit('update:modelValue', value)
    },
    requestUnit(factor) {
      if (this.disabled || factor === this.factor) return
      if (this.baseValue === null || this.baseValue % factor === 0) {
        this.selectedFactor = factor
        return
      }
      this.pendingFactor = factor
      this.draftAmount = String(this.suggestedAmount)
    },
    confirmUnit() {
      if (this.disabled || this.pendingFactor === null || this.draftError) return
      const value = this.proposedValue
      this.selectedFactor = this.pendingFactor
      this.pendingFactor = null
      if (value === this.baseValue) return
      this.$emit('update:modelValue', value)
      this.editor?.finishInputEdit(this.$el)
    }
  }
}
</script>

<style scoped>
.settings-duration-input {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 190px;
  max-width: 100%;
}

.settings-duration-input > .el-input {
  flex: 1;
  min-width: 0;
}

.settings-duration-input__unit {
  color: var(--color-text-secondary);
}

.duration-preview {
  text-align: center;
  display: grid;
  gap: 12px;
}

.duration-comparison {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
}

.duration-comparison dl,
.duration-comparison dd,
.duration-preview p {
  margin: 0;
}

.duration-comparison dt,
.duration-preview p {
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.duration-comparison dt {
  margin-bottom: 4px;
  font-size: 12px;
}

.duration-comparison dd {
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.duration-target {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.duration-target .el-input {
  width: 112px;
  min-width: 0;
}

.duration-target .el-input :deep(.el-input__wrapper) {
  border-radius: var(--list-corner-radius, 4px);
  border-color: var(--el-border-color);
  background-color: var(--el-fill-color-light);
}

.duration-target .el-input:focus-within :deep(.el-input__wrapper) {
  border-color: var(--el-color-primary);
  background-color: var(--el-fill-color-blank);
}

.duration-target > span {
  flex: none;
}

.duration-target :deep(.el-input__inner) {
  font-weight: 600;
  text-align: start;
  font-variant-numeric: tabular-nums;
}

.duration-switch {
  font-size: 16px;
  color: var(--el-text-color-secondary);
}

.duration-preview .duration-limit {
  color: var(--el-color-danger);
}

/* Keep the centered comparison aligned with the dialog when there is no scrollbar. */
:global(
  .el-dialog.dialog.settings-dialog.duration-unit-dialog:not(.settings-dialog--contained)
    > .el-dialog__body
) {
  scrollbar-gutter: auto;
}
</style>
