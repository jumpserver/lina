<template>
  <div class="execution-hosts">
    <div class="execution-hosts__filters">
      <el-radio-group v-model="filter" size="small" @change="applyFilter">
        <el-radio-button v-for="item in filters" :key="item.value" :value="item.value">
          {{ item.label }}
          <span v-if="item.count !== null" class="execution-hosts__count">{{ item.count }}</span>
        </el-radio-button>
      </el-radio-group>
    </div>
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <ExecutionHostDrawer v-if="openedHost" :host-id="openedHost.id" @close="openedHost = null" />
  </div>
</template>

<script lang="jsx">
import GenericListTable from '@/layout/components/GenericListTable'
import {
  executionHostsUrl,
  formatSeconds,
  HOST_FILTERS,
  HOST_STATUS_TYPES,
  hostStatusValue
} from '@/utils/jms/executionHosts'
import ExecutionHostDrawer from './ExecutionHostDrawer.vue'

/** The hosts of an execution: status, task counts and duration; a row opens its tasks. */
export default {
  name: 'JobExecutionHosts',
  components: { GenericListTable, ExecutionHostDrawer },
  inject: { hostFilter: { default: null } },
  props: {
    object: { type: Object, default: () => ({}) }
  },
  data() {
    const filter = this.hostFilter?.value || 'all'
    return {
      filter,
      openedHost: null,
      headerActions: {
        hasLeftActions: false,
        hasExport: false,
        hasImport: false,
        hasSearch: true
      },
      tableConfig: {
        url: executionHostsUrl(this.object.id, filter),
        permissions: { app: 'ops', resource: 'jobexecution' },
        columns: [
          'host',
          'address',
          'status',
          'ok',
          'changed',
          'failures',
          'dark',
          'skipped',
          'duration',
          'error',
          'actions'
        ],
        columnsShow: {
          min: ['host', 'status', 'actions'],
          default: [
            'host',
            'address',
            'status',
            'ok',
            'changed',
            'failures',
            'duration',
            'error',
            'actions'
          ]
        },
        columnsMeta: {
          host: {
            label: this.$t('Asset'),
            minWidth: '160px',
            formatter: (row) => (
              <el-link type="primary" underline={false} onClick={() => this.openHost(row)}>
                {row.asset?.name || row.host}
              </el-link>
            )
          },
          address: { minWidth: '120px', formatter: (row) => <span>{row.address || '-'}</span> },
          status: {
            width: '100px',
            formatter: (row) => (
              <el-tag
                type={HOST_STATUS_TYPES[hostStatusValue(row)] || 'info'}
                size="small"
                disable-transitions
              >
                {row.status?.label || hostStatusValue(row)}
              </el-tag>
            )
          },
          ok: { width: '80px' },
          changed: { width: '80px' },
          failures: { width: '80px' },
          dark: { width: '96px' },
          skipped: { width: '80px' },
          duration: {
            width: '100px',
            formatter: (row) => <span>{formatSeconds(row.duration)}</span>
          },
          error: {
            minWidth: '220px',
            showOverflowTooltip: true,
            formatter: (row) => <span>{row.error || '-'}</span>
          },
          actions: {
            width: '96px',
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  title: this.$t('Detail'),
                  name: 'detail',
                  type: 'primary',
                  can: true,
                  callback: ({ row }) => this.openHost(row)
                }
              ]
            }
          }
        }
      }
    }
  },
  computed: {
    filters() {
      const counts = this.object.host_counts || null
      const count = (keys) =>
        counts ? keys.reduce((sum, key) => sum + (counts[key] || 0), 0) : null
      return [
        { value: 'all', label: this.$t('All'), count: count(Object.keys(counts || {})) },
        {
          value: 'failed',
          label: this.$t('OpsExecutionHosts.FailedHosts'),
          count: count(['failed', 'unreachable'])
        },
        {
          value: 'changed',
          label: this.$t('OpsExecutionHosts.Changed'),
          count: count(['changed'])
        },
        { value: 'ok', label: this.$t('OpsExecutionHosts.Ok'), count: count(['ok']) },
        { value: 'skipped', label: this.$t('OpsExecutionHosts.Skipped'), count: count(['skipped']) }
      ].filter((item) => item.value in HOST_FILTERS)
    }
  },
  watch: {
    // The basic tab may open this one with a filter.
    'hostFilter.value'(value) {
      if (value && value !== this.filter) {
        this.filter = value
        this.applyFilter(value)
      }
    }
  },
  methods: {
    applyFilter(value) {
      this.tableConfig.url = executionHostsUrl(this.object.id, value)
    },
    openHost(row) {
      this.openedHost = row
    }
  }
}
</script>

<style lang="scss" scoped>
.execution-hosts__filters {
  margin-bottom: 12px;
}

.execution-hosts__count {
  margin-left: 4px;
  color: var(--el-text-color-secondary);
}

:deep(.is-active) .execution-hosts__count {
  color: inherit;
}
</style>
