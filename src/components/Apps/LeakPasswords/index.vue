<template>
  <div class="weak-passwords">
    <SettingsManageButton
      :target="$t('LeakPasswordList')"
      :disabled="!canManage"
      :aria-busy="visible && loading"
      @click="onOpenDialog"
    />
    <SettingsListDialog
      ref="list"
      :visible="visible"
      :title="$t('LeakPasswordList')"
      :description="$t('SecurityPasswordLayout.QuickAddHelp')"
      :total="total"
      :items="entries"
      :columns="[{ key: 'password', label: $t('Password') }]"
      :messages="messages"
      :loading="loading"
      :search-disabled="hasDraft"
      :loading-more="loadingMore"
      selection-tone="danger"
      pagination
      :current-page="currentPage"
      :page-size="pageSize"
      :pagination-total="resultTotal"
      :pagination-disabled="hasDraft"
      :selection-pending="loadingMore || searchPending"
      :actions-pending="busy || editingId !== null || adding"
      :pending-ids="pendingIds"
      :error="requestError || draftError"
      :disabled="!canManage"
      :close-on-click-modal="!hasDraft && !busy"
      :close-on-press-escape="!hasDraft && !busy"
      :before-close="beforeClose"
      :destroy-on-close="true"
      :quick-add="canManage"
      :quick-add-label="$t('QuickAdd')"
      remote-search
      selectable
      reserve-selection
      @update:visible="setVisible"
      @search-change="search"
      @page-change="changePage"
      @page-size-change="changePageSize"
      @refresh="loadEntries()"
      @add="startAdd"
      @action="removeEntries($event.ids)"
      @selection-change="selectedIds = $event.ids"
    >
      <template #toolbar-actions="{ selectedIds: ids, runAction }">
        <el-button
          type="danger"
          :disabled="!canManage || !ids.length || busy || hasDraft"
          @click="runAction"
        >
          {{ $t('SettingsForm.BatchRemove') }}{{ ids.length ? ` (${ids.length})` : '' }}
        </el-button>
      </template>
      <template #search-actions>
        <el-button
          class="settings-list__icon-button"
          :disabled="!canManage || busy || hasDraft"
          v-button-tooltip="$t('Import')"
          :aria-label="$t('Import')"
          @click="importVisible = true"
        >
          <template #icon><Icon icon="upload" aria-hidden="true" /></template>
        </el-button>
        <el-button
          class="settings-list__icon-button"
          :disabled="!canManage || busy || hasDraft"
          v-button-tooltip="$t('Export')"
          :aria-label="$t('Export')"
          @click="openExport"
        >
          <template #icon><Icon icon="download" aria-hidden="true" /></template>
        </el-button>
      </template>
      <template v-if="adding" #quick-add>
        <div class="settings-list__entry">
          <SettingsInput
            ref="addInput"
            :value="draft"
            :maxlength="1024"
            :readonly="saving"
            :aria-label="$t('QuickAdd')"
            :aria-invalid="!!draftError"
            :class="{ 'is-error': draftError }"
            @input="updateDraft"
            @blur="addBlur"
            @keydown.enter.stop.prevent="saveAdd(true)"
            @keydown.esc.stop.prevent="cancelEdit"
          />
        </div>
      </template>
      <template #cell-password="{ item, value, highlighted }">
        <div v-if="editingId === item.id" class="settings-list__entry" @click.stop>
          <SettingsInput
            ref="editInput"
            :value="draft"
            :maxlength="1024"
            :readonly="saving"
            :aria-label="$t('Password')"
            :aria-invalid="!!draftError"
            :class="{ 'is-error': draftError }"
            @input="updateDraft"
            @keydown.enter.stop.prevent="saveEdit"
            @keydown.esc.stop.prevent="cancelEdit"
          />
        </div>
        <span v-else class="weak-passwords__value" :class="{ 'is-highlighted': highlighted }">{{
          value
        }}</span>
      </template>
      <template #row-actions="{ item, pending }">
        <div class="weak-passwords__row-actions">
          <template v-if="editingId === item.id">
            <el-button text :loading="saving" :disabled="!canManage" @click="saveEdit">{{
              $t('Save')
            }}</el-button>
            <el-button text class="dialog-cancel-action" :disabled="saving" @click="cancelEdit">{{
              $t('Cancel')
            }}</el-button>
          </template>
          <template v-else>
            <el-button
              class="settings-list__row-icon"
              text
              v-button-tooltip="$t('Edit')"
              :aria-label="$t('Edit')"
              :disabled="!canManage || pending"
              @click="startEdit(item)"
            >
              <template #icon><svg-icon icon-class="action-edit-filled" /></template>
            </el-button>
            <el-button
              class="settings-list__row-icon settings-list__row-icon--danger weak-passwords__remove"
              text
              v-button-tooltip="$t('Remove')"
              :aria-label="$t('Remove')"
              :disabled="!canManage || (pending && !pendingIds.includes(item.id))"
              :loading="pendingIds.includes(item.id)"
              @click="removeEntries([item.id])"
            >
              <template #icon><svg-icon icon-class="action-remove" /></template>
            </el-button>
          </template>
        </div>
      </template>
    </SettingsListDialog>
    <WeakPasswordTransfer
      v-model:import-visible="importVisible"
      v-model:export-visible="exportVisible"
      :url="url"
      :selected-ids="selectedIds"
      :query="query"
      :disabled="!canManage"
      @imported="handleImported"
      @busy="transferBusy = $event"
    />
  </div>
