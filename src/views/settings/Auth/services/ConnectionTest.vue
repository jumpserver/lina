<template>
  <el-button
    class="settings-reset-action"
    size="small"
    :loading="testing"
    :disabled="disabled"
    @click="test"
  >
    {{ $t('TestConnection') }}
  </el-button>
</template>

<script>
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { encryptPassword } from '@/utils/secure'

export default {
  name: 'AuthConnectionTest',
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: {
    category: { type: String, required: true },
    fields: { type: Array, required: true },
    secrets: { type: Array, required: true }
  },
  data() {
    return { testing: false }
  },
  computed: {
    disabled() {
      return this.testing || !this.editor.canSubmit() || this.editor.isSubmitting()
    }
  },
  methods: {
    async test() {
      if (this.disabled) return
      this.testing = true
      try {
        await this.editor.validateFields(this.fields)
        const values = this.editor.getValues()
        const payload = {}
        for (const key of this.fields) {
          if (!this.secrets.includes(key)) payload[key] = values[key]
          else if (values[key]) payload[key] = encryptPassword(values[key])
        }
        const result = await this.$axios.post(
          '/api/v1/settings/' + this.category + '/testing/',
          payload
        )
        this.$message.success(result.msg)
      } catch (error) {
        // Form validation and HTTP errors already have their own feedback.
        if (error instanceof Error && !error.response) this.$message.error(error.message)
      } finally {
        this.testing = false
      }
    }
  }
}
</script>
