<template>
  <el-form
    v-bind="$attrs"
    ref="elForm"
    :model="value"
    class="el-form-renderer settings-form-grid"
    :style="{ '--settings-columns': columnTemplate }"
    @submit.prevent
  >
    <div
      v-for="column in layoutColumns"
      :key="column.id"
      class="settings-column"
      :style="columnStyle(column)"
    >
      <template v-for="block in column.blocks" :key="block.id">
        <slot v-if="block.group" :name="`section:${block.group.id}`" />
        <component
          :is="block.group?.formCard ? 'SettingsFormCard' : block.group ? 'SettingsCard' : 'div'"
          v-bind="cardProps(block.group)"
          :class="{ 'settings-field-block': !block.group }"
          :data-card-id="block.group?.id"
          @save="$emit('saveCard', block.group.id)"
          @reset="$emit('resetCard', block.group.id)"
        >
          <template v-if="block.group && $slots[`id:${block.group.id}`]" #header>
            <slot :name="`id:${block.group.id}`" />
          </template>
          <component
            :is="segment.disclosure ? 'SettingsDisclosure' : 'div'"
            v-for="segment in blockSegments(block)"
            v-show="!segment.disclosure || segment.items.some((item) => !isHidden(item))"
            :key="segment.id"
            v-bind="
              segment.disclosure
                ? {
                    title: $t(segment.disclosure.title),
                    expanded: isDisclosureExpanded(segment),
                    dirty: segment.items.some((item) => dirtyFieldIds.has(item.id))
                  }
                : {}
            "
            :class="{ 'settings-field-block': !segment.disclosure }"
            @update:expanded="expandedDisclosures[segment.id] = $event"
          >
            <template v-for="item in segment.items" :key="item.id">
              <slot v-if="!isHidden(item) && item.id !== block.group?.id" :name="`id:${item.id}`" />
              <component
                :is="item.type === GROUP ? 'render-form-group' : 'render-form-item'"
                :collapsed="collapsedFields.includes(item.id)"
                :data="item"
                :data-setting-field="item.id"
                :server-errors="serverErrors"
                :disabled="disabled || item.disabled"
                :item-value="value[item.id]"
                :options="options[item.id]"
                :readonly="readonly || item.readonly"
                :value="value"
                @update-value="updateValue"
              >
                <template #help-text="{ text }">
                  <SettingsFieldHelp
                    v-bind="fieldHelpProps(item, text)"
                    :collapsible="item.collapsibleHelp !== false"
                  />
                </template>
                <template #label-append>
                  <span v-if="fieldLabelStatus(item)" class="settings-field-label-status">
                    <SettingsStatusIcon v-bind="fieldLabelStatus(item)" />
                  </span>
                  <SettingsFieldDirtyIndicator :dirty="dirtyFieldIds.has(item.id)" />
                  <el-tag
                    v-if="fieldLabelTag(item)"
                    class="settings-field-label-tag"
                    :type="fieldLabelTag(item).type || 'info'"
                    size="small"
                    effect="light"
                    >{{ fieldLabelTag(item).text }}</el-tag
                  >
                </template>
              </component>
              <div
                v-if="!isHidden(item) && autoSaveErrors[item.id]"
                class="settings-auto-save-error"
                role="alert"
              >
                <span>{{ autoSaveErrors[item.id] }}</span>
                <el-button type="text" @click="$emit('retryAutoSave', item.id)">{{
                  $t('Retry')
                }}</el-button>
              </div>
              <slot v-if="!isHidden(item)" :name="`$id:${item.id}`" />
            </template>
          </component>
        </component>
      </template>
    </div>
    <slot />
  </el-form>
</template>

<script>
import ElFormRenderer from '@/components/Form/DataForm/components/el-form-renderer'
import getEnableWhenStatus from '@/components/Form/DataForm/components/el-form-renderer/util/enable-when'
import SettingsCard from './SettingsCard.vue'
import SettingsDisclosure from './SettingsDisclosure.vue'
import SettingsFieldDirtyIndicator from './SettingsFieldDirtyIndicator.vue'
import SettingsFieldHelp from './SettingsFieldHelp.vue'
import SettingsFormCard from './SettingsFormCard.vue'
import SettingsStatusIcon from './SettingsStatusIcon.vue'

const RenderFormItem = ElFormRenderer.components.RenderFormItem

