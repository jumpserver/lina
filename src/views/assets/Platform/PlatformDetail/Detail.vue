<template>
  <TwoCol>
    <AutoDetailCard :fields="detailFields" :object="object" :url="url" />
    <template #right>
      <QuickActions :actions="quickActions" type="primary" />
      <ActionPanel icon="nav-network" :title="$tc('Protocols')">
        <PlatformProtocolSelector
          v-if="protocolChoices"
          v-model="visibleProtocols"
          :choices="protocolChoices"
          :asset-type="object.type?.value || object.type"
          :readonly="!canEdit"
        />
        <el-button
          v-if="canEdit"
          size="small"
          style="margin-top: 10px"
          type="primary"
          @click="updateProtocols"
        >
          {{ $t('Update') }}
        </el-button>
      </ActionPanel>
      <PlatformDetailUpdateDialog
        v-if="visible"
        v-model:visible="visible"
        :object="object"
        :show-fields="fields"
      />
    </template>
  </TwoCol>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import QuickActions from '@/components/Common/QuickActions'
import PlatformDetailUpdateDialog from './PlatformDetailUpdateDialog'
import PlatformProtocolSelector from '../PlatformProtocolSelector.vue'
import { getVisiblePlatformProtocols } from '../../assetProtocols'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'

export default {
  name: 'Detail',
  components: {
    TwoCol,
    ActionPanel,
    QuickActions,
    AutoDetailCard,
    PlatformProtocolSelector,
    PlatformDetailUpdateDialog
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      visible: false,
      fields: ['gateway_enabled'],
      quickActions: [],
      url: `/api/v1/assets/platforms/${this.object.id}/`,
      detailFields: [
        'id',
        'name',
        'charset',
        'internal',
        {
          key: this.$t('Type'),
          value: `${this.object.category?.label}/${this.object.type?.label}`
        },
        'su_method',
        'date_created',
        'date_updated',
        'created_by',
        'updated_by',
        'comment'
      ],

      protocolChoices: null,
      visibleProtocols: [],
      constraints: {},
      canEdit: !this.object['internal'] && this.$hasPerm('assets.change_platform')
    }
  },
  watch: {
    'object.protocols': {
      immediate: true,
      handler(protocols) {
        this.visibleProtocols = getVisiblePlatformProtocols(protocols, this.object.internal)
      }
    }
  },
  async mounted() {
    await this.getTypeConstraints()
    await this.setQuickActions()
  },
  methods: {
    updateProtocols() {
      const url = `/api/v1/assets/platforms/${this.object.id}/`
      this.$axios.patch(url, { protocols: this.visibleProtocols }).then(() => {
        this.$message.success(this.$tc('UpdateSuccessMsg'))
      })
    },
    async getTypeConstraints() {
      const category = this.object.category.value
      const type = this.object.type.value
      const url = `/api/v1/assets/categories/constraints/?category=${category}&type=${type}`
      const constraints = await this.$axios.get(url)
      this.protocolChoices = getVisiblePlatformProtocols(
        constraints.protocols,
        this.object.internal
      )
      this.constraints = constraints
    },
    async setQuickActions() {
      const { object } = this
      const quickActions = [
        {
          title: this.$t('EnableGateway'),
          type: 'switch',
          attrs: {
            label: this.$t('Update'),
            model: object['gateway_enabled'],
            disabled: !this.canEdit || this.constraints['gateway_enabled'] === false
          },
          callbacks: Object.freeze({
            change: (val) => {
              const data = { gateway_enabled: val }
              this.$axios.patch(`/api/v1/assets/platforms/${object.id}/`, data).then((res) => {
                this.$message.success(this.$tc('UpdateSuccessMsg'))
              })
            }
          })
        },
        {
          title: this.$t('SuEnabled'),
          type: 'switch',
          attrs: {
            model: object['su_enabled'],
            disabled: !this.canEdit || this.constraints['su_enabled'] === false
          },
          callbacks: Object.freeze({
            change: (val) => {
              const data = { su_enabled: val }
              this.$axios.patch(`/api/v1/assets/platforms/${object.id}/`, data).then((res) => {
                this.$message.success(this.$tc('UpdateSuccessMsg'))
              })
            }
          })
        },
        {
          title: this.$t('SyncProtocolToAsset'),
          attrs: {
            type: 'primary',
            label: this.$t('Sync'),
            disabled: !this.canEdit
          },
          callbacks: Object.freeze({
            click: async () => {
              try {
                await this.$confirm(this.$t('overwriteProtocolsAndPortsMsg'), this.$t('Confirm'), {
                  confirmButtonText: this.$t('Confirm'),
                  cancelButtonText: this.$t('Cancel'),
                  type: 'warning'
                })
              } catch (e) {
                return
              }
              const data = { platform_id: this.object.id }
              this.$axios
                .post('/api/v1/assets/assets/sync-platform-protocols/', data)
                .then((res) => {
                  this.$message.success(this.$tc('UpdateSuccessMsg'))
                })
            }
          })
        }
      ]
      this.quickActions = quickActions
    }
  }
}
</script>

<style lang="scss" scoped></style>
