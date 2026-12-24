<template>
  <CategoryList v-bind="config" />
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
        category: 'custom',
        url: '/api/v1/assets/customs/',
        tableConfig: {
          columnsExclude: [],
          columnsMeta: {
            autofill: {
              width: '100px'
            }
          }
        }
      }
    }
  }
}
</script>
