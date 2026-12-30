<template>
  <TwoCol>
    <AutoDetailCard v-bind="basicInfoConfig" />
    <AutoDetailCard v-bind="specInfoConfig" v-if="isShowSpecInfo" />
    <AutoDetailCard v-bind="customInfoConfig" />
    <AutoDetailCard v-bind="gatheredInfoConfig" />
    <template #right>
      <QuickActions :actions="quickActions" type="primary" />
      <RelationCard
        v-if="$hasPerm('assets.change_asset')"
        v-bind="nodeRelationConfig"
        ref="NodeRelation"
        type="info"
      />
      <RelationCard
        v-if="$hasPerm('assets.change_asset')"
        v-bind="labelConfig"
        ref="LabelRelation"
        type="warning"
      />
    </template>
  </TwoCol>
</template>

<script>
import { h } from 'vue'
import { secondaryAddressTypeLabel } from '@/views/assets/secondaryAddresses'
import AssetAddress from './components/AssetAddress.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import { QuickActions, RelationCard } from '@/components/'
import { runAssetTask } from '@/views/assets/Asset/runAssetTask'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'

export default {
  name: 'Detail',
  components: {
    TwoCol,
    AutoDetailCard,
    QuickActions,
    RelationCard
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const vm = this
    const nodes = Array.isArray(this.object.nodes) ? this.object.nodes : []
    const labels = Array.isArray(this.object.labels) ? this.object.labels : []
    return {
      quickActions: [
        {
          title: this.$t('IsActive'),
          type: 'switch',
          attrs: {
            label: this.$t('Test'),
            model: this.object.is_active,
            disabled: !vm.$hasPerm('assets.change_asset')
          },
          callbacks: {
            change: function (val) {
              const category = this.object.category.value
              const normalizedCategory = category === 'ds' ? 'directorie' : category
              this.$axios
                .patch(`/api/v1/assets/${normalizedCategory}s/${this.object.id}/`, {
                  is_active: val
                })
                .then((res) => {
                  this.$message.success(this.$tc('UpdateSuccessMsg'))
                })
                .catch((err) => {
                  this.$message.error(this.$tc('UpdateErrorMsg' + ' ' + err))
                })
            }.bind(this)
          }
        },
        {
          title: this.$t('RefreshHardware'),
          attrs: {
            type: 'primary',
            label: this.$t('Refresh'),
            disabled:
              !vm.$hasPerm('assets.refresh_assethardwareinfo') ||
              !this.object['auto_config'].gather_facts_enabled ||
              !this.object['auto_config'].ansible_enabled ||
              this.$store.getters.currentOrgIsRoot
          },
          callbacks: {
            click: function () {
              return runAssetTask(`/api/v1/assets/assets/${this.object.id}/tasks/`, {
                action: 'refresh'
              })
            }.bind(this)
          }
        },
        {
          title: this.$t('TestAssetsConnective'),
          attrs: {
            type: 'primary',
            label: this.$t('Test'),
            disabled:
              !vm.$hasPerm('assets.test_assetconnectivity') ||
              !this.object['auto_config'].ansible_enabled ||
              !this.object['auto_config']['ping_enabled'] ||
              this.$store.getters.currentOrgIsRoot
          },
          callbacks: {
            click: function () {
              return runAssetTask(`/api/v1/assets/assets/${this.object.id}/tasks/`, {
                action: 'test'
              })
            }.bind(this)
          }
        }
      ],
      nodeRelationConfig: {
        icon: 'nav-nodes',
        title: this.$t('Node'),
        objectsAjax: {
          url: '/api/v1/assets/nodes/',
          transformOption: (item) => {
            return { label: item.full_value, value: item.id }
          }
        },
        hasObjectsId: nodes.map((i) => i.id),
        performAdd: (items) => {
          const newData = []
          const value = this.$refs.NodeRelation?.iHasObjects || []
          value.map((v) => {
            newData.push(v.value)
          })
          const relationUrl = `/api/v1/assets/assets/${this.object.id}/`
          items.map((v) => {
            newData.push(v.value)
          })
          return this.$axios.patch(relationUrl, { nodes: newData })
        },
        performDelete: (item) => {
          const itemId = item.value
          const newData = []
          const value = this.$refs.NodeRelation?.iHasObjects || []
          value.map((v) => {
            if (v.value !== itemId) {
              newData.push(v.value)
            }
          })
          const relationUrl = `/api/v1/assets/assets/${this.object.id}/`
          return this.$axios.patch(relationUrl, { nodes: newData })
        }
      },
      labelConfig: {
        icon: 'nav-tag',
        title: this.$t('Tags'),
        allowCreate: true,
        objectsAjax: {
          url: '/api/v1/labels/labels/',
          transformOption: (item) => {
            const label = `${item.name}: ${item.value}`
            return { label: label, value: item.id }
          }
        },
        hasObjectsId: labels.map((item) => item.id),
        performAdd: (items) => {
          const newData = []
          const value = this.$refs.LabelRelation?.iHasObjects || []
          value.map((v) => newData.push(v.label))
          const relationUrl = `/api/v1/assets/assets/${this.object.id}/`
          items.map((v) => newData.push(v.label))
          return this.$axios.patch(relationUrl, { labels: newData })
        },
        performDelete: (item) => {
          const itemId = item.value
          const value = this.$refs.LabelRelation?.iHasObjects || []
          const newData = value.filter((v) => v.value !== itemId).map((v) => v.value)
          const relationUrl = `/api/v1/assets/assets/${this.object.id}/`
          return this.$axios.patch(relationUrl, { labels: newData })
        }
      },
      basicInfoConfig: {
        url: `/api/v1/assets/assets/${this.object.id}/`,
        object: this.object,
        fields: [
          'id',
          'name',
          'category',
          'type',
          {
            name: 'address',
            key: this.$t('AssetPrimaryAddress'),
            value: this.object.address,
            formatter: (item, address) => h(AssetAddress, { address })
          },
          ...(Object.keys(vm.object.secondary_addresses || {}).length
            ? ['secondary_addresses']
            : []),
          'platform',
          'owner',
          'protocols',
          'zone',
          'directory_services',
          'is_active',
          'date_created',
          'date_updated',
          'created_by',
          'comment'
        ],
        formatters: {
          secondary_addresses: (item, addresses) =>
            Object.entries(addresses).map(([address, type]) =>
              h(AssetAddress, {
                key: address,
                address,
                typeLabel: secondaryAddressTypeLabel(type, vm.$t)
              })
            ),
          protocols: () => {
            return vm.object.protocols
              .map(
                (i) =>
                  (this.object.address.startsWith('https://') ? 'https' : i.name) + '/' + i.port
              )
              .join(', ')
          }
        }
      },
      specInfoConfig: {
        title: this.$t('SpecificInfo'),
        url: `/api/v1/assets/assets/${this.object.id}/`,
        object: this.object,
        nested: 'spec_info',
        showUndefined: true
      },
      customInfoConfig: {
        title: this.$t('CustomInfo'),
        url: `/api/v1/assets/assets/${this.object.id}/`,
        object: this.object,
        nested: 'custom_info',
        showUndefined: false
      },
      gatheredInfoConfig: {
        url: `/api/v1/assets/hosts/${this.object.id}/`,
        title: this.$t('HardwareInfo'),
        object: this.object,
        nested: 'gathered_info',
        showUndefined: false
      }
    }
  },
  computed: {
    isShowSpecInfo() {
      const object = this.object
      const type = object.type.value
      const autofill = object.spec_info?.autofill
      return (
        !(type === 'website' && autofill === 'script') &&
        Object.keys(object.spec_info || {}).length > 0
      )
    }
  },
  mounted() {},
  methods: {}
}
</script>

<style lang="scss" scoped></style>
