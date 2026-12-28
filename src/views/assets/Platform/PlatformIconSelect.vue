<template>
  <div class="platform-icon-field">
    <el-popover
      v-model:visible="open"
      trigger="click"
      popper-class="dropdown-panel"
      placement="bottom-start"
      :width="360"
      :teleported="false"
      :disabled="disabled"
    >
      <template #reference>
        <el-button
          class="platform-icon-preview"
          :disabled="disabled"
          v-button-tooltip="$t('PlatformIconChange')"
          :aria-label="$t('PlatformIconChange')"
        >
          <PlatformIcon v-if="preview" :src="preview" />
          <el-icon v-else><Picture /></el-icon>
        </el-button>
      </template>
      <el-tabs v-model="tab" class="platform-icon-tabs">
        <el-tab-pane :label="$t('PlatformIconBuiltin')" name="builtin">
          <el-input v-model="search" :placeholder="$t('Search')" clearable :disabled="loading" />
          <el-alert v-if="failed" :title="$t('SelectLoadFailed')" type="error" :closable="false" />
          <div v-else v-loading="loading" class="platform-icon-grid">
            <el-button
              v-for="icon in filteredIcons"
              :key="icon.value"
              class="platform-icon-option"
              :type="modelValue === icon.value ? 'primary' : 'default'"
              :plain="modelValue === icon.value"
              :aria-pressed="modelValue === icon.value"
              :title="icon.label"
              @click="chooseIcon(icon.value)"
            >
              <PlatformIcon :src="icon.icon_url" loading="lazy" />
              <span class="platform-icon-option__label">{{ icon.label }}</span>
            </el-button>
          </div>
        </el-tab-pane>
        <el-tab-pane :label="$t('PlatformIconUpload')" name="upload">
          <AvatarUploadField
            v-model="uploadValue"
            accept="image/png,image/jpeg,image/webp"
            :disabled="disabled"
          />
          <p class="platform-icon-help">{{ $t('PlatformIconUploadHelp') }}</p>
        </el-tab-pane>
      </el-tabs>
    </el-popover>
    <div class="platform-icon-caption">
      <el-button link :disabled="disabled" @click="open = !open">{{ currentLabel }}</el-button>
      <el-button v-if="modelValue" link :disabled="disabled" @click="chooseIcon('')">{{
        $t('PlatformIconReset')
      }}</el-button>
    </div>
  </div>
</template>

<script>
import AvatarUploadField from '@/components/Form/FormFields/AvatarUploadField.vue'

export default {
  inheritAttrs: false,
  components: { AvatarUploadField },
  props: {
    modelValue: { type: [String, File], default: '' },
    disabled: Boolean,
    category: { type: String, default: 'host' },
    platformType: { type: String, default: 'linux' },
    defaultIconUrl: { type: String, default: '' },
    initialIconUrl: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  data() {
    return {
      open: false,
      tab: 'builtin',
      search: '',
      icons: [],
      loading: true,
      failed: false,
      filePreview: '',
      previousIcon: ''
    }
  },
  computed: {
    storedUpload() {
      return typeof this.modelValue === 'string' && /^(?:\/|https?:\/\/)/.test(this.modelValue)
    },
    preview() {
      if (this.modelValue instanceof File) return this.filePreview
      if (this.storedUpload) return this.modelValue
      if (!this.modelValue && this.defaultIconUrl) return this.defaultIconUrl
      return (
        this.icons.find((icon) => icon.value === this.modelValue)?.icon_url || this.initialIconUrl
      )
    },
    currentLabel() {
      if (this.modelValue instanceof File || this.storedUpload) return this.$t('PlatformIconCustom')
      return (
        this.icons.find((icon) => icon.value === this.modelValue)?.label ||
        this.$t('PlatformIconDefault')
      )
    },
    filteredIcons() {
      const search = this.search.trim().toLowerCase()
      return this.icons.filter((icon) =>
        `${icon.label} ${icon.value}`.toLowerCase().includes(search)
      )
    },
    uploadValue: {
      get() {
        return this.modelValue instanceof File || this.storedUpload ? this.modelValue : ''
      },
      set(value) {
        if (
          value instanceof File &&
          (!['image/png', 'image/jpeg', 'image/webp'].includes(value.type) ||
            value.size > 1024 * 1024)
        ) {
          this.$message.error(this.$t('PlatformIconUploadHelp'))
          return
        }
        if (value instanceof File && !(this.modelValue instanceof File)) {
          this.previousIcon = this.modelValue
        }
        this.$emit('update:modelValue', value || this.previousIcon || '')
      }
    }
  },
  watch: {
    modelValue: {
      immediate: true,
      handler(value) {
        if (this.filePreview) URL.revokeObjectURL(this.filePreview)
        this.filePreview = value instanceof File ? URL.createObjectURL(value) : ''
      }
    }
  },
  async mounted() {
    try {
      const icons = await this.$axios.get('/api/v1/assets/platforms/icons/', {
        params: { category: this.category, type: this.platformType }
      })
      this.icons = icons.map((icon) =>
        icon.value
          ? icon
          : {
              ...icon,
              label: this.$t('PlatformIconDefault'),
              icon_url: this.defaultIconUrl || icon.icon_url
            }
      )
    } catch {
      this.failed = true
    } finally {
      this.loading = false
    }
  },
  beforeUnmount() {
    if (this.filePreview) URL.revokeObjectURL(this.filePreview)
  },
  methods: {
    chooseIcon(value) {
      this.$emit('update:modelValue', value)
      this.open = false
    }
  }
}
</script>

<style scoped>
.platform-icon-field {
  display: flex;
  align-items: center;
  gap: 10px;
}
.platform-icon-preview {
  width: 56px;
  height: 56px;
  padding: 5px;
  border-style: dashed;
  border-radius: var(--list-corner-radius, 4px);
}
.platform-icon-preview :deep(> span) {
  width: 100%;
  height: 100%;
}
.platform-icon-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.platform-icon-caption {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}
.platform-icon-caption .el-button {
  margin-left: 0;
}
.platform-icon-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  max-height: 250px;
  min-height: 64px;
  margin-top: 10px;
  overflow-y: auto;
}
.platform-icon-option {
  height: 64px;
  min-width: 0;
  padding: 6px 2px;
  margin: 0;
}
.platform-icon-option :deep(> span) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-width: 0;
}
.platform-icon-option img {
  width: 28px;
  height: 28px;
  object-fit: contain;
}
.platform-icon-option__label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
}
.platform-icon-help {
  margin: 8px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}
</style>
