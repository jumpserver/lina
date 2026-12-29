<template>
  <div class="inline-script-editor">
    <CodeEditor v-bind="$attrs" :options="disabled ? { ...options, readOnly: true } : options" />
    <div class="editor-actions">
      <el-button link @click="showHelpDialog = true">
        <template #icon><QuestionFilled /></template>
        {{ $t('BuiltinVariable') }}
      </el-button>
      <LoadTemplateLink
        :disabled="disabled || options.readOnly"
        @select="$emit('select', $event)"
      />
    </div>
    <VariableHelpDialog v-if="showHelpDialog" v-model:visible="showHelpDialog" />
  </div>
</template>

<script>
import CodeEditor from '@/components/Form/FormFields/CodeEditor.vue'
import { VariableHelpDialog } from '../asyncComponents'
import LoadTemplateLink from './LoadTemplateLink.vue'

export default {
  components: { CodeEditor, LoadTemplateLink, VariableHelpDialog },
  inheritAttrs: false,
  props: {
    disabled: Boolean,
    options: { type: Object, default: () => ({}) }
  },
  emits: ['select'],
  data() {
    return { showHelpDialog: false }
  }
}
</script>

<style scoped lang="scss">
.inline-script-editor {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color);

  :deep(.code-editor > .el-form) {
    display: none;
  }

  :deep(.code-editor .editor .cm-editor) {
    border: 0;
  }
}

.editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px 12px;
  padding: 5px 10px;
  border-top: 1px solid var(--color-border);
  line-height: normal;

  > .el-button {
    margin-right: auto;
  }
}
</style>
