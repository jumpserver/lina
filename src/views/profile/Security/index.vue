<template>
  <Page :title="$t('PersonalSecurity.Title')">
    <el-alert
      v-if="accountMismatch"
      :title="$t('PersonalSecurityAccountMismatch')"
      type="warning"
      :closable="false"
    />
    <SecurityCards v-else :key="userId" />
  </Page>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import { Page } from '@/layout/components'
import SecurityCards from './SecurityCards.vue'

const route = useRoute()
const store = useStore()
const userId = computed(() => store.state.users.profile.id)
// Client links include the intended user. Never edit another browser session's credentials.
const accountMismatch = computed(
  () => !!route.query.user_id && route.query.user_id !== userId.value
)
</script>
