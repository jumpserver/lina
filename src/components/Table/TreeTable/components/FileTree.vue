<template>
  <div>
    <TreePanel
      component="el-tree"
      :show-header="false"
      :data="data"
      :props="defaultProps"
      @node-click="handleNodeClick"
    />
  </div>
</template>

<script>
import TreePanel from '@/components/Tree/TreePanel/index.vue'
export default {
  name: 'FileTree',
  components: { TreePanel },
  data() {
    return {
      data: [
        {
          label: 'roles',
          children: [
            {
              label: 'a.yml'
            }
          ]
        },
        {
          label: 'vars',
          children: [
            {
              label: 'a.yml'
            }
          ]
        },
        {
          label: 'main.yml'
        }
      ],
      defaultProps: {
        children: 'children',
        label: 'label'
      }
    }
  },
  methods: {
    handleNodeClick(data) {}
  }
}
</script>

<style scoped></style>
