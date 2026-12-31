<template>
  <Page :hide-heading="!fileOnly">
    <el-alert
      v-if="!perms.quickRun"
      type="warning"
      :closable="false"
      :title="$t('OpsWorkspace.QuickRunNotAllowed')"
      show-icon
    />
    <div v-if="mode" class="quick-run">
      <aside
        class="targets"
        :aria-label="$t('OpsInventory.ExecutionTargets')"
        :inert="busy || matching"
      >
        <QuickAssetList
          v-if="!fileOnly"
          v-model="rows"
          :action="upload ? 'upload' : 'execute'"
          :disabled="busy || !perms.quickRun"
          :inventory="usingInventory ? inventorySelection : null"
          @direct="clearInventory"
          @resolving="matching = $event"
        >
          <QuickInventoryPicker
            v-if="canUseInventory"
            :empty="!usingInventory && !rows.length"
            :inventory-id="inventorySelection.inventoryId"
            :module="module"
            :upload="upload"
            :disabled="busy"
            @change="inventorySelection = $event"
          />
        </QuickAssetList>
        <div v-else class="direct-assets">
          <div class="asset-list">
            <SelectJobAssetDialog
              sidebar
              :disabled="busy"
              base-url="/api/v1/perms/users/self/assets/?category__in!=database,web"
              :default-page-size="50"
              @change="setTargets"
            />
          </div>
          <div class="account-settings jms-form-controls">
            <label for="quick-account">{{ $t('OpsInventory.ExecutionAccount') }}</label>
            <el-autocomplete
              id="quick-account"
              :key="selectionId"
              v-model="runas"
              :disabled="busy"
              :fetch-suggestions="suggestAccounts"
              :aria-description="$t('RunasHelpText')"
              :placeholder="$t('EnterRunUser')"
              clearable
            >
              <template #default="{ item }">
                <div class="account-option">
                  <span>{{ item.value }}</span>
                  <small>{{ $t('OpsInventory.AssetsCount', { count: item.total }) }}</small>
                </div>
              </template>
            </el-autocomplete>
            <div class="fallback-label">
              <label for="quick-policy">{{ $t('OpsInventory.WhenUnmatched') }}</label>
              <el-tooltip :content="$t('RunasPolicyHelpText')" placement="top">
                <el-icon tabindex="0" :aria-label="$t('RunasPolicyHelpText')"
                  ><InfoFilled
                /></el-icon>
              </el-tooltip>
            </div>
            <el-select
              id="quick-policy"
              v-model="runasPolicy"
              :aria-label="$t('RunasPolicy')"
              :disabled="busy"
            >
              <el-option value="skip" :label="$t('Skip')" />
              <el-option value="privileged_first" :label="$t('PrivilegedFirst')" />
              <el-option value="privileged_only" :label="$t('PrivilegedOnly')" />
            </el-select>
          </div>
        </div>
      </aside>
      <main class="quick-main">
        <SegmentedControl
          v-if="canCommand && canUpload"
          :model-value="mode"
          :aria-label="$t('Type')"
          :disabled="busy || matching"
          :options="[
            { value: 'command', label: $t('Command') },
            { value: 'file', label: $t('FileTransfer') }
          ]"
          @change="switchMode"
        />
        <el-alert v-if="warning" type="warning" :title="warning" show-icon @close="warning = ''" />
        <keep-alive>
          <component
            :is="mode"
            :targets="targets"
            :request-config="requestConfig"
            :workspace-perms="perms"
            v-bind="fileOnly ? { runas, runasPolicy } : {}"
            :matching="matching"
            @busy="busy = $event"
            @module="module = $event"
          />
        </keep-alive>
      </main>
    </div>
  </Page>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import { Page } from '@/layout/components'
import SelectJobAssetDialog from '../Adhoc/components/SelectJobAssetDialog.vue'
import QuickAssetList from './QuickAssetList.vue'
import SegmentedControl from '@/components/Common/SegmentedControl'
import {
  accountHints,
  checkTargets,
  inventoryTargets,
  quickRequest,
  quickRunConfig
} from './targets'

