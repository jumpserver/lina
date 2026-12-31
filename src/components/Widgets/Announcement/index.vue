<template>
  <template v-if="enabled">
    <Teleport v-if="triggerTarget" :to="triggerTarget">
      <button
        ref="trigger"
        v-button-tooltip="$t('AnnouncementShow')"
        type="button"
        class="header-menu-trigger announcement-toggle"
        :class="{
          'is-unread': !modalConfirmed || collapse?.wasUnread,
          'is-receiving': collapse,
          'focus-restored': focusRestored
        }"
        :aria-label="$t('AnnouncementShow')"
        :aria-description="modalConfirmed ? undefined : $t('AnnouncementSettings.Unacknowledged')"
        aria-haspopup="dialog"
        :aria-expanded="dialogVisible"
        @focus="focusRestored = dialogVisible || !!collapse"
        @blur="focusRestored = false"
        @click="dialogVisible = true"
      >
        <svg-icon icon-class="nav-announcement" />
      </button>
    </Teleport>
    <el-dialog
      v-if="!blocked"
      :key="activeAnnouncementKey"
      v-model="dialogVisible"
      :close-on-click-modal="modalConfirmed"
      :close-on-press-escape="modalConfirmed"
      :transition="collapse ? 'announcement-collapse' : undefined"
      :style="collapse?.style"
      class="announcement-dialog"
      append-to-body
      center
      destroy-on-close
      @closed="collapse = null"
    >
      <template #header="{ titleId, titleClass }">
        <AnnouncementTitle :id="titleId" :class="titleClass" :subject="announcement.subject" />
      </template>
      <AnnouncementContent :content="announcement.content" :link="announcement.link" />

      <template #footer>
        <el-button type="primary" @click="onModalConfirm">
          {{ $t('AnnouncementSettings.Acknowledge') }}
        </el-button>
      </template>
    </el-dialog>
  </template>
</template>

<script>
import { mapGetters } from 'vuex'
import CryptoJS from 'crypto-js'
import { preferenceStorage as localStorage } from '@/utils/storage'
import AnnouncementContent from './AnnouncementContent.vue'
import AnnouncementTitle from './AnnouncementTitle.vue'

export default {
  name: 'Announcement',
  components: { AnnouncementContent, AnnouncementTitle },
  props: {
    triggerTarget: { type: Object, default: null },
    blocked: Boolean
  },
  emits: ['announcement-modal-confirmed'],
  data() {
    return {
      inSchedule: false,
      dialogVisible: false,
      focusRestored: false,
      collapse: null,
      modalConfirmed: false
    }
  },
  computed: {
    ...mapGetters(['publicSettings', 'currentUser']),
    modalConfirmedKey() {
      return `AnnouncementModalConfirmed:${this.currentUser.id}`
    },
    announcement() {
      const ann = this.publicSettings.ANNOUNCEMENT || {}
      return {
        id: ann['ID'] ?? '',
        subject: ann['SUBJECT'],
        content: ann['CONTENT'],
        link: ann['LINK'],
        date_start: ann['DATE_START'],
        date_end: ann['DATE_END']
      }
    },
    enabled() {
      return Boolean(
        this.currentUser?.id &&
        this.publicSettings.ANNOUNCEMENT_ENABLED &&
        this.inSchedule &&
        (this.announcement.content || this.announcement.subject)
      )
    },
    announcementVersion() {
      // Older configured announcements may lack a publication ID. Store only a digest.
      return this.announcement.id || CryptoJS.SHA256(JSON.stringify(this.announcement)).toString()
    },
    activeAnnouncementKey() {
      return this.enabled ? `${this.currentUser.id}:${this.announcementVersion}` : null
    }
  },
  watch: {
    blocked(blocked) {
      if (blocked) this.collapse = null
    },
    announcement: {
      immediate: true,
      handler: 'updateSchedule'
    },
    activeAnnouncementKey: {
      immediate: true,
      handler(key) {
        this.collapse = null
        this.modalConfirmed = key !== null && this.isModalConfirmed()
        this.dialogVisible = key !== null && !this.modalConfirmed
      }
    }
  },
  mounted() {
    window.addEventListener('storage', this.syncConfirmation)
    document.addEventListener('visibilitychange', this.updateSchedule)
  },
  beforeUnmount() {
    clearTimeout(this.scheduleTimer)
    window.removeEventListener('storage', this.syncConfirmation)
    document.removeEventListener('visibilitychange', this.updateSchedule)
  },
  methods: {
    updateSchedule() {
      clearTimeout(this.scheduleTimer)
      const { date_start: start, date_end: end } = this.announcement
      const from = start ? Date.parse(start) : -Infinity
      const until = end ? Date.parse(end) : Infinity
      const now = Date.now()
      this.inSchedule = from <= now && now <= until
      // Re-evaluate only at publication and expiry, even if the user stays on the page.
      const next = now < from ? from : until + 1
      if (Number.isFinite(next) && next > now) {
        this.scheduleTimer = setTimeout(this.updateSchedule, Math.min(next - now, 2147483647))
      }
    },
    syncConfirmation(event) {
      if (!this.enabled || event.key !== this.modalConfirmedKey || this.modalConfirmed) return
      if (event.newValue === this.announcementVersion) {
        this.modalConfirmed = true
        this.dialogVisible = false
      }
    },
    onModalConfirm(event) {
      const dialog = event.currentTarget.closest('.announcement-dialog')
      const trigger = this.$refs.trigger
      if (dialog && trigger?.offsetWidth) {
        // The dialog is teleported to body. Measure both centers in viewport coordinates.
        const from = dialog.getBoundingClientRect()
        const to = trigger.getBoundingClientRect()
        this.collapse = {
          // Save the acknowledgement now, but keep the dot until the dialog finishes closing.
          wasUnread: !this.modalConfirmed,
          style: {
            '--announcement-dx': `${to.left - from.left + (to.width - from.width) / 2}px`,
            '--announcement-dy': `${to.top - from.top + (to.height - from.height) / 2}px`
          }
        }
      }
      this.dialogVisible = false
      if (this.modalConfirmed) return
      localStorage.setItem(this.modalConfirmedKey, this.announcementVersion)
      this.modalConfirmed = true

      this.$emit('announcement-modal-confirmed', {
        id: this.announcement.id,
        subject: this.announcement.subject,
        confirmedAt: new Date().toISOString()
      })
    },
    isModalConfirmed() {
      const confirmedId = localStorage.getItem(this.modalConfirmedKey)
      return confirmedId === this.announcementVersion
    }
  }
}
</script>