function resolveFieldHelp(item, key, value) {
  const help = item[key]
  const text = typeof help === 'function' ? help(value[item.id], value) : help
  return typeof text === 'string' ? text : ''
}

function columnWidths(referenceWidth, { columnRatio, firstColumnMaxWidth, firstColumnOffset }) {
  const ratio = Number.isFinite(columnRatio) && columnRatio > 0 ? columnRatio : 1
  const offset = Number.isFinite(firstColumnOffset) ? firstColumnOffset : 0
  const preferred = `calc((${referenceWidth} - var(--settings-column-gap)) * ${ratio / (ratio + 1)} + ${offset}px)`
  const first =
    Number.isFinite(firstColumnMaxWidth) && firstColumnMaxWidth > 0
      ? `min(${firstColumnMaxWidth}px, ${preferred})`
      : preferred
  return [first, `calc(${referenceWidth} - var(--settings-column-gap) - ${first})`]
}

export default {
  name: 'SettingsFormRenderer',
  extends: ElFormRenderer,
  components: {
    SettingsCard,
    SettingsDisclosure,
    SettingsFieldDirtyIndicator,
    SettingsFieldHelp,
    SettingsFormCard,
    SettingsStatusIcon,
    RenderFormItem: {
      ...RenderFormItem,
      name: 'SettingsFormItem',
      computed: {
        ...RenderFormItem.computed,
        hasHelpText() {
          return !!(this.helpText || resolveFieldHelp(this.data, 'helpDetails', this.value))
        },
        helpText() {
          return resolveFieldHelp(this.data, 'helpText', this.value)
        }
      },
      methods: {
        ...RenderFormItem.methods,
        triggerValidate(id) {
          if (this.data.validateOnChange === false) {
            // Async editors show their own progress/errors while preparing a
            // draft. Validate the completed value when the form is submitted.
            this.$nextTick(() => this.formRendererContext?.getElForm?.()?.clearValidate(id))
            return
          }
          if (!this.data.rules?.length || this.isBlurTrigger) return
          this.$nextTick(() => {
            // Invalid drafts are expected while typing. The callback keeps the
            // field error visible without producing an unhandled rejection.
            this.formRendererContext?.getElForm?.()?.validateField(id, () => {})
          })
        }
      }
    }
  },
  setup: ElFormRenderer.setup,
  emits: ['saveCard', 'resetCard', 'retryAutoSave'],
  data() {
    return { expandedDisclosures: {} }
  },
  props: {
    dirtyFields: { type: Array, default: () => [] },
    dirtyCards: { type: Array, default: () => [] },
    incompleteCards: { type: Array, default: () => [] },
    warningCards: { type: Array, default: () => [] },
    pendingCard: { type: String, default: null },
    autoSaveErrors: { type: Object, default: () => ({}) },
    columnCount: { type: Number, default: 1 },
    columnRatio: { type: Number, default: 1 },
    firstColumnMaxWidth: { type: Number, default: 0 },
    firstColumnOffset: { type: Number, default: 0 }
  },
  computed: {
    dirtyFieldIds() {
      return new Set(this.dirtyFields)
    },
    effectiveColumnCount() {
      return this.columnCount === 2 ? 2 : 1
    },
    columnTemplate() {
      const ratio = Number.isFinite(this.columnRatio) && this.columnRatio > 0 ? this.columnRatio : 1
      if (this.effectiveColumnCount !== 2) return 'minmax(0, 1fr)'
      const max = this.firstColumnMaxWidth
      const offset = Number.isFinite(this.firstColumnOffset) ? this.firstColumnOffset : 0
      const hasMax = Number.isFinite(max) && max > 0
      if (hasMax || offset) {
        const [first] = columnWidths('100%', this)
        return `minmax(0, ${first}) minmax(0, 1fr)`
      }
      return `minmax(0, ${ratio}fr) minmax(0, 1fr)`
    },
    stackedColumnWidths() {
      return this.effectiveColumnCount === 2
        ? columnWidths('var(--page-content-max-width)', this)
        : []
    },
    stackedCardWidth() {
      const first = this.layoutColumns.find((column) =>
        column.blocks.some((block) => block.group && !block.group.hidden)
      )
      return first && this.stackedColumnWidths[first.id]
    },
    layoutColumns() {
      const columns = Array.from({ length: this.effectiveColumnCount }, (_, id) => ({
        id,
        blocks: []
      }))
      // Columns change presentation only; every field remains in the same model.
      for (const block of this.renderBlocks) {
        const index = this.effectiveColumnCount === 2 && block.group?.column === 1 ? 1 : 0
        columns[index].blocks.push(block)
      }
      return columns
    }
  },
  methods: {
    columnStyle(column) {
      if (this.effectiveColumnCount !== 2 || !column.blocks.some((block) => block.group)) return {}
      // Stacked cards align to the first visible card; desktop columns retain
      // their independent ratio, offset and maximum-width calculation.
      return { '--settings-stacked-column-width': this.stackedCardWidth }
    },
    blockSegments(block) {
      const byField = new Map(
        (block.group?.disclosures || []).flatMap((section) =>
          section.fields.map((field) => [field, section])
        )
      )
      const segments = []
      for (const item of block.items) {
        const disclosure = byField.get(item.id)
        const previous = segments.at(-1)
        if (previous && previous.disclosure === disclosure) {
          previous.items.push(item)
        } else {
          segments.push({
            id: `${block.id}:${disclosure ? `disclosure:${disclosure.id}:` : ''}field:${item.id}`,
            disclosure,
            items: [item]
          })
        }
      }
      return segments
    },
    isDisclosureExpanded(segment) {
      return this.expandedDisclosures[segment.id] ?? !!segment.disclosure?.defaultExpanded
    },
    revealFields(fields) {
      const names = new Set(fields)
      for (const block of this.renderBlocks) {
        for (const segment of this.blockSegments(block)) {
          if (segment.disclosure && segment.items.some((item) => names.has(item.id))) {
            this.expandedDisclosures[segment.id] = true
          }
        }
      }
    },
    fieldHelpProps(item, text) {
      const details = resolveFieldHelp(item, 'helpDetails', this.value)
      return {
        text: details || text,
        summary: resolveFieldHelp(item, 'helpSummary', this.value) || (details ? text : '')
      }
    },
    fieldLabelStatus(item) {
      return typeof item.labelStatus === 'function'
        ? item.labelStatus(this.value[item.id], this.value)
        : item.labelStatus
    },
    fieldLabelTag(item) {
      return typeof item.labelTag === 'function'
        ? item.labelTag(this.value[item.id], this.value)
        : item.labelTag
    },
    isHidden(item) {
      // Adjacent dividers/help slots follow the same visibility as their field.
      const hidden = typeof item.hidden === 'function' ? item.hidden(this.value, item) : item.hidden
      return (
        !!hidden ||
        !getEnableWhenStatus(item.enableWhen, this.value) ||
        this.collapsedFields.includes(item.id)
      )
    },
    cardProps(group) {
      if (!group) return {}
      return {
        title: group.title ? this.$t(group.title) : '',
        description: group.description ? this.$t(group.description) : '',
        descriptionSummary: group.descriptionSummary ? this.$t(group.descriptionSummary) : '',
        compact: !!group.compact,
        hidden: !!group.hidden,
        collapsed: !!group.collapsed,
        ...(group.formCard
          ? {
              dirty: this.dirtyCards.includes(group.id),
              incomplete: this.incompleteCards.includes(group.id),
              pending: this.pendingCard === group.id,
              warning:
                (this.dirtyCards.includes(group.id) || this.incompleteCards.includes(group.id)) &&
                this.warningCards.includes(group.id),
              canSubmit: !this.disabled
            }
          : {})
      }
    }
  }
}
</script>

<style scoped>
.settings-form-grid.el-form-renderer.el-form {
  --settings-column-gap: 20px;
  display: grid;
  grid-template-columns: var(--settings-columns);
  align-items: start;
  gap: var(--settings-column-gap);
  padding: 0;
  margin: 0;
}

.settings-column {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.settings-field-block {
  display: contents;
}

.settings-field-label-status {
  margin-inline-start: 4px;
  vertical-align: middle;
}

.settings-auto-save-error {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--el-color-danger);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.settings-auto-save-error .el-button {
  padding: 0;
  font-size: inherit;
}

@container settings-form (max-width: 960px) {
  .settings-form-grid.el-form-renderer.el-form {
    grid-template-columns: minmax(0, 1fr);
  }

  .settings-column {
    width: 100%;
    max-width: min(100%, var(--settings-stacked-column-width, 100%));
    margin-inline: auto;
  }
}

@container settings-form (max-width: 440px) {
  .settings-form-grid.el-form-renderer.el-form,
  .settings-column {
    gap: 16px;
  }
}
</style>
