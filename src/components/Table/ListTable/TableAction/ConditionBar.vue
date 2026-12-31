<template>
  <div ref="bar" class="condition-bar" role="group" :aria-label="$t('Filter')" aria-live="polite">
    <div
      ref="items"
      class="condition-bar__items"
      :class="{ 'has-more': hasMore }"
      @scroll.passive="updateEndFade"
      @wheel="scrollConditions"
    >
      <div v-for="(group, index) in groups" :key="group.id" class="condition-bar__item">
        <span v-if="index" class="condition-bar__join">{{ $t('SearchJoinAnd') }}</span>
        <span
          v-if="group.preview"
          class="condition-chip condition-chip--preview"
          aria-hidden="true"
          @mousedown.prevent
        >
          <span v-button-tooltip="$t('Preview')" class="preview-icon">
            <svg-icon icon-class="action-view" />
          </span>
          <SearchPaint ref="previewText" class="preview-text" :parts="preview.parts" />
        </span>
        <el-tag
          v-else
          :class="['condition-chip--' + group.source, { 'is-editing': group.editing }]"
          class="condition-chip"
          effect="plain"
          disable-transitions
        >
          <span
            v-for="(condition, i) in group.alternatives || [group]"
            :key="condition.id"
            class="condition-chip__part"
          >
            <span v-if="i" class="condition-bar__join">{{ $t('SearchJoinOr') }}</span>
            <component
              v-if="!condition.scopes || condition.scopeKey"
              :is="condition.editable ? 'button' : 'span'"
              v-button-tooltip:bottom-start.verbatim="{
                content: condition.title || condition.text,
                anchorSelector: i === 0 ? '.condition-chip' : undefined
              }"
              :type="condition.editable ? 'button' : undefined"
              class="condition-chip__content"
              @click="condition.editable && $emit('edit', condition)"
            >
              <LabelDot
                v-if="condition.labelColor || condition.labelKey"
                :color="condition.labelColor"
                :label-key="condition.labelKey"
                class="condition-chip__color"
                aria-hidden="true"
              />
              <ConditionText class="condition-chip__text" :parts="appliedParts(condition)" />
            </component>
            <el-dropdown
              v-if="condition.scopes"
              v-bind="bulkActionMenuProps"
              trigger="click"
              popper-class="action-dropdown"
              class="condition-chip__scope"
              @command="(scope) => $emit('edit', { ...condition, scope })"
            >
              <button
                v-button-tooltip.verbatim="
                  condition.scopeTitle || condition.title || condition.text
                "
                type="button"
                class="condition-chip__content"
                :class="{ 'condition-chip__modifier': condition.scopeKey }"
              >
                <span v-if="condition.scopeKey">{{ condition.scopeLabel }}</span>
                <template v-else>
                  <ConditionText class="condition-chip__text" :parts="appliedParts(condition)" />
                  <span v-if="condition.scopeLabel">· {{ condition.scopeLabel }}</span>
                </template>
                <el-icon><ArrowDown /></el-icon>
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item
                    v-for="option in condition.scopes"
                    :key="option.value"
                    :command="option.value"
                    v-button-tooltip.verbatim="option.help"
                    :aria-current="option.value === condition.scopeValue"
                  >
                    <span class="scope-option">
                      <svg-icon :icon-class="option.icon" aria-hidden="true" />
                      <span>{{ option.label }}</span>
                      <svg-icon
                        v-if="option.value === condition.scopeValue"
                        icon-class="tree-check"
                        class="scope-check"
                        aria-hidden="true"
                      />
                    </span>
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <button
              v-button-tooltip="$t('Clear')"
              class="condition-chip__close"
              type="button"
              :aria-label="[$t('Clear'), condition.text].join(' ')"
              @click="$emit('remove', condition)"
            >
              <el-icon><Close /></el-icon>
            </button>
          </span>
        </el-tag>
      </div>
    </div>
    <div v-if="conditions.length" class="condition-bar__actions">
      <el-button
        v-button-tooltip="{
          content: $t('SearchConditionsClearAll'),
          shortcut: clearSearchShortcut.label
        }"
        link
        size="small"
        class="condition-bar__clear"
        :aria-label="$t('SearchConditionsClear')"
        :aria-keyshortcuts="clearSearchShortcut.aria"
        @click="$emit('clear')"
      >
        <svg-icon icon-class="action-delete" aria-hidden="true" />
      </el-button>
      <el-popover
        v-model:visible="visible"
        v-bind="saveMenuProps"
        :reference-el="saveAnchor"
        :width="Math.min(240, barWidth || 240)"
        :popper-style="{ padding: 0, border: 0, boxShadow: 'none', background: 'transparent' }"
        popper-class="search-preset-popper"
        :hide-after="0"
        trigger="click"
        @show="startSave"
      >
        <template #reference>
          <el-button
            ref="saveButton"
            v-button-tooltip="!visible && (savedHint || $t('SearchPresetSaveHint'))"
            :aria-label="$t('SearchConditionsSave')"
            :aria-description="savedHint"
            :aria-expanded="visible"
            class="condition-bar__save"
            :disabled="saveDisabled"
            link
            size="small"
          >
            <svg-icon
              ref="saveIcon"
              :icon-class="preset ? 'action-star-filled' : 'action-star'"
              aria-hidden="true"
            />
          </el-button>
        </template>
        <form
          class="search-preset-editor"
          @submit.prevent="save"
          @keydown.esc.stop="!$event.isComposing && closeEditor()"
        >
          <el-input
            ref="nameInput"
            v-model="name"
            :placeholder="$t('SearchPresetNamePlaceholder')"
            :aria-label="$t('SearchPresetNamePlaceholder')"
          >
            <template #suffix>
              <button
                v-if="showDelete"
                v-button-tooltip:bottom="$t('Delete')"
                type="button"
                class="search-preset-editor__delete"
                :aria-label="$t('Delete') + ' ' + preset.name"
                @mousedown.prevent
                @click="deletePreset"
              >
                <svg-icon icon-class="action-delete" aria-hidden="true" />
              </button>
              <button
                v-else
                v-button-tooltip:bottom="{ content: $t('SearchPresetSaveHint'), shortcut: 'Enter' }"
                type="submit"
                :aria-label="$t('SearchPresetSaveHint')"
                aria-keyshortcuts="Enter"
                :disabled="saveDisabled || !name.trim()"
                @mousedown.prevent
              >
                <svg-icon icon-class="tree-check" aria-hidden="true" />
              </button>
            </template>
          </el-input>
        </form>
      </el-popover>
      <el-button
        v-button-tooltip="pinned ? $t('SearchForgetFilters') : $t('SearchRememberFilters')"
        link
        size="small"
        class="search-pin"
        :aria-label="$t('SearchRememberFilters')"
        :aria-pressed="pinned"
        :disabled="!pinned && saveDisabled"
        @click="$emit('toggle-pin')"
      >
        <SearchPinIcon :pinned="pinned" />
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import i18n from '@/i18n/i18n'
import { useContainerWidth } from '@/composables/useContainerWidth'
import { focusDropdownSearch } from '@/utils/vue/dropdownSearch'
import { focusFromShortcut } from '@/components/Settings/inputModality'
import { clearSearchShortcut } from '@/components/Settings/searchShortcut'
import { actionMenuProps, bulkActionMenuProps, menuReference } from '../../actionMenu'
import { appliedParts } from '../../TagSearch/expression'
import ConditionText from '../../TagSearch/ConditionText.vue'
import SearchPaint from '../../TagSearch/SearchPaint.vue'
import LabelDot from '../../LabelPicker/LabelDot.vue'
import { previewConditions } from './conditions'
import SearchPinIcon from './SearchPinIcon.vue'

