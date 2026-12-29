<template>
  <div>
    <el-dropdown
      ref="protocolMenu"
      :virtual-triggering="!!menuAnchor"
      :virtual-ref="menuAnchor || undefined"
      :disabled="!hasPerm"
      :popper-options="protocolMenuOptions"
      :persistent="false"
      :show-arrow="false"
      :show-timeout="0"
      class="action-connect"
      :placement="menuAnchor ? 'bottom-end' : 'bottom-start'"
      popper-class="account-protocol-menu"
      max-height="min(298px, 45vh)"
      size="small"
      :trigger="menuAnchor ? [] : 'hover'"
      @command="handleProtocolConnect"
      @visible-change="visibleChange"
    >
      <el-button
        v-if="!menuAnchor"
        :aria-label="$t('Connect')"
        class="table-action-btn is-lead-action"
        size="small"
        :disabled="!hasPerm"
        @pointerenter="markPointerInteraction"
        @click="handleBtnConnect"
      >
        <i v-if="formatterArgs.buttonIcon" :class="formatterArgs.buttonIcon" />
        <svg-icon v-else icon-class="action-connect" />
      </el-button>

      <template #dropdown>
        <el-dropdown-menu :aria-label="$t('SelectProtocol')">
          <li class="protocol-heading" role="presentation">{{ $t('SelectProtocol') }}</li>
          <li v-if="!protocols.length" class="protocol-status" role="status">
            <span v-if="protocolRequest" class="protocol-spinner" :aria-label="$t('Loading')" />
            <span v-else>{{ protocolLoadFailed ? $t('LoadFailed') : $t('NoData') }}</span>
          </li>
          <el-dropdown-item
            v-for="protocol in protocols"
            :key="protocol.id || protocol.name"
            :command="protocol.name"
            :aria-label="$t('ConnectViaProtocolInNewTab', { protocol: protocol.name })"
          >
            <span>{{ protocol.name }}</span>
            <svg-icon class="protocol-connect-icon" icon-class="action-connect-new-tab" />
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script>
import store from '@/store'
import { markPointerInteraction } from '@/components/Settings/inputModality'

import BaseFormatter from './base.vue'

const protocolMenuOptions = {
  modifiers: [
    { name: 'offset', options: { offset: [0, 4] } },
    {
      name: 'flip',
      options: { fallbackPlacements: ['bottom-end', 'top-start', 'top-end'], padding: 8 }
    },
    { name: 'preventOverflow', options: { padding: 8 } }
  ]
}

export default {
  name: 'AccountConnectFormatter',
  extends: BaseFormatter,
  emits: ['close'],
  props: {
    menuAnchor: { type: Object, default: null },
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          can: () => true,
          getConnectUrl: (row, protocol, asset) => {
            const assetId = asset ? asset.id : row.asset.id
            return `/luna/admin-connect/?
              asset=${assetId}
              &account=${row.id}
              &protocol=${protocol}
              &org_id=${store.getters.currentOrg.id}
            `.replace(/\s+/g, '')
          },
          asset: null,
          assetUrl: '/api/v1/assets/assets/{id}/',
          buttonIcon: ''
        }
      }
    }
  },
  setup() {
    return { markPointerInteraction, protocolMenuOptions }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs),
      protocols: [],
      protocolRequest: null,
      protocolLoadFailed: false,
      connectPending: false
    }
  },
  computed: {
    hasPerm() {
      const { can } = this.formatterArgs
      return typeof can === 'function'
        ? can({ row: this.row, cellValue: this.cellValue }) === true
        : can === true
    },
    assetId() {
      return this.formatterArgs.asset?.id || this.row.asset?.id
    }
  },
  mounted() {
    if (this.menuAnchor) this.$refs.protocolMenu.handleOpen()
  },
  watch: {
    assetId() {
      this.protocols = []
      this.protocolRequest = null
      this.protocolLoadFailed = false
    }
  },
  methods: {
    handleProtocolConnect(protocol) {
      const url = this.formatterArgs.getConnectUrl(this.row, protocol, this.formatterArgs.asset)
      window.open(url, '_blank')
    },
    visibleChange(visible) {
      if (!visible && this.menuAnchor) this.$emit('close')
      if (visible && this.hasPerm) {
        this.getProtocols(this.assetId)
      }
    },
    async handleBtnConnect() {
      if (this.connectPending || !this.hasPerm) return
      if (!this.protocols.length) {
        const row = this.row
        this.connectPending = true
        await this.getProtocols(this.assetId)
        this.connectPending = false
        if (row !== this.row || !this.$refs.protocolMenu || !this.hasPerm) return
      }
      if (!this.protocols.length) return
      this.$refs.protocolMenu.handleClose()
      this.handleProtocolConnect(this.protocols[0].name)
    },
    getProtocols(assetId) {
      if (this.protocols.length || this.protocolRequest) return this.protocolRequest
      this.protocolLoadFailed = false
      const url = this.formatterArgs.assetUrl.replace('{id}', assetId)
      // Hover and a quick click share one request. Ignore results if the row was reused.
      const request = this.$axios
        .get(url)
        .then(({ protocols }) => {
          if (this.protocolRequest !== request) return
          // LDAP and WinRM are automation-only protocols.
          this.protocols = protocols.filter(({ name }) => name !== 'winrm' && name !== 'ldap')
        })
        .catch(() => {
          if (this.protocolRequest === request) this.protocolLoadFailed = true
        })
        .finally(() => {
          if (this.protocolRequest === request) this.protocolRequest = null
        })
      this.protocolRequest = request
      return request
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.action-connect) {
  .svg-icon {
    display: block;
  }
}
</style>

<style lang="scss">
@use '@/styles/dropdown-menu' as menu;
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.el-popper.el-dropdown__popper.account-protocol-menu {
  @include menu.panel;
  @include menu.colors;
  --el-dropdown-menuItem-hover-color: var(--dropdown-text-color);
  width: max-content;
  min-width: min(180px, calc(100vw - 16px));
  max-width: min(320px, calc(100vw - 16px));
  text-align: start;
  font-size: menu.$font-size;

  .el-dropdown-menu {
    padding: menu.$padding-y menu.$padding-x;
  }

  .protocol-heading {
    @include menu.heading(10px);
    position: sticky;
    top: 0;
    z-index: 1;
    color: var(--dropdown-muted-color);
    background: var(--el-bg-color-overlay);
    font-weight: 400;
  }

  .el-dropdown-menu__item,
  .protocol-status {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    min-height: menu.$row-height;
    padding: 0 10px;
    font-size: menu.$font-size;
    line-height: 20px;
    color: var(--dropdown-text-color);
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .protocol-status {
    color: var(--dropdown-muted-color);
  }

  .protocol-connect-icon {
    flex: none;
    margin-inline-start: auto;
    margin-inline-end: 0;
    font-size: 16px;
    color: var(--dropdown-muted-color);
    visibility: hidden;
    pointer-events: none;
  }

  .el-dropdown-menu__item {
    gap: 12px;

    &:is(:hover, :focus-visible) .protocol-connect-icon {
      visibility: visible;
    }
  }

  .protocol-spinner {
    @include treeToolbar.loading-ring;
  }
}
</style>
