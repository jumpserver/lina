<template>
  <Page class="audit-report-center">
    <template #headingRightSide>
      <el-button
        v-if="currentTheme"
        type="primary"
        icon="Plus"
        :aria-label="[$t('AuditReportCreate'), currentTheme.label].join(' · ')"
        :disabled="loading"
        @click="openEditor"
      >
        {{ $t('AuditReportCreate') }}
      </el-button>
    </template>
    <div class="report-workspace" v-loading="loading">
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon>
        <el-button text type="primary" @click="load">{{ $t('AuditReportRetry') }}</el-button>
      </el-alert>
      <el-empty
        v-if="!loading && !error && !currentTheme"
        :description="$t('AuditReportNoPermission')"
      />
      <template v-if="currentTheme">
        <IBox :body-style="{ paddingTop: '0' }">
          <el-tabs
            class="section-tabs"
            :model-value="selectedTheme"
            @update:model-value="openTheme"
          >
            <el-tab-pane v-for="tab in themes" :key="tab.key" :name="tab.key">
              <template #label>
                <span class="section-label">
                  <el-icon><component :is="sectionIcons[tab.key] || 'Document'" /></el-icon>
                  {{ tab.title }}
                </span>
              </template>
            </el-tab-pane>
          </el-tabs>
          <div class="report-toolbar">
            <PeriodPicker
              v-show="selectedTheme !== 'inventory'"
              v-model="range"
              :disabled="dataLoading"
              @change="loadPreview"
            />
            <el-radio-group
              v-if="extraChapters.length"
              class="chapter-links"
              :model-value="selectedSection"
              :aria-label="$t('AuditReportContent')"
              @change="openChapter"
            >
              <el-radio-button :value="primarySection">{{ $t('Overview') }}</el-radio-button>
              <el-radio-button
                v-for="chapter in extraChapters"
                :key="chapter.key"
                :value="chapter.key"
              >
                {{ chapter.title }}
              </el-radio-button>
            </el-radio-group>
          </div>
          <p v-if="currentTheme.description" class="theme-description">
            {{ currentTheme.description }}
          </p>
          <div class="data-area" v-loading="dataLoading">
            <el-alert v-if="dataError" :title="dataError" type="error" :closable="false" show-icon>
              <el-button text type="primary" @click="loadPreview">{{
                $t('AuditReportRetry')
              }}</el-button>
            </el-alert>
            <template v-else-if="snapshot">
              <template v-if="section">
                <div v-if="section.metrics?.length" class="metric-grid">
                  <div v-for="metric in section.metrics" :key="metric.key" class="metric-card">
                    <div class="metric-label">
                      <span>{{ metric.label }}</span>
                    </div>
                    <div
                      class="metric-value"
                      :class="{ 'metric-value-status': metric.value == null }"
                    >
                      <span>{{ metricValue(metric) }}</span>
                      <small v-if="metric.unit && metric.value != null">{{ metric.unit }}</small>
                    </div>
                  </div>
                </div>
                <div
                  v-if="trendTable || distributionTables.length"
                  class="chart-grid"
                  :class="{ 'single-chart': !trendTable || !distributionTables.length }"
                >
                  <div v-if="trendTable" class="report-chart">
                    <div class="chart-heading">
                      <h3>{{ trendTable.title }}</h3>
                    </div>
                    <div class="trend-summary">
                      <div>
                        <span>{{ $t('AuditReportTrendTotal') }}</span
                        ><strong>{{ formatValue(trendSummary.total) }}</strong>
                      </div>
                      <div>
                        <span>{{ $t('AuditReportTrendActivePeriods') }}</span
                        ><strong>{{ trendSummary.active }} / {{ trendSummary.periods }}</strong>
                      </div>
                      <div>
                        <span>{{ $t('AuditReportTrendPeak') }}</span>
                        <div class="trend-peak-value">
                          <strong>{{ formatValue(trendSummary.peak) }}</strong>
                          <small v-if="trendSummary.peakDates">{{ trendSummary.peakDates }}</small>
                        </div>
                      </div>
                    </div>
                    <Echart :options="trendOptions" :autoresize="true" />
                  </div>
                  <div v-if="distributionTables.length" class="report-chart">
                    <div class="chart-heading jms-form-controls">
                      <h3>{{ distributionTable?.title }}</h3>
                      <el-select
                        v-model="distributionKey"
                        :aria-label="$t('AuditReportAnalysisDimension')"
                        ><el-option
                          v-for="table in distributionTables"
                          :key="table.key"
                          :label="table.title"
                          :value="table.key"
                      /></el-select>
                    </div>
                    <Echart
                      :key="distributionTable.key"
                      :options="distributionOptions"
                      :autoresize="true"
                      :update-options="{ notMerge: true }"
                    />
                    <el-pagination
                      v-if="distributionRows.length > tablePageSize"
                      class="report-pagination"
                      size="small"
                      layout="total, prev, pager, next, jumper"
                      :pager-count="5"
                      :total="distributionRows.length"
                      :page-size="tablePageSize"
                      :current-page="tablePage(distributionTable)"
                      @current-change="(page) => setTablePage(distributionTable, page)"
                    />
                  </div>
                </div>
                <div v-if="summaries.length" class="topic-grid">
                  <section v-for="topic in summaries" :key="topic.key" class="topic-summary">
                    <div class="topic-heading">
                      <h3>{{ topic.title }}</h3>
                      <button
                        type="button"
                        class="topic-details"
                        :aria-label="topic.title + ' · ' + $t('Details')"
                        @click="openTopic(topic.key)"
                      >
                        <span>{{ $t('Details') }}</span>
                        <el-icon aria-hidden="true"><ArrowRight /></el-icon>
                      </button>
                    </div>
                    <dl>
                      <div v-for="metric in topic.metrics" :key="metric.key">
                        <dt>{{ metric.label }}</dt>
                        <dd>
                          {{ metricValue(metric)
                          }}<small v-if="metric.value != null">{{ metric.unit }}</small>
                        </dd>
                      </div>
                    </dl>
                  </section>
                </div>
                <div
                  v-for="table in detailTables(section)"
                  :key="table.key"
                  class="table-section el-data-table"
                >
                  <h3>{{ table.title }}</h3>
                  <el-table :data="tablePageRows(table)" border>
                    <el-table-column
                      v-for="column in table.columns"
                      :key="column.key"
                      :prop="column.key"
                      :label="column.label"
                      :min-width="columnWidth(column.key)"
                      :align="isCountColumn(column.key) ? 'right' : 'left'"
                      :show-overflow-tooltip="!wrapColumn(column.key)"
                    >
                      <template #default="{ row }">
                        <el-link
                          v-if="evidenceLink(row[column.key])"
                          :href="evidenceLink(row[column.key])"
                          :class="{ 'action-guidance': wrapColumn(column.key) }"
                          type="primary"
                          underline="hover"
                          target="_blank"
                          rel="noopener noreferrer"
                          >{{ cellValue(row[column.key]) }}</el-link
                        >
                        <span v-else :class="{ 'action-guidance': wrapColumn(column.key) }">{{
                          cellValue(row[column.key])
                        }}</span>
                      </template>
                    </el-table-column>
                  </el-table>
                  <el-pagination
                    v-if="tableRows(table).length > tablePageSize"
                    class="report-pagination"
                    size="small"
                    layout="total, prev, pager, next, jumper"
                    :pager-count="5"
                    :total="tableRows(table).length"
                    :page-size="tablePageSize"
                    :current-page="tablePage(table)"
                    @current-change="(page) => setTablePage(table, page)"
                  />
                  <p v-if="table.truncated" class="table-note">
                    {{
                      $t('AuditReportSampleHint', {
                        shown: table.rows?.length || 0,
                        total: formatValue(table.total)
                      })
                    }}
                  </p>
                </div>
                <el-empty
                  v-if="
                    !section.metrics?.length &&
                    !detailTables(section).length &&
                    !trendTable &&
                    !distributionTables.length &&
                    !emptySectionKey(section)
                  "
                  :description="$t('AuditReportDataUnavailable')"
                />
                <p v-if="emptySectionKey(section)" class="empty-result">
                  {{ $t(emptySectionKey(section)) }}
                </p>
              </template>
              <el-empty v-else :description="$t('AuditReportDataUnavailable')" />
              <IBox
                v-if="snapshot.conclusions?.length"
                :title="$t('AuditReportDocConclusion')"
                class="conclusion-box"
              >
                <p v-for="(line, index) in snapshot.conclusions" :key="index">{{ line }}</p>
              </IBox>
              <div class="data-footer">
                <span
                  >{{ $t('AuditReportCollectedAt') }} {{ dateTime(snapshot.generated_at) }}</span
                >
              </div>
            </template>
          </div>
        </IBox>
      </template>
    </div>
  </Page>
