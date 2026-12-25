<template>
  <div>
    <el-dropdown
      ref="protocolMenu"
      :disabled="!hasPerm"
      :popper-options="protocolMenuOptions"
      :show-timeout="0"
      class="action-connect"
      placement="left-start"
      size="small"
      trigger="hover"
      type="primary"
      @command="handleProtocolConnect"
      @visible-change="visibleChange"
    >
      <el-button
        :aria-label="$t('Connect')"
        class="table-action-btn"
        plain
        size="small"
        type="primary"
        :disabled="!hasPerm"
        @pointerenter="markPointerInteraction"
        @click="handleBtnConnect"
      >
        <i v-if="formatterArgs.buttonIcon" :class="formatterArgs.buttonIcon" />
        <svg-icon v-else icon-class="action-connect" />
      </el-button>

      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item disabled>{{ $t('SelectProtocol') }}</el-dropdown-item>
          <el-dropdown-item v-if="!protocols.length" disabled divided>
            <span
              v-if="protocolRequest"
              class="protocol-spinner"
              role="status"
              :aria-label="$t('Loading')"
            />
            <span v-else>{{ protocolLoadFailed ? $t('LoadFailed') : $t('NoData') }}</span>
          </el-dropdown-item>
          <el-dropdown-item
            v-for="(protocol, index) in protocols"
            :key="protocol.id"
            :command="protocol.name"
            :divided="index === 0"
          >
            {{ protocol.name }}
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

function alignProtocolDivider({ state }) {
  const { reference, popper } = state.elements
  const cell = reference.closest?.('td')
  const divider = popper.querySelector('[role="separator"]')
  if (!cell || !divider) return

  // Layout offsets stay stable while the dropdown scales into view.
  let dividerOffset = popper.clientTop
  for (let el = divider; el && el !== popper; el = el.offsetParent) {
    dividerOffset += el.offsetTop
  }
  const buttonOffset = reference.getBoundingClientRect().top - cell.getBoundingClientRect().top
  state.modifiersData.popperOffsets.y -= buttonOffset + dividerOffset
}

const protocolMenuOptions = {
  modifiers: [
    { name: 'alignProtocolDivider', enabled: true, phase: 'beforeMain', fn: alignProtocolDivider },
    { name: 'flip', options: { fallbackPlacements: ['right-start'] } }
  ]
}

export default {
  name: 'AccountConnectFormatter',
  extends: BaseFormatter,
  props: {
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
      return this.formatterArgs.can({ row: this.row, cellValue: this.cellValue })
    }
  },
  watch: {
    'row.asset.id'() {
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
      if (visible && this.hasPerm) {
        this.getProtocols(this.row.asset.id)
      }
    },
    async handleBtnConnect() {
      if (this.connectPending || !this.hasPerm) return
      if (!this.protocols.length) {
        const row = this.row
        this.connectPending = true
        await this.getProtocols(this.row.asset.id)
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
.el-dropdown-menu {
  min-width: 120px;
  padding: 6px var(--dropdown-inset);
  border-radius: 4px;

  :deep(.el-dropdown-menu__item) {
    justify-content: center;
    min-height: 30px;
    padding: 0 16px;
    font-size: 13px;
    line-height: 30px;
  }

  :deep(.el-dropdown-menu__item.is-disabled) {
    cursor: default;
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-primary);
  }
}

.protocol-spinner {
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 2px solid var(--el-text-color-regular);
  border-right-color: transparent;
  border-radius: 50%;
  animation: compact-loading-rotate 0.9s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
}

:deep(.action-connect) {
  cursor: pointer;

  .el-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    min-width: 24px;
    height: 24px;
    padding: 0;
    line-height: 1;
    font-size: 14px;
    box-shadow: none;

    .svg-icon {
      display: block;
    }
  }
}
</style>
