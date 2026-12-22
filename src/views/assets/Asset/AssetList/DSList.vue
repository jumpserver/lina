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
        url: '/api/v1/assets/directories/',
        category: 'ds',
        helpMessage: this.$t('DirectoryServiceHelpMessage')
      }
    }
  }
}
</script>
