<template>
  <div>
    <TwoCol>
      <AutoDetailCard
        :excludes="excludes"
        :formatters="accountFormatters"
        :object="object"
        :url="url"
      />
      <AutoDetailCard
        :fields="detailFields"
        :object="object"
        :title="$tc('TaskDetail')"
        :url="url"
      />
      <template #right>
        <QuickActions :actions="quickEditActions" type="primary" />
        <QuickActions
          icon="list-refresh"
          :actions="quickExecuteActions"
          :title="$t('Sync')"
          type="primary"
        />
        <RelationCard
          v-if="$hasPerm('xpack.change_strategy')"
          v-bind="strategyRelationConfig"
          ref="StrategyRelation"
          type="info"
        />
      </template>
    </TwoCol>
    <Dialog
      v-model:visible="showTimer"
      :close-on-click-modal="false"
      :destroy-on-close="true"
      :show-buttons="false"
      :title="$tc('Timer')"
    >
      <TimingPanel v-model:visible="showTimer" :object="object.task" />
    </Dialog>
  </div>
</template>

<script lang="jsx">
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import RelationCard from '@/components/Cards/RelationCard'
import { QuickActions } from '@/components'
import TimingPanel from '@/views/assets/Cloud/Account/components/TimingPanel'
import { openTaskPage } from '@/utils/jms/index'
import Dialog from '@/components/Dialog'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
export default {
  name: 'CloudAccountDetail',
  components: {
    TwoCol,
    Dialog,
    TimingPanel,
    QuickActions,
    RelationCard,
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
      showTimer: false,
      url: `/api/v1/xpack/cloud/accounts/${this.object.id}/`,
      excludes: ['attrs', 'task', 'sync_status'],
      accountFormatters: {
        category: (item, value) => {
          const categoryMap = {
            host: 'Host',
            database: 'Database'
          }
          const i18nKey = categoryMap[value]
          return i18nKey ? this.$t(i18nKey) : value
        }
      },
      quickEditActions: [
        {
          title: this.$t('AssetPrimaryAddress'),
          type: 'updateSelect',
          attrs: {
            value: this.object.task.sync_ip_type === 1 ? 1 : 0,
            model: this.object.task.sync_ip_type === 1 ? 1 : 0,
            type: 'primary',
            multiple: false,
            clearable: false,
            showSelect: true,
            options: [
              {
                label: this.$t('PublicIP'),
                value: 1
              },
              {
                label: this.$t('PrivateIP'),
                value: 0
              }
            ],
            disabled: !this.hasEditPerm()
          },
          callbacks: {
            change: function (val) {
              this.updateTaskData({
                sync_ip_type: val
              })
            }.bind(this)
          }
        },
        {
          title: this.$t('ReleaseAssets'),
          type: 'switch',
          attrs: {
            model: this.object.task.release_assets,
            disabled: !this.hasEditPerm()
          },
          callbacks: {
            change: function (val) {
              this.updateTaskData({
                release_assets: val
              })
            }.bind(this)
          }
        },
        {
          title: this.$t('IsAlwaysUpdate'),
          type: 'switch',
          attrs: {
            showTip: true,
            tip: this.$t('IsAlwaysUpdateHelpTip'),
            model: this.object.task.is_always_update,
            disabled: !this.hasEditPerm()
          },
          callbacks: {
            change: function (val) {
              this.updateTaskData({
                is_always_update: val
              })
            }.bind(this)
          }
        }
      ],
      quickExecuteActions: [
        {
          title: this.$t('RunTaskManually'),
          attrs: {
            showTip: !this.object.task?.id,
            tip: this.$t('ExecCloudSyncErrorMsg'),
            type: 'primary',
            label: this.$t('Execute'),
            disabled: !this.$hasPerm('xpack.add_syncinstancetaskexecution')
          },
          callbacks: {
            click: function () {
              this.$axios
                .get(`/api/v1/xpack/cloud/sync-instance-tasks/${this.object.task.id}/run/`)
                .then((res) => {
                  window.dispatchEvent(new CustomEvent('cloud-sync-triggered'))
                  openTaskPage(res['task'])
                })
            }.bind(this)
          }
        },
        {
          title: this.$t('TimerExecution'),
          attrs: {
            model: this.object.task,
            type: 'primary',
            disabled: !this.hasEditPerm(),
            label: this.$t('Modify')
          },
          callbacks: {
            click: function (val) {
              this.showTimer = true
            }.bind(this)
          }
        }
      ],
      strategyRelationConfig: {
        icon: 'nav-sliders',
        title: this.$t('Strategy'),
        objectsAjax: {
          url: `/api/v1/xpack/cloud/strategies/?category=${this.object.category}`,
          transformOption: (item) => {
            return {
              label: item.name,
              value: item.id
            }
          }
        },
        select2Config: {
          quickAddCallback: () => {
            window.open(
              this.$router.resolve({
                name: 'CloudStrategyCreate'
              }).href,
              '_blank'
            )
          }
        },
        hasObjectsId: this.object?.task?.strategy?.map((i) => i.id) || [],
        performAdd: (items) => {
          const newData = []
          const value = this.$refs.StrategyRelation.iHasObjects
          value.map((v) => {
            newData.push(v.value)
          })
          const relationUrl = `/api/v1/xpack/cloud/sync-instance-tasks/${this.object.task.id}/`
          items.map((v) => {
            newData.push(v.value)
          })
          return this.$axios.patch(relationUrl, {
            strategy: newData
          })
        },
        performDelete: (item) => {
          const itemId = item.value
          const newData = []
          const value = this.$refs.StrategyRelation.iHasObjects
          value.map((v) => {
            if (v.value !== itemId) {
              newData.push(v.value)
            }
          })
          const relationUrl = `/api/v1/xpack/cloud/sync-instance-tasks/${this.object.task.id}/`
          return this.$axios.patch(relationUrl, {
            strategy: newData
          })
        }
      },
      detailFields: [
        {
          key: this.$t('Strategy'),
          value: this.object?.task?.strategy?.map((item) => item.name).join(', ')
        },
        {
          key: this.$t('Timer'),
          value: this.object?.task?.is_periodic
        },
        {
          key: this.$t('Region'),
          value: this.object.task?.regions_display,
          formatter(row, value) {
            return (
              <div>
                {value?.map((content) => (
                  <div>{content}</div>
                ))}
              </div>
            )
          }
        },
        {
          key: this.$t('DateLastSync'),
          value: this.object?.task?.date_last_sync
            ? toSafeLocalDateStr(this.object?.task.date_last_sync)
            : ''
        },
        {
          key: this.$t('DateCreated'),
          value: this.object?.task.date_created
            ? toSafeLocalDateStr(this.object?.task.date_created)
            : ''
        },
        'comment'
      ]
    }
  },
  methods: {
    hasEditPerm() {
      return (
        this.$hasPerm('xpack.change_cloudaccount') && this.$hasPerm('xpack.change_syncinstancetask')
      )
    },
    updateTaskData(data) {
      this.$axios
        .patch(`/api/v1/xpack/cloud/sync-instance-tasks/${this.object.task.id}/`, data)
        .then((res) => {
          Object.assign(this.object.task, res)
          this.$message.success(this.$tc('UpdateSuccessMsg'))
        })
        .catch((err) => {
          this.$message.error(this.$tc('UpdateErrorMsg' + ' ' + err))
        })
    }
  }
}
</script>

<style scoped lang="scss">
:deep(.el-card__body) {
  padding: 10px 20px 20px 20px;

  .el-form {
    margin-top: unset;
  }
}
</style>
