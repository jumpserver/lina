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
        category: 'web',
        url: '/api/v1/assets/webs/',
        tableConfig: {
          columnsExclude: [
            'username_selector',
            'password_selector',
            'submit_selector',
            'success_selector',
            'interactive_selector',
            'script',
            'allowed_urls',
            'spec_info',
            'info',
            'auto_config'
          ],
          columnsMeta: {
            autofill: {
              width: '100px'
            }
          }
        },
        helpMessage: this.$t('WebHelpMessage')
      }
    }
  }
}
</script>
