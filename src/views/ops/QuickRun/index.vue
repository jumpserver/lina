<template>
  <Page>
    <el-alert
      v-if="!perms.quickRun"
      type="warning"
      :closable="false"
      :title="$t('OpsWorkspace.QuickRunNotAllowed')"
      show-icon
    />
    <div v-if="mode" class="quick-run">
      <aside class="targets" :inert="busy">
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
          <div class="field">
            <label for="quick-account">{{ $t('OpsInventory.ExecutionAccount') }}</label>
            <el-autocomplete
              id="quick-account"
              :key="mode"
              v-model="runas"
              :disabled="busy"
              :fetch-suggestions="suggestAccounts"
              :aria-description="upload ? undefined : $t('RunasHelpText')"
              :placeholder="$t('EnterRunUser')"
              size="default"
              clearable
            />
          </div>
          <div class="field">
            <label for="quick-policy">
              {{ $t('RunasPolicy') }}
              <el-tooltip :content="$t('RunasPolicyHelpText')" placement="top">
                <el-icon tabindex="0" :aria-label="$t('RunasPolicyHelpText')"
                  ><InfoFilled
                /></el-icon>
              </el-tooltip>
            </label>
            <el-select id="quick-policy" v-model="runasPolicy" size="default" :disabled="busy">
              <el-option :label="$t('Skip')" value="skip" />
              <el-option :label="$t('PrivilegedFirst')" value="privileged_first" />
              <el-option :label="$t('PrivilegedOnly')" value="privileged_only" />
            </el-select>
          </div>
        </div>
        <el-alert v-if="warning" type="warning" :title="warning" show-icon @close="warning = ''" />
        <keep-alive>
          <component
            :is="mode"
            :targets="targets"
            :workspace-perms="perms"
            :runas="runas"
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
import { accountHints, checkTargets, quickRequest } from './targets'

export default {
  name: 'OpsQuickRun',
  components: {
    Page,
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
      targets: { assets: [], nodes: [], inheritedIds: new Set() },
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
      return quickRequest(this.targets, this.runas, this.runasPolicy, this.module, this.upload)
    }
  },
  watch: {
    request() {
      this.checkId++
      this.warning = ''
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
      this.targets = { assets: [...assets], nodes, inheritedIds }
      this.hintId++
    },
    restoreAccount(account, policy) {
      this.runas = account
      this.runasPolicy = policy
    },
    async suggestAccounts(query, callback) {
      const seq = ++this.hintId
      const { assets, nodes } = this.targets
      if (!assets.length && !nodes.length) return callback([])
      try {
        const rows = await accountHints(this.$axios, this.targets, query, this.upload)
        if (seq === this.hintId) callback(rows.map(({ username }) => ({ value: username })))
      } catch {
        callback([])
      }
    },
    async recheck() {
      const seq = ++this.checkId
      const request = this.request
      if (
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
  min-height: 0;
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
  :deep(.el-autocomplete),
  :deep(.el-select) {
    min-width: 0;
    flex: 1;
  }
}
@media (max-width: 767px) {
  .quick-run {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 180px auto;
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
