<template>
  <SettingsListDialog
    v-bind="$attrs"
    ref="dialog"
    class="settings-lock-dialog"
    :empty="$attrs.empty ?? false"
    @update:visible="$emit('update:visible', $event)"
  >
    <template #body><slot /></template>
  </SettingsListDialog>
</template>

<script>
import SettingsListDialog from './SettingsListDialog.vue'

// Compatibility shell for callers that already provide their own list body.
export default {
  name: 'SettingsLockDialog',
  inheritAttrs: false,
  components: { SettingsListDialog },
  emits: ['update:visible'],
  methods: {
    getDialogElement() {
      return this.$refs.dialog?.getDialogElement() || null
    }
  }
}
</script>
