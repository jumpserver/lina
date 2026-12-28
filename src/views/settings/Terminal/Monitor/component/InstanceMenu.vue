<template>
  <el-dropdown
    ref="instances"
    trigger="hover"
    placement="bottom"
    popper-class="monitor-instances-popper"
    :tabindex="segment ? -1 : 0"
    :persistent="false"
    :show-timeout="100"
    :hide-timeout="150"
    max-height="min(260px, 50vh)"
    @command="showInstance"
  >
    <button
      type="button"
      :class="segment ? 'monitor-card__segment-trigger' : 'monitor-card__count'"
      :aria-label="componentName + ' · ' + status.label + ' · ' + status.count"
      @pointerenter="markPointerInteraction"
      @click="$refs.instances.handleOpen()"
    >
      {{ segment ? '' : status.count }}
    </button>
    <template #dropdown>
      <el-dropdown-menu class="monitor-instances">
        <li class="monitor-instances__heading" role="presentation">
          <span>{{ status.label }}</span>
          <span>{{ status.count }}</span>
        </li>
        <el-dropdown-item
          v-for="(name, index) in status.names"
          :key="index"
          :command="name"
          :disabled="!$hasPerm('terminal.view_terminal')"
          class="monitor-instances__item"
        >
          <span class="monitor-instances__name">{{ name }}</span>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script>
import { markPointerInteraction } from '@/components/Settings/inputModality'

export default {
  name: 'InstanceMenu',
  props: {
    componentName: { type: String, required: true },
    status: { type: Object, required: true },
    segment: Boolean
  },
  methods: {
    markPointerInteraction,
    showInstance(name) {
      this.$router.replace({ name: 'TerminalSetting', query: { tab: 'TerminalList', name } })
    }
  }
}
</script>

<style scoped>
.monitor-card__segment-trigger {
  position: absolute;
  inset: -8px 0;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  cursor: pointer;
}

.monitor-card__count {
  min-width: 3ch;
  padding: 0 6px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  font-family: inherit;
  text-decoration: none;
  cursor: pointer;
}

.monitor-card__count:hover {
  background: var(--el-fill-color-light);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
}

.monitor-card__count:focus-visible {
  outline: 2px solid var(--color-link, #1c84c5);
}
</style>

<style lang="scss">
.monitor-instances-popper.el-dropdown__popper.el-popper {
  --monitor-menu-radius: var(--dropdown-panel-radius);
  border-radius: var(--monitor-menu-radius);

  // Clip the scrolling content to the menu without clipping the popper arrow.
  .el-scrollbar {
    overflow: hidden;
    border-radius: calc(var(--monitor-menu-radius) - 1px);
  }

  .monitor-instances {
    box-sizing: border-box;
    min-width: min(160px, 85vw);
    max-width: min(300px, 85vw);
    padding-block: 5px;
    border-radius: calc(var(--monitor-menu-radius) - 1px);
  }

  .monitor-instances__heading {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 6px 9px;
    background: var(--el-bg-color-overlay);
    color: var(--color-text-primary);
    font-size: 13px;
    font-weight: 600;
    line-height: 1.5;

    &:not(:last-child) {
      margin-bottom: 4px;
      border-bottom: 1px solid var(--el-border-color-light);
    }
  }

  .monitor-instances__item.el-dropdown-menu__item {
    padding: 6px 9px;
    border-radius: var(--list-corner-radius, 4px);
    line-height: 1.5;
  }

  .monitor-instances__name {
    min-width: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
