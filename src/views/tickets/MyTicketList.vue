<template>
  <div>
    <BaseTicketList
      :title="tabTitle"
      :url="url"
      :extra-ticket-action="tab === 'manual' ? extraTicketAction : { hasCreate: false }"
      @types-loaded="ticketTypes = $event"
    />
    <TicketTypeDrawer
      v-if="drawerTab"
      :initial-tab="drawerTab"
      :draft-count="draftCount"
      @close="drawerTab = ''"
      @select-type="selectTicketType"
      @select-form="selectForm"
      @draft-deleted="loadRecentDrafts"
    />
  </div>
</template>

<script>
import { getTicketCreateRoute } from './plugins/registry'
import { mapGetters } from 'vuex'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import BaseTicketList from './BaseTicketList'
import { useTicketTab } from './menuTabs'
import TicketTypeDrawer from './components/TicketTypeDrawer'

const TAB_FILTERS = {
  manual: { origin: 'manual' },
  system: { origin: 'system' },
  all: {}
}

export default {
  name: 'MyTicketList',
  components: {
    BaseTicketList,
    TicketTypeDrawer
  },
  setup() {
    return useTicketTab('MyTicketList')
  },
  data() {
    return {
      drawerTab: this.$route?.query?.create === '1' ? 'types' : '',
      ticketTypes: [],
      recentDrafts: [],
      draftCount: null,
      draftRequest: 0
    }
  },
  computed: {
    extraTicketAction() {
      const today = toSafeLocalDateStr(new Date()).split(' ')[0]
      const dropdown = this.recentDrafts.map((draft, index) => {
        const title = draft.title || this.$t('TicketUntitled')
        const [date, time] = toSafeLocalDateStr(draft.date_updated).split(' ')
        return {
          name: draft.id,
          group: index === 0 ? this.$t('TicketRecentDrafts') : '',
          title,
          showOverflowTooltip: true,
          suffix: date === today ? time.slice(0, 5) : date,
          can: this.ticketTypes.some((plugin) => plugin.self_service && plugin.type === draft.type),
          callback: () => this.selectForm(draft)
        }
      })
      dropdown.push({
        name: 'ticketDrafts',
        title:
          this.$t('TicketViewAllDrafts') +
          (this.draftCount === null ? '' : ` (${this.draftCount})`),
        divided: dropdown.length > 0,
        class: 'ticket-all-drafts',
        suffix: '→',
        callback: () => {
          this.drawerTab = 'draft'
        }
      })
      return {
        onCreate: () => {
          this.drawerTab = 'types'
        },
        moreCreates: {
          split: true,
          has: this.$hasPerm('tickets.view_ticket'),
          popperClass: 'ticket-draft-menu',
          dropdown
        }
      }
    },
    url() {
      const filters =
        this.tab === 'beneficiary'
          ? { beneficiary: this.currentUser.id }
          : { applicant: this.currentUser.id, ...TAB_FILTERS[this.tab] }
      const params = new URLSearchParams(filters)
      return `/api/v1/tickets/tickets/?${params.toString()}`
    },
    ...mapGetters(['currentUser'])
  },
  activated() {
    this.loadRecentDrafts()
  },
  deactivated() {
    this.drawerTab = ''
  },
  methods: {
    async loadRecentDrafts() {
      const request = ++this.draftRequest
      try {
        const { count, results } = await this.$axios.get('/api/v1/tickets/ticket-forms/', {
          params: { kind: 'draft', limit: 3 }
        })
        if (request !== this.draftRequest) return
        this.recentDrafts = results
        this.draftCount = count
      } catch {
        if (request !== this.draftRequest) return
        this.recentDrafts = []
        this.draftCount = null
      }
    },
    selectTicketType(plugin) {
      this.drawerTab = ''
      this.$router.push(getTicketCreateRoute(plugin.type))
    },
    selectForm(form, editTemplate) {
      this.drawerTab = ''
      const route = getTicketCreateRoute(form.type)
      this.$router.push({
        ...route,
        query: {
          ...route.query,
          form_id: form.id,
          oid: form.org_id,
          ...(editTemplate ? { edit_template: '1' } : {})
        }
      })
    }
  }
}
</script>

<style lang="scss">
.ticket-draft-menu.el-dropdown__popper {
  .el-dropdown-menu {
    width: min(270px, calc(100vw - 32px));
  }

  .dropdown-item__label {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .dropdown-item__suffix {
    flex: none;
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }

  .ticket-all-drafts,
  .ticket-all-drafts .dropdown-item__suffix {
    color: var(--el-color-primary);
  }
}
</style>
