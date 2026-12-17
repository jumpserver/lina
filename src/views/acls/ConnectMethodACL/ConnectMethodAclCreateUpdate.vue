<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import rules from '@/components/Form/DataForm/rules'
import { ResourceSelect, Select2 } from '@/components/Form/FormFields'
import GenericCreateUpdatePage from '@/layout/components/GenericCreateUpdatePage'
import { assetJSONSelectMeta } from '@/views/assets/const'
import { userJSONSelectMeta } from '@/views/users/const'
import { toM2MJsonParams } from '@/utils/jms'

const methodOptionsUrl = '/api/v1/terminal/components/connect-methods/?flat=1&os=all&acl_options=1'

export default {
  name: 'ACLCreateUpdate',
  components: {
    GenericCreateUpdatePage
  },
  data() {
    return {
      initial: {},
      fields: [
        [this.$t('Basic'), ['name', 'priority']],
        [this.$t('Users'), ['users']],
        [this.$t('Asset'), ['assets']],
        [this.$t('ConnectMethod'), ['connect_methods']],
        [this.$t('Action'), ['action', 'reviewers']],
        [this.$t('Other'), ['is_active', 'comment']]
      ],
      fieldsMeta: {
        assets: assetJSONSelectMeta(this),
        users: userJSONSelectMeta(this, true),
        connect_methods: {
          component: Select2,
          hidden: (form, field) => {
            if (!field) return false
            const scope = form.assets
            let url = methodOptionsUrl
            if (
              (scope?.type === 'ids' && scope.ids?.length) ||
              (scope?.type === 'attrs' && scope.attrs?.length)
            ) {
              url += '&' + toM2MJsonParams(scope).join('=')
            }
            if (
              form.connect_methods?.some((method) => (method.value ?? method) === 'svnc_client')
            ) {
              url += '&selected=svnc_client'
            }
            field.el.url = url
            return false
          },
          el: {
            url: methodOptionsUrl,
            ajax: {
              processResults: (data) => {
                return {
                  results: data,
                  more: false
                }
              }
            }
          }
        },
        reviewers: {
          type: 'resourceSelect',
          component: ResourceSelect,
          hidden: (item) => item.action !== 'review',
          rules: [rules.RequiredChange],
          el: {
            value: [],
            url: '/api/v1/users/users/?fields_size=mini',
            resourceName: this.$t('Users')
          }
        }
      },
      url: '/api/v1/acls/connect-method-acls/'
    }
  },
  methods: {}
}
</script>

<style></style>