export default {
  name: 'OpsQuickRun',
  components: {
    Page,
    SegmentedControl,
    QuickAssetList,
    QuickInventoryPicker: defineAsyncComponent(() => import('./QuickInventoryPicker.vue')),
    SelectJobAssetDialog,
    command: defineAsyncComponent(() => import('../Adhoc/QuickJob.vue')),
    file: defineAsyncComponent(() => import('../File/index.vue'))
  },
  props: { fileOnly: Boolean },
  data() {
    return {
      requested: this.$route.query.tab,
      requestConfig: quickRunConfig(this.$route, this.$store.getters),
      busy: false,
      matching: false,
      rows: [],
      runas: '',
      runasPolicy: 'skip',
      module: 'shell',
      selectionId: 0,
      fileTargets: { assets: [], nodes: [], inheritedIds: new Set() },
      inventorySelection: inventoryTargets(''),
      warning: '',
      hintId: 0,
      checkId: 0
    }
  },
  computed: {
    perms() {
      return this.$store.getters[
        this.fileOnly ? 'opsWorkspace/personalPerms' : 'opsWorkspace/perms'
      ]
    },
    canUseInventory() {
      return !this.fileOnly && this.perms.quickRun && this.$hasPerm('ops.view_inventory')
    },
    usingInventory() {
      return this.canUseInventory && !!this.inventorySelection.inventoryId
    },
    targets() {
      if (this.usingInventory) return this.inventorySelection
      if (this.fileOnly) return this.fileTargets
      const selected = this.rows.filter((row) => row.checked)
      const accounts = new Map(selected.map((row) => [row.id, row.account]))
      return {
        assets: [...accounts.keys()],
        nodes: [],
        inheritedIds: new Set(),
        accounts,
        missingAccounts: selected.some((row) => !row.account),
        assetNames: new Map(selected.map((row) => [row.id, row.name]))
      }
    },
    canCommand() {
      return (
        !this.fileOnly &&
        this.$hasPerm(['ops.view_jobtemplate', 'ops.add_jobtemplate', 'ops.add_jobexecution'])
      )
    },
    canUpload() {
      return this.$hasPerm('rbac.view_filemanager')
    },
    mode() {
      if (this.canUpload && (this.requested === 'file' || !this.canCommand)) return 'file'
      return this.canCommand ? 'command' : ''
    },
    upload() {
      return this.mode === 'file'
    },
    request() {
      if (this.usingInventory || this.fileOnly) return null
      return quickRequest(this.targets, '', 'skip', this.module, this.upload)
    }
  },
  watch: {
    request() {
      this.checkId++
      this.warning = ''
    },
    canUseInventory(allowed) {
      if (!allowed) this.clearInventory()
    },
    mode() {
      this.$nextTick(this.recheck)
    }
  },
  beforeRouteUpdate(to, from) {
    if ((this.busy || this.matching) && to.query.tab !== from.query.tab) return false
    if (this.matching && to.params.workspaceSlug !== from.params.workspaceSlug) return false
    this.requested = to.query.tab
  },
  activated() {
    if (!this.busy && !this.matching) this.requested = this.$route.query.tab
  },
  methods: {
    clearInventory() {
      this.inventorySelection = inventoryTargets('')
    },
    switchMode(mode) {
      if (this.busy || this.matching || mode === this.mode) return
      this.$router.replace({ query: { ...this.$route.query, tab: mode }, hash: this.$route.hash })
    },
    setTargets(assets) {
      this.fileTargets = { assets: [...assets], nodes: [], inheritedIds: new Set() }
      this.selectionId++
      this.hintId++
    },
    async suggestAccounts(query, callback) {
      const seq = ++this.hintId
      const { assets, nodes } = this.targets
      if (!assets.length && !nodes.length) return callback([])
      try {
        const rows = await accountHints(this.$axios, this.targets, query, this.upload)
        if (seq === this.hintId) {
          callback(rows.map(({ username, total }) => ({ value: username, total })))
        }
      } catch {
        callback([])
      }
    },
    async recheck() {
      const seq = ++this.checkId
      const request = this.request
      if (
        !request ||
        !this.perms.quickRun ||
        this.targets.missingAccounts ||
        (!request.assets.length && !request.nodes.length)
      ) {
        return
      }
      try {
        const { classified, changes } = await checkTargets(
          this.$axios,
          request,
          this.targets.inheritedIds,
          this.requestConfig
        )
        if (seq !== this.checkId) return
        if (classified.error.length || changes) {
          const counts = [
            this.$t('RunnableAssets') + ' ' + classified.runnable.length,
            this.$t('NonRunnableAssets') + ' ' + classified.error.length
          ]
          if (changes) {
            counts.push(
              this.$t('NewCount') + ' ' + changes.added,
              this.$t('Remove') + ' ' + changes.removed
            )
          }
          this.warning = counts.join(' · ')
        }
      } catch {
        if (seq === this.checkId) this.warning = this.$t('SystemError')
      }
    }
  }
}
</script>

<style scoped lang="scss">
.quick-run {
  display: grid;
  grid-template-columns: clamp(296px, 25%, 340px) minmax(0, 1fr);
  gap: 16px;
  flex: 1;
  min-height: 0;
}
.targets {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  min-width: 0;
}
.direct-assets {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: auto;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color);
}
.asset-list {
  flex: 1;
  min-height: 200px;
}
.account-settings {
  display: grid;
  grid-template-columns: fit-content(40%) minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 14px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
  color: var(--el-text-color-regular);
  line-height: 1.4;
  overflow-wrap: anywhere;
  label {
    font-weight: 500;
  }
  .fallback-label {
    display: flex;
    align-items: center;
    gap: 4px;
    .el-icon {
      color: var(--el-text-color-secondary);
      cursor: help;
    }
  }
  .el-autocomplete {
    width: 100%;
    min-width: 0;
  }
}
.account-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  small {
    color: var(--el-text-color-secondary);
    flex: none;
  }
  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  min-width: 0;
}
.quick-main {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 0;
}
.segmented-control {
  flex: none;
}
@media (max-width: 767px) {
  .quick-run {
    grid-template-columns: minmax(0, 1fr);
    flex: none;
    gap: 12px;
  }
  .direct-assets {
    flex: none;
  }
  .asset-list {
    flex: none;
    height: 200px;
  }
}
</style>
