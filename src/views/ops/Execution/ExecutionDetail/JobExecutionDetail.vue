<template>
  <TwoCol>
    <el-alert
      v-if="dryRun"
      class="dry-run-alert"
      style="margin-bottom: 16px"
      :closable="false"
      :title="$t('OpsRunOptions.DryRunExecution')"
      show-icon
      type="warning"
    />
    <AutoDetailCard :excludes="excludes" :fields="detailFields" :object="object" :url="url" />
    <template v-if="hasSummary" #right>
      <IBox
        v-if="object.summary.ok"
        class="detail-right-quick-actions"
        :title="`${$tc('SuccessAsset')} (${object.summary.ok.length})`"
        type="success"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(item, index) in object.summary.ok"
            :key="index"
            :name="index"
            disabled
          >
            <template #title>
              <el-tooltip :content="item" placement="top" class="text-overflow">
                <span>{{ item }}</span>
              </el-tooltip>
            </template>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox
        v-if="object.summary.excludes"
        :title="`${$tc('ExcludeAsset')} (${Object.keys(object.summary.excludes).length})`"
        type="warning"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(val, key, index) in object.summary.excludes"
            :key="index"
            :name="index"
          >
            <template #title>
              <el-tooltip :content="key" placement="top" class="text-overflow">
                <span>{{ key }}</span>
              </el-tooltip>
            </template>

            <div>{{ $tc('Reason') }}: {{ val }}</div>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox
        v-if="object.summary.failures"
        :title="`${$tc('FailedAsset')} (${Object.keys(Object.assign(object.summary.failures, object.summary.dark)).length})`"
        type="danger"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(val, key, index) in Object.assign(object.summary.failures, object.summary.dark)"
            :key="index"
            :name="index"
          >
            <template #title>
              <el-tooltip :content="key" placement="top" class="text-overflow">
                <span>{{ key }}</span>
              </el-tooltip>
            </template>

            <div>{{ $tc('Reason') }}: {{ val }}</div>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox
        v-if="object.summary.limit_skipped?.length"
        :title="`${$t('OpsRunOptions.LimitSkipped')} (${object.summary.limit_skipped.length})`"
        type="info"
      >
        <el-collapse>
          <el-collapse-item
            v-for="(name, index) in object.summary.limit_skipped"
            :key="index"
            :name="index"
            disabled
          >
            <template #title>
              <el-tooltip :content="name" placement="top" class="text-overflow">
                <span>{{ name }}</span>
              </el-tooltip>
            </template>
          </el-collapse-item>
        </el-collapse>
      </IBox>
      <IBox v-if="object.summary.error" :title="$tc('SystemError')" type="danger">
        {{ object.summary.error }}
      </IBox>
    </template>
  </TwoCol>
</template>

<script>
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import IBox from '@/components/Common/IBox'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { describeRunOptions, isDryRun } from '@/utils/jms/runOptions'

export default {
  components: {
    TwoCol,
    IBox,
    AutoDetailCard
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      excludes: ['job', 'parameters', 'summary', 'task_id', 'timedelta', 'run_options'],
      detailFields: [
        'task_id',
        'time_cost',
        {
          key: this.$t('IsFinished'),
          value: this.object.is_finished ? this.$t('Yes') : this.$t('No')
        },
        {
          key: this.$t('IsSuccess'),
          value: this.object.is_success ? this.$t('Yes') : this.$t('No')
        },
        'job_type',
        { key: this.$t('OpsWorkspace.Trigger'), value: this.object.trigger?.label || '-' },
        { key: this.$t('OpsWorkspace.RunBy'), value: this.object.creator_display || '-' },
        { key: this.$t('OpsRunOptions.Title'), value: this.runOptionsText() },
        'material',
        'org_name',
        'date_start',
        'date_finished',
        'date_created'
      ],
      url: `/api/v1/ops/job-executions/${this.object.id}/`
    }
  },
  computed: {
    dryRun() {
      return isDryRun(this.object)
    },
    hasSummary() {
      return this.object.is_finished && Object.keys(this.object.summary).length
    }
  },
  methods: {
    runOptionsText() {
      const labels = {
        check: this.$t('OpsRunOptions.DryRun'),
        diff: this.$t('OpsRunOptions.Diff'),
        forks: this.$t('OpsRunOptions.Forks'),
        tags: this.$t('OpsRunOptions.Tags'),
        skip_tags: this.$t('OpsRunOptions.SkipTags'),
        limit: this.$t('OpsRunOptions.Limit'),
        verbosity: this.$t('OpsRunOptions.Verbosity')
      }
      const items = describeRunOptions(this.object.run_options)
      if (!items.length) return this.$t('OpsRunOptions.DefaultOptions')
      return items
        .map(({ key, value }) => (value === true ? labels[key] : `${labels[key]}: ${value}`))
        .join(' · ')
    }
  }
}
</script>
