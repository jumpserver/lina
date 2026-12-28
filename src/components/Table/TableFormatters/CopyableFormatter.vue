<template>
  <span class="copyable">
    <span class="copyable__text">{{ formatterArgs.shadow ? '******' : cellValue }}</span>
    <CopyButton
      :key="row.id"
      cell
      class="copy"
      :class="{ 'id-copy': col.prop === 'id' }"
      :value="getCopyText"
    />
  </span>
</template>

<script>
import BaseFormatter from './base.vue'

export default {
  name: 'CopyableFormatter',
  extends: BaseFormatter,
  computed: {
    formatterArgs() {
      return this.col.formatterArgs || {}
    },
    getCopyText() {
      const { cellValue, row } = this
      const { getText } = this.formatterArgs
      return getText ? () => getText({ cellValue, row }) : cellValue
    }
  }
}
</script>

<style lang="scss" scoped>
.copyable {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}

.copyable__text {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) and (pointer: fine) {
  td:not(:hover) .id-copy:not(:focus-visible):not(.is-copied) {
    opacity: 0;
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .id-copy {
    transition: opacity 120ms ease;
  }
}
</style>
