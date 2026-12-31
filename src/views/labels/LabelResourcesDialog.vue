<template>
  <GroupedResourceSelect
    v-if="!current"
    :items="resourceTypes"
    :menu-anchor="trigger"
    :placement="`bottom-${align}`"
    :show-arrow="false"
    :popper-options="menuOptions"
    popper-class="resource-type-menu label-resource-picker"
    @update:model-value="selectResource"
    @close="close"
  >
    <template #empty>
      <el-dropdown-item v-if="failed" @click="load">
        {{ $t('LoadFailed') }} · {{ $t('Retry') }}
      </el-dropdown-item>
      <li v-else class="label-resources__message" role="status">
        {{ loading ? $t('Loading') : $t('NoData') }}
      </li>
    </template>
  </GroupedResourceSelect>
  <Dialog
    v-else
    :visible="true"
    :title="$t('BindResource')"
    :close-on-click-modal="false"
    :close-on-press-escape="canEscape"
    :show-close="!saving"
    :disabled-status="saving"
    class="label-resources-dialog"
    width="680px"
    max-width="680px"
    min-width="320px"
    @update:visible="close"
    @opened="$refs.resourceSelect?.focus()"
  >
    <div class="label-resources">
      <div ref="toolbar" class="label-resources__toolbar jms-form-controls">
        <GroupedResourceSelect
          ref="resourceSelect"
          :items="resourceTypes"
          :model-value="current.id"
          :disabled="busy"
          @update:model-value="selectResource"
          @close="canEscape && close()"
        />
        <el-input
          ref="search"
          class="label-resources__search"
          v-model="current.query"
          :aria-label="$t('Search') + ' · ' + current.name"
          aria-keyshortcuts="T"
          :placeholder="searchPlaceholder"
          :disabled="busy"
          clearable
          @focus="searchFocused = true"
          @blur="searchFocused = false"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
          <template #suffix>
            <kbd v-if="!current.query" aria-hidden="true">T</kbd>
            <template v-if="hasAvailableResources(current)">
              <span class="label-resources__divider" aria-hidden="true" />
              <LabelResourceSearchScope v-model="current.searchSide" :disabled="busy" />
            </template>
          </template>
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
            @search-side="current.searchSide = $event"
            @bulk="applyAll"
            @toggle="toggle(current, $event)"
            @focus-search="$refs.search?.focus()"
          />
        </KeepAlive>
      </div>
      <div v-if="failures.length" class="label-resources__error" role="alert">
        {{ $t('LabelResourceSaveFailed', { types: failures.join(', ') }) }}
      </div>
    </div>
    <template #footer>
      <div class="label-resources__tag">
        <ILabel :label="label" />
      </div>
      <el-button class="dialog-cancel-action" :disabled="saving" @click="close">
        {{ $t('Cancel') }}
      </el-button>
      <el-button
        type="primary"
        :loading="saving"
        :aria-label="saving ? $t('Processing') + ' · ' + savingType : undefined"
        :disabled="!!batch"
        @click="confirm"
      >
        {{ $t('Confirm') }}
      </el-button>
    </template>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'
