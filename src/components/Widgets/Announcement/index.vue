<template>
  <div class="announcement-root">
    <el-dialog
      v-if="enabled"
      v-model="dialogVisible"
      :close-on-click-modal="modalConfirmed"
      :close-on-press-escape="modalConfirmed"
      class="announcement-dialog"
      center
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

    <el-alert v-if="enabled && showAlert" :closable="false" class="announcement" type="info">
      <template #title>
        <AnnouncementTitle :subject="announcement.subject" />
        <button
          type="button"
          class="announcement-close el-alert__close-btn"
          :aria-label="$t('Close')"
          @click="onAlertClose"
        >
          <Close aria-hidden="true" />
        </button>
      </template>
      <AnnouncementContent :content="announcement.content" :link="announcement.link" compact>
        <template #actions>
          <button
            type="button"
            class="announcement-full"
            aria-haspopup="dialog"
            @click="dialogVisible = true"
          >
            <svg class="announcement-full__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M5.5 2H3.2A1.2 1.2 0 0 0 2 3.2v2.3M10.5 2h2.3A1.2 1.2 0 0 1 14 3.2v2.3M14 10.5v2.3a1.2 1.2 0 0 1-1.2 1.2h-2.3M5.5 14H3.2A1.2 1.2 0 0 1 2 12.8v-2.3"
              />
              <path d="M5 6.5h6M5 9.5h4" />
            </svg>
            <span>{{ $t('AnnouncementSettings.ViewFull') }}</span>
          </button>
        </template>
      </AnnouncementContent>
    </el-alert>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import CryptoJS from 'crypto-js'
import { preferenceStorage as localStorage } from '@/utils/storage'
import { Close } from '@element-plus/icons-vue'
import AnnouncementContent from './AnnouncementContent.vue'
import AnnouncementTitle from './AnnouncementTitle.vue'

export default {
  name: 'Announcement',
  components: { AnnouncementContent, AnnouncementTitle, Close },
  data() {
    return {
      pageActive: true,
      dialogVisible: false,
      modalConfirmed: false,
      alertViewed: false
    }
  },
  computed: {
    ...mapGetters(['publicSettings', 'currentUser']),
    viewedKey() {
      return `AnnouncementViewed:${this.currentUser.id}`
    },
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
    },
    showAlert() {
      return this.modalConfirmed && !this.alertViewed
    }
  },
  watch: {
    activeAnnouncementKey: {
      immediate: true,
      handler(key) {
        this.modalConfirmed = key !== null && this.isModalConfirmed()
        this.alertViewed = key !== null && this.isAlertViewed()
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
    onModalConfirm() {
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
    onAlertClose() {
      localStorage.setItem(this.viewedKey, this.announcementVersion)
      this.alertViewed = true

      this.$emit('announcement-read', {
        id: this.announcement.id,
        subject: this.announcement.subject,
        readAt: new Date().toISOString()
      })
    },
    isModalConfirmed() {
      const confirmedId = localStorage.getItem(this.modalConfirmedKey)
      return confirmedId === this.announcementVersion
    },
    isAlertViewed() {
      const viewedId = localStorage.getItem(this.viewedKey)
      return viewedId === this.announcementVersion
    },
    isViewed() {
      return this.isAlertViewed()
    }
  }
}
</script>

<style lang="scss" scoped>
@use './surface' as announcement;

.announcement-root {
  display: contents;
}

:global(.el-dialog.announcement-dialog) {
  box-sizing: border-box;
  width: announcement.$width;
  border: 1px solid var(--el-border-color-light);
  --el-dialog-padding-primary: 0px;
}

:global(.announcement-dialog.el-dialog .el-dialog__header),
:global(.announcement-dialog.el-dialog .el-dialog__body) {
  padding: 0;
}

:global(.announcement-dialog .announcement-title.el-dialog__title) {
  padding-inline: 48px;
}

:global(.announcement-dialog.el-dialog .el-dialog__footer) {
  padding: 12px 16px;
  border-top: 1px solid var(--el-border-color-light);
}

.announcement.el-alert {
  box-sizing: border-box;
  flex-direction: column;
  align-items: stretch;
  max-height: 300px;
  padding: 12px 16px;
  border-radius: var(--page-alert-border-radius, 4px);
}

html.dark .announcement.el-alert {
  background-color: var(--panel-background-color);
  border-color: var(--panel-border-color);
  color: var(--el-text-color-regular);

  :deep(.el-alert__description) {
    color: inherit;
  }
}

.announcement :deep(.el-alert__content),
.announcement :deep(.el-alert__description) {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.announcement :deep(.el-alert__title) {
  flex: none;
  padding-inline-end: 24px;
}

.announcement .announcement-title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.announcement-full {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-inline-start: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-link);
  font: inherit;
  cursor: pointer;
}

.announcement-full__icon {
  flex: none;
  width: 14px;
  height: 14px;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.announcement-full:focus-visible {
  outline: none;
}

.announcement-full:is(:hover, :focus-visible) > span {
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
