<template>
  <div v-loading="loading" class="mfa-method-select">
    <el-checkbox-group
      class="mfa-method-select__options settings-checkbox-grid"
      :model-value="selected"
      :disabled="disabled || !ready"
      :min="1"
      @change="changeSelection"
    >
      <el-tooltip
        v-for="item in orderedSelectionOptions"
        :key="item.value"
        :content="$t('SecurityAuthLayout.LastMFAMethodHint')"
        :disabled="!cannotDeselect(item)"
        :trigger="['hover', 'focus']"
        :show-after="200"
        :popper-style="{ maxWidth: 'min(280px, calc(100vw - 32px))', overflowWrap: 'anywhere' }"
        placement="top"
      >
        <span
          class="auth-method-option"
          :tabindex="cannotDeselect(item) ? 0 : undefined"
          :aria-label="cannotDeselect(item) ? item.label : undefined"
        >
          <el-checkbox
            :value="item.value"
            :disabled="item.disabled || undefined"
            :title="
              cannotDeselect(item) ? undefined : [item.label, item.hint].filter(Boolean).join(' — ')
            "
          >
            <span class="auth-method-name">{{ item.label }}</span>
            <span v-if="item.hint" class="auth-method-status">{{ item.hint }}</span>
          </el-checkbox>
        </span>
      </el-tooltip>
    </el-checkbox-group>
  </div>
  <div class="help-block auth-method-help">
    <p>{{ policyDescription }}</p>
  </div>
  <div
    v-if="(ready && !effective.length) || (!loading && !ready)"
    class="help-block auth-method-help"
  >
    <p v-if="ready && !effective.length" class="mfa-warning">{{ $t('MFANoEffectiveMethod') }}</p>
    <p v-if="!loading && !ready" class="mfa-warning">{{ $t('MFACapabilitiesUnavailable') }}</p>
  </div>
</template>

<script>
import MFAMethodSelect from '@/components/Form/FormFields/MFAMethodSelect.vue'

export default {
  name: 'SecurityAuthMFAMethodSelect',
  extends: MFAMethodSelect,
  setup: MFAMethodSelect.setup,
  methods: {
    cannotDeselect(item) {
      return (
        this.ready &&
        !this.disabled &&
        !item.disabled &&
        this.selected.length === 1 &&
        this.selected.includes(item.value)
      )
    },
    changeSelection(value) {
      if (!Array.isArray(value) || value.length === 0) return
      MFAMethodSelect.methods.changeSelection.call(this, value)
    }
  },
  computed: {
    policyDescription() {
      return [
        this.$t('MFASystemPolicyHelp'),
        this.hasUnavailableSelection ? this.$t('MFAStoredInactiveHelp') : ''
      ]
        .filter(Boolean)
        .join(' ')
    },
    orderedSelectionOptions() {
      const options = [...this.selectionOptions]
      const passkeyIndex = options.findIndex((item) => item.value === 'passkey')
      if (passkeyIndex !== -1 && options.some((item) => item.value === 'face')) {
        const [passkey] = options.splice(passkeyIndex, 1)
        options.splice(
          options.findIndex((item) => item.value === 'face'),
          0,
          passkey
        )
      }
      return options
    },
    currentMethods() {
      // Element Plus exposes form methods, not model; use the renderer's value API.
      const emailEnabled = this.formRenderer?.getFormValue?.()?.SECURITY_MFA_BY_EMAIL
      return this.methods.map((item) =>
        this.system && item.value === 'email' && typeof emailEnabled === 'boolean'
          ? { ...item, enabled: emailEnabled }
          : item
      )
    }
  }
}
</script>

<style scoped>
.mfa-method-select {
  width: 100%;
  min-height: 32px;
}
@container settings-card (width > 560px) {
  .mfa-method-select__options {
    --settings-checkbox-columns: 3;
  }
}
.auth-method-option {
  display: flex;
  min-width: 0;
}
.auth-method-name {
  overflow-wrap: anywhere;
}
.auth-method-status {
  display: inline-block;
  color: var(--color-text-secondary);
  font-size: 11px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.auth-method-help {
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.auth-method-help p {
  margin: 0;
}
.auth-method-help p + p {
  margin-top: 6px;
}
.mfa-warning {
  color: var(--el-color-warning);
}
</style>
