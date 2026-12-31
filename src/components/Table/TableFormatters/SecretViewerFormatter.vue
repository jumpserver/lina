<template>
  <div class="secret-viewer truncate-content">
    <pre
      v-if="!isEdit"
      v-button-tooltip.verbatim="valueHint"
      class="text"
      :class="{ wrap: formatterArgs.wrap }"
      >{{ currentValue }}</pre
    >

    <el-input
      v-else
      ref="editInput"
      v-model="realValue"
      class="text edit-input"
      size="small"
      @keydown.esc.stop.prevent="cancelEdit"
      @blur="onEditBlur"
    />

    <span ref="secretActions" class="secret-actions">
      <template v-for="item in iActions" :key="item.name">
        <CopyButton
          v-if="item.name === 'copy'"
          :key="row.id"
          cell
          :value="getCopyText"
          :class="{ 'show-on-hover': item.showOnHover }"
          @mousedown.prevent
        />
        <button
          v-else
          type="button"
          v-button-tooltip="item.tooltip"
          :class="{ 'show-on-hover': item.showOnHover }"
          class="cell-action"
          :aria-label="item.tooltip"
          :aria-pressed="item.name === 'view' ? isShow : undefined"
          @mousedown.prevent
          @click.stop="item.action()"
        >
          <svg-icon :icon-class="item.icon" aria-hidden="true" />
        </button>
      </template>
    </span>
  </div>
</template>

<script>
import { downloadText } from '@/utils/common/index'
import BaseFormatter from '@/components/Table/TableFormatters/base.vue'
import { mapGetters } from 'vuex'

