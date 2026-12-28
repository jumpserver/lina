<template>
  <el-select
    v-if="project"
    :model-value="modelValue"
    :placeholder="$t('AutoDetect')"
    :loading="loading"
    :disabled="disabled"
    :allow-create="git"
    clearable
    filterable
    @update:model-value="$emit('update:modelValue', $event || '')"
  >
    <el-option v-for="{ name } in entries" :key="name" :label="name" :value="name" />
  </el-select>
  <el-input
    v-else
    :disabled="disabled"
    :model-value="modelValue"
    :placeholder="git ? $t('AutoDetect') : kind === 'script' ? 'main.sh' : 'main.yml'"
    clearable
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>

<script>
import { playbookLayoutUrl } from '@/utils/jms/playbookEntry'

export default {
  props: {
    project: { type: String, default: '' },
    modelValue: { type: String, default: '' },
    kind: { type: String, default: 'playbook' },
    git: Boolean,
    disabled: Boolean,
    placeholder: String
  },
  emits: ['update:modelValue'],
  data() {
    return { entries: [], loading: false }
  },
  async mounted() {
    if (!this.project) return
    this.loading = true
    try {
      const layout = await this.$axios.get(playbookLayoutUrl(this.project))
      this.entries = layout.entries
    } finally {
      this.loading = false
    }
  }
}
</script>
