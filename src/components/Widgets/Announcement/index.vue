<template>
  <template v-if="enabled">
    <button
      ref="trigger"
      v-button-tooltip="$t('AnnouncementShow')"
      type="button"
      tabindex="0"
      class="page-help-toggle announcement-toggle"
      :class="{
        'is-persistent': modalConfirmed,
        'is-receiving': collapseStyle,
        'focus-restored': focusRestored
      }"
      :aria-label="$t('AnnouncementShow')"
      aria-haspopup="dialog"
      :aria-expanded="dialogVisible"
      @focus="focusRestored = dialogVisible || !!collapseStyle"
      @blur="focusRestored = false"
      @click="dialogVisible = true"
    >
      <svg-icon icon-class="page-announcement" />
    </button>
    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="modalConfirmed"
      :close-on-press-escape="modalConfirmed"
      :transition="collapseStyle ? 'announcement-collapse' : undefined"
      :style="collapseStyle"
      class="announcement-dialog"
      append-to-body
      center
      destroy-on-close
      @closed="collapseStyle = null"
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
  emits: ['announcement-modal-confirmed'],
  data() {
    return {
      pageActive: true,
      dialogVisible: false,
      focusRestored: false,
      collapseStyle: null,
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
      if (!this.pageActive || !this.currentUser.id || !this.publicSettings.ANNOUNCEMENT_ENABLED) {
        return false
      }
      if (!this.announcement.content && !this.announcement.subject) return false
      if (this.announcement.date_start === undefined || this.announcement.date_end === undefined) {
        return true
      }
      const now = new Date()
      const start = new Date(this.announcement.date_start)
      const end = new Date(this.announcement.date_end)
      return now >= start && now <= end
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
    activeAnnouncementKey: {
      immediate: true,
      handler(key) {
        this.collapseStyle = null
        this.modalConfirmed = key !== null && this.isModalConfirmed()
        this.dialogVisible = key !== null && !this.modalConfirmed
      }
    }
  },
  // A cached dashboard starts a new visit even when the announcement hasn't changed.
  activated() {
    this.pageActive = true
  },
  deactivated() {
    this.pageActive = false
  },
  methods: {
    onModalConfirm(event) {
      const dialog = event.currentTarget.closest('.announcement-dialog')
      const trigger = this.$refs.trigger
      if (dialog && trigger?.offsetWidth) {
        // The dialog is teleported to body. Measure both centers in viewport coordinates.
        const from = dialog.getBoundingClientRect()
        const to = trigger.getBoundingClientRect()
        this.collapseStyle = {
          '--announcement-dx': `${to.left - from.left + (to.width - from.width) / 2}px`,
          '--announcement-dy': `${to.top - from.top + (to.height - from.height) / 2}px`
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
  // Extend the hit area equally around the 26px surface, keeping its right edge aligned.
  $hit-inset: 7px;
  position: relative;
  width: 26px + 2 * $hit-inset;
  height: 26px + 2 * $hit-inset;
  margin-inline-end: -$hit-inset;

  // Escape restores focus before the dialog finishes closing.
  &.focus-restored:focus {
    outline: none;
  }

  .svg-icon {
    position: relative;
    @include announcement.icon;
  }

  &:hover::before {
    content: '';
    position: absolute;
    inset: $hit-inset;
    border-radius: inherit;
    background-color: var(--el-fill-color);
    pointer-events: none;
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
  bottom: 1px;
  margin-block: auto;
}

:global(.el-dialog.announcement-dialog .el-dialog__headerbtn .el-dialog__close) {
  color: var(--el-text-color-secondary);
}

:global(.announcement-dialog.el-dialog .el-dialog__footer) {
  flex: none;
  padding: 12px 16px;
  border-top: 1px solid var(--el-border-color-light);
}
</style>