</template>

<script>
import { SettingsListDialog, SettingsInput } from '@/components/Settings'
import SettingsManageButton from '@/components/Settings/SettingsManageButton.vue'
import { createSourceIdCache } from '@/api/common'
import { getErrorResponseMsg } from '@/utils/common'
import Icon from '@/components/Widgets/Icon/index.vue'
import WeakPasswordTransfer from './WeakPasswordTransfer.vue'

export default {
  name: 'LeakPasswords',
  inheritAttrs: false,
  components: {
    SettingsManageButton,
    SettingsListDialog,
    SettingsInput,
    WeakPasswordTransfer,
    Icon
  },
  emits: ['count-change'],
  props: { url: { type: String, default: '/api/v1/settings/leak-passwords/' } },
  data() {
    return {
      visible: false,
      entries: [],
      total: 0,
      resultTotal: 0,
      offset: 0,
      currentPage: 1,
      pageSize: 100,
      query: '',
      selectedIds: [],
      loading: false,
      loadingMore: false,
      saving: false,
      pendingIds: [],
      requestError: '',
      requestVersion: 0,
      countVersion: 0,
      searchTimer: null,
      active: true,
      adding: false,
      continueAdding: false,
      editingId: null,
      draft: '',
      draftError: '',
      importVisible: false,
      exportVisible: false,
      transferBusy: false,
      searchPending: false,
      lifecycleVersion: 0,
      reloadAfterMutation: false
    }
  },
  computed: {
    canManage() {
      return this.$hasPerm('settings.change_security')
    },
    busy() {
      return (
        this.loading || this.loadingMore || this.searchPending || this.saving || this.transferBusy
      )
    },
    hasDraft() {
      return this.editingId !== null || (this.adding && this.draft !== '')
    },
    messages() {
      return {
        search: this.$t('SecurityPasswordLayout.SearchWeakPasswords'),
        selectAll: this.$t('SettingsForm.SelectLoaded'),
        empty: this.$t(
          this.query
            ? 'SecurityPasswordLayout.NoMatchingPasswords'
            : 'SecurityPasswordLayout.NoWeakPasswords'
        ),
        noMatch: this.$t('SecurityPasswordLayout.NoMatchingPasswords')
      }
    }
  },
  watch: {
    total(count) {
      this.$emit('count-change', count)
    }
  },
  created() {
    this.loadCount()
  },
  activated() {
    const returning = !this.active
    this.active = true
    if (returning) this.loadCount()
  },
  deactivated() {
    this.cleanup()
  },
  beforeUnmount() {
    this.cleanup()
  },
  methods: {
    cleanup() {
      this.active = false
      this.visible = this.importVisible = this.exportVisible = false
      this.requestVersion++
      this.countVersion++
      this.lifecycleVersion++
      this.loading = this.loadingMore = this.searchPending = false
      clearTimeout(this.searchTimer)
    },
    async loadCount() {
      if (!this.canManage) return
      const version = ++this.countVersion
      try {
        const response = await this.$axios.get(this.url, {
          params: { limit: 1 },
          disableFlashErrorMsg: true
        })
        if (
          version === this.countVersion &&
          this.active &&
          Number.isInteger(response.count) &&
          response.count >= 0
        ) {
          this.total = response.count
          this.$emit('count-change', this.total)
        }
      } catch {
        /* Keep the count unknown until a successful read. */
      }
    },
    onOpenDialog() {
      if (!this.canManage || this.visible || this.busy || !this.active) return
      this.countVersion++
      this.query = ''
      this.currentPage = 1
      this.selectedIds = []
      this.cancelEdit()
      this.visible = true
      this.loadEntries()
    },
    setVisible(value) {
      if (!value && this.busy) return
      this.visible = value
      if (!value) {
        this.cancelEdit()
        clearTimeout(this.searchTimer)
        this.requestVersion++
      }
    },
    beforeClose(done) {
      if (!this.busy) done()
    },
    async loadEntries({
      background = false,
      page = this.currentPage,
      pageSize = this.pageSize
    } = {}) {
      if (!this.canManage || !this.active || this.saving || this.transferBusy) {
        return
      }
      const version = ++this.requestVersion
      const query = this.query
      const offset = (page - 1) * pageSize
      if (background) this.loadingMore = true
      else {
        this.loading = true
        this.loadingMore = false
      }
      this.requestError = ''
      try {
        const response = await this.$axios.get(this.url, {
          params: { limit: pageSize, offset, q: query, order: '-id' },
          disableFlashErrorMsg: true
        })
        if (!this.active || version !== this.requestVersion) return
        if (!Array.isArray(response.results) || !Number.isFinite(response.count)) {
          throw new Error(this.$t('SetFailed'))
        }
        const lastPage = Math.max(1, Math.ceil(response.count / pageSize))
        if (page > lastPage) {
          return await this.loadEntries({ background, page: lastPage, pageSize })
        }
        // Keep the confirmed page and its selection visible during navigation.
        // Commit data and pager together while preserving reserved selections.
        this.currentPage = page
        this.pageSize = pageSize
        this.entries = response.results
        this.offset = offset + response.results.length
        this.resultTotal = response.count
        if (!query) this.total = response.count
      } catch (error) {
        if (version === this.requestVersion) {
          this.requestError = this.$t('SecurityPasswordLayout.LoadFailed')
        }
      } finally {
        if (version === this.requestVersion) this.loading = this.loadingMore = false
      }
    },
    search(query) {
      const normalized = query.trim()
      if (normalized === this.query) return
      this.query = normalized
      this.currentPage = 1
      this.requestVersion++
      this.loading = this.loadingMore = false
      this.searchPending = true
      this.$refs.list?.clearSelection()
      clearTimeout(this.searchTimer)
      this.searchTimer = setTimeout(() => {
        this.searchPending = false
        if (this.saving || this.transferBusy) this.reloadAfterMutation = true
        else this.loadEntries()
      }, 250)
    },
    changePage(page) {
      if (this.busy || this.hasDraft || page === this.currentPage) return
      this.loadEntries({ background: true, page })
    },
    changePageSize(size) {
      if (this.busy || this.hasDraft || size === this.pageSize) return
      this.loadEntries({ background: true, page: 1, pageSize: size })
    },
    updateDraft(value) {
      this.draft = value
      this.draftError = ''
    },
    validDraft() {
      const value = this.draft.trim()
      if (!value) this.draftError = this.$t('SecurityPasswordLayout.ImportPasswordRequired')
      else if (Array.from(value).length > 1024) {
        this.draftError = this.$t('SettingsForm.MaxLength', { max: 1024 })
      } else this.draftError = ''
      return !this.draftError
    },
    focusInput(name) {
      this.$nextTick(() => this.$refs[name]?.$el?.querySelector('input')?.focus())
    },
    async startAdd() {
      if (!this.canManage || this.busy || this.editingId !== null || this.adding) return
      if (this.query || this.currentPage !== 1) {
        if (this.query) this.$refs.list?.clearSelection()
        this.query = ''
        this.currentPage = 1
        this.$refs.list?.clearSearch()
        await this.loadEntries()
        if (!this.active || !this.visible || this.requestError) return
      }
      this.adding = true
      this.draft = this.draftError = ''
      this.focusInput('addInput')
    },
    addBlur() {
      this.continueAdding = false
      if (!this.saving) this.saveAdd(false)
    },
    cancelEdit() {
      if (this.saving) return
      this.adding = false
      this.continueAdding = false
      this.editingId = null
      this.draft = this.draftError = ''
    },
    async saveAdd(keepOpen) {
      if (!this.canManage || this.busy || !this.adding) return
      this.continueAdding = keepOpen
      if (!this.draft.trim()) {
        if (!keepOpen) this.cancelEdit()
        return
      }
      if (!this.validDraft()) return
      const lifecycle = this.lifecycleVersion
      this.saving = true
      try {
        const item = await this.$axios.post(
          this.url,
          { password: this.draft.trim() },
          { disableFlashErrorMsg: true }
        )
        if (!this.active || lifecycle !== this.lifecycleVersion) return
        this.entries = [item, ...this.entries].slice(0, this.pageSize)
        this.total++
        this.resultTotal++
        this.offset = this.entries.length
        this.draft = ''
        await this.$nextTick()
        this.$refs.list?.highlightItem(item.id)
        this.$message.success(this.$t('UpdateSuccessMsg'))
        if (this.continueAdding) this.focusInput('addInput')
        else this.adding = false
      } catch (error) {
        this.draftError = getErrorResponseMsg(error) || this.$t('SetFailed')
      } finally {
        this.saving = false
        this.finishMutation(lifecycle)
      }
    },
    startEdit(item) {
      if (!this.canManage || this.busy || this.hasDraft) return
      this.cancelEdit()
      this.editingId = item.id
      this.draft = item.password
      this.focusInput('editInput')
    },
    async saveEdit() {
      if (!this.canManage || this.busy || this.editingId === null || !this.validDraft()) return
      const id = this.editingId
      const value = this.draft.trim()
      if (this.entries.find((item) => item.id === id)?.password === value) {
        this.cancelEdit()
        return
      }
      const lifecycle = this.lifecycleVersion
      this.saving = true
      try {
        const confirmed = await this.$axios.patch(
          `${this.url}${id}/`,
          { password: value },
          { disableFlashErrorMsg: true }
        )
        if (!this.active || lifecycle !== this.lifecycleVersion) return
        this.entries = this.entries.map((item) => (item.id === id ? confirmed : item))
        if (this.query) this.reloadAfterMutation = true
        this.editingId = null
        this.draft = ''
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch (error) {
        this.draftError = getErrorResponseMsg(error) || this.$t('SetFailed')
      } finally {
        this.saving = false
        this.finishMutation(lifecycle)
      }
    },
    async removeEntries(ids) {
      if (!this.canManage || this.busy || this.hasDraft || !ids.length) return
      const available = new Set([...this.entries.map(({ id }) => id), ...this.selectedIds])
      const requested = [...new Set(ids)].filter((id) => available.has(id))
      if (!requested.length) return
      const lifecycle = this.lifecycleVersion
      this.saving = true
      this.pendingIds = requested
      this.requestError = ''
      try {
        if (requested.length === 1) {
          await this.$axios.delete(`${this.url}${requested[0]}/`, { disableFlashErrorMsg: true })
        } else {
          const { spm } = await createSourceIdCache(requested)
          if (!spm) throw new Error(this.$t('SetFailed'))
          if (!this.active || lifecycle !== this.lifecycleVersion) return
          await this.$axios.delete(this.url, { params: { spm }, disableFlashErrorMsg: true })
        }
        if (!this.active || lifecycle !== this.lifecycleVersion) return
        this.entries = this.entries.filter(({ id }) => !requested.includes(id))
        this.$refs.list?.removeSelection(requested)
        this.selectedIds = this.selectedIds.filter((id) => !requested.includes(id))
        this.total = Math.max(0, this.total - requested.length)
        this.resultTotal = Math.max(0, this.resultTotal - requested.length)
        this.currentPage = Math.min(
          this.currentPage,
          Math.max(1, Math.ceil(this.resultTotal / this.pageSize))
        )
        this.offset = (this.currentPage - 1) * this.pageSize + this.entries.length
        this.reloadAfterMutation = true
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch (error) {
        this.requestError = getErrorResponseMsg(error) || this.$t('SetFailed')
      } finally {
        this.saving = false
        this.pendingIds = []
        this.finishMutation(lifecycle)
      }
    },
    finishMutation(lifecycle) {
      if (this.active && lifecycle !== this.lifecycleVersion) {
        this.loadCount()
        if (this.visible) this.loadEntries()
      }
      if (this.active && this.reloadAfterMutation) {
        this.reloadAfterMutation = false
        this.loadEntries({ background: true })
      }
    },
    openExport() {
      if (!this.busy && !this.hasDraft) this.exportVisible = true
    },
    async handleImported() {
      if (!this.active) return
      this.currentPage = 1
      await this.loadCount()
      await this.loadEntries()
    }
  }
}
</script>

<style lang="scss" scoped>
.weak-passwords__row-actions {
  display: flex;
  gap: 6px;
}
.weak-passwords__value {
  display: block;
  overflow-wrap: anywhere;
  transition: color 600ms ease;
}
.weak-passwords__value.is-highlighted {
  color: var(--el-color-primary);
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .weak-passwords__value {
    transition: none;
  }
}
</style>
