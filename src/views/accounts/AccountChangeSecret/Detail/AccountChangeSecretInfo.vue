<template>
  <TwoCol>
    <AutoDetailCard :fields="detailFields" :object="object" :url="url" />
    <template #right>
      <QuickActions :actions="quickActions" type="primary" />
    </template>
  </TwoCol>
</template>

<script lang="jsx">
import { reportRecipientsDetail } from '@/views/accounts/Automation/reportRecipients'
import { accountLabel, accountMatchLabel } from '../accountMatch'
import { QuickActions } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto.vue'
import { openTaskPage } from '@/utils/jms/index'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
export default {
  name: 'AccountChangeSecretInfo',
  components: {
    TwoCol,
    AutoDetailCard,
    QuickActions
  },
  props: {
    object: {
      type: Object,
      required: true,
      default: () => ({})
    }
  },
  data() {
    return {
      quickActions: [
        {
          title: this.$t('ManualExecution'),
          attrs: {
            type: 'primary',
            label: this.$t('Execute'),
            disabled: !this.$hasPerm('accounts.add_changesecretexecution') || !this.object.is_active
          },
          callbacks: {
            click: function () {
              this.$axios
                .post(`/api/v1/accounts/change-secret-executions/`, {
                  automation: this.object.id
                })
                .then((res) => {
                  openTaskPage(res['task'])
                })
            }.bind(this)
          }
        }
      ],
      url: `/api/v1/accounts/change-secret-automations/${this.object.id}`,
      detailFields: [
        'id',
        'name',
        {
          key: this.$t('ChangeSecretMatchMode'),
          value: accountMatchLabel(this.object.account_match_mode)
        },
        {
          key: this.$t('Accounts'),
          value: this.object.accounts.map(accountLabel).join(', ')
        },
        {
          key: this.$t('AssetsOfNumber'),
          value: this.object.assets.length
        },
        {
          key: this.$t('NodeOfNumber'),
          value: this.object.nodes.length
        },
        {
          key: this.$t('PasswordStrategy'),
          value: this.object.secret_strategy.label
        },
        {
          key: this.$t('Crontab'),
          value: this.object.crontab,
          formatter: (item, val) => {
            return <span>{this.object.is_periodic ? val : '-'}</span>
          }
        },
        {
          key: this.$t('Interval'),
          value: this.object.interval,
          formatter: (item, val) => {
            return <span>{this.object.is_periodic ? val : '-'}</span>
          }
        },
        'date_created',
        'date_updated',
        reportRecipientsDetail(this.object.recipients),
        'comment',
        'is_active'
      ]
    }
  },
  computed: {}
}
</script>

<style scoped></style>