const props = defineProps({
  conditions: { type: Array, required: true },
  preview: { type: Object, default: null },
  pinned: Boolean,
  saveDisabled: Boolean,
  preset: { type: Object, default: null }
})
const emit = defineEmits(['edit', 'remove', 'clear', 'toggle-pin', 'save', 'delete-preset'])
const bar = ref()
const barWidth = useContainerWidth(bar)
const saveMenuProps = computed(() => actionMenuProps('start', bar.value))
const items = ref()
const previewText = ref([])
const hasMore = ref(false)
const saveButton = ref()
const saveIcon = ref()
const saveAnchor = computed(() => menuReference(saveButton.value?.$el, saveIcon.value?.$el))
const nameInput = ref()
const name = ref('')
const visible = ref(false)
const showDelete = computed(() => props.preset && name.value.trim() === props.preset.name)
const savedHint = computed(() => (props.preset ? i18n.t('SavedSearchConditions') : undefined))

const groups = computed(() => previewConditions(props.conditions, props.preview))

// Reveal additions, including another value of an existing filter. Scroll
// only the condition strip so the page and open filter menus stay in place.
watch(
  () => props.conditions.flatMap((group) => (group.alternatives || [group]).map((item) => item.id)),
  (ids, previous) => {
    const list = items.value
    if (!list || props.preview || list.scrollWidth <= list.clientWidth) return
    const existing = new Set(previous)
    const added = ids.findLastIndex((id) => !existing.has(id))
    if (added < 0) return
    const part = list.querySelectorAll('.condition-chip__part')[added]
    const chip = part.closest('.condition-chip')
    const target = chip.offsetWidth <= list.clientWidth ? chip : part
    reveal(list, target.getBoundingClientRect())
  },
  { flush: 'post' }
)

