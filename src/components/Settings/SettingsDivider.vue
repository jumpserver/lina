<template>
  <div
    class="settings-divider"
    :class="{ 'settings-divider--titled': title, 'settings-divider--divided': divided }"
    :role="title ? undefined : 'separator'"
  >
    <h4 v-if="title">{{ title }}</h4>
    <p v-if="description">{{ description }}</p>
  </div>
</template>

<script>
export default {
  name: 'SettingsDivider',
  props: {
    divided: { type: Boolean, default: true },
    title: { type: String, default: '' },
    description: { type: String, default: '' }
  }
}
</script>

<style scoped>
.settings-divider {
  flex: 0 0 auto;
}

.settings-divider--divided::before {
  display: block;
  margin-inline-end: calc(0px - var(--settings-panel-divider-outset, 0px));
  border-block-start: 1px dashed var(--el-border-color-light);
  content: '';
}

.settings-divider--titled {
  margin-bottom: calc(14px - var(--settings-field-gap, 26px));
}

.settings-divider--titled::before {
  margin-block-end: 16px;
}

.settings-divider h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.settings-divider p {
  margin: 5px 0 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
</style>
