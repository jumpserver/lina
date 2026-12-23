<template>
  <span class="execution-revisions">
    <el-tag
      v-if="execution.is_draft_run"
      :class="{ 'is-linked': linked && templateId }"
      :title="$t('OpsRevision.DraftRunExecution')"
      size="small"
      type="warning"
      disable-transitions
      @click.stop="openDraft"
    >
      {{ $t('OpsRevision.DraftRun') }}
    </el-tag>
    <template v-for="item in items" :key="item.key">
      <el-link
        v-if="linked && item.resourceId"
        :title="
          item.commit
            ? `${$t('OpsRevision.OpenVersions')} (${item.commit})`
            : $t('OpsRevision.OpenVersions')
        "
        type="primary"
        underline="hover"
        @click.stop="open(item)"
      >
        {{ item.text }}
      </el-link>
      <span v-else :title="item.commit || undefined">{{ item.text }}</span>
    </template>
    <span v-if="!items.length && !execution.is_draft_run">-</span>
  </span>
</template>

<script>
import { executionRevisions } from '@/utils/jms/resourceRevisions'
import { withCommit } from '@/utils/jms/gitProjects'

const ROUTES = {
  jobTemplate: 'JobDetail',
  script: 'AdhocDetail',
  project: 'PlaybookDetail',
  inventory: 'InventoryDetail'
}

// The revisions an execution used, linking to the versions tab of each resource, and
// a tag for runs of an unpublished draft.
export default {
  name: 'ExecutionRevisions',
  props: {
    execution: { type: Object, default: () => ({}) },
    // Detail cards pass the whole item; tables pass the row as `execution`.
    item: { type: Object, default: null },
    linked: { type: Boolean, default: true }
  },
  computed: {
    // Draft runs record no revision; their tag opens the versions of the template.
    templateId() {
      const job = this.execution.job_template ?? this.execution.job
      return (typeof job === 'object' ? job?.id : job) || ''
    },
    items() {
      const labels = {
        jobTemplate: (version) => this.$t('OpsRevision.TemplateVersion', { version }),
        script: (version) => this.$t('OpsRevision.ScriptVersion', { version }),
        project: (version) => this.$t('OpsRevision.ProjectVersion', { version }),
        inventory: (version) => this.$t('OpsInventory.InventoryVersion', { version })
      }
      // Revisions of Git projects are commits: `v3 · abc1234`.
      return executionRevisions(this.execution).map((item) => ({
        ...item,
        text: labels[item.kind](withCommit(`v${item.version}`, item.commit))
      }))
    }
  },
  methods: {
    openDraft() {
      if (!this.linked || !this.templateId) return
      this.open({ kind: 'jobTemplate', resourceId: this.templateId })
    },
    open(item) {
      this.$router.push({
        name: ROUTES[item.kind],
        params: { id: item.resourceId },
        query: { tab: 'Revisions' }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.execution-revisions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;

  .is-linked {
    cursor: pointer;
  }
}
</style>
