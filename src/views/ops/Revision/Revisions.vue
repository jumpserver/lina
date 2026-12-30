<template>
  <div class="revisions-tab">
    <el-alert
      v-if="!isJob"
      :closable="false"
      :title="stateTitle"
      :type="state === 'published' ? 'success' : isGit ? 'info' : 'warning'"
      class="revisions-tab__state"
      show-icon
    >
      <template #default>
        <span>{{ stateHelp }}</span>
        <span class="revisions-tab__state-actions">
          <el-button v-if="state === 'changed'" link type="primary" @click="actions().diff()">
            {{ $t('OpsRevision.ViewChanges') }}
          </el-button>
          <el-button
            v-if="canEdit && state !== 'published'"
            link
            type="primary"
            @click="actions().publish()"
          >
            {{ $t('OpsRevision.Publish') }}
          </el-button>
        </span>
      </template>
    </el-alert>
    <GenericListTable
      ref="table"
      :header-actions="headerActions"
      :table-config="tableConfig"
      :table-metadata-provider="metadata"
    />
    <RevisionActions
      ref="actions"
      :can-edit="canEdit"
      :kind="kind"
      :resource="object"
      @changed="onChanged"
    />
  </div>
</template>

<script lang="jsx">
import GenericListTable from '@/layout/components/GenericListTable'
import { ActionsFormatter, DateFormatter } from '@/components/Table/TableFormatters'
import {
  diffFieldLabel,
  revisionLabel,
  revisionState,
  revisionsUrl
} from '@/utils/jms/resourceRevisions'
import { changelogTitle, isGitProject } from '@/utils/jms/gitProjects'
import CommitSha from '@/views/ops/Template/Playbook/components/CommitSha.vue'
import RevisionActions from './RevisionActions.vue'
import { revisionFieldLabels } from './labels'

// Jobs record each saved configuration. Other resources list their published versions.
export default {
  name: 'Revisions',
  components: { GenericListTable, RevisionActions },
  inject: {
    kind: { from: 'opsRevisionKind' },
    canEditRevisions: { from: 'opsRevisionCanEdit', default: () => () => false },
    reloadObject: { from: 'opsReloadObject', default: () => () => {} }
  },
  props: {
    object: { type: Object, default: () => ({}) }
  },
  data() {
    const vm = this
    const isJob = this.kind === 'jobTemplate'
    const fields = isJob && revisionFieldLabels(this)
    const columns = isJob
      ? [
          'date_created',
          'creator',
          'changed_fields',
          ...(!this.object.code_source?.name ? ['code_version'] : []),
          'actions'
        ]
      : ['version', 'changelog', 'creator', 'date_created', 'actions']
    return {
      isJob,
      tableConfig: {
        url: revisionsUrl(this.kind, this.object.id),
        columns,
        columnsShow: { min: [columns[0], 'actions'] },
        columnsMeta: {
          changed_fields: {
            minWidth: '160px',
            showOverflowTooltip: true,
            formatter: (row) => {
              if (row.version === 1) return this.$t('Create')
              const changes = (row.changed_fields || []).map((field) =>
                diffFieldLabel(field, fields)
              )
              return [...new Set(changes)].join(' · ') || row.changelog || '-'
            }
          },
          code_version: {
            width: '120px',
            formatter: (row) => revisionLabel(row.code_version) || '-'
          },
          version: {
            width: '170px',
            formatter: (row) => (
              <span class="revisions-tab__version">
                <span>{revisionLabel(row)}</span>
                {row.commit ? <CommitSha sha={row.commit} /> : null}
                {row.version === vm.object.latest_revision?.version ? (
                  <el-tag type="success" size="small" disable-transitions>
                    {this.$t('OpsRevision.Latest')}
                  </el-tag>
                ) : null}
              </span>
            )
          },
          changelog: {
            minWidth: '240px',
            showOverflowTooltip: true,
            // Git revisions start with the short SHA the version column shows.
            formatter: (row) => <span>{changelogTitle(row.changelog, row.commit) || '-'}</span>
          },
          creator: {
            width: '160px',
            formatter: (row) => <span>{row.creator?.name || '-'}</span>
          },
          date_created: {
            width: '180px',
            formatter: DateFormatter
          },
          actions: {
            width: isJob ? '132px' : '200px',
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: false,
              hasDelete: false,
              hasClone: false,
              extraActions: [
                {
                  name: 'view',
                  title: this.$t('View'),
                  type: 'primary',
                  can: true,
                  callback: ({ row }) => vm.actions().view(row.version, row.code_version)
                },
                {
                  name: 'diff',
                  title: this.$t('OpsRevision.Diff'),
                  can: () => !isJob || vm.object.latest_revision?.version > 1,
                  callback: ({ row }) => vm.diffRevision(row)
                },
                {
                  name: 'revert',
                  has: !isJob,
                  title: this.$t('OpsRevision.RevertDraft'),
                  can: () => vm.canEdit,
                  callback: ({ row }) => vm.actions().revert(row.version)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasLeftActions: false,
        hasSearch: false,
        hasRightActions: false
      }
    }
  },
  computed: {
    canEdit() {
      return this.canEditRevisions()
    },
    state() {
      return revisionState(this.object)
    },
    // Git projects publish a revision whenever a sync reaches a new commit.
    isGit() {
      return isGitProject(this.object)
    },
    stateTitle() {
      const version = revisionLabel(this.object.latest_revision)
      if (this.state === 'never' && this.isGit) return this.$t('OpsGitProject.NotSyncedYet')
      if (this.state === 'never') return this.$t('OpsRevision.NeverPublished')
      if (this.state === 'changed') return this.$t('OpsRevision.UnpublishedOn', { version })
      return this.$t('OpsRevision.PublishedVersion', { version })
    },
    stateHelp() {
      if (this.isGit) return this.$t('OpsGitProject.RevisionsHelp')
      return this.state === 'published'
        ? this.$t('OpsRevision.PublishedHelp')
        : this.$t('OpsRevision.UnpublishedTip')
    },
    metadata() {
      const fields = {
        changed_fields: { label: this.$t('ChangeField'), type: 'string' },
        code_version: { label: this.$t('OpsJobConsole.CodeVersion'), type: 'integer' },
        version: { label: this.$t('Version'), type: 'integer' },
        changelog: { label: this.$t('OpsRevision.Changelog'), type: 'string' },
        creator: { label: this.$t(this.isJob ? 'User' : 'OpsRevision.Creator'), type: 'field' },
        date_created: {
          label: this.$t(this.isJob ? 'Time' : 'OpsRevision.DatePublished'),
          type: 'datetime'
        },
        actions: { label: this.$t('Actions'), type: 'string' }
      }
      return () => Promise.resolve({ actions: { GET: fields } })
    }
  },
  watch: {
    'object.latest_revision.version'() {
      this.$refs.table?.reloadTable()
    }
  },
  methods: {
    actions() {
      return this.$refs.actions
    },
    diffRevision(row) {
      if (row.version > 1) this.actions().diff(row.version - 1, row.version)
      else {
        this.actions().diff(row.version, this.isJob ? this.object.latest_revision.version : 'draft')
      }
    },
    onChanged() {
      this.reloadObject()
      this.$refs.table?.reloadTable()
    }
  }
}
</script>

<style lang="scss" scoped>
.revisions-tab__state {
  margin-bottom: 12px;
}

.revisions-tab__state-actions {
  margin-left: 12px;

  .el-button + .el-button {
    margin-left: 8px;
  }
}

:deep(.revisions-tab__version) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
