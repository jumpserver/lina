<template>
  <GenericCreateUpdatePage
    :after-get-form-value="afterGetFormValue"
    :continue-clean-fields="continueCleanFields"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :has-detail-in-msg="false"
    :initial="initial"
    :on-perform-error="onPerformError"
    :url="url"
    @submit-success="onSubmitSuccess"
  />
</template>

<script>
import GenericCreateUpdatePage from '@/layout/components/GenericCreateUpdatePage'
import { clearLabelPage } from '@/components/Table/labelSelector'
import { searchScope } from '@/components/Table/searchScope'
import { getLabelCreateFormConfig } from './formConfig'

export default {
  name: 'LabelCreateUpdate',
  components: {
    GenericCreateUpdatePage
  },
  data() {
    return getLabelCreateFormConfig(this)
  },
  methods: {
    onSubmitSuccess() {
      clearLabelPage(searchScope(this.$route, this.$store.getters))
    }
  }
}
</script>

<style></style>
