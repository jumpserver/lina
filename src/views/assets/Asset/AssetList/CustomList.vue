<template>
  <CategoryList v-bind="config" :help-message="helpMessage" />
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
  },
  computed: {
    helpMessage() {
      const hasPlatform = this.$store.state.assets.platforms.some(
        (platform) => platform.category.value === 'custom'
      )
      return hasPlatform
        ? this.$t('CustomHelpMessage')
        : this.$t('CustomPlatformSetupHint', { platforms: this.$t('PlatformList') })
    }
  }
}
</script>
