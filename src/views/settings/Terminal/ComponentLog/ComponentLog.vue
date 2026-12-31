<template>
  <div class="component-logs">
    <SettingsCatalog
      :query="search"
      :groups="groups"
      grouped
      item-key="type"
      :card-min-width="440"
      :card-max-width="600"
      :aria-label="$t('ComponentLogs.Title')"
      :search-placeholder="$t('ComponentLogs.Search')"
      :loading="loading && !entries.length"
      :loading-text="$t('Loading')"
      :empty="failed || (loading && !entries.length)"
      :error="failed ? $t('ComponentLogs.Failed') : ''"
      :retry-label="$t('Retry')"
      search-shortcut
      show-search-icon
      equal-height
      @update:query="searchLogs"
      @retry="refresh"
    >
      <template #heading-actions>
        <LiveLogButton :filters="filters" />
        <DatetimeRangePicker v-bind="range" @date-change="selectDates" />
        <el-button
          class="component-logs__refresh"
          :aria-label="$t('Refresh')"
          v-button-tooltip="$t('Refresh')"
          :loading="loading"
          @click="refresh"
        >
          <template #icon><Icon icon="refresh" aria-hidden="true" /></template>
        </el-button>
      </template>
      <template #item="{ item: card }">
        <SettingsCatalogCard
          class="component-logs__card"
          :title="card.name"
          :heading-level="5"
          :selected="active?.type === card.type"
          clickable
          aria-haspopup="dialog"
          @manage="active = card"
        >
          <template #action-icon
            ><el-icon><FullScreen /></el-icon
          ></template>
          <div class="component-logs__preview">
            <div v-for="entry in card.preview" :key="entry.id" class="component-logs__line">
              <time :datetime="entry.iso" :title="entry.time">{{ entry.time.slice(11, 19) }}</time>
              <LogMessage :text="entry.message" :keyword="appliedSearch" compact />
            </div>
            <span v-if="!card.preview.length" class="component-logs__empty">
              {{ $t('ComponentLogs.NoPreview') }}
            </span>
          </div>
        </SettingsCatalogCard>
      </template>
    </SettingsCatalog>
    <LogDialog
      v-if="active"
      :name="active.name"
      :component-type="active.type"
      :initial-range="range"
      :initial-search="search"
      @close="active = null"
    />
  </div>
</template>

<script>
import DatetimeRangePicker from '@/components/Form/FormFields/DatetimeRangePicker.vue'
import { SettingsCatalog, SettingsCatalogCard } from '@/components/Settings'
import Icon from '@/components/Widgets/Icon/index.vue'
import LiveLogButton from './LiveLogButton.vue'
import LogDialog from './LogDialog.vue'
import LogMessage from './LogMessage.vue'
import { groupComponents } from '../componentGroups'
import { useLogQuery } from './useLogQuery'

const standard = ['core', 'web', 'koko', 'lion', 'chen', 'magnus']
const enterprise = ['razor', 'xrdp', 'nec', 'facelive']

export default {
  name: 'ComponentLog',
  components: {
    DatetimeRangePicker,
    Icon,
    LiveLogButton,
    LogDialog,
    LogMessage,
    SettingsCatalog,
    SettingsCatalogCard
  },
  setup() {
    return useLogQuery()
  },
  data() {
    return { active: null, discovered: new Set() }
  },
  computed: {
    groups() {
      const licensed = this.$store.getters.hasValidLicense
      const types = new Set([...standard, ...(licensed ? enterprise : []), ...this.discovered])
      const cards = Array.from(types, (type) => ({
        type,
        preview: this.entries.filter((entry) => entry.component === type).slice(0, 5)
      }))
      return groupComponents(cards, this.$t)
    }
  },
  watch: {
    entries(entries) {
      // Keep discovered sources available when a later keyword narrows the result.
      for (const { component } of entries) {
        if (!enterprise.includes(component)) this.discovered.add(component)
      }
    }
  },
  activated() {
    this.refresh()
  },
  deactivated() {
    this.active = null
  }
}
</script>

<style lang="scss" scoped>
.component-logs {
  :deep(.settings-catalog__heading-tools) {
    width: 100%;
    flex-wrap: nowrap;
    gap: 10px;
  }

  :deep(.settings-catalog__heading-actions) {
    display: contents;
  }

  :deep(.component-logs__live) {
    order: -2;
    margin-inline-end: auto;
  }

  :deep(.datepicker.el-date-editor) {
    order: -1;
    margin: 0;
    border-radius: var(--list-corner-radius, 4px);
  }

  .component-logs__refresh {
    margin: 0;
    padding: 0;
    width: 32px;
    color: var(--color-text-primary);
    background: transparent;
    border: none;
    border-radius: var(--list-corner-radius, 4px);

    &:hover {
      background: var(--el-fill-color);
    }
  }
}

.component-logs__card {
  min-height: 228px;
}

.component-logs__preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.component-logs__line {
  display: flex;
  gap: 12px;

  time {
    flex: none;
    font-size: 12px;
    line-height: 20px;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }
}

.component-logs__empty {
  margin: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@container settings-catalog (max-width: 760px) {
  .component-logs :deep(.settings-catalog__heading-tools) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;

    .settings-catalog__search {
      grid-column: 1 / 3;
      width: 100%;
    }

    .datepicker.el-date-editor {
      grid-column: 2 / -1;
    }
  }
}

@container settings-catalog (max-width: 375px) {
  .component-logs :deep(.settings-catalog__heading-tools) {
    gap: 8px;

    .settings-catalog__search {
      grid-column: 1;
    }

    .datepicker.el-date-editor {
      grid-row: 1;
      grid-column: 1 / -1;
      width: 100% !important;
      min-width: 0 !important;
      max-width: 100% !important;
    }

    .component-logs__live {
      grid-column: 2;
      grid-row: 2;
    }
  }
}
</style>
