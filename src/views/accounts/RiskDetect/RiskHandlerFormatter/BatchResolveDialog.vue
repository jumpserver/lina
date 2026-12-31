<template>
  <Dialog
    :visible="visible"
    :count="tableConfig.totalData.length"
    :title="choice?.label || $t('RiskBatch.Title')"
    :busy="!!running"
    @update:visible="$emit('update:visible', $event)"
    @closed="$emit('closed')"
  >
    <div class="batch-body">
      <div class="summary" role="status">
        <strong v-if="loadError" class="failed">{{ loadError }}</strong>
        <strong v-else-if="running">
          {{
            $t('RiskBatch.Processing', {
              count: completed.size + failures.size,
              total: targetCount
            })
          }}
        </strong>
        <template v-else-if="failures.size">
          <strong>{{ $t('RiskBatch.Progress', { count: completed.size }) }}</strong>
          <span class="failed">{{ $t('RiskBatch.Failed', { count: failures.size }) }}</span>
          <span v-if="unchanged">{{ $t('RiskBatch.Unchanged', { count: unchanged }) }}</span>
        </template>
        <template v-else-if="lastAction">
          <strong class="hit">
            <svg-icon icon-class="tree-check" />
            {{ $t('RiskBatch.Done', { action: lastAction }) }}
          </strong>
          <span>{{ $t('RiskBatch.Updated', { count: completed.size }) }}</span>
          <span v-if="selectedRisks.length"
            >· {{ $t('RiskBatch.Pending', { count: selectedRisks.length }) }}</span
          >
        </template>
        <template v-else-if="choice">
          <strong class="hit">{{ $t('RiskBatch.Accounts', { count: groups.length }) }}</strong>
          <span>{{ $t('RiskBatch.Affected', { count: targets.size }) }}</span>
          <span>· {{ $t('RiskBatch.Skipped', { count: skipped }) }}</span>
        </template>
        <template v-else-if="selectedRisks.length">
          <strong>{{ $t('RiskBatch.Pending', { count: selectedRisks.length }) }}</strong>
          <span v-if="handled">· {{ $t('RiskBatch.SkipHandled', { count: handled }) }}</span>
          <span v-if="unavailable">· {{ $t('RiskBatch.SkipOther', { count: unavailable }) }}</span>
        </template>
        <strong v-else>{{ $t('RiskBatch.Processed', { count: handled }) }}</strong>
      </div>
      <DataTable
        :config="tableConfig"
        :targets="targets"
        :choice="choice"
        :failures="failures"
        :completed="completed"
        :removed="removed"
        :preview="!!choice && !lastAction && !running"
      />
    </div>
    <footer class="el-form jms-form-controls">
      <el-input
        v-if="!choice && !lastAction && !loadError && selectedRisks.length"
        v-model="comment"
        :maxlength="1024"
        :aria-label="$t('PleaseEnterReason')"
        :autosize="{ minRows: 4, maxRows: 6 }"
        resize="none"
        :disabled="!!running || loading || !groups.length"
        :placeholder="$t('RiskBatch.Reason')"
        type="textarea"
      />
      <p v-if="choice && !lastAction" :class="{ failed: choice.danger }">
        {{
          choice.danger
            ? $t('RiskBatch.DeleteWarning', { count: groups.length })
            : targets.size > groups.length
              ? $t('RiskBatch.OnePerAccount')
              : $t('RiskBatch.OnlyMatched')
        }}
      </p>
      <div class="form-buttons">
        <HandleDropdown
          v-if="!lastAction && !loadError && selectedRisks.length"
          :disabled="!!running"
          :rows="selectedRisks"
          :plan="plan"
          :loading="loading"
          :selected="choice?.name"
          @choose="choose"
        />
        <el-button v-if="loadError" type="primary" @click="prepare">{{ $t('Retry') }}</el-button>
        <template v-else-if="lastAction">
          <el-button
            v-if="failedGroups.length"
            :type="choice?.danger ? 'danger' : 'primary'"
            class="form-submit-button"
            :loading="!!running"
            @click="execute(lastActionName, failedGroups)"
          >
            {{ $t('RiskBatch.Retry') }} ({{ failedGroups.length }})
          </el-button>
          <el-button
            v-else-if="selectedRisks.length"
            type="primary"
            class="form-submit-button"
            @click="prepare"
          >
            {{ $t('RiskBatch.Continue') }} ({{ selectedRisks.length }})
          </el-button>
          <el-button
            class="form-secondary-button"
            :disabled="!!running"
            @click="failedGroups.length ? prepare() : $emit('update:visible', false)"
          >
            {{ failedGroups.length ? $t('RiskBatch.Back') : $t('Close') }}
          </el-button>
        </template>
        <template v-else-if="choice">
          <el-button
            :type="choice.danger ? 'danger' : 'primary'"
            :loading="!!running"
            :disabled="!groups.length"
            @click="execute(choice.name, groups)"
          >
            {{ choice.label }} ({{ groups.length }})
          </el-button>
          <el-button class="form-secondary-button" :disabled="!!running" @click="choice = null">
            {{ $t('RiskBatch.Back') }}
          </el-button>
        </template>
        <template v-else-if="selectedRisks.length">
          <el-button
            type="primary"
            class="form-submit-button"
            :loading="running === 'close'"
            :disabled="loading || !!running || !groups.length"
            @click="execute('close', groups)"
          >
            {{ $t('ConfirmRisk') }} ({{ loading ? selectedRisks.length : groups.length }})
          </el-button>
          <el-button
            class="form-secondary-button ignore-alert"
            :loading="running === 'ignore'"
            :disabled="loading || !!running || !groups.length"
            @click="execute('ignore', groups)"
          >
            {{ $t('IgnoreAlert') }} ({{ loading ? selectedRisks.length : groups.length }})
          </el-button>
        </template>
        <el-button
          v-else-if="groups.length"
          type="primary"
          class="form-submit-button"
          :loading="running === 'reopen'"
          @click="execute('reopen', groups)"
        >
          {{ $t('Reopen') }} ({{ groups.length }})
        </el-button>
        <el-button v-else :loading="loading" @click="$emit('update:visible', false)">
          {{ $t('Close') }}
        </el-button>
      </div>
    </footer>
  </Dialog>
