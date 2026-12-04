<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu" :help-tip="helpMessage">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import TabPage from '@/layout/components/TabPage/index.vue'
import Email from './Email/index.vue'
import MsgTemplate from '@/views/settings/Msg/MsgTemplate/index.vue'
import Subscribe from './Subscribe/index.vue'
import SMS from './SMS/index.vue'

export default {
  name: 'Index',
  components: { TabPage, Email, MsgTemplate, Subscribe, SMS },
  data() {
    return {
      activeMenu: 'Email',
      submenu: [
        {
          title: this.$t('EmailSettings.Title'),
          name: 'Email',
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_email')
        },
        {
          title: this.$t('MsgTemplate'),
          name: 'MsgTemplate',
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_email')
        },
        {
          title: this.$t('SMSSettings.Title'),
          name: 'SMS',
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_sms') || !this.$store.getters.hasValidLicense
        },
        {
          title: this.$t('MsgSubscribe'),
          name: 'Subscribe',
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_systemmsgsubscription')
        }
      ]
    }
  },
  computed: {
    helpMessage() {
      const messages = {
        Email: this.$t('EmailSettings.Notice'),
        SMS: this.$t('SMSSettings.Notice'),
        MsgTemplate: this.$t('NotificationTemplates.Notice'),
        Subscribe: this.$t('SubscriptionSettings.Notice')
      }
      return messages[this.activeMenu] || ''
    }
  }
}
</script>
