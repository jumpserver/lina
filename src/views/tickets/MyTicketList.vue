<template>
  <div>
    <BaseTicketList
      :url="url"
      :extra-ticket-action="tab === 'manual' ? extraTicketAction : { hasCreate: false }"
      @types-loaded="ticketTypes = $event"
    >
      <template #tableBefore>
        <div class="ticket-list-filters">
          <el-tabs v-model="tab" class="ticket-list-tabs">
            <el-tab-pane v-for="item in filterTabs" :key="item.name" :name="item.name">
              <template #label>
                <svg-icon :icon-class="item.icon" />
                {{ item.title }}
              </template>
            </el-tab-pane>
          </el-tabs>
        </div>
      </template>
    </BaseTicketList>
    <TicketTypeDrawer
      v-if="drawer"
      :drafts="drawer === 'drafts'"
      @close="drawer = ''"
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
  data() {
    return {
      tab: 'manual',
      drawer: '',
      ticketTypes: [],
      recentDrafts: [],
      draftCount: null,
      draftRequest: 0
    }
  },
  computed: {
    filterTabs() {
      return [
        { name: 'manual', icon: 'nav-user', title: this.$t('TicketManualRequests') },
        { name: 'system', icon: 'nav-bolt', title: this.$t('TicketSystemTriggered') },
        { name: 'beneficiary', icon: 'nav-user-check', title: this.$t('TicketRequestedForMe') },
        { name: 'all', icon: 'nav-grid', title: this.$t('TicketAllRequests') }
      ]
    },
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
          this.drawer = 'drafts'
        }
      })
      return {
        onCreate: () => {
          this.drawer = 'apply'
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
    this.drawer = ''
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
      this.drawer = ''
      this.$router.push(getTicketCreateRoute(plugin.type))
    },
    selectForm(form, editTemplate) {
      this.drawer = ''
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

<style src="./ticket-list-tabs.css" scoped></style>

<style lang="scss">
.ticket-draft-menu.el-dropdown__popper {
  .el-dropdown-menu {
    width: min(270px, calc(100vw - 32px));
  }

  .dropdown-menu-title,
  .el-dropdown-menu__item {
    padding: 0 14px;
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
