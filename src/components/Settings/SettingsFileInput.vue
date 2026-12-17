<template>
  <div class="settings-file-input">
    <SettingsInput
      :value="value"
      :disabled="disabled"
      :aria-label="label"
      :placeholder="placeholder"
      type="textarea"
      :autosize="{ minRows: 3, maxRows: 6 }"
      @input="$emit('input', $event)"
    />
    <div class="settings-file-input__actions">
      <input
        ref="file"
        type="file"
        :accept="accept"
        hidden
        :disabled="disabled"
        @change="readFile"
      />
      <el-button :disabled="disabled" :loading="reading" @click="$refs.file.click()">
        {{ $t('SelectFile') }}
      </el-button>
      <span v-if="error" role="alert" class="settings-file-input__error">{{ error }}</span>
    </div>
  </div>
</template>

<script>
import SettingsInput from './SettingsInput.vue'

export default {
  name: 'SettingsFileInput',
  inheritAttrs: false,
  components: { SettingsInput },
  props: {
    value: { type: String, default: '' },
    disabled: Boolean,
    label: { type: String, default: '' },
    placeholder: { type: String, default: '' },
    accept: { type: String, default: '' },
    maxBytes: { type: Number, default: 1024 * 1024 }
  },
  emits: ['input'],
  data() {
    return { reading: false, error: '', readVersion: 0 }
  },
  deactivated() {
    this.readVersion++
    this.reading = false
  },
  beforeUnmount() {
    this.readVersion++
  },
  methods: {
    async readFile(event) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file || this.disabled || this.reading) return
      this.error = ''
      if (file.size > this.maxBytes) {
        this.error = this.$t('SettingsForm.FileSizeLimit', {
          size: Math.ceil(this.maxBytes / 1024)
        })
        return
      }
      const version = ++this.readVersion
      const original = this.value
      this.reading = true
      try {
        const value = await file.text()
        if (version === this.readVersion && !this.disabled && this.value === original) {
          this.$emit('input', value)
        }
      } catch {
        if (version === this.readVersion) this.error = this.$t('SettingsForm.FileReadFailed')
      } finally {
        if (version === this.readVersion) this.reading = false
      }
    }
  }
}
</script>

<style scoped>
.settings-file-input {
  min-width: 0;
}
.settings-file-input__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.settings-file-input__actions .el-button {
  border-radius: var(--list-corner-radius, 4px);
}
.settings-file-input__error {
  color: var(--el-color-danger);
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
