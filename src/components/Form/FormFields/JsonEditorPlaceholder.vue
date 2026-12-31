<template>
  <div
    class="json-editor json-editor--placeholder"
    :class="{ 'json-editor--settings': settingsStyle }"
    aria-busy="true"
  >
    <div class="json-editor-toolbar">
      <span v-if="settingsStyle" class="json-editor-format" aria-hidden="true">&nbsp;</span>
      <span class="format-btn-placeholder" aria-hidden="true" />
    </div>
    <div class="cm-editor json-editor-placeholder__body" />
  </div>
</template>

<script>
export default {
  name: 'JsonEditorPlaceholder',
  props: {
    settingsStyle: Boolean,
    value: {
      type: [String, Object, Array, Number, Boolean],
      default: () => ({})
    }
  },
  emits: ['change', 'input', 'update:modelValue'],
  methods: {
    // Keep template-ref consumers (e.g. WebhookNotification.readJsonEditor) safe
    // if save is triggered before the async CodeMirror chunk finishes loading.
    parseEditorValue() {
      if (typeof this.value === 'string') {
        return this.value.trim() ? JSON.parse(this.value) : {}
      }
      return this.value ?? {}
    }
  }
}
</script>

<style lang="scss" scoped>
.json-editor--placeholder {
  width: 100%;
  min-width: 0;
}

.json-editor--placeholder .json-editor-placeholder__body {
  display: inline-flex;
  width: 100%;
  vertical-align: top;
}

.json-editor--placeholder.json-editor--settings {
  .json-editor-toolbar {
    display: flex;
    align-items: center;
    padding: 5px 7px;
    border: 1px solid var(--el-border-color);
    border-bottom: 0;
    border-radius: 6px 6px 0 0;
    background: var(--el-fill-color-light);
  }

  .json-editor-format {
    font-size: 12px;
    line-height: 1.5;
  }

  .format-btn-placeholder {
    display: inline-block;
    height: 28px;
    width: 1px;
  }

  .json-editor-placeholder__body {
    height: 180px;
    border: 1px solid var(--el-border-color);
    border-radius: 0 0 6px 6px;
    background: var(--el-bg-color);
  }
}

.json-editor--placeholder:where(:not(.json-editor--settings)) {
  border: 1px solid var(--el-border-color, #e5e6e7);
  border-radius: 4px;
  background: var(--el-bg-color);
  overflow: hidden;

  .json-editor-toolbar {
    display: flex;
    align-items: center;
    height: 32px;
    padding: 0 8px;
    background-color: var(--el-fill-color-light, #f5f6f7);
    border-bottom: 1px solid var(--el-border-color, #e5e6e7);
  }

  .format-btn-placeholder {
    display: inline-block;
    width: 24px;
    height: 24px;
  }

  .json-editor-placeholder__body {
    height: 240px;
    background: var(--el-bg-color);
  }
}
</style>
