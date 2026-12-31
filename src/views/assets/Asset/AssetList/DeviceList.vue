<template>
  <CategoryList v-bind="config" :table-config="tableConfig" />
</template>

<script>
import CategoryList from './components/CategoryList'

export default {
  components: {
    CategoryList
  },
  data() {
    return {
      config: {
        url: '/api/v1/assets/devices/',
        category: 'device'
      },
      tableConfig: {
        columnsExclude: ['date_verified']
      }
    }
  }
}
</script>
