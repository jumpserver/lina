<template>
  <Dialog
    :visible="true"
    :title="$t('BindResource')"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    :disabled-status="saving"
    class="label-resources-dialog"
    width="580px"
    max-width="580px"
    top="min(8vh, 82px)"
    @update:visible="close"
    @opened="onOpened"
  >
    <template #header="{ titleId, titleClass }">
      <div class="label-resources__heading">
        <h2 :id="titleId" :class="titleClass">{{ $t('BindResource') }}</h2>
        <ILabel :label="label" />
      </div>
    </template>
    <div class="label-resources">
      <div
        v-if="loading || failed || !groups.length"
        class="label-resources__message"
        role="status"
      >
        <template v-if="failed">
          {{ $t('LoadFailed') }}
          <el-button link @click="load">{{ $t('Retry') }}</el-button>
        </template>
        <template v-else>{{ loading ? $t('Loading') : $t('NoData') }}</template>
      </div>
      <template v-else-if="current">
        <div class="label-resources__toolbar">
          <GroupedResourceSelect
            ref="resourceSelect"
            :items="resourceTypes"
            :model-value="current.id"
            :disabled="busy"
            @update:model-value="selectResource"
          />
          <el-input
            ref="search"
            v-model="current.query"
            :aria-label="$t('Search') + ' · ' + current.name"
            :placeholder="$t('Search')"
            :disabled="busy"
            clearable
          >
            <template #prefix
              ><el-icon><Search /></el-icon
            ></template>
          </el-input>
        </div>
        <div class="label-resources__panel">
          <KeepAlive>
            <LabelResourceGroup
              :key="current.id"
              :group="current"
              :label-id="label.id"
              :disabled="busy"
              :batch="batch"
              @bulk="applyAll"
              @toggle="toggle(current, $event)"
              @focus-search="$refs.search?.focus()"
            />
          </KeepAlive>
        </div>
      </template>
      <div v-if="failures.length" class="label-resources__error" role="alert">
        {{ $t('LabelResourceSaveFailed', { types: failures.join(', ') }) }}
      </div>
    </div>
    <template #footer>
      <div
        v-if="saving || editSummary || current?.beforeBulk"
        class="label-resources__summary"
        role="status"
      >
        <span v-if="saving">{{ $t('Processing') }} · {{ savingType }}</span>
        <template v-else>
          <span v-button-tooltip.overflow.verbatim="editSummary" class="label-resources__detail">
            {{ editSummary }}
          </span>
          <span
            v-button-tooltip.verbatim="editSummary"
            class="label-resources__compact"
            :aria-label="editSummary"
          >
            {{ compactSummary }}
          </span>
          <el-button v-if="current.beforeBulk" link :disabled="busy" @click="resetBulk(current)">
            {{ $t('Reset') }}
          </el-button>
        </template>
      </div>
      <el-button class="dialog-cancel-action" :disabled="saving" @click="close">
        {{ $t('Cancel') }}
      </el-button>
      <el-button
        type="primary"
        :loading="saving"
        :disabled="loading || failed || !!batch"
        @click="confirm"
      >
        {{ $t('Confirm') }}
      </el-button>
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import GroupedResourceSelect from '@/components/Form/FormFields/GroupedResourceSelect.vue'
import ILabel from '@/components/Widgets/ILabel'
import { searchScope } from '@/components/Table/searchScope'
import { fieldIcon } from '@/components/Table/TagSearch/fieldIcon'
import {
  changed,
  readGroups,
  resetBulk,
  saveGroup,
  selectedCount,
  stageAll,
  toggleResource
} from './resourceBindings'
import LabelResourceGroup from './LabelResourceGroup.vue'

// Use the same category as the console even when a type's own list
// lives in Settings (platforms) or is hidden by the current role.
const menuSections = {
  users: 'MenuUsers',
  assets: 'MenuAssets',
  accounts: 'MenuAccounts',
  perms: 'MenuPermissions'
}

