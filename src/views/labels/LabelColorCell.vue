<template>
  <el-popover
    v-model:visible="visible"
    v-bind="popover"
    :disabled="!editable"
    trigger="click"
    role="dialog"
  >
    <template #reference>
      <button
        ref="trigger"
        v-button-tooltip:bottom-start.cell="!visible && label.color"
        type="button"
        class="label-color-cell"
        :style="labelColors(label.color)"
        :aria-label="[$t('LabelColor'), label.name, label.value, label.color].join(' ')"
        :disabled="!editable"
      >
        <span v-if="editable" class="label-color-cell__chevron"><TreeChevron /></span>
      </button>
    </template>
    <form
      v-if="visible"
      class="label-color-editor"
      :aria-label="$t('LabelColor')"
      @submit.prevent="save"
      @keydown.esc.stop.prevent="!$event.isComposing && close()"
    >
      <LabelColorInput
        ref="input"
        v-model="draft"
        inline
        :disabled="saving"
        @update:model-value="error = ''"
        @blur="validate"
        @invalid="validate"
      >
        <LabelEditorActions
          :busy="saving"
          :disabled="!color || color === labelHex(label.color)"
          :submit-label="$t('Save')"
          @cancel="close"
        />
      </LabelColorInput>
      <div v-if="error" class="label-color-editor__error" role="alert">{{ error }}</div>
    </form>
  </el-popover>
</template>

<script>
import { bulkActionMenuProps } from '@/components/Table/actionMenu'
import { clearLabelPage, LABEL_API } from '@/components/Table/labelSelector'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import { searchScope } from '@/components/Table/searchScope'
import LabelColorInput from '@/components/Widgets/ILabel/LabelColorInput.vue'
import LabelEditorActions from '@/components/Widgets/ILabel/LabelEditorActions.vue'
import { labelHex, labelPalettePopover } from '@/components/Widgets/ILabel/colorPresets'
import { labelColors } from '@/components/Widgets/ILabel/labelColors'

export default {
  name: 'LabelColorCell',
  components: { LabelColorInput, LabelEditorActions, TreeChevron },
  props: {
    label: { type: Object, required: true },
    editable: Boolean
  },
  emits: ['saved'],
  data() {
    return {
      visible: false,
      saving: false,
      draft: '',
      error: '',
      popover: { ...bulkActionMenuProps, ...labelPalettePopover }
    }
  },
  computed: {
    color() {
      return labelHex(this.draft)
    }
  },
  watch: {
    visible(open) {
      if (!open) return
      // Initialize before rendering. A late popover event would overwrite fast input.
      this.error = ''
      this.draft = this.label.color || ''
      this.$nextTick(() => this.$refs.input?.focus())
    }
  },
  methods: {
    labelColors,
    labelHex,
    validate() {
      if (!this.color) this.error = this.$t('InvalidLabelColor')
    },
    close() {
      if (this.saving) return
      this.visible = false
      this.$refs.trigger?.focus({ preventScroll: true })
    },
    async save() {
      const color = this.color
      if (!this.editable || this.saving || !color || color === labelHex(this.label.color)) return
      const scope = searchScope(this.$route, this.$store.getters)
      this.saving = true
      try {
        await this.$axios.patch(LABEL_API + this.label.id + '/', { color })
        clearLabelPage(scope)
        this.$emit('saved', color)
        this.visible = false
      } catch {
        // The request layer reports the failure. Keep the draft for a retry.
        this.error = this.$t('UpdateErrorMsg')
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.label-color-cell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  // Keep the popover anchored to the swatch while the whole cell is clickable.
  box-sizing: border-box;
  width: 24px;
  height: 24px;
  border-radius: calc(var(--list-corner-radius, 4px) + 2px);
  background-color: var(--label-color);
  background-clip: content-box;
  color: var(--label-text);
  border: 0;
  padding: 2px;
  &__chevron {
    @include mixin.menu-chevron;
    display: inline-flex;
    opacity: 0;
  }

  &:is(:hover, :focus-visible, [aria-expanded='true']) &__chevron {
    opacity: 1;
  }

  &[aria-expanded='true'] .label-color-cell__chevron > svg {
    transform: rotate(270deg);
  }

  &:enabled {
    @include mixin.cell-link-hit-area;
    cursor: pointer;
  }

  &:enabled:hover {
    background-color: color-mix(in srgb, var(--label-color) 94%, black);
    outline: none;
  }

  &:enabled:focus-visible:not(:hover) {
    outline: 2px solid var(--el-text-color-regular);
    outline-offset: 2px;
  }
}

.label-color-editor {
  --label-action-size: 24px;
}
.label-color-editor__error {
  margin-top: 6px;
  color: var(--el-color-danger);
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
