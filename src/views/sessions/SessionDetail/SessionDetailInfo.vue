<template>
  <TwoCol>
    <DetailCard v-if="object" :items="detailItems" />
    <template #right>
      <QuickActions v-if="object" :actions="quickActions" type="primary" />
    </template>
  </TwoCol>
</template>

<script>
import DetailCard from '@/components/Cards/DetailCard/index'
import { QuickActions } from '@/components'
import { confirmAndTerminateSessions } from '../terminate'
import { getSessionMonitorUrl } from '@/utils/sessionMonitor'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import SessionCommandAmount from './SessionCommandAmount.vue'

export default {
  name: 'SessionDetailInfo',
  components: {
    TwoCol,
    DetailCard,
    QuickActions
  },
  props: {
    object: {
      type: Object,
      default: null
    }
  },
  emits: ['recalculated', 'terminated'],
  computed: {
    session() {
      return this.object
    },
    onlineSessionActions() {
      const vm = this
      return [
        {
          title: this.$t('SessionTerminate'),
          attrs: {
            type: 'danger',
            label: this.$t('Terminate'),
            disabled:
              !this.session.terminal ||
              !this.session['can_terminate'] ||
              !vm.$hasPerm('terminal.terminate_session')
          },
          callbacks: {
            click: async () => {
              const count = await confirmAndTerminateSessions(vm, [vm.session.id])
              if (count) vm.$emit('terminated')
            }
          }
        },
        {
          title: this.$t('SessionMonitor'),
          attrs: {
            type: 'primary',
            label: this.$t('Monitor'),
            disabled:
              !this.session['can_join'] ||
              !vm.$hasPerm('terminal.monitor_session') ||
              vm.session.type.value === 'sftp'
          },
          callbacks: {
            click: function () {
              window.open(
                getSessionMonitorUrl(vm.session.id),
                'height=600, width=800, top=400, left=400, toolbar=no, menubar=no, scrollbars=no, location=no, status=no'
              )
            }
          }
        }
      ]
    },
    offlineSessionActions() {
      const vm = this
      return [
        {
          title: this.$t('ReplaySession'),
          attrs: {
            type: 'primary',
            label: this.$t('Replay'),
            disabled: !this.session['can_replay'] || !vm.$hasPerm('terminal.view_sessionreplay')
          },
          callbacks: {
            click: function () {
              const oid = vm.session.org_id || ''
              const replayUrl = `/luna/replay/${vm.session.id}${oid ? `?oid=${encodeURIComponent(oid)}` : ''}`
              window.open(replayUrl)
            }
          }
        },
        {
          title: this.$t('DownloadReplay'),
          attrs: {
            type: 'primary',
            label: this.$t('Download'),
            disabled: !this.session['can_replay'] || !vm.$hasPerm('terminal.download_sessionreplay')
          },
          callbacks: {
            click: function () {
              const oid = vm.session.org_id || ''
              const downloadUrl = `/api/v1/terminal/sessions/${vm.session.id}/replay/download/${oid ? '?oid=' + oid : ''}`
              window.open(downloadUrl)
            }
          }
        }
      ]
    },
    detailItems() {
      return [
        {
          key: this.$t('User'),
          value: this.session.user
        },
        {
          key: this.$t('Host'),
          value: this.session.asset
        },
        {
          key: this.$t('Account'),
          value: this.session.account
        },
        {
          key: this.$t('Protocol'),
          value: this.session.protocol
        },
        {
          key: this.$t('LoginFrom'),
          value: this.session.login_from?.label || '-'
        },
        {
          key: this.$t('RemoteAddr'),
          value: this.session.remote_addr
        },
        {
          key: this.$t('CommandsTotal'),
          component: SessionCommandAmount,
          session: this.session,
          onRecalculated: (result) => this.$emit('recalculated', result)
        },
        {
          key: this.$t('DateStart'),
          value: toSafeLocalDateStr(this.session.date_start)
        },
        {
          key: this.$t('DateEnd'),
          value: this.session.date_end ? toSafeLocalDateStr(this.session.date_end) : ''
        }
      ]
    },
    quickActions() {
      const vm = this
      if (vm.session.is_finished) {
        return this.offlineSessionActions
      } else {
        return this.onlineSessionActions
      }
    }
  }
}
</script>

<style scoped></style>