</template>

<script>
import Dialog from './BatchRiskDrawer.vue'
import DataTable from './BatchRiskTable.vue'
import HandleDropdown from './BatchRiskMenu.vue'
import { accountActions, actionLabel, groupRisks, loadPlan, submitGroup } from './batchPlan'
import { getErrorResponseMsg } from '@/utils/common/index'

export default {
  name: 'BatchResolveDialog',
  components: { DataTable, Dialog, HandleDropdown },
  emits: ['update:visible', 'closed', 'refresh'],
  props: { visible: Boolean, risks: { type: Array, required: true } },
  data() {
    return {
      tableConfig: { url: '', totalData: [], hasPagination: false, savePageSize: false },
      plan: new Map(),
      loading: true,
      loadError: '',
      choice: null,
      comment: '',
      running: '',
      lastActionName: '',
      activeGroups: null,
      targetCount: 0,
      completed: new Set(),
      removed: new Set(),
      failures: new Map(),
      failedGroups: []
    }
  },
  computed: {
    selectedRisks() {
      return this.tableConfig.totalData.filter(
        (row) => row.status.value === '0' && !this.removed.has(row.id)
      )
    },
    handled() {
      return this.tableConfig.totalData.length - this.selectedRisks.length
    },
    unavailable() {
      return this.loading ? 0 : this.selectedRisks.length - this.targets.size
    },
    groups() {
      if (this.activeGroups) return this.activeGroups
      if (!this.plan.size) return []
      const pending = this.selectedRisks.length > 0
      return groupRisks(
        pending ? this.selectedRisks : this.tableConfig.totalData,
        this.plan,
        this.choice?.name || (pending ? 'close' : 'reopen')
      )
    },
    targets() {
      const targets = new Map()
      for (const group of this.groups) {
        for (const row of group) targets.set(row.id, group[0].id)
      }
      return targets
    },
    skipped() {
      return this.tableConfig.totalData.length - this.targets.size
    },
    unchanged() {
      return this.tableConfig.totalData.length - this.completed.size - this.failures.size
    },
    lastAction() {
      return this.lastActionName && actionLabel(this.lastActionName)
    }
  },
  created() {
    this.handleSelectionChange(this.risks)
  },
  mounted() {
    this.prepare()
  },
  beforeUnmount() {
    // Do not schedule the next account after leaving this view.
    this.activeGroups = null
  },
  methods: {
    handleSelectionChange(rows) {
      // Keep the original list objects and order, even for a cross-page selection.
      const ids = new Set(rows.map((row) => row.id))
      this.tableConfig.totalData = this.risks.filter((row) => ids.delete(row.id))
    },
    choose(name) {
      this.choice = accountActions.find((item) => item.name === name)
    },
    async prepare() {
      this.loading = true
      this.loadError = ''
      this.choice = null
      this.lastActionName = ''
      this.completed.clear()
      this.failures.clear()
      this.failedGroups = []
      this.plan.clear()
      try {
        this.plan = await loadPlan(
          this.$axios,
          this.tableConfig.totalData.filter((row) => !this.removed.has(row.id))
        )
      } catch (error) {
        this.loadError = getErrorResponseMsg(error) || this.$t('LoadFailed')
      } finally {
        this.loading = false
      }
    },
    async execute(action, groups) {
      if (this.running || !groups.length) return
      this.running = action
      this.activeGroups = groups
      this.targetCount = this.completed.size + groups.flat().length
      const failedGroups = []
      this.failures.clear()
      try {
        for (const group of groups) {
          if (!this.visible || !this.activeGroups) break
          try {
            const results = await submitGroup(this.$axios, group, action, this.comment.trim())
            const updated = new Map(results.map((row) => [row.id, row]))
            for (const row of group) {
              if (updated.has(row.id)) Object.assign(row, updated.get(row.id))
              else this.removed.add(row.id)
              this.completed.add(row.id)
            }
          } catch (error) {
            const message = getErrorResponseMsg(error) || this.$t('Failed')
            for (const row of group) this.failures.set(row.id, message)
            failedGroups.push(group)
            if (error.response?.status === 412) break
          }
        }
        this.failedGroups = failedGroups
        this.lastActionName = action
        if (!this.failures.size) {
          this.choice = null
          this.comment = ''
        }
        if (action.startsWith('delete_') && this.completed.size) this.$emit('refresh')
      } finally {
        this.activeGroups = null
        this.running = ''
      }
    }
  }
}
</script>

