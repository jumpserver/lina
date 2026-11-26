<template>
  <el-radio-group
    class="auth-mfa-scope"
    :model-value="value"
    :disabled="disabled"
    @change="$emit('change', $event)"
  >
    <el-radio
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :disabled="option.disabled || undefined"
    >
      <span class="auth-mfa-scope__name">{{ option.label }}</span>
      <span v-if="descriptionKeys[option.value]" class="auth-mfa-scope__description">
        {{ $t(descriptionKeys[option.value]) }}
      </span>
    </el-radio>
  </el-radio-group>
</template>

<script>
const descriptionKeys = {
  0: 'SecurityAuthLayout.MFANotEnforcedHelp',
  1: 'SecurityAuthLayout.MFAAllUsersHelp',
  2: 'SecurityAuthLayout.MFAAdminsOnlyHelp'
}

export default {
  name: 'SecurityAuthMFAScopeSelect',
  inheritAttrs: false,
  props: {
    value: { type: [Number, String], default: undefined },
    options: { type: Array, default: () => [] },
    disabled: Boolean
  },
  emits: ['change'],
  data() {
    return { descriptionKeys }
  }
}
</script>

<style scoped>
.auth-mfa-scope__name,
.auth-mfa-scope__description {
  display: block;
  overflow-wrap: anywhere;
}
.auth-mfa-scope__description {
  margin-top: 3px;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
</style>
