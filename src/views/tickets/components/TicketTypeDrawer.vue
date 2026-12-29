<template>
  <el-drawer
    class="ticket-type-drawer"
    :model-value="true"
    :before-close="(done) => canLeaveTab() && done()"
    :title="$t('RequestTickets')"
    size="min(720px, 100vw)"
    body-class="ticket-type-drawer__body"
    @closed="$emit('close')"
  >
    <div v-loading="loading" class="ticket-type-content">
      <el-tabs v-model="tab" :before-leave="canLeaveTab">
        <el-tab-pane name="types" :label="$t('TicketType')" />
        <el-tab-pane name="template" :label="$t('TicketMyTemplates')" />
        <el-tab-pane name="draft" :label="draftLabel" />
      </el-tabs>
      <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
      <TicketFormList
        v-else-if="!loading && tab !== 'types'"
        ref="formList"
        :key="tab"
        :kind="tab"
        :plugins="plugins"
        @select="(form, edit) => $emit('select-form', form, edit)"
        @deleted="tab === 'draft' && $emit('draft-deleted')"
      />
      <el-row v-else-if="plugins.length" :gutter="20">
        <el-col v-for="(plugin, index) in plugins" :key="plugin.type" :xs="24" :sm="12" :md="8">
          <el-card
            class="ticket-type-item"
            :style="{ borderLeftColor: colors[index % colors.length] }"
            shadow="never"
            role="button"
            tabindex="0"
            @click="$emit('select-type', plugin)"
            @keydown.enter.prevent="$emit('select-type', plugin)"
            @keydown.space.prevent="$emit('select-type', plugin)"
          >
            <svg-icon :icon-class="iconFor(plugin.type)" class="ticket-type-icon" />
            <span class="ticket-type-name">{{ typeLabel(plugin) }}</span>
          </el-card>
        </el-col>
      </el-row>
      <el-empty v-else-if="!loading && !error" :description="$t('NoData')" />
    </div>
  </el-drawer>
</template>

<script>
import { getTicketTypeLabel } from '../const'
import TicketFormList from './TicketFormList.vue'

const icons = {
  apply_asset: 'assets',
  view_secret: 'password',
  file_transfer: 'file-transfer',
  download_replay: 'download',
  change_secret: 'change-password'
}

export default {
  name: 'TicketTypeDrawer',
  components: { TicketFormList },
  props: {
    initialTab: { type: String, default: 'types' },
    draftCount: { type: Number, default: null }
  },
  emits: ['close', 'select-type', 'select-form', 'draft-deleted'],
  data() {
    return {
      tab: this.initialTab,
      loading: true,
      error: '',
      plugins: [],
      colors: ['#1c84c6', '#23c6c8', '#1ab394', '#f8ac59', '#783887', '#fc6554']
    }
  },
  computed: {
    draftLabel() {
      return this.$t('TicketDrafts') + (this.draftCount === null ? '' : ` (${this.draftCount})`)
    }
  },
  async created() {
    try {
      const plugins = await this.$axios.get('/api/v1/tickets/ticket-types/')
      this.plugins = plugins.filter((plugin) => plugin.self_service)
    } catch (error) {
      this.error = error.response?.data?.detail || error.message
    } finally {
      this.loading = false
    }
  },
  methods: {
    canLeaveTab() {
      return !this.$refs.formList?.deleting
    },
    typeLabel(plugin) {
      return getTicketTypeLabel({ value: plugin.type, label: plugin.label }, this.$t)
    },
    iconFor(type) {
      return icons[type] || 'ticket'
    }
  }
}
</script>

<style lang="scss">
.el-drawer.ticket-type-drawer .el-drawer__header {
  margin-bottom: 0;
  padding: 15px 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.el-drawer.ticket-type-drawer .el-drawer__body.ticket-type-drawer__body {
  padding: 0;
  overflow-y: auto;
}
</style>

<style lang="scss" scoped>
.ticket-type-content {
  min-height: 140px;
  padding: 12px 20px 20px;
}
.ticket-type-content :deep(.el-col) {
  display: flex;
}
.ticket-type-item {
  display: flex;
  flex-direction: column;
  width: 100%;
  margin: 5px 0;
  border: 1px solid var(--color-border);
  border-left: 4px solid;
  cursor: pointer;
}
.ticket-type-item:hover,
.ticket-type-item:focus-visible:not([data-shortcut-focus]) {
  border-color: var(--el-color-primary);
  border-left-color: var(--el-color-primary) !important;
}
.ticket-type-item:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}
.ticket-type-item :deep(.el-card__body) {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 10px;
  min-width: 0;
  box-sizing: border-box;
  padding: 10px;
}
.ticket-type-icon {
  flex: 0 0 26px;
  width: 26px;
  height: 26px;
}
.ticket-type-name {
  min-width: 0;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
</style>
