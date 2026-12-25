<template>
  <div class="label-search">
    <el-popover
      :key="!!menuAnchor"
      v-model:visible="popoverVisible"
      :fallback-placements="menuAnchor ? ['top-start'] : ['bottom-start']"
      :popper-options="popperOptions"
      :popper-style="popperStyle"
      :show-arrow="false"
      :width="popoverWidth"
      :placement="placement"
      popper-class="label-filter-popper"
      :trigger="menuAnchor ? [] : 'click'"
      :trigger-keys="menuAnchor ? [] : undefined"
      :virtual-triggering="!!menuAnchor"
      :virtual-ref="menuAnchor"
      @hide="handlePopoverVisibleChange(false)"
      @show="handlePopoverShow"
    >
      <template v-if="!menuAnchor" #reference>
        <el-button
          :aria-label="$t('LabelFilterTitle')"
          :class="{ 'is-active': popoverVisible || modelValue.length > 0 }"
          v-button-tooltip="!popoverVisible && $t('LabelFilterTitle')"
          class="label-button table-tool-button"
          size="small"
          @click="preparePopoverBoundary"
        >
          <svg-icon icon-class="nav-tag" />
        </el-button>
      </template>

      <div class="label-filter">
        <section class="label-filter__panel label-filter__keys">
          <div class="label-filter__search">
            <el-input
              ref="keySearchInput"
              v-model="keyQuery"
              :placeholder="$t('LabelFilterSearchKey')"
              clearable
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>
          </div>
          <div
            ref="keyList"
            v-loading="keyLoading"
            class="label-filter__list"
            @pointerleave="resetKeyHover"
          >
            <button
              v-for="option in filteredKeyOptions"
              :key="option.value"
              :aria-checked="option.indeterminate ? 'mixed' : option.checked"
              :class="{ 'is-active': option.value === activeKey }"
              class="label-filter__option label-filter__key"
              role="checkbox"
              type="button"
              @pointermove="handleKeyMove($event, option.value)"
              @click="toggleKey(option)"
            >
              <el-checkbox
                :model-value="option.checked"
                :indeterminate="option.indeterminate"
                aria-hidden="true"
                tabindex="-1"
              />
              <span :title="option.label" class="label-filter__option-text">
                {{ option.label }}
              </span>
              <el-icon><ArrowRight /></el-icon>
            </button>
            <div v-if="!keyLoading && filteredKeyOptions.length === 0" class="label-filter__empty">
              {{ $t('NoData') }}
            </div>
          </div>
        </section>

        <section class="label-filter__panel label-filter__values">
          <div class="label-filter__search">
            <el-input
              v-model="valueQuery"
              :disabled="!activeKey"
              :placeholder="$t('LabelFilterSearchValue')"
              clearable
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>
          </div>
          <div
            v-if="activeKey"
            :key="activeKey"
            v-loading="valueLoading || pendingGroups.has(activeKey)"
            class="label-filter__list"
          >
            <button
              v-for="option in filteredValueOptions"
              :key="option.value"
              :aria-checked="selectedValues.has('*') || selectedValues.has(option.value)"
              :class="{ 'is-selected': selectedValues.has(option.value) }"
              class="label-filter__option label-filter__value"
              role="checkbox"
              type="button"
              @click="selectValue(option.value)"
            >
              <el-checkbox
                :model-value="selectedValues.has('*') || selectedValues.has(option.value)"
                aria-hidden="true"
                tabindex="-1"
              />
              <span
                :style="{ backgroundColor: option.labelData?.color || 'transparent' }"
                aria-hidden="true"
                class="label-value-color"
              />
              <span :title="option.label" class="label-filter__option-text">
                {{ option.label }}
              </span>
            </button>
            <div
              v-if="!valueLoading && filteredValueOptions.length === 0"
              class="label-filter__empty"
            >
              {{ $t('NoData') }}
            </div>
          </div>
          <div v-else class="label-filter__empty label-filter__empty--center">
            {{ $t('LabelFilterSelectKey') }}
          </div>
        </section>
      </div>
    </el-popover>
  </div>
