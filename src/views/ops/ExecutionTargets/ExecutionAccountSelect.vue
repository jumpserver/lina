<template>
  <div class="execution-account">
    <el-select
      :model-value="modelValue"
      :disabled="disabled"
      :loading="loading"
      :class="{ 'has-error': !modelValue || unavailable }"
      :aria-label="$t('OpsInventory.ExecutionAccount')"
      :aria-invalid="!modelValue || unavailable"
      aria-required="true"
      :placeholder="$t('SelectAccount')"
      :no-data-text="$t(failed ? 'LoadFailed' : 'NoAccountFound')"
      filterable
      :validate-event="false"
      @visible-change="onVisibilityChange"
      @update:model-value="$emit('update:modelValue', $event)"
    >
      <el-option v-for="name in accounts" :key="name" :label="name" :value="name" />
    </el-select>
    <div v-if="unavailable" class="execution-account__warning">
      {{ $t('OpsInventory.AccountUnavailable') }}
    </div>
  </div>
</template>

<script>
import { INVENTORIES_URL } from '@/utils/jms/targets'

export default {
  name: 'ExecutionAccountSelect',
  props: {
    assetId: { type: String, required: true },
    modelValue: { type: String, default: '' },
    disabled: Boolean,
    unavailable: Boolean
  },
  emits: ['update:modelValue'],
  data() {
    return { accounts: [], request: null, failed: false }
  },
  computed: {
    loading() {
      return !!this.request
    }
  },
  watch: {
    assetId() {
      this.reset()
    }
  },
  beforeUnmount() {
    this.reset()
  },
  methods: {
    reset() {
      this.request?.abort()
      this.request = null
      this.accounts = []
      this.failed = false
    },
    async onVisibilityChange(open) {
      this.reset()
      if (!open || !this.assetId || this.disabled) return
      const controller = new AbortController()
      this.request = controller
      try {
        const { accounts } = await this.$axios.post(
          INVENTORIES_URL + 'account-options/',
          { asset: this.assetId },
          { signal: controller.signal, disableFlashErrorMsg: true }
        )
        if (!controller.signal.aborted) this.accounts = accounts
      } catch {
        if (!controller.signal.aborted) this.failed = true
      } finally {
        if (this.request === controller) this.request = null
      }
    }
  }
}
</script>

<style scoped>
.has-error :deep(.el-select__wrapper) {
  box-shadow: 0 0 0 1px var(--el-color-danger) inset;
}
.execution-account__warning {
  color: var(--el-color-warning);
  font-size: 12px;
  line-height: 18px;
}
</style>