const listRoutes = {
  user: 'UserList',
  usergroup: 'UserGroupList',
  asset: 'AssetList',
  platform: 'PlatformList',
  zone: 'ZoneList',
  account: 'AssetAccountList',
  accounttemplate: 'AccountTemplateList',
  assetpermission: 'AssetPermissionList'
}

export default {
  name: 'LabelResourcesDialog',
  components: { Dialog, ILabel, LabelResourceGroup, GroupedResourceSelect },
  props: {
    label: { type: Object, required: true },
    editable: Boolean
  },
  emits: ['close', 'updated'],
  data() {
    return {
      groups: [],
      current: null,
      opened: false,
      loading: false,
      saving: false,
      savingType: '',
      batch: null,
      failed: false,
      failures: [],
      refresh: false
    }
  },
  computed: {
    busy() {
      return this.saving || !!this.batch
    },
    editSummary() {
      if (!this.current) return ''
      const { include, exclude } = this.current
      const changes = []
      if (include.size) changes.push(this.$t('Add') + ' ' + include.size)
      if (exclude.size) changes.push(this.$t('Remove') + ' ' + exclude.size)
      return changes.join(' · ')
    },
    compactSummary() {
      const { include, exclude } = this.current
      return [include.size && '+' + include.size, exclude.size && '−' + exclude.size]
        .filter(Boolean)
        .join(' ')
    },
    resourceTypes() {
      return this.groups.map((group) => ({
        id: group.id,
        label: group.name,
        icon: group.icon,
        section: group.section,
        count: selectedCount(group),
        failed: this.failures.includes(group.name)
      }))
    },
    scope() {
      return searchScope(this.$route, this.$store.getters)
    }
  },
  watch: {
    scope() {
      this.$emit('close')
    }
  },
  mounted() {
    this.controller = new AbortController()
    this.load()
  },
  beforeUnmount() {
    this.controller.abort()
  },
  methods: {
    resetBulk,
    decorateType(group) {
      const name = listRoutes[group.model]
      const route = name && this.$router.hasRoute(name) ? this.$router.resolve({ name }) : null
      const section = menuSections[group.app]
      group.section = section ? this.$t(section) : group.section || this.$t('MenuMore')
      group.icon = route?.meta.icon || (group.model ? fieldIcon({ value: group.model }) : 'nav-tag')
    },
    async load() {
      this.loading = true
      this.failed = false
      const permissions = {
        has: (perm) => this.$hasPerm(perm),
        editable: this.editable,
        canDelete:
          !this.$store.getters.currentOrgIsRoot &&
          this.$hasPerm(['labels.view_labeledresource', 'labels.delete_labeledresource'])
      }
      try {
        this.groups = await readGroups(
          this.$axios,
          this.label.id,
          permissions,
          this.controller.signal
        )
        for (const group of this.groups) this.decorateType(group)
        this.current = this.groups.find((group) => group.total) || this.groups[0]
      } catch {
        this.failed = true
      } finally {
        this.loading = false
        if (this.opened && this.current) this.$nextTick(() => this.$refs.resourceSelect?.focus())
      }
    },
    close() {
      if (this.saving) return
      if (this.refresh) this.$emit('updated')
      this.$emit('close')
    },
    onOpened() {
      this.opened = true
      this.$refs.resourceSelect?.focus()
    },
    selectResource(id) {
      this.current = this.groups.find((group) => group.id === id)
    },
    toggle(group, { item, wasSelected }) {
      if (!this.busy) toggleResource(group, item, wasSelected)
    },
    async applyAll(action) {
      if (this.busy) return
      const { signal } = this.controller
      this.batch = action.select ? 'select' : 'clear'
      try {
        await stageAll(this.$axios, this.label.id, this.current, action, signal)
      } catch {
        if (!signal.aborted) {
          this.current.revision++
          this.$message.error(this.$t('LoadFailed'))
        }
      } finally {
        this.batch = null
      }
    },
    async confirm() {
      if (this.busy || this.loading || this.failed) return
      const dirty = this.groups.filter(changed)
      if (!dirty.length) return this.close()
      this.saving = true
      this.failures = []
      const { signal } = this.controller
      // The API commits one type at a time. Keep successful baselines when
      // a sibling fails, and leave the dialog open for a targeted retry.
      for (const group of dirty) {
        if (signal.aborted) return
        this.savingType = group.name
        try {
          await saveGroup(this.$axios, this.label.id, group, signal)
        } catch {
          this.failures.push(group.name)
        }
        this.refresh = true
      }
      if (signal.aborted) return
      this.saving = false
      if (this.failures.length) {
        // Already committed batches may have moved rows on either side.
        for (const group of dirty) group.revision++
        this.current = dirty.find((group) => this.failures.includes(group.name))
        return
      }
      this.$message.success(this.$t('BindSuccess'))
      this.close()
    }
  }
}
</script>

