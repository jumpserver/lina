<template>
  <GenericCreateUpdatePage v-bind="$data" @get-object-done="getObjectDone" />
</template>

<script>
import GenericCreateUpdatePage from '@/layout/components/GenericCreateUpdatePage'
import { cleanTemplateForm, templateFields, templateFieldsMeta } from './const.js'

export default {
  name: 'GatewayCreateUpdate',
  components: {
    GenericCreateUpdatePage
  },
  data() {
    const vm = this
    const isUpdate = vm.$route.path.indexOf('/update') > -1 && vm.$route.params?.id
    const formFields = templateFields(vm)
    for (const [key, value] of formFields) {
      if (key === vm.$t('Secret')) {
        isUpdate && value.push('is_sync_account')
      }
    }
    return {
      initial: {
        secret_type: 'password',
        push_params: {}
      },
      url: '/api/v1/accounts/account-templates/',
      hasDetailInMsg: false,
      fields: formFields,
      fieldsMeta: {
        ...templateFieldsMeta(vm),
        is_sync_account: {
          label: this.$t('SyncUpdateAccountInfo'),
          el: {
            icon: 'fa fa-external-link',
            type: 'primary',
            size: 'small'
          },
          component: 'el-button',
          on: {
            click: () => {
              vm.$router.push({
                name: 'AccountTemplateDetail',
                query: {
                  tab: 'Account'
                }
              })
            }
          }
        }
      },
      cleanFormValue: cleanTemplateForm,
      createSuccessNextRoute: { name: 'AccountTemplateList' },
      updateSuccessNextRoute: { name: 'AccountTemplateList' }
    }
  },
  methods: {
    getObjectDone(obj) {
      if (obj.secret_type.value === 'ssh_key' && obj.secret_strategy?.value === 'random') {
        this.fieldsMeta.ssh_key_rules.el.originalRules = { ...obj.ssh_key_rules }
      }
      // 编辑回显不会触发 input，原地更新与平台选择器共用的数组。
      const platforms = this.fieldsMeta.push_params.el.platforms
      platforms.splice(0, platforms.length, ...(obj.platforms || []))
      if (['token', 'access_key', 'api_key', 'ssh_certificate'].includes(obj.secret_type.value)) {
        this.fieldsMeta.auto_push.el.disabled = true
      }
    }
  }
}
</script>
