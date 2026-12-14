<template>
  <el-form
    v-bind="$attrs"
    ref="elForm"
    :model="value"
    class="el-form-renderer settings-form-grid"
    :class="{
      'settings-form-grid--cards': isCardLayout,
      'settings-form-grid--wide-rows': isCardLayout && wideCardRows,
      'settings-form-grid--equalize-two': isCardLayout && equalizeTwoColumns
    }"
    :data-columns="effectiveColumnCount"
    :style="gridStyle"
    @submit.prevent
  >
    <div
      v-for="block in renderBlocks"
      v-show="!block.group?.hidden"
      :key="block.id"
      class="settings-block"
      :class="{ 'settings-field-block': !block.group && effectiveColumnCount === 1 }"
      :style="cardLayout.styles.get(block.id)"
    >
      <slot v-if="block.group" :name="`section:${block.group.id}`" />
      <component
        :is="
          block.group?.formCard
            ? 'SettingsFormCard'
            : block.group || standardLayout
              ? 'SettingsCard'
              : 'div'
        "
        v-bind="cardProps(block.group)"
        :class="{
          'settings-field-block': !block.group && !standardLayout,
          'settings-card--inline-labels': !!block.group?.inlineLabels,
          'settings-card--top-labels': standardLayout && !block.group?.inlineLabels
        }"
        :data-card-id="block.group?.id"
        @save="$emit('saveCard', block.group.id)"
        @reset="$emit('resetCard', block.group.id)"
        @restore-defaults="$emit('restoreCardDefaults', block.group.id)"
      >
        <template
          v-if="
            block.group && !dividerFields.includes(block.group.id) && $slots[`id:${block.group.id}`]
          "
          #header
        >
          <slot :name="`id:${block.group.id}`" />
        </template>
        <template v-if="block.group?.formCard && $slots['form-actions']" #actions>
          <slot name="form-actions" :group="block.group" />
        </template>
        <component
          :is="
            segment.formSection
              ? 'SettingsFormSection'
              : segment.disclosure
                ? 'SettingsDisclosure'
                : 'div'
          "
          v-for="segment in blockSegments(block)"
          v-show="
            (!segment.formSection && !segment.disclosure) ||
            segment.items.some((item) => !isHidden(item))
          "
          :key="segment.id"
          v-bind="segmentProps(segment)"
          :class="{ 'settings-field-block': !segment.disclosure && !segment.formSection }"
          @update:expanded="setSegmentExpanded(segment, $event)"
        >
          <template v-for="item in segment.items" :key="item.id">
            <slot
              v-if="
                !isHidden(item) && (item.id !== block.group?.id || dividerFields.includes(item.id))
              "
              :name="`id:${item.id}`"
            />
            <component
              :is="item.type === GROUP ? 'render-form-group' : 'render-form-item'"
              :collapsed="collapsedFields.includes(item.id)"
              :data="item"
              :data-setting-field="item.id"
              :class="{ 'settings-field--dirty': dirtyFieldIds.has(item.id) }"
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
                <el-icon v-if="item.labelIcon" class="settings-field-label-icon" aria-hidden="true">
                  <svg
                    v-if="item.labelIcon === 'Link'"
                    class="settings-field-link-icon"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="M7 4.5 9.2 2.3a3.18 3.18 0 0 1 4.5 4.5l-2.3 2.3a3.18 3.18 0 0 1-4.5 0"
                    />
                    <path
                      d="M9 11.5 6.8 13.7a3.18 3.18 0 0 1-4.5-4.5l2.3-2.3a3.18 3.18 0 0 1 4.5 0"
                    />
                  </svg>
                  <component :is="item.labelIcon" v-else />
                </el-icon>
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
import SettingsFormSection from './SettingsFormSection.vue'
import SettingsStatusIcon from './SettingsStatusIcon.vue'
import { observeCardColumnLayout } from './cardColumnLayout'
import { PAGE_SIDEBAR_FIT } from '@/layout/components/pageContentLayout'
import * as _ from 'lodash-es'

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

// Rows before the last one size to their cards. A taller card in another
// column spans the remaining rows, leaving adjacent stacks aligned at the top.
function gridRows(count) {
  return count > 1 ? `repeat(${count - 1}, auto) 1fr` : 'auto'
}

