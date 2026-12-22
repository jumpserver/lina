<template>
  <GenericCreateUpdatePage
    v-bind="$data"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :initial="initial"
    :url="url"
  />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import ResourceSelect from '@/components/Form/FormFields/ResourceSelect'
import NodeSelect from '@/components/Form/FormFields/NodeSelect'
import AccountFormatter from './components/AccountFormatter'
import ExpireNoticePolicy from './components/ExpireNoticePolicy.vue'
import ExpireSoonNoticeMinutes from './components/ExpireSoonNoticeMinutes.vue'
import PermissionActions from './components/PermissionActions.vue'
import { AllAccount } from '../const'
import ProtocolsSelect from '@/components/Form/FormFields/AllOrSpec.vue'
import {
  hydrateExpireNoticeFormValue,
  isExpireSoonNoticeAtFuture,
  isPositiveInteger,
  normalizeExpireNoticePayload
} from './expireSoonNotice'

function normalizeResourceIds(values) {
  if (!Array.isArray(values)) {
    return []
  }
  return values
    .map((item) => {
      if (item && typeof item === 'object') {
        return item.id ?? item.pk ?? item.value
      }
      return item
    })
    .filter((item) => item !== undefined && item !== null && item !== '')
}

export default {
  name: 'AccountFormatter',
  components: {
    GenericCreateUpdatePage
  },
  data() {
    const nodesInitial = []
    if (this.$route.query['node_id']) {
      nodesInitial.push(this.$route.query.node_id)
    }
    const assetsInitial = []
    if (this.$route.query['asset_id']) {
      assetsInitial.push(this.$route.query.asset_id)
    }
    return {
      initial: {
        nodes: nodesInitial,
        assets: assetsInitial,
        accounts: [AllAccount],
        protocols: ['all'],
        expire_notice_policy: '',
        expire_soon_notice_switch: false,
        expire_soon_notice_minutes: null
      },
      fields: [
        [this.$t('Basic'), ['name']],
        // [this.$t('Resource'), ['users', 'user_groups']],
        [this.$t('User'), ['users', 'user_groups']],
        [this.$t('Asset'), ['assets', 'nodes']],
        [this.$t('Account'), ['accounts']],
        [this.$t('Protocol'), ['protocols']],
        [this.$t('Action'), ['actions']],
        [
          this.$t('ValidityPeriod'),
          [
            'date_start',
            'date_expired',
            'expire_notice_policy',
            'expire_soon_notice_switch',
            'expire_soon_notice_minutes'
          ]
        ],
        [this.$t('Other'), ['is_active', 'comment']]
      ],
      url: '/api/v1/perms/asset-permissions/',
      createSuccessNextRoute: { name: 'AssetPermissionDetail' },
      fieldsMeta: {
        users: {
          type: 'resourceSelect',
          component: ResourceSelect,
          rules: [
            {
              required: false
            }
          ],
          el: {
            value: [],
            url: '/api/v1/users/users/?fields_size=mini',
            resourceName: this.$t('Users')
          }
        },
        user_groups: {
          type: 'resourceSelect',
          component: ResourceSelect,
          rules: [
            {
              required: false
            }
          ],
          el: {
            value: [],
            url: '/api/v1/users/groups/?fields_size=mini',
            resourceName: this.$t('UserGroups')
          }
        },
        assets: {
          type: 'resourceSelect',
          component: ResourceSelect,
          rules: [
            {
              required: false
            }
          ],
          el: {
            value: [],
            url: '/api/v1/assets/assets/?fields_size=mini',
            resourceName: this.$t('Assets'),
            nodeFilter: {
              treeUrl: '/api/v1/assets/nodes/children/tree/?asset_amount=0&all=all',
              typeTreeUrl: '/api/v1/assets/nodes/category/tree/?count_resource=none',
              includeDescendants: true
            }
          }
        },
        nodes: {
          type: 'nodeSelect',
          component: NodeSelect,
          rules: [
            {
              required: false
            }
          ],
          el: {
            value: [],
            url: '/api/v1/assets/nodes/?fields_size=mini',
            treeUrl: '/api/v1/assets/nodes/children/tree/?asset_amount=0&all=all',
            resourceName: this.$t('Nodes')
          }
        },
        protocols: {
          component: ProtocolsSelect,
          rules: [
            {
              type: 'array',
              required: true,
              message: this.$t('FieldRequiredError'),
              trigger: 'change'
            }
          ],
          el: {
            resource: this.$t('Protocols'),
            select2: {
              options: []
            }
          }
        },
        accounts: {
          type: 'input',
          component: AccountFormatter,
          el: {
            enableExcludeAccounts: true,
            enableNoneAccount: true,
            assets: [],
            nodes: []
          },
          hidden: (formValue) => {
            this.fieldsMeta.accounts.el.assets = normalizeResourceIds(formValue.assets)
            this.fieldsMeta.accounts.el.nodes = normalizeResourceIds(formValue.nodes)
          }
        },
        actions: {
          component: PermissionActions,
          label: this.$t('Action'),
          helpText: this.$t('ActionsTips'),
          el: {
            expandAll: true
          }
        },
        date_start: {},
        date_expired: {},
        expire_notice_policy: {
          component: ExpireNoticePolicy,
          label: this.$t('SystemExpireNotice')
        },
        expire_soon_notice_switch: {
          type: 'switch',
          label: this.$t('ExpireSoonNotice'),
          helpTip: this.$t('ExpireSoonNoticeHelpText'),
          el: {
            style: { marginTop: '4px' }
          }
        },
        expire_soon_notice_minutes: {
          component: ExpireSoonNoticeMinutes,
          label: this.$t('ExpireSoonNoticeMinutes'),
          el: {},
          hidden: (formValue, field) => {
            field.el.dateExpired = formValue.date_expired
            field.el.disabled = !formValue.expire_soon_notice_switch
            return !formValue.expire_soon_notice_switch
          },
          rules: [
            {
              validator: (rule, value, callback, source) => {
                if (
                  source.expire_soon_notice_switch &&
                  (!isPositiveInteger(value) ||
                    !isExpireSoonNoticeAtFuture(source.date_expired, value))
                ) {
                  callback(new Error(this.$t('ExpireSoonNoticeFutureError')))
                  return
                }
                callback()
              },
              trigger: ['blur', 'change']
            }
          ]
        },
        comment: {},
        is_active: {
          type: 'checkbox'
        }
      },
      afterGetFormValue(value) {
        return hydrateExpireNoticeFormValue(value)
      },
      cleanFormValue(value) {
        if (!Array.isArray(value.accounts)) {
          value.accounts = value.accounts ? value.accounts.split(',') : []
        }
        return normalizeExpireNoticePayload(value)
      }
    }
  },
  computed: {
    protocolScope() {
      const { assets, nodes } = this.fieldsMeta.accounts.el
      return JSON.stringify([assets, nodes])
    }
  },
  watch: {
    protocolScope: {
      immediate: true,
      async handler(scope) {
        const [assets, nodes] = JSON.parse(scope)
        const select = this.fieldsMeta.protocols.el.select2
        select.options = []
        const options = await this.$axios.post('/api/v1/assets/assets/protocol-options/', {
          assets,
          nodes
        })
        if (scope === this.protocolScope) select.options = options
      }
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.el-tree) {
  padding: 5px 0;
}
</style>
