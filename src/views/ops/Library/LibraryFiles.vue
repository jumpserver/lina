<template>
  <div class="ops-library-files">
    <el-scrollbar class="ops-library-files__list" max-height="320px">
      <div
        v-for="path in files"
        :key="path"
        :class="['ops-library-files__item', { 'is-active': path === selected }]"
        :title="path"
        role="button"
        tabindex="0"
        @click="open(path)"
        @keydown.enter="open(path)"
      >
        {{ path }}
      </div>
    </el-scrollbar>
    <div v-loading="loading" class="ops-library-files__view">
      <el-empty v-if="!file" :description="$t('OpsLibrary.SelectFile')" :image-size="60" />
      <el-alert
        v-else-if="file.binary"
        type="info"
        :closable="false"
        :title="$t('OpsLibrary.FileBinary')"
      />
      <template v-else>
        <el-alert
          v-if="file.truncated"
          type="warning"
          :closable="false"
          :title="$t('OpsLibrary.FileTruncated')"
          class="ops-library-files__note"
        />
        <pre class="ops-library-files__code">{{ file.content }}</pre>
      </template>
    </div>
  </div>
</template>

<script>
import { libraryFileUrl } from './library'

// The files of a project snapshot in the market: a list and the selected file.
export default {
  name: 'LibraryFiles',
  props: {
    itemId: { type: String, required: true },
    files: { type: Array, default: () => [] }
  },
  data() {
    return { selected: '', file: null, loading: false }
  },
  created() {
    // Open the first playbook, which is what people look for first.
    const first = this.files.find((path) => !path.includes('/') && /\.ya?ml$/.test(path))
    if (first) this.open(first)
  },
  methods: {
    async open(path) {
      this.selected = path
      this.loading = true
      try {
        const file = await this.$axios.get(libraryFileUrl(this.itemId, path))
        if (this.selected === path) this.file = file
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-library-files {
  display: flex;
  gap: 12px;
  min-height: 160px;
}

.ops-library-files__list {
  flex: 0 0 220px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--list-corner-radius, 4px);
}

.ops-library-files__item {
  padding: 4px 8px;
  overflow: hidden;
  font-family: var(--el-font-family-mono, monospace);
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
  cursor: pointer;

  &:hover,
  &.is-active {
    background: var(--el-fill-color-light);
  }

  &.is-active {
    color: var(--el-color-primary);
  }
}

.ops-library-files__view {
  flex: 1;
  min-width: 0;
}

.ops-library-files__note {
  margin-bottom: 8px;
}

.ops-library-files__code {
  max-height: 320px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  font-family: var(--el-font-family-mono, monospace);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre;
}
</style>
