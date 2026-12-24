<template>
  <div class="log-message" :class="{ 'log-message--compact': compact }">
    <span class="log-message__text">
      <template v-if="keyword">
        <template v-for="(part, index) in segments" :key="index">
          <mark v-if="index % 2">{{ part }}</mark>
          <template v-else>{{ part }}</template>
        </template>
      </template>
      <template v-else-if="level">
        <span class="log-message__level" :class="levelTone">{{ level[0] }}</span
        >{{ text.slice(level[0].length) }}
      </template>
      <template v-else>{{ text }}</template>
    </span>
    <button
      v-if="!compact"
      type="button"
      class="log-message__copy"
      :aria-label="$t('Copy')"
      v-button-tooltip="$t('Copy')"
      @click="copy(text)"
    >
      <el-icon><CopyDocument /></el-icon>
    </button>
  </div>
</template>

<script>
import { escapeRegExp } from 'lodash-es'
import { copy } from '@/utils/common/index'

export default {
  name: 'LogMessage',
  props: {
    text: { type: String, required: true },
    keyword: { type: String, default: '' },
    compact: Boolean
  },
  computed: {
    segments() {
      // A capturing group keeps the original spelling of every matched keyword.
      return this.text.split(new RegExp(`(${escapeRegExp(this.keyword)})`, 'iu'))
    },
    level() {
      return this.text.match(/^\[?(DEBUG|INFO|WARN(?:ING)?|ERROR|FATAL)\]?(?=\s|$)/)
    },
    levelTone() {
      const level = this.level[1]
      if (level.startsWith('WARN')) return 'is-warning'
      if (level === 'ERROR' || level === 'FATAL') return 'is-error'
      return ''
    }
  },
  methods: { copy }
}
</script>

<style lang="scss" scoped>
.log-message {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.log-message__text {
  min-width: 0;
  font:
    13px/20px ui-monospace,
    SFMono-Regular,
    Consolas,
    monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--color-text-primary);
}

.log-message--compact .log-message__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: inherit;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.log-message__level {
  color: var(--el-text-color-secondary);
  font-weight: 500;

  &.is-warning {
    color: var(--el-color-warning-dark-2);
  }

  &.is-error {
    color: var(--el-color-danger-dark-2);
  }
}

.log-message mark {
  padding: 0;
  border-radius: 2px;
  background: var(--el-color-warning-light-7);
  color: inherit;
}

.log-message__copy {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;

  &:hover {
    background: var(--el-fill-color);
    color: var(--el-text-color-primary);
  }
}

@media (hover: hover) and (pointer: fine) {
  .log-message:not(:hover) .log-message__copy:not(:focus-visible) {
    opacity: 0;
  }
}
</style>
