<template>
  <span class="cell-status-icon" :class="[status.classes, { 'is-standalone': standalone }]">
    <span v-if="status.icon === 'status-loading'" class="status-loading" aria-hidden="true" />
    <svg-icon v-else-if="status.icon" :icon-class="status.icon" />
    <i v-else :class="['fa', icon]" />
  </span>
</template>

<script>
// Existing column definitions may put the icon in faChoices, getIcon or classChoices.
const icons = {
  'fa-check': 'action-activate',
  'fa-times': 'status-failure',
  'fa-check-circle': 'action-activate',
  'fa-circle-check': 'action-activate',
  'fa-times-circle': 'status-failure',
  'fa-circle-xmark': 'status-failure',
  'fa-exclamation-circle': 'status-error',
  'fa-exclamation-triangle': 'status-warning',
  'fa-clock': 'nav-clock',
  'fa-clock-o': 'nav-clock',
  'fa-spinner': 'status-loading',
  'fa-minus': 'action-minus',
  'fa-ban': 'action-disable',
  'fa-box-archive': 'nav-archive',
  'fa-bolt': 'nav-bolt',
  'fa-chain-broken': 'status-offline',
  'fa-question-circle': 'nav-help',
  'fa-circle-o': 'status-circle',
  'fa-tag': 'nav-tag'
}

export function splitStatusClasses(value) {
  if (typeof value !== 'string' || !value.includes('fa-')) return { classes: value }
  const tokens = value.split(/\s+/)
  const key = tokens.find((token) => Object.hasOwn(icons, token))
  if (!key) return { classes: value }
  const classes = tokens.filter((token) => !['fa', 'fa-solid', 'fa-spin', key].includes(token))
  return { icon: icons[key], classes }
}

export default {
  name: 'StatusIcon',
  props: {
    icon: { type: String, required: true },
    standalone: Boolean
  },
  computed: {
    status() {
      if (!this.icon.includes('fa-')) return { icon: this.icon }
      const status = splitStatusClasses(this.icon)
      return status.icon ? status : {}
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.cell-status-icon {
  // Shared symbols stay outlined in menus and action buttons.
  --cell-status-fill: currentColor;
  --cell-status-mark: #fff;
  --cell-status-stroke: 2.4;

  display: inline-flex;
  flex: none;
  vertical-align: -0.15em;
  font-size: 14px;

  &.is-muted {
    color: var(--el-text-color-secondary);
  }

  &.is-standalone {
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    font-size: 16px;
  }
}

.status-loading {
  @include treeToolbar.loading-ring;
  margin: 1px;
}
</style>
