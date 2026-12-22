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
        category: 'database',
        url: '/api/v1/assets/databases/',
        headerActions: {
          extraActions: [
            {
              name: this.$t('CloudSync'),
              title: this.$t('CloudSync'),
              icon: 'cloud-provider',
              has: () => this.$hasPerm('xpack.view_cloudaccount') && this.$hasLicense(),
              callback: () =>
                this.$router.push({ name: 'CloudAccountList', query: { category: 'database' } })
            }
          ]
        },
        helpMessage: this.$t('DatabaseConnectivityTestHelpMessage')
      }
    }
  }
}
</script>
