<template>
  <el-alert v-if="expired || (expiryNotice && !inCard)" type="error">
    {{ expired ? $t('PasswordExpired') : expiryNotice }}
  </el-alert>
</template>

<script setup>
import { inject } from 'vue'
import { useStore } from 'vuex'
import { PASSWORD_EXPIRY_IN_CARD, usePasswordExpiry } from '@/composables/usePasswordExpiry'

const store = useStore()
const inCard = inject(PASSWORD_EXPIRY_IN_CARD, false)
const { expired, expiryNotice } = usePasswordExpiry(() => store.getters.currentUser, 5)
</script>