<style lang="scss" scoped>
@use './surface' as announcement;

$collapse-duration: 360ms;

.announcement-toggle {
  position: relative;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;

  &::after {
    content: '';
    position: absolute;
    top: calc(50% - 12px);
    left: calc(50% + 6px);
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background-color: #ffcf3d;
    box-shadow: 0 0 0 1px var(--banner-bg);
    opacity: 0;
    pointer-events: none;
  }

  &.is-unread::after {
    opacity: 1;
  }

  &:focus-visible {
    outline: 2px solid white;
    outline-offset: -3px;
  }

  // Escape restores focus before the dialog finishes closing.
  &.focus-restored:focus {
    outline: none;
  }
}

@media (prefers-reduced-motion: no-preference) {
  :global(.announcement-collapse-leave-active) {
    animation: announcement-backdrop-out $collapse-duration ease-out both;
  }

  :global(.announcement-collapse-leave-active .announcement-dialog) {
    animation: announcement-collapse $collapse-duration cubic-bezier(0.42, 0, 0.42, 1) both;
  }

  .announcement-toggle.is-receiving .svg-icon {
    animation: announcement-receive $collapse-duration ease-in-out;
  }

  .announcement-toggle:not(.is-unread)::after {
    transition: opacity 240ms ease-out;
  }
}

@keyframes announcement-backdrop-out {
  to {
    background-color: transparent;
  }
}

@keyframes announcement-collapse {
  72% {
    opacity: 1;
  }
  to {
    transform: translate(var(--announcement-dx), var(--announcement-dy)) scale(0.02);
    opacity: 0;
  }
}

@keyframes announcement-receive {
  70% {
    transform: scale(1);
  }
  86% {
    transform: scale(1.2);
  }
}

:global(.el-dialog.announcement-dialog) {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: announcement.$width;
  max-height: min(600px, 75vh);
  max-height: min(600px, 75dvh);
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  --el-dialog-padding-primary: 0px;
}

:global(.announcement-dialog.el-dialog .el-dialog__header) {
  position: relative;
  flex: none;
  padding: 0;
}

:global(.announcement-dialog.el-dialog .el-dialog__body) {
  min-height: 0;
  padding: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

:global(.announcement-dialog .announcement-title.el-dialog__title) {
  padding-inline: 48px;
}

:global(.announcement-dialog .el-dialog__headerbtn) {
  bottom: 0;
  margin-block: auto;
}

:global(.el-dialog.announcement-dialog .el-dialog__headerbtn .el-dialog__close) {
  color: var(--el-text-color-secondary);
}

:global(.announcement-dialog.el-dialog .el-dialog__footer) {
  flex: none;
  padding: 18px 16px;

  @media (max-height: 520px) {
    padding-block: 12px;
  }
}
</style>
