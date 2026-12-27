<template>
  <div :class="['detail-heading', { 'is-compact': compact, 'has-meta': meta.length > 0 }]">
    <span
      v-if="imageSrc || icon?.name"
      :class="['detail-heading__icon', { 'is-round': imageSrc && icon.round }]"
    >
      <component
        :is="icon.component || 'img'"
        v-if="imageSrc"
        :key="imageSrc"
        :src="imageSrc"
        alt=""
        @error="failedSrc = imageSrc"
      />
      <Icon v-else-if="icon.name" :icon="icon.name" />
    </span>

    <div class="detail-heading__main">
      <div class="detail-heading__line">
        <span v-if="!compact" class="detail-heading__title" :title="title">{{ title }}</span>
        <template v-for="badge in badges" :key="badge.key">
          <el-tooltip :disabled="!badge.tip" placement="bottom">
            <template #content>
              <div class="detail-heading__tip">
                <div v-for="(line, index) in toLines(badge.tip)" :key="index">{{ line }}</div>
              </div>
            </template>
            <span :class="['detail-heading__badge', `is-${badge.level || 'muted'}`]">
              <Icon v-if="badge.icon" :icon="badge.icon" />{{ badge.text }}
            </span>
          </el-tooltip>
        </template>
        <span v-if="compact && meta.length" class="detail-heading__meta">
          <span v-for="item in meta" :key="item.key" :title="item.title || item.text">
            {{ item.text }}
          </span>
        </span>
      </div>
      <div v-if="!compact && meta.length" class="detail-heading__meta">
        <span v-for="item in meta" :key="item.key" :title="item.title || item.text">
          {{ item.text }}
        </span>
      </div>
    </div>
  </div>
</template>

<script>
import Icon from '@/components/Widgets/Icon'

export default {
  name: 'DetailHeading',
  components: { Icon },
  props: {
    title: {
      type: String,
      default: ''
    },
    icon: {
      type: Object,
      default: null
    },
    badges: {
      type: Array,
      default: () => []
    },
    meta: {
      type: Array,
      default: () => []
    },
    // Drawers already show the name in their own header: render one row without the title.
    compact: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return { failedSrc: '' }
  },
  computed: {
    imageSrc() {
      return this.icon?.src !== this.failedSrc ? this.icon?.src : ''
    }
  },
  methods: {
    toLines(tip) {
      if (!tip) return []
      return Array.isArray(tip) ? tip : [tip]
    }
  }
}
</script>

<style lang="scss" scoped>
.detail-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  font-size: 16px;
}

.detail-heading__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 36px;
  height: 36px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 18px;

  img {
    width: 22px;
    height: 22px;
    object-fit: contain;
  }

  &.is-round {
    border-radius: 50%;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }
}

.detail-heading__main {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.detail-heading__line {
  display: flex;
  align-items: center;
  gap: 4px 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.detail-heading__title {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 600;
  line-height: 22px;
}

.detail-heading__badge {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 4px;
  min-height: 20px;
  max-width: 100%;
  box-sizing: border-box;
  overflow-wrap: anywhere;
  padding: 0 7px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
  line-height: 18px;

  // "ok" follows the list's connectivity column, which uses the primary color.
  &.is-ok {
    border-color: var(--el-color-primary-light-7);
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }

  &.is-err {
    border-color: var(--el-color-danger-light-7);
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
  }

  &.is-warn {
    border-color: var(--el-color-warning-light-7);
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
  }
}

.detail-heading__meta {
  display: flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
  line-height: 18px;
  white-space: nowrap;

  > span {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  > span + span::before {
    content: '·';
    margin: 0 7px;
    color: var(--el-text-color-placeholder);
  }

  // The first item identifies the object (address, email); keep it whole unless it is very long.
  > span:first-child {
    flex-shrink: 0;
    max-width: min(360px, 100%);
    color: var(--el-text-color-regular);
  }
}

@media (max-width: 600px) {
  .detail-heading:not(.is-compact) .detail-heading__meta {
    // Keep identifiers readable instead of shrinking each item to an ellipsis.
    overflow-x: auto;
    scrollbar-width: thin;

    > span {
      flex: none;
    }
  }
}

.detail-heading.is-compact {
  gap: 10px;

  .detail-heading__icon {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    font-size: 15px;

    img {
      width: 18px;
      height: 18px;
    }
  }

  .detail-heading__line {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  .detail-heading__meta {
    flex: 1 1 auto;
    margin-left: 4px;
  }
}

.detail-heading__tip {
  display: grid;
  gap: 4px;
  max-width: 320px;
  line-height: 1.5;
}
</style>
