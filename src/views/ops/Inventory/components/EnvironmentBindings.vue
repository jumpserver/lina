<template>
  <div class="environment-bindings" v-loading="loading">
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <template v-else-if="!loading">
      <div v-if="groups.length">
        {{ $t('OpsVariableSet.Variables') }}
        <el-tag v-for="group in groups" :key="group.id" type="info">{{ group.name }}</el-tag>
      </div>
      <div v-if="credentials.length || missing.length">
        <div class="help">{{ $t('OpsInventory.CredentialsHelp') }}</div>
        <el-checkbox-group
          :disabled="disabled"
          :model-value="selected"
          @update:model-value="update"
        >
          <el-checkbox v-for="item in credentials" :key="item.id" :value="item.id">
            {{ item.name }} · {{ $t(`OpsCredential.Kinds.${item.kind}`) }}
          </el-checkbox>
          <el-checkbox v-for="id in missing" :key="id" :value="id">
            <span class="missing">{{ $t('OpsInventory.UnavailableCredential') }} · {{ id }}</span>
          </el-checkbox>
        </el-checkbox-group>
      </div>
      <span v-else-if="!groups.length" class="help">{{ $t('OpsCredential.NoBindings') }}</span>
    </template>
  </div>
</template>
<script>
import { bindingIds } from '@/utils/jms/credentials'

export default {
  name: 'EnvironmentBindings',
  props: {
    modelValue: { type: Array, default: () => [] },
    groups: { type: Array, default: () => [] },
    credentials: { type: Array, default: () => [] },
    loading: Boolean,
    error: { type: String, default: '' },
    disabled: Boolean
  },
  emits: ['update:modelValue', 'change', 'input'],
  computed: {
    selected() {
      return bindingIds(this.modelValue)
    },
    missing() {
      return this.selected.filter((id) => !this.credentials.some((item) => item.id === id))
    }
  },
  methods: {
    update(ids) {
      this.$emit('update:modelValue', ids)
      this.$emit('change', ids)
    }
  }
}
</script>
<style scoped lang="scss">
.environment-bindings {
  min-height: 26px;
  width: 100%;
  .el-tag {
    margin-left: 6px;
  }
  .help {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.6;
  }
  .missing {
    color: var(--el-color-danger);
  }
}
</style>