import GroupedResourceSelect from '@/components/Form/FormFields/GroupedResourceSelect.vue'
import ILabel from '@/components/Widgets/ILabel'
import { filterPopperOptions } from '@/components/Table/actionMenu'
import { searchScope } from '@/components/Table/searchScope'
import { fieldIcon } from '@/components/Table/TagSearch/fieldIcon'
import { searchFieldHint } from '@/utils/vue/searchFieldHint.js'
import {
  changed,
  hasAvailableResources,
  readGroups,
  resetBulk,
  saveGroup,
  selectedCount,
  stageAll,
  toggleResource
} from './resourceBindings'
import LabelResourceGroup from './LabelResourceGroup.vue'
import LabelResourceSearchScope from './LabelResourceSearchScope.vue'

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
  components: {
    Dialog,
    ILabel,
    LabelResourceGroup,
    GroupedResourceSelect,
    LabelResourceSearchScope
  },
  props: {
    label: { type: Object, required: true },
    trigger: { type: HTMLElement, required: true },
    align: { type: String, required: true },
    editable: Boolean
  },
  emits: ['close', 'updated'],
  data() {
    return {
      groups: [],
      current: null,
      searchFocused: false,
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
    menuOptions() {
      return filterPopperOptions({ fallbackPlacements: [`top-${this.align}`] })
    },
    busy() {
      return this.saving || !!this.batch
    },
    changedGroups() {
      return this.groups.filter(changed)
    },
    canEscape() {
      return !this.busy && !this.changedGroups.length
    },
    searchPlaceholder() {
      if (!this.searchFocused || !this.current) return this.$t('Search')
      const fields = [this.$t('Name')]
      const { model } = this.current
      if (model === 'asset') fields.push(this.$t('Address'))
      if (model === 'user' || model === 'accounttemplate') fields.push(this.$t('Username'))
      if (model === 'account') fields.push(this.$t('AssetName'))
      return searchFieldHint(fields)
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
    document.addEventListener('keydown', this.onKeydown)
    this.load()
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.onKeydown)
    this.controller.abort()
  },
  methods: {
    hasAvailableResources,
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
      } catch {
        this.failed = true
      } finally {
        this.loading = false
      }
    },
    close() {
      if (this.saving) return
      if (this.refresh) this.$emit('updated')
      this.$emit('close')
    },
    onKeydown(event) {
      // The picker can still be opening, before Element Plus moves focus into it.
      if (!this.current) {
        if (event.key === 'Escape' && !event.isComposing) {
          event.preventDefault()
          this.close()
          this.trigger.focus({ preventScroll: true })
        }
        return
      }
      if (
        event.key?.toLowerCase() !== 't' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        this.busy
      ) {
        return
      }
      const toolbar = this.$refs.toolbar
      if (!isVisible(toolbar)) return
      // The non-editable resource selector receives focus when the dialog opens.
      if (
        !canUseSearchShortcut(event, {
          owner: toolbar,
          allowInput: toolbar.querySelector('.resource-type-select:not(.is-open) input'),
          popover: '.resource-type-menu, .resource-search-scope-menu'
        })
      ) {
        return
      }
      event.preventDefault()
      this.$refs.search.focus()
    },
    selectResource(id) {
      if (!this.current) this.trigger.focus({ preventScroll: true })
      this.current = this.groups.find((group) => group.id === id)
    },
    toggle(group, { item, wasSelected }) {
      if (!this.busy) toggleResource(group, item, wasSelected)
    },
    async applyAll(action) {
      if (this.busy) return
      if (this.current.beforeBulk?.select === action.select) return resetBulk(this.current)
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
      const dirty = this.changedGroups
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
.el-dialog.dialog.label-resources-dialog {
  container: resource-dialog / size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  --available-height: var(--dialog-visible-height, 100dvh);
  height: clamp(300px, var(--available-height) - 32px, 630px);
  max-height: max(260px, var(--available-height));

  // Keep a small outside margin when even the minimum width would not fit.
  @media (max-width: 352px) {
    max-width: min(320px, 100vw - 16px);
  }

  .el-dialog__body {
    padding: 16px 22px 18px;
    @media (max-width: 460px) {
      padding-inline: 16px;
    }
    > div {
      height: 100%;
    }
  }
  .el-dialog__footer {
    padding-inline: 22px !important;
  }
  @container resource-dialog (height < 440px) {
    .el-dialog__header,
    .el-dialog__footer {
      padding-block: 9px !important;
    }
    .el-dialog__body {
      padding-block: 10px;
    }
  }
  @container resource-dialog (height < 300px) {
    .el-dialog__header,
    .el-dialog__footer {
      padding-block: 5px !important;
    }
    .el-dialog__body {
      padding-block: 5px;
    }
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
  .el-dialog.dialog.label-resources-dialog {
    .el-dialog__footer {
      padding-inline: 16px !important;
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
@use '@/styles/mixin';

.label-resources {
  --resource-column-gap: 16px;
  // Let the collapsed handle sit outside the list without moving the toolbar.
  margin-inline: calc(-1 * var(--resource-column-gap));
  padding-inline: var(--resource-column-gap);
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;
  gap: 12px;

  @media (max-width: 460px) {
    --resource-column-gap: 14px;
  }

  &__toolbar {
    display: grid;
    flex: none;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--resource-column-gap);

    :deep(.el-select__prefix),
    :deep(.el-input__prefix) {
      color: var(--el-text-color-regular);
      font-size: 14px;
    }
  }

  &__search {
    kbd {
      @include mixin.search-shortcut-key;
    }

    &:focus-within kbd {
      display: none;
    }

    :deep(.el-input__clear) {
      order: -1;
    }
  }

  &__divider {
    @include mixin.search-action-divider;
    margin-inline: 8px 5px;
  }

  @container resource-dialog (width < 400px) {
    &__search {
      --jms-input-padding-inline: 7px;

      :deep(.el-input__prefix-inner > :last-child) {
        margin-inline-end: 4px;
      }

      :deep(.el-input__suffix-inner > :first-child) {
        margin-inline-start: 4px;
      }
    }

    &__divider {
      margin-inline: 4px 3px;
    }
  }

  &__tag {
    display: flex;
    flex: 1;
    min-width: 0;
    margin-inline-end: 12px;
    --label-max-width: 100%;
  }

  &__message {
    display: flex;
    min-height: 32px;
    font-size: 12px;
    justify-content: center;
    align-items: center;
    gap: 6px;
    color: var(--el-text-color-secondary);
  }
  &__panel {
    flex: 1;
    min-height: 120px;
  }
  &__error {
    color: var(--el-color-danger);
    font-size: 12px;
  }
}
</style>
