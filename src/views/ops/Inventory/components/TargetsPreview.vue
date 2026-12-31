<template>
  <div v-loading="loading" class="targets-preview" :class="{ 'is-compact': compact }">
    <div v-if="!hostTab" class="targets-preview__head">
      <button
        v-if="compact && preview && !error"
        type="button"
        class="targets-preview__toggle"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <span class="targets-preview__summary">
          <span class="targets-preview__title">
            {{ title || $t('OpsInventory.Preview') }}
          </span>
          <span
            v-for="stat in stats"
            :key="stat.label"
            class="targets-preview__inline-stat"
            :class="{ 'is-warn': stat.warn }"
          >
            {{ stat.label }} <strong>{{ stat.value }}</strong>
          </span>
          <span v-if="preview.conflicts?.length" class="targets-preview__inline-stat is-warn">
            {{ $t('OpsInventory.VarConflicts') }} <strong>{{ preview.conflicts.length }}</strong>
          </span>
        </span>
        <SettingsExpandIcon :expanded="expanded" />
      </button>
      <span v-else class="targets-preview__title">{{ title || $t('OpsInventory.Preview') }}</span>
      <span v-if="loading" class="targets-preview__muted">{{ $t('OpsInventory.Refreshing') }}</span>
      <el-button
        v-if="refreshable"
        link
        type="primary"
        icon="Refresh"
        :aria-label="$t('Refresh')"
        @click="$emit('refresh')"
      />
    </div>
    <slot name="extra" />
    <el-alert v-if="error" :closable="false" :title="error" show-icon type="error" />
    <div v-else-if="!preview" class="targets-preview__muted">{{ emptyText }}</div>
    <template v-else>
      <el-alert
        v-if="preview.required_error"
        class="targets-preview__notice"
        :closable="false"
        :title="preview.required_error"
        type="error"
        show-icon
      />
      <div v-if="!hostTab && !compact && showStats" class="targets-preview__stats">
        <div
          v-for="stat in stats"
          :key="stat.label"
          :class="{ 'is-warn': stat.warn }"
          class="targets-preview__stat"
        >
          <span class="targets-preview__number">{{ stat.value }}</span>
          <span>{{ stat.label }}</span>
        </div>
      </div>
      <el-alert
        v-if="preview.truncated"
        :closable="false"
        :title="$t('OpsInventory.PreviewTruncated')"
        class="targets-preview__notice"
        type="warning"
      />
      <div v-if="missingText" class="targets-preview__missing">
        <i class="fa fa-exclamation-circle" /> {{ missingText }}
      </div>

      <div v-if="!compact || expanded" class="targets-preview__details">
        <div v-if="!hostTab && preview.groups?.length" class="targets-preview__section">
          {{ $t('OpsInventory.HostsByGroup') }}
        </div>
        <div
          v-if="hostTab ? !preview[hostTab]?.length : !groupRows.length && !preview.excluded_count"
          class="targets-preview__muted"
        >
          {{ $t('OpsInventory.NoHosts') }}
        </div>
        <div v-for="row in groupRows" :key="row.name || '-'" class="targets-preview__group">
          <slot name="group-prefix" :row="row" />
          <button
            v-if="!hostTab || preview.groups?.length"
            type="button"
            class="targets-preview__group-head"
            :aria-expanded="isOpen(row.name)"
            @click="toggle(row.name)"
          >
            <span class="targets-preview__group-name">
              {{
                row.ungrouped
                  ? preview.groups?.length
                    ? $t('OpsInventory.Ungrouped')
                    : $t(preview.preflight ? 'OpsInventory.Runnable' : 'Assets')
                  : `@${row.name}`
              }}
            </span>
            <span class="targets-preview__badge">{{ row.hosts }}</span>
            <span
              v-if="row.excluded && (!preview.preflight || (row.name && !$slots.host))"
              class="targets-preview__badge is-warn"
            >
              -{{ row.excluded }}
            </span>
            <span v-if="row.vars.length" :title="row.vars.join(', ')" class="targets-preview__vars">
              {{ row.vars.join(', ') }}
            </span>
            <SettingsExpandIcon :expanded="isOpen(row.name)" />
          </button>
          <ul v-if="isOpen(row.name)" class="targets-preview__hosts">
            <li v-for="host in row.members.hosts" :key="host.asset_id">
              <slot name="host" :host="host" :source="host.sources?.length ? sourceText(host) : ''">
                {{ host.name }} <code v-if="host.account">· {{ host.account }}</code>
                <span
                  v-if="host.address && host.address !== host.name"
                  class="targets-preview__muted"
                >
                  · {{ host.address }}
                </span>
                <span v-if="host.sources?.length" class="targets-preview__muted">
                  · {{ sourceText(host) }}</span
                >
                <strong v-if="host.required" class="targets-preview__required">{{
                  $t('OpsInventory.RequiredAsset')
                }}</strong>
              </slot>
            </li>
            <li
              v-for="host in row.name && !$slots.host ? row.members.excluded : []"
              :key="'excluded-' + host.asset_id"
              class="targets-preview__reason"
            >
              {{ host.name }} <code v-if="host.account">· {{ host.account }}</code> ·
              {{ host.error }}
            </li>
            <li v-if="!row.hosts && !row.excluded" class="targets-preview__muted">
              {{ $t('OpsInventory.NoHosts') }}
            </li>
          </ul>
        </div>

        <template v-if="hostTab !== 'hosts' && preview.excluded?.length">
          <div v-if="!hostTab" class="targets-preview__section">
            {{ $t('OpsInventory.ExcludedHosts') }}
            <span class="targets-preview__badge is-warn">{{ preview.excluded_count }}</span>
          </div>
          <ul class="targets-preview__excluded">
            <li v-for="host in preview.excluded" :key="host.asset_id">
              <div class="targets-preview__excluded-name">
                <slot
                  name="host"
                  :excluded="true"
                  :host="host"
                  :source="host.sources?.length ? sourceText(host) : ''"
                >
                  {{ host.name }} <code v-if="host.account">· {{ host.account }}</code>
                  <span v-if="host.sources?.length" class="targets-preview__muted">
                    · {{ sourceText(host) }}</span
                  >
                  <strong v-if="host.required" class="targets-preview__required">{{
                    $t('OpsInventory.RequiredAsset')
                  }}</strong>
                </slot>
                <template v-if="!hostTab">
                  <span v-for="group in host.groups" :key="group" class="targets-preview__muted">
                    @{{ group }}
                  </span>
                </template>
              </div>
              <div v-if="!hostTab" class="targets-preview__reason">{{ host.error }}</div>
            </li>
          </ul>
        </template>

        <template v-if="preview.conflicts?.length">
          <div class="targets-preview__section">{{ $t('OpsInventory.VarConflicts') }}</div>
          <ul class="targets-preview__conflicts">
            <li v-for="item in preview.conflicts" :key="`${item.var}-${item.groups.join()}`">
              {{
                $t('OpsInventory.ConflictText', {
                  var: item.var,
                  groups: item.groups.map((name) => `@${name}`).join(', '),
                  winner: `@${item.winner}`,
                  count: item.hosts
                })
              }}
            </li>
          </ul>
        </template>
        <div v-if="preview.vars?.length" class="targets-preview__global">
          {{ $t('OpsInventory.GlobalVars') }}: {{ preview.vars.join(', ') }}
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import SettingsExpandIcon from '@/components/Settings/SettingsExpandIcon.vue'
import { previewGroupRows, previewHostsOf } from '@/utils/jms/targets'

