<template>
  <div class="compound-field phone-input" :class="{ 'phone-input--searchable': searchableCode }">
    <SettingsSelect
      v-if="searchableCode"
      class="phone-input__code"
      :value="selectedCountryId"
      :options="countryOptions"
      :aria-label="$t('SMSSettings.SearchCallingCode')"
      :disabled="disabled"
      :fit-content="false"
      default-first-option
      filterable
      @change="selectCountry"
    >
      <template #label="{ open }">{{ open ? $t('Search') : rawValue.code }}</template>
      <template #option="{ option }">
        <span class="phone-input__country-option">
          <span :title="option.countryName">{{ option.flag }} {{ option.countryName }}</span>
          <span>{{ option.dialCode }}</span>
        </span>
      </template>
    </SettingsSelect>
    <el-select
      v-else
      v-model="rawValue.code"
      :disabled="disabled"
      :placeholder="$tc('Select')"
      class="phone-input__code"
      @change="onChange"
    >
      <el-option
        v-for="country in countries"
        :key="country.name"
        :label="country.phone_code"
        :value="country.phone_code"
      >
        <span class="country-name">{{ country.flag }} {{ country.name }}</span>
        <span style="float: right; font-size: 13px">{{ country.phone_code }}</span>
      </el-option>
    </el-select>
    <el-input
      v-model="rawValue.phone"
      :disabled="disabled"
      :placeholder="$tc('InputPhone')"
      class="phone-input__number jms-input-spacing"
      required
      @input="onInputChange"
    />
  </div>
</template>

<script>
import SettingsSelect from '@/components/Settings/SettingsSelect.vue'

export default {
  name: 'PhoneInput',
  components: { SettingsSelect },
  emits: ['input', 'change'],
  props: {
    structuredValue: Boolean,
    searchableCode: Boolean,
    disabled: {
      type: Boolean,
      default: false
    },
    value: {
      type: [Object, String],
      default: null
    }
  },
  data() {
    return {
      rawValue: {},
      selectedCountry: '',
      countries: [{ code: 'CN', name: 'China', phone_code: '+86' }]
    }
  },
  computed: {
    countryOptions() {
      const names = new Intl.DisplayNames(this.$i18n.locale.replaceAll('_', '-'), {
        type: 'region'
      })
      const englishNames = new Intl.DisplayNames('en', { type: 'region' })
      return this.countries.map(({ code, name, flag, phone_code: dialCode }) => {
        const countryName = code ? names.of(code) : name
        const searchTerms = new Set([countryName, name, code && englishNames.of(code), dialCode])
        return {
          value: code || name,
          label: [...searchTerms].filter(Boolean).join(' '),
          countryName,
          flag,
          dialCode
        }
      })
    },
    selectedCountryId() {
      // Countries can share a calling code. Keep the user's choice while editing.
      const matching = this.countryOptions.filter(
        (option) => option.dialCode === this.rawValue.code
      )
      return (
        matching.find((option) => option.value === this.selectedCountry)?.value ||
        matching[0]?.value ||
        this.rawValue.code
      )
    },
    fullPhone() {
      if (!this.rawValue.phone) {
        return ''
      }
      return `${this.rawValue.code}${this.rawValue.phone}`
    }
  },
  watch: {
    value(value) {
      if (this.structuredValue) this.rawValue = this.normalizeValue(value)
    }
  },
  created() {
    this.rawValue = this.normalizeValue(this.value)
  },
  mounted() {
    this.rawValue = this.normalizeValue(this.value)
    if (!this.structuredValue) this.$emit('input', this.fullPhone)
    this.$axios.get('/api/v1/common/countries/').then((res) => {
      this.countries = res
    })
  },
  methods: {
    selectCountry(id) {
      const country = this.countryOptions.find((option) => option.value === id)
      if (!country) return
      this.selectedCountry = id
      this.onChange(country.dialCode)
    },
    normalizeValue(value) {
      const defaults = { code: this.getDefaultCode(), phone: '' }
      value = value && typeof value === 'object' ? value : {}
      return {
        ...defaults,
        ...value,
        code: value.code || defaults.code,
        phone: value.phone || ''
      }
    },
    getDefaultCode() {
      const mapper = {
        zh: '+86',
        en: '+1',
        ja: '+81',
        ko: '+82',
        fr: '+33',
        de: '+49',
        es: '+34',
        it: '+39',
        ru: '+7',
        ar: '+966'
      }
      const locale = this.$i18n.locale.split('-')[0]
      return localStorage.getItem('prePhoneCode') || mapper[locale] || '+86'
    },
    onChange(countryCode) {
      this.rawValue.code = countryCode
      this.onInputChange()
      localStorage.setItem('prePhoneCode', countryCode)
    },
    onInputChange() {
      const value = this.structuredValue ? { ...this.rawValue } : this.fullPhone
      this.$emit('input', value)
      this.$emit('change', value)
    }
  }
}
</script>

<style lang="scss" scoped>
.compound-field.phone-input {
  // Each segment draws its own frame and shares the one-pixel seam with its neighbour.
  border-width: 0 !important;
  overflow: hidden;

  &.phone-input--searchable {
    min-width: 0;
    border-radius: var(--list-corner-radius, 4px);
  }

  > .phone-input__code.el-select,
  > .phone-input__number.el-input {
    --el-input-height: 28px;

    position: relative;
    box-sizing: border-box;
    height: 100%;
    border: 1px solid var(--el-border-color);
    overflow: hidden;

    &:focus-within {
      z-index: 1;
      border-color: var(--el-color-primary);
    }
  }

  > .phone-input__code.el-select {
    border-start-start-radius: inherit;
    border-end-start-radius: inherit;
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }

  > .phone-input__number.el-input {
    margin-inline-start: -1px;
    border-start-start-radius: 0;
    border-end-start-radius: 0;
    border-start-end-radius: inherit;
    border-end-end-radius: inherit;
  }

  > .phone-input__number :deep(.el-input__wrapper) {
    min-height: 28px;
    height: 28px;
  }
}

.phone-input__code {
  flex: 0 0 85px;
  width: 85px;

  :deep(.el-select__wrapper) {
    min-height: 28px;
    height: 28px;
    line-height: 28px;
    padding: 0 8px;
    background: var(--el-fill-color-light);
  }
}

.phone-input__number {
  --jms-input-padding-block: 0;
  --jms-input-padding-inline: 11px;

  flex: 1 1 auto;
  min-width: 0;

  :deep(.el-input__inner) {
    height: 28px;
    line-height: 28px;
    border: 0;
  }
}

.country-name {
  display: inline-block;
  width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding-right: 5px;
}

.phone-input__country-option {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: min(14rem, calc(100vw - 6rem));
  vertical-align: top;

  > :first-child {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  > :last-child {
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-regular);
  }
}
</style>
