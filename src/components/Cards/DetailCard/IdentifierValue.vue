<template>
  <span class="identifier" :title="text">
    <!-- Keep both ends readable. The middle shrinks first when the column is narrow. -->
    <span class="identifier__text" @copy="copySelection">
      <span class="identifier__head">{{ head }}</span>
      <span v-if="tail" class="identifier__tail">{{ tail }}</span>
    </span>
    <button
      type="button"
      class="identifier__copy"
      :class="{ 'is-copied': copied }"
      :aria-label="copied ? $t('CopySuccess') : $t('Copy')"
      @click.stop="copy"
    >
      <el-icon aria-hidden="true">
        <Check v-if="copied" />
        <CopyDocument v-else />
      </el-icon>
    </button>
  </span>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { copyText } from '@/utils/common/index'

const TAIL_LENGTH = 12

const props = defineProps({
  value: { type: [String, Number], required: true }
})

const text = computed(() => String(props.value))
const split = computed(() => text.value.length > TAIL_LENGTH * 2)
const head = computed(() => (split.value ? text.value.slice(0, -TAIL_LENGTH) : text.value))
const tail = computed(() => (split.value ? text.value.slice(-TAIL_LENGTH) : ''))

const copied = ref(false)
let timer

async function copy() {
  copied.value = await copyText(text.value)
  clearTimeout(timer)
  if (copied.value) {
    timer = setTimeout(() => {
      copied.value = false
    }, 2000)
  }
}

// The halves are separate flex items, which browsers may join with a line break.
function copySelection(event) {
  const selected = window.getSelection()?.toString()
  if (!selected || !event.clipboardData) return
  event.clipboardData.setData('text/plain', selected.replace(/\s+/g, ''))
  event.preventDefault()
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<style lang="scss" scoped>
.identifier {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  vertical-align: top;
}

.identifier__text {
  display: flex;
  min-width: 0;
  font-family: var(--el-font-family-monospace, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12px;
  line-height: 1.6;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.identifier__head {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.identifier__tail {
  flex: none;
}

.identifier__copy {
  display: inline-flex;
  flex: none;
  padding: 2px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font: inherit;
  cursor: pointer;

  &:hover,
  &.is-copied {
    color: var(--el-color-primary);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 0;
  }

  // Pointer users see it on the row they are reading. Touch keeps it visible.
  @media (hover: hover) {
    .el-form-item:not(:hover) &:not(:focus-visible, .is-copied),
    .detail-child:not(:hover) &:not(:focus-visible, .is-copied) {
      opacity: 0;
    }
  }
}

@media (prefers-reduced-motion: no-preference) {
  .identifier__copy {
    transition: opacity 120ms ease;
  }
}
</style>
