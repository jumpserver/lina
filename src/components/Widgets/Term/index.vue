<template>
  <div style="position: relative">
    <Teleport v-if="showToolBar" :to="toolbarTarget || 'body'" :disabled="!toolbarTarget">
      <div class="actions" :class="{ 'header-actions': toolbarTarget }">
        <div v-for="(item, index) in toolbar" :key="index" style="display: inline-block">
          <el-tooltip
            v-if="!item.isScrollButton || showScrollButton"
            :disabled="$hideButtonTooltips"
            :content="item.tip"
            :show-after="500"
          >
            <el-button size="small" type="default" :aria-label="item.tip" @click="item.callback()">
              <svg-icon :icon-class="item.icon" />
            </el-button>
          </el-tooltip>
        </div>
      </div>
    </Teleport>
    <div id="terminal" ref="terminal" class="xterm" />
  </div>
</template>

<script>
import 'xterm/css/xterm.css'
import { markRaw } from 'vue'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import { downloadText } from '@/utils/common/index'
import { colorToRgba, getCssVar } from '@/utils/theme/color'

export default {
  name: 'Term',
  props: {
    fitOnResize: Boolean,
    toolbarTarget: HTMLElement,
    showToolBar: {
      type: [Boolean, Object],
      default: () => {
        return false
      }
    },
    xtermConfig: {
      type: Object,
      default: () => {}
    }
  },
  computed: {
    resolvedTheme() {
      return this.$store.getters.resolvedTheme
    }
  },
  watch: {
    resolvedTheme() {
      this.applyTheme()
    }
  },
  data() {
    const selectionColor = colorToRgba(getCssVar('--color-text-primary'), 0.18)
    return {
      xterm: markRaw(
        new Terminal(
          Object.assign(
            {
              fontFamily: 'monaco, Consolas, "Lucida Console", monospace',
              lineHeight: 1.2,
              fontSize: 13,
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
          callback: () => {
            this.xterm.scrollToTop()
          },
          isScrollButton: true
        },
        {
          tip: this.$tc('ScrollToBottom'),
          icon: 'arrow-down',
          callback: () => {
            this.xterm.scrollToBottom()
          },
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
  mounted: function () {
    const terminalContainer = this.$refs.terminal
    const fitAddon = new FitAddon()
    this.xterm.loadAddon(fitAddon)
    this.xterm.open(terminalContainer)
    fitAddon.fit()
    if (this.fitOnResize) {
      this.resizeObserver = new ResizeObserver(() => fitAddon.fit())
      this.resizeObserver.observe(terminalContainer)
    }
    this.xterm.scrollToBottom()
    this.xterm.onScroll(this.checkScroll)
    this.applyTheme()
  },
  beforeUnmount() {
    this.resizeObserver?.disconnect()
    this.xterm.dispose()
  },
  methods: {
    applyTheme: function () {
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
    }
  }
}
</script>

<style scoped>
.xterm {
  overflow: auto;
  padding-left: 5px;
  background-color: var(--panel-background-color, #fff);
}

.actions {
  text-align: right;
  background-color: var(--panel-background-color, #fff);
  padding-right: 5px;
  padding-top: 2px;
}

.header-actions {
  display: flex;
  align-items: center;
  padding: 0;
  background: transparent;
}

.el-button {
  border: none;
  padding: 2px;
  font-size: 14px;
  width: 26px;
  height: 26px;
  color: #888;
  background-color: transparent;
  margin-left: 2px;
}
</style>
