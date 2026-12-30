<template>
  <div ref="container" class="batch-table">
    <DataTable :config="tableConfig" @row-click="toggle" />
  </div>
</template>

<script setup lang="jsx">
import { computed, defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import moment from 'moment'
import { safeDate } from '@/utils/common/time'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import DataTable from '@/components/Table/DataTable/index.vue'
import StatusIcon from '@/components/Table/TableFormatters/StatusIcon.vue'
import SidebarChevron from '@/layout/components/NavLeft/SidebarChevron.vue'
import { riskStatus } from './const'
import { actionLabel } from './batchPlan'

const props = defineProps({
  config: { type: Object, required: true },
  targets: Map,
  choice: Object,
  failures: Map,
  completed: Set,
  removed: Set,
  preview: Boolean
})
const { t } = useI18n()
const container = ref(null)
const expanded = ref(null)
const width = ref(0)
const observer = new ResizeObserver(([entry]) => {
  width.value = entry.contentRect.width
})
onMounted(() => observer.observe(container.value))
onBeforeUnmount(() => observer.disconnect())

function toggle(row) {
  expanded.value = expanded.value === row.id ? null : row.id
}

function time(value) {
  return value ? (
    <time title={toSafeLocalDateStr(value)}>{moment(safeDate(value)).format('MM-DD HH:mm')}</time>
  ) : (
    '-'
  )
}

function eventLabel(detail) {
  if (detail.type === 'process') return actionLabel(detail.action)
  if (detail.type === 'init') return t('RiskBatch.First')
  if (detail.type === 'refind') return t('RiskBatch.Again')
  if (detail.diff) return t('Diff')
  return detail.message || ''
}

const History = defineComponent({
  inheritAttrs: false,
  props: { row: Object },
  setup({ row }) {
    return () => (
      <section class="history">
        <h3>{t('HistoryRecord')}</h3>
        {row.details?.length
          ? [...row.details].reverse().map((detail) => (
              <div class="event">
                {time(detail.datetime || detail.date)}
                <strong>{eventLabel(detail)}</strong>
                <span>
                  {detail.processor || (detail.type === 'process' ? '-' : t('RiskBatch.System'))}
                </span>
                <span>
                  {detail.type === 'process' ? detail.comment : detail.diff || row.risk.label}
                </span>
              </div>
            ))
          : t('NoData')}
      </section>
    )
  }
})

function asset(row) {
  const open = row.id === expanded.value
  return (
    <div class="asset">
      <button
        class="history-toggle"
        type="button"
        aria-expanded={open}
        aria-label={[t('HistoryRecord'), row.asset.name, row.risk.label].join(' ')}
        onClick={(event) => {
          event.stopPropagation()
          toggle(row)
        }}
      >
        <SidebarChevron />
      </button>
      <div>
        <strong>{row.asset.name}</strong>
        {compact.value && <div>{row.username}</div>}
      </div>
    </div>
  )
}

function status(row) {
  if (props.failures.has(row.id)) {
    return (
      <span class="risk-status failed">
        <StatusIcon icon="status-warning" aria-hidden="true" />
        {t('RiskBatch.ActionFailed')}
      </span>
    )
  }
  if (props.removed.has(row.id)) return t('RiskBatch.Removed')
  const value = row.status.value
  if (!riskStatus.faChoices[value]) return row.status.label || '-'
  return (
    <span class="risk-status">
      <StatusIcon
        icon={riskStatus.faChoices[value]}
        class={riskStatus.classChoices[value]}
        aria-hidden="true"
      />
      {riskStatus.choiceLabels[value] || row.status.label}
    </span>
  )
}

function risk(row) {
  return (
    <>
      <el-tag size="small" type="danger" effect="plain">
        {row.risk.label || row.risk.value}
      </el-tag>
      {narrow.value && <div>{status(row)}</div>}
    </>
  )
}

function latest(row) {
  if (props.failures.has(row.id)) return <span class="failed">{props.failures.get(row.id)}</span>
  if (props.preview) {
    if (!props.targets.has(row.id)) {
      return row.status.value === '0' ? t('RiskBatch.NotApplicable') : t('RiskBatch.Handled')
    }
    return (
      <span class="hit">
        {props.targets.get(row.id) === row.id ? props.choice.label : t('RiskBatch.Merged')}
      </span>
    )
  }
  if (props.removed.has(row.id)) return t('RiskBatch.Removed')
  const detail = row.details?.at(-1)
  if (!detail) return '-'
  return [detail.processor, eventLabel(detail) || row.risk.label].filter(Boolean).join(' · ')
}

const narrow = computed(() => width.value < 510)
const compact = computed(() => width.value < 665)
const tableConfig = computed(() => ({
  ...props.config,
  fillHeight: true,
  hasSelection: false,
  tableAttrs: {
    border: false,
    rowKey: 'id',
    expandRowKeys: expanded.value ? [expanded.value] : [],
    rowClassName: ({ row }) => {
      if (row.id === expanded.value) return 'is-open'
      return !props.targets.has(row.id) && !props.completed.has(row.id) ? 'is-skipped' : ''
    }
  },
  columns: [
    { type: 'expand', prop: 'details', width: 1, formatter: History },
    {
      prop: 'asset',
      label: compact.value ? [t('Asset'), t('Account')].join(' / ') : t('Asset'),
      labelClassName: 'asset-header',
      minWidth: narrow.value ? 100 : 165,
      formatter: asset
    },
    !compact.value && { prop: 'username', label: t('Account'), minWidth: 102 },
    {
      prop: 'risk',
      label: narrow.value ? [t('Risk'), t('Status')].join(' / ') : t('Risk'),
      minWidth: narrow.value ? 93 : 123,
      formatter: risk
    },
    !narrow.value && { prop: 'status', label: t('Status'), minWidth: 104, formatter: status },
    width.value >= 790 && {
      prop: 'date_created',
      label: t('DateCreated'),
      minWidth: 125,
      formatter: (row) => time(row.date_created)
    },
    {
      prop: 'latest',
      label: props.preview ? t('RiskBatch.Scope') : t('RiskBatch.Latest'),
      className: 'latest',
      minWidth: narrow.value ? 85 : 168,
      formatter: latest
    }
  ]
    .filter(Boolean)
    .map((column) => ({ ...column, cellActions: false, resizable: false }))
}))
</script>

<style lang="scss">
@use '@/styles/mixin';

.risk-batch-drawer .batch-table {
  flex: 1;
  min-height: 0;
  --quiet: var(--el-text-color-secondary);
  .el-data-table {
    --list-table-scrollbar-space: 0px;
    --list-table-header-bg-color: var(--el-fill-color-lighter);
    --list-table-row-height: 42px;
  }
  .el-table__expand-icon {
    display: none;
  }
  .el-table .el-table__cell .cell {
    padding-inline: 6px;
    line-height: 19px;
    overflow-wrap: anywhere;
    word-break: normal;
    white-space: normal;
  }
  .asset-header .column-header-label {
    margin-inline-start: 30px;
  }
  .el-table__row {
    cursor: pointer;
  }
  .el-table .el-table__row.is-open {
    background: var(--el-color-primary-light-9);
  }
  .el-table .el-table__expanded-cell {
    padding: 9px 14px 12px 40px;
    background: var(--el-fill-color-lighter);
  }
  .el-table td.latest,
  .el-table .is-skipped > td {
    color: var(--quiet);
    font-size: 12px;
  }
  .is-skipped .el-tag {
    color: var(--quiet);
    border-color: var(--el-border-color);
  }

  .asset,
  .risk-status {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .asset strong,
  .event strong {
    font-weight: 500;
    color: var(--el-text-color-primary);
  }
  .is-skipped .asset strong {
    color: var(--quiet);
  }
  .history-toggle {
    @include mixin.menu-chevron($angle: 0deg);
    display: grid;
    place-items: center;
    flex: none;
    padding: 0;
    width: 24px;
    height: 24px;
    border: none;
    border-radius: var(--list-corner-radius, 4px);
    color: var(--el-text-color-regular);
    background: transparent;
    cursor: pointer;
    > svg {
      width: 9px;
      height: 9px;
    }
    &[aria-expanded='true'] > svg {
      transform: rotate(90deg);
    }
    &:focus-visible:not([data-shortcut-focus]),
    &:active {
      opacity: 1;
      color: var(--el-text-color-primary);
      background-color: var(--el-fill-color);
    }
    &:active {
      background-image: var(--button-pressed-overlay);
    }
  }
  @media (hover: hover) {
    .el-table__row:hover .history-toggle {
      opacity: 1;
      color: #000;
      html.dark & {
        color: #fff;
      }
    }
    .history-toggle:hover {
      background-color: var(--el-fill-color);
    }
  }
  .asset > div {
    min-width: 0;
  }
  .asset > div > div {
    font-size: 12px;
    color: var(--quiet);
  }
  .el-tag {
    max-width: 100%;
    height: auto;
    line-height: 18px;
    white-space: normal;
  }
  .risk-status {
    font-size: 12px;
    white-space: normal;
  }
  .history,
  .history h3 {
    font-size: 12px;
    line-height: 1.7;
  }
  .history h3 {
    margin: 0 0 7px;
    font-weight: 600;
  }
  .event {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 12px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .event::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-border-color);
  }
  .event:first-of-type::before {
    background: var(--el-color-primary);
  }
  .event time {
    color: var(--quiet);
  }
  .hit {
    color: var(--el-color-primary);
  }
  .failed {
    color: var(--el-color-danger);
  }
  @container (max-width: 540px) {
    .el-table .el-table__cell .cell {
      padding-inline: 3px;
    }
    .el-table .el-table__expanded-cell {
      padding-inline: 12px;
    }
    .risk-status {
      gap: 3px;
    }
    .risk-status,
    .el-tag {
      font-size: 11px;
    }
    .el-tag {
      padding-inline: 3px;
    }
  }
  @media (any-pointer: coarse) {
    .el-data-table {
      --list-table-row-height: 46px;
    }
  }
}
</style>
