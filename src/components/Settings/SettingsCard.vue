<template>
  <section v-show="!hidden" class="settings-card" :class="{ 'settings-card--compact': compact }">
    <header v-if="$slots.header || title || description" class="settings-card__header">
      <slot name="header">
        <div class="settings-card__heading">
          <h3 v-if="title">{{ title }}</h3>
          <p v-if="description" class="settings-card__description">{{ description }}</p>
        </div>
      </slot>
    </header>
    <div v-show="!collapsed" class="settings-card__body">
      <slot />
    </div>
  </section>
</template>

<script>
export default {
  name: 'SettingsCard',
  props: {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    compact: Boolean,
    hidden: Boolean,
    collapsed: Boolean
  }
}
</script>

<style lang="scss" scoped>
.settings-card {
  --settings-field-gap: 26px;
  container: settings-card / inline-size;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  background: var(--el-bg-color, #fff);
}

.settings-card__header {
  padding: 22px 26px 0;
  background: transparent;
}

.settings-card__heading {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-light);

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
}

.settings-card__description {
  margin: 5px 0 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-card__body {
  display: flex;
  flex-direction: column;
  gap: var(--settings-field-gap);
  padding: 22px 26px 25px;
  border: 0;
}

.settings-card--compact {
  --settings-field-gap: 20px;
}

@container settings-card (max-width: 560px) {
  .settings-card__header {
    padding: 20px 20px 0;
  }

  .settings-card__body {
    padding: 20px;
  }
}

@container settings-card (max-width: 350px) {
  .settings-card__header {
    padding: 16px 16px 0;
  }

  .settings-card__body {
    padding: 20px 16px;
  }
}
</style>
