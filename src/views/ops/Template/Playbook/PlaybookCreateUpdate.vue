<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'

export default {
  components: {
    GenericCreateUpdatePage
  },
  data() {
    return {
      url: '/api/v1/ops/projects/',
      fields: [
        [this.$t('Basic'), ['name', 'variable']],
        [this.$t('Other'), ['comment']]
      ],
      fieldsMeta: {
        variable: {
          hidden: () => true
        }
      },
      createSuccessNextRoute: {
        name: 'ProjectList'
      },
      updateSuccessNextRoute: {
        name: 'ProjectList'
      },
      cleanFormValue(value) {
        const isClone = this?.action === 'clone'
        if (isClone) {
          value?.variable.map((item) => {
            delete item.id
            delete item.playbook
            delete item.job
          })
        }
        return value
      }
    }
  }
}
</script>

<style scoped></style>
