<template>
  <Page
    :content-centered="false"
    v-bind="pageAttrs"
    :class="['create-update-page', { drawer: drawer }]"
  >
    <IBox>
      <slot name="form-header" />
      <GenericCreateUpdateForm v-bind="$attrs" ref="createUpdateForm">
        <template v-if="$slots['form-actions']" #form-actions="actions">
          <slot name="form-actions" v-bind="actions" />
        </template>
      </GenericCreateUpdateForm>
    </IBox>
  </Page>
</template>
<script>
import IBox from '@/components/Common/IBox'
import Page from '@/layout/components/Page'
import pagePresentation from '../pagePresentation'
import GenericCreateUpdateForm from '../GenericCreateUpdateForm'

export default {
  name: 'GenericCreateUpdatePage',
  components: {
    Page,
    IBox,
    GenericCreateUpdateForm
  },
  mixins: [pagePresentation],
  computed: {
    pageAttrs() {
      return {
        ...this.$attrs,
        hideHeading: this.drawer
      }
    }
  },
  methods: {
    hasUnsavedChanges(ignoredFields) {
      return this.$refs.createUpdateForm?.hasUnsavedChanges(ignoredFields) || false
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.ibox) {
  margin: 0 10px 30px 0;

  .el-card__body {
    padding-top: 3px;
    padding-bottom: 60px;
  }
}

:global(html.dark .create-update-page .ibox) {
  --el-card-bg-color: var(--panel-background-color);
  --el-fill-color-blank: var(--panel-background-color);
}

.drawer :deep(.page-heading) {
  display: none;
}

// Long drawer forms keep their submit actions in view instead of at the far end.
// Only the page form's own button row sticks; nested forms keep theirs in flow.
.drawer :deep(.data-form-container > .el-form > .form-buttons) {
  position: sticky;
  bottom: 0;
  z-index: 3;
  margin-top: 16px;
  padding-block: 12px;
  background: var(--el-card-bg-color, var(--el-bg-color));
  box-shadow: 0 -1px 0 var(--el-border-color-lighter);
}
</style>
