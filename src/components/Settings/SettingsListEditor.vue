<template>
  <div class="settings-list-editor">
    <el-button
      class="settings-manage-button"
      :disabled="isDisabled"
      :aria-busy="visible && loading"
      @click="openEditor"
    >
      {{ $t('SettingsForm.Manage') }}
    </el-button>
    <SettingsListDialog
      ref="list"
      :visible="visible"
      :loading="loading"
      :title="title"
      :total="entries.length"
      show-zero-total
      :close-on-click-modal="!hasQuickDraft && !pending"
      :close-on-press-escape="!hasQuickDraft && !pending"
      :before-close="beforeClose"
      :destroy-on-close="true"
      :items="items"
      :messages="messages"
      :columns="[{ key: 'label', label: placeholder || $t('SettingsForm.ListValue') }]"
      selectable
      :disabled="isDisabled"
      :actions-pending="pending"
      :action-loading="saving && pendingIds.length > 1"
      :pending-ids="pendingIds"
      :error="requestError"
      :action-label="$t('Remove')"
      :batch-action-label="$t('SettingsForm.BatchRemove')"
      action-tone="danger"
      quick-add
      :quick-add-label="$t('QuickAdd')"
      @update:visible="handleVisibleChange"
      @refresh="refreshList"
      @action="removeItems($event.ids)"
      @add="startQuickAdd"
    >
      <template #notice>
        <el-alert
          v-if="description || examples.length"
          class="settings-list-editor__help"
          :class="{ 'is-expanded': examplesExpanded }"
          type="info"
          :closable="false"
        >
          <template #title>
            <span
              v-if="description"
              v-sanitize="description"
              class="settings-list-editor__help-text"
            />
            <button
              v-if="examples.length"
              type="button"
              class="settings-list-editor__examples-toggle"
              :aria-expanded="examplesExpanded"
              @click="examplesExpanded = !examplesExpanded"
            >
              {{ $t(examplesExpanded ? 'SettingsForm.HideExamples' : 'SettingsForm.ViewExamples') }}
              <el-icon aria-hidden="true"><ArrowDown /></el-icon>
            </button>
            <span v-if="examplesExpanded" class="settings-list-editor__examples" role="list">
              <span
                v-for="example in examples"
                :key="example.value"
                class="settings-list-editor__example"
                role="listitem"
              >
                <span>{{ example.label }}</span>
                <code>{{ example.value }}</code>
              </span>
            </span>
          </template>
        </el-alert>
      </template>
      <template #quick-add="{ disabled, add }">
        <div v-if="adding" class="settings-list-editor__quick-entry">
          <SettingsInput
            ref="quickInput"
            :value="quickValue"
            :placeholder="placeholder"
            :disabled="isDisabled"
            :readonly="saving"
            :aria-busy="saving"
            :aria-label="$t('QuickAdd')"
            :aria-invalid="!!quickError"
            :class="{ 'is-error': quickError }"
            @input="updateQuickValue"
            @blur="handleQuickBlur"
            @keydown.enter.prevent="createItem(true)"
            @keydown.esc.stop.prevent="cancelQuickAdd"
          />
          <p v-if="quickError" class="settings-list-editor__quick-error" role="alert">
            {{ quickError }}
          </p>
        </div>
        <span
          v-else
          class="settings-list-editor__quick-trigger"
          role="button"
          :tabindex="disabled ? -1 : 0"
          :aria-disabled="disabled"
          @click.stop="add"
          @keydown.enter.stop.prevent="add"
          @keydown.space.stop.prevent="add"
        >
          <el-icon aria-hidden="true"><Plus /></el-icon>
          <span>{{ $t('QuickAdd') }}</span>
        </span>
      </template>
    </SettingsListDialog>
  </div>
</template>

