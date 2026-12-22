<template>
  <CategoryList v-bind="tableConfig" />
</template>

<script>
import CategoryList from './components/CategoryList'

export default {
  components: {
    CategoryList
  },
  data() {
    return {
      tableConfig: {
        category: 'gpt',
        url: '/api/v1/assets/gpts/'
      }
    }
  }
}
</script>