function cardPositions(blocks, count) {
  if (count === 1) return { styles: new Map(), rows: 1, mediumRows: 1 }
  const columns = Array.from({ length: count }, () => [])
  const weights = Array(count).fill(0)
  const lastColumn = count - 1
  for (const block of blocks) {
    let column = block.group?.column
    if (!Number.isInteger(column) || column < 0 || column >= count) {
      if (block === blocks.at(-1)) {
        column = lastColumn
      } else {
        const candidates = count === 2 ? weights : weights.slice(0, lastColumn)
        column = candidates.indexOf(Math.min(...candidates))
      }
    }
    columns[column].push(block)
    weights[column] += block.items.length
  }
  const styles = new Map()
  function placeColumns(tracks, property) {
    const rows = Math.max(1, ...tracks.map((track) => track.length))
    tracks.forEach((track, column) => {
      track.forEach((block, row) => {
        const style = styles.get(block.id) || {}
        const end = row === track.length - 1 ? rows : row + 1
        style[property] = `${row + 1} / ${column + 1} / ${end + 1}`
        styles.set(block.id, style)
      })
    })
    return rows
  }
  let mediumRows = 1
  let threeRows = 1
  if (
    count === 4 &&
    columns.every((track) => track.length === 1 && track[0].group?.wideColumn == null)
  ) {
    // Reflow a single row of four cards without stacking three on the left.
    const [first, second, third, fourth] = columns.flat()
    mediumRows = placeColumns(
      [
        [first, third],
        [second, fourth]
      ],
      '--settings-medium-area'
    )
    threeRows = placeColumns([[first], [second], [third, fourth]], '--settings-three-area')
  } else if (count >= 3) {
    const right = columns[lastColumn]
    const onRight = new Set(right)
    const left = blocks.filter((block) => !onRight.has(block))
    mediumRows = placeColumns([left, right], '--settings-medium-area')
    if (count === 4) {
      const tracks = [[], [], right]
      const weights = [0, 0]
      for (const block of left) {
        const column = weights[0] <= weights[1] ? 0 : 1
        tracks[column].push(block)
        weights[column] += block.items.length
      }
      threeRows = placeColumns(tracks, '--settings-three-area')
    }

    // Append related cards to their requested wide column after calculating
    // the two-column layout. The DOM keeps the declared reading order.
    for (const block of blocks) {
      const index = block.group?.wideColumn
      if (!Number.isInteger(index) || !columns[index]) continue
      const source = columns.find((column) => column.includes(block))
      source.splice(source.indexOf(block), 1)
      columns[index].push(block)
    }
  }
  const rows = placeColumns(columns, '--settings-card-area')
  return { styles, rows, mediumRows, threeRows }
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
    SettingsFormSection,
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
  emits: ['saveCard', 'resetCard', 'restoreCardDefaults', 'retryAutoSave'],
  data() {
    return { expandedDisclosures: {}, expandedFormSections: {} }
  },
  inject: {
    fitSidebarToContent: { from: PAGE_SIDEBAR_FIT, default: null }
  },
  watch: {
    isCardLayout: {
      flush: 'post',
      handler: 'syncCardWidth'
    }
  },
  mounted() {
    this.columnLayoutObserver = observeCardColumnLayout(this.$el)
    this.syncCardWidth()
  },
  activated() {
    if (!this.stopCardWidth) this.syncCardWidth()
  },
  deactivated() {
    this.stopCardWidth?.()
    this.stopCardWidth = null
  },
  updated() {
    this.columnLayoutObserver?.refresh()
  },
  beforeUnmount() {
    this.stopCardWidth?.()
    this.columnLayoutObserver?.stop()
  },
  props: {
    standardLayout: Boolean,
    dirtyFields: { type: Array, default: () => [] },
    dirtyCards: { type: Array, default: () => [] },
    incompleteCards: { type: Array, default: () => [] },
    warningCards: { type: Array, default: () => [] },
    pendingCard: { type: String, default: null },
    autoSaveErrors: { type: Object, default: () => ({}) },
    dividerFields: { type: Array, default: () => [] },
    columnCount: Number,
    wideCardRows: Boolean,
    equalizeTwoColumns: Boolean,
    columnRatio: { type: Number, default: 1 },
    firstColumnMaxWidth: { type: Number, default: 0 },
    firstColumnOffset: { type: Number, default: 0 }
  },
  computed: {
    dirtyFieldIds() {
      return new Set(this.dirtyFields)
    },
    visibleBlocks() {
      return this.renderBlocks.filter((block) => !block.group?.hidden)
    },
    isCardLayout() {
      return (
        !this.standardLayout &&
        this.visibleBlocks.length > 0 &&
        this.visibleBlocks.every((block) => block.group && !block.group.formCard)
      )
    },
    effectiveColumnCount() {
      if (this.columnCount) return this.columnCount
      if (!this.isCardLayout) return 1
      return this.visibleBlocks.length >= 5 ? 4 : Math.min(3, this.visibleBlocks.length)
    },
    cardLayout() {
      return cardPositions(this.visibleBlocks, this.effectiveColumnCount)
    },
    gridStyle() {
      return {
        '--settings-columns': this.columnTemplate,
        '--settings-rows': gridRows(this.cardLayout.rows),
        '--settings-three-rows': gridRows(this.cardLayout.threeRows),
        '--settings-medium-rows': gridRows(this.cardLayout.mediumRows)
      }
    },
    columnTemplate() {
      const min = this.isCardLayout ? 'var(--settings-card-min-width)' : '0'
      if (this.effectiveColumnCount >= 3) {
        return `repeat(${this.effectiveColumnCount - 1}, minmax(${min}, 1fr)) minmax(${min}, 1.12fr)`
      }
      const ratio = Number.isFinite(this.columnRatio) && this.columnRatio > 0 ? this.columnRatio : 1
      if (this.effectiveColumnCount !== 2) return 'minmax(0, 1fr)'
      const max = this.firstColumnMaxWidth
      const offset = Number.isFinite(this.firstColumnOffset) ? this.firstColumnOffset : 0
      const hasMax = Number.isFinite(max) && max > 0
      if (hasMax || offset) {
        const [first] = columnWidths('100%', this)
        return `minmax(0, ${first}) minmax(0, 1fr)`
      }
      return `minmax(${min}, ${ratio}fr) minmax(${min}, 1fr)`
    }
  },
  methods: {
    syncCardWidth() {
      this.stopCardWidth?.()
      this.stopCardWidth = null
      const grid = this.$el
      if (!this.fitSidebarToContent || !this.isCardLayout || !grid?.isConnected) return
      if (grid.closest('.el-dialog, .el-drawer, .page.drawer')) return
      const container = grid.closest('.settings-data-form')
      const cardWidth = parseFloat(
        getComputedStyle(grid).getPropertyValue('--settings-card-max-width')
      )
      if (container && cardWidth) {
        this.stopCardWidth = this.fitSidebarToContent(container, cardWidth)
      }
    },
    blockSegments(block) {
      const byField = new Map(
        (block.group?.disclosures || []).flatMap((section) =>
          section.fields.map((field) => [field, section])
        )
      )
      const sectionsByField = new Map(
        (block.group?.formCard ? block.group.formSections || [] : []).flatMap((section) =>
          section.fields.map((field) => [field, section])
        )
      )
      const segments = []
      for (const item of block.items) {
        const formSection = sectionsByField.get(item.id)
        const disclosure = formSection ? undefined : byField.get(item.id)
        const previous = segments.at(-1)
        if (
          previous &&
          previous.disclosure === disclosure &&
          previous.formSection === formSection
        ) {
          previous.items.push(item)
        } else {
          const sectionId = formSection
            ? `form-section:${formSection.id}:`
            : disclosure
              ? `disclosure:${disclosure.id}:`
              : ''
          segments.push({
            id: `${block.id}:${sectionId}field:${item.id}`,
            disclosure,
            formSection,
            items: [item]
          })
        }
      }
      if (sectionsByField.size) {
        let hasVisiblePredecessor = false
        for (const segment of segments) {
          segment.divided = !!segment.formSection && hasVisiblePredecessor
          if (segment.items.some((item) => !this.isHidden(item))) hasVisiblePredecessor = true
        }
      }
      return segments
    },
    segmentProps(segment) {
      if (segment.formSection) {
        return {
          title: segment.formSection.title ? this.$t(segment.formSection.title) : '',
          description: segment.formSection.description
            ? this.$t(segment.formSection.description)
            : '',
          divided: segment.divided,
          expanded: this.expandedFormSections[segment.id] ?? true
        }
      }
      if (segment.disclosure) {
        return {
          title: this.$t(segment.disclosure.title),
          divided: !this.hasLeadingDivider(segment),
          expanded: this.isDisclosureExpanded(segment),
          dirty: segment.items.some((item) => this.dirtyFieldIds.has(item.id))
        }
      }
      return {}
    },
    isDisclosureExpanded(segment) {
      return this.expandedDisclosures[segment.id] ?? !!segment.disclosure?.defaultExpanded
    },
    setSegmentExpanded(segment, expanded) {
      const states = segment.formSection ? this.expandedFormSections : this.expandedDisclosures
      states[segment.id] = expanded
    },
    hasLeadingDivider(segment) {
      const firstVisible = segment.items.find((item) => !this.isHidden(item))
      return !!firstVisible && this.dividerFields.includes(firstVisible.id)
    },
    revealFields(fields) {
      const names = new Set(fields)
      for (const block of this.renderBlocks) {
        for (const segment of this.blockSegments(block)) {
          if (
            (segment.disclosure || segment.formSection) &&
            segment.items.some((item) => names.has(item.id))
          ) {
            this.setSegmentExpanded(segment, true)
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
        headerExtra: group.headerExtra,
        compact: !!group.compact,
        hidden: !!group.hidden,
        collapsed: !!group.collapsed,
        ...(group.formCard
          ? {
              sectioned: !!group.formSections?.length,
              inlineLabels: !!group.inlineLabels,
              showRestoreDefaults: Object.entries(group.restoreDefaults || {}).some(
                ([name, value]) => !_.isEqual(this.value[name], value)
              ),
              dirty: this.dirtyCards.includes(group.id),
              incomplete: this.incompleteCards.includes(group.id),
              pending: this.pendingCard === group.id,
              warning: this.dirtyCards.includes(group.id) && this.warningCards.includes(group.id),
              canSubmit: !this.disabled
            }
          : {})
      }
    }
  }
}
</script>

<style scoped>
.settings-field-label-icon {
  flex: none;
  align-self: center;
  margin-inline-start: 6px;
  color: var(--el-text-color-secondary);
}

.settings-field-link-icon {
  color: var(--el-text-color-regular);
  fill: none;
  stroke-width: calc(var(--settings-field-label-weight) * 0.0032);
}

.settings-form-grid.el-form-renderer.el-form {
  --settings-column-gap: 20px;
  display: grid;
  grid-template-columns: var(--settings-columns);
  grid-template-rows: var(--settings-rows);
  align-items: start;
  gap: var(--settings-column-gap);
  padding: 0;
  margin: 0;
}

.settings-block {
  --settings-active-area: var(--settings-card-area, auto);
  grid-area: var(--settings-active-area);
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.settings-form-grid--cards {
  --settings-card-max-width: 600px;
  --settings-card-min-width: min(460px, 100%);
}

@container settings-form (width > 960px) {
  .settings-form-grid.el-form-renderer.el-form.settings-form-grid--cards[data-card-stacks] {
    grid-template-rows: auto;
  }

  .settings-form-grid.el-form-renderer[data-card-stacks] > .settings-block {
    grid-row: 1;
    margin-block-start: var(--settings-card-offset, 0px);
  }

  .settings-form-grid--cards[data-columns='1'] {
    max-inline-size: var(--settings-card-max-width);
  }

  .settings-form-grid--cards:not([data-columns='1']) {
    max-inline-size: calc(2 * var(--settings-card-max-width) + var(--settings-column-gap));
  }
}

@container settings-form (1480px <= width < 2000px) {
  .settings-form-grid.el-form-renderer.el-form[data-columns='4'] {
    grid-template-columns: repeat(2, minmax(var(--settings-card-min-width, 0px), 1fr)) minmax(
        var(--settings-card-min-width, 0px),
        1.12fr
      );
    grid-template-rows: var(--settings-three-rows);
  }

  .settings-form-grid[data-columns='4'] > .settings-block {
    --settings-active-area: var(--settings-three-area);
    grid-area: var(--settings-active-area);
  }
}

@container settings-form (min-width: 1480px) {
  .settings-form-grid--cards:is([data-columns='3'], [data-columns='4']) {
    max-inline-size: calc(3.12 * var(--settings-card-max-width) + 2 * var(--settings-column-gap));
  }

  .settings-form-grid.el-form-renderer.el-form.settings-form-grid--wide-rows {
    --settings-wide-rows: 1;
    grid-template-rows: auto;
  }

  .settings-form-grid.settings-form-grid--wide-rows > .settings-block {
    --settings-active-area: auto;
  }
}

@container settings-form (min-width: 2000px) {
  .settings-form-grid--cards[data-columns='4'] {
    max-inline-size: calc(4.12 * var(--settings-card-max-width) + 3 * var(--settings-column-gap));
  }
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

@container settings-form (960px < width < 1480px) {
  .settings-form-grid.el-form-renderer.el-form:is([data-columns='3'], [data-columns='4']) {
    grid-template-columns: repeat(2, minmax(var(--settings-card-min-width, 0px), 1fr));
    grid-template-rows: var(--settings-medium-rows);
  }

  .settings-form-grid:is([data-columns='3'], [data-columns='4']) > .settings-block {
    --settings-active-area: var(--settings-medium-area);
  }
}

@container settings-form (max-width: 960px) {
  .settings-form-grid.el-form-renderer.el-form {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: none;
  }

  .settings-block {
    --settings-active-area: auto;
  }
}

@container settings-form (max-width: 440px) {
  .settings-form-grid.el-form-renderer.el-form,
  .settings-block {
    gap: 16px;
  }
}
</style>
