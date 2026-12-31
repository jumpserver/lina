<template>
  <el-link type="default" underline="never" @click="visible = true">
    {{ $t('OpsInventory.ManageTargetsInDetail') }}
  </el-link>
  <Drawer
    v-if="visible"
    v-model:visible="visible"
    :component="detailDrawer"
    :component-props="detailProps"
    :title="$t('OpsInventory.Detail')"
    :has-footer="false"
  />
</template>

<script>
import Drawer from '@/components/Drawer/index.vue'

export default {
  name: 'InventoryTargetLink',
  components: { Drawer },
  inheritAttrs: false,
  props: { modelValue: { type: String, required: true } },
  data() {
    return {
      visible: false,
      detailDrawer: () => import('../InventoryDetail/index.vue')
    }
  },
  computed: {
    detailProps() {
      const id = this.modelValue
      return {
        drawerContext: {
          isDrawer: true,
          action: 'detail',
          routeName: 'InventoryDetail',
          id,
          params: { id },
          query: { tab: 'InventoryTargetsTab' },
          row: {},
          col: {}
        }
      }
    }
  }
}
</script>
