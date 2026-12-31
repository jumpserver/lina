<template>
  <el-input
    v-if="isCommit"
    :disabled="disabled"
    :model-value="iValue"
    :placeholder="$t('OpsGitProject.CommitPlaceholder')"
    class="git-ref-input"
    clearable
    @update:model-value="onInput"
  />
  <el-select
    v-else
    :disabled="disabled"
    :model-value="iValue"
    :no-data-text="$t('OpsGitProject.RefsNotLoaded')"
    :placeholder="iPlaceholder"
    allow-create
    class="git-ref-input"
    clearable
    default-first-option
    filterable
    @update:model-value="onInput"
  >
    <el-option v-for="name in options" :key="name" :label="name" :value="name" />
  </el-select>
</template>

<script>
import { REF_TYPES, choiceValue, refOptions } from '@/utils/jms/gitProjects'

// The branch, tag or commit a Git project syncs. Branches and tags come from "test
// connection" when it ran; any name can still be typed.
export default {
  name: 'GitRefInput',
  props: {
    modelValue: { type: String, default: undefined },
    value: { type: String, default: undefined },
    refType: { type: [String, Object], default: REF_TYPES.branch },
    // `{ branches, tags }` from the test, or null before it.
    refs: { type: Object, default: null },
    disabled: { type: Boolean, default: false },
    // Taken so the form's label placeholder does not replace this one's.
    placeholder: { type: String, default: '' }
  },
  emits: ['update:modelValue', 'update:model-value', 'input', 'change'],
  computed: {
    iValue() {
      return (this.modelValue !== undefined ? this.modelValue : this.value) || ''
    },
    isCommit() {
      return choiceValue(this.refType) === REF_TYPES.commit
    },
    options() {
      return refOptions(this.refs, this.refType)
    },
    iPlaceholder() {
      if (!this.refs) return this.$t('OpsGitProject.RefPlaceholder')
      return choiceValue(this.refType) === REF_TYPES.tag
        ? this.$t('OpsGitProject.ChooseTag')
        : this.$t('OpsGitProject.ChooseBranch')
    }
  },
  methods: {
    onInput(value) {
      const text = value || ''
      this.$emit('update:modelValue', text)
      this.$emit('update:model-value', text)
      this.$emit('input', text)
      this.$emit('change', text)
    }
  }
}
</script>

<style lang="scss" scoped>
.git-ref-input {
  width: 100%;
}
</style>