</template>

<script>
import { focusDropdownSearch } from '@/utils/vue/dropdownSearch'
import LabelSelector from '../../labelSelector'

export default {
  name: 'LabelSearch',
  mixins: [LabelSelector],
  emits: ['update:modelValue', 'showLabelSearch'],
  props: {
    modelValue: {
      type: Array,
      default: () => []
    },
    menuAnchor: {
      type: HTMLElement,
      default: null
    },
    boundarySelector: {
      type: String,
      default: ''
    },
    alignToBoundaryEnd: {
      type: Boolean,
      default: false
    },
    boundaryEndGap: {
      type: Number,
      default: 0
    },
    maxWidth: {
      type: Number,
      default: 520
    },
    placement: {
      type: String,
      default: 'bottom-start'
    }
  },
  data() {
    return {
      popoverVisible: false,
      pendingGroups: new Set(),
      boundaryVersion: 0,
      popoverAvailableWidth: null,
      popoverBoundaryEndOffset: 0
    }
  },
  computed: {
    selectionsByKey() {
      const groups = new Map()
      for (const [key, value] of this.modelValue) {
        if (!groups.has(key)) groups.set(key, new Set())
        groups.get(key).add(value)
      }
      return groups
    },
    selectedValues() {
      return this.selectionsByKey.get(this.activeKey) || new Set()
    },
    filteredKeyOptions() {
      return this.labelOptions.map((option) => {
        const selected = this.selectionsByKey.get(option.value)
        const checked =
          !!selected &&
          (selected.has('*') ||
            (option.complete && option.values.every(({ value }) => selected.has(value))))
        return { ...option, checked, indeterminate: !!selected && !checked }
      })
    },
    labelSelectorVisible() {
      return this.popoverVisible
    },
    boundaryElement() {
      this.boundaryVersion
      return this.findBoundaryElement()
    },
    popoverWidth() {
      return Math.max(Math.min(this.maxWidth, this.popoverAvailableWidth ?? this.maxWidth), 1)
    },
    popperStyle() {
      return {
        '--label-filter-max-width': `${this.popoverWidth}px`
      }
    },
    popperOptions() {
      if (this.menuAnchor) {
        return {
          modifiers: [
            { name: 'preventOverflow', options: { padding: 8, altAxis: true, tether: false } }
          ]
        }
      }
      const modifiers = [
        {
          name: 'flip',
          enabled: false
        },
        {
          name: 'preventOverflow',
          options: {
            mainAxis: true,
            altAxis: false,
            tether: false,
            boundary: this.boundaryElement || 'viewport',
            padding: this.alignToBoundaryEnd
              ? { top: 16, right: this.boundaryEndGap, bottom: 16, left: 16 }
              : 16
          }
        }
      ]
      if (this.alignToBoundaryEnd) {
        modifiers.push({
          name: 'offset',
          options: {
            offset: [this.popoverBoundaryEndOffset, 12]
          }
        })
      }
      return {
        modifiers
      }
    }
  },
  mounted() {
    this.keyHoverMedia = window.matchMedia('(any-hover: hover)')
    this.$eventBus.$on('labelSearch', this.labelSearchHandler)
  },
  beforeUnmount() {
    this.resetKeyHover()
    this.$eventBus.$off('labelSearch', this.labelSearchHandler)
  },
  methods: {
    showPopover() {
      this.popoverVisible = true
    },
    findBoundaryElement() {
      if (!this.boundarySelector) {
        return null
      }
      return [...document.querySelectorAll(this.boundarySelector)].find(
        (element) => element.getBoundingClientRect().width > 0
      )
    },
    preparePopoverBoundary() {
      this.boundaryVersion += 1
      const boundaryElement = this.findBoundaryElement()
      const referenceElement = this.$el?.querySelector('.label-button')
      if (!boundaryElement || !referenceElement) {
        this.popoverAvailableWidth = null
        this.popoverBoundaryEndOffset = 0
        return
      }
      const boundaryRect = boundaryElement.getBoundingClientRect()
      const referenceRect = referenceElement.getBoundingClientRect()
      if (this.alignToBoundaryEnd) {
        this.popoverAvailableWidth = boundaryRect.width - 16 - this.boundaryEndGap
        this.popoverBoundaryEndOffset =
          boundaryRect.right - referenceRect.right - this.boundaryEndGap
        return
      }
      this.popoverBoundaryEndOffset = 0
      const opensFromRight = this.placement.endsWith('-end')
      this.popoverAvailableWidth = opensFromRight
        ? referenceRect.right - boundaryRect.left - 16
        : boundaryRect.right - referenceRect.left - 16
    },
    labelSearchHandler(label) {
      if (!label) {
        this.$emit('update:modelValue', [])
        return
      }
      this.addSelection(label.name, label.value)
    },
    async handlePopoverShow() {
      this.handlePopoverVisibleChange(true)
      focusDropdownSearch(this.$refs.keySearchInput)
      await this.getLabelOptions('')
      if (!this.popoverVisible || this.keyQuery) return
      const groups = new Map(this.labelOptions.map((option) => [option.value, option]))
      const missing = [...this.selectionsByKey].filter(([key, selected]) => {
        const group = groups.get(key)
        return !group || (!group.complete && !selected.has('*'))
      })
      if (missing.length) {
        await Promise.all(missing.map(([key]) => this.loadLabelGroup(key)))
        if (!this.popoverVisible || this.keyQuery) return
      }
      if (!this.selectionsByKey.has(this.activeKey)) {
        const selected = this.labelOptions.find(({ value }) => this.selectionsByKey.has(value))
        if (selected) this.selectKey(selected.value)
      }
      await this.$nextTick()
      this.$refs.keyList?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
    },
    handlePopoverVisibleChange(visible) {
      this.$emit('showLabelSearch', visible)
      if (!visible) {
        this.resetKeyHover()
        this.resetLabelSelectorSearch()
      }
    },
    resetKeyHover() {
      clearTimeout(this.keyHoverTimer)
      this.lastKeyPointer = null
    },
    handleKeyMove({ pointerType, clientX: x, clientY: y, currentTarget }, key) {
      if (pointerType !== 'mouse' || !this.keyHoverMedia.matches) return
      clearTimeout(this.keyHoverTimer)
      const previous = this.lastKeyPointer
      this.lastKeyPointer = { x, y }
      if (key === this.activeKey) return
      // 上下移动立即切换。斜向右移时，只在停留的键上切换，避免经过其他键时替换右侧内容。
      if (previous && x - previous.x > Math.abs(y - previous.y)) {
        this.keyHoverTimer = setTimeout(() => {
          if (this.popoverVisible && key !== this.activeKey && currentTarget.matches(':hover')) {
            this.selectKey(key)
          }
        }, 140)
        return
      }
      this.selectKey(key)
    },
    toggleKey({ value: key, checked }) {
      this.resetKeyHover()
      if (this.activeKey !== key) this.selectKey(key)
      const others = this.modelValue.filter(([name]) => name !== key)
      this.$emit('update:modelValue', checked ? others : [...others, [key, '*']])
    },
    async selectValue(value) {
      const key = this.activeKey
      const selected = this.selectedValues
      let group = this.activeKeyOption
      if (!group || this.pendingGroups.has(key)) return
      if (!group.complete && (selected.has('*') || selected.size + 1 >= group.values.length)) {
        this.pendingGroups.add(key)
        const selection = this.modelValue
        try {
          group = await this.loadLabelGroup(key)
        } finally {
          this.pendingGroups.delete(key)
        }
        if (!group || this.modelValue !== selection) return
      }
      if (selected.has('*')) {
        // 全选只发送一个通配符。取消某一项时保留同一键下的其余值，包括被搜索隐藏的项。
        this.$emit('update:modelValue', [
          ...this.modelValue.filter(([name]) => name !== key),
          ...group.values.filter((item) => item.value !== value).map((item) => [key, item.value])
        ])
        return
      }
      this.addSelection(key, value)
    },
    addSelection(key, value) {
      if (!key || value === '' || value == null) {
        return
      }

      const next = this.modelValue.filter(
        ([name, item]) => name !== key || (value !== '*' && item !== '*' && item !== value)
      )
      if (!this.selectionsByKey.get(key)?.has(value)) next.push([key, value])
      this.$emit('update:modelValue', next)
    }
  }
}
</script>