<script>
import SettingsListDialog from './SettingsListDialog.vue'
import SettingsInput from './SettingsInput.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsListEditor',
  inheritAttrs: false,
  components: { SettingsListDialog, SettingsInput },
  inject: {
    settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null }
  },
  props: {
    value: { type: Array, default: () => [] },
    disabled: Boolean,
    field: { type: String, default: '' },
    saveImmediately: { type: Boolean, default: false },
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    examples: { type: Array, default: () => [] },
    placeholder: { type: String, default: '' },
    emptySearchText: { type: String, default: '' },
    itemValidator: { type: Function, default: null },
    addDisabledReason: { type: String, default: '' },
    unique: Boolean,
    itemKey: { type: Function, default: null }
  },
  emits: ['change'],
  data() {
    return {
      visible: false,
      examplesExpanded: false,
      entries: [],
      nextEntryId: 0,
      unregisterEditor: null,
      loading: false,
      saving: false,
      pendingIds: [],
      requestError: '',
      adding: false,
      continueAdding: false,
      quickValue: '',
      quickError: ''
    }
  },
  computed: {
    pending() {
      return this.loading || this.saving || !!this.settingsEditorContext?.isSubmitting?.()
    },
    isDisabled() {
      // Permissions determine appearance; a request is only an interaction lock.
      return this.disabled || this.settingsEditorContext?.canSubmit?.() === false
    },
    hasQuickDraft() {
      return this.adding && this.quickValue !== ''
    },
    items() {
      return this.entries.map(({ id, value }) => ({ id, label: value }))
    },
    messages() {
      return {
        search: this.$t('Search'),
        empty: this.$t('NoData'),
        noMatch: this.emptySearchText || this.$t('NoData'),
        selected: (count) => `${this.$t('Selected')} ${count}`
      }
    }
  },
  mounted() {
    this.unregisterEditor = this.settingsEditorContext?.register((target) => {
      return this.visible && this.$refs.list?.getDialogElement()?.contains(target)
    })
  },
  deactivated() {
    this.visible = false
  },
  beforeUnmount() {
    this.unregisterEditor?.()
  },
  methods: {
    syncEntries(values) {
      if (!Array.isArray(values) || values.some((value) => typeof value !== 'string')) {
        throw new Error(this.$t('SetFailed'))
      }
      const available = [...this.entries]
      this.entries = values
        .filter((value) => value.trim())
        .map((value) => {
          const index = available.findIndex((entry) => entry.value === value)
          return index >= 0 ? available.splice(index, 1)[0] : { id: this.nextEntryId++, value }
        })
    },
    openEditor() {
      if (this.visible || this.isDisabled || this.pending) return
      this.examplesExpanded = false
      this.syncEntries(this.value)
      this.adding = false
      this.continueAdding = false
      this.quickValue = ''
      this.quickError = ''
      this.requestError = ''
      this.visible = true
      this.$nextTick(() => this.$refs.list?.clearSearch())
      this.refreshList()
    },
    handleVisibleChange(visible) {
      if (!visible && this.pending) return
      this.visible = visible
    },
    beforeClose(done) {
      if (!this.pending) done()
    },
    async refreshList() {
      if (this.pending) return
      this.loading = true
      this.requestError = ''
      try {
        const values =
          this.saveImmediately && this.settingsEditorContext?.refreshFields
            ? (await this.settingsEditorContext.refreshFields([this.field]))[this.field]
            : this.value
        this.syncEntries(values)
      } catch (error) {
        this.requestError = this.errorMessage(error)
      } finally {
        this.loading = false
      }
    },
    startQuickAdd() {
      if (this.isDisabled || this.pending) return
      this.adding = true
      this.$nextTick(() => {
        const input = this.$refs.quickInput?.$el?.querySelector('input')
        input?.focus()
        input?.scrollIntoView({ block: 'nearest' })
      })
    },
    cancelQuickAdd() {
      if (this.pending) return
      this.adding = false
      this.continueAdding = false
      this.quickValue = ''
      this.quickError = ''
    },
    updateQuickValue(value) {
      if (this.isDisabled || this.pending) return
      this.quickValue = value
      this.quickError = ''
    },
    handleQuickBlur() {
      // Blurring while an Enter request is pending must not reopen/refocus the
      // input after that request succeeds, or submit the same value twice.
      this.continueAdding = false
      if (!this.saving) this.createItem()
    },
    validationMessage(value) {
      if (this.itemValidator && !this.itemValidator(value)) {
        return this.addDisabledReason || this.$t('SettingsForm.InvalidListItem')
      }
      const key = this.itemKey ? this.itemKey(value) : value
      if (
        this.unique &&
        this.entries.some(
          (entry) => (this.itemKey ? this.itemKey(entry.value.trim()) : entry.value.trim()) === key
        )
      ) {
        return this.$t('SettingsForm.DuplicateListItem')
      }
      return ''
    },
    async createItem(continueAdding = false) {
      if (!this.adding || this.isDisabled || this.pending) return
      const value = this.quickValue.trim()
      if (!value) {
        if (!continueAdding) this.cancelQuickAdd()
        return
      }
      this.quickError = this.validationMessage(value)
      if (this.quickError) return
      const nextEntries = [{ id: this.nextEntryId++, value }, ...this.entries]
      this.continueAdding = continueAdding
      this.saving = true
      this.requestError = ''
      let created = false
      try {
        await this.commitEntries(nextEntries)
        this.quickValue = ''
        this.quickError = ''
        this.$refs.list?.clearSearch()
        await this.$nextTick()
        this.$refs.list?.highlightItem(nextEntries[0].id)
        created = true
      } catch (error) {
        this.quickError = this.errorMessage(error)
      } finally {
        this.saving = false
        if (created) this.adding = this.continueAdding
      }
    },
    async removeItems(ids) {
      if (this.isDisabled || this.pending) return
      const selected = new Set(ids)
      const nextEntries = this.entries.filter(({ id }) => !selected.has(id))
      if (nextEntries.length === this.entries.length) return
      this.saving = true
      this.pendingIds = this.entries.filter(({ id }) => selected.has(id)).map(({ id }) => id)
      this.requestError = ''
      try {
        await this.commitEntries(nextEntries)
      } catch (error) {
        this.requestError = this.errorMessage(error)
      } finally {
        this.pendingIds = []
        this.saving = false
      }
    },
    async commitEntries(entries) {
      const values = entries.map(({ value }) => value)
      if (this.saveImmediately) {
        if (!this.field || !this.settingsEditorContext?.saveFields) {
          throw new Error(this.$t('SetFailed'))
        }
        await this.settingsEditorContext.saveFields({ [this.field]: values })
      } else {
        this.$emit('change', values)
      }
      // Only publish confirmed rows. A failed request leaves the previous list
      // and its selection intact, including items hidden by the search filter.
      this.entries = entries
    },
    errorMessage(error) {
      const flatten = (value) => {
        if (typeof value === 'string') return value.trim() ? [value] : []
        if (Array.isArray(value)) return value.flatMap(flatten)
        if (value && typeof value === 'object') return Object.values(value).flatMap(flatten)
        return []
      }
      const data = error?.response?.data
      const candidates = [
        data?.[this.field],
        data?.non_field_errors,
        data?.detail,
        data?.message,
        typeof data === 'string' ? data : null,
        error?.message
      ]
      for (const candidate of candidates) {
        const messages = flatten(candidate)
        if (messages.length) return [...new Set(messages)].join(' ')
      }
      return this.$t('SetFailed')
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-list-editor__help {
  flex: 0 0 auto;
  margin-bottom: 14px;
  overflow-wrap: anywhere;

  &.is-expanded {
    align-items: flex-start;
    max-height: min(280px, 40vh);
    max-height: min(280px, 40dvh);
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  :deep(.el-alert__content) {
    width: 100%;
    min-width: 0;
  }
}

.settings-list-editor__help-text {
  display: inline;
  white-space: pre-line;
}

.settings-list-editor__examples-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  margin-inline-start: 6px;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: none;
  color: inherit;
  font: inherit;
  white-space: nowrap;
  vertical-align: baseline;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }

  &[aria-expanded='true'] .el-icon {
    transform: rotate(180deg);
  }
}

.settings-list-editor__examples {
  display: grid;
  gap: 6px;
  margin-top: 8px;
}

.settings-list-editor__example {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 4px 12px;

  > code {
    padding: 0;
    background: none;
    color: inherit;
    font-size: inherit;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}

@media (max-width: 480px) {
  .settings-list-editor__example {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}

.settings-list-editor__quick-entry {
  width: 100%;
  min-width: 0;

  :deep(.el-input) {
    width: 100%;
    --el-input-height: 30px;
  }

  :deep(.el-input__wrapper) {
    border-radius: var(--list-corner-radius, 4px);
  }

  :deep(.is-error .el-input__wrapper) {
    border: 1px solid var(--el-color-danger);
    box-shadow: none;
  }
}

.settings-list-editor__quick-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  color: var(--color-text-secondary);
  cursor: pointer;

  :deep(svg) {
    stroke: currentColor;
    stroke-width: 32;
    stroke-linejoin: round;
  }

  &[aria-disabled='true'] {
    color: var(--el-text-color-disabled);
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid var(--color-link, #1c84c5);
    outline-offset: 2px;
    border-radius: var(--list-corner-radius, 4px);
  }
}

.settings-list-editor__quick-error {
  margin: 5px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
</style>
