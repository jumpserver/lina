<template>
  <SettingsCard class="monitor-toolbar" :aria-busy="loading">
    <div class="monitor-toolbar__summary">
      <div class="monitor-toolbar__total">
        <svg class="monitor-toolbar__donut" viewBox="0 0 48 48" aria-hidden="true">
          <g fill="none" stroke-width="6" transform="rotate(-90 24 24)">
            <circle cx="24" cy="24" r="20" stroke="var(--el-fill-color)" />
            <circle
              v-for="item in segments"
              :key="item.key"
              cx="24"
              cy="24"
              r="20"
              pathLength="100"
              :stroke="item.color"
              :stroke-dasharray="item.share + ' 100'"
              :stroke-dashoffset="-item.start"
            />
          </g>
        </svg>
        <div class="monitor-toolbar__metric">
          <span>{{ $t('TerminalMonitor.Total') }}</span>
          <strong>{{ total }}</strong>
        </div>
      </div>
      <div class="monitor-toolbar__statuses">
        <div v-for="item in items" :key="item.key" class="monitor-toolbar__item">
          <span>{{ item.label }}</span>
          <div class="monitor-toolbar__value">
            <strong :style="{ color: item.color }">{{ item.count }}</strong>
            <span class="monitor-toolbar__percent">{{ item.percent }}</span>
          </div>
        </div>
      </div>
      <div class="monitor-toolbar__updated">
        <span>{{ $t('TerminalMonitor.UpdatedAt') }}</span>
        <div class="monitor-toolbar__actions">
          <time
            :datetime="timestamp.toISOString()"
            :title="timestamp.format('YYYY-MM-DD HH:mm:ss')"
          >
            {{ timestamp.format('YYYY-MM-DD HH:mm:ss') }}
          </time>
          <el-tooltip
            :content="$t('Refresh')"
            placement="top"
            :show-after="250"
            :disabled="$hideButtonTooltips || loading"
          >
            <button
              type="button"
              class="monitor-toolbar__refresh"
              :disabled="loading"
              :aria-busy="loading"
              :aria-label="$t('Refresh')"
              @click="$emit('refresh')"
            >
              <Icon class="monitor-toolbar__refresh-icon" icon="refresh" aria-hidden="true" />
            </button>
          </el-tooltip>
        </div>
      </div>
    </div>
  </SettingsCard>
</template>

<script>
import { SettingsCard } from '@/components/Settings'
import Icon from '@/components/Widgets/Icon/index.vue'

export default {
  name: 'MonitorSummary',
  components: { Icon, SettingsCard },
  props: {
    total: { type: Number, required: true },
    statuses: { type: Array, required: true },
    updatedAt: { type: Number, required: true },
    loading: Boolean
  },
  emits: ['refresh'],
  computed: {
    timestamp() {
      return this.$moment(this.updatedAt)
    },
    items() {
      const percent = new Intl.NumberFormat(this.$i18n.locale.replace('_', '-'), {
        style: 'percent',
        maximumFractionDigits: 1
      })
      let start = 0
      return this.statuses.map((status) => {
        const ratio = this.total ? status.count / this.total : 0
        const item = { ...status, start, share: ratio * 100, percent: percent.format(ratio) }
        start += item.share
        return item
      })
    },
    segments() {
      return this.items.filter((item) => item.share > 0)
    }
  }
}
</script>

<style lang="scss" scoped>
.monitor-toolbar {
  width: 100%;
  color: var(--color-text-secondary);
  font-size: 13px;
  line-height: 1.5;

  :deep(.settings-card__body) {
    padding: 20px 24px;
  }
}

.monitor-toolbar__summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: clamp(24px, 3.2cqi, 60px);

  strong {
    color: var(--color-text-primary);
    font-size: 23px;
    line-height: 1.2;
    font-weight: 600;
  }
}

.monitor-toolbar__total {
  display: flex;
  align-items: center;
  gap: 16px;
}

.monitor-toolbar__donut {
  width: 52px;
  height: 52px;
  flex: none;
}

.monitor-toolbar__item,
.monitor-toolbar__metric,
.monitor-toolbar__updated {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.monitor-toolbar__metric strong {
  font-size: 26px;
}

.monitor-toolbar__statuses {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  overflow-wrap: anywhere;
  padding-inline-start: clamp(24px, 4cqi, 72px);
  border-inline-start: 1px solid var(--el-border-color-light);
  gap: 12px;
}

.monitor-toolbar__value {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 8px;
}

.monitor-toolbar__percent {
  font-size: 12px;
}

.monitor-toolbar__updated {
  text-align: start;
  font-size: 12px;

  time {
    color: var(--el-text-color-regular);
    font-size: 14px;
    font-weight: 500;
  }
}

.monitor-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.monitor-toolbar__refresh {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: none;
  color: var(--el-text-color-regular);
  font-size: 14px;
  cursor: pointer;

  &:hover {
    color: var(--color-text-primary);
  }

  &:disabled {
    cursor: wait;
  }

  @media (prefers-reduced-motion: no-preference) {
    transition: opacity 120ms ease;

    &[aria-busy='true'] .monitor-toolbar__refresh-icon {
      animation: monitor-refresh 1s linear infinite;
    }
  }
}

.monitor-toolbar__refresh-icon {
  display: flex;
}

@media (hover: hover) and (pointer: fine) {
  .monitor-toolbar:not(:hover) .monitor-toolbar__refresh:not(:focus-visible) {
    opacity: 0;
    pointer-events: none;
  }
}

@keyframes monitor-refresh {
  to {
    transform: rotate(1turn);
  }
}

@container settings-card (max-width: 880px) {
  .monitor-toolbar__summary {
    grid-template-columns: 1fr auto;
    gap: 16px;
  }

  .monitor-toolbar__updated {
    grid-area: 1 / 2;
  }

  .monitor-toolbar__statuses {
    grid-column: 1 / -1;
    padding: 16px 0 0;
    border-inline-start: 0;
    border-top: 1px solid var(--el-border-color-light);
  }
}

@container settings-card (max-width: 520px) {
  .monitor-toolbar :deep(.settings-card__body) {
    padding: 16px;
  }

  .monitor-toolbar__summary {
    font-size: 12px;
    column-gap: 8px;
  }

  .monitor-toolbar__total {
    gap: 10px;
  }

  .monitor-toolbar__donut {
    width: 40px;
    height: 40px;
  }

  .monitor-toolbar__metric strong {
    font-size: 22px;
  }

  .monitor-toolbar__updated time {
    max-width: 12ch;
    font-size: 12px;
  }

  .monitor-toolbar__statuses {
    gap: 4px;
    text-align: center;
  }

  .monitor-toolbar__value {
    flex-direction: column;
    align-items: center;

    strong {
      font-size: 20px;
    }
  }
}
</style>