// The hosts a target definition selects now (the preview API's response).
export default {
  name: 'TargetsPreview',
  components: { SettingsExpandIcon },
  props: {
    compact: Boolean,
    hostTab: { type: String, default: '' },
    showStats: { type: Boolean, default: true },
    preview: { type: Object, default: null },
    loading: { type: Boolean, default: false },
    error: { type: String, default: '' },
    title: { type: String, default: '' },
    emptyText: { type: String, default: '' },
    refreshable: { type: Boolean, default: false }
  },
  emits: ['refresh'],
  data() {
    return { open: {}, expanded: false }
  },
  computed: {
    stats() {
      const { preflight, runnable, excluded_count, total } = this.preview
      return [
        {
          label: preflight ? this.$t('OpsInventory.Runnable') : this.$t('OpsInventory.Available'),
          value: runnable
        },
        { label: this.$t('OpsInventory.Excluded'), value: excluded_count, warn: !!excluded_count },
        { label: this.$t('OpsInventory.Total'), value: total }
      ]
    },
    groupRows() {
      if (this.hostTab === 'excluded') return []
      return previewGroupRows(this.preview).map((row) => ({
        ...row,
        members: this.isOpen(row.name) ? previewHostsOf(this.preview, row.name) : null
      }))
    },
    missingText() {
      const missing = this.preview?.missing || {}
      const count = Object.values(missing).reduce((sum, ids) => sum + (ids?.length || 0), 0)
      return count ? this.$t('OpsInventory.MissingReferences', { count }) : ''
    }
  },
  watch: {
    'preview.target_group'() {
      this.open = {}
    }
  },
  methods: {
    sourceText(host) {
      const labels = {
        assets: this.$t('OpsInventory.FixedAsset'),
        nodes: this.$t('Nodes'),
        labels: this.$t('Tags'),
        selector: this.$t('OpsInventory.AdvancedFilter')
      }
      return host.sources.map((kind) => labels[kind]).join(' / ')
    },
    isOpen(name) {
      if (this.hostTab && !this.preview.groups?.length) return true
      return (
        this.open[`@${name}`] ??
        (name
          ? name === this.preview?.target_group
          : !this.preview?.groups?.length && this.preview?.runnable <= 20)
      )
    },
    toggle(name) {
      this.open[`@${name}`] = !this.isOpen(name)
    }
  }
}
</script>

