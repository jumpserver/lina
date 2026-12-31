<template>
  <aside class="asset-panel" :aria-label="$t('selectedAssets')">
    <header>
      <h2>
        {{ $t('selectedAssets') }} <span class="count">{{ assets.length }}</span>
      </h2>
      <el-button v-if="assets.length" :disabled="disabled" @click="$emit('add')">
        <el-icon><Plus /></el-icon>{{ $t('AddAsset') }}
      </el-button>
    </header>
    <template v-if="assets.length">
      <div class="search">
        <el-input
          v-model="query"
          clearable
          :placeholder="
            searchFocused ? searchFieldHint([$t('AssetName'), $t('Address')]) : $t('Search')
          "
          :aria-label="$t('Search')"
          @focus="searchFocused = true"
          @blur="searchFocused = false"
          @input="page = 1"
        >
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
      </div>
      <div class="list-area">
        <ul ref="list">
          <li v-for="row in pageRows" :key="row.id">
            <span class="device"
              ><el-icon><Monitor /></el-icon
            ></span>
            <div class="identity">
              <strong :title="row.name">{{ row.name }}</strong
              ><small v-if="row.address" :title="row.address">{{ row.address }}</small>
            </div>
            <el-button
              link
              :disabled="disabled"
              :aria-label="$t('Remove') + ' ' + row.name"
              v-button-tooltip="$t('Remove')"
              @click="$emit('remove', row)"
              ><el-icon><Close /></el-icon
            ></el-button>
          </li>
          <li v-if="!pageRows.length" class="no-results">{{ $t('NoData') }}</li>
        </ul>
      </div>
      <el-pagination
        v-if="filtered.length > pageSize"
        v-model:current-page="page"
        class="pages"
        :page-size="pageSize"
        :total="filtered.length"
        :pager-count="5"
        layout="prev, pager, next"
        size="small"
      />
    </template>
    <div v-else class="empty">
      <span class="empty-device"
        ><el-icon><Monitor /></el-icon
      ></span>
      <el-button :disabled="disabled" @click="$emit('add')"
        ><el-icon><Plus /></el-icon>{{ $t('AddAsset') }}</el-button
      >
    </div>
  </aside>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { searchFieldHint } from '@/utils/vue/searchFieldHint.js'

const props = defineProps({ assets: { type: Array, required: true }, disabled: Boolean })
defineEmits(['add', 'remove'])
const page = ref(1)
const query = ref('')
const searchFocused = ref(false)
const pageSize = 25
const filtered = computed(() => {
  const search = query.value.trim().toLowerCase()
  if (!search) return props.assets
  return props.assets.filter((row) =>
    [row.name, row.address].some((value) => value?.toLowerCase().includes(search))
  )
})
const pageRows = computed(() =>
  filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize)
)
watch(page, () => {
  if (list.value) list.value.scrollTop = 0
})
const list = ref(null)
watch(
  () => filtered.value.length,
  (length) => {
    page.value = Math.min(page.value, Math.max(1, Math.ceil(length / pageSize)))
  }
)
</script>

<style scoped>
.asset-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 16px;
  min-height: 54px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.count {
  padding: 2px 7px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.search {
  padding: 12px 14px 4px;
}
.list-area {
  position: relative;
  flex: 1;
  min-height: 150px;
}
ul {
  position: absolute;
  inset: 0;
  overflow: auto;
  margin: 0;
  padding: 0 12px;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 2px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.device,
.empty-device {
  flex: none;
  display: grid;
  place-items: center;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 7px;
  width: 32px;
  height: 32px;
}
.identity {
  flex: 1;
  min-width: 0;
}
.identity > * {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
strong {
  font-size: 13px;
  font-weight: 550;
}
small,
.no-results {
  color: var(--el-text-color-secondary);
}
small {
  margin-top: 3px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.pages {
  justify-content: center;
  padding: 8px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}
.pages :deep(.el-pager li),
.pages :deep(button) {
  min-width: 22px;
}
.empty {
  flex: 1;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 16px;
  min-height: 150px;
  padding: 20px;
}
.empty-device {
  width: 52px;
  height: 52px;
  font-size: 26px;
  border-radius: 14px;
}
.el-button .el-icon {
  margin-inline-end: 3px;
}
@media (max-width: 760px) {
  .list-area {
    height: 190px;
    flex: none;
  }
  .empty {
    min-height: 96px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
}
</style>
