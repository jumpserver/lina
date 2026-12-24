<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <template #help-tip="{ tab }">
      <SettingsFieldHelp
        v-if="tab.name === 'Announcement'"
        :summary="tab.helpTip"
        :text="$t('AnnouncementSettings.NoticeDetails')"
      />
    </template>
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import SettingsFieldHelp from '@/components/Settings/SettingsFieldHelp.vue'
import TabPage from '@/layout/components/TabPage/index.vue'
import Email from './Email/index.vue'
import MsgTemplate from '@/views/settings/Msg/MsgTemplate/index.vue'
import Subscribe from './Subscribe/index.vue'
import SMS from './SMS/index.vue'
import Announcement from './Announcement/index.vue'
import Webhook from './Webhook/index.vue'

export default {
  name: 'Index',
  components: {
    TabPage,
    Email,
    MsgTemplate,
    Subscribe,
    SMS,
    Announcement,
    Webhook,
    SettingsFieldHelp
  },
  data() {
    return {
      activeMenu: 'Email',
      submenu: [
        {
          title: this.$t('EmailSettings.Title'),
          name: 'Email',
          helpTip: this.$t('EmailSettings.Notice'),
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_email')
        },
        {
          title: this.$t('MsgTemplate'),
          name: 'MsgTemplate',
          helpTip: this.$t('NotificationTemplates.Notice'),
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_email') || !this.$store.getters.hasValidLicense
        },
        {
          title: this.$t('SMSSettings.Title'),
          name: 'SMS',
          helpTip: this.$t('SMSSettings.Notice'),
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_sms') || !this.$store.getters.hasValidLicense
        },
        {
          title: this.$t('MsgSubscribe'),
          name: 'Subscribe',
          helpTip: this.$t('SubscriptionSettings.Notice'),
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_systemmsgsubscription')
        },
        {
          title: this.$t('AnnouncementSettings.Title'),
          name: 'Announcement',
          helpTip: this.$t('AnnouncementSettings.Notice'),
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_announcement')
        },
        {
          title: this.$t('Webhooks.Webhook'),
          name: 'Webhook',
          helpTip: this.$t('Webhooks.Notice'),
          contentCentered: false,
          hidden: !this.$hasPerm('notifications.view_webhook')
        }
      ]
    }
  }
}
</script>
