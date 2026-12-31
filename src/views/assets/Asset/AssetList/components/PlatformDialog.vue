<template>
  <el-drawer
    class="drawer"
    :modal="true"
    :close-on-click-modal="true"
    :show-cancel="false"
    :show-confirm="false"
    :title="$tc('SelectPlatform')"
    :model-value="visible"
    body-class="platform-drawer__body"
    custom-class="drawer"
    size="700px"
    top="1vh"
    @update:model-value="$emit('update:visible', $event)"
  >
    <template #header>
      <div class="drawer-title">
        <span>{{ $tc('SelectPlatform') }}</span>
        <el-link
          class="platform-manage-link"
          underline="never"
          size="small"
          @click="handleManagePlatform"
        >
          <i class="fa fa-external-link" />
          {{ $tc('ManagePlatform') }}
        </el-link>
      </div>
    </template>
    <div v-loading="loading" class="platform-content">
      <el-empty v-if="loadFailed" :description="$t('LoadFailed')">
        <el-button @click="$emit('retry')">{{ $t('Retry') }}</el-button>
      </el-empty>
      <el-empty
        v-else-if="!loading && !Object.keys(iPlatforms).length"
        :description="$t('Empty')"
      />
      <el-row v-else :gutter="20">
        <el-collapse v-model="activeType" accordion>
          <el-collapse-item
            v-for="(ps, cName) in iPlatforms"
            :key="cName"
            :name="cName"
            :title="cName"
          >
            <el-col v-for="(platform, index) of ps" :key="platform.id" :span="8">
              <el-card
                :style="{ borderLeftColor: randomBorderColor(index) }"
                class="platform-item"
                shadow="never"
                @click="handleSelect(platform)"
              >
                <div class="icon-zone">
                  <PlatformIcon :src="getPlatformLogo(platform)" class="asset-icon" />
                </div>
                <span class="platform-name" @mouseenter="updatePlatformTitle">{{
                  platform.name
                }}</span>
              </el-card>
            </el-col>
          </el-collapse-item>
        </el-collapse>
      </el-row>
    </div>
  </el-drawer>
</template>
<script>
import { loadPlatformIcon } from '@/utils/jms/index'
import * as _ from 'lodash-es'

export default {
  name: 'PlatformDrawer',
  components: {},
  props: {
    platforms: { type: Array, required: true },
    allRecentPlatforms: { type: Array, required: true },
    loading: Boolean,
    loadFailed: Boolean,
    visible: {
      type: Boolean,
      default: false
    },
    category: {
      type: String,
      default: 'all'
    }
  },
  emits: ['update:visible', 'select-platform', 'retry'],
  data() {
    return {
      activeType: '',
      recentUsedLabel: this.$t('RecentlyUsed'),
      typeIconMapper: {
        linux: 'fa-linux',
        windows: 'fa-windows',
        unix: '',
        macos: 'fa-apple'
      },
      bottomColors: ['#1c84c6', '#23c6c8', '#1ab394', '#f8ac59', '#783887', '#fc6554']
    }
  },
  computed: {
    iPlatforms() {
      let recentPlatforms = {}
      let platforms = {}
      if (this.category === 'all') {
        recentPlatforms[this.recentUsedLabel] = this.allRecentPlatforms
        platforms = this.allSortedPlatforms
      } else {
        recentPlatforms[this.recentUsedLabel] = this.typeRecentPlatforms
        platforms = this.typeSortedPlatforms
      }
      // 最近使用为空就不用了
      if (recentPlatforms[this.recentUsedLabel].length === 0) {
        recentPlatforms = {}
      }
      return { ...recentPlatforms, ...platforms }
    },
    allSortedPlatforms() {
      return _.groupBy(this.platforms, (item) => item.category.label)
    },
    typeSortedPlatforms() {
      const typedPlatforms = this.platforms.filter((item) => item.category.value === this.category)
      return _.groupBy(typedPlatforms, (item) => item.type.label)
    },
    typeRecentPlatforms() {
      return this.allRecentPlatforms.filter((item) => item.category.value === this.category)
    }
  },
  watch: {
    iPlatforms: {
      immediate: true,
      handler(groups) {
        if (!Object.hasOwn(groups, this.activeType)) this.activeType = Object.keys(groups)[0]
      }
    }
  },
  methods: {
    updatePlatformTitle({ currentTarget: el }) {
      if (el.scrollWidth > el.clientWidth) {
        el.setAttribute('title', el.textContent)
      } else {
        el.removeAttribute('title')
      }
    },
    getPlatformLogo(platform) {
      return loadPlatformIcon(platform.name, platform.type.value, platform.icon_url)
    },
    onConfirm() {
      this.$emit('update:visible', false)
    },
    randomBorderColor(i) {
      const length = this.bottomColors.length
      const colorIndex = i % length
      const color = this.bottomColors[colorIndex]
      return color
    },
    handleSelect(platform) {
      this.$store.dispatch('assets/addToRecentPlatforms', platform)
      this.$emit('select-platform', platform)
    },
    handleManagePlatform() {
      this.$router.push({ name: 'PlatformList' })
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style lang="scss">
.el-drawer.drawer .el-drawer__body.platform-drawer__body {
  padding: 0;
  overflow-y: auto;
}

.platform-manage-link {
  --el-link-text-color: var(--color-link);
  --el-link-hover-text-color: var(--color-link);

  color: var(--color-link);

  .fa-external-link {
    margin-right: 2px;
    color: inherit;
  }
}
</style>

<style lang="scss" scoped>
.platform-content {
  width: 100%;
  min-height: 120px;
  box-sizing: border-box;
  padding: 10px 30px 22px;
}

.platform-item {
  width: 100%;
  margin: 5px 0;
  // 每个平台卡片显式描一圈边框（左侧 4px 为随机强调色）。el-card 默认边框在部分主题/
  // 场景下不可见，这里固定给一圈浅色边框，保证卡片轮廓始终存在。
  border: 1px solid var(--color-border);

  & :deep(.el-card__body) {
    padding: 10px;
    flex-wrap: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  border-left: solid 4px;
}

.platform-item:hover {
  cursor: pointer;
}

.recent {
  font-weight: 500;
  color: #303133;
}

:deep(.el-collapse) {
  width: 100%;
  border: none;

  .el-collapse-item__content {
    display: flex;
    flex-wrap: wrap;
    width: 100%;
    margin: 0 -10px;
    padding-bottom: 10px;
  }

  .el-collapse-item__content > .el-col {
    flex: 0 0 33.333333%;
    max-width: 33.333333%;
    padding: 0 10px;
    box-sizing: border-box;
  }

  .el-collapse-item:last-child {
    .el-collapse-item__header {
      border: none;
    }

    .el-collapse-item__wrap {
      border-bottom: none;
    }
  }
}

@media (max-width: 992px) {
  :deep(.el-collapse .el-collapse-item__content > .el-col) {
    flex-basis: 50%;
    max-width: 50%;
  }
}

@media (max-width: 768px) {
  :deep(.el-collapse .el-collapse-item__content > .el-col) {
    flex-basis: 100%;
    max-width: 100%;
  }
}

:deep(.el-card__body) {
  display: flex;
  align-items: center;
}

.icon-zone {
  width: 2em;
}

.asset-icon {
  height: 2em;
  vertical-align: -0.2em;
  width: 26px;
  object-fit: contain;
  fill: currentColor;
}

.platform-name {
  margin-left: 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding-right: 40px;

  .el-link {
    font-size: 14px;
    font-weight: 400;
    margin-left: 15px;
    color: var(--color-link);
  }
}
</style>
