<template>
  <div v-if="canRead" v-loading="loading">
    <IBox class="box">
      <template #header>
        <div class="clearfix ibox-title"><i class="fa fa-comments" /> {{ $t('Message') }}</div>
      </template>
      <template v-if="comments">
        <div v-for="item in comments" :key="item.id" class="feed-activity-list">
          <div class="feed-element">
            <a class="pull-left" href="#">
              <el-avatar :size="30" :src="imageUrl" class="header-avatar" />
            </a>
            <div class="media-body">
              <strong>{{ item.user_display }}</strong>
              <small class="text-muted">{{ toSafeLocalDateStr(item.date_created) }}</small>
              <MarkDown :value="item.body" />
            </div>
          </div>
        </div>
      </template>
      <slot />
      <el-form
        v-if="canReply"
        ref="comments"
        :model="form"
        label-width="45px"
        style="padding-top: 20px"
      >
        <el-form-item :label="$tc('Reply')">
          <el-input v-model="form.comments" :autosize="{ minRows: 4 }" type="textarea" />
        </el-form-item>
        <el-form-item style="float: right">
          <el-button :disabled="isClosed" size="small" type="info" @click="handleComment">
            <i class="fa fa-pencil" /> {{ $t('Reply') }}
          </el-button>
        </el-form-item>
      </el-form>
    </IBox>
  </div>
</template>

<script>
import IBox from '@/components/Common/IBox'
import MarkDown from '@/components/Widgets/MarkDown'
import { useDateTime } from '@/composables/useDateTime'
import { getAssetUrl } from '@/utils/assets'

export default {
  name: 'Comments',
  components: { IBox, MarkDown },
  props: {
    object: {
      type: Object,
      default: () => ({})
    },
    approve: {
      type: Function,
      default: null
    },
    reject: {
      type: Function,
      default: null
    },
    close: {
      type: Function,
      default: null
    }
  },
  data() {
    return {
      isDisabled: false,
      comments: [],
      imageUrl: getAssetUrl('img/avatar.png'),
      form: {
        comments: ''
      },
      loading: false
    }
  },
  computed: {
    isClosed() {
      return this.object.status?.value === 'closed'
    },
    isParticipant() {
      const userId = this.$store.state.users.profile.id
      const ticket = this.object
      if (ticket.applicant === userId || ticket.applicant?.id === userId) return true
      if (ticket.my_tasks?.length) return true
      // Core also allows past workflow assignees to comment.
      return Boolean(
        ticket.workflow_instance &&
        ticket.process_map?.some((step) => step.assignees?.includes(userId))
      )
    },
    canRead() {
      const userId = this.$store.state.users.profile.id
      if (!userId || !this.object.id || !this.$hasPerm('tickets.view_ticket')) return false
      return this.isParticipant || (this.object.cc_users || []).some((user) => user.id === userId)
    },
    canReply() {
      return this.canRead && this.isParticipant && this.$route.name !== 'AuditTicketList'
    },
    commentUrl() {
      return `/api/v1/tickets/comments/?ticket_id=${this.object.id}`
    }
  },
  setup() {
    return useDateTime()
  },
  watch: {
    canRead: {
      immediate: true,
      handler(allowed) {
        if (allowed) this.getComment()
      }
    }
  },
  methods: {
    async getComment() {
      if (!this.canRead) return
      this.loading = true
      try {
        this.comments = await this.$axios.get(this.commentUrl)
      } catch (error) {
        if (!error.response) this.$message.error(error.message)
      } finally {
        this.loading = false
      }
    },
    async handleComment() {
      if (!this.canReply || this.isClosed || !this.form.comments) return
      try {
        await this.$axios.post(this.commentUrl, {
          body: this.form.comments,
          ticket: this.object.id
        })
        this.form.comments = ''
        await this.getComment()
      } catch (error) {
        if (!error.response) this.$message.error(error.message)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.box {
  margin-bottom: 15px;
}

.feed-activity-list {
  //padding-top: 20px;
  line-height: 1.5;
}

// 底部通过/拒绝/撤销/回复按钮统一到全站 30px 规范(原 size="small" 偏矮),图标与文字留 4px 间距
:deep(.el-form-item .el-button) {
  height: 30px;
  min-height: 30px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 400;
  line-height: 1;

  .fa {
    margin-right: 4px;
  }

  & + .el-button {
    margin-left: 8px;
  }
}

.feed-activity-list .feed-element {
  border-bottom: 1px solid #e7eaec;
}

.feed-element:first-child {
  margin-top: 0;
}

.feed-element {
  padding-top: 15px;
  padding-bottom: 15px;
}

.feed-element,
.media-body {
  overflow: hidden;
}

.feed-element > .pull-left {
  margin-right: 10px;
}

.feed-element .header-avatar {
  width: 38px;
  height: 38px;
}

.text-muted {
  color: #888888;
}

:deep(.markdown-body) {
  padding: 0;
}

:deep(.markdown-body table) {
  width: 100%;
  margin: 10px 0 0;
  table-layout: fixed;
  border-collapse: collapse;
}

:deep(.markdown-body th),
:deep(.markdown-body td) {
  padding: 8px 10px;
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
  word-break: break-word;
  border: 1px solid var(--el-border-color-lighter);
}

:deep(.markdown-body th) {
  color: var(--el-text-color-regular);
  font-weight: 600;
  background: var(--el-fill-color-lighter);
}

:deep(.markdown-body th:first-child),
:deep(.markdown-body td:first-child) {
  width: 18%;
}
</style>
