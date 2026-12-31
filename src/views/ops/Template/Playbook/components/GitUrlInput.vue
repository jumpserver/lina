<template>
  <div class="git-url-input">
    <div class="git-url-input__row">
      <el-input
        :disabled="disabled"
        :model-value="iValue"
        :placeholder="$t('OpsGitProject.UrlPlaceholder')"
        clearable
        @update:model-value="onInput"
      />
      <el-button :disabled="disabled || !iValue" :loading="testing" @click="test">
        {{ $t('OpsGitProject.TestConnection') }}
      </el-button>
    </div>
    <div v-if="error" class="git-url-input__error">{{ error }}</div>
    <div v-else-if="result" class="git-url-input__ok">
      <el-icon><CircleCheck /></el-icon>
      <span>{{ result }}</span>
    </div>
  </div>
</template>

<script>
import { GIT_REFS_URL, gitRefsPayload } from '@/utils/jms/gitProjects'

// The repository URL of a Git project, with "test connection" listing its branches and
// tags (emitted as `refs`) through `projects/git-refs/`.
export default {
  name: 'GitUrlInput',
  props: {
    modelValue: { type: String, default: undefined },
    value: { type: String, default: undefined },
    // The credential the test authenticates with: an id or `{ id }`.
    credential: { type: [String, Object], default: null },
    disabled: { type: Boolean, default: false },
    // Taken so the form's label placeholder does not replace this one's.
    placeholder: { type: String, default: '' }
  },
  emits: ['update:modelValue', 'update:model-value', 'input', 'change', 'refs'],
  data() {
    return { testing: false, error: '', result: '' }
  },
  computed: {
    iValue() {
      return (this.modelValue !== undefined ? this.modelValue : this.value) || ''
    }
  },
  watch: {
    credential() {
      this.result = ''
      this.error = ''
    }
  },
  methods: {
    onInput(value) {
      this.result = ''
      this.error = ''
      this.$emit('update:modelValue', value)
      this.$emit('update:model-value', value)
      this.$emit('input', value)
      this.$emit('change', value)
    },
    async test() {
      this.testing = true
      this.error = ''
      this.result = ''
      try {
        const data = await this.$axios.post(
          GIT_REFS_URL,
          gitRefsPayload(this.iValue, this.credential),
          { disableFlashErrorMsg: true }
        )
        const refs = {
          branches: data?.branches || [],
          tags: data?.tags || [],
          truncated: Boolean(data?.truncated)
        }
        this.result = this.$t('OpsGitProject.TestConnectionOk', {
          branches: refs.branches.length,
          tags: refs.tags.length
        })
        if (refs.truncated) this.result += ` ${this.$t('OpsGitProject.RefsTruncated')}`
        this.$emit('refs', refs)
      } catch (error) {
        const data = error?.response?.data || {}
        const message = data.git_url || data.git_credential || data.detail || error?.message
        this.error = [].concat(message || this.$t('OpsGitProject.TestConnectionFailed')).join(' ')
        this.$emit('refs', null)
      } finally {
        this.testing = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.git-url-input {
  width: 100%;
}

.git-url-input__row {
  display: flex;
  gap: 8px;

  .el-input {
    flex: 1;
    min-width: 0;
  }
}

.git-url-input__error,
.git-url-input__ok {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
}

.git-url-input__error {
  color: var(--el-color-danger);
  word-break: break-word;
}

.git-url-input__ok {
  display: flex;
  gap: 4px;
  align-items: center;
  color: var(--el-color-success);
}
</style>
