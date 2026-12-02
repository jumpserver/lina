<template>
  <el-tooltip
    :content="$t('SettingsForm.FieldUnsaved')"
    :disabled="!dirty"
    :show-after="300"
    :trigger="['hover', 'focus']"
    placement="top"
  >
    <span
      class="settings-field-dirty"
      :class="{ 'is-dirty': dirty }"
      :tabindex="dirty ? 0 : -1"
      :aria-hidden="dirty ? undefined : true"
      :aria-label="$t('SettingsForm.FieldUnsaved')"
      role="img"
      @mousedown.stop
      @click.stop.prevent
    />
  </el-tooltip>
</template>

<script>
export default {
  name: 'SettingsFieldDirtyIndicator',
  props: { dirty: Boolean }
}
</script>

<style scoped>
.settings-field-dirty {
  position: relative;
  display: inline-flex;
  flex: 0 0 14px;
  align-self: center;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 20px;
  margin-inline-start: 2px;
  border-radius: var(--list-corner-radius, 4px);
  color: var(--el-color-primary);
  cursor: default;
  /* Reserve the small slot so editing never shifts the label/control layout. */
  visibility: hidden;
}

.settings-field-dirty.is-dirty {
  visibility: visible;
}

.settings-field-dirty::before {
  content: '';
  /* Label styles may override the host's display. Keep the dot independent. */
  position: absolute;
  display: block;
  top: 50%;
  left: 50%;
  width: 6px;
  height: 6px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: currentColor;
}
</style>
