<template>
  <TwoCol>
    <el-alert
      v-if="object.schedule_paused_reason"
      class="job-schedule-paused"
      type="warning"
      :closable="false"
      :title="$t('OpsWorkspace.SchedulePaused')"
      :description="object.schedule_paused_reason"
      show-icon
    />
    <AutoDetailCard :fields="detailFields" :object="object" :url="url" />
    <IBox v-if="!object.instant" :title="$t('OpsInventory.Targets')">
      <TemplateTargetsSummary :template="object" />
    </IBox>
    <IBox
      v-if="object.environment?.variable_sets?.length || object.environment?.credentials?.length"
      :title="$t('OpsInventory.Environment')"
    >
      <BindingsSummary
        :credentials="object.environment.credentials"
        :variable-sets="object.environment.variable_sets"
      />
    </IBox>
    <IBox :title="$tc('OpsJobParameters.Parameters')">
      <Variable
        v-loading="savingVariables"
        :model-value="object.variable"
        :disable-edit="!canEdit || object.has_unpublished_changes"
        :provided-by="providedBy"
        @change="updateVariable"
      />
    </IBox>
    <IBox :title="$t('OpsVariableSet.Reference')">
      <BindingsSummary
        :binding-variables="object.binding_variables || []"
        :credentials="object.credentials || []"
        :variable-sets="object.variable_sets || []"
      />
    </IBox>
  </TwoCol>
</template>

<script>
import { markRaw } from 'vue'
import { IBox } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import Variable from '@/views/ops/Template/components/Variable.vue'
import { jobSourceLabel } from '@/utils/jms/jobSource'
import { scheduleText } from '../schedule'
import { entryDisplay } from '@/utils/jms/playbookEntry'
import { providedBy } from '@/utils/jms/credentials'
import BindingsSummary from '@/views/ops/Binding/BindingsSummary.vue'
import TemplateTargetsSummary from '@/views/ops/Inventory/components/TemplateTargetsSummary.vue'
import RevisionPinText from '@/views/ops/Revision/RevisionPinText.vue'

export default {
  components: {
    TwoCol,
    IBox,
    BindingsSummary,
    TemplateTargetsSummary,
    Variable,
    AutoDetailCard
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  emits: ['changed'],
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    return {
      url: `/api/v1/ops/job-templates/${this.object.id}/`,
      savingVariables: false,
      canEdit: perms.edit && this.$hasPerm('ops.change_jobtemplate'),
      detailFields: [
        'name',
        { key: this.$t('Type'), value: jobSourceLabel(this.$t, this.object) },
        // Referenced scripts and projects, with the revision the job is pinned to.
        ...(this.object.script
          ? [
              { key: this.$t('OpsRevision.Fields.script'), value: this.object.script.name || '-' },
              {
                key: this.$t('OpsRevision.Fields.script_revision'),
                value: this.pinText(this.object.script_revision)
              }
            ]
          : []),
        ...(this.object.project || this.object.playbook
          ? [
              {
                key: this.$t('OpsRevision.Fields.project'),
                value: (this.object.project || this.object.playbook)?.name || '-'
              },
              {
                key: this.$t('OpsPlaybookEntry.Label'),
                value: entryDisplay(this.object.playbook_entry, this.$t('OpsPlaybookEntry.Default'))
              },
              {
                key: this.$t('OpsRevision.Fields.project_revision'),
                // Git project revisions show their commit.
                component: markRaw(RevisionPinText),
                kind: 'project',
                resource: (this.object.project || this.object.playbook)?.id || '',
                version: this.object.project_revision || null
              }
            ]
          : []),
        ...(perms.isTeam
          ? [{ key: this.$t('OpsWorkspace.JobOwner'), value: this.object.owner?.name || '-' }]
          : []),
        ...(perms.isTeam && (this.object.is_periodic || this.object.schedule_paused_reason)
          ? [{ key: this.$t('OpsWorkspace.RunIdentity'), value: this.object.run_as?.label || '-' }]
          : []),
        'comment',
        {
          key: this.$t('AverageTimeCost'),
          value: this.object.average_time_cost.toFixed(2) + 's'
        },
        'date_last_run',
        'date_updated',
        'date_created'
      ]
    }
  },
  computed: {
    cardTitle() {
      return this.object.name
    },
    providedBy() {
      return providedBy(this.object.binding_variables)
    }
  },
  methods: {
    pinText(version) {
      return version ? `v${version}` : this.$t('OpsRevision.LatestPublished')
    },
    async updateVariable(variable) {
      if (this.savingVariables) return
      this.savingVariables = true
      try {
        const editHash = this.object.edit_hash ?? ''
        if (this.object.is_periodic) {
          const message = this.$t('OpsJobConsole.ConfirmScheduledSave', {
            name: this.object.name,
            schedule: scheduleText(this.object, this.$t)
          })
          await this.$confirm(message, this.$t('Save'), {
            type: 'warning',
            confirmButtonText: this.$t('Save')
          })
        }
        const data = await this.$axios.patch(this.url, { variable, edit_hash: editHash })
        this.$message.success(this.$tc('UpdateSuccessMsg'))
        this.$emit('changed', data)
      } catch (error) {
        if (error.response?.data?.code === 'job_draft_conflict') {
          this.object.variable = variable
          this.$message.warning(this.$t('OpsJobConsole.DraftConflict'))
        }
      } finally {
        this.savingVariables = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.job-schedule-paused {
  margin-bottom: 12px;
}
</style>
