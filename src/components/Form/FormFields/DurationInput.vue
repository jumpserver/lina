<template>
  <el-input
    :model-value="amount"
    :aria-label="label"
    :disabled="disabled"
    inputmode="decimal"
    @update:model-value="updateAmount"
  >
    <template #suffix>
      <el-select
        :model-value="unit"
        :aria-label="$t('Unit')"
        :disabled="disabled"
        :validate-event="false"
        class="duration-unit"
        @update:model-value="updateUnit"
      >
        <el-option
          v-for="option in unitOptions"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
    </template>
  </el-input>
</template>

<script>
const SECONDS_PER_UNIT = { second: 1, minute: 60, hour: 3600, day: 86400 }

// Unit sizes are expressed in the base unit the API stores, e.g. hour => { hour: 1, day: 24 }.
function unitSizes(baseUnit) {
  const base = SECONDS_PER_UNIT[baseUnit]
  return Object.entries(SECONDS_PER_UNIT)
    .filter(([, seconds]) => seconds >= base)
    .map(([name, seconds]) => ({ name, size: seconds / base }))
}

function exactUnit(value, baseUnit) {
  const sizes = unitSizes(baseUnit).map(({ size }) => size)
  return sizes.reverse().find((size) => value >= size && value % size === 0) ?? 1
}

const displayAmount = (value, unit) =>
  Number.isFinite(value) ? Number((value / unit).toFixed(6)).toString() : ''

function toBaseValue(amount, unit) {
  const text = amount.trim()
  if (!text) return ''
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return NaN
  const number = Number(text)
  const value = Math.round(number * unit)
  // Accept the same precision used to display repeating hour or day fractions.
  return Number(displayAmount(value, unit)) === number ? value : NaN
}

export default {
  name: 'DurationInput',
  inheritAttrs: false,
  props: {
    // The API value is an integer number of this unit; larger units are converted on input.
    modelValue: { type: [Number, String], default: '' },
    baseUnit: {
      type: String,
      default: 'minute',
      validator: (unit) => unit in SECONDS_PER_UNIT
    },
    label: { type: String, required: true },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  data() {
    const value = this.modelValue === '' || this.modelValue == null ? NaN : Number(this.modelValue)
    const unit = exactUnit(value, this.baseUnit)
    return { unit, amount: displayAmount(value, unit) }
  },
  computed: {
    unitOptions() {
      const labels = {
        second: this.$t('Second'),
        minute: this.$t('Minute'),
        hour: this.$t('Hour'),
        day: this.$t('Days')
      }
      return unitSizes(this.baseUnit).map(({ name, size }) => ({
        label: labels[name],
        value: size
      }))
    }
  },
  watch: {
    modelValue(value) {
      if (!Object.is(value, toBaseValue(this.amount, this.unit))) {
        const number = value === '' || value == null ? NaN : Number(value)
        this.amount = displayAmount(number, this.unit)
      }
    }
  },
  methods: {
    updateAmount(amount) {
      this.amount = amount
      this.$emit('update:modelValue', toBaseValue(amount, this.unit))
    },
    updateUnit(unit) {
      const value = toBaseValue(this.amount, this.unit)
      this.unit = unit
      if (Number.isFinite(value)) {
        this.amount = displayAmount(value, unit)
      } else {
        this.$emit('update:modelValue', toBaseValue(this.amount, unit))
      }
    }
  }
}
</script>

<style scoped>
.duration-unit {
  width: 7em;
  margin-inline-start: 4px;
  border-inline-start: 1px solid var(--el-border-color-light);
}

.duration-unit :deep(.el-select__wrapper) {
  padding-inline: 8px 0;
  border: 0 !important;
  box-shadow: none;
  background: transparent;
}
</style>
