<template>
  <div v-loading="loading" class="targets-preview">
    <div class="targets-preview__head">
      <span class="targets-preview__title">{{ title || $t('OpsInventory.Preview') }}</span>
      <span v-if="loading" class="targets-preview__muted">{{ $t('OpsInventory.Refreshing') }}</span>
      <el-button v-if="refreshable" link type="primary" @click="$emit('refresh')">
        <i class="fa fa-refresh" />
      </el-button>
    </div>
    <slot name="extra" />
    <el-alert v-if="error" :closable="false" :title="error" show-icon type="error" />
    <div v-else-if="!preview" class="targets-preview__muted">{{ emptyText }}</div>
    <template v-else>
      <div class="targets-preview__stats">
        <div class="targets-preview__stat">
          <span class="targets-preview__number">{{ preview.runnable }}</span>
          <span>{{
            preview.preflight ? $t('OpsInventory.Runnable') : $t('OpsInventory.Available')
          }}</span>
        </div>
        <div :class="{ 'is-warn': preview.excluded_count }" class="targets-preview__stat">
          <span class="targets-preview__number">{{ preview.excluded_count }}</span>
          <span>{{ $t('OpsInventory.Excluded') }}</span>
        </div>
        <div class="targets-preview__stat">
          <span class="targets-preview__number">{{ preview.total }}</span>
          <span>{{ $t('OpsInventory.Total') }}</span>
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

      <div v-if="preview.groups?.length" class="targets-preview__section">
        {{ $t('OpsInventory.HostsByGroup') }}
      </div>
      <div v-if="!groupRows.length" class="targets-preview__muted">
        {{ $t('OpsInventory.NoHosts') }}
      </div>
      <div v-for="row in groupRows" :key="row.name || '-'" class="targets-preview__group">
        <div class="targets-preview__group-head" @click="toggle(row.name)">
          <i :class="isOpen(row.name) ? 'fa-caret-down' : 'fa-caret-right'" class="fa" />
          <span class="targets-preview__group-name">
            {{
              row.ungrouped
                ? preview.groups?.length
                  ? $t('OpsInventory.Ungrouped')
                  : $t('Assets')
                : `@${row.name}`
            }}
          </span>
          <span class="targets-preview__badge">{{ row.hosts }}</span>
          <span v-if="row.excluded" class="targets-preview__badge is-warn">
            -{{ row.excluded }}
          </span>
          <span v-if="row.vars.length" :title="row.vars.join(', ')" class="targets-preview__vars">
            {{ row.vars.join(', ') }}
          </span>
        </div>
        <ul v-if="isOpen(row.name)" class="targets-preview__hosts">
          <li v-for="host in hostsOf(row.name).hosts" :key="host.asset_id">
            {{ host.name }} <code v-if="host.account">· {{ host.account }}</code>
            <span v-if="host.address && host.address !== host.name" class="targets-preview__muted">
              {{ host.address }}
            </span>
          </li>
          <li v-if="!row.hosts && !row.excluded" class="targets-preview__muted">
            {{ $t('OpsInventory.NoHosts') }}
          </li>
        </ul>
      </div>

      <template v-if="preview.excluded?.length">
        <div class="targets-preview__section">
          {{ $t('OpsInventory.ExcludedHosts') }}
          <span class="targets-preview__badge is-warn">{{ preview.excluded_count }}</span>
        </div>
        <ul class="targets-preview__excluded">
          <li v-for="host in preview.excluded" :key="host.asset_id">
            <div class="targets-preview__excluded-name">
              {{ host.name }} <code v-if="host.account">· {{ host.account }}</code>
              <span v-for="group in host.groups" :key="group" class="targets-preview__muted">
                @{{ group }}
              </span>
            </div>
            <div class="targets-preview__reason">{{ host.error }}</div>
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
    </template>
  </div>
</template>

<script>
import { previewGroupRows, previewHostsOf } from '@/utils/jms/targets'

// The hosts a target definition selects now (the preview API's response).
export default {
  name: 'TargetsPreview',
  props: {
    preview: { type: Object, default: null },
    loading: { type: Boolean, default: false },
    error: { type: String, default: '' },
    title: { type: String, default: '' },
    emptyText: { type: String, default: '' },
    refreshable: { type: Boolean, default: false }
  },
  emits: ['refresh'],
  data() {
    return { open: {} }
  },
  computed: {
    groupRows() {
      return previewGroupRows(this.preview)
    },
    missingText() {
      const missing = this.preview?.missing || {}
      const count = Object.values(missing).reduce((sum, ids) => sum + (ids?.length || 0), 0)
      return count ? this.$t('OpsInventory.MissingReferences', { count }) : ''
    }
  },
  methods: {
    isOpen(name) {
      return (
        this.open[name || '-'] ??
        (!name && !this.preview?.groups?.length && this.preview?.runnable <= 20)
      )
    },
    toggle(name) {
      this.open = { ...this.open, [name || '-']: !this.isOpen(name) }
    },
    hostsOf(name) {
      return previewHostsOf(this.preview, name)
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

.targets-preview__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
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
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  cursor: pointer;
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
