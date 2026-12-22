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
          <el-icon :size="14" aria-hidden="true"><Close /></el-icon>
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
            <i class="fa-regular fa-window-restore" aria-hidden="true" />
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
  border-radius: 8px;
}

html.dark .announcement.el-alert {
  background-color: var(--panel-background-color);
  border-color: var(--panel-border-color);
  color: var(--el-text-color-regular);

  :deep(.el-alert__description) {
    color: inherit;
  }

  .announcement-close:is(:hover, :focus-visible) {
    background-color: var(--el-fill-color);
    color: var(--el-text-color-primary);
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

.announcement .announcement-close {
  position: absolute;
  inset: 6px 8px auto auto;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  transform: none;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}

.announcement-close:hover {
  color: var(--el-text-color-primary);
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

.announcement-full:hover > span {
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
