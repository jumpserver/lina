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
      <aside class="targets" :inert="busy">
        <SegmentedControl
          v-if="canUseInventory"
          v-model="source"
          :disabled="busy"
          :aria-label="$t('OpsInventory.TargetSource')"
          :options="[
            { value: 'assets', label: $t('Assets') },
            { value: 'inventory', label: $t('OpsInventory.Title') }
          ]"
        />
        <QuickInventoryPicker
          v-if="usingInventory"
          :module="module"
          :upload="upload"
          :disabled="busy"
          @change="inventorySelection = $event"
        />
        <div v-show="!usingInventory" class="direct-assets">
          <WorkspacePoolAssetPicker
            v-if="perms.isTeam"
            :action="upload ? 'upload' : 'execute'"
            :disabled="busy"
            @change="(assets) => setTargets(assets)"
          />
          <SelectJobAssetDialog
            v-else
            :allow-nodes="!fileOnly"
            :sidebar="fileOnly"
            :disabled="busy"
            :base-url="assetsUrl"
            :default-page-size="50"
            @change="setTargets"
          />
        </div>
      </aside>
      <main class="quick-main">
        <div class="quick-settings">
          <el-radio-group
            v-if="canCommand && canUpload"
            :model-value="mode"
            :aria-label="$t('Type')"
            :disabled="busy"
            size="default"
            @change="switchMode"
          >
            <el-radio-button value="command">{{ $t('Command') }}</el-radio-button>
            <el-radio-button value="file">{{ $t('FileTransfer') }}</el-radio-button>
          </el-radio-group>
          <span v-if="usingInventory">{{ $t('OpsInventory.JobInventoryHelp') }}</span>
          <div v-else class="field">
            <label for="quick-account">{{ $t('OpsInventory.ExecutionAccount') }}</label>
            <el-autocomplete
              id="quick-account"
              :key="mode + selectionId"
              v-model="runas"
              :disabled="busy"
              :fetch-suggestions="suggestAccounts"
              :aria-description="upload ? undefined : $t('RunasHelpText')"
              :placeholder="$t('EnterRunUser')"
              size="default"
              clearable
            >
              <template #default="{ item }">
                <div class="account-option">
                  <span>{{ item.value }}</span>
                  <small>{{ $t('OpsInventory.AssetsCount', { count: item.total }) }}</small>
                </div>
              </template>
            </el-autocomplete>
          </div>
          <div v-if="!usingInventory" class="policy">
            <el-dropdown :disabled="busy" trigger="click" @command="runasPolicy = $event">
              <el-button
                :disabled="busy"
                :type="runasPolicy === 'skip' ? 'default' : 'warning'"
                link
              >
                {{ $t('RunasPolicy') }} · {{ policies[runasPolicy] }}
                <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item
                    v-for="(label, value) in policies"
                    :key="value"
                    :command="value"
                    :disabled="runasPolicy === value"
                  >
                    {{ label }}
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-tooltip :content="$t('RunasPolicyHelpText')" placement="top">
              <el-icon tabindex="0" :aria-label="$t('RunasPolicyHelpText')"><InfoFilled /></el-icon>
            </el-tooltip>
          </div>
        </div>
        <el-alert v-if="warning" type="warning" :title="warning" show-icon @close="warning = ''" />
        <keep-alive>
          <component
            :is="mode"
            :targets="targets"
            :workspace-perms="perms"
            :runas="usingInventory ? '' : runas"
            :runas-policy="runasPolicy"
            @busy="busy = $event"
            @restore-account="restoreAccount"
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
import WorkspacePoolAssetPicker from '../Workspace/components/WorkspacePoolAssetPicker.vue'
import SegmentedControl from '@/components/Common/SegmentedControl'
import { accountHints, checkTargets, inventoryTargets, quickRequest } from './targets'