function reveal(list, { left, right, width }) {
  const bounds = list.getBoundingClientRect()
  if (left < bounds.left || width > bounds.width) {
    list.scrollLeft += left - bounds.left - 8
  } else if (right > bounds.right) {
    list.scrollLeft += right - bounds.right + 8
  }
}

function updateEndFade() {
  const list = items.value
  // Safari can report a negative offset while bouncing at the start.
  hasMore.value = list.scrollWidth - list.clientWidth - Math.max(0, list.scrollLeft) > 1
}

watch(
  [useContainerWidth(items), () => props.conditions, () => props.preview],
  () => {
    const list = items.value
    if (props.preview && list.scrollWidth > list.clientWidth) {
      const chip = list.querySelector('.condition-chip--preview')
      const rect = chip.getBoundingClientRect()
      if (rect.width <= list.clientWidth) reveal(list, rect)
      else {
        const x = previewText.value[0].textLeft(props.preview.caret)
        reveal(list, { left: x - 24, right: x + 24, width: 48 })
      }
    }
    updateEndFade()
  },
  { flush: 'post' }
)

function scrollConditions(event) {
  // Leave horizontal trackpad gestures, Shift + wheel and browser zoom native.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.deltaX || !event.deltaY) return
  const list = event.currentTarget
  if (list.scrollWidth <= list.clientWidth) return
  const start = list.scrollLeft
  let distance = event.deltaY
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) distance *= 18
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) distance *= list.clientWidth
  list.scrollLeft += distance
  if (list.scrollLeft !== start) event.preventDefault()
}

function startSave() {
  name.value = props.preset?.name || ''
  nextTick(() => focusDropdownSearch(nameInput.value))
}
function closeEditor() {
  visible.value = false
  nextTick(() => focusFromShortcut(saveButton.value?.$el))
}
async function deletePreset() {
  const id = props.preset.id
  emit('delete-preset', id)
  await nextTick()
  // A failed storage write leaves the preset and its name intact.
  if (props.preset?.id !== id) name.value = ''
  focusDropdownSearch(nameInput.value)
}
function save() {
  if (showDelete.value || props.saveDisabled || !name.value.trim()) return
  emit('save', name.value.trim())
  closeEditor()
}
</script>

<style scoped lang="scss">
@use '@/styles/mixin';
@use '../../TagSearch/syntax';

