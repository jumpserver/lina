<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="instance"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="instance" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import { buildPlatformHeading } from './heading'
import Detail from './Detail.vue'
import Automation from './Automation.vue'
import Assets from './Assets.vue'

export default {
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    Automation,
    Assets
  },
  data() {
    return {
      instance: {},
      actions: {},
      config: {
        url: '/api/v1/assets/platforms/',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('AssetManagement'),
            name: 'Assets'
          },
          {
            title: this.$t('Automation'),
            name: 'Automation'
          }
        ],
        actions: {
          canUpdate: () => {
            return !this.instance.internal && this.$hasPerm('assets.change_platform')
          },
          canDelete: () => {
            return !this.instance.internal && this.$hasPerm('assets.delete_platform')
          },
          updateCallback: () => {
            const { id, type, category } = this.instance
            this.$router.push({
              name: 'PlatformUpdate',
              params: { id },
              query: {
                type: type.value,
                category: category.value
              }
            })
          }
        },
        hasRightSide: this.$context.get('id') > 7
      }
    }
  },
  computed: {
    heading() {
      return buildPlatformHeading(this, this.instance)
    },
    hasRightSide() {
      return this.$context.get('id') > 7
    }
  }
}
</script>