<style scoped lang="scss">
@use '@/styles/mixin';

.batch-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
  padding: 0 var(--batch-padding) 16px;
}
footer {
  flex: none;
  margin: 0;
  padding: 13px var(--batch-padding) 15px;
  &:not(:has(> .el-textarea)) {
    border-top: 1px solid var(--el-border-color-lighter);
  }
}
@container (max-width: 600px) {
  .batch-body,
  footer {
    --batch-padding: 12px;
  }
}
.summary,
.form-buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.summary {
  min-height: 56px;
  padding-block: 12px;
  flex: none;
}
footer .form-buttons :deep(.el-button) {
  margin-inline-start: 0;
  min-height: 30px;
  @media (any-pointer: coarse) {
    min-height: 40px;
  }
}
@media (any-pointer: coarse) {
  .el-textarea :deep(textarea) {
    font-size: 16px;
  }
}
.summary,
p {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.summary strong {
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 500;
}
.summary .hit {
  color: var(--el-color-primary);
}
.summary .failed,
.failed {
  color: var(--el-color-danger);
}
p {
  margin: 0 0 10px;
}
.el-textarea + .form-buttons {
  margin-top: 13px;
}
.ignore-alert:enabled:not(.is-loading, .is-disabled, [aria-disabled='true']) {
  @include mixin.table-action-colors;
  --el-button-hover-text-color: var(--el-button-text-color);
  --el-button-hover-border-color: var(--el-button-border-color);
  --el-button-hover-bg-color: var(--el-button-bg-color);
  @include mixin.table-action-feedback {
    color: var(--el-color-danger);
    border-color: var(--action-edge);
    background-color: var(--action-bg);
  }
}
</style>
