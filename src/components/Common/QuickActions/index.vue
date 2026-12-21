<template>
  <ActionPanel v-if="visibleActions.length" :icon="icon" :title="title" class="quick-actions">
    <ActionItem
      v-for="action in visibleActions"
      :key="action.key || action.title"
      :action="action"
    />
  </ActionPanel>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import ActionItem from './action.vue'

// 查看 views/users/users/UserDetail/UserInfo.vue 使用样例
export default {
  name: 'QuickActions',
  components: {
    ActionPanel,
    ActionItem
  },
  computed: {
    visibleActions() {
      return this.actions.filter((action) => action && (action.has === undefined || action.has))
    }
  },
  props: {
    icon: { type: String, default: 'nav-bolt' },
    fa: {
      type: String,
      default: ''
    },
    title: {
      type: String,
      default() {
        return 'QuickUpdate'
      }
    },
    actions: {
      type: Array,
      default: () => []
    }
  }
}
</script>

<style scoped>
.quick-actions :deep(> .el-card__body) {
  padding-block: 4px;
}
</style>
