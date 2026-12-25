<template>
  <div id="app">
    <!-- 使用 key 而不是 v-if 来强制重新渲染 router-view，避免根节点被完全卸载导致的 DOM insertBefore 错误 -->
    <div
      v-if="sessionContentReady"
      :inert="sessionBlocked || undefined"
      class="app-session-content"
    >
      <el-result
        v-if="initialLoadFailed && !$route.matched.length"
        icon="error"
        :title="$t('LoadFailed')"
        :sub-title="$t('PageLoadErrorMsg')"
        class="startup-failure"
      >
        <template #extra>
          <el-button type="primary" size="default" @click="reloadPage">{{ $t('Retry') }}</el-button>
        </template>
      </el-result>
      <router-view v-else :key="isRouterAlive" />
      <!-- Subscribe after startup has loaded the authenticated settings. -->
      <template v-if="$route.matched.length">
        <Announcement
          :trigger-target="notificationTargets.announcement"
          :blocked="sessionBlocked"
        />
        <SiteMessages :trigger-target="notificationTargets.messages" />
      </template>
    </div>
    <WebScreenLock />
  </div>
</template>

<script setup>
import { provide, shallowReactive } from 'vue'
import Announcement from '@/components/Widgets/Announcement'
import SiteMessages from '@/layout/components/NavHeader/SiteMessages.vue'

// Route changes can replace the header. Keep one dialog and one connection per tab.
const notificationTargets = shallowReactive({ announcement: null, messages: null })
provide('notificationTargets', notificationTargets)
</script>

<script>
import { markRaw } from 'vue'
import { mapState, mapGetters } from 'vuex'
import { Watermark } from 'watermark-js-plus'
import WebScreenLock from '@/components/ScreenLock/index.vue'
import { adaptWatermarkColor, WATERMARK_GLOBAL_ALPHA } from '@/utils/theme/watermark'
import { webSessionLockState } from '@/composables/useWebSessionLock'

export default {
  name: 'App',
  components: { WebScreenLock },
  data() {
    return {
      watermark: null,
      sessionContentReady: false,
      initialLoadFailed: false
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
        fontColor: adaptWatermarkColor(settings.SECURITY_WATERMARK_COLOR, this.resolvedTheme),
        globalAlpha: WATERMARK_GLOBAL_ALPHA,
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
      publicSettings: 'publicSettings',
      resolvedTheme: 'resolvedTheme'
    })
  },
  mounted() {
    this.$router
      .isReady()
      .catch(() => {
        this.initialLoadFailed = true
      })
      .then(this.finishInitialLoading)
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
    reloadPage() {
      window.location.reload()
    },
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
.startup-failure {
  min-height: 100%;
}
.startup-failure :deep(.el-result__icon svg) {
  fill: var(--el-color-danger);
}
</style>
