<template>
  <div class="settings-image">
    <div class="settings-image__thumbnail" :class="{ 'on-brand': onBrand }">
      <img v-if="value" :src="value" :alt="title" />
      <el-icon v-else aria-hidden="true"><Picture /></el-icon>
    </div>
    <SettingsManageButton
      v-if="iconOnly"
      :target="title"
      :action="$t('SettingsImage.Change')"
      :disabled="isDisabled"
      @click="visible = true"
    />
    <el-button
      v-else
      class="settings-manage-button"
      :aria-label="`${$t('SettingsImage.Change')} · ${title}`"
      :disabled="isDisabled"
      @click="visible = true"
    >
      {{ $t('SettingsImage.Change') }}
    </el-button>
  </div>
  <SettingsDisclosure
    v-if="previewTitle && value"
    v-model:expanded="expanded"
    class="settings-image__illustration"
    :title="previewTitle"
    preview
    :divided="false"
  >
    <img v-if="expanded" :src="value" :alt="title" />
  </SettingsDisclosure>
  <SettingsDialog
    :visible="visible"
    :title="title"
    :close-on-click-modal="!file && !saving"
    :close-on-press-escape="!file && !saving"
    :before-close="beforeClose"
    destroy-on-close
    @update:visible="!$event && close()"
  >
    <div class="settings-image__editor">
      <div class="settings-image__preview" :class="{ 'on-brand': onBrand }">
        <img
          v-if="preview || value"
          :key="preview || value"
          :src="preview || value"
          :alt="title"
          @load="ready = !!preview"
          @error="onImageError"
        />
        <el-icon v-else aria-hidden="true"><Picture /></el-icon>
      </div>
      <div class="settings-image__picker">
        <input
          ref="picker"
          type="file"
          hidden
          accept="image/png,image/jpeg,image/jpg"
          :disabled="saving || isDisabled"
          @change="selectImage"
        />
        <el-button :disabled="saving || isDisabled" @click="$refs.picker.click()">
          {{ $t('SettingsImage.Choose') }}
        </el-button>
        <span v-if="file">{{ file.name }}</span>
      </div>
      <span v-if="error" class="settings-image__error" role="alert">{{ error }}</span>
      <span v-else>{{ hint }}</span>
    </div>
    <template #footer>
      <el-button class="dialog-cancel-action" :disabled="saving" @click="close">
        {{ $t('Cancel') }}
      </el-button>
      <el-button
        type="primary"
        :loading="saving"
        :disabled="!ready || isDisabled || saving || editor.isSubmitting()"
        @click="save"
      >
        {{ $t('Confirm') }}
      </el-button>
    </template>
  </SettingsDialog>
</template>

<script>
import SettingsDialog from './SettingsDialog.vue'
import SettingsDisclosure from './SettingsDisclosure.vue'
import SettingsManageButton from './SettingsManageButton.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsImageInput',
  inheritAttrs: false,
  components: { SettingsDialog, SettingsDisclosure, SettingsManageButton },
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: {
    field: { type: String, required: true },
    title: { type: String, required: true },
    hint: { type: String, default: '' },
    value: { type: String, default: '' },
    onBrand: Boolean,
    iconOnly: Boolean,
    previewTitle: { type: String, default: '' },
    disabled: Boolean
  },
  data() {
    return {
      visible: false,
      expanded: false,
      file: null,
      preview: '',
      ready: false,
      error: '',
      saving: false
    }
  },
  computed: {
    isDisabled() {
      return this.disabled || !this.editor.canSubmit()
    }
  },
  deactivated() {
    this.visible = false
    this.clearSelection()
  },
  beforeUnmount() {
    this.clearSelection()
  },
  methods: {
    beforeClose(done) {
      if (!this.saving) done()
    },
    close() {
      if (this.saving) return
      this.visible = false
      this.clearSelection()
    },
    clearSelection() {
      if (this.preview) URL.revokeObjectURL(this.preview)
      this.preview = ''
      this.file = null
      this.ready = false
      this.error = ''
    },
    selectImage(event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file) return
      this.clearSelection()
      if (!/\.(?:png|jpe?g)$/i.test(file.name) || !/^image\/(?:png|jpe?g)$/i.test(file.type)) {
        this.error = this.$t('SettingsImage.Format')
        return
      }
      this.file = file
      this.preview = URL.createObjectURL(file)
    },
    onImageError() {
      if (!this.preview) return
      this.clearSelection()
      this.error = this.$t('ImageFileCorruptedOrUnreadable')
    },
    async save() {
      if (
        !this.ready ||
        !this.file ||
        this.saving ||
        this.isDisabled ||
        this.editor.isSubmitting()
      ) {
        return
      }
      this.saving = true
      this.error = ''
      try {
        await this.editor.saveFields({ [this.field]: this.file })
        this.visible = false
        this.clearSelection()
      } catch (error) {
        const detail = error?.response?.data?.[this.field]
        this.error = (Array.isArray(detail) ? detail[0] : detail) || this.$t('SetFailed')
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style scoped>
.settings-image,
.settings-image__picker {
  display: flex;
  align-items: center;
  gap: 12px;
}

.settings-image__illustration {
  width: 100%;
  order: 1;
  min-width: 0;
  margin-top: 3px;

  img {
    display: block;
    width: auto;
    max-width: 100%;
    height: auto;
    margin-inline: auto;
  }
}

.settings-image__thumbnail,
.settings-image__preview {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-lighter);
}

.settings-image__thumbnail {
  width: 108px;
  height: 36px;
  padding: 3px 6px;

  img {
    max-width: 100%;
    max-height: 28px;
  }
}

.settings-image:has(.settings-manage-trigger:enabled:hover) .settings-image__thumbnail {
  border-color: var(--el-color-primary);
}

.settings-image__preview {
  min-height: 120px;
  padding: 16px;

  img {
    max-width: 100%;
    max-height: min(36dvh, 320px);
  }
}

.on-brand {
  background: var(--banner-bg);
}

.settings-image__editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.settings-image__error {
  color: var(--el-color-danger);
}
</style>
