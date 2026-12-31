<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <template #help-tip="{ tab }">
      <SettingsFieldHelp
        v-if="tab.name === 'Announcement'"
        :summary="tab.helpTip"
        :text="$t('AnnouncementSettings.NoticeDetails')"
      />
    </template>
  </TabPage>
</template>

<script>
import SettingsFieldHelp from '@/components/Settings/SettingsFieldHelp.vue'
import TabPage from '@/layout/components/TabPage/index.vue'

function notificationTabs({ $t, $hasPerm, $store }) {
  return [
    {
      title: $t('EmailSettings.Title'),
      name: 'Email',
      component: () => import('./Email/index.vue'),
      helpTip: $t('EmailSettings.Notice'),
      contentCentered: false,
      hidden: !$hasPerm('settings.change_email')
    },
    {
      title: $t('MsgTemplate'),
      name: 'MsgTemplate',
      component: () => import('./MsgTemplate/index.vue'),
      helpTip: $t('NotificationTemplates.Notice'),
      contentCentered: false,
      hidden: !$hasPerm('settings.change_email') || !$store.getters.hasValidLicense
    },
    {
      title: $t('SMSSettings.Title'),
      name: 'SMS',
      component: () => import('./SMS/index.vue'),
      helpTip: $t('SMSSettings.Notice'),
      contentCentered: false,
      hidden: !$hasPerm('settings.change_sms') || !$store.getters.hasValidLicense
    },
    {
      title: $t('MsgSubscribe'),
      name: 'Subscribe',
      component: () => import('./Subscribe/index.vue'),
      helpTip: $t('SubscriptionSettings.Notice'),
      contentCentered: false,
      hidden: !$hasPerm('settings.change_systemmsgsubscription')
    },
    {
      title: $t('AnnouncementSettings.Title'),
      name: 'Announcement',
      component: () => import('./Announcement/index.vue'),
      helpTip: $t('AnnouncementSettings.Notice'),
      contentCentered: false,
      hidden: !$hasPerm('settings.change_announcement')
    },
    {
      title: $t('Webhooks.Webhook'),
      name: 'Webhook',
      component: () => import('./Webhook/index.vue'),
      helpTip: $t('Webhooks.Notice'),
      contentCentered: false,
      hidden: !$hasPerm('notifications.view_webhook')
    }
  ]
}

export default {
  menuTabs: notificationTabs,
  name: 'Index',
  components: {
    TabPage,
    SettingsFieldHelp
  },
  data() {
    return {
      activeMenu: 'Email',
      submenu: notificationTabs(this)
    }
  }
}
</script>
