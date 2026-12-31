<template>
  <SettingsCard class="monitor-card" :aria-label="metric.name">
    <template #header>
      <div class="monitor-card__header">
        <div class="monitor-card__title">
          <h5 class="monitor-card__name">{{ metric.name }}</h5>
          <span class="monitor-card__total">{{
            $t('TerminalMonitor.Instances', metric.total)
          }}</span>
        </div>
        <span class="monitor-card__sessions">
          {{ $t('OnlineSessions') }} <strong>{{ metric.sessions }}</strong>
        </span>
      </div>
    </template>
    <div class="monitor-card__bar">
      <InstanceMenu
        v-for="status in segments"
        :key="status.key"
        segment
        :status="status"
        :component-name="metric.name"
        class="monitor-card__segment"
        :data-load="status.key"
        :style="{ flexGrow: status.count, backgroundColor: status.color }"
      />
    </div>
    <div class="monitor-card__statuses">
      <div v-for="status in metric.statuses" :key="status.key" class="monitor-card__status">
        <span class="monitor-card__label">{{ status.label }}</span>
        <InstanceMenu
          v-if="status.names.length && $hasPerm('terminal.view_terminal')"
          :status="status"
          :component-name="metric.name"
        />
        <span v-else class="monitor-card__count" :class="{ 'is-zero': !status.count }">
          {{ status.count }}
        </span>
      </div>
    </div>
  </SettingsCard>
</template>

<script>
import { SettingsCard } from '@/components/Settings'
import InstanceMenu from './InstanceMenu.vue'

export default {
  name: 'MonitorCard',
  components: { SettingsCard, InstanceMenu },
  props: {
    metric: { type: Object, required: true }
  },
  computed: {
    segments() {
      return this.metric.statuses.filter((status) => status.count > 0)
    }
  }
}
</script>

<style lang="scss" scoped>
.monitor-card {
  --settings-field-gap: 22px;
  // Safari needs the content height when sizing cards inside the catalog subgrid.
  flex: 1 1 auto;
  color: var(--color-text-secondary);
  font-size: 12px;
}

@container settings-card (min-width: 350px) {
  .monitor-card :deep(.settings-card__header) {
    padding: 24px 24px 0;
  }

  .monitor-card :deep(.settings-card__body) {
    padding: 24px;
  }
}

.monitor-card__header,
.monitor-card__title,
.monitor-card__sessions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.monitor-card__header,
.monitor-card__title {
  flex-wrap: wrap;
  min-width: 0;
}

.monitor-card__header {
  justify-content: space-between;
}

.monitor-card__name {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.monitor-card__total {
  padding: 2px 7px;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  line-height: 1.5;
}

.monitor-card__sessions strong {
  color: var(--color-text-primary);
  font-size: 18px;
  font-weight: 600;
}

.monitor-card__bar {
  display: flex;
  gap: 2px;
  height: 4px;
  border-radius: 3px;

  &:empty {
    background: var(--el-fill-color);
  }
}

.monitor-card__segment {
  position: relative;
  flex-basis: 0;
  min-width: 3px;

  &:first-child {
    border-start-start-radius: 3px;
    border-end-start-radius: 3px;
  }

  &:last-child {
    border-start-end-radius: 3px;
    border-end-end-radius: 3px;
  }
}

.monitor-card__statuses {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px 4px;
}

.monitor-card__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.monitor-card__label {
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.monitor-card__status :deep(.monitor-card__count) {
  color: #343941;
  font-size: 17px;
  font-weight: 600;
  line-height: 26px;
}

.monitor-card__status .monitor-card__count.is-zero {
  color: #959ba4;
  font-weight: 400;
}

@container settings-card (max-width: 315px) {
  .monitor-card__statuses {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
