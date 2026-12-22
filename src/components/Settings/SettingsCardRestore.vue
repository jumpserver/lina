<template>
  <button
    v-if="editor.differsFromDefaults(names, defaults)"
    type="button"
    class="restore-default"
    :aria-label="$t('PersonalSecurity.RestoreCard', { name: $t(title) })"
    @mousedown.prevent
    @click="$emit('restore')"
  >
    {{ $t('RestoreDefault') }}
  </button>
</template>

<script setup>
import { inject } from 'vue'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'

defineProps({
  title: { type: String, required: true },
  names: { type: Array, required: true },
  defaults: { type: Object, required: true }
})
defineEmits(['restore'])
const editor = inject(SETTINGS_EDITOR_CONTEXT)
</script>

<style scoped>
.restore-default {
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 24px;
  cursor: pointer;
}
.restore-default:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