<style lang="scss">
.el-dialog.label-resources-dialog .el-dialog__body {
  padding: 16px 22px 18px;
  @media (max-width: 460px) {
    padding-inline: 12px;
  }
}
.el-dialog.label-resources-dialog .dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  min-width: 0;
}
@media (max-width: 460px) {
  .el-dialog.label-resources-dialog {
    .el-dialog__footer {
      padding-inline: 12px !important;
    }
    .dialog-footer > .el-button {
      padding-inline: 7px;
      & + .el-button {
        margin-inline-start: 6px;
      }
    }
  }
}
</style>

<style scoped lang="scss">
.label-resources {
  display: flex;
  flex-direction: column;
  height: clamp(180px, var(--dialog-visible-height, 100dvh) * 0.88 - 150px, 405px);
  overflow: auto;
  gap: 12px;

  &__toolbar {
    display: grid;
    flex: none;
    grid-template-columns: clamp(108px, 32%, 166px) minmax(0, 1fr);
    border: 1px solid var(--el-border-color);
    border-radius: var(--list-corner-radius, 4px);
    overflow: hidden;

    &:hover {
      border-color: var(--el-border-color-hover);
    }

    &:has(.el-input__wrapper.is-focus) {
      border-color: var(--el-color-primary);
    }

    :deep(.el-select__wrapper),
    :deep(.el-input__wrapper) {
      min-height: 30px;
      padding: 0 10px;
      border-radius: 0;
      box-shadow: none;
      font-size: 13px;
    }

    :deep(.el-select__wrapper) {
      gap: 8px;
      border-inline-end: 1px solid var(--el-border-color);
      background: var(--el-fill-color-light);
      &:hover,
      &.is-focused {
        background: var(--el-fill-color);
      }
    }

    :deep(.el-select__placeholder) {
      color: var(--el-text-color-primary);
    }

    :deep(.el-select__prefix),
    :deep(.el-input__prefix) {
      color: var(--el-text-color-regular);
      font-size: 14px;
    }
  }

  &__heading {
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 10px;
    padding-inline-end: 34px;

    h2 {
      flex: none;
      max-width: calc(100% - 86px);
      margin: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .resource-label {
      --label-max-width: 100%;
    }
  }
  &__message {
    flex: 1;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
    color: var(--el-text-color-secondary);
  }
  &__panel {
    flex: 1;
    min-height: 208px;
    overflow: auto;
    overscroll-behavior: contain;
  }
  &__error {
    color: var(--el-color-danger);
    font-size: 12px;
  }
  &__summary {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin-inline-end: auto;
    padding-inline-end: 8px;
    font-size: 12px;
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;

    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .el-button {
      padding: 0;
      font-size: inherit;
      color: var(--el-color-primary);
    }
  }
  &__compact {
    display: none;
  }
  @media (max-width: 460px) {
    &__compact {
      display: inline;
    }
    &__detail {
      display: none;
    }
  }
}
</style>
