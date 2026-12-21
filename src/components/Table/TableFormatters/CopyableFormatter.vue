<script>
import BaseFormatter from './base.vue'
import { copy, copyText } from '@/utils/common/index'

export default {
  name: 'CopyableFormatter',
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          shadow: false,
          getText: ({ cellValue }) => cellValue
        }
      }
    }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs),
      copied: false,
      copyTimer: null
    }
  },
  computed: {
    isId() {
      return this.col.prop === 'id'
    },
    iCellValue() {
      if (this.formatterArgs.shadow) {
        return '*'.repeat(6)
      } else {
        return this.cellValue
      }
    }
  },
  beforeUnmount() {
    clearTimeout(this.copyTimer)
  },
  methods: {
    async copy() {
      try {
        const text = await this.formatterArgs.getText({ cellValue: this.cellValue, row: this.row })
        if (!this.isId) {
          copy(text)
          return
        }

        // The throttled copy helper can return the previous row's result.
        this.copied = await copyText(text)
        clearTimeout(this.copyTimer)
        if (this.copied) {
          this.copyTimer = setTimeout(() => {
            this.copied = false
          }, 2000)
        }
      } catch (error) {
        if (!error?.isAxiosError) throw error
      }
    }
  }
}
</script>

<template>
  <span class="copyable">
    <span class="copyable__text">{{ iCellValue }}</span>
    <button
      v-if="isId"
      type="button"
      class="copy id-copy"
      :class="{ 'is-copied': copied }"
      :aria-label="copied ? $t('CopySuccess') : $t('Copy')"
      @click.stop="copy"
    >
      <el-icon>
        <Transition name="copy-icon" mode="out-in">
          <svg-icon v-if="copied" icon-class="tree-check" />
          <CopyDocument v-else />
        </Transition>
      </el-icon>
    </button>
    <el-icon v-else class="copy" @click="copy"><CopyDocument /></el-icon>
  </span>
</template>

<style lang="scss" scoped>
.copyable {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}

.copyable__text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy {
  flex: 0 0 auto;
  cursor: pointer;

  &:hover,
  &.is-copied {
    color: var(--color-primary);
  }
}

.id-copy {
  display: inline-flex;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;

  @media (hover: hover) {
    td:not(:hover) &:not(:focus-visible):not(.is-copied) {
      opacity: 0;
      pointer-events: none;
    }
  }
}

@media (prefers-reduced-motion: no-preference) {
  .id-copy {
    transition: opacity 120ms ease;
  }

  .copy-icon-enter-active,
  .copy-icon-leave-active {
    transition:
      opacity 100ms ease,
      transform 100ms ease;
  }

  .copy-icon-enter-from,
  .copy-icon-leave-to {
    opacity: 0;
    transform: scale(0.5);
  }
}
</style>
