<template>
  <SettingsCatalog
    class="terminal-monitor"
    :aria-label="$t('ComponentMonitor')"
    :groups="groups"
    :card-max-width="400"
    item-key="type"
    grouped
    :searchable="false"
    :loading="loading && !updatedAt"
    :loading-text="$t('Loading')"
    :empty="!cards.length"
    :empty-text="$t('NoData')"
    :error="errorMessage"
    :retry-label="$t('Retry')"
    @retry="refresh"
  >
    <template v-if="updatedAt" #heading-actions>
      <MonitorSummary
        :total="total"
        :statuses="summary"
        :updated-at="updatedAt"
        :loading="loading"
        @refresh="refresh"
      />
    </template>
    <template #item="{ item }">
      <MonitorCard :metric="item" />
    </template>
  </SettingsCatalog>
</template>

<script>
import { SettingsCatalog } from '@/components/Settings'
import MonitorCard from './component/MonitorCard.vue'
import MonitorSummary from './component/MonitorSummary.vue'

const componentGroups = [
  { id: 'Core', types: { core: 'Core', celery: 'Celery' } },
  {
    id: 'Connections',
    types: {
      koko: 'KoKo',
      lion: 'Lion',
      magnus: 'Magnus',
      chen: 'Chen',
      razor: 'Razor',
      nec: 'Nec',
      kael: 'Kael',
      guacamole: 'Guacamole',
      omnidb: 'OmniDB',
      xrdp: 'Xrdp'
    }
  },
  { id: 'Launchers', types: { panda: 'Panda', tinker: 'Tinker' } },
  { id: 'Other', types: { video_worker: 'Video Worker', facelive: 'Facelive' } }
]

export default {
  name: 'SystemMonitor',
  components: { MonitorCard, MonitorSummary, SettingsCatalog },
  data() {
    return {
      metrics: [],
      updatedAt: null,
      loading: false,
      failed: false
    }
  },
  computed: {
    statuses() {
      return [
        { key: 'normal', label: this.$t('NormalLoad'), color: 'var(--el-color-primary)' },
        {
          key: 'high',
          label: this.$t('TerminalMonitor.HighLoad'),
          color: 'var(--el-color-warning)'
        },
        {
          key: 'critical',
          label: this.$t('TerminalMonitor.CriticalLoad'),
          color: 'var(--el-color-danger)'
        },
        { key: 'offline', label: this.$t('Offline'), color: 'var(--el-text-color-placeholder)' }
      ]
    },
    cards() {
      return this.metrics.map((metric) => {
        const statuses = this.statuses.map((status) => {
          const value = metric[status.key]
          const names = Array.isArray(value) ? value : []
          const count = typeof value === 'number' ? value : names.length
          return { ...status, names, count }
        })
        return {
          type: metric.type,
          total: metric.total ?? statuses.reduce((sum, status) => sum + status.count, 0),
          sessions: metric.session_active ?? 0,
          statuses
        }
      })
    },
    groups() {
      const remaining = new Map(this.cards.map((card) => [card.type, card]))
      return componentGroups.map(({ id, types }) => {
        const items = []
        for (const [type, name] of Object.entries(types)) {
          if (!remaining.has(type)) continue
          items.push({ ...remaining.get(type), name })
          remaining.delete(type)
        }
        // Show newly registered component types even before the UI knows their names.
        if (id === 'Other') {
          for (const card of remaining.values()) items.push({ ...card, name: card.type })
        }
        return { id, label: this.$t(`TerminalMonitor.${id}`), count: items.length, items }
      })
    },
    errorMessage() {
      if (!this.failed) return ''
      return this.updatedAt ? this.$t('TerminalMonitor.RefreshFailed') : this.$t('LoadFailed')
    },
    total() {
      return this.cards.reduce((sum, card) => sum + card.total, 0)
    },
    summary() {
      return this.statuses.map((status, index) => ({
        ...status,
        count: this.cards.reduce((sum, card) => sum + card.statuses[index].count, 0)
      }))
    }
  },
  activated() {
    // The tab is kept alive. Fetch a fresh snapshot on every visit, including the first.
    this.refresh()
  },
  methods: {
    async refresh() {
      if (this.loading) return
      this.loading = true
      try {
        const data = await this.$axios.get('/api/v1/terminal/components/metrics/', {
          disableFlashErrorMsg: true
        })
        this.metrics = data ?? []
        this.updatedAt = Date.now()
        this.failed = false
      } catch {
        this.failed = true
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.terminal-monitor {
  font-variant-numeric: tabular-nums;

  :deep(.settings-catalog__heading-actions) {
    width: 100%;
  }

  :deep(.settings-catalog__grid) {
    align-items: stretch;
  }
}
</style>