export default {
  name: 'SecretViewerFormatter',
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          name: 'key',
          hasShow: true,
          hasDownload: true,
          downloadExtension: '.txt',
          hasCopy: true,
          hasEdit: true,
          defaultShow: false,
          showActionsOnHover: true,
          secretFrom: 'cellValue' // fromCellValue or api
        }
      }
    }
  },
  data() {
    return {
      isEdit: false,
      originalValue: '',
      realValue: this.cellValue,
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs || {}),
      isShow: false,
      hideTimer: null,
      getIt: false,
      vaultUnavailable: false
    }
  },
  computed: {
    ...mapGetters({
      publicSettings: 'publicSettings'
    }),
    hasShow: function () {
      return this.formatterArgs.hasShow && !this.isSSHCertificate && !this.vaultUnavailable
    },
    hasDownload: function () {
      return this.formatterArgs.hasDownload && !this.isSSHCertificate && !this.vaultUnavailable
    },
    hasCopy: function () {
      return this.formatterArgs.hasCopy && !this.isSSHCertificate && !this.vaultUnavailable
    },
    hasEdit: function () {
      return this.formatterArgs.hasEdit && !this.isSSHCertificate && !this.vaultUnavailable
    },
    name: function () {
      return this.formatterArgs.name
    },
    isSSHCertificate() {
      return this.row?.secret_type?.value === 'ssh_certificate'
    },
    iActions() {
      const actions = [
        {
          name: 'edit',
          has: this.hasEdit && this.formatterArgs?.secretType === 'password',
          icon: this.isEdit ? 'tree-check' : 'action-edit',
          action: this.onEdit,
          tooltip: this.$t(this.isEdit ? 'Confirm' : 'Edit')
        },
        {
          name: 'view',
          has: this.hasShow,
          icon: this.isShow ? 'action-hide' : 'action-view',
          action: this.onShow,
          tooltip: this.$t(this.isShow ? 'Hide' : 'View'),
          showOnHover: this.formatterArgs.showActionsOnHover
        },
        {
          name: 'download',
          has: this.hasDownload,
          icon: 'action-download',
          action: this.onDownload,
          tooltip: this.$t('Download')
        },
        {
          name: 'copy',
          has: this.hasCopy,
          showOnHover: this.formatterArgs.showActionsOnHover
        }
      ]
      return actions.filter((action) => action.has)
    },
    valueHint() {
      if (this.vaultUnavailable) return this.$tooltipText(this.$t('VaultSecretUnavailableTip'))
      return this.isShow && !this.formatterArgs.wrap ? this.currentValue : ''
    },
    currentValue() {
      if (this.isSSHCertificate) {
        return this.$t('DynamicCredential')
      }
      if (this.vaultUnavailable) {
        return this.$t('VaultSecretUnavailable')
      }
      if (this.isShow) {
        return this.realValue || '-'
      } else {
        return this.realValue ? '******' : '-'
      }
    }
  },
  watch: {
    cellValue: 'resetSecret',
    'row.id': 'resetSecret'
  },
  mounted() {
    this.resetSecret()
  },
  beforeUnmount() {
    clearTimeout(this.hideTimer)
  },
  methods: {
    resetSecret() {
      clearTimeout(this.hideTimer)
      this.isShow = this.formatterArgs.defaultShow
      this.isEdit = false
      this.originalValue = ''
      this.getIt = false
      this.vaultUnavailable = false
      this.realValue = this.formatterArgs.secretFrom === 'cellValue' ? this.cellValue : '--'
    },
    async getAccountSecret() {
      if (this.publicSettings.SECURITY_DISABLE_VIEW_SECRET) {
        this.$message.warning(this.$tc('AccountSecretReadDisabled'))
        return false
      }
      if (this.formatterArgs.secretFrom === 'cellValue' || this.getIt) {
        return true
      }
      const id = this.row.id
      try {
        const res = await this.$axios.get(`/api/v1/accounts/account-secrets/${id}/`)
        if (this.row.id !== id) return false
        this.realValue = res.secret
        this.getIt = true
        this.vaultUnavailable = false
        return true
      } catch (error) {
        if (this.row.id !== id) return false
        if (error?.response?.data?.code === 'vault_unavailable') {
          this.vaultUnavailable = true
          return false
        }
        throw error
      }
    },
    async onShow() {
      if (!(await this.getAccountSecret())) return
      clearTimeout(this.hideTimer)
      this.isShow = !this.isShow
      // A long token can move its controls under the fixed actions column.
      this.$nextTick(() => {
        this.$refs.secretActions?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      })
      if (!this.isShow) return
      this.hideTimer = setTimeout(() => {
        this.isShow = false
      }, 10000)
    },
    async getCopyText() {
      if (!(await this.getAccountSecret())) return
      return this.realValue
    },
    async onDownload() {
      if (!(await this.getAccountSecret())) return
      downloadText(this.realValue, this.name + this.formatterArgs.downloadExtension)
    },
    async onEdit() {
      // 编辑态下点击(对号)即确认退出；非编辑态点击(铅笔)进入编辑。
      // 不再用 this.isEdit = !this.isEdit,避免 action 图标的 click 与 input blur
      // 竞态导致的重复取反(点对号又被翻回编辑态)。
      if (this.isEdit) {
        this.confirmEdit()
        return
      }
      if (!(await this.getAccountSecret())) return
      this.originalValue = this.realValue
      this.isEdit = true
      this.$nextTick(() => {
        this.$refs.editInput?.focus()
      })
    },
    cancelEdit() {
      this.isEdit = false
      this.realValue = this.originalValue
      this.originalValue = ''
    },
    confirmEdit() {
      this.isEdit = false
      this.originalValue = ''
      this.$emit('input', this.realValue)
    },
    onEditBlur() {
      // action 图标已 @mousedown.prevent,点它们不会触发 blur;
      // 这里只处理点击输入框外部的失焦(同样视为确认)。
      if (this.isEdit) {
        this.confirmEdit()
      }
    }
  }
}
</script>
<style lang="scss" scoped>
.secret-viewer {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
  width: 100%;
  font-size: 13px;

  .text {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
    padding: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;

    &.wrap {
      max-height: 9em;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      text-overflow: clip;
      line-height: 1.5;
    }
  }
}

.secret-actions {
  display: inline-flex;
  margin-inline-start: auto;
  flex-wrap: nowrap;
  scroll-margin-inline-end: calc(var(--trailing-actions-width, 0px) + 4px);
  align-items: center;
  flex: none;
  gap: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .secret-viewer:not(:hover):not(:focus-within)
    .show-on-hover:not(.is-copied, [aria-pressed='true']) {
    opacity: 0;
    pointer-events: none;
  }
}

.edit-input :deep(input) {
  border-left: none;
  border-right: none;
  border-top: none;
  height: 30px;
}
</style>
