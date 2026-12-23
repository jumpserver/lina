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
    <IBox :title="$tc('Variable')">
      <Variable v-model="object.variable" :disable-edit="!canEdit" @input="updateVariable" />
    </IBox>
  </TwoCol>
</template>

<script>
import { IBox } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import Variable from '@/views/ops/Template/components/Variable.vue'
import { entryDisplay } from '@/utils/jms/playbookEntry'

export default {
  components: {
    TwoCol,
    IBox,
    Variable,
    AutoDetailCard
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const perms = this.$store.getters['opsWorkspace/perms']
    return {
      url: `/api/v1/ops/job-templates/${this.object.id}/`,
      canEdit: perms.edit && this.$hasPerm('ops.change_jobtemplate'),
      detailFields: [
        'name',
        'type',
        ...((this.object.type?.value ?? this.object.type) === 'playbook'
          ? [
              {
                key: this.$t('OpsPlaybookEntry.Label'),
                value: entryDisplay(this.object.playbook_entry, this.$t('OpsPlaybookEntry.Default'))
              }
            ]
          : []),
        ...(perms.isTeam
          ? [
              { key: this.$t('OpsWorkspace.JobOwner'), value: this.object.owner?.name || '-' },
              { key: this.$t('OpsWorkspace.RunIdentity'), value: this.object.run_as?.label || '-' }
            ]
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
    }
  },
  methods: {
    updateVariable() {
      const url = `/api/v1/ops/job-templates/${this.object.id}/`
      this.$axios.patch(url, { variable: this.object.variable }).then(() => {
        this.$message.success(this.$tc('UpdateSuccessMsg'))
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.job-schedule-paused {
  margin-bottom: 12px;
}
</style>
