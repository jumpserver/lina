<template>
  <ChoicesFormatter v-bind="$props" :formatter-args-default="iFormatterArgsDefault" />
</template>

<script>
import ChoicesFormatter from './ChoicesFormatter.vue'

export default {
  name: 'TaskStatusFormatter',
  components: {
    ChoicesFormatter
  },
  extends: ChoicesFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          faChoices: {
            ready: 'nav-clock',
            pending: 'nav-clock',
            running: 'status-loading',
            success: 'action-activate',
            failed: 'status-failure',
            error: 'status-error',
            canceled: 'action-disable'
          },
          classChoices: {
            success: 'text-primary',
            failed: 'text-danger',
            error: 'text-danger'
          },
          textChoices: {
            ready: 'Ready',
            pending: 'Pending',
            running: 'Running',
            success: 'Success',
            failed: 'Failed',
            error: 'Error',
            canceled: 'Canceled'
          }
        }
      }
    }
  },
  data() {
    return {
      iFormatterArgsDefault: Object.assign(
        {},
        ChoicesFormatter.formatterArgsDefault,
        this.formatterArgsDefault
      )
    }
  },
  mounted() {}
}
</script>

<style scoped></style>