<style lang="scss" scoped>
.label-search {
  display: inline-flex;
  align-items: center;
}
</style>

<style lang="scss">
@use '@/styles/mixin';
@use '../../labelSelector' as labelSelector;

.label-filter-popper {
  width: min(var(--label-filter-max-width, 520px), calc(100vw - 32px)) !important;
  max-width: calc(100vw - 32px);
  padding: 0 !important;
  overflow: hidden;
  border-radius: 4px !important;

  &.el-popper[data-popper-placement^='bottom'] {
    margin-top: 4px;
  }

  .el-popper__arrow {
    display: none;
  }

  .label-filter {
    --label-option-height: 36px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    height: min(360px, calc(100vh - 180px));
    min-height: 240px;
    padding-block: var(--dropdown-inset);
    background-color: var(--panel-background-color, #fff);

    &__panel {
      container-type: inline-size;
      display: flex;
      min-width: 0;
      min-height: 0;
      flex-direction: column;
    }

    &__keys {
      border-right: 1px solid var(--el-border-color-lighter);
    }

    &__search {
      flex: 0 0 auto;
      padding: 4px var(--dropdown-inset) 10px;

      .el-input__wrapper {
        height: calc(var(--label-option-height) - 2px);
        border-radius: var(--list-corner-radius, 4px);
      }
    }

    &__list {
      min-height: 0;
      padding-top: 6px;
      overflow: auto;

      &::-webkit-scrollbar {
        height: 6px;
      }
    }

    &__option {
      @include mixin.dropdown-item;

      display: flex;
      align-items: center;
      gap: 10px;
      box-sizing: border-box;
      // Keep both edges aligned with the search field when a scrollbar takes up space.
      margin-inline-start: var(--dropdown-inset);
      width: min(100cqi - 2 * var(--dropdown-inset), 100% - var(--dropdown-inset));
      height: var(--label-option-height);
      padding: 0 12px;
      color: var(--el-text-color-regular);
      font-size: 13px;
      text-align: left;
      border: 0;
      background-color: transparent;
      cursor: pointer;

      &.is-selected {
        color: var(--el-color-primary);
        background-color: var(--el-color-primary-light-9);
      }

      &:is(:focus-visible, .is-active, :active) {
        background-color: var(--dropdown-item-bg);
        outline: none;
      }

      &:not(.is-selected):is(:focus-visible, .is-active, :hover) {
        color: var(--el-text-color-primary);
      }

      .el-checkbox {
        flex: 0 0 auto;
        height: auto;
        margin-right: 0;
        pointer-events: none;
      }

      .el-checkbox__inner {
        width: 14px !important;
        height: 14px !important;
      }
    }

    &__option-text {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__key {
      .el-icon {
        flex: 0 0 auto;
        margin-inline-start: auto;
      }
    }

    &__value {
      @include labelSelector.value-color-swatch(var(--list-corner-radius, 4px));

      @media (any-hover: hover) {
        &:hover {
          background-color: var(--dropdown-item-bg);
        }
      }
    }

    &__empty {
      padding: 24px 12px;
      color: var(--el-text-color-placeholder);
      font-size: 13px;
      text-align: center;

      &--center {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
      }
    }
  }
}

@media (max-width: 640px) {
  .label-filter-popper .label-filter {
    grid-template-columns: minmax(0, 42%) minmax(0, 58%);
  }
}
</style>
