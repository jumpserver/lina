<template>
  <div class="term-wrapper">
    <div class="term-header">
      <div class="header-text">{{ $tc('Output') }}</div>
      <div v-if="executionInfo.status" class="header-status">
        <span class="status-item">
          <el-link @click="viewConfirmRunAssets">
            <span>{{ selectAssets.length }}</span>
          </el-link>
          <span style="display: inline-block" @click="viewConfirmRunAssets">
            {{ $t('AssetsSelected') }}
          </span>
        </span>
        <span class="status-item">
          <span>{{ $tc('Status') }}: </span>
          <span
            :class="{
              status_success: executionInfo.status.value === 'success',
              status_warning: executionInfo.status.value === 'timeout',
              status_danger: executionInfo.status.value === 'failed'
            }"
            >{{ $tc('' + executionInfo.status.label) }}</span
          >
        </span>
        <template v-if="summary">
          <span class="status-item">
            <span>{{ $tc('Success') }}: </span>
            <span class="status_success">{{ summary.success }}</span>
          </span>
          <span class="status-item">
            <span>{{ $tc('Failed') }}: </span>
            <span class="status_danger">{{ summary.failed }}</span>
          </span>
        </template>
        <span v-if="executionInfo.summary?.unexecuted" class="status-item">
          <span>{{ $tc('NotExecuted') }}: </span>
          <span class="status_warning">{{ executionInfo.summary.unexecuted }}</span>
          <span v-if="executionInfo.summary.error_code === 'command_acl_rejected'">
            ({{ $tc('CommandRejectedByACL') }})
          </span>
        </span>
        <span class="status-item">
          <span>{{ $tc('TimeDelta') }}: </span>
          <span>{{ executionInfo.timeCost }}s</span>
        </span>
      </div>
      <div v-if="showToolBar" class="actions">
        <div v-for="(item, index) in toolbar" :key="index" class="action-item">
          <el-button
            v-if="!item.isScrollButton || showScrollButton"
            v-button-tooltip="item.tip"
            size="small"
            type="primary"
            :aria-label="item.tip"
            @click="item.callback()"
          >
            <svg-icon :icon-class="item.icon" />
          </el-button>
        </div>
      </div>
    </div>
    <div id="terminal" ref="terminal" class="xterm" />
  </div>
</template>

<script>
import { markRaw } from 'vue'
import { downloadText } from '@/utils/common/index'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import 'xterm/css/xterm.css'
import { colorToRgba, getCssVar } from '@/utils/theme/color'