export default {
  name: 'OpsQuickRun',
  components: {
    Page,
    SegmentedControl,
    QuickInventoryPicker: defineAsyncComponent(() => import('./QuickInventoryPicker.vue')),
    SelectJobAssetDialog,
    WorkspacePoolAssetPicker,
    command: defineAsyncComponent(() => import('../Adhoc/QuickJob.vue')),
    file: defineAsyncComponent(() => import('../File/index.vue'))
  },
  props: { fileOnly: Boolean },
  data() {
    return {
      requested: this.$route.query.tab,
      busy: false,
      runas: '',
      runasPolicy: 'skip',
      module: 'shell',
      source: 'assets',
      selectionId: 0,
      directTargets: { assets: [], nodes: [], inheritedIds: new Set() },
      inventorySelection: inventoryTargets(''),
      warning: '',
      hintId: 0,
      checkId: 0
    }
  },
  computed: {
    policies() {
      return {
        skip: this.$t('Skip'),
        privileged_first: this.$t('PrivilegedFirst'),
        privileged_only: this.$t('PrivilegedOnly')
      }
    },
    perms() {
      return this.$store.getters[
        this.fileOnly ? 'opsWorkspace/personalPerms' : 'opsWorkspace/perms'
      ]
    },
    canUseInventory() {
      return !this.fileOnly && this.perms.quickRun && this.$hasPerm('ops.view_inventory')
    },
    usingInventory() {
      return this.canUseInventory && this.source === 'inventory'
    },
    targets() {
      return this.usingInventory ? this.inventorySelection : this.directTargets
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
    assetsUrl() {
      return '/api/v1/perms/users/self/assets/' + (this.upload ? '?category__in!=database,web' : '')
    },
    request() {
      if (this.usingInventory) return null
      return quickRequest(this.targets, this.runas, this.runasPolicy, this.module, this.upload)
    }
  },
  watch: {
    request() {
      this.checkId++
      this.warning = ''
    },
    usingInventory() {
      this.hintId++
      this.inventorySelection = inventoryTargets('')
    },
    mode() {
      this.hintId++
      this.$nextTick(this.recheck)
    }
  },
  beforeRouteUpdate(to, from) {
    if (this.busy && to.query.tab !== from.query.tab) return false
    this.requested = to.query.tab
  },
  activated() {
    if (!this.busy) this.requested = this.$route.query.tab
  },
  methods: {
    switchMode(mode) {
      if (this.busy || mode === this.mode) return
      this.$router.replace({ query: { ...this.$route.query, tab: mode }, hash: this.$route.hash })
    },
    setTargets(assets, nodes = [], inheritedIds = new Set()) {
      this.directTargets = { assets: [...assets], nodes, inheritedIds }
      this.selectionId++
      this.hintId++
    },
    restoreAccount(account, policy) {
      this.runas = account
      this.runasPolicy = policy || 'skip'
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
        !this.runas ||
        (!request.assets.length && !request.nodes.length)
      ) {
        return
      }
      try {
        const { classified, changes } = await checkTargets(
          this.$axios,
          request,
          this.targets.inheritedIds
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
  grid-template-columns: clamp(240px, 24%, 320px) minmax(0, 1fr);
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
  > .segmented-control {
    flex: none;
    align-self: stretch;
  }
}
.direct-assets,
.quick-inventory {
  flex: 1;
  min-height: 0;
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
  gap: 12px;
  min-width: 0;
  min-height: 0;
}
.quick-settings {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 20px;
  border: 1px solid var(--color-border);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--panel-background-color);
  padding: 14px 16px;
}
.policy {
  display: flex;
  align-items: center;
  gap: 6px;
}
.field {
  display: flex;
  flex: 1 1 220px;
  min-width: 0;
  align-items: center;
  gap: 10px;
  label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
    font-size: 13px;
  }
  :deep(.el-autocomplete) {
    min-width: 0;
    flex: 1;
  }
}
@media (max-width: 767px) {
  .quick-run {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 230px auto;
    flex: none;
    gap: 12px;
  }
  .quick-settings {
    padding: 12px;
  }
  .field {
    flex-basis: 100%;
  }
}
</style>