<style lang="scss" scoped>
.targets-preview {
  min-height: 80px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  font-size: 13px;
}

.targets-preview__required {
  margin-left: 6px;
  color: var(--el-color-primary);
}
.targets-preview__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.targets-preview.is-compact {
  min-height: 0;
  padding: 6px 12px;
  border-radius: var(--list-corner-radius, 4px);

  .targets-preview__head {
    margin-bottom: 0;
  }
  .targets-preview__details {
    margin-top: 6px;
    border-top: 1px solid var(--el-border-color-lighter);
    max-height: min(240px, 35vh);
    overflow: auto;
    overflow-wrap: anywhere;
  }
}

.targets-preview__toggle,
.targets-preview__group-head {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 8px;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  color: inherit;
  font: inherit;
  text-align: start;
  .settings-expand-icon {
    margin-inline-start: auto;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
  &:hover .targets-preview__title,
  &:hover .targets-preview__group-name,
  &:hover .settings-expand-icon {
    color: var(--el-color-primary);
  }
}
.targets-preview__toggle {
  flex: 1;
}
.targets-preview__summary {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  .targets-preview__title {
    white-space: nowrap;
  }
}

.targets-preview__inline-stat {
  white-space: nowrap;
  font-size: 12px;
  color: var(--el-text-color-regular);
  strong {
    color: var(--el-text-color-primary);
  }
  &.is-warn strong {
    color: var(--el-color-warning);
  }
}

.targets-preview__title {
  flex: 1;
  font-weight: 600;
}

.targets-preview__muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.targets-preview__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}

.targets-preview__stat {
  display: flex;
  flex-direction: column;
  padding: 6px 8px;
  border-radius: 4px;
  background: var(--el-bg-color);
  color: var(--el-text-color-secondary);
  font-size: 12px;

  &.is-warn .targets-preview__number {
    color: var(--el-color-warning);
  }
}

.targets-preview__number {
  color: var(--el-text-color-primary);
  font-size: 20px;
  font-weight: 600;
  line-height: 26px;
}

.targets-preview__notice {
  margin-bottom: 8px;
}

.targets-preview__missing {
  margin-bottom: 8px;
  color: var(--el-color-warning);
  font-size: 12px;
}

.targets-preview__section {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0 6px;
  color: var(--el-text-color-regular);
  font-weight: 600;
}

.targets-preview__group-head {
  width: 100%;
  padding: 4px 0;
  overflow-wrap: anywhere;
}

.targets-preview__group-name {
  font-family: var(--el-font-family-mono, Menlo, Consolas, monospace);
}

.targets-preview__badge {
  padding: 0 6px;
  border-radius: 8px;
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
  font-size: 12px;

  &.is-warn {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
  }
}

.targets-preview__vars {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.targets-preview__hosts,
.targets-preview__excluded,
.targets-preview__conflicts {
  margin: 0 0 4px;
  padding-left: 20px;
  line-height: 22px;
}

.targets-preview__hosts .is-excluded {
  color: var(--el-text-color-secondary);
  text-decoration: line-through;
}

.targets-preview__excluded li {
  margin-bottom: 4px;
}

.targets-preview__reason {
  color: var(--el-color-warning-dark-2, var(--el-color-warning));
  font-size: 12px;
  line-height: 18px;
  text-decoration: none;
  display: inline-block;
}

.targets-preview__global {
  margin-top: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
