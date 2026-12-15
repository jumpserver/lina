<template>
  <div id="app">
    <!-- 使用 key 而不是 v-if 来强制重新渲染 router-view，避免根节点被完全卸载导致的 DOM insertBefore 错误 -->
    <div
      v-if="sessionContentReady"
      :inert="sessionBlocked || undefined"
      class="app-session-content"
    >
      <router-view :key="isRouterAlive" />
    </div>
    <WebScreenLock />
  </div>
</template>

<script>
import { markRaw } from 'vue'
import { mapState, mapGetters } from 'vuex'
import { Watermark } from 'watermark-js-plus'
import WebScreenLock from '@/components/ScreenLock/index.vue'
import { webSessionLockState } from '@/composables/useWebSessionLock'

export default {
  name: 'App',
  components: { WebScreenLock },
  data() {
    return {
      watermark: null,
      sessionContentReady: false
    }
  },
  computed: {
    screenLockState: () => webSessionLockState,
    watermarkOptions() {
      const settings = this.publicSettings
      if (!this.currentUser?.username || !settings?.SECURITY_WATERMARK_ENABLED) return null
      return {
        content: this.getWaterMarkContent(),
        width: settings.SECURITY_WATERMARK_WIDTH,
        height: settings.SECURITY_WATERMARK_HEIGHT,
        rotate: settings.SECURITY_WATERMARK_ROTATE,
        fontWeight: 'normal',
        fontSize: settings.SECURITY_WATERMARK_FONT_SIZE + 'px',
        fontColor: settings.SECURITY_WATERMARK_COLOR,
        contentType: 'multi-line-text',
        lineHeight: settings.SECURITY_WATERMARK_FONT_SIZE
      }
    },
    sessionBlocked() {
      return (
        !this.screenLockState.ready ||
        this.screenLockState.locked ||
        this.screenLockState.loginRequired
      )
    },
    ...mapState({
      isRouterAlive: (state) => state.common.isRouterAlive
    }),
    ...mapGetters({
      currentUser: 'currentUser',
      publicSettings: 'publicSettings'
    })
  },
  mounted() {
    this.$router.isReady().then(this.finishInitialLoading, this.finishInitialLoading)
  },
  watch: {
    'screenLockState.ready': {
      immediate: true,
      handler(ready) {
        if (ready && this.screenLockState.locked) this.finishInitialLoading()
      }
    },
    sessionBlocked: {
      immediate: true,
      handler(blocked) {
        if (!blocked && !this.sessionContentReady) {
          this.sessionContentReady = true
          this.$store.dispatch('assets/getAssetCategories').catch(() => {})
        }
      }
    },
    watermarkOptions: {
      immediate: true,
      handler(options) {
        if (!options) {
          this.watermark?.destroy()
          this.watermark = null
        } else if (this.watermark) {
          this.watermark.changeOptions(options)
        } else {
          this.watermark = markRaw(new Watermark(options))
          this.watermark.create()
        }
      }
    }
  },
  methods: {
    async finishInitialLoading() {
      await this.$nextTick()
      document.getElementById('loading')?.remove()
    },
    getWaterMarkFields() {
      const user = this.currentUser
      const userId = user?.id || ''
      const name = user?.name || ''
      const userName = user?.username || ''
      const currentTime = this.$moment(new Date()).format('YYYY-MM-DD HH:mm:ss')
      return { userId, name, userName, currentTime }
    },
    getWaterMarkContent() {
      const fields = this.getWaterMarkFields()
      const template = this.publicSettings.SECURITY_WATERMARK_CONSOLE_CONTENT || ''
      return template.replace(/\${([^}]+)}/g, (_, variableName) => {
        const key = variableName.trim()
        return fields[key] !== undefined ? fields[key] : 'N/A'
      })
    }
  }
}
</script>

<style scoped>
.app-session-content {
  height: 100%;
}
</style>
