<template>
  <div class="ssh-key-rules">
    <el-select
      :model-value="algorithm"
      :aria-label="$t('SettingsPrivateKey.Algorithm')"
      :disabled="disabled"
      @change="changeAlgorithm"
    >
      <el-option v-for="(name, id) in algorithms" :key="id" :label="name" :value="id" />
    </el-select>
    <el-select
      v-if="sizes.length"
      :model-value="bits"
      :aria-label="$t('Length')"
      :disabled="disabled"
      @change="changeBits"
    >
      <el-option
        v-for="size in sizes"
        :key="size"
        :label="algorithm === 'ecdsa' ? 'P-' + size : $t('SettingsPrivateKey.Bits', { size })"
        :value="size"
      />
    </el-select>
    <el-alert v-if="changed" type="warning" show-icon :closable="false">
      {{ $t('SshKeyRules.ChangeWarning') }}
    </el-alert>
  </div>
</template>

<script>
const keySizes = { rsa: [2048, 3072, 4096], ecdsa: [256, 384, 521], ed25519: [] }

export default {
  name: 'SshKeyRules',
  inheritAttrs: false,
  props: {
    modelValue: { type: Object, default: () => ({}) },
    originalRules: { type: Object, default: null },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  data() {
    return { algorithms: { rsa: 'RSA', ecdsa: 'ECDSA', ed25519: 'Ed25519' } }
  },
  computed: {
    algorithm() {
      return this.modelValue?.algorithm || 'rsa'
    },
    sizes() {
      return keySizes[this.algorithm] || []
    },
    bits() {
      return this.modelValue?.bits ?? this.sizes[0]
    },
    changed() {
      return Boolean(
        this.originalRules?.algorithm &&
        (this.originalRules.algorithm !== this.algorithm || this.originalRules.bits !== this.bits)
      )
    }
  },
  methods: {
    changeAlgorithm(algorithm) {
      const [bits] = keySizes[algorithm]
      this.$emit('update:modelValue', bits ? { algorithm, bits } : { algorithm })
    },
    changeBits(bits) {
      this.$emit('update:modelValue', { algorithm: this.algorithm, bits })
    }
  }
}
</script>

<style scoped>
.ssh-key-rules {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}

.ssh-key-rules .el-select {
  flex: 1 1 130px;
}

.ssh-key-rules .el-alert {
  flex-basis: 100%;
}
</style>
