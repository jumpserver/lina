<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import CodeEditor from '@/components/Form/FormFields/CodeEditor'
import { GenericCreateUpdatePage } from '@/layout/components'
import Variable from '@/views/ops/Template/components/Variable'

export default {
  components: {
    GenericCreateUpdatePage
  },
  data() {
    return {
      url: '/api/v1/ops/scripts/',
      fields: [
        [this.$t('Basic'), ['name', 'module', 'args', 'variable']],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        module: 'shell',
        args: ''
      },
      fieldsMeta: {
        args: {
          component: CodeEditor
        },
        variable: {
          label: this.$t('OpsJobParameters.Parameters'),
          component: Variable
        }
      },
      createSuccessNextRoute: {
        name: 'ScriptList',
        query: { tab: 'projects' }
      },
      updateSuccessNextRoute: {
        name: 'ScriptList',
        query: { tab: 'projects' }
      },
      cleanFormValue(value) {
        const isClone = this?.action === 'clone'
        if (isClone) {
          value?.variable.map((item) => {
            delete item.id
            delete item.adhoc
          })
        }
        return value
      }
    }
  }
}
</script>

<style scoped></style>
