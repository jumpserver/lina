import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

export function ticketTabs(name, t) {
  if (name === 'MyTicketList') {
    return [
      { name: 'manual', icon: 'nav-user', title: t('TicketManualRequests') },
      { name: 'system', icon: 'nav-bolt', title: t('TicketSystemTriggered') },
      { name: 'beneficiary', icon: 'nav-user-check', title: t('TicketRequestedForMe') },
      { name: 'all', icon: 'nav-grid', title: t('TicketAllRequests') }
    ]
  }
  if (name === 'AssignedTicketList') {
    return [
      { name: 'pending', icon: 'nav-clock', title: t('AwaitingMyApproval') },
      { name: 'processed', icon: 'nav-tasks', title: t('WFProcessedByMe') },
      { name: 'cc', icon: 'nav-mail', title: t('TicketCopiedToMe') }
    ]
  }
  return []
}

export function useTicketTab(name) {
  const route = useRoute()
  const { t } = useI18n()
  const selected = computed((previous) => {
    // A cached list must not reload when another page changes its query.
    if (previous && route.name !== name) return previous
    const tabs = ticketTabs(name, t)
    const tab = typeof route.query.tab === 'string' ? route.query.tab.toLowerCase() : ''
    return tabs.find((item) => item.name === tab) || tabs[0]
  })
  return {
    tab: computed(() => selected.value.name),
    tabTitle: computed(() => selected.value.title)
  }
}