</template>
<script>
import { Page } from '@/layout/components'
import IBox from '@/components/Common/IBox/index.vue'
import PeriodPicker from './PeriodPicker.vue'
import Echart from '@/components/Dashboard/Echart.vue'
import { resolveThemeColors } from '@/utils/theme/palette'
import { randomColorBySeed } from '@/utils/common/color'
import { reportApi, reportError, defaultRange, makeConfig, reportEvidenceLink } from './api'
import {
  isEmptyReportTable,
  reportEmptySectionKey,
  reportTrend,
  isReportCountColumn
} from './reportContent'

export default {
  name: 'AuditReportCenter',
  components: { Page, IBox, PeriodPicker, Echart },
  props: {
    requestedTheme: { type: String, default: '' },
    requestedSection: { type: String, default: '' }
  },
  data() {
    return {
      active: true,
      sectionIcons: {
        audit: 'DocumentChecked',
        activity: 'Monitor',
        security: 'Lock',
        inventory: 'Collection',
        account: 'User'
      },
      catalog: null,
      loading: false,
      dataLoading: false,
      error: '',
      dataError: '',
      distributionKey: '',
      tablePages: {},
      tablePageSize: 10,
      range: defaultRange(),
      snapshot: null,
      requestId: 0,
      previewId: 0
    }
  },
  computed: {
    organizationId() {
      return this.$store.getters.currentOrg?.id
    },
    themes() {
      const labels = {
        audit: this.$t('ComprehensiveAuditReportMenu'),
        activity: this.$t('OperationsActivityReportMenu'),
        security: this.$t('SecurityEventReportMenu'),
        inventory: this.$t('AssetAccountOverviewMenu'),
        account: this.$t('AccountOperationsReportMenu')
      }
      return (this.catalog?.themes || [])
        .filter((theme) => theme.can_generate)
        .map((theme) => ({ ...theme, label: labels[theme.key] || theme.title }))
    },
    currentTheme() {
      const key = this.requestedSection || 'overview'
      return (
        this.themes.find((theme) => theme.key === key) ||
        this.themes.find(
          (theme) => theme.key === this.requestedTheme && theme.chapters.includes(key)
        ) ||
        this.themes.find((theme) => theme.key === 'audit') ||
        this.themes.find((theme) => theme.chapters.includes(key)) ||
        this.themes[0]
      )
    },
    primarySection() {
      return this.selectedTheme === 'audit' ? 'overview' : this.selectedTheme
    },
    extraChapters() {
      // Keep chapters accessible even when their standalone theme is not permitted.
      return (this.catalog?.chapters || []).filter(
        ({ key }) =>
          this.currentTheme?.chapters.includes(key) &&
          !['overview', 'conclusion'].includes(key) &&
          !this.themes.some((theme) => theme.key === key)
      )
    },
    selectedSection() {
      return this.extraChapters.some((item) => item.key === this.requestedSection)
        ? this.requestedSection
        : this.primarySection
    },
    isTopicView() {
      return this.selectedTheme !== 'audit' && this.selectedSection === this.selectedTheme
    },
    section() {
      const sections = this.snapshot?.sections || []
      const selected = sections.find((item) => item.key === this.selectedSection)
      if (!selected || this.selectedTheme === 'audit') return selected
      if (!this.isTopicView && this.selectedSection !== 'overview') return selected

      // Preserve the topic's order and values when adding overview metrics and tables.
      const overview = sections.find((item) => item.key === 'overview')
      const topic = sections.find((item) => item.key === this.selectedTheme)
      if (!overview || !topic) return selected
      const merge = (primary = [], extra = []) => {
        const items = new Map(primary.map((item) => [item.key, item]))
        for (const item of extra) {
          if (!items.has(item.key)) items.set(item.key, item)
        }
        return [...items.values()]
      }
      return {
        ...selected,
        metrics: merge(topic.metrics, overview.metrics),
        tables: merge(topic.tables, overview.tables)
      }
    },
    selectedTheme() {
      return this.currentTheme?.key
    },
    summaries() {
      if (this.selectedTheme !== 'audit' || this.selectedSection !== 'overview') return []
      return (this.snapshot?.sections || []).filter(
        (item) =>
          ['activity', 'security', 'inventory', 'account'].includes(item.key) &&
          item.metrics?.length
      )
    },
    allTables() {
      const sections = (this.snapshot?.sections || []).filter(
        (section) =>
          this.selectedSection === 'overview' ||
          this.isTopicView ||
          section.key === this.selectedSection
      )
      const tables = sections.flatMap((section) => section.tables || [])
      // Prefer the active chapter when the same table also appears in a summary.
      if (this.isTopicView) tables.push(...(this.section?.tables || []))
      return Array.from(new Map(tables.map((table) => [table.key, table])).values())
    },
    trendTable() {
      return this.allTables.find((table) => reportTrend(table)?.total > 0)
    },
    trendSummary() {
      return this.trendTable ? reportTrend(this.trendTable) : null
    },
    tableRowsByKey() {
      return new Map(
        this.allTables.map((table) => [
          table.key,
          this.isDistributionTable(table)
            ? [...(table.rows || [])].sort((a, b) => Number(b.count) - Number(a.count))
            : table.rows || []
        ])
      )
    },
    distributionTables() {
      return this.allTables.filter((table) => table.rows?.length && this.isDistributionTable(table))
    },
    distributionTable() {
      return (
        this.distributionTables.find((table) => table.key === this.distributionKey) ||
        this.distributionTables[0]
      )
    },
    distributionRows() {
      const table = this.distributionTable
      const hasStatus = table?.columns?.some((column) => column.key === 'status')
      const colors = new Set()
      // Assign distinct colors across all pages, using the existing label-based generator.
      return this.tableRows(table).map((row) => {
        const seed = JSON.stringify([table.key, row.name, hasStatus ? row.status : null])
        let color = randomColorBySeed(seed)
        let attempt = 0
        while (colors.has(color)) color = randomColorBySeed(`${seed}:${++attempt}`)
        colors.add(color)
        return {
          ...row,
          color,
          label: [row.name || '—', hasStatus ? row.status : null]
            .filter((value) => value != null && value !== '')
            .map(this.cellValue)
            .join(' · ')
        }
      })
    },
    distributionPageRows() {
      const start = (this.tablePage(this.distributionTable) - 1) * this.tablePageSize
      return this.distributionRows.slice(start, start + this.tablePageSize).reverse()
    },
    chartTheme() {
      const mode = this.$store.state.settings.resolvedTheme
      const theme = this.$store.state.settings.themeColors || {}
      const resolvedTheme = resolveThemeColors(theme, mode)
      const style = window.getComputedStyle(document.documentElement)
      const value = (key) => resolvedTheme[key] || style.getPropertyValue(key).trim()
      return {
        primary: value('--color-primary'),
        text: value('--color-text-primary'),
        secondary: value('--color-text-secondary'),
        border: value('--color-border'),
        fontFamily: window.getComputedStyle(document.body).fontFamily
      }
    },
    trendOptions() {
      const rows = this.trendTable?.rows || []
      return {
        color: [this.chartTheme.primary],
        textStyle: {
          color: this.chartTheme.text,
          fontSize: 12,
          fontFamily: this.chartTheme.fontFamily
        },
        tooltip: { trigger: 'axis' },
        grid: { left: 45, right: 18, top: 20, bottom: 30 },
        xAxis: {
          type: 'category',
          data: rows.map((row) => row.date),
          boundaryGap: false,
          axisLabel: { color: this.chartTheme.secondary },
          axisLine: { lineStyle: { color: this.chartTheme.border } }
        },
        yAxis: {
          type: 'value',
          minInterval: 1,
          axisLabel: { color: this.chartTheme.secondary },
          splitLine: { lineStyle: { color: this.chartTheme.border } }
        },
        series: [
          {
            type: 'line',
            name: this.trendTable?.title,
            data: rows.map((row) => row.count),
            smooth: false,
            showSymbol: rows.length < 40,
            areaStyle: { opacity: 0.1 }
          }
        ]
      }
    },
    distributionOptions() {
      const rows = this.distributionPageRows
      const multiDimension = this.distributionTable?.columns?.some(
        (column) => column.key === 'status'
      )
      const axisWidth = multiDimension ? 150 : 95
      const labelSpace = Math.max(
        36,
        ...rows.map((row) => this.formatValue(row.count).length * 8 + 12)
      )
      return {
        color: this.distributionRows.map((row) => row.color),
        textStyle: {
          color: this.chartTheme.text,
          fontSize: 12,
          fontFamily: this.chartTheme.fontFamily
        },
        tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
        grid: { left: axisWidth + 15, right: labelSpace, top: 15, bottom: 25 },
        xAxis: {
          type: 'value',
          minInterval: 1,
          axisLabel: { color: this.chartTheme.secondary },
          splitLine: { lineStyle: { color: this.chartTheme.border } }
        },
        yAxis: {
          type: 'category',
          data: rows.map((row) => row.label),
          tooltip: {
            show: true,
            confine: true,
            extraCssText: 'max-width: 320px; white-space: normal; overflow-wrap: anywhere;'
          },
          axisLabel: {
            interval: 0,
            width: axisWidth,
            overflow: 'truncate',
            color: this.chartTheme.secondary
          },
          axisLine: { lineStyle: { color: this.chartTheme.border } }
        },
        series: [
          {
            type: 'bar',
            name: this.distributionTable?.title,
            colorBy: 'data',
            data: rows.map((row) => ({
              value: row.count,
              itemStyle: { color: row.color }
            })),
            barMaxWidth: 22,
            label: {
              show: true,
              position: 'right',
              color: this.chartTheme.secondary,
              formatter: ({ value }) => this.formatValue(value)
            }
          }
        ]
      }
    }
  },
  watch: {
    selectedTheme(theme, previous) {
      if (!this.active || !theme || !previous) return
      this.distributionKey = ''
      this.loadPreview()
    },
    selectedSection() {
      if (
        this.snapshot &&
        !this.distributionTables.some((table) => table.key === this.distributionKey)
      ) {
        this.distributionKey = this.distributionTables[0]?.key || ''
      }
    },
    organizationId() {
      if (!this.active) return
      this.load()
    }
  },
  mounted() {
    this.load()
  },
  activated() {
    if (!this.active) {
      this.active = true
      this.load()
    }
  },
  deactivated() {
    this.active = false
    this.requestId++
    this.previewId++
  },
  beforeUnmount() {
    this.requestId++
    this.previewId++
  },
  methods: {
    async load() {
      const id = ++this.requestId
      this.previewId++
      this.error = ''
      this.dataError = ''
      this.loading = true
      this.catalog = null
      this.snapshot = null
      try {
        const catalog = await reportApi.catalog()
        if (id !== this.requestId) return
        this.catalog = catalog
        if (this.currentTheme) this.loadPreview()
      } catch (error) {
        if (id === this.requestId) this.error = reportError(error, this.$t('AuditReportLoadFailed'))
      } finally {
        if (id === this.requestId) this.loading = false
      }
    },
    async loadPreview() {
      if (!this.currentTheme) return
      const id = ++this.previewId
      this.dataLoading = true
      this.dataError = ''
      this.snapshot = null
      this.tablePages = {}
      try {
        const data = await reportApi.preview(
          makeConfig(this.selectedTheme, this.currentTheme.chapters || [], this.range)
        )
        if (id !== this.previewId) return
        this.snapshot = data
        this.distributionKey = this.distributionTables.some(
          (table) => table.key === this.distributionKey
        )
          ? this.distributionKey
          : this.distributionTables[0]?.key || ''
      } catch (error) {
        if (id === this.previewId) {
          this.dataError = reportError(error, this.$t('AuditReportLoadFailed'))
        }
      } finally {
        if (id === this.previewId) this.dataLoading = false
      }
    },
    openTheme(theme) {
      if (!this.themes.some((item) => item.key === theme)) return
      this.$router.push({
        name: 'AuditReportCenter',
        query: { ...this.$route.query, theme, section: undefined }
      })
    },
    openChapter(section) {
      if (
        section !== this.primarySection &&
        !this.extraChapters.some((item) => item.key === section)
      ) {
        return
      }
      this.$router.push({
        name: 'AuditReportCenter',
        query: { ...this.$route.query, theme: this.selectedTheme, section }
      })
    },
    openTopic(key) {
      if (this.themes.some((item) => item.key === key)) this.openTheme(key)
      else this.openChapter(key)
    },
    openEditor() {
      this.$router.push({
        path: '/audit/reports/editor',
        query: { theme: this.selectedTheme, ...this.range }
      })
    },
    metricValue(metric) {
      if (metric.state === 'not_applicable') return this.$t('AuditReportNotApplicable')
      return metric.value == null
        ? this.$t('AuditReportDataUnavailable')
        : this.formatValue(metric.value)
    },
    emptySectionKey: reportEmptySectionKey,
    isDistributionTable(table) {
      return (
        table?.columns?.some((column) => column.key === 'name') &&
        table.columns.some((column) => column.key === 'count')
      )
    },
    tableRows(table) {
      return this.tableRowsByKey.get(table?.key) || []
    },
    tablePage(table) {
      const lastPage = Math.max(1, Math.ceil(this.tableRows(table).length / this.tablePageSize))
      return Math.min(this.tablePages[table?.key] || 1, lastPage)
    },
    tablePageRows(table) {
      const start = (this.tablePage(table) - 1) * this.tablePageSize
      return this.tableRows(table).slice(start, start + this.tablePageSize)
    },
    setTablePage(table, page) {
      this.tablePages[table.key] = page
    },
    detailTables(section) {
      return (section.tables || []).filter(
        (table) => table.rows?.length && !isEmptyReportTable(table, section) && !reportTrend(table)
      )
    },
    isCountColumn: isReportCountColumn,
    formatValue(value) {
      return value == null
        ? '—'
        : typeof value === 'number'
          ? value.toLocaleString()
          : String(value)
    },
    evidenceLink: reportEvidenceLink,
    columnWidth(key) {
      return (
        {
          next_step: 260,
          issue: 200,
          risk: 180,
          record_count: 100,
          account_count: 120,
          asset_count: 120,
          time: 160,
          updated: 160,
          evidence: 105,
          status: 140
        }[key] || 130
      )
    },
    wrapColumn(key) {
      return ['next_step', 'issue', 'risk', 'status'].includes(key)
    },
    cellValue(value) {
      if (value == null || value === '') return '—'
      if (typeof value === 'boolean') return this.$t(value ? 'Yes' : 'No')
      if (Array.isArray(value)) return value.map(this.cellValue).join(', ')
      if (typeof value === 'object') return value.label || value.name || JSON.stringify(value)
      return String(value)
    },
    dateTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
    }
  }
}
</script>
<style scoped lang="scss">
.report-workspace {
  display: flex;
  flex-direction: column;
  gap: var(--page-section-gap, 8px);
  width: 100%;
  min-width: 0;
  color: var(--color-text-primary);
}
h2,
h3 {
  color: var(--color-text-primary);
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.data-area {
  min-height: 160px;
  padding-top: 16px;
}
.section-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
}
.section-tabs :deep(.el-tabs__content) {
  display: none;
}
.section-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.section-label .el-icon {
  font-size: 14px;
}
.report-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  .report-period {
    flex: 1 1 480px;
    min-width: 0;
  }
  .chapter-links {
    max-width: 100%;
    flex-wrap: wrap;
  }
}
.theme-description {
  margin: 8px 0 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.section-tabs :deep(.el-tabs__item) {
  font-size: 13px;
}
.topic-heading {
  display: flex;
  align-items: center;
  gap: 12px;

  h3 {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}
.topic-details {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  margin-inline-start: auto;
  margin-inline-end: -6px;
  padding: 4px 6px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-color-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;

  .el-icon {
    font-size: 14px;
  }
  &:hover {
    background: var(--el-color-primary-light-9);
  }
  &:active {
    background: var(--el-color-primary-light-8);
  }
  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
}
.topic-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 16px;
  margin-top: 16px;
}
.topic-summary {
  border: 1px solid var(--color-border);
  border-radius: var(--list-corner-radius, 4px);
  padding: 12px 16px;
  dl {
    margin: 12px 0 0;
    font-size: 13px;
  }
  dl > div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 8px;
  }
  dt {
    color: var(--color-text-secondary);
  }
  dd {
    margin: 0;
    font-weight: 600;
    text-align: right;
  }
  small {
    margin-left: 4px;
  }
}
.metric-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 16px;
  margin: 0 0 24px;
}
.metric-card {
  min-width: 0;
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--el-border-radius-base, 4px);
}
.metric-label {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 20px;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 20px;
}
.metric-value {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 4px;
  font-size: 24px;
  font-weight: 500;
  line-height: 32px;
  font-variant-numeric: tabular-nums;
}
.metric-value small {
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 400;
}
.metric-value-status {
  font-size: 14px;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}