export default {
  name: 'Term',
  props: {
    showToolBar: {
      type: [Boolean, Object],
      default: () => {
        return false
      }
    },
    xtermConfig: {
      type: Object,
      default: () => {}
    },
    executionInfo: {
      type: Object,
      // eslint-disable-next-line vue/require-valid-default-prop
      default: {}
    },
    selectAssets: {
      type: Array,
      default: () => []
    }
  },
  data() {
    const selectionColor = colorToRgba(getCssVar('--color-text-primary', '#000'), 0.18)
    return {
      xterm: markRaw(
        new Terminal(
          Object.assign(
            {
              fontFamily: 'monaco, Consolas, "Lucida Console", monospace',
              lineHeight: 1.2,
              fontSize: 13,
              scrollback: 9999999,
              rightClickSelectsWord: true,
              theme: {
                background: getCssVar('--panel-background-color', '#fff'),
                foreground: getCssVar('--color-text-primary', '#000'),
                selectionBackground: selectionColor,
                selectionInactiveBackground: selectionColor
              }
            },
            this.xtermConfig
          )
        )
      ),
      toolbar: [
        {
          tip: this.$tc('ScrollToTop'),
          icon: 'arrow-up',
          callback: this.scrollToTop,
          isScrollButton: true
        },
        {
          tip: this.$tc('ScrollToBottom'),
          icon: 'arrow-down',
          callback: this.scrollToBottom,
          isScrollButton: true
        },
        {
          tip: this.$tc('ClearScreen'),
          icon: 'refresh',
          callback: () => {
            this.xterm.reset()
          }
        },
        {
          tip: this.$tc('Export'),
          icon: 'download',
          callback: () => {
            this.xterm.selectAll()
            const text = this.xterm.getSelection()
            const filename = `${this.xtermConfig?.type}_${this.xtermConfig?.taskId}.log`
            downloadText(text, filename)
          }
        }
      ],
      showScrollButton: false
    }
  },
  computed: {
    resolvedTheme() {
      return this.$store?.getters?.resolvedTheme
    },
    summary() {
      const { ok, failures = {}, dark = {} } = this.executionInfo.summary || {}
      if (!ok) return null
      return {
        success: ok.length,
        failed: Object.keys({ ...failures, ...dark }).length
      }
    }
  },
  watch: {
    resolvedTheme() {
      this.applyTheme()
    }
  },
  mounted: function () {
    const terminalContainer = this.$refs.terminal
    const fitAddon = new FitAddon()
    this.xterm.loadAddon(fitAddon)
    this.xterm.open(terminalContainer)
    fitAddon.fit()
    // Advanced options and wrapped status text change the space available for output.
    this.resizeObserver = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.height) fitAddon.fit()
    })
    this.resizeObserver.observe(terminalContainer)
    this.xterm.scrollToBottom()
    this.xterm.onScroll(this.checkScroll)
    this.applyTheme()
  },
  beforeUnmount() {
    this.resizeObserver.disconnect()
    this.xterm.dispose()
  },
  methods: {
    applyTheme() {
      const selectionColor = colorToRgba(getCssVar('--color-text-primary', '#000'), 0.18)
      this.xterm.options.theme = {
        ...this.xterm.options.theme,
        background: getCssVar('--panel-background-color', '#fff'),
        foreground: getCssVar('--color-text-primary', '#000'),
        selectionBackground: selectionColor,
        selectionInactiveBackground: selectionColor
      }
    },
    reset: function () {
      this.xterm.reset()
    },
    write: function (val) {
      this.xterm.write(val)
    },
    checkScroll(position) {
      this.showScrollButton = position > 0
    },
    scrollToTop() {
      // 不能改，只有这么写才能保证上箭头和下箭头不消失
      this.$nextTick(() => {
        this.xterm.scrollToTop()
      })
      setTimeout(() => {
        this.showScrollButton = true
      })
    },
    scrollToBottom() {
      setTimeout(() => {
        this.showScrollButton = true
        this.xterm.scrollToBottom()
      })
    },
    viewConfirmRunAssets() {
      this.$emit('view-assets')
    }
  }
}
</script>

<style scoped lang="scss">
.term-wrapper {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;

  .term-header {
    display: flex;
    flex: none;
    align-items: center;
    min-height: 42px;
    gap: 8px 12px;
    flex-wrap: wrap;
    padding: 6px 12px 6px 16px;
    border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
    background-color: var(--panel-background-color);

    .header-text {
      font-size: 14px;
      font-weight: 600;
      color: var(--color-text-primary);
    }

    .header-status {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px 16px;
      color: var(--el-text-color-regular);
      font-size: 12px;
      font-weight: 400;

      .status-item {
        overflow-wrap: anywhere;

        .status_success {
          color: var(--color-primary);
        }

        .status_warning {
          color: var(--color-warning);
        }

        .status_danger {
          color: var(--color-danger);
        }
      }
    }

    .actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      margin-left: auto;

      .action-item {
        display: flex;
        align-items: center;

        :deep(.el-button > span) {
          color: inherit;
        }

        .el-button {
          border: none;
          padding: 2px;
          font-size: 14px;
          width: 26px;
          height: 26px;
          margin-left: 2px;
          color: var(--color-icon-primary);
          background-color: transparent;

          &:hover,
          &:focus {
            background-color: var(--color-border) !important;
            color: var(--color-text-primary);
          }
        }
      }
    }
  }

  // The fit addon sizes rows from this box, so it must end inside the card.
  .xterm {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    margin: 10px 0 0 16px;
    background-color: var(--panel-background-color, #fff);
  }
}
</style>
