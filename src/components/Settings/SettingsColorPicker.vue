<template>
  <el-color-picker
    ref="picker"
    class="settings-color-picker"
    :class="{ 'settings-color-picker--pointer': pointerInteraction }"
    :model-value="value"
    :disabled="disabled"
    :predefine="predefine"
    :popper-class="popperClass"
    show-alpha
    size="small"
    @change="$emit('change', $event ?? '')"
  />
</template>

<script>
import { useId } from 'vue'
import inputModality from './inputModality'
import './controlStyles.scss'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsColorPicker',
  inheritAttrs: false,
  mixins: [inputModality],
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    value: { type: String, default: '' },
    disabled: Boolean,
    predefine: { type: Array, default: () => [] }
  },
  emits: ['change'],
  setup() {
    return { popperId: `settings-color-${useId()}` }
  },
  data() {
    return { unregisterEditor: null }
  },
  computed: {
    popperClass() {
      return `settings-color-picker-panel ${this.popperId}${this.pointerInteraction ? ' settings-color-picker-panel--pointer' : ''}`
    }
  },
  mounted() {
    // Only this picker owns its teleported panel; other dialogs remain guarded.
    this.unregisterEditor = this.settingsEditorContext?.register(
      (target) => !!target.closest(`.${this.popperId}`)
    )
  },
  deactivated() {
    this.$refs.picker?.hide()
  },
  beforeUnmount() {
    this.unregisterEditor?.()
  }
}
</script>

<style lang="scss">
.settings-color-picker .el-color-picker__trigger,
.settings-color-picker-panel .el-button {
  border-radius: var(--list-corner-radius, 4px);
}
.settings-color-picker-panel {
  box-sizing: border-box;
  width: min(326px, calc(100vw - 24px));
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  overflow: auto;

  .el-color-picker-panel {
    box-sizing: border-box;
    width: 100%;
  }

  .el-color-svpanel {
    width: calc(100% - 20px);
  }

  .el-color-alpha-slider,
  .el-color-predefine {
    width: 100%;
  }

  .el-color-picker-panel__footer {
    flex-wrap: wrap;
    gap: 8px;

    .el-input {
      flex: 1 1 130px;
      width: auto;
      min-width: 0;
    }

    > div:not(.el-input) {
      margin-inline-start: auto;
    }
  }
}

.settings-color-picker.settings-color-picker--pointer:focus-visible:not(.is-disabled)
  .el-color-picker__trigger {
  outline: none;
}

.settings-color-picker--pointer.is-focused:not(:hover) .el-color-picker__trigger {
  border-color: var(--el-border-color);
}
</style>