.trend-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 0 0 8px;
}
.trend-summary > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.trend-summary span,
.trend-summary small {
  font-size: 12px;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}
.trend-summary strong {
  font-size: 16px;
  font-weight: 500;
  line-height: 24px;
}
.trend-peak-value {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
}
.empty-result {
  margin: 16px 0;
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--el-border-radius-base, 4px);
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}
.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  margin: 0 0 24px;
}
.chart-grid.single-chart {
  grid-template-columns: 1fr;
}
.report-chart {
  min-width: 0;
}
.report-chart :deep(.echarts),
.report-chart :deep(.echart) {
  height: 260px;
}
.chart-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
  margin-bottom: 12px;
}
.chart-heading .el-select {
  flex: 0 1 180px;
  width: 180px;
  max-width: 60%;
}
.table-section {
  margin: 20px 0;
}
.table-section h3 {
  margin-bottom: 12px;
}
.table-section :deep(.el-table .cell .action-guidance) {
  display: block;
  overflow: visible;
  white-space: pre-line;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.report-pagination {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
.table-note {
  font-size: 12px;
  color: var(--color-help-text);
  line-height: 1.5;
}
.data-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  color: var(--color-help-text);
  font-size: 12px;
}
.conclusion-box {
  margin-top: 16px;
}
.conclusion-box p {
  margin: 0 0 8px;
  line-height: 1.5;
  font-size: 13px;
}
@media (max-width: 1000px) {
  .chart-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 600px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .metric-card {
    padding: 12px;
  }
  .data-footer {
    flex-wrap: wrap;
  }
  .chart-heading {
    flex-wrap: wrap;
  }
  .chart-heading .el-select {
    min-width: 140px;
    max-width: 100%;
  }
}
</style>