.condition-bar {
  @include syntax.palette;
  --condition-panel: var(--panel-background-color, var(--el-bg-color));
  --condition-fill: color-mix(in srgb, var(--search-value) 7%, var(--condition-panel));
  --condition-line: color-mix(in srgb, var(--search-value) 15%, var(--condition-panel));

  html.dark & {
    --condition-fill: color-mix(in srgb, var(--search-value) 10%, var(--condition-panel));
  }

  display: flex;
  align-items: center;
  gap: 16px;
  box-sizing: border-box;
  min-width: 0;
  padding: 0 8px;
  border: 1px solid color-mix(in srgb, var(--search-value) 12%, var(--condition-panel));
  border-radius: 6px;
  background: var(--condition-panel);
  font-size: 12px;

  // Keep the scroll track and the chip positions stable when the pointer enters.
  &:not(:hover) &__items {
    &::-webkit-scrollbar-thumb {
      background-color: transparent;
    }
    @supports not selector(::-webkit-scrollbar) {
      scrollbar-color: transparent transparent;
    }
  }

  &__items {
    display: flex;
    flex: 0 1 auto;
    align-items: flex-start;
    min-width: 0;
    height: 40px;
    overflow: auto hidden;
    overscroll-behavior-x: contain;
    scroll-padding-inline: 8px;
    &.has-more {
      mask-image: linear-gradient(to right, #000 calc(100% - 14px), rgb(0 0 0 / 50%));
    }
    &::-webkit-scrollbar {
      height: 3px;
    }
  }
  &__item {
    display: inline-flex;
    flex: none;
    align-items: center;
    margin-top: 7px;
    white-space: nowrap;

    > .condition-bar__join {
      margin-inline: 8px;
    }
  }
  &__join {
    flex: none;
    font-weight: 500;
    line-height: 18px;
    color: var(--search-join);
  }
  &__actions {
    position: relative;
    display: flex;
    flex-shrink: 0;
    align-items: center;
    gap: 4px;
    &::before {
      content: '';
      position: absolute;
      // Center on the first icon, including its button padding.
      inset-inline-start: -5px;
      width: 1px;
      height: 14px;
      background: color-mix(in srgb, var(--search-value) 20%, var(--condition-panel));
    }
    :deep(.el-button) {
      margin: 0;
      padding: 0;
      min-width: 0;
      width: 26px;
      height: 26px;
      border-radius: var(--list-corner-radius, 4px);
      color: var(--search-key);
      font-size: 12px;
      .svg-icon {
        font-size: var(--table-tool-icon-size, 14px);
      }
      @media (hover: hover) {
        &.search-pin:enabled:is(:hover, :focus-visible) .svg-icon {
          fill: currentColor;
        }
      }
      &.condition-bar__clear:enabled:is(:hover, :focus-visible) {
        color: var(--el-color-danger);
      }
      &.condition-bar__save:enabled:is(:hover, :focus-visible:not([data-shortcut-focus])) {
        color: var(--search-value);
      }
      &[data-shortcut-focus]:focus {
        outline: none;
      }
    }
  }
  // Pending requests temporarily disable both actions without dimming them.
  &:not([aria-busy='true']) &__actions :deep(.el-button:disabled) {
    color: var(--el-disabled-text-color);
  }
}

.condition-chip {
  flex: none;
  padding: 3px 5px 3px 10px;
  height: 26px;
  color: var(--search-key);
  border: 1px solid var(--condition-line);
  border-radius: 13px;
  background: var(--condition-fill);
  &:hover,
  &:focus-within {
    background: color-mix(in srgb, var(--search-value) 12%, var(--condition-panel));
    border-color: color-mix(in srgb, var(--search-value) 28%, var(--condition-panel));
  }
  &.is-editing {
    border-color: color-mix(in srgb, var(--search-value) 60%, var(--condition-panel));
    background: var(--search-value-bg);
  }
  &--preview {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    box-sizing: border-box;
    padding-inline: 9px;
    border-style: dashed;
    border-color: color-mix(in srgb, var(--search-value) 46%, var(--condition-panel));
    background: var(--condition-panel);
    user-select: none;
    .preview-icon {
      position: sticky;
      left: 0;
      display: inline-flex;
      align-items: center;
      align-self: stretch;
      background: inherit;
      font-size: 14px;
      color: var(--search-value);
    }
    .preview-text {
      line-height: 18px;
    }
  }
  :deep(.el-tag__content),
  &__part,
  &__content,
  &__scope {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    font-size: 12px;
    line-height: 18px;
  }
  button {
    padding: 0;
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    cursor: pointer;
    &:focus-visible {
      outline: 1px solid var(--search-value);
      outline-offset: 1px;
    }
  }
  button.condition-chip__modifier {
    padding-inline-start: 6px;
    border-inline-start: 1px solid var(--condition-line);
    border-start-start-radius: 0;
    border-end-start-radius: 0;
    color: var(--search-key);
    &:hover {
      color: var(--search-value);
    }
  }
  &__color {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--el-text-color-primary) 12%, transparent);
  }
  &__text {
    text-align: left;
    white-space: nowrap;
  }
  .condition-chip__close {
    @include mixin.dropdown-item;
    display: inline-flex;
    justify-content: center;
    align-items: center;
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    border-radius: 50%;
    color: color-mix(in srgb, var(--search-key) 76%, var(--condition-panel));
    &:hover,
    &:focus-visible {
      background: var(--condition-line);
      color: var(--el-text-color-primary);
    }
  }
}

.scope-option {
  display: grid;
  grid-template-columns: 14px 1fr 14px;
  align-items: center;
  gap: 10px;
  width: 100%;

  .svg-icon {
    font-size: 14px;
    color: var(--dropdown-muted-color);
  }

  .scope-check {
    color: var(--el-text-color-regular);
  }
}
// Dismiss this inline editor on the outside click, keeping the opening transition.
:global(.search-preset-popper.el-fade-in-linear-leave-active) {
  visibility: hidden;
  pointer-events: none;
  transition: none;
}

.search-preset-editor {
  @include syntax.palette;
  display: flex;
  :deep(.el-input) {
    --el-input-height: 30px;
    --el-input-border-color: var(--table-control-border-color, var(--el-border-color));
    --el-input-bg-color: var(--el-bg-color-overlay);
    font-size: 12px;
  }
  :deep(.el-input__wrapper) {
    padding-inline: 9px 3px;
  }
  :deep(.el-input__inner::placeholder) {
    font-size: 12px;
  }
  button {
    @include mixin.dropdown-item;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: var(--dropdown-hover-bg);
    color: var(--search-key);
    font-size: var(--table-tool-icon-size, 14px);
    cursor: pointer;
    &:enabled:is(:hover, :focus-visible) {
      color: var(--search-value);
      &.search-preset-editor__delete {
        color: var(--el-color-danger);
      }
    }
    &:disabled {
      color: var(--el-disabled-text-color);
      cursor: not-allowed;
    }
  }
}
</style>
