<template>
  <span
    v-if="key && key !== '-'"
    class="status-label"
    :class="{ 'marker-only': markerOnly }"
    :data-tone="tone"
  >
    <slot v-if="!markerOnly">{{ status?.label || key }}</slot>
  </span>
  <span v-else>-</span>
</template>

<script>
const tones = {
  ready: 'ready',
  pending: 'ready',
  queued: 'ready',
  received: 'ready',
  canceled: 'canceled',
  cancelled: 'canceled',
  revoked: 'canceled',
  unknown: 'unknown',
  na: 'unsupported',
  success: 'success',
  successful: 'success',
  succeeded: 'success',
  ok: 'success',
  normal: 'success',
  enabled: 'success',
  online: 'success',
  accepted: 'success',
  failed: 'danger',
  timeout: 'danger',
  failure: 'danger',
  error: 'danger',
  err: 'danger',
  offline: 'danger',
  critical: 'danger',
  rejected: 'danger',
  running: 'running',
  processing: 'running',
  started: 'running',
  dispatching: 'running'
}

export default {
  name: 'StatusLabel',
  props: {
    status: [String, Object],
    markerOnly: Boolean
  },
  computed: {
    key() {
      return typeof this.status === 'string' ? this.status : this.status?.value
    },
    tone() {
      // Celery uses uppercase states and connectivity errors have protocol-specific keys.
      const key = String(this.key).toLowerCase()
      if (key.endsWith('_err')) return 'danger'
      return tones[key] || 'muted'
    }
  }
}
</script>

<style scoped lang="scss">
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

@mixin marker-color($light, $dark) {
  background-color: $light;

  html.dark & {
    background-color: $dark;
  }
}

.status-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  vertical-align: middle;
  white-space: nowrap;

  &::before {
    content: '';
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  &[data-tone='muted']::before {
    @include marker-color(#909399, #a1a1aa);
  }

  &[data-tone='success']::before {
    @include marker-color(#009966, #34d399);
  }

  &[data-tone='danger']::before {
    @include marker-color(#fb2c36, #ff6467);
  }

  &[data-tone='canceled']::before,
  &[data-tone='unknown']::before,
  &[data-tone='unsupported']::before {
    height: 2px;
    border-radius: 1px;
    background-color: var(--el-text-color-secondary);
  }

  &[data-tone='running']::before {
    @include treeToolbar.loading-ring;
  }

  &.marker-only[data-tone='running'] {
    color: var(--el-text-color-primary);
  }

  &:not(.marker-only)[data-tone='running']::before {
    // Preserve the 8px marker slot without clipping the spinner at the cell edge.
    margin-inline-end: -4px;
  }

  &[data-tone='ready']::before {
    @include marker-color(#2b7fff, #60a5fa);
    width: 4px;
    height: 12px;
    margin-inline: 2px;
    border-radius: 2px;
  }
}
</style>
