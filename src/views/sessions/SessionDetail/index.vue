<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="sessionData"
    :heading="heading"
  >
    <keep-alive>
      <component
        :is="config.activeMenu"
        :object="sessionData"
        @recalculated="onRecalculated"
        @terminated="$emit('reload-table')"
      />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildSessionHeading } from '@/views/sessions/SessionDetail/heading'
import { GenericDetailPage } from '@/layout/components'
import SessionCommands from './SessionCommands'
import SessionDetailInfo from './SessionDetailInfo'
import SessionFTPLogs from './SessionFTPLogs'
import SessionJoinRecords from './SessionJoinRecords'

export default {
  name: 'SessionDetail',
  emits: ['reload-table'],
  components: {
    GenericDetailPage,
    SessionCommands,
    SessionDetailInfo,
    SessionJoinRecords,
    SessionFTPLogs
  },
  computed: {
    heading() {
      return buildSessionHeading(this, this.sessionData)
    }
  },
  data() {
    return {
      sessionData: {},
      config: {
        url: `/api/v1/terminal/sessions`,
        activeMenu: 'SessionDetailInfo',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'SessionDetailInfo'
          },
          {
            title: this.$t('Command'),
            name: 'SessionCommands',
            hidden: () => !this.$hasPerm('terminal.view_command')
          },
          {
            title: this.$t('SessionJoinRecords'),
            name: 'SessionJoinRecords',
            hidden: () => !this.$hasPerm('terminal.view_sessionjoinrecord')
          },
          {
            title: this.$t('FileTransfer'),
            name: 'SessionFTPLogs',
            hidden: () => !this.$hasPerm('audits.view_ftplog')
          }
        ],
        getTitle: (row) => row.asset || row.id,
        hasActivity: true,
        actions: { hasUpdate: false, hasDelete: false }
      }
    }
  },
  methods: {
    onRecalculated({ command_amount, has_command }) {
      Object.assign(this.sessionData, { command_amount, has_command })
      this.$emit('reload-table')
    }
  }
}
</script>
